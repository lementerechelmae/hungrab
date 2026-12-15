import { ArrowRight, Bell, CheckCheck } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { isSupabaseConfigured, supabase } from '../../lib/supabase';
import type { Notification } from '../../types/database';

function resolveNotificationDestination(
  notif: Notification,
  role?: string | null
): string {
  const titleLower = (notif.title || '').toLowerCase();
  const isMessage = titleLower.includes('message') && Boolean(notif.related_id);

  if (role === 'admin') {
    if (notif.type === 'seller_status' || titleLower.includes('re-registration')) {
      return titleLower.includes('re-registration')
        ? '/admin?tab=sellers&sellerTab=appeals'
        : '/admin?tab=sellers';
    }
    if (notif.type === 'order') return '/admin?tab=orders';
    if (titleLower.includes('product')) return '/admin?tab=products';
    return '/admin?tab=dashboard';
  }

  if (role === 'seller') {
    if (isMessage && notif.related_id) {
      return `/seller?tab=orders&chatOrderId=${encodeURIComponent(notif.related_id)}`;
    }
    if (notif.type === 'reservation') return '/seller?tab=reservations';
    if (notif.type === 'order') {
      return notif.related_id
        ? `/seller?tab=orders&orderId=${encodeURIComponent(notif.related_id)}`
        : '/seller?tab=orders';
    }
    if (
      notif.type === 'inventory' ||
      titleLower.includes('product') ||
      titleLower.includes('stock')
    ) {
      return '/seller?tab=products';
    }
    if (
      notif.type === 'seller_status' ||
      titleLower.includes('business') ||
      titleLower.includes('store')
    ) {
      return '/seller?tab=business';
    }
    return '/seller?tab=overview';
  }

  // Customer (default)
  if (isMessage && notif.related_id) {
    return `/customer?tab=orders&chatOrderId=${encodeURIComponent(notif.related_id)}`;
  }
  if (notif.type === 'reservation') return '/customer?tab=reservations';
  if (notif.type === 'order') {
    return notif.related_id
      ? `/customer?tab=orders&orderId=${encodeURIComponent(notif.related_id)}`
      : '/customer?tab=orders';
  }
  if (titleLower.includes('account') || notif.type === 'system') {
    return '/customer?tab=settings';
  }
  return '/customer?tab=overview';
}

export function NotificationBell({ darkHeader = true }: { darkHeader?: boolean }) {
  const { user, profile } = useAuth();
  const navigate = useNavigate();
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [open, setOpen] = useState(false);
  const [panelStyle, setPanelStyle] = useState<CSSProperties>({});
  const dropdownRef = useRef<HTMLDivElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);

  const computePanelStyle = useCallback(() => {
    const rect = dropdownRef.current?.getBoundingClientRect();
    const top = rect ? Math.round(rect.bottom + 8) : 72;
    if (window.innerWidth < 640) {
      setPanelStyle({ top, left: 12, right: 12 });
    } else {
      const rightOffset = rect
        ? Math.max(12, Math.round(window.innerWidth - rect.right))
        : 16;
      setPanelStyle({ top, right: rightOffset, width: 384 });
    }
  }, []);

  const loadNotifications = useCallback(async () => {
    if (!user || !isSupabaseConfigured) return;
    const { data } = await supabase
      .from('notifications')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(20);
    if (data) setNotifications(data as Notification[]);
  }, [user]);

  useEffect(() => {
    void loadNotifications();
  }, [loadNotifications]);

  useEffect(() => {
    if (!user || !isSupabaseConfigured) return;
    const channel = supabase
      .channel(`notifications:${user.id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'notifications',
          filter: `user_id=eq.${user.id}`,
        },
        () => {
          void loadNotifications();
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [loadNotifications, user]);

  useEffect(() => {
    if (!open) return;
    const onClickOutside = (e: PointerEvent) => {
      const target = e.target as Node;
      if (
        !dropdownRef.current?.contains(target) &&
        !panelRef.current?.contains(target)
      ) {
        setOpen(false);
      }
    };
    const onResize = () => computePanelStyle();
    document.addEventListener('pointerdown', onClickOutside);
    window.addEventListener('resize', onResize);
    return () => {
      document.removeEventListener('pointerdown', onClickOutside);
      window.removeEventListener('resize', onResize);
    };
  }, [computePanelStyle, open]);

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  const markAsRead = async (id: string) => {
    await supabase.from('notifications').update({ is_read: true }).eq('id', id);
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, is_read: true } : n))
    );
  };

  const handleNotificationClick = (notif: Notification) => {
    if (!notif.is_read) {
      void markAsRead(notif.id);
    }
    const targetPath = resolveNotificationDestination(notif, profile?.role);
    setOpen(false);
    navigate(targetPath);
  };

  const markAllRead = async () => {
    if (!user) return;
    await supabase
      .from('notifications')
      .update({ is_read: true })
      .eq('user_id', user.id)
      .eq('is_read', false);
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
  };

  if (!user) return null;

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        type="button"
        onClick={() => {
          if (!open) computePanelStyle();
          setOpen((v) => !v);
        }}
        aria-label="Notifications"
        className={`relative min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl p-2 transition cursor-pointer ${
          darkHeader
            ? 'text-stone-300 hover:bg-white/10 hover:text-white'
            : 'text-[#6B7280] hover:bg-[#FFF4ED] hover:text-[#1C1917]'
        }`}
      >
        <Bell className="h-5 w-5" />
        {unreadCount > 0 && (
          <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#FF6B00] px-1 text-[10px] font-bold text-white shadow-[0_0_10px_rgba(255,107,0,0.85)]">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={panelRef}
            style={panelStyle}
            className="fixed z-[90] rounded-2xl bg-white hg-warm-shadow border border-[#E7E5E4] overflow-hidden text-[#1C1917] animate-hg-pop"
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-[#E7E5E4]">
              <div>
                <h3 className="text-sm font-bold">Notifications</h3>
                <p className="text-[11px] text-[#6B7280]">
                  {unreadCount} unread updates
                </p>
              </div>
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={markAllRead}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#FF6B00] hover:underline cursor-pointer"
                >
                  <CheckCheck className="h-3.5 w-3.5" />
                  Mark all read
                </button>
              )}
            </div>

            <div className="max-h-[65vh] sm:max-h-80 overflow-y-auto divide-y divide-[#E7E5E4]/60">
              {notifications.length === 0 ? (
                <div className="p-6 text-center text-sm text-[#6B7280]">
                  No notifications yet. Order updates and alerts appear here.
                </div>
              ) : (
                notifications.map((notif) => (
                  <button
                    key={notif.id}
                    type="button"
                    onClick={() => handleNotificationClick(notif)}
                    className={`group w-full text-left px-4 py-3 hover:bg-[#FFF4ED]/60 transition cursor-pointer ${
                      !notif.is_read ? 'bg-[#FFF4ED]/70' : ''
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs font-bold text-[#1C1917] group-hover:text-[#FF6B00] transition">
                        {notif.title}
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0 mt-0.5">
                        {!notif.is_read && (
                          <span className="h-2 w-2 rounded-full bg-[#FF6B00] hg-led-dot text-[#FF6B00]" />
                        )}
                        <ArrowRight className="h-3.5 w-3.5 text-[#6B7280] opacity-0 group-hover:opacity-100 group-hover:text-[#FF6B00] transition" />
                      </div>
                    </div>
                    <p className="mt-0.5 text-xs text-[#6B7280] leading-snug break-words">
                      {notif.message}
                    </p>
                    <p className="mt-1 text-[10px] text-[#6B7280]">
                      {new Date(notif.created_at).toLocaleString()}
                    </p>
                  </button>
                ))
              )}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
