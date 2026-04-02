-- ─────────────────────────────────────────────────────────────────────────────
-- NEW MANAGEMENT TABLES: Staff, KOT, Expenses, Inventory
-- RUN THIS in Supabase Dashboard → SQL Editor
-- ─────────────────────────────────────────────────────────────────────────────

-- ─── 1. Staff Members ───────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS staff_members (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id       TEXT NOT NULL DEFAULT 'sharda',
  name            TEXT NOT NULL,
  role            TEXT NOT NULL DEFAULT 'waiter'
                  CHECK (role IN ('manager','chef','waiter','housekeeping','security','accountant','other')),
  phone           TEXT,
  shift           TEXT NOT NULL DEFAULT 'morning'
                  CHECK (shift IN ('morning','evening','night','full')),
  monthly_salary  NUMERIC(10,2) DEFAULT 0,
  is_active       BOOLEAN NOT NULL DEFAULT TRUE,
  joined_at       DATE DEFAULT CURRENT_DATE,
  notes           TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ─── 2. Staff Attendance ────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS staff_attendance (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id   TEXT NOT NULL DEFAULT 'sharda',
  staff_id    UUID NOT NULL REFERENCES staff_members(id) ON DELETE CASCADE,
  staff_name  TEXT NOT NULL,
  date        DATE NOT NULL,
  check_in    TIMESTAMPTZ,
  check_out   TIMESTAMPTZ,
  status      TEXT NOT NULL DEFAULT 'present'
              CHECK (status IN ('present','absent','half_day','late')),
  note        TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT staff_attendance_tenant_staff_date UNIQUE (tenant_id, staff_id, date)
);

-- ─── 3. KOT Tickets ─────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS kot_tickets (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id   TEXT NOT NULL DEFAULT 'sharda',
  kot_number  TEXT NOT NULL,
  table_name  TEXT NOT NULL DEFAULT 'Takeaway',
  order_type  TEXT NOT NULL DEFAULT 'dine-in'
              CHECK (order_type IN ('dine-in','takeaway','delivery')),
  items       JSONB NOT NULL DEFAULT '[]'::jsonb,
  status      TEXT NOT NULL DEFAULT 'pending'
              CHECK (status IN ('pending','preparing','ready','served','cancelled')),
  notes       TEXT,
  synced_at   TIMESTAMPTZ,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT kot_tickets_tenant_number_key UNIQUE (tenant_id, kot_number)
);

-- ─── 4. Expenses ────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS expenses (
  id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id     TEXT NOT NULL DEFAULT 'sharda',
  expense_date  DATE NOT NULL DEFAULT CURRENT_DATE,
  category      TEXT NOT NULL DEFAULT 'other'
                CHECK (category IN ('food','utilities','maintenance','salary','marketing','transport','equipment','other')),
  description   TEXT NOT NULL,
  amount        NUMERIC(10,2) NOT NULL DEFAULT 0,
  payment_mode  TEXT NOT NULL DEFAULT 'Cash'
                CHECK (payment_mode IN ('Cash','UPI','Card','Cheque','Bank Transfer')),
  recorded_by   TEXT,
  notes         TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ─── 5. Inventory Items ─────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS inventory_items (
  id             UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id      TEXT NOT NULL DEFAULT 'sharda',
  name           TEXT NOT NULL,
  category       TEXT NOT NULL DEFAULT 'raw'
                 CHECK (category IN ('raw','dry_goods','beverages','dairy','cleaning','equipment','other')),
  unit           TEXT NOT NULL DEFAULT 'kg'
                 CHECK (unit IN ('kg','g','litre','ml','piece','dozen','box','bag','bottle','other')),
  current_stock  NUMERIC(12,3) NOT NULL DEFAULT 0,
  min_stock      NUMERIC(12,3) NOT NULL DEFAULT 1,
  cost_per_unit  NUMERIC(10,2) NOT NULL DEFAULT 0,
  is_active      BOOLEAN NOT NULL DEFAULT TRUE,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ─── 6. Inventory Transactions ──────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS inventory_transactions (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id   TEXT NOT NULL DEFAULT 'sharda',
  item_id     UUID NOT NULL REFERENCES inventory_items(id) ON DELETE CASCADE,
  item_name   TEXT NOT NULL,
  type        TEXT NOT NULL CHECK (type IN ('in','out','adjustment')),
  quantity    NUMERIC(12,3) NOT NULL,
  note        TEXT,
  created_by  TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ─── Indexes ────────────────────────────────────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_staff_tenant      ON staff_members(tenant_id);
CREATE INDEX IF NOT EXISTS idx_attend_tenant     ON staff_attendance(tenant_id, date);
CREATE INDEX IF NOT EXISTS idx_kot_tenant        ON kot_tickets(tenant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_kot_status        ON kot_tickets(tenant_id, status);
CREATE INDEX IF NOT EXISTS idx_expenses_tenant   ON expenses(tenant_id, expense_date DESC);
CREATE INDEX IF NOT EXISTS idx_inventory_tenant  ON inventory_items(tenant_id);
CREATE INDEX IF NOT EXISTS idx_inv_tx_tenant     ON inventory_transactions(tenant_id, created_at DESC);

-- ─── Row Level Security ─────────────────────────────────────────────────────
ALTER TABLE staff_members           ENABLE ROW LEVEL SECURITY;
ALTER TABLE staff_attendance        ENABLE ROW LEVEL SECURITY;
ALTER TABLE kot_tickets             ENABLE ROW LEVEL SECURITY;
ALTER TABLE expenses                ENABLE ROW LEVEL SECURITY;
ALTER TABLE inventory_items         ENABLE ROW LEVEL SECURITY;
ALTER TABLE inventory_transactions  ENABLE ROW LEVEL SECURITY;

-- Authenticated users (admin staff) have full access
DROP POLICY IF EXISTS "auth_all_staff_members"    ON staff_members;
DROP POLICY IF EXISTS "auth_all_attendance"        ON staff_attendance;
DROP POLICY IF EXISTS "auth_all_kot"               ON kot_tickets;
DROP POLICY IF EXISTS "auth_all_expenses"          ON expenses;
DROP POLICY IF EXISTS "auth_all_inventory"         ON inventory_items;
DROP POLICY IF EXISTS "auth_all_inventory_tx"      ON inventory_transactions;

CREATE POLICY "auth_all_staff_members"   ON staff_members          FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "auth_all_attendance"      ON staff_attendance        FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "auth_all_kot"             ON kot_tickets             FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "auth_all_expenses"        ON expenses                FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "auth_all_inventory"       ON inventory_items         FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "auth_all_inventory_tx"    ON inventory_transactions  FOR ALL TO authenticated USING (true) WITH CHECK (true);
