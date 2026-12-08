import { CalendarClock, MapPin, ShieldCheck, Store, Truck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Navbar } from '../../components/layout/Navbar';

export function AboutPage() {
  return (
    <div className="min-h-screen bg-[#F7F7F8]">
      <Navbar />
      <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 py-12 space-y-10">
        <div className="rounded-3xl bg-[#18181B] text-white p-8 sm:p-12">
          <span className="text-xs font-bold uppercase tracking-widest text-[#F97316]">
            About HunGrab (Hungry Grab)
          </span>
          <h1 className="mt-2 text-3xl sm:text-4xl font-extrabold">
            Connecting Hungry Customers with Nearby Local Food &amp; Beverage Businesses
          </h1>
          <p className="mt-4 text-sm sm:text-base text-zinc-300 leading-relaxed max-w-3xl">
            HunGrab is a full-stack multi-vendor food and beverage ordering marketplace engineered with React, TypeScript, Tailwind CSS, Leaflet Maps, and Supabase PostgreSQL with strict Row Level Security.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {[
            {
              icon: <MapPin className="h-6 w-6 text-[#F97316]" />,
              title: 'Map Pinning & km Range Discovery',
              desc: 'Customers and shops pin exact coordinates on an interactive map. Only stores within your chosen kilometer range appear so deliveries stay fast and fresh.',
            },
            {
              icon: <Truck className="h-6 w-6 text-[#F97316]" />,
              title: 'Flexible Cash Ordering & Scheduling',
              desc: 'Choose Cash on Delivery, Cash on Pickup, or Dine-In Reservations — either Right Away or Scheduled for a specific future date and time.',
            },
            {
              icon: <Store className="h-6 w-6 text-[#F97316]" />,
              title: 'Verified Product Pictures',
              desc: 'Sellers must upload real product pictures before publishing menu items, ensuring customers always see expected dishes and drinks before ordering.',
            },
            {
              icon: <ShieldCheck className="h-6 w-6 text-[#F97316]" />,
              title: 'Role-Based Security & Normalization',
              desc: 'Three protected roles (Customer, Seller, Administrator) backed by a 3NF PostgreSQL database, transactional RPCs, and table-wide RLS.',
            },
          ].map((feat) => (
            <div
              key={feat.title}
              className="rounded-3xl bg-white border border-zinc-200 p-6 shadow-xs space-y-2"
            >
              <div className="h-11 w-11 rounded-2xl bg-orange-50 flex items-center justify-center">
                {feat.icon}
              </div>
              <h2 className="text-base font-extrabold text-zinc-900">{feat.title}</h2>
              <p className="text-sm text-zinc-600 leading-relaxed">{feat.desc}</p>
            </div>
          ))}
        </div>

        <div className="rounded-3xl bg-orange-50 border border-orange-200 p-6 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <CalendarClock className="h-8 w-8 text-[#F97316]" />
            <div>
              <h3 className="text-base font-extrabold text-zinc-900">
                Ready to Order or Partner With Us?
              </h3>
              <p className="text-xs text-zinc-600">
                Create a free Customer or Seller account in under a minute.
              </p>
            </div>
          </div>
          <div className="flex gap-2">
            <Link
              to="/register"
              className="rounded-xl bg-[#F97316] px-5 py-2.5 text-xs font-bold text-white hover:bg-orange-600"
            >
              Get Started
            </Link>
            <Link
              to="/browse"
              className="rounded-xl bg-white border border-zinc-300 px-5 py-2.5 text-xs font-bold text-zinc-800"
            >
              Browse Stores
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
