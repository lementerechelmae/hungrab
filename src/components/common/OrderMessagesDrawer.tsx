import { MessageSquare, Send, X } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { supabase } from '../../lib/supabase';
import type { OrderMessage } from '../../types/database';

interface OrderMessagesDrawerProps {
  orderId: string | null;
  orderNumber?: string;
  onClose: () => void;
}

export function OrderMessagesDrawer({
  orderId,
  orderNumber,
  onClose,
}: OrderMessagesDrawerProps) {
  const { user } = useAuth();
  const [messages, setMessages] = useState<OrderMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);

  const loadMessages = useCallback(async () => {
    if (!orderId) return;
    const { data } = await supabase
      .from('messages')
      .select('*')
      .eq('order_id', orderId)
      .order('created_at', { ascending: true });
    if (data) setMessages(data as OrderMessage[]);
  }, [orderId]);

  useEffect(() => {
    void loadMessages();
  }, [loadMessages]);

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
        () => {
          void loadMessages();
        }
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(ch);
    };
  }, [loadMessages, orderId]);

  if (!orderId) return null;

  const sendMsg = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !draft.trim()) return;
    setSending(true);
    try {
      await supabase.from('messages').insert({
        order_id: orderId,
        sender_id: user.id,
        content: draft.trim(),
      });
      setDraft('');
      await loadMessages();
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-xs">
      <div className="w-full max-w-md bg-white h-full flex flex-col shadow-2xl">
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/10 bg-[#1C1917] text-white pt-safe">
          <div className="flex items-center gap-2">
            <MessageSquare className="h-5 w-5 text-[#FF6B00]" />
            <div>
              <h3 className="text-sm font-bold">Order Chat</h3>
              <p className="text-[11px] text-stone-400">{orderNumber}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-stone-400 hover:text-white cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#FCFBF9]">
          {messages.length === 0 ? (
            <p className="text-center text-xs text-[#6B7280] mt-8">
              No messages yet. Send a message regarding delivery notes or order prep!
            </p>
          ) : (
            messages.map((m) => {
              const mine = m.sender_id === user?.id;
              return (
                <div
                  key={m.id}
                  className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[80%] rounded-2xl px-3.5 py-2 text-sm shadow-xs ${
                      mine
                        ? 'bg-[#FF6B00] text-white rounded-br-none'
                        : 'bg-white text-[#1C1917] border border-[#E7E5E4] rounded-bl-none'
                    }`}
                  >
                    {m.content}
                  </div>
                  <span className="text-[10px] text-[#6B7280] mt-1">
                    {new Date(m.created_at).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>
              );
            })
          )}
        </div>

        <form onSubmit={sendMsg} className="p-3 border-t border-[#E7E5E4] bg-white flex gap-2 pb-safe">
          <input
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Type a message..."
            className="flex-1 rounded-xl border border-[#E7E5E4] px-3.5 py-2 min-h-[44px] text-sm text-[#1C1917] focus:border-[#FF6B00] focus:outline-none"
          />
          <button
            type="submit"
            disabled={sending || !draft.trim()}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-[#FF6B00] px-4 py-2 text-white font-bold hover:bg-[#E55D00] disabled:opacity-50 cursor-pointer transition"
          >
            <Send className="h-4 w-4" />
          </button>
        </form>
      </div>
    </div>
  );
}
