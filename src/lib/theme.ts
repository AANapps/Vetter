import { useState } from 'react';

/**
 * Light or dark: what the person picked, kept in this browser; light until they pick (not the device's setting). The class is
 * set on <html> before the app loads (index.html), so the page never flashes the wrong colours; dark.css rules in
 * src/index.css do the rest.
 */
export type Theme = 'light' | 'dark';
const KEY = 'vetter:theme';


function saved(): Theme | null {
  try {
    const v = localStorage.getItem(KEY);
    return v === 'light' || v === 'dark' ? v : null;
  } catch {
    return null;
  }
}

function apply(theme: Theme, animate: boolean) {
  const root = document.documentElement;
  if (animate) {
    root.classList.add('theme-switching');
    window.setTimeout(() => root.classList.remove('theme-switching'), 250);
  }
  root.classList.toggle('dark', theme === 'dark');
}

export function useTheme(): [Theme, (theme: Theme) => void] {
  const [theme, setThemeState] = useState<Theme>(() => saved() ?? 'light');
  const setTheme = (next: Theme) => {
    try {
      localStorage.setItem(KEY, next);
    } catch {
      // Not kept (private mode): it still changes for this visit
    }
    setThemeState(next);
    apply(next, true);
  };
  return [theme, setTheme];
}
