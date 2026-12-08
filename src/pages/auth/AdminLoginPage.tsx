import { Lock, Mail, ShieldAlert } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { HunGrabLogo } from '../../components/common/HunGrabLogo';
import { useAuth } from '../../context/AuthContext';

export function AdminLoginPage() {
  const { signIn, signOut, user, profile } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (user && profile) {
      if (profile.role === 'admin') {
        navigate('/admin', { replace: true });
      } else {
        setError('Access denied: This portal is strictly restricted to authorized HunGrab administrators.');
      }
    }
  }, [user, profile, navigate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await signIn(email, password);
      if (res.error) setError(res.error);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#0D0D10] p-4 relative overflow-hidden">
      <div className="pointer-events-none absolute -top-24 left-1/4 h-72 w-72 rounded-full bg-[#F97316]/20 blur-[120px] animate-hg-float" />
      <div className="pointer-events-none absolute -bottom-24 right-1/4 h-72 w-72 rounded-full bg-amber-500/15 blur-[120px] animate-hg-float-delayed" />

      <div className="relative z-10 w-full max-w-md rounded-3xl bg-zinc-900/90 backdrop-blur-xl border border-zinc-700/70 p-8 shadow-2xl text-white animate-hg-pop">
        <div className="flex flex-col items-center text-center">
          <HunGrabLogo variant="dark-bg" size="lg" />
          <div className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-orange-500/15 border border-orange-500/30 px-3 py-1 text-xs font-bold text-[#FB923C]">
            <ShieldAlert className="h-3.5 w-3.5" />
            Authorized Administrator Access
          </div>
          <h1 className="mt-3 text-xl font-extrabold">Admin Control Portal</h1>
          <p className="mt-1 text-xs text-zinc-400">
            Admin accounts cannot be created via public registration.
          </p>
        </div>

        {error && (
          <div className="mt-4 rounded-xl bg-red-500/15 border border-red-500/30 px-3.5 py-2.5 text-xs text-red-300">
            {error}
            {user && profile?.role !== 'admin' && (
              <button
                type="button"
                onClick={() => signOut()}
                className="block mt-2 underline font-bold text-white cursor-pointer"
              >
                Sign out current account
              </button>
            )}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
              Administrator Email
            </label>
            <div className="relative">
              <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-500" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@hungrab.com"
                className="w-full rounded-xl bg-zinc-800 border border-zinc-700 pl-10 pr-3.5 py-2.5 text-sm text-white focus:border-[#F97316] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
              Password
            </label>
            <div className="relative">
              <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-500" />
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter admin password"
                className="w-full rounded-xl bg-zinc-800 border border-zinc-700 pl-10 pr-3.5 py-2.5 text-sm text-white focus:border-[#F97316] focus:outline-none"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-xl bg-[#F97316] hover:bg-orange-600 py-2.5 text-sm font-bold text-white transition cursor-pointer disabled:opacity-60"
          >
            {submitting ? 'Authenticating...' : 'Access Admin Dashboard'}
          </button>
        </form>

        <div className="mt-6 text-center">
          <Link to="/login" className="text-xs text-zinc-400 hover:text-white">
            &larr; Return to Customer &amp; Seller Login
          </Link>
        </div>
      </div>
    </div>
  );
}
