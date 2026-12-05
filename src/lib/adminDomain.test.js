import { describe, expect, it } from 'vitest';
import {
  bpsToPercent,
  calculateDiscountPercent,
  formatINR,
  percentToBps,
  toMinorUnits,
} from './money';
import { hasPermission } from './rbac';
import {
  validateCouponInput,
  validateImageFile,
  validateSlug,
  validateTaxSplit,
  validateVariantPricing,
} from './validators';
import { isSupabaseConfigured } from './supabase';

describe('ELORIA money, RBAC & validator helpers', () => {
  it('computes decimal-safe INR minor units and discount percentages', () => {
    expect(toMinorUnits('84500')).toBe(8450000);
    expect(formatINR(8450000)).toBe('₹84,500.00');
    expect(calculateDiscountPercent(10000000, 8500000)).toBe(15);
    expect(percentToBps('3')).toBe(300);
    expect(bpsToPercent(150)).toBe('1.50');
  });

  it('validates variant pricing, tax splits, coupons, slugs, and image uploads', () => {
    expect(validateSlug('solitaire-ring')).toBe(true);
    expect(validateSlug('Invalid Slug')).toBe(false);

    expect(validateVariantPricing(10000, 9000)).toBeNull();
    expect(validateVariantPricing(10000, 11000)).toMatch(/exceed MRP/i);

    expect(validateTaxSplit({ gstBps: 300, cgstBps: 150, sgstBps: 150, igstBps: 300 })).toBeNull();
    expect(validateTaxSplit({ gstBps: 300, cgstBps: 100, sgstBps: 100, igstBps: 300 })).toMatch(
      /CGST \+ SGST/,
    );

    expect(
      validateCouponInput({ code: 'ELORIA10', discountType: 'percentage', discountValue: 10 }),
    ).toBeNull();
    expect(
      validateCouponInput({ code: 'ELORIA95', discountType: 'percentage', discountValue: 95 }),
    ).toMatch(/exceed 90%/);

    expect(validateImageFile({ type: 'image/webp', size: 1024 * 500 })).toBeNull();
    expect(validateImageFile({ type: 'application/pdf', size: 1000 })).toMatch(/Only JPEG, PNG/);
  });

  it('enforces least-privilege RBAC and denies customer or inactive accounts', () => {
    expect(hasPermission({ role: 'super_admin', isActive: true }, 'tax:write')).toBe(true);
    expect(hasPermission({ role: 'product_manager', isActive: true }, 'catalogue:write')).toBe(
      true,
    );
    expect(hasPermission({ role: 'product_manager', isActive: true }, 'staff:write')).toBe(false);
    expect(hasPermission({ role: 'customer', isActive: true }, 'dashboard:read')).toBe(false);
    expect(hasPermission({ role: 'super_admin', isActive: false }, 'dashboard:read')).toBe(false);
  });

  it('detects Supabase configuration from either VITE_SUPABASE_PUBLISHABLE_KEY or VITE_SUPABASE_ANON_KEY', () => {
    expect(
      isSupabaseConfigured({
        VITE_SUPABASE_URL: 'https://example.supabase.co',
        VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_demo',
      }),
    ).toBe(true);
    expect(
      isSupabaseConfigured({
        VITE_SUPABASE_URL: 'https://example.supabase.co',
        VITE_SUPABASE_ANON_KEY: 'anon_demo',
      }),
    ).toBe(true);
    expect(isSupabaseConfigured({ VITE_SUPABASE_URL: 'https://example.supabase.co' })).toBe(false);
  });
});
