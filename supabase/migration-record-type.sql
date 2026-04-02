-- Migration: Add record_type column to enquiries table
-- This separates genuine booking requests from general contact enquiries.
--
-- record_type = 'enquiry'  → came from the Contact page (general interest)
--                           → appears in Admin → Enquiries
-- record_type = 'booking'  → came from Hotel / Events / Travel booking modals
--                           OR from an OTA webhook (OYO, MMT, etc.)
--                           → appears in Admin → Bookings
--
-- Run this in: Supabase Dashboard → SQL Editor

-- Step 1: Add the column with default 'enquiry'
ALTER TABLE enquiries
  ADD COLUMN IF NOT EXISTS record_type TEXT NOT NULL DEFAULT 'enquiry'
    CHECK (record_type IN ('enquiry', 'booking'));

-- Step 2: Backfill — treat existing hotel/event/travel rows as bookings
-- (they came from booking modals, not general contact form)
UPDATE enquiries
  SET record_type = 'booking'
  WHERE enquiry_type IN ('hotel', 'event', 'travel')
    AND record_type = 'enquiry';

-- Step 3: Index for fast admin page queries
CREATE INDEX IF NOT EXISTS idx_enquiries_record_type ON enquiries(record_type);
CREATE INDEX IF NOT EXISTS idx_enquiries_record_type_tenant
  ON enquiries(tenant_id, record_type, created_at DESC);
