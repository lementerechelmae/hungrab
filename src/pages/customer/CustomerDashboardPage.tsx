import {
  AlertTriangle,
  CalendarClock,
  Check,
  Edit3,
  Heart,
  LayoutDashboard,
  LocateFixed,
  LogOut,
  MapPin,
  MessageSquare,
  Plus,
  Receipt,
  Settings,
  ShoppingBag,
  Sparkles,
  Star,
  Trash2,
  UserPlus,
  XCircle,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import { MapPinPicker } from '../../components/common/MapPinPicker';
import { OrderCelebrationOverlay } from '../../components/common/OrderCelebrationOverlay';
import { OrderMessagesDrawer } from '../../components/common/OrderMessagesDrawer';
import { OrderReceiptModal } from '../../components/common/OrderReceiptModal';
import { ProfileSettingsPanel } from '../../components/common/ProfileSettingsPanel';
import { OrderStatusBadge } from '../../components/common/StatusBadge';
import { Tilt4DCard } from '../../components/common/Tilt4DCard';
import { UserAvatar } from '../../components/common/UserAvatar';
import {
  DashboardLayout,
  type SidebarNavItem,
} from '../../components/layout/DashboardLayout';
import { useAuth } from '../../context/AuthContext';
import { useLocationPreference } from '../../context/LocationContext';
import { useMediaViewer } from '../../context/MediaViewerContext';
import { useSessionDraft } from '../../hooks/useSessionDraft';
import { deleteOwnAccountSafe } from '../../lib/account';
import {
  DEFAULT_MAP_CENTER,
  formatCurrency,
  formatTime12h,
  getCurrentGpsWithAddress,
  type LatLng,
  type StructuredAddress,
} from '../../lib/geo';
import { supabase } from '../../lib/supabase';
import type {
  Address,
  Favorite,
  Order,
  Reservation,
  Review,
  Transaction,
} from '../../types/database';

export function CustomerDashboardPage() {
  const { user, profile, signOut } = useAuth();
  const { location, setPinnedLocation } = useLocationPreference();
  const { openSingleImage, openUserProfile, openDeliveryRoute } = useMediaViewer();
  const routerLoc = useLocation();
  const navigate = useNavigate();
  const justOrderedNumber = (routerLoc.state as { justOrderedNumber?: string } | null)
    ?.justOrderedNumber;

  const [savedTab, setSavedTab] = useSessionDraft('customer_active_tab', 'overview');
  const activeTab = justOrderedNumber ? 'orders' : savedTab;
  const setActiveTab = (tab: string) => setSavedTab(tab);

  const [loading, setLoading] = useState(true);
  const [deleteSuspendedOpen, setDeleteSuspendedOpen] = useState(false);
  const [completedCelebration, setCompletedCelebration] = useState<{
    orderNumber?: string;
    storeName?: string;
  } | null>(null);

  const [orders, setOrders] = useState<Order[]>([]);
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [favorites, setFavorites] = useState<Favorite[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);

  const [receiptOrder, setReceiptOrder] = useState<Order | null>(null);
  const [chatOrder, setChatOrder] = useState<Order | null>(null);
  const [cancelTarget, setCancelTarget] = useState<Order | null>(null);

  // Review Modal state
  const [reviewOrder, setReviewOrder] = useState<Order | null>(null);
  const [reviewRating, setReviewRating] = useSessionDraft('customer_review_rating', 5);
  const [reviewComment, setReviewComment, clearReviewDraft] = useSessionDraft('customer_review_comment', '');
  const [reviewProductId, setReviewProductId] = useState<string>('');
  const reviewBusyRef = useRef(false);

  // Address Form state (supports both Add and Edit, persisted across tab switches)
  const [editingAddressId, setEditingAddressId] = useState<string | null>(null);
  const [addrLabel, setAddrLabel, clearAddrLabelDraft] = useSessionDraft('cust_addr_label', 'Home');
  const [addrComplete, setAddrComplete, clearAddrCompleteDraft] = useSessionDraft('cust_addr_complete', '');
  const [addrHouse, setAddrHouse, clearAddrHouseDraft] = useSessionDraft('cust_addr_house', '');
  const [addrStreet, setAddrStreet, clearAddrStreetDraft] = useSessionDraft('cust_addr_street', '');
  const [addrBarangay, setAddrBarangay, clearAddrBrgyDraft] = useSessionDraft('cust_addr_brgy', '');
  const [addrCity, setAddrCity, clearAddrCityDraft] = useSessionDraft('cust_addr_city', '');
  const [addrProvince, setAddrProvince, clearAddrProvDraft] = useSessionDraft('cust_addr_prov', '');
  const [addrPostal, setAddrPostal, clearAddrPostalDraft] = useSessionDraft('cust_addr_postal', '');
  const [addrNotes, setAddrNotes, clearAddrNotesDraft] = useSessionDraft('cust_addr_notes', '');
  const [addrCoords, setAddrCoords] = useState<LatLng>(location.coords ?? DEFAULT_MAP_CENTER);
  const addrBusyRef = useRef(false);
  const [, setAutoLocatingAddr] = useState(false);
  const [addrGeoNotice, setAddrGeoNotice] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadCustomerData = useCallback(async (silent = false) => {
    if (!user) return;
    if (!silent) setLoading(true);
    try {
      const [
        { data: ords },
        { data: resvs },
        { data: addrs },
        { data: favs },
        { data: revs },
      ] = await Promise.all([
        supabase
          .from('orders')
          .select(
            '*, business:businesses(id, owner_id, name, slug, logo_url, address_line, city_municipality, contact_phone, latitude, longitude), order_items(*), transaction:transactions(*), order_status_history(*)'
          )
          .eq('customer_id', user.id)
          .order('created_at', { ascending: false }),
        supabase
          .from('reservations')
          .select('*, business:businesses(id, owner_id, name, slug, address_line, contact_phone)')
          .eq('customer_id', user.id)
          .order('reservation_date', { ascending: false }),
        supabase
          .from('addresses')
          .select('*')
          .eq('user_id', user.id)
          .order('is_default', { ascending: false }),
        supabase
          .from('favorites')
          .select(
            '*, business:businesses(id, name, slug, logo_url, city_municipality), product:products(id, name, base_price, availability_status, product_images(*), business:businesses(slug, name))'
          )
          .eq('user_id', user.id)
          .order('created_at', { ascending: false }),
        supabase
          .from('reviews')
          .select('*, business:businesses(id, name), product:products(id, name)')
          .eq('customer_id', user.id)
          .order('created_at', { ascending: false }),
      ]);

      if (ords) setOrders(ords as Order[]);
      if (resvs) setReservations(resvs as Reservation[]);
      if (addrs) setAddresses(addrs as Address[]);
      if (favs) setFavorites(favs as Favorite[]);
      if (revs) setReviews(revs as Review[]);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void loadCustomerData();
  }, [loadCustomerData]);

  // Deep-link from clicked notifications (?tab=orders&chatOrderId=... or ?tab=reservations, etc.)
  useEffect(() => {
    if (!routerLoc.search) return;
    const params = new URLSearchParams(routerLoc.search);
    const tabParam = params.get('tab');
    const chatOrderId = params.get('chatOrderId');
    const orderIdParam = params.get('orderId');

    const allowedTabs = new Set([
      'overview',
      'orders',
      'reservations',
      'addresses',
      'favorites',
      'reviews',
      'settings',
    ]);
    if (tabParam && allowedTabs.has(tabParam)) {
      setSavedTab(tabParam);
    }

    if (chatOrderId) {
      if (loading) return;
      const matched = orders.find((o) => o.id === chatOrderId);
      if (matched) {
        setSavedTab('orders');
        setChatOrder(matched);
      }
      navigate('/customer', { replace: true });
      return;
    }

    if (orderIdParam || tabParam) {
      navigate('/customer', { replace: true });
    }
  }, [loading, navigate, orders, routerLoc.search, setSavedTab]);

  // Real-time order updates for customer tracking
  useEffect(() => {
    if (!user) return;
    const ch = supabase
      .channel(`customer-orders:${user.id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'orders',
          filter: `customer_id=eq.${user.id}`,
        },
        (payload) => {
          if (
            payload.eventType === 'UPDATE' &&
            (payload.new as { order_status?: string } | null)?.order_status === 'completed' &&
            (payload.old as { order_status?: string } | null)?.order_status !== 'completed'
          ) {
            const newOrder = payload.new as { order_number?: string; business_id?: string };
            const matched = orders.find((o) => o.business_id === newOrder.business_id);
            setCompletedCelebration({
              orderNumber: newOrder.order_number,
              storeName: matched?.business?.name,
            });
          }
          void loadCustomerData(true);
        }
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(ch);
    };
  }, [loadCustomerData, user]);

  const resetAddressForm = () => {
    setEditingAddressId(null);
    setAddrLabel('Home');
    setAddrComplete('');
    setAddrHouse('');
    setAddrStreet('');
    setAddrBarangay('');
    setAddrCity('');
    setAddrProvince('');
    setAddrPostal('');
    setAddrNotes('');
    setAddrCoords(location.coords ?? DEFAULT_MAP_CENTER);
  };

  const applyStructuredAddress = (parts?: StructuredAddress | null, forceOverwrite = false) => {
    if (!parts) return;
    if (parts.houseBuilding && (forceOverwrite || !addrHouse)) setAddrHouse(parts.houseBuilding);
    if (parts.street && (forceOverwrite || !addrStreet)) setAddrStreet(parts.street);
    if (parts.barangay && (forceOverwrite || !addrBarangay)) setAddrBarangay(parts.barangay);
    if (parts.city && (forceOverwrite || !addrCity)) setAddrCity(parts.city);
    if (parts.province && (forceOverwrite || !addrProvince)) setAddrProvince(parts.province);
    if (parts.postalCode && (forceOverwrite || !addrPostal)) setAddrPostal(parts.postalCode);
    if (parts.completeAddress && (forceOverwrite || !addrComplete)) {
      setAddrComplete(parts.completeAddress);
    }
  };

  const handleAutoLocateAddress = async () => {
    setAutoLocatingAddr(true);
    setAddrGeoNotice(null);
    try {
      const res = await getCurrentGpsWithAddress();
      setAddrCoords(res.coords);
      applyStructuredAddress(res.address, true);
      setFeedback('Location detected! Map pinned and address fields auto-filled.');
    } catch (err) {
      setAddrGeoNotice(
        err instanceof Error ? err.message : 'Unable to detect your GPS location.'
      );
    } finally {
      setAutoLocatingAddr(false);
    }
  };

  const handleStartEditAddress = (a: Address) => {
    setEditingAddressId(a.id);
    setAddrLabel(a.label);
    setAddrComplete(a.complete_address);
    setAddrHouse(a.house_building ?? '');
    setAddrStreet(a.street ?? '');
    setAddrBarangay(a.barangay);
    setAddrCity(a.city_municipality);
    setAddrProvince(a.province);
    setAddrPostal(a.postal_code ?? '');
    setAddrNotes(a.delivery_instructions ?? '');
    setAddrCoords({ lat: a.latitude, lng: a.longitude });
  };

  const handleSaveAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    if (
      addrBusyRef.current ||
      !user ||
      !addrComplete.trim() ||
      !addrBarangay.trim() ||
      !addrCity.trim() ||
      !addrProvince.trim()
    ) {
      return;
    }
    addrBusyRef.current = true;
    try {
      const addrPayload = {
        label: addrLabel.trim() || 'Home',
        complete_address: addrComplete.trim(),
        house_building: addrHouse.trim() || null,
        street: addrStreet.trim() || null,
        barangay: addrBarangay.trim(),
        city_municipality: addrCity.trim(),
        province: addrProvince.trim(),
        postal_code: addrPostal.trim() || null,
        delivery_instructions: addrNotes.trim() || null,
        latitude: addrCoords.lat,
        longitude: addrCoords.lng,
      };

      const { error } = editingAddressId
        ? await supabase
            .from('addresses')
            .update(addrPayload)
            .eq('id', editingAddressId)
            .eq('user_id', user.id)
        : await supabase.from('addresses').insert({
            ...addrPayload,
            user_id: user.id,
            is_default: addresses.length === 0,
          });

      if (!error) {
        const wasEditing = Boolean(editingAddressId);
        resetAddressForm();
        clearAddrLabelDraft();
        clearAddrCompleteDraft();
        clearAddrHouseDraft();
        clearAddrStreetDraft();
        clearAddrBrgyDraft();
        clearAddrCityDraft();
        clearAddrProvDraft();
        clearAddrPostalDraft();
        clearAddrNotesDraft();
        await loadCustomerData(true);
        setFeedback(
          wasEditing ? 'Saved address updated!' : 'Delivery address saved!'
        );
      }
    } finally {
      addrBusyRef.current = false;
    }
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (reviewBusyRef.current || !user || !profile || !reviewOrder || !reviewComment.trim()) return;
    reviewBusyRef.current = true;
    try {
      const { error } = await supabase.from('reviews').insert({
        order_id: reviewOrder.id,
        customer_id: user.id,
        reviewer_name: profile.full_name,
        business_id: reviewOrder.business_id,
        product_id: reviewProductId || null,
        business_rating: reviewRating,
        product_rating: reviewProductId ? reviewRating : null,
        comment: reviewComment.trim(),
      });
      if (error) {
        setFeedback(error.message);
      } else {
        setReviewOrder(null);
        clearReviewDraft();
        await loadCustomerData(true);
        setFeedback('Thank you! Your review has been published.');
      }
    } finally {
      reviewBusyRef.current = false;
    }
  };

  const pendingCount = orders.filter((o) =>
    ['pending', 'confirmed', 'preparing', 'ready_for_pickup', 'out_for_delivery'].includes(
      o.order_status
    )
  ).length;
  const completedCount = orders.filter((o) => o.order_status === 'completed').length;

  const navItems: SidebarNavItem[] = [
    { id: 'overview', label: 'Dashboard', icon: <LayoutDashboard className="h-4 w-4" /> },
    {
      id: 'orders',
      label: 'My Orders',
      icon: <ShoppingBag className="h-4 w-4" />,
      badge: pendingCount,
    },
    { id: 'reservations', label: 'Reservations', icon: <CalendarClock className="h-4 w-4" /> },
    { id: 'addresses', label: 'Addresses', icon: <MapPin className="h-4 w-4" /> },
    { id: 'favorites', label: 'Favorites', icon: <Heart className="h-4 w-4" /> },
    { id: 'reviews', label: 'Reviews', icon: <Star className="h-4 w-4" /> },
    { id: 'settings', label: 'Profile & Settings', icon: <Settings className="h-4 w-4" /> },
  ];

  const getProgressPercent = (status: string) => {
    const steps: Record<string, number> = {
      pending: 20,
      confirmed: 40,
      preparing: 65,
      ready_for_pickup: 85,
      out_for_delivery: 85,
      completed: 100,
    };
    return steps[status] ?? 0;
  };

  // Suspended Customer Recovery Portal — lets suspended customers register a brand-new account cleanly
  if (profile?.status === 'suspended') {
    return (
      <div className="min-h-screen bg-[#1C1917] text-white flex items-center justify-center p-4 relative overflow-hidden">
        <div className="pointer-events-none absolute -top-24 -left-16 h-80 w-80 rounded-full bg-[#FF6B00]/25 blur-[130px] animate-hg-aurora" />
        <div className="pointer-events-none absolute -bottom-24 right-0 h-80 w-80 rounded-full bg-rose-500/20 blur-[130px] animate-hg-float-delayed" />

        <Tilt4DCard maxTilt={5} className="w-full max-w-lg relative z-10 rounded-3xl">
          <div className="rounded-3xl bg-[#1C1917]/95 backdrop-blur-xl border border-white/15 p-7 sm:p-8 shadow-2xl space-y-5">
            <div className="flex items-start gap-3">
              <div className="h-12 w-12 rounded-2xl bg-red-500/20 border border-red-500/40 flex items-center justify-center shrink-0">
                <AlertTriangle className="h-6 w-6 text-red-400" />
              </div>
              <div>
                <span className="inline-flex items-center gap-1 rounded-full bg-red-500/20 border border-red-500/30 px-2.5 py-0.5 text-[10px] font-extrabold uppercase text-red-300">
                  Customer Account Suspended
                </span>
                <h1 className="mt-1.5 text-xl font-extrabold">
                  Want to Register a New Account?
                </h1>
                <p className="text-xs text-stone-400 mt-1">
                  Current account: <strong className="text-white">{profile.email}</strong>
                </p>
              </div>
            </div>

            {profile.suspension_reason && (
              <div className="rounded-2xl bg-red-500/10 border border-red-500/30 p-3.5 text-xs text-red-200">
                <strong>Suspension Reason:</strong> {profile.suspension_reason}
              </div>
            )}

            {feedback && (
              <div className="rounded-xl bg-red-500/20 border border-red-500/40 p-3 text-xs text-red-200">
                {feedback}
              </div>
            )}

            <p className="text-xs text-stone-300 leading-relaxed">
              This account has been suspended by an administrator and can no longer place orders. You can register a new active account below to continue using HunGrab.
            </p>

            <div className="space-y-2.5">
              <button
                type="button"
                onClick={async () => {
                  await signOut();
                  navigate('/register', { replace: true });
                }}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r bg-[#FF6B00] hover:bg-[#E55D00] py-3 text-xs font-extrabold text-white shadow-lg shadow-orange-500/25 cursor-pointer"
              >
                <UserPlus className="h-4 w-4" />
                Register a New Account
              </button>

              <button
                type="button"
                onClick={() => setDeleteSuspendedOpen(true)}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-red-500/40 bg-red-500/15 hover:bg-red-500/25 py-2.5 text-xs font-bold text-red-200 cursor-pointer"
              >
                <Trash2 className="h-4 w-4" />
                Delete Suspended Account &amp; Register Fresh
              </button>

              <button
                type="button"
                onClick={async () => {
                  await signOut();
                  navigate('/', { replace: true });
                }}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-white/20 py-2.5 min-h-[44px] text-xs font-bold text-stone-300 hover:bg-white/10 cursor-pointer"
              >
                <LogOut className="h-4 w-4" />
                Sign Out to Marketplace
              </button>
            </div>
          </div>
        </Tilt4DCard>

        <ConfirmDialog
          open={deleteSuspendedOpen}
          title="Delete Suspended Account & Register New?"
          description="This permanently removes your suspended credentials and favorites while keeping historical order records anonymized, so you can immediately register a fresh account."
          confirmLabel="Delete & Go to Register"
          onCancel={() => setDeleteSuspendedOpen(false)}
          onConfirm={async () => {
            const { error } = await deleteOwnAccountSafe(profile?.role);
            if (error) {
              setFeedback(error);
              setDeleteSuspendedOpen(false);
              return;
            }
            setDeleteSuspendedOpen(false);
            await signOut();
            navigate('/register', { replace: true });
          }}
        />
      </div>
    );
  }

  return (
    <DashboardLayout
      roleBadge="Customer Portal"
      title={`Hello, ${profile?.full_name ?? 'Customer'}!`}
      subtitle="Track your active food & drink deliveries, pickups, reservations, and saved pins."
      navItems={navItems}
      activeTab={activeTab}
      onTabChange={setActiveTab}
      headerRight={
        <Link
          to="/"
          className="rounded-xl bg-[#FF6B00] hover:bg-[#E55D00] px-3.5 py-2 text-xs font-bold text-white"
        >
          Order Food
        </Link>
      }
    >
      {justOrderedNumber && (
        <div
          className="relative mb-5 rounded-2xl bg-[#1C1917] text-white border border-emerald-400/40 overflow-hidden animate-hg-pop"
          style={{ boxShadow: '0 0 26px rgba(16, 185, 129, 0.28)' }}
        >
          <div className="h-1 w-full hg-led-strip" />
          <div className="p-4 flex items-center gap-3">
            <span className="h-8 w-8 rounded-xl bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center shrink-0">
              <Check className="h-4 w-4 text-emerald-300" />
            </span>
            <p className="text-xs sm:text-sm font-bold">
              Order <span className="text-[#FF8C3A] font-mono">{justOrderedNumber}</span> placed successfully! Track live updates below.
            </p>
          </div>
        </div>
      )}

      {feedback && (
        <div className="mb-5 rounded-2xl bg-[#FFF4ED] border border-[#FF6B00]/25 p-3 text-xs font-bold text-[#1C1917] flex justify-between">
          <span>{feedback}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* OVERVIEW TAB matching UI Design + Gen Z Bento Upgrade */}
      {activeTab === 'overview' && (
        <div className="space-y-6 animate-hg-pop">
          {/* Gen Z Customer Hero Card */}
          <div
            className="relative rounded-3xl overflow-hidden bg-[#1C1917] text-white p-6 sm:p-7 shadow-xl"
            style={{
              backgroundImage:
                'linear-gradient(120deg, rgba(17,17,20,0.92), rgba(24,24,27,0.78)), url("https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=1400&q=80")',
              backgroundSize: 'cover',
              backgroundPosition: 'center',
            }}
          >
            <div className="pointer-events-none absolute -top-12 right-10 h-44 w-44 rounded-full bg-[#FF6B00]/30 blur-3xl" />
            <div className="relative z-10 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <UserAvatar
                  avatarUrl={profile?.avatar_url}
                  fullName={profile?.full_name}
                  size="lg"
                />
                <div>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FF6B00]/25 border border-[#FF6B00]/40 px-2.5 py-0.5 text-[10px] font-extrabold text-[#FF8C3A]">
                    READY TO ORDER
                  </span>
                  <h2 className="mt-1 text-xl sm:text-2xl font-extrabold">
                    Craving something fire today?
                  </h2>
                  <p className="text-xs text-stone-300 mt-0.5">
                    Search range: <strong className="text-white">{location.rangeKm === 0 ? 'All km' : `${location.rangeKm} km`}</strong> around {location.label}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <div className="hidden md:flex -space-x-3 mr-2 animate-hg-float">
                  <img
                    src="https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=150&q=80"
                    alt=""
                    className="h-11 w-11 rounded-full object-cover border-2 border-white shadow-lg"
                  />
                  <img
                    src="https://images.unsplash.com/photo-1558857563-b371033873b8?auto=format&fit=crop&w=150&q=80"
                    alt=""
                    className="h-11 w-11 rounded-full object-cover border-2 border-white shadow-lg"
                  />
                  <img
                    src="https://images.unsplash.com/photo-1563805042-7684c019e1cb?auto=format&fit=crop&w=150&q=80"
                    alt=""
                    className="h-11 w-11 rounded-full object-cover border-2 border-white shadow-lg"
                  />
                </div>
                <Link
                  to="/"
                  className="rounded-xl bg-[#FF6B00] hover:bg-[#E55D00] px-4 py-2.5 text-xs font-extrabold text-white shadow-lg shadow-orange-500/30 transition active:scale-95"
                >
                  Explore Nearby Menu
                </Link>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Tilt4DCard glowColor="rgba(255,255,255,0.28)" className="rounded-2xl">
              <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#FF6B00] to-[#E55D00] text-white p-5 shadow-lg shadow-orange-500/20">
                <div className="absolute -right-4 -bottom-4 h-20 w-20 rounded-full bg-white/15" />
                <p className="text-xs font-bold uppercase tracking-wide opacity-90">Total Orders</p>
                <p className="mt-2 text-4xl font-extrabold">{orders.length}</p>
              </div>
            </Tilt4DCard>
            <Tilt4DCard glowColor="rgba(255,255,255,0.28)" className="rounded-2xl">
              <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-amber-500 to-orange-500 text-white p-5 shadow-lg shadow-amber-500/20">
                <div className="absolute -right-4 -bottom-4 h-20 w-20 rounded-full bg-white/15" />
                <p className="text-xs font-bold uppercase tracking-wide opacity-90">Active / Pending</p>
                <p className="mt-2 text-4xl font-extrabold">{pendingCount}</p>
              </div>
            </Tilt4DCard>
            <Tilt4DCard glowColor="rgba(255,255,255,0.28)" className="rounded-2xl">
              <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white p-5 shadow-lg shadow-emerald-500/20">
                <div className="absolute -right-4 -bottom-4 h-20 w-20 rounded-full bg-white/15" />
                <p className="text-xs font-bold uppercase tracking-wide opacity-90">Delivered / Completed</p>
                <p className="mt-2 text-4xl font-extrabold">{completedCount}</p>
              </div>
            </Tilt4DCard>
          </div>

          {/* Photo-Backed Quick Bento Shortcuts */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Tilt4DCard maxTilt={6} className="rounded-2xl">
              <button
                type="button"
                onClick={() => setActiveTab('favorites')}
                className="w-full relative h-28 rounded-2xl overflow-hidden text-left group cursor-pointer shadow-sm"
              >
                <img
                  src="https://images.unsplash.com/photo-1556679343-c7306c1976bc?auto=format&fit=crop&w=600&q=80"
                  alt=""
                  className="h-full w-full object-cover group-hover:scale-110 transition duration-500"
                />
                <div className="absolute inset-0 bg-gradient-to-r from-black/80 via-black/45 to-transparent p-4 flex flex-col justify-between text-white">
                  <span className="inline-flex w-fit items-center gap-1 rounded-full bg-rose-500 px-2 py-0.5 text-[10px] font-extrabold">
                    <Heart className="h-3 w-3 fill-white" /> {favorites.length} Saved
                  </span>
                  <span className="text-sm font-extrabold">Favorites &amp; Cravings &rarr;</span>
                </div>
              </button>
            </Tilt4DCard>

            <Tilt4DCard maxTilt={6} className="rounded-2xl">
              <button
                type="button"
                onClick={() => setActiveTab('addresses')}
                className="w-full relative h-28 rounded-2xl overflow-hidden text-left group cursor-pointer shadow-sm"
              >
                <img
                  src="https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=600&q=80"
                  alt=""
                  className="h-full w-full object-cover group-hover:scale-110 transition duration-500"
                />
                <div className="absolute inset-0 bg-gradient-to-r from-black/80 via-black/45 to-transparent p-4 flex flex-col justify-between text-white">
                  <span className="inline-flex w-fit items-center gap-1 rounded-full bg-[#FF6B00] px-2 py-0.5 text-[10px] font-extrabold">
                    <MapPin className="h-3 w-3" /> {addresses.length} Pins
                  </span>
                  <span className="text-sm font-extrabold">Edit Address Pins &rarr;</span>
                </div>
              </button>
            </Tilt4DCard>

            <Tilt4DCard maxTilt={6} className="rounded-2xl">
              <button
                type="button"
                onClick={() => setActiveTab('reservations')}
                className="w-full relative h-28 rounded-2xl overflow-hidden text-left group cursor-pointer shadow-sm"
              >
                <img
                  src="https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=600&q=80"
                  alt=""
                  className="h-full w-full object-cover group-hover:scale-110 transition duration-500"
                />
                <div className="absolute inset-0 bg-gradient-to-r from-black/80 via-black/45 to-transparent p-4 flex flex-col justify-between text-white">
                  <span className="inline-flex w-fit items-center gap-1 rounded-full bg-emerald-500 px-2 py-0.5 text-[10px] font-extrabold">
                    <Sparkles className="h-3 w-3" /> {reservations.length} Bookings
                  </span>
                  <span className="text-sm font-extrabold">Dine-In Reservations &rarr;</span>
                </div>
              </button>
            </Tilt4DCard>
          </div>

          <div className="rounded-3xl bg-white border border-[#E7E5E4] p-6 hg-warm-shadow">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-extrabold text-[#1C1917]">Recent Orders</h2>
              <button
                type="button"
                onClick={() => setActiveTab('orders')}
                className="text-xs font-bold text-[#FF6B00] hover:underline cursor-pointer"
              >
                View All &rarr;
              </button>
            </div>

            {loading ? (
              <p className="text-xs text-[#6B7280]">Loading your orders...</p>
            ) : orders.length === 0 ? (
              <div className="py-8 text-center space-y-3">
                <div className="flex justify-center -space-x-2 animate-hg-float">
                  <img
                    src="https://images.unsplash.com/photo-1565299624946-b28f40a0ae38?auto=format&fit=crop&w=160&q=80"
                    alt=""
                    className="h-14 w-14 rounded-2xl object-cover border-2 border-white shadow-md -rotate-6"
                  />
                  <img
                    src="https://images.unsplash.com/photo-1551024601-bec78aea704b?auto=format&fit=crop&w=160&q=80"
                    alt=""
                    className="h-14 w-14 rounded-2xl object-cover border-2 border-white shadow-md rotate-6"
                  />
                </div>
                <p className="text-sm font-extrabold text-[#1C1917]">No orders yet — let&apos;s fix that!</p>
                <Link
                  to="/"
                  className="inline-block rounded-xl bg-[#FF6B00] hover:bg-[#E55D00] px-5 py-2.5 text-xs font-bold text-white shadow-md shadow-orange-500/20"
                >
                  Browse Nearby Stores
                </Link>
              </div>
            ) : (
              <div className="space-y-3">
                {orders.slice(0, 5).map((o) => {
                  const firstImg =
                    o.order_items?.[0]?.product_image_snapshot ||
                    o.business?.logo_url ||
                    'https://placehold.co/80x80?text=Order';
                  return (
                    <div
                      key={o.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E7E5E4] bg-[#FCFBF9] p-3"
                    >
                      <div className="flex items-center gap-3">
                        <img
                          src={firstImg}
                          alt=""
                          className="h-14 w-14 rounded-xl object-cover border border-[#E7E5E4] bg-white"
                        />
                        <div>
                          <p className="text-sm font-extrabold text-[#1C1917]">
                            {o.order_items?.[0]?.product_name_snapshot || o.business?.name}
                            {(o.order_items?.length ?? 0) > 1 &&
                              ` + ${(o.order_items?.length ?? 1) - 1} more`}
                          </p>
                          <p className="text-xs text-[#6B7280]">
                            {o.business?.name} • {o.order_number}
                          </p>
                          <div className="mt-1 flex items-center gap-2">
                            <span className="text-xs font-extrabold text-[#1C1917]">
                              {formatCurrency(o.total_amount)}
                            </span>
                            <OrderStatusBadge status={o.order_status} />
                          </div>
                        </div>
                      </div>
                      <span className="text-xs text-[#6B7280]">
                        {new Date(o.created_at).toLocaleDateString()}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* MY ORDERS TAB */}
      {activeTab === 'orders' && (
        <div className="space-y-4">
          {orders.length === 0 ? (
            <div className="rounded-3xl bg-white border border-[#E7E5E4] p-10 text-center text-sm text-[#6B7280] hg-warm-shadow">
              You haven&apos;t placed any orders yet.
            </div>
          ) : (
            orders.map((order) => {
              const tx = Array.isArray(order.transaction)
                ? order.transaction[0]
                : (order.transaction as Transaction | undefined);
              const pct = getProgressPercent(order.order_status);

              return (
                <div
                  key={order.id}
                  className="rounded-3xl bg-white border border-[#E7E5E4] p-5 hg-warm-shadow space-y-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-extrabold text-[#1C1917]">
                          {order.order_number}
                        </span>
                        <OrderStatusBadge status={order.order_status} />
                        <span className="rounded-full bg-[#FCFBF9] px-2.5 py-0.5 text-[10px] font-bold uppercase text-[#1C1917]">
                          {order.order_type}
                        </span>
                        <span className="rounded-full bg-[#FFF4ED] px-2.5 py-0.5 text-[10px] font-bold text-[#FF6B00]">
                          {order.schedule_mode === 'scheduled' && order.scheduled_for
                            ? `Scheduled: ${new Date(order.scheduled_for).toLocaleString()}`
                            : 'Right Away'}
                        </span>
                      </div>
                      <p className="text-xs text-[#6B7280] mt-1 flex flex-wrap items-center gap-2">
                        <span>
                          Store:{' '}
                          {order.business?.slug ? (
                            <Link
                              to={`/store/${order.business.slug}`}
                              className="font-bold text-[#FF6B00] hover:underline"
                            >
                              {order.business.name}
                            </Link>
                          ) : (
                            <strong className="text-[#1C1917]">{order.business?.name}</strong>
                          )}{' '}
                          • {new Date(order.created_at).toLocaleString()}
                        </span>
                        {order.business?.owner_id && (
                          <button
                            type="button"
                            onClick={() =>
                              openUserProfile(order.business!.owner_id, {
                                businessId: order.business!.id,
                                storeSlug: order.business!.slug,
                                deliveryContact: order.business!.contact_phone,
                                fallbackAvatar: order.business!.logo_url,
                              })
                            }
                            className="rounded-full bg-[#FFF4ED] border border-[#FF6B00]/25 px-2 py-0.5 text-[10px] font-bold text-[#FF6B00] hover:bg-[#FF6B00] hover:text-white transition cursor-pointer"
                          >
                            View Seller Info
                          </button>
                        )}
                      </p>
                    </div>

                    <div className="text-right">
                      <p className="text-lg font-extrabold text-[#FF6B00]">
                        {formatCurrency(order.total_amount)}
                      </p>
                      <OrderStatusBadge status={tx?.payment_status ?? 'unpaid'} />
                    </div>
                  </div>

                  {/* Progress Bar */}
                  {!['cancelled', 'rejected'].includes(order.order_status) && (
                    <div>
                      <div className="h-2 w-full rounded-full bg-[#FCFBF9] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#FF6B00] transition-all duration-500"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <div className="mt-1 flex justify-between text-[10px] font-semibold text-[#6B7280]">
                        <span>Pending</span>
                        <span>Confirmed</span>
                        <span>Preparing</span>
                        <span>
                          {order.order_type === 'pickup' ? 'Ready' : 'On the Way'}
                        </span>
                        <span>Completed</span>
                      </div>
                    </div>
                  )}

                  {/* Expected Food / Drink Items */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {(order.order_items ?? []).map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center gap-3 rounded-xl bg-[#FCFBF9] border border-[#E7E5E4] p-2"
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
                          className="h-12 w-12 rounded-lg object-cover border border-[#E7E5E4] cursor-pointer hover:scale-105 transition"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-bold text-[#1C1917] truncate">
                            {item.quantity}× {item.product_name_snapshot}
                          </p>
                          <p className="text-[11px] text-[#6B7280]">
                            {formatCurrency(item.line_total)}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>

                  {order.customer_reference_image_url && (
                    <div className="flex items-center gap-3 text-xs bg-[#FCFBF9] p-2.5 rounded-xl border border-[#E7E5E4]">
                      <img
                        src={order.customer_reference_image_url}
                        alt="Uploaded reference"
                        onClick={() =>
                          openSingleImage(
                            order.customer_reference_image_url!,
                            `Reference Photo (${order.order_number})`
                          )
                        }
                        className="h-12 w-12 rounded-lg object-cover cursor-pointer hover:scale-105 transition"
                      />
                      <span className="text-[#6B7280] font-medium">
                        Your uploaded delivery/reference photo attached for seller
                      </span>
                    </div>
                  )}

                  {order.rejection_reason && (
                    <p className="text-xs text-red-600 bg-red-50 rounded-xl p-2.5">
                      <strong>Seller Rejection Reason:</strong> {order.rejection_reason}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E7E5E4]">
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => setReceiptOrder(order)}
                        className="inline-flex items-center gap-1 rounded-xl border border-[#E7E5E4] px-3 py-1.5 text-xs font-bold text-[#1C1917] hover:bg-[#FCFBF9] cursor-pointer"
                      >
                        <Receipt className="h-3.5 w-3.5" /> Receipt
                      </button>
                      <button
                        type="button"
                        onClick={() => setChatOrder(order)}
                        className="inline-flex items-center gap-1 rounded-xl border border-[#E7E5E4] px-3 py-1.5 text-xs font-bold text-[#1C1917] hover:bg-[#FCFBF9] cursor-pointer"
                      >
                        <MessageSquare className="h-3.5 w-3.5" /> Chat Seller
                      </button>
                      {order.order_type === 'delivery' &&
                        order.delivery_lat != null &&
                        order.delivery_lng != null && (
                          <button
                            type="button"
                            onClick={() =>
                              openDeliveryRoute({
                                orderNumber: order.order_number,
                                storeName: order.business?.name || 'Store Kitchen',
                                storeAddress: order.business
                                  ? `${order.business.address_line}, ${order.business.city_municipality}`
                                  : null,
                                storeLat: order.business?.latitude,
                                storeLng: order.business?.longitude,
                                customerName: profile?.full_name || 'Your Delivery Pin',
                                deliveryAddress: order.delivery_address_snapshot,
                                deliveryInstructions: order.order_instructions,
                                deliveryLat: order.delivery_lat!,
                                deliveryLng: order.delivery_lng!,
                              })
                            }
                            className="inline-flex items-center gap-1 rounded-xl bg-[#FFF4ED] border border-[#FF6B00]/25 px-3 py-1.5 text-xs font-bold text-[#FF6B00] hover:bg-[#FF6B00]/15 cursor-pointer"
                          >
                            <MapPin className="h-3.5 w-3.5" /> Delivery Route
                          </button>
                        )}
                    </div>

                    <div className="flex gap-2">
                      {['pending', 'confirmed'].includes(order.order_status) && (
                        <button
                          type="button"
                          onClick={() => setCancelTarget(order)}
                          className="inline-flex items-center gap-1 rounded-xl bg-red-50 border border-red-200 px-3 py-1.5 text-xs font-bold text-red-600 hover:bg-red-100 cursor-pointer"
                        >
                          <XCircle className="h-3.5 w-3.5" /> Cancel Order
                        </button>
                      )}
                      {order.order_status === 'completed' && (
                        <button
                          type="button"
                          onClick={() => {
                            setReviewOrder(order);
                            setReviewProductId(order.order_items?.[0]?.product_id ?? '');
                          }}
                          className="inline-flex items-center gap-1 rounded-xl bg-[#FF6B00] px-3.5 py-1.5 text-xs font-bold text-white hover:bg-[#E55D00] cursor-pointer"
                        >
                          <Star className="h-3.5 w-3.5" /> Leave Review
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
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
              No reservations booked yet.
            </p>
          ) : (
            <div className="space-y-3">
              {reservations.map((r) => (
                <div
                  key={r.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E7E5E4] p-4"
                >
                  <div>
                    <p className="text-sm font-extrabold text-[#1C1917]">
                      {r.business?.name ?? 'Store Closed / Removed'}
                    </p>
                    <p className="text-xs text-[#6B7280]">
                      {r.reservation_date} at {formatTime12h(r.reservation_time)} •{' '}
                      <strong>{r.guest_count} guests</strong> ({r.schedule_mode.replace('_', ' ')})
                    </p>
                    {r.special_requests && (
                      <p className="text-xs text-[#6B7280] mt-0.5">
                        Note: {r.special_requests}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <OrderStatusBadge status={r.reservation_status} />
                    {r.order_id &&
                      ['pending', 'confirmed'].includes(r.reservation_status) && (
                        <button
                          type="button"
                          onClick={async () => {
                            const { error } = await supabase.rpc('update_order_status_secure', {
                              p_order_id: r.order_id,
                              p_new_status: 'cancelled',
                              p_reason: 'Reservation cancelled by customer',
                            });
                            if (error) setFeedback(error.message);
                            else {
                              setFeedback('Reservation cancelled.');
                              await loadCustomerData();
                            }
                          }}
                          className="rounded-xl bg-red-50 border border-red-200 px-3 py-1 text-[11px] font-bold text-red-600 hover:bg-red-100 cursor-pointer"
                        >
                          Cancel
                        </button>
                      )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ADDRESSES TAB */}
      {activeTab === 'addresses' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleSaveAddress}
            className="lg:col-span-7 rounded-3xl bg-white border border-[#E7E5E4] p-5 sm:p-6 space-y-3 hg-warm-shadow"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-extrabold text-[#1C1917] flex items-center gap-2">
                {editingAddressId ? (
                  <>
                    <Edit3 className="h-4 w-4 text-[#FF6B00]" /> Edit Saved Address
                  </>
                ) : (
                  <>
                    <Plus className="h-4 w-4 text-[#FF6B00]" /> Add Delivery Address &amp; Map Pin
                  </>
                )}
              </h2>

              <button
                type="button"
                onClick={() => void handleAutoLocateAddress()}
                className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#FFF4ED] border border-[#FF6B00]/25 px-3.5 py-2 text-xs font-extrabold text-[#FF6B00] hover:bg-[#FF6B00]/15 cursor-pointer"
              >
                <LocateFixed className="h-3.5 w-3.5 shrink-0" />
                Turn On Location (Auto-Pin &amp; Fill)
              </button>
            </div>
            {addrGeoNotice && (
              <div className="rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-xs text-amber-900 flex items-start justify-between gap-2 leading-relaxed">
                <span>{addrGeoNotice}</span>
                <button
                  type="button"
                  onClick={() => setAddrGeoNotice(null)}
                  className="font-bold underline shrink-0 cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                required
                value={addrLabel}
                onChange={(e) => setAddrLabel(e.target.value)}
                placeholder="Label (Home, Office)"
                className="rounded-xl border border-[#E7E5E4] px-3 py-2 min-h-[44px] text-base sm:text-sm"
              />
              <input
                type="text"
                value={addrHouse}
                onChange={(e) => setAddrHouse(e.target.value)}
                placeholder="House # / Building"
                className="rounded-xl border border-[#E7E5E4] px-3 py-2 min-h-[44px] text-base sm:text-sm"
              />
              <input
                type="text"
                value={addrStreet}
                onChange={(e) => setAddrStreet(e.target.value)}
                placeholder="Street"
                className="rounded-xl border border-[#E7E5E4] px-3 py-2 min-h-[44px] text-base sm:text-sm"
              />
              <input
                type="text"
                required
                value={addrBarangay}
                onChange={(e) => setAddrBarangay(e.target.value)}
                placeholder="Barangay *"
                className="rounded-xl border border-[#E7E5E4] px-3 py-2 min-h-[44px] text-base sm:text-sm"
              />
              <input
                type="text"
                required
                value={addrCity}
                onChange={(e) => setAddrCity(e.target.value)}
                placeholder="City / Municipality *"
                className="rounded-xl border border-[#E7E5E4] px-3 py-2 min-h-[44px] text-base sm:text-sm"
              />
              <input
                type="text"
                required
                value={addrProvince}
                onChange={(e) => setAddrProvince(e.target.value)}
                placeholder="Province *"
                className="rounded-xl border border-[#E7E5E4] px-3 py-2 min-h-[44px] text-base sm:text-sm"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                value={addrPostal}
                onChange={(e) => setAddrPostal(e.target.value)}
                placeholder="Postal Code"
                className="rounded-xl border border-[#E7E5E4] px-3 py-2 min-h-[44px] text-base sm:text-sm"
              />
              <input
                type="text"
                value={addrNotes}
                onChange={(e) => setAddrNotes(e.target.value)}
                placeholder="Delivery Instructions (Landmark)"
                className="rounded-xl border border-[#E7E5E4] px-3 py-2 min-h-[44px] text-base sm:text-sm"
              />
            </div>
            <input
              type="text"
              required
              value={addrComplete}
              onChange={(e) => setAddrComplete(e.target.value)}
              placeholder="Complete Address Summary *"
              className="w-full rounded-xl border border-[#E7E5E4] px-3 py-2 min-h-[44px] text-base sm:text-sm"
            />
            <MapPinPicker
              value={addrCoords}
              pinLabel={addrLabel || 'Delivery Pin'}
              heightClass="h-52"
              onChange={(c, resolved, parts) => {
                setAddrCoords(c);
                setAddrGeoNotice(null);
                applyStructuredAddress(parts, true);
                if (resolved) setAddrComplete(resolved);
              }}
            />
            <div className="flex gap-2">
              {editingAddressId && (
                <button
                  type="button"
                  onClick={resetAddressForm}
                  className="rounded-xl border border-[#E7E5E4] px-4 py-2.5 text-sm font-bold text-[#1C1917] hover:bg-[#FCFBF9] cursor-pointer"
                >
                  Cancel
                </button>
              )}
              <button
                type="submit"
                className="flex-1 rounded-xl bg-[#FF6B00] py-2.5 text-sm font-bold text-white hover:bg-[#E55D00] cursor-pointer"
              >
                {editingAddressId ? 'Save Address Changes' : 'Save Address'}
              </button>
            </div>
          </form>

          <div className="lg:col-span-5 space-y-3">
            <h2 className="text-base font-extrabold text-[#1C1917]">
              Saved Addresses ({addresses.length})
            </h2>
            {addresses.length === 0 ? (
              <div className="rounded-2xl bg-white border border-[#E7E5E4] p-6 text-xs text-[#6B7280]">
                No saved addresses yet. Turn on location or add and pin your address above!
              </div>
            ) : (
              addresses.map((a) => (
                <div
                  key={a.id}
                  className={`rounded-2xl bg-white border p-4 space-y-1.5 transition ${
                    editingAddressId === a.id
                      ? 'border-[#FF6B00] ring-2 ring-[#FF6B00]/15'
                      : 'border-[#E7E5E4]'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold text-[#1C1917] flex items-center gap-1.5">
                      <MapPin className="h-3.5 w-3.5 text-[#FF6B00]" />
                      {a.label}
                      {a.is_default && (
                        <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] text-emerald-700">
                          Default
                        </span>
                      )}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleStartEditAddress(a)}
                        className="min-h-[36px] inline-flex items-center gap-1 rounded-lg bg-[#FCFBF9] border border-[#E7E5E4] hover:bg-[#FFF4ED] px-2.5 py-1 text-[11px] font-bold text-[#1C1917] hover:text-[#FF6B00] cursor-pointer"
                        title="Edit Address"
                      >
                        <Edit3 className="h-3 w-3" /> Edit
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          if (editingAddressId === a.id) resetAddressForm();
                          await supabase.from('addresses').delete().eq('id', a.id);
                          await loadCustomerData();
                        }}
                        className="text-red-500 hover:text-red-700 cursor-pointer p-1"
                        title="Delete Address"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                  <p className="text-xs text-[#6B7280]">{a.complete_address}</p>
                  <div className="flex items-center justify-between pt-1">
                    <button
                      type="button"
                      onClick={async () => {
                        await setPinnedLocation(
                          { lat: a.latitude, lng: a.longitude },
                          a.label,
                          true
                        );
                        setFeedback(`Marketplace location switched to "${a.label}"`);
                      }}
                      className="text-[11px] font-bold text-[#FF6B00] hover:underline cursor-pointer"
                    >
                      Use for Nearby Search
                    </button>
                    {!a.is_default && (
                      <button
                        type="button"
                        onClick={async () => {
                          const { error: e1 } = await supabase
                            .from('addresses')
                            .update({ is_default: false })
                            .eq('user_id', user!.id);
                          const { error: e2 } = await supabase
                            .from('addresses')
                            .update({ is_default: true })
                            .eq('id', a.id);
                          if (e1 || e2) {
                            setFeedback((e1 || e2)?.message ?? 'Could not set default address.');
                          } else {
                            setFeedback(`"${a.label}" set as default delivery address!`);
                            await loadCustomerData();
                          }
                        }}
                        className="text-[11px] font-semibold text-[#6B7280] hover:text-[#1C1917] cursor-pointer"
                      >
                        Set Default
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* FAVORITES TAB */}
      {activeTab === 'favorites' && (
        <div className="rounded-3xl bg-white border border-[#E7E5E4] p-6 hg-warm-shadow">
          <h2 className="text-base font-extrabold text-[#1C1917] mb-4">
            Saved Favorites ({favorites.length})
          </h2>
          {favorites.length === 0 ? (
            <p className="text-sm text-[#6B7280] text-center py-8">
              Click the heart icon on products or stores to save them here.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {favorites.map((fav) => (
                <div
                  key={fav.id}
                  className="rounded-2xl border border-[#E7E5E4] p-3 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <img
                      src={
                        fav.product?.product_images?.[0]?.image_url ||
                        fav.business?.logo_url ||
                        'https://placehold.co/80x80?text=Fav'
                      }
                      alt=""
                      className="h-12 w-12 rounded-xl object-cover shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold text-[#1C1917] truncate">
                        {fav.product?.name ?? fav.business?.name}
                      </p>
                      <p className="text-[11px] text-[#6B7280]">
                        {fav.product
                          ? formatCurrency(fav.product.base_price)
                          : fav.business?.city_municipality}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await supabase.from('favorites').delete().eq('id', fav.id);
                      await loadCustomerData();
                    }}
                    className="text-red-500 hover:text-red-700 cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* REVIEWS TAB */}
      {activeTab === 'reviews' && (
        <div className="rounded-3xl bg-white border border-[#E7E5E4] p-6 space-y-3">
          <h2 className="text-base font-extrabold text-[#1C1917]">
            My Submitted Reviews ({reviews.length})
          </h2>
          {reviews.length === 0 ? (
            <p className="text-sm text-[#6B7280]">
              Complete an order in &ldquo;My Orders&rdquo; to submit a rating and review!
            </p>
          ) : (
            reviews.map((rev) => (
              <div
                key={rev.id}
                className="rounded-2xl bg-[#FCFBF9] border border-[#E7E5E4] p-4"
              >
                <div className="flex justify-between items-center">
                  <span className="text-sm font-extrabold text-[#1C1917]">
                    {rev.business?.name}{' '}
                    {rev.product?.name && `• ${rev.product.name}`}
                  </span>
                  <span className="text-xs font-bold text-amber-600 flex items-center gap-1">
                    <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                    {rev.business_rating}/5
                  </span>
                </div>
                <p className="text-xs text-[#1C1917] mt-1">{rev.comment}</p>
              </div>
            ))
          )}
        </div>
      )}

      {/* PROFILE & SETTINGS TAB */}
      {activeTab === 'settings' && (
        <ProfileSettingsPanel
          showRangeSetting
          onStatusMessage={(msg) => setFeedback(msg)}
        />
      )}

      {/* Modals & Drawers */}
      <OrderReceiptModal order={receiptOrder} onClose={() => setReceiptOrder(null)} />
      <OrderMessagesDrawer
        orderId={chatOrder?.id ?? null}
        orderNumber={chatOrder?.order_number}
        onClose={() => setChatOrder(null)}
      />

      <ConfirmDialog
        open={Boolean(cancelTarget)}
        title="Cancel This Order?"
        description={`Are you sure you want to cancel ${cancelTarget?.order_number}? Stock will be restored automatically.`}
        confirmLabel="Cancel Order"
        requireReason
        reasonPlaceholder="Optional reason..."
        onCancel={() => setCancelTarget(null)}
        onConfirm={async (reason) => {
          if (!cancelTarget) return;
          await supabase.rpc('update_order_status_secure', {
            p_order_id: cancelTarget.id,
            p_new_status: 'cancelled',
            p_reason: reason ?? 'Cancelled by customer',
          });
          setCancelTarget(null);
          await loadCustomerData();
        }}
      />

      {reviewOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <form
            onSubmit={handleSubmitReview}
            className="w-full max-w-md rounded-t-3xl sm:rounded-3xl bg-white border border-[#E7E5E4] p-6 space-y-4 hg-warm-shadow pb-safe"
          >
            <h3 className="text-lg font-extrabold text-[#1C1917]">
              Rate {reviewOrder.business?.name}
            </h3>
            {(reviewOrder.order_items?.length ?? 0) > 0 && (
              <div>
                <label className="block text-xs font-semibold text-[#1C1917] mb-1">
                  Product Reviewed
                </label>
                <select
                  value={reviewProductId}
                  onChange={(e) => setReviewProductId(e.target.value)}
                  className="w-full rounded-xl border border-[#E7E5E4] px-3 py-2 text-xs"
                >
                  <option value="">General Store Review</option>
                  {reviewOrder.order_items?.map(
                    (i) =>
                      i.product_id && (
                        <option key={i.id} value={i.product_id}>
                          {i.product_name_snapshot}
                        </option>
                      )
                  )}
                </select>
              </div>
            )}
            <div>
              <label className="block text-xs font-semibold text-[#1C1917] mb-1">
                Rating (1–5 Stars)
              </label>
              <div className="flex gap-2">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setReviewRating(star)}
                    className="p-1 cursor-pointer"
                  >
                    <Star
                      className={`h-6 w-6 ${
                        star <= reviewRating
                          ? 'fill-amber-400 text-amber-400'
                          : 'text-[#E7E5E4]'
                      }`}
                    />
                  </button>
                ))}
              </div>
            </div>
            <textarea
              required
              rows={3}
              value={reviewComment}
              onChange={(e) => setReviewComment(e.target.value)}
              placeholder="Share your feedback on the food, drinks, and service..."
              className="w-full rounded-xl border border-[#E7E5E4] px-3 py-2 text-sm"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReviewOrder(null)}
                className="rounded-xl border border-[#E7E5E4] px-4 py-2 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="hg-led-btn hg-shine rounded-xl bg-[#FF6B00] px-4 py-2 text-xs font-bold text-white cursor-pointer"
              >
                Submit Review
              </button>
            </div>
          </form>
        </div>
      )}

      <OrderCelebrationOverlay
        open={Boolean(completedCelebration)}
        mode="completed"
        orderNumber={completedCelebration?.orderNumber}
        storeName={completedCelebration?.storeName}
        orderTypeLabel="Completed"
        primaryActionLabel="Awesome, Got It!"
        onPrimaryAction={() => setCompletedCelebration(null)}
        onClose={() => setCompletedCelebration(null)}
      />
    </DashboardLayout>
  );
}
