const TIMEZONE = 'America/Cuiaba';

export const money = (cents: number) => (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
export const integer = (n: number) => n.toLocaleString('pt-BR');
export const points = (n: number) => `${integer(n)} ${Math.abs(n) === 1 ? 'ponto' : 'pontos'}`;

/** "1.234,56" ou "1234.56" → centavos. Retorna null quando não é um valor. */
export function parseMoney(value: string): number | null {
  const clean = value.replace(/[R$\s]/g, '');
  const normalized = clean.includes(',') ? clean.replace(/\./g, '').replace(',', '.') : clean;
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) return null;
  return Math.round(Number(normalized) * 100);
}

const fmt = (iso: string, options: Intl.DateTimeFormatOptions, timeZone = TIMEZONE) =>
  new Intl.DateTimeFormat('pt-BR', { timeZone, ...options }).format(new Date(iso));

export const date = (iso: string, tz?: string) => fmt(iso, { day: '2-digit', month: '2-digit', year: 'numeric' }, tz);
export const dateTime = (iso: string, tz?: string) =>
  fmt(iso, { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }, tz);
export const time = (iso: string, tz?: string) => fmt(iso, { hour: '2-digit', minute: '2-digit' }, tz);

/** Data local da unidade no formato YYYY-MM-DD. */
export const localDay = (d: Date = new Date(), tz = TIMEZONE) => new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(d);

/** "Hoje", "Ontem" ou "12 de março". */
export function dayLabel(iso: string, now = new Date(), tz = TIMEZONE) {
  const day = localDay(new Date(iso), tz);
  if (day === localDay(now, tz)) return 'Hoje';
  if (day === localDay(new Date(now.getTime() - 86_400_000), tz)) return 'Ontem';
  return fmt(iso, { day: 'numeric', month: 'long' }, tz);
}
/** Data e hora de parede no fuso da unidade -> instante ISO. */
export function zonedIso(day: string, time: string, tz = TIMEZONE) {
  const guess = new Date(`${day}T${time}:00Z`);
  const wall = new Intl.DateTimeFormat('sv-SE', { timeZone: tz, dateStyle: 'short', timeStyle: 'medium' }).format(guess);
  return new Date(2 * guess.getTime() - Date.parse(`${wall.replace(' ', 'T')}Z`)).toISOString();
}
export const addDays = (day: string, n: number) =>
  new Date(Date.parse(`${day}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

/** Dias corridos a partir de hoje, no fuso da unidade: [{ day: '2026-12-26', weekday: 6 }, ...]. */
export function nextDays(count: number, now = new Date(), tz = TIMEZONE) {
  const start = Date.parse(`${localDay(now, tz)}T12:00:00Z`);
  return Array.from({ length: count + 1 }, (_, i) => {
    const d = new Date(start + i * 86_400_000);
    return { day: d.toISOString().slice(0, 10), weekday: d.getUTCDay() };
  });
}
const WEEKDAYS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
export const weekdayShort = (weekday: number) => WEEKDAYS[weekday] ?? '';
export const WEEKDAY_NAMES = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];

/** "hoje", "amanhã" ou "sáb, 26 de dezembro" (curto: "sáb, 26/12"). */
export function whenLabel(iso: string, now = new Date(), tz = TIMEZONE, short = false) {
  const day = localDay(new Date(iso), tz);
  if (day === localDay(now, tz)) return 'hoje';
  if (day === localDay(new Date(now.getTime() + 86_400_000), tz)) return 'amanhã';
  return `${weekdayShort(new Date(`${day}T12:00:00Z`).getUTCDay())}, ${fmt(iso, short ? { day: '2-digit', month: '2-digit' } : { day: 'numeric', month: 'long' }, tz)}`;
}
export const whenShort = (iso: string) => whenLabel(iso, new Date(), TIMEZONE, true);
export const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? '';
export const initials = (name: string) => {
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] ?? '') + (parts.length > 1 ? (parts.at(-1)?.[0] ?? '') : '')).toUpperCase();
};
