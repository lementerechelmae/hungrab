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
        backgroundImage: `linear-gradient(135deg, rgba(17,17,19,0.86), rgba(24,24,27,0.92)), url("${imageUrl}")`,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
      }}
    >
      {/* Ambient glowing mesh blobs */}
      <div className="pointer-events-none absolute -top-32 -left-24 h-80 w-80 rounded-full bg-[#F97316]/25 blur-[110px]" />
      <div className="pointer-events-none absolute -bottom-32 -right-24 h-80 w-80 rounded-full bg-amber-500/20 blur-[110px]" />

      {/* Floating food photo stickers on desktop */}
      <div className="hidden xl:block pointer-events-none absolute left-10 top-20 animate-hg-float">
        <div className="rounded-3xl bg-white/10 backdrop-blur-md border border-white/20 p-2.5 shadow-2xl w-48 -rotate-6">
          <img
            src="https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=400&q=80"
            alt=""
            className="h-28 w-full rounded-2xl object-cover"
          />
          <p className="mt-2 px-1 text-xs font-extrabold text-white">
            Smash Burgers &amp; Fries
          </p>
        </div>
      </div>

      <div className="hidden xl:block pointer-events-none absolute left-14 bottom-20 animate-hg-float-delayed">
        <div className="rounded-3xl bg-white/10 backdrop-blur-md border border-white/20 p-2.5 shadow-2xl w-44 rotate-3">
          <img
            src="https://images.unsplash.com/photo-1556679343-c7306c1976bc?auto=format&fit=crop&w=400&q=80"
            alt=""
            className="h-24 w-full rounded-2xl object-cover"
          />
          <p className="mt-2 px-1 text-xs font-extrabold text-white">
            Iced Boba &amp; Coffee
          </p>
        </div>
      </div>

      <div className="hidden xl:block pointer-events-none absolute right-12 top-24 animate-hg-float-slow">
        <div className="rounded-3xl bg-white/10 backdrop-blur-md border border-white/20 p-2.5 shadow-2xl w-48 rotate-6">
          <img
            src="https://images.unsplash.com/photo-1563805042-7684c019e1cb?auto=format&fit=crop&w=400&q=80"
            alt=""
            className="h-28 w-full rounded-2xl object-cover"
          />
          <p className="mt-2 px-1 text-xs font-extrabold text-white">
            Sweet Desserts &amp; Cakes
          </p>
        </div>
      </div>

      <div className="hidden xl:block pointer-events-none absolute right-14 bottom-20 animate-hg-float">
        <div className="rounded-3xl bg-white/10 backdrop-blur-md border border-white/20 p-2.5 shadow-2xl w-44 -rotate-3">
          <img
            src="https://images.unsplash.com/photo-1565299624946-b28f40a0ae38?auto=format&fit=crop&w=400&q=80"
            alt=""
            className="h-24 w-full rounded-2xl object-cover"
          />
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
