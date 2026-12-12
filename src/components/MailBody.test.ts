import { describe, expect, it } from 'vitest';
import { mailBlocks } from './MailBody';

describe('mail layout', () => {
  it('splits greeting, lists and sign-off', () => {
    const b = mailBlocks('Morning Alex,\n\nTwo bugs from support:\n• Search finds nothing\n• Under £20 misses £20\n\nPlease add a test.\n\nThanks!\nMaya');
    expect(b.map((x) => x.kind)).toEqual(['greeting', 'p', 'list', 'p', 'signoff']);
    expect(b[2].lines).toEqual(['Search finds nothing', 'Under £20 misses £20']);
  });
  it('splits a wall of text and spots a bare signature', () => {
    const long = 'One thing. '.repeat(40).trim();
    const b = mailBlocks(`Hi,\n\n${long}\n\nLena`);
    expect(b.filter((x) => x.kind === 'p').length).toBeGreaterThan(5);
    expect(b.at(-1)).toEqual({ kind: 'signoff', lines: ['Lena'] });
  });
});
