-- Corte Fino · Catálogo inicial real, usado em todos os ambientes.
-- Só preenche uma unidade ainda sem serviços. Depois disso, tudo é editado pelo painel.
-- Custo e estoque começam em zero: entram pela tela de Entradas.
do $$
declare u uuid := (select id from public.business_units order by created_at limit 1);
begin
  if exists (select 1 from public.services where unit_id = u) then return; end if;
  update public.business_units set name = 'Corte Fino' where id = u;

  insert into public.categories (unit_id, kind, name) select u, 'service', x from unnest(array['Cabelo', 'Barba', 'Sobrancelha']) x;
  insert into public.categories (unit_id, kind, name) select u, 'product', x from unnest(array['Cervejas', 'Refrigerantes', 'Energéticos', 'Água', 'Pomadas', 'Shampoos', 'Cosméticos', 'Acessórios', 'Insumos internos']) x;

  insert into public.services (unit_id, category_id, name, price_cents, duration_min, points_earned, is_haircut)
  select u, (select id from public.categories where unit_id = u and kind = 'service' and name = x.cat), x.name, x.price, x.dur, x.pts, x.hair from (values
    ('Corte', 'Cabelo', 4000, 40, 10, true),
    ('Barba', 'Barba', 4000, 30, 10, false),
    ('Sobrancelha', 'Sobrancelha', 2000, 15, 5, false)) x(name, cat, price, dur, pts, hair);

  insert into public.products (unit_id, category_id, name, sku, price_cents, min_stock, age_restricted)
  select u, (select id from public.categories where unit_id = u and kind = 'product' and name = x.cat), x.name, x.sku, x.price, x.mins, x.age from (values
    ('Cerveja lata', 'Cervejas', 'CERV-LATA', 500, 12, true),
    ('Refrigerante lata', 'Refrigerantes', 'REFR-LATA', 400, 12, false),
    ('Refrigerante 2 L', 'Refrigerantes', 'REFR-2L', 1000, 4, false)) x(name, cat, sku, price, mins, age);

  insert into public.rewards (unit_id, category, service_id, product_id, name, description, points_cost, is_goal, is_featured)
  select u, x.cat, (select id from public.services where unit_id = u and name = x.svc), (select id from public.products where unit_id = u and sku = x.sku), x.name, x.descr, x.cost, x.goal, true from (values
    ('service', 'Corte', null, 'Corte gratuito', 'Seu próximo corte por conta da casa.', 100, true),
    ('drink', null, 'CERV-LATA', 'Cerveja lata', 'Gelada, para acompanhar o atendimento.', 20, false),
    ('drink', null, 'REFR-LATA', 'Refrigerante lata', 'Gelado, na hora.', 15, false)) x(cat, svc, sku, name, descr, cost, goal);
end $$;
