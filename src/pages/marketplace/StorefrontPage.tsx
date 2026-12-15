import {
  CalendarClock,
  Clock,
  Heart,
  MapPin,
  Phone,
  Plus,
  ShoppingBag,
  Star,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { MapPinPicker } from '../../components/common/MapPinPicker';
import { ProductStatusBadge, StoreStatusBadge } from '../../components/common/StatusBadge';
import { Tilt4DCard } from '../../components/common/Tilt4DCard';
import { UserAvatar } from '../../components/common/UserAvatar';
import { Navbar } from '../../components/layout/Navbar';
import { CartSidebar } from '../../components/marketplace/CartSidebar';
import { ProductDetailModal } from '../../components/marketplace/ProductDetailModal';
import { useAuth } from '../../context/AuthContext';
import { useCart } from '../../context/CartContext';
import { useLocationPreference } from '../../context/LocationContext';
import { useMediaViewer } from '../../context/MediaViewerContext';
import {
  calculateDistanceKm,
  evaluateStoreOpenStatus,
  formatCurrency,
  formatDistanceLabel,
  formatTime12h,
} from '../../lib/geo';
import { supabase } from '../../lib/supabase';
import type { Business, Product, Review } from '../../types/database';

export function StorefrontPage() {
  const { slug } = useParams<{ slug: string }>();
  const { user } = useAuth();
  const { addToCart } = useCart();
  const { location } = useLocationPreference();
  const { openImageViewer, openUserProfile } = useMediaViewer();
  const navigate = useNavigate();

  const [business, setBusiness] = useState<
    (Business & {
      owner?: {
        id: string;
        full_name: string;
        avatar_url: string | null;
        mobile_number: string | null;
        email?: string;
      } | null;
    }) | null
  >(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [isFavoriteBiz, setIsFavoriteBiz] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [loading, setLoading] = useState(true);
  const [addedToast, setAddedToast] = useState<string | null>(null);

  const showCartToast = (productName: string) => {
    setAddedToast(`Added "${productName}" to cart`);
    setTimeout(() => setAddedToast((prev) => (prev === `Added "${productName}" to cart` ? null : prev)), 2500);
  };

  const loadStore = useCallback(async () => {
    if (!slug) return;
    setLoading(true);
    try {
      const { data: biz } = await supabase
        .from('businesses')
        .select('*, business_categories(category:categories(*))')
        .eq('slug', slug)
        .maybeSingle();

      if (!biz) {
        setBusiness(null);
        setLoading(false);
        return;
      }

      const b = biz as Business & {
        owner?: {
          id: string;
          full_name: string;
          avatar_url: string | null;
          mobile_number: string | null;
          email?: string;
        } | null;
      };
      setBusiness(b);

      const [{ data: prods }, { data: revs }, { data: ownerProf }] = await Promise.all([
        supabase
          .from('products')
          .select(
            '*, business:businesses(*), product_images(*), product_variations(*), product_categories(category:categories(*))'
          )
          .eq('business_id', b.id)
          .in('availability_status', ['AVAILABLE', 'UNAVAILABLE', 'SOLD_OUT'])
          .order('created_at', { ascending: false }),
        supabase
          .from('reviews')
          .select('*, product:products(id, name)')
          .eq('business_id', b.id)
          .eq('is_hidden_by_admin', false)
          .order('created_at', { ascending: false })
          .limit(20),
        supabase
          .from('profiles')
          .select('id, full_name, avatar_url, mobile_number, email')
          .eq('id', b.owner_id)
          .maybeSingle(),
      ]);

      if (ownerProf) {
        setBusiness((prev) =>
          prev
            ? {
                ...prev,
                owner: ownerProf as NonNullable<typeof b.owner>,
              }
            : prev
        );
      }
      if (prods) setProducts(prods as Product[]);
      if (revs) setReviews(revs as Review[]);

      if (user) {
        const { data: fav } = await supabase
          .from('favorites')
          .select('id')
          .eq('user_id', user.id)
          .eq('business_id', b.id)
          .maybeSingle();
        setIsFavoriteBiz(Boolean(fav));
      }
    } finally {
      setLoading(false);
    }
  }, [slug, user]);

  useEffect(() => {
    void loadStore();
  }, [loadStore]);

  const toggleFavoriteBusiness = async () => {
    if (!user || !business) return;
    if (isFavoriteBiz) {
      await supabase
        .from('favorites')
        .delete()
        .eq('user_id', user.id)
        .eq('business_id', business.id);
      setIsFavoriteBiz(false);
    } else {
      await supabase
        .from('favorites')
        .insert({ user_id: user.id, business_id: business.id });
      setIsFavoriteBiz(true);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#FCFBF9]">
        <Navbar />
        <div className="flex justify-center py-20">
          <div className="h-10 w-10 rounded-full border-4 border-[#FF6B00] border-t-transparent animate-spin" />
        </div>
      </div>
    );
  }

  if (!business) {
    return (
      <div className="min-h-screen bg-[#FCFBF9]">
        <Navbar />
        <div className="mx-auto max-w-xl p-10 text-center">
          <h1 className="text-xl font-display font-extrabold text-[#1C1917]">Store Not Found</h1>
          <p className="mt-2 text-sm text-[#6B7280]">
            This business may be unavailable or pending administrator approval.
          </p>
        </div>
      </div>
    );
  }

  const storeEval = evaluateStoreOpenStatus(business);
  const distKm = calculateDistanceKm(location.coords, {
    lat: business.latitude,
    lng: business.longitude,
  });

  const getProductPhoto = (p: Product) => {
    const imgs = [...(p.product_images ?? [])].sort(
      (a, b) => Number(b.is_primary) - Number(a.is_primary) || a.display_order - b.display_order
    );
    return imgs[0]?.image_url || 'https://placehold.co/400x300?text=Food';
  };

  return (
    <div className="min-h-screen bg-[#FCFBF9]">
      <Navbar />

      {/* Cover Banner */}
      <div className="relative h-56 sm:h-72 bg-[#1C1917] overflow-hidden">
        <img
          src={
            business.cover_url ||
            'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=1400&q=80'
          }
          alt={business.name}
          onClick={() => {
            const cover =
              business.cover_url ||
              'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=1400&q=80';
            openImageViewer(
              [
                { url: cover, caption: `${business.name} Cover` },
                ...(business.logo_url
                  ? [{ url: business.logo_url, caption: `${business.name} Logo` }]
                  : []),
              ],
              0
            );
          }}
          className="h-full w-full object-cover opacity-80 cursor-pointer hover:opacity-95 transition"
          title="Click to view cover photo"
        />
        <div className="pointer-events-none absolute -top-12 right-12 h-44 w-44 rounded-full bg-[#FF6B00]/30 blur-3xl animate-hg-aurora" />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-transparent" />
      </div>

      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 -mt-16 relative z-10 pb-12">
        {/* Store Header Card */}
        <Tilt4DCard maxTilt={3} className="rounded-3xl">
          <div className="rounded-3xl bg-white/95 backdrop-blur-xl border border-[#E7E5E4] p-6 hg-warm-shadow">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-start gap-4">
              <img
                src={business.logo_url || 'https://placehold.co/120x120?text=Logo'}
                alt={business.name}
                onClick={() => {
                  if (business.logo_url) {
                    openImageViewer([{ url: business.logo_url, caption: `${business.name} Logo` }]);
                  }
                }}
                className="h-20 w-20 rounded-2xl object-cover border-2 border-white shadow-md bg-[#FCFBF9] shrink-0 cursor-pointer hover:scale-105 transition"
                title="Click to view store logo"
              />
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-2xl font-display font-extrabold text-[#1C1917]">
                    {business.name}
                  </h1>
                  <StoreStatusBadge
                    status={business.store_status}
                    isOpenNow={storeEval.isOpen}
                  />
                </div>
                <p className="mt-1 text-sm text-[#6B7280] max-w-2xl">
                  {business.description}
                </p>
                <div className="mt-2.5 flex flex-wrap items-center gap-4 text-xs text-[#6B7280] font-medium">
                  <span className="inline-flex items-center gap-1 text-[#FF6B00] font-bold">
                    <MapPin className="h-3.5 w-3.5" />
                    {formatDistanceLabel(distKm)}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3.5 w-3.5" />
                    {formatTime12h(business.opening_time)} -{' '}
                    {formatTime12h(business.closing_time)} (
                    {business.operating_days.join(', ')})
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Phone className="h-3.5 w-3.5" />
                    {business.contact_phone}
                  </span>
                  {business.total_reviews > 0 && (
                    <span className="inline-flex items-center gap-1 font-bold text-[#1C1917]">
                      <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                      {Number(business.average_rating).toFixed(1)} ({business.total_reviews}{' '}
                      reviews)
                    </span>
                  )}
                </div>

                {/* Clickable Seller Information Pill */}
                <button
                  type="button"
                  onClick={() =>
                    openUserProfile(business.owner_id, {
                      businessId: business.id,
                      storeSlug: business.slug,
                      fallbackName: business.owner?.full_name || `${business.name} Owner`,
                      fallbackAvatar: business.owner?.avatar_url ?? business.logo_url,
                      deliveryContact: business.owner?.mobile_number ?? business.contact_phone,
                    })
                  }
                  className="mt-3 inline-flex items-center gap-2 rounded-full bg-[#FFF4ED] border border-[#FF6B00]/25 px-3 py-1.5 text-xs font-bold text-[#1C1917] hover:border-[#FF6B00] transition cursor-pointer"
                >
                  <UserAvatar
                    avatarUrl={business.owner?.avatar_url ?? business.logo_url}
                    fullName={business.owner?.full_name || business.name}
                    size="sm"
                  />
                  <span>
                    Seller:{' '}
                    <strong className="text-[#FF6B00]">
                      {business.owner?.full_name || 'View Store Owner'}
                    </strong>
                  </span>
                  <span className="text-[11px] text-[#6B7280]">• View Seller Profile</span>
                </button>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {user && (
                <button
                  type="button"
                  onClick={toggleFavoriteBusiness}
                  className={`min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold cursor-pointer transition ${
                    isFavoriteBiz
                      ? 'border-red-200 bg-red-50 text-red-600'
                      : 'border-[#E7E5E4] bg-white text-[#1C1917] hover:bg-[#FCFBF9]'
                  }`}
                >
                  <Heart
                    className={`h-4 w-4 ${isFavoriteBiz ? 'fill-red-500 text-red-500' : ''}`}
                  />
                  {isFavoriteBiz ? 'Saved Store' : 'Save Store'}
                </button>
              )}

              {business.supports_reservation && (
                <button
                  type="button"
                  onClick={() =>
                    navigate('/checkout', {
                      state: {
                        reservationBusiness: business,
                        defaultOrderType: 'reservation',
                      },
                    })
                  }
                  className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-[#1C1917] hover:bg-[#1C1917]/90 px-4 py-2 text-xs font-bold text-white cursor-pointer"
                >
                  <CalendarClock className="h-4 w-4 text-[#FF6B00]" />
                  Book Dine-In Reservation
                </button>
              )}
            </div>
          </div>

          {!storeEval.isOpen && (
            <div className="mt-4 rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs font-semibold text-amber-800">
              Store is currently closed ({storeEval.reason}).{' '}
              {business.allows_advance_order
                ? 'You can still schedule an advance order during checkout!'
                : 'New orders are paused until the store reopens.'}
            </div>
          )}
          </div>
        </Tilt4DCard>

        {/* Store Menu & Sticky Cart */}
        <div id="menu-section" className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-8 space-y-6">
            <div>
              <h2 className="text-lg font-display font-extrabold text-[#1C1917] mb-3">
                Menu ({products.length})
              </h2>
              {products.length === 0 ? (
                <div className="rounded-2xl bg-white border border-[#E7E5E4] p-8 text-center text-sm text-[#6B7280]">
                  This store has no published items yet.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                  {products.map((p) => {
                    const canAdd =
                      p.availability_status === 'AVAILABLE' &&
                      p.stock_quantity > 0 &&
                      (storeEval.isOpen || business.allows_advance_order);
                    const hasVariations = (p.product_variations?.length ?? 0) > 0;

                    return (
                      <div
                        key={p.id}
                        className="rounded-2xl bg-white border border-[#E7E5E4] p-3 flex flex-col justify-between hg-card-hover group hg-warm-shadow"
                      >
                        <div>
                          <div
                            onClick={() => setSelectedProduct(p)}
                            className="relative h-36 rounded-xl overflow-hidden cursor-pointer bg-[#FCFBF9]"
                          >
                            <img
                              src={getProductPhoto(p)}
                              alt={p.name}
                              className="h-full w-full object-cover group-hover:scale-110 transition duration-500"
                            />
                            {p.total_sold > 0 && (
                              <span className="absolute top-2 left-2 rounded-full bg-[#FF6B00] px-2 py-0.5 text-[10px] font-extrabold text-white shadow">
                                Popular
                              </span>
                            )}
                          </div>
                          <h3
                            onClick={() => setSelectedProduct(p)}
                            className="mt-2.5 text-sm font-extrabold text-[#1C1917] cursor-pointer hover:text-[#FF6B00]"
                          >
                            {p.name}
                          </h3>
                          <p className="mt-1 text-xs text-[#6B7280] line-clamp-2">
                            {p.description}
                          </p>
                        </div>

                        <div className="mt-3 pt-2.5 border-t border-[#E7E5E4] flex items-center justify-between gap-2">
                          <div>
                            <span className="block text-sm font-extrabold text-[#1C1917]">
                              {formatCurrency(p.base_price)}
                            </span>
                            <ProductStatusBadge status={p.availability_status} />
                          </div>
                          <button
                            type="button"
                            disabled={!canAdd}
                            onClick={(e) => {
                              if (hasVariations) {
                                setSelectedProduct(p);
                              } else {
                                const rect = e.currentTarget.getBoundingClientRect();
                                addToCart(p, business, 1, [], {
                                  x: rect.left + rect.width / 2,
                                  y: rect.top + rect.height / 2,
                                  imageUrl: getProductPhoto(p),
                                  productName: p.name,
                                });
                                showCartToast(p.name);
                              }
                            }}
                            className="hg-led-btn hg-shine min-h-[40px] inline-flex items-center gap-1 rounded-xl bg-[#FF6B00] hover:bg-[#E55D00] px-3 py-1.5 text-xs font-bold text-white disabled:bg-[#E7E5E4] disabled:text-[#6B7280] disabled:shadow-none cursor-pointer"
                          >
                            Add <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Store Location Map */}
            <div className="rounded-3xl bg-white border border-[#E7E5E4] p-5 space-y-3 hg-warm-shadow">
              <h2 className="text-base font-display font-extrabold text-[#1C1917] flex items-center gap-2">
                <MapPin className="h-4 w-4 text-[#FF6B00]" />
                Shop Location on Map
              </h2>
              <p className="text-xs text-[#6B7280]">
                {business.address_line}
                {business.barangay ? `, ${business.barangay}` : ''},{' '}
                {business.city_municipality}, {business.province}
              </p>
              <MapPinPicker
                value={{ lat: business.latitude, lng: business.longitude }}
                pinLabel={business.name}
                secondaryPin={
                  location.isCustomPinned
                    ? {
                        lat: location.coords.lat,
                        lng: location.coords.lng,
                        label: 'Your Pin',
                      }
                    : null
                }
                readOnly
                heightClass="h-60"
              />
            </div>

            {/* Customer Reviews */}
            <div className="rounded-3xl bg-white border border-[#E7E5E4] p-5 space-y-3 hg-warm-shadow">
              <h2 className="text-base font-display font-extrabold text-[#1C1917]">
                Customer Reviews ({reviews.length})
              </h2>
              {reviews.length === 0 ? (
                <p className="text-xs text-[#6B7280]">
                  No reviews yet. Complete an order to leave the first review!
                </p>
              ) : (
                <div className="space-y-3">
                  {reviews.map((rev) => (
                    <div
                      key={rev.id}
                      className="rounded-2xl bg-[#FCFBF9] border border-[#E7E5E4] p-3.5"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-extrabold text-[#1C1917]">
                          {rev.reviewer_name}
                        </span>
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-600">
                          <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                          {rev.business_rating}/5
                        </span>
                      </div>
                      {rev.product?.name && (
                        <p className="text-[11px] font-semibold text-[#FF6B00]">
                          Item: {rev.product.name}
                        </p>
                      )}
                      <p className="mt-1 text-xs text-[#1C1917]">{rev.comment}</p>
                      <p className="mt-1 text-[10px] text-[#6B7280]">
                        {new Date(rev.created_at).toLocaleDateString()}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="lg:col-span-4">
            <CartSidebar />
          </div>
        </div>
      </div>

      <ProductDetailModal
        product={selectedProduct}
        distanceKm={distKm}
        onClose={() => setSelectedProduct(null)}
      />

      {addedToast && (
        <div
          className="fixed bottom-4 left-4 right-4 sm:left-auto sm:bottom-5 sm:right-5 z-50 animate-hg-pop rounded-2xl bg-[#1C1917] text-white px-4 py-3 border border-[#FF6B00]/50 flex items-center justify-between sm:justify-start gap-3 text-xs font-bold pb-safe"
          style={{ boxShadow: '0 0 28px rgba(255, 107, 0, 0.38), 0 18px 36px rgba(0,0,0,0.45)' }}
        >
          <span className="h-2 w-2 rounded-full bg-[#FF6B00] hg-led-dot shrink-0" />
          <ShoppingBag className="h-4 w-4 text-[#FF6B00] shrink-0" />
          <span className="truncate">{addedToast}</span>
          <Link to="/checkout" className="hg-led-btn rounded-lg bg-[#FF6B00] px-3 py-1.5 text-white hover:bg-[#E55D00] shrink-0">
            View Cart &rarr;
          </Link>
        </div>
      )}
    </div>
  );
}
