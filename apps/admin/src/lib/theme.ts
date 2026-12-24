import { palettes, shop, type ThemeName } from '@barbershop/shared';

export function applyTheme(name: ThemeName) {
  const root = document.documentElement;
  for (const [key, value] of Object.entries(palettes[name])) root.style.setProperty(`--c-${key}`, value);
  for (const [key, value] of Object.entries(shop)) root.style.setProperty(`--shop-${key}`, value);
  // No painel claro o fundo é o menta e os cartões são brancos: é o que separa as áreas sem encher de bordas.
  if (name === 'light') {
    root.style.setProperty('--c-background', palettes.light.surface);
    root.style.setProperty('--c-surface', palettes.light.background);
  }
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
    return localStorage.getItem('theme') === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}
