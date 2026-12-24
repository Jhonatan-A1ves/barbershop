import { randomUUID } from 'node:crypto';
import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { as, createTestDatabase, rpc, type Row } from './helpers.ts';

let pool: pg.Pool;
let owner = '';
let staffId = '';
const svc: Record<string, string> = {};
const customers: { id: string; user: string }[] = [];
const q = async (sql: string, p: unknown[] = []): Promise<Row[]> => (await pool.query(sql, p)).rows;
const hint = async (p: Promise<unknown>) =>
  p.then(
    () => 'ok',
    (e: { hint?: string; code?: string }) => e.hint ?? e.code,
  );
const at = (iso: string) => ({ now: new Date(iso).toISOString() });
// Segunda-feira, 4 de março de 2030, 08:00 em Cuiabá.
const MON = '2030-03-04T12:00:00Z';
const local = (h: string, day = '2030-03-04') => `${day}T${h}:00-04:00`;
const book = (user: string, start: string, services = [svc.Corte], now = MON, key = randomUUID() as string) =>
  as(pool, user, (c) => rpc(c, `public.book_appointment($1, $2, $3, $4)`, [services, start, staffId, key]), at(now));
const slots = async (user: string, services: string[], day = '2030-03-04', now = MON) =>
  (
    await as(
      pool,
      user,
      async (c) =>
        (
          await c.query(
            `select to_char(starts_at at time zone 'America/Cuiaba', 'HH24:MI') h from public.available_slots($1, $2)`,
            [services, day],
          )
        ).rows,
      at(now),
    )
  ).map((r) => r.h as string);
const sell = (body: Row, now = MON) =>
  as(pool, owner, (c) => rpc(c, `public.create_sale($1)`, [{ key: randomUUID(), ...body }]), at(now));
const pay = (amount: number) => ({ payments: amount ? [{ method: 'pix', amount_cents: amount }] : [] });

beforeAll(async () => {
  pool = await createTestDatabase();
  owner = (await q(`insert into auth.users (email) values ('dono@test') returning id`))[0]!.id;
  staffId = (await rpc(pool, `public.register_staff(null, $1, 'Dono', 'dono@test', 'admin')`, [owner])) as never;
  for (const s of await q(`select id, name from public.services`)) svc[s.name] = s.id;
  for (const c of await q(`select id from public.customers where status = 'active' order by created_at`)) {
    const user = (await q(`insert into auth.users (email) values ($1) returning id`, [`${c.id}@test`]))[0]!.id;
    await q(`update public.customers set auth_user_id = $1 where id = $2`, [user, c.id]);
    customers.push({ id: c.id, user });
  }
  await as(pool, owner, (c) => rpc(c, `public.open_cash_session(0)`), at(MON));
});
afterAll(() => pool?.end());

describe('agenda', () => {
  it('respeita expediente, almoço, antecedência e duração', async () => {
    const h = await slots(customers[0]!.user, [svc.Corte!]);
    expect(h[0]).toBe('09:00');
    expect(h).toContain('11:15'); // 40 min cabem antes do almoço
    expect(h).not.toContain('11:30');
    expect(h).not.toContain('12:30');
    expect(h).toContain('13:00');
    expect(h.at(-1)).toBe('18:15');
    expect((await slots(customers[0]!.user, [svc.Corte!, svc.Barba!])).at(-1)).toBe('17:45');
    expect((await slots(customers[0]!.user, [svc.Corte!], '2030-03-04', local('14:00')))[0]).toBe('14:30');
    expect(await slots(customers[0]!.user, [svc.Corte!], '2030-03-10')).toEqual([]); // domingo
    expect(await slots(customers[0]!.user, [svc.Corte!], '2030-05-10')).toEqual([]); // além da janela
  });
  it('dois clientes ao mesmo tempo: só um fica com o horário', async () => {
    const r = await Promise.allSettled(customers.slice(0, 4).map((c) => book(c.user, local('09:00'))));
    expect(r.filter((x) => x.status === 'fulfilled')).toHaveLength(1);
    expect(await hint(book(customers[1]!.user, local('09:15')))).toBe('slot_taken');
    expect(await slots(customers[1]!.user, [svc.Corte!])).not.toContain('09:30');
    await q(`update public.appointments set status = 'cancelled'`);
  });
  it('repetir o pedido não duplica e há limite de horários em aberto', async () => {
    const c = customers[0]!;
    const k = randomUUID();
    const [a, b] = await Promise.all([
      book(c.user, local('10:00'), undefined, MON, k),
      book(c.user, local('10:00'), undefined, MON, k),
    ]);
    expect(a.id).toBe(b.id);
    await book(c.user, local('15:00'));
    expect(await hint(book(c.user, local('17:00')))).toBe('too_many');
    expect(await hint(book(customers[1]!.user, local('20:00')))).toBe('slot_taken');
    expect(await hint(book(customers[1]!.user, local('09:00'), undefined, local('09:10')))).toBe('too_soon');
  });
  it('cancelamento: dono do horário, dentro do prazo', async () => {
    const [mine] = await q(
      `select id from public.appointments where customer_id = $1 and status = 'scheduled' order by starts_at`,
      [customers[0]!.id],
    );
    const cancel = (user: string, now: string) =>
      as(pool, user, (c) => rpc(c, `public.cancel_appointment($1)`, [mine!.id]), at(now));
    expect(await hint(cancel(customers[1]!.user, MON))).toBe('not_found');
    expect(await hint(cancel(customers[0]!.user, local('08:30')))).toBe('too_late');
    expect(await hint(cancel(customers[0]!.user, local('07:30')))).toBe('ok');
    expect(await slots(customers[1]!.user, [svc.Corte!])).toContain('10:00');
  });
  it('bloqueio fecha a agenda e não passa por cima de cliente marcado', async () => {
    const block = (a: string, b: string) =>
      as(pool, owner, (c) => rpc(c, `public.block_schedule($1, $2, 'Folga')`, [a, b]), at(MON));
    expect(await hint(block(local('14:00'), local('16:00')))).toBe('has_appointments');
    await block(local('16:00'), local('19:00'));
    expect((await slots(customers[1]!.user, [svc.Corte!])).at(-1)).toBe('14:15');
    expect(
      await hint(as(pool, customers[1]!.user, (c) => rpc(c, `public.block_schedule(now(), now() + interval '1 hour', 'x')`))),
    ).toBe('agenda.manage');
  });
  it('lembrete sai uma única vez, na hora certa', async () => {
    const count = async () => (await q(`select count(*) n from public.notifications where kind = 'reminder'`))[0]!.n;
    const run = (now: string) => as(pool, customers[0]!.user, (c) => rpc(c, `public.my_home()`), at(now));
    const early = await run(local('12:30'));
    expect([await count(), early.next_appointment.services]).toEqual([0, ['Corte']]);
    await run(local('13:10'));
    await run(local('13:20'));
    expect(await count()).toBe(1);
  });
  it('cobrar o agendamento conclui o atendimento e não cobra duas vezes', async () => {
    const [a] = await q(`select id, customer_id from public.appointments where status = 'scheduled'`);
    const body = {
      customer_id: a!.customer_id,
      appointment_id: a!.id,
      items: [{ service_id: svc.Corte, quantity: 1 }],
      ...pay(4000),
    };
    expect(await hint(sell({ ...body, customer_id: customers[1]!.id }))).toBe('not_found');
    await sell(body, local('15:40'));
    expect((await q(`select status from public.appointments where id = $1`, [a!.id]))[0]!.status).toBe('completed');
    expect(await hint(sell(body, local('15:41')))).toBe('invalid_status');
  });
  it('cliente só enxerga a própria agenda e nada escreve direto', async () => {
    await book(customers[1]!.user, local('09:00', '2030-03-05'));
    await as(pool, customers[2]!.user, async (c) => {
      for (const t of ['appointments', 'appointment_services', 'customer_plans', 'reviews', 'schedule_blocks', 'plans'])
        expect((await c.query(`select 1 from public.${t}`)).rowCount, t).toBe(0);
    });
    for (const sql of [
      `update public.appointments set status = 'completed'`,
      `insert into public.reviews (rating) values (5)`,
      `update public.customer_plan_items set used = 0`,
      `update public.staff_members set is_active = false`,
    ])
      expect(await hint(as(pool, owner, (c) => c.query(sql))), sql).toBe('42501');
  });
});

describe('avaliação', () => {
  it('uma por atendimento pago, só do próprio cliente', async () => {
    const c = customers[0]!;
    const home = await as(pool, c.user, (x) => rpc(x, `public.my_home()`), at(local('16:00')));
    const sale = home.pending_review.sale_id;
    const send = (user: string, n: number, now = local('16:00')) =>
      as(pool, user, (x) => rpc(x, `public.submit_review($1, $2, 'Muito bom')`, [sale, n]), at(now));
    expect(await hint(send(customers[1]!.user, 5))).toBe('not_found');
    expect(await hint(send(c.user, 6))).toBe('invalid_rating');
    await send(c.user, 2);
    await send(c.user, 5);
    expect(await q(`select rating, staff_id from public.reviews`)).toEqual([{ rating: 2, staff_id: staffId }]);
    expect((await q(`select count(*) n from public.notifications where kind = 'low_rating'`))[0]!.n).toBe(1);
    expect((await as(pool, c.user, (x) => rpc(x, `public.my_home()`), at(local('16:00')))).pending_review).toBeNull();
    const s = await as(pool, owner, (x) => rpc(x, `public.reviews_summary('2030-03-04', '2030-03-04')`), at(local('16:00')));
    expect([s.average, s.total]).toEqual([2, 1]);
  });
});

describe('pacotes e assinaturas', () => {
  let plan = '';
  let mine: Row;
  const c = () => customers[2]!;
  const active = async (now = MON) => (await as(pool, c().user, (x) => rpc(x, `public.my_plans()`), at(now))) as unknown as Row[];
  const use = (id: string, now = local('10:00'), n = 1) =>
    sell({ customer_id: c().id, items: [{ service_id: svc.Corte, quantity: n, use_plan: id }], ...pay(0) }, now);

  it('venda ativa o plano; cliente comum não cria plano', async () => {
    const body = {
      kind: 'subscription',
      name: 'Assinatura teste',
      price_cents: 7000,
      validity_days: 30,
      items: [{ service_id: svc.Corte, quantity: 2 }],
    };
    expect(await hint(as(pool, c().user, (x) => rpc(x, `public.save_plan(null, $1)`, [body])))).toBe('plans.manage');
    plan = (await as(pool, owner, (x) => rpc(x, `public.save_plan(null, $1)`, [body]))) as never;
    expect(await hint(sell({ items: [{ plan_id: plan, quantity: 1 }], ...pay(7000) }))).toBe('customer_required');
    await sell({ customer_id: c().id, items: [{ plan_id: plan, quantity: 1 }] }); // aguardando pagamento
    expect(await active()).toEqual([]);
    await sell({ customer_id: c().id, items: [{ plan_id: plan, quantity: 1 }], ...pay(7000) });
    [mine] = (await active()) as [Row];
    expect(mine).toMatchObject({ name: 'Assinatura teste', items: [{ name: 'Corte', total: 2, used: 0 }] });
  });
  it('uso sai a zero, não gera pontos e respeita o saldo, mesmo em paralelo', async () => {
    const r = await Promise.allSettled([use(mine.id), use(mine.id), use(mine.id)]);
    expect(r.filter((x) => x.status === 'fulfilled')).toHaveLength(2);
    expect((await active(local('10:01')))[0]!.items[0].used).toBe(2);
    expect((await q(`select balance from public.loyalty_wallets where customer_id = $1`, [c().id]))[0]!.balance).toBe(0);
    expect(await hint(use(mine.id))).toBe('plan_exhausted');
    expect(
      await hint(
        sell({ customer_id: customers[1]!.id, items: [{ service_id: svc.Corte, quantity: 1, use_plan: mine.id }], ...pay(0) }),
      ),
    ).toBe('plan_invalid');
  });
  it('estorno devolve o uso; plano já usado não é estornado', async () => {
    const cancel = (id: string) =>
      as(pool, owner, (x) => rpc(x, `public.cancel_sale($1, 'Lançado errado')`, [id]), at(local('11:00')));
    const [usage] = await q(`select sale_id from public.plan_usages limit 1`);
    await cancel(usage!.sale_id);
    await cancel(usage!.sale_id);
    expect((await active(local('11:00')))[0]!.items[0].used).toBe(1);
    const [cp] = await q(`select sale_id from public.customer_plans where id = $1`, [mine.id]);
    expect(await hint(cancel(cp!.sale_id))).toBe('plan_used');
    const bad = await q(
      `select 1 from public.customer_plan_items i where used <> (select coalesce(sum(quantity), 0) from public.plan_usages u where u.customer_plan_id = i.customer_plan_id and u.service_id = i.service_id)`,
    );
    expect(bad).toHaveLength(0);
  });
  it('renovar antes do fim soma o período; vencido não cobre serviço', async () => {
    await sell({ customer_id: c().id, items: [{ plan_id: plan, quantity: 1 }], ...pay(7000) }, local('09:00', '2030-03-20'));
    const list = await active(local('09:00', '2030-03-20'));
    expect(list).toHaveLength(2);
    expect(list[1]!.starts_at).toBe(list[0]!.ends_at);
    expect(await hint(use(mine.id, local('10:00', '2030-04-10')))).toBe('plan_invalid');
  });
});

describe('LGPD', () => {
  it('exporta e anonimiza agenda, avaliações e planos', async () => {
    const c = customers[0]!;
    await as(
      pool,
      owner,
      (x) =>
        rpc(x, `public.book_appointment($1, $2, $3, $4, $5, 'Prefere máquina 2')`, [
          [svc.Corte],
          local('10:00', '2030-03-06'),
          staffId,
          randomUUID(),
          c.id,
        ]),
      at(MON),
    );
    const data = await as(pool, owner, (x) => rpc(x, `public.export_customer_data($1)`, [c.id]));
    expect([data.agendamentos.length > 0, data.avaliacoes.length, data.planos]).toEqual([true, 1, []]);
    expect(await hint(as(pool, c.user, (x) => rpc(x, `public.export_customer_data($1)`, [c.id])))).toBe('privacy.manage');
    await as(pool, owner, (x) => rpc(x, `public.anonymize_customer($1, 'Pedido do titular')`, [c.id]));
    expect(
      await q(`select 1 from public.appointments where customer_id = $1 and (status = 'scheduled' or note is not null)`, [c.id]),
    ).toHaveLength(0);
    expect((await q(`select rating, comment from public.reviews where customer_id = $1`, [c.id]))[0]).toEqual({
      rating: 2,
      comment: '',
    });
  });
});
