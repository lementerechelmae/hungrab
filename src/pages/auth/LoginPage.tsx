import { AlertCircle, Eye, EyeOff, Lock, Mail, ShieldCheck } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { FloatingFoodBackdrop } from '../../components/auth/FloatingFoodBackdrop';
import { GoogleSignInButton } from '../../components/auth/GoogleSignInButton';
import { HunGrabLogo } from '../../components/common/HunGrabLogo';
import { useAuth } from '../../context/AuthContext';
import { useSessionDraft } from '../../hooks/useSessionDraft';
import { isSupabaseConfigured } from '../../lib/supabase';
import {
  classifyAuthError,
  detectEmailTypoSuggestion,
  validateEmailField,
  validatePasswordField,
  type AuthFieldKey,
} from '../../lib/validation';

export function LoginPage() {
  const { signIn, signInWithGoogle, sendPasswordReset, profile, user } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useSessionDraft('login_email', '');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [capsLockOn, setCapsLockOn] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [diagnosticHints, setDiagnosticHints] = useState<string[]>([]);
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<AuthFieldKey, string>>>({});
  const [info, setInfo] = useState<string | null>(null);
  const busyRef = useRef(false);
  const [resetMode, setResetMode] = useSessionDraft('login_reset_mode', false);

  const emailTypo = detectEmailTypoSuggestion(email);

  useEffect(() => {
    // Public portal only redirects Customers & Sellers — Admin never logs in via Customer/Seller portal
    if (user && profile && profile.role !== 'admin') {
      if (profile.role === 'seller') navigate('/seller', { replace: true });
      else if (profile.status === 'suspended') navigate('/customer', { replace: true });
      else navigate('/', { replace: true });
    }
  }, [user, profile, navigate]);

  const handlePasswordKeyState = (e: React.KeyboardEvent<HTMLInputElement>) => {
    setCapsLockOn(e.getModifierState('CapsLock'));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setDiagnosticHints([]);
    setFieldErrors({});
    setInfo(null);

    const nextFieldErrors: Partial<Record<AuthFieldKey, string>> = {};
    const emailErr = validateEmailField(email);
    if (emailErr) nextFieldErrors.email = emailErr;

    if (!resetMode) {
      const passErr = validatePasswordField(password, 6);
      if (passErr) nextFieldErrors.password = passErr;
    }

    if (Object.keys(nextFieldErrors).length > 0) {
      setFieldErrors(nextFieldErrors);
      setError(
        nextFieldErrors.email && nextFieldErrors.password
          ? 'Both Email Address and Password need attention — check the highlighted inputs below.'
          : nextFieldErrors.email || nextFieldErrors.password || 'Check your inputs.'
      );
      return;
    }

    if (busyRef.current) return;
    busyRef.current = true;
    try {
      if (resetMode) {
        const res = await sendPasswordReset(email);
        if (res.error) {
          const diag = classifyAuthError(res.error, { email, portal: 'public' });
          setError(diag.message);
          setDiagnosticHints(diag.hints);
          if (diag.fields.includes('email')) {
            setFieldErrors({ email: 'Verify this Email Address before requesting reset.' });
          }
        } else {
          setInfo('Password reset link sent! Check your email inbox.');
        }
      } else {
        const res = await signIn(email, password, 'public');
        if (res.error) {
          const diag = classifyAuthError(res.error, { email, portal: 'public' });
          setError(diag.message);
          setDiagnosticHints(diag.hints);
          const mapped: Partial<Record<AuthFieldKey, string>> = {};
          if (diag.fields.includes('email')) {
            mapped.email =
              diag.message === 'Invalid credentials.'
                ? 'Verify your Email Address.'
                : 'Check email spelling or confirm your account exists.';
          }
          if (diag.fields.includes('password')) {
            mapped.password =
              diag.message === 'Invalid credentials.'
                ? 'Verify your Password.'
                : 'Incorrect password? Check Caps Lock or reset it.';
          }
          setFieldErrors(mapped);
        }
      }
    } finally {
      busyRef.current = false;
    }
  };

  return (
    <FloatingFoodBackdrop
      imageUrl="https://images.unsplash.com/photo-1565299624946-b28f40a0ae38?auto=format&fit=crop&w=1600&q=80"
      mobileTagline="Crave. Pin. Feast."
      footerSlot={
        <Link
          to="/admin/login"
          className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#6B7280] md:text-white/75 hover:text-[#1C1917] md:hover:text-white transition"
        >
          <ShieldCheck className="h-3.5 w-3.5" />
          Administrator Portal Login
        </Link>
      }
    >
      <div className="w-full space-y-5">
        <div className="hidden md:block">
          <HunGrabLogo variant="light-bg" size="lg" />
        </div>

        <div>
          <span className="inline-flex items-center rounded-full bg-[#FFF4ED] px-3 py-1 text-xs font-bold text-[#FF6B00]">
            Crave. Pin. Feast.
          </span>
          <h1 className="mt-3 text-2xl sm:text-3xl font-extrabold text-[#1C1917]">
            {resetMode ? 'Reset Password' : 'Welcome Back!'}
          </h1>
          <p className="mt-1 text-sm text-[#6B7280]">
            {resetMode
              ? 'Enter your registered Customer or Seller email to receive a reset link'
              : 'Sign in to order fresh local meals or manage your storefront'}
          </p>
        </div>

        {!isSupabaseConfigured && (
          <div className="rounded-xl bg-[#FFF4ED] border border-[#FF6B00]/25 p-3.5 text-xs text-[#1C1917]">
            <strong>Setup Required:</strong> Add <code>VITE_SUPABASE_URL</code> and{' '}
            <code>VITE_SUPABASE_ANON_KEY</code> to your <code>.env</code> file to enable live login.
          </div>
        )}

        {error && (
          <div className="rounded-2xl bg-red-50 border border-red-200 px-4 py-3 text-xs text-red-700 animate-hg-shake space-y-1.5">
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
        {info && (
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-xs font-semibold text-emerald-700">
            {info}
          </div>
        )}

        <form noValidate onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#1C1917] mb-1.5">
              Email Address
            </label>
            <div className="relative group">
              <Mail
                className={`absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 transition-colors z-10 ${
                  fieldErrors.email
                    ? 'text-red-500'
                    : 'text-[#6B7280] group-focus-within:text-[#FF6B00]'
                }`}
              />
              <input
                type="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (fieldErrors.email) {
                    setFieldErrors((prev) => ({ ...prev, email: undefined }));
                  }
                }}
                placeholder="juan@example.com"
                className={`w-full min-h-[48px] rounded-xl border pl-10 pr-3.5 py-2.5 text-sm ${
                  fieldErrors.email ? 'border-red-500 ring-2 ring-red-500/20' : ''
                }`}
              />
            </div>
            {fieldErrors.email && (
              <p className="mt-1 text-[11px] font-bold text-red-600">
                {fieldErrors.email}
              </p>
            )}
            {emailTypo && (
              <button
                type="button"
                onClick={() => setEmail(emailTypo)}
                className="mt-1 text-[11px] font-bold text-[#FF6B00] hover:underline cursor-pointer"
              >
                Did you mean {emailTypo}? Click to fix
              </button>
            )}
          </div>

          {!resetMode && (
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-semibold text-[#1C1917]">
                  Password
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setResetMode(true);
                    setError(null);
                    setDiagnosticHints([]);
                    setFieldErrors({});
                  }}
                  className="text-xs font-semibold text-[#FF6B00] hover:text-[#E55D00] hover:underline cursor-pointer"
                >
                  Forgot password?
                </button>
              </div>
              <div className="relative group">
                <Lock
                  className={`absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 transition-colors z-10 ${
                    fieldErrors.password
                      ? 'text-red-500'
                      : 'text-[#6B7280] group-focus-within:text-[#FF6B00]'
                  }`}
                />
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onKeyUp={handlePasswordKeyState}
                  onKeyDown={handlePasswordKeyState}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (fieldErrors.password) {
                      setFieldErrors((prev) => ({ ...prev, password: undefined }));
                    }
                  }}
                  placeholder="Enter your password"
                  className={`w-full min-h-[48px] rounded-xl border pl-10 pr-11 py-2.5 text-sm ${
                    fieldErrors.password ? 'border-red-500 ring-2 ring-red-500/20' : ''
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 text-[#6B7280] hover:text-[#1C1917] cursor-pointer"
                  aria-label="Toggle password visibility"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {capsLockOn && (
                <p className="mt-1 text-[11px] font-bold text-amber-600">
                  Caps Lock is currently ON — passwords are case-sensitive.
                </p>
              )}
              {fieldErrors.password && (
                <p className="mt-1 text-[11px] font-bold text-red-600">
                  {fieldErrors.password}
                </p>
              )}
            </div>
          )}

          <button
            type="submit"
            className="hg-shine w-full min-h-[48px] rounded-xl bg-[#FF6B00] hover:bg-[#E55D00] py-3 text-sm font-bold text-white shadow-lg shadow-[#FF6B00]/20 transition cursor-pointer"
          >
            {resetMode ? 'Send Reset Link' : 'Login'}
          </button>

          {resetMode && (
            <button
              type="button"
              onClick={() => setResetMode(false)}
              className="w-full min-h-[44px] text-center text-xs font-semibold text-[#6B7280] hover:text-[#1C1917] cursor-pointer"
            >
              Back to Login
            </button>
          )}
        </form>

        {!resetMode && (
          <div className="space-y-3">
            <div className="relative flex items-center justify-center">
              <div className="border-t border-[#E7E5E4] w-full" />
              <span className="bg-[#FCFBF9] px-3 text-[11px] font-semibold text-[#6B7280] whitespace-nowrap">
                or continue with
              </span>
              <div className="border-t border-[#E7E5E4] w-full" />
            </div>

            <GoogleSignInButton
              onClick={async () => {
                if (busyRef.current) return;
                setError(null);
                setDiagnosticHints([]);
                setFieldErrors({});
                busyRef.current = true;
                const res = await signInWithGoogle('customer', 'public');
                if (res.error) {
                  setError(res.error);
                  busyRef.current = false;
                }
              }}
            />
          </div>
        )}

        <div className="pt-4 border-t border-[#E7E5E4] text-center space-y-2">
          <p className="text-xs text-[#6B7280]">
            Don&apos;t have an account?{' '}
            <Link to="/register" className="font-bold text-[#FF6B00] hover:text-[#E55D00] hover:underline">
              Register here
            </Link>
          </p>
          <p className="text-[11px] text-[#6B7280]/80">
            By continuing, you agree to HunGrab&apos;s marketplace &amp; Cash-on-Delivery guidelines.
          </p>
        </div>
      </div>
    </FloatingFoodBackdrop>
  );
}
