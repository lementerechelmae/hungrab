import { LogOut, Menu, Store, X } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { HunGrabLogo } from '../common/HunGrabLogo';
import { NotificationBell } from '../common/NotificationBell';
import { UserAvatar } from '../common/UserAvatar';

export interface SidebarNavItem {
  id: string;
  label: string;
  icon: ReactNode;
  badge?: string | number;
}

interface DashboardLayoutProps {
  roleBadge: string;
  title: string;
  subtitle?: string;
  navItems: SidebarNavItem[];
  activeTab: string;
  onTabChange: (id: string) => void;
  headerRight?: ReactNode;
  children: ReactNode;
}

export function DashboardLayout({
  roleBadge,
  title,
  subtitle,
  navItems,
  activeTab,
  onTabChange,
  headerRight,
  children,
}: DashboardLayoutProps) {
  const { profile, signOut } = useAuth();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const handleLogout = async () => {
    const wasAdmin = profile?.role === 'admin';
    await signOut();
    navigate(wasAdmin ? '/admin/login' : '/login');
  };

  const roleLower = roleBadge.toLowerCase();
  const isAdminTheme = roleLower.includes('admin');
  const isSellerTheme = roleLower.includes('seller');
  const ledStripClass = isAdminTheme
    ? 'hg-led-strip-admin'
    : isSellerTheme
      ? 'hg-led-strip-seller'
      : 'hg-led-strip';
  const accentGlowClass = isAdminTheme
    ? 'bg-emerald-500/20'
    : isSellerTheme
      ? 'bg-amber-400/20'
      : 'bg-[#FF6B00]/20';
  const dotColorClass = isAdminTheme
    ? 'text-emerald-400 bg-emerald-400'
    : isSellerTheme
      ? 'text-amber-400 bg-amber-400'
      : 'text-[#FF6B00] bg-[#FF6B00]';

  const sidebarContent = (
    <div className="flex h-full flex-col bg-gradient-to-b from-[#1C1917] via-[#1C1917] to-[#151311] text-white w-64 relative overflow-hidden">
      <div className={`h-1 w-full shrink-0 ${ledStripClass}`} />
      <div className={`pointer-events-none absolute -top-24 -left-16 h-48 w-48 rounded-full ${accentGlowClass} blur-3xl`} />
      <div className="p-5 border-b border-white/10 relative z-10 pt-safe">
        <HunGrabLogo variant="dark-bg" size="md" />
        <div className="mt-4">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 border border-white/15 px-3 py-1 text-[11px] font-extrabold tracking-wide text-[#FF8C3A]">
            <span className={`h-2 w-2 rounded-full hg-led-dot ${dotColorClass}`} />
            {roleBadge}
          </span>
        </div>
      </div>

      <nav className="flex-1 overflow-y-auto p-3 space-y-1 relative z-10">
        {navItems.map((item) => {
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onTabChange(item.id);
                setSidebarOpen(false);
              }}
              className={`w-full flex items-center justify-between rounded-xl px-3.5 py-2.5 min-h-[44px] text-sm font-semibold transition-all duration-200 cursor-pointer ${
                isActive
                  ? 'bg-[#FF6B00] text-white shadow-md shadow-[#FF6B00]/25'
                  : 'text-stone-300 hover:bg-white/10 hover:text-white'
              }`}
            >
              <span className="flex items-center gap-3">
                {item.icon}
                {item.label}
              </span>
              {item.badge !== undefined && Number(item.badge) > 0 && (
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                    isActive ? 'bg-white text-[#FF6B00]' : 'bg-white/15 text-white'
                  }`}
                >
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="p-3 border-t border-white/10 space-y-1.5 pb-safe">
        <Link
          to="/"
          className="flex items-center gap-3 rounded-xl px-3.5 py-2.5 min-h-[44px] text-sm font-medium text-stone-300 hover:bg-white/10 hover:text-white transition"
        >
          <Store className="h-4 w-4" />
          Marketplace
        </Link>
        <button
          type="button"
          onClick={handleLogout}
          className="w-full flex items-center gap-3 rounded-xl px-3.5 py-2.5 min-h-[44px] text-sm font-medium text-red-400 hover:bg-red-500/15 transition cursor-pointer"
        >
          <LogOut className="h-4 w-4" />
          Logout
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#FCFBF9]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Sidebar Overlay */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/50"
            onClick={() => setSidebarOpen(false)}
          />
          <div className="relative z-10 flex h-full">
            {sidebarContent}
            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              className="m-3 h-11 w-11 rounded-full bg-white text-[#1C1917] flex items-center justify-center shadow-lg"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-[#E7E5E4] px-4 sm:px-8 py-4 pt-safe">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                className="lg:hidden min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-[#E7E5E4] p-2 text-[#1C1917] hover:bg-[#FFF4ED] transition"
                aria-label="Open menu"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div className="min-w-0">
                <h1 className="text-lg sm:text-2xl font-display font-extrabold text-[#1C1917] truncate">
                  {title}
                </h1>
                {subtitle && (
                  <p className="text-xs sm:text-sm text-[#6B7280] truncate">{subtitle}</p>
                )}
              </div>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              {headerRight}
              <NotificationBell darkHeader={false} />
              <div className="hidden sm:flex items-center gap-2 rounded-full bg-[#FFF4ED] border border-[#FF6B00]/20 px-3 py-1.5">
                <UserAvatar
                  avatarUrl={profile?.avatar_url}
                  fullName={profile?.full_name}
                  size="sm"
                />
                <span className="text-xs font-bold text-[#1C1917] max-w-[120px] truncate">
                  {profile?.full_name}
                </span>
              </div>
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-8 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
