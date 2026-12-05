# ELORIA — Architecture

> **Stack:** Pure JavaScript + React 19 + `react-router-dom` + Vite 7 + Tailwind CSS v4 + Supabase (PostgreSQL + Auth + Storage + RLS + RPCs)

## Route & Module Boundaries
- **Admin Operations (`/admin/*`):** `AdminPanelApp` in `src/App.jsx` + `src/features/admin/*` + `src/services/adminService.js`. Full governance (`staff`, `website_settings`, `tax_configs`, `shipping_settings`, `activity_logs`, `reviews` moderation).
- **Staff Operations (`/staff/*`):** Lazy-loaded `StaffPanelApp` (`src/features/staff/StaffPanel.jsx`) strictly scoped by `role_permissions` (`dashboard`, `catalogue`, `inventory`, `orders`, `customers`, `reviews`) and guarded by `assertSessionActive` (`token_version` + `is_active`).
- **Customer Storefront (`/*`):** Wrapped in `StorefrontProvider` + `StorefrontLayout` (`HomePage`, `CollectionsPage`, `ShopPage`, `ProductDetailPage`, `WishlistPage`, `CartPage`, `CheckoutPage`, `AuthPages`, `AccountPage`, `InfoPages`).
- **Bundle Splitting (`vite.config.js`):** Splits `react` (`react`, `react-dom`, `react-router-dom`), `supabase` (`@supabase/supabase-js`), and lazy-loads `/staff/*`.
