import { MapPin, Sparkles, Star, Store } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { LocationRangeModal } from '../../components/common/LocationRangeModal';
import { StoreStatusBadge } from '../../components/common/StatusBadge';
import { Tilt4DCard } from '../../components/common/Tilt4DCard';
import { Navbar } from '../../components/layout/Navbar';
import { useLocationPreference } from '../../context/LocationContext';
import {
  calculateDistanceKm,
  evaluateStoreOpenStatus,
  formatDistanceLabel,
  formatTime12h,
} from '../../lib/geo';
import { supabase } from '../../lib/supabase';
import type { Business } from '../../types/database';

export function BrowseStoresPage() {
  const { location } = useLocationPreference();
  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [search, setSearch] = useState('');
  const [modeFilter, setModeFilter] = useState<'all' | 'delivery' | 'pickup' | 'reservation'>('all');
  const [locationModalOpen, setLocationModalOpen] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    supabase
      .from('businesses')
      .select('*, business_categories(category:categories(*))')
      .eq('approval_status', 'approved')
      .in('store_status', ['open', 'closed'])
      .then(({ data }) => {
        if (data) setBusinesses(data as Business[]);
        setLoading(false);
      });
  }, []);

  const nearbyStores = useMemo(() => {
    const q = search.trim().toLowerCase();
    return businesses
      .map((biz) => ({
        biz,
        distanceKm: calculateDistanceKm(location.coords, {
          lat: biz.latitude,
          lng: biz.longitude,
        }),
      }))
      .filter(({ biz, distanceKm }) => {
        if (location.rangeKm > 0 && distanceKm > location.rangeKm) return false;
        if (modeFilter === 'delivery' && !biz.supports_delivery) return false;
        if (modeFilter === 'pickup' && !biz.supports_pickup) return false;
        if (modeFilter === 'reservation' && !biz.supports_reservation) return false;
        if (
          q &&
          !biz.name.toLowerCase().includes(q) &&
          !biz.description.toLowerCase().includes(q) &&
          !biz.city_municipality.toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => a.distanceKm - b.distanceKm);
  }, [businesses, location.coords, location.rangeKm, modeFilter, search]);

  return (
    <div className="min-h-screen bg-[#FCFBF9]">
      <Navbar searchTerm={search} onSearchChange={setSearch} />

      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        {/* Visual Photo Hero Header */}
        <Tilt4DCard maxTilt={4} className="rounded-3xl">
          <div
            className="relative rounded-3xl overflow-hidden bg-[#1C1917] text-white p-6 sm:p-8 shadow-xl"
            style={{
              backgroundImage:
                'linear-gradient(120deg, rgba(17,17,20,0.92), rgba(24,24,27,0.72)), url("https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=1400&q=80")',
              backgroundSize: 'cover',
              backgroundPosition: 'center',
            }}
          >
            <div className="pointer-events-none absolute -top-10 right-16 h-40 w-40 rounded-full bg-[#FF6B00]/30 blur-3xl animate-hg-aurora" />
            <div className="relative z-10 flex flex-wrap items-center justify-between gap-4">
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 backdrop-blur-md px-3 py-1 text-[10px] font-extrabold text-[#FF8C3A]">
                  <Sparkles className="h-3 w-3" /> LOCAL SPOTLIGHTS NEAR PIN
                </span>
                <h1 className="mt-2 text-2xl sm:text-3xl font-extrabold">
                  Browse Local Stores &amp; Kitchens
                </h1>
                <p className="text-xs text-stone-300 mt-1">
                  Showing spots within{' '}
                  <strong className="text-white">
                    {location.rangeKm === 0 ? 'all distances' : `${location.rangeKm} km`}
                  </strong>{' '}
                  of <strong>{location.label}</strong>
                </p>
              </div>

              <div className="hidden sm:flex -space-x-3 animate-hg-float">
                <img
                  src="https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=160&q=80"
                  alt=""
                  className="h-12 w-12 rounded-2xl object-cover border-2 border-white shadow-lg -rotate-6"
                />
                <img
                  src="https://images.unsplash.com/photo-1461023058943-07fcbe16d735?auto=format&fit=crop&w=160&q=80"
                  alt=""
                  className="h-12 w-12 rounded-2xl object-cover border-2 border-white shadow-lg rotate-3"
                />
                <img
                  src="https://images.unsplash.com/photo-1550547660-d9450f859349?auto=format&fit=crop&w=160&q=80"
                  alt=""
                  className="h-12 w-12 rounded-2xl object-cover border-2 border-white shadow-lg rotate-6"
                />
              </div>
            </div>
          </div>
        </Tilt4DCard>

        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap gap-2">
            {(['all', 'delivery', 'pickup', 'reservation'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setModeFilter(m)}
                className={`min-h-[44px] rounded-xl px-3.5 py-2 text-xs font-bold capitalize cursor-pointer transition ${
                  modeFilter === m
                    ? 'bg-[#FF6B00] text-white shadow-md shadow-[#FF6B00]/20'
                    : 'bg-white border border-[#E7E5E4] text-[#1C1917] hover:border-[#FF6B00]'
                }`}
              >
                {m === 'all' ? 'All Modes' : m}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setLocationModalOpen(true)}
            className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-[#1C1917] hover:bg-[#1C1917]/90 px-4 py-2 text-xs font-bold text-white cursor-pointer"
          >
            <MapPin className="h-3.5 w-3.5 text-[#FF6B00]" />
            Adjust Map Range
          </button>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-64 rounded-3xl bg-white animate-pulse" />
            ))}
          </div>
        ) : nearbyStores.length === 0 ? (
          <div className="rounded-3xl bg-white border border-[#E7E5E4] p-12 text-center space-y-3 hg-warm-shadow">
            <Store className="h-10 w-10 text-[#6B7280]/40 mx-auto" />
            <h2 className="text-base font-display font-extrabold text-[#1C1917]">
              No stores found in this km range
            </h2>
            <p className="text-xs text-[#6B7280]">
              Expand your distance slider or adjust your map pin to see more food &amp; beverage shops.
            </p>
            <button
              type="button"
              onClick={() => setLocationModalOpen(true)}
              className="min-h-[44px] rounded-xl bg-[#FF6B00] hover:bg-[#E55D00] px-4 py-2 text-xs font-bold text-white cursor-pointer"
            >
              Open Map &amp; Range
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {nearbyStores.map(({ biz, distanceKm }) => {
              const evalOpen = evaluateStoreOpenStatus(biz);
              return (
                <Tilt4DCard key={biz.id} maxTilt={6} className="rounded-3xl">
                  <Link
                    to={`/store/${biz.slug}`}
                    className="h-full rounded-3xl bg-white border border-[#E7E5E4] overflow-hidden hg-card-hover hg-warm-shadow group flex flex-col justify-between"
                  >
                  <div>
                    <div className="relative h-40 bg-[#1C1917] overflow-hidden">
                      <img
                        src={
                          biz.cover_url ||
                          'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=800&q=80'
                        }
                        alt={biz.name}
                        className="h-full w-full object-cover group-hover:scale-110 transition duration-500"
                      />
                      <span className="absolute top-3 left-3 rounded-full bg-black/75 backdrop-blur-md px-2.5 py-0.5 text-[11px] font-bold text-white flex items-center gap-1">
                        <span className="h-1.5 w-1.5 rounded-full bg-[#FF6B00]" />
                        {formatDistanceLabel(distanceKm)}
                      </span>
                      <div className="absolute top-3 right-3">
                        <StoreStatusBadge
                          status={biz.store_status}
                          isOpenNow={evalOpen.isOpen}
                        />
                      </div>
                    </div>

                    <div className="p-4">
                      <div className="flex items-center gap-3">
                        <img
                          src={biz.logo_url || 'https://placehold.co/80x80?text=Shop'}
                          alt=""
                          className="h-12 w-12 rounded-xl object-cover border border-[#E7E5E4] shrink-0"
                        />
                        <div className="min-w-0">
                          <h2 className="text-base font-display font-extrabold text-[#1C1917] truncate">
                            {biz.name}
                          </h2>
                          <p className="text-xs text-[#6B7280] truncate">
                            {biz.city_municipality}, {biz.province}
                          </p>
                        </div>
                      </div>

                      <p className="mt-2.5 text-xs text-[#6B7280] line-clamp-2">
                        {biz.description}
                      </p>
                    </div>
                  </div>

                  <div className="px-4 py-3 border-t border-[#E7E5E4] flex items-center justify-between text-[11px] font-semibold text-[#6B7280]">
                    <span>
                      {formatTime12h(biz.opening_time)} - {formatTime12h(biz.closing_time)}
                    </span>
                    {biz.total_reviews > 0 && (
                      <span className="inline-flex items-center gap-1 text-[#1C1917] font-bold">
                        <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                        {Number(biz.average_rating).toFixed(1)}
                      </span>
                    )}
                  </div>
                </Link>
              </Tilt4DCard>
            );
          })}
          </div>
        )}
      </div>

      <LocationRangeModal
        open={locationModalOpen}
        onClose={() => setLocationModalOpen(false)}
      />
    </div>
  );
}
