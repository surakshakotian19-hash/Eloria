# ELORIA — Decisions Register

> Labels: `CONFIRMED`, `SOURCE-DOCUMENTED`, `RECOMMENDED`, `PENDING`, `BLOCKED`

| Decision | Status | Details / Rationale |
| :--- | :--- | :--- |
| Brand Name & Category | `CONFIRMED` | ELORIA — diamond jewellery (`ref/PROJECT_OVERVIEW.md`). |
| Visual Direction | `CONFIRMED` | Luxury Minimalist + Warm Editorial (`ref/DESIGN (1).md`). |
| Frontend & Language Stack | `CONFIRMED` | Pure JavaScript, React 19, `react-router-dom`, Vite 7, Tailwind CSS v4. |
| Database Platform | `CONFIRMED` | Supabase (PostgreSQL, Auth, Storage, RLS, `SECURITY DEFINER` RPCs). |
| Payment Backend Architecture | `CONFIRMED` | Vercel Serverless Functions (`api/*`) + native `fetch`/HMAC-SHA256 for Razorpay REST API v1 + `pdf-lib` for PDF invoices (`vercel.json` excludes `/api/` from SPA rewrite). |
| Invoice Numbering Format | `RECOMMENDED` | Indian Financial Year concurrency-safe sequence (`<PREFIX>/<YY-YY>/<00001>`, default `ELR/26-27/00001`), auto-issued on payment capture (configurable in Business Settings). |
| Canonical Public URL (`VITE_APP_URL`) | `PENDING` | Discovered `https://eloria-mauve.vercel.app/` in `.env`; normalized via `src/lib/appUrl.js`, requires owner confirmation + Supabase Auth URL config. |
| Business Entity, GSTIN, Registered State & HSN/Rates | `PENDING` | UI & DB engine built without hardcoded tax rates or fake GSTINs; awaiting owner legal/accounting confirmation before activating tax rules. |
| Razorpay Mode & Email Provider Secrets | `PENDING` | Server-only secret keys must be added in Vercel Environment Variables before Test/Live transactions and transactional emails operate. |
