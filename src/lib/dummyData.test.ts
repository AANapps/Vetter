import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { exampleRows } from './dummyData';
import { LeaderboardTable } from '../components/LeaderboardTable';

describe('example people on leaderboards', () => {
  it('are the same each visit, never twice on a board, and always below the real people', () => {
    for (const id of ['test-da-sql', 'test-da-sim', 'test-sim-dev-01']) {
      const rows = exampleRows(id, 5, 40);
      expect(rows).toEqual(exampleRows(id, 5, 40));
      expect(new Set(rows.map((r) => r.name)).size).toBe(5);
      expect(rows.every((r, i) => r.score < (i ? rows[i - 1].score : 40))).toBe(true);
    }
  });
  afterEach(() => vi.unstubAllGlobals());
  it('fill the places after the open one, with one line saying they are examples, and go when switched off', () => {
    const rows = (saved: string) => {
      vi.stubGlobal('localStorage', { getItem: (k: string) => (k === 'corprax-dummy-data' ? saved : null), setItem: () => {} });
      const html = renderToString(createElement(LeaderboardTable, { entries: [], slots: 5, testId: 'test-da-sql' }));
      return { examples: html.split('data-ref="example-row"').length - 1, notes: html.split('data-ref="example-note"').length - 1 };
    };
    expect(rows('{}')).toEqual({ examples: 4, notes: 1 });
    expect(rows('{"leaderboards":false}')).toEqual({ examples: 0, notes: 0 });
  });
});
