import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import type { Business, CartItem, Product, SelectedOption } from '../types/database';

export interface FlyToCartOrigin {
  x: number;
  y: number;
  imageUrl?: string;
  productName?: string;
}

interface FlyingParticle {
  id: number;
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
  imageUrl?: string;
}

interface CartSwitchPrompt {
  existingBusinessName: string;
  incomingBusinessName: string;
  pendingItem: {
    product: Product;
    business: Business;
    quantity: number;
    selectedOptions: SelectedOption[];
    flyOrigin?: FlyToCartOrigin;
  };
}

interface CartContextValue {
  items: CartItem[];
  activeBusiness: Business | null;
  subtotal: number;
  totalItems: number;
  cartPulseTick: number;
  switchPrompt: CartSwitchPrompt | null;
  addToCart: (
    product: Product,
    business: Business,
    quantity?: number,
    selectedOptions?: SelectedOption[],
    flyOrigin?: FlyToCartOrigin
  ) => void;
  confirmSwitchBusiness: () => void;
  cancelSwitchBusiness: () => void;
  updateQuantity: (cartItemId: string, delta: number) => void;
  removeItem: (cartItemId: string) => void;
  clearCart: () => void;
}

const CART_STORAGE_KEY = 'hungrab_cart_v1';

const CartContext = createContext<CartContextValue | undefined>(undefined);

function buildCartItemKey(productId: string, options: SelectedOption[]): string {
  const sortedIds = [...options]
    .map((o) => o.id)
    .sort()
    .join(',');
  return `${productId}__${sortedIds}`;
}

function getDefaultProductThumb(product: Product): string | undefined {
  const imgs = product.product_images ?? [];
  const primary = imgs.find((i) => i.is_primary) || imgs[0];
  return primary?.image_url;
}

function FlyOrb({ particle }: { particle: FlyingParticle }) {
  const [flying, setFlying] = useState(false);

  useEffect(() => {
    let innerFrame = 0;
    const outerFrame = requestAnimationFrame(() => {
      innerFrame = requestAnimationFrame(() => {
        setFlying(true);
      });
    });
    return () => {
      cancelAnimationFrame(outerFrame);
      if (innerFrame) cancelAnimationFrame(innerFrame);
    };
  }, []);

  const dx = particle.targetX - particle.startX;
  const dy = particle.targetY - particle.startY;

  return (
    <div
      className="fixed pointer-events-none z-[120]"
      style={{
        left: `${particle.startX}px`,
        top: `${particle.startY}px`,
        transform: flying
          ? `translate3d(${dx}px, ${dy}px, 0) scale(0.32) rotate(18deg)`
          : 'translate3d(-50%, -50%, 0) scale(1.08)',
        opacity: flying ? 0.25 : 1,
        transition:
          'transform 540ms cubic-bezier(0.22, 1, 0.36, 1), opacity 540ms ease-out',
      }}
    >
      <div
        className="h-12 w-12 rounded-2xl overflow-hidden border-2 border-[#FF6B00] bg-[#1C1917] flex items-center justify-center"
        style={{
          boxShadow:
            '0 0 22px rgba(255, 107, 0, 0.9), 0 0 42px rgba(255, 140, 58, 0.55)',
        }}
      >
        {particle.imageUrl ? (
          <img
            src={particle.imageUrl}
            alt=""
            className="h-full w-full object-cover"
          />
        ) : (
          <span className="h-4 w-4 rounded-full bg-[#FF6B00]" />
        )}
      </div>
    </div>
  );
}

export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartItem[]>(() => {
    try {
      const saved = localStorage.getItem(CART_STORAGE_KEY);
      if (saved) return JSON.parse(saved) as CartItem[];
    } catch {
      // Ignore storage error
    }
    return [];
  });

  const [switchPrompt, setSwitchPrompt] = useState<CartSwitchPrompt | null>(null);
  const [flyingParticles, setFlyingParticles] = useState<FlyingParticle[]>([]);
  const [cartPulseTick, setCartPulseTick] = useState(0);
  const particleIdRef = useRef(0);

  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items));
    } catch {
      // Ignore storage error
    }
  }, [items]);

  const activeBusiness = items.length > 0 ? items[0].business : null;

  const launchFlyParticle = useCallback(
    (product: Product, flyOrigin?: FlyToCartOrigin) => {
      if (typeof document === 'undefined') return;
      const targetEl = document.getElementById('hg-navbar-cart-target');
      const targetRect = targetEl?.getBoundingClientRect();
      const targetX = targetRect
        ? targetRect.left + targetRect.width / 2
        : Math.max(window.innerWidth - 90, 40);
      const targetY = targetRect ? targetRect.top + targetRect.height / 2 : 32;

      const startX = flyOrigin?.x ?? window.innerWidth / 2;
      const startY = flyOrigin?.y ?? window.innerHeight / 2;
      const imageUrl = flyOrigin?.imageUrl || getDefaultProductThumb(product);

      const id = ++particleIdRef.current;
      setFlyingParticles((prev) => [
        ...prev,
        { id, startX, startY, targetX, targetY, imageUrl },
      ]);

      window.setTimeout(() => {
        setFlyingParticles((prev) => prev.filter((p) => p.id !== id));
        setCartPulseTick((c) => c + 1);
      }, 540);
    },
    []
  );

  const insertOrMergeItem = useCallback(
    (
      prevItems: CartItem[],
      product: Product,
      business: Business,
      quantity: number,
      selectedOptions: SelectedOption[]
    ): CartItem[] => {
      const key = buildCartItemKey(product.id, selectedOptions);
      const optionsSum = selectedOptions.reduce(
        (acc, opt) => acc + Number(opt.price_delta || 0),
        0
      );
      const unitPriceWithOptions = Number(product.base_price) + optionsSum;

      const existingIdx = prevItems.findIndex((i) => i.cartItemId === key);
      if (existingIdx >= 0) {
        const updated = [...prevItems];
        const nextQty = Math.min(
          product.stock_quantity,
          updated[existingIdx].quantity + quantity
        );
        updated[existingIdx] = {
          ...updated[existingIdx],
          quantity: nextQty,
          product,
          business,
          unitPriceWithOptions,
        };
        return updated;
      }

      return [
        ...prevItems,
        {
          cartItemId: key,
          product,
          business,
          quantity: Math.min(product.stock_quantity, quantity),
          selectedOptions,
          unitPriceWithOptions,
        },
      ];
    },
    []
  );

  const addToCart = useCallback(
    (
      product: Product,
      business: Business,
      quantity = 1,
      selectedOptions: SelectedOption[] = [],
      flyOrigin?: FlyToCartOrigin
    ) => {
      if (product.availability_status !== 'AVAILABLE' || product.stock_quantity <= 0) {
        return;
      }

      if (items.length > 0 && items[0].business.id !== business.id) {
        setSwitchPrompt({
          existingBusinessName: items[0].business.name,
          incomingBusinessName: business.name,
          pendingItem: { product, business, quantity, selectedOptions, flyOrigin },
        });
        return;
      }

      setItems((prev) =>
        insertOrMergeItem(prev, product, business, quantity, selectedOptions)
      );
      launchFlyParticle(product, flyOrigin);
    },
    [insertOrMergeItem, items, launchFlyParticle]
  );

  const confirmSwitchBusiness = useCallback(() => {
    if (!switchPrompt) return;
    const { product, business, quantity, selectedOptions, flyOrigin } =
      switchPrompt.pendingItem;
    setItems(insertOrMergeItem([], product, business, quantity, selectedOptions));
    launchFlyParticle(product, flyOrigin);
    setSwitchPrompt(null);
  }, [insertOrMergeItem, launchFlyParticle, switchPrompt]);

  const cancelSwitchBusiness = useCallback(() => {
    setSwitchPrompt(null);
  }, []);

  const updateQuantity = useCallback((cartItemId: string, delta: number) => {
    setItems((prev) =>
      prev
        .map((item) => {
          if (item.cartItemId !== cartItemId) return item;
          const nextQty = item.quantity + delta;
          if (nextQty <= 0) return null;
          return {
            ...item,
            quantity: Math.min(item.product.stock_quantity || nextQty, nextQty),
          };
        })
        .filter((item): item is CartItem => item !== null)
    );
  }, []);

  const removeItem = useCallback((cartItemId: string) => {
    setItems((prev) => prev.filter((item) => item.cartItemId !== cartItemId));
  }, []);

  const clearCart = useCallback(() => {
    setItems([]);
  }, []);

  const subtotal = useMemo(
    () =>
      items.reduce(
        (sum, item) => sum + item.unitPriceWithOptions * item.quantity,
        0
      ),
    [items]
  );

  const totalItems = useMemo(
    () => items.reduce((sum, item) => sum + item.quantity, 0),
    [items]
  );

  return (
    <CartContext.Provider
      value={{
        items,
        activeBusiness,
        subtotal,
        totalItems,
        cartPulseTick,
        switchPrompt,
        addToCart,
        confirmSwitchBusiness,
        cancelSwitchBusiness,
        updateQuantity,
        removeItem,
        clearCart,
      }}
    >
      {children}
      {typeof document !== 'undefined' &&
        flyingParticles.length > 0 &&
        createPortal(
          <>
            {flyingParticles.map((p) => (
              <FlyOrb key={p.id} particle={p} />
            ))}
          </>,
          document.body
        )}
    </CartContext.Provider>
  );
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used inside CartProvider');
  return ctx;
}
