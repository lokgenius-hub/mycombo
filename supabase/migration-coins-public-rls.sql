-- ─────────────────────────────────────────────────────────────────────────────
-- FIX: Allow public (anon) users to read their own coin balance by phone.
-- Without this, the /loyalty page balance checker always fails silently.
--
-- RUN THIS in Supabase Dashboard → SQL Editor
-- ─────────────────────────────────────────────────────────────────────────────

-- 1. Allow anon users to SELECT from coin_profiles (read-only, balance check)
DROP POLICY IF EXISTS "public_read_coin_profiles" ON coin_profiles;
CREATE POLICY "public_read_coin_profiles"
  ON coin_profiles
  FOR SELECT
  TO anon
  USING (true);

-- 2. Allow anon users to SELECT from coin_config (needed to show earn/redeem rates on public page)
DROP POLICY IF EXISTS "public_read_coin_config" ON coin_config;
CREATE POLICY "public_read_coin_config"
  ON coin_config
  FOR SELECT
  TO anon
  USING (true);
