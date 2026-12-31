import crypto from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { verifyCheckoutSignature, verifyWebhookSignature } from './_lib/razorpay.js';
import { generateInvoicePdfBytes } from './_lib/invoicePdf.js';
import { handleCreateOrder } from './payments/create-order.js';
import { handleVerifyPayment } from './payments/verify.js';
import { handlePaymentFailure } from './payments/failure.js';
import { POST as razorpayWebhookPost, processRazorpayWebhook } from './webhooks/razorpay.js';
import { handleAdminPaymentAction } from './admin/payments/reconcile.js';
import { handleCreateRefund } from './admin/refunds.js';
import { handleGetInvoicePdf } from './invoices/[orderId].js';

function createMockSupabase(initialState = {}) {
  const state = {
    website_settings: initialState.website_settings ?? [
      {
        id: 'default',
        brand_name: 'ELORIA',
        legal_name: 'ELORIA Diamonds Pvt Ltd',
        registered_address: 'Mumbai',
        registered_state: 'Maharashtra',
        gstin: '27AAPFU0939F1ZV',
        invoice_prefix: 'ELR',
        invoice_generation_trigger: 'on_payment_capture',
        cod_enabled: false,
        cod_max_order_minor: null,
      },
    ],
    customer_addresses: initialState.customer_addresses ?? [
      {
        id: 'addr-1',
        user_id: 'cust-1',
        recipient_name: 'Ananya Rao',
        phone: '9876543210',
        line1: '12 Marine Drive',
        city: 'Mumbai',
        state: 'Maharashtra',
        postal_code: '400001',
        country_code: 'IN',
      },
    ],
    product_variants: initialState.product_variants ?? [
      {
        id: 'var-1',
        sku: 'ELR-001',
        metal_type: '18K Gold',
        metal_purity: '750',
        metal_color: 'Yellow Gold',
        ring_size: '12',
        selling_price_minor: 5000000,
        mrp_minor: 5500000,
        is_active: true,
        inventory_items: [{ quantity_on_hand: 3, quantity_reserved: 0 }],
        product: {
          id: 'prod-1',
          title: 'Solitaire Ring',
          status: 'active',
          fulfilment_type: 'ready_stock',
          hsn_code: '7113',
          supplier: { name: 'Atelier Mumbai' },
          tax_config: null,
        },
      },
    ],
    tax_configs: initialState.tax_configs ?? [
      {
        id: 'tax-1',
        name: 'Verified 3% Jewellery GST',
        hsn_sac_code: '7113',
        gst_rate_bps: 300,
        cgst_rate_bps: 150,
        sgst_rate_bps: 150,
        igst_rate_bps: 300,
        pricing_mode: 'exclusive',
        tax_rounding_mode: 'half_up',
        applies_to_shipping: false,
        is_active: true,
      },
    ],
    shipping_settings: initialState.shipping_settings ?? [],
    orders: initialState.orders ?? [],
    order_items: initialState.order_items ?? [],
    order_status_history: initialState.order_status_history ?? [],
    payment_attempts: initialState.payment_attempts ?? [],
    payment_refunds: initialState.payment_refunds ?? [],
    payment_webhook_events: initialState.payment_webhook_events ?? [],
    invoices: initialState.invoices ?? [],
    activity_logs: initialState.activity_logs ?? [],
    inventory_items: initialState.inventory_items ?? [],
    inventory_movements: initialState.inventory_movements ?? [],
    carts: initialState.carts ?? [],
    cart_items: initialState.cart_items ?? [],
    coupons: initialState.coupons ?? [],
  };

  let idCounter = 1;
  const nextId = (prefix) => `${prefix}-${idCounter++}`;

  const client = {
    _state: state,
    failWebhookInsert: Boolean(initialState.failWebhookInsert),
    from(table) {
      let filters = [];
      let inFilters = [];
      let orderCol = null;
      let orderAsc = true;
      let limitVal = null;
      let mode = 'select';
      let payload = null;

      const execute = () => {
        if (!state[table]) state[table] = [];
        let rows = state[table].filter((r) => {
          for (const [col, val] of filters) {
            if (r[col] !== val) return false;
          }
          for (const [col, arr] of inFilters) {
            if (!arr.includes(r[col])) return false;
          }
          return true;
        });

        if (mode === 'insert') {
          if (table === 'payment_webhook_events') {
            if (client.failWebhookInsert) {
              return {
                data: null,
                error: { code: 'XX000', message: 'Simulated DB write failure' },
              };
            }
            const dup = state[table].find((r) => r.provider_event_id === payload.provider_event_id);
            if (dup) {
              return { data: null, error: { code: '23505', message: 'duplicate key value' } };
            }
          }
          const toInsert = Array.isArray(payload) ? payload : [payload];
          const inserted = toInsert.map((item) => ({
            id: item.id || nextId(table.slice(0, 3)),
            created_at: item.created_at || new Date().toISOString(),
            ...item,
          }));
          state[table].push(...inserted);
          return { data: Array.isArray(payload) ? inserted : inserted[0], error: null };
        }

        if (mode === 'update') {
          const updated = [];
          for (const row of state[table]) {
            const match =
              filters.every(([col, val]) => row[col] === val) &&
              inFilters.every(([col, arr]) => arr.includes(row[col]));
            if (match) {
              Object.assign(row, payload);
              updated.push(row);
            }
          }
          return { data: updated, error: null };
        }

        if (mode === 'delete') {
          state[table] = state[table].filter((r) => !filters.every(([col, val]) => r[col] === val));
          return { data: null, error: null };
        }

        if (orderCol) {
          rows = [...rows].sort((a, b) =>
            orderAsc
              ? String(a[orderCol]).localeCompare(String(b[orderCol]))
              : String(b[orderCol]).localeCompare(String(a[orderCol])),
          );
        }
        if (limitVal !== null) rows = rows.slice(0, limitVal);
        return { data: rows, error: null };
      };

      const builder = {
        select() {
          return builder;
        },
        insert(data) {
          mode = 'insert';
          payload = data;
          return builder;
        },
        update(data) {
          mode = 'update';
          payload = data;
          return builder;
        },
        delete() {
          mode = 'delete';
          return builder;
        },
        eq(col, val) {
          filters.push([col, val]);
          return builder;
        },
        in(col, arr) {
          inFilters.push([col, arr]);
          return builder;
        },
        order(col, opts = {}) {
          orderCol = col;
          orderAsc = opts.ascending !== false;
          return builder;
        },
        limit(n) {
          limitVal = n;
          return builder;
        },
        maybeSingle() {
          const res = execute();
          if (res.error) return Promise.resolve({ data: null, error: res.error });
          return Promise.resolve({
            data: Array.isArray(res.data) ? (res.data[0] ?? null) : res.data,
            error: null,
          });
        },
        single() {
          const res = execute();
          if (res.error) return Promise.resolve({ data: null, error: res.error });
          const row = Array.isArray(res.data) ? res.data[0] : res.data;
          return Promise.resolve({
            data: row ?? null,
            error: row ? null : { message: 'Not found' },
          });
        },
        then(resolve) {
          return Promise.resolve(execute()).then(resolve);
        },
      };
      return builder;
    },
    async rpc(fnName, params) {
      if (fnName === 'confirm_order_payment') {
        const order = state.orders.find((o) => o.id === params.p_order_id);
        const attempt = state.payment_attempts.find((a) => a.id === params.p_payment_attempt_id);
        if (!order || !attempt) return { data: null, error: { message: 'Not found' } };
        if (!['paid', 'partially_refunded', 'refunded'].includes(order.payment_status)) {
          attempt.status = 'paid';
          attempt.razorpay_payment_id = params.p_razorpay_payment_id || attempt.razorpay_payment_id;
          attempt.payment_method_detail = params.p_payment_method_detail || '';
          order.payment_status = 'paid';
          order.status = order.status === 'pending' ? 'confirmed' : order.status;
          order.amount_paid_minor = attempt.amount_minor;
          order.inventory_reserved = true;
          order.cart_cleared = true;
          state.invoices.push({
            id: nextId('inv'),
            order_id: order.id,
            invoice_number: `ELR/26-27/0000${state.invoices.length + 1}`,
            status: 'issued',
            invoice_date: new Date().toISOString(),
            seller_legal_snapshot: state.website_settings[0],
            buyer_snapshot: {
              customer_name: order.customer_name,
              shipping_address: order.shipping_address_snapshot,
            },
            line_items_snapshot: [],
            tax_summary_snapshot: order.tax_config_snapshot,
            shipping_minor: order.shipping_minor,
            total_minor: order.total_minor,
            payment_method: order.payment_method,
            payment_reference: params.p_razorpay_payment_id || '',
          });
        }
        return { data: order, error: null };
      }
      if (fnName === 'release_unpaid_order_inventory') {
        const order = state.orders.find((o) => o.id === params.p_order_id);
        if (order) order.inventory_reserved = false;
        return { data: null, error: null };
      }
      return { data: null, error: null };
    },
  };

  return client;
}

describe('ELORIA Step 8 Razorpay, Webhooks, Refunds, Invoices & Security', () => {
  const keySecret = 'test_secret_123456';
  const webhookSecret = 'whsec_test_987654';
  const rzpConfig = {
    keyId: 'rzp_test_abcdef',
    keySecret,
    webhookSecret,
    isCheckoutConfigured: true,
    isWebhookConfigured: true,
  };

  it('verifies Razorpay Checkout & Webhook HMAC signatures strictly using raw body', () => {
    const validCheckoutSig = crypto
      .createHmac('sha256', keySecret)
      .update('order_123|pay_456')
      .digest('hex');
    expect(
      verifyCheckoutSignature({
        razorpayOrderId: 'order_123',
        razorpayPaymentId: 'pay_456',
        razorpaySignature: validCheckoutSig,
        keySecret,
      }),
    ).toBe(true);
    expect(
      verifyCheckoutSignature({
        razorpayOrderId: 'order_123',
        razorpayPaymentId: 'pay_456',
        razorpaySignature: 'tampered_sig',
        keySecret,
      }),
    ).toBe(false);

    const rawBody = Buffer.from('{"event":"payment.captured"}', 'utf8');
    const validWhSig = crypto.createHmac('sha256', webhookSecret).update(rawBody).digest('hex');
    expect(verifyWebhookSignature({ rawBody, signature: validWhSig, webhookSecret })).toBe(true);
    expect(
      verifyWebhookSignature({
        rawBody: Buffer.from('{"event": "payment.captured"}', 'utf8'),
        signature: validWhSig,
        webhookSecret,
      }),
    ).toBe(false);
  });

  it('creates Razorpay order from DB prices only (ignoring browser totals) and enforces COD disablement', async () => {
    const db = createMockSupabase();
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ id: 'order_rzp_001', amount: 5150000, currency: 'INR' }),
    });

    await expect(
      handleCreateOrder({
        adminClient: db,
        actorUser: { id: 'cust-1', full_name: 'Ananya', email: 'a@example.com' },
        body: {
          addressId: 'addr-1',
          paymentMethod: 'cod',
          idempotencyKey: 'k1',
          items: [{ variantId: 'var-1', quantity: 1 }],
        },
        razorpayConfig: rzpConfig,
        fetchImpl: fetchMock,
      }),
    ).rejects.toThrow(/Cash on Delivery is currently disabled/);

    const created = await handleCreateOrder({
      adminClient: db,
      actorUser: { id: 'cust-1', full_name: 'Ananya', email: 'a@example.com' },
      body: {
        addressId: 'addr-1',
        paymentMethod: 'razorpay',
        idempotencyKey: 'idem-1',
        items: [{ variantId: 'var-1', quantity: 1, unitPriceMinor: 1 }], // attempted browser tamper!
      },
      razorpayConfig: rzpConfig,
      fetchImpl: fetchMock,
    });

    // 50,000 INR + 3% GST = 51,500 INR (5150000 paise)
    expect(created.amountMinor).toBe(5150000);
    expect(created.razorpayOrderId).toBe('order_rzp_001');
    expect(db._state.orders).toHaveLength(1);
    expect(db._state.orders[0].payment_status).toBe('created');

    // Duplicate submission with same idempotencyKey reuses exact order and avoids duplicate Razorpay call
    const dup = await handleCreateOrder({
      adminClient: db,
      actorUser: { id: 'cust-1', full_name: 'Ananya', email: 'a@example.com' },
      body: {
        addressId: 'addr-1',
        paymentMethod: 'razorpay',
        idempotencyKey: 'idem-1',
        items: [{ variantId: 'var-1', quantity: 1 }],
      },
      razorpayConfig: rzpConfig,
      fetchImpl: fetchMock,
    });
    expect(dup.orderId).toBe(created.orderId);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('rejects wrong owner, mismatched amount, or wrong signature on verification, then confirms captured payment', async () => {
    const db = createMockSupabase({
      orders: [
        {
          id: 'ord-1',
          order_number: 'ELR-1',
          customer_id: 'cust-1',
          customer_email: 'a@example.com',
          customer_name: 'Ananya',
          status: 'pending',
          payment_status: 'created',
          total_minor: 5150000,
          razorpay_order_id: 'order_rzp_1',
          tax_config_snapshot: {},
          shipping_address_snapshot: {},
        },
      ],
      payment_attempts: [
        {
          id: 'att-1',
          order_id: 'ord-1',
          customer_id: 'cust-1',
          attempt_number: 1,
          provider: 'razorpay',
          razorpay_order_id: 'order_rzp_1',
          amount_minor: 5150000,
          currency_code: 'INR',
          status: 'created',
        },
      ],
    });

    const sig = crypto
      .createHmac('sha256', keySecret)
      .update('order_rzp_1|pay_rzp_1')
      .digest('hex');

    // Another customer tries to verify this order -> blocked (403)
    await expect(
      handleVerifyPayment({
        adminClient: db,
        actorUser: { id: 'cust-2' },
        body: {
          orderId: 'ord-1',
          razorpay_order_id: 'order_rzp_1',
          razorpay_payment_id: 'pay_rzp_1',
          razorpay_signature: sig,
        },
        razorpayConfig: rzpConfig,
        fetchImpl: vi.fn(),
      }),
    ).rejects.toThrow(/not authorized/i);

    // Mismatched payment amount from Razorpay -> rejected
    await expect(
      handleVerifyPayment({
        adminClient: db,
        actorUser: { id: 'cust-1' },
        body: {
          orderId: 'ord-1',
          razorpay_order_id: 'order_rzp_1',
          razorpay_payment_id: 'pay_rzp_1',
          razorpay_signature: sig,
        },
        razorpayConfig: rzpConfig,
        fetchImpl: vi.fn().mockResolvedValue({
          ok: true,
          json: async () => ({
            id: 'pay_rzp_1',
            order_id: 'order_rzp_1',
            amount: 100,
            currency: 'INR',
            status: 'captured',
          }),
        }),
      }),
    ).rejects.toThrow(/amount mismatch/i);

    // Valid captured payment -> verified, order confirmed, invoice issued
    const okRes = await handleVerifyPayment({
      adminClient: db,
      actorUser: { id: 'cust-1' },
      body: {
        orderId: 'ord-1',
        razorpay_order_id: 'order_rzp_1',
        razorpay_payment_id: 'pay_rzp_1',
        razorpay_signature: sig,
      },
      razorpayConfig: rzpConfig,
      fetchImpl: vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          id: 'pay_rzp_1',
          order_id: 'order_rzp_1',
          amount: 5150000,
          currency: 'INR',
          status: 'captured',
          captured: true,
          method: 'upi',
        }),
      }),
    });

    expect(okRes.verified).toBe(true);
    expect(okRes.order.payment_status).toBe('paid');
    expect(okRes.invoice?.status).toBe('issued');
  });

  it('preserves failed orders for retry, blocks invalid webhooks, deduplicates duplicates, and resists out-of-order downgrade', async () => {
    const db = createMockSupabase({
      orders: [
        {
          id: 'ord-2',
          order_number: 'ELR-2',
          customer_id: 'cust-1',
          customer_email: 'a@example.com',
          customer_name: 'Ananya',
          status: 'pending',
          payment_status: 'created',
          total_minor: 5150000,
          tax_config_snapshot: {},
          shipping_address_snapshot: {},
        },
      ],
      payment_attempts: [
        {
          id: 'att-2',
          order_id: 'ord-2',
          customer_id: 'cust-1',
          attempt_number: 1,
          provider: 'razorpay',
          razorpay_order_id: 'order_rzp_2',
          amount_minor: 5150000,
          currency_code: 'INR',
          status: 'created',
        },
      ],
    });

    // Payment failure preserves order & allows retry
    const failed = await handlePaymentFailure({
      adminClient: db,
      actorUser: { id: 'cust-1' },
      body: {
        orderId: 'ord-2',
        paymentAttemptId: 'att-2',
        code: 'BAD_REQUEST',
        reason: 'Bank declined',
      },
    });
    expect(failed.status).toBe('failed');
    expect(db._state.orders[0].payment_status).toBe('failed');

    // Webhook invalid signature -> 401 before parsing
    await expect(
      processRazorpayWebhook({
        adminClient: db,
        rawBody: Buffer.from('{bad'),
        signature: 'wrong',
        eventIdHeader: 'evt_bad',
        razorpayConfig: rzpConfig,
      }),
    ).rejects.toThrow(/Invalid Razorpay webhook signature/);

    // Webhook storage failure -> throws (never returns false 200)
    db.failWebhookInsert = true;
    const capPayload = Buffer.from(
      JSON.stringify({
        event: 'payment.captured',
        payload: {
          payment: {
            entity: {
              id: 'pay_wh_2',
              order_id: 'order_rzp_2',
              amount: 5150000,
              currency: 'INR',
              status: 'captured',
              captured: true,
              method: 'card',
            },
          },
        },
      }),
    );
    const capSig = crypto.createHmac('sha256', webhookSecret).update(capPayload).digest('hex');

    await expect(
      processRazorpayWebhook({
        adminClient: db,
        rawBody: capPayload,
        signature: capSig,
        eventIdHeader: 'evt_cap_1',
        razorpayConfig: rzpConfig,
      }),
    ).rejects.toThrow(/Webhook storage failed/);

    // Now DB works: process capture webhook, then send duplicate -> ignored safely
    db.failWebhookInsert = false;
    const first = await processRazorpayWebhook({
      adminClient: db,
      rawBody: capPayload,
      signature: capSig,
      eventIdHeader: 'evt_cap_1',
      razorpayConfig: rzpConfig,
    });
    expect(first.ok).toBe(true);
    expect(db._state.orders[0].payment_status).toBe('paid');

    const dup = await processRazorpayWebhook({
      adminClient: db,
      rawBody: capPayload,
      signature: capSig,
      eventIdHeader: 'evt_cap_1',
      razorpayConfig: rzpConfig,
    });
    expect(dup.duplicate).toBe(true);

    // Out-of-order delayed payment.failed arrives AFTER payment.captured -> must NOT downgrade paid order!
    const lateFailPayload = Buffer.from(
      JSON.stringify({
        event: 'payment.failed',
        payload: {
          payment: {
            entity: {
              id: 'pay_wh_late',
              order_id: 'order_rzp_2',
              error_description: 'Delayed failure',
            },
          },
        },
      }),
    );
    const lateFailSig = crypto
      .createHmac('sha256', webhookSecret)
      .update(lateFailPayload)
      .digest('hex');
    await processRazorpayWebhook({
      adminClient: db,
      rawBody: lateFailPayload,
      signature: lateFailSig,
      eventIdHeader: 'evt_fail_late',
      razorpayConfig: rzpConfig,
    });
    expect(db._state.orders[0].payment_status).toBe('paid');
  });

  it('enforces refund cap, idempotency, and secure customer/staff PDF invoice generation', async () => {
    const db = createMockSupabase({
      orders: [
        {
          id: 'ord-3',
          order_number: 'ELR-3',
          customer_id: 'cust-1',
          customer_email: 'a@example.com',
          customer_name: 'Ananya',
          status: 'confirmed',
          payment_status: 'paid',
          payment_method: 'razorpay',
          amount_paid_minor: 5150000,
          amount_refunded_minor: 0,
          total_minor: 5150000,
          tax_total_minor: 150000,
          shipping_minor: 0,
          tax_config_snapshot: { cgst_total_minor: 75000, sgst_total_minor: 75000 },
          shipping_address_snapshot: {
            recipient_name: 'Ananya',
            line1: '12 Marine Drive',
            city: 'Mumbai',
            state: 'Maharashtra',
            postal_code: '400001',
          },
        },
      ],
      payment_attempts: [
        {
          id: 'att-3',
          order_id: 'ord-3',
          customer_id: 'cust-1',
          provider: 'razorpay',
          razorpay_payment_id: 'pay_rzp_3',
          amount_minor: 5150000,
          status: 'paid',
        },
      ],
      invoices: [
        {
          id: 'inv-3',
          order_id: 'ord-3',
          invoice_number: 'ELR/26-27/00003',
          status: 'issued',
          invoice_date: '2026-12-07T00:00:00Z',
          seller_legal_snapshot: { brand_name: 'ELORIA', legal_name: 'ELORIA Jewels' },
          buyer_snapshot: { customer_name: 'Ananya' },
          line_items_snapshot: [
            {
              title: 'Solitaire Ring',
              sku: 'ELR-001',
              hsn_code: '7113',
              quantity: 1,
              taxable_value_minor: 5000000,
              cgst_minor: 75000,
              sgst_minor: 75000,
              igst_minor: 0,
              line_total_minor: 5150000,
            },
          ],
          tax_summary_snapshot: { cgst_total_minor: 75000, sgst_total_minor: 75000 },
          shipping_minor: 0,
          total_minor: 5150000,
        },
      ],
    });

    const staffActor = { id: 'admin-1', email: 'admin@eloria.in', role: 'super_admin' };
    const fetchRefundMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ id: 'rfnd_001', status: 'processed', amount: 1000000 }),
    });

    // Reject refund exceeding paid amount
    await expect(
      handleCreateRefund({
        adminClient: db,
        actorUser: staffActor,
        body: { orderId: 'ord-3', amountMinor: 99999999, reason: 'Excess' },
        razorpayConfig: rzpConfig,
        fetchImpl: fetchRefundMock,
      }),
    ).rejects.toThrow(/exceeds remaining eligible/);

    // Partial refund succeeds & updates amount_refunded_minor + status
    const ref1 = await handleCreateRefund({
      adminClient: db,
      actorUser: staffActor,
      body: {
        orderId: 'ord-3',
        amountMinor: 1000000,
        reason: 'Partial adjustment',
        idempotencyKey: 'ref-idem-1',
      },
      razorpayConfig: rzpConfig,
      fetchImpl: fetchRefundMock,
    });
    expect(ref1.refund.status).toBe('processed');
    expect(db._state.orders[0].payment_status).toBe('partially_refunded');

    // Duplicate refund idempotency key -> no second Razorpay API call
    const refDup = await handleCreateRefund({
      adminClient: db,
      actorUser: staffActor,
      body: { orderId: 'ord-3', amountMinor: 1000000, idempotencyKey: 'ref-idem-1' },
      razorpayConfig: rzpConfig,
      fetchImpl: fetchRefundMock,
    });
    expect(refDup.duplicate).toBe(true);
    expect(fetchRefundMock).toHaveBeenCalledTimes(1);

    // Other customer blocked from downloading invoice PDF
    await expect(
      handleGetInvoicePdf({
        adminClient: db,
        actor: { user: { id: 'cust-other', role: 'customer' }, permissions: [] },
        orderId: 'ord-3',
      }),
    ).rejects.toThrow(/do not have permission/i);

    // Owner customer receives valid PDF bytes
    const pdfRes = await handleGetInvoicePdf({
      adminClient: db,
      actor: { user: { id: 'cust-1', role: 'customer' }, permissions: [] },
      orderId: 'ord-3',
    });
    expect(Buffer.from(pdfRes.pdfBytes).subarray(0, 5).toString('utf8')).toBe('%PDF-');

    // Direct PDF snapshot check
    const rawPdf = await generateInvoicePdfBytes({
      invoice: db._state.invoices[0],
      order: db._state.orders[0],
    });
    expect(rawPdf.length).toBeGreaterThan(500);

    // Web-standard Vercel POST(request) handler rejects missing/invalid webhook config cleanly
    const mockReq = new Request('https://eloria-mauve.vercel.app/api/webhooks/razorpay', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-razorpay-signature': 'invalid' },
      body: '{"event":"payment.captured"}',
    });
    const mockResp = await razorpayWebhookPost(mockReq);
    expect(mockResp.status).toBe(500);
  });

  it('creates COD orders in cod_pending state with COD cap & fee, and confirms collection only via authorised staff', async () => {
    const db = createMockSupabase({
      website_settings: [
        {
          id: 'default',
          brand_name: 'ELORIA',
          legal_name: 'ELORIA Diamonds Pvt Ltd',
          registered_address: 'Mumbai',
          registered_state: 'Maharashtra',
          cod_enabled: true,
          cod_max_order_minor: 6000000, // INR 60,000 cap
        },
      ],
      shipping_settings: [
        {
          id: 'ship-1',
          method_name: 'Insured COD Vault Delivery',
          courier_partner: 'BlueDart Vault',
          is_insured: true,
          requires_signature: true,
          flat_fee_minor: 0,
          free_shipping_threshold_minor: null,
          cod_fee_minor: 25000, // INR 250 COD handling fee
          is_active: true,
        },
      ],
      inventory_items: [{ variant_id: 'var-1', quantity_on_hand: 3, quantity_reserved: 0 }],
    });

    // Reject COD when order exceeds configured cod_max_order_minor
    await expect(
      handleCreateOrder({
        adminClient: db,
        actorUser: { id: 'cust-1', full_name: 'Ananya', email: 'a@example.com' },
        body: {
          addressId: 'addr-1',
          paymentMethod: 'cod',
          idempotencyKey: 'cod-too-high',
          items: [{ variantId: 'var-1', quantity: 2 }],
        },
        razorpayConfig: rzpConfig,
      }),
    ).rejects.toThrow(/exceeds the maximum permitted Cash on Delivery limit/);

    // Place valid COD order -> confirmed fulfilment, cod_pending payment (NOT paid!)
    const codRes = await handleCreateOrder({
      adminClient: db,
      actorUser: { id: 'cust-1', full_name: 'Ananya', email: 'a@example.com' },
      body: {
        addressId: 'addr-1',
        paymentMethod: 'cod',
        idempotencyKey: 'cod-ok-1',
        items: [{ variantId: 'var-1', quantity: 1 }],
      },
      razorpayConfig: rzpConfig,
    });

    expect(codRes.paymentMethod).toBe('cod');
    // 50,000 INR + 3% GST (1,500 INR) + 250 INR COD fee = 51,750 INR (5175000 paise)
    expect(codRes.amountMinor).toBe(5175000);
    expect(codRes.order.payment_status).toBe('cod_pending');
    expect(codRes.order.status).toBe('confirmed');
    expect(db._state.payment_attempts[0].status).toBe('cod_pending');

    // Mismatched COD collection amount rejected
    await expect(
      handleAdminPaymentAction({
        adminClient: db,
        actorUser: { id: 'staff-1', email: 'ops@eloria.in', role: 'order_manager' },
        permissions: ['orders:read', 'orders:write', 'payments:read'],
        body: {
          action: 'confirm_cod_collection',
          orderId: codRes.orderId,
          collectedAmountMinor: 100,
        },
        razorpayConfig: rzpConfig,
      }),
    ).rejects.toThrow(/must match/i);

    // Authorized order_manager confirms exact COD amount -> order becomes paid & logged
    const collected = await handleAdminPaymentAction({
      adminClient: db,
      actorUser: { id: 'staff-1', email: 'ops@eloria.in', role: 'order_manager' },
      permissions: ['orders:read', 'orders:write', 'payments:read'],
      body: {
        action: 'confirm_cod_collection',
        orderId: codRes.orderId,
        collectedAmountMinor: 5175000,
      },
      razorpayConfig: rzpConfig,
    });
    expect(collected.reconciled).toBe(true);
    expect(collected.order.payment_status).toBe('paid');
    expect(db._state.activity_logs.some((l) => l.action === 'payment.cod_collected')).toBe(true);
  });
});
