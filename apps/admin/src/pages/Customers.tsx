import {
  format,
  loyaltyKinds,
  maskDate,
  maskPhone,
  digits,
  parseBirthDate,
  redemptionStatuses,
  type LoyaltyKind,
  type RedemptionStatus,
} from '@barbershop/shared';
import { ArrowLeft, BadgeCheck, Eye, ReceiptText, UserPlus, UsersRound } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { rpc, supabase, useAction, useRows, useRpc, type Row } from '~/lib/api';
import { useAuth } from '~/lib/auth';
import { NewCustomerDialog, type CustomerHit } from '~/lib/customers';
import {
  Avatar,
  Badge,
  Button,
  Card,
  cx,
  Dialog,
  Empty,
  Fact,
  Failed,
  Input,
  PageHeader,
  ReasonDialog,
  SearchBox,
  Skeleton,
  Table,
  Tabs,
  Textarea,
  Two,
  useDebounced,
  type Tone,
} from '~/ui';

const statuses: Record<string, [string, Tone]> = {
  active: ['Ativo', 'ok'],
  pending: ['Conferir cadastro', 'warn'],
  blocked: ['Bloqueado', 'bad'],
  anonymized: ['Anonimizado', 'muted'],
};
const SIZE = 20;

export function Customers() {
  const { can } = useAuth();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const status = params.get('situacao') ?? 'all';
  const [q, setQ] = useState('');
  const [p, setP] = useState(0);
  const [creating, setCreating] = useState(false);
  const term = useDebounced(q);
  const list = useRpc<CustomerHit[]>('search_customers', {
    p_query: term,
    p_status: status === 'all' ? null : status,
    p_limit: SIZE,
    p_offset: p * SIZE,
  });
  return (
    <>
      <PageHeader title="Clientes">
        {can('customers.manage') ? (
          <Button kind="primary" icon={UserPlus} onClick={() => setCreating(true)}>
            Novo cliente
          </Button>
        ) : null}
      </PageHeader>
      <div className="flex flex-wrap items-start justify-between gap-x-4">
        <Tabs
          value={status}
          onChange={(s) => (setP(0), setParams(s === 'all' ? {} : { situacao: s }))}
          options={[
            { value: 'all', label: 'Todos' },
            { value: 'active', label: 'Ativos' },
            { value: 'pending', label: 'A conferir' },
            { value: 'blocked', label: 'Bloqueados' },
          ]}
        />
        <SearchBox value={q} onChange={(v) => (setQ(v), setP(0))} placeholder="Nome, CPF ou telefone completo" />
      </div>
      <div className="mt-3 lg:mt-0">
        <Table
          query={list}
          onRow={(c) => void navigate(`/clientes/${c.id}`)}
          paging={{ page: p, size: SIZE, total: list.data?.[0]?.total ?? 0, onPage: setP }}
          empty={
            <Empty
              icon={UsersRound}
              title={term ? 'Ninguém encontrado' : 'Nenhum cliente aqui'}
              text={term ? 'CPF e telefone precisam estar completos.' : 'Cadastre no balcão ou receba cadastros pelo aplicativo.'}
            />
          }
          columns={[
            {
              header: 'Cliente',
              cell: (c) => (
                <span className="flex items-center gap-3">
                  <Avatar name={c.full_name} />
                  <Two title={c.full_name} sub={c.cpf_masked} />
                </span>
              ),
            },
            {
              header: 'Telefone',
              hide: 'lg',
              cell: (c) => (
                <span className="inline-flex items-center gap-1.5">
                  {c.phone_masked}
                  {c.phone_verified ? <BadgeCheck className="size-4 text-ok" aria-label="Verificado" /> : null}
                </span>
              ),
            },
            {
              header: 'Situação',
              hide: 'sm',
              cell: (c) => <Badge tone={statuses[c.status]![1]}>{statuses[c.status]![0]}</Badge>,
            },
            { header: 'Última visita', hide: 'sm', cell: (c) => (c.last_visit ? format.date(c.last_visit) : '—') },
            { header: 'Visitas', align: 'right', hide: 'lg', cell: (c) => c.visits },
            {
              header: 'Pontos',
              align: 'right',
              cell: (c) => <b className="font-display text-lg text-accent">{format.integer(c.balance)}</b>,
            },
          ]}
        />
      </div>
      <NewCustomerDialog
        open={creating}
        onClose={() => setCreating(false)}
        onCreated={(id) => void navigate(`/clientes/${id}`)}
      />
    </>
  );
}

type Action = 'edit' | 'points' | 'phone' | 'block' | 'anonymize' | null;
export function CustomerDetail() {
  const { id } = useParams();
  const { can } = useAuth();
  const [action, setAction] = useState<Action>(null);
  const [tab, setTab] = useState<'points' | 'sales' | 'redemptions'>('points');
  const [cpf, setCpf] = useState<string | null>(null);
  const [form, setForm] = useState({ name: '', birth: '', notes: '', points: '', phone: '' });
  const [key, setKey] = useState(() => crypto.randomUUID());
  const q = useRpc<Row>('customer_overview', { p_customer: id });
  const ledger = useRows(
    ['ledger', id],
    () => supabase.from('loyalty_transactions').select('*').eq('customer_id', id).order('seq', { ascending: false }).limit(50),
    tab === 'points',
  );
  const sales = useRows(
    ['sales', id],
    () =>
      supabase
        .from('sales')
        .select('id,number,created_at,paid_at,total_cents,status,sale_items(name,quantity)')
        .eq('customer_id', id)
        .order('created_at', { ascending: false })
        .limit(50),
    tab === 'sales',
  );
  const redemptions = useRows(
    ['redemptions', id],
    () =>
      supabase
        .from('redemptions')
        .select('id,reward_name,points,status,created_at')
        .eq('customer_id', id)
        .order('created_at', { ascending: false })
        .limit(50),
    tab === 'redemptions',
  );
  const run = useAction(
    async ({ name, args }: { name: string; args: Row }) => rpc(name, { p_customer: id, ...args }),
    'Cadastro atualizado',
  );
  const done = { onSuccess: () => (setAction(null), setKey(crypto.randomUUID())) };
  const reveal = useAction(() => rpc<string>('reveal_customer_cpf', { p_customer: id }));
  const exportData = useAction(async () => {
    const blob = new Blob([JSON.stringify(await rpc('export_customer_data', { p_customer: id }), null, 2)], {
      type: 'application/json',
    });
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: 'dados-do-cliente.json' });
    a.click();
    URL.revokeObjectURL(a.href);
  }, 'Arquivo gerado');
  const back = (
    <Link to="/clientes" className="mb-3 inline-flex h-8 items-center gap-2 font-semibold text-muted hover:text-ink">
      <ArrowLeft className="size-4" />
      Clientes
    </Link>
  );
  if (q.error)
    return (
      <>
        {back}
        <Card>
          <Failed error={q.error} retry={() => void q.refetch()} />
        </Card>
      </>
    );
  if (!q.data)
    return (
      <>
        {back}
        <Skeleton className="h-80" />
      </>
    );
  const { customer: c, phone, wallet: w, stats, top_services } = q.data;
  const [label, tone] = statuses[c.status]!;
  const gone = c.status === 'anonymized';
  return (
    <>
      {back}
      <PageHeader title={c.full_name}>
        {gone ? null : (
          <>
            {c.status === 'pending' && can('customers.verify') ? (
              <Button
                kind="primary"
                icon={BadgeCheck}
                loading={run.isPending}
                onClick={() => run.mutate({ name: 'verify_customer', args: {} })}
              >
                Documento e telefone conferidos
              </Button>
            ) : null}
            {can('loyalty.adjust') ? (
              <Button onClick={() => (setForm({ ...form, points: '' }), setAction('points'))}>Ajustar pontos</Button>
            ) : null}
            {can('customers.manage') ? (
              <Button
                onClick={() => (
                  setForm({
                    ...form,
                    name: c.full_name,
                    birth: c.birth_date ? c.birth_date.split('-').reverse().join('/') : '',
                    notes: c.notes ?? '',
                  }),
                  setAction('edit')
                )}
              >
                Editar
              </Button>
            ) : null}
          </>
        )}
      </PageHeader>
      <div className="grid items-start gap-4 lg:grid-cols-[320px_1fr]">
        <div className="flex flex-col gap-4">
          <Card>
            <p className="font-semibold text-muted">Pontos disponíveis</p>
            <p className="text-[44px] leading-tight font-display text-accent">{format.integer(w.balance - w.reserved)}</p>
            <dl className="mt-3 grid grid-cols-3 gap-3 border-t pt-4">
              <Fact label="Reservados" value={w.reserved} />
              <Fact label="Acumulados" value={w.total_earned} />
              <Fact label="Usados" value={w.total_used} />
            </dl>
            {w.debt > 0 ? (
              <p className="mt-3 text-[13px] text-warn">{format.points(w.debt)} a compensar por estorno de venda.</p>
            ) : null}
          </Card>
          <Card title="Cadastro" action={<Badge tone={tone}>{label}</Badge>}>
            <dl className="flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <span>
                  <dt className="text-[13px] text-muted">CPF</dt>
                  <dd className="font-semibold">{cpf ?? c.cpf_masked}</dd>
                </span>
                {can('customers.view_cpf') && !cpf && !gone ? (
                  <Button
                    kind="ghost"
                    icon={Eye}
                    loading={reveal.isPending}
                    onClick={() =>
                      reveal.mutate(undefined, {
                        onSuccess: (v) => setCpf(v.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4')),
                      })
                    }
                  >
                    Mostrar
                  </Button>
                ) : null}
              </div>
              <div className="flex items-center justify-between">
                <span>
                  <dt className="text-[13px] text-muted">WhatsApp</dt>
                  <dd className="font-semibold">{phone?.masked ?? '—'}</dd>
                </span>
                {can('customers.verify') && !gone ? (
                  <Button kind="ghost" onClick={() => (setForm({ ...form, phone: '' }), setAction('phone'))}>
                    Trocar
                  </Button>
                ) : null}
              </div>
              <div>
                <dt className="text-[13px] text-muted">Nascimento</dt>
                <dd className="font-semibold">{c.birth_date ? c.birth_date.split('-').reverse().join('/') : '—'}</dd>
              </div>
              {c.notes ? (
                <div>
                  <dt className="text-[13px] text-muted">Observações</dt>
                  <dd>{c.notes}</dd>
                </div>
              ) : null}
            </dl>
            {gone ? null : (
              <div className="mt-4 flex flex-col gap-2 border-t pt-4">
                {can('customers.block') ? (
                  <Button kind="danger" onClick={() => setAction('block')}>
                    {c.status === 'blocked' ? 'Reativar acesso' : 'Bloquear acesso'}
                  </Button>
                ) : null}
                {can('privacy.manage') ? (
                  <>
                    <Button kind="ghost" loading={exportData.isPending} onClick={() => exportData.mutate()}>
                      Exportar dados (LGPD)
                    </Button>
                    <Button kind="ghost" className="hover:text-bad" onClick={() => setAction('anonymize')}>
                      Anonimizar cadastro
                    </Button>
                  </>
                ) : null}
              </div>
            )}
          </Card>
        </div>
        <div className="min-w-0">
          <Card className="mb-5">
            <dl className="grid grid-cols-2 gap-5 sm:grid-cols-4">
              <Fact label="Total gasto" value={format.money(stats.spent_cents)} />
              <Fact label="Visitas" value={stats.visits} />
              <Fact label="Ticket médio" value={format.money(stats.ticket_cents)} />
              <Fact label="Última visita" value={stats.last_visit ? format.date(stats.last_visit) : '—'} />
            </dl>
            {top_services.length ? (
              <p className="mt-4 border-t pt-4 text-muted">
                Costuma fazer {top_services.map((t: Row) => `${t.name} (${t.quantity})`).join(', ')}.
              </p>
            ) : null}
          </Card>
          <Tabs
            value={tab}
            onChange={setTab}
            options={[
              { value: 'points', label: 'Pontos' },
              { value: 'sales', label: 'Compras' },
              { value: 'redemptions', label: 'Resgates' },
            ]}
          />
          {tab === 'points' ? (
            <Table
              query={ledger}
              empty={<Empty icon={ReceiptText} title="Sem movimentações" />}
              columns={[
                {
                  header: 'Movimentação',
                  cell: (t) => (
                    <Two title={t.description} sub={`${loyaltyKinds[t.kind as LoyaltyKind]}, ${format.dateTime(t.created_at)}`} />
                  ),
                },
                {
                  header: 'Pontos',
                  align: 'right',
                  cell: (t) => (
                    <b className={cx(t.points > 0 && 'text-ok', t.points === 0 && 'text-muted')}>
                      {t.points > 0 ? '+' : ''}
                      {t.points || (t.reserved_delta > 0 ? `${t.reserved_delta} reservados` : `${-t.reserved_delta} liberados`)}
                    </b>
                  ),
                },
                { header: 'Saldo', align: 'right', cell: (t) => t.balance_after },
              ]}
            />
          ) : null}
          {tab === 'sales' ? (
            <Table
              query={sales}
              empty={<Empty icon={ReceiptText} title="Nenhuma compra" />}
              columns={[
                {
                  header: 'Venda',
                  cell: (s) => (
                    <Two
                      title={s.sale_items.map((i: Row) => i.name).join(', ')}
                      sub={`#${s.number}, ${format.dateTime(s.paid_at ?? s.created_at)}`}
                    />
                  ),
                },
                {
                  header: 'Total',
                  align: 'right',
                  cell: (s) => (
                    <b className={cx(s.status !== 'paid' && 'text-muted line-through')}>{format.money(s.total_cents)}</b>
                  ),
                },
              ]}
            />
          ) : null}
          {tab === 'redemptions' ? (
            <Table
              query={redemptions}
              empty={<Empty icon={ReceiptText} title="Nenhum resgate" />}
              columns={[
                { header: 'Recompensa', cell: (r) => <Two title={r.reward_name} sub={format.dateTime(r.created_at)} /> },
                { header: 'Situação', cell: (r) => redemptionStatuses[r.status as RedemptionStatus] },
                { header: 'Pontos', align: 'right', cell: (r) => <b>{r.points}</b> },
              ]}
            />
          ) : null}
        </div>
      </div>

      <Dialog open={action === 'edit'} onClose={() => setAction(null)} title="Editar cadastro">
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (form.birth && !parseBirthDate(form.birth)) return toast.error('Confira a data de nascimento.');
            run.mutate(
              {
                name: 'update_customer',
                args: { p_name: form.name, p_birth_date: form.birth ? parseBirthDate(form.birth) : null, p_notes: form.notes },
              },
              done,
            );
          }}
        >
          <Input label="Nome completo" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <Input
            label="Nascimento (opcional)"
            placeholder="dd/mm/aaaa"
            inputMode="numeric"
            value={form.birth}
            onChange={(e) => setForm({ ...form, birth: maskDate(e.target.value) })}
          />
          <Textarea
            label="Observações (opcional)"
            hint="Não registre informações de saúde ou outros dados sensíveis."
            value={form.notes}
            onChange={(e) => setForm({ ...form, notes: e.target.value })}
          />
          <Button type="submit" kind="primary" loading={run.isPending} disabled={form.name.trim().length < 2}>
            Salvar cadastro
          </Button>
        </form>
      </Dialog>
      <ReasonDialog
        open={action === 'points'}
        onClose={() => setAction(null)}
        title="Ajustar pontos"
        action="Aplicar ajuste"
        loading={run.isPending}
        description={`Saldo atual: ${format.points(w.balance)}.`}
        onConfirm={(reason) =>
          /^-?\d+$/.test(form.points) && Number(form.points) !== 0
            ? run.mutate({ name: 'adjust_points', args: { p_points: Number(form.points), p_reason: reason, p_key: key } }, done)
            : toast.error('Informe um número inteiro, como 20 ou -20.')
        }
      >
        <Input
          label="Pontos"
          autoFocus
          placeholder="20 ou -20"
          hint="Use o sinal de menos para retirar."
          value={form.points}
          onChange={(e) => setForm({ ...form, points: e.target.value.trim() })}
        />
      </ReasonDialog>
      <ReasonDialog
        open={action === 'phone'}
        onClose={() => setAction(null)}
        title="Trocar telefone"
        action="Trocar telefone"
        loading={run.isPending}
        description="Confira um documento com foto antes. As sessões abertas do cliente são encerradas."
        onConfirm={(reason) =>
          run.mutate({ name: 'change_customer_phone', args: { p_phone: digits(form.phone), p_reason: reason } }, done)
        }
      >
        <Input
          label="Novo celular"
          autoFocus
          inputMode="tel"
          value={form.phone}
          onChange={(e) => setForm({ ...form, phone: maskPhone(e.target.value) })}
        />
      </ReasonDialog>
      <ReasonDialog
        danger
        open={action === 'block'}
        onClose={() => setAction(null)}
        title={c.status === 'blocked' ? 'Reativar acesso?' : 'Bloquear acesso?'}
        action={c.status === 'blocked' ? 'Reativar acesso' : 'Bloquear acesso'}
        loading={run.isPending}
        description={
          c.status === 'blocked'
            ? undefined
            : 'O cliente sai do aplicativo e não consegue entrar nem resgatar. Os pontos são mantidos.'
        }
        onConfirm={(reason) =>
          run.mutate({ name: 'set_customer_blocked', args: { p_blocked: c.status !== 'blocked', p_reason: reason } }, done)
        }
      />
      <ReasonDialog
        danger
        open={action === 'anonymize'}
        onClose={() => setAction(null)}
        title="Anonimizar este cadastro?"
        action="Anonimizar para sempre"
        loading={run.isPending}
        description="Nome, CPF, telefone e conta são apagados e não podem ser recuperados. Vendas e pontos ficam sem identificação."
        onConfirm={(reason) => run.mutate({ name: 'anonymize_customer', args: { p_reason: reason } }, done)}
      />
    </>
  );
}
