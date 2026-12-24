import { createRemoteJWKSet, jwtVerify } from 'jose';

/**
 * Companies pay for Corprax's AI with credit they buy in advance. The balance lives in Stripe, as the credit on the
 * company's Stripe customer (one per company, found by its companyId), so only the server can change it: there's no
 * Firebase admin key to write it anywhere else, and the browser must never be trusted with it.
 *
 * - Who's asking: the browser sends the person's Firebase ID token; it's checked against Google's keys here, and their
 *   user record is read from Firestore with that same token (so Firestore's rules decide what it says).
 * - Each billed request runs only with credit left, and is charged what it really cost Corprax in Claude usage, times
 *   CREDIT_MARKUP, in pence (server/meter.ts adds it up).
 * - Topping up is a Stripe Checkout payment, opened in a new tab so the chat stays where it was. Paid sessions are
 *   credited when the tab comes back, and again whenever the balance is looked at, in case it never did; each session
 *   is credited once (an idempotency key and a mark on its payment).
 *
 * Without STRIPE_SECRET_KEY nothing is charged, as before.
 */

export type Env = Record<string, string | undefined>;

// The packs a company can buy, in pence
export const PACKS = [1000, 2500, 5000];
// What a request needs left to start
const MIN_PENCE = 10;
const USD_TO_GBP = 0.8;

const STRIPE = 'https://api.stripe.com/v1';

export const billingOn = (env: Env) => !!env.STRIPE_SECRET_KEY;
// VAT through Stripe Tax: off until the company is VAT registered and Stripe → Settings → Tax has the registration.
// STRIPE_TAX=on in Vercel adds VAT (or the reverse-charge note) to every checkout and subscription change
export const taxOn = (env: Env) => env.STRIPE_TAX === 'on';
export const taxFields = (env: Env): Record<string, string> => (taxOn(env) ? { 'automatic_tax[enabled]': 'true' } : {});

// --- Who's asking ---

export type Caller =
  // onTeam: a job seeker on the company's team, working on its side (user, 2026-12-17), not a company account
  | { kind: 'company'; uid: string; companyId: string; token: string; onTeam?: boolean }
  // The Corprax team isn't charged
  | { kind: 'admin'; uid: string; token: string }
  | { kind: 'none'; reason: string };

const projectOf = (env: Env) => env.FIREBASE_PROJECT_ID || env.VITE_FIREBASE_PROJECT_ID || '';
const keys = createRemoteJWKSet(new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'));

// Anyone signed in (a candidate too): their uid, from a verified sign-in token; null if there isn't one
export async function signedIn(authorization: string | undefined, env: Env): Promise<{ uid: string; token: string } | null> {
  const token = authorization?.match(/^Bearer (\S+)/)?.[1];
  const project = projectOf(env);
  if (!token || !project) return null;
  try {
    const { payload } = await jwtVerify(token, keys, { issuer: `https://securetoken.google.com/${project}`, audience: project });
    return payload.sub ? { uid: String(payload.sub), token } : null;
  } catch {
    return null;
  }
}

export async function whoIsAsking(authorization: string | undefined, env: Env): Promise<Caller> {
  const token = authorization?.match(/^Bearer (\S+)/)?.[1];
  const project = projectOf(env);
  if (!token) return { kind: 'none', reason: 'Sign in with your company account to use Corprax’s AI.' };
  if (!project) return { kind: 'none', reason: 'Corprax’s sign-in isn’t set up on this server.' };
  let uid: string;
  try {
    const { payload } = await jwtVerify(token, keys, { issuer: `https://securetoken.google.com/${project}`, audience: project });
    uid = String(payload.sub ?? '');
  } catch {
    return { kind: 'none', reason: 'Your sign-in has expired. Refresh the page and try again.' };
  }
  const fields = await readDoc(project, token, `users/${encodeURIComponent(uid)}`);
  if (!fields) return { kind: 'none', reason: 'Your account couldn’t be found. Refresh the page and try again.' };
  const field = (name: string) => fields[name]?.stringValue ?? '';
  if (field('role') === 'admin') return { kind: 'admin', uid, token };
  if (field('role') === 'recruiter' && field('status') === 'active' && field('companyId')) return { kind: 'company', uid, companyId: field('companyId'), token };
  // A job seeker working on the side of a company whose team they're on (src/lib/companySide.ts): that company, while
  // their membership is active (by their account, or by the address they were invited at)
  const company = authorization?.match(/ company=([\w.-]{1,160})$/)?.[1];
  if (field('role') === 'candidate' && company) {
    const email = String(fields.email?.stringValue ?? '').toLowerCase();
    for (const id of [`${company}__${uid}`, ...(email ? [`${company}__${email}`] : [])]) {
      const m = await readDoc(project, token, `teamMembers/${encodeURIComponent(id)}`);
      if (m?.status?.stringValue === 'active' && m.uid?.stringValue === uid) return { kind: 'company', uid, companyId: company, token, onTeam: true };
    }
    return { kind: 'none', reason: 'You’re not on that company’s team any more. Refresh the page.' };
  }
  return { kind: 'none', reason: 'Corprax’s AI is for company accounts. Finish setting up your company first.' };
}

type Fields = Record<string, { stringValue?: string; booleanValue?: boolean }>;
// One document read as the person asking (their own sign-in, so the database rules apply); null if they can't
async function readDoc(project: string, token: string, path: string): Promise<Fields | null> {
  const res = await fetch(`https://firestore.googleapis.com/v1/projects/${project}/databases/(default)/documents/${path}`, {
    headers: { Authorization: `Bearer ${token}` },
  }).catch(() => null);
  if (!res?.ok) return null;
  return ((await res.json()) as { fields?: Fields }).fields ?? {};
}

// Hire (jobs, tests, applicants and candidates' results): the company's owner always; anyone else at the company, a
// colleague or a job seeker on its team, once the owner or an admin turns it on for them on the Team page
// (companies/{id}/mapRoles/{uid} hire: true, user 2026-12-17). The Corprax team always
export async function canHire(caller: Caller, env: Env): Promise<boolean> {
  if (caller.kind === 'admin') return true;
  if (caller.kind !== 'company') return false;
  const project = projectOf(env);
  const company = await readDoc(project, caller.token, `companies/${encodeURIComponent(caller.companyId)}`);
  if (company?.ownerUid?.stringValue === caller.uid) return true;
  const role = await readDoc(project, caller.token, `companies/${encodeURIComponent(caller.companyId)}/mapRoles/${encodeURIComponent(caller.uid)}`);
  return role?.hire?.booleanValue === true;
}

// --- Stripe ---

const form = (data: Record<string, string | number>) => new URLSearchParams(Object.entries(data).map(([k, v]) => [k, String(v)])).toString();

// A product in Stripe's catalogue with a fixed id (job pass, AI credit), made the first time it's sold, so every
// payment for it is listed under it in the dashboard
export async function catalogProduct(env: Env, id: string, name: string, description: string): Promise<string> {
  try {
    await stripe(env, 'GET', `/products/${id}`);
  } catch {
    await stripe(env, 'POST', '/products', { id, name, description }, `corprax-product-${id}`);
  }
  return id;
}

export async function stripe<T = any>(env: Env, method: 'GET' | 'POST' | 'DELETE', path: string, data?: Record<string, string | number>, idempotencyKey?: string): Promise<T> {
  const res = await fetch(`${STRIPE}${path}${method === 'GET' && data ? `?${form(data)}` : ''}`, {
    method,
    headers: {
      Authorization: `Bearer ${env.STRIPE_SECRET_KEY}`,
      'Content-Type': 'application/x-www-form-urlencoded',
      ...(idempotencyKey && { 'Idempotency-Key': idempotencyKey }),
    },
    ...(method === 'POST' && data && { body: form(data) }),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(`Stripe ${path}: ${json?.error?.message ?? res.status}`);
  return json as T;
}

export type Customer = { id: string; balance: number; metadata?: Record<string, string> };

// The company's Stripe customer, made the first time it's needed. Search can lag a minute behind a new customer, and
// for a day the idempotency key hands back the same one, so a company never gets two
export async function customerFor(env: Env, companyId: string): Promise<Customer> {
  const found = await stripe<{ data: Customer[] }>(env, 'GET', '/customers/search', { query: `metadata['companyId']:'${companyId.replace(/'/g, "\\'")}'` });
  // The company's subscription customer (billing.ts) carries the companyId too: credit must never land on it, or
  // Stripe would spend it on the subscription's next invoice
  const credit = found.data.find((c) => !c.metadata?.corpraxBilling && !c.metadata?.praxaBilling);
  if (credit) return credit;
  // The idempotent create hands back the customer as first made, so its balance would read £0 until search catches up
  const made = await stripe<Customer>(env, 'POST', '/customers', { name: companyId, 'metadata[companyId]': companyId }, `corprax-company-${companyId}`);
  return stripe<Customer>(env, 'GET', `/customers/${made.id}`);
}

// Credit is a negative customer balance (money Stripe owes the customer), in pence
const creditOf = (customer: Customer) => -customer.balance;

// Paid top-ups that weren't credited yet, e.g. when the payment tab was closed before it came back
async function creditPaid(env: Env, customer: Customer): Promise<Customer> {
  const sessions = await stripe<{ data: Session[] }>(env, 'GET', '/checkout/sessions', { customer: customer.id, status: 'complete', limit: 20, 'expand[]': 'data.payment_intent' });
  let credited = false;
  for (const session of sessions.data) credited = (await creditSession(env, session)) || credited;
  return credited ? stripe<Customer>(env, 'GET', `/customers/${customer.id}`) : customer;
}

type Session = {
  id: string;
  customer: string;
  payment_status: string;
  amount_total: number;
  metadata?: Record<string, string>;
  payment_intent?: { id: string; metadata?: Record<string, string> } | string | null;
  url?: string;
};

// A paid session's credit added to its company, once
async function creditSession(env: Env, session: Session): Promise<boolean> {
  const intent = typeof session.payment_intent === 'object' ? session.payment_intent : null;
  if (session.payment_status !== 'paid' || (session.metadata?.corpraxCredit !== 'true' && session.metadata?.vetterCredit !== 'true') || !intent || intent.metadata?.credited === 'true') return false;
  await stripe(env, 'POST', `/customers/${session.customer}/balance_transactions`, { amount: -session.amount_total, currency: 'gbp', description: 'Corprax AI credit' }, `corprax-topup-${session.id}`);
  await stripe(env, 'POST', `/payment_intents/${intent.id}`, { 'metadata[credited]': 'true' });
  return true;
}

// --- What routes.ts and the credits endpoint use ---

export async function balanceFor(env: Env, companyId: string): Promise<number> {
  const customer = await creditPaid(env, await customerFor(env, companyId));
  return creditOf(customer);
}

export const hasEnough = (pence: number) => pence >= MIN_PENCE;

// What a request cost Corprax, as the company is charged for it
export const penceFor = (usd: number, env: Env) => Math.ceil(usd * USD_TO_GBP * Math.max(1, Number(env.CREDIT_MARKUP) || 2) * 100);

// What each billed request is, as the company reads it in its usage
export const STEP_NAMES: Record<string, string> = {
  'plan-test': 'Planning the test',
  'write-questions': 'Writing questions',
  'write-job-sim': 'Writing the job simulation',
  'build-app': 'Building an interactive task',
  'test-chat': 'Changing the test',
  'generate-test': 'Writing a test',
  'crm-assistant': 'Ask AI on a board',
  'write-formula': 'Writing a formula column',
  'workspace-setup': 'Setting up your workspaces',
  'fit-app': 'Fitting a library app to the test',
  'edit-app': 'Changing an app in the test',
  'change-plan': 'Reading your message',
  'design-app': 'Designing an interactive task',
  'write-training': 'Planning the training',
  'test-advisor': 'Hiring chat',
  'suggest-tests': 'Suggesting tests for a job',
  'check-spec': 'Checking the simulation',
  'match-environment': 'Matching a saved simulation',
  'map-agent': 'Company Map chat',
  'map-intel': 'Questions about your Company Map',
  'agent-sim': 'Testing an AI agent',
  'fill-action': 'Filling in an action',
};

// step: the route; purpose: the test it was for, as the browser named it. covered: the part the plan's AI allowance
// pays for (mark: extra metadata on the charge, e.g. a new custom simulation, server/simLimit.ts), under its period: recorded as the charge and the plan paying it back, so the balance is untouched but the
// usage (and what's left of the allowance) is in one ledger that parallel requests can't overwrite
export async function charge(env: Env, companyId: string, pence: number, step: string, purpose: string, covered?: { pence: number; period: string }, mark?: Record<string, string>): Promise<void> {
  if (pence <= 0) return;
  const customer = await customerFor(env, companyId);
  const description = `Corprax AI: ${STEP_NAMES[step] ?? step}${purpose ? ` (${purpose})` : ''}`.slice(0, 350);
  const plan = Math.min(pence, covered?.pence ?? 0);
  if (plan > 0 && covered) {
    const meta = { 'metadata[step]': step, 'metadata[for]': purpose.slice(0, 200), 'metadata[allowance]': covered.period, ...mark };
    await stripe(env, 'POST', `/customers/${customer.id}/balance_transactions`, { amount: plan, currency: 'gbp', description, ...meta });
    await stripe(env, 'POST', `/customers/${customer.id}/balance_transactions`, {
      amount: -plan,
      currency: 'gbp',
      description: 'Included in your plan',
      'metadata[planCover]': covered.period,
    });
  }
  if (pence - plan <= 0) return;
  await stripe(env, 'POST', `/customers/${customer.id}/balance_transactions`, {
    amount: pence - plan,
    currency: 'gbp',
    description,
    'metadata[step]': step,
    'metadata[for]': purpose.slice(0, 200),
    ...mark,
  });
}

type Transaction = { id: string; amount: number; created: number; metadata?: Record<string, string> };

// The company's ledger, newest first, back to since (unix seconds) or a few hundred entries
export async function ledger(env: Env, companyId: string, since = 0): Promise<Transaction[]> {
  const customer = await customerFor(env, companyId);
  const all: Transaction[] = [];
  let after = '';
  for (let page = 0; page < 5; page++) {
    const list = await stripe<{ data: Transaction[]; has_more: boolean }>(env, 'GET', `/customers/${customer.id}/balance_transactions`, {
      limit: 100,
      ...(after && { starting_after: after }),
    });
    all.push(...list.data);
    const last = list.data[list.data.length - 1];
    if (!list.has_more || !last || last.created < since) break;
    after = last.id;
  }
  return all.filter((t) => t.created >= since);
}

// What the plan's allowance has paid for in a period
// (the Corprax team's adjustments are negative or positive entries in the same period)
export const allowanceUsed = (entries: Transaction[], period: string) =>
  Math.max(0, entries.filter((t) => t.metadata?.allowance === period).reduce((sum, t) => sum + t.amount, 0));

// The Corprax team giving a company credit, or setting how much of this period's allowance is used (to test the levels):
// both in the same ledger, the usage change as a pair that leaves the balance as it was
export async function grantCredit(env: Env, companyId: string, pence: number, note: string): Promise<void> {
  const customer = await customerFor(env, companyId);
  await stripe(env, 'POST', `/customers/${customer.id}/balance_transactions`, {
    amount: -pence,
    currency: 'gbp',
    description: `Corprax AI credit from the Corprax team${note ? ` (${note})` : ''}`.slice(0, 350),
    'metadata[granted]': 'true',
  });
}
export async function adjustAllowance(env: Env, companyId: string, delta: number, period: string): Promise<void> {
  if (!delta) return;
  const customer = await customerFor(env, companyId);
  const add = (amount: number, meta: Record<string, string>) =>
    stripe(env, 'POST', `/customers/${customer.id}/balance_transactions`, { amount, currency: 'gbp', description: 'Usage adjusted by the Corprax team', ...meta });
  await add(delta, { 'metadata[allowance]': period, 'metadata[adjust]': 'true' });
  await add(-delta, { 'metadata[planCover]': period, 'metadata[adjust]': 'true' });
}

export interface UsageEntry {
  // Pence: positive for credit used, negative for credit bought
  amount: number;
  at: string;
  step: string;
  for: string;
  // Paid by the plan's included AI credit
  covered?: boolean;
}

// The company's last charges and top-ups, newest first. Work the plan included is shown with covered set, and the
// plan paying it back isn't a line of its own
export async function usageFor(env: Env, companyId: string): Promise<UsageEntry[]> {
  const list = await ledger(env, companyId);
  return list
    .filter((t) => !t.metadata?.planCover && !t.metadata?.adjust)
    .slice(0, 100)
    .map((t) => ({
      amount: t.amount,
      at: new Date(t.created * 1000).toISOString(),
      step: t.metadata?.granted ? 'Credit from Corprax' : t.amount < 0 ? 'Credit bought' : STEP_NAMES[t.metadata?.step ?? ''] ?? 'Corprax AI',
      for: t.metadata?.for ?? '',
      ...(t.metadata?.allowance && { covered: true }),
    }));
}

// A Stripe Checkout page to buy one of the packs; it comes back to the site, which confirms it
export async function startTopUp(env: Env, companyId: string, pence: number, origin: string): Promise<string> {
  const customer = await customerFor(env, companyId);
  const back = (env.SITE_URL || origin || 'https://corprax.app').replace(/\/+$/, '');
  const session = await stripe<Session>(env, 'POST', '/checkout/sessions', {
    mode: 'payment',
    customer: customer.id,
    'line_items[0][quantity]': 1,
    'line_items[0][price_data][currency]': 'gbp',
    'line_items[0][price_data][unit_amount]': pence,
    'line_items[0][price_data][product]': await catalogProduct(env, 'corprax_ai_credit', 'Corprax AI credit', 'Prepaid AI credit for building tests and job simulations. Never expires.'),
    'metadata[corpraxCredit]': 'true',
    'metadata[companyId]': companyId,
    'payment_intent_data[metadata][companyId]': companyId,
    allow_promotion_codes: 'true',
    ...(taxOn(env) && { billing_address_collection: 'required', 'tax_id_collection[enabled]': 'true', 'customer_update[name]': 'auto', 'customer_update[address]': 'auto' }),
    ...taxFields(env),
    success_url: `${back}/?credits=paid&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${back}/?credits=cancelled`,
  });
  return session.url ?? '';
}

// The page Stripe came back to: the session credited if it's paid and belongs to this company
export async function confirmTopUp(env: Env, companyId: string, sessionId: string): Promise<{ added: number; balance: number }> {
  const session = await stripe<Session>(env, 'GET', `/checkout/sessions/${encodeURIComponent(sessionId)}`, { 'expand[]': 'payment_intent' });
  const ours = session.metadata?.companyId === companyId;
  if (ours) await creditSession(env, session);
  // Credited now or already, by an earlier look at the balance
  const added = ours && session.payment_status === 'paid' ? session.amount_total : 0;
  return { added, balance: await balanceFor(env, companyId) };
}
