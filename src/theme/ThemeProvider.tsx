import { DarkTheme, DefaultTheme, ThemeProvider as NavThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { createContext, type ReactNode, useContext } from 'react';
import { useColorScheme } from 'react-native';

import { useUiStore } from '@/store/ui';

import { type ColorTokens, palettes, type ThemeName } from './tokens';

type Theme = { name: ThemeName; c: ColorTokens };

const ThemeContext = createContext<Theme>({ name: 'paper', c: palettes.paper });

/** Resolves Paper / Night / System into a palette and keeps navigation + status bar in step. */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const pref = useUiStore((s) => s.themePref);
  const system = useColorScheme();
  const name: ThemeName = pref === 'system' ? (system === 'dark' ? 'night' : 'paper') : pref;
  const c = palettes[name];
  const base = name === 'night' ? DarkTheme : DefaultTheme;
  const navTheme = {
    ...base,
    dark: name === 'night',
    colors: {
      ...base.colors,
      primary: c.ink,
      background: c.bg,
      card: c.tile,
      text: c.ink,
      border: c.separator,
      notification: c.alert,
    },
  };

  return (
    <ThemeContext.Provider value={{ name, c }}>
      <NavThemeProvider value={navTheme}>
        <StatusBar style={name === 'night' ? 'light' : 'dark'} />
        {children}
      </NavThemeProvider>
    </ThemeContext.Provider>
  );
}

export const useTheme = () => useContext(ThemeContext);
