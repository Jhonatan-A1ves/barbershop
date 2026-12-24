import { format } from '@barbershop/shared';
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Lock,
  LockOpen,
  PackageCheck,
  Scissors,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Razor } from '~/Mark';
import { supabase, useRows, useRpc, type Row } from '~/lib/api';
import { useAuth, useStaff } from '~/lib/auth';
import { PeriodPicker, usePeriod } from '~/lib/period';
import { Card, cx, Failed, PageHeader, Skeleton } from '~/ui';

type Rank = { name: string; quantity: number }[];
type Day = { day: string; sales: number; revenue: number | null; new_customers: number; issued: number; redeemed: number };
type Data = {
  revenue: { today: number; month: number; period: number; previous: number; ticket: number; ticket_previous: number } | null;
  sales: number;
  sales_previous: number;
  customers: { total: number; active: number; new: number; pending: number };
  haircuts: number;
  services: number;
  products: number;
  points: { issued: number; redeemed: number; circulating: number };
  pending_redemptions: number;
  low_stock: { id: string; name: string; available: number; min_stock: number }[];
  daily: Day[];
  top_services: Rank;
  top_products: Rank;
  top_rewards: Rank;
};
const shortDay = (d: string) => `${d.slice(8)}/${d.slice(5, 7)}`;
const axis = { stroke: 'var(--c-muted)', fontSize: 12, tickLine: false, axisLine: false } as const;

function Delta({ now, before }: { now: number; before: number }) {
  if (!before) return <span className="text-muted">sem período anterior</span>;
  const pct = Math.round(((now - before) / before) * 100);
  const Icon = pct >= 0 ? ArrowUpRight : ArrowDownRight;
  return (
    <span className={cx('inline-flex items-center gap-0.5 font-semibold', pct >= 0 ? 'text-ok' : 'text-bad')}>
      <Icon className="size-4" />
      {Math.abs(pct)}% <span className="ml-1 font-normal text-muted">ante o período anterior</span>
    </span>
  );
}
function Tip({
  active,
  payload,
  label,
  render,
}: {
  active?: boolean;
  payload?: readonly { payload?: Day }[];
  label?: unknown;
  render: (d: Day) => ReactNode;
}) {
  const d = payload?.[0]?.payload;
  if (!active || !d) return null;
  return (
    <div className="rounded-md border border-line-strong bg-elevated px-3 py-2 text-[13px] shadow-xl">
      <p className="text-muted">{shortDay(String(label))}</p>
      {render(d)}
    </div>
  );
}
function Ranking({ title, items, empty }: { title: string; items: Rank; empty: string }) {
  const max = Math.max(...items.map((i) => i.quantity), 1);
  return (
    <Card title={title}>
      {items.length ? (
        <ol className="flex flex-col gap-3">
          {items.map((i) => (
            <li key={i.name}>
              <div className="mb-1 flex justify-between gap-3">
                <span className="truncate font-medium">{i.name}</span>
                <b>{format.integer(i.quantity)}</b>
              </div>
              <div className="h-2.5 rounded-full bg-elevated">
                <div className="h-full rounded-full bg-[var(--c-chart1)]" style={{ width: `${(i.quantity / max) * 100}%` }} />
              </div>
            </li>
          ))}
        </ol>
      ) : (
        <p className="text-muted">{empty}</p>
      )}
    </Card>
  );
}
const minutesOf = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const greeting = (hour: number) => (hour < 12 ? 'Bom dia' : hour < 18 ? 'Boa tarde' : 'Boa noite');
function until(min: number) {
  if (min <= 0) return 'agora';
  const [h, m] = [Math.floor(min / 60), min % 60];
  return `em ${[h ? `${h} h` : '', m ? `${m} min` : ''].filter(Boolean).join(' ')}`;
}

/** A parede da barbearia com quem vem agora e a régua do dia. */
function TodayWall() {
  const { can } = useAuth();
  const { unit, full_name } = useStaff();
  const tz = unit.timezone;
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(t);
  }, []);
  const today = format.localDay(now, tz);
  const allowed = can('agenda.view');
  const list = useRows(
    ['appointments', 'today', today],
    () =>
      supabase
        .from('appointments')
        .select('id,starts_at,ends_at,status,customers(full_name),appointment_services(name)')
        .in('status', ['scheduled', 'completed'])
        .gte('starts_at', format.zonedIso(today, '00:00', tz))
        .lt('starts_at', format.zonedIso(format.addDays(today, 1), '00:00', tz))
        .order('starts_at'),
    allowed,
  );
  const hours = useRows(['business_hours'], () => supabase.from('business_hours').select('*').order('weekday'), allowed);
  const h = hours.data?.find((x) => x.weekday === new Date(`${today}T12:00:00Z`).getUTCDay());
  const next = list.data?.find((a) => a.status === 'scheduled' && new Date(a.ends_at) > now);
  const minute = minutesOf(format.time(now.toISOString(), tz));
  const loading = allowed && (list.isPending || hours.isPending);
  const [start, end] = h ? [minutesOf(h.opens), minutesOf(h.closes)] : [540, 1140];
  const at = (m: number) => `${Math.min(100, Math.max(0, ((m - start) / (end - start)) * 100))}%`;
  const size = (a: number, b: number) => ({ left: at(a), width: `calc(${at(b)} - ${at(a)})` });
  const marks = Array.from({ length: Math.floor((end - start) / 60) + 1 }, (_, i) => start + i * 60);
  return (
    <section aria-label="Agora" className="raised relative mb-6 overflow-hidden rounded-xl text-[var(--shop-ink)]">
      <div className="tiles relative min-h-[270px] overflow-hidden px-7 pt-6 pb-7 md:px-9">
        <Razor className="pointer-events-none absolute top-1 right-4 hidden h-[285px] lg:block" />
        <p className="font-semibold">
          {greeting(Math.floor(minute / 60))}, {format.firstName(full_name)}.{' '}
          {format.WEEKDAY_NAMES[new Date(`${today}T12:00:00Z`).getUTCDay()]}, {Number(today.slice(8))}/{today.slice(5, 7)}
        </p>
        {loading ? (
          <Skeleton className="mt-4 h-36 max-w-md bg-white/50" />
        ) : next ? (
          <div className="relative mt-3">
            <p className="flex flex-wrap items-baseline gap-x-4">
              <span className="text-[76px] leading-[0.95] font-display md:text-[92px]">{format.time(next.starts_at, tz)}</span>
              <span className="text-lg font-bold">
                {until(Math.round((new Date(next.starts_at).getTime() - now.getTime()) / 60_000))}
              </span>
            </p>
            <p className="mt-2 text-xl font-bold">
              {next.customers?.full_name}
              <span className="font-medium">, {next.appointment_services.map((s: Row) => s.name.toLowerCase()).join(' e ')}</span>
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              {can('sales.create') ? (
                <Link
                  to={`/pdv?agendamento=${next.id}`}
                  className="flex h-11 items-center rounded-md bg-[var(--shop-ink)] px-5 font-bold text-white hover:opacity-90"
                >
                  Cobrar atendimento
                </Link>
              ) : null}
              <Link to="/agenda" className="flex h-11 items-center rounded-md bg-white px-5 font-bold hover:opacity-90">
                Abrir agenda
              </Link>
            </div>
          </div>
        ) : (
          <div className="relative mt-3">
            <p className="max-w-lg text-[44px] leading-none font-display">
              {h && !h.is_open ? 'Hoje a barbearia não abre' : 'Ninguém mais marcado hoje'}
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              {can('sales.create') ? (
                <Link
                  to="/pdv"
                  className="flex h-11 items-center rounded-md bg-[var(--shop-ink)] px-5 font-bold text-white hover:opacity-90"
                >
                  Atender sem hora marcada
                </Link>
              ) : null}
              {allowed ? (
                <Link to="/agenda" className="flex h-11 items-center rounded-md bg-white px-5 font-bold hover:opacity-90">
                  Abrir agenda
                </Link>
              ) : null}
            </div>
          </div>
        )}
      </div>
      <div className="checker h-2.5" />
      {allowed && h?.is_open && list.data ? (
        <div className="overflow-x-auto bg-surface px-7 pt-4 pb-5 text-ink md:px-9">
          <div className="relative h-[74px] min-w-[620px]">
            {marks.map((m) => (
              <span
                key={m}
                aria-hidden
                className={cx(
                  'absolute top-0 text-xs font-semibold whitespace-nowrap text-muted',
                  m === end ? '-translate-x-full' : m > start && '-translate-x-1/2',
                )}
                style={{ left: at(m) }}
              >
                {m / 60} h
              </span>
            ))}
            <div className="absolute inset-x-0 top-6 h-12 rounded-md bg-bg" />
            {h.break_start ? (
              <span
                className="absolute top-6 grid h-12 place-items-center rounded-md bg-elevated text-xs font-semibold text-muted"
                style={size(minutesOf(h.break_start), minutesOf(h.break_end))}
              >
                Pausa
              </span>
            ) : null}
            {list.data.map((a) => {
              const [from, to] = [minutesOf(format.time(a.starts_at, tz)), minutesOf(format.time(a.ends_at, tz))];
              return (
                <Link
                  key={a.id}
                  to="/agenda"
                  title={`${format.time(a.starts_at, tz)} ${a.customers?.full_name}`}
                  aria-label={`${format.time(a.starts_at, tz)}, ${a.customers?.full_name}${a.status === 'completed' ? ', atendido' : ''}`}
                  className={cx(
                    'absolute top-6 grid h-12 place-items-center overflow-hidden rounded-md text-[13px] font-bold transition hover:brightness-110',
                    a.status === 'completed' ? 'bg-line-strong text-white' : 'bg-accent text-on-accent',
                  )}
                  style={size(from, to)}
                >
                  {to - from >= 30 ? format.firstName(a.customers?.full_name ?? '') : ''}
                </Link>
              );
            })}
            {minute >= start && minute <= end ? (
              <span
                aria-hidden
                className="absolute top-5 h-14 w-[3px] -translate-x-1/2 rounded-full bg-ink"
                style={{ left: at(minute) }}
              />
            ) : null}
          </div>
        </div>
      ) : null}
    </section>
  );
}
const views = { revenue: 'Receita', sales: 'Vendas', new_customers: 'Novos clientes' } as const;
type View = keyof typeof views;

export function Dashboard() {
  const [period, setPeriod] = usePeriod(2);
  const query = useRpc<Data>('dashboard', { p_from: period.from, p_to: period.to }, { refetchInterval: 60_000 });
  const [chosen, setView] = useState<View>('revenue');
  const d = query.data;
  const view: View = d && !d.revenue && chosen === 'revenue' ? 'sales' : chosen;
  const { can } = useAuth();
  const cash = useRpc<Row | null>('current_cash_session', {}, { enabled: can('cash.view') });
  const header = <TodayWall />;
  if (query.error)
    return (
      <>
        {header}
        <Card>
          <Failed error={query.error} retry={() => void query.refetch()} />
        </Card>
      </>
    );
  if (!d)
    return (
      <>
        {header}
        <div className="grid gap-4 lg:grid-cols-3">
          <Skeleton className="h-36 lg:col-span-3" />
          <Skeleton className="h-96 lg:col-span-2" />
          <Skeleton className="h-96" />
        </div>
      </>
    );
  const headline =
    view === 'revenue' ? format.money(d.revenue!.period) : format.integer(view === 'sales' ? d.sales : d.customers.new);
  const value = (v: number) => (view === 'revenue' ? format.money(v) : format.integer(v));
  const attention = [
    { n: d.pending_redemptions, one: 'resgate esperando retirada', many: 'resgates esperando retirada', to: '/resgates' },
    { n: d.customers.pending, one: 'cadastro para conferir', many: 'cadastros para conferir', to: '/clientes?situacao=pending' },
    { n: d.low_stock.length, one: 'produto com estoque baixo', many: 'produtos com estoque baixo', to: '/estoque' },
  ].filter((a) => a.n > 0);
  const day = d.daily.find((x) => x.day === format.localDay(new Date()));
  return (
    <>
      {header}
      <div className="mb-10 grid gap-5 md:grid-cols-2 lg:grid-cols-4">
        {d.revenue ? (
          <Card>
            <Stat
              icon={Wallet}
              label="Faturado hoje"
              value={format.money(d.revenue.today)}
              note={`${format.money(d.revenue.month)} neste mês`}
            />
          </Card>
        ) : null}
        <Card>
          <Stat
            icon={Scissors}
            label="Vendas hoje"
            value={day ? format.integer(day.sales) : '0'}
            note={`${format.integer(d.customers.active)} clientes ativos`}
          />
        </Card>
        {can('cash.view') ? (
          <Link to="/caixa" className="raised rounded-xl bg-surface p-6 transition hover:-translate-y-0.5">
            <Stat
              icon={cash.data ? LockOpen : Lock}
              label="Caixa"
              value={cash.isPending ? '…' : cash.data ? 'Aberto' : 'Fechado'}
              note={cash.data ? 'Toque para conferir ou fechar' : 'Toque para abrir e receber'}
            />
          </Link>
        ) : null}
        <Card title="Precisa de você" className="py-5">
          {attention.length ? (
            <ul className="-mx-2 -mt-2">
              {attention.map((a) => (
                <li key={a.to}>
                  <Link to={a.to} className="flex min-h-10 items-center gap-3 rounded-md px-2 transition hover:bg-elevated">
                    <b className="grid size-7 shrink-0 place-items-center rounded-full bg-accent text-[13px] text-on-accent">
                      {a.n}
                    </b>
                    <span className="flex-1 leading-snug">{a.n === 1 ? a.one : a.many}</span>
                    <ArrowRight className="size-4 text-muted" />
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="flex items-center gap-2 text-muted">
              <PackageCheck className="size-5 text-ok" />
              Nada pendente.
            </p>
          )}
        </Card>
      </div>

      <PageHeader title="Desempenho">
        <PeriodPicker value={period} onChange={setPeriod} />
      </PageHeader>
      <div className={cx('grid gap-5 transition-opacity lg:grid-cols-3', query.isPlaceholderData && 'opacity-60')}>
        <Card className="lg:col-span-2">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="font-semibold text-muted">{views[view]} no período</p>
              <p className="text-[46px] leading-tight font-display">{headline}</p>
              {view === 'revenue' ? (
                <Delta now={d.revenue!.period} before={d.revenue!.previous} />
              ) : view === 'sales' ? (
                <Delta now={d.sales} before={d.sales_previous} />
              ) : (
                <span className="text-muted">cadastros criados</span>
              )}
            </div>
            <div className="flex rounded-full bg-bg p-1">
              {(Object.keys(views) as View[])
                .filter((v) => v !== 'revenue' || d.revenue)
                .map((v) => (
                  <button
                    key={v}
                    type="button"
                    aria-pressed={v === view}
                    onClick={() => setView(v)}
                    className={cx(
                      'h-9 rounded-full px-4 text-[13px] font-semibold transition',
                      v === view ? 'bg-ink text-bg' : 'text-muted hover:text-ink',
                    )}
                  >
                    {views[v]}
                  </button>
                ))}
            </div>
          </div>
          <div className="mt-5 h-[290px]" role="img" aria-label={`${views[view]} por dia. Total ${headline}.`}>
            <ResponsiveContainer>
              <BarChart data={d.daily} margin={{ left: 0, right: 0, top: 6, bottom: 0 }} barCategoryGap="22%" accessibilityLayer>
                <CartesianGrid vertical={false} stroke="var(--c-border)" />
                <XAxis dataKey="day" tickFormatter={shortDay} minTickGap={36} {...axis} />
                <YAxis
                  width={view === 'revenue' ? 62 : 32}
                  allowDecimals={false}
                  tickFormatter={(v: number) => (view === 'revenue' ? `R$ ${format.integer(Math.round(v / 100))}` : String(v))}
                  {...axis}
                />
                <Tooltip
                  cursor={{ fill: 'var(--c-elevated)', opacity: 0.6 }}
                  content={(p) => <Tip {...p} render={(x) => <b>{value(Number(x[view] ?? 0))}</b>} />}
                />
                <Bar dataKey={view} fill="var(--c-chart1)" radius={[4, 4, 0, 0]} maxBarSize={36} animationDuration={500} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card title="No período">
          <dl>
            {(
              [
                ['Ticket médio', d.revenue ? format.money(d.revenue.ticket) : null],
                ['Vendas', format.integer(d.sales)],
                ['Cortes', format.integer(d.haircuts)],
                ['Serviços', format.integer(d.services)],
                ['Produtos vendidos', format.integer(d.products)],
                ['Clientes novos', format.integer(d.customers.new)],
                ['Clientes cadastrados', format.integer(d.customers.total)],
              ] as const
            )
              .filter((x) => x[1] !== null)
              .map(([label, v]) => (
                <div key={label} className="flex items-baseline justify-between border-b py-3 last:border-0">
                  <dt className="text-muted">{label}</dt>
                  <dd className="text-xl font-display">{v}</dd>
                </div>
              ))}
          </dl>
        </Card>
        <Ranking title="Serviços mais realizados" items={d.top_services} empty="Nenhum serviço no período." />
        <Ranking title="Produtos mais vendidos" items={d.top_products} empty="Nenhum produto vendido no período." />
        <Card title="Pontos">
          <dl>
            {(
              [
                ['Distribuídos', d.points.issued],
                ['Resgatados', d.points.redeemed],
                ['Em circulação', d.points.circulating],
              ] as const
            ).map(([label, v]) => (
              <div key={label} className="flex items-baseline justify-between border-b py-3 last:border-0">
                <dt className="text-muted">{label}</dt>
                <dd className="text-xl font-display">{format.integer(v)}</dd>
              </div>
            ))}
          </dl>
          {d.top_rewards.length ? <p className="mt-2 text-muted">Mais resgatada: {d.top_rewards[0]!.name}</p> : null}
        </Card>
      </div>
    </>
  );
}
function Stat({ icon: Icon, label, value, note }: { icon: LucideIcon; label: string; value: string; note: string }) {
  return (
    <>
      <p className="flex items-center gap-2 font-semibold text-muted">
        <Icon className="size-[18px] text-accent" />
        {label}
      </p>
      <p className="mt-2 text-[30px] leading-tight font-display">{value}</p>
      <p className="mt-1 text-[13px] text-muted">{note}</p>
    </>
  );
}
