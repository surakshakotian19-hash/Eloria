import crypto from 'node:crypto';
import { calculateOrderTotals } from '../../src/lib/gst.js';
import { applyCors, readJsonBody, sendError, sendJson } from '../_lib/http.js';
import { sendOrderConfirmationEmail } from '../_lib/email.js';
import { createRazorpayOrder, getRazorpayServerConfig } from '../_lib/razorpay.js';
import { authenticateRequest, getSupabaseAdmin } from '../_lib/supabaseAdmin.js';

function buildOrderNumber() {
  const now = new Date();
  const yy = String(now.getUTCFullYear()).slice(-2);
  const mm = String(now.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(now.getUTCDate()).padStart(2, '0');
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `ELR-${yy}${mm}${dd}-${rand}`;
}

export async function handleCreateOrder({
  adminClient,
  actorUser,
  body,
  razorpayConfig,
  fetchImpl = fetch,
}) {
  const paymentMethod = body.paymentMethod === 'cod' ? 'cod' : 'razorpay';
  const addressId = String(body.addressId || '').trim();
  const billingAddressId = String(body.billingAddressId || addressId).trim();
  const couponCode = String(body.couponCode || '').trim();
  const idempotencyKey = String(body.idempotencyKey || '').trim();
  const existingOrderId = String(body.orderId || '').trim();
  const forceNewAttempt = Boolean(body.forceNewAttempt);
  const itemsInput = Array.isArray(body.items) ? body.items : [];

  if (!idempotencyKey && !existingOrderId) {
    const err = new Error('An idempotency key or order ID is required.');
    err.statusCode = 400;
    throw err;
  }

  const { data: settings } = await adminClient
    .from('website_settings')
    .select('*')
    .eq('id', 'default')
    .maybeSingle();

  if (paymentMethod === 'cod' && !settings?.cod_enabled) {
    const err = new Error('Cash on Delivery is currently disabled by store policy.');
    err.statusCode = 400;
    throw err;
  }

  if (paymentMethod === 'razorpay' && !razorpayConfig.isCheckoutConfigured) {
    const err = new Error(
      'Razorpay payment gateway credentials are not yet configured on the server.',
    );
    err.statusCode = 503;
    throw err;
  }

  // Check if retrying or deduplicating an existing internal order owned by this customer
  let existingOrder = null;
  if (existingOrderId) {
    const { data } = await adminClient
      .from('orders')
      .select('*')
      .eq('id', existingOrderId)
      .eq('customer_id', actorUser.id)
      .maybeSingle();
    existingOrder = data;
  } else if (idempotencyKey) {
    const { data } = await adminClient
      .from('orders')
      .select('*')
      .eq('idempotency_key', idempotencyKey)
      .eq('customer_id', actorUser.id)
      .maybeSingle();
    existingOrder = data;
  }

  if (existingOrder) {
    if (
      ['paid', 'authorized', 'cod_pending', 'partially_refunded', 'refunded'].includes(
        existingOrder.payment_status,
      )
    ) {
      return {
        alreadySettled: true,
        paymentMethod: existingOrder.payment_method,
        order: existingOrder,
      };
    }

    if (paymentMethod === 'razorpay') {
      const { data: attempts } = await adminClient
        .from('payment_attempts')
        .select('*')
        .eq('order_id', existingOrder.id)
        .order('attempt_number', { ascending: false });

      const latestAttempt = attempts?.[0] ?? null;
      if (
        !forceNewAttempt &&
        latestAttempt &&
        latestAttempt.provider === 'razorpay' &&
        latestAttempt.status === 'created' &&
        latestAttempt.razorpay_order_id
      ) {
        return {
          paymentMethod: 'razorpay',
          razorpayKeyId: razorpayConfig.keyId,
          razorpayOrderId: latestAttempt.razorpay_order_id,
          amountMinor: latestAttempt.amount_minor,
          currency: latestAttempt.currency_code,
          orderId: existingOrder.id,
          orderNumber: existingOrder.order_number,
          paymentAttemptId: latestAttempt.id,
          prefill: {
            name: actorUser.full_name,
            email: actorUser.email,
            contact: actorUser.phone || existingOrder.shipping_address_snapshot?.phone || '',
          },
          order: existingOrder,
        };
      }

      const nextAttemptNumber = (latestAttempt?.attempt_number ?? 0) + 1;
      const rzpOrder = await createRazorpayOrder(
        {
          amount: existingOrder.total_minor,
          currency: existingOrder.currency_code || 'INR',
          receipt: `${existingOrder.order_number}-A${nextAttemptNumber}`.slice(0, 40),
          notes: {
            internal_order_id: existingOrder.id,
            order_number: existingOrder.order_number,
            customer_id: actorUser.id,
            attempt_number: String(nextAttemptNumber),
          },
        },
        { ...razorpayConfig, fetchImpl },
      );

      const { data: newAttempt, error: attErr } = await adminClient
        .from('payment_attempts')
        .insert({
          order_id: existingOrder.id,
          customer_id: actorUser.id,
          attempt_number: nextAttemptNumber,
          provider: 'razorpay',
          idempotency_key: `${existingOrder.id}:attempt:${nextAttemptNumber}`,
          razorpay_order_id: rzpOrder.id,
          amount_minor: existingOrder.total_minor,
          currency_code: existingOrder.currency_code || 'INR',
          status: 'created',
        })
        .select()
        .single();

      if (attErr) throw new Error(attErr.message);

      await adminClient
        .from('orders')
        .update({ razorpay_order_id: rzpOrder.id, payment_status: 'created' })
        .eq('id', existingOrder.id);

      return {
        paymentMethod: 'razorpay',
        razorpayKeyId: razorpayConfig.keyId,
        razorpayOrderId: rzpOrder.id,
        amountMinor: existingOrder.total_minor,
        currency: existingOrder.currency_code || 'INR',
        orderId: existingOrder.id,
        orderNumber: existingOrder.order_number,
        paymentAttemptId: newAttempt.id,
        prefill: {
          name: actorUser.full_name,
          email: actorUser.email,
          contact: actorUser.phone || existingOrder.shipping_address_snapshot?.phone || '',
        },
        order: existingOrder,
      };
    }
  }

  // Fresh order creation: validate delivery address & items from DB (never trust client amounts)
  if (!addressId || itemsInput.length === 0) {
    const err = new Error('Delivery address and at least one bag item are required.');
    err.statusCode = 400;
    throw err;
  }

  const [{ data: shipAddr }, { data: billAddr }] = await Promise.all([
    adminClient
      .from('customer_addresses')
      .select('*')
      .eq('id', addressId)
      .eq('user_id', actorUser.id)
      .maybeSingle(),
    adminClient
      .from('customer_addresses')
      .select('*')
      .eq('id', billingAddressId)
      .eq('user_id', actorUser.id)
      .maybeSingle(),
  ]);

  if (!shipAddr) {
    const err = new Error('Selected delivery address was not found.');
    err.statusCode = 404;
    throw err;
  }

  const variantIds = itemsInput.map((i) => i.variantId || i.variant_id).filter(Boolean);
  const { data: dbVariants, error: varErr } = await adminClient
    .from('product_variants')
    .select(
      '*, inventory_items(*), product:products(*, supplier:suppliers(name), tax_config:tax_configs(*))',
    )
    .in('id', variantIds);

  if (varErr) throw new Error(varErr.message);

  const variantMap = new Map((dbVariants ?? []).map((v) => [v.id, v]));
  const normalizedItems = [];

  for (const inputItem of itemsInput) {
    const vid = inputItem.variantId || inputItem.variant_id;
    const qty = Number(inputItem.quantity || 0);
    if (!Number.isInteger(qty) || qty < 1 || qty > 20) {
      const err = new Error(`Invalid item quantity (${qty}). Allowed range is 1 to 20.`);
      err.statusCode = 400;
      throw err;
    }

    const v = variantMap.get(vid);
    if (!v || !v.is_active || !v.product || v.product.status !== 'active') {
      const err = new Error('One or more selected jewellery pieces are no longer available.');
      err.statusCode = 409;
      throw err;
    }

    if (v.product.fulfilment_type === 'ready_stock') {
      const inv = Array.isArray(v.inventory_items) ? v.inventory_items[0] : v.inventory_items;
      const available = Number(inv?.quantity_on_hand || 0) - Number(inv?.quantity_reserved || 0);
      if (available < qty) {
        const err = new Error(`Insufficient ready stock for SKU ${v.sku}.`);
        err.statusCode = 409;
        throw err;
      }
    }

    const productTaxConfig = v.product.tax_config?.is_active ? v.product.tax_config : null;
    normalizedItems.push({
      variant: v,
      product: v.product,
      variantId: v.id,
      productId: v.product.id,
      sku: v.sku,
      quantity: qty,
      unitPriceMinor: v.selling_price_minor,
      hsnCode: v.product.hsn_code || productTaxConfig?.hsn_sac_code || '',
      taxConfig: productTaxConfig,
    });
  }

  const [{ data: defaultTax }, { data: shippingMethod }] = await Promise.all([
    adminClient
      .from('tax_configs')
      .select('*')
      .eq('is_active', true)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
    adminClient
      .from('shipping_settings')
      .select('*')
      .eq('is_active', true)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  const rawSubtotalMinor = normalizedItems.reduce(
    (sum, i) => sum + i.unitPriceMinor * i.quantity,
    0,
  );

  let appliedDiscountMinor = 0;
  let appliedCouponCode = null;
  if (couponCode) {
    const { data: couponRes, error: cErr } = await adminClient.rpc('validate_coupon_code', {
      p_code: couponCode,
      p_subtotal_minor: rawSubtotalMinor,
    });
    if (cErr) throw new Error(cErr.message);
    if (!couponRes?.valid) {
      const err = new Error(couponRes?.reason || 'Invalid coupon code.');
      err.statusCode = 400;
      throw err;
    }
    appliedDiscountMinor = Number(couponRes.discount_minor || 0);
    appliedCouponCode = couponRes.code;
  }

  const totals = calculateOrderTotals({
    items: normalizedItems,
    defaultTaxConfig: defaultTax ?? null,
    shippingMethod: shippingMethod ?? null,
    orderDiscountMinor: appliedDiscountMinor,
    sellerState: settings?.registered_state || '',
    customerState: shipAddr.state || '',
    postalCode: shipAddr.postal_code || '',
    paymentMethod,
  });

  if (!totals.pincodeServiceable) {
    const err = new Error(
      `Delivery to pincode ${shipAddr.postal_code} is currently unavailable under active shipping rules.`,
    );
    err.statusCode = 400;
    throw err;
  }

  if (
    paymentMethod === 'cod' &&
    settings?.cod_max_order_minor !== null &&
    settings?.cod_max_order_minor !== undefined &&
    totals.totalMinor > Number(settings.cod_max_order_minor)
  ) {
    const err = new Error('Order total exceeds the maximum permitted Cash on Delivery limit.');
    err.statusCode = 400;
    throw err;
  }

  if (paymentMethod === 'razorpay' && totals.totalMinor < 100) {
    const err = new Error('Online Razorpay payment requires a minimum order total of INR 1.00.');
    err.statusCode = 400;
    throw err;
  }

  const orderNumber = buildOrderNumber();
  const taxSnapshot = {
    status: defaultTax ? 'configured' : 'unconfigured',
    rule_name: defaultTax?.name || '',
    hsn_sac_code: defaultTax?.hsn_sac_code || '',
    pricing_mode: defaultTax?.pricing_mode || 'exclusive',
    gst_rate_bps: defaultTax?.gst_rate_bps || 0,
    gstin: settings?.gstin || defaultTax?.gstin || '',
    seller_state: settings?.registered_state || '',
    place_of_supply_state: shipAddr.state || '',
    gst_supply_type: totals.supplyType,
    taxable_products_minor: totals.taxableProductsMinor,
    cgst_total_minor: totals.cgstTotalMinor,
    sgst_total_minor: totals.sgstTotalMinor,
    igst_total_minor: totals.igstTotalMinor,
    shipping_tax_minor: totals.shippingTaxMinor,
    tax_total_minor: totals.taxTotalMinor,
  };

  const shipSnapshot = shippingMethod
    ? {
        id: shippingMethod.id,
        method_name: shippingMethod.method_name,
        courier_partner: shippingMethod.courier_partner,
        is_insured: shippingMethod.is_insured,
        requires_signature: shippingMethod.requires_signature,
        shipping_base_minor: totals.shippingBaseMinor,
        shipping_tax_minor: totals.shippingTaxMinor,
        shipping_minor: totals.shippingMinor,
        cod_fee_minor: totals.codFeeMinor,
        eta_label: totals.shippingEtaLabel,
      }
    : { status: 'unconfigured', shipping_minor: 0 };

  const addressSnapshot = {
    recipient_name: shipAddr.recipient_name,
    phone: shipAddr.phone,
    line1: shipAddr.line1,
    line2: shipAddr.line2,
    city: shipAddr.city,
    state: shipAddr.state,
    postal_code: shipAddr.postal_code,
    country_code: shipAddr.country_code,
  };

  const billingSnapshot = billAddr
    ? {
        recipient_name: billAddr.recipient_name,
        phone: billAddr.phone,
        line1: billAddr.line1,
        line2: billAddr.line2,
        city: billAddr.city,
        state: billAddr.state,
        postal_code: billAddr.postal_code,
        country_code: billAddr.country_code,
      }
    : addressSnapshot;

  const { data: orderRow, error: orderErr } = await adminClient
    .from('orders')
    .insert({
      order_number: orderNumber,
      customer_id: actorUser.id,
      customer_email: actorUser.email,
      customer_name: actorUser.full_name,
      status: 'pending',
      payment_status: paymentMethod === 'cod' ? 'cod_pending' : 'created',
      payment_method: paymentMethod,
      currency_code: 'INR',
      subtotal_minor: totals.subtotalMinor,
      discount_minor: totals.discountMinor,
      tax_total_minor: totals.taxTotalMinor,
      shipping_minor: totals.shippingMinor + totals.codFeeMinor,
      total_minor: totals.totalMinor,
      gst_supply_type: totals.supplyType,
      place_of_supply_state: shipAddr.state || '',
      coupon_code_snapshot: appliedCouponCode,
      shipping_address_snapshot: addressSnapshot,
      billing_address_snapshot: billingSnapshot,
      tax_config_snapshot: taxSnapshot,
      shipping_method_snapshot: shipSnapshot,
      idempotency_key: idempotencyKey || null,
      is_demo_seed: false,
    })
    .select()
    .single();

  if (orderErr) throw new Error(orderErr.message);

  // Insert immutable order item snapshots
  const orderItemsPayload = normalizedItems.map((item, idx) => {
    const bd = totals.itemBreakdowns[idx];
    return {
      order_id: orderRow.id,
      product_id: item.product.id,
      variant_id: item.variant.id,
      sku_snapshot: item.variant.sku,
      product_title_snapshot: item.product.title,
      variant_summary_snapshot: `${item.variant.metal_color} ${item.variant.metal_type} (${item.variant.metal_purity})${
        item.variant.ring_size ? ` · Size ${item.variant.ring_size}` : ''
      }`,
      supplier_name_snapshot: item.product.supplier?.name || '',
      mrp_minor_snapshot: item.variant.mrp_minor,
      unit_price_minor: item.variant.selling_price_minor,
      quantity: item.quantity,
      hsn_code_snapshot: bd.hsnCode,
      discount_minor_snapshot: bd.lineDiscountMinor,
      taxable_value_minor: bd.taxableValueMinor,
      cgst_minor: bd.cgstMinor,
      sgst_minor: bd.sgstMinor,
      igst_minor: bd.igstMinor,
      tax_breakdown_snapshot: {
        hsn_code: bd.hsnCode,
        gst_rate_bps: bd.gstRateBps,
        pricing_mode: bd.pricingMode,
        cgst_minor: bd.cgstMinor,
        sgst_minor: bd.sgstMinor,
        igst_minor: bd.igstMinor,
        taxable_value_minor: bd.taxableValueMinor,
      },
      line_total_minor: bd.linePayableMinor,
    };
  });

  const { error: oiErr } = await adminClient.from('order_items').insert(orderItemsPayload);
  if (oiErr) throw new Error(oiErr.message);

  if (paymentMethod === 'cod') {
    // Reserve ready_stock, consume coupon, clear cart, keep payment_status = 'cod_pending'
    for (const item of normalizedItems) {
      if (item.product.fulfilment_type === 'ready_stock') {
        const inv = Array.isArray(item.variant.inventory_items)
          ? item.variant.inventory_items[0]
          : item.variant.inventory_items;
        await adminClient
          .from('inventory_items')
          .update({ quantity_reserved: Number(inv?.quantity_reserved || 0) + item.quantity })
          .eq('variant_id', item.variant.id);
        await adminClient.from('inventory_movements').insert({
          variant_id: item.variant.id,
          movement_type: 'reservation',
          delta: -item.quantity,
          reason: `COD order reservation ${orderNumber}`,
          actor_id: actorUser.id,
        });
      }
    }

    if (appliedCouponCode) {
      const { data: couponRow } = await adminClient
        .from('coupons')
        .select('used_count')
        .eq('code', appliedCouponCode)
        .single();
      if (couponRow) {
        await adminClient
          .from('coupons')
          .update({ used_count: Number(couponRow.used_count || 0) + 1 })
          .eq('code', appliedCouponCode);
      }
    }

    const { data: cartRow } = await adminClient
      .from('carts')
      .select('id')
      .eq('user_id', actorUser.id)
      .maybeSingle();
    if (cartRow) {
      await adminClient.from('cart_items').delete().eq('cart_id', cartRow.id);
    }

    const { data: codAttempt } = await adminClient
      .from('payment_attempts')
      .insert({
        order_id: orderRow.id,
        customer_id: actorUser.id,
        attempt_number: 1,
        provider: 'cod',
        idempotency_key: `${orderRow.id}:cod:1`,
        amount_minor: totals.totalMinor,
        currency_code: 'INR',
        status: 'cod_pending',
      })
      .select()
      .single();

    const { data: confirmedCodOrder } = await adminClient
      .from('orders')
      .update({
        status: 'confirmed',
        payment_status: 'cod_pending',
        inventory_reserved: true,
        cart_cleared: true,
        coupon_consumed: Boolean(appliedCouponCode),
      })
      .eq('id', orderRow.id)
      .select()
      .single();

    await adminClient.from('order_status_history').insert({
      order_id: orderRow.id,
      from_status: 'pending',
      to_status: 'confirmed',
      note: 'COD order placed (payment due on delivery).',
      actor_id: actorUser.id,
    });

    await sendOrderConfirmationEmail(confirmedCodOrder || orderRow).catch(() => undefined);

    return {
      paymentMethod: 'cod',
      orderId: orderRow.id,
      orderNumber,
      paymentAttemptId: codAttempt?.id || null,
      amountMinor: totals.totalMinor,
      currency: 'INR',
      order: confirmedCodOrder || orderRow,
      breakdown: totals,
    };
  }

  // Create Razorpay Order via Orders API
  const rzpOrder = await createRazorpayOrder(
    {
      amount: totals.totalMinor,
      currency: 'INR',
      receipt: orderNumber,
      notes: {
        internal_order_id: orderRow.id,
        order_number: orderNumber,
        customer_id: actorUser.id,
      },
    },
    { ...razorpayConfig, fetchImpl },
  );

  const { data: attempt, error: attErr } = await adminClient
    .from('payment_attempts')
    .insert({
      order_id: orderRow.id,
      customer_id: actorUser.id,
      attempt_number: 1,
      provider: 'razorpay',
      idempotency_key: `${orderRow.id}:attempt:1`,
      razorpay_order_id: rzpOrder.id,
      amount_minor: totals.totalMinor,
      currency_code: 'INR',
      status: 'created',
    })
    .select()
    .single();

  if (attErr) throw new Error(attErr.message);

  await adminClient.from('orders').update({ razorpay_order_id: rzpOrder.id }).eq('id', orderRow.id);

  await adminClient.from('order_status_history').insert({
    order_id: orderRow.id,
    from_status: null,
    to_status: 'pending',
    note: `Order created; Razorpay checkout initialized (${rzpOrder.id}).`,
    actor_id: actorUser.id,
  });

  return {
    paymentMethod: 'razorpay',
    razorpayKeyId: razorpayConfig.keyId,
    razorpayOrderId: rzpOrder.id,
    amountMinor: totals.totalMinor,
    currency: 'INR',
    orderId: orderRow.id,
    orderNumber,
    paymentAttemptId: attempt.id,
    prefill: {
      name: actorUser.full_name,
      email: actorUser.email,
      contact: actorUser.phone || shipAddr.phone || '',
    },
    order: { ...orderRow, razorpay_order_id: rzpOrder.id },
    breakdown: totals,
  };
}

export default async function handler(req, res) {
  if (applyCors(req, res)) return;
  if (req.method !== 'POST') {
    return sendError(res, 405, 'Method not allowed');
  }

  try {
    const adminClient = getSupabaseAdmin();
    const actor = await authenticateRequest(req, adminClient);
    const body = await readJsonBody(req);
    const razorpayConfig = getRazorpayServerConfig();

    const result = await handleCreateOrder({
      adminClient,
      actorUser: actor.user,
      body,
      razorpayConfig,
    });
    return sendJson(res, 200, result);
  } catch (err) {
    const status = err.statusCode || 500;
    return sendError(res, status, err instanceof Error ? err.message : 'Unable to create order.');
  }
}
