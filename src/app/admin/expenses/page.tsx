'use client'
import { useState, useEffect, useCallback } from 'react'
import { Receipt, Plus, Wifi, WifiOff, RefreshCw, X, Trash2, TrendingDown, Calendar, Filter } from 'lucide-react'
import { adminInsert, getSupabaseAdmin } from '@/lib/supabase-admin-client'
import { mgmtDb, type IExpense, today, nowISO } from '@/lib/management-db'

const CATEGORIES = ['food','utilities','maintenance','salary','marketing','transport','equipment','other']
const PAYMENT_MODES = ['Cash','UPI','Card','Cheque','Bank Transfer']
const CAT_COLORS: Record<string, string> = {
  food:'bg-orange-500/15 text-orange-400', utilities:'bg-blue-500/15 text-blue-400',
  maintenance:'bg-yellow-500/15 text-yellow-400', salary:'bg-purple-500/15 text-purple-400',
  marketing:'bg-pink-500/15 text-pink-400', transport:'bg-green-500/15 text-green-400',
  equipment:'bg-cyan-500/15 text-cyan-400', other:'bg-white/10 text-white/40'
}
const CAT_ICONS: Record<string, string> = { food:'🍚',utilities:'💡',maintenance:'🔧',salary:'💰',marketing:'📣',transport:'🚗',equipment:'⚙️',other:'📦' }

export default function ExpensesPage() {
  const [expenses, setExpenses] = useState<IExpense[]>([])
  const [loading, setLoading] = useState(true)
  const [isOnline, setIsOnline] = useState(typeof navigator !== 'undefined' ? navigator.onLine : true)
  const [pendingSync, setPendingSync] = useState(0)
  const [filterDate, setFilterDate] = useState(today())
  const [filterCat, setFilterCat] = useState('all')
  const [adding, setAdding] = useState(false)

  const [form, setForm] = useState({ expense_date: today(), category: 'food', description: '', amount: '', payment_mode: 'Cash', recorded_by: '' })

  const loadExpenses = useCallback(async () => {
    setLoading(true)
    const local = await mgmtDb.expenses.where('expense_date').equals(filterDate).toArray()
    setExpenses(local)
    if (navigator.onLine) {
      try {
        const sb = getSupabaseAdmin()
        const { data } = await sb.from('expenses').select('*').eq('expense_date', filterDate).order('created_at', { ascending: false })
        if (data) {
          const localUnsynced = local.filter(e => e.synced === 0)
          const remoteDescriptions = new Set(data.map(d => d.description + d.created_at))
          const onlyLocal = localUnsynced.filter(e => !remoteDescriptions.has(e.description + e.created_at))
          setExpenses([...onlyLocal, ...data.map(d => ({ ...d, synced: 1 as 0|1 }))])
        }
      } catch { /* empty */ }
    }
    const count = await mgmtDb.expenses.where('synced').equals(0).count()
    setPendingSync(count)
    setLoading(false)
  }, [filterDate])

  const syncExpenses = useCallback(async () => {
    const unsynced = await mgmtDb.expenses.where('synced').equals(0).toArray()
    for (const e of unsynced) {
      try {
        await adminInsert('expenses', {
          expense_date: e.expense_date, category: e.category,
          description: e.description, amount: e.amount,
          payment_mode: e.payment_mode, recorded_by: e.recorded_by || null,
          created_at: e.created_at,
        })
        if (e.id !== undefined) await mgmtDb.expenses.update(e.id, { synced: 1 })
      } catch { /* empty */ }
    }
    await loadExpenses()
  }, [loadExpenses])

  useEffect(() => {
    if (typeof window === 'undefined') return
    loadExpenses()
    if (navigator.onLine) syncExpenses()
    const onOnline = () => { setIsOnline(true); syncExpenses() }
    const onOffline = () => setIsOnline(false)
    window.addEventListener('online', onOnline); window.addEventListener('offline', onOffline)
    return () => { window.removeEventListener('online', onOnline); window.removeEventListener('offline', onOffline) }
  }, [loadExpenses, syncExpenses])

  useEffect(() => { if (typeof window !== 'undefined') loadExpenses() }, [filterDate, loadExpenses])

  const addExpense = async () => {
    if (!form.description || !form.amount) return
    const expense: IExpense = {
      expense_date: form.expense_date, category: form.category,
      description: form.description, amount: Number(form.amount),
      payment_mode: form.payment_mode, recorded_by: form.recorded_by || undefined,
      created_at: nowISO(), synced: 0,
    }
    await mgmtDb.expenses.add(expense)
    if (navigator.onLine) await syncExpenses()
    else await loadExpenses()
    setForm(f => ({ ...f, description: '', amount: '' }))
    setAdding(false)
  }

  const deleteLocal = async (id?: number) => {
    if (!id) return
    await mgmtDb.expenses.delete(id)
    await loadExpenses()
  }

  const filtered = expenses.filter(e => filterCat === 'all' || e.category === filterCat)
  const total = filtered.reduce((s, e) => s + e.amount, 0)
  const byCategory = CATEGORIES.map(c => ({ cat: c, total: expenses.filter(e => e.category === c).reduce((s, e) => s + e.amount, 0) })).filter(c => c.total > 0).sort((a, b) => b.total - a.total)

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <h1 className="text-xl font-bold text-white flex items-center gap-2">
          <TrendingDown className="w-5 h-5 text-[var(--primary)]" /> Expense Tracker
        </h1>
        <div className="flex items-center gap-2">
          {isOnline ? <Wifi className="w-4 h-4 text-green-400" /> : <WifiOff className="w-4 h-4 text-red-400" />}
          {pendingSync > 0 && <button onClick={syncExpenses} className="flex items-center gap-1 text-xs text-amber-400 bg-amber-400/10 px-2.5 py-1.5 rounded-lg"><RefreshCw className="w-3 h-3" /> Sync {pendingSync}</button>}
          <button onClick={() => setAdding(true)} className="flex items-center gap-2 px-4 py-2 bg-[var(--primary)] text-black rounded-xl text-sm font-semibold hover:bg-[#d4af5a]">
            <Plus className="w-4 h-4" /> Add Expense
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex items-center gap-3 flex-wrap">
        <div className="flex items-center gap-2 bg-white/5 border border-white/10 rounded-xl px-3 py-2">
          <Calendar className="w-4 h-4 text-white/40" />
          <input type="date" value={filterDate} onChange={e => setFilterDate(e.target.value)}
            className="bg-transparent text-white text-sm outline-none" />
        </div>
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          <Filter className="w-3.5 h-3.5 text-white/30 shrink-0" />
          {['all', ...CATEGORIES].map(c => (
            <button key={c} onClick={() => setFilterCat(c)} className={`px-2.5 py-1.5 rounded-lg text-xs whitespace-nowrap ${filterCat === c ? 'bg-[var(--primary)] text-black font-semibold' : 'bg-white/5 text-white/50 hover:text-white'}`}>
              {c === 'all' ? 'All' : `${CAT_ICONS[c]} ${c.charAt(0).toUpperCase()+c.slice(1)}`}
            </button>
          ))}
        </div>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="glass rounded-xl p-4 border border-white/5">
          <p className="text-white/40 text-xs mb-1">Total ({filterDate})</p>
          <p className="text-red-400 text-2xl font-bold">₹{total.toLocaleString()}</p>
        </div>
        {byCategory.slice(0,3).map(c => (
          <div key={c.cat} className="glass rounded-xl p-4 border border-white/5">
            <p className="text-white/40 text-xs mb-1">{CAT_ICONS[c.cat]} {c.cat.charAt(0).toUpperCase()+c.cat.slice(1)}</p>
            <p className="text-white font-bold">₹{c.total.toLocaleString()}</p>
          </div>
        ))}
      </div>

      {/* Expense list */}
      {loading ? <p className="text-white/30 text-center py-10">Loading…</p> :
        filtered.length === 0 ? (
          <div className="text-center text-white/30 py-10">
            <Receipt className="w-10 h-10 mx-auto mb-2 opacity-20" />
            <p>No expenses recorded for this date</p>
          </div>
        ) : (
          <div className="space-y-2">
            {filtered.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()).map((e, i) => (
              <div key={e.id ?? i} className="flex items-center gap-3 p-4 rounded-xl border border-white/5 bg-white/[0.02]">
                <div className={`w-9 h-9 rounded-xl flex items-center justify-center text-lg shrink-0 ${CAT_COLORS[e.category]}`}>
                  {CAT_ICONS[e.category]}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-white/90 text-sm font-medium truncate">{e.description}</p>
                  <div className="flex items-center gap-2 mt-0.5">
                    <span className={`text-[10px] px-1.5 py-0.5 rounded-full ${CAT_COLORS[e.category]}`}>{e.category}</span>
                    <span className="text-white/30 text-xs">{e.payment_mode}</span>
                    {e.recorded_by && <span className="text-white/20 text-xs">by {e.recorded_by}</span>}
                    {e.synced === 0 && <span className="text-amber-400 text-[10px]">● unsaved</span>}
                  </div>
                </div>
                <p className="text-red-400 font-bold text-sm shrink-0">−₹{e.amount.toLocaleString()}</p>
                {e.synced === 0 && (
                  <button onClick={() => deleteLocal(e.id)} className="p-1.5 text-white/20 hover:text-red-400 rounded-lg">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        )
      }

      {/* Add Expense Modal */}
      {adding && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4" onClick={e => { if (e.target === e.currentTarget) setAdding(false) }}>
          <div className="bg-[var(--bg-card)] border border-white/10 rounded-2xl p-5 w-full max-w-md space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-white font-semibold">Add Expense</h2>
              <button onClick={() => setAdding(false)} className="text-white/30 hover:text-white"><X className="w-4 h-4" /></button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <p className="text-white/40 text-xs mb-1">Date</p>
                <input type="date" value={form.expense_date} onChange={e => setForm(f => ({...f, expense_date: e.target.value}))}
                  className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-white text-sm outline-none" />
              </div>
              <div>
                <p className="text-white/40 text-xs mb-1">Amount (₹) *</p>
                <input type="number" value={form.amount} onChange={e => setForm(f => ({...f, amount: e.target.value}))} placeholder="0"
                  className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-white text-sm outline-none" />
              </div>
            </div>
            <input value={form.description} onChange={e => setForm(f => ({...f, description: e.target.value}))} placeholder="Description *"
              className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-white text-sm outline-none" />
            <div className="grid grid-cols-2 gap-2">
              <select value={form.category} onChange={e => setForm(f => ({...f, category: e.target.value}))} className="bg-[var(--bg-card)] border border-white/10 rounded-xl px-3 py-2 text-white text-sm outline-none">
                {CATEGORIES.map(c => <option key={c} value={c}>{CAT_ICONS[c]} {c.charAt(0).toUpperCase()+c.slice(1)}</option>)}
              </select>
              <select value={form.payment_mode} onChange={e => setForm(f => ({...f, payment_mode: e.target.value}))} className="bg-[var(--bg-card)] border border-white/10 rounded-xl px-3 py-2 text-white text-sm outline-none">
                {PAYMENT_MODES.map(m => <option key={m} value={m}>{m}</option>)}
              </select>
            </div>
            <input value={form.recorded_by} onChange={e => setForm(f => ({...f, recorded_by: e.target.value}))} placeholder="Recorded by (optional)"
              className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-white text-sm outline-none" />
            <div className="flex gap-2 pt-1">
              <button onClick={() => setAdding(false)} className="flex-1 py-2 rounded-xl bg-white/5 text-white/50 text-sm">Cancel</button>
              <button onClick={addExpense} disabled={!form.description || !form.amount} className="flex-1 py-2.5 rounded-xl bg-[var(--primary)] text-black font-bold text-sm disabled:opacity-40 hover:bg-[#d4af5a]">
                Save Expense
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
