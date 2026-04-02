-- ─── site_config: protect secret keys from public reads ──────────────────────
--
-- SMTP credentials (smtp_user, smtp_pass) are stored in Supabase Secrets only
-- (never in this table), so they need no protection here.
--
-- What IS in this table that needs protection:
--   - groq_api_key (AI chatbot key — admins may set a per-tenant key)
--   - notify_email_* (department alert emails — hide from public)
--
-- FIX: Split into two policies:
--   1. Public (anon) can read non-secret rows — colors, phone, address etc.
--   2. Authenticated admins (matching tenant) can read ALL rows.
--
-- Run this in: Supabase Dashboard → SQL Editor

-- Remove the old catch-all public read policy
DROP POLICY IF EXISTS "public_read_config" ON site_config;

-- 1️⃣  Public visitors can read non-sensitive config (colors, phone, address, etc.)
--     Secret keys are hidden: groq_api_key and notify_email_* addresses
--     Note: smtp_pass and smtp_user are NOT in the DB — they live in Supabase Secrets only.
CREATE POLICY "public_read_nonsecret_config"
  ON site_config FOR SELECT
  USING (
    is_active = TRUE
    AND config_key NOT IN (
      'groq_api_key',
      'notify_email',
      'notify_email_hotel',
      'notify_email_restaurant',
      'notify_email_events',
      'notify_email_travel'
    )
  );

-- 2️⃣  Authenticated admin users can read ALL config rows for their own tenant
CREATE POLICY "admin_read_all_config"
  ON site_config FOR SELECT
  TO authenticated
  USING (
    tenant_id = (auth.jwt() -> 'user_metadata' ->> 'tenant_id')
  );

-- Verify (should show 2 SELECT policies on site_config):
-- SELECT policyname, cmd, qual FROM pg_policies WHERE tablename = 'site_config';
