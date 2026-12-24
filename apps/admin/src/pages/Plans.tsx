import { format, planKinds, type PlanKind } from '@barbershop/shared';
import { Plus, Repeat, UsersRound } from 'lucide-react';
import { useState } from 'react';
import { rpc, supabase, useAction, useRows, type Row } from '~/lib/api';
import { useAuth } from '~/lib/auth';
import { Badge, Button, Dialog, Empty, Input, PageHeader, Select, Table, Tabs, Textarea, Toggle, Two } from '~/ui';

export function Plans() {
  const { can } = useAuth();
  const [tab, setTab] = useState<'plans' | 'customers'>('plans');
  const [editing, setEditing] = useState<Row | 'new' | null>(null);
  const [now] = useState(() => Date.now());
  const plans = useRows(['plans', 'all'], () =>
    supabase
      .from('plans')
      .select('*,plan_items(service_id,quantity,services(name,price_cents))')
      .order('is_active', { ascending: false })
      .order('price_cents'),
  );
  const members = useRows(
    ['customer_plans'],
    () =>
      supabase
        .from('customer_plans')
        .select('*,customers(id,full_name),customer_plan_items(service_id,name,total,used)')
        .order('ends_at', { ascending: false })
        .limit(200),
    can('customers.view'),
  );
  return (
    <>
      <PageHeader title="Planos">
        <Button kind="primary" icon={Plus} onClick={() => setEditing('new')}>
          Criar plano
        </Button>
      </PageHeader>
      <Tabs
        value={tab}
        onChange={setTab}
        options={[
          { value: 'plans', label: 'Pacotes e assinaturas' },
          { value: 'customers', label: 'Clientes com plano' },
        ]}
      />
      {tab === 'plans' ? (
        <>
          <p className="mb-4 max-w-2xl text-muted">
            O cliente vê os planos ativos no aplicativo e paga no balcão, em Nova venda. Não há cobrança automática: a assinatura
            é renovada quando ele paga de novo.
          </p>
          <Table
            query={plans}
            onRow={setEditing}
            empty={
              <Empty
                icon={Repeat}
                title="Nenhum plano criado"
                text="Crie um pacote de cortes ou uma assinatura mensal para vender no balcão."
              />
            }
            columns={[
              { header: 'Plano', cell: (p) => <Two title={p.name} sub={planKinds[p.kind as PlanKind]} /> },
              {
                header: 'Inclui',
                hide: 'sm',
                cell: (p) => p.plan_items.map((i: Row) => `${i.quantity}× ${i.services?.name}`).join(', '),
              },
              { header: 'Validade', hide: 'lg', cell: (p) => `${p.validity_days} dias` },
              {
                header: 'Preço',
                align: 'right',
                cell: (p) => <Two title={format.money(p.price_cents)} sub={`Avulso ${format.money(full(p))}`} />,
              },
              {
                header: 'Situação',
                align: 'right',
                cell: (p) => <Badge tone={p.is_active ? 'ok' : 'muted'}>{p.is_active ? 'À venda' : 'Pausado'}</Badge>,
              },
            ]}
          />
        </>
      ) : (
        <Table
          query={members}
          empty={
            <Empty
              icon={UsersRound}
              title="Ninguém com plano ainda"
              text="Quando um plano é pago no balcão, o cliente aparece aqui."
            />
          }
          columns={[
            { header: 'Cliente', cell: (m) => <Two title={m.customers?.full_name} sub={m.name} /> },
            {
              header: 'Usados',
              cell: (m) => m.customer_plan_items.map((i: Row) => `${i.used} de ${i.total} ${i.name.toLowerCase()}`).join(', '),
            },
            { header: 'Vale até', hide: 'sm', cell: (m) => format.date(m.ends_at) },
            {
              header: 'Situação',
              align: 'right',
              cell: (m) => {
                const over = new Date(m.ends_at).getTime() < now;
                return (
                  <Badge tone={m.status === 'active' && !over ? 'ok' : 'muted'}>
                    {m.status === 'cancelled' ? 'Estornado' : over ? 'Vencido' : 'Ativo'}
                  </Badge>
                );
              },
            },
          ]}
        />
      )}
      {editing ? <PlanForm plan={editing === 'new' ? null : editing} onClose={() => setEditing(null)} /> : null}
    </>
  );
}
const full = (p: Row) => p.plan_items.reduce((n: number, i: Row) => n + i.quantity * (i.services?.price_cents ?? 0), 0) as number;

function PlanForm({ plan, onClose }: { plan: Row | null; onClose: () => void }) {
  const services = useRows(['services', 'plans'], () =>
    supabase.from('services').select('id,name,price_cents').eq('is_active', true).order('name'),
  );
  const [v, setV] = useState({
    kind: (plan?.kind ?? 'subscription') as PlanKind,
    name: (plan?.name ?? '') as string,
    description: (plan?.description ?? '') as string,
    price: plan ? (plan.price_cents / 100).toFixed(2).replace('.', ',') : '',
    days: String(plan?.validity_days ?? 30),
    points: String(plan?.points_earned ?? 0),
    active: (plan?.is_active ?? true) as boolean,
    items: Object.fromEntries((plan?.plan_items ?? []).map((i: Row) => [i.service_id, String(i.quantity)])) as Record<
      string,
      string
    >,
  });
  const price = format.parseMoney(v.price);
  const items = Object.entries(v.items)
    .map(([service_id, n]) => ({ service_id, quantity: Number(n) }))
    .filter((i) => i.quantity > 0);
  const loose = items.reduce((n, i) => n + i.quantity * (services.data?.find((s) => s.id === i.service_id)?.price_cents ?? 0), 0);
  const days = Number(v.days);
  const valid =
    v.name.trim().length > 1 &&
    Boolean(price) &&
    items.length > 0 &&
    items.every((i) => Number.isInteger(i.quantity) && i.quantity <= 100) &&
    Number.isInteger(days) &&
    days >= 7 &&
    days <= 730 &&
    Number(v.points) >= 0;
  const save = useAction(
    () =>
      rpc('save_plan', {
        p_plan: plan?.id ?? null,
        p: {
          kind: v.kind,
          name: v.name,
          description: v.description,
          price_cents: price,
          validity_days: days,
          points_earned: Math.round(Number(v.points)),
          is_active: v.active,
          items,
        },
      }),
    'Plano salvo',
  );
  return (
    <Dialog
      open
      onClose={onClose}
      title={plan ? 'Editar plano' : 'Criar plano'}
      description={plan ? 'Quem já comprou continua com as condições antigas.' : undefined}
    >
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => (e.preventDefault(), save.mutate(undefined, { onSuccess: onClose }))}
      >
        <Select
          label="Tipo"
          value={v.kind}
          onChange={(e) => setV({ ...v, kind: e.target.value as PlanKind })}
          hint={v.kind === 'subscription' ? 'Renovar antes do fim soma mais um período.' : 'Quantidade fechada de serviços.'}
        >
          <option value="subscription">Assinatura</option>
          <option value="package">Pacote</option>
        </Select>
        <Input
          label="Nome"
          value={v.name}
          onChange={(e) => setV({ ...v, name: e.target.value })}
          placeholder="Ex.: Corte toda semana"
        />
        <Textarea
          label="Descrição (opcional)"
          value={v.description}
          onChange={(e) => setV({ ...v, description: e.target.value })}
        />
        <fieldset>
          <legend className="mb-1.5 text-[13px] font-semibold text-muted">Quantos de cada serviço</legend>
          <div className="grid grid-cols-3 gap-3">
            {services.data?.map((s) => (
              <Input
                key={s.id}
                label={s.name}
                type="number"
                min={0}
                max={100}
                placeholder="0"
                value={v.items[s.id] ?? ''}
                onChange={(e) => setV({ ...v, items: { ...v.items, [s.id]: e.target.value } })}
              />
            ))}
          </div>
        </fieldset>
        <div className="grid grid-cols-2 gap-3">
          <Input
            label="Preço (R$)"
            inputMode="decimal"
            placeholder="0,00"
            value={v.price}
            onChange={(e) => setV({ ...v, price: e.target.value })}
            hint={loose ? `Avulso sairia ${format.money(loose)}` : undefined}
          />
          <Input
            label="Validade (dias)"
            type="number"
            min={7}
            max={730}
            value={v.days}
            onChange={(e) => setV({ ...v, days: e.target.value })}
          />
        </div>
        <Input
          label="Pontos ao comprar"
          type="number"
          min={0}
          value={v.points}
          onChange={(e) => setV({ ...v, points: e.target.value })}
          hint="Os serviços usados pelo plano não geram pontos."
        />
        <Toggle label="À venda" checked={v.active} onChange={(active) => setV({ ...v, active })} />
        <Button type="submit" kind="primary" loading={save.isPending} disabled={!valid}>
          Salvar plano
        </Button>
      </form>
    </Dialog>
  );
}
