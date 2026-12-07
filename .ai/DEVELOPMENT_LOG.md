# ELORIA — Development Log

## 2026-12-07 (Step 8)
- **Step 8 Audit & Architecture:** Audited full codebase, live Supabase tables/RPCs, env vars, and Vercel config; chose Vercel Node Serverless Functions (`api/*`) + Supabase PostgreSQL (`database_phase5_step8.sql`) + `pdf-lib` (`package.json`).
- **Database Migration:** Created non-destructive `database_phase5_step8.sql` adding `payment_attempts`, `payment_refunds`, `payment_webhook_events`, `shipments`, `invoice_sequences`, GST/HSN/business/shipping/invoice columns, `confirm_order_payment`, `issue_order_invoice`, `next_invoice_number`, and `release_unpaid_order_inventory`.
- **Shared Libraries:** Added `src/lib/appUrl.js` (normalizing `VITE_APP_URL`) and `src/lib/gst.js` (decimal-safe GST inclusive/exclusive, intra-state CGST+SGST vs inter-state IGST, proportional coupon allocation, pincode & shipping tax rules). Updated `src/lib/rbac.js` and `src/lib/validators.js`.
- **Backend & Frontend Integration:** Added `api/payments/*`, `api/webhooks/razorpay.js` (raw-body HMAC + durable dedup), `api/admin/refunds.js`, `api/admin/payments/reconcile.js`, `api/admin/business-status.js`, and `api/invoices/[orderId].js`; integrated Razorpay Checkout, COD gating, `/reset-password`, PDF/print invoices (`InvoicePrintModal.jsx`), `PaymentsRefundsSection.jsx`, and extended Admin business/GST/shipment controls.
- **Verification:** Installed `pdf-lib`; passed `prettier --check .`, `eslint .`, `vite build` (119 modules), and `vitest run` (`28/28` tests across 6 files).
- **Pre-Migration Resilience & Retry UI:** Added backward-compatible schema fallbacks across `adminService.js` and `storefrontService.js` (verified live DB still awaits manual execution of `database_phase5_step8.sql`), added direct Order Detail retry payment button in `AccountPage.jsx`, declared `"vite": "^7.3.8"` in `package.json`, and added UI tests for `PaymentsRefundsSection` and `ResetPasswordPage`.

## 2026-12-05
- **Vercel Deployment Fix:** Added `vercel.json` configuring `buildCommand: "npm run build"`, `outputDirectory: "dist"`, and SPA rewrite fallback to `/index.html`.
- **Phase 4 Staff Panel & Permissions:** Implemented dedicated `/staff/*` portal (`StaffPanel.jsx`), shared `ReviewsModerationCard.jsx`, added `reviews:read` / `reviews:moderate` permissions, and configured Vite `manualChunks` + `React.lazy` splitting.
