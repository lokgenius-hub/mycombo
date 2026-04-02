-- ============================================================
--  PROVISION NEW TENANT — Run this for every new customer
--
--  Step 1: Find & Replace these placeholders:
--    TENANT_ID     → e.g. sharma-restaurant
--    BUSINESS_NAME → e.g. Sharma Restaurant & Bar
--    OWNER_NAME    → e.g. Rahul Sharma
--    OWNER_EMAIL   → e.g. rahul@sharmarestaurant.com
--    OWNER_PHONE   → e.g. 9876543210
--    PLAN_ID       → one of: restaurant-pos | hotel-manager | staff-inventory |
--                            restaurant-starter | restaurant-pro | hotel-plus | full-suite
--
--  Step 2: Decide trial vs paid:
--    For trial:  SET trial = TRUE,  trial_ends_at = NOW() + INTERVAL '15 days', license_expires_at = NOW() + INTERVAL '1 year'
--    For paid:   SET trial = FALSE, trial_ends_at = NULL,                        license_expires_at = NOW() + INTERVAL '1 year'
--
--  Step 3: Run in Supabase Dashboard → SQL Editor → New Query
--
--  Step 4: Copy the generated license_key from the result and include in customer email
-- ============================================================

-- ─── 1. Register the tenant + license ───────────────────────
INSERT INTO tenants (
  tenant_id,
  business_name,
  owner_name,
  owner_email,
  owner_phone,
  plan,
  license_starts_at,
  license_expires_at,
  trial,
  trial_ends_at,
  is_active,
  notes
) VALUES (
  'TENANT_ID',                              -- e.g. sharma-restaurant
  'BUSINESS_NAME',                          -- e.g. Sharma Restaurant & Bar
  'OWNER_NAME',                             -- e.g. Rahul Sharma
  'OWNER_EMAIL',                            -- e.g. rahul@sharmarestaurant.com
  'OWNER_PHONE',                            -- e.g. 9876543210
  'PLAN_ID',                                -- e.g. restaurant-pos
  NOW(),
  NOW() + INTERVAL '1 year',               -- license valid for 1 year from today
  TRUE,                                     -- TRUE = trial, FALSE = paid
  NOW() + INTERVAL '15 days',              -- trial period (ignored if trial = FALSE)
  TRUE,
  'Onboarded via WhatsApp. Paid via UPI on ' || TO_CHAR(NOW(), 'DD Mon YYYY') || '.'
)
RETURNING tenant_id, license_key, trial_ends_at, license_expires_at;

-- ─── 2. Create admin user for this tenant ───────────────────
-- The admin_users table uses a password_hash.
-- EASIEST: use the /admin/users page after first login to set the password.
-- OR: insert a temporary hashed password here.
-- TEMPORARY PASSWORD = 'Welcome@123' (customer must change this on first login)
-- Hash generated with: SELECT crypt('Welcome@123', gen_salt('bf'));
INSERT INTO admin_users (
  username,
  display_name,
  password_hash,
  role,
  is_active,
  tenant_id
) VALUES (
  'TENANT_ID',                              -- e.g. sharma-restaurant (same as tenant_id)
  'BUSINESS_NAME Admin',                    -- e.g. Sharma Restaurant Admin
  crypt('Welcome@123', gen_salt('bf')),     -- temp password — customer changes this
  'admin',
  TRUE,
  'TENANT_ID'
)
ON CONFLICT (username) DO NOTHING;

-- ─── 3. Seed site_config from the standard template ─────────
-- Copy-paste from seed-new-tenant.sql and replace 'raj-darbar' with TENANT_ID
-- (abbreviated here — full template in seed-new-tenant.sql)
INSERT INTO site_config (tenant_id, config_key, config_value, label, category)
VALUES
  ('TENANT_ID', 'hotel_name',   'BUSINESS_NAME',     'Property Name',  'contact'),
  ('TENANT_ID', 'phone',        'OWNER_PHONE',        'Phone',          'contact'),
  ('TENANT_ID', 'email',        'OWNER_EMAIL',        'Email',          'contact'),
  ('TENANT_ID', 'tagline',      'Powered by HospiFlow', 'Tagline',      'contact'),
  ('TENANT_ID', 'notify_email', 'OWNER_EMAIL',        'Alert Email',    'notifications')
ON CONFLICT (tenant_id, config_key) DO NOTHING;

-- ─── 4. Verify ───────────────────────────────────────────────
SELECT
  t.tenant_id,
  t.business_name,
  t.plan,
  t.trial,
  t.trial_ends_at,
  t.license_expires_at,
  t.license_key,
  t.is_active,
  a.username AS admin_username,
  '✅ Ready to activate' AS status
FROM tenants t
LEFT JOIN admin_users a ON a.tenant_id = t.tenant_id AND a.role = 'admin'
WHERE t.tenant_id = 'TENANT_ID';

-- ─── WHAT TO SEND THE CUSTOMER ───────────────────────────────
-- Send them this information after running the above:
--
--   Tenant ID:  TENANT_ID
--   Username:   TENANT_ID
--   Password:   Welcome@123  (ask them to change on first login)
--   License:    [license_key from Step 1 output]
--   Plan:       PLAN_ID
--   Expires:    [date from Step 1 output]
--
-- They enter Tenant ID + Username + Password in the app login screen.
-- They enter License Key in Admin → Site Config → License to confirm.
