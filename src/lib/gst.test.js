import { describe, expect, it } from 'vitest';
import { buildAppUrl, normalizeBaseUrl } from './appUrl';
import { calculateOrderTotals, determineSupplyType } from './gst';
import { validateGstin, validateHsnCode } from './validators';

describe('ELORIA Step 8 GST, Shipping, URL & Tax Validation', () => {
  it('normalizes canonical app URL and builds safe reset/order links', () => {
    expect(normalizeBaseUrl('https://eloria-mauve.vercel.app///')).toBe(
      'https://eloria-mauve.vercel.app',
    );
    expect(normalizeBaseUrl('javascript:alert(1)')).toBe('');
    expect(
      buildAppUrl('/reset-password', { VITE_APP_URL: 'https://eloria-mauve.vercel.app/' }),
    ).toBe('https://eloria-mauve.vercel.app/reset-password');
  });

  it('validates Indian GSTIN and HSN format cleanly', () => {
    expect(validateGstin('')).toBeNull();
    expect(validateGstin('27AAPFU0939F1ZV')).toBeNull();
    expect(validateGstin('BADGSTIN')).toMatch(/15-character/);

    expect(validateHsnCode('7113')).toBeNull();
    expect(validateHsnCode('71131910')).toBeNull();
    expect(validateHsnCode('ABC')).toMatch(/4 to 8 numeric digits/);
  });

  it('determines intra-state CGST+SGST vs inter-state IGST supply types', () => {
    expect(determineSupplyType('Maharashtra', ' maharashtra  ')).toBe('intra_state');
    expect(determineSupplyType('Maharashtra', 'Karnataka')).toBe('inter_state');
    expect(determineSupplyType('', 'Karnataka')).toBe('unconfigured');
  });

  it('calculates GST-exclusive intra-state CGST+SGST with proportional coupon allocation', () => {
    const taxRule = {
      name: 'Test Jewellery 3% GST',
      hsn_sac_code: '7113',
      gst_rate_bps: 300,
      cgst_rate_bps: 150,
      sgst_rate_bps: 150,
      igst_rate_bps: 300,
      pricing_mode: 'exclusive',
      tax_rounding_mode: 'half_up',
      applies_to_shipping: false,
    };

    const res = calculateOrderTotals({
      items: [
        { variantId: 'v1', productId: 'p1', sku: 'S1', unitPriceMinor: 1000000, quantity: 1 },
        { variantId: 'v2', productId: 'p2', sku: 'S2', unitPriceMinor: 2000000, quantity: 1 },
      ],
      defaultTaxConfig: taxRule,
      shippingMethod: {
        flat_fee_minor: 50000,
        free_shipping_threshold_minor: 5000000,
        estimated_dispatch_days: 3,
      },
      orderDiscountMinor: 300000, // 3,000 INR off across 30,000 INR -> 27,000 INR taxable
      sellerState: 'Maharashtra',
      customerState: 'Maharashtra',
      postalCode: '400001',
    });

    expect(res.supplyType).toBe('intra_state');
    expect(res.subtotalMinor).toBe(3000000);
    expect(res.discountMinor).toBe(300000);
    expect(res.taxableProductsMinor).toBe(2700000);
    // 3% of 27,000 INR = 810 INR -> CGST 405 INR + SGST 405 INR
    expect(res.taxTotalMinor).toBe(81000);
    expect(res.cgstTotalMinor).toBe(40500);
    expect(res.sgstTotalMinor).toBe(40500);
    expect(res.igstTotalMinor).toBe(0);
    expect(res.shippingMinor).toBe(50000);
    expect(res.totalMinor).toBe(2700000 + 81000 + 50000);
  });

  it('calculates GST-inclusive inter-state IGST and applies free shipping threshold + shipping tax', () => {
    const inclusiveRule = {
      name: 'Inclusive 3% GST',
      hsn_sac_code: '7113',
      gst_rate_bps: 300,
      cgst_rate_bps: 150,
      sgst_rate_bps: 150,
      igst_rate_bps: 300,
      pricing_mode: 'inclusive',
      tax_rounding_mode: 'half_up',
      applies_to_shipping: true,
    };

    const res = calculateOrderTotals({
      items: [
        { variantId: 'v1', productId: 'p1', sku: 'S1', unitPriceMinor: 1030000, quantity: 1 },
      ],
      defaultTaxConfig: inclusiveRule,
      shippingMethod: {
        flat_fee_minor: 20000,
        free_shipping_threshold_minor: 2000000,
        pincode_rules: [{ prefix: '560', fee_minor: 10300, serviceable: true }],
      },
      sellerState: 'Maharashtra',
      customerState: 'Karnataka',
      postalCode: '560001',
    });

    expect(res.supplyType).toBe('inter_state');
    expect(res.taxableProductsMinor).toBe(1000000);
    // Inclusive shipping 103.00 INR -> 100 INR taxable + 3 INR tax
    expect(res.shippingMinor).toBe(10300);
    expect(res.shippingTaxMinor).toBe(300);
    expect(res.igstTotalMinor).toBe(30300);
    expect(res.cgstTotalMinor).toBe(0);
    expect(res.sgstTotalMinor).toBe(0);
    expect(res.totalMinor).toBe(1040300);
  });

  it('marks unserviceable pincodes clearly without generating negative totals', () => {
    const res = calculateOrderTotals({
      items: [{ variantId: 'v1', productId: 'p1', sku: 'S1', unitPriceMinor: 100000, quantity: 1 }],
      orderDiscountMinor: 9999999,
      shippingMethod: {
        flat_fee_minor: 0,
        pincode_rules: [{ pincode: '999999', serviceable: false }],
      },
      postalCode: '999999',
    });

    expect(res.pincodeServiceable).toBe(false);
    expect(res.discountMinor).toBe(100000);
    expect(res.totalMinor).toBe(0);
  });
});
