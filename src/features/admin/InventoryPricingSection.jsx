import { useState } from 'react';
import { EmptyState, PanelCard, StatusBadge } from '../../components/AdminUI';
import { calculateDiscountPercent, formatINR, toMajorString, toMinorUnits } from '../../lib/money';
import { hasPermission } from '../../lib/rbac';
import { validateVariantPricing } from '../../lib/validators';
import { adminService } from '../../services/adminService';

export function InventoryPricingSection({
  actor,
  products,
  suppliers,
  movements,
  onRefresh,
  onFeedback,
}) {
  const canWriteInv = hasPermission(actor, 'inventory:write');
  const canWritePricing = hasPermission(actor, 'pricing:write');

  const variants = products.flatMap((p) =>
    (p.product_variants ?? []).map((v) => {
      const inv = Array.isArray(v.inventory_items) ? v.inventory_items[0] : v.inventory_items;
      return { ...v, productTitle: p.title, inventory: inv };
    }),
  );

  const [selectedVariantId, setSelectedVariantId] = useState(variants[0]?.id ?? '');
  const [delta, setDelta] = useState('1');
  const [reason, setReason] = useState('');
  const [supplierId, setSupplierId] = useState('');
  const [editingPrices, setEditingPrices] = useState({});
  const [busy, setBusy] = useState(false);

  const handleAdjust = async (e) => {
    e.preventDefault();
    const targetId = selectedVariantId || (variants[0]?.id ?? '');
    const deltaNum = Number(delta);
    if (!targetId || !Number.isInteger(deltaNum) || deltaNum === 0 || reason.trim().length < 3) {
      onFeedback('error', 'Select a variant, enter a non-zero integer delta, and enter a reason.');
      return;
    }

    setBusy(true);
    try {
      await adminService.adjustStock({
        variantId: targetId,
        movementType: deltaNum > 0 ? 'restock' : 'adjustment',
        delta: deltaNum,
        reason: reason.trim(),
        supplierId: supplierId || null,
      });
      setReason('');
      onFeedback('success', 'Stock updated atomically and recorded in ledger.');
      await onRefresh();
    } catch (err) {
      onFeedback('error', err instanceof Error ? err.message : 'Stock adjustment failed');
    } finally {
      setBusy(false);
    }
  };

  const handleSavePrice = async (variant) => {
    const draft = editingPrices[variant.id] ?? {
      mrp: toMajorString(variant.mrp_minor),
      sell: toMajorString(variant.selling_price_minor),
    };
    const mrpMinor = toMinorUnits(draft.mrp);
    const sellMinor = toMinorUnits(draft.sell);
    const err = validateVariantPricing(mrpMinor, sellMinor);
    if (err) {
      onFeedback('error', err);
      return;
    }
    setBusy(true);
    try {
      await adminService.updateVariantPricing(actor, variant.id, mrpMinor, sellMinor);
      onFeedback('success', `Updated INR pricing for ${variant.sku}.`);
      await onRefresh();
    } catch (error) {
      onFeedback('error', error instanceof Error ? error.message : 'Pricing update failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid gap-6">
      <PanelCard title="Inventory & Stock Levels" eyebrow="Vault & Fulfilment">
        {variants.length === 0 ? (
          <EmptyState title="No variants available" description="Create a product variant first." />
        ) : (
          <div className="grid gap-4">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {variants.map((v) => {
                const onHand = v.inventory?.quantity_on_hand ?? 0;
                const reserved = v.inventory?.quantity_reserved ?? 0;
                const threshold = v.inventory?.low_stock_threshold ?? 2;
                const isLow = onHand - reserved <= threshold;
                return (
                  <div
                    key={v.id}
                    className="rounded-lg border border-border-subtle bg-surface-page p-4 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <strong>{v.sku}</strong>
                      <StatusBadge
                        label={isLow ? 'Low Stock' : 'In Stock'}
                        tone={isLow ? 'error' : 'success'}
                      />
                    </div>
                    <p className="mt-1 text-text-secondary">{v.productTitle}</p>
                    <p className="mt-2">
                      On Hand: <strong>{onHand}</strong> · Reserved: {reserved} · Threshold:{' '}
                      {threshold}
                    </p>
                  </div>
                );
              })}
            </div>

            {canWriteInv && (
              <form
                onSubmit={handleAdjust}
                className="grid gap-3 rounded-lg border border-border-subtle bg-surface-soft p-4 sm:grid-cols-5 sm:items-end"
              >
                <label className="grid gap-1 text-xs font-medium">
                  Variant SKU
                  <select
                    value={selectedVariantId}
                    onChange={(e) => setSelectedVariantId(e.target.value)}
                    className="rounded border border-sand-300 bg-surface-card px-2.5 py-2 text-xs"
                  >
                    {variants.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.sku} (On hand: {v.inventory?.quantity_on_hand ?? 0})
                      </option>
                    ))}
                  </select>
                </label>
                <label className="grid gap-1 text-xs font-medium">
                  Delta (+/-)
                  <input
                    type="number"
                    value={delta}
                    onChange={(e) => setDelta(e.target.value)}
                    className="rounded border border-sand-300 bg-surface-card px-3 py-2 text-xs"
                  />
                </label>
                <label className="grid gap-1 text-xs font-medium">
                  Supplier (optional)
                  <select
                    value={supplierId}
                    onChange={(e) => setSupplierId(e.target.value)}
                    className="rounded border border-sand-300 bg-surface-card px-2.5 py-2 text-xs"
                  >
                    <option value="">None</option>
                    {suppliers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="grid gap-1 text-xs font-medium">
                  Reason
                  <input
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="Vault audit / restock"
                    className="rounded border border-sand-300 bg-surface-card px-3 py-2 text-xs"
                  />
                </label>
                <button
                  type="submit"
                  disabled={busy}
                  className="min-h-[38px] cursor-pointer rounded-full bg-olive-700 px-4 text-xs font-semibold text-ivory-50"
                >
                  Apply Adjustment
                </button>
              </form>
            )}
          </div>
        )}
      </PanelCard>

      <PanelCard title="Pricing, MRP & Discounts (INR)" eyebrow="Variant Pricing">
        {variants.length === 0 ? (
          <EmptyState title="No variants to price" />
        ) : (
          <div className="grid gap-3">
            {variants.map((v) => {
              const draft = editingPrices[v.id] ?? {
                mrp: toMajorString(v.mrp_minor),
                sell: toMajorString(v.selling_price_minor),
              };
              const pct = calculateDiscountPercent(v.mrp_minor, v.selling_price_minor);
              return (
                <div
                  key={v.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded border border-border-subtle bg-surface-page p-3 text-xs"
                >
                  <div>
                    <strong>{v.sku}</strong> — {v.productTitle}
                    <p className="text-text-secondary">
                      Current MRP {formatINR(v.mrp_minor)} · Selling{' '}
                      {formatINR(v.selling_price_minor)} ({pct}% discount)
                    </p>
                  </div>
                  {canWritePricing && (
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        aria-label={`MRP for ${v.sku}`}
                        type="number"
                        value={draft.mrp}
                        onChange={(e) =>
                          setEditingPrices((prev) => ({
                            ...prev,
                            [v.id]: { ...draft, mrp: e.target.value },
                          }))
                        }
                        className="w-28 rounded border border-sand-300 bg-surface-card px-2 py-1.5"
                      />
                      <input
                        aria-label={`Selling price for ${v.sku}`}
                        type="number"
                        value={draft.sell}
                        onChange={(e) =>
                          setEditingPrices((prev) => ({
                            ...prev,
                            [v.id]: { ...draft, sell: e.target.value },
                          }))
                        }
                        className="w-28 rounded border border-sand-300 bg-surface-card px-2 py-1.5"
                      />
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleSavePrice(v)}
                        className="cursor-pointer rounded-full border border-taupe-400 px-3 py-1.5 font-semibold hover:bg-surface-soft"
                      >
                        Update Price
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </PanelCard>

      <PanelCard title="Stock Movement Ledger" eyebrow="Immutable History">
        {movements.length === 0 ? (
          <EmptyState title="No stock movements recorded yet" />
        ) : (
          <div className="grid gap-2 text-xs">
            {movements.map((m) => (
              <div
                key={m.id}
                className="flex flex-wrap justify-between gap-2 rounded border border-border-subtle bg-surface-page px-3 py-2"
              >
                <span>
                  <strong>{m.variant?.sku ?? m.variant_id}</strong> · {m.movement_type} (
                  {m.delta > 0 ? `+${m.delta}` : m.delta}) — {m.reason}
                </span>
                <span className="text-text-secondary">
                  {m.supplier?.name ? `Supplier: ${m.supplier.name}` : ''}
                </span>
              </div>
            ))}
          </div>
        )}
      </PanelCard>
    </div>
  );
}
