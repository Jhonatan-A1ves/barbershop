-- DADOS DE DEMONSTRAÇÃO · executado somente por `supabase db reset` no ambiente local.
-- CPFs são exemplos de documentação e telefones são fictícios (90000-xxxx).
update private.environment set name = 'local';

do $$
declare u uuid := (select id from public.business_units limit 1); c record; v uuid; sup uuid; n int := 0;
begin
  insert into public.categories (unit_id, kind, name) select u, 'service', x from unnest(array['Cabelo', 'Barba', 'Combos', 'Detalhes']) x;
  insert into public.categories (unit_id, kind, name) select u, 'product', x from unnest(array['Cervejas', 'Refrigerantes', 'Energéticos', 'Água', 'Pomadas', 'Shampoos', 'Cosméticos', 'Acessórios', 'Insumos internos']) x;
  insert into public.suppliers (unit_id, name, contact_name) values (u, 'Distribuidora Demonstração', 'Contato fictício') returning id into sup;

  insert into public.services (unit_id, category_id, name, description, price_cents, duration_min, points_earned, is_haircut)
  select u, (select id from public.categories where kind = 'service' and name = x.cat), x.name, x.descr, x.price, x.dur, x.pts, x.hair from (values
    ('Corte masculino', 'Cabelo', 'Máquina, tesoura e finalização.', 4500, 40, 10, true),
    ('Barba', 'Barba', 'Toalha quente, navalha e balm.', 3500, 30, 5, false),
    ('Corte + barba', 'Combos', 'O serviço completo.', 7500, 70, 20, true),
    ('Sobrancelha', 'Detalhes', 'Alinhamento na navalha.', 1500, 15, 0, false),
    ('Acabamento', 'Detalhes', 'Pezinho e contorno.', 2000, 15, 0, false)) x(name, cat, descr, price, dur, pts, hair);

  insert into public.products (unit_id, category_id, supplier_id, name, description, sku, cost_cents, price_cents, min_stock, is_sellable, age_restricted, track_lots)
  select u, (select id from public.categories where kind = 'product' and name = x.cat), sup, x.name, x.descr, x.sku, x.cost, x.price, x.mins, x.sell, x.age, false from (values
    ('Cerveja long neck', 'Cervejas', 'Gelada, 330 ml.', 'CERV-330', 280, 500, 12, true, true),
    ('Refrigerante lata', 'Refrigerantes', '350 ml.', 'REFR-350', 220, 600, 12, true, false),
    ('Água mineral', 'Água', '500 ml.', 'AGUA-500', 90, 300, 12, true, false),
    ('Energético', 'Energéticos', '250 ml.', 'ENER-250', 550, 1200, 6, true, false),
    ('Pomada modeladora', 'Pomadas', 'Fixação forte, acabamento fosco.', 'POMA-120', 2200, 5000, 5, true, false),
    ('Shampoo para barba', 'Shampoos', 'Limpeza suave, 200 ml.', 'SHAM-200', 1800, 4200, 4, true, false),
    ('Lâmina descartável', 'Insumos internos', 'Uso interno.', 'LAMI-100', 45, 0, 50, false, false)) x(name, cat, descr, sku, cost, price, mins, sell, age);

  insert into public.rewards (unit_id, category, service_id, product_id, name, description, points_cost, is_goal, is_featured)
  select u, x.cat, (select id from public.services where name = x.svc), (select id from public.products where sku = x.sku), x.name, x.descr, x.cost, x.goal, x.feat from (values
    ('service', 'Corte masculino', null, 'Corte gratuito', 'Seu próximo corte por conta da casa.', 100, true, true),
    ('drink', null, 'CERV-330', 'Cerveja long neck', 'Para acompanhar o atendimento.', 20, false, true),
    ('drink', null, 'REFR-350', 'Refrigerante lata', 'Gelado, na hora.', 15, false, true),
    ('product', null, 'POMA-120', 'Pomada modeladora', 'Leve o acabamento da barbearia para casa.', 100, false, false),
    ('service', 'Barba', null, 'Barba completa', 'Toalha quente e navalha.', 70, false, false)) x(cat, svc, sku, name, descr, cost, goal, feat);

  for c in select * from (values
    ('João Demonstração', '12345678909', '65900000001', date '1994-05-12', 400), ('Rafael Exemplo', '11144477735', '65900000002', date '1988-11-03', 380),
    ('Bruno Fictício', '52998224725', '65900000003', date '2001-02-20', 60), ('Lucas Amostra', '39053344705', '65900000004', date '1979-07-30', 25)) x(name, cpf, phone, birth, ago) loop
    v := private.create_customer(u, c.name, c.cpf, c.phone, c.birth);
    perform private.verify_customer(v, null);
    update public.customers set created_at = now() - make_interval(days => c.ago) where id = v;
  end loop;
  perform private.create_customer(u, 'Diego Pendente', '98765432100', '65900000005', date '1996-09-09');
end $$;
