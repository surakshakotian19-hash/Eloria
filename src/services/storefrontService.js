import { buildAppUrl } from '../lib/appUrl';
import { getSupabaseClient, requireSupabase } from '../lib/supabase';

function unwrap({ data, error }) {
  if (error) {
    throw new Error(error.message || 'Storefront request failed');
  }
  return data;
}

async function fetchAuthedJson(path, { method = 'GET', body } = {}) {
  const supabase = requireSupabase();
  const { data: sessionData } = await supabase.auth.getSession();
  const token = sessionData?.session?.access_token;
  if (!token) {
    throw new Error('Please sign in to continue.');
  }

  const res = await fetch(path, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: body ? JSON.stringify(body) : undefined,
  });

  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(json.error || `Request failed (${res.status})`);
    err.statusCode = res.status;
    throw err;
  }
  return json;
}

export async function downloadAuthorizedPdf(url, filename) {
  const supabase = requireSupabase();
  const { data: sessionData } = await supabase.auth.getSession();
  const token = sessionData?.session?.access_token;
  if (!token) {
    throw new Error('Please sign in to download this invoice.');
  }

  const res = await fetch(url, {
    method: 'GET',
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    const errJson = await res.json().catch(() => ({}));
    throw new Error(errJson.error || `Unable to download invoice (${res.status})`);
  }

  const blob = await res.blob();
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(objectUrl);
}

export function getPrimaryProductImage(product, variantId = null) {
  const images = [...(product.product_images ?? [])].sort(
    (a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0),
  );
  if (variantId) {
    const variantImg = images.find((img) => img.variant_id === variantId);
    if (variantImg) return variantImg;
  }
  return images.find((img) => img.is_primary) ?? images[0] ?? null;
}

export function getVariantAvailableStock(variant, fulfilmentType) {
  if (!variant || !variant.is_active) return 0;
  if (fulfilmentType === 'made_to_order') return 20;
  const inv = Array.isArray(variant.inventory_items)
    ? variant.inventory_items[0]
    : variant.inventory_items;
  if (!inv) return 0;
  return Math.max(0, Number(inv.quantity_on_hand || 0) - Number(inv.quantity_reserved || 0));
}

export function getLowestActiveVariant(product) {
  const active = (product.product_variants ?? []).filter((v) => v.is_active);
  if (active.length === 0) return null;
  return [...active].sort((a, b) => a.selling_price_minor - b.selling_price_minor)[0];
}

export function computeReviewSummary(reviews) {
  const approved = (reviews ?? []).filter((r) => r.moderation_status === 'approved');
  if (approved.length === 0) {
    return { count: 0, average: null };
  }
  const sum = approved.reduce((acc, r) => acc + Number(r.rating || 0), 0);
  return {
    count: approved.length,
    average: Number((sum / approved.length).toFixed(1)),
  };
}

const PRODUCT_SELECT = `
  *,
  category:categories!products_category_id_fkey(id, name, slug, parent_id),
  subcategory:categories!products_subcategory_id_fkey(id, name, slug),
  collection:collections(id, name, slug, brand_line),
  diamond_attributes(*),
  certificates(*),
  product_variants(*, inventory_items(*)),
  product_images(*),
  reviews(id, rating, moderation_status)
`;

export const storefrontService = {
  async getPublicChrome() {
    const supabase = getSupabaseClient();
    if (!supabase) {
      return {
        settings: null,
        banners: [],
        categories: [],
        collections: [],
      };
    }

    const [settingsRes, bannersRes, categoriesRes, collectionsRes] = await Promise.all([
      supabase.from('website_settings').select('*').eq('id', 'default').maybeSingle(),
      supabase
        .from('banners_content')
        .select('*')
        .eq('is_active', true)
        .order('sort_order', { ascending: true }),
      supabase
        .from('categories')
        .select('*')
        .eq('is_active', true)
        .order('sort_order', { ascending: true }),
      supabase.from('collections').select('*').eq('is_active', true).order('name'),
    ]);

    return {
      settings: settingsRes.data ?? null,
      banners: bannersRes.data ?? [],
      categories: categoriesRes.data ?? [],
      collections: collectionsRes.data ?? [],
    };
  },

  async getHomeData() {
    const supabase = getSupabaseClient();
    if (!supabase) {
      return {
        settings: null,
        banners: [],
        categories: [],
        collections: [],
        featuredProducts: [],
        newArrivals: [],
      };
    }

    const [chrome, productsRes] = await Promise.all([
      this.getPublicChrome(),
      supabase
        .from('products')
        .select(PRODUCT_SELECT)
        .eq('status', 'active')
        .order('created_at', { ascending: false })
        .limit(12),
    ]);

    const activeProducts = productsRes.data ?? [];
    return {
      ...chrome,
      featuredProducts: activeProducts.slice(0, 8),
      newArrivals: activeProducts.slice(0, 4),
    };
  },

  async queryCatalogue(filters = {}) {
    const supabase = getSupabaseClient();
    if (!supabase) {
      return {
        items: [],
        totalCount: 0,
        page: 1,
        pageSize: 12,
        totalPages: 1,
        facets: {
          shapes: [],
          metals: [],
          purities: [],
          colors: [],
          sizes: [],
        },
      };
    }

    const page = Math.max(1, Number(filters.page || 1));
    const pageSize = Math.min(24, Math.max(1, Number(filters.pageSize || 12)));

    let dbQuery = supabase
      .from('products')
      .select(PRODUCT_SELECT, { count: 'exact' })
      .eq('status', 'active');

    if (filters.fulfilmentType) {
      dbQuery = dbQuery.eq('fulfilment_type', filters.fulfilmentType);
    }

    if (filters.sort === 'name_asc') {
      dbQuery = dbQuery.order('title', { ascending: true });
    } else {
      dbQuery = dbQuery.order('created_at', { ascending: false });
    }

    const { data, error } = await dbQuery.range(0, 199);
    if (error) throw new Error(error.message);
    const allActive = data ?? [];

    const shapesSet = new Set();
    const metalsSet = new Set();
    const puritiesSet = new Set();
    const colorsSet = new Set();
    const sizesSet = new Set();

    for (const p of allActive) {
      const diamond = Array.isArray(p.diamond_attributes)
        ? p.diamond_attributes[0]
        : p.diamond_attributes;
      if (diamond?.shape) shapesSet.add(diamond.shape);
      for (const v of p.product_variants ?? []) {
        if (!v.is_active) continue;
        if (v.metal_type) metalsSet.add(v.metal_type);
        if (v.metal_purity) puritiesSet.add(v.metal_purity);
        if (v.metal_color) colorsSet.add(v.metal_color);
        if (v.ring_size) sizesSet.add(v.ring_size);
      }
    }

    const search = String(filters.search || '')
      .trim()
      .toLowerCase();

    let filtered = allActive.filter((p) => {
      const diamond = Array.isArray(p.diamond_attributes)
        ? p.diamond_attributes[0]
        : p.diamond_attributes;
      const variants = (p.product_variants ?? []).filter((v) => v.is_active);
      if (variants.length === 0) return false;

      if (filters.categorySlug && p.category?.slug !== filters.categorySlug) return false;
      if (filters.subcategorySlug && p.subcategory?.slug !== filters.subcategorySlug) return false;
      if (filters.collectionSlug && p.collection?.slug !== filters.collectionSlug) return false;
      if (filters.diamondType && diamond?.diamond_type !== filters.diamondType) return false;
      if (filters.shape && diamond?.shape !== filters.shape) return false;

      if (filters.minCarat !== undefined && filters.minCarat !== '') {
        if (!diamond || Number(diamond.carat_weight) < Number(filters.minCarat)) return false;
      }
      if (filters.maxCarat !== undefined && filters.maxCarat !== '') {
        if (!diamond || Number(diamond.carat_weight) > Number(filters.maxCarat)) return false;
      }

      if (filters.metalType && !variants.some((v) => v.metal_type === filters.metalType)) {
        return false;
      }
      if (filters.metalPurity && !variants.some((v) => v.metal_purity === filters.metalPurity)) {
        return false;
      }
      if (filters.metalColor && !variants.some((v) => v.metal_color === filters.metalColor)) {
        return false;
      }
      if (filters.ringSize && !variants.some((v) => v.ring_size === filters.ringSize)) {
        return false;
      }
      if (filters.availability === 'in_stock') {
        const hasStock = variants.some((v) => getVariantAvailableStock(v, p.fulfilment_type) > 0);
        if (!hasStock) return false;
      }

      const lowest = getLowestActiveVariant(p);
      if (filters.minPriceMinor !== undefined && filters.minPriceMinor !== '') {
        if (!lowest || lowest.selling_price_minor < Number(filters.minPriceMinor)) return false;
      }
      if (filters.maxPriceMinor !== undefined && filters.maxPriceMinor !== '') {
        if (!lowest || lowest.selling_price_minor > Number(filters.maxPriceMinor)) return false;
      }

      if (search) {
        const haystack = [
          p.title,
          p.subtitle,
          p.description,
          p.category?.name,
          p.subcategory?.name,
          p.collection?.name,
          diamond?.shape,
          diamond?.diamond_type,
          ...variants.flatMap((v) => [v.sku, v.metal_type, v.metal_color, v.metal_purity]),
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(search)) return false;
      }

      return true;
    });

    if (filters.sort === 'price_asc') {
      filtered = [...filtered].sort(
        (a, b) =>
          (getLowestActiveVariant(a)?.selling_price_minor ?? 0) -
          (getLowestActiveVariant(b)?.selling_price_minor ?? 0),
      );
    } else if (filters.sort === 'price_desc') {
      filtered = [...filtered].sort(
        (a, b) =>
          (getLowestActiveVariant(b)?.selling_price_minor ?? 0) -
          (getLowestActiveVariant(a)?.selling_price_minor ?? 0),
      );
    } else if (filters.sort === 'name_asc') {
      filtered = [...filtered].sort((a, b) => a.title.localeCompare(b.title));
    } else if (filters.sort === 'newest') {
      filtered = [...filtered].sort((a, b) => b.created_at.localeCompare(a.created_at));
    }

    const totalCount = filtered.length;
    const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
    const safePage = Math.min(page, totalPages);
    const startIdx = (safePage - 1) * pageSize;

    return {
      items: filtered.slice(startIdx, startIdx + pageSize),
      totalCount,
      page: safePage,
      pageSize,
      totalPages,
      facets: {
        shapes: [...shapesSet].sort(),
        metals: [...metalsSet].sort(),
        purities: [...puritiesSet].sort(),
        colors: [...colorsSet].sort(),
        sizes: [...sizesSet].sort(),
      },
    };
  },

  async getProductBySlug(slug) {
    const supabase = requireSupabase();
    const product = unwrap(
      await supabase
        .from('products')
        .select(PRODUCT_SELECT)
        .eq('slug', slug)
        .eq('status', 'active')
        .maybeSingle(),
    );
    if (!product) return null;

    const reviews = unwrap(
      await supabase
        .from('reviews')
        .select('*')
        .eq('product_id', product.id)
        .order('created_at', { ascending: false }),
    );

    const related = unwrap(
      await supabase
        .from('products')
        .select(PRODUCT_SELECT)
        .eq('status', 'active')
        .eq('category_id', product.category_id)
        .neq('id', product.id)
        .limit(4),
    );

    return {
      product,
      reviews: reviews ?? [],
      relatedProducts: related ?? [],
    };
  },

  async getActiveTaxAndShipping() {
    const supabase = getSupabaseClient();
    if (!supabase) return { taxConfig: null, shippingMethod: null, storeConfig: null };

    const [taxRes, shipRes, settingsRes] = await Promise.all([
      supabase
        .from('tax_configs')
        .select('*')
        .eq('is_active', true)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle(),
      supabase
        .from('shipping_settings')
        .select('*')
        .eq('is_active', true)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle(),
      supabase.from('website_settings').select('*').eq('id', 'default').maybeSingle(),
    ]);

    return {
      taxConfig: taxRes.data ?? null,
      shippingMethod: shipRes.data ?? null,
      storeConfig: settingsRes.data ?? null,
    };
  },

  async revalidateVariants(variantIds) {
    const supabase = getSupabaseClient();
    if (!supabase || !variantIds?.length) return [];
    const res = await supabase
      .from('product_variants')
      .select(
        '*, inventory_items(*), product:products(*, product_images(*), tax_config:tax_configs(*))',
      )
      .in('id', variantIds);
    if (!res.error) return res.data ?? [];

    const fallback = await supabase
      .from('product_variants')
      .select('*, inventory_items(*), product:products(*, product_images(*))')
      .in('id', variantIds);
    if (fallback.error) throw new Error(fallback.error.message);
    return fallback.data ?? [];
  },
};

export const customerAuthService = {
  async register({ fullName, email, password }) {
    const supabase = requireSupabase();
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        emailRedirectTo: buildAppUrl('/login'),
        data: { full_name: fullName.trim() },
      },
    });
    if (error) throw new Error(error.message);
    return data;
  },

  async login({ email, password }) {
    const supabase = requireSupabase();
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (error) throw new Error(error.message);
    const profile = await this.getProfile(data.user.id);
    if (!profile?.is_active) {
      await supabase.auth.signOut();
      throw new Error('This account has been deactivated.');
    }
    return profile;
  },

  async logout() {
    const supabase = requireSupabase();
    const { error } = await supabase.auth.signOut();
    if (error) throw new Error(error.message);
  },

  async requestPasswordReset(email) {
    const supabase = requireSupabase();
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: buildAppUrl('/reset-password'),
    });
    if (error) throw new Error(error.message);
  },

  async updatePassword(password) {
    const supabase = requireSupabase();
    const { error } = await supabase.auth.updateUser({ password });
    if (error) throw new Error(error.message);
  },

  async getProfile(userId) {
    const supabase = requireSupabase();
    return unwrap(await supabase.from('users').select('*').eq('id', userId).maybeSingle());
  },

  async updateProfile({ fullName, phone }) {
    const supabase = requireSupabase();
    return unwrap(
      await supabase.rpc('update_customer_profile', {
        p_full_name: fullName,
        p_phone: phone || '',
      }),
    );
  },
};

export const customerAccountService = {
  async listAddresses(userId) {
    const supabase = requireSupabase();
    return (
      unwrap(
        await supabase
          .from('customer_addresses')
          .select('*')
          .eq('user_id', userId)
          .order('is_default', { ascending: false })
          .order('created_at', { ascending: false }),
      ) ?? []
    );
  },

  async saveAddress(userId, address) {
    const supabase = requireSupabase();
    if (address.is_default) {
      await supabase.from('customer_addresses').update({ is_default: false }).eq('user_id', userId);
    }
    const payload = {
      user_id: userId,
      label: address.label || 'Home',
      recipient_name: address.recipient_name.trim(),
      phone: address.phone.trim(),
      line1: address.line1.trim(),
      line2: address.line2?.trim() || null,
      city: address.city.trim(),
      state: address.state.trim(),
      postal_code: address.postal_code.trim(),
      country_code: address.country_code || 'IN',
      is_default: Boolean(address.is_default),
    };
    return address.id
      ? unwrap(
          await supabase
            .from('customer_addresses')
            .update(payload)
            .eq('id', address.id)
            .eq('user_id', userId)
            .select()
            .single(),
        )
      : unwrap(await supabase.from('customer_addresses').insert(payload).select().single());
  },

  async deleteAddress(userId, addressId) {
    const supabase = requireSupabase();
    unwrap(
      await supabase.from('customer_addresses').delete().eq('id', addressId).eq('user_id', userId),
    );
  },

  async listWishlist(userId) {
    const supabase = requireSupabase();
    const rows =
      unwrap(
        await supabase
          .from('wishlists')
          .select('product_id')
          .eq('user_id', userId)
          .order('created_at', { ascending: false }),
      ) ?? [];
    return rows.map((r) => r.product_id);
  },

  async toggleWishlist(userId, productId, currentlySaved) {
    const supabase = requireSupabase();
    if (currentlySaved) {
      unwrap(
        await supabase.from('wishlists').delete().eq('user_id', userId).eq('product_id', productId),
      );
      return false;
    }
    unwrap(
      await supabase
        .from('wishlists')
        .upsert({ user_id: userId, product_id: productId }, { onConflict: 'user_id,product_id' }),
    );
    return true;
  },

  async listWishlistProducts(productIds) {
    const supabase = getSupabaseClient();
    if (!supabase || !productIds?.length) return [];
    const { data, error } = await supabase
      .from('products')
      .select(PRODUCT_SELECT)
      .eq('status', 'active')
      .in('id', productIds);
    if (error) throw new Error(error.message);
    return data ?? [];
  },

  async loadDbCart(userId) {
    const supabase = requireSupabase();
    let cart = unwrap(await supabase.from('carts').select('*').eq('user_id', userId).maybeSingle());
    if (!cart) {
      cart = unwrap(await supabase.from('carts').insert({ user_id: userId }).select().single());
    }
    const primary = await supabase
      .from('cart_items')
      .select(
        '*, variant:product_variants(*, inventory_items(*), product:products(*, product_images(*), tax_config:tax_configs(*)))',
      )
      .eq('cart_id', cart.id);

    if (!primary.error) {
      return { cartId: cart.id, items: primary.data ?? [] };
    }

    const fallback = unwrap(
      await supabase
        .from('cart_items')
        .select(
          '*, variant:product_variants(*, inventory_items(*), product:products(*, product_images(*)))',
        )
        .eq('cart_id', cart.id),
    );
    return { cartId: cart.id, items: fallback ?? [] };
  },

  async syncCartItem(userId, variantId, quantity) {
    const supabase = requireSupabase();
    const { cartId } = await this.loadDbCart(userId);
    if (quantity <= 0) {
      unwrap(
        await supabase
          .from('cart_items')
          .delete()
          .eq('cart_id', cartId)
          .eq('variant_id', variantId),
      );
      return;
    }
    unwrap(
      await supabase
        .from('cart_items')
        .upsert(
          { cart_id: cartId, variant_id: variantId, quantity },
          { onConflict: 'cart_id,variant_id' },
        ),
    );
  },

  async validateCoupon(code, subtotalMinor) {
    const supabase = requireSupabase();
    return unwrap(
      await supabase.rpc('validate_coupon_code', {
        p_code: code,
        p_subtotal_minor: subtotalMinor,
      }),
    );
  },

  async createPaymentOrder(payload) {
    try {
      return await fetchAuthedJson('/api/payments/create-order', {
        method: 'POST',
        body: payload,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      const status = err?.statusCode ?? 0;
      const isServerUnconfigured =
        payload?.paymentMethod === 'cod' &&
        (status === 0 ||
          status === 404 ||
          status >= 500 ||
          msg.includes('SUPABASE_SERVICE_ROLE_KEY') ||
          msg.includes('Server configuration error'));

      if (!isServerUnconfigured) {
        throw err;
      }

      // Direct PostgreSQL SECURITY DEFINER fallback for COD when backend service-role key is not yet attached
      const supabase = requireSupabase();
      const order = unwrap(
        await supabase.rpc('place_cod_customer_order', {
          p_address_id: payload.addressId,
          p_items: (payload.items ?? []).map((i) => ({
            variant_id: i.variantId || i.variant_id,
            quantity: i.quantity,
          })),
          p_coupon_code: payload.couponCode || null,
          p_idempotency_key: payload.idempotencyKey || null,
        }),
      );
      return {
        paymentMethod: 'cod',
        orderId: order.id,
        orderNumber: order.order_number,
        amountMinor: order.total_minor,
        currency: order.currency_code || 'INR',
        order,
      };
    }
  },

  async verifyRazorpayPayment(payload) {
    return fetchAuthedJson('/api/payments/verify', {
      method: 'POST',
      body: payload,
    });
  },

  async recordPaymentFailure(payload) {
    return fetchAuthedJson('/api/payments/failure', {
      method: 'POST',
      body: payload,
    });
  },

  async downloadInvoicePdf(orderId, invoiceNumber) {
    const clean = String(invoiceNumber || orderId).replace(/[^A-Za-z0-9_-]/g, '-');
    return downloadAuthorizedPdf(`/api/invoices/${encodeURIComponent(orderId)}`, `${clean}.pdf`);
  },

  async listOrders(userId) {
    const supabase = requireSupabase();
    return (
      unwrap(
        await supabase
          .from('orders')
          .select('*, order_items(*)')
          .eq('customer_id', userId)
          .order('created_at', { ascending: false }),
      ) ?? []
    );
  },

  async getOrderDetail(userId, orderId) {
    const supabase = requireSupabase();
    const res = await supabase
      .from('orders')
      .select(
        '*, order_items(*), order_status_history(*), invoices(*), payment_attempts(*), payment_refunds(*), shipments(*)',
      )
      .eq('id', orderId)
      .eq('customer_id', userId)
      .maybeSingle();

    if (!res.error) return res.data;

    return unwrap(
      await supabase
        .from('orders')
        .select('*, order_items(*), order_status_history(*), invoices(*)')
        .eq('id', orderId)
        .eq('customer_id', userId)
        .maybeSingle(),
    );
  },

  async submitReview({ productId, rating, title, body }) {
    const supabase = requireSupabase();
    return unwrap(
      await supabase.rpc('submit_product_review', {
        p_product_id: productId,
        p_rating: Number(rating),
        p_title: title,
        p_body: body,
      }),
    );
  },

  async deleteReview(reviewId, userId) {
    const supabase = requireSupabase();
    unwrap(await supabase.from('reviews').delete().eq('id', reviewId).eq('customer_id', userId));
  },

  async submitSupportInquiry({ customerId, customerEmail, message }) {
    const supabase = requireSupabase();
    return unwrap(
      await supabase
        .from('customer_support_notes')
        .insert({
          customer_id: customerId,
          customer_email: customerEmail,
          note: message,
          status: 'open',
        })
        .select()
        .single(),
    );
  },
};
