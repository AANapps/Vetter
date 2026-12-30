import { describe, expect, it } from 'vitest';
import { bellNotes, latestStages, stageDone, stageNews, stageNotification, stageOnJob, tellsCandidate, isRecentMoveUp, movedUp } from './applicationStage';
import { LeadStage } from '../types';

const at = (min: number) => new Date(Date.UTC(2026, 11, 30, 9, min)).toISOString();

describe('telling a candidate their stage', () => {
  const notes = [stageNotification('j1', 'sam', 'screening', false, at(1)), stageNotification('j1', 'sam', 'interview', false, at(5)), stageNotification('j2', 'sam', 'archived', false, at(3)), stageNotification('j1', 'ana', 'offer', false, at(9))];

  it('the latest move on each job counts, and only their own', () => {
    const s = latestStages(notes, 'sam');
    expect([s.j1.stage, s.j2.stage]).toEqual(['interview', 'archived']);
    expect(bellNotes(notes, 'sam').map((n) => n.stage)).toEqual(['interview', 'archived']);
  });

  it('put back to Invited: the page resets and the bell says nothing', () => {
    const all = [...notes, stageNotification('j1', 'sam', 'invited', false, at(8))];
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

  it('congratulates a move up, never a move back or a closed application', () => {
    expect([movedUp('invited', 'screening'), movedUp('applied', 'interview'), movedUp('offer', 'hired')]).toEqual([true, true, true]);
    expect([movedUp('offer', 'interview'), movedUp('interview', 'archived'), movedUp('invited', 'applied'), movedUp('screening', 'invited')]).toEqual([false, false, false, false]);
    expect(stageNews('interview', 'Fernway', 'Analyst', true).text).toBe('Congratulations! Fernway moved you to Interview for Analyst');
    expect(stageNews('interview', 'Fernway', 'Analyst').text).not.toContain('Congratulations');
    const n = stageNotification('j1', 'sam', 'offer', true, at(1));
    expect(isRecentMoveUp(n, Date.parse(at(9)))).toBe(true);
    expect(isRecentMoveUp(n, Date.parse(at(1)) + 15 * 86400000)).toBe(false);
  });

  it('knows where they stand on a job and which steps are finished', () => {
    const moved = stageNotification('j1', 'sam', 'interview', true, at(1));
    expect([stageOnJob(true), stageOnJob(false), stageOnJob(true, moved), stageOnJob(true, { ...moved, stage: 'invited' })]).toEqual(['applied', undefined, 'interview', 'applied']);
    const done = (stage: LeadStage | undefined, applied: boolean) => (['applied', 'screening', 'interview', 'offer', 'hired'] as LeadStage[]).filter((s) => stageDone(s, stage, applied)).length;
    expect([done(undefined, false), done('applied', true), done('interview', true), done('interview', false), done('hired', true), done('archived', true)]).toEqual([0, 1, 2, 1, 5, 0]);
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
