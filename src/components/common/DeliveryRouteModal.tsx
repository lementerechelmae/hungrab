import L from 'leaflet';
import {
  Clock,
  Flag,
  MapPin,
  Navigation,
  Route,
  Store,
  UserCheck,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { calculateDistanceKm, formatDistanceLabel } from '../../lib/geo';

export interface DeliveryRouteInfo {
  orderNumber?: string;
  storeName?: string | null;
  storeAddress?: string | null;
  storeLat?: number | null;
  storeLng?: number | null;
  customerName?: string | null;
  deliveryAddress?: string | null;
  deliveryInstructions?: string | null;
  deliveryLat: number;
  deliveryLng: number;
}

interface DeliveryRouteModalProps {
  open: boolean;
  routeInfo: DeliveryRouteInfo | null;
  onClose: () => void;
}

interface RouteGuideStep {
  instruction: string;
  distanceLabel: string;
}

function createRoutePinIcon(color: string, label: string) {
  const safeLabel = label.replace(/[<>&"']/g, '');
  return L.divIcon({
    className: 'custom-hungrab-route-pin',
    html: `<div style="display:flex;flex-direction:column;align-items:center;transform:translate(-50%,-100%);">
      <span style="background:#1C1917;color:#fff;font-size:11px;font-weight:700;padding:3px 9px;border-radius:999px;white-space:nowrap;margin-bottom:4px;box-shadow:0 3px 10px rgba(0,0,0,.35);border:1px solid rgba(255,255,255,.2);">${safeLabel}</span>
      <div style="width:30px;height:30px;border-radius:50% 50% 50% 0;background:${color};transform:rotate(-45deg);border:3px solid #fff;box-shadow:0 4px 12px rgba(0,0,0,.4);display:flex;align-items:center;justify-content:center;">
        <div style="width:9px;height:9px;background:#fff;border-radius:50%;transform:rotate(45deg);"></div>
      </div>
    </div>`,
    iconSize: [30, 30],
    iconAnchor: [0, 0],
  });
}

function formatStepDistance(meters: number): string {
  if (meters >= 1000) return `${(meters / 1000).toFixed(1)} km`;
  return `${Math.max(10, Math.round(meters))} m`;
}

function formatOsrmStepInstruction(
  step: {
    maneuver?: { type?: string; modifier?: string };
    name?: string;
  },
  storeLabel: string,
  destLabel: string
): string {
  const type = step.maneuver?.type ?? 'continue';
  const modifier = step.maneuver?.modifier?.replace(/_/g, ' ') ?? '';
  const road = step.name?.trim() ? ` onto ${step.name.trim()}` : '';

  if (type === 'depart') {
    return `Depart from ${storeLabel}${step.name?.trim() ? ` via ${step.name.trim()}` : ''}`;
  }
  if (type === 'arrive') {
    return `Arrive at ${destLabel}`;
  }
  if (type === 'roundabout' || type === 'rotary') {
    return `Take the roundabout${road}`;
  }
  if (type === 'turn' || type === 'end of road' || type === 'fork') {
    const dir = modifier ? `Turn ${modifier}` : 'Turn';
    return `${dir}${road}`;
  }
  if (modifier) {
    const cap = modifier.charAt(0).toUpperCase() + modifier.slice(1);
    return `${cap}${road}`;
  }
  return `Continue${road}`;
}

export function DeliveryRouteModal({
  open,
  routeInfo,
  onClose,
}: DeliveryRouteModalProps) {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);

  const [routeCoords, setRouteCoords] = useState<Array<[number, number]>>([]);
  const [routeDistanceKm, setRouteDistanceKm] = useState<number | null>(null);
  const [routeDurationMins, setRouteDurationMins] = useState<number | null>(null);
  const [guideSteps, setGuideSteps] = useState<RouteGuideStep[]>([]);
  const [usedFallbackLine, setUsedFallbackLine] = useState(false);

  const hasOrigin =
    routeInfo?.storeLat != null &&
    routeInfo?.storeLng != null &&
    Number.isFinite(routeInfo.storeLat) &&
    Number.isFinite(routeInfo.storeLng);

  // Fetch road route + turn-by-turn guide steps when opened
  useEffect(() => {
    if (!open || !routeInfo) return;
    const storeLabel = routeInfo.storeName || 'Store Kitchen';
    const destLabel = routeInfo.customerName || 'Customer Delivery Pin';

    if (!hasOrigin || routeInfo.storeLat == null || routeInfo.storeLng == null) {
      setRouteCoords([[routeInfo.deliveryLat, routeInfo.deliveryLng]]);
      setRouteDistanceKm(null);
      setRouteDurationMins(null);
      setUsedFallbackLine(false);
      setGuideSteps([
        {
          instruction: `Destination pinned at ${routeInfo.deliveryAddress || destLabel}`,
          distanceLabel: 'Pin Ready',
        },
      ]);
      return;
    }

    const originLat = routeInfo.storeLat;
    const originLng = routeInfo.storeLng;
    const destLat = routeInfo.deliveryLat;
    const destLng = routeInfo.deliveryLng;

    const directKm = calculateDistanceKm(
      { lat: originLat, lng: originLng },
      { lat: destLat, lng: destLng }
    );

    const controller = new AbortController();

    const loadRoadRoute = async () => {
      try {
        const url = `https://router.project-osrm.org/route/v1/driving/${originLng},${originLat};${destLng},${destLat}?overview=full&geometries=geojson&steps=true`;
        const res = await fetch(url, { signal: controller.signal });
        if (!res.ok) throw new Error('Routing unavailable');
        const json = (await res.json()) as {
          code?: string;
          routes?: Array<{
            distance?: number;
            duration?: number;
            geometry?: { coordinates?: Array<[number, number]> };
            legs?: Array<{
              steps?: Array<{
                distance?: number;
                name?: string;
                maneuver?: { type?: string; modifier?: string };
              }>;
            }>;
          }>;
        };

        const best = json.routes?.[0];
        const coordsRaw = best?.geometry?.coordinates ?? [];
        if (!best || coordsRaw.length === 0) {
          throw new Error('No road path found');
        }

        const latLngPath: Array<[number, number]> = coordsRaw.map(([lng, lat]) => [
          lat,
          lng,
        ]);

        const rawSteps = best.legs?.[0]?.steps ?? [];
        const formattedSteps: RouteGuideStep[] = rawSteps.map((s) => ({
          instruction: formatOsrmStepInstruction(s, storeLabel, destLabel),
          distanceLabel:
            s.maneuver?.type === 'arrive'
              ? 'Destination'
              : formatStepDistance(Number(s.distance || 0)),
        }));

        if (controller.signal.aborted) return;
        setRouteCoords(latLngPath);
        setRouteDistanceKm(
          Math.round((Number(best.distance || 0) / 1000) * 100) / 100
        );
        setRouteDurationMins(
          Math.max(1, Math.round(Number(best.duration || 0) / 60))
        );
        setUsedFallbackLine(false);
        setGuideSteps(
          formattedSteps.length > 0
            ? formattedSteps
            : [
                {
                  instruction: `Start from ${storeLabel} and head toward ${destLabel}`,
                  distanceLabel: formatDistanceLabel(directKm),
                },
              ]
        );
      } catch {
        if (controller.signal.aborted) return;
        setRouteCoords([
          [originLat, originLng],
          [destLat, destLng],
        ]);
        setRouteDistanceKm(directKm);
        setRouteDurationMins(Math.max(2, Math.round(directKm * 3.5)));
        setUsedFallbackLine(true);
        setGuideSteps([
          {
            instruction: `Depart from ${storeLabel}`,
            distanceLabel: 'Start',
          },
          {
            instruction: `Follow direct map guide path toward ${routeInfo.deliveryAddress || destLabel}`,
            distanceLabel: formatDistanceLabel(directKm),
          },
          {
            instruction: `Arrive at ${destLabel}`,
            distanceLabel: 'Destination',
          },
        ]);
      }
    };

    void loadRoadRoute();

    return () => {
      controller.abort();
    };
  }, [hasOrigin, open, routeInfo]);

  // Render Leaflet map with Store pin, Customer pin & route polyline
  useEffect(() => {
    if (!open || !routeInfo || !mapContainerRef.current) return;

    if (mapRef.current) {
      mapRef.current.remove();
      mapRef.current = null;
    }

    const map = L.map(mapContainerRef.current, {
      center: [routeInfo.deliveryLat, routeInfo.deliveryLng],
      zoom: 15,
      scrollWheelZoom: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    const boundsPoints: Array<[number, number]> = [
      [routeInfo.deliveryLat, routeInfo.deliveryLng],
    ];

    if (hasOrigin && routeInfo.storeLat != null && routeInfo.storeLng != null) {
      boundsPoints.push([routeInfo.storeLat, routeInfo.storeLng]);

      L.marker([routeInfo.storeLat, routeInfo.storeLng], {
        icon: createRoutePinIcon('#FF6B00', routeInfo.storeName || 'Seller Store'),
      }).addTo(map);
    }

    L.marker([routeInfo.deliveryLat, routeInfo.deliveryLng], {
      icon: createRoutePinIcon(
        '#16A34A',
        routeInfo.customerName ? `${routeInfo.customerName} (Delivery)` : 'Customer Delivery'
      ),
    }).addTo(map);

    if (routeCoords.length >= 2) {
      // Soft halo casing under route line
      L.polyline(routeCoords, {
        color: '#FFFFFF',
        weight: 8,
        opacity: 0.9,
      }).addTo(map);

      L.polyline(routeCoords, {
        color: '#FF6B00',
        weight: 4.5,
        opacity: 0.95,
        dashArray: usedFallbackLine ? '8, 8' : undefined,
      }).addTo(map);

      for (const pt of routeCoords) {
        boundsPoints.push(pt);
      }
    }

    if (boundsPoints.length >= 2) {
      map.fitBounds(L.latLngBounds(boundsPoints), { padding: [55, 55], maxZoom: 16 });
    } else {
      map.setView([routeInfo.deliveryLat, routeInfo.deliveryLng], 16);
    }

    const resizeTimer = window.setTimeout(() => {
      map.invalidateSize();
    }, 120);

    mapRef.current = map;

    return () => {
      window.clearTimeout(resizeTimer);
      map.remove();
      mapRef.current = null;
    };
  }, [hasOrigin, open, routeCoords, routeInfo, usedFallbackLine]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, open]);

  if (!open || !routeInfo || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[105] flex items-end sm:items-center justify-center bg-[#1C1917]/70 backdrop-blur-sm sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl rounded-t-3xl sm:rounded-3xl bg-white border border-[#E7E5E4] hg-warm-shadow overflow-hidden max-h-[92vh] flex flex-col animate-hg-pop"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="h-1 w-full hg-led-strip shrink-0" />

        {/* Header */}
        <div className="shrink-0 bg-[#1C1917] text-white px-5 py-4 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-[#FF6B00]/20 border border-[#FF6B00]/40 px-2.5 py-0.5 text-[10px] font-extrabold text-[#FF8C3A] uppercase tracking-wide">
                <Navigation className="h-3 w-3" />
                In-App Delivery Guide
              </span>
              {routeInfo.orderNumber && (
                <span className="text-xs font-mono font-bold text-stone-300">
                  {routeInfo.orderNumber}
                </span>
              )}
            </div>
            <h2 className="mt-1 text-base sm:text-lg font-display font-extrabold truncate">
              {routeInfo.storeName || 'Store'} &rarr;{' '}
              {routeInfo.customerName || 'Customer Delivery Pin'}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close delivery route map"
            className="min-h-[40px] min-w-[40px] rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center text-stone-300 hover:text-white transition cursor-pointer shrink-0"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Route Summary Strip */}
        <div className="shrink-0 bg-[#FCFBF9] border-b border-[#E7E5E4] px-5 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            {hasOrigin && (
              <span className="inline-flex items-center gap-1.5 font-bold text-[#1C1917]">
                <span className="h-2.5 w-2.5 rounded-full bg-[#FF6B00]" />
                <Store className="h-3.5 w-3.5 text-[#FF6B00]" />
                {routeInfo.storeName || 'Seller Store'}
              </span>
            )}
            <span className="inline-flex items-center gap-1.5 font-bold text-[#1C1917]">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-600" />
              <UserCheck className="h-3.5 w-3.5 text-emerald-600" />
              {routeInfo.customerName || 'Customer Pin'}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {routeDistanceKm != null && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#FFF4ED] border border-[#FF6B00]/25 px-2.5 py-1 font-extrabold text-[#FF6B00]">
                <Route className="h-3.5 w-3.5" />
                {formatDistanceLabel(routeDistanceKm).replace(' away', '')}
              </span>
            )}
            {routeDurationMins != null && (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 border border-emerald-200 px-2.5 py-1 font-extrabold text-emerald-700">
                <Clock className="h-3.5 w-3.5" />~{routeDurationMins} min ride
              </span>
            )}
          </div>
        </div>

        {/* Map + Step-by-Step Guide Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 grid grid-cols-1 lg:grid-cols-12 gap-4 bg-white">
          <div className="lg:col-span-7 flex flex-col gap-2.5">
            <div
              ref={mapContainerRef}
              className="w-full h-64 sm:h-80 lg:h-[380px] rounded-2xl border border-[#E7E5E4] overflow-hidden shadow-inner bg-[#FCFBF9]"
            />
            {routeInfo.deliveryAddress && (
              <div className="rounded-xl bg-[#FCFBF9] border border-[#E7E5E4] px-3.5 py-2.5 text-xs">
                <p className="font-bold text-[#1C1917] flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                  Customer Delivery Address
                </p>
                <p className="text-[#6B7280] mt-0.5">{routeInfo.deliveryAddress}</p>
                {routeInfo.deliveryInstructions && (
                  <p className="text-[#FF6B00] font-semibold mt-1">
                    Landmark / Note: {routeInfo.deliveryInstructions}
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Turn-by-Turn Delivery Guide */}
          <div className="lg:col-span-5 flex flex-col rounded-2xl bg-[#FCFBF9] border border-[#E7E5E4] overflow-hidden">
            <div className="px-4 py-3 border-b border-[#E7E5E4] bg-white flex items-center justify-between">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#1C1917] flex items-center gap-1.5">
                <Flag className="h-3.5 w-3.5 text-[#FF6B00]" />
                Seller to Customer Guide
              </h3>
              <span className="text-[11px] font-semibold text-[#6B7280]">
                {guideSteps.length} steps
              </span>
            </div>

            <div className="flex-1 max-h-60 lg:max-h-[380px] overflow-y-auto divide-y divide-[#E7E5E4]/60 p-3 space-y-1">
              {guideSteps.map((step, idx) => (
                <div key={`${idx}-${step.instruction}`} className="py-2.5 flex items-start gap-2.5">
                  <span
                    className={`mt-0.5 h-5 w-5 rounded-full text-[10px] font-extrabold flex items-center justify-center shrink-0 ${
                      idx === 0
                        ? 'bg-[#FF6B00] text-white'
                        : idx === guideSteps.length - 1
                          ? 'bg-emerald-600 text-white'
                          : 'bg-[#FFF4ED] text-[#FF6B00] border border-[#FF6B00]/25'
                    }`}
                  >
                    {idx + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-[#1C1917] leading-snug">
                      {step.instruction}
                    </p>
                    <p className="text-[10px] font-bold text-[#6B7280] mt-0.5">
                      {step.distanceLabel}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
