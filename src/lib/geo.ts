import type { Business } from '../types/database.js';

export interface LatLng {
  lat: number;
  lng: number;
}

export interface StructuredAddress {
  houseBuilding: string;
  street: string;
  barangay: string;
  city: string;
  province: string;
  postalCode: string;
  completeAddress: string;
}

/**
 * Reverse-geocodes lat/lng via OpenStreetMap Nominatim into structured fields
 * so GPS auto-location fills House/Street/Barangay/City/Province/Postal Code.
 */
export async function reverseGeocodeStructured(
  coords: LatLng
): Promise<StructuredAddress | null> {
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${coords.lat}&lon=${coords.lng}&addressdetails=1`
    );
    if (!res.ok) return null;
    const json = (await res.json()) as {
      display_name?: string;
      address?: Record<string, string | undefined>;
    };
    const a = json.address ?? {};
    const street = a.road || a.pedestrian || a.residential || a.footway || '';
    const barangay =
      a.suburb ||
      a.village ||
      a.quarter ||
      a.neighbourhood ||
      a.hamlet ||
      a.city_district ||
      '';
    const city = a.city || a.town || a.municipality || a.county || '';
    const province = a.province || a.state || a.region || '';
    const postalCode = a.postcode || '';
    const houseBuilding = a.house_number || a.building || a.amenity || '';

    return {
      houseBuilding,
      street,
      barangay,
      city,
      province,
      postalCode,
      completeAddress:
        json.display_name ||
        [houseBuilding, street, barangay, city, province, postalCode]
          .filter(Boolean)
          .join(', '),
    };
  } catch {
    return null;
  }
}

function formatGeolocationError(err: GeolocationPositionError): string {
  if (err.code === 1) {
    return 'Location access is blocked. Tap the Lock/Tune icon beside your browser address bar -> Permissions -> Allow Location (and check your phone GPS), or search/tap directly on the map below.';
  }
  if (err.code === 2) {
    return 'Unable to detect your GPS signal. Turn on your device Location or pin your street directly on the map below.';
  }
  if (err.code === 3) {
    return 'GPS lookup timed out. Ensure phone Location is on or search/tap directly on the map below.';
  }
  return err.message || 'Unable to retrieve your GPS location.';
}

/**
 * Acquires current device coordinates, falling back to network/low-accuracy
 * positioning if high-accuracy GPS is unavailable indoors or times out.
 */
export async function getCurrentCoordsSafe(): Promise<LatLng> {
  if (typeof window !== 'undefined' && !window.isSecureContext) {
    throw new Error('Location requires HTTPS. Please open HunGrab via HTTPS or pin the map below.');
  }
  if (!('geolocation' in navigator)) {
    throw new Error('Geolocation is not supported by your browser.');
  }

  const requestPosition = (options: PositionOptions) =>
    new Promise<LatLng>((resolve, reject) => {
      navigator.geolocation.getCurrentPosition(
        (pos) =>
          resolve({
            lat: Number(pos.coords.latitude.toFixed(6)),
            lng: Number(pos.coords.longitude.toFixed(6)),
          }),
        (err) => reject(err),
        options
      );
    });

  try {
    return await requestPosition({
      enableHighAccuracy: true,
      timeout: 9000,
      maximumAge: 30000,
    });
  } catch (err) {
    const geoErr = err as GeolocationPositionError;
    if (geoErr && (geoErr.code === 2 || geoErr.code === 3)) {
      try {
        return await requestPosition({
          enableHighAccuracy: false,
          timeout: 10000,
          maximumAge: 60000,
        });
      } catch (fallbackErr) {
        throw new Error(formatGeolocationError(fallbackErr as GeolocationPositionError));
      }
    }
    throw new Error(formatGeolocationError(geoErr));
  }
}

export async function getCurrentGpsWithAddress(): Promise<{
  coords: LatLng;
  address: StructuredAddress | null;
}> {
  const coords = await getCurrentCoordsSafe();
  const address = await reverseGeocodeStructured(coords);
  return { coords, address };
}

// Default center (Davao Oriental / Philippines general fallback until user pins/GPS)
export const DEFAULT_MAP_CENTER: LatLng = {
  lat: 6.9551,
  lng: 126.2166,
};

/**
 * Haversine formula computing great-circle distance in kilometers.
 */
export function calculateDistanceKm(a: LatLng, b: LatLng): number {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const lat1 = (a.lat * Math.PI) / 180;
  const lat2 = (b.lat * Math.PI) / 180;

  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const h =
    sinDLat * sinDLat + Math.cos(lat1) * Math.cos(lat2) * sinDLng * sinDLng;
  const c = 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
  return Math.round(R * c * 100) / 100;
}

export function formatDistanceLabel(km: number | null | undefined): string {
  if (km == null || Number.isNaN(km)) return 'Distance unknown';
  if (km < 1) return `${Math.max(50, Math.round(km * 1000))} m away`;
  return `${km.toFixed(1)} km away`;
}

/**
 * Evaluates whether a store is effectively open right now, combining
 * admin status, manual seller override, operating days, and opening/closing hours.
 */
export function evaluateStoreOpenStatus(business: Business): {
  isOpen: boolean;
  reason: string;
} {
  if (business.approval_status !== 'approved') {
    return { isOpen: false, reason: `Store is ${business.approval_status}` };
  }
  if (business.store_status === 'suspended') {
    return { isOpen: false, reason: 'Suspended by administrator' };
  }
  if (business.store_status === 'temporarily_hidden') {
    return { isOpen: false, reason: 'Temporarily hidden by seller' };
  }
  if (business.store_status === 'closed' || business.manual_override_closed) {
    return { isOpen: false, reason: 'Closed manually by seller' };
  }

  const now = new Date();
  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const currentDay = dayNames[now.getDay()];

  if (
    Array.isArray(business.operating_days) &&
    business.operating_days.length > 0 &&
    !business.operating_days.includes(currentDay)
  ) {
    return { isOpen: false, reason: `Closed on ${currentDay}` };
  }

  const [openH, openM] = (business.opening_time || '08:00:00')
    .split(':')
    .map(Number);
  const [closeH, closeM] = (business.closing_time || '21:00:00')
    .split(':')
    .map(Number);

  const currentMins = now.getHours() * 60 + now.getMinutes();
  const openMins = openH * 60 + openM;
  const closeMins = closeH * 60 + closeM;

  if (closeMins >= openMins) {
    if (currentMins < openMins || currentMins > closeMins) {
      return {
        isOpen: false,
        reason: `Opens ${formatTime12h(business.opening_time)} - ${formatTime12h(business.closing_time)}`,
      };
    }
  } else {
    // Overnight hours (e.g., 18:00 to 02:00)
    if (currentMins > closeMins && currentMins < openMins) {
      return {
        isOpen: false,
        reason: `Opens ${formatTime12h(business.opening_time)} - ${formatTime12h(business.closing_time)}`,
      };
    }
  }

  return { isOpen: true, reason: 'Open now' };
}

export function formatTime12h(timeStr: string | null | undefined): string {
  if (!timeStr) return '';
  const [hStr, mStr] = timeStr.split(':');
  const h = Number(hStr);
  const m = Number(mStr ?? '0');
  const period = h >= 12 ? 'PM' : 'AM';
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${hour12}:${String(m).padStart(2, '0')} ${period}`;
}

export function formatCurrency(amount: number | string | null | undefined): string {
  const num = Number(amount ?? 0);
  return `₱${num.toLocaleString('en-PH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

const ALLOWED_MIME_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
const ALLOWED_EXTENSIONS = ['jpg', 'jpeg', 'png', 'webp'];
const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

export function normalizeImageMimeType(file: File): string {
  const rawType = file.type.toLowerCase().trim();
  if (rawType === 'image/jpg') return 'image/jpeg';
  if (rawType === 'image/jpeg' || rawType === 'image/png' || rawType === 'image/webp') {
    return rawType;
  }
  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  if (ext === 'jpg' || ext === 'jpeg') return 'image/jpeg';
  if (ext === 'png') return 'image/png';
  if (ext === 'webp') return 'image/webp';
  return rawType;
}

export function validateImageFile(file: File): string | null {
  const rawType = file.type.toLowerCase().trim();
  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  const validMime = rawType ? ALLOWED_MIME_TYPES.includes(rawType) : false;
  const validExt = ALLOWED_EXTENSIONS.includes(ext);

  if (!validMime && !validExt) {
    return `"${file.name}" has an unsupported format. Please upload JPG, JPEG, PNG, or WebP.`;
  }
  if (file.size > MAX_IMAGE_SIZE_BYTES) {
    return `"${file.name}" exceeds the 5 MB file size limit.`;
  }
  return null;
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .concat('-', Math.random().toString(36).slice(2, 6));
}
