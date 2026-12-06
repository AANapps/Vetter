/**
 * The simple automation builder (user, 2026-12-05: "simple like make.com … addable nodes with names … if x happens do
 * y, if not branch into z, conditions editable really easily"). An automation is a trigger and named steps joined by
 * arrows; any arrow can carry a condition ("Only if …"), and an "If" step splits into paths, each with its own
 * condition. This file reads a workflow off the Company Map into that shape and writes it back as ordinary map
 * changes (audited, undoable), so it stays on the map: steps are workflow steps, arrows are control links whose label
 * is the condition, the app is a data link to the tool, and who does it is a task link.
 * Pure, so it's tested without a browser.
 */
import { nodeById, newId, type CompanyModel, type CompanyNode, type NodeKind } from './companyModel';
import { addEdgeOp, addNodeOp, applyOps, createEdge, createNode, deleteEdgeOp, deleteNodeOps, updateEdgeOp, updateNodeOp, type Actor, type ChangeOp } from './modelChanges';
import { SYSTEM_KINDS } from './fitToMap';
import { BLANK_AGENT } from './workflowLanes';
import { appById, appForTool, filterText, guessModule, moduleOf, type Filter } from './appCatalog';

export type StepType = 'trigger' | 'app' | 'agent' | 'person' | 'approval' | 'if';

export const STEP_TYPES: Record<Exclude<StepType, 'trigger'>, { label: string; hint: string; name: string }> = {
  app: { label: 'App action', hint: 'An app does it by itself', name: 'Do something' },
  agent: { label: 'AI agent', hint: 'An AI agent does it', name: 'AI does something' },
  person: { label: 'Person', hint: 'Someone on the team does it', name: 'Someone does something' },
  approval: { label: 'Approval', hint: 'Someone says yes or no', name: 'Approve it' },
  if: { label: 'If / split', hint: 'Go different ways depending on a condition', name: 'Check' },
};

export interface BNode {
  id: string;
  type: StepType;
  name: string;
  // The app it uses, by name (matched to the company's tools when saved, or added)
  tool: string;
  // Who does it: an agent (agent steps) or a person or role (person and approval steps), by id and by name
  who?: string;
  whoName?: string;
  // make.com style: the catalog app and module (src/lib/appCatalog.ts), and what's filled in its fields
  app?: string;
  module?: string;
  values?: Record<string, string>;
}

// An arrow: the next step, and the condition for going that way ("" = always)
export interface BLink {
  from: string;
  to: string;
  when: string;
  // The route's filter; `when` is its short text
  filter?: Filter;
}

export interface BFlow {
  // The workflow on the map; none while it's new
  id?: string;
  name: string;
  nodes: BNode[];
  links: BLink[];
}

const STEP_KINDS = new Set(['event', 'task', 'decision', 'approval']);
const KIND_OF: Record<StepType, NodeKind> = { trigger: 'event', app: 'task', agent: 'task', person: 'task', approval: 'approval', if: 'decision' };

export const tempId = () => newId('new');

export function blankFlow(name = 'New automation'): BFlow {
  const t: BNode = { id: tempId(), type: 'trigger', name: 'When this happens', tool: '' };
  return { name, nodes: [t], links: [] };
}

const toolOf = (m: CompanyModel, stepId: string) =>
  m.edges
    .filter((e) => (e.kind === 'data' || e.kind === 'access') && (e.source === stepId || e.target === stepId))
    .map((e) => nodeById(m, e.source === stepId ? e.target : e.source))
    .find((n) => n && SYSTEM_KINDS.has(n.kind));

const doers = (m: CompanyModel, stepId: string) => m.edges.filter((e) => e.kind === 'task' && e.target === stepId).map((e) => nodeById(m, e.source)).filter(Boolean) as CompanyNode[];

// A workflow off the map into the builder's shape
export function flowFromModel(m: CompanyModel, workflowId: string): BFlow | null {
  const wf = nodeById(m, workflowId);
  if (!wf) return null;
  const steps = m.nodes.filter((n) => n.workflowId === workflowId && STEP_KINDS.has(n.kind));
  const ids = new Set(steps.map((s) => s.id));
  const nodes: BNode[] = steps.map((s) => {
    const by = doers(m, s.id);
    const agent = by.find((d) => d.kind === 'agent');
    const person = by.find((d) => d.kind === 'employee' || d.kind === 'role');
    const type: StepType =
      s.kind === 'event' ? 'trigger' : s.kind === 'approval' ? 'approval' : s.kind === 'decision' ? 'if' : agent ? 'agent' : s.metadata.Doer === 'app' ? 'app' : person ? 'person' : toolOf(m, s.id) ? 'app' : 'person';
    const w = type === 'agent' ? agent : type === 'person' || type === 'approval' ? person : undefined;
    const node: BNode = { id: s.id, type, name: s.name, tool: toolOf(m, s.id)?.name ?? '', ...(w && { who: w.id, whoName: w.name }) };
    return withModule(node, s.metadata);
  });
  // The trigger first; a workflow with none gets one
  nodes.sort((a, b) => (a.type === 'trigger' ? -1 : 0) - (b.type === 'trigger' ? -1 : 0));
  if (!nodes.some((n) => n.type === 'trigger')) nodes.unshift({ id: tempId(), type: 'trigger', name: 'When this happens', tool: '' });
  const links: BLink[] = m.edges
    .filter((e) => e.kind === 'control' && ids.has(e.source) && ids.has(e.target))
    .map((e) => ({ from: e.source, to: e.target, when: e.label ?? '', ...(e.filter && { filter: e.filter as Filter }) }));
  // A trigger with nothing after it while other steps have no way in: join them, so nothing is left floating
  const reached = new Set(links.map((l) => l.to));
  const trig = nodes[0];
  if (!links.some((l) => l.from === trig.id)) for (const n of nodes.slice(1)) if (!reached.has(n.id)) links.push({ from: trig.id, to: n.id, when: '' });
  return { id: wf.id, name: wf.name, nodes, links };
}

// A step's app and module: saved ones, or matched from its type, app and name (older steps, AI drafts)
function withModule(n: BNode, meta: Record<string, string>): BNode {
  let values: Record<string, string> | undefined;
  try {
    values = meta.Fields ? JSON.parse(meta.Fields) : undefined;
  } catch {
    values = undefined;
  }
  if (meta.App && appById(meta.App)) return { ...n, app: meta.App, ...(meta.Module && { module: meta.Module }), ...(values && { values }) };
  const guess = (appId: string, moduleId?: string) => ({ ...n, app: appId, ...(moduleId && { module: moduleId }) });
  if (n.type === 'if') return guess('flow', 'router');
  if (n.type === 'agent') return guess('ai', 'agent');
  if (n.type === 'person') return guess('team', 'task');
  if (n.type === 'approval') return guess('team', 'approval');
  const app = appForTool(n.tool);
  if (app) return guess(app.id, guessModule(app, n.name, n.type === 'trigger')?.id);
  if (n.type === 'trigger' && /\b(every|daily|weekly|monthly|monday|tuesday|wednesday|thursday|friday|schedule|\d{1,2}[:.]\d{2})\b/i.test(n.name)) return guess('schedule', 'every');
  return n;
}

// The step a module makes; a trigger module keeps the flow's trigger
export function moduleStep(appId: string, moduleId: string, base?: BNode): BNode {
  const app = appById(appId);
  const mod = moduleOf(appId, moduleId);
  const builtIn = !app || app.category === 'Built-in';
  const type: StepType = base?.type === 'trigger' || mod?.kind === 'trigger' ? 'trigger' : mod?.doer === 'router' ? 'if' : mod?.doer ?? 'app';
  // A name still the default follows the module; one the person typed stays
  const defaults = [base?.module && moduleOf(base.app, base.module)?.label, base && STEP_TYPES[base.type as Exclude<StepType, 'trigger'>]?.name, 'When this happens', ''];
  const name = !base || defaults.includes(base.name) ? mod?.label ?? 'Step' : base.name;
  return { ...(base ?? { id: tempId() }), type, name, tool: builtIn ? '' : app.name, app: appId, module: moduleId, values: base?.app === appId && base.module === moduleId ? base.values : Object.fromEntries((mod?.fields ?? []).filter((x) => x.kind === 'select' && x.options?.[0]).map((x) => [x.key, x.options![0]])), who: type === base?.type ? base?.who : undefined, whoName: type === base?.type ? base?.whoName : undefined };
}

export function setFilter(f: BFlow, from: string, to: string, filter: Filter | undefined): BFlow {
  return { ...f, links: f.links.map((l) => (l.from === from && l.to === to ? { from, to, when: filterText(filter), ...(filter && { filter }) } : l)) };
}

// ---------- Editing (all pure: each returns a new flow) ----------

export const nextOf = (f: BFlow, id: string) => f.links.filter((l) => l.from === id);
export const trigger = (f: BFlow) => f.nodes.find((n) => n.type === 'trigger') ?? f.nodes[0];

export function newStep(type: Exclude<StepType, 'trigger'>): BNode {
  return { id: tempId(), type, name: STEP_TYPES[type].name, tool: '' };
}

// After a step (at the end of a path)
export function addAfter(f: BFlow, fromId: string, node: BNode, when = ''): BFlow {
  return { ...f, nodes: [...f.nodes, node], links: [...f.links, { from: fromId, to: node.id, when }] };
}

// On an arrow: from → new → to, the arrow's condition stays on the way in
export function insertOn(f: BFlow, from: string, to: string, node: BNode): BFlow {
  const link = f.links.find((l) => l.from === from && l.to === to);
  const links = f.links.filter((l) => l !== link);
  return { ...f, nodes: [...f.nodes, node], links: [...links, { from, to: node.id, when: link?.when ?? '' }, { from: node.id, to, when: node.type === 'if' ? 'Yes' : '' }] };
}

export const setWhen = (f: BFlow, from: string, to: string, when: string): BFlow => ({ ...f, links: f.links.map((l) => (l.from === from && l.to === to ? { ...l, when } : l)) });

export const updateNode = (f: BFlow, id: string, patch: Partial<BNode>): BFlow => ({ ...f, nodes: f.nodes.map((n) => (n.id === id ? { ...n, ...patch } : n)) });

// Everything only reachable through this step (its paths), for deleting an If with its branches
function onlyThrough(f: BFlow, id: string): Set<string> {
  const reach = (skip: string) => {
    const seen = new Set<string>();
    const stack = [trigger(f).id];
    while (stack.length) {
      const x = stack.pop()!;
      if (x === skip || seen.has(x)) continue;
      seen.add(x);
      stack.push(...nextOf(f, x).map((l) => l.to));
    }
    return seen;
  };
  const without = reach(id);
  return new Set(f.nodes.filter((n) => !without.has(n.id)).map((n) => n.id));
}

// Delete a step: a step with one way on is stitched out (what came in goes on to its next); one that splits goes with
// its paths
export function removeStep(f: BFlow, id: string): BFlow {
  const node = f.nodes.find((n) => n.id === id);
  if (!node || node.type === 'trigger') return f;
  const outs = nextOf(f, id);
  if (outs.length <= 1) {
    const ins = f.links.filter((l) => l.to === id);
    const links = f.links.filter((l) => l.from !== id && l.to !== id);
    if (outs[0]) for (const i of ins) if (!links.some((l) => l.from === i.from && l.to === outs[0].to)) links.push({ from: i.from, to: outs[0].to, when: i.when });
    return { ...f, nodes: f.nodes.filter((n) => n.id !== id), links };
  }
  const gone = onlyThrough(f, id);
  gone.add(id);
  return { ...f, nodes: f.nodes.filter((n) => !gone.has(n.id)), links: f.links.filter((l) => !gone.has(l.from) && !gone.has(l.to)) };
}

// ---------- Saving onto the map ----------

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * The changes that make the map match the builder: the workflow (new or renamed), every step (added, renamed,
 * retyped, removed), each step's app and who does it, and the arrows with their conditions. Apps and agents are reused
 * by name when the company has them, otherwise added (agents as drafts).
 */
export function flowToOps(model: CompanyModel, flow: BFlow, actor: Actor): { ops: ChangeOp[]; workflowId: string } {
  const ops: ChangeOp[] = [];
  let m = model;
  const push = (more: ChangeOp[]) => {
    ops.push(...more);
    m = applyOps(m, more);
  };

  // The workflow
  let wf = flow.id ? nodeById(m, flow.id) : undefined;
  if (!wf) {
    wf = createNode({ kind: 'workflow', name: flow.name.trim() || 'Automation', description: `The ${flow.name.trim() || 'automation'} automation.`, metadata: { Automation: 'Yes' } }, actor);
    push([addNodeOp(wf)]);
  } else if (wf.name !== flow.name.trim() || wf.metadata.Automation !== 'Yes') {
    push([updateNodeOp(m, wf.id, { name: flow.name.trim() || wf.name, metadata: { ...wf.metadata, Automation: 'Yes' } })]);
  }
  const wfId = wf.id;
  const dept = wf.departmentId;

  // Steps taken out
  const keep = new Set(flow.nodes.map((n) => n.id));
  for (const s of m.nodes.filter((n) => n.workflowId === wfId && STEP_KINDS.has(n.kind) && !keep.has(n.id))) {
    if (nodeById(m, s.id)) push(deleteNodeOps(m, s.id));
  }

  // Steps added or changed; new ones get real ids
  const idOf = new Map<string, string>();
  for (const n of flow.nodes) {
    const kind = KIND_OF[n.type];
    const meta = moduleMeta(n, {});
    const cur = nodeById(m, n.id);
    if (cur && cur.workflowId === wfId) {
      idOf.set(n.id, cur.id);
      const metadata = moduleMeta(n, cur.metadata);
      if (cur.name !== n.name.trim() || cur.kind !== kind || JSON.stringify(cur.metadata) !== JSON.stringify(metadata)) push([updateNodeOp(m, cur.id, { name: n.name.trim() || cur.name, kind, metadata })]);
    } else {
      const made = createNode({ kind, name: n.name.trim() || STEP_TYPES[n.type === 'trigger' ? 'app' : n.type].name, description: '', workflowId: wfId, departmentId: dept, metadata: meta }, actor);
      idOf.set(n.id, made.id);
      push([addNodeOp(made)]);
    }
  }
  const real = (id: string) => idOf.get(id) ?? id;

  // The workflow starts at its trigger
  const t = real(trigger(flow).id);
  for (const e of m.edges.filter((e) => e.kind === 'control' && e.source === wfId && e.target !== t)) push([deleteEdgeOp(m, e.id)]);
  if (!m.edges.some((e) => e.kind === 'control' && e.source === wfId && e.target === t)) push([addEdgeOp(createEdge({ source: wfId, target: t, kind: 'control', label: 'starts' }, actor))]);

  // Each step's app
  for (const n of flow.nodes) {
    const id = real(n.id);
    const links = m.edges.filter((e) => (e.kind === 'data' || e.kind === 'access') && (e.source === id || e.target === id) && SYSTEM_KINDS.has(nodeById(m, e.source === id ? e.target : e.source)?.kind ?? ''));
    const has = links.find((e) => same(nodeById(m, e.source === id ? e.target : e.source)!.name, n.tool));
    for (const e of links) if (e !== has && (!n.tool.trim() || !has)) push([deleteEdgeOp(m, e.id)]);
    if (n.tool.trim() && !has) {
      let sys = m.nodes.find((x) => SYSTEM_KINDS.has(x.kind) && same(x.name, n.tool));
      if (!sys) {
        sys = createNode({ kind: 'application', name: n.tool.trim(), description: `${n.tool.trim()} (added with the "${flow.name}" automation)` }, actor);
        push([addNodeOp(sys)]);
      }
      const e = n.type === 'trigger' ? createEdge({ source: sys.id, target: id, kind: 'data', label: 'starts' }, actor) : createEdge({ source: id, target: sys.id, kind: 'data', label: 'uses' }, actor);
      if (!m.edges.some((x) => x.id === e.id)) push([addEdgeOp(e)]);
    }
  }

  // Who does each step: an agent, or a person or role; app steps and the trigger have nobody
  for (const n of flow.nodes) {
    const id = real(n.id);
    let want: string | undefined;
    if (n.type === 'agent') {
      const a = (n.who && nodeById(m, n.who)?.kind === 'agent' ? nodeById(m, n.who) : undefined) ?? m.nodes.find((x) => x.kind === 'agent' && n.whoName && same(x.name, n.whoName));
      if (a) want = a.id;
      else {
        const name = n.whoName?.trim() || `${n.name.trim()} agent`;
        const made = createNode({ kind: 'agent', name, description: n.name.trim(), departmentId: dept, status: 'planned', agent: { ...BLANK_AGENT(n.name.trim(), [flow.name]), instructions: n.name.trim() } }, actor);
        push([addNodeOp(made)]);
        want = made.id;
      }
    } else if (n.type === 'person' || n.type === 'approval') {
      const p = n.who ? nodeById(m, n.who) : undefined;
      if (p && (p.kind === 'employee' || p.kind === 'role')) want = p.id;
    }
    for (const e of m.edges.filter((e) => e.kind === 'task' && e.target === id && e.source !== want)) push([deleteEdgeOp(m, e.id)]);
    if (want && !m.edges.some((e) => e.kind === 'task' && e.target === id && e.source === want)) {
      push([addEdgeOp(createEdge({ source: want, target: id, kind: 'task', label: n.type === 'approval' ? 'approves' : 'does' }, actor))]);
    }
    // A step an agent does can use its app
    if (n.type === 'agent' && want && n.tool.trim()) {
      const sys = m.nodes.find((x) => SYSTEM_KINDS.has(x.kind) && same(x.name, n.tool));
      if (sys && !m.edges.some((e) => e.kind === 'access' && e.source === want && e.target === sys.id)) push([addEdgeOp(createEdge({ source: want, target: sys.id, kind: 'access', access: 'read-write', label: 'uses' }, actor))]);
    }
  }

  // The arrows and their conditions
  const ids = new Set(flow.nodes.map((n) => real(n.id)));
  const wanted = new Map(flow.links.map((l) => [`control:${real(l.from)}->${real(l.to)}`, l]));
  for (const e of m.edges.filter((e) => e.kind === 'control' && ids.has(e.source) && ids.has(e.target))) {
    const l = wanted.get(e.id);
    if (!l) push([deleteEdgeOp(m, e.id)]);
    else if ((e.label ?? '') !== l.when.trim() || JSON.stringify(e.filter) !== JSON.stringify(l.filter)) push([updateEdgeOp(m, e.id, { label: l.when.trim() || undefined, filter: l.filter })]);
  }
  for (const [id, l] of wanted) {
    if (!m.edges.some((e) => e.id === id)) push([addEdgeOp({ ...createEdge({ source: real(l.from), target: real(l.to), kind: 'control', label: l.when }, actor), ...(l.filter && { filter: l.filter }) })]);
  }
  return { ops, workflowId: wfId };
}

// A step's metadata with its app, module and fields (and Doer, which older code reads)
function moduleMeta(n: BNode, cur: Record<string, string>): Record<string, string> {
  const meta = { ...cur };
  for (const k of ['Doer', 'App', 'Module', 'Fields']) delete meta[k];
  if (n.type === 'app') meta.Doer = 'app';
  if (n.app) meta.App = n.app;
  if (n.module) meta.Module = n.module;
  const values = Object.fromEntries(Object.entries(n.values ?? {}).filter(([, v]) => v.trim()));
  if (Object.keys(values).length) meta.Fields = JSON.stringify(values);
  return meta;
}
