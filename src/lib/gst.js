/**
 * Decimal-safe Indian GST, discount allocation, and shipping calculator.
 * All money values are integer minor units (INR paise); tax rates are basis points (bps).
 */

export function integerDivideRounded(numerator, denominator, roundingMode = 'half_up') {
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator <= 0) {
    return 0;
  }
  if (numerator <= 0) return 0;
  if (roundingMode === 'floor') {
    return Math.floor(numerator / denominator);
  }
  return Math.floor((numerator + Math.floor(denominator / 2)) / denominator);
}

export function normalizeStateName(state) {
  return String(state || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

export function determineSupplyType(sellerState, customerState) {
  const seller = normalizeStateName(sellerState);
  const customer = normalizeStateName(customerState);
  if (!seller || !customer) return 'unconfigured';
  return seller === customer ? 'intra_state' : 'inter_state';
}

export function splitTaxComponents(taxMinor, taxConfig, supplyType) {
  if (!taxMinor || taxMinor <= 0) {
    return { cgstMinor: 0, sgstMinor: 0, igstMinor: 0 };
  }
  if (supplyType === 'intra_state') {
    const gstBps = Number(taxConfig?.gst_rate_bps || 0);
    const cgstBps = Number(taxConfig?.cgst_rate_bps || 0);
    const cgstMinor =
      gstBps > 0 && cgstBps > 0
        ? integerDivideRounded(taxMinor * cgstBps, gstBps, 'half_up')
        : Math.floor(taxMinor / 2);
    const sgstMinor = Math.max(0, taxMinor - cgstMinor);
    return { cgstMinor, sgstMinor, igstMinor: 0 };
  }
  return { cgstMinor: 0, sgstMinor: 0, igstMinor: taxMinor };
}

export function matchPincodeRule(shippingMethod, postalCode) {
  const rules = Array.isArray(shippingMethod?.pincode_rules) ? shippingMethod.pincode_rules : [];
  if (rules.length === 0) {
    return { matched: false, serviceable: true, rule: null };
  }
  const cleanPin = String(postalCode || '').trim();
  if (!cleanPin) {
    return { matched: false, serviceable: true, rule: null };
  }
  const exact = rules.find((r) => String(r.pincode || '').trim() === cleanPin);
  if (exact) {
    return { matched: true, serviceable: exact.serviceable !== false, rule: exact };
  }
  const prefix = rules.find(
    (r) => String(r.prefix || '').trim() && cleanPin.startsWith(String(r.prefix).trim()),
  );
  if (prefix) {
    return { matched: true, serviceable: prefix.serviceable !== false, rule: prefix };
  }
  const hasAllowListOnly = rules.some((r) => r.allow_list_only === true);
  return { matched: false, serviceable: !hasAllowListOnly, rule: null };
}

/**
 * Computes complete itemized and order-level pricing, GST split, shipping & payable total.
 */
export function calculateOrderTotals({
  items = [],
  defaultTaxConfig = null,
  shippingMethod = null,
  orderDiscountMinor = 0,
  sellerState = '',
  customerState = '',
  postalCode = '',
  paymentMethod = 'razorpay',
}) {
  const subtotalMinor = items.reduce(
    (sum, item) => sum + Number(item.unitPriceMinor || 0) * Number(item.quantity || 0),
    0,
  );
  const cappedDiscountMinor = Math.min(subtotalMinor, Math.max(0, Number(orderDiscountMinor || 0)));
  const supplyType = determineSupplyType(sellerState, customerState);

  let remainingDiscount = cappedDiscountMinor;
  const itemBreakdowns = items.map((item, idx) => {
    const lineGrossMinor = Number(item.unitPriceMinor || 0) * Number(item.quantity || 0);
    let lineDiscountMinor = 0;
    if (cappedDiscountMinor > 0 && subtotalMinor > 0) {
      if (idx === items.length - 1) {
        lineDiscountMinor = remainingDiscount;
      } else {
        lineDiscountMinor = Math.min(
          remainingDiscount,
          Math.floor((lineGrossMinor * cappedDiscountMinor) / subtotalMinor),
        );
      }
      remainingDiscount -= lineDiscountMinor;
    }

    const netLineMinor = Math.max(0, lineGrossMinor - lineDiscountMinor);
    const activeTax = item.taxConfig ?? defaultTaxConfig ?? null;
    const gstBps = activeTax ? Number(activeTax.gst_rate_bps || 0) : 0;
    const pricingMode = activeTax?.pricing_mode === 'inclusive' ? 'inclusive' : 'exclusive';
    const roundingMode = activeTax?.tax_rounding_mode === 'floor' ? 'floor' : 'half_up';
    const hsnCode = String(item.hsnCode || activeTax?.hsn_sac_code || '').trim();

    let taxableValueMinor = netLineMinor;
    let lineTaxMinor = 0;

    if (activeTax && gstBps > 0 && netLineMinor > 0) {
      if (pricingMode === 'inclusive') {
        taxableValueMinor = integerDivideRounded(
          netLineMinor * 10000,
          10000 + gstBps,
          roundingMode,
        );
        lineTaxMinor = Math.max(0, netLineMinor - taxableValueMinor);
      } else {
        taxableValueMinor = netLineMinor;
        lineTaxMinor = integerDivideRounded(taxableValueMinor * gstBps, 10000, roundingMode);
      }
    }

    const { cgstMinor, sgstMinor, igstMinor } = splitTaxComponents(
      lineTaxMinor,
      activeTax,
      supplyType,
    );

    const linePayableMinor =
      pricingMode === 'inclusive' ? netLineMinor : taxableValueMinor + lineTaxMinor;

    return {
      variantId: item.variantId,
      productId: item.productId,
      sku: item.sku,
      hsnCode,
      quantity: Number(item.quantity || 0),
      unitPriceMinor: Number(item.unitPriceMinor || 0),
      lineGrossMinor,
      lineDiscountMinor,
      netLineMinor,
      taxableValueMinor,
      gstRateBps: gstBps,
      pricingMode,
      cgstMinor,
      sgstMinor,
      igstMinor,
      lineTaxMinor,
      linePayableMinor,
      taxRuleName: activeTax?.name || '',
    };
  });

  const taxableProductsMinor = itemBreakdowns.reduce((s, b) => s + b.taxableValueMinor, 0);
  const productsTaxMinor = itemBreakdowns.reduce((s, b) => s + b.lineTaxMinor, 0);
  const productsPayableMinor = itemBreakdowns.reduce((s, b) => s + b.linePayableMinor, 0);

  let shippingBaseMinor = 0;
  let shippingTaxMinor = 0;
  let shippingSupplyTaxSplit = { cgstMinor: 0, sgstMinor: 0, igstMinor: 0 };
  let pincodeServiceable = true;
  let shippingEtaLabel = '';

  if (shippingMethod) {
    const pinCheck = matchPincodeRule(shippingMethod, postalCode);
    pincodeServiceable = pinCheck.serviceable;
    shippingEtaLabel =
      pinCheck.rule?.eta_label ||
      shippingMethod.delivery_eta_label ||
      (shippingMethod.estimated_dispatch_days
        ? `Estimated dispatch in ${shippingMethod.estimated_dispatch_days} business day(s)`
        : '');

    const baseFee =
      pinCheck.rule?.fee_minor !== undefined && pinCheck.rule?.fee_minor !== null
        ? Number(pinCheck.rule.fee_minor)
        : Number(shippingMethod.flat_fee_minor || 0);

    const postDiscountMerchandise = Math.max(0, subtotalMinor - cappedDiscountMinor);
    const qualifiesFree =
      shippingMethod.free_shipping_threshold_minor !== null &&
      shippingMethod.free_shipping_threshold_minor !== undefined &&
      postDiscountMerchandise >= Number(shippingMethod.free_shipping_threshold_minor);

    shippingBaseMinor = qualifiesFree ? 0 : Math.max(0, baseFee);

    if (
      shippingBaseMinor > 0 &&
      defaultTaxConfig?.applies_to_shipping &&
      Number(defaultTaxConfig.gst_rate_bps || 0) > 0
    ) {
      const gstBps = Number(defaultTaxConfig.gst_rate_bps || 0);
      const roundingMode = defaultTaxConfig.tax_rounding_mode === 'floor' ? 'floor' : 'half_up';
      if (defaultTaxConfig.pricing_mode === 'inclusive') {
        const shipTaxable = integerDivideRounded(
          shippingBaseMinor * 10000,
          10000 + gstBps,
          roundingMode,
        );
        shippingTaxMinor = Math.max(0, shippingBaseMinor - shipTaxable);
      } else {
        shippingTaxMinor = integerDivideRounded(shippingBaseMinor * gstBps, 10000, roundingMode);
      }
      shippingSupplyTaxSplit = splitTaxComponents(shippingTaxMinor, defaultTaxConfig, supplyType);
    }
  }

  const codFeeMinor =
    paymentMethod === 'cod' && shippingMethod?.cod_fee_minor
      ? Math.max(0, Number(shippingMethod.cod_fee_minor || 0))
      : 0;

  const cgstTotalMinor =
    itemBreakdowns.reduce((s, b) => s + b.cgstMinor, 0) + shippingSupplyTaxSplit.cgstMinor;
  const sgstTotalMinor =
    itemBreakdowns.reduce((s, b) => s + b.sgstMinor, 0) + shippingSupplyTaxSplit.sgstMinor;
  const igstTotalMinor =
    itemBreakdowns.reduce((s, b) => s + b.igstMinor, 0) + shippingSupplyTaxSplit.igstMinor;
  const taxTotalMinor = productsTaxMinor + shippingTaxMinor;

  const shippingPayableMinor =
    defaultTaxConfig?.applies_to_shipping && defaultTaxConfig?.pricing_mode === 'inclusive'
      ? shippingBaseMinor
      : shippingBaseMinor + shippingTaxMinor;

  const totalMinor = Math.max(0, productsPayableMinor + shippingPayableMinor + codFeeMinor);

  return {
    currencyCode: 'INR',
    subtotalMinor,
    discountMinor: cappedDiscountMinor,
    taxableProductsMinor,
    cgstTotalMinor,
    sgstTotalMinor,
    igstTotalMinor,
    taxTotalMinor,
    shippingBaseMinor,
    shippingTaxMinor,
    shippingMinor: shippingPayableMinor,
    codFeeMinor,
    totalMinor,
    supplyType,
    pincodeServiceable,
    shippingEtaLabel,
    itemBreakdowns,
  };
}
