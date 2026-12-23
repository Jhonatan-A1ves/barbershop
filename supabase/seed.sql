-- DADOS DE DEMONSTRAÇÃO · executado somente por `supabase db reset` no ambiente local.
-- O catálogo real vem da migration corte_fino; aqui só há clientes fictícios.
-- CPFs são exemplos de documentação e telefones são fictícios (90000-xxxx).
update private.environment set name = 'local';

do $$
declare u uuid := (select id from public.business_units limit 1); c record; v uuid;
begin
  for c in select * from (values
    ('João Demonstração', '12345678909', '65900000001', date '1994-05-12', 400), ('Rafael Exemplo', '11144477735', '65900000002', date '1988-11-03', 380),
    ('Bruno Fictício', '52998224725', '65900000003', date '2001-02-20', 60), ('Lucas Amostra', '39053344705', '65900000004', date '1979-07-30', 25)) x(name, cpf, phone, birth, ago) loop
    v := private.create_customer(u, c.name, c.cpf, c.phone, c.birth);
    perform private.verify_customer(v, null);
    update public.customers set created_at = now() - make_interval(days => c.ago) where id = v;
  end loop;
  perform private.create_customer(u, 'Diego Pendente', '98765432100', '65900000005', date '1996-09-09');
end $$;
