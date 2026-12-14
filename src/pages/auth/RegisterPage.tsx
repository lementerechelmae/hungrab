import {
  AlertCircle,
  Camera,
  Eye,
  EyeOff,
  Lock,
  Mail,
  MapPin,
  Navigation,
  Phone,
  Store,
  User,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useNavigate } from 'react-router-dom';
import { FloatingFoodBackdrop } from '../../components/auth/FloatingFoodBackdrop';
import { GoogleSignInButton } from '../../components/auth/GoogleSignInButton';
import { HunGrabLogo } from '../../components/common/HunGrabLogo';
import { MapPinPicker } from '../../components/common/MapPinPicker';
import { useAuth } from '../../context/AuthContext';
import { clearAllSessionDrafts, useSessionDraft } from '../../hooks/useSessionDraft';
import {
  DEFAULT_MAP_CENTER,
  getCurrentGpsWithAddress,
  validateImageFile,
  type LatLng,
} from '../../lib/geo';
import {
  classifyAuthError,
  detectEmailTypoSuggestion,
  validateEmailField,
  validateMobileField,
  validatePasswordField,
  type AuthFieldKey,
} from '../../lib/validation';

export function RegisterPage() {
  const { signUp, signInWithGoogle, profile } = useAuth();
  const navigate = useNavigate();

  // Strictly Customer or Seller only (Admin cannot self-register per RBAC security)
  const [role, setRole] = useSessionDraft<'customer' | 'seller'>('register_role', 'customer');
  const [fullName, setFullName] = useSessionDraft('register_full_name', '');
  const [email, setEmail] = useSessionDraft('register_email', '');
  const [mobileNumber, setMobileNumber] = useSessionDraft('register_mobile', '');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [pinnedCoords, setPinnedCoords] = useSessionDraft<LatLng | null>('register_coords', null);
  const [locationLabel, setLocationLabel] = useSessionDraft('register_location_label', '');
  const [mapModalOpen, setMapModalOpen] = useState(false);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);

  const [error, setError] = useState<string | null>(null);
  const [diagnosticHints, setDiagnosticHints] = useState<string[]>([]);
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<AuthFieldKey, string>>>({});
  const [capsLockOn, setCapsLockOn] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const emailTypo = detectEmailTypoSuggestion(email);

  const handlePasswordKeyState = (e: React.KeyboardEvent<HTMLInputElement>) => {
    setCapsLockOn(e.getModifierState('CapsLock'));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setDiagnosticHints([]);
    setFieldErrors({});
    setSuccessMessage(null);

    const nextFieldErrors: Partial<Record<AuthFieldKey, string>> = {};
    if (fullName.trim().length < 2) {
      nextFieldErrors.fullName = 'Complete Name must be at least 2 characters.';
    }
    const emailErr = validateEmailField(email);
    if (emailErr) nextFieldErrors.email = emailErr;
    const mobileErr = validateMobileField(mobileNumber);
    if (mobileErr) nextFieldErrors.mobileNumber = mobileErr;
    const passErr = validatePasswordField(password, 6);
    if (passErr) nextFieldErrors.password = passErr;
    if (!confirmPassword) {
      nextFieldErrors.confirmPassword = 'Confirm Password is required — repeat your password.';
    } else if (password !== confirmPassword) {
      nextFieldErrors.confirmPassword = 'Confirm Password does not match your Password.';
    }

    if (Object.keys(nextFieldErrors).length > 0) {
      setFieldErrors(nextFieldErrors);
      const wrongFields = Object.keys(nextFieldErrors);
      setError(
        wrongFields.length === 1
          ? Object.values(nextFieldErrors)[0] ?? 'Please fix the highlighted input.'
          : `Please fix the highlighted fields below (${wrongFields.length} inputs need attention).`
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await signUp({
        fullName,
        email,
        mobileNumber,
        password,
        role,
        avatarFile,
        defaultLat: pinnedCoords?.lat ?? null,
        defaultLng: pinnedCoords?.lng ?? null,
        defaultLocationLabel: locationLabel || null,
      });

      if (res.error) {
        const diag = classifyAuthError(res.error, { email, portal: 'register' });
        setError(diag.message);
        setDiagnosticHints(diag.hints);
        const mapped: Partial<Record<AuthFieldKey, string>> = {};
        if (diag.fields.includes('email')) mapped.email = diag.message;
        if (diag.fields.includes('password')) mapped.password = diag.message;
        setFieldErrors(mapped);
        return;
      }

      clearAllSessionDrafts();
      setSuccessMessage(
        role === 'seller'
          ? 'Seller account created! If email verification is enabled, please verify your inbox, or proceed directly to your Seller Dashboard to submit your business application.'
          : 'Customer account created! Please check your email if verification is required, or log in to start ordering.'
      );

      setTimeout(() => {
        navigate(role === 'seller' ? '/seller' : '/');
      }, 1500);
    } finally {
      setSubmitting(false);
    }
  };

  const passwordScore =
    password.length === 0
      ? 0
      : (password.length >= 6 ? 1 : 0) +
        (password.length >= 9 && /[A-Z]/.test(password) ? 1 : 0) +
        (/[0-9!@#$%^&*]/.test(password) ? 1 : 0);

  const handleUseGps = async () => {
    setError(null);
    try {
      const res = await getCurrentGpsWithAddress();
      setPinnedCoords(res.coords);
      if (res.address?.completeAddress) {
        setLocationLabel(res.address.completeAddress);
      } else {
        setLocationLabel(`${res.coords.lat.toFixed(4)}, ${res.coords.lng.toFixed(4)}`);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to detect your GPS coordinates.'
      );
    }
  };

  const isSeller = role === 'seller';

  return (
    <FloatingFoodBackdrop
      imageUrl={
        isSeller
          ? 'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=1600&q=80'
          : 'https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=1600&q=80'
      }
      mobileTagline={isSeller ? 'Grow your kitchen with HunGrab' : 'Discover local flavors around your pin'}
      showcaseTitle={isSeller ? 'Turn Cravings Into Daily Orders.' : 'Local Bites. Pinned Near You.'}
      showcaseSubtitle={
        isSeller
          ? 'Open your verified HunGrab storefront, showcase real dish photos, and manage Cash on Delivery, Pickup, and Reservations in real time.'
          : 'Create your free account to save pinned delivery spots, track orders live, and book dine-in tables.'
      }
    >
      <div className="w-full space-y-5">
        <div className="hidden md:block">
          <HunGrabLogo variant="light-bg" size="lg" />
        </div>

        {/* Dynamic Header Driven by Active Role */}
        <div>
          <span className="inline-flex items-center rounded-full bg-[#FFF4ED] px-3 py-1 text-xs font-bold text-[#FF6B00] transition-all">
            {isSeller ? 'Verified Merchant Onboarding' : 'Foodie Explorer Pass'}
          </span>
          <h1 className="mt-2.5 text-2xl sm:text-3xl font-extrabold text-[#1C1917]">
            {isSeller ? 'Launch Your Storefront' : 'Create Your Account'}
          </h1>
          <p className="mt-1 text-sm text-[#6B7280]">
            {isSeller
              ? 'List real menu photos, set your shop pin, and start receiving cash orders.'
              : 'Join HunGrab to explore nearby bites, cold brews, and instant bookings.'}
          </p>
        </div>

        {/* Smooth Sliding Segmented Pill Toggle: Customer vs Seller / Store */}
        <div className="relative grid grid-cols-2 rounded-2xl bg-[#F3F2F0] border border-[#E7E5E4] p-1">
          <div
            aria-hidden="true"
            className={`absolute top-1 bottom-1 left-1 w-[calc(50%-4px)] rounded-xl bg-[#FF6B00] shadow-xs transition-transform duration-300 ease-out ${
              isSeller ? 'translate-x-full' : 'translate-x-0'
            }`}
          />
          <button
            type="button"
            onClick={() => setRole('customer')}
            className={`relative z-10 min-h-[44px] flex items-center justify-center gap-2 rounded-xl py-2 text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
              !isSeller ? 'text-white' : 'text-[#6B7280] hover:text-[#1C1917]'
            }`}
          >
            <User className="h-4 w-4" />
            Customer
          </button>
          <button
            type="button"
            onClick={() => setRole('seller')}
            className={`relative z-10 min-h-[44px] flex items-center justify-center gap-2 rounded-xl py-2 text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
              isSeller ? 'text-white' : 'text-[#6B7280] hover:text-[#1C1917]'
            }`}
          >
            <Store className="h-4 w-4" />
            Seller / Store
          </button>
        </div>

        {profile?.status === 'suspended' && (
          <div className="rounded-xl bg-[#FFF4ED] border border-[#FF6B00]/30 px-3.5 py-2.5 text-xs font-semibold text-[#1C1917]">
            Registering a new active account? Your previous suspended session will be signed out cleanly upon registration.
          </div>
        )}

        {error && (
          <div className="rounded-2xl bg-red-50 border border-red-200 px-4 py-3 text-xs text-red-700 animate-hg-shake space-y-1">
            <p className="font-bold flex items-center gap-1.5">
              <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
              {error}
            </p>
            {diagnosticHints.length > 0 && (
              <ul className="list-disc pl-5 text-[11px] text-red-600/90 space-y-0.5 font-medium">
                {diagnosticHints.map((h) => (
                  <li key={h}>{h}</li>
                ))}
              </ul>
            )}
          </div>
        )}
        {successMessage && (
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-xs font-semibold text-emerald-700">
            {successMessage}
          </div>
        )}

        <form noValidate onSubmit={handleSubmit} className="space-y-3.5">
          {/* Complete Name + Compact Circular Camera Avatar Uploader on the same row */}
          <div className="flex items-start gap-3">
            <div className="flex-1 min-w-0">
              <label className="block text-xs font-semibold text-[#1C1917] mb-1">
                Complete Name
              </label>
              <div className="relative">
                <User
                  className={`absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 ${
                    fieldErrors.fullName ? 'text-red-500' : 'text-[#6B7280]'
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
                  className={`w-full min-h-[48px] rounded-xl border pl-10 pr-3.5 py-2.5 text-sm ${
                    fieldErrors.fullName ? 'border-red-500 ring-2 ring-red-500/20' : ''
                  }`}
                />
              </div>
              {fieldErrors.fullName && (
                <p className="mt-1 text-[11px] font-bold text-red-600">{fieldErrors.fullName}</p>
              )}
            </div>

            <div className="shrink-0 pt-5">
              <label
                title={avatarFile ? avatarFile.name : 'Upload optional profile photo'}
                className="relative flex h-12 w-12 items-center justify-center rounded-full border border-[#E7E5E4] hover:border-[#FF6B00] bg-[#FFF4ED] text-[#FF6B00] cursor-pointer transition overflow-hidden shadow-2xs"
              >
                {avatarPreview ? (
                  <img
                    src={avatarPreview}
                    alt="Profile preview"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <Camera className="h-5 w-5" />
                )}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    const err = validateImageFile(f);
                    if (err) {
                      setError(err);
                      return;
                    }
                    setError(null);
                    setAvatarFile(f);
                    setAvatarPreview(URL.createObjectURL(f));
                  }}
                />
              </label>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-[#1C1917] mb-1">
                Email Address
              </label>
              <div className="relative">
                <Mail
                  className={`absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 ${
                    fieldErrors.email ? 'text-red-500' : 'text-[#6B7280]'
                  }`}
                />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    setFieldErrors((prev) => ({ ...prev, email: undefined }));
                  }}
                  placeholder="juan@email.com"
                  className={`w-full min-h-[48px] rounded-xl border pl-10 pr-3 py-2.5 text-sm ${
                    fieldErrors.email ? 'border-red-500 ring-2 ring-red-500/20' : ''
                  }`}
                />
              </div>
              {fieldErrors.email && (
                <p className="mt-1 text-[11px] font-bold text-red-600">{fieldErrors.email}</p>
              )}
              {emailTypo && (
                <button
                  type="button"
                  onClick={() => setEmail(emailTypo)}
                  className="mt-1 text-[11px] font-bold text-[#FF6B00] hover:underline cursor-pointer text-left"
                >
                  Did you mean {emailTypo}? Fix
                </button>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#1C1917] mb-1">
                Mobile Number
              </label>
              <div className="relative">
                <Phone
                  className={`absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 ${
                    fieldErrors.mobileNumber ? 'text-red-500' : 'text-[#6B7280]'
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
                  className={`w-full min-h-[48px] rounded-xl border pl-10 pr-3 py-2.5 text-sm ${
                    fieldErrors.mobileNumber ? 'border-red-500 ring-2 ring-red-500/20' : ''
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

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-[#1C1917] mb-1">
                Password
              </label>
              <div className="relative">
                <Lock
                  className={`absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 ${
                    fieldErrors.password ? 'text-red-500' : 'text-[#6B7280]'
                  }`}
                />
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onKeyUp={handlePasswordKeyState}
                  onKeyDown={handlePasswordKeyState}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    setFieldErrors((prev) => ({ ...prev, password: undefined }));
                  }}
                  placeholder="Min. 6 characters"
                  className={`w-full min-h-[48px] rounded-xl border pl-10 pr-10 py-2.5 text-sm ${
                    fieldErrors.password ? 'border-red-500 ring-2 ring-red-500/20' : ''
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-[#6B7280] hover:text-[#1C1917] cursor-pointer"
                  aria-label="Toggle password visibility"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {capsLockOn && (
                <p className="mt-1 text-[11px] font-bold text-amber-600">Caps Lock is ON</p>
              )}
              {fieldErrors.password && (
                <p className="mt-1 text-[11px] font-bold text-red-600">{fieldErrors.password}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#1C1917] mb-1">
                Confirm Password
              </label>
              <div className="relative">
                <Lock
                  className={`absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 ${
                    fieldErrors.confirmPassword ? 'text-red-500' : 'text-[#6B7280]'
                  }`}
                />
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={confirmPassword}
                  onChange={(e) => {
                    setConfirmPassword(e.target.value);
                    setFieldErrors((prev) => ({ ...prev, confirmPassword: undefined }));
                  }}
                  placeholder="Repeat password"
                  className={`w-full min-h-[48px] rounded-xl border pl-10 pr-3 py-2.5 text-sm ${
                    fieldErrors.confirmPassword ? 'border-red-500 ring-2 ring-red-500/20' : ''
                  }`}
                />
              </div>
              {confirmPassword.length > 0 && password !== confirmPassword && (
                <p className="mt-1 text-[11px] font-bold text-red-600">
                  Does not match Password.
                </p>
              )}
              {fieldErrors.confirmPassword && password === confirmPassword && (
                <p className="mt-1 text-[11px] font-bold text-red-600">
                  {fieldErrors.confirmPassword}
                </p>
              )}
            </div>
          </div>

          {password.length > 0 && (
            <div className="space-y-1">
              <div className="grid grid-cols-3 gap-1.5">
                {[1, 2, 3].map((step) => (
                  <div
                    key={step}
                    className={`h-1.5 rounded-full transition-all duration-300 ${
                      passwordScore >= step
                        ? passwordScore === 3
                          ? 'bg-emerald-500'
                          : passwordScore === 2
                            ? 'bg-amber-500'
                            : 'bg-red-500'
                        : 'bg-[#E7E5E4]'
                    }`}
                  />
                ))}
              </div>
              <p className="text-[11px] font-semibold text-[#6B7280]">
                Password strength:{' '}
                <span
                  className={
                    passwordScore === 3
                      ? 'text-emerald-600'
                      : passwordScore === 2
                        ? 'text-amber-600'
                        : 'text-red-600'
                  }
                >
                  {passwordScore === 3
                    ? 'Strong'
                    : passwordScore === 2
                      ? 'Good'
                      : 'Weak (min. 6 characters)'}
                </span>
              </p>
            </div>
          )}

          {/* Compact Location Pin Row with Auto-GPS */}
          <div className="rounded-xl border border-[#E7E5E4] bg-white px-3.5 py-2.5 flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FFF4ED] text-[#FF6B00] shrink-0">
                <MapPin className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-[#1C1917]">
                  Location (Pin or Auto-GPS)
                </p>
                <p className="text-[11px] text-[#6B7280] truncate">
                  {pinnedCoords
                    ? locationLabel ||
                      `${pinnedCoords.lat.toFixed(4)}, ${pinnedCoords.lng.toFixed(4)}`
                    : 'Optional on signup — pin nearby stores'}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={handleUseGps}
                className="inline-flex min-h-[40px] items-center gap-1 rounded-xl bg-[#FFF4ED] hover:bg-[#FFE6D5] px-3 py-1.5 text-xs font-bold text-[#FF6B00] transition cursor-pointer"
              >
                <Navigation className="h-3.5 w-3.5" />
                GPS Pin
              </button>
              <button
                type="button"
                onClick={() => setMapModalOpen(true)}
                className="min-h-[40px] rounded-xl border border-[#E7E5E4] bg-white px-3 py-1.5 text-xs font-bold text-[#1C1917] hover:border-[#FF6B00] hover:text-[#FF6B00] transition cursor-pointer"
              >
                {pinnedCoords ? 'Edit Pin' : 'Map'}
              </button>
            </div>
          </div>

          {isSeller && (
            <p className="text-[11px] font-medium text-[#1C1917] bg-[#FFF4ED] border border-[#FF6B00]/25 rounded-xl px-3.5 py-2.5">
              After creating your seller account, you will submit your business profile &amp; store pin for administrator approval.
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="hg-shine w-full min-h-[48px] rounded-xl bg-[#FF6B00] hover:bg-[#E55D00] py-3 text-sm font-bold text-white shadow-lg shadow-[#FF6B00]/20 transition cursor-pointer disabled:opacity-60"
          >
            {submitting
              ? 'Creating Account...'
              : isSeller
                ? 'Register Store Account'
                : 'Register'}
          </button>
        </form>

        <div className="space-y-3">
          <div className="relative flex items-center justify-center">
            <div className="border-t border-[#E7E5E4] w-full" />
            <span className="bg-[#FCFBF9] px-3 text-[11px] font-semibold text-[#6B7280] whitespace-nowrap">
              or sign up as {isSeller ? 'Seller' : 'Customer'} with
            </span>
            <div className="border-t border-[#E7E5E4] w-full" />
          </div>

          <GoogleSignInButton
            disabled={submitting}
            label={`Continue with Google (${isSeller ? 'Seller' : 'Customer'})`}
            onClick={async () => {
              setError(null);
              setDiagnosticHints([]);
              setFieldErrors({});
              setSubmitting(true);
              if (pinnedCoords) {
                try {
                  localStorage.setItem(
                    'hungrab_oauth_pinned_location',
                    JSON.stringify({
                      lat: pinnedCoords.lat,
                      lng: pinnedCoords.lng,
                      label: locationLabel,
                    })
                  );
                } catch {
                  // Ignore storage error
                }
              }
              const res = await signInWithGoogle(role, 'public');
              if (res.error) {
                setError(res.error);
                setSubmitting(false);
              }
            }}
          />
        </div>

        <p className="pt-2 text-center text-xs text-[#6B7280]">
          Already have an account?{' '}
          <Link to="/login" className="font-bold text-[#FF6B00] hover:text-[#E55D00] hover:underline">
            Login here
          </Link>
        </p>
      </div>

      {/* Desktop Popover / Mobile Thumb-Friendly Bottom-Sheet Drawer for MapPinPicker */}
      {mapModalOpen &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex items-end md:items-center md:justify-center bg-[#1C1917]/55 backdrop-blur-xs md:p-4"
            onClick={() => setMapModalOpen(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full md:max-w-xl rounded-t-3xl md:rounded-3xl bg-white border border-[#E7E5E4] p-5 pb-safe shadow-2xl max-h-[88vh] overflow-y-auto animate-hg-pop"
            >
              <div className="mx-auto mb-3 h-1.5 w-12 rounded-full bg-[#E7E5E4] md:hidden" />
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-base font-bold text-[#1C1917]">Pin Your Location</h3>
                <button
                  type="button"
                  onClick={() => setMapModalOpen(false)}
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl p-2 text-[#6B7280] hover:bg-[#FCFBF9] cursor-pointer"
                  aria-label="Close map"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <MapPinPicker
                value={pinnedCoords ?? DEFAULT_MAP_CENTER}
                pinLabel={isSeller ? 'Store Area' : 'My Location'}
                onChange={(coords, resolved, parts) => {
                  setPinnedCoords(coords);
                  if (parts?.completeAddress) {
                    setLocationLabel(parts.completeAddress);
                  } else if (resolved) {
                    setLocationLabel(resolved.split(',').slice(0, 3).join(', '));
                  }
                }}
              />
              <div className="mt-4 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setMapModalOpen(false)}
                  className="min-h-[44px] rounded-xl border border-[#E7E5E4] px-4 py-2 text-xs font-bold text-[#6B7280] hover:bg-[#FCFBF9] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!pinnedCoords) setPinnedCoords(DEFAULT_MAP_CENTER);
                    setMapModalOpen(false);
                  }}
                  className="min-h-[44px] rounded-xl bg-[#FF6B00] hover:bg-[#E55D00] px-5 py-2 text-xs font-bold text-white cursor-pointer"
                >
                  Confirm Pin
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </FloatingFoodBackdrop>
  );
}
