import {
  AlertTriangle,
  BarChart3,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  Download,
  Edit3,
  LayoutDashboard,
  MapPin,
  MessageSquare,
  Package,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Store,
  Tag,
  Trash2,
  Truck,
  UserCog,
  XCircle,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import { OrderMessagesDrawer } from '../../components/common/OrderMessagesDrawer';
import { ProfileSettingsPanel } from '../../components/common/ProfileSettingsPanel';
import { Tilt4DCard } from '../../components/common/Tilt4DCard';
import { UserAvatar } from '../../components/common/UserAvatar';
import {
  OrderStatusBadge,
  ProductStatusBadge,
  StoreStatusBadge,
} from '../../components/common/StatusBadge';
import {
  DashboardLayout,
  type SidebarNavItem,
} from '../../components/layout/DashboardLayout';
import { ProductEditorModal } from '../../components/seller/ProductEditorModal';
import { SellerOnboardingForm } from '../../components/seller/SellerOnboardingForm';
import { useAuth } from '../../context/AuthContext';
import { useMediaViewer } from '../../context/MediaViewerContext';
import { useSessionDraft } from '../../hooks/useSessionDraft';
import {
  deleteOwnAccountSafe,
  deleteOwnStoreSafe,
  submitSellerReregistrationSafe,
} from '../../lib/account';
import { downloadCsvReport } from '../../lib/csv';
import {
  evaluateStoreOpenStatus,
  formatCurrency,
  formatDistanceLabel,
  formatTime12h,
} from '../../lib/geo';
import { supabase } from '../../lib/supabase';
import type {
  Business,
  Category,
  Order,
  Product,
  ProductAvailability,
  Promotion,
  Reservation,
  SellerDashboardSummary,
  Transaction,
} from '../../types/database';

export function SellerDashboardPage() {
  const { user, profile, signOut, refreshProfile } = useAuth();
  const { openImageViewer, openSingleImage, openUserProfile, openDeliveryRoute } =
    useMediaViewer();
  const routerLoc = useLocation();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useSessionDraft('seller_active_tab', 'overview');
  const [onboardingTab, setOnboardingTab] = useSessionDraft<'business' | 'profile'>(
    'seller_onboarding_tab',
    'business'
  );
  const [loading, setLoading] = useState(true);

  const [business, setBusiness] = useState<Business | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [promotions, setPromotions] = useState<Promotion[]>([]);
  const [summary, setSummary] = useState<SellerDashboardSummary | null>(null);

  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<Product | null>(null);
  const [rejectOrderTarget, setRejectOrderTarget] = useState<Order | null>(null);
  const [chatOrder, setChatOrder] = useState<Order | null>(null);

  const [productSearch, setProductSearch] = useState('');
  const [productStatusFilter, setProductStatusFilter] = useState<string>('ALL');
  const [orderStatusFilter, setOrderStatusFilter] = useState<string>('ALL');
  const [actionError, setActionError] = useState<string | null>(null);
  const [appealNote, setAppealNote] = useSessionDraft('seller_appeal_note', '');
  const appealBusyRef = useRef(false);
  const [appealSuccess, setAppealSuccess] = useState<string | null>(null);
  const [deleteStoreDialogOpen, setDeleteStoreDialogOpen] = useState(false);
  const [deleteAccountDialogOpen, setDeleteAccountDialogOpen] = useState(false);

  // Promo form state persisted across tab switches
  const [promoCode, setPromoCode] = useSessionDraft('seller_promo_code', '');
  const [promoTitle, setPromoTitle] = useSessionDraft('seller_promo_title', '');
  const [promoType, setPromoType] = useSessionDraft<'percentage' | 'fixed'>(
    'seller_promo_type',
    'percentage'
  );
  const [promoValue, setPromoValue] = useSessionDraft('seller_promo_val', '10');
  const [promoMinOrder, setPromoMinOrder] = useSessionDraft('seller_promo_min', '100');

  const loadSellerData = useCallback(async (silent = false) => {
    if (!user) return;
    if (!silent) setLoading(true);
    try {
      const [{ data: cats }, { data: biz }] = await Promise.all([
        supabase
          .from('categories')
          .select('*')
          .eq('is_archived', false)
          .order('display_order'),
        supabase
          .from('businesses')
          .select('*, business_categories(category:categories(*))')
          .eq('owner_id', user.id)
          .maybeSingle(),
      ]);

      if (cats) setCategories(cats as Category[]);
      const myBiz = biz as Business | null;
      setBusiness(myBiz);

      if (!myBiz) {
        setLoading(false);
        return;
      }

      const [
        { data: prods },
        { data: ords },
        { data: resvs },
        { data: promos },
        { data: sumRow },
      ] = await Promise.all([
        supabase
          .from('products')
          .select(
            '*, product_images(*), product_variations(*), product_categories(category:categories(*))'
          )
          .eq('business_id', myBiz.id)
          .order('created_at', { ascending: false }),
        supabase
          .from('orders')
          .select(
            '*, customer:profiles!orders_customer_id_fkey(id, full_name, avatar_url, mobile_number, email), order_items(*), transaction:transactions(*), reservation:reservations(*)'
          )
          .eq('business_id', myBiz.id)
          .order('created_at', { ascending: false }),
        supabase
          .from('reservations')
          .select('*, customer:profiles!reservations_customer_id_fkey(id, full_name, avatar_url, mobile_number, email)')
          .eq('business_id', myBiz.id)
          .order('reservation_date', { ascending: true }),
        supabase
          .from('promotions')
          .select('*')
          .eq('business_id', myBiz.id)
          .order('created_at', { ascending: false }),
        supabase
          .from('seller_dashboard_summary')
          .select('*')
          .eq('business_id', myBiz.id)
          .maybeSingle(),
      ]);

      if (prods) setProducts(prods as Product[]);
      if (ords) setOrders(ords as Order[]);
      if (resvs) setReservations(resvs as Reservation[]);
      if (promos) setPromotions(promos as Promotion[]);
      if (sumRow) setSummary(sumRow as SellerDashboardSummary);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void loadSellerData();
  }, [loadSellerData]);

  // Deep-link from clicked notifications (?tab=orders&chatOrderId=... etc.)
  useEffect(() => {
    if (!routerLoc.search) return;
    const params = new URLSearchParams(routerLoc.search);
    const tabParam = params.get('tab');
    const chatOrderId = params.get('chatOrderId');
    const orderIdParam = params.get('orderId');

    const allowedTabs = new Set([
      'overview',
      'products',
      'orders',
      'reservations',
      'reports',
      'promotions',
      'business',
    ]);
    if (tabParam && allowedTabs.has(tabParam)) {
      setActiveTab(tabParam);
    }

    if (chatOrderId || orderIdParam) {
      setOrderStatusFilter('ALL');
    }

    if (chatOrderId) {
      if (loading) return;
      const matched = orders.find((o) => o.id === chatOrderId);
      if (matched) {
        setActiveTab('orders');
        setChatOrder(matched);
      }
      navigate('/seller', { replace: true });
      return;
    }

    if (orderIdParam || tabParam) {
      navigate('/seller', { replace: true });
    }
  }, [loading, navigate, orders, routerLoc.search, setActiveTab]);

  // Real-time incoming orders subscription
  useEffect(() => {
    if (!business) return;
    const ch = supabase
      .channel(`seller-orders:${business.id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'orders',
          filter: `business_id=eq.${business.id}`,
        },
        () => {
          void loadSellerData(true);
        }
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(ch);
    };
  }, [business, loadSellerData]);

  const toggleStoreOpen = async (nextStatus: 'open' | 'closed' | 'temporarily_hidden') => {
    if (!business) return;
    setActionError(null);
    const { error } = await supabase
      .from('businesses')
      .update({
        store_status: nextStatus,
        manual_override_closed: nextStatus === 'closed',
      })
      .eq('id', business.id);
    if (error) setActionError(error.message);
    else await loadSellerData();
  };

  const quickUpdateAvailability = async (
    product: Product,
    nextStatus: ProductAvailability
  ) => {
    setActionError(null);
    const { error } = await supabase
      .from('products')
      .update({ availability_status: nextStatus })
      .eq('id', product.id);
    if (error) setActionError(error.message);
    else await loadSellerData();
  };

  const handleOrderStatusChange = async (
    order: Order,
    nextStatus: string,
    reason?: string
  ) => {
    setActionError(null);
    const { error } = await supabase.rpc('update_order_status_secure', {
      p_order_id: order.id,
      p_new_status: nextStatus,
      p_reason: reason ?? null,
    });
    if (error) setActionError(error.message);
    else await loadSellerData();
  };

  const handleConfirmCashPaid = async (orderId: string) => {
    setActionError(null);
    const { error } = await supabase.rpc('confirm_cash_payment_secure', {
      p_order_id: orderId,
      p_payment_status: 'paid',
      p_notes: 'Cash received by seller',
    });
    if (error) setActionError(error.message);
    else await loadSellerData();
  };

  const handleCreatePromo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!business || !user || !promoCode.trim() || !promoTitle.trim()) return;
    setActionError(null);
    const { error } = await supabase.from('promotions').insert({
      business_id: business.id,
      code: promoCode.trim().toUpperCase(),
      title: promoTitle.trim(),
      discount_type: promoType,
      discount_value: Number(promoValue || 10),
      min_order_amount: Number(promoMinOrder || 0),
      created_by: user.id,
    });
    if (error) setActionError(error.message);
    else {
      setPromoCode('');
      setPromoTitle('');
      await loadSellerData();
    }
  };

  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      const matchesStatus =
        productStatusFilter === 'ALL' || p.availability_status === productStatusFilter;
      const q = productSearch.toLowerCase();
      const matchesSearch =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q);
      return matchesStatus && matchesSearch;
    });
  }, [products, productSearch, productStatusFilter]);

  const filteredOrders = useMemo(() => {
    return orders.filter(
      (o) => orderStatusFilter === 'ALL' || o.order_status === orderStatusFilter
    );
  }, [orders, orderStatusFilter]);

  const salesMetrics = useMemo(() => {
    const now = new Date();
    const todayStr = now.toISOString().slice(0, 10);
    const weekAgo = new Date(now.getTime() - 7 * 86400000);
    const monthPrefix = todayStr.slice(0, 7);

    let daily = 0;
    let weekly = 0;
    let monthly = 0;
    for (const o of orders) {
      if (o.order_status === 'cancelled' || o.order_status === 'rejected') continue;
      const tx = Array.isArray(o.transaction) ? o.transaction[0] : o.transaction;
      if (tx?.payment_status !== 'paid' && o.order_status !== 'completed') continue;
      const amt = Number(o.total_amount);
      if (o.created_at.slice(0, 10) === todayStr) daily += amt;
      if (new Date(o.created_at) >= weekAgo) weekly += amt;
      if (o.created_at.startsWith(monthPrefix)) monthly += amt;
    }
    const bestSellers = [...products]
      .sort((a, b) => b.total_sold - a.total_sold)
      .slice(0, 5);
    return { daily, weekly, monthly, bestSellers };
  }, [orders, products]);

  const pendingOrdersCount = orders.filter((o) => o.order_status === 'pending').length;

  const navItems: SidebarNavItem[] = [
    { id: 'overview', label: 'Seller Dashboard', icon: <LayoutDashboard className="h-4 w-4" /> },
    { id: 'products', label: 'My Products', icon: <Package className="h-4 w-4" /> },
    {
      id: 'orders',
      label: 'Orders',
      icon: <ClipboardList className="h-4 w-4" />,
      badge: pendingOrdersCount,
    },
    { id: 'reservations', label: 'Reservations', icon: <CalendarClock className="h-4 w-4" /> },
    { id: 'reports', label: 'Sales & Reports', icon: <BarChart3 className="h-4 w-4" /> },
    { id: 'promotions', label: 'Promotions', icon: <Tag className="h-4 w-4" /> },
    { id: 'business', label: 'Business Info', icon: <Store className="h-4 w-4" /> },
    { id: 'profile', label: 'My Profile', icon: <UserCog className="h-4 w-4" /> },
  ];

  const getPrimaryImage = (p: Product) => {
    const imgs = [...(p.product_images ?? [])].sort(
      (a, b) => Number(b.is_primary) - Number(a.is_primary) || a.display_order - b.display_order
    );
    return imgs[0]?.image_url || 'https://placehold.co/400x300?text=No+Image';
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#FCFBF9]">
        <div className="h-10 w-10 rounded-full border-4 border-[#FF6B00] border-t-transparent animate-spin" />
      </div>
    );
  }

  // Suspended Seller Recovery & Re-Registration Appeal Portal
  if (profile?.status === 'suspended') {
    const submitAppeal = async (e: React.FormEvent) => {
      e.preventDefault();
      if (appealBusyRef.current) return;
      setActionError(null);
      setAppealSuccess(null);
      appealBusyRef.current = true;
      try {
        const { error } = await submitSellerReregistrationSafe(
          appealNote.trim() || 'Requesting seller account review & reactivation.'
        );
        if (error) {
          setActionError(error);
          return;
        }
        setAppealSuccess(
          'Re-registration request sent to administrators! You will be notified once reviewed.'
        );
        await refreshProfile();
      } finally {
        appealBusyRef.current = false;
      }
    };

    return (
      <div className="min-h-screen bg-[#1C1917] text-white flex items-center justify-center p-4 relative overflow-hidden">
        <div className="pointer-events-none absolute -top-24 -left-20 h-80 w-80 rounded-full bg-[#FF6B00]/25 blur-[130px] animate-hg-aurora" />
        <div className="pointer-events-none absolute -bottom-24 right-0 h-80 w-80 rounded-full bg-red-500/20 blur-[130px] animate-hg-float-delayed" />

        <Tilt4DCard maxTilt={5} className="w-full max-w-xl relative z-10 rounded-3xl">
          <div className="rounded-3xl bg-[#1C1917]/95 backdrop-blur-xl border border-white/15 p-7 sm:p-8 shadow-2xl space-y-5">
            <div className="flex items-start gap-3">
              <div className="h-12 w-12 rounded-2xl bg-red-500/20 border border-red-500/40 flex items-center justify-center shrink-0">
                <AlertTriangle className="h-6 w-6 text-red-400" />
              </div>
              <div>
                <span className="inline-flex items-center gap-1 rounded-full bg-red-500/20 border border-red-500/30 px-2.5 py-0.5 text-[10px] font-extrabold uppercase text-red-300">
                  Seller Account Suspended
                </span>
                <h1 className="mt-1.5 text-xl font-extrabold">
                  Request Seller Re-Registration
                </h1>
                <p className="text-xs text-stone-400 mt-1">
                  Account: <strong className="text-white">{profile.email}</strong>
                </p>
              </div>
            </div>

            {profile.suspension_reason && (
              <div className="rounded-2xl bg-red-500/10 border border-red-500/30 p-3.5 text-xs text-red-200">
                <strong>Admin Reason:</strong> {profile.suspension_reason}
              </div>
            )}

            {profile.re_registration_requested && (
              <div className="rounded-2xl bg-amber-500/15 border border-amber-400/35 p-3.5 text-xs text-amber-200 space-y-1">
                <p className="font-extrabold flex items-center gap-1.5 text-amber-300">
                  <RefreshCw className="h-3.5 w-3.5" /> Re-Registration Request Pending Admin Review
                </p>
                {profile.re_registration_note && (
                  <p>Note sent: &ldquo;{profile.re_registration_note}&rdquo;</p>
                )}
                {profile.re_registration_requested_at && (
                  <p className="text-[11px] text-amber-300/80">
                    Submitted: {new Date(profile.re_registration_requested_at).toLocaleString()}
                  </p>
                )}
              </div>
            )}

            {actionError && (
              <div className="rounded-xl bg-red-500/20 border border-red-500/40 p-3 text-xs text-red-200">
                {actionError}
              </div>
            )}
            {appealSuccess && (
              <div className="rounded-xl bg-emerald-500/20 border border-emerald-500/40 p-3 text-xs text-emerald-200">
                {appealSuccess}
              </div>
            )}

            <form onSubmit={submitAppeal} className="space-y-3">
              <label className="block text-xs font-bold text-stone-300">
                Appeal / Re-Registration Message for Admin
              </label>
              <textarea
                rows={3}
                required
                value={appealNote}
                onChange={(e) => setAppealNote(e.target.value)}
                placeholder="Explain the improvements or request to re-register your seller account..."
                className="hg-dark-input w-full rounded-xl bg-white/10 border border-white/20 px-3.5 py-2.5 text-sm text-white focus:border-[#FF6B00] focus:outline-none"
              />
              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r bg-[#FF6B00] hover:bg-[#E55D00] py-3 text-xs font-extrabold text-white shadow-lg shadow-orange-500/25 cursor-pointer"
              >
                <RefreshCw className="h-4 w-4" />
                {profile.re_registration_requested
                  ? 'Update Re-Registration Request'
                  : 'Request Re-Registration Again'}
              </button>
            </form>

            <div className="pt-4 border-t border-zinc-800 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-2">
                {business && (
                  <button
                    type="button"
                    onClick={() => setDeleteStoreDialogOpen(true)}
                    className="inline-flex items-center gap-1 rounded-xl border border-red-500/40 bg-red-500/15 px-3 py-2 text-xs font-bold text-red-300 hover:bg-red-500/25 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Delete Store
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setDeleteAccountDialogOpen(true)}
                  className="inline-flex items-center gap-1 rounded-xl border border-red-500/40 bg-red-600/25 px-3 py-2 text-xs font-bold text-red-200 hover:bg-red-600/40 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Delete Account &amp; Start Fresh
                </button>
              </div>
              <button
                type="button"
                onClick={async () => {
                  await signOut();
                  navigate('/login', { replace: true });
                }}
                className="rounded-xl border border-zinc-700 px-4 py-2 text-xs font-bold text-stone-300 hover:bg-white/10 cursor-pointer"
              >
                Sign Out
              </button>
            </div>
          </div>
        </Tilt4DCard>

        <ConfirmDialog
          open={deleteStoreDialogOpen}
          title="Delete Your Store / Shop?"
          description="Your shop listing, menu items, and store promos will be permanently deleted while keeping your seller profile."
          confirmLabel="Yes, Delete Store"
          onCancel={() => setDeleteStoreDialogOpen(false)}
          onConfirm={async () => {
            const { error } = await deleteOwnStoreSafe(user?.id);
            setDeleteStoreDialogOpen(false);
            if (error) setActionError(error);
            else await loadSellerData(true);
          }}
        />

        <ConfirmDialog
          open={deleteAccountDialogOpen}
          title="Delete Seller Account & Register Fresh?"
          description="This permanently removes your suspended seller account and store so you can register cleanly as a new account."
          confirmLabel="Delete Account & Register"
          onCancel={() => setDeleteAccountDialogOpen(false)}
          onConfirm={async () => {
            const { error } = await deleteOwnAccountSafe(profile?.role);
            if (error) {
              setActionError(error);
              setDeleteAccountDialogOpen(false);
              return;
            }
            setDeleteAccountDialogOpen(false);
            await signOut();
            navigate('/register', { replace: true });
          }}
        />
      </div>
    );
  }

  // If seller hasn't registered a business yet, show Seller Registration form + My Profile
  if (!business) {
    return (
      <DashboardLayout
        roleBadge="Seller Onboarding"
        title="Seller Registration"
        subtitle="Submit your business profile and store location pin for administrator approval"
        navItems={[
          { id: 'business', label: 'Register Store', icon: <Store className="h-4 w-4" /> },
          { id: 'profile', label: 'My Profile', icon: <UserCog className="h-4 w-4" /> },
        ]}
        activeTab={onboardingTab}
        onTabChange={(id) => setOnboardingTab(id as 'business' | 'profile')}
      >
        {onboardingTab === 'profile' ? (
          <ProfileSettingsPanel />
        ) : (
          <SellerOnboardingForm categories={categories} onSaved={loadSellerData} />
        )}
      </DashboardLayout>
    );
  }

  const storeScheduleEval = evaluateStoreOpenStatus(business);

  return (
    <DashboardLayout
      roleBadge="Seller Portal"
      title={`Welcome, ${business.name}!`}
      subtitle={`${business.address_line}, ${business.city_municipality} • ${formatTime12h(business.opening_time)} - ${formatTime12h(business.closing_time)}`}
      navItems={navItems}
      activeTab={activeTab}
      onTabChange={setActiveTab}
      headerRight={
        business.approval_status === 'approved' && (
          <button
            type="button"
            onClick={() => {
              setEditingProduct(null);
              setProductModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#FF6B00] hover:bg-[#E55D00] px-3.5 py-2 text-xs font-bold text-white shadow-sm cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            Add Product
          </button>
        )
      }
    >
      {/* Approval Status & Store Availability Banner */}
      <div className="mb-6 rounded-2xl bg-white border border-[#E7E5E4] p-4 flex flex-wrap items-center justify-between gap-4 shadow-xs">
        <div className="flex flex-wrap items-center gap-3">
          <OrderStatusBadge status={business.approval_status} />
          <StoreStatusBadge
            status={business.store_status}
            isOpenNow={storeScheduleEval.isOpen}
          />
          <span className="text-xs text-[#6B7280] font-medium">
            {business.approval_status === 'pending' &&
              'Your application is pending administrator approval. Products can be added once approved.'}
            {business.approval_status === 'rejected' &&
              `Application rejected${business.rejection_reason ? `: "${business.rejection_reason}"` : '.'} Update your info or click Request Re-Registration.`}
            {business.approval_status === 'suspended' &&
              `Store suspended by administrator${business.rejection_reason ? `: "${business.rejection_reason}"` : '.'} Update details & submit re-registration.`}
            {business.approval_status === 'approved' &&
              (storeScheduleEval.isOpen
                ? 'Your business is visible and accepting customer orders.'
                : `Store currently not accepting immediate orders (${storeScheduleEval.reason}).`)}
          </span>
        </div>

        {(business.approval_status === 'rejected' ||
          business.approval_status === 'suspended') && (
          <button
            type="button"
            onClick={() => setActiveTab('business')}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#FF6B00] hover:bg-[#E55D00] px-3.5 py-2 text-xs font-extrabold text-white shadow-sm cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Request Re-Registration
          </button>
        )}

        {business.approval_status === 'approved' &&
          business.store_status !== 'suspended' && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => toggleStoreOpen('open')}
                className={`rounded-xl px-3 py-1.5 text-xs font-bold cursor-pointer transition ${
                  business.store_status === 'open'
                    ? 'bg-emerald-600 text-white'
                    : 'bg-[#FCFBF9] text-[#1C1917] hover:bg-zinc-200'
                }`}
              >
                Set Open
              </button>
              <button
                type="button"
                onClick={() => toggleStoreOpen('closed')}
                className={`rounded-xl px-3 py-1.5 text-xs font-bold cursor-pointer transition ${
                  business.store_status === 'closed'
                    ? 'bg-[#1C1917] text-white'
                    : 'bg-[#FCFBF9] text-[#1C1917] hover:bg-zinc-200'
                }`}
              >
                Close Store
              </button>
              <button
                type="button"
                onClick={() => toggleStoreOpen('temporarily_hidden')}
                className={`rounded-xl px-3 py-1.5 text-xs font-bold cursor-pointer transition ${
                  business.store_status === 'temporarily_hidden'
                    ? 'bg-amber-600 text-white'
                    : 'bg-[#FCFBF9] text-[#1C1917] hover:bg-zinc-200'
                }`}
              >
                Hide Temporarily
              </button>
            </div>
          )}
      </div>

      {actionError && (
        <div className="mb-4 rounded-xl bg-red-50 border border-red-200 p-3 text-xs font-semibold text-red-700">
          {actionError}
        </div>
      )}

      {/* OVERVIEW TAB */}
      {activeTab === 'overview' && (
        <div className="space-y-6 animate-hg-pop">
          {/* Storefront Visual Showcase Banner (4D Depth Card) */}
          <Tilt4DCard className="rounded-3xl" maxTilt={5} glowColor="rgba(249, 115, 22, 0.25)">
            <div
              className="relative rounded-3xl overflow-hidden bg-[#1C1917] text-white p-6 shadow-xl"
              style={{
                backgroundImage: `linear-gradient(115deg, rgba(17,17,20,0.92), rgba(24,24,27,0.75)), url("${
                  business.cover_url ||
                  'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=1400&q=80'
                }")`,
                backgroundSize: 'cover',
                backgroundPosition: 'center',
              }}
            >
              <div className="pointer-events-none absolute inset-x-0 top-0 h-1 hg-led-strip-seller" />
              <div className="pointer-events-none absolute -top-10 -left-10 h-36 w-36 rounded-full bg-amber-400/20 blur-3xl animate-hg-aurora" />
              <div className="pointer-events-none absolute -bottom-10 right-10 h-44 w-44 rounded-full bg-[#FF6B00]/30 blur-3xl animate-hg-float" />
              <div className="relative z-10 flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                  <img
                    src={
                      business.logo_url ||
                      'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=200&q=80'
                    }
                    alt={business.name}
                    onClick={() => {
                      if (business.logo_url || business.cover_url) {
                        openImageViewer(
                          [
                            ...(business.logo_url
                              ? [{ url: business.logo_url, caption: `${business.name} Logo` }]
                              : []),
                            ...(business.cover_url
                              ? [{ url: business.cover_url, caption: `${business.name} Cover` }]
                              : []),
                          ],
                          0
                        );
                      }
                    }}
                    className="h-16 w-16 rounded-2xl object-cover border-2 border-white/80 shadow-lg shrink-0 cursor-pointer hover:scale-105 transition"
                    title="Click to view store photos"
                  />
                  <div>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 backdrop-blur-md px-2.5 py-0.5 text-[10px] font-extrabold text-[#FF8C3A]">
                      STOREFRONT LIVE PULSE
                    </span>
                    <h2 className="mt-1 text-xl sm:text-2xl font-extrabold">{business.name}</h2>
                    <p className="text-xs text-stone-300 truncate max-w-md">
                      {business.description}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveTab('orders')}
                    className="rounded-xl bg-white/15 hover:bg-white/25 backdrop-blur-md border border-white/20 px-4 py-2 text-xs font-bold text-white cursor-pointer"
                  >
                    Incoming Orders ({pendingOrdersCount})
                  </button>
                  {business.approval_status === 'approved' && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingProduct(null);
                        setProductModalOpen(true);
                      }}
                      className="rounded-xl bg-[#FF6B00] hover:bg-[#E55D00] px-4 py-2 text-xs font-extrabold text-white shadow-lg shadow-orange-500/30 cursor-pointer"
                    >
                      + Add Menu Item
                    </button>
                  )}
                </div>
              </div>
            </div>
          </Tilt4DCard>

          {/* 3 Highlight KPI Cards with 4D Tilt & Bento Hover */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Tilt4DCard maxTilt={9} glowColor="rgba(16, 185, 129, 0.2)" className="rounded-2xl">
              <div className="h-full rounded-2xl bg-gradient-to-br from-emerald-50 to-teal-50 border border-emerald-200 p-5 hg-card-hover">
                <p className="text-xs font-bold text-emerald-800 uppercase tracking-wide">Total Sales</p>
                <p className="mt-2 text-3xl font-extrabold text-[#1C1917]">
                  {formatCurrency(summary?.total_sales ?? 0)}
                </p>
                <p className="mt-1 text-xs text-emerald-700">
                  {summary?.completed_orders ?? 0} completed orders
                </p>
              </div>
            </Tilt4DCard>
            <Tilt4DCard maxTilt={9} glowColor="rgba(249, 115, 22, 0.22)" className="rounded-2xl">
              <div className="h-full rounded-2xl bg-[#FFF4ED] border border-[#FF6B00]/25 p-5 hg-card-hover">
                <p className="text-xs font-bold text-orange-800 uppercase tracking-wide">Total Orders</p>
                <p className="mt-2 text-3xl font-extrabold text-[#1C1917]">
                  {summary?.total_orders ?? orders.length}
                </p>
                <p className="mt-1 text-xs text-orange-700">
                  {summary?.pending_orders ?? pendingOrdersCount} pending action
                </p>
              </div>
            </Tilt4DCard>
            <Tilt4DCard maxTilt={9} glowColor="rgba(113, 113, 122, 0.16)" className="rounded-2xl">
              <div className="h-full rounded-2xl bg-gradient-to-br from-zinc-100 to-zinc-50 border border-[#E7E5E4] p-5 hg-card-hover">
                <p className="text-xs font-bold text-[#1C1917] uppercase tracking-wide">Menu Products</p>
                <p className="mt-2 text-3xl font-extrabold text-[#1C1917]">
                  {summary?.total_products ?? products.length}
                </p>
                <p className="mt-1 text-xs text-[#6B7280]">
                  {summary?.available_products ?? 0} available •{' '}
                  {summary?.sold_out_products ?? 0} sold out
                </p>
              </div>
            </Tilt4DCard>
          </div>

          {/* Secondary Status Row */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-2xl bg-white border border-[#E7E5E4] p-4 hg-card-hover">
              <span className="text-[11px] font-semibold text-[#6B7280]">Available Items</span>
              <p className="text-xl font-extrabold text-emerald-600 mt-1">
                {summary?.available_products ?? 0}
              </p>
            </div>
            <div className="rounded-2xl bg-white border border-[#E7E5E4] p-4 hg-card-hover">
              <span className="text-[11px] font-semibold text-[#6B7280]">Unavailable</span>
              <p className="text-xl font-extrabold text-amber-600 mt-1">
                {summary?.unavailable_products ?? 0}
              </p>
            </div>
            <div className="rounded-2xl bg-white border border-[#E7E5E4] p-4 hg-card-hover">
              <span className="text-[11px] font-semibold text-[#6B7280]">Sold Out</span>
              <p className="text-xl font-extrabold text-red-600 mt-1">
                {summary?.sold_out_products ?? 0}
              </p>
            </div>
            <div className="rounded-2xl bg-white border border-[#E7E5E4] p-4 hg-card-hover">
              <span className="text-[11px] font-semibold text-[#6B7280]">Active Reservations</span>
              <p className="text-xl font-extrabold text-[#FF6B00] mt-1">
                {summary?.active_reservations ?? 0}
              </p>
            </div>
          </div>

          {/* Kitchen Visual Highlights Strip */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Tilt4DCard maxTilt={6} className="rounded-2xl">
              <div className="relative h-36 rounded-2xl overflow-hidden bg-[#1C1917] text-white p-4 flex flex-col justify-between shadow-md">
                <img
                  src="https://images.unsplash.com/photo-1552566626-52f8b828add9?auto=format&fit=crop&w=700&q=80"
                  alt=""
                  className="absolute inset-0 h-full w-full object-cover opacity-50"
                />
                <div className="relative z-10 flex items-center justify-between">
                  <span className="rounded-full bg-[#FF6B00] px-2.5 py-0.5 text-[10px] font-extrabold">
                    <Sparkles className="inline h-3 w-3 mr-1" /> Shop Rating
                  </span>
                </div>
                <div className="relative z-10">
                  <p className="text-2xl font-extrabold">
                    {Number(business.average_rating).toFixed(1)} ★
                  </p>
                  <p className="text-[11px] text-stone-200">
                    {business.total_reviews} verified customer reviews
                  </p>
                </div>
              </div>
            </Tilt4DCard>

            <Tilt4DCard maxTilt={6} className="rounded-2xl">
              <div className="relative h-36 rounded-2xl overflow-hidden bg-[#1C1917] text-white p-4 flex flex-col justify-between shadow-md">
                <img
                  src="https://images.unsplash.com/photo-1526367790999-0150786686a2?auto=format&fit=crop&w=700&q=80"
                  alt=""
                  className="absolute inset-0 h-full w-full object-cover opacity-50"
                />
                <div className="relative z-10 flex items-center gap-1.5 text-[10px] font-extrabold text-amber-300 uppercase">
                  <Truck className="h-3.5 w-3.5" /> Fulfillment &amp; Radius
                </div>
                <div className="relative z-10">
                  <p className="text-lg font-extrabold">
                    {formatCurrency(business.delivery_fee)} fee • {business.delivery_radius_km} km
                  </p>
                  <p className="text-[11px] text-stone-200">
                    {[
                      business.supports_delivery && 'Delivery',
                      business.supports_pickup && 'Pickup',
                      business.supports_reservation && 'Dine-In',
                    ]
                      .filter(Boolean)
                      .join(' • ')}
                  </p>
                </div>
              </div>
            </Tilt4DCard>

            <Tilt4DCard maxTilt={6} className="rounded-2xl">
              <div className="relative h-36 rounded-2xl overflow-hidden bg-[#1C1917] text-white p-4 flex flex-col justify-between shadow-md">
                <img
                  src={
                    salesMetrics.bestSellers[0]
                      ? getPrimaryImage(salesMetrics.bestSellers[0])
                      : 'https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=700&q=80'
                  }
                  alt=""
                  className="absolute inset-0 h-full w-full object-cover opacity-55"
                />
                <span className="relative z-10 w-fit rounded-full bg-emerald-500 px-2.5 py-0.5 text-[10px] font-extrabold">
                  TOP SELLER
                </span>
                <div className="relative z-10">
                  <p className="text-base font-extrabold truncate">
                    {salesMetrics.bestSellers[0]?.name ?? 'No orders yet'}
                  </p>
                  <p className="text-[11px] text-stone-200">
                    {salesMetrics.bestSellers[0]
                      ? `${salesMetrics.bestSellers[0].total_sold} units sold`
                      : 'Publish items with photos to start selling'}
                  </p>
                </div>
              </div>
            </Tilt4DCard>
          </div>

          {/* Your Products Preview */}
          <div className="rounded-3xl bg-white border border-[#E7E5E4] p-6 hg-warm-shadow">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-extrabold text-[#1C1917]">Your Products</h2>
              <button
                type="button"
                onClick={() => setActiveTab('products')}
                className="text-xs font-bold text-[#FF6B00] hover:underline cursor-pointer"
              >
                View All &rarr;
              </button>
            </div>

            {products.length === 0 ? (
              <div className="text-center py-8 text-sm text-[#6B7280]">
                No menu products added yet.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {products.slice(0, 4).map((p) => (
                  <div
                    key={p.id}
                    className="rounded-2xl border border-[#E7E5E4] p-3 hover:shadow-md transition bg-white"
                  >
                    <img
                      src={getPrimaryImage(p)}
                      alt={p.name}
                      className="h-32 w-full rounded-xl object-cover bg-[#FCFBF9]"
                    />
                    <h3 className="mt-2.5 text-sm font-bold text-[#1C1917] truncate">
                      {p.name}
                    </h3>
                    <div className="mt-1 flex items-center justify-between">
                      <span className="text-sm font-extrabold text-[#FF6B00]">
                        {formatCurrency(p.base_price)}
                      </span>
                      <ProductStatusBadge status={p.availability_status} />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* MY PRODUCTS TAB */}
      {activeTab === 'products' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-1 min-w-[240px] items-center gap-2">
              <div className="relative flex-1 max-w-sm">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#6B7280]" />
                <input
                  type="text"
                  value={productSearch}
                  onChange={(e) => setProductSearch(e.target.value)}
                  placeholder="Search your menu items..."
                  className="w-full rounded-xl border border-[#E7E5E4] bg-white pl-9 pr-3 py-2 text-sm focus:border-[#FF6B00] focus:outline-none"
                />
              </div>
              <select
                value={productStatusFilter}
                onChange={(e) => setProductStatusFilter(e.target.value)}
                className="rounded-xl border border-[#E7E5E4] bg-white px-3 py-2 text-xs font-semibold"
              >
                <option value="ALL">All Statuses</option>
                <option value="AVAILABLE">Available</option>
                <option value="UNAVAILABLE">Unavailable</option>
                <option value="SOLD_OUT">Sold Out</option>
                <option value="ARCHIVED">Archived</option>
              </select>
            </div>

            {business.approval_status === 'approved' && (
              <button
                type="button"
                onClick={() => {
                  setEditingProduct(null);
                  setProductModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#FF6B00] hover:bg-[#E55D00] px-4 py-2 text-xs font-bold text-white cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                Add Product
              </button>
            )}
          </div>

          {filteredProducts.length === 0 ? (
            <div className="rounded-3xl bg-white border border-[#E7E5E4] p-12 text-center hg-warm-shadow">
              <Package className="h-10 w-10 text-stone-300 mx-auto" />
              <h3 className="mt-3 text-base font-bold text-[#1C1917]">
                No products match your filter
              </h3>
              <p className="mt-1 text-xs text-[#6B7280]">
                Add food or drink items with clear product pictures so customers can order.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {filteredProducts.map((p) => (
                <div
                  key={p.id}
                  className="rounded-2xl bg-white border border-[#E7E5E4] p-3.5 flex flex-col justify-between shadow-xs"
                >
                  <div>
                    <div className="relative">
                      <img
                        src={getPrimaryImage(p)}
                        alt={p.name}
                        onClick={() => {
                          const imgs = (p.product_images ?? []).map((img) => ({
                            url: img.image_url,
                            caption: p.name,
                          }));
                          openImageViewer(
                            imgs.length > 0 ? imgs : [{ url: getPrimaryImage(p), caption: p.name }],
                            0
                          );
                        }}
                        className="h-40 w-full rounded-xl object-cover bg-[#FCFBF9] cursor-pointer hover:opacity-95 transition"
                        title="Click to view product photos"
                      />
                      <span className="absolute top-2 right-2 rounded-lg bg-black/70 px-2 py-0.5 text-[10px] font-bold text-white">
                        Stock: {p.stock_quantity}
                      </span>
                    </div>
                    <h3 className="mt-3 text-sm font-extrabold text-[#1C1917] truncate">
                      {p.name}
                    </h3>
                    <p className="text-xs text-[#6B7280] line-clamp-2 mt-0.5">
                      {p.description}
                    </p>
                    <div className="mt-2.5 flex items-center justify-between">
                      <span className="text-base font-extrabold text-[#FF6B00]">
                        {formatCurrency(p.base_price)}
                      </span>
                      <ProductStatusBadge status={p.availability_status} />
                    </div>
                    {p.availability_status === 'ADMIN_SUSPENDED' && p.admin_suspension_reason && (
                      <p className="mt-2 text-[11px] text-red-600 bg-red-50 rounded-lg p-2">
                        Suspended: {p.admin_suspension_reason}
                      </p>
                    )}
                  </div>

                  <div className="mt-3 pt-3 border-t border-[#E7E5E4] space-y-2">
                    {p.availability_status !== 'ADMIN_SUSPENDED' && (
                      <select
                        value={p.availability_status}
                        onChange={(e) =>
                          quickUpdateAvailability(p, e.target.value as ProductAvailability)
                        }
                        className="w-full rounded-xl border border-[#E7E5E4] bg-[#FCFBF9] px-2.5 py-1.5 text-xs font-semibold"
                      >
                        <option value="AVAILABLE">Mark Available</option>
                        <option value="UNAVAILABLE">Mark Unavailable</option>
                        <option value="SOLD_OUT">Mark Sold Out</option>
                        <option value="ARCHIVED">Archive Item</option>
                      </select>
                    )}

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingProduct(p);
                          setProductModalOpen(true);
                        }}
                        className="inline-flex items-center justify-center gap-1 rounded-xl border border-[#E7E5E4] py-1.5 text-xs font-bold text-[#1C1917] hover:bg-[#FCFBF9] cursor-pointer"
                      >
                        <Edit3 className="h-3.5 w-3.5" /> Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => setArchiveTarget(p)}
                        className="inline-flex items-center justify-center gap-1 rounded-xl border border-red-200 bg-red-50 py-1.5 text-xs font-bold text-red-600 hover:bg-red-100 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" /> Remove
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ORDERS TAB */}
      {activeTab === 'orders' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {[
              'ALL',
              'pending',
              'confirmed',
              'preparing',
              'ready_for_pickup',
              'out_for_delivery',
              'completed',
              'cancelled',
              'rejected',
            ].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setOrderStatusFilter(st)}
                className={`rounded-xl px-3 py-1.5 text-xs font-bold capitalize cursor-pointer ${
                  orderStatusFilter === st
                    ? 'bg-[#FF6B00] text-white'
                    : 'bg-white border border-[#E7E5E4] text-[#1C1917]'
                }`}
              >
                {st.replace(/_/g, ' ')}
              </button>
            ))}
          </div>

          {filteredOrders.length === 0 ? (
            <div className="rounded-3xl bg-white border border-[#E7E5E4] p-10 text-center text-sm text-[#6B7280] hg-warm-shadow">
              No orders in this status yet.
            </div>
          ) : (
            <div className="space-y-4">
              {filteredOrders.map((order) => {
                const tx = Array.isArray(order.transaction)
                  ? order.transaction[0]
                  : (order.transaction as Transaction | undefined);

                return (
                  <div
                    key={order.id}
                    className="rounded-3xl bg-white border border-[#E7E5E4] p-5 hg-warm-shadow space-y-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E7E5E4] pb-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-extrabold text-[#1C1917]">
                            {order.order_number}
                          </span>
                          <OrderStatusBadge status={order.order_status} />
                          <span className="rounded-full bg-[#FCFBF9] px-2.5 py-0.5 text-[11px] font-bold uppercase text-[#1C1917]">
                            {order.order_type}
                          </span>
                          <span className="rounded-full bg-[#FFF4ED] px-2.5 py-0.5 text-[11px] font-bold text-[#FF6B00]">
                            {order.schedule_mode === 'scheduled' && order.scheduled_for
                              ? `Scheduled: ${new Date(order.scheduled_for).toLocaleString()}`
                              : 'Right Away (ASAP)'}
                          </span>
                        </div>
                        <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-[#6B7280]">
                          {order.customer?.id ? (
                            <button
                              type="button"
                              onClick={() =>
                                openUserProfile(order.customer!.id, {
                                  fallbackName: order.customer?.full_name,
                                  fallbackAvatar: order.customer?.avatar_url,
                                  fallbackRole: 'customer',
                                  storeName: business.name,
                                  storeLat: business.latitude,
                                  storeLng: business.longitude,
                                  orderNumber: order.order_number,
                                  deliveryContact:
                                    order.contact_number || order.customer?.mobile_number,
                                  deliveryAddress: order.delivery_address_snapshot,
                                  deliveryInstructions: order.order_instructions,
                                  deliveryLat: order.delivery_lat,
                                  deliveryLng: order.delivery_lng,
                                })
                              }
                              className="inline-flex items-center gap-2 rounded-full bg-[#FFF4ED] border border-[#FF6B00]/25 px-2.5 py-1 text-xs font-bold text-[#1C1917] hover:border-[#FF6B00] transition cursor-pointer"
                            >
                              <UserAvatar
                                avatarUrl={order.customer.avatar_url}
                                fullName={order.customer.full_name}
                                size="sm"
                              />
                              <span>{order.customer.full_name}</span>
                              <span className="text-[10px] font-semibold text-[#FF6B00]">
                                • View Customer Info
                              </span>
                            </button>
                          ) : (
                            <span>
                              Customer: <strong>{order.customer?.full_name || 'Guest'}</strong>
                            </span>
                          )}
                          <span>
                            • Contact: <strong className="text-[#1C1917]">{order.contact_number}</strong>
                            {order.distance_km != null &&
                              ` • ${formatDistanceLabel(order.distance_km)}`}
                          </span>
                        </div>
                      </div>

                      <div className="text-right">
                        <p className="text-lg font-extrabold text-[#FF6B00]">
                          {formatCurrency(order.total_amount)}
                        </p>
                        {tx && (
                          <div className="mt-0.5 flex items-center justify-end gap-1.5">
                            <span className="text-[11px] text-[#6B7280] capitalize">
                              {tx.payment_method.replace(/_/g, ' ')}
                            </span>
                            <OrderStatusBadge status={tx.payment_status} />
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Expected Product Pictures & Items */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div className="space-y-2">
                        <p className="text-[11px] font-bold uppercase tracking-wide text-[#6B7280]">
                          Ordered Items (Expected Food / Drink)
                        </p>
                        {(order.order_items ?? []).map((item) => (
                          <div
                            key={item.id}
                            className="flex items-center gap-3 rounded-xl border border-[#E7E5E4] bg-[#FCFBF9] p-2"
                          >
                            <img
                              src={
                                item.product_image_snapshot ||
                                'https://placehold.co/80x80?text=Food'
                              }
                              alt={item.product_name_snapshot}
                              onClick={() => {
                                if (item.product_image_snapshot) {
                                  openSingleImage(
                                    item.product_image_snapshot,
                                    item.product_name_snapshot
                                  );
                                }
                              }}
                              className="h-14 w-14 rounded-lg object-cover shrink-0 bg-white border border-[#E7E5E4] cursor-pointer hover:scale-105 transition"
                            />
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-bold text-[#1C1917] truncate">
                                {item.quantity}× {item.product_name_snapshot}
                              </p>
                              {Array.isArray(item.selected_options) &&
                                item.selected_options.length > 0 && (
                                  <p className="text-[11px] text-[#6B7280] truncate">
                                    {item.selected_options
                                      .map((o) => `${o.group_name}: ${o.option_name}`)
                                      .join(', ')}
                                  </p>
                                )}
                            </div>
                            <span className="text-xs font-bold text-[#1C1917]">
                              {formatCurrency(item.line_total)}
                            </span>
                          </div>
                        ))}
                      </div>

                      <div className="space-y-2 text-xs">
                        {order.delivery_address_snapshot && (
                          <div className="rounded-xl bg-[#FCFBF9] border border-[#E7E5E4] p-3">
                            <p className="font-bold text-[#1C1917] flex items-center gap-1">
                              <MapPin className="h-3.5 w-3.5 text-[#FF6B00]" />
                              Delivery Pin &amp; Address
                            </p>
                            <p className="text-[#6B7280] mt-1">
                              {order.delivery_address_snapshot}
                            </p>
                            {order.delivery_lat != null && order.delivery_lng != null && (
                              <button
                                type="button"
                                onClick={() =>
                                  openDeliveryRoute({
                                    orderNumber: order.order_number,
                                    storeName: business.name,
                                    storeAddress: `${business.address_line}, ${business.city_municipality}`,
                                    storeLat: business.latitude,
                                    storeLng: business.longitude,
                                    customerName: order.customer?.full_name || 'Customer',
                                    deliveryAddress: order.delivery_address_snapshot,
                                    deliveryInstructions: order.order_instructions,
                                    deliveryLat: order.delivery_lat!,
                                    deliveryLng: order.delivery_lng!,
                                  })
                                }
                                className="inline-flex items-center gap-1 mt-1.5 font-bold text-[#FF6B00] hover:underline cursor-pointer"
                              >
                                Open Delivery Pin on Map &rarr;
                              </button>
                            )}
                          </div>
                        )}

                        {order.order_instructions && (
                          <div className="rounded-xl bg-[#FFF4ED] border border-[#FF6B00]/20 p-2.5 text-[#1C1917]">
                            <strong>Customer Note:</strong> {order.order_instructions}
                          </div>
                        )}

                        {order.customer_reference_image_url && (
                          <div className="rounded-xl border border-[#E7E5E4] p-2.5 flex items-center gap-3">
                            <img
                              src={order.customer_reference_image_url}
                              alt="Customer reference"
                              onClick={() =>
                                openSingleImage(
                                  order.customer_reference_image_url!,
                                  `Customer Reference (${order.order_number})`
                                )
                              }
                              className="h-16 w-16 rounded-lg object-cover border border-[#E7E5E4] cursor-pointer hover:scale-105 transition"
                            />
                            <div>
                              <p className="font-bold text-[#1C1917]">
                                Customer Uploaded Reference Photo
                              </p>
                              <button
                                type="button"
                                onClick={() =>
                                  openSingleImage(
                                    order.customer_reference_image_url!,
                                    `Customer Reference (${order.order_number})`
                                  )
                                }
                                className="text-[#FF6B00] font-semibold hover:underline cursor-pointer"
                              >
                                View Full Image
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Seller Order Action Buttons */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E7E5E4]">
                      <button
                        type="button"
                        onClick={() => setChatOrder(order)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-[#E7E5E4] px-3 py-1.5 text-xs font-bold text-[#1C1917] hover:bg-[#FCFBF9] cursor-pointer"
                      >
                        <MessageSquare className="h-3.5 w-3.5" />
                        Message Customer
                      </button>

                      <div className="flex flex-wrap gap-2">
                        {tx && tx.payment_status === 'unpaid' && order.order_status !== 'cancelled' && order.order_status !== 'rejected' && (
                          <button
                            type="button"
                            onClick={() => handleConfirmCashPaid(order.id)}
                            className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Confirm Cash Paid
                          </button>
                        )}

                        {order.order_status === 'pending' && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleOrderStatusChange(order, 'confirmed')}
                              className="rounded-xl bg-[#FF6B00] hover:bg-[#E55D00] px-3.5 py-1.5 text-xs font-bold text-white cursor-pointer"
                            >
                              Accept Order
                            </button>
                            <button
                              type="button"
                              onClick={() => setRejectOrderTarget(order)}
                              className="rounded-xl bg-red-600 hover:bg-red-700 px-3.5 py-1.5 text-xs font-bold text-white cursor-pointer"
                            >
                              Reject
                            </button>
                          </>
                        )}

                        {order.order_status === 'confirmed' && (
                          <button
                            type="button"
                            onClick={() => handleOrderStatusChange(order, 'preparing')}
                            className="rounded-xl bg-amber-600 hover:bg-amber-700 px-3.5 py-1.5 text-xs font-bold text-white cursor-pointer"
                          >
                            Start Preparing
                          </button>
                        )}

                        {order.order_status === 'preparing' &&
                          order.order_type === 'pickup' && (
                            <button
                              type="button"
                              onClick={() =>
                                handleOrderStatusChange(order, 'ready_for_pickup')
                              }
                              className="rounded-xl bg-indigo-600 hover:bg-indigo-700 px-3.5 py-1.5 text-xs font-bold text-white cursor-pointer"
                            >
                              Ready for Pickup
                            </button>
                          )}

                        {order.order_status === 'preparing' &&
                          order.order_type === 'delivery' && (
                            <button
                              type="button"
                              onClick={() =>
                                handleOrderStatusChange(order, 'out_for_delivery')
                              }
                              className="rounded-xl bg-purple-600 hover:bg-purple-700 px-3.5 py-1.5 text-xs font-bold text-white cursor-pointer"
                            >
                              Out for Delivery
                            </button>
                          )}

                        {['ready_for_pickup', 'out_for_delivery', 'preparing'].includes(
                          order.order_status
                        ) && (
                          <button
                            type="button"
                            onClick={() => handleOrderStatusChange(order, 'completed')}
                            className="rounded-xl bg-emerald-600 hover:bg-emerald-700 px-3.5 py-1.5 text-xs font-bold text-white cursor-pointer"
                          >
                            Mark Completed
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* RESERVATIONS TAB */}
      {activeTab === 'reservations' && (
        <div className="rounded-3xl bg-white border border-[#E7E5E4] p-6 hg-warm-shadow">
          <h2 className="text-base font-extrabold text-[#1C1917] mb-4">
            Dine-In Reservations
          </h2>
          {reservations.length === 0 ? (
            <p className="text-sm text-[#6B7280] text-center py-8">
              No reservations submitted yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E7E5E4] text-[#6B7280] uppercase">
                    <th className="py-3 pr-4">Customer</th>
                    <th className="py-3 pr-4">Schedule</th>
                    <th className="py-3 pr-4">Guests</th>
                    <th className="py-3 pr-4">Requests</th>
                    <th className="py-3 pr-4">Status</th>
                    <th className="py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E7E5E4]">
                  {reservations.map((res) => (
                    <tr key={res.id}>
                      <td className="py-3 pr-4 font-bold text-[#1C1917]">
                        {res.customer?.full_name}
                        <span className="block font-normal text-[#6B7280]">
                          {res.customer?.mobile_number}
                        </span>
                      </td>
                      <td className="py-3 pr-4">
                        {res.reservation_date} • {formatTime12h(res.reservation_time)}
                        <span className="block text-[10px] text-[#FF6B00] font-bold uppercase">
                          {res.schedule_mode.replace('_', ' ')}
                        </span>
                      </td>
                      <td className="py-3 pr-4 font-bold">{res.guest_count} guests</td>
                      <td className="py-3 pr-4 text-[#6B7280] max-w-xs">
                        {res.special_requests || '—'}
                      </td>
                      <td className="py-3 pr-4">
                        <OrderStatusBadge status={res.reservation_status} />
                      </td>
                      <td className="py-3 text-right space-x-1.5">
                        {res.order_id && res.reservation_status === 'pending' && (
                          <>
                            <button
                              type="button"
                              onClick={async () => {
                                const { error } = await supabase.rpc('update_order_status_secure', {
                                  p_order_id: res.order_id,
                                  p_new_status: 'confirmed',
                                });
                                if (error) setActionError(error.message);
                                else await loadSellerData();
                              }}
                              className="rounded-lg bg-emerald-600 hover:bg-emerald-700 px-2.5 py-1 text-white font-bold cursor-pointer"
                            >
                              Confirm
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                const { error } = await supabase.rpc('update_order_status_secure', {
                                  p_order_id: res.order_id,
                                  p_new_status: 'rejected',
                                  p_reason: 'Tables fully booked for requested slot',
                                });
                                if (error) setActionError(error.message);
                                else await loadSellerData();
                              }}
                              className="inline-flex items-center gap-1 rounded-lg bg-red-600 hover:bg-red-700 px-2.5 py-1 text-white font-bold cursor-pointer"
                            >
                              <XCircle className="h-3 w-3" /> Reject
                            </button>
                          </>
                        )}
                        {res.order_id && res.reservation_status === 'confirmed' && (
                          <button
                            type="button"
                            onClick={async () => {
                              const { error } = await supabase.rpc('update_order_status_secure', {
                                p_order_id: res.order_id,
                                p_new_status: 'preparing',
                              });
                              if (error) setActionError(error.message);
                              else await loadSellerData();
                            }}
                            className="rounded-lg bg-amber-600 hover:bg-amber-700 px-2.5 py-1 text-white font-bold cursor-pointer"
                          >
                            Mark Seated
                          </button>
                        )}
                        {res.order_id &&
                          (res.reservation_status === 'confirmed' ||
                            res.reservation_status === 'seated') && (
                            <button
                              type="button"
                              onClick={async () => {
                                const { error } = await supabase.rpc('update_order_status_secure', {
                                  p_order_id: res.order_id,
                                  p_new_status: 'completed',
                                });
                                if (error) setActionError(error.message);
                                else await loadSellerData();
                              }}
                              className="rounded-lg bg-[#FF6B00] hover:bg-[#E55D00] px-2.5 py-1 text-white font-bold cursor-pointer"
                            >
                              Complete
                            </button>
                          )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* SALES & REPORTS TAB */}
      {activeTab === 'reports' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="rounded-2xl bg-white border border-[#E7E5E4] p-5">
              <p className="text-xs font-semibold text-[#6B7280]">Daily Sales</p>
              <p className="mt-1 text-2xl font-extrabold text-[#1C1917]">
                {formatCurrency(salesMetrics.daily)}
              </p>
            </div>
            <div className="rounded-2xl bg-white border border-[#E7E5E4] p-5">
              <p className="text-xs font-semibold text-[#6B7280]">Weekly Sales (7d)</p>
              <p className="mt-1 text-2xl font-extrabold text-[#1C1917]">
                {formatCurrency(salesMetrics.weekly)}
              </p>
            </div>
            <div className="rounded-2xl bg-white border border-[#E7E5E4] p-5">
              <p className="text-xs font-semibold text-[#6B7280]">Monthly Sales</p>
              <p className="mt-1 text-2xl font-extrabold text-[#FF6B00]">
                {formatCurrency(salesMetrics.monthly)}
              </p>
            </div>
          </div>

          <div className="rounded-3xl bg-white border border-[#E7E5E4] p-6">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <h2 className="text-base font-extrabold text-[#1C1917]">
                Transaction &amp; Order History
              </h2>
              <button
                type="button"
                onClick={() =>
                  downloadCsvReport(
                    `${business.slug}-sales-report.csv`,
                    ['Order Number', 'Date', 'Customer', 'Type', 'Amount', 'Order Status', 'Payment Status'],
                    orders.map((o) => {
                      const tx = Array.isArray(o.transaction) ? o.transaction[0] : o.transaction;
                      return [
                        o.order_number,
                        new Date(o.created_at).toLocaleString(),
                        o.customer?.full_name ?? '',
                        o.order_type,
                        o.total_amount,
                        o.order_status,
                        tx?.payment_status ?? 'unpaid',
                      ];
                    })
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#FF6B00] px-4 py-2 text-xs font-bold text-white hover:bg-[#E55D00] cursor-pointer"
              >
                <Download className="h-4 w-4" />
                Download CSV Report
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E7E5E4] text-[#6B7280] uppercase">
                    <th className="py-3 pr-4">Date</th>
                    <th className="py-3 pr-4">Order #</th>
                    <th className="py-3 pr-4">Customer</th>
                    <th className="py-3 pr-4">Method</th>
                    <th className="py-3 pr-4">Amount</th>
                    <th className="py-3">Payment</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E7E5E4]">
                  {orders.map((o) => {
                    const tx = Array.isArray(o.transaction) ? o.transaction[0] : o.transaction;
                    return (
                      <tr key={o.id}>
                        <td className="py-3 pr-4 text-[#6B7280]">
                          {new Date(o.created_at).toLocaleDateString()}
                        </td>
                        <td className="py-3 pr-4 font-bold">{o.order_number}</td>
                        <td className="py-3 pr-4">{o.customer?.full_name}</td>
                        <td className="py-3 pr-4 capitalize">
                          {tx?.payment_method?.replace(/_/g, ' ') ?? o.order_type}
                        </td>
                        <td className="py-3 pr-4 font-bold">
                          {formatCurrency(o.total_amount)}
                        </td>
                        <td className="py-3">
                          <OrderStatusBadge status={tx?.payment_status ?? 'unpaid'} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* PROMOTIONS TAB */}
      {activeTab === 'promotions' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form
            onSubmit={handleCreatePromo}
            className="rounded-3xl bg-white border border-[#E7E5E4] p-5 space-y-3 h-fit"
          >
            <h3 className="text-base font-extrabold text-[#1C1917]">Create Store Promo</h3>
            <input
              type="text"
              required
              value={promoCode}
              onChange={(e) => setPromoCode(e.target.value)}
              placeholder="Code (e.g., SAVE20)"
              className="w-full rounded-xl border border-[#E7E5E4] px-3 py-2 text-sm uppercase"
            />
            <input
              type="text"
              required
              value={promoTitle}
              onChange={(e) => setPromoTitle(e.target.value)}
              placeholder="Promo Title"
              className="w-full rounded-xl border border-[#E7E5E4] px-3 py-2 text-sm"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={promoType}
                onChange={(e) => setPromoType(e.target.value as 'percentage' | 'fixed')}
                className="rounded-xl border border-[#E7E5E4] px-3 py-2 text-xs font-semibold"
              >
                <option value="percentage">% Off</option>
                <option value="fixed">₱ Fixed Off</option>
              </select>
              <input
                type="number"
                min={1}
                value={promoValue}
                onChange={(e) => setPromoValue(e.target.value)}
                placeholder="Value"
                className="rounded-xl border border-[#E7E5E4] px-3 py-2 text-sm"
              />
            </div>
            <input
              type="number"
              min={0}
              value={promoMinOrder}
              onChange={(e) => setPromoMinOrder(e.target.value)}
              placeholder="Minimum Order ₱"
              className="w-full rounded-xl border border-[#E7E5E4] px-3 py-2 text-sm"
            />
            <button
              type="submit"
              className="w-full rounded-xl bg-[#FF6B00] py-2 text-xs font-bold text-white hover:bg-[#E55D00] cursor-pointer"
            >
              Publish Promo Code
            </button>
          </form>

          <div className="lg:col-span-2 rounded-3xl bg-white border border-[#E7E5E4] p-5 space-y-3">
            <h3 className="text-base font-extrabold text-[#1C1917]">Active Store Promotions</h3>
            {promotions.length === 0 ? (
              <p className="text-xs text-[#6B7280]">No store promos created yet.</p>
            ) : (
              promotions.map((pr) => (
                <div
                  key={pr.id}
                  className="flex items-center justify-between rounded-2xl border border-[#E7E5E4] p-3.5"
                >
                  <div>
                    <span className="rounded-lg bg-[#FFF4ED] px-2.5 py-0.5 text-xs font-extrabold text-[#FF6B00]">
                      {pr.code}
                    </span>
                    <p className="text-sm font-bold text-[#1C1917] mt-1">{pr.title}</p>
                    <p className="text-xs text-[#6B7280]">
                      {pr.discount_type === 'percentage'
                        ? `${pr.discount_value}% off`
                        : `${formatCurrency(pr.discount_value)} off`}{' '}
                      • Min order {formatCurrency(pr.min_order_amount)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await supabase
                        .from('promotions')
                        .update({ is_active: !pr.is_active })
                        .eq('id', pr.id);
                      await loadSellerData();
                    }}
                    className={`rounded-xl px-3 py-1.5 text-xs font-bold cursor-pointer ${
                      pr.is_active
                        ? 'bg-emerald-100 text-emerald-700'
                        : 'bg-zinc-200 text-[#6B7280]'
                    }`}
                  >
                    {pr.is_active ? 'Active' : 'Paused'}
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* BUSINESS INFO TAB */}
      {activeTab === 'business' && (
        <SellerOnboardingForm
          existingBusiness={business}
          categories={categories}
          onSaved={loadSellerData}
        />
      )}

      {/* SELLER PERSONAL PROFILE TAB */}
      {activeTab === 'profile' && <ProfileSettingsPanel />}

      {/* Modals & Drawers */}
      <ProductEditorModal
        open={productModalOpen}
        businessId={business.id}
        categories={categories}
        product={editingProduct}
        onClose={() => setProductModalOpen(false)}
        onSaved={loadSellerData}
      />

      <ConfirmDialog
        open={Boolean(archiveTarget)}
        title="Archive / Remove Product?"
        description={`"${archiveTarget?.name}" will be archived and hidden from customer browsing while preserving past order history.`}
        confirmLabel="Archive Product"
        onCancel={() => setArchiveTarget(null)}
        onConfirm={async () => {
          if (!archiveTarget) return;
          await quickUpdateAvailability(archiveTarget, 'ARCHIVED');
          setArchiveTarget(null);
        }}
      />

      <ConfirmDialog
        open={Boolean(rejectOrderTarget)}
        title="Reject Incoming Order?"
        description={`Provide a reason why order ${rejectOrderTarget?.order_number} cannot be fulfilled.`}
        confirmLabel="Reject Order"
        requireReason
        reasonPlaceholder="e.g., Ingredient ran out or closing soon..."
        onCancel={() => setRejectOrderTarget(null)}
        onConfirm={async (reason) => {
          if (!rejectOrderTarget) return;
          await handleOrderStatusChange(rejectOrderTarget, 'rejected', reason);
          setRejectOrderTarget(null);
        }}
      />

      <OrderMessagesDrawer
        orderId={chatOrder?.id ?? null}
        orderNumber={chatOrder?.order_number}
        onClose={() => setChatOrder(null)}
      />
    </DashboardLayout>
  );
}
