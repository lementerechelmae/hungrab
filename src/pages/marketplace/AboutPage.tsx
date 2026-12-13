import { CalendarClock, MapPin, ShieldCheck, Sparkles, Store, Truck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Tilt4DCard } from '../../components/common/Tilt4DCard';
import { Navbar } from '../../components/layout/Navbar';

export function AboutPage() {
  return (
    <div className="min-h-screen bg-[#FCFBF9]">
      <Navbar />
      <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 py-12 space-y-10">
        <Tilt4DCard maxTilt={4} className="rounded-3xl">
          <div
            className="relative rounded-3xl overflow-hidden bg-[#1C1917] text-white p-8 sm:p-12 shadow-2xl"
            style={{
              backgroundImage:
                'linear-gradient(120deg, rgba(17,17,20,0.92), rgba(24,24,27,0.78)), url("https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=1400&q=80")',
              backgroundSize: 'cover',
              backgroundPosition: 'center',
            }}
          >
            <div className="pointer-events-none absolute -top-12 right-12 h-48 w-48 rounded-full bg-[#FF6B00]/30 blur-3xl animate-hg-aurora" />
            <div className="relative z-10 flex flex-wrap items-center justify-between gap-6">
              <div className="max-w-2xl">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 backdrop-blur-md px-3 py-1 text-xs font-extrabold uppercase tracking-wider text-[#FF8C3A]">
                  <Sparkles className="h-3.5 w-3.5" /> About HunGrab (Hungry Grab)
                </span>
                <h1 className="mt-3 text-3xl sm:text-4xl font-extrabold leading-tight">
                  Connecting Hungry Customers with Nearby Local Food &amp; Beverage Businesses
                </h1>
                <p className="mt-4 text-sm sm:text-base text-stone-300 leading-relaxed">
                  HunGrab is a full-stack multi-vendor food and beverage ordering marketplace engineered with React, TypeScript, Tailwind CSS, Leaflet Maps, and Supabase PostgreSQL with strict Row Level Security.
                </p>
              </div>
              <div className="hidden md:flex -space-x-3 animate-hg-float">
                <img
                  src="https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=200&q=80"
                  alt=""
                  className="h-16 w-16 rounded-2xl object-cover border-2 border-white shadow-xl -rotate-6"
                />
                <img
                  src="https://images.unsplash.com/photo-1558857563-b371033873b8?auto=format&fit=crop&w=200&q=80"
                  alt=""
                  className="h-16 w-16 rounded-2xl object-cover border-2 border-white shadow-xl rotate-3"
                />
                <img
                  src="https://images.unsplash.com/photo-1563805042-7684c019e1cb?auto=format&fit=crop&w=200&q=80"
                  alt=""
                  className="h-16 w-16 rounded-2xl object-cover border-2 border-white shadow-xl rotate-6"
                />
              </div>
            </div>
          </div>
        </Tilt4DCard>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {[
            {
              icon: <MapPin className="h-6 w-6 text-[#FF6B00]" />,
              title: 'Map Pinning & km Range Discovery',
              desc: 'Customers and shops pin exact coordinates on an interactive map. Only stores within your chosen kilometer range appear so deliveries stay fast and fresh.',
            },
            {
              icon: <Truck className="h-6 w-6 text-[#FF6B00]" />,
              title: 'Flexible Cash Ordering & Scheduling',
              desc: 'Choose Cash on Delivery, Cash on Pickup, or Dine-In Reservations — either Right Away or Scheduled for a specific future date and time.',
            },
            {
              icon: <Store className="h-6 w-6 text-[#FF6B00]" />,
              title: 'Verified Product Pictures',
              desc: 'Sellers must upload real product pictures before publishing menu items, ensuring customers always see expected dishes and drinks before ordering.',
            },
            {
              icon: <ShieldCheck className="h-6 w-6 text-[#FF6B00]" />,
              title: 'Role-Based Security & Normalization',
              desc: 'Three protected roles (Customer, Seller, Administrator) backed by a 3NF PostgreSQL database, transactional RPCs, and table-wide RLS.',
            },
          ].map((feat) => (
            <Tilt4DCard key={feat.title} maxTilt={6} className="rounded-3xl">
              <div className="h-full rounded-3xl bg-white border border-[#E7E5E4] p-6 hg-warm-shadow space-y-2 hg-card-hover">
                <div className="h-11 w-11 rounded-2xl bg-[#FFF4ED] flex items-center justify-center">
                  {feat.icon}
                </div>
                <h2 className="text-base font-display font-extrabold text-[#1C1917]">{feat.title}</h2>
                <p className="text-sm text-[#6B7280] leading-relaxed">{feat.desc}</p>
              </div>
            </Tilt4DCard>
          ))}
        </div>

        <div className="rounded-3xl bg-[#FFF4ED] border border-[#FF6B00]/25 p-6 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <CalendarClock className="h-8 w-8 text-[#FF6B00]" />
            <div>
              <h3 className="text-base font-display font-extrabold text-[#1C1917]">
                Ready to Order or Partner With Us?
              </h3>
              <p className="text-xs text-[#6B7280]">
                Create a free Customer or Seller account in under a minute.
              </p>
            </div>
          </div>
          <div className="flex gap-2">
            <Link
              to="/register"
              className="hg-shine min-h-[44px] inline-flex items-center rounded-xl bg-[#FF6B00] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#E55D00]"
            >
              Get Started
            </Link>
            <Link
              to="/browse"
              className="min-h-[44px] inline-flex items-center rounded-xl bg-white border border-[#E7E5E4] px-5 py-2.5 text-xs font-bold text-[#1C1917] hover:border-[#FF6B00]"
            >
              Browse Stores
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
