-- ============================================================
--  MIGRATION: License / Tenant Registry
--  Run ONCE on your Supabase project.
--
--  This table is the source of truth for:
--    - which tenant_ids are valid
--    - which product plan they are on
--    - when their license expires
--    - whether they are blocked (non-payment)
--
--  Only GTCS (superadmin) writes to this table.
--  Customers can only READ their own row (RLS below).
-- ============================================================

-- ─── 1. Tenants / License Registry ──────────────────────────
CREATE TABLE IF NOT EXISTS tenants (
  id                UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id         TEXT UNIQUE NOT NULL,          -- e.g. 'sharma-restaurant'
  business_name     TEXT NOT NULL,                 -- e.g. 'Sharma Restaurant & Bar'
  owner_name        TEXT,
  owner_email       TEXT,
  owner_phone       TEXT,
  plan              TEXT NOT NULL DEFAULT 'restaurant-pos'
                    CHECK (plan IN (
                      'restaurant-pos','hotel-manager','staff-inventory',
                      'restaurant-starter','restaurant-pro',
                      'hotel-plus','full-suite'
                    )),
  license_key       TEXT UNIQUE NOT NULL DEFAULT gen_random_uuid()::TEXT,
  license_starts_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  license_expires_at TIMESTAMPTZ NOT NULL,         -- set to NOW() + interval '1 year' when activating
  is_active         BOOLEAN NOT NULL DEFAULT TRUE, -- set FALSE to block without deleting data
  trial             BOOLEAN NOT NULL DEFAULT TRUE, -- TRUE during 15-day trial
  trial_ends_at     TIMESTAMPTZ,                   -- set to NOW() + interval '15 days' on creation
  notes             TEXT,                          -- your internal notes about this customer
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ─── 2. Index for fast lookup ────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_tenants_tenant_id     ON tenants(tenant_id);
CREATE INDEX IF NOT EXISTS idx_tenants_license_key   ON tenants(license_key);
CREATE INDEX IF NOT EXISTS idx_tenants_expires       ON tenants(license_expires_at);

-- ─── 3. Auto-update updated_at ───────────────────────────────
CREATE OR REPLACE FUNCTION update_tenants_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN NEW.updated_at = NOW(); RETURN NEW; END;
$$;

DROP TRIGGER IF EXISTS trg_tenants_updated_at ON tenants;
CREATE TRIGGER trg_tenants_updated_at
  BEFORE UPDATE ON tenants
  FOR EACH ROW EXECUTE FUNCTION update_tenants_updated_at();

-- ─── 4. Row Level Security ───────────────────────────────────
ALTER TABLE tenants ENABLE ROW LEVEL SECURITY;

-- Customers can only read their own license row (for the app to check expiry)
-- They CANNOT update or delete it.
CREATE POLICY "tenant can read own license" ON tenants
  FOR SELECT USING (
    tenant_id = current_setting('app.tenant_id', TRUE)
    OR auth.role() = 'service_role'
  );

-- Only service_role (your backend) can insert/update tenants
CREATE POLICY "service role full access" ON tenants
  FOR ALL USING (auth.role() = 'service_role');

-- ─── 5. Public license check function ───────────────────────
-- The Electron app calls this via the REST API with just the tenant_id.
-- Returns: { valid: bool, trial: bool, expires_at: timestamp, plan: text, message: text }
CREATE OR REPLACE FUNCTION check_license(p_tenant_id TEXT)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  rec tenants%ROWTYPE;
  result JSON;
BEGIN
  SELECT * INTO rec FROM tenants WHERE tenant_id = p_tenant_id LIMIT 1;

  IF NOT FOUND THEN
    result := json_build_object(
      'valid', FALSE,
      'blocked', FALSE,
      'trial', FALSE,
      'plan', NULL,
      'expires_at', NULL,
      'days_left', 0,
      'message', 'Tenant not found. Contact GTCS to activate your license.'
    );
  ELSIF NOT rec.is_active THEN
    result := json_build_object(
      'valid', FALSE,
      'blocked', TRUE,
      'trial', rec.trial,
      'plan', rec.plan,
      'expires_at', rec.license_expires_at,
      'days_left', 0,
      'message', 'Your license has been suspended. Please contact GTCS to reactivate.'
    );
  ELSIF rec.trial AND rec.trial_ends_at IS NOT NULL AND NOW() > rec.trial_ends_at THEN
    result := json_build_object(
      'valid', FALSE,
      'blocked', FALSE,
      'trial', TRUE,
      'plan', rec.plan,
      'expires_at', rec.trial_ends_at,
      'days_left', 0,
      'message', 'Your 15-day trial has ended. Contact GTCS to purchase a license.'
    );
  ELSIF NOT rec.trial AND NOW() > rec.license_expires_at THEN
    result := json_build_object(
      'valid', FALSE,
      'blocked', FALSE,
      'trial', FALSE,
      'plan', rec.plan,
      'expires_at', rec.license_expires_at,
      'days_left', 0,
      'message', 'Your license expired on ' || TO_CHAR(rec.license_expires_at, 'DD Mon YYYY') || '. Contact GTCS to renew.'
    );
  ELSE
    result := json_build_object(
      'valid', TRUE,
      'blocked', FALSE,
      'trial', rec.trial,
      'plan', rec.plan,
      'expires_at', CASE WHEN rec.trial THEN rec.trial_ends_at ELSE rec.license_expires_at END,
      'days_left', EXTRACT(DAY FROM (
        CASE WHEN rec.trial THEN rec.trial_ends_at ELSE rec.license_expires_at END - NOW()
      ))::INT,
      'message', 'OK'
    );
  END IF;

  RETURN result;
END;
$$;

-- Grant anon role to call this function (so the Electron app can check without being logged in)
GRANT EXECUTE ON FUNCTION check_license(TEXT) TO anon;

-- ─── 6. Superadmin view — expiry dashboard ───────────────────
-- Run this in Supabase SQL editor anytime to see upcoming renewals
CREATE OR REPLACE VIEW license_dashboard AS
SELECT
  tenant_id,
  business_name,
  plan,
  trial,
  CASE
    WHEN trial THEN trial_ends_at
    ELSE license_expires_at
  END AS expires_at,
  EXTRACT(DAY FROM (
    CASE WHEN trial THEN trial_ends_at ELSE license_expires_at END - NOW()
  ))::INT AS days_left,
  is_active,
  CASE
    WHEN NOT is_active THEN '🔴 SUSPENDED'
    WHEN (CASE WHEN trial THEN trial_ends_at ELSE license_expires_at END) < NOW() THEN '🔴 EXPIRED'
    WHEN (CASE WHEN trial THEN trial_ends_at ELSE license_expires_at END) < NOW() + INTERVAL '7 days' THEN '🟡 EXPIRING SOON'
    ELSE '🟢 ACTIVE'
  END AS status,
  owner_name,
  owner_phone
FROM tenants
ORDER BY expires_at ASC;

COMMENT ON VIEW license_dashboard IS 'Run: SELECT * FROM license_dashboard; to see all customers and their license status.';
