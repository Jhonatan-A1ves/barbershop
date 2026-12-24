import { format } from '@barbershop/shared';
import { UserPlus, UserRound, X } from 'lucide-react';
import { useState } from 'react';
import { Badge, Button, Dialog, IconButton, SearchBox, Skeleton, useDebounced } from '~/ui';
import { useRpc } from './api';
import { useAuth } from './auth';
import { NewCustomerDialog, type CustomerHit } from './customers';

export function CustomerPicker({
  value,
  onChange,
  label = 'Identificar cliente para gerar pontos',
}: {
  label?: string;
  value: { id: string; name: string } | null;
  onChange: (c: { id: string; name: string } | null) => void;
}) {
  const { can } = useAuth();
  const [open, setOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [q, setQ] = useState('');
  const term = useDebounced(q);
  const hits = useRpc<CustomerHit[]>('search_customers', { p_query: term, p_limit: 8 }, { enabled: open });
  if (value)
    return (
      <div className="flex h-14 items-center gap-3 rounded-lg bg-elevated pr-2 pl-3">
        <span className="grid size-9 place-items-center rounded-full bg-accent-soft text-xs font-extrabold text-accent">
          {format.initials(value.name)}
        </span>
        <b className="min-w-0 flex-1 truncate font-semibold">{value.name}</b>
        <IconButton label="Remover cliente" icon={X} onClick={() => onChange(null)} />
      </div>
    );
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex h-14 w-full items-center gap-3 rounded-lg border border-dashed border-line-strong px-4 text-left font-semibold text-muted transition hover:border-accent hover:text-ink"
      >
        <UserRound className="size-5" />
        {label}
      </button>
      <Dialog open={open} onClose={() => setOpen(false)} title="Identificar cliente">
        <div className="flex flex-col gap-2">
          <SearchBox autoFocus value={q} onChange={setQ} placeholder="CPF, telefone ou nome" />
          <div className="min-h-40">
            {hits.isPending ? (
              <Skeleton className="h-40" />
            ) : (
              hits.data?.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => (onChange({ id: c.id, name: c.full_name }), setOpen(false), setQ(''))}
                  className="flex h-14 w-full items-center justify-between rounded-md px-3 text-left hover:bg-elevated"
                >
                  <span>
                    <b className="block font-semibold">{c.full_name}</b>
                    <span className="text-[13px] text-muted">{c.cpf_masked}</span>
                  </span>
                  {c.status === 'pending' ? (
                    <Badge tone="warn">Conferir cadastro</Badge>
                  ) : (
                    <span className="font-semibold text-accent">{format.points(c.balance)}</span>
                  )}
                </button>
              ))
            )}
            {hits.data?.length === 0 ? <p className="p-3 text-muted">Nenhum cliente encontrado.</p> : null}
          </div>
          {can('customers.manage') ? (
            <Button icon={UserPlus} onClick={() => setCreating(true)}>
              Cadastrar novo cliente
            </Button>
          ) : null}
        </div>
      </Dialog>
      <NewCustomerDialog
        open={creating}
        onClose={() => setCreating(false)}
        onCreated={(id, name) => (onChange({ id, name }), setOpen(false))}
      />
    </>
  );
}
