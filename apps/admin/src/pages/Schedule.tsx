import { appointmentStatuses, format, type AppointmentStatus, type BookingOptions, type Slot } from '@barbershop/shared';
import { Ban, CalendarPlus, ChevronLeft, ChevronRight, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { rpc, supabase, useAction, useRows, useRpc, type Row } from '~/lib/api';
import { useAuth, useStaff } from '~/lib/auth';
import { CustomerPicker } from '~/lib/CustomerPicker';
import {
  Badge,
  Button,
  cx,
  Dialog,
  Failed,
  IconButton,
  Input,
  PageHeader,
  ReasonDialog,
  Select,
  Skeleton,
  type Tone,
} from '~/ui';

const PX = 1.5; // pixels por minuto
const tones: Record<AppointmentStatus, Tone> = { scheduled: 'accent', completed: 'ok', cancelled: 'muted', no_show: 'warn' };
const minutesOf = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
const clock = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

export function Schedule() {
  const { unit } = useStaff();
  const { can } = useAuth();
  const tz = unit.timezone;
  const today = format.localDay(new Date(), tz);
  const [day, setDay] = useState(today);
  const [creating, setCreating] = useState(false);
  const [blocking, setBlocking] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [from, to] = [format.zonedIso(day, '00:00', tz), format.zonedIso(format.addDays(day, 1), '00:00', tz)];
  const list = useRows(['appointments', day], () =>
    supabase
      .from('appointments')
      .select('*,customers(id,full_name),staff_members(full_name),appointment_services(service_id,name,price_cents)')
      .gte('starts_at', from)
      .lt('starts_at', to)
      .order('starts_at'),
  );
  const blocks = useRows(['schedule_blocks', day], () =>
    supabase.from('schedule_blocks').select('*').lt('starts_at', to).gt('ends_at', from),
  );
  const hours = useRows(['business_hours'], () => supabase.from('business_hours').select('*').order('weekday'));
  const options = useRpc<BookingOptions>('booking_options');
  const unblock = useAction((id: string) => rpc('unblock_schedule', { p_block: id }), 'Horário liberado');

  const weekday = new Date(`${day}T12:00:00Z`).getUTCDay();
  const h = hours.data?.find((x) => x.weekday === weekday);
  const visible = (list.data ?? []).filter((a) => a.status !== 'cancelled');
  const cancelled = (list.data ?? []).filter((a) => a.status === 'cancelled');
  const at = (iso: string) => (iso <= from ? 0 : iso >= to ? 1440 : minutesOf(format.time(iso, tz)));
  // Mostra o expediente e também o que ficou fora dele.
  const start = Math.floor(Math.min(h?.is_open ? minutesOf(h.opens) : 540, ...visible.map((a) => at(a.starts_at))) / 60) * 60;
  const end = Math.ceil(Math.max(h?.is_open ? minutesOf(h.closes) : 1140, ...visible.map((a) => at(a.ends_at))) / 60) * 60;
  const staff = [...(options.data?.staff ?? [])];
  for (const a of visible)
    if (!staff.some((s) => s.id === a.staff_id))
      staff.push({ id: a.staff_id, name: a.staff_members?.full_name ?? 'Profissional' });
  const place = (a: number, b: number) => ({
    top: (Math.max(a, start) - start) * PX,
    height: Math.max(0, (Math.min(b, end) - Math.max(a, start)) * PX),
  });
  const now = minutesOf(format.time(new Date().toISOString(), tz));
  const selected = list.data?.find((a) => a.id === open);
  const error = list.error ?? hours.error ?? blocks.error;

  return (
    <>
      <PageHeader title="Agenda">
        {can('agenda.manage') ? (
          <>
            <Button icon={Ban} onClick={() => setBlocking(true)}>
              Bloquear horário
            </Button>
            <Button kind="primary" icon={CalendarPlus} onClick={() => setCreating(true)}>
              Marcar cliente
            </Button>
          </>
        ) : null}
      </PageHeader>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <IconButton label="Dia anterior" icon={ChevronLeft} onClick={() => setDay(format.addDays(day, -1))} />
        <input
          type="date"
          aria-label="Dia"
          value={day}
          onChange={(e) => e.target.value && setDay(e.target.value)}
          className="h-10 rounded-md border border-line-strong bg-bg px-2 focus:border-accent focus:outline-none"
        />
        <IconButton label="Próximo dia" icon={ChevronRight} onClick={() => setDay(format.addDays(day, 1))} />
        {day !== today ? (
          <Button kind="ghost" onClick={() => setDay(today)}>
            Ir para hoje
          </Button>
        ) : null}
        <h2 className="ml-1 text-lg">{format.WEEKDAY_NAMES[weekday]}</h2>
        <span className="text-muted">
          {h && !h.is_open ? 'Fechado. ' : ''}
          {visible.length === 1 ? '1 cliente' : `${visible.length} clientes`}
        </span>
      </div>
      {error ? <Failed error={error} retry={() => (void list.refetch(), void hours.refetch(), void blocks.refetch())} /> : null}
      {!error && (list.isPending || hours.isPending || options.isPending) ? <Skeleton className="h-[600px]" /> : null}
      {list.data && hours.data && options.data ? (
        <div className="overflow-x-auto raised rounded-xl bg-surface">
          <div className="flex min-w-fit">
            <div className="w-16 shrink-0 pt-10" aria-hidden>
              <div className="relative" style={{ height: (end - start) * PX }}>
                {Array.from({ length: (end - start) / 60 }, (_, i) => (
                  <span key={i} className="absolute right-3 text-xs font-semibold text-muted" style={{ top: i * 60 * PX + 4 }}>
                    {clock(start + i * 60)}
                  </span>
                ))}
              </div>
            </div>
            {staff.map((s) => (
              <section key={s.id} aria-label={s.name} className="min-w-64 flex-1 border-l">
                <p className="flex h-10 items-center border-b px-3 font-semibold">{s.name}</p>
                <div
                  className="relative"
                  style={{
                    height: (end - start) * PX,
                    backgroundImage: 'linear-gradient(var(--c-border) 1px, transparent 1px)',
                    backgroundSize: `100% ${60 * PX}px`,
                  }}
                >
                  {h?.is_open && h.break_start ? (
                    <div
                      className="absolute inset-x-0 grid place-items-center bg-bg text-[13px] text-muted"
                      style={place(minutesOf(h.break_start), minutesOf(h.break_end))}
                    >
                      Pausa
                    </div>
                  ) : null}
                  {(blocks.data ?? [])
                    .filter((b) => !b.staff_id || b.staff_id === s.id)
                    .map((b) => (
                      <div
                        key={b.id}
                        className="absolute inset-x-1 flex items-center justify-between gap-2 overflow-hidden rounded-md border border-line-strong px-3 text-[13px] text-muted"
                        style={{
                          ...place(at(b.starts_at), at(b.ends_at)),
                          background: 'repeating-linear-gradient(135deg, var(--c-elevated) 0 10px, var(--c-surface) 10px 20px)',
                        }}
                      >
                        <span className="truncate font-semibold">{b.reason}</span>
                        {can('agenda.manage') ? (
                          <IconButton label={`Liberar ${b.reason}`} icon={Trash2} onClick={() => unblock.mutate(b.id)} />
                        ) : null}
                      </div>
                    ))}
                  {visible
                    .filter((a) => a.staff_id === s.id)
                    .map((a) => {
                      const box = place(at(a.starts_at), at(a.ends_at));
                      return (
                        <button
                          key={a.id}
                          type="button"
                          onClick={() => setOpen(a.id)}
                          className={cx(
                            'absolute inset-x-1 flex overflow-hidden rounded-md px-3 text-left transition hover:brightness-105',
                            box.height < 44 ? 'items-center gap-2 text-[13px]' : 'flex-col py-1.5',
                            a.status === 'scheduled'
                              ? 'bg-accent text-on-accent'
                              : 'border border-line-strong bg-elevated text-muted',
                          )}
                          style={{ ...box, height: box.height - 2 }}
                        >
                          <b className="truncate font-semibold">
                            {format.time(a.starts_at, tz)} {a.customers?.full_name}
                          </b>
                          <span className="truncate text-[13px] opacity-85">
                            {a.appointment_services.map((x: Row) => x.name).join(', ')}
                            {a.status !== 'scheduled' ? `. ${appointmentStatuses[a.status as AppointmentStatus]}` : ''}
                          </span>
                        </button>
                      );
                    })}
                  {day === today && now >= start && now <= end ? (
                    <div
                      aria-hidden
                      className="pointer-events-none absolute inset-x-0 z-10 h-0.5 bg-ink"
                      style={{ top: (now - start) * PX }}
                    />
                  ) : null}
                </div>
              </section>
            ))}
          </div>
        </div>
      ) : null}
      {cancelled.length ? (
        <p className="mt-3 text-muted">
          Cancelados:{' '}
          {cancelled.map((a) => `${format.time(a.starts_at, tz)} ${format.firstName(a.customers?.full_name ?? '')}`).join(', ')}
        </p>
      ) : null}
      {selected ? <Details a={selected} tz={tz} onClose={() => setOpen(null)} /> : null}
      {creating ? (
        <NewAppointment
          day={day < today ? today : day}
          tz={tz}
          options={options.data}
          onClose={() => setCreating(false)}
          onDone={setDay}
        />
      ) : null}
      {blocking ? <Block day={day} tz={tz} staff={options.data?.staff ?? []} onClose={() => setBlocking(false)} /> : null}
    </>
  );
}

function Details({ a, tz, onClose }: { a: Row; tz: string; onClose: () => void }) {
  const { can } = useAuth();
  const navigate = useNavigate();
  const [cancelling, setCancelling] = useState(false);
  const [now] = useState(() => Date.now());
  const cancel = useAction(
    (reason: string) => rpc('cancel_appointment', { p_appointment: a.id, p_reason: reason }),
    'Horário cancelado. O cliente foi avisado no aplicativo.',
  );
  const miss = useAction(() => rpc('finish_appointment', { p_appointment: a.id, p_status: 'no_show' }), 'Falta registrada');
  if (cancelling)
    return (
      <ReasonDialog
        open
        danger
        onClose={() => setCancelling(false)}
        title="Cancelar horário"
        description="O horário volta para a agenda e o cliente recebe um aviso no aplicativo."
        action="Cancelar horário"
        loading={cancel.isPending}
        onConfirm={(r) => cancel.mutate(r, { onSuccess: onClose })}
      />
    );
  return (
    <Dialog open onClose={onClose} title={a.customers?.full_name ?? 'Cliente'}>
      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <p className="font-display text-3xl">
            {format.time(a.starts_at, tz)}{' '}
            <span className="text-base font-medium text-muted">até {format.time(a.ends_at, tz)}</span>
          </p>
          <Badge tone={tones[a.status as AppointmentStatus]}>{appointmentStatuses[a.status as AppointmentStatus]}</Badge>
        </div>
        <ul>
          {a.appointment_services.map((s: Row) => (
            <li key={s.service_id} className="flex justify-between border-b py-2.5">
              <span>{s.name}</span>
              <b>{format.money(s.price_cents)}</b>
            </li>
          ))}
          <li className="flex justify-between py-2.5 text-muted">
            <span>{a.booked_by === 'customer' ? 'Marcado pelo aplicativo' : 'Marcado no balcão'}</span>
            <b>{format.money(a.total_cents)}</b>
          </li>
        </ul>
        {a.note ? <p className="text-muted">{a.note}</p> : null}
        {a.status === 'scheduled' ? (
          <>
            {can('sales.create') ? (
              <Button kind="primary" className="h-12" onClick={() => void navigate(`/pdv?agendamento=${a.id}`)}>
                Cobrar atendimento
              </Button>
            ) : null}
            {can('agenda.manage') ? (
              <div className="grid grid-cols-2 gap-2">
                <Button
                  loading={miss.isPending}
                  disabled={new Date(a.starts_at).getTime() > now}
                  onClick={() => miss.mutate(undefined, { onSuccess: onClose })}
                >
                  Cliente faltou
                </Button>
                <Button kind="danger" onClick={() => setCancelling(true)}>
                  Cancelar horário
                </Button>
              </div>
            ) : null}
          </>
        ) : null}
        {a.customers && can('customers.view') ? (
          <Button kind="ghost" onClick={() => void navigate(`/clientes/${a.customers.id}`)}>
            Abrir ficha do cliente
          </Button>
        ) : null}
      </div>
    </Dialog>
  );
}

function NewAppointment({
  day: initial,
  tz,
  options,
  onClose,
  onDone,
}: {
  day: string;
  tz: string;
  options?: BookingOptions;
  onClose: () => void;
  onDone: (day: string) => void;
}) {
  const [customer, setCustomer] = useState<{ id: string; name: string } | null>(null);
  const [services, setServices] = useState<string[]>([]);
  const [day, setDay] = useState(initial);
  const [staff, setStaff] = useState('');
  const [slot, setSlot] = useState('');
  const [note, setNote] = useState('');
  const [key] = useState(() => crypto.randomUUID());
  const slots = useRpc<Slot[]>(
    'available_slots',
    { p_services: services, p_day: day, p_staff: staff || null },
    { enabled: services.length > 0 },
  );
  const chosen = services.length ? slots.data?.find((s) => s.starts_at === slot) : undefined;
  const book = useAction(
    (s: Slot) =>
      rpc('book_appointment', {
        p_services: services,
        p_starts: s.starts_at,
        p_staff: s.staff_id,
        p_key: key,
        p_customer: customer!.id,
        p_note: note || null,
      }),
    'Horário marcado',
  );
  return (
    <Dialog open onClose={onClose} title="Marcar cliente">
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (chosen && customer) book.mutate(chosen, { onSuccess: () => (onDone(day), onClose()) });
        }}
      >
        <CustomerPicker value={customer} onChange={setCustomer} label="Escolher cliente" />
        <fieldset>
          <legend className="mb-1.5 text-[13px] font-semibold text-muted">Serviços</legend>
          <div className="flex flex-wrap gap-2">
            {options?.services.map((s) => {
              const on = services.includes(s.id);
              return (
                <button
                  key={s.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => (setSlot(''), setServices(on ? services.filter((x) => x !== s.id) : [...services, s.id]))}
                  className={cx(
                    'h-10 rounded-md border px-3 font-semibold',
                    on ? 'border-accent bg-accent text-on-accent' : 'border-line-strong',
                  )}
                >
                  {s.name}, {s.duration_min} min
                </button>
              );
            })}
          </div>
        </fieldset>
        <div className="grid grid-cols-2 gap-3">
          <Input label="Dia" type="date" value={day} onChange={(e) => (setSlot(''), setDay(e.target.value || day))} />
          <Select
            label="Horário"
            value={slot}
            disabled={!services.length || !slots.data?.length}
            onChange={(e) => setSlot(e.target.value)}
          >
            <option value="">
              {!services.length ? 'Escolha o serviço' : slots.data?.length === 0 ? 'Sem horário livre' : 'Escolha'}
            </option>
            {slots.data?.map((s) => (
              <option key={s.starts_at} value={s.starts_at}>
                {format.time(s.starts_at, tz)}
              </option>
            ))}
          </Select>
        </div>
        {(options?.staff.length ?? 0) > 1 ? (
          <Select label="Profissional" value={staff} onChange={(e) => (setSlot(''), setStaff(e.target.value))}>
            <option value="">Quem estiver livre</option>
            {options!.staff.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </Select>
        ) : null}
        <Input label="Observação (opcional)" maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
        <Button type="submit" kind="primary" loading={book.isPending} disabled={!customer || !chosen}>
          Marcar horário
        </Button>
      </form>
    </Dialog>
  );
}

function Block({
  day: initial,
  tz,
  staff,
  onClose,
}: {
  day: string;
  tz: string;
  staff: { id: string; name: string }[];
  onClose: () => void;
}) {
  const [v, setV] = useState({ from: initial, start: '12:00', to: initial, end: '13:00', reason: '', who: '' });
  const set = (k: keyof typeof v) => (e: { target: { value: string } }) => setV({ ...v, [k]: e.target.value });
  const valid = v.reason.trim().length > 1 && `${v.to}${v.end}` > `${v.from}${v.start}`;
  const save = useAction(
    () =>
      rpc('block_schedule', {
        p_starts: format.zonedIso(v.from, v.start, tz),
        p_ends: format.zonedIso(v.to, v.end, tz),
        p_reason: v.reason,
        p_staff: v.who || null,
      }),
    'Horário bloqueado',
  );
  return (
    <Dialog
      open
      onClose={onClose}
      title="Bloquear horário"
      description="Use para folga, feriado ou compromisso. Ninguém consegue marcar neste período."
    >
      <form
        className="grid grid-cols-2 gap-3"
        onSubmit={(e) => (e.preventDefault(), save.mutate(undefined, { onSuccess: onClose }))}
      >
        <Input
          label="Começa em"
          type="date"
          required
          value={v.from}
          onChange={(e) => setV({ ...v, from: e.target.value, to: v.to < e.target.value ? e.target.value : v.to })}
        />
        <Input label="Às" type="time" required value={v.start} onChange={set('start')} />
        <Input label="Termina em" type="date" required min={v.from} value={v.to} onChange={set('to')} />
        <Input label="Às" type="time" required value={v.end} onChange={set('end')} />
        <Input
          className="col-span-2"
          label="Motivo"
          required
          value={v.reason}
          onChange={set('reason')}
          placeholder="Ex.: Feriado"
        />
        {staff.length > 1 ? (
          <Select className="col-span-2" label="Quem" value={v.who} onChange={set('who')}>
            <option value="">A barbearia inteira</option>
            {staff.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </Select>
        ) : null}
        <Button type="submit" kind="primary" className="col-span-2 mt-1" loading={save.isPending} disabled={!valid}>
          Bloquear horário
        </Button>
      </form>
    </Dialog>
  );
}
