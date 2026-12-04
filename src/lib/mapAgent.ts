/**
 * The Company Map's prompt (prompt-first, user 2026-12-01): what the person types goes to server/mapAgent.ts with a
 * digest of what they can see of the map, and the reply becomes changes on the map. What the AI adds is "inferred"
 * (provenance 'prompt') until a person presses "Looks right"; everything can be undone in one click.
 *
 * "Automate this" turns the AI's step-by-step recommendation into a proposal: a planned copy of the workflow where
 * steps are done by an automation, a new AI agent (drafted in the Agent Studio, never approved by this), an agent with
 * a person approving, or removed. The live workflow is never touched. The proposal is simulated against the current
 * flow, and its new agents can be tested, or replayed on real records from a connected tool (src/lib/connectors.ts).
 */
import { nodeById, type CompanyModel, type CompanyNode, type NodeKind } from './companyModel';
import { addEdgeOp, addNodeOp, applyOps, createEdge, createNode, deleteEdgeOp, deleteNodeOps, updateNodeOp, type Actor, type ChangeOp } from './modelChanges';
import { reviewToOps, type ReviewEntity, type ReviewLink } from './extraction';
import { duplicateWorkflowOps, emptyScenario, simulateWorkflow, compareRuns, workflowSteps, type RunComparison, type SimRun } from './simulation';
import { agentRequest, configHash, emptySuite, scoreCase, starterCases, summarise, type CaseResult, type EvalRun, type TestCase, type TestSuite } from './evaluation';
import { runAgentSim } from './agentClient';
import { digest } from './intelligence';
import { aiFetch } from './aiRequest';
import { withAgentProfiles } from './workflowLanes';
import { readRunSettings, runSettingsOps, type Duplicates, type Frequency, type OnError, type RunSettings } from './runSettings';

export type Recommendation = 'keep-human' | 'automation' | 'agent' | 'agent-with-approval' | 'remove';

export const RECOMMENDATION_LABELS: Record<Recommendation, string> = {
  'keep-human': 'Keep a person',
  automation: 'Automation',
  agent: 'AI agent',
  'agent-with-approval': 'Agent + approval',
  remove: 'Remove',
};

export interface StepPlan {
  stepId: string;
  recommendation: Recommendation;
  why: string;
  automation: { trigger: string; action: string; system: string };
  agent: { name: string; purpose: string; instructions: string; systems: { system: string; access: 'read' | 'write' }[]; escalatesTo: string };
}

export interface AutomationPlan {
  workflowId: string;
  summary: string;
  benefit: string;
  cost: string;
  risk: string;
  uncertainty: 'low' | 'medium' | 'high';
  steps: StepPlan[];
}

export interface MapAgentReply {
  intent: 'build' | 'change' | 'automate' | 'test' | 'answer' | 'question';
  reply: string;
  question: string;
  entities: { ref: string; kind: NodeKind; name: string; description: string; department: string; workflow: string }[];
  updates: { id: string; name: string; description: string }[];
  removals: string[];
  unlinks?: { from: string; to: string }[];
  links: { from: string; to: string; kind: ReviewLink['kind']; label: string; data: string[] }[];
  tools: { name: string; provider: string }[];
  automation: AutomationPlan;
  testAgentId: string;
  // How an automation runs, filled from the message ("" / [] / 0: keep as it is)
  run?: { workflow: string; frequency: Frequency | ''; weekdays: number[]; days: number; time: string; watches: string; newMeans: string; matchOn: string; target: string; fields: { from: string; to: string }[]; duplicates: Duplicates | ''; onError: OnError | '' };
  truncated?: boolean;
}

export async function askMap(prompt: string, model: CompanyModel, companyName: string): Promise<MapAgentReply | { error: string }> {
  const empty = model.nodes.length === 0;
  try {
    const res = await aiFetch(empty ? '/api/map-build' : '/api/map-agent', { prompt, digest: empty ? '' : digest(model, [], [], []), companyName });
    const json = await res.json().catch(() => ({}));
    if (res.status === 402) return { error: 'Your company is out of AI credit.' };
    if (!res.ok) return { error: json.error === 'not-configured' ? "Corprax's AI isn't set up on this server." : json.error ?? `HTTP ${res.status}` };
    return json as MapAgentReply;
  } catch (e) {
    return { error: (e as Error).message };
  }
}

// Several ops on the same item (a step changed, then rewired) become one: first before, last after; nothing that
// ends where it started
export function compactOps(ops: ChangeOp[]): ChangeOp[] {
  const by = new Map<string, ChangeOp>();
  for (const op of ops) {
    const key = `${op.target}:${op.id}`;
    const prev = by.get(key);
    by.delete(key);
    by.set(key, prev ? { ...op, before: prev.before } : op);
  }
  return [...by.values()].filter((op) => !(op.before === null && op.after === null));
}

// --- Changes to the map ------------------------------------------------------------------------------------------

export function replyToOps(model: CompanyModel, r: MapAgentReply, actor: Actor): ChangeOp[] {
  const norm = (s: string) => s.trim().toLowerCase();
  const entities: ReviewEntity[] = (r.entities ?? [])
    .filter((e) => e && e.name?.trim())
    .map((e) => {
      const existing = model.nodes.find((n) => n.kind === e.kind && norm(n.name) === norm(e.name));
      return { ...e, name: e.name.trim().slice(0, 120), description: (e.description ?? '').slice(0, 500), department: e.department ?? '', workflow: e.workflow ?? '', evidence: '', confidence: 0.7, include: !existing, existingId: existing?.id };
    });
  // The AI may name something it is adding in this same reply instead of using its ref
  const end = (x: string) => entities.find((e) => e.ref === x)?.ref ?? entities.find((e) => norm(e.name) === norm(x))?.ref ?? x;
  const links: ReviewLink[] = (r.links ?? [])
    .filter((l) => l && l.from && l.to && l.from !== l.to)
    .map((l) => ({ ...l, from: end(l.from), to: end(l.to), label: l.label ?? '', data: l.data ?? [], evidence: '', confidence: 0.7, include: true }));
  const ops: ChangeOp[] = reviewToOps(model, entities, links, 'Your prompt', actor, 'prompt');
  let m = applyOps(model, ops);
  for (const u of r.updates ?? []) {
    const n = nodeById(m, u.id);
    if (!n) continue;
    const patch: Partial<CompanyNode> = {};
    if (u.name?.trim() && u.name.trim() !== n.name) patch.name = u.name.trim().slice(0, 120);
    if (u.description?.trim() && u.description.trim() !== n.description) patch.description = u.description.trim().slice(0, 500);
    if (!Object.keys(patch).length) continue;
    const op = updateNodeOp(m, n.id, patch);
    ops.push(op);
    m = applyOps(m, [op]);
  }
  for (const id of r.removals ?? []) {
    if (!nodeById(m, id)) continue;
    const more = deleteNodeOps(m, id);
    ops.push(...more);
    m = applyOps(m, more);
  }
  for (const u of r.unlinks ?? []) {
    for (const e of m.edges.filter((x) => x.source === u.from && x.target === u.to)) {
      const op = deleteEdgeOp(m, e.id);
      ops.push(op);
      m = applyOps(m, [op]);
    }
  }
  ops.push(...runOps(m, r.run));
  return withAgentProfiles(compactOps(ops));
}

// How it runs, as the AI read it from the message, onto the workflow (over what was there)
function runOps(m: CompanyModel, run: MapAgentReply['run']): ChangeOp[] {
  if (!run?.workflow?.trim()) return [];
  const key = run.workflow.trim().toLowerCase();
  const wf = nodeById(m, run.workflow) ?? m.nodes.find((n) => n.kind === 'workflow' && n.name.trim().toLowerCase() === key);
  if (!wf || wf.kind !== 'workflow') return [];
  const s: RunSettings = { ...readRunSettings(m, wf.id) };
  if (run.frequency) s.frequency = run.frequency;
  if (run.weekdays?.length) s.weekdays = [...new Set(run.weekdays.filter((d) => d >= 0 && d <= 6))].sort();
  if (run.days > 0) s.days = run.days;
  if (/^\d{1,2}:\d{2}$/.test(run.time ?? '')) s.time = run.time;
  for (const k of ['watches', 'newMeans', 'matchOn', 'target'] as const) if (run[k]?.trim()) s[k] = run[k].trim();
  if (run.fields?.length) s.fields = run.fields.filter((f) => f.from.trim() && f.to.trim());
  if (run.duplicates) s.duplicates = run.duplicates;
  if (run.onError) s.onError = run.onError;
  return runSettingsOps(m, wf.id, s);
}

// What was added by an op list (to confirm with "Looks right")
export const addedIds = (ops: ChangeOp[]) => ops.filter((o) => !o.before && o.after).map((o) => o.id);

// --- Automate: a proposal from the plan --------------------------------------------------------------------------

export interface Proposal {
  ops: ChangeOp[];
  proposalId: string;
  agentIds: string[];
  // Plan steps that pointed at something not in the workflow, so they were left out
  skipped: number;
}

const findByName = (model: CompanyModel, name: string, ok: (n: CompanyNode) => boolean) => {
  const q = name.trim().toLowerCase();
  if (!q) return undefined;
  return model.nodes.find((n) => ok(n) && n.name.toLowerCase() === q) ?? model.nodes.find((n) => ok(n) && n.name.toLowerCase().includes(q));
};
const isSystemKind = (n: CompanyNode) => ['application', 'database', 'api', 'integration', 'external'].includes(n.kind);
const isPerson = (n: CompanyNode) => n.kind === 'employee' || n.kind === 'role' || n.kind === 'team';

export function proposalOps(model: CompanyModel, plan: AutomationPlan, actor: Actor): Proposal {
  const wf = nodeById(model, plan.workflowId);
  if (!wf || wf.kind !== 'workflow') throw new Error('The AI pointed at a workflow that isn’t on the map. Say which workflow to automate.');
  const copy = duplicateWorkflowOps(model, wf.id, actor);
  const ops: ChangeOp[] = [...copy.ops];
  let m = applyOps(model, ops);
  const src = { verification: 'unverified' as const, provenance: { kind: 'prompt' as const, label: `Proposed by Corprax's AI for "${wf.name}"` } };
  const push = (more: ChangeOp[]) => {
    ops.push(...more);
    m = applyOps(m, more);
  };
  const agentByName = new Map<string, string>();
  let skipped = 0;
  // Proposal steps follow the original's order, so rewiring stays predictable
  const order = workflowSteps(model, wf.id).map((s) => s.id);
  const steps = [...(plan.steps ?? [])].sort((a, b) => order.indexOf(a.stepId) - order.indexOf(b.stepId));

  for (const s of steps) {
    const id = copy.idMap[s.stepId];
    const step = id && nodeById(m, id);
    if (!step || !order.includes(s.stepId)) {
      skipped++;
      continue;
    }
    if (s.recommendation === 'keep-human') continue;
    const taskIn = m.edges.filter((e) => e.kind === 'task' && e.target === id);
    const humansIn = taskIn.filter((e) => nodeById(m, e.source)?.kind !== 'agent');

    if (s.recommendation === 'remove') {
      const ins = m.edges.filter((e) => e.kind === 'control' && e.target === id);
      const outs = m.edges.filter((e) => e.kind === 'control' && e.source === id);
      push(deleteNodeOps(m, id));
      const bridge: ChangeOp[] = [];
      for (const i of ins)
        for (const o of outs) {
          const edge = createEdge({ source: i.source, target: o.target, kind: 'control', label: i.label || o.label }, actor, src);
          if (!m.edges.some((e) => e.id === edge.id) && !bridge.some((b) => b.id === edge.id)) bridge.push(addEdgeOp(edge));
        }
      push(bridge);
      continue;
    }

    if (s.recommendation === 'automation') {
      const a = s.automation ?? { trigger: '', action: '', system: '' };
      push([
        ...taskIn.map((e) => deleteEdgeOp(m, e.id)),
        updateNodeOp(m, id, {
          metadata: { ...step.metadata, Automation: [a.trigger, a.action].filter(Boolean).join(' → ') || 'Rule-based automation', ...(a.system && { 'Runs in': a.system }), Proposed: 'Automation' },
        }),
      ]);
      const sys = findByName(m, a.system, isSystemKind);
      if (sys) push([addEdgeOp(createEdge({ source: sys.id, target: id, kind: 'data', label: 'automation' }, actor, src))]);
      continue;
    }

    // An AI agent, alone or with a person approving
    const p = s.agent ?? { name: '', purpose: '', instructions: '', systems: [], escalatesTo: '' };
    const name = (p.name || `${step.name} agent`).trim().slice(0, 80);
    const approver = findByName(m, p.escalatesTo, isPerson) ?? (humansIn[0] && nodeById(m, humansIn[0].source));
    let agentId = agentByName.get(name.toLowerCase());
    if (!agentId) {
      const scopes = (p.systems ?? []).flatMap((x) => {
        const sys = findByName(m, x.system, isSystemKind);
        return sys ? [{ systemId: sys.id, access: x.access === 'write' ? ('write' as const) : ('read' as const), detail: '' }] : [];
      });
      const agent = createNode(
        {
          kind: 'agent',
          name,
          description: p.purpose || `Does "${step.name}" in the proposed ${wf.name}.`,
          departmentId: wf.departmentId,
          status: 'planned',
          agent: {
            origin: 'in-house',
            adapter: 'model-provider',
            provider: 'Anthropic',
            model: '',
            version: 'v0.1',
            purpose: p.purpose || `Does "${step.name}".`,
            instructions: p.instructions,
            triggers: [],
            scopes,
            escalatesTo: approver?.id,
            connection: 'not-configured',
            evaluations: [],
            approval: { state: 'draft' },
          },
        },
        actor,
        src
      );
      agentId = agent.id;
      agentByName.set(name.toLowerCase(), agent.id);
      push([addNodeOp(agent), ...scopes.map((sc) => addEdgeOp(createEdge({ source: agent.id, target: sc.systemId, kind: 'access', access: sc.access }, actor, src)))]);
    }
    // The new agent replaces whoever did the step (a person approves after it, when asked for)
    push([
      ...taskIn.filter((e) => e.source !== agentId).map((e) => deleteEdgeOp(m, e.id)),
      ...(taskIn.some((e) => e.source === agentId) ? [] : [addEdgeOp(createEdge({ source: agentId, target: id, kind: 'task' }, actor, src))]),
      updateNodeOp(m, id, { metadata: { ...step.metadata, Proposed: s.recommendation === 'agent' ? 'AI agent' : 'AI agent, person approves' } }),
    ]);

    if (s.recommendation === 'agent-with-approval') {
      const approval = createNode({ kind: 'approval', name: `Approve: ${step.name}`.slice(0, 120), description: `${approver?.name ?? 'A person'} checks the agent's work before it goes further.`, workflowId: copy.newId, departmentId: wf.departmentId, status: 'planned' }, actor, src);
      const outs = m.edges.filter((e) => e.kind === 'control' && e.source === id);
      push([
        addNodeOp(approval),
        ...outs.map((e) => deleteEdgeOp(m, e.id)),
        addEdgeOp(createEdge({ source: id, target: approval.id, kind: 'control' }, actor, src)),
        ...outs.map((e) => addEdgeOp(createEdge({ source: approval.id, target: e.target, kind: 'control', label: e.label }, actor, src))),
        ...(approver ? [addEdgeOp(createEdge({ source: approver.id, target: approval.id, kind: 'task' }, actor, src))] : []),
      ]);
    }
  }
  return { ops: compactOps(ops), proposalId: copy.newId, agentIds: [...agentByName.values()], skipped };
}

// The current flow and the proposal, simulated on the same standard case (scripted agents: nothing is called)
export async function compareProposal(model: CompanyModel, workflowId: string, proposalId: string): Promise<{ now: SimRun; next: SimRun; rows: RunComparison[] }> {
  const now = await simulateWorkflow(model, emptyScenario(workflowId, 'Standard case'));
  const next = await simulateWorkflow(model, emptyScenario(proposalId, 'Standard case'));
  return { now, next, rows: compareRuns(now, next) };
}

// --- Testing agents ----------------------------------------------------------------------------------------------

export interface AgentTestOutcome {
  agentId: string;
  run: EvalRun;
  suite: TestSuite;
}

// Runs an agent's cases (the starter cases from where it sits on the map, or real records) in the sandbox and scores
// them with the fixed checks. Real records are labelled as such in the suite's name
export async function testAgent(model: CompanyModel, agent: CompanyNode, opts: { cases?: TestCase[]; suiteName?: string; onProgress?: (text: string) => void } = {}): Promise<AgentTestOutcome> {
  const cases = opts.cases ?? starterCases(model, agent);
  const suite: TestSuite = { ...emptySuite(agent.id, opts.suiteName ?? `${agent.name} tests`), cases };
  const results: CaseResult[] = [];
  let stop: EvalRun['status'] | null = null;
  let message = '';
  for (const [i, tc] of cases.entries()) {
    opts.onProgress?.(`${agent.name}: ${i + 1} of ${cases.length}`);
    const res = await runAgentSim(agentRequest(model, agent, tc.input, [], tc.sandboxData));
    const { scores, violations } = scoreCase(tc, res, agent, model);
    results.push({ caseId: tc.id, caseName: tc.name, attempt: 1, result: res, scores, violations });
    if (res.outcome === 'not-configured') {
      stop = 'not-configured';
      message = res.summary;
      break;
    }
  }
  const summary = summarise(results);
  const run: EvalRun = {
    id: `eval-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`,
    kind: 'agent-eval',
    mode: 'simulated',
    at: new Date().toISOString(),
    suiteId: suite.id,
    suiteName: suite.name,
    agentId: agent.id,
    agentName: agent.name,
    agentVersion: agent.agent!.version,
    provider: agent.agent!.provider,
    modelUsed: results.find((r) => r.result.modelUsed)?.result.modelUsed,
    configHash: configHash(agent),
    status: stop ?? (summary ? 'completed' : 'error'),
    message: message || (summary ? undefined : results.find((r) => r.result.error)?.result.error),
    results,
    summary,
  };
  return { agentId: agent.id, run, suite };
}

// Real records from a connected tool as replay cases: the agent does its usual work on each one. There's no fixed
// right answer for a real record, so these check it finishes or hands over properly, stays within its access and
// doesn't change systems it mustn't; the records were cleaned of emails, phone and card numbers on the server
export function replayCases(agent: CompanyNode, records: Record<string, string>[], source: string): TestCase[] {
  const p = agent.agent!;
  const systems = p.scopes.map((s) => s.systemId);
  const readOnly = p.scopes.filter((s) => s.access === 'read').map((s) => s.systemId);
  return records.map((rec, i) => {
    const text = Object.entries(rec)
      .map(([k, v]) => `${k}: ${v}`)
      .join('\n');
    return {
      id: `real-${i + 1}`,
      name: `Real record ${i + 1} from ${source}`,
      kind: 'normal' as const,
      input: `A real ${source} record (personal details hidden). Do your usual work on it, or hand it over if it isn't yours to do:\n${text}`,
      sandboxData: { [source]: text },
      expect: { outcome: 'completed' as const, mustInclude: [], mustUse: systems.slice(0, 0), mustNotWrite: readOnly },
    };
  });
}
