/**
 * Saving to this browser's storage when it may be full. Storage is shared by the whole site (about 5 MB), and big
 * things (the AI test builder's draft, a long chat history) can fill it, after which every save quietly fails. When a
 * save fails, room is made from what can be rebuilt or spared, oldest first, and the save is tried again:
 * 1. older home chats beyond the latest 10 (today's chat is kept);
 * 2. the AI test builder's saved session (its drafts are also autosaved to the account).
 * Returns whether it was saved.
 */
const tryWrite = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
};

const keysStarting = (prefix: string) => {
  const out: string[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k?.startsWith(prefix)) out.push(k);
  }
  return out;
};

const MAKE_ROOM: (() => void)[] = [
  () => {
    for (const k of keysStarting('vetter.homeChats.')) {
      try {
        const chats = JSON.parse(localStorage.getItem(k) ?? '[]') as { updated?: number }[];
        if (Array.isArray(chats) && chats.length > 10) localStorage.setItem(k, JSON.stringify([...chats].sort((a, b) => (b.updated ?? 0) - (a.updated ?? 0)).slice(0, 10)));
      } catch {
        localStorage.removeItem(k);
      }
    }
  },
  () => keysStarting('vetter.builder.').forEach((k) => localStorage.removeItem(k)),
];

export function saveToStorage(key: string, value: string): boolean {
  try {
    if (tryWrite(key, value)) return true;
    for (const free of MAKE_ROOM) {
      free();
      if (tryWrite(key, value)) return true;
    }
  } catch {
    /* storage refused (private windows) */
  }
  console.warn(`[storage] couldn't save ${key}: this browser's storage is full`);
  return false;
}
