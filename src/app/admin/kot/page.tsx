'use client'
import { useState, useEffect, useCallback } from 'react'
import { ChefHat, Plus, Printer, Wifi, WifiOff, RefreshCw, X, CheckCircle, Clock, Flame, CheckCheck, Search } from 'lucide-react'
import { adminListAll, adminInsert, adminUpdate, getSupabaseAdmin } from '@/lib/supabase-admin-client'
import { mgmtDb, type IKotTicket, type IKotItem, genKotNo, nowISO } from '@/lib/management-db'
import type { IMenuItem } from '@/lib/pos-db'

const STATUS_CONFIG = {
  pending:    { label: 'Pending',    color: 'text-amber-400',  bg: 'bg-amber-400/10 border-amber-400/20',  icon: Clock },
  preparing:  { label: 'Preparing',  color: 'text-orange-400', bg: 'bg-orange-400/10 border-orange-400/20', icon: Flame },
  ready:      { label: 'Ready',      color: 'text-green-400',  bg: 'bg-green-400/10 border-green-400/20',   icon: CheckCircle },
  served:     { label: 'Served',     color: 'text-white/30',   bg: 'bg-white/5 border-white/10',            icon: CheckCheck },
  cancelled:  { label: 'Cancelled',  color: 'text-red-400/50', bg: 'bg-red-400/5 border-red-400/10',        icon: X },
} as const
type KotStatus = keyof typeof STATUS_CONFIG
const NEXT_STATUS: Partial<Record<KotStatus, KotStatus>> = { pending: 'preparing', preparing: 'ready', ready: 'served' }
const ORDER_TYPES = ['dine-in', 'takeaway', 'delivery'] as const

export default function KOTPage() {
  const [menu, setMenu] = useState<IMenuItem[]>([])
  const [kotList, setKotList] = useState<IKotTicket[]>([])
  const [isOnline, setIsOnline] = useState(typeof navigator !== 'undefined' ? navigator.onLine : true)
  const [pendingSync, setPendingSync] = useState(0)
  const [creating, setCreating] = useState(false)
  const [search, setSearch] = useState('')
  const [catFilter, setCatFilter] = useState('all')

  // New KOT form state
  const [tableName, setTableName] = useState('')
  const [orderType, setOrderType] = useState<typeof ORDER_TYPES[number]>('dine-in')
  const [kotItems, setKotItems] = useState<IKotItem[]>([])
  const [kotNotes, setKotNotes] = useState('')
  const [saving, setSaving] = useState(false)
  const [tables, setTables] = useState<{id:string;name:string}[]>([])

  /* ─── Load ─── */
  const loadMenu = useCallback(async () => {
    if (typeof window === 'undefined') return
    const cached = await mgmtDb.staffCache.toArray() // reuse whatever is warm
    const pos = await import('@/lib/pos-db').then(m => m.posDb)
    const menuItems = await pos.menuCache.toArray()
    if (menuItems.length) setMenu(menuItems.filter(m => m.is_active))
    if (navigator.onLine) {
      try {
        const data = await adminListAll('menu_items', 'sort_order')
        const items: IMenuItem[] = (data as IMenuItem[]).filter((i: IMenuItem) => i.is_active)
        setMenu(items)
        await pos.menuCache.clear(); await pos.menuCache.bulkPut(items)
      } catch { /* empty */ }
    }
    void cached
  }, [])

  const loadKots = useCallback(async () => {
    if (typeof window === 'undefined') return
    const local = await mgmtDb.kotTickets.orderBy('created_at').reverse().limit(100).toArray()
    setKotList(local)
    if (navigator.onLine) {
      try {
        const sb = getSupabaseAdmin()
        const { data } = await sb.from('kot_tickets').select('*').order('created_at', { ascending: false }).limit(100)
        if (data) {
          // Merge: use remote as truth for synced ones, keep local unsynced
          const unsynced = local.filter(k => k.synced === 0)
          const remoteIds = new Set(data.map(d => d.kot_number))
          const onlyLocal = unsynced.filter(k => !remoteIds.has(k.kot_number))
          setKotList([...onlyLocal, ...data.map(d => ({ ...d, synced: 1 as 0|1 }))])
        }
      } catch { /* empty */ }
    }
    const count = await mgmtDb.kotTickets.where('synced').equals(0).count()
    setPendingSync(count)
  }, [])

  const syncKots = useCallback(async () => {
    const unsynced = await mgmtDb.kotTickets.where('synced').equals(0).toArray()
    for (const k of unsynced) {
      try {
        await adminInsert('kot_tickets', {
          kot_number: k.kot_number, table_name: k.table_name,
          order_type: k.order_type, items: k.items,
          status: k.status, notes: k.notes || null,
          created_at: k.created_at, synced_at: new Date().toISOString(),
        })
        if (k.id !== undefined) await mgmtDb.kotTickets.update(k.id, { synced: 1 })
      } catch { /* empty */ }
    }
    await loadKots()
  }, [loadKots])

  useEffect(() => {
    if (typeof window === 'undefined') return
    loadMenu(); loadKots()
    adminListAll('tables', 'name').then(d => setTables(d as {id:string;name:string}[])).catch(() => {})
    if (navigator.onLine) syncKots()
    const onOnline = () => { setIsOnline(true); syncKots() }
    const onOffline = () => setIsOnline(false)
    window.addEventListener('online', onOnline); window.addEventListener('offline', onOffline)
    return () => { window.removeEventListener('online', onOnline); window.removeEventListener('offline', onOffline) }
  }, [loadMenu, loadKots, syncKots])

  /* ─── Add item to KOT ─── */
  const addItem = (item: IMenuItem) => {
    setKotItems(prev => {
      const ex = prev.find(i => i.item_id === item.id)
      if (ex) return prev.map(i => i.item_id === item.id ? { ...i, quantity: i.quantity + 1 } : i)
      return [...prev, { item_id: item.id, item_name: item.name, quantity: 1, category: item.category }]
    })
  }
  const updateQty = (id: string, delta: number) => setKotItems(prev => prev.map(i => i.item_id === id ? { ...i, quantity: Math.max(0, i.quantity + delta) } : i).filter(i => i.quantity > 0))

  /* ─── Place KOT ─── */
  const placeKot = async () => {
    if (!kotItems.length) return
    setSaving(true)
    const ticket: IKotTicket = {
      kot_number: genKotNo(), table_name: tableName || 'Takeaway',
      order_type: orderType, items: kotItems,
      status: 'pending', notes: kotNotes, created_at: nowISO(), synced: 0,
    }
    await mgmtDb.kotTickets.add(ticket)
    if (navigator.onLine) await syncKots()
    setKotItems([]); setTableName(''); setKotNotes(''); setCreating(false)
    await loadKots()
    printKot(ticket)
    setSaving(false)
  }

  /* ─── Update status ─── */
  const updateStatus = async (kot: IKotTicket, newStatus: KotStatus) => {
    if (kot.id !== undefined) await mgmtDb.kotTickets.update(kot.id, { status: newStatus })
    if (navigator.onLine) {
      try { await adminUpdate('kot_tickets', kot.kot_number, { status: newStatus }) } catch { /* empty */ }
    }
    setKotList(prev => prev.map(k => k.kot_number === kot.kot_number ? { ...k, status: newStatus } : k))
  }

  /* ─── Print KOT ─── */
  const printKot = (kot: IKotTicket) => {
    const w = window.open('', '_blank', 'width=360,height=600')
    if (!w) return
    const rows = kot.items.map(i => `<tr><td>${i.item_name}</td><td style="text-align:center;padding:0 8px">x${i.quantity}</td></tr>`).join('')
    w.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>KOT ${kot.kot_number}</title>
<style>*{margin:0;padding:0;box-sizing:border-box}body{font-family:'Courier New',monospace;font-size:14px;width:320px;margin:0 auto;padding:10px}
.center{text-align:center}.big{font-size:20px;font-weight:bold}.divider{border:none;border-top:2px dashed #000;margin:8px 0}
table{width:100%;border-collapse:collapse}td{padding:4px 0;font-size:14px}.item-name{font-size:15px;font-weight:bold}
@media print{body{width:100%;padding:0}@page{margin:4mm}}</style></head><body>
<div class="center"><div class="big">KOT</div><div style="font-size:12px;margin-top:2px">Kitchen Order Ticket</div></div>
<hr class="divider">
<div>KOT#: <b>${kot.kot_number}</b></div>
<div>Table: <b style="font-size:16px">${kot.table_name}</b></div>
<div>Type: <b>${kot.order_type.toUpperCase()}</b></div>
<div>Time: <b>${new Date(kot.created_at).toLocaleTimeString('en-IN',{hour:'2-digit',minute:'2-digit'})}</b></div>
<hr class="divider">
<table><tbody>${rows}</tbody></table>
<hr class="divider">
${kot.notes ? `<div style="font-size:12px;margin-top:4px"><b>Notes:</b> ${kot.notes}</div>` : ''}
<div style="text-align:center;margin-top:8px;font-size:11px">─── Kitchen Copy ───</div>
</body></html>`)
    w.document.close(); w.focus(); setTimeout(() => w.print(), 200)
  }

  /* ─── Filter menu ─── */
  const categories = ['all', ...Array.from(new Set(menu.map(m => m.category)))]
  const filteredMenu = menu.filter(m => (catFilter === 'all' || m.category === catFilter) && (!search || m.name.toLowerCase().includes(search.toLowerCase())))

  /* ─── Active KOTs ─── */
  const activeStatuses: KotStatus[] = ['pending', 'preparing', 'ready']
  const activeKots = kotList.filter(k => activeStatuses.includes(k.status as KotStatus))

  const timeAgo = (iso: string) => {
    const mins = Math.floor((Date.now() - new Date(iso).getTime()) / 60000)
    if (mins < 1) return 'just now'
    if (mins < 60) return `${mins}m ago`
    return `${Math.floor(mins / 60)}h ${mins % 60}m ago`
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <h1 className="text-xl font-bold text-white flex items-center gap-2">
          <ChefHat className="w-5 h-5 text-[var(--primary)]" /> KOT — Kitchen Orders
        </h1>
        <div className="flex items-center gap-2">
          {isOnline ? <Wifi className="w-4 h-4 text-green-400" /> : <WifiOff className="w-4 h-4 text-red-400" />}
          {pendingSync > 0 && (
            <button onClick={syncKots} className="flex items-center gap-1 text-xs text-amber-400 bg-amber-400/10 px-2.5 py-1.5 rounded-lg hover:bg-amber-400/20">
              <RefreshCw className="w-3 h-3" /> Sync {pendingSync}
            </button>
          )}
          <button onClick={() => setCreating(true)} className="flex items-center gap-2 px-4 py-2 bg-[var(--primary)] text-black rounded-xl text-sm font-semibold hover:bg-[#d4af5a]">
            <Plus className="w-4 h-4" /> New KOT
          </button>
        </div>
      </div>

      {/* Active KOT Board */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {(['pending','preparing','ready'] as KotStatus[]).map(status => {
          const { label, color, bg, icon: Icon } = STATUS_CONFIG[status]
          const kots = activeKots.filter(k => k.status === status)
          return (
            <div key={status} className="space-y-2">
              <div className={`flex items-center gap-2 px-3 py-2 rounded-xl border ${bg}`}>
                <Icon className={`w-4 h-4 ${color}`} />
                <span className={`font-semibold text-sm ${color}`}>{label}</span>
                <span className={`ml-auto text-xs font-bold ${color}`}>{kots.length}</span>
              </div>
              {kots.length === 0 ? (
                <div className="text-center text-white/20 text-xs py-6 border border-white/5 rounded-xl">No orders</div>
              ) : (
                kots.map(kot => (
                  <div key={kot.kot_number} className="glass rounded-xl p-3 space-y-2 border border-white/5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-white font-bold text-sm">{kot.table_name}</p>
                        <p className="text-white/40 text-[10px]">{kot.kot_number} · {timeAgo(kot.created_at)}</p>
                      </div>
                      <button onClick={() => printKot(kot)} className="p-1.5 bg-white/5 hover:bg-white/10 text-white/40 hover:text-white rounded-lg">
                        <Printer className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="space-y-1">
                      {kot.items.map((item, i) => (
                        <div key={i} className="flex items-center justify-between">
                          <span className="text-white/80 text-xs">{item.item_name}</span>
                          <span className="text-[var(--primary)] text-xs font-bold">×{item.quantity}</span>
                        </div>
                      ))}
                    </div>
                    {kot.notes && <p className="text-white/30 text-[11px] italic border-t border-white/5 pt-1">{kot.notes}</p>}
                    <div className="flex gap-1.5">
                      {NEXT_STATUS[status as KotStatus] && (
                        <button
                          onClick={() => updateStatus(kot, NEXT_STATUS[status as KotStatus]!)}
                          className={`flex-1 py-1.5 rounded-lg text-xs font-semibold border ${STATUS_CONFIG[NEXT_STATUS[status as KotStatus]!].bg} ${STATUS_CONFIG[NEXT_STATUS[status as KotStatus]!].color}`}
                        >
                          → {STATUS_CONFIG[NEXT_STATUS[status as KotStatus]!].label}
                        </button>
                      )}
                      <button onClick={() => updateStatus(kot, 'cancelled')} className="px-2.5 py-1.5 rounded-lg text-xs text-red-400/50 bg-red-500/5 border border-red-500/10 hover:text-red-400">
                        Cancel
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )
        })}
      </div>

      {/* Served today */}
      {kotList.filter(k => k.status === 'served' && k.created_at?.slice(0,10) === new Date().toISOString().slice(0,10)).length > 0 && (
        <div className="text-white/30 text-xs text-center">
          ✓ {kotList.filter(k => k.status === 'served' && k.created_at?.slice(0,10) === new Date().toISOString().slice(0,10)).length} orders served today
        </div>
      )}

      {/* Create KOT Modal */}
      {creating && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-start justify-center overflow-y-auto py-4 px-4" onClick={e => { if (e.target === e.currentTarget) setCreating(false) }}>
          <div className="w-full max-w-3xl bg-[var(--bg-card)] border border-white/10 rounded-2xl overflow-hidden shadow-2xl">
            {/* Modal header */}
            <div className="flex items-center justify-between p-4 border-b border-white/5">
              <h2 className="text-white font-semibold flex items-center gap-2"><ChefHat className="w-4 h-4 text-[var(--primary)]" /> New KOT</h2>
              <button onClick={() => setCreating(false)} className="text-white/30 hover:text-white"><X className="w-4 h-4" /></button>
            </div>
            <div className="flex flex-col lg:flex-row">
              {/* Left: Menu */}
              <div className="flex-1 border-r border-white/5">
                <div className="p-3 border-b border-white/5 space-y-2">
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-white/30" />
                    <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search menu..."
                      className="w-full bg-white/5 border border-white/10 rounded-lg pl-8 pr-3 py-2 text-white text-sm outline-none" />
                  </div>
                  <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
                    {categories.map(c => (
                      <button key={c} onClick={() => setCatFilter(c)} className={`px-2.5 py-1 rounded-lg text-xs whitespace-nowrap ${catFilter === c ? 'bg-[var(--primary)] text-black font-semibold' : 'bg-white/5 text-white/50'}`}>{c === 'all' ? 'All' : c}</button>
                    ))}
                  </div>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 p-3 max-h-64 overflow-y-auto">
                  {filteredMenu.map(item => {
                    const inKot = kotItems.find(i => i.item_id === item.id)
                    return (
                      <button key={item.id} onClick={() => addItem(item)} className={`p-2.5 rounded-xl border text-left transition-all ${inKot ? 'border-[var(--primary)]/40 bg-[var(--primary)]/8' : 'border-white/5 bg-white/[0.02] hover:border-white/10'}`}>
                        <p className="text-white/90 text-xs font-medium line-clamp-2">{item.name}</p>
                        <p className="text-white/30 text-[10px]">{item.category}</p>
                        {inKot && <p className="text-[var(--primary)] text-[10px] mt-1 font-bold">×{inKot.quantity}</p>}
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* Right: KOT details */}
              <div className="w-full lg:w-72 p-4 space-y-3">
                {/* Order type */}
                <div className="flex gap-1">
                  {ORDER_TYPES.map(t => (
                    <button key={t} onClick={() => setOrderType(t)} className={`flex-1 py-1.5 rounded-lg text-xs ${orderType === t ? 'bg-[var(--primary)] text-black font-semibold' : 'bg-white/5 text-white/50'}`}>
                      {t === 'dine-in' ? 'Dine In' : t === 'takeaway' ? 'Takeaway' : 'Delivery'}
                    </button>
                  ))}
                </div>
                {/* Table */}
                {orderType === 'dine-in' && tables.length > 0 ? (
                  <div>
                    <p className="text-white/30 text-[10px] uppercase mb-1.5">Select Table</p>
                    <div className="grid grid-cols-3 gap-1.5 max-h-24 overflow-y-auto">
                      {tables.map(t => (
                        <button key={t.id} onClick={() => setTableName(tableName === t.name ? '' : t.name)}
                          className={`py-1.5 rounded-lg text-xs font-semibold border ${tableName === t.name ? 'bg-[var(--primary)] text-black border-[var(--primary)]' : 'bg-white/5 text-white/60 border-white/10'}`}>{t.name}</button>
                      ))}
                    </div>
                  </div>
                ) : (
                  <input value={tableName} onChange={e => setTableName(e.target.value)} placeholder="Table / Token"
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-white text-sm outline-none" />
                )}
                {/* Items */}
                <div className="space-y-1.5 max-h-40 overflow-y-auto">
                  {kotItems.length === 0 ? <p className="text-white/20 text-xs text-center py-3">Tap items to add</p> :
                    kotItems.map(item => (
                      <div key={item.item_id} className="flex items-center justify-between gap-2 bg-white/5 rounded-lg px-2 py-1.5">
                        <span className="text-white/80 text-xs flex-1 truncate">{item.item_name}</span>
                        <div className="flex items-center gap-1">
                          <button onClick={() => updateQty(item.item_id, -1)} className="w-5 h-5 rounded bg-white/10 text-white/60 flex items-center justify-center text-xs">−</button>
                          <span className="text-white text-xs w-4 text-center">{item.quantity}</span>
                          <button onClick={() => updateQty(item.item_id, 1)} className="w-5 h-5 rounded bg-white/10 text-white/60 flex items-center justify-center text-xs">+</button>
                        </div>
                      </div>
                    ))
                  }
                </div>
                {/* Notes */}
                <textarea value={kotNotes} onChange={e => setKotNotes(e.target.value)} placeholder="Special instructions... (less spicy, no onion, etc.)"
                  rows={2} className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-white text-xs outline-none resize-none" />
                <button onClick={placeKot} disabled={saving || !kotItems.length}
                  className="w-full py-3 bg-[var(--primary)] text-black rounded-xl font-bold text-sm disabled:opacity-40 hover:bg-[#d4af5a] flex items-center justify-center gap-2">
                  {saving ? <><RefreshCw className="w-4 h-4 animate-spin" /> Sending…</> : <><ChefHat className="w-4 h-4" /> Send to Kitchen</>}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
