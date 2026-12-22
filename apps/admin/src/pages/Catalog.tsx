import { format } from '@barbershop/shared';
import { Plus, Scissors, SprayCan, Tags } from 'lucide-react';
import { useState } from 'react';
import { saveRow, supabase, useAction, useRows, type Row } from '~/lib/api';
import { useAuth, useStaff } from '~/lib/auth';
import { Badge, Button, cx, Dialog, Empty, PageHeader, SearchBox, Table, Tabs, Two, type Column } from '~/ui';
import { EntityForm, type FieldDef } from '~/ui/EntityForm';

function Crud({
  title,
  singular,
  table,
  select,
  order = 'name',
  columns,
  fields,
  defaults,
  icon,
  filter,
}: {
  title: string;
  singular: string;
  table: string;
  select: string;
  order?: string;
  columns: Column<Row>[];
  fields: FieldDef[];
  defaults: Row;
  icon: typeof Plus;
  filter?: (r: Row) => boolean;
}) {
  const { unit } = useStaff();
  const [editing, setEditing] = useState<Row | null>(null);
  const [q, setQ] = useState('');
  const list = useRows([table, 'crud'], () => supabase.from(table).select(select).order(order));
  const save = useAction(
    (v: Row) => saveRow(table, editing!.id, editing!.id ? v : { ...v, unit_id: unit.id }),
    'Alterações salvas',
  );
  const data = list.data?.filter(
    (r) => (!filter || filter(r)) && `${r.name} ${r.sku ?? ''}`.toLowerCase().includes(q.trim().toLowerCase()),
  );
  return (
    <>
      <PageHeader title={title}>
        <SearchBox value={q} onChange={setQ} placeholder={`Buscar em ${title.toLowerCase()}`} />
        <Button kind="primary" icon={Plus} onClick={() => setEditing(defaults)}>
          {singular}
        </Button>
      </PageHeader>
      <Table
        query={{ ...list, data }}
        onRow={setEditing}
        columns={columns}
        empty={<Empty icon={icon} title={q ? 'Nada encontrado' : 'Nada cadastrado ainda'} />}
      />
      <Dialog side open={editing !== null} onClose={() => setEditing(null)} title={editing?.id ? editing.name : singular}>
        {editing ? (
          <EntityForm
            key={editing.id ?? 'new'}
            initial={editing}
            fields={fields}
            loading={save.isPending}
            onSubmit={(v) => save.mutate(v, { onSuccess: () => setEditing(null) })}
          />
        ) : null}
      </Dialog>
    </>
  );
}
const useOptions = (table: string, kind?: string) => {
  const r = useRows([table, 'options', kind], () => {
    const q = supabase.from(table).select('id,name').eq('is_active', true);
    return (kind ? q.eq('kind', kind) : q).order('name');
  });
  return r.data?.map((x) => ({ value: x.id as string, label: x.name as string })) ?? [];
};
const active = (r: Row) => <Badge tone={r.is_active ? 'ok' : 'muted'}>{r.is_active ? 'Ativo' : 'Inativo'}</Badge>;

export function Services() {
  const { can } = useAuth();
  const categories = useOptions('categories', 'service');
  return (
    <Crud
      title="Serviços"
      singular="Novo serviço"
      table="services"
      select="*,categories(name),rewards(points_cost,is_active)"
      icon={Scissors}
      defaults={{ duration_min: 30, points_earned: 0, is_active: true, price_cents: 0 }}
      columns={[
        {
          header: 'Serviço',
          cell: (r) => <Two title={r.name} sub={`${r.categories?.name ?? 'Sem categoria'}, ${r.duration_min} min`} />,
        },
        { header: 'Situação', hide: 'sm', cell: active },
        { header: 'Gera', align: 'right', hide: 'sm', cell: (r) => format.points(r.points_earned) },
        {
          header: 'Resgate',
          align: 'right',
          hide: 'lg',
          cell: (r) => {
            const x = r.rewards.find((w: Row) => w.is_active);
            return x ? format.points(x.points_cost) : '—';
          },
        },
        { header: 'Preço', align: 'right', cell: (r) => <b>{format.money(r.price_cents)}</b> },
      ]}
      fields={[
        { name: 'name', label: 'Nome', required: true },
        { name: 'description', label: 'Descrição', type: 'textarea' },
        { name: 'category_id', label: 'Categoria', type: 'select', options: categories },
        { name: 'price_cents', label: 'Preço (R$)', type: 'money', half: true, disabled: !can('catalog.price') },
        { name: 'duration_min', label: 'Duração (min)', type: 'int', min: 5, max: 600, half: true },
        {
          name: 'points_earned',
          label: 'Pontos gerados',
          type: 'int',
          disabled: !can('loyalty.manage'),
          hint: 'O custo para resgatar é definido em Recompensas.',
        },
        { name: 'is_haircut', label: 'Conta como corte de cabelo', type: 'toggle' },
        { name: 'is_active', label: 'Serviço ativo', type: 'toggle' },
      ]}
    />
  );
}
export function Products() {
  const { can } = useAuth();
  const categories = useOptions('categories', 'product');
  const suppliers = useOptions('suppliers');
  const stock = (r: Row) => (r.stock_levels as Row[]).reduce((n, l) => n + l.on_hand - l.reserved, 0);
  return (
    <Crud
      title="Produtos"
      singular="Novo produto"
      table="products"
      select="*,categories(name),stock_levels(on_hand,reserved),rewards(points_cost,is_active)"
      icon={SprayCan}
      defaults={{
        unit_of_measure: 'un',
        points_earned: 0,
        min_stock: 0,
        price_cents: 0,
        cost_cents: 0,
        is_active: true,
        is_sellable: true,
      }}
      columns={[
        { header: 'Produto', cell: (r) => <Two title={r.name} sub={`${r.sku}, ${r.categories?.name ?? 'sem categoria'}`} /> },
        {
          header: 'Situação',
          hide: 'sm',
          cell: (r) => (
            <span className="flex gap-1.5">
              {active(r)}
              {r.age_restricted ? <Badge tone="warn">18+</Badge> : null}
              {r.is_sellable ? null : <Badge>Uso interno</Badge>}
            </span>
          ),
        },
        {
          header: 'Disponível',
          align: 'right',
          cell: (r) => <b className={cx(stock(r) <= r.min_stock && 'text-warn')}>{stock(r)}</b>,
        },
        {
          header: 'Resgate',
          align: 'right',
          hide: 'lg',
          cell: (r) => {
            const x = r.rewards.find((w: Row) => w.is_active);
            return x ? format.points(x.points_cost) : '—';
          },
        },
        { header: 'Preço', align: 'right', cell: (r) => <b>{format.money(r.price_cents)}</b> },
      ]}
      fields={[
        { name: 'name', label: 'Nome', required: true },
        { name: 'description', label: 'Descrição', type: 'textarea' },
        { name: 'image_path', label: 'Foto', type: 'image' },
        { name: 'sku', label: 'SKU', required: true, half: true },
        { name: 'barcode', label: 'Código de barras', half: true },
        { name: 'category_id', label: 'Categoria', type: 'select', options: categories, half: true },
        { name: 'supplier_id', label: 'Fornecedor', type: 'select', options: suppliers, half: true },
        { name: 'price_cents', label: 'Preço de venda (R$)', type: 'money', half: true, disabled: !can('catalog.price') },
        { name: 'cost_cents', label: 'Custo (R$)', type: 'money', half: true, hint: 'Atualizado a cada entrada.' },
        {
          name: 'unit_of_measure',
          label: 'Unidade',
          required: true,
          half: true,
          type: 'select',
          options: ['un', 'cx', 'pct', 'ml', 'g'].map((v) => ({ value: v, label: v })),
        },
        { name: 'min_stock', label: 'Estoque mínimo', type: 'int', half: true },
        {
          name: 'points_earned',
          label: 'Pontos gerados na venda',
          type: 'int',
          disabled: !can('loyalty.manage'),
          hint: 'O estoque muda por entradas e movimentações, não aqui.',
        },
        { name: 'is_sellable', label: 'Disponível para venda', type: 'toggle' },
        { name: 'age_restricted', label: 'Somente maiores de 18 anos', type: 'toggle' },
        { name: 'track_lots', label: 'Exigir lote e validade nas entradas', type: 'toggle' },
        { name: 'is_active', label: 'Produto ativo', type: 'toggle' },
      ]}
    />
  );
}
export function Categories() {
  const [kind, setKind] = useState<'product' | 'service'>('product');
  return (
    <>
      <Tabs
        value={kind}
        onChange={setKind}
        options={[
          { value: 'product', label: 'De produtos' },
          { value: 'service', label: 'De serviços' },
        ]}
      />
      <Crud
        key={kind}
        title="Categorias"
        singular="Nova categoria"
        table="categories"
        select="*"
        icon={Tags}
        filter={(r) => r.kind === kind}
        defaults={{ kind, is_active: true }}
        columns={[
          { header: 'Nome', cell: (r) => <b className="font-semibold">{r.name}</b> },
          { header: 'Situação', align: 'right', cell: active },
        ]}
        fields={[
          { name: 'name', label: 'Nome', required: true },
          {
            name: 'kind',
            label: 'Usada em',
            type: 'select',
            required: true,
            options: [
              { value: 'product', label: 'Produtos' },
              { value: 'service', label: 'Serviços' },
            ],
          },
          { name: 'is_active', label: 'Categoria ativa', type: 'toggle' },
        ]}
      />
    </>
  );
}
