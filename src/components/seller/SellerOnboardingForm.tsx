import { AlertOctagon, Clock, ImagePlus, LocateFixed, MapPin, RefreshCw, Store, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useMediaViewer } from '../../context/MediaViewerContext';
import { useSessionDraft } from '../../hooks/useSessionDraft';
import { deleteOwnStoreSafe } from '../../lib/account';
import {
  DEFAULT_MAP_CENTER,
  getCurrentGpsWithAddress,
  slugify,
  type LatLng,
  type StructuredAddress,
} from '../../lib/geo';
import { uploadImageToStorage } from '../../lib/storage';
import { supabase } from '../../lib/supabase';
import type { Business, Category } from '../../types/database';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { MapPinPicker } from '../common/MapPinPicker';

interface SellerOnboardingFormProps {
  existingBusiness?: Business | null;
  categories: Category[];
  onSaved: () => Promise<void> | void;
}

const ALL_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function SellerOnboardingForm({
  existingBusiness,
  categories,
  onSaved,
}: SellerOnboardingFormProps) {
  const { user, profile } = useAuth();
  const { openSingleImage } = useMediaViewer();
  const isEditing = Boolean(existingBusiness);

  const draftKey = existingBusiness?.id ? `biz_edit_${existingBusiness.id}` : 'biz_onboarding_new';
  const [name, setName, clearNameDraft] = useSessionDraft(`${draftKey}_name`, existingBusiness?.name ?? '');
  const [description, setDescription, clearDescDraft] = useSessionDraft(
    `${draftKey}_desc`,
    existingBusiness?.description ?? ''
  );
  const [contactPhone, setContactPhone] = useSessionDraft(
    `${draftKey}_phone`,
    existingBusiness?.contact_phone ?? profile?.mobile_number ?? ''
  );
  const [contactEmail, setContactEmail] = useSessionDraft(
    `${draftKey}_email`,
    existingBusiness?.contact_email ?? profile?.email ?? ''
  );
  const [addressLine, setAddressLine, clearAddrDraft] = useSessionDraft(
    `${draftKey}_addr`,
    existingBusiness?.address_line ?? ''
  );
  const [barangay, setBarangay] = useSessionDraft(
    `${draftKey}_brgy`,
    existingBusiness?.barangay ?? ''
  );
  const [city, setCity] = useSessionDraft(
    `${draftKey}_city`,
    existingBusiness?.city_municipality ?? ''
  );
  const [province, setProvince] = useSessionDraft(
    `${draftKey}_prov`,
    existingBusiness?.province ?? ''
  );
  const [coords, setCoords] = useState<LatLng>(
    existingBusiness
      ? { lat: existingBusiness.latitude, lng: existingBusiness.longitude }
      : profile?.default_lat && profile?.default_lng
        ? { lat: profile.default_lat, lng: profile.default_lng }
        : DEFAULT_MAP_CENTER
  );

  const [operatingDays, setOperatingDays] = useState<string[]>(
    existingBusiness?.operating_days ?? ALL_DAYS
  );
  const [openingTime, setOpeningTime] = useState(
    (existingBusiness?.opening_time ?? '09:00:00').slice(0, 5)
  );
  const [closingTime, setClosingTime] = useState(
    (existingBusiness?.closing_time ?? '21:00:00').slice(0, 5)
  );
  const [deliveryFee, setDeliveryFee] = useState(
    String(existingBusiness?.delivery_fee ?? 35)
  );
  const [deliveryRadiusKm, setDeliveryRadiusKm] = useState(
    String(existingBusiness?.delivery_radius_km ?? 15)
  );
  const [supportsDelivery, setSupportsDelivery] = useState(
    existingBusiness?.supports_delivery ?? true
  );
  const [supportsPickup, setSupportsPickup] = useState(
    existingBusiness?.supports_pickup ?? true
  );
  const [supportsReservation, setSupportsReservation] = useState(
    existingBusiness?.supports_reservation ?? true
  );
  const [allowsAdvanceOrder, setAllowsAdvanceOrder] = useState(
    existingBusiness?.allows_advance_order ?? true
  );
  const [maxGuests, setMaxGuests] = useState(
    String(existingBusiness?.max_reservation_guests ?? 30)
  );

  const [selectedCategoryIds, setSelectedCategoryIds] = useState<string[]>([]);
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [logoPreview, setLogoPreview] = useState<string | null>(
    existingBusiness?.logo_url ?? null
  );
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverPreview, setCoverPreview] = useState<string | null>(
    existingBusiness?.cover_url ?? null
  );

  const [mapExpanded, setMapExpanded] = useState(true);
  const [locatingGps, setLocatingGps] = useState(false);
  const busyRef = useRef(false);
  const [appealNote, setAppealNote] = useSessionDraft(`${draftKey}_appeal`, '');
  const [deleteStoreOpen, setDeleteStoreOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (!existingBusiness) return;
    supabase
      .from('business_categories')
      .select('category_id')
      .eq('business_id', existingBusiness.id)
      .then(({ data }) => {
        if (data) setSelectedCategoryIds(data.map((d) => d.category_id));
      });
  }, [existingBusiness]);

  const toggleDay = (day: string) => {
    setOperatingDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]
    );
  };

  const toggleCategory = (catId: string) => {
    setSelectedCategoryIds((prev) =>
      prev.includes(catId) ? prev.filter((id) => id !== catId) : [...prev, catId]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setError(null);
    setSuccess(null);

    if (!name.trim() || !description.trim() || !addressLine.trim() || !city.trim() || !province.trim()) {
      setError('Please complete your business name, description, and full address.');
      return;
    }
    if (selectedCategoryIds.length === 0) {
      setError('Select at least one business category.');
      return;
    }
    if (operatingDays.length === 0) {
      setError('Select at least one operating day.');
      return;
    }

    if (busyRef.current) return;
    busyRef.current = true;
    try {
      let logoUrl = existingBusiness?.logo_url ?? null;
      let coverUrl = existingBusiness?.cover_url ?? null;

      if (logoFile) {
        const up = await uploadImageToStorage('business-images', user.id, logoFile, 'logos');
        logoUrl = up.publicUrl;
      }
      if (coverFile) {
        const up = await uploadImageToStorage('business-images', user.id, coverFile, 'covers');
        coverUrl = up.publicUrl;
      }

      const payload = {
        name: name.trim(),
        description: description.trim(),
        contact_phone: contactPhone.trim(),
        contact_email: contactEmail.trim() || null,
        address_line: addressLine.trim(),
        barangay: barangay.trim() || null,
        city_municipality: city.trim(),
        province: province.trim(),
        latitude: coords.lat,
        longitude: coords.lng,
        operating_days: operatingDays,
        opening_time: `${openingTime}:00`,
        closing_time: `${closingTime}:00`,
        delivery_fee: Number(deliveryFee || 0),
        delivery_radius_km: Number(deliveryRadiusKm || 15),
        supports_delivery: supportsDelivery,
        supports_pickup: supportsPickup,
        supports_reservation: supportsReservation,
        allows_advance_order: allowsAdvanceOrder,
        max_reservation_guests: Number(maxGuests || 30),
        logo_url: logoUrl,
        cover_url: coverUrl,
      };

      let businessId = existingBusiness?.id;

      const isResubmitting =
        existingBusiness?.approval_status === 'rejected' ||
        existingBusiness?.approval_status === 'suspended';

      if (isEditing && businessId) {
        const updateData = isResubmitting
          ? {
              ...payload,
              approval_status: 'pending' as const,
              store_status: 'open' as const,
              rejection_reason: appealNote.trim()
                ? `Re-registration appeal: ${appealNote.trim()}`
                : existingBusiness?.rejection_reason ?? null,
            }
          : payload;
        const { error: upErr } = await supabase
          .from('businesses')
          .update(updateData)
          .eq('id', businessId);
        if (upErr) throw new Error(upErr.message);
      } else {
        const { data: created, error: insErr } = await supabase
          .from('businesses')
          .insert({
            ...payload,
            owner_id: user.id,
            slug: slugify(name),
            approval_status: 'pending',
            store_status: 'open',
          })
          .select('id')
          .single();

        if (insErr) throw new Error(insErr.message);
        businessId = created.id;
      }

      if (businessId) {
        await supabase.from('business_categories').delete().eq('business_id', businessId);
        const catRows = selectedCategoryIds.map((catId) => ({
          business_id: businessId,
          category_id: catId,
        }));
        const { error: catErr } = await supabase.from('business_categories').insert(catRows);
        if (catErr) throw new Error(catErr.message);
      }

      setSuccess(
        isEditing
          ? existingBusiness?.approval_status === 'rejected' ||
            existingBusiness?.approval_status === 'suspended'
            ? 'Store re-registration request submitted! Waiting for administrator review.'
            : 'Business profile updated successfully!'
          : 'Business application submitted! Waiting for administrator approval.'
      );
      setAppealNote('');
      clearNameDraft();
      clearDescDraft();
      clearAddrDraft();
      await onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save business information.');
    } finally {
      busyRef.current = false;
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-3xl bg-white border border-[#E7E5E4] p-6 sm:p-8 hg-warm-shadow space-y-6"
    >
      <div className="border-b border-[#E7E5E4] pb-4">
        <div className="inline-flex items-center gap-2 text-xs font-bold text-[#FF6B00] uppercase tracking-wider">
          <Store className="h-4 w-4" />
          {isEditing ? 'Business Profile & Store Settings' : 'Grow Your Business with HunGrab'}
        </div>
        <h2 className="mt-1 text-xl font-display font-extrabold text-[#1C1917]">
          {isEditing ? 'Manage Store Details' : 'Seller Registration & Store Setup'}
        </h2>
        <p className="text-xs text-[#6B7280] mt-0.5">
          Pin your exact shop location on the map so nearby customers within range can find and order from you.
        </p>
      </div>

      {error && (
        <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-xs font-medium text-red-700">
          {error}
        </div>
      )}
      {success && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs font-medium text-emerald-700">
          {success}
        </div>
      )}

      {/* Basic Info */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-semibold text-[#1C1917] mb-1">
            Business Name *
          </label>
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g., Food Paradise Grill & Cafe"
            className="w-full rounded-xl border border-[#E7E5E4] px-3.5 py-2.5 min-h-[44px] text-sm focus:border-[#FF6B00] focus:outline-none"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-[#1C1917] mb-1">
            Business Contact Phone *
          </label>
          <input
            type="tel"
            required
            value={contactPhone}
            onChange={(e) => setContactPhone(e.target.value)}
            placeholder="09171234567"
            className="w-full rounded-xl border border-[#E7E5E4] px-3.5 py-2.5 min-h-[44px] text-sm focus:border-[#FF6B00] focus:outline-none"
          />
        </div>
      </div>

      <div>
        <label className="block text-xs font-semibold text-[#1C1917] mb-1">
          Business Description *
        </label>
        <textarea
          required
          rows={3}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Tell customers about your specialty dishes, drinks, and story..."
          className="w-full rounded-xl border border-[#E7E5E4] px-3.5 py-2.5 min-h-[44px] text-sm focus:border-[#FF6B00] focus:outline-none"
        />
      </div>

      {/* Categories M:N */}
      <div>
        <label className="block text-xs font-semibold text-[#1C1917] mb-2">
          Select Business Categories (Choose 1 or more) *
        </label>
        <div className="flex flex-wrap gap-2">
          {categories
            .filter((c) => c.scope === 'business' || c.scope === 'both')
            .map((cat) => {
              const checked = selectedCategoryIds.includes(cat.id);
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => toggleCategory(cat.id)}
                  className={`min-h-[38px] rounded-xl px-3 py-1.5 text-xs font-semibold border transition cursor-pointer ${
                    checked
                      ? 'bg-[#FF6B00] text-white border-[#FF6B00]'
                      : 'bg-[#FCFBF9] text-[#1C1917] border-[#E7E5E4] hover:border-[#FF6B00]'
                  }`}
                >
                  {cat.name}
                </button>
              );
            })}
        </div>
      </div>

      {/* Operating Hours & Days */}
      <div className="rounded-2xl bg-[#FCFBF9] border border-[#E7E5E4] p-4 space-y-4">
        <div className="flex items-center gap-2 text-xs font-bold text-[#1C1917]">
          <Clock className="h-4 w-4 text-[#FF6B00]" />
          Operating Schedule &amp; Fulfillment Options
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
          <div>
            <label className="block text-[11px] font-semibold text-[#6B7280] mb-1">
              Opening Time
            </label>
            <input
              type="time"
              value={openingTime}
              onChange={(e) => setOpeningTime(e.target.value)}
              className="w-full rounded-xl border border-[#E7E5E4] bg-white px-3 py-2 min-h-[40px] text-sm"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-[#6B7280] mb-1">
              Closing Time
            </label>
            <input
              type="time"
              value={closingTime}
              onChange={(e) => setClosingTime(e.target.value)}
              className="w-full rounded-xl border border-[#E7E5E4] bg-white px-3 py-2 min-h-[40px] text-sm"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-[#6B7280] mb-1">
              Delivery Fee (₱)
            </label>
            <input
              type="number"
              min={0}
              step="1"
              value={deliveryFee}
              onChange={(e) => setDeliveryFee(e.target.value)}
              className="w-full rounded-xl border border-[#E7E5E4] bg-white px-3 py-2 min-h-[40px] text-sm"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-[#6B7280] mb-1">
              Max Delivery Radius (km)
            </label>
            <input
              type="number"
              min={1}
              max={100}
              value={deliveryRadiusKm}
              onChange={(e) => setDeliveryRadiusKm(e.target.value)}
              className="w-full rounded-xl border border-[#E7E5E4] bg-white px-3 py-2 min-h-[40px] text-sm"
            />
          </div>
        </div>

        <div>
          <span className="block text-[11px] font-semibold text-[#6B7280] mb-1.5">
            Open Days
          </span>
          <div className="flex flex-wrap gap-1.5">
            {ALL_DAYS.map((day) => (
              <button
                key={day}
                type="button"
                onClick={() => toggleDay(day)}
                className={`min-h-[38px] rounded-lg px-2.5 py-1 text-xs font-bold cursor-pointer transition ${
                  operatingDays.includes(day)
                    ? 'bg-[#1C1917] text-white'
                    : 'bg-white border border-[#E7E5E4] text-[#6B7280]'
                }`}
              >
                {day}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap gap-4 pt-1 text-xs font-semibold text-[#1C1917]">
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={supportsDelivery}
              onChange={(e) => setSupportsDelivery(e.target.checked)}
              className="accent-[#FF6B00]"
            />
            Cash on Delivery
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={supportsPickup}
              onChange={(e) => setSupportsPickup(e.target.checked)}
              className="accent-[#FF6B00]"
            />
            Store Pickup
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={supportsReservation}
              onChange={(e) => setSupportsReservation(e.target.checked)}
              className="accent-[#FF6B00]"
            />
            Dine-in Reservations
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={allowsAdvanceOrder}
              onChange={(e) => setAllowsAdvanceOrder(e.target.checked)}
              className="accent-[#FF6B00]"
            />
            Accept Scheduled Advance Orders
          </label>
          {supportsReservation && (
            <label className="inline-flex items-center gap-2">
              Max Guests:
              <input
                type="number"
                min={1}
                max={100}
                value={maxGuests}
                onChange={(e) => setMaxGuests(e.target.value)}
                className="w-16 rounded-lg border border-[#E7E5E4] bg-white px-2 py-1 text-xs"
              />
            </label>
          )}
        </div>
      </div>

      {/* Address & Map Pin */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-bold text-[#1C1917] flex items-center gap-1.5">
            <MapPin className="h-4 w-4 text-[#FF6B00]" />
            Business Address &amp; Shop Map Pin *
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={locatingGps}
              onClick={async () => {
                setError(null);
                setLocatingGps(true);
                try {
                  const res = await getCurrentGpsWithAddress();
                  setCoords(res.coords);
                  if (res.address) {
                    const p = res.address;
                    if (p.street || p.houseBuilding) {
                      setAddressLine([p.houseBuilding, p.street].filter(Boolean).join(' '));
                    } else if (p.completeAddress) {
                      setAddressLine(p.completeAddress.split(',').slice(0, 2).join(', '));
                    }
                    if (p.barangay) setBarangay(p.barangay);
                    if (p.city) setCity(p.city);
                    if (p.province) setProvince(p.province);
                  }
                } catch (err) {
                  setError(err instanceof Error ? err.message : 'Unable to get GPS location.');
                } finally {
                  setLocatingGps(false);
                }
              }}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-[#FFF4ED] border border-[#FF6B00]/25 px-3 py-1.5 text-xs font-bold text-[#FF6B00] hover:bg-[#FF6B00]/15 cursor-pointer"
            >
              <LocateFixed className={`h-3.5 w-3.5 ${locatingGps ? 'animate-spin' : ''}`} />
              {locatingGps ? 'Locating...' : 'Turn On Location (Auto-Fill)'}
            </button>
            <button
              type="button"
              onClick={() => setMapExpanded((v) => !v)}
              className="text-xs font-bold text-[#FF6B00] hover:underline cursor-pointer"
            >
              {mapExpanded ? 'Hide Map' : 'Open Map'}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <input
            type="text"
            required
            value={addressLine}
            onChange={(e) => setAddressLine(e.target.value)}
            placeholder="Building / Street Address *"
            className="rounded-xl border border-[#E7E5E4] px-3.5 py-2 min-h-[44px] text-sm"
          />
          <input
            type="text"
            value={barangay}
            onChange={(e) => setBarangay(e.target.value)}
            placeholder="Barangay"
            className="rounded-xl border border-[#E7E5E4] px-3.5 py-2 min-h-[44px] text-sm"
          />
          <input
            type="text"
            required
            value={city}
            onChange={(e) => setCity(e.target.value)}
            placeholder="City / Municipality *"
            className="rounded-xl border border-[#E7E5E4] px-3.5 py-2 min-h-[44px] text-sm"
          />
          <input
            type="text"
            required
            value={province}
            onChange={(e) => setProvince(e.target.value)}
            placeholder="Province *"
            className="rounded-xl border border-[#E7E5E4] px-3.5 py-2 min-h-[44px] text-sm"
          />
        </div>

        <input
          type="email"
          value={contactEmail}
          onChange={(e) => setContactEmail(e.target.value)}
          placeholder="Store Contact Email (Optional)"
          className="w-full rounded-xl border border-[#E7E5E4] px-3.5 py-2 min-h-[44px] text-sm"
        />

        {mapExpanded && (
          <MapPinPicker
            value={coords}
            pinLabel={name || 'Your Shop Location'}
            onChange={(c, resolved, parts?: StructuredAddress | null) => {
              setCoords(c);
              if (parts) {
                if (!addressLine && (parts.street || parts.houseBuilding)) {
                  setAddressLine([parts.houseBuilding, parts.street].filter(Boolean).join(' '));
                }
                if (parts.barangay && !barangay) setBarangay(parts.barangay);
                if (parts.city && !city) setCity(parts.city);
                if (parts.province && !province) setProvince(parts.province);
              } else if (resolved && !addressLine) {
                setAddressLine(resolved.split(',').slice(0, 2).join(', '));
              }
            }}
          />
        )}
      </div>

      {/* Store Photos */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <label className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[#E7E5E4] p-4 text-center hover:border-[#FF6B00] transition cursor-pointer bg-[#FCFBF9]">
          {logoPreview ? (
            <img
              src={logoPreview}
              alt="Logo preview"
              onClick={(e) => {
                e.preventDefault();
                openSingleImage(logoPreview, name || 'Business Logo');
              }}
              className="h-20 w-20 rounded-2xl object-cover mb-2 border border-[#E7E5E4] cursor-pointer hover:scale-105 transition"
            />
          ) : (
            <ImagePlus className="h-7 w-7 text-[#6B7280] mb-1.5" />
          )}
          <span className="text-xs font-bold text-[#1C1917]">Upload Business Logo</span>
          <span className="text-[11px] text-[#6B7280]">JPG, PNG, WebP (max 5MB)</span>
          <input
            type="file"
            accept="image/jpeg,image/jpg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) {
                setLogoFile(f);
                setLogoPreview(URL.createObjectURL(f));
              }
            }}
          />
        </label>

        <label className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[#E7E5E4] p-4 text-center hover:border-[#FF6B00] transition cursor-pointer bg-[#FCFBF9]">
          {coverPreview ? (
            <img
              src={coverPreview}
              alt="Cover preview"
              onClick={(e) => {
                e.preventDefault();
                openSingleImage(coverPreview, name || 'Store Cover Photo');
              }}
              className="h-20 w-full rounded-xl object-cover mb-2 border border-[#E7E5E4] cursor-pointer hover:opacity-90 transition"
            />
          ) : (
            <ImagePlus className="h-7 w-7 text-[#6B7280] mb-1.5" />
          )}
          <span className="text-xs font-bold text-[#1C1917]">Upload Store Cover Photo</span>
          <span className="text-[11px] text-[#6B7280]">Recommended landscape banner</span>
          <input
            type="file"
            accept="image/jpeg,image/jpg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) {
                setCoverFile(f);
                setCoverPreview(URL.createObjectURL(f));
              }
            }}
          />
        </label>
      </div>

      {(existingBusiness?.approval_status === 'rejected' ||
        existingBusiness?.approval_status === 'suspended') && (
        <div className="rounded-2xl bg-amber-50 border border-amber-300 p-4 space-y-2">
          <div className="flex items-center gap-2 text-amber-900 font-extrabold text-xs uppercase tracking-wide">
            <RefreshCw className="h-4 w-4 text-[#FF6B00]" />
            Store {existingBusiness.approval_status === 'suspended' ? 'Suspended' : 'Rejected'} — Request Re-Registration Again
          </div>
          {existingBusiness.rejection_reason && (
            <p className="text-xs text-amber-800">
              Previous Admin Note: <strong>{existingBusiness.rejection_reason}</strong>
            </p>
          )}
          <input
            type="text"
            value={appealNote}
            onChange={(e) => setAppealNote(e.target.value)}
            placeholder="Optional message to admin explaining updates made before re-review..."
            className="w-full rounded-xl border border-amber-300 bg-white px-3.5 py-2 min-h-[44px] text-xs focus:border-[#FF6B00] focus:outline-none"
          />
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#E7E5E4]">
        {isEditing ? (
          <button
            type="button"
            onClick={() => setDeleteStoreOpen(true)}
            className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 px-4 py-2.5 text-xs font-bold text-red-700 cursor-pointer transition"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Delete Store / Shop
          </button>
        ) : (
          <span />
        )}
        <button
          type="submit"
          className="min-h-[44px] rounded-xl bg-[#FF6B00] hover:bg-[#E55D00] px-6 py-3 text-sm font-bold text-white shadow-lg shadow-[#FF6B00]/20 transition cursor-pointer"
        >
          {isEditing
            ? existingBusiness?.approval_status === 'rejected' ||
              existingBusiness?.approval_status === 'suspended'
              ? 'Request Re-Registration Again'
              : 'Save Business Changes'
            : 'Register Business'}
        </button>
      </div>

      {isEditing && (
        <div className="rounded-2xl border border-red-200 bg-red-50/70 p-4 flex items-start gap-2.5 text-xs text-red-800">
          <AlertOctagon className="h-4 w-4 text-red-600 shrink-0 mt-0.5" />
          <p>
            Need a fresh start? Deleting your store removes your shop listing, menu items, and promos immediately while keeping your Seller account active so you can register a new store anytime.
          </p>
        </div>
      )}

      <ConfirmDialog
        open={deleteStoreOpen}
        title={`Delete Store "${existingBusiness?.name ?? ''}"?`}
        description="This permanently deletes your storefront, menu products, and store promos. Your seller account remains active so you can create a new shop anytime, while past transaction summaries stay anonymized."
        confirmLabel="Yes, Delete Store"
        onCancel={() => setDeleteStoreOpen(false)}
        onConfirm={async () => {
          setError(null);
          const { error: delErr } = await deleteOwnStoreSafe(user?.id);
          setDeleteStoreOpen(false);
          if (delErr) {
            setError(delErr);
            return;
          }
          clearNameDraft();
          clearDescDraft();
          clearAddrDraft();
          await onSaved();
        }}
      />
    </form>
  );
}
