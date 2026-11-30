/**
 * Forecasting (Phase 4): workload, staffing, cost and agent usage for the company's workflows under three scenarios:
 *   current        steps run as today (agents only where an active or pilot agent does the step)
 *   collaboration  agents also take the steps planned agents are linked to, with people reviewing a share of them
 *   automation     on top of that, a chosen share of the remaining people time on tasks is automated
 * Every number comes from the company's own assumptions (volumes, minutes per step, costs, growth) and is shown as a
 * range, never as a promise.
 */
import { nodeById, newId, type CompanyModel, type CompanyNode } from './companyModel';

export interface WorkflowAssumption {
  workflowId: string;
  volumePerMonth: number;
  growthPctPerMonth: number;
}

export interface ForecastInputs {
  id: string;
  name: string;
  horizonMonths: number;
  hourlyCost: number;
  hoursPerFte: number;
  agentCostPerStep: number;
  // Share of people's review time kept when an agent takes a step (collaboration)
  reviewShare: number;
  // Share of the remaining people task time automated (automation scenario)
  automationShare: number;
  uncertaintyPct: number;
  workflows: WorkflowAssumption[];
  // Step id → minutes per run (otherwise the step's "Minutes" detail or a default by type)
  minutes: Record<string, number>;
  currency: string;
  createdAt: string;
  createdBy?: string;
}

export type ScenarioId = 'current' | 'collaboration' | 'automation';
export const SCENARIOS: Record<ScenarioId, { label: string; blurb: string }> = {
  current: { label: 'Current workforce', blurb: 'Steps run as they do today.' },
  collaboration: { label: 'Human–agent collaboration', blurb: 'Planned agents take their steps; people review a share.' },
  automation: { label: 'More automation', blurb: 'Plus a share of the remaining people task time automated.' },
};

export interface MonthPoint {
  month: number;
  runs: number;
  peopleHours: number;
  fte: number;
  peopleCost: number;
  agentSteps: number;
  agentCost: number;
  totalCost: number;
}

export interface ScenarioResult {
  id: ScenarioId;
  months: MonthPoint[];
  totals: Omit<MonthPoint, 'month' | 'fte'> & { avgFte: number };
  low: number;
  high: number;
  savingVsCurrent: number;
}

const DEFAULT_MINUTES: Partial<Record<CompanyNode['kind'], number>> = { task: 15, approval: 30, decision: 2 };

export const defaultInputs = (model: CompanyModel): ForecastInputs => ({
  id: newId('fc'),
  name: 'Forecast',
  horizonMonths: 12,
  hourlyCost: 30,
  hoursPerFte: 140,
  agentCostPerStep: 0.05,
  reviewShare: 0.2,
  automationShare: 0.3,
  uncertaintyPct: 20,
  workflows: model.nodes.filter((n) => n.kind === 'workflow').map((w) => ({ workflowId: w.id, volumePerMonth: 0, growthPctPerMonth: 0 })),
  minutes: {},
  currency: '£',
  createdAt: new Date().toISOString(),
});

export const stepMinutes = (inputs: ForecastInputs, step: CompanyNode) => inputs.minutes[step.id] ?? (Number(step.metadata.Minutes) || DEFAULT_MINUTES[step.kind] || 0);

interface StepProfile {
  minutes: number;
  task: boolean;
  activeAgent: boolean;
  plannedAgent: boolean;
}

function profile(model: CompanyModel, inputs: ForecastInputs, workflowId: string): StepProfile[] {
  return model.nodes
    .filter((n) => n.workflowId === workflowId && (n.kind === 'task' || n.kind === 'approval' || n.kind === 'decision'))
    .map((s) => {
      const agents = model.edges.filter((e) => e.kind === 'task' && e.target === s.id).map((e) => nodeById(model, e.source)).filter((a): a is CompanyNode => a?.kind === 'agent');
      return {
        minutes: stepMinutes(inputs, s),
        task: s.kind === 'task',
        activeAgent: s.kind === 'task' && agents.some((a) => a.status === 'active' || a.status === 'pilot'),
        plannedAgent: s.kind === 'task' && agents.length > 0,
      };
    });
}

// People minutes and agent steps for one run of a workflow, by scenario
export function perRun(steps: StepProfile[], scenario: ScenarioId, inputs: ForecastInputs): { peopleMinutes: number; agentSteps: number } {
  let people = 0;
  let agent = 0;
  for (const s of steps) {
    const byAgent = scenario === 'current' ? s.activeAgent : s.plannedAgent;
    if (byAgent) {
      agent += 1;
      if (scenario !== 'current' && !s.activeAgent) people += s.minutes * inputs.reviewShare;
      continue;
    }
    if (scenario === 'automation' && s.task) {
      people += s.minutes * (1 - inputs.automationShare);
      agent += inputs.automationShare;
    } else people += s.minutes;
  }
  return { peopleMinutes: people, agentSteps: agent };
}

export function runForecast(model: CompanyModel, inputs: ForecastInputs): ScenarioResult[] {
  const ids: ScenarioId[] = ['current', 'collaboration', 'automation'];
  const out = ids.map((id) => {
    const months: MonthPoint[] = [];
    for (let m = 0; m < inputs.horizonMonths; m++) {
      let runs = 0,
        peopleHours = 0,
        agentSteps = 0;
      for (const w of inputs.workflows) {
        if (!w.volumePerMonth) continue;
        const volume = w.volumePerMonth * Math.pow(1 + w.growthPctPerMonth / 100, m);
        const r = perRun(profile(model, inputs, w.workflowId), id, inputs);
        runs += volume;
        peopleHours += (volume * r.peopleMinutes) / 60;
        agentSteps += volume * r.agentSteps;
      }
      const peopleCost = peopleHours * inputs.hourlyCost;
      const agentCost = agentSteps * inputs.agentCostPerStep;
      months.push({ month: m + 1, runs, peopleHours, fte: peopleHours / inputs.hoursPerFte, peopleCost, agentSteps, agentCost, totalCost: peopleCost + agentCost });
    }
    const sum = (k: keyof MonthPoint) => months.reduce((a, p) => a + p[k], 0);
    const totals = { runs: sum('runs'), peopleHours: sum('peopleHours'), peopleCost: sum('peopleCost'), agentSteps: sum('agentSteps'), agentCost: sum('agentCost'), totalCost: sum('totalCost'), avgFte: months.length ? sum('fte') / months.length : 0 };
    const u = inputs.uncertaintyPct / 100;
    return { id, months, totals, low: totals.totalCost * (1 - u), high: totals.totalCost * (1 + u), savingVsCurrent: 0 };
  });
  const base = out[0].totals.totalCost;
  for (const s of out) s.savingVsCurrent = base - s.totals.totalCost;
  return out;
}
