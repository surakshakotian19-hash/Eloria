# ELORIA — Bugs and Issues

## Open Observations / Pending Manual Actions
1. **Phase 2 SQL Not Yet Executed on Live Supabase:** `database_phase2_customer.sql` must be executed manually in Supabase SQL Editor before live anonymous storefront queries, customer registration, wishlist/cart persistence, and `place_customer_order` checkout work against your remote Supabase project.
2. **Missing `git` CLI & repository:** `git` is not installed in `PATH` and `.git/` does not exist.
3. **Filename mismatch & missing visual ref:** Canonical design doc is `ref/DESIGN (1).md`; AURELLE reference screenshot is absent from `ref/`.
4. **Logo vs Design Spec Conflict:** `ref/Eloria Timeless Elegance Logo.png` uses 3D metallic gradients and stays reserved for optional hero/packaging while headers use the clean serif `ELORIA` wordmark.
5. **Phase 5 Legal/Tax/Payment/Shipping:** Live payments, statutory GST rates, and courier promises remain `BLOCKED` pending owner approval.
