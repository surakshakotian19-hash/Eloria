import { applyCors, readJsonBody, sendError, sendJson } from '../_lib/http.js';
import { sendOrderConfirmationEmail } from '../_lib/email.js';
import {
  fetchRazorpayPayment,
  getRazorpayServerConfig,
  verifyCheckoutSignature,
} from '../_lib/razorpay.js';
import { authenticateRequest, getSupabaseAdmin } from '../_lib/supabaseAdmin.js';

export async function handleVerifyPayment({
  adminClient,
  actorUser,
  body,
  razorpayConfig,
  fetchImpl = fetch,
}) {
  const orderId = String(body.orderId || '').trim();
  const razorpayOrderId = String(body.razorpay_order_id || '').trim();
  const razorpayPaymentId = String(body.razorpay_payment_id || '').trim();
  const razorpaySignature = String(body.razorpay_signature || '').trim();

  if (!razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
    const err = new Error('Missing Razorpay payment verification parameters.');
    err.statusCode = 400;
    throw err;
  }

  const validSig = verifyCheckoutSignature({
    razorpayOrderId,
    razorpayPaymentId,
    razorpaySignature,
    keySecret: razorpayConfig.keySecret,
  });
  if (!validSig) {
    const err = new Error('Invalid Razorpay payment signature.');
    err.statusCode = 400;
    throw err;
  }

  const { data: attempt } = await adminClient
    .from('payment_attempts')
    .select('*')
    .eq('razorpay_order_id', razorpayOrderId)
    .maybeSingle();

  if (!attempt) {
    const err = new Error('Matching payment attempt not found for Razorpay Order ID.');
    err.statusCode = 404;
    throw err;
  }

  if (orderId && attempt.order_id !== orderId) {
    const err = new Error('Payment order mismatch.');
    err.statusCode = 400;
    throw err;
  }

  const { data: orderRow } = await adminClient
    .from('orders')
    .select('*')
    .eq('id', attempt.order_id)
    .maybeSingle();

  if (!orderRow || orderRow.customer_id !== actorUser.id) {
    const err = new Error('You are not authorized to verify this order payment.');
    err.statusCode = 403;
    throw err;
  }

  // Fetch authoritative payment state directly from Razorpay API
  const payment = await fetchRazorpayPayment(razorpayPaymentId, { ...razorpayConfig, fetchImpl });

  if (payment.order_id !== razorpayOrderId) {
    const err = new Error('Razorpay payment does not belong to this Razorpay order.');
    err.statusCode = 400;
    throw err;
  }
  if (Number(payment.amount) !== Number(attempt.amount_minor)) {
    const err = new Error('Razorpay payment amount mismatch against stored order total.');
    err.statusCode = 400;
    throw err;
  }
  if (String(payment.currency || '').toUpperCase() !== String(attempt.currency_code || 'INR')) {
    const err = new Error('Razorpay payment currency mismatch.');
    err.statusCode = 400;
    throw err;
  }

  const safeProviderSnapshot = {
    id: payment.id,
    order_id: payment.order_id,
    status: payment.status,
    method: payment.method || '',
    captured: Boolean(payment.captured),
    amount: payment.amount,
    currency: payment.currency,
  };

  if (payment.status === 'authorized' && !payment.captured) {
    await adminClient
      .from('payment_attempts')
      .update({
        status: 'authorized',
        razorpay_payment_id: payment.id,
        razorpay_signature: razorpaySignature,
        payment_method_detail: payment.method || '',
        provider_payload_safe: safeProviderSnapshot,
      })
      .eq('id', attempt.id);

    const { data: authOrder } = await adminClient
      .from('orders')
      .update({ payment_status: 'authorized' })
      .eq('id', orderRow.id)
      .select()
      .single();

    return {
      verified: true,
      captured: false,
      paymentStatus: 'authorized',
      order: authOrder || orderRow,
    };
  }

  if (payment.status !== 'captured') {
    const err = new Error(`Payment status "${payment.status}" is not captured.`);
    err.statusCode = 400;
    throw err;
  }

  const { data: confirmedOrder, error: confirmErr } = await adminClient.rpc(
    'confirm_order_payment',
    {
      p_order_id: orderRow.id,
      p_payment_attempt_id: attempt.id,
      p_razorpay_payment_id: payment.id,
      p_razorpay_signature: razorpaySignature,
      p_payment_method_detail: payment.method || '',
      p_provider_payload: safeProviderSnapshot,
      p_actor_id: actorUser.id,
    },
  );
  if (confirmErr) throw new Error(confirmErr.message);

  const { data: invoice } = await adminClient
    .from('invoices')
    .select('*')
    .eq('order_id', orderRow.id)
    .maybeSingle();

  if (orderRow.payment_status !== 'paid') {
    await sendOrderConfirmationEmail(confirmedOrder || orderRow, invoice).catch(() => undefined);
  }

  return {
    verified: true,
    captured: true,
    paymentStatus: 'paid',
    order: confirmedOrder || orderRow,
    invoice: invoice || null,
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
    if (!razorpayConfig.isCheckoutConfigured) {
      return sendError(res, 503, 'Razorpay credentials not configured.');
    }

    const result = await handleVerifyPayment({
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
      err instanceof Error ? err.message : 'Payment verification failed.',
    );
  }
}
