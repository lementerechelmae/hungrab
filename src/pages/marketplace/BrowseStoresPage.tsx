import { MapPin, Star, Store } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { LocationRangeModal } from '../../components/common/LocationRangeModal';
import { StoreStatusBadge } from '../../components/common/StatusBadge';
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
    <div className="min-h-screen bg-[#F7F7F8]">
      <Navbar searchTerm={search} onSearchChange={setSearch} />

      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-extrabold text-zinc-900">
              Browse Local Stores
            </h1>
            <p className="text-xs text-zinc-500 mt-0.5">
              Filtered within {location.rangeKm === 0 ? 'all distances' : `${location.rangeKm} km`} of{' '}
              <strong>{location.label}</strong>
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            {(['all', 'delivery', 'pickup', 'reservation'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setModeFilter(m)}
                className={`rounded-xl px-3.5 py-2 text-xs font-bold capitalize cursor-pointer ${
                  modeFilter === m
                    ? 'bg-[#F97316] text-white'
                    : 'bg-white border border-zinc-200 text-zinc-700'
                }`}
              >
                {m === 'all' ? 'All Modes' : m}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setLocationModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#18181B] px-4 py-2 text-xs font-bold text-white cursor-pointer"
            >
              <MapPin className="h-3.5 w-3.5 text-[#F97316]" />
              Adjust Map Range
            </button>
          </div>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-64 rounded-3xl bg-white animate-pulse" />
            ))}
          </div>
        ) : nearbyStores.length === 0 ? (
          <div className="rounded-3xl bg-white border border-zinc-200 p-12 text-center space-y-3">
            <Store className="h-10 w-10 text-zinc-300 mx-auto" />
            <h2 className="text-base font-extrabold text-zinc-900">
              No stores found in this km range
            </h2>
            <p className="text-xs text-zinc-500">
              Expand your distance slider or adjust your map pin to see more food &amp; beverage shops.
            </p>
            <button
              type="button"
              onClick={() => setLocationModalOpen(true)}
              className="rounded-xl bg-[#F97316] px-4 py-2 text-xs font-bold text-white cursor-pointer"
            >
              Open Map &amp; Range
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {nearbyStores.map(({ biz, distanceKm }) => {
              const evalOpen = evaluateStoreOpenStatus(biz);
              return (
                <Link
                  key={biz.id}
                  to={`/store/${biz.slug}`}
                  className="rounded-3xl bg-white border border-zinc-200 overflow-hidden hg-card-hover group flex flex-col justify-between"
                >
                  <div>
                    <div className="relative h-40 bg-zinc-900 overflow-hidden">
                      <img
                        src={
                          biz.cover_url ||
                          'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=800&q=80'
                        }
                        alt={biz.name}
                        className="h-full w-full object-cover group-hover:scale-110 transition duration-500"
                      />
                      <span className="absolute top-3 left-3 rounded-full bg-black/75 backdrop-blur-md px-2.5 py-0.5 text-[11px] font-bold text-white flex items-center gap-1">
                        <span className="h-1.5 w-1.5 rounded-full bg-[#F97316]" />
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
                          className="h-12 w-12 rounded-xl object-cover border border-zinc-200 shrink-0"
                        />
                        <div className="min-w-0">
                          <h2 className="text-base font-extrabold text-zinc-900 truncate">
                            {biz.name}
                          </h2>
                          <p className="text-xs text-zinc-500 truncate">
                            {biz.city_municipality}, {biz.province}
                          </p>
                        </div>
                      </div>

                      <p className="mt-2.5 text-xs text-zinc-600 line-clamp-2">
                        {biz.description}
                      </p>
                    </div>
                  </div>

                  <div className="px-4 py-3 border-t border-zinc-100 flex items-center justify-between text-[11px] font-semibold text-zinc-600">
                    <span>
                      {formatTime12h(biz.opening_time)} - {formatTime12h(biz.closing_time)}
                    </span>
                    {biz.total_reviews > 0 && (
                      <span className="inline-flex items-center gap-1 text-zinc-800 font-bold">
                        <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                        {Number(biz.average_rating).toFixed(1)}
                      </span>
                    )}
                  </div>
                </Link>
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
