-- BARBERSHOP · Dados de referência, RLS, privilégios, Storage e agendamentos

insert into public.permissions (key, label, area) values
  ('dashboard.view', 'Ver dashboard', 'Gestão'), ('reports.view', 'Ver relatórios', 'Gestão'), ('reports.revenue', 'Visualizar faturamento', 'Gestão'),
  ('customers.view', 'Ver clientes', 'Clientes'), ('customers.manage', 'Cadastrar e editar clientes', 'Clientes'), ('customers.verify', 'Verificar cadastro e telefone', 'Clientes'),
  ('customers.view_cpf', 'Ver CPF completo', 'Clientes'), ('customers.block', 'Bloquear e reativar clientes', 'Clientes'), ('privacy.manage', 'Atender solicitações LGPD', 'Clientes'),
  ('catalog.manage', 'Gerenciar serviços e produtos', 'Catálogo'), ('catalog.price', 'Alterar preço', 'Catálogo'),
  ('inventory.view', 'Ver estoque', 'Estoque'), ('inventory.purchase', 'Registrar entradas', 'Estoque'), ('inventory.adjust', 'Alterar estoque', 'Estoque'),
  ('sales.view', 'Ver vendas', 'Vendas'), ('sales.create', 'Registrar venda', 'Vendas'), ('sales.cancel', 'Cancelar venda', 'Vendas'), ('sales.discount', 'Conceder desconto', 'Vendas'),
  ('cash.view', 'Ver caixa', 'Vendas'), ('cash.operate', 'Operar caixa', 'Vendas'),
  ('loyalty.manage', 'Gerenciar regras e recompensas', 'Fidelidade'), ('loyalty.adjust', 'Realizar ajuste de pontos', 'Fidelidade'), ('redemptions.validate', 'Validar resgate', 'Fidelidade'),
  ('staff.manage', 'Gerenciar funcionários', 'Administração'), ('settings.manage', 'Alterar configurações', 'Administração'), ('audit.view', 'Visualizar auditoria', 'Administração');

insert into public.roles (key, name, description, privileged) values
  ('admin', 'Administrador', 'Acesso completo e gestão de configurações.', true),
  ('manager', 'Gerente', 'Operação e gestão, conforme permissões.', true),
  ('barber', 'Barbeiro', 'Registro e consulta de serviços.', false),
  ('attendant', 'Atendente', 'Clientes, vendas e validação de resgates.', false);

insert into public.role_permissions select 'manager', key from public.permissions where key not in ('staff.manage', 'settings.manage', 'privacy.manage');
insert into public.role_permissions select 'barber', unnest(array['customers.view', 'sales.create', 'redemptions.validate']);
insert into public.role_permissions select 'attendant', unnest(array['customers.view', 'customers.manage', 'customers.verify', 'inventory.view', 'sales.view', 'sales.create', 'cash.view', 'cash.operate', 'redemptions.validate']);

insert into public.payment_methods (key, label, is_cash, position) values
  ('cash', 'Dinheiro', true, 1), ('pix', 'Pix', false, 2), ('debit', 'Débito', false, 3), ('credit', 'Crédito', false, 4), ('other', 'Outro', false, 5);

with u as (insert into public.business_units (name) values ('BARBERSHOP') returning id),
  l as (insert into public.stock_locations (unit_id, name, is_default) select id, 'Principal', true from u),
  r as (insert into public.cash_registers (unit_id, name) select id, 'Caixa principal' from u)
insert into public.app_settings (unit_id, key, value, label) select u.id, s.key, s.value::jsonb, s.label from u, (values
  ('redemption_expiry_hours', '48', 'Prazo para retirar um resgate (horas)'),
  ('allow_anonymous_sales', 'true', 'Permitir venda sem identificar o cliente'),
  ('require_mfa_privileged', 'false', 'Exigir autenticação em duas etapas de administradores e gerentes')) s(key, value, label);

-- ---------------------------------------------------------------- privilégios: nada por padrão
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke all on all functions in schema public from public, anon, authenticated;
revoke all on all functions in schema private from public, anon, authenticated;
revoke all on all tables in schema private from public, anon, authenticated, service_role;
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke execute on functions from anon, authenticated;
alter default privileges revoke execute on functions from public; -- só tem efeito sem "in schema"

grant execute on function private.has_permission(text), private.current_unit_id(), private.current_customer_id(), private.current_staff_id() to authenticated;

grant execute on function public.create_customer(text, text, text, date, boolean), public.update_customer(uuid, text, date, text), public.verify_customer(uuid),
  public.change_customer_phone(uuid, text, text), public.set_customer_blocked(uuid, boolean, text), public.reveal_customer_cpf(uuid), public.search_customers(text, text, integer, integer),
  public.customer_overview(uuid), public.adjust_points(uuid, integer, text, text), public.receive_purchase(uuid, text, jsonb, text), public.move_stock(uuid, text, integer, text, text),
  public.close_inventory_count(jsonb, text, text), public.open_cash_session(integer), public.move_cash(text, integer, text), public.close_cash_session(integer, text), public.current_cash_session(),
  public.create_sale(jsonb), public.pay_sale(uuid, jsonb), public.cancel_sale(uuid, text, boolean), public.request_redemption(uuid, text), public.cancel_redemption(uuid, text),
  public.lookup_redemption(text), public.complete_redemption(uuid, boolean), public.my_home(), public.my_rewards(), public.update_my_profile(text, text), public.mark_notifications_read(),
  public.request_my_data(text, text), public.export_customer_data(uuid), public.anonymize_customer(uuid, text), public.resolve_data_request(uuid, boolean, text), public.my_staff_profile(),
  public.save_staff(uuid, text, boolean, text[], jsonb), public.save_role_permissions(text, text[]), public.dashboard(date, date), public.report(text, date, date) to authenticated;

grant execute on function public.otp_request(text, text), public.otp_verify(uuid, text), public.link_customer_auth(uuid, uuid), public.dev_otp_deliver(text, text),
  public.customer_signup(text, text, text, date, text), public.register_staff(uuid, uuid, text, text, text) to service_role;

grant select on all tables in schema public to authenticated;
grant insert, update on public.categories, public.services, public.products, public.suppliers, public.rewards, public.loyalty_rules to authenticated;
grant update (value) on public.app_settings to authenticated;
grant update (name, timezone, logo_path) on public.business_units to authenticated;
grant update (is_active) on public.payment_methods to authenticated;

-- ---------------------------------------------------------------- RLS
do $$ declare t record; begin
  for t in select schemaname, tablename from pg_tables where schemaname in ('public', 'private') loop
    execute format('alter table %I.%I enable row level security', t.schemaname, t.tablename);
  end loop;
end $$;

-- Referência
create policy staff_read on public.permissions for select to authenticated using ((select private.current_staff_id()) is not null);
create policy staff_read on public.roles for select to authenticated using ((select private.current_staff_id()) is not null);
create policy staff_read on public.role_permissions for select to authenticated using ((select private.current_staff_id()) is not null);
create policy staff_read on public.payment_methods for select to authenticated using ((select private.current_staff_id()) is not null);
create policy settings_write on public.payment_methods for update to authenticated using ((select private.has_permission('settings.manage')));

-- Unidade e equipe
create policy staff_read on public.business_units for select to authenticated using (id = (select private.current_unit_id()));
create policy settings_write on public.business_units for update to authenticated using (id = (select private.current_unit_id()) and (select private.has_permission('settings.manage')));
create policy staff_read on public.staff_members for select to authenticated using (unit_id = (select private.current_unit_id()));
create policy staff_read on public.staff_roles for select to authenticated using (staff_id in (select id from public.staff_members));
create policy manage_read on public.staff_permission_overrides for select to authenticated using ((select private.has_permission('staff.manage')) and staff_id in (select id from public.staff_members));
create policy staff_read on public.app_settings for select to authenticated using (unit_id = (select private.current_unit_id()));
create policy settings_write on public.app_settings for update to authenticated using (unit_id = (select private.current_unit_id()) and (select private.has_permission('settings.manage')));

-- Catálogo: leitura para a equipe, escrita por permissão. O cliente usa my_rewards().
do $$ declare t text; begin
  foreach t in array array['categories', 'services', 'products', 'rewards'] loop
    execute format('create policy staff_read on public.%I for select to authenticated using (unit_id = (select private.current_unit_id()))', t);
  end loop;
  foreach t in array array['categories', 'services', 'products'] loop
    execute format('create policy catalog_insert on public.%I for insert to authenticated with check (unit_id = (select private.current_unit_id()) and (select private.has_permission(''catalog.manage'')))', t);
    execute format('create policy catalog_update on public.%I for update to authenticated using (unit_id = (select private.current_unit_id()) and (select private.has_permission(''catalog.manage'')))', t);
  end loop;
  foreach t in array array['rewards', 'loyalty_rules'] loop
    execute format('create policy loyalty_insert on public.%I for insert to authenticated with check (unit_id = (select private.current_unit_id()) and (select private.has_permission(''loyalty.manage'')))', t);
    execute format('create policy loyalty_update on public.%I for update to authenticated using (unit_id = (select private.current_unit_id()) and (select private.has_permission(''loyalty.manage'')))', t);
  end loop;
end $$;
create policy loyalty_read on public.loyalty_rules for select to authenticated using (unit_id = (select private.current_unit_id()) and (select private.has_permission('loyalty.manage')));

-- Estoque
create policy supplier_read on public.suppliers for select to authenticated using (unit_id = (select private.current_unit_id()) and (select private.has_permission('inventory.view')));
create policy supplier_insert on public.suppliers for insert to authenticated with check (unit_id = (select private.current_unit_id()) and (select private.has_permission('inventory.purchase')));
create policy supplier_update on public.suppliers for update to authenticated using (unit_id = (select private.current_unit_id()) and (select private.has_permission('inventory.purchase')));
create policy staff_read on public.stock_locations for select to authenticated using (unit_id = (select private.current_unit_id()));
create policy staff_read on public.stock_levels for select to authenticated using (location_id in (select id from public.stock_locations));
create policy inventory_read on public.inventory_movements for select to authenticated using (unit_id = (select private.current_unit_id()) and (select private.has_permission('inventory.view')));
create policy inventory_read on public.purchase_orders for select to authenticated using (unit_id = (select private.current_unit_id()) and (select private.has_permission('inventory.view')));
create policy inventory_read on public.purchase_order_items for select to authenticated using (purchase_id in (select id from public.purchase_orders));
create policy inventory_read on public.inventory_counts for select to authenticated using (unit_id = (select private.current_unit_id()) and (select private.has_permission('inventory.view')));
create policy inventory_read on public.inventory_count_items for select to authenticated using (count_id in (select id from public.inventory_counts));

-- Clientes
create policy own on public.customers for select to authenticated using (id = (select private.current_customer_id()));
create policy staff_read on public.customers for select to authenticated using (unit_id = (select private.current_unit_id()) and (select private.has_permission('customers.view')));
create policy own_or_staff on public.customer_phones for select to authenticated using (customer_id in (select id from public.customers));
create policy own_or_staff on public.loyalty_wallets for select to authenticated using (customer_id in (select id from public.customers));
create policy own_or_staff on public.loyalty_transactions for select to authenticated using (customer_id = (select private.current_customer_id())
  or (select private.has_permission('customers.view')) and customer_id in (select id from public.customers));
create policy own_or_staff on public.redemptions for select to authenticated using (customer_id = (select private.current_customer_id())
  or unit_id = (select private.current_unit_id()) and (select private.has_permission('redemptions.validate')));
create policy own_or_staff on public.notifications for select to authenticated using (customer_id = (select private.current_customer_id())
  or customer_id is null and unit_id = (select private.current_unit_id()));
create policy own_or_staff on public.data_requests for select to authenticated using (customer_id = (select private.current_customer_id())
  or (select private.has_permission('privacy.manage')) and customer_id in (select id from public.customers));

-- Vendas e caixa
create policy own_or_staff on public.sales for select to authenticated using (customer_id = (select private.current_customer_id())
  or unit_id = (select private.current_unit_id()) and ((select private.has_permission('sales.view')) or operator_id = (select private.current_staff_id())));
create policy own_or_staff on public.sale_items for select to authenticated using (sale_id in (select id from public.sales));
create policy own_or_staff on public.payments for select to authenticated using (sale_id in (select id from public.sales));
create policy cash_read on public.cash_registers for select to authenticated using (unit_id = (select private.current_unit_id()) and (select private.has_permission('cash.view')));
create policy cash_read on public.cash_sessions for select to authenticated using (register_id in (select id from public.cash_registers));
create policy cash_read on public.cash_movements for select to authenticated using (session_id in (select id from public.cash_sessions));
create policy audit_read on public.audit_logs for select to authenticated using (unit_id = (select private.current_unit_id()) and (select private.has_permission('audit.view')));

-- ---------------------------------------------------------------- Storage
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('catalog', 'catalog', true, 3145728, array['image/jpeg', 'image/png', 'image/webp']),
  ('branding', 'branding', true, 1048576, array['image/png', 'image/webp']),
  ('avatars', 'avatars', false, 2097152, array['image/jpeg', 'image/png', 'image/webp']);
create policy catalog_write on storage.objects for insert to authenticated with check (bucket_id = 'catalog' and ((select private.has_permission('catalog.manage')) or (select private.has_permission('loyalty.manage'))));
create policy branding_write on storage.objects for insert to authenticated with check (bucket_id = 'branding' and (select private.has_permission('settings.manage')));
create policy avatar_write on storage.objects for insert to authenticated with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy avatar_read on storage.objects for select to authenticated using (bucket_id = 'avatars' and ((storage.foldername(name))[1] = (select auth.uid())::text or (select private.has_permission('customers.view'))));

-- ---------------------------------------------------------------- expiração automática de resgates
do $$ begin
  if current_database() = 'postgres' and exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('expire-redemptions', '*/5 * * * *', 'select private.expire_redemptions()');
    perform cron.schedule('purge-otp', '17 4 * * *', $c$delete from private.otp_challenges where created_at < now() - interval '2 days'; delete from private.signup_attempts where created_at < now() - interval '2 days'$c$);
  end if;
end $$;
