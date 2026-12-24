/** Tokens visuais do BARBERSHOP. Fonte única para o app (React Native) e o painel (CSS variables). */
export const palettes = {
  light: {
    background: '#FFFFFF',
    surface: '#EFF5F2',
    elevated: '#DEEBE5',
    border: '#DDD6D7',
    borderStrong: '#A89DA0',
    accent: '#7B1626',
    accentSoft: '#F7E6E8',
    onAccent: '#FFFFFF',
    text: '#1A1113',
    muted: '#5B4D50',
    success: '#16A34A',
    warning: '#D97706',
    danger: '#DC2626',
    dangerText: '#B3131F',
    successText: '#0F6640',
    warningText: '#874B00',
    // Par categórico dos gráficos, validado para daltonismo e contraste.
    chart1: '#8E2438',
    chart2: '#16917A',
    overlay: 'rgba(26, 17, 19, 0.5)',
  },
  dark: {
    background: '#161012',
    surface: '#231A1D',
    elevated: '#30262A',
    border: '#3A2F33',
    borderStrong: '#5C4D52',
    accent: '#F0909D',
    accentSoft: '#3D1D24',
    onAccent: '#2A070D',
    text: '#FBF7F7',
    muted: '#B9ABAF',
    success: '#22C55E',
    warning: '#F59E0B',
    danger: '#EF4444',
    dangerText: '#FF8A8A',
    successText: '#5FD9A0',
    warningText: '#FBBF24',
    chart1: '#C94F60',
    chart2: '#3FB39A',
    overlay: 'rgba(8, 4, 5, 0.72)',
  },
} as const;

export type ThemeName = keyof typeof palettes;
export type Palette = Record<keyof (typeof palettes)['light'], string>;

/** Cores da barbearia: azulejo menta, couro vinho e piso xadrez. Iguais nos dois temas, como o próprio lugar. */
export const shop = {
  mint: '#DDEDE6',
  mintDeep: '#B4D2C6',
  grout: '#FFFFFF',
  wine: '#7B1626',
  wineLight: '#931D30',
  wineDeep: '#4A0B16',
  rose: '#F3D9DD',
  brass: '#E9C46A',
  ink: '#1A1113',
  white: '#FFFFFF',
} as const;

/** Losangos do piso xadrez em perspectiva: fileira do fundo baixa, a da frente mais alta e mais aberta. */
export const FLOOR = 46;
export function floorPath(width: number, top: number) {
  const size = 44;
  const count = Math.ceil(width / size / 2) + 2;
  const rows = [
    [top, top + 16, 1, 1.22],
    [top + 16, top + FLOOR, 1.22, 1.62],
  ] as const;
  const x = (n: number, k: number) => (width / 2 + n * size * k).toFixed(1);
  return rows
    .flatMap(([y0, y1, k0, k1], row) =>
      Array.from({ length: count * 2 }, (_, i) => i - count)
        .filter((i) => (i + row) % 2 === 0)
        .map((i) => `M${x(i, k0)} ${y0}L${x(i + 1, k0)} ${y0}L${x(i + 1, k1)} ${y1}L${x(i, k1)} ${y1}Z`),
    )
    .join('');
}

export const space = { xxs: 4, xs: 8, sm: 12, md: 16, lg: 24, xl: 32, xxl: 48 } as const;
export const radius = { sm: 6, md: 8, lg: 12, xl: 16, full: 999 } as const;
export const opacity = { disabled: 0.45, pressed: 0.78 } as const;
export const duration = { fast: 140, base: 240, slow: 520 } as const;
export const breakpoint = { tablet: 720, desktop: 1100 } as const;
export const type = {
  hero: { fontSize: 38, lineHeight: 40, letterSpacing: -1.2 },
  title: { fontSize: 25, lineHeight: 30, letterSpacing: -0.8 },
  heading: { fontSize: 18, lineHeight: 24, letterSpacing: -0.4 },
  body: { fontSize: 15, lineHeight: 22, letterSpacing: 0 },
  small: { fontSize: 13, lineHeight: 18, letterSpacing: 0 },
} as const;
