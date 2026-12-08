import { Eye, EyeOff, ImagePlus, Lock, Mail, MapPin, Phone, Store, User, X } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { GoogleSignInButton } from '../../components/auth/GoogleSignInButton';
import { HunGrabLogo } from '../../components/common/HunGrabLogo';
import { MapPinPicker } from '../../components/common/MapPinPicker';
import { useAuth } from '../../context/AuthContext';
import { DEFAULT_MAP_CENTER, validateImageFile, type LatLng } from '../../lib/geo';

export function RegisterPage() {
  const { signUp, signInWithGoogle } = useAuth();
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
  const [mapModalOpen, setMapModalOpen] = useState(false);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);

  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMessage(null);

    if (fullName.trim().length < 2) {
      setError('Please enter your complete name.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Please enter a valid email address.');
      return;
    }
    if (mobileNumber.trim().length < 10) {
      setError('Please enter a valid mobile number (at least 10 digits).');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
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
        setError(res.error);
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

  return (
    <div
      className="min-h-screen flex items-center justify-center p-4 bg-[#18181B]"
      style={{
        backgroundImage:
          'linear-gradient(rgba(24,24,27,0.8), rgba(24,24,27,0.9)), url("https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=1600&q=80")',
        backgroundSize: 'cover',
        backgroundPosition: 'center',
      }}
    >
      <div className="w-full max-w-lg rounded-3xl bg-white p-6 sm:p-8 shadow-2xl border border-zinc-100 my-6">
        <div className="flex flex-col items-center text-center">
          <HunGrabLogo variant="light-bg" size="lg" />
          <h1 className="mt-3 text-2xl font-extrabold text-zinc-900">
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

        {error && (
          <div className="mt-4 rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs font-medium text-red-700">
            {error}
          </div>
        )}
        {successMessage && (
          <div className="mt-4 rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs font-medium text-emerald-700">
            {successMessage}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-3.5">
          <div>
            <label className="block text-xs font-semibold text-zinc-700 mb-1">
              Complete Name
            </label>
            <div className="relative">
              <User className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Juan Dela Cruz"
                className="w-full rounded-xl border border-zinc-300 pl-10 pr-3.5 py-2.5 text-sm focus:border-[#F97316] focus:outline-none focus:ring-2 focus:ring-orange-500/20"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1">
                Email Address
              </label>
              <div className="relative">
                <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="juan@email.com"
                  className="w-full rounded-xl border border-zinc-300 pl-10 pr-3 py-2.5 text-sm focus:border-[#F97316] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1">
                Mobile Number
              </label>
              <div className="relative">
                <Phone className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
                <input
                  type="tel"
                  required
                  value={mobileNumber}
                  onChange={(e) => setMobileNumber(e.target.value)}
                  placeholder="09171234567"
                  className="w-full rounded-xl border border-zinc-300 pl-10 pr-3 py-2.5 text-sm focus:border-[#F97316] focus:outline-none"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1">
                Password
              </label>
              <div className="relative">
                <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Min. 6 characters"
                  className="w-full rounded-xl border border-zinc-300 pl-10 pr-9 py-2.5 text-sm focus:border-[#F97316] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700 cursor-pointer"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1">
                Confirm Password
              </label>
              <div className="relative">
                <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Repeat password"
                  className="w-full rounded-xl border border-zinc-300 pl-10 pr-3 py-2.5 text-sm focus:border-[#F97316] focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* Location Pin Row matching UI design */}
          <div className="rounded-2xl border border-zinc-200 bg-zinc-50 p-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-orange-100 text-[#F97316] shrink-0">
                <MapPin className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-zinc-800">
                  Location (Pin on Map)
                </p>
                <p className="text-[11px] text-zinc-500 truncate">
                  {pinnedCoords
                    ? locationLabel ||
                      `${pinnedCoords.lat.toFixed(4)}, ${pinnedCoords.lng.toFixed(4)}`
                    : 'Pin your location to discover nearby stores'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setMapModalOpen(true)}
              className="shrink-0 rounded-xl border border-zinc-300 bg-white px-3 py-1.5 text-xs font-bold text-zinc-800 hover:border-[#F97316] hover:text-[#F97316] transition cursor-pointer"
            >
              {pinnedCoords ? 'Change Pin' : 'Open Map'}
            </button>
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
              const res = await signInWithGoogle(role);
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
              onChange={(coords, resolved) => {
                setPinnedCoords(coords);
                if (resolved) setLocationLabel(resolved.split(',').slice(0, 3).join(', '));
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
    </div>
  );
}
