import { whoIsAsking } from './credits.js';
import { billingFor, billingOn } from './billing.js';
import { PAYWALLS_OFF, hasFeature } from './plans.js';
import { listDocs, whereEq } from './firestoreRest.js';

/**
 * Candidates' profiles beyond their public part (profileDetails/{uid}, src/lib/profiles.ts), for a company. Anyone can
 * read a profile's name, photo and proven skills; the full CV and every result with its integrity report are for
 * companies on a paid plan (user, 2026-12-15: 'full-reports' in server/plans.ts). A free company still gets its own
 * applicants' results, without integrity reports, as it did before. Read with the server's own login
 * (server/firestoreRest.ts), since only the candidate and the Corprax team can read profileDetails.
 */
type Env = Record<string, string | undefined>;
type Details = Record<string, unknown> & {
  id: string;
  testResults?: Record<string, unknown>[];
  testReferrals?: { businessId?: string }[];
};

// Read at most every 30 seconds per server instance: every company's page asks again after any profile changes
let cache: { at: number; docs: Details[] } | null = null;
async function everyone(env: Env): Promise<Details[]> {
  if (cache && Date.now() - cache.at < 30_000) return cache.docs;
  const docs = (await listDocs<Details>(env, 'profileDetails', 20_000)).filter((d) => d.id);
  cache = { at: Date.now(), docs };
  return docs;
}

const notSetUp = (env: Env) => !env.VETTER_SERVER_EMAIL || !env.VETTER_SERVER_PASSWORD;

export async function candidateDetails(env: Env, authorization?: string): Promise<{ status: number; json: unknown }> {
  // Until the server's login is set up in Vercel the site works as before the split (src/lib/cloud.ts)
  if (notSetUp(env)) return { status: 503, json: { error: 'The server login isn’t set up (VETTER_SERVER_EMAIL, VETTER_SERVER_PASSWORD).', notSetUp: true } };
  const caller = await whoIsAsking(authorization, env);
  if (caller.kind === 'none') return { status: 401, json: { error: caller.reason } };
  try {
    const full =
      caller.kind === 'admin' || PAYWALLS_OFF || !billingOn(env) || hasFeature((await billingFor(env, caller.companyId, caller.token)).plan, 'full-reports');
    const docs = await everyone(env);
    if (full) return { status: 200, json: { full: true, details: docs.map(({ updatedAt: _, ...d }) => d) } };

    // Free plan: only people who applied to, were invited to, or came through a link of this company
    const companyId = caller.companyId;
    const [applied, invited] = await Promise.all([
      whereEq<{ candidateId?: string }>(env, 'applications', 'businessId', companyId),
      whereEq<{ candidateId?: string }>(env, 'invitations', 'businessId', companyId, 5000, true),
    ]);
    const theirs = new Set([...applied, ...invited].map((a) => a.candidateId).filter(Boolean));
    const details = docs
      .filter((d) => theirs.has(d.id) || d.testReferrals?.some((r) => r.businessId === companyId))
      .map((d) => ({
        id: d.id,
        testResults: (d.testResults ?? []).map(({ integrity: _, ...r }) => r),
        testStarts: d.testStarts ?? [],
        testReferrals: (d.testReferrals ?? []).filter((r) => r.businessId === companyId),
        hiddenTestIds: d.hiddenTestIds ?? [],
      }));
    return { status: 200, json: { full: false, details } };
  } catch (err) {
    console.error('[candidate-details]', err);
    return { status: 502, json: { error: 'Couldn’t load candidates’ profiles. Try again in a moment.' } };
  }
}
