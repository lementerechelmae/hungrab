import { AlertCircle, Check, Clock, MapPin, Minus, Plus, ShoppingBag, Star, Store, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useCart } from '../../context/CartContext';
import { useMediaViewer } from '../../context/MediaViewerContext';
import {
  evaluateStoreOpenStatus,
  formatCurrency,
  formatDistanceLabel,
} from '../../lib/geo';
import type { Business, Product, ProductVariation, SelectedOption } from '../../types/database';
import { ProductStatusBadge, StoreStatusBadge } from '../common/StatusBadge';

interface ProductDetailModalProps {
  product: Product | null;
  distanceKm?: number | null;
  onClose: () => void;
}

export function ProductDetailModal({
  product,
  distanceKm,
  onClose,
}: ProductDetailModalProps) {
  const { addToCart } = useCart();
  const { openImageViewer, openUserProfile } = useMediaViewer();

  const images = useMemo(() => {
    if (!product?.product_images?.length) {
      return ['https://placehold.co/600x450?text=Food+Picture'];
    }
    return [...product.product_images]
      .sort((a, b) => Number(b.is_primary) - Number(a.is_primary) || a.display_order - b.display_order)
      .map((i) => i.image_url);
  }, [product]);

  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [quantity, setQuantity] = useState(1);
  const [selectedVariations, setSelectedVariations] = useState<Record<string, ProductVariation>>({});
  const [selectedAddons, setSelectedAddons] = useState<Record<string, ProductVariation>>({});
  const [addedFeedback, setAddedFeedback] = useState(false);

  const groupedOptions = useMemo(() => {
    const vars: Record<string, ProductVariation[]> = {};
    const addons: ProductVariation[] = [];
    for (const opt of product?.product_variations ?? []) {
      if (!opt.is_available) continue;
      if (opt.option_type === 'addon') addons.push(opt);
      else {
        if (!vars[opt.group_name]) vars[opt.group_name] = [];
        vars[opt.group_name].push(opt);
      }
    }
    return { vars, addons };
  }, [product]);

  useEffect(() => {
    setActiveImageIdx(0);
    setQuantity(1);
    setAddedFeedback(false);
    // Auto-select first option in each variation group for smoother UX
    const initialVars: Record<string, ProductVariation> = {};
    for (const [group, opts] of Object.entries(groupedOptions.vars)) {
      if (opts.length > 0) initialVars[group] = opts[0];
    }
    setSelectedVariations(initialVars);
    setSelectedAddons({});
  }, [product, groupedOptions]);

  if (!product || !product.business) return null;
  const business: Business = product.business;
  const storeEval = evaluateStoreOpenStatus(business);

  const chosenOptions: SelectedOption[] = [
    ...Object.values(selectedVariations),
    ...Object.values(selectedAddons),
  ].map((o) => ({
    id: o.id,
    group_name: o.group_name,
    option_name: o.option_name,
    option_type: o.option_type,
    price_delta: Number(o.price_delta),
  }));

  const optionsTotal = chosenOptions.reduce((sum, o) => sum + o.price_delta, 0);
  const unitPrice = Number(product.base_price) + optionsTotal;
  const canOrder =
    product.availability_status === 'AVAILABLE' &&
    product.stock_quantity > 0 &&
    (storeEval.isOpen || business.allows_advance_order);

  const handleAdd = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (!canOrder) return;
    const rect = e.currentTarget.getBoundingClientRect();
    addToCart(product, business, quantity, chosenOptions, {
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
      imageUrl: images[activeImageIdx] || images[0],
      productName: product.name,
    });
    setAddedFeedback(true);
    setTimeout(() => {
      setAddedFeedback(false);
      onClose();
    }, 650);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
      <div className="w-full max-w-3xl rounded-t-3xl sm:rounded-3xl bg-white hg-warm-shadow border border-[#E7E5E4] overflow-hidden max-h-[92vh] flex flex-col md:flex-row">
        {/* Image Gallery Column */}
        <div className="md:w-1/2 bg-[#FCFBF9] p-4 flex flex-col justify-between">
          <div className="relative aspect-square rounded-2xl overflow-hidden bg-white border border-[#E7E5E4]">
            <img
              src={images[activeImageIdx] || images[0]}
              alt={product.name}
              onClick={() =>
                openImageViewer(
                  images.map((url) => ({ url, caption: product.name })),
                  activeImageIdx
                )
              }
              title="Click to view full photo"
              className="h-full w-full object-cover cursor-pointer hover:scale-105 transition"
            />
            <div className="absolute top-3 left-3">
              <ProductStatusBadge status={product.availability_status} />
            </div>
          </div>

          {images.length > 1 && (
            <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
              {images.map((url, idx) => (
                <button
                  key={`${url}-${idx}`}
                  type="button"
                  onClick={() => setActiveImageIdx(idx)}
                  className={`h-14 w-14 rounded-xl overflow-hidden border-2 shrink-0 cursor-pointer ${
                    idx === activeImageIdx ? 'border-[#FF6B00]' : 'border-transparent opacity-70'
                  }`}
                >
                  <img src={url} alt="" className="h-full w-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Details & Options Column */}
        <div className="md:w-1/2 p-5 sm:p-6 flex flex-col overflow-y-auto">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <Link
                  to={`/store/${business.slug}`}
                  onClick={onClose}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-[#FF6B00] hover:underline"
                >
                  <Store className="h-3.5 w-3.5" />
                  {business.name}
                </Link>
                {business.owner_id && (
                  <button
                    type="button"
                    onClick={() =>
                      openUserProfile(business.owner_id, {
                        businessId: business.id,
                        storeSlug: business.slug,
                      })
                    }
                    className="rounded-full bg-[#FFF4ED] border border-[#FF6B00]/25 px-2 py-0.5 text-[10px] font-bold text-[#FF6B00] hover:bg-[#FF6B00] hover:text-white transition cursor-pointer"
                  >
                    Seller Profile
                  </button>
                )}
              </div>
              <h2 className="mt-1 text-xl font-display font-extrabold text-[#1C1917]">
                {product.name}
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#6B7280] hover:bg-[#FFF4ED] hover:text-[#1C1917] cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-[#6B7280]">
            <StoreStatusBadge status={business.store_status} isOpenNow={storeEval.isOpen} />
            {product.total_reviews > 0 && (
              <span className="inline-flex items-center gap-1 font-semibold text-[#1C1917]">
                <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                {Number(product.average_rating).toFixed(1)} ({product.total_reviews})
              </span>
            )}
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3.5 w-3.5" />
              {product.prep_time_minutes} mins
            </span>
            {distanceKm != null && (
              <span className="inline-flex items-center gap-1 text-[#1C1917] font-semibold">
                <MapPin className="h-3.5 w-3.5 text-[#FF6B00]" />
                {formatDistanceLabel(distanceKm)}
              </span>
            )}
          </div>

          <p className="mt-3 text-sm text-[#6B7280] leading-relaxed">
            {product.description}
          </p>

          <p className="mt-3 text-2xl font-display font-extrabold text-[#FF6B00]">
            {formatCurrency(unitPrice)}
          </p>

          {/* Variations */}
          {Object.entries(groupedOptions.vars).map(([group, opts]) => (
            <div key={group} className="mt-4">
              <p className="text-xs font-bold uppercase tracking-wide text-[#1C1917] mb-2">
                {group}
              </p>
              <div className="flex flex-wrap gap-2">
                {opts.map((opt) => {
                  const active = selectedVariations[group]?.id === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() =>
                        setSelectedVariations((prev) => ({ ...prev, [group]: opt }))
                      }
                      className={`min-h-[40px] rounded-xl px-3 py-1.5 text-xs font-semibold border cursor-pointer transition ${
                        active
                          ? 'bg-[#FF6B00] text-white border-[#FF6B00]'
                          : 'bg-[#FCFBF9] text-[#1C1917] border-[#E7E5E4] hover:border-[#FF6B00]'
                      }`}
                    >
                      {opt.option_name}
                      {opt.price_delta > 0 && ` (+${formatCurrency(opt.price_delta)})`}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}

          {/* Add-ons */}
          {groupedOptions.addons.length > 0 && (
            <div className="mt-4">
              <p className="text-xs font-bold uppercase tracking-wide text-[#1C1917] mb-2">
                Optional Add-ons
              </p>
              <div className="space-y-1.5">
                {groupedOptions.addons.map((opt) => {
                  const checked = Boolean(selectedAddons[opt.id]);
                  return (
                    <label
                      key={opt.id}
                      className="min-h-[44px] flex items-center justify-between rounded-xl border border-[#E7E5E4] px-3 py-2 text-xs font-semibold cursor-pointer hover:bg-[#FCFBF9]"
                    >
                      <span className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setSelectedAddons((prev) => {
                              const copy = { ...prev };
                              if (copy[opt.id]) delete copy[opt.id];
                              else copy[opt.id] = opt;
                              return copy;
                            })
                          }
                          className="accent-[#FF6B00]"
                        />
                        {opt.option_name}
                      </span>
                      <span className="text-[#FF6B00]">
                        +{formatCurrency(opt.price_delta)}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          {!storeEval.isOpen && business.allows_advance_order && (
            <div className="mt-4 rounded-xl bg-amber-50 border border-amber-200 p-2.5 text-[11px] text-amber-800 flex items-start gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>
                Store is currently closed ({storeEval.reason}), but accepts scheduled advance orders during checkout!
              </span>
            </div>
          )}

          <div className="mt-auto pt-5 flex items-center gap-3">
            <div className="inline-flex items-center rounded-xl border border-[#E7E5E4] bg-[#FCFBF9]">
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center p-2.5 text-[#1C1917] hover:text-[#FF6B00] cursor-pointer"
              >
                <Minus className="h-4 w-4" />
              </button>
              <span className="px-3 text-sm font-bold">{quantity}</span>
              <button
                type="button"
                onClick={() =>
                  setQuantity((q) => Math.min(product.stock_quantity || 1, q + 1))
                }
                className="min-h-[44px] min-w-[44px] flex items-center justify-center p-2.5 text-[#1C1917] hover:text-[#FF6B00] cursor-pointer"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>

            <button
              type="button"
              disabled={!canOrder}
              onClick={handleAdd}
              className="hg-led-btn hg-shine flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#FF6B00] hover:bg-[#E55D00] py-3 px-4 text-sm font-bold text-white transition cursor-pointer disabled:bg-[#E7E5E4] disabled:text-[#6B7280] disabled:shadow-none disabled:cursor-not-allowed"
            >
              {addedFeedback ? (
                <>
                  <Check className="h-4 w-4" /> Added to Cart
                </>
              ) : canOrder ? (
                <>
                  <ShoppingBag className="h-4 w-4" /> Add • {formatCurrency(unitPrice * quantity)}
                </>
              ) : (
                'Currently Unavailable'
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
