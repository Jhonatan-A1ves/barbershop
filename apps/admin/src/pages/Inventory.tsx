import { format } from '@barbershop/shared';
import { ArrowLeftRight, Boxes, ClipboardCheck, Plus, Trash2, Truck } from 'lucide-react';
import { useState } from 'react';
import { rpc, saveRow, supabase, useAction, usePage, useRows, type Row } from '~/lib/api';
import { useAuth, useStaff } from '~/lib/auth';
import {
  Badge,
  Button,
  Card,
  cx,
  Dialog,
  Empty,
  Fact,
  IconButton,
  Input,
  PageHeader,
  SearchBox,
  Select,
  Table,
  Tabs,
  Textarea,
  Two,
} from '~/ui';
import { EntityForm } from '~/ui/EntityForm';

const kinds: Record<string, string> = {
  purchase: 'Entrada',
  sale: 'Venda',
  redemption: 'Resgate',
  internal_use: 'Consumo interno',
  loss: 'Perda',
  damage: 'Avaria',
  return: 'Devolução de cliente',
  supplier_return: 'Devolução ao fornecedor',
  adjustment: 'Ajuste',
  count: 'Inventário',
  reserve: 'Reserva',
  release: 'Liberação de reserva',
};
const manual = ['internal_use', 'loss', 'damage', 'return', 'supplier_return', 'adjustment'];
const level = (p: Row) =>
  (p.stock_levels as Row[]).reduce<{ hand: number; reserved: number }>(
    (a, l) => ({ hand: a.hand + l.on_hand, reserved: a.reserved + l.reserved }),
    { hand: 0, reserved: 0 },
  );
const useStock = () =>
  useRows(['products', 'stock'], () =>
    supabase
      .from('products')
      .select('id,name,sku,min_stock,cost_cents,unit_of_measure,track_lots,stock_levels(on_hand,reserved)')
      .eq('is_active', true)
      .order('name'),
  );

export function Stock() {
  const { can } = useAuth();
  const [tab, setTab] = useState<'levels' | 'moves'>('levels');
  const [q, setQ] = useState('');
  const [p, setP] = useState(0);
  const [moving, setMoving] = useState<Row | null>(null);
  const [form, setForm] = useState({ kind: 'internal_use', quantity: '', reason: '' });
  const [key, setKey] = useState(() => crypto.randomUUID());
  const stock = useStock();
  const moves = usePage(['movements', p], () =>
    supabase
      .from('inventory_movements')
      .select('*,products(name),staff_members(full_name)', { count: 'exact' })
      .order('seq', { ascending: false })
      .range(p * 25, p * 25 + 24),
  );
  const move = useAction(
    () =>
      rpc('move_stock', {
        p_product: moving!.id,
        p_kind: form.kind,
        p_quantity: Number(form.quantity),
        p_reason: form.reason,
        p_key: key,
      }),
    'Movimentação registrada',
  );
  const all = stock.data ?? [];
  const low = all.filter((x) => {
    const l = level(x);
    return l.hand - l.reserved <= x.min_stock;
  }).length;
  const valid =
    /^-?\d+$/.test(form.quantity) && Number(form.quantity) !== 0 && (form.kind === 'adjustment' || Number(form.quantity) > 0);
  return (
    <>
      <PageHeader title="Estoque">
        <SearchBox value={q} onChange={setQ} placeholder="Produto ou SKU" />
      </PageHeader>
      <Card className="mb-5">
        <dl className="grid grid-cols-2 gap-5 sm:grid-cols-4">
          <Fact label="Produtos ativos" value={all.length} />
          <Fact label="Valor em estoque" value={format.money(all.reduce((n, x) => n + level(x).hand * x.cost_cents, 0))} />
          <Fact label="Reservados para resgate" value={all.reduce((n, x) => n + level(x).reserved, 0)} />
          <Fact label="Para repor" tone={low ? 'bad' : undefined} value={low} />
        </dl>
      </Card>
      <Tabs
        value={tab}
        onChange={setTab}
        options={[
          { value: 'levels', label: 'Saldos' },
          { value: 'moves', label: 'Movimentações' },
        ]}
      />
      {tab === 'levels' ? (
        <Table
          query={{
            ...stock,
            data: stock.data?.filter((x) => `${x.name} ${x.sku}`.toLowerCase().includes(q.trim().toLowerCase())),
          }}
          onRow={can('inventory.adjust') ? setMoving : undefined}
          empty={<Empty icon={Boxes} title="Nenhum produto" />}
          columns={[
            { header: 'Produto', cell: (x) => <Two title={x.name} sub={x.sku} /> },
            { header: 'Físico', align: 'right', hide: 'sm', cell: (x) => level(x).hand },
            { header: 'Reservado', align: 'right', hide: 'sm', cell: (x) => level(x).reserved },
            {
              header: 'Disponível',
              align: 'right',
              cell: (x) => {
                const l = level(x);
                return (
                  <b>
                    {l.hand - l.reserved} {x.unit_of_measure}
                  </b>
                );
              },
            },
            { header: 'Mínimo', align: 'right', hide: 'lg', cell: (x) => x.min_stock },
            {
              header: '',
              align: 'right',
              cell: (x) => {
                const l = level(x);
                const a = l.hand - l.reserved;
                return a <= x.min_stock ? <Badge tone={a === 0 ? 'bad' : 'warn'}>{a === 0 ? 'Zerado' : 'Repor'}</Badge> : null;
              },
            },
          ]}
        />
      ) : (
        <Table
          query={{ ...moves, data: moves.data?.rows }}
          paging={{ page: p, size: 25, total: moves.data?.total ?? 0, onPage: setP }}
          empty={<Empty icon={ArrowLeftRight} title="Sem movimentações" />}
          columns={[
            { header: 'Produto', cell: (m) => <Two title={m.products?.name} sub={m.reason} /> },
            { header: 'Tipo', cell: (m) => kinds[m.kind] },
            {
              header: 'Quando',
              hide: 'sm',
              cell: (m) => <Two title={format.dateTime(m.created_at)} sub={m.staff_members?.full_name ?? 'Aplicativo'} />,
            },
            {
              header: 'Quantidade',
              align: 'right',
              cell: (m) => (
                <b className={cx(m.quantity > 0 && 'text-ok', m.quantity === 0 && 'text-muted')}>
                  {m.quantity > 0 ? '+' : ''}
                  {m.quantity || `${m.reserved_delta > 0 ? '+' : ''}${m.reserved_delta} reserva`}
                </b>
              ),
            },
            { header: 'Saldo', align: 'right', hide: 'sm', cell: (m) => m.on_hand_after },
          ]}
        />
      )}
      <Dialog
        open={moving !== null}
        onClose={() => setMoving(null)}
        title={moving?.name ?? ''}
        description={moving ? `${level(moving).hand} em estoque, ${level(moving).reserved} reservados.` : ''}
      >
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => (
            e.preventDefault(),
            move.mutate(undefined, {
              onSuccess: () => (
                setMoving(null),
                setForm({ kind: 'internal_use', quantity: '', reason: '' }),
                setKey(crypto.randomUUID())
              ),
            })
          )}
        >
          <Select label="Tipo de movimentação" value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })}>
            {manual.map((k) => (
              <option key={k} value={k}>
                {kinds[k]}
              </option>
            ))}
          </Select>
          <Input
            label="Quantidade"
            inputMode="numeric"
            value={form.quantity}
            onChange={(e) => setForm({ ...form, quantity: e.target.value.trim() })}
            hint={
              form.kind === 'adjustment'
                ? 'Use o sinal de menos para retirar.'
                : form.kind === 'return'
                  ? 'Soma ao estoque.'
                  : 'Sai do estoque.'
            }
          />
          <Textarea label="Motivo" value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} />
          <Button type="submit" kind="primary" loading={move.isPending} disabled={!valid || form.reason.trim().length < 5}>
            Registrar movimentação
          </Button>
        </form>
      </Dialog>
    </>
  );
}

type Item = { product_id: string; quantity: string; cost: string; lot: string; expires: string };
const blank: Item = { product_id: '', quantity: '', cost: '', lot: '', expires: '' };
export function Purchases() {
  const { can } = useAuth();
  const [open, setOpen] = useState(false);
  const [supplier, setSupplier] = useState('');
  const [doc, setDoc] = useState('');
  const [items, setItems] = useState<Item[]>([blank]);
  const [key, setKey] = useState(() => crypto.randomUUID());
  const [p, setP] = useState(0);
  const stock = useStock();
  const suppliers = useRows(['suppliers', 'options'], () =>
    supabase.from('suppliers').select('id,name').eq('is_active', true).order('name'),
  );
  const list = usePage(['purchases', p], () =>
    supabase
      .from('purchase_orders')
      .select('*,suppliers(name),staff_members(full_name),purchase_order_items(id,quantity,products(name))', { count: 'exact' })
      .order('received_at', { ascending: false })
      .range(p * 20, p * 20 + 19),
  );
  const lots = (id: string) => Boolean(stock.data?.find((x) => x.id === id)?.track_lots);
  const ok = (i: Item) =>
    i.product_id &&
    /^[1-9]\d*$/.test(i.quantity) &&
    format.parseMoney(i.cost) !== null &&
    (!lots(i.product_id) || (i.lot && i.expires));
  const set = (n: number, v: Partial<Item>) => setItems((xs) => xs.map((x, i) => (i === n ? { ...x, ...v } : x)));
  const total = items.reduce((n, i) => n + (ok(i) ? Number(i.quantity) * format.parseMoney(i.cost)! : 0), 0);
  const save = useAction(
    () =>
      rpc('receive_purchase', {
        p_supplier: supplier || null,
        p_document: doc,
        p_key: key,
        p_items: items.map((i) => ({
          product_id: i.product_id,
          quantity: Number(i.quantity),
          unit_cost_cents: format.parseMoney(i.cost),
          lot_code: i.lot || null,
          expires_on: i.expires || null,
        })),
      }),
    'Entrada registrada',
  );
  return (
    <>
      <PageHeader title="Entradas de mercadoria">
        {can('inventory.purchase') ? (
          <Button kind="primary" icon={Plus} onClick={() => setOpen(true)}>
            Registrar entrada
          </Button>
        ) : null}
      </PageHeader>
      <Table
        query={{ ...list, data: list.data?.rows }}
        paging={{ page: p, size: 20, total: list.data?.total ?? 0, onPage: setP }}
        empty={<Empty icon={Truck} title="Nenhuma entrada" text="Registre as compras para formar o estoque." />}
        columns={[
          {
            header: 'Entrada',
            cell: (x) => (
              <Two title={`#${x.number}${x.document ? `, ${x.document}` : ''}`} sub={format.dateTime(x.received_at)} />
            ),
          },
          { header: 'Fornecedor', hide: 'sm', cell: (x) => x.suppliers?.name ?? '—' },
          {
            header: 'Itens',
            cell: (x) => (
              <span className="line-clamp-2 max-w-md text-muted">
                {x.purchase_order_items.map((i: Row) => `${i.quantity}× ${i.products?.name}`).join(', ')}
              </span>
            ),
          },
          { header: 'Total', align: 'right', cell: (x) => <b>{format.money(x.total_cents)}</b> },
        ]}
      />
      <Dialog wide open={open} onClose={() => setOpen(false)} title="Registrar entrada">
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => (
            e.preventDefault(),
            save.mutate(undefined, {
              onSuccess: () => (setOpen(false), setItems([blank]), setDoc(''), setSupplier(''), setKey(crypto.randomUUID())),
            })
          )}
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <Select label="Fornecedor" value={supplier} onChange={(e) => setSupplier(e.target.value)}>
              <option value="">Não informado</option>
              {suppliers.data?.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
            <Input label="Nota ou documento" value={doc} onChange={(e) => setDoc(e.target.value)} />
          </div>
          {items.map((it, n) => (
            <div
              key={n}
              className="grid grid-cols-[1fr_1fr_40px] items-end gap-2 border-t pt-4 sm:grid-cols-[2fr_90px_120px_40px]"
            >
              <Select
                label="Produto"
                className="col-span-3 sm:col-span-1"
                value={it.product_id}
                onChange={(e) => {
                  const x = stock.data?.find((s) => s.id === e.target.value);
                  set(n, { product_id: e.target.value, cost: x ? (x.cost_cents / 100).toFixed(2).replace('.', ',') : '' });
                }}
              >
                <option value="">Escolha</option>
                {stock.data?.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </Select>
              <Input
                label="Quantidade"
                inputMode="numeric"
                value={it.quantity}
                onChange={(e) => set(n, { quantity: e.target.value.trim() })}
              />
              <Input
                label="Custo un. (R$)"
                inputMode="decimal"
                value={it.cost}
                onChange={(e) => set(n, { cost: e.target.value })}
              />
              <IconButton
                label="Remover item"
                icon={Trash2}
                disabled={items.length === 1}
                onClick={() => setItems(items.filter((_, i) => i !== n))}
              />
              {lots(it.product_id) ? (
                <div className="col-span-full grid grid-cols-2 gap-2">
                  <Input label="Lote" value={it.lot} onChange={(e) => set(n, { lot: e.target.value })} />
                  <Input label="Validade" type="date" value={it.expires} onChange={(e) => set(n, { expires: e.target.value })} />
                </div>
              ) : null}
            </div>
          ))}
          <Button kind="ghost" icon={Plus} className="self-start" onClick={() => setItems([...items, blank])}>
            Adicionar produto
          </Button>
          <div className="flex items-center justify-between border-t pt-4">
            <span className="text-muted">
              Total <b className="ml-2 text-lg text-ink">{format.money(total)}</b>
            </span>
            <Button type="submit" kind="primary" loading={save.isPending} disabled={!items.every(ok)}>
              Confirmar entrada
            </Button>
          </div>
        </form>
      </Dialog>
    </>
  );
}

export function InventoryCount() {
  const [counts, setCounts] = useState<Record<string, string>>({});
  const [note, setNote] = useState('');
  const [key, setKey] = useState(() => crypto.randomUUID());
  const stock = useStock();
  const history = useRows(['counts'], () =>
    supabase
      .from('inventory_counts')
      .select('*,staff_members(full_name),inventory_count_items(product_id)')
      .order('created_at', { ascending: false })
      .limit(20),
  );
  const filled = Object.entries(counts).filter(([, v]) => /^\d+$/.test(v));
  const save = useAction(
    () =>
      rpc('close_inventory_count', {
        p_items: filled.map(([product_id, v]) => ({ product_id, counted: Number(v) })),
        p_note: note,
        p_key: key,
      }),
    'Inventário concluído',
  );
  return (
    <>
      <PageHeader title="Inventário físico">
        <Button
          kind="primary"
          disabled={!filled.length}
          loading={save.isPending}
          onClick={() => save.mutate(undefined, { onSuccess: () => (setCounts({}), setNote(''), setKey(crypto.randomUUID())) })}
        >
          {filled.length ? `Concluir contagem de ${filled.length}` : 'Concluir contagem'}
        </Button>
      </PageHeader>
      <p className="mb-5 max-w-2xl text-muted">
        Conte só o que quiser conferir e deixe o resto em branco. Diferenças viram lançamentos de ajuste, com o seu nome.
      </p>
      <Table
        query={stock}
        empty={<Empty icon={Boxes} title="Nenhum produto" />}
        columns={[
          { header: 'Produto', cell: (x) => <Two title={x.name} sub={x.sku} /> },
          { header: 'No sistema', align: 'right', cell: (x) => level(x).hand },
          {
            header: 'Contado',
            align: 'right',
            cell: (x) => (
              <input
                aria-label={`Quantidade contada de ${x.name}`}
                inputMode="numeric"
                value={counts[x.id] ?? ''}
                onChange={(e) => setCounts({ ...counts, [x.id]: e.target.value.replace(/\D/g, '') })}
                className="h-10 w-20 rounded-[10px] border border-line-strong bg-bg px-3 text-right font-bold focus:border-gold focus:outline-none"
              />
            ),
          },
          {
            header: 'Diferença',
            align: 'right',
            cell: (x) => {
              const v = counts[x.id];
              if (!v) return <span className="text-muted">—</span>;
              const d = Number(v) - level(x).hand;
              return (
                <b className={cx(d < 0 && 'text-bad', d > 0 && 'text-warn', d === 0 && 'text-ok')}>
                  {d > 0 ? '+' : ''}
                  {d === 0 ? 'Confere' : d}
                </b>
              );
            },
          },
        ]}
      />
      <Input className="mt-4 max-w-lg" label="Observação (opcional)" value={note} onChange={(e) => setNote(e.target.value)} />
      <h2 className="mt-8 mb-3 text-lg font-bold tracking-tight">Contagens anteriores</h2>
      <Table
        query={history}
        empty={<Empty icon={ClipboardCheck} title="Nenhuma contagem ainda" />}
        columns={[
          { header: 'Data', cell: (h) => <Two title={format.dateTime(h.created_at)} sub={h.staff_members?.full_name} /> },
          { header: 'Observação', hide: 'sm', cell: (h) => h.note ?? '—' },
          { header: 'Produtos', align: 'right', cell: (h) => h.inventory_count_items.length },
          {
            header: 'Divergências',
            align: 'right',
            cell: (h) => <b className={cx(h.divergent_items > 0 && 'text-warn')}>{h.divergent_items}</b>,
          },
        ]}
      />
    </>
  );
}

export function Suppliers() {
  const { unit } = useStaff();
  const { can } = useAuth();
  const [editing, setEditing] = useState<Row | null>(null);
  const list = useRows(['suppliers'], () => supabase.from('suppliers').select('*').order('name'));
  const save = useAction((v: Row) => saveRow('suppliers', editing!.id, { ...v, unit_id: unit.id }), 'Fornecedor salvo');
  const edit = can('inventory.purchase');
  return (
    <>
      <PageHeader title="Fornecedores">
        {edit ? (
          <Button kind="primary" icon={Plus} onClick={() => setEditing({ is_active: true })}>
            Novo fornecedor
          </Button>
        ) : null}
      </PageHeader>
      <Table
        query={list}
        onRow={edit ? setEditing : undefined}
        empty={<Empty icon={Truck} title="Nenhum fornecedor" />}
        columns={[
          { header: 'Fornecedor', cell: (s) => <Two title={s.name} sub={s.document} /> },
          { header: 'Contato', hide: 'sm', cell: (s) => <Two title={s.contact_name ?? '—'} sub={s.phone} /> },
          { header: 'E-mail', hide: 'lg', cell: (s) => s.email ?? '—' },
          {
            header: 'Situação',
            align: 'right',
            cell: (s) => <Badge tone={s.is_active ? 'ok' : 'muted'}>{s.is_active ? 'Ativo' : 'Inativo'}</Badge>,
          },
        ]}
      />
      <Dialog
        side
        open={editing !== null}
        onClose={() => setEditing(null)}
        title={editing?.id ? editing.name : 'Novo fornecedor'}
      >
        {editing ? (
          <EntityForm
            initial={editing}
            loading={save.isPending}
            onSubmit={(v) => save.mutate(v, { onSuccess: () => setEditing(null) })}
            fields={[
              { name: 'name', label: 'Nome', required: true },
              { name: 'document', label: 'CNPJ' },
              { name: 'contact_name', label: 'Contato', half: true },
              { name: 'phone', label: 'Telefone', half: true },
              { name: 'email', label: 'E-mail' },
              { name: 'notes', label: 'Observações' },
              { name: 'is_active', label: 'Fornecedor ativo', type: 'toggle' },
            ]}
          />
        ) : null}
      </Dialog>
    </>
  );
}
