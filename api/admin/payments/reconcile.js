import { applyCors, readJsonBody, sendError, sendJson } from '../../_lib/http.js';
import { sendOrderConfirmationEmail } from '../../_lib/email.js';
import {
  fetchRazorpayOrderPayments,
  fetchRazorpayRefund,
  getRazorpayServerConfig,
} from '../../_lib/razorpay.js';
import { getSupabaseAdmin, requireStaffPermission } from '../../_lib/supabaseAdmin.js';

export async function handleAdminPaymentAction({
  adminClient,
  actorUser,
  permissions,
  body,
  razorpayConfig,
  fetchImpl = fetch,
}) {
  const action = String(body.action || '').trim();
  const orderId = String(body.orderId || '').trim();

  if (!orderId) {
    const err = new Error('Order ID is required.');
    err.statusCode = 400;
    throw err;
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

  if (action === 'confirm_cod_collection') {
    if (!permissions.includes('payments:reconcile') && !permissions.includes('orders:write')) {
      const err = new Error('Forbidden: permission required to confirm COD collection.');
      err.statusCode = 403;
      throw err;
    }
    if (orderRow.payment_method !== 'cod' || orderRow.payment_status !== 'cod_pending') {
      const err = new Error('Only pending COD orders can be marked as collected.');
      err.statusCode = 400;
      throw err;
    }

    const collectedAmount = Number(body.collectedAmountMinor ?? orderRow.total_minor);
    if (collectedAmount !== Number(orderRow.total_minor)) {
      const err = new Error('Collected amount must match the stored COD order total.');
      err.statusCode = 400;
      throw err;
    }

    const { data: attempt } = await adminClient
      .from('payment_attempts')
      .select('*')
      .eq('order_id', orderId)
      .eq('provider', 'cod')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!attempt) {
      const err = new Error('COD payment attempt record not found.');
      err.statusCode = 404;
      throw err;
    }

    await adminClient
      .from('payment_attempts')
      .update({
        cod_collected_by: actorUser.id,
        cod_collected_at: new Date().toISOString(),
        payment_method_detail: 'cod_cash',
      })
      .eq('id', attempt.id);

    const { data: confirmedOrder, error: confErr } = await adminClient.rpc(
      'confirm_order_payment',
      {
        p_order_id: orderId,
        p_payment_attempt_id: attempt.id,
        p_razorpay_payment_id: null,
        p_razorpay_signature: '',
        p_payment_method_detail: 'cod_cash',
        p_provider_payload: { collected_by: actorUser.email, collected_minor: collectedAmount },
        p_actor_id: actorUser.id,
      },
    );
    if (confErr) throw new Error(confErr.message);

    await adminClient.from('activity_logs').insert({
      actor_id: actorUser.id,
      actor_email: actorUser.email,
      actor_role: actorUser.role,
      action: 'payment.cod_collected',
      entity_type: 'order',
      entity_id: orderId,
      after_snapshot: { amount_minor: collectedAmount, collected_by: actorUser.email },
    });

    return { reconciled: true, order: confirmedOrder || orderRow };
  }

  if (action === 'issue_invoice') {
    if (!permissions.includes('invoices:read') && !permissions.includes('orders:write')) {
      const err = new Error('Forbidden: permission required to issue invoices.');
      err.statusCode = 403;
      throw err;
    }
    if (
      !['paid', 'authorized', 'cod_pending', 'partially_refunded', 'refunded'].includes(
        orderRow.payment_status,
      )
    ) {
      const err = new Error('Invoices can only be issued for confirmed COD or paid orders.');
      err.statusCode = 400;
      throw err;
    }
    const { data: invoice, error: invErr } = await adminClient.rpc('issue_order_invoice', {
      p_order_id: orderId,
      p_actor_id: actorUser.id,
    });
    if (invErr) throw new Error(invErr.message);

    await adminClient.from('activity_logs').insert({
      actor_id: actorUser.id,
      actor_email: actorUser.email,
      actor_role: actorUser.role,
      action: 'invoice.issued',
      entity_type: 'order',
      entity_id: orderId,
      after_snapshot: { invoice_number: invoice?.invoice_number },
    });

    return { invoice };
  }

  if (action === 'reconcile_razorpay') {
    if (!permissions.includes('payments:reconcile')) {
      const err = new Error('Forbidden: payments:reconcile permission required.');
      err.statusCode = 403;
      throw err;
    }
    if (!razorpayConfig.isCheckoutConfigured) {
      const err = new Error('Razorpay server credentials are not configured.');
      err.statusCode = 503;
      throw err;
    }

    const { data: attempts } = await adminClient
      .from('payment_attempts')
      .select('*')
      .eq('order_id', orderId)
      .eq('provider', 'razorpay')
      .order('attempt_number', { ascending: false });

    let syncedPayment = null;
    for (const attempt of attempts ?? []) {
      if (!attempt.razorpay_order_id) continue;
      const list = await fetchRazorpayOrderPayments(attempt.razorpay_order_id, {
        ...razorpayConfig,
        fetchImpl,
      });
      const captured = (list?.items ?? []).find(
        (p) =>
          p.status === 'captured' &&
          Number(p.amount) === Number(attempt.amount_minor) &&
          String(p.currency || '').toUpperCase() === attempt.currency_code,
      );
      if (captured) {
        const wasPaid = orderRow.payment_status === 'paid';
        const { data: confirmedOrder, error: confErr } = await adminClient.rpc(
          'confirm_order_payment',
          {
            p_order_id: orderId,
            p_payment_attempt_id: attempt.id,
            p_razorpay_payment_id: captured.id,
            p_razorpay_signature: attempt.razorpay_signature || '',
            p_payment_method_detail: captured.method || '',
            p_provider_payload: {
              id: captured.id,
              order_id: captured.order_id,
              status: captured.status,
              method: captured.method || '',
            },
            p_actor_id: actorUser.id,
          },
        );
        if (confErr) throw new Error(confErr.message);

        if (!wasPaid) {
          const { data: inv } = await adminClient
            .from('invoices')
            .select('*')
            .eq('order_id', orderId)
            .maybeSingle();
          await sendOrderConfirmationEmail(confirmedOrder || orderRow, inv).catch(() => undefined);
        }
        syncedPayment = captured;
        break;
      }
    }

    // Reconcile pending refunds if any
    const { data: pendingRefunds } = await adminClient
      .from('payment_refunds')
      .select('*')
      .eq('order_id', orderId)
      .eq('status', 'pending');

    for (const ref of pendingRefunds ?? []) {
      if (!ref.razorpay_refund_id) continue;
      const rzpRef = await fetchRazorpayRefund(ref.razorpay_refund_id, {
        ...razorpayConfig,
        fetchImpl,
      });
      if (rzpRef.status === 'processed' || rzpRef.status === 'failed') {
        await adminClient
          .from('payment_refunds')
          .update({
            status: rzpRef.status,
            processed_at: rzpRef.status === 'processed' ? new Date().toISOString() : null,
          })
          .eq('id', ref.id);
      }
    }

    const { data: allRefunds } = await adminClient
      .from('payment_refunds')
      .select('amount_minor, status')
      .eq('order_id', orderId);
    const totalProcessed = (allRefunds ?? [])
      .filter((r) => r.status === 'processed')
      .reduce((s, r) => s + Number(r.amount_minor || 0), 0);

    if (totalProcessed > 0) {
      const nextStatus =
        totalProcessed >= Number(orderRow.amount_paid_minor || 0)
          ? 'refunded'
          : 'partially_refunded';
      await adminClient
        .from('orders')
        .update({ amount_refunded_minor: totalProcessed, payment_status: nextStatus })
        .eq('id', orderId);
    }

    await adminClient.from('activity_logs').insert({
      actor_id: actorUser.id,
      actor_email: actorUser.email,
      actor_role: actorUser.role,
      action: 'payment.reconciled',
      entity_type: 'order',
      entity_id: orderId,
      after_snapshot: {
        found_captured_payment: Boolean(syncedPayment),
        synced_payment_id: syncedPayment?.id || null,
      },
    });

    const { data: freshOrder } = await adminClient
      .from('orders')
      .select('*')
      .eq('id', orderId)
      .single();

    return { reconciled: true, foundCaptured: Boolean(syncedPayment), order: freshOrder };
  }

  const err = new Error(`Unsupported reconciliation action: ${action}`);
  err.statusCode = 400;
  throw err;
}

export default async function handler(req, res) {
  if (applyCors(req, res)) return;
  if (req.method !== 'POST') {
    return sendError(res, 405, 'Method not allowed');
  }

  try {
    const adminClient = getSupabaseAdmin();
    const actor = await requireStaffPermission(req, adminClient, 'payments:read');
    const body = await readJsonBody(req);
    const razorpayConfig = getRazorpayServerConfig();

    const result = await handleAdminPaymentAction({
      adminClient,
      actorUser: actor.user,
      permissions: actor.permissions,
      body,
      razorpayConfig,
    });
    return sendJson(res, 200, result);
  } catch (err) {
    return sendError(
      res,
      err.statusCode || 500,
      err instanceof Error ? err.message : 'Payment reconciliation failed.',
    );
  }
}
