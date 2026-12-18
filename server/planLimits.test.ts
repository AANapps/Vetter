import { describe, expect, it } from 'vitest';
import { overLimit } from './planLimits';

describe('overLimit', () => {
  const jobs = [{ id: 'c', at: '2026-12-03' }, { id: 'a', at: '2026-12-01' }, { id: 'b', at: '2026-12-02' }];
  it('keeps the oldest up to the limit and returns the newest past it', () => {
    expect(overLimit(jobs, 1, (j) => j.at).map((j) => j.id)).toEqual(['b', 'c']);
    expect(overLimit(jobs, 3, (j) => j.at)).toEqual([]);
  });
  it('keeps everything with no limit', () => {
    expect(overLimit(jobs, Infinity, (j) => j.at)).toEqual([]);
  });
  it('a limit of none takes everything', () => {
    expect(overLimit(jobs, 0, (j) => j.at)).toHaveLength(3);
  });
});
