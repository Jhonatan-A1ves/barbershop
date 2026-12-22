import { describe, expect, it } from 'vitest';
import { format, goalProgress, isValidCpf, isValidPhone, maskCpf, maskPhone, palettes, parseBirthDate } from './index.ts';

const luminance = (hex: string) => {
  const c = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!;
};
const contrast = (a: string, b: string) => {
  const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m) as [number, number];
  return (x + 0.05) / (y + 0.05);
};

describe('identidade', () => {
  it('valida CPF e celular', () => {
    expect(isValidCpf('123.456.789-09')).toBe(true);
    expect(isValidCpf('123.456.789-00')).toBe(false);
    expect(isValidCpf('111.111.111-11')).toBe(false);
    expect(isValidPhone('(65) 90000-0001')).toBe(true);
    expect(isValidPhone('(65) 3000-0001')).toBe(false);
  });
  it('aplica máscaras durante a digitação', () => {
    expect(['1', '1234', '1234567', '12345678909'].map(maskCpf)).toEqual(['1', '123.4', '123.456.7', '123.456.789-09']);
    expect(maskPhone('65900000001')).toBe('(65) 90000-0001');
    expect(parseBirthDate('31/02/2000')).toBeNull();
    expect(parseBirthDate('28/02/2000')).toBe('2000-02-28');
  });
});
describe('valores', () => {
  it('converte dinheiro sem perder centavos', () => {
    expect(['5', '5,00', '1.234,56', '19.9', 'R$ 45,00'].map(format.parseMoney)).toEqual([500, 500, 123456, 1990, 4500]);
    expect(['', 'abc', '-5', '1,234'].map(format.parseMoney)).toEqual([null, null, null, null]);
  });
  it('usa o fuso da unidade para o dia', () => {
    expect(format.localDay(new Date('2026-01-01T03:00:00Z'))).toBe('2025-12-31');
  });
});
describe('progresso', () => {
  it('80 de 100 pontos preenche oito dentes e faltam 20', () => {
    const p = goalProgress(80, 100);
    expect(p.missing).toBe(20);
    expect(p.teeth).toEqual([1, 1, 1, 1, 1, 1, 1, 1, 0, 0]);
    expect(goalProgress(85, 100).teeth[8]).toBe(0.5);
    expect(goalProgress(300, 100)).toMatchObject({ ratio: 1, missing: 0, reached: true });
  });
});
describe('contraste (WCAG AA)', () => {
  for (const [name, p] of Object.entries(palettes))
    it(name, () => {
      for (const fg of ['text', 'muted', 'gold', 'dangerText', 'successText', 'warningText'] as const)
        for (const bg of ['background', 'surface', 'elevated'] as const)
          expect(contrast(p[fg], p[bg]), `${fg}/${bg}`).toBeGreaterThanOrEqual(4.5);
      expect(contrast(p.onGold, p.gold)).toBeGreaterThanOrEqual(4.5);
    });
});
