import { AlertCircle, Eye, EyeOff, Lock, Mail, Sparkles } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { FloatingFoodBackdrop } from '../../components/auth/FloatingFoodBackdrop';
import { GoogleSignInButton } from '../../components/auth/GoogleSignInButton';
import { HunGrabLogo } from '../../components/common/HunGrabLogo';
import { Tilt4DCard } from '../../components/common/Tilt4DCard';
import { useAuth } from '../../context/AuthContext';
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

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [capsLockOn, setCapsLockOn] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [diagnosticHints, setDiagnosticHints] = useState<string[]>([]);
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<AuthFieldKey, string>>>({});
  const [info, setInfo] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [resetMode, setResetMode] = useState(false);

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

    setSubmitting(true);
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
      setSubmitting(false);
    }
  };

  return (
    <FloatingFoodBackdrop imageUrl="https://images.unsplash.com/photo-1565299624946-b28f40a0ae38?auto=format&fit=crop&w=1600&q=80">
      <Tilt4DCard
        maxTilt={5}
        glowColor="rgba(249, 115, 22, 0.22)"
        className="w-full max-w-md rounded-3xl"
      >
        <div className="w-full rounded-3xl bg-white/92 backdrop-blur-xl p-7 sm:p-8 shadow-2xl border border-white/60 hg-4d-glass">
          <div className="flex flex-col items-center text-center">
            <HunGrabLogo variant="light-bg" size="lg" />
            <span className="mt-3 inline-flex items-center gap-1 rounded-full bg-orange-50 border border-orange-200 px-2.5 py-0.5 text-[10px] font-extrabold text-[#F97316]">
              <Sparkles className="h-3 w-3" /> Crave. Pin. Feast.
            </span>
            <h1 className="mt-2.5 text-2xl font-extrabold text-zinc-900">
              {resetMode ? 'Reset Password' : 'Welcome Back!'}
            </h1>
            <p className="mt-1 text-sm text-zinc-500">
              {resetMode
                ? 'Enter your registered Customer or Seller email to reset'
                : 'Customer & Seller Portal — Sign in to continue'}
            </p>
          </div>

          {!isSupabaseConfigured && (
            <div className="mt-4 rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-800">
              <strong>Setup Required:</strong> Add <code>VITE_SUPABASE_URL</code> and{' '}
              <code>VITE_SUPABASE_ANON_KEY</code> to your <code>.env</code> file to enable live login.
            </div>
          )}

          {error && (
            <div className="mt-4 rounded-2xl bg-red-50 border border-red-200 px-3.5 py-3 text-xs text-red-700 animate-hg-shake space-y-1.5">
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
          {info && (
            <div className="mt-4 rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs font-medium text-emerald-700">
              {info}
            </div>
          )}

          <form noValidate onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                Email Address
              </label>
              <div className="relative group">
                <Mail
                  className={`absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 transition-colors z-10 ${
                    fieldErrors.email
                      ? 'text-red-500'
                      : 'text-zinc-400 group-focus-within:text-[#F97316]'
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
                  className={`w-full rounded-xl border bg-zinc-50/50 focus:bg-white pl-10 pr-3.5 py-2.5 text-sm ${
                    fieldErrors.email
                      ? 'border-red-500 ring-2 ring-red-500/20'
                      : 'border-zinc-300'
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
                  className="mt-1 text-[11px] font-bold text-[#F97316] hover:underline cursor-pointer"
                >
                  Did you mean {emailTypo}? Click to fix
                </button>
              )}
            </div>

            {!resetMode && (
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-semibold text-zinc-700">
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
                    className="text-xs font-semibold text-[#F97316] hover:underline cursor-pointer"
                  >
                    Forgot password?
                  </button>
                </div>
                <div className="relative group">
                  <Lock
                    className={`absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 transition-colors z-10 ${
                      fieldErrors.password
                        ? 'text-red-500'
                        : 'text-zinc-400 group-focus-within:text-[#F97316]'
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
                    className={`w-full rounded-xl border bg-zinc-50/50 focus:bg-white pl-10 pr-10 py-2.5 text-sm ${
                      fieldErrors.password
                        ? 'border-red-500 ring-2 ring-red-500/20'
                        : 'border-zinc-300'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700 cursor-pointer"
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
              disabled={submitting}
              className="hg-shine w-full rounded-xl bg-[#F97316] hover:bg-orange-600 py-2.5 text-sm font-bold text-white shadow-lg shadow-orange-500/25 transition cursor-pointer disabled:opacity-60"
            >
              {submitting
                ? 'Please wait...'
                : resetMode
                  ? 'Send Reset Link'
                  : 'Login'}
            </button>

            {resetMode && (
              <button
                type="button"
                onClick={() => setResetMode(false)}
                className="w-full text-center text-xs font-semibold text-zinc-600 hover:text-zinc-900 cursor-pointer"
              >
                Back to Login
              </button>
            )}
          </form>

          {!resetMode && (
            <div className="mt-5 space-y-3">
              <div className="relative flex items-center justify-center">
                <div className="border-t border-zinc-200 w-full" />
                <span className="bg-white px-3 text-[11px] font-semibold text-zinc-400 whitespace-nowrap">
                  or continue with
                </span>
                <div className="border-t border-zinc-200 w-full" />
              </div>

              <GoogleSignInButton
                disabled={submitting}
                onClick={async () => {
                  setError(null);
                  setDiagnosticHints([]);
                  setFieldErrors({});
                  setSubmitting(true);
                  const res = await signInWithGoogle('customer', 'public');
                  if (res.error) {
                    setError(res.error);
                    setSubmitting(false);
                  }
                }}
              />
            </div>
          )}

          <div className="mt-6 pt-5 border-t border-zinc-100 text-center">
            <p className="text-xs text-zinc-600">
              Don&apos;t have an account?{' '}
              <Link to="/register" className="font-bold text-[#F97316] hover:underline">
                Register here
              </Link>
            </p>
          </div>
        </div>
      </Tilt4DCard>
    </FloatingFoodBackdrop>
  );
}
