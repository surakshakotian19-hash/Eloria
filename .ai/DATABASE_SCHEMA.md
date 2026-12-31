# ELORIA — Database Schema

> **Phase 1 Base Script:** `database_setup.sql` (live on Supabase)
> **Phase 2 Additive Extension:** `database_phase2_customer.sql` (core tables live; verify Section 6 permissions)
> **Step 8 Additive Extension:** `database_phase5_step8.sql` (`PENDING` manual execution in Supabase SQL Editor)

## Step 8 Schema Extensions (`database_phase5_step8.sql`)
1. **Business & Legal Settings (`public.website_settings`):** `legal_name`, `registered_address`, `registered_state`, `gstin`, `invoice_prefix`, `invoice_generation_trigger`, `cod_enabled`, `cod_max_order_minor`, `razorpay_mode`, `gst_configured`.
2. **GST & Product Overrides (`public.tax_configs`, `public.products`):** `pricing_mode` (`exclusive | inclusive`), `tax_category`, `applies_to_shipping`, `tax_rounding_mode` (`half_up | floor`); optional `products.hsn_code` and `products.tax_config_id`.
3. **Shipping Extensions & Shipments (`public.shipping_settings`, `public.shipments`):** `pincode_rules`, `delivery_eta_label`, `made_to_order_extra_days`, `cod_fee_minor`, plus dedicated `shipments` table (`order_id` unique FK, courier, tracking #, tracking URL, status, insured/signature flags).
4. **Orders & Order Items Extensions:** Expanded `payment_status` check (`created`, `pending`, `unpaid`, `authorized`, `paid`, `failed`, `cancelled`, `cod_pending`, `refund_pending`, `partially_refunded`, `refunded`, `phase5_gated`), `payment_method`, `amount_paid_minor`, `amount_refunded_minor`, `gst_supply_type`, `place_of_supply_state`, `billing_address_snapshot`, `razorpay_order_id`, `inventory_reserved`, `cart_cleared`, `coupon_consumed`, `paid_at`, plus per-line HSN/discount/taxable/CGST/SGST/IGST snapshots.
5. **Payment & Webhook Tables:**
   - `public.payment_attempts`: tracks Razorpay/COD attempts per order with unique `razorpay_order_id`, `razorpay_payment_id`, `idempotency_key`, failure reasons, and COD collection metadata.
   - `public.payment_refunds`: tracks partial/full refunds with unique `razorpay_refund_id` and `idempotency_key`.
   - `public.payment_webhook_events`: durable unique `provider_event_id` store for deduplication and retry tracking.
6. **Concurrency-Safe Invoicing & COD RPCs (`public.invoice_sequences`, `public.invoices`):** `next_invoice_number` generates sequential Indian financial-year invoice IDs (`ELR/26-27/00001`); `issue_order_invoice` freezes historical seller, buyer, item, and GST snapshots; `confirm_order_payment` atomically reserves stock, clears bag, consumes coupon, marks order paid, and issues invoice once; `place_cod_customer_order` places verified `cod_pending` orders atomically via PostgreSQL; `confirm_cod_collection` records staff COD collection and calls `confirm_order_payment`.
7. **Permissions & RLS:** Adds `payments:read`, `payments:reconcile`, `refunds:write`, `shipping:manage_shipments`; customers can `SELECT` only their own payments, refunds, shipments, and invoices.
