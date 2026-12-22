-- BARBERSHOP · Schema base
-- Dinheiro em centavos inteiros. Pontos e quantidades inteiros. Datas em timestamptz.

create schema if not exists extensions;
create schema if not exists private;
create extension if not exists pgcrypto with schema extensions;
create extension if not exists pg_trgm with schema extensions;

revoke all on schema private from public;
grant usage on schema private to authenticated, service_role;

-- ---------------------------------------------------------------- privado
-- Chaves de aplicação: nunca expostas pela API. Em produção, mover para o Vault (docs/security.md).
create table private.app_secrets (
  key text primary key,
  value text not null,
  created_at timestamptz not null default now()
);
insert into private.app_secrets (key, value) values
  ('pii_pepper', encode(extensions.gen_random_bytes(32), 'hex')),
  ('pii_key',    encode(extensions.gen_random_bytes(32), 'hex')),
  ('otp_pepper', encode(extensions.gen_random_bytes(32), 'hex'));

-- O padrão é produção. Somente supabase/seed.sql (executado só localmente) muda para 'local'.
create table private.environment (
  singleton boolean primary key default true check (singleton),
  name text not null default 'production' check (name in ('local', 'staging', 'production'))
);
insert into private.environment default values;

create function private.is_local() returns boolean
language sql stable security definer set search_path = '' as
$$ select exists (select 1 from private.environment where name = 'local') $$;

-- Relógio da aplicação. O deslocamento só existe em ambiente local (seeds e testes de expiração).
create function private.clock() returns timestamptz
language sql stable security definer set search_path = '' as $$
  select case when private.is_local()
    then coalesce(nullif(current_setting('app.demo_now', true), '')::timestamptz, now())
    else now() end
$$;

-- ---------------------------------------------------------------- unidade e equipe
create table public.business_units (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  timezone text not null default 'America/Cuiaba',
  logo_path text,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.permissions (
  key text primary key,
  label text not null,
  area text not null
);

create table public.roles (
  key text primary key,
  name text not null,
  description text not null default '',
  privileged boolean not null default false
);

create table public.role_permissions (
  role_key text not null references public.roles on delete cascade,
  permission_key text not null references public.permissions on delete cascade,
  primary key (role_key, permission_key)
);

create table public.staff_members (
  id uuid primary key default gen_random_uuid(),
  unit_id uuid not null references public.business_units,
  auth_user_id uuid unique references auth.users on delete set null,
  full_name text not null check (length(trim(full_name)) >= 2),
  email text not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
create unique index staff_members_email_idx on public.staff_members (lower(email));

create table public.staff_roles (
  staff_id uuid not null references public.staff_members on delete cascade,
  role_key text not null references public.roles,
  primary key (staff_id, role_key)
);

-- Exceções individuais ao perfil (concede ou nega uma permissão específica).
create table public.staff_permission_overrides (
  staff_id uuid not null references public.staff_members on delete cascade,
  permission_key text not null references public.permissions on delete cascade,
  granted boolean not null,
  primary key (staff_id, permission_key)
);

-- ---------------------------------------------------------------- clientes
create table public.customers (
  id uuid primary key default gen_random_uuid(),
  unit_id uuid not null references public.business_units,
  auth_user_id uuid unique references auth.users on delete set null,
  full_name text not null check (length(trim(full_name)) >= 2),
  cpf_masked text not null,
  birth_date date check (birth_date > '1900-01-01'),
  avatar_path text,
  status text not null default 'pending' check (status in ('pending', 'active', 'blocked', 'anonymized')),
  notes text,
  created_at timestamptz not null default private.clock(),
  updated_at timestamptz not null default private.clock()
);
create index customers_name_idx on public.customers using gin (full_name extensions.gin_trgm_ops);
create index customers_unit_idx on public.customers (unit_id, created_at desc);

create table public.customer_phones (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers on delete cascade,
  phone_masked text not null,
  is_primary boolean not null default true,
  verified_at timestamptz,
  verified_by uuid references public.staff_members,
  created_at timestamptz not null default private.clock()
);
create unique index customer_phones_primary_idx on public.customer_phones (customer_id) where is_primary;

-- Identificadores pessoais: HMAC para busca exata + conteúdo cifrado para exibição autorizada.
create table private.customer_identities (
  customer_id uuid primary key references public.customers on delete cascade,
  unit_id uuid not null references public.business_units,
  cpf_hash text not null,
  cpf_encrypted bytea not null,
  unique (unit_id, cpf_hash)
);
create table private.phone_identities (
  phone_id uuid primary key references public.customer_phones on delete cascade,
  phone_hash text not null,
  phone_encrypted bytea not null
);
create index phone_identities_hash_idx on private.phone_identities (phone_hash);

-- ---------------------------------------------------------------- catálogo
create table public.categories (
  id uuid primary key default gen_random_uuid(),
  unit_id uuid not null references public.business_units,
  kind text not null check (kind in ('service', 'product')),
  name text not null,
  is_active boolean not null default true,
  unique (unit_id, kind, name)
);

create table public.suppliers (
  id uuid primary key default gen_random_uuid(),
  unit_id uuid not null references public.business_units,
  name text not null check (length(trim(name)) >= 2),
  document text,
  contact_name text,
  phone text,
  email text,
  notes text,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.services (
  id uuid primary key default gen_random_uuid(),
  unit_id uuid not null references public.business_units,
  category_id uuid references public.categories,
  name text not null check (length(trim(name)) >= 2),
  description text not null default '',
  price_cents integer not null check (price_cents >= 0),
  duration_min integer not null default 30 check (duration_min between 5 and 600),
  points_earned integer not null default 0 check (points_earned >= 0),
  is_haircut boolean not null default false,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  unit_id uuid not null references public.business_units,
  category_id uuid references public.categories,
  supplier_id uuid references public.suppliers,
  name text not null check (length(trim(name)) >= 2),
  description text not null default '',
  image_path text,
  sku text not null,
  barcode text,
  unit_of_measure text not null default 'un',
  cost_cents integer not null default 0 check (cost_cents >= 0),
  price_cents integer not null check (price_cents >= 0),
  points_earned integer not null default 0 check (points_earned >= 0),
  min_stock integer not null default 0 check (min_stock >= 0),
  is_sellable boolean not null default true,
  age_restricted boolean not null default false,
  track_lots boolean not null default false,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (unit_id, sku)
);
create unique index products_barcode_idx on public.products (unit_id, barcode) where barcode is not null;

-- Fonte única do custo em pontos e da disponibilidade para resgate.
create table public.rewards (
  id uuid primary key default gen_random_uuid(),
  unit_id uuid not null references public.business_units,
  category text not null check (category in ('service', 'drink', 'product', 'promo')),
  service_id uuid references public.services,
  product_id uuid references public.products,
  name text not null check (length(trim(name)) >= 2),
  description text not null default '',
  image_path text,
  points_cost integer not null check (points_cost > 0),
  is_goal boolean not null default false,
  is_featured boolean not null default false,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  check (num_nonnulls(service_id, product_id) = 1)
);
create unique index rewards_goal_idx on public.rewards (unit_id) where is_goal;

-- ---------------------------------------------------------------- estoque
create table public.stock_locations (
  id uuid primary key default gen_random_uuid(),
  unit_id uuid not null references public.business_units,
  name text not null,
  is_default boolean not null default false
);
create unique index stock_locations_default_idx on public.stock_locations (unit_id) where is_default;

-- Saldo materializado; sempre reconciliável com inventory_movements.
create table public.stock_levels (
  product_id uuid not null references public.products on delete cascade,
  location_id uuid not null references public.stock_locations,
  on_hand integer not null default 0 check (on_hand >= 0),
  reserved integer not null default 0 check (reserved >= 0),
  updated_at timestamptz not null default now(),
  primary key (product_id, location_id),
  check (reserved <= on_hand)
);

create table public.purchase_orders (
  id uuid primary key default gen_random_uuid(),
  number bigint generated always as identity,
  unit_id uuid not null references public.business_units,
  supplier_id uuid references public.suppliers,
  document text,
  total_cents integer not null check (total_cents >= 0),
  received_at timestamptz not null default private.clock(),
  received_by uuid references public.staff_members,
  idempotency_key text not null unique
);
create table public.purchase_order_items (
  id uuid primary key default gen_random_uuid(),
  purchase_id uuid not null references public.purchase_orders on delete cascade,
  product_id uuid not null references public.products,
  quantity integer not null check (quantity > 0),
  unit_cost_cents integer not null check (unit_cost_cents >= 0),
  lot_code text,
  expires_on date
);

create table public.inventory_counts (
  id uuid primary key default gen_random_uuid(),
  unit_id uuid not null references public.business_units,
  location_id uuid not null references public.stock_locations,
  note text,
  counted_by uuid references public.staff_members,
  divergent_items integer not null default 0,
  created_at timestamptz not null default private.clock(),
  idempotency_key text not null unique
);
create table public.inventory_count_items (
  count_id uuid not null references public.inventory_counts on delete cascade,
  product_id uuid not null references public.products,
  expected integer not null,
  counted integer not null check (counted >= 0),
  primary key (count_id, product_id)
);

-- ---------------------------------------------------------------- caixa e vendas
create table public.payment_methods (
  key text primary key,
  label text not null,
  is_cash boolean not null default false,
  is_active boolean not null default true,
  position integer not null default 0
);

create table public.cash_registers (
  id uuid primary key default gen_random_uuid(),
  unit_id uuid not null references public.business_units,
  name text not null
);
create table public.cash_sessions (
  id uuid primary key default gen_random_uuid(),
  register_id uuid not null references public.cash_registers,
  opened_by uuid not null references public.staff_members,
  opened_at timestamptz not null default private.clock(),
  opening_cents integer not null check (opening_cents >= 0),
  closed_by uuid references public.staff_members,
  closed_at timestamptz,
  expected_cents integer,
  counted_cents integer check (counted_cents >= 0),
  closing_note text
);
create unique index cash_sessions_open_idx on public.cash_sessions (register_id) where closed_at is null;

create table public.sales (
  id uuid primary key default gen_random_uuid(),
  number bigint generated always as identity,
  unit_id uuid not null references public.business_units,
  customer_id uuid references public.customers,
  operator_id uuid not null references public.staff_members,
  cash_session_id uuid references public.cash_sessions,
  status text not null default 'pending' check (status in ('pending', 'paid', 'cancelled', 'refunded')),
  subtotal_cents integer not null check (subtotal_cents >= 0),
  discount_cents integer not null default 0 check (discount_cents >= 0),
  total_cents integer not null check (total_cents >= 0),
  points_earned integer not null default 0,
  points_bonus integer not null default 0,
  note text,
  created_at timestamptz not null default private.clock(),
  paid_at timestamptz,
  cancelled_at timestamptz,
  cancelled_by uuid references public.staff_members,
  cancel_reason text,
  idempotency_key text not null unique,
  check (total_cents = subtotal_cents - discount_cents)
);
create index sales_unit_paid_idx on public.sales (unit_id, paid_at desc);
create index sales_customer_idx on public.sales (customer_id, paid_at desc);

create table public.sale_items (
  id uuid primary key default gen_random_uuid(),
  sale_id uuid not null references public.sales on delete cascade,
  service_id uuid references public.services,
  product_id uuid references public.products,
  professional_id uuid references public.staff_members,
  name text not null,
  quantity integer not null check (quantity between 1 and 999),
  unit_price_cents integer not null check (unit_price_cents >= 0),
  unit_points integer not null default 0 check (unit_points >= 0),
  is_haircut boolean not null default false,
  check (num_nonnulls(service_id, product_id) = 1)
);
create index sale_items_sale_idx on public.sale_items (sale_id);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  sale_id uuid not null references public.sales,
  method_key text not null references public.payment_methods,
  amount_cents integer not null check (amount_cents > 0),
  status text not null default 'confirmed' check (status in ('confirmed', 'refunded')),
  created_at timestamptz not null default private.clock()
);
create index payments_sale_idx on public.payments (sale_id);

create table public.cash_movements (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.cash_sessions,
  kind text not null check (kind in ('sale', 'refund', 'supply', 'withdrawal')),
  amount_cents integer not null check (amount_cents <> 0),
  sale_id uuid references public.sales,
  staff_id uuid not null references public.staff_members,
  reason text,
  created_at timestamptz not null default private.clock()
);
create index cash_movements_session_idx on public.cash_movements (session_id, created_at);

-- ---------------------------------------------------------------- resgates e fidelidade
create table public.redemptions (
  id uuid primary key default gen_random_uuid(),
  unit_id uuid not null references public.business_units,
  customer_id uuid not null references public.customers,
  reward_id uuid not null references public.rewards,
  reward_name text not null,
  product_id uuid references public.products,
  points integer not null check (points > 0),
  code text not null unique,
  -- 'pending' fica disponível para um futuro fluxo com aprovação prévia.
  status text not null default 'reserved' check (status in ('pending', 'reserved', 'completed', 'cancelled', 'expired')),
  age_restricted boolean not null default false,
  created_at timestamptz not null default private.clock(),
  expires_at timestamptz not null,
  expiry_notified_at timestamptz,
  completed_at timestamptz,
  completed_by uuid references public.staff_members,
  cancelled_at timestamptz,
  cancel_reason text,
  idempotency_key text not null,
  unique (customer_id, idempotency_key)
);
create index redemptions_open_idx on public.redemptions (expires_at) where status = 'reserved';
create index redemptions_customer_idx on public.redemptions (customer_id, created_at desc);

create table public.loyalty_wallets (
  customer_id uuid primary key references public.customers on delete cascade,
  balance integer not null default 0 check (balance >= 0),
  reserved integer not null default 0 check (reserved >= 0),
  debt integer not null default 0 check (debt >= 0),
  total_earned integer not null default 0,
  total_used integer not null default 0,
  total_expired integer not null default 0,
  updated_at timestamptz not null default now(),
  check (reserved <= balance)
);

create table public.loyalty_transactions (
  id uuid primary key default gen_random_uuid(),
  seq bigint generated always as identity,
  customer_id uuid not null references public.customers,
  kind text not null check (kind in ('sale_credit', 'promo_credit', 'redemption_debit', 'reserve', 'release', 'reversal', 'debt_settlement', 'adjustment', 'expiration')),
  points integer not null default 0,
  reserved_delta integer not null default 0,
  debt_delta integer not null default 0,
  balance_after integer not null,
  reserved_after integer not null,
  debt_after integer not null,
  sale_id uuid references public.sales,
  redemption_id uuid references public.redemptions,
  staff_id uuid references public.staff_members,
  description text not null,
  created_at timestamptz not null default private.clock(),
  idempotency_key text not null unique
);
create index loyalty_transactions_customer_idx on public.loyalty_transactions (customer_id, seq desc);

-- Campanhas nascem desativadas. A primeira versão executa apenas multiplicadores.
create table public.loyalty_rules (
  id uuid primary key default gen_random_uuid(),
  unit_id uuid not null references public.business_units,
  name text not null,
  multiplier integer not null check (multiplier between 2 and 10),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  is_active boolean not null default false,
  created_at timestamptz not null default now(),
  check (ends_at > starts_at)
);

create table public.inventory_movements (
  id uuid primary key default gen_random_uuid(),
  seq bigint generated always as identity,
  unit_id uuid not null references public.business_units,
  product_id uuid not null references public.products,
  location_id uuid not null references public.stock_locations,
  kind text not null check (kind in ('purchase', 'sale', 'redemption', 'internal_use', 'loss', 'damage', 'return', 'supplier_return', 'adjustment', 'count', 'reserve', 'release')),
  quantity integer not null default 0,
  reserved_delta integer not null default 0,
  on_hand_after integer not null,
  reserved_after integer not null,
  unit_cost_cents integer not null default 0,
  reason text not null,
  document text,
  lot_code text,
  expires_on date,
  sale_id uuid references public.sales,
  redemption_id uuid references public.redemptions,
  purchase_id uuid references public.purchase_orders,
  count_id uuid references public.inventory_counts,
  staff_id uuid references public.staff_members,
  created_at timestamptz not null default private.clock(),
  idempotency_key text not null unique
);
create index inventory_movements_product_idx on public.inventory_movements (product_id, seq desc);
create index inventory_movements_unit_idx on public.inventory_movements (unit_id, created_at desc);

-- ---------------------------------------------------------------- plataforma
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  unit_id uuid not null references public.business_units,
  customer_id uuid references public.customers on delete cascade,  -- null = equipe
  kind text not null,
  title text not null,
  body text not null,
  created_at timestamptz not null default private.clock(),
  read_at timestamptz
);
create index notifications_customer_idx on public.notifications (customer_id, created_at desc);
create index notifications_staff_idx on public.notifications (unit_id, created_at desc) where customer_id is null;

create table public.audit_logs (
  id bigint generated always as identity primary key,
  unit_id uuid references public.business_units,
  staff_id uuid references public.staff_members,
  customer_id uuid,
  operation text not null,
  entity text not null,
  entity_id text,
  before_state jsonb,
  after_state jsonb,
  reason text,
  correlation_id text not null,
  created_at timestamptz not null default private.clock()
);
create index audit_logs_unit_idx on public.audit_logs (unit_id, id desc);

create table public.app_settings (
  unit_id uuid not null references public.business_units,
  key text not null,
  value jsonb not null,
  label text not null,
  primary key (unit_id, key)
);

create table public.data_requests (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers,
  kind text not null check (kind in ('access', 'correction', 'deletion')),
  details text not null default '' check (length(details) <= 1000),
  status text not null default 'open' check (status in ('open', 'done', 'rejected')),
  resolution text,
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  resolved_by uuid references public.staff_members
);

create table private.otp_challenges (
  id uuid primary key default gen_random_uuid(),
  cpf_hash text not null,
  ip_hash text not null,
  customer_id uuid references public.customers on delete cascade, -- null = desafio-isca
  code_hash text,
  attempts integer not null default 0,
  created_at timestamptz not null default private.clock(),
  expires_at timestamptz not null,
  consumed_at timestamptz,
  invalidated_at timestamptz
);
create index otp_challenges_cpf_idx on private.otp_challenges (cpf_hash, created_at desc);
create index otp_challenges_ip_idx on private.otp_challenges (ip_hash, created_at desc);

-- Caixa de saída do MockOTPProvider; só aceita escrita em ambiente local.
create table private.dev_otp_outbox (
  id bigint generated always as identity primary key,
  phone_masked text not null,
  code text not null,
  created_at timestamptz not null default now()
);

create table private.signup_attempts (
  ip_hash text not null,
  created_at timestamptz not null default private.clock()
);
create index signup_attempts_idx on private.signup_attempts (ip_hash, created_at desc);
