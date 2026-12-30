import { describe, expect, it, vi } from 'vitest';
import { answered, withRetry } from './firebase';

describe('a poor connection', () => {
  it('an empty answer without a connection is not an answer; data, or an answer from the server, is', () => {
    expect(answered({ metadata: { fromCache: true } }, false)).toBe(false);
    expect(answered({ metadata: { fromCache: true } }, true)).toBe(true);
    expect(answered({ metadata: { fromCache: false } }, false)).toBe(true);
  });

  it('tries a read again while offline, and gives up at once on a refusal', async () => {
    const offline = Object.assign(new Error('offline'), { code: 'unavailable' });
    const read = vi.fn().mockRejectedValueOnce(offline).mockRejectedValueOnce(offline).mockResolvedValue('saved');
    await expect(withRetry(read, 5, 1)).resolves.toBe('saved');
    expect(read).toHaveBeenCalledTimes(3);
    const refused = vi.fn().mockRejectedValue(Object.assign(new Error('no'), { code: 'permission-denied' }));
    await expect(withRetry(refused, 5, 1)).rejects.toThrow('no');
    expect(refused).toHaveBeenCalledTimes(1);
  });
});
