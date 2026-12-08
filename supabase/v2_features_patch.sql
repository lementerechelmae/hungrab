-- ============================================================================
-- HUNGRAB — V2 FEATURES & FIXES SQL PATCH
-- Run once in Supabase SQL Editor:
-- 1) Supports Customer Self-Account Deletion (while keeping historical orders intact)
-- 2) Supports Google OAuth Seller Onboarding & Google Avatar Sync
-- ============================================================================

-- Allow orders/reservations/transactions to retain historical records if a customer deletes their account
ALTER TABLE public.orders ALTER COLUMN customer_id DROP NOT NULL;
ALTER TABLE public.orders DROP CONSTRAINT IF EXISTS orders_customer_id_fkey;
ALTER TABLE public.orders
  ADD CONSTRAINT orders_customer_id_fkey
  FOREIGN KEY (customer_id) REFERENCES public.profiles(id) ON DELETE SET NULL;

ALTER TABLE public.reservations ALTER COLUMN customer_id DROP NOT NULL;
ALTER TABLE public.reservations DROP CONSTRAINT IF EXISTS reservations_customer_id_fkey;
ALTER TABLE public.reservations
  ADD CONSTRAINT reservations_customer_id_fkey
  FOREIGN KEY (customer_id) REFERENCES public.profiles(id) ON DELETE SET NULL;

ALTER TABLE public.transactions ALTER COLUMN customer_id DROP NOT NULL;
ALTER TABLE public.transactions DROP CONSTRAINT IF EXISTS transactions_customer_id_fkey;
ALTER TABLE public.transactions
  ADD CONSTRAINT transactions_customer_id_fkey
  FOREIGN KEY (customer_id) REFERENCES public.profiles(id) ON DELETE SET NULL;

-- Ensure Google OAuth profile names & avatars sync on creation
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  requested_role TEXT;
BEGIN
  requested_role := LOWER(COALESCE(NEW.raw_user_meta_data->>'role', 'customer'));
  IF requested_role NOT IN ('customer', 'seller') THEN
    requested_role := 'customer';
  END IF;

  INSERT INTO public.profiles (id, full_name, email, mobile_number, avatar_url, role)
  VALUES (
    NEW.id,
    COALESCE(
      NULLIF(TRIM(NEW.raw_user_meta_data->>'full_name'), ''),
      NULLIF(TRIM(NEW.raw_user_meta_data->>'name'), ''),
      split_part(NEW.email, '@', 1)
    ),
    NEW.email,
    NEW.raw_user_meta_data->>'mobile_number',
    COALESCE(NEW.raw_user_meta_data->>'avatar_url', NEW.raw_user_meta_data->>'picture'),
    requested_role
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.prevent_profile_privilege_escalation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin() AND auth.uid() IS NOT NULL THEN
    IF NEW.role <> OLD.role THEN
      IF NOT (
        OLD.role = 'customer'
        AND NEW.role = 'seller'
        AND COALESCE(current_setting('app.allow_seller_onboarding', true), '') = 'on'
      ) THEN
        RAISE EXCEPTION 'Unauthorized: You cannot change your own role.';
      END IF;
    END IF;
    IF NEW.status <> OLD.status THEN
      RAISE EXCEPTION 'Unauthorized: You cannot modify your account status.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.activate_seller_onboarding()
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  PERFORM set_config('app.allow_seller_onboarding', 'on', true);

  UPDATE public.profiles
  SET role = 'seller'
  WHERE id = auth.uid() AND role = 'customer' AND status = 'active';
END;
$$;

CREATE OR REPLACE FUNCTION public.delete_own_customer_account()
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_role TEXT;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  SELECT role INTO v_role FROM public.profiles WHERE id = v_uid;
  IF v_role IS DISTINCT FROM 'customer' THEN
    RAISE EXCEPTION 'Only customer accounts can be deleted from Profile & Settings.';
  END IF;

  DELETE FROM auth.users WHERE id = v_uid;
END;
$$;

GRANT EXECUTE ON FUNCTION
  public.activate_seller_onboarding(),
  public.delete_own_customer_account()
TO authenticated;
