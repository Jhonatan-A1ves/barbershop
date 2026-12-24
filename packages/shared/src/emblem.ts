/**
 * Emblema 3D da Corte Fino, em peças independentes. Cada peça foi renderizada de um modelo 3D (docs/emblema-3d);
 * o app gira a cabeça trocando de ângulo e move navalhas e tesoura em torno do próprio pino, sem motor 3D.
 * Medidas em unidades do palco. `pivot` é o pino dentro da imagem e `at`, onde ele fica no palco.
 */
export const emblem = { width: 540, height: 506, frames: 17, rest: 8, fold: 80, open: 9 } as const;
export const emblemHead = { x: 32.5, y: 73, width: 502.5, height: 443 } as const;

type Piece = { image: 'blade' | 'handle' | 'scissor'; width: number; height: number; pivot: [number, number]; pad: number };
const blade: Piece = { image: 'blade', width: 261.9, height: 60.2, pivot: [240.5, 9.1], pad: 12.4 };
const handle: Piece = { image: 'handle', width: 48.7, height: 183.1, pivot: [18.6, 16.5], pad: 12.4 };
const scissor: Piece = { image: 'scissor', width: 84.8, height: 498.4, pivot: [12.9, 268.5], pad: 17.5 };

export type EmblemPose = { turn: number; left: number; right: number; snip: number };
export type EmblemPart = Piece & { key: string; at: [number, number]; mirror: boolean };
/** De trás para a frente. A cabeça com a faixa vem por cima de todas. */
export const emblemParts: EmblemPart[] = [
  { key: 'bladeLeft', ...blade, at: [230, 306], mirror: false },
  { key: 'handleLeft', ...handle, at: [230, 306], mirror: false },
  { key: 'bladeRight', ...blade, at: [310, 306], mirror: true },
  { key: 'handleRight', ...handle, at: [310, 306], mirror: true },
  { key: 'scissorBack', ...scissor, at: [278, 270], mirror: true },
  { key: 'scissorFront', ...scissor, at: [278, 270], mirror: false },
];

/** Ângulo de cada peça, em graus no sentido horário. */
export function partAngle(key: string, pose: EmblemPose) {
  'worklet';
  if (key === 'bladeLeft') return 32 - pose.left;
  if (key === 'bladeRight') return pose.right - 32;
  if (key === 'handleLeft') return 42;
  if (key === 'handleRight') return -42;
  return key === 'scissorFront' ? 20 - pose.snip : 20 + pose.snip;
}

/** Pose parada: é a que aparece com movimento reduzido. */
export const restPose: EmblemPose = { turn: 8, left: 0, right: 0, snip: 9 };

/**
 * Pose em função do tempo desde a abertura (ms). Cada peça tem ritmo próprio: as navalhas abrem uma depois da outra
 * e balançam de vez em quando, a tesoura dá duas cortadas a cada quatro segundos e a cabeça vira devagar.
 */
export function emblemPose(ms: number): EmblemPose {
  'worklet';
  const opening = (delay: number) => {
    'worklet';
    const s = (ms - delay) / 1000;
    return s <= 0 ? 80 : 80 * Math.exp(-3.6 * s) * Math.cos(5.2 * s);
  };
  const nudge = (delay: number) => {
    'worklet';
    const p = ((ms - 4500 - delay) % 7000) / 1100;
    return ms < 4500 + delay || p > 1 ? 0 : 13 * Math.sin(Math.PI * p) ** 2;
  };
  const cut = ms < 1700 ? 1 : ((ms - 1700) % 4000) / 720;
  const s = ms / 1000;
  return {
    turn: 8 - 7.5 * Math.exp(-1.5 * s) * Math.cos(2.6 * s) + 1.6 * Math.sin(s * 0.8) * Math.min(1, s / 3),
    left: opening(300) + nudge(0),
    right: opening(620) + nudge(450),
    snip: cut >= 1 ? 9 : 9 * Math.cos(2 * Math.PI * cut) ** 2,
  };
}

/** Opacidade de cada ângulo da cabeça para uma posição contínua: o de baixo inteiro, o seguinte proporcional. */
export function frameOpacity(index: number, position: number) {
  'worklet';
  const p = Math.min(16, Math.max(0, position));
  const base = Math.floor(p);
  return index === base ? 1 : index === base + 1 ? p - base : 0;
}
