import { useEffect, useState } from 'react';

/**
 * State that survives a refresh of this tab (sessionStorage), so a page reopens exactly where it was: the Company Map's
 * area, the Team or Training tab (user, 2026-12-20: a refresh must land on the same page). allowed: values still valid;
 * anything else saved falls back to the start value.
 */
export function useSessionState<T extends string>(key: string, initial: T, allowed?: readonly T[]) {
  const [value, setValue] = useState<T>(() => {
    try {
      const saved = sessionStorage.getItem(`corprax.page.${key}`) as T | null;
      return saved !== null && (!allowed || allowed.includes(saved)) ? saved : initial;
    } catch {
      return initial;
    }
  });
  useEffect(() => {
    try {
      sessionStorage.setItem(`corprax.page.${key}`, value);
    } catch {
      // Private mode: kept for this visit only
    }
  }, [key, value]);
  return [value, setValue] as const;
}
