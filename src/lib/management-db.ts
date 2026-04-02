/**
 * MANAGEMENT OFFLINE DB
 * Dexie (IndexedDB) for KOT, Staff Attendance, Expenses, Inventory.
 * Same offline-first pattern as POS — saves locally, syncs to Supabase when online.
 */
import Dexie, { type Table } from 'dexie'

/* ─── KOT ─── */
export interface IKotItem {
  item_id: string
  item_name: string
  quantity: number
  category: string
  notes?: string
}

export interface IKotTicket {
  id?: number
  kot_number: string
  table_name: string
  order_type: 'dine-in' | 'takeaway' | 'delivery'
  items: IKotItem[]
  status: 'pending' | 'preparing' | 'ready' | 'served' | 'cancelled'
  notes?: string
  created_at: string
  synced: 0 | 1
}

/* ─── Attendance ─── */
export interface IAttendanceRecord {
  id?: number
  staff_id: string
  staff_name: string
  date: string          // YYYY-MM-DD
  check_in?: string     // ISO timestamp
  check_out?: string    // ISO timestamp
  status: 'present' | 'absent' | 'half_day' | 'late'
  note?: string
  synced: 0 | 1
}

/* ─── Expenses ─── */
export interface IExpense {
  id?: number
  expense_date: string  // YYYY-MM-DD
  category: string      // food, utilities, maintenance, salary, other
  description: string
  amount: number
  payment_mode: string
  recorded_by?: string
  created_at: string
  synced: 0 | 1
}

/* ─── Inventory Transaction ─── */
export interface IInventoryTx {
  id?: number
  item_id: string
  item_name: string
  type: 'in' | 'out' | 'adjustment'
  quantity: number
  note?: string
  created_at: string
  synced: 0 | 1
}

/* ─── Cached data (refreshed from Supabase when online) ─── */
export interface ICachedStaff {
  id: string
  name: string
  role: string
  phone?: string
  shift: string
  is_active: boolean
  monthly_salary?: number
}

export interface ICachedInventoryItem {
  id: string
  name: string
  category: string
  unit: string
  current_stock: number
  min_stock: number
  cost_per_unit: number
  is_active: boolean
}

/* ─── Dexie class ─── */
class ManagementDB extends Dexie {
  kotTickets!:      Table<IKotTicket>
  attendance!:      Table<IAttendanceRecord>
  expenses!:        Table<IExpense>
  inventoryTx!:     Table<IInventoryTx>
  staffCache!:      Table<ICachedStaff>
  inventoryCache!:  Table<ICachedInventoryItem>

  constructor() {
    const tenantId = process.env.NEXT_PUBLIC_TENANT_ID || 'default'
    super(`MGMT_${tenantId}`)
    this.version(1).stores({
      kotTickets:     '++id, status, synced, created_at',
      attendance:     '++id, staff_id, date, synced',
      expenses:       '++id, expense_date, category, synced',
      inventoryTx:    '++id, item_id, type, synced',
      staffCache:     'id',
      inventoryCache: 'id',
    })
    // v2: added created_at index to inventoryTx (required for orderBy)
    this.version(2).stores({
      kotTickets:     '++id, status, synced, created_at',
      attendance:     '++id, staff_id, date, synced',
      expenses:       '++id, expense_date, category, synced',
      inventoryTx:    '++id, item_id, type, synced, created_at',
      staffCache:     'id',
      inventoryCache: 'id',
    })
  }
}

export const mgmtDb = new ManagementDB()

/* ─── Helpers ─── */
export const genKotNo = () => `KOT-${Date.now().toString(36).toUpperCase()}`
export const genExpNo = () => `EXP-${Date.now().toString(36).toUpperCase()}`
export const today   = () => new Date().toISOString().slice(0, 10)
export const nowISO  = () => new Date().toISOString()
