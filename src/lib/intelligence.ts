/**
 * Intelligence (Phase 4): the company data the assistant reads, written compactly from exactly what this person can
 * see (the model in the browser is already filtered by their role), plus simulation runs, agent tests and forecasts.
 * The answer's evidence ids are matched back to items on the map so every claim can be opened.
 */
import { NODE_KINDS, nodeById, structuralFindings, type CompanyModel } from './companyModel';
import type { EvalRun } from './evaluation';
import { runForecast, type ForecastInputs } from './forecast';
import type { SimRun } from './simulation';
import { aiFetch } from './aiRequest';

export interface Recommendation {
  title: string;
  type: string;
  evidence: string[];
  basis: string;
  benefit: string;
  cost: string;
  risk: string;
  dependencies: string;
  uncertainty: 'low' | 'medium' | 'high';
}

export interface IntelAnswer {
  answer: string;
  recommendations: Recommendation[];
  caveats: string;
  model?: string;
}

export function digest(model: CompanyModel, runs: SimRun[], evals: EvalRun[], forecasts: ForecastInputs[]): string {
  const name = (id?: string) => nodeById(model, id)?.name ?? '';
  const items = model.nodes.map((n) =>
    [n.id, NODE_KINDS[n.kind].label, n.name, n.status, n.verification, n.departmentId ? `dept=${name(n.departmentId)}` : '', n.workflowId ? `workflow=${name(n.workflowId)}` : '', n.ownerId ? `owner=${name(n.ownerId)}` : '', n.description, n.agent ? `agent: ${n.agent.provider} ${n.agent.version}; scopes ${n.agent.scopes.map((s) => `${s.access} ${name(s.systemId)}`).join(', ')}; escalates to ${name(n.agent.escalatesTo) || 'nobody'}` : '', Object.entries(n.metadata).map(([k, v]) => `${k}=${v}`).join('; ')]
      .filter(Boolean)
      .join(' | ')
  );
  const links = model.edges.map((e) => `${e.source} -${e.kind}${e.label ? `(${e.label})` : ''}-> ${e.target}${e.data?.length ? ` [${e.data.join(', ')}]` : ''}${e.verification !== 'confirmed' ? ` {${e.verification}}` : ''}`);
  const findings = model.nodes.flatMap((n) => structuralFindings(model, n.id).filter((f) => f.level === 'warn').map((f) => `${n.id}: ${f.text}`));
  const sims = runs.slice(0, 20).map((r) => `${r.workflowName} / ${r.scenarioName}: ${r.outcome}, ${r.steps.length} steps, ${r.totalMinutes} min total, ${r.humanMinutes} min people (assumed timings), warnings: ${r.warnings.join('; ') || 'none'}`);
  const tests = evals
    .filter((e) => e.summary)
    .slice(0, 20)
    .map((e) => `${e.agentId} ${e.agentName} ${e.agentVersion} on "${e.suiteName}": overall ${Math.round(e.summary!.overall * 100)}%, completion ${Math.round(e.summary!.completion * 100)}%, policy ${Math.round(e.summary!.policy * 100)}%, security ${Math.round(e.summary!.security * 100)}%, violations: ${e.results.flatMap((r) => r.violations).join('; ') || 'none'}`);
  const fc = forecasts.slice(0, 3).map((f) => {
    const r = runForecast(model, f);
    return `${f.name}: ${r.map((s) => `${s.id} ${f.currency}${Math.round(s.totals.totalCost)} over ${f.horizonMonths} months (±${f.uncertaintyPct}%)`).join('; ')}`;
  });
  return [
    `Company: ${model.name}${model.demo ? ' (DEMO: fictional)' : ''}, map version ${model.version}`,
    `ITEMS (id | kind | name | status | verification | ...)\n${items.join('\n')}`,
    `LINKS\n${links.join('\n')}`,
    `STRUCTURAL CHECKS\n${findings.join('\n') || 'none'}`,
    `SIMULATION RUNS (simulated)\n${sims.join('\n') || 'none'}`,
    `AGENT TESTS (simulated)\n${tests.join('\n') || 'none'}`,
    `FORECASTS (estimates from the company's assumptions)\n${fc.join('\n') || 'none'}`,
  ].join('\n\n');
}

export async function askIntelligence(question: string, d: string): Promise<IntelAnswer | { error: string }> {
  const res = await aiFetch('/api/map-intel', { question, digest: d });
  const json = await res.json().catch(() => ({}));
  if (res.status === 402) return { error: 'Your company is out of AI credit.' };
  if (!res.ok) return { error: json.error === 'not-configured' ? "Corprax's AI isn't set up on this server." : json.error ?? `HTTP ${res.status}` };
  return json as IntelAnswer;
}
