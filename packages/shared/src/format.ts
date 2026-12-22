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
export const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? '';
export const initials = (name: string) => {
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] ?? '') + (parts.length > 1 ? (parts.at(-1)?.[0] ?? '') : '')).toUpperCase();
};
