import { getCanonicalAppUrl } from '../../src/lib/appUrl.js';
import { getEmailProviderConfig } from '../_lib/email.js';
import { applyCors, sendError, sendJson } from '../_lib/http.js';
import { getRazorpayServerConfig } from '../_lib/razorpay.js';
import { getSupabaseAdmin, requireStaffPermission } from '../_lib/supabaseAdmin.js';

export default async function handler(req, res) {
  if (applyCors(req, res)) return;
  if (req.method !== 'GET') {
    return sendError(res, 405, 'Method not allowed');
  }

  try {
    const adminClient = getSupabaseAdmin();
    await requireStaffPermission(req, adminClient, 'settings:write');

    const rzp = getRazorpayServerConfig();
    const email = getEmailProviderConfig();

    return sendJson(res, 200, {
      canonicalAppUrl: getCanonicalAppUrl(process.env) || null,
      razorpayKeyIdPrefix: rzp.keyId ? `${rzp.keyId.slice(0, 12)}...` : null,
      razorpayKeyConfigured: Boolean(rzp.keyId),
      razorpaySecretConfigured: Boolean(rzp.keySecret),
      razorpayWebhookConfigured: Boolean(rzp.webhookSecret),
      emailProvider: email.provider,
      emailProviderConfigured: email.isConfigured,
      supabaseServiceRoleConfigured: Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY),
    });
  } catch (err) {
    return sendError(
      res,
      err.statusCode || 500,
      err instanceof Error ? err.message : 'Unable to read environment status.',
    );
  }
}
