import { AlertCircle, Eye, EyeOff, Lock } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FloatingFoodBackdrop } from '../../components/auth/FloatingFoodBackdrop';
import { HunGrabLogo } from '../../components/common/HunGrabLogo';
import { supabase } from '../../lib/supabase';
import {
  classifyAuthError,
  validatePasswordField,
  type AuthFieldKey,
} from '../../lib/validation';

export function ResetPasswordPage() {
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [capsLockOn, setCapsLockOn] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<AuthFieldKey, string>>>({});
  const [done, setDone] = useState(false);
  const [saving, setSaving] = useState(false);

  const handlePasswordKeyState = (e: React.KeyboardEvent<HTMLInputElement>) => {
    setCapsLockOn(e.getModifierState('CapsLock'));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFieldErrors({});

    const nextErrors: Partial<Record<AuthFieldKey, string>> = {};
    const passErr = validatePasswordField(password, 6);
    if (passErr) nextErrors.password = passErr;
    if (!confirm) {
      nextErrors.confirmPassword = 'Confirm Password is required — repeat your new password.';
    } else if (password !== confirm) {
      nextErrors.confirmPassword = 'Confirm Password does not match your New Password above.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      setError(
        nextErrors.password || nextErrors.confirmPassword || 'Check the highlighted password fields.'
      );
      return;
    }

    setSaving(true);
    try {
      const { error: err } = await supabase.auth.updateUser({ password });
      if (err) {
        const diag = classifyAuthError(err.message, { portal: 'reset' });
        setError(diag.message);
        setFieldErrors({ password: diag.message });
      } else {
        setDone(true);
        setTimeout(() => navigate('/login'), 1500);
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <FloatingFoodBackdrop
      imageUrl="https://images.unsplash.com/photo-1555939594-58d7cb561ad1?auto=format&fit=crop&w=1400&q=80"
      mobileTagline="Update your HunGrab password"
      showcaseTitle="Fresh Start. Secure Access."
      showcaseSubtitle="Choose a strong new password to get back to ordering and managing your store."
    >
      <div className="w-full space-y-5">
        <div className="hidden md:block">
          <HunGrabLogo variant="light-bg" size="lg" />
        </div>

        <div>
          <span className="inline-flex items-center rounded-full bg-[#FFF4ED] px-3 py-1 text-xs font-bold text-[#FF6B00]">
            Account Recovery
          </span>
          <h1 className="mt-3 text-2xl sm:text-3xl font-extrabold text-[#1C1917]">
            Set New Password
          </h1>
          <p className="mt-1 text-sm text-[#6B7280]">
            Enter a new password with at least 6 characters.
          </p>
        </div>

        {error && (
          <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-xs font-bold text-red-700 flex items-center gap-1.5 animate-hg-shake">
            <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
            <span>{error}</span>
          </div>
        )}
        {done && (
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs font-semibold text-emerald-700">
            Password updated! Redirecting to login...
          </div>
        )}

        <form noValidate onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#1C1917] mb-1.5">
              New Password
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

          <div>
            <label className="block text-xs font-semibold text-[#1C1917] mb-1.5">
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
                value={confirm}
                onChange={(e) => {
                  setConfirm(e.target.value);
                  setFieldErrors((prev) => ({ ...prev, confirmPassword: undefined }));
                }}
                placeholder="Repeat new password"
                className={`w-full min-h-[48px] rounded-xl border pl-10 pr-3 py-2.5 text-sm ${
                  fieldErrors.confirmPassword ? 'border-red-500 ring-2 ring-red-500/20' : ''
                }`}
              />
            </div>
            {confirm.length > 0 && confirm !== password && (
              <p className="mt-1 text-[11px] font-bold text-red-600">
                Passwords do not match yet.
              </p>
            )}
            {fieldErrors.confirmPassword && confirm === password && (
              <p className="mt-1 text-[11px] font-bold text-red-600">
                {fieldErrors.confirmPassword}
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={saving}
            className="hg-shine w-full min-h-[48px] rounded-xl bg-[#FF6B00] hover:bg-[#E55D00] py-3 text-sm font-bold text-white shadow-lg shadow-[#FF6B00]/20 transition cursor-pointer disabled:opacity-60"
          >
            {saving ? 'Updating...' : 'Update Password'}
          </button>
        </form>
      </div>
    </FloatingFoodBackdrop>
  );
}
