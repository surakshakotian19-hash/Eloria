# ELORIA — Deployment

> **Status:** Local `.env` configured (gitignored). GitHub repository connected (`origin/main`) and Vercel SPA build configuration added in `vercel.json` (`outputDirectory: "dist"`, SPA rewrite to `/index.html`).

## Manual Vercel & Supabase Checklist
1. Execute `database_setup.sql` (and `database_phase2_customer.sql`) in Supabase SQL Editor.
2. Run verification queries (Section 12 of `database_setup.sql`).
3. Create initial Admin user in Supabase Auth and insert `role = 'super_admin'` into `public.users`.
4. `.env` holds `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` locally (never commit `.env` or expose `service_role` keys in client code); configure those same two `VITE_*` variables in Vercel Project Settings -> Environment Variables.
5. `vercel.json` sets `buildCommand: "npm run build"`, `outputDirectory: "dist"`, and catch-all SPA rewrite to `/index.html` for React Router.
