-- BARBERSHOP · OTP (somente service_role), indicadores e relatórios

-- ================================================================ OTP
-- Sempre responde da mesma forma: CPF inexistente gera um desafio-isca sem código.
-- O código em claro só volta para a Edge Function (service_role), que o entrega ao provedor.
create function public.otp_request(p_cpf text, p_ip text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_cpf text := private.digits(p_cpf); v_hash text; v_ip text := private.pii_hash('ip:' || coalesce(p_ip, '')); v_now timestamptz := private.clock();
  v_id uuid := gen_random_uuid(); v_customer uuid; v_phone text; v_masked text; v_code text; b bytea; v_recent timestamptz; v_fail integer;
begin
  if not private.valid_cpf(v_cpf) then perform private.fail('invalid_cpf', 'CPF inválido.'); end if;
  v_hash := private.pii_hash(v_cpf);
  perform pg_advisory_xact_lock(hashtextextended('otp:' || v_hash, 0));
  select max(created_at) into v_recent from private.otp_challenges where cpf_hash = v_hash;
  if v_recent > v_now - interval '60 seconds' then
    return jsonb_build_object('error', 'cooldown', 'retry_after', ceil(extract(epoch from v_recent + interval '60 seconds' - v_now)));
  end if;
  select coalesce(sum(attempts), 0) into v_fail from private.otp_challenges where cpf_hash = v_hash and created_at > v_now - interval '1 hour' and consumed_at is null;
  if v_fail >= 10
     or (select count(*) from private.otp_challenges where cpf_hash = v_hash and created_at > v_now - interval '1 hour') >= 6
     or (select count(*) from private.otp_challenges where ip_hash = v_ip and created_at > v_now - interval '1 hour') >= 30 then
    return jsonb_build_object('error', 'rate_limited', 'retry_after', 900);
  end if;
  update private.otp_challenges set invalidated_at = v_now where cpf_hash = v_hash and consumed_at is null and invalidated_at is null;

  select c.id, private.pii_decrypt(f.phone_encrypted), p.phone_masked into v_customer, v_phone, v_masked
  from private.customer_identities i join public.customers c on c.id = i.customer_id and c.status = 'active'
  join public.customer_phones p on p.customer_id = c.id and p.is_primary and p.verified_at is not null
  join private.phone_identities f on f.phone_id = p.id where i.cpf_hash = v_hash limit 1;

  -- 48 bits aleatórios reduzidos a 6 dígitos: viés desprezível (< 1e-8).
  b := extensions.gen_random_bytes(6);
  v_code := lpad(((get_byte(b, 0)::bigint << 40 | get_byte(b, 1)::bigint << 32 | get_byte(b, 2)::bigint << 24 | get_byte(b, 3) << 16 | get_byte(b, 4) << 8 | get_byte(b, 5)) % 1000000)::text, 6, '0');
  insert into private.otp_challenges (id, cpf_hash, ip_hash, customer_id, code_hash, created_at, expires_at)
  values (v_id, v_hash, v_ip, v_customer, case when v_customer is not null then encode(extensions.hmac(v_id::text || v_code, private.secret('otp_pepper'), 'sha256'), 'hex') end, v_now, v_now + interval '60 seconds');
  return jsonb_build_object('challenge_id', v_id, 'expires_at', v_now + interval '60 seconds',
    'delivery', case when v_customer is not null then jsonb_build_object('phone', v_phone, 'phone_masked', v_masked, 'code', v_code) end);
end $$;

-- Consome o desafio. Devolve null para qualquer falha, sem dizer o motivo.
create function public.otp_verify(p_challenge uuid, p_code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare o private.otp_challenges; c public.customers;
begin
  select * into o from private.otp_challenges where id = p_challenge for update;
  if not found or o.consumed_at is not null or o.invalidated_at is not null or o.attempts >= 5 or o.expires_at <= private.clock() then return null; end if;
  if o.code_hash is null or o.code_hash <> encode(extensions.hmac(o.id::text || private.digits(p_code), private.secret('otp_pepper'), 'sha256'), 'hex') then
    update private.otp_challenges set attempts = attempts + 1 where id = o.id;
    return null;
  end if;
  update private.otp_challenges set consumed_at = private.clock() where id = o.id;
  select * into c from public.customers where id = o.customer_id and status = 'active';
  if not found then return null; end if;
  return jsonb_build_object('customer_id', c.id, 'auth_user_id', c.auth_user_id);
end $$;

create function public.link_customer_auth(p_customer uuid, p_user uuid) returns void
language sql security definer set search_path = '' as
$$ update public.customers set auth_user_id = p_user where id = p_customer and auth_user_id is null $$;

create function public.dev_otp_deliver(p_phone_masked text, p_code text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_local() then raise exception 'MockOTPProvider bloqueado fora do ambiente local.' using errcode = '42501'; end if;
  insert into private.dev_otp_outbox (phone_masked, code) values (p_phone_masked, p_code);
  delete from private.dev_otp_outbox where created_at < now() - interval '10 minutes';
end $$;

-- Cadastro pelo app: entra como pendente e só recebe OTP depois da conferência presencial.
-- CPF já existente não altera nada nem é revelado.
create function public.customer_signup(p_name text, p_cpf text, p_phone text, p_birth_date date, p_ip text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_ip text := private.pii_hash('ip:' || coalesce(p_ip, '')); v_unit uuid; v_id uuid;
begin
  if (select count(*) from private.signup_attempts where ip_hash = v_ip and created_at > private.clock() - interval '1 hour') >= 10 then perform private.fail('rate_limited', 'Muitas tentativas. Aguarde alguns minutos.'); end if;
  insert into private.signup_attempts (ip_hash) values (v_ip);
  select id into v_unit from public.business_units where is_active order by created_at limit 1;
  begin
    v_id := private.create_customer(v_unit, p_name, p_cpf, p_phone, p_birth_date);
    perform private.notify(v_unit, null, 'signup', 'Cadastro aguardando conferência', split_part(trim(p_name), ' ', 1) || ' se cadastrou pelo aplicativo.');
  exception when sqlstate 'P0001' then
    if sqlerrm <> 'Já existe um cliente com este CPF.' then raise; end if;
  end;
end $$;

create function public.register_staff(p_actor uuid, p_user uuid, p_name text, p_email text, p_role text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_unit uuid; v_id uuid;
begin
  select unit_id into v_unit from public.staff_members where id = p_actor;
  if v_unit is null then select id into v_unit from public.business_units order by created_at limit 1; end if;
  insert into public.staff_members (unit_id, auth_user_id, full_name, email) values (v_unit, p_user, p_name, lower(p_email)) returning id into v_id;
  insert into public.staff_roles values (v_id, p_role);
  insert into public.audit_logs (unit_id, staff_id, operation, entity, entity_id, after_state, correlation_id)
  values (v_unit, p_actor, 'create', 'staff_members', v_id::text, jsonb_build_object('role', p_role), private.correlation_id());
  return v_id;
end $$;

-- ================================================================ indicadores
create function public.dashboard(p_from date, p_to date) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare u public.business_units; f timestamptz; t timestamptz; pf timestamptz; v_rev boolean; v_today timestamptz; v_month timestamptz; v_now timestamptz := private.clock();
begin
  perform private.require_permission('dashboard.view');
  if p_to < p_from or p_to - p_from > 370 then perform private.fail('invalid_period', 'Escolha um período de até 12 meses.'); end if;
  select * into u from public.business_units where id = private.current_unit_id();
  v_rev := private.has_permission('reports.revenue');
  f := p_from::timestamp at time zone u.timezone; t := (p_to + 1)::timestamp at time zone u.timezone;
  pf := (p_from - (p_to - p_from + 1))::timestamp at time zone u.timezone;
  v_today := date_trunc('day', v_now at time zone u.timezone) at time zone u.timezone;
  v_month := date_trunc('month', v_now at time zone u.timezone) at time zone u.timezone;
  return (with paid as (select * from public.sales where unit_id = u.id and status = 'paid'),
    cur as (select * from paid where paid_at >= f and paid_at < t), prev as (select * from paid where paid_at >= pf and paid_at < f),
    items as (select i.*, cur.paid_at from public.sale_items i join cur on cur.id = i.sale_id),
    lt as (select l.* from public.loyalty_transactions l join public.customers c on c.id = l.customer_id where c.unit_id = u.id and l.created_at >= f and l.created_at < t),
    days as (select d::date as day from generate_series(p_from::timestamp, p_to::timestamp, '1 day') d)
  select jsonb_build_object(
    'revenue', case when v_rev then jsonb_build_object(
      'today', (select coalesce(sum(total_cents), 0) from paid where paid_at >= v_today),
      'month', (select coalesce(sum(total_cents), 0) from paid where paid_at >= v_month),
      'period', (select coalesce(sum(total_cents), 0) from cur), 'previous', (select coalesce(sum(total_cents), 0) from prev),
      'ticket', (select coalesce(round(avg(total_cents)), 0) from cur), 'ticket_previous', (select coalesce(round(avg(total_cents)), 0) from prev)) end,
    'sales', (select count(*) from cur), 'sales_previous', (select count(*) from prev),
    'customers', jsonb_build_object('total', (select count(*) from public.customers where unit_id = u.id and status <> 'anonymized'),
      'active', (select count(distinct customer_id) from cur), 'new', (select count(*) from public.customers where unit_id = u.id and created_at >= f and created_at < t),
      'pending', (select count(*) from public.customers where unit_id = u.id and status = 'pending')),
    'haircuts', (select coalesce(sum(quantity), 0) from items where is_haircut), 'services', (select coalesce(sum(quantity), 0) from items where service_id is not null),
    'products', (select coalesce(sum(quantity), 0) from items where product_id is not null),
    'points', jsonb_build_object('issued', (select coalesce(sum(points), 0) from lt where kind in ('sale_credit', 'promo_credit')),
      'redeemed', (select coalesce(-sum(points), 0) from lt where kind = 'redemption_debit'),
      'circulating', (select coalesce(sum(w.balance), 0) from public.loyalty_wallets w join public.customers c on c.id = w.customer_id where c.unit_id = u.id)),
    'pending_redemptions', (select count(*) from public.redemptions where unit_id = u.id and status = 'reserved'),
    'low_stock', (select coalesce(jsonb_agg(x), '[]') from (select p.id, p.name, coalesce(l.on_hand - l.reserved, 0) as available, p.min_stock from public.products p left join public.stock_levels l on l.product_id = p.id
      where p.unit_id = u.id and p.is_active and coalesce(l.on_hand - l.reserved, 0) <= p.min_stock order by coalesce(l.on_hand - l.reserved, 0) - p.min_stock limit 8) x),
    'daily', (select jsonb_agg(jsonb_build_object('day', d.day, 'sales', coalesce(s.n, 0), 'revenue', case when v_rev then coalesce(s.r, 0) end, 'new_customers', coalesce(c.n, 0), 'issued', coalesce(l.i, 0), 'redeemed', coalesce(l.r, 0)) order by d.day)
      from days d
      left join (select (paid_at at time zone u.timezone)::date k, count(*) n, sum(total_cents) r from cur group by 1) s on s.k = d.day
      left join (select (created_at at time zone u.timezone)::date k, count(*) n from public.customers where unit_id = u.id group by 1) c on c.k = d.day
      left join (select (created_at at time zone u.timezone)::date k, sum(points) filter (where kind in ('sale_credit', 'promo_credit')) i, -sum(points) filter (where kind = 'redemption_debit') r from lt group by 1) l on l.k = d.day),
    'top_services', (select coalesce(jsonb_agg(x), '[]') from (select name, sum(quantity) as quantity from items where service_id is not null group by 1 order by 2 desc, 1 limit 5) x),
    'top_products', (select coalesce(jsonb_agg(x), '[]') from (select name, sum(quantity) as quantity from items where product_id is not null group by 1 order by 2 desc, 1 limit 5) x),
    'top_rewards', (select coalesce(jsonb_agg(x), '[]') from (select reward_name as name, count(*) as quantity from public.redemptions where unit_id = u.id and status = 'completed' and completed_at >= f and completed_at < t group by 1 order by 2 desc, 1 limit 5) x)));
end $$;

-- Cada relatório devolve um array de linhas; as colunas são as chaves do objeto.
create function public.report(p_name text, p_from date, p_to date) returns json
language plpgsql stable security definer set search_path = '' as $$
declare u public.business_units; f timestamptz; t timestamptz; z text; r json;
begin
  perform private.require_permission('reports.view');
  if p_name in ('sales', 'revenue_by_day', 'staff', 'cash', 'payments') then perform private.require_permission('reports.revenue'); end if;
  if p_to < p_from or p_to - p_from > 370 then perform private.fail('invalid_period', 'Escolha um período de até 12 meses.'); end if;
  select * into u from public.business_units where id = private.current_unit_id(); z := u.timezone;
  f := p_from::timestamp at time zone z; t := (p_to + 1)::timestamp at time zone z;
  case p_name
  when 'sales' then select json_agg(x) into r from (select s.number as "Venda", to_char(s.paid_at at time zone z, 'DD/MM/YYYY HH24:MI') as "Data", coalesce(c.full_name, 'Não identificado') as "Cliente", m.full_name as "Operador",
      (select string_agg(i.quantity || '× ' || i.name, ', ') from public.sale_items i where i.sale_id = s.id) as "Itens", s.discount_cents as "Desconto (R$)", s.total_cents as "Total (R$)"
      from public.sales s left join public.customers c on c.id = s.customer_id join public.staff_members m on m.id = s.operator_id where s.unit_id = u.id and s.status = 'paid' and s.paid_at >= f and s.paid_at < t order by s.paid_at desc limit 5000) x;
  when 'revenue_by_day' then select json_agg(x) into r from (select to_char(paid_at at time zone z, 'DD/MM/YYYY') as "Dia", count(*) as "Vendas", sum(total_cents) as "Faturamento (R$)", round(avg(total_cents)) as "Ticket médio (R$)"
      from public.sales where unit_id = u.id and status = 'paid' and paid_at >= f and paid_at < t group by (paid_at at time zone z)::date, 1 order by (paid_at at time zone z)::date desc) x;
  when 'payments' then select json_agg(x) into r from (select m.label as "Forma", count(*) as "Pagamentos", sum(p.amount_cents) as "Valor (R$)" from public.payments p join public.sales s on s.id = p.sale_id join public.payment_methods m on m.key = p.method_key
      where s.unit_id = u.id and p.status = 'confirmed' and s.paid_at >= f and s.paid_at < t group by 1 order by 3 desc) x;
  when 'items' then select json_agg(x) into r from (select case when i.service_id is null then 'Produto' else 'Serviço' end as "Tipo", i.name as "Item", sum(i.quantity) as "Quantidade", case when private.has_permission('reports.revenue') then sum(i.quantity * i.unit_price_cents) end as "Valor bruto (R$)"
      from public.sale_items i join public.sales s on s.id = i.sale_id where s.unit_id = u.id and s.status = 'paid' and s.paid_at >= f and s.paid_at < t group by 1, 2 order by 3 desc) x;
  when 'staff' then select json_agg(x) into r from (select m.full_name as "Profissional", sum(i.quantity) as "Serviços", count(distinct s.id) as "Atendimentos", sum(i.quantity * i.unit_price_cents) as "Valor bruto (R$)"
      from public.sale_items i join public.sales s on s.id = i.sale_id join public.staff_members m on m.id = i.professional_id where s.unit_id = u.id and s.status = 'paid' and i.service_id is not null and s.paid_at >= f and s.paid_at < t group by 1 order by 4 desc) x;
  when 'customers' then select json_agg(x) into r from (select c.full_name as "Cliente", count(*) as "Visitas", to_char(max(s.paid_at) at time zone z, 'DD/MM/YYYY') as "Última visita",
      case when count(*) > 1 then round(extract(epoch from max(s.paid_at) - min(s.paid_at)) / 86400 / (count(*) - 1)) end as "Intervalo médio (dias)"
      from public.sales s join public.customers c on c.id = s.customer_id where s.unit_id = u.id and s.status = 'paid' and s.paid_at >= f and s.paid_at < t group by c.id, c.full_name order by 2 desc limit 5000) x;
  when 'loyalty' then select json_agg(x) into r from (select c.full_name as "Cliente", coalesce(sum(l.points) filter (where l.kind in ('sale_credit', 'promo_credit')), 0) as "Pontos recebidos", coalesce(-sum(l.points) filter (where l.kind = 'redemption_debit'), 0) as "Pontos usados", w.balance as "Saldo atual"
      from public.customers c join public.loyalty_wallets w on w.customer_id = c.id left join public.loyalty_transactions l on l.customer_id = c.id and l.created_at >= f and l.created_at < t where c.unit_id = u.id and c.status <> 'anonymized' group by c.id, c.full_name, w.balance order by 2 desc limit 5000) x;
  when 'redemptions' then select json_agg(x) into r from (select to_char(d.created_at at time zone z, 'DD/MM/YYYY HH24:MI') as "Data", c.full_name as "Cliente", d.reward_name as "Recompensa", d.points as "Pontos",
      case d.status when 'reserved' then 'Reservado' when 'completed' then 'Concluído' when 'cancelled' then 'Cancelado' when 'expired' then 'Expirado' else 'Pendente' end as "Situação"
      from public.redemptions d join public.customers c on c.id = d.customer_id where d.unit_id = u.id and d.created_at >= f and d.created_at < t order by d.created_at desc limit 5000) x;
  when 'stock' then select json_agg(x) into r from (select p.sku as "SKU", p.name as "Produto", coalesce(l.on_hand, 0) as "Físico", coalesce(l.reserved, 0) as "Reservado", coalesce(l.on_hand - l.reserved, 0) as "Disponível", p.min_stock as "Mínimo",
      p.cost_cents as "Custo (R$)", coalesce(l.on_hand, 0) * p.cost_cents as "Valor em estoque (R$)" from public.products p left join public.stock_levels l on l.product_id = p.id where p.unit_id = u.id and p.is_active order by p.name) x;
  when 'losses' then select json_agg(x) into r from (select to_char(v.created_at at time zone z, 'DD/MM/YYYY HH24:MI') as "Data", p.name as "Produto", case v.kind when 'internal_use' then 'Consumo interno' when 'loss' then 'Perda' else 'Avaria' end as "Tipo", -v.quantity as "Quantidade", -v.quantity * v.unit_cost_cents as "Custo total (R$)", v.reason as "Motivo"
      from public.inventory_movements v join public.products p on p.id = v.product_id where v.unit_id = u.id and v.kind in ('internal_use', 'loss', 'damage') and v.created_at >= f and v.created_at < t order by v.created_at desc limit 5000) x;
  when 'cash' then select json_agg(x) into r from (select to_char(s.opened_at at time zone z, 'DD/MM/YYYY HH24:MI') as "Abertura", to_char(s.closed_at at time zone z, 'DD/MM/YYYY HH24:MI') as "Fechamento", m.full_name as "Responsável", s.opening_cents as "Fundo (R$)", private.session_expected(s.id) as "Esperado (R$)", s.counted_cents as "Conferido (R$)", s.counted_cents - s.expected_cents as "Diferença (R$)"
      from public.cash_sessions s join public.cash_registers g on g.id = s.register_id join public.staff_members m on m.id = s.opened_by where g.unit_id = u.id and s.opened_at >= f and s.opened_at < t order by s.opened_at desc) x;
  else perform private.fail('not_found', 'Relatório desconhecido.');
  end case;
  return coalesce(r, '[]');
end $$;
