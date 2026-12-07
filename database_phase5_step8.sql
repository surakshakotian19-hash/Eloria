-- ============================================================================
-- ELORIA — Step 8: Razorpay Payments, GST, Invoices, Shipping & Production SQL
-- ============================================================================
-- Non-destructive additive migration extending database_setup.sql and
-- database_phase2_customer.sql. Safe to execute in Supabase SQL Editor on an
-- existing ELORIA database without dropping tables or overwriting existing data.
--
-- Includes:
--   1. Business, GST, Product HSN, Shipping & Invoice Extensions
--   2. Orders & Order Items Extensions (GST snapshots, payment & reservation flags)
--   3. New Step 8 Tables: payment_attempts, payment_refunds,
--      payment_webhook_events, shipments, invoice_sequences
--   4. Concurrency-safe Invoice Numbering & Atomic Payment Confirmation RPCs
--   5. Step 8 RBAC Permissions & Strict Row-Level Security (RLS)
-- ============================================================================


-- ============================================================================
-- SECTION 1: ADDITIVE EXTENSIONS TO EXISTING TABLES
-- ============================================================================

-- 1.1 Business & Legal Settings (secrets stay ONLY in backend env vars)
alter table public.website_settings
  add column if not exists legal_name text not null default '',
  add column if not exists registered_address text not null default '',
  add column if not exists registered_state text not null default '',
  add column if not exists gstin text not null default '',
  add column if not exists invoice_prefix text not null default 'ELR',
  add column if not exists invoice_generation_trigger text not null default 'on_payment_capture',
  add column if not exists cod_enabled boolean not null default false,
  add column if not exists cod_max_order_minor bigint,
  add column if not exists razorpay_mode text not null default 'unconfigured',
  add column if not exists gst_configured boolean not null default false;

alter table public.website_settings
  drop constraint if exists website_settings_invoice_trigger_check;
alter table public.website_settings
  add constraint website_settings_invoice_trigger_check
  check (invoice_generation_trigger in ('on_payment_capture', 'manual_or_dispatch'));

alter table public.website_settings
  drop constraint if exists website_settings_cod_max_check;
alter table public.website_settings
  add constraint website_settings_cod_max_check
  check (cod_max_order_minor is null or cod_max_order_minor >= 0);

alter table public.website_settings
  drop constraint if exists website_settings_razorpay_mode_check;
alter table public.website_settings
  add constraint website_settings_razorpay_mode_check
  check (razorpay_mode in ('unconfigured', 'test', 'live'));

-- 1.2 GST / Tax Rules Extensions (inclusive/exclusive, shipping tax, rounding)
alter table public.tax_configs
  add column if not exists pricing_mode text not null default 'exclusive',
  add column if not exists tax_category text not null default 'general',
  add column if not exists applies_to_shipping boolean not null default false,
  add column if not exists tax_rounding_mode text not null default 'half_up';

alter table public.tax_configs
  drop constraint if exists tax_configs_pricing_mode_check;
alter table public.tax_configs
  add constraint tax_configs_pricing_mode_check
  check (pricing_mode in ('exclusive', 'inclusive'));

alter table public.tax_configs
  drop constraint if exists tax_configs_rounding_mode_check;
alter table public.tax_configs
  add constraint tax_configs_rounding_mode_check
  check (tax_rounding_mode in ('half_up', 'floor'));

-- 1.3 Product-specific HSN & Tax Category Override
alter table public.products
  add column if not exists hsn_code text not null default '',
  add column if not exists tax_config_id uuid references public.tax_configs (id) on delete set null;

create index if not exists idx_products_tax_config on public.products (tax_config_id);

-- 1.4 Shipping Settings Extensions (pincode rules, ETAs, MTO buffer, COD fee)
alter table public.shipping_settings
  add column if not exists pincode_rules jsonb not null default '[]'::jsonb,
  add column if not exists delivery_eta_label text not null default '',
  add column if not exists made_to_order_extra_days integer not null default 0,
  add column if not exists cod_fee_minor bigint not null default 0;

alter table public.shipping_settings
  drop constraint if exists shipping_settings_mto_days_check;
alter table public.shipping_settings
  add constraint shipping_settings_mto_days_check
  check (made_to_order_extra_days >= 0);

alter table public.shipping_settings
  drop constraint if exists shipping_settings_cod_fee_check;
alter table public.shipping_settings
  add constraint shipping_settings_cod_fee_check
  check (cod_fee_minor >= 0);

-- 1.5 Orders Extensions (separate payment state machine, GST supply type, snapshots)
alter table public.orders
  drop constraint if exists orders_payment_status_check;
alter table public.orders
  add constraint orders_payment_status_check check (
    payment_status in (
      'created',
      'pending',
      'unpaid',
      'authorized',
      'paid',
      'failed',
      'cancelled',
      'cod_pending',
      'refund_pending',
      'partially_refunded',
      'refunded',
      'phase5_gated'
    )
  );

alter table public.orders
  add column if not exists payment_method text not null default 'razorpay',
  add column if not exists amount_paid_minor bigint not null default 0,
  add column if not exists amount_refunded_minor bigint not null default 0,
  add column if not exists gst_supply_type text not null default 'unconfigured',
  add column if not exists place_of_supply_state text not null default '',
  add column if not exists billing_address_snapshot jsonb not null default '{}'::jsonb,
  add column if not exists razorpay_order_id text unique,
  add column if not exists inventory_reserved boolean not null default false,
  add column if not exists cart_cleared boolean not null default false,
  add column if not exists coupon_consumed boolean not null default false,
  add column if not exists paid_at timestamptz;

alter table public.orders
  drop constraint if exists orders_payment_method_check;
alter table public.orders
  add constraint orders_payment_method_check
  check (payment_method in ('razorpay', 'cod', 'unselected'));

alter table public.orders
  drop constraint if exists orders_amounts_check;
alter table public.orders
  add constraint orders_amounts_check
  check (amount_paid_minor >= 0 and amount_refunded_minor >= 0 and amount_refunded_minor <= amount_paid_minor);

alter table public.orders
  drop constraint if exists orders_gst_supply_type_check;
alter table public.orders
  add constraint orders_gst_supply_type_check
  check (gst_supply_type in ('intra_state', 'inter_state', 'unconfigured'));

-- 1.6 Order Item Line Tax & HSN Snapshots
alter table public.order_items
  add column if not exists hsn_code_snapshot text not null default '',
  add column if not exists discount_minor_snapshot bigint not null default 0,
  add column if not exists taxable_value_minor bigint not null default 0,
  add column if not exists cgst_minor bigint not null default 0,
  add column if not exists sgst_minor bigint not null default 0,
  add column if not exists igst_minor bigint not null default 0;

-- 1.7 Invoices Historical Snapshot Extensions
alter table public.invoices
  add column if not exists invoice_date timestamptz,
  add column if not exists buyer_snapshot jsonb not null default '{}'::jsonb,
  add column if not exists line_items_snapshot jsonb not null default '[]'::jsonb,
  add column if not exists tax_summary_snapshot jsonb not null default '{}'::jsonb,
  add column if not exists shipping_minor bigint not null default 0,
  add column if not exists payment_method text not null default '',
  add column if not exists payment_reference text not null default '',
  add column if not exists created_by uuid references public.users (id) on delete set null;


-- ============================================================================
-- SECTION 2: NEW TABLES FOR PAYMENTS, REFUNDS, WEBHOOKS, INVOICES & SHIPMENTS
-- ============================================================================

create table if not exists public.payment_attempts (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  customer_id uuid references public.users (id) on delete set null,
  attempt_number integer not null default 1 check (attempt_number >= 1),
  provider text not null check (provider in ('razorpay', 'cod')),
  idempotency_key text unique,
  razorpay_order_id text unique,
  razorpay_payment_id text unique,
  razorpay_signature text not null default '',
  payment_method_detail text not null default '',
  amount_minor bigint not null check (amount_minor >= 0),
  currency_code char(3) not null default 'INR',
  status text not null default 'created' check (
    status in (
      'created',
      'pending',
      'authorized',
      'paid',
      'failed',
      'cancelled',
      'cod_pending',
      'refund_pending',
      'partially_refunded',
      'refunded'
    )
  ),
  failure_code text not null default '',
  failure_reason text not null default '',
  provider_payload_safe jsonb not null default '{}'::jsonb,
  confirmed_at timestamptz,
  cod_collected_by uuid references public.users (id) on delete set null,
  cod_collected_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_payment_attempts_order on public.payment_attempts (order_id, created_at desc);
create index if not exists idx_payment_attempts_customer on public.payment_attempts (customer_id, created_at desc);
create index if not exists idx_payment_attempts_status on public.payment_attempts (status, created_at desc);

create table if not exists public.payment_refunds (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  payment_attempt_id uuid not null references public.payment_attempts (id) on delete restrict,
  razorpay_refund_id text unique,
  idempotency_key text not null unique,
  amount_minor bigint not null check (amount_minor > 0),
  currency_code char(3) not null default 'INR',
  reason text not null default '',
  reference text not null default '',
  status text not null default 'pending' check (status in ('pending', 'processed', 'failed')),
  initiated_by uuid references public.users (id) on delete set null,
  provider_error text not null default '',
  processed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_payment_refunds_order on public.payment_refunds (order_id, created_at desc);
create index if not exists idx_payment_refunds_attempt on public.payment_refunds (payment_attempt_id);

create table if not exists public.payment_webhook_events (
  id uuid primary key default gen_random_uuid(),
  provider_event_id text not null unique,
  event_type text not null,
  razorpay_order_id text,
  razorpay_payment_id text,
  razorpay_refund_id text,
  signature_verified boolean not null default false,
  payload jsonb not null,
  processing_status text not null default 'received' check (
    processing_status in ('received', 'processed', 'ignored', 'failed')
  ),
  processing_error text not null default '',
  received_at timestamptz not null default now(),
  processed_at timestamptz
);

create index if not exists idx_webhook_events_status on public.payment_webhook_events (processing_status, received_at desc);
create index if not exists idx_webhook_events_rzp_order on public.payment_webhook_events (razorpay_order_id);

create table if not exists public.shipments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references public.orders (id) on delete cascade,
  shipping_setting_id uuid references public.shipping_settings (id) on delete set null,
  courier_partner text not null default '',
  tracking_number text not null default '',
  tracking_url text not null default '',
  status text not null default 'pending' check (
    status in ('pending', 'dispatched', 'in_transit', 'delivered', 'rto', 'cancelled')
  ),
  is_insured boolean not null default true,
  requires_signature boolean not null default true,
  dispatched_at timestamptz,
  estimated_delivery_at timestamptz,
  delivered_at timestamptz,
  rto_reason text not null default '',
  notes text not null default '',
  updated_by uuid references public.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.invoice_sequences (
  financial_year text primary key,
  last_seq integer not null default 0 check (last_seq >= 0),
  updated_at timestamptz not null default now()
);

-- Updated-at triggers for new mutable tables
do $$
declare
  tbl text;
begin
  foreach tbl in array array['payment_attempts', 'payment_refunds', 'shipments', 'invoice_sequences'] loop
    execute format('drop trigger if exists trg_%I_updated_at on public.%I', tbl, tbl);
    execute format(
      'create trigger trg_%I_updated_at before update on public.%I for each row execute function public.set_updated_at()',
      tbl,
      tbl
    );
  end loop;
end $$;


-- ============================================================================
-- SECTION 3: CONCURRENCY-SAFE INVOICING & ATOMIC PAYMENT CONFIRMATION
-- ============================================================================

-- Generates concurrency-safe Indian financial-year sequential invoice number
create or replace function public.next_invoice_number(
  p_prefix text default 'ELR',
  p_at timestamptz default now()
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_local date := (p_at at time zone 'Asia/Kolkata')::date;
  v_year integer := extract(year from v_local)::integer;
  v_month integer := extract(month from v_local)::integer;
  v_fy_start integer;
  v_fy_label text;
  v_seq integer;
  v_clean_prefix text;
begin
  if v_month >= 4 then
    v_fy_start := v_year;
  else
    v_fy_start := v_year - 1;
  end if;

  v_fy_label := right(v_fy_start::text, 2) || '-' || right((v_fy_start + 1)::text, 2);
  v_clean_prefix := upper(regexp_replace(coalesce(nullif(trim(p_prefix), ''), 'ELR'), '[^A-Za-z0-9_-]', '', 'g'));

  insert into public.invoice_sequences (financial_year, last_seq)
  values (v_fy_label, 1)
  on conflict (financial_year) do update
    set last_seq = public.invoice_sequences.last_seq + 1
  returning last_seq into v_seq;

  return v_clean_prefix || '/' || v_fy_label || '/' || lpad(v_seq::text, 5, '0');
end;
$$;

-- Issues an immutable historical invoice snapshot once per order (idempotent)
create or replace function public.issue_order_invoice(
  p_order_id uuid,
  p_actor_id uuid default null
)
returns public.invoices
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.orders;
  v_settings public.website_settings;
  v_existing public.invoices;
  v_items jsonb;
  v_inv_no text;
  v_seller_snap jsonb;
  v_buyer_snap jsonb;
  v_pay_ref text;
  v_invoice public.invoices;
begin
  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'Order % not found', p_order_id;
  end if;

  select * into v_existing from public.invoices where order_id = p_order_id for update;
  if found and v_existing.status = 'issued' then
    return v_existing;
  end if;

  select * into v_settings from public.website_settings where id = 'default';

  select coalesce(jsonb_agg(jsonb_build_object(
    'product_id', oi.product_id,
    'variant_id', oi.variant_id,
    'sku', oi.sku_snapshot,
    'title', oi.product_title_snapshot,
    'variant', oi.variant_summary_snapshot,
    'hsn_code', oi.hsn_code_snapshot,
    'quantity', oi.quantity,
    'mrp_minor', oi.mrp_minor_snapshot,
    'unit_price_minor', oi.unit_price_minor,
    'discount_minor', oi.discount_minor_snapshot,
    'taxable_value_minor', oi.taxable_value_minor,
    'cgst_minor', oi.cgst_minor,
    'sgst_minor', oi.sgst_minor,
    'igst_minor', oi.igst_minor,
    'tax_breakdown', oi.tax_breakdown_snapshot,
    'line_total_minor', oi.line_total_minor
  ) order by oi.id), '[]'::jsonb)
  into v_items
  from public.order_items oi
  where oi.order_id = p_order_id;

  select coalesce(pa.razorpay_payment_id, pa.razorpay_order_id, v_order.order_number)
  into v_pay_ref
  from public.payment_attempts pa
  where pa.order_id = p_order_id
    and pa.status in ('paid', 'authorized', 'cod_pending')
  order by pa.created_at desc
  limit 1;

  v_inv_no := public.next_invoice_number(coalesce(v_settings.invoice_prefix, 'ELR'), now());

  v_seller_snap := jsonb_build_object(
    'brand_name', coalesce(v_settings.brand_name, 'ELORIA'),
    'legal_name', coalesce(v_settings.legal_name, ''),
    'registered_address', coalesce(v_settings.registered_address, ''),
    'registered_state', coalesce(v_settings.registered_state, ''),
    'gstin', coalesce(v_settings.gstin, ''),
    'support_email', coalesce(v_settings.support_email, ''),
    'support_phone', coalesce(v_settings.support_phone, '')
  );

  v_buyer_snap := jsonb_build_object(
    'customer_id', v_order.customer_id,
    'customer_name', v_order.customer_name,
    'customer_email', v_order.customer_email,
    'shipping_address', v_order.shipping_address_snapshot,
    'billing_address', case when v_order.billing_address_snapshot = '{}'::jsonb
      then v_order.shipping_address_snapshot else v_order.billing_address_snapshot end,
    'place_of_supply_state', v_order.place_of_supply_state,
    'gst_supply_type', v_order.gst_supply_type
  );

  if found then
    update public.invoices
    set
      invoice_number = v_inv_no,
      status = 'issued',
      invoice_date = now(),
      issued_at = now(),
      seller_legal_snapshot = v_seller_snap,
      buyer_snapshot = v_buyer_snap,
      line_items_snapshot = v_items,
      tax_snapshot = v_order.tax_config_snapshot,
      tax_summary_snapshot = v_order.tax_config_snapshot,
      shipping_minor = v_order.shipping_minor,
      total_minor = v_order.total_minor,
      currency_code = v_order.currency_code,
      payment_method = v_order.payment_method,
      payment_reference = coalesce(v_pay_ref, ''),
      created_by = coalesce(p_actor_id, v_order.customer_id)
    where id = v_existing.id
    returning * into v_invoice;
  else
    insert into public.invoices (
      order_id,
      invoice_number,
      status,
      invoice_date,
      issued_at,
      seller_legal_snapshot,
      buyer_snapshot,
      line_items_snapshot,
      tax_snapshot,
      tax_summary_snapshot,
      shipping_minor,
      total_minor,
      currency_code,
      payment_method,
      payment_reference,
      created_by
    )
    values (
      p_order_id,
      v_inv_no,
      'issued',
      now(),
      now(),
      v_seller_snap,
      v_buyer_snap,
      v_items,
      v_order.tax_config_snapshot,
      v_order.tax_config_snapshot,
      v_order.shipping_minor,
      v_order.total_minor,
      v_order.currency_code,
      v_order.payment_method,
      coalesce(v_pay_ref, ''),
      coalesce(p_actor_id, v_order.customer_id)
    )
    returning * into v_invoice;
  end if;

  return v_invoice;
end;
$$;

-- Atomically confirms payment & reserves ready_stock once (idempotent)
create or replace function public.confirm_order_payment(
  p_order_id uuid,
  p_payment_attempt_id uuid,
  p_razorpay_payment_id text default null,
  p_razorpay_signature text default '',
  p_payment_method_detail text default '',
  p_provider_payload jsonb default '{}'::jsonb,
  p_actor_id uuid default null
)
returns public.orders
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.orders;
  v_attempt public.payment_attempts;
  v_settings public.website_settings;
  v_oi record;
  v_inv public.inventory_items;
  v_next_status text;
begin
  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'Order % not found', p_order_id;
  end if;

  select * into v_attempt from public.payment_attempts where id = p_payment_attempt_id for update;
  if not found or v_attempt.order_id <> p_order_id then
    raise exception 'Payment attempt % does not match order %', p_payment_attempt_id, p_order_id;
  end if;

  -- Idempotency: if already paid with same capture, return cleanly
  if v_order.payment_status in ('paid', 'partially_refunded', 'refunded') then
    return v_order;
  end if;

  -- Reserve stock if not yet reserved for this order
  if not v_order.inventory_reserved then
    for v_oi in
      select oi.variant_id, oi.quantity, oi.sku_snapshot, p.fulfilment_type
      from public.order_items oi
      join public.products p on p.id = oi.product_id
      where oi.order_id = p_order_id
    loop
      if v_oi.fulfilment_type = 'ready_stock' then
        select * into v_inv
        from public.inventory_items
        where variant_id = v_oi.variant_id
        for update;

        if not found or (v_inv.quantity_on_hand - v_inv.quantity_reserved) < v_oi.quantity then
          raise exception 'Insufficient ready stock during payment capture for SKU %.', v_oi.sku_snapshot;
        end if;

        update public.inventory_items
        set quantity_reserved = quantity_reserved + v_oi.quantity
        where variant_id = v_oi.variant_id;

        insert into public.inventory_movements (variant_id, movement_type, delta, reason, actor_id)
        values (
          v_oi.variant_id,
          'reservation',
          -v_oi.quantity,
          'Payment confirmed reservation ' || v_order.order_number,
          coalesce(p_actor_id, v_order.customer_id)
        );
      end if;
    end loop;
  end if;

  -- Increment coupon usage once upon verified payment
  if v_order.coupon_code_snapshot is not null and not v_order.coupon_consumed then
    update public.coupons
    set used_count = used_count + 1
    where code = v_order.coupon_code_snapshot;
  end if;

  -- Clear customer bag once upon verified payment
  if not v_order.cart_cleared and v_order.customer_id is not null then
    delete from public.cart_items
    where cart_id in (select id from public.carts where user_id = v_order.customer_id);
  end if;

  update public.payment_attempts
  set
    status = 'paid',
    razorpay_payment_id = coalesce(nullif(trim(coalesce(p_razorpay_payment_id, '')), ''), razorpay_payment_id),
    razorpay_signature = case when length(coalesce(p_razorpay_signature, '')) > 0 then p_razorpay_signature else razorpay_signature end,
    payment_method_detail = case when length(coalesce(p_payment_method_detail, '')) > 0 then p_payment_method_detail else payment_method_detail end,
    provider_payload_safe = coalesce(p_provider_payload, '{}'::jsonb),
    confirmed_at = coalesce(confirmed_at, now())
  where id = p_payment_attempt_id;

  v_next_status := case when v_order.status = 'pending' then 'confirmed' else v_order.status end;

  update public.orders
  set
    status = v_next_status,
    payment_status = 'paid',
    amount_paid_minor = v_attempt.amount_minor,
    inventory_reserved = true,
    coupon_consumed = case when v_order.coupon_code_snapshot is not null then true else coupon_consumed end,
    cart_cleared = true,
    paid_at = coalesce(paid_at, now())
  where id = p_order_id
  returning * into v_order;

  if v_next_status = 'confirmed' then
    insert into public.order_status_history (order_id, from_status, to_status, note, actor_id)
    values (
      p_order_id,
      'pending',
      'confirmed',
      'Payment verified and captured (' || coalesce(nullif(p_razorpay_payment_id, ''), v_attempt.provider) || ').',
      coalesce(p_actor_id, v_order.customer_id)
    );
  end if;

  select * into v_settings from public.website_settings where id = 'default';
  if coalesce(v_settings.invoice_generation_trigger, 'on_payment_capture') = 'on_payment_capture' then
    perform public.issue_order_invoice(p_order_id, p_actor_id);
  end if;

  return v_order;
end;
$$;

-- Safely releases inventory reservations for failed/cancelled unpaid orders
create or replace function public.release_unpaid_order_inventory(
  p_order_id uuid,
  p_reason text default 'Payment failed or cancelled'
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.orders;
  v_oi record;
begin
  select * into v_order from public.orders where id = p_order_id for update;
  if not found or not v_order.inventory_reserved then
    return;
  end if;

  if v_order.payment_status in ('paid', 'authorized', 'cod_pending', 'partially_refunded', 'refunded') then
    return;
  end if;

  for v_oi in
    select oi.variant_id, oi.quantity, p.fulfilment_type
    from public.order_items oi
    join public.products p on p.id = oi.product_id
    where oi.order_id = p_order_id
  loop
    if v_oi.fulfilment_type = 'ready_stock' then
      update public.inventory_items
      set quantity_reserved = greatest(0, quantity_reserved - v_oi.quantity)
      where variant_id = v_oi.variant_id;

      insert into public.inventory_movements (variant_id, movement_type, delta, reason, actor_id)
      values (v_oi.variant_id, 'release', v_oi.quantity, p_reason || ' (' || v_order.order_number || ')', v_order.customer_id);
    end if;
  end loop;

  update public.orders
  set inventory_reserved = false
  where id = p_order_id;
end;
$$;


-- ============================================================================
-- SECTION 4: RBAC PERMISSIONS & STRICT ROW-LEVEL SECURITY (RLS)
-- ============================================================================

insert into public.role_permissions (role, permission)
values
  ('super_admin', 'payments:read'),
  ('super_admin', 'payments:reconcile'),
  ('super_admin', 'refunds:write'),
  ('super_admin', 'shipping:manage_shipments'),
  ('order_manager', 'payments:read'),
  ('order_manager', 'shipping:manage_shipments'),
  ('customer_support', 'payments:read')
on conflict do nothing;

alter table public.payment_attempts enable row level security;
alter table public.payment_refunds enable row level security;
alter table public.payment_webhook_events enable row level security;
alter table public.shipments enable row level security;
alter table public.invoice_sequences enable row level security;

-- Customers can ONLY read their own payments, refunds & shipments (no client writes!)
drop policy if exists "Customers read own payment attempts" on public.payment_attempts;
create policy "Customers read own payment attempts"
  on public.payment_attempts for select
  using (auth.uid() = customer_id);

drop policy if exists "Staff read payment attempts" on public.payment_attempts;
create policy "Staff read payment attempts"
  on public.payment_attempts for select
  using (public.has_admin_permission('payments:read'));

drop policy if exists "Customers read own refunds" on public.payment_refunds;
create policy "Customers read own refunds"
  on public.payment_refunds for select
  using (
    exists (
      select 1 from public.orders o
      where o.id = payment_refunds.order_id and o.customer_id = auth.uid()
    )
  );

drop policy if exists "Staff read payment refunds" on public.payment_refunds;
create policy "Staff read payment refunds"
  on public.payment_refunds for select
  using (public.has_admin_permission('payments:read'));

drop policy if exists "Staff read webhook events" on public.payment_webhook_events;
create policy "Staff read webhook events"
  on public.payment_webhook_events for select
  using (public.has_admin_permission('payments:reconcile') or public.has_admin_permission('audit:read'));

drop policy if exists "Customers read own shipments" on public.shipments;
create policy "Customers read own shipments"
  on public.shipments for select
  using (
    exists (
      select 1 from public.orders o
      where o.id = shipments.order_id and o.customer_id = auth.uid()
    )
  );

drop policy if exists "Staff read shipments" on public.shipments;
create policy "Staff read shipments"
  on public.shipments for select
  using (public.has_admin_permission('orders:read') or public.has_admin_permission('shipping:read'));

drop policy if exists "Staff manage shipments" on public.shipments;
create policy "Staff manage shipments"
  on public.shipments for all
  using (public.has_admin_permission('shipping:manage_shipments') or public.has_admin_permission('orders:write'))
  with check (public.has_admin_permission('shipping:manage_shipments') or public.has_admin_permission('orders:write'));

-- Lock invoice_sequences completely to SECURITY DEFINER / service_role backend
drop policy if exists "Super admin read invoice sequences" on public.invoice_sequences;
create policy "Super admin read invoice sequences"
  on public.invoice_sequences for select
  using (public.has_admin_permission('settings:write'));


-- ============================================================================
-- SECTION 5: VERIFICATION QUERIES (Run after execution to confirm Step 8 DB)
-- ============================================================================
-- select tablename, rowsecurity from pg_tables
--   where schemaname = 'public'
--     and tablename in ('payment_attempts','payment_refunds','payment_webhook_events','shipments','invoice_sequences')
--   order by tablename;
-- select role, permission from public.role_permissions
--   where permission in ('payments:read','payments:reconcile','refunds:write','shipping:manage_shipments')
--   order by role, permission;
-- ============================================================================
