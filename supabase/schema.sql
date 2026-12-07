-- Digital Heroes print platform: schema + RLS. Run in the Supabase SQL editor (new project).
create extension if not exists "pgcrypto";

-- ===== enums =====
create type user_role as enum ('customer', 'admin');
create type order_status as enum ('quote', 'order', 'artwork', 'proof', 'production', 'completed');
create type proof_status as enum ('pending', 'approved', 'changes_requested');

-- ===== profiles (1:1 with auth.users) =====
create table profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  full_name text,
  role user_role not null default 'customer',
  organisation_id uuid, -- future: corporate / multi-account ordering
  created_at timestamptz not null default now()
);

create or replace function handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, email, full_name)
  values (new.id, new.email, new.raw_user_meta_data->>'full_name');
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function handle_new_user();

create or replace function is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role = 'admin');
$$;

-- ===== catalogue =====
create table divisions (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  name text not null,
  blurb text,
  sort int not null default 0
);

-- One row per product. Sizes/materials/discounts live in `config` (jsonb), NOT one row per SKU.
create table products (
  id uuid primary key default gen_random_uuid(),
  division_id uuid not null references divisions(id),
  slug text unique not null,
  name text not null,
  description text,
  config jsonb not null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- ===== designs, orders, proofs, files =====
create table designs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  product_id uuid not null references products(id),
  name text not null,
  data jsonb not null,            -- designer scene (objects, positions, fonts)
  options jsonb,                  -- size/material/etc. it was approved with
  preview_path text,
  approved boolean not null default false,
  created_at timestamptz not null default now()
);

create sequence order_no_seq start 1001;
create table orders (
  id uuid primary key default gen_random_uuid(),
  order_no int not null unique default nextval('order_no_seq'),
  user_id uuid not null references profiles(id),
  product_id uuid not null references products(id),
  design_id uuid references designs(id),
  status order_status not null default 'order',
  options jsonb not null,         -- PriceInput snapshot
  quantity int not null check (quantity > 0),
  currency text not null default 'GBP',
  unit_pence numeric(12,4) not null,
  setup_fee_pence int not null default 0,
  discount_pct numeric(5,2) not null default 0,
  subtotal_pence int not null,    -- ex VAT   } accounting-ready:
  vat_pence int not null,         --          } maps straight to Xero invoice lines
  total_pence int not null,       -- inc VAT
  stripe_session_id text unique,
  stripe_payment_intent text,
  paid_at timestamptz,
  csv_path text,                  -- uploaded variable-data CSV (race numbers etc.)
  reorder_of uuid references orders(id), -- set when placed via one-click reorder
  created_at timestamptz not null default now()
);
create index on orders (user_id);
create index on orders (status);

create table proofs (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders(id) on delete cascade,
  version int not null,           -- v1, v2 ...
  file_path text not null,
  design_snapshot jsonb,
  status proof_status not null default 'pending',
  change_note text,
  approved_by uuid references profiles(id),
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  unique (order_id, version)
);

-- Production output. Customers get NO access (served only via admin-gated server routes).
create table print_files (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders(id) on delete cascade,
  proof_id uuid not null references proofs(id),
  kind text not null check (kind in ('pdf', 'png', 'csv_row', 'zip', 'file')),
  path text not null,             -- OrderID_ProductType_Date_Output
  created_at timestamptz not null default now()
);

-- Approval gate, usable from SQL and from server code.
create or replace function order_files_unlocked(p_order uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from proofs where order_id = p_order and status = 'approved');
$$;

-- ===== RLS =====
alter table profiles    enable row level security;
alter table divisions   enable row level security;
alter table products    enable row level security;
alter table designs     enable row level security;
alter table orders      enable row level security;
alter table proofs      enable row level security;
alter table print_files enable row level security;

-- profiles: see/update own row, but never change own role
create policy profiles_select on profiles for select using (id = auth.uid() or is_admin());
create policy profiles_update on profiles for update
  using (id = auth.uid())
  with check (id = auth.uid() and role = (select role from profiles where id = auth.uid()));
create policy profiles_admin_all on profiles for all using (is_admin()) with check (is_admin());

-- catalogue: public read, admin write
create policy divisions_read on divisions for select using (true);
create policy divisions_admin on divisions for all using (is_admin()) with check (is_admin());
create policy products_read on products for select using (active or is_admin());
create policy products_admin on products for all using (is_admin()) with check (is_admin());

-- designs: owner full access
create policy designs_owner on designs for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy designs_admin_read on designs for select using (is_admin());

-- orders: customers READ their own. Writes happen server-side (Stripe webhook / service role) so prices can't be tampered with.
create policy orders_owner_read on orders for select using (user_id = auth.uid());
create policy orders_admin_all on orders for all using (is_admin()) with check (is_admin());

-- proofs: customers READ proofs on their orders; approve/change-request goes through a server route.
create policy proofs_owner_read on proofs for select
  using (exists (select 1 from orders o where o.id = proofs.order_id and o.user_id = auth.uid()));
create policy proofs_admin_all on proofs for all using (is_admin()) with check (is_admin());

-- print_files: admin only AND only once a proof is approved
create policy print_files_admin_read on print_files for select
  using (is_admin() and order_files_unlocked(order_id));
create policy print_files_admin_write on print_files for insert with check (is_admin());

-- Storage buckets (create in dashboard or here). All private; access via signed URLs from server routes.
insert into storage.buckets (id, name, public) values
  ('artwork', 'artwork', false), ('proofs', 'proofs', false), ('print-files', 'print-files', false)
on conflict do nothing;

-- Customers may upload/read ONLY their own finished artwork + CSV (folder = their user id).
-- proofs / print-files buckets have no customer policies: they are reached only via server routes + signed URLs.
create policy artwork_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'artwork' and (storage.foldername(name))[1] = auth.uid()::text);
create policy artwork_select on storage.objects for select to authenticated
  using (bucket_id = 'artwork' and (storage.foldername(name))[1] = auth.uid()::text);
