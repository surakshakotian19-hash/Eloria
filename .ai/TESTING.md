# ELORIA — Testing

## Test Runs (2026-12-07 — Step 8 Integration)
- `npm run format:check` (`prettier --check .`): **Passed**.
- `npm run lint` (`eslint .`): **Passed** (`0` errors).
- `npm run build` (`vite build`): **Passed** (`119 modules transformed`, zero chunk warnings).
- `npm test` (`vitest run`): **Passed (`28/28` tests across 6 files)**:
  - `src/lib/gst.test.js` (`6/6` passed): URL normalization, GSTIN/HSN validation, intra-state CGST+SGST vs inter-state IGST, inclusive/exclusive GST, proportional coupon allocation, shipping tax, unserviceable pincodes.
  - `api/step8.test.js` (`5/5` passed): Checkout & raw-body Webhook HMAC verification, server-only price/total computation, COD guard, idempotency, verification security (ownership/amount/signature checks), failure preservation & retry, webhook storage failure error handling, duplicate webhook deduplication, out-of-order delayed `payment.failed` protection, refund balance caps & idempotency, PDF invoice generation & RBAC isolation.
  - `src/features/storefront/Storefront.test.jsx` (`5/5` passed)
  - `src/App.test.jsx` (`5/5` passed)
  - `src/features/staff/StaffPanel.test.jsx` (`3/3` passed)
  - `src/lib/adminDomain.test.js` (`4/4` passed)
- Frontend build secret scan (`dist/assets/*.js`): `0` matches for server secret env names.

## Untested Areas Requiring Owner Sandbox/Live Access
- Live Razorpay Test Mode popup + UPI/card capture + live `/api/webhooks/razorpay` delivery on Vercel.
- Live Razorpay Test Mode refund execution.
- Live Supabase Auth signup confirmation & password reset emails against `https://eloria-mauve.vercel.app/reset-password`.
- Live execution verification of `database_phase5_step8.sql` in Supabase SQL Editor.
