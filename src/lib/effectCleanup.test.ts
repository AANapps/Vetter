import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

// An effect written as `useEffect(() => el.scrollIntoView())` hands React whatever the call returns as its cleanup.
// Newer Chrome returns a Promise from scrollIntoView, and React then crashes calling it ("l is not a function": the
// Agents page went white, 2026-12-14). Calls like these go in a block body.
const RISKY = /use(Layout)?Effect\(\(\) => [^{(][^,]*\.(scrollIntoView|scrollTo|scrollBy|scroll|focus|play|refresh|requestFullscreen)\(/;

const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : /\.tsx?$/.test(f) ? [p] : [];
  });

describe('effects', () => {
  it('never return what a DOM call or promise gives back', () => {
    const bad = files('src').filter((f) => !f.endsWith('.test.ts')).flatMap((f) =>
      readFileSync(f, 'utf8')
        .split('\n')
        .map((line, i) => (RISKY.test(line) ? `${f}:${i + 1}` : ''))
        .filter(Boolean)
    );
    expect(bad).toEqual([]);
  });
});
