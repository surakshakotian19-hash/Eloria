# ELORIA — Project Context

> **Last updated:** 2026-12-04
> **Canonical design document:** `ref/DESIGN (1).md` (referenced internally as `DESIGN.md`)
> **Project overview:** `ref/PROJECT_OVERVIEW.md`

## Confirmed Context (`CONFIRMED`)
- **Brand Name:** ELORIA
- **Category:** Diamond jewellery e-commerce (single-brand store; `ready_stock` + `made_to_order`; `natural` + `lab_grown` diamonds; `INR` currency)
- **Design Direction:** Luxury Minimalist + Warm Editorial (`#FAF8F4`, `#F4F0E8`, `#E9E0D3`, `#D7C8B5`, `#B5A38E`, `#C4A878`, `#514D38`, `#40372F`, `#75685B`, `Cormorant Garamond` + `Manrope`)
- **Approved Stack:** Pure JavaScript (no TypeScript), React 19, `react-router-dom`, Vite 7, Tailwind CSS v4 (`@tailwindcss/vite`), Supabase (`@supabase/supabase-js` — PostgreSQL, Auth, Storage, RLS, RPCs).
- **Phase 1 (Admin Panel & DB) + Phase 2 (Customer Storefront Website):** Implemented in code. Admin Panel remains isolated at `/admin/*`; Customer Storefront routes live at `/` and `/shop`, `/collections`, `/category/*`, `/product/*`, `/wishlist`, `/cart`, `/checkout`, `/account/*`, `/login`, `/register`, `/forgot-password`, and policy/info routes.

## Pending Manual Steps & Phase 5 Gates
- **Manual Supabase Phase 2 SQL Execution (`PENDING`):** Owner must run `database_phase2_customer.sql` in Supabase SQL Editor to enable public storefront RLS, customer self-access RLS, signup trigger, `wishlists`, `carts`, `cart_items`, `reviews`, and trusted checkout/profile/coupon RPCs.
- **Payment Gateway, Statutory GST Rates & Courier SLAs (`BLOCKED`):** Deferred until Phase 5 owner business/tax/legal approval. Checkout sets `payment_status = 'phase5_gated'`.
