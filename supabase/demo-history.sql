-- Histórico de demonstração (60 dias). Executado por scripts/seed-local.mjs depois de criar a equipe.
-- Usa as mesmas funções do PDV; o relógio só pode ser deslocado em ambiente local.
do $$
declare v_staff public.staff_members; d int; k int; n int; r float; c uuid[]; svc uuid[]; prod uuid[]; barbers uuid[]; items jsonb; total int; s jsonb; cust uuid; cash int; tz text := 'America/Cuiaba'; day_start timestamptz; pid uuid; r_slot timestamptz; r_staff uuid;
begin
  if not private.is_local() then raise exception 'Somente ambiente local.'; end if;
  if exists (select 1 from public.sales) then raise notice 'Histórico já existe.'; return; end if;
  perform setseed(0.42);
  select m.* into v_staff from public.staff_members m join public.staff_roles sr on sr.staff_id = m.id where sr.role_key = 'admin' and m.auth_user_id is not null limit 1;
  perform set_config('request.jwt.claims', jsonb_build_object('sub', v_staff.auth_user_id, 'role', 'authenticated')::text, true);
  select array_agg(id order by created_at) into c from public.customers where status = 'active';
  select array_agg(id order by price_cents desc) into svc from public.services;
  select array_agg(id order by price_cents) into prod from public.products where is_sellable;
  select array_agg(m.id) into barbers from public.staff_members m join public.staff_roles sr on sr.staff_id = m.id where sr.role_key = 'barber';
  day_start := (((now() at time zone tz)::date - 60) + time '08:00') at time zone tz;
  perform set_config('app.demo_now', day_start::text, true);
  perform public.receive_purchase((select id from public.suppliers limit 1), 'DEMO-001', (select jsonb_agg(jsonb_build_object('product_id', id, 'quantity', case when is_sellable then 60 else 200 end, 'unit_cost_cents', cost_cents)) from public.products), 'demo-purchase-1');
  for d in reverse 60..0 loop
    day_start := (((now() at time zone tz)::date - d) + time '08:00') at time zone tz;
    continue when extract(dow from day_start at time zone tz) = 0 or day_start > now();
    perform set_config('app.demo_now', day_start::text, true);
    perform public.open_cash_session(15000);
    n := 4 + floor(random() * 5)::int + case when extract(dow from day_start at time zone tz) >= 5 then 4 else 0 end;
    for k in 1..n loop
      exit when day_start + make_interval(mins => k * 45) > now();
      perform set_config('app.demo_now', (day_start + make_interval(mins => k * 45))::text, true);
      r := random();
      items := jsonb_build_array(jsonb_build_object('service_id', case when r < .45 then (select id from public.services where name = 'Corte') else svc[1 + floor(random() * array_length(svc, 1))::int] end,
        'quantity', 1, 'professional_id', barbers[1 + floor(random() * coalesce(array_length(barbers, 1), 1))::int]));
      if random() < .4 then
        pid := prod[1 + floor(random() * array_length(prod, 1))::int];
        if (select on_hand - reserved from public.stock_levels where product_id = pid) > 1 then items := items || jsonb_build_object('product_id', pid, 'quantity', 1); end if;
      end if;
      cust := case when random() < .5 then c[1 + floor(random() * array_length(c, 1))::int] end;
      if cust is not null and exists (select 1 from public.sales where customer_id = cust and paid_at > private.clock() - interval '6 days') then cust := null; end if;
      s := public.create_sale(jsonb_build_object('key', 'demo-' || d || '-' || k, 'customer_id', cust, 'items', items, 'age_confirmed', true));
      total := (s ->> 'total_cents')::int;
      perform public.pay_sale((s ->> 'id')::uuid, jsonb_build_array(jsonb_build_object('method', (array['pix', 'pix', 'credit', 'debit', 'cash'])[1 + floor(random() * 5)::int], 'amount_cents', total)));
    end loop;
    if d > 0 then
      perform set_config('app.demo_now', (day_start + interval '11 hours')::text, true);
      cash := private.session_expected(private.open_session());
      perform public.close_cash_session(cash, null);
    end if;
  end loop;
  perform set_config('app.demo_now', '', true);

  -- Avaliações, um plano de exemplo e a agenda dos próximos dias. Preços fictícios: o proprietário cria os planos dele no painel.
  insert into public.reviews (unit_id, sale_id, customer_id, staff_id, rating, comment, created_at)
    select x.unit_id, x.id, x.customer_id, (select professional_id from public.sale_items where sale_id = x.id and service_id is not null limit 1), (array[5, 5, 5, 4, 4, 3])[1 + x.n % 6],
      case x.n % 6 when 0 then 'Exemplo: corte ficou ótimo.' when 3 then 'Exemplo: bom, mas esperei um pouco.' else '' end, x.paid_at + interval '2 hours'
    from (select s2.*, row_number() over (order by paid_at)::int n, count(*) over (partition by customer_id order by paid_at desc rows unbounded preceding) recent from public.sales s2
      where status = 'paid' and customer_id is not null and exists (select 1 from public.sale_items where sale_id = s2.id and service_id is not null)) x where x.recent > 1 and x.n % 5 <> 0;
  if not exists (select 1 from public.plans) then
    perform public.save_plan(null, jsonb_build_object('kind', 'subscription', 'name', 'Mensal (exemplo)', 'description', 'Plano fictício para teste. Troque pelo seu.', 'price_cents', 12000, 'validity_days', 30,
      'items', jsonb_build_array(jsonb_build_object('service_id', (select id from public.services where name = 'Corte'), 'quantity', 4))));
    perform public.save_plan(null, jsonb_build_object('kind', 'package', 'name', 'Corte e barba 5x (exemplo)', 'description', 'Pacote fictício para teste. Troque pelo seu.', 'price_cents', 35000, 'validity_days', 180,
      'items', jsonb_build_array(jsonb_build_object('service_id', (select id from public.services where name = 'Corte'), 'quantity', 5), jsonb_build_object('service_id', (select id from public.services where name = 'Barba'), 'quantity', 5))));
  end if;
  for d in 0..3 loop
    for k in 2..4 loop
      select a.starts_at, a.staff_id into r_slot, r_staff from public.available_slots(array[svc[1 + (d + k) % array_length(svc, 1)]], ((now() at time zone tz)::date + d)) a order by md5(a.starts_at::text || k) limit 1;
      if r_slot is not null then perform public.book_appointment(array[svc[1 + (d + k) % array_length(svc, 1)]], r_slot, r_staff, 'demo-agenda-' || d || '-' || k, c[k]); end if;
    end loop;
  end loop;
  delete from public.notifications where customer_id is null or (kind = 'review_request' and created_at < now() - interval '3 days');
end $$;
