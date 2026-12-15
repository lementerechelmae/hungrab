import {
  Calendar,
  Mail,
  MapPin,
  Navigation,
  Phone,
  ShieldCheck,
  Star,
  Store,
  User,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import type { Business, Profile } from '../../types/database';
import type { DeliveryRouteInfo } from './DeliveryRouteModal';
import { StoreStatusBadge } from './StatusBadge';
import { UserAvatar } from './UserAvatar';
import type { ViewerImageItem } from './ImageViewerModal';

export interface UserProfileContextInfo {
  businessId?: string;
  storeSlug?: string;
  storeName?: string | null;
  storeLat?: number | null;
  storeLng?: number | null;
  fallbackName?: string;
  fallbackAvatar?: string | null;
  fallbackRole?: string;
  orderNumber?: string;
  deliveryContact?: string | null;
  deliveryAddress?: string | null;
  deliveryInstructions?: string | null;
  deliveryLat?: number | null;
  deliveryLng?: number | null;
}

interface UserProfileModalProps {
  open: boolean;
  userId: string | null;
  context?: UserProfileContextInfo;
  onClose: () => void;
  onViewImages: (images: ViewerImageItem[], index?: number) => void;
  onOpenDeliveryRoute?: (route: DeliveryRouteInfo) => void;
}

export function UserProfileModal({
  open,
  userId,
  context,
  onClose,
  onViewImages,
  onOpenDeliveryRoute,
}: UserProfileModalProps) {
  const navigate = useNavigate();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [business, setBusiness] = useState<Business | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!open || !userId) return;
    let cancelled = false;
    setReady(false);

    (async () => {
      const [{ data: prof }, bizRes] = await Promise.all([
        supabase
          .from('profiles')
          .select('id, full_name, email, mobile_number, role, avatar_url, status, default_location_label, created_at')
          .eq('id', userId)
          .maybeSingle(),
        context?.businessId
          ? supabase.from('businesses').select('*').eq('id', context.businessId).maybeSingle()
          : supabase.from('businesses').select('*').eq('owner_id', userId).maybeSingle(),
      ]);

      if (!cancelled) {
        setProfile((prof as Profile | null) ?? null);
        setBusiness((bizRes.data as Business | null) ?? null);
        setReady(true);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [context?.businessId, open, userId]);

  if (!open || !userId) return null;

  const displayName = profile?.full_name || context?.fallbackName || 'HunGrab User';
  const displayAvatar = profile?.avatar_url ?? context?.fallbackAvatar ?? null;
  const displayRole = profile?.role || context?.fallbackRole || (business ? 'seller' : 'customer');
  const displayPhone = context?.deliveryContact || profile?.mobile_number || business?.contact_phone;
  const displayEmail = profile?.email || business?.contact_email;

  return createPortal(
    <div
      className="fixed inset-0 z-[105] flex items-end sm:items-center justify-center bg-[#1C1917]/60 backdrop-blur-xs sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl bg-white border border-[#E7E5E4] hg-warm-shadow overflow-hidden max-h-[90vh] overflow-y-auto pb-safe"
      >
        {/* Top Banner */}
        <div className="relative h-28 bg-[#1C1917] overflow-hidden">
          {business?.cover_url && (
            <img
              src={business.cover_url}
              alt={business.name}
              onClick={() =>
                onViewImages([{ url: business.cover_url!, caption: `${business.name} Cover` }])
              }
              className="h-full w-full object-cover opacity-55 cursor-pointer hover:opacity-75 transition"
            />
          )}
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#1C1917] via-[#1C1917]/40 to-transparent" />
          <button
            type="button"
            onClick={onClose}
            className="absolute top-3 right-3 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full bg-black/50 text-white hover:bg-black/75 cursor-pointer transition"
            aria-label="Close profile"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="px-6 pb-6 -mt-10 relative z-10 space-y-5">
          {/* Avatar + Identity */}
          <div className="flex items-end justify-between gap-4">
            <div className="flex items-end gap-3.5 min-w-0">
              <button
                type="button"
                onClick={() => {
                  if (displayAvatar) {
                    onViewImages([{ url: displayAvatar, caption: displayName }]);
                  }
                }}
                className={`rounded-full border-4 border-white shadow-lg bg-white shrink-0 ${
                  displayAvatar ? 'cursor-pointer hover:scale-105 transition' : ''
                }`}
                title={displayAvatar ? 'Click to view full photo' : undefined}
              >
                <UserAvatar avatarUrl={displayAvatar} fullName={displayName} size="lg" />
              </button>
              <div className="min-w-0 pb-1">
                <span className="inline-flex items-center gap-1 rounded-full bg-[#FFF4ED] border border-[#FF6B00]/25 px-2.5 py-0.5 text-[10px] font-extrabold uppercase text-[#FF6B00]">
                  {displayRole === 'seller' ? (
                    <Store className="h-3 w-3" />
                  ) : displayRole === 'admin' ? (
                    <ShieldCheck className="h-3 w-3" />
                  ) : (
                    <User className="h-3 w-3" />
                  )}
                  {displayRole === 'seller' ? 'Verified Seller' : displayRole}
                </span>
                <h2 className="mt-1 text-xl font-display font-extrabold text-[#1C1917] truncate">
                  {displayName}
                </h2>
              </div>
            </div>
          </div>

          {/* Contact & Account Details */}
          <div className="rounded-2xl bg-[#FCFBF9] border border-[#E7E5E4] p-4 space-y-2.5 text-xs">
            {displayPhone && (
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[#6B7280] font-semibold">
                  <Phone className="h-3.5 w-3.5 text-[#FF6B00]" />
                  Contact No.
                </span>
                <a
                  href={`tel:${displayPhone}`}
                  className="font-bold text-[#1C1917] hover:text-[#FF6B00] hover:underline"
                >
                  {displayPhone}
                </a>
              </div>
            )}

            {displayEmail && (
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[#6B7280] font-semibold">
                  <Mail className="h-3.5 w-3.5 text-[#FF6B00]" />
                  Email
                </span>
                <span className="font-semibold text-[#1C1917] truncate max-w-[240px]">
                  {displayEmail}
                </span>
              </div>
            )}

            {profile?.default_location_label && (
              <div className="flex items-start justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[#6B7280] font-semibold shrink-0">
                  <MapPin className="h-3.5 w-3.5 text-[#FF6B00]" />
                  Area
                </span>
                <span className="font-semibold text-[#1C1917] text-right">
                  {profile.default_location_label}
                </span>
              </div>
            )}

            {profile?.created_at && (
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[#6B7280] font-semibold">
                  <Calendar className="h-3.5 w-3.5 text-[#FF6B00]" />
                  Joined
                </span>
                <span className="font-semibold text-[#1C1917]">
                  {new Date(profile.created_at).toLocaleDateString()}
                </span>
              </div>
            )}

            {ready && !displayPhone && !displayEmail && !profile?.default_location_label && (
              <p className="text-[#6B7280]">
                Account verified on HunGrab. Direct contact details become visible after placing or receiving an order.
              </p>
            )}
          </div>

          {/* Order Delivery Information (Shown to Seller when viewing Customer from Store Order) */}
          {(context?.orderNumber || context?.deliveryAddress || context?.deliveryInstructions) && (
            <div className="rounded-2xl bg-[#FFF4ED]/70 border border-[#FF6B00]/25 p-4 space-y-2 text-xs">
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#FF6B00]">
                Delivery Details {context.orderNumber ? `(${context.orderNumber})` : ''}
              </p>
              {context.deliveryAddress && (
                <p className="text-[#1C1917] font-semibold">
                  <span className="text-[#6B7280] font-medium">Address: </span>
                  {context.deliveryAddress}
                </p>
              )}
              {context.deliveryInstructions && (
                <p className="text-[#1C1917]">
                  <span className="text-[#6B7280] font-medium">Notes / Landmark: </span>
                  {context.deliveryInstructions}
                </p>
              )}
              {context.deliveryLat != null && context.deliveryLng != null && onOpenDeliveryRoute && (
                <button
                  type="button"
                  onClick={() =>
                    onOpenDeliveryRoute({
                      orderNumber: context.orderNumber,
                      storeName: context.storeName,
                      storeLat: context.storeLat,
                      storeLng: context.storeLng,
                      customerName: profile?.full_name || context.fallbackName,
                      deliveryAddress: context.deliveryAddress,
                      deliveryInstructions: context.deliveryInstructions,
                      deliveryLat: context.deliveryLat!,
                      deliveryLng: context.deliveryLng!,
                    })
                  }
                  className="inline-flex items-center gap-1.5 font-bold text-[#FF6B00] hover:underline cursor-pointer"
                >
                  <Navigation className="h-3.5 w-3.5" />
                  Open Delivery Pin on Map &rarr;
                </button>
              )}
            </div>
          )}

          {/* Seller's Shop Card + Direct "View Shop" Link */}
          {business && (
            <div className="rounded-2xl border border-[#E7E5E4] bg-white p-4 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <img
                    src={business.logo_url || 'https://placehold.co/96x96?text=Shop'}
                    alt={business.name}
                    onClick={() => {
                      if (business.logo_url) {
                        onViewImages([{ url: business.logo_url, caption: `${business.name} Logo` }]);
                      }
                    }}
                    className="h-12 w-12 rounded-xl object-cover border border-[#E7E5E4] shrink-0 cursor-pointer hover:scale-105 transition"
                  />
                  <div className="min-w-0">
                    <h3 className="text-sm font-display font-extrabold text-[#1C1917] truncate">
                      {business.name}
                    </h3>
                    <p className="text-[11px] text-[#6B7280] truncate">
                      {business.address_line}, {business.city_municipality}
                    </p>
                  </div>
                </div>
                <StoreStatusBadge status={business.store_status} />
              </div>

              {business.total_reviews > 0 && (
                <p className="inline-flex items-center gap-1 text-xs font-bold text-[#1C1917]">
                  <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                  {Number(business.average_rating).toFixed(1)} ({business.total_reviews} reviews)
                </p>
              )}

              {(business.slug || context?.storeSlug) && (
                <button
                  type="button"
                  onClick={() => {
                    const slug = business.slug || context?.storeSlug;
                    onClose();
                    if (slug) navigate(`/store/${slug}`);
                  }}
                  className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#FF6B00] hover:bg-[#E55D00] py-2.5 text-xs font-bold text-white cursor-pointer transition shadow-md shadow-[#FF6B00]/20"
                >
                  <Store className="h-4 w-4" />
                  View Shop &amp; Menu
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
