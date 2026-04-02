/**
 * SUPABASE EDGE FUNCTION — forward-order
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Triggered by a Supabase Database Webhook whenever a new row is inserted
 * into `online_orders` OR `third_party_orders`.
 *
 * It fetches all active `webhook_configs` for the tenant and POSTs the
 * normalised order payload to each URL — so PetPooja, Posist, Rista,
 * your own Express server, WhatsApp gateway, etc. all receive it instantly.
 *
 * ── DEPLOY ───────────────────────────────────────────────────────────────
 *   supabase functions deploy forward-order --no-verify-jwt
 *
 * ── WIRE THE TRIGGER (once, in Supabase Dashboard) ───────────────────────
 * 1. Open Supabase Dashboard → Database → Webhooks
 * 2. Click "Create a new hook"
 * 3. Name: forward-new-order
 *    Table: online_orders          Event: INSERT
 *    Type:  Supabase Edge Functions
 *    Function: forward-order
 * 4. Repeat for table: third_party_orders
 *
 * ── PAYLOAD SENT TO EACH WEBHOOK URL ─────────────────────────────────────
 * {
 *   "event":       "new_order",
 *   "platform":    "website" | "zomato" | "swiggy" | ...,
 *   "tenant_id":   "raj-darbar",
 *   "order": {
 *     "id":           "uuid",
 *     "order_number": "WEB-260401-143022",
 *     "customer_name": "Rahul Sharma",
 *     "phone":         "+919876543210",
 *     "order_type":    "dine-in" | "takeaway" | "delivery",
 *     "table_name":    "T-3",
 *     "items": [
 *       { "name": "Butter Chicken", "qty": 2, "price": 340 }
 *     ],
 *     "subtotal": 680,
 *     "tax":      34,
 *     "total":    714,
 *     "special_notes": ""
 *   }
 * }
 *
 * ── PETPUJA INTEGRATION ───────────────────────────────────────────────────
 * PetPooja (petpooja.com) allows pushing orders via their Open API.
 * 1. Register as a PetPooja integration partner at:
 *    https://www.petpooja.com/integration-partner
 * 2. Get your API endpoint + token.
 * 3. In Admin → Webhooks, add:
 *    Name: PetPooja  |  Platform: PetPooja  |  URL: <their API endpoint>
 *    Secret: Bearer <your_token>
 * The forward-order function already converts to a PetPooja-compatible
 * payload when platform === 'petpuja' (see normalisePetPooja below).
 *
 * ── OTHER APPS ────────────────────────────────────────────────────────────
 * • Posist / Rista / EazyDiner: same approach — add their webhook URL
 * • Your own Node/Python server: just read the JSON body
 * • WhatsApp Cloud API: point URL to https://graph.facebook.com/v18.0/<PHONE_ID>/messages
 *   (use a small proxy Edge Function to reformat for WhatsApp template messages)
 */

import { serve }        from 'https://deno.land/std@0.177.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

// ─── Types ────────────────────────────────────────────────────────────────────
interface OrderRecord {
  id: string
  tenant_id: string
  order_number?: string
  customer_name?: string
  phone?: string
  order_type?: string
  table_name?: string
  delivery_address?: string
  items?: { name: string; qty: number; price: number }[]
  subtotal?: number
  tax?: number
  total?: number
  special_notes?: string
  platform?: string
  source?: string
  created_at: string
}

interface WebhookConfig {
  id: string
  tenant_id: string
  name: string
  platform: string
  url: string
  secret?: string
  trigger_on: string[]
  is_active: boolean
}

interface DatabaseWebhookPayload {
  type: 'INSERT' | 'UPDATE'
  table: string
  schema: string
  record: OrderRecord
  old_record?: OrderRecord
}

// ─── Normalise for generic receivers ──────────────────────────────────────────
function buildGenericPayload(record: OrderRecord, table: string) {
  return {
    event:     'new_order',
    platform:  record.platform ?? (table === 'third_party_orders' ? 'aggregator' : 'website'),
    tenant_id: record.tenant_id,
    order: {
      id:            record.id,
      order_number:  record.order_number,
      customer_name: record.customer_name,
      phone:         record.phone,
      order_type:    record.order_type ?? 'dine-in',
      table_name:    record.table_name,
      delivery_address: record.delivery_address,
      items:         record.items ?? [],
      subtotal:      record.subtotal ?? 0,
      tax:           record.tax ?? 0,
      total:         record.total ?? 0,
      special_notes: record.special_notes,
      created_at:    record.created_at,
    },
  }
}

// ─── PetPooja-compatible payload ──────────────────────────────────────────────
// PetPooja Open API expects orders in their own schema.
// Adapt this to the exact spec provided by your PetPooja account manager.
function buildPetPoojaPayload(record: OrderRecord) {
  return {
    orderSource:    'ONLINE',
    orderType:      record.order_type === 'delivery' ? 'DELIVERY' : (record.order_type === 'takeaway' ? 'TAKEAWAY' : 'DINE_IN'),
    tableNumber:    record.table_name ?? '',
    customerName:   record.customer_name ?? '',
    customerMobile: record.phone ?? '',
    deliveryAddress: record.delivery_address ?? '',
    items: (record.items ?? []).map(i => ({
      itemName:  i.name,
      quantity:  i.qty,
      unitPrice: i.price,
      totalPrice: i.price * i.qty,
    })),
    subTotal:    record.subtotal  ?? 0,
    taxAmount:   record.tax       ?? 0,
    grandTotal:  record.total     ?? 0,
    orderNote:   record.special_notes ?? '',
    externalOrderId: record.order_number ?? record.id,
  }
}

// ─── CORS ─────────────────────────────────────────────────────────────────────
const CORS = {
  'Access-Control-Allow-Origin':  '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
}

// ─── Handler ──────────────────────────────────────────────────────────────────
serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })

  try {
    const body = await req.json() as DatabaseWebhookPayload
    const { record, table } = body

    if (!record?.tenant_id) {
      return new Response('Missing record', { status: 400 })
    }

    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    )

    // Fetch all active webhook configs for this tenant
    const { data: webhooks } = await supabase
      .from('webhook_configs')
      .select('*')
      .eq('tenant_id', record.tenant_id)
      .eq('is_active', true)
      .contains('trigger_on', ['new_order'])

    if (!webhooks || webhooks.length === 0) {
      console.log(`[forward-order] No active webhooks for tenant ${record.tenant_id}`)
      return new Response(JSON.stringify({ forwarded: 0 }), { status: 200, headers: CORS })
    }

    // Fire all webhooks concurrently
    const results = await Promise.allSettled(
      (webhooks as WebhookConfig[]).map(async (wh) => {
        // Build payload based on platform
        const payload = wh.platform === 'petpuja'
          ? buildPetPoojaPayload(record)
          : buildGenericPayload(record, table ?? 'online_orders')

        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
          'User-Agent': 'ShardaPalace-Webhook/1.0',
        }

        // Attach secret as Bearer token (most common) or X-Webhook-Secret
        if (wh.secret) {
          headers['Authorization'] = wh.secret.startsWith('Bearer ')
            ? wh.secret
            : `Bearer ${wh.secret}`
          headers['X-Webhook-Secret'] = wh.secret
        }

        const res = await fetch(wh.url, {
          method:  'POST',
          headers,
          body:    JSON.stringify(payload),
          signal:  AbortSignal.timeout(8000), // 8 s timeout per webhook
        })

        // Update last_called + last_status in DB
        await supabase.from('webhook_configs').update({
          last_called:  new Date().toISOString(),
          last_status:  res.status,
        }).eq('id', wh.id)

        if (!res.ok) {
          const text = await res.text().catch(() => '')
          console.error(`[forward-order] Webhook "${wh.name}" responded ${res.status}: ${text}`)
          throw new Error(`${res.status} ${res.statusText}`)
        }

        console.log(`[forward-order] Webhook "${wh.name}" delivered → ${res.status}`)
        return { name: wh.name, status: res.status }
      })
    )

    const ok     = results.filter(r => r.status === 'fulfilled').length
    const failed = results.filter(r => r.status === 'rejected').length

    return new Response(
      JSON.stringify({ forwarded: ok, failed }),
      { status: 200, headers: { ...CORS, 'Content-Type': 'application/json' } }
    )
  } catch (err) {
    console.error('[forward-order] Error:', err)
    return new Response(JSON.stringify({ error: String(err) }), {
      status: 500, headers: { ...CORS, 'Content-Type': 'application/json' },
    })
  }
})
