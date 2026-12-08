-- ============================================================================
-- HUNGRAB — RLS RECURSION FIX PATCH (Run once in Supabase SQL Editor)
-- Replaces cross-table RLS subqueries with SECURITY DEFINER helper functions
-- ============================================================================

CREATE OR REPLACE FUNCTION public.is_business_owner(p_business_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.businesses WHERE id = p_business_id AND owner_id = auth.uid());
$$;

CREATE OR REPLACE FUNCTION public.is_approved_business_owner(p_business_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.businesses WHERE id = p_business_id AND owner_id = auth.uid() AND approval_status = 'approved');
$$;

CREATE OR REPLACE FUNCTION public.is_public_business(p_business_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.businesses WHERE id = p_business_id AND approval_status = 'approved' AND store_status IN ('open', 'closed'));
$$;

CREATE OR REPLACE FUNCTION public.has_ordered_from_business(p_business_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT auth.uid() IS NOT NULL AND EXISTS (SELECT 1 FROM public.orders WHERE business_id = p_business_id AND customer_id = auth.uid());
$$;

CREATE OR REPLACE FUNCTION public.is_seller_of_customer(p_customer_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT auth.uid() IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.orders o JOIN public.businesses b ON b.id = o.business_id
    WHERE o.customer_id = p_customer_id AND b.owner_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION public.is_product_owner(p_product_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.products p JOIN public.businesses b ON b.id = p.business_id
    WHERE p.id = p_product_id AND b.owner_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION public.can_access_order(p_order_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.orders o LEFT JOIN public.businesses b ON b.id = o.business_id
    WHERE o.id = p_order_id AND (o.customer_id = auth.uid() OR b.owner_id = auth.uid() OR public.is_admin())
  );
$$;

GRANT EXECUTE ON FUNCTION
  public.is_business_owner(UUID),
  public.is_approved_business_owner(UUID),
  public.is_public_business(UUID),
  public.has_ordered_from_business(UUID),
  public.is_seller_of_customer(UUID),
  public.is_product_owner(UUID),
  public.can_access_order(UUID)
TO anon, authenticated;

-- Drop & recreate affected policies cleanly
DROP POLICY IF EXISTS "Profiles viewable by owner, admin, or order seller" ON public.profiles;
CREATE POLICY "Profiles viewable by owner, admin, or order seller"
ON public.profiles FOR SELECT
USING (auth.uid() = id OR public.is_admin() OR public.is_seller_of_customer(id));

DROP POLICY IF EXISTS "Public views approved storefronts; owner & admin view own/all" ON public.businesses;
CREATE POLICY "Public views approved storefronts; owner & admin view own/all"
ON public.businesses FOR SELECT
USING ((approval_status = 'approved' AND store_status IN ('open', 'closed')) OR owner_id = auth.uid() OR public.is_admin() OR public.has_ordered_from_business(id));

DROP POLICY IF EXISTS "Business owner or admin manages business categories" ON public.business_categories;
CREATE POLICY "Business owner or admin manages business categories"
ON public.business_categories FOR ALL
USING (public.is_business_owner(business_id) OR public.is_admin())
WITH CHECK (public.is_business_owner(business_id) OR public.is_admin());

DROP POLICY IF EXISTS "Public views active marketplace products; owner & admin view all" ON public.products;
CREATE POLICY "Public views active marketplace products; owner & admin view all"
ON public.products FOR SELECT
USING ((availability_status IN ('AVAILABLE', 'UNAVAILABLE', 'SOLD_OUT') AND public.is_public_business(business_id)) OR public.is_business_owner(business_id) OR public.is_admin());

DROP POLICY IF EXISTS "Approved seller inserts own products" ON public.products;
CREATE POLICY "Approved seller inserts own products"
ON public.products FOR INSERT
WITH CHECK (availability_status <> 'ADMIN_SUSPENDED' AND public.is_approved_business_owner(business_id));

DROP POLICY IF EXISTS "Seller or admin updates products" ON public.products;
CREATE POLICY "Seller or admin updates products"
ON public.products FOR UPDATE
USING (public.is_business_owner(business_id) OR public.is_admin())
WITH CHECK (public.is_business_owner(business_id) OR public.is_admin());

DROP POLICY IF EXISTS "Seller or admin deletes products" ON public.products;
CREATE POLICY "Seller or admin deletes products"
ON public.products FOR DELETE
USING (public.is_business_owner(business_id) OR public.is_admin());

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

DROP POLICY IF EXISTS "Active promotions readable" ON public.promotions;
CREATE POLICY "Active promotions readable"
ON public.promotions FOR SELECT
USING (is_active = TRUE OR public.is_admin() OR (business_id IS NOT NULL AND public.is_business_owner(business_id)));

DROP POLICY IF EXISTS "Seller or admin manages promotions" ON public.promotions;
CREATE POLICY "Seller or admin manages promotions"
ON public.promotions FOR ALL
USING (public.is_admin() OR (business_id IS NOT NULL AND public.is_business_owner(business_id)))
WITH CHECK (public.is_admin() OR (business_id IS NOT NULL AND public.is_business_owner(business_id)));

DROP POLICY IF EXISTS "Participants and admin read orders" ON public.orders;
CREATE POLICY "Participants and admin read orders"
ON public.orders FOR SELECT
USING (customer_id = auth.uid() OR public.is_business_owner(business_id) OR public.is_admin());

DROP POLICY IF EXISTS "Participants and admin read order items" ON public.order_items;
CREATE POLICY "Participants and admin read order items"
ON public.order_items FOR SELECT
USING (public.can_access_order(order_id));

DROP POLICY IF EXISTS "Participants and admin read reservations" ON public.reservations;
CREATE POLICY "Participants and admin read reservations"
ON public.reservations FOR SELECT
USING (customer_id = auth.uid() OR public.is_business_owner(business_id) OR public.is_admin());

DROP POLICY IF EXISTS "Participants and admin read transactions" ON public.transactions;
CREATE POLICY "Participants and admin read transactions"
ON public.transactions FOR SELECT
USING (customer_id = auth.uid() OR public.is_business_owner(business_id) OR public.is_admin());

DROP POLICY IF EXISTS "Participants and admin read status history" ON public.order_status_history;
CREATE POLICY "Participants and admin read status history"
ON public.order_status_history FOR SELECT
USING (public.can_access_order(order_id));

DROP POLICY IF EXISTS "Participants read order messages" ON public.messages;
CREATE POLICY "Participants read order messages"
ON public.messages FOR SELECT
USING (public.can_access_order(order_id));

DROP POLICY IF EXISTS "Participants send order messages" ON public.messages;
CREATE POLICY "Participants send order messages"
ON public.messages FOR INSERT
WITH CHECK (sender_id = auth.uid() AND public.can_access_order(order_id));
