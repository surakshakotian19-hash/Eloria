/**
 * Decimal-safe monetary helpers using integer paise (minorUnits) for INR.
 */
export function toMinorUnits(majorAmount) {
  const num = Number(majorAmount);
  if (!Number.isFinite(num) || num < 0) {
    throw new Error('Amount must be a valid non-negative number');
  }
  return Math.round(num * 100);
}

export function toMajorString(minorUnits) {
  return (Number(minorUnits || 0) / 100).toFixed(2);
}

export function formatINR(minorUnits) {
  const major = Number(minorUnits || 0) / 100;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(major);
}

export function calculateDiscountPercent(mrpMinor, sellingPriceMinor) {
  if (!mrpMinor || mrpMinor <= 0 || sellingPriceMinor >= mrpMinor) {
    return 0;
  }
  return Math.round(((mrpMinor - sellingPriceMinor) / mrpMinor) * 100);
}

export function percentToBps(percent) {
  const num = Number(percent);
  if (!Number.isFinite(num) || num < 0 || num > 100) {
    throw new Error('Tax percentage must be between 0 and 100');
  }
  return Math.round(num * 100);
}

export function bpsToPercent(bps) {
  return (Number(bps || 0) / 100).toFixed(2);
}
