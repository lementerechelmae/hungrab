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
      <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl border border-zinc-200 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between pb-4 border-b border-dashed border-zinc-300">
          <HunGrabLogo variant="light-bg" size="sm" />
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1 rounded-xl bg-zinc-900 px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
            >
              <Printer className="h-3.5 w-3.5" />
              Print
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-100 cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="py-4 space-y-3 text-xs">
          <div className="text-center">
            <p className="text-[11px] font-bold uppercase tracking-widest text-[#F97316]">
              Official Order Receipt
            </p>
            <h2 className="text-lg font-extrabold text-zinc-900 mt-0.5">
              {order.order_number}
            </h2>
            <p className="text-zinc-500">
              {new Date(order.created_at).toLocaleString()}
            </p>
          </div>

          <div className="rounded-2xl bg-zinc-50 p-3 space-y-1 border border-zinc-100">
            <p>
              <span className="text-zinc-500">Store:</span>{' '}
              <strong className="text-zinc-900">{order.business?.name ?? 'Store Removed / Closed'}</strong>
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

          <div className="border-t border-b border-dashed border-zinc-200 py-3 space-y-2">
            {(order.order_items ?? []).map((item) => (
              <div key={item.id} className="flex justify-between gap-2">
                <div>
                  <span className="font-bold text-zinc-900">
                    {item.quantity}× {item.product_name_snapshot}
                  </span>
                  {Array.isArray(item.selected_options) &&
                    item.selected_options.length > 0 && (
                      <p className="text-[10px] text-zinc-500">
                        {item.selected_options.map((o) => o.option_name).join(', ')}
                      </p>
                    )}
                </div>
                <span className="font-bold text-zinc-900">
                  {formatCurrency(item.line_total)}
                </span>
              </div>
            ))}
          </div>

          <div className="space-y-1.5">
            <div className="flex justify-between text-zinc-600">
              <span>Subtotal</span>
              <span>{formatCurrency(order.subtotal)}</span>
            </div>
            <div className="flex justify-between text-zinc-600">
              <span>Delivery Fee</span>
              <span>{formatCurrency(order.delivery_fee)}</span>
            </div>
            {Number(order.discount_amount) > 0 && (
              <div className="flex justify-between text-emerald-600 font-bold">
                <span>Discount ({order.promo_code})</span>
                <span>-{formatCurrency(order.discount_amount)}</span>
              </div>
            )}
            <div className="flex justify-between text-base font-extrabold text-zinc-900 pt-2 border-t border-zinc-200">
              <span>Total</span>
              <span className="text-[#F97316]">{formatCurrency(order.total_amount)}</span>
            </div>
          </div>

          <div className="rounded-xl bg-orange-50 p-3 text-center">
            <p className="font-bold text-zinc-800 capitalize">
              Payment: {tx?.payment_method?.replace(/_/g, ' ') ?? 'Cash'} • Status:{' '}
              <span className="uppercase text-[#F97316]">
                {tx?.payment_status ?? 'unpaid'}
              </span>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
