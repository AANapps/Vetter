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
// Affiliates pay for a membership to earn (user, 2026-12-07). Commission from while it has lapsed is held, and lost once
// it's been lapsed for more than LAPSE_DAYS (as ClickFunnels does)
// $50 a month, charged in US dollars (user, 2026-12-07); commissions and payouts stay in pounds
export const MEMBERSHIP_CENTS = 5000;
export const MEMBERSHIP_CURRENCY = 'usd';
export const MEMBERSHIP_PRICE = `$${MEMBERSHIP_CENTS / 100}`;
export const LAPSE_DAYS = 30;
// A free trial on their first membership only (user, 2026-12-07)
export const TRIAL_DAYS = 14;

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
  if (!res.ok) throw new Error(`database ${collection}: ${res.status} ${((await res.json().catch(() => ({}))) as { error?: { message?: string } })?.error?.message ?? ''}`.trim());
  return ((await res.json()) as { document?: Doc }[]).flatMap((r) => (r.document ? [r.document] : []));
}

// Plans are charged in Australian dollars since 2026-12-24 and commissions are in pounds: the site's fixed rate
// (src/lib/currency.ts)
const AUD_PER_GBP = 1.93;
const inPence = (ch: Charge) => Math.round((ch.amount - ch.amount_refunded) / (ch.currency === 'aud' ? AUD_PER_GBP : 1));

type Sale = { company: string; at: number; pence: number };
type Customer = { id: string; name?: string | null };
type Charge = { status: string; paid: boolean; amount: number; amount_refunded: number; created: number; currency?: string };

// What the companies an affiliate brought in have paid, after refunds
async function salesOf(env: Env, code: string): Promise<{ sales: Sale[]; customers: number }> {
  const found = await stripe<{ data: Customer[] }>(env, 'GET', '/customers/search', { query: `metadata['affiliate']:'${code.replace(/'/g, '')}'`, limit: 100 });
  const lists = await Promise.all(
    found.data.map(async (c) => {
      const charges = await stripe<{ data: Charge[] }>(env, 'GET', '/charges', { customer: c.id, limit: 100 });
      return charges.data
        .filter((ch) => ch.status === 'succeeded' && ch.paid && ch.amount > ch.amount_refunded)
        .map((ch) => ({ company: c.name || 'A company', at: ch.created, pence: inPence(ch) }));
    })
  );
  return { sales: lists.flat(), customers: found.data.length };
}

// standing: 'held' while their membership has lapsed (lost if it isn't back within 30 days), 'lost' once it is
export type CommissionLine = { company: string; at: string; sale: number; rate: number; pence: number; tier: 1 | 2; via?: string; clears: string; cleared: boolean; standing: 'ok' | 'held' | 'lost' };
export type AffiliateStats = {
  code: string;
  signups: number;
  payingCompanies: number;
  subAffiliates: number;
  pending: number;
  cleared: number;
  paid: number;
  owed: number;
  held: number;
  lost: number;
  canPayOut: boolean;
  membership: Membership;
  lines: CommissionLine[];
};

// The affiliate's own Stripe customer, for their membership (apart from any company's)
type MemberCustomer = { id: string };
async function memberCustomer(env: Env, uid: string, email?: string, create = false): Promise<MemberCustomer | null> {
  const found = await stripe<{ data: MemberCustomer[] }>(env, 'GET', '/customers/search', { query: `metadata['corpraxAffiliate']:'${uid.replace(/'/g, '')}' OR metadata['praxaAffiliate']:'${uid.replace(/'/g, '')}'` });
  if (found.data[0] || !create) return found.data[0] ?? null;
  return stripe<MemberCustomer>(env, 'POST', '/customers', { ...(email && { email }), 'metadata[corpraxAffiliate]': uid }, `corprax-affiliate-${uid}`);
}
async function membershipPrice(env: Env): Promise<string> {
  const key = `praxa_affiliate_membership_month_${MEMBERSHIP_CURRENCY}`;
  const found = await stripe<{ data: { id: string; unit_amount: number }[] }>(env, 'GET', '/prices', { 'lookup_keys[]': key, active: 'true' });
  if (found.data[0]?.unit_amount === MEMBERSHIP_CENTS) return found.data[0].id;
  const price = await stripe<{ id: string }>(
    env,
    'POST',
    '/prices',
    { currency: MEMBERSHIP_CURRENCY, unit_amount: MEMBERSHIP_CENTS, 'recurring[interval]': 'month', 'product_data[name]': 'Corprax affiliate membership', lookup_key: key, transfer_lookup_key: 'true' },
    `praxa-affiliate-price-${MEMBERSHIP_CURRENCY}-${MEMBERSHIP_CENTS}`
  );
  return price.id;
}

type MemberSub = { status: string; start_date: number; ended_at?: number | null; cancel_at_period_end?: boolean; cancel_at?: number | null; current_period_end?: number; items?: { data: { current_period_end?: number }[] } };
export type Membership = { active: boolean; everSubscribed: boolean; trialEndsAt?: string; renewsAt?: string; cancelsAtEnd?: boolean; lapsedAt?: string; forfeitsAt?: string };
// When they were members: each subscription from its start to its end (or now), merged
async function membershipOf(env: Env, uid: string): Promise<{ membership: Membership; spans: [number, number][] }> {
  const customer = await memberCustomer(env, uid);
  const subs = customer ? (await stripe<{ data: MemberSub[] }>(env, 'GET', '/subscriptions', { customer: customer.id, status: 'all', limit: 100 })).data : [];
  const now = Date.now() / 1000;
  const live = subs.find((x) => ['active', 'trialing', 'past_due'].includes(x.status));
  const spans = subs
    .filter((x) => !['incomplete', 'incomplete_expired'].includes(x.status))
    .map((x) => [x.start_date, x.ended_at ?? (['active', 'trialing', 'past_due'].includes(x.status) ? Infinity : now)] as [number, number])
    .sort((a, b) => a[0] - b[0])
    .reduce<[number, number][]>((out, sp) => {
      const last = out[out.length - 1];
      if (last && sp[0] <= last[1]) last[1] = Math.max(last[1], sp[1]);
      else out.push([...sp]);
      return out;
    }, []);
  const lastEnd = spans.length ? spans[spans.length - 1][1] : 0;
  const end = live ? live.current_period_end ?? live.items?.data[0]?.current_period_end : undefined;
  const trialEnd = live?.status === 'trialing' ? (live as MemberSub & { trial_end?: number }).trial_end : undefined;
  return {
    spans,
    membership: {
      active: !!live,
      everSubscribed: spans.length > 0,
      ...(trialEnd && { trialEndsAt: new Date(trialEnd * 1000).toISOString() }),
      ...(live && end && { renewsAt: new Date((live.cancel_at || end) * 1000).toISOString(), cancelsAtEnd: !!live.cancel_at_period_end || !!live.cancel_at }),
      ...(!live && spans.length > 0 && { lapsedAt: new Date(lastEnd * 1000).toISOString(), forfeitsAt: new Date((lastEnd + LAPSE_DAYS * 86400) * 1000).toISOString() }),
    },
  };
}
// Whether commission on a sale at `t` counts: made while a member, or in a lapse of 30 days or less that ended (or
// hasn't yet run 30 days: then it's held until they're back)
function standing(spans: [number, number][], t: number, now: number): 'ok' | 'held' | 'lost' {
  if (spans.some(([a, b]) => t >= a && t < b)) return 'ok';
  const before = spans.filter(([, b]) => b <= t).pop();
  const after = spans.find(([a]) => a > t);
  if (!before) return 'lost';
  const gapEnd = after ? after[0] : now;
  if (gapEnd - before[1] > LAPSE_DAYS * 86400) return 'lost';
  return after ? 'ok' : 'held';
}

// A live membership (trial included), a few minutes at a time: it comes with the Starter plan for the company the
// affiliate owns (server/billing.ts), so the fee pays for software they use (user, 2026-12-07)
export const MEMBERSHIP_PLAN = 'starter' as const;
const memberCache = new Map<string, { at: number; live: boolean }>();
export async function isMember(env: Env, uid: string): Promise<boolean> {
  const hit = memberCache.get(uid);
  if (hit && Date.now() - hit.at < 300_000) return hit.live;
  const customer = await memberCustomer(env, uid);
  const live = customer
    ? (await stripe<{ data: { status: string }[] }>(env, 'GET', '/subscriptions', { customer: customer.id, status: 'all', limit: 10 })).data.some((x) =>
        ['active', 'trialing', 'past_due'].includes(x.status)
      )
    : false;
  memberCache.set(uid, { at: Date.now(), live });
  return live;
}
export const forgetMember = (uid: string) => memberCache.delete(uid);

export async function startMembership(env: Env, uid: string, email: string | undefined, origin: string): Promise<string> {
  const customer = (await memberCustomer(env, uid, email, true))!;
  const before = await stripe<{ data: unknown[] }>(env, 'GET', '/subscriptions', { customer: customer.id, status: 'all', limit: 1 });
  const back = (env.SITE_URL || origin || 'https://corprax.app').replace(/\/+$/, '');
  const session = await stripe<{ url: string }>(env, 'POST', '/checkout/sessions', {
    mode: 'subscription',
    customer: customer.id,
    'line_items[0][price]': await membershipPrice(env),
    'line_items[0][quantity]': 1,
    'subscription_data[metadata][affiliateUid]': uid,
    ...(before.data.length === 0 && { 'subscription_data[trial_period_days]': TRIAL_DAYS }),
    success_url: `${back}/affiliates?membership=started#overview`,
    cancel_url: `${back}/affiliates#overview`,
  });
  return session.url;
}
export async function membershipPortal(env: Env, uid: string, origin: string): Promise<string> {
  const customer = await memberCustomer(env, uid);
  if (!customer) throw new Error('No membership yet.');
  const back = (env.SITE_URL || origin || 'https://corprax.app').replace(/\/+$/, '');
  return (await stripe<{ url: string }>(env, 'POST', '/billing_portal/sessions', { customer: customer.id, return_url: `${back}/affiliates#membership` })).url;
}

const cache = new Map<string, { at: number; value: AffiliateStats }>();

async function statsFor(env: Env, token: string, uid: string, code: string): Promise<AffiliateStats> {
  const hit = cache.get(code);
  if (hit && Date.now() - hit.at < 120_000) return hit.value;
  const [direct, subs, signups, payouts, member] = await Promise.all([
    salesOf(env, code),
    query(env, token, 'affiliates', ['parent', code]),
    query(env, token, 'companies', ['referredBy', code]).catch(() => []),
    query(env, token, 'affiliatePayouts', ['uid', uid]),
    membershipOf(env, uid),
  ]);
  const subSales = await Promise.all(subs.map(async (d) => ({ name: str(d, 'name'), ...(await salesOf(env, str(d, 'code'))) })));
  const now = Date.now() / 1000;
  const line = (s: Sale, tier: 1 | 2, via?: string): CommissionLine => {
    const rate = tier === 1 ? DIRECT_RATE : SECOND_TIER_RATE;
    const clears = s.at + HOLD_DAYS * 86400;
    return { company: s.company, at: new Date(s.at * 1000).toISOString(), sale: s.pence, rate, pence: Math.floor(s.pence * rate), tier, ...(via && { via }), clears: new Date(clears * 1000).toISOString(), cleared: clears <= now, standing: standing(member.spans, s.at, now) };
  };
  const lines = [...direct.sales.map((s) => line(s, 1)), ...subSales.flatMap((x) => x.sales.map((s) => line(s, 2, x.name || 'a sub-affiliate')))].sort((a, b) => b.at.localeCompare(a.at));
  const sum = (ls: CommissionLine[]) => ls.reduce((t, l) => t + l.pence, 0);
  const ok = lines.filter((l) => l.standing === 'ok');
  const cleared = sum(ok.filter((l) => l.cleared));
  const paid = payouts.reduce((t, d) => t + num(d, 'pence'), 0);
  const owed = Math.max(0, cleared - paid);
  const value: AffiliateStats = {
    code,
    signups: signups.length,
    payingCompanies: direct.sales.length ? new Set(direct.sales.map((s) => s.company)).size : 0,
    subAffiliates: subs.length,
    pending: sum(ok.filter((l) => !l.cleared)),
    cleared,
    paid,
    owed,
    held: sum(lines.filter((l) => l.standing === 'held')),
    lost: sum(lines.filter((l) => l.standing === 'lost')),
    // Paid out only while their membership is live
    canPayOut: owed >= MIN_PAYOUT_PENCE && member.membership.active,
    membership: member.membership,
    lines: lines.slice(0, 300),
  };
  cache.set(code, { at: Date.now(), value });
  return value;
}

// /api/affiliate: an affiliate's own earnings ('stats'), or every affiliate's for the Corprax team ('all')
export async function affiliate(body: unknown, env: Env, authorization?: string, origin?: string): Promise<{ status: number; json: unknown }> {
  const req = { ...((body ?? {}) as { action?: string; fresh?: boolean; email?: string }), origin };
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
    if (req.action === 'subscribe') return { status: 200, json: { url: await startMembership(env, who.uid, req.email, req.origin ?? '') } };
    if (req.action === 'manage') return { status: 200, json: { url: await membershipPortal(env, who.uid, req.origin ?? '') } };
    if (req.fresh) {
      cache.delete(str(mine, 'code'));
      forgetMember(who.uid);
    }
    return { status: 200, json: { billing: true, stats: await statsFor(env, who.token, who.uid, str(mine, 'code')) } };
  } catch (err) {
    console.error('[affiliate]', err);
    // The reason too (a Stripe or database message, never a key), so a problem can be found from what the page shows
    const why = String(err instanceof Error ? err.message : err).replace(/(sk|rk)_(live|test)_\w+/g, '[key]').slice(0, 200);
    return { status: 502, json: { error: `Couldn't work out the earnings just now (${why}).` } };
  }
}
