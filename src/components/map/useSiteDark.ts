import { useEffect, useState } from 'react';

// Whether the site is in dark mode right now (src/lib/theme.ts puts .dark on <html>), following changes as they happen
export function useSiteDark(): boolean {
  const read = () => document.documentElement.classList.contains('dark');
  const [dark, setDark] = useState(read);
  useEffect(() => {
    const obs = new MutationObserver(() => setDark(read()));
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => obs.disconnect();
  }, []);
  return dark;
}
