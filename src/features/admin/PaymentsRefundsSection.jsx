import { useMemo, useState } from 'react';
import { EmptyState, PanelCard, StatusBadge } from '../../components/AdminUI';
import { formatINR, toMinorUnits } from '../../lib/money';
import { hasPermission, PAYMENT_STATUS_LABELS } from '../../lib/rbac';
import { adminService } from '../../services/adminService';

const PAGE_SIZE = 10;

export function PaymentsRefundsSection({
  actor,
  payments = [],
  orders = [],
  webhookEvents = [],
  onRefresh,
  onFeedback,
}) {
  const canReconcile = hasPermission(actor, 'payments:reconcile');
  const canConfirmCod = canReconcile || hasPermission(actor, 'orders:write');
  const canRefund = hasPermission(actor, 'refunds:write');

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [selectedOrderId, setSelectedOrderId] = useState(null);
  const [busy, setBusy] = useState(false);

  // Refund form state
  const [refundInr, setRefundInr] = useState('');
  const [refundReason, setRefundReason] = useState('');
  const [refundReference, setRefundReference] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return payments.filter((pa) => {
      if (statusFilter !== 'all' && pa.status !== statusFilter) return false;
      if (!q) return true;
      const haystack = [
        pa.id,
        pa.razorpay_order_id,
        pa.razorpay_payment_id,
        pa.order?.order_number,
        pa.order?.customer_name,
        pa.order?.customer_email,
        pa.payment_method_detail,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [payments, search, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedRows = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const selectedOrder =
    orders.find((o) => o.id === selectedOrderId) ||
    payments.find((p) => p.order?.id === selectedOrderId)?.order ||
    null;

  const handleReconcile = async (orderId) => {
    setBusy(true);
    try {
      const res = await adminService.reconcileOrderPayment(orderId);
      onFeedback(
        'success',
        res.foundCaptured
          ? 'Reconciliation found a captured Razorpay payment and updated the order.'
          : 'Reconciliation checked Razorpay API; database is up to date.',
      );
      await onRefresh();
    } catch (err) {
      onFeedback('error', err instanceof Error ? err.message : 'Reconciliation failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmCod = async (order) => {
    setBusy(true);
    try {
      await adminService.confirmCodCollection(order.id, order.total_minor);
      onFeedback('success', `COD collection confirmed for ${order.order_number}.`);
      await onRefresh();
    } catch (err) {
      onFeedback('error', err instanceof Error ? err.message : 'COD collection failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleInitiateRefund = async (e) => {
    e.preventDefault();
    if (!selectedOrder) return;
    let amountMinor = 0;
    try {
      amountMinor = toMinorUnits(refundInr);
    } catch {
      onFeedback('error', 'Enter a valid positive INR refund amount.');
      return;
    }
    if (amountMinor <= 0) {
      onFeedback('error', 'Refund amount must be greater than zero.');
      return;
    }
    setBusy(true);
    try {
      await adminService.createRefund({
        orderId: selectedOrder.id,
        amountMinor,
        reason: refundReason.trim() || 'Admin initiated refund',
        reference: refundReference.trim(),
        idempotencyKey: `adm-${selectedOrder.id}-${Date.now()}`,
      });
      setRefundInr('');
      setRefundReason('');
      setRefundReference('');
      onFeedback('success', `Refund request recorded for ${selectedOrder.order_number}.`);
      await onRefresh();
    } catch (err) {
      onFeedback('error', err instanceof Error ? err.message : 'Refund failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid gap-6">
      <PanelCard title="Payments & Transaction Ledger" eyebrow="Razorpay & COD Reconciliation">
        <div className="mb-4 flex flex-wrap gap-3 text-xs">
          <input
            aria-label="Search payments"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search order #, customer, Razorpay order or payment ID..."
            className="min-w-[240px] flex-1 rounded border border-sand-300 bg-surface-page px-3 py-2"
          />
          <select
            aria-label="Filter payment status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="rounded border border-sand-300 bg-surface-page px-3 py-2"
          >
            <option value="all">All Statuses</option>
            <option value="created">Initiated</option>
            <option value="authorized">Authorized</option>
            <option value="paid">Paid</option>
            <option value="cod_pending">COD Pending</option>
            <option value="failed">Failed</option>
            <option value="cancelled">Cancelled</option>
            <option value="refund_pending">Refund Pending</option>
            <option value="partially_refunded">Partially Refunded</option>
            <option value="refunded">Refunded</option>
          </select>
        </div>

        {pagedRows.length === 0 ? (
          <EmptyState
            title="No payment transactions found"
            description="Payment attempts created via Razorpay Checkout or COD appear here automatically."
          />
        ) : (
          <div className="grid gap-3">
            {pagedRows.map((pa) => {
              const order = pa.order;
              const orderRefunds = order?.payment_refunds ?? [];
              const refundedTotal = orderRefunds
                .filter((r) => r.status === 'processed')
                .reduce((s, r) => s + Number(r.amount_minor || 0), 0);

              return (
                <article
                  key={pa.id}
                  className="grid gap-2 rounded-lg border border-border-subtle bg-surface-page p-4 text-xs"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <strong className="text-sm">{order?.order_number || pa.order_id}</strong>
                        <StatusBadge
                          label={PAYMENT_STATUS_LABELS[pa.status] || pa.status}
                          tone={
                            pa.status === 'paid'
                              ? 'success'
                              : pa.status === 'failed'
                                ? 'error'
                                : 'accent'
                          }
                        />
                        {order?.status && <StatusBadge label={`Order: ${order.status}`} />}
                      </div>
                      <p className="mt-1 text-text-secondary">
                        Customer: {order?.customer_name || 'N/A'} ({order?.customer_email || 'N/A'})
                        · Attempt #{pa.attempt_number} ({pa.provider.toUpperCase()}
                        {pa.payment_method_detail ? ` / ${pa.payment_method_detail}` : ''})
                      </p>
                      <p className="mt-0.5 text-[11px] text-text-muted">
                        RZP Order: {pa.razorpay_order_id || '—'} · RZP Payment:{' '}
                        {pa.razorpay_payment_id || '—'} · Created{' '}
                        {new Date(pa.created_at).toLocaleString()}
                        {pa.confirmed_at
                          ? ` · Confirmed ${new Date(pa.confirmed_at).toLocaleString()}`
                          : ''}
                      </p>
                      {pa.failure_reason && (
                        <p className="mt-1 text-error">Failure: {pa.failure_reason}</p>
                      )}
                    </div>

                    <div className="text-right">
                      <strong className="text-sm">{formatINR(pa.amount_minor)}</strong>
                      {refundedTotal > 0 && (
                        <p className="text-[11px] text-text-secondary">
                          Refunded: {formatINR(refundedTotal)}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2 pt-1">
                    {order && (
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedOrderId(selectedOrderId === order.id ? null : order.id)
                        }
                        className="cursor-pointer rounded-full border border-taupe-400 px-3 py-1 font-semibold"
                      >
                        {selectedOrderId === order.id ? 'Close Details' : 'Details & Refunds'}
                      </button>
                    )}
                    {canReconcile && order && pa.provider === 'razorpay' && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleReconcile(order.id)}
                        className="cursor-pointer rounded-full border border-olive-700 px-3 py-1 font-semibold text-olive-700"
                      >
                        Reconcile Razorpay
                      </button>
                    )}
                    {canConfirmCod &&
                      order?.payment_method === 'cod' &&
                      order?.payment_status === 'cod_pending' && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleConfirmCod(order)}
                          className="cursor-pointer rounded-full bg-olive-700 px-3 py-1 font-semibold text-ivory-50"
                        >
                          Confirm COD Collected
                        </button>
                      )}
                  </div>
                </article>
              );
            })}

            {totalPages > 1 && (
              <div className="flex items-center justify-between pt-2 text-xs">
                <span>
                  Page {safePage} of {totalPages} ({filtered.length} records)
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={safePage <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="cursor-pointer rounded border border-sand-300 px-3 py-1 disabled:opacity-45"
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    disabled={safePage >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="cursor-pointer rounded border border-sand-300 px-3 py-1 disabled:opacity-45"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </PanelCard>

      {selectedOrder && (
        <PanelCard
          title={`Order ${selectedOrder.order_number} — Refund & Transaction Detail`}
          eyebrow="Secure Refund Ledger"
        >
          <div className="grid gap-4 text-xs">
            <div className="flex flex-wrap gap-6">
              <span>
                <strong>Paid:</strong> {formatINR(selectedOrder.amount_paid_minor)}
              </span>
              <span>
                <strong>Refunded:</strong> {formatINR(selectedOrder.amount_refunded_minor)}
              </span>
              <span>
                <strong>Eligible Remaining:</strong>{' '}
                {formatINR(
                  Math.max(
                    0,
                    Number(selectedOrder.amount_paid_minor || 0) -
                      Number(selectedOrder.amount_refunded_minor || 0),
                  ),
                )}
              </span>
            </div>

            {selectedOrder.payment_refunds?.length > 0 && (
              <div className="grid gap-2">
                <p className="font-semibold">Refund History</p>
                {selectedOrder.payment_refunds.map((ref) => (
                  <div
                    key={ref.id}
                    className="flex flex-wrap justify-between gap-2 rounded border border-border-subtle bg-surface-page p-2.5"
                  >
                    <span>
                      <strong>{formatINR(ref.amount_minor)}</strong> · {ref.status}
                      {ref.razorpay_refund_id ? ` · ID: ${ref.razorpay_refund_id}` : ''}
                      {ref.reason ? ` · ${ref.reason}` : ''}
                      {ref.provider_error ? ` · Error: ${ref.provider_error}` : ''}
                    </span>
                    <span className="text-text-secondary">
                      {new Date(ref.created_at).toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {canRefund &&
              ['paid', 'partially_refunded', 'refund_pending'].includes(
                selectedOrder.payment_status,
              ) && (
                <form
                  onSubmit={handleInitiateRefund}
                  className="grid gap-3 border-t border-border-subtle pt-4 sm:grid-cols-4 sm:items-end"
                >
                  <label className="grid gap-1 font-medium">
                    Refund Amount (INR)
                    <input
                      type="number"
                      step="0.01"
                      value={refundInr}
                      onChange={(e) => setRefundInr(e.target.value)}
                      placeholder="e.g. 5000"
                      className="rounded border border-sand-300 bg-surface-page px-3 py-2"
                    />
                  </label>
                  <label className="grid gap-1 font-medium">
                    Reason
                    <input
                      value={refundReason}
                      onChange={(e) => setRefundReason(e.target.value)}
                      placeholder="Customer return / cancellation"
                      className="rounded border border-sand-300 bg-surface-page px-3 py-2"
                    />
                  </label>
                  <label className="grid gap-1 font-medium">
                    Internal Reference
                    <input
                      value={refundReference}
                      onChange={(e) => setRefundReference(e.target.value)}
                      placeholder="Ticket / RMA #"
                      className="rounded border border-sand-300 bg-surface-page px-3 py-2"
                    />
                  </label>
                  <button
                    type="submit"
                    disabled={busy}
                    className="min-h-[38px] cursor-pointer rounded-full bg-brown-800 px-5 font-semibold text-ivory-50 hover:bg-olive-800 disabled:opacity-55"
                  >
                    Initiate Refund
                  </button>
                </form>
              )}
          </div>
        </PanelCard>
      )}

      {canReconcile && (
        <PanelCard title="Recent Razorpay Webhook Events" eyebrow="Idempotent Event Log">
          {webhookEvents.length === 0 ? (
            <EmptyState
              title="No webhook events received yet"
              description="Configure Razorpay Dashboard webhooks pointing to /api/webhooks/razorpay."
            />
          ) : (
            <div className="grid gap-2 text-xs">
              {webhookEvents.map((ev) => (
                <div
                  key={ev.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded border border-border-subtle bg-surface-page p-2.5"
                >
                  <span>
                    <strong>{ev.event_type}</strong> · {ev.provider_event_id}
                    {ev.razorpay_payment_id ? ` · ${ev.razorpay_payment_id}` : ''}
                    {ev.processing_error ? ` · Error: ${ev.processing_error}` : ''}
                  </span>
                  <StatusBadge
                    label={ev.processing_status}
                    tone={
                      ev.processing_status === 'processed'
                        ? 'success'
                        : ev.processing_status === 'failed'
                          ? 'error'
                          : 'accent'
                    }
                  />
                </div>
              ))}
            </div>
          )}
        </PanelCard>
      )}
    </div>
  );
}
