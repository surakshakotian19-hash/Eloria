import { useState } from 'react';
import { EmptyState, PanelCard, StatusBadge } from '../../components/AdminUI';
import { bpsToPercent, formatINR, percentToBps, toMinorUnits } from '../../lib/money';
import { hasPermission } from '../../lib/rbac';
import {
  validateCouponInput,
  validateGstin,
  validateHsnCode,
  validateTaxSplit,
} from '../../lib/validators';
import { adminService } from '../../services/adminService';

export function TaxShippingSection({
  actor,
  taxConfigs,
  shippingSettings,
  coupons,
  onRefresh,
  onFeedback,
}) {
  const canWriteTax = hasPermission(actor, 'tax:write');
  const canWriteShipping = hasPermission(actor, 'shipping:write');
  const canWriteCoupons = hasPermission(actor, 'coupons:write');
  const [busy, setBusy] = useState(false);

  // Tax form
  const [taxName, setTaxName] = useState('');
  const [hsnCode, setHsnCode] = useState('');
  const [taxCategory, setTaxCategory] = useState('fine_jewellery');
  const [pricingMode, setPricingMode] = useState('exclusive');
  const [roundingMode, setRoundingMode] = useState('half_up');
  const [appliesToShipping, setAppliesToShipping] = useState(false);
  const [gstPercent, setGstPercent] = useState('0');
  const [cgstPercent, setCgstPercent] = useState('0');
  const [sgstPercent, setSgstPercent] = useState('0');
  const [igstPercent, setIgstPercent] = useState('0');
  const [gstin, setGstin] = useState('');
  const [isGstRegistered, setIsGstRegistered] = useState(false);

  // Shipping form
  const [shipName, setShipName] = useState('');
  const [courier, setCourier] = useState('');
  const [flatFeeInr, setFlatFeeInr] = useState('0');
  const [freeOverInr, setFreeOverInr] = useState('');
  const [dispatchDays, setDispatchDays] = useState('');
  const [deliveryEtaLabel, setDeliveryEtaLabel] = useState('');
  const [mtoExtraDays, setMtoExtraDays] = useState('0');
  const [codFeeInr, setCodFeeInr] = useState('0');
  const [pincodeRulesJson, setPincodeRulesJson] = useState('');

  // Coupon form
  const [couponCode, setCouponCode] = useState('');
  const [discountType, setDiscountType] = useState('percentage');
  const [discountVal, setDiscountVal] = useState('10');
  const [minOrderInr, setMinOrderInr] = useState('0');

  const handleSaveTax = async (e) => {
    e.preventDefault();
    if (!taxName.trim()) {
      onFeedback('error', 'Tax rule name is required.');
      return;
    }
    const hsnErr = validateHsnCode(hsnCode);
    if (hsnErr) {
      onFeedback('error', hsnErr);
      return;
    }
    const gstinErr = validateGstin(gstin);
    if (gstinErr) {
      onFeedback('error', gstinErr);
      return;
    }

    const gstBps = percentToBps(gstPercent);
    const cgstBps = percentToBps(cgstPercent);
    const sgstBps = percentToBps(sgstPercent);
    const igstBps = percentToBps(igstPercent);
    const err = validateTaxSplit({ gstBps, cgstBps, sgstBps, igstBps });
    if (err) {
      onFeedback('error', err);
      return;
    }

    setBusy(true);
    try {
      await adminService.saveTaxConfig(actor, {
        name: taxName.trim(),
        hsn_sac_code: hsnCode.trim(),
        tax_category: taxCategory.trim() || 'general',
        pricing_mode: pricingMode,
        tax_rounding_mode: roundingMode,
        applies_to_shipping: appliesToShipping,
        gst_rate_bps: gstBps,
        cgst_rate_bps: cgstBps,
        sgst_rate_bps: sgstBps,
        igst_rate_bps: igstBps,
        is_gst_registered: isGstRegistered,
        gstin: gstin.trim().toUpperCase(),
        is_active: false,
        notes:
          'Configured in Admin Panel; verify HSN & rate with qualified tax adviser before activating.',
      });
      setTaxName('');
      setHsnCode('');
      onFeedback('success', 'Tax configuration saved (inactive until approved).');
      await onRefresh();
    } catch (error) {
      onFeedback('error', error instanceof Error ? error.message : 'Failed to save tax rule');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveShipping = async (e) => {
    e.preventDefault();
    if (!shipName.trim()) {
      onFeedback('error', 'Shipping method name is required.');
      return;
    }

    let parsedPincodes = [];
    if (pincodeRulesJson.trim()) {
      try {
        const parsed = JSON.parse(pincodeRulesJson.trim());
        if (!Array.isArray(parsed)) {
          throw new Error('Pincode rules must be a JSON array.');
        }
        parsedPincodes = parsed;
      } catch (jsonErr) {
        onFeedback(
          'error',
          jsonErr instanceof Error ? jsonErr.message : 'Invalid pincode rules JSON.',
        );
        return;
      }
    }

    setBusy(true);
    try {
      await adminService.saveShippingSetting(actor, {
        method_name: shipName.trim(),
        courier_partner: courier.trim(),
        is_insured: true,
        requires_signature: true,
        flat_fee_minor: toMinorUnits(flatFeeInr || 0),
        free_shipping_threshold_minor: freeOverInr ? toMinorUnits(freeOverInr) : null,
        estimated_dispatch_days: dispatchDays ? Number(dispatchDays) : null,
        delivery_eta_label: deliveryEtaLabel.trim(),
        made_to_order_extra_days: Math.max(0, Number(mtoExtraDays || 0)),
        cod_fee_minor: toMinorUnits(codFeeInr || 0),
        pincode_rules: parsedPincodes,
        is_active: false,
      });
      setShipName('');
      setCourier('');
      setDeliveryEtaLabel('');
      setPincodeRulesJson('');
      onFeedback('success', 'Shipping setting saved. Activate when business policy is ready.');
      await onRefresh();
    } catch (error) {
      onFeedback(
        'error',
        error instanceof Error ? error.message : 'Failed to save shipping setting',
      );
    } finally {
      setBusy(false);
    }
  };

  const handleSaveCoupon = async (e) => {
    e.preventDefault();
    const code = couponCode.trim().toUpperCase();
    const value = discountType === 'percentage' ? Number(discountVal) : toMinorUnits(discountVal);
    const err = validateCouponInput({ code, discountType, discountValue: value });
    if (err) {
      onFeedback('error', err);
      return;
    }
    setBusy(true);
    try {
      await adminService.saveCoupon(actor, {
        code,
        discount_type: discountType,
        discount_value: value,
        min_order_minor: toMinorUnits(minOrderInr || 0),
        is_active: true,
      });
      setCouponCode('');
      onFeedback('success', `Coupon ${code} saved.`);
      await onRefresh();
    } catch (error) {
      onFeedback('error', error instanceof Error ? error.message : 'Failed to save coupon');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid gap-6">
      <PanelCard title="GST, CGST, SGST & IGST Configuration" eyebrow="Taxation">
        <div className="mb-4 rounded-md border border-champagne-500 bg-surface-soft p-3 text-xs text-text-secondary">
          <strong>Statutory Guard:</strong> No default GST rates are pre-seeded. Confirm GST
          registration status, HSN codes, inclusive/exclusive pricing mode, and shipping tax rules
          with a tax adviser before activating any rule.
        </div>
        <div className="grid gap-4">
          {taxConfigs.length === 0 ? (
            <EmptyState
              title="No tax configurations added"
              description="Add a GST/CGST/SGST/IGST configuration after tax adviser confirmation."
            />
          ) : (
            <div className="grid gap-2 text-xs">
              {taxConfigs.map((t) => (
                <div
                  key={t.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded border border-border-subtle bg-surface-page px-3 py-2"
                >
                  <span>
                    <strong>{t.name}</strong> (HSN: {t.hsn_sac_code || 'N/A'} ·{' '}
                    {t.pricing_mode || 'exclusive'} · {t.tax_rounding_mode || 'half_up'}) — GST{' '}
                    {bpsToPercent(t.gst_rate_bps)}% (CGST {bpsToPercent(t.cgst_rate_bps)}% + SGST{' '}
                    {bpsToPercent(t.sgst_rate_bps)}% | IGST {bpsToPercent(t.igst_rate_bps)}%)
                    {t.applies_to_shipping ? ' · Taxes shipping' : ''}
                  </span>
                  <div className="flex items-center gap-2">
                    <StatusBadge
                      label={t.is_active ? 'Active' : 'Inactive / Pending'}
                      tone={t.is_active ? 'success' : 'accent'}
                    />
                    {canWriteTax && (
                      <button
                        type="button"
                        onClick={() =>
                          void adminService
                            .saveTaxConfig(actor, { ...t, is_active: !t.is_active })
                            .then(onRefresh)
                        }
                        className="cursor-pointer underline"
                      >
                        {t.is_active ? 'Deactivate' : 'Activate'}
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {canWriteTax && (
            <form onSubmit={handleSaveTax} className="grid gap-3 sm:grid-cols-4">
              <input
                value={taxName}
                onChange={(e) => setTaxName(e.target.value)}
                placeholder="Rule Name"
                className="rounded border border-sand-300 bg-surface-page px-3 py-2 text-xs"
              />
              <input
                value={hsnCode}
                onChange={(e) => setHsnCode(e.target.value)}
                placeholder="HSN / SAC (4-8 digits)"
                className="rounded border border-sand-300 bg-surface-page px-3 py-2 text-xs"
              />
              <input
                value={taxCategory}
                onChange={(e) => setTaxCategory(e.target.value)}
                placeholder="Tax Category"
                className="rounded border border-sand-300 bg-surface-page px-3 py-2 text-xs"
              />
              <input
                value={gstin}
                onChange={(e) => setGstin(e.target.value)}
                placeholder="Rule GSTIN (optional)"
                className="rounded border border-sand-300 bg-surface-page px-3 py-2 text-xs"
              />
              <label className="grid gap-1 text-xs">
                Pricing Mode
                <select
                  value={pricingMode}
                  onChange={(e) => setPricingMode(e.target.value)}
                  className="rounded border border-sand-300 bg-surface-page px-2 py-1.5"
                >
                  <option value="exclusive">GST Exclusive (Add at Checkout)</option>
                  <option value="inclusive">GST Inclusive (Included in Price)</option>
                </select>
              </label>
              <label className="grid gap-1 text-xs">
                Rounding Mode
                <select
                  value={roundingMode}
                  onChange={(e) => setRoundingMode(e.target.value)}
                  className="rounded border border-sand-300 bg-surface-page px-2 py-1.5"
                >
                  <option value="half_up">Half-Up (Nearest Paise)</option>
                  <option value="floor">Floor (Round Down)</option>
                </select>
              </label>
              <label className="flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={isGstRegistered}
                  onChange={(e) => setIsGstRegistered(e.target.checked)}
                />
                GST Registered
              </label>
              <label className="flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={appliesToShipping}
                  onChange={(e) => setAppliesToShipping(e.target.checked)}
                />
                Apply GST to Shipping
              </label>
              <label className="grid gap-1 text-xs">
                Total GST (%)
                <input
                  type="number"
                  step="0.01"
                  value={gstPercent}
                  onChange={(e) => setGstPercent(e.target.value)}
                  className="rounded border border-sand-300 bg-surface-page px-2 py-1.5"
                />
              </label>
              <label className="grid gap-1 text-xs">
                CGST (%)
                <input
                  type="number"
                  step="0.01"
                  value={cgstPercent}
                  onChange={(e) => setCgstPercent(e.target.value)}
                  className="rounded border border-sand-300 bg-surface-page px-2 py-1.5"
                />
              </label>
              <label className="grid gap-1 text-xs">
                SGST (%)
                <input
                  type="number"
                  step="0.01"
                  value={sgstPercent}
                  onChange={(e) => setSgstPercent(e.target.value)}
                  className="rounded border border-sand-300 bg-surface-page px-2 py-1.5"
                />
              </label>
              <label className="grid gap-1 text-xs">
                IGST (%)
                <input
                  type="number"
                  step="0.01"
                  value={igstPercent}
                  onChange={(e) => setIgstPercent(e.target.value)}
                  className="rounded border border-sand-300 bg-surface-page px-2 py-1.5"
                />
              </label>
              <div className="sm:col-span-4">
                <button
                  type="submit"
                  disabled={busy}
                  className="min-h-[40px] cursor-pointer rounded-full bg-olive-700 px-5 text-xs font-semibold text-ivory-50"
                >
                  Save Tax Rule
                </button>
              </div>
            </form>
          )}
        </div>
      </PanelCard>

      <PanelCard title="Shipping Settings" eyebrow="Insured Jewellery Logistics">
        <div className="grid gap-4">
          {shippingSettings.length === 0 ? (
            <EmptyState
              title="No shipping methods configured"
              description="Define insured courier rules once logistics partners are approved."
            />
          ) : (
            <div className="grid gap-2 text-xs">
              {shippingSettings.map((s) => (
                <div
                  key={s.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded border border-border-subtle bg-surface-page px-3 py-2"
                >
                  <span>
                    <strong>{s.method_name}</strong> ({s.courier_partner || 'Courier pending'}) ·
                    Fee {formatINR(s.flat_fee_minor)}
                    {s.free_shipping_threshold_minor !== null
                      ? ` · Free over ${formatINR(s.free_shipping_threshold_minor)}`
                      : ''}
                    {s.cod_fee_minor > 0 ? ` · COD Fee ${formatINR(s.cod_fee_minor)}` : ''}
                    {s.delivery_eta_label ? ` · ${s.delivery_eta_label}` : ''}
                    {s.is_insured ? ' · Insured' : ''}
                    {s.requires_signature ? ' · Signature Required' : ''}
                  </span>
                  <div className="flex items-center gap-2">
                    <StatusBadge
                      label={s.is_active ? 'Active' : 'Inactive / Pending'}
                      tone={s.is_active ? 'success' : 'accent'}
                    />
                    {canWriteShipping && (
                      <button
                        type="button"
                        onClick={() =>
                          void adminService
                            .saveShippingSetting(actor, { ...s, is_active: !s.is_active })
                            .then(onRefresh)
                        }
                        className="cursor-pointer underline"
                      >
                        {s.is_active ? 'Deactivate' : 'Activate'}
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {canWriteShipping && (
            <form onSubmit={handleSaveShipping} className="grid gap-3 sm:grid-cols-4 sm:items-end">
              <input
                value={shipName}
                onChange={(e) => setShipName(e.target.value)}
                placeholder="Method Name"
                className="rounded border border-sand-300 bg-surface-page px-3 py-2 text-xs"
              />
              <input
                value={courier}
                onChange={(e) => setCourier(e.target.value)}
                placeholder="Courier Partner"
                className="rounded border border-sand-300 bg-surface-page px-3 py-2 text-xs"
              />
              <input
                type="number"
                value={flatFeeInr}
                onChange={(e) => setFlatFeeInr(e.target.value)}
                placeholder="Flat Fee (INR)"
                className="rounded border border-sand-300 bg-surface-page px-3 py-2 text-xs"
              />
              <input
                type="number"
                value={freeOverInr}
                onChange={(e) => setFreeOverInr(e.target.value)}
                placeholder="Free Above (INR, optional)"
                className="rounded border border-sand-300 bg-surface-page px-3 py-2 text-xs"
              />
              <input
                type="number"
                value={dispatchDays}
                onChange={(e) => setDispatchDays(e.target.value)}
                placeholder="Est. Dispatch Days"
                className="rounded border border-sand-300 bg-surface-page px-3 py-2 text-xs"
              />
              <input
                type="number"
                value={mtoExtraDays}
                onChange={(e) => setMtoExtraDays(e.target.value)}
                placeholder="MTO Extra Days"
                className="rounded border border-sand-300 bg-surface-page px-3 py-2 text-xs"
              />
              <input
                type="number"
                value={codFeeInr}
                onChange={(e) => setCodFeeInr(e.target.value)}
                placeholder="COD Fee (INR)"
                className="rounded border border-sand-300 bg-surface-page px-3 py-2 text-xs"
              />
              <input
                value={deliveryEtaLabel}
                onChange={(e) => setDeliveryEtaLabel(e.target.value)}
                placeholder="ETA Label (e.g. 3-5 business days)"
                className="rounded border border-sand-300 bg-surface-page px-3 py-2 text-xs"
              />
              <textarea
                rows={2}
                value={pincodeRulesJson}
                onChange={(e) => setPincodeRulesJson(e.target.value)}
                placeholder='Optional Pincode Rules JSON, e.g. [{"prefix":"400","fee_minor":0,"serviceable":true}]'
                className="rounded border border-sand-300 bg-surface-page px-3 py-2 text-xs sm:col-span-4"
              />
              <div className="sm:col-span-4">
                <button
                  type="submit"
                  disabled={busy}
                  className="min-h-[40px] cursor-pointer rounded-full bg-olive-700 px-5 text-xs font-semibold text-ivory-50"
                >
                  Save Shipping Method
                </button>
              </div>
            </form>
          )}
        </div>
      </PanelCard>

      <PanelCard title="Coupons & Promotions" eyebrow="Discounts">
        <div className="grid gap-4">
          {coupons.length === 0 ? (
            <EmptyState title="No coupons configured" />
          ) : (
            <div className="grid gap-2 text-xs">
              {coupons.map((c) => (
                <div
                  key={c.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded border border-border-subtle bg-surface-page px-3 py-2"
                >
                  <span>
                    <strong>{c.code}</strong> ·{' '}
                    {c.discount_type === 'percentage'
                      ? `${c.discount_value}% off`
                      : `${formatINR(c.discount_value)} off`}{' '}
                    (Min order {formatINR(c.min_order_minor)})
                  </span>
                  <StatusBadge label={c.is_active ? 'Active' : 'Inactive'} />
                </div>
              ))}
            </div>
          )}

          {canWriteCoupons && (
            <form onSubmit={handleSaveCoupon} className="grid gap-3 sm:grid-cols-5 sm:items-end">
              <input
                value={couponCode}
                onChange={(e) => setCouponCode(e.target.value)}
                placeholder="CODE10"
                className="rounded border border-sand-300 bg-surface-page px-3 py-2 text-xs"
              />
              <select
                value={discountType}
                onChange={(e) => setDiscountType(e.target.value)}
                className="rounded border border-sand-300 bg-surface-page px-3 py-2 text-xs"
              >
                <option value="percentage">Percentage (%)</option>
                <option value="fixed_minor">Fixed INR (₹)</option>
              </select>
              <input
                type="number"
                value={discountVal}
                onChange={(e) => setDiscountVal(e.target.value)}
                placeholder="Value"
                className="rounded border border-sand-300 bg-surface-page px-3 py-2 text-xs"
              />
              <input
                type="number"
                value={minOrderInr}
                onChange={(e) => setMinOrderInr(e.target.value)}
                placeholder="Min Order (INR)"
                className="rounded border border-sand-300 bg-surface-page px-3 py-2 text-xs"
              />
              <button
                type="submit"
                disabled={busy}
                className="min-h-[38px] cursor-pointer rounded-full bg-olive-700 px-4 text-xs font-semibold text-ivory-50"
              >
                Create Coupon
              </button>
            </form>
          )}
        </div>
      </PanelCard>
    </div>
  );
}
