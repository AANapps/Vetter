import { afterEach, describe, expect, it, vi } from 'vitest';
import { clientSeen } from './clientSeen';

const env = { VETTER_SERVER_EMAIL: 'server@example.com', VETTER_SERVER_PASSWORD: 'x', VITE_FIREBASE_API_KEY: 'k', FIREBASE_PROJECT_ID: 'p' };
const id = 'a'.repeat(24);
const reply = (status: number, json: unknown) => new Response(JSON.stringify(json), { status });
// Signs the server in, then answers the write
function firestore(answer: () => Response) {
  const writes: any[] = [];
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    if (url.includes('signInWithPassword')) return reply(200, { idToken: 't', localId: 'u', expiresIn: '3600' });
    expect(url).toMatch(/documents:commit$/);
    writes.push(...JSON.parse(String(init.body)).writes);
    return answer();
  });
  return writes;
}
afterEach(() => vi.unstubAllGlobals());

describe('clientSeen', () => {
  it('counts an open and touches nothing else on the link', async () => {
    const writes = firestore(() => reply(200, {}));
    expect((await clientSeen({ id, step: 'opened' }, env)).json).toEqual({ counted: true });
    expect(writes).toHaveLength(1);
    expect(writes[0]).toMatchObject({
      update: { name: `projects/p/databases/(default)/documents/clientSims/${id}`, fields: { seen: { mapValue: { fields: { openedAt: { stringValue: expect.any(String) } } } } } },
      updateMask: { fieldPaths: ['seen.openedAt'] },
      updateTransforms: [{ fieldPath: 'seen.opens', increment: { integerValue: '1' } }],
      currentDocument: { exists: true },
    });
  });
  it('starting and finishing only add their time', async () => {
    const writes = firestore(() => reply(200, {}));
    await clientSeen({ id, step: 'started' }, env);
    await clientSeen({ id, step: 'finished' }, env);
    expect(writes.map((w) => [w.updateMask.fieldPaths, w.updateTransforms])).toEqual([[['seen.startedAt'], []], [['seen.finishedAt'], []]]);
  });
  it('a deleted link is not brought back', async () => {
    firestore(() => reply(404, { error: { status: 'NOT_FOUND' } }));
    expect((await clientSeen({ id, step: 'opened' }, env)).status).toBe(404);
  });
  it('refuses anything that is not a link or a step, without writing', async () => {
    const writes = firestore(() => reply(200, {}));
    for (const body of [null, {}, { id, step: 'constructor' }, { id: '../users/x', step: 'opened' }]) expect((await clientSeen(body, env)).status).toBe(400);
    expect(writes).toEqual([]);
  });
});
