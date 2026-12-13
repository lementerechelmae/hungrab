import { MapPin, Sparkles, Star, Truck } from 'lucide-react';
import type { ReactNode } from 'react';
import { HunGrabLogo } from '../common/HunGrabLogo';

interface FloatingFoodBackdropProps {
  imageUrl: string;
  children: ReactNode;
  mobileTagline?: string;
  showcaseTitle?: string;
  showcaseSubtitle?: string;
  footerSlot?: ReactNode;
}

export function FloatingFoodBackdrop({
  imageUrl,
  children,
  mobileTagline = 'Crave. Pin. Feast.',
  showcaseTitle = 'Local Bites. Pinned Near You.',
  showcaseSubtitle = 'Order fresh meals, cold brews, or reserve tables from verified neighborhood kitchens with Cash on Delivery.',
  footerSlot,
}: FloatingFoodBackdropProps) {
  return (
    <div className="min-h-screen bg-[#FCFBF9] text-[#1C1917] flex flex-col md:grid md:grid-cols-2 relative">
      {/* Mobile (<768px) Compact 156px Culinary Banner Header */}
      <div className="md:hidden relative h-[156px] w-full shrink-0 overflow-hidden bg-[#1C1917]">
        <img
          src={imageUrl}
          alt="HunGrab dishes"
          className="h-full w-full object-cover opacity-55"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#1C1917]/65 via-[#1C1917]/55 to-[#1C1917]/90" />
        <div className="relative z-10 h-full px-5 pt-4 pb-8 flex flex-col justify-between">
          <HunGrabLogo variant="dark-bg" size="md" />
          <div>
            <span className="inline-flex items-center gap-1 rounded-full bg-white/15 backdrop-blur-md border border-white/20 px-2.5 py-0.5 text-[10px] font-bold text-[#FFF4ED]">
              <Sparkles className="h-3 w-3 text-[#FF6B00]" />
              {mobileTagline}
            </span>
          </div>
        </div>
      </div>

      {/* Left Panel: Clean Warm Ivory Scrollable Form Column */}
      <div className="relative flex-1 flex flex-col justify-between bg-[#FCFBF9] -mt-6 rounded-t-3xl md:mt-0 md:rounded-none px-5 pt-6 pb-8 pb-safe sm:px-8 md:px-10 lg:px-14 md:py-10 overflow-y-auto shadow-[0_-12px_32px_rgba(28,25,23,0.12)] md:shadow-none">
        <div className="w-full max-w-md mx-auto my-auto">
          {children}
        </div>

        {/* Mobile Bottom-Center Footer Below Terms */}
        {footerSlot && (
          <div className="md:hidden mt-5 pt-4 border-t border-[#E7E5E4] text-center">
            {footerSlot}
          </div>
        )}
      </div>

      {/* Desktop (>=768px) Right Panel: Inset Rounded Showcase */}
      <div className="hidden md:block p-4 h-screen sticky top-0">
        <div className="relative h-full w-full rounded-3xl overflow-hidden bg-[#1C1917] hg-warm-shadow">
          <img
            src={imageUrl}
            alt="Culinary showcase"
            className="h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#1C1917]/95 via-[#1C1917]/40 to-[#1C1917]/35" />

          {/* Ambient warm glow accents */}
          <div className="pointer-events-none absolute -top-20 -right-16 h-64 w-64 rounded-full bg-[#FF6B00]/30 blur-[100px] animate-hg-aurora" />
          <div className="pointer-events-none absolute bottom-16 -left-12 h-56 w-56 rounded-full bg-amber-400/20 blur-[90px] animate-hg-float-slow" />

          {/* Top Bar on Showcase */}
          <div className="relative z-10 p-6 flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 rounded-full backdrop-blur-md bg-white/15 border border-white/20 px-3.5 py-1.5 text-xs font-semibold text-white">
              <MapPin className="h-3.5 w-3.5 text-[#FF6B00]" />
              Live GPS Store Discovery
            </span>
            <span className="inline-flex items-center gap-1 rounded-full backdrop-blur-md bg-[#FFF4ED]/95 px-3 py-1 text-[11px] font-bold text-[#FF6B00] shadow-xs">
              <Star className="h-3 w-3 fill-[#FF6B00] text-[#FF6B00]" />
              Verified Kitchens
            </span>
          </div>

          {/* Floating Frosted Glassmorphism Trending Food Cards */}
          <div className="hidden lg:block pointer-events-none absolute left-7 top-24 animate-hg-float z-10">
            <div className="w-52 rounded-2xl backdrop-blur-md bg-white/15 border border-white/20 p-2.5 shadow-xl text-white">
              <div className="relative">
                <img
                  src="https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=400&q=80"
                  alt="Smash Burgers"
                  className="h-28 w-full rounded-xl object-cover"
                />
                <span className="absolute top-2 left-2 rounded-full bg-[#FF6B00] px-2.5 py-0.5 text-[10px] font-bold text-white">
                  Hot Pick
                </span>
              </div>
              <p className="mt-2 px-1 text-xs font-bold">Smash Burgers &amp; Fries</p>
              <p className="px-1 text-[11px] text-white/75">Fresh off the grill</p>
            </div>
          </div>

          <div className="hidden lg:block pointer-events-none absolute right-7 top-44 animate-hg-float-delayed z-10">
            <div className="w-48 rounded-2xl backdrop-blur-md bg-white/15 border border-white/20 p-2.5 shadow-xl text-white">
              <div className="relative">
                <img
                  src="https://images.unsplash.com/photo-1556679343-c7306c1976bc?auto=format&fit=crop&w=400&q=80"
                  alt="Iced Boba"
                  className="h-24 w-full rounded-xl object-cover"
                />
                <span className="absolute top-2 left-2 rounded-full bg-[#FFF4ED] px-2.5 py-0.5 text-[10px] font-bold text-[#FF6B00]">
                  Fresh Pour
                </span>
              </div>
              <p className="mt-2 px-1 text-xs font-bold">Iced Boba &amp; Coffee</p>
              <p className="px-1 text-[11px] text-white/75">Ready for pickup or COD</p>
            </div>
          </div>

          {/* Bottom Platform Value Card */}
          <div className="absolute bottom-6 left-6 right-6 z-10 space-y-3">
            <div className="rounded-2xl backdrop-blur-md bg-white/15 border border-white/20 p-5 text-white shadow-xl">
              <div className="flex flex-wrap items-center gap-2 mb-2">
                <span className="inline-flex items-center gap-1 rounded-full bg-[#FF6B00] px-2.5 py-0.5 text-[10px] font-bold text-white">
                  <Truck className="h-3 w-3" /> Cash on Delivery
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-white/15 border border-white/20 px-2.5 py-0.5 text-[10px] font-semibold text-white">
                  Pickup &amp; Dine-In
                </span>
              </div>
              <h2 className="font-display text-lg lg:text-xl font-extrabold leading-snug">
                {showcaseTitle}
              </h2>
              <p className="mt-1 text-xs text-white/85 leading-relaxed">
                {showcaseSubtitle}
              </p>
            </div>

            {/* Desktop Discreet Footer Slot (Bottom-Right) */}
            {footerSlot && (
              <div className="flex justify-end px-1 text-white/80">
                {footerSlot}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
