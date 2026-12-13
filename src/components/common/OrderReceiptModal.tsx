import { Printer, X } from 'lucide-react';
import { formatCurrency } from '../../lib/geo';
import type { Order, Transaction } from '../../types/database';
import { HunGrabLogo } from './HunGrabLogo';

interface OrderReceiptModalProps {
  order: Order | null;
  onClose: () => void;
}

export function OrderReceiptModal({ order, onClose }: OrderReceiptModalProps) {
  if (!order) return null;

  const tx = Array.isArray(order.transaction)
    ? order.transaction[0]
    : (order.transaction as Transaction | undefined);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
      <div className="w-full max-w-md rounded-t-3xl sm:rounded-3xl bg-white p-6 hg-warm-shadow border border-[#E7E5E4] max-h-[90vh] overflow-y-auto pb-safe">
        <div className="flex items-center justify-between pb-4 border-b border-dashed border-[#E7E5E4]">
          <HunGrabLogo variant="light-bg" size="sm" />
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1 min-h-[44px] rounded-xl bg-[#1C1917] px-3.5 py-1.5 text-xs font-bold text-white cursor-pointer"
            >
              <Printer className="h-3.5 w-3.5" />
              Print
            </button>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#6B7280] hover:bg-[#FFF4ED] hover:text-[#1C1917] cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="py-4 space-y-3 text-xs">
          <div className="text-center">
            <p className="text-[11px] font-bold uppercase tracking-widest text-[#FF6B00]">
              Official Order Receipt
            </p>
            <h2 className="text-lg font-display font-extrabold text-[#1C1917] mt-0.5">
              {order.order_number}
            </h2>
            <p className="text-zinc-500">
              {new Date(order.created_at).toLocaleString()}
            </p>
          </div>

          <div className="rounded-2xl bg-[#FCFBF9] p-3 space-y-1 border border-[#E7E5E4]">
            <p>
              <span className="text-zinc-500">Store:</span>{' '}
              <strong className="text-[#1C1917]">{order.business?.name ?? 'Store Removed / Closed'}</strong>
            </p>
            <p>
              <span className="text-zinc-500">Order Mode:</span>{' '}
              <strong className="uppercase">{order.order_type}</strong> (
              {order.schedule_mode === 'scheduled' && order.scheduled_for
                ? `Scheduled ${new Date(order.scheduled_for).toLocaleString()}`
                : 'Right Away'}
              )
            </p>
            <p>
              <span className="text-zinc-500">Contact:</span>{' '}
              <strong>{order.contact_number}</strong>
            </p>
            {order.delivery_address_snapshot && (
              <p>
                <span className="text-zinc-500">Location:</span>{' '}
                {order.delivery_address_snapshot}
              </p>
            )}
          </div>

          <div className="border-t border-b border-dashed border-[#E7E5E4] py-3 space-y-2">
            {(order.order_items ?? []).map((item) => (
              <div key={item.id} className="flex justify-between gap-2">
                <div>
                  <span className="font-bold text-[#1C1917]">
                    {item.quantity}× {item.product_name_snapshot}
                  </span>
                  {Array.isArray(item.selected_options) &&
                    item.selected_options.length > 0 && (
                      <p className="text-[10px] text-[#6B7280]">
                        {item.selected_options.map((o) => o.option_name).join(', ')}
                      </p>
                    )}
                </div>
                <span className="font-bold text-[#1C1917]">
                  {formatCurrency(item.line_total)}
                </span>
              </div>
            ))}
          </div>

          <div className="space-y-1.5">
            <div className="flex justify-between text-[#6B7280]">
              <span>Subtotal</span>
              <span>{formatCurrency(order.subtotal)}</span>
            </div>
            <div className="flex justify-between text-[#6B7280]">
              <span>Delivery Fee</span>
              <span>{formatCurrency(order.delivery_fee)}</span>
            </div>
            {Number(order.discount_amount) > 0 && (
              <div className="flex justify-between text-emerald-600 font-bold">
                <span>Discount ({order.promo_code})</span>
                <span>-{formatCurrency(order.discount_amount)}</span>
              </div>
            )}
            <div className="flex justify-between text-base font-extrabold text-[#1C1917] pt-2 border-t border-[#E7E5E4]">
              <span>Total</span>
              <span className="text-[#FF6B00]">{formatCurrency(order.total_amount)}</span>
            </div>
          </div>

          <div className="rounded-xl bg-[#FFF4ED] border border-[#FF6B00]/20 p-3 text-center">
            <p className="font-bold text-[#1C1917] capitalize">
              Payment: {tx?.payment_method?.replace(/_/g, ' ') ?? 'Cash'} • Status:{' '}
              <span className="uppercase text-[#FF6B00]">
                {tx?.payment_status ?? 'unpaid'}
              </span>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
