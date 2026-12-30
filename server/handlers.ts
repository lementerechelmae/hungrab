import {
  calculateDistanceKm,
  evaluateStoreOpenStatus,
  formatCurrency,
  formatDistanceLabel,
  type LatLng,
} from '../src/lib/geo.js';
import type { Business, OrderType } from '../src/types/database.js';
import type { ServerConfig } from './config.js';

export interface ApiResponse {
  status: number;
  body: Record<string, unknown>;
}

function isValidLatLng(value: unknown): value is LatLng {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Record<string, unknown>;
  const lat = candidate.lat;
  const lng = candidate.lng;
  return (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

/**
 * GET /api/health
 * Returns API health status, build metadata, and environment readiness.
 */
export function handleHealth(config: ServerConfig): ApiResponse {
  return {
    status: 200,
    body: {
      status: 'ok',
      service: 'hungrab-api',
      version: config.appVersion,
      environment: config.nodeEnv,
      supabaseConfigured: config.supabaseConfigured,
      timestamp: new Date().toISOString(),
    },
  };
}

/**
 * POST /api/distance
 * Calculates Haversine delivery distance and checks store delivery radius eligibility.
 */
export function handleCalculateDistance(payload: unknown): ApiResponse {
  if (!payload || typeof payload !== 'object') {
    return {
      status: 400,
      body: { error: 'Request body must be a JSON object.' },
    };
  }

  const data = payload as Record<string, unknown>;
  if (!isValidLatLng(data.origin) || !isValidLatLng(data.destination)) {
    return {
      status: 400,
      body: {
        error:
          'Valid origin and destination coordinates ({ lat, lng }) are required.',
      },
    };
  }

  const maxRadiusKm = data.maxRadiusKm;
  if (
    maxRadiusKm !== undefined &&
    (typeof maxRadiusKm !== 'number' || !Number.isFinite(maxRadiusKm) || maxRadiusKm <= 0)
  ) {
    return {
      status: 400,
      body: { error: 'maxRadiusKm must be a positive number when provided.' },
    };
  }

  const distanceKm = calculateDistanceKm(data.origin, data.destination);
  const label = formatDistanceLabel(distanceKm);
  const withinRadius =
    typeof maxRadiusKm === 'number' ? distanceKm <= maxRadiusKm : null;

  return {
    status: 200,
    body: {
      distanceKm,
      label,
      withinRadius,
    },
  };
}

/**
 * POST /api/stores/status
 * Evaluates whether a HunGrab store is currently open using approval, manual override, and schedule rules.
 */
export function handleStoreStatus(payload: unknown): ApiResponse {
  if (!payload || typeof payload !== 'object') {
    return {
      status: 400,
      body: { error: 'Request body must be a JSON object.' },
    };
  }

  const data = payload as Record<string, unknown>;
  if (
    typeof data.approval_status !== 'string' ||
    typeof data.store_status !== 'string'
  ) {
    return {
      status: 400,
      body: {
        error: 'approval_status and store_status strings are required.',
      },
    };
  }

  const business = {
    approval_status: data.approval_status,
    store_status: data.store_status,
    manual_override_closed: Boolean(data.manual_override_closed),
    operating_days: Array.isArray(data.operating_days)
      ? data.operating_days.filter((d): d is string => typeof d === 'string')
      : [],
    opening_time:
      typeof data.opening_time === 'string' ? data.opening_time : '08:00:00',
    closing_time:
      typeof data.closing_time === 'string' ? data.closing_time : '21:00:00',
  } as Business;

  const result = evaluateStoreOpenStatus(business);
  return {
    status: 200,
    body: result,
  };
}

interface QuoteItemInput {
  name?: unknown;
  unitPrice?: unknown;
  quantity?: unknown;
  optionsDelta?: unknown;
}

const VALID_ORDER_TYPES: OrderType[] = ['delivery', 'pickup', 'reservation'];

/**
 * POST /api/orders/quote
 * Computes a validated order subtotal, delivery fee, discount, and total for HunGrab checkout.
 */
export function handleOrderQuote(payload: unknown): ApiResponse {
  if (!payload || typeof payload !== 'object') {
    return {
      status: 400,
      body: { error: 'Request body must be a JSON object.' },
    };
  }

  const data = payload as Record<string, unknown>;
  const orderType = data.orderType;
  if (
    typeof orderType !== 'string' ||
    !VALID_ORDER_TYPES.includes(orderType as OrderType)
  ) {
    return {
      status: 400,
      body: {
        error: 'orderType must be one of: delivery, pickup, reservation.',
      },
    };
  }

  if (!Array.isArray(data.items) || data.items.length === 0) {
    return {
      status: 400,
      body: { error: 'items must be a non-empty array.' },
    };
  }

  let subtotal = 0;
  let itemCount = 0;

  for (const rawItem of data.items as QuoteItemInput[]) {
    if (!rawItem || typeof rawItem !== 'object') {
      return { status: 400, body: { error: 'Each item must be an object.' } };
    }
    const unitPrice = rawItem.unitPrice;
    const quantity = rawItem.quantity;
    const optionsDelta = rawItem.optionsDelta ?? 0;

    if (
      typeof unitPrice !== 'number' ||
      !Number.isFinite(unitPrice) ||
      unitPrice < 0 ||
      typeof quantity !== 'number' ||
      !Number.isInteger(quantity) ||
      quantity <= 0 ||
      typeof optionsDelta !== 'number' ||
      !Number.isFinite(optionsDelta) ||
      optionsDelta < 0
    ) {
      return {
        status: 400,
        body: {
          error:
            'Each item requires non-negative unitPrice, positive integer quantity, and optional non-negative optionsDelta.',
        },
      };
    }

    subtotal += (unitPrice + optionsDelta) * quantity;
    itemCount += quantity;
  }

  subtotal = Math.round(subtotal * 100) / 100;

  const rawDeliveryFee = data.deliveryFee ?? 0;
  const rawDiscount = data.promoDiscount ?? 0;
  if (
    typeof rawDeliveryFee !== 'number' ||
    !Number.isFinite(rawDeliveryFee) ||
    rawDeliveryFee < 0 ||
    typeof rawDiscount !== 'number' ||
    !Number.isFinite(rawDiscount) ||
    rawDiscount < 0
  ) {
    return {
      status: 400,
      body: {
        error: 'deliveryFee and promoDiscount must be non-negative numbers.',
      },
    };
  }

  let distanceKm: number | null = null;
  if (data.customerCoords !== undefined || data.storeCoords !== undefined) {
    if (!isValidLatLng(data.customerCoords) || !isValidLatLng(data.storeCoords)) {
      return {
        status: 400,
        body: {
          error:
            'Both customerCoords and storeCoords must be valid { lat, lng } objects when either is provided.',
        },
      };
    }
    distanceKm = calculateDistanceKm(data.storeCoords, data.customerCoords);

    if (
      orderType === 'delivery' &&
      typeof data.deliveryRadiusKm === 'number' &&
      Number.isFinite(data.deliveryRadiusKm) &&
      distanceKm > data.deliveryRadiusKm
    ) {
      return {
        status: 422,
        body: {
          error: `Customer location (${formatDistanceLabel(distanceKm)}) is outside the store's ${data.deliveryRadiusKm} km delivery radius.`,
          distanceKm,
          deliveryRadiusKm: data.deliveryRadiusKm,
        },
      };
    }
  }

  const deliveryFee =
    orderType === 'delivery' ? Math.round(rawDeliveryFee * 100) / 100 : 0;
  const discount = Math.min(subtotal, Math.round(rawDiscount * 100) / 100);
  const total = Math.round((subtotal - discount + deliveryFee) * 100) / 100;

  return {
    status: 200,
    body: {
      orderType,
      itemCount,
      subtotal,
      deliveryFee,
      discount,
      total,
      formattedTotal: formatCurrency(total),
      distanceKm,
    },
  };
}
