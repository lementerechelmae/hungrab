import { LocateFixed, MapPin, Phone, ShieldCheck, Store, User } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FloatingFoodBackdrop } from '../../components/auth/FloatingFoodBackdrop';
import { HunGrabLogo } from '../../components/common/HunGrabLogo';
import { MapPinPicker } from '../../components/common/MapPinPicker';
import { Tilt4DCard } from '../../components/common/Tilt4DCard';
import { UserAvatar } from '../../components/common/UserAvatar';
import { useAuth } from '../../context/AuthContext';
import { useLocationPreference } from '../../context/LocationContext';
import {
  DEFAULT_MAP_CENTER,
  getCurrentGpsWithAddress,
  type LatLng,
  type StructuredAddress,
} from '../../lib/geo';
import { supabase } from '../../lib/supabase';
import { validateMobileField } from '../../lib/validation';

export function CompleteProfilePage() {
  const { user, profile, loading, refreshProfile } = useAuth();
  const { setPinnedLocation } = useLocationPreference();
  const navigate = useNavigate();

  const [fullName, setFullName] = useState(profile?.full_name ?? '');
  const [mobileNumber, setMobileNumber] = useState(profile?.mobile_number ?? '');
  const [coords, setCoords] = useState<LatLng>(
    profile?.default_lat && profile?.default_lng
      ? { lat: profile.default_lat, lng: profile.default_lng }
      : DEFAULT_MAP_CENTER
  );
  const [locationLabel, setLocationLabel] = useState(
    profile?.default_location_label ?? ''
  );

  // Structured address fields (auto-filled when turning on GPS or pinning map)
  const [street, setStreet] = useState('');
  const [barangay, setBarangay] = useState('');
  const [city, setCity] = useState('');
  const [province, setProvince] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [saveAsAddress, setSaveAsAddress] = useState(true);

  const [locating, setLocating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<
    Partial<Record<'fullName' | 'mobileNumber' | 'location', string>>
  >({});

  useEffect(() => {
    if (!loading && !user) {
      navigate('/login', { replace: true });
    } else if (!loading && profile?.role === 'admin') {
      navigate('/admin', { replace: true });
    }
  }, [loading, navigate, profile?.role, user]);

  useEffect(() => {
    if (profile) {
      setFullName(profile.full_name || '');
      setMobileNumber(profile.mobile_number || '');
      if (profile.default_lat && profile.default_lng) {
        setCoords({ lat: profile.default_lat, lng: profile.default_lng });
      }
      if (profile.default_location_label) {
        setLocationLabel(profile.default_location_label);
      }
    }
  }, [profile]);

  const applyStructured = (parts?: StructuredAddress | null) => {
    if (!parts) return;
    if (parts.street) setStreet(parts.street);
    if (parts.barangay) setBarangay(parts.barangay);
    if (parts.city) setCity(parts.city);
    if (parts.province) setProvince(parts.province);
    if (parts.postalCode) setPostalCode(parts.postalCode);
    if (parts.completeAddress) setLocationLabel(parts.completeAddress);
  };

  const handleTurnOnLocation = async () => {
    setError(null);
    setLocating(true);
    try {
      const res = await getCurrentGpsWithAddress();
      setCoords(res.coords);
      applyStructured(res.address);
      if (!res.address?.completeAddress) {
        setLocationLabel(`${res.coords.lat.toFixed(5)}, ${res.coords.lng.toFixed(5)}`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to detect your location.');
    } finally {
      setLocating(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !profile) return;
    setError(null);
    setFieldErrors({});

    const nextErrs: Partial<Record<'fullName' | 'mobileNumber' | 'location', string>> = {};
    if (fullName.trim().length < 2) {
      nextErrs.fullName = 'Complete Name must be at least 2 characters.';
    }
    const mobileErr = validateMobileField(mobileNumber);
    if (mobileErr) {
      nextErrs.mobileNumber = mobileErr;
    }
    if (!locationLabel.trim()) {
      nextErrs.location =
        'Address Pin is missing — click "Turn On Location (Auto-Fill)" or tap the map.';
    }

    if (Object.keys(nextErrs).length > 0) {
      setFieldErrors(nextErrs);
      setError(
        Object.values(nextErrs)[0] ?? 'Please fix the highlighted fields.'
      );
      return;
    }

    setSaving(true);
    try {
      const { error: updErr } = await supabase
        .from('profiles')
        .update({
          full_name: fullName.trim(),
          mobile_number: mobileNumber.trim(),
          default_lat: coords.lat,
          default_lng: coords.lng,
          default_location_label: locationLabel.trim(),
        })
        .eq('id', user.id);

      if (updErr) throw new Error(updErr.message);

      if (profile.role === 'customer' && saveAsAddress) {
        await supabase.from('addresses').insert({
          user_id: user.id,
          label: 'Home',
          recipient_name: fullName.trim(),
          contact_number: mobileNumber.trim(),
          complete_address: locationLabel.trim(),
          street: street.trim() || null,
          barangay: barangay.trim() || 'Local Barangay',
          city_municipality: city.trim() || 'City',
          province: province.trim() || 'Province',
          postal_code: postalCode.trim() || null,
          latitude: coords.lat,
          longitude: coords.lng,
          is_default: true,
        });
      }

      await setPinnedLocation(coords, locationLabel.trim(), false);
      await refreshProfile();

      if (profile.role === 'admin') navigate('/admin', { replace: true });
      else if (profile.role === 'seller') navigate('/seller', { replace: true });
      else navigate('/', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save profile details.');
    } finally {
      setSaving(false);
    }
  };

  if (loading || !profile) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#141417]">
        <div className="h-10 w-10 rounded-full border-4 border-[#F97316] border-t-transparent animate-spin" />
      </div>
    );
  }

  return (
    <FloatingFoodBackdrop imageUrl="https://images.unsplash.com/photo-1544025162-d76694265947?auto=format&fit=crop&w=1600&q=80">
      <Tilt4DCard maxTilt={3} className="w-full max-w-2xl my-6 rounded-3xl">
        <div className="rounded-3xl hg-4d-glass border border-white/50 p-6 sm:p-8 shadow-2xl">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-200/80 pb-4">
            <div className="flex items-center gap-3">
              <UserAvatar
                avatarUrl={profile.avatar_url}
                fullName={fullName || profile.full_name}
                size="lg"
              />
              <div>
                <HunGrabLogo variant="light-bg" size="sm" />
                <h1 className="mt-1 text-xl font-extrabold text-zinc-900">
                  Complete Your {profile.role.toUpperCase()} Details
                </h1>
                <p className="text-xs text-zinc-500">
                  Signed in as <strong>{profile.email}</strong>. Finish these required details before continuing.
                </p>
              </div>
            </div>

            <span className="inline-flex items-center gap-1.5 rounded-full bg-orange-100 border border-orange-200 px-3 py-1 text-xs font-extrabold text-[#F97316] capitalize">
              {profile.role === 'admin' ? (
                <ShieldCheck className="h-3.5 w-3.5" />
              ) : profile.role === 'seller' ? (
                <Store className="h-3.5 w-3.5" />
              ) : (
                <User className="h-3.5 w-3.5" />
              )}
              {profile.role}
            </span>
          </div>

          {error && (
            <div className="mt-4 rounded-xl bg-red-50 border border-red-200 p-3 text-xs font-semibold text-red-700">
              {error}
            </div>
          )}

          <form noValidate onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1">
                  Complete Name *
                </label>
                <div className="relative group">
                  <User
                    className={`absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 z-10 ${
                      fieldErrors.fullName
                        ? 'text-red-500'
                        : 'text-zinc-400 group-focus-within:text-[#F97316]'
                    }`}
                  />
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => {
                      setFullName(e.target.value);
                      setFieldErrors((prev) => ({ ...prev, fullName: undefined }));
                    }}
                    placeholder="Juan Dela Cruz"
                    className={`w-full rounded-xl border bg-white pl-10 pr-3 py-2.5 text-sm ${
                      fieldErrors.fullName
                        ? 'border-red-500 ring-2 ring-red-500/20'
                        : 'border-zinc-300'
                    }`}
                  />
                </div>
                {fieldErrors.fullName && (
                  <p className="mt-1 text-[11px] font-bold text-red-600">{fieldErrors.fullName}</p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1">
                  Mobile Contact Number *
                </label>
                <div className="relative group">
                  <Phone
                    className={`absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 z-10 ${
                      fieldErrors.mobileNumber
                        ? 'text-red-500'
                        : 'text-zinc-400 group-focus-within:text-[#F97316]'
                    }`}
                  />
                  <input
                    type="tel"
                    value={mobileNumber}
                    onChange={(e) => {
                      setMobileNumber(e.target.value);
                      setFieldErrors((prev) => ({ ...prev, mobileNumber: undefined }));
                    }}
                    placeholder="09171234567"
                    className={`w-full rounded-xl border bg-white pl-10 pr-3 py-2.5 text-sm ${
                      fieldErrors.mobileNumber
                        ? 'border-red-500 ring-2 ring-red-500/20'
                        : 'border-zinc-300'
                    }`}
                  />
                </div>
                {fieldErrors.mobileNumber && (
                  <p className="mt-1 text-[11px] font-bold text-red-600">
                    {fieldErrors.mobileNumber}
                  </p>
                )}
              </div>
            </div>

            {/* Auto-Location GPS Bar */}
            <div className="rounded-2xl bg-orange-50/80 border border-orange-200 p-3.5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-extrabold text-zinc-900 flex items-center gap-1.5">
                  <MapPin className="h-4 w-4 text-[#F97316]" />
                  Pin Your Location &amp; Address *
                </p>
                <p className="text-[11px] text-zinc-600">
                  Turn on GPS to automatically pin and fill your address details, or click the map below.
                </p>
              </div>
              <button
                type="button"
                onClick={handleTurnOnLocation}
                disabled={locating}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#F97316] hover:bg-orange-600 px-4 py-2 text-xs font-extrabold text-white shadow-md shadow-orange-500/25 cursor-pointer disabled:opacity-60"
              >
                <LocateFixed className={`h-3.5 w-3.5 ${locating ? 'animate-spin' : ''}`} />
                {locating ? 'Locating GPS...' : 'Turn On Location (Auto-Fill)'}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <input
                type="text"
                value={street}
                onChange={(e) => setStreet(e.target.value)}
                placeholder="Street"
                className="rounded-xl border border-zinc-300 bg-white px-3 py-2 text-xs"
              />
              <input
                type="text"
                value={barangay}
                onChange={(e) => setBarangay(e.target.value)}
                placeholder="Barangay"
                className="rounded-xl border border-zinc-300 bg-white px-3 py-2 text-xs"
              />
              <input
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="City / Municipality"
                className="rounded-xl border border-zinc-300 bg-white px-3 py-2 text-xs"
              />
            </div>

            <div>
              <input
                type="text"
                value={locationLabel}
                onChange={(e) => {
                  setLocationLabel(e.target.value);
                  setFieldErrors((prev) => ({ ...prev, location: undefined }));
                }}
                placeholder="Complete Address Summary *"
                className={`w-full rounded-xl border bg-white px-3.5 py-2.5 text-sm ${
                  fieldErrors.location
                    ? 'border-red-500 ring-2 ring-red-500/20'
                    : 'border-zinc-300'
                }`}
              />
              {fieldErrors.location && (
                <p className="mt-1 text-[11px] font-bold text-red-600">
                  {fieldErrors.location}
                </p>
              )}
            </div>

            <MapPinPicker
              value={coords}
              pinLabel={profile.role === 'seller' ? 'Your Area' : 'Delivery Pin'}
              heightClass="h-52"
              onChange={(c, resolved, parts) => {
                setCoords(c);
                applyStructured(parts);
                if (resolved && !parts?.completeAddress) setLocationLabel(resolved);
              }}
            />

            {profile.role === 'customer' && (
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-zinc-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={saveAsAddress}
                  onChange={(e) => setSaveAsAddress(e.target.checked)}
                  className="accent-[#F97316]"
                />
                Save as my default delivery address in Saved Addresses
              </label>
            )}

            {profile.role === 'seller' && (
              <p className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs font-semibold text-amber-900">
                Next step: You will immediately fill out your Store / Business Application so the Administrator can approve your shop.
              </p>
            )}

            <button
              type="submit"
              disabled={saving}
              className="w-full rounded-xl bg-gradient-to-r from-[#F97316] to-orange-500 hover:to-orange-600 py-3 text-sm font-extrabold text-white shadow-xl shadow-orange-500/25 cursor-pointer disabled:opacity-60"
            >
              {saving
                ? 'Saving Profile...'
                : profile.role === 'seller'
                  ? 'Save & Continue to Business Registration →'
                  : profile.role === 'admin'
                    ? 'Save & Open Admin Dashboard →'
                    : 'Save & Start Ordering →'}
            </button>
          </form>
        </div>
      </Tilt4DCard>
    </FloatingFoodBackdrop>
  );
}
