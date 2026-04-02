-- ============================================================
--  MIGRATION: Add tenant_id to all tables
--  Run this ONCE on existing databases.
--
--  After running this, set NEXT_PUBLIC_TENANT_ID=sharda in your
--  .env.local so all existing data is tagged as 'sharda'.
-- ============================================================

-- ── 1. Add tenant_id column to every table (DEFAULT 'sharda' tags all existing rows) ──

ALTER TABLE menu_items         ADD COLUMN IF NOT EXISTS tenant_id TEXT NOT NULL DEFAULT 'sharda';
ALTER TABLE enquiries          ADD COLUMN IF NOT EXISTS tenant_id TEXT NOT NULL DEFAULT 'sharda';
ALTER TABLE rooms              ADD COLUMN IF NOT EXISTS tenant_id TEXT NOT NULL DEFAULT 'sharda';
ALTER TABLE restaurant_tables  ADD COLUMN IF NOT EXISTS tenant_id TEXT NOT NULL DEFAULT 'sharda';
ALTER TABLE pos_orders         ADD COLUMN IF NOT EXISTS tenant_id TEXT NOT NULL DEFAULT 'sharda';
ALTER TABLE pos_order_items    ADD COLUMN IF NOT EXISTS tenant_id TEXT NOT NULL DEFAULT 'sharda';
ALTER TABLE testimonials       ADD COLUMN IF NOT EXISTS tenant_id TEXT NOT NULL DEFAULT 'sharda';
ALTER TABLE blog_posts         ADD COLUMN IF NOT EXISTS tenant_id TEXT NOT NULL DEFAULT 'sharda';
ALTER TABLE travel_packages    ADD COLUMN IF NOT EXISTS tenant_id TEXT NOT NULL DEFAULT 'sharda';
ALTER TABLE site_images        ADD COLUMN IF NOT EXISTS tenant_id TEXT NOT NULL DEFAULT 'sharda';
ALTER TABLE coin_config        ADD COLUMN IF NOT EXISTS tenant_id TEXT NOT NULL DEFAULT 'sharda';
ALTER TABLE coin_profiles      ADD COLUMN IF NOT EXISTS tenant_id TEXT NOT NULL DEFAULT 'sharda';
ALTER TABLE coin_transactions  ADD COLUMN IF NOT EXISTS tenant_id TEXT NOT NULL DEFAULT 'sharda';

-- admin_users are shared (superadmin manages all) — no tenant_id needed

-- ── 2. Fix unique constraints that must be scoped per tenant ──────────────────

-- coin_profiles: same phone can exist at multiple tenants (separate loyalty balance)
ALTER TABLE coin_profiles DROP CONSTRAINT IF EXISTS coin_profiles_phone_key;
ALTER TABLE coin_profiles ADD CONSTRAINT coin_profiles_tenant_phone_key UNIQUE (tenant_id, phone);

-- site_images: image_key must be unique per tenant
ALTER TABLE site_images DROP CONSTRAINT IF EXISTS site_images_image_key_key;
ALTER TABLE site_images ADD CONSTRAINT site_images_tenant_image_key UNIQUE (tenant_id, image_key);

-- blog_posts: slug must be unique per tenant
ALTER TABLE blog_posts DROP CONSTRAINT IF EXISTS blog_posts_slug_key;
ALTER TABLE blog_posts ADD CONSTRAINT blog_posts_tenant_slug_key UNIQUE (tenant_id, slug);

-- coin_config: one config row per tenant
-- First remove duplicates keeping the most recently updated row
DELETE FROM coin_config
WHERE id NOT IN (
  SELECT DISTINCT ON (tenant_id) id
  FROM coin_config
  ORDER BY tenant_id, updated_at DESC
);
ALTER TABLE coin_config ADD CONSTRAINT coin_config_tenant_unique UNIQUE (tenant_id);

-- ── 3. Add indexes for performance ───────────────────────────────────────────

CREATE INDEX IF NOT EXISTS idx_menu_items_tenant        ON menu_items(tenant_id);
CREATE INDEX IF NOT EXISTS idx_enquiries_tenant         ON enquiries(tenant_id);
CREATE INDEX IF NOT EXISTS idx_rooms_tenant             ON rooms(tenant_id);
CREATE INDEX IF NOT EXISTS idx_tables_tenant            ON restaurant_tables(tenant_id);
CREATE INDEX IF NOT EXISTS idx_pos_orders_tenant        ON pos_orders(tenant_id);
CREATE INDEX IF NOT EXISTS idx_testimonials_tenant      ON testimonials(tenant_id);
CREATE INDEX IF NOT EXISTS idx_blog_posts_tenant        ON blog_posts(tenant_id);
CREATE INDEX IF NOT EXISTS idx_travel_tenant            ON travel_packages(tenant_id);
CREATE INDEX IF NOT EXISTS idx_site_images_tenant       ON site_images(tenant_id);
CREATE INDEX IF NOT EXISTS idx_coin_profiles_tenant     ON coin_profiles(tenant_id);

-- ── 4. Seed coin_config for each tenant if missing ───────────────────────────
-- (The existing default row already has tenant_id='sharda' from the ALTER above)
-- When you onboard a new tenant, run:
--   INSERT INTO coin_config (tenant_id, spend_per_coin, coin_value, min_redeem)
--   VALUES ('raj-darbar', 100, 1, 10)
--   ON CONFLICT (tenant_id) DO NOTHING;

-- ── 5. Also apply to site_config if it exists ────────────────────────────────
ALTER TABLE site_config ADD COLUMN IF NOT EXISTS tenant_id TEXT NOT NULL DEFAULT 'sharda';
CREATE INDEX IF NOT EXISTS idx_site_config_tenant ON site_config(tenant_id);

-- Recreate unique constraint on (tenant_id, config_key)
ALTER TABLE site_config DROP CONSTRAINT IF EXISTS site_config_config_key_key;
ALTER TABLE site_config ADD CONSTRAINT site_config_tenant_key_unique UNIQUE (tenant_id, config_key);
