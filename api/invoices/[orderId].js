import { applyCors, sendError } from '../_lib/http.js';
import { generateInvoicePdfBytes } from '../_lib/invoicePdf.js';
import { authenticateRequest, getSupabaseAdmin } from '../_lib/supabaseAdmin.js';

export async function handleGetInvoicePdf({ adminClient, actor, orderId }) {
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

  const isOwner = orderRow.customer_id === actor.user.id;
  const isAuthorizedStaff =
    actor.user.role !== 'customer' && actor.permissions.includes('invoices:read');

  if (!isOwner && !isAuthorizedStaff) {
    const err = new Error('You do not have permission to access this invoice.');
    err.statusCode = 403;
    throw err;
  }

  const { data: invoice } = await adminClient
    .from('invoices')
    .select('*')
    .eq('order_id', orderId)
    .maybeSingle();

  if (!invoice || invoice.status !== 'issued') {
    const err = new Error('Invoice has not been issued for this order yet.');
    err.statusCode = 404;
    throw err;
  }

  const pdfBytes = await generateInvoicePdfBytes({ invoice, order: orderRow });
  return {
    pdfBytes,
    filename: `${invoice.invoice_number.replace(/[^A-Za-z0-9_-]/g, '-')}.pdf`,
  };
}

export default async function handler(req, res) {
  if (applyCors(req, res)) return;
  if (req.method !== 'GET') {
    return sendError(res, 405, 'Method not allowed');
  }

  try {
    const adminClient = getSupabaseAdmin();
    const actor = await authenticateRequest(req, adminClient);
    const orderId = String(req.query?.orderId || '').trim();
    const disposition = req.query?.inline === '1' ? 'inline' : 'attachment';

    const { pdfBytes, filename } = await handleGetInvoicePdf({ adminClient, actor, orderId });
    res.status(200);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `${disposition}; filename="${filename}"`);
    res.setHeader('Cache-Control', 'private, no-store');
    res.end(Buffer.from(pdfBytes));
  } catch (err) {
    return sendError(
      res,
      err.statusCode || 500,
      err instanceof Error ? err.message : 'Unable to generate invoice PDF.',
    );
  }
}
