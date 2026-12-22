-- BARBERSHOP · Identidade, permissões, auditoria e primitivas de ledger

create function private.fail(p_code text, p_message text) returns void
language plpgsql set search_path = '' as
$$ begin raise exception '%', p_message using errcode = 'P0001', hint = p_code; end $$;

create function private.secret(p_key text) returns text
language sql stable security definer set search_path = '' as
$$ select value from private.app_secrets where key = p_key $$;

create function private.pii_hash(p_value text) returns text
language sql stable security definer set search_path = '' as
$$ select encode(extensions.hmac(p_value, private.secret('pii_pepper'), 'sha256'), 'hex') $$;

create function private.pii_encrypt(p_value text) returns bytea
language sql volatile security definer set search_path = '' as
$$ select extensions.pgp_sym_encrypt(p_value, private.secret('pii_key'), 'cipher-algo=aes256') $$;

create function private.pii_decrypt(p_value bytea) returns text
language sql stable security definer set search_path = '' as
$$ select extensions.pgp_sym_decrypt(p_value, private.secret('pii_key')) $$;

create function private.digits(p_value text) returns text
language sql immutable set search_path = '' as
$$ select regexp_replace(coalesce(p_value, ''), '\D', '', 'g') $$;

create function private.valid_cpf(p_cpf text) returns boolean
language plpgsql immutable set search_path = '' as $$
declare s integer; d integer; n integer;
begin
  if p_cpf !~ '^\d{11}$' or p_cpf ~ '^(\d)\1{10}$' then return false; end if;
  for n in 9..10 loop
    s := 0;
    for i in 1..n loop s := s + substr(p_cpf, i, 1)::int * (n + 2 - i); end loop;
    d := (s * 10) % 11;
    if d = 10 then d := 0; end if;
    if d <> substr(p_cpf, n + 1, 1)::int then return false; end if;
  end loop;
  return true;
end $$;

-- Normaliza para E.164 brasileiro (+55DDXXXXXXXXX); null quando inválido.
create function private.normalize_phone(p_phone text) returns text
language plpgsql immutable set search_path = '' as $$
declare d text := private.digits(p_phone);
begin
  if length(d) = 13 and left(d, 2) = '55' then d := substr(d, 3); end if;
  if d !~ '^[1-9][1-9]9\d{8}$' then return null; end if;
  return '+55' || d;
end $$;

-- ---------------------------------------------------------------- ator atual
create function private.current_staff_id() returns uuid
language sql stable security definer set search_path = '' as
$$ select id from public.staff_members where auth_user_id = auth.uid() and is_active $$;

create function private.current_unit_id() returns uuid
language sql stable security definer set search_path = '' as
$$ select unit_id from public.staff_members where auth_user_id = auth.uid() and is_active $$;

create function private.current_customer_id() returns uuid
language sql stable security definer set search_path = '' as
$$ select id from public.customers where auth_user_id = auth.uid() and status = 'active' $$;

create function private.setting(p_unit uuid, p_key text) returns jsonb
language sql stable security definer set search_path = '' as
$$ select value from public.app_settings where unit_id = p_unit and key = p_key $$;

create function private.has_permission(p_permission text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare v_staff uuid := private.current_staff_id(); v_override boolean;
begin
  if v_staff is null then return false; end if;
  -- MFA opcional para perfis privilegiados: exige sessão aal2 quando ligado.
  if coalesce((private.setting(private.current_unit_id(), 'require_mfa_privileged'))::boolean, false)
     and coalesce(auth.jwt() ->> 'aal', 'aal1') <> 'aal2'
     and exists (select 1 from public.staff_roles sr join public.roles r on r.key = sr.role_key
                 where sr.staff_id = v_staff and r.privileged) then
    return false;
  end if;
  if exists (select 1 from public.staff_roles where staff_id = v_staff and role_key = 'admin') then return true; end if;
  select granted into v_override from public.staff_permission_overrides
   where staff_id = v_staff and permission_key = p_permission;
  if found then return v_override; end if;
  return exists (select 1 from public.staff_roles sr
                 join public.role_permissions rp on rp.role_key = sr.role_key
                 where sr.staff_id = v_staff and rp.permission_key = p_permission);
end $$;

create function private.require_permission(p_permission text) returns uuid
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.has_permission(p_permission) then
    raise exception 'Você não tem permissão para esta operação.' using errcode = '42501', hint = p_permission;
  end if;
  return private.current_staff_id();
end $$;

-- ---------------------------------------------------------------- auditoria e notificações
create function private.correlation_id() returns text
language plpgsql volatile security definer set search_path = '' as $$
declare v text := nullif(current_setting('app.correlation_id', true), '');
begin
  if v is null then
    v := gen_random_uuid()::text;
    perform set_config('app.correlation_id', v, true);
  end if;
  return v;
end $$;

create function private.audit(p_unit uuid, p_operation text, p_entity text, p_entity_id text,
  p_before jsonb default null, p_after jsonb default null, p_reason text default null) returns void
language sql volatile security definer set search_path = '' as $$
  insert into public.audit_logs (unit_id, staff_id, customer_id, operation, entity, entity_id, before_state, after_state, reason, correlation_id)
  values (p_unit, private.current_staff_id(), private.current_customer_id(), p_operation, p_entity, p_entity_id, p_before, p_after, p_reason, private.correlation_id())
$$;

create function private.notify(p_unit uuid, p_customer uuid, p_kind text, p_title text, p_body text) returns void
language sql volatile security definer set search_path = '' as
$$ insert into public.notifications (unit_id, customer_id, kind, title, body) values (p_unit, p_customer, p_kind, p_title, p_body) $$;

-- Ledgers e auditoria só aceitam inserção.
create function private.block_mutation() returns trigger
language plpgsql set search_path = '' as
$$ begin raise exception 'O histórico de % é imutável. Registre um lançamento compensatório.', tg_table_name using errcode = '42501'; end $$;
create trigger immutable before update or delete on public.loyalty_transactions for each row execute function private.block_mutation();
create trigger immutable before update or delete on public.inventory_movements for each row execute function private.block_mutation();
create trigger immutable before update or delete on public.cash_movements for each row execute function private.block_mutation();
create trigger immutable before update or delete on public.audit_logs for each row execute function private.block_mutation();

-- Trigger justificada: catálogo e configurações são editados por CRUD com RLS, então a auditoria
-- e a permissão específica de preço/pontos precisam ser garantidas no próprio banco.
create function private.guard_catalog() returns trigger
language plpgsql security definer set search_path = '' as $$
declare o jsonb := case when tg_op = 'UPDATE' then to_jsonb(old) end; n jsonb := to_jsonb(new); v_op text;
begin
  if o = n then return new; end if;
  if auth.uid() is not null then
    if (n -> 'price_cents') is distinct from (o -> 'price_cents') then perform private.require_permission('catalog.price'); end if;
    if tg_op = 'UPDATE' and (n -> 'points_earned') is distinct from (o -> 'points_earned')
       or tg_op = 'INSERT' and coalesce((n ->> 'points_earned')::int, 0) > 0
    then perform private.require_permission('loyalty.manage'); end if;
  end if;
  v_op := case when tg_op = 'INSERT' then 'create'
    when (n -> 'price_cents') is distinct from (o -> 'price_cents') then 'price_change'
    when (n -> 'points_earned', n -> 'points_cost') is distinct from (o -> 'points_earned', o -> 'points_cost') then 'points_rule_change'
    else 'update' end;
  perform private.audit((n ->> 'unit_id')::uuid, v_op, tg_table_name, coalesce(n ->> 'id', n ->> 'key'), o, n);
  return new;
end $$;
create trigger guard after insert or update on public.services for each row execute function private.guard_catalog();
create trigger guard after insert or update on public.products for each row execute function private.guard_catalog();
create trigger guard after insert or update on public.rewards for each row execute function private.guard_catalog();
create trigger guard after insert or update on public.loyalty_rules for each row execute function private.guard_catalog();
create trigger guard after insert or update on public.app_settings for each row execute function private.guard_catalog();

-- ---------------------------------------------------------------- primitiva: carteira
-- Única porta de escrita em carteiras. Trava a linha, valida e grava o lançamento.
create function private.wallet_apply(
  p_customer uuid, p_kind text, p_points integer, p_reserved integer, p_debt integer,
  p_description text, p_key text, p_sale uuid default null, p_redemption uuid default null
) returns public.loyalty_wallets
language plpgsql security definer set search_path = '' as $$
declare w public.loyalty_wallets;
begin
  insert into public.loyalty_wallets (customer_id) values (p_customer) on conflict do nothing;
  select * into w from public.loyalty_wallets where customer_id = p_customer for update;
  if exists (select 1 from public.loyalty_transactions where idempotency_key = p_key) then return w; end if;
  if w.balance + p_points < 0 or w.reserved + p_reserved < 0 or w.balance + p_points < w.reserved + p_reserved then
    perform private.fail('insufficient_points', 'Saldo de pontos insuficiente.');
  end if;
  update public.loyalty_wallets set
    balance = balance + p_points, reserved = reserved + p_reserved, debt = debt + p_debt,
    total_earned = total_earned + case when p_kind in ('sale_credit', 'promo_credit') or (p_kind = 'adjustment' and p_points > 0) then p_points
                                       when p_kind = 'reversal' then p_points - p_debt else 0 end,
    total_used = total_used + case when p_kind = 'redemption_debit' then -p_points else 0 end,
    total_expired = total_expired + case when p_kind = 'expiration' then -p_points else 0 end,
    updated_at = now()
  where customer_id = p_customer returning * into w;
  insert into public.loyalty_transactions (customer_id, kind, points, reserved_delta, debt_delta, balance_after, reserved_after, debt_after,
    sale_id, redemption_id, staff_id, description, idempotency_key)
  values (p_customer, p_kind, p_points, p_reserved, p_debt, w.balance, w.reserved, w.debt,
    p_sale, p_redemption, private.current_staff_id(), p_description, p_key);
  return w;
end $$;

-- Crédito que quita primeiro uma eventual pendência de estorno.
create function private.wallet_credit(p_customer uuid, p_kind text, p_points integer, p_description text, p_key text, p_sale uuid default null)
returns void language plpgsql security definer set search_path = '' as $$
declare w public.loyalty_wallets; v_settle integer;
begin
  if p_points <= 0 then return; end if;
  w := private.wallet_apply(p_customer, p_kind, p_points, 0, 0, p_description, p_key, p_sale);
  v_settle := least(w.debt, p_points);
  if v_settle > 0 then
    perform private.wallet_apply(p_customer, 'debt_settlement', -v_settle, 0, -v_settle,
      'Compensação de pontos de venda estornada', p_key || ':debt', p_sale);
  end if;
end $$;

-- ---------------------------------------------------------------- primitiva: estoque
create function private.stock_apply(
  p_product uuid, p_kind text, p_quantity integer, p_reserved integer, p_reason text, p_key text,
  p_document text default null, p_sale uuid default null, p_redemption uuid default null,
  p_purchase uuid default null, p_count uuid default null, p_lot text default null, p_expires date default null
) returns public.stock_levels
language plpgsql security definer set search_path = '' as $$
declare s public.stock_levels; p public.products; v_loc uuid; v_was integer;
begin
  select * into p from public.products where id = p_product;
  if not found then perform private.fail('not_found', 'Produto não encontrado.'); end if;
  select id into strict v_loc from public.stock_locations where unit_id = p.unit_id and is_default;
  insert into public.stock_levels (product_id, location_id) values (p_product, v_loc) on conflict do nothing;
  select * into s from public.stock_levels where product_id = p_product and location_id = v_loc for update;
  if exists (select 1 from public.inventory_movements where idempotency_key = p_key) then return s; end if;
  v_was := s.on_hand - s.reserved;
  if s.on_hand + p_quantity < 0 or s.reserved + p_reserved < 0 or s.on_hand + p_quantity < s.reserved + p_reserved then
    perform private.fail('insufficient_stock', format('Estoque insuficiente de %s (disponível: %s).', p.name, v_was));
  end if;
  update public.stock_levels set on_hand = on_hand + p_quantity, reserved = reserved + p_reserved, updated_at = now()
   where product_id = p_product and location_id = v_loc returning * into s;
  insert into public.inventory_movements (unit_id, product_id, location_id, kind, quantity, reserved_delta, on_hand_after, reserved_after,
    unit_cost_cents, reason, document, lot_code, expires_on, sale_id, redemption_id, purchase_id, count_id, staff_id, idempotency_key)
  values (p.unit_id, p_product, v_loc, p_kind, p_quantity, p_reserved, s.on_hand, s.reserved,
    p.cost_cents, p_reason, p_document, p_lot, p_expires, p_sale, p_redemption, p_purchase, p_count, private.current_staff_id(), p_key);
  if v_was > p.min_stock and s.on_hand - s.reserved <= p.min_stock then
    perform private.notify(p.unit_id, null, 'low_stock', 'Estoque baixo', format('%s chegou a %s %s disponíveis.', p.name, s.on_hand - s.reserved, p.unit_of_measure));
  end if;
  return s;
end $$;
