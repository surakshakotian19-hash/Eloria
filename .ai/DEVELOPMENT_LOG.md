# ELORIA — Development Log

## 2026-12-05
- **Live Supabase Check:** Confirmed `categories`, `collections`, `banners_content`, `wishlists`, `carts`, and `reviews` are live under Phase 2 RLS on the owner's Supabase project.
- **Phase 4 Staff Panel & Permissions:** Implemented dedicated `/staff/*` portal (`StaffPanel.jsx`), shared `ReviewsModerationCard.jsx` across `/admin` and `/staff`, added `reviews:read` / `reviews:moderate` permissions in `rbac.js` and `database_phase2_customer.sql`, added `assertSessionActive` session-revocation enforcement, and configured Vite `manualChunks` + `React.lazy` splitting.
- **Verification:** Passed `vite build` (zero chunk warnings), `eslint .`, `prettier --check .`, and `vitest run` (`15/15` tests passing).
- **Vercel Deployment Fix:** Added `vercel.json` configuring `buildCommand: "npm run build"`, `outputDirectory: "dist"`, and SPA rewrite fallback to `/index.html` after Vercel reported `STATIC_BUILD_NO_OUT_DIR` looking for `public`.
