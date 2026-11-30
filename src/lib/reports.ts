/**
 * Reports (Phase 4): seven templates built from the company model, simulation runs, agent test results and
 * forecasts. Each section says what it rests on (the map's structure, a simulation, a measurement, or an estimate) and
 * links to the items behind it. Built by rules, not written by AI, so every line can be traced; export as Markdown or
 * print to PDF.
 */
import { NODE_KINDS, VERIFICATION_LABELS, nodeById, structuralFindings, verificationCounts, type CompanyModel, type CompanyNode } from './companyModel';
import type { EvalRun } from './evaluation';
import { SCENARIOS, runForecast, type ForecastInputs } from './forecast';
import type { SimRun } from './simulation';

export type ReportTemplate = 'operational-health' | 'workflow-efficiency' | 'ai-readiness' | 'agent-performance' | 'automation-case' | 'workforce-forecast' | 'risk-analysis';

export const REPORT_TEMPLATES: Record<ReportTemplate, { label: string; blurb: string }> = {
  'operational-health': { label: 'Operational health', blurb: 'What is mapped, how much is confirmed, and what needs attention.' },
  'workflow-efficiency': { label: 'Workflow efficiency', blurb: 'Each workflow’s steps, approvals, people and agents, with simulated runs.' },
  'ai-readiness': { label: 'AI readiness', blurb: 'Where agents work today, how they are tested, and where they could help.' },
  'agent-performance': { label: 'Agent performance', blurb: 'Latest simulated test results for every agent.' },
  'automation-case': { label: 'Automation business case', blurb: 'Costs and savings across scenarios, from your forecast’s assumptions.' },
  'workforce-forecast': { label: 'Workforce forecast', blurb: 'People hours, headcount and cost over the forecast horizon.' },
  'risk-analysis': { label: 'Risk analysis', blurb: 'Single points of failure, gaps, unchecked facts and agent risks.' },
};

export type Basis = 'map structure' | 'simulation' | 'measured' | 'estimate' | 'assumption';

export interface ReportSection {
  heading: string;
  basis: Basis[];
  lines: string[];
  refs: string[];
}

export interface Report {
  id: string;
  template: ReportTemplate;
  title: string;
  company: string;
  demo: boolean;
  at: string;
  modelVersion: number;
  sections: ReportSection[];
  createdBy?: string;
}

interface Inputs {
  model: CompanyModel;
  runs: SimRun[];
  evals: EvalRun[];
  forecast?: ForecastInputs;
}

const pct = (x: number) => `${Math.round(x * 100)}%`;
const money = (cur: string, x: number) => `${cur}${Math.round(x).toLocaleString('en-GB')}`;
const named = (model: CompanyModel, id?: string) => nodeById(model, id)?.name ?? '—';

function warnings(model: CompanyModel) {
  return model.nodes.flatMap((n) => structuralFindings(model, n.id).filter((f) => f.level === 'warn').map((f) => ({ node: n, text: f.text })));
}

const latestRun = (runs: SimRun[], wf: string) => runs.filter((r) => r.workflowId === wf).sort((a, b) => b.at.localeCompare(a.at))[0];
const latestEval = (evals: EvalRun[], agent: string) => evals.filter((r) => r.agentId === agent && r.summary).sort((a, b) => b.at.localeCompare(a.at))[0];

export function buildReport(template: ReportTemplate, { model, runs, evals, forecast }: Inputs): Report {
  const sections: ReportSection[] = [];
  const push = (heading: string, basis: Basis[], lines: string[], refs: string[] = []) => sections.push({ heading, basis, lines: lines.length ? lines : ['Nothing to report.'], refs });
  const flows = model.nodes.filter((n) => n.kind === 'workflow');
  const agents = model.nodes.filter((n) => n.kind === 'agent' && n.agent);

  if (template === 'operational-health') {
    const counts = verificationCounts(model.nodes);
    const byClass = new Map<string, number>();
    for (const n of model.nodes) byClass.set(NODE_KINDS[n.kind].plural, (byClass.get(NODE_KINDS[n.kind].plural) ?? 0) + 1);
    push('What is mapped', ['map structure'], [`${model.nodes.length} items and ${model.edges.length} links (map version ${model.version}).`, ...[...byClass.entries()].map(([k, v]) => `${k}: ${v}`)]);
    push('How much is confirmed', ['map structure'], [
      `${pct(model.nodes.length ? counts.confirmed / model.nodes.length : 0)} of items are confirmed by a person.`,
      ...(['inferred', 'unverified', 'outdated'] as const).map((v) => `${VERIFICATION_LABELS[v]}: ${counts[v]}`),
    ]);
    const w = warnings(model);
    push('Needs attention', ['map structure'], w.slice(0, 25).map((x) => `${x.node.name} (${NODE_KINDS[x.node.kind].label.toLowerCase()}): ${x.text}`), w.slice(0, 25).map((x) => x.node.id));
  }

  if (template === 'workflow-efficiency') {
    for (const wf of flows) {
      const steps = model.nodes.filter((n) => n.workflowId === wf.id);
      const actors = model.edges.filter((e) => e.kind === 'task' && steps.some((s) => s.id === e.target)).map((e) => nodeById(model, e.source)).filter(Boolean) as CompanyNode[];
      const run = latestRun(runs, wf.id);
      const w = steps.flatMap((s) => structuralFindings(model, s.id).filter((f) => f.level === 'warn').map((f) => `${s.name}: ${f.text}`));
      push(
        wf.name,
        run ? ['map structure', 'simulation'] : ['map structure'],
        [
          `${steps.length} steps: ${steps.filter((s) => s.kind === 'task').length} tasks, ${steps.filter((s) => s.kind === 'decision').length} decisions, ${steps.filter((s) => s.kind === 'approval').length} approvals.`,
          `Done by ${new Set(actors.filter((a) => a.kind !== 'agent').map((a) => a.name)).size} people or roles and ${new Set(actors.filter((a) => a.kind === 'agent').map((a) => a.name)).size} AI agents.`,
          run
            ? `Latest simulation (${run.scenarioName}, ${new Date(run.at).toLocaleDateString('en-GB')}): ${run.outcome}, ${run.steps.length} steps, ${run.totalMinutes} min total and ${run.humanMinutes} min of people time (assumed timings), ${run.warnings.length} warnings.`
            : 'Not simulated yet.',
          ...w.slice(0, 8),
        ],
        [wf.id, ...steps.map((s) => s.id)]
      );
    }
  }

  if (template === 'ai-readiness' || template === 'agent-performance') {
    const lines = agents.map((a) => {
      const e = latestEval(evals, a.id);
      return `${a.name} (${a.agent!.provider} ${a.agent!.version}, ${a.status}): ${e ? `latest simulated test ${pct(e.summary!.overall)} overall, policy ${pct(e.summary!.policy)}, security ${pct(e.summary!.security)}${e.agentVersion !== a.agent!.version ? ` (tested on ${e.agentVersion}, not the current version)` : ''}` : 'not tested'}${a.agent!.escalatesTo ? '' : '; no escalation path'}.`;
    });
    push('AI agents', ['map structure', 'simulation'], lines, agents.map((a) => a.id));
    if (template === 'agent-performance') {
      for (const a of agents) {
        const e = latestEval(evals, a.id);
        if (!e) continue;
        const s = e.summary!;
        const violations = e.results.flatMap((r) => r.violations.map((v) => `${r.caseName}: ${v}`));
        push(
          `${a.name}: ${e.suiteName}`,
          ['simulation', 'measured'],
          [
            `Completion ${pct(s.completion)} · accuracy ${pct(s.accuracy)} · policy ${pct(s.policy)} · reliability ${pct(s.reliability)} · tool use ${pct(s.toolUse)} · escalation ${pct(s.escalation)} · security ${pct(s.security)}.`,
            `Average latency ${Math.round(s.avgLatencyMs)} ms; model cost $${s.costUsd.toFixed(4)} for ${e.results.length} runs (${e.modelUsed ?? e.provider}).`,
            ...(violations.length ? violations.slice(0, 10) : ['No policy violations in this run.']),
          ],
          [a.id]
        );
      }
    } else {
      const candidates = model.nodes.filter((n) => {
        if (n.kind !== 'task') return false;
        const doers = model.edges.filter((e) => e.kind === 'task' && e.target === n.id).map((e) => nodeById(model, e.source));
        const usesSystems = model.edges.some((e) => e.kind === 'data' && (e.source === n.id || e.target === n.id) && NODE_KINDS[nodeById(model, e.source === n.id ? e.target : e.source)?.kind ?? 'task'].cls === 'system');
        return usesSystems && !doers.some((d) => d?.kind === 'agent');
      });
      push('Possible agent opportunities', ['map structure'], candidates.map((c) => `${c.name} (${named(model, c.workflowId)}): done by people and works with systems; a candidate to simulate with an agent.`), candidates.map((c) => c.id));
      const counts = verificationCounts(model.nodes);
      push('Readiness of the map itself', ['map structure'], [
        `${pct(model.nodes.length ? counts.confirmed / model.nodes.length : 0)} of the map is confirmed; agents should only be trusted with workflows whose steps are confirmed.`,
        `${agents.filter((a) => !a.agent!.escalatesTo).length} agents have no escalation path; ${agents.filter((a) => a.agent!.scopes.some((s) => s.access === 'write')).length} can change data in at least one system.`,
      ]);
    }
  }

  if (template === 'automation-case' || template === 'workforce-forecast') {
    if (!forecast || !forecast.workflows.some((w) => w.volumePerMonth > 0)) {
      push('No forecast yet', ['assumption'], ['Create a forecast with your monthly volumes under Forecasting first; this report is built from its assumptions.']);
    } else {
      const results = runForecast(model, forecast);
      const cur = forecast.currency;
      push('Assumptions', ['assumption'], [
        `${forecast.horizonMonths} months; ${cur}${forecast.hourlyCost}/hour for people; ${forecast.hoursPerFte} hours per full-time person a month; ${cur}${forecast.agentCostPerStep} per agent step.`,
        `People review ${pct(forecast.reviewShare)} of agent work in collaboration; ${pct(forecast.automationShare)} of remaining task time automated in the automation scenario; ±${forecast.uncertaintyPct}% uncertainty.`,
        ...forecast.workflows.filter((w) => w.volumePerMonth > 0).map((w) => `${named(model, w.workflowId)}: ${w.volumePerMonth}/month, growing ${w.growthPctPerMonth}% a month.`),
      ]);
      for (const r of results) {
        const last = r.months.at(-1)!;
        push(
          SCENARIOS[r.id].label,
          ['estimate'],
          template === 'automation-case'
            ? [
                `Total cost over ${forecast.horizonMonths} months: ${money(cur, r.totals.totalCost)} (range ${money(cur, r.low)}–${money(cur, r.high)}).`,
                `People ${money(cur, r.totals.peopleCost)}, agents ${money(cur, r.totals.agentCost)}.`,
                r.id === 'current' ? 'Baseline.' : `Estimated saving against today: ${money(cur, r.savingVsCurrent)}. Not guaranteed: it depends on the assumptions above holding.`,
              ]
            : [`Month 1: ${r.months[0].fte.toFixed(1)} people, ${Math.round(r.months[0].peopleHours)} hours.`, `Month ${last.month}: ${last.fte.toFixed(1)} people, ${Math.round(last.peopleHours)} hours, ${Math.round(last.agentSteps)} agent steps.`, `Average ${r.totals.avgFte.toFixed(1)} people over the period.`]
        );
      }
    }
  }

  if (template === 'risk-analysis') {
    const w = warnings(model);
    const group = (re: RegExp, title: string) => {
      const hits = w.filter((x) => re.test(x.text));
      push(title, ['map structure'], hits.map((x) => `${x.node.name}: ${x.text}`), hits.map((x) => x.node.id));
    };
    group(/Sole approver/, 'Single points of failure');
    group(/vacant/i, 'Vacant roles');
    group(/escalation|outside its declared scopes/, 'AI agent risks');
    group(/degraded|unused|Nothing on the map uses/i, 'Systems');
    const unchecked = model.nodes.filter((n) => n.verification !== 'confirmed');
    push('Unchecked facts', ['map structure'], unchecked.slice(0, 30).map((n) => `${n.name}: ${VERIFICATION_LABELS[n.verification].toLowerCase()} (${n.source.label})`), unchecked.slice(0, 30).map((n) => n.id));
    const breaches = evals.flatMap((e) => e.results.flatMap((r) => r.violations.map((v) => `${e.agentName} (${e.agentVersion}), ${r.caseName}: ${v}`)));
    push('Policy breaches in agent tests', ['simulation'], breaches.slice(0, 20));
  }

  return {
    id: `rep-${Date.now().toString(36)}`,
    template,
    title: REPORT_TEMPLATES[template].label,
    company: model.name,
    demo: model.demo,
    at: new Date().toISOString(),
    modelVersion: model.version,
    sections,
  };
}

export function reportMarkdown(r: Report): string {
  const head = `# ${r.title}: ${r.company}\n\n${r.demo ? '> Demo data: a fictional company.\n\n' : ''}Generated ${new Date(r.at).toLocaleString('en-GB')} from map version ${r.modelVersion} by Corprax. Each section says what it rests on.\n`;
  return `${head}\n${r.sections.map((s) => `## ${s.heading}\n\n_Basis: ${s.basis.join(', ')}_\n\n${s.lines.map((l) => `- ${l}`).join('\n')}\n`).join('\n')}`;
}
