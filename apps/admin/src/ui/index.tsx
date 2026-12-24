import { format } from '@barbershop/shared';
import { flexRender, getCoreRowModel, useReactTable, type ColumnDef } from '@tanstack/react-table';
import { ChevronLeft, ChevronRight, CircleAlert, LoaderCircle, Search, X, type LucideIcon } from 'lucide-react';
import { Dialog as D, Switch as S } from 'radix-ui';
import {
  useEffect,
  useId,
  useState,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react';
import type { Row } from '~/lib/api';

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');

const buttonKinds = {
  primary: 'bg-accent text-on-accent hover:brightness-110',
  secondary: 'border border-line-strong hover:bg-elevated',
  ghost: 'text-muted hover:text-ink hover:bg-elevated',
  danger: 'border border-line-strong text-bad hover:bg-elevated',
};
export function Button({
  kind = 'secondary',
  loading,
  icon: Icon,
  children,
  className,
  disabled,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { kind?: keyof typeof buttonKinds; loading?: boolean; icon?: LucideIcon }) {
  return (
    <button
      type="button"
      disabled={disabled || loading}
      className={cx(
        'inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-md px-4 font-semibold whitespace-nowrap transition disabled:cursor-not-allowed disabled:opacity-45',
        buttonKinds[kind],
        className,
      )}
      {...rest}
    >
      {loading ? <LoaderCircle className="size-4 animate-spin" /> : Icon ? <Icon className="size-4" /> : null}
      {children}
    </button>
  );
}
export const IconButton = ({
  label,
  icon: Icon,
  className,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: string; icon: LucideIcon }) => (
  <button
    type="button"
    aria-label={label}
    title={label}
    className={cx(
      'relative grid size-10 shrink-0 place-items-center rounded-md text-muted transition hover:bg-elevated hover:text-ink disabled:opacity-40',
      className,
    )}
    {...rest}
  >
    <Icon className="size-[18px]" />
  </button>
);

const control =
  'w-full rounded-md border border-line-strong bg-bg px-3 text-ink placeholder:text-muted/70 focus:border-accent focus:outline-none disabled:opacity-50 aria-invalid:border-bad';
type FieldProps = { label: string; error?: string; hint?: string; className?: string };
function Wrap({
  label,
  error,
  hint,
  className,
  children,
}: FieldProps & { children: (id: string, invalid: boolean) => ReactNode }) {
  const id = useId();
  return (
    <div className={cx('flex flex-col gap-1.5', className)}>
      <label htmlFor={id} className="text-[13px] font-semibold text-muted">
        {label}
      </label>
      {children(id, Boolean(error))}
      {error ? (
        <p role="alert" className="text-[13px] text-bad">
          {error}
        </p>
      ) : hint ? (
        <p className="text-[13px] text-muted">{hint}</p>
      ) : null}
    </div>
  );
}
export const Input = ({ label, error, hint, className, ...rest }: FieldProps & InputHTMLAttributes<HTMLInputElement>) => (
  <Wrap {...{ label, error, hint, className }}>
    {(id, invalid) => <input id={id} aria-invalid={invalid} className={cx(control, 'h-10')} {...rest} />}
  </Wrap>
);
export const Textarea = ({
  label,
  error,
  hint,
  className,
  ...rest
}: FieldProps & TextareaHTMLAttributes<HTMLTextAreaElement>) => (
  <Wrap {...{ label, error, hint, className }}>
    {(id, invalid) => <textarea id={id} rows={3} aria-invalid={invalid} className={cx(control, 'py-2.5')} {...rest} />}
  </Wrap>
);
export const Select = ({
  label,
  error,
  hint,
  className,
  children,
  ...rest
}: FieldProps & SelectHTMLAttributes<HTMLSelectElement>) => (
  <Wrap {...{ label, error, hint, className }}>
    {(id, invalid) => (
      <select id={id} aria-invalid={invalid} className={cx(control, 'h-10')} {...rest}>
        {children}
      </select>
    )}
  </Wrap>
);
export function Toggle({
  label,
  hint,
  checked,
  onChange,
  disabled,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
}) {
  const id = useId();
  return (
    <div className="flex min-h-10 items-center justify-between gap-4">
      <label htmlFor={id} className="font-medium">
        {label}
        {hint ? <span className="block text-[13px] font-normal text-muted">{hint}</span> : null}
      </label>
      <S.Root
        id={id}
        checked={checked}
        onCheckedChange={onChange}
        disabled={disabled}
        className="h-6 w-11 shrink-0 rounded-full bg-line-strong transition disabled:opacity-40 data-[state=checked]:bg-accent"
      >
        <S.Thumb className="block size-5 translate-x-0.5 rounded-full bg-white transition data-[state=checked]:translate-x-[22px]" />
      </S.Root>
    </div>
  );
}
export function SearchBox({
  value,
  onChange,
  placeholder,
  autoFocus,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  autoFocus?: boolean;
}) {
  return (
    <div className="relative min-w-44 flex-1 sm:max-w-sm">
      <Search className="pointer-events-none absolute top-3 left-3 size-4 text-muted" />
      <input
        type="search"
        autoFocus={autoFocus}
        aria-label={placeholder}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={cx(control, 'h-10 pl-9')}
      />
    </div>
  );
}
export function useDebounced<T>(value: T, ms = 250) {
  const [v, set] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => set(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

export function Dialog({
  open,
  onClose,
  title,
  description,
  children,
  side,
  wide,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  side?: boolean;
  wide?: boolean;
}) {
  return (
    <D.Root open={open} onOpenChange={(o) => !o && onClose()}>
      <D.Portal>
        <D.Overlay className="anim-fade fixed inset-0 z-40 bg-overlay" />
        <D.Content
          aria-describedby={undefined}
          className={cx(
            'fixed z-50 flex flex-col bg-surface shadow-2xl',
            side
              ? 'anim-slide inset-y-0 right-0 w-full max-w-lg border-l'
              : cx('anim-rise inset-x-3 top-[8vh] mx-auto max-h-[84vh] rounded-xl border', wide ? 'max-w-3xl' : 'max-w-md'),
          )}
        >
          <div className="flex items-start justify-between gap-4 px-6 pt-5 pb-3">
            <div>
              <D.Title className="text-lg font-bold tracking-tight">{title}</D.Title>
              {description ? <p className="mt-1 text-muted">{description}</p> : null}
            </div>
            <D.Close asChild>
              <IconButton label="Fechar" icon={X} className="-mt-1 -mr-2" />
            </D.Close>
          </div>
          <div className="flex-1 overflow-y-auto px-6 pt-1 pb-6">{children}</div>
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}
/** Confirmação com justificativa obrigatória, usada em toda operação sensível. */
export function ReasonDialog({
  open,
  onClose,
  title,
  description,
  action,
  onConfirm,
  loading,
  children,
  danger,
  optional,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  action: string;
  onConfirm: (reason: string) => void;
  loading: boolean;
  children?: ReactNode;
  danger?: boolean;
  optional?: boolean;
}) {
  const [reason, setReason] = useState('');
  return (
    <Dialog open={open} onClose={() => (setReason(''), onClose())} title={title} description={description}>
      <form className="flex flex-col gap-4" onSubmit={(e) => (e.preventDefault(), onConfirm(reason))}>
        {children}
        <Textarea
          label={optional ? 'Observação' : 'Justificativa'}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          hint={optional ? undefined : 'Fica registrada na auditoria.'}
        />
        <Button
          type="submit"
          kind={danger ? 'danger' : 'primary'}
          loading={loading}
          disabled={!optional && reason.trim().length < 5}
        >
          {action}
        </Button>
      </form>
    </Dialog>
  );
}

const tones = {
  muted: 'bg-elevated text-muted',
  accent: 'bg-accent-soft text-accent',
  ok: 'bg-elevated text-ok',
  warn: 'bg-elevated text-warn',
  bad: 'bg-elevated text-bad',
};
export type Tone = keyof typeof tones;
export const Badge = ({ tone = 'muted', children }: { tone?: Tone; children: ReactNode }) => (
  <span
    className={cx(
      'inline-flex h-6 items-center gap-1.5 rounded-full px-2.5 text-xs font-bold before:size-1.5 before:rounded-full before:bg-current whitespace-nowrap',
      tones[tone],
    )}
  >
    {children}
  </span>
);
export const Card = ({
  title,
  action,
  children,
  className,
}: {
  title?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) => (
  <section className={cx('raised min-w-0 rounded-xl bg-surface p-6', className)}>
    {title || action ? (
      <div className="mb-4 flex min-h-7 items-center justify-between gap-3">
        <h2 className="text-[17px] tracking-tight">{title}</h2>
        {action}
      </div>
    ) : null}
    {children}
  </section>
);
/** Iniciais do cliente num disco de cor estável: ajuda a achar a mesma pessoa em telas diferentes. */
const discs = [
  'bg-[#7B1626] text-white',
  'bg-[#1A1113] text-white',
  'bg-[#0F6640] text-white',
  'bg-[#B4D2C6] text-[#1A1113]',
  'bg-[#F7E6E8] text-[#7B1626]',
];
export function Avatar({ name, className }: { name: string; className?: string }) {
  const n = [...name].reduce((t, c) => (t * 31 + c.charCodeAt(0)) % 997, 7);
  return (
    <span
      aria-hidden
      className={cx(
        'grid size-10 shrink-0 place-items-center rounded-full text-[13px] font-extrabold ring-1 ring-line',
        discs[n % discs.length],
        className,
      )}
    >
      {format.initials(name)}
    </span>
  );
}
export const Skeleton = ({ className }: { className?: string }) => (
  <div aria-hidden className={cx('animate-pulse rounded-lg bg-elevated', className)} />
);
export const Empty = ({
  icon: Icon,
  title,
  text,
  action,
}: {
  icon: LucideIcon;
  title: string;
  text?: string;
  action?: ReactNode;
}) => (
  <div className="flex flex-col items-center gap-1.5 px-6 py-14 text-center">
    <Icon className="mb-1 size-7 text-accent" strokeWidth={1.6} />
    <p className="font-bold">{title}</p>
    {text ? <p className="max-w-sm text-muted">{text}</p> : null}
    {action ? <div className="mt-3">{action}</div> : null}
  </div>
);
export const Failed = ({ error, retry }: { error: Error; retry: () => void }) => (
  <Empty icon={CircleAlert} title="Não carregou" text={error.message} action={<Button onClick={retry}>Tentar de novo</Button>} />
);

export const PageHeader = ({ title, children }: { title: string; children?: ReactNode }) => (
  <header className="mb-5 flex flex-wrap items-center justify-between gap-3">
    <h1 className="text-[30px] leading-tight font-display">{title}</h1>
    {children ? <div className="flex flex-wrap items-center gap-2">{children}</div> : null}
  </header>
);
export function Tabs<T extends string>({
  value,
  onChange,
  options,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string }[];
}) {
  return (
    <div role="tablist" className="mb-4 flex max-w-full gap-1 overflow-x-auto border-b">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="tab"
          aria-selected={o.value === value}
          onClick={() => onChange(o.value)}
          className={cx(
            '-mb-px h-10 border-b-2 px-3 font-semibold whitespace-nowrap transition',
            o.value === value ? 'border-accent text-ink' : 'border-transparent text-muted hover:text-ink',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export type Column<T> = { header: string; cell: (row: T) => ReactNode; align?: 'right'; hide?: 'sm' | 'lg'; className?: string };
const hidden = { sm: 'hidden sm:table-cell', lg: 'hidden lg:table-cell' };
export function Table<T extends Row>({
  query,
  columns,
  empty,
  onRow,
  paging,
}: {
  query: { data?: T[]; error: Error | null; isPending: boolean; refetch: () => unknown };
  columns: Column<T>[];
  empty: ReactNode;
  onRow?: (row: T) => void;
  paging?: { page: number; size: number; total: number; onPage: (p: number) => void };
}) {
  'use no memo';
  const defs: ColumnDef<T>[] = columns.map((c, i) => ({
    id: String(i),
    header: c.header,
    cell: ({ row }) => c.cell(row.original),
    meta: c,
  }));
  // eslint-disable-next-line react-hooks/incompatible-library -- 'use no memo' acima já desliga o compilador aqui
  const table = useReactTable({
    data: query.data ?? [],
    columns: defs,
    getCoreRowModel: getCoreRowModel(),
    manualPagination: true,
  });
  if (query.error)
    return (
      <Card>
        <Failed error={query.error} retry={() => void query.refetch()} />
      </Card>
    );
  if (query.isPending)
    return (
      <Card>
        <div className="flex flex-col gap-3">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-9" />
          ))}
        </div>
      </Card>
    );
  if (!query.data?.length) return <Card>{empty}</Card>;
  const cls = (i: number) => cx(columns[i]!.align === 'right' && 'text-right', columns[i]!.hide && hidden[columns[i]!.hide]);
  const last = paging ? Math.max(0, Math.ceil(paging.total / paging.size) - 1) : 0;
  return (
    <div className="overflow-hidden rounded-xl bg-surface">
      <div className="overflow-x-auto">
        <table className="w-full border-collapse">
          <thead>
            {table.getHeaderGroups().map((g) => (
              <tr key={g.id} className="border-b">
                {g.headers.map((h, i) => (
                  <th
                    key={h.id}
                    scope="col"
                    className={cx(
                      'h-11 px-4 text-left text-[13px] font-semibold whitespace-nowrap text-muted first:pl-5 last:pr-5',
                      cls(i),
                    )}
                  >
                    {flexRender(h.column.columnDef.header, h.getContext())}
                  </th>
                ))}
              </tr>
            ))}
          </thead>
          <tbody>
            {table.getRowModel().rows.map((r) => (
              <tr
                key={r.id}
                tabIndex={onRow ? 0 : undefined}
                onClick={onRow ? () => onRow(r.original) : undefined}
                onKeyDown={onRow ? (e) => e.key === 'Enter' && e.target === e.currentTarget && onRow(r.original) : undefined}
                className={cx(
                  'border-b last:border-0',
                  onRow && 'cursor-pointer transition hover:bg-elevated/60 focus-visible:-outline-offset-2',
                )}
              >
                {r.getVisibleCells().map((c, i) => (
                  <td key={c.id} className={cx('h-14 px-4 py-2 first:pl-5 last:pr-5', cls(i), columns[i]!.className)}>
                    {flexRender(c.column.columnDef.cell, c.getContext())}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {paging && paging.total > paging.size ? (
        <div className="flex items-center justify-between border-t py-1.5 pr-2 pl-5 text-muted">
          <span>
            {paging.page * paging.size + 1} a {Math.min(paging.total, (paging.page + 1) * paging.size)} de {paging.total}
          </span>
          <div className="flex">
            <IconButton
              label="Página anterior"
              icon={ChevronLeft}
              disabled={paging.page === 0}
              onClick={() => paging.onPage(paging.page - 1)}
            />
            <IconButton
              label="Próxima página"
              icon={ChevronRight}
              disabled={paging.page >= last}
              onClick={() => paging.onPage(paging.page + 1)}
            />
          </div>
        </div>
      ) : null}
    </div>
  );
}
export const Two = ({ title, sub }: { title: ReactNode; sub?: ReactNode }) => (
  <div className="min-w-0">
    <div className="font-semibold">{title}</div>
    {sub ? <div className="text-[13px] text-muted">{sub}</div> : null}
  </div>
);
export const Fact = ({ label, value, tone }: { label: string; value: ReactNode; tone?: 'accent' | 'bad' }) => (
  <div>
    <dt className="text-[13px] text-muted">{label}</dt>
    <dd className={cx('text-lg font-bold tracking-tight', tone === 'accent' && 'text-accent', tone === 'bad' && 'text-bad')}>
      {value}
    </dd>
  </div>
);
