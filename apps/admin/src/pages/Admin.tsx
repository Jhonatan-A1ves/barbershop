import { format } from '@barbershop/shared';
import { ClipboardList, ShieldCheck, UserPlus } from 'lucide-react';
import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { rpc, rows, supabase, useAction, usePage, useRows, type Row } from '~/lib/api';
import { useAuth, useStaff } from '~/lib/auth';
import {
  Badge,
  Button,
  Card,
  Dialog,
  Empty,
  Input,
  PageHeader,
  ReasonDialog,
  Select,
  Skeleton,
  Table,
  Tabs,
  Toggle,
  Two,
} from '~/ui';

const area = (permissions: Row[]) => Object.entries(Object.groupBy(permissions, (p) => p.area as string)) as [string, Row[]][];
const usePermissions = () => useRows(['permissions'], () => supabase.from('permissions').select('*').order('area'));
const useRoles = () =>
  useRows(['roles'], () => supabase.from('roles').select('*,role_permissions(permission_key)').order('name'));

type Hours = {
  weekday: number;
  is_open: boolean;
  opens: string;
  closes: string;
  break_start: string | null;
  break_end: string | null;
};

export function Team() {
  const me = useStaff();
  const isAdmin = me.roles.includes('admin');
  const [tab, setTab] = useState<'people' | 'roles'>('people');
  const [inviting, setInviting] = useState(false);
  const [invite, setInvite] = useState({ name: '', email: '', role: 'barber' });
  const [editing, setEditing] = useState<{
    id: string;
    full_name: string;
    is_active: boolean;
    role: string;
    overrides: Record<string, boolean>;
  } | null>(null);
  const [role, setRole] = useState<{ key: string; name: string; set: Set<string> } | null>(null);
  const permissions = usePermissions();
  const roles = useRoles();
  const team = useRows(['staff', 'admin'], () =>
    supabase
      .from('staff_members')
      .select('*,staff_roles(role_key),staff_permission_overrides(permission_key,granted)')
      .order('full_name'),
  );
  const send = useAction(async () => {
    const { data, error } = await supabase.functions.invoke<{ message?: string }>('staff-admin', { body: invite });
    if (error)
      throw new Error(
        (await (error.context as Response | undefined)?.json?.().catch(() => null))?.message ??
          'Não foi possível convidar agora.',
      );
    return data;
  }, 'Convite enviado por e-mail');
  const save = useAction(
    () =>
      rpc('save_staff', {
        p_staff: editing!.id,
        p_name: editing!.full_name,
        p_active: editing!.is_active,
        p_roles: [editing!.role],
        p_overrides: editing!.overrides,
      }),
    'Acesso atualizado',
  );
  const saveRole = useAction(
    () => rpc('save_role_permissions', { p_role: role!.key, p_permissions: [...role!.set] }),
    'Perfil atualizado',
  );
  const roleName = (k: string) => roles.data?.find((r) => r.key === k)?.name ?? k;
  const inherited = (key: string) =>
    roles.data?.find((r) => r.key === editing?.role)?.role_permissions.some((p: Row) => p.permission_key === key) ?? false;
  const assignable = roles.data?.filter((r) => isAdmin || !r.privileged) ?? [];
  return (
    <>
      <PageHeader title="Funcionários">
        <Button kind="primary" icon={UserPlus} onClick={() => setInviting(true)}>
          Convidar
        </Button>
      </PageHeader>
      <Tabs
        value={tab}
        onChange={setTab}
        options={[
          { value: 'people', label: 'Equipe' },
          { value: 'roles', label: 'Perfis e permissões' },
        ]}
      />
      {tab === 'people' ? (
        <Table
          query={team}
          empty={<Empty icon={UserPlus} title="Ninguém na equipe" />}
          onRow={(s) =>
            setEditing({
              id: s.id,
              full_name: s.full_name,
              is_active: s.is_active,
              role: s.staff_roles[0]?.role_key ?? 'barber',
              overrides: Object.fromEntries(s.staff_permission_overrides.map((o: Row) => [o.permission_key, o.granted])),
            })
          }
          columns={[
            { header: 'Nome', cell: (s) => <Two title={s.full_name} sub={s.email} /> },
            {
              header: 'Perfil',
              cell: (s) => (
                <span className="flex gap-1.5">
                  {s.staff_roles.map((r: Row) => (
                    <Badge key={r.role_key} tone={r.role_key === 'admin' ? 'accent' : 'muted'}>
                      {roleName(r.role_key)}
                    </Badge>
                  ))}
                  {s.staff_permission_overrides.length ? <Badge>{s.staff_permission_overrides.length} exceções</Badge> : null}
                </span>
              ),
            },
            {
              header: 'Situação',
              align: 'right',
              cell: (s) => <Badge tone={s.is_active ? 'ok' : 'bad'}>{s.is_active ? 'Ativo' : 'Desativado'}</Badge>,
            },
          ]}
        />
      ) : (
        <Table
          query={roles}
          empty={null}
          onRow={
            isAdmin
              ? (r) =>
                  r.key !== 'admin' &&
                  setRole({ key: r.key, name: r.name, set: new Set(r.role_permissions.map((p: Row) => p.permission_key)) })
              : undefined
          }
          columns={[
            { header: 'Perfil', cell: (r) => <Two title={r.name} sub={r.description} /> },
            { header: 'Permissões', align: 'right', cell: (r) => (r.key === 'admin' ? 'Todas' : r.role_permissions.length) },
          ]}
        />
      )}
      <Dialog
        open={inviting}
        onClose={() => setInviting(false)}
        title="Convidar funcionário"
        description="A pessoa recebe um link para criar a própria senha."
      >
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => (
            e.preventDefault(),
            send.mutate(undefined, { onSuccess: () => (setInviting(false), setInvite({ name: '', email: '', role: 'barber' })) })
          )}
        >
          <Input label="Nome" autoFocus value={invite.name} onChange={(e) => setInvite({ ...invite, name: e.target.value })} />
          <Input
            label="E-mail"
            type="email"
            value={invite.email}
            onChange={(e) => setInvite({ ...invite, email: e.target.value })}
          />
          <Select label="Perfil" value={invite.role} onChange={(e) => setInvite({ ...invite, role: e.target.value })}>
            {assignable.map((r) => (
              <option key={r.key} value={r.key}>
                {r.name}
              </option>
            ))}
          </Select>
          <Button
            type="submit"
            kind="primary"
            loading={send.isPending}
            disabled={invite.name.trim().length < 2 || !invite.email.includes('@')}
          >
            Enviar convite
          </Button>
        </form>
      </Dialog>
      <Dialog side open={editing !== null} onClose={() => setEditing(null)} title={editing?.full_name ?? ''}>
        {editing ? (
          <form
            className="flex flex-col gap-5"
            onSubmit={(e) => (e.preventDefault(), save.mutate(undefined, { onSuccess: () => setEditing(null) }))}
          >
            <Input
              label="Nome"
              value={editing.full_name}
              onChange={(e) => setEditing({ ...editing, full_name: e.target.value })}
            />
            <Select
              label="Perfil"
              value={editing.role}
              onChange={(e) => setEditing({ ...editing, role: e.target.value, overrides: {} })}
            >
              {(isAdmin
                ? roles.data
                : [...assignable, ...(roles.data ?? []).filter((r) => r.key === editing.role && r.privileged)]
              )?.map((r) => (
                <option key={r.key} value={r.key}>
                  {r.name}
                </option>
              ))}
            </Select>
            <Toggle
              label="Acesso ao painel"
              hint="Desativar encerra as sessões abertas."
              checked={editing.is_active}
              onChange={(v) => setEditing({ ...editing, is_active: v })}
            />
            {editing.role === 'admin' ? (
              <p className="text-muted">Administradores têm todas as permissões.</p>
            ) : (
              area(permissions.data ?? []).map(([name, list]) => (
                <fieldset key={name} className="border-t pt-4">
                  <legend className="sr-only">{name}</legend>
                  <p className="mb-1 font-bold">{name}</p>
                  {list.map((p) => {
                    const base = inherited(p.key);
                    const value = editing.overrides[p.key] ?? base;
                    return (
                      <Toggle
                        key={p.key}
                        label={p.label}
                        hint={p.key in editing.overrides ? 'Diferente do perfil' : undefined}
                        checked={value}
                        onChange={(v) => {
                          const { [p.key]: _, ...rest } = editing.overrides;
                          setEditing({ ...editing, overrides: v === base ? rest : { ...rest, [p.key]: v } });
                        }}
                      />
                    );
                  })}
                </fieldset>
              ))
            )}
            <Button type="submit" kind="primary" loading={save.isPending}>
              Salvar acesso
            </Button>
          </form>
        ) : null}
      </Dialog>
      <Dialog
        side
        open={role !== null}
        onClose={() => setRole(null)}
        title={role ? `Perfil ${role.name}` : ''}
        description="Vale para todos com este perfil."
      >
        {role ? (
          <div className="flex flex-col gap-5">
            {area(permissions.data ?? []).map(([name, list]) => (
              <fieldset key={name} className="border-t pt-4">
                <legend className="sr-only">{name}</legend>
                <p className="mb-1 font-bold">{name}</p>
                {list.map((p) => (
                  <Toggle
                    key={p.key}
                    label={p.label}
                    checked={role.set.has(p.key)}
                    onChange={(v) => {
                      const set = new Set(role.set);
                      if (v) set.add(p.key);
                      else set.delete(p.key);
                      setRole({ ...role, set });
                    }}
                  />
                ))}
              </fieldset>
            ))}
            <Button
              kind="primary"
              loading={saveRole.isPending}
              onClick={() => saveRole.mutate(undefined, { onSuccess: () => setRole(null) })}
            >
              Salvar perfil
            </Button>
          </div>
        ) : null}
      </Dialog>
    </>
  );
}

const requestKinds: Record<string, string> = { access: 'Cópia dos dados', correction: 'Correção', deletion: 'Exclusão' };
function BusinessHours() {
  const { unit } = useStaff();
  const query = useRows<Hours>(['business_hours'], () => supabase.from('business_hours').select('*').order('weekday'));
  const team = useRows(['staff', 'bookable'], () =>
    supabase.from('staff_members').select('id,full_name,is_bookable').eq('is_active', true).order('full_name'),
  );
  const [edits, setEdits] = useState<Record<number, Partial<Hours>>>({});
  const list = (query.data ?? []).map((h) => ({ ...h, ...edits[h.weekday] }));
  const set = (weekday: number, v: Partial<Hours>) => setEdits({ ...edits, [weekday]: { ...edits[weekday], ...v } });
  const invalid = list.some(
    (h) =>
      h.is_open &&
      (h.opens >= h.closes ||
        Boolean(h.break_start) !== Boolean(h.break_end) ||
        (h.break_start && h.break_end && (h.break_start >= h.break_end || h.break_start < h.opens || h.break_end > h.closes))),
  );
  const save = useAction(async () => {
    for (const h of list.filter((x) => edits[x.weekday])) {
      const { is_open, opens, closes } = h;
      const r = await rows(
        supabase
          .from('business_hours')
          .update({ is_open, opens, closes, break_start: h.break_start || null, break_end: h.break_end || null })
          .eq('unit_id', unit.id)
          .eq('weekday', h.weekday)
          .select('weekday'),
      );
      if (!r.length) throw new Error('Você não tem permissão para alterar os horários.');
    }
    setEdits({});
  }, 'Horários salvos');
  const bookable = useAction(
    ({ id, value }: { id: string; value: boolean }) =>
      rows(supabase.from('staff_members').update({ is_bookable: value }).eq('id', id).select('id')),
    'Agenda atualizada',
  );
  const time =
    'h-9 w-[104px] rounded-md border border-line-strong bg-bg px-1.5 text-[13px] focus:border-accent focus:outline-none';
  return (
    <Card title="Horário de funcionamento" className="lg:col-span-2">
      {query.isPending ? <Skeleton className="h-72" /> : null}
      <ul className="flex flex-col">
        {list.map((h) => {
          const day = format.WEEKDAY_NAMES[h.weekday]!;
          const field = (key: 'opens' | 'closes' | 'break_start' | 'break_end', label: string) => (
            <input
              type="time"
              aria-label={`${day}: ${label}`}
              className={time}
              value={(h[key] ?? '').slice(0, 5)}
              onChange={(e) => set(h.weekday, { [key]: e.target.value })}
            />
          );
          return (
            <li key={h.weekday} className="flex min-h-14 flex-wrap items-center gap-x-5 gap-y-2 border-b py-2 last:border-0">
              <label className="flex w-32 items-center gap-2.5 font-semibold">
                <input
                  type="checkbox"
                  className="size-4 accent-[var(--c-accent)]"
                  checked={h.is_open}
                  onChange={(e) => set(h.weekday, { is_open: e.target.checked })}
                />
                {day}
              </label>
              {h.is_open ? (
                <>
                  <span className="flex items-center gap-1.5 text-muted">
                    {field('opens', 'abre')} às {field('closes', 'fecha')}
                  </span>
                  <span className="flex items-center gap-1.5 text-muted">
                    Pausa {field('break_start', 'início da pausa')} às {field('break_end', 'fim da pausa')}
                  </span>
                </>
              ) : (
                <span className="text-muted">Fechado</span>
              )}
            </li>
          );
        })}
      </ul>
      {invalid ? (
        <p className="mt-2 text-bad">
          Confira os horários: o fim precisa vir depois do início, e a pausa fica dentro do expediente.
        </p>
      ) : null}
      <Button
        kind="primary"
        className="mt-3"
        loading={save.isPending}
        disabled={invalid || !Object.keys(edits).length}
        onClick={() => save.mutate()}
      >
        Salvar horários
      </Button>
      <div className="mt-5 border-t pt-4">
        <h3 className="mb-1">Quem atende com hora marcada</h3>
        {team.data?.map((m) => (
          <Toggle
            key={m.id}
            label={m.full_name}
            checked={m.is_bookable}
            onChange={(value) => bookable.mutate({ id: m.id, value })}
          />
        ))}
      </div>
    </Card>
  );
}

export function Settings() {
  const { unit } = useStaff();
  const { can } = useAuth();
  const [params, setParams] = useSearchParams();
  const tab = params.get('aba') === 'lgpd' ? 'lgpd' : 'general';
  const [resolving, setResolving] = useState<Row | null>(null);
  const settings = useRows(['settings'], () => supabase.from('app_settings').select('*').order('key'));
  const methods = useRows(['methods', 'all'], () => supabase.from('payment_methods').select('*').order('position'));
  const requests = useRows(
    ['data_requests'],
    () => supabase.from('data_requests').select('*,customers(id,full_name)').order('created_at', { ascending: false }),
    can('privacy.manage'),
  );
  const set = useAction(
    ({ key, value }: { key: string; value: unknown }) =>
      rows(supabase.from('app_settings').update({ value }).eq('unit_id', unit.id).eq('key', key).select()),
    'Configuração salva',
  );
  const method = useAction(
    ({ key, value }: { key: string; value: boolean }) =>
      rows(supabase.from('payment_methods').update({ is_active: value }).eq('key', key).select()),
    'Forma de pagamento atualizada',
  );
  const saveUnit = useAction(
    (v: { name: string; timezone: string }) => rows(supabase.from('business_units').update(v).eq('id', unit.id).select()),
    'Unidade atualizada. Entre de novo para ver o nome no menu.',
  );
  const resolve = useAction(
    ({ done, text }: { done: boolean; text: string }) =>
      rpc('resolve_data_request', { p_request: resolving!.id, p_done: done, p_resolution: text }),
    'Solicitação encerrada',
  );
  const [u, setU] = useState({ name: unit.name, timezone: unit.timezone });
  return (
    <>
      <PageHeader title="Configurações" />
      {can('privacy.manage') ? (
        <Tabs
          value={tab}
          onChange={(t) => setParams(t === 'lgpd' ? { aba: 'lgpd' } : {})}
          options={[
            { value: 'general', label: 'Geral' },
            { value: 'lgpd', label: 'Solicitações LGPD' },
          ]}
        />
      ) : null}
      {tab === 'general' ? (
        <div className="grid items-start gap-4 lg:grid-cols-2">
          <Card title="Unidade">
            <form className="flex flex-col gap-4" onSubmit={(e) => (e.preventDefault(), saveUnit.mutate(u))}>
              <Input label="Nome" value={u.name} onChange={(e) => setU({ ...u, name: e.target.value })} />
              <Select label="Fuso horário" value={u.timezone} onChange={(e) => setU({ ...u, timezone: e.target.value })}>
                {[
                  'America/Cuiaba',
                  'America/Sao_Paulo',
                  'America/Manaus',
                  'America/Rio_Branco',
                  'America/Belem',
                  'America/Fortaleza',
                  'America/Noronha',
                ].map((z) => (
                  <option key={z}>{z}</option>
                ))}
              </Select>
              <Button type="submit" loading={saveUnit.isPending} disabled={u.name.trim().length < 2}>
                Salvar unidade
              </Button>
            </form>
          </Card>
          <Card title="Regras de operação">
            <div className="flex flex-col gap-4">
              {settings.data?.map((s) =>
                typeof s.value === 'boolean' ? (
                  <Toggle
                    key={s.key}
                    label={s.label}
                    hint={
                      s.key === 'require_mfa_privileged'
                        ? 'Só ligue depois de cadastrar o segundo fator: a tela de cadastro ainda não existe.'
                        : undefined
                    }
                    disabled={s.key === 'require_mfa_privileged' && !s.value}
                    checked={s.value}
                    onChange={(v) => set.mutate({ key: s.key, value: v })}
                  />
                ) : (
                  <Input
                    key={`${s.key}${s.value}`}
                    label={s.label}
                    inputMode="numeric"
                    defaultValue={s.value}
                    hint="Pressione Enter para salvar."
                    onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
                    onBlur={(e) => {
                      const v = Number(e.target.value);
                      if (v >= 1 && v <= 10_080 && v !== s.value) set.mutate({ key: s.key, value: v });
                    }}
                  />
                ),
              )}
            </div>
          </Card>
          <BusinessHours />
          <Card title="Formas de pagamento">
            {methods.data?.map((m) => (
              <Toggle
                key={m.key}
                label={m.label}
                checked={m.is_active}
                onChange={(v) => method.mutate({ key: m.key, value: v })}
              />
            ))}
          </Card>
        </div>
      ) : (
        <Table
          query={requests}
          onRow={(r) => r.status === 'open' && setResolving(r)}
          empty={<Empty icon={ShieldCheck} title="Nenhuma solicitação" text="Pedidos feitos pelo aplicativo aparecem aqui." />}
          columns={[
            { header: 'Cliente', cell: (r) => <Two title={r.customers?.full_name} sub={format.dateTime(r.created_at)} /> },
            { header: 'Pedido', cell: (r) => <Two title={requestKinds[r.kind]} sub={r.details} /> },
            {
              header: 'Situação',
              align: 'right',
              cell: (r) => (
                <Badge tone={r.status === 'open' ? 'warn' : r.status === 'done' ? 'ok' : 'muted'}>
                  {r.status === 'open' ? 'Aberta' : r.status === 'done' ? 'Atendida' : 'Recusada'}
                </Badge>
              ),
            },
          ]}
        />
      )}
      <ReasonDialog
        open={resolving !== null}
        onClose={() => setResolving(null)}
        title="Encerrar solicitação"
        description="Faça a exportação, correção ou anonimização na página do cliente antes de encerrar."
        action="Marcar como atendida"
        loading={resolve.isPending}
        onConfirm={(text) => resolve.mutate({ done: true, text }, { onSuccess: () => setResolving(null) })}
      >
        {resolving ? (
          <a className="font-semibold text-accent underline underline-offset-4" href={`/clientes/${resolving.customer_id}`}>
            Abrir página do cliente
          </a>
        ) : null}
      </ReasonDialog>
    </>
  );
}

const operations: Record<string, string> = {
  create: 'Criou',
  update: 'Alterou',
  price_change: 'Alterou preço',
  points_rule_change: 'Alterou regra de pontos',
  points_adjustment: 'Ajustou pontos',
  sale_cancel: 'Cancelou venda',
  sale_refund: 'Estornou venda',
  discount: 'Concedeu desconto',
  redemption_complete: 'Entregou resgate',
  redemption_cancel: 'Cancelou resgate',
  stock_adjustment: 'Ajustou estoque',
  stock_internal_use: 'Consumo interno',
  stock_loss: 'Registrou perda',
  stock_damage: 'Registrou avaria',
  stock_return: 'Registrou devolução',
  stock_supplier_return: 'Devolveu ao fornecedor',
  inventory_count: 'Concluiu inventário',
  permissions_change: 'Alterou acesso',
  role_permissions_change: 'Alterou perfil',
  block: 'Bloqueou',
  unblock: 'Reativou',
  verify: 'Verificou cadastro',
  phone_change: 'Trocou telefone',
  reveal_cpf: 'Consultou CPF',
  data_export: 'Exportou dados',
  anonymize: 'Anonimizou',
  cash_open: 'Abriu caixa',
  cash_close: 'Fechou caixa',
  cash_supply: 'Suprimento',
  cash_withdrawal: 'Sangria',
};
const entities: Record<string, string> = {
  customers: 'Cliente',
  services: 'Serviço',
  products: 'Produto',
  rewards: 'Recompensa',
  loyalty_rules: 'Campanha',
  loyalty_wallets: 'Carteira',
  sales: 'Venda',
  redemptions: 'Resgate',
  inventory_counts: 'Inventário',
  staff_members: 'Funcionário',
  roles: 'Perfil',
  cash_sessions: 'Caixa',
  app_settings: 'Configuração',
};
const text = (v: unknown) => (v === null || v === undefined ? '—' : typeof v === 'object' ? JSON.stringify(v) : String(v));
export function Audit() {
  const [p, setP] = useState(0);
  const [open, setOpen] = useState<Row | null>(null);
  const list = usePage(['audit', p], () =>
    supabase
      .from('audit_logs')
      .select('*,staff_members(full_name)', { count: 'exact' })
      .order('id', { ascending: false })
      .range(p * 25, p * 25 + 24),
  );
  const keys = open
    ? [...new Set([...Object.keys(open.before_state ?? {}), ...Object.keys(open.after_state ?? {})])].filter(
        (k) => !open.before_state || text(open.before_state[k]) !== text(open.after_state?.[k]),
      )
    : [];
  return (
    <>
      <PageHeader title="Auditoria" />
      <Table
        query={{ ...list, data: list.data?.rows }}
        onRow={setOpen}
        paging={{ page: p, size: 25, total: list.data?.total ?? 0, onPage: setP }}
        empty={<Empty icon={ClipboardList} title="Nenhum registro" />}
        columns={[
          {
            header: 'Operação',
            cell: (a) => <Two title={operations[a.operation] ?? a.operation} sub={entities[a.entity] ?? a.entity} />,
          },
          { header: 'Responsável', cell: (a) => a.staff_members?.full_name ?? 'Sistema' },
          { header: 'Justificativa', hide: 'lg', cell: (a) => <span className="text-muted">{a.reason ?? '—'}</span> },
          { header: 'Quando', align: 'right', cell: (a) => format.dateTime(a.created_at) },
        ]}
      />
      <Dialog
        side
        open={open !== null}
        onClose={() => setOpen(null)}
        title={open ? (operations[open.operation] ?? open.operation) : ''}
        description={open ? `${open.staff_members?.full_name ?? 'Sistema'}, ${format.dateTime(open.created_at)}` : ''}
      >
        {open ? (
          <div className="flex flex-col gap-5">
            {open.reason ? <p>{open.reason}</p> : null}
            {keys.length ? (
              <table className="w-full text-[13px]">
                <thead>
                  <tr className="border-b text-left text-muted">
                    <th className="py-2">Campo</th>
                    <th>Antes</th>
                    <th>Depois</th>
                  </tr>
                </thead>
                <tbody>
                  {keys.map((k) => (
                    <tr key={k} className="border-b align-top">
                      <td className="py-2 pr-3 font-semibold">{k}</td>
                      <td className="pr-3 break-all text-muted">{text(open.before_state?.[k])}</td>
                      <td className="break-all">{text(open.after_state?.[k])}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : null}
            <p className="text-[13px] break-all text-muted">Correlação: {open.correlation_id}</p>
          </div>
        ) : null}
      </Dialog>
    </>
  );
}
