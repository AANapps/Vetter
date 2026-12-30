import { describe, expect, it } from 'vitest';
import { STANDARD_ASSESSMENTS } from '../data/mockData';
import { isJobSim } from '../types';
import { forGuest, guestCanTake } from './guestResult';

describe('tests without an account', () => {
  it('every library job simulation can be taken from a link before signing up, without its AI', () => {
    const sims = STANDARD_ASSESSMENTS.filter(isJobSim);
    expect(sims.length).toBeGreaterThan(0);
    for (const s of sims) {
      expect(guestCanTake(s), s.id).toBe(true);
      const apps = forGuest(s).questions.flatMap((q) => q.desktop?.apps ?? []);
      expect(apps.filter((a) => ['ai', 'agents', 'aiworkspace'].includes(a)), s.id).toEqual([]);
    }
  });
  it('a test about using live AI still needs one', () => {
    expect(STANDARD_ASSESSMENTS.filter((t) => t.category === 'AI at Work').some(guestCanTake)).toBe(false);
    expect(guestCanTake(STANDARD_ASSESSMENTS.find((t) => t.id === 'test-da-ai')!)).toBe(false);
  });
});
