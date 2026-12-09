import { AlertCircle, Eye, EyeOff, Lock } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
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
    <div className="min-h-screen flex items-center justify-center bg-[#18181B] p-4">
      <div className="w-full max-w-md rounded-3xl bg-white p-7 shadow-2xl">
        <div className="flex flex-col items-center text-center">
          <HunGrabLogo variant="light-bg" size="md" />
          <h1 className="mt-4 text-xl font-extrabold text-zinc-900">
            Set New Password
          </h1>
        </div>

        {error && (
          <div className="mt-4 rounded-xl bg-red-50 border border-red-200 p-3 text-xs font-bold text-red-700 flex items-center gap-1.5 animate-hg-shake">
            <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
            <span>{error}</span>
          </div>
        )}
        {done && (
          <div className="mt-4 rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-700">
            Password updated! Redirecting to login...
          </div>
        )}

        <form noValidate onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-zinc-700 mb-1">
              New Password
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
                className={`w-full rounded-xl border pl-10 pr-10 py-2.5 text-sm focus:outline-none ${
                  fieldErrors.password
                    ? 'border-red-500 ring-2 ring-red-500/20'
                    : 'border-zinc-300 focus:border-[#F97316]'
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
                value={confirm}
                onChange={(e) => {
                  setConfirm(e.target.value);
                  setFieldErrors((prev) => ({ ...prev, confirmPassword: undefined }));
                }}
                placeholder="Repeat new password"
                className={`w-full rounded-xl border pl-10 pr-3 py-2.5 text-sm focus:outline-none ${
                  fieldErrors.confirmPassword
                    ? 'border-red-500 ring-2 ring-red-500/20'
                    : 'border-zinc-300 focus:border-[#F97316]'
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
            className="w-full rounded-xl bg-[#F97316] py-2.5 text-sm font-bold text-white hover:bg-orange-600 cursor-pointer"
          >
            {saving ? 'Updating...' : 'Update Password'}
          </button>
        </form>
      </div>
    </div>
  );
}
