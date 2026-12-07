import { beforeEach, describe, expect, it, vi } from 'vitest';
import { archive, loadCurrent, loadHistory, removeFromHistory, saveCurrent } from './chatHistory';

const store = new Map<string, string>();
vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) });

describe('home chat history', () => {
  beforeEach(() => store.clear());

  it("moves yesterday's chat into the history and starts today empty", () => {
    store.set('vetter.homeChat.b1', JSON.stringify({ id: 'old', title: '', day: '2000-01-01', updated: 1, turns: [{ role: 'user', text: 'Test a data analyst on ClickData' }] }));
    const today = loadCurrent('b1');
    expect(today.turns).toEqual([]);
    expect(today.id).not.toBe('old');
    expect(loadHistory('b1').map((c) => [c.id, c.title])).toEqual([['old', 'Test a data analyst on ClickData']]);
  });

  it("keeps today's chat, and an old bare list counts as today's", () => {
    store.set('vetter.homeChat.b1', JSON.stringify([{ role: 'user', text: 'hi' }]));
    const chat = loadCurrent('b1');
    saveCurrent('b1', chat.id, [{ role: 'user', text: 'hi' }]);
    expect(loadCurrent('b1').turns).toHaveLength(1);
    expect(loadHistory('b1')).toEqual([]);
  });

  it('skips empty chats, replaces copies, deletes', () => {
    archive('b1', { id: 'a', title: '', day: 'd', updated: 1, turns: [] });
    expect(loadHistory('b1')).toEqual([]);
    archive('b1', { id: 'a', title: '', day: 'd', updated: 1, turns: [{ role: 'user', text: 'one' }] });
    archive('b1', { id: 'a', title: '', day: 'd', updated: 2, turns: [{ role: 'user', text: 'two' }] });
    expect(loadHistory('b1').map((c) => c.title)).toEqual(['two']);
    removeFromHistory('b1', 'a');
    expect(loadHistory('b1')).toEqual([]);
  });
});
