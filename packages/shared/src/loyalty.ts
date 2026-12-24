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
