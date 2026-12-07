import { buildAppUrl } from '../../src/lib/appUrl.js';
import { formatINR } from '../../src/lib/money.js';

export function getEmailProviderConfig() {
  const provider = (process.env.EMAIL_PROVIDER || '').trim().toLowerCase();
  const resendKey = (process.env.RESEND_API_KEY || '').trim();
  const webhookUrl = (process.env.EMAIL_WEBHOOK_URL || '').trim();
  const from = (process.env.EMAIL_FROM || '').trim();

  const resolvedProvider = provider || (resendKey ? 'resend' : webhookUrl ? 'webhook' : 'disabled');
  const isConfigured =
    Boolean(from) &&
    ((resolvedProvider === 'resend' && Boolean(resendKey)) ||
      (resolvedProvider === 'webhook' && Boolean(webhookUrl)));

  return {
    provider: resolvedProvider,
    from,
    resendKey,
    webhookUrl,
    isConfigured,
  };
}

export async function sendTransactionalEmail({ to, subject, html, text }, fetchImpl = fetch) {
  const cfg = getEmailProviderConfig();
  if (!cfg.isConfigured || !to) {
    return { sent: false, skippedReason: 'Email provider not configured' };
  }

  try {
    if (cfg.provider === 'resend') {
      const res = await fetchImpl('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${cfg.resendKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: cfg.from,
          to: [to],
          subject,
          html,
          text,
        }),
      });
      if (!res.ok) {
        return { sent: false, skippedReason: `Email provider returned ${res.status}` };
      }
      const data = await res.json().catch(() => ({}));
      return { sent: true, id: data.id || null };
    }

    if (cfg.provider === 'webhook') {
      const headers = { 'Content-Type': 'application/json' };
      if (process.env.EMAIL_WEBHOOK_SECRET) {
        headers.Authorization = `Bearer ${process.env.EMAIL_WEBHOOK_SECRET}`;
      }
      const res = await fetchImpl(cfg.webhookUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify({ from: cfg.from, to, subject, html, text }),
      });
      return { sent: res.ok, skippedReason: res.ok ? null : `Webhook returned ${res.status}` };
    }

    return { sent: false, skippedReason: 'Unsupported email provider' };
  } catch (err) {
    return { sent: false, skippedReason: err instanceof Error ? err.message : 'Email send failed' };
  }
}

export async function sendOrderConfirmationEmail(order, invoice = null) {
  const orderLink = buildAppUrl(`/account/orders/${order.id}`, process.env);
  const invoiceLine = invoice?.invoice_number
    ? `<p>Invoice Number: <strong>${invoice.invoice_number}</strong> (downloadable inside your ELORIA account).</p>`
    : '';

  return sendTransactionalEmail({
    to: order.customer_email,
    subject: `ELORIA Order Confirmation — ${order.order_number}`,
    html: `
      <div style="font-family: Georgia, serif; color: #40372F; background: #FAF8F4; padding: 24px;">
        <h1 style="letter-spacing: 0.14em;">ELORIA</h1>
        <p>Dear ${order.customer_name},</p>
        <p>Your order <strong>${order.order_number}</strong> has been confirmed.</p>
        <p>Total Payable: <strong>${formatINR(order.total_minor)}</strong> (${order.payment_status})</p>
        ${invoiceLine}
        <p><a href="${orderLink}" style="color: #514D38;">View Order & Invoice Details</a></p>
      </div>
    `,
    text: `ELORIA Order Confirmation — ${order.order_number}\nTotal: ${formatINR(order.total_minor)}\nView details: ${orderLink}`,
  });
}

export async function sendPaymentFailedEmail(order, reason = '') {
  const retryLink = buildAppUrl('/checkout', process.env);
  return sendTransactionalEmail({
    to: order.customer_email,
    subject: `ELORIA Payment Update — ${order.order_number}`,
    html: `
      <div style="font-family: Georgia, serif; color: #40372F; background: #FAF8F4; padding: 24px;">
        <h1 style="letter-spacing: 0.14em;">ELORIA</h1>
        <p>Dear ${order.customer_name},</p>
        <p>Payment for order <strong>${order.order_number}</strong> was not completed${reason ? ` (${reason})` : ''}.</p>
        <p><a href="${retryLink}" style="color: #514D38;">Return to Checkout</a></p>
      </div>
    `,
    text: `Payment for order ${order.order_number} was not completed. Retry checkout at: ${retryLink}`,
  });
}

export async function sendRefundEmail(order, refund) {
  const orderLink = buildAppUrl(`/account/orders/${order.id}`, process.env);
  return sendTransactionalEmail({
    to: order.customer_email,
    subject: `ELORIA Refund Update — ${order.order_number}`,
    html: `
      <div style="font-family: Georgia, serif; color: #40372F; background: #FAF8F4; padding: 24px;">
        <h1 style="letter-spacing: 0.14em;">ELORIA</h1>
        <p>Dear ${order.customer_name},</p>
        <p>A refund of <strong>${formatINR(refund.amount_minor)}</strong> for order <strong>${order.order_number}</strong> is currently <strong>${refund.status}</strong>.</p>
        <p><a href="${orderLink}" style="color: #514D38;">View Order & Refund Status</a></p>
      </div>
    `,
    text: `Refund of ${formatINR(refund.amount_minor)} for ${order.order_number} is ${refund.status}. View: ${orderLink}`,
  });
}
