import { describe, expect, it } from 'vitest';
import { START, cheer, step, type Mood, type Rax } from './mascot';

const live = (r: Rax, seconds: number, mood: Mood, corner = false, seen: Rax[] = []) => {
  let n = 1;
  const rand = () => (n = (n * 16807) % 2147483647) / 2147483647;
  for (let t = 0; t < seconds; t += 1 / 60) seen.push((r = step(r, 1 / 60, mood, 400, 30, corner, rand)));
  return { r, seen };
};

describe('the mascot', () => {
  it('strolls both ways and rests, never leaving its track', () => {
    const { seen } = live(START, 120, 'rest');
    expect(new Set(seen.map((r) => r.move))).toEqual(new Set(['idle', 'walk']));
    expect(new Set(seen.filter((r) => r.move === 'walk').map((r) => r.left)).size).toBe(2);
    expect(seen.every((r) => r.x >= 0 && r.x <= 400)).toBe(true);
  });
  it('stops to read along, and in a search box goes to the far end first', () => {
    expect(live({ ...START, x: 100, to: 300 }, 0.1, 'typing').r).toMatchObject({ move: 'read', x: 100 });
    expect(live({ ...START, x: 100, to: 100 }, 20, 'typing', true).r).toMatchObject({ move: 'read', x: 400 });
  });
  it('paces and thinks while the AI works, and finishes a hop first', () => {
    const { seen } = live(START, 20, 'busy');
    expect(new Set(seen.map((r) => r.move))).toEqual(new Set(['idle', 'walk', 'think'].filter((m) => m !== 'idle')));
    expect(live(cheer(START), 0.3, 'busy').r.move).toBe('hop');
    expect(live(cheer(START), 1, 'rest').r.move).not.toBe('hop');
  });
  it('comes back in when the box gets narrower', () => {
    expect(step({ ...START, x: 390, to: 390 }, 0.01, 'rest', 100, 30, false).x).toBe(100);
  });
});
