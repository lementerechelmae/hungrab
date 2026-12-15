import {
  Activity,
  Banknote,
  CheckCircle2,
  ClipboardList,
  Download,
  FolderKanban,
  LayoutDashboard,
  Megaphone,
  Package,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Store,
  Users,
  XCircle,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import {
  OrderStatusBadge,
  ProductStatusBadge,
} from '../../components/common/StatusBadge';
import { Tilt4DCard } from '../../components/common/Tilt4DCard';
import { UserAvatar } from '../../components/common/UserAvatar';
import {
  DashboardLayout,
  type SidebarNavItem,
} from '../../components/layout/DashboardLayout';
import { useAuth } from '../../context/AuthContext';
import { useMediaViewer } from '../../context/MediaViewerContext';
import { useSessionDraft } from '../../hooks/useSessionDraft';
import { downloadCsvReport } from '../../lib/csv';
import { formatCurrency, slugify } from '../../lib/geo';
import { supabase } from '../../lib/supabase';
import type {
  AdminDashboardSummary,
  Announcement,
  AuditLog,
  Business,
  Category,
  Order,
  Product,
  Profile,
  Transaction,
} from '../../types/database';

export function AdminDashboardPage() {
  const { user } = useAuth();
  const { openImageViewer, openUserProfile } = useMediaViewer();
  const routerLoc = useLocation();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useSessionDraft('admin_active_tab', 'dashboard');
  const [loading, setLoading] = useState(true);

  const [summary, setSummary] = useState<AdminDashboardSummary | null>(null);
  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [allProfiles, setAllProfiles] = useState<Profile[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [transactions, setTransactions] = useState<
    Array<Transaction & { customer?: Profile; business?: Business; order?: Order }>
  >([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);

  const [sellerTab, setSellerTab] = useSessionDraft<
    'pending' | 'no_store' | 'appeals' | 'approved' | 'rejected' | 'suspended'
  >('admin_seller_tab', 'pending');

  // Deep-link from clicked admin notifications (?tab=sellers&sellerTab=appeals etc.)
  useEffect(() => {
    if (!routerLoc.search) return;
    const params = new URLSearchParams(routerLoc.search);
    const tabParam = params.get('tab');
    const sellerTabParam = params.get('sellerTab');

    const allowedTabs = new Set([
      'dashboard',
      'sellers',
      'customers',
      'transactions',
      'products',
      'categories',
      'orders',
      'announcements',
      'audit',
    ]);
    const allowedSellerTabs = new Set([
      'pending',
      'no_store',
      'appeals',
      'approved',
      'rejected',
      'suspended',
    ]);

    if (tabParam && allowedTabs.has(tabParam)) {
      setActiveTab(tabParam);
    }
    if (sellerTabParam && allowedSellerTabs.has(sellerTabParam)) {
      setSellerTab(
        sellerTabParam as
          | 'pending'
          | 'no_store'
          | 'appeals'
          | 'approved'
          | 'rejected'
          | 'suspended'
      );
    }
    if (tabParam || sellerTabParam) {
      navigate('/admin', { replace: true });
    }
  }, [navigate, routerLoc.search, setActiveTab, setSellerTab]);
  const [bizModerationTarget, setBizModerationTarget] = useState<{
    biz: Business;
    action: 'rejected' | 'suspended';
  } | null>(null);
  const [prodSuspendTarget, setProdSuspendTarget] = useState<Product | null>(null);
  const [userSuspendTarget, setUserSuspendTarget] = useState<Profile | null>(null);

  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  const [productSearch, setProductSearch] = useState('');
  const [txSearch, setTxSearch] = useState('');

  // Category CRUD form
  const [catName, setCatName] = useSessionDraft('admin_cat_name', '');
  const [catScope, setCatScope] = useSessionDraft<'both' | 'business' | 'product'>(
    'admin_cat_scope',
    'both'
  );

  // Announcement form
  const [annTitle, setAnnTitle] = useSessionDraft('admin_ann_title', '');
  const [annContent, setAnnContent] = useSessionDraft('admin_ann_content', '');
  const [annTarget, setAnnTarget] = useSessionDraft<'all' | 'customers' | 'sellers'>(
    'admin_ann_target',
    'all'
  );

  const loadAdminData = useCallback(async () => {
    setLoading(true);
    try {
      const [
        { data: sumRow },
        { data: bizRows },
        { data: profRows },
        { data: prodRows },
        { data: catRows },
        { data: ordRows },
        { data: txRows },
        { data: annRows },
        { data: logRows },
      ] = await Promise.all([
        supabase.from('admin_dashboard_summary').select('*').maybeSingle(),
        supabase.from('businesses').select('*').order('created_at', { ascending: false }),
        supabase
          .from('profiles')
          .select('*')
          .order('created_at', { ascending: false }),
        supabase
          .from('products')
          .select('*, business:businesses(id, name), product_images(*)')
          .order('created_at', { ascending: false }),
        supabase.from('categories').select('*').order('display_order'),
        supabase
          .from('orders')
          .select(
            '*, customer:profiles!orders_customer_id_fkey(id, full_name, email), business:businesses(id, name)'
          )
          .order('created_at', { ascending: false }),
        supabase
          .from('transactions')
          .select(
            '*, customer:profiles!transactions_customer_id_fkey(full_name), business:businesses(name), order:orders(order_number, order_status)'
          )
          .order('created_at', { ascending: false }),
        supabase
          .from('announcements')
          .select('*')
          .order('created_at', { ascending: false }),
        supabase
          .from('audit_logs')
          .select('*, admin:profiles!audit_logs_admin_id_fkey(full_name, email)')
          .order('created_at', { ascending: false })
          .limit(50),
      ]);

      if (sumRow) setSummary(sumRow as AdminDashboardSummary);
      if (bizRows) setBusinesses(bizRows as Business[]);
      if (profRows) setAllProfiles(profRows as Profile[]);
      if (prodRows) setProducts(prodRows as Product[]);
      if (catRows) setCategories(catRows as Category[]);
      if (ordRows) setOrders(ordRows as Order[]);
      if (txRows) {
        setTransactions(
          txRows as Array<
            Transaction & { customer?: Profile; business?: Business; order?: Order }
          >
        );
      }
      if (annRows) setAnnouncements(annRows as Announcement[]);
      if (logRows) setAuditLogs(logRows as AuditLog[]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAdminData();
  }, [loadAdminData]);

  // Monthly Sales Overview chart points computed from actual DB transactions/orders
  const monthlyChart = useMemo(() => {
    const months: Array<{ label: string; key: string; total: number }> = [];
    const now = new Date();
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      months.push({
        label: d.toLocaleString('en-US', { month: 'short' }),
        key: d.toISOString().slice(0, 7),
        total: 0,
      });
    }
    for (const tx of transactions) {
      const mKey = tx.created_at.slice(0, 7);
      const found = months.find((m) => m.key === mKey);
      if (found && tx.payment_status !== 'refunded') {
        found.total += Number(tx.amount);
      }
    }
    const maxVal = Math.max(100, ...months.map((m) => m.total));
    return { months, maxVal };
  }, [transactions]);

  const onlyCustomers = useMemo(
    () => allProfiles.filter((p) => p.role === 'customer'),
    [allProfiles]
  );

  const sellersWithoutStore = useMemo(
    () =>
      allProfiles.filter(
        (p) =>
          p.role === 'seller' && !businesses.some((b) => b.owner_id === p.id)
      ),
    [allProfiles, businesses]
  );

  const suspendedAndAppealSellers = useMemo(
    () =>
      allProfiles
        .filter((p) => p.role === 'seller' && (p.status === 'suspended' || p.re_registration_requested))
        .sort(
          (a, b) =>
            Number(Boolean(b.re_registration_requested)) -
            Number(Boolean(a.re_registration_requested))
        ),
    [allProfiles]
  );

  const sellerCounts = useMemo(
    () => ({
      pending: businesses.filter((b) => b.approval_status === 'pending').length,
      no_store: sellersWithoutStore.length,
      appeals: suspendedAndAppealSellers.length,
      approved: businesses.filter((b) => b.approval_status === 'approved').length,
      rejected: businesses.filter((b) => b.approval_status === 'rejected').length,
      suspended: businesses.filter((b) => b.approval_status === 'suspended').length,
    }),
    [businesses, sellersWithoutStore, suspendedAndAppealSellers]
  );

  const filteredSellers = businesses.filter((b) => b.approval_status === sellerTab);

  const filteredProducts = products.filter((p) => {
    const q = productSearch.toLowerCase();
    return (
      !q ||
      p.name.toLowerCase().includes(q) ||
      (p.business?.name ?? '').toLowerCase().includes(q)
    );
  });

  const filteredTransactions = transactions.filter((t) => {
    const q = txSearch.toLowerCase();
    return (
      !q ||
      (t.customer?.full_name ?? '').toLowerCase().includes(q) ||
      (t.business?.name ?? '').toLowerCase().includes(q) ||
      (t.order?.order_number ?? '').toLowerCase().includes(q)
    );
  });

  const navItems: SidebarNavItem[] = [
    { id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard className="h-4 w-4" /> },
    {
      id: 'sellers',
      label: 'Manage Sellers',
      icon: <Store className="h-4 w-4" />,
      badge: sellerCounts.pending + sellerCounts.no_store + sellerCounts.appeals,
    },
    { id: 'customers', label: 'Manage Customers', icon: <Users className="h-4 w-4" /> },
    { id: 'transactions', label: 'Transactions', icon: <Banknote className="h-4 w-4" /> },
    { id: 'products', label: 'Products', icon: <Package className="h-4 w-4" /> },
    { id: 'categories', label: 'Categories', icon: <FolderKanban className="h-4 w-4" /> },
    { id: 'orders', label: 'Orders', icon: <ClipboardList className="h-4 w-4" /> },
    { id: 'announcements', label: 'Announcements', icon: <Megaphone className="h-4 w-4" /> },
    { id: 'audit', label: 'Audit Logs', icon: <Activity className="h-4 w-4" /> },
  ];

  const handleReviewBusiness = async (
    bizId: string,
    status: 'approved' | 'rejected' | 'suspended',
    reason?: string
  ) => {
    setActionError(null);
    setActionSuccess(null);
    const { error } = await supabase.rpc('admin_review_business', {
      p_business_id: bizId,
      p_approval_status: status,
      p_reason: reason ?? null,
    });
    if (error) {
      setActionError(error.message);
      return;
    }
    setActionSuccess(`Business status updated to "${status}".`);
    await loadAdminData();
  };

  return (
    <DashboardLayout
      roleBadge="Admin Panel"
      title="Admin Dashboard"
      subtitle="Overview of HunGrab marketplace activity, approvals, transactions, and compliance."
      navItems={navItems}
      activeTab={activeTab}
      onTabChange={setActiveTab}
    >
      {actionError && (
        <div className="mb-4 rounded-2xl bg-red-50 border border-red-200 px-4 py-3 text-xs font-bold text-red-700 flex justify-between items-center">
          <span>{actionError}</span>
          <button type="button" onClick={() => setActionError(null)} className="underline cursor-pointer">
            Dismiss
          </button>
        </div>
      )}
      {actionSuccess && (
        <div className="mb-4 rounded-2xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-xs font-bold text-emerald-700 flex justify-between items-center">
          <span>{actionSuccess}</span>
          <button type="button" onClick={() => setActionSuccess(null)} className="underline cursor-pointer">
            Dismiss
          </button>
        </div>
      )}
      {loading ? (
        <div className="flex justify-center py-20">
          <div className="h-10 w-10 rounded-full border-4 border-[#FF6B00] border-t-transparent animate-spin" />
        </div>
      ) : (
        <>
          {/* DASHBOARD OVERVIEW matching UI Image + Command Center Upgrade */}
          {activeTab === 'dashboard' && (
            <div className="space-y-6 animate-hg-pop">
              {/* Command Center Hero Banner (4D Depth Card) */}
              <Tilt4DCard
                className="rounded-3xl"
                maxTilt={5}
                glowColor="rgba(249, 115, 22, 0.25)"
              >
                <div
                  className="relative rounded-3xl overflow-hidden bg-[#1C1917] text-white p-6 shadow-xl"
                  style={{
                    backgroundImage:
                      'linear-gradient(120deg, rgba(18,18,21,0.94), rgba(24,24,27,0.82)), url("https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=1400&q=80")',
                    backgroundSize: 'cover',
                    backgroundPosition: 'center',
                  }}
                >
                  <div className="pointer-events-none absolute inset-x-0 top-0 h-1 hg-led-strip-admin" />
                  <div className="pointer-events-none absolute -top-12 right-16 h-40 w-40 rounded-full bg-[#FF6B00]/30 blur-3xl animate-hg-aurora" />
                  <div className="relative z-10 flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 border border-emerald-400/30 px-3 py-0.5 text-[10px] font-extrabold text-emerald-300">
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                        MARKETPLACE LIVE • RLS ENFORCED
                      </span>
                      <h2 className="mt-2 text-xl sm:text-2xl font-extrabold">
                        HunGrab Command Center
                      </h2>
                      <p className="text-xs text-stone-300 mt-0.5">
                        Monitor vendor approvals, live cash transactions, product compliance, and platform growth.
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5">
                      <div className="hidden md:flex -space-x-2.5 mr-2 animate-hg-float">
                        <img
                          src="https://images.unsplash.com/photo-1544025162-d76694265947?auto=format&fit=crop&w=150&q=80"
                          alt=""
                          className="h-10 w-10 rounded-full object-cover border-2 border-[#1C1917] shadow-lg"
                        />
                        <img
                          src="https://images.unsplash.com/photo-1461023058943-07fcbe16d735?auto=format&fit=crop&w=150&q=80"
                          alt=""
                          className="h-10 w-10 rounded-full object-cover border-2 border-[#1C1917] shadow-lg"
                        />
                        <img
                          src="https://images.unsplash.com/photo-1565299624946-b28f40a0ae38?auto=format&fit=crop&w=150&q=80"
                          alt=""
                          className="h-10 w-10 rounded-full object-cover border-2 border-[#1C1917] shadow-lg"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveTab('sellers')}
                        className="rounded-xl bg-[#FF6B00] hover:bg-[#E55D00] px-4 py-2 text-xs font-extrabold text-white shadow-lg shadow-orange-500/30 cursor-pointer"
                      >
                        Pending Stores ({sellerCounts.pending})
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveTab('transactions')}
                        className="rounded-xl bg-white/15 hover:bg-white/25 backdrop-blur-md border border-white/20 px-4 py-2 text-xs font-bold text-white cursor-pointer"
                      >
                        Transactions
                      </button>
                    </div>
                  </div>
                </div>
              </Tilt4DCard>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <Tilt4DCard className="rounded-2xl">
                  <div className="rounded-2xl bg-gradient-to-br from-emerald-50 to-teal-50 border border-emerald-200 p-5 h-full">
                    <p className="text-xs font-bold text-emerald-800 uppercase tracking-wide">Total Sellers</p>
                    <p className="mt-2 text-3xl font-extrabold text-[#1C1917]">
                      {allProfiles.filter((p) => p.role === 'seller').length || businesses.length}
                    </p>
                    <p className="text-[11px] text-emerald-700 mt-1">
                      {summary?.approved_businesses ?? sellerCounts.approved} approved stores
                    </p>
                  </div>
                </Tilt4DCard>
                <Tilt4DCard className="rounded-2xl">
                  <div className="rounded-2xl bg-[#FFF4ED] border border-[#FF6B00]/25 p-5 h-full">
                    <p className="text-xs font-bold text-[#FF6B00] uppercase tracking-wide">Total Customers</p>
                    <p className="mt-2 text-3xl font-extrabold text-[#1C1917]">
                      {onlyCustomers.length}
                    </p>
                    <p className="text-[11px] text-[#6B7280] mt-1">
                      {summary?.total_products ?? products.length} active menu items
                    </p>
                  </div>
                </Tilt4DCard>
                <Tilt4DCard className="rounded-2xl">
                  <div className="rounded-2xl bg-gradient-to-br from-emerald-50 to-lime-50 border border-emerald-200 p-5 h-full">
                    <p className="text-xs font-bold text-emerald-800 uppercase tracking-wide">
                      Total Transactions
                    </p>
                    <p className="mt-2 text-3xl font-extrabold text-[#1C1917]">
                      {formatCurrency(summary?.gross_order_volume ?? 0)}
                    </p>
                    <p className="text-[11px] text-emerald-700 mt-1">
                      {summary?.total_transactions ?? transactions.length} cash records
                    </p>
                  </div>
                </Tilt4DCard>
                <Tilt4DCard className="rounded-2xl">
                  <div className="rounded-2xl bg-gradient-to-br from-amber-50 to-orange-100 border border-amber-200 p-5 h-full">
                    <p className="text-xs font-bold text-amber-800 uppercase tracking-wide">
                      Pending Approvals
                    </p>
                    <p className="mt-2 text-3xl font-extrabold text-[#1C1917]">
                      {sellerCounts.pending + sellerCounts.no_store + sellerCounts.appeals}
                    </p>
                    <button
                      type="button"
                      onClick={() => setActiveTab('sellers')}
                      className="text-[11px] font-bold text-[#FF6B00] hover:underline mt-1 cursor-pointer"
                    >
                      Review Sellers &rarr;
                    </button>
                  </div>
                </Tilt4DCard>
              </div>

              {/* Photo-Backed Platform Visual Pulse Strip */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <Tilt4DCard maxTilt={6} className="rounded-2xl">
                  <button
                    type="button"
                    onClick={() => {
                      setSellerTab('appeals');
                      setActiveTab('sellers');
                    }}
                    className="w-full relative h-32 rounded-2xl overflow-hidden text-left group cursor-pointer shadow-sm"
                  >
                    <img
                      src="https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=650&q=80"
                      alt=""
                      className="h-full w-full object-cover group-hover:scale-110 transition duration-500"
                    />
                    <div className="absolute inset-0 bg-gradient-to-r from-black/85 via-black/50 to-transparent p-4 flex flex-col justify-between text-white">
                      <span className="inline-flex w-fit items-center gap-1 rounded-full bg-[#FF6B00] px-2.5 py-0.5 text-[10px] font-extrabold">
                        <RefreshCw className="h-3 w-3" /> {sellerCounts.appeals} Suspended / Appeals
                      </span>
                      <span className="text-sm font-extrabold">Seller Re-Registration Queue &rarr;</span>
                    </div>
                  </button>
                </Tilt4DCard>

                <Tilt4DCard maxTilt={6} className="rounded-2xl">
                  <button
                    type="button"
                    onClick={() => setActiveTab('products')}
                    className="w-full relative h-32 rounded-2xl overflow-hidden text-left group cursor-pointer shadow-sm"
                  >
                    <img
                      src="https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=650&q=80"
                      alt=""
                      className="h-full w-full object-cover group-hover:scale-110 transition duration-500"
                    />
                    <div className="absolute inset-0 bg-gradient-to-r from-black/85 via-black/50 to-transparent p-4 flex flex-col justify-between text-white">
                      <span className="inline-flex w-fit items-center gap-1 rounded-full bg-emerald-500 px-2.5 py-0.5 text-[10px] font-extrabold">
                        <Sparkles className="h-3 w-3" /> {products.length} Menu Items
                      </span>
                      <span className="text-sm font-extrabold">Moderate Live Products &rarr;</span>
                    </div>
                  </button>
                </Tilt4DCard>

                <Tilt4DCard maxTilt={6} className="rounded-2xl">
                  <button
                    type="button"
                    onClick={() => setActiveTab('customers')}
                    className="w-full relative h-32 rounded-2xl overflow-hidden text-left group cursor-pointer shadow-sm"
                  >
                    <img
                      src="https://images.unsplash.com/photo-1556679343-c7306c1976bc?auto=format&fit=crop&w=650&q=80"
                      alt=""
                      className="h-full w-full object-cover group-hover:scale-110 transition duration-500"
                    />
                    <div className="absolute inset-0 bg-gradient-to-r from-black/85 via-black/50 to-transparent p-4 flex flex-col justify-between text-white">
                      <span className="inline-flex w-fit items-center gap-1 rounded-full bg-amber-500 px-2.5 py-0.5 text-[10px] font-extrabold">
                        <Users className="h-3 w-3" /> {onlyCustomers.length} Customers
                      </span>
                      <span className="text-sm font-extrabold">Customer Directory &amp; Status &rarr;</span>
                    </div>
                  </button>
                </Tilt4DCard>
              </div>

              {/* Sales Overview Chart + Recent Activities */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-7 rounded-3xl bg-white border border-[#E7E5E4] p-6 hg-warm-shadow">
                  <h2 className="text-base font-extrabold text-[#1C1917] mb-4">
                    Sales Overview (Last 6 Months)
                  </h2>
                  <div className="h-52 flex items-end justify-between gap-3 pt-6 px-2 border-b border-[#E7E5E4]">
                    {monthlyChart.months.map((m) => {
                      const heightPct = Math.max(
                        8,
                        Math.round((m.total / monthlyChart.maxVal) * 100)
                      );
                      return (
                        <div
                          key={m.key}
                          className="flex-1 flex flex-col items-center gap-2 h-full justify-end"
                        >
                          <span className="text-[10px] font-bold text-[#6B7280]">
                            {m.total > 0 ? formatCurrency(m.total) : '₱0'}
                          </span>
                          <div
                            className="w-full max-w-[44px] rounded-t-xl bg-gradient-to-t from-[#FF6B00] to-[#FF8C3A] transition-all duration-500"
                            style={{ height: `${heightPct}%` }}
                          />
                          <span className="text-xs font-bold text-[#6B7280] pb-2">
                            {m.label}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="lg:col-span-5 rounded-3xl bg-white border border-[#E7E5E4] p-6 hg-warm-shadow">
                  <h2 className="text-base font-extrabold text-[#1C1917] mb-4">
                    Recent Activities
                  </h2>
                  {auditLogs.length === 0 ? (
                    <p className="text-xs text-[#6B7280] py-8 text-center">
                      No administrative actions logged yet.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {auditLogs.slice(0, 6).map((log) => (
                        <div
                          key={log.id}
                          className="flex items-start gap-3 rounded-2xl bg-[#FCFBF9] p-3 border border-[#E7E5E4]"
                        >
                          <div className="h-8 w-8 rounded-xl bg-[#FFF4ED] text-[#FF6B00] flex items-center justify-center shrink-0">
                            <ShieldAlert className="h-4 w-4" />
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-[#1C1917] capitalize">
                              {log.action.replace(/_/g, ' ')}
                            </p>
                            <p className="text-[11px] text-[#6B7280] truncate">
                              {String(
                                (log.details as { business_name?: string; product_name?: string; email?: string })
                                  ?.business_name ??
                                  (log.details as { product_name?: string })?.product_name ??
                                  (log.details as { email?: string })?.email ??
                                  log.entity_type
                              )}
                            </p>
                            <p className="text-[10px] text-[#6B7280]">
                              {new Date(log.created_at).toLocaleString()}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* MANAGE SELLERS TAB (Stores + Registered Seller Accounts) */}
          {activeTab === 'sellers' && (
            <div className="space-y-5">
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    { key: 'pending', label: `Pending Stores (${sellerCounts.pending})` },
                    { key: 'no_store', label: `Registered Accounts (${sellerCounts.no_store})` },
                    { key: 'appeals', label: `Re-Registration & Suspended (${sellerCounts.appeals})` },
                    { key: 'approved', label: `Approved (${sellerCounts.approved})` },
                    { key: 'rejected', label: `Rejected (${sellerCounts.rejected})` },
                    { key: 'suspended', label: `Suspended Stores (${sellerCounts.suspended})` },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setSellerTab(tab.key)}
                    className={`rounded-xl px-4 py-2 text-xs font-bold cursor-pointer transition ${
                      sellerTab === tab.key
                        ? 'bg-[#FF6B00] text-white shadow-md shadow-orange-500/20'
                        : 'bg-white border border-[#E7E5E4] text-[#1C1917] hover:border-[#FF6B00]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {sellerTab === 'no_store' ? (
                sellersWithoutStore.length === 0 ? (
                  <div className="rounded-3xl bg-white border border-[#E7E5E4] p-10 text-center text-sm text-[#6B7280] hg-warm-shadow">
                    All registered seller accounts have already submitted a store application.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {sellersWithoutStore.map((seller) => (
                      <div
                        key={seller.id}
                        className="rounded-3xl bg-white border border-[#E7E5E4] p-5 flex flex-wrap items-center justify-between gap-4 shadow-xs hg-card-hover"
                      >
                        <button
                          type="button"
                          onClick={() =>
                            openUserProfile(seller.id, {
                              fallbackName: seller.full_name,
                              fallbackAvatar: seller.avatar_url,
                              fallbackRole: seller.role,
                            })
                          }
                          className="flex items-center gap-4 text-left group cursor-pointer"
                        >
                          <UserAvatar
                            avatarUrl={seller.avatar_url}
                            fullName={seller.full_name}
                            size="lg"
                          />
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="text-base font-extrabold text-[#1C1917] group-hover:text-[#FF6B00] transition">
                                {seller.full_name}
                              </h3>
                              <OrderStatusBadge status={seller.status} />
                              <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-bold text-amber-800">
                                Awaiting Store Application
                              </span>
                            </div>
                            <p className="text-xs text-[#6B7280] mt-0.5">
                              {seller.email} • {seller.mobile_number || 'No mobile yet'}
                            </p>
                            <p className="text-[11px] text-[#6B7280] mt-0.5">
                              Registered: {new Date(seller.created_at).toLocaleString()}
                            </p>
                          </div>
                        </button>

                        <button
                          type="button"
                          onClick={async () => {
                            if (seller.status === 'active') {
                              setUserSuspendTarget(seller);
                            } else {
                              setActionError(null);
                              const { error } = await supabase.rpc('admin_set_user_status', {
                                p_user_id: seller.id,
                                p_status: 'active',
                                p_reason: 'Seller reactivated by admin',
                              });
                              if (error) setActionError(error.message);
                              else {
                                setActionSuccess(`Seller "${seller.full_name}" reactivated.`);
                                await loadAdminData();
                              }
                            }
                          }}
                          className={`rounded-xl px-4 py-2 text-xs font-bold text-white cursor-pointer ${
                            seller.status === 'active'
                              ? 'bg-red-600 hover:bg-red-700'
                              : 'bg-emerald-600 hover:bg-emerald-700'
                          }`}
                        >
                          {seller.status === 'active' ? 'Suspend Account' : 'Reactivate'}
                        </button>
                      </div>
                    ))}
                  </div>
                )
              ) : sellerTab === 'appeals' ? (
                suspendedAndAppealSellers.length === 0 ? (
                  <div className="rounded-3xl bg-white border border-[#E7E5E4] p-10 text-center text-sm text-[#6B7280] hg-warm-shadow">
                    No suspended seller accounts or pending re-registration appeals.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {suspendedAndAppealSellers.map((seller) => {
                      const sellerBiz = businesses.find((b) => b.owner_id === seller.id);
                      return (
                        <div
                          key={seller.id}
                          className="rounded-3xl bg-white border border-[#E7E5E4] p-5 flex flex-wrap items-center justify-between gap-4 shadow-xs hg-card-hover"
                        >
                          <button
                            type="button"
                            onClick={() =>
                              openUserProfile(seller.id, {
                                businessId: sellerBiz?.id,
                                storeSlug: sellerBiz?.slug,
                                fallbackName: seller.full_name,
                                fallbackAvatar: seller.avatar_url,
                                fallbackRole: seller.role,
                              })
                            }
                            className="flex items-start gap-4 max-w-2xl text-left group cursor-pointer"
                          >
                            <UserAvatar
                              avatarUrl={seller.avatar_url}
                              fullName={seller.full_name}
                              size="lg"
                            />
                            <div>
                              <div className="flex flex-wrap items-center gap-2">
                                <h3 className="text-base font-extrabold text-[#1C1917] group-hover:text-[#FF6B00] transition">
                                  {seller.full_name}
                                </h3>
                                <OrderStatusBadge status={seller.status} />
                                {seller.re_registration_requested && (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-[#FFF4ED] border border-[#FF6B00]/25 px-2.5 py-0.5 text-[10px] font-extrabold text-[#FF6B00]">
                                    <RefreshCw className="h-3 w-3" /> Re-Registration Requested
                                  </span>
                                )}
                              </div>
                              <p className="text-xs text-[#6B7280] mt-0.5">
                                {seller.email} • {seller.mobile_number || 'No mobile'}
                                {sellerBiz && ` • Store: ${sellerBiz.name}`}
                              </p>
                              {seller.suspension_reason && (
                                <p className="text-[11px] text-red-600 mt-1">
                                  Suspension Reason: {seller.suspension_reason}
                                </p>
                              )}
                              {seller.re_registration_note && (
                                <div className="mt-1.5 rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-900">
                                  <strong>Seller Appeal:</strong> &ldquo;{seller.re_registration_note}&rdquo;
                                </div>
                              )}
                            </div>
                          </button>

                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={async () => {
                                setActionError(null);
                                const { error } = await supabase.rpc('admin_set_user_status', {
                                  p_user_id: seller.id,
                                  p_status: 'active',
                                  p_reason: 'Seller re-registration approved by admin',
                                });
                                if (error) {
                                  setActionError(error.message);
                                  return;
                                }
                                setActionSuccess(
                                  `Approved re-registration for "${seller.full_name}".`
                                );
                                await loadAdminData();
                              }}
                              className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-4 py-2 text-xs font-bold text-white cursor-pointer"
                            >
                              <CheckCircle2 className="h-4 w-4" /> Approve Re-Registration
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )
              ) : filteredSellers.length === 0 ? (
                <div className="rounded-3xl bg-white border border-[#E7E5E4] p-10 text-center text-sm text-[#6B7280] hg-warm-shadow">
                  No {sellerTab} seller store applications.
                </div>
              ) : (
                <div className="space-y-3">
                  {filteredSellers.map((biz) => {
                    const owner = allProfiles.find((p) => p.id === biz.owner_id);
                    return (
                      <div
                        key={biz.id}
                        className="rounded-3xl bg-white border border-[#E7E5E4] p-5 flex flex-wrap items-center justify-between gap-4 shadow-xs hg-card-hover"
                      >
                        <div className="flex items-start gap-4 max-w-2xl">
                          <img
                            src={biz.logo_url || 'https://placehold.co/96x96?text=Store'}
                            alt={biz.name}
                            onClick={() => {
                              if (biz.logo_url || biz.cover_url) {
                                openImageViewer(
                                  [
                                    ...(biz.logo_url
                                      ? [{ url: biz.logo_url, caption: `${biz.name} Logo` }]
                                      : []),
                                    ...(biz.cover_url
                                      ? [{ url: biz.cover_url, caption: `${biz.name} Cover` }]
                                      : []),
                                  ],
                                  0
                                );
                              }
                            }}
                            className="h-16 w-16 rounded-2xl object-cover border border-[#E7E5E4] shrink-0 cursor-pointer hover:scale-105 transition"
                          />
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="text-base font-extrabold text-[#1C1917]">
                                {biz.name}
                              </h3>
                              <OrderStatusBadge status={biz.approval_status} />
                              {owner?.status === 'suspended' && (
                                <span className="rounded-full bg-red-100 border border-red-200 px-2 py-0.5 text-[10px] font-bold text-red-700">
                                  Owner Suspended
                                </span>
                              )}
                            </div>
                            {owner && (
                              <button
                                type="button"
                                onClick={() =>
                                  openUserProfile(owner.id, {
                                    businessId: biz.id,
                                    storeSlug: biz.slug,
                                    fallbackName: owner.full_name,
                                    fallbackAvatar: owner.avatar_url,
                                    fallbackRole: owner.role,
                                  })
                                }
                                className="text-xs font-semibold text-[#FF6B00] hover:underline mt-0.5 cursor-pointer text-left"
                              >
                                Owner: {owner.full_name} ({owner.email}) • View Profile
                              </button>
                            )}
                            <p className="text-xs text-[#6B7280] mt-0.5">
                              {biz.description}
                            </p>
                            <p className="text-[11px] text-[#6B7280] mt-1">
                              {biz.address_line}, {biz.city_municipality}, {biz.province} •{' '}
                              {biz.contact_phone} • Pin: {biz.latitude.toFixed(4)},{' '}
                              {biz.longitude.toFixed(4)}
                            </p>
                            {biz.rejection_reason && (
                              <p className="text-[11px] text-red-600 mt-1">
                                Note: {biz.rejection_reason}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-wrap gap-2">
                          {biz.approval_status !== 'approved' && (
                            <button
                              type="button"
                              onClick={() => handleReviewBusiness(biz.id, 'approved')}
                              className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-4 py-2 text-xs font-bold text-white cursor-pointer"
                            >
                              <CheckCircle2 className="h-4 w-4" /> Approve
                            </button>
                          )}
                          {biz.approval_status === 'pending' && (
                            <button
                              type="button"
                              onClick={() =>
                                setBizModerationTarget({ biz, action: 'rejected' })
                              }
                              className="inline-flex items-center gap-1 rounded-xl bg-red-600 hover:bg-red-700 px-4 py-2 text-xs font-bold text-white cursor-pointer"
                            >
                              <XCircle className="h-4 w-4" /> Reject
                            </button>
                          )}
                          {biz.approval_status === 'approved' && (
                            <button
                              type="button"
                              onClick={() =>
                                setBizModerationTarget({ biz, action: 'suspended' })
                              }
                              className="inline-flex items-center gap-1 rounded-xl bg-red-600 hover:bg-red-700 px-4 py-2 text-xs font-bold text-white cursor-pointer"
                            >
                              Suspend Store
                            </button>
                          )}
                          {owner && (
                            <button
                              type="button"
                              onClick={async () => {
                                if (owner.status === 'active') {
                                  setUserSuspendTarget(owner);
                                } else {
                                  setActionError(null);
                                  const { error } = await supabase.rpc('admin_set_user_status', {
                                    p_user_id: owner.id,
                                    p_status: 'active',
                                    p_reason: 'Seller account reactivated by admin',
                                  });
                                  if (error) setActionError(error.message);
                                  else {
                                    setActionSuccess(`Seller "${owner.full_name}" reactivated.`);
                                    await loadAdminData();
                                  }
                                }
                              }}
                              className={`rounded-xl px-3.5 py-2 text-xs font-bold border cursor-pointer ${
                                owner.status === 'active'
                                  ? 'border-[#E7E5E4] bg-white text-[#1C1917] hover:border-red-400 hover:text-red-600'
                                  : 'border-emerald-600 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                              }`}
                            >
                              {owner.status === 'active' ? 'Suspend Owner' : 'Reactivate Owner'}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* MANAGE CUSTOMERS TAB — STRICTLY CUSTOMERS ONLY */}
          {activeTab === 'customers' && (
            <div className="rounded-3xl bg-white border border-[#E7E5E4] p-6 overflow-x-auto hg-warm-shadow">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                <div>
                  <h2 className="text-base font-extrabold text-[#1C1917]">
                    Customer Accounts ({onlyCustomers.length})
                  </h2>
                  <p className="text-xs text-[#6B7280]">
                    Showing registered Customers only. Suspend or reactivate accounts cleanly.
                  </p>
                </div>
              </div>
              {onlyCustomers.length === 0 ? (
                <p className="text-sm text-[#6B7280] py-8 text-center">
                  No registered customer accounts yet.
                </p>
              ) : (
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#E7E5E4] text-[#6B7280] uppercase">
                      <th className="py-3 pr-4">Customer</th>
                      <th className="py-3 pr-4">Email</th>
                      <th className="py-3 pr-4">Mobile</th>
                      <th className="py-3 pr-4">Pinned Area</th>
                      <th className="py-3 pr-4">Status</th>
                      <th className="py-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E7E5E4]">
                    {onlyCustomers.map((u) => (
                      <tr key={u.id} className="hover:bg-[#FCFBF9]/80 transition">
                        <td className="py-3 pr-4">
                          <button
                            type="button"
                            onClick={() =>
                              openUserProfile(u.id, {
                                fallbackName: u.full_name,
                                fallbackAvatar: u.avatar_url,
                                fallbackRole: u.role,
                              })
                            }
                            className="flex items-center gap-2.5 text-left group cursor-pointer"
                          >
                            <UserAvatar
                              avatarUrl={u.avatar_url}
                              fullName={u.full_name}
                              size="sm"
                            />
                            <span className="font-bold text-[#1C1917] group-hover:text-[#FF6B00] group-hover:underline">
                              {u.full_name}
                            </span>
                          </button>
                        </td>
                        <td className="py-3 pr-4">{u.email}</td>
                        <td className="py-3 pr-4">{u.mobile_number || '—'}</td>
                        <td className="py-3 pr-4 text-[#6B7280] max-w-[180px] truncate">
                          {u.default_location_label || 'Not pinned'}
                        </td>
                        <td className="py-3 pr-4">
                          <OrderStatusBadge status={u.status} />
                        </td>
                        <td className="py-3 text-right">
                          <button
                            type="button"
                            onClick={async () => {
                              if (u.status === 'active') {
                                setUserSuspendTarget(u);
                              } else {
                                setActionError(null);
                                const { error } = await supabase.rpc('admin_set_user_status', {
                                  p_user_id: u.id,
                                  p_status: 'active',
                                  p_reason: 'Customer reactivated by administrator',
                                });
                                if (error) setActionError(error.message);
                                else {
                                  setActionSuccess(`Customer "${u.full_name}" reactivated.`);
                                  await loadAdminData();
                                }
                              }
                            }}
                            className={`rounded-xl px-3.5 py-1.5 font-bold text-white cursor-pointer transition ${
                              u.status === 'active'
                                ? 'bg-red-600 hover:bg-red-700'
                                : 'bg-emerald-600 hover:bg-emerald-700'
                            }`}
                          >
                            {u.status === 'active' ? 'Suspend' : 'Reactivate'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {/* TRANSACTIONS TAB matching UI Image */}
          {activeTab === 'transactions' && (
            <div className="rounded-3xl bg-white border border-[#E7E5E4] p-6 space-y-4 hg-warm-shadow">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-base font-extrabold text-[#1C1917]">
                  Transaction Records
                </h2>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={txSearch}
                    onChange={(e) => setTxSearch(e.target.value)}
                    placeholder="Search customer, store, order..."
                    className="rounded-xl border border-[#E7E5E4] px-3 py-1.5 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      downloadCsvReport(
                        'hungrab-transactions.csv',
                        ['Date', 'Order Number', 'Customer', 'Business', 'Method', 'Amount', 'Status'],
                        filteredTransactions.map((t) => [
                          new Date(t.created_at).toLocaleString(),
                          t.order?.order_number ?? '',
                          t.customer?.full_name ?? '',
                          t.business?.name ?? '',
                          t.payment_method,
                          t.amount,
                          t.payment_status,
                        ])
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#FF6B00] px-4 py-2 text-xs font-bold text-white hover:bg-[#E55D00] cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download Report
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#E7E5E4] text-[#6B7280] uppercase">
                      <th className="py-3 pr-4">Date</th>
                      <th className="py-3 pr-4">Order #</th>
                      <th className="py-3 pr-4">Customer</th>
                      <th className="py-3 pr-4">Business</th>
                      <th className="py-3 pr-4">Method</th>
                      <th className="py-3 pr-4">Amount</th>
                      <th className="py-3">Payment Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E7E5E4]">
                    {filteredTransactions.map((t) => (
                      <tr key={t.id}>
                        <td className="py-3 pr-4 text-[#6B7280]">
                          {new Date(t.created_at).toLocaleDateString()}
                        </td>
                        <td className="py-3 pr-4 font-bold">{t.order?.order_number}</td>
                        <td className="py-3 pr-4">{t.customer?.full_name ?? 'Deleted Customer'}</td>
                        <td className="py-3 pr-4">{t.business?.name ?? 'Removed Store'}</td>
                        <td className="py-3 pr-4 capitalize">
                          {t.payment_method.replace(/_/g, ' ')}
                        </td>
                        <td className="py-3 pr-4 font-bold">
                          {formatCurrency(t.amount)}
                        </td>
                        <td className="py-3">
                          <OrderStatusBadge status={t.payment_status} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* PRODUCTS MODERATION TAB */}
          {activeTab === 'products' && (
            <div className="space-y-4">
              <div className="flex justify-between items-center gap-3">
                <h2 className="text-base font-extrabold text-[#1C1917]">
                  All Marketplace Products ({filteredProducts.length})
                </h2>
                <input
                  type="text"
                  value={productSearch}
                  onChange={(e) => setProductSearch(e.target.value)}
                  placeholder="Search product or store..."
                  className="rounded-xl border border-[#E7E5E4] bg-white px-3.5 py-2 text-xs"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {filteredProducts.map((p) => (
                  <div
                    key={p.id}
                    className="rounded-2xl bg-white border border-[#E7E5E4] p-3.5 flex flex-col justify-between"
                  >
                    <div>
                      <img
                        src={
                          p.product_images?.[0]?.image_url ||
                          'https://placehold.co/300x200?text=No+Image'
                        }
                        alt={p.name}
                        onClick={() => {
                          const imgs = (p.product_images ?? []).map((img) => ({
                            url: img.image_url,
                            caption: p.name,
                          }));
                          openImageViewer(
                            imgs.length > 0
                              ? imgs
                              : [
                                  {
                                    url:
                                      p.product_images?.[0]?.image_url ||
                                      'https://placehold.co/300x200?text=No+Image',
                                    caption: p.name,
                                  },
                                ],
                            0
                          );
                        }}
                        className="h-32 w-full rounded-xl object-cover bg-[#FCFBF9] cursor-pointer hover:opacity-90 transition"
                      />
                      <h3 className="mt-2.5 text-sm font-extrabold text-[#1C1917] truncate">
                        {p.name}
                      </h3>
                      <p className="text-xs text-[#6B7280]">{p.business?.name}</p>
                      <div className="mt-2 flex items-center justify-between">
                        <span className="text-sm font-extrabold text-[#FF6B00]">
                          {formatCurrency(p.base_price)}
                        </span>
                        <ProductStatusBadge status={p.availability_status} />
                      </div>
                    </div>

                    <div className="mt-3 pt-2.5 border-t border-[#E7E5E4]">
                      {p.availability_status !== 'ADMIN_SUSPENDED' ? (
                        <button
                          type="button"
                          onClick={() => setProdSuspendTarget(p)}
                          className="w-full rounded-xl bg-red-50 border border-red-200 py-1.5 text-xs font-bold text-red-600 hover:bg-red-100 cursor-pointer"
                        >
                          Suspend Product
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={async () => {
                            setActionError(null);
                            const { error } = await supabase.rpc('admin_moderate_product', {
                              p_product_id: p.id,
                              p_new_status: 'AVAILABLE',
                              p_reason: 'Restored by administrator',
                            });
                            if (error) setActionError(error.message);
                            else {
                              setActionSuccess(`Product "${p.name}" restored.`);
                              await loadAdminData();
                            }
                          }}
                          className="w-full rounded-xl bg-emerald-600 py-1.5 text-xs font-bold text-white cursor-pointer"
                        >
                          Restore Product
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* CATEGORIES TAB */}
          {activeTab === 'categories' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!catName.trim()) return;
                  setActionError(null);
                  const { error } = await supabase.from('categories').insert({
                    name: catName.trim(),
                    slug: slugify(catName),
                    scope: catScope,
                    display_order: categories.length + 1,
                  });
                  if (error) {
                    setActionError(error.message);
                    return;
                  }
                  setActionSuccess(`Category "${catName.trim()}" created.`);
                  setCatName('');
                  await loadAdminData();
                }}
                className="rounded-3xl bg-white border border-[#E7E5E4] p-5 space-y-3 h-fit hg-warm-shadow"
              >
                <h3 className="text-base font-extrabold text-[#1C1917]">Add Category</h3>
                <input
                  type="text"
                  required
                  value={catName}
                  onChange={(e) => setCatName(e.target.value)}
                  placeholder="Category Name (e.g., Seafood)"
                  className="w-full rounded-xl border border-[#E7E5E4] px-3 py-2 text-sm"
                />
                <select
                  value={catScope}
                  onChange={(e) =>
                    setCatScope(e.target.value as 'both' | 'business' | 'product')
                  }
                  className="w-full rounded-xl border border-[#E7E5E4] px-3 py-2 text-xs font-semibold"
                >
                  <option value="both">Both Stores &amp; Products</option>
                  <option value="business">Business Only</option>
                  <option value="product">Product Only</option>
                </select>
                <button
                  type="submit"
                  className="w-full rounded-xl bg-[#FF6B00] py-2 text-xs font-bold text-white cursor-pointer"
                >
                  Create Category
                </button>
              </form>

              <div className="lg:col-span-2 rounded-3xl bg-white border border-[#E7E5E4] p-5 space-y-2">
                <h3 className="text-base font-extrabold text-[#1C1917] mb-3">
                  Global Categories ({categories.length})
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {categories.map((c) => (
                    <div
                      key={c.id}
                      className="flex items-center justify-between rounded-2xl border border-[#E7E5E4] p-3"
                    >
                      <div>
                        <p className="text-xs font-extrabold text-[#1C1917]">{c.name}</p>
                        <p className="text-[10px] text-[#6B7280] uppercase">
                          Scope: {c.scope} • {c.is_archived ? 'Archived' : 'Active'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          setActionError(null);
                          const { error } = await supabase
                            .from('categories')
                            .update({ is_archived: !c.is_archived })
                            .eq('id', c.id);
                          if (error) setActionError(error.message);
                          else await loadAdminData();
                        }}
                        className="rounded-lg bg-[#FCFBF9] px-2.5 py-1 text-[11px] font-bold text-[#1C1917] cursor-pointer"
                      >
                        {c.is_archived ? 'Restore' : 'Archive'}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* ORDERS TAB */}
          {activeTab === 'orders' && (
            <div className="rounded-3xl bg-white border border-[#E7E5E4] p-6 overflow-x-auto">
              <h2 className="text-base font-extrabold text-[#1C1917] mb-4">
                All Platform Orders ({orders.length})
              </h2>
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E7E5E4] text-[#6B7280] uppercase">
                    <th className="py-3 pr-4">Order #</th>
                    <th className="py-3 pr-4">Customer</th>
                    <th className="py-3 pr-4">Business</th>
                    <th className="py-3 pr-4">Type</th>
                    <th className="py-3 pr-4">Total</th>
                    <th className="py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E7E5E4]">
                  {orders.map((o) => (
                    <tr key={o.id}>
                      <td className="py-3 pr-4 font-bold">{o.order_number}</td>
                      <td className="py-3 pr-4">{o.customer?.full_name ?? 'Deleted Customer'}</td>
                      <td className="py-3 pr-4">{o.business?.name ?? 'Removed Store'}</td>
                      <td className="py-3 pr-4 uppercase">{o.order_type}</td>
                      <td className="py-3 pr-4 font-bold">
                        {formatCurrency(o.total_amount)}
                      </td>
                      <td className="py-3">
                        <OrderStatusBadge status={o.order_status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* ANNOUNCEMENTS TAB */}
          {activeTab === 'announcements' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!user || !annTitle.trim() || !annContent.trim()) return;
                  setActionError(null);
                  const { error } = await supabase.from('announcements').insert({
                    created_by: user.id,
                    title: annTitle.trim(),
                    content: annContent.trim(),
                    target_audience: annTarget,
                    is_active: true,
                  });
                  if (error) {
                    setActionError(error.message);
                    return;
                  }
                  setActionSuccess('Announcement published.');
                  setAnnTitle('');
                  setAnnContent('');
                  await loadAdminData();
                }}
                className="rounded-3xl bg-white border border-[#E7E5E4] p-5 space-y-3 h-fit hg-warm-shadow"
              >
                <h3 className="text-base font-extrabold text-[#1C1917]">
                  Post Announcement
                </h3>
                <input
                  type="text"
                  required
                  value={annTitle}
                  onChange={(e) => setAnnTitle(e.target.value)}
                  placeholder="Title"
                  className="w-full rounded-xl border border-[#E7E5E4] px-3 py-2 text-sm"
                />
                <select
                  value={annTarget}
                  onChange={(e) =>
                    setAnnTarget(e.target.value as 'all' | 'customers' | 'sellers')
                  }
                  className="w-full rounded-xl border border-[#E7E5E4] px-3 py-2 text-xs font-semibold"
                >
                  <option value="all">All Users</option>
                  <option value="customers">Customers Only</option>
                  <option value="sellers">Sellers Only</option>
                </select>
                <textarea
                  required
                  rows={3}
                  value={annContent}
                  onChange={(e) => setAnnContent(e.target.value)}
                  placeholder="Announcement message..."
                  className="w-full rounded-xl border border-[#E7E5E4] px-3 py-2 text-sm"
                />
                <button
                  type="submit"
                  className="w-full rounded-xl bg-[#FF6B00] py-2 text-xs font-bold text-white cursor-pointer"
                >
                  Publish Announcement
                </button>
              </form>

              <div className="lg:col-span-2 rounded-3xl bg-white border border-[#E7E5E4] p-5 space-y-3">
                <h3 className="text-base font-extrabold text-[#1C1917]">
                  Platform Announcements
                </h3>
                {announcements.map((a) => (
                  <div
                    key={a.id}
                    className="rounded-2xl border border-[#E7E5E4] p-4 flex justify-between gap-3"
                  >
                    <div>
                      <span className="text-[10px] font-bold uppercase text-[#FF6B00]">
                        Target: {a.target_audience}
                      </span>
                      <h4 className="text-sm font-extrabold text-[#1C1917]">{a.title}</h4>
                      <p className="text-xs text-[#6B7280] mt-1">{a.content}</p>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        setActionError(null);
                        const { error } = await supabase
                          .from('announcements')
                          .update({ is_active: !a.is_active })
                          .eq('id', a.id);
                        if (error) setActionError(error.message);
                        else await loadAdminData();
                      }}
                      className={`h-fit rounded-xl px-3 py-1 text-xs font-bold cursor-pointer ${
                        a.is_active
                          ? 'bg-emerald-100 text-emerald-700'
                          : 'bg-zinc-200 text-[#6B7280]'
                      }`}
                    >
                      {a.is_active ? 'Active' : 'Inactive'}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* AUDIT LOGS TAB */}
          {activeTab === 'audit' && (
            <div className="rounded-3xl bg-white border border-[#E7E5E4] p-6 overflow-x-auto">
              <h2 className="text-base font-extrabold text-[#1C1917] mb-4">
                Administrator Audit Logs
              </h2>
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E7E5E4] text-[#6B7280] uppercase">
                    <th className="py-3 pr-4">Timestamp</th>
                    <th className="py-3 pr-4">Admin</th>
                    <th className="py-3 pr-4">Action</th>
                    <th className="py-3 pr-4">Entity</th>
                    <th className="py-3">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E7E5E4]">
                  {auditLogs.map((log) => (
                    <tr key={log.id}>
                      <td className="py-3 pr-4 text-[#6B7280]">
                        {new Date(log.created_at).toLocaleString()}
                      </td>
                      <td className="py-3 pr-4 font-bold">{log.admin?.full_name}</td>
                      <td className="py-3 pr-4 uppercase font-bold text-[#FF6B00]">
                        {log.action}
                      </td>
                      <td className="py-3 pr-4">{log.entity_type}</td>
                      <td className="py-3 font-mono text-[11px] text-[#6B7280]">
                        {JSON.stringify(log.details)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      <ConfirmDialog
        open={Boolean(userSuspendTarget)}
        title={`Suspend ${userSuspendTarget?.role === 'seller' ? 'Seller' : 'Customer'} Account?`}
        description={`"${userSuspendTarget?.full_name}" (${userSuspendTarget?.email}) will be restricted from ordering or selling until reactivated.`}
        confirmLabel="Suspend Account"
        requireReason
        reasonPlaceholder="e.g., Repeated policy violations or fraudulent activity..."
        onCancel={() => setUserSuspendTarget(null)}
        onConfirm={async (reason) => {
          if (!userSuspendTarget) return;
          setActionError(null);
          const { error } = await supabase.rpc('admin_set_user_status', {
            p_user_id: userSuspendTarget.id,
            p_status: 'suspended',
            p_reason: reason ?? 'Suspended by administrator',
          });
          setUserSuspendTarget(null);
          if (error) setActionError(error.message);
          else {
            setActionSuccess('User account suspended.');
            await loadAdminData();
          }
        }}
      />

      <ConfirmDialog
        open={Boolean(bizModerationTarget)}
        title={
          bizModerationTarget?.action === 'rejected'
            ? 'Reject Seller Application?'
            : 'Suspend Business?'
        }
        description={`Provide an official reason for "${bizModerationTarget?.biz.name}". This reason is shown to the seller and recorded in audit logs.`}
        confirmLabel={
          bizModerationTarget?.action === 'rejected'
            ? 'Reject Application'
            : 'Suspend Business'
        }
        requireReason
        onCancel={() => setBizModerationTarget(null)}
        onConfirm={async (reason) => {
          if (!bizModerationTarget) return;
          await handleReviewBusiness(
            bizModerationTarget.biz.id,
            bizModerationTarget.action,
            reason
          );
          setBizModerationTarget(null);
        }}
      />

      <ConfirmDialog
        open={Boolean(prodSuspendTarget)}
        title="Suspend Product?"
        description={`"${prodSuspendTarget?.name}" will be locked as ADMIN_SUSPENDED and hidden from ordering until restored by an admin.`}
        confirmLabel="Suspend Product"
        requireReason
        onCancel={() => setProdSuspendTarget(null)}
        onConfirm={async (reason) => {
          if (!prodSuspendTarget) return;
          setActionError(null);
          const { error } = await supabase.rpc('admin_moderate_product', {
            p_product_id: prodSuspendTarget.id,
            p_new_status: 'ADMIN_SUSPENDED',
            p_reason: reason ?? 'Policy violation',
          });
          setProdSuspendTarget(null);
          if (error) setActionError(error.message);
          else {
            setActionSuccess('Product suspended from marketplace.');
            await loadAdminData();
          }
        }}
      />
    </DashboardLayout>
  );
}
