import { format } from '@barbershop/shared';
import { ChartColumn, Download, Printer } from 'lucide-react';
import { useState } from 'react';
import { useRpc, type Row } from '~/lib/api';
import { useAuth, useStaff } from '~/lib/auth';
import { PeriodPicker, usePeriod } from '~/lib/period';
import { Button, cx, Empty, PageHeader, Table } from '~/ui';

const reports: { key: string; label: string; revenue?: boolean; snapshot?: boolean }[] = [
  { key: 'revenue_by_day', label: 'Faturamento por dia', revenue: true },
  { key: 'sales', label: 'Vendas', revenue: true },
  { key: 'payments', label: 'Formas de pagamento', revenue: true },
  { key: 'items', label: 'Serviços e produtos' },
  { key: 'staff', label: 'Desempenho da equipe', revenue: true },
  { key: 'customers', label: 'Frequência de clientes' },
  { key: 'loyalty', label: 'Pontos por cliente' },
  { key: 'redemptions', label: 'Resgates' },
  { key: 'stock', label: 'Posição de estoque', snapshot: true },
  { key: 'losses', label: 'Perdas e consumo' },
  { key: 'cash', label: 'Caixa', revenue: true },
];
const isMoney = (h: string) => h.includes('(R$)');
const show = (h: string, v: unknown) =>
  v === null || v === undefined
    ? '—'
    : isMoney(h)
      ? format.money(Number(v))
      : typeof v === 'number'
        ? format.integer(v)
        : String(v);

/** CSV para Excel em português: ponto e vírgula, vírgula decimal, BOM e proteção contra fórmulas. */
export function toCsv(data: Row[]) {
  const headers = Object.keys(data[0] ?? {});
  const cell = (h: string, v: unknown) => {
    let s = v === null || v === undefined ? '' : isMoney(h) ? (Number(v) / 100).toFixed(2).replace('.', ',') : String(v);
    if (typeof v === 'string' && /^[=+\-@\t]/.test(s)) s = `'${s}`;
    return /[";\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
  };
  return '\uFEFF' + [headers.join(';'), ...data.map((r) => headers.map((h) => cell(h, r[h])).join(';'))].join('\r\n');
}

export function Reports() {
  const { can } = useAuth();
  const { unit } = useStaff();
  const options = reports.filter((r) => !r.revenue || can('reports.revenue'));
  const [active, setActive] = useState(options[0]!);
  const [period, setPeriod] = usePeriod(2);
  const q = useRpc<Row[]>('report', { p_name: active.key, p_from: period.from, p_to: period.to });
  const data = q.isPlaceholderData ? undefined : q.data;
  const headers = Object.keys(data?.[0] ?? {});
  const numeric = (h: string) => isMoney(h) || typeof data?.find((r) => r[h] !== null)?.[h] === 'number';
  const download = () => {
    const a = Object.assign(document.createElement('a'), {
      href: URL.createObjectURL(new Blob([toCsv(data!)], { type: 'text/csv;charset=utf-8' })),
      download: `${active.key}_${period.from}_${period.to}.csv`,
    });
    a.click();
    URL.revokeObjectURL(a.href);
  };
  return (
    <>
      <div className="print:hidden">
        <PageHeader title="Relatórios">
          {active.snapshot ? null : <PeriodPicker value={period} onChange={setPeriod} />}
          <Button icon={Download} disabled={!data?.length} onClick={download}>
            CSV
          </Button>
          <Button icon={Printer} disabled={!data?.length} onClick={() => print()}>
            PDF
          </Button>
        </PageHeader>
      </div>
      <h1 className="mb-4 hidden text-xl font-bold print:block">
        {unit.name}: {active.label}
        {active.snapshot ? '' : `, ${period.from.split('-').reverse().join('/')} a ${period.to.split('-').reverse().join('/')}`}
      </h1>
      <div className="grid items-start gap-4 lg:grid-cols-[220px_1fr] print:block">
        <nav aria-label="Relatórios" className="flex gap-1 overflow-x-auto lg:flex-col print:hidden">
          {options.map((r) => (
            <button
              key={r.key}
              type="button"
              aria-current={r === active}
              onClick={() => setActive(r)}
              className={cx(
                'h-10 rounded-[10px] px-3 text-left font-semibold whitespace-nowrap transition',
                r === active ? 'bg-elevated' : 'text-muted hover:text-ink',
              )}
            >
              {r.label}
            </button>
          ))}
        </nav>
        <div className="min-w-0">
          <Table
            query={{ ...q, data, isPending: q.isPending || q.isPlaceholderData }}
            empty={<Empty icon={ChartColumn} title="Sem dados no período" text="Escolha outro intervalo de datas." />}
            columns={headers.map((h) => ({
              header: h.replace(' (R$)', ''),
              align: numeric(h) ? ('right' as const) : undefined,
              cell: (r: Row) => show(h, r[h]),
            }))}
          />
        </div>
      </div>
    </>
  );
}
