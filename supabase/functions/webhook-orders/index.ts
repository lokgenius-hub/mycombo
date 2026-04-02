/**
 * SUPABASE EDGE FUNCTION — webhook-orders
 * ═══════════════════════════════════════
 *
 * Receives orders from Zomato, Swiggy (or any 3rd-party aggregator)
 * and inserts them into the `third_party_orders` table.
 *
 * Admin panel will pick them up via Supabase Realtime and play the alarm.
 *
 * ── DEPLOY ──────────────────────────────────────────────────────────────────
 * 1. Install Supabase CLI:  npm install -g supabase
 * 2. Login:                 supabase login
 * 3. Link project:          supabase link --project-ref YOUR_PROJECT_REF
 * 4. Deploy function:       supabase functions deploy webhook-orders --no-verify-jwt
 *    (--no-verify-jwt is needed so Zomato/Swiggy can call without auth tokens)
 * 5. Set your webhook secret:
 *    supabase secrets set WEBHOOK_SECRET=your_secret_here
 *
 * ── REGISTER IN ZOMATO PARTNER PORTAL ───────────────────────────────────────
 * Webhook URL:
 *   https://YOUR_PROJECT_REF.supabase.co/functions/v1/webhook-orders?tenant=raj-darbar
 * HTTP Method: POST
 * Content-Type: application/json
 *
 * ── REGISTER IN SWIGGY PARTNER PORTAL ───────────────────────────────────────
 * Same URL — just use &platform=swiggy as a query param, OR the function will
 * auto-detect from the payload structure.
 *
 * ── ENVIRONMENT VARIABLES ───────────────────────────────────────────────────
 * SUPABASE_URL          — set automatically by Supabase
 * SUPABASE_SERVICE_ROLE_KEY — set automatically by Supabase
 * WEBHOOK_SECRET        — optional shared secret (set in supabase secrets)
 */

import { serve }         from 'https://deno.land/std@0.177.0/http/server.ts'
import { createClient }  from 'https://esm.sh/@supabase/supabase-js@2'

// ─── Types ────────────────────────────────────────────────────────────────────
interface ZomatoItem {
  name: string
  quantity: number
  price: number
  item_id?: string
}

interface SwiggyItem {
  name: string
  quantity: number
  externalPrice: number
  itemId?: string
}

interface ZomatoPayload {
  order_id: string
  restaurant_id?: string
  customer?: { name?: string; phone?: string }
  delivery_address?: { address?: string }
  order_items?: ZomatoItem[]
  subtotal?: number
  platform_fee?: number
  order_total?: number
  status?: string
}

interface SwiggyPayload {
  orderId: string
  restaurantId?: string
  customerDetails?: { name?: string; mobile?: string }
  deliveryAddress?: { address?: string }
  cartItems?: SwiggyItem[]
  orderTotal?: number
  deliveryFee?: number
  status?: string
}

// ─── Normalise ─────────────────────────────────────────────────────────────
function normalizeZomato(payload: ZomatoPayload) {
  const items = (payload.order_items ?? []).map((i) => ({
    name: i.name,
    qty: i.quantity,
    price: i.price,
  }))
  const subtotal  = payload.subtotal      ?? items.reduce((s, i) => s + i.price * i.qty, 0)
  const platFee   = payload.platform_fee  ?? 0
  const total     = payload.order_total   ?? subtotal + platFee
  return {
    platform:          'zomato' as const,
    external_order_id: String(payload.order_id),
    customer_name:     payload.customer?.name     ?? 'Zomato Customer',
    customer_phone:    payload.customer?.phone    ?? null,
    delivery_address:  payload.delivery_address?.address ?? null,
    items,
    subtotal,
    platform_fee: platFee,
    total,
    status: 'new' as const,
    is_read: false,
  }
}

function normalizeSwiggy(payload: SwiggyPayload) {
  const items = (payload.cartItems ?? []).map((i) => ({
    name: i.name,
    qty: i.quantity,
    price: i.externalPrice,
  }))
  const subtotal = items.reduce((s, i) => s + i.price * i.qty, 0)
  const platFee  = payload.deliveryFee ?? 0
  const total    = payload.orderTotal  ?? subtotal + platFee
  return {
    platform:          'swiggy' as const,
    external_order_id: String(payload.orderId),
    customer_name:     payload.customerDetails?.name  ?? 'Swiggy Customer',
    customer_phone:    payload.customerDetails?.mobile ?? null,
    delivery_address:  payload.deliveryAddress?.address ?? null,
    items,
    subtotal,
    platform_fee: platFee,
    total,
    status: 'new' as const,
    is_read: false,
  }
}

// ─── CORS ─────────────────────────────────────────────────────────────────────
const CORS = {
  'Access-Control-Allow-Origin':  '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Authorization, Content-Type, x-zomato-signature, x-swiggy-signature',
}

// ─── Handler ──────────────────────────────────────────────────────────────────
serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 })

  try {
    const url        = new URL(req.url)
    const tenant     = url.searchParams.get('tenant') || 'sharda'
    let   platform   = url.searchParams.get('platform') || 'zomato'

    // Optional: verify shared secret from Zomato/Swiggy
    const secret     = Deno.env.get('WEBHOOK_SECRET')
    if (secret) {
      const provided =
        req.headers.get('x-zomato-signature') ||
        req.headers.get('x-swiggy-signature')  ||
        req.headers.get('x-webhook-secret')
      if (provided !== secret) {
        return new Response(JSON.stringify({ error: 'Invalid signature' }), {
          status: 401, headers: { ...CORS, 'Content-Type': 'application/json' }
        })
      }
    }

    const rawPayload = await req.json()

    // Auto-detect platform from payload structure
    if (!url.searchParams.has('platform')) {
      if ('order_id' in rawPayload && 'order_items' in rawPayload) platform = 'zomato'
      else if ('orderId' in rawPayload && 'cartItems' in rawPayload) platform = 'swiggy'
    }

    // Normalise
    let normalised: ReturnType<typeof normalizeZomato> | ReturnType<typeof normalizeSwiggy>
    if (platform === 'swiggy') {
      normalised = normalizeSwiggy(rawPayload as SwiggyPayload)
    } else {
      normalised = normalizeZomato(rawPayload as ZomatoPayload)
    }

    // Insert into Supabase
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    )

    const { data, error } = await supabase
      .from('third_party_orders')
      .insert({
        tenant_id:    tenant,
        raw_payload:  rawPayload,
        ...normalised,
      })
      .select('id')
      .single()

    if (error) {
      console.error('[webhook-orders] Insert error:', error.message)
      return new Response(JSON.stringify({ error: error.message }), {
        status: 500, headers: { ...CORS, 'Content-Type': 'application/json' }
      })
    }

    console.log(`[webhook-orders] Inserted ${platform} order:`, data?.id)

    return new Response(JSON.stringify({ success: true, id: data?.id }), {
      status: 200, headers: { ...CORS, 'Content-Type': 'application/json' }
    })
  } catch (err) {
    console.error('[webhook-orders] Unexpected error:', err)
    return new Response(JSON.stringify({ error: 'Internal server error' }), {
      status: 500, headers: { ...CORS, 'Content-Type': 'application/json' }
    })
  }
})
