'use client'

import { useState, useEffect, useRef, useCallback } from 'react'
import {
  ShoppingBag, Bell, BellOff, RefreshCw,
  Bike, Package2, Utensils, Phone,
  X, ExternalLink, AlertCircle, Circle,
} from 'lucide-react'
import { getSupabaseAdmin, getActiveTenant } from '@/lib/supabase-admin-client'

// ─── Types ────────────────────────────────────────────────────────────────────
type OrderStatus = 'new' | 'acknowledged' | 'preparing' | 'ready' | 'delivered' | 'cancelled'
type Platform    = 'website' | 'zomato' | 'swiggy' | 'manual' | 'other'

type OrderItem = {
  id: string
  name: string
  qty: number
  price: number
  is_veg?: boolean
}

type Order = {
  id: string
  order_number: string
  customer_name: string
  phone: string
  order_type: 'dine-in' | 'takeaway' | 'delivery'
  table_name?: string
  delivery_address?: string
  items: OrderItem[]
  subtotal: number
  tax: number
  total: number
  special_notes?: string
  status: OrderStatus
  is_read: boolean
  platform?: Platform
  external_order_id?: string
  platform_fee?: number
  created_at: string
  source: 'online' | 'third_party'
}

// ─── Status config ─────────────────────────────────────────────────────────
const STATUS_CONFIG: Record<OrderStatus, { label: string; color: string; bg: string; next?: OrderStatus }> = {
  new:          { label: 'New',          color: 'text-red-400',    bg: 'bg-red-500/10 border-red-500/30',    next: 'acknowledged' },
  acknowledged: { label: 'Acknowledged', color: 'text-yellow-400', bg: 'bg-yellow-500/10 border-yellow-500/30', next: 'preparing' },
  preparing:    { label: 'Preparing',    color: 'text-blue-400',   bg: 'bg-blue-500/10 border-blue-500/30',  next: 'ready' },
  ready:        { label: 'Ready',        color: 'text-green-400',  bg: 'bg-green-500/10 border-green-500/30', next: 'delivered' },
  delivered:    { label: 'Delivered',    color: 'text-white/40',   bg: 'bg-white/5 border-white/10' },
  cancelled:    { label: 'Cancelled',    color: 'text-red-300/50', bg: 'bg-red-500/5 border-red-500/10' },
}

const PLATFORM_COLORS: Record<string, string> = {
  website:     'text-blue-400 bg-blue-500/10 border-blue-500/20',
  zomato:      'text-red-400  bg-red-500/10  border-red-500/20',
  swiggy:      'text-orange-400 bg-orange-500/10 border-orange-500/20',
  manual:      'text-white/50  bg-white/5    border-white/10',
}

// ─── Web Audio alarm ─────────────────────────────────────────────────────────
// Singleton AudioContext — created once, resumed on first user interaction.
// Browsers block audio until user gesture; keeping one ctx avoids the
// "new context per call" race that leaves every context suspended.
let _audioCtx: AudioContext | null = null

function getAudioCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null
  if (!_audioCtx) {
    try {
      _audioCtx = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)()
    } catch { return null }
  }
  return _audioCtx
}

// Call this on any user click to unlock audio for the session
export function unlockAudio() {
  const ctx = getAudioCtx()
  if (ctx && ctx.state === 'suspended') ctx.resume()
}

function playAlarm() {
  try {
    const ctx = getAudioCtx()
    if (!ctx) return
    if (ctx.state === 'suspended') ctx.resume()
    const beep = (freq: number, start: number, dur: number) => {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.frequency.value = freq
      osc.type = 'sine'
      gain.gain.setValueAtTime(0.4, ctx.currentTime + start)
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + start + dur)
      osc.start(ctx.currentTime + start)
      osc.stop(ctx.currentTime + start + dur)
    }
    beep(880,  0,    0.12)
    beep(1100, 0.15, 0.12)
    beep(880,  0.30, 0.12)
    beep(1100, 0.45, 0.20)
  } catch { /* blocked by browser */ }
}

export { playAlarm }

// ─────────────────────────────────────────────────────────────────────────────

export default function AdminOrdersPage() {
  const tenant = getActiveTenant()
  const [orders, setOrders] = useState<Order[]>([])
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState<'all' | OrderStatus | 'zomato' | 'swiggy'>('all')
  const [selected, setSelected] = useState<Order | null>(null)
  const [alarmEnabled, setAlarmEnabled] = useState(true)
  const [audioUnlocked, setAudioUnlocked] = useState(false)
  const [unreadCount, setUnreadCount] = useState(0)
  const alarmRef = useRef(alarmEnabled)
  alarmRef.current = alarmEnabled

  // Unlock AudioContext on first click anywhere on this page
  useEffect(() => {
    const handler = () => {
      unlockAudio()
      setAudioUnlocked(true)
    }
    window.addEventListener('click', handler, { once: true })
    window.addEventListener('touchstart', handler, { once: true })
    return () => {
      window.removeEventListener('click', handler)
      window.removeEventListener('touchstart', handler)
    }
  }, [])

  // ── Fetch orders (both online + third-party) ──────────────────────────────
  const fetchOrders = useCallback(async () => {
    const sb = getSupabaseAdmin()
    const [webRes, tpRes] = await Promise.all([
      sb.from('online_orders')
        .select('*')
        .eq('tenant_id', tenant)
        .order('created_at', { ascending: false })
        .limit(100),
      sb.from('third_party_orders')
        .select('*')
        .eq('tenant_id', tenant)
        .order('created_at', { ascending: false })
        .limit(100),
    ])

    const webOrders: Order[] = (webRes.data ?? []).map((o) => ({
      ...o,
      platform: 'website' as Platform,
      source: 'online' as const,
    }))
    const tpOrders: Order[] = (tpRes.data ?? []).map((o) => ({
      ...o,
      source: 'third_party' as const,
    }))

    const all = [...webOrders, ...tpOrders].sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    )
    setOrders(all)
    setUnreadCount(all.filter(o => !o.is_read && o.status === 'new').length)
    setLoading(false)
  }, [tenant])

  useEffect(() => { fetchOrders() }, [fetchOrders])

  // ── Supabase Realtime subscription ─────────────────────────────────────────
  useEffect(() => {
    const sb = getSupabaseAdmin()

    const channel = sb
      .channel(`admin-orders-${tenant}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'online_orders',       filter: `tenant_id=eq.${tenant}` }, (payload) => {
        const newOrder: Order = { ...payload.new as Order, platform: 'website', source: 'online' }
        setOrders(prev => {
          const exists = prev.find(o => o.id === newOrder.id)
          return exists ? prev : [newOrder, ...prev]
        })
        setUnreadCount(c => c + 1)
        if (alarmRef.current) playAlarm()

        // Browser notification (if permission granted)
        if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
          new Notification('🛒 New Order!', {
            body: `${newOrder.customer_name} placed an order — ₹${newOrder.total}`,
            icon: '/favicon.ico',
          })
        }
      })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'third_party_orders', filter: `tenant_id=eq.${tenant}` }, (payload) => {
        const newOrder: Order = { ...payload.new as Order, source: 'third_party' }
        setOrders(prev => {
          const exists = prev.find(o => o.id === newOrder.id)
          return exists ? prev : [newOrder, ...prev]
        })
        setUnreadCount(c => c + 1)
        if (alarmRef.current) playAlarm()
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'online_orders',       filter: `tenant_id=eq.${tenant}` }, (payload) => {
        setOrders(prev => prev.map(o => o.id === payload.new.id ? { ...o, ...payload.new as Order, source: 'online' } : o))
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'third_party_orders', filter: `tenant_id=eq.${tenant}` }, (payload) => {
        setOrders(prev => prev.map(o => o.id === payload.new.id ? { ...o, ...payload.new as Order, source: 'third_party' } : o))
      })
      .subscribe()

    return () => { sb.removeChannel(channel) }
  }, [tenant])

  // Ask for notification permission on mount
  useEffect(() => {
    if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
      Notification.requestPermission()
    }
  }, [])

  // ── Status update ──────────────────────────────────────────────────────────
  async function updateStatus(order: Order, newStatus: OrderStatus) {
    const sb = getSupabaseAdmin()
    const table = order.source === 'online' ? 'online_orders' : 'third_party_orders'
    await sb.from(table).update({ status: newStatus, is_read: true, updated_at: new Date().toISOString() }).eq('id', order.id)
    setOrders(prev => prev.map(o => o.id === order.id ? { ...o, status: newStatus, is_read: true } : o))
    if (selected?.id === order.id) setSelected({ ...order, status: newStatus, is_read: true })
    if (newStatus !== 'new') setUnreadCount(c => Math.max(0, c - (order.is_read ? 0 : 1)))
  }

  async function markRead(order: Order) {
    if (order.is_read) return
    const sb = getSupabaseAdmin()
    const table = order.source === 'online' ? 'online_orders' : 'third_party_orders'
    await sb.from(table).update({ is_read: true }).eq('id', order.id)
    setOrders(prev => prev.map(o => o.id === order.id ? { ...o, is_read: true } : o))
    setUnreadCount(c => Math.max(0, c - 1))
  }

  // ── Filtered orders ────────────────────────────────────────────────────────
  const filtered = orders.filter(o => {
    if (filter === 'all')    return true
    if (filter === 'zomato') return o.platform === 'zomato'
    if (filter === 'swiggy') return o.platform === 'swiggy'
    return o.status === filter
  })

  // ── Order type icon ────────────────────────────────────────────────────────
  const OrderTypeIcon = ({ type }: { type: string }) => {
    if (type === 'delivery')  return <Bike className="w-3.5 h-3.5" />
    if (type === 'takeaway') return <Package2 className="w-3.5 h-3.5" />
    return <Utensils className="w-3.5 h-3.5" />
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="w-8 h-8 border-2 border-[var(--primary)]/30 border-t-[var(--primary)] rounded-full animate-spin" />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* ── Header ── */}
      <div className="flex flex-wrap items-center gap-4">
        <div className="flex items-center gap-3">
          <ShoppingBag className="w-6 h-6 text-[var(--primary)]" />
          <div>
            <h1 className="text-2xl font-bold text-white">Online Orders</h1>
            <p className="text-white/40 text-sm">Website orders + Zomato / Swiggy — live updates</p>
          </div>
          {unreadCount > 0 && (
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-red-500 text-white animate-pulse">
              {unreadCount} new
            </span>
          )}
        </div>
        <div className="ml-auto flex items-center gap-2">
          <button
            onClick={() => { setAlarmEnabled(e => !e); unlockAudio(); playAlarm() }}
            title={alarmEnabled ? 'Mute alarm' : 'Unmute alarm'}
            className={`flex items-center gap-2 px-3 py-2 rounded-xl border text-sm transition-colors ${
              alarmEnabled
                ? 'border-[var(--primary)]/30 bg-[var(--primary)]/10 text-[var(--primary)]'
                : 'border-white/10 bg-white/5 text-white/40'
            }`}
          >
            {alarmEnabled ? <Bell className="w-4 h-4" /> : <BellOff className="w-4 h-4" />}
            {alarmEnabled ? 'Alarm On' : 'Alarm Off'}
          </button>
          {!audioUnlocked && alarmEnabled && (
            <span className="text-[10px] text-yellow-400/70 bg-yellow-500/10 border border-yellow-500/20 rounded-lg px-2 py-1">
              Click &quot;Alarm On&quot; to enable sound
            </span>
          )}
          <button onClick={fetchOrders} className="flex items-center gap-2 px-3 py-2 rounded-xl border border-white/10 bg-white/5 text-white/60 hover:text-white text-sm transition-colors">
            <RefreshCw className="w-4 h-4" />
            Refresh
          </button>
        </div>
      </div>

      {/* ── Filter tabs ── */}
      <div className="flex flex-wrap gap-2">
        {([
          { key: 'all',          label: 'All',          count: orders.length },
          { key: 'new',          label: 'New',          count: orders.filter(o => o.status === 'new').length },
          { key: 'acknowledged', label: 'Acknowledged', count: orders.filter(o => o.status === 'acknowledged').length },
          { key: 'preparing',    label: 'Preparing',    count: orders.filter(o => o.status === 'preparing').length },
          { key: 'ready',        label: 'Ready',        count: orders.filter(o => o.status === 'ready').length },
          { key: 'delivered',    label: 'Delivered',    count: orders.filter(o => o.status === 'delivered').length },
          { key: 'zomato',       label: 'Zomato',       count: orders.filter(o => o.platform === 'zomato').length },
          { key: 'swiggy',       label: 'Swiggy',       count: orders.filter(o => o.platform === 'swiggy').length },
        ] as { key: string; label: string; count: number }[]).map(tab => (
          <button
            key={tab.key}
            onClick={() => setFilter(tab.key as typeof filter)}
            className={`flex items-center gap-2 px-3 py-1.5 rounded-xl text-sm border transition-colors ${
              filter === tab.key
                ? 'border-[var(--primary)]/50 bg-[var(--primary)]/10 text-[var(--primary)]'
                : 'border-white/10 bg-white/5 text-white/50 hover:text-white'
            }`}
          >
            {tab.label}
            {tab.count > 0 && (
              <span className={`text-xs px-1.5 py-0.5 rounded-full ${
                filter === tab.key ? 'bg-[var(--primary)]/20' : 'bg-white/10'
              }`}>{tab.count}</span>
            )}
          </button>
        ))}
      </div>

      {/* ── Orders list ── */}
      {filtered.length === 0 ? (
        <div className="py-24 text-center text-white/30">
          <ShoppingBag className="w-14 h-14 mx-auto mb-4 opacity-20" />
          <p className="text-lg">No orders yet</p>
          <p className="text-sm mt-1">New orders will appear here in real-time</p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map(order => {
            const sc = STATUS_CONFIG[order.status] ?? STATUS_CONFIG.new
            const isNew = order.status === 'new' && !order.is_read
            return (
              <div
                key={order.id}
                onClick={() => { setSelected(order); markRead(order) }}
                className={`relative flex items-start gap-4 p-4 rounded-2xl border cursor-pointer transition-all hover:border-white/15 ${
                  isNew ? 'border-red-500/40 bg-red-500/5' : 'border-white/[0.06] bg-white/[0.02]'
                }`}
              >
                {/* Unread dot */}
                {isNew && (
                  <span className="absolute right-4 top-4 w-2.5 h-2.5 rounded-full bg-red-400 animate-pulse" />
                )}

                {/* Icon */}
                <div className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${sc.bg}`}>
                  <OrderTypeIcon type={order.order_type} />
                </div>

                {/* Info */}
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 mb-1">
                    <span className="text-white font-semibold text-sm">{order.customer_name}</span>
                    <span className="text-white/30 text-xs">{order.order_number}</span>
                    {order.platform && order.platform !== 'website' && (
                      <span className={`text-xs px-2 py-0.5 rounded-full border font-medium ${PLATFORM_COLORS[order.platform] ?? 'text-white/40 bg-white/5 border-white/10'}`}>
                        {order.platform.charAt(0).toUpperCase() + order.platform.slice(1)}
                      </span>
                    )}
                  </div>
                  <p className="text-white/50 text-xs mb-2">
                    {order.order_type === 'dine-in' && order.table_name ? `Table: ${order.table_name}` : ''}
                    {order.order_type === 'takeaway' ? 'Takeaway' : ''}
                    {order.order_type === 'delivery' ? `Delivery: ${order.delivery_address ?? '—'}` : ''}
                    {' · '}
                    {order.items?.length ?? 0} items
                    {' · '}
                    {new Date(order.created_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <span className={`inline-flex items-center gap-1 text-xs px-2 py-1 rounded-lg border font-medium ${sc.color} ${sc.bg}`}>
                      <Circle className="w-1.5 h-1.5 fill-current" />
                      {sc.label}
                    </span>
                    {sc.next && (
                      <button
                        onClick={e => { e.stopPropagation(); updateStatus(order, sc.next as OrderStatus) }}
                        className="text-xs px-3 py-1 rounded-lg border border-[var(--primary)]/30 bg-[var(--primary)]/10 text-[var(--primary)] hover:bg-[var(--primary)]/20 transition-colors font-medium"
                      >
                        → {STATUS_CONFIG[sc.next].label}
                      </button>
                    )}
                    {order.status !== 'cancelled' && order.status !== 'delivered' && (
                      <button
                        onClick={e => { e.stopPropagation(); updateStatus(order, 'cancelled') }}
                        className="text-xs px-3 py-1 rounded-lg border border-red-500/20 bg-red-500/5 text-red-400/60 hover:text-red-400 transition-colors"
                      >
                        Cancel
                      </button>
                    )}
                  </div>
                </div>

                {/* Total */}
                <div className="text-right shrink-0">
                  <p className="text-[var(--primary)] font-black text-lg">₹{order.total}</p>
                  {order.phone && (
                    <a href={`tel:${order.phone}`} onClick={e => e.stopPropagation()}
                      className="text-white/30 hover:text-white/60 text-xs flex items-center gap-1 justify-end mt-1 transition-colors">
                      <Phone className="w-3 h-3" />{order.phone}
                    </a>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* ── Order detail modal ── */}
      {selected && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={() => setSelected(null)} />
          <div className="relative w-full max-w-lg bg-[#0d0d20] border border-white/10 rounded-3xl overflow-hidden max-h-[90vh] flex flex-col">
            {/* Header */}
            <div className="flex items-center gap-3 px-5 py-4 border-b border-white/[0.06]">
              <ShoppingBag className="w-5 h-5 text-[var(--primary)]" />
              <div className="flex-1">
                <p className="text-white font-semibold">{selected.customer_name}</p>
                <p className="text-white/40 text-xs">{selected.order_number}
                  {selected.external_order_id ? ` · ${selected.external_order_id}` : ''}
                </p>
              </div>
              <button onClick={() => setSelected(null)} className="w-8 h-8 rounded-full bg-white/5 flex items-center justify-center text-white/50 hover:text-white transition-colors">
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {/* Meta */}
              <div className="grid grid-cols-2 gap-3">
                {[
                  { label: 'Status',    value: STATUS_CONFIG[selected.status]?.label ?? selected.status },
                  { label: 'Type',      value: selected.order_type },
                  { label: 'Phone',     value: selected.phone },
                  { label: 'Platform',  value: selected.platform ?? 'website' },
                  selected.table_name        ? { label: 'Table',    value: selected.table_name }        : null,
                  selected.delivery_address  ? { label: 'Address',  value: selected.delivery_address }  : null,
                ].filter(Boolean).map((row, i) => (
                  <div key={i} className="glass rounded-xl px-3 py-2">
                    <p className="text-white/30 text-xs">{row!.label}</p>
                    <p className="text-white/80 text-sm font-medium capitalize">{row!.value}</p>
                  </div>
                ))}
              </div>

              {/* Items */}
              <div>
                <p className="text-white/50 text-xs uppercase tracking-wider mb-2">Items</p>
                <div className="space-y-2">
                  {(selected.items ?? []).map((item, i) => (
                    <div key={i} className="flex items-center gap-3">
                      {typeof item.is_veg !== 'undefined' && (
                        <span className="w-3 h-3 rounded-sm shrink-0"
                          style={{ backgroundColor: item.is_veg ? '#22c55e' : '#ef4444' }} />
                      )}
                      <span className="flex-1 text-white/70 text-sm">{item.name}</span>
                      <span className="text-white/40 text-sm">×{item.qty}</span>
                      <span className="text-white/80 text-sm font-medium w-16 text-right">₹{(item.price ?? 0) * (item.qty ?? 1)}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Totals */}
              <div className="glass rounded-xl p-3 space-y-1.5 text-sm">
                <div className="flex justify-between text-white/50">
                  <span>Subtotal</span><span>₹{selected.subtotal}</span>
                </div>
                {(selected.tax ?? 0) > 0 && (
                  <div className="flex justify-between text-white/50">
                    <span>Tax</span><span>₹{selected.tax}</span>
                  </div>
                )}
                {(selected.platform_fee ?? 0) > 0 && (
                  <div className="flex justify-between text-white/50">
                    <span>Platform Fee</span><span>₹{selected.platform_fee}</span>
                  </div>
                )}
                <div className="flex justify-between text-white font-bold text-base pt-1 border-t border-white/[0.06]">
                  <span>Total</span><span className="text-[var(--primary)]">₹{selected.total}</span>
                </div>
              </div>

              {/* Notes */}
              {selected.special_notes && (
                <div className="glass rounded-xl p-3 flex gap-2">
                  <AlertCircle className="w-4 h-4 text-yellow-400 shrink-0 mt-0.5" />
                  <p className="text-white/60 text-sm">{selected.special_notes}</p>
                </div>
              )}

              {/* Time */}
              <p className="text-white/25 text-xs text-center">
                Placed at {new Date(selected.created_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}
              </p>
            </div>

            {/* Action buttons */}
            <div className="p-4 border-t border-white/[0.06] space-y-2 bg-[#0a0a1a]">
              <div className="grid grid-cols-3 gap-2">
                {(['acknowledged','preparing','ready','delivered'] as OrderStatus[]).map(s => {
                  const sc = STATUS_CONFIG[s]
                  const isActive = selected.status === s
                  return (
                    <button key={s}
                      onClick={() => updateStatus(selected, s)}
                      disabled={isActive}
                      className={`py-2 rounded-xl text-xs font-medium border transition-all ${
                        isActive
                          ? `${sc.bg} ${sc.color} cursor-default`
                          : 'border-white/10 bg-white/5 text-white/50 hover:text-white hover:bg-white/10'
                      }`}>
                      {sc.label}
                    </button>
                  )
                })}
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => updateStatus(selected, 'cancelled')}
                  disabled={selected.status === 'cancelled'}
                  className="flex-1 py-2 rounded-xl text-sm border border-red-500/20 text-red-400/60 hover:text-red-400 hover:border-red-500/40 transition-colors"
                >
                  Cancel Order
                </button>
                {selected.phone && (
                  <a href={`tel:${selected.phone}`}
                    className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm border border-white/10 bg-white/5 text-white/60 hover:text-white transition-colors">
                    <Phone className="w-4 h-4" />
                    Call
                  </a>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── Zomato/Swiggy webhook info banner ── */}
      <div className="glass rounded-2xl p-5 border border-white/[0.06]">
        <div className="flex items-start gap-3">
          <ExternalLink className="w-5 h-5 text-[var(--primary)] shrink-0 mt-0.5" />
          <div className="flex-1">
            <p className="text-white/70 font-semibold text-sm mb-1">Zomato / Swiggy Webhook</p>
            <p className="text-white/40 text-xs leading-relaxed">
              Deploy the Edge Function from <code className="text-[var(--primary)]/80 bg-[var(--primary)]/5 px-1 rounded">supabase/functions/webhook-orders/</code> to your Supabase project,
              then register this URL in your Zomato/Swiggy partner portal:
            </p>
            <code className="block mt-2 text-xs text-green-400 bg-green-500/5 border border-green-500/10 rounded-xl px-3 py-2 select-all">
              https://YOUR_PROJECT.supabase.co/functions/v1/webhook-orders?tenant={getActiveTenant()}
            </code>
            <p className="text-white/30 text-xs mt-2">
              See <code className="text-white/50">supabase/functions/webhook-orders/index.ts</code> for integration details.
            </p>
          </div>
          <div className="flex flex-col gap-2 shrink-0">
            <span className="text-[10px] px-2 py-1 rounded-full border border-red-500/30 bg-red-500/10 text-red-400">Zomato</span>
            <span className="text-[10px] px-2 py-1 rounded-full border border-orange-500/30 bg-orange-500/10 text-orange-400">Swiggy</span>
          </div>
        </div>
      </div>

      {/* ── Quick status guide ── */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-2">
        {(Object.entries(STATUS_CONFIG) as [OrderStatus, typeof STATUS_CONFIG[OrderStatus]][]).map(([status, cfg]) => (
          <div key={status} className={`p-3 rounded-xl border text-center ${cfg.bg}`}>
            <p className={`text-xs font-semibold ${cfg.color}`}>{cfg.label}</p>
            <p className="text-[10px] text-white/30 mt-0.5">{orders.filter(o => o.status === status).length} orders</p>
          </div>
        ))}
      </div>
    </div>
  )
}
