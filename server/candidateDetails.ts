import { canHire, whoIsAsking } from './credits.js';
import { billingFor, billingOn } from './billing.js';
import { PAYWALLS_OFF, hasFeature } from './plans.js';
import { listDocs, serverLogin, setDoc } from './firestoreRest.js';
import { publicPart } from './publicProfile.js';
import type { User } from '../src/types';

/**
 * Candidates' records beyond their public profile (profileDetails/{uid}, src/lib/profiles.ts), for companies. Anyone
 * sees a candidate's CV and proven skills; scores are for companies (user, 2026-12-15). Every company gets every
 * candidate's results; integrity reports only on a paid plan ('full-reports' in server/plans.ts). Read with the
 * server's own login (server/firestoreRest.ts), since only the candidate and the Corprax team can read profileDetails.
 */
type Env = Record<string, string | undefined>;
type Details = Record<string, unknown> & { id: string; testResults?: Record<string, unknown>[] };

// Read at most every 30 seconds per server instance: every company's page asks again after any profile changes
let cache: { at: number; docs: Details[] } | null = null;
let lastSync = 0;
async function everyone(env: Env): Promise<Details[]> {
  if (cache && Date.now() - cache.at < 30_000) return cache.docs;
  const docs = (await listDocs<Details>(env, 'profileDetails', 20_000)).filter((d) => d.id);
  cache = { at: Date.now(), docs };
  return docs;
}

const notSetUp = (env: Env) => !env.VETTER_SERVER_EMAIL || !env.VETTER_SERVER_PASSWORD;

export async function candidateDetails(env: Env, authorization?: string, body?: unknown): Promise<{ status: number; json: unknown }> {
  // Every public profile rebuilt from its details, after a change to what's public: { "sync": true }. Writes only what
  // anyone may see anyway, from the candidate's own data; at most every two minutes
  if ((body as { sync?: boolean } | undefined)?.sync) {
    if (notSetUp(env)) return { status: 503, json: { error: 'The server login isn’t set up.' } };
    if (Date.now() - lastSync < 120_000) return { status: 429, json: { error: 'Synced a moment ago. Try again in two minutes.' } };
    lastSync = Date.now();
    try {
      cache = null;
      const docs = await everyone(env);
      for (const d of docs) await setDoc(env, `profiles/${encodeURIComponent(d.id)}`, publicPart(d as unknown as User));
      return { status: 200, json: { synced: docs.length } };
    } catch (err) {
      return { status: 502, json: { error: String((err as Error)?.message ?? err).slice(0, 200) } };
    }
  }
  // A check that the server's login works, with no data: { "ping": true }
  if ((body as { ping?: boolean } | undefined)?.ping) {
    if (notSetUp(env)) return { status: 200, json: { serverLogin: 'not set up' } };
    return serverLogin(env).then(() => ({ status: 200, json: { serverLogin: 'ok' } }), (err) => ({ status: 200, json: { serverLogin: 'failed', reason: String(err?.message ?? err).slice(0, 200) } }));
  }
  // Until the server's login is set up in Vercel the site works as before the split (src/lib/cloud.ts)
  if (notSetUp(env)) return { status: 503, json: { error: 'The server login isn’t set up (VETTER_SERVER_EMAIL, VETTER_SERVER_PASSWORD).', notSetUp: true } };
  const caller = await whoIsAsking(authorization, env);
  if (caller.kind === 'none') return { status: 401, json: { error: caller.reason } };
  // Candidates' results are Hire's: someone at the company without Hire access gets none
  if (!(await canHire(caller, env))) return { status: 403, json: { error: 'Hire is off for you. The owner or an admin can turn it on on the Team page.', noHire: true } };
  try {
    const full =
      caller.kind === 'admin' || PAYWALLS_OFF || !billingOn(env) || hasFeature((await billingFor(env, caller.companyId, caller.token)).plan, 'full-reports');
    const docs = await everyone(env);
    if (full) return { status: 200, json: { full: true, details: docs.map(({ updatedAt: _, ...d }) => d) } };

    // Free plan: everyone's results, without integrity reports
    const details = docs.map(({ updatedAt: _, ...d }) => ({ ...d, testResults: (d.testResults ?? []).map(({ integrity: _i, ...r }) => r) }));
    return { status: 200, json: { full: false, details } };
  } catch (err) {
    console.error('[candidate-details]', err);
    return { status: 502, json: { error: 'Couldn’t load candidates’ profiles. Try again in a moment.' } };
  }
}
