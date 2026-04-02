// Supabase Edge Function: notify-booking-status
// Triggered by Supabase Database Webhook on enquiries UPDATE.
// Sends a confirmation or cancellation email to the guest when the admin
// changes a booking status to 'confirmed' or 'cancelled'.
//
// ── SUPABASE SECRETS (same as notify-enquiry) ────────────────────────────────
//   supabase secrets set SMTP_USER_SHARDA=noreply@shardapalace.in
//   supabase secrets set SMTP_PASS_SHARDA=xxxx-xxxx-xxxx-xxxx
//   supabase secrets set ADMIN_EMAIL=admin@gmail.com
//
// ── DEPLOY ───────────────────────────────────────────────────────────────────
//   supabase functions deploy notify-booking-status
//
// ── DATABASE WEBHOOK ─────────────────────────────────────────────────────────
//   Supabase Dashboard → Database → Webhooks → Create a new webhook
//     Name:    booking-status-email
//     Table:   enquiries
//     Events:  UPDATE
//     Method:  POST
//     URL:     https://<project>.supabase.co/functions/v1/notify-booking-status
//     Headers: Authorization: Bearer <service-role-key>

import { serve }      from 'https://deno.land/std@0.168.0/http/server.ts'
import { SMTPClient } from 'https://deno.land/x/denomailer@1.6.0/mod.ts'

async function getHotelConfig(tenantId: string) {
  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  const serviceKey  = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')

  const defaults = {
    site_name:     'Hotel',
    phone:         '',
    primary_color: '#c9a84c',
    bg_color:      '#0f0f23',
  }

  if (!supabaseUrl || !serviceKey) return defaults

  try {
    const url = `${supabaseUrl}/rest/v1/site_config?select=config_key,config_value` +
                `&tenant_id=eq.${encodeURIComponent(tenantId)}` +
                `&config_key=in.(hotel_name,phone,primary_color,bg_color)`
    const res  = await fetch(url, {
      headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` },
    })
    const rows = await res.json()
    if (!Array.isArray(rows) || rows.length === 0) return defaults

    const kv: Record<string, string> = {}
    for (const row of rows) kv[row.config_key] = row.config_value

    return {
      site_name:     kv['hotel_name']    || defaults.site_name,
      phone:         kv['phone']         || defaults.phone,
      primary_color: kv['primary_color'] || defaults.primary_color,
      bg_color:      kv['bg_color']      || defaults.bg_color,
    }
  } catch {
    return defaults
  }
}

serve(async (req) => {
  try {
    const payload    = await req.json()
    const record     = payload.record        // updated row
    const oldRecord  = payload.old_record    // previous row

    if (!record) return new Response('No record in payload', { status: 400 })

    // Only act on status changes
    if (record.status === oldRecord?.status) {
      return new Response('Status unchanged — no email sent', { status: 200 })
    }

    // Only send emails for confirmed or cancelled status
    const newStatus = (record.status || '').toLowerCase()
    if (newStatus !== 'confirmed' && newStatus !== 'cancelled') {
      return new Response(`Status "${newStatus}" — no email needed`, { status: 200 })
    }

    // Only send if guest provided an email
    if (!record.email) {
      return new Response('No guest email — skipping', { status: 200 })
    }

    const tenantId    = record.tenant_id || Deno.env.get('DEFAULT_TENANT_ID') || 'sharda'
    const hotelConfig = await getHotelConfig(tenantId)

    const tenantKey = tenantId.toUpperCase().replace(/-/g, '_')
    const smtpUser  = Deno.env.get(`SMTP_USER_${tenantKey}`) || Deno.env.get('SMTP_USER') || ''
    const smtpPass  = Deno.env.get(`SMTP_PASS_${tenantKey}`) || Deno.env.get('SMTP_PASS') || ''

    console.log(`[notify-booking-status] tenant=${tenantId} status=${newStatus} guestEmail=${record.email}`)
    console.log(`[notify-booking-status] smtpUser set=${!!smtpUser} smtpPass set=${!!smtpPass}`)

    if (!smtpUser || !smtpPass) {
      console.error('[notify-booking-status] SMTP credentials not configured — aborting')
      return new Response('SMTP not configured', { status: 500 })
    }

    // ── Build email content ──────────────────────────────────────────────────
    const guestName   = record.name || 'Guest'
    const siteName    = hotelConfig.site_name
    const bookingType = (record.enquiry_type || 'booking').charAt(0).toUpperCase() +
                        (record.enquiry_type || 'booking').slice(1)
    const phone       = hotelConfig.phone
    const primary     = hotelConfig.primary_color || '#c9a84c'
    const bg          = hotelConfig.bg_color       || '#0f0f23'
    const bookingRef  = record.id?.slice(0, 8).toUpperCase() || 'N/A'

    const isConfirmed = newStatus === 'confirmed'

    const subjectLine = isConfirmed
      ? `✅ ${bookingType} Booking Confirmed — ${siteName}`
      : `❌ ${bookingType} Booking Update — ${siteName}`

    const headline = isConfirmed
      ? 'Booking Confirmed!'
      : 'Booking Update'

    const headlineBg = isConfirmed ? '#166534' : '#7f1d1d'
    const headlineColor = isConfirmed ? '#4ade80' : '#f87171'

    const bodyText = isConfirmed
      ? `We are delighted to confirm your ${bookingType.toLowerCase()} booking at ${siteName}. We look forward to welcoming you!`
      : `Thank you for your interest in ${siteName}. Unfortunately, we are unable to accommodate your ${bookingType.toLowerCase()} request at this time. We apologise for any inconvenience.`

    const ctaText  = isConfirmed ? 'View Booking Details' : 'Contact Us'
    const ctaColor = isConfirmed ? primary : '#6b7280'

    const detailRows: string[] = []
    if (record.preferred_date) detailRows.push(`<tr><td style="color:#9ca3af;padding:4px 0 4px 0;width:120px">Date</td><td style="color:#f9fafb;padding:4px 0">${record.preferred_date}</td></tr>`)
    if (record.guests)         detailRows.push(`<tr><td style="color:#9ca3af;padding:4px 0 4px 0">Guests</td><td style="color:#f9fafb;padding:4px 0">${record.guests}</td></tr>`)
    detailRows.push(`<tr><td style="color:#9ca3af;padding:4px 0 4px 0">Reference</td><td style="color:#f9fafb;padding:4px 0;font-family:monospace">#${bookingRef}</td></tr>`)

    const html = `<!DOCTYPE html>
<html>
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:${bg};font-family:'Segoe UI',Arial,sans-serif">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:${bg};padding:32px 16px">
    <tr><td align="center">
      <table width="100%" style="max-width:560px;background:#1a1a2e;border-radius:16px;overflow:hidden;border:1px solid rgba(255,255,255,0.08)">
        <!-- Header -->
        <tr><td style="background:${headlineBg};padding:24px;text-align:center">
          <p style="margin:0;font-size:28px">${isConfirmed ? '✅' : '❌'}</p>
          <h2 style="margin:8px 0 0;color:${headlineColor};font-size:22px">${headline}</h2>
        </td></tr>
        <!-- Body -->
        <tr><td style="padding:28px 28px 20px">
          <p style="color:#f9fafb;font-size:16px;margin:0 0 12px">Dear ${guestName},</p>
          <p style="color:#d1d5db;font-size:15px;line-height:1.6;margin:0 0 24px">${bodyText}</p>
          <!-- Details table -->
          ${detailRows.length ? `<table style="width:100%;border-top:1px solid rgba(255,255,255,0.08);padding-top:16px;margin-top:8px;border-collapse:collapse">
            ${detailRows.join('\n')}
          </table>` : ''}
        </td></tr>
        ${phone ? `<!-- CTA -->
        <tr><td style="padding:0 28px 28px;text-align:center">
          <a href="tel:${phone}" style="display:inline-block;background:${ctaColor};color:#fff;padding:12px 28px;border-radius:8px;text-decoration:none;font-weight:600;font-size:14px">${ctaText}</a>
        </td></tr>` : ''}
        <!-- Footer -->
        <tr><td style="padding:20px 28px;border-top:1px solid rgba(255,255,255,0.06);text-align:center">
          <p style="color:#6b7280;font-size:12px;margin:0">${siteName}${phone ? ` · ${phone}` : ''}</p>
          <p style="color:#4b5563;font-size:11px;margin:6px 0 0">This is an automated message. Please do not reply to this email.</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`

    // ── Send email ────────────────────────────────────────────────────────────
    const client = new SMTPClient({
      connection: { hostname: 'smtp.gmail.com', port: 465, tls: true,
        auth: { username: smtpUser, password: smtpPass } },
    })

    await client.send({
      from:    `${siteName} <${smtpUser}>`,
      to:      record.email,
      subject: subjectLine,
      html,
    })
    await client.close()

    console.log(`[notify-booking-status] Email sent to ${record.email}`)
    return new Response(JSON.stringify({ success: true, sentTo: record.email }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    })
  } catch (err) {
    console.error('[notify-booking-status] Error:', err)
    return new Response(JSON.stringify({ error: String(err) }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    })
  }
})
