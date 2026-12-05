# ELORIA — Deployment

> **Status:** Local `.env` configured (gitignored). Hosting/CI/CD remains `PENDING`.

## Manual Supabase Checklist
1. Execute `database_setup.sql` in Supabase SQL Editor.
2. Run verification queries (Section 12 of `database_setup.sql`).
3. Create initial Admin user in Supabase Auth and insert `role = 'super_admin'` into `public.users`.
4. `.env` holds `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` (never commit `.env` or expose `service_role` keys in client code).
