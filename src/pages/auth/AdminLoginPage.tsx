import {
  AlertCircle,
  Eye,
  EyeOff,
  Lock,
  Mail,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Terminal,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { GoogleSignInButton } from '../../components/auth/GoogleSignInButton';
import { HunGrabLogo } from '../../components/common/HunGrabLogo';
import { Tilt4DCard } from '../../components/common/Tilt4DCard';
import { useAuth } from '../../context/AuthContext';
import {
  classifyAuthError,
  detectEmailTypoSuggestion,
  validateEmailField,
  validatePasswordField,
  type AuthFieldKey,
} from '../../lib/validation';

export function AdminLoginPage() {
  const { signIn, signInWithGoogle, signOut, user, profile } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [capsLockOn, setCapsLockOn] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [diagnosticHints, setDiagnosticHints] = useState<string[]>([]);
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<AuthFieldKey, string>>>({});
  const [submitting, setSubmitting] = useState(false);

  const emailTypo = detectEmailTypoSuggestion(email);

  useEffect(() => {
    if (user && profile) {
      if (profile.role === 'admin' && profile.status === 'active') {
        navigate('/admin', { replace: true });
      } else if (profile.role === 'admin' && profile.status === 'suspended') {
        setError('This administrator account has been suspended.');
      } else {
        setError(
          'Access denied: Customer and Seller accounts cannot access the Admin portal.'
        );
      }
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

    const nextErrors: Partial<Record<AuthFieldKey, string>> = {};
    const emailErr = validateEmailField(email);
    if (emailErr) nextErrors.email = emailErr;
    const passErr = validatePasswordField(password, 6);
    if (passErr) nextErrors.password = passErr;

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      setError(
        nextErrors.email && nextErrors.password
          ? 'Both Administrator Email and Password require fixes below.'
          : nextErrors.email || nextErrors.password || 'Check your inputs.'
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await signIn(email, password, 'admin');
      if (res.error) {
        const diag = classifyAuthError(res.error, { email, portal: 'admin' });
        setError(diag.message);
        setDiagnosticHints(diag.hints);
        const mapped: Partial<Record<AuthFieldKey, string>> = {};
        if (diag.fields.includes('email')) {
          mapped.email = 'Verify your Administrator Email and role permissions.';
        }
        if (diag.fields.includes('password')) {
          mapped.password = 'Check your Administrator Password and Caps Lock.';
        }
        setFieldErrors(mapped);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleAdmin = async () => {
    setError(null);
    setDiagnosticHints([]);
    setFieldErrors({});
    setSubmitting(true);
    try {
      const res = await signInWithGoogle('customer', 'admin');
      if (res.error) setError(res.error);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="min-h-screen flex flex-col items-center justify-center bg-[#09090C] p-4 relative overflow-hidden"
      style={{
        backgroundImage:
          'radial-gradient(rgba(249, 115, 22, 0.14) 1px, transparent 1px)',
        backgroundSize: '28px 28px',
      }}
    >
      {/* 4D Aurora Ambient Spheres */}
      <div className="pointer-events-none absolute -top-24 left-1/4 h-80 w-80 rounded-full bg-[#F97316]/25 blur-[130px] animate-hg-aurora" />
      <div className="pointer-events-none absolute -bottom-24 right-1/4 h-80 w-80 rounded-full bg-amber-500/20 blur-[130px] animate-hg-float-delayed" />
      <div className="pointer-events-none absolute top-1/2 -left-16 h-64 w-64 rounded-full bg-rose-500/15 blur-[110px] animate-hg-float" />

      {/* Floating 3D Telemetry Chips */}
      <div className="relative z-10 mb-4 flex flex-wrap items-center justify-center gap-2 animate-hg-pop">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-zinc-900/90 border border-zinc-700/80 px-3 py-1 text-[11px] font-bold text-emerald-400 shadow-lg backdrop-blur-md">
          <ShieldCheck className="h-3.5 w-3.5" /> Zero-Trust RLS
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-zinc-900/90 border border-zinc-700/80 px-3 py-1 text-[11px] font-bold text-amber-300 shadow-lg backdrop-blur-md">
          <Terminal className="h-3.5 w-3.5" /> 3NF PostgreSQL
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-zinc-900/90 border border-orange-500/40 px-3 py-1 text-[11px] font-bold text-[#FB923C] shadow-lg backdrop-blur-md">
          <Sparkles className="h-3.5 w-3.5" /> 4D Admin Vault
        </span>
      </div>

      <Tilt4DCard
        maxTilt={8}
        glowColor="rgba(249, 115, 22, 0.28)"
        className="relative z-10 w-full max-w-md rounded-3xl animate-hg-pop"
      >
        <div className="relative overflow-hidden rounded-3xl bg-zinc-900/88 backdrop-blur-2xl border border-zinc-700/80 p-8 shadow-[0_25px_70px_-15px_rgba(249,115,22,0.28)] text-white">
          {/* Cyber Scanline Beam */}
          <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-transparent via-[#F97316] to-transparent animate-hg-scan" />

          <div className="flex flex-col items-center text-center">
            <HunGrabLogo variant="dark-bg" size="lg" />
            <div className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-orange-500/15 border border-orange-500/35 px-3 py-1 text-xs font-bold text-[#FB923C]">
              <ShieldAlert className="h-3.5 w-3.5" />
              Authorized Administrator Access
            </div>
            <h1 className="mt-3 text-xl font-extrabold tracking-tight">Admin Control Portal</h1>
            <p className="mt-1 text-xs text-zinc-400">
              Admin accounts cannot be created via public registration.
            </p>
          </div>

          {error && (
            <div className="mt-4 rounded-2xl bg-red-500/15 border border-red-500/40 px-3.5 py-3 text-xs text-red-200 animate-hg-shake space-y-1.5">
              <p className="font-extrabold flex items-center gap-1.5 text-red-300">
                <AlertCircle className="h-4 w-4 shrink-0" />
                {error}
              </p>
              {diagnosticHints.length > 0 && (
                <ul className="list-disc pl-5 text-[11px] text-red-200/90 space-y-0.5">
                  {diagnosticHints.map((h) => (
                    <li key={h}>{h}</li>
                  ))}
                </ul>
              )}
              {user && profile?.role !== 'admin' && (
                <button
                  type="button"
                  onClick={() => signOut()}
                  className="block mt-2 underline font-bold text-white cursor-pointer"
                >
                  Sign out current non-admin account
                </button>
              )}
            </div>
          )}

          <form noValidate onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
                Administrator Email
              </label>
              <div className="relative">
                <Mail
                  className={`absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 ${
                    fieldErrors.email ? 'text-red-400' : 'text-zinc-500'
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
                  placeholder="admin@hungrab.com"
                  className={`w-full rounded-xl bg-zinc-800/90 border pl-10 pr-3.5 py-2.5 text-sm text-white transition focus:outline-none focus:ring-4 ${
                    fieldErrors.email
                      ? 'border-red-500 focus:border-red-500 focus:ring-red-500/25'
                      : 'border-zinc-700 focus:border-[#F97316] focus:ring-orange-500/20'
                  }`}
                />
              </div>
              {fieldErrors.email && (
                <p className="mt-1 text-[11px] font-bold text-red-400">
                  {fieldErrors.email}
                </p>
              )}
              {emailTypo && (
                <button
                  type="button"
                  onClick={() => setEmail(emailTypo)}
                  className="mt-1 text-[11px] font-bold text-[#FB923C] hover:underline cursor-pointer"
                >
                  Did you mean {emailTypo}? Click to fix
                </button>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
                Password
              </label>
              <div className="relative">
                <Lock
                  className={`absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 ${
                    fieldErrors.password ? 'text-red-400' : 'text-zinc-500'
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
                  placeholder="Enter admin password"
                  className={`w-full rounded-xl bg-zinc-800/90 border pl-10 pr-10 py-2.5 text-sm text-white transition focus:outline-none focus:ring-4 ${
                    fieldErrors.password
                      ? 'border-red-500 focus:border-red-500 focus:ring-red-500/25'
                      : 'border-zinc-700 focus:border-[#F97316] focus:ring-orange-500/20'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-white cursor-pointer"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {capsLockOn && (
                <p className="mt-1 text-[11px] font-bold text-amber-400">
                  Caps Lock is ON — verify password casing.
                </p>
              )}
              {fieldErrors.password && (
                <p className="mt-1 text-[11px] font-bold text-red-400">
                  {fieldErrors.password}
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="hg-shine w-full rounded-xl bg-gradient-to-r from-[#F97316] to-amber-500 hover:from-orange-500 hover:to-amber-400 py-2.5 text-sm font-extrabold text-white shadow-lg shadow-orange-500/25 transition cursor-pointer disabled:opacity-60"
            >
              {submitting ? 'Authenticating Vault...' : 'Access Admin Dashboard'}
            </button>
          </form>

          <div className="my-5 flex items-center gap-3">
            <div className="h-px flex-1 bg-zinc-800" />
            <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">
              or SSO
            </span>
            <div className="h-px flex-1 bg-zinc-800" />
          </div>

          <GoogleSignInButton
            onClick={handleGoogleAdmin}
            disabled={submitting}
            label="Continue with Google (Existing Admins)"
          />
        </div>
      </Tilt4DCard>
    </div>
  );
}
