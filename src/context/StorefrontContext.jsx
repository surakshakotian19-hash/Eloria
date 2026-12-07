import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { getSupabaseClient } from '../lib/supabase';
import {
  customerAccountService,
  customerAuthService,
  getPrimaryProductImage,
  getVariantAvailableStock,
  storefrontService,
} from '../services/storefrontService';

const GUEST_CART_KEY = 'eloria_guest_cart_v1';
const GUEST_WISHLIST_KEY = 'eloria_guest_wishlist_v1';

const StorefrontContext = createContext(null);

function readStorage(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeStorage(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors
  }
}

export function StorefrontProvider({ children }) {
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [chrome, setChrome] = useState({
    settings: null,
    banners: [],
    categories: [],
    collections: [],
  });
  const [wishlistIds, setWishlistIds] = useState(() => readStorage(GUEST_WISHLIST_KEY, []));
  const [cartItems, setCartItems] = useState(() => readStorage(GUEST_CART_KEY, []));
  const [toast, setToast] = useState(null);

  const notify = useCallback((type, text) => {
    setToast({ type, text });
  }, []);

  const clearToast = useCallback(() => setToast(null), []);

  const hydrateAuthenticatedUser = useCallback(async (authUser) => {
    const profile = await customerAuthService.getProfile(authUser.id);
    if (!profile || !profile.is_active) {
      setUser(null);
      return;
    }
    setUser(profile);

    // Merge any guest wishlist items into authenticated Supabase wishlist
    const guestWish = readStorage(GUEST_WISHLIST_KEY, []);
    for (const pid of guestWish) {
      await customerAccountService.toggleWishlist(profile.id, pid, false).catch(() => undefined);
    }
    if (guestWish.length > 0) writeStorage(GUEST_WISHLIST_KEY, []);

    const dbWish = await customerAccountService.listWishlist(profile.id).catch(() => []);
    setWishlistIds(dbWish);

    // Merge any guest cart items into authenticated Supabase cart
    const guestCart = readStorage(GUEST_CART_KEY, []);
    for (const item of guestCart) {
      await customerAccountService
        .syncCartItem(profile.id, item.variantId, item.quantity)
        .catch(() => undefined);
    }
    if (guestCart.length > 0) writeStorage(GUEST_CART_KEY, []);

    const { items } = await customerAccountService
      .loadDbCart(profile.id)
      .catch(() => ({ items: [] }));
    const mapped = items
      .filter(
        (row) => row.variant && row.variant.product?.status === 'active' && row.variant.is_active,
      )
      .map((row) => {
        const img = getPrimaryProductImage(row.variant.product, row.variant.id);
        return {
          variantId: row.variant.id,
          productId: row.variant.product.id,
          slug: row.variant.product.slug,
          title: row.variant.product.title,
          sku: row.variant.sku,
          variantLabel: `${row.variant.metal_color} ${row.variant.metal_type} (${row.variant.metal_purity})${
            row.variant.ring_size ? ` · Size ${row.variant.ring_size}` : ''
          }`,
          mrpMinor: row.variant.mrp_minor,
          unitPriceMinor: row.variant.selling_price_minor,
          hsnCode: row.variant.product.hsn_code || '',
          taxConfig: row.variant.product.tax_config?.is_active
            ? row.variant.product.tax_config
            : null,
          fulfilmentType: row.variant.product.fulfilment_type,
          availableStock: getVariantAvailableStock(
            row.variant,
            row.variant.product.fulfilment_type,
          ),
          imageUrl: img?.public_url ?? '',
          imageAlt: img?.alt_text ?? row.variant.product.title,
          quantity: row.quantity,
        };
      });
    setCartItems(mapped);
  }, []);

  useEffect(() => {
    storefrontService
      .getPublicChrome()
      .then(setChrome)
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    const supabase = getSupabaseClient();
    if (!supabase) {
      setAuthLoading(false);
      return undefined;
    }

    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (data.session?.user) {
          return hydrateAuthenticatedUser(data.session.user);
        }
        return null;
      })
      .catch(() => setUser(null))
      .finally(() => setAuthLoading(false));

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.user) {
        void hydrateAuthenticatedUser(session.user);
      } else {
        setUser(null);
        setWishlistIds(readStorage(GUEST_WISHLIST_KEY, []));
        setCartItems(readStorage(GUEST_CART_KEY, []));
      }
    });

    return () => listener.subscription.unsubscribe();
  }, [hydrateAuthenticatedUser]);

  const addToCart = useCallback(
    async (product, variant, quantity = 1) => {
      const available = getVariantAvailableStock(variant, product.fulfilment_type);
      if (!variant.is_active || product.status !== 'active' || available < quantity) {
        notify('error', 'Selected variant does not have enough available stock.');
        return false;
      }

      const existing = cartItems.find((i) => i.variantId === variant.id);
      const nextQty = Math.min(20, (existing?.quantity ?? 0) + quantity);
      if (nextQty > available) {
        notify('error', `Only ${available} unit(s) available for SKU ${variant.sku}.`);
        return false;
      }

      const img = getPrimaryProductImage(product, variant.id);
      const nextItem = {
        variantId: variant.id,
        productId: product.id,
        slug: product.slug,
        title: product.title,
        sku: variant.sku,
        variantLabel: `${variant.metal_color} ${variant.metal_type} (${variant.metal_purity})${
          variant.ring_size ? ` · Size ${variant.ring_size}` : ''
        }`,
        mrpMinor: variant.mrp_minor,
        unitPriceMinor: variant.selling_price_minor,
        hsnCode: product.hsn_code || '',
        taxConfig: product.tax_config?.is_active ? product.tax_config : null,
        fulfilmentType: product.fulfilment_type,
        availableStock: available,
        imageUrl: img?.public_url ?? '',
        imageAlt: img?.alt_text ?? product.title,
        quantity: nextQty,
      };

      const nextCart = existing
        ? cartItems.map((i) => (i.variantId === variant.id ? nextItem : i))
        : [...cartItems, nextItem];

      setCartItems(nextCart);
      if (user) {
        await customerAccountService.syncCartItem(user.id, variant.id, nextQty);
      } else {
        writeStorage(GUEST_CART_KEY, nextCart);
      }
      notify('success', `Added "${product.title}" to your bag.`);
      return true;
    },
    [cartItems, user, notify],
  );

  const updateCartQuantity = useCallback(
    async (variantId, quantity) => {
      const target = cartItems.find((i) => i.variantId === variantId);
      if (!target) return;
      if (quantity > target.availableStock) {
        notify('error', `Only ${target.availableStock} unit(s) available.`);
        return;
      }

      const nextCart =
        quantity <= 0
          ? cartItems.filter((i) => i.variantId !== variantId)
          : cartItems.map((i) => (i.variantId === variantId ? { ...i, quantity } : i));
      setCartItems(nextCart);
      if (user) {
        await customerAccountService.syncCartItem(user.id, variantId, quantity);
      } else {
        writeStorage(GUEST_CART_KEY, nextCart);
      }
    },
    [cartItems, user, notify],
  );

  const clearCartState = useCallback(() => {
    setCartItems([]);
    writeStorage(GUEST_CART_KEY, []);
  }, []);

  const toggleWishlist = useCallback(
    async (productId) => {
      const exists = wishlistIds.includes(productId);
      if (user) {
        const saved = await customerAccountService.toggleWishlist(user.id, productId, exists);
        setWishlistIds((prev) =>
          saved ? [...new Set([...prev, productId])] : prev.filter((id) => id !== productId),
        );
        notify('success', saved ? 'Saved to your wishlist.' : 'Removed from your wishlist.');
        return;
      }

      const next = exists
        ? wishlistIds.filter((id) => id !== productId)
        : [...wishlistIds, productId];
      setWishlistIds(next);
      writeStorage(GUEST_WISHLIST_KEY, next);
      notify('success', exists ? 'Removed from your wishlist.' : 'Saved to your wishlist.');
    },
    [wishlistIds, user, notify],
  );

  const cartCount = cartItems.reduce((sum, item) => sum + item.quantity, 0);

  return (
    <StorefrontContext.Provider
      value={{
        user,
        setUser,
        authLoading,
        chrome,
        wishlistIds,
        cartItems,
        cartCount,
        toast,
        notify,
        clearToast,
        addToCart,
        updateCartQuantity,
        clearCartState,
        toggleWishlist,
        refreshProfile: async () => {
          if (user) {
            const updated = await customerAuthService.getProfile(user.id);
            setUser(updated);
          }
        },
      }}
    >
      {children}
    </StorefrontContext.Provider>
  );
}

export function useStorefront() {
  const ctx = useContext(StorefrontContext);
  if (!ctx) {
    throw new Error('useStorefront must be used inside StorefrontProvider');
  }
  return ctx;
}
