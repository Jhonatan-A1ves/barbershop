import { format, redemptionStatuses, rewardCategories, type RedemptionStatus, type RewardCategory } from '@barbershop/shared';
import { Camera, Gift, Percent, Plus, TicketCheck } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { rpc, saveRow, supabase, useAction, usePage, useRows, type Row } from '~/lib/api';
import { useStaff } from '~/lib/auth';
import { Badge, Button, Card, Dialog, Empty, Fact, Input, PageHeader, ReasonDialog, Table, Tabs, Toggle, Two } from '~/ui';
import { EntityForm } from '~/ui/EntityForm';

type Detector = { detect: (v: HTMLVideoElement) => Promise<{ rawValue: string }[]> };
const DetectorClass = (globalThis as unknown as { BarcodeDetector?: new (o: { formats: string[] }) => Detector }).BarcodeDetector;

/** Leitura pela câmera onde o navegador oferece BarcodeDetector; leitores USB digitam direto no campo. */
function Scanner({ onCode }: { onCode: (code: string) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState<string>();
  useEffect(() => {
    let stream: MediaStream | undefined;
    let timer = 0;
    let stopped = false;
    navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }).then(
      async (s) => {
        if (stopped) return s.getTracks().forEach((t) => t.stop());
        stream = s;
        video.current!.srcObject = s;
        await video.current!.play();
        const detector = new DetectorClass!({ formats: ['qr_code'] });
        const loop = async () => {
          const found = await detector.detect(video.current!).catch(() => []);
          if (stopped) return;
          if (found[0]) return onCode(found[0].rawValue);
          timer = window.setTimeout(() => void loop(), 250);
        };
        void loop();
      },
      () => setError('Permita o uso da câmera ou digite o código.'),
    );
    return () => {
      stopped = true;
      clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [onCode]);
  return error ? (
    <p className="text-warn">{error}</p>
  ) : (
    <video ref={video} muted playsInline className="aspect-square w-full rounded-[14px] bg-bg object-cover" />
  );
}

export function Redemptions() {
  const [status, setStatus] = useState<'reserved' | 'completed' | 'all'>('reserved');
  const [p, setP] = useState(0);
  const [code, setCode] = useState('');
  const [found, setFound] = useState<Row | null>(null);
  const [age, setAge] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const list = usePage(['redemptions', status, p], () => {
    const q = supabase
      .from('redemptions')
      .select('id,code,reward_name,points,status,created_at,expires_at,customers(full_name)', { count: 'exact' });
    return (status === 'all' ? q : q.eq('status', status)).order('created_at', { ascending: false }).range(p * 20, p * 20 + 19);
  });
  const lookup = useAction((c: string) => rpc('lookup_redemption', { p_code: c }));
  const complete = useAction(
    () => rpc('complete_redemption', { p_redemption: found!.id, p_age_confirmed: age }),
    'Entrega confirmada',
  );
  const cancel = useAction(
    (reason: string) => rpc('cancel_redemption', { p_redemption: found!.id, p_reason: reason }),
    'Resgate cancelado',
  );
  const find = (c: string) => (
    setScanning(false),
    lookup.mutate(c, { onSuccess: (r) => (setAge(false), setFound(r), setCode('')) })
  );
  const close = () => (setFound(null), setCancelling(false));
  return (
    <>
      <PageHeader title="Resgates" />
      <Card className="mb-6">
        <form className="flex flex-wrap items-end gap-2" onSubmit={(e: FormEvent) => (e.preventDefault(), find(code))}>
          <Input
            label="Código do cliente"
            autoFocus
            autoComplete="off"
            placeholder="Digite ou leia o QR Code"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            className="min-w-52 flex-1 sm:max-w-sm"
          />
          <Button type="submit" kind="primary" loading={lookup.isPending} disabled={code.trim().length < 8}>
            Conferir código
          </Button>
          {DetectorClass ? (
            <Button icon={Camera} onClick={() => setScanning(true)}>
              Usar câmera
            </Button>
          ) : null}
        </form>
      </Card>
      <Tabs
        value={status}
        onChange={(s) => (setStatus(s), setP(0))}
        options={[
          { value: 'reserved', label: 'Esperando retirada' },
          { value: 'completed', label: 'Entregues' },
          { value: 'all', label: 'Todos' },
        ]}
      />
      <Table
        query={{ ...list, data: list.data?.rows }}
        onRow={(r) => find(r.code)}
        paging={{ page: p, size: 20, total: list.data?.total ?? 0, onPage: setP }}
        empty={
          <Empty icon={TicketCheck} title="Nenhum resgate aqui" text="Os pedidos feitos pelo aplicativo aparecem nesta lista." />
        }
        columns={[
          { header: 'Recompensa', cell: (r) => <Two title={r.reward_name} sub={r.customers?.full_name} /> },
          {
            header: 'Situação',
            hide: 'sm',
            cell: (r) => (
              <Badge tone={r.status === 'reserved' ? 'gold' : r.status === 'completed' ? 'ok' : 'muted'}>
                {redemptionStatuses[r.status as RedemptionStatus]}
              </Badge>
            ),
          },
          { header: 'Pedido em', hide: 'lg', cell: (r) => format.dateTime(r.created_at) },
          { header: 'Retirar até', cell: (r) => format.dateTime(r.expires_at) },
          { header: 'Pontos', align: 'right', cell: (r) => <b>{r.points}</b> },
        ]}
      />
      <Dialog open={scanning} onClose={() => setScanning(false)} title="Aponte para o QR Code">
        <Scanner onCode={find} />
      </Dialog>
      <Dialog
        open={found !== null && !cancelling}
        onClose={close}
        title={found?.reward_name ?? ''}
        description={found ? `${found.customer_name}, CPF ${found.cpf_masked}` : ''}
      >
        {found ? (
          <div className="flex flex-col gap-5">
            <dl className="grid grid-cols-3 gap-4">
              <Fact label="Pontos" value={found.points} tone="gold" />
              <Fact label="Código" value={found.code} />
              <Fact label="Situação" value={redemptionStatuses[found.status as RedemptionStatus]} />
            </dl>
            {found.status === 'reserved' ? (
              <>
                {found.age_restricted ? (
                  <Toggle label="Conferi o documento: maior de 18 anos" checked={age} onChange={setAge} />
                ) : null}
                <Button
                  kind="primary"
                  className="h-12"
                  loading={complete.isPending}
                  disabled={found.age_restricted && !age}
                  onClick={() => complete.mutate(undefined, { onSuccess: close })}
                >
                  Confirmar entrega
                </Button>
                <Button kind="danger" onClick={() => setCancelling(true)}>
                  Cancelar resgate
                </Button>
              </>
            ) : (
              <p className="text-muted">
                {found.status === 'completed'
                  ? `Entregue em ${format.dateTime(found.completed_at)}. O código não pode ser usado de novo.`
                  : 'Os pontos já voltaram para a carteira do cliente.'}
              </p>
            )}
          </div>
        ) : null}
      </Dialog>
      <ReasonDialog
        danger
        open={cancelling}
        onClose={() => setCancelling(false)}
        title="Cancelar este resgate?"
        description="Os pontos e o produto reservado são liberados."
        action="Cancelar resgate"
        loading={cancel.isPending}
        onConfirm={(r) => cancel.mutate(r, { onSuccess: close })}
      />
    </>
  );
}

export function Rewards() {
  const { unit } = useStaff();
  const [editing, setEditing] = useState<Row | null>(null);
  const list = useRows(['rewards'], () =>
    supabase.from('rewards').select('*,services(name),products(name)').order('points_cost'),
  );
  const services = useRows(['services', 'names'], () =>
    supabase.from('services').select('id,name').eq('is_active', true).order('name'),
  );
  const products = useRows(['products', 'names'], () =>
    supabase.from('products').select('id,name').eq('is_active', true).order('name'),
  );
  const save = useAction(({ target, ...v }: Row) => {
    const [kind, id] = (target as string).split(':');
    return saveRow('rewards', editing!.id, {
      ...v,
      unit_id: unit.id,
      service_id: kind === 's' ? id : null,
      product_id: kind === 'p' ? id : null,
    });
  }, 'Recompensa salva');
  const goal = list.data?.find((r) => r.is_goal);
  return (
    <>
      <PageHeader title="Recompensas">
        <Button kind="primary" icon={Plus} onClick={() => setEditing({ is_active: true, category: 'product' })}>
          Nova recompensa
        </Button>
      </PageHeader>
      <Table
        query={list}
        onRow={(r) => setEditing({ ...r, target: r.service_id ? `s:${r.service_id}` : `p:${r.product_id}` })}
        empty={
          <Empty icon={Gift} title="Nenhuma recompensa" text="Crie a primeira para que os clientes possam usar os pontos." />
        }
        columns={[
          { header: 'Recompensa', cell: (r) => <Two title={r.name} sub={r.services?.name ?? r.products?.name} /> },
          { header: 'Categoria', hide: 'sm', cell: (r) => rewardCategories[r.category as RewardCategory] },
          {
            header: 'Situação',
            cell: (r) => (
              <span className="flex gap-1.5">
                {r.is_goal ? <Badge tone="gold">Meta</Badge> : null}
                {r.is_featured ? <Badge>Destaque</Badge> : null}
                {r.is_active ? null : <Badge tone="bad">Inativa</Badge>}
              </span>
            ),
          },
          { header: 'Custo', align: 'right', cell: (r) => <b>{format.points(r.points_cost)}</b> },
        ]}
      />
      <Dialog
        side
        open={editing !== null}
        onClose={() => setEditing(null)}
        title={editing?.id ? 'Editar recompensa' : 'Nova recompensa'}
      >
        {editing ? (
          <EntityForm
            initial={editing}
            loading={save.isPending}
            onSubmit={(v) => save.mutate(v, { onSuccess: () => setEditing(null) })}
            fields={[
              { name: 'name', label: 'Nome', required: true },
              { name: 'description', label: 'Descrição', type: 'textarea' },
              {
                name: 'target',
                label: 'O que o cliente recebe',
                type: 'select',
                required: true,
                options: [
                  ...(services.data ?? []).map((s) => ({ value: `s:${s.id}`, label: `Serviço: ${s.name}` })),
                  ...(products.data ?? []).map((s) => ({ value: `p:${s.id}`, label: `Produto: ${s.name}` })),
                ],
              },
              {
                name: 'category',
                label: 'Categoria',
                type: 'select',
                required: true,
                half: true,
                options: Object.entries(rewardCategories).map(([value, label]) => ({ value, label })),
              },
              { name: 'points_cost', label: 'Custo em pontos', type: 'int', min: 1, half: true },
              { name: 'image_path', label: 'Foto', type: 'image' },
              { name: 'is_featured', label: 'Mostrar em destaque na tela inicial', type: 'toggle' },
              {
                name: 'is_goal',
                label: 'Usar como meta do pente',
                hint:
                  goal && goal.id !== editing.id
                    ? `Hoje a meta é ${goal.name}. Desligue-a primeiro.`
                    : 'Barra de progresso do cartão de fidelidade.',
                type: 'toggle',
                disabled: Boolean(goal && goal.id !== editing.id),
              },
              { name: 'is_active', label: 'Disponível para resgate', type: 'toggle' },
            ]}
          />
        ) : null}
      </Dialog>
    </>
  );
}

export function LoyaltyRules() {
  const { unit } = useStaff();
  const [editing, setEditing] = useState<Row | null>(null);
  const services = useRows(['services', 'points'], () =>
    supabase.from('services').select('id,name,points_earned').eq('is_active', true).order('points_earned', { ascending: false }),
  );
  const products = useRows(['products', 'points'], () =>
    supabase.from('products').select('id,name,points_earned').eq('is_active', true).eq('is_sellable', true).order('name'),
  );
  const rules = useRows(['loyalty_rules'], () =>
    supabase.from('loyalty_rules').select('*').order('starts_at', { ascending: false }),
  );
  const save = useAction(
    (v: Row) =>
      saveRow('loyalty_rules', editing!.id, {
        ...v,
        multiplier: Number(v.multiplier),
        starts_at: new Date(v.starts_at).toISOString(),
        ends_at: new Date(v.ends_at).toISOString(),
        unit_id: unit.id,
      }),
    'Campanha salva',
  );
  const points = useAction(
    ({ table, id, value }: { table: string; id: string; value: number }) => saveRow(table, id, { points_earned: value }),
    'Regra de pontos atualizada',
  );
  const local = (iso?: string) =>
    iso ? new Date(new Date(iso).getTime() - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0, 16) : '';
  const group = (title: string, table: string, items?: Row[]) => (
    <Card title={title}>
      <ul>
        {items?.map((i) => (
          <li key={i.id} className="flex h-14 items-center justify-between gap-4 border-b last:border-0">
            <span className="font-medium">{i.name}</span>
            <label className="flex items-center gap-2 text-muted">
              <input
                key={i.points_earned}
                aria-label={`Pontos de ${i.name}`}
                inputMode="numeric"
                defaultValue={i.points_earned}
                className="h-9 w-16 rounded-[10px] border border-line-strong bg-bg px-2 text-right font-bold text-ink focus:border-gold focus:outline-none"
                onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
                onBlur={(e) => {
                  const v = Number(e.target.value);
                  if (!/^\d+$/.test(e.target.value)) e.target.value = String(i.points_earned);
                  else if (v !== i.points_earned) points.mutate({ table, id: i.id, value: v });
                }}
              />
              pts
            </label>
          </li>
        ))}
      </ul>
    </Card>
  );
  return (
    <>
      <PageHeader title="Fidelidade">
        <Button icon={Plus} onClick={() => setEditing({ multiplier: 2, is_active: false })}>
          Nova campanha
        </Button>
      </PageHeader>
      <p className="mb-5 max-w-2xl text-muted">
        Defina quantos pontos cada item gera depois do pagamento. Mudanças valem para as próximas vendas e nunca alteram pontos já
        creditados.
      </p>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        {group('Serviços', 'services', services.data)}
        {group('Produtos', 'products', products.data)}
      </div>
      <h2 className="mt-8 mb-3 text-lg font-bold tracking-tight">Campanhas de pontos</h2>
      <Table
        query={rules}
        onRow={(r) => setEditing({ ...r, starts_at: local(r.starts_at), ends_at: local(r.ends_at) })}
        empty={
          <Empty
            icon={Percent}
            title="Nenhuma campanha"
            text="Multiplique os pontos por um período. Toda campanha começa desligada."
          />
        }
        columns={[
          {
            header: 'Campanha',
            cell: (r) => <Two title={r.name} sub={`${format.dateTime(r.starts_at)} a ${format.dateTime(r.ends_at)}`} />,
          },
          { header: 'Pontos', cell: (r) => `${r.multiplier}×` },
          {
            header: 'Situação',
            align: 'right',
            cell: (r) => <Badge tone={r.is_active ? 'ok' : 'muted'}>{r.is_active ? 'Ligada' : 'Desligada'}</Badge>,
          },
        ]}
      />
      <Dialog open={editing !== null} onClose={() => setEditing(null)} title={editing?.id ? 'Editar campanha' : 'Nova campanha'}>
        {editing ? (
          <EntityForm
            initial={editing}
            loading={save.isPending}
            onSubmit={(v) => save.mutate(v, { onSuccess: () => setEditing(null) })}
            fields={[
              { name: 'name', label: 'Nome', required: true },
              { name: 'multiplier', label: 'Multiplicar pontos por', type: 'int', min: 2, max: 10 },
              { name: 'starts_at', label: 'Início', type: 'datetime', required: true, half: true },
              { name: 'ends_at', label: 'Fim', type: 'datetime', required: true, half: true },
              { name: 'is_active', label: 'Campanha ligada', type: 'toggle' },
            ]}
          />
        ) : null}
      </Dialog>
    </>
  );
}
