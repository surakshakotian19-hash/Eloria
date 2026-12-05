# ELORIA — Testing

## Test Runs (2026-12-05 — Phase 4 Staff Panel & Code Splitting)
- `npm run build` (`vite build`): **Passed** (`115 modules transformed`, zero chunk-size warnings: `StaffPanel` `4.90 kB`, `react` `51.35 kB`, `supabase` `228.59 kB`, `index` `397.79 kB`, CSS `33.76 kB`).
- `npm run lint` (`eslint .`): **Passed** (`0` errors, `0` warnings).
- `npm run format:check`: **Passed**.
- `npm test` (`vitest run`): **Passed (`15/15` tests across 4 files)**:
  - `src/features/staff/StaffPanel.test.jsx` (`3/3` passed — role-matrix allowed/denied checks, `order_manager` tab isolation, `customer_support` review moderation, `token_version` session revocation logout)
  - `src/App.test.jsx` (`4/4` passed)
  - `src/features/storefront/Storefront.test.jsx` (`4/4` passed)
  - `src/lib/adminDomain.test.js` (`4/4` passed)
