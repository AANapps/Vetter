import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { connections, safeUrl, seal, testConnection, unseal } from './connections';

describe('connection credentials', () => {
  it('seal and unseal round-trip, and a different key cannot open it', () => {
    const key = randomBytes(32);
    const sealed = seal('sk-live-123456', key);
    expect(sealed).toMatch(/^v1:/);
    expect(sealed).not.toContain('sk-live');
    expect(unseal(sealed, key)).toBe('sk-live-123456');
    expect(() => unseal(sealed, randomBytes(32))).toThrow();
  });

  it('refuses to seal without the server key, and says what is missing', async () => {
    const r = await connections({ action: 'seal', secret: 'x' }, {}, undefined);
    expect(r.status).toBe(503);
    expect((r.json as { detail: string }).detail).toMatch(/CONNECTION_SECRET_KEY/);
    const ok = await connections({ action: 'seal', secret: 'abcd1234' }, { CONNECTION_SECRET_KEY: randomBytes(32).toString('base64') }, undefined);
    expect((ok.json as { hint: string }).hint).toBe('…1234');
  });
});

describe('only public https addresses are called', () => {
  it.each(['http://example.com', 'https://localhost/x', 'https://127.0.0.1/', 'https://10.1.2.3/', 'https://169.254.169.254/latest/meta-data', 'https://192.168.0.10/', 'https://[::1]/', 'https://metadata.google.internal/'])('refuses %s', async (u) => {
    await expect(safeUrl(u)).rejects.toThrow();
  });
  it('accepts a public address', async () => {
    await expect(safeUrl('https://1.1.1.1/')).resolves.toBeInstanceOf(URL);
  });
  it('databases say they need a connector instead of pretending to connect', async () => {
    const r = await testConnection({ kind: 'database', url: 'https://db.example.com' }, {});
    expect(r.state).toBe('not-supported');
  });
});
