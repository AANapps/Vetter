import { describe, expect, it } from 'vitest';
import { jobTestProgress, openAttempts } from './jobTests';

describe('openAttempts', () => {
  it('does not count a start whose result came in, even if the finished mark was lost', () => {
    const job = { testIds: ['t1'], invitations: [{ candidateId: 'c', attempts: [{ testId: 't1', startedAt: '2026-12-12T10:00:00.000Z' }] }] } as never;
    const done = { id: 'c', testResults: [{ testId: 't1', completedAt: '2026-12-12', completedTime: '2026-12-12T10:20:00.000Z', score: 70 }] } as never;
    const left = { id: 'c', testResults: [] } as never;
    expect(openAttempts(job, done)).toHaveLength(0);
    expect(openAttempts(job, left)).toHaveLength(1);
  });
});

describe('jobTestProgress with one try', () => {
  it('counts the submitted result even when its start was never marked finished', () => {
    const job = { testIds: ['t1'], maxAttempts: 1, invitations: [{ candidateId: 'c', attempts: [{ testId: 't1', startedAt: '2026-12-12T10:00:00.000Z' }] }] } as never;
    const cand = { id: 'c', testResults: [{ testId: 't1', completedAt: '2026-12-12', completedTime: '2026-12-12T10:20:00.000Z', score: 70 }] } as never;
    expect(jobTestProgress(job, cand).scores.t1).toBe(70);
  });
});
