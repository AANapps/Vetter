// What a new password needs, ticked off as it's typed (sign-up, affiliates, and changing it in Settings)
export const passwordRules = (p: string) => [
  { ok: p.length >= 8, text: 'At least 8 characters' },
  { ok: /\p{Lu}/u.test(p), text: 'An uppercase letter' },
  { ok: /\p{Ll}/u.test(p), text: 'A lowercase letter' },
  { ok: /\d/.test(p), text: 'A number' },
  { ok: /[^\p{L}\p{N}\s]/u.test(p), text: 'A symbol, e.g. ! ? # &' },
];
export const passwordOk = (p: string) => passwordRules(p).every((r) => r.ok);
export const PASSWORD_HELP = 'Use a password of at least 8 characters, with an uppercase letter, a lowercase letter, a number and a symbol.';
