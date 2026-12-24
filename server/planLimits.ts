import { billingOn } from './credits.js';
import { billingFor } from './billing.js';
import { PAYWALLS_OFF, PLANS, planInfo } from './plans.js';
import { fromFields, serverLogin } from './firestoreRest.js';

/**
 * Plan limits kept on the server (user, 2026-12-18), not only in the browser: the browser stops a company going over,
 * and this sweep puts things back if anything got past it (an old tab, a script, a plan that ran out).
 *
 * - Open jobs over the plan's limit (passes included): the newest go back to drafts, marked planPaused, so candidates
 *   can't see or apply to them. The company posts them again once it has room.
 * - Colleagues (business accounts) over the plan's seats, the owner counting as one: the most recently approved go back
 *   to waiting for approval, so they can't use the company's account until there's a seat.
 *
 * Runs with the agent cron (every 15 minutes) as the server's own Firebase user. Only companies past the Free plan's
 * limits are looked up in Stripe, so a quiet sweep costs two Firestore queries.
 */
type Env = Record<string, string | undefined>;
type Found = { path: string; data: Record<string, unknown> };

const projectOf = (env: Env) => env.FIREBASE_PROJECT_ID || env.VITE_FIREBASE_PROJECT_ID || '';
const base = (env: Env) => `https://firestore.googleapis.com/v1/projects/${projectOf(env)}/databases/(default)/documents`;

async function call(env: Env, url: string, init: RequestInit = {}) {
  const { token } = await serverLogin(env);
  const res = await fetch(url, { ...init, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' } });
  return { ok: res.ok, status: res.status, json: (await res.json().catch(() => ({}))) as any };
}

// Documents (with their paths) where a string field equals a value, in a collection or every collection of that name
async function find(env: Env, coll: string, field: string, value: string, group = false): Promise<Found[]> {
  const r = await call(env, `${base(env)}:runQuery`, {
    method: 'POST',
    body: JSON.stringify({ structuredQuery: { from: [{ collectionId: coll, ...(group && { allDescendants: true }) }], where: { fieldFilter: { field: { fieldPath: field }, op: 'EQUAL', value: { stringValue: value } } }, limit: 5000 } }),
  });
  if (!r.ok) throw new Error(`Couldn’t read ${coll}: ${r.json?.[0]?.error?.message ?? r.json?.error?.message ?? r.status}`);
  return (Array.isArray(r.json) ? r.json : []).filter((x: any) => x.document).map((x: any) => ({ path: String(x.document.name).split('/documents/')[1], data: fromFields(x.document.fields ?? {}) }));
}

// Changes only the fields given, leaving the rest of the document as it is
async function patch(env: Env, path: string, fields: Record<string, string | boolean>) {
  const mask = Object.keys(fields).map((k) => `updateMask.fieldPaths=${encodeURIComponent(k)}`).join('&');
  const body = { fields: Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, typeof v === 'boolean' ? { booleanValue: v } : { stringValue: v }])) };
  const r = await call(env, `${base(env)}/${path}?${mask}`, { method: 'PATCH', body: JSON.stringify(body) });
  if (!r.ok) throw new Error(`Couldn’t update ${path}: ${r.json?.error?.message ?? r.status}`);
}

const byCompany = (rows: Found[], companyOf: (f: Found) => string) => {
  const m = new Map<string, Found[]>();
  for (const f of rows) {
    const id = companyOf(f);
    if (id) m.set(id, [...(m.get(id) ?? []), f]);
  }
  return m;
};

// Which of a company's things go over a limit: the newest past the first `limit` (Infinity keeps all)
export function overLimit<T>(items: T[], limit: number, at: (x: T) => string): T[] {
  if (!Number.isFinite(limit)) return [];
  return [...items].sort((a, b) => at(a).localeCompare(at(b))).slice(Math.max(0, limit));
}

export async function enforcePlanLimits(env: Env): Promise<{ checked: number; jobsPaused: number; seatsFreed: number; errors: string[] }> {
  const out = { checked: 0, jobsPaused: 0, seatsFreed: 0, errors: [] as string[] };
  if (PAYWALLS_OFF || !billingOn(env)) return out;
  const { token } = await serverLogin(env);
  const [jobs, members] = await Promise.all([find(env, 'jobs', 'status', 'active'), find(env, 'members', 'status', 'active', true)]);
  const jobsOf = byCompany(jobs, (f) => String(f.data.businessId ?? ''));
  // companies/{id}/members/{uid}
  const membersOf = byCompany(members, (f) => f.path.split('/')[1] ?? '');
  const free = PLANS.free;
  const suspects = new Set([...[...jobsOf].filter(([, js]) => js.length > free.jobs).map(([id]) => id), ...[...membersOf].filter(([, ms]) => ms.length + 1 > free.seats).map(([id]) => id)]);
  for (const companyId of suspects) {
    out.checked++;
    try {
      const b = await billingFor(env, companyId, token);
      const now = new Date().toISOString();
      for (const j of overLimit(jobsOf.get(companyId) ?? [], b.jobLimit, (f) => String(f.data.postedDate ?? ''))) {
        await patch(env, j.path, { status: 'draft', planPaused: true, planPausedAt: now });
        out.jobsPaused++;
      }
      // The owner takes one seat
      const seats = planInfo(b.plan, b.legacy).seats;
      for (const m of overLimit(membersOf.get(companyId) ?? [], seats - 1, (f) => String(f.data.approvedAt ?? f.data.requestedAt ?? ''))) {
        const uid = m.path.split('/').pop()!;
        await patch(env, m.path, { status: 'pending-approval', seatFreedAt: now });
        await patch(env, `users/${uid}`, { status: 'pending-approval' });
        out.seatsFreed++;
      }
    } catch (e) {
      console.error('[plan-limits]', companyId, e);
      out.errors.push(`${companyId}: ${(e as Error).message.slice(0, 200)}`);
    }
  }
  return out;
}
