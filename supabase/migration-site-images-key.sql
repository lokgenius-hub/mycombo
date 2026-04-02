-- ============================================================
--  MIGRATION: site_images — add image_key + Storage bucket
--  Run this ONCE in the Supabase SQL editor.
--
--  What this does:
--  1. Adds `image_key` column to site_images (was missing)
--  2. Adds `updated_at` column
--  3. Adds a UNIQUE constraint on image_key (prevents future duplicates at DB level)
--  4. Adds an index for fast lookups by image_key
--  5. Creates the `site-images` Storage bucket (public)
--  6. Adds Storage RLS policies:
--       - Public can read/download any object (so images show on website)
--       - Authenticated admin can upload / update / delete objects
-- ============================================================

-- ── 1. Add image_key column (safe to re-run: DO NOTHING if exists) ──────────
ALTER TABLE site_images
  ADD COLUMN IF NOT EXISTS image_key TEXT,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

-- ── 2. Unique constraint — one row per image slot ────────────────────────────
--  Using DO $$ block so it's safe to re-run (won't error if already exists).
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'site_images_image_key_unique'
  ) THEN
    ALTER TABLE site_images
      ADD CONSTRAINT site_images_image_key_unique UNIQUE (image_key);
  END IF;
END;
$$;

-- ── 3. Index for fast key lookups ────────────────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_site_images_image_key ON site_images (image_key);

-- ── 4. Create the Storage bucket (public = files are readable without auth) ──
INSERT INTO storage.buckets (id, name, public)
VALUES ('site-images', 'site-images', true)
ON CONFLICT (id) DO UPDATE SET public = true;

-- ── 5. Storage RLS policies ──────────────────────────────────────────────────

-- Public read (so images actually appear on the website)
DROP POLICY IF EXISTS "site_images_public_read" ON storage.objects;
CREATE POLICY "site_images_public_read"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'site-images');

-- Authenticated users can upload new files
DROP POLICY IF EXISTS "site_images_auth_insert" ON storage.objects;
CREATE POLICY "site_images_auth_insert"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (bucket_id = 'site-images');

-- Authenticated users can replace/update files (upsert)
DROP POLICY IF EXISTS "site_images_auth_update" ON storage.objects;
CREATE POLICY "site_images_auth_update"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (bucket_id = 'site-images');

-- Authenticated users can delete old files (needed when replacing an image)
DROP POLICY IF EXISTS "site_images_auth_delete" ON storage.objects;
CREATE POLICY "site_images_auth_delete"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (bucket_id = 'site-images');
