import { useState } from 'react';
import { EmptyState, PanelCard, StatusBadge } from '../../components/AdminUI';
import { formatINR } from '../../lib/money';
import { hasPermission, ORDER_STATUS_TRANSITIONS } from '../../lib/rbac';
import { adminService } from '../../services/adminService';

export function OrdersCustomersSection({
  actor,
  orders,
  customers,
  supportNotes,
  onRefresh,
  onFeedback,
}) {
  const canWriteOrders = hasPermission(actor, 'orders:write');
  const canWriteCustomers = hasPermission(actor, 'customers:write');
  const [busy, setBusy] = useState(false);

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

  return (
    <div className="grid gap-6">
      <PanelCard title="Orders & Fulfilment" eyebrow="Immutable Snapshots">
        {orders.length === 0 ? (
          <EmptyState
            title="No orders recorded yet"
            description="Orders placed in later storefront phases will appear here with immutable price & tax snapshots."
          />
        ) : (
          <div className="grid gap-4">
            {orders.map((order) => {
              const nextAllowed = ORDER_STATUS_TRANSITIONS[order.status] ?? [];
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
                        <StatusBadge label={`Payment: ${order.payment_status}`} />
                      </div>
                      <p className="mt-1 text-text-secondary">
                        {order.customer_name} ({order.customer_email})
                      </p>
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

                  {canWriteOrders && nextAllowed.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {nextAllowed.map((next) => (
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
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </PanelCard>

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
