import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { getLeaderboard, getSampleEntries } from './leaderboard';
import { LeaderboardTable } from '../components/LeaderboardTable';
import type { User } from '../types';

const person = (id: string, score: number) => ({ id, name: id, testResults: [{ testId: 't1', score, completedAt: '2026-12-01' }] }) as unknown as User;

describe('leaderboards', () => {
  it('rank real people only, never the sample candidates', () => {
    const board = getLeaderboard('t1', [person('cand-sample-01', 99), person('real', 50)]);
    expect(board.map((e) => [e.candidate.id, e.rank])).toEqual([['real', 1]]);
  });
  it('fill spare places with sample candidates, below everyone real and marked S', () => {
    const people = [person('cand-sample-01', 99), person('real', 50)];
    const show = (slots: number) => renderToString(createElement(LeaderboardTable, { entries: getLeaderboard('t1', people), samples: getSampleEntries('t1', people), slots }));
    const html = show(5);
    expect(html.indexOf('>real<')).toBeLessThan(html.indexOf('>cand-sample-01<'));
    // Also what makes the footer show "S = sample"
    expect(html).toContain('data-sample');
    expect(html.split('title="Sample profile"').length - 1).toBe(1);
    // A board full of real people has no samples
    expect(show(1)).not.toContain('cand-sample-01');
  });
  it('with nobody on them, offer first place and show nobody', () => {
    const html = renderToString(createElement(LeaderboardTable, { entries: [], slots: 5 }));
    expect(html).toContain('Be the first to rank');
    expect(html.split('>Open<').length - 1).toBe(4);
  });
});
