import type { ProductAvailability, StoreStatus } from '../../types/database';

export function ProductStatusBadge({ status }: { status: ProductAvailability }) {
  const styles: Record<ProductAvailability, { bg: string; label: string }> = {
    AVAILABLE: { bg: 'bg-emerald-100 text-emerald-700 border-emerald-200', label: 'In Stock' },
    UNAVAILABLE: {
      bg: 'bg-amber-100 text-amber-800 border-amber-200',
      label: 'Currently Unavailable',
    },
    SOLD_OUT: { bg: 'bg-red-100 text-red-700 border-red-200', label: 'Sold Out' },
    ARCHIVED: { bg: 'bg-[#F3F2F0] text-[#6B7280] border-[#E7E5E4]', label: 'Archived' },
    ADMIN_SUSPENDED: {
      bg: 'bg-rose-100 text-rose-800 border-rose-300',
      label: 'Suspended by Admin',
    },
  };

  const current = styles[status] ?? styles.UNAVAILABLE;
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${current.bg}`}
    >
      {current.label}
    </span>
  );
}

export function StoreStatusBadge({
  status,
  isOpenNow,
}: {
  status: StoreStatus;
  isOpenNow?: boolean;
}) {
  if (status === 'suspended') {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-red-100 text-red-700">
        <span className="w-1.5 h-1.5 rounded-full bg-red-600" />
        Suspended
      </span>
    );
  }
  if (status === 'temporarily_hidden') {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-zinc-200 text-zinc-700">
        Hidden
      </span>
    );
  }
  const open = isOpenNow !== undefined ? isOpenNow : status === 'open';
  return open ? (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-700 border border-emerald-300/60 shadow-[0_0_12px_rgba(16,185,129,0.28)]">
      <span className="w-2 h-2 rounded-full bg-emerald-500 text-emerald-500 hg-led-dot" />
      Open
    </span>
  ) : (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-zinc-200 text-zinc-700">
      <span className="w-1.5 h-1.5 rounded-full bg-zinc-500" />
      Closed
    </span>
  );
}

export function OrderStatusBadge({ status }: { status: string }) {
  const map: Record<string, string> = {
    pending: 'bg-[#FFF4ED] text-[#FF6B00] border-[#FF6B00]/25',
    confirmed: 'bg-blue-100 text-blue-700 border-blue-200',
    preparing: 'bg-amber-100 text-amber-800 border-amber-200',
    ready_for_pickup: 'bg-indigo-100 text-indigo-700 border-indigo-200',
    out_for_delivery: 'bg-purple-100 text-purple-700 border-purple-200',
    seated: 'bg-cyan-100 text-cyan-700 border-cyan-200',
    completed: 'bg-emerald-100 text-emerald-700 border-emerald-200',
    approved: 'bg-emerald-100 text-emerald-700 border-emerald-200',
    paid: 'bg-emerald-100 text-emerald-700 border-emerald-200',
    unpaid: 'bg-amber-100 text-amber-800 border-amber-200',
    cancelled: 'bg-zinc-200 text-zinc-700 border-zinc-300',
    rejected: 'bg-red-100 text-red-700 border-red-200',
    suspended: 'bg-red-100 text-red-700 border-red-200',
    refunded: 'bg-zinc-200 text-zinc-700 border-zinc-300',
  };

  const label = status.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  const cls = map[status] ?? 'bg-zinc-100 text-zinc-700 border-zinc-200';
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${cls}`}>
      {label}
    </span>
  );
}
