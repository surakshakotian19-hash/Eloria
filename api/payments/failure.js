import { applyCors, readJsonBody, sendError, sendJson } from '../_lib/http.js';
import { sendPaymentFailedEmail } from '../_lib/email.js';
import { authenticateRequest, getSupabaseAdmin } from '../_lib/supabaseAdmin.js';

export async function handlePaymentFailure({ adminClient, actorUser, body }) {
  const orderId = String(body.orderId || '').trim();
  const paymentAttemptId = String(body.paymentAttemptId || '').trim();
  const status = body.cancelled ? 'cancelled' : 'failed';
  const failureCode = String(body.code || '').slice(0, 80);
  const failureReason = String(body.reason || body.description || 'Checkout not completed').slice(
    0,
    300,
  );

  if (!orderId) {
    const err = new Error('Order ID is required.');
    err.statusCode = 400;
    throw err;
  }

  const { data: orderRow } = await adminClient
    .from('orders')
    .select('*')
    .eq('id', orderId)
    .eq('customer_id', actorUser.id)
    .maybeSingle();

  if (!orderRow) {
    const err = new Error('Order not found.');
    err.statusCode = 404;
    throw err;
  }

  // Never downgrade an already paid/authorized/refunded order
  if (
    ['paid', 'authorized', 'cod_pending', 'partially_refunded', 'refunded'].includes(
      orderRow.payment_status,
    )
  ) {
    return { preserved: true, order: orderRow };
  }

  if (paymentAttemptId) {
    await adminClient
      .from('payment_attempts')
      .update({
        status,
        failure_code: failureCode,
        failure_reason: failureReason,
      })
      .eq('id', paymentAttemptId)
      .eq('order_id', orderRow.id)
      .in('status', ['created', 'pending']);
  }

  const { data: updatedOrder } = await adminClient
    .from('orders')
    .update({ payment_status: status })
    .eq('id', orderRow.id)
    .select()
    .single();

  if (orderRow.inventory_reserved) {
    await adminClient.rpc('release_unpaid_order_inventory', {
      p_order_id: orderRow.id,
      p_reason: `Payment ${status}`,
    });
  }

  if (status === 'failed') {
    await sendPaymentFailedEmail(updatedOrder || orderRow, failureReason).catch(() => undefined);
  }

  return {
    recorded: true,
    status,
    order: updatedOrder || orderRow,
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
    const result = await handlePaymentFailure({ adminClient, actorUser: actor.user, body });
    return sendJson(res, 200, result);
  } catch (err) {
    return sendError(
      res,
      err.statusCode || 500,
      err instanceof Error ? err.message : 'Unable to record payment failure.',
    );
  }
}
