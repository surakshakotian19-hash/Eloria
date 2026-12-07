import crypto from 'node:crypto';
import { readRawBody, sendError, sendJson } from '../_lib/http.js';
import {
  sendOrderConfirmationEmail,
  sendPaymentFailedEmail,
  sendRefundEmail,
} from '../_lib/email.js';
import {
  fetchRazorpayPayment,
  getRazorpayServerConfig,
  verifyWebhookSignature,
} from '../_lib/razorpay.js';
import { getSupabaseAdmin } from '../_lib/supabaseAdmin.js';

export const config = {
  api: {
    bodyParser: false,
  },
};

export async function processRazorpayWebhook({
  adminClient,
  rawBody,
  signature,
  eventIdHeader,
  razorpayConfig,
  fetchImpl = fetch,
}) {
  if (!razorpayConfig.isWebhookConfigured) {
    const err = new Error('Razorpay webhook secret is not configured.');
    err.statusCode = 503;
    throw err;
  }

  // Verify raw-body HMAC signature BEFORE parsing JSON
  const sigValid = verifyWebhookSignature({
    rawBody,
    signature,
    webhookSecret: razorpayConfig.webhookSecret,
  });
  if (!sigValid) {
    const err = new Error('Invalid Razorpay webhook signature.');
    err.statusCode = 401;
    throw err;
  }

  const rawText = Buffer.isBuffer(rawBody) ? rawBody.toString('utf8') : String(rawBody || '');
  const payload = JSON.parse(rawText);
  const eventType = String(payload?.event || '');
  if (!eventType) {
    const err = new Error('Malformed webhook event payload.');
    err.statusCode = 400;
    throw err;
  }

  const paymentEntity = payload?.payload?.payment?.entity ?? null;
  const orderEntity = payload?.payload?.order?.entity ?? null;
  const refundEntity = payload?.payload?.refund?.entity ?? null;

  const rzpOrderId = paymentEntity?.order_id || orderEntity?.id || null;
  const rzpPaymentId = paymentEntity?.id || refundEntity?.payment_id || null;
  const rzpRefundId = refundEntity?.id || null;

  const digest = crypto.createHash('sha256').update(rawText).digest('hex');
  const providerEventId =
    String(eventIdHeader || '').trim() ||
    `${eventType}:${rzpPaymentId || rzpOrderId || rzpRefundId || digest}`;

  // Store event durably BEFORE processing; duplicate -> ignore safely
  const { data: storedEvent, error: storeErr } = await adminClient
    .from('payment_webhook_events')
    .insert({
      provider_event_id: providerEventId,
      event_type: eventType,
      razorpay_order_id: rzpOrderId,
      razorpay_payment_id: rzpPaymentId,
      razorpay_refund_id: rzpRefundId,
      signature_verified: true,
      payload,
      processing_status: 'received',
    })
    .select()
    .single();

  if (storeErr) {
    if (storeErr.code === '23505') {
      return { ok: true, duplicate: true, providerEventId };
    }
    throw new Error(`Webhook storage failed: ${storeErr.message}`);
  }

  try {
    let outcomeStatus = 'ignored';

    if (
      eventType === 'payment.captured' ||
      eventType === 'order.paid' ||
      eventType === 'payment.authorized'
    ) {
      let targetPayment = paymentEntity;
      if (!targetPayment?.id && rzpPaymentId && razorpayConfig.isCheckoutConfigured) {
        targetPayment = await fetchRazorpayPayment(rzpPaymentId, { ...razorpayConfig, fetchImpl });
      }

      const lookupOrderId = targetPayment?.order_id || rzpOrderId;
      if (lookupOrderId) {
        const { data: attempt } = await adminClient
          .from('payment_attempts')
          .select('*')
          .eq('razorpay_order_id', lookupOrderId)
          .maybeSingle();

        if (attempt) {
          const { data: orderRow } = await adminClient
            .from('orders')
            .select('*')
            .eq('id', attempt.order_id)
            .maybeSingle();

          const expectedAmount = Number(attempt.amount_minor);
          const actualAmount = Number(targetPayment?.amount ?? orderEntity?.amount_paid ?? 0);
          const actualCurrency = String(
            targetPayment?.currency ?? orderEntity?.currency ?? 'INR',
          ).toUpperCase();

          if (
            orderRow &&
            actualAmount === expectedAmount &&
            actualCurrency === attempt.currency_code
          ) {
            if (eventType === 'payment.authorized' && !targetPayment?.captured) {
              if (!['paid', 'partially_refunded', 'refunded'].includes(orderRow.payment_status)) {
                await adminClient
                  .from('payment_attempts')
                  .update({
                    status: 'authorized',
                    razorpay_payment_id: targetPayment?.id || null,
                    payment_method_detail: targetPayment?.method || '',
                  })
                  .eq('id', attempt.id);
                await adminClient
                  .from('orders')
                  .update({ payment_status: 'authorized' })
                  .eq('id', orderRow.id);
              }
              outcomeStatus = 'processed';
            } else {
              const wasAlreadyPaid = orderRow.payment_status === 'paid';
              const { data: confirmedOrder, error: confirmErr } = await adminClient.rpc(
                'confirm_order_payment',
                {
                  p_order_id: orderRow.id,
                  p_payment_attempt_id: attempt.id,
                  p_razorpay_payment_id: targetPayment?.id || rzpPaymentId || null,
                  p_razorpay_signature: attempt.razorpay_signature || '',
                  p_payment_method_detail: targetPayment?.method || '',
                  p_provider_payload: targetPayment
                    ? {
                        id: targetPayment.id,
                        order_id: targetPayment.order_id,
                        status: targetPayment.status,
                        method: targetPayment.method || '',
                      }
                    : {},
                  p_actor_id: orderRow.customer_id,
                },
              );
              if (confirmErr) throw new Error(confirmErr.message);

              if (!wasAlreadyPaid) {
                const { data: inv } = await adminClient
                  .from('invoices')
                  .select('*')
                  .eq('order_id', orderRow.id)
                  .maybeSingle();
                await sendOrderConfirmationEmail(confirmedOrder || orderRow, inv).catch(
                  () => undefined,
                );
              }
              outcomeStatus = 'processed';
            }
          }
        }
      }
    } else if (eventType === 'payment.failed') {
      if (rzpOrderId) {
        const { data: attempt } = await adminClient
          .from('payment_attempts')
          .select('*')
          .eq('razorpay_order_id', rzpOrderId)
          .maybeSingle();

        if (attempt) {
          const { data: orderRow } = await adminClient
            .from('orders')
            .select('*')
            .eq('id', attempt.order_id)
            .maybeSingle();

          // Out-of-order guard: never downgrade an already paid/authorized/refunded order
          if (
            orderRow &&
            !['paid', 'authorized', 'partially_refunded', 'refunded'].includes(
              orderRow.payment_status,
            )
          ) {
            const failReason =
              paymentEntity?.error_description || paymentEntity?.error_reason || 'Payment failed';
            await adminClient
              .from('payment_attempts')
              .update({
                status: 'failed',
                razorpay_payment_id: rzpPaymentId,
                failure_code: paymentEntity?.error_code || '',
                failure_reason: failReason,
              })
              .eq('id', attempt.id);

            await adminClient
              .from('orders')
              .update({ payment_status: 'failed' })
              .eq('id', orderRow.id);

            await sendPaymentFailedEmail(orderRow, failReason).catch(() => undefined);
            outcomeStatus = 'processed';
          }
        }
      }
    } else if (
      eventType === 'refund.created' ||
      eventType === 'refund.processed' ||
      eventType === 'refund.failed'
    ) {
      if (rzpRefundId && rzpPaymentId) {
        const { data: attempt } = await adminClient
          .from('payment_attempts')
          .select('*')
          .eq('razorpay_payment_id', rzpPaymentId)
          .maybeSingle();

        if (attempt) {
          const { data: orderRow } = await adminClient
            .from('orders')
            .select('*')
            .eq('id', attempt.order_id)
            .maybeSingle();

          if (orderRow) {
            const refundAmount = Number(refundEntity?.amount || 0);
            const refundStatus =
              eventType === 'refund.failed'
                ? 'failed'
                : eventType === 'refund.processed' || refundEntity?.status === 'processed'
                  ? 'processed'
                  : 'pending';

            const { data: existingRefund } = await adminClient
              .from('payment_refunds')
              .select('*')
              .eq('razorpay_refund_id', rzpRefundId)
              .maybeSingle();

            let savedRefund = existingRefund;
            if (existingRefund) {
              const { data: upd } = await adminClient
                .from('payment_refunds')
                .update({
                  status:
                    existingRefund.status === 'processed' && refundStatus === 'pending'
                      ? 'processed'
                      : refundStatus,
                  processed_at:
                    refundStatus === 'processed'
                      ? existingRefund.processed_at || new Date().toISOString()
                      : existingRefund.processed_at,
                })
                .eq('id', existingRefund.id)
                .select()
                .single();
              savedRefund = upd;
            } else {
              const { data: ins } = await adminClient
                .from('payment_refunds')
                .insert({
                  order_id: orderRow.id,
                  payment_attempt_id: attempt.id,
                  razorpay_refund_id: rzpRefundId,
                  idempotency_key: `webhook:${rzpRefundId}`,
                  amount_minor: refundAmount,
                  currency_code: String(refundEntity?.currency || 'INR').toUpperCase(),
                  reason: refundEntity?.notes?.reason || 'Razorpay webhook refund sync',
                  status: refundStatus,
                  processed_at: refundStatus === 'processed' ? new Date().toISOString() : null,
                })
                .select()
                .single();
              savedRefund = ins;
            }

            // Recompute total processed refunds for the order
            const { data: allRefunds } = await adminClient
              .from('payment_refunds')
              .select('amount_minor, status')
              .eq('order_id', orderRow.id);

            const totalProcessed = (allRefunds ?? [])
              .filter((r) => r.status === 'processed')
              .reduce((s, r) => s + Number(r.amount_minor || 0), 0);
            const hasPending = (allRefunds ?? []).some((r) => r.status === 'pending');

            let nextPaymentStatus = orderRow.payment_status;
            if (totalProcessed >= Number(orderRow.amount_paid_minor || 0) && totalProcessed > 0) {
              nextPaymentStatus = 'refunded';
            } else if (totalProcessed > 0) {
              nextPaymentStatus = 'partially_refunded';
            } else if (hasPending) {
              nextPaymentStatus = 'refund_pending';
            }

            await adminClient
              .from('orders')
              .update({
                amount_refunded_minor: totalProcessed,
                payment_status: nextPaymentStatus,
              })
              .eq('id', orderRow.id);

            if (savedRefund && refundStatus === 'processed') {
              await sendRefundEmail(orderRow, savedRefund).catch(() => undefined);
            }
            outcomeStatus = 'processed';
          }
        }
      }
    }

    await adminClient
      .from('payment_webhook_events')
      .update({
        processing_status: outcomeStatus,
        processed_at: new Date().toISOString(),
      })
      .eq('id', storedEvent.id);

    return { ok: true, duplicate: false, providerEventId, processingStatus: outcomeStatus };
  } catch (procErr) {
    await adminClient
      .from('payment_webhook_events')
      .update({
        processing_status: 'failed',
        processing_error: procErr instanceof Error ? procErr.message : 'Processing error',
      })
      .eq('id', storedEvent.id);
    throw procErr;
  }
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return sendError(res, 405, 'Method not allowed');
  }

  try {
    const rawBody = await readRawBody(req);
    const signature = String(req.headers['x-razorpay-signature'] || '');
    const eventIdHeader = String(req.headers['x-razorpay-event-id'] || '');
    const adminClient = getSupabaseAdmin();
    const razorpayConfig = getRazorpayServerConfig();

    const result = await processRazorpayWebhook({
      adminClient,
      rawBody,
      signature,
      eventIdHeader,
      razorpayConfig,
    });
    return sendJson(res, 200, result);
  } catch (err) {
    return sendError(
      res,
      err.statusCode || 500,
      err instanceof Error ? err.message : 'Webhook processing failed.',
    );
  }
}
