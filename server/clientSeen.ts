import { whoIsAsking } from './credits.js';
import { patchDoc } from './firestoreRest.js';

/**
 * A client link was opened, started or finished (user, 2026-12-23), shown in Admin → Client links. Clients have no
 * account, so the server writes it, onto the link's own record (clientSims/{id}.seen, src/lib/clientSims.ts). Only that
 * it happened and when: never answers or a score. The Corprax team's own visits aren't counted.
 */
type Env = Record<string, string | undefined>;
const STEPS: Record<string, string> = { opened: 'openedAt', started: 'startedAt', finished: 'finishedAt' };

export async function clientSeen(body: unknown, env: Env, authorization?: string): Promise<{ status: number; json: unknown }> {
  const { id, step } = (body ?? {}) as { id?: unknown; step?: unknown };
  if (typeof id !== 'string' || !/^[a-f0-9]{24}$/.test(id) || typeof step !== 'string' || !Object.hasOwn(STEPS, step)) return { status: 400, json: { error: 'Not a client link' } };
  if (!env.VETTER_SERVER_EMAIL || !env.VETTER_SERVER_PASSWORD) return { status: 503, json: { error: 'The server login isn’t set up.' } };
  try {
    if (authorization && (await whoIsAsking(authorization, env)).kind === 'admin') return { status: 200, json: { counted: false } };
    const found = await patchDoc(env, `clientSims/${id}`, { [`seen.${STEPS[step]}`]: new Date().toISOString() }, step === 'opened' ? { 'seen.opens': 1 } : {});
    return found ? { status: 200, json: { counted: true } } : { status: 404, json: { error: 'No such link' } };
  } catch (err) {
    return { status: 502, json: { error: String((err as Error)?.message ?? err).slice(0, 200) } };
  }
}
