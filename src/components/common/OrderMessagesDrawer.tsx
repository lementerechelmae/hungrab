import { MessageSquare, Send, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useAuth } from '../../context/AuthContext';
import { useMediaViewer } from '../../context/MediaViewerContext';
import { useSessionDraft } from '../../hooks/useSessionDraft';
import { supabase } from '../../lib/supabase';
import type { OrderMessage } from '../../types/database';
import { UserAvatar } from './UserAvatar';

interface ParticipantSummary {
  id: string;
  full_name: string;
  avatar_url: string | null;
  role?: string;
}

interface OrderMessagesDrawerProps {
  orderId: string | null;
  orderNumber?: string;
  partnerUserId?: string;
  partnerName?: string;
  partnerAvatarUrl?: string | null;
  partnerSubtitle?: string;
  onClose: () => void;
}

function getFirstName(fullName?: string | null): string {
  if (!fullName?.trim()) return 'User';
  return fullName.trim().split(/\s+/)[0];
}

export function OrderMessagesDrawer({
  orderId,
  orderNumber,
  partnerUserId,
  partnerName,
  partnerAvatarUrl,
  partnerSubtitle,
  onClose,
}: OrderMessagesDrawerProps) {
  const { user, profile } = useAuth();
  const { openUserProfile } = useMediaViewer();
  const [messages, setMessages] = useState<OrderMessage[]>([]);
  const [participants, setParticipants] = useState<Record<string, ParticipantSummary>>({});
  const participantsRef = useRef<Record<string, ParticipantSummary>>({});
  const [resolvedPartner, setResolvedPartner] = useState<ParticipantSummary | null>(null);
  const [resolvedSubtitle, setResolvedSubtitle] = useState<string | undefined>(partnerSubtitle);
  const [sendError, setSendError] = useState<string | null>(null);
  const [viewportBox, setViewportBox] = useState<{
    height: number | null;
    top: number;
  }>({ height: null, top: 0 });

  const draftKey = useMemo(() => `chat_draft_${orderId ?? 'none'}`, [orderId]);
  const [draft, setDraft, clearDraft] = useSessionDraft(draftKey, '');
  const sendingRef = useRef(false);
  const scrollBottomRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    participantsRef.current = participants;
  }, [participants]);

  const loadOrderParticipants = useCallback(async () => {
    if (!orderId) return;
    const { data } = await supabase
      .from('orders')
      .select('id, order_number, customer_id, business_id, business:businesses(id, name, owner_id, logo_url)')
      .eq('id', orderId)
      .maybeSingle();

    if (!data) return;
    const row = data as unknown as {
      order_number?: string;
      customer_id?: string | null;
      business?: {
        name?: string;
        owner_id?: string;
      } | null;
    };

    const targetIds = [row.customer_id, row.business?.owner_id].filter(
      (id): id is string => Boolean(id)
    );
    const fetchedProfiles: ParticipantSummary[] = [];
    if (targetIds.length > 0) {
      const { data: profRows } = await supabase
        .from('profiles')
        .select('id, full_name, avatar_url, role')
        .in('id', targetIds);
      if (profRows) {
        fetchedProfiles.push(...(profRows as ParticipantSummary[]));
      }
    }

    const map: Record<string, ParticipantSummary> = {};
    for (const p of fetchedProfiles) {
      map[p.id] = p;
    }
    if (profile?.id) {
      map[profile.id] = {
        id: profile.id,
        full_name: profile.full_name,
        avatar_url: profile.avatar_url,
        role: profile.role,
      };
    }

    setParticipants((prev) => ({ ...prev, ...map }));

    const customerProf = row.customer_id ? map[row.customer_id] ?? null : null;
    const ownerProf = row.business?.owner_id ? map[row.business.owner_id] ?? null : null;
    const isCurrentCustomer = user?.id && row.customer_id === user.id;

    if (isCurrentCustomer) {
      if (ownerProf) setResolvedPartner(ownerProf);
      setResolvedSubtitle(row.business?.name || orderNumber || row.order_number);
    } else if (customerProf) {
      setResolvedPartner(customerProf);
      setResolvedSubtitle(orderNumber || row.order_number);
    } else if (ownerProf) {
      setResolvedPartner(ownerProf);
      setResolvedSubtitle(row.business?.name || orderNumber || row.order_number);
    }
  }, [orderId, orderNumber, profile, user?.id]);

  const loadMessages = useCallback(async () => {
    if (!orderId) return;
    const { data } = await supabase
      .from('messages')
      .select('*')
      .eq('order_id', orderId)
      .order('created_at', { ascending: true });

    if (!data) return;
    const rows = data as OrderMessage[];
    setMessages(rows);

    const uniqueSenderIds = Array.from(new Set(rows.map((r) => r.sender_id).filter(Boolean)));
    if (uniqueSenderIds.length > 0) {
      const { data: profRows } = await supabase
        .from('profiles')
        .select('id, full_name, avatar_url, role')
        .in('id', uniqueSenderIds);
      if (profRows) {
        const fetched: Record<string, ParticipantSummary> = {};
        for (const p of profRows as ParticipantSummary[]) {
          fetched[p.id] = p;
        }
        setParticipants((prev) => ({ ...prev, ...fetched }));
      }
    }
  }, [orderId]);

  useEffect(() => {
    void loadOrderParticipants();
    void loadMessages();
  }, [loadMessages, loadOrderParticipants]);

  useEffect(() => {
    scrollBottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  // Keep drawer + input bar cleanly visible above mobile soft keyboards (Android & iOS)
  useEffect(() => {
    if (!orderId || typeof window === 'undefined' || !window.visualViewport) return;
    const vv = window.visualViewport;
    const syncViewport = () => {
      setViewportBox({
        height: Math.round(vv.height),
        top: Math.round(vv.offsetTop),
      });
      window.setTimeout(() => {
        scrollBottomRef.current?.scrollIntoView({ behavior: 'auto' });
      }, 60);
    };
    syncViewport();
    vv.addEventListener('resize', syncViewport);
    vv.addEventListener('scroll', syncViewport);
    return () => {
      vv.removeEventListener('resize', syncViewport);
      vv.removeEventListener('scroll', syncViewport);
    };
  }, [orderId]);

  useEffect(() => {
    if (!orderId) return;
    const ch = supabase
      .channel(`order-msg:${orderId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'messages',
          filter: `order_id=eq.${orderId}`,
        },
        async (payload) => {
          const incoming = payload.new as OrderMessage;
          if (!incoming?.id) {
            void loadMessages();
            return;
          }

          setMessages((prev) =>
            prev.some((m) => m.id === incoming.id) ? prev : [...prev, incoming]
          );

          if (incoming.sender_id && !participantsRef.current[incoming.sender_id]) {
            const { data: prof } = await supabase
              .from('profiles')
              .select('id, full_name, avatar_url, role')
              .eq('id', incoming.sender_id)
              .maybeSingle();
            if (prof) {
              const p = prof as ParticipantSummary;
              setParticipants((prev) => ({ ...prev, [p.id]: p }));
            }
          }
        }
      )
      .subscribe();

    const syncInterval = window.setInterval(() => {
      void loadMessages();
    }, 5000);

    return () => {
      window.clearInterval(syncInterval);
      void supabase.removeChannel(ch);
    };
  }, [loadMessages, orderId]);

  if (!orderId) return null;

  const headerPartnerId = partnerUserId ?? resolvedPartner?.id ?? null;
  const headerFullName =
    partnerName || resolvedPartner?.full_name || 'Order Conversation';
  const headerAvatarUrl =
    partnerAvatarUrl !== undefined ? partnerAvatarUrl : resolvedPartner?.avatar_url ?? null;
  const headerSub = resolvedSubtitle || partnerSubtitle || orderNumber || 'Live Order Chat';

  const sendMsg = async (e: React.FormEvent) => {
    e.preventDefault();
    const content = draft.trim();
    if (!user || !orderId || !content || sendingRef.current) return;
    sendingRef.current = true;
    setSendError(null);
    try {
      const { data: inserted, error } = await supabase
        .from('messages')
        .insert({
          order_id: orderId,
          sender_id: user.id,
          content,
        })
        .select('*')
        .maybeSingle();

      if (error) {
        const msg = error.message.includes('message_text')
          ? 'Database chat trigger update needed: please re-run supabase/APPLY_ALL_FIXES.sql once in your Supabase SQL Editor.'
          : error.message;
        setSendError(msg);
        return;
      }

      if (inserted) {
        const msg = inserted as OrderMessage;
        setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
      } else {
        await loadMessages();
      }
      clearDraft();
      inputRef.current?.focus();
    } catch (err) {
      setSendError(err instanceof Error ? err.message : 'Unable to send message right now.');
    } finally {
      sendingRef.current = false;
    }
  };

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="fixed inset-x-0 top-0 bottom-0 z-50 flex justify-end bg-black/40 backdrop-blur-xs"
      style={
        viewportBox.height
          ? {
              height: `${viewportBox.height}px`,
              top: `${viewportBox.top}px`,
              bottom: 'auto',
            }
          : undefined
      }
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md bg-white h-full max-h-full flex flex-col shadow-2xl overflow-hidden"
      >
        {/* Top Header showing Partner Full Name & Profile Picture */}
        <div className="shrink-0 flex items-center justify-between px-5 py-4 border-b border-white/10 bg-[#1C1917] text-white pt-safe">
          {headerPartnerId ? (
            <button
              type="button"
              onClick={() =>
                openUserProfile(headerPartnerId, {
                  fallbackName: headerFullName,
                  fallbackAvatar: headerAvatarUrl,
                  orderNumber,
                })
              }
              className="flex items-center gap-3 min-w-0 text-left group cursor-pointer"
              title="Click to view profile"
            >
              <UserAvatar
                avatarUrl={headerAvatarUrl}
                fullName={headerFullName}
                size="md"
              />
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-white group-hover:text-[#FF8C3A] transition truncate">
                  {headerFullName}
                </h3>
                <p className="text-[11px] text-stone-400 truncate flex items-center gap-1.5">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 shrink-0" />
                  {headerSub} • Tap to view profile
                </p>
              </div>
            </button>
          ) : (
            <div className="flex items-center gap-2.5 min-w-0">
              <MessageSquare className="h-5 w-5 text-[#FF6B00] shrink-0" />
              <div className="min-w-0">
                <h3 className="text-sm font-bold truncate">{headerFullName}</h3>
                <p className="text-[11px] text-stone-400 truncate">{headerSub}</p>
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-stone-400 hover:text-white cursor-pointer"
            aria-label="Close messages"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Messages Feed with Profile Picture + First Name beside sent/received messages */}
        <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3.5 bg-[#FCFBF9]">
          {messages.length === 0 ? (
            <p className="text-center text-xs text-[#6B7280] mt-8">
              No messages yet. Send a real-time message regarding delivery notes or order prep!
            </p>
          ) : (
            messages.map((m) => {
              const mine = m.sender_id === user?.id;
              const sender = mine
                ? {
                    id: user?.id ?? m.sender_id,
                    full_name: profile?.full_name ?? 'You',
                    avatar_url: profile?.avatar_url ?? null,
                  }
                : participants[m.sender_id] ??
                  (resolvedPartner && resolvedPartner.id === m.sender_id
                    ? resolvedPartner
                    : {
                        id: m.sender_id,
                        full_name: headerFullName,
                        avatar_url: headerAvatarUrl,
                      });
              const firstName = getFirstName(sender.full_name);

              return (
                <div
                  key={m.id}
                  className={`flex items-end gap-2 ${mine ? 'flex-row-reverse' : 'flex-row'}`}
                >
                  <button
                    type="button"
                    onClick={() =>
                      openUserProfile(sender.id, {
                        fallbackName: sender.full_name,
                        fallbackAvatar: sender.avatar_url,
                        orderNumber,
                      })
                    }
                    className="shrink-0 cursor-pointer hover:scale-105 transition"
                    title={`View ${sender.full_name}'s profile`}
                  >
                    <UserAvatar
                      avatarUrl={sender.avatar_url}
                      fullName={sender.full_name}
                      size="sm"
                    />
                  </button>

                  <div
                    className={`flex flex-col max-w-[78%] ${
                      mine ? 'items-end' : 'items-start'
                    }`}
                  >
                    <span className="text-[11px] font-bold text-[#6B7280] mb-0.5 px-1">
                      {firstName}
                    </span>
                    <div
                      className={`rounded-2xl px-3.5 py-2 text-sm shadow-xs break-words ${
                        mine
                          ? 'bg-[#FF6B00] text-white rounded-br-none'
                          : 'bg-white text-[#1C1917] border border-[#E7E5E4] rounded-bl-none'
                      }`}
                    >
                      {m.content}
                    </div>
                    <span className="text-[10px] text-[#6B7280] mt-1 px-1">
                      {new Date(m.created_at).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                </div>
              );
            })
          )}
          <div ref={scrollBottomRef} />
        </div>

        {sendError && (
          <div className="px-4 py-2.5 bg-red-50 border-t border-red-200 text-xs font-semibold text-red-700 flex items-center justify-between gap-2">
            <span className="leading-snug">{sendError}</span>
            <button
              type="button"
              onClick={() => setSendError(null)}
              className="text-[11px] font-bold underline shrink-0 cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        <form
          onSubmit={sendMsg}
          className="shrink-0 p-3 border-t border-[#E7E5E4] bg-white flex gap-2 pb-safe"
        >
          <input
            ref={inputRef}
            type="text"
            value={draft}
            onFocus={() => {
              window.setTimeout(() => {
                scrollBottomRef.current?.scrollIntoView({ behavior: 'smooth' });
              }, 160);
            }}
            onChange={(e) => {
              setDraft(e.target.value);
              if (sendError) setSendError(null);
            }}
            placeholder="Type a real-time message..."
            className="flex-1 rounded-xl border border-[#E7E5E4] px-3.5 py-2 min-h-[44px] text-base sm:text-sm text-[#1C1917] focus:border-[#FF6B00] focus:outline-none"
          />
          <button
            type="submit"
            disabled={!draft.trim()}
            className="hg-led-btn hg-shine min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-[#FF6B00] px-4 py-2 text-white font-bold hover:bg-[#E55D00] disabled:opacity-50 disabled:shadow-none cursor-pointer transition"
            aria-label="Send message"
          >
            <Send className="h-4 w-4" />
          </button>
        </form>
      </div>
    </div>,
    document.body
  );
}
