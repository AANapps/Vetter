// Out of AI credit (user, 2026-12-22): a chat shows its own top-up link; anywhere else the credit pop-up opens.
// aiFetch reports every 402; a chat that shows the link claims it straight away, so no pop-up comes as well
const OPEN = 'corprax:open-credits';
let claimedAt = 0;

// Opens the credit pop-up (CreditsHost in App), from a chat's link or anywhere else
export const openCredits = () => window.dispatchEvent(new Event(OPEN));

export const onOpenCredits = (fn: () => void) => {
  window.addEventListener(OPEN, fn);
  return () => window.removeEventListener(OPEN, fn);
};

// A chat (or a screen with its own top-up step) is showing the link itself
export const creditShownInChat = () => {
  claimedAt = Date.now();
};

// An AI request came back 402: unless a chat claims it within a moment, the pop-up opens
export const ranOutOfCredit = () => {
  const at = Date.now();
  setTimeout(() => {
    if (claimedAt < at) openCredits();
  }, 800);
};
