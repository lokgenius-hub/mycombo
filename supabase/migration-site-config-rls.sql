-- ─── site_config & site_images: public read only ──────────────────────────────
--
-- SECURITY NOTE:
--   The anon key is NEXT_PUBLIC_ → visible in browser DevTools to anyone.
--   Opening write access to anon would let anyone on the internet deface the site.
--   ALL admin writes must go through Next.js API routes which use the
--   service role key (server-only, never exposed to the browser).
--
-- Run this in Supabase → SQL Editor

-- site_config: public can READ active rows; only service role can write
DROP POLICY IF EXISTS "admin_write_site_config" ON site_config;
DROP POLICY IF EXISTS "public_read_config"       ON site_config;

CREATE POLICY "public_read_config"
  ON site_config FOR SELECT
  USING (is_active = TRUE);

-- site_images: same pattern — public read, service role writes
DROP POLICY IF EXISTS "admin_write_site_images" ON site_images;
DROP POLICY IF EXISTS "public_read_images"       ON site_images;

CREATE POLICY "public_read_images"
  ON site_images FOR SELECT
  USING (is_active = TRUE);
