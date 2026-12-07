import crypto from 'node:crypto';
import { applyCors, readJsonBody, sendError, sendJson } from '../_lib/http.js';
import { sendRefundEmail } from '../_lib/email.js';
import { createRazorpayRefund, getRazorpayServerConfig } from '../_lib/razorpay.js';
import { getSupabaseAdmin, requireStaffPermission } from '../_lib/supabaseAdmin.js';

export async function handleCreateRefund({
  adminClient,
  actorUser,
  body,
  razorpayConfig,
  fetchImpl = fetch,
}) {
  const orderId = String(body.orderId || '').trim();
  const amountMinor = Number(body.amountMinor || 0);
  const reason = String(body.reason || '').trim();
  const reference = String(body.reference || '').trim();
  const idempotencyKey =
    String(body.idempotencyKey || '').trim() || `ref-${orderId}-${crypto.randomUUID()}`;

  if (!orderId || !Number.isInteger(amountMinor) || amountMinor <= 0) {
    const err = new Error('Order ID and a positive integer refund amount (in paise) are required.');
    err.statusCode = 400;
    throw err;
  }

  // Deduplicate exact refund request
  const { data: dupRefund } = await adminClient
    .from('payment_refunds')
    .select('*')
    .eq('idempotency_key', idempotencyKey)
    .maybeSingle();
  if (dupRefund) {
    return { duplicate: true, refund: dupRefund };
  }

  const { data: orderRow } = await adminClient
    .from('orders')
    .select('*')
    .eq('id', orderId)
    .maybeSingle();

  if (!orderRow) {
    const err = new Error('Order not found.');
    err.statusCode = 404;
    throw err;
  }

  if (!['paid', 'partially_refunded', 'refund_pending'].includes(orderRow.payment_status)) {
    const err = new Error('Only paid or partially refunded orders are eligible for a refund.');
    err.statusCode = 400;
    throw err;
  }

  const { data: paidAttempt } = await adminClient
    .from('payment_attempts')
    .select('*')
    .eq('order_id', orderId)
    .eq('status', 'paid')
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!paidAttempt) {
    const err = new Error('No captured payment record found for this order.');
    err.statusCode = 400;
    throw err;
  }

  // Prevent refund amount exceeding eligible captured amount minus existing pending/processed refunds
  const { data: existingRefunds } = await adminClient
    .from('payment_refunds')
    .select('amount_minor, status')
    .eq('order_id', orderId)
    .in('status', ['pending', 'processed']);

  const reservedOrDone = (existingRefunds ?? []).reduce(
    (sum, r) => sum + Number(r.amount_minor || 0),
    0,
  );
  const eligibleRemaining =
    Number(orderRow.amount_paid_minor || paidAttempt.amount_minor) - reservedOrDone;

  if (amountMinor > eligibleRemaining) {
    const err = new Error(
      `Refund amount (${amountMinor} paise) exceeds remaining eligible captured balance (${eligibleRemaining} paise).`,
    );
    err.statusCode = 400;
    throw err;
  }

  if (paidAttempt.provider === 'cod') {
    // Manual COD refund ledger entry (not sent to Razorpay)
    const { data: codRefund, error: codErr } = await adminClient
      .from('payment_refunds')
      .insert({
        order_id: orderId,
        payment_attempt_id: paidAttempt.id,
        idempotency_key: idempotencyKey,
        amount_minor: amountMinor,
        currency_code: 'INR',
        reason: reason || 'COD order refund',
        reference,
        status: 'processed',
        initiated_by: actorUser.id,
        processed_at: new Date().toISOString(),
      })
      .select()
      .single();
    if (codErr) throw new Error(codErr.message);

    const nextRefunded = reservedOrDone + amountMinor;
    const nextPayStatus =
      nextRefunded >= Number(orderRow.amount_paid_minor) ? 'refunded' : 'partially_refunded';

    await adminClient
      .from('orders')
      .update({ amount_refunded_minor: nextRefunded, payment_status: nextPayStatus })
      .eq('id', orderId);

    await adminClient.from('activity_logs').insert({
      actor_id: actorUser.id,
      actor_email: actorUser.email,
      actor_role: actorUser.role,
      action: 'refund.processed_cod',
      entity_type: 'order',
      entity_id: orderId,
      after_snapshot: { amount_minor: amountMinor, reason, reference },
    });

    await sendRefundEmail(orderRow, codRefund).catch(() => undefined);
    return { refund: codRefund };
  }

  if (!razorpayConfig.isCheckoutConfigured || !paidAttempt.razorpay_payment_id) {
    const err = new Error('Razorpay payment ID or server credentials are unavailable.');
    err.statusCode = 503;
    throw err;
  }

  // Record pending intent BEFORE provider call
  const { data: pendingRefund, error: insErr } = await adminClient
    .from('payment_refunds')
    .insert({
      order_id: orderId,
      payment_attempt_id: paidAttempt.id,
      idempotency_key: idempotencyKey,
      amount_minor: amountMinor,
      currency_code: 'INR',
      reason,
      reference,
      status: 'pending',
      initiated_by: actorUser.id,
    })
    .select()
    .single();
  if (insErr) throw new Error(insErr.message);

  try {
    const rzpRefund = await createRazorpayRefund(
      paidAttempt.razorpay_payment_id,
      {
        amount: amountMinor,
        receipt: `${orderRow.order_number}-${idempotencyKey.slice(-8)}`.slice(0, 40),
        notes: {
          internal_order_id: orderId,
          reason,
          reference,
        },
      },
      { ...razorpayConfig, fetchImpl },
    );

    const resolvedStatus = rzpRefund.status === 'processed' ? 'processed' : 'pending';
    const { data: savedRefund } = await adminClient
      .from('payment_refunds')
      .update({
        razorpay_refund_id: rzpRefund.id,
        status: resolvedStatus,
        processed_at: resolvedStatus === 'processed' ? new Date().toISOString() : null,
      })
      .eq('id', pendingRefund.id)
      .select()
      .single();

    const totalProcessed =
      (existingRefunds ?? [])
        .filter((r) => r.status === 'processed')
        .reduce((s, r) => s + Number(r.amount_minor || 0), 0) +
      (resolvedStatus === 'processed' ? amountMinor : 0);

    const nextOrderPayStatus =
      resolvedStatus === 'processed'
        ? totalProcessed >= Number(orderRow.amount_paid_minor)
          ? 'refunded'
          : 'partially_refunded'
        : 'refund_pending';

    await adminClient
      .from('orders')
      .update({
        amount_refunded_minor: totalProcessed,
        payment_status: nextOrderPayStatus,
      })
      .eq('id', orderId);

    await adminClient.from('activity_logs').insert({
      actor_id: actorUser.id,
      actor_email: actorUser.email,
      actor_role: actorUser.role,
      action: 'refund.initiated',
      entity_type: 'order',
      entity_id: orderId,
      after_snapshot: {
        refund_id: rzpRefund.id,
        amount_minor: amountMinor,
        status: resolvedStatus,
        reason,
      },
    });

    await sendRefundEmail(orderRow, savedRefund || pendingRefund).catch(() => undefined);
    return { refund: savedRefund || pendingRefund };
  } catch (apiErr) {
    const errMsg = apiErr instanceof Error ? apiErr.message : 'Razorpay refund call failed';
    await adminClient
      .from('payment_refunds')
      .update({ status: 'failed', provider_error: errMsg })
      .eq('id', pendingRefund.id);
    const err = new Error(errMsg);
    err.statusCode = apiErr.statusCode || 502;
    throw err;
  }
}

export default async function handler(req, res) {
  if (applyCors(req, res)) return;
  if (req.method !== 'POST') {
    return sendError(res, 405, 'Method not allowed');
  }

  try {
    const adminClient = getSupabaseAdmin();
    const actor = await requireStaffPermission(req, adminClient, 'refunds:write');
    const body = await readJsonBody(req);
    const razorpayConfig = getRazorpayServerConfig();

    const result = await handleCreateRefund({
      adminClient,
      actorUser: actor.user,
      body,
      razorpayConfig,
    });
    return sendJson(res, 200, result);
  } catch (err) {
    return sendError(
      res,
      err.statusCode || 500,
      err instanceof Error ? err.message : 'Refund request failed.',
    );
  }
}
