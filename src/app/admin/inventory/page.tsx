'use client'
import { useState, useEffect, useCallback } from 'react'
import { Package, Plus, Wifi, WifiOff, RefreshCw, X, AlertTriangle, ArrowUp, ArrowDown, Pencil, Save } from 'lucide-react'
import { adminListAll, adminInsert, adminUpdate } from '@/lib/supabase-admin-client'
import { mgmtDb, type IInventoryTx, type ICachedInventoryItem, nowISO } from '@/lib/management-db'

const CATEGORIES = ['raw','dry_goods','beverages','dairy','cleaning','equipment','other']
const UNITS = ['kg','g','litre','ml','piece','dozen','box','bag','bottle','other']
const CAT_ICONS: Record<string, string> = { raw:'🥩',dry_goods:'🌾',beverages:'🥤',dairy:'🥛',cleaning:'🧹',equipment:'⚙️',other:'📦' }
const blank = (): Partial<ICachedInventoryItem> => ({ name:'', category:'raw', unit:'kg', current_stock:0, min_stock:1, cost_per_unit:0, is_active:true })

export default function InventoryPage() {
  const [tab, setTab] = useState<'stock'|'add'>('stock')
  const [items, setItems] = useState<ICachedInventoryItem[]>([])
  const [txHistory, setTxHistory] = useState<IInventoryTx[]>([])
  const [loading, setLoading] = useState(true)
  const [isOnline, setIsOnline] = useState(typeof navigator !== 'undefined' ? navigator.onLine : true)
  const [pendingSync, setPendingSync] = useState(0)
  const [editing, setEditing] = useState<Partial<ICachedInventoryItem>|null>(null)
  const [isNew, setIsNew] = useState(false)
  const [saving, setSaving] = useState(false)
  const [filterLow, setFilterLow] = useState(false)
  const [catFilter, setCatFilter] = useState('all')

  // Transaction form
  const [selItemId, setSelItemId] = useState('')
  const [txType, setTxType] = useState<'in'|'out'|'adjustment'>('in')
  const [txQty, setTxQty] = useState('')
  const [txNote, setTxNote] = useState('')
  const [txSaving, setTxSaving] = useState(false)

  const loadItems = useCallback(async () => {
    setLoading(true)
    if (navigator.onLine) {
      try {
        const data = await adminListAll('inventory_items', 'name')
        const actives = (data as ICachedInventoryItem[]).filter(i => i.is_active)
        setItems(actives)
        await mgmtDb.inventoryCache.clear(); await mgmtDb.inventoryCache.bulkPut(actives)
      } catch {
        const cached = await mgmtDb.inventoryCache.toArray()
        setItems(cached)
      }
    } else {
      const cached = await mgmtDb.inventoryCache.toArray()
      setItems(cached)
    }
    const txs = await mgmtDb.inventoryTx.orderBy('created_at').reverse().limit(50).toArray()
    setTxHistory(txs)
    const count = await mgmtDb.inventoryTx.where('synced').equals(0).count()
    setPendingSync(count)
    setLoading(false)
  }, [])

  const syncTx = useCallback(async () => {
    const unsynced = await mgmtDb.inventoryTx.where('synced').equals(0).toArray()
    for (const tx of unsynced) {
      try {
        await adminInsert('inventory_transactions', { item_id: tx.item_id, item_name: tx.item_name, type: tx.type, quantity: tx.quantity, note: tx.note || null, created_at: tx.created_at })
        // Also update current_stock in Supabase
        const item = items.find(i => i.id === tx.item_id)
        if (item) {
          const delta = tx.type === 'in' ? tx.quantity : tx.type === 'out' ? -tx.quantity : tx.quantity - item.current_stock
          await adminUpdate('inventory_items', tx.item_id, { current_stock: Math.max(0, item.current_stock + delta) })
        }
        if (tx.id !== undefined) await mgmtDb.inventoryTx.update(tx.id, { synced: 1 })
      } catch { /* empty */ }
    }
    await loadItems()
  }, [loadItems, items])

  useEffect(() => {
    if (typeof window === 'undefined') return
    loadItems()
    if (navigator.onLine) syncTx()
    const onOnline = () => { setIsOnline(true); syncTx() }
    const onOffline = () => setIsOnline(false)
    window.addEventListener('online', onOnline); window.addEventListener('offline', onOffline)
    return () => { window.removeEventListener('online', onOnline); window.removeEventListener('offline', onOffline) }
  }, [loadItems, syncTx])

  /* ─── Save item ─── */
  const saveItem = async () => {
    if (!editing?.name) return
    setSaving(true)
    try {
      if (isNew) await adminInsert('inventory_items', editing)
      else await adminUpdate('inventory_items', editing.id as string, editing)
    } catch { /* empty */ }
    setSaving(false); setEditing(null); loadItems()
  }

  /* ─── Record transaction ─── */
  const recordTx = async () => {
    if (!selItemId || !txQty) return
    setTxSaving(true)
    const item = items.find(i => i.id === selItemId)
    if (!item) { setTxSaving(false); return }
    const qty = Number(txQty)
    const tx: IInventoryTx = { item_id: selItemId, item_name: item.name, type: txType, quantity: qty, note: txNote || undefined, created_at: nowISO(), synced: 0 }
    await mgmtDb.inventoryTx.add(tx)

    // Update local cache immediately
    let newStock = item.current_stock
    if (txType === 'in') newStock += qty
    else if (txType === 'out') newStock = Math.max(0, newStock - qty)
    else newStock = qty
    await mgmtDb.inventoryCache.update(selItemId, { current_stock: newStock })

    if (navigator.onLine) {
      try {
        await adminInsert('inventory_transactions', { item_id: selItemId, item_name: item.name, type: txType, quantity: qty, note: txNote || null, created_at: tx.created_at })
        await adminUpdate('inventory_items', selItemId, { current_stock: newStock })
        await mgmtDb.inventoryTx.where('item_id').equals(selItemId).modify({ synced: 1 })
      } catch { /* empty */ }
    }
    await loadItems()
    setTxQty(''); setTxNote(''); setTxSaving(false)
  }

  const lowItems = items.filter(i => i.current_stock <= i.min_stock)
  const displayItems = items.filter(i => (catFilter === 'all' || i.category === catFilter) && (!filterLow || i.current_stock <= i.min_stock))

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <h1 className="text-xl font-bold text-white flex items-center gap-2">
          <Package className="w-5 h-5 text-[var(--primary)]" /> Inventory
          {lowItems.length > 0 && <span className="flex items-center gap-1 px-2 py-0.5 bg-red-500/15 border border-red-500/20 rounded-full text-red-400 text-xs"><AlertTriangle className="w-3 h-3" />{lowItems.length} low</span>}
        </h1>
        <div className="flex items-center gap-2">
          {isOnline ? <Wifi className="w-4 h-4 text-green-400" /> : <WifiOff className="w-4 h-4 text-red-400" />}
          {pendingSync > 0 && <button onClick={syncTx} className="flex items-center gap-1 text-xs text-amber-400 bg-amber-400/10 px-2.5 py-1.5 rounded-lg"><RefreshCw className="w-3 h-3" /> Sync {pendingSync}</button>}
          <button onClick={() => { setEditing(blank()); setIsNew(true) }} className="flex items-center gap-2 px-4 py-2 bg-[var(--primary)] text-black rounded-xl text-sm font-semibold hover:bg-[#d4af5a]">
            <Plus className="w-4 h-4" /> Add Item
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 bg-white/5 rounded-xl p-1 w-fit">
        {([['stock','Current Stock'],['add','Record In/Out']] as [typeof tab, string][]).map(([t,l]) => (
          <button key={t} onClick={() => setTab(t)} className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${tab === t ? 'bg-[var(--primary)] text-black' : 'text-white/50 hover:text-white'}`}>{l}</button>
        ))}
      </div>

      {/* ─── STOCK TAB ─── */}
      {tab === 'stock' && (
        <>
          <div className="flex items-center gap-2 flex-wrap">
            <button onClick={() => setFilterLow(!filterLow)} className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs border transition-colors ${filterLow ? 'bg-red-500/15 border-red-500/30 text-red-400' : 'bg-white/5 border-white/10 text-white/50'}`}>
              <AlertTriangle className="w-3 h-3" /> Low Stock Only
            </button>
            {['all',...CATEGORIES].map(c => (
              <button key={c} onClick={() => setCatFilter(c)} className={`px-2.5 py-1.5 rounded-lg text-xs ${catFilter === c ? 'bg-[var(--primary)] text-black font-semibold' : 'bg-white/5 text-white/50'}`}>
                {c === 'all' ? 'All' : `${CAT_ICONS[c]} ${c.replace('_',' ')}`}
              </button>
            ))}
          </div>
          {loading ? <p className="text-white/30 text-center py-10">Loading…</p> :
            displayItems.length === 0 ? (
              <div className="text-center text-white/30 py-10"><Package className="w-10 h-10 mx-auto mb-2 opacity-20" /><p>No items found</p></div>
            ) : (
              <div className="space-y-2">
                {displayItems.map(item => {
                  const isLow = item.current_stock <= item.min_stock
                  return (
                    <div key={item.id} className={`flex items-center gap-3 p-4 rounded-xl border ${isLow ? 'border-red-500/20 bg-red-500/5' : 'border-white/5 bg-white/[0.02]'}`}>
                      <div className={`w-10 h-10 rounded-xl flex items-center justify-center text-xl shrink-0`}>{CAT_ICONS[item.category]}</div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="text-white/90 font-medium text-sm">{item.name}</p>
                          {isLow && <span className="flex items-center gap-0.5 text-red-400 text-[10px]"><AlertTriangle className="w-2.5 h-2.5" /> Low</span>}
                        </div>
                        <p className="text-white/30 text-xs">{item.category.replace('_',' ')} · Cost: ₹{item.cost_per_unit}/{item.unit}</p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className={`font-bold text-sm ${isLow ? 'text-red-400' : 'text-white'}`}>{item.current_stock} {item.unit}</p>
                        <p className="text-white/30 text-xs">min: {item.min_stock}</p>
                      </div>
                      <button onClick={() => { setEditing({...item}); setIsNew(false) }} className="p-2 bg-white/5 hover:bg-white/10 text-white/40 hover:text-white rounded-lg shrink-0">
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )
                })}
              </div>
            )
          }
        </>
      )}

      {/* ─── RECORD IN/OUT TAB ─── */}
      {tab === 'add' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Form */}
          <div className="glass rounded-2xl p-5 border border-white/5 space-y-3">
            <h3 className="text-white font-semibold text-sm">Record Stock Movement</h3>
            <select value={selItemId} onChange={e => setSelItemId(e.target.value)} className="w-full bg-[var(--bg-card)] border border-white/10 rounded-xl px-3 py-2 text-white text-sm outline-none">
              <option value="">Select Item *</option>
              {items.map(i => <option key={i.id} value={i.id}>{i.name} (stock: {i.current_stock} {i.unit})</option>)}
            </select>
            <div className="flex gap-1.5">
              {(['in','out','adjustment'] as const).map(t => (
                <button key={t} onClick={() => setTxType(t)} className={`flex-1 py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1 ${txType === t ? t==='in'?'bg-green-500/20 text-green-400 border border-green-500/30':t==='out'?'bg-red-500/20 text-red-400 border border-red-500/30':'bg-blue-500/20 text-blue-400 border border-blue-500/30' : 'bg-white/5 text-white/50'}`}>
                  {t==='in'?<ArrowUp className="w-3 h-3" />:t==='out'?<ArrowDown className="w-3 h-3" />:null}
                  {t==='in'?'Stock In':t==='out'?'Stock Out':'Adjust'}
                </button>
              ))}
            </div>
            <input type="number" value={txQty} onChange={e => setTxQty(e.target.value)} placeholder={txType === 'adjustment' ? 'Set new stock level' : `Quantity ${selItemId ? `(${items.find(i=>i.id===selItemId)?.unit||''})` : ''}`}
              className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-white text-sm outline-none" />
            <input value={txNote} onChange={e => setTxNote(e.target.value)} placeholder="Note (optional)"
              className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-white text-sm outline-none" />
            <button onClick={recordTx} disabled={txSaving || !selItemId || !txQty} className="w-full py-2.5 bg-[var(--primary)] text-black rounded-xl font-bold text-sm disabled:opacity-40 hover:bg-[#d4af5a] flex items-center justify-center gap-2">
              {txSaving ? <RefreshCw className="w-4 h-4 animate-spin" /> : txType==='in'?<ArrowUp className="w-4 h-4" />:<ArrowDown className="w-4 h-4" />}
              {txType==='in'?'Add to Stock':txType==='out'?'Use from Stock':'Set Stock Level'}
            </button>
          </div>

          {/* Recent Transactions */}
          <div className="space-y-2">
            <h3 className="text-white/50 text-xs uppercase tracking-wider">Recent Transactions</h3>
            {txHistory.length === 0 ? <p className="text-white/20 text-xs py-4">No transactions yet</p> :
              txHistory.slice(0,15).map((tx, i) => (
                <div key={tx.id ?? i} className="flex items-center gap-3 p-3 rounded-xl border border-white/5 bg-white/[0.02]">
                  <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${tx.type==='in'?'bg-green-500/15 text-green-400':tx.type==='out'?'bg-red-500/15 text-red-400':'bg-blue-500/15 text-blue-400'}`}>
                    {tx.type==='in'?<ArrowUp className="w-3.5 h-3.5" />:tx.type==='out'?<ArrowDown className="w-3.5 h-3.5" />:<RefreshCw className="w-3.5 h-3.5" />}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-white/80 text-xs font-medium truncate">{tx.item_name}</p>
                    <p className="text-white/30 text-[10px]">{tx.note || tx.type} · {new Date(tx.created_at).toLocaleString('en-IN',{day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'})}</p>
                  </div>
                  <p className={`text-xs font-bold shrink-0 ${tx.type==='in'?'text-green-400':tx.type==='out'?'text-red-400':'text-blue-400'}`}>
                    {tx.type==='in'?'+':tx.type==='out'?'-':''}{tx.quantity}
                  </p>
                  {tx.synced === 0 && <span className="text-amber-400 text-[10px] shrink-0">●</span>}
                </div>
              ))
            }
          </div>
        </div>
      )}

      {/* Add/Edit Item Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4" onClick={e => { if (e.target === e.currentTarget) setEditing(null) }}>
          <div className="bg-[var(--bg-card)] border border-white/10 rounded-2xl p-5 w-full max-w-md space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-white font-semibold">{isNew ? 'Add Item' : 'Edit Item'}</h2>
              <button onClick={() => setEditing(null)} className="text-white/30 hover:text-white"><X className="w-4 h-4" /></button>
            </div>
            <input value={editing.name ?? ''} onChange={e => setEditing(p => ({...p, name: e.target.value}))} placeholder="Item Name *"
              className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-white text-sm outline-none" />
            <div className="grid grid-cols-2 gap-2">
              <select value={editing.category ?? 'raw'} onChange={e => setEditing(p => ({...p, category: e.target.value}))} className="bg-[var(--bg-card)] border border-white/10 rounded-xl px-3 py-2 text-white text-sm outline-none">
                {CATEGORIES.map(c => <option key={c} value={c}>{CAT_ICONS[c]} {c.replace('_',' ')}</option>)}
              </select>
              <select value={editing.unit ?? 'kg'} onChange={e => setEditing(p => ({...p, unit: e.target.value}))} className="bg-[var(--bg-card)] border border-white/10 rounded-xl px-3 py-2 text-white text-sm outline-none">
                {UNITS.map(u => <option key={u} value={u}>{u}</option>)}
              </select>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div><p className="text-white/40 text-xs mb-1">Current Stock</p><input type="number" value={editing.current_stock ?? 0} onChange={e => setEditing(p => ({...p, current_stock: Number(e.target.value)}))} className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-white text-sm outline-none" /></div>
              <div><p className="text-white/40 text-xs mb-1">Min. Stock</p><input type="number" value={editing.min_stock ?? 1} onChange={e => setEditing(p => ({...p, min_stock: Number(e.target.value)}))} className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-white text-sm outline-none" /></div>
              <div><p className="text-white/40 text-xs mb-1">Cost/Unit (₹)</p><input type="number" value={editing.cost_per_unit ?? 0} onChange={e => setEditing(p => ({...p, cost_per_unit: Number(e.target.value)}))} className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-white text-sm outline-none" /></div>
            </div>
            <div className="flex gap-2 pt-1">
              <button onClick={() => setEditing(null)} className="flex-1 py-2 rounded-xl bg-white/5 text-white/50 text-sm">Cancel</button>
              <button onClick={saveItem} disabled={saving} className="flex-1 py-2 rounded-xl bg-[var(--primary)] text-black font-bold text-sm disabled:opacity-50 flex items-center justify-center gap-1.5">
                {saving ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />} Save
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
