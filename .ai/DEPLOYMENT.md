# ELORIA — Deployment

> **Hosting Platform:** Vercel (`vercel.json` builds `dist/` with SPA rewrite `"/((?!api/).*)"` -> `"/index.html"`, leaving `/api/*` routed to Vercel Serverless Functions).
> **Canonical Website URL (from local `.env` `VITE_APP_URL`, pending final owner confirmation):** `https://eloria-mauve.vercel.app`

## 1. Environment Variables (Configure in Vercel Dashboard -> Project Settings -> Environment Variables)

### Public Browser Variables (`VITE_*`)
- `VITE_SUPABASE_URL` — Supabase project URL
- `VITE_SUPABASE_PUBLISHABLE_KEY` — Supabase publishable/anon key
- `VITE_APP_NAME` — `ELORIA`
- `VITE_APP_ENV` — `production` (keep `development` in local `.env`)
- `VITE_APP_URL` — `https://eloria-mauve.vercel.app` (no trailing slash needed; normalized by `src/lib/appUrl.js`)
- `VITE_RAZORPAY_KEY_ID` — Public Razorpay Key ID (`rzp_test_...` for sandbox, `rzp_live_...` for production)

### Server-Only Variables (NEVER prefix with `VITE_` and NEVER commit)
- `SUPABASE_URL` — Same Supabase project URL
- `SUPABASE_SERVICE_ROLE_KEY` — Supabase Service Role key (used exclusively inside `api/_lib/supabaseAdmin.js`)
- `APP_URL` — `https://eloria-mauve.vercel.app` (server-side canonical link origin for emails)
- `RAZORPAY_KEY_ID` — Server Razorpay Key ID
- `RAZORPAY_KEY_SECRET` — Server Razorpay Key Secret
- `RAZORPAY_WEBHOOK_SECRET` — Webhook signing secret from Razorpay Dashboard
- `EMAIL_PROVIDER` — `resend` or `webhook` or `disabled`
- `RESEND_API_KEY` (if `resend`) or `EMAIL_WEBHOOK_URL` + `EMAIL_WEBHOOK_SECRET` (if `webhook`)
- `EMAIL_FROM` — Verified sender address (e.g., `ELORIA <orders@yourdomain.com>`)

## 2. Supabase Dashboard Manual Actions
1. Execute [database_setup.sql](file:///c:/eloria/database_setup.sql), confirm [database_phase2_customer.sql](file:///c:/eloria/database_phase2_customer.sql) (including Section 6 review permissions), and execute [database_phase5_step8.sql](file:///c:/eloria/database_phase5_step8.sql) in **Supabase Dashboard -> SQL Editor**.
2. Go to **Authentication -> URL Configuration**:
   - **Site URL:** `https://eloria-mauve.vercel.app`
   - **Redirect URLs:**
     - `https://eloria-mauve.vercel.app/**`
     - `https://eloria-mauve.vercel.app/reset-password`
     - `https://eloria-mauve.vercel.app/login`
     - `http://localhost:5173/**` (only while developing locally; remove if production-only project)
3. Review **Authentication -> Email Templates** to confirm confirmation & recovery links use `{{ .ConfirmationURL }}` / `{{ .SiteURL }}` matching the configured Site URL.

## 3. Razorpay Dashboard Manual Actions (Test Mode First, Then Live Mode)
1. Generate Test Mode API keys (`Key ID` and `Key Secret`) and set them in Vercel Environment Variables (`VITE_RAZORPAY_KEY_ID`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`).
2. Under **Account & Settings -> Webhooks**, add webhook endpoint:
   - **Webhook URL:** `https://eloria-mauve.vercel.app/api/webhooks/razorpay` (HTTPS only)
   - **Secret:** Generate a strong secret and store it as `RAZORPAY_WEBHOOK_SECRET` in Vercel.
   - **Active Events:** `payment.authorized`, `payment.captured`, `payment.failed`, `order.paid`, `refund.created`, `refund.processed`, `refund.failed`.
3. Create separate Live Mode keys and a Live Mode webhook secret when ready to switch from Test Mode to Live Mode, then set **Razorpay Mode = Live** inside ELORIA Admin -> `Banners & Website`.

## 4. CORS & Endpoint Security
- CORS origin allowlist (`api/_lib/http.js`) permits only `APP_URL`/`VITE_APP_URL`, `VERCEL_URL`, and `http://localhost:5173` / `http://127.0.0.1:5173`.

## 5. Deployment & Rollback Steps
1. Push verified commit to GitHub `main` -> Vercel builds `dist/` and deploys `/api/*` serverless functions.
2. If database migration fails or rollback is needed:
   - Revert frontend/API deployment in Vercel Dashboard to the prior commit (`f4829af`), or re-enable `phase5_locked` / set `razorpay_mode = 'unconfigured'` and deactivate tax/shipping rules in Admin Panel.
   - Step 8 SQL objects (`payment_attempts`, `payment_refunds`, `payment_webhook_events`, `shipments`, `invoice_sequences`) are strictly additive and do not disrupt Phase 1/2 tables.
