import { format } from '@barbershop/shared';
import {
  ArrowLeftRight,
  Banknote,
  Bell,
  Boxes,
  ChartColumn,
  ClipboardCheck,
  ClipboardList,
  Gift,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Percent,
  Receipt,
  Scissors,
  Search,
  Settings,
  ShoppingBag,
  SprayCan,
  Sun,
  Tags,
  TicketCheck,
  Truck,
  UserCog,
  UsersRound,
  type LucideIcon,
} from 'lucide-react';
import { DropdownMenu as M } from 'radix-ui';
import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import { Mark } from './Mark';
import { rpc, supabase, useAction, useRows, useRpc } from './lib/api';
import { useAuth, useStaff } from './lib/auth';
import { applyTheme, initialTheme } from './lib/theme';
import { Badge, cx, Dialog, Empty, IconButton, SearchBox, useDebounced } from './ui';

type Item = { to: string; label: string; icon: LucideIcon; permission: string };
export const nav: { title: string; items: Item[] }[] = [
  { title: '', items: [{ to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard, permission: 'dashboard.view' }] },
  {
    title: 'Balcão',
    items: [
      { to: '/pdv', label: 'Nova venda', icon: ShoppingBag, permission: 'sales.create' },
      { to: '/resgates', label: 'Resgates', icon: TicketCheck, permission: 'redemptions.validate' },
      { to: '/clientes', label: 'Clientes', icon: UsersRound, permission: 'customers.view' },
      { to: '/vendas', label: 'Vendas', icon: Receipt, permission: 'sales.view' },
      { to: '/caixa', label: 'Caixa', icon: Banknote, permission: 'cash.view' },
    ],
  },
  {
    title: 'Catálogo',
    items: [
      { to: '/servicos', label: 'Serviços', icon: Scissors, permission: 'catalog.manage' },
      { to: '/produtos', label: 'Produtos', icon: SprayCan, permission: 'catalog.manage' },
      { to: '/categorias', label: 'Categorias', icon: Tags, permission: 'catalog.manage' },
      { to: '/recompensas', label: 'Recompensas', icon: Gift, permission: 'loyalty.manage' },
      { to: '/fidelidade', label: 'Fidelidade', icon: Percent, permission: 'loyalty.manage' },
    ],
  },
  {
    title: 'Estoque',
    items: [
      { to: '/estoque', label: 'Estoque', icon: Boxes, permission: 'inventory.view' },
      { to: '/compras', label: 'Entradas', icon: ArrowLeftRight, permission: 'inventory.view' },
      { to: '/inventario', label: 'Inventário', icon: ClipboardCheck, permission: 'inventory.adjust' },
      { to: '/fornecedores', label: 'Fornecedores', icon: Truck, permission: 'inventory.view' },
    ],
  },
  {
    title: 'Gestão',
    items: [
      { to: '/relatorios', label: 'Relatórios', icon: ChartColumn, permission: 'reports.view' },
      { to: '/funcionarios', label: 'Funcionários', icon: UserCog, permission: 'staff.manage' },
      { to: '/auditoria', label: 'Auditoria', icon: ClipboardList, permission: 'audit.view' },
      { to: '/configuracoes', label: 'Configurações', icon: Settings, permission: 'settings.manage' },
    ],
  },
];

function Nav({ compact, onNavigate }: { compact?: boolean; onNavigate?: () => void }) {
  const { can } = useAuth();
  return (
    <nav aria-label="Principal" className="flex flex-1 flex-col gap-4 overflow-y-auto px-3 pb-4">
      {nav.map((g) => {
        const items = g.items.filter((i) => can(i.permission));
        if (!items.length) return null;
        return (
          <div key={g.title}>
            {g.title && !compact ? <p className="mb-1 px-3 text-xs font-semibold text-muted">{g.title}</p> : null}
            {items.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                onClick={onNavigate}
                title={compact ? label : undefined}
                aria-label={label}
                className={({ isActive }) =>
                  cx(
                    'flex h-9 items-center gap-3 rounded-[10px] px-3 font-medium transition',
                    compact && 'justify-center px-0',
                    isActive ? 'bg-elevated text-ink [&>svg]:text-gold' : 'text-muted hover:text-ink',
                  )
                }
              >
                <Icon className="size-[18px] shrink-0" strokeWidth={1.9} />
                {compact ? null : label}
              </NavLink>
            ))}
          </div>
        );
      })}
    </nav>
  );
}

function GlobalSearch({ onClose }: { onClose: () => void }) {
  const [q, setQ] = useState('');
  const term = useDebounced(q);
  const { can } = useAuth();
  const navigate = useNavigate();
  const people = useRpc<{ id: string; full_name: string; cpf_masked: string }[]>(
    'search_customers',
    { p_query: term, p_limit: 6 },
    { enabled: term.length > 1 && can('customers.view') },
  );
  const pages = nav.flatMap((g) => g.items).filter((i) => can(i.permission) && i.label.toLowerCase().includes(q.toLowerCase()));
  const go = (to: string) => (onClose(), void navigate(to));
  const row = 'flex h-11 w-full items-center justify-between rounded-[10px] px-3 text-left font-medium hover:bg-elevated';
  return (
    <div className="flex flex-col gap-3">
      <SearchBox autoFocus value={q} onChange={setQ} placeholder="Nome, CPF, telefone ou página" />
      <div>
        {term.length > 1
          ? people.data?.map((c) => (
              <button key={c.id} type="button" className={row} onClick={() => go(`/clientes/${c.id}`)}>
                <span>{c.full_name}</span>
                <span className="text-muted">{c.cpf_masked}</span>
              </button>
            ))
          : null}
        {pages.slice(0, term ? 5 : 8).map((p) => (
          <button key={p.to} type="button" className={row} onClick={() => go(p.to)}>
            <span className="flex items-center gap-3">
              <p.icon className="size-4 text-muted" />
              {p.label}
            </span>
          </button>
        ))}
        {term.length > 1 && !people.data?.length && !pages.length ? (
          <p className="p-3 text-muted">Nada encontrado para “{term}”.</p>
        ) : null}
      </div>
    </div>
  );
}

const targets: Record<string, string> = {
  low_stock: '/estoque',
  redemption_pending: '/resgates',
  inventory_divergence: '/inventario',
  signup: '/clientes?situacao=pending',
  data_request: '/configuracoes?aba=lgpd',
};
function Notifications() {
  const list = useRows(['notifications'], () =>
    supabase.from('notifications').select('*').order('created_at', { ascending: false }).limit(20),
  );
  const read = useAction(() => rpc('mark_notifications_read'));
  const navigate = useNavigate();
  const unread = list.data?.filter((n) => !n.read_at).length ?? 0;
  return (
    <M.Root onOpenChange={(o) => !o && unread > 0 && read.mutate()}>
      <M.Trigger asChild>
        <IconButton
          label={unread ? `Notificações, ${unread} novas` : 'Notificações'}
          icon={Bell}
          className={unread ? 'after:absolute after:top-2.5 after:right-2.5 after:size-2 after:rounded-full after:bg-gold' : ''}
        />
      </M.Trigger>
      <M.Portal>
        <M.Content
          align="end"
          sideOffset={6}
          className="anim-rise z-50 max-h-[70vh] w-80 overflow-y-auto rounded-[14px] border bg-surface p-1.5 shadow-2xl"
        >
          {list.data?.length ? (
            list.data.map((n) => (
              <M.Item
                key={n.id}
                onSelect={() => void navigate(targets[n.kind] ?? '/')}
                className="flex cursor-pointer gap-3 rounded-[10px] p-3 outline-none data-highlighted:bg-elevated"
              >
                <span className={cx('mt-1.5 size-2 shrink-0 rounded-full', !n.read_at && 'bg-gold')} />
                <span>
                  <b className="block font-semibold">{n.title}</b>
                  <span className="text-[13px] text-muted">
                    {n.body} {format.dateTime(n.created_at)}
                  </span>
                </span>
              </M.Item>
            ))
          ) : (
            <Empty icon={Bell} title="Tudo em dia" />
          )}
        </M.Content>
      </M.Portal>
    </M.Root>
  );
}

const roleNames: Record<string, string> = {
  admin: 'Administrador',
  manager: 'Gerente',
  barber: 'Barbeiro',
  attendant: 'Atendente',
};
export function Shell() {
  const staff = useStaff();
  const { can } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [compact, setCompact] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const [search, setSearch] = useState(false);
  const [theme, setTheme] = useState(initialTheme);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearch(true);
      }
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, []);
  const item = 'flex h-10 cursor-pointer items-center gap-3 rounded-[10px] px-3 outline-none data-highlighted:bg-elevated';
  return (
    <div className="flex min-h-dvh">
      <a
        href="#conteudo"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-gold focus:px-4 focus:py-2 focus:text-on-gold"
      >
        Ir para o conteúdo
      </a>
      <aside
        className={cx(
          'sticky top-0 hidden h-dvh shrink-0 flex-col border-r transition-[width] md:flex',
          compact ? 'w-[68px]' : 'w-60',
        )}
      >
        <div className={cx('flex h-16 items-center gap-3', compact ? 'justify-center' : 'px-6')}>
          <Mark className="h-5 shrink-0" />
          {compact ? null : <span className="font-extrabold tracking-tight">{staff.unit.name}</span>}
        </div>
        <Nav compact={compact} />
        <div className={cx('border-t p-3', compact && 'flex justify-center')}>
          <IconButton
            label={compact ? 'Expandir menu' : 'Recolher menu'}
            icon={compact ? PanelLeftOpen : PanelLeftClose}
            onClick={() => setCompact(!compact)}
          />
        </div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="sticky top-0 z-30 flex h-16 items-center gap-1 border-b bg-bg px-3 md:px-6">
          <IconButton label="Abrir menu" icon={Menu} className="md:hidden" onClick={() => setDrawer(true)} />
          <button
            type="button"
            onClick={() => setSearch(true)}
            className="flex h-10 min-w-0 flex-1 items-center gap-2 rounded-[10px] px-3 text-muted transition hover:bg-elevated sm:max-w-xs md:-ml-3"
          >
            <Search className="size-4 shrink-0" />
            <span className="truncate">Buscar</span>
            <kbd className="ml-auto hidden rounded border border-line-strong px-1.5 font-sans text-xs lg:block">Ctrl K</kbd>
          </button>
          <div className="ml-auto flex items-center gap-1">
            <IconButton
              label={theme === 'dark' ? 'Usar tema claro' : 'Usar tema escuro'}
              icon={theme === 'dark' ? Sun : Moon}
              onClick={() => {
                const next = theme === 'dark' ? 'light' : 'dark';
                applyTheme(next);
                setTheme(next);
              }}
            />
            <Notifications />
            <M.Root>
              <M.Trigger
                className="ml-1 flex h-10 items-center gap-2.5 rounded-[10px] pr-2 pl-1 transition hover:bg-elevated"
                aria-label="Minha conta"
              >
                <span className="grid size-8 place-items-center rounded-full border border-line-strong bg-elevated text-xs font-extrabold text-gold">
                  {format.initials(staff.full_name)}
                </span>
                <span className="hidden text-left leading-tight lg:block">
                  <b className="block text-[13px] font-semibold">{staff.full_name}</b>
                  <span className="text-xs text-muted">{staff.roles.map((r) => roleNames[r]).join(', ')}</span>
                </span>
              </M.Trigger>
              <M.Portal>
                <M.Content
                  align="end"
                  sideOffset={6}
                  className="anim-rise z-50 w-56 rounded-[14px] border bg-surface p-1.5 shadow-2xl"
                >
                  <div className="px-3 py-2">
                    <Badge tone="gold">{staff.unit.name}</Badge>
                    <p className="mt-1.5 truncate text-[13px] text-muted">{staff.email}</p>
                  </div>
                  {can('settings.manage') ? (
                    <M.Item className={item} onSelect={() => void navigate('/configuracoes')}>
                      <Settings className="size-4" />
                      Configurações
                    </M.Item>
                  ) : null}
                  <M.Item className={item} onSelect={() => void supabase.auth.signOut()}>
                    <LogOut className="size-4" />
                    Sair
                  </M.Item>
                </M.Content>
              </M.Portal>
            </M.Root>
          </div>
        </div>
        <main id="conteudo" key={pathname} className="anim-fade mx-auto w-full max-w-[1320px] flex-1 px-4 py-6 md:px-8">
          <Outlet />
        </main>
      </div>
      <Dialog open={drawer} onClose={() => setDrawer(false)} title={staff.unit.name} side>
        <div className="-mx-6">
          <Nav onNavigate={() => setDrawer(false)} />
        </div>
      </Dialog>
      <Dialog open={search} onClose={() => setSearch(false)} title="Buscar">
        <GlobalSearch onClose={() => setSearch(false)} />
      </Dialog>
    </div>
  );
}
