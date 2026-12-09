import {
  AlertCircle,
  Eye,
  EyeOff,
  ImagePlus,
  Lock,
  Mail,
  MapPin,
  Navigation,
  Phone,
  Sparkles,
  Store,
  User,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { FloatingFoodBackdrop } from '../../components/auth/FloatingFoodBackdrop';
import { GoogleSignInButton } from '../../components/auth/GoogleSignInButton';
import { HunGrabLogo } from '../../components/common/HunGrabLogo';
import { MapPinPicker } from '../../components/common/MapPinPicker';
import { Tilt4DCard } from '../../components/common/Tilt4DCard';
import { useAuth } from '../../context/AuthContext';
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
  const [role, setRole] = useState<'customer' | 'seller'>('customer');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [mobileNumber, setMobileNumber] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [pinnedCoords, setPinnedCoords] = useState<LatLng | null>(null);
  const [locationLabel, setLocationLabel] = useState('');
  const [locatingGps, setLocatingGps] = useState(false);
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
    setLocatingGps(true);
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
    } finally {
      setLocatingGps(false);
    }
  };

  return (
    <FloatingFoodBackdrop imageUrl="https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=1600&q=80">
      <Tilt4DCard
        maxTilt={4}
        glowColor="rgba(249, 115, 22, 0.2)"
        className="w-full max-w-lg rounded-3xl my-6"
      >
        <div className="w-full rounded-3xl bg-white/92 backdrop-blur-xl p-6 sm:p-8 shadow-2xl border border-white/60 hg-4d-glass">
          <div className="flex flex-col items-center text-center">
            <HunGrabLogo variant="light-bg" size="lg" />
            <span className="mt-3 inline-flex items-center gap-1 rounded-full bg-orange-50 border border-orange-200 px-2.5 py-0.5 text-[10px] font-extrabold text-[#F97316]">
              <Sparkles className="h-3 w-3" /> Instant Flavor Access
            </span>
            <h1 className="mt-2.5 text-2xl font-extrabold text-zinc-900">
              Create Your Account
            </h1>
          <p className="mt-1 text-sm text-zinc-500">
            Join HunGrab and satisfy your cravings!
          </p>
        </div>

        {/* Role Tabs: Customer / Seller */}
        <div className="mt-5 grid grid-cols-2 gap-2 rounded-2xl bg-zinc-100 p-1.5">
          <button
            type="button"
            onClick={() => setRole('customer')}
            className={`flex items-center justify-center gap-2 rounded-xl py-2 text-xs sm:text-sm font-bold transition cursor-pointer ${
              role === 'customer'
                ? 'bg-[#F97316] text-white shadow-sm'
                : 'text-zinc-600 hover:text-zinc-900'
            }`}
          >
            <User className="h-4 w-4" />
            Customer
          </button>
          <button
            type="button"
            onClick={() => setRole('seller')}
            className={`flex items-center justify-center gap-2 rounded-xl py-2 text-xs sm:text-sm font-bold transition cursor-pointer ${
              role === 'seller'
                ? 'bg-[#F97316] text-white shadow-sm'
                : 'text-zinc-600 hover:text-zinc-900'
            }`}
          >
            <Store className="h-4 w-4" />
            Seller / Store
          </button>
        </div>

        {profile?.status === 'suspended' && (
          <div className="mt-4 rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-xs font-semibold text-amber-900">
            Registering a new active account? Your previous suspended session will be signed out cleanly upon registration.
          </div>
        )}

        {error && (
          <div className="mt-4 rounded-2xl bg-red-50 border border-red-200 px-3.5 py-3 text-xs text-red-700 animate-hg-shake space-y-1">
            <p className="font-extrabold flex items-center gap-1.5">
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
          <div className="mt-4 rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs font-medium text-emerald-700">
            {successMessage}
          </div>
        )}

        <form noValidate onSubmit={handleSubmit} className="mt-5 space-y-3.5">
          <div>
            <label className="block text-xs font-semibold text-zinc-700 mb-1">
              Complete Name
            </label>
            <div className="relative">
              <User
                className={`absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 ${
                  fieldErrors.fullName ? 'text-red-500' : 'text-zinc-400'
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
                className={`w-full rounded-xl border pl-10 pr-3.5 py-2.5 text-sm focus:outline-none ${
                  fieldErrors.fullName
                    ? 'border-red-500 ring-2 ring-red-500/20'
                    : 'border-zinc-300 focus:border-[#F97316] focus:ring-2 focus:ring-orange-500/20'
                }`}
              />
            </div>
            {fieldErrors.fullName && (
              <p className="mt-1 text-[11px] font-bold text-red-600">{fieldErrors.fullName}</p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1">
                Email Address
              </label>
              <div className="relative">
                <Mail
                  className={`absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 ${
                    fieldErrors.email ? 'text-red-500' : 'text-zinc-400'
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
                  className={`w-full rounded-xl border pl-10 pr-3 py-2.5 text-sm focus:outline-none ${
                    fieldErrors.email
                      ? 'border-red-500 ring-2 ring-red-500/20'
                      : 'border-zinc-300 focus:border-[#F97316]'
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
                  className="mt-1 text-[11px] font-bold text-[#F97316] hover:underline cursor-pointer text-left"
                >
                  Did you mean {emailTypo}? Fix
                </button>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1">
                Mobile Number
              </label>
              <div className="relative">
                <Phone
                  className={`absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 ${
                    fieldErrors.mobileNumber ? 'text-red-500' : 'text-zinc-400'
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
                  className={`w-full rounded-xl border pl-10 pr-3 py-2.5 text-sm focus:outline-none ${
                    fieldErrors.mobileNumber
                      ? 'border-red-500 ring-2 ring-red-500/20'
                      : 'border-zinc-300 focus:border-[#F97316]'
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

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1">
                Password
              </label>
              <div className="relative">
                <Lock
                  className={`absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 ${
                    fieldErrors.password ? 'text-red-500' : 'text-zinc-400'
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
                  className={`w-full rounded-xl border pl-10 pr-9 py-2.5 text-sm focus:outline-none ${
                    fieldErrors.password
                      ? 'border-red-500 ring-2 ring-red-500/20'
                      : 'border-zinc-300 focus:border-[#F97316]'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700 cursor-pointer"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {capsLockOn && (
                <p className="mt-1 text-[11px] font-bold text-amber-600">
                  Caps Lock is ON
                </p>
              )}
              {fieldErrors.password && (
                <p className="mt-1 text-[11px] font-bold text-red-600">{fieldErrors.password}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1">
                Confirm Password
              </label>
              <div className="relative">
                <Lock
                  className={`absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 ${
                    fieldErrors.confirmPassword ? 'text-red-500' : 'text-zinc-400'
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
                  className={`w-full rounded-xl border pl-10 pr-3 py-2.5 text-sm focus:outline-none ${
                    fieldErrors.confirmPassword
                      ? 'border-red-500 ring-2 ring-red-500/20'
                      : 'border-zinc-300 focus:border-[#F97316]'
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
                        : 'bg-zinc-200'
                    }`}
                  />
                ))}
              </div>
              <p className="text-[11px] font-semibold text-zinc-500">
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

          {/* Location Pin Row with Auto-GPS */}
          <div className="rounded-2xl border border-zinc-200 bg-zinc-50 p-3 flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-orange-100 text-[#F97316] shrink-0">
                <MapPin className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-zinc-800">
                  Location (Pin or Auto-GPS)
                </p>
                <p className="text-[11px] text-zinc-500 truncate">
                  {pinnedCoords
                    ? locationLabel ||
                      `${pinnedCoords.lat.toFixed(4)}, ${pinnedCoords.lng.toFixed(4)}`
                    : 'Turn on location or pin on map to match nearby stores'}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={handleUseGps}
                disabled={locatingGps}
                className="inline-flex items-center gap-1 rounded-xl bg-orange-100 hover:bg-orange-200 px-2.5 py-1.5 text-xs font-bold text-[#EA580C] transition cursor-pointer disabled:opacity-60"
              >
                <Navigation className="h-3.5 w-3.5" />
                {locatingGps ? 'Locating...' : 'GPS Pin'}
              </button>
              <button
                type="button"
                onClick={() => setMapModalOpen(true)}
                className="rounded-xl border border-zinc-300 bg-white px-3 py-1.5 text-xs font-bold text-zinc-800 hover:border-[#F97316] hover:text-[#F97316] transition cursor-pointer"
              >
                {pinnedCoords ? 'Edit Pin' : 'Map'}
              </button>
            </div>
          </div>

          {/* Optional Profile Picture from Device */}
          <div className="rounded-2xl border border-zinc-200 bg-zinc-50 p-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              {avatarPreview ? (
                <img
                  src={avatarPreview}
                  alt="Profile preview"
                  className="h-9 w-9 rounded-full object-cover border border-[#F97316] shrink-0"
                />
              ) : (
                <div className="flex h-9 w-9 items-center justify-center rounded-full bg-orange-100 text-[#F97316] shrink-0">
                  <ImagePlus className="h-4 w-4" />
                </div>
              )}
              <div className="min-w-0">
                <p className="text-xs font-bold text-zinc-800">
                  Profile Photo (Optional)
                </p>
                <p className="text-[11px] text-zinc-500 truncate">
                  {avatarFile ? avatarFile.name : 'Upload from device, or use Google photo below'}
                </p>
              </div>
            </div>
            <label className="shrink-0 rounded-xl border border-zinc-300 bg-white px-3 py-1.5 text-xs font-bold text-zinc-800 hover:border-[#F97316] hover:text-[#F97316] transition cursor-pointer">
              {avatarFile ? 'Change' : 'Choose Photo'}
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

          {role === 'seller' && (
            <p className="text-[11px] text-zinc-500 bg-orange-50 border border-orange-100 rounded-xl px-3 py-2">
              After creating your seller account, you will submit your business profile &amp; store pin for administrator approval.
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-xl bg-[#F97316] hover:bg-orange-600 py-2.5 text-sm font-bold text-white shadow-lg shadow-orange-500/25 transition cursor-pointer disabled:opacity-60"
          >
            {submitting ? 'Creating Account...' : 'Register'}
          </button>
        </form>

        <div className="mt-4 space-y-3">
          <div className="relative flex items-center justify-center">
            <div className="border-t border-zinc-200 w-full" />
            <span className="bg-white px-3 text-[11px] font-semibold text-zinc-400 whitespace-nowrap">
              or sign up as {role === 'seller' ? 'Seller' : 'Customer'} with
            </span>
            <div className="border-t border-zinc-200 w-full" />
          </div>

          <GoogleSignInButton
            disabled={submitting}
            label={`Continue with Google (${role === 'seller' ? 'Seller' : 'Customer'})`}
            onClick={async () => {
              setError(null);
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

        <p className="mt-5 text-center text-xs text-zinc-600">
          Already have an account?{' '}
          <Link to="/login" className="font-bold text-[#F97316] hover:underline">
            Login here
          </Link>
        </p>
        </div>
      </Tilt4DCard>

      {/* Map Modal */}
      {mapModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-xl rounded-3xl bg-white p-5 shadow-2xl">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-base font-bold text-zinc-900">Pin Your Location</h3>
              <button
                type="button"
                onClick={() => setMapModalOpen(false)}
                className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <MapPinPicker
              value={pinnedCoords ?? DEFAULT_MAP_CENTER}
              pinLabel={role === 'seller' ? 'Store Area' : 'My Location'}
              onChange={(coords, resolved, parts) => {
                setPinnedCoords(coords);
                if (parts?.completeAddress) {
                  setLocationLabel(parts.completeAddress);
                } else if (resolved) {
                  setLocationLabel(resolved.split(',').slice(0, 3).join(', '));
                }
              }}
            />
            <div className="mt-4 flex justify-end">
              <button
                type="button"
                onClick={() => {
                  if (!pinnedCoords) setPinnedCoords(DEFAULT_MAP_CENTER);
                  setMapModalOpen(false);
                }}
                className="rounded-xl bg-[#F97316] px-5 py-2 text-xs font-bold text-white hover:bg-orange-600 cursor-pointer"
              >
                Confirm Pin
              </button>
            </div>
          </div>
        </div>
      )}
    </FloatingFoodBackdrop>
  );
}
