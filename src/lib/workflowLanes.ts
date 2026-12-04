/**
 * The Company Map's workflows as lane diagrams for the Flows view (src/components/WorkflowExplorer.tsx): each
 * workflow's steps (events, tasks, decisions, approvals) laid out left to right in the order work moves, one lane per
 * department, with who does each step (a person, an AI agent, a person approving) and the main tool it uses, read
 * from the model's edges. Pure, so it's tested without a browser.
 */
import type { CompanyEdge, CompanyModel, CompanyNode } from './companyModel';
import type { AgentExample } from '../data/agentLibrary';
import { addEdgeOp, addNodeOp, applyOps, createEdge, createNode, deleteEdgeOp, deleteNodeOps, updateEdgeOp, updateNodeOp, type Actor, type ChangeOp } from './modelChanges';
import type { Flow, Step, Who } from '../components/WorkflowExplorer';

const STEP_KINDS = new Set(['event', 'task', 'decision', 'approval']);
import { SYSTEM_KINDS, type Fit } from './fitToMap';
import { parseWhen, scheduleText as whenToText } from './schedule';
// Steps that move money or speak for the company: suggested with a person approving
const SENSITIVE = /refund|pay|invoice|charge|contract|offer|price|quote|send|email|notify|reply|publish|post|order|purchase|budget|salary/i;
// Rough hands-on minutes when a person does it, by kind (no measured values in the model)
const MINUTES: Record<string, number> = { task: 10, decision: 3, approval: 5, event: 0 };

// Small, medium, large: by rank among the company's workflows, so a set of similar ones still spreads out
const sizeByRank = (i: number, n: number) => (n < 3 ? (i === 0 ? 'Small' : 'Large') : i < n / 3 ? 'Small' : i >= (2 * n) / 3 ? 'Large' : 'Medium');

export function flowsFromModel(model: CompanyModel): Flow[] {
  const byId = new Map(model.nodes.map((n) => [n.id, n]));
  const deptName = (id?: string) => (id && byId.get(id)?.name) || 'Unassigned';

  const flows = model.nodes
    .filter((w) => w.kind === 'workflow')
    .map((wf): Flow | null => {
      const steps = model.nodes.filter((n) => n.workflowId === wf.id && STEP_KINDS.has(n.kind));
      if (steps.length < 2) return null;
      const ids = new Set(steps.map((s) => s.id));
      const control = model.edges.filter((e) => e.kind === 'control' && ids.has(e.source) && ids.has(e.target));

      // Columns: the longest path from the start, so every step sits right of the ones before it (loops cut)
      const col: Record<string, number> = Object.fromEntries(steps.map((s) => [s.id, 0]));
      for (let i = 0; i < steps.length; i++) {
        let moved = false;
        for (const e of control) {
          if (col[e.target] < col[e.source] + 1 && col[e.source] + 1 < steps.length) {
            col[e.target] = col[e.source] + 1;
            moved = true;
          }
        }
        if (!moved) break;
      }

      // Lanes: departments, in the order work first reaches them
      const order = [...steps].sort((a, b) => col[a.id] - col[b.id]);
      const lanes: string[] = [];
      for (const s of order) {
        const d = deptName(s.departmentId ?? wf.departmentId);
        if (!lanes.includes(d)) lanes.push(d);
      }

      // Who does it: an AI agent with a task edge into the step; an approval is a person's call; else a person
      const doer = (s: CompanyNode): Who => {
        if (s.kind === 'event') return 'trigger';
        if (s.kind === 'approval') return 'person';
        const agents = model.edges.filter((e) => e.kind === 'task' && e.target === s.id && byId.get(e.source)?.kind === 'agent');
        if (!agents.length) return 'person';
        // An agent that only drafts leaves the step with a person approving
        return agents.every((e) => /draft|suggest|prepare/i.test(e.label ?? '')) ? 'approve' : 'agent';
      };
      const toolOf = (s: CompanyNode) => {
        const linked = model.edges
          .filter((e) => (e.kind === 'data' || e.kind === 'access') && (e.source === s.id || e.target === s.id))
          .map((e) => byId.get(e.source === s.id ? e.target : e.source))
          .find((n) => n && SYSTEM_KINDS.has(n.kind));
        return linked?.name ?? (s.kind === 'approval' ? 'Approval' : s.kind === 'decision' ? 'Decision' : s.kind === 'event' ? 'Trigger' : '');
      };

      // Two steps of one lane in one column: the second goes on a row below
      const taken = new Map<string, number>();
      const out: Step[] = order.map((s) => {
        const lane = lanes.indexOf(deptName(s.departmentId ?? wf.departmentId));
        const key = `${lane}:${col[s.id]}`;
        const row = taken.get(key) ?? 0;
        taken.set(key, row + 1);
        const who = doer(s);
        const out = control.filter((e) => e.source === s.id);
        const labels = Object.fromEntries(out.filter((e) => e.label).map((e) => [e.target, e.label!]));
        return {
          id: s.id,
          name: s.name,
          lane,
          col: col[s.id],
          row,
          tool: toolOf(s),
          minutes: MINUTES[s.kind] ?? 5,
          who,
          suggest: who === 'trigger' || s.kind === 'approval' ? undefined : SENSITIVE.test(`${s.name} ${toolOf(s)}`) ? 'approve' : 'agent',
          next: out.map((e) => e.target),
          ...(Object.keys(labels).length && { labels }),
        };
      });
      const work = out.filter((s) => s.who !== 'trigger').length;
      // A schedule written on the trigger ("Every 3 days at 9:00")
      // (or said in the trigger's own words, "Every Monday and Tuesday at 9am"), read the same way How it runs reads it
      const ev = steps.find((s) => s.kind === 'event');
      const pw = parseWhen(ev?.metadata.Schedule ?? wf.metadata.Runs ?? '') ?? (ev && !wf.metadata.Checks ? parseWhen(`${ev.name} ${ev.description}`) : null);
      const f = pw?.frequency;
      const timing = f === 'daily' || f === 'weekly' || f === 'every' ? { when: f as Schedule['when'], days: pw!.days ?? 3, time: pw!.time ?? '9:00', weekdays: pw!.weekdays ?? [0] } : {};
      return {
        id: wf.id,
        size: '',
        title: wf.name,
        blurb: `${lanes.length} team${lanes.length > 1 ? 's' : ''}, ${work} step${work > 1 ? 's' : ''}`,
        lanes,
        steps: out,
        ...timing,
      };
    })
    .filter((f): f is Flow => !!f);
  return flows.sort((a, b) => a.steps.length - b.steps.length).map((f, i, all) => ({ ...f, size: all.length === 1 ? 'Workflow' : sizeByRank(i, all.length) }));
}

// ---------- The other way: an automation (from the library, or changed in the view) onto the map ----------

export interface Schedule {
  when: 'event' | 'daily' | 'weekly' | 'every';
  days: number;
  time: string;
  weekdays?: number[];
}
const scheduleText = (s: Schedule) => (s.when === 'event' ? '' : whenToText({ frequency: s.when, weekdays: s.weekdays ?? [0], days: s.days, time: s.time }));

export const BLANK_AGENT = (purpose: string, triggers: string[]) => ({
  origin: 'in-house' as const,
  adapter: 'model-provider' as const,
  provider: 'Anthropic',
  model: '',
  version: 'v0.1',
  purpose,
  instructions: '',
  triggers,
  scopes: [] as { systemId: string; access: 'read' | 'write'; detail: string }[],
  connection: 'not-configured' as const,
  evaluations: [],
  approval: { state: 'draft' as const },
});

/**
 * Everything a workflow needs on the map, added in one change: its departments and systems (reused by name when the
 * map has them), the workflow, its trigger and steps in order, and a draft AI agent for each step an agent does (with
 * the systems it uses). A step a person approves gets an agent that drafts it; agents start as drafts, never approved
 * by this. Nothing is removed or changed.
 */
export function flowToOps(model: CompanyModel, flow: Flow, who: Record<string, Who>, schedule: Schedule, actor: Actor, fit?: Fit): { ops: ChangeOp[]; workflowId: string } {
  const ops: ChangeOp[] = [];
  const nodes = [...model.nodes];
  const add = (n: CompanyNode) => {
    ops.push(addNodeOp(n));
    nodes.push(n);
    return n;
  };
  const edges = new Set(model.edges.map((e) => e.id));
  const link = (d: Parameters<typeof createEdge>[0]) => {
    const e = createEdge(d, actor);
    if (edges.has(e.id)) return;
    edges.add(e.id);
    ops.push(addEdgeOp(e));
  };
  const find = (name: string, kinds: (k: string) => boolean) => nodes.find((n) => kinds(n.kind) && n.name.trim().toLowerCase() === name.trim().toLowerCase());

  // The person's choice from "Fits into your company" first (an id, or '' to add it new), else the same name
  const chosen = (map: Record<string, string> | undefined, key: string) => {
    const id = map?.[key];
    return id === undefined ? undefined : id ? nodes.find((n) => n.id === id) ?? null : null;
  };
  const dept = flow.lanes.map((l) => {
    const c = chosen(fit?.departments, l);
    return (c === undefined ? find(l, (k) => k === 'department') : c) ?? add(createNode({ kind: 'department', name: l, description: `${l} (added with the "${flow.title}" automation)` }, actor));
  });
  const schedText = scheduleText(schedule);
  const wf = add(
    createNode(
      { kind: 'workflow', name: flow.title, description: `${flow.blurb}. Added from the automations library.`, departmentId: dept[0].id, status: 'planned', metadata: { Automation: 'Yes', Example: flow.id, ...(schedText && { Runs: schedText }) } },
      actor
    )
  );
  const idOf: Record<string, string> = {};
  const madeTools: Record<string, CompanyNode> = {};
  for (const s of flow.steps) {
    const w = who[s.id] ?? s.who;
    const kind = w === 'trigger' ? 'event' : /\?/.test(s.name) ? 'decision' : 'task';
    const name = s.name;
    const node = add(createNode({ kind, name, description: s.tool ? `${s.name}, in ${s.tool}.` : s.name, departmentId: dept[s.lane].id, workflowId: wf.id, status: 'planned', ...(w === 'trigger' && schedText && { metadata: { Schedule: schedText } }) }, actor));
    idOf[s.id] = node.id;
    const isTool = !!s.tool && !['Trigger', 'Decision', 'Approval', 'Schedule'].includes(s.tool);
    const pick = isTool ? chosen(fit?.tools, s.tool!) : null;
    const sys = isTool ? (pick === undefined ? find(s.tool!, (k) => SYSTEM_KINDS.has(k)) : pick) ?? (madeTools[s.tool!] ??= add(createNode({ kind: 'application', name: s.tool!, description: `${s.tool} (added with the "${flow.title}" automation)` }, actor))) : undefined;
    // The person who does or approves it, from the company's people
    const person = fit?.people[s.id] ? nodes.find((n) => n.id === fit.people[s.id]) : undefined;
    if (person && (w === 'person' || w === 'approve')) link({ source: person.id, target: node.id, kind: 'task', label: w === 'approve' ? 'approves' : 'does' });
    const what = isTool ? fit?.detail?.[s.tool!]?.trim() : '';
    if (sys) link(w === 'trigger' ? { source: sys.id, target: node.id, kind: 'data', label: 'starts', trigger: s.name, ...(what && { data: [what] }) } : { source: sys.id, target: node.id, kind: 'data', ...(what && { data: [what] }) });
    if (w === 'agent' || w === 'approve') {
      const agent = add(
        createNode(
          {
            kind: 'agent',
            name: `${s.name} agent`,
            description: w === 'approve' ? `Prepares "${s.name}"; a person approves before it goes out.` : `Does "${s.name}".`,
            departmentId: dept[s.lane].id,
            status: 'planned',
            agent: { ...BLANK_AGENT(w === 'approve' ? `Prepare "${s.name}" for a person to approve` : `Do "${s.name}"`, [flow.title]), scopes: sys ? [{ systemId: sys.id, access: 'write', detail: what || s.name }] : [] },
          },
          actor
        )
      );
      link({ source: agent.id, target: node.id, kind: 'task', label: w === 'approve' ? 'drafts' : 'does' });
      if (sys) link({ source: agent.id, target: sys.id, kind: 'access', access: 'write', label: 'writes', ...(what && { data: [what] }) });
    }
  }
  const first = flow.steps.find((s) => (who[s.id] ?? s.who) === 'trigger');
  if (first) link({ source: wf.id, target: idOf[first.id], kind: 'control', label: 'starts', ...(schedText && { frequency: schedText }) });
  for (const s of flow.steps) for (const n of s.next ?? []) link({ source: idOf[s.id], target: idOf[n], kind: 'control', label: s.labels?.[n] });
  return { ops, workflowId: wf.id };
}

/**
 * Changes made in the lane view to a workflow already on the map, back onto the map: a step given to an agent gets a
 * draft agent (or its agent's link relabelled "does" / "drafts"), a step given back to a person loses its agent's
 * link (the agent itself stays), and a schedule is written on the trigger and the workflow.
 */
// schedule null: leave when it runs alone (the automation pop-up sets it in How it runs)
export function whoChangeOps(model: CompanyModel, flow: Flow, who: Record<string, Who>, schedule: Schedule | null, actor: Actor): ChangeOp[] {
  const ops: ChangeOp[] = [];
  const byId = new Map(model.nodes.map((n) => [n.id, n]));
  for (const s of flow.steps) {
    const w = who[s.id] ?? s.who;
    if (w === s.who || s.who === 'trigger') continue;
    const step = byId.get(s.id);
    if (!step) continue;
    const agentLinks = model.edges.filter((e) => e.kind === 'task' && e.target === s.id && byId.get(e.source)?.kind === 'agent');
    if (w === 'person') {
      ops.push(...agentLinks.map((e) => deleteEdgeOp(model, e.id)));
      continue;
    }
    const label = w === 'approve' ? 'drafts' : 'does';
    if (agentLinks.length) {
      ops.push(...agentLinks.map((e) => updateEdgeOp(model, e.id, { label })));
      continue;
    }
    const sys = model.nodes.find((n) => SYSTEM_KINDS.has(n.kind) && n.name === s.tool);
    const agent = createNode(
      {
        kind: 'agent',
        name: `${s.name} agent`,
        description: w === 'approve' ? `Prepares "${s.name}"; a person approves before it goes out.` : `Does "${s.name}".`,
        departmentId: step.departmentId,
        status: 'planned',
        agent: { ...BLANK_AGENT(w === 'approve' ? `Prepare "${s.name}" for a person to approve` : `Do "${s.name}"`, [flow.title]), scopes: sys ? [{ systemId: sys.id, access: 'write', detail: s.name }] : [] },
      },
      actor
    );
    ops.push(addNodeOp(agent), addEdgeOp(createEdge({ source: agent.id, target: s.id, kind: 'task', label }, actor)));
    if (sys) ops.push(addEdgeOp(createEdge({ source: agent.id, target: sys.id, kind: 'access', access: 'write', label: 'writes' }, actor)));
  }
  if (!schedule) return ops;
  const text = scheduleText(schedule);
  const trigger = flow.steps.find((s) => s.who === 'trigger');
  const ev = trigger && byId.get(trigger.id);
  // Back to "as each one comes in" takes the schedule off again
  const withSchedule = (meta: Record<string, string>, key: string) => {
    const rest = Object.fromEntries(Object.entries(meta).filter(([k]) => k !== key));
    return text ? { ...rest, [key]: text } : rest;
  };
  if (ev && (ev.metadata.Schedule ?? '') !== text) ops.push(updateNodeOp(model, ev.id, { metadata: withSchedule(ev.metadata, 'Schedule') }));
  const wf = byId.get(flow.id);
  if (wf && (wf.metadata.Runs ?? '') !== text) ops.push(updateNodeOp(model, wf.id, { metadata: withSchedule(wf.metadata, 'Runs') }));
  return ops;
}

// The workflows that are automations: marked so, or with at least one step an agent does or drafts
export const automationsOf = (model: CompanyModel): Flow[] =>
  flowsFromModel(model).filter((f) => model.nodes.find((n) => n.id === f.id)?.metadata.Automation === 'Yes' || f.steps.some((s) => s.who === 'agent' || s.who === 'approve'));

/**
 * An example agent (src/data/agentLibrary.ts) onto the map as a draft: its team, systems and hand-over role reused by
 * name when the map has them, the agent with its instructions and scopes, and its access and hand-over links. Which
 * systems it may change, and whether a person approves, are the person's choices from the example card.
 */
export function agentToOps(model: CompanyModel, ex: AgentExample, choice: { write: Record<string, boolean>; approves: boolean; fit?: Fit }, actor: Actor): { ops: ChangeOp[]; agentId: string } {
  const ops: ChangeOp[] = [];
  const nodes = [...model.nodes];
  const add = (n: CompanyNode) => (ops.push(addNodeOp(n)), nodes.push(n), n);
  const find = (name: string, kinds: (k: string) => boolean) => nodes.find((n) => kinds(n.kind) && n.name.trim().toLowerCase() === name.trim().toLowerCase());
  const fit = choice.fit;
  const byId = (id: string | undefined) => (id ? nodes.find((n) => n.id === id) : undefined);
  const dept = (fit ? byId(fit.departments[ex.team]) : find(ex.team, (k) => k === 'department')) ?? add(createNode({ kind: 'department', name: ex.team, description: `${ex.team} (added with the "${ex.name}" agent)` }, actor));
  const lead = (fit ? byId(fit.people.escalate) : find(ex.escalatesTo, (k) => k === 'role' || k === 'employee')) ?? add(createNode({ kind: 'role', name: ex.escalatesTo, description: `${ex.escalatesTo} (added with the "${ex.name}" agent)`, departmentId: dept.id }, actor));
  const scopes = ex.systems.map((s) => {
    const sys = (fit ? byId(fit.tools[s.name]) : find(s.name, (k) => SYSTEM_KINDS.has(k))) ?? add(createNode({ kind: 'application', name: s.name, description: `${s.name} (added with the "${ex.name}" agent)` }, actor));
    return { systemId: sys.id, access: (choice.write[s.name] ?? s.access === 'write') ? ('write' as const) : ('read' as const), detail: fit?.detail?.[s.name]?.trim() || s.detail };
  });
  const approval = choice.approves ? ` A person (${lead.name}) approves before anything is sent or changed.` : '';
  const agent = add(
    createNode(
      {
        kind: 'agent',
        name: ex.name,
        description: ex.purpose,
        departmentId: dept.id,
        status: 'planned',
        metadata: { Example: ex.id },
        agent: { ...BLANK_AGENT(ex.purpose, [ex.trigger]), instructions: ex.instructions + approval, scopes, escalatesTo: lead.id },
      },
      actor
    )
  );
  for (const s of scopes) ops.push(addEdgeOp(createEdge({ source: agent.id, target: s.systemId, kind: 'access', access: s.access, label: s.access === 'write' ? 'writes' : 'reads', data: [s.detail] }, actor)));
  ops.push(addEdgeOp(createEdge({ source: agent.id, target: lead.id, kind: 'reporting', label: choice.approves ? 'approved by' : 'hands over to' }, actor)));
  return { ops, agentId: agent.id };
}

/**
 * Agents the map's AI adds come as plain map items; give each new one an agent profile (a draft, never approved by
 * this) from its description, its access links and the person or role it reports to, so it is listed with the
 * company's agents and can be opened in the Agent Studio and tested.
 */
export function withAgentProfiles(ops: ChangeOp[]): ChangeOp[] {
  const edges = ops.map((o) => (o.target === 'edge' && !o.before && o.after ? (o.after as CompanyEdge) : null)).filter(Boolean) as CompanyEdge[];
  return ops.map((o) => {
    const n = o.target === 'node' && !o.before && o.after ? (o.after as CompanyNode) : null;
    if (!n || n.kind !== 'agent' || n.agent) return o;
    const mine = edges.filter((e) => e.source === n.id);
    const scopes = mine.filter((e) => e.kind === 'access').map((e) => ({ systemId: e.target, access: e.access === 'read' ? ('read' as const) : ('write' as const), detail: e.label ?? '' }));
    const escalatesTo = mine.find((e) => e.kind === 'reporting')?.target;
    return { ...o, after: { ...n, status: n.status ?? 'planned', agent: { ...BLANK_AGENT(n.description || n.name, []), instructions: n.description, scopes, ...(escalatesTo && { escalatesTo }) } } };
  });
}

// AI agents that work only on this workflow's steps (made for it), which can go with it when it is deleted
export function agentsOnlyIn(model: CompanyModel, workflowId: string): CompanyNode[] {
  const inWf = (id: string) => model.nodes.find((n) => n.id === id)?.workflowId === workflowId;
  return model.nodes.filter((a) => {
    if (a.kind !== 'agent') return false;
    const steps = model.edges.filter((e) => e.kind === 'task' && e.source === a.id);
    return steps.length > 0 && steps.every((e) => inWf(e.target));
  });
}

/**
 * Deleting an automation from the map: the workflow, its trigger and every step, with their links; and, when asked,
 * the agents that worked only on it. Departments, people and systems stay: other work uses them.
 */
export function deleteAutomationOps(model: CompanyModel, workflowId: string, withAgents: boolean): ChangeOp[] {
  const ids = [
    ...model.nodes.filter((n) => n.workflowId === workflowId).map((n) => n.id),
    ...(withAgents ? agentsOnlyIn(model, workflowId).map((a) => a.id) : []),
    workflowId,
  ];
  const ops: ChangeOp[] = [];
  let m = model;
  for (const id of ids) {
    if (!m.nodes.some((n) => n.id === id)) continue;
    const more = deleteNodeOps(m, id);
    ops.push(...more);
    m = applyOps(m, more);
  }
  return ops;
}
