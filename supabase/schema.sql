-- ============================================================
--  MULTI-TENANT SUPABASE SCHEMA
--  One Supabase project, multiple hotel tenants.
--  Every table has tenant_id — all queries MUST filter by it.
--
--  tenant_id comes from NEXT_PUBLIC_TENANT_ID env var per deployment.
--  Default: 'sharda' (Sharda Palace, for backward compatibility).
-- ============================================================

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ─── Admin Users ────────────────────────────────────────────
-- Shared across all tenants (superadmin manages all hotels).
-- Individual hotel staff log in via Supabase Auth (not this table).
CREATE TABLE IF NOT EXISTS admin_users (
  id           UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  username     TEXT UNIQUE NOT NULL,
  display_name TEXT,
  password_hash TEXT NOT NULL,
  role         TEXT NOT NULL DEFAULT 'staff'
               CHECK (role IN ('superadmin','admin','manager','staff','waiter')),
  is_active    BOOLEAN NOT NULL DEFAULT TRUE,
  last_login   TIMESTAMPTZ,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ─── Menu Items ─────────────────────────────────────────────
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

-- ─── Enquiries ──────────────────────────────────────────────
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
  source         TEXT NOT NULL DEFAULT 'website',
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ─── Rooms ──────────────────────────────────────────────────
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
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ─── Restaurant Tables ──────────────────────────────────────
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

-- ─── POS Orders ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS pos_orders (
  id           UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id    TEXT NOT NULL DEFAULT 'sharda',
  order_number TEXT NOT NULL,
  order_type   TEXT NOT NULL DEFAULT 'dine-in'
               CHECK (order_type IN ('dine-in','takeaway','delivery')),
  table_name   TEXT,
  customer_name TEXT,
  subtotal     NUMERIC(10,2) NOT NULL DEFAULT 0,
  cgst         NUMERIC(10,2) NOT NULL DEFAULT 0,
  sgst         NUMERIC(10,2) NOT NULL DEFAULT 0,
  total        NUMERIC(10,2) NOT NULL DEFAULT 0,
  payment_mode TEXT NOT NULL DEFAULT 'Cash',
  status       TEXT NOT NULL DEFAULT 'paid'
               CHECK (status IN ('pending','paid','cancelled')),
  item_count   INTEGER NOT NULL DEFAULT 0,
  item_summary TEXT,
  items        JSONB NOT NULL DEFAULT '[]'::jsonb,
  notes        TEXT,
  synced_at    TIMESTAMPTZ,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  -- order_number must be unique per tenant
  CONSTRAINT pos_orders_tenant_order_number_key UNIQUE (tenant_id, order_number)
);

-- ─── POS Order Items ────────────────────────────────────────
CREATE TABLE IF NOT EXISTS pos_order_items (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id   TEXT NOT NULL DEFAULT 'sharda',
  order_id    UUID NOT NULL REFERENCES pos_orders(id) ON DELETE CASCADE,
  item_id     UUID,
  item_name   TEXT NOT NULL,
  category    TEXT,
  price       NUMERIC(10,2) NOT NULL,
  quantity    INTEGER NOT NULL DEFAULT 1,
  tax_rate    NUMERIC(5,2) NOT NULL DEFAULT 5,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ─── Testimonials ───────────────────────────────────────────
CREATE TABLE IF NOT EXISTS testimonials (
  id           UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id    TEXT NOT NULL DEFAULT 'sharda',
  name         TEXT NOT NULL,
  designation  TEXT,
  rating       INTEGER NOT NULL DEFAULT 5 CHECK (rating BETWEEN 1 AND 5),
  review       TEXT NOT NULL,
  is_approved  BOOLEAN NOT NULL DEFAULT FALSE,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ─── Blog Posts ─────────────────────────────────────────────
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
  CONSTRAINT blog_posts_tenant_slug_key UNIQUE (tenant_id, slug)
);

-- ─── Travel Packages ────────────────────────────────────────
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

-- ─── Site Images ────────────────────────────────────────────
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
  CONSTRAINT site_images_tenant_image_key UNIQUE (tenant_id, image_key)
);

-- ─── Site Config ────────────────────────────────────────────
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
  CONSTRAINT site_config_tenant_key_unique UNIQUE (tenant_id, config_key)
);

-- ─── Loyalty Coins ──────────────────────────────────────────
-- coin_config: one row per tenant (loyalty earn/redeem rates)
CREATE TABLE IF NOT EXISTS coin_config (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id       TEXT NOT NULL DEFAULT 'sharda',
  spend_per_coin  NUMERIC(10,2) NOT NULL DEFAULT 100,  -- ₹100 = 1 coin
  coin_value      NUMERIC(10,2) NOT NULL DEFAULT 1,    -- 1 coin = ₹1
  min_redeem      INTEGER NOT NULL DEFAULT 10,
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT coin_config_tenant_unique UNIQUE (tenant_id)
);

-- coin_profiles: same phone SEPARATE per tenant (Sharda & Raj Darbar are independent loyalty pools)
CREATE TABLE IF NOT EXISTS coin_profiles (
  id         UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id  TEXT NOT NULL DEFAULT 'sharda',
  phone      TEXT NOT NULL,
  name       TEXT,
  balance    INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT coin_profiles_tenant_phone_key UNIQUE (tenant_id, phone)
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

-- ─── Indexes ────────────────────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_menu_tenant          ON menu_items(tenant_id);
CREATE INDEX IF NOT EXISTS idx_enquiries_tenant     ON enquiries(tenant_id);
CREATE INDEX IF NOT EXISTS idx_enquiries_status     ON enquiries(tenant_id, status);
CREATE INDEX IF NOT EXISTS idx_rooms_tenant         ON rooms(tenant_id);
CREATE INDEX IF NOT EXISTS idx_tables_tenant        ON restaurant_tables(tenant_id);
CREATE INDEX IF NOT EXISTS idx_pos_orders_tenant    ON pos_orders(tenant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_testimonials_tenant  ON testimonials(tenant_id);
CREATE INDEX IF NOT EXISTS idx_blog_tenant          ON blog_posts(tenant_id);
CREATE INDEX IF NOT EXISTS idx_travel_tenant        ON travel_packages(tenant_id);
CREATE INDEX IF NOT EXISTS idx_images_tenant        ON site_images(tenant_id);
CREATE INDEX IF NOT EXISTS idx_config_tenant        ON site_config(tenant_id);
CREATE INDEX IF NOT EXISTS idx_coins_tenant_phone   ON coin_profiles(tenant_id, phone);
CREATE INDEX IF NOT EXISTS idx_coin_tx_profile      ON coin_transactions(profile_id);

-- ─── Row Level Security ─────────────────────────────────────
ALTER TABLE menu_items          ENABLE ROW LEVEL SECURITY;
ALTER TABLE testimonials        ENABLE ROW LEVEL SECURITY;
ALTER TABLE travel_packages     ENABLE ROW LEVEL SECURITY;
ALTER TABLE site_images         ENABLE ROW LEVEL SECURITY;
ALTER TABLE blog_posts          ENABLE ROW LEVEL SECURITY;
ALTER TABLE rooms               ENABLE ROW LEVEL SECURITY;
ALTER TABLE enquiries           ENABLE ROW LEVEL SECURITY;
ALTER TABLE site_config         ENABLE ROW LEVEL SECURITY;
ALTER TABLE admin_users         ENABLE ROW LEVEL SECURITY;
ALTER TABLE pos_orders          ENABLE ROW LEVEL SECURITY;
ALTER TABLE pos_order_items     ENABLE ROW LEVEL SECURITY;
ALTER TABLE restaurant_tables   ENABLE ROW LEVEL SECURITY;
ALTER TABLE coin_config         ENABLE ROW LEVEL SECURITY;
ALTER TABLE coin_profiles       ENABLE ROW LEVEL SECURITY;
ALTER TABLE coin_transactions   ENABLE ROW LEVEL SECURITY;

-- Public read policies
DROP POLICY IF EXISTS "public_read_menu"          ON menu_items;
DROP POLICY IF EXISTS "public_read_testimonials"  ON testimonials;
DROP POLICY IF EXISTS "public_read_travel"        ON travel_packages;
DROP POLICY IF EXISTS "public_read_images"        ON site_images;
DROP POLICY IF EXISTS "public_read_blog"          ON blog_posts;
DROP POLICY IF EXISTS "public_read_rooms"         ON rooms;
DROP POLICY IF EXISTS "public_read_config"        ON site_config;
DROP POLICY IF EXISTS "public_insert_enquiry"     ON enquiries;
DROP POLICY IF EXISTS "public_insert_testimonial" ON testimonials;

-- Tenant filtering is done in application queries (not RLS) because
-- the tenant_id is supplied as a query param, not a JWT claim.
-- RLS still enforces visibility (active/approved) as a safety net.
CREATE POLICY "public_read_menu"          ON menu_items       FOR SELECT USING (is_active = TRUE);
CREATE POLICY "public_read_testimonials"  ON testimonials     FOR SELECT USING (is_approved = TRUE);
CREATE POLICY "public_read_travel"        ON travel_packages  FOR SELECT USING (is_active = TRUE);
CREATE POLICY "public_read_images"        ON site_images      FOR SELECT USING (is_active = TRUE);
CREATE POLICY "public_read_blog"          ON blog_posts       FOR SELECT USING (status = 'published');
CREATE POLICY "public_read_rooms"         ON rooms            FOR SELECT USING (is_active = TRUE);
CREATE POLICY "public_read_config"        ON site_config      FOR SELECT USING (is_active = TRUE);
CREATE POLICY "public_insert_enquiry"     ON enquiries        FOR INSERT WITH CHECK (TRUE);
CREATE POLICY "public_insert_testimonial" ON testimonials     FOR INSERT WITH CHECK (TRUE);

-- Admin can read/manage all enquiries (hotel, event, travel, general bookings)
DROP POLICY IF EXISTS "auth_manage_enquiries" ON enquiries;
CREATE POLICY "auth_manage_enquiries" ON enquiries
  FOR ALL TO authenticated
  USING (auth.role() = 'authenticated')
  WITH CHECK (auth.role() = 'authenticated');

DROP POLICY IF EXISTS "admin_manage_coin_config"       ON coin_config;
DROP POLICY IF EXISTS "admin_manage_coin_profiles"     ON coin_profiles;
DROP POLICY IF EXISTS "admin_manage_coin_transactions" ON coin_transactions;
CREATE POLICY "admin_manage_coin_config"       ON coin_config       FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "admin_manage_coin_profiles"     ON coin_profiles     FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "admin_manage_coin_transactions" ON coin_transactions FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- ─── Seed Data ──────────────────────────────────────────────
-- Default coin config for 'sharda' tenant
INSERT INTO coin_config (tenant_id, spend_per_coin, coin_value, min_redeem)
VALUES ('sharda', 100, 1, 10)
ON CONFLICT (tenant_id) DO NOTHING;

-- Default restaurant tables for 'sharda' tenant
INSERT INTO restaurant_tables (tenant_id, name, capacity) VALUES
  ('sharda','T-1',2),('sharda','T-2',2),('sharda','T-3',4),('sharda','T-4',4),
  ('sharda','T-5',6),('sharda','T-6',6),('sharda','T-7',8),('sharda','T-8',8),
  ('sharda','VIP-1',4),('sharda','VIP-2',6),
  ('sharda','Banquet-Hall',200),('sharda','Lawn',500)
ON CONFLICT DO NOTHING;

