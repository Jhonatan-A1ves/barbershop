import { format } from '@barbershop/shared';
import { useState } from 'react';
import { cx } from '~/ui';

export type Period = { from: string; to: string };
const back = (days: number) => format.localDay(new Date(Date.now() - days * 86_400_000));
const presets: { label: string; make: () => Period }[] = [
  { label: 'Hoje', make: () => ({ from: back(0), to: back(0) }) },
  { label: '7 dias', make: () => ({ from: back(6), to: back(0) }) },
  { label: '30 dias', make: () => ({ from: back(29), to: back(0) }) },
  { label: 'Este mês', make: () => ({ from: `${back(0).slice(0, 8)}01`, to: back(0) }) },
];
export const usePeriod = (index = 2) => useState<Period>(() => presets[index]!.make());

export function PeriodPicker({ value, onChange }: { value: Period; onChange: (p: Period) => void }) {
  const input = 'h-10 rounded-[10px] border border-line-strong bg-bg px-2 focus:border-gold focus:outline-none';
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="flex rounded-[10px] bg-surface p-1">
        {presets.map((p) => {
          const v = p.make();
          const on = v.from === value.from && v.to === value.to;
          return (
            <button
              key={p.label}
              type="button"
              aria-pressed={on}
              onClick={() => onChange(v)}
              className={cx(
                'h-8 rounded-[7px] px-3 text-[13px] font-semibold transition',
                on ? 'bg-elevated' : 'text-muted hover:text-ink',
              )}
            >
              {p.label}
            </button>
          );
        })}
      </div>
      <div className="flex items-center gap-1.5 text-muted">
        <input
          type="date"
          aria-label="Data inicial"
          className={input}
          value={value.from}
          max={value.to}
          onChange={(e) => e.target.value && onChange({ ...value, from: e.target.value })}
        />
        a
        <input
          type="date"
          aria-label="Data final"
          className={input}
          value={value.to}
          min={value.from}
          max={back(0)}
          onChange={(e) => e.target.value && onChange({ ...value, to: e.target.value })}
        />
      </div>
    </div>
  );
}
