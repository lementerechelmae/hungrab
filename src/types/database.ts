export type UserRole = 'customer' | 'seller' | 'admin';
export type AccountStatus = 'active' | 'suspended';

export type ApprovalStatus = 'pending' | 'approved' | 'rejected' | 'suspended';
export type StoreStatus = 'open' | 'closed' | 'temporarily_hidden' | 'suspended';
export type ProductAvailability =
  | 'AVAILABLE'
  | 'UNAVAILABLE'
  | 'SOLD_OUT'
  | 'ARCHIVED'
  | 'ADMIN_SUSPENDED';

export type OrderType = 'delivery' | 'pickup' | 'reservation';
export type ScheduleMode = 'right_away' | 'scheduled';
export type OrderStatus =
  | 'pending'
  | 'confirmed'
  | 'preparing'
  | 'ready_for_pickup'
  | 'out_for_delivery'
  | 'completed'
  | 'cancelled'
  | 'rejected';

export type PaymentMethod =
  | 'cash_on_delivery'
  | 'cash_on_pickup'
  | 'cash_at_establishment';
export type PaymentStatus = 'unpaid' | 'paid' | 'refunded';

export type ReservationStatus =
  | 'pending'
  | 'confirmed'
  | 'seated'
  | 'completed'
  | 'cancelled'
  | 'rejected';

export interface Profile {
  id: string;
  full_name: string;
  email: string;
  mobile_number: string | null;
  role: UserRole;
  avatar_url: string | null;
  status: AccountStatus;
  suspension_reason?: string | null;
  re_registration_requested?: boolean;
  re_registration_note?: string | null;
  re_registration_requested_at?: string | null;
  default_lat: number | null;
  default_lng: number | null;
  default_location_label: string | null;
  preferred_range_km: number;
  created_at: string;
  updated_at: string;
}

export interface Address {
  id: string;
  user_id: string;
  label: string;
  recipient_name: string | null;
  contact_number: string | null;
  complete_address: string;
  house_building: string | null;
  street: string | null;
  barangay: string;
  city_municipality: string;
  province: string;
  postal_code: string | null;
  delivery_instructions: string | null;
  latitude: number;
  longitude: number;
  is_default: boolean;
  created_at: string;
  updated_at: string;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  scope: 'business' | 'product' | 'both';
  icon_name: string | null;
  image_url: string | null;
  display_order: number;
  is_archived: boolean;
  created_at: string;
}

export interface Business {
  id: string;
  owner_id: string;
  name: string;
  slug: string;
  description: string;
  logo_url: string | null;
  cover_url: string | null;
  contact_email: string | null;
  contact_phone: string;
  address_line: string;
  barangay: string | null;
  city_municipality: string;
  province: string;
  latitude: number;
  longitude: number;
  operating_days: string[];
  opening_time: string;
  closing_time: string;
  delivery_fee: number;
  delivery_radius_km: number;
  supports_delivery: boolean;
  supports_pickup: boolean;
  supports_reservation: boolean;
  allows_advance_order: boolean;
  max_reservation_guests: number;
  approval_status: ApprovalStatus;
  rejection_reason: string | null;
  store_status: StoreStatus;
  manual_override_closed: boolean;
  average_rating: number;
  total_reviews: number;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
  updated_at: string;
  business_categories?: { category: Category }[];
}

export interface ProductImage {
  id: string;
  product_id: string;
  storage_path: string;
  image_url: string;
  display_order: number;
  is_primary: boolean;
  created_at: string;
}

export interface ProductVariation {
  id: string;
  product_id: string;
  group_name: string;
  option_name: string;
  option_type: 'variation' | 'addon';
  price_delta: number;
  is_required: boolean;
  is_available: boolean;
}

export interface Product {
  id: string;
  business_id: string;
  name: string;
  description: string;
  base_price: number;
  stock_quantity: number;
  low_stock_threshold: number;
  prep_time_minutes: number;
  availability_status: ProductAvailability;
  admin_suspension_reason: string | null;
  is_featured: boolean;
  average_rating: number;
  total_reviews: number;
  total_sold: number;
  created_at: string;
  updated_at: string;
  business?: Business;
  product_images?: ProductImage[];
  product_variations?: ProductVariation[];
  product_categories?: { category: Category }[];
}

export interface SelectedOption {
  id: string;
  group_name: string;
  option_name: string;
  option_type: 'variation' | 'addon';
  price_delta: number;
}

export interface CartItem {
  cartItemId: string;
  product: Product;
  business: Business;
  quantity: number;
  selectedOptions: SelectedOption[];
  unitPriceWithOptions: number;
}

export interface OrderItem {
  id: string;
  order_id: string;
  product_id: string | null;
  product_name_snapshot: string;
  product_image_snapshot: string;
  unit_price_snapshot: number;
  quantity: number;
  selected_options: SelectedOption[];
  options_total: number;
  line_total: number;
}

export interface Transaction {
  id: string;
  order_id: string;
  customer_id: string | null;
  business_id: string | null;
  payment_method: PaymentMethod;
  amount: number;
  payment_status: PaymentStatus;
  confirmed_by: string | null;
  paid_at: string | null;
  notes: string | null;
  created_at: string;
}

export interface Reservation {
  id: string;
  order_id: string | null;
  customer_id: string | null;
  business_id: string | null;
  reservation_date: string;
  reservation_time: string;
  schedule_mode: ScheduleMode;
  guest_count: number;
  special_requests: string | null;
  reservation_status: ReservationStatus;
  rejection_reason: string | null;
  created_at: string;
  updated_at: string;
  business?: Business;
  customer?: Pick<Profile, 'id' | 'full_name' | 'mobile_number' | 'email' | 'avatar_url'>;
}

export interface OrderStatusHistory {
  id: string;
  order_id: string;
  status: string;
  changed_by: string | null;
  note: string | null;
  created_at: string;
}

export interface Order {
  id: string;
  order_number: string;
  customer_id: string | null;
  business_id: string | null;
  address_id: string | null;
  order_type: OrderType;
  schedule_mode: ScheduleMode;
  scheduled_for: string | null;
  order_status: OrderStatus;
  delivery_address_snapshot: string | null;
  delivery_lat: number | null;
  delivery_lng: number | null;
  distance_km: number | null;
  contact_number: string;
  order_instructions: string | null;
  customer_reference_image_url: string | null;
  promo_code: string | null;
  subtotal: number;
  delivery_fee: number;
  discount_amount: number;
  total_amount: number;
  rejection_reason: string | null;
  cancellation_reason: string | null;
  created_at: string;
  updated_at: string;
  business?: Business;
  customer?: Pick<Profile, 'id' | 'full_name' | 'mobile_number' | 'email' | 'avatar_url'>;
  order_items?: OrderItem[];
  transaction?: Transaction | Transaction[];
  reservation?: Reservation | Reservation[];
  order_status_history?: OrderStatusHistory[];
}

export interface Review {
  id: string;
  order_id: string;
  customer_id: string;
  reviewer_name: string;
  business_id: string;
  product_id: string | null;
  business_rating: number;
  product_rating: number | null;
  comment: string;
  photo_url: string | null;
  is_hidden_by_admin: boolean;
  created_at: string;
  business?: Pick<Business, 'id' | 'name'>;
  product?: Pick<Product, 'id' | 'name'>;
}

export interface Favorite {
  id: string;
  user_id: string;
  business_id: string | null;
  product_id: string | null;
  created_at: string;
  business?: Business;
  product?: Product;
}

export interface Notification {
  id: string;
  user_id: string;
  title: string;
  message: string;
  type: 'order' | 'reservation' | 'seller_status' | 'review' | 'announcement' | 'inventory' | 'system';
  related_id: string | null;
  is_read: boolean;
  created_at: string;
}

export interface Announcement {
  id: string;
  created_by: string;
  title: string;
  content: string;
  target_audience: 'all' | 'customers' | 'sellers';
  is_active: boolean;
  created_at: string;
}

export interface Promotion {
  id: string;
  business_id: string | null;
  code: string;
  title: string;
  description: string | null;
  discount_type: 'percentage' | 'fixed';
  discount_value: number;
  min_order_amount: number;
  starts_at: string;
  expires_at: string | null;
  is_active: boolean;
  created_at: string;
}

export interface AuditLog {
  id: string;
  admin_id: string;
  action: string;
  entity_type: string;
  entity_id: string | null;
  details: Record<string, unknown>;
  created_at: string;
  admin?: Pick<Profile, 'full_name' | 'email'>;
}

export interface OrderMessage {
  id: string;
  order_id: string;
  sender_id: string;
  content: string;
  created_at: string;
}

export interface SellerDashboardSummary {
  business_id: string;
  owner_id: string;
  business_name: string;
  approval_status: ApprovalStatus;
  store_status: StoreStatus;
  total_orders: number;
  pending_orders: number;
  completed_orders: number;
  total_sales: number;
  total_products: number;
  available_products: number;
  unavailable_products: number;
  sold_out_products: number;
  active_reservations: number;
}

export interface AdminDashboardSummary {
  total_customers: number;
  total_sellers: number;
  total_businesses: number;
  pending_businesses: number;
  approved_businesses: number;
  suspended_businesses: number;
  total_products: number;
  pending_orders: number;
  completed_orders: number;
  total_transactions: number;
  confirmed_revenue: number;
  gross_order_volume: number;
}
