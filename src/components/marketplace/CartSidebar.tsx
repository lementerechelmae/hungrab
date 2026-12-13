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
      <aside className="rounded-3xl bg-white border border-[#E7E5E4] p-5 hg-warm-shadow sticky top-20">
        <div className="flex items-center justify-between border-b border-[#E7E5E4] pb-3.5">
          <h2 className="text-base font-display font-extrabold text-[#1C1917] flex items-center gap-2">
            <ShoppingBag className="h-5 w-5 text-[#FF6B00]" />
            Your Cart ({totalItems})
          </h2>
          {items.length > 0 && (
            <button
              type="button"
              onClick={clearCart}
              className="min-h-[36px] text-xs font-semibold text-[#6B7280] hover:text-red-600 inline-flex items-center gap-1 cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear
            </button>
          )}
        </div>

        {activeBusiness && (
          <div className="mt-3 rounded-xl bg-[#FFF4ED] border border-[#FF6B00]/20 px-3 py-2 text-xs">
            <span className="text-[#6B7280]">Ordering from: </span>
            <Link
              to={`/store/${activeBusiness.slug}`}
              className="font-bold text-[#FF6B00] hover:underline"
            >
              {activeBusiness.name}
            </Link>
          </div>
        )}

        {items.length === 0 ? (
          <div className="py-10 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FFF4ED] text-[#FF6B00]">
              <ShoppingBag className="h-6 w-6" />
            </div>
            <p className="mt-3 text-sm font-display font-bold text-[#1C1917]">Your cart is empty</p>
            <p className="mt-1 text-xs text-[#6B7280]">
              Select dishes or drinks from nearby shops to get started.
            </p>
          </div>
        ) : (
          <>
            <div className="mt-3 space-y-3 max-h-[340px] overflow-y-auto pr-1">
              {items.map((item) => (
                <div
                  key={item.cartItemId}
                  className="flex items-start gap-3 rounded-2xl border border-[#E7E5E4] bg-[#FCFBF9] p-2.5"
                >
                  <img
                    src={getImg(item)}
                    alt={item.product.name}
                    className="h-14 w-14 rounded-xl object-cover shrink-0 border border-[#E7E5E4] bg-white"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-1">
                      <p className="text-xs font-extrabold text-[#1C1917] truncate">
                        {item.product.name}
                      </p>
                      <button
                        type="button"
                        onClick={() => removeItem(item.cartItemId)}
                        className="min-h-[36px] min-w-[36px] flex items-center justify-center text-[#6B7280] hover:text-red-500 cursor-pointer"
                        aria-label="Remove item"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    {item.selectedOptions.length > 0 && (
                      <p className="text-[10px] text-[#6B7280] truncate mt-0.5">
                        {item.selectedOptions.map((o) => o.option_name).join(', ')}
                      </p>
                    )}
                    <div className="mt-2 flex items-center justify-between">
                      <span className="text-xs font-extrabold text-[#FF6B00]">
                        {formatCurrency(item.unitPriceWithOptions * item.quantity)}
                      </span>
                      <div className="inline-flex items-center rounded-lg border border-[#E7E5E4] bg-white">
                        <button
                          type="button"
                          onClick={() => updateQuantity(item.cartItemId, -1)}
                          className="min-h-[36px] min-w-[36px] flex items-center justify-center text-[#6B7280] hover:text-[#1C1917] cursor-pointer"
                        >
                          <Minus className="h-3 w-3" />
                        </button>
                        <span className="px-2 text-xs font-bold">{item.quantity}</span>
                        <button
                          type="button"
                          onClick={() => updateQuantity(item.cartItemId, 1)}
                          className="min-h-[36px] min-w-[36px] flex items-center justify-center text-[#6B7280] hover:text-[#1C1917] cursor-pointer"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-4 pt-4 border-t border-[#E7E5E4] space-y-2 text-xs">
              <div className="flex justify-between text-[#6B7280]">
                <span>Subtotal</span>
                <span className="font-extrabold text-[#1C1917] text-sm">
                  {formatCurrency(subtotal)}
                </span>
              </div>
              <p className="text-[11px] text-[#6B7280]">
                Delivery fee &amp; scheduling options calculated at checkout.
              </p>

              <Link
                to="/checkout"
                className="mt-2 flex items-center justify-center w-full min-h-[44px] rounded-xl bg-[#FF6B00] hover:bg-[#E55D00] py-3 text-center text-sm font-bold text-white shadow-lg shadow-[#FF6B00]/20 transition"
              >
                Checkout
              </Link>
              <a
                href="#menu-section"
                className="block w-full text-center text-xs font-bold text-[#FF6B00] hover:underline pt-1"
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
