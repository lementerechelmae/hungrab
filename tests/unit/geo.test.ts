import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  calculateDistanceKm,
  evaluateStoreOpenStatus,
  formatCurrency,
  formatDistanceLabel,
  formatTime12h,
  normalizeImageMimeType,
  validateImageFile,
} from '../../src/lib/geo';
import type { Business } from '../../src/types/database';

function makeBusiness(overrides: Partial<Business> = {}): Business {
  return {
    id: 'biz-1',
    owner_id: 'owner-1',
    name: 'Test Kitchen',
    slug: 'test-kitchen',
    description: 'Fresh local meals',
    logo_url: null,
    cover_url: null,
    contact_email: 'kitchen@example.com',
    contact_phone: '09171234567',
    address_line: '123 Main St',
    barangay: 'Central',
    city_municipality: 'Mati City',
    province: 'Davao Oriental',
    latitude: 6.9551,
    longitude: 126.2166,
    operating_days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
    opening_time: '08:00:00',
    closing_time: '21:00:00',
    delivery_fee: 35,
    delivery_radius_km: 10,
    supports_delivery: true,
    supports_pickup: true,
    supports_reservation: true,
    allows_advance_order: true,
    max_reservation_guests: 10,
    approval_status: 'approved',
    rejection_reason: null,
    store_status: 'open',
    manual_override_closed: false,
    average_rating: 4.8,
    total_reviews: 12,
    reviewed_by: null,
    reviewed_at: null,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
    ...overrides,
  };
}

describe('geo & store business logic', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  describe('calculateDistanceKm', () => {
    it('returns 0 for identical coordinates', () => {
      const point = { lat: 6.9551, lng: 126.2166 };
      expect(calculateDistanceKm(point, point)).toBe(0);
    });

    it('computes symmetric Haversine distance between two coordinates', () => {
      const mati = { lat: 6.9551, lng: 126.2166 };
      const davao = { lat: 7.0731, lng: 125.6128 };
      const ab = calculateDistanceKm(mati, davao);
      const ba = calculateDistanceKm(davao, mati);

      expect(ab).toBe(ba);
      expect(ab).toBeGreaterThan(65);
      expect(ab).toBeLessThan(72);
    });
  });

  describe('formatDistanceLabel', () => {
    it('handles null, undefined, and NaN safely', () => {
      expect(formatDistanceLabel(null)).toBe('Distance unknown');
      expect(formatDistanceLabel(undefined)).toBe('Distance unknown');
      expect(formatDistanceLabel(Number.NaN)).toBe('Distance unknown');
    });

    it('formats sub-kilometer distances in meters with a 50m floor', () => {
      expect(formatDistanceLabel(0.01)).toBe('50 m away');
      expect(formatDistanceLabel(0.45)).toBe('450 m away');
    });

    it('formats distances >= 1 km with one decimal place', () => {
      expect(formatDistanceLabel(1)).toBe('1.0 km away');
      expect(formatDistanceLabel(3.46)).toBe('3.5 km away');
    });
  });

  describe('evaluateStoreOpenStatus', () => {
    it('rejects stores that are not approved or manually closed/suspended', () => {
      expect(
        evaluateStoreOpenStatus(makeBusiness({ approval_status: 'pending' }))
      ).toEqual({ isOpen: false, reason: 'Store is pending' });

      expect(
        evaluateStoreOpenStatus(makeBusiness({ store_status: 'suspended' }))
      ).toEqual({ isOpen: false, reason: 'Suspended by administrator' });

      expect(
        evaluateStoreOpenStatus(makeBusiness({ store_status: 'temporarily_hidden' }))
      ).toEqual({ isOpen: false, reason: 'Temporarily hidden by seller' });

      expect(
        evaluateStoreOpenStatus(makeBusiness({ manual_override_closed: true }))
      ).toEqual({ isOpen: false, reason: 'Closed manually by seller' });
    });

    it('marks store open when within operating day and hours', () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date(2026, 5, 10, 12, 30, 0)); // Wed 12:30 PM local

      const status = evaluateStoreOpenStatus(
        makeBusiness({
          operating_days: ['Wed'],
          opening_time: '08:00:00',
          closing_time: '20:00:00',
        })
      );
      expect(status).toEqual({ isOpen: true, reason: 'Open now' });
    });

    it('marks store closed on non-operating days and outside hours', () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date(2026, 5, 10, 22, 0, 0)); // Wed 10:00 PM local

      expect(
        evaluateStoreOpenStatus(
          makeBusiness({ operating_days: ['Mon', 'Tue'] })
        )
      ).toEqual({ isOpen: false, reason: 'Closed on Wed' });

      expect(
        evaluateStoreOpenStatus(
          makeBusiness({
            operating_days: ['Wed'],
            opening_time: '08:00:00',
            closing_time: '20:00:00',
          })
        )
      ).toEqual({ isOpen: false, reason: 'Opens 8:00 AM - 8:00 PM' });
    });

    it('supports overnight operating hours correctly', () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date(2026, 5, 10, 1, 15, 0)); // 1:15 AM

      const openOvernight = evaluateStoreOpenStatus(
        makeBusiness({
          opening_time: '18:00:00',
          closing_time: '02:00:00',
        })
      );
      expect(openOvernight).toEqual({ isOpen: true, reason: 'Open now' });
    });
  });

  describe('formatting & image validation helpers', () => {
    it('formats 12-hour time and Philippine Peso currency', () => {
      expect(formatTime12h('00:05:00')).toBe('12:05 AM');
      expect(formatTime12h('13:30:00')).toBe('1:30 PM');
      expect(formatCurrency(1250.5)).toContain('1,250.50');
    });

    it('validates image file types and 5 MB limit', () => {
      const validFile = new File([new Uint8Array(1024)], 'dish.jpg', {
        type: 'image/jpg',
      });
      expect(normalizeImageMimeType(validFile)).toBe('image/jpeg');
      expect(validateImageFile(validFile)).toBeNull();

      const badExt = new File([new Uint8Array(100)], 'malware.exe', {
        type: 'application/octet-stream',
      });
      expect(validateImageFile(badExt)).toContain('unsupported format');

      const oversized = new File(
        [new Uint8Array(5 * 1024 * 1024 + 1)],
        'huge.png',
        { type: 'image/png' }
      );
      expect(validateImageFile(oversized)).toContain('exceeds the 5 MB');
    });
  });
});
