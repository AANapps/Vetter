import type { AdvisorTurn } from './testAdvisor';

/**
 * The home chats' history, kept on this device (localStorage): Hire's per company, Work's per company and person
 * (workChatSlot). Each day opens on a new chat: the
 * one from an earlier day is moved into the history, where Search chats finds, opens and deletes it.
 */

// A turn as stored: library tests by id, looked up again when the chat is opened
export type SavedTurn = Omit<AdvisorTurn, 'existing'> & { existingIds?: { testId: string; reason: string }[] };
export interface SavedChat<T extends { role: string; text: string } = SavedTurn> {
  id: string;
  title: string;
  // The day it was last written in (YYYY-MM-DD), and when
  day: string;
  updated: number;
  turns: T[];
}
type AnyChat = SavedChat<{ role: string; text: string }>;

// Work's home chat: each person's own, apart from Hire's company chat
export const workChatSlot = (businessId: string, uid: string) => `work.${businessId}.${uid}`;

const MAX_CHATS = 100;
const MAX_TURNS = 40;
const currentKey = (companyId: string) => `vetter.homeChat.${companyId}`;
const historyKey = (companyId: string) => `vetter.homeChats.${companyId}`;
export const today = () => new Date().toLocaleDateString('en-CA');
export const newChatId = () => `c-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

export const slimTurns = (turns: AdvisorTurn[]): SavedTurn[] =>
  turns.slice(-MAX_TURNS).map(({ existing, ...t }) => ({ ...t, ...(existing?.length && { existingIds: existing.map((e) => ({ testId: e.test.id, reason: e.reason })) }) }));

// The chat's name: what the company first asked
export const chatTitle = (turns: { role: string; text: string }[]) => {
  const first = turns.find((t) => t.role === 'user')?.text.trim().replace(/\s+/g, ' ') ?? '';
  return first ? (first.length > 70 ? `${first.slice(0, 68).trimEnd()}…` : first) : 'New chat';
};

const read = <T,>(key: string): T | null => {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null') as T | null;
  } catch {
    return null;
  }
};
const write = (key: string, value: unknown) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage full or refused (private windows): the chat lasts for this visit
  }
};

export const loadHistory = <T extends { role: string; text: string } = SavedTurn>(companyId: string): SavedChat<T>[] => (read<SavedChat<T>[]>(historyKey(companyId)) ?? []).filter((c) => c?.id && Array.isArray(c.turns));
const saveHistory = (companyId: string, chats: AnyChat[]) =>
  write(historyKey(companyId), [...chats].sort((a, b) => b.updated - a.updated).slice(0, MAX_CHATS));

// Today's chat. One from an earlier day goes into the history and today starts empty (an older save, a bare list of
// turns, counts as today's)
export function loadCurrent<T extends { role: string; text: string } = SavedTurn>(companyId: string): SavedChat<T> {
  const saved = read<SavedChat<T> | T[]>(currentKey(companyId));
  const chat: SavedChat<T> | null = Array.isArray(saved)
    ? saved.length
      ? { id: newChatId(), title: chatTitle(saved), day: today(), updated: Date.now(), turns: saved }
      : null
    : saved?.turns
      ? saved
      : null;
  if (chat && chat.day !== today()) {
    archive(companyId, chat);
    return startFresh<T>(companyId);
  }
  return chat ?? startFresh<T>(companyId);
}

function startFresh<T extends { role: string; text: string }>(companyId: string): SavedChat<T> {
  const chat: SavedChat<T> = { id: newChatId(), title: 'New chat', day: today(), updated: Date.now(), turns: [] };
  write(currentKey(companyId), chat);
  return chat;
}

export function saveCurrent(companyId: string, id: string, turns: AdvisorTurn[]) {
  saveCurrentAs(companyId, id, slimTurns(turns));
}
// Turns already made fit to store
export function saveCurrentAs(companyId: string, id: string, slim: { role: string; text: string }[]) {
  write(currentKey(companyId), { id, title: chatTitle(slim), day: today(), updated: Date.now(), turns: slim });
}

// Into the history (replacing an earlier copy of the same chat); an empty chat isn't kept
export function archive(companyId: string, chat: AnyChat) {
  if (!chat.turns.some((t) => t.role === 'user')) return;
  saveHistory(companyId, [{ ...chat, title: chatTitle(chat.turns) }, ...loadHistory(companyId).filter((c) => c.id !== chat.id)]);
}

export function removeFromHistory(companyId: string, id: string) {
  saveHistory(companyId, loadHistory(companyId).filter((c) => c.id !== id));
}
