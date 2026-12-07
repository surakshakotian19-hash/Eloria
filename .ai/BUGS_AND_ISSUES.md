# ELORIA — Bugs and Issues

## Resolved in Step 8
- **Shipping activation UI missing (`TaxShippingSection.jsx`):** Added Activate/Deactivate toggle + pincode/ETA/COD fee configuration.
- **WebsiteSettings state sync bug (`ContentSettingsStaffSection.jsx`):** Added `useEffect` sync when `websiteSettings` loads asynchronously.
- **Hardcoded `window.location.origin` in password reset (`storefrontService.js`):** Replaced with canonical `buildAppUrl('/reset-password')` + dedicated `ResetPasswordPage`.

## Open Observations / Pending Manual Actions
1. **Step 8 & Phase 2 SQL Sync on Live Supabase:** Run [database_phase5_step8.sql](file:///c:/eloria/database_phase5_step8.sql) (and verify Section 6 of [database_phase2_customer.sql](file:///c:/eloria/database_phase2_customer.sql)) in Supabase SQL Editor before using live Razorpay checkout, webhooks, refunds, shipments, or PDF invoices on Vercel.
2. **Server Secrets & Legal Confirmation Required:** Payment creation/verification, webhooks, refunds, and emails require Vercel server environment variables (`SUPABASE_SERVICE_ROLE_KEY`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`), and tax rules/invoices require owner confirmation of legal entity, registered state, GSTIN, and HSN/GST rates.
3. **Filename mismatch & missing visual ref:** Canonical design doc is `ref/DESIGN (1).md`; AURELLE reference screenshot is absent from `ref/`.
4. **Logo vs Design Spec Conflict:** `ref/Eloria Timeless Elegance Logo.png` uses 3D metallic gradients and stays reserved for optional hero/packaging while headers use the clean serif `ELORIA` wordmark.
