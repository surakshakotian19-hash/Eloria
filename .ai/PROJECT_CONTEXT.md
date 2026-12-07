# ELORIA — Project Context

> **Last updated:** 2026-12-07
> **Canonical design document:** `ref/DESIGN (1).md` (referenced internally as `DESIGN.md`)
> **Project overview:** `ref/PROJECT_OVERVIEW.md`

## Confirmed Context (`CONFIRMED`)
- **Brand Name:** ELORIA
- **Category:** Diamond jewellery e-commerce (single-brand store; `ready_stock` + `made_to_order`; `natural` + `lab_grown` diamonds; `INR` currency)
- **Design Direction:** Luxury Minimalist + Warm Editorial (`#FAF8F4`, `#F4F0E8`, `#E9E0D3`, `#D7C8B5`, `#B5A38E`, `#C4A878`, `#514D38`, `#40372F`, `#75685B`, `Cormorant Garamond` + `Manrope`)
- **Approved Stack:** Pure JavaScript (no TypeScript), React 19, `react-router-dom`, Vite 7, Tailwind CSS v4 (`@tailwindcss/vite`), Supabase (`@supabase/supabase-js` — PostgreSQL, Auth, Storage, RLS, RPCs), Vercel Serverless Functions (`api/*`), and `pdf-lib`.
- **Implemented Phases:**
  - Phase 1 (Admin Panel & DB): `/admin/*` + `database_setup.sql`
  - Phase 2 (Customer Storefront Website): `/*` + `database_phase2_customer.sql`
  - Phase 4 (Staff Panel & RBAC): `/staff/*`
  - Step 8 (Razorpay, GST, Invoices, Shipping & Production Config): `database_phase5_step8.sql`, `api/*`, `src/lib/gst.js`, `src/lib/appUrl.js`, Razorpay Checkout + Webhooks + Refunds + PDF Invoices + Admin Business Settings.

## Pending Manual Steps & Legal/Credential Gates
- **SQL Migrations (`PENDING`):** Execute `database_phase5_step8.sql` in Supabase SQL Editor (and confirm Section 6 of `database_phase2_customer.sql`).
- **Owner Credentials & Statutory Confirmation (`PENDING`):** Configure `SUPABASE_SERVICE_ROLE_KEY`, `RAZORPAY_KEY_ID` / `VITE_RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, email provider vars, and confirm legal entity, GSTIN, registered state, HSN/GST rates, and shipping policy in Admin Panel before enabling live Razorpay payments.
