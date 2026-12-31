import { requireSupabase } from '../lib/supabase';
import { ROLE_PERMISSIONS_FALLBACK } from '../lib/rbac';
import { downloadAuthorizedPdf } from './storefrontService';

async function fetchAdminApi(path, { method = 'GET', body } = {}) {
  const supabase = requireSupabase();
  const { data: sessionData } = await supabase.auth.getSession();
  const token = sessionData?.session?.access_token;
  if (!token) {
    throw new Error('Staff session token missing. Please sign in again.');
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
    throw new Error(json.error || `Admin API request failed (${res.status})`);
  }
  return json;
}

function unwrap({ data, error }) {
  if (error) {
    throw new Error(error.message || 'Supabase database operation failed');
  }
  return data;
}

export async function logActivity(
  actor,
  { action, entityType, entityId, beforeSnapshot, afterSnapshot },
) {
  if (!actor) return;
  const supabase = requireSupabase();
  await supabase.from('activity_logs').insert({
    actor_id: actor.id,
    actor_email: actor.email,
    actor_role: actor.role,
    action,
    entity_type: entityType,
    entity_id: String(entityId),
    before_snapshot: beforeSnapshot ?? null,
    after_snapshot: afterSnapshot ?? null,
  });
}

export const authService = {
  async signIn(email, password) {
    const supabase = requireSupabase();
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw new Error(error.message);
    return this.loadActorContext(data.user.id);
  },

  async signOut(actor) {
    const supabase = requireSupabase();
    if (actor) {
      await logActivity(actor, {
        action: 'auth.logout',
        entityType: 'user',
        entityId: actor.id,
      });
    }
    const { error } = await supabase.auth.signOut();
    if (error) throw new Error(error.message);
  },

  async loadActorContext(userId) {
    const supabase = requireSupabase();
    const userRow = unwrap(await supabase.from('users').select('*').eq('id', userId).maybeSingle());
    if (!userRow) {
      throw new Error(
        'Authenticated user does not have a profile row in public.users yet. See Supabase Setup Guide.',
      );
    }
    if (!userRow.is_active) {
      await supabase.auth.signOut();
      throw new Error('This staff account is deactivated.');
    }
    if (userRow.role === 'customer') {
      await supabase.auth.signOut();
      throw new Error('Customer accounts cannot access the Admin Panel.');
    }

    const permRows = unwrap(
      await supabase.from('role_permissions').select('permission').eq('role', userRow.role),
    );
    const permissions =
      permRows?.length > 0
        ? permRows.map((r) => r.permission)
        : (ROLE_PERMISSIONS_FALLBACK[userRow.role] ?? []);

    return {
      id: userRow.id,
      email: userRow.email,
      fullName: userRow.full_name,
      role: userRow.role,
      isActive: userRow.is_active,
      tokenVersion: userRow.token_version,
      permissions,
    };
  },
};

export const adminService = {
  async getDashboardStats() {
    const supabase = requireSupabase();
    const [products, inventory, orders, notifications, activity] = await Promise.all([
      supabase.from('products').select('id, status'),
      supabase
        .from('inventory_items')
        .select('variant_id, quantity_on_hand, quantity_reserved, low_stock_threshold'),
      supabase.from('orders').select('id, status, total_minor'),
      supabase
        .from('admin_notifications')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(8),
      supabase.from('activity_logs').select('*').order('created_at', { ascending: false }).limit(8),
    ]);

    const productRows = unwrap(products) ?? [];
    const invRows = unwrap(inventory) ?? [];
    const orderRows = unwrap(orders) ?? [];

    return {
      activeProducts: productRows.filter((p) => p.status === 'active').length,
      totalProducts: productRows.length,
      lowStockCount: invRows.filter(
        (i) => i.quantity_on_hand - i.quantity_reserved <= i.low_stock_threshold,
      ).length,
      totalOrders: orderRows.length,
      pendingOrders: orderRows.filter((o) => o.status === 'pending').length,
      orderVolumeMinor: orderRows.reduce((sum, o) => sum + Number(o.total_minor || 0), 0),
      recentNotifications: unwrap(notifications) ?? [],
      recentActivity: unwrap(activity) ?? [],
    };
  },

  // Collections (Single-brand lines)
  async listCollections() {
    const supabase = requireSupabase();
    return unwrap(await supabase.from('collections').select('*').order('name')) ?? [];
  },

  async saveCollection(actor, payload) {
    const supabase = requireSupabase();
    const record = payload.id
      ? unwrap(
          await supabase
            .from('collections')
            .update({
              slug: payload.slug,
              name: payload.name,
              brand_line: payload.brand_line || 'ELORIA',
              description: payload.description || '',
              is_featured: Boolean(payload.is_featured),
              is_active: Boolean(payload.is_active),
            })
            .eq('id', payload.id)
            .select()
            .single(),
        )
      : unwrap(
          await supabase
            .from('collections')
            .insert({
              slug: payload.slug,
              name: payload.name,
              brand_line: payload.brand_line || 'ELORIA',
              description: payload.description || '',
              is_featured: Boolean(payload.is_featured),
              is_active: Boolean(payload.is_active),
            })
            .select()
            .single(),
        );
    await logActivity(actor, {
      action: payload.id ? 'collection.updated' : 'collection.created',
      entityType: 'collection',
      entityId: record.id,
      afterSnapshot: record,
    });
    return record;
  },

  // Categories & Subcategories
  async listCategories() {
    const supabase = requireSupabase();
    return unwrap(await supabase.from('categories').select('*').order('sort_order')) ?? [];
  },

  async saveCategory(actor, payload) {
    const supabase = requireSupabase();
    const values = {
      slug: payload.slug,
      name: payload.name,
      description: payload.description || '',
      parent_id: payload.parent_id || null,
      sort_order: Number(payload.sort_order || 0),
      is_active: Boolean(payload.is_active),
    };
    const record = payload.id
      ? unwrap(
          await supabase.from('categories').update(values).eq('id', payload.id).select().single(),
        )
      : unwrap(await supabase.from('categories').insert(values).select().single());

    await logActivity(actor, {
      action: payload.id ? 'category.updated' : 'category.created',
      entityType: 'category',
      entityId: record.id,
      afterSnapshot: record,
    });
    return record;
  },

  // Suppliers / Dealers
  async listSuppliers() {
    const supabase = requireSupabase();
    return unwrap(await supabase.from('suppliers').select('*').order('name')) ?? [];
  },

  async saveSupplier(actor, payload) {
    const supabase = requireSupabase();
    const values = {
      name: payload.name,
      contact_person: payload.contact_person || '',
      email: payload.email || '',
      phone: payload.phone || '',
      city: payload.city || '',
      state: payload.state || '',
      address: payload.address || '',
      gstin: payload.gstin || '',
      notes: payload.notes || '',
      is_active: payload.is_active ?? true,
    };
    const record = payload.id
      ? unwrap(
          await supabase.from('suppliers').update(values).eq('id', payload.id).select().single(),
        )
      : unwrap(await supabase.from('suppliers').insert(values).select().single());

    await logActivity(actor, {
      action: payload.id ? 'supplier.updated' : 'supplier.created',
      entityType: 'supplier',
      entityId: record.id,
      afterSnapshot: record,
    });
    return record;
  },

  // Products, Variants, Diamond Attributes & Images
  async listProducts() {
    const supabase = requireSupabase();
    return (
      unwrap(
        await supabase
          .from('products')
          .select(
            `
            *,
            category:categories!products_category_id_fkey(id, name, slug),
            subcategory:categories!products_subcategory_id_fkey(id, name),
            collection:collections(id, name),
            supplier:suppliers(id, name),
            diamond_attributes(*),
            certificates(*),
            product_variants(*, inventory_items(*)),
            product_images(*)
          `,
          )
          .order('created_at', { ascending: false }),
      ) ?? []
    );
  },

  async createProduct(actor, input) {
    const supabase = requireSupabase();
    const baseProduct = {
      slug: input.slug,
      title: input.title,
      subtitle: input.subtitle || '',
      description: input.description || '',
      category_id: input.category_id,
      subcategory_id: input.subcategory_id || null,
      collection_id: input.collection_id || null,
      supplier_id: input.supplier_id || null,
      fulfilment_type: input.fulfilment_type,
      status: input.status || 'draft',
      care_instructions: input.care_instructions || '',
      is_demo_seed: Boolean(input.is_demo_seed),
    };
    const extendedProduct = {
      ...baseProduct,
      hsn_code: input.hsn_code || '',
      tax_config_id: input.tax_config_id || null,
    };

    let productRes = await supabase.from('products').insert(extendedProduct).select().single();
    if (productRes.error && productRes.error.code === '42703') {
      productRes = await supabase.from('products').insert(baseProduct).select().single();
    }
    const product = unwrap(productRes);

    if (input.diamond) {
      unwrap(
        await supabase.from('diamond_attributes').insert({
          product_id: product.id,
          diamond_type: input.diamond.diamond_type,
          carat_weight: input.diamond.carat_weight,
          cut_grade: input.diamond.cut_grade || null,
          color_grade: input.diamond.color_grade || null,
          clarity_grade: input.diamond.clarity_grade || null,
          shape: input.diamond.shape,
          setting_type: input.diamond.setting_type || null,
        }),
      );
    }

    const variant = unwrap(
      await supabase
        .from('product_variants')
        .insert({
          product_id: product.id,
          sku: input.variant.sku,
          metal_type: input.variant.metal_type,
          metal_purity: input.variant.metal_purity,
          metal_color: input.variant.metal_color,
          ring_size: input.variant.ring_size || null,
          currency_code: 'INR',
          mrp_minor: input.variant.mrp_minor,
          selling_price_minor: input.variant.selling_price_minor,
          made_to_order_lead_days: input.variant.made_to_order_lead_days || null,
        })
        .select()
        .single(),
    );

    unwrap(
      await supabase.from('inventory_items').insert({
        variant_id: variant.id,
        quantity_on_hand: input.variant.initial_stock || 0,
        quantity_reserved: 0,
        low_stock_threshold: input.variant.low_stock_threshold ?? 2,
      }),
    );

    await logActivity(actor, {
      action: 'product.created',
      entityType: 'product',
      entityId: product.id,
      afterSnapshot: { product, variant },
    });
    return product;
  },

  async updateProductStatus(actor, productId, status) {
    const supabase = requireSupabase();
    const updated = unwrap(
      await supabase.from('products').update({ status }).eq('id', productId).select().single(),
    );
    await logActivity(actor, {
      action: 'product.status_updated',
      entityType: 'product',
      entityId: productId,
      afterSnapshot: { status },
    });
    return updated;
  },

  async addVariant(actor, productId, variantInput) {
    const supabase = requireSupabase();
    const variant = unwrap(
      await supabase
        .from('product_variants')
        .insert({
          product_id: productId,
          sku: variantInput.sku,
          metal_type: variantInput.metal_type,
          metal_purity: variantInput.metal_purity,
          metal_color: variantInput.metal_color,
          ring_size: variantInput.ring_size || null,
          currency_code: 'INR',
          mrp_minor: variantInput.mrp_minor,
          selling_price_minor: variantInput.selling_price_minor,
          made_to_order_lead_days: variantInput.made_to_order_lead_days || null,
        })
        .select()
        .single(),
    );
    unwrap(
      await supabase.from('inventory_items').insert({
        variant_id: variant.id,
        quantity_on_hand: variantInput.initial_stock || 0,
        quantity_reserved: 0,
        low_stock_threshold: 2,
      }),
    );
    await logActivity(actor, {
      action: 'variant.created',
      entityType: 'product_variant',
      entityId: variant.id,
      afterSnapshot: variant,
    });
    return variant;
  },

  async updateVariantPricing(actor, variantId, mrpMinor, sellingPriceMinor) {
    const supabase = requireSupabase();
    const updated = unwrap(
      await supabase
        .from('product_variants')
        .update({ mrp_minor: mrpMinor, selling_price_minor: sellingPriceMinor })
        .eq('id', variantId)
        .select()
        .single(),
    );
    await logActivity(actor, {
      action: 'pricing.updated',
      entityType: 'product_variant',
      entityId: variantId,
      afterSnapshot: { mrp_minor: mrpMinor, selling_price_minor: sellingPriceMinor },
    });
    return updated;
  },

  async uploadProductImage(actor, productId, file, altText, isPrimary = false) {
    const supabase = requireSupabase();
    const ext = file.name.split('.').pop() || 'webp';
    const path = `products/${productId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const { error: uploadError } = await supabase.storage.from('eloria-media').upload(path, file, {
      contentType: file.type,
      upsert: false,
    });
    if (uploadError) throw new Error(uploadError.message);

    const { data: urlData } = supabase.storage.from('eloria-media').getPublicUrl(path);
    const imageRow = unwrap(
      await supabase
        .from('product_images')
        .insert({
          product_id: productId,
          storage_path: path,
          public_url: urlData.publicUrl,
          alt_text: altText,
          media_role: isPrimary ? 'primary' : 'gallery',
          is_primary: isPrimary,
        })
        .select()
        .single(),
    );
    await logActivity(actor, {
      action: 'product_image.uploaded',
      entityType: 'product_image',
      entityId: imageRow.id,
      afterSnapshot: { storage_path: path },
    });
    return imageRow;
  },

  async deleteProductImage(actor, image) {
    const supabase = requireSupabase();
    if (image.storage_path) {
      await supabase.storage.from('eloria-media').remove([image.storage_path]);
    }
    unwrap(await supabase.from('product_images').delete().eq('id', image.id));
    await logActivity(actor, {
      action: 'product_image.deleted',
      entityType: 'product_image',
      entityId: image.id,
    });
  },

  // Inventory
  async listInventoryMovements() {
    const supabase = requireSupabase();
    return (
      unwrap(
        await supabase
          .from('inventory_movements')
          .select('*, variant:product_variants(sku), supplier:suppliers(name)')
          .order('created_at', { ascending: false })
          .limit(50),
      ) ?? []
    );
  },

  async adjustStock({ variantId, movementType, delta, reason, supplierId = null }) {
    const supabase = requireSupabase();
    return unwrap(
      await supabase.rpc('adjust_inventory_stock', {
        p_variant_id: variantId,
        p_movement_type: movementType,
        p_delta: delta,
        p_reason: reason,
        p_supplier_id: supplierId,
      }),
    );
  },

  // Tax (GST/CGST/SGST/IGST)
  async listTaxConfigs() {
    const supabase = requireSupabase();
    return (
      unwrap(
        await supabase.from('tax_configs').select('*').order('created_at', { ascending: false }),
      ) ?? []
    );
  },

  async saveTaxConfig(actor, payload) {
    const supabase = requireSupabase();
    const baseValues = {
      name: payload.name,
      hsn_sac_code: payload.hsn_sac_code || '',
      gst_rate_bps: payload.gst_rate_bps,
      cgst_rate_bps: payload.cgst_rate_bps,
      sgst_rate_bps: payload.sgst_rate_bps,
      igst_rate_bps: payload.igst_rate_bps,
      is_gst_registered: Boolean(payload.is_gst_registered),
      gstin: payload.gstin || '',
      is_active: Boolean(payload.is_active),
      notes: payload.notes || '',
    };
    const values = {
      ...baseValues,
      pricing_mode: payload.pricing_mode === 'inclusive' ? 'inclusive' : 'exclusive',
      tax_category: payload.tax_category || 'general',
      applies_to_shipping: Boolean(payload.applies_to_shipping),
      tax_rounding_mode: payload.tax_rounding_mode === 'floor' ? 'floor' : 'half_up',
    };

    const runMutation = (vals) =>
      payload.id
        ? supabase.from('tax_configs').update(vals).eq('id', payload.id).select().single()
        : supabase.from('tax_configs').insert(vals).select().single();

    let res = await runMutation(values);
    if (res.error && res.error.code === '42703') {
      res = await runMutation(baseValues);
    }
    const record = unwrap(res);

    await logActivity(actor, {
      action: payload.id ? 'tax_config.updated' : 'tax_config.created',
      entityType: 'tax_config',
      entityId: record.id,
      afterSnapshot: record,
    });
    return record;
  },

  // Shipping Settings
  async listShippingSettings() {
    const supabase = requireSupabase();
    return (
      unwrap(
        await supabase
          .from('shipping_settings')
          .select('*')
          .order('created_at', { ascending: false }),
      ) ?? []
    );
  },

  async saveShippingSetting(actor, payload) {
    const supabase = requireSupabase();
    const baseValues = {
      method_name: payload.method_name,
      courier_partner: payload.courier_partner || '',
      is_insured: Boolean(payload.is_insured),
      requires_signature: Boolean(payload.requires_signature),
      currency_code: 'INR',
      flat_fee_minor: payload.flat_fee_minor,
      free_shipping_threshold_minor: payload.free_shipping_threshold_minor ?? null,
      estimated_dispatch_days: payload.estimated_dispatch_days ?? null,
      is_active: Boolean(payload.is_active),
      notes: payload.notes || '',
    };
    const values = {
      ...baseValues,
      delivery_eta_label: payload.delivery_eta_label || '',
      made_to_order_extra_days: Number(payload.made_to_order_extra_days || 0),
      cod_fee_minor: Number(payload.cod_fee_minor || 0),
      pincode_rules: Array.isArray(payload.pincode_rules) ? payload.pincode_rules : [],
    };
    const runMutation = (vals) =>
      payload.id
        ? supabase.from('shipping_settings').update(vals).eq('id', payload.id).select().single()
        : supabase.from('shipping_settings').insert(vals).select().single();

    let res = await runMutation(values);
    if (res.error && res.error.code === '42703') {
      res = await runMutation(baseValues);
    }
    const record = unwrap(res);

    await logActivity(actor, {
      action: payload.id ? 'shipping_setting.updated' : 'shipping_setting.created',
      entityType: 'shipping_setting',
      entityId: record.id,
      afterSnapshot: record,
    });
    return record;
  },

  // Coupons
  async listCoupons() {
    const supabase = requireSupabase();
    return (
      unwrap(
        await supabase.from('coupons').select('*').order('created_at', { ascending: false }),
      ) ?? []
    );
  },

  async saveCoupon(actor, payload) {
    const supabase = requireSupabase();
    const values = {
      code: payload.code,
      description: payload.description || '',
      discount_type: payload.discount_type,
      discount_value: payload.discount_value,
      currency_code: 'INR',
      min_order_minor: payload.min_order_minor || 0,
      max_uses: payload.max_uses || null,
      expires_at: payload.expires_at || null,
      is_active: Boolean(payload.is_active),
    };
    const record = payload.id
      ? unwrap(await supabase.from('coupons').update(values).eq('id', payload.id).select().single())
      : unwrap(await supabase.from('coupons').insert(values).select().single());

    await logActivity(actor, {
      action: payload.id ? 'coupon.updated' : 'coupon.created',
      entityType: 'coupon',
      entityId: record.id,
      afterSnapshot: record,
    });
    return record;
  },

  // Banners & Homepage Content
  async listBanners() {
    const supabase = requireSupabase();
    return unwrap(await supabase.from('banners_content').select('*').order('sort_order')) ?? [];
  },

  async saveBanner(actor, payload) {
    const supabase = requireSupabase();
    const values = {
      slug: payload.slug,
      section_type: payload.section_type,
      eyebrow: payload.eyebrow || '',
      title: payload.title,
      body: payload.body || '',
      cta_label: payload.cta_label || '',
      cta_href: payload.cta_href || '',
      image_url: payload.image_url || '',
      sort_order: Number(payload.sort_order || 0),
      is_active: Boolean(payload.is_active),
    };
    const record = payload.id
      ? unwrap(
          await supabase
            .from('banners_content')
            .update(values)
            .eq('id', payload.id)
            .select()
            .single(),
        )
      : unwrap(await supabase.from('banners_content').insert(values).select().single());

    await logActivity(actor, {
      action: payload.id ? 'banner.updated' : 'banner.created',
      entityType: 'banners_content',
      entityId: record.id,
      afterSnapshot: record,
    });
    return record;
  },

  // Orders & Invoices
  async listOrders() {
    const supabase = requireSupabase();
    const res = await supabase
      .from('orders')
      .select(
        '*, order_items(*), order_status_history(*), invoices(*), payment_attempts(*), payment_refunds(*), shipments(*)',
      )
      .order('created_at', { ascending: false });

    if (!res.error) return res.data ?? [];

    return (
      unwrap(
        await supabase
          .from('orders')
          .select('*, order_items(*), order_status_history(*), invoices(*)')
          .order('created_at', { ascending: false }),
      ) ?? []
    );
  },

  // Payments, Refunds & Webhooks
  async listPayments() {
    const supabase = requireSupabase();
    const res = await supabase
      .from('payment_attempts')
      .select(
        '*, order:orders(id, order_number, customer_id, customer_name, customer_email, status, payment_status, payment_method, total_minor, amount_paid_minor, amount_refunded_minor, invoices(*), payment_refunds(*))',
      )
      .order('created_at', { ascending: false });
    if (res.error) {
      return [];
    }
    return res.data ?? [];
  },

  async listWebhookEvents() {
    const supabase = requireSupabase();
    const res = await supabase
      .from('payment_webhook_events')
      .select('*')
      .order('received_at', { ascending: false })
      .limit(50);
    if (res.error) {
      return [];
    }
    return res.data ?? [];
  },

  async createRefund({ orderId, amountMinor, reason, reference, idempotencyKey }) {
    return fetchAdminApi('/api/admin/refunds', {
      method: 'POST',
      body: { orderId, amountMinor, reason, reference, idempotencyKey },
    });
  },

  async reconcileOrderPayment(orderId) {
    return fetchAdminApi('/api/admin/payments/reconcile', {
      method: 'POST',
      body: { action: 'reconcile_razorpay', orderId },
    });
  },

  async confirmCodCollection(orderId, collectedAmountMinor) {
    try {
      return await fetchAdminApi('/api/admin/payments/reconcile', {
        method: 'POST',
        body: { action: 'confirm_cod_collection', orderId, collectedAmountMinor },
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (
        !msg.includes('SUPABASE_SERVICE_ROLE_KEY') &&
        !msg.includes('Server configuration error')
      ) {
        throw err;
      }
      const supabase = requireSupabase();
      const order = unwrap(
        await supabase.rpc('confirm_cod_collection', {
          p_order_id: orderId,
          p_collected_amount_minor: collectedAmountMinor,
        }),
      );
      return { reconciled: true, order };
    }
  },

  async issueOrderInvoice(orderId) {
    return fetchAdminApi('/api/admin/payments/reconcile', {
      method: 'POST',
      body: { action: 'issue_invoice', orderId },
    });
  },

  async downloadInvoicePdf(orderId, invoiceNumber) {
    const clean = String(invoiceNumber || orderId).replace(/[^A-Za-z0-9_-]/g, '-');
    return downloadAuthorizedPdf(`/api/invoices/${encodeURIComponent(orderId)}`, `${clean}.pdf`);
  },

  async saveShipment(actor, payload) {
    const supabase = requireSupabase();
    const values = {
      order_id: payload.order_id,
      courier_partner: payload.courier_partner || '',
      tracking_number: payload.tracking_number || '',
      tracking_url: payload.tracking_url || '',
      status: payload.status || 'pending',
      is_insured: Boolean(payload.is_insured),
      requires_signature: Boolean(payload.requires_signature),
      dispatched_at:
        payload.status === 'dispatched' && !payload.dispatched_at
          ? new Date().toISOString()
          : payload.dispatched_at || null,
      delivered_at:
        payload.status === 'delivered' && !payload.delivered_at
          ? new Date().toISOString()
          : payload.delivered_at || null,
      rto_reason: payload.rto_reason || '',
      notes: payload.notes || '',
      updated_by: actor.id,
    };
    const record = unwrap(
      await supabase.from('shipments').upsert(values, { onConflict: 'order_id' }).select().single(),
    );
    await logActivity(actor, {
      action: 'shipment.updated',
      entityType: 'shipment',
      entityId: record.id,
      afterSnapshot: record,
    });
    return record;
  },

  async getServerBusinessStatus() {
    return fetchAdminApi('/api/admin/business-status', { method: 'GET' });
  },

  async transitionOrderStatus(orderId, toStatus, note) {
    const supabase = requireSupabase();
    return unwrap(
      await supabase.rpc('transition_order_status', {
        p_order_id: orderId,
        p_to_status: toStatus,
        p_note: note || '',
      }),
    );
  },

  // Customers & Support Notes
  async listCustomers() {
    const supabase = requireSupabase();
    return (
      unwrap(
        await supabase
          .from('users')
          .select('*, customer_addresses(*)')
          .eq('role', 'customer')
          .order('created_at', { ascending: false }),
      ) ?? []
    );
  },

  async listSupportNotes() {
    const supabase = requireSupabase();
    return (
      unwrap(
        await supabase
          .from('customer_support_notes')
          .select('*')
          .order('created_at', { ascending: false }),
      ) ?? []
    );
  },

  async createSupportNote(actor, payload) {
    const supabase = requireSupabase();
    const record = unwrap(
      await supabase
        .from('customer_support_notes')
        .insert({
          customer_email: payload.customer_email,
          customer_id: payload.customer_id || null,
          order_id: payload.order_id || null,
          author_id: actor.id,
          note: payload.note,
          status: payload.status || 'open',
        })
        .select()
        .single(),
    );
    await logActivity(actor, {
      action: 'support_note.created',
      entityType: 'customer_support_notes',
      entityId: record.id,
    });
    return record;
  },

  // Staff Management
  async listStaff() {
    const supabase = requireSupabase();
    return (
      unwrap(
        await supabase
          .from('users')
          .select('*')
          .neq('role', 'customer')
          .order('created_at', { ascending: false }),
      ) ?? []
    );
  },

  async updateStaff(actor, targetId, patch) {
    const supabase = requireSupabase();
    const existing = unwrap(await supabase.from('users').select('*').eq('id', targetId).single());
    const nextTokenVersion =
      patch.revokeSessions || patch.role !== existing.role || patch.is_active === false
        ? existing.token_version + 1
        : existing.token_version;

    const updated = unwrap(
      await supabase
        .from('users')
        .update({
          role: patch.role ?? existing.role,
          is_active: patch.is_active ?? existing.is_active,
          full_name: patch.full_name ?? existing.full_name,
          token_version: nextTokenVersion,
        })
        .eq('id', targetId)
        .select()
        .single(),
    );

    await logActivity(actor, {
      action: 'staff.updated',
      entityType: 'user',
      entityId: targetId,
      beforeSnapshot: { role: existing.role, is_active: existing.is_active },
      afterSnapshot: {
        role: updated.role,
        is_active: updated.is_active,
        token_version: updated.token_version,
      },
    });
    return updated;
  },

  // Website Settings
  async getWebsiteSettings() {
    const supabase = requireSupabase();
    return unwrap(
      await supabase.from('website_settings').select('*').eq('id', 'default').maybeSingle(),
    );
  },

  async updateWebsiteSettings(actor, payload) {
    const supabase = requireSupabase();
    const extendedValues = {
      brand_name: payload.brand_name,
      tagline: payload.tagline || '',
      support_email: payload.support_email || '',
      support_phone: payload.support_phone || '',
      currency_code: payload.currency_code || 'INR',
      primary_logo_url: payload.primary_logo_url || '',
      announcement_text: payload.announcement_text || '',
      maintenance_mode: Boolean(payload.maintenance_mode),
      legal_name: payload.legal_name || '',
      registered_address: payload.registered_address || '',
      registered_state: payload.registered_state || '',
      gstin: String(payload.gstin || '')
        .trim()
        .toUpperCase(),
      invoice_prefix: String(payload.invoice_prefix || 'ELR')
        .trim()
        .toUpperCase(),
      invoice_generation_trigger: payload.invoice_generation_trigger || 'on_payment_capture',
      cod_enabled: Boolean(payload.cod_enabled),
      cod_max_order_minor:
        payload.cod_max_order_minor !== '' && payload.cod_max_order_minor !== null
          ? Number(payload.cod_max_order_minor)
          : null,
      razorpay_mode: payload.razorpay_mode || 'unconfigured',
      gst_configured: Boolean(payload.gst_configured),
    };

    const res = await supabase
      .from('website_settings')
      .update(extendedValues)
      .eq('id', 'default')
      .select()
      .single();

    if (res.error && res.error.code === '42703') {
      throw new Error(
        'Step 8 SQL migration (database_phase5_step8.sql) must be executed in Supabase SQL Editor before saving Legal, GST, Invoice, or COD fields.',
      );
    }
    const updated = unwrap(res);
    await logActivity(actor, {
      action: 'website_settings.updated',
      entityType: 'website_settings',
      entityId: 'default',
      afterSnapshot: updated,
    });
    return updated;
  },

  // Notifications & Activity Logs
  async listNotifications() {
    const supabase = requireSupabase();
    return (
      unwrap(
        await supabase
          .from('admin_notifications')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(50),
      ) ?? []
    );
  },

  async markNotificationRead(id) {
    const supabase = requireSupabase();
    return unwrap(
      await supabase
        .from('admin_notifications')
        .update({ is_read: true })
        .eq('id', id)
        .select()
        .single(),
    );
  },

  async listActivityLogs() {
    const supabase = requireSupabase();
    return (
      unwrap(
        await supabase
          .from('activity_logs')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(100),
      ) ?? []
    );
  },

  async listReviews() {
    const supabase = requireSupabase();
    return (
      unwrap(
        await supabase
          .from('reviews')
          .select('*, product:products(title, slug)')
          .order('created_at', { ascending: false }),
      ) ?? []
    );
  },

  async moderateReview(actor, reviewId, moderationStatus) {
    const supabase = requireSupabase();
    const updated = unwrap(
      await supabase
        .from('reviews')
        .update({ moderation_status: moderationStatus })
        .eq('id', reviewId)
        .select()
        .single(),
    );
    await logActivity(actor, {
      action: 'review.moderated',
      entityType: 'review',
      entityId: reviewId,
      afterSnapshot: { moderation_status: moderationStatus },
    });
    return updated;
  },

  async assertSessionActive(actor) {
    if (!actor) return null;
    const supabase = requireSupabase();
    const row = unwrap(
      await supabase
        .from('users')
        .select('id, is_active, token_version, role')
        .eq('id', actor.id)
        .maybeSingle(),
    );
    if (
      !row ||
      !row.is_active ||
      row.role === 'customer' ||
      row.token_version !== actor.tokenVersion
    ) {
      await supabase.auth.signOut();
      throw new Error('Your staff session has been revoked or deactivated. Please sign in again.');
    }
    return row;
  },
};
