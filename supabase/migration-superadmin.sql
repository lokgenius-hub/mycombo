-- ============================================================
--  MIGRATION: Superadmin + per-tenant admin users
--  Run this ONCE on existing databases.
-- ============================================================

-- 1. Add tenant_id to admin_users
--    NULL = superadmin (can manage all tenants)
--    'sharda' = can only manage that tenant's data
ALTER TABLE admin_users
  ADD COLUMN IF NOT EXISTS tenant_id TEXT DEFAULT NULL;

-- 2. Tag existing admins as belonging to 'sharda' tenant
--    (Leave your own superadmin account as NULL after this)
UPDATE admin_users
SET tenant_id = 'sharda'
WHERE tenant_id IS NULL;

-- 3. Set your own account back to NULL (superadmin)
--    Replace 'your_username' with your actual admin username
-- UPDATE admin_users SET tenant_id = NULL WHERE username = 'your_username';

-- 4. Index for fast tenant lookup
CREATE INDEX IF NOT EXISTS idx_admin_users_tenant ON admin_users(tenant_id);

-- ── How to create a new tenant's admin user ──────────────────
-- Run this for each new customer's admin account:
--
-- INSERT INTO admin_users (username, display_name, password_hash, role, is_active, tenant_id)
-- VALUES (
--   'rajdarbar_admin',
--   'Raj Darbar Admin',
--   'HASH_FROM_SETUP_SCRIPT',   -- generate via /admin/users page or hashPassword()
--   'admin',
--   true,
--   'raj-darbar'               -- must match NEXT_PUBLIC_TENANT_ID of their deployment
-- );
