export type ItemArt = 'cut' | 'beard' | 'brow' | 'beer' | 'soda' | 'bottle' | 'product' | 'gift';

const byName: [RegExp, ItemArt][] = [
  [/corte|cabelo|degrad|m[aá]quina/i, 'cut'],
  [/barba|bigode/i, 'beard'],
  [/sobrancelha/i, 'brow'],
  [/cerveja|chopp?|long ?neck/i, 'beer'],
  [/(refri|guaran|cola|suco|[aá]gua).*(\d+([.,]\d+)? ?(l|litros?)\b|garrafa|pet\b)/i, 'bottle'],
  [/refri|guaran|cola\b|suco|[aá]gua|energ[eé]tico/i, 'soda'],
];
/** Ilustração do item sem foto: primeiro pelo nome, depois pelo tipo. É só decoração, nenhuma regra depende dela. */
export function itemArt(name: string, kind?: string): ItemArt {
  const found = byName.find(([r]) => r.test(name));
  if (found) return found[1];
  return (
    ({ service: 'cut', drink: 'soda', alcohol: 'beer', product: 'product' } as Record<string, ItemArt>)[kind ?? ''] ?? 'gift'
  );
}
