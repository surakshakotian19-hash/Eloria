# ELORIA — Bugs and Issues

## Open Observations / Pending Manual Actions
1. **Phase 2 SQL Section 6 Sync on Live Supabase:** Core Phase 2 tables were observed live, while Section 6 (`reviews:read` / `reviews:moderate` permissions in `database_phase2_customer.sql`) should be executed in Supabase SQL Editor if not yet applied.
2. **Filename mismatch & missing visual ref:** Canonical design doc is `ref/DESIGN (1).md`; AURELLE reference screenshot is absent from `ref/`.
3. **Logo vs Design Spec Conflict:** `ref/Eloria Timeless Elegance Logo.png` uses 3D metallic gradients and stays reserved for optional hero/packaging while headers use the clean serif `ELORIA` wordmark.
4. **Phase 5 Legal/Tax/Payment/Shipping:** Live payments, statutory GST rates, and courier promises remain `BLOCKED` pending owner approval.
