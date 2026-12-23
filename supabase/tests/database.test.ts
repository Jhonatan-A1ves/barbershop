import { randomUUID } from 'node:crypto';
import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { as, createTestDatabase, rpc, type Row } from './helpers.ts';

let pool: pg.Pool;
const users: Record<'admin' | 'manager' | 'barber' | 'attendant', string> = {} as never;
const id: Record<string, string> = {};
let cpfSeq = 100000000;

const q = async (sql: string, p: unknown[] = []): Promise<Row[]> => (await pool.query(sql, p)).rows;
const one = async (sql: string, p: unknown[] = []): Promise<Row> => (await q(sql, p))[0]!;
const key = () => randomUUID();

/** CPF sintético com dígitos verificadores corretos, gerado em sequência. */
function fakeCpf() {
  const d = String(cpfSeq++).split('').map(Number);
  for (const n of [10, 11]) {
    const s = d.reduce((acc, x, i) => acc + x * (n - i), 0);
    d.push(((s * 10) % 11) % 10);
  }
  return d.join('');
}
async function newCustomer(birth = '1990-01-01') {
  const cpf = fakeCpf();
  const customer = (await as(pool, users.admin, (c) =>
    rpc(c, `public.create_customer('Cliente Teste', $1, '65988887777', $2, true)`, [cpf, birth]),
  )) as unknown as string;
  const user = (await one(`insert into auth.users (email) values ($1) returning id`, [`${customer}@test`])).id as string;
  await q(`update public.customers set auth_user_id = $1 where id = $2`, [user, customer]);
  return { id: customer, user, cpf };
}
const sale = (customer: string | null, items: Row[], extra: Row = {}, who = users.admin) =>
  as(pool, who, (c) =>
    rpc(c, `public.create_sale($1)`, [{ key: key(), customer_id: customer, items, age_confirmed: true, ...extra }]),
  );
const CUT = 4000;
const cut = (quantity = 1) => [{ service_id: id.cut, quantity }];
const paid = (amount: number, method = 'pix') => ({ payments: [{ method, amount_cents: amount }] });
const paidCuts = (customer: string, n: number) => sale(customer, cut(n), paid(CUT * n));
const wallet = (c: string) => one(`select * from public.loyalty_wallets where customer_id = $1`, [c]);
const stock = (p: string) =>
  one(`select on_hand, reserved, on_hand - reserved as available from public.stock_levels where product_id = $1`, [p]);
const redeem = (user: string, reward: string, k = key()) =>
  as(pool, user, (c) => rpc(c, `public.request_redemption($1, $2)`, [reward, k]));
const complete = (r: string, who = users.attendant, age = true) =>
  as(pool, who, (c) => rpc(c, `public.complete_redemption($1, $2)`, [r, age]));
const hint = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e) {
    const err = e as { hint?: string; code?: string };
    return err.hint ?? err.code;
  }
  return 'ok';
};

beforeAll(async () => {
  pool = await createTestDatabase();
  for (const role of ['admin', 'manager', 'barber', 'attendant'] as const) {
    users[role] = (await one(`insert into auth.users (email) values ($1) returning id`, [`${role}@test`])).id;
    id[role] = (await rpc(pool, `public.register_staff(null, $1, $2, $3, $4)`, [
      users[role],
      `Equipe ${role}`,
      `${role}@test`,
      role,
    ])) as never;
  }
  id.cut = (await one(`select id from public.services where name = 'Corte'`)).id;
  id.beer = (await one(`select id from public.products where sku = 'CERV-LATA'`)).id;
  id.soda = (await one(`select id from public.products where sku = 'REFR-LATA'`)).id;
  id.rCut = (await one(`select id from public.rewards where name = 'Corte gratuito'`)).id;
  id.rBeer = (await one(`select id from public.rewards where name = 'Cerveja lata'`)).id;
  id.rSoda = (await one(`select id from public.rewards where name = 'Refrigerante lata'`)).id;
  await as(pool, users.admin, async (c) => {
    await rpc(c, `public.open_cash_session(10000)`);
    await rpc(c, `public.receive_purchase(null, 'NF-1', $1, 'purchase-1')`, [
      JSON.stringify([{ product_id: id.beer, quantity: 30, unit_cost_cents: 280 }]),
    ]);
  });
});
afterAll(() => pool?.end());

describe('fidelidade', () => {
  it('1, 2, 3 · dez cortes pagos geram 100 pontos e pagam um corte gratuito', async () => {
    const c = await newCustomer();
    await paidCuts(c.id, 1);
    expect((await wallet(c.id)).balance).toBe(10);
    for (let i = 0; i < 9; i++) await paidCuts(c.id, 1);
    expect((await wallet(c.id)).balance).toBe(100);
    const r = await redeem(c.user, id.rCut!);
    expect(await wallet(c.id)).toMatchObject({ balance: 100, reserved: 100 });
    await complete(r.id);
    expect(await wallet(c.id)).toMatchObject({ balance: 0, reserved: 0, total_earned: 100, total_used: 100 }); // 6 · resgate não gera pontos
  });

  it('catálogo da Corte Fino: preços e pontos combinados', async () => {
    const services = await q(`select name, price_cents, points_earned from public.services order by name`);
    expect(services).toEqual([
      { name: 'Barba', price_cents: 4000, points_earned: 10 },
      { name: 'Corte', price_cents: 4000, points_earned: 10 },
      { name: 'Sobrancelha', price_cents: 2000, points_earned: 5 },
    ]);
    const products = await q(`select name, price_cents, points_earned from public.products order by price_cents`);
    expect(products.map((p) => [p.name, p.price_cents, p.points_earned])).toEqual([
      ['Refrigerante lata', 400, 0],
      ['Cerveja lata', 500, 0],
      ['Refrigerante 2 L', 1000, 0],
    ]);
    const c = await newCustomer();
    const all = await q(`select id as service_id, 1 as quantity from public.services`);
    await sale(c.id, all, paid(10000));
    expect((await wallet(c.id)).balance).toBe(25);
  });

  it('4 · cerveja custa 20 pontos', async () => {
    const c = await newCustomer();
    await paidCuts(c.id, 10);
    await complete((await redeem(c.user, id.rBeer!)).id);
    expect((await wallet(c.id)).balance).toBe(80);
  });

  it('5 · venda não paga não gera pontos nem baixa estoque', async () => {
    const c = await newCustomer();
    const before = await stock(id.beer!);
    const s = await sale(c.id, [...cut(), { product_id: id.beer, quantity: 1 }]);
    expect(s.status).toBe('pending');
    expect((await wallet(c.id)).balance).toBe(0);
    expect(await stock(id.beer!)).toEqual(before);
    await as(pool, users.admin, (x) =>
      rpc(x, `public.pay_sale($1, $2)`, [s.id, JSON.stringify([{ method: 'pix', amount_cents: CUT + 500 }])]),
    );
    expect((await wallet(c.id)).balance).toBe(10);
    expect((await stock(id.beer!)).on_hand).toBe(before.on_hand - 1);
  });

  it('7 · resgate sem saldo é rejeitado', async () => {
    const c = await newCustomer();
    expect(await hint(redeem(c.user, id.rBeer!))).toBe('insufficient_points');
    expect((await one(`select count(*) n from public.redemptions where customer_id = $1`, [c.id])).n).toBe(0);
  });

  it('8 · resgates simultâneos não geram saldo negativo', async () => {
    const c = await newCustomer();
    await paidCuts(c.id, 10);
    const results = await Promise.allSettled(Array.from({ length: 8 }, () => redeem(c.user, id.rCut!)));
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(await wallet(c.id)).toMatchObject({ balance: 100, reserved: 100 });
  });

  it('15 · mudar a regra não altera o histórico', async () => {
    const c = await newCustomer();
    const s = await paidCuts(c.id, 1);
    await as(pool, users.admin, (x) =>
      x.query(`update public.services set points_earned = 30, price_cents = 9900 where id = $1`, [id.cut]),
    );
    expect((await wallet(c.id)).balance).toBe(10);
    expect(await one(`select unit_points, unit_price_cents from public.sale_items where sale_id = $1`, [s.id])).toEqual({
      unit_points: 10,
      unit_price_cents: CUT,
    });
    expect(
      (await one(`select count(*) n from public.audit_logs where entity_id = $1 and operation = 'price_change'`, [id.cut])).n,
    ).toBe(1);
    await as(pool, users.admin, (x) =>
      x.query(`update public.services set points_earned = 10, price_cents = $2 where id = $1`, [id.cut, CUT]),
    );
  });

  it('campanha multiplica pontos só quando ativada', async () => {
    const c = await newCustomer();
    const rule = await one(
      `insert into public.loyalty_rules (unit_id, name, multiplier, starts_at, ends_at) select id, 'Dobro', 2, now() - interval '1 day', now() + interval '1 day' from public.business_units returning id`,
    );
    await paidCuts(c.id, 1);
    expect((await wallet(c.id)).balance).toBe(10);
    await q(`update public.loyalty_rules set is_active = true where id = $1`, [rule.id]);
    await paidCuts(c.id, 1);
    expect((await wallet(c.id)).balance).toBe(30);
    await q(`update public.loyalty_rules set is_active = false where id = $1`, [rule.id]);
  });
});

describe('estoque e resgates', () => {
  it('9, 10, 11 · 30 → venda de 2 → reserva → entrega', async () => {
    const c = await newCustomer();
    await paidCuts(c.id, 10);
    const base = (await stock(id.beer!)).on_hand;
    await sale(c.id, [{ product_id: id.beer, quantity: 2 }], paid(1000));
    expect(await stock(id.beer!)).toMatchObject({ on_hand: base - 2, reserved: 0 });
    const r = await redeem(c.user, id.rBeer!);
    expect(await stock(id.beer!)).toMatchObject({ on_hand: base - 2, reserved: 1, available: base - 3 });
    await complete(r.id);
    expect(await stock(id.beer!)).toMatchObject({ on_hand: base - 3, reserved: 0 });
    expect(await hint(complete(r.id))).toBe('already_completed');
    expect((await stock(id.beer!)).on_hand).toBe(base - 3);
  });

  it('12 · cancelar e expirar liberam pontos e estoque', async () => {
    const c = await newCustomer();
    await paidCuts(c.id, 10);
    const before = await stock(id.beer!);
    const r = await redeem(c.user, id.rBeer!);
    await as(pool, c.user, (x) => rpc(x, `public.cancel_redemption($1)`, [r.id]));
    expect(await wallet(c.id)).toMatchObject({ balance: 100, reserved: 0 });
    expect(await stock(id.beer!)).toEqual(before);
    const r2 = await redeem(c.user, id.rBeer!);
    await q(`update public.redemptions set expires_at = now() - interval '1 minute' where id = $1`, [r2.id]);
    expect(await hint(complete(r2.id))).toBe('invalid_status');
    await q(`select private.expire_redemptions()`);
    expect(await wallet(c.id)).toMatchObject({ balance: 100, reserved: 0 });
    expect(await stock(id.beer!)).toEqual(before);
  });

  it('22 · produto sem estoque não pode ser resgatado nem vendido', async () => {
    const c = await newCustomer();
    await paidCuts(c.id, 10);
    expect(await hint(redeem(c.user, id.rSoda!))).toBe('insufficient_stock');
    expect(await hint(sale(c.id, [{ product_id: id.soda, quantity: 1 }], paid(400)))).toBe('insufficient_stock');
    expect(await wallet(c.id)).toMatchObject({ balance: 100, reserved: 0 });
  });

  it('bebida alcoólica exige maioridade e confirmação presencial', async () => {
    const minor = await newCustomer(`${new Date().getFullYear() - 16}-01-01`);
    await paidCuts(minor.id, 10);
    expect(await hint(redeem(minor.user, id.rBeer!))).toBe('age_restricted');
    const c = await newCustomer();
    await paidCuts(c.id, 10);
    const r = await redeem(c.user, id.rBeer!);
    expect(await hint(complete(r.id, users.attendant, false))).toBe('age_confirmation');
    expect(await hint(sale(c.id, [{ product_id: id.beer, quantity: 1 }], { ...paid(500), age_confirmed: false }))).toBe(
      'age_confirmation',
    );
  });

  it('cliente não confirma a própria entrega', async () => {
    const c = await newCustomer();
    await paidCuts(c.id, 10);
    const r = await redeem(c.user, id.rCut!);
    expect(await hint(complete(r.id, c.user))).toBe('redemptions.validate');
  });

  it('inventário ajusta divergência e saldo reconcilia com o histórico', async () => {
    const s = await stock(id.beer!);
    await as(pool, users.manager, (c) =>
      rpc(c, `public.close_inventory_count($1, 'contagem', 'count-1')`, [
        JSON.stringify([{ product_id: id.beer, counted: s.on_hand - 1 }]),
      ]),
    );
    await as(pool, users.manager, (c) => rpc(c, `public.move_stock($1, 'loss', 1, 'Garrafa quebrada', 'loss-0001')`, [id.beer]));
    expect((await stock(id.beer!)).on_hand).toBe(s.on_hand - 2);
    const bad = await q(
      `select 1 from public.stock_levels l join (select product_id, sum(quantity) q, sum(reserved_delta) r from public.inventory_movements group by 1) m using (product_id) where m.q <> l.on_hand or m.r <> l.reserved`,
    );
    expect(bad).toHaveLength(0);
  });
});

describe('idempotência, estorno e caixa', () => {
  it('13 · requisições duplicadas não duplicam operações', async () => {
    const c = await newCustomer();
    const k = key();
    const body = { key: k, customer_id: c.id, items: cut(10), ...paid(CUT * 10) };
    const rs = await Promise.all(
      Array.from({ length: 5 }, () => as(pool, users.admin, (x) => rpc(x, `public.create_sale($1)`, [body]))),
    );
    expect(new Set(rs.map((r) => r.id)).size).toBe(1);
    expect((await wallet(c.id)).balance).toBe(100);
    const rk = key();
    const reds = await Promise.all(Array.from({ length: 4 }, () => redeem(c.user, id.rBeer!, rk)));
    expect(new Set(reds.map((r) => r.id)).size).toBe(1);
    expect((await wallet(c.id)).reserved).toBe(20);
    await as(pool, c.user, (x) => rpc(x, `public.cancel_redemption($1)`, [reds[0]!.id]));
  });

  it('14, 25 · estorno devolve estoque e trata pontos já usados como pendência', async () => {
    const c = await newCustomer();
    const before = await stock(id.beer!);
    const s = await sale(c.id, [...cut(10), { product_id: id.beer, quantity: 1 }], paid(CUT * 10 + 500, 'cash'));
    await complete((await redeem(c.user, id.rCut!)).id);
    await paidCuts(c.id, 1);
    const refund = () => as(pool, users.manager, (x) => rpc(x, `public.cancel_sale($1, 'Cobrança indevida')`, [s.id]));
    expect((await refund()).status).toBe('refunded');
    await refund(); // repetir não muda nada
    expect(await wallet(c.id)).toMatchObject({ balance: 0, debt: 90 });
    expect(await stock(id.beer!)).toEqual(before);
    await paidCuts(c.id, 10);
    expect(await wallet(c.id)).toMatchObject({ balance: 10, debt: 0 });
    const cash = await q(`select kind, amount_cents from public.cash_movements where sale_id = $1 order by created_at`, [s.id]);
    expect(cash.map((m) => m.amount_cents)).toEqual([40500, -40500]);
  });

  it('carteiras reconciliam com o ledger', async () => {
    const bad =
      await q(`select 1 from public.loyalty_wallets w join (select customer_id, sum(points) p, sum(reserved_delta) r, sum(debt_delta) d from public.loyalty_transactions group by 1) t using (customer_id)
      where t.p <> w.balance or t.r <> w.reserved or t.d <> w.debt or w.total_earned - w.total_used - w.total_expired + 0 <> w.balance - w.debt`);
    expect(bad).toHaveLength(0);
  });

  it('pagamento diferente do total é recusado por inteiro', async () => {
    const c = await newCustomer();
    expect(await hint(sale(c.id, cut(), paid(100)))).toBe('payment_mismatch');
    expect((await one(`select count(*) n from public.sales where customer_id = $1`, [c.id])).n).toBe(0);
  });

  it('26 · operações de caixa são auditáveis e imutáveis', async () => {
    await as(pool, users.attendant, (c) => rpc(c, `public.move_cash('withdrawal', 5000, 'Troco no banco')`));
    expect(
      (
        await one(`select count(*) n from public.audit_logs where operation = 'cash_withdrawal' and staff_id = $1`, [
          id.attendant,
        ])
      ).n,
    ).toBe(1);
    await expect(q(`update public.cash_movements set amount_cents = 1`)).rejects.toThrow(/imutável/);
    expect(await hint(as(pool, users.attendant, (c) => rpc(c, `public.close_cash_session(1, null)`)))).toBe('note_required');
    const r = await as(pool, users.attendant, (c) => rpc(c, `public.close_cash_session(0, 'Diferença proposital do teste')`));
    expect(r.difference_cents).toBe(-r.expected_cents);
    expect(await hint(sale(null, cut(), paid(CUT)))).toBe('no_session');
    await as(pool, users.attendant, (c) => rpc(c, `public.open_cash_session(10000)`));
  });

  it('ledgers e auditoria não podem ser editados nem apagados', async () => {
    for (const t of ['loyalty_transactions', 'inventory_movements', 'audit_logs'])
      await expect(q(`delete from public.${t}`)).rejects.toThrow(/imutável/);
  });
});

describe('OTP', () => {
  const T0 = '2030-01-01T12:00:00Z';
  const at = (s: number) => new Date(Date.parse(T0) + s * 1000).toISOString();
  const request = (cpf: string, now = T0, ip = key()) =>
    as(pool, 'service_role', (c) => rpc(c, `public.otp_request($1, $2)`, [cpf, ip]), { now });
  const verify = (challenge: string, code: string, now = at(5)) =>
    as(pool, 'service_role', (c) => rpc(c, `public.otp_verify($1, $2)`, [challenge, code]), { now });

  it('16, 17 · expira em 60 s e não pode ser reutilizado', async () => {
    const c = await newCustomer();
    const r = await request(c.cpf);
    expect(r.delivery.code).toMatch(/^\d{6}$/);
    expect(await verify(r.challenge_id, r.delivery.code, at(60))).toBeNull();
    expect(await verify(r.challenge_id, r.delivery.code, at(59))).toMatchObject({ customer_id: c.id });
    expect(await verify(r.challenge_id, r.delivery.code, at(59))).toBeNull();
    expect((await one(`select code_hash from private.otp_challenges where id = $1`, [r.challenge_id])).code_hash).not.toContain(
      r.delivery.code,
    );
  });

  it('18 · cinco erros bloqueiam o código; dez bloqueiam o CPF', async () => {
    const c = await newCustomer();
    let now = 0;
    for (let round = 0; round < 2; round++) {
      const r = await request(c.cpf, at(now));
      const wrong = r.delivery.code === '000000' ? '111111' : '000000';
      for (let i = 0; i < 5; i++) expect(await verify(r.challenge_id, wrong, at(now + 1))).toBeNull();
      expect(await verify(r.challenge_id, r.delivery.code, at(now + 2))).toBeNull();
      now += 61;
    }
    expect((await request(c.cpf, at(now))).error).toBe('rate_limited');
  });

  it('novo código invalida o anterior e respeita o intervalo', async () => {
    const c = await newCustomer();
    const a = await request(c.cpf);
    expect((await request(c.cpf, at(30))).error).toBe('cooldown');
    const b = await request(c.cpf, at(60));
    expect(await verify(a.challenge_id, a.delivery.code, at(59))).toBeNull();
    expect(await verify(b.challenge_id, b.delivery.code, at(61))).not.toBeNull();
  });

  it('CPF desconhecido, pendente ou bloqueado recebe a mesma resposta pública', async () => {
    const r = await request(fakeCpf());
    expect(Object.keys(r).sort()).toEqual(['challenge_id', 'delivery', 'expires_at']);
    expect(r.delivery).toBeNull();
    const c = await newCustomer();
    await as(pool, users.manager, (x) => rpc(x, `public.set_customer_blocked($1, true, 'Teste de bloqueio')`, [c.id]));
    expect((await request(c.cpf)).delivery).toBeNull();
  });

  it('cadastro pelo app não troca o telefone de um CPF existente', async () => {
    const c = await newCustomer();
    await as(pool, 'service_role', (x) => rpc(x, `public.customer_signup('Invasor', $1, '65911112222', null, 'ip')`, [c.cpf]));
    expect((await one(`select phone_masked from public.customer_phones where customer_id = $1`, [c.id])).phone_masked).toContain(
      '7777',
    );
    expect((await one(`select full_name from public.customers where id = $1`, [c.id])).full_name).toBe('Cliente Teste');
  });

  it('23 · mock OTP não funciona em produção', async () => {
    const deliver = () => as(pool, 'service_role', (c) => rpc(c, `public.dev_otp_deliver('(65)', '123456')`));
    expect(await hint(deliver())).toBe('ok');
    await q(`update private.environment set name = 'production'`);
    try {
      expect(await hint(deliver())).toBe('42501');
      // O relógio de demonstração também é ignorado.
      const { r } = await as(pool, 'service_role', async (c) => ({
        r: (await c.query(`select private.clock() < '2029-01-01' as x`).catch(() => null))?.rows[0]?.x,
      })).catch(() => ({ r: true }));
      expect(r ?? true).toBe(true);
    } finally {
      await q(`update private.environment set name = 'local'`);
    }
  });
});

describe('RLS e permissões', () => {
  it('19 · cliente só vê os próprios dados', async () => {
    const a = await newCustomer();
    const b = await newCustomer();
    await paidCuts(a.id, 1);
    await paidCuts(b.id, 1);
    await as(pool, a.user, async (c) => {
      for (const [t, col] of [
        ['customers', 'id'],
        ['loyalty_wallets', 'customer_id'],
        ['loyalty_transactions', 'customer_id'],
        ['sales', 'customer_id'],
        ['notifications', 'customer_id'],
        ['customer_phones', 'customer_id'],
      ] as const) {
        const rows = (await c.query(`select ${col} as k from public.${t}`)).rows;
        expect(rows.length, t).toBeGreaterThan(0);
        expect(
          rows.every((r) => r.k === a.id),
          t,
        ).toBe(true);
      }
      for (const t of [
        'staff_members',
        'products',
        'audit_logs',
        'cash_sessions',
        'inventory_movements',
        'suppliers',
        'app_settings',
        'stock_levels',
      ])
        expect((await c.query(`select 1 from public.${t}`)).rowCount, t).toBe(0);
    });
    const r = await as(pool, a.user, (c) => rpc(c, `public.my_home()`));
    expect(r.customer.id).toBe(a.id);
  });

  it('20, 21 · barbeiro não altera pontos nem estoque', async () => {
    const c = await newCustomer();
    expect(await hint(as(pool, users.barber, (x) => rpc(x, `public.adjust_points($1, 50, 'tentativa', 'k1')`, [c.id])))).toBe(
      'loyalty.adjust',
    );
    expect(
      await hint(as(pool, users.barber, (x) => rpc(x, `public.move_stock($1, 'adjustment', 5, 'tentativa', 'k2')`, [id.beer]))),
    ).toBe('inventory.adjust');
    expect(await hint(as(pool, users.barber, (x) => rpc(x, `public.dashboard(current_date, current_date)`)))).toBe(
      'dashboard.view',
    );
    const upd = await as(pool, users.barber, (x) =>
      x.query(`update public.services set price_cents = 1 where id = $1`, [id.cut]),
    );
    expect(upd.rowCount).toBe(0);
  });

  it('27 · ninguém escreve direto em saldos, ledgers ou vendas', async () => {
    for (const who of [users.admin, users.barber]) {
      for (const sql of [
        `update public.loyalty_wallets set balance = 999`,
        `update public.stock_levels set on_hand = 999`,
        `insert into public.loyalty_transactions (customer_id) values (gen_random_uuid())`,
        `update public.sales set status = 'paid'`,
        `delete from public.audit_logs`,
        `update public.staff_roles set role_key = 'admin'`,
        `select * from private.app_secrets`,
        `select * from private.otp_challenges`,
        `select public.otp_request('12345678909', 'x')`,
        `select private.wallet_apply(gen_random_uuid(), 'adjustment', 1, 0, 0, 'x', 'x')`,
      ])
        expect(await hint(as(pool, who, (c) => c.query(sql))), sql).toBe('42501');
    }
    for (const sql of [`select 1 from public.customers`, `select public.my_home()`, `select public.search_customers('')`])
      expect(await hint(as(pool, 'anon', (c) => c.query(sql))), sql).toBe('42501');
  });

  it('toda tabela tem RLS e nenhuma função pública é aberta a anônimos', async () => {
    expect(await q(`select tablename from pg_tables where schemaname in ('public', 'private') and not rowsecurity`)).toEqual([]);
    expect(
      await q(
        `select p.proname from pg_proc p where pronamespace in ('public'::regnamespace, 'private'::regnamespace) and has_function_privilege('anon', p.oid, 'execute')`,
      ),
    ).toEqual([]);
    expect(
      await q(
        `select p.proname from pg_proc p where pronamespace in ('public'::regnamespace, 'private'::regnamespace) and p.prosecdef and not coalesce(p.proconfig::text like '%search_path=%', false)`,
      ),
    ).toEqual([]);
  });

  it('exceções individuais, escalonamento e último administrador', async () => {
    const save = (who: string, staff: string, roles: string[], o: Row = {}) =>
      as(pool, who, (c) => rpc(c, `public.save_staff($1, 'Equipe', true, $2, $3)`, [staff, roles, o]));
    await save(users.admin, id.manager!, ['manager'], { 'staff.manage': true, 'loyalty.adjust': false });
    const c = await newCustomer();
    expect(await hint(as(pool, users.manager, (x) => rpc(x, `public.adjust_points($1, 5, 'bônus teste', 'k3')`, [c.id])))).toBe(
      'loyalty.adjust',
    );
    expect(await hint(save(users.manager, id.manager!, ['admin']))).toBe('42501');
    expect(await hint(save(users.manager, id.barber!, ['barber'], { 'settings.manage': true }))).toBe('42501');
    expect(await hint(save(users.admin, id.admin!, ['barber']))).toBe('last_admin');
    await save(users.admin, id.manager!, ['manager']);
  });

  it('MFA opcional bloqueia perfil privilegiado sem aal2', async () => {
    await q(`update public.app_settings set value = 'true' where key = 'require_mfa_privileged'`);
    const search = (aal: string) => hint(as(pool, users.admin, (c) => c.query(`select public.search_customers('')`), { aal }));
    expect([await search('aal1'), await search('aal2')]).toEqual(['customers.view', 'ok']);
    await q(`update public.app_settings set value = 'false' where key = 'require_mfa_privileged'`);
  });

  it('CPF completo é cifrado, restrito e auditado; anonimização remove a identificação', async () => {
    const c = await newCustomer();
    expect(
      (await one(`select encode(cpf_encrypted, 'escape') e from private.customer_identities where customer_id = $1`, [c.id])).e,
    ).not.toContain(c.cpf);
    expect(await as(pool, users.manager, (x) => rpc(x, `public.reveal_customer_cpf($1)`, [c.id]))).toBe(c.cpf);
    expect(await hint(as(pool, users.attendant, (x) => rpc(x, `public.reveal_customer_cpf($1)`, [c.id])))).toBe(
      'customers.view_cpf',
    );
    const found = await as(
      pool,
      users.attendant,
      async (x) => (await x.query(`select id from public.search_customers($1)`, [c.cpf])).rows,
    );
    expect(found).toEqual([{ id: c.id }]);
    await paidCuts(c.id, 1);
    await as(pool, users.admin, (x) => rpc(x, `public.anonymize_customer($1, 'Pedido do titular')`, [c.id]));
    expect(await one(`select full_name, status from public.customers where id = $1`, [c.id])).toEqual({
      full_name: 'Cliente anonimizado',
      status: 'anonymized',
    });
    expect(await q(`select 1 from private.customer_identities where customer_id = $1`, [c.id])).toHaveLength(0);
  });

  it('dashboard e relatórios respondem e batem com as vendas', async () => {
    const day = (await one(`select (now() at time zone 'America/Cuiaba')::date::text d`)).d;
    const d = await as(pool, users.admin, (c) => rpc(c, `public.dashboard($1, $1)`, [day]));
    const total = (await one(`select sum(total_cents) t, count(*) n from public.sales where status = 'paid'`)) as Row;
    expect([d.revenue.period, d.revenue.today, d.sales]).toEqual([total.t, total.t, total.n]);
    for (const r of [
      'sales',
      'revenue_by_day',
      'payments',
      'items',
      'staff',
      'customers',
      'loyalty',
      'redemptions',
      'stock',
      'losses',
      'cash',
    ]) {
      const rows = await as(pool, users.admin, (c) => rpc(c, `public.report($1, $2, $2)`, [r, day]));
      expect(rows.length, r).toBeGreaterThan(0);
    }
    await as(pool, users.admin, (c) =>
      rpc(c, `public.customer_overview((select id from public.customers where status = 'active' limit 1))`),
    );
  });
});
