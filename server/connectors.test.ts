import { describe, expect, it } from 'vitest';
import { _test, connectors } from './connectors';

describe('one-click connectors', () => {
  it('hides emails, phone and card numbers but keeps dates and order numbers', () => {
    const out = _test.redact('Ann (ann@x.com, +44 7700 900123) paid with 4242 4242 4242 4242 on 2026-11-02T10:00, order #A-7781');
    expect(out).not.toMatch(/ann@x\.com|7700 900123|4242 4242/);
    expect(out).toContain('[email]');
    expect(out).toContain('[phone]');
    expect(out).toContain('[card]');
    expect(out).toContain('2026-11-02');
    expect(out).toContain('#A-7781');
  });

  it('only reads with fixed recipes: monday is a query, never a mutation', () => {
    const call = _test.RECIPES.monday.request({ limit: 5 })!;
    expect(JSON.stringify(call.body)).toMatch(/^\{"query":"query /);
    expect(JSON.stringify(call.body)).not.toMatch(/mutation/);
    for (const r of Object.values(_test.RECIPES)) expect(['GET', 'POST']).toContain(r.request({ limit: 5, sheetId: 'x'.repeat(30) })!.method);
  });

  it('says when it is not set up, and refuses work without the key', async () => {
    expect(((await connectors({ action: 'status' }, {}, undefined)).json as { ready: boolean }).ready).toBe(false);
    expect((await connectors({ action: 'session', provider: 'outlook' }, {}, undefined)).status).toBe(503);
  });
});
