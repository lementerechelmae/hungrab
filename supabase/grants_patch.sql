-- ============================================================================
-- HUNGRAB — PERMISSIONS & VIEW INVOKER SECURITY PATCH
-- Run once in Supabase SQL Editor if initial schema lacked explicit role grants
-- ============================================================================

ALTER VIEW public.marketplace_products_view SET (security_invoker = true);
ALTER VIEW public.seller_dashboard_summary SET (security_invoker = true);
ALTER VIEW public.admin_dashboard_summary SET (security_invoker = true);

GRANT USAGE ON SCHEMA public TO anon, authenticated;

GRANT SELECT ON
  public.categories,
  public.businesses,
  public.business_categories,
  public.products,
  public.product_categories,
  public.product_images,
  public.product_variations,
  public.promotions,
  public.reviews,
  public.announcements,
  public.marketplace_products_view
TO anon, authenticated;

GRANT SELECT, UPDATE ON public.profiles TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON
  public.addresses,
  public.businesses,
  public.business_categories,
  public.products,
  public.product_categories,
  public.product_images,
  public.product_variations,
  public.promotions,
  public.categories,
  public.announcements,
  public.reviews,
  public.favorites,
  public.messages
TO authenticated;

GRANT SELECT ON
  public.orders,
  public.order_items,
  public.reservations,
  public.transactions,
  public.order_status_history,
  public.audit_logs,
  public.seller_dashboard_summary,
  public.admin_dashboard_summary
TO authenticated;

GRANT SELECT, UPDATE ON public.notifications TO authenticated;

GRANT EXECUTE ON FUNCTION
  public.calculate_distance_km(DOUBLE PRECISION, DOUBLE PRECISION, DOUBLE PRECISION, DOUBLE PRECISION),
  public.is_admin(),
  public.is_active_user()
TO anon, authenticated;

GRANT EXECUTE ON FUNCTION
  public.place_order_secure(UUID, TEXT, TEXT, TIMESTAMPTZ, UUID, TEXT, DOUBLE PRECISION, DOUBLE PRECISION, TEXT, TEXT, TEXT, TEXT, INTEGER, DATE, TIME, JSONB),
  public.update_order_status_secure(UUID, TEXT, TEXT),
  public.confirm_cash_payment_secure(UUID, TEXT, TEXT),
  public.admin_review_business(UUID, TEXT, TEXT),
  public.admin_moderate_product(UUID, TEXT, TEXT),
  public.admin_set_user_status(UUID, TEXT, TEXT)
TO authenticated;

CREATE OR REPLACE FUNCTION public.guard_business_admin_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin() AND auth.uid() IS NOT NULL THEN
    IF (NEW.approval_status <> OLD.approval_status AND NOT (OLD.approval_status = 'rejected' AND NEW.approval_status = 'pending'))
       OR NEW.reviewed_by IS DISTINCT FROM OLD.reviewed_by THEN
      RAISE EXCEPTION 'Unauthorized: Only administrators can approve, reject, or suspend businesses.';
    END IF;
    IF OLD.store_status = 'suspended' AND NEW.store_status <> 'suspended' THEN
      RAISE EXCEPTION 'Unauthorized: Only administrators can unsuspend a business.';
    END IF;
    IF NEW.store_status = 'suspended' AND OLD.store_status <> 'suspended' THEN
      RAISE EXCEPTION 'Unauthorized: Only administrators can suspend a business.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
