import { format } from '@barbershop/shared';
import { ArrowDownRight, ArrowRight, ArrowUpRight, PackageCheck } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useRpc } from '~/lib/api';
import { PeriodPicker, usePeriod } from '~/lib/period';
import { Card, cx, Fact, Failed, PageHeader, Skeleton } from '~/ui';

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
    <div className="rounded-[10px] border border-line-strong bg-elevated px-3 py-2 text-[13px] shadow-xl">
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
              <div className="h-1.5 rounded-full bg-elevated">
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
const views = { revenue: 'Receita', sales: 'Vendas', new_customers: 'Novos clientes' } as const;
type View = keyof typeof views;

export function Dashboard() {
  const [period, setPeriod] = usePeriod(2);
  const query = useRpc<Data>('dashboard', { p_from: period.from, p_to: period.to }, { refetchInterval: 60_000 });
  const [chosen, setView] = useState<View>('revenue');
  const d = query.data;
  const view: View = d && !d.revenue && chosen === 'revenue' ? 'sales' : chosen;
  const header = (
    <PageHeader title="Dashboard">
      <PeriodPicker value={period} onChange={setPeriod} />
    </PageHeader>
  );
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
          <Skeleton className="h-96 lg:col-span-2" />
          <Skeleton className="h-96" />
          <Skeleton className="h-60 lg:col-span-3" />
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
  return (
    <>
      {header}
      <div className={cx('grid gap-4 transition-opacity lg:grid-cols-3', query.isPlaceholderData && 'opacity-60')}>
        <Card className="lg:col-span-2">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="font-semibold text-muted">{views[view]} no período</p>
              <p className="text-[40px] leading-tight font-extrabold tracking-[-0.04em]">{headline}</p>
              {view === 'revenue' ? (
                <Delta now={d.revenue!.period} before={d.revenue!.previous} />
              ) : view === 'sales' ? (
                <Delta now={d.sales} before={d.sales_previous} />
              ) : (
                <span className="text-muted">cadastros criados</span>
              )}
            </div>
            <div className="flex rounded-[10px] bg-bg p-1">
              {(Object.keys(views) as View[])
                .filter((v) => v !== 'revenue' || d.revenue)
                .map((v) => (
                  <button
                    key={v}
                    type="button"
                    aria-pressed={v === view}
                    onClick={() => setView(v)}
                    className={cx(
                      'h-8 rounded-[7px] px-3 text-[13px] font-semibold transition',
                      v === view ? 'bg-elevated' : 'text-muted hover:text-ink',
                    )}
                  >
                    {views[v]}
                  </button>
                ))}
            </div>
          </div>
          <div className="mt-5 h-[300px]" role="img" aria-label={`${views[view]} por dia. Total ${headline}.`}>
            <ResponsiveContainer>
              <AreaChart data={d.daily} margin={{ left: 0, right: 8, top: 6, bottom: 0 }} accessibilityLayer>
                <CartesianGrid vertical={false} stroke="var(--c-border)" />
                <XAxis dataKey="day" tickFormatter={shortDay} minTickGap={36} {...axis} />
                <YAxis
                  width={view === 'revenue' ? 62 : 32}
                  allowDecimals={false}
                  tickFormatter={(v: number) => (view === 'revenue' ? `R$ ${format.integer(Math.round(v / 100))}` : String(v))}
                  {...axis}
                />
                <Tooltip
                  cursor={{ stroke: 'var(--c-muted)', strokeDasharray: '3 3' }}
                  content={(p) => <Tip {...p} render={(x) => <b>{value(Number(x[view] ?? 0))}</b>} />}
                />
                <Area
                  type="linear"
                  dataKey={view}
                  stroke="var(--c-chart1)"
                  strokeWidth={2}
                  fill="var(--c-chart1)"
                  fillOpacity={0.12}
                  dot={d.daily.length === 1 ? { r: 4 } : false}
                  activeDot={{ r: 5, stroke: 'var(--c-surface)', strokeWidth: 2 }}
                  animationDuration={500}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <div className="flex flex-col gap-4">
          {d.revenue ? (
            <Card title="Faturamento">
              <dl className="flex flex-col gap-3.5">
                <Fact label="Hoje" value={format.money(d.revenue.today)} />
                <Fact label="Neste mês" value={format.money(d.revenue.month)} />
                <Fact label="Ticket médio no período" value={format.money(d.revenue.ticket)} />
              </dl>
            </Card>
          ) : null}
          <Card title="Precisa de você" className="flex-1">
            {attention.length ? (
              <ul className="-mx-2">
                {attention.map((a) => (
                  <li key={a.to}>
                    <Link
                      to={a.to}
                      className="group flex h-11 items-center gap-3 rounded-[10px] px-2 transition hover:bg-elevated"
                    >
                      <b className="min-w-6 text-lg text-gold">{a.n}</b>
                      <span className="flex-1">{a.n === 1 ? a.one : a.many}</span>
                      <ArrowRight className="size-4 text-muted" />
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="flex items-center gap-2 text-muted">
                <PackageCheck className="size-4 text-ok" />
                Nada pendente no momento.
              </p>
            )}
          </Card>
        </div>

        <Card title="Atendimento">
          <dl className="grid grid-cols-2 gap-4">
            <Fact label="Vendas" value={format.integer(d.sales)} />
            <Fact label="Cortes" value={format.integer(d.haircuts)} />
            <Fact label="Serviços" value={format.integer(d.services)} />
            <Fact label="Produtos vendidos" value={format.integer(d.products)} />
          </dl>
          <div className="mt-5 border-t pt-4">
            <h3 className="mb-3 font-bold tracking-tight">Clientes</h3>
            <dl className="grid grid-cols-3 gap-4">
              <Fact label="Cadastrados" value={format.integer(d.customers.total)} />
              <Fact label="Ativos" value={format.integer(d.customers.active)} />
              <Fact label="Novos" value={format.integer(d.customers.new)} />
            </dl>
          </div>
        </Card>
        <Card
          title="Pontos"
          className="lg:col-span-2"
          action={
            <div className="flex gap-4 text-[13px] text-muted">
              <span className="flex items-center gap-1.5">
                <i className="size-2.5 rounded-[3px] bg-[var(--c-chart1)]" />
                Distribuídos
              </span>
              <span className="flex items-center gap-1.5">
                <i className="size-2.5 rounded-[3px] bg-[var(--c-chart2)]" />
                Resgatados
              </span>
            </div>
          }
        >
          <dl className="grid grid-cols-3 gap-4">
            <Fact label="Distribuídos" value={format.integer(d.points.issued)} />
            <Fact label="Resgatados" value={format.integer(d.points.redeemed)} />
            <Fact label="Em circulação" value={format.integer(d.points.circulating)} />
          </dl>
          <div
            className="mt-4 h-36"
            role="img"
            aria-label={`Pontos por dia: ${d.points.issued} distribuídos e ${d.points.redeemed} resgatados.`}
          >
            <ResponsiveContainer>
              <BarChart data={d.daily} margin={{ left: 0, right: 8, top: 4, bottom: 0 }} barGap={2} accessibilityLayer>
                <CartesianGrid vertical={false} stroke="var(--c-border)" />
                <XAxis dataKey="day" tickFormatter={shortDay} minTickGap={36} {...axis} />
                <YAxis width={32} allowDecimals={false} {...axis} />
                <Tooltip
                  cursor={{ fill: 'var(--c-elevated)', opacity: 0.6 }}
                  content={(p) => (
                    <Tip
                      {...p}
                      render={(x) => (
                        <>
                          <b className="block">{format.integer(x.issued)} distribuídos</b>
                          <b className="block">{format.integer(x.redeemed)} resgatados</b>
                        </>
                      )}
                    />
                  )}
                />
                <Bar dataKey="issued" fill="var(--c-chart1)" radius={[4, 4, 0, 0]} maxBarSize={14} animationDuration={400} />
                <Bar dataKey="redeemed" fill="var(--c-chart2)" radius={[4, 4, 0, 0]} maxBarSize={14} animationDuration={400} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Ranking title="Serviços mais realizados" items={d.top_services} empty="Nenhum serviço no período." />
        <Ranking title="Produtos mais vendidos" items={d.top_products} empty="Nenhum produto vendido no período." />
        <Ranking title="Recompensas mais resgatadas" items={d.top_rewards} empty="Nenhuma entrega no período." />
      </div>
    </>
  );
}
