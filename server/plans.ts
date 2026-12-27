/**
 * Corprax's company plans: what each costs and what it unlocks. One list, read by the server (what Stripe charges, the
 * AI allowance) and the site (the pricing page and every paywall), so the two can't disagree.
 *
 * Agreed 2026-12-24 (docs/pricing.md, "Price list from 2026-12-24"), in Australian dollars. Candidates are always free.
 * Subscriptions sold before that, in pounds, keep their price and limits (LEGACY_LIMITS).
 */

export type PlanId = 'free' | 'per-job' | 'starter' | 'growth' | 'scale' | 'enterprise';
export type Interval = 'month' | 'year';

// What a plan unlocks beyond the free one
export type Feature =
  // Integrity report, answer-by-answer review, job simulation replay and why they fit; free sees the score only
  | 'full-reports'
  // Corprax's ready-made job simulations on a job
  | 'library-job-sims'
  // Searching Corprax's pool of tested candidates and inviting them to a job
  | 'pool-search'
  | 'csv-export'
  | 'branding'
  // Buying AI credit beyond the plan's allowance
  | 'ai-top-ups';

export interface PlanInfo {
  id: PlanId;
  name: string;
  // Australian dollars a month, and for a year paid at once; per-job is dollars per role, once
  monthly: number;
  yearly: number;
  // Open jobs at once; Infinity for no limit. Per job is one per pass
  jobs: number;
  // Applicants a company can see on each job; the rest wait behind an upgrade
  applicantsPerJob: number;
  // People on the company's account, the owner included
  // No limit on any plan for now (user, 2026-12-27). To bring limits back, set a number here or in the admin page's
  // tiers; keep companies already over it unlimited, or server/planLimits.ts sends their newest colleagues back to pending
  seats: number;
  // AI credit included, in pence: each month (free: once, per job: per pass)
  aiAllowance: number;
  // New AI-built job simulations included: each month (per job: per pass). Past them, each is paid from bought credit;
  // none means the plan can't build them. Changing one already built never counts
  customSims: number;
  features: Feature[];
}

// What plans and passes are charged in (AI credit packs are still sold in pounds: a credit is a penny of the ledger)
export const PLAN_CURRENCY = 'aud';

const PAID: Feature[] = ['library-job-sims', 'full-reports', 'ai-top-ups'];

export const PLANS: Record<PlanId, PlanInfo> = {
  free: { id: 'free', name: 'Free', monthly: 0, yearly: 0, jobs: 1, applicantsPerJob: 15, seats: Infinity, aiAllowance: 200, customSims: 0, features: ['library-job-sims'] },
  'per-job': { id: 'per-job', name: 'Pay per role', monthly: 499, yearly: 0, jobs: 1, applicantsPerJob: Infinity, seats: Infinity, aiAllowance: 1000, customSims: 1, features: PAID },
  starter: { id: 'starter', name: 'Starter', monthly: 299, yearly: 2990, jobs: 2, applicantsPerJob: Infinity, seats: Infinity, aiAllowance: 1000, customSims: 0, features: PAID },
  growth: {
    id: 'growth',
    name: 'Growth',
    monthly: 399,
    yearly: 3960,
    jobs: 10,
    applicantsPerJob: Infinity,
    seats: Infinity,
    aiAllowance: 2500,
    customSims: 2,
    features: [...PAID, 'pool-search'],
  },
  scale: {
    id: 'scale',
    name: 'Scale',
    monthly: 990,
    yearly: 9900,
    jobs: Infinity,
    applicantsPerJob: Infinity,
    seats: Infinity,
    aiAllowance: 6000,
    customSims: 8,
    features: [...PAID, 'pool-search', 'csv-export', 'branding'],
  },
  // Set by the Corprax team after a sales call; everything, with an allowance agreed per company
  enterprise: {
    id: 'enterprise',
    name: 'Enterprise',
    monthly: 0,
    yearly: 0,
    jobs: Infinity,
    applicantsPerJob: Infinity,
    seats: Infinity,
    aiAllowance: 10000,
    customSims: Infinity,
    features: [...PAID, 'pool-search', 'csv-export', 'branding'],
  },
};

// Growth is priced to be the one picked: $100 over Starter for five times the open jobs and custom simulations (user,
// 2026-12-27). Jobs are counted open at once, so closing or deleting one makes room
// Subscriptions sold online, cheapest first
export const SUBSCRIPTIONS: PlanId[] = ['starter', 'growth', 'scale'];
export const RANK: PlanId[] = ['free', 'per-job', 'starter', 'growth', 'scale', 'enterprise'];
// AI is shown to companies in credits, never pounds beside the plan's price (user, 2026-12-22): 1 credit is 1p of
// allowance, so every amount kept in pence is also the number of credits
export const creditsText = (pence: number) => {
  const n = Math.max(0, Math.round(pence));
  return `${n.toLocaleString('en-GB')} credit${n === 1 ? '' : 's'}`;
};

// How long a per-job pass keeps its job open; one bought before 2026-12-24 (no passDays on its payment) keeps its 30
export const PASS_DAYS = 60;
export const OLD_PASS_DAYS = 30;

// Cents Stripe charges
export const priceCents = (plan: PlanId, interval: Interval) => Math.round((interval === 'year' ? PLANS[plan].yearly : PLANS[plan].monthly) * 100);

// Subscribers from before 2026-12-24 pay in pounds and keep the limits they signed up to (what's unlocked follows the
// plan now, which only adds to theirs)
const LEGACY_LIMITS: Partial<Record<PlanId, Partial<PlanInfo>>> = {
  starter: { jobs: 3, seats: Infinity, customSims: Infinity },
  growth: { jobs: 10, seats: Infinity, customSims: Infinity },
  scale: { jobs: Infinity, seats: Infinity, customSims: Infinity },
};
export const planInfo = (plan: PlanId, legacy?: boolean): PlanInfo => (legacy ? { ...PLANS[plan], ...LEGACY_LIMITS[plan] } : PLANS[plan]);

export const hasFeature = (plan: PlanId, feature: Feature) => PLANS[plan].features.includes(feature);
// The cheapest plan with a feature, for "Upgrade to Growth" buttons
export const cheapestWith = (feature: Feature): PlanId => RANK.find((p) => p !== 'per-job' && hasFeature(p, feature)) ?? 'scale';

// What the site is told about a company's plan (the /api/billing answer)
export interface PlanStatus {
  // false when the site doesn't take payments (no Stripe key) or for the Corprax team: nothing is locked
  billing: boolean;
  plan: PlanId;
  interval?: Interval;
  // The subscription: when it renews or ends, and whether it was cancelled (it ends then)
  renewsAt?: string;
  cancelsAtEnd?: boolean;
  // Payment failed: the plan holds while Stripe retries
  pastDue?: boolean;
  // Subscribed before 2026-12-24, in pounds, with that plan's limits
  legacy?: boolean;
  // New AI-built job simulations this month (or on the pass): built, and included (null: no limit)
  sims?: { included: number | null; used: number };
  // Per-job passes still open, newest first
  passes: { id: string; endsAt: string }[];
  // Jobs that can be open at once, free one included
  jobLimit: number;
  ai: { allowance: number; used: number; credit: number; resets?: string };
}

// Firestore keeps a plan only the Corprax team can set ('per-job' there means a pass with no end); the older names are
// read as the nearest plan now
export function planFromRecord(value: unknown): PlanId {
  return typeof value === 'string' && (RANK as string[]).includes(value) ? (value as PlanId) : 'free';
}

export const higher = (a: PlanId, b: PlanId): PlanId => (RANK.indexOf(a) >= RANK.indexOf(b) ? a : b);

// --- What the Corprax team changed (settings/plans in Firestore) ---

// The team can change each tier's price, limits, AI allowance and features from the admin page. Kept in one
// Firestore document anyone can read; -1 or null means no limit (Firestore can't store Infinity everywhere)
export type TierChange = Partial<Pick<PlanInfo, 'monthly' | 'yearly' | 'customSims' | 'jobs' | 'applicantsPerJob' | 'seats' | 'aiAllowance' | 'features'>>;
export type TierSettings = Partial<Record<PlanId, TierChange>>;
// The field of settings/plans they're in. The older 'tiers' field holds pound prices and is never read, so £99 can't be
// taken for A$99
export const TIERS_FIELD = 'tiersAud';

const copy = (p: PlanInfo): PlanInfo => ({ ...p, features: [...p.features] });
export const DEFAULT_PLANS: Record<PlanId, PlanInfo> = Object.fromEntries(Object.entries(PLANS).map(([k, v]) => [k, copy(v)])) as Record<PlanId, PlanInfo>;
export const ALL_FEATURES: Feature[] = ['full-reports', 'library-job-sims', 'pool-search', 'csv-export', 'branding', 'ai-top-ups'];
export const FEATURE_NAMES: Record<Feature, string> = {
  'full-reports': 'Full reports (integrity, answers, replay, fit)',
  'library-job-sims': 'Corprax’s ready-made job simulations',
  'pool-search': 'Search and invite tested candidates',
  'csv-export': 'CSV export',
  branding: 'Branding on tests',
  'ai-top-ups': 'Buy AI credit',
};

const limit = (v: unknown, fallback: number) => (v === null || v === -1 ? Infinity : typeof v === 'number' && v >= 0 ? v : fallback);

// The defaults with the team's changes on top, written into PLANS so everything reading it follows
export function applyTiers(settings: TierSettings | null | undefined) {
  for (const id of RANK) {
    const base = DEFAULT_PLANS[id];
    const c = settings?.[id] ?? {};
    PLANS[id] = {
      ...copy(base),
      monthly: typeof c.monthly === 'number' && c.monthly >= 0 ? c.monthly : base.monthly,
      // A year not set beside a changed month is ten months' price
      yearly: typeof c.yearly === 'number' && c.yearly >= 0 ? c.yearly : typeof c.monthly === 'number' && c.monthly !== base.monthly ? c.monthly * 10 : base.yearly,
      customSims: limit(c.customSims, base.customSims),
      jobs: limit(c.jobs, base.jobs),
      applicantsPerJob: limit(c.applicantsPerJob, base.applicantsPerJob),
      seats: limit(c.seats, base.seats),
      aiAllowance: typeof c.aiAllowance === 'number' && c.aiAllowance >= 0 ? c.aiAllowance : base.aiAllowance,
      features: Array.isArray(c.features) ? c.features.filter((f): f is Feature => ALL_FEATURES.includes(f)) : base.features,
    };
  }
}
// Back to what Firestore can store
export const storedLimit = (n: number) => (Number.isFinite(n) ? n : -1);

// An admin trying the site as a plan, with AI used and credit set to test each level (never charged)
export interface PlanPreview {
  plan: PlanId;
  used: number;
  credit: number;
}

// Paywalls switch: true gives every company every feature with no limits and free AI (used for testing 2026-12-12 to 2026-12-14)
export const PAYWALLS_OFF = false;
