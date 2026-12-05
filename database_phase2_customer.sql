-- ============================================================================
-- ELORIA — Phase 2 Customer Storefront Additive SQL Extension
-- ============================================================================
-- Backward-compatible extension to database_setup.sql.
-- Safe to run on an existing Phase 1 Supabase database without dropping data.
--
-- Includes:
--   1. Additive columns & tables: orders.idempotency_key, wishlists, carts,
--      cart_items, reviews
--   2. Automatic auth.users -> public.users customer profile trigger
--   3. Public storefront read RLS policies & Customer self-access RLS policies
--   4. Trusted SECURITY DEFINER RPCs:
--      - update_customer_profile(p_full_name, p_phone)
--      - validate_coupon_code(p_code, p_subtotal_minor)
--      - place_customer_order(p_address_id, p_items, p_coupon_code, p_idempotency_key)
--   5. Storage read policy for active product/banner media (already public in eloria-media)
-- ============================================================================

-- 1. Additive Column on orders for Duplicate Submission Prevention
alter table public.orders
  add column if not exists idempotency_key text unique;

-- 2. New Customer Tables: wishlists, carts, cart_items, reviews
create table if not exists public.wishlists (
  user_id uuid not null references public.users (id) on delete cascade,
  product_id uuid not null references public.products (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, product_id)
);

create index if not exists idx_wishlists_user on public.wishlists (user_id, created_at desc);

create table if not exists public.carts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.cart_items (
  id uuid primary key default gen_random_uuid(),
  cart_id uuid not null references public.carts (id) on delete cascade,
  variant_id uuid not null references public.product_variants (id) on delete cascade,
  quantity integer not null check (quantity >= 1 and quantity <= 20),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (cart_id, variant_id)
);

create index if not exists idx_cart_items_cart on public.cart_items (cart_id);

create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  customer_id uuid not null references public.users (id) on delete cascade,
  order_id uuid references public.orders (id) on delete set null,
  author_name text not null,
  rating integer not null check (rating between 1 and 5),
  title text not null,
  body text not null,
  moderation_status text not null default 'pending' check (
    moderation_status in ('pending', 'approved', 'rejected')
  ),
  is_verified_purchase boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (product_id, customer_id)
);

create index if not exists idx_reviews_product_status on public.reviews (product_id, moderation_status);

-- Updated-at triggers for new mutable tables
do $$
declare
  tbl text;
begin
  foreach tbl in array array['carts', 'cart_items', 'reviews'] loop
    execute format('drop trigger if exists trg_%I_updated_at on public.%I', tbl, tbl);
    execute format(
      'create trigger trg_%I_updated_at before update on public.%I for each row execute function public.set_updated_at()',
      tbl,
      tbl
    );
  end loop;
end $$;

-- 3. Automatic Auth -> public.users Customer Profile Trigger (prevents privilege escalation)
create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.users (id, email, full_name, role, is_active)
  values (
    new.id,
    lower(new.email),
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), split_part(new.email, '@', 1)),
    'customer',
    true
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_auth_user();

-- 4. RLS Policies for Public Storefront Read & Customer Self-Service
alter table public.wishlists enable row level security;
alter table public.carts enable row level security;
alter table public.cart_items enable row level security;
alter table public.reviews enable row level security;

-- Public Storefront Read (active published records only)
drop policy if exists "Public read website settings" on public.website_settings;
create policy "Public read website settings"
  on public.website_settings for select
  using (true);

drop policy if exists "Public read active collections" on public.collections;
create policy "Public read active collections"
  on public.collections for select
  using (is_active = true);

drop policy if exists "Public read active categories" on public.categories;
create policy "Public read active categories"
  on public.categories for select
  using (is_active = true);

drop policy if exists "Public read active products" on public.products;
create policy "Public read active products"
  on public.products for select
  using (status = 'active');

drop policy if exists "Public read active product variants" on public.product_variants;
create policy "Public read active product variants"
  on public.product_variants for select
  using (
    is_active = true
    and exists (
      select 1 from public.products p
      where p.id = product_variants.product_id and p.status = 'active'
    )
  );

drop policy if exists "Public read diamond attributes of active products" on public.diamond_attributes;
create policy "Public read diamond attributes of active products"
  on public.diamond_attributes for select
  using (
    exists (
      select 1 from public.products p
      where p.id = diamond_attributes.product_id and p.status = 'active'
    )
  );

drop policy if exists "Public read certificates of active products" on public.certificates;
create policy "Public read certificates of active products"
  on public.certificates for select
  using (
    exists (
      select 1 from public.products p
      where p.id = certificates.product_id and p.status = 'active'
    )
  );

drop policy if exists "Public read product images of active products" on public.product_images;
create policy "Public read product images of active products"
  on public.product_images for select
  using (
    exists (
      select 1 from public.products p
      where p.id = product_images.product_id and p.status = 'active'
    )
  );

drop policy if exists "Public read inventory availability of active products" on public.inventory_items;
create policy "Public read inventory availability of active products"
  on public.inventory_items for select
  using (
    exists (
      select 1
      from public.product_variants pv
      join public.products p on p.id = pv.product_id
      where pv.id = inventory_items.variant_id
        and pv.is_active = true
        and p.status = 'active'
    )
  );

drop policy if exists "Public read active banners" on public.banners_content;
create policy "Public read active banners"
  on public.banners_content for select
  using (is_active = true);

drop policy if exists "Public read active tax configs" on public.tax_configs;
create policy "Public read active tax configs"
  on public.tax_configs for select
  using (is_active = true);

drop policy if exists "Public read active shipping settings" on public.shipping_settings;
create policy "Public read active shipping settings"
  on public.shipping_settings for select
  using (is_active = true);

drop policy if exists "Public read approved reviews" on public.reviews;
create policy "Public read approved reviews"
  on public.reviews for select
  using (moderation_status = 'approved' or auth.uid() = customer_id or public.is_active_staff());

-- Customer Self-Service Policies
drop policy if exists "Customers manage own addresses" on public.customer_addresses;
create policy "Customers manage own addresses"
  on public.customer_addresses for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Customers manage own wishlist" on public.wishlists;
create policy "Customers manage own wishlist"
  on public.wishlists for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Customers manage own cart" on public.carts;
create policy "Customers manage own cart"
  on public.carts for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Customers manage own cart items" on public.cart_items;
create policy "Customers manage own cart items"
  on public.cart_items for all
  using (
    exists (
      select 1 from public.carts c
      where c.id = cart_items.cart_id and c.user_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.carts c
      where c.id = cart_items.cart_id and c.user_id = auth.uid()
    )
  );

drop policy if exists "Customers read own orders" on public.orders;
create policy "Customers read own orders"
  on public.orders for select
  using (auth.uid() = customer_id);

drop policy if exists "Customers read own order items" on public.order_items;
create policy "Customers read own order items"
  on public.order_items for select
  using (
    exists (
      select 1 from public.orders o
      where o.id = order_items.order_id and o.customer_id = auth.uid()
    )
  );

drop policy if exists "Customers read own order history" on public.order_status_history;
create policy "Customers read own order history"
  on public.order_status_history for select
  using (
    exists (
      select 1 from public.orders o
      where o.id = order_status_history.order_id and o.customer_id = auth.uid()
    )
  );

drop policy if exists "Customers read own invoices" on public.invoices;
create policy "Customers read own invoices"
  on public.invoices for select
  using (
    exists (
      select 1 from public.orders o
      where o.id = invoices.order_id and o.customer_id = auth.uid()
    )
  );

drop policy if exists "Customers create and update own reviews" on public.reviews;
create policy "Customers create and update own reviews"
  on public.reviews for insert
  with check (auth.uid() = customer_id);

drop policy if exists "Customers edit own pending reviews" on public.reviews;
create policy "Customers edit own pending reviews"
  on public.reviews for update
  using (auth.uid() = customer_id)
  with check (auth.uid() = customer_id);

drop policy if exists "Customers delete own reviews" on public.reviews;
create policy "Customers delete own reviews"
  on public.reviews for delete
  using (auth.uid() = customer_id);

drop policy if exists "Staff moderate reviews" on public.reviews;
create policy "Staff moderate reviews"
  on public.reviews for update
  using (public.is_active_staff())
  with check (public.is_active_staff());

-- Allow authenticated customers to submit support inquiries about their own email
drop policy if exists "Customers insert support notes" on public.customer_support_notes;
create policy "Customers insert support notes"
  on public.customer_support_notes for insert
  with check (
    auth.uid() = customer_id
    or public.has_admin_permission('customers:write')
  );

-- 5. Trusted Server-Side Customer & Checkout RPCs (SECURITY DEFINER)

-- Safely update only permitted profile fields (never role, is_active, or token_version)
create or replace function public.update_customer_profile(
  p_full_name text,
  p_phone text default ''
)
returns public.users
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user public.users;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  if length(trim(coalesce(p_full_name, ''))) < 2 then
    raise exception 'Full name must be at least 2 characters';
  end if;

  update public.users
  set
    full_name = trim(p_full_name),
    phone = trim(coalesce(p_phone, ''))
  where id = auth.uid()
  returning * into v_user;

  if not found then
    raise exception 'Customer profile not found';
  end if;

  return v_user;
end;
$$;

-- Server-side coupon validation (never trusts browser discount calculations)
create or replace function public.validate_coupon_code(
  p_code text,
  p_subtotal_minor bigint
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_coupon public.coupons;
  v_discount_minor bigint := 0;
begin
  select * into v_coupon
  from public.coupons
  where code = upper(trim(coalesce(p_code, '')))
    and is_active = true
  limit 1;

  if not found then
    return jsonb_build_object('valid', false, 'reason', 'Coupon code is invalid or inactive.');
  end if;

  if v_coupon.starts_at is not null and now() < v_coupon.starts_at then
    return jsonb_build_object('valid', false, 'reason', 'This promotion has not started yet.');
  end if;

  if v_coupon.expires_at is not null and now() > v_coupon.expires_at then
    return jsonb_build_object('valid', false, 'reason', 'This coupon has expired.');
  end if;

  if v_coupon.max_uses is not null and v_coupon.used_count >= v_coupon.max_uses then
    return jsonb_build_object('valid', false, 'reason', 'Coupon usage limit reached.');
  end if;

  if p_subtotal_minor < v_coupon.min_order_minor then
    return jsonb_build_object('valid', false, 'reason', 'Minimum order amount not met for this coupon.');
  end if;

  if v_coupon.discount_type = 'percentage' then
    v_discount_minor := floor((p_subtotal_minor * v_coupon.discount_value) / 100.0)::bigint;
    if v_coupon.max_discount_minor is not null and v_discount_minor > v_coupon.max_discount_minor then
      v_discount_minor := v_coupon.max_discount_minor;
    end if;
  else
    v_discount_minor := least(p_subtotal_minor, v_coupon.discount_value);
  end if;

  return jsonb_build_object(
    'valid', true,
    'code', v_coupon.code,
    'description', v_coupon.description,
    'discount_type', v_coupon.discount_type,
    'discount_value', v_coupon.discount_value,
    'discount_minor', v_discount_minor
  );
end;
$$;

-- Atomic server-side checkout RPC:
--   - Enforces auth.uid() & address ownership
--   - Recomputes all prices, discounts, active taxes & active shipping from DB
--   - Locks inventory rows FOR UPDATE for ready_stock items to prevent overselling
--   - Prevents duplicate submissions via p_idempotency_key
--   - Keeps payment_status = 'phase5_gated' (no payment gateway capture)
create or replace function public.place_customer_order(
  p_address_id uuid,
  p_items jsonb,
  p_coupon_code text default null,
  p_idempotency_key text default null
)
returns public.orders
language plpgsql
security definer
set search_path = public
as $$
declare
  v_customer public.users;
  v_address public.customer_addresses;
  v_existing_order public.orders;
  v_item jsonb;
  v_variant public.product_variants;
  v_product public.products;
  v_supplier_name text;
  v_inv public.inventory_items;
  v_qty integer;
  v_subtotal_minor bigint := 0;
  v_discount_minor bigint := 0;
  v_tax_total_minor bigint := 0;
  v_shipping_minor bigint := 0;
  v_total_minor bigint := 0;
  v_coupon_check jsonb;
  v_coupon_code_applied text := null;
  v_tax_row public.tax_configs;
  v_tax_snapshot jsonb := jsonb_build_object('status', 'unconfigured_phase5_gated');
  v_ship_row public.shipping_settings;
  v_ship_snapshot jsonb := jsonb_build_object('status', 'unconfigured_phase5_gated');
  v_order public.orders;
  v_order_number text;
begin
  if auth.uid() is null then
    raise exception 'Please sign in to place an order.';
  end if;

  if p_idempotency_key is not null and length(trim(p_idempotency_key)) > 0 then
    select * into v_existing_order
    from public.orders
    where idempotency_key = trim(p_idempotency_key)
      and customer_id = auth.uid()
    limit 1;
    if found then
      return v_existing_order;
    end if;
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Cart cannot be empty.';
  end if;

  select * into v_customer from public.users where id = auth.uid() and is_active = true;
  if not found then
    raise exception 'Active customer profile not found.';
  end if;

  select * into v_address
  from public.customer_addresses
  where id = p_address_id and user_id = auth.uid();
  if not found then
    raise exception 'Selected delivery address was not found.';
  end if;

  -- Pass 1: Lock and validate every item against current DB state
  for v_item in select * from jsonb_array_elements(p_items) loop
    v_qty := coalesce((v_item ->> 'quantity')::integer, 0);
    if v_qty < 1 or v_qty > 20 then
      raise exception 'Invalid item quantity (%). Allowed range is 1 to 20.', v_qty;
    end if;

    select * into v_variant
    from public.product_variants
    where id = (v_item ->> 'variant_id')::uuid
      and is_active = true;
    if not found then
      raise exception 'Selected variant is no longer available.';
    end if;

    select * into v_product
    from public.products
    where id = v_variant.product_id
      and status = 'active';
    if not found then
      raise exception 'Selected product is not active.';
    end if;

    if v_product.fulfilment_type = 'ready_stock' then
      select * into v_inv
      from public.inventory_items
      where variant_id = v_variant.id
      for update;

      if not found or (v_inv.quantity_on_hand - v_inv.quantity_reserved) < v_qty then
        raise exception 'Insufficient ready stock for SKU %.', v_variant.sku;
      end if;
    end if;

    v_subtotal_minor := v_subtotal_minor + (v_variant.selling_price_minor * v_qty);
  end loop;

  -- Coupon validation
  if p_coupon_code is not null and length(trim(p_coupon_code)) > 0 then
    v_coupon_check := public.validate_coupon_code(p_coupon_code, v_subtotal_minor);
    if coalesce((v_coupon_check ->> 'valid')::boolean, false) = false then
      raise exception '%', coalesce(v_coupon_check ->> 'reason', 'Invalid coupon');
    end if;
    v_discount_minor := (v_coupon_check ->> 'discount_minor')::bigint;
    v_coupon_code_applied := v_coupon_check ->> 'code';

    update public.coupons
    set used_count = used_count + 1
    where code = v_coupon_code_applied;
  end if;

  -- Active configured tax (if owner configured & activated one; otherwise 0 / unconfigured)
  select * into v_tax_row
  from public.tax_configs
  where is_active = true
  order by created_at desc
  limit 1;
  if found then
    v_tax_total_minor := floor(((v_subtotal_minor - v_discount_minor) * v_tax_row.gst_rate_bps) / 10000.0)::bigint;
    v_tax_snapshot := jsonb_build_object(
      'name', v_tax_row.name,
      'hsn_sac_code', v_tax_row.hsn_sac_code,
      'gst_rate_bps', v_tax_row.gst_rate_bps,
      'cgst_rate_bps', v_tax_row.cgst_rate_bps,
      'sgst_rate_bps', v_tax_row.sgst_rate_bps,
      'igst_rate_bps', v_tax_row.igst_rate_bps,
      'gstin', v_tax_row.gstin,
      'tax_total_minor', v_tax_total_minor
    );
  end if;

  -- Active configured shipping (if activated; otherwise 0 / unconfigured)
  select * into v_ship_row
  from public.shipping_settings
  where is_active = true
  order by created_at desc
  limit 1;
  if found then
    if v_ship_row.free_shipping_threshold_minor is not null
       and (v_subtotal_minor - v_discount_minor) >= v_ship_row.free_shipping_threshold_minor then
      v_shipping_minor := 0;
    else
      v_shipping_minor := v_ship_row.flat_fee_minor;
    end if;
    v_ship_snapshot := jsonb_build_object(
      'method_name', v_ship_row.method_name,
      'courier_partner', v_ship_row.courier_partner,
      'is_insured', v_ship_row.is_insured,
      'requires_signature', v_ship_row.requires_signature,
      'shipping_minor', v_shipping_minor
    );
  end if;

  v_total_minor := greatest(0, v_subtotal_minor - v_discount_minor) + v_tax_total_minor + v_shipping_minor;
  v_order_number := 'ELR-' || to_char(now(), 'YYMMDD') || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));

  insert into public.orders (
    order_number,
    customer_id,
    customer_email,
    customer_name,
    status,
    payment_status,
    currency_code,
    subtotal_minor,
    discount_minor,
    tax_total_minor,
    shipping_minor,
    total_minor,
    coupon_code_snapshot,
    shipping_address_snapshot,
    tax_config_snapshot,
    shipping_method_snapshot,
    idempotency_key,
    is_demo_seed
  )
  values (
    v_order_number,
    v_customer.id,
    v_customer.email,
    v_customer.full_name,
    'pending',
    'phase5_gated',
    'INR',
    v_subtotal_minor,
    v_discount_minor,
    v_tax_total_minor,
    v_shipping_minor,
    v_total_minor,
    v_coupon_code_applied,
    jsonb_build_object(
      'recipient_name', v_address.recipient_name,
      'phone', v_address.phone,
      'line1', v_address.line1,
      'line2', v_address.line2,
      'city', v_address.city,
      'state', v_address.state,
      'postal_code', v_address.postal_code,
      'country_code', v_address.country_code
    ),
    v_tax_snapshot,
    v_ship_snapshot,
    nullif(trim(coalesce(p_idempotency_key, '')), ''),
    false
  )
  returning * into v_order;

  -- Pass 2: Insert immutable order items & reserve stock
  for v_item in select * from jsonb_array_elements(p_items) loop
    v_qty := (v_item ->> 'quantity')::integer;
    select * into v_variant from public.product_variants where id = (v_item ->> 'variant_id')::uuid;
    select * into v_product from public.products where id = v_variant.product_id;
    select coalesce(name, '') into v_supplier_name from public.suppliers where id = v_product.supplier_id;

    insert into public.order_items (
      order_id,
      product_id,
      variant_id,
      sku_snapshot,
      product_title_snapshot,
      variant_summary_snapshot,
      supplier_name_snapshot,
      mrp_minor_snapshot,
      unit_price_minor,
      quantity,
      tax_breakdown_snapshot,
      line_total_minor
    )
    values (
      v_order.id,
      v_product.id,
      v_variant.id,
      v_variant.sku,
      v_product.title,
      trim(v_variant.metal_color || ' ' || v_variant.metal_type || ' (' || v_variant.metal_purity || ')' ||
        case when v_variant.ring_size is not null then ' · Size ' || v_variant.ring_size else '' end),
      coalesce(v_supplier_name, ''),
      v_variant.mrp_minor,
      v_variant.selling_price_minor,
      v_qty,
      v_tax_snapshot,
      v_variant.selling_price_minor * v_qty
    );

    if v_product.fulfilment_type = 'ready_stock' then
      update public.inventory_items
      set quantity_reserved = quantity_reserved + v_qty
      where variant_id = v_variant.id;

      insert into public.inventory_movements (variant_id, movement_type, delta, reason, actor_id)
      values (v_variant.id, 'reservation', -v_qty, 'Order reservation ' || v_order_number, auth.uid());
    end if;
  end loop;

  insert into public.order_status_history (order_id, from_status, to_status, note, actor_id)
  values (v_order.id, null, 'pending', 'Order placed (payment gated pending Phase 5).', auth.uid());

  insert into public.invoices (
    order_id,
    invoice_number,
    status,
    seller_legal_snapshot,
    tax_snapshot,
    total_minor,
    currency_code
  )
  values (
    v_order.id,
    'GATE-' || v_order_number,
    'phase5_gated',
    jsonb_build_object('status', 'pending_phase5_legal_confirmation'),
    v_tax_snapshot,
    v_total_minor,
    'INR'
  );

  -- Clear authenticated customer cart after successful order placement
  delete from public.cart_items
  where cart_id in (select id from public.carts where user_id = auth.uid());

  return v_order;
end;
$$;

-- 6. Seed Review Moderation Permissions for Phase 4 Staff RBAC
insert into public.role_permissions (role, permission)
values
  ('super_admin', 'reviews:read'),
  ('super_admin', 'reviews:moderate'),
  ('product_manager', 'reviews:read'),
  ('customer_support', 'reviews:read'),
  ('customer_support', 'reviews:moderate')
on conflict do nothing;

-- Helper RPC to submit genuine customer review (verifies purchase server-side)
create or replace function public.submit_product_review(
  p_product_id uuid,
  p_rating integer,
  p_title text,
  p_body text
)
returns public.reviews
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user public.users;
  v_order_id uuid := null;
  v_review public.reviews;
begin
  if auth.uid() is null then
    raise exception 'Please sign in to submit a review.';
  end if;

  if p_rating < 1 or p_rating > 5 then
    raise exception 'Rating must be between 1 and 5.';
  end if;

  select * into v_user from public.users where id = auth.uid() and is_active = true;
  if not found then
    raise exception 'Active customer account required.';
  end if;

  select o.id into v_order_id
  from public.orders o
  join public.order_items oi on oi.order_id = o.id
  where o.customer_id = auth.uid()
    and oi.product_id = p_product_id
    and o.status <> 'cancelled'
  order by o.created_at desc
  limit 1;

  insert into public.reviews (
    product_id,
    customer_id,
    order_id,
    author_name,
    rating,
    title,
    body,
    moderation_status,
    is_verified_purchase
  )
  values (
    p_product_id,
    auth.uid(),
    v_order_id,
    v_user.full_name,
    p_rating,
    trim(p_title),
    trim(p_body),
    'pending',
    v_order_id is not null
  )
  on conflict (product_id, customer_id) do update
  set
    rating = excluded.rating,
    title = excluded.title,
    body = excluded.body,
    moderation_status = 'pending',
    is_verified_purchase = excluded.is_verified_purchase
  returning * into v_review;

  return v_review;
end;
$$;
