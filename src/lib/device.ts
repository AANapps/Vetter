// A phone (not a tablet or computer): iPhone, iPod, Android phones, or any small touch-only screen. Tests are made
// for a computer: phones can't go full screen (iPhone) and a job simulation's desktop doesn't fit on them.
export const isPhone = (): boolean => {
  if (typeof navigator === 'undefined' || typeof window === 'undefined') return false;
  const ua = navigator.userAgent;
  if (/iPhone|iPod/i.test(ua) || (/Android/i.test(ua) && /Mobile/i.test(ua))) return true;
  const touchOnly = window.matchMedia?.('(pointer: coarse)').matches && !window.matchMedia?.('(pointer: fine)').matches;
  return !!touchOnly && Math.min(window.screen.width, window.screen.height) < 600;
};
