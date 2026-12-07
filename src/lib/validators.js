const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const COUPON_REGEX = /^[A-Z0-9_-]{3,32}$/;
const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/avif']);
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

export function validateSlug(slug) {
  return SLUG_REGEX.test(String(slug || '').trim());
}

export function validateVariantPricing(mrpMinor, sellingPriceMinor) {
  if (!Number.isInteger(mrpMinor) || mrpMinor < 0) {
    return 'MRP must be a valid non-negative INR amount.';
  }
  if (!Number.isInteger(sellingPriceMinor) || sellingPriceMinor < 0) {
    return 'Selling price must be a valid non-negative INR amount.';
  }
  if (sellingPriceMinor > mrpMinor) {
    return 'Selling price cannot exceed MRP.';
  }
  return null;
}

export function validateTaxSplit({ gstBps, cgstBps, sgstBps, igstBps }) {
  if ([gstBps, cgstBps, sgstBps, igstBps].some((n) => !Number.isInteger(n) || n < 0 || n > 10000)) {
    return 'Tax rates must be between 0% and 100%.';
  }
  if (cgstBps + sgstBps !== igstBps || igstBps !== gstBps) {
    return 'CGST + SGST must equal IGST and total GST rate.';
  }
  return null;
}

export function validateCouponInput({ code, discountType, discountValue }) {
  if (!COUPON_REGEX.test(String(code || '').trim())) {
    return 'Coupon code must be 3–32 uppercase letters, numbers, hyphens, or underscores.';
  }
  if (!Number.isInteger(discountValue) || discountValue <= 0) {
    return 'Discount value must be greater than zero.';
  }
  if (discountType === 'percentage' && discountValue > 90) {
    return 'Percentage coupon cannot exceed 90%.';
  }
  return null;
}

export function validateImageFile(file) {
  if (!file) {
    return 'Choose an image file to upload.';
  }
  if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
    return 'Only JPEG, PNG, WebP, or AVIF images are allowed.';
  }
  if (file.size > MAX_IMAGE_BYTES) {
    return 'Image file size must be 5 MB or smaller.';
  }
  return null;
}

export function validateEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || '').trim());
}

export function validateAddressInput(addr) {
  if (!String(addr.recipient_name || '').trim() || addr.recipient_name.trim().length < 2) {
    return 'Recipient full name is required.';
  }
  if (!/^[0-9+\-\s()]{7,20}$/.test(String(addr.phone || '').trim())) {
    return 'Enter a valid phone number.';
  }
  if (!String(addr.line1 || '').trim() || addr.line1.trim().length < 4) {
    return 'Address line 1 is required.';
  }
  if (!String(addr.city || '').trim() || !String(addr.state || '').trim()) {
    return 'City and state are required.';
  }
  if (!/^[A-Za-z0-9\-\s]{4,12}$/.test(String(addr.postal_code || '').trim())) {
    return 'Enter a valid postal code.';
  }
  return null;
}

export function validateReviewInput({ rating, title, body }) {
  const num = Number(rating);
  if (!Number.isInteger(num) || num < 1 || num > 5) {
    return 'Please select a rating between 1 and 5.';
  }
  if (String(title || '').trim().length < 3) {
    return 'Review title must be at least 3 characters.';
  }
  if (String(body || '').trim().length < 10) {
    return 'Review details must be at least 10 characters.';
  }
  return null;
}

export function validateGstin(gstin) {
  const clean = String(gstin || '')
    .trim()
    .toUpperCase();
  if (!clean) return null;
  if (!/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/.test(clean)) {
    return 'GSTIN must be a valid 15-character Indian GST identification number.';
  }
  return null;
}

export function validateHsnCode(hsn) {
  const clean = String(hsn || '').trim();
  if (!clean) return null;
  if (!/^[0-9]{4,8}$/.test(clean)) {
    return 'HSN/SAC code must be 4 to 8 numeric digits.';
  }
  return null;
}
