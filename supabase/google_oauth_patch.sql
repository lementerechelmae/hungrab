-- ============================================================================
-- HUNGRAB — GOOGLE OAUTH PROFILE & SELLER ONBOARDING PATCH
-- Run once in Supabase SQL Editor to support Google Sign-In / Sign-Up
-- ============================================================================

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

GRANT EXECUTE ON FUNCTION public.activate_seller_onboarding() TO authenticated;
