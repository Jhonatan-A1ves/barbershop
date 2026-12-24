import { format } from '@barbershop/shared';
import { Star } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { supabase, usePage, useRpc } from '~/lib/api';
import { useStaff } from '~/lib/auth';
import { PeriodPicker, usePeriod } from '~/lib/period';
import { Card, Empty, Failed, PageHeader, Skeleton, Table, Two } from '~/ui';

type Summary = { average: number | null; total: number; rate: number | null; by_rating: { rating: number; quantity: number }[] };
const SIZE = 20;
const Stars = ({ n }: { n: number }) => (
  <span role="img" aria-label={`Nota ${n} de 5`} className="inline-flex gap-0.5 text-accent">
    {[1, 2, 3, 4, 5].map((i) => (
      <Star key={i} className="size-4" fill={i <= n ? 'currentColor' : 'none'} strokeWidth={1.8} />
    ))}
  </span>
);

export function Reviews() {
  const { unit } = useStaff();
  const navigate = useNavigate();
  const [period, setPeriod] = usePeriod(2);
  const [page, setPage] = useState(0);
  const summary = useRpc<Summary>('reviews_summary', { p_from: period.from, p_to: period.to });
  const list = usePage(['reviews', period, page], () =>
    supabase
      .from('reviews')
      .select('*,customers(id,full_name),staff_members(full_name)', { count: 'exact' })
      .gte('created_at', format.zonedIso(period.from, '00:00', unit.timezone))
      .lt('created_at', format.zonedIso(format.addDays(period.to, 1), '00:00', unit.timezone))
      .order('created_at', { ascending: false })
      .range(page * SIZE, page * SIZE + SIZE - 1),
  );
  const s = summary.data;
  return (
    <>
      <PageHeader title="Avaliações">
        <PeriodPicker value={period} onChange={(p) => (setPeriod(p), setPage(0))} />
      </PageHeader>
      {summary.error ? <Failed error={summary.error} retry={() => void summary.refetch()} /> : null}
      {summary.isPending ? <Skeleton className="mb-4 h-44" /> : null}
      {s && s.total > 0 ? (
        <Card className="mb-4">
          <div className="flex flex-wrap items-center gap-x-12 gap-y-5">
            <div>
              <p className="font-display text-6xl leading-none">{String(s.average).replace('.', ',')}</p>
              <p className="mt-2 text-muted">
                {s.total === 1 ? '1 avaliação' : `${s.total} avaliações`}
                {s.rate !== null ? `, ${s.rate}% dos atendimentos` : ''}
              </p>
            </div>
            <ol className="flex min-w-64 flex-1 flex-col gap-1.5">
              {s.by_rating.map((r) => (
                <li key={r.rating} className="flex items-center gap-3">
                  <Stars n={r.rating} />
                  <span className="h-2 flex-1 overflow-hidden rounded-full bg-elevated">
                    <span
                      className="block h-full rounded-full bg-[var(--c-chart1)]"
                      style={{ width: `${(r.quantity / s.total) * 100}%` }}
                    />
                  </span>
                  <b className="w-8 text-right">{r.quantity}</b>
                </li>
              ))}
            </ol>
          </div>
        </Card>
      ) : null}
      <Table
        query={{ ...list, data: list.data?.rows }}
        paging={{ page, size: SIZE, total: list.data?.total ?? 0, onPage: setPage }}
        onRow={(r) => void navigate(`/clientes/${r.customers.id}`)}
        empty={
          <Empty
            icon={Star}
            title="Nenhuma avaliação no período"
            text="Depois de pagar, o cliente recebe no aplicativo o convite para dar uma nota."
          />
        }
        columns={[
          { header: 'Cliente', cell: (r) => <Two title={r.customers?.full_name} sub={format.dateTime(r.created_at)} /> },
          { header: 'Nota', cell: (r) => <Stars n={r.rating} /> },
          { header: 'Comentário', cell: (r) => r.comment || <span className="text-muted">Sem comentário</span> },
          { header: 'Atendido por', hide: 'lg', cell: (r) => r.staff_members?.full_name ?? 'Não informado' },
        ]}
      />
    </>
  );
}
