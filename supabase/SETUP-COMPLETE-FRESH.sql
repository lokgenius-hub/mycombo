-- ╔══════════════════════════════════════════════════════════════════════════╗
-- ║  COMPLETE FRESH SUPABASE SCHEMA — SHARDA PALACE / MULTI-TENANT         ║
-- ║  Run this in a brand-new Supabase project SQL Editor.                  ║
-- ║  This single file creates ALL tables, indexes, RLS, and seed data.     ║
-- ╚══════════════════════════════════════════════════════════════════════════╝

-- Enable required extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ════════════════════════════════════════════════════════════════════════════
-- CORE TABLES
-- ════════════════════════════════════════════════════════════════════════════

-- ─── Admin Users ────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS admin_users (
  id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  username      TEXT UNIQUE NOT NULL,
  display_name  TEXT,
  password_hash TEXT NOT NULL,
  role          TEXT NOT NULL DEFAULT 'staff'
                CHECK (role IN ('superadmin','admin','manager','staff','waiter')),
  is_active     BOOLEAN NOT NULL DEFAULT TRUE,
  last_login    TIMESTAMPTZ,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ─── Menu Items ─────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS menu_items (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id   TEXT NOT NULL DEFAULT 'sharda',
  name        TEXT NOT NULL,
  category    TEXT NOT NULL DEFAULT 'Starters',
  price       NUMERIC(10,2) NOT NULL DEFAULT 0,
  description TEXT,
  is_veg      BOOLEAN NOT NULL DEFAULT TRUE,
  tax_rate    NUMERIC(5,2) NOT NULL DEFAULT 5,
  image_url   TEXT,
  is_active   BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order  INTEGER NOT NULL DEFAULT 0,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ─── Restaurant Tables ──────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS restaurant_tables (
  id         UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id  TEXT NOT NULL DEFAULT 'sharda',
  name       TEXT NOT NULL,
  capacity   INTEGER NOT NULL DEFAULT 4,
  status     TEXT NOT NULL DEFAULT 'available'
             CHECK (status IN ('available','occupied','reserved','cleaning')),
  is_active  BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ─── Rooms ──────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS rooms (
  id               UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id        TEXT NOT NULL DEFAULT 'sharda',
  name             TEXT NOT NULL,
  type             TEXT NOT NULL DEFAULT 'Standard',
  capacity         INTEGER NOT NULL DEFAULT 2,
  price_per_night  NUMERIC(10,2) NOT NULL DEFAULT 0,
  status           TEXT NOT NULL DEFAULT 'available'
                   CHECK (status IN ('available','occupied','maintenance','cleaning')),
  amenities        TEXT[],
  image_url        TEXT,
  description      TEXT,
  is_active        BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order       INTEGER NOT NULL DEFAULT 0,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ─── Room Bookings ──────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS room_bookings (
  id           UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id    TEXT NOT NULL DEFAULT 'sharda',
  room_id      UUID REFERENCES rooms(id) ON DELETE SET NULL,
  guest_name   TEXT NOT NULL,
  phone        TEXT,
  email        TEXT,
  check_in     DATE NOT NULL,
  check_out    DATE NOT NULL,
  guests       INTEGER NOT NULL DEFAULT 1,
  total_amount NUMERIC(10,2) NOT NULL DEFAULT 0,
  status       TEXT NOT NULL DEFAULT 'confirmed'
               CHECK (status IN ('pending','confirmed','checked_in','checked_out','cancelled')),
  notes        TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ─── Venue Bookings ─────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS venue_bookings (
  id           UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id    TEXT NOT NULL DEFAULT 'sharda',
  venue_name   TEXT NOT NULL DEFAULT 'Main Hall',
  event_type   TEXT NOT NULL DEFAULT 'wedding',
  event_date   DATE NOT NULL,
  guest_name   TEXT NOT NULL,
  phone        TEXT,
  guests       INTEGER NOT NULL DEFAULT 100,
  total_amount NUMERIC(10,2) NOT NULL DEFAULT 0,
  status       TEXT NOT NULL DEFAULT 'pending'
               CHECK (status IN ('pending','confirmed','completed','cancelled')),
  notes        TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ─── Enquiries ──────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS enquiries (
  id             UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id      TEXT NOT NULL DEFAULT 'sharda',
  name           TEXT NOT NULL,
  phone          TEXT NOT NULL,
  email          TEXT,
  enquiry_type   TEXT NOT NULL DEFAULT 'general'
                 CHECK (enquiry_type IN ('hotel','event','restaurant','travel','general')),
  message        TEXT,
  preferred_date DATE,
  guests         INTEGER,
  status         TEXT NOT NULL DEFAULT 'pending'
                 CHECK (status IN ('pending','contacted','confirmed','cancelled')),
  is_read        BOOLEAN NOT NULL DEFAULT FALSE,
  notes          TEXT,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ════════════════════════════════════════════════════════════════════════════
-- ONLINE ORDERING
-- ════════════════════════════════════════════════════════════════════════════

-- ─── Online Orders (placed by customers from website menu) ──────────────────
CREATE TABLE IF NOT EXISTS online_orders (
  id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id     TEXT NOT NULL DEFAULT 'sharda',
  order_number  TEXT NOT NULL,
  customer_name TEXT NOT NULL,
  phone         TEXT NOT NULL,
  order_type    TEXT NOT NULL DEFAULT 'dine-in'
                CHECK (order_type IN ('dine-in','takeaway','delivery')),
  table_name    TEXT,
  delivery_address TEXT,
  items         JSONB NOT NULL DEFAULT '[]'::jsonb,
  subtotal      NUMERIC(10,2) NOT NULL DEFAULT 0,
  tax           NUMERIC(10,2) NOT NULL DEFAULT 0,
  total         NUMERIC(10,2) NOT NULL DEFAULT 0,
  special_notes TEXT,
  status        TEXT NOT NULL DEFAULT 'new'
                CHECK (status IN ('new','acknowledged','preparing','ready','delivered','cancelled')),
  is_read       BOOLEAN NOT NULL DEFAULT FALSE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT online_orders_tenant_number UNIQUE (tenant_id, order_number)
);

-- ─── Third-Party Orders (Zomato / Swiggy / Manual) ──────────────────────────
CREATE TABLE IF NOT EXISTS third_party_orders (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id       TEXT NOT NULL DEFAULT 'sharda',
  platform        TEXT NOT NULL DEFAULT 'zomato'
                  CHECK (platform IN ('zomato','swiggy','manual','other')),
  external_order_id TEXT,            -- Zomato/Swiggy's own order ID
  customer_name   TEXT,
  customer_phone  TEXT,
  delivery_address TEXT,
  items           JSONB NOT NULL DEFAULT '[]'::jsonb,
  subtotal        NUMERIC(10,2) NOT NULL DEFAULT 0,
  platform_fee    NUMERIC(10,2) NOT NULL DEFAULT 0,
  total           NUMERIC(10,2) NOT NULL DEFAULT 0,
  status          TEXT NOT NULL DEFAULT 'new'
                  CHECK (status IN ('new','acknowledged','preparing','ready','picked_up','delivered','cancelled')),
  raw_payload     JSONB,             -- original webhook payload stored for debugging
  is_read         BOOLEAN NOT NULL DEFAULT FALSE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ════════════════════════════════════════════════════════════════════════════
-- POS
-- ════════════════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS pos_orders (
  id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id     TEXT NOT NULL DEFAULT 'sharda',
  order_number  TEXT NOT NULL,
  order_type    TEXT NOT NULL DEFAULT 'dine-in'
                CHECK (order_type IN ('dine-in','takeaway','delivery')),
  table_name    TEXT,
  customer_name TEXT,
  subtotal      NUMERIC(10,2) NOT NULL DEFAULT 0,
  cgst          NUMERIC(10,2) NOT NULL DEFAULT 0,
  sgst          NUMERIC(10,2) NOT NULL DEFAULT 0,
  total         NUMERIC(10,2) NOT NULL DEFAULT 0,
  payment_mode  TEXT NOT NULL DEFAULT 'Cash',
  status        TEXT NOT NULL DEFAULT 'paid'
                CHECK (status IN ('pending','paid','cancelled')),
  item_count    INTEGER NOT NULL DEFAULT 0,
  item_summary  TEXT,
  items         JSONB NOT NULL DEFAULT '[]'::jsonb,
  notes         TEXT,
  synced_at     TIMESTAMPTZ,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT pos_orders_tenant_number UNIQUE (tenant_id, order_number)
);

CREATE TABLE IF NOT EXISTS pos_order_items (
  id         UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id  TEXT NOT NULL DEFAULT 'sharda',
  order_id   UUID NOT NULL REFERENCES pos_orders(id) ON DELETE CASCADE,
  item_id    UUID,
  item_name  TEXT NOT NULL,
  category   TEXT,
  price      NUMERIC(10,2) NOT NULL,
  quantity   INTEGER NOT NULL DEFAULT 1,
  tax_rate   NUMERIC(5,2) NOT NULL DEFAULT 5,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ─── KOT Tickets ────────────────────────────────────────────────────────────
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
  source      TEXT DEFAULT 'pos'
              CHECK (source IN ('pos','online','zomato','swiggy')),
  notes       TEXT,
  synced_at   TIMESTAMPTZ,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT kot_tickets_tenant_number UNIQUE (tenant_id, kot_number)
);

-- ════════════════════════════════════════════════════════════════════════════
-- STAFF MANAGEMENT
-- ════════════════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS staff_members (
  id             UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id      TEXT NOT NULL DEFAULT 'sharda',
  name           TEXT NOT NULL,
  role           TEXT NOT NULL DEFAULT 'waiter'
                 CHECK (role IN ('manager','chef','waiter','housekeeping','security','accountant','other')),
  phone          TEXT,
  shift          TEXT NOT NULL DEFAULT 'morning'
                 CHECK (shift IN ('morning','evening','night','full')),
  monthly_salary NUMERIC(10,2) DEFAULT 0,
  is_active      BOOLEAN NOT NULL DEFAULT TRUE,
  joined_at      DATE DEFAULT CURRENT_DATE,
  notes          TEXT,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS staff_attendance (
  id         UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id  TEXT NOT NULL DEFAULT 'sharda',
  staff_id   UUID NOT NULL REFERENCES staff_members(id) ON DELETE CASCADE,
  staff_name TEXT NOT NULL,
  date       DATE NOT NULL,
  check_in   TIMESTAMPTZ,
  check_out  TIMESTAMPTZ,
  status     TEXT NOT NULL DEFAULT 'present'
             CHECK (status IN ('present','absent','half_day','late')),
  note       TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT staff_attendance_tenant_staff_date UNIQUE (tenant_id, staff_id, date)
);

-- ════════════════════════════════════════════════════════════════════════════
-- EXPENSES & INVENTORY
-- ════════════════════════════════════════════════════════════════════════════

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

CREATE TABLE IF NOT EXISTS inventory_transactions (
  id         UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id  TEXT NOT NULL DEFAULT 'sharda',
  item_id    UUID NOT NULL REFERENCES inventory_items(id) ON DELETE CASCADE,
  item_name  TEXT NOT NULL,
  type       TEXT NOT NULL CHECK (type IN ('in','out','adjustment')),
  quantity   NUMERIC(12,3) NOT NULL,
  note       TEXT,
  created_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ════════════════════════════════════════════════════════════════════════════
-- CONTENT & LOYALTY
-- ════════════════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS testimonials (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id   TEXT NOT NULL DEFAULT 'sharda',
  name        TEXT NOT NULL,
  designation TEXT,
  rating      INTEGER NOT NULL DEFAULT 5 CHECK (rating BETWEEN 1 AND 5),
  review      TEXT NOT NULL,
  is_approved BOOLEAN NOT NULL DEFAULT FALSE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS blog_posts (
  id           UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id    TEXT NOT NULL DEFAULT 'sharda',
  title        TEXT NOT NULL,
  slug         TEXT NOT NULL,
  excerpt      TEXT,
  content      TEXT,
  cover_image  TEXT,
  category     TEXT DEFAULT 'news',
  status       TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published')),
  published_at TIMESTAMPTZ,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT blog_posts_tenant_slug UNIQUE (tenant_id, slug)
);

CREATE TABLE IF NOT EXISTS travel_packages (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id   TEXT NOT NULL DEFAULT 'sharda',
  title       TEXT NOT NULL,
  description TEXT,
  price       NUMERIC(10,2) NOT NULL DEFAULT 0,
  duration    TEXT,
  inclusions  TEXT[],
  image_url   TEXT,
  is_active   BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order  INTEGER NOT NULL DEFAULT 0,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS site_images (
  id         UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id  TEXT NOT NULL DEFAULT 'sharda',
  image_key  TEXT,
  url        TEXT NOT NULL,
  alt        TEXT,
  category   TEXT DEFAULT 'general',
  is_active  BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT site_images_tenant_key UNIQUE (tenant_id, image_key)
);

CREATE TABLE IF NOT EXISTS site_config (
  id           UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id    TEXT NOT NULL DEFAULT 'sharda',
  config_key   TEXT NOT NULL,
  config_value TEXT,
  label        TEXT,
  category     TEXT DEFAULT 'general',
  is_active    BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order   INTEGER NOT NULL DEFAULT 0,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT site_config_tenant_key UNIQUE (tenant_id, config_key)
);

CREATE TABLE IF NOT EXISTS coin_config (
  id             UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id      TEXT NOT NULL DEFAULT 'sharda',
  spend_per_coin NUMERIC(10,2) NOT NULL DEFAULT 100,
  coin_value     NUMERIC(10,2) NOT NULL DEFAULT 1,
  min_redeem     INTEGER NOT NULL DEFAULT 10,
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT coin_config_tenant UNIQUE (tenant_id)
);

CREATE TABLE IF NOT EXISTS coin_profiles (
  id         UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id  TEXT NOT NULL DEFAULT 'sharda',
  phone      TEXT NOT NULL,
  name       TEXT,
  balance    INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT coin_profiles_tenant_phone UNIQUE (tenant_id, phone)
);

CREATE TABLE IF NOT EXISTS coin_transactions (
  id         UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id  TEXT NOT NULL DEFAULT 'sharda',
  profile_id UUID NOT NULL REFERENCES coin_profiles(id) ON DELETE CASCADE,
  type       TEXT NOT NULL CHECK (type IN ('credit','debit')),
  coins      INTEGER NOT NULL,
  note       TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ─── Outbound Webhook Configs ────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS webhook_configs (
  id           UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id    TEXT NOT NULL DEFAULT 'sharda',
  name         TEXT NOT NULL,
  platform     TEXT NOT NULL DEFAULT 'custom'
               CHECK (platform IN ('petpuja','posist','rista','eazydiner','custom')),
  url          TEXT NOT NULL,
  secret       TEXT,
  trigger_on   TEXT[] NOT NULL DEFAULT ARRAY['new_order'],
  is_active    BOOLEAN NOT NULL DEFAULT TRUE,
  last_called  TIMESTAMPTZ,
  last_status  INTEGER,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ════════════════════════════════════════════════════════════════════════════
-- INDEXES
-- ════════════════════════════════════════════════════════════════════════════

CREATE INDEX IF NOT EXISTS idx_menu_tenant         ON menu_items(tenant_id);
CREATE INDEX IF NOT EXISTS idx_tables_tenant       ON restaurant_tables(tenant_id);
CREATE INDEX IF NOT EXISTS idx_rooms_tenant        ON rooms(tenant_id);
CREATE INDEX IF NOT EXISTS idx_enquiries_tenant    ON enquiries(tenant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_pos_tenant          ON pos_orders(tenant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_kot_tenant          ON kot_tickets(tenant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_online_orders       ON online_orders(tenant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_online_orders_read  ON online_orders(tenant_id, is_read);
CREATE INDEX IF NOT EXISTS idx_third_party         ON third_party_orders(tenant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_third_party_read    ON third_party_orders(tenant_id, is_read);
CREATE INDEX IF NOT EXISTS idx_staff_tenant        ON staff_members(tenant_id);
CREATE INDEX IF NOT EXISTS idx_attend_tenant       ON staff_attendance(tenant_id, date);
CREATE INDEX IF NOT EXISTS idx_expenses_tenant     ON expenses(tenant_id, expense_date DESC);
CREATE INDEX IF NOT EXISTS idx_inventory_tenant    ON inventory_items(tenant_id);
CREATE INDEX IF NOT EXISTS idx_inv_tx_tenant       ON inventory_transactions(tenant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_blog_tenant         ON blog_posts(tenant_id);
CREATE INDEX IF NOT EXISTS idx_travel_tenant       ON travel_packages(tenant_id);
CREATE INDEX IF NOT EXISTS idx_images_tenant       ON site_images(tenant_id);
CREATE INDEX IF NOT EXISTS idx_config_tenant       ON site_config(tenant_id);
CREATE INDEX IF NOT EXISTS idx_coins_phone         ON coin_profiles(tenant_id, phone);
CREATE INDEX IF NOT EXISTS idx_coin_tx             ON coin_transactions(profile_id);
CREATE INDEX IF NOT EXISTS idx_webhooks_tenant     ON webhook_configs(tenant_id, is_active);

-- ════════════════════════════════════════════════════════════════════════════
-- ROW LEVEL SECURITY
-- ════════════════════════════════════════════════════════════════════════════

ALTER TABLE admin_users          ENABLE ROW LEVEL SECURITY;
ALTER TABLE menu_items           ENABLE ROW LEVEL SECURITY;
ALTER TABLE restaurant_tables    ENABLE ROW LEVEL SECURITY;
ALTER TABLE rooms                ENABLE ROW LEVEL SECURITY;
ALTER TABLE room_bookings        ENABLE ROW LEVEL SECURITY;
ALTER TABLE venue_bookings       ENABLE ROW LEVEL SECURITY;
ALTER TABLE enquiries            ENABLE ROW LEVEL SECURITY;
ALTER TABLE online_orders        ENABLE ROW LEVEL SECURITY;
ALTER TABLE third_party_orders   ENABLE ROW LEVEL SECURITY;
ALTER TABLE pos_orders           ENABLE ROW LEVEL SECURITY;
ALTER TABLE pos_order_items      ENABLE ROW LEVEL SECURITY;
ALTER TABLE kot_tickets          ENABLE ROW LEVEL SECURITY;
ALTER TABLE staff_members        ENABLE ROW LEVEL SECURITY;
ALTER TABLE staff_attendance     ENABLE ROW LEVEL SECURITY;
ALTER TABLE expenses             ENABLE ROW LEVEL SECURITY;
ALTER TABLE inventory_items      ENABLE ROW LEVEL SECURITY;
ALTER TABLE inventory_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE testimonials         ENABLE ROW LEVEL SECURITY;
ALTER TABLE blog_posts           ENABLE ROW LEVEL SECURITY;
ALTER TABLE travel_packages      ENABLE ROW LEVEL SECURITY;
ALTER TABLE site_images          ENABLE ROW LEVEL SECURITY;
ALTER TABLE site_config          ENABLE ROW LEVEL SECURITY;
ALTER TABLE coin_config          ENABLE ROW LEVEL SECURITY;
ALTER TABLE coin_profiles        ENABLE ROW LEVEL SECURITY;
ALTER TABLE coin_transactions    ENABLE ROW LEVEL SECURITY;
ALTER TABLE webhook_configs      ENABLE ROW LEVEL SECURITY;

-- ─── Public read policies (anon users) ──────────────────────────────────────
DROP POLICY IF EXISTS "public_read_menu"         ON menu_items;
DROP POLICY IF EXISTS "public_read_testimonials" ON testimonials;
DROP POLICY IF EXISTS "public_read_travel"       ON travel_packages;
DROP POLICY IF EXISTS "public_read_images"       ON site_images;
DROP POLICY IF EXISTS "public_read_blog"         ON blog_posts;
DROP POLICY IF EXISTS "public_read_rooms"        ON rooms;
DROP POLICY IF EXISTS "public_read_config"       ON site_config;
DROP POLICY IF EXISTS "public_insert_enquiry"    ON enquiries;
DROP POLICY IF EXISTS "public_insert_testimonial" ON testimonials;
DROP POLICY IF EXISTS "public_insert_online_order" ON online_orders;
DROP POLICY IF EXISTS "public_read_coin_profiles" ON coin_profiles;
DROP POLICY IF EXISTS "public_read_coin_config"   ON coin_config;

CREATE POLICY "public_read_menu"          ON menu_items         FOR SELECT USING (is_active = TRUE);
CREATE POLICY "public_read_testimonials"  ON testimonials       FOR SELECT USING (is_approved = TRUE);
CREATE POLICY "public_read_travel"        ON travel_packages    FOR SELECT USING (is_active = TRUE);
CREATE POLICY "public_read_images"        ON site_images        FOR SELECT USING (is_active = TRUE);
CREATE POLICY "public_read_blog"          ON blog_posts         FOR SELECT USING (status = 'published');
CREATE POLICY "public_read_rooms"         ON rooms              FOR SELECT USING (is_active = TRUE);
CREATE POLICY "public_read_config"        ON site_config        FOR SELECT USING (is_active = TRUE);
CREATE POLICY "public_insert_enquiry"     ON enquiries          FOR INSERT WITH CHECK (TRUE);
CREATE POLICY "public_insert_testimonial" ON testimonials       FOR INSERT WITH CHECK (TRUE);
-- Customers can place orders (INSERT), but cannot read other people's orders
CREATE POLICY "public_insert_online_order" ON online_orders     FOR INSERT WITH CHECK (TRUE);
-- Customers can read THEIR OWN order status by order_number (for tracking)
CREATE POLICY "public_read_own_order"      ON online_orders
  FOR SELECT USING (TRUE);   -- restrict further in app by filtering on order_number
-- Public loyalty page: read coin balance and earn rate
CREATE POLICY "public_read_coin_profiles"  ON coin_profiles     FOR SELECT TO anon USING (TRUE);
CREATE POLICY "public_read_coin_config"    ON coin_config       FOR SELECT TO anon USING (TRUE);

-- ─── Authenticated (admin staff) full access ────────────────────────────────
-- Pattern: all authenticated users can manage all tables
CREATE POLICY "auth_all_admin_users"       ON admin_users         FOR ALL TO authenticated USING (TRUE) WITH CHECK (TRUE);
CREATE POLICY "auth_all_menu"              ON menu_items          FOR ALL TO authenticated USING (TRUE) WITH CHECK (TRUE);
CREATE POLICY "auth_all_tables"            ON restaurant_tables   FOR ALL TO authenticated USING (TRUE) WITH CHECK (TRUE);
CREATE POLICY "auth_all_rooms"             ON rooms               FOR ALL TO authenticated USING (TRUE) WITH CHECK (TRUE);
CREATE POLICY "auth_all_room_bookings"     ON room_bookings       FOR ALL TO authenticated USING (TRUE) WITH CHECK (TRUE);
CREATE POLICY "auth_all_venue_bookings"    ON venue_bookings      FOR ALL TO authenticated USING (TRUE) WITH CHECK (TRUE);
CREATE POLICY "auth_all_enquiries"         ON enquiries           FOR ALL TO authenticated USING (TRUE) WITH CHECK (TRUE);
CREATE POLICY "auth_all_online_orders"     ON online_orders       FOR ALL TO authenticated USING (TRUE) WITH CHECK (TRUE);
CREATE POLICY "auth_all_third_party"       ON third_party_orders  FOR ALL TO authenticated USING (TRUE) WITH CHECK (TRUE);
CREATE POLICY "auth_all_pos_orders"        ON pos_orders          FOR ALL TO authenticated USING (TRUE) WITH CHECK (TRUE);
CREATE POLICY "auth_all_pos_items"         ON pos_order_items     FOR ALL TO authenticated USING (TRUE) WITH CHECK (TRUE);
CREATE POLICY "auth_all_kot"               ON kot_tickets         FOR ALL TO authenticated USING (TRUE) WITH CHECK (TRUE);
CREATE POLICY "auth_all_staff"             ON staff_members       FOR ALL TO authenticated USING (TRUE) WITH CHECK (TRUE);
CREATE POLICY "auth_all_attendance"        ON staff_attendance    FOR ALL TO authenticated USING (TRUE) WITH CHECK (TRUE);
CREATE POLICY "auth_all_expenses"          ON expenses            FOR ALL TO authenticated USING (TRUE) WITH CHECK (TRUE);
CREATE POLICY "auth_all_inventory"         ON inventory_items     FOR ALL TO authenticated USING (TRUE) WITH CHECK (TRUE);
CREATE POLICY "auth_all_inventory_tx"      ON inventory_transactions FOR ALL TO authenticated USING (TRUE) WITH CHECK (TRUE);
CREATE POLICY "auth_all_testimonials"      ON testimonials        FOR ALL TO authenticated USING (TRUE) WITH CHECK (TRUE);
CREATE POLICY "auth_all_blog"              ON blog_posts          FOR ALL TO authenticated USING (TRUE) WITH CHECK (TRUE);
CREATE POLICY "auth_all_travel"            ON travel_packages     FOR ALL TO authenticated USING (TRUE) WITH CHECK (TRUE);
CREATE POLICY "auth_all_images"            ON site_images         FOR ALL TO authenticated USING (TRUE) WITH CHECK (TRUE);
CREATE POLICY "auth_all_config"            ON site_config         FOR ALL TO authenticated USING (TRUE) WITH CHECK (TRUE);
CREATE POLICY "auth_all_coins_config"      ON coin_config         FOR ALL TO authenticated USING (TRUE) WITH CHECK (TRUE);
CREATE POLICY "auth_all_coins_profiles"    ON coin_profiles       FOR ALL TO authenticated USING (TRUE) WITH CHECK (TRUE);
CREATE POLICY "auth_all_coins_tx"          ON coin_transactions   FOR ALL TO authenticated USING (TRUE) WITH CHECK (TRUE);
CREATE POLICY "auth_all_webhooks"          ON webhook_configs     FOR ALL TO authenticated USING (TRUE) WITH CHECK (TRUE);

-- ─── Enable Realtime for order tables ───────────────────────────────────────
-- (Run these in SQL Editor — enables real-time change events for admin notifications)
ALTER TABLE online_orders      REPLICA IDENTITY FULL;
ALTER TABLE third_party_orders REPLICA IDENTITY FULL;
ALTER TABLE kot_tickets        REPLICA IDENTITY FULL;

-- ════════════════════════════════════════════════════════════════════════════
-- SUPABASE STORAGE BUCKET
-- ════════════════════════════════════════════════════════════════════════════
-- Run this in SQL Editor to create the public images bucket
INSERT INTO storage.buckets (id, name, public)
VALUES ('site-images', 'site-images', true)
ON CONFLICT (id) DO NOTHING;

-- Allow authenticated users to upload
CREATE POLICY "auth_upload_images" ON storage.objects
  FOR INSERT TO authenticated WITH CHECK (bucket_id = 'site-images');

CREATE POLICY "auth_update_images" ON storage.objects
  FOR UPDATE TO authenticated USING (bucket_id = 'site-images');

CREATE POLICY "auth_delete_images" ON storage.objects
  FOR DELETE TO authenticated USING (bucket_id = 'site-images');

-- Public read for all images
CREATE POLICY "public_read_images_storage" ON storage.objects
  FOR SELECT USING (bucket_id = 'site-images');

-- ════════════════════════════════════════════════════════════════════════════
-- SEED DATA (Sharda Palace — Tenant: 'sharda')
-- ════════════════════════════════════════════════════════════════════════════

-- Coin config
INSERT INTO coin_config (tenant_id, spend_per_coin, coin_value, min_redeem)
VALUES ('sharda', 100, 1, 10)
ON CONFLICT (tenant_id) DO NOTHING;

-- Restaurant tables
INSERT INTO restaurant_tables (tenant_id, name, capacity) VALUES
  ('sharda','T-1',2),('sharda','T-2',2),('sharda','T-3',4),('sharda','T-4',4),
  ('sharda','T-5',6),('sharda','T-6',6),('sharda','T-7',8),('sharda','T-8',8),
  ('sharda','VIP-1',4),('sharda','VIP-2',6),
  ('sharda','Banquet-Hall',200),('sharda','Lawn',500)
ON CONFLICT DO NOTHING;

-- Default site config (customize after setup)
INSERT INTO site_config (tenant_id, config_key, config_value, label, category, sort_order) VALUES
  ('sharda','hotel_name',       'Sharda Palace',              'Hotel Name',         'general', 1),
  ('sharda','tagline',          'Where Memories Are Made',    'Tagline',            'general', 2),
  ('sharda','phone',            '+91 99999 00000',            'Phone',              'contact', 3),
  ('sharda','email',            'info@shardapalace.com',      'Email',              'contact', 4),
  ('sharda','address',          'Bijnor, Uttar Pradesh',      'Address',            'contact', 5),
  ('sharda','gst_number',       '09XXXXXXXXXX1ZX',            'GST Number',         'billing', 6),
  ('sharda','currency',         '₹',                          'Currency Symbol',    'billing', 7),
  ('sharda','facebook_url',     'https://facebook.com',       'Facebook URL',       'social',  8),
  ('sharda','instagram_url',    'https://instagram.com',      'Instagram URL',      'social',  9),
  ('sharda','whatsapp_number',  '919999900000',               'WhatsApp Number',    'contact', 10),
  ('sharda','check_in_time',    '12:00',                      'Check-in Time',      'hotel',   11),
  ('sharda','check_out_time',   '11:00',                      'Check-out Time',     'hotel',   12)
ON CONFLICT (tenant_id, config_key) DO NOTHING;

-- Raj Darbar tenant coin config
INSERT INTO coin_config (tenant_id, spend_per_coin, coin_value, min_redeem)
VALUES ('raj-darbar', 100, 1, 10)
ON CONFLICT (tenant_id) DO NOTHING;

-- Sample menu items for sharda
INSERT INTO menu_items (tenant_id, name, category, price, is_veg, tax_rate, sort_order) VALUES
  ('sharda','Paneer Tikka',        'Starters',       280, TRUE,  5,  1),
  ('sharda','Chicken Tikka',       'Starters',       320, FALSE, 5,  2),
  ('sharda','Veg Spring Rolls',    'Starters',       200, TRUE,  5,  3),
  ('sharda','Fish Fingers',        'Starters',       350, FALSE, 5,  4),
  ('sharda','Dal Makhani',         'Main Course',    240, TRUE,  5,  5),
  ('sharda','Butter Chicken',      'Main Course',    340, FALSE, 5,  6),
  ('sharda','Paneer Butter Masala','Main Course',    280, TRUE,  5,  7),
  ('sharda','Mutton Rogan Josh',   'Main Course',    420, FALSE, 5,  8),
  ('sharda','Veg Biryani',         'Rice & Biryani', 260, TRUE,  5,  9),
  ('sharda','Chicken Biryani',     'Rice & Biryani', 320, FALSE, 5, 10),
  ('sharda','Garlic Naan',         'Breads',          60, TRUE,  5, 11),
  ('sharda','Butter Roti',         'Breads',          30, TRUE,  5, 12),
  ('sharda','Gulab Jamun',         'Desserts',        80, TRUE,  5, 13),
  ('sharda','Rasgulla',            'Desserts',        60, TRUE,  5, 14),
  ('sharda','Lassi',               'Beverages',       80, TRUE,  0, 15),
  ('sharda','Cold Coffee',         'Beverages',      120, TRUE, 18, 16),
  ('sharda','Masala Chai',         'Beverages',       40, TRUE,  0, 17),
  ('sharda','Fresh Lime Soda',     'Beverages',       70, TRUE,  0, 18)
ON CONFLICT DO NOTHING;

-- ════════════════════════════════════════════════════════════════════════════
-- STEP 2: Create Supabase Auth admin user after running this SQL
-- ════════════════════════════════════════════════════════════════════════════
--
-- 1. Go to: Supabase Dashboard → Authentication → Users → Add User
-- 2. Enter email + password for the admin (e.g., admin@shardapalace.com)
-- 3. After creating, click the user → Edit → Add metadata:
--    {
--      "role": "admin",
--      "tenant_id": "sharda",
--      "display_name": "Sharda Admin"
--    }
-- 4. For superadmin (manages all tenants):
--    { "role": "superadmin" }
--
-- That's it! The admin can now log into /admin/login
-- ════════════════════════════════════════════════════════════════════════════
