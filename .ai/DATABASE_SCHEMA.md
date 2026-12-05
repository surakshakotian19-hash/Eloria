# ELORIA — Database Schema

> **Phase 1 Base Script:** `database_setup.sql` (live on Supabase project)
> **Phase 2 Additive Extension:** `database_phase2_customer.sql` (`PENDING` manual execution in Supabase SQL Editor)

## Phase 2 Additive Schema Extensions
1. **`orders.idempotency_key` (`text unique`):** Prevents duplicate customer order submissions on retries/double-clicks.
2. **`wishlists` (`user_id`, `product_id`):** Customer-owned saved products (`auth.uid() = user_id` RLS).
3. **`carts` & `cart_items`:** Authenticated customer persistent shopping bag (`quantity` `1..20`, unique `(cart_id, variant_id)`).
4. **`reviews`:** Customer product reviews (`moderation_status` `'pending' | 'approved' | 'rejected'`, `is_verified_purchase` computed server-side by `submit_product_review` RPC).
5. **Auth Signup Trigger (`handle_new_auth_user`):** Automatically inserts `public.users` with fixed `role = 'customer'` on `auth.users` insert.
6. **Public Storefront & Customer RLS Policies:** Public `SELECT` on active storefront catalogue/banners/settings/approved reviews; customer self-owned RLS on `customer_addresses`, `wishlists`, `carts`, `cart_items`, `reviews`, and `SELECT` on own `orders`/`order_items`/`order_status_history`/`invoices`.
7. **Trusted `SECURITY DEFINER` RPCs:** `update_customer_profile`, `validate_coupon_code`, `place_customer_order`, `submit_product_review`.
