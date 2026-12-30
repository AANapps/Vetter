/**
 * Pop-ups close on a click outside them. The browser also calls it a click outside when the mouse is pressed inside and
 * let go outside, as when highlighting a field's text and dragging past the edge, and what was typed went with the
 * pop-up (user, 2026-12-30). So a click on a pop-up's backdrop only counts when it was both pressed and let go on it.
 */
export function setUpBackdropPress() {
  let pressed: EventTarget | null = null;
  let released: EventTarget | null = null;
  window.addEventListener('mousedown', (e) => ((pressed = e.target), (released = null)), true);
  window.addEventListener('mouseup', (e) => (released = e.target), true);
  window.addEventListener(
    'click',
    (e) => {
      const at = e.target;
      // No mouse behind it (a key, or a script): let it through
      if (!e.detail || !(at instanceof HTMLElement) || !at.matches('.fixed.inset-0')) return;
      if (pressed !== at || released !== at) e.stopPropagation();
    },
    true
  );
}
