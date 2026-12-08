/**
 * A press you can feel (user, 2026-12-08): clicking a big button with a background, a pill button, or a card that
 * switches between options (a tab, e.g. Skills tests / Job simulations) shrinks it slightly and springs it back. One
 * listener for the whole app, so every major button gets it without each one opting in. Small icon buttons, links in
 * text and plain-text buttons are left alone, and nothing moves for people who ask for reduced motion.
 */
const MIN_HEIGHT = 32;
const MIN_WIDTH = 64;

const hasBackground = (el: Element) => {
  const style = getComputedStyle(el);
  const bg = style.backgroundColor;
  const filled = bg !== 'transparent' && !/rgba\(\s*\d+,\s*\d+,\s*\d+,\s*0\s*\)/.test(bg);
  return filled || style.backgroundImage !== 'none';
};

function pressable(target: EventTarget | null): HTMLElement | null {
  if (!(target instanceof Element)) return null;
  const el = target.closest<HTMLElement>('button, [role="tab"], a[role="button"]');
  if (!el || (el as HTMLButtonElement).disabled || el.getAttribute('aria-disabled') === 'true') return null;
  if (el.closest('[data-no-press]')) return null;
  const { width, height } = el.getBoundingClientRect();
  if (height < MIN_HEIGHT || width < MIN_WIDTH) return null;
  return el.getAttribute('role') === 'tab' || hasBackground(el) ? el : null;
}

export function setUpPressEffect() {
  if (typeof window === 'undefined') return;
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)');
  document.addEventListener(
    'pointerdown',
    (e) => {
      if (reduced?.matches || e.button !== 0) return;
      const el = pressable(e.target);
      if (!el) return;
      // Restarts if pressed again mid-bounce
      el.classList.remove('cx-press');
      void el.offsetWidth;
      el.classList.add('cx-press');
    },
    { passive: true, capture: true }
  );
  document.addEventListener('animationend', (e) => {
    if (e.animationName === 'cx-press' && e.target instanceof Element) e.target.classList.remove('cx-press');
  });
}
