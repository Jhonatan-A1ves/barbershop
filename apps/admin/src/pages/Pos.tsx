import { format, type CustomerPlan, type Plan } from '@barbershop/shared';
import { Beer, CircleCheck, CupSoda, Eye, Minus, Plus, Repeat, Scissors, ShoppingBag, Slice, SprayCan } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { rpc, supabase, useAction, useRows, useRpc, type Row } from '~/lib/api';
import { useAuth, useStaff } from '~/lib/auth';
import { CustomerPicker } from '~/lib/CustomerPicker';
import { Button, cx, Dialog, Empty, IconButton, Input, PageHeader, SearchBox, Skeleton, Tabs, Toggle } from '~/ui';

type Kind = 'service' | 'product' | 'plan';
type Line = {
  kind: Kind;
  id: string;
  name: string;
  price: number;
  points: number;
  age: boolean;
  max: number;
  quantity: number;
  professional: string;
  /** O operador preferiu cobrar mesmo havendo saldo no plano. */
  charge?: boolean;
};
type Sale = { id: string; number: number; status: string; total_cents: number; points_earned: number; points_bonus: number };

/** Ícone decorativo pelo nome; sem correspondência, o do tipo. */
function ItemIcon({ kind, name }: { kind: Kind; name: string }) {
  const n = name.toLowerCase();
  const Icon =
    kind === 'plan'
      ? Repeat
      : kind === 'service'
        ? /barba/.test(n)
          ? Slice
          : /sobrancelha/.test(n)
            ? Eye
            : Scissors
        : /cerveja|chopp/.test(n)
          ? Beer
          : /refrigerante|água|suco|energético/.test(n)
            ? CupSoda
            : SprayCan;
  return <Icon className="size-7" strokeWidth={1.7} aria-hidden />;
}

export function Pos() {
  const me = useStaff();
  const { can } = useAuth();
  const [tab, setTab] = useState<Kind>('service');
  const [q, setQ] = useState('');
  const [customer, setCustomer] = useState<{ id: string; name: string } | null>(null);
  const [lines, setLines] = useState<Line[]>([]);
  const [discount, setDiscount] = useState('');
  const [age, setAge] = useState(false);
  const [split, setSplit] = useState<Record<string, string>>({});
  const [method, setMethod] = useState<string | null>(null);
  const [saleKey, setSaleKey] = useState(() => crypto.randomUUID());
  const [done, setDone] = useState<Sale | null>(null);
  const [params, setParams] = useSearchParams();
  const booking = params.get('agendamento');
  const [loaded, setLoaded] = useState<string | null>(null);
  const appointment = useRows(
    ['appointments', 'pos', booking],
    () =>
      supabase
        .from('appointments')
        .select('id,status,staff_id,customers(id,full_name),appointment_services(service_id)')
        .eq('id', booking ?? '')
        .eq('status', 'scheduled'),
    Boolean(booking),
  );
  const plans = useRpc<Plan[]>('list_plans');
  const active = useRpc<CustomerPlan[]>('customer_active_plans', { p_customer: customer?.id }, { enabled: Boolean(customer) });

  const services = useRows(['services', 'pos'], () =>
    supabase.from('services').select('id,name,price_cents,points_earned,duration_min').eq('is_active', true).order('name'),
  );
  const products = useRows(['products', 'pos'], () =>
    supabase
      .from('products')
      .select('id,name,price_cents,points_earned,age_restricted,sku,barcode,stock_levels(on_hand,reserved)')
      .eq('is_active', true)
      .eq('is_sellable', true)
      .order('name'),
  );
  const team = useRows(['staff', 'pos'], () =>
    supabase.from('staff_members').select('id,full_name').eq('is_active', true).order('full_name'),
  );
  const methods = useRows<{ key: string; label: string }>(['methods'], () =>
    supabase.from('payment_methods').select('key,label').eq('is_active', true).order('position'),
  );
  const cash = useRpc<Row | null>('current_cash_session');

  // Veio da agenda: cliente e serviços já entram na venda.
  const booked = appointment.data?.[0];
  if (booking && booked && services.data && loaded !== booking) {
    setLoaded(booking);
    setCustomer({ id: booked.customers.id, name: booked.customers.full_name });
    setLines(
      services.data
        .filter((s) => booked.appointment_services.some((x: Row) => x.service_id === s.id))
        .map((s) => ({
          kind: 'service',
          id: s.id,
          name: s.name,
          price: s.price_cents,
          points: s.points_earned,
          age: false,
          max: 99,
          quantity: 1,
          professional: booked.staff_id,
        })),
    );
  }
  /** Plano do cliente com saldo suficiente para a linha inteira. */
  const coverage = (l: Line) => {
    if (!customer || l.kind !== 'service') return undefined;
    for (const p of active.data ?? []) {
      const i = p.items.find((x) => x.service_id === l.id);
      if (i && i.total - i.used >= l.quantity && new Date(p.starts_at) <= new Date()) return { plan: p, left: i.total - i.used };
    }
  };
  const covered = (l: Line) => (l.charge ? undefined : coverage(l));

  const items = useMemo(() => {
    const list =
      tab === 'plan'
        ? (plans.data ?? []).map((p) => ({
            kind: 'plan' as const,
            id: p.id,
            name: p.name,
            price: p.price_cents,
            points: p.points_earned,
            age: false,
            max: 1,
            note: `${p.items.map((i) => `${i.quantity}× ${i.name}`).join(', ')}, ${p.validity_days} dias`,
            find: '',
          }))
        : tab === 'service'
          ? (services.data ?? []).map((s) => ({
              kind: 'service' as const,
              id: s.id,
              name: s.name,
              price: s.price_cents,
              points: s.points_earned,
              age: false,
              max: 99,
              note: `${s.duration_min} min`,
              find: '',
            }))
          : (products.data ?? []).map((p) => {
              const max = (p.stock_levels as Row[]).reduce((n, l) => n + l.on_hand - l.reserved, 0);
              return {
                kind: 'product' as const,
                id: p.id,
                name: p.name,
                price: p.price_cents,
                points: p.points_earned,
                age: p.age_restricted,
                max,
                note: max > 0 ? `${max} em estoque` : 'Sem estoque',
                find: `${p.sku} ${p.barcode ?? ''}`,
              };
            });
    const t = q.trim().toLowerCase();
    return t ? list.filter((i) => `${i.name} ${i.find}`.toLowerCase().includes(t)) : list;
  }, [tab, q, services.data, products.data, plans.data]);

  const add = (i: (typeof items)[number]) =>
    setLines((ls) => {
      const found = ls.find((l) => l.id === i.id);
      if (found) return ls.map((l) => (l === found ? { ...l, quantity: Math.min(l.max, l.quantity + 1) } : l));
      return [
        ...ls,
        {
          kind: i.kind,
          id: i.id,
          name: i.name,
          price: i.price,
          points: i.points,
          age: i.age,
          max: i.max,
          quantity: 1,
          professional: me.id,
        },
      ];
    });
  const setQty = (id: string, n: number) =>
    setLines((ls) =>
      n < 1 ? ls.filter((l) => l.id !== id) : ls.map((l) => (l.id === id ? { ...l, quantity: Math.min(l.max, n) } : l)),
    );

  const subtotal = lines.reduce((n, l) => n + (covered(l) ? 0 : l.price * l.quantity), 0);
  const off = discount.trim() === '' ? 0 : format.parseMoney(discount);
  const total = subtotal - (off ?? 0);
  const points = customer && total > 0 ? lines.reduce((n, l) => n + (covered(l) ? 0 : l.points * l.quantity), 0) : 0;
  const needsAge = lines.some((l) => l.age);
  const splitting = method === 'split';
  const payments = splitting
    ? Object.entries(split)
        .map(([m, v]) => ({ method: m, amount_cents: v.trim() ? format.parseMoney(v) : 0 }))
        .filter((p) => p.amount_cents !== 0)
    : method
      ? [{ method, amount_cents: total }]
      : [];
  const paid = payments.reduce((n, p) => n + (p.amount_cents ?? NaN), 0);
  const invalidDiscount = off === null || off > subtotal;
  const needsCustomer = !customer && lines.some((l) => l.kind === 'plan');
  const ready = lines.length > 0 && !needsCustomer && !invalidDiscount && (!needsAge || age);
  const payable = ready && cash.data && (total === 0 || (method && paid === total));

  const reset = () => {
    setLines([]);
    setCustomer(null);
    setDiscount('');
    setAge(false);
    setMethod(null);
    setSplit({});
    setSaleKey(crypto.randomUUID());
    if (booking) setParams({}, { replace: true });
  };
  // A chave só muda depois do sucesso: repetir o clique nunca duplica a venda.
  const save = useAction((pay: boolean) =>
    rpc<Sale>('create_sale', {
      p: {
        key: saleKey,
        customer_id: customer?.id ?? null,
        discount_cents: off ?? 0,
        age_confirmed: age,
        ...(booked && booked.customers.id === customer?.id ? { appointment_id: booked.id } : {}),
        items: lines.map((l) => ({
          [`${l.kind}_id`]: l.id,
          quantity: l.quantity,
          ...(covered(l) ? { use_plan: covered(l)!.plan.id } : {}),
          professional_id: l.kind === 'service' ? l.professional : null,
        })),
        ...(pay ? { payments: total === 0 ? [] : payments } : {}),
      },
    }),
  );
  const finish = (pay: boolean) => save.mutate(pay, { onSuccess: (s) => (setDone(s), reset()) });

  return (
    <>
      <PageHeader title="Nova venda">
        {cash.isSuccess && !cash.data ? (
          <Link to="/caixa" className="font-semibold text-warn underline underline-offset-4">
            Abra o caixa para receber pagamentos
          </Link>
        ) : null}
      </PageHeader>
      <div className="grid items-start gap-4 lg:grid-cols-[1fr_380px]">
        <div className="min-w-0">
          <div className="flex flex-wrap items-start justify-between gap-x-4">
            <Tabs
              value={tab}
              onChange={setTab}
              options={[
                { value: 'service', label: 'Serviços' },
                { value: 'product', label: 'Produtos' },
                { value: 'plan', label: 'Planos' },
              ]}
            />
            <SearchBox
              value={q}
              onChange={setQ}
              placeholder={tab === 'product' ? 'Nome, SKU ou código de barras' : 'Buscar pelo nome'}
            />
          </div>
          <div className="grid grid-cols-2 gap-3 pt-3 sm:grid-cols-3 lg:pt-0">
            {{ service: services, product: products, plan: plans }[tab].isPending
              ? Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-28" />)
              : null}
            {items.map((i) => {
              const inCart = lines.find((l) => l.id === i.id)?.quantity;
              return (
                <button
                  key={i.id}
                  type="button"
                  disabled={i.max < 1}
                  onClick={() => add(i)}
                  className={cx(
                    'raised relative flex min-h-44 flex-col justify-between rounded-xl bg-surface p-5 text-left ring-2 transition hover:-translate-y-0.5 active:translate-y-0 disabled:cursor-not-allowed disabled:opacity-45',
                    inCart ? 'ring-accent' : 'ring-transparent',
                  )}
                >
                  <span className="grid size-14 place-items-center rounded-lg bg-elevated text-accent">
                    <ItemIcon kind={i.kind} name={i.name} />
                  </span>
                  <span className="mt-4 block">
                    <b className="block text-[17px] leading-snug font-bold">{i.name}</b>
                    <span className="text-[13px] text-muted">
                      {i.note}
                      {i.points ? `, ${i.points} pts` : ''}
                    </span>
                    <span className="mt-1.5 block text-xl font-display">{format.money(i.price)}</span>
                  </span>
                  {inCart ? (
                    <span className="absolute top-4 right-4 grid size-8 place-items-center rounded-full bg-accent font-extrabold text-on-accent">
                      {inCart}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
          {!items.length && services.isSuccess && products.isSuccess && plans.isSuccess ? (
            <Empty
              icon={ShoppingBag}
              title="Nada encontrado"
              text={
                tab === 'plan' ? 'Crie pacotes e assinaturas em Planos.' : 'Tente outro termo ou cadastre o item no catálogo.'
              }
            />
          ) : null}
        </div>

        <section aria-label="Venda atual" className="raised flex flex-col gap-4 rounded-xl bg-surface p-5 lg:sticky lg:top-20">
          <CustomerPicker value={customer} onChange={setCustomer} />
          {lines.length === 0 ? (
            <p className="py-8 text-center text-muted">Toque nos itens para montar a venda.</p>
          ) : (
            <ul className="-my-1 max-h-[34vh] overflow-y-auto">
              {lines.map((l) => (
                <li key={l.id} className="border-b py-3 last:border-0">
                  <div className="flex items-center gap-2">
                    <span className="min-w-0 flex-1">
                      <b className="block truncate font-semibold">{l.name}</b>
                      <span className={cx('text-[13px]', covered(l) ? 'font-semibold text-ok' : 'text-muted')}>
                        {covered(l) ? `Coberto por ${covered(l)!.plan.name}` : format.money(l.price * l.quantity)}
                      </span>
                    </span>
                    <IconButton label={`Diminuir ${l.name}`} icon={Minus} onClick={() => setQty(l.id, l.quantity - 1)} />
                    <b className="w-5 text-center">{l.quantity}</b>
                    <IconButton
                      label={`Aumentar ${l.name}`}
                      icon={Plus}
                      disabled={l.quantity >= l.max}
                      onClick={() => setQty(l.id, l.quantity + 1)}
                    />
                  </div>
                  {coverage(l) ? (
                    <Toggle
                      label="Usar o plano do cliente"
                      hint={`Saldo: ${coverage(l)!.left}`}
                      checked={!l.charge}
                      onChange={(v) => setLines((ls) => ls.map((x) => (x.id === l.id ? { ...x, charge: !v } : x)))}
                    />
                  ) : null}
                  {l.kind === 'service' && (team.data?.length ?? 0) > 1 ? (
                    <select
                      aria-label={`Profissional de ${l.name}`}
                      value={l.professional}
                      onChange={(e) =>
                        setLines((ls) => ls.map((x) => (x.id === l.id ? { ...x, professional: e.target.value } : x)))
                      }
                      className="mt-1 h-8 max-w-full rounded-lg bg-elevated px-2 text-[13px]"
                    >
                      {team.data!.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.full_name}
                        </option>
                      ))}
                    </select>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
          {needsCustomer ? <p className="text-warn">Identifique o cliente para vender um plano.</p> : null}
          {needsAge ? (
            <Toggle label="Maioridade conferida" hint="Há bebida alcoólica na venda." checked={age} onChange={setAge} />
          ) : null}
          {can('sales.discount') && lines.length ? (
            <Input
              label="Desconto (R$)"
              inputMode="decimal"
              placeholder="0,00"
              value={discount}
              onChange={(e) => setDiscount(e.target.value)}
              error={invalidDiscount ? 'Informe um valor até o total da venda.' : undefined}
            />
          ) : null}
          <div className="-mx-5 bg-[var(--shop-wine)] px-5 py-4 text-white">
            <div className="flex items-center justify-between">
              <span className="font-semibold">Total</span>
              <span className="text-[34px] leading-none font-display">{format.money(Math.max(0, total))}</span>
            </div>
            {customer && total > 0 ? <p className="mt-1.5 text-right font-semibold">Gera {format.points(points)}</p> : null}
          </div>
          {total > 0 || !lines.length ? (
            <div className="grid grid-cols-3 gap-2">
              {[...(methods.data ?? []), { key: 'split', label: 'Dividir' }].map((m) => (
                <button
                  key={m.key}
                  type="button"
                  aria-pressed={method === m.key}
                  onClick={() => setMethod(m.key)}
                  className={cx(
                    'h-10 rounded-md border text-[13px] font-semibold transition',
                    method === m.key
                      ? 'border-accent bg-accent-soft text-accent'
                      : 'border-line-strong text-muted hover:text-ink',
                  )}
                >
                  {m.label}
                </button>
              ))}
            </div>
          ) : null}
          {splitting && total > 0 ? (
            <div className="grid grid-cols-2 gap-2">
              {methods.data?.map((m) => (
                <Input
                  key={m.key}
                  label={m.label}
                  inputMode="decimal"
                  placeholder="0,00"
                  value={split[m.key] ?? ''}
                  onChange={(e) => setSplit({ ...split, [m.key]: e.target.value })}
                />
              ))}
              <p className={cx('col-span-2 text-[13px]', paid === total ? 'text-ok' : 'text-warn')}>
                {Number.isNaN(paid)
                  ? 'Confira os valores.'
                  : paid === total
                    ? 'Valores conferem.'
                    : paid < total
                      ? `Faltam ${format.money(total - paid)}`
                      : `Passou ${format.money(paid - total)}`}
              </p>
            </div>
          ) : null}
          <Button
            kind="primary"
            className="h-12 text-base"
            loading={save.isPending && save.variables}
            disabled={!payable || save.isPending}
            onClick={() => finish(true)}
          >
            {lines.length && total === 0 ? 'Concluir atendimento' : 'Confirmar pagamento'}
          </Button>
          <Button
            kind="ghost"
            loading={save.isPending && !save.variables}
            disabled={!ready || save.isPending}
            onClick={() => finish(false)}
          >
            Deixar aguardando pagamento
          </Button>
        </section>
      </div>
      <Dialog
        open={done !== null}
        onClose={() => setDone(null)}
        title={done?.status === 'paid' ? 'Venda concluída' : 'Venda aguardando pagamento'}
      >
        {done ? (
          <div className="flex flex-col items-center gap-2 text-center">
            <CircleCheck className={cx('size-12', done.status === 'paid' ? 'text-ok' : 'text-warn')} strokeWidth={1.5} />
            <p className="text-3xl font-display">{format.money(done.total_cents)}</p>
            <p className="text-muted">
              Venda #{done.number}
              {done.points_earned
                ? `. ${format.points(done.points_earned + done.points_bonus)} creditados.`
                : done.status === 'pending'
                  ? '. Receba depois em Vendas.'
                  : '.'}
            </p>
            <Button kind="primary" className="mt-4 w-full" autoFocus onClick={() => setDone(null)}>
              Próxima venda
            </Button>
          </div>
        ) : null}
      </Dialog>
    </>
  );
}
