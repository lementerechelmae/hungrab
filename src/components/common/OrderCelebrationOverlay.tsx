import { CheckCircle2, Flame, PartyPopper, ShoppingBag, Sparkles, UtensilsCrossed, X } from 'lucide-react';
import type { CSSProperties } from 'react';
import { createPortal } from 'react-dom';

interface OrderCelebrationOverlayProps {
  open: boolean;
  mode: 'checkout' | 'completed';
  orderNumber?: string | null;
  storeName?: string | null;
  orderTypeLabel?: string | null;
  primaryActionLabel: string;
  onPrimaryAction: () => void;
  secondaryActionLabel?: string;
  onSecondaryAction?: () => void;
  onClose: () => void;
}

const CONFETTI_SPECS: Array<{
  left: string;
  color: string;
  tx: string;
  ty: string;
  rot: string;
  delay: string;
}> = [
  { left: '15%', color: '#FF6B00', tx: '-42px', ty: '-84px', rot: '160deg', delay: '0s' },
  { left: '28%', color: '#10B981', tx: '-18px', ty: '-98px', rot: '-140deg', delay: '0.15s' },
  { left: '42%', color: '#FBBF24', tx: '8px', ty: '-106px', rot: '220deg', delay: '0.3s' },
  { left: '58%', color: '#FF8C3A', tx: '24px', ty: '-92px', rot: '-190deg', delay: '0.1s' },
  { left: '72%', color: '#34D399', tx: '38px', ty: '-88px', rot: '150deg', delay: '0.25s' },
  { left: '84%', color: '#FF6B00', tx: '48px', ty: '-76px', rot: '-170deg', delay: '0.4s' },
];

export function OrderCelebrationOverlay({
  open,
  mode,
  orderNumber,
  storeName,
  orderTypeLabel,
  primaryActionLabel,
  onPrimaryAction,
  secondaryActionLabel,
  onSecondaryAction,
  onClose,
}: OrderCelebrationOverlayProps) {
  if (!open || typeof document === 'undefined') return null;

  const isCompleted = mode === 'completed';

  return createPortal(
    <div
      className="fixed inset-0 z-[110] flex items-center justify-center bg-[#1C1917]/75 backdrop-blur-md p-4"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-md rounded-3xl bg-[#1C1917] text-white border border-white/15 overflow-hidden animate-hg-pop shadow-2xl"
        style={{
          boxShadow: isCompleted
            ? '0 0 60px rgba(16, 185, 129, 0.35), 0 28px 60px rgba(0,0,0,0.6)'
            : '0 0 60px rgba(255, 107, 0, 0.38), 0 28px 60px rgba(0,0,0,0.6)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top animated LED strip */}
        <div className="h-1.5 w-full hg-led-strip" />

        {/* Ambient LED radial backdrop */}
        <div
          className={`pointer-events-none absolute -top-16 -right-12 h-44 w-44 rounded-full blur-3xl ${
            isCompleted ? 'bg-emerald-500/35' : 'bg-[#FF6B00]/35'
          } animate-hg-aurora`}
        />
        <div className="pointer-events-none absolute -bottom-16 -left-12 h-40 w-40 rounded-full bg-amber-400/20 blur-3xl animate-hg-float-slow" />

        {/* Floating confetti particles */}
        <div className="pointer-events-none absolute inset-x-0 top-24 h-24 overflow-visible">
          {CONFETTI_SPECS.map((c, idx) => (
            <span
              key={idx}
              className="hg-confetti-piece absolute h-2.5 w-2.5 rounded-sm"
              style={
                {
                  left: c.left,
                  top: '50%',
                  backgroundColor: c.color,
                  boxShadow: `0 0 10px ${c.color}`,
                  animationDelay: c.delay,
                  '--tx': c.tx,
                  '--ty': c.ty,
                  '--rot': c.rot,
                } as CSSProperties
              }
            />
          ))}
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close popup"
          className="absolute top-4 right-4 z-10 h-9 w-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-stone-300 hover:text-white transition cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="relative z-10 p-7 sm:p-8 text-center space-y-5">
          {/* Glowing icon ring */}
          <div className="mx-auto relative flex h-20 w-20 items-center justify-center">
            <span
              className={`absolute inset-0 rounded-full blur-lg opacity-75 animate-pulse ${
                isCompleted ? 'bg-emerald-500' : 'bg-[#FF6B00]'
              }`}
            />
            <div
              className={`relative flex h-20 w-20 items-center justify-center rounded-full border-2 ${
                isCompleted
                  ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                  : 'bg-[#FF6B00]/20 border-[#FF8C3A] text-[#FF8C3A]'
              }`}
            >
              {isCompleted ? (
                <PartyPopper className="h-9 w-9 animate-bounce" />
              ) : (
                <UtensilsCrossed className="h-9 w-9 animate-bounce" />
              )}
            </div>
          </div>

          <div className="space-y-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider border ${
                isCompleted
                  ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-300'
                  : 'bg-[#FF6B00]/15 border-[#FF6B00]/40 text-[#FF8C3A]'
              }`}
            >
              <Sparkles className="h-3 w-3 animate-pulse" />
              {isCompleted ? 'Order Completed!' : 'Checkout Confirmed!'}
            </span>

            <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
              {isCompleted ? 'Feast Completed!' : 'Your Craving Is Fired Up!'}
            </h2>

            <p className="text-xs sm:text-sm text-stone-300 leading-relaxed max-w-sm mx-auto">
              {isCompleted
                ? `Your order${storeName ? ` from ${storeName}` : ''} is marked completed. Enjoy every bite and drop a rating anytime!`
                : `We sent your order straight to ${storeName || 'the kitchen'}. Track live kitchen progress and chat with the seller anytime.`}
            </p>
          </div>

          {(orderNumber || storeName || orderTypeLabel) && (
            <div className="rounded-2xl bg-white/10 backdrop-blur-md border border-white/15 p-3.5 text-left space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-stone-400 font-medium">Order Reference</span>
                <span className="font-mono font-extrabold text-[#FF8C3A] flex items-center gap-1">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                  {orderNumber || 'Confirmed'}
                </span>
              </div>
              {storeName && (
                <div className="flex items-center justify-between text-xs">
                  <span className="text-stone-400 font-medium">Kitchen</span>
                  <span className="font-bold text-white truncate max-w-[200px]">
                    {storeName}
                  </span>
                </div>
              )}
              {orderTypeLabel && (
                <div className="flex items-center justify-between text-xs">
                  <span className="text-stone-400 font-medium">Fulfillment</span>
                  <span className="inline-flex items-center gap-1 font-bold text-emerald-300">
                    <Flame className="h-3 w-3 text-[#FF6B00]" />
                    {orderTypeLabel}
                  </span>
                </div>
              )}
            </div>
          )}

          <div className="pt-1 flex flex-col sm:flex-row gap-2.5">
            <button
              type="button"
              onClick={onPrimaryAction}
              className="hg-led-btn hg-shine flex-1 min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#FF6B00] hover:bg-[#E55D00] px-5 py-2.5 text-xs sm:text-sm font-extrabold text-white cursor-pointer"
            >
              <ShoppingBag className="h-4 w-4" />
              {primaryActionLabel}
            </button>
            {secondaryActionLabel && onSecondaryAction && (
              <button
                type="button"
                onClick={onSecondaryAction}
                className="min-h-[46px] inline-flex items-center justify-center rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 px-4 py-2.5 text-xs sm:text-sm font-bold text-white transition cursor-pointer"
              >
                {secondaryActionLabel}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
