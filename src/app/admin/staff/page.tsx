'use client'
import { useState, useEffect, useCallback } from 'react'
import { Users, Plus, Wifi, WifiOff, RefreshCw, LogIn, LogOut, X, Pencil, Save, Clock, Calendar } from 'lucide-react'
import { adminListAll, adminInsert, adminUpdate, getSupabaseAdmin } from '@/lib/supabase-admin-client'
import { mgmtDb, type IAttendanceRecord, today, nowISO } from '@/lib/management-db'

interface StaffMember {
  id: string; name: string; role: string; phone?: string
  shift: string; monthly_salary?: number; is_active: boolean
}
const ROLES   = ['manager','chef','waiter','housekeeping','security','accountant','other']
const SHIFTS  = ['morning','evening','night','full']
const ROLE_COLORS: Record<string, string> = {
  manager:'bg-purple-500/15 text-purple-400', chef:'bg-orange-500/15 text-orange-400',
  waiter:'bg-blue-500/15 text-blue-400', housekeeping:'bg-green-500/15 text-green-400',
  security:'bg-red-500/15 text-red-400', accountant:'bg-yellow-500/15 text-yellow-400', other:'bg-white/10 text-white/40'
}
const blank = (): Partial<StaffMember> => ({ name:'', role:'waiter', phone:'', shift:'morning', monthly_salary:0, is_active:true })

export default function StaffPage() {
  const [tab, setTab] = useState<'team'|'attendance'>('team')
  const [staff, setStaff] = useState<StaffMember[]>([])
  const [attendance, setAttendance] = useState<IAttendanceRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [isOnline, setIsOnline] = useState(typeof navigator !== 'undefined' ? navigator.onLine : true)
  const [pendingSync, setPendingSync] = useState(0)
  const [editing, setEditing] = useState<Partial<StaffMember>|null>(null)
  const [isNew, setIsNew] = useState(false)
  const [saving, setSaving] = useState(false)
  const [attendDate, setAttendDate] = useState(today())

  const loadStaff = useCallback(async () => {
    setLoading(true)
    try {
      if (navigator.onLine) {
        const data = await adminListAll('staff_members', 'name')
        const members = (data as StaffMember[]).filter(s => s.is_active)
        setStaff(members)
        await mgmtDb.staffCache.clear(); await mgmtDb.staffCache.bulkPut(members)
      } else {
        const cached = await mgmtDb.staffCache.toArray()
        setStaff(cached as StaffMember[])
      }
    } catch {
      const cached = await mgmtDb.staffCache.toArray()
      setStaff(cached as StaffMember[])
    }
    setLoading(false)
  }, [])

  const loadAttendance = useCallback(async () => {
    const local = await mgmtDb.attendance.where('date').equals(attendDate).toArray()
    setAttendance(local)
    if (navigator.onLine) {
      try {
        const sb = getSupabaseAdmin()
        const { data } = await sb.from('staff_attendance').select('*').eq('date', attendDate)
        if (data) {
          const localUnsync = local.filter(a => a.synced === 0)
          const remoteIds = new Set(data.map(d => d.staff_id))
          const onlyLocal = localUnsync.filter(a => !remoteIds.has(a.staff_id))
          setAttendance([...onlyLocal, ...data.map(d => ({ ...d, synced: 1 as 0|1 }))])
        }
      } catch { /* empty */ }
    }
    const count = await mgmtDb.attendance.where('synced').equals(0).count()
    setPendingSync(count)
  }, [attendDate])

  const syncAttendance = useCallback(async () => {
    const unsynced = await mgmtDb.attendance.where('synced').equals(0).toArray()
    for (const a of unsynced) {
      try {
        const sb = getSupabaseAdmin()
        // upsert on tenant+staff+date
        await sb.from('staff_attendance').upsert({ staff_id: a.staff_id, staff_name: a.staff_name, date: a.date, check_in: a.check_in, check_out: a.check_out, status: a.status, note: a.note }, { onConflict: 'tenant_id,staff_id,date' })
        if (a.id !== undefined) await mgmtDb.attendance.update(a.id, { synced: 1 })
      } catch { /* empty */ }
    }
    await loadAttendance()
  }, [loadAttendance])

  useEffect(() => {
    if (typeof window === 'undefined') return
    loadStaff(); loadAttendance()
    if (navigator.onLine) syncAttendance()
    const onOnline = () => { setIsOnline(true); syncAttendance() }
    const onOffline = () => setIsOnline(false)
    window.addEventListener('online', onOnline); window.addEventListener('offline', onOffline)
    return () => { window.removeEventListener('online', onOnline); window.removeEventListener('offline', onOffline) }
  }, [loadStaff, loadAttendance, syncAttendance])

  useEffect(() => { if (tab === 'attendance') loadAttendance() }, [attendDate, tab, loadAttendance])

  /* ─── Save staff ─── */
  const saveStaff = async () => {
    if (!editing || !editing.name) return
    setSaving(true)
    try {
      if (isNew) await adminInsert('staff_members', editing)
      else await adminUpdate('staff_members', editing.id as string, editing)
    } catch { /* empty */ }
    setSaving(false); setEditing(null); loadStaff()
  }

  /* ─── Attendance ─── */
  const getRecord = (staffId: string) => attendance.find(a => a.staff_id === staffId)
  const clockIn = async (member: StaffMember) => {
    const existing = getRecord(member.id)
    const rec: IAttendanceRecord = {
      staff_id: member.id, staff_name: member.name, date: attendDate,
      check_in: nowISO(), status: 'present', synced: 0,
    }
    if (existing?.id !== undefined) { await mgmtDb.attendance.update(existing.id, { check_in: rec.check_in, status: 'present', synced: 0 }) }
    else await mgmtDb.attendance.add(rec)
    if (navigator.onLine) await syncAttendance()
    else await loadAttendance()
  }
  const clockOut = async (member: StaffMember) => {
    const existing = getRecord(member.id)
    if (!existing?.id) return
    await mgmtDb.attendance.update(existing.id, { check_out: nowISO(), synced: 0 })
    if (navigator.onLine) await syncAttendance()
    else await loadAttendance()
  }
  const markAbsent = async (member: StaffMember) => {
    const existing = getRecord(member.id)
    const rec: IAttendanceRecord = { staff_id: member.id, staff_name: member.name, date: attendDate, status: 'absent', synced: 0 }
    if (existing?.id !== undefined) await mgmtDb.attendance.update(existing.id, { status: 'absent', check_in: undefined, synced: 0 })
    else await mgmtDb.attendance.add(rec)
    if (navigator.onLine) await syncAttendance()
    else await loadAttendance()
  }

  const formatTime = (iso?: string) => iso ? new Date(iso).toLocaleTimeString('en-IN',{hour:'2-digit',minute:'2-digit'}) : '—'
  const calcHours = (checkIn?: string, checkOut?: string) => {
    if (!checkIn || !checkOut) return ''
    const h = (new Date(checkOut).getTime() - new Date(checkIn).getTime()) / 3600000
    return `${h.toFixed(1)}h`
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <h1 className="text-xl font-bold text-white flex items-center gap-2">
          <Users className="w-5 h-5 text-[var(--primary)]" /> Staff Management
        </h1>
        <div className="flex items-center gap-2">
          {isOnline ? <Wifi className="w-4 h-4 text-green-400" /> : <WifiOff className="w-4 h-4 text-red-400" />}
          {pendingSync > 0 && <button onClick={syncAttendance} className="flex items-center gap-1 text-xs text-amber-400 bg-amber-400/10 px-2.5 py-1.5 rounded-lg"><RefreshCw className="w-3 h-3" /> Sync {pendingSync}</button>}
          {tab === 'team' && <button onClick={() => { setEditing(blank()); setIsNew(true) }} className="flex items-center gap-2 px-4 py-2 bg-[var(--primary)] text-black rounded-xl text-sm font-semibold hover:bg-[#d4af5a]"><Plus className="w-4 h-4" /> Add Staff</button>}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 bg-white/5 rounded-xl p-1 w-fit">
        {([['team','Team Members'],['attendance','Attendance']] as [typeof tab, string][]).map(([t, l]) => (
          <button key={t} onClick={() => setTab(t)} className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${tab === t ? 'bg-[var(--primary)] text-black' : 'text-white/50 hover:text-white'}`}>{l}</button>
        ))}
      </div>

      {/* ─── TEAM TAB ─── */}
      {tab === 'team' && (
        <div className="space-y-2">
          {loading ? <p className="text-white/30 text-center py-10">Loading…</p> :
            staff.length === 0 ? <p className="text-white/30 text-center py-10">No staff added yet. Click &quot;Add Staff&quot; to begin.</p> :
            staff.map(s => (
              <div key={s.id} className="flex items-center gap-3 p-4 rounded-xl border border-white/5 bg-white/[0.02]">
                <div className="w-10 h-10 rounded-full bg-[var(--primary)]/15 border border-[var(--primary)]/20 flex items-center justify-center text-[var(--primary)] font-bold text-sm shrink-0">
                  {s.name.charAt(0).toUpperCase()}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="text-white/90 font-medium text-sm">{s.name}</p>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-medium ${ROLE_COLORS[s.role] || ROLE_COLORS.other}`}>{s.role}</span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] bg-white/5 text-white/40">{s.shift}</span>
                  </div>
                  <p className="text-white/30 text-xs mt-0.5">{s.phone || 'No phone'}{s.monthly_salary ? ` · ₹${s.monthly_salary?.toLocaleString()}/mo` : ''}</p>
                </div>
                <button onClick={() => { setEditing({ ...s }); setIsNew(false) }} className="p-2 bg-white/5 hover:bg-white/10 text-white/40 hover:text-white rounded-lg">
                  <Pencil className="w-3.5 h-3.5" />
                </button>
              </div>
            ))
          }
        </div>
      )}

      {/* ─── ATTENDANCE TAB ─── */}
      {tab === 'attendance' && (
        <div className="space-y-4">
          <div className="flex items-center gap-3 flex-wrap">
            <div className="flex items-center gap-2 bg-white/5 border border-white/10 rounded-xl px-3 py-2">
              <Calendar className="w-4 h-4 text-white/40" />
              <input type="date" value={attendDate} onChange={e => setAttendDate(e.target.value)}
                className="bg-transparent text-white text-sm outline-none" />
            </div>
            <div className="flex gap-3 text-xs">
              <span className="text-green-400">{attendance.filter(a => a.status === 'present').length} Present</span>
              <span className="text-red-400">{attendance.filter(a => a.status === 'absent').length} Absent</span>
              <span className="text-white/30">{staff.length - attendance.length} Unmarked</span>
            </div>
          </div>
          <div className="space-y-2">
            {staff.map(s => {
              const rec = getRecord(s.id)
              const statusColor = rec?.status === 'present' ? 'text-green-400' : rec?.status === 'absent' ? 'text-red-400' : 'text-white/30'
              return (
                <div key={s.id} className="flex items-center gap-3 p-4 rounded-xl border border-white/5 bg-white/[0.02]">
                  <div className="w-9 h-9 rounded-full bg-[var(--primary)]/15 border border-[var(--primary)]/20 flex items-center justify-center text-[var(--primary)] font-bold text-xs shrink-0">
                    {s.name.charAt(0).toUpperCase()}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-white/90 text-sm font-medium">{s.name}</p>
                    <div className="flex items-center gap-2 mt-0.5">
                      <span className={`text-xs ${statusColor}`}>{rec?.status || 'Unmarked'}</span>
                      {rec?.check_in && <span className="text-white/30 text-[10px] flex items-center gap-0.5"><Clock className="w-2.5 h-2.5" />{formatTime(rec.check_in)}{rec.check_out ? ` → ${formatTime(rec.check_out)}` : ' (active)'}</span>}
                      {rec?.check_in && rec?.check_out && <span className="text-[var(--primary)] text-[10px]">{calcHours(rec.check_in, rec.check_out)}</span>}
                    </div>
                  </div>
                  <div className="flex gap-1.5 flex-wrap justify-end">
                    {!rec?.check_in && <button onClick={() => clockIn(s)} className="flex items-center gap-1 px-2.5 py-1.5 bg-green-500/10 border border-green-500/20 text-green-400 rounded-lg text-xs hover:bg-green-500/20"><LogIn className="w-3 h-3" /> In</button>}
                    {rec?.check_in && !rec?.check_out && <button onClick={() => clockOut(s)} className="flex items-center gap-1 px-2.5 py-1.5 bg-orange-500/10 border border-orange-500/20 text-orange-400 rounded-lg text-xs hover:bg-orange-500/20"><LogOut className="w-3 h-3" /> Out</button>}
                    {rec?.status !== 'absent' && <button onClick={() => markAbsent(s)} className="px-2.5 py-1.5 bg-red-500/10 border border-red-500/20 text-red-400 rounded-lg text-xs hover:bg-red-500/20">Absent</button>}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* Add/Edit Staff Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <div className="bg-[var(--bg-card)] border border-white/10 rounded-2xl p-5 w-full max-w-sm space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-white font-semibold">{isNew ? 'Add Staff Member' : 'Edit Staff Member'}</h2>
              <button onClick={() => setEditing(null)} className="text-white/30 hover:text-white"><X className="w-4 h-4" /></button>
            </div>
            <input value={editing.name ?? ''} onChange={e => setEditing(p => ({...p, name: e.target.value}))} placeholder="Full Name *"
              className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-white text-sm outline-none" />
            <input value={editing.phone ?? ''} onChange={e => setEditing(p => ({...p, phone: e.target.value}))} placeholder="Phone"
              className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-white text-sm outline-none" />
            <div className="grid grid-cols-2 gap-2">
              <select value={editing.role ?? 'waiter'} onChange={e => setEditing(p => ({...p, role: e.target.value}))} className="bg-[var(--bg-card)] border border-white/10 rounded-xl px-3 py-2 text-white text-sm outline-none">
                {ROLES.map(r => <option key={r} value={r}>{r.charAt(0).toUpperCase()+r.slice(1)}</option>)}
              </select>
              <select value={editing.shift ?? 'morning'} onChange={e => setEditing(p => ({...p, shift: e.target.value}))} className="bg-[var(--bg-card)] border border-white/10 rounded-xl px-3 py-2 text-white text-sm outline-none">
                {SHIFTS.map(s => <option key={s} value={s}>{s.charAt(0).toUpperCase()+s.slice(1)}</option>)}
              </select>
            </div>
            <input type="number" value={editing.monthly_salary ?? ''} onChange={e => setEditing(p => ({...p, monthly_salary: Number(e.target.value)}))} placeholder="Monthly Salary (₹)"
              className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-white text-sm outline-none" />
            <div className="flex gap-2 pt-1">
              <button onClick={() => setEditing(null)} className="flex-1 py-2 rounded-xl bg-white/5 text-white/50 text-sm hover:bg-white/10">Cancel</button>
              <button onClick={saveStaff} disabled={saving} className="flex-1 py-2 rounded-xl bg-[var(--primary)] text-black font-bold text-sm disabled:opacity-50 flex items-center justify-center gap-1.5">
                {saving ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />} Save
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
