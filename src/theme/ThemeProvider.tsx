import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';

import {
  DEFAULT_THEME_ID,
  THEME_LIST,
  THEMES,
  type ThemeId,
  type ThemeTokens,
} from './themeTokens';

export interface ThemeContextValue {
  readonly theme: ThemeTokens;
  readonly themeId: ThemeId;
  readonly setThemeId: (id: ThemeId) => void;
  readonly themes: readonly ThemeTokens[];
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export interface ThemeProviderProps {
  readonly initialThemeId?: ThemeId;
  readonly themeId?: ThemeId;
  readonly children: ReactNode;
}

export function ThemeProvider({
  initialThemeId = DEFAULT_THEME_ID,
  themeId: controlledThemeId,
  children,
}: ThemeProviderProps) {
  const [internalThemeId, setInternalThemeId] = useState<ThemeId>(initialThemeId);

  const activeThemeId = controlledThemeId ?? internalThemeId;

  const setThemeId = useCallback((id: ThemeId) => {
    setInternalThemeId(id);
  }, []);

  const value = useMemo<ThemeContextValue>(
    () => ({
      theme: THEMES[activeThemeId],
      themeId: activeThemeId,
      setThemeId,
      themes: THEME_LIST,
    }),
    [activeThemeId, setThemeId],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const context = useContext(ThemeContext);
  if (context === null) {
    throw new Error('useTheme must be used within a ThemeProvider.');
  }
  return context;
}
