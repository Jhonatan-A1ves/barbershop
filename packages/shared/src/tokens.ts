/** Tokens visuais do BARBERSHOP. Fonte única para o app (React Native) e o painel (CSS variables). */
export const palettes = {
  dark: {
    background: '#101114',
    surface: '#1B1D22',
    elevated: '#252830',
    border: '#2C3039',
    borderStrong: '#3D424E',
    gold: '#D4AF6A',
    goldSoft: '#2B2720',
    onGold: '#1A1509',
    text: '#F5F5F5',
    muted: '#A1A1AA',
    success: '#22C55E',
    warning: '#F59E0B',
    danger: '#EF4444',
    dangerText: '#F87171',
    successText: '#4ADE80',
    warningText: '#FBBF24',
    // Par categórico dos gráficos, validado para daltonismo e contraste.
    chart1: '#C08F35',
    chart2: '#4F86E8',
    overlay: 'rgba(6, 7, 9, 0.72)',
  },
  light: {
    background: '#F4F4F5',
    surface: '#FFFFFF',
    elevated: '#EDEDEF',
    border: '#E2E2E6',
    borderStrong: '#C6C7CE',
    gold: '#86621F',
    goldSoft: '#F5EDDC',
    onGold: '#FFFFFF',
    text: '#17181C',
    muted: '#5D5F69',
    success: '#16A34A',
    warning: '#D97706',
    danger: '#DC2626',
    dangerText: '#B91C1C',
    successText: '#157347',
    warningText: '#955400',
    chart1: '#A87A22',
    chart2: '#2F6BD8',
    overlay: 'rgba(16, 17, 20, 0.45)',
  },
} as const;

export type ThemeName = keyof typeof palettes;
export type Palette = Record<keyof (typeof palettes)['dark'], string>;

/** O cartão de fidelidade mantém as mesmas cores nos dois temas, como um cartão físico. */
export const cardColors = {
  from: '#2A2C33',
  to: '#15161A',
  edge: '#3A3D46',
  gold: '#D4AF6A',
  text: '#F5F5F5',
  muted: '#A9AAB3',
  tooth: '#3B3E47',
};

export const space = { xxs: 4, xs: 8, sm: 12, md: 16, lg: 24, xl: 32, xxl: 48 } as const;
export const radius = { sm: 8, md: 12, lg: 18, xl: 24, full: 999 } as const;
export const opacity = { disabled: 0.45, pressed: 0.78 } as const;
export const duration = { fast: 140, base: 240, slow: 520 } as const;
export const breakpoint = { tablet: 720, desktop: 1100 } as const;
export const type = {
  hero: { fontSize: 52, lineHeight: 58, letterSpacing: -2 },
  title: { fontSize: 26, lineHeight: 32, letterSpacing: -0.6 },
  heading: { fontSize: 18, lineHeight: 24, letterSpacing: -0.2 },
  body: { fontSize: 15, lineHeight: 22, letterSpacing: 0 },
  small: { fontSize: 13, lineHeight: 18, letterSpacing: 0 },
} as const;
