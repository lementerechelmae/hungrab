import { Eye, EyeOff, Lock, Mail, ShieldCheck, Sparkles } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { FloatingFoodBackdrop } from '../../components/auth/FloatingFoodBackdrop';
import { GoogleSignInButton } from '../../components/auth/GoogleSignInButton';
import { HunGrabLogo } from '../../components/common/HunGrabLogo';
import { Tilt4DCard } from '../../components/common/Tilt4DCard';
import { useAuth } from '../../context/AuthContext';
import { isSupabaseConfigured } from '../../lib/supabase';

export function LoginPage() {
  const { signIn, signInWithGoogle, sendPasswordReset, profile, user } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [resetMode, setResetMode] = useState(false);

  useEffect(() => {
    if (user && profile) {
      if (profile.role === 'admin') navigate('/admin', { replace: true });
      else if (profile.role === 'seller') navigate('/seller', { replace: true });
      else if (profile.status === 'suspended') navigate('/customer', { replace: true });
      else navigate('/', { replace: true });
    }
  }, [user, profile, navigate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);

    if (!email.trim() || (!resetMode && !password)) {
      setError('Please enter both your email address and password.');
      return;
    }

    setSubmitting(true);
    try {
      if (resetMode) {
        const res = await sendPasswordReset(email);
        if (res.error) setError(res.error);
        else setInfo('Password reset link sent! Check your email inbox.');
      } else {
        const res = await signIn(email, password);
        if (res.error) setError(res.error);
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
              ? 'Enter your registered email to receive a reset link'
              : 'Sign in to continue ordering & managing'}
          </p>
        </div>

        {!isSupabaseConfigured && (
          <div className="mt-4 rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-800">
            <strong>Setup Required:</strong> Add <code>VITE_SUPABASE_URL</code> and{' '}
            <code>VITE_SUPABASE_ANON_KEY</code> to your <code>.env</code> file to enable live login.
          </div>
        )}

        {error && (
          <div className="mt-4 rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs font-medium text-red-700">
            {error}
          </div>
        )}
        {info && (
          <div className="mt-4 rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs font-medium text-emerald-700">
            {info}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
              Email Address
            </label>
            <div className="relative group">
              <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400 group-focus-within:text-[#F97316] transition-colors z-10" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="juan@example.com"
                className="w-full rounded-xl border border-zinc-300 bg-zinc-50/50 focus:bg-white pl-10 pr-3.5 py-2.5 text-sm"
              />
            </div>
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
                  }}
                  className="text-xs font-semibold text-[#F97316] hover:underline cursor-pointer"
                >
                  Forgot password?
                </button>
              </div>
              <div className="relative group">
                <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400 group-focus-within:text-[#F97316] transition-colors z-10" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full rounded-xl border border-zinc-300 bg-zinc-50/50 focus:bg-white pl-10 pr-10 py-2.5 text-sm"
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
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-xl bg-[#F97316] hover:bg-orange-600 py-2.5 text-sm font-bold text-white shadow-lg shadow-orange-500/25 transition cursor-pointer disabled:opacity-60"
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
                setSubmitting(true);
                const res = await signInWithGoogle('customer');
                if (res.error) {
                  setError(res.error);
                  setSubmitting(false);
                }
              }}
            />
          </div>
        )}

        <div className="mt-6 pt-5 border-t border-zinc-100 text-center space-y-2.5">
          <p className="text-xs text-zinc-600">
            Don&apos;t have an account?{' '}
            <Link to="/register" className="font-bold text-[#F97316] hover:underline">
              Register here
            </Link>
          </p>
          <Link
            to="/admin/login"
            className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-zinc-400 hover:text-zinc-700 transition"
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            Administrator Portal Login
          </Link>
        </div>
        </div>
      </Tilt4DCard>
    </FloatingFoodBackdrop>
  );
}
