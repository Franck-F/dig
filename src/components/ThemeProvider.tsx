'use client';

import { createContext, useCallback, useContext, useEffect, useState } from 'react';

type Theme = 'light' | 'dark';

type ThemeContextValue = {
  theme: Theme;
  toggleTheme: () => void;
  setTheme: (t: Theme) => void;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

const STORAGE_KEY = 'digizelle-theme';

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<Theme>('light');
  // Track whether we've already pulled an initial value, so that toggling
  // consent later doesn't clobber the user's current in-session theme.
  const [didInit, setDidInit] = useState(false);

  // Restore an explicit theme choice. With no saved choice the default is
  // light; the operating system preference is deliberately not inferred.
  // SSR has no DOM/localStorage; the post-mount effect is the only
  // place we can read them, hence setState-in-effect is intrinsic.
  useEffect(() => {
    if (didInit) return;
    if (typeof window === 'undefined') return;

    try {
      const saved = window.localStorage.getItem(STORAGE_KEY) as Theme | null;
      if (saved === 'dark' || saved === 'light') {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- localStorage theme → state sync
        setThemeState(saved);
        setDidInit(true);
        return;
      }
    } catch {
      // Storage can be unavailable in restricted browser contexts.
    }
    setDidInit(true);
  }, [didInit]);

  // The theme is an explicit, local appearance choice. Apply it to the whole
  // document and keep it across navigation and reloads.
  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.body.classList.toggle('dz-theme-dark', theme === 'dark');
    document.documentElement.dataset.theme = theme;

    if (didInit) {
      try {
        window.localStorage.setItem(STORAGE_KEY, theme);
      } catch {
        /* noop */
      }
    }
  }, [theme, didInit]);

  const setTheme = useCallback((t: Theme) => setThemeState(t), []);
  const toggleTheme = useCallback(() => setThemeState((t) => (t === 'dark' ? 'light' : 'dark')), []);

  return <ThemeContext.Provider value={{ theme, setTheme, toggleTheme }}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used inside <ThemeProvider>');
  return ctx;
}
