import {
  AlertCircle,
  Eye,
  EyeOff,
  Lock,
  Mail,
  ShieldAlert,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FloatingFoodBackdrop } from '../../components/auth/FloatingFoodBackdrop';
import { GoogleSignInButton } from '../../components/auth/GoogleSignInButton';
import { HunGrabLogo } from '../../components/common/HunGrabLogo';
import { useAuth } from '../../context/AuthContext';
import { useSessionDraft } from '../../hooks/useSessionDraft';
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

  const [email, setEmail] = useSessionDraft('admin_login_email', '');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [capsLockOn, setCapsLockOn] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [diagnosticHints, setDiagnosticHints] = useState<string[]>([]);
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<AuthFieldKey, string>>>({});
  const busyRef = useRef(false);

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

    if (busyRef.current) return;
    busyRef.current = true;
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
      busyRef.current = false;
    }
  };

  const handleGoogleAdmin = async () => {
    if (busyRef.current) return;
    setError(null);
    setDiagnosticHints([]);
    setFieldErrors({});
    busyRef.current = true;
    try {
      const res = await signInWithGoogle('customer', 'admin');
      if (res.error) setError(res.error);
    } finally {
      busyRef.current = false;
    }
  };

  return (
    <FloatingFoodBackdrop
      imageUrl="https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=1500&q=80"
      mobileTagline="Authorized Administrator Portal"
      showcaseTitle="HunGrab Platform Command"
      showcaseSubtitle="Zero-Trust RLS enforcement across 3NF PostgreSQL vendors, menus, transactions, and compliance audits."
      theme="admin"
    >
      <div className="w-full space-y-5">
        <div className="hidden md:block">
          <HunGrabLogo variant="light-bg" size="lg" />
        </div>

        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FFF4ED] px-3 py-1 text-xs font-bold text-[#FF6B00]">
            <ShieldAlert className="h-3.5 w-3.5" />
            Authorized Administrator Access
          </span>
          <h1 className="mt-3 text-2xl sm:text-3xl font-extrabold text-[#1C1917]">
            Admin Control Portal
          </h1>
          <p className="mt-1 text-sm text-[#6B7280]">
            Admin accounts cannot be created via public registration.
          </p>
        </div>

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
            {user && profile?.role !== 'admin' && (
              <button
                type="button"
                onClick={() => signOut()}
                className="block mt-2 underline font-bold text-[#1C1917] cursor-pointer"
              >
                Sign out current non-admin account
              </button>
            )}
          </div>
        )}

        <form noValidate onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#1C1917] mb-1.5">
              Administrator Email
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
                placeholder="admin@hungrab.com"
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

          <div>
            <label className="block text-xs font-semibold text-[#1C1917] mb-1.5">
              Password
            </label>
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
                placeholder="Enter admin password"
                className={`w-full min-h-[48px] rounded-xl border pl-10 pr-11 py-2.5 text-sm ${
                  fieldErrors.password ? 'border-red-500 ring-2 ring-red-500/20' : ''
                }`}
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 text-[#6B7280] hover:text-[#1C1917] cursor-pointer"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            {capsLockOn && (
              <p className="mt-1 text-[11px] font-bold text-amber-600">
                Caps Lock is ON — verify password casing.
              </p>
            )}
            {fieldErrors.password && (
              <p className="mt-1 text-[11px] font-bold text-red-600">
                {fieldErrors.password}
              </p>
            )}
          </div>

          <button
            type="submit"
            className="hg-led-btn hg-shine w-full min-h-[48px] rounded-xl bg-[#FF6B00] hover:bg-[#E55D00] py-3 text-sm font-bold text-white transition cursor-pointer"
          >
            Access Admin Dashboard
          </button>
        </form>

        <div className="space-y-3">
          <div className="relative flex items-center justify-center">
            <div className="border-t border-[#E7E5E4] w-full" />
            <span className="bg-[#FCFBF9] px-3 text-[11px] font-semibold text-[#6B7280] whitespace-nowrap">
              or SSO
            </span>
            <div className="border-t border-[#E7E5E4] w-full" />
          </div>

          <GoogleSignInButton
            onClick={handleGoogleAdmin}
            label="Continue with Google (Existing Admins)"
          />
        </div>
      </div>
    </FloatingFoodBackdrop>
  );
}
