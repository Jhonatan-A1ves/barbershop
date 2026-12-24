import type { Wallet } from './types.ts';

/** A cartela: cada carimbo é uma fração igual da meta. Regra pura, usada pelo app e pelo painel. */
export function goalProgress(available: number, cost: number, teeth = 10) {
  const capped = Math.max(0, Math.min(available, cost));
  const perTooth = cost / teeth;
  return {
    ratio: cost > 0 ? capped / cost : 0,
    missing: Math.max(0, cost - available),
    reached: available >= cost,
    teeth: Array.from({ length: teeth }, (_, i) => Math.max(0, Math.min(1, (capped - i * perTooth) / perTooth))),
  };
}

export type PointsGain = { points: number; before: number; after: number; reached: boolean };
/**
 * Pontos creditados desde o último acumulado visto. Usa `total_earned`, que só cresce com crédito de venda:
 * cancelar um resgate devolve saldo, mas não é ganho. `reached` só é verdade na passagem pela meta.
 */
export function pointsGain(
  seenEarned: number,
  wallet: Pick<Wallet, 'available' | 'total_earned'>,
  cost?: number,
): PointsGain | null {
  const points = wallet.total_earned - seenEarned;
  if (!(points > 0) || wallet.available <= 0) return null;
  const before = Math.max(0, wallet.available - points);
  return { points, before, after: wallet.available, reached: cost !== undefined && before < cost && wallet.available >= cost };
}
