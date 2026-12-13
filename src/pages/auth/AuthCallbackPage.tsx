import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { HunGrabLogo } from '../../components/common/HunGrabLogo';
import { useAuth } from '../../context/AuthContext';
import { supabase } from '../../lib/supabase';

export function AuthCallbackPage() {
  const { user, profile, loading, signOut, refreshProfile } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const [originPortal, setOriginPortal] = useState<'public' | 'admin'>(() => {
    try {
      return localStorage.getItem('hungrab_oauth_portal') === 'admin' ? 'admin' : 'public';
    } catch {
      return 'public';
    }
  });

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    const errDesc =
      params.get('error_description') ||
      hashParams.get('error_description') ||
      params.get('error') ||
      hashParams.get('error');

    if (errDesc) {
      setError(errDesc);
    }
  }, []);

  useEffect(() => {
    if (loading || error) return;

    if (!user) {
      const timer = setTimeout(() => {
        navigate('/login', { replace: true });
      }, 2500);
      return () => clearTimeout(timer);
    }

    if (!profile) return;

    const finalizeOAuth = async () => {
      let portal: 'public' | 'admin' = 'public';
      try {
        portal = localStorage.getItem('hungrab_oauth_portal') === 'admin' ? 'admin' : 'public';
        localStorage.removeItem('hungrab_oauth_portal');
      } catch {
        // Ignore storage error
      }
      setOriginPortal(portal);

      // Strict portal isolation for Google SSO too:
      // 1) Admins cannot sign in via Customer/Seller portal -> "Invalid credentials."
      if (portal === 'public' && profile.role === 'admin') {
        localStorage.removeItem('hungrab_oauth_intended_role');
        await signOut();
        setError('Invalid credentials.');
        return;
      }

      // 2) Customers & Sellers cannot sign in via Admin portal
      if (portal === 'admin' && profile.role !== 'admin') {
        localStorage.removeItem('hungrab_oauth_intended_role');
        await signOut();
        setError(
          'Invalid administrator credentials — Customer and Seller accounts cannot access the Admin portal.'
        );
        return;
      }

      if (profile.status === 'suspended') {
        if (profile.role === 'admin') {
          await signOut();
          setError('Your administrator account has been suspended.');
          return;
        }
        // Route suspended sellers & customers directly to their recovery / new-registration portal
        navigate(profile.role === 'seller' ? '/seller' : '/customer', {
          replace: true,
        });
        return;
      }

      let finalRole = profile.role;

      try {
        const intended = localStorage.getItem('hungrab_oauth_intended_role');
        if (intended === 'seller' && profile.role === 'customer') {
          const { error: rpcErr } = await supabase.rpc('activate_seller_onboarding');
          if (!rpcErr) {
            finalRole = 'seller';
            await refreshProfile();
          }
        }
        localStorage.removeItem('hungrab_oauth_intended_role');

        const googleAvatar =
          (user.user_metadata?.avatar_url as string | undefined) ||
          (user.user_metadata?.picture as string | undefined);
        const pinnedRaw = localStorage.getItem('hungrab_oauth_pinned_location');
        const profileUpdates: Record<string, unknown> = {};

        if (!profile.avatar_url && googleAvatar) {
          profileUpdates.avatar_url = googleAvatar;
        }

        if (pinnedRaw) {
          const pinned = JSON.parse(pinnedRaw) as {
            lat: number;
            lng: number;
            label?: string;
          };
          profileUpdates.default_lat = pinned.lat;
          profileUpdates.default_lng = pinned.lng;
          profileUpdates.default_location_label = pinned.label ?? null;
          localStorage.removeItem('hungrab_oauth_pinned_location');
        }

        if (Object.keys(profileUpdates).length > 0) {
          await supabase.from('profiles').update(profileUpdates).eq('id', user.id);
          await refreshProfile();
        }
      } catch {
        // Non-blocking storage cleanup
      }

      const needsCompletion =
        finalRole !== 'admin' &&
        (!profile.mobile_number ||
          profile.mobile_number.trim().length < 7 ||
          (finalRole === 'customer' &&
            profile.default_lat == null &&
            profile.default_lng == null));

      if (needsCompletion) {
        navigate('/complete-profile', { replace: true });
        return;
      }

      if (finalRole === 'admin') navigate('/admin', { replace: true });
      else if (finalRole === 'seller') navigate('/seller', { replace: true });
      else navigate('/', { replace: true });
    };

    void finalizeOAuth();
  }, [error, loading, navigate, profile, refreshProfile, signOut, user]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#FCFBF9] p-4">
      <div className="w-full max-w-md rounded-3xl bg-white border border-[#E7E5E4] p-8 hg-warm-shadow text-center space-y-4">
        <div className="flex justify-center">
          <HunGrabLogo variant="light-bg" size="lg" />
        </div>

        {error ? (
          <>
            <h1 className="text-lg font-extrabold text-red-600">
              Google Sign-In Failed
            </h1>
            <p className="text-xs text-[#6B7280] leading-relaxed">{error}</p>
            <Link
              to={originPortal === 'admin' ? '/admin/login' : '/login'}
              className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[#FF6B00] hover:bg-[#E55D00] px-5 py-2.5 text-xs font-bold text-white transition"
            >
              {originPortal === 'admin' ? 'Back to Admin Portal' : 'Back to Login'}
            </Link>
          </>
        ) : (
          <>
            <div className="mx-auto h-10 w-10 rounded-full border-4 border-[#FF6B00] border-t-transparent animate-spin" />
            <h1 className="text-base font-extrabold text-[#1C1917]">
              Signing you in with Google...
            </h1>
            <p className="text-xs text-[#6B7280]">
              Setting up your HunGrab account and redirecting you now.
            </p>
          </>
        )}
      </div>
    </div>
  );
}
