import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { Business, CartItem, Product, SelectedOption } from '../types/database';

interface CartSwitchPrompt {
  existingBusinessName: string;
  incomingBusinessName: string;
  pendingItem: {
    product: Product;
    business: Business;
    quantity: number;
    selectedOptions: SelectedOption[];
  };
}

interface CartContextValue {
  items: CartItem[];
  activeBusiness: Business | null;
  subtotal: number;
  totalItems: number;
  switchPrompt: CartSwitchPrompt | null;
  addToCart: (
    product: Product,
    business: Business,
    quantity?: number,
    selectedOptions?: SelectedOption[]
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

  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items));
    } catch {
      // Ignore storage error
    }
  }, [items]);

  const activeBusiness = items.length > 0 ? items[0].business : null;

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
      selectedOptions: SelectedOption[] = []
    ) => {
      if (product.availability_status !== 'AVAILABLE' || product.stock_quantity <= 0) {
        return;
      }

      if (items.length > 0 && items[0].business.id !== business.id) {
        setSwitchPrompt({
          existingBusinessName: items[0].business.name,
          incomingBusinessName: business.name,
          pendingItem: { product, business, quantity, selectedOptions },
        });
        return;
      }

      setItems((prev) =>
        insertOrMergeItem(prev, product, business, quantity, selectedOptions)
      );
    },
    [insertOrMergeItem, items]
  );

  const confirmSwitchBusiness = useCallback(() => {
    if (!switchPrompt) return;
    const { product, business, quantity, selectedOptions } = switchPrompt.pendingItem;
    setItems(insertOrMergeItem([], product, business, quantity, selectedOptions));
    setSwitchPrompt(null);
  }, [insertOrMergeItem, switchPrompt]);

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
    </CartContext.Provider>
  );
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used inside CartProvider');
  return ctx;
}
