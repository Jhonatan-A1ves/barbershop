import { describe, expect, it } from 'vitest';
import {
  emblem,
  itemArt,
  pointsGain,
  emblemPose,
  frameOpacity,
  format,
  goalProgress,
  isValidCpf,
  isValidPhone,
  maskCpf,
  maskPhone,
  palettes,
  parseBirthDate,
} from './index.ts';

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
describe('emblema 3D', () => {
  it('sempre mostra um ângulo inteiro e mistura só com o vizinho', () => {
    for (const p of [-5, 0, 3.25, 12, 15.9, 16, 99]) {
      const o = Array.from({ length: emblem.frames }, (_, i) => frameOpacity(i, p));
      expect(o.filter((x) => x === 1)).toHaveLength(1);
      expect(o.filter((x) => x > 0).length).toBeLessThanOrEqual(2);
    }
    expect(frameOpacity(4, 3.25)).toBe(0.25);
  });
  it('navalhas começam fechadas e abrem; a tesoura corta sem passar do ponto', () => {
    expect(emblemPose(0)).toMatchObject({ left: emblem.fold, right: emblem.fold, snip: emblem.open });
    expect(Math.abs(emblemPose(3000).left)).toBeLessThan(0.1);
    expect(emblemPose(600).left).toBeLessThan(emblemPose(600).right); // uma depois da outra
    expect(emblemPose(1700 + 180).snip).toBeCloseTo(0);
    for (let ms = 0; ms < 30_000; ms += 37) {
      const p = emblemPose(ms);
      expect(p.snip).toBeGreaterThanOrEqual(0);
      expect(Math.max(p.left, p.right)).toBeLessThanOrEqual(emblem.fold);
      expect(Math.min(p.left, p.right)).toBeGreaterThan(-12);
      expect(p.turn).toBeGreaterThanOrEqual(0);
      expect(p.turn).toBeLessThanOrEqual(emblem.frames - 1);
    }
  });
});
describe('comemoração dos pontos', () => {
  const w = (available: number, total_earned: number) => ({ available, total_earned });
  it('festeja só crédito novo, e a meta só na passagem', () => {
    expect(pointsGain(80, w(80, 80), 100)).toBeNull();
    expect(pointsGain(80, w(90, 90), 100)).toEqual({ points: 10, before: 80, after: 90, reached: false });
    expect(pointsGain(90, w(110, 110), 100)?.reached).toBe(true);
    expect(pointsGain(110, w(120, 120), 100)?.reached).toBe(false);
    expect(pointsGain(200, w(100, 200), 100)).toBeNull(); // resgate cancelado devolve saldo, mas não é ganho
    expect(pointsGain(NaN, w(10, 10), 100)).toBeNull();
  });
});
describe('ilustração dos itens', () => {
  it('escolhe pelo nome e cai no tipo', () => {
    const names = ['Corte', 'Barba', 'Sobrancelha', 'Cerveja lata', 'Refrigerante lata', 'Refrigerante 2 L', 'Corte gratuito'];
    expect(names.map((n) => itemArt(n))).toEqual(['cut', 'beard', 'brow', 'beer', 'soda', 'bottle', 'cut']);
    expect([itemArt('Pomada', 'product'), itemArt('Hidratação', 'service'), itemArt('Surpresa')]).toEqual([
      'product',
      'cut',
      'gift',
    ]);
  });
});
describe('agenda', () => {
  it('converte hora de parede da unidade para o instante certo', () => {
    expect(format.zonedIso('2026-12-24', '14:30')).toBe('2026-12-24T18:30:00.000Z');
    expect(format.addDays('2026-12-31', 1)).toBe('2027-01-01');
  });
  it('gera dias e rótulos no fuso da unidade', () => {
    const now = new Date('2026-12-24T03:30:00Z'); // 23:30 do dia 23 em Cuiabá
    expect(format.nextDays(1, now)).toEqual([
      { day: '2026-12-23', weekday: 3 },
      { day: '2026-12-24', weekday: 4 },
    ]);
    expect(format.whenLabel('2026-12-24T13:00:00Z', now)).toBe('amanhã');
    expect(format.whenLabel('2026-12-26T13:00:00Z', now)).toBe('sáb, 26 de dezembro');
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
      for (const fg of ['text', 'muted', 'accent', 'dangerText', 'successText', 'warningText'] as const)
        for (const bg of ['background', 'surface', 'elevated'] as const)
          expect(contrast(p[fg], p[bg]), `${fg}/${bg}`).toBeGreaterThanOrEqual(4.5);
      expect(contrast(p.onAccent, p.accent)).toBeGreaterThanOrEqual(4.5);
    });
});
