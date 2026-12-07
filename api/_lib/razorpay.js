import crypto from 'node:crypto';

const RAZORPAY_API_BASE = 'https://api.razorpay.com/v1';

export function getRazorpayServerConfig() {
  const keyId = (process.env.RAZORPAY_KEY_ID || process.env.VITE_RAZORPAY_KEY_ID || '').trim();
  const keySecret = (process.env.RAZORPAY_KEY_SECRET || '').trim();
  const webhookSecret = (process.env.RAZORPAY_WEBHOOK_SECRET || '').trim();
  return {
    keyId,
    keySecret,
    webhookSecret,
    isCheckoutConfigured: keyId.length > 0 && keySecret.length > 0,
    isWebhookConfigured: webhookSecret.length > 0,
  };
}

function timingSafeHexEquals(expectedHex, providedHex) {
  const expected = Buffer.from(
    String(expectedHex || '')
      .trim()
      .toLowerCase(),
    'utf8',
  );
  const provided = Buffer.from(
    String(providedHex || '')
      .trim()
      .toLowerCase(),
    'utf8',
  );
  if (expected.length === 0 || expected.length !== provided.length) {
    return false;
  }
  return crypto.timingSafeEqual(expected, provided);
}

/**
 * Razorpay Checkout payment signature:
 * HMAC_SHA256(key_secret, `${razorpay_order_id}|${razorpay_payment_id}`)
 */
export function verifyCheckoutSignature({
  razorpayOrderId,
  razorpayPaymentId,
  razorpaySignature,
  keySecret,
}) {
  if (!razorpayOrderId || !razorpayPaymentId || !razorpaySignature || !keySecret) {
    return false;
  }
  const expected = crypto
    .createHmac('sha256', keySecret)
    .update(`${razorpayOrderId}|${razorpayPaymentId}`)
    .digest('hex');
  return timingSafeHexEquals(expected, razorpaySignature);
}

/**
 * Razorpay Webhook raw-body signature:
 * HMAC_SHA256(webhook_secret, exact_raw_http_body)
 */
export function verifyWebhookSignature({ rawBody, signature, webhookSecret }) {
  if (!rawBody || !signature || !webhookSecret) {
    return false;
  }
  const payload = Buffer.isBuffer(rawBody) ? rawBody : Buffer.from(String(rawBody), 'utf8');
  const expected = crypto.createHmac('sha256', webhookSecret).update(payload).digest('hex');
  return timingSafeHexEquals(expected, signature);
}

export async function razorpayApiRequest(
  path,
  { method = 'GET', body = null, headers = {}, keyId, keySecret, fetchImpl = fetch } = {},
) {
  if (!keyId || !keySecret) {
    throw new Error('Razorpay server credentials are not configured.');
  }
  const authToken = Buffer.from(`${keyId}:${keySecret}`, 'utf8').toString('base64');
  const res = await fetchImpl(`${RAZORPAY_API_BASE}${path}`, {
    method,
    headers: {
      Authorization: `Basic ${authToken}`,
      'Content-Type': 'application/json',
      ...headers,
    },
    body: body ? JSON.stringify(body) : undefined,
  });

  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg =
      json?.error?.description || json?.error?.code || `Razorpay API error (${res.status})`;
    const err = new Error(msg);
    err.statusCode = res.status;
    err.providerCode = json?.error?.code || '';
    throw err;
  }
  return json;
}

export function createRazorpayOrder(payload, creds) {
  return razorpayApiRequest('/orders', {
    method: 'POST',
    body: payload,
    ...creds,
  });
}

export function fetchRazorpayPayment(paymentId, creds) {
  return razorpayApiRequest(`/payments/${encodeURIComponent(paymentId)}`, {
    method: 'GET',
    ...creds,
  });
}

export function fetchRazorpayOrderPayments(razorpayOrderId, creds) {
  return razorpayApiRequest(`/orders/${encodeURIComponent(razorpayOrderId)}/payments`, {
    method: 'GET',
    ...creds,
  });
}

export function createRazorpayRefund(paymentId, payload, creds) {
  return razorpayApiRequest(`/payments/${encodeURIComponent(paymentId)}/refund`, {
    method: 'POST',
    body: payload,
    ...creds,
  });
}

export function fetchRazorpayRefund(refundId, creds) {
  return razorpayApiRequest(`/refunds/${encodeURIComponent(refundId)}`, {
    method: 'GET',
    ...creds,
  });
}
