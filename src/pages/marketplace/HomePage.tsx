import {
  CakeSlice,
  Coffee,
  CupSoda,
  Flame,
  Heart,
  MapPin,
  Megaphone,
  Plus,
  SlidersHorizontal,
  Star,
  Store,
  Utensils,
  UtensilsCrossed,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { LocationRangeModal } from '../../components/common/LocationRangeModal';
import { ProductStatusBadge, StoreStatusBadge } from '../../components/common/StatusBadge';
import { Navbar } from '../../components/layout/Navbar';
import { CartSidebar } from '../../components/marketplace/CartSidebar';
import { ProductDetailModal } from '../../components/marketplace/ProductDetailModal';
import { useAuth } from '../../context/AuthContext';
import { useCart } from '../../context/CartContext';
import { useLocationPreference } from '../../context/LocationContext';
import {
  calculateDistanceKm,
  evaluateStoreOpenStatus,
  formatCurrency,
  formatDistanceLabel,
} from '../../lib/geo';
import { isSupabaseConfigured, supabase } from '../../lib/supabase';
import type { Announcement, Business, Category, Product } from '../../types/database';

const CATEGORY_QUICK_ICONS = [
  { label: 'All', slug: 'all', icon: <Utensils className="h-5 w-5" /> },
  { label: 'Drinks', slug: 'drinks', icon: <CupSoda className="h-5 w-5" /> },
  { label: 'Heavy Meals', slug: 'heavy-meals', icon: <UtensilsCrossed className="h-5 w-5" /> },
  { label: 'Light Meals', slug: 'light-meals', icon: <Flame className="h-5 w-5" /> },
  { label: 'Desserts', slug: 'desserts', icon: <CakeSlice className="h-5 w-5" /> },
  { label: 'Coffee', slug: 'coffee', icon: <Coffee className="h-5 w-5" /> },
];

export function HomePage() {
  const { user } = useAuth();
  const { addToCart } = useCart();
  const { location, setRangeKm } = useLocationPreference();

  const [products, setProducts] = useState<Product[]>([]);
  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [favoriteProductIds, setFavoriteProductIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);

  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategorySlug, setSelectedCategorySlug] = useState('all');
  const [selectedBusinessId, setSelectedBusinessId] = useState('all');
  const [onlyOpenStores, setOnlyOpenStores] = useState(false);
  const [fulfillmentFilter, setFulfillmentFilter] = useState<'all' | 'delivery' | 'pickup' | 'reservation'>('all');
  const [maxPrice, setMaxPrice] = useState('');
  const [sortBy, setSortBy] = useState<'nearest' | 'popular' | 'newest' | 'price_asc' | 'price_desc' | 'rating'>('nearest');

  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [selectedProductDist, setSelectedProductDist] = useState<number | null>(null);
  const [locationModalOpen, setLocationModalOpen] = useState(false);

  const loadMarketplace = useCallback(async () => {
    if (!isSupabaseConfigured) {
      setLoading(false);
      return;
    }

    try {
      const [{ data: cats }, { data: bizs }, { data: prods }, { data: anns }] =
        await Promise.all([
          supabase
            .from('categories')
            .select('*')
            .eq('is_archived', false)
            .order('display_order'),
          supabase
            .from('businesses')
            .select('*, business_categories(category:categories(*))')
            .eq('approval_status', 'approved')
            .in('store_status', ['open', 'closed'])
            .order('average_rating', { ascending: false }),
          supabase
            .from('products')
            .select(
              '*, business:businesses(*), product_images(*), product_variations(*), product_categories(category:categories(*))'
            )
            .in('availability_status', ['AVAILABLE', 'UNAVAILABLE', 'SOLD_OUT'])
            .order('created_at', { ascending: false }),
          supabase
            .from('announcements')
            .select('*')
            .eq('is_active', true)
            .in('target_audience', ['all', 'customers'])
            .order('created_at', { ascending: false })
            .limit(3),
        ]);

      if (cats) setCategories(cats as Category[]);
      if (bizs) setBusinesses(bizs as Business[]);
      if (prods) {
        const cleanProds = (prods as Product[]).filter(
          (p) =>
            p.business &&
            p.business.approval_status === 'approved' &&
            (p.business.store_status === 'open' || p.business.store_status === 'closed')
        );
        setProducts(cleanProds);
      }
      if (anns) setAnnouncements(anns as Announcement[]);

      if (user) {
        const { data: favs } = await supabase
          .from('favorites')
          .select('product_id')
          .eq('user_id', user.id)
          .not('product_id', 'is', null);
        if (favs) {
          setFavoriteProductIds(
            new Set(favs.map((f) => f.product_id).filter(Boolean) as string[])
          );
        }
      }
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void loadMarketplace();
  }, [loadMarketplace]);

  // Real-time availability updates from Supabase
  useEffect(() => {
    if (!isSupabaseConfigured) return;
    const ch = supabase
      .channel('marketplace-live-products')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'products' },
        () => {
          void loadMarketplace();
        }
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(ch);
    };
  }, [loadMarketplace]);

  const toggleFavoriteProduct = async (productId: string) => {
    if (!user) return;
    if (favoriteProductIds.has(productId)) {
      await supabase
        .from('favorites')
        .delete()
        .eq('user_id', user.id)
        .eq('product_id', productId);
      setFavoriteProductIds((prev) => {
        const next = new Set(prev);
        next.delete(productId);
        return next;
      });
    } else {
      await supabase
        .from('favorites')
        .insert({ user_id: user.id, product_id: productId });
      setFavoriteProductIds((prev) => new Set(prev).add(productId));
    }
  };

  // Distance map for businesses relative to customer's pinned location
  const businessesWithDistance = useMemo(() => {
    return businesses
      .map((biz) => {
        const distanceKm = calculateDistanceKm(location.coords, {
          lat: biz.latitude,
          lng: biz.longitude,
        });
        return { business: biz, distanceKm };
      })
      .filter(({ distanceKm }) =>
        location.rangeKm === 0 ? true : distanceKm <= location.rangeKm
      )
      .sort((a, b) => a.distanceKm - b.distanceKm);
  }, [businesses, location.coords, location.rangeKm]);

  const filteredProducts = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const maxP = maxPrice ? Number(maxPrice) : null;

    const list = products
      .map((p) => {
        const dist = p.business
          ? calculateDistanceKm(location.coords, {
              lat: p.business.latitude,
              lng: p.business.longitude,
            })
          : 9999;
        return { product: p, distanceKm: dist };
      })
      .filter(({ product, distanceKm }) => {
        const biz = product.business;
        if (!biz) return false;

        // Proximity range filter: only show stores near customer's pinned pin within chosen km!
        if (location.rangeKm > 0 && distanceKm > location.rangeKm) {
          return false;
        }

        if (selectedBusinessId !== 'all' && biz.id !== selectedBusinessId) {
          return false;
        }

        if (onlyOpenStores && !evaluateStoreOpenStatus(biz).isOpen) {
          return false;
        }

        if (fulfillmentFilter === 'delivery' && !biz.supports_delivery) return false;
        if (fulfillmentFilter === 'pickup' && !biz.supports_pickup) return false;
        if (fulfillmentFilter === 'reservation' && !biz.supports_reservation) return false;

        if (selectedCategorySlug !== 'all') {
          const cats = product.product_categories ?? [];
          const hasCat = cats.some(
            (pc) => pc.category?.slug === selectedCategorySlug
          );
          if (!hasCat) return false;
        }

        if (maxP != null && !Number.isNaN(maxP) && Number(product.base_price) > maxP) {
          return false;
        }

        if (q) {
          const catNames = (product.product_categories ?? [])
            .map((c) => c.category?.name ?? '')
            .join(' ')
            .toLowerCase();
          const hit =
            product.name.toLowerCase().includes(q) ||
            product.description.toLowerCase().includes(q) ||
            biz.name.toLowerCase().includes(q) ||
            catNames.includes(q);
          if (!hit) return false;
        }

        return true;
      });

    list.sort((a, b) => {
      switch (sortBy) {
        case 'nearest':
          return a.distanceKm - b.distanceKm;
        case 'popular':
          return b.product.total_sold - a.product.total_sold;
        case 'price_asc':
          return Number(a.product.base_price) - Number(b.product.base_price);
        case 'price_desc':
          return Number(b.product.base_price) - Number(a.product.base_price);
        case 'rating':
          return Number(b.product.average_rating) - Number(a.product.average_rating);
        default:
          return (
            new Date(b.product.created_at).getTime() -
            new Date(a.product.created_at).getTime()
          );
      }
    });

    return list;
  }, [
    fulfillmentFilter,
    location.coords,
    location.rangeKm,
    maxPrice,
    onlyOpenStores,
    products,
    searchTerm,
    selectedBusinessId,
    selectedCategorySlug,
    sortBy,
  ]);

  const getProductPhoto = (p: Product) => {
    const imgs = [...(p.product_images ?? [])].sort(
      (a, b) => Number(b.is_primary) - Number(a.is_primary) || a.display_order - b.display_order
    );
    return imgs[0]?.image_url || 'https://placehold.co/400x300?text=HunGrab+Food';
  };

  return (
    <div className="min-h-screen bg-[#F7F7F8]">
      <Navbar searchTerm={searchTerm} onSearchChange={setSearchTerm} />

      {/* Announcements Strip */}
      {announcements.length > 0 && (
        <div className="bg-orange-50 border-b border-orange-200 px-4 py-2">
          <div className="mx-auto max-w-7xl flex items-center gap-2 text-xs text-orange-900">
            <Megaphone className="h-4 w-4 text-[#F97316] shrink-0" />
            <span className="font-bold">{announcements[0].title}:</span>
            <span className="truncate">{announcements[0].content}</span>
          </div>
        </div>
      )}

      {/* Hero Banner matching UI Design */}
      <section className="bg-[#141416] text-white">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            <div className="lg:col-span-7 space-y-4">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 border border-white/15 px-3 py-1 text-xs font-semibold text-[#FB923C]">
                Order • Reserve • Pick Up • Deliver
              </span>
              <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight leading-tight">
                Good Food. <br />
                <span className="text-[#F97316]">Good Mood.</span>
              </h1>
              <p className="text-sm sm:text-base text-zinc-300 max-w-xl">
                Order your favorite food and drinks from local restaurants, cafés, and food stalls near you — with live map distance filtering, Cash on Delivery, scheduled pickup, or dine-in reservations.
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <a
                  href="#menu-section"
                  className="rounded-full bg-[#F97316] hover:bg-orange-600 px-6 py-3 text-sm font-bold text-white shadow-lg shadow-orange-500/25 transition"
                >
                  Order Now
                </a>
                <button
                  type="button"
                  onClick={() => setLocationModalOpen(true)}
                  className="inline-flex items-center gap-2 rounded-full bg-white/10 hover:bg-white/20 border border-white/20 px-5 py-3 text-sm font-semibold text-white transition cursor-pointer"
                >
                  <MapPin className="h-4 w-4 text-[#F97316]" />
                  {location.isCustomPinned
                    ? `${location.label} (${location.rangeKm === 0 ? 'All' : `${location.rangeKm} km`})`
                    : 'Pin Delivery Location'}
                </button>
              </div>
            </div>

            <div className="lg:col-span-5 flex justify-center">
              <div className="relative w-full max-w-md aspect-4/3 rounded-3xl overflow-hidden shadow-2xl border border-white/10">
                <img
                  src="https://images.unsplash.com/photo-1555939594-58d7cb561ad1?auto=format&fit=crop&w=1000&q=80"
                  alt="Delicious HunGrab dishes"
                  className="h-full w-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent" />
                <div className="absolute bottom-3 left-4 right-4 flex items-center justify-between text-xs">
                  <span className="font-bold text-white">Freshly Made Nearby</span>
                  <span className="rounded-full bg-[#F97316] px-2.5 py-0.5 font-bold text-white">
                    {businessesWithDistance.length} Local Stores in Range
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Circular Category Icons Strip matching UI Image */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 -mt-5">
        <div className="rounded-3xl bg-white border border-zinc-200 p-4 shadow-md">
          <div className="flex items-center justify-around gap-3 overflow-x-auto pb-1">
            {CATEGORY_QUICK_ICONS.map((item) => {
              const active = selectedCategorySlug === item.slug;
              return (
                <button
                  key={item.slug}
                  type="button"
                  onClick={() => setSelectedCategorySlug(item.slug)}
                  className="flex flex-col items-center gap-1.5 min-w-[72px] group cursor-pointer"
                >
                  <div
                    className={`h-12 w-12 rounded-full flex items-center justify-center transition ${
                      active
                        ? 'bg-[#F97316] text-white shadow-md shadow-orange-500/30'
                        : 'bg-orange-50 text-[#F97316] group-hover:bg-orange-100'
                    }`}
                  >
                    {item.icon}
                  </div>
                  <span
                    className={`text-xs font-bold whitespace-nowrap ${
                      active ? 'text-[#F97316]' : 'text-zinc-700'
                    }`}
                  >
                    {item.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Location Range Navigator Bar */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 mt-6">
        <div className="rounded-2xl bg-white border border-zinc-200 p-4 flex flex-wrap items-center justify-between gap-4 shadow-xs">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-100 text-[#F97316] shrink-0">
              <MapPin className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <p className="text-xs font-extrabold text-zinc-900">
                  Showing stores &amp; products within{' '}
                  <span className="text-[#F97316]">
                    {location.rangeKm === 0 ? 'All Distances' : `${location.rangeKm} km`}
                  </span>
                </p>
                <button
                  type="button"
                  onClick={() => setLocationModalOpen(true)}
                  className="text-xs font-bold text-[#F97316] hover:underline cursor-pointer"
                >
                  (Change Pin on Map)
                </button>
              </div>
              <p className="text-[11px] text-zinc-500">
                Center: {location.label} • {businessesWithDistance.length} nearby shop(s),{' '}
                {filteredProducts.length} product(s) matched
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <SlidersHorizontal className="h-4 w-4 text-zinc-400" />
            {[2, 5, 10, 20, 0].map((km) => (
              <button
                key={km}
                type="button"
                onClick={() => void setRangeKm(km, true)}
                className={`rounded-xl px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                  location.rangeKm === km
                    ? 'bg-[#18181B] text-white'
                    : 'bg-zinc-100 text-zinc-700 hover:bg-orange-50 hover:text-[#F97316]'
                }`}
              >
                {km === 0 ? 'All km' : `${km} km`}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Main Content: Menu Grid + Sticky Cart Sidebar */}
      <section
        id="menu-section"
        className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8"
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left 8 Cols: Our Menu + Filters + Nearby Stores */}
          <div className="lg:col-span-8 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-xl sm:text-2xl font-extrabold text-zinc-900">
                Our Menu
              </h2>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={selectedCategorySlug}
                  onChange={(e) => setSelectedCategorySlug(e.target.value)}
                  className="rounded-xl border border-zinc-300 bg-white px-3 py-1.5 text-xs font-semibold"
                >
                  <option value="all">All Categories</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.slug}>
                      {c.name}
                    </option>
                  ))}
                </select>

                <select
                  value={selectedBusinessId}
                  onChange={(e) => setSelectedBusinessId(e.target.value)}
                  className="rounded-xl border border-zinc-300 bg-white px-3 py-1.5 text-xs font-semibold max-w-[160px]"
                >
                  <option value="all">All Nearby Stores</option>
                  {businessesWithDistance.map(({ business, distanceKm }) => (
                    <option key={business.id} value={business.id}>
                      {business.name} ({distanceKm.toFixed(1)} km)
                    </option>
                  ))}
                </select>

                <select
                  value={fulfillmentFilter}
                  onChange={(e) =>
                    setFulfillmentFilter(
                      e.target.value as 'all' | 'delivery' | 'pickup' | 'reservation'
                    )
                  }
                  className="rounded-xl border border-zinc-300 bg-white px-3 py-1.5 text-xs font-semibold"
                >
                  <option value="all">All Modes</option>
                  <option value="delivery">Delivery (COD)</option>
                  <option value="pickup">Pickup</option>
                  <option value="reservation">Dine-in Reservation</option>
                </select>

                <select
                  value={sortBy}
                  onChange={(e) =>
                    setSortBy(
                      e.target.value as
                        | 'nearest'
                        | 'popular'
                        | 'newest'
                        | 'price_asc'
                        | 'price_desc'
                        | 'rating'
                    )
                  }
                  className="rounded-xl border border-zinc-300 bg-white px-3 py-1.5 text-xs font-semibold"
                >
                  <option value="nearest">Nearest First</option>
                  <option value="popular">Most Popular</option>
                  <option value="rating">Highest Rated</option>
                  <option value="price_asc">Lowest Price</option>
                  <option value="price_desc">Highest Price</option>
                  <option value="newest">Newest</option>
                </select>
              </div>
            </div>

            {/* Extra quick filter bar */}
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <label className="inline-flex items-center gap-1.5 rounded-xl bg-white border border-zinc-200 px-3 py-1.5 font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={onlyOpenStores}
                  onChange={(e) => setOnlyOpenStores(e.target.checked)}
                  className="accent-[#F97316]"
                />
                Open Stores Only
              </label>

              <div className="inline-flex items-center gap-1.5 rounded-xl bg-white border border-zinc-200 px-3 py-1.5">
                <span className="font-semibold text-zinc-600">Max ₱:</span>
                <input
                  type="number"
                  min={0}
                  value={maxPrice}
                  onChange={(e) => setMaxPrice(e.target.value)}
                  placeholder="Any"
                  className="w-16 text-xs font-bold focus:outline-none"
                />
              </div>

              {(selectedCategorySlug !== 'all' ||
                selectedBusinessId !== 'all' ||
                onlyOpenStores ||
                maxPrice ||
                searchTerm) && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCategorySlug('all');
                    setSelectedBusinessId('all');
                    setOnlyOpenStores(false);
                    setFulfillmentFilter('all');
                    setMaxPrice('');
                    setSearchTerm('');
                  }}
                  className="text-xs font-bold text-[#F97316] hover:underline cursor-pointer"
                >
                  Reset Filters
                </button>
              )}
            </div>

            {/* Product Grid */}
            {loading ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <div
                    key={n}
                    className="h-72 rounded-2xl bg-white border border-zinc-200 animate-pulse"
                  />
                ))}
              </div>
            ) : filteredProducts.length === 0 ? (
              <div className="rounded-3xl bg-white border border-zinc-200 p-10 text-center space-y-3">
                <Store className="h-10 w-10 text-zinc-300 mx-auto" />
                <h3 className="text-base font-extrabold text-zinc-900">
                  No products found within {location.rangeKm === 0 ? 'your search' : `${location.rangeKm} km`}
                </h3>
                <p className="text-xs text-zinc-500 max-w-md mx-auto">
                  {!isSupabaseConfigured
                    ? 'Connect your Supabase credentials in .env and run supabase/schema.sql to load live stores and products.'
                    : 'Try expanding your km distance slider, pinning a different location on the map, or clearing active filters.'}
                </p>
                <div className="flex justify-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setLocationModalOpen(true)}
                    className="rounded-xl bg-[#F97316] px-4 py-2 text-xs font-bold text-white cursor-pointer"
                  >
                    Adjust Map &amp; Range
                  </button>
                  {location.rangeKm > 0 && (
                    <button
                      type="button"
                      onClick={() => void setRangeKm(0, true)}
                      className="rounded-xl border border-zinc-300 px-4 py-2 text-xs font-bold text-zinc-700 cursor-pointer"
                    >
                      Show All Distances
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                {filteredProducts.map(({ product, distanceKm }) => {
                  const biz = product.business!;
                  const storeEval = evaluateStoreOpenStatus(biz);
                  const canAdd =
                    product.availability_status === 'AVAILABLE' &&
                    product.stock_quantity > 0 &&
                    (storeEval.isOpen || biz.allows_advance_order);
                  const hasVariations = (product.product_variations?.length ?? 0) > 0;
                  const isFav = favoriteProductIds.has(product.id);

                  return (
                    <div
                      key={product.id}
                      className="rounded-2xl bg-white border border-zinc-200 p-3 flex flex-col justify-between hover:shadow-lg transition group"
                    >
                      <div>
                        <div
                          onClick={() => {
                            setSelectedProduct(product);
                            setSelectedProductDist(distanceKm);
                          }}
                          className="relative aspect-4/3 rounded-xl overflow-hidden bg-zinc-100 cursor-pointer"
                        >
                          <img
                            src={getProductPhoto(product)}
                            alt={product.name}
                            className="h-full w-full object-cover group-hover:scale-105 transition duration-300"
                          />
                          <span className="absolute bottom-2 left-2 rounded-full bg-black/75 px-2.5 py-0.5 text-[10px] font-bold text-white backdrop-blur-xs">
                            {formatDistanceLabel(distanceKm)}
                          </span>
                          {user && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                void toggleFavoriteProduct(product.id);
                              }}
                              className="absolute top-2 right-2 rounded-full bg-white/90 p-1.5 shadow-sm hover:scale-110 transition cursor-pointer"
                              aria-label="Favorite product"
                            >
                              <Heart
                                className={`h-3.5 w-3.5 ${
                                  isFav ? 'fill-red-500 text-red-500' : 'text-zinc-600'
                                }`}
                              />
                            </button>
                          )}
                        </div>

                        <div className="mt-2.5">
                          <div className="flex items-start justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedProduct(product);
                                setSelectedProductDist(distanceKm);
                              }}
                              className="text-left text-sm font-extrabold text-zinc-900 hover:text-[#F97316] line-clamp-1 cursor-pointer"
                            >
                              {product.name}
                            </button>
                            {product.total_reviews > 0 && (
                              <span className="inline-flex items-center gap-0.5 text-[11px] font-bold text-zinc-700 shrink-0">
                                <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                                {Number(product.average_rating).toFixed(1)}
                              </span>
                            )}
                          </div>

                          <Link
                            to={`/store/${biz.slug}`}
                            className="text-[11px] font-semibold text-zinc-500 hover:text-[#F97316] block truncate"
                          >
                            {biz.name}
                          </Link>

                          <p className="mt-1 text-xs text-zinc-500 line-clamp-2">
                            {product.description}
                          </p>
                        </div>
                      </div>

                      <div className="mt-3 pt-2.5 border-t border-zinc-100 flex items-center justify-between gap-2">
                        <div>
                          <span className="block text-base font-extrabold text-zinc-900">
                            {formatCurrency(product.base_price)}
                          </span>
                          <ProductStatusBadge status={product.availability_status} />
                        </div>

                        <button
                          type="button"
                          disabled={!canAdd}
                          onClick={() => {
                            if (hasVariations) {
                              setSelectedProduct(product);
                              setSelectedProductDist(distanceKm);
                            } else {
                              addToCart(product, biz, 1, []);
                            }
                          }}
                          className="inline-flex items-center gap-1 rounded-xl bg-[#F97316] hover:bg-orange-600 px-3 py-2 text-xs font-bold text-white shadow-sm transition cursor-pointer disabled:bg-zinc-200 disabled:text-zinc-500 disabled:cursor-not-allowed"
                        >
                          Add <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Nearby Approved Businesses Strip */}
            {businessesWithDistance.length > 0 && (
              <div className="pt-4">
                <div className="flex items-center justify-between mb-3">
                  <h2 className="text-lg font-extrabold text-zinc-900">
                    Nearby Stores ({businessesWithDistance.length})
                  </h2>
                  <Link
                    to="/browse"
                    className="text-xs font-bold text-[#F97316] hover:underline"
                  >
                    Browse All Stores &rarr;
                  </Link>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {businessesWithDistance.slice(0, 4).map(({ business, distanceKm }) => {
                    const evalOpen = evaluateStoreOpenStatus(business);
                    return (
                      <Link
                        key={business.id}
                        to={`/store/${business.slug}`}
                        className="rounded-2xl bg-white border border-zinc-200 p-4 flex items-center gap-3.5 hover:shadow-md transition"
                      >
                        <img
                          src={
                            business.logo_url ||
                            business.cover_url ||
                            'https://placehold.co/120x120?text=Store'
                          }
                          alt={business.name}
                          className="h-16 w-16 rounded-2xl object-cover shrink-0 border border-zinc-100 bg-zinc-100"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <h3 className="text-sm font-extrabold text-zinc-900 truncate">
                              {business.name}
                            </h3>
                            <StoreStatusBadge
                              status={business.store_status}
                              isOpenNow={evalOpen.isOpen}
                            />
                          </div>
                          <p className="text-xs text-zinc-500 line-clamp-1 mt-0.5">
                            {business.description}
                          </p>
                          <div className="mt-1.5 flex items-center gap-3 text-[11px] font-semibold text-zinc-600">
                            <span className="text-[#F97316]">
                              {formatDistanceLabel(distanceKm)}
                            </span>
                            {business.total_reviews > 0 && (
                              <span className="inline-flex items-center gap-0.5">
                                <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                                {Number(business.average_rating).toFixed(1)}
                              </span>
                            )}
                            <span>{business.city_municipality}</span>
                          </div>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Right 4 Cols: Sticky Cart Panel matching UI Design */}
          <div className="lg:col-span-4">
            <CartSidebar />
          </div>
        </div>
      </section>

      <ProductDetailModal
        product={selectedProduct}
        distanceKm={selectedProductDist}
        onClose={() => setSelectedProduct(null)}
      />

      <LocationRangeModal
        open={locationModalOpen}
        onClose={() => setLocationModalOpen(false)}
      />
    </div>
  );
}
