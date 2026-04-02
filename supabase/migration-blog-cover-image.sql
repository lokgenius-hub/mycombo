-- ─────────────────────────────────────────────────────────────────────────────
-- FIX: Add cover_image column to blog_posts if it doesn't exist.
-- Without this, the public /blog page query fails silently and shows empty.
--
-- RUN THIS in Supabase Dashboard → SQL Editor
-- ─────────────────────────────────────────────────────────────────────────────

-- 1. Add the cover_image column (safe — does nothing if already exists)
ALTER TABLE blog_posts
  ADD COLUMN IF NOT EXISTS cover_image TEXT;

-- 2. Ensure RLS is enabled
ALTER TABLE blog_posts ENABLE ROW LEVEL SECURITY;

-- 3. Ensure anon users can read published posts
DROP POLICY IF EXISTS "public_read_blog" ON blog_posts;
CREATE POLICY "public_read_blog"
  ON blog_posts
  FOR SELECT
  TO anon
  USING (status = 'published');

-- 4. Ensure authenticated (admin) users can do everything
DROP POLICY IF EXISTS "auth_all_blog" ON blog_posts;
CREATE POLICY "auth_all_blog"
  ON blog_posts
  FOR ALL
  TO authenticated
  USING (true)
  WITH CHECK (true);
