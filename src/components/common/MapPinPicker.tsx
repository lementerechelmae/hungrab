import L from 'leaflet';
import { LocateFixed, MapPin, Search } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { DEFAULT_MAP_CENTER, type LatLng } from '../../lib/geo';

interface SecondaryPin {
  lat: number;
  lng: number;
  label: string;
}

interface MapPinPickerProps {
  value: LatLng | null;
  onChange?: (coords: LatLng, resolvedAddress?: string) => void;
  radiusKm?: number;
  secondaryPin?: SecondaryPin | null;
  readOnly?: boolean;
  heightClass?: string;
  pinLabel?: string;
}

function createPinIcon(color: string, label?: string) {
  return L.divIcon({
    className: 'custom-hungrab-pin',
    html: `<div style="display:flex;flex-direction:column;align-items:center;transform:translate(-50%,-100%);">
      ${label ? `<span style="background:#18181B;color:#fff;font-size:11px;font-weight:700;padding:2px 8px;border-radius:999px;white-space:nowrap;margin-bottom:4px;box-shadow:0 2px 6px rgba(0,0,0,.3);">${label}</span>` : ''}
      <div style="width:28px;height:28px;border-radius:50% 50% 50% 0;background:${color};transform:rotate(-45deg);border:3px solid #fff;box-shadow:0 3px 10px rgba(0,0,0,.35);display:flex;align-items:center;justify-content:center;">
        <div style="width:8px;height:8px;background:#fff;border-radius:50%;transform:rotate(45deg);"></div>
      </div>
    </div>`,
    iconSize: [28, 28],
    iconAnchor: [0, 0],
  });
}

export function MapPinPicker({
  value,
  onChange,
  radiusKm,
  secondaryPin,
  readOnly = false,
  heightClass = 'h-64',
  pinLabel = 'Selected Pin',
}: MapPinPickerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const secondaryMarkerRef = useRef<L.Marker | null>(null);
  const circleRef = useRef<L.Circle | null>(null);
  const lineRef = useRef<L.Polyline | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [locating, setLocating] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  const activeCoords = value ?? DEFAULT_MAP_CENTER;

  const reverseGeocode = async (coords: LatLng): Promise<string | undefined> => {
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${coords.lat}&lon=${coords.lng}`
      );
      if (!res.ok) return undefined;
      const json = (await res.json()) as { display_name?: string };
      return json.display_name;
    } catch {
      return undefined;
    }
  };

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [activeCoords.lat, activeCoords.lng],
      zoom: 14,
      scrollWheelZoom: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    const marker = L.marker([activeCoords.lat, activeCoords.lng], {
      draggable: !readOnly,
      icon: createPinIcon('#F97316', pinLabel),
    }).addTo(map);

    if (!readOnly) {
      marker.on('dragend', async () => {
        const pos = marker.getLatLng();
        const coords = {
          lat: Number(pos.lat.toFixed(6)),
          lng: Number(pos.lng.toFixed(6)),
        };
        const resolved = await reverseGeocode(coords);
        onChange?.(coords, resolved);
      });

      map.on('click', async (e: L.LeafletMouseEvent) => {
        const coords = {
          lat: Number(e.latlng.lat.toFixed(6)),
          lng: Number(e.latlng.lng.toFixed(6)),
        };
        marker.setLatLng([coords.lat, coords.lng]);
        const resolved = await reverseGeocode(coords);
        onChange?.(coords, resolved);
      });
    }

    mapRef.current = map;
    markerRef.current = marker;

    return () => {
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync marker position, radius circle, and optional shop/customer comparison line
  useEffect(() => {
    const map = mapRef.current;
    const marker = markerRef.current;
    if (!map || !marker) return;

    marker.setLatLng([activeCoords.lat, activeCoords.lng]);
    marker.setIcon(createPinIcon('#F97316', pinLabel));

    if (circleRef.current) {
      circleRef.current.remove();
      circleRef.current = null;
    }
    if (radiusKm && radiusKm > 0) {
      circleRef.current = L.circle([activeCoords.lat, activeCoords.lng], {
        radius: radiusKm * 1000,
        color: '#F97316',
        fillColor: '#FB923C',
        fillOpacity: 0.12,
        weight: 2,
      }).addTo(map);
    }

    if (secondaryMarkerRef.current) {
      secondaryMarkerRef.current.remove();
      secondaryMarkerRef.current = null;
    }
    if (lineRef.current) {
      lineRef.current.remove();
      lineRef.current = null;
    }

    if (secondaryPin) {
      secondaryMarkerRef.current = L.marker([secondaryPin.lat, secondaryPin.lng], {
        draggable: false,
        icon: createPinIcon('#16A34A', secondaryPin.label),
      }).addTo(map);

      lineRef.current = L.polyline(
        [
          [activeCoords.lat, activeCoords.lng],
          [secondaryPin.lat, secondaryPin.lng],
        ],
        { color: '#F97316', weight: 2.5, dashArray: '6, 6' }
      ).addTo(map);

      const bounds = L.latLngBounds([
        [activeCoords.lat, activeCoords.lng],
        [secondaryPin.lat, secondaryPin.lng],
      ]);
      map.fitBounds(bounds, { padding: [45, 45], maxZoom: 15 });
    } else if (circleRef.current) {
      map.fitBounds(circleRef.current.getBounds(), { padding: [20, 20], maxZoom: 15 });
    } else {
      map.setView([activeCoords.lat, activeCoords.lng], map.getZoom());
    }
  }, [activeCoords.lat, activeCoords.lng, pinLabel, radiusKm, secondaryPin]);

  const handleSearch = async () => {
    if (!searchQuery.trim()) return;
    setSearching(true);
    setSearchError(null);
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&q=${encodeURIComponent(searchQuery.trim())}`
      );
      const data = (await res.json()) as Array<{
        lat: string;
        lon: string;
        display_name: string;
      }>;
      if (!data.length) {
        setSearchError('Location not found. Try a street, barangay, or city name.');
      } else {
        const coords = {
          lat: Number(Number(data[0].lat).toFixed(6)),
          lng: Number(Number(data[0].lon).toFixed(6)),
        };
        mapRef.current?.setView([coords.lat, coords.lng], 15);
        onChange?.(coords, data[0].display_name);
      }
    } catch {
      setSearchError('Could not search location right now.');
    } finally {
      setSearching(false);
    }
  };

  const handleUseGps = () => {
    if (!('geolocation' in navigator)) {
      setSearchError('Geolocation is not supported in this browser.');
      return;
    }
    setLocating(true);
    setSearchError(null);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const coords = {
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
        };
        mapRef.current?.setView([coords.lat, coords.lng], 15);
        const resolved = await reverseGeocode(coords);
        onChange?.(coords, resolved || 'Current GPS Location');
        setLocating(false);
      },
      (err) => {
        setSearchError(err.message || 'Location permission denied.');
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  return (
    <div className="space-y-2.5">
      {!readOnly && (
        <div className="flex flex-wrap gap-2">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void handleSearch();
                }
              }}
              placeholder="Search street, barangay, or city..."
              className="w-full rounded-xl border border-zinc-300 bg-white pl-9 pr-3 py-2 text-sm focus:border-[#F97316] focus:outline-none focus:ring-2 focus:ring-orange-500/20"
            />
          </div>
          <button
            type="button"
            onClick={handleSearch}
            disabled={searching}
            className="rounded-xl bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-zinc-800 transition cursor-pointer disabled:opacity-50"
          >
            {searching ? 'Searching...' : 'Find'}
          </button>
          <button
            type="button"
            onClick={handleUseGps}
            disabled={locating}
            className="inline-flex items-center gap-1.5 rounded-xl bg-orange-50 border border-orange-200 px-3.5 py-2 text-xs font-semibold text-[#F97316] hover:bg-orange-100 transition cursor-pointer disabled:opacity-50"
          >
            <LocateFixed className="h-3.5 w-3.5" />
            {locating ? 'Locating...' : 'Pin My GPS'}
          </button>
        </div>
      )}

      {searchError && (
        <p className="text-xs text-red-600 font-medium">{searchError}</p>
      )}

      <div
        ref={containerRef}
        className={`w-full ${heightClass} rounded-2xl border border-zinc-200 overflow-hidden shadow-inner bg-zinc-100`}
      />

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500">
        <span className="inline-flex items-center gap-1">
          <MapPin className="h-3.5 w-3.5 text-[#F97316]" />
          Lat: <strong className="text-zinc-800">{activeCoords.lat.toFixed(5)}</strong>, Lng:{' '}
          <strong className="text-zinc-800">{activeCoords.lng.toFixed(5)}</strong>
        </span>
        {!readOnly && (
          <span>Click anywhere on the map or drag the pin to adjust exact location</span>
        )}
      </div>
    </div>
  );
}
