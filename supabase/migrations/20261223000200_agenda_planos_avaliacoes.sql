-- Agenda, lembretes, avaliações, pacotes e assinaturas.
create extension if not exists btree_gist with schema extensions;

-- ================================================================ tabelas
alter table public.staff_members add column is_bookable boolean not null default true;

create table public.business_hours (
  unit_id uuid not null references public.business_units on delete cascade,
  weekday smallint not null check (weekday between 0 and 6), -- 0 = domingo
  is_open boolean not null default true,
  opens time not null default '09:00',
  closes time not null default '19:00',
  break_start time,
  break_end time,
  primary key (unit_id, weekday),
  check (closes > opens),
  check ((break_start is null) = (break_end is null) and (break_start is null or (break_end > break_start and break_start >= opens and break_end <= closes)))
);

create table public.schedule_blocks (
  id uuid primary key default gen_random_uuid(),
  unit_id uuid not null references public.business_units,
  staff_id uuid references public.staff_members, -- null = barbearia inteira
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  reason text not null check (length(trim(reason)) >= 2),
  created_by uuid references public.staff_members,
  created_at timestamptz not null default private.clock(),
  check (ends_at > starts_at)
);
create index schedule_blocks_idx on public.schedule_blocks (unit_id, starts_at);

create table public.appointments (
  id uuid primary key default gen_random_uuid(),
  unit_id uuid not null references public.business_units,
  customer_id uuid not null references public.customers,
  staff_id uuid not null references public.staff_members,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  status text not null default 'scheduled' check (status in ('scheduled', 'completed', 'cancelled', 'no_show')),
  total_cents integer not null check (total_cents >= 0),
  booked_by text not null check (booked_by in ('customer', 'staff')),
  note text check (length(note) <= 500),
  sale_id uuid references public.sales,
  created_at timestamptz not null default private.clock(),
  cancelled_at timestamptz,
  cancel_reason text,
  reminded_at timestamptz,
  idempotency_key text not null,
  unique (customer_id, idempotency_key),
  check (ends_at > starts_at),
  -- Garantia final contra dois clientes na mesma cadeira, mesmo com pedidos simultâneos.
  constraint appointments_no_overlap exclude using gist (staff_id extensions.gist_uuid_ops with =, tstzrange(starts_at, ends_at) with &&) where (status = 'scheduled')
);
create index appointments_unit_idx on public.appointments (unit_id, starts_at);
create index appointments_customer_idx on public.appointments (customer_id, starts_at desc);

create table public.appointment_services (
  appointment_id uuid not null references public.appointments on delete cascade,
  service_id uuid not null references public.services,
  name text not null,
  price_cents integer not null,
  duration_min integer not null,
  primary key (appointment_id, service_id)
);

create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  unit_id uuid not null references public.business_units,
  sale_id uuid not null unique references public.sales,
  customer_id uuid not null references public.customers,
  staff_id uuid references public.staff_members,
  rating smallint not null check (rating between 1 and 5),
  comment text not null default '' check (length(comment) <= 500),
  created_at timestamptz not null default private.clock()
);
create index reviews_unit_idx on public.reviews (unit_id, created_at desc);

create table public.plans (
  id uuid primary key default gen_random_uuid(),
  unit_id uuid not null references public.business_units,
  kind text not null check (kind in ('subscription', 'package')),
  name text not null check (length(trim(name)) >= 2),
  description text not null default '',
  price_cents integer not null check (price_cents > 0),
  validity_days integer not null check (validity_days between 7 and 730),
  points_earned integer not null default 0 check (points_earned >= 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
create table public.plan_items (
  plan_id uuid not null references public.plans on delete cascade,
  service_id uuid not null references public.services,
  quantity integer not null check (quantity between 1 and 100),
  primary key (plan_id, service_id)
);
create table public.customer_plans (
  id uuid primary key default gen_random_uuid(),
  unit_id uuid not null references public.business_units,
  customer_id uuid not null references public.customers,
  plan_id uuid not null references public.plans,
  sale_id uuid not null references public.sales,
  kind text not null,
  name text not null,
  price_cents integer not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  status text not null default 'active' check (status in ('active', 'cancelled')),
  expiry_notified_at timestamptz,
  created_at timestamptz not null default private.clock()
);
create index customer_plans_customer_idx on public.customer_plans (customer_id, ends_at desc);
create table public.customer_plan_items (
  customer_plan_id uuid not null references public.customer_plans on delete cascade,
  service_id uuid not null references public.services,
  name text not null,
  total integer not null,
  used integer not null default 0 check (used >= 0),
  primary key (customer_plan_id, service_id),
  check (used <= total)
);
-- Histórico de usos: soma sempre igual a customer_plan_items.used.
create table public.plan_usages (
  id bigint generated always as identity primary key,
  customer_plan_id uuid not null references public.customer_plans,
  service_id uuid not null references public.services,
  quantity integer not null check (quantity <> 0),
  sale_id uuid not null references public.sales,
  staff_id uuid references public.staff_members,
  created_at timestamptz not null default private.clock()
);
create trigger immutable before update or delete on public.plan_usages for each row execute function private.block_mutation();
create trigger guard after insert or update on public.plans for each row execute function private.guard_catalog();

alter table public.sale_items add column plan_id uuid references public.plans;
alter table public.sale_items add column customer_plan_id uuid references public.customer_plans; -- serviço coberto por plano
alter table public.sale_items drop constraint sale_items_check;
alter table public.sale_items add constraint sale_items_one_kind check (num_nonnulls(service_id, product_id, plan_id) = 1 and (customer_plan_id is null or service_id is not null));

-- ================================================================ referência
insert into public.permissions (key, label, area) values
  ('agenda.view', 'Ver agenda', 'Agenda'), ('agenda.manage', 'Marcar, cancelar e bloquear horários', 'Agenda'),
  ('plans.manage', 'Gerenciar pacotes e assinaturas', 'Fidelidade'), ('reviews.view', 'Ver avaliações', 'Gestão');
insert into public.role_permissions values ('manager', 'agenda.view'), ('manager', 'agenda.manage'), ('manager', 'plans.manage'), ('manager', 'reviews.view'),
  ('attendant', 'agenda.view'), ('attendant', 'agenda.manage'), ('barber', 'agenda.view'), ('barber', 'agenda.manage');

-- Horário inicial sugerido; o proprietário ajusta em Configurações.
insert into public.business_hours (unit_id, weekday, is_open, opens, closes, break_start, break_end)
  select id, d, d <> 0, '09:00', '19:00', '12:00', '13:00' from public.business_units, generate_series(0, 6) d;
insert into public.app_settings (unit_id, key, value, label) select id, s.key, s.value::jsonb, s.label from public.business_units, (values
  ('booking_notice_minutes', '30', 'Antecedência mínima para agendar (minutos)'),
  ('booking_max_days', '30', 'Agenda aberta para os próximos (dias)'),
  ('booking_cancel_minutes', '120', 'Cliente pode cancelar até (minutos antes)'),
  ('booking_max_open', '2', 'Horários em aberto por cliente'),
  ('reminder_minutes', '120', 'Lembrar o cliente (minutos antes)')) s(key, value, label);

-- ================================================================ agenda
create function private.setting_int(p_unit uuid, p_key text, p_default integer) returns integer
language sql stable security definer set search_path = '' as $$ select coalesce((private.setting(p_unit, p_key))::int, p_default) $$;

create function private.actor_unit() returns uuid
language sql stable security definer set search_path = '' as
$$ select coalesce(private.current_unit_id(), (select unit_id from public.customers where id = private.current_customer_id())) $$;

create function private.slot_is_free(p_unit uuid, p_staff uuid, p_start timestamptz, p_end timestamptz) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare z text := (select timezone from public.business_units where id = p_unit); ls timestamp := p_start at time zone z; le timestamp := p_end at time zone z; h public.business_hours;
begin
  select * into h from public.business_hours where unit_id = p_unit and weekday = extract(dow from ls)::int;
  if not found or not h.is_open or ls::date <> le::date or ls::time < h.opens or le::time > h.closes then return false; end if;
  if h.break_start is not null and ls::time < h.break_end and le::time > h.break_start then return false; end if;
  if exists (select 1 from public.schedule_blocks where unit_id = p_unit and (staff_id is null or staff_id = p_staff) and starts_at < p_end and ends_at > p_start) then return false; end if;
  return not exists (select 1 from public.appointments where staff_id = p_staff and status = 'scheduled' and starts_at < p_end and ends_at > p_start);
end $$;

create function private.services_duration(p_unit uuid, p_services uuid[]) returns integer
language plpgsql stable security definer set search_path = '' as $$
declare v integer; n integer;
begin
  select sum(duration_min), count(*) into v, n from public.services where unit_id = p_unit and is_active and id = any (p_services);
  if n = 0 or n <> cardinality(array(select distinct unnest(p_services))) then perform private.fail('invalid_services', 'Escolha ao menos um serviço disponível.'); end if;
  return v;
end $$;

create function public.booking_options() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare u uuid := private.actor_unit();
begin
  if u is null then raise exception 'Acesso restrito.' using errcode = '42501'; end if;
  return jsonb_build_object(
    'services', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'description', description, 'price_cents', price_cents, 'duration_min', duration_min, 'points_earned', points_earned) order by is_haircut desc, price_cents desc, name), '[]') from public.services where unit_id = u and is_active),
    'staff', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', full_name) order by full_name), '[]') from public.staff_members where unit_id = u and is_active and is_bookable),
    'open_weekdays', (select coalesce(jsonb_agg(weekday), '[]') from public.business_hours where unit_id = u and is_open),
    'max_days', private.setting_int(u, 'booking_max_days', 30), 'cancel_minutes', private.setting_int(u, 'booking_cancel_minutes', 120), 'reminder_minutes', private.setting_int(u, 'reminder_minutes', 120));
end $$;

create function public.available_slots(p_services uuid[], p_day date, p_staff uuid default null)
returns table (starts_at timestamptz, staff_id uuid, staff_name text)
language plpgsql stable security definer set search_path = '' as $$
declare u uuid := private.actor_unit(); z text; v_min integer; h public.business_hours; v_first timestamptz; v_today date;
begin
  if u is null then raise exception 'Acesso restrito.' using errcode = '42501'; end if;
  select timezone into z from public.business_units where id = u;
  v_min := private.services_duration(u, p_services);
  v_today := (private.clock() at time zone z)::date;
  if p_day < v_today or p_day > v_today + private.setting_int(u, 'booking_max_days', 30) then return; end if;
  select * into h from public.business_hours where unit_id = u and weekday = extract(dow from p_day)::int;
  if not found or not h.is_open then return; end if;
  -- O balcão pode encaixar na hora; o cliente respeita a antecedência.
  v_first := private.clock() + case when private.current_staff_id() is null then make_interval(mins => private.setting_int(u, 'booking_notice_minutes', 30)) else interval '0' end;
  return query
    select distinct on (g.s) g.s, m.id, m.full_name
    from generate_series((p_day + h.opens) at time zone z, (p_day + h.closes) at time zone z - make_interval(mins => v_min), interval '15 minutes') g(s)
    join public.staff_members m on m.unit_id = u and m.is_active and m.is_bookable and (p_staff is null or m.id = p_staff)
    where g.s >= v_first and private.slot_is_free(u, m.id, g.s, g.s + make_interval(mins => v_min))
    order by g.s, (select count(*) from public.appointments a where a.staff_id = m.id and a.status = 'scheduled' and (a.starts_at at time zone z)::date = p_day), m.full_name;
end $$;

create function public.book_appointment(p_services uuid[], p_starts timestamptz, p_staff uuid, p_key text, p_customer uuid default null, p_note text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := private.current_customer_id(); v_operator uuid := private.current_staff_id(); c public.customers; a public.appointments; v_min integer; v_day text; z text; u uuid;
begin
  if v_operator is not null then perform private.require_permission('agenda.manage'); c := private.staff_customer(p_customer);
  else
    if v_me is null or (p_customer is not null and p_customer <> v_me) then raise exception 'Acesso restrito a clientes ativos.' using errcode = '42501'; end if;
    select * into c from public.customers where id = v_me;
  end if;
  if c.status in ('blocked', 'anonymized') then perform private.fail('customer_blocked', 'Este cadastro não pode agendar.'); end if;
  if length(coalesce(p_key, '')) < 8 then perform private.fail('key_required', 'Chave de idempotência ausente.'); end if;
  u := c.unit_id; select timezone into z from public.business_units where id = u;
  perform pg_advisory_xact_lock(hashtextextended('book:' || c.id, 0));
  select * into a from public.appointments where customer_id = c.id and idempotency_key = p_key;
  if found then return to_jsonb(a); end if;
  if not exists (select 1 from public.staff_members where id = p_staff and unit_id = u and is_active and is_bookable) then perform private.fail('not_found', 'Profissional indisponível.'); end if;
  if v_operator is null then
    if (select count(*) from public.appointments where customer_id = c.id and status = 'scheduled' and starts_at > private.clock()) >= private.setting_int(u, 'booking_max_open', 2) then
      perform private.fail('too_many', 'Você já tem horários marcados. Cancele um deles para marcar outro.'); end if;
    if p_starts < private.clock() + make_interval(mins => private.setting_int(u, 'booking_notice_minutes', 30)) then perform private.fail('too_soon', 'Este horário já não aceita reservas. Escolha outro.'); end if;
  end if;
  if (p_starts at time zone z)::date > (private.clock() at time zone z)::date + private.setting_int(u, 'booking_max_days', 30) then perform private.fail('too_far', 'A agenda ainda não abriu para este dia.'); end if;
  v_min := private.services_duration(u, p_services);
  if not private.slot_is_free(u, p_staff, p_starts, p_starts + make_interval(mins => v_min)) then perform private.fail('slot_taken', 'Este horário acabou de ser ocupado. Escolha outro.'); end if;
  begin
    insert into public.appointments (unit_id, customer_id, staff_id, starts_at, ends_at, total_cents, booked_by, note, idempotency_key)
    values (u, c.id, p_staff, p_starts, p_starts + make_interval(mins => v_min), (select sum(price_cents) from public.services where id = any (p_services)), case when v_operator is null then 'customer' else 'staff' end, nullif(trim(p_note), ''), p_key)
    returning * into a;
  exception when exclusion_violation then perform private.fail('slot_taken', 'Este horário acabou de ser ocupado. Escolha outro.');
  end;
  insert into public.appointment_services select a.id, id, name, price_cents, duration_min from public.services where id = any (p_services);
  v_day := to_char(p_starts at time zone z, 'DD/MM "às" HH24:MI');
  if v_operator is null then perform private.notify(u, null, 'appointment', 'Novo agendamento', split_part(c.full_name, ' ', 1) || ' marcou para ' || v_day || '.');
  else perform private.notify(u, c.id, 'appointment', 'Horário marcado', 'Seu horário é ' || v_day || '.'); end if;
  return to_jsonb(a);
end $$;

create function public.cancel_appointment(p_appointment uuid, p_reason text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare a public.appointments; v_me uuid := private.current_customer_id(); z text; v_day text;
begin
  select * into a from public.appointments where id = p_appointment and (customer_id = v_me or unit_id = private.current_unit_id() and private.has_permission('agenda.manage')) for update;
  if not found then perform private.fail('not_found', 'Agendamento não encontrado.'); end if;
  if a.status = 'cancelled' then return; end if;
  if a.status <> 'scheduled' then perform private.fail('invalid_status', 'Este atendimento já foi encerrado.'); end if;
  if a.customer_id = v_me and a.starts_at < private.clock() + make_interval(mins => private.setting_int(a.unit_id, 'booking_cancel_minutes', 120)) then
    perform private.fail('too_late', 'O prazo para cancelar pelo aplicativo terminou. Fale com a barbearia.'); end if;
  update public.appointments set status = 'cancelled', cancelled_at = private.clock(), cancel_reason = coalesce(nullif(trim(p_reason), ''), 'Cancelado pelo cliente') where id = a.id;
  select timezone into z from public.business_units where id = a.unit_id; v_day := to_char(a.starts_at at time zone z, 'DD/MM "às" HH24:MI');
  if a.customer_id = v_me then perform private.notify(a.unit_id, null, 'appointment', 'Horário cancelado', 'O horário de ' || v_day || ' ficou livre.');
  else
    perform private.notify(a.unit_id, a.customer_id, 'appointment', 'Horário cancelado', 'A barbearia cancelou o horário de ' || v_day || '. Marque outro quando quiser.');
    perform private.audit(a.unit_id, 'appointment_cancel', 'appointments', a.id::text, null, null, p_reason);
  end if;
end $$;

create function public.finish_appointment(p_appointment uuid, p_status text) returns void
language plpgsql security definer set search_path = '' as $$
declare a public.appointments;
begin
  perform private.require_permission('agenda.manage');
  if p_status not in ('completed', 'no_show') then perform private.fail('invalid_status', 'Situação inválida.'); end if;
  select * into a from public.appointments where id = p_appointment and unit_id = private.current_unit_id() for update;
  if not found then perform private.fail('not_found', 'Agendamento não encontrado.'); end if;
  if a.status = p_status then return; end if;
  if a.status <> 'scheduled' then perform private.fail('invalid_status', 'Este atendimento já foi encerrado.'); end if;
  if p_status = 'no_show' and a.starts_at > private.clock() then perform private.fail('too_early', 'O horário ainda não chegou.'); end if;
  update public.appointments set status = p_status where id = a.id;
end $$;

create function public.block_schedule(p_starts timestamptz, p_ends timestamptz, p_reason text, p_staff uuid default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v uuid := private.require_permission('agenda.manage'); u uuid := private.current_unit_id(); v_id uuid;
begin
  if p_ends <= p_starts or p_ends > p_starts + interval '60 days' then perform private.fail('invalid_period', 'Confira o início e o fim do bloqueio.'); end if;
  if p_staff is not null and not exists (select 1 from public.staff_members where id = p_staff and unit_id = u) then perform private.fail('not_found', 'Profissional não encontrado.'); end if;
  if exists (select 1 from public.appointments where unit_id = u and status = 'scheduled' and (p_staff is null or staff_id = p_staff) and starts_at < p_ends and ends_at > p_starts) then
    perform private.fail('has_appointments', 'Há clientes marcados neste período. Cancele ou remarque antes de bloquear.'); end if;
  insert into public.schedule_blocks (unit_id, staff_id, starts_at, ends_at, reason, created_by) values (u, p_staff, p_starts, p_ends, trim(p_reason), v) returning id into v_id;
  return v_id;
end $$;
create function public.unblock_schedule(p_block uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin perform private.require_permission('agenda.manage'); delete from public.schedule_blocks where id = p_block and unit_id = private.current_unit_id(); end $$;

-- ================================================================ lembretes (a cada 5 min pelo pg_cron e ao abrir o app)
create function private.run_reminders() returns integer
language plpgsql security definer set search_path = '' as $$
declare r record; n integer := 0;
begin
  for r in update public.appointments a set reminded_at = private.clock() from public.business_units b
      where b.id = a.unit_id and a.status = 'scheduled' and a.reminded_at is null and a.starts_at > private.clock()
        and a.starts_at <= private.clock() + make_interval(mins => private.setting_int(a.unit_id, 'reminder_minutes', 120))
      returning a.unit_id, a.customer_id, a.starts_at, b.timezone loop
    perform private.notify(r.unit_id, r.customer_id, 'reminder', 'Seu horário está chegando', 'Esperamos você às ' || to_char(r.starts_at at time zone r.timezone, 'HH24:MI') || '.');
    n := n + 1;
  end loop;
  for r in update public.customer_plans set expiry_notified_at = private.clock() where status = 'active' and expiry_notified_at is null and ends_at > private.clock() and ends_at <= private.clock() + interval '3 days'
      returning unit_id, customer_id, name loop
    perform private.notify(r.unit_id, r.customer_id, 'plan_expiring', 'Seu plano vence em breve', r.name || ' termina nos próximos dias. Renove no balcão.');
  end loop;
  return n;
end $$;

-- ================================================================ avaliações
create function public.submit_review(p_sale uuid, p_rating integer, p_comment text default '') returns void
language plpgsql security definer set search_path = '' as $$
declare v uuid := private.current_customer_id(); s public.sales;
begin
  if v is null then raise exception 'Acesso restrito.' using errcode = '42501'; end if;
  if p_rating is null or p_rating not between 1 and 5 then perform private.fail('invalid_rating', 'Escolha de 1 a 5.'); end if;
  select * into s from public.sales where id = p_sale and customer_id = v and status = 'paid';
  if not found then perform private.fail('not_found', 'Atendimento não encontrado.'); end if;
  if s.paid_at < private.clock() - interval '15 days' then perform private.fail('too_late', 'O prazo para avaliar este atendimento terminou.'); end if;
  insert into public.reviews (unit_id, sale_id, customer_id, staff_id, rating, comment)
  values (s.unit_id, s.id, v, (select professional_id from public.sale_items where sale_id = s.id and service_id is not null limit 1), p_rating, left(trim(coalesce(p_comment, '')), 500)) on conflict (sale_id) do nothing;
  if p_rating <= 2 then perform private.notify(s.unit_id, null, 'low_rating', 'Cliente insatisfeito', 'Um atendimento recebeu nota ' || p_rating || '. Vale um contato.'); end if;
end $$;

create function public.reviews_summary(p_from date, p_to date) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare u public.business_units; f timestamptz; t timestamptz;
begin
  perform private.require_permission('reviews.view');
  select * into u from public.business_units where id = private.current_unit_id();
  f := p_from::timestamp at time zone u.timezone; t := (p_to + 1)::timestamp at time zone u.timezone;
  return (select jsonb_build_object('average', round(avg(rating), 1), 'total', count(*),
      'by_rating', (select jsonb_agg(jsonb_build_object('rating', g, 'quantity', (select count(*) from public.reviews where unit_id = u.id and rating = g and created_at >= f and created_at < t)) order by g desc) from generate_series(1, 5) g),
      'rate', case when (select count(*) from public.sales where unit_id = u.id and status = 'paid' and customer_id is not null and paid_at >= f and paid_at < t) > 0
        then round(100.0 * count(*) / (select count(*) from public.sales where unit_id = u.id and status = 'paid' and customer_id is not null and paid_at >= f and paid_at < t)) end)
    from public.reviews where unit_id = u.id and created_at >= f and created_at < t);
end $$;

-- ================================================================ planos
create function public.save_plan(p_plan uuid, p jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare u uuid := private.current_unit_id(); v_id uuid := p_plan;
begin
  perform private.require_permission('plans.manage');
  if coalesce(jsonb_array_length(p -> 'items'), 0) = 0 then perform private.fail('empty', 'Inclua ao menos um serviço no plano.'); end if;
  if exists (select 1 from jsonb_to_recordset(p -> 'items') as x(service_id uuid) where not exists (select 1 from public.services where id = x.service_id and unit_id = u)) then perform private.fail('not_found', 'Serviço não encontrado.'); end if;
  if v_id is null then
    insert into public.plans (unit_id, kind, name, description, price_cents, validity_days, points_earned, is_active)
    values (u, p ->> 'kind', trim(p ->> 'name'), coalesce(trim(p ->> 'description'), ''), (p ->> 'price_cents')::int, (p ->> 'validity_days')::int, coalesce((p ->> 'points_earned')::int, 0), coalesce((p ->> 'is_active')::boolean, true)) returning id into v_id;
  else
    update public.plans set kind = p ->> 'kind', name = trim(p ->> 'name'), description = coalesce(trim(p ->> 'description'), ''), price_cents = (p ->> 'price_cents')::int, validity_days = (p ->> 'validity_days')::int,
      points_earned = coalesce((p ->> 'points_earned')::int, 0), is_active = coalesce((p ->> 'is_active')::boolean, true) where id = v_id and unit_id = u;
    if not found then perform private.fail('not_found', 'Plano não encontrado.'); end if;
    delete from public.plan_items where plan_id = v_id;
  end if;
  insert into public.plan_items select v_id, service_id, quantity from jsonb_to_recordset(p -> 'items') as x(service_id uuid, quantity int);
  return v_id;
end $$;

create function private.customer_plans_json(p_customer uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', cp.id, 'plan_id', cp.plan_id, 'name', cp.name, 'kind', cp.kind, 'price_cents', cp.price_cents, 'starts_at', cp.starts_at, 'ends_at', cp.ends_at,
    'items', (select jsonb_agg(jsonb_build_object('service_id', i.service_id, 'name', i.name, 'total', i.total, 'used', i.used) order by i.name) from public.customer_plan_items i where i.customer_plan_id = cp.id)) order by cp.starts_at), '[]')
  from public.customer_plans cp where cp.customer_id = p_customer and cp.status = 'active' and cp.ends_at > private.clock()
$$;
create function public.customer_active_plans(p_customer uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (private.has_permission('customers.view') or private.has_permission('sales.create')) then perform private.require_permission('customers.view'); end if;
  return private.customer_plans_json((private.staff_customer(p_customer)).id);
end $$;
create function private.plans_json(p_unit uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'kind', p.kind, 'name', p.name, 'description', p.description, 'price_cents', p.price_cents, 'validity_days', p.validity_days, 'points_earned', p.points_earned,
    'full_price_cents', (select sum(i.quantity * s.price_cents) from public.plan_items i join public.services s on s.id = i.service_id where i.plan_id = p.id),
    'items', (select jsonb_agg(jsonb_build_object('service_id', s.id, 'name', s.name, 'quantity', i.quantity) order by s.price_cents desc, s.name) from public.plan_items i join public.services s on s.id = i.service_id where i.plan_id = p.id)) order by p.kind desc, p.price_cents), '[]')
  from public.plans p where p.unit_id = p_unit and p.is_active
$$;
create function public.list_plans() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if private.actor_unit() is null then raise exception 'Acesso restrito.' using errcode = '42501'; end if;
  return private.plans_json(private.actor_unit());
end $$;
create function public.my_plans() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if private.current_customer_id() is null then raise exception 'Acesso restrito.' using errcode = '42501'; end if;
  return private.customer_plans_json(private.current_customer_id());
end $$;
-- O pagamento é no balcão: o app só avisa a equipe do interesse.
create function public.request_plan(p_plan uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare c public.customers; p public.plans;
begin
  select * into c from public.customers where id = private.current_customer_id();
  if not found then raise exception 'Acesso restrito.' using errcode = '42501'; end if;
  select * into p from public.plans where id = p_plan and unit_id = c.unit_id and is_active;
  if not found then perform private.fail('not_found', 'Plano indisponível.'); end if;
  if (select count(*) from public.notifications where unit_id = c.unit_id and customer_id is null and kind = 'plan_request' and starts_with(body, c.full_name || ' ') and created_at > private.clock() - interval '1 day') < 3 then
    perform private.notify(c.unit_id, null, 'plan_request', 'Interesse em plano', c.full_name || ' quer contratar: ' || p.name || '.'); end if;
end $$;

-- ================================================================ vendas: planos, cobertura e agendamento
create or replace function private.finalize_sale(p_sale uuid, p_payments jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare s public.sales; v_staff uuid := private.current_staff_id(); v_session uuid := private.open_session(); p record; i record; v_paid integer; v_mult integer; v_points integer := 0; v_goal public.rewards; w public.loyalty_wallets; v_before integer; v_start timestamptz; v_cp uuid;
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
  -- Ordem fixa de travas: planos, produtos por id, carteira.
  for i in select customer_plan_id, service_id, sum(quantity)::int as quantity from public.sale_items where sale_id = s.id and customer_plan_id is not null group by 1, 2 order by 1, 2 loop
    perform 1 from public.customer_plans where id = i.customer_plan_id and customer_id = s.customer_id and status = 'active' and private.clock() between starts_at and ends_at for no key update; -- compatível com a FK de sale_items; FOR UPDATE causaria deadlock
    if not found then perform private.fail('plan_invalid', 'O plano deste cliente não está válido.'); end if;
    update public.customer_plan_items set used = used + i.quantity where customer_plan_id = i.customer_plan_id and service_id = i.service_id and used + i.quantity <= total;
    if not found then perform private.fail('plan_exhausted', 'O plano não tem mais saldo para este serviço.'); end if;
    insert into public.plan_usages (customer_plan_id, service_id, quantity, sale_id, staff_id) values (i.customer_plan_id, i.service_id, i.quantity, s.id, v_staff);
  end loop;
  for i in select product_id, sum(quantity)::int as quantity from public.sale_items where sale_id = s.id and product_id is not null group by product_id order by product_id loop
    perform private.stock_apply(i.product_id, 'sale', -i.quantity, 0, 'Venda #' || s.number, 'sale:' || s.id || ':' || i.product_id, p_sale => s.id);
  end loop;
  -- Assinatura renovada antes do fim começa quando a atual termina.
  for i in select si.unit_price_cents, pl.* from public.sale_items si join public.plans pl on pl.id = si.plan_id where si.sale_id = s.id loop
    v_start := private.clock();
    if i.kind = 'subscription' then select greatest(v_start, max(ends_at)) into v_start from public.customer_plans where customer_id = s.customer_id and plan_id = i.id and status = 'active'; end if;
    v_start := coalesce(v_start, private.clock());
    insert into public.customer_plans (unit_id, customer_id, plan_id, sale_id, kind, name, price_cents, starts_at, ends_at)
    values (s.unit_id, s.customer_id, i.id, s.id, i.kind, i.name, i.unit_price_cents, v_start, v_start + make_interval(days => i.validity_days)) returning id into v_cp;
    insert into public.customer_plan_items (customer_plan_id, service_id, name, total) select v_cp, pi.service_id, sv.name, pi.quantity from public.plan_items pi join public.services sv on sv.id = pi.service_id where pi.plan_id = i.id;
    perform private.notify(s.unit_id, s.customer_id, 'plan_active', 'Plano ativo', i.name || ' já está na sua conta.');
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
  update public.appointments set status = 'completed' where sale_id = s.id and status = 'scheduled';
  if s.customer_id is not null and exists (select 1 from public.sale_items where sale_id = s.id and service_id is not null) then
    perform private.notify(s.unit_id, s.customer_id, 'review_request', 'Como foi o atendimento?', 'Conte em poucos segundos. Sua opinião melhora a próxima visita.');
  end if;
end $$;

-- Novidades em p: items[].plan_id (vende um plano), items[].use_plan (cobre o serviço com um plano do cliente) e appointment_id.
create or replace function public.create_sale(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_staff uuid := private.require_permission('sales.create'); v_unit uuid := private.current_unit_id(); s public.sales; i record; v_sub integer := 0;
  v_disc integer := coalesce((p ->> 'discount_cents')::int, 0); sv public.services; pr public.products; pl public.plans; v_customer uuid := (p ->> 'customer_id')::uuid; v_key text := p ->> 'key'; ap public.appointments; v_covered boolean;
begin
  if length(coalesce(v_key, '')) < 8 then perform private.fail('key_required', 'Chave de idempotência ausente.'); end if;
  perform pg_advisory_xact_lock(hashtextextended('sale:' || v_key, 0));
  select * into s from public.sales where idempotency_key = v_key and unit_id = v_unit;
  if found then return to_jsonb(s); end if;
  if coalesce(jsonb_array_length(p -> 'items'), 0) = 0 then perform private.fail('empty', 'Adicione ao menos um item.'); end if;
  if v_customer is null and not coalesce((private.setting(v_unit, 'allow_anonymous_sales'))::boolean, false) then perform private.fail('customer_required', 'Identifique o cliente para continuar.'); end if;
  if v_customer is not null and (private.staff_customer(v_customer)).status = 'anonymized' then perform private.fail('anonymized', 'Este cadastro foi anonimizado.'); end if;
  if v_disc > 0 then perform private.require_permission('sales.discount'); end if;
  if p ->> 'appointment_id' is not null then
    select * into ap from public.appointments where id = (p ->> 'appointment_id')::uuid and unit_id = v_unit for update;
    if not found or ap.customer_id is distinct from v_customer then perform private.fail('not_found', 'O agendamento não é deste cliente.'); end if;
    if ap.status <> 'scheduled' or exists (select 1 from public.sales where id = ap.sale_id and status in ('pending', 'paid')) then perform private.fail('invalid_status', 'Este agendamento já foi cobrado ou encerrado.'); end if;
  end if;

  insert into public.sales (unit_id, customer_id, operator_id, subtotal_cents, total_cents, note, idempotency_key)
  values (v_unit, v_customer, v_staff, 0, 0, nullif(trim(p ->> 'note'), ''), v_key) returning * into s;
  for i in select * from jsonb_to_recordset(p -> 'items') as x(service_id uuid, product_id uuid, plan_id uuid, use_plan uuid, quantity int, professional_id uuid) loop
    if i.professional_id is not null and not exists (select 1 from public.staff_members where id = i.professional_id and unit_id = v_unit) then perform private.fail('not_found', 'Profissional não encontrado.'); end if;
    if i.service_id is not null then
      select * into sv from public.services where id = i.service_id and unit_id = v_unit and is_active;
      if not found then perform private.fail('not_found', 'Serviço indisponível.'); end if;
      v_covered := i.use_plan is not null;
      if v_covered and not exists (select 1 from public.customer_plans where id = i.use_plan and customer_id = v_customer and unit_id = v_unit) then perform private.fail('plan_invalid', 'O plano não é deste cliente.'); end if;
      -- Serviço coberto já foi pago no plano: sai a zero e não gera pontos.
      insert into public.sale_items (sale_id, service_id, professional_id, name, quantity, unit_price_cents, unit_points, is_haircut, customer_plan_id)
      values (s.id, sv.id, coalesce(i.professional_id, v_staff), sv.name, i.quantity, case when v_covered then 0 else sv.price_cents end, case when v_covered then 0 else sv.points_earned end, sv.is_haircut, i.use_plan);
      if not v_covered then v_sub := v_sub + sv.price_cents * i.quantity; end if;
    elsif i.plan_id is not null then
      if v_customer is null then perform private.fail('customer_required', 'Identifique o cliente para vender um plano.'); end if;
      select * into pl from public.plans where id = i.plan_id and unit_id = v_unit and is_active;
      if not found then perform private.fail('not_found', 'Plano indisponível.'); end if;
      if i.quantity <> 1 then perform private.fail('invalid_quantity', 'Venda um plano por vez.'); end if;
      insert into public.sale_items (sale_id, plan_id, name, quantity, unit_price_cents, unit_points) values (s.id, pl.id, pl.name, 1, pl.price_cents, pl.points_earned);
      v_sub := v_sub + pl.price_cents;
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
  if ap.id is not null then update public.appointments set sale_id = s.id where id = ap.id; end if;
  if v_disc > 0 then perform private.audit(v_unit, 'discount', 'sales', s.id::text, null, jsonb_build_object('discount_cents', v_disc, 'subtotal_cents', v_sub), p ->> 'note'); end if;
  if p ? 'payments' then perform private.finalize_sale(s.id, p -> 'payments'); end if;
  select * into s from public.sales where id = s.id;
  return to_jsonb(s);
end $$;

-- Mesmo estorno de antes, agora devolvendo usos e cancelando o plano vendido (só se ninguém usou).
alter function public.cancel_sale(uuid, text, boolean) rename to cancel_sale_base;
alter function public.cancel_sale_base(uuid, text, boolean) set schema private;
create function public.cancel_sale(p_sale uuid, p_reason text, p_restock boolean default true) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_staff uuid := private.require_permission('sales.cancel'); s public.sales; i record; r jsonb;
begin
  select * into s from public.sales where id = p_sale and unit_id = private.current_unit_id() for update;
  if s.status = 'paid' then
    for i in select id, name from public.customer_plans where sale_id = s.id and status = 'active' order by id for no key update loop
      if exists (select 1 from public.customer_plan_items where customer_plan_id = i.id and used > 0) then perform private.fail('plan_used', 'O plano ' || i.name || ' já foi usado e não pode ser estornado por aqui.'); end if;
      update public.customer_plans set status = 'cancelled' where id = i.id;
    end loop;
    for i in select customer_plan_id, service_id, sum(quantity)::int as quantity from public.sale_items where sale_id = s.id and customer_plan_id is not null group by 1, 2 order by 1, 2 loop
      update public.customer_plan_items set used = used - i.quantity where customer_plan_id = i.customer_plan_id and service_id = i.service_id;
      insert into public.plan_usages (customer_plan_id, service_id, quantity, sale_id, staff_id) values (i.customer_plan_id, i.service_id, -i.quantity, s.id, v_staff);
    end loop;
  end if;
  r := private.cancel_sale_base(p_sale, p_reason, p_restock);
  return r;
end $$;

-- ================================================================ LGPD: os dados novos entram na exportação e na anonimização
alter function public.export_customer_data(uuid) rename to export_customer_base;
alter function public.export_customer_base(uuid) set schema private;
create function public.export_customer_data(p_customer uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v jsonb := private.export_customer_base(p_customer); -- confere permissão e unidade
begin
  return v || jsonb_build_object(
    'agendamentos', (select coalesce(jsonb_agg(to_jsonb(a) || jsonb_build_object('servicos', (select jsonb_agg(name) from public.appointment_services where appointment_id = a.id)) order by a.starts_at), '[]') from public.appointments a where a.customer_id = p_customer),
    'avaliacoes', (select coalesce(jsonb_agg(to_jsonb(r) order by r.created_at), '[]') from public.reviews r where r.customer_id = p_customer),
    'planos', (select coalesce(jsonb_agg(to_jsonb(cp) || jsonb_build_object('itens', (select jsonb_agg(to_jsonb(i)) from public.customer_plan_items i where i.customer_plan_id = cp.id)) order by cp.starts_at), '[]') from public.customer_plans cp where cp.customer_id = p_customer));
end $$;
alter function public.anonymize_customer(uuid, text) rename to anonymize_customer_base;
alter function public.anonymize_customer_base(uuid, text) set schema private;
create function public.anonymize_customer(p_customer uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_name text := (select full_name from public.customers where id = p_customer);
begin
  perform private.anonymize_customer_base(p_customer, p_reason); -- confere permissão, unidade e justificativa
  update public.appointments set status = 'cancelled', cancelled_at = private.clock(), cancel_reason = 'Cadastro anonimizado' where customer_id = p_customer and status = 'scheduled';
  update public.appointments set note = null where customer_id = p_customer and note is not null;
  update public.reviews set comment = '' where customer_id = p_customer;
  delete from public.notifications where customer_id is null and kind = 'plan_request' and starts_with(body, v_name || ' ');
end $$;

-- ================================================================ home do app
alter function public.my_home() rename to my_home_base;
alter function public.my_home_base() set schema private;
create function public.my_home() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v jsonb := private.my_home_base(); c uuid := private.current_customer_id();
begin
  if private.run_reminders() > 0 then v := jsonb_set(v, '{unread}', to_jsonb((select count(*) from public.notifications where customer_id = c and read_at is null))); end if;
  return v || jsonb_build_object(
    'next_appointment', (select jsonb_build_object('id', a.id, 'starts_at', a.starts_at, 'staff_name', m.full_name, 'services', (select jsonb_agg(name order by name) from public.appointment_services where appointment_id = a.id))
      from public.appointments a join public.staff_members m on m.id = a.staff_id where a.customer_id = c and a.status = 'scheduled' and a.ends_at > private.clock() order by a.starts_at limit 1),
    'pending_review', (select jsonb_build_object('sale_id', s.id, 'paid_at', s.paid_at, 'services', (select jsonb_agg(name order by name) from public.sale_items where sale_id = s.id and service_id is not null))
      from public.sales s where s.customer_id = c and s.status = 'paid' and s.paid_at > private.clock() - interval '7 days' and not exists (select 1 from public.reviews where sale_id = s.id)
        and exists (select 1 from public.sale_items where sale_id = s.id and service_id is not null) order by s.paid_at desc limit 1),
    -- O aparelho agenda um aviso local para cada item desta lista.
    'reminders', (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'starts_at', a.starts_at, 'remind_at', a.starts_at - make_interval(mins => private.setting_int(a.unit_id, 'reminder_minutes', 120))) order by a.starts_at), '[]')
      from public.appointments a where a.customer_id = c and a.status = 'scheduled' and a.starts_at > private.clock()),
    'plans', private.customer_plans_json(c));
end $$;
create function public.my_appointments() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare c uuid := private.current_customer_id();
begin
  if c is null then raise exception 'Acesso restrito.' using errcode = '42501'; end if;
  return (select coalesce(jsonb_agg(x.j order by x.starts_at desc), '[]') from (
    select a.starts_at, jsonb_build_object('id', a.id, 'starts_at', a.starts_at, 'ends_at', a.ends_at, 'status', a.status, 'total_cents', a.total_cents, 'staff_name', m.full_name, 'cancel_reason', a.cancel_reason,
      'cancel_until', a.starts_at - make_interval(mins => private.setting_int(a.unit_id, 'booking_cancel_minutes', 120)),
      'can_cancel', a.status = 'scheduled' and private.clock() <= a.starts_at - make_interval(mins => private.setting_int(a.unit_id, 'booking_cancel_minutes', 120)),
      'remind_at', a.starts_at - make_interval(mins => private.setting_int(a.unit_id, 'reminder_minutes', 120)),
      'services', (select jsonb_agg(jsonb_build_object('name', s.name, 'price_cents', s.price_cents, 'duration_min', s.duration_min) order by s.price_cents desc, s.name) from public.appointment_services s where s.appointment_id = a.id)) j
    from public.appointments a join public.staff_members m on m.id = a.staff_id where a.customer_id = c order by a.starts_at desc limit 50) x);
end $$;

-- ================================================================ acesso
do $$ declare t text; begin
  foreach t in array array['business_hours', 'schedule_blocks', 'appointments', 'appointment_services', 'reviews', 'plans', 'plan_items', 'customer_plans', 'customer_plan_items', 'plan_usages'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
  end loop;
end $$;
grant update (is_open, opens, closes, break_start, break_end) on public.business_hours to authenticated;
grant update (is_bookable) on public.staff_members to authenticated;
create policy staff_bookable on public.staff_members for update to authenticated using (unit_id = (select private.current_unit_id()) and (select private.has_permission('agenda.manage')));
create policy staff_read on public.business_hours for select to authenticated using (unit_id = (select private.current_unit_id()));
create policy settings_write on public.business_hours for update to authenticated using (unit_id = (select private.current_unit_id()) and (select private.has_permission('settings.manage')));
create policy agenda_read on public.schedule_blocks for select to authenticated using (unit_id = (select private.current_unit_id()) and (select private.has_permission('agenda.view')));
create policy own_or_staff on public.appointments for select to authenticated using (customer_id = (select private.current_customer_id()) or unit_id = (select private.current_unit_id()) and (select private.has_permission('agenda.view')));
create policy own_or_staff on public.appointment_services for select to authenticated using (appointment_id in (select id from public.appointments));
create policy own_or_staff on public.reviews for select to authenticated using (customer_id = (select private.current_customer_id()) or unit_id = (select private.current_unit_id()) and (select private.has_permission('reviews.view')));
create policy staff_read on public.plans for select to authenticated using (unit_id = (select private.current_unit_id()));
create policy staff_read on public.plan_items for select to authenticated using (plan_id in (select id from public.plans));
create policy own_or_staff on public.customer_plans for select to authenticated using (customer_id = (select private.current_customer_id()) or unit_id = (select private.current_unit_id()) and (select private.has_permission('customers.view')));
create policy own_or_staff on public.customer_plan_items for select to authenticated using (customer_plan_id in (select id from public.customer_plans));
create policy own_or_staff on public.plan_usages for select to authenticated using (customer_plan_id in (select id from public.customer_plans));

do $$ declare f record; begin
  for f in select p.oid::regprocedure as sig from pg_proc p where p.pronamespace in ('public'::regnamespace, 'private'::regnamespace)
      and p.proname in ('setting_int', 'actor_unit', 'slot_is_free', 'services_duration', 'run_reminders', 'customer_plans_json', 'plans_json', 'cancel_sale_base', 'my_home_base', 'export_customer_base', 'anonymize_customer_base', 'export_customer_data', 'anonymize_customer',
        'booking_options', 'available_slots', 'book_appointment', 'cancel_appointment', 'finish_appointment', 'block_schedule', 'unblock_schedule', 'submit_review', 'reviews_summary', 'save_plan', 'customer_active_plans', 'list_plans', 'my_plans', 'my_appointments', 'request_plan', 'cancel_sale', 'my_home') loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
  end loop;
end $$;
grant execute on function public.booking_options(), public.available_slots(uuid[], date, uuid), public.book_appointment(uuid[], timestamptz, uuid, text, uuid, text), public.cancel_appointment(uuid, text),
  public.finish_appointment(uuid, text), public.block_schedule(timestamptz, timestamptz, text, uuid), public.unblock_schedule(uuid), public.submit_review(uuid, integer, text), public.reviews_summary(date, date),
  public.save_plan(uuid, jsonb), public.customer_active_plans(uuid), public.list_plans(), public.my_plans(), public.my_appointments(), public.request_plan(uuid), public.cancel_sale(uuid, text, boolean), public.my_home(), public.export_customer_data(uuid), public.anonymize_customer(uuid, text) to authenticated;

do $$ begin
  if current_database() = 'postgres' and exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('appointment-reminders', '*/5 * * * *', 'select private.run_reminders()');
  end if;
end $$;
