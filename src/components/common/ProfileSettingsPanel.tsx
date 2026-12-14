import { AlertOctagon, ImagePlus, RefreshCw, Trash2, Upload } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useLocationPreference } from '../../context/LocationContext';
import { useMediaViewer } from '../../context/MediaViewerContext';
import { useSessionDraft } from '../../hooks/useSessionDraft';
import { deleteOwnAccountSafe } from '../../lib/account';
import { validateImageFile } from '../../lib/geo';
import { uploadImageToStorage } from '../../lib/storage';
import { supabase } from '../../lib/supabase';
import { validateMobileField } from '../../lib/validation';
import { ConfirmDialog } from './ConfirmDialog';
import { UserAvatar } from './UserAvatar';

interface ProfileSettingsPanelProps {
  showRangeSetting?: boolean;
  onStatusMessage?: (msg: string) => void;
}

export function ProfileSettingsPanel({
  showRangeSetting = false,
  onStatusMessage,
}: ProfileSettingsPanelProps) {
  const { user, profile, refreshProfile, signOut } = useAuth();
  const { location, setRangeKm } = useLocationPreference();
  const { openSingleImage } = useMediaViewer();
  const navigate = useNavigate();

  const [draftProfile, setDraftProfile, clearProfileDraft] = useSessionDraft<{
    dirty: boolean;
    fullName: string;
    mobileNumber: string;
    rangeKm: string;
  }>(`profile_settings_${user?.id ?? 'anon'}`, {
    dirty: false,
    fullName: profile?.full_name ?? '',
    mobileNumber: profile?.mobile_number ?? '',
    rangeKm: String(location.rangeKm || 10),
  });

  const fullName = draftProfile.fullName;
  const mobileNumber = draftProfile.mobileNumber;
  const rangeKmInput = draftProfile.rangeKm;
  const setFullName = (val: string) =>
    setDraftProfile((prev) => ({ ...prev, dirty: true, fullName: val }));
  const setMobileNumber = (val: string) =>
    setDraftProfile((prev) => ({ ...prev, dirty: true, mobileNumber: val }));
  const setRangeKmInput = (val: string) =>
    setDraftProfile((prev) => ({ ...prev, dirty: true, rangeKm: val }));

  const busyRef = useRef(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<
    Partial<Record<'fullName' | 'mobileNumber' | 'rangeKm', string>>
  >({});
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (profile && !draftProfile.dirty) {
      setDraftProfile({
        dirty: false,
        fullName: profile.full_name,
        mobileNumber: profile.mobile_number ?? '',
        rangeKm: String(location.rangeKm || 10),
      });
    }
  }, [draftProfile.dirty, location.rangeKm, profile, setDraftProfile]);

  const googleAvatarUrl =
    (user?.user_metadata?.avatar_url as string | undefined) ||
    (user?.user_metadata?.picture as string | undefined) ||
    null;

  const notify = (msg: string) => {
    setSuccess(msg);
    onStatusMessage?.(msg);
  };

  const handleUploadFromDevice = async (file: File | undefined) => {
    if (!file || !user) return;
    setError(null);
    setSuccess(null);

    const validationErr = validateImageFile(file);
    if (validationErr) {
      setError(validationErr);
      return;
    }

    setUploadingPhoto(true);
    try {
      const up = await uploadImageToStorage('avatars', user.id, file);
      const { error: updErr } = await supabase
        .from('profiles')
        .update({ avatar_url: up.publicUrl })
        .eq('id', user.id);

      if (updErr) throw new Error(updErr.message);
      await refreshProfile();
      notify('Profile picture uploaded from your device!');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to upload profile photo.');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleUseGoogleAvatar = async () => {
    if (!user || !googleAvatarUrl) return;
    setError(null);
    setSuccess(null);
    setUploadingPhoto(true);
    try {
      const { error: updErr } = await supabase
        .from('profiles')
        .update({ avatar_url: googleAvatarUrl })
        .eq('id', user.id);

      if (updErr) throw new Error(updErr.message);
      await refreshProfile();
      notify('Google profile picture applied!');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to apply Google photo.');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleRemovePhoto = async () => {
    if (!user) return;
    setError(null);
    setSuccess(null);
    setUploadingPhoto(true);
    try {
      const { error: updErr } = await supabase
        .from('profiles')
        .update({ avatar_url: null })
        .eq('id', user.id);

      if (updErr) throw new Error(updErr.message);
      await refreshProfile();
      notify('Profile picture removed.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not remove photo.');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleSaveDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setError(null);
    setFieldErrors({});
    setSuccess(null);

    const nextErrs: Partial<Record<'fullName' | 'mobileNumber' | 'rangeKm', string>> = {};
    if (fullName.trim().length < 2) {
      nextErrs.fullName = 'Complete Name must be at least 2 characters.';
    }
    if (mobileNumber.trim()) {
      const mobileErr = validateMobileField(mobileNumber);
      if (mobileErr) nextErrs.mobileNumber = mobileErr;
    }
    if (showRangeSetting) {
      const r = Number(rangeKmInput);
      if (Number.isNaN(r) || r < 1 || r > 50) {
        nextErrs.rangeKm = 'Distance Range must be between 1 and 50 km.';
      }
    }

    if (Object.keys(nextErrs).length > 0) {
      setFieldErrors(nextErrs);
      setError(Object.values(nextErrs)[0] ?? 'Check your highlighted profile details.');
      return;
    }

    if (busyRef.current) return;
    busyRef.current = true;
    try {
      const { error: updErr } = await supabase
        .from('profiles')
        .update({
          full_name: fullName.trim(),
          mobile_number: mobileNumber.trim() || null,
        })
        .eq('id', user.id);
      if (updErr) throw new Error(updErr.message);

      if (showRangeSetting) {
        await setRangeKm(Number(rangeKmInput || 10), true);
      }
      clearProfileDraft();
      await refreshProfile();
      notify('Profile details updated!');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update profile.');
    } finally {
      busyRef.current = false;
    }
  };

  return (
    <div className="rounded-3xl bg-white border border-[#E7E5E4] p-6 max-w-2xl space-y-6 hg-warm-shadow">
      <div>
        <h2 className="text-lg font-display font-extrabold text-[#1C1917]">
          My Profile &amp; Photo Settings
        </h2>
        <p className="text-xs text-[#6B7280] mt-0.5">
          Use your Google profile picture or upload a custom photo directly from your device.
        </p>
      </div>

      {error && (
        <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-xs font-semibold text-red-700">
          {error}
        </div>
      )}
      {success && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs font-semibold text-emerald-700">
          {success}
        </div>
      )}

      {/* Avatar Source Section */}
      <div className="rounded-2xl bg-[#FCFBF9] border border-[#E7E5E4] p-4 flex flex-wrap items-center gap-5">
        <button
          type="button"
          onClick={() => {
            if (profile?.avatar_url) {
              openSingleImage(profile.avatar_url, profile.full_name);
            }
          }}
          className={profile?.avatar_url ? 'cursor-pointer hover:scale-105 transition rounded-full' : ''}
          title={profile?.avatar_url ? 'Click to view full photo' : undefined}
        >
          <UserAvatar
            avatarUrl={profile?.avatar_url}
            fullName={profile?.full_name}
            size="xl"
          />
        </button>

        <div className="flex-1 min-w-[220px] space-y-2.5">
          <div>
            <p className="text-sm font-extrabold text-[#1C1917]">
              {profile?.full_name}
            </p>
            <p className="text-xs text-[#6B7280]">{profile?.email}</p>
          </div>

          <div className="flex flex-wrap gap-2">
            <label className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-[#FF6B00] hover:bg-[#E55D00] px-3.5 py-2 text-xs font-bold text-white cursor-pointer transition">
              <Upload className="h-3.5 w-3.5" />
              Upload from Device
              <input
                type="file"
                accept="image/jpeg,image/jpg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
                disabled={uploadingPhoto}
                className="hidden"
                onChange={(e) => void handleUploadFromDevice(e.target.files?.[0])}
              />
            </label>

            {googleAvatarUrl && (
              <button
                type="button"
                disabled={uploadingPhoto || profile?.avatar_url === googleAvatarUrl}
                onClick={() => void handleUseGoogleAvatar()}
                className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-white border border-[#E7E5E4] hover:border-[#FF6B00] px-3.5 py-2 text-xs font-bold text-[#1C1917] cursor-pointer disabled:opacity-50 transition"
              >
                <RefreshCw className="h-3.5 w-3.5 text-[#FF6B00]" />
                {profile?.avatar_url === googleAvatarUrl
                  ? 'Using Google Photo'
                  : 'Use Google Photo'}
              </button>
            )}

            {profile?.avatar_url && (
              <button
                type="button"
                disabled={uploadingPhoto}
                onClick={() => void handleRemovePhoto()}
                className="min-h-[44px] inline-flex items-center gap-1 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-bold text-red-600 hover:bg-red-100 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Remove
              </button>
            )}
          </div>

          {!googleAvatarUrl && (
            <p className="text-[11px] text-[#6B7280] flex items-center gap-1">
              <ImagePlus className="h-3.5 w-3.5" />
              Signed up with email? Upload any JPG, PNG, or WebP from your device (or sign in via Google to sync your Google photo).
            </p>
          )}
        </div>
      </div>

      {/* Account Details Form */}
      <form noValidate onSubmit={handleSaveDetails} className="space-y-4">
        <div>
          <label className="block text-xs font-semibold text-[#1C1917] mb-1">
            Complete Name
          </label>
          <input
            type="text"
            value={fullName}
            onChange={(e) => {
              setFullName(e.target.value);
              setFieldErrors((prev) => ({ ...prev, fullName: undefined }));
            }}
            className={`w-full rounded-xl border px-3.5 py-2.5 text-sm focus:outline-none ${
              fieldErrors.fullName
                ? 'border-red-500 ring-2 ring-red-500/20'
                : 'border-[#E7E5E4] focus:border-[#FF6B00]'
            }`}
          />
          {fieldErrors.fullName && (
            <p className="mt-1 text-[11px] font-bold text-red-600">{fieldErrors.fullName}</p>
          )}
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#1C1917] mb-1">
            Mobile Number
          </label>
          <input
            type="tel"
            value={mobileNumber}
            onChange={(e) => {
              setMobileNumber(e.target.value);
              setFieldErrors((prev) => ({ ...prev, mobileNumber: undefined }));
            }}
            placeholder="09171234567"
            className={`w-full rounded-xl border px-3.5 py-2.5 text-sm focus:outline-none ${
              fieldErrors.mobileNumber
                ? 'border-red-500 ring-2 ring-red-500/20'
                : 'border-[#E7E5E4] focus:border-[#FF6B00]'
            }`}
          />
          {fieldErrors.mobileNumber && (
            <p className="mt-1 text-[11px] font-bold text-red-600">{fieldErrors.mobileNumber}</p>
          )}
        </div>

        {showRangeSetting && (
          <div>
            <label className="block text-xs font-semibold text-[#1C1917] mb-1">
              Preferred Marketplace Distance Range (km)
            </label>
            <input
              type="number"
              min={1}
              max={50}
              value={rangeKmInput}
              onChange={(e) => {
                setRangeKmInput(e.target.value);
                setFieldErrors((prev) => ({ ...prev, rangeKm: undefined }));
              }}
              className={`w-full rounded-xl border px-3.5 py-2.5 text-sm focus:outline-none ${
                fieldErrors.rangeKm
                  ? 'border-red-500 ring-2 ring-red-500/20'
                  : 'border-[#E7E5E4] focus:border-[#FF6B00]'
              }`}
            />
            {fieldErrors.rangeKm && (
              <p className="mt-1 text-[11px] font-bold text-red-600">{fieldErrors.rangeKm}</p>
            )}
          </div>
        )}

        <button
          type="submit"
          className="min-h-[44px] rounded-xl bg-[#FF6B00] hover:bg-[#E55D00] px-5 py-2.5 text-sm font-bold text-white shadow-sm cursor-pointer"
        >
          Save Profile Changes
        </button>
      </form>

      {/* Customer & Seller Self-Account Deletion (Admin cannot self-delete) */}
      {(profile?.role === 'customer' || profile?.role === 'seller') && (
        <div className="rounded-2xl border border-red-200 bg-red-50/70 p-4 space-y-2.5">
          <div className="flex items-center gap-2 text-red-700">
            <AlertOctagon className="h-4 w-4 shrink-0" />
            <h3 className="text-xs font-extrabold uppercase tracking-wide">
              Danger Zone — Delete {profile.role === 'seller' ? 'Seller' : 'Customer'} Account
            </h3>
          </div>
          <p className="text-xs text-red-700/90 leading-relaxed">
            {profile.role === 'seller'
              ? 'Permanently remove your seller account, owned store/shop, menu products, promos, and login credentials. Historical order totals stay anonymized for accounting.'
              : 'Permanently remove your login credentials, saved delivery addresses, notifications, and favorites. Past store order invoices remain anonymized for store accounting.'}
          </p>
          <button
            type="button"
            onClick={() => setDeleteDialogOpen(true)}
            className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-red-600 hover:bg-red-700 px-4 py-2 text-xs font-bold text-white shadow-sm cursor-pointer transition"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Delete My {profile.role === 'seller' ? 'Seller ' : ''}Account
          </button>
        </div>
      )}

      <ConfirmDialog
        open={deleteDialogOpen}
        title="Permanently Delete Your Account?"
        description={
          profile?.role === 'seller'
            ? 'This action cannot be undone. Your seller account, owned shop, products, and promotions will be permanently deleted and you will be signed out immediately.'
            : 'This action cannot be undone. Your profile, saved addresses, and favorites will be permanently deleted and you will be signed out immediately.'
        }
        confirmLabel="Yes, Delete My Account"
        onCancel={() => setDeleteDialogOpen(false)}
        onConfirm={async () => {
          setError(null);
          const { error: delErr } = await deleteOwnAccountSafe(profile?.role);
          if (delErr) {
            setError(delErr);
            setDeleteDialogOpen(false);
            return;
          }
          setDeleteDialogOpen(false);
          await signOut();
          navigate('/', { replace: true });
        }}
      />
    </div>
  );
}
