# ELORIA — File Map

## Root Files
- `database_setup.sql`, `database_phase2_customer.sql`, `database_phase5_step8.sql`
- `package.json`, `package-lock.json`, `vite.config.js`, `vercel.json`, `eslint.config.js`, `.prettierrc.json`, `.prettierignore`, `.env.example`, `.gitignore`, `index.html`

## Serverless Backend (`api/`)
- `api/_lib/`: `http.js`, `supabaseAdmin.js`, `razorpay.js`, `email.js`, `invoicePdf.js`
- `api/payments/`: `create-order.js`, `verify.js`, `failure.js`
- `api/webhooks/`: `razorpay.js`
- `api/admin/`: `refunds.js`, `business-status.js`, `payments/reconcile.js`
- `api/invoices/`: `[orderId].js`
- `api/step8.test.js`

## Source (`src/`)
- `src/main.jsx`, `src/App.jsx`, `src/App.test.jsx`
- `src/styles/tokens.css`, `src/styles/global.css`
- `src/lib/`: `supabase.js`, `money.js`, `gst.js`, `gst.test.js`, `appUrl.js`, `rbac.js`, `validators.js`, `adminDomain.test.js`
- `src/services/`: `adminService.js`, `storefrontService.js`
- `src/context/StorefrontContext.jsx`
- `src/components/AdminUI.jsx`
- `src/features/auth/AdminLogin.jsx`
- `src/features/admin/`: `DashboardSection.jsx`, `CatalogueSection.jsx`, `InventoryPricingSection.jsx`, `TaxShippingSection.jsx`, `OrdersCustomersSection.jsx`, `PaymentsRefundsSection.jsx`, `ReviewsModerationCard.jsx`, `ContentSettingsStaffSection.jsx`
- `src/features/staff/`: `StaffPanel.jsx`, `StaffPanel.test.jsx`
- `src/features/storefront/`: `components/*` (including `InvoicePrintModal.jsx`), `pages/*`, `Storefront.test.jsx`
- `src/test/setup.js`

## Reference & AI Memory
- `ref/DESIGN (1).md`, `ref/PROJECT_OVERVIEW.md`, `ref/Eloria Timeless Elegance Logo.png`
- `.ai/` (all 13 markdown documentation files)
