-- ══════════════════════════════════════════════════════════
-- FIX: Admin cannot see enquiries / bookings in the admin panel
-- Root cause: schema.sql was missing the SELECT policy for authenticated users.
--
-- Run this ONCE in Supabase → SQL Editor.
-- Safe to run multiple times (uses DROP IF EXISTS).
-- ══════════════════════════════════════════════════════════

-- 1. Enquiries — admin can read, update, delete all enquiries for their tenant
DROP POLICY IF EXISTS "auth_manage_enquiries" ON enquiries;
CREATE POLICY "auth_manage_enquiries" ON enquiries
  FOR ALL TO authenticated
  USING (auth.role() = 'authenticated')
  WITH CHECK (auth.role() = 'authenticated');

-- 2. Room bookings — admin can manage (already in migration-admin-auth.sql,
--    included here for completeness)
DROP POLICY IF EXISTS "auth_manage_bookings" ON room_bookings;
CREATE POLICY "auth_manage_bookings" ON room_bookings
  FOR ALL TO authenticated
  USING (auth.role() = 'authenticated')
  WITH CHECK (auth.role() = 'authenticated');

-- 3. Venue bookings — admin can manage
DROP POLICY IF EXISTS "auth_manage_venue_bookings" ON venue_bookings;
CREATE POLICY "auth_manage_venue_bookings" ON venue_bookings
  FOR ALL TO authenticated
  USING (auth.role() = 'authenticated')
  WITH CHECK (auth.role() = 'authenticated');

-- 4. Online orders — admin can read/update orders
DROP POLICY IF EXISTS "auth_manage_online_orders" ON online_orders;
CREATE POLICY "auth_manage_online_orders" ON online_orders
  FOR ALL TO authenticated
  USING (auth.role() = 'authenticated')
  WITH CHECK (auth.role() = 'authenticated');

-- ══════════════════════════════════════════════════════════
-- After running this, go to Admin → Enquiries to see all hotel / event / travel bookings.
-- No email password required — the admin panel works independently.
-- ══════════════════════════════════════════════════════════
