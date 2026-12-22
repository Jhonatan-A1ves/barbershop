import { format } from '@barbershop/shared';
import { CircleCheck, Minus, Plus, ShoppingBag, UserPlus, UserRound, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { rpc, supabase, useAction, useRows, useRpc, type Row } from '~/lib/api';
import { useAuth, useStaff } from '~/lib/auth';
import { NewCustomerDialog, type CustomerHit } from '~/lib/customers';
import {
  Badge,
  Button,
  cx,
  Dialog,
  Empty,
  IconButton,
  Input,
  PageHeader,
  SearchBox,
  Skeleton,
  Tabs,
  Toggle,
  useDebounced,
} from '~/ui';

type Line = {
  kind: 'service' | 'product';
  id: string;
  name: string;
  price: number;
  points: number;
  age: boolean;
  max: number;
  quantity: number;
  professional: string;
};
type Sale = { id: string; number: number; status: string; total_cents: number; points_earned: number; points_bonus: number };

function CustomerPicker({
  value,
  onChange,
}: {
  value: { id: string; name: string } | null;
  onChange: (c: { id: string; name: string } | null) => void;
}) {
  const { can } = useAuth();
  const [open, setOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [q, setQ] = useState('');
  const term = useDebounced(q);
  const hits = useRpc<CustomerHit[]>('search_customers', { p_query: term, p_limit: 8 }, { enabled: open });
  if (value)
    return (
      <div className="flex h-14 items-center gap-3 rounded-[12px] bg-elevated pr-2 pl-3">
        <span className="grid size-9 place-items-center rounded-full bg-gold-soft text-xs font-extrabold text-gold">
          {format.initials(value.name)}
        </span>
        <b className="min-w-0 flex-1 truncate font-semibold">{value.name}</b>
        <IconButton label="Remover cliente" icon={X} onClick={() => onChange(null)} />
      </div>
    );
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex h-14 w-full items-center gap-3 rounded-[12px] border border-dashed border-line-strong px-4 text-left font-semibold text-muted transition hover:border-gold hover:text-ink"
      >
        <UserRound className="size-5" />
        Identificar cliente para gerar pontos
      </button>
      <Dialog open={open} onClose={() => setOpen(false)} title="Identificar cliente">
        <div className="flex flex-col gap-2">
          <SearchBox autoFocus value={q} onChange={setQ} placeholder="CPF, telefone ou nome" />
          <div className="min-h-40">
            {hits.isPending ? (
              <Skeleton className="h-40" />
            ) : (
              hits.data?.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => (onChange({ id: c.id, name: c.full_name }), setOpen(false), setQ(''))}
                  className="flex h-14 w-full items-center justify-between rounded-[10px] px-3 text-left hover:bg-elevated"
                >
                  <span>
                    <b className="block font-semibold">{c.full_name}</b>
                    <span className="text-[13px] text-muted">{c.cpf_masked}</span>
                  </span>
                  {c.status === 'pending' ? (
                    <Badge tone="warn">Conferir cadastro</Badge>
                  ) : (
                    <span className="font-semibold text-gold">{format.points(c.balance)}</span>
                  )}
                </button>
              ))
            )}
            {hits.data?.length === 0 ? <p className="p-3 text-muted">Nenhum cliente encontrado.</p> : null}
          </div>
          {can('customers.manage') ? (
            <Button icon={UserPlus} onClick={() => setCreating(true)}>
              Cadastrar novo cliente
            </Button>
          ) : null}
        </div>
      </Dialog>
      <NewCustomerDialog
        open={creating}
        onClose={() => setCreating(false)}
        onCreated={(id, name) => (onChange({ id, name }), setOpen(false))}
      />
    </>
  );
}

export function Pos() {
  const me = useStaff();
  const { can } = useAuth();
  const [tab, setTab] = useState<'service' | 'product'>('service');
  const [q, setQ] = useState('');
  const [customer, setCustomer] = useState<{ id: string; name: string } | null>(null);
  const [lines, setLines] = useState<Line[]>([]);
  const [discount, setDiscount] = useState('');
  const [age, setAge] = useState(false);
  const [split, setSplit] = useState<Record<string, string>>({});
  const [method, setMethod] = useState<string | null>(null);
  const [saleKey, setSaleKey] = useState(() => crypto.randomUUID());
  const [done, setDone] = useState<Sale | null>(null);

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

  const items = useMemo(() => {
    const list =
      tab === 'service'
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
  }, [tab, q, services.data, products.data]);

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

  const subtotal = lines.reduce((n, l) => n + l.price * l.quantity, 0);
  const off = discount.trim() === '' ? 0 : format.parseMoney(discount);
  const total = subtotal - (off ?? 0);
  const points = customer && total > 0 ? lines.reduce((n, l) => n + l.points * l.quantity, 0) : 0;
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
  const ready = lines.length > 0 && !invalidDiscount && (!needsAge || age);
  const payable = ready && cash.data && (total === 0 || (method && paid === total));

  const reset = () => {
    setLines([]);
    setCustomer(null);
    setDiscount('');
    setAge(false);
    setMethod(null);
    setSplit({});
    setSaleKey(crypto.randomUUID());
  };
  // A chave só muda depois do sucesso: repetir o clique nunca duplica a venda.
  const save = useAction((pay: boolean) =>
    rpc<Sale>('create_sale', {
      p: {
        key: saleKey,
        customer_id: customer?.id ?? null,
        discount_cents: off ?? 0,
        age_confirmed: age,
        items: lines.map((l) => ({
          [`${l.kind}_id`]: l.id,
          quantity: l.quantity,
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
              ]}
            />
            <SearchBox
              value={q}
              onChange={setQ}
              placeholder={tab === 'service' ? 'Buscar serviço' : 'Nome, SKU ou código de barras'}
            />
          </div>
          <div className="grid grid-cols-2 gap-3 pt-3 sm:grid-cols-3 lg:pt-0">
            {(tab === 'service' ? services : products).isPending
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
                    'relative flex min-h-28 flex-col justify-between rounded-[14px] border bg-surface p-4 text-left transition hover:border-line-strong active:scale-[.99] disabled:cursor-not-allowed disabled:opacity-45',
                    inCart ? 'border-gold hover:border-gold' : 'border-transparent',
                  )}
                >
                  <span>
                    <b className="block leading-snug font-semibold">{i.name}</b>
                    <span className="text-[13px] text-muted">
                      {i.note}
                      {i.points ? `, ${i.points} pts` : ''}
                    </span>
                  </span>
                  <span className="text-base font-bold">{format.money(i.price)}</span>
                  {inCart ? (
                    <span className="absolute right-3 bottom-3 grid size-7 place-items-center rounded-full bg-gold text-[13px] font-extrabold text-on-gold">
                      {inCart}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
          {!items.length && services.isSuccess && products.isSuccess ? (
            <Empty icon={ShoppingBag} title="Nada encontrado" text="Tente outro termo ou cadastre o item no catálogo." />
          ) : null}
        </div>

        <section aria-label="Venda atual" className="flex flex-col gap-4 rounded-[18px] bg-surface p-5 lg:sticky lg:top-20">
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
                      <span className="text-[13px] text-muted">{format.money(l.price * l.quantity)}</span>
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
          <div className="border-t pt-4">
            <div className="flex items-end justify-between">
              <span className="font-semibold text-muted">Total</span>
              <span className="text-[32px] leading-none font-extrabold tracking-tight">{format.money(Math.max(0, total))}</span>
            </div>
            {customer ? <p className="mt-1.5 text-right font-semibold text-gold">Gera {format.points(points)}</p> : null}
          </div>
          <div className="grid grid-cols-3 gap-2">
            {[...(methods.data ?? []), { key: 'split', label: 'Dividir' }].map((m) => (
              <button
                key={m.key}
                type="button"
                aria-pressed={method === m.key}
                onClick={() => setMethod(m.key)}
                className={cx(
                  'h-10 rounded-[10px] border text-[13px] font-semibold transition',
                  method === m.key ? 'border-gold bg-gold-soft text-gold' : 'border-line-strong text-muted hover:text-ink',
                )}
              >
                {m.label}
              </button>
            ))}
          </div>
          {splitting ? (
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
            Confirmar pagamento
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
            <p className="text-3xl font-extrabold tracking-tight">{format.money(done.total_cents)}</p>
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
