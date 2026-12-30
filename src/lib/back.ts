import { useEffect, useRef } from 'react';

// Back buttons go to the page the person was actually on before, like the browser's back, and only fall back to a
// page's usual parent (e.g. All tests) when there is nothing in Corprax to go back to, such as a shared link opened
// straight. Each page Corprax adds to the history records how many steps into the app it is
const depth = (): number => (typeof history.state?.vetterDepth === 'number' ? history.state.vetterDepth : 0);

export const pushPage = (url: string) => history.pushState({ vetterDepth: depth() + 1 }, '', url);
// Swapping the address in place keeps the step count, so back still knows where it is
export const replacePage = (url: string) => history.replaceState(history.state, '', url);

export const backOr = (fallback: () => void) => (depth() > 0 ? history.back() : fallback());

const layerOf = (): number => (typeof history.state?.layer === 'number' ? history.state.layer : 0);

// Something that covers the whole screen without an address of its own (a test and the pages before it): the browser's
// back closes it and shows the page under it, rather than moving that page while it stays up (user, 2026-12-30). onBack
// returns false to stay open. Closed any other way, its step in the history goes with it
export function useBackCloses(onBack: () => boolean) {
  const latest = useRef(onBack);
  latest.current = onBack;
  useEffect(() => {
    const layer = layerOf() + 1;
    const push = () => history.pushState({ vetterDepth: depth() + 1, layer }, '', window.location.href);
    push();
    const onPop = () => {
      // Still on this one, or on one over it that just closed
      if (layerOf() >= layer) return;
      if (!latest.current()) push();
    };
    window.addEventListener('popstate', onPop);
    return () => {
      window.removeEventListener('popstate', onPop);
      if (layerOf() === layer) history.back();
    };
  }, []);
}
