import {
  Heart,
  MapPin,
  Megaphone,
  Plus,
  Search,
  ShoppingBag,
  SlidersHorizontal,
  Sparkles,
  Star,
  Store,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { LocationRangeModal } from '../../components/common/LocationRangeModal';
import { ProductStatusBadge, StoreStatusBadge } from '../../components/common/StatusBadge';
import { Tilt4DCard } from '../../components/common/Tilt4DCard';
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

const CATEGORY_QUICK_CARDS = [
  {
    label: 'All Cravings',
    slug: 'all',
    image: 'https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=300&q=80',
  },
  {
    label: 'Drinks',
    slug: 'drinks',
    image: 'https://images.unsplash.com/photo-1544145945-f90425340c7e?auto=format&fit=crop&w=300&q=80',
  },
  {
    label: 'Milk Tea',
    slug: 'milk-tea',
    image: 'https://images.unsplash.com/photo-1558857563-b371033873b8?auto=format&fit=crop&w=300&q=80',
  },
  {
    label: 'Coffee',
    slug: 'coffee',
    image: 'https://images.unsplash.com/photo-1461023058943-07fcbe16d735?auto=format&fit=crop&w=300&q=80',
  },
  {
    label: 'Heavy Meals',
    slug: 'heavy-meals',
    image: 'https://images.unsplash.com/photo-1544025162-d76694265947?auto=format&fit=crop&w=300&q=80',
  },
  {
    label: 'Fast Food',
    slug: 'fast-food',
    image: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=300&q=80',
  },
  {
    label: 'Light Meals',
    slug: 'light-meals',
    image: 'https://images.unsplash.com/photo-1512621776951-a57141f2eefd?auto=format&fit=crop&w=300&q=80',
  },
  {
    label: 'Desserts',
    slug: 'desserts',
    image: 'https://images.unsplash.com/photo-1563805042-7684c019e1cb?auto=format&fit=crop&w=300&q=80',
  },
];

const CRAVING_VIBES = [
  {
    title: 'Iced Coffee & Boba Run',
    subtitle: 'Beat the heat with cold brews & milk teas',
    slug: 'milk-tea',
    badge: 'Trending Sips',
    image: 'https://images.unsplash.com/photo-1517701550927-30cf4ba1dba5?auto=format&fit=crop&w=700&q=80',
  },
  {
    title: 'Loaded Burgers & Rice Bowls',
    subtitle: 'Hearty meals cooked fresh near your pin',
    slug: 'heavy-meals',
    badge: 'Main Character Eats',
    image: 'https://images.unsplash.com/photo-1550547660-d9450f859349?auto=format&fit=crop&w=700&q=80',
  },
  {
    title: 'Sweet Treats & Pastries',
    subtitle: 'Cakes, ice cream & dessert drops',
    slug: 'desserts',
    badge: 'Sugar Rush',
    image: 'https://images.unsplash.com/photo-1551024601-bec78aea704b?auto=format&fit=crop&w=700&q=80',
  },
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
  const [addedToast, setAddedToast] = useState<string | null>(null);

  const showCartToast = (productName: string) => {
    setAddedToast(`Added "${productName}" to cart`);
    setTimeout(() => setAddedToast((prev) => (prev === `Added "${productName}" to cart` ? null : prev)), 2500);
  };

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
    <div className="min-h-screen bg-[#FCFBF9]">
      <Navbar searchTerm={searchTerm} onSearchChange={setSearchTerm} />

      {/* Announcements Strip */}
      {announcements.length > 0 && (
        <div className="bg-[#FFF4ED] border-b border-[#FF6B00]/20 px-4 py-2">
          <div className="mx-auto max-w-7xl flex items-center gap-2 text-xs text-[#1C1917]">
            <Megaphone className="h-4 w-4 text-[#FF6B00] shrink-0" />
            <span className="font-bold">{announcements[0].title}:</span>
            <span className="truncate">{announcements[0].content}</span>
          </div>
        </div>
      )}

      {/* Hero Banner with 4D Floating Food Collage */}
      <section
        className="relative bg-[#1C1917] text-white overflow-hidden"
        style={{
          backgroundImage: 'radial-gradient(rgba(249, 115, 22, 0.14) 1px, transparent 1px)',
          backgroundSize: '28px 28px',
        }}
      >
        <div className="pointer-events-none absolute -top-24 -left-24 h-80 w-80 rounded-full bg-[#FF6B00]/30 blur-[120px] animate-hg-aurora" />
        <div className="pointer-events-none absolute bottom-0 right-10 h-72 w-72 rounded-full bg-amber-400/20 blur-[110px] animate-hg-float-delayed" />

        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-10 sm:py-14 relative z-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-6 space-y-5 animate-hg-pop">
              <span className="inline-flex items-center gap-2 rounded-full bg-white/10 backdrop-blur-md border border-white/15 px-3.5 py-1.5 text-xs font-extrabold tracking-wide text-[#FF8C3A]">
                <Sparkles className="h-3.5 w-3.5 animate-pulse" />
                ORDER • RESERVE • PICK UP • DELIVER
              </span>
              <h1 className="text-4xl sm:text-6xl font-extrabold tracking-tight leading-[1.05]">
                Good Food. <br />
                <span className="bg-gradient-to-r from-[#FF6B00] via-[#FF8C3A] to-amber-300 bg-clip-text text-transparent animate-hg-gradient">
                  Good Mood.
                </span>
              </h1>
              <p className="text-sm sm:text-base text-stone-300 max-w-xl leading-relaxed">
                Local bites, iced boba &amp; late-night cravings from nearby shops right around your map pin — Cash on Delivery, scheduled pickup, or instant dine-in booking.
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <a
                  href="#menu-section"
                  className="hg-led-btn hg-shine min-h-[48px] inline-flex items-center justify-center rounded-full bg-[#FF6B00] hover:bg-[#E55D00] px-7 py-3.5 text-sm font-extrabold text-white transition"
                >
                  Order Now
                </a>
                <button
                  type="button"
                  onClick={() => setLocationModalOpen(true)}
                  className="min-h-[48px] inline-flex items-center gap-2 rounded-full bg-white/10 hover:bg-white/20 backdrop-blur-md border border-white/20 px-5 py-3.5 text-sm font-semibold text-white transition cursor-pointer active:scale-95"
                >
                  <MapPin className="h-4 w-4 text-[#FF6B00]" />
                  {location.isCustomPinned
                    ? `${location.label} (${location.rangeKm === 0 ? 'All' : `${location.rangeKm} km`})`
                    : 'Pin Delivery Location'}
                </button>
              </div>
            </div>

            {/* Layered Gen Z 4D Photo Collage with Floating Stickers */}
            <div className="lg:col-span-6 relative">
              <div className="relative mx-auto max-w-lg">
                <Tilt4DCard maxTilt={5} glowColor="rgba(255,107,0,0.28)" className="rounded-3xl">
                  <div className="relative aspect-16/11 rounded-3xl overflow-hidden shadow-2xl border border-white/15">
                    <img
                      src="https://images.unsplash.com/photo-1555939594-58d7cb561ad1?auto=format&fit=crop&w=1000&q=80"
                      alt="Delicious HunGrab dishes"
                      className="h-full w-full object-cover hover:scale-105 transition duration-700"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent" />
                    <div className="absolute bottom-4 left-4 right-4 flex items-center justify-between text-xs">
                      <span className="font-extrabold text-white text-sm">
                        Verified Food Pictures
                      </span>
                      <span className="rounded-full bg-[#FF6B00] px-3 py-1 font-extrabold text-white shadow-md">
                        {businessesWithDistance.length} Stores in Range
                      </span>
                    </div>
                  </div>
                </Tilt4DCard>

                {/* Floating Card Top-Right */}
                <div className="hidden md:flex items-center gap-2 rounded-2xl bg-black/85 backdrop-blur-md text-white p-2 pr-3 shadow-2xl border border-white/20 absolute -top-5 right-3 animate-hg-float-slow">
                  <img
                    src="https://images.unsplash.com/photo-1565299624946-b28f40a0ae38?auto=format&fit=crop&w=200&q=80"
                    alt="Pizza"
                    className="h-10 w-10 rounded-xl object-cover"
                  />
                  <div>
                    <p className="text-[11px] font-extrabold">Wood-Fired Drops</p>
                    <p className="text-[10px] text-amber-300 font-bold">Cash at Door or Dine-In</p>
                  </div>
                </div>

                {/* Floating Card Top-Left */}
                <div className="hidden sm:flex items-center gap-2.5 rounded-2xl bg-white/95 backdrop-blur-md text-[#1C1917] p-2 pr-3.5 shadow-2xl border border-white absolute -top-4 -left-4 animate-hg-float">
                  <img
                    src="https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=200&q=80"
                    alt="Burger"
                    className="h-11 w-11 rounded-xl object-cover"
                  />
                  <div>
                    <p className="text-[11px] font-extrabold">Hot &amp; Fresh COD</p>
                    <p className="text-[10px] text-[#FF6B00] font-bold">Right Away or Scheduled</p>
                  </div>
                </div>

                {/* Floating Card Bottom-Right */}
                <div className="hidden sm:flex items-center gap-2.5 rounded-2xl bg-[#1C1917]/90 backdrop-blur-md text-white p-2 pr-3.5 shadow-2xl border border-white/20 absolute -bottom-4 -right-3 animate-hg-float-delayed">
                  <img
                    src="https://images.unsplash.com/photo-1558857563-b371033873b8?auto=format&fit=crop&w=200&q=80"
                    alt="Milk Tea"
                    className="h-11 w-11 rounded-xl object-cover"
                  />
                  <div>
                    <p className="text-[11px] font-extrabold">Live Map Range</p>
                    <p className="text-[10px] text-emerald-400 font-bold">
                      {location.rangeKm === 0 ? 'All Distances' : `Within ${location.rangeKm} km`}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Photo-Backed Circular Category Strip */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 -mt-6 relative z-20">
        <div className="rounded-3xl bg-white/95 backdrop-blur-md border border-[#E7E5E4] p-4 hg-warm-shadow">
          <div className="flex items-center justify-between sm:justify-around gap-4 overflow-x-auto pb-1">
            {CATEGORY_QUICK_CARDS.map((item) => {
              const active = selectedCategorySlug === item.slug;
              return (
                <button
                  key={item.slug}
                  type="button"
                  onClick={() => setSelectedCategorySlug(item.slug)}
                  className="flex flex-col items-center gap-2 min-w-[78px] group cursor-pointer"
                >
                  <div
                    className={`h-14 w-14 rounded-full p-0.5 transition-all duration-300 ${
                      active
                        ? 'bg-gradient-to-tr from-[#FF6B00] to-amber-400 scale-110 shadow-lg shadow-[#FF6B00]/25'
                        : 'bg-[#E7E5E4] group-hover:bg-[#FF6B00] group-hover:scale-105'
                    }`}
                  >
                    <img
                      src={item.image}
                      alt={item.label}
                      className="h-full w-full rounded-full object-cover border-2 border-white group-hover:rotate-3 transition-transform duration-300"
                    />
                  </div>
                  <span
                    className={`text-xs font-extrabold whitespace-nowrap transition-colors ${
                      active ? 'text-[#FF6B00]' : 'text-[#6B7280] group-hover:text-[#1C1917]'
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

      {/* Gen Z Craving Vibes Photo Cards */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 mt-6">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {CRAVING_VIBES.map((vibe) => (
            <Tilt4DCard
              key={vibe.title}
              maxTilt={8}
              glowColor="rgba(249, 115, 22, 0.24)"
              className="rounded-2xl"
            >
              <button
                type="button"
                onClick={() => {
                  setSelectedCategorySlug(vibe.slug);
                  document.getElementById('menu-section')?.scrollIntoView({ behavior: 'smooth' });
                }}
                className="relative w-full h-32 rounded-2xl overflow-hidden text-left group cursor-pointer border border-[#E7E5E4] hg-warm-shadow hg-card-hover block"
              >
                <img
                  src={vibe.image}
                  alt={vibe.title}
                  className="h-full w-full object-cover group-hover:scale-110 transition duration-500"
                />
                <div className="absolute inset-0 bg-gradient-to-r from-black/80 via-black/45 to-transparent" />
                <div className="absolute inset-0 p-4 flex flex-col justify-between">
                  <span className="w-fit rounded-full bg-[#FF6B00] px-2.5 py-0.5 text-[10px] font-extrabold text-white shadow">
                    {vibe.badge}
                  </span>
                  <div>
                    <h3 className="text-sm font-extrabold text-white">{vibe.title}</h3>
                    <p className="text-[11px] text-stone-200">{vibe.subtitle}</p>
                  </div>
                </div>
              </button>
            </Tilt4DCard>
          ))}
        </div>
      </section>

      {/* Location Range Navigator Bar */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 mt-6">
        <div className="rounded-2xl bg-white border border-[#E7E5E4] p-4 flex flex-wrap items-center justify-between gap-4 hg-warm-shadow">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#FFF4ED] text-[#FF6B00] shrink-0">
              <MapPin className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <p className="text-xs font-extrabold text-[#1C1917]">
                  Showing stores &amp; products within{' '}
                  <span className="text-[#FF6B00]">
                    {location.rangeKm === 0 ? 'All Distances' : `${location.rangeKm} km`}
                  </span>
                </p>
                <button
                  type="button"
                  onClick={() => setLocationModalOpen(true)}
                  className="text-xs font-bold text-[#FF6B00] hover:underline cursor-pointer"
                >
                  (Change Pin on Map)
                </button>
              </div>
              <p className="text-[11px] text-[#6B7280]">
                Center: {location.label} • {businessesWithDistance.length} nearby shop(s),{' '}
                {filteredProducts.length} product(s) matched
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <SlidersHorizontal className="h-4 w-4 text-[#6B7280]" />
            {[2, 5, 10, 20, 0].map((km) => (
              <button
                key={km}
                type="button"
                onClick={() => void setRangeKm(km, true)}
                className={`min-h-[44px] rounded-xl px-3.5 py-2 text-xs font-bold transition cursor-pointer ${
                  location.rangeKm === km
                    ? 'bg-[#1C1917] text-white'
                    : 'bg-white border border-[#E7E5E4] text-[#1C1917] hover:bg-[#FFF4ED] hover:text-[#FF6B00]'
                }`}
              >
                {km === 0 ? 'All km' : `${km} km`}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Mobile & Tablet Quick Search Bar */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:hidden mt-4">
        <div className="relative">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#6B7280]" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search dishes, milk tea, shops..."
            className="w-full rounded-2xl border border-[#E7E5E4] bg-white pl-10 pr-4 py-2.5 min-h-[44px] text-sm"
          />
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
              <h2 className="text-xl sm:text-2xl font-display font-extrabold text-[#1C1917]">
                Our Menu
              </h2>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={selectedCategorySlug}
                  onChange={(e) => setSelectedCategorySlug(e.target.value)}
                  className="min-h-[40px] rounded-xl border border-[#E7E5E4] bg-white px-3 py-1.5 text-xs font-semibold text-[#1C1917]"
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
                  className="min-h-[40px] rounded-xl border border-[#E7E5E4] bg-white px-3 py-1.5 text-xs font-semibold text-[#1C1917] max-w-[160px]"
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
                  className="min-h-[40px] rounded-xl border border-[#E7E5E4] bg-white px-3 py-1.5 text-xs font-semibold text-[#1C1917]"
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
                  className="min-h-[40px] rounded-xl border border-[#E7E5E4] bg-white px-3 py-1.5 text-xs font-semibold text-[#1C1917]"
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
              <label className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-white border border-[#E7E5E4] px-3 py-1.5 font-semibold text-[#1C1917] cursor-pointer">
                <input
                  type="checkbox"
                  checked={onlyOpenStores}
                  onChange={(e) => setOnlyOpenStores(e.target.checked)}
                  className="accent-[#FF6B00]"
                />
                Open Stores Only
              </label>

              <div className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-white border border-[#E7E5E4] px-3 py-1.5">
                <span className="font-semibold text-[#6B7280]">Max ₱:</span>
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
                  className="text-xs font-bold text-[#FF6B00] hover:underline cursor-pointer"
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
                    className="h-72 rounded-2xl bg-white border border-[#E7E5E4] animate-pulse"
                  />
                ))}
              </div>
            ) : filteredProducts.length === 0 ? (
              <div className="rounded-3xl bg-white border border-[#E7E5E4] p-10 text-center space-y-3 hg-warm-shadow">
                <Store className="h-10 w-10 text-[#6B7280]/40 mx-auto" />
                <h3 className="text-base font-display font-extrabold text-[#1C1917]">
                  No products found within {location.rangeKm === 0 ? 'your search' : `${location.rangeKm} km`}
                </h3>
                <p className="text-xs text-[#6B7280] max-w-md mx-auto">
                  {!isSupabaseConfigured
                    ? 'Connect your Supabase credentials in .env and run supabase/schema.sql to load live stores and products.'
                    : 'Try expanding your km distance slider, pinning a different location on the map, or clearing active filters.'}
                </p>
                <div className="flex justify-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setLocationModalOpen(true)}
                    className="min-h-[44px] rounded-xl bg-[#FF6B00] hover:bg-[#E55D00] px-4 py-2 text-xs font-bold text-white cursor-pointer"
                  >
                    Adjust Map &amp; Range
                  </button>
                  {location.rangeKm > 0 && (
                    <button
                      type="button"
                      onClick={() => void setRangeKm(0, true)}
                      className="min-h-[44px] rounded-xl border border-[#E7E5E4] px-4 py-2 text-xs font-bold text-[#1C1917] cursor-pointer"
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
                      className="rounded-2xl bg-white border border-[#E7E5E4] p-3 flex flex-col justify-between hg-card-hover group hg-warm-shadow"
                    >
                      <div>
                        <div
                          onClick={() => {
                            setSelectedProduct(product);
                            setSelectedProductDist(distanceKm);
                          }}
                          className="relative aspect-4/3 rounded-xl overflow-hidden bg-[#FCFBF9] cursor-pointer"
                        >
                          <img
                            src={getProductPhoto(product)}
                            alt={product.name}
                            className="h-full w-full object-cover group-hover:scale-110 transition duration-500"
                          />
                          <span className="absolute bottom-2 left-2 rounded-full bg-black/75 px-2.5 py-0.5 text-[10px] font-bold text-white backdrop-blur-md flex items-center gap-1">
                            <span className="h-1.5 w-1.5 rounded-full bg-[#FF6B00]" />
                            {formatDistanceLabel(distanceKm)}
                          </span>
                          {product.total_sold > 0 && (
                            <span className="absolute top-2 left-2 rounded-full bg-gradient-to-r from-[#FF6B00] to-amber-500 px-2 py-0.5 text-[10px] font-extrabold text-white shadow-sm">
                              Popular
                            </span>
                          )}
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
                                  isFav ? 'fill-red-500 text-red-500' : 'text-[#6B7280]'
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
                              className="text-left text-sm font-extrabold text-[#1C1917] hover:text-[#FF6B00] line-clamp-1 cursor-pointer"
                            >
                              {product.name}
                            </button>
                            {product.total_reviews > 0 && (
                              <span className="inline-flex items-center gap-0.5 text-[11px] font-bold text-[#1C1917] shrink-0">
                                <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                                {Number(product.average_rating).toFixed(1)}
                              </span>
                            )}
                          </div>

                          <Link
                            to={`/store/${biz.slug}`}
                            className="text-[11px] font-semibold text-[#6B7280] hover:text-[#FF6B00] block truncate"
                          >
                            {biz.name}
                          </Link>

                          <p className="mt-1 text-xs text-[#6B7280] line-clamp-2">
                            {product.description}
                          </p>
                        </div>
                      </div>

                      <div className="mt-3 pt-2.5 border-t border-[#E7E5E4] flex items-center justify-between gap-2">
                        <div>
                          <span className="block text-base font-extrabold text-[#1C1917]">
                            {formatCurrency(product.base_price)}
                          </span>
                          <ProductStatusBadge status={product.availability_status} />
                        </div>

                        <button
                          type="button"
                          disabled={!canAdd}
                          onClick={(e) => {
                            if (hasVariations) {
                              setSelectedProduct(product);
                              setSelectedProductDist(distanceKm);
                            } else {
                              const rect = e.currentTarget.getBoundingClientRect();
                              addToCart(product, biz, 1, [], {
                                x: rect.left + rect.width / 2,
                                y: rect.top + rect.height / 2,
                                imageUrl: getProductPhoto(product),
                                productName: product.name,
                              });
                              showCartToast(product.name);
                            }
                          }}
                          className="hg-led-btn hg-shine min-h-[40px] inline-flex items-center gap-1 rounded-xl bg-[#FF6B00] hover:bg-[#E55D00] px-3 py-2 text-xs font-bold text-white transition cursor-pointer disabled:bg-[#E7E5E4] disabled:text-[#6B7280] disabled:shadow-none disabled:cursor-not-allowed"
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
                  <h2 className="text-lg font-display font-extrabold text-[#1C1917]">
                    Nearby Stores ({businessesWithDistance.length})
                  </h2>
                  <Link
                    to="/browse"
                    className="text-xs font-bold text-[#FF6B00] hover:underline"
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
                        className="rounded-2xl bg-white border border-[#E7E5E4] p-4 flex items-center gap-3.5 hg-warm-shadow hover:border-[#FF6B00]/40 transition"
                      >
                        <img
                          src={
                            business.logo_url ||
                            business.cover_url ||
                            'https://placehold.co/120x120?text=Store'
                          }
                          alt={business.name}
                          className="h-16 w-16 rounded-2xl object-cover shrink-0 border border-[#E7E5E4] bg-[#FCFBF9]"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <h3 className="text-sm font-extrabold text-[#1C1917] truncate">
                              {business.name}
                            </h3>
                            <StoreStatusBadge
                              status={business.store_status}
                              isOpenNow={evalOpen.isOpen}
                            />
                          </div>
                          <p className="text-xs text-[#6B7280] line-clamp-1 mt-0.5">
                            {business.description}
                          </p>
                          <div className="mt-1.5 flex items-center gap-3 text-[11px] font-semibold text-[#6B7280]">
                            <span className="text-[#FF6B00]">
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
