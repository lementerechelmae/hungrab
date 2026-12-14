-- ============================================================================
-- HUNGRAB (HUNGRY GRAB) — COMPLETE POSTGRESQL DATABASE SCHEMA & RLS SCRIPT
-- Normalized to Third Normal Form (3NF) for Supabase PostgreSQL
-- ============================================================================

-- Enable required extensions
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================================
-- 1. CORE TABLES
-- ============================================================================

-- 1.1 Profiles (1:1 extension of auth.users)
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  mobile_number TEXT,
  role TEXT NOT NULL DEFAULT 'customer' CHECK (role IN ('customer', 'seller', 'admin')),
  avatar_url TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended')),
  suspension_reason TEXT,
  re_registration_requested BOOLEAN NOT NULL DEFAULT FALSE,
  re_registration_note TEXT,
  re_registration_requested_at TIMESTAMPTZ,
  default_lat DOUBLE PRECISION CHECK (default_lat IS NULL OR (default_lat BETWEEN -90 AND 90)),
  default_lng DOUBLE PRECISION CHECK (default_lng IS NULL OR (default_lng BETWEEN -180 AND 180)),
  default_location_label TEXT,
  preferred_range_km NUMERIC(5,2) NOT NULL DEFAULT 10.00 CHECK (preferred_range_km > 0 AND preferred_range_km <= 100),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 1.2 Delivery Addresses (1:N with profiles, pinned via interactive map)
CREATE TABLE IF NOT EXISTS public.addresses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  label TEXT NOT NULL DEFAULT 'Home',
  recipient_name TEXT,
  contact_number TEXT,
  complete_address TEXT NOT NULL,
  house_building TEXT,
  street TEXT,
  barangay TEXT NOT NULL,
  city_municipality TEXT NOT NULL,
  province TEXT NOT NULL,
  postal_code TEXT,
  delivery_instructions TEXT,
  latitude DOUBLE PRECISION NOT NULL CHECK (latitude BETWEEN -90 AND 90),
  longitude DOUBLE PRECISION NOT NULL CHECK (longitude BETWEEN -180 AND 180),
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 1.3 Master Categories (Global categories for businesses and products)
CREATE TABLE IF NOT EXISTS public.categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT UNIQUE NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  scope TEXT NOT NULL DEFAULT 'both' CHECK (scope IN ('business', 'product', 'both')),
  icon_name TEXT,
  image_url TEXT,
  display_order INTEGER NOT NULL DEFAULT 0,
  is_archived BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 1.4 Businesses / Storefronts
CREATE TABLE IF NOT EXISTS public.businesses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  description TEXT NOT NULL,
  logo_url TEXT,
  cover_url TEXT,
  contact_email TEXT,
  contact_phone TEXT NOT NULL,
  address_line TEXT NOT NULL,
  barangay TEXT,
  city_municipality TEXT NOT NULL,
  province TEXT NOT NULL,
  latitude DOUBLE PRECISION NOT NULL CHECK (latitude BETWEEN -90 AND 90),
  longitude DOUBLE PRECISION NOT NULL CHECK (longitude BETWEEN -180 AND 180),
  operating_days TEXT[] NOT NULL DEFAULT ARRAY['Mon','Tue','Wed','Thu','Fri','Sat','Sun'],
  opening_time TIME NOT NULL DEFAULT '08:00:00',
  closing_time TIME NOT NULL DEFAULT '21:00:00',
  delivery_fee NUMERIC(10,2) NOT NULL DEFAULT 35.00 CHECK (delivery_fee >= 0),
  delivery_radius_km NUMERIC(5,2) NOT NULL DEFAULT 15.00 CHECK (delivery_radius_km > 0 AND delivery_radius_km <= 100),
  supports_delivery BOOLEAN NOT NULL DEFAULT TRUE,
  supports_pickup BOOLEAN NOT NULL DEFAULT TRUE,
  supports_reservation BOOLEAN NOT NULL DEFAULT TRUE,
  allows_advance_order BOOLEAN NOT NULL DEFAULT TRUE,
  max_reservation_guests INTEGER NOT NULL DEFAULT 40 CHECK (max_reservation_guests > 0),
  approval_status TEXT NOT NULL DEFAULT 'pending' CHECK (approval_status IN ('pending', 'approved', 'rejected', 'suspended')),
  rejection_reason TEXT,
  store_status TEXT NOT NULL DEFAULT 'open' CHECK (store_status IN ('open', 'closed', 'temporarily_hidden', 'suspended')),
  manual_override_closed BOOLEAN NOT NULL DEFAULT FALSE,
  average_rating NUMERIC(3,2) NOT NULL DEFAULT 0.00 CHECK (average_rating >= 0 AND average_rating <= 5),
  total_reviews INTEGER NOT NULL DEFAULT 0 CHECK (total_reviews >= 0),
  reviewed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 1.5 M:N Junction: Business Categories
CREATE TABLE IF NOT EXISTS public.business_categories (
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  category_id UUID NOT NULL REFERENCES public.categories(id) ON DELETE RESTRICT,
  PRIMARY KEY (business_id, category_id)
);

-- 1.6 Products / Menu Items
CREATE TABLE IF NOT EXISTS public.products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  base_price NUMERIC(10,2) NOT NULL CHECK (base_price >= 0),
  stock_quantity INTEGER NOT NULL DEFAULT 25 CHECK (stock_quantity >= 0),
  low_stock_threshold INTEGER NOT NULL DEFAULT 5 CHECK (low_stock_threshold >= 0),
  prep_time_minutes INTEGER NOT NULL DEFAULT 15 CHECK (prep_time_minutes >= 0),
  availability_status TEXT NOT NULL DEFAULT 'UNAVAILABLE' CHECK (
    availability_status IN ('AVAILABLE', 'UNAVAILABLE', 'SOLD_OUT', 'ARCHIVED', 'ADMIN_SUSPENDED')
  ),
  admin_suspension_reason TEXT,
  is_featured BOOLEAN NOT NULL DEFAULT FALSE,
  average_rating NUMERIC(3,2) NOT NULL DEFAULT 0.00 CHECK (average_rating >= 0 AND average_rating <= 5),
  total_reviews INTEGER NOT NULL DEFAULT 0 CHECK (total_reviews >= 0),
  total_sold INTEGER NOT NULL DEFAULT 0 CHECK (total_sold >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 1.7 M:N Junction: Product Categories
CREATE TABLE IF NOT EXISTS public.product_categories (
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  category_id UUID NOT NULL REFERENCES public.categories(id) ON DELETE RESTRICT,
  PRIMARY KEY (product_id, category_id)
);

-- 1.8 Product Images (1:N with products — up to 5 images per product)
CREATE TABLE IF NOT EXISTS public.product_images (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  storage_path TEXT NOT NULL,
  image_url TEXT NOT NULL,
  display_order INTEGER NOT NULL DEFAULT 0 CHECK (display_order >= 0),
  is_primary BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 1.9 Product Variations & Add-ons
CREATE TABLE IF NOT EXISTS public.product_variations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  group_name TEXT NOT NULL,
  option_name TEXT NOT NULL,
  option_type TEXT NOT NULL DEFAULT 'variation' CHECK (option_type IN ('variation', 'addon')),
  price_delta NUMERIC(10,2) NOT NULL DEFAULT 0.00 CHECK (price_delta >= 0),
  is_required BOOLEAN NOT NULL DEFAULT FALSE,
  is_available BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 1.10 Promotions & Discount Codes
CREATE TABLE IF NOT EXISTS public.promotions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID REFERENCES public.businesses(id) ON DELETE CASCADE,
  code TEXT UNIQUE NOT NULL,
  title TEXT NOT NULL,
  description TEXT,
  discount_type TEXT NOT NULL CHECK (discount_type IN ('percentage', 'fixed')),
  discount_value NUMERIC(10,2) NOT NULL CHECK (discount_value > 0),
  min_order_amount NUMERIC(10,2) NOT NULL DEFAULT 0.00 CHECK (min_order_amount >= 0),
  starts_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 1.11 Orders
CREATE TABLE IF NOT EXISTS public.orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_number TEXT UNIQUE NOT NULL,
  customer_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  business_id UUID REFERENCES public.businesses(id) ON DELETE SET NULL,
  address_id UUID REFERENCES public.addresses(id) ON DELETE SET NULL,
  order_type TEXT NOT NULL CHECK (order_type IN ('delivery', 'pickup', 'reservation')),
  schedule_mode TEXT NOT NULL DEFAULT 'right_away' CHECK (schedule_mode IN ('right_away', 'scheduled')),
  scheduled_for TIMESTAMPTZ,
  order_status TEXT NOT NULL DEFAULT 'pending' CHECK (
    order_status IN ('pending', 'confirmed', 'preparing', 'ready_for_pickup', 'out_for_delivery', 'completed', 'cancelled', 'rejected')
  ),
  delivery_address_snapshot TEXT,
  delivery_lat DOUBLE PRECISION,
  delivery_lng DOUBLE PRECISION,
  distance_km NUMERIC(6,2),
  contact_number TEXT NOT NULL,
  order_instructions TEXT,
  customer_reference_image_url TEXT,
  promo_code TEXT,
  subtotal NUMERIC(10,2) NOT NULL CHECK (subtotal >= 0),
  delivery_fee NUMERIC(10,2) NOT NULL DEFAULT 0.00 CHECK (delivery_fee >= 0),
  discount_amount NUMERIC(10,2) NOT NULL DEFAULT 0.00 CHECK (discount_amount >= 0),
  total_amount NUMERIC(10,2) NOT NULL CHECK (total_amount >= 0),
  rejection_reason TEXT,
  cancellation_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 1.12 M:N Junction: Order Items (Historical Snapshots)
CREATE TABLE IF NOT EXISTS public.order_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  product_id UUID REFERENCES public.products(id) ON DELETE SET NULL,
  product_name_snapshot TEXT NOT NULL,
  product_image_snapshot TEXT NOT NULL,
  unit_price_snapshot NUMERIC(10,2) NOT NULL CHECK (unit_price_snapshot >= 0),
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  selected_options JSONB NOT NULL DEFAULT '[]'::jsonb,
  options_total NUMERIC(10,2) NOT NULL DEFAULT 0.00 CHECK (options_total >= 0),
  line_total NUMERIC(10,2) NOT NULL CHECK (line_total >= 0)
);

-- 1.13 Dine-In Reservations
CREATE TABLE IF NOT EXISTS public.reservations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID UNIQUE REFERENCES public.orders(id) ON DELETE CASCADE,
  customer_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  business_id UUID REFERENCES public.businesses(id) ON DELETE SET NULL,
  reservation_date DATE NOT NULL,
  reservation_time TIME NOT NULL,
  schedule_mode TEXT NOT NULL DEFAULT 'scheduled' CHECK (schedule_mode IN ('right_away', 'scheduled')),
  guest_count INTEGER NOT NULL CHECK (guest_count > 0 AND guest_count <= 50),
  special_requests TEXT,
  reservation_status TEXT NOT NULL DEFAULT 'pending' CHECK (
    reservation_status IN ('pending', 'confirmed', 'seated', 'completed', 'cancelled', 'rejected')
  ),
  rejection_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 1.14 Cash-Based Payment Transactions
CREATE TABLE IF NOT EXISTS public.transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID UNIQUE NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  customer_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  business_id UUID REFERENCES public.businesses(id) ON DELETE SET NULL,
  payment_method TEXT NOT NULL CHECK (payment_method IN ('cash_on_delivery', 'cash_on_pickup', 'cash_at_establishment')),
  amount NUMERIC(10,2) NOT NULL CHECK (amount >= 0),
  payment_status TEXT NOT NULL DEFAULT 'unpaid' CHECK (payment_status IN ('unpaid', 'paid', 'refunded')),
  confirmed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  paid_at TIMESTAMPTZ,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 1.15 Order Status History
CREATE TABLE IF NOT EXISTS public.order_status_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  status TEXT NOT NULL,
  changed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 1.16 Reviews & Ratings
CREATE TABLE IF NOT EXISTS public.reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  customer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  reviewer_name TEXT NOT NULL,
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  product_id UUID REFERENCES public.products(id) ON DELETE CASCADE,
  business_rating INTEGER NOT NULL CHECK (business_rating BETWEEN 1 AND 5),
  product_rating INTEGER CHECK (product_rating IS NULL OR (product_rating BETWEEN 1 AND 5)),
  comment TEXT NOT NULL,
  photo_url TEXT,
  is_hidden_by_admin BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (order_id, customer_id, product_id)
);

-- 1.17 M:N Junction: Customer Favorites (Businesses or Products)
CREATE TABLE IF NOT EXISTS public.favorites (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  business_id UUID REFERENCES public.businesses(id) ON DELETE CASCADE,
  product_id UUID REFERENCES public.products(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK ((business_id IS NOT NULL AND product_id IS NULL) OR (business_id IS NULL AND product_id IS NOT NULL)),
  UNIQUE (user_id, business_id),
  UNIQUE (user_id, product_id)
);

-- 1.18 In-App Notifications
CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'system' CHECK (type IN ('order', 'reservation', 'seller_status', 'review', 'announcement', 'inventory', 'system')),
  related_id UUID,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 1.19 Marketplace Announcements
CREATE TABLE IF NOT EXISTS public.announcements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  created_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  target_audience TEXT NOT NULL DEFAULT 'all' CHECK (target_audience IN ('all', 'customers', 'sellers')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 1.20 Administrator Audit Logs
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id UUID,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 1.21 Order-Scoped Customer <-> Seller Messages
CREATE TABLE IF NOT EXISTS public.messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  sender_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  content TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Helpful Indexes
CREATE INDEX IF NOT EXISTS idx_businesses_owner ON public.businesses(owner_id);
CREATE INDEX IF NOT EXISTS idx_businesses_approval ON public.businesses(approval_status, store_status);
CREATE INDEX IF NOT EXISTS idx_products_business ON public.products(business_id, availability_status);
CREATE INDEX IF NOT EXISTS idx_product_images_product ON public.product_images(product_id, display_order);
CREATE INDEX IF NOT EXISTS idx_orders_customer ON public.orders(customer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_business ON public.orders(business_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON public.notifications(user_id, is_read, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_transactions_business ON public.transactions(business_id, created_at DESC);

-- ============================================================================
-- 2. UTILITY FUNCTIONS & TRIGGERS
-- ============================================================================

-- 2.1 Admin & Active User Helpers (Fixed search_path prevents RLS recursion)
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'admin' AND status = 'active'
  );
$$;

CREATE OR REPLACE FUNCTION public.is_active_user()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND status = 'active'
  );
$$;

CREATE OR REPLACE FUNCTION public.is_business_owner(p_business_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.businesses
    WHERE id = p_business_id AND owner_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION public.is_approved_business_owner(p_business_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.businesses
    WHERE id = p_business_id AND owner_id = auth.uid() AND approval_status = 'approved'
  );
$$;

CREATE OR REPLACE FUNCTION public.is_public_business(p_business_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.businesses
    WHERE id = p_business_id AND approval_status = 'approved' AND store_status IN ('open', 'closed')
  );
$$;

CREATE OR REPLACE FUNCTION public.has_ordered_from_business(p_business_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT auth.uid() IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.orders
    WHERE business_id = p_business_id AND customer_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION public.is_seller_of_customer(p_customer_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
CREATE OR REPLACE FUNCTION public.is_public_business_owner(p_owner_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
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

CREATE OR REPLACE FUNCTION public.is_seller_delivery_address(p_address_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT auth.uid() IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.orders o
    JOIN public.businesses b ON b.id = o.business_id
    WHERE o.address_id = p_address_id AND b.owner_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION public.is_seller_of_customer(p_customer_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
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

CREATE OR REPLACE FUNCTION public.is_product_owner(p_product_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.products p
    JOIN public.businesses b ON b.id = p.business_id
    WHERE p.id = p_product_id AND b.owner_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION public.can_access_order(p_order_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.orders o
    LEFT JOIN public.businesses b ON b.id = o.business_id
    WHERE o.id = p_order_id
      AND (o.customer_id = auth.uid() OR b.owner_id = auth.uid() OR public.is_admin())
  );
$$;

-- 2.2 Haversine Distance Function (km)
CREATE OR REPLACE FUNCTION public.calculate_distance_km(
  lat1 DOUBLE PRECISION,
  lng1 DOUBLE PRECISION,
  lat2 DOUBLE PRECISION,
  lng2 DOUBLE PRECISION
)
RETURNS NUMERIC(8,2)
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT ROUND(
    (6371.0 * acos(
      LEAST(1.0, GREATEST(-1.0,
        cos(radians(lat1)) * cos(radians(lat2)) * cos(radians(lng2) - radians(lng1))
        + sin(radians(lat1)) * sin(radians(lat2))
      ))
    ))::numeric,
    2
  );
$$;

-- 2.3 Automatic Updated Timestamp Trigger
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_addresses_updated_at ON public.addresses;
CREATE TRIGGER trg_addresses_updated_at BEFORE UPDATE ON public.addresses FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_businesses_updated_at ON public.businesses;
CREATE TRIGGER trg_businesses_updated_at BEFORE UPDATE ON public.businesses FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_products_updated_at ON public.products;
CREATE TRIGGER trg_products_updated_at BEFORE UPDATE ON public.products FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_orders_updated_at ON public.orders;
CREATE TRIGGER trg_orders_updated_at BEFORE UPDATE ON public.orders FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_reservations_updated_at ON public.reservations;
CREATE TRIGGER trg_reservations_updated_at BEFORE UPDATE ON public.reservations FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 2.4 Auto-Create Profile on Signup (Strictly blocks self-assigning 'admin')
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

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- 2.5 Prevent Role & Status Escalation by Non-Admins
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

-- Allow Google OAuth users who selected Seller on signup to activate seller onboarding (never admin)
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

-- Allow customers and sellers to delete their own account while preserving historical order records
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

  DELETE FROM auth.users WHERE id = v_uid;
END;
$$;

-- Backward-compatible alias for customer self-deletion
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

-- Allow sellers to delete only their own store/shop while keeping their account active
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

-- Allow suspended sellers to request account re-registration / reactivation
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

DROP TRIGGER IF EXISTS trg_prevent_profile_escalation ON public.profiles;
CREATE TRIGGER trg_prevent_profile_escalation
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.prevent_profile_privilege_escalation();

-- 2.6 Guard Business Admin Fields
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

DROP TRIGGER IF EXISTS trg_guard_business_admin ON public.businesses;
CREATE TRIGGER trg_guard_business_admin
  BEFORE UPDATE ON public.businesses
  FOR EACH ROW EXECUTE FUNCTION public.guard_business_admin_fields();

-- 2.7 Mandatory Product Image Check Before Publishing
CREATE OR REPLACE FUNCTION public.enforce_product_image_before_publish()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  img_count INTEGER;
BEGIN
  IF TG_OP = 'UPDATE' AND OLD.availability_status = 'ADMIN_SUSPENDED' AND NEW.availability_status <> 'ADMIN_SUSPENDED' THEN
    IF NOT public.is_admin() THEN
      RAISE EXCEPTION 'Only an administrator can restore an ADMIN_SUSPENDED product.';
    END IF;
  END IF;

  IF NEW.availability_status = 'AVAILABLE' THEN
    SELECT COUNT(*) INTO img_count
    FROM public.product_images
    WHERE product_id = NEW.id;

    IF img_count < 1 THEN
      RAISE EXCEPTION 'At least one uploaded product picture is required before publishing a product as AVAILABLE.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_product_image ON public.products;
CREATE TRIGGER trg_enforce_product_image
  BEFORE INSERT OR UPDATE ON public.products
  FOR EACH ROW EXECUTE FUNCTION public.enforce_product_image_before_publish();

-- 2.8 Recompute Ratings on Review Changes
CREATE OR REPLACE FUNCTION public.recompute_review_ratings()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  target_business_id UUID;
  target_product_id UUID;
BEGIN
  target_business_id := COALESCE(NEW.business_id, OLD.business_id);
  target_product_id := COALESCE(NEW.product_id, OLD.product_id);

  UPDATE public.businesses
  SET
    average_rating = COALESCE((
      SELECT ROUND(AVG(business_rating)::numeric, 2)
      FROM public.reviews
      WHERE business_id = target_business_id AND NOT is_hidden_by_admin
    ), 0.00),
    total_reviews = (
      SELECT COUNT(*)
      FROM public.reviews
      WHERE business_id = target_business_id AND NOT is_hidden_by_admin
    )
  WHERE id = target_business_id;

  IF target_product_id IS NOT NULL THEN
    UPDATE public.products
    SET
      average_rating = COALESCE((
        SELECT ROUND(AVG(COALESCE(product_rating, business_rating))::numeric, 2)
        FROM public.reviews
        WHERE product_id = target_product_id AND NOT is_hidden_by_admin
      ), 0.00),
      total_reviews = (
        SELECT COUNT(*)
        FROM public.reviews
        WHERE product_id = target_product_id AND NOT is_hidden_by_admin
      )
    WHERE id = target_product_id;
  END IF;

  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_recompute_ratings ON public.reviews;
CREATE TRIGGER trg_recompute_ratings
  AFTER INSERT OR UPDATE OR DELETE ON public.reviews
  FOR EACH ROW EXECUTE FUNCTION public.recompute_review_ratings();

-- ============================================================================
-- 3. SECURE TRANSACTIONAL RPC FUNCTIONS
-- ============================================================================

-- 3.1 Secure Atomic Checkout & Order Creation
CREATE OR REPLACE FUNCTION public.place_order_secure(
  p_business_id UUID,
  p_order_type TEXT,
  p_schedule_mode TEXT,
  p_scheduled_for TIMESTAMPTZ,
  p_address_id UUID,
  p_delivery_address_snapshot TEXT,
  p_delivery_lat DOUBLE PRECISION,
  p_delivery_lng DOUBLE PRECISION,
  p_contact_number TEXT,
  p_order_instructions TEXT,
  p_customer_reference_image_url TEXT,
  p_promo_code TEXT,
  p_guest_count INTEGER,
  p_reservation_date DATE,
  p_reservation_time TIME,
  p_items JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_customer_id UUID := auth.uid();
  v_business RECORD;
  v_item JSONB;
  v_product RECORD;
  v_primary_image TEXT;
  v_variation_ids UUID[];
  v_opt RECORD;
  v_options_total NUMERIC(10,2);
  v_selected_options JSONB;
  v_qty INTEGER;
  v_line_total NUMERIC(10,2);
  v_subtotal NUMERIC(10,2) := 0;
  v_delivery_fee NUMERIC(10,2) := 0;
  v_discount NUMERIC(10,2) := 0;
  v_total NUMERIC(10,2) := 0;
  v_distance_km NUMERIC(6,2) := NULL;
  v_promo RECORD;
  v_order_id UUID;
  v_order_number TEXT;
  v_payment_method TEXT;
  v_customer_name TEXT;
BEGIN
  IF v_customer_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required to place an order.';
  END IF;

  IF NOT public.is_active_user() THEN
    RAISE EXCEPTION 'Your account is currently suspended.';
  END IF;

  SELECT full_name INTO v_customer_name FROM public.profiles WHERE id = v_customer_id;

  SELECT * INTO v_business FROM public.businesses WHERE id = p_business_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Business not found.';
  END IF;

  IF v_business.approval_status <> 'approved' OR v_business.store_status IN ('suspended', 'temporarily_hidden') THEN
    RAISE EXCEPTION 'This store is not currently accepting orders.';
  END IF;

  IF v_business.store_status = 'closed' AND NOT (p_schedule_mode = 'scheduled' AND v_business.allows_advance_order) THEN
    RAISE EXCEPTION 'This store is currently closed. Enable scheduled advance order if supported.';
  END IF;

  IF p_order_type = 'delivery' AND NOT v_business.supports_delivery THEN
    RAISE EXCEPTION 'This store does not support delivery.';
  ELSIF p_order_type = 'pickup' AND NOT v_business.supports_pickup THEN
    RAISE EXCEPTION 'This store does not support pickup.';
  ELSIF p_order_type = 'reservation' AND NOT v_business.supports_reservation THEN
    RAISE EXCEPTION 'This store does not support dine-in reservations.';
  END IF;

  IF p_order_type = 'delivery' AND p_delivery_lat IS NOT NULL AND p_delivery_lng IS NOT NULL THEN
    v_distance_km := public.calculate_distance_km(v_business.latitude, v_business.longitude, p_delivery_lat, p_delivery_lng);
    v_delivery_fee := v_business.delivery_fee;
  END IF;

  IF p_order_type <> 'reservation' AND (p_items IS NULL OR jsonb_array_length(p_items) = 0) THEN
    RAISE EXCEPTION 'Your cart cannot be empty for delivery or pickup orders.';
  END IF;

  -- Compute order subtotal & validate stock atomically
  IF p_items IS NOT NULL AND jsonb_array_length(p_items) > 0 THEN
    FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
    LOOP
      v_qty := COALESCE((v_item->>'quantity')::INTEGER, 0);
      IF v_qty <= 0 THEN
        RAISE EXCEPTION 'Item quantity must be at least 1.';
      END IF;

      SELECT * INTO v_product
      FROM public.products
      WHERE id = (v_item->>'product_id')::UUID AND business_id = p_business_id
      FOR UPDATE;

      IF NOT FOUND THEN
        RAISE EXCEPTION 'One or more products do not belong to the selected store.';
      END IF;

      IF v_product.availability_status <> 'AVAILABLE' THEN
        RAISE EXCEPTION 'Product "%" is currently % and cannot be ordered.', v_product.name, v_product.availability_status;
      END IF;

      IF v_product.stock_quantity < v_qty THEN
        RAISE EXCEPTION 'Insufficient stock for "%". Only % left.', v_product.name, v_product.stock_quantity;
      END IF;

      v_options_total := 0;
      IF v_item ? 'variation_ids' AND jsonb_array_length(v_item->'variation_ids') > 0 THEN
        SELECT ARRAY(SELECT jsonb_array_elements_text(v_item->'variation_ids')::UUID) INTO v_variation_ids;
        SELECT COALESCE(SUM(price_delta), 0) INTO v_options_total
        FROM public.product_variations
        WHERE product_id = v_product.id AND id = ANY(v_variation_ids) AND is_available = TRUE;
      END IF;

      v_line_total := (v_product.base_price + v_options_total) * v_qty;
      v_subtotal := v_subtotal + v_line_total;
    END LOOP;
  END IF;

  -- Validate promo code if supplied
  IF p_promo_code IS NOT NULL AND TRIM(p_promo_code) <> '' THEN
    SELECT * INTO v_promo
    FROM public.promotions
    WHERE UPPER(code) = UPPER(TRIM(p_promo_code))
      AND is_active = TRUE
      AND (business_id IS NULL OR business_id = p_business_id)
      AND starts_at <= NOW()
      AND (expires_at IS NULL OR expires_at >= NOW());

    IF FOUND AND v_subtotal >= v_promo.min_order_amount THEN
      IF v_promo.discount_type = 'percentage' THEN
        v_discount := ROUND(v_subtotal * (v_promo.discount_value / 100.0), 2);
      ELSE
        v_discount := LEAST(v_subtotal, v_promo.discount_value);
      END IF;
    END IF;
  END IF;

  v_total := GREATEST(0, v_subtotal + v_delivery_fee - v_discount);
  v_order_number := 'HG-' || TO_CHAR(NOW(), 'YYMMDD') || '-' || UPPER(SUBSTRING(REPLACE(gen_random_uuid()::TEXT, '-', ''), 1, 6));

  v_payment_method := CASE p_order_type
    WHEN 'delivery' THEN 'cash_on_delivery'
    WHEN 'pickup' THEN 'cash_on_pickup'
    ELSE 'cash_at_establishment'
  END;

  -- Insert order
  INSERT INTO public.orders (
    order_number, customer_id, business_id, address_id,
    order_type, schedule_mode, scheduled_for, order_status,
    delivery_address_snapshot, delivery_lat, delivery_lng, distance_km,
    contact_number, order_instructions, customer_reference_image_url, promo_code,
    subtotal, delivery_fee, discount_amount, total_amount
  )
  VALUES (
    v_order_number, v_customer_id, p_business_id, p_address_id,
    p_order_type, COALESCE(p_schedule_mode, 'right_away'), p_scheduled_for, 'pending',
    p_delivery_address_snapshot, p_delivery_lat, p_delivery_lng, v_distance_km,
    p_contact_number, p_order_instructions, p_customer_reference_image_url, NULLIF(UPPER(TRIM(p_promo_code)), ''),
    v_subtotal, v_delivery_fee, v_discount, v_total
  )
  RETURNING id INTO v_order_id;

  -- Insert order items + update stock
  IF p_items IS NOT NULL AND jsonb_array_length(p_items) > 0 THEN
    FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
    LOOP
      v_qty := (v_item->>'quantity')::INTEGER;
      SELECT * INTO v_product FROM public.products WHERE id = (v_item->>'product_id')::UUID;

      SELECT image_url INTO v_primary_image
      FROM public.product_images
      WHERE product_id = v_product.id
      ORDER BY is_primary DESC, display_order ASC
      LIMIT 1;

      v_options_total := 0;
      v_selected_options := '[]'::jsonb;
      IF v_item ? 'variation_ids' AND jsonb_array_length(v_item->'variation_ids') > 0 THEN
        SELECT ARRAY(SELECT jsonb_array_elements_text(v_item->'variation_ids')::UUID) INTO v_variation_ids;
        SELECT
          COALESCE(SUM(price_delta), 0),
          COALESCE(jsonb_agg(jsonb_build_object(
            'id', id, 'group_name', group_name, 'option_name', option_name,
            'option_type', option_type, 'price_delta', price_delta
          )), '[]'::jsonb)
        INTO v_options_total, v_selected_options
        FROM public.product_variations
        WHERE product_id = v_product.id AND id = ANY(v_variation_ids) AND is_available = TRUE;
      END IF;

      v_line_total := (v_product.base_price + v_options_total) * v_qty;

      INSERT INTO public.order_items (
        order_id, product_id, product_name_snapshot, product_image_snapshot,
        unit_price_snapshot, quantity, selected_options, options_total, line_total
      )
      VALUES (
        v_order_id, v_product.id, v_product.name, COALESCE(v_primary_image, ''),
        v_product.base_price, v_qty, v_selected_options, v_options_total, v_line_total
      );

      UPDATE public.products
      SET
        stock_quantity = stock_quantity - v_qty,
        total_sold = total_sold + v_qty,
        availability_status = CASE WHEN (stock_quantity - v_qty) <= 0 THEN 'SOLD_OUT' ELSE availability_status END
      WHERE id = v_product.id;

      IF (v_product.stock_quantity - v_qty) <= v_product.low_stock_threshold THEN
        INSERT INTO public.notifications (user_id, title, message, type, related_id)
        VALUES (
          v_business.owner_id,
          'Low Stock Alert',
          format('"%s" now has %s left in stock.', v_product.name, GREATEST(0, v_product.stock_quantity - v_qty)),
          'inventory',
          v_product.id
        );
      END IF;
    END LOOP;
  END IF;

  -- Create Reservation row if dine-in reservation
  IF p_order_type = 'reservation' THEN
    IF p_guest_count IS NULL OR p_guest_count < 1 OR p_guest_count > v_business.max_reservation_guests THEN
      RAISE EXCEPTION 'Guest count must be between 1 and %.', v_business.max_reservation_guests;
    END IF;

    INSERT INTO public.reservations (
      order_id, customer_id, business_id,
      reservation_date, reservation_time, schedule_mode, guest_count, special_requests
    )
    VALUES (
      v_order_id, v_customer_id, p_business_id,
      COALESCE(p_reservation_date, CURRENT_DATE),
      COALESCE(p_reservation_time, CURRENT_TIME),
      COALESCE(p_schedule_mode, 'scheduled'),
      p_guest_count,
      p_order_instructions
    );
  END IF;

  -- Create Cash Payment Transaction Record
  INSERT INTO public.transactions (order_id, customer_id, business_id, payment_method, amount, payment_status)
  VALUES (v_order_id, v_customer_id, p_business_id, v_payment_method, v_total, 'unpaid');

  -- Record Initial Order Status History
  INSERT INTO public.order_status_history (order_id, status, changed_by, note)
  VALUES (v_order_id, 'pending', v_customer_id, 'Order placed by customer.');

  -- Notify Seller
  INSERT INTO public.notifications (user_id, title, message, type, related_id)
  VALUES (
    v_business.owner_id,
    CASE p_order_type WHEN 'reservation' THEN 'New Dine-In Reservation' ELSE 'New Order Received' END,
    format('%s placed a %s order (%s) worth ₱%s.', COALESCE(v_customer_name, 'A customer'), p_order_type, v_order_number, v_total),
    CASE p_order_type WHEN 'reservation' THEN 'reservation' ELSE 'order' END,
    v_order_id
  );

  RETURN jsonb_build_object(
    'order_id', v_order_id,
    'order_number', v_order_number,
    'total_amount', v_total
  );
END;
$$;

-- 3.2 Update Order Status Securely (with Status History + Notification)
CREATE OR REPLACE FUNCTION public.update_order_status_secure(
  p_order_id UUID,
  p_new_status TEXT,
  p_reason TEXT DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_order RECORD;
  v_business RECORD;
BEGIN
  SELECT * INTO v_order FROM public.orders WHERE id = p_order_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order not found.';
  END IF;

  SELECT * INTO v_business FROM public.businesses WHERE id = v_order.business_id;

  IF p_new_status = 'cancelled' THEN
    IF v_uid <> v_order.customer_id AND v_uid <> v_business.owner_id AND NOT public.is_admin() THEN
      RAISE EXCEPTION 'Unauthorized to cancel this order.';
    END IF;
    IF v_order.order_status NOT IN ('pending', 'confirmed') AND NOT public.is_admin() THEN
      RAISE EXCEPTION 'Order can no longer be cancelled once preparation has started.';
    END IF;
  ELSE
    IF v_uid <> v_business.owner_id AND NOT public.is_admin() THEN
      RAISE EXCEPTION 'Only the store owner or admin can advance order status.';
    END IF;
  END IF;

  UPDATE public.orders
  SET
    order_status = p_new_status,
    rejection_reason = CASE WHEN p_new_status = 'rejected' THEN COALESCE(p_reason, rejection_reason) ELSE rejection_reason END,
    cancellation_reason = CASE WHEN p_new_status = 'cancelled' THEN COALESCE(p_reason, cancellation_reason) ELSE cancellation_reason END
  WHERE id = p_order_id;

  IF v_order.order_type = 'reservation' THEN
    UPDATE public.reservations
    SET
      reservation_status = CASE
        WHEN p_new_status = 'confirmed' THEN 'confirmed'
        WHEN p_new_status = 'preparing' THEN 'seated'
        WHEN p_new_status = 'completed' THEN 'completed'
        WHEN p_new_status IN ('cancelled', 'rejected') THEN p_new_status
        ELSE reservation_status
      END,
      rejection_reason = CASE WHEN p_new_status = 'rejected' THEN p_reason ELSE rejection_reason END
    WHERE order_id = p_order_id;
  END IF;

  INSERT INTO public.order_status_history (order_id, status, changed_by, note)
  VALUES (p_order_id, p_new_status, v_uid, COALESCE(p_reason, 'Status updated to ' || p_new_status));

  -- Notify customer or seller
  IF v_uid = v_order.customer_id THEN
    INSERT INTO public.notifications (user_id, title, message, type, related_id)
    VALUES (
      v_business.owner_id,
      'Order Cancelled',
      format('Order %s was cancelled by the customer.', v_order.order_number),
      'order',
      p_order_id
    );
  ELSE
    INSERT INTO public.notifications (user_id, title, message, type, related_id)
    VALUES (
      v_order.customer_id,
      'Order Status Update',
      format('Your order %s at %s is now %s.', v_order.order_number, v_business.name, REPLACE(p_new_status, '_', ' ')),
      'order',
      p_order_id
    );
  END IF;

  -- Restore stock if cancelled or rejected from an active state
  IF p_new_status IN ('cancelled', 'rejected') AND v_order.order_status NOT IN ('cancelled', 'rejected', 'completed') THEN
    UPDATE public.products p
    SET
      stock_quantity = p.stock_quantity + oi.quantity,
      total_sold = GREATEST(0, p.total_sold - oi.quantity),
      availability_status = CASE
        WHEN p.availability_status = 'SOLD_OUT' AND (p.stock_quantity + oi.quantity) > 0 THEN 'AVAILABLE'
        ELSE p.availability_status
      END
    FROM public.order_items oi
    WHERE oi.order_id = p_order_id AND oi.product_id = p.id;
  END IF;
END;
$$;

-- 3.3 Seller Cash Payment Confirmation
CREATE OR REPLACE FUNCTION public.confirm_cash_payment_secure(
  p_order_id UUID,
  p_payment_status TEXT DEFAULT 'paid',
  p_notes TEXT DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_business_owner UUID;
BEGIN
  SELECT b.owner_id INTO v_business_owner
  FROM public.orders o
  JOIN public.businesses b ON b.id = o.business_id
  WHERE o.id = p_order_id;

  IF v_uid <> v_business_owner AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'Only the business owner or admin can confirm payment.';
  END IF;

  UPDATE public.transactions
  SET
    payment_status = p_payment_status,
    confirmed_by = v_uid,
    paid_at = CASE WHEN p_payment_status = 'paid' THEN NOW() ELSE NULL END,
    notes = COALESCE(p_notes, notes)
  WHERE order_id = p_order_id;
END;
$$;

-- 3.4 Admin Business Review & Audit Log RPC
CREATE OR REPLACE FUNCTION public.admin_review_business(
  p_business_id UUID,
  p_approval_status TEXT,
  p_reason TEXT DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin_id UUID := auth.uid();
  v_biz RECORD;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Administrator privileges required.';
  END IF;

  SELECT * INTO v_biz FROM public.businesses WHERE id = p_business_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Business not found.';
  END IF;

  UPDATE public.businesses
  SET
    approval_status = p_approval_status,
    rejection_reason = CASE WHEN p_approval_status IN ('rejected', 'suspended') THEN p_reason ELSE NULL END,
    store_status = CASE
      WHEN p_approval_status = 'suspended' THEN 'suspended'
      WHEN p_approval_status = 'approved' AND store_status = 'suspended' THEN 'open'
      ELSE store_status
    END,
    reviewed_by = v_admin_id,
    reviewed_at = NOW()
  WHERE id = p_business_id;

  INSERT INTO public.audit_logs (admin_id, action, entity_type, entity_id, details)
  VALUES (
    v_admin_id,
    'business_' || p_approval_status,
    'business',
    p_business_id,
    jsonb_build_object('business_name', v_biz.name, 'reason', p_reason)
  );

  INSERT INTO public.notifications (user_id, title, message, type, related_id)
  VALUES (
    v_biz.owner_id,
    'Business Application Update',
    format('Your store "%s" has been %s.%s', v_biz.name, p_approval_status, CASE WHEN p_reason IS NOT NULL THEN ' Reason: ' || p_reason ELSE '' END),
    'seller_status',
    p_business_id
  );
END;
$$;

-- 3.5 Admin Product Moderation & Audit Log RPC
CREATE OR REPLACE FUNCTION public.admin_moderate_product(
  p_product_id UUID,
  p_new_status TEXT,
  p_reason TEXT DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin_id UUID := auth.uid();
  v_prod RECORD;
  v_owner_id UUID;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Administrator privileges required.';
  END IF;

  SELECT p.*, b.owner_id INTO v_prod
  FROM public.products p
  JOIN public.businesses b ON b.id = p.business_id
  WHERE p.id = p_product_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Product not found.';
  END IF;

  v_owner_id := v_prod.owner_id;

  UPDATE public.products
  SET
    availability_status = p_new_status,
    admin_suspension_reason = CASE WHEN p_new_status = 'ADMIN_SUSPENDED' THEN p_reason ELSE NULL END
  WHERE id = p_product_id;

  INSERT INTO public.audit_logs (admin_id, action, entity_type, entity_id, details)
  VALUES (
    v_admin_id,
    'product_' || LOWER(p_new_status),
    'product',
    p_product_id,
    jsonb_build_object('product_name', v_prod.name, 'reason', p_reason)
  );

  INSERT INTO public.notifications (user_id, title, message, type, related_id)
  VALUES (
    v_owner_id,
    'Product Moderation Update',
    format('Product "%s" status set to %s.%s', v_prod.name, p_new_status, CASE WHEN p_reason IS NOT NULL THEN ' Reason: ' || p_reason ELSE '' END),
    'system',
    p_product_id
  );
END;
$$;

-- 3.6 Admin Account Suspension & Audit Log RPC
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

-- ============================================================================
-- 4. REPORTING & DASHBOARD SQL VIEWS
-- ============================================================================

-- 4.1 Marketplace Products View
CREATE OR REPLACE VIEW public.marketplace_products_view AS
SELECT
  p.id,
  p.business_id,
  b.name AS business_name,
  b.slug AS business_slug,
  b.logo_url AS business_logo,
  b.latitude AS business_lat,
  b.longitude AS business_lng,
  b.city_municipality AS business_city,
  b.store_status,
  b.approval_status,
  b.delivery_fee,
  b.supports_delivery,
  b.supports_pickup,
  b.supports_reservation,
  b.allows_advance_order,
  b.opening_time,
  b.closing_time,
  b.operating_days,
  p.name,
  p.description,
  p.base_price,
  p.stock_quantity,
  p.prep_time_minutes,
  p.availability_status,
  p.is_featured,
  p.average_rating,
  p.total_reviews,
  p.total_sold,
  p.created_at,
  (
    SELECT pi.image_url
    FROM public.product_images pi
    WHERE pi.product_id = p.id
    ORDER BY pi.is_primary DESC, pi.display_order ASC
    LIMIT 1
  ) AS primary_image_url
FROM public.products p
JOIN public.businesses b ON b.id = p.business_id
WHERE b.approval_status = 'approved'
  AND b.store_status IN ('open', 'closed')
  AND p.availability_status IN ('AVAILABLE', 'UNAVAILABLE', 'SOLD_OUT');

-- 4.2 Seller Dashboard Summary View
CREATE OR REPLACE VIEW public.seller_dashboard_summary AS
SELECT
  b.id AS business_id,
  b.owner_id,
  b.name AS business_name,
  b.approval_status,
  b.store_status,
  COUNT(DISTINCT o.id) AS total_orders,
  COUNT(DISTINCT o.id) FILTER (WHERE o.order_status = 'pending') AS pending_orders,
  COUNT(DISTINCT o.id) FILTER (WHERE o.order_status = 'completed') AS completed_orders,
  COALESCE(SUM(t.amount) FILTER (WHERE t.payment_status = 'paid' OR o.order_status = 'completed'), 0) AS total_sales,
  COUNT(DISTINCT p.id) FILTER (WHERE p.availability_status <> 'ARCHIVED') AS total_products,
  COUNT(DISTINCT p.id) FILTER (WHERE p.availability_status = 'AVAILABLE') AS available_products,
  COUNT(DISTINCT p.id) FILTER (WHERE p.availability_status = 'UNAVAILABLE') AS unavailable_products,
  COUNT(DISTINCT p.id) FILTER (WHERE p.availability_status = 'SOLD_OUT') AS sold_out_products,
  COUNT(DISTINCT r.id) FILTER (WHERE r.reservation_status IN ('pending', 'confirmed', 'seated')) AS active_reservations
FROM public.businesses b
LEFT JOIN public.orders o ON o.business_id = b.id
LEFT JOIN public.transactions t ON t.order_id = o.id
LEFT JOIN public.products p ON p.business_id = b.id
LEFT JOIN public.reservations r ON r.business_id = b.id
GROUP BY b.id, b.owner_id, b.name, b.approval_status, b.store_status;

-- 4.3 Admin Dashboard Summary View
CREATE OR REPLACE VIEW public.admin_dashboard_summary AS
SELECT
  (SELECT COUNT(*) FROM public.profiles WHERE role = 'customer') AS total_customers,
  (SELECT COUNT(*) FROM public.profiles WHERE role = 'seller') AS total_sellers,
  (SELECT COUNT(*) FROM public.businesses) AS total_businesses,
  (SELECT COUNT(*) FROM public.businesses WHERE approval_status = 'pending') AS pending_businesses,
  (SELECT COUNT(*) FROM public.businesses WHERE approval_status = 'approved') AS approved_businesses,
  (SELECT COUNT(*) FROM public.businesses WHERE approval_status = 'suspended') AS suspended_businesses,
  (SELECT COUNT(*) FROM public.products WHERE availability_status <> 'ARCHIVED') AS total_products,
  (SELECT COUNT(*) FROM public.orders WHERE order_status = 'pending') AS pending_orders,
  (SELECT COUNT(*) FROM public.orders WHERE order_status = 'completed') AS completed_orders,
  (SELECT COUNT(*) FROM public.transactions) AS total_transactions,
  (SELECT COALESCE(SUM(amount), 0) FROM public.transactions WHERE payment_status = 'paid') AS confirmed_revenue,
  (SELECT COALESCE(SUM(total_amount), 0) FROM public.orders WHERE order_status <> 'cancelled' AND order_status <> 'rejected') AS gross_order_volume;

-- ============================================================================
-- 5. ENABLE ROW LEVEL SECURITY (RLS) ON EVERY APPLICATION TABLE
-- ============================================================================

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.addresses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.businesses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_images ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_variations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.promotions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reservations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_status_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.favorites ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.announcements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- 6. GRANULAR RLS POLICIES
-- ============================================================================

-- 6.1 Profiles
CREATE POLICY "Profiles viewable by owner, admin, or order seller"
ON public.profiles FOR SELECT
USING (
  auth.uid() = id
  OR public.is_admin()
  OR public.is_seller_of_customer(id)
  OR public.is_public_business_owner(id)
);

CREATE POLICY "Users can update own active profile or admin"
ON public.profiles FOR UPDATE
USING ((auth.uid() = id AND public.is_active_user()) OR public.is_admin())
WITH CHECK ((auth.uid() = id AND public.is_active_user()) OR public.is_admin());

-- 6.2 Addresses
CREATE POLICY "Users manage own addresses or admin"
ON public.addresses FOR ALL
USING (auth.uid() = user_id OR public.is_admin())
WITH CHECK (auth.uid() = user_id OR public.is_admin());

CREATE POLICY "Sellers read customer delivery addresses for store orders"
ON public.addresses FOR SELECT
USING (public.is_seller_delivery_address(id));

-- 6.3 Categories
CREATE POLICY "Public reads active categories"
ON public.categories FOR SELECT
USING (NOT is_archived OR public.is_admin());

CREATE POLICY "Admin manages categories"
ON public.categories FOR ALL
USING (public.is_admin())
WITH CHECK (public.is_admin());

-- 6.4 Businesses
CREATE POLICY "Public views approved storefronts; owner & admin view own/all"
ON public.businesses FOR SELECT
USING (
  (approval_status = 'approved' AND store_status IN ('open', 'closed'))
  OR owner_id = auth.uid()
  OR public.is_admin()
  OR public.has_ordered_from_business(id)
);

CREATE POLICY "Approved sellers create pending business"
ON public.businesses FOR INSERT
WITH CHECK (
  owner_id = auth.uid()
  AND approval_status = 'pending'
  AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'seller' AND p.status = 'active')
);

CREATE POLICY "Owner or admin updates business"
ON public.businesses FOR UPDATE
USING ((owner_id = auth.uid() AND public.is_active_user()) OR public.is_admin())
WITH CHECK ((owner_id = auth.uid() AND public.is_active_user()) OR public.is_admin());

CREATE POLICY "Owner or admin deletes business"
ON public.businesses FOR DELETE
USING (owner_id = auth.uid() OR public.is_admin());

-- 6.5 Business Categories (M:N)
CREATE POLICY "Public reads business categories"
ON public.business_categories FOR SELECT
USING (TRUE);

CREATE POLICY "Business owner or admin manages business categories"
ON public.business_categories FOR ALL
USING (public.is_business_owner(business_id) OR public.is_admin())
WITH CHECK (public.is_business_owner(business_id) OR public.is_admin());

-- 6.6 Products
CREATE POLICY "Public views active marketplace products; owner & admin view all"
ON public.products FOR SELECT
USING (
  (availability_status IN ('AVAILABLE', 'UNAVAILABLE', 'SOLD_OUT') AND public.is_public_business(business_id))
  OR public.is_business_owner(business_id)
  OR public.is_admin()
);

CREATE POLICY "Approved seller inserts own products"
ON public.products FOR INSERT
WITH CHECK (
  availability_status <> 'ADMIN_SUSPENDED'
  AND public.is_approved_business_owner(business_id)
);

CREATE POLICY "Seller or admin updates products"
ON public.products FOR UPDATE
USING ((public.is_business_owner(business_id) AND public.is_active_user()) OR public.is_admin())
WITH CHECK ((public.is_business_owner(business_id) AND public.is_active_user()) OR public.is_admin());

CREATE POLICY "Seller or admin deletes products"
ON public.products FOR DELETE
USING ((public.is_business_owner(business_id) AND public.is_active_user()) OR public.is_admin());

-- 6.7 Product Categories, Images, Variations
CREATE POLICY "Public reads product categories" ON public.product_categories FOR SELECT USING (TRUE);
CREATE POLICY "Seller or admin manages product categories"
ON public.product_categories FOR ALL
USING (public.is_product_owner(product_id) OR public.is_admin())
WITH CHECK (public.is_product_owner(product_id) OR public.is_admin());

CREATE POLICY "Public reads product images" ON public.product_images FOR SELECT USING (TRUE);
CREATE POLICY "Seller or admin manages product images"
ON public.product_images FOR ALL
USING (public.is_product_owner(product_id) OR public.is_admin())
WITH CHECK (public.is_product_owner(product_id) OR public.is_admin());

CREATE POLICY "Public reads product variations" ON public.product_variations FOR SELECT USING (TRUE);
CREATE POLICY "Seller or admin manages product variations"
ON public.product_variations FOR ALL
USING (public.is_product_owner(product_id) OR public.is_admin())
WITH CHECK (public.is_product_owner(product_id) OR public.is_admin());

-- 6.8 Promotions
CREATE POLICY "Active promotions readable"
ON public.promotions FOR SELECT
USING (
  is_active = TRUE
  OR public.is_admin()
  OR (business_id IS NOT NULL AND public.is_business_owner(business_id))
);

CREATE POLICY "Seller or admin manages promotions"
ON public.promotions FOR ALL
USING (public.is_admin() OR (business_id IS NOT NULL AND public.is_business_owner(business_id)))
WITH CHECK (public.is_admin() OR (business_id IS NOT NULL AND public.is_business_owner(business_id)));

-- 6.9 Orders, Items, Reservations, Transactions, Status History, Messages
CREATE POLICY "Participants and admin read orders"
ON public.orders FOR SELECT
USING (
  customer_id = auth.uid()
  OR public.is_business_owner(business_id)
  OR public.is_admin()
);

CREATE POLICY "Participants and admin read order items"
ON public.order_items FOR SELECT
USING (public.can_access_order(order_id));

CREATE POLICY "Participants and admin read reservations"
ON public.reservations FOR SELECT
USING (
  customer_id = auth.uid()
  OR public.is_business_owner(business_id)
  OR public.is_admin()
);

CREATE POLICY "Participants and admin read transactions"
ON public.transactions FOR SELECT
USING (
  customer_id = auth.uid()
  OR public.is_business_owner(business_id)
  OR public.is_admin()
);

CREATE POLICY "Participants and admin read status history"
ON public.order_status_history FOR SELECT
USING (public.can_access_order(order_id));

CREATE POLICY "Participants read order messages"
ON public.messages FOR SELECT
USING (public.can_access_order(order_id));

CREATE POLICY "Participants send order messages"
ON public.messages FOR INSERT
WITH CHECK (sender_id = auth.uid() AND public.can_access_order(order_id));

-- 6.10 Reviews
CREATE POLICY "Public reads visible reviews"
ON public.reviews FOR SELECT
USING (NOT is_hidden_by_admin OR customer_id = auth.uid() OR public.is_admin());

CREATE POLICY "Eligible customer inserts review for completed order"
ON public.reviews FOR INSERT
WITH CHECK (
  customer_id = auth.uid()
  AND EXISTS (
    SELECT 1 FROM public.orders o
    WHERE o.id = order_id AND o.customer_id = auth.uid() AND o.order_status = 'completed'
  )
);

CREATE POLICY "Customer or admin updates/deletes review"
ON public.reviews FOR UPDATE
USING (customer_id = auth.uid() OR public.is_admin())
WITH CHECK (customer_id = auth.uid() OR public.is_admin());

CREATE POLICY "Customer or admin deletes review"
ON public.reviews FOR DELETE
USING (customer_id = auth.uid() OR public.is_admin());

-- 6.11 Favorites
CREATE POLICY "Users manage own favorites"
ON public.favorites FOR ALL
USING (user_id = auth.uid())
WITH CHECK (user_id = auth.uid());

-- 6.12 Notifications
CREATE POLICY "Users read & mark own notifications"
ON public.notifications FOR SELECT
USING (user_id = auth.uid() OR public.is_admin());

CREATE POLICY "Users update own notifications"
ON public.notifications FOR UPDATE
USING (user_id = auth.uid() OR public.is_admin())
WITH CHECK (user_id = auth.uid() OR public.is_admin());

-- 6.13 Announcements & Audit Logs
CREATE POLICY "Users read active announcements"
ON public.announcements FOR SELECT
USING (is_active = TRUE OR public.is_admin());

CREATE POLICY "Admin manages announcements"
ON public.announcements FOR ALL
USING (public.is_admin())
WITH CHECK (public.is_admin());

CREATE POLICY "Admin reads and writes audit logs"
ON public.audit_logs FOR ALL
USING (public.is_admin())
WITH CHECK (public.is_admin());

-- ============================================================================
-- 7. SUPABASE STORAGE BUCKETS & POLICIES
-- ============================================================================

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  ('product-images', 'product-images', true, 5242880, ARRAY['image/jpeg', 'image/jpg', 'image/png', 'image/webp']),
  ('business-images', 'business-images', true, 5242880, ARRAY['image/jpeg', 'image/jpg', 'image/png', 'image/webp']),
  ('customer-order-photos', 'customer-order-photos', true, 5242880, ARRAY['image/jpeg', 'image/jpg', 'image/png', 'image/webp']),
  ('avatars', 'avatars', true, 3145728, ARRAY['image/jpeg', 'image/jpg', 'image/png', 'image/webp'])
ON CONFLICT (id) DO NOTHING;

-- Storage RLS Policies (Folder path scoped to auth.uid())
DROP POLICY IF EXISTS "Public view product images" ON storage.objects;
CREATE POLICY "Public view product images"
ON storage.objects FOR SELECT
USING (bucket_id IN ('product-images', 'business-images', 'customer-order-photos', 'avatars'));

DROP POLICY IF EXISTS "Authenticated upload own folder images" ON storage.objects;
CREATE POLICY "Authenticated upload own folder images"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id IN ('product-images', 'business-images', 'customer-order-photos', 'avatars')
  AND (storage.foldername(name))[1] = auth.uid()::text
);

DROP POLICY IF EXISTS "Owner or admin update/delete storage objects" ON storage.objects;
CREATE POLICY "Owner or admin update/delete storage objects"
ON storage.objects FOR UPDATE
TO authenticated
USING ((storage.foldername(name))[1] = auth.uid()::text OR public.is_admin());

DROP POLICY IF EXISTS "Owner or admin delete storage objects" ON storage.objects;
CREATE POLICY "Owner or admin delete storage objects"
ON storage.objects FOR DELETE
TO authenticated
USING ((storage.foldername(name))[1] = auth.uid()::text OR public.is_admin());

-- ============================================================================
-- 8. INITIAL GLOBAL CATEGORIES SEED
-- ============================================================================

INSERT INTO public.categories (name, slug, scope, icon_name, display_order) VALUES
  ('Restaurant', 'restaurant', 'business', 'Utensils', 1),
  ('Café', 'cafe', 'business', 'Coffee', 2),
  ('Bakery', 'bakery', 'business', 'Croissant', 3),
  ('Food Stall', 'food-stall', 'business', 'Store', 4),
  ('Heavy Meals', 'heavy-meals', 'both', 'UtensilsCrossed', 5),
  ('Light Meals', 'light-meals', 'both', 'Salad', 6),
  ('Rice Meals', 'rice-meals', 'product', 'Bowl', 7),
  ('Fast Food', 'fast-food', 'both', 'Sandwich', 8),
  ('Street Food', 'street-food', 'both', 'Flame', 9),
  ('Snacks', 'snacks', 'product', 'Cookie', 10),
  ('Desserts', 'desserts', 'both', 'CakeSlice', 11),
  ('Cakes & Pastries', 'cakes-pastries', 'both', 'Croissant', 12),
  ('Ice Cream', 'ice-cream', 'both', 'IceCream', 13),
  ('Milk Tea', 'milk-tea', 'both', 'CupSoda', 14),
  ('Coffee', 'coffee', 'both', 'Coffee', 15),
  ('Drinks', 'drinks', 'both', 'GlassWater', 16),
  ('Juices & Smoothies', 'juices-smoothies', 'product', 'Citrus', 17),
  ('Healthy Food', 'healthy-food', 'both', 'Leaf', 18),
  ('Other', 'other', 'both', 'Sparkles', 19)
ON CONFLICT (slug) DO NOTHING;

-- ============================================================================
-- 9. SUPABASE REALTIME PUBLICATION
-- ============================================================================
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.products;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.orders;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.messages;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- ============================================================================
-- 10. ROLE GRANTS & VIEW INVOKER SECURITY (LEAST PRIVILEGE + RLS)
-- ============================================================================

ALTER VIEW public.marketplace_products_view SET (security_invoker = true);
ALTER VIEW public.seller_dashboard_summary SET (security_invoker = true);
ALTER VIEW public.admin_dashboard_summary SET (security_invoker = true);

GRANT USAGE ON SCHEMA public TO anon, authenticated;

-- Public catalog read privileges (row visibility still governed by RLS)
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

-- Authenticated operational privileges (every row still gated by RLS + triggers)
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
  public.is_active_user(),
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
  public.place_order_secure(UUID, TEXT, TEXT, TIMESTAMPTZ, UUID, TEXT, DOUBLE PRECISION, DOUBLE PRECISION, TEXT, TEXT, TEXT, TEXT, INTEGER, DATE, TIME, JSONB),
  public.update_order_status_secure(UUID, TEXT, TEXT),
  public.confirm_cash_payment_secure(UUID, TEXT, TEXT),
  public.admin_review_business(UUID, TEXT, TEXT),
  public.admin_moderate_product(UUID, TEXT, TEXT),
  public.admin_set_user_status(UUID, TEXT, TEXT),
  public.activate_seller_onboarding(),
  public.submit_seller_reregistration_request(TEXT),
  public.delete_own_store(),
  public.delete_own_account(),
  public.delete_own_customer_account()
TO authenticated;

NOTIFY pgrst, 'reload schema';
