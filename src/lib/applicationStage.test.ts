import { describe, expect, it } from 'vitest';
import { bellNotes, latestStages, stageNews, stageNotification, tellsCandidate } from './applicationStage';
import { LeadStage } from '../types';

const at = (min: number) => new Date(Date.UTC(2026, 11, 30, 9, min)).toISOString();

describe('telling a candidate their stage', () => {
  const notes = [stageNotification('j1', 'sam', 'screening', at(1)), stageNotification('j1', 'sam', 'interview', at(5)), stageNotification('j2', 'sam', 'archived', at(3)), stageNotification('j1', 'ana', 'offer', at(9))];

  it('the latest move on each job counts, and only their own', () => {
    const s = latestStages(notes, 'sam');
    expect([s.j1.stage, s.j2.stage]).toEqual(['interview', 'archived']);
    expect(bellNotes(notes, 'sam').map((n) => n.stage)).toEqual(['interview', 'archived']);
  });

  it('put back to Invited: the page resets and the bell says nothing', () => {
    const all = [...notes, stageNotification('j1', 'sam', 'invited', at(8))];
    expect(latestStages(all, 'sam').j1.stage).toBe('invited');
    expect(bellNotes(all, 'sam').map((n) => n.jobId)).toEqual(['j2']);
  });

  it('tells them every move, but not when an invitation they never took up is archived', () => {
    expect(tellsCandidate('applied', 'interview', true)).toBe(true);
    expect(tellsCandidate('interview', 'interview', true)).toBe(false);
    expect(tellsCandidate('applied', 'archived', true)).toBe(true);
    expect(tellsCandidate('invited', 'archived', false)).toBe(false);
    expect(tellsCandidate('interview', 'archived', false)).toBe(true);
  });

  it('carries no reason, note or rating, and every stage has words', () => {
    expect(Object.keys(notes[2]).sort()).toEqual(['createdAt', 'id', 'jobId', 'kind', 'read', 'stage', 'userId']);
    for (const s of ['applied', 'screening', 'interview', 'offer', 'hired', 'archived'] as LeadStage[]) {
      const { text, next } = stageNews(s, 'Fernway', 'Analyst');
      expect(text).toContain('Fernway');
      expect(next).not.toBe('');
    }
  });
});
