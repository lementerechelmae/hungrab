-- ============================================================================
-- HUNGRAB — ALL-IN-ONE DATABASE, RLS, RPC & REALTIME FIX PATCH
-- Paste and run ONCE in Supabase Dashboard -> SQL Editor -> Run.
-- Fixes:
--   1. public.delete_own_account() + public.delete_own_customer_account() + public.delete_own_store()
--   2. public.submit_seller_reregistration_request(p_note) + seller store re-approval
--   3. Customer visibility of approved Seller/Owner profiles & Storefront details
--   4. Seller visibility of Customer profiles & delivery addresses ONLY for orders/reservations in their own store
--   5. Non-recursive Products/Categories/Images/Variations RLS + Storage MIME support ('image/jpg', etc.)
--   6. Supabase Realtime publication for public.messages & public.notifications
--   7. Immediate PostgREST schema cache reload (NOTIFY pgrst, 'reload schema')
-- ============================================================================

-- 1. Profile columns for suspension & seller re-registration appeals
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS suspension_reason TEXT,
  ADD COLUMN IF NOT EXISTS re_registration_requested BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS re_registration_note TEXT,
  ADD COLUMN IF NOT EXISTS re_registration_requested_at TIMESTAMPTZ;

-- 2. Clean Cascading / Nullable FKs so Customers & Sellers can delete their Store or Account cleanly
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

-- 3. SECURITY DEFINER RLS Helpers
CREATE OR REPLACE FUNCTION public.is_business_owner(p_business_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.businesses WHERE id = p_business_id AND owner_id = auth.uid());
$$;

CREATE OR REPLACE FUNCTION public.is_approved_business_owner(p_business_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.businesses
    WHERE id = p_business_id AND owner_id = auth.uid() AND approval_status = 'approved'
  );
$$;

CREATE OR REPLACE FUNCTION public.is_public_business(p_business_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.businesses
    WHERE id = p_business_id AND approval_status = 'approved' AND store_status IN ('open', 'closed')
  );
$$;

CREATE OR REPLACE FUNCTION public.is_public_business_owner(p_owner_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.businesses
    WHERE owner_id = p_owner_id
      AND (
        (approval_status = 'approved' AND store_status IN ('open', 'closed'))
        OR EXISTS (
          SELECT 1 FROM public.orders o
          WHERE o.business_id = businesses.id AND o.customer_id = auth.uid()
        )
        OR EXISTS (
          SELECT 1 FROM public.reservations r
          WHERE r.business_id = businesses.id AND r.customer_id = auth.uid()
        )
      )
  );
$$;

CREATE OR REPLACE FUNCTION public.has_ordered_from_business(p_business_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT auth.uid() IS NOT NULL AND (
    EXISTS (SELECT 1 FROM public.orders WHERE business_id = p_business_id AND customer_id = auth.uid())
    OR EXISTS (SELECT 1 FROM public.reservations WHERE business_id = p_business_id AND customer_id = auth.uid())
  );
$$;

-- Seller can view profile details ONLY of customers who ordered or reserved at their store
CREATE OR REPLACE FUNCTION public.is_seller_of_customer(p_customer_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT auth.uid() IS NOT NULL AND (
    EXISTS (
      SELECT 1 FROM public.orders o
      JOIN public.businesses b ON b.id = o.business_id
      WHERE o.customer_id = p_customer_id AND b.owner_id = auth.uid()
    )
    OR EXISTS (
      SELECT 1 FROM public.reservations r
      JOIN public.businesses b ON b.id = r.business_id
      WHERE r.customer_id = p_customer_id AND b.owner_id = auth.uid()
    )
  );
$$;

-- Seller can view delivery address row ONLY when attached to an order placed at their store
CREATE OR REPLACE FUNCTION public.is_seller_delivery_address(p_address_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT auth.uid() IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.orders o
    JOIN public.businesses b ON b.id = o.business_id
    WHERE o.address_id = p_address_id AND b.owner_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION public.is_product_owner(p_product_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.products p
    JOIN public.businesses b ON b.id = p.business_id
    WHERE p.id = p_product_id AND b.owner_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION public.can_access_order(p_order_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.orders o
    LEFT JOIN public.businesses b ON b.id = o.business_id
    WHERE o.id = p_order_id AND (o.customer_id = auth.uid() OR b.owner_id = auth.uid() OR public.is_admin())
  );
$$;

-- 4. Updated Profiles, Addresses, Businesses, Products & Order Policies
DROP POLICY IF EXISTS "Profiles viewable by owner, admin, or order seller" ON public.profiles;
CREATE POLICY "Profiles viewable by owner, admin, or order seller"
ON public.profiles FOR SELECT
USING (
  auth.uid() = id
  OR public.is_admin()
  OR public.is_seller_of_customer(id)
  OR public.is_public_business_owner(id)
);

DROP POLICY IF EXISTS "Users manage own addresses or admin" ON public.addresses;
CREATE POLICY "Users manage own addresses or admin"
ON public.addresses FOR ALL
USING (auth.uid() = user_id OR public.is_admin())
WITH CHECK (auth.uid() = user_id OR public.is_admin());

DROP POLICY IF EXISTS "Sellers read customer delivery addresses for store orders" ON public.addresses;
CREATE POLICY "Sellers read customer delivery addresses for store orders"
ON public.addresses FOR SELECT
USING (public.is_seller_delivery_address(id));

DROP POLICY IF EXISTS "Public views approved storefronts; owner & admin view own/all" ON public.businesses;
CREATE POLICY "Public views approved storefronts; owner & admin view own/all"
ON public.businesses FOR SELECT
USING (
  (approval_status = 'approved' AND store_status IN ('open', 'closed'))
  OR owner_id = auth.uid()
  OR public.is_admin()
  OR public.has_ordered_from_business(id)
);

DROP POLICY IF EXISTS "Admin deletes business" ON public.businesses;
DROP POLICY IF EXISTS "Owner or admin deletes business" ON public.businesses;
CREATE POLICY "Owner or admin deletes business"
ON public.businesses FOR DELETE
USING (owner_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "Public views active marketplace products; owner & admin view all" ON public.products;
CREATE POLICY "Public views active marketplace products; owner & admin view all"
ON public.products FOR SELECT
USING (
  (availability_status IN ('AVAILABLE', 'UNAVAILABLE', 'SOLD_OUT') AND public.is_public_business(business_id))
  OR public.is_business_owner(business_id)
  OR public.is_admin()
);

DROP POLICY IF EXISTS "Approved seller inserts own products" ON public.products;
CREATE POLICY "Approved seller inserts own products"
ON public.products FOR INSERT
WITH CHECK (
  availability_status <> 'ADMIN_SUSPENDED'
  AND public.is_approved_business_owner(business_id)
);

DROP POLICY IF EXISTS "Seller or admin updates products" ON public.products;
CREATE POLICY "Seller or admin updates products"
ON public.products FOR UPDATE
USING ((public.is_business_owner(business_id) AND public.is_active_user()) OR public.is_admin())
WITH CHECK ((public.is_business_owner(business_id) AND public.is_active_user()) OR public.is_admin());

DROP POLICY IF EXISTS "Seller or admin deletes products" ON public.products;
CREATE POLICY "Seller or admin deletes products"
ON public.products FOR DELETE
USING ((public.is_business_owner(business_id) AND public.is_active_user()) OR public.is_admin());

DROP POLICY IF EXISTS "Seller or admin manages product categories" ON public.product_categories;
CREATE POLICY "Seller or admin manages product categories"
ON public.product_categories FOR ALL
USING (public.is_product_owner(product_id) OR public.is_admin())
WITH CHECK (public.is_product_owner(product_id) OR public.is_admin());

DROP POLICY IF EXISTS "Seller or admin manages product images" ON public.product_images;
CREATE POLICY "Seller or admin manages product images"
ON public.product_images FOR ALL
USING (public.is_product_owner(product_id) OR public.is_admin())
WITH CHECK (public.is_product_owner(product_id) OR public.is_admin());

DROP POLICY IF EXISTS "Seller or admin manages product variations" ON public.product_variations;
CREATE POLICY "Seller or admin manages product variations"
ON public.product_variations FOR ALL
USING (public.is_product_owner(product_id) OR public.is_admin())
WITH CHECK (public.is_product_owner(product_id) OR public.is_admin());

-- 5. Storage Buckets & MIME Types (include image/jpg for older Windows/Android pickers)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  ('product-images', 'product-images', true, 5242880, ARRAY['image/jpeg', 'image/jpg', 'image/png', 'image/webp']),
  ('business-images', 'business-images', true, 5242880, ARRAY['image/jpeg', 'image/jpg', 'image/png', 'image/webp']),
  ('customer-order-photos', 'customer-order-photos', true, 5242880, ARRAY['image/jpeg', 'image/jpg', 'image/png', 'image/webp']),
  ('avatars', 'avatars', true, 3145728, ARRAY['image/jpeg', 'image/jpg', 'image/png', 'image/webp'])
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- 6. Guard Triggers & Self-Delete / Re-Registration RPCs
CREATE OR REPLACE FUNCTION public.prevent_profile_privilege_escalation()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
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
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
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

CREATE OR REPLACE FUNCTION public.guard_business_admin_fields()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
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

CREATE OR REPLACE FUNCTION public.submit_seller_reregistration_request(p_note TEXT DEFAULT NULL)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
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

CREATE OR REPLACE FUNCTION public.delete_own_store()
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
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

CREATE OR REPLACE FUNCTION public.delete_own_account()
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, auth AS $$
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
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, auth AS $$
BEGIN
  PERFORM public.delete_own_account();
END;
$$;

-- 6B. Ensure order message RLS + Notify the other participant (Customer or Seller) when a message is sent
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Participants read order messages" ON public.messages;
CREATE POLICY "Participants read order messages"
ON public.messages FOR SELECT
USING (public.can_access_order(order_id));

DROP POLICY IF EXISTS "Participants send order messages" ON public.messages;
CREATE POLICY "Participants send order messages"
ON public.messages FOR INSERT
WITH CHECK (sender_id = auth.uid() AND public.can_access_order(order_id));

GRANT SELECT, INSERT ON public.messages TO authenticated;

CREATE OR REPLACE FUNCTION public.notify_on_order_message()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_order RECORD;
  v_sender_name TEXT;
  v_recipient_id UUID;
BEGIN
  SELECT o.id, o.order_number, o.customer_id, b.owner_id, b.name AS business_name
  INTO v_order
  FROM public.orders o
  LEFT JOIN public.businesses b ON b.id = o.business_id
  WHERE o.id = NEW.order_id;

  IF NOT FOUND THEN
    RETURN NEW;
  END IF;

  IF NEW.sender_id = v_order.customer_id THEN
    v_recipient_id := v_order.owner_id;
  ELSE
    v_recipient_id := v_order.customer_id;
  END IF;

  IF v_recipient_id IS NULL OR v_recipient_id = NEW.sender_id THEN
    RETURN NEW;
  END IF;

  SELECT full_name INTO v_sender_name FROM public.profiles WHERE id = NEW.sender_id;

  BEGIN
    INSERT INTO public.notifications (user_id, title, message, type, related_id)
    VALUES (
      v_recipient_id,
      format('New message on Order %s', COALESCE(v_order.order_number, '')),
      format('%s sent a message%s: "%s"',
        COALESCE(v_sender_name, 'Someone'),
        CASE WHEN v_order.business_name IS NOT NULL THEN ' (' || v_order.business_name || ')' ELSE '' END,
        LEFT(NEW.content, 140)
      ),
      'system',
      NEW.order_id
    );
  EXCEPTION WHEN OTHERS THEN
    NULL;
  END;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_on_order_message ON public.messages;
CREATE TRIGGER trg_notify_on_order_message
AFTER INSERT ON public.messages
FOR EACH ROW EXECUTE FUNCTION public.notify_on_order_message();

-- 6C. Notify active Admins whenever a new store is submitted or resubmitted for approval
CREATE OR REPLACE FUNCTION public.notify_admins_on_store_pending()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_owner RECORD;
  v_admin RECORD;
  v_should_notify BOOLEAN := FALSE;
BEGIN
  IF TG_OP = 'INSERT' AND NEW.approval_status = 'pending' THEN
    v_should_notify := TRUE;
  ELSIF TG_OP = 'UPDATE' AND NEW.approval_status = 'pending' AND OLD.approval_status IS DISTINCT FROM 'pending' THEN
    v_should_notify := TRUE;
  END IF;

  IF NOT v_should_notify THEN
    RETURN NEW;
  END IF;

  SELECT full_name, email INTO v_owner FROM public.profiles WHERE id = NEW.owner_id;

  FOR v_admin IN
    SELECT id FROM public.profiles WHERE role = 'admin' AND status = 'active'
  LOOP
    BEGIN
      INSERT INTO public.notifications (user_id, title, message, type, related_id)
      VALUES (
        v_admin.id,
        'New Store Pending Approval',
        format('%s (%s) submitted store "%s" in %s for administrator approval.',
          COALESCE(v_owner.full_name, 'A seller'),
          COALESCE(v_owner.email, 'seller'),
          NEW.name,
          COALESCE(NEW.city_municipality, 'the marketplace')
        ),
        'seller_status',
        NEW.id
      );
    EXCEPTION WHEN OTHERS THEN
      NULL;
    END;
  END LOOP;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_admins_on_store_pending ON public.businesses;
CREATE TRIGGER trg_notify_admins_on_store_pending
AFTER INSERT OR UPDATE ON public.businesses
FOR EACH ROW EXECUTE FUNCTION public.notify_admins_on_store_pending();

-- 6D. Notify Seller when a Customer posts a new store/product review
CREATE OR REPLACE FUNCTION public.notify_seller_on_review()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_biz RECORD;
BEGIN
  SELECT owner_id, name INTO v_biz FROM public.businesses WHERE id = NEW.business_id;
  IF NOT FOUND OR v_biz.owner_id IS NULL THEN
    RETURN NEW;
  END IF;

  BEGIN
    INSERT INTO public.notifications (user_id, title, message, type, related_id)
    VALUES (
      v_biz.owner_id,
      format('New %s-Star Store Review', NEW.business_rating),
      format('%s reviewed "%s": "%s"',
        COALESCE(NEW.reviewer_name, 'A customer'),
        v_biz.name,
        LEFT(COALESCE(NEW.comment, ''), 140)
      ),
      'system',
      NEW.business_id
    );
  EXCEPTION WHEN OTHERS THEN
    NULL;
  END;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_seller_on_review ON public.reviews;
CREATE TRIGGER trg_notify_seller_on_review
AFTER INSERT ON public.reviews
FOR EACH ROW EXECUTE FUNCTION public.notify_seller_on_review();

-- 7. Realtime Publication for Live Chat & Notifications
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.messages;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- 8. Explicit Grants & Instant Schema Cache Reload
GRANT EXECUTE ON FUNCTION
  public.is_business_owner(UUID),
  public.is_approved_business_owner(UUID),
  public.is_public_business(UUID),
  public.is_public_business_owner(UUID),
  public.has_ordered_from_business(UUID),
  public.is_seller_of_customer(UUID),
  public.is_seller_delivery_address(UUID),
  public.is_product_owner(UUID),
  public.can_access_order(UUID)
TO anon, authenticated;

GRANT EXECUTE ON FUNCTION
  public.activate_seller_onboarding(),
  public.submit_seller_reregistration_request(TEXT),
  public.delete_own_store(),
  public.delete_own_account(),
  public.delete_own_customer_account()
TO authenticated;

NOTIFY pgrst, 'reload schema';
