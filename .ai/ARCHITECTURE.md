# ELORIA — Architecture

> **Stack:** Pure JavaScript + React 19 + `react-router-dom` + Vite 7 + Tailwind CSS v4 + Supabase (PostgreSQL + Auth + Storage + RLS + RPCs) + Vercel Serverless Functions (`api/*`) + `pdf-lib`

## Route & Module Boundaries
- **Admin Operations (`/admin/*`):** `AdminPanelApp` in `src/App.jsx` + `src/features/admin/*` + `src/services/adminService.js`. Governance covers catalogue, inventory, GST/shipping/coupons, orders/shipments/invoices, `PaymentsRefundsSection`, review moderation, banners, legal/business/COD settings, staff, and audit logs.
- **Staff Operations (`/staff/*`):** Lazy-loaded `StaffPanelApp` (`src/features/staff/StaffPanel.jsx`) strictly scoped by `role_permissions` (`dashboard`, `catalogue`, `inventory`, `orders`, `payments`, `reviews`) and guarded by `assertSessionActive`.
- **Customer Storefront (`/*`):** Wrapped in `StorefrontProvider` + `StorefrontLayout`. Auth recovery lands on `/reset-password` using canonical `buildAppUrl('/reset-password')`. Checkout delegates order creation & payment verification to `/api/payments/*`.
- **Trusted Vercel Backend (`api/*`):**
  - `api/_lib/supabaseAdmin.js`: Uses `SUPABASE_SERVICE_ROLE_KEY` server-side only; validates caller JWTs via `auth.getUser(token)` and enforces RBAC permissions on admin routes.
  - `api/_lib/razorpay.js`: Calls Razorpay REST v1 API over HTTPS Basic Auth and validates Checkout & raw-body Webhook HMAC-SHA256 signatures with `crypto.timingSafeEqual`.
  - `api/payments/create-order.js`: Recomputes all item prices, coupon discounts, GST (`src/lib/gst.js`), and shipping from DB before creating an idempotent order + Razorpay Order ID (or COD order if enabled).
  - `api/payments/verify.js`: Verifies signature + authoritative Razorpay payment entity, then invokes `confirm_order_payment` PostgreSQL RPC idempotently.
  - `api/webhooks/razorpay.js`: Disables body parsing (`bodyParser: false`), verifies raw-body HMAC before `JSON.parse`, stores events durably in `payment_webhook_events` (`UNIQUE provider_event_id`), and processes capture/failure/refund events idempotently & out-of-order safely.
  - `api/admin/refunds.js` & `api/admin/payments/reconcile.js`: Enforces `refunds:write` / `payments:reconcile`, caps refunds to remaining captured balance, reconciles Razorpay API state, and records `activity_logs`.
  - `api/invoices/[orderId].js` & `api/_lib/invoicePdf.js`: Authenticates customer ownership or staff `invoices:read` and renders immutable PDF invoices via `pdf-lib`.
