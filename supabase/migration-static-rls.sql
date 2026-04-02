-- ============================================================
--  MIGRATION: Tenant-scoped RLS for pure static (GitHub Pages) admin
--
--  This replaces all policy using auth.role()='authenticated' (any user can
--  write any tenant) with policies that check the JWT user_metadata so each
--  admin can only touch their own tenant's rows.
--
--  Superadmin accounts get role='superadmin' in user_metadata → bypass all
--  tenant filters.
--
--  Run in Supabase → SQL Editor AFTER schema.sql and migration-admin-auth.sql.
--
--  ─── HOW TO CREATE ADMIN USERS ───────────────────────────────────────────
--
--  1. Supabase Dashboard → Authentication → Users → "Add user" → Invite
--     Email format: <username>@<tenant-id>.local   e.g.  admin@sharda.local
--     Password:   whatever you like
--
--  2. Set user_metadata (run this SQL, replace values):
--
--     UPDATE auth.users
--     SET raw_user_meta_data = jsonb_build_object(
--       'tenant_id',    'sharda',     -- must match NEXT_PUBLIC_TENANT_ID
--       'role',         'admin',
--       'display_name', 'Sharda Admin'
--     )
--     WHERE email = 'admin@sharda.local';
--
--  3. For Raj Darbar:
--     UPDATE auth.users
--     SET raw_user_meta_data = jsonb_build_object(
--       'tenant_id',    'raj-darbar',
--       'role',         'admin',
--       'display_name', 'Raj Darbar Admin'
--     )
--     WHERE email = 'admin@raj-darbar.local';
--
--  4. For Superadmin (can see all tenants):
--     UPDATE auth.users
--     SET raw_user_meta_data = jsonb_build_object(
--       'role', 'superadmin',
--       'display_name', 'Super Admin'
--     )
--     WHERE email = 'superadmin@app.local';
-- ============================================================

-- ─── Helper macro (used in all policies below) ───────────────
-- An admin matches a row when:
--   • Their JWT tenant_id = the row's tenant_id,  OR
--   • Their role = 'superadmin' (can touch any tenant)
-- This is evaluated at query time from the JWT — no server needed.

-- ─── site_config ─────────────────────────────────────────────
DROP POLICY IF EXISTS "admin_write_site_config" ON site_config;
DROP POLICY IF EXISTS "public_read_config"       ON site_config;

CREATE POLICY "public_read_config" ON site_config
  FOR SELECT USING (is_active = TRUE);

CREATE POLICY "admin_write_site_config" ON site_config
  FOR ALL TO authenticated
  USING (
    tenant_id = (auth.jwt() -> 'user_metadata' ->> 'tenant_id')
    OR (auth.jwt() -> 'user_metadata' ->> 'role') = 'superadmin'
  )
  WITH CHECK (
    tenant_id = (auth.jwt() -> 'user_metadata' ->> 'tenant_id')
    OR (auth.jwt() -> 'user_metadata' ->> 'role') = 'superadmin'
  );

-- ─── site_images ─────────────────────────────────────────────
DROP POLICY IF EXISTS "admin_write_site_images" ON site_images;
DROP POLICY IF EXISTS "public_read_images"       ON site_images;

CREATE POLICY "public_read_images" ON site_images
  FOR SELECT USING (is_active = TRUE);

CREATE POLICY "admin_write_site_images" ON site_images
  FOR ALL TO authenticated
  USING (
    tenant_id = (auth.jwt() -> 'user_metadata' ->> 'tenant_id')
    OR (auth.jwt() -> 'user_metadata' ->> 'role') = 'superadmin'
  )
  WITH CHECK (
    tenant_id = (auth.jwt() -> 'user_metadata' ->> 'tenant_id')
    OR (auth.jwt() -> 'user_metadata' ->> 'role') = 'superadmin'
  );

-- ─── menu_items ──────────────────────────────────────────────
DROP POLICY IF EXISTS "auth_manage_menu" ON menu_items;

CREATE POLICY "auth_manage_menu" ON menu_items
  FOR ALL TO authenticated
  USING (
    tenant_id = (auth.jwt() -> 'user_metadata' ->> 'tenant_id')
    OR (auth.jwt() -> 'user_metadata' ->> 'role') = 'superadmin'
  )
  WITH CHECK (
    tenant_id = (auth.jwt() -> 'user_metadata' ->> 'tenant_id')
    OR (auth.jwt() -> 'user_metadata' ->> 'role') = 'superadmin'
  );

-- ─── rooms ───────────────────────────────────────────────────
DROP POLICY IF EXISTS "auth_manage_rooms" ON rooms;

CREATE POLICY "auth_manage_rooms" ON rooms
  FOR ALL TO authenticated
  USING (
    tenant_id = (auth.jwt() -> 'user_metadata' ->> 'tenant_id')
    OR (auth.jwt() -> 'user_metadata' ->> 'role') = 'superadmin'
  )
  WITH CHECK (
    tenant_id = (auth.jwt() -> 'user_metadata' ->> 'tenant_id')
    OR (auth.jwt() -> 'user_metadata' ->> 'role') = 'superadmin'
  );

-- ─── restaurant_tables ───────────────────────────────────────
DROP POLICY IF EXISTS "auth_manage_tables" ON restaurant_tables;

CREATE POLICY "auth_manage_tables" ON restaurant_tables
  FOR ALL TO authenticated
  USING (
    tenant_id = (auth.jwt() -> 'user_metadata' ->> 'tenant_id')
    OR (auth.jwt() -> 'user_metadata' ->> 'role') = 'superadmin'
  )
  WITH CHECK (
    tenant_id = (auth.jwt() -> 'user_metadata' ->> 'tenant_id')
    OR (auth.jwt() -> 'user_metadata' ->> 'role') = 'superadmin'
  );

-- ─── travel_packages ─────────────────────────────────────────
DROP POLICY IF EXISTS "auth_manage_travel" ON travel_packages;

CREATE POLICY "auth_manage_travel" ON travel_packages
  FOR ALL TO authenticated
  USING (
    tenant_id = (auth.jwt() -> 'user_metadata' ->> 'tenant_id')
    OR (auth.jwt() -> 'user_metadata' ->> 'role') = 'superadmin'
  )
  WITH CHECK (
    tenant_id = (auth.jwt() -> 'user_metadata' ->> 'tenant_id')
    OR (auth.jwt() -> 'user_metadata' ->> 'role') = 'superadmin'
  );

-- ─── blog_posts ──────────────────────────────────────────────
DROP POLICY IF EXISTS "auth_manage_blog" ON blog_posts;

CREATE POLICY "auth_manage_blog" ON blog_posts
  FOR ALL TO authenticated
  USING (
    tenant_id = (auth.jwt() -> 'user_metadata' ->> 'tenant_id')
    OR (auth.jwt() -> 'user_metadata' ->> 'role') = 'superadmin'
  )
  WITH CHECK (
    tenant_id = (auth.jwt() -> 'user_metadata' ->> 'tenant_id')
    OR (auth.jwt() -> 'user_metadata' ->> 'role') = 'superadmin'
  );

-- ─── testimonials ────────────────────────────────────────────
DROP POLICY IF EXISTS "auth_manage_testimonials" ON testimonials;

CREATE POLICY "auth_manage_testimonials" ON testimonials
  FOR ALL TO authenticated
  USING (
    tenant_id = (auth.jwt() -> 'user_metadata' ->> 'tenant_id')
    OR (auth.jwt() -> 'user_metadata' ->> 'role') = 'superadmin'
  )
  WITH CHECK (
    tenant_id = (auth.jwt() -> 'user_metadata' ->> 'tenant_id')
    OR (auth.jwt() -> 'user_metadata' ->> 'role') = 'superadmin'
  );

-- ─── enquiries ───────────────────────────────────────────────
DROP POLICY IF EXISTS "auth_manage_enquiries" ON enquiries;

CREATE POLICY "auth_manage_enquiries" ON enquiries
  FOR ALL TO authenticated
  USING (
    tenant_id = (auth.jwt() -> 'user_metadata' ->> 'tenant_id')
    OR (auth.jwt() -> 'user_metadata' ->> 'role') = 'superadmin'
  )
  WITH CHECK (TRUE);  -- public can still insert (for contact form)

-- ─── POS tables ──────────────────────────────────────────────
DROP POLICY IF EXISTS "auth_manage_pos_orders"      ON pos_orders;
DROP POLICY IF EXISTS "auth_manage_pos_order_items" ON pos_order_items;

CREATE POLICY "auth_manage_pos_orders" ON pos_orders
  FOR ALL TO authenticated
  USING (
    tenant_id = (auth.jwt() -> 'user_metadata' ->> 'tenant_id')
    OR (auth.jwt() -> 'user_metadata' ->> 'role') = 'superadmin'
  )
  WITH CHECK (
    tenant_id = (auth.jwt() -> 'user_metadata' ->> 'tenant_id')
    OR (auth.jwt() -> 'user_metadata' ->> 'role') = 'superadmin'
  );

CREATE POLICY "auth_manage_pos_order_items" ON pos_order_items
  FOR ALL TO authenticated
  USING (auth.role() = 'authenticated')
  WITH CHECK (auth.role() = 'authenticated');

-- ─── Coin tables ─────────────────────────────────────────────
DROP POLICY IF EXISTS "admin_manage_coin_config"       ON coin_config;
DROP POLICY IF EXISTS "admin_manage_coin_profiles"     ON coin_profiles;
DROP POLICY IF EXISTS "admin_manage_coin_transactions" ON coin_transactions;

CREATE POLICY "admin_manage_coin_config" ON coin_config
  FOR ALL TO authenticated
  USING (
    tenant_id = (auth.jwt() -> 'user_metadata' ->> 'tenant_id')
    OR (auth.jwt() -> 'user_metadata' ->> 'role') = 'superadmin'
  )
  WITH CHECK (
    tenant_id = (auth.jwt() -> 'user_metadata' ->> 'tenant_id')
    OR (auth.jwt() -> 'user_metadata' ->> 'role') = 'superadmin'
  );

CREATE POLICY "admin_manage_coin_profiles" ON coin_profiles
  FOR ALL TO authenticated
  USING (
    tenant_id = (auth.jwt() -> 'user_metadata' ->> 'tenant_id')
    OR (auth.jwt() -> 'user_metadata' ->> 'role') = 'superadmin'
  )
  WITH CHECK (
    tenant_id = (auth.jwt() -> 'user_metadata' ->> 'tenant_id')
    OR (auth.jwt() -> 'user_metadata' ->> 'role') = 'superadmin'
  );

CREATE POLICY "admin_manage_coin_transactions" ON coin_transactions
  FOR ALL TO authenticated
  USING (
    tenant_id = (auth.jwt() -> 'user_metadata' ->> 'tenant_id')
    OR (auth.jwt() -> 'user_metadata' ->> 'role') = 'superadmin'
  )
  WITH CHECK (
    tenant_id = (auth.jwt() -> 'user_metadata' ->> 'tenant_id')
    OR (auth.jwt() -> 'user_metadata' ->> 'role') = 'superadmin'
  );

-- ─── admin_users (tenant staff accounts) ─────────────────────
DROP POLICY IF EXISTS "auth_manage_admin_users" ON admin_users;

CREATE POLICY "auth_manage_admin_users" ON admin_users
  FOR ALL TO authenticated
  USING (
    tenant_id = (auth.jwt() -> 'user_metadata' ->> 'tenant_id')
    OR (auth.jwt() -> 'user_metadata' ->> 'role') = 'superadmin'
  )
  WITH CHECK (
    tenant_id = (auth.jwt() -> 'user_metadata' ->> 'tenant_id')
    OR (auth.jwt() -> 'user_metadata' ->> 'role') = 'superadmin'
  );

-- ─── room_bookings / venue_bookings (no tenant_id column) ────
DROP POLICY IF EXISTS "auth_manage_bookings"       ON room_bookings;
DROP POLICY IF EXISTS "auth_manage_venue_bookings" ON venue_bookings;

CREATE POLICY "auth_manage_bookings"       ON room_bookings  FOR ALL TO authenticated USING (auth.role() = 'authenticated') WITH CHECK (auth.role() = 'authenticated');
CREATE POLICY "auth_manage_venue_bookings" ON venue_bookings FOR ALL TO authenticated USING (auth.role() = 'authenticated') WITH CHECK (auth.role() = 'authenticated');

-- ─── Storage bucket policy ────────────────────────────────────
-- Allow authenticated admins to upload to site-images bucket
INSERT INTO storage.buckets (id, name, public) VALUES ('site-images', 'site-images', true)
  ON CONFLICT (id) DO UPDATE SET public = true;

DROP POLICY IF EXISTS "public_read_site_images"  ON storage.objects;
DROP POLICY IF EXISTS "admin_upload_site_images" ON storage.objects;
DROP POLICY IF EXISTS "admin_delete_site_images" ON storage.objects;

CREATE POLICY "public_read_site_images"  ON storage.objects FOR SELECT USING (bucket_id = 'site-images');
CREATE POLICY "admin_upload_site_images" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'site-images');
CREATE POLICY "admin_delete_site_images" ON storage.objects FOR DELETE TO authenticated USING (bucket_id = 'site-images');
CREATE POLICY "admin_update_site_images" ON storage.objects FOR UPDATE TO authenticated USING (bucket_id = 'site-images');
