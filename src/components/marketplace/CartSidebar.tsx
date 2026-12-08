import { Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useCart } from '../../context/CartContext';
import { formatCurrency } from '../../lib/geo';
import { ConfirmDialog } from '../common/ConfirmDialog';

export function CartSidebar() {
  const {
    items,
    activeBusiness,
    subtotal,
    totalItems,
    updateQuantity,
    removeItem,
    clearCart,
    switchPrompt,
    confirmSwitchBusiness,
    cancelSwitchBusiness,
  } = useCart();

  const getImg = (item: (typeof items)[number]) => {
    const imgs = item.product.product_images ?? [];
    const primary = imgs.find((i) => i.is_primary) || imgs[0];
    return primary?.image_url || 'https://placehold.co/100x100?text=Food';
  };

  return (
    <>
      <aside className="rounded-3xl bg-white border border-zinc-200 p-5 shadow-sm sticky top-20">
        <div className="flex items-center justify-between border-b border-zinc-100 pb-3.5">
          <h2 className="text-base font-extrabold text-zinc-900 flex items-center gap-2">
            <ShoppingBag className="h-5 w-5 text-[#F97316]" />
            Your Cart ({totalItems})
          </h2>
          {items.length > 0 && (
            <button
              type="button"
              onClick={clearCart}
              className="text-xs font-semibold text-zinc-400 hover:text-red-600 inline-flex items-center gap-1 cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear
            </button>
          )}
        </div>

        {activeBusiness && (
          <div className="mt-3 rounded-xl bg-orange-50/70 border border-orange-100 px-3 py-2 text-xs">
            <span className="text-zinc-500">Ordering from: </span>
            <Link
              to={`/store/${activeBusiness.slug}`}
              className="font-bold text-[#F97316] hover:underline"
            >
              {activeBusiness.name}
            </Link>
          </div>
        )}

        {items.length === 0 ? (
          <div className="py-10 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-orange-50 text-[#F97316]">
              <ShoppingBag className="h-6 w-6" />
            </div>
            <p className="mt-3 text-sm font-bold text-zinc-800">Your cart is empty</p>
            <p className="mt-1 text-xs text-zinc-500">
              Select dishes or drinks from nearby shops to get started.
            </p>
          </div>
        ) : (
          <>
            <div className="mt-3 space-y-3 max-h-[340px] overflow-y-auto pr-1">
              {items.map((item) => (
                <div
                  key={item.cartItemId}
                  className="flex items-start gap-3 rounded-2xl border border-zinc-100 bg-zinc-50/70 p-2.5"
                >
                  <img
                    src={getImg(item)}
                    alt={item.product.name}
                    className="h-14 w-14 rounded-xl object-cover shrink-0 border border-zinc-200 bg-white"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-1">
                      <p className="text-xs font-extrabold text-zinc-900 truncate">
                        {item.product.name}
                      </p>
                      <button
                        type="button"
                        onClick={() => removeItem(item.cartItemId)}
                        className="text-zinc-400 hover:text-red-500 cursor-pointer"
                        aria-label="Remove item"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    {item.selectedOptions.length > 0 && (
                      <p className="text-[10px] text-zinc-500 truncate mt-0.5">
                        {item.selectedOptions.map((o) => o.option_name).join(', ')}
                      </p>
                    )}
                    <div className="mt-2 flex items-center justify-between">
                      <span className="text-xs font-extrabold text-[#F97316]">
                        {formatCurrency(item.unitPriceWithOptions * item.quantity)}
                      </span>
                      <div className="inline-flex items-center rounded-lg border border-zinc-200 bg-white">
                        <button
                          type="button"
                          onClick={() => updateQuantity(item.cartItemId, -1)}
                          className="p-1 text-zinc-600 hover:text-zinc-900 cursor-pointer"
                        >
                          <Minus className="h-3 w-3" />
                        </button>
                        <span className="px-2 text-xs font-bold">{item.quantity}</span>
                        <button
                          type="button"
                          onClick={() => updateQuantity(item.cartItemId, 1)}
                          className="p-1 text-zinc-600 hover:text-zinc-900 cursor-pointer"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-4 pt-4 border-t border-zinc-100 space-y-2 text-xs">
              <div className="flex justify-between text-zinc-600">
                <span>Subtotal</span>
                <span className="font-extrabold text-zinc-900 text-sm">
                  {formatCurrency(subtotal)}
                </span>
              </div>
              <p className="text-[11px] text-zinc-400">
                Delivery fee &amp; scheduling options calculated at checkout.
              </p>

              <Link
                to="/checkout"
                className="mt-2 block w-full rounded-xl bg-[#F97316] hover:bg-orange-600 py-3 text-center text-sm font-bold text-white shadow-lg shadow-orange-500/20 transition"
              >
                Checkout
              </Link>
              <a
                href="#menu-section"
                className="block w-full text-center text-xs font-bold text-[#F97316] hover:underline pt-1"
              >
                Continue Shopping
              </a>
            </div>
          </>
        )}
      </aside>

      <ConfirmDialog
        open={Boolean(switchPrompt)}
        title="One Store Per Order"
        description={
          switchPrompt
            ? `Your cart currently contains items from "${switchPrompt.existingBusinessName}". HunGrab processes one business per checkout. Clear your current cart and start an order with "${switchPrompt.incomingBusinessName}"?`
            : ''
        }
        confirmLabel="Clear Cart & Switch Store"
        variant="primary"
        onConfirm={confirmSwitchBusiness}
        onCancel={cancelSwitchBusiness}
      />
    </>
  );
}
