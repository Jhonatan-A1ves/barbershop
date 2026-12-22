import { palettes, type ThemeName } from '@barbershop/shared';

export function applyTheme(name: ThemeName) {
  const root = document.documentElement;
  for (const [key, value] of Object.entries(palettes[name])) root.style.setProperty(`--c-${key}`, value);
  root.style.colorScheme = name;
  root.dataset.theme = name;
  try {
    localStorage.setItem('theme', name);
  } catch {
    // Navegação privada: o tema vale só para esta sessão.
  }
}
export function initialTheme(): ThemeName {
  try {
    return localStorage.getItem('theme') === 'light' ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
}
