# ELORIA — Bugs and Issues

## Resolved in Step 8
- **Shipping activation UI missing (`TaxShippingSection.jsx`):** Added Activate/Deactivate toggle + pincode/ETA/COD fee configuration.
- **WebsiteSettings state sync bug (`ContentSettingsStaffSection.jsx`):** Added `useEffect` sync when `websiteSettings` loads asynchronously.
- **Hardcoded `window.location.origin` in password reset (`storefrontService.js`):** Replaced with canonical `buildAppUrl('/reset-password')` + dedicated `ResetPasswordPage`.

## Open Observations / Pending Manual Actions
1. **Vercel Server Environment Variables Missing (`CRITICAL FOR RAZORPAY`):** Live HTTP probe on `2026-12-31` confirmed `/api/payments/create-order`, `/api/webhooks/razorpay`, and `/api/admin/business-status` return HTTP `500` (`SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required`). Owner must configure `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `APP_URL`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, and `VITE_RAZORPAY_KEY_ID` in Vercel Project Settings and redeploy.
2. **Razorpay Mode & Tax Rules Unconfigured in Admin:** Live `website_settings.razorpay_mode` is `'unconfigured'` and `tax_configs` has `0` rows pending owner Test Mode configuration.
3. **Filename mismatch & missing visual ref:** Canonical design doc is `ref/DESIGN (1).md`; AURELLE reference screenshot is absent from `ref/`.
4. **Logo vs Design Spec Conflict:** `ref/Eloria Timeless Elegance Logo.png` uses 3D metallic gradients and stays reserved for optional hero/packaging while headers use the clean serif `ELORIA` wordmark.
