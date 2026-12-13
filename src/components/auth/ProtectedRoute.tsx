import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import type { UserRole } from '../../types/database';

interface ProtectedRouteProps {
  allowedRoles: UserRole[];
  children: React.ReactNode;
}

export function ProtectedRoute({ allowedRoles, children }: ProtectedRouteProps) {
  const { user, profile, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#FCFBF9]">
        <div className="flex flex-col items-center gap-3">
          <div className="h-10 w-10 rounded-full border-4 border-[#FF6B00] border-t-transparent animate-spin" />
          <p className="text-sm font-semibold text-[#6B7280]">Verifying access...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    const loginTarget = allowedRoles.includes('admin') && allowedRoles.length === 1
      ? '/admin/login'
      : '/login';
    return <Navigate to={loginTarget} state={{ from: location }} replace />;
  }

  if (!profile) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#FCFBF9] p-6">
        <div className="max-w-md rounded-2xl bg-white border border-[#E7E5E4] p-6 hg-warm-shadow text-center">
          <h2 className="text-lg font-display font-bold text-[#1C1917]">Setting up your profile...</h2>
          <p className="mt-2 text-sm text-[#6B7280]">
            Please ensure the database schema and trigger are installed in Supabase.
          </p>
        </div>
      </div>
    );
  }

  if (!allowedRoles.includes(profile.role)) {
    const redirectPath =
      profile.role === 'admin'
        ? '/admin'
        : profile.role === 'seller'
          ? '/seller'
          : '/customer';
    return <Navigate to={redirectPath} replace />;
  }

  // Admins never need profile setup; only active Customer & Seller accounts are gated for required profile details
  const requiresOnboardingCompletion =
    profile.status === 'active' && profile.role !== 'admin';
  const missingPhone =
    !profile.mobile_number || profile.mobile_number.trim().length < 7;
  const missingCustomerLocation =
    profile.role === 'customer' &&
    (profile.default_lat == null || profile.default_lng == null);

  if (
    requiresOnboardingCompletion &&
    location.pathname !== '/complete-profile' &&
    (missingPhone || missingCustomerLocation)
  ) {
    return <Navigate to="/complete-profile" replace />;
  }

  return <>{children}</>;
}
