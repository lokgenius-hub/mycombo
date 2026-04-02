/**
 * SUPABASE EDGE FUNCTION — webhook-bookings
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Receives hotel / travel booking notifications from third-party platforms
 * (OYO Rooms, MakeMyTrip, Goibibo, Booking.com, Cleartrip, Yatra) and
 * inserts them into the `enquiries` table.
 *
 * The existing `notify-enquiry` database webhook fires automatically →
 * admin receives an email alert for every OTA booking, identical to
 * direct website bookings.
 *
 * Admin panel → Enquiries shows the source badge: OYO / MMT / Booking.com etc.
 *
 * ── DEPLOY ──────────────────────────────────────────────────────────────────
 * 1. supabase functions deploy webhook-bookings --no-verify-jwt
 *    (--no-verify-jwt so OTA platforms can POST without auth tokens)
 *
 * 2. Optional: set a shared secret for security:
 *    supabase secrets set BOOKING_WEBHOOK_SECRET=your_secret_here
 *
 * ── REGISTER YOUR WEBHOOK URL IN EACH PORTAL ────────────────────────────────
 *
 * OYO Rooms (Partner Portal → Manage → Notifications → Webhook URL):
 *   https://YOUR_PROJECT_REF.supabase.co/functions/v1/webhook-bookings?tenant=sharda&platform=oyo
 *
 * MakeMyTrip / Goibibo (MMT Extranet → Settings → Notification URLs):
 *   https://YOUR_PROJECT_REF.supabase.co/functions/v1/webhook-bookings?tenant=sharda&platform=makemytrip
 *   https://YOUR_PROJECT_REF.supabase.co/functions/v1/webhook-bookings?tenant=sharda&platform=goibibo
 *
 * Booking.com (Connectivity API → Reservations → Webhook):
 *   https://YOUR_PROJECT_REF.supabase.co/functions/v1/webhook-bookings?tenant=sharda&platform=booking_com
 *
 * Cleartrip Activities (Partner Dashboard → Notifications):
 *   https://YOUR_PROJECT_REF.supabase.co/functions/v1/webhook-bookings?tenant=sharda&platform=cleartrip
 *
 * Yatra (Partner Portal → Settings → Booking Alerts):
 *   https://YOUR_PROJECT_REF.supabase.co/functions/v1/webhook-bookings?tenant=sharda&platform=yatra
 *
 * ── GENERIC FORMAT (for testing or custom integrations) ──────────────────────
 * POST to ?platform=generic with body:
 * {
 *   "booking_id":   "CUSTOM-001",
 *   "guest_name":   "Rahul Sharma",
 *   "guest_phone":  "9876543210",
 *   "guest_email":  "rahul@example.com",
 *   "booking_type": "hotel",          // "hotel" | "travel"
 *   "room_type":    "Deluxe",
 *   "check_in":     "2026-04-15",
 *   "check_out":    "2026-04-17",
 *   "guests":       2,
 *   "amount":       4500,
 *   "message":      "Any special requests"
 * }
 */

import { serve }        from 'https://deno.land/std@0.177.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

// ─── CORS ────────────────────────────────────────────────────────────────────
const CORS = {
  'Access-Control-Allow-Origin':  '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Authorization, Content-Type, x-oyo-signature, x-mmt-signature, x-booking-signature, x-webhook-secret',
}

// ─── Normalised result ───────────────────────────────────────────────────────
interface EnquiryInsert {
  name:           string
  phone:          string
  email?:         string
  enquiry_type:   'hotel' | 'travel'
  message:        string
  preferred_date?: string
  guests?:        number
  source:         string
}

// ─── OYO Rooms ───────────────────────────────────────────────────────────────
// OYO Partner API sends booking confirmation with this structure
function normalizeOyo(p: Record<string, unknown>): EnquiryInsert {
  const guest   = (p.guest   as Record<string, string>)  ?? {}
  const amount  = (p.amount  as Record<string, unknown>) ?? {}
  const roomType     = (p.room_type    as string) ?? 'Room'
  const roomsBooked  = (p.rooms_booked as number) ?? 1
  const checkIn      = (p.check_in     as string) ?? ''
  const checkOut     = (p.check_out    as string) ?? ''
  const bookingId    = (p.booking_id   as string) ?? ''
  const totalAmount  = (amount.total   as number) ?? (p.total_amount as number) ?? 0

  return {
    name:           guest.name  || 'OYO Guest',
    phone:          guest.phone || guest.mobile || '0000000000',
    email:          guest.email || undefined,
    enquiry_type:   'hotel',
    message:        `[OYO Booking #${bookingId}] Room: ${roomType} × ${roomsBooked}. Check-in: ${checkIn}. Check-out: ${checkOut}. Amount: ₹${totalAmount}.`,
    preferred_date: checkIn || undefined,
    guests:         (p.num_guests as number) ?? undefined,
    source:         'oyo',
  }
}

// ─── MakeMyTrip ──────────────────────────────────────────────────────────────
// MMT Extranet sends booking notifications in camelCase
function normalizeMmt(p: Record<string, unknown>): EnquiryInsert {
  const bookingId  = (p.bookingId   as string) ?? (p.booking_id as string) ?? ''
  const checkIn    = (p.checkInDate as string) ?? (p.check_in   as string) ?? ''
  const checkOut   = (p.checkOutDate as string) ?? (p.check_out as string) ?? ''
  const roomType   = (p.roomType    as string) ?? (p.room_type  as string) ?? 'Room'
  const guestName  = (p.guestName   as string) ?? (p.guest_name as string) ?? 'MMT Guest'
  const guestPhone = (p.guestPhone  as string) ?? (p.guest_phone as string) ?? (p.guestMobile as string) ?? '0000000000'
  const guestEmail = (p.guestEmail  as string) ?? (p.guest_email as string) ?? undefined
  const total      = (p.totalAmount as number) ?? (p.total      as number) ?? 0
  const rooms      = (p.numberOfRooms as number) ?? (p.rooms    as number) ?? 1
  const guests     = (p.numberOfGuests as number) ?? (p.guests  as number) ?? undefined

  return {
    name:           guestName,
    phone:          guestPhone,
    email:          guestEmail,
    enquiry_type:   'hotel',
    message:        `[MakeMyTrip Booking #${bookingId}] Room: ${roomType} × ${rooms}. Check-in: ${checkIn}. Check-out: ${checkOut}. Amount: ₹${total}.`,
    preferred_date: checkIn || undefined,
    guests,
    source:         'makemytrip',
  }
}

// ─── Goibibo ─────────────────────────────────────────────────────────────────
// Goibibo (owned by MakeMyGroup) uses a slightly different structure
function normalizeGoibibo(p: Record<string, unknown>): EnquiryInsert {
  const leadPax    = (p.lead_pax as Record<string, string>) ?? {}
  const bookingRef = (p.booking_ref as string) ?? (p.booking_id as string) ?? ''
  const checkIn    = (p.check_in   as string) ?? ''
  const checkOut   = (p.check_out  as string) ?? ''
  const roomCat    = (p.room_category as string) ?? (p.room_type as string) ?? 'Room'
  const amount     = (p.amount as number) ?? (p.total_amount as number) ?? 0
  const pax        = (p.pax_count  as number) ?? undefined

  return {
    name:           leadPax.name   || 'Goibibo Guest',
    phone:          leadPax.mobile || leadPax.phone || '0000000000',
    email:          leadPax.email  || undefined,
    enquiry_type:   'hotel',
    message:        `[Goibibo Booking #${bookingRef}] Room: ${roomCat}. Check-in: ${checkIn}. Check-out: ${checkOut}. Amount: ₹${amount}.`,
    preferred_date: checkIn || undefined,
    guests:         pax,
    source:         'goibibo',
  }
}

// ─── Booking.com ─────────────────────────────────────────────────────────────
// Booking.com Connectivity API (simplified JSON version of OTA Connect)
function normalizeBookingCom(p: Record<string, unknown>): EnquiryInsert {
  const booker      = (p.booker as Record<string, string>) ?? {}
  const reservId    = (p.reservation_id as string) ?? (p.id as string) ?? ''
  const arrival     = (p.arrival    as string) ?? (p.check_in  as string) ?? ''
  const departure   = (p.departure  as string) ?? (p.check_out as string) ?? ''
  const roomName    = (p.room_type_name as string) ?? 'Room'
  const total       = (p.price_total as number) ?? (p.total as number) ?? 0
  const guestCount  = (p.guest_count as number) ?? undefined
  const firstName   = booker.first_name ?? (booker.name ?? 'Booking.com')
  const lastName    = booker.last_name ?? ''
  const phone       = booker.telephone ?? booker.phone ?? '0000000000'

  return {
    name:           `${firstName} ${lastName}`.trim(),
    phone,
    email:          booker.email ?? undefined,
    enquiry_type:   'hotel',
    message:        `[Booking.com Reservation #${reservId}] Room: ${roomName}. Arrival: ${arrival}. Departure: ${departure}. Amount: ₹${total}.`,
    preferred_date: arrival || undefined,
    guests:         guestCount,
    source:         'booking_com',
  }
}

// ─── Cleartrip ───────────────────────────────────────────────────────────────
// Cleartrip Activities / Hotels partner webhook
function normalizeCleartrip(p: Record<string, unknown>): EnquiryInsert {
  const traveler    = (p.lead_traveler as Record<string, string>) ?? {}
  const bookingId   = (p.booking_id   as string) ?? ''
  const packageName = (p.package_name as string) ?? (p.activity_name as string) ?? 'Travel Package'
  const travelDate  = (p.travel_date  as string) ?? (p.date as string) ?? ''
  const travelers   = (p.num_travelers as number) ?? (p.travelers as number) ?? undefined
  const amount      = (p.total_amount as number) ?? (p.amount as number) ?? 0

  return {
    name:           traveler.name  || (p.guest_name as string) || 'Cleartrip Traveler',
    phone:          traveler.phone || traveler.mobile || (p.phone as string) || '0000000000',
    email:          traveler.email || undefined,
    enquiry_type:   'travel',
    message:        `[Cleartrip Booking #${bookingId}] Package: ${packageName}. Date: ${travelDate}. Travelers: ${travelers ?? '?'}. Amount: ₹${amount}.`,
    preferred_date: travelDate || undefined,
    guests:         travelers,
    source:         'cleartrip',
  }
}

// ─── Yatra ───────────────────────────────────────────────────────────────────
function normalizeYatra(p: Record<string, unknown>): EnquiryInsert {
  const bookingId   = (p.booking_id   as string) ?? (p.bookingId as string) ?? ''
  const packageName = (p.package_name as string) ?? (p.packageName as string) ?? 'Holiday Package'
  const travelDate  = (p.travel_date  as string) ?? (p.travelDate as string) ?? ''
  const guestName   = (p.guest_name   as string) ?? (p.guestName  as string) ?? 'Yatra Traveler'
  const guestPhone  = (p.guest_phone  as string) ?? (p.guestPhone as string) ?? (p.mobile as string) ?? '0000000000'
  const guestEmail  = (p.guest_email  as string) ?? (p.guestEmail as string) ?? undefined
  const travelers   = (p.num_travelers as number) ?? (p.guests    as number) ?? undefined
  const amount      = (p.total_amount as number) ?? (p.amount     as number) ?? 0

  return {
    name:           guestName,
    phone:          guestPhone,
    email:          guestEmail,
    enquiry_type:   'travel',
    message:        `[Yatra Booking #${bookingId}] Package: ${packageName}. Date: ${travelDate}. Travelers: ${travelers ?? '?'}. Amount: ₹${amount}.`,
    preferred_date: travelDate || undefined,
    guests:         travelers,
    source:         'yatra',
  }
}

// ─── Generic / fallback ──────────────────────────────────────────────────────
function normalizeGeneric(p: Record<string, unknown>, platform: string): EnquiryInsert {
  const bookingId   = (p.booking_id as string) ?? ''
  const bookingType = ((p.booking_type as string) ?? 'hotel') === 'travel' ? 'travel' : 'hotel'
  const checkIn     = (p.check_in as string) ?? (p.travel_date as string) ?? ''
  const guests      = (p.guests   as number) ?? undefined
  const roomType    = (p.room_type as string) ?? (p.package_name as string) ?? ''
  const amount      = (p.amount   as number) ?? 0

  return {
    name:           (p.guest_name as string) || 'Guest',
    phone:          (p.guest_phone as string) || '0000000000',
    email:          (p.guest_email as string) || undefined,
    enquiry_type:   bookingType,
    message:        [
      bookingId ? `[${platform.toUpperCase()} #${bookingId}]` : `[${platform.toUpperCase()} Booking]`,
      roomType ? `Type: ${roomType}.` : '',
      checkIn ? `Date: ${checkIn}.` : '',
      guests ? `Guests: ${guests}.` : '',
      amount ? `Amount: ₹${amount}.` : '',
      (p.message as string) ?? '',
    ].filter(Boolean).join(' '),
    preferred_date: checkIn || undefined,
    guests,
    source:         platform,
  }
}

// ─── Handler ─────────────────────────────────────────────────────────────────
serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST')    return new Response('Method not allowed', { status: 405 })

  try {
    const url      = new URL(req.url)
    const tenant   = url.searchParams.get('tenant')   || 'sharda'
    const platform = url.searchParams.get('platform') || 'generic'

    // Optional shared secret check
    const secret = Deno.env.get('BOOKING_WEBHOOK_SECRET')
    if (secret) {
      const provided =
        req.headers.get('x-oyo-signature') ||
        req.headers.get('x-mmt-signature') ||
        req.headers.get('x-booking-signature') ||
        req.headers.get('x-webhook-secret') ||
        req.headers.get('authorization')?.replace('Bearer ', '')
      if (provided !== secret) {
        console.error(`[webhook-bookings] Invalid signature from ${platform}`)
        return new Response(JSON.stringify({ error: 'Invalid signature' }), {
          status: 401, headers: { ...CORS, 'Content-Type': 'application/json' }
        })
      }
    }

    const raw = await req.json() as Record<string, unknown>
    console.log(`[webhook-bookings] tenant=${tenant} platform=${platform}`, JSON.stringify(raw).slice(0, 200))

    // Normalise per platform
    let enquiry: EnquiryInsert
    switch (platform) {
      case 'oyo':         enquiry = normalizeOyo(raw);         break
      case 'makemytrip':  enquiry = normalizeMmt(raw);         break
      case 'goibibo':     enquiry = normalizeGoibibo(raw);     break
      case 'booking_com': enquiry = normalizeBookingCom(raw);  break
      case 'cleartrip':   enquiry = normalizeCleartrip(raw);   break
      case 'yatra':       enquiry = normalizeYatra(raw);       break
      default:            enquiry = normalizeGeneric(raw, platform); break
    }

    console.log(`[webhook-bookings] Normalised → name="${enquiry.name}" type="${enquiry.enquiry_type}" phone="${enquiry.phone}"`)

    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    )

    const { data, error } = await supabase
      .from('enquiries')
      .insert({
        tenant_id:      tenant,
        ...enquiry,
        record_type:    'booking',
        status:         'pending',
        is_read:        false,
      })
      .select('id')
      .single()

    if (error) {
      console.error(`[webhook-bookings] Insert error:`, error.message)
      return new Response(JSON.stringify({ error: error.message }), {
        status: 500, headers: { ...CORS, 'Content-Type': 'application/json' }
      })
    }

    console.log(`[webhook-bookings] Inserted enquiry id=${data?.id} source=${platform}`)

    // Respond with 200 so the OTA platform marks it as delivered
    return new Response(JSON.stringify({ success: true, id: data?.id }), {
      status: 200, headers: { ...CORS, 'Content-Type': 'application/json' }
    })

  } catch (err) {
    console.error('[webhook-bookings] Unexpected error:', err)
    return new Response(JSON.stringify({ error: 'Internal server error' }), {
      status: 500, headers: { ...CORS, 'Content-Type': 'application/json' }
    })
  }
})
