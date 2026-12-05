# ELORIA — Current State

> **Last updated:** 2026-12-05

## Current Phase & Task
- **Completed Phases:**
  - Phase 1 — Admin Panel (`/admin/*`) & Consolidated Database (`database_setup.sql`)
  - Phase 2 — Customer Storefront (`/*`) & Additive Database Extension (`database_phase2_customer.sql`, core tables live-verified on Supabase)
  - Phase 4 — Dedicated Staff Panel (`/staff/*`), Review Moderation & Session Invalidation
- **Blocked Next Phase:** **Phase 5 — Payment, GST, Shipping & Business Settings** is `BLOCKED` until the owner confirms legal entity details, GST registration/rates, payment gateway, courier/insurance, and store policies.

## Verified Completions
- Implemented `StaffPanelApp` (`/staff/*`) in `src/features/staff/StaffPanel.jsx` with lazy route code-splitting (`vite.config.js`), role-scoped operational tabs, `ReviewsModerationCard` shared with `/admin/*`, and `assertSessionActive` checking `is_active` and `token_version` against `public.users`.
- Updated `src/lib/rbac.js`, `src/services/adminService.js`, and `database_phase2_customer.sql` with `reviews:read` / `reviews:moderate` permissions.
- Verified `vite build` (zero chunk warnings), `eslint .`, `prettier --check .`, and `vitest run` (`15/15` tests across 4 files) passing after final code edit.

## Remaining / Blocked Work
- **SQL Permission Sync (`VERIFY`):** Run Section 6 (`reviews:read` / `reviews:moderate` `role_permissions` inserts) from `database_phase2_customer.sql` in Supabase SQL Editor if you executed the earlier file prior to this addition.
- **Phase 5 (`BLOCKED`):** Awaiting owner decisions on jurisdiction/legal entity, GST registration/tax rates, payment gateway & sandbox credentials, courier/insurance, and return/warranty policies.
- **Phase 6 (`PENDING`):** End-to-end Playwright/accessibility checks, security review, backup/restore rehearsal, and deployment setup after Phase 5.

## Exact Next Action
Wait for owner confirmation on **Phase 5** business, legal, GST, payment gateway, and courier decisions before implementing payment/tax/shipping integrations.
