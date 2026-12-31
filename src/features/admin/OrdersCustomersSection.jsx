import { useState } from 'react';
import { EmptyState, PanelCard, StatusBadge } from '../../components/AdminUI';
import { formatINR } from '../../lib/money';
import { hasPermission, ORDER_STATUS_TRANSITIONS, PAYMENT_STATUS_LABELS } from '../../lib/rbac';
import { adminService } from '../../services/adminService';
import { InvoicePrintModal } from '../storefront/components/InvoicePrintModal';

export function OrdersCustomersSection({
  actor,
  orders,
  customers,
  supportNotes,
  onRefresh,
  onFeedback,
}) {
  const canWriteOrders = hasPermission(actor, 'orders:write');
  const canConfirmCod = canWriteOrders || hasPermission(actor, 'payments:reconcile');
  const canManageShipments = hasPermission(actor, 'shipping:manage_shipments') || canWriteOrders;
  const canReadInvoices = hasPermission(actor, 'invoices:read');
  const canWriteCustomers = hasPermission(actor, 'customers:write');
  const [busy, setBusy] = useState(false);

  const [activeInvoiceOrder, setActiveInvoiceOrder] = useState(null);
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  const [shipmentOrderId, setShipmentOrderId] = useState(null);
  const [shipCourier, setShipCourier] = useState('');
  const [shipTracking, setShipTracking] = useState('');
  const [shipUrl, setShipUrl] = useState('');
  const [shipStatus, setShipStatus] = useState('dispatched');
  const [shipInsured, setShipInsured] = useState(true);
  const [shipSignature, setShipSignature] = useState(true);

  const [noteEmail, setNoteEmail] = useState('');
  const [noteBody, setNoteBody] = useState('');

  const handleTransition = async (orderId, toStatus) => {
    setBusy(true);
    try {
      await adminService.transitionOrderStatus(orderId, toStatus, `Updated to ${toStatus}`);
      onFeedback('success', `Order transitioned to ${toStatus}.`);
      await onRefresh();
    } catch (err) {
      onFeedback('error', err instanceof Error ? err.message : 'Order transition failed');
    } finally {
      setBusy(false);
    }
  };

  const handleIssueInvoice = async (orderId) => {
    setBusy(true);
    try {
      const res = await adminService.issueOrderInvoice(orderId);
      onFeedback('success', `Invoice ${res.invoice?.invoice_number || ''} issued.`);
      await onRefresh();
    } catch (err) {
      onFeedback('error', err instanceof Error ? err.message : 'Unable to issue invoice.');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmCod = async (order) => {
    setBusy(true);
    try {
      await adminService.confirmCodCollection(order.id, order.total_minor);
      onFeedback('success', `COD collection recorded as paid for ${order.order_number}.`);
      await onRefresh();
    } catch (err) {
      onFeedback('error', err instanceof Error ? err.message : 'Unable to confirm COD collection.');
    } finally {
      setBusy(false);
    }
  };

  const openShipmentEditor = (order) => {
    const existing = Array.isArray(order.shipments) ? order.shipments[0] : order.shipments;
    setShipmentOrderId(order.id);
    setShipCourier(
      existing?.courier_partner || order.shipping_method_snapshot?.courier_partner || '',
    );
    setShipTracking(existing?.tracking_number || '');
    setShipUrl(existing?.tracking_url || '');
    setShipStatus(existing?.status || 'dispatched');
    setShipInsured(existing?.is_insured ?? true);
    setShipSignature(existing?.requires_signature ?? true);
  };

  const handleSaveShipment = async (e) => {
    e.preventDefault();
    if (!shipmentOrderId) return;
    setBusy(true);
    try {
      await adminService.saveShipment(actor, {
        order_id: shipmentOrderId,
        courier_partner: shipCourier.trim(),
        tracking_number: shipTracking.trim(),
        tracking_url: shipUrl.trim(),
        status: shipStatus,
        is_insured: shipInsured,
        requires_signature: shipSignature,
      });
      setShipmentOrderId(null);
      onFeedback('success', 'Shipment record saved.');
      await onRefresh();
    } catch (err) {
      onFeedback('error', err instanceof Error ? err.message : 'Failed to save shipment.');
    } finally {
      setBusy(false);
    }
  };

  const handleAddSupportNote = async (e) => {
    e.preventDefault();
    if (!noteEmail.trim() || noteBody.trim().length < 3) {
      onFeedback('error', 'Enter customer email and a support note.');
      return;
    }
    setBusy(true);
    try {
      await adminService.createSupportNote(actor, {
        customer_email: noteEmail.trim(),
        note: noteBody.trim(),
      });
      setNoteEmail('');
      setNoteBody('');
      onFeedback('success', 'Support note saved.');
      await onRefresh();
    } catch (err) {
      onFeedback('error', err instanceof Error ? err.message : 'Failed to save support note');
    } finally {
      setBusy(false);
    }
  };

  const modalInvoice = activeInvoiceOrder
    ? Array.isArray(activeInvoiceOrder.invoices)
      ? activeInvoiceOrder.invoices[0]
      : activeInvoiceOrder.invoices
    : null;

  return (
    <div className="grid gap-6">
      <PanelCard title="Orders, Invoices & Fulfilment" eyebrow="Immutable Snapshots">
        {orders.length === 0 ? (
          <EmptyState
            title="No orders recorded yet"
            description="Customer orders appear here with immutable pricing, GST, invoice, and shipment snapshots."
          />
        ) : (
          <div className="grid gap-4">
            {orders.map((order) => {
              const nextAllowed = ORDER_STATUS_TRANSITIONS[order.status] ?? [];
              const invoice = Array.isArray(order.invoices) ? order.invoices[0] : order.invoices;
              const shipment = Array.isArray(order.shipments)
                ? order.shipments[0]
                : order.shipments;
              const canIssue =
                !invoice || invoice.status !== 'issued'
                  ? ['paid', 'authorized', 'cod_pending'].includes(order.payment_status)
                  : false;

              return (
                <article
                  key={order.id}
                  className="grid gap-3 rounded-lg border border-border-subtle bg-surface-page p-4 text-xs"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <strong className="text-sm">{order.order_number}</strong>
                        <StatusBadge label={order.status} tone="accent" />
                        <StatusBadge
                          label={
                            PAYMENT_STATUS_LABELS[order.payment_status] || order.payment_status
                          }
                          tone={order.payment_status === 'paid' ? 'success' : 'neutral'}
                        />
                        {invoice?.status === 'issued' && (
                          <StatusBadge
                            label={`Invoice: ${invoice.invoice_number}`}
                            tone="success"
                          />
                        )}
                      </div>
                      <p className="mt-1 text-text-secondary">
                        {order.customer_name} ({order.customer_email}) · Method:{' '}
                        {String(order.payment_method || 'razorpay').toUpperCase()} · GST:{' '}
                        {formatINR(order.tax_total_minor)} · Shipping:{' '}
                        {formatINR(order.shipping_minor)}
                      </p>
                      {shipment && (
                        <p className="mt-1 text-text-secondary">
                          Shipment: <strong>{shipment.status}</strong>
                          {shipment.courier_partner ? ` · ${shipment.courier_partner}` : ''}
                          {shipment.tracking_number ? ` · #${shipment.tracking_number}` : ''}
                        </p>
                      )}
                    </div>
                    <strong className="text-sm">{formatINR(order.total_minor)}</strong>
                  </div>

                  {order.order_items?.length > 0 && (
                    <div className="border-t border-border-subtle pt-2 text-text-secondary">
                      {order.order_items.map((item) => (
                        <p key={item.id}>
                          {item.quantity} × {item.product_title_snapshot} ({item.sku_snapshot}) —{' '}
                          {formatINR(item.line_total_minor)}
                        </p>
                      ))}
                    </div>
                  )}

                  <div className="flex flex-wrap gap-2">
                    {canWriteOrders &&
                      nextAllowed.map((next) => (
                        <button
                          key={next}
                          type="button"
                          disabled={busy}
                          onClick={() => void handleTransition(order.id, next)}
                          className="cursor-pointer rounded-full border border-taupe-400 px-3 py-1 font-semibold hover:bg-surface-card"
                        >
                          Move to {next.replace('_', ' ')}
                        </button>
                      ))}

                    {canReadInvoices && invoice?.status === 'issued' && (
                      <>
                        <button
                          type="button"
                          onClick={() => setActiveInvoiceOrder(order)}
                          className="cursor-pointer rounded-full border border-olive-700 px-3 py-1 font-semibold text-olive-700"
                        >
                          View / Print Invoice
                        </button>
                        <button
                          type="button"
                          disabled={downloadingPdf}
                          onClick={() => {
                            setDownloadingPdf(true);
                            void adminService
                              .downloadInvoicePdf(order.id, invoice.invoice_number)
                              .catch((err) => onFeedback('error', err.message))
                              .finally(() => setDownloadingPdf(false));
                          }}
                          className="cursor-pointer rounded-full bg-olive-700 px-3 py-1 font-semibold text-ivory-50"
                        >
                          Download PDF
                        </button>
                      </>
                    )}

                    {(canReadInvoices || canWriteOrders) && canIssue && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleIssueInvoice(order.id)}
                        className="cursor-pointer rounded-full border border-champagne-500 px-3 py-1 font-semibold"
                      >
                        Issue Invoice
                      </button>
                    )}

                    {canConfirmCod &&
                      order.payment_method === 'cod' &&
                      order.payment_status === 'cod_pending' && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleConfirmCod(order)}
                          className="cursor-pointer rounded-full bg-olive-700 px-3 py-1 font-semibold text-ivory-50"
                        >
                          Confirm COD Collected
                        </button>
                      )}

                    {canManageShipments && (
                      <button
                        type="button"
                        onClick={() => openShipmentEditor(order)}
                        className="cursor-pointer rounded-full border border-taupe-400 px-3 py-1 font-semibold"
                      >
                        {shipment ? 'Update Shipment' : 'Add Shipment'}
                      </button>
                    )}
                  </div>

                  {shipmentOrderId === order.id && (
                    <form
                      onSubmit={handleSaveShipment}
                      className="grid gap-2 border-t border-border-subtle pt-3 sm:grid-cols-3"
                    >
                      <input
                        value={shipCourier}
                        onChange={(e) => setShipCourier(e.target.value)}
                        placeholder="Courier Partner"
                        className="rounded border border-sand-300 bg-surface-card px-3 py-1.5"
                      />
                      <input
                        value={shipTracking}
                        onChange={(e) => setShipTracking(e.target.value)}
                        placeholder="Tracking Number"
                        className="rounded border border-sand-300 bg-surface-card px-3 py-1.5"
                      />
                      <select
                        value={shipStatus}
                        onChange={(e) => setShipStatus(e.target.value)}
                        className="rounded border border-sand-300 bg-surface-card px-3 py-1.5"
                      >
                        <option value="pending">Pending</option>
                        <option value="dispatched">Dispatched</option>
                        <option value="in_transit">In Transit</option>
                        <option value="delivered">Delivered</option>
                        <option value="rto">RTO (Returned)</option>
                        <option value="cancelled">Cancelled</option>
                      </select>
                      <input
                        value={shipUrl}
                        onChange={(e) => setShipUrl(e.target.value)}
                        placeholder="Courier Tracking URL (optional)"
                        className="rounded border border-sand-300 bg-surface-card px-3 py-1.5 sm:col-span-2"
                      />
                      <div className="flex items-center gap-3">
                        <label className="flex items-center gap-1">
                          <input
                            type="checkbox"
                            checked={shipInsured}
                            onChange={(e) => setShipInsured(e.target.checked)}
                          />
                          Insured
                        </label>
                        <label className="flex items-center gap-1">
                          <input
                            type="checkbox"
                            checked={shipSignature}
                            onChange={(e) => setShipSignature(e.target.checked)}
                          />
                          Signature
                        </label>
                      </div>
                      <div className="flex gap-2 sm:col-span-3">
                        <button
                          type="submit"
                          disabled={busy}
                          className="cursor-pointer rounded-full bg-olive-700 px-4 py-1.5 font-semibold text-ivory-50"
                        >
                          Save Shipment
                        </button>
                        <button
                          type="button"
                          onClick={() => setShipmentOrderId(null)}
                          className="cursor-pointer rounded-full border border-border-subtle px-4 py-1.5"
                        >
                          Cancel
                        </button>
                      </div>
                    </form>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </PanelCard>

      {activeInvoiceOrder && modalInvoice && (
        <InvoicePrintModal
          invoice={modalInvoice}
          order={activeInvoiceOrder}
          downloading={downloadingPdf}
          onDownloadPdf={() => {
            setDownloadingPdf(true);
            void adminService
              .downloadInvoicePdf(activeInvoiceOrder.id, modalInvoice.invoice_number)
              .catch((err) => onFeedback('error', err.message))
              .finally(() => setDownloadingPdf(false));
          }}
          onClose={() => setActiveInvoiceOrder(null)}
        />
      )}

      <PanelCard title="Customers & Support Context" eyebrow="CRM">
        <div className="grid gap-6 lg:grid-cols-2">
          <div>
            <h3 className="text-xl">Registered Customers ({customers.length})</h3>
            {customers.length === 0 ? (
              <p className="mt-2 text-xs text-text-secondary">No customer accounts yet.</p>
            ) : (
              <div className="mt-2 grid gap-2 text-xs">
                {customers.map((c) => (
                  <div
                    key={c.id}
                    className="rounded border border-border-subtle bg-surface-page px-3 py-2"
                  >
                    <strong>{c.full_name}</strong> · {c.email}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="grid gap-3">
            <h3 className="text-xl">Support Notes ({supportNotes.length})</h3>
            {supportNotes.map((n) => (
              <div
                key={n.id}
                className="rounded border border-border-subtle bg-surface-page px-3 py-2 text-xs"
              >
                <strong>{n.customer_email}</strong> ({n.status}): {n.note}
              </div>
            ))}
            {canWriteCustomers && (
              <form onSubmit={handleAddSupportNote} className="grid gap-2">
                <input
                  type="email"
                  value={noteEmail}
                  onChange={(e) => setNoteEmail(e.target.value)}
                  placeholder="Customer email"
                  className="rounded border border-sand-300 bg-surface-page px-3 py-2 text-xs"
                />
                <textarea
                  rows={2}
                  value={noteBody}
                  onChange={(e) => setNoteBody(e.target.value)}
                  placeholder="Support context note"
                  className="rounded border border-sand-300 bg-surface-page px-3 py-2 text-xs"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="min-h-[38px] cursor-pointer rounded-full bg-olive-700 px-4 text-xs font-semibold text-ivory-50"
                >
                  Save Support Note
                </button>
              </form>
            )}
          </div>
        </div>
      </PanelCard>
    </div>
  );
}
