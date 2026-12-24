import { createHash } from 'node:crypto';

/**
 * How many new AI-built job simulations a plan includes (PlanInfo.customSims), kept on the server.
 *
 * Writing a simulation takes several requests. The first of a new one is marked in the company's ledger (metadata
 * customSim) with a key made from what was asked for, so its later stages, and trying again after a failure, count once.
 * Changing a simulation already built never counts.
 */

type Entry = { id: string; created: number; metadata?: Record<string, string> };

// The month of a subscription's period that now falls in: the period itself when it's monthly
export function monthWindow(period: { start: number; end: number }, now: number): { start: number; end: number } {
  if (period.end - period.start <= 32 * 86400) return period;
  // The same day each month as the period began, or the month's last day when it's shorter
  const from = new Date(period.start * 1000);
  const at = (months: number) => {
    const d = new Date(from);
    d.setUTCDate(1);
    d.setUTCMonth(d.getUTCMonth() + months);
    d.setUTCDate(Math.min(from.getUTCDate(), new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate()));
    return d.getTime() / 1000;
  };
  let n = 0;
  while (at(n + 1) <= now && at(n + 1) < period.end) n++;
  return { start: at(n), end: Math.min(at(n + 1), period.end) };
}

// The simulations begun since a time, oldest first, each once
export const builtSims = (newestFirst: Entry[], since: number): string[] => [
  ...new Set(newestFirst.filter((t) => t.created >= since && t.metadata?.customSim).map((t) => t.metadata!.customSim).reverse()),
];

type SimRequest = { stage?: string; kind?: string; draft?: unknown; current?: unknown; jobTitle?: string; brief?: string; plan?: { title?: string } } | null;

// What a request is to the limit: planning a new simulation, or writing one (its key, and whether this starts it)
export function simRequest(route: string, body: unknown): { planning: true } | { planning: false; key: string; starts: boolean; change: boolean } | null {
  const req = body as SimRequest;
  if (route === 'plan-test') return req && ['simulation', 'standalone'].includes(req.kind ?? '') && !req.draft ? { planning: true } : null;
  if (route !== 'write-job-sim' || !req) return null;
  const key = createHash('sha256').update(JSON.stringify([req.jobTitle ?? '', req.plan?.title ?? '', req.brief ?? ''])).digest('hex').slice(0, 24);
  const first = req.stage !== 'desk' && req.stage !== 'script';
  return { planning: false, key, starts: first && !req.current, change: !!req.current };
}

// included: the plan covers it; extra: past the plan's number, so bought credit pays; none: the plan has none
export function simCover(built: string[], limit: number, key: string): 'included' | 'extra' | 'none' {
  if (limit <= 0) return 'none';
  const at = built.indexOf(key);
  return (at === -1 ? built.length : at) < limit ? 'included' : 'extra';
}
