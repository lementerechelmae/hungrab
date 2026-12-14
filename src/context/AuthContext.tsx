import type { User } from '@supabase/supabase-js';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { clearAllSessionDrafts } from '../hooks/useSessionDraft';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { uploadImageToStorage } from '../lib/storage';
import type { Profile, UserRole } from '../types/database';

export type LoginPortal = 'public' | 'admin';

interface AuthContextValue {
  user: User | null;
  profile: Profile | null;
  loading: boolean;
  signIn: (
    email: string,
    password: string,
    portal?: LoginPortal
  ) => Promise<{ error: string | null }>;
  signInWithGoogle: (
    intendedRole?: 'customer' | 'seller',
    portal?: LoginPortal
  ) => Promise<{ error: string | null }>;
  signUp: (params: {
    fullName: string;
    email: string;
    mobileNumber: string;
    password: string;
    role: 'customer' | 'seller';
    avatarFile?: File | null;
    defaultLat?: number | null;
    defaultLng?: number | null;
    defaultLocationLabel?: string | null;
  }) => Promise<{ error: string | null; userId?: string }>;
  signOut: () => Promise<void>;
  sendPasswordReset: (email: string) => Promise<{ error: string | null }>;
  refreshProfile: () => Promise<void>;
  hasRole: (roles: UserRole[]) => boolean;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const activeUserIdRef = useRef<string | null>(null);

  const fetchProfile = useCallback(async (userId: string) => {
    if (!isSupabaseConfigured) return null;
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle();

    if (error) {
      console.error('Error loading profile:', error.message);
      return null;
    }
    return data as Profile | null;
  }, []);

  const refreshProfile = useCallback(async () => {
    if (!user) {
      setProfile(null);
      return;
    }
    const p = await fetchProfile(user.id);
    setProfile(p);
  }, [fetchProfile, user]);

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setLoading(false);
      return;
    }

    let mounted = true;

    supabase.auth.getSession().then(async ({ data: { session } }) => {
      if (!mounted) return;
      const currentUser = session?.user ?? null;
      activeUserIdRef.current = currentUser?.id ?? null;
      setUser((prev) => (prev?.id === currentUser?.id ? prev : currentUser));
      if (currentUser) {
        const p = await fetchProfile(currentUser.id);
        if (mounted) setProfile(p);
      }
      if (mounted) setLoading(false);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (event, session) => {
      const currentUser = session?.user ?? null;
      const prevUserId = activeUserIdRef.current;
      activeUserIdRef.current = currentUser?.id ?? null;

      // Returning to browser tab fires TOKEN_REFRESHED / SIGNED_IN for same user:
      // never unmount dashboards or discard in-progress user inputs.
      if (event === 'TOKEN_REFRESHED' && currentUser?.id === prevUserId) {
        return;
      }

      setUser((prev) => (prev?.id === currentUser?.id ? prev : currentUser));
      if (currentUser) {
        const p = await fetchProfile(currentUser.id);
        setProfile((prev) => {
          if (
            prev &&
            p &&
            prev.id === p.id &&
            prev.updated_at === p.updated_at &&
            prev.status === p.status &&
            prev.role === p.role &&
            prev.avatar_url === p.avatar_url &&
            prev.full_name === p.full_name
          ) {
            return prev;
          }
          return p;
        });
      } else {
        setProfile(null);
      }
      setLoading(false);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [fetchProfile]);

  const signIn = async (
    email: string,
    password: string,
    portal: LoginPortal = 'public'
  ) => {
    if (!isSupabaseConfigured) {
      return { error: 'Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to .env.' };
    }
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (error) return { error: error.message };

    if (data.user) {
      const p = await fetchProfile(data.user.id);
      if (!p) {
        await supabase.auth.signOut();
        setUser(null);
        setProfile(null);
        return { error: 'Invalid credentials.' };
      }

      // Enforce strict portal isolation:
      // 1) Admin cannot log in through Customer & Seller portal -> say "Invalid credentials."
      if (portal === 'public' && p.role === 'admin') {
        await supabase.auth.signOut();
        setUser(null);
        setProfile(null);
        return { error: 'Invalid credentials.' };
      }

      // 2) Customer and Seller cannot log in through Admin portal
      if (portal === 'admin' && p.role !== 'admin') {
        await supabase.auth.signOut();
        setUser(null);
        setProfile(null);
        return {
          error:
            'Invalid administrator credentials — Customer and Seller accounts cannot access the Admin portal.',
        };
      }

      if (p.role === 'admin' && p.status === 'suspended') {
        await supabase.auth.signOut();
        setUser(null);
        setProfile(null);
        return { error: 'This administrator account has been suspended.' };
      }
      setProfile(p);
    }
    return { error: null };
  };

  const signInWithGoogle = async (
    intendedRole: 'customer' | 'seller' = 'customer',
    portal: LoginPortal = 'public'
  ) => {
    if (!isSupabaseConfigured) {
      return { error: 'Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to .env.' };
    }
    try {
      localStorage.setItem('hungrab_oauth_intended_role', intendedRole);
      localStorage.setItem('hungrab_oauth_portal', portal);
    } catch {
      // Ignore storage error
    }
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: `${window.location.origin}/auth/callback`,
        queryParams: {
          prompt: 'select_account',
        },
      },
    });
    return { error: error ? error.message : null };
  };

  const signUp: AuthContextValue['signUp'] = async ({
    fullName,
    email,
    mobileNumber,
    password,
    role,
    avatarFile,
    defaultLat,
    defaultLng,
    defaultLocationLabel,
  }) => {
    if (!isSupabaseConfigured) {
      return { error: 'Supabase is not configured. Configure .env before registering.' };
    }

    const safeRole: 'customer' | 'seller' = role === 'seller' ? 'seller' : 'customer';

    // Ensure any previous suspended/active session is cleared cleanly before creating a new user
    await supabase.auth.signOut().catch(() => {});

    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        emailRedirectTo: `${window.location.origin}/login`,
        data: {
          full_name: fullName.trim(),
          mobile_number: mobileNumber.trim(),
          role: safeRole,
        },
      },
    });

    if (error) return { error: error.message };

    // Wait briefly for handle_new_user trigger and optionally store pinned location + device avatar
    if (data.user && data.session) {
      const updates: Record<string, unknown> = {
        mobile_number: mobileNumber.trim(),
      };
      if (defaultLat != null && defaultLng != null) {
        updates.default_lat = defaultLat;
        updates.default_lng = defaultLng;
        updates.default_location_label = defaultLocationLabel ?? null;
      }
      if (avatarFile) {
        try {
          const up = await uploadImageToStorage('avatars', data.user.id, avatarFile);
          updates.avatar_url = up.publicUrl;
        } catch {
          // Non-blocking avatar upload fallback
        }
      }
      await supabase.from('profiles').update(updates).eq('id', data.user.id);
      const p = await fetchProfile(data.user.id);
      setProfile(p);
    }

    return { error: null, userId: data.user?.id };
  };

  const signOut = async () => {
    clearAllSessionDrafts();
    activeUserIdRef.current = null;
    await supabase.auth.signOut();
    setUser(null);
    setProfile(null);
  };

  const sendPasswordReset = async (email: string) => {
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    return { error: error ? error.message : null };
  };

  const hasRole = useCallback(
    (roles: UserRole[]) => Boolean(profile && roles.includes(profile.role)),
    [profile]
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        loading,
        signIn,
        signInWithGoogle,
        signUp,
        signOut,
        sendPasswordReset,
        refreshProfile,
        hasRole,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
