import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { getLeaderboard } from './leaderboard';
import { LeaderboardTable } from '../components/LeaderboardTable';
import type { User } from '../types';

const person = (id: string, score: number) => ({ id, name: id, testResults: [{ testId: 't1', score, completedAt: '2026-12-01' }] }) as unknown as User;

describe('leaderboards', () => {
  it('rank real people only, never the sample candidates', () => {
    const board = getLeaderboard('t1', [person('cand-sample-01', 99), person('real', 50)]);
    expect(board.map((e) => [e.candidate.id, e.rank])).toEqual([['real', 1]]);
  });
  it('with nobody on them, offer first place and show nobody', () => {
    const html = renderToString(createElement(LeaderboardTable, { entries: [], slots: 5 }));
    expect(html).toContain('Be the first to rank');
    expect(html.split('>Open<').length - 1).toBe(4);
  });
});
