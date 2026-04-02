'use client'
import { useEffect, useState, useCallback } from 'react'
import {
  CalendarCheck, Filter, RefreshCw, Phone, Mail, Calendar,
  Check, X, MessageSquare, Users, ChevronRight, BedDouble,
  Plane, PartyPopper, FileText, Save, Printer, Plus, Trash2,
} from 'lucide-react'
import { adminListAll, adminUpdate } from '@/lib/supabase-admin-client'
import { useSiteConfig } from '@/lib/use-site-config'

function WhatsAppIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor">
      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
    </svg>
  )
}

interface Booking {
  id: string
  name: string
  phone: string
  email?: string
  enquiry_type: string
  message?: string
  preferred_date?: string
  guests?: number
  status: string
  is_read: boolean
  created_at: string
  source?: string
  notes?: string
  record_type?: string
}

const BOOKING_TYPES = ['hotel', 'event', 'travel'] as const
const statuses      = ['', 'pending', 'contacted', 'confirmed', 'cancelled']
const sources       = ['', 'website', 'oyo', 'makemytrip', 'goibibo', 'booking_com', 'cleartrip', 'yatra']

const typeIcon: Record<string, React.ElementType> = {
  hotel:  BedDouble,
  event:  PartyPopper,
  travel: Plane,
}
const typeColor: Record<string, string> = {
  hotel:  'bg-blue-500/15  text-blue-400  border-blue-500/20',
  event:  'bg-pink-500/15  text-pink-400  border-pink-500/20',
  travel: 'bg-teal-500/15  text-teal-400  border-teal-500/20',
}
const statusColor: Record<string, string> = {
  pending:   'bg-amber-500/15  text-amber-400',
  contacted: 'bg-blue-500/15   text-blue-400',
  confirmed: 'bg-green-500/15  text-green-400',
  cancelled: 'bg-red-500/15    text-red-400',
}
const sourceInfo: Record<string, { label: string; color: string }> = {
  oyo:         { label: '🏨 OYO',         color: 'bg-red-500/15 text-red-400 border border-red-500/20' },
  makemytrip:  { label: '✈️ MMT',         color: 'bg-blue-500/15 text-blue-400 border border-blue-500/20' },
  goibibo:     { label: '🌐 Goibibo',     color: 'bg-purple-500/15 text-purple-400 border border-purple-500/20' },
  booking_com: { label: '📋 Booking.com', color: 'bg-sky-500/15 text-sky-400 border border-sky-500/20' },
  cleartrip:   { label: '🌄 Cleartrip',   color: 'bg-orange-500/15 text-orange-400 border border-orange-500/20' },
  yatra:       { label: '🗺️ Yatra',       color: 'bg-teal-500/15 text-teal-400 border border-teal-500/20' },
  website:     { label: '🌐 Website',     color: 'bg-green-500/10 text-green-400/70 border border-green-500/15' },
}

interface InvoiceLine { desc: string; qty: number; rate: number }

export default function BookingsPage() {
  const { config } = useSiteConfig()
  const [bookings, setBookings]       = useState<Booking[]>([])
  const [loading, setLoading]         = useState(true)
  const [statusFilter, setStatusFilter] = useState('')
  const [typeFilter, setTypeFilter]   = useState('')
  const [sourceFilter, setSourceFilter] = useState('')
  const [selected, setSelected]       = useState<Booking | null>(null)
  const [adminNotes, setAdminNotes]   = useState('')
  const [savingNotes, setSavingNotes] = useState(false)
  const [actionLoading, setActionLoading] = useState<string | null>(null)
  // Invoice state
  const [showInvoice, setShowInvoice] = useState(false)
  const [invoiceLines, setInvoiceLines] = useState<InvoiceLine[]>([])
  const [invoiceTax, setInvoiceTax]   = useState(0)

  function openInvoice(b: Booking) {
    // Pre-fill one line item based on booking type
    const desc =
      b.enquiry_type === 'hotel'  ? `Hotel Room Booking${b.message?.match(/Room:\s*([^.]+)/)?.[1] ? ' — ' + b.message.match(/Room:\s*([^.]+)/)?.[1]?.trim() : ''}` :
      b.enquiry_type === 'event'  ? `Event Hall Booking${b.message?.match(/Event:\s*([^.]+)/)?.[1] ? ' — ' + b.message.match(/Event:\s*([^.]+)/)?.[1]?.trim() : ''}` :
      b.enquiry_type === 'travel' ? `Travel Package${b.message?.match(/Package:\s*([^.]+)/)?.[1] ? ' — ' + b.message.match(/Package:\s*([^.]+)/)?.[1]?.trim() : ''}` :
      'Booking'
    setInvoiceLines([{ desc, qty: 1, rate: 0 }])
    setInvoiceTax(0)
    setShowInvoice(true)
  }

  function printInvoice() {
    if (!selected) return
    const subtotal = invoiceLines.reduce((s, l) => s + l.qty * l.rate, 0)
    const tax      = Math.round(subtotal * invoiceTax / 100)
    const total    = subtotal + tax
    const fmt      = (n: number) => '₹' + n.toLocaleString('en-IN')
    const siteName = config.hotel_name || 'Sharda Palace'
    const phone    = config.phone || ''
    const email    = config.email || ''
    const address  = config.address || ''
    const ref      = selected.id.slice(0, 8).toUpperCase()
    const today    = new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })

    const rows = invoiceLines.map((l, i) => `
      <tr style="border-bottom:1px solid #e5e7eb">
        <td style="padding:10px 8px;color:#374151">${i + 1}. ${l.desc}</td>
        <td style="padding:10px 8px;text-align:center;color:#374151">${l.qty}</td>
        <td style="padding:10px 8px;text-align:right;color:#374151">${fmt(l.rate)}</td>
        <td style="padding:10px 8px;text-align:right;font-weight:600;color:#111827">${fmt(l.qty * l.rate)}</td>
      </tr>`).join('')

    const html = `<!DOCTYPE html><html><head><meta charset='UTF-8'>
      <title>Invoice ${ref} — ${siteName}</title>
      <style>
        * { box-sizing: border-box; }
        body { font-family: 'Segoe UI', Arial, sans-serif; margin: 0; padding: 32px; background: #fff; color: #111; }
        @media print {
          body { padding: 16px; }
          .no-print { display: none; }
          @page { margin: 1cm; }
        }
      </style>
    </head><body>
      <div class='no-print' style='margin-bottom:20px;display:flex;gap:12px'>
        <button onclick='window.print()' style='background:#c9a84c;color:#fff;border:none;padding:10px 24px;border-radius:8px;font-size:14px;font-weight:600;cursor:pointer'>\uD83D\uDDB6 Print / Save as PDF</button>
        <button onclick='window.close()' style='background:#f3f4f6;border:none;padding:10px 20px;border-radius:8px;cursor:pointer'>Close</button>
      </div>
      <div style='border:2px solid #f3f4f6;border-radius:12px;padding:32px'>
        <div style='display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:32px'>
          <div>
            <h1 style='margin:0 0 4px;font-size:24px'>${siteName}</h1>
            ${phone ? `<p style='margin:2px 0;color:#6b7280;font-size:13px'>☎ ${phone}</p>` : ''}
            ${email ? `<p style='margin:2px 0;color:#6b7280;font-size:13px'>&#x2709; ${email}</p>` : ''}
            ${address ? `<p style='margin:2px 0;color:#6b7280;font-size:13px'>&#x1F4CD; ${address}</p>` : ''}
          </div>
          <div style='text-align:right'>
            <h2 style='margin:0;font-size:28px;color:#c9a84c;letter-spacing:2px'>INVOICE</h2>
            <p style='margin:4px 0 2px;color:#374151;font-size:13px'>Ref: #${ref}</p>
            <p style='margin:0;color:#6b7280;font-size:12px'>${today}</p>
          </div>
        </div>
        <div style='background:#f9fafb;border-radius:8px;padding:16px;margin-bottom:24px'>
          <p style='margin:0 0 6px;font-size:12px;color:#9ca3af;text-transform:uppercase;letter-spacing:1px'>Billed To</p>
          <p style='margin:0;font-size:16px;font-weight:600'>${selected.name}</p>
          ${selected.phone ? `<p style='margin:4px 0 0;color:#374151;font-size:13px'>${selected.phone}</p>` : ''}
          ${selected.email ? `<p style='margin:2px 0 0;color:#374151;font-size:13px'>${selected.email}</p>` : ''}
          ${selected.preferred_date ? `<p style='margin:8px 0 0;color:#6b7280;font-size:12px'>Date of Service: ${selected.preferred_date}</p>` : ''}
          ${selected.guests ? `<p style='margin:2px 0 0;color:#6b7280;font-size:12px'>Guests: ${selected.guests}</p>` : ''}
        </div>
        <table style='width:100%;border-collapse:collapse;margin-bottom:24px'>
          <thead>
            <tr style='background:#f3f4f6'>
              <th style='padding:10px 8px;text-align:left;font-size:12px;text-transform:uppercase;color:#6b7280;letter-spacing:1px'>Description</th>
              <th style='padding:10px 8px;text-align:center;font-size:12px;text-transform:uppercase;color:#6b7280;letter-spacing:1px'>Qty</th>
              <th style='padding:10px 8px;text-align:right;font-size:12px;text-transform:uppercase;color:#6b7280;letter-spacing:1px'>Rate</th>
              <th style='padding:10px 8px;text-align:right;font-size:12px;text-transform:uppercase;color:#6b7280;letter-spacing:1px'>Amount</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
        <div style='display:flex;justify-content:flex-end'>
          <div style='min-width:240px'>
            <div style='display:flex;justify-content:space-between;padding:6px 0;color:#374151'>
              <span>Subtotal</span><span>${fmt(subtotal)}</span>
            </div>
            ${invoiceTax > 0 ? `<div style='display:flex;justify-content:space-between;padding:6px 0;color:#374151'>
              <span>Tax (${invoiceTax}%)</span><span>${fmt(tax)}</span>
            </div>` : ''}
            <div style='display:flex;justify-content:space-between;padding:10px 0;font-size:18px;font-weight:700;border-top:2px solid #111;margin-top:4px'>
              <span>Total</span><span style='color:#c9a84c'>${fmt(total)}</span>
            </div>
          </div>
        </div>
        <p style='margin:32px 0 0;padding-top:16px;border-top:1px solid #e5e7eb;color:#9ca3af;font-size:11px;text-align:center'>Thank you for choosing ${siteName}. This is a computer-generated invoice.</p>
      </div>
    </body></html>`

    const w = window.open('', '_blank', 'width=800,height=900')
    if (w) { w.document.write(html); w.document.close() }
  }

  const load = useCallback(async () => {
    setLoading(true)
    try {
      let data = await adminListAll('enquiries', 'created_at', false) as Booking[]
      // Use record_type if the column exists (migration-record-type.sql run);
      // fall back to enquiry_type-based split for older databases
      const hasRecordType = data.some(b => b.record_type != null)
      if (hasRecordType) {
        data = data.filter(b => b.record_type === 'booking')
      } else {
        data = data.filter(b => ['hotel', 'event', 'travel'].includes(b.enquiry_type))
      }
      if (statusFilter) data = data.filter(b => b.status === statusFilter)
      if (typeFilter)   data = data.filter(b => b.enquiry_type === typeFilter)
      if (sourceFilter) data = data.filter(b => (b.source ?? 'website') === sourceFilter)
      setBookings(data)
    } catch { /* empty */ }
    setLoading(false)
  }, [statusFilter, typeFilter, sourceFilter])

  useEffect(() => { load() }, [load])

  // When a booking is selected, sync notes
  useEffect(() => {
    if (selected) setAdminNotes(selected.notes ?? '')
  }, [selected?.id])

  async function updateStatus(id: string, status: string) {
    setActionLoading(status)
    try {
      await adminUpdate('enquiries', id, { status, is_read: true })
      await load()
      setSelected(p => p?.id === id ? { ...p, status } : p)
    } catch { /* empty */ }
    setActionLoading(null)
  }

  async function saveNotes() {
    if (!selected) return
    setSavingNotes(true)
    try {
      await adminUpdate('enquiries', selected.id, { notes: adminNotes, is_read: true })
      setSelected(p => p ? { ...p, notes: adminNotes } : null)
    } catch { /* empty */ }
    setSavingNotes(false)
  }

  const formatDate = (iso: string) =>
    new Date(iso).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })

  const TypeIcon = ({ type }: { type: string }) => {
    const I = typeIcon[type] ?? CalendarCheck
    return <I className="w-3.5 h-3.5" />
  }

  return (
    <div className="max-w-6xl mx-auto space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <h1 className="text-xl font-bold text-white flex items-center gap-2">
          <CalendarCheck className="w-5 h-5 text-[var(--primary)]" /> Bookings
          <span className="text-xs font-normal text-white/30 ml-1">Hotel · Events · Travel</span>
        </h1>
        <div className="flex items-center gap-2 flex-wrap">
          <select value={typeFilter} onChange={e => setTypeFilter(e.target.value)}
            className="bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-white text-sm outline-none">
            <option value="">All Types</option>
            {BOOKING_TYPES.map(t => <option key={t} value={t}>{t.charAt(0).toUpperCase() + t.slice(1)}</option>)}
          </select>
          <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)}
            className="bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-white text-sm outline-none">
            {statuses.map(s => <option key={s} value={s}>{s || 'All Status'}</option>)}
          </select>
          <select value={sourceFilter} onChange={e => setSourceFilter(e.target.value)}
            className="bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-white text-sm outline-none">
            {sources.map(s => <option key={s} value={s}>{s || 'All Sources'}</option>)}
          </select>
          <button onClick={load} className="p-2 bg-white/5 border border-white/10 rounded-lg text-white/50 hover:text-white transition-colors">
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Summary counts */}
      <div className="flex flex-wrap gap-3 text-xs">
        {['pending','confirmed','cancelled'].map(s => {
          const count = bookings.filter(b => b.status === s).length
          return count > 0 ? (
            <span key={s} onClick={() => setStatusFilter(statusFilter === s ? '' : s)}
              className={`px-3 py-1.5 rounded-full border cursor-pointer transition-all ${statusColor[s]} border-current/20 ${statusFilter===s ? 'ring-1 ring-current' : ''}`}>
              {count} {s}
            </span>
          ) : null
        })}
      </div>

      {loading ? (
        <div className="flex items-center justify-center h-40 text-white/30">Loading…</div>
      ) : bookings.length === 0 ? (
        <div className="flex flex-col items-center justify-center h-40 text-white/30">
          <Filter className="w-8 h-8 mb-2 opacity-30" />
          No bookings found
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-2.5">
          {bookings.map(b => (
            <div key={b.id}
              onClick={() => setSelected(s => s?.id === b.id ? null : b)}
              className={`p-4 rounded-xl border cursor-pointer transition-all hover:border-[var(--primary)]/20 ${
                selected?.id === b.id
                  ? 'border-[var(--primary)]/30 bg-[var(--primary)]/5'
                  : 'border-white/5 bg-white/[0.02]'
              }`}>
              <div className="flex items-start justify-between gap-3 flex-wrap">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap mb-1">
                    <span className="text-white/90 font-medium text-sm">{b.name}</span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] flex items-center gap-1 border ${typeColor[b.enquiry_type] ?? 'bg-white/10 text-white/40'}`}>
                      <TypeIcon type={b.enquiry_type} />{b.enquiry_type}
                    </span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] ${statusColor[b.status] ?? 'bg-white/10 text-white/40'}`}>
                      {b.status}
                    </span>
                    {b.source && b.source !== 'website' && (
                      <span className={`px-2 py-0.5 rounded-full text-[10px] ${sourceInfo[b.source]?.color ?? ''}`}>
                        {sourceInfo[b.source]?.label ?? b.source}
                      </span>
                    )}
                    {!b.is_read && <span className="w-2 h-2 rounded-full bg-[var(--primary)] animate-pulse" />}
                  </div>
                  <div className="flex items-center gap-3 text-xs text-white/30 flex-wrap">
                    <span className="flex items-center gap-1"><Phone className="w-3 h-3" />{b.phone}</span>
                    {b.preferred_date && <span className="flex items-center gap-1"><Calendar className="w-3 h-3" />{b.preferred_date}</span>}
                    {b.guests && <span className="flex items-center gap-1"><Users className="w-3 h-3" />{b.guests} guests</span>}
                    {b.email && <span className="flex items-center gap-1 text-green-400/50"><Mail className="w-3 h-3" />email ✓</span>}
                  </div>
                  {b.message && <p className="text-white/35 text-xs mt-1 truncate max-w-2xl">{b.message}</p>}
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <a href={`https://wa.me/91${b.phone}?text=${encodeURIComponent(
                    `Hi ${b.name}, this is ${b.enquiry_type} team from Sharda Palace. We received your booking request${b.preferred_date ? ' for ' + b.preferred_date : ''}. We will confirm your booking shortly. 🙏`
                  )}`}
                    target="_blank" rel="noopener noreferrer"
                    onClick={e => e.stopPropagation()}
                    className="p-1.5 bg-green-500/10 hover:bg-green-500/20 text-green-400 rounded-lg transition-colors" title="WhatsApp">
                    <WhatsAppIcon className="w-3.5 h-3.5" />
                  </a>
                  {b.status === 'pending' && (
                    <>
                      <button onClick={e => { e.stopPropagation(); updateStatus(b.id, 'contacted') }}
                        className="p-1.5 bg-blue-500/10 hover:bg-blue-500/20 text-blue-400 rounded-lg transition-colors" title="Mark Contacted">
                        <Phone className="w-3.5 h-3.5" />
                      </button>
                      <button onClick={e => { e.stopPropagation(); updateStatus(b.id, 'confirmed') }}
                        className="p-1.5 bg-green-500/10 hover:bg-green-500/20 text-green-400 rounded-lg transition-colors" title="Confirm Booking">
                        <Check className="w-3.5 h-3.5" />
                      </button>
                      <button onClick={e => { e.stopPropagation(); updateStatus(b.id, 'cancelled') }}
                        className="p-1.5 bg-red-500/10 hover:bg-red-500/20 text-red-400 rounded-lg transition-colors" title="Cancel Booking">
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}
                  <ChevronRight className={`w-4 h-4 text-white/20 transition-transform ${selected?.id === b.id ? 'rotate-90' : ''}`} />
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ── DETAIL PANEL ── */}
      {selected && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-40 flex justify-end"
          onClick={e => { if (e.target === e.currentTarget) setSelected(null) }}>
          <div className="bg-[#10101e] border-l border-white/10 w-full max-w-md h-full overflow-y-auto flex flex-col">
            {/* Panel header */}
            <div className="flex items-center justify-between p-5 border-b border-white/[0.06] sticky top-0 bg-[#10101e] z-10">
              <div className="flex items-center gap-2">
                <TypeIcon type={selected.enquiry_type} />
                <span className="text-white font-semibold capitalize">{selected.enquiry_type} Booking</span>
                <span className={`px-2 py-0.5 rounded-full text-[10px] ${statusColor[selected.status] ?? ''}`}>{selected.status}</span>
              </div>
              <button onClick={() => setSelected(null)} className="text-white/40 hover:text-white p-1">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-5 flex-1">
              {/* Guest info */}
              <div className="space-y-2">
                <p className="text-white/30 text-[10px] uppercase tracking-widest">Guest Information</p>
                <div className="bg-white/[0.03] rounded-xl p-4 space-y-2.5">
                  <div className="flex items-center gap-2">
                    <span className="text-white font-semibold">{selected.name}</span>
                    {selected.source && selected.source !== 'website' && (
                      <span className={`px-2 py-0.5 rounded-full text-[10px] ${sourceInfo[selected.source]?.color ?? ''}`}>
                        {sourceInfo[selected.source]?.label ?? selected.source}
                      </span>
                    )}
                  </div>
                  <a href={`tel:${selected.phone}`} className="flex items-center gap-2 text-sm text-[var(--primary)] hover:underline">
                    <Phone className="w-3.5 h-3.5" /> {selected.phone}
                  </a>
                  {selected.email && (
                    <a href={`mailto:${selected.email}`} className="flex items-center gap-2 text-sm text-blue-400 hover:underline">
                      <Mail className="w-3.5 h-3.5" /> {selected.email}
                    </a>
                  )}
                  {!selected.email && (
                    <p className="flex items-center gap-2 text-xs text-white/25 italic">
                      <Mail className="w-3 h-3" /> No email provided — confirmation via phone only
                    </p>
                  )}
                </div>
              </div>

              {/* Booking details */}
              <div className="space-y-2">
                <p className="text-white/30 text-[10px] uppercase tracking-widest">Booking Details</p>
                <div className="bg-white/[0.03] rounded-xl p-4 space-y-2.5">
                  {selected.preferred_date && (
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-white/40 flex items-center gap-1.5"><Calendar className="w-3.5 h-3.5" /> Date</span>
                      <span className="text-white">{selected.preferred_date}</span>
                    </div>
                  )}
                  {selected.guests && (
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-white/40 flex items-center gap-1.5"><Users className="w-3.5 h-3.5" /> Guests</span>
                      <span className="text-white">{selected.guests}</span>
                    </div>
                  )}
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-white/40">Received</span>
                    <span className="text-white/60">{formatDate(selected.created_at)}</span>
                  </div>
                </div>
              </div>

              {/* Message */}
              {selected.message && (
                <div className="space-y-2">
                  <p className="text-white/30 text-[10px] uppercase tracking-widest">Message from Guest</p>
                  <div className="bg-white/[0.03] rounded-xl p-4">
                    <p className="text-white/60 text-sm leading-relaxed whitespace-pre-wrap">{selected.message}</p>
                  </div>
                </div>
              )}

              {/* Admin notes */}
              <div className="space-y-2">
                <p className="text-white/30 text-[10px] uppercase tracking-widest flex items-center gap-1.5">
                  <FileText className="w-3 h-3" /> Admin Notes (internal — not shared with guest)
                </p>
                <textarea
                  value={adminNotes}
                  onChange={e => setAdminNotes(e.target.value)}
                  rows={3}
                  placeholder="Room allotted: Deluxe 204. Advance received: ₹2,000…"
                  className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2.5 text-white/80 text-sm outline-none focus:border-[var(--primary)]/40 resize-none"
                />
                <button onClick={saveNotes} disabled={savingNotes}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs bg-white/5 border border-white/10 rounded-lg text-white/50 hover:text-white transition-colors disabled:opacity-50">
                  <Save className="w-3 h-3" /> {savingNotes ? 'Saving…' : 'Save Notes'}
                </button>
              </div>
            </div>

            {/* Actions */}
            <div className="p-5 border-t border-white/[0.06] space-y-3 sticky bottom-0 bg-[#10101e]">
              <p className="text-white/25 text-xs text-center">
                {selected.email
                  ? '✉️ Guest has email — confirmation/rejection email will be sent automatically'
                  : '📞 No email — contact guest via phone or WhatsApp below'}
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => updateStatus(selected.id, 'confirmed')}
                  disabled={selected.status === 'confirmed' || actionLoading !== null}
                  className="flex items-center justify-center gap-2 py-3 rounded-xl bg-green-500/15 border border-green-500/25 text-green-400 font-semibold text-sm hover:bg-green-500/25 transition-colors disabled:opacity-40">
                  {actionLoading === 'confirmed' ? '…' : <><Check className="w-4 h-4" /> Confirm</>}
                </button>
                <button
                  onClick={() => updateStatus(selected.id, 'cancelled')}
                  disabled={selected.status === 'cancelled' || actionLoading !== null}
                  className="flex items-center justify-center gap-2 py-3 rounded-xl bg-red-500/15 border border-red-500/25 text-red-400 font-semibold text-sm hover:bg-red-500/25 transition-colors disabled:opacity-40">
                  {actionLoading === 'cancelled' ? '…' : <><X className="w-4 h-4" /> Decline</>}
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => updateStatus(selected.id, 'contacted')}
                  disabled={selected.status === 'contacted' || actionLoading !== null}
                  className="flex items-center justify-center gap-2 py-2.5 rounded-xl bg-blue-500/10 border border-blue-500/20 text-blue-400 text-xs hover:bg-blue-500/20 transition-colors disabled:opacity-40">
                  <Phone className="w-3 h-3" /> Mark Contacted
                </button>
                <a href={`https://wa.me/91${selected.phone}?text=${encodeURIComponent(
                  `Hi ${selected.name}, regarding your ${selected.enquiry_type} booking${selected.preferred_date ? ' on ' + selected.preferred_date : ''} at Sharda Palace — `
                )}`}
                  target="_blank" rel="noopener noreferrer"
                  className="flex items-center justify-center gap-2 py-2.5 rounded-xl bg-green-500/10 border border-green-500/20 text-green-400 text-xs hover:bg-green-500/20 transition-colors">
                  <WhatsAppIcon className="w-3 h-3" /> WhatsApp
                </a>
              </div>
              <div className="flex gap-2">
                {selected.email && (
                  <a href={`mailto:${selected.email}?subject=Your ${selected.enquiry_type} booking at Sharda Palace&body=Dear ${selected.name},%0A%0AThank you for your booking request.%0A%0ARegards,%0ASharda Palace Team`}
                    className="flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-white/5 border border-white/10 text-white/50 text-xs hover:text-white transition-colors">
                    <MessageSquare className="w-3 h-3" /> Email Guest
                  </a>
                )}
                <button onClick={() => openInvoice(selected)}
                  className="flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-400 text-xs hover:bg-amber-500/20 transition-colors">
                  <Printer className="w-3 h-3" /> Generate Invoice
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── INVOICE EDITOR MODAL ── */}
      {showInvoice && selected && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4"
          onClick={e => { if (e.target === e.currentTarget) setShowInvoice(false) }}>
          <div className="bg-[#10101e] border border-white/10 rounded-2xl w-full max-w-lg overflow-y-auto max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between p-5 border-b border-white/[0.06] sticky top-0 bg-[#10101e]">
              <div className="flex items-center gap-2">
                <Printer className="w-4 h-4 text-amber-400" />
                <span className="text-white font-semibold">Generate Invoice</span>
                <span className="text-white/30 text-xs">#{selected.id.slice(0, 8).toUpperCase()}</span>
              </div>
              <button onClick={() => setShowInvoice(false)} className="text-white/40 hover:text-white p-1"><X className="w-4 h-4" /></button>
            </div>

            <div className="p-5 space-y-4 flex-1 overflow-y-auto">
              {/* Guest summary */}
              <div className="bg-white/[0.03] rounded-xl p-3 text-sm">
                <p className="text-white font-medium">{selected.name}</p>
                <p className="text-white/40 text-xs mt-0.5">{selected.phone}{selected.email ? ` · ${selected.email}` : ''}</p>
                {selected.preferred_date && <p className="text-white/40 text-xs">Date: {selected.preferred_date}</p>}
              </div>

              {/* Line items */}
              <div className="space-y-2">
                <p className="text-white/30 text-[10px] uppercase tracking-widest">Line Items</p>
                {invoiceLines.map((line, i) => (
                  <div key={i} className="flex gap-2 items-start">
                    <input value={line.desc} onChange={e => setInvoiceLines(ls => ls.map((l, j) => j === i ? { ...l, desc: e.target.value } : l))}
                      placeholder="Description"
                      className="flex-1 bg-white/5 border border-white/10 rounded-lg px-2.5 py-2 text-white text-sm outline-none focus:border-[var(--primary)]/40 min-w-0" />
                    <input type="number" value={line.qty} min={1} onChange={e => setInvoiceLines(ls => ls.map((l, j) => j === i ? { ...l, qty: Number(e.target.value) } : l))}
                      className="w-14 bg-white/5 border border-white/10 rounded-lg px-2 py-2 text-white text-sm outline-none text-center focus:border-[var(--primary)]/40" />
                    <div className="relative">
                      <span className="absolute left-2 top-2 text-white/30 text-sm">₹</span>
                      <input type="number" value={line.rate} min={0} onChange={e => setInvoiceLines(ls => ls.map((l, j) => j === i ? { ...l, rate: Number(e.target.value) } : l))}
                        placeholder="Rate"
                        className="w-28 bg-white/5 border border-white/10 rounded-lg pl-6 pr-2 py-2 text-white text-sm outline-none focus:border-[var(--primary)]/40" />
                    </div>
                    <button onClick={() => setInvoiceLines(ls => ls.filter((_, j) => j !== i))} disabled={invoiceLines.length === 1}
                      className="p-2 text-red-400/60 hover:text-red-400 disabled:opacity-30">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
                <button onClick={() => setInvoiceLines(ls => [...ls, { desc: '', qty: 1, rate: 0 }])}
                  className="flex items-center gap-1.5 text-xs text-[var(--primary)] hover:text-[var(--primary)]/80 transition-colors py-1">
                  <Plus className="w-3.5 h-3.5" /> Add Line Item
                </button>
              </div>

              {/* Tax */}
              <div className="flex items-center gap-3">
                <label className="text-white/30 text-[10px] uppercase tracking-widest whitespace-nowrap">Tax / GST %</label>
                <input type="number" value={invoiceTax} min={0} max={100} onChange={e => setInvoiceTax(Number(e.target.value))}
                  className="w-20 bg-white/5 border border-white/10 rounded-lg px-2.5 py-1.5 text-white text-sm outline-none focus:border-[var(--primary)]/40" />
                <span className="text-white/30 text-xs">(0 = no tax)</span>
              </div>

              {/* Total preview */}
              {(() => {
                const sub   = invoiceLines.reduce((s, l) => s + l.qty * l.rate, 0)
                const tax   = Math.round(sub * invoiceTax / 100)
                const total = sub + tax
                const fmt   = (n: number) => '₹' + n.toLocaleString('en-IN')
                return (
                  <div className="bg-white/[0.03] rounded-xl p-4 space-y-1.5">
                    <div className="flex justify-between text-sm text-white/50">
                      <span>Subtotal</span><span>{fmt(sub)}</span>
                    </div>
                    {invoiceTax > 0 && (
                      <div className="flex justify-between text-sm text-white/50">
                        <span>Tax ({invoiceTax}%)</span><span>{fmt(tax)}</span>
                      </div>
                    )}
                    <div className="flex justify-between text-base font-bold text-white pt-1.5 border-t border-white/[0.06]">
                      <span>Total</span><span className="text-amber-400">{fmt(total)}</span>
                    </div>
                  </div>
                )
              })()}
            </div>

            <div className="p-5 border-t border-white/[0.06] flex gap-3 sticky bottom-0 bg-[#10101e]">
              <button onClick={printInvoice}
                className="flex-1 flex items-center justify-center gap-2 py-3 bg-amber-500 hover:bg-amber-400 text-black font-bold rounded-xl transition-colors">
                <Printer className="w-4 h-4" /> Print / Save PDF
              </button>
              <button onClick={() => setShowInvoice(false)}
                className="px-5 py-3 bg-white/5 border border-white/10 rounded-xl text-white/50 hover:text-white transition-colors">
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
