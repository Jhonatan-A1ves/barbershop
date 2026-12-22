import { format } from '@barbershop/shared';
import { ArrowDownToLine, ArrowUpFromLine, Banknote, Lock, Receipt } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { rpc, supabase, useAction, usePage, useRows, useRpc, type Row } from '~/lib/api';
import { useAuth } from '~/lib/auth';
import {
  Badge,
  Button,
  Card,
  cx,
  Dialog,
  Empty,
  Fact,
  Input,
  PageHeader,
  ReasonDialog,
  Select,
  Skeleton,
  Table,
  Tabs,
  Textarea,
  Toggle,
  Two,
  type Tone,
} from '~/ui';

const saleStatus: Record<string, [string, Tone]> = {
  pending: ['Aguardando pagamento', 'warn'],
  paid: ['Paga', 'ok'],
  cancelled: ['Cancelada', 'muted'],
  refunded: ['Estornada', 'bad'],
};
const SIZE = 20;

export function Sales() {
  const { can } = useAuth();
  const [p, setP] = useState(0);
  const [status, setStatus] = useState('all');
  const [open, setOpen] = useState<Row | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [restock, setRestock] = useState(true);
  const [method, setMethod] = useState('pix');
  const methods = useRows(['methods'], () =>
    supabase.from('payment_methods').select('key,label').eq('is_active', true).order('position'),
  );
  const list = usePage(['sales', p, status], () => {
    const q = supabase
      .from('sales')
      .select(
        '*,customers(full_name),operator:staff_members!sales_operator_id_fkey(full_name),sale_items(id,name,quantity,unit_price_cents,unit_points),payments(id,amount_cents,status,payment_methods(label))',
        { count: 'exact' },
      );
    return (status === 'all' ? q : q.eq('status', status))
      .order('created_at', { ascending: false })
      .range(p * SIZE, p * SIZE + SIZE - 1);
  });
  const cancel = useAction(
    (reason: string) => rpc('cancel_sale', { p_sale: open!.id, p_reason: reason, p_restock: restock }),
    'Venda cancelada',
  );
  const pay = useAction(
    () =>
      rpc('pay_sale', { p_sale: open!.id, p_payments: open!.total_cents ? [{ method, amount_cents: open!.total_cents }] : [] }),
    'Pagamento registrado',
  );
  return (
    <>
      <PageHeader title="Vendas" />
      <Tabs
        value={status}
        onChange={(s) => (setStatus(s), setP(0))}
        options={[
          { value: 'all', label: 'Todas' },
          { value: 'pending', label: 'Aguardando' },
          { value: 'paid', label: 'Pagas' },
          { value: 'refunded', label: 'Estornadas' },
        ]}
      />
      <Table
        query={{ ...list, data: list.data?.rows }}
        onRow={setOpen}
        paging={{ page: p, size: SIZE, total: list.data?.total ?? 0, onPage: setP }}
        empty={<Empty icon={Receipt} title="Nenhuma venda aqui" text="As vendas do balcão aparecem nesta lista." />}
        columns={[
          { header: 'Venda', cell: (s) => <Two title={`#${s.number}`} sub={format.dateTime(s.paid_at ?? s.created_at)} /> },
          {
            header: 'Cliente',
            cell: (s) => (
              <Two title={s.customers?.full_name ?? 'Não identificado'} sub={s.sale_items.map((i: Row) => i.name).join(', ')} />
            ),
          },
          { header: 'Operador', hide: 'lg', cell: (s) => s.operator?.full_name },
          {
            header: 'Situação',
            hide: 'sm',
            cell: (s) => <Badge tone={saleStatus[s.status]![1]}>{saleStatus[s.status]![0]}</Badge>,
          },
          { header: 'Total', align: 'right', cell: (s) => <b>{format.money(s.total_cents)}</b> },
        ]}
      />
      <Dialog
        side
        open={open !== null}
        onClose={() => setOpen(null)}
        title={open ? `Venda #${open.number}` : ''}
        description={open ? `${format.dateTime(open.created_at)}, por ${open.operator?.full_name}` : ''}
      >
        {open ? (
          <div className="flex flex-col gap-5">
            <div className="flex items-center justify-between">
              <b>{open.customers?.full_name ?? 'Cliente não identificado'}</b>
              <Badge tone={saleStatus[open.status]![1]}>{saleStatus[open.status]![0]}</Badge>
            </div>
            <ul>
              {open.sale_items.map((i: Row) => (
                <li key={i.id} className="flex justify-between border-b py-2.5">
                  <span>
                    {i.quantity}× {i.name}
                  </span>
                  <b className="font-semibold">{format.money(i.unit_price_cents * i.quantity)}</b>
                </li>
              ))}
            </ul>
            <dl className="grid grid-cols-3 gap-4">
              <Fact label="Desconto" value={format.money(open.discount_cents)} />
              <Fact label="Total" value={format.money(open.total_cents)} />
              <Fact label="Pontos" tone="gold" value={open.points_earned + open.points_bonus} />
            </dl>
            {open.payments.length ? (
              <p className="text-muted">
                Pago com{' '}
                {open.payments.map((x: Row) => `${x.payment_methods.label} (${format.money(x.amount_cents)})`).join(', ')}.
              </p>
            ) : null}
            {open.cancel_reason ? <p className="text-bad">Motivo: {open.cancel_reason}</p> : null}
            {open.status === 'pending' ? (
              <div className="flex items-end gap-2">
                <Select label="Forma de pagamento" value={method} onChange={(e) => setMethod(e.target.value)} className="flex-1">
                  {methods.data?.map((m) => (
                    <option key={m.key} value={m.key}>
                      {m.label}
                    </option>
                  ))}
                </Select>
                <Button
                  kind="primary"
                  loading={pay.isPending}
                  onClick={() => pay.mutate(undefined, { onSuccess: () => setOpen(null) })}
                >
                  Receber
                </Button>
              </div>
            ) : null}
            {can('sales.cancel') && ['pending', 'paid'].includes(open.status) ? (
              <Button kind="danger" onClick={() => setCancelling(true)}>
                {open.status === 'paid' ? 'Estornar venda' : 'Cancelar venda'}
              </Button>
            ) : null}
          </div>
        ) : null}
      </Dialog>
      <ReasonDialog
        danger
        open={cancelling}
        onClose={() => setCancelling(false)}
        title={open?.status === 'paid' ? 'Estornar esta venda?' : 'Cancelar esta venda?'}
        action={open?.status === 'paid' ? 'Estornar venda' : 'Cancelar venda'}
        loading={cancel.isPending}
        description={
          open?.status === 'paid'
            ? 'O dinheiro sai do caixa e os pontos são retirados. Se o cliente já usou os pontos, a diferença é descontada dos próximos créditos.'
            : undefined
        }
        onConfirm={(reason) => cancel.mutate(reason, { onSuccess: () => (setCancelling(false), setOpen(null)) })}
      >
        {open?.status === 'paid' ? (
          <Toggle
            label="Devolver produtos ao estoque"
            hint="Desligue se o produto foi consumido ou danificado."
            checked={restock}
            onChange={setRestock}
          />
        ) : null}
      </ReasonDialog>
    </>
  );
}

const movementNames: Record<string, string> = { sale: 'Venda', refund: 'Estorno', supply: 'Suprimento', withdrawal: 'Sangria' };
export function Cash() {
  const { can } = useAuth();
  const current = useRpc<Row | null>('current_cash_session');
  const [dialog, setDialog] = useState<'open' | 'supply' | 'withdrawal' | 'close' | null>(null);
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const s = current.data;
  const moves = useRows(
    ['cash_movements', s?.id],
    () =>
      supabase
        .from('cash_movements')
        .select('*,staff_members(full_name)')
        .eq('session_id', s!.id)
        .order('created_at', { ascending: false })
        .limit(100),
    Boolean(s),
  );
  const history = useRows(['cash_sessions'], () =>
    supabase
      .from('cash_sessions')
      .select('*,opener:staff_members!cash_sessions_opened_by_fkey(full_name)')
      .not('closed_at', 'is', null)
      .order('opened_at', { ascending: false })
      .limit(20),
  );
  const cents = format.parseMoney(amount);
  const act = useAction(async () => {
    if (dialog === 'open') return rpc('open_cash_session', { p_opening_cents: cents });
    if (dialog === 'close') return rpc('close_cash_session', { p_counted_cents: cents, p_note: note });
    return rpc('move_cash', { p_kind: dialog, p_amount_cents: cents, p_reason: note });
  }, 'Caixa atualizado');
  const close = () => (setDialog(null), setAmount(''), setNote(''));
  const submit = (e: FormEvent) => (e.preventDefault(), act.mutate(undefined, { onSuccess: close }));
  const titles = { open: 'Abrir caixa', supply: 'Registrar suprimento', withdrawal: 'Registrar sangria', close: 'Fechar caixa' };
  const diff = dialog === 'close' && s && cents !== null ? cents - s.expected_cents : 0;
  if (current.isPending)
    return (
      <>
        <PageHeader title="Caixa" />
        <Skeleton className="h-60" />
      </>
    );
  return (
    <>
      <PageHeader title="Caixa">
        {can('cash.operate') ? (
          s ? (
            <>
              <Button icon={ArrowDownToLine} onClick={() => setDialog('supply')}>
                Suprimento
              </Button>
              <Button icon={ArrowUpFromLine} onClick={() => setDialog('withdrawal')}>
                Sangria
              </Button>
              <Button kind="primary" icon={Lock} onClick={() => setDialog('close')}>
                Fechar caixa
              </Button>
            </>
          ) : (
            <Button kind="primary" onClick={() => setDialog('open')}>
              Abrir caixa
            </Button>
          )
        ) : null}
      </PageHeader>
      {s ? (
        <div className="grid items-start gap-4 lg:grid-cols-[320px_1fr]">
          <Card>
            <p className="font-semibold text-muted">Dinheiro na gaveta</p>
            <p className="text-4xl font-extrabold tracking-tight">{format.money(s.expected_cents)}</p>
            <p className="mt-1 text-[13px] text-muted">
              Aberto por {s.opened_by} em {format.dateTime(s.opened_at)}, com {format.money(s.opening_cents)}.
            </p>
            <ul className="mt-5 border-t pt-2">
              {s.by_method.length ? (
                s.by_method.map((m: Row) => (
                  <li key={m.label} className="flex justify-between py-2">
                    <span className="text-muted">
                      {m.label} ({m.quantity})
                    </span>
                    <b>{format.money(m.amount_cents)}</b>
                  </li>
                ))
              ) : (
                <li className="py-2 text-muted">Nenhum pagamento nesta sessão.</li>
              )}
            </ul>
          </Card>
          <Table
            query={moves}
            empty={
              <Empty
                icon={Banknote}
                title="Sem movimentações em dinheiro"
                text="Vendas em dinheiro, sangrias e suprimentos aparecem aqui."
              />
            }
            columns={[
              { header: 'Movimento', cell: (m) => <Two title={movementNames[m.kind]} sub={m.reason} /> },
              { header: 'Operador', hide: 'sm', cell: (m) => m.staff_members?.full_name },
              { header: 'Hora', cell: (m) => format.time(m.created_at) },
              {
                header: 'Valor',
                align: 'right',
                cell: (m) => <b className={cx(m.amount_cents < 0 && 'text-bad')}>{format.money(m.amount_cents)}</b>,
              },
            ]}
          />
        </div>
      ) : (
        <Card>
          <Empty icon={Lock} title="O caixa está fechado" text="Abra o caixa com o valor de troco para começar a receber." />
        </Card>
      )}
      <h2 className="mt-8 mb-3 text-lg font-bold tracking-tight">Fechamentos anteriores</h2>
      <Table
        query={history}
        empty={<Empty icon={Banknote} title="Nenhum fechamento ainda" />}
        columns={[
          { header: 'Abertura', cell: (h) => <Two title={format.dateTime(h.opened_at)} sub={h.opener?.full_name} /> },
          { header: 'Fechamento', hide: 'sm', cell: (h) => format.dateTime(h.closed_at) },
          { header: 'Esperado', align: 'right', hide: 'sm', cell: (h) => format.money(h.expected_cents) },
          { header: 'Conferido', align: 'right', cell: (h) => format.money(h.counted_cents) },
          {
            header: 'Diferença',
            align: 'right',
            cell: (h) => {
              const x = h.counted_cents - h.expected_cents;
              return (
                <b className={cx(x < 0 && 'text-bad', x > 0 && 'text-warn')} title={h.closing_note ?? undefined}>
                  {x === 0 ? 'Confere' : format.money(x)}
                </b>
              );
            },
          },
        ]}
      />
      <Dialog
        open={dialog !== null}
        onClose={close}
        title={dialog ? titles[dialog] : ''}
        description={dialog === 'close' ? 'Conte o dinheiro da gaveta e informe o total.' : undefined}
      >
        <form onSubmit={submit} className="flex flex-col gap-4">
          <Input
            autoFocus
            label={dialog === 'open' ? 'Fundo de troco (R$)' : dialog === 'close' ? 'Valor contado (R$)' : 'Valor (R$)'}
            inputMode="decimal"
            placeholder="0,00"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
          {dialog === 'close' && cents !== null ? (
            <p className={diff ? 'text-warn' : 'text-ok'}>
              {diff
                ? `Diferença de ${format.money(diff)} em relação ao esperado (${format.money(s!.expected_cents)}).`
                : 'O valor confere com o esperado.'}
            </p>
          ) : null}
          {dialog !== 'open' ? (
            <Textarea
              label={dialog === 'close' ? (diff ? 'Explique a diferença' : 'Observação (opcional)') : 'Motivo'}
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          ) : null}
          <Button
            type="submit"
            kind="primary"
            loading={act.isPending}
            disabled={
              cents === null ||
              (dialog === 'close' && diff !== 0 && note.trim().length < 5) ||
              ((dialog === 'supply' || dialog === 'withdrawal') && note.trim().length < 3)
            }
          >
            {dialog ? titles[dialog] : ''}
          </Button>
        </form>
      </Dialog>
    </>
  );
}
