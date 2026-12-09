import { useContext, useState } from 'react';
import {
  ThemeContext,
  applyThemeToDocument,
  persistTheme,
  readStoredTheme,
  type ThemeContextValue,
  type ThemeMode,
} from './themeContext';

export function useTheme(): ThemeContextValue {
  const context = useContext(ThemeContext);
  const [fallbackTheme, setFallbackTheme] = useState<ThemeMode>(() => readStoredTheme());

  if (context) {
    return context;
  }

  // Graceful fallback for isolated unit tests rendering shell/components without ThemeProvider
  return {
    theme: fallbackTheme,
    setTheme: (nextTheme: ThemeMode) => {
      setFallbackTheme(nextTheme);
      applyThemeToDocument(nextTheme);
      persistTheme(nextTheme);
    },
    toggleTheme: () => {
      const nextTheme: ThemeMode = fallbackTheme === 'dark' ? 'light' : 'dark';
      setFallbackTheme(nextTheme);
      applyThemeToDocument(nextTheme);
      persistTheme(nextTheme);
    },
  };
}
