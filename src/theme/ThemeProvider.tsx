import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { Platform, useColorScheme } from 'react-native';
import { colorScheme as nativeWindColorScheme } from 'nativewind';
import { themes, type ThemeTokens } from './colors';

export type ThemeMode = 'system' | 'light' | 'dark';
export type ThemeScheme = 'light' | 'dark';

export interface ThemeContextValue {
  mode: ThemeMode;
  scheme: ThemeScheme;
  colors: ThemeTokens;
  setMode: (mode: ThemeMode) => void;
}

export const ThemeContext = createContext<ThemeContextValue>({
  mode: 'dark',
  scheme: 'dark',
  colors: themes.dark,
  setMode: () => {},
});

export interface ThemeProviderProps {
  children: React.ReactNode;
  initialMode?: ThemeMode;
  onModeChange?: (mode: ThemeMode) => void;
}

export function ThemeProvider({
  children,
  initialMode = 'dark',
  onModeChange,
}: ThemeProviderProps) {
  const [internalMode, setInternalMode] = useState<ThemeMode>(initialMode);
  const [prevInitialMode, setPrevInitialMode] = useState<ThemeMode>(initialMode);
  const systemScheme = useColorScheme();

  if (initialMode !== prevInitialMode) {
    setPrevInitialMode(initialMode);
    setInternalMode(initialMode);
  }

  const setMode = useCallback(
    (newMode: ThemeMode) => {
      setInternalMode(newMode);
      onModeChange?.(newMode);
    },
    [onModeChange],
  );

  const scheme: ThemeScheme =
    internalMode === 'system'
      ? systemScheme === 'light'
        ? 'light'
        : 'dark'
      : internalMode === 'light'
        ? 'light'
        : 'dark';

  // On native, pass `'system'` when mode is `'system'` so NativeWind calls
  // `Appearance.setColorScheme('unspecified')` and restores OS theme tracking
  // after an explicit `'dark'` or `'light'` override. On web, pass the resolved
  // scheme so `.dark` on `<html>` stays in sync with `scheme`.
  const nativeWindTarget: ThemeMode = Platform.OS === 'web' ? scheme : internalMode;

  useEffect(() => {
    try {
      nativeWindColorScheme?.set?.(nativeWindTarget);
    } catch {
      // Guarded for test/SSR environments where NativeWind's runtime is unavailable.
    }
  }, [nativeWindTarget]);

  const colors = themes[scheme];

  return (
    <ThemeContext.Provider value={{ mode: internalMode, scheme, colors, setMode }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}
