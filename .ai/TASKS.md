# ELORIA — Tasks

## Completed (Phases 1, 2 & 4)
- [x] Phase 1: Consolidated `database_setup.sql` + 18-module Admin Panel (`/admin/*`)
- [x] Phase 2: Additive `database_phase2_customer.sql` + Customer Storefront (`/*`)
- [x] Phase 4: Dedicated `/staff/*` portal (`StaffPanel.jsx`), `ReviewsModerationCard.jsx`, `assertSessionActive` session revocation check, role-matrix tests (`StaffPanel.test.jsx`), and Vite code-splitting (`manualChunks` + `React.lazy`)

## Next Up (Blocked on Owner Decisions)
- [ ] Run `reviews:read` / `reviews:moderate` `role_permissions` insert from `database_phase2_customer.sql` in Supabase SQL Editor
- [ ] Phase 5 (Blocked): Confirm legal entity, GST registration/rates, payment gateway, courier/insurance, and return/warranty policies before writing gateway/webhook/tax code
- [ ] Phase 6: End-to-end Playwright + accessibility audit, webhook idempotency tests, and deployment setup
