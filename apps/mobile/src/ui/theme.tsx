import AsyncStorage from '@react-native-async-storage/async-storage';
import { palettes, type Palette } from '@barbershop/shared';
import { createContext, use, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useColorScheme, useWindowDimensions } from 'react-native';

export type ThemePreference = 'dark' | 'light' | 'system';
type Theme = {
  colors: Palette;
  name: 'dark' | 'light';
  preference: ThemePreference;
  setPreference: (p: ThemePreference) => void;
};
const ThemeContext = createContext<Theme | null>(null);
const KEY = 'theme';

export function ThemeProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme();
  const [preference, setState] = useState<ThemePreference>('dark');
  useEffect(() => {
    AsyncStorage.getItem(KEY).then(
      (v) => (v === 'light' || v === 'system') && setState(v),
      () => {},
    );
  }, []);
  const name = preference === 'system' ? (system === 'light' ? 'light' : 'dark') : preference;
  const value = useMemo<Theme>(
    () => ({
      name,
      preference,
      colors: palettes[name],
      setPreference: (p) => {
        setState(p);
        AsyncStorage.setItem(KEY, p).catch(() => {});
      },
    }),
    [name, preference],
  );
  return <ThemeContext value={value}>{children}</ThemeContext>;
}
export function useTheme() {
  const theme = use(ThemeContext);
  if (!theme) throw new Error('ThemeProvider ausente');
  return theme;
}
export const useWide = () => useWindowDimensions().width >= 720;
