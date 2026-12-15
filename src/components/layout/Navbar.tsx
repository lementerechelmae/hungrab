import {
  AlertTriangle,
  ChevronDown,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  Search,
  ShoppingBag,
  User,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useCart } from '../../context/CartContext';
import { useLocationPreference } from '../../context/LocationContext';
import { HunGrabLogo } from '../common/HunGrabLogo';
import { LocationRangeModal } from '../common/LocationRangeModal';
import { NotificationBell } from '../common/NotificationBell';
import { UserAvatar } from '../common/UserAvatar';

interface NavbarProps {
  searchTerm?: string;
  onSearchChange?: (val: string) => void;
}

export function Navbar({ searchTerm = '', onSearchChange }: NavbarProps) {
  const { user, profile, signOut } = useAuth();
  const { totalItems, cartPulseTick } = useCart();
  const { location } = useLocationPreference();
  const navigate = useNavigate();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [locationModalOpen, setLocationModalOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const userMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setUserMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  const dashboardPath =
    profile?.role === 'admin'
      ? '/admin'
      : profile?.role === 'seller'
        ? '/seller'
        : '/customer';

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSearchChange) {
      navigate(`/browse?q=${encodeURIComponent(searchTerm)}`);
    }
  };

  return (
    <>
      {profile?.status === 'suspended' && (
        <div className="bg-red-600 text-white px-4 py-2 text-xs font-bold text-center flex flex-wrap items-center justify-center gap-2">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
          <span>Your account is suspended.</span>
          <Link
            to={profile.role === 'seller' ? '/seller' : '/customer'}
            className="underline font-extrabold hover:text-amber-200"
          >
            {profile.role === 'seller'
              ? 'Request Re-Registration →'
              : 'Register a New Account →'}
          </Link>
        </div>
      )}
      <header className="sticky top-0 z-40 bg-[#1C1917]/95 backdrop-blur-md text-white border-b border-white/10 shadow-lg shadow-black/20 pt-safe">
        <div className="h-[2px] w-full hg-led-strip" />
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex h-16 items-center justify-between gap-3">
            <div className="flex items-center gap-6">
              <HunGrabLogo variant="dark-bg" size="md" />
              <nav className="hidden md:flex items-center gap-5 text-sm font-medium">
                <NavLink
                  to="/"
                  className={({ isActive }) =>
                    isActive
                      ? 'text-[#FF6B00] font-semibold'
                      : 'text-stone-300 hover:text-white transition'
                  }
                >
                  Home
                </NavLink>
                <NavLink
                  to="/browse"
                  className={({ isActive }) =>
                    isActive
                      ? 'text-[#FF6B00] font-semibold'
                      : 'text-stone-300 hover:text-white transition'
                  }
                >
                  Browse Stores
                </NavLink>
                <NavLink
                  to="/about"
                  className={({ isActive }) =>
                    isActive
                      ? 'text-[#FF6B00] font-semibold'
                      : 'text-stone-300 hover:text-white transition'
                  }
                >
                  About
                </NavLink>
              </nav>
            </div>

            {/* Search Input (Desktop) */}
            <form
              onSubmit={handleSearchSubmit}
              className="hidden lg:flex flex-1 max-w-sm items-center relative group"
            >
              <Search className="absolute left-3.5 h-4 w-4 text-stone-400 group-focus-within:text-[#FF6B00] transition-colors z-10" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => onSearchChange?.(e.target.value)}
                placeholder="Search cravings, boba, burgers..."
                className="hg-dark-input w-full rounded-full bg-white/10 border border-white/15 pl-10 pr-4 py-2 min-h-[44px] text-sm text-white placeholder:text-stone-400 focus:border-[#FF6B00] focus:bg-white/15 focus:outline-none"
              />
            </form>

            {/* Right Controls */}
            <div className="flex items-center gap-2 sm:gap-3">
              {/* Location & Range Pill */}
              <button
                type="button"
                onClick={() => setLocationModalOpen(true)}
                className="hidden sm:inline-flex items-center gap-1.5 rounded-full bg-white/10 hover:bg-white/15 border border-white/15 px-3 py-1.5 min-h-[44px] text-xs font-semibold text-stone-100 transition cursor-pointer max-w-[200px]"
                title="Set delivery pin & km range"
              >
                <MapPin className="h-3.5 w-3.5 text-[#FF6B00] shrink-0" />
                <span className="truncate">
                  {location.isCustomPinned ? location.label : 'Set Location'}
                </span>
                <span className="rounded-full bg-[#FF6B00] px-1.5 py-0.5 text-[10px] font-bold text-white shrink-0">
                  {location.rangeKm === 0 ? 'All' : `${location.rangeKm}km`}
                </span>
              </button>

              <NotificationBell darkHeader />

              <Link
                id="hg-navbar-cart-target"
                to="/checkout"
                className="relative inline-flex items-center gap-1.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 hover:border-[#FF6B00]/50 px-3 py-2 min-h-[44px] text-xs font-semibold transition"
              >
                <span
                  key={cartPulseTick}
                  className={`inline-flex items-center gap-1.5 ${
                    cartPulseTick > 0 ? 'hg-cart-bump rounded-lg' : ''
                  }`}
                >
                  <ShoppingBag className="h-4 w-4 text-[#FF6B00]" />
                  <span className="hidden sm:inline">Cart</span>
                  {totalItems > 0 && (
                    <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-[#FF6B00] px-1.5 text-[11px] font-bold text-white shadow-[0_0_12px_rgba(255,107,0,0.85)]">
                      {totalItems}
                    </span>
                  )}
                </span>
              </Link>

              {user && profile ? (
                <div className="relative" ref={userMenuRef}>
                  <button
                    type="button"
                    onClick={() => setUserMenuOpen((v) => !v)}
                    className="inline-flex items-center gap-2 rounded-xl bg-white/10 hover:bg-white/15 px-2.5 py-1.5 min-h-[44px] text-xs font-semibold transition cursor-pointer"
                  >
                    <UserAvatar
                      avatarUrl={profile.avatar_url}
                      fullName={profile.full_name}
                      size="sm"
                    />
                    <span className="hidden md:inline max-w-[100px] truncate">
                      {profile.full_name.split(' ')[0]}
                    </span>
                    <ChevronDown className="h-3.5 w-3.5 text-stone-400" />
                  </button>

                  {userMenuOpen && (
                    <div className="absolute right-0 mt-2 w-56 rounded-2xl bg-white text-[#1C1917] hg-warm-shadow border border-[#E7E5E4] py-1.5 z-50">
                      <div className="px-4 py-2 border-b border-[#E7E5E4]/60">
                        <p className="text-xs font-bold truncate">{profile.full_name}</p>
                        <p className="text-[11px] text-[#6B7280] capitalize">
                          Role: {profile.role}
                        </p>
                      </div>
                      <Link
                        to={dashboardPath}
                        onClick={() => setUserMenuOpen(false)}
                        className="flex items-center gap-2 px-4 py-2 min-h-[44px] text-sm hover:bg-[#FFF4ED] hover:text-[#FF6B00] transition"
                      >
                        <LayoutDashboard className="h-4 w-4" />
                        Dashboard
                      </Link>
                      <button
                        type="button"
                        onClick={async () => {
                          const wasAdmin = profile.role === 'admin';
                          setUserMenuOpen(false);
                          await signOut();
                          navigate(wasAdmin ? '/admin/login' : '/login');
                        }}
                        className="w-full flex items-center gap-2 px-4 py-2 min-h-[44px] text-sm text-red-600 hover:bg-red-50 cursor-pointer"
                      >
                        <LogOut className="h-4 w-4" />
                        Logout
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <div className="hidden sm:flex items-center gap-2">
                  <Link
                    to="/login"
                    className="inline-flex items-center min-h-[44px] rounded-xl px-3.5 py-1.5 text-xs font-semibold text-stone-200 hover:text-white hover:bg-white/10 transition"
                  >
                    Login
                  </Link>
                  <Link
                    to="/register"
                    className="inline-flex items-center min-h-[44px] rounded-xl bg-[#FF6B00] hover:bg-[#E55D00] px-3.5 py-1.5 text-xs font-bold text-white transition"
                  >
                    Register
                  </Link>
                </div>
              )}

              <button
                type="button"
                onClick={() => setMobileMenuOpen((v) => !v)}
                className="md:hidden min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl p-2 text-stone-300 hover:bg-white/10"
                aria-label="Toggle Menu"
              >
                {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
              </button>
            </div>
          </div>

          {/* Mobile Drawer */}
          {mobileMenuOpen && (
            <div className="md:hidden pb-4 pt-2 border-t border-white/10 space-y-2 pb-safe">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setLocationModalOpen(true);
                }}
                className="w-full flex items-center justify-between rounded-xl bg-white/10 px-3 py-2 min-h-[44px] text-xs font-semibold"
              >
                <span className="flex items-center gap-1.5 truncate">
                  <MapPin className="h-4 w-4 text-[#FF6B00]" />
                  {location.label}
                </span>
                <span className="rounded-full bg-[#FF6B00] px-2 py-0.5 text-[10px]">
                  {location.rangeKm === 0 ? 'All' : `${location.rangeKm} km`}
                </span>
              </button>

              <Link
                to="/"
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center min-h-[44px] rounded-xl px-3 py-2 text-sm text-stone-200 hover:bg-white/10"
              >
                Home
              </Link>
              <Link
                to="/browse"
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center min-h-[44px] rounded-xl px-3 py-2 text-sm text-stone-200 hover:bg-white/10"
              >
                Browse Stores
              </Link>
              {user && profile ? (
                <div className="space-y-1.5 pt-1">
                  <Link
                    to={dashboardPath}
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center gap-2 rounded-xl bg-[#FF6B00] hover:bg-[#E55D00] px-3 py-2 min-h-[44px] text-sm font-bold text-white transition"
                  >
                    <User className="h-4 w-4" />
                    My Dashboard
                  </Link>
                  <button
                    type="button"
                    onClick={async () => {
                      const wasAdmin = profile.role === 'admin';
                      setMobileMenuOpen(false);
                      await signOut();
                      navigate(wasAdmin ? '/admin/login' : '/login');
                    }}
                    className="w-full flex items-center gap-2 rounded-xl border border-red-400/40 px-3 py-2 min-h-[44px] text-sm font-semibold text-red-300 hover:bg-red-500/15 cursor-pointer"
                  >
                    <LogOut className="h-4 w-4" />
                    Logout
                  </button>
                </div>
              ) : (
                <div className="flex gap-2 pt-1">
                  <Link
                    to="/login"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex-1 flex items-center justify-center min-h-[44px] text-center rounded-xl border border-white/20 py-2 text-sm font-semibold"
                  >
                    Login
                  </Link>
                  <Link
                    to="/register"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex-1 flex items-center justify-center min-h-[44px] text-center rounded-xl bg-[#FF6B00] hover:bg-[#E55D00] py-2 text-sm font-bold transition"
                  >
                    Register
                  </Link>
                </div>
              )}
            </div>
          )}
        </div>
      </header>

      <LocationRangeModal
        open={locationModalOpen}
        onClose={() => setLocationModalOpen(false)}
      />
    </>
  );
}
