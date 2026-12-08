-- ============================================================================
-- HUNGRAB — ADMIN PROMOTION & OPTIONAL DEMO SEED HELPER
-- Run inside Supabase SQL Editor AFTER running supabase/schema.sql
-- ============================================================================

-- 1. PROMOTE AN EXISTING REGISTERED ACCOUNT TO ADMINISTRATOR
-- Replace 'admin@hungrab.com' with your chosen administrator email after creating
-- that account in Supabase Auth -> Users (or registering normally first).
UPDATE public.profiles
SET role = 'admin', status = 'active'
WHERE email = 'admin@hungrab.com';

-- 2. VERIFY RLS IS ENABLED ON ALL PUBLIC TABLES
SELECT tablename, rowsecurity
FROM pg_tables
WHERE schemaname = 'public'
ORDER BY tablename;

-- 3. OPTIONAL: APPROVE A TEST SELLER STORE IMMEDIATELY FOR TESTING
-- UPDATE public.businesses
-- SET approval_status = 'approved', store_status = 'open', reviewed_at = NOW()
-- WHERE name = 'Food Paradise';
