import {
  Banknote,
  CalendarClock,
  CheckCircle2,
  Clock,
  ImagePlus,
  LocateFixed,
  Lock,
  MapPin,
  ShoppingBag,
  Sparkles,
  Store,
  Tag,
  Truck,
  Users,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { MapPinPicker } from '../../components/common/MapPinPicker';
import { OrderCelebrationOverlay } from '../../components/common/OrderCelebrationOverlay';
import { Navbar } from '../../components/layout/Navbar';
import { useAuth } from '../../context/AuthContext';
import { useCart } from '../../context/CartContext';
import { useLocationPreference } from '../../context/LocationContext';
import { useMediaViewer } from '../../context/MediaViewerContext';
import { useSessionDraft } from '../../hooks/useSessionDraft';
import {
  calculateDistanceKm,
  evaluateStoreOpenStatus,
  formatCurrency,
  formatDistanceLabel,
  getCurrentGpsWithAddress,
  type LatLng,
} from '../../lib/geo';
import { uploadImageToStorage } from '../../lib/storage';
import { supabase } from '../../lib/supabase';
import { validateMobileField } from '../../lib/validation';
import type { Address, Business, OrderType, Promotion, ScheduleMode } from '../../types/database';

export function CheckoutPage() {
  const { user, profile } = useAuth();
  const { items, activeBusiness, subtotal, clearCart } = useCart();
  const { location } = useLocationPreference();
  const { openSingleImage } = useMediaViewer();
  const routerLocation = useLocation();
  const navigate = useNavigate();

  const routeState = (routerLocation.state as {
    reservationBusiness?: Business;
    defaultOrderType?: OrderType;
  } | null) ?? null;

  const targetBusiness = activeBusiness ?? routeState?.reservationBusiness ?? null;

  const [orderType, setOrderType] = useState<OrderType>(
    routeState?.defaultOrderType ?? 'delivery'
  );
  const [scheduleMode, setScheduleMode] = useState<ScheduleMode>('right_away');
  const [scheduledDate, setScheduledDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [scheduledTime, setScheduledTime] = useState('12:00');

  const [savedAddresses, setSavedAddresses] = useState<Address[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState<string>('');
  const [deliveryAddressText, setDeliveryAddressText, clearDeliveryDraft] = useSessionDraft(
    'checkout_delivery_addr',
    ''
  );
  const [deliveryCoords, setDeliveryCoords] = useState<LatLng>(location.coords);
  const [saveNewAddress, setSaveNewAddress] = useState(false);

  const [contactNumber, setContactNumber, clearContactDraft] = useSessionDraft(
    'checkout_contact',
    profile?.mobile_number ?? ''
  );
  const [guestCount, setGuestCount] = useSessionDraft('checkout_guests', '2');
  const [instructions, setInstructions, clearInstrDraft] = useSessionDraft(
    'checkout_instructions',
    ''
  );

  // Optional customer uploaded reference/landmark picture
  const [refPhotoFile, setRefPhotoFile] = useState<File | null>(null);
  const [refPhotoPreview, setRefPhotoPreview] = useState<string | null>(null);

  // Promo code
  const [promoInput, setPromoInput, clearPromoDraft] = useSessionDraft('checkout_promo', '');
  const [appliedPromo, setAppliedPromo] = useState<Promotion | null>(null);
  const [promoMessage, setPromoMessage] = useState<string | null>(null);

  const [showMap, setShowMap] = useState(true);
  const [, setLocatingGps] = useState(false);
  const busyRef = useRef(false);
  const [celebrationOrder, setCelebrationOrder] = useState<{
    orderNumber?: string;
    storeName: string;
    orderTypeLabel: string;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<
    Partial<Record<'contactNumber' | 'deliveryAddress', string>>
  >({});

  useEffect(() => {
    if (profile?.mobile_number && !contactNumber) {
      setContactNumber(profile.mobile_number);
    }
  }, [profile, contactNumber]);

  useEffect(() => {
    if (!user) return;
    supabase
      .from('addresses')
      .select('*')
      .eq('user_id', user.id)
      .order('is_default', { ascending: false })
      .then(({ data }) => {
        if (data && data.length > 0) {
          const list = data as Address[];
          setSavedAddresses(list);
          const def = list.find((a) => a.is_default) ?? list[0];
          setSelectedAddressId(def.id);
          setDeliveryAddressText(def.complete_address);
          setDeliveryCoords({ lat: def.latitude, lng: def.longitude });
        }
      });
  }, [user]);

  useEffect(() => {
    if (!targetBusiness) return;
    const evalOpen = evaluateStoreOpenStatus(targetBusiness);
    if (!evalOpen.isOpen && targetBusiness.allows_advance_order) {
      setScheduleMode('scheduled');
    }
    if (!targetBusiness.supports_delivery && orderType === 'delivery') {
      setOrderType(targetBusiness.supports_pickup ? 'pickup' : 'reservation');
    }
  }, [targetBusiness, orderType]);

  if (celebrationOrder) {
    return (
      <div className="min-h-screen bg-[#FCFBF9]">
        <Navbar />
        <OrderCelebrationOverlay
          open
          mode="checkout"
          orderNumber={celebrationOrder.orderNumber}
          storeName={celebrationOrder.storeName}
          orderTypeLabel={celebrationOrder.orderTypeLabel}
          primaryActionLabel="Track Live Order"
          onPrimaryAction={() =>
            navigate('/customer', {
              state: { justOrderedNumber: celebrationOrder.orderNumber },
            })
          }
          secondaryActionLabel="Keep Craving"
          onSecondaryAction={() => navigate('/')}
          onClose={() =>
            navigate('/customer', {
              state: { justOrderedNumber: celebrationOrder.orderNumber },
            })
          }
        />
      </div>
    );
  }

  if (!targetBusiness) {
    return (
      <div className="min-h-screen bg-[#FCFBF9]">
        <Navbar />
        <div className="mx-auto max-w-xl px-4 py-16 text-center space-y-4">
          <ShoppingBag className="h-12 w-12 text-[#FF6B00] mx-auto" />
          <h1 className="text-2xl font-display font-extrabold text-[#1C1917]">Your Cart is Empty</h1>
          <p className="text-sm text-[#6B7280]">
            Browse nearby food and beverage shops to add items or book a dine-in reservation.
          </p>
          <Link
            to="/"
            className="min-h-[44px] inline-flex items-center justify-center rounded-xl bg-[#FF6B00] hover:bg-[#E55D00] px-6 py-3 text-sm font-bold text-white"
          >
            Explore Nearby Menu
          </Link>
        </div>
      </div>
    );
  }

  const storeEval = evaluateStoreOpenStatus(targetBusiness);
  const deliveryDistanceKm =
    orderType === 'delivery'
      ? calculateDistanceKm(
          { lat: targetBusiness.latitude, lng: targetBusiness.longitude },
          deliveryCoords
        )
      : null;

  const deliveryFee =
    orderType === 'delivery' ? Number(targetBusiness.delivery_fee || 0) : 0;

  let discountAmount = 0;
  if (appliedPromo && subtotal >= Number(appliedPromo.min_order_amount)) {
    discountAmount =
      appliedPromo.discount_type === 'percentage'
        ? Math.round(subtotal * (Number(appliedPromo.discount_value) / 100) * 100) / 100
        : Math.min(subtotal, Number(appliedPromo.discount_value));
  }
  const totalAmount = Math.max(0, subtotal + deliveryFee - discountAmount);

  const handleApplyPromo = async () => {
    setPromoMessage(null);
    if (!promoInput.trim()) return;
    const { data, error: err } = await supabase
      .from('promotions')
      .select('*')
      .eq('code', promoInput.trim().toUpperCase())
      .eq('is_active', true)
      .maybeSingle();

    if (err || !data) {
      setAppliedPromo(null);
      setPromoMessage('Promo code not found or expired.');
      return;
    }
    const promo = data as Promotion;
    const now = Date.now();
    if (
      new Date(promo.starts_at).getTime() > now ||
      (promo.expires_at && new Date(promo.expires_at).getTime() < now)
    ) {
      setAppliedPromo(null);
      setPromoMessage('This promo code is not active right now or has expired.');
      return;
    }
    if (promo.business_id && promo.business_id !== targetBusiness.id) {
      setAppliedPromo(null);
      setPromoMessage('This promo code belongs to a different store.');
      return;
    }
    if (subtotal < Number(promo.min_order_amount)) {
      setAppliedPromo(null);
      setPromoMessage(
        `Minimum order of ${formatCurrency(promo.min_order_amount)} required.`
      );
      return;
    }
    setAppliedPromo(promo);
    setPromoMessage(`Promo "${promo.code}" applied!`);
  };

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFieldErrors({});

    if (!user) {
      navigate('/login');
      return;
    }
    if (orderType !== 'reservation' && items.length === 0) {
      setError('Add at least one item to your cart for delivery or pickup.');
      return;
    }

    const nextErrs: Partial<Record<'contactNumber' | 'deliveryAddress', string>> = {};
    const phoneErr = validateMobileField(contactNumber);
    if (phoneErr) nextErrs.contactNumber = phoneErr;
    if (orderType === 'delivery' && !deliveryAddressText.trim()) {
      nextErrs.deliveryAddress =
        'Complete Delivery Address is required — turn on GPS, select a saved address, or tap the map.';
    }

    if (Object.keys(nextErrs).length > 0) {
      setFieldErrors(nextErrs);
      setError(Object.values(nextErrs)[0] ?? 'Please check the highlighted fields.');
      return;
    }

    if (!storeEval.isOpen && !(scheduleMode === 'scheduled' && targetBusiness.allows_advance_order)) {
      setError(
        `This store is currently closed (${storeEval.reason}). Switch to "Schedule Later" if advance orders are supported.`
      );
      return;
    }

    if (busyRef.current) return;
    busyRef.current = true;
    try {
      let resolvedAddressId: string | null = selectedAddressId || null;

      if (orderType === 'delivery' && saveNewAddress && !selectedAddressId) {
        const { data: newAddr } = await supabase
          .from('addresses')
          .insert({
            user_id: user.id,
            label: 'Checkout Pin',
            complete_address: deliveryAddressText.trim(),
            barangay: targetBusiness.barangay || 'Local',
            city_municipality: targetBusiness.city_municipality,
            province: targetBusiness.province,
            latitude: deliveryCoords.lat,
            longitude: deliveryCoords.lng,
          })
          .select('id')
          .single();
        if (newAddr) resolvedAddressId = newAddr.id;
      }

      let customerRefImageUrl: string | null = null;
      if (refPhotoFile) {
        const up = await uploadImageToStorage(
          'customer-order-photos',
          user.id,
          refPhotoFile,
          'orders'
        );
        customerRefImageUrl = up.publicUrl;
      }

      const scheduledTimestamp =
        scheduleMode === 'scheduled'
          ? new Date(`${scheduledDate}T${scheduledTime}:00`).toISOString()
          : null;

      const itemsPayload = items.map((item) => ({
        product_id: item.product.id,
        quantity: item.quantity,
        variation_ids: item.selectedOptions.map((o) => o.id),
      }));

      const { data: result, error: rpcErr } = await supabase.rpc('place_order_secure', {
        p_business_id: targetBusiness.id,
        p_order_type: orderType,
        p_schedule_mode: scheduleMode,
        p_scheduled_for: scheduledTimestamp,
        p_address_id: resolvedAddressId,
        p_delivery_address_snapshot:
          orderType === 'delivery'
            ? deliveryAddressText.trim()
            : `${targetBusiness.address_line}, ${targetBusiness.city_municipality}`,
        p_delivery_lat: orderType === 'delivery' ? deliveryCoords.lat : targetBusiness.latitude,
        p_delivery_lng: orderType === 'delivery' ? deliveryCoords.lng : targetBusiness.longitude,
        p_contact_number: contactNumber.trim(),
        p_order_instructions: instructions.trim() || null,
        p_customer_reference_image_url: customerRefImageUrl,
        p_promo_code: appliedPromo?.code ?? null,
        p_guest_count: orderType === 'reservation' ? Number(guestCount || 2) : null,
        p_reservation_date: orderType === 'reservation' ? scheduledDate : null,
        p_reservation_time: orderType === 'reservation' ? `${scheduledTime}:00` : null,
        p_items: itemsPayload,
      });

      if (rpcErr) throw new Error(rpcErr.message);

      if (items.length > 0) clearCart();
      clearDeliveryDraft();
      clearContactDraft();
      clearInstrDraft();
      clearPromoDraft();
      setCelebrationOrder({
        orderNumber: (result as { order_number?: string } | null)?.order_number,
        storeName: targetBusiness.name,
        orderTypeLabel:
          orderType === 'reservation'
            ? `Dine-In (${guestCount || 2} guests)`
            : orderType === 'pickup'
              ? 'Cash on Pickup'
              : 'Cash on Delivery',
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Checkout failed. Please try again.');
    } finally {
      busyRef.current = false;
    }
  };

  return (
    <div className="min-h-screen bg-[#FCFBF9]">
      <Navbar />

      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-8">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
          <div>
            <span className="inline-flex items-center gap-1 rounded-full bg-[#FFF4ED] border border-[#FF6B00]/25 px-3 py-0.5 text-[10px] font-extrabold text-[#FF6B00] uppercase">
              <Sparkles className="h-3 w-3" /> Cash Checkout &amp; Booking
            </span>
            <h1 className="text-2xl font-display font-extrabold text-[#1C1917] mt-1">
              Complete Your Order
            </h1>
          </div>
          <div className="flex items-center gap-2 text-[11px] font-bold text-[#6B7280]">
            <span className="rounded-full bg-[#1C1917] text-white px-2.5 py-1">1. Mode</span>
            <span className="rounded-full bg-[#FFF4ED] text-[#FF6B00] px-2.5 py-1">2. Pin Map</span>
            <span className="rounded-full bg-emerald-100 text-emerald-700 px-2.5 py-1">3. Cash Confirm</span>
          </div>
        </div>

        {!user && (
          <div className="mb-6 rounded-2xl bg-[#FFF4ED] border border-[#FF6B00]/25 p-4 flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs font-semibold text-[#1C1917]">
              Sign in as a Customer to confirm your order and track delivery or pickup updates.
            </p>
            <Link
              to="/login"
              className="min-h-[44px] inline-flex items-center rounded-xl bg-[#FF6B00] hover:bg-[#E55D00] px-4 py-2 text-xs font-bold text-white"
            >
              Login to Continue
            </Link>
          </div>
        )}

        {error && (
          <div className="mb-6 rounded-2xl bg-red-50 border border-red-200 p-4 text-xs font-bold text-red-700">
            {error}
          </div>
        )}

        <form noValidate onSubmit={handlePlaceOrder} className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left 7 Cols */}
          <div className="lg:col-span-7 space-y-5">
            {/* Order Type Selection matching UI image */}
            <div className="rounded-3xl bg-white border border-[#E7E5E4] p-5 sm:p-6 space-y-4 hg-warm-shadow">
              <h2 className="text-base font-display font-extrabold text-[#1C1917]">
                Delivery &amp; Service Method
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {targetBusiness.supports_delivery && (
                  <button
                    type="button"
                    onClick={() => setOrderType('delivery')}
                    className={`min-h-[44px] rounded-2xl border p-3.5 text-left transition cursor-pointer ${
                      orderType === 'delivery'
                        ? 'border-[#FF6B00] bg-[#FFF4ED] ring-2 ring-[#FF6B00]/15'
                        : 'border-[#E7E5E4] hover:border-[#FF6B00]/40'
                    }`}
                  >
                    <Truck className="h-5 w-5 text-[#FF6B00]" />
                    <p className="mt-2 text-sm font-extrabold text-[#1C1917]">Delivery</p>
                    <p className="text-[11px] text-[#6B7280]">Cash on Delivery (COD)</p>
                  </button>
                )}

                {targetBusiness.supports_pickup && (
                  <button
                    type="button"
                    onClick={() => setOrderType('pickup')}
                    className={`min-h-[44px] rounded-2xl border p-3.5 text-left transition cursor-pointer ${
                      orderType === 'pickup'
                        ? 'border-[#FF6B00] bg-[#FFF4ED] ring-2 ring-[#FF6B00]/15'
                        : 'border-[#E7E5E4] hover:border-[#FF6B00]/40'
                    }`}
                  >
                    <Store className="h-5 w-5 text-[#FF6B00]" />
                    <p className="mt-2 text-sm font-extrabold text-[#1C1917]">Pickup</p>
                    <p className="text-[11px] text-[#6B7280]">Cash on Pickup</p>
                  </button>
                )}

                {targetBusiness.supports_reservation && (
                  <button
                    type="button"
                    onClick={() => setOrderType('reservation')}
                    className={`min-h-[44px] rounded-2xl border p-3.5 text-left transition cursor-pointer ${
                      orderType === 'reservation'
                        ? 'border-[#FF6B00] bg-[#FFF4ED] ring-2 ring-[#FF6B00]/15'
                        : 'border-[#E7E5E4] hover:border-[#FF6B00]/40'
                    }`}
                  >
                    <CalendarClock className="h-5 w-5 text-[#FF6B00]" />
                    <p className="mt-2 text-sm font-extrabold text-[#1C1917]">Reservation</p>
                    <p className="text-[11px] text-[#6B7280]">Dine-in &amp; Pre-order</p>
                  </button>
                )}
              </div>

              {/* Right Away vs Schedule Later Toggle */}
              <div className="pt-2 border-t border-[#E7E5E4] space-y-3">
                <span className="block text-xs font-bold text-[#1C1917]">
                  When would you like this {orderType}?
                </span>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    disabled={!storeEval.isOpen}
                    onClick={() => setScheduleMode('right_away')}
                    className={`min-h-[44px] flex items-center justify-center gap-2 rounded-xl border py-2.5 text-xs font-bold transition cursor-pointer disabled:opacity-50 ${
                      scheduleMode === 'right_away'
                        ? 'bg-[#1C1917] text-white border-[#1C1917]'
                        : 'bg-[#FCFBF9] text-[#1C1917] border-[#E7E5E4]'
                    }`}
                  >
                    <Clock className="h-4 w-4 text-[#FF6B00]" />
                    Right Away (ASAP)
                  </button>
                  <button
                    type="button"
                    onClick={() => setScheduleMode('scheduled')}
                    className={`min-h-[44px] flex items-center justify-center gap-2 rounded-xl border py-2.5 text-xs font-bold transition cursor-pointer ${
                      scheduleMode === 'scheduled'
                        ? 'bg-[#1C1917] text-white border-[#1C1917]'
                        : 'bg-[#FCFBF9] text-[#1C1917] border-[#E7E5E4]'
                    }`}
                  >
                    <CalendarClock className="h-4 w-4 text-[#FF6B00]" />
                    Schedule Date &amp; Time
                  </button>
                </div>

                {(scheduleMode === 'scheduled' || orderType === 'reservation') && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-[#FCFBF9] p-3 rounded-2xl border border-[#E7E5E4]">
                    <div>
                      <label className="block text-[11px] font-semibold text-[#6B7280] mb-1">
                        Date
                      </label>
                      <input
                        type="date"
                        required
                        min={new Date().toISOString().slice(0, 10)}
                        value={scheduledDate}
                        onChange={(e) => setScheduledDate(e.target.value)}
                        className="w-full rounded-xl border border-[#E7E5E4] bg-white px-3 py-2 min-h-[40px] text-xs font-semibold"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[#6B7280] mb-1">
                        Time
                      </label>
                      <input
                        type="time"
                        required
                        value={scheduledTime}
                        onChange={(e) => setScheduledTime(e.target.value)}
                        className="w-full rounded-xl border border-[#E7E5E4] bg-white px-3 py-2 min-h-[40px] text-xs font-semibold"
                      />
                    </div>
                    {orderType === 'reservation' && (
                      <div>
                        <label className="block text-[11px] font-semibold text-[#6B7280] mb-1">
                          Guests (Max {targetBusiness.max_reservation_guests})
                        </label>
                        <div className="relative">
                          <Users className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#6B7280]" />
                          <input
                            type="number"
                            min={1}
                            max={targetBusiness.max_reservation_guests}
                            value={guestCount}
                            onChange={(e) => setGuestCount(e.target.value)}
                            className="w-full rounded-xl border border-[#E7E5E4] bg-white pl-8 pr-2 py-2 min-h-[40px] text-xs font-semibold"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Delivery Location / Map Pinning */}
            {orderType === 'delivery' ? (
              <div className="rounded-3xl bg-white border border-[#E7E5E4] p-5 sm:p-6 space-y-4 hg-warm-shadow">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-base font-display font-extrabold text-[#1C1917] flex items-center gap-2">
                      <MapPin className="h-4 w-4 text-[#FF6B00]" />
                      Delivery Address &amp; Map Pin
                    </h2>
                    {deliveryDistanceKm != null && (
                      <p className="text-xs text-[#FF6B00] font-bold mt-0.5">
                        Shop to Your Pin: {formatDistanceLabel(deliveryDistanceKm)}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        setError(null);
                        setLocatingGps(true);
                        try {
                          const res = await getCurrentGpsWithAddress();
                          setSelectedAddressId('');
                          setDeliveryCoords(res.coords);
                          if (res.address?.completeAddress) {
                            setDeliveryAddressText(res.address.completeAddress);
                          }
                        } catch (err) {
                          setError(
                            err instanceof Error ? err.message : 'Unable to retrieve GPS pin.'
                          );
                        } finally {
                          setLocatingGps(false);
                        }
                      }}
                      className="min-h-[40px] inline-flex items-center gap-1 rounded-xl bg-[#FFF4ED] border border-[#FF6B00]/25 px-3 py-1.5 text-xs font-bold text-[#FF6B00] hover:bg-[#FF6B00]/15 cursor-pointer"
                    >
                      <LocateFixed className="h-3.5 w-3.5" />
                      Turn On GPS
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowMap((v) => !v)}
                      className="text-xs font-bold text-[#FF6B00] hover:underline cursor-pointer"
                    >
                      {showMap ? 'Hide Map' : 'Change Location'}
                    </button>
                  </div>
                </div>

                {savedAddresses.length > 0 && (
                  <div>
                    <label className="block text-xs font-semibold text-[#6B7280] mb-1">
                      Saved Delivery Addresses
                    </label>
                    <select
                      value={selectedAddressId}
                      onChange={(e) => {
                        const id = e.target.value;
                        setSelectedAddressId(id);
                        const found = savedAddresses.find((a) => a.id === id);
                        if (found) {
                          setDeliveryAddressText(found.complete_address);
                          setDeliveryCoords({
                            lat: found.latitude,
                            lng: found.longitude,
                          });
                        }
                      }}
                      className="w-full rounded-xl border border-[#E7E5E4] bg-white px-3 py-2 min-h-[40px] text-xs font-semibold"
                    >
                      <option value="">Custom Map Pin Location</option>
                      {savedAddresses.map((addr) => (
                        <option key={addr.id} value={addr.id}>
                          {addr.label} — {addr.complete_address}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-[#6B7280] mb-1">
                    Complete Delivery Address *
                  </label>
                  <input
                    type="text"
                    value={deliveryAddressText}
                    onChange={(e) => {
                      setSelectedAddressId('');
                      setDeliveryAddressText(e.target.value);
                      setFieldErrors((prev) => ({ ...prev, deliveryAddress: undefined }));
                    }}
                    placeholder="House #, Street, Barangay, City, Landmark"
                    className={`w-full rounded-xl border px-3.5 py-2.5 text-sm focus:outline-none ${
                      fieldErrors.deliveryAddress
                        ? 'border-red-500 ring-2 ring-red-500/20'
                        : 'border-[#E7E5E4] focus:border-[#FF6B00]'
                    }`}
                  />
                  {fieldErrors.deliveryAddress && (
                    <p className="mt-1 text-[11px] font-bold text-red-600">
                      {fieldErrors.deliveryAddress}
                    </p>
                  )}
                </div>

                {!selectedAddressId && user && (
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#6B7280] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={saveNewAddress}
                      onChange={(e) => setSaveNewAddress(e.target.checked)}
                      className="accent-[#FF6B00]"
                    />
                    Save this pinned location to my Address Book
                  </label>
                )}

                {showMap && (
                  <MapPinPicker
                    value={deliveryCoords}
                    pinLabel="Delivery Pin"
                    secondaryPin={{
                      lat: targetBusiness.latitude,
                      lng: targetBusiness.longitude,
                      label: targetBusiness.name,
                    }}
                    heightClass="h-60"
                    onChange={(c, resolved) => {
                      setSelectedAddressId('');
                      setDeliveryCoords(c);
                      if (resolved) setDeliveryAddressText(resolved);
                    }}
                  />
                )}
              </div>
            ) : (
              <div className="rounded-3xl bg-white border border-[#E7E5E4] p-5 sm:p-6 space-y-3 hg-warm-shadow">
                <h2 className="text-base font-display font-extrabold text-[#1C1917] flex items-center gap-2">
                  <Store className="h-4 w-4 text-[#FF6B00]" />
                  {orderType === 'pickup' ? 'Store Pickup Location' : 'Establishment Location'}
                </h2>
                <p className="text-xs text-[#6B7280]">
                  {targetBusiness.name} — {targetBusiness.address_line},{' '}
                  {targetBusiness.city_municipality}
                </p>
                <MapPinPicker
                  value={{ lat: targetBusiness.latitude, lng: targetBusiness.longitude }}
                  pinLabel={targetBusiness.name}
                  readOnly
                  heightClass="h-48"
                />
              </div>
            )}

            {/* Contact, Notes & Customer Reference Picture Upload */}
            <div className="rounded-3xl bg-white border border-[#E7E5E4] p-5 sm:p-6 space-y-4 hg-warm-shadow">
              <h2 className="text-base font-display font-extrabold text-[#1C1917]">
                Contact &amp; Delivery Instructions
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#1C1917] mb-1">
                    Mobile Contact Number *
                  </label>
                  <input
                    type="tel"
                    value={contactNumber}
                    onChange={(e) => {
                      setContactNumber(e.target.value);
                      setFieldErrors((prev) => ({ ...prev, contactNumber: undefined }));
                    }}
                    placeholder="09171234567"
                    className={`w-full rounded-xl border px-3.5 py-2.5 text-sm focus:outline-none ${
                      fieldErrors.contactNumber
                        ? 'border-red-500 ring-2 ring-red-500/20'
                        : 'border-[#E7E5E4] focus:border-[#FF6B00]'
                    }`}
                  />
                  {fieldErrors.contactNumber && (
                    <p className="mt-1 text-[11px] font-bold text-red-600">
                      {fieldErrors.contactNumber}
                    </p>
                  )}
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#1C1917] mb-1">
                    Promo Code (Optional)
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={promoInput}
                      onChange={(e) => setPromoInput(e.target.value)}
                      placeholder="Enter code"
                      className="flex-1 rounded-xl border border-[#E7E5E4] px-3 py-2 min-h-[44px] text-sm uppercase"
                    />
                    <button
                      type="button"
                      onClick={handleApplyPromo}
                      className="min-h-[44px] rounded-xl bg-[#1C1917] px-3.5 py-2 text-xs font-bold text-white cursor-pointer"
                    >
                      Apply
                    </button>
                  </div>
                  {promoMessage && (
                    <p className="text-[11px] font-semibold text-[#FF6B00] mt-1">
                      {promoMessage}
                    </p>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#1C1917] mb-1">
                  Order / Delivery / Reservation Instructions
                </label>
                <textarea
                  rows={2}
                  value={instructions}
                  onChange={(e) => setInstructions(e.target.value)}
                  placeholder="e.g., Blue gate near corner store, less ice, or window table..."
                  className="w-full rounded-xl border border-[#E7E5E4] px-3.5 py-2 min-h-[44px] text-sm"
                />
              </div>

              {/* Optional Customer Reference Photo Upload */}
              <div className="rounded-2xl border border-dashed border-[#E7E5E4] p-3.5 bg-[#FCFBF9] flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  {refPhotoPreview ? (
                    <img
                      src={refPhotoPreview}
                      alt="Reference preview"
                      onClick={() => openSingleImage(refPhotoPreview, 'Reference Photo')}
                      className="h-14 w-14 rounded-xl object-cover border border-[#E7E5E4] cursor-pointer hover:scale-105 transition"
                      title="Click to view full photo"
                    />
                  ) : (
                    <div className="h-12 w-12 rounded-xl bg-[#FFF4ED] text-[#FF6B00] flex items-center justify-center">
                      <ImagePlus className="h-5 w-5" />
                    </div>
                  )}
                  <div>
                    <p className="text-xs font-bold text-[#1C1917]">
                      Attach Landmark or Reference Photo (Optional)
                    </p>
                    <p className="text-[11px] text-[#6B7280]">
                      Visible to both you and the seller for accurate drop-off or custom prep
                    </p>
                  </div>
                </div>
                <label className="min-h-[40px] inline-flex items-center rounded-xl bg-white border border-[#E7E5E4] px-3 py-1.5 text-xs font-bold text-[#1C1917] hover:border-[#FF6B00] cursor-pointer">
                  {refPhotoPreview ? 'Change Photo' : 'Upload Photo'}
                  <input
                    type="file"
                    accept="image/jpeg,image/jpg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) {
                        setRefPhotoFile(f);
                        setRefPhotoPreview(URL.createObjectURL(f));
                      }
                    }}
                  />
                </label>
              </div>
            </div>
          </div>

          {/* Right 5 Cols: Order Summary matching UI Card */}
          <div className="lg:col-span-5">
            <div className="rounded-3xl bg-white border border-[#E7E5E4] p-6 hg-warm-shadow sticky top-20 space-y-4">
              <div
                className="relative rounded-2xl overflow-hidden bg-[#1C1917] text-white p-3.5 flex items-center gap-3"
                style={{
                  backgroundImage: `linear-gradient(110deg, rgba(17,17,20,0.9), rgba(24,24,27,0.75)), url("${
                    targetBusiness.cover_url ||
                    'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=700&q=80'
                  }")`,
                  backgroundSize: 'cover',
                  backgroundPosition: 'center',
                }}
              >
                <img
                  src={targetBusiness.logo_url || 'https://placehold.co/96x96?text=Shop'}
                  alt={targetBusiness.name}
                  className="h-11 w-11 rounded-xl object-cover border border-white/80 shrink-0"
                />
                <div className="min-w-0">
                  <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#FF8C3A]">
                    Order Summary
                  </p>
                  <h2 className="text-sm font-extrabold truncate">{targetBusiness.name}</h2>
                </div>
              </div>

              {items.length > 0 ? (
                <div className="space-y-3 max-h-64 overflow-y-auto pr-1">
                  {items.map((item) => {
                    const imgs = item.product.product_images ?? [];
                    const imgUrl =
                      (imgs.find((i) => i.is_primary) || imgs[0])?.image_url ||
                      'https://placehold.co/80x80?text=Food';

                    return (
                      <div
                        key={item.cartItemId}
                        className="flex items-center gap-3 rounded-2xl bg-[#FCFBF9] p-2.5 border border-[#E7E5E4]"
                      >
                        <img
                          src={imgUrl}
                          alt={item.product.name}
                          onClick={() => openSingleImage(imgUrl, item.product.name)}
                          className="h-14 w-14 rounded-xl object-cover shrink-0 border border-[#E7E5E4] cursor-pointer hover:scale-105 transition"
                          title="Click to view photo"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-extrabold text-[#1C1917] truncate">
                            {item.product.name}
                          </p>
                          <p className="text-[11px] text-[#6B7280]">
                            Qty: {item.quantity}
                            {item.selectedOptions.length > 0 &&
                              ` • ${item.selectedOptions.map((o) => o.option_name).join(', ')}`}
                          </p>
                        </div>
                        <span className="text-xs font-extrabold text-[#1C1917]">
                          {formatCurrency(item.unitPriceWithOptions * item.quantity)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="rounded-2xl bg-[#FFF4ED] border border-[#FF6B00]/20 p-3 text-xs text-[#1C1917]">
                  Table Reservation Only (No advance food items added).
                </div>
              )}

              <div className="pt-3 border-t border-[#E7E5E4] space-y-2 text-xs">
                <div className="flex justify-between text-[#6B7280]">
                  <span>Subtotal</span>
                  <span className="font-bold text-[#1C1917]">{formatCurrency(subtotal)}</span>
                </div>
                {orderType === 'delivery' && (
                  <div className="flex justify-between text-[#6B7280]">
                    <span>Delivery Fee</span>
                    <span className="font-bold text-[#1C1917]">
                      {formatCurrency(deliveryFee)}
                    </span>
                  </div>
                )}
                {discountAmount > 0 && (
                  <div className="flex justify-between text-emerald-600 font-bold">
                    <span className="inline-flex items-center gap-1">
                      <Tag className="h-3.5 w-3.5" /> Promo ({appliedPromo?.code})
                    </span>
                    <span>-{formatCurrency(discountAmount)}</span>
                  </div>
                )}
                <div className="flex justify-between text-base font-extrabold text-[#1C1917] pt-2 border-t border-[#E7E5E4]">
                  <span>Total Amount</span>
                  <span className="text-[#FF6B00]">{formatCurrency(totalAmount)}</span>
                </div>
              </div>

              <div className="rounded-2xl bg-[#FCFBF9] border border-[#E7E5E4] p-3 flex items-center gap-2.5 text-xs">
                <Banknote className="h-5 w-5 text-emerald-600 shrink-0" />
                <div>
                  <p className="font-bold text-[#1C1917]">
                    {orderType === 'delivery'
                      ? 'COD Only (Cash on Delivery)'
                      : orderType === 'pickup'
                        ? 'Cash on Pickup'
                        : 'Cash at Establishment'}
                  </p>
                  <p className="text-[11px] text-[#6B7280]">
                    Pay cash directly upon {orderType === 'delivery' ? 'delivery' : orderType}.
                  </p>
                </div>
              </div>

              <button
                type="submit"
                className="hg-led-btn hg-shine min-h-[48px] w-full rounded-xl bg-[#FF6B00] hover:bg-[#E55D00] py-3.5 text-sm font-extrabold text-white transition cursor-pointer inline-flex items-center justify-center gap-2"
              >
                <CheckCircle2 className="h-4 w-4" />
                {orderType === 'reservation' ? 'Confirm Reservation' : 'Place Order'}
              </button>

              <p className="text-center text-[11px] text-[#6B7280] flex items-center justify-center gap-1">
                <Lock className="h-3 w-3" />
                Validated securely via Supabase PostgreSQL
              </p>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
