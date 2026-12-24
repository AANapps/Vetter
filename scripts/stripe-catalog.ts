// Puts every Corprax plan in a Stripe account's product catalogue ahead of the first sale (the site also makes each one
// the first time it's sold, so this is only so the catalogue is complete and checkable). Works on test or live keys.
// Prices come from server/plans.ts plus any admin tier edits (settings/plans). Run from the repo root:
//   npx esbuild scripts/stripe-catalog.ts --bundle --platform=node --format=esm --outfile=/tmp/stripe-catalog.mjs
//   STRIPE_SECRET_KEY=sk_live_... node /tmp/stripe-catalog.mjs      (without it, the key in .env.local is used)
import { readFileSync } from 'fs';
import { loadTiers, priceFor, passPrice } from '../server/billing';
import { catalogProduct, stripe } from '../server/credits';
import { SUBSCRIPTIONS, PLANS, priceCents } from '../server/plans';
const env: Record<string, string> = {};
for (const f of ['.env', '.env.local']) { try { for (const l of readFileSync(f, 'utf8').split('\n')) { const m = l.match(/^\s*([A-Z_][A-Z0-9_]*)\s*=\s*"?([^"\n]*)"?\s*$/); if (m) env[m[1]] = m[2]; } } catch {} }
Object.assign(env, process.env);
(async () => {
  const key = env.STRIPE_SECRET_KEY || '';
  if (!/^(sk|rk)_(test|live)_/.test(key)) throw new Error('need STRIPE_SECRET_KEY');
  console.log(`Stripe ${key.includes('_live_') ? 'LIVE' : 'test'} account`);
  await loadTiers(env, true);
  for (const plan of SUBSCRIPTIONS)
    for (const interval of ['month', 'year'] as const)
      console.log(`${PLANS[plan].name} / ${interval}: A$${priceCents(plan, interval) / 100} → ${await priceFor(env, plan, interval)}`);
  console.log(`Role pass: A$${PLANS['per-job'].monthly} → ${await passPrice(env)}`);
  console.log(`AI credit product → ${await catalogProduct(env, 'corprax_ai_credit', 'Corprax AI credit', 'Prepaid AI credit for building tests and job simulations. Never expires.')}`);
  const prices = await stripe<{ data: { lookup_key: string }[] }>(env, 'GET', '/prices', { active: 'true', limit: 100 });
  console.log('Active lookup keys:', prices.data.map((p) => p.lookup_key).filter(Boolean).sort().join(', '));
})().catch((e) => { console.error(e.message || e); process.exit(1); });
