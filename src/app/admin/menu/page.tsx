'use client'
import { useEffect, useState, useCallback, useRef } from 'react'
import { Utensils, Plus, Pencil, Trash2, X, Save, QrCode, Download, ExternalLink, Table2, ChevronDown } from 'lucide-react'
import { adminListAll, adminInsert, adminUpdate, adminDelete } from '@/lib/supabase-admin-client'

interface MenuItem { id: string; name: string; category: string; price: number; description?: string; is_veg: boolean; tax_rate: number; is_active: boolean; sort_order: number }

const blank = (): Partial<MenuItem> => ({ name: '', category: 'Starters', price: 0, description: '', is_veg: true, tax_rate: 5, is_active: true, sort_order: 0 })
const CATS = ['Starters', 'Main Course', 'Breads', 'Rice & Biryani', 'Desserts', 'Beverages', 'Chinese', 'South Indian', 'Snacks']
const TAX_OPTS = [0, 5, 12, 18]

export default function MenuAdminPage() {
  const [items, setItems] = useState<MenuItem[]>([])
  const [loading, setLoading] = useState(true)
  const [editing, setEditing] = useState<Partial<MenuItem> | null>(null)
  const [isNew, setIsNew] = useState(false)
  const [saving, setSaving] = useState(false)
  const [catFilter, setCatFilter] = useState('all')

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const data = await adminListAll('menu_items', 'sort_order')
      setItems(data as MenuItem[])
    } catch { /* empty */ }
    setLoading(false)
  }, [])
  useEffect(() => { load() }, [load])

  const openEdit = (item: MenuItem) => { setEditing({ ...item }); setIsNew(false) }
  const openNew = () => { setEditing(blank()); setIsNew(true) }
  const close = () => { setEditing(null); setIsNew(false) }

  const save = async () => {
    if (!editing) return
    setSaving(true)
    try {
      if (isNew) {
        await adminInsert('menu_items', { name: editing.name, category: editing.category, price: editing.price, description: editing.description, is_veg: editing.is_veg, tax_rate: editing.tax_rate, is_active: editing.is_active, sort_order: editing.sort_order })
      } else {
        await adminUpdate('menu_items', editing.id as string, { name: editing.name, category: editing.category, price: editing.price, description: editing.description, is_veg: editing.is_veg, tax_rate: editing.tax_rate, is_active: editing.is_active, sort_order: editing.sort_order })
      }
    } catch { /* empty */ }
    setSaving(false); close(); load()
  }

  const del = async (id: string) => {
    if (!confirm('Delete this item?')) return
    try { await adminDelete('menu_items', id) } catch { /* empty */ }
    load()
  }

  const categories = ['all', ...Array.from(new Set(items.map(i => i.category)))]
  const filtered = catFilter === 'all' ? items : items.filter(i => i.category === catFilter)

  // ── QR Code ───────────────────────────────────────────────────────────────
  const [showQr, setShowQr]       = useState(false)
  const [qrDataUrl, setQrDataUrl] = useState('')
  const qrRef = useRef<HTMLImageElement>(null)

  // ── Per-table QR Codes ────────────────────────────────────────────────────
  const [showTableQrs, setShowTableQrs] = useState(false)
  const [tableList, setTableList]       = useState<{ id: string; name: string }[]>([])
  const [tableQrLoading, setTableQrLoading] = useState(false)

  const menuBaseUrl = typeof window !== 'undefined'
    ? `${window.location.origin}${window.location.pathname.split('/admin')[0]}/menu/`
    : '/menu/'

  // derive sub-path prefix (e.g. "/mysharda") from current pathname so the QR
  // points to the real public URL on GitHub Pages sub-path deployments
  const menuUrl = menuBaseUrl

  const openQr = () => {
    const encoded = encodeURIComponent(menuUrl)
    setQrDataUrl(`https://api.qrserver.com/v1/create-qr-code/?size=400x400&data=${encoded}&format=png&qzone=1`)
    setShowQr(true)
  }

  const openTableQrs = async () => {
    setShowTableQrs(true)
    if (tableList.length > 0) return
    setTableQrLoading(true)
    try {
      const data = await adminListAll('restaurant_tables', 'name')
      setTableList(data as { id: string; name: string }[])
    } catch { /* empty */ }
    setTableQrLoading(false)
  }

  const tableQrUrl = (tableName: string) => {
    const url = `${menuBaseUrl}?table=${encodeURIComponent(tableName)}`
    return `https://api.qrserver.com/v1/create-qr-code/?size=400x400&data=${encodeURIComponent(url)}&format=png&qzone=1`
  }

  const downloadTableQr = (tableName: string) => {
    const url = tableQrUrl(tableName)
    fetch(url)
      .then(r => r.blob())
      .then(blob => {
        const a = document.createElement('a')
        a.href = URL.createObjectURL(blob)
        a.download = `qr-table-${tableName.replace(/\s+/g, '-')}.png`
        a.click()
        URL.revokeObjectURL(a.href)
      })
      .catch(() => window.open(url, '_blank'))
  }

  const downloadQr = () => {
    fetch(qrDataUrl)
      .then(r => r.blob())
      .then(blob => {
        const a = document.createElement('a')
        a.href = URL.createObjectURL(blob)
        a.download = 'menu-qr-code.png'
        a.click()
        URL.revokeObjectURL(a.href)
      })
      .catch(() => window.open(qrDataUrl, '_blank'))
  }

  return (
    <div className="max-w-5xl mx-auto space-y-5">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold text-white flex items-center gap-2"><Utensils className="w-5 h-5 text-[var(--primary)]" /> Menu</h1>
        <div className="flex gap-2">
          <button onClick={openTableQrs}
            className="flex items-center gap-2 px-4 py-2 border border-white/20 text-white/70 rounded-xl text-sm font-semibold hover:bg-white/5 transition-colors">
            <Table2 className="w-4 h-4" /> Table QR Codes
          </button>
          <button onClick={openQr}
            className="flex items-center gap-2 px-4 py-2 border border-[var(--primary)]/40 text-[var(--primary)] rounded-xl text-sm font-semibold hover:bg-[var(--primary)]/10 transition-colors">
            <QrCode className="w-4 h-4" /> Menu QR Code
          </button>
          <button onClick={openNew} className="flex items-center gap-2 px-4 py-2 bg-[var(--primary)] text-black rounded-xl text-sm font-semibold hover:bg-[#d4af5a] transition-colors">
          <Plus className="w-4 h-4" /> Add Item
          </button>
        </div>
      </div>

      {/* Per-table QR Codes Modal */}
      {showTableQrs && (
        <div className="fixed inset-0 bg-black/80 flex items-start justify-center z-50 p-4 overflow-y-auto"
          onClick={e => { if (e.target === e.currentTarget) setShowTableQrs(false) }}>
          <div className="bg-[#13131f] border border-white/10 rounded-2xl p-6 w-full max-w-3xl space-y-5 my-8">
            <div className="flex items-center justify-between">
              <h2 className="text-white font-semibold flex items-center gap-2">
                <Table2 className="w-4 h-4 text-[var(--primary)]" /> Table QR Codes
              </h2>
              <button onClick={() => setShowTableQrs(false)} className="text-white/40 hover:text-white"><X className="w-4 h-4" /></button>
            </div>
            <p className="text-white/40 text-xs">Each QR code opens the menu with the table number pre-filled. Print and place on each table.</p>

            {tableQrLoading ? (
              <div className="py-16 text-center text-white/30">Loading tables…</div>
            ) : tableList.length === 0 ? (
              <div className="py-16 text-center text-white/30">
                <Table2 className="w-10 h-10 mx-auto mb-3 opacity-20" />
                <p>No tables found.</p>
                <p className="text-xs mt-1">Add tables in Admin → Tables first.</p>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
                {tableList.map(table => (
                  <div key={table.id} className="bg-white/5 border border-white/10 rounded-xl p-3 flex flex-col items-center gap-2">
                    <div className="bg-white rounded-lg p-2">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={tableQrUrl(table.name)}
                        alt={`QR for ${table.name}`}
                        className="w-24 h-24"
                      />
                    </div>
                    <p className="text-white/80 text-sm font-semibold text-center">{table.name}</p>
                    <p className="text-white/30 text-[10px] text-center break-all">
                      {menuBaseUrl}?table={table.name}
                    </p>
                    <button
                      onClick={() => downloadTableQr(table.name)}
                      className="w-full py-1.5 rounded-lg bg-[var(--primary)] text-black text-xs font-bold flex items-center justify-center gap-1 hover:opacity-90 transition-opacity">
                      <Download className="w-3 h-3" /> Download
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="flex items-center gap-2 pt-2 border-t border-white/[0.06]">
              <ChevronDown className="w-3.5 h-3.5 text-white/30" />
              <p className="text-white/30 text-xs">Customer scans QR → menu opens → table is pre-filled → they add items and place order → admin gets alert</p>
            </div>
          </div>
        </div>
      )}

      {/* QR Code Modal */}
      {showQr && (
        <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-50 p-4"
          onClick={e => { if (e.target === e.currentTarget) setShowQr(false) }}>
          <div className="bg-[#13131f] border border-white/10 rounded-2xl p-6 w-full max-w-sm space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-white font-semibold flex items-center gap-2">
                <QrCode className="w-4 h-4 text-[var(--primary)]" /> Menu QR Code
              </h2>
              <button onClick={() => setShowQr(false)} className="text-white/40 hover:text-white"><X className="w-4 h-4" /></button>
            </div>

            {/* QR image on white background so it scans properly */}
            <div className="bg-white rounded-xl p-5 flex items-center justify-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img ref={qrRef} src={qrDataUrl} alt="Menu QR Code" className="w-56 h-56" />
            </div>

            <div className="bg-white/5 rounded-xl px-3 py-2.5">
              <p className="text-white/40 text-xs mb-0.5">Scans open:</p>
              <a href={menuUrl} target="_blank" rel="noopener noreferrer"
                className="text-[var(--primary)] text-xs break-all flex items-center gap-1 hover:underline">
                {menuUrl} <ExternalLink className="w-3 h-3 shrink-0" />
              </a>
            </div>

            <p className="text-white/30 text-xs text-center">
              Print and place on each table — customers scan to view the full menu
            </p>

            <button onClick={downloadQr}
              className="w-full py-2.5 rounded-xl bg-[var(--primary)] text-black font-bold text-sm flex items-center justify-center gap-2 hover:opacity-90 transition-opacity">
              <Download className="w-4 h-4" /> Download QR Code (.png)
            </button>
          </div>
        </div>
      )}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {categories.map(c => (
          <button key={c} onClick={() => setCatFilter(c)} className={`px-3 py-1.5 rounded-lg text-xs whitespace-nowrap transition-colors ${catFilter === c ? 'bg-[var(--primary)] text-black font-semibold' : 'bg-white/5 text-white/50 hover:text-white'}`}>
            {c === 'all' ? `All (${items.length})` : c}
          </button>
        ))}
      </div>
      {loading ? <div className="flex items-center justify-center h-32 text-white/30">Loading...</div> : (
        <div className="grid grid-cols-1 gap-2">
          {filtered.map(item => (
            <div key={item.id} className={`flex items-center gap-3 p-3 rounded-xl border border-white/5 transition-opacity ${item.is_active ? '' : 'opacity-40'}`}>
              <span className={`w-3 h-3 rounded-sm border shrink-0 ${item.is_veg ? 'border-green-500 bg-green-500' : 'border-red-500 bg-red-500'}`} />
              <div className="flex-1 min-w-0">
                <p className="text-white/90 text-sm font-medium">{item.name}</p>
                <p className="text-white/30 text-xs">{item.category} · GST {item.tax_rate}%{!item.is_active ? ' · Inactive' : ''}</p>
              </div>
              <p className="text-[var(--primary)] font-bold text-sm shrink-0">₹{item.price}</p>
              <div className="flex gap-1">
                <button onClick={() => openEdit(item)} className="p-1.5 bg-white/5 hover:bg-white/10 text-white/50 hover:text-white rounded-lg transition-colors"><Pencil className="w-3.5 h-3.5" /></button>
                <button onClick={() => del(item.id)} className="p-1.5 bg-red-500/10 hover:bg-red-500/20 text-red-400 rounded-lg transition-colors"><Trash2 className="w-3.5 h-3.5" /></button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Edit modal */}
      {editing && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4">
          <div className="bg-[var(--bg-card)] border border-white/10 rounded-2xl p-5 w-full max-w-md space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-white font-semibold">{isNew ? 'Add Item' : 'Edit Item'}</h2>
              <button onClick={close} className="text-white/40 hover:text-white"><X className="w-4 h-4" /></button>
            </div>
            {[['name','Item Name','text'],['description','Description (optional)','text']].map(([k,ph]) => (
              <input key={k} value={(editing as Record<string,string>)[k] ?? ''} onChange={e => setEditing(p => ({ ...p, [k]: e.target.value }))} placeholder={ph}
                className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-white text-sm outline-none focus:border-[var(--primary)]/30" />
            ))}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-white/40 text-xs">Price (₹)</label>
                <input type="number" value={editing.price ?? 0} onChange={e => setEditing(p => ({ ...p, price: Number(e.target.value) }))}
                  className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-white text-sm outline-none focus:border-[var(--primary)]/30 mt-1" />
              </div>
              <div>
                <label className="text-white/40 text-xs">Category</label>
                <select value={editing.category} onChange={e => setEditing(p => ({ ...p, category: e.target.value }))}
                  className="w-full bg-[var(--bg-card)] border border-white/10 rounded-xl px-3 py-2 text-white text-sm outline-none focus:border-[var(--primary)]/30 mt-1">
                  {CATS.map(c => <option key={c}>{c}</option>)}
                </select>
              </div>
              <div>
                <label className="text-white/40 text-xs">GST Rate</label>
                <select value={editing.tax_rate} onChange={e => setEditing(p => ({ ...p, tax_rate: Number(e.target.value) }))}
                  className="w-full bg-[var(--bg-card)] border border-white/10 rounded-xl px-3 py-2 text-white text-sm outline-none mt-1">
                  {TAX_OPTS.map(t => <option key={t} value={t}>{t}%</option>)}
                </select>
              </div>
              <div>
                <label className="text-white/40 text-xs">Sort Order</label>
                <input type="number" value={editing.sort_order ?? 0} onChange={e => setEditing(p => ({ ...p, sort_order: Number(e.target.value) }))}
                  className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-white text-sm outline-none mt-1" />
              </div>
            </div>
            <div className="flex gap-4">
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={editing.is_veg} onChange={e => setEditing(p => ({ ...p, is_veg: e.target.checked }))} className="accent-green-500" />
                <span className="text-white/60 text-sm">Vegetarian</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={editing.is_active} onChange={e => setEditing(p => ({ ...p, is_active: e.target.checked }))} className="accent-[var(--primary)]" />
                <span className="text-white/60 text-sm">Active</span>
              </label>
            </div>
            <div className="flex gap-3 pt-1">
              <button onClick={close} className="flex-1 py-2 rounded-xl bg-white/5 text-white/50 text-sm hover:bg-white/10 transition-colors">Cancel</button>
              <button onClick={save} disabled={saving} className="flex-1 py-2 rounded-xl bg-[var(--primary)] text-black font-semibold text-sm hover:bg-[#d4af5a] transition-colors flex items-center justify-center gap-2 disabled:opacity-50">
                <Save className="w-3.5 h-3.5" /> {saving ? 'Saving…' : 'Save'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
