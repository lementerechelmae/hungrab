-- ============================================================================
-- HUNGRAB — CUMULATIVE V2 & V3 FEATURES SQL PATCH
-- Run once in Supabase SQL Editor:
-- 1) Supports Customer & Seller Self-Account Deletion and Seller Store Deletion
--    (while preserving historical order invoices cleanly via ON DELETE SET NULL)
-- 2) Supports Suspended Seller Re-Registration Appeals & Admin Notifications
-- 3) Allows Rejected/Suspended Stores to submit Re-Approval Requests
-- 4) Supports Google OAuth Seller Onboarding & Google Avatar Sync
-- ============================================================================

-- 1. Profile columns for suspension details & seller re-registration appeals
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS suspension_reason TEXT,
  ADD COLUMN IF NOT EXISTS re_registration_requested BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS re_registration_note TEXT,
  ADD COLUMN IF NOT EXISTS re_registration_requested_at TIMESTAMPTZ;

-- 2. Cascading / Nullable FKs so Customers and Sellers can delete their Store or Account cleanly
ALTER TABLE public.businesses DROP CONSTRAINT IF EXISTS businesses_owner_id_fkey;
ALTER TABLE public.businesses
  ADD CONSTRAINT businesses_owner_id_fkey
  FOREIGN KEY (owner_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

ALTER TABLE public.orders ALTER COLUMN customer_id DROP NOT NULL;
ALTER TABLE public.orders DROP CONSTRAINT IF EXISTS orders_customer_id_fkey;
ALTER TABLE public.orders
  ADD CONSTRAINT orders_customer_id_fkey
  FOREIGN KEY (customer_id) REFERENCES public.profiles(id) ON DELETE SET NULL;

ALTER TABLE public.orders ALTER COLUMN business_id DROP NOT NULL;
ALTER TABLE public.orders DROP CONSTRAINT IF EXISTS orders_business_id_fkey;
ALTER TABLE public.orders
  ADD CONSTRAINT orders_business_id_fkey
  FOREIGN KEY (business_id) REFERENCES public.businesses(id) ON DELETE SET NULL;

ALTER TABLE public.reservations ALTER COLUMN customer_id DROP NOT NULL;
ALTER TABLE public.reservations DROP CONSTRAINT IF EXISTS reservations_customer_id_fkey;
ALTER TABLE public.reservations
  ADD CONSTRAINT reservations_customer_id_fkey
  FOREIGN KEY (customer_id) REFERENCES public.profiles(id) ON DELETE SET NULL;

ALTER TABLE public.reservations ALTER COLUMN business_id DROP NOT NULL;
ALTER TABLE public.reservations DROP CONSTRAINT IF EXISTS reservations_business_id_fkey;
ALTER TABLE public.reservations
  ADD CONSTRAINT reservations_business_id_fkey
  FOREIGN KEY (business_id) REFERENCES public.businesses(id) ON DELETE SET NULL;

ALTER TABLE public.transactions ALTER COLUMN customer_id DROP NOT NULL;
ALTER TABLE public.transactions DROP CONSTRAINT IF EXISTS transactions_customer_id_fkey;
ALTER TABLE public.transactions
  ADD CONSTRAINT transactions_customer_id_fkey
  FOREIGN KEY (customer_id) REFERENCES public.profiles(id) ON DELETE SET NULL;

ALTER TABLE public.transactions ALTER COLUMN business_id DROP NOT NULL;
ALTER TABLE public.transactions DROP CONSTRAINT IF EXISTS transactions_business_id_fkey;
ALTER TABLE public.transactions
  ADD CONSTRAINT transactions_business_id_fkey
  FOREIGN KEY (business_id) REFERENCES public.businesses(id) ON DELETE SET NULL;

-- 3. Ensure Google OAuth profile names & avatars sync on creation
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

-- 4. Guard Business Admin Fields (allow rejected/suspended businesses to resubmit for review)
CREATE OR REPLACE FUNCTION public.guard_business_admin_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin() AND auth.uid() IS NOT NULL THEN
    IF (NEW.approval_status <> OLD.approval_status AND NOT (OLD.approval_status IN ('rejected', 'suspended') AND NEW.approval_status = 'pending'))
       OR NEW.reviewed_by IS DISTINCT FROM OLD.reviewed_by THEN
      RAISE EXCEPTION 'Unauthorized: Only administrators can approve, reject, or suspend businesses.';
    END IF;
    IF OLD.store_status = 'suspended' AND NEW.store_status <> 'suspended' THEN
      IF NOT (OLD.approval_status = 'suspended' AND NEW.approval_status = 'pending' AND NEW.store_status = 'open') THEN
        RAISE EXCEPTION 'Unauthorized: Only administrators can unsuspend a business.';
      END IF;
    END IF;
    IF NEW.store_status = 'suspended' AND OLD.store_status <> 'suspended' THEN
      RAISE EXCEPTION 'Unauthorized: Only administrators can suspend a business.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

-- 5. Update Admin Suspend / Reactivate User RPC with reason + appeal reset + notifications
CREATE OR REPLACE FUNCTION public.admin_set_user_status(
  p_user_id UUID,
  p_status TEXT,
  p_reason TEXT DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin_id UUID := auth.uid();
  v_profile RECORD;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Administrator privileges required.';
  END IF;

  IF p_user_id = v_admin_id THEN
    RAISE EXCEPTION 'Administrators cannot suspend their own account.';
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = p_user_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'User profile not found.';
  END IF;

  UPDATE public.profiles
  SET
    status = p_status,
    suspension_reason = CASE WHEN p_status = 'suspended' THEN p_reason ELSE NULL END,
    re_registration_requested = CASE WHEN p_status = 'active' THEN FALSE ELSE re_registration_requested END,
    re_registration_note = CASE WHEN p_status = 'active' THEN NULL ELSE re_registration_note END,
    re_registration_requested_at = CASE WHEN p_status = 'active' THEN NULL ELSE re_registration_requested_at END
  WHERE id = p_user_id;

  INSERT INTO public.notifications (user_id, title, message, type, related_id)
  VALUES (
    p_user_id,
    CASE WHEN p_status = 'active' THEN 'Account Reactivated' ELSE 'Account Suspended' END,
    CASE WHEN p_status = 'active'
      THEN 'Your HunGrab account has been reactivated by an administrator.'
      ELSE format('Your HunGrab account has been suspended.%s', CASE WHEN p_reason IS NOT NULL THEN ' Reason: ' || p_reason ELSE '' END)
    END,
    'system',
    p_user_id
  );

  INSERT INTO public.audit_logs (admin_id, action, entity_type, entity_id, details)
  VALUES (
    v_admin_id,
    'user_' || p_status,
    'profile',
    p_user_id,
    jsonb_build_object('email', v_profile.email, 'role', v_profile.role, 'reason', p_reason)
  );
END;
$$;

-- 6. Seller Re-Registration Appeal RPC
CREATE OR REPLACE FUNCTION public.submit_seller_reregistration_request(p_note TEXT DEFAULT NULL)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_profile RECORD;
  v_admin RECORD;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = v_uid;
  IF NOT FOUND OR v_profile.role <> 'seller' THEN
    RAISE EXCEPTION 'Only seller accounts can submit seller re-registration requests.';
  END IF;

  UPDATE public.profiles
  SET
    re_registration_requested = TRUE,
    re_registration_note = NULLIF(TRIM(COALESCE(p_note, '')), ''),
    re_registration_requested_at = NOW()
  WHERE id = v_uid;

  FOR v_admin IN
    SELECT id FROM public.profiles WHERE role = 'admin' AND status = 'active'
  LOOP
    INSERT INTO public.notifications (user_id, title, message, type, related_id)
    VALUES (
      v_admin.id,
      'Seller Re-Registration Request',
      format('%s (%s) requested seller account reactivation%s.', v_profile.full_name, v_profile.email,
        CASE WHEN NULLIF(TRIM(COALESCE(p_note, '')), '') IS NOT NULL THEN ': "' || TRIM(p_note) || '"' ELSE '' END
      ),
      'seller_status',
      v_uid
    );
  END LOOP;
END;
$$;

-- 7. Seller Store/Shop Deletion RPC (keeps seller account intact)
CREATE OR REPLACE FUNCTION public.delete_own_store()
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_role TEXT;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  SELECT role INTO v_role FROM public.profiles WHERE id = v_uid;
  IF v_role IS DISTINCT FROM 'seller' THEN
    RAISE EXCEPTION 'Only sellers can delete their store.';
  END IF;

  DELETE FROM public.businesses WHERE owner_id = v_uid;
END;
$$;

-- 8. Unified Customer & Seller Account Self-Deletion RPC (blocks admin self-delete)
CREATE OR REPLACE FUNCTION public.delete_own_account()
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
  IF v_role NOT IN ('customer', 'seller') THEN
    RAISE EXCEPTION 'Only customer and seller accounts can self-delete.';
  END IF;

  IF v_role = 'seller' THEN
    DELETE FROM public.businesses WHERE owner_id = v_uid;
  END IF;

  DELETE FROM public.notifications WHERE user_id = v_uid;
  DELETE FROM auth.users WHERE id = v_uid;
END;
$$;

CREATE OR REPLACE FUNCTION public.delete_own_customer_account()
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
BEGIN
  PERFORM public.delete_own_account();
END;
$$;

-- 9. Tighten product RLS mutations for active sellers only
DROP POLICY IF EXISTS "Seller or admin updates products" ON public.products;
CREATE POLICY "Seller or admin updates products"
ON public.products FOR UPDATE
USING ((public.is_business_owner(business_id) AND public.is_active_user()) OR public.is_admin())
WITH CHECK ((public.is_business_owner(business_id) AND public.is_active_user()) OR public.is_admin());

DROP POLICY IF EXISTS "Seller or admin deletes products" ON public.products;
CREATE POLICY "Seller or admin deletes products"
ON public.products FOR DELETE
USING ((public.is_business_owner(business_id) AND public.is_active_user()) OR public.is_admin());

GRANT EXECUTE ON FUNCTION
  public.activate_seller_onboarding(),
  public.submit_seller_reregistration_request(TEXT),
  public.delete_own_store(),
  public.delete_own_account(),
  public.delete_own_customer_account()
TO authenticated;

NOTIFY pgrst, 'reload schema';
