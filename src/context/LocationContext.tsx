import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { DEFAULT_MAP_CENTER, type LatLng } from '../lib/geo';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { useAuth } from './AuthContext';

interface LocationPreference {
  coords: LatLng;
  label: string;
  rangeKm: number; // e.g., 1..50, or 0 for "All distances"
  isCustomPinned: boolean;
}

interface LocationContextValue {
  location: LocationPreference;
  setPinnedLocation: (coords: LatLng, label: string, persistToProfile?: boolean) => Promise<void>;
  setRangeKm: (km: number, persistToProfile?: boolean) => Promise<void>;
  detectCurrentGps: () => Promise<void>;
  detectingGps: boolean;
  gpsError: string | null;
}

const STORAGE_KEY = 'hungrab_location_pref_v1';

const defaultPref: LocationPreference = {
  coords: DEFAULT_MAP_CENTER,
  label: 'Pin your delivery location',
  rangeKm: 10,
  isCustomPinned: false,
};

const LocationContext = createContext<LocationContextValue | undefined>(undefined);

export function LocationProvider({ children }: { children: ReactNode }) {
  const { profile, user } = useAuth();
  const [detectingGps, setDetectingGps] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);

  const [location, setLocation] = useState<LocationPreference>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) return { ...defaultPref, ...JSON.parse(saved) };
    } catch {
      // Ignore storage error
    }
    return defaultPref;
  });

  // Sync from signed-in profile coordinates if user hasn't overridden locally
  useEffect(() => {
    if (!profile) return;
    if (profile.default_lat != null && profile.default_lng != null && !location.isCustomPinned) {
      setLocation((prev) => ({
        ...prev,
        coords: { lat: profile.default_lat!, lng: profile.default_lng! },
        label: profile.default_location_label || 'Saved Location',
        rangeKm: Number(profile.preferred_range_km ?? prev.rangeKm),
        isCustomPinned: true,
      }));
    }
  }, [profile, location.isCustomPinned]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(location));
    } catch {
      // Ignore storage error
    }
  }, [location]);

  const setPinnedLocation = useCallback(
    async (coords: LatLng, label: string, persistToProfile = true) => {
      setLocation((prev) => ({
        ...prev,
        coords,
        label,
        isCustomPinned: true,
      }));

      if (persistToProfile && user && isSupabaseConfigured) {
        await supabase
          .from('profiles')
          .update({
            default_lat: coords.lat,
            default_lng: coords.lng,
            default_location_label: label,
          })
          .eq('id', user.id);
      }
    },
    [user]
  );

  const setRangeKm = useCallback(
    async (km: number, persistToProfile = true) => {
      setLocation((prev) => ({
        ...prev,
        rangeKm: km,
      }));

      if (persistToProfile && user && km > 0 && isSupabaseConfigured) {
        await supabase
          .from('profiles')
          .update({ preferred_range_km: km })
          .eq('id', user.id);
      }
    },
    [user]
  );

  const detectCurrentGps = useCallback(async () => {
    if (!('geolocation' in navigator)) {
      setGpsError('Geolocation is not supported by your browser.');
      return;
    }
    setDetectingGps(true);
    setGpsError(null);

    await new Promise<void>((resolve) => {
      navigator.geolocation.getCurrentPosition(
        async (pos) => {
          const coords = {
            lat: Number(pos.coords.latitude.toFixed(6)),
            lng: Number(pos.coords.longitude.toFixed(6)),
          };
          await setPinnedLocation(coords, 'Current GPS Location', true);
          setDetectingGps(false);
          resolve();
        },
        (err) => {
          setGpsError(err.message || 'Unable to retrieve your GPS coordinates.');
          setDetectingGps(false);
          resolve();
        },
        { enableHighAccuracy: true, timeout: 10000 }
      );
    });
  }, [setPinnedLocation]);

  return (
    <LocationContext.Provider
      value={{
        location,
        setPinnedLocation,
        setRangeKm,
        detectCurrentGps,
        detectingGps,
        gpsError,
      }}
    >
      {children}
    </LocationContext.Provider>
  );
}

export function useLocationPreference() {
  const ctx = useContext(LocationContext);
  if (!ctx) {
    throw new Error('useLocationPreference must be used inside LocationProvider');
  }
  return ctx;
}
