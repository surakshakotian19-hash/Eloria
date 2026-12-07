import { formatINR } from '../../../lib/money';

/**
 * Shared printable Tax Invoice view rendering strictly from stored immutable invoice snapshots.
 */
export function InvoicePrintModal({ invoice, order, onClose, onDownloadPdf, downloading = false }) {
  if (!invoice) return null;

  const seller = invoice.seller_legal_snapshot || {};
  const buyer = invoice.buyer_snapshot || {};
  const shipAddr = buyer.shipping_address || order?.shipping_address_snapshot || {};
  const items = Array.isArray(invoice.line_items_snapshot) ? invoice.line_items_snapshot : [];
  const taxSummary = invoice.tax_summary_snapshot || invoice.tax_snapshot || {};

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Invoice ${invoice.invoice_number}`}
      className="fixed inset-0 z-50 flex items-center justify-center bg-brown-900/55 p-4"
    >
      <div className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-xl border border-border-subtle bg-surface-card p-6 text-xs shadow-soft sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle pb-4 print:hidden">
          <p className="eyebrow">Tax Invoice Snapshot</p>
          <div className="flex flex-wrap gap-2">
            {onDownloadPdf && (
              <button
                type="button"
                disabled={downloading}
                onClick={onDownloadPdf}
                className="cursor-pointer rounded-full bg-olive-700 px-4 py-1.5 font-semibold text-ivory-50 hover:bg-olive-800 disabled:opacity-55"
              >
                {downloading ? 'Preparing PDF...' : 'Download PDF'}
              </button>
            )}
            <button
              type="button"
              onClick={() => window.print()}
              className="cursor-pointer rounded-full border border-taupe-400 px-4 py-1.5 font-semibold"
            >
              Print
            </button>
            <button
              type="button"
              onClick={onClose}
              className="cursor-pointer rounded-full border border-border-subtle px-4 py-1.5"
            >
              Close
            </button>
          </div>
        </div>

        <div className="mt-5 grid gap-6">
          <div className="flex flex-wrap justify-between gap-4">
            <div>
              <p className="font-display text-3xl tracking-[0.18em]">
                {seller.brand_name || 'ELORIA'}
              </p>
              <p className="mt-1 font-semibold">
                {seller.legal_name || 'Legal Entity Pending Confirmation'}
              </p>
              <p className="text-text-secondary">
                {seller.registered_address || 'Registered address pending'}
              </p>
              {seller.registered_state && (
                <p className="text-text-secondary">State: {seller.registered_state}</p>
              )}
              <p className="text-text-secondary">
                GSTIN: {seller.gstin || 'Unregistered / Pending'}
              </p>
            </div>
            <div className="text-left sm:text-right">
              <h2 className="text-2xl">TAX INVOICE</h2>
              <p className="mt-1 font-semibold">{invoice.invoice_number}</p>
              <p className="text-text-secondary">
                Date:{' '}
                {new Date(
                  invoice.invoice_date || invoice.issued_at || invoice.created_at,
                ).toLocaleDateString('en-IN')}
              </p>
              <p className="text-text-secondary">Order: {order?.order_number}</p>
              {invoice.payment_method && (
                <p className="text-text-secondary">
                  Payment: {invoice.payment_method.toUpperCase()}
                  {invoice.payment_reference ? ` · ${invoice.payment_reference}` : ''}
                </p>
              )}
            </div>
          </div>

          <div className="rounded border border-border-subtle bg-surface-page p-4">
            <p className="eyebrow">Bill To / Ship To</p>
            <p className="mt-1 font-semibold">
              {buyer.customer_name || shipAddr.recipient_name || order?.customer_name}
            </p>
            <p className="text-text-secondary">{buyer.customer_email || order?.customer_email}</p>
            <p className="text-text-secondary">
              {[shipAddr.line1, shipAddr.line2, shipAddr.city, shipAddr.state, shipAddr.postal_code]
                .filter(Boolean)
                .join(', ')}
            </p>
            {buyer.place_of_supply_state && (
              <p className="mt-1 text-text-secondary">
                Place of Supply: {buyer.place_of_supply_state} ({buyer.gst_supply_type})
              </p>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-border-subtle text-text-secondary">
                  <th className="py-2 pr-2">Item & SKU</th>
                  <th className="py-2 pr-2">HSN</th>
                  <th className="py-2 pr-2">Qty</th>
                  <th className="py-2 pr-2">Taxable</th>
                  <th className="py-2 pr-2">GST</th>
                  <th className="py-2 text-right">Total</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item, idx) => {
                  const taxMinor =
                    Number(item.cgst_minor || 0) +
                    Number(item.sgst_minor || 0) +
                    Number(item.igst_minor || 0);
                  return (
                    <tr key={item.variant_id || idx} className="border-b border-border-subtle/60">
                      <td className="py-2 pr-2">
                        <strong>{item.title}</strong>
                        <br />
                        <span className="text-text-secondary">
                          {item.sku} · {item.variant}
                        </span>
                      </td>
                      <td className="py-2 pr-2">{item.hsn_code || '-'}</td>
                      <td className="py-2 pr-2">{item.quantity}</td>
                      <td className="py-2 pr-2">
                        {formatINR(item.taxable_value_minor ?? item.line_total_minor)}
                      </td>
                      <td className="py-2 pr-2">{formatINR(taxMinor)}</td>
                      <td className="py-2 text-right font-semibold">
                        {formatINR(item.line_total_minor)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="ml-auto grid w-full max-w-xs gap-1.5">
            {order?.discount_minor > 0 && (
              <div className="flex justify-between text-success">
                <span>Discount</span>
                <span>-{formatINR(order.discount_minor)}</span>
              </div>
            )}
            {taxSummary.cgst_total_minor > 0 && (
              <div className="flex justify-between text-text-secondary">
                <span>CGST</span>
                <span>{formatINR(taxSummary.cgst_total_minor)}</span>
              </div>
            )}
            {taxSummary.sgst_total_minor > 0 && (
              <div className="flex justify-between text-text-secondary">
                <span>SGST</span>
                <span>{formatINR(taxSummary.sgst_total_minor)}</span>
              </div>
            )}
            {taxSummary.igst_total_minor > 0 && (
              <div className="flex justify-between text-text-secondary">
                <span>IGST</span>
                <span>{formatINR(taxSummary.igst_total_minor)}</span>
              </div>
            )}
            <div className="flex justify-between text-text-secondary">
              <span>Shipping</span>
              <span>{formatINR(invoice.shipping_minor ?? order?.shipping_minor ?? 0)}</span>
            </div>
            <div className="flex justify-between border-t border-border-subtle pt-2 text-sm font-semibold">
              <span>Grand Total</span>
              <span>{formatINR(invoice.total_minor)}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
