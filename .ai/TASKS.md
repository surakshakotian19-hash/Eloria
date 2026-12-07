# ELORIA — Tasks

## Completed (Phases 1, 2, 4 & Step 8 Code)
- [x] Phase 1: Consolidated `database_setup.sql` + Admin Panel (`/admin/*`)
- [x] Phase 2: Additive `database_phase2_customer.sql` + Customer Storefront (`/*`)
- [x] Phase 4: Dedicated `/staff/*` portal (`StaffPanel.jsx`), `ReviewsModerationCard.jsx`, `assertSessionActive`, Vite code-splitting
- [x] Step 8 SQL: Additive migration `database_phase5_step8.sql` (payment attempts, refunds, webhooks, shipments, invoice sequences, GST/product HSN/business columns, atomic RPCs, RLS)
- [x] Step 8 Backend (`api/*`): `create-order`, `verify`, `failure`, raw-body `webhooks/razorpay`, `admin/refunds`, `admin/payments/reconcile`, `admin/business-status`, `invoices/[orderId]` PDF generator
- [x] Step 8 Storefront & Admin UI: Razorpay Checkout + failure/retry, conditional COD, centralized `VITE_APP_URL` + `/reset-password`, GST breakdown (`CGST+SGST`/`IGST`, inclusive/exclusive), PDF & print invoices, `PaymentsRefundsSection`, shipping activation toggle + pincodes + shipments, business settings

## Remaining Manual Verification & Owner Setup
- [ ] Run `database_phase5_step8.sql` (and verify Section 6 of `database_phase2_customer.sql`) in Supabase SQL Editor
- [ ] Set Vercel Environment Variables (`SUPABASE_SERVICE_ROLE_KEY`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `VITE_RAZORPAY_KEY_ID`, `APP_URL`, `VITE_APP_URL`, optional Resend/email vars)
- [ ] Configure Supabase Auth Site URL & Redirect URLs (`https://eloria-mauve.vercel.app`, `https://eloria-mauve.vercel.app/reset-password`, `https://eloria-mauve.vercel.app/login`)
- [ ] Register Razorpay Test Mode Webhook (`https://eloria-mauve.vercel.app/api/webhooks/razorpay`)
- [ ] Enter legal entity, registered state, GSTIN, approved HSN/GST rates, and shipping rules in Admin Panel before going live
