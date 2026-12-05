-- ============================================================================
-- ELORIA — Consolidated Supabase PostgreSQL Database Setup (Phase 1)
-- ============================================================================
-- Execute this entire script once in the Supabase Dashboard -> SQL Editor.
-- Covers:
--   1. Extensions & Helper Functions
--   2. Domain Constraints & Lookup Tables
--   3. Identity, Staff RBAC, Notifications & Immutable Activity Logs
--   4. Website Settings, Collections, Categories/Subcategories, Suppliers & Catalogue
--   5. Inventory & Immutable Stock Movement Ledger
--   6. Tax (GST/CGST/SGST/IGST) & Shipping Settings (Unconfigured by default)
--   7. Coupons, Banners/Homepage Content, Customers, Orders & Immutable Snapshots
--   8. Database Functions, RPCs & Triggers
--   9. Row Level Security (RLS) Policies
--  10. Supabase Storage Buckets & Storage Policies
--  11. Initial Safe Configuration & [DEMO SEED] Records
--  12. Manual Verification Queries (run after execution)
-- ============================================================================


-- ============================================================================
-- SECTION 1: EXTENSIONS & CORE UTILITY FUNCTIONS
-- ============================================================================
create extension if not exists "pgcrypto";

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create or replace function public.prevent_mutation_on_ledger()
returns trigger
language plpgsql
as $$
begin
  raise exception 'Table % is an append-only immutable ledger; updates and deletes are forbidden.', tg_table_name;
end;
$$;


-- ============================================================================
-- SECTION 2: IDENTITY, STAFF RBAC, NOTIFICATIONS & ACTIVITY LOGS
-- ============================================================================
create table if not exists public.users (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null unique,
  full_name text not null,
  phone text not null default '',
  role text not null default 'customer' check (
    role in (
      'customer',
      'super_admin',
      'product_manager',
      'order_manager',
      'inventory_manager',
      'customer_support'
    )
  ),
  is_active boolean not null default true,
  token_version integer not null default 1 check (token_version >= 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_users_role_active on public.users (role, is_active);

create table if not exists public.role_permissions (
  role text not null check (
    role in (
      'customer',
      'super_admin',
      'product_manager',
      'order_manager',
      'inventory_manager',
      'customer_support'
    )
  ),
  permission text not null,
  primary key (role, permission)
);

-- Security-definer helpers so RLS policies can verify active staff/admin roles without recursion
create or replace function public.current_actor_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select u.role
  from public.users u
  where u.id = auth.uid()
    and u.is_active = true
  limit 1;
$$;

create or replace function public.has_admin_permission(required_permission text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.users u
    join public.role_permissions rp on rp.role = u.role
    where u.id = auth.uid()
      and u.is_active = true
      and u.role <> 'customer'
      and rp.permission = required_permission
  );
$$;

create or replace function public.is_active_staff()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.users u
    where u.id = auth.uid()
      and u.is_active = true
      and u.role <> 'customer'
  );
$$;

create table if not exists public.activity_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.users (id) on delete set null,
  actor_email text not null,
  actor_role text not null,
  action text not null,
  entity_type text not null,
  entity_id text not null,
  before_snapshot jsonb,
  after_snapshot jsonb,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_activity_logs_entity on public.activity_logs (entity_type, entity_id);
create index if not exists idx_activity_logs_created on public.activity_logs (created_at desc);

create table if not exists public.admin_notifications (
  id uuid primary key default gen_random_uuid(),
  notification_type text not null check (
    notification_type in ('low_stock', 'new_order', 'system', 'support')
  ),
  title text not null,
  message text not null,
  entity_type text not null default '',
  entity_id text not null default '',
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_admin_notifications_unread on public.admin_notifications (is_read, created_at desc);


-- ============================================================================
-- SECTION 3: WEBSITE SETTINGS, COLLECTIONS, CATEGORIES & SUPPLIERS
-- ============================================================================
create table if not exists public.website_settings (
  id text primary key default 'default' check (id = 'default'),
  brand_name text not null default 'ELORIA',
  tagline text not null default '',
  support_email text not null default '',
  support_phone text not null default '',
  currency_code char(3) not null default 'INR',
  primary_logo_url text not null default '',
  announcement_text text not null default 'ELORIA Fine Diamond Jewellery',
  maintenance_mode boolean not null default false,
  phase5_locked boolean not null default true,
  updated_at timestamptz not null default now()
);

-- Single-brand ELORIA jewellery collections (adapts Brand/Line management without multi-vendor marketplace)
create table if not exists public.collections (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  brand_line text not null default 'ELORIA',
  description text not null default '',
  hero_image_url text,
  is_featured boolean not null default false,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Hierarchical Categories & Subcategories (parent_id null = Category, non-null = Subcategory)
create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  description text not null default '',
  parent_id uuid references public.categories (id) on delete set null,
  image_url text,
  sort_order integer not null default 0 check (sort_order >= 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_categories_parent on public.categories (parent_id, sort_order);

-- Jewellery Workshops & Diamond Suppliers / Dealers
create table if not exists public.suppliers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  contact_person text not null default '',
  email text not null default '',
  phone text not null default '',
  city text not null default '',
  state text not null default '',
  address text not null default '',
  gstin text not null default '',
  notes text not null default '',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);


-- ============================================================================
-- SECTION 4: PRODUCTS, VARIANTS, DIAMOND ATTRIBUTES, CERTIFICATES & IMAGES
-- ============================================================================
create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null,
  subtitle text not null default '',
  description text not null default '',
  category_id uuid not null references public.categories (id) on delete restrict,
  subcategory_id uuid references public.categories (id) on delete set null,
  collection_id uuid references public.collections (id) on delete set null,
  supplier_id uuid references public.suppliers (id) on delete set null,
  fulfilment_type text not null check (fulfilment_type in ('ready_stock', 'made_to_order')),
  status text not null default 'draft' check (status in ('draft', 'active', 'archived')),
  care_instructions text not null default '',
  is_demo_seed boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_products_category_status on public.products (category_id, status);
create index if not exists idx_products_collection on public.products (collection_id);
create index if not exists idx_products_supplier on public.products (supplier_id);

-- Variants store Metal Type, Purity, Colour, Ring Size, SKU, MRP & Discount-Safe Pricing (in paise)
create table if not exists public.product_variants (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  sku text not null unique,
  metal_type text not null,
  metal_purity text not null,
  metal_color text not null default 'Yellow Gold',
  ring_size text,
  currency_code char(3) not null default 'INR',
  mrp_minor bigint not null check (mrp_minor >= 0),
  selling_price_minor bigint not null check (selling_price_minor >= 0 and selling_price_minor <= mrp_minor),
  discount_amount_minor bigint generated always as (mrp_minor - selling_price_minor) stored,
  made_to_order_lead_days integer check (made_to_order_lead_days is null or made_to_order_lead_days >= 1),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_variants_product on public.product_variants (product_id);

create table if not exists public.diamond_attributes (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null unique references public.products (id) on delete cascade,
  diamond_type text not null check (diamond_type in ('natural', 'lab_grown')),
  carat_weight numeric(6, 3) not null check (carat_weight > 0),
  cut_grade text,
  color_grade text,
  clarity_grade text,
  shape text not null,
  setting_type text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.certificates (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  issuing_authority text not null,
  certificate_number text not null,
  storage_path text,
  report_url text,
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  unique (issuing_authority, certificate_number)
);

create table if not exists public.product_images (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  variant_id uuid references public.product_variants (id) on delete set null,
  storage_path text not null default '',
  public_url text not null,
  alt_text text not null,
  media_role text not null default 'gallery' check (
    media_role in ('primary', 'gallery', 'worn', 'detail')
  ),
  is_primary boolean not null default false,
  sort_order integer not null default 0 check (sort_order >= 0),
  created_at timestamptz not null default now()
);

create index if not exists idx_product_images_product on public.product_images (product_id, sort_order);


-- ============================================================================
-- SECTION 5: INVENTORY & IMMUTABLE STOCK MOVEMENT LEDGER
-- ============================================================================
create table if not exists public.inventory_items (
  variant_id uuid primary key references public.product_variants (id) on delete cascade,
  quantity_on_hand integer not null default 0 check (quantity_on_hand >= 0),
  quantity_reserved integer not null default 0 check (quantity_reserved >= 0),
  low_stock_threshold integer not null default 2 check (low_stock_threshold >= 0),
  updated_at timestamptz not null default now()
);

create table if not exists public.inventory_movements (
  id uuid primary key default gen_random_uuid(),
  variant_id uuid not null references public.product_variants (id) on delete cascade,
  supplier_id uuid references public.suppliers (id) on delete set null,
  movement_type text not null check (
    movement_type in ('restock', 'adjustment', 'reservation', 'release', 'fulfilment')
  ),
  delta integer not null check (delta <> 0),
  reason text not null,
  actor_id uuid references public.users (id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_inventory_movements_variant on public.inventory_movements (variant_id, created_at desc);


-- ============================================================================
-- SECTION 6: TAX (GST/CGST/SGST/IGST) & SHIPPING SETTINGS (UNCONFIGURED DEFAULT)
-- ============================================================================
-- Tax rates stored in basis points (bps): e.g. 300 bps = 3.00%, 150 bps = 1.50%.
-- All rows start inactive/unconfirmed until verified by a tax professional in Phase 5.
create table if not exists public.tax_configs (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  hsn_sac_code text not null default '',
  gst_rate_bps integer not null default 0 check (gst_rate_bps between 0 and 10000),
  cgst_rate_bps integer not null default 0 check (cgst_rate_bps between 0 and 10000),
  sgst_rate_bps integer not null default 0 check (sgst_rate_bps between 0 and 10000),
  igst_rate_bps integer not null default 0 check (igst_rate_bps between 0 and 10000),
  is_gst_registered boolean not null default false,
  gstin text not null default '',
  effective_from date,
  is_active boolean not null default false,
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint chk_tax_split check (cgst_rate_bps + sgst_rate_bps = igst_rate_bps and igst_rate_bps = gst_rate_bps)
);

create table if not exists public.shipping_settings (
  id uuid primary key default gen_random_uuid(),
  method_name text not null,
  courier_partner text not null default '',
  is_insured boolean not null default true,
  requires_signature boolean not null default true,
  currency_code char(3) not null default 'INR',
  flat_fee_minor bigint not null default 0 check (flat_fee_minor >= 0),
  free_shipping_threshold_minor bigint check (
    free_shipping_threshold_minor is null or free_shipping_threshold_minor >= 0
  ),
  estimated_dispatch_days integer check (
    estimated_dispatch_days is null or estimated_dispatch_days >= 1
  ),
  serviceable_regions jsonb not null default '[]'::jsonb,
  is_active boolean not null default false,
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);


-- ============================================================================
-- SECTION 7: COUPONS, BANNERS, CUSTOMERS, ORDERS & IMMUTABLE SNAPSHOTS
-- ============================================================================
create table if not exists public.coupons (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  description text not null default '',
  discount_type text not null check (discount_type in ('percentage', 'fixed_minor')),
  discount_value integer not null check (discount_value > 0),
  currency_code char(3) not null default 'INR',
  min_order_minor bigint not null default 0 check (min_order_minor >= 0),
  max_discount_minor bigint check (max_discount_minor is null or max_discount_minor >= 0),
  max_uses integer check (max_uses is null or max_uses >= 1),
  used_count integer not null default 0 check (used_count >= 0),
  starts_at timestamptz,
  expires_at timestamptz,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint chk_coupon_percentage check (discount_type <> 'percentage' or discount_value <= 90)
);

create table if not exists public.banners_content (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  section_type text not null check (
    section_type in ('announcement', 'hero', 'promo_banner', 'editorial')
  ),
  eyebrow text not null default '',
  title text not null,
  body text not null default '',
  cta_label text not null default '',
  cta_href text not null default '',
  storage_path text not null default '',
  image_url text not null default '',
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.customer_addresses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  label text not null default 'Home',
  recipient_name text not null,
  phone text not null,
  line1 text not null,
  line2 text,
  city text not null,
  state text not null,
  postal_code text not null,
  country_code char(2) not null default 'IN',
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_customer_addresses_user on public.customer_addresses (user_id);

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  order_number text not null unique,
  customer_id uuid references public.users (id) on delete set null,
  customer_email text not null,
  customer_name text not null,
  status text not null default 'pending' check (
    status in (
      'pending',
      'confirmed',
      'in_production',
      'packed',
      'shipped',
      'delivered',
      'cancelled',
      'refund_pending'
    )
  ),
  payment_status text not null default 'phase5_gated' check (
    payment_status in ('unpaid', 'authorized', 'paid', 'refunded', 'phase5_gated')
  ),
  currency_code char(3) not null default 'INR',
  subtotal_minor bigint not null check (subtotal_minor >= 0),
  discount_minor bigint not null default 0 check (discount_minor >= 0),
  tax_total_minor bigint not null default 0 check (tax_total_minor >= 0),
  shipping_minor bigint not null default 0 check (shipping_minor >= 0),
  total_minor bigint not null check (total_minor >= 0),
  coupon_code_snapshot text,
  shipping_address_snapshot jsonb not null default '{}'::jsonb,
  tax_config_snapshot jsonb not null default '{}'::jsonb,
  shipping_method_snapshot jsonb not null default '{}'::jsonb,
  is_demo_seed boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_orders_status_created on public.orders (status, created_at desc);
create index if not exists idx_orders_customer on public.orders (customer_id, created_at desc);

-- Immutable line-item snapshots preserve historical prices, MRP, supplier & tax details
create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  product_id uuid references public.products (id) on delete set null,
  variant_id uuid references public.product_variants (id) on delete set null,
  sku_snapshot text not null,
  product_title_snapshot text not null,
  variant_summary_snapshot text not null,
  supplier_name_snapshot text not null default '',
  mrp_minor_snapshot bigint not null check (mrp_minor_snapshot >= 0),
  unit_price_minor bigint not null check (unit_price_minor >= 0),
  quantity integer not null check (quantity >= 1),
  tax_breakdown_snapshot jsonb not null default '{}'::jsonb,
  line_total_minor bigint not null check (line_total_minor >= 0)
);

create table if not exists public.order_status_history (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  from_status text,
  to_status text not null,
  note text not null default '',
  actor_id uuid references public.users (id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.invoices (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references public.orders (id) on delete cascade,
  invoice_number text not null unique,
  status text not null default 'phase5_gated' check (
    status in ('phase5_gated', 'draft', 'issued', 'void')
  ),
  seller_legal_snapshot jsonb not null default '{}'::jsonb,
  tax_snapshot jsonb not null default '{}'::jsonb,
  total_minor bigint not null check (total_minor >= 0),
  currency_code char(3) not null default 'INR',
  issued_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.customer_support_notes (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid references public.users (id) on delete set null,
  customer_email text not null,
  order_id uuid references public.orders (id) on delete set null,
  author_id uuid references public.users (id) on delete set null,
  note text not null,
  status text not null default 'open' check (status in ('open', 'in_progress', 'resolved')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);


-- ============================================================================
-- SECTION 8: TRIGGERS, LEDGER IMMUTABILITY & TRANSACTIONAL RPC FUNCTIONS
-- ============================================================================
do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'users',
    'website_settings',
    'collections',
    'categories',
    'suppliers',
    'products',
    'product_variants',
    'diamond_attributes',
    'inventory_items',
    'tax_configs',
    'shipping_settings',
    'coupons',
    'banners_content',
    'customer_addresses',
    'orders',
    'customer_support_notes'
  ] loop
    execute format('drop trigger if exists trg_%I_updated_at on public.%I', tbl, tbl);
    execute format(
      'create trigger trg_%I_updated_at before update on public.%I for each row execute function public.set_updated_at()',
      tbl,
      tbl
    );
  end loop;
end $$;

-- Enforce append-only immutability on audit/activity logs and inventory movements
drop trigger if exists trg_activity_logs_immutable on public.activity_logs;
create trigger trg_activity_logs_immutable
  before update or delete on public.activity_logs
  for each row execute function public.prevent_mutation_on_ledger();

drop trigger if exists trg_inventory_movements_immutable on public.inventory_movements;
create trigger trg_inventory_movements_immutable
  before update or delete on public.inventory_movements
  for each row execute function public.prevent_mutation_on_ledger();

-- Auto-create low stock notification whenever inventory drops to or below threshold
create or replace function public.notify_on_low_stock()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sku text;
  v_available integer;
begin
  v_available := new.quantity_on_hand - new.quantity_reserved;
  if v_available <= new.low_stock_threshold then
    select sku into v_sku from public.product_variants where id = new.variant_id;
    insert into public.admin_notifications (
      notification_type,
      title,
      message,
      entity_type,
      entity_id
    )
    values (
      'low_stock',
      'Low stock alert',
      format('SKU %s has %s available units (threshold: %s).', coalesce(v_sku, new.variant_id::text), v_available, new.low_stock_threshold),
      'product_variant',
      new.variant_id::text
    );
  end if;
  return new;
end;
$$;

drop trigger if exists trg_inventory_low_stock_notify on public.inventory_items;
create trigger trg_inventory_low_stock_notify
  after insert or update of quantity_on_hand, quantity_reserved, low_stock_threshold
  on public.inventory_items
  for each row execute function public.notify_on_low_stock();

-- Auto-create notification on new order
create or replace function public.notify_on_new_order()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.admin_notifications (
    notification_type,
    title,
    message,
    entity_type,
    entity_id
  )
  values (
    'new_order',
    format('New order %s', new.order_number),
    format('Order %s placed by %s (%s).', new.order_number, new.customer_name, new.customer_email),
    'order',
    new.id::text
  );
  return new;
end;
$$;

drop trigger if exists trg_orders_new_notify on public.orders;
create trigger trg_orders_new_notify
  after insert on public.orders
  for each row execute function public.notify_on_new_order();

-- Atomic Inventory Adjustment RPC (enforces permission, non-negative stock, ledger & audit log)
create or replace function public.adjust_inventory_stock(
  p_variant_id uuid,
  p_movement_type text,
  p_delta integer,
  p_reason text,
  p_supplier_id uuid default null
)
returns public.inventory_items
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor public.users;
  v_item public.inventory_items;
  v_next_on_hand integer;
begin
  if not public.has_admin_permission('inventory:write') then
    raise exception 'Permission denied: inventory:write required';
  end if;

  if p_delta = 0 then
    raise exception 'Delta cannot be zero';
  end if;

  select * into v_actor from public.users where id = auth.uid();

  select * into v_item
  from public.inventory_items
  where variant_id = p_variant_id
  for update;

  if not found then
    insert into public.inventory_items (variant_id, quantity_on_hand, quantity_reserved, low_stock_threshold)
    values (p_variant_id, 0, 0, 2)
    returning * into v_item;
  end if;

  v_next_on_hand := v_item.quantity_on_hand + p_delta;
  if v_next_on_hand < 0 then
    raise exception 'Adjustment rejected: resulting stock (%) cannot be negative', v_next_on_hand;
  end if;

  update public.inventory_items
  set quantity_on_hand = v_next_on_hand
  where variant_id = p_variant_id
  returning * into v_item;

  insert into public.inventory_movements (variant_id, supplier_id, movement_type, delta, reason, actor_id)
  values (p_variant_id, p_supplier_id, p_movement_type, p_delta, p_reason, auth.uid());

  insert into public.activity_logs (
    actor_id, actor_email, actor_role, action, entity_type, entity_id,
    before_snapshot, after_snapshot
  )
  values (
    auth.uid(),
    coalesce(v_actor.email, 'unknown'),
    coalesce(v_actor.role, 'unknown'),
    'inventory.adjusted',
    'product_variant',
    p_variant_id::text,
    jsonb_build_object('quantity_on_hand', v_next_on_hand - p_delta),
    jsonb_build_object('quantity_on_hand', v_next_on_hand, 'delta', p_delta, 'reason', p_reason)
  );

  return v_item;
end;
$$;

-- Atomic Order Status Transition RPC
create or replace function public.transition_order_status(
  p_order_id uuid,
  p_to_status text,
  p_note text default ''
)
returns public.orders
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor public.users;
  v_order public.orders;
  v_prev_status text;
  v_valid boolean := false;
begin
  if not public.has_admin_permission('orders:write') then
    raise exception 'Permission denied: orders:write required';
  end if;

  select * into v_actor from public.users where id = auth.uid();
  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'Order % not found', p_order_id;
  end if;

  v_prev_status := v_order.status;
  v_valid := case v_prev_status
    when 'pending' then p_to_status in ('confirmed', 'cancelled')
    when 'confirmed' then p_to_status in ('in_production', 'packed', 'cancelled')
    when 'in_production' then p_to_status in ('packed', 'cancelled')
    when 'packed' then p_to_status in ('shipped', 'cancelled')
    when 'shipped' then p_to_status in ('delivered', 'refund_pending')
    when 'delivered' then p_to_status in ('refund_pending')
    when 'cancelled' then p_to_status in ('refund_pending')
    else false
  end;

  if not v_valid then
    raise exception 'Invalid order transition from % to %', v_order.status, p_to_status;
  end if;

  update public.orders
  set status = p_to_status
  where id = p_order_id
  returning * into v_order;

  insert into public.order_status_history (order_id, from_status, to_status, note, actor_id)
  values (p_order_id, v_prev_status, p_to_status, coalesce(p_note, ''), auth.uid());

  insert into public.activity_logs (
    actor_id, actor_email, actor_role, action, entity_type, entity_id,
    after_snapshot
  )
  values (
    auth.uid(),
    coalesce(v_actor.email, 'unknown'),
    coalesce(v_actor.role, 'unknown'),
    'order.status_updated',
    'order',
    p_order_id::text,
    jsonb_build_object('to_status', p_to_status, 'note', coalesce(p_note, ''))
  );

  return v_order;
end;
$$;


-- ============================================================================
-- SECTION 9: ROW LEVEL SECURITY (RLS) POLICIES
-- ============================================================================
alter table public.users enable row level security;
alter table public.role_permissions enable row level security;
alter table public.activity_logs enable row level security;
alter table public.admin_notifications enable row level security;
alter table public.website_settings enable row level security;
alter table public.collections enable row level security;
alter table public.categories enable row level security;
alter table public.suppliers enable row level security;
alter table public.products enable row level security;
alter table public.product_variants enable row level security;
alter table public.diamond_attributes enable row level security;
alter table public.certificates enable row level security;
alter table public.product_images enable row level security;
alter table public.inventory_items enable row level security;
alter table public.inventory_movements enable row level security;
alter table public.tax_configs enable row level security;
alter table public.shipping_settings enable row level security;
alter table public.coupons enable row level security;
alter table public.banners_content enable row level security;
alter table public.customer_addresses enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.order_status_history enable row level security;
alter table public.invoices enable row level security;
alter table public.customer_support_notes enable row level security;

-- Users & Staff Management
create policy "Users read own profile or staff directory"
  on public.users for select
  using (
    auth.uid() = id
    or public.has_admin_permission('staff:read')
    or public.has_admin_permission('customers:read')
  );

create policy "Super admin manages staff users"
  on public.users for all
  using (public.has_admin_permission('staff:write'))
  with check (public.has_admin_permission('staff:write'));

create policy "Staff read role permissions"
  on public.role_permissions for select
  using (public.is_active_staff());

-- Activity Logs & Notifications
create policy "Staff read activity logs"
  on public.activity_logs for select
  using (public.has_admin_permission('audit:read') or public.is_active_staff());

create policy "Staff append activity logs"
  on public.activity_logs for insert
  with check (public.is_active_staff() and actor_id = auth.uid());

create policy "Staff read and mark notifications"
  on public.admin_notifications for select
  using (public.is_active_staff());

create policy "Staff update notifications"
  on public.admin_notifications for update
  using (public.is_active_staff())
  with check (public.is_active_staff());

-- Settings, Tax & Shipping (Super Admin write; Staff read)
create policy "Staff read website settings"
  on public.website_settings for select
  using (public.is_active_staff());

create policy "Super admin manages website settings"
  on public.website_settings for all
  using (public.has_admin_permission('settings:write'))
  with check (public.has_admin_permission('settings:write'));

create policy "Staff read tax configs"
  on public.tax_configs for select
  using (public.has_admin_permission('tax:read'));

create policy "Admin manages tax configs"
  on public.tax_configs for all
  using (public.has_admin_permission('tax:write'))
  with check (public.has_admin_permission('tax:write'));

create policy "Staff read shipping settings"
  on public.shipping_settings for select
  using (public.has_admin_permission('shipping:read'));

create policy "Admin manages shipping settings"
  on public.shipping_settings for all
  using (public.has_admin_permission('shipping:write'))
  with check (public.has_admin_permission('shipping:write'));

-- Catalogue, Collections, Categories, Suppliers & Images
create policy "Staff read catalogue tables"
  on public.collections for select using (public.has_admin_permission('catalogue:read'));
create policy "Staff write collections"
  on public.collections for all
  using (public.has_admin_permission('catalogue:write'))
  with check (public.has_admin_permission('catalogue:write'));

create policy "Staff read categories"
  on public.categories for select using (public.has_admin_permission('catalogue:read'));
create policy "Staff write categories"
  on public.categories for all
  using (public.has_admin_permission('catalogue:write'))
  with check (public.has_admin_permission('catalogue:write'));

create policy "Staff read suppliers"
  on public.suppliers for select using (public.has_admin_permission('suppliers:read'));
create policy "Staff write suppliers"
  on public.suppliers for all
  using (public.has_admin_permission('suppliers:write'))
  with check (public.has_admin_permission('suppliers:write'));

create policy "Staff read products"
  on public.products for select using (public.has_admin_permission('catalogue:read'));
create policy "Staff write products"
  on public.products for all
  using (public.has_admin_permission('catalogue:write'))
  with check (public.has_admin_permission('catalogue:write'));

create policy "Staff read variants"
  on public.product_variants for select using (public.has_admin_permission('catalogue:read'));
create policy "Staff write variants"
  on public.product_variants for all
  using (public.has_admin_permission('catalogue:write'))
  with check (public.has_admin_permission('catalogue:write'));

create policy "Staff read diamond attributes"
  on public.diamond_attributes for select using (public.has_admin_permission('catalogue:read'));
create policy "Staff write diamond attributes"
  on public.diamond_attributes for all
  using (public.has_admin_permission('catalogue:write'))
  with check (public.has_admin_permission('catalogue:write'));

create policy "Staff read certificates"
  on public.certificates for select using (public.has_admin_permission('catalogue:read'));
create policy "Staff write certificates"
  on public.certificates for all
  using (public.has_admin_permission('catalogue:write'))
  with check (public.has_admin_permission('catalogue:write'));

create policy "Staff read product images"
  on public.product_images for select using (public.has_admin_permission('catalogue:read'));
create policy "Staff write product images"
  on public.product_images for all
  using (public.has_admin_permission('catalogue:write'))
  with check (public.has_admin_permission('catalogue:write'));

-- Inventory
create policy "Staff read inventory items"
  on public.inventory_items for select using (public.has_admin_permission('inventory:read'));
create policy "Staff write inventory items"
  on public.inventory_items for all
  using (public.has_admin_permission('inventory:write'))
  with check (public.has_admin_permission('inventory:write'));

create policy "Staff read inventory movements"
  on public.inventory_movements for select using (public.has_admin_permission('inventory:read'));

-- Promotions, Banners & Content
create policy "Staff read coupons"
  on public.coupons for select using (public.has_admin_permission('coupons:read'));
create policy "Staff write coupons"
  on public.coupons for all
  using (public.has_admin_permission('coupons:write'))
  with check (public.has_admin_permission('coupons:write'));

create policy "Staff read banners"
  on public.banners_content for select using (public.has_admin_permission('content:read'));
create policy "Staff write banners"
  on public.banners_content for all
  using (public.has_admin_permission('content:write'))
  with check (public.has_admin_permission('content:write'));

-- Orders, Customers, Support & Invoices
create policy "Staff read orders"
  on public.orders for select using (public.has_admin_permission('orders:read'));
create policy "Staff update orders"
  on public.orders for update
  using (public.has_admin_permission('orders:write'))
  with check (public.has_admin_permission('orders:write'));

create policy "Staff read order items"
  on public.order_items for select using (public.has_admin_permission('orders:read'));
create policy "Staff read order history"
  on public.order_status_history for select using (public.has_admin_permission('orders:read'));
create policy "Staff read invoices"
  on public.invoices for select using (public.has_admin_permission('invoices:read'));

create policy "Staff read customer addresses"
  on public.customer_addresses for select using (public.has_admin_permission('customers:read'));
create policy "Staff read support notes"
  on public.customer_support_notes for select using (public.has_admin_permission('customers:read'));
create policy "Staff write support notes"
  on public.customer_support_notes for all
  using (public.has_admin_permission('customers:write'))
  with check (public.has_admin_permission('customers:write'));


-- ============================================================================
-- SECTION 10: SUPABASE STORAGE BUCKETS & POLICIES
-- ============================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  (
    'eloria-media',
    'eloria-media',
    true,
    5242880,
    array['image/jpeg', 'image/png', 'image/webp', 'image/avif']
  ),
  (
    'eloria-certificates',
    'eloria-certificates',
    false,
    10485760,
    array['application/pdf', 'image/jpeg', 'image/png', 'image/webp']
  )
on conflict (id) do nothing;

drop policy if exists "Public view eloria-media" on storage.objects;
create policy "Public view eloria-media"
  on storage.objects for select
  using (bucket_id = 'eloria-media');

drop policy if exists "Catalogue staff upload eloria-media" on storage.objects;
create policy "Catalogue staff upload eloria-media"
  on storage.objects for insert
  with check (
    bucket_id = 'eloria-media'
    and (public.has_admin_permission('catalogue:write') or public.has_admin_permission('content:write'))
  );

drop policy if exists "Catalogue staff update eloria-media" on storage.objects;
create policy "Catalogue staff update eloria-media"
  on storage.objects for update
  using (
    bucket_id = 'eloria-media'
    and (public.has_admin_permission('catalogue:write') or public.has_admin_permission('content:write'))
  );

drop policy if exists "Catalogue staff delete eloria-media" on storage.objects;
create policy "Catalogue staff delete eloria-media"
  on storage.objects for delete
  using (
    bucket_id = 'eloria-media'
    and (public.has_admin_permission('catalogue:write') or public.has_admin_permission('content:write'))
  );

drop policy if exists "Catalogue staff manage eloria-certificates" on storage.objects;
create policy "Catalogue staff manage eloria-certificates"
  on storage.objects for all
  using (
    bucket_id = 'eloria-certificates'
    and public.has_admin_permission('catalogue:write')
  )
  with check (
    bucket_id = 'eloria-certificates'
    and public.has_admin_permission('catalogue:write')
  );


-- ============================================================================
-- SECTION 11: INITIAL CONFIGURATION & CLEARLY LABELLED [DEMO SEED] DATA
-- ============================================================================
insert into public.website_settings (id, brand_name, currency_code, announcement_text, phase5_locked)
values (
  'default',
  'ELORIA',
  'INR',
  '[DEMO SEED] ELORIA Fine Diamond Jewellery',
  true
)
on conflict (id) do nothing;

-- Least-privilege RBAC Permission Matrix
insert into public.role_permissions (role, permission)
values
  ('super_admin', 'dashboard:read'),
  ('super_admin', 'catalogue:read'),
  ('super_admin', 'catalogue:write'),
  ('super_admin', 'suppliers:read'),
  ('super_admin', 'suppliers:write'),
  ('super_admin', 'inventory:read'),
  ('super_admin', 'inventory:write'),
  ('super_admin', 'pricing:write'),
  ('super_admin', 'tax:read'),
  ('super_admin', 'tax:write'),
  ('super_admin', 'shipping:read'),
  ('super_admin', 'shipping:write'),
  ('super_admin', 'coupons:read'),
  ('super_admin', 'coupons:write'),
  ('super_admin', 'orders:read'),
  ('super_admin', 'orders:write'),
  ('super_admin', 'invoices:read'),
  ('super_admin', 'customers:read'),
  ('super_admin', 'customers:write'),
  ('super_admin', 'content:read'),
  ('super_admin', 'content:write'),
  ('super_admin', 'settings:write'),
  ('super_admin', 'staff:read'),
  ('super_admin', 'staff:write'),
  ('super_admin', 'audit:read'),
  ('product_manager', 'dashboard:read'),
  ('product_manager', 'catalogue:read'),
  ('product_manager', 'catalogue:write'),
  ('product_manager', 'suppliers:read'),
  ('product_manager', 'inventory:read'),
  ('product_manager', 'pricing:write'),
  ('product_manager', 'content:read'),
  ('product_manager', 'content:write'),
  ('order_manager', 'dashboard:read'),
  ('order_manager', 'orders:read'),
  ('order_manager', 'orders:write'),
  ('order_manager', 'customers:read'),
  ('order_manager', 'invoices:read'),
  ('inventory_manager', 'dashboard:read'),
  ('inventory_manager', 'catalogue:read'),
  ('inventory_manager', 'suppliers:read'),
  ('inventory_manager', 'suppliers:write'),
  ('inventory_manager', 'inventory:read'),
  ('inventory_manager', 'inventory:write'),
  ('customer_support', 'dashboard:read'),
  ('customer_support', 'orders:read'),
  ('customer_support', 'customers:read'),
  ('customer_support', 'customers:write'),
  ('customer_support', 'invoices:read')
on conflict do nothing;

-- [DEMO SEED] Categories (Rings, Necklaces, Earrings, Bracelets, Jewellery Sets)
insert into public.categories (slug, name, description, sort_order, is_active)
values
  ('rings', 'Rings', '[DEMO SEED] Solitaire, engagement, and everyday diamond rings.', 1, true),
  ('necklaces', 'Necklaces', '[DEMO SEED] Diamond pendants and necklaces.', 2, true),
  ('earrings', 'Earrings', '[DEMO SEED] Diamond studs, hoops, and drop earrings.', 3, true),
  ('bracelets', 'Bracelets', '[DEMO SEED] Tennis bracelets and fine diamond bangles.', 4, true),
  ('jewellery-sets', 'Jewellery Sets', '[DEMO SEED] Coordinated necklace and earring sets.', 5, true)
on conflict (slug) do nothing;

-- [DEMO SEED] Collections (ELORIA single-brand lines)
insert into public.collections (slug, name, brand_line, description, is_featured, is_active)
values
  ('signature-solitaires', 'Signature Solitaires', 'ELORIA', '[DEMO SEED] Clean architectural diamond settings.', true, true),
  ('lumiere-everyday', 'Lumière Everyday', 'ELORIA', '[DEMO SEED] Lightweight everyday diamond essentials.', true, true)
on conflict (slug) do nothing;

-- [DEMO SEED] Homepage Banners
insert into public.banners_content (slug, section_type, eyebrow, title, body, cta_label, cta_href, is_active, sort_order)
values
  ('top-announcement', 'announcement', 'NOTICE', '[DEMO SEED] ELORIA Fine Diamond Jewellery', 'Natural & lab-grown diamond collections.', '', '', true, 1),
  ('home-hero', 'hero', 'WARM EDITORIAL FINE JEWELLERY', 'Quiet Brilliance in Every Facet', '[DEMO SEED] Editorial showcase banner managed in Admin Panel.', 'Explore Collection', '/shop', true, 2)
on conflict (slug) do nothing;


-- ============================================================================
-- SECTION 12: MANUAL VERIFICATION QUERIES (Run separately to confirm setup)
-- ============================================================================
-- 1. Check created tables and RLS status:
--    select tablename, rowsecurity from pg_tables where schemaname = 'public' order by tablename;
--
-- 2. Check role permissions seed count:
--    select role, count(*) from public.role_permissions group by role order by role;
--
-- 3. Check storage buckets:
--    select id, name, public, file_size_limit from storage.buckets;
--
-- 4. Promote your first Supabase Auth user to super_admin (replace <AUTH_USER_UUID> and email):
--    insert into public.users (id, email, full_name, role, is_active)
--    values ('<AUTH_USER_UUID>', 'owner@yourdomain.com', 'ELORIA Owner', 'super_admin', true)
--    on conflict (id) do update set role = 'super_admin', is_active = true;
-- ============================================================================
