import { Env, billingOn, signedIn, stripe } from './credits.js';

/**
 * The affiliate programme (user, 2026-12-07), after ClickFunnels': anyone can sign up as an affiliate and share their
 * link. Companies that sign up through it are theirs for good, and they earn 30% of everything those companies pay, for
 * as long as they pay. Affiliates who sign up through their link are their sub-affiliates: 5% of what the
 * sub-affiliates' companies pay. Commissions clear 30 days after the payment (refunds come off first) and are paid by
 * the Corprax team once at least £50 is owed (docs/affiliates.md).
 *
 * Nothing is stored for this but who referred whom: the company record's referredBy, copied onto its Stripe customer
 * (server/billing.ts), and each affiliate's parent. Earnings are worked out from Stripe's payments every time, so
 * there's no webhook to miss; payouts made are recorded in Firestore by the Corprax team.
 */

export const DIRECT_RATE = 0.3;
export const SECOND_TIER_RATE = 0.05;
export const HOLD_DAYS = 30;
export const MIN_PAYOUT_PENCE = 5000;
export const COOKIE_DAYS = 45;

type Value = { stringValue?: string; integerValue?: string; doubleValue?: number; timestampValue?: string };
type Doc = { name: string; fields?: Record<string, Value> };
const str = (d: Doc, k: string) => d.fields?.[k]?.stringValue ?? '';
const num = (d: Doc, k: string) => Number(d.fields?.[k]?.integerValue ?? d.fields?.[k]?.doubleValue ?? 0);

const base = (env: Env) => `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID || env.VITE_FIREBASE_PROJECT_ID || ''}/databases/(default)/documents`;

async function getDoc(env: Env, token: string, path: string): Promise<Doc | null> {
  const res = await fetch(`${base(env)}/${path}`, { headers: { Authorization: `Bearer ${token}` } });
  return res.ok ? ((await res.json()) as Doc) : null;
}
// Documents of a collection, optionally where one field equals a value
async function query(env: Env, token: string, collection: string, where?: [string, string]): Promise<Doc[]> {
  const res = await fetch(`${base(env)}:runQuery`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      structuredQuery: {
        from: [{ collectionId: collection }],
        ...(where && { where: { fieldFilter: { field: { fieldPath: where[0] }, op: 'EQUAL', value: { stringValue: where[1] } } } }),
        limit: 1000,
      },
    }),
  });
  if (!res.ok) throw new Error(`Firestore ${collection}: ${res.status}`);
  return ((await res.json()) as { document?: Doc }[]).flatMap((r) => (r.document ? [r.document] : []));
}

type Sale = { company: string; at: number; pence: number };
type Customer = { id: string; name?: string | null };
type Charge = { status: string; paid: boolean; amount: number; amount_refunded: number; created: number };

// What the companies an affiliate brought in have paid, after refunds
async function salesOf(env: Env, code: string): Promise<{ sales: Sale[]; customers: number }> {
  const found = await stripe<{ data: Customer[] }>(env, 'GET', '/customers/search', { query: `metadata['affiliate']:'${code.replace(/'/g, '')}'`, limit: 100 });
  const lists = await Promise.all(
    found.data.map(async (c) => {
      const charges = await stripe<{ data: Charge[] }>(env, 'GET', '/charges', { customer: c.id, limit: 100 });
      return charges.data
        .filter((ch) => ch.status === 'succeeded' && ch.paid && ch.amount > ch.amount_refunded)
        .map((ch) => ({ company: c.name || 'A company', at: ch.created, pence: ch.amount - ch.amount_refunded }));
    })
  );
  return { sales: lists.flat(), customers: found.data.length };
}

export type CommissionLine = { company: string; at: string; sale: number; rate: number; pence: number; tier: 1 | 2; via?: string; clears: string; cleared: boolean };
export type AffiliateStats = {
  code: string;
  signups: number;
  payingCompanies: number;
  subAffiliates: number;
  pending: number;
  cleared: number;
  paid: number;
  owed: number;
  canPayOut: boolean;
  lines: CommissionLine[];
};

const cache = new Map<string, { at: number; value: AffiliateStats }>();

async function statsFor(env: Env, token: string, uid: string, code: string): Promise<AffiliateStats> {
  const hit = cache.get(code);
  if (hit && Date.now() - hit.at < 120_000) return hit.value;
  const [direct, subs, signups, payouts] = await Promise.all([
    salesOf(env, code),
    query(env, token, 'affiliates', ['parent', code]),
    query(env, token, 'companies', ['referredBy', code]).catch(() => []),
    query(env, token, 'affiliatePayouts', ['uid', uid]),
  ]);
  const subSales = await Promise.all(subs.map(async (d) => ({ name: str(d, 'name'), ...(await salesOf(env, str(d, 'code'))) })));
  const now = Date.now() / 1000;
  const line = (s: Sale, tier: 1 | 2, via?: string): CommissionLine => {
    const rate = tier === 1 ? DIRECT_RATE : SECOND_TIER_RATE;
    const clears = s.at + HOLD_DAYS * 86400;
    return { company: s.company, at: new Date(s.at * 1000).toISOString(), sale: s.pence, rate, pence: Math.floor(s.pence * rate), tier, ...(via && { via }), clears: new Date(clears * 1000).toISOString(), cleared: clears <= now };
  };
  const lines = [...direct.sales.map((s) => line(s, 1)), ...subSales.flatMap((x) => x.sales.map((s) => line(s, 2, x.name || 'a sub-affiliate')))].sort((a, b) => b.at.localeCompare(a.at));
  const sum = (ls: CommissionLine[]) => ls.reduce((t, l) => t + l.pence, 0);
  const cleared = sum(lines.filter((l) => l.cleared));
  const paid = payouts.reduce((t, d) => t + num(d, 'pence'), 0);
  const owed = Math.max(0, cleared - paid);
  const value: AffiliateStats = {
    code,
    signups: signups.length,
    payingCompanies: direct.sales.length ? new Set(direct.sales.map((s) => s.company)).size : 0,
    subAffiliates: subs.length,
    pending: sum(lines.filter((l) => !l.cleared)),
    cleared,
    paid,
    owed,
    canPayOut: owed >= MIN_PAYOUT_PENCE,
    lines: lines.slice(0, 300),
  };
  cache.set(code, { at: Date.now(), value });
  return value;
}

// /api/affiliate: an affiliate's own earnings ('stats'), or every affiliate's for the Corprax team ('all')
export async function affiliate(body: unknown, env: Env, authorization?: string): Promise<{ status: number; json: unknown }> {
  const req = (body ?? {}) as { action?: string; fresh?: boolean };
  const who = await signedIn(authorization, env);
  if (!who) return { status: 401, json: { error: 'Sign in to see your affiliate earnings.' } };
  if (!billingOn(env)) return { status: 200, json: { billing: false } };
  try {
    if (req.action === 'all') {
      const me = await getDoc(env, who.token, `users/${encodeURIComponent(who.uid)}`);
      if (!me || str(me, 'role') !== 'admin') return { status: 403, json: { error: 'Only the Corprax team can see every affiliate.' } };
      if (req.fresh) cache.clear();
      const all = await query(env, who.token, 'affiliates');
      const rows = await Promise.all(
        all.map(async (d) => {
          const uid = d.name.split('/').pop()!;
          const stats = await statsFor(env, who.token, uid, str(d, 'code')).catch(() => null);
          return { uid, name: str(d, 'name'), code: str(d, 'code'), parent: str(d, 'parent'), stats };
        })
      );
      return { status: 200, json: { billing: true, affiliates: rows } };
    }
    const mine = await getDoc(env, who.token, `affiliates/${encodeURIComponent(who.uid)}`);
    if (!mine) return { status: 404, json: { error: 'You’re not an affiliate yet.' } };
    if (req.fresh) cache.delete(str(mine, 'code'));
    return { status: 200, json: { billing: true, stats: await statsFor(env, who.token, who.uid, str(mine, 'code')) } };
  } catch (err) {
    console.error('[affiliate]', err);
    return { status: 502, json: { error: "Couldn't work out the earnings just now. Try again in a moment." } };
  }
}
