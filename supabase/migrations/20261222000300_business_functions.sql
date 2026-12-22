-- BARBERSHOP · Operações de negócio (RPC). Toda escrita sensível passa por aqui.

-- ================================================================ clientes
create function private.create_customer(p_unit uuid, p_name text, p_cpf text, p_phone text, p_birth date) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_cpf text := private.digits(p_cpf); v_phone text := private.normalize_phone(p_phone); v_id uuid; v_phone_id uuid;
begin
  if not private.valid_cpf(v_cpf) then perform private.fail('invalid_cpf', 'CPF inválido.'); end if;
  if v_phone is null then perform private.fail('invalid_phone', 'Informe um celular válido com DDD.'); end if;
  if length(trim(coalesce(p_name, ''))) < 2 then perform private.fail('invalid_name', 'Informe o nome completo.'); end if;
  if exists (select 1 from private.customer_identities where unit_id = p_unit and cpf_hash = private.pii_hash(v_cpf)) then
    perform private.fail('cpf_exists', 'Já existe um cliente com este CPF.');
  end if;
  insert into public.customers (unit_id, full_name, cpf_masked, birth_date)
  values (p_unit, trim(p_name), '***.' || substr(v_cpf, 4, 3) || '.' || substr(v_cpf, 7, 3) || '-**', p_birth) returning id into v_id;
  insert into private.customer_identities values (v_id, p_unit, private.pii_hash(v_cpf), private.pii_encrypt(v_cpf));
  insert into public.customer_phones (customer_id, phone_masked)
  values (v_id, '(' || substr(v_phone, 4, 2) || ') •••••-' || right(v_phone, 4)) returning id into v_phone_id;
  insert into private.phone_identities values (v_phone_id, private.pii_hash(v_phone), private.pii_encrypt(v_phone));
  insert into public.loyalty_wallets (customer_id) values (v_id);
  return v_id;
end $$;

-- Verificação presencial: ativa o cadastro e libera o telefone para receber OTP.
create function private.verify_customer(p_customer uuid, p_staff uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.customer_phones set verified_at = private.clock(), verified_by = p_staff
   where customer_id = p_customer and is_primary and verified_at is null;
  update public.customers set status = 'active', updated_at = private.clock() where id = p_customer and status = 'pending';
end $$;

create function private.staff_customer(p_customer uuid) returns public.customers
language plpgsql stable security definer set search_path = '' as $$
declare c public.customers;
begin
  select * into c from public.customers where id = p_customer and unit_id = private.current_unit_id();
  if not found then perform private.fail('not_found', 'Cliente não encontrado.'); end if;
  return c;
end $$;

create function public.create_customer(p_name text, p_cpf text, p_phone text, p_birth_date date default null, p_verified boolean default false)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_staff uuid := private.require_permission('customers.manage'); v_id uuid; v_unit uuid := private.current_unit_id();
begin
  if p_verified then perform private.require_permission('customers.verify'); end if;
  v_id := private.create_customer(v_unit, p_name, p_cpf, p_phone, p_birth_date);
  if p_verified then perform private.verify_customer(v_id, v_staff); end if;
  perform private.audit(v_unit, 'create', 'customers', v_id::text, null, jsonb_build_object('verified', p_verified));
  return v_id;
end $$;

create function public.update_customer(p_customer uuid, p_name text, p_birth_date date, p_notes text) returns void
language plpgsql security definer set search_path = '' as $$
declare c public.customers;
begin
  perform private.require_permission('customers.manage');
  c := private.staff_customer(p_customer);
  if c.status = 'anonymized' then perform private.fail('anonymized', 'Este cadastro foi anonimizado.'); end if;
  update public.customers set full_name = trim(p_name), birth_date = p_birth_date, notes = nullif(trim(p_notes), ''), updated_at = private.clock() where id = p_customer;
  perform private.audit(c.unit_id, 'update', 'customers', p_customer::text);
end $$;

create function public.verify_customer(p_customer uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_staff uuid := private.require_permission('customers.verify'); c public.customers := private.staff_customer(p_customer);
begin
  perform private.verify_customer(p_customer, v_staff);
  perform private.audit(c.unit_id, 'verify', 'customers', p_customer::text, null, null, 'Conferência presencial de documento e telefone');
end $$;

-- Troca de telefone sempre presencial: encerra as sessões e exige nova verificação.
create function public.change_customer_phone(p_customer uuid, p_phone text, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_staff uuid := private.require_permission('customers.verify'); c public.customers := private.staff_customer(p_customer);
  v_phone text := private.normalize_phone(p_phone); v_old text; v_id uuid;
begin
  if v_phone is null then perform private.fail('invalid_phone', 'Informe um celular válido com DDD.'); end if;
  if length(trim(coalesce(p_reason, ''))) < 5 then perform private.fail('reason_required', 'Informe a justificativa.'); end if;
  if c.status = 'anonymized' then perform private.fail('anonymized', 'Este cadastro foi anonimizado.'); end if;
  select phone_masked into v_old from public.customer_phones where customer_id = p_customer and is_primary;
  update public.customer_phones set is_primary = false where customer_id = p_customer and is_primary;
  insert into public.customer_phones (customer_id, phone_masked, verified_at, verified_by)
  values (p_customer, '(' || substr(v_phone, 4, 2) || ') •••••-' || right(v_phone, 4), private.clock(), v_staff) returning id into v_id;
  insert into private.phone_identities values (v_id, private.pii_hash(v_phone), private.pii_encrypt(v_phone));
  update private.otp_challenges set invalidated_at = private.clock() where customer_id = p_customer and consumed_at is null;
  delete from auth.sessions where user_id = c.auth_user_id;
  perform private.audit(c.unit_id, 'phone_change', 'customers', p_customer::text, jsonb_build_object('phone', v_old),
    jsonb_build_object('phone', '(' || substr(v_phone, 4, 2) || ') •••••-' || right(v_phone, 4)), p_reason);
end $$;

create function public.set_customer_blocked(p_customer uuid, p_blocked boolean, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare c public.customers;
begin
  perform private.require_permission('customers.block');
  c := private.staff_customer(p_customer);
  if length(trim(coalesce(p_reason, ''))) < 5 then perform private.fail('reason_required', 'Informe a justificativa.'); end if;
  if c.status = 'anonymized' then perform private.fail('anonymized', 'Este cadastro foi anonimizado.'); end if;
  update public.customers set updated_at = private.clock(), status = case when p_blocked then 'blocked'
    when exists (select 1 from public.customer_phones where customer_id = p_customer and is_primary and verified_at is not null) then 'active' else 'pending' end
   where id = p_customer;
  if p_blocked then delete from auth.sessions where user_id = c.auth_user_id; end if;
  perform private.audit(c.unit_id, case when p_blocked then 'block' else 'unblock' end, 'customers', p_customer::text,
    jsonb_build_object('status', c.status), null, p_reason);
end $$;

create function public.reveal_customer_cpf(p_customer uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare c public.customers; v text;
begin
  perform private.require_permission('customers.view_cpf');
  c := private.staff_customer(p_customer);
  select private.pii_decrypt(cpf_encrypted) into v from private.customer_identities where customer_id = p_customer;
  perform private.audit(c.unit_id, 'reveal_cpf', 'customers', p_customer::text);
  return v;
end $$;

create function public.search_customers(p_query text default '', p_status text default null, p_limit integer default 20, p_offset integer default 0)
returns table (id uuid, full_name text, cpf_masked text, phone_masked text, phone_verified boolean, status text, created_at timestamptz,
  balance integer, last_visit timestamptz, visits bigint, total bigint)
language plpgsql stable security definer set search_path = '' as $$
declare v_unit uuid := private.current_unit_id(); q text := trim(coalesce(p_query, '')); d text := private.digits(p_query);
  v_cpf text := case when length(d) = 11 then private.pii_hash(d) end; v_phone text := private.pii_hash(coalesce(private.normalize_phone(d), '-'));
begin
  if not (private.has_permission('customers.view') or private.has_permission('sales.create')) then perform private.require_permission('customers.view'); end if;
  return query
  select c.id, c.full_name, c.cpf_masked, ph.phone_masked, ph.verified_at is not null, c.status, c.created_at,
    coalesce(w.balance - w.reserved, 0), v.last_visit, coalesce(v.visits, 0), count(*) over ()
  from public.customers c
  left join public.customer_phones ph on ph.customer_id = c.id and ph.is_primary
  left join public.loyalty_wallets w on w.customer_id = c.id
  left join lateral (select max(s.paid_at) last_visit, count(*) visits from public.sales s where s.customer_id = c.id and s.status = 'paid') v on true
  where c.unit_id = v_unit and c.status <> 'anonymized' and (p_status is null or c.status = p_status)
    and (q = '' or c.full_name ilike '%' || replace(replace(q, '%', ''), '_', '') || '%' and d = ''
      or c.id in (select i.customer_id from private.customer_identities i where i.unit_id = v_unit and i.cpf_hash = v_cpf)
      or ph.id in (select f.phone_id from private.phone_identities f where f.phone_hash = v_phone))
  order by case when q = '' then null else c.full_name end, c.created_at desc
  limit least(greatest(p_limit, 1), 100) offset greatest(p_offset, 0);
end $$;

create function public.customer_overview(p_customer uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare c public.customers;
begin
  perform private.require_permission('customers.view');
  c := private.staff_customer(p_customer);
  return jsonb_build_object(
    'customer', to_jsonb(c) - 'auth_user_id' - 'unit_id',
    'phone', (select jsonb_build_object('masked', phone_masked, 'verified_at', verified_at) from public.customer_phones where customer_id = c.id and is_primary),
    'wallet', (select to_jsonb(w) from public.loyalty_wallets w where w.customer_id = c.id),
    'stats', (select jsonb_build_object('spent_cents', coalesce(sum(total_cents), 0), 'visits', count(*), 'last_visit', max(paid_at), 'ticket_cents', coalesce(round(avg(total_cents)), 0))
              from public.sales where customer_id = c.id and status = 'paid'),
    'top_services', (select coalesce(jsonb_agg(t), '[]') from (select i.name, sum(i.quantity) as quantity from public.sale_items i join public.sales s on s.id = i.sale_id
              where s.customer_id = c.id and s.status = 'paid' and i.service_id is not null group by 1 order by 2 desc limit 4) t));
end $$;

-- ================================================================ fidelidade
create function public.adjust_points(p_customer uuid, p_points integer, p_reason text, p_key text) returns void
language plpgsql security definer set search_path = '' as $$
declare c public.customers; w public.loyalty_wallets; v_before integer;
begin
  perform private.require_permission('loyalty.adjust');
  c := private.staff_customer(p_customer);
  if p_points = 0 or abs(p_points) > 10000 then perform private.fail('invalid_points', 'Informe uma quantidade entre 1 e 10.000 pontos.'); end if;
  if length(trim(coalesce(p_reason, ''))) < 5 then perform private.fail('reason_required', 'Informe a justificativa.'); end if;
  if exists (select 1 from public.loyalty_transactions where idempotency_key = 'adjust:' || p_key) then return; end if;
  select balance into v_before from public.loyalty_wallets where customer_id = p_customer;
  w := private.wallet_apply(p_customer, 'adjustment', p_points, 0, 0, 'Ajuste: ' || trim(p_reason), 'adjust:' || p_key);
  perform private.audit(c.unit_id, 'points_adjustment', 'loyalty_wallets', p_customer::text, jsonb_build_object('balance', v_before), jsonb_build_object('balance', w.balance), p_reason);
end $$;

-- ================================================================ estoque
create function private.unit_product(p_product uuid) returns public.products
language plpgsql stable security definer set search_path = '' as $$
declare p public.products;
begin
  select * into p from public.products where id = p_product and unit_id = private.current_unit_id();
  if not found then perform private.fail('not_found', 'Produto não encontrado.'); end if;
  return p;
end $$;

create function public.receive_purchase(p_supplier uuid, p_document text, p_items jsonb, p_key text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_staff uuid := private.require_permission('inventory.purchase'); v_unit uuid := private.current_unit_id(); v_id uuid; i record; v_n integer := 0;
begin
  perform pg_advisory_xact_lock(hashtextextended('purchase:' || p_key, 0));
  select id into v_id from public.purchase_orders where idempotency_key = p_key;
  if found then return v_id; end if;
  if coalesce(jsonb_array_length(p_items), 0) = 0 then perform private.fail('empty', 'Adicione ao menos um produto.'); end if;
  if p_supplier is not null and not exists (select 1 from public.suppliers where id = p_supplier and unit_id = v_unit) then perform private.fail('not_found', 'Fornecedor não encontrado.'); end if;
  insert into public.purchase_orders (unit_id, supplier_id, document, total_cents, received_by, idempotency_key)
  values (v_unit, p_supplier, nullif(trim(p_document), ''), (select sum((x ->> 'quantity')::int * (x ->> 'unit_cost_cents')::int) from jsonb_array_elements(p_items) x), v_staff, p_key)
  returning id into v_id;
  for i in select * from jsonb_to_recordset(p_items) as x(product_id uuid, quantity int, unit_cost_cents int, lot_code text, expires_on date) order by product_id loop
    if (private.unit_product(i.product_id)).track_lots and (coalesce(trim(i.lot_code), '') = '' or i.expires_on is null) then
      perform private.fail('lot_required', 'Informe lote e validade para produtos com controle de lote.');
    end if;
    v_n := v_n + 1;
    insert into public.purchase_order_items (purchase_id, product_id, quantity, unit_cost_cents, lot_code, expires_on)
    values (v_id, i.product_id, i.quantity, i.unit_cost_cents, nullif(trim(i.lot_code), ''), i.expires_on);
    update public.products set cost_cents = i.unit_cost_cents where id = i.product_id and cost_cents <> i.unit_cost_cents;
    perform private.stock_apply(i.product_id, 'purchase', i.quantity, 0, 'Entrada de mercadoria', 'purchase:' || v_id || ':' || v_n,
      p_document => nullif(trim(p_document), ''), p_purchase => v_id, p_lot => nullif(trim(i.lot_code), ''), p_expires => i.expires_on);
  end loop;
  return v_id;
end $$;

-- p_quantity é sempre positiva; o tipo define o sentido. 'adjustment' aceita sinal.
create function public.move_stock(p_product uuid, p_kind text, p_quantity integer, p_reason text, p_key text) returns void
language plpgsql security definer set search_path = '' as $$
declare p public.products; s public.stock_levels; v_qty integer;
begin
  perform private.require_permission('inventory.adjust');
  p := private.unit_product(p_product);
  if p_kind not in ('internal_use', 'loss', 'damage', 'return', 'supplier_return', 'adjustment') then perform private.fail('invalid_kind', 'Tipo de movimentação inválido.'); end if;
  if p_quantity = 0 or (p_quantity < 0 and p_kind <> 'adjustment') then perform private.fail('invalid_quantity', 'Quantidade inválida.'); end if;
  if length(trim(coalesce(p_reason, ''))) < 5 then perform private.fail('reason_required', 'Informe o motivo.'); end if;
  v_qty := case when p_kind in ('return', 'adjustment') then p_quantity else -p_quantity end;
  if exists (select 1 from public.inventory_movements where idempotency_key = 'move:' || p_key) then return; end if;
  s := private.stock_apply(p_product, p_kind, v_qty, 0, trim(p_reason), 'move:' || p_key);
  perform private.audit(p.unit_id, 'stock_' || p_kind, 'products', p_product::text, jsonb_build_object('on_hand', s.on_hand - v_qty), jsonb_build_object('on_hand', s.on_hand), p_reason);
end $$;

create function public.close_inventory_count(p_items jsonb, p_note text, p_key text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_staff uuid := private.require_permission('inventory.adjust'); v_unit uuid := private.current_unit_id(); v_id uuid; v_loc uuid; i record; v_exp integer; v_div integer := 0;
begin
  perform pg_advisory_xact_lock(hashtextextended('count:' || p_key, 0));
  select id into v_id from public.inventory_counts where idempotency_key = p_key;
  if found then return v_id; end if;
  if coalesce(jsonb_array_length(p_items), 0) = 0 then perform private.fail('empty', 'Informe ao menos uma contagem.'); end if;
  select id into v_loc from public.stock_locations where unit_id = v_unit and is_default;
  insert into public.inventory_counts (unit_id, location_id, note, counted_by, idempotency_key) values (v_unit, v_loc, nullif(trim(p_note), ''), v_staff, p_key) returning id into v_id;
  for i in select * from jsonb_to_recordset(p_items) as x(product_id uuid, counted int) order by product_id loop
    perform private.unit_product(i.product_id);
    insert into public.stock_levels (product_id, location_id) values (i.product_id, v_loc) on conflict do nothing;
    select on_hand into v_exp from public.stock_levels where product_id = i.product_id and location_id = v_loc for update;
    insert into public.inventory_count_items values (v_id, i.product_id, v_exp, i.counted);
    if i.counted <> v_exp then
      v_div := v_div + 1;
      perform private.stock_apply(i.product_id, 'count', i.counted - v_exp, 0, 'Inventário físico', 'count:' || v_id || ':' || i.product_id, p_count => v_id);
    end if;
  end loop;
  update public.inventory_counts set divergent_items = v_div where id = v_id;
  if v_div > 0 then perform private.notify(v_unit, null, 'inventory_divergence', 'Divergência de inventário', v_div || ' produto(s) com contagem diferente do sistema.'); end if;
  perform private.audit(v_unit, 'inventory_count', 'inventory_counts', v_id::text, null, jsonb_build_object('divergent_items', v_div), p_note);
  return v_id;
end $$;

-- ================================================================ caixa
create function private.open_session() returns uuid
language sql stable security definer set search_path = '' as $$
  select s.id from public.cash_sessions s join public.cash_registers r on r.id = s.register_id
  where r.unit_id = private.current_unit_id() and s.closed_at is null order by s.opened_at limit 1
$$;

create function private.session_expected(p_session uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select s.opening_cents + coalesce((select sum(amount_cents) from public.cash_movements where session_id = s.id), 0)::int from public.cash_sessions s where s.id = p_session
$$;

create function public.open_cash_session(p_opening_cents integer) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_staff uuid := private.require_permission('cash.operate'); v_unit uuid := private.current_unit_id(); v_reg uuid; v_id uuid;
begin
  select id into v_reg from public.cash_registers where unit_id = v_unit order by name limit 1 for update;
  if private.open_session() is not null then perform private.fail('session_open', 'Já existe um caixa aberto.'); end if;
  insert into public.cash_sessions (register_id, opened_by, opening_cents) values (v_reg, v_staff, p_opening_cents) returning id into v_id;
  perform private.audit(v_unit, 'cash_open', 'cash_sessions', v_id::text, null, jsonb_build_object('opening_cents', p_opening_cents));
  return v_id;
end $$;

create function public.move_cash(p_kind text, p_amount_cents integer, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_staff uuid := private.require_permission('cash.operate'); v_session uuid := private.open_session();
begin
  if v_session is null then perform private.fail('no_session', 'Abra o caixa antes de continuar.'); end if;
  if p_kind not in ('supply', 'withdrawal') or coalesce(p_amount_cents, 0) <= 0 then perform private.fail('invalid', 'Informe um valor válido.'); end if;
  if length(trim(coalesce(p_reason, ''))) < 3 then perform private.fail('reason_required', 'Informe o motivo.'); end if;
  perform 1 from public.cash_sessions where id = v_session for update;
  if p_kind = 'withdrawal' and private.session_expected(v_session) < p_amount_cents then perform private.fail('insufficient_cash', 'Não há dinheiro suficiente no caixa para esta sangria.'); end if;
  insert into public.cash_movements (session_id, kind, amount_cents, staff_id, reason)
  values (v_session, p_kind, case when p_kind = 'supply' then p_amount_cents else -p_amount_cents end, v_staff, trim(p_reason));
  perform private.audit(private.current_unit_id(), 'cash_' || p_kind, 'cash_sessions', v_session::text, null, jsonb_build_object('amount_cents', p_amount_cents), p_reason);
end $$;

create function public.close_cash_session(p_counted_cents integer, p_note text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_staff uuid := private.require_permission('cash.operate'); v_session uuid := private.open_session(); v_expected integer; v_result jsonb;
begin
  if v_session is null then perform private.fail('no_session', 'Não há caixa aberto.'); end if;
  perform 1 from public.cash_sessions where id = v_session for update;
  v_expected := private.session_expected(v_session);
  if p_counted_cents <> v_expected and length(trim(coalesce(p_note, ''))) < 5 then
    perform private.fail('note_required', 'A conferência não bate com o esperado. Descreva a diferença na observação.');
  end if;
  update public.cash_sessions set closed_by = v_staff, closed_at = private.clock(), expected_cents = v_expected, counted_cents = p_counted_cents, closing_note = nullif(trim(p_note), '') where id = v_session;
  v_result := jsonb_build_object('expected_cents', v_expected, 'counted_cents', p_counted_cents, 'difference_cents', p_counted_cents - v_expected);
  perform private.audit(private.current_unit_id(), 'cash_close', 'cash_sessions', v_session::text, null, v_result, p_note);
  return v_result;
end $$;

create function public.current_cash_session() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v uuid := private.open_session();
begin
  if not (private.has_permission('cash.view') or private.has_permission('sales.create')) then perform private.require_permission('cash.view'); end if;
  if v is null then return null; end if;
  return (select jsonb_build_object('id', s.id, 'opened_at', s.opened_at, 'opened_by', m.full_name, 'opening_cents', s.opening_cents,
    'expected_cents', case when private.has_permission('cash.view') then private.session_expected(s.id) end,
    'by_method', case when private.has_permission('cash.view') then (select coalesce(jsonb_agg(t), '[]') from (select pm.label, sum(p.amount_cents) as amount_cents, count(*) as quantity
        from public.payments p join public.sales sa on sa.id = p.sale_id join public.payment_methods pm on pm.key = p.method_key
        where sa.cash_session_id = s.id and p.status = 'confirmed' group by pm.label, pm.position order by pm.position) t) end)
    from public.cash_sessions s join public.staff_members m on m.id = s.opened_by where s.id = v);
end $$;

-- ================================================================ vendas
create function private.finalize_sale(p_sale uuid, p_payments jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare s public.sales; v_staff uuid := private.current_staff_id(); v_session uuid := private.open_session(); p record; i record; v_paid integer; v_mult integer; v_points integer := 0; v_goal public.rewards; w public.loyalty_wallets; v_before integer;
begin
  select * into s from public.sales where id = p_sale for update;
  if s.status <> 'pending' then perform private.fail('invalid_status', 'Esta venda não está aguardando pagamento.'); end if;
  if v_session is null then perform private.fail('no_session', 'Abra o caixa antes de registrar pagamentos.'); end if;
  perform 1 from public.cash_sessions where id = v_session for share;
  select coalesce(sum((x ->> 'amount_cents')::int), 0) into v_paid from jsonb_array_elements(coalesce(p_payments, '[]')) x;
  if v_paid <> s.total_cents then perform private.fail('payment_mismatch', 'A soma dos pagamentos precisa ser igual ao total da venda.'); end if;
  for p in select x.method, x.amount_cents, m.is_cash, m.is_active from jsonb_to_recordset(coalesce(p_payments, '[]')) as x(method text, amount_cents int) left join public.payment_methods m on m.key = x.method loop
    if p.is_active is distinct from true then perform private.fail('invalid_method', 'Forma de pagamento indisponível.'); end if;
    insert into public.payments (sale_id, method_key, amount_cents) values (s.id, p.method, p.amount_cents);
    if p.is_cash then
      insert into public.cash_movements (session_id, kind, amount_cents, sale_id, staff_id, reason) values (v_session, 'sale', p.amount_cents, s.id, v_staff, 'Venda #' || s.number);
    end if;
  end loop;
  -- Ordem fixa de travas (produtos por id, depois carteira) evita deadlock entre operações.
  for i in select product_id, sum(quantity)::int as quantity from public.sale_items where sale_id = s.id and product_id is not null group by product_id order by product_id loop
    perform private.stock_apply(i.product_id, 'sale', -i.quantity, 0, 'Venda #' || s.number, 'sale:' || s.id || ':' || i.product_id, p_sale => s.id);
  end loop;
  if s.customer_id is not null and s.total_cents > 0 then
    select coalesce(sum(quantity * unit_points), 0) into v_points from public.sale_items where sale_id = s.id;
    select coalesce(max(multiplier), 1) into v_mult from public.loyalty_rules where unit_id = s.unit_id and is_active and private.clock() between starts_at and ends_at;
    if v_points > 0 then
      select balance - reserved into v_before from public.loyalty_wallets where customer_id = s.customer_id;
      perform private.wallet_credit(s.customer_id, 'sale_credit', v_points, 'Venda #' || s.number, 'sale:' || s.id, s.id);
      perform private.wallet_credit(s.customer_id, 'promo_credit', v_points * (v_mult - 1), 'Bônus de campanha · venda #' || s.number, 'sale:' || s.id || ':promo', s.id);
      perform private.notify(s.unit_id, s.customer_id, 'points_earned', 'Pontos creditados', 'Você recebeu ' || v_points * v_mult || ' pontos.');
      select * into v_goal from public.rewards where unit_id = s.unit_id and is_goal and is_active;
      select * into w from public.loyalty_wallets where customer_id = s.customer_id;
      if found and v_goal.id is not null and coalesce(v_before, 0) < v_goal.points_cost and w.balance - w.reserved >= v_goal.points_cost then
        perform private.notify(s.unit_id, s.customer_id, 'goal_reached', 'Recompensa liberada', 'Você já tem pontos para resgatar: ' || v_goal.name || '.');
      end if;
    end if;
  end if;
  update public.sales set status = 'paid', paid_at = private.clock(), cash_session_id = v_session, points_earned = v_points, points_bonus = v_points * (coalesce(v_mult, 1) - 1) where id = s.id;
end $$;

-- p: { key, customer_id?, items:[{service_id|product_id, quantity, professional_id?}], discount_cents?, age_confirmed?, note?, payments? }
-- Sem "payments" a venda fica pendente: não movimenta estoque, caixa nem pontos.
create function public.create_sale(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_staff uuid := private.require_permission('sales.create'); v_unit uuid := private.current_unit_id(); s public.sales; i record; v_sub integer := 0;
  v_disc integer := coalesce((p ->> 'discount_cents')::int, 0); sv public.services; pr public.products; v_customer uuid := (p ->> 'customer_id')::uuid; v_key text := p ->> 'key';
begin
  if length(coalesce(v_key, '')) < 8 then perform private.fail('key_required', 'Chave de idempotência ausente.'); end if;
  perform pg_advisory_xact_lock(hashtextextended('sale:' || v_key, 0));
  select * into s from public.sales where idempotency_key = v_key and unit_id = v_unit;
  if found then return to_jsonb(s); end if;
  if coalesce(jsonb_array_length(p -> 'items'), 0) = 0 then perform private.fail('empty', 'Adicione ao menos um item.'); end if;
  if v_customer is null and not coalesce((private.setting(v_unit, 'allow_anonymous_sales'))::boolean, false) then perform private.fail('customer_required', 'Identifique o cliente para continuar.'); end if;
  if v_customer is not null and (private.staff_customer(v_customer)).status = 'anonymized' then perform private.fail('anonymized', 'Este cadastro foi anonimizado.'); end if;
  if v_disc > 0 then perform private.require_permission('sales.discount'); end if;

  insert into public.sales (unit_id, customer_id, operator_id, subtotal_cents, total_cents, note, idempotency_key)
  values (v_unit, v_customer, v_staff, 0, 0, nullif(trim(p ->> 'note'), ''), v_key) returning * into s;
  for i in select * from jsonb_to_recordset(p -> 'items') as x(service_id uuid, product_id uuid, quantity int, professional_id uuid) loop
    if i.professional_id is not null and not exists (select 1 from public.staff_members where id = i.professional_id and unit_id = v_unit) then perform private.fail('not_found', 'Profissional não encontrado.'); end if;
    if i.service_id is not null then
      select * into sv from public.services where id = i.service_id and unit_id = v_unit and is_active;
      if not found then perform private.fail('not_found', 'Serviço indisponível.'); end if;
      insert into public.sale_items (sale_id, service_id, professional_id, name, quantity, unit_price_cents, unit_points, is_haircut)
      values (s.id, sv.id, coalesce(i.professional_id, v_staff), sv.name, i.quantity, sv.price_cents, sv.points_earned, sv.is_haircut);
      v_sub := v_sub + sv.price_cents * i.quantity;
    else
      select * into pr from public.products where id = i.product_id and unit_id = v_unit and is_active and is_sellable;
      if not found then perform private.fail('not_found', 'Produto indisponível para venda.'); end if;
      if pr.age_restricted and not coalesce((p ->> 'age_confirmed')::boolean, false) then perform private.fail('age_confirmation', 'Confirme presencialmente que o cliente tem 18 anos ou mais.'); end if;
      insert into public.sale_items (sale_id, product_id, professional_id, name, quantity, unit_price_cents, unit_points)
      values (s.id, pr.id, i.professional_id, pr.name, i.quantity, pr.price_cents, pr.points_earned);
      v_sub := v_sub + pr.price_cents * i.quantity;
    end if;
  end loop;
  if v_disc < 0 or v_disc > v_sub then perform private.fail('invalid_discount', 'Desconto maior que o valor da venda.'); end if;
  update public.sales set subtotal_cents = v_sub, discount_cents = v_disc, total_cents = v_sub - v_disc where id = s.id;
  if v_disc > 0 then perform private.audit(v_unit, 'discount', 'sales', s.id::text, null, jsonb_build_object('discount_cents', v_disc, 'subtotal_cents', v_sub), p ->> 'note'); end if;
  if p ? 'payments' then perform private.finalize_sale(s.id, p -> 'payments'); end if;
  select * into s from public.sales where id = s.id;
  return to_jsonb(s);
end $$;

create function public.pay_sale(p_sale uuid, p_payments jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s public.sales;
begin
  perform private.require_permission('sales.create');
  select * into s from public.sales where id = p_sale and unit_id = private.current_unit_id() for update;
  if not found then perform private.fail('not_found', 'Venda não encontrada.'); end if;
  if s.status = 'paid' then return to_jsonb(s); end if;
  perform private.finalize_sale(p_sale, p_payments);
  select * into s from public.sales where id = p_sale;
  return to_jsonb(s);
end $$;

-- Política de estorno: devolve estoque e dinheiro; retira os pontos disponíveis e registra o que faltar
-- como pendência (debt), compensada automaticamente nos próximos créditos. O saldo nunca fica negativo.
create function public.cancel_sale(p_sale uuid, p_reason text, p_restock boolean default true) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_staff uuid := private.require_permission('sales.cancel'); s public.sales; i record; v_cash integer; v_session uuid := private.open_session(); w public.loyalty_wallets; v_points integer; v_take integer;
begin
  select * into s from public.sales where id = p_sale and unit_id = private.current_unit_id() for update;
  if not found then perform private.fail('not_found', 'Venda não encontrada.'); end if;
  if s.status in ('cancelled', 'refunded') then return to_jsonb(s); end if;
  if length(trim(coalesce(p_reason, ''))) < 5 then perform private.fail('reason_required', 'Informe a justificativa.'); end if;
  if s.status = 'paid' then
    select coalesce(sum(p.amount_cents), 0) into v_cash from public.payments p join public.payment_methods m on m.key = p.method_key where p.sale_id = s.id and m.is_cash;
    if v_cash > 0 then
      if v_session is null then perform private.fail('no_session', 'Abra o caixa para estornar uma venda em dinheiro.'); end if;
      perform 1 from public.cash_sessions where id = v_session for update;
      if private.session_expected(v_session) < v_cash then perform private.fail('insufficient_cash', 'Não há dinheiro suficiente no caixa para o estorno.'); end if;
      insert into public.cash_movements (session_id, kind, amount_cents, sale_id, staff_id, reason) values (v_session, 'refund', -v_cash, s.id, v_staff, 'Estorno da venda #' || s.number);
    end if;
    update public.payments set status = 'refunded' where sale_id = s.id;
    if p_restock then
      for i in select product_id, sum(quantity)::int as quantity from public.sale_items where sale_id = s.id and product_id is not null group by product_id order by product_id loop
        perform private.stock_apply(i.product_id, 'return', i.quantity, 0, 'Estorno da venda #' || s.number, 'refund:' || s.id || ':' || i.product_id, p_sale => s.id);
      end loop;
    end if;
    v_points := s.points_earned + s.points_bonus;
    if s.customer_id is not null and v_points > 0 then
      select * into w from public.loyalty_wallets where customer_id = s.customer_id for update;
      v_take := least(v_points, w.balance - w.reserved);
      perform private.wallet_apply(s.customer_id, 'reversal', -v_take, 0, v_points - v_take, 'Estorno da venda #' || s.number, 'refund:' || s.id, s.id);
    end if;
  end if;
  update public.sales set status = case when status = 'paid' then 'refunded' else 'cancelled' end, cancelled_at = private.clock(), cancelled_by = v_staff, cancel_reason = trim(p_reason)
   where id = s.id returning * into s;
  perform private.audit(s.unit_id, case s.status when 'refunded' then 'sale_refund' else 'sale_cancel' end, 'sales', s.id::text, null,
    jsonb_build_object('number', s.number, 'total_cents', s.total_cents, 'restocked', p_restock, 'points_debt', coalesce(v_points - v_take, 0)), p_reason);
  return to_jsonb(s);
end $$;

-- ================================================================ resgates
create function private.redemption_code() returns text
language plpgsql volatile set search_path = '' as $$
declare a constant text := '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'; b bytea := extensions.gen_random_bytes(8); r text := '';
begin
  for i in 0..7 loop r := r || substr(a, 1 + get_byte(b, i) % 32, 1); end loop;
  return r;
end $$;

create function private.release_redemption(p_redemption uuid, p_status text, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare r public.redemptions;
begin
  select * into r from public.redemptions where id = p_redemption for update;
  if r.status <> 'reserved' then return; end if;
  if r.product_id is not null then
    perform private.stock_apply(r.product_id, 'release', 0, -1, 'Liberação do resgate ' || r.code, 'redemption:' || r.id || ':release', p_redemption => r.id);
  end if;
  perform private.wallet_apply(r.customer_id, 'release', 0, -r.points, 0, 'Pontos liberados · ' || r.reward_name, 'redemption:' || r.id || ':release', null, r.id);
  update public.redemptions set status = p_status, cancelled_at = private.clock(), cancel_reason = p_reason where id = r.id;
end $$;

create function private.expire_redemptions() returns integer
language plpgsql security definer set search_path = '' as $$
declare r record; n integer := 0;
begin
  for r in select id, unit_id, customer_id, reward_name from public.redemptions where status = 'reserved' and expires_at <= private.clock() for update skip locked loop
    perform private.release_redemption(r.id, 'expired', 'Prazo de retirada encerrado');
    perform private.notify(r.unit_id, r.customer_id, 'redemption_expired', 'Resgate expirado', 'O prazo de ' || r.reward_name || ' terminou e seus pontos voltaram para a carteira.');
    n := n + 1;
  end loop;
  for r in update public.redemptions set expiry_notified_at = private.clock() where status = 'reserved' and expiry_notified_at is null
      and expires_at < private.clock() + interval '2 hours' and created_at < private.clock() - interval '15 minutes' returning unit_id, customer_id, reward_name loop
    perform private.notify(r.unit_id, r.customer_id, 'redemption_expiring', 'Resgate perto do prazo', 'Retire ' || r.reward_name || ' antes que o código expire.');
  end loop;
  return n;
end $$;

create function public.request_redemption(p_reward uuid, p_key text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare c public.customers; rw public.rewards; pr public.products; r public.redemptions; v_hours integer;
begin
  select * into c from public.customers where id = private.current_customer_id();
  if not found then raise exception 'Acesso restrito a clientes ativos.' using errcode = '42501'; end if;
  if length(coalesce(p_key, '')) < 8 then perform private.fail('key_required', 'Chave de idempotência ausente.'); end if;
  perform pg_advisory_xact_lock(hashtextextended('redeem:' || c.id || p_key, 0));
  select * into r from public.redemptions where customer_id = c.id and idempotency_key = p_key;
  if found then return to_jsonb(r); end if;
  select * into rw from public.rewards where id = p_reward and unit_id = c.unit_id and is_active;
  if not found then perform private.fail('not_found', 'Recompensa indisponível.'); end if;
  if rw.product_id is not null then
    select * into pr from public.products where id = rw.product_id and is_active;
    if not found then perform private.fail('not_found', 'Recompensa indisponível.'); end if;
    if pr.age_restricted and c.birth_date > (private.clock() - interval '18 years')::date then perform private.fail('age_restricted', 'Produto exclusivo para maiores de 18 anos.'); end if;
  elsif not exists (select 1 from public.services where id = rw.service_id and is_active) then perform private.fail('not_found', 'Recompensa indisponível.');
  end if;
  v_hours := coalesce((private.setting(c.unit_id, 'redemption_expiry_hours'))::int, 48);
  insert into public.redemptions (unit_id, customer_id, reward_id, reward_name, product_id, points, code, age_restricted, expires_at, idempotency_key)
  values (c.unit_id, c.id, rw.id, rw.name, rw.product_id, rw.points_cost, private.redemption_code(), coalesce(pr.age_restricted, false), private.clock() + make_interval(hours => v_hours), p_key)
  returning * into r;
  if rw.product_id is not null then
    perform private.stock_apply(rw.product_id, 'reserve', 0, 1, 'Reserva do resgate ' || r.code, 'redemption:' || r.id || ':reserve', p_redemption => r.id);
  end if;
  perform private.wallet_apply(c.id, 'reserve', 0, rw.points_cost, 0, 'Reserva · ' || rw.name, 'redemption:' || r.id || ':reserve', null, r.id);
  perform private.notify(c.unit_id, null, 'redemption_pending', 'Novo resgate', split_part(c.full_name, ' ', 1) || ' reservou: ' || rw.name || '.');
  return to_jsonb(r);
end $$;

create function public.cancel_redemption(p_redemption uuid, p_reason text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare r public.redemptions; v_customer uuid := private.current_customer_id();
begin
  select * into r from public.redemptions where id = p_redemption
    and (customer_id = v_customer or unit_id = private.current_unit_id() and private.has_permission('redemptions.validate')) for update;
  if not found then perform private.fail('not_found', 'Resgate não encontrado.'); end if;
  if r.status = 'cancelled' then return; end if;
  if r.status <> 'reserved' then perform private.fail('invalid_status', 'Este resgate não pode mais ser cancelado.'); end if;
  perform private.release_redemption(r.id, 'cancelled', coalesce(nullif(trim(p_reason), ''), 'Cancelado pelo cliente'));
  if r.customer_id is distinct from v_customer then
    perform private.notify(r.unit_id, r.customer_id, 'redemption_cancelled', 'Resgate cancelado', 'Os pontos de ' || r.reward_name || ' voltaram para a carteira.');
    perform private.audit(r.unit_id, 'redemption_cancel', 'redemptions', r.id::text, null, null, p_reason);
  end if;
end $$;

create function public.lookup_redemption(p_code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v jsonb;
begin
  perform private.require_permission('redemptions.validate');
  select jsonb_build_object('id', r.id, 'code', r.code, 'status', case when r.status = 'reserved' and r.expires_at <= private.clock() then 'expired' else r.status end,
    'reward_name', r.reward_name, 'points', r.points, 'age_restricted', r.age_restricted, 'expires_at', r.expires_at, 'completed_at', r.completed_at,
    'customer_name', c.full_name, 'cpf_masked', c.cpf_masked) into v
  from public.redemptions r join public.customers c on c.id = r.customer_id
  where r.unit_id = private.current_unit_id() and r.code = upper(regexp_replace(replace(p_code, 'barbershop:redeem:', ''), '[^a-zA-Z0-9]', '', 'g'));
  if v is null then perform private.fail('not_found', 'Código não encontrado.'); end if;
  return v;
end $$;

create function public.complete_redemption(p_redemption uuid, p_age_confirmed boolean default false) returns void
language plpgsql security definer set search_path = '' as $$
declare v_staff uuid := private.require_permission('redemptions.validate'); r public.redemptions;
begin
  select * into r from public.redemptions where id = p_redemption and unit_id = private.current_unit_id() for update;
  if not found then perform private.fail('not_found', 'Resgate não encontrado.'); end if;
  if r.status = 'completed' then perform private.fail('already_completed', 'Este resgate já foi entregue.'); end if;
  if r.status <> 'reserved' or r.expires_at <= private.clock() then perform private.fail('invalid_status', 'Este código expirou ou foi cancelado.'); end if;
  if r.age_restricted and not p_age_confirmed then perform private.fail('age_confirmation', 'Confirme presencialmente que o cliente tem 18 anos ou mais.'); end if;
  if r.product_id is not null then
    perform private.stock_apply(r.product_id, 'redemption', -1, -1, 'Resgate ' || r.code, 'redemption:' || r.id || ':complete', p_redemption => r.id);
  end if;
  perform private.wallet_apply(r.customer_id, 'redemption_debit', -r.points, -r.points, 0, r.reward_name, 'redemption:' || r.id || ':complete', null, r.id);
  update public.redemptions set status = 'completed', completed_at = private.clock(), completed_by = v_staff where id = r.id;
  perform private.notify(r.unit_id, r.customer_id, 'redemption_completed', 'Resgate confirmado', r.reward_name || ' foi entregue. Aproveite!');
  perform private.audit(r.unit_id, 'redemption_complete', 'redemptions', r.id::text, null, jsonb_build_object('points', r.points, 'age_confirmed', p_age_confirmed));
end $$;

-- ================================================================ app do cliente
create function public.my_home() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare c public.customers; v_goal public.rewards;
begin
  select * into c from public.customers where auth_user_id = auth.uid();
  if not found or c.status <> 'active' then raise exception 'Seu acesso não está ativo. Procure a barbearia.' using errcode = '42501'; end if;
  perform private.expire_redemptions();
  select * into v_goal from public.rewards where unit_id = c.unit_id and is_goal and is_active;
  return jsonb_build_object(
    'customer', jsonb_build_object('id', c.id, 'full_name', c.full_name, 'cpf_masked', c.cpf_masked, 'avatar_path', c.avatar_path, 'birth_date', c.birth_date, 'member_since', c.created_at,
      'phone_masked', (select phone_masked from public.customer_phones where customer_id = c.id and is_primary)),
    'unit', (select jsonb_build_object('name', name, 'timezone', timezone) from public.business_units where id = c.unit_id),
    'wallet', (select to_jsonb(w) || jsonb_build_object('available', w.balance - w.reserved) from public.loyalty_wallets w where w.customer_id = c.id),
    'goal', case when v_goal.id is not null then jsonb_build_object('reward_id', v_goal.id, 'name', v_goal.name, 'points_cost', v_goal.points_cost) end,
    'unread', (select count(*) from public.notifications where customer_id = c.id and read_at is null),
    'open_redemptions', (select count(*) from public.redemptions where customer_id = c.id and status = 'reserved'));
end $$;

create function public.my_rewards() returns table (id uuid, category text, name text, description text, image_path text, points_cost integer, is_featured boolean, is_goal boolean, age_restricted boolean, available boolean)
language sql stable security definer set search_path = '' as $$
  select r.id, r.category, r.name, r.description, coalesce(r.image_path, p.image_path), r.points_cost, r.is_featured, r.is_goal, coalesce(p.age_restricted, false),
    case when r.product_id is null then s.is_active else p.is_active and coalesce((select sum(l.on_hand - l.reserved) from public.stock_levels l where l.product_id = p.id), 0) > 0 end
  from public.rewards r left join public.products p on p.id = r.product_id left join public.services s on s.id = r.service_id
  where r.is_active and r.unit_id = (select c.unit_id from public.customers c where c.id = private.current_customer_id())
  order by r.is_goal desc, r.is_featured desc, r.points_cost
$$;

create function public.update_my_profile(p_name text, p_avatar_path text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare v uuid := private.current_customer_id();
begin
  if v is null then raise exception 'Acesso restrito.' using errcode = '42501'; end if;
  if p_avatar_path is not null and split_part(p_avatar_path, '/', 1) <> auth.uid()::text then raise exception 'Caminho inválido.' using errcode = '42501'; end if;
  update public.customers set full_name = trim(p_name), avatar_path = coalesce(p_avatar_path, avatar_path), updated_at = private.clock() where id = v;
end $$;

create function public.mark_notifications_read() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if private.current_customer_id() is not null then update public.notifications set read_at = private.clock() where customer_id = private.current_customer_id() and read_at is null;
  elsif private.current_staff_id() is not null then update public.notifications set read_at = private.clock() where customer_id is null and unit_id = private.current_unit_id() and read_at is null; end if;
end $$;

-- LGPD
create function public.request_my_data(p_kind text, p_details text default '') returns uuid
language plpgsql security definer set search_path = '' as $$
declare v uuid := private.current_customer_id(); v_id uuid;
begin
  if v is null then raise exception 'Acesso restrito.' using errcode = '42501'; end if;
  select id into v_id from public.data_requests where customer_id = v and kind = p_kind and status = 'open';
  if found then return v_id; end if;
  insert into public.data_requests (customer_id, kind, details) values (v, p_kind, coalesce(p_details, '')) returning id into v_id;
  perform private.notify((select unit_id from public.customers where id = v), null, 'data_request', 'Solicitação LGPD', 'Um cliente abriu uma solicitação sobre os próprios dados.');
  return v_id;
end $$;

create function public.export_customer_data(p_customer uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare c public.customers;
begin
  perform private.require_permission('privacy.manage');
  c := private.staff_customer(p_customer);
  perform private.audit(c.unit_id, 'data_export', 'customers', p_customer::text);
  return jsonb_build_object('cadastro', to_jsonb(c) - 'auth_user_id' || jsonb_build_object('cpf', (select private.pii_decrypt(cpf_encrypted) from private.customer_identities where customer_id = c.id),
      'telefones', (select jsonb_agg(private.pii_decrypt(f.phone_encrypted)) from private.phone_identities f join public.customer_phones p on p.id = f.phone_id where p.customer_id = c.id)),
    'carteira', (select to_jsonb(w) from public.loyalty_wallets w where customer_id = c.id),
    'pontos', (select coalesce(jsonb_agg(to_jsonb(t) order by seq), '[]') from public.loyalty_transactions t where customer_id = c.id),
    'compras', (select coalesce(jsonb_agg(to_jsonb(s) || jsonb_build_object('itens', (select jsonb_agg(to_jsonb(i)) from public.sale_items i where i.sale_id = s.id))), '[]') from public.sales s where customer_id = c.id),
    'resgates', (select coalesce(jsonb_agg(to_jsonb(r)), '[]') from public.redemptions r where customer_id = c.id));
end $$;

-- Remove a identificação e preserva os lançamentos exigidos para controle comercial.
create function public.anonymize_customer(p_customer uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare c public.customers; r record;
begin
  perform private.require_permission('privacy.manage');
  c := private.staff_customer(p_customer);
  if length(trim(coalesce(p_reason, ''))) < 5 then perform private.fail('reason_required', 'Informe a justificativa.'); end if;
  for r in select id from public.redemptions where customer_id = c.id and status = 'reserved' loop perform private.release_redemption(r.id, 'cancelled', 'Cadastro anonimizado'); end loop;
  delete from private.customer_identities where customer_id = c.id;
  delete from public.customer_phones where customer_id = c.id;
  delete from public.notifications where customer_id = c.id;
  update public.customers set full_name = 'Cliente anonimizado', cpf_masked = '***', birth_date = null, avatar_path = null, notes = null, status = 'anonymized', auth_user_id = null, updated_at = private.clock() where id = c.id;
  if c.auth_user_id is not null then delete from auth.users where id = c.auth_user_id; end if;
  perform private.audit(c.unit_id, 'anonymize', 'customers', c.id::text, null, null, p_reason);
end $$;

create function public.resolve_data_request(p_request uuid, p_done boolean, p_resolution text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_staff uuid := private.require_permission('privacy.manage'); d public.data_requests;
begin
  select * into d from public.data_requests where id = p_request for update;
  perform private.staff_customer(d.customer_id);
  update public.data_requests set status = case when p_done then 'done' else 'rejected' end, resolution = p_resolution, resolved_at = now(), resolved_by = v_staff where id = p_request;
end $$;

-- ================================================================ equipe
create function public.my_staff_profile() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v uuid := private.current_staff_id();
begin
  if v is null then return null; end if;
  return (select jsonb_build_object('id', m.id, 'full_name', m.full_name, 'email', m.email, 'unit', jsonb_build_object('id', u.id, 'name', u.name, 'timezone', u.timezone),
    'roles', (select coalesce(jsonb_agg(role_key), '[]') from public.staff_roles where staff_id = m.id),
    'permissions', (select coalesce(jsonb_agg(p.key), '[]') from public.permissions p where private.has_permission(p.key)))
    from public.staff_members m join public.business_units u on u.id = m.unit_id where m.id = v);
end $$;

create function public.save_staff(p_staff uuid, p_name text, p_active boolean, p_roles text[], p_overrides jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := private.require_permission('staff.manage'); m public.staff_members; v_before jsonb; v_admin boolean;
begin
  perform pg_advisory_xact_lock(hashtextextended('staff', 0));
  select * into m from public.staff_members where id = p_staff and unit_id = private.current_unit_id() for update;
  if not found then perform private.fail('not_found', 'Funcionário não encontrado.'); end if;
  v_admin := exists (select 1 from public.staff_roles where staff_id = v_me and role_key = 'admin');
  if not v_admin and (p_staff = v_me or 'admin' = any (p_roles) or exists (select 1 from public.staff_roles where staff_id = p_staff and role_key = 'admin')) then
    raise exception 'Somente administradores podem alterar administradores ou o próprio acesso.' using errcode = '42501';
  end if;
  if not v_admin and exists (select 1 from jsonb_each_text(coalesce(p_overrides, '{}')) e where e.value::boolean and not private.has_permission(e.key)
      union all select 1 from public.role_permissions rp where rp.role_key = any (p_roles) and not private.has_permission(rp.permission_key)) then
    raise exception 'Você não pode conceder permissões que não possui.' using errcode = '42501';
  end if;
  v_before := jsonb_build_object('active', m.is_active, 'roles', (select jsonb_agg(role_key) from public.staff_roles where staff_id = p_staff),
    'overrides', (select jsonb_object_agg(permission_key, granted) from public.staff_permission_overrides where staff_id = p_staff));
  update public.staff_members set full_name = trim(p_name), is_active = p_active where id = p_staff;
  delete from public.staff_roles where staff_id = p_staff;
  insert into public.staff_roles select p_staff, unnest(p_roles);
  delete from public.staff_permission_overrides where staff_id = p_staff;
  insert into public.staff_permission_overrides select p_staff, key, value::boolean from jsonb_each_text(coalesce(p_overrides, '{}'));
  if not exists (select 1 from public.staff_members s join public.staff_roles r on r.staff_id = s.id and r.role_key = 'admin' where s.unit_id = m.unit_id and s.is_active) then
    perform private.fail('last_admin', 'A unidade precisa de ao menos um administrador ativo.');
  end if;
  if not p_active then delete from auth.sessions where user_id = m.auth_user_id; end if;
  perform private.audit(m.unit_id, 'permissions_change', 'staff_members', p_staff::text, v_before, jsonb_build_object('active', p_active, 'roles', p_roles, 'overrides', p_overrides));
end $$;

create function public.save_role_permissions(p_role text, p_permissions text[]) returns void
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := private.require_permission('staff.manage'); v_before jsonb;
begin
  if not exists (select 1 from public.staff_roles where staff_id = v_me and role_key = 'admin') then raise exception 'Somente administradores podem alterar perfis.' using errcode = '42501'; end if;
  if p_role = 'admin' then perform private.fail('admin_role', 'O perfil Administrador sempre tem acesso completo.'); end if;
  select jsonb_agg(permission_key) into v_before from public.role_permissions where role_key = p_role;
  delete from public.role_permissions where role_key = p_role;
  insert into public.role_permissions select p_role, unnest(p_permissions);
  perform private.audit(private.current_unit_id(), 'role_permissions_change', 'roles', p_role, v_before, to_jsonb(p_permissions));
end $$;
