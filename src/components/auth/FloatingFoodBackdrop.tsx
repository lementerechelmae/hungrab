import type { ReactNode } from 'react';

export function FloatingFoodBackdrop({
  imageUrl,
  children,
}: {
  imageUrl: string;
  children: ReactNode;
}) {
  return (
    <div
      className="min-h-screen flex items-center justify-center p-4 bg-[#111113] relative overflow-hidden"
      style={{
        backgroundImage: `linear-gradient(135deg, rgba(17,17,20,0.88), rgba(24,24,27,0.92)), url("${imageUrl}")`,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
      }}
    >
      {/* Subtle 4D spatial dot matrix */}
      <div
        className="pointer-events-none absolute inset-0 opacity-30"
        style={{
          backgroundImage: 'radial-gradient(rgba(249, 115, 22, 0.25) 1px, transparent 1px)',
          backgroundSize: '32px 32px',
        }}
      />

      {/* Ambient 4D morphing aurora blobs */}
      <div className="pointer-events-none absolute -top-32 -left-24 h-96 w-96 rounded-full bg-[#F97316]/30 blur-[120px] animate-hg-aurora" />
      <div className="pointer-events-none absolute -bottom-32 -right-24 h-96 w-96 rounded-full bg-amber-500/25 blur-[120px] animate-hg-aurora" />
      <div className="pointer-events-none absolute top-1/3 right-1/4 h-64 w-64 rounded-full bg-rose-500/15 blur-[110px] animate-hg-float-slow" />

      {/* Floating 4D food photo stickers on desktop */}
      <div className="hidden xl:block pointer-events-none absolute left-10 top-20 animate-hg-float">
        <div className="relative rounded-3xl bg-white/12 backdrop-blur-xl border border-white/25 p-2.5 shadow-[0_20px_50px_rgba(249,115,22,0.28)] w-48 -rotate-6">
          <img
            src="https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=400&q=80"
            alt=""
            className="h-28 w-full rounded-2xl object-cover"
          />
          <span className="absolute top-4 left-4 rounded-full bg-[#F97316] px-2 py-0.5 text-[9px] font-extrabold text-white shadow">
            HOT PICK
          </span>
          <p className="mt-2 px-1 text-xs font-extrabold text-white">
            Smash Burgers &amp; Fries
          </p>
        </div>
      </div>

      <div className="hidden xl:block pointer-events-none absolute left-14 bottom-20 animate-hg-float-delayed">
        <div className="relative rounded-3xl bg-white/12 backdrop-blur-xl border border-white/25 p-2.5 shadow-[0_20px_50px_rgba(245,158,11,0.25)] w-44 rotate-3">
          <img
            src="https://images.unsplash.com/photo-1556679343-c7306c1976bc?auto=format&fit=crop&w=400&q=80"
            alt=""
            className="h-24 w-full rounded-2xl object-cover"
          />
          <span className="absolute top-4 left-4 rounded-full bg-emerald-500 px-2 py-0.5 text-[9px] font-extrabold text-white shadow">
            CHILL VIBE
          </span>
          <p className="mt-2 px-1 text-xs font-extrabold text-white">
            Iced Boba &amp; Coffee
          </p>
        </div>
      </div>

      <div className="hidden xl:block pointer-events-none absolute right-12 top-24 animate-hg-float-slow">
        <div className="relative rounded-3xl bg-white/12 backdrop-blur-xl border border-white/25 p-2.5 shadow-[0_20px_50px_rgba(244,63,94,0.25)] w-48 rotate-6">
          <img
            src="https://images.unsplash.com/photo-1563805042-7684c019e1cb?auto=format&fit=crop&w=400&q=80"
            alt=""
            className="h-28 w-full rounded-2xl object-cover"
          />
          <span className="absolute top-4 left-4 rounded-full bg-rose-500 px-2 py-0.5 text-[9px] font-extrabold text-white shadow">
            SWEET HIT
          </span>
          <p className="mt-2 px-1 text-xs font-extrabold text-white">
            Sweet Desserts &amp; Cakes
          </p>
        </div>
      </div>

      <div className="hidden xl:block pointer-events-none absolute right-14 bottom-20 animate-hg-float">
        <div className="relative rounded-3xl bg-white/12 backdrop-blur-xl border border-white/25 p-2.5 shadow-[0_20px_50px_rgba(249,115,22,0.28)] w-44 -rotate-3">
          <img
            src="https://images.unsplash.com/photo-1565299624946-b28f40a0ae38?auto=format&fit=crop&w=400&q=80"
            alt=""
            className="h-24 w-full rounded-2xl object-cover"
          />
          <span className="absolute top-4 left-4 rounded-full bg-amber-500 px-2 py-0.5 text-[9px] font-extrabold text-white shadow">
            OVEN FRESH
          </span>
          <p className="mt-2 px-1 text-xs font-extrabold text-white">
            Wood-Fired Pizza
          </p>
        </div>
      </div>

      <div className="relative z-10 w-full flex justify-center animate-hg-pop">
        {children}
      </div>
    </div>
  );
}
