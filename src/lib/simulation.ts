/**
 * Workflow simulator (Phase 3): walks a workflow on the company map step by step in a sandbox. Each step runs as what
 * it is: a task done by a person or an agent, a decision, a human approval, an event. Data moving to and from systems
 * is recorded as what *would* be sent: nothing here touches a live system. A scenario sets the synthetic data, the
 * branch each decision takes, each approval's answer, and where an exception happens.
 *
 * Durations are the scenario's assumptions (or a step's "Minutes" detail), never measurements; the result says so.
 * Agent steps run scripted unless an agent runner is passed in, which calls the agent simulator (server/agentSim.ts).
 */
import { NODE_KINDS, nodeById, newId, type CompanyEdge, type CompanyModel, type CompanyNode } from './companyModel';
import { addEdgeOp, addNodeOp, type Actor, type ChangeOp } from './modelChanges';

export interface Scenario {
  id: string;
  name: string;
  workflowId: string;
  description: string;
  // Synthetic data the run starts with: labelled, made up for the test
  data: Record<string, string>;
  // Decision step id → branch label to take
  decisions: Record<string, string>;
  // Approval step id → answer
  approvals: Record<string, 'approve' | 'reject'>;
  // Steps that fail in this scenario (the exception path)
  failAt: string[];
  // Step id → minutes it takes in this scenario (an assumption)
  minutes: Record<string, number>;
  agentMode: 'scripted' | 'live';
  createdAt: string;
  createdBy?: string;
}

export interface AgentStepOutcome {
  outcome: 'completed' | 'escalated' | 'failed' | 'refused' | 'not-configured';
  summary: string;
  actions: { type: string; system?: string; detail?: string; denied?: boolean }[];
  latencyMs: number;
  costUsd?: number;
}

export interface TraceStep {
  stepId: string;
  name: string;
  kind: CompanyNode['kind'];
  actors: { id: string; name: string; kind: CompanyNode['kind'] }[];
  startMin: number;
  minutes: number;
  assumedMinutes: boolean;
  inputs: string[];
  outputs: string[];
  // Sandbox records of what would go to or come from systems
  systemCalls: string[];
  branch?: string;
  status: 'done' | 'error' | 'escalated' | 'rejected';
  note: string;
  agent?: AgentStepOutcome;
}

export interface SimRun {
  id: string;
  kind: 'workflow';
  mode: 'simulated';
  workflowId: string;
  workflowName: string;
  scenarioId: string;
  scenarioName: string;
  at: string;
  modelVersion: number;
  steps: TraceStep[];
  outcome: 'completed' | 'failed' | 'stopped';
  totalMinutes: number;
  humanMinutes: number;
  agentSteps: number;
  humanSteps: number;
  approvals: number;
  systemCalls: number;
  warnings: string[];
  createdBy?: string;
}

export type AgentRunner = (agent: CompanyNode, step: CompanyNode, scenario: Scenario, context: string[]) => Promise<AgentStepOutcome>;

const DEFAULT_MINUTES: Partial<Record<CompanyNode['kind'], number>> = { task: 15, approval: 30, decision: 2, event: 0 };
const AGENT_MINUTES = 1;
const MAX_STEPS = 200;

const isActor = (n?: CompanyNode) => !!n && (n.kind === 'employee' || n.kind === 'role' || n.kind === 'agent' || n.kind === 'team');
const isSystem = (n?: CompanyNode) => !!n && NODE_KINDS[n.kind].cls === 'system';

export const workflowSteps = (model: CompanyModel, workflowId: string) => model.nodes.filter((n) => n.workflowId === workflowId);

export function emptyScenario(workflowId: string, name = 'Standard case'): Scenario {
  return { id: newId('scn'), name, workflowId, description: '', data: {}, decisions: {}, approvals: {}, failAt: [], minutes: {}, agentMode: 'scripted', createdAt: new Date().toISOString() };
}

export async function simulateWorkflow(model: CompanyModel, scenario: Scenario, runAgent?: AgentRunner): Promise<SimRun> {
  const wf = nodeById(model, scenario.workflowId);
  if (!wf) throw new Error('That workflow is no longer on the map.');
  const control = (from: string) => model.edges.filter((e) => e.kind === 'control' && e.source === from);
  const warnings: string[] = [];
  const steps: TraceStep[] = [];
  const queue: string[] = control(wf.id).map((e) => e.target);
  if (queue.length === 0) warnings.push('The workflow has no first step: link it to its start with a control link.');
  const visits = new Map<string, number>();
  let clock = 0;
  let outcome: SimRun['outcome'] = 'completed';
  const context = Object.entries(scenario.data).map(([k, v]) => `${k}: ${v}`);

  while (queue.length) {
    if (steps.length >= MAX_STEPS) {
      warnings.push(`Stopped after ${MAX_STEPS} steps.`);
      outcome = 'stopped';
      break;
    }
    const id = queue.shift()!;
    const node = nodeById(model, id);
    if (!node) continue;
    const seen = (visits.get(id) ?? 0) + 1;
    visits.set(id, seen);
    if (seen > 3) {
      warnings.push(`"${node.name}" was reached more than three times: the workflow loops. Stopped.`);
      outcome = 'stopped';
      break;
    }

    const into = model.edges.filter((e) => e.target === id);
    const outOf = model.edges.filter((e) => e.source === id);
    const actors = into.filter((e) => e.kind === 'task').map((e) => nodeById(model, e.source)).filter(isActor) as CompanyNode[];
    const agents = actors.filter((a) => a.kind === 'agent');
    const humans = actors.filter((a) => a.kind !== 'agent');
    const dataIn = into.filter((e) => e.kind === 'data');
    const dataOut = outOf.filter((e) => e.kind === 'data');
    const describe = (e: CompanyEdge, other: string) => `${nodeById(model, other)?.name ?? other}${e.data?.length ? ` (${e.data.join(', ')})` : ''}`;
    const systemCalls = [
      ...dataIn.filter((e) => isSystem(nodeById(model, e.source))).map((e) => `Read from ${describe(e, e.source)}: sandbox, synthetic data`),
      ...dataOut.filter((e) => isSystem(nodeById(model, e.target))).map((e) => `Would send to ${describe(e, e.target)}: recorded, not sent`),
    ];
    const assumed = scenario.minutes[id] === undefined && node.metadata.Minutes === undefined;
    // A step run by a rule-based automation (metadata.Automation, from "Automate this") takes a minute and no one's time
    const automated = !!node.metadata.Automation && !humans.length && !agents.length;
    let minutes = scenario.minutes[id] ?? (Number(node.metadata.Minutes) || ((agents.length && !humans.length) || automated ? AGENT_MINUTES : DEFAULT_MINUTES[node.kind] ?? 5));

    const step: TraceStep = {
      stepId: id,
      name: node.name,
      kind: node.kind,
      actors: actors.map((a) => ({ id: a.id, name: a.name, kind: a.kind })),
      startMin: clock,
      minutes,
      assumedMinutes: assumed,
      inputs: dataIn.map((e) => describe(e, e.source)),
      outputs: dataOut.map((e) => describe(e, e.target)),
      systemCalls,
      status: 'done',
      note: '',
    };

    if (scenario.failAt.includes(id)) {
      step.status = 'error';
      step.note = 'Exception in this scenario: the step failed.';
      steps.push(step);
      outcome = 'failed';
      break;
    }

    if (node.kind === 'task' && agents.length) {
      if (scenario.agentMode === 'live' && runAgent) {
        const r = await runAgent(agents[0], node, scenario, context);
        step.agent = r;
        step.note = `${agents[0].name}: ${r.summary}`;
        if (r.outcome === 'escalated') step.status = 'escalated';
        if (r.outcome === 'failed' || r.outcome === 'refused' || r.outcome === 'not-configured') {
          step.status = 'error';
          steps.push(step);
          outcome = 'failed';
          break;
        }
      } else step.note = `${agents[0].name} completes the step (scripted: the agent isn't actually run).`;
    } else if (automated) step.note = `Runs automatically: ${node.metadata.Automation}${node.metadata['Runs in'] ? ` in ${node.metadata['Runs in']}` : ''} (simulated).`;
    else if (node.kind === 'task') step.note = humans.length ? `${humans.map((h) => h.name).join(', ')} complete the step (simulated person).` : 'No one is linked to do this step.';
    if (node.kind === 'task' && !actors.length && !automated) warnings.push(`"${node.name}" has no one assigned to do it.`);
    if (actors.some((a) => a.status === 'vacant')) warnings.push(`"${node.name}" is assigned to a vacant role.`);

    const nexts = control(id);
    if (node.kind === 'decision') {
      const want = scenario.decisions[id];
      const pick = (want && nexts.find((e) => (e.label ?? '').toLowerCase() === want.toLowerCase())) || nexts[0];
      if (!want) warnings.push(`No branch set for "${node.name}": took "${pick?.label ?? 'the first'}".`);
      step.branch = pick?.label;
      step.note = pick ? `Took the "${pick.label ?? 'next'}" branch.` : 'No branch leads on.';
      if (pick) queue.push(pick.target);
    } else if (node.kind === 'approval') {
      const answer = scenario.approvals[id] ?? 'approve';
      const rejected = answer === 'reject';
      const pick = nexts.find((e) => (rejected ? /reject|declin|no\b/i : /approv|yes\b/i).test(e.label ?? '')) ?? (rejected ? undefined : nexts.find((e) => !e.label) ?? nexts[0]);
      step.branch = rejected ? 'Rejected' : 'Approved';
      step.status = rejected ? 'rejected' : 'done';
      step.note = `${humans.map((h) => h.name).join(', ') || 'The approver'} ${rejected ? 'rejected' : 'approved'} it${scenario.approvals[id] ? '' : ' (default: approve)'}.`;
      if (pick) queue.push(pick.target);
      else if (rejected) step.note += ' No rejection path: the workflow ends here.';
    } else {
      // Several unlabelled next steps run in parallel; here they run one after the other
      for (const e of nexts) queue.push(e.target);
      if (nexts.length > 1) warnings.push(`"${node.name}" leads to ${nexts.length} steps at once; they are simulated one after another.`);
    }

    if (step.status === 'escalated') minutes += DEFAULT_MINUTES.task ?? 15;
    step.minutes = minutes;
    clock += minutes;
    steps.push(step);
  }

  const human = (s: TraceStep) => s.actors.some((a) => a.kind !== 'agent') && !(s.actors.some((a) => a.kind === 'agent') && s.kind === 'task');
  return {
    id: newId('run'),
    kind: 'workflow',
    mode: 'simulated',
    workflowId: wf.id,
    workflowName: wf.name,
    scenarioId: scenario.id,
    scenarioName: scenario.name,
    at: new Date().toISOString(),
    modelVersion: model.version,
    steps,
    outcome,
    totalMinutes: clock,
    humanMinutes: steps.filter(human).reduce((a, s) => a + s.minutes, 0),
    agentSteps: steps.filter((s) => s.kind === 'task' && s.actors.some((a) => a.kind === 'agent')).length,
    humanSteps: steps.filter(human).length,
    approvals: steps.filter((s) => s.kind === 'approval').length,
    systemCalls: steps.reduce((a, s) => a + s.systemCalls.length, 0),
    warnings: [...new Set(warnings)],
  };
}

export interface RunComparison {
  metric: string;
  a: number | string;
  b: number | string;
  better?: 'a' | 'b';
}

export function compareRuns(a: SimRun, b: SimRun): RunComparison[] {
  const lower = (x: number, y: number) => (x === y ? undefined : x < y ? 'a' : 'b');
  return [
    { metric: 'Outcome', a: a.outcome, b: b.outcome },
    { metric: 'Steps', a: a.steps.length, b: b.steps.length, better: lower(a.steps.length, b.steps.length) },
    { metric: 'Total minutes (assumed)', a: a.totalMinutes, b: b.totalMinutes, better: lower(a.totalMinutes, b.totalMinutes) },
    { metric: 'People minutes (assumed)', a: a.humanMinutes, b: b.humanMinutes, better: lower(a.humanMinutes, b.humanMinutes) },
    { metric: 'Agent steps', a: a.agentSteps, b: b.agentSteps },
    { metric: 'Approvals', a: a.approvals, b: b.approvals, better: lower(a.approvals, b.approvals) },
    { metric: 'System calls (sandboxed)', a: a.systemCalls, b: b.systemCalls },
    { metric: 'Warnings', a: a.warnings.length, b: b.warnings.length, better: lower(a.warnings.length, b.warnings.length) },
  ];
}

// A proposed version of a workflow to change and compare: its steps, order, who does them and data links, copied
// under new ids and marked as a proposal (planned)
export function duplicateWorkflowOps(model: CompanyModel, workflowId: string, actor: Actor): { ops: ChangeOp[]; newId: string; idMap: Record<string, string> } {
  const wf = nodeById(model, workflowId);
  if (!wf) throw new Error('That workflow is no longer on the map.');
  const at = new Date().toISOString();
  const idMap: Record<string, string> = {};
  const copies: CompanyNode[] = [];
  for (const n of [wf, ...workflowSteps(model, workflowId)]) {
    const id = newId(n.kind === 'workflow' ? 'wf' : 'st');
    idMap[n.id] = id;
    copies.push({
      ...n,
      id,
      name: n.id === wf.id ? `${wf.name} (proposed)` : n.name,
      status: 'planned',
      workflowId: n.id === wf.id ? undefined : undefined,
      source: { kind: 'manual', label: `Proposal copied from "${wf.name}" by ${actor.name}` },
      verification: 'unverified',
      confirmedBy: undefined,
      confirmedAt: undefined,
      metadata: { ...n.metadata, ...(n.id === wf.id ? { 'Proposal of': wf.name } : {}) },
      updatedAt: at,
    });
  }
  for (const c of copies) if (c.kind !== 'workflow') c.workflowId = idMap[wf.id];
  const ops: ChangeOp[] = copies.map(addNodeOp);
  for (const e of model.edges) {
    const s = idMap[e.source] ?? e.source;
    const t = idMap[e.target] ?? e.target;
    if (s === e.source && t === e.target) continue;
    if (!['control', 'task', 'data'].includes(e.kind)) continue;
    ops.push(addEdgeOp({ ...e, id: `${e.kind}:${s}->${t}`, source: s, target: t, verification: 'unverified', provenance: { kind: 'manual', label: `Proposal copy by ${actor.name}` }, confirmedBy: undefined, confirmedAt: undefined }));
  }
  return { ops, newId: idMap[wf.id], idMap };
}
