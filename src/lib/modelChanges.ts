/**
 * Every change to a company model is a change set: a list of operations with what each entity was before and after,
 * who made it and when. Change sets are the audit log and the version history: applying one moves the model forward,
 * its inverse undoes it. Pure functions, so the same rules run in the browser, in tests and (Phase 3+) on the server.
 */
import {
  DEFAULT_EDGE_PERMISSIONS,
  DEFAULT_PERMISSIONS,
  EDGE_KINDS,
  NODE_KINDS,
  newId,
  validateModel,
  type CompanyEdge,
  type CompanyModel,
  type CompanyNode,
  type EdgeKind,
  type NodeKind,
  type Provenance,
  type Verification,
} from './companyModel';

export type Entity = { kind: 'node'; value: CompanyNode } | { kind: 'edge'; value: CompanyEdge };

export interface ChangeOp {
  target: 'node' | 'edge';
  id: string;
  // null: it didn't exist before (created) / doesn't after (deleted)
  before: CompanyNode | CompanyEdge | null;
  after: CompanyNode | CompanyEdge | null;
}

export interface ChangeSet {
  id: string;
  at: string;
  actorUid: string;
  actorName: string;
  summary: string;
  ops: ChangeOp[];
  // The model version this change set produced
  version: number;
  // Set when this change set undid another
  reverts?: string;
}

export interface Actor {
  uid: string;
  name: string;
}

const now = () => new Date().toISOString();

// --- Applying ----------------------------------------------------------------------------------------------------

export function applyOps(model: CompanyModel, ops: ChangeOp[]): CompanyModel {
  let nodes = model.nodes;
  let edges = model.edges;
  for (const op of ops) {
    if (op.target === 'node') {
      nodes = nodes.filter((n) => n.id !== op.id);
      if (op.after) nodes = [...nodes, op.after as CompanyNode];
    } else {
      edges = edges.filter((e) => e.id !== op.id);
      if (op.after) edges = [...edges, op.after as CompanyEdge];
    }
  }
  return { ...model, nodes, edges };
}

export const invertOps = (ops: ChangeOp[]): ChangeOp[] => [...ops].reverse().map((op) => ({ ...op, before: op.after, after: op.before }));

// What in the model has changed since a change set, so undoing it would overwrite someone else's later work
export function revertConflicts(model: CompanyModel, change: ChangeSet): string[] {
  const out: string[] = [];
  for (const op of change.ops) {
    const current = op.target === 'node' ? model.nodes.find((n) => n.id === op.id) : model.edges.find((e) => e.id === op.id);
    const expected = op.after;
    if (!expected && current) out.push(`${label(current)} was added again since.`);
    else if (expected && !current) out.push(`${label(expected)} has since been deleted.`);
    else if (expected && current && JSON.stringify(stripTime(current)) !== JSON.stringify(stripTime(expected))) out.push(`${label(current)} has changed since.`);
  }
  return out;
}

const stripTime = (v: CompanyNode | CompanyEdge) => ({ ...v, updatedAt: undefined });
const label = (v: CompanyNode | CompanyEdge) => ('name' in v ? `"${v.name}"` : `The ${EDGE_KINDS[(v as CompanyEdge).kind].label.toLowerCase()} link`);

// A change set ready to save: refuses anything that would leave the model broken (dangling links, duplicates)
export function makeChangeSet(model: CompanyModel, ops: ChangeOp[], summary: string, actor: Actor, extra: Partial<ChangeSet> = {}): ChangeSet {
  if (ops.length === 0) throw new Error('Nothing changed.');
  for (const op of ops) {
    if (op.before) continue;
    const exists = op.target === 'node' ? model.nodes.some((n) => n.id === op.id) : model.edges.some((e) => e.id === op.id);
    if (exists) throw new Error(op.target === 'edge' ? 'Those two are already linked that way.' : 'That item is already on the map.');
  }
  const next = applyOps(model, ops);
  const errors = validateModel(next);
  if (errors.length) throw new Error(errors[0]);
  return { id: newId('chg'), at: now(), actorUid: actor.uid, actorName: actor.name, summary, ops, version: model.version + 1, ...extra };
}

export function revertChangeSet(model: CompanyModel, change: ChangeSet, actor: Actor): ChangeSet {
  return makeChangeSet(model, invertOps(change.ops), `Undid: ${change.summary}`, actor, { reverts: change.id });
}

// --- Building operations -----------------------------------------------------------------------------------------

export interface NodeDraft {
  kind: NodeKind;
  name: string;
  description: string;
  ownerId?: string;
  departmentId?: string;
  workflowId?: string;
  status?: CompanyNode['status'];
  metadata?: Record<string, string>;
  agent?: CompanyNode['agent'];
}

// Something a person typed in is confirmed by them; something read from a document is inferred until someone confirms it
export function createNode(draft: NodeDraft, actor: Actor, source?: { provenance: Provenance; verification: Verification }, id?: string): CompanyNode {
  const at = now();
  const nodeId = id ?? newId(prefix(draft.kind));
  const manual = !source;
  return {
    id: nodeId,
    kind: draft.kind,
    name: draft.name.trim(),
    description: draft.description.trim(),
    ownerId: draft.ownerId || undefined,
    // A department belongs to itself, so grouping and filters find it
    departmentId: draft.kind === 'department' ? nodeId : draft.departmentId || undefined,
    workflowId: draft.workflowId || undefined,
    status: draft.status ?? 'active',
    verification: source?.verification ?? 'confirmed',
    source: source?.provenance ?? { kind: 'manual', label: `Added by ${actor.name}` },
    permissions: DEFAULT_PERMISSIONS[draft.kind],
    metadata: draft.metadata ?? {},
    agent: draft.agent,
    ...(manual && { confirmedBy: actor.name, confirmedAt: at }),
    updatedAt: at,
  };
}

const prefix = (kind: NodeKind) =>
  ({ company: 'co', department: 'd', team: 't', employee: 'e', role: 'r', agent: 'a', workflow: 'wf', task: 'tk', decision: 'dc', approval: 'ap', event: 'ev', application: 's', database: 'db', api: 'api', integration: 'i', external: 'x', document: 'doc', kpi: 'kpi', board: 'bd', group: 'gp' })[kind];

export interface EdgeDraft {
  source: string;
  target: string;
  kind: EdgeKind;
  label?: string;
  description?: string;
  data?: string[];
  trigger?: string;
  frequency?: string;
  access?: CompanyEdge['access'];
}

export function createEdge(draft: EdgeDraft, actor: Actor, source?: { provenance: Provenance; verification: Verification }): CompanyEdge {
  const manual = !source;
  return {
    id: `${draft.kind}:${draft.source}->${draft.target}`,
    source: draft.source,
    target: draft.target,
    kind: draft.kind,
    label: draft.label?.trim() || undefined,
    description: draft.description?.trim() || undefined,
    data: draft.data?.map((d) => d.trim()).filter(Boolean),
    trigger: draft.trigger?.trim() || undefined,
    frequency: draft.frequency?.trim() || undefined,
    access: draft.access,
    permissions: DEFAULT_EDGE_PERMISSIONS[draft.kind],
    verification: source?.verification ?? 'confirmed',
    provenance: source?.provenance ?? { kind: 'manual', label: `Added by ${actor.name}` },
    ...(manual && { confirmedBy: actor.name, confirmedAt: now() }),
  };
}

export const addNodeOp = (node: CompanyNode): ChangeOp => ({ target: 'node', id: node.id, before: null, after: node });
export const addEdgeOp = (edge: CompanyEdge): ChangeOp => ({ target: 'edge', id: edge.id, before: null, after: edge });

export function updateNodeOp(model: CompanyModel, id: string, patch: Partial<CompanyNode>): ChangeOp {
  const before = model.nodes.find((n) => n.id === id);
  if (!before) throw new Error('That item is no longer on the map.');
  return { target: 'node', id, before, after: { ...before, ...patch, id, updatedAt: now() } };
}

export function updateEdgeOp(model: CompanyModel, id: string, patch: Partial<CompanyEdge>): ChangeOp {
  const before = model.edges.find((e) => e.id === id);
  if (!before) throw new Error('That link is no longer on the map.');
  return { target: 'edge', id, before, after: { ...before, ...patch, id } };
}

// Deleting a node takes its links with it, and clears it from anything that pointed at it as owner, department or
// workflow, so nothing is left dangling
export function deleteNodeOps(model: CompanyModel, id: string): ChangeOp[] {
  const node = model.nodes.find((n) => n.id === id);
  if (!node) throw new Error('That item is no longer on the map.');
  const ops: ChangeOp[] = model.edges.filter((e) => e.source === id || e.target === id).map((e) => ({ target: 'edge' as const, id: e.id, before: e, after: null }));
  for (const n of model.nodes) {
    if (n.id === id) continue;
    const patch: Partial<CompanyNode> = {};
    if (n.ownerId === id) patch.ownerId = undefined;
    if (n.departmentId === id) patch.departmentId = undefined;
    if (n.workflowId === id) patch.workflowId = undefined;
    if (n.agent?.escalatesTo === id) patch.agent = { ...n.agent, escalatesTo: undefined };
    if (n.agent?.scopes.some((s) => s.systemId === id)) patch.agent = { ...(patch.agent ?? n.agent), scopes: n.agent.scopes.filter((s) => s.systemId !== id) };
    if (Object.keys(patch).length) ops.push(updateNodeOp(model, n.id, patch));
  }
  ops.push({ target: 'node', id, before: node, after: null });
  return ops;
}

export function deleteEdgeOp(model: CompanyModel, id: string): ChangeOp {
  const before = model.edges.find((e) => e.id === id);
  if (!before) throw new Error('That link is no longer on the map.');
  return { target: 'edge', id, before, after: null };
}

// A person confirming (or marking outdated) what was inferred or unverified
export function verifyOps(model: CompanyModel, ids: string[], verification: Verification, actor: Actor): ChangeOp[] {
  const at = now();
  const ops: ChangeOp[] = [];
  for (const id of ids) {
    const n = model.nodes.find((x) => x.id === id);
    if (n && n.verification !== verification)
      ops.push(updateNodeOp(model, id, { verification, ...(verification === 'confirmed' ? { confirmedBy: actor.name, confirmedAt: at } : { confirmedBy: undefined, confirmedAt: undefined }) }));
    const e = model.edges.find((x) => x.id === id);
    if (e && e.verification !== verification)
      ops.push(updateEdgeOp(model, id, { verification, ...(verification === 'confirmed' ? { confirmedBy: actor.name, confirmedAt: at } : { confirmedBy: undefined, confirmedAt: undefined }) }));
  }
  return ops;
}

// --- Describing --------------------------------------------------------------------------------------------------

export function describeOps(ops: ChangeOp[]): string {
  const name = (o: ChangeOp) => {
    const v = (o.after ?? o.before)!;
    return 'name' in v ? `${NODE_KINDS[v.kind].label.toLowerCase()} "${v.name}"` : `${EDGE_KINDS[(v as CompanyEdge).kind].label.toLowerCase()} link`;
  };
  const part = (verb: string, list: ChangeOp[]) => {
    if (list.length === 0) return '';
    const nodes = list.filter((o) => o.target === 'node');
    const edges = list.filter((o) => o.target === 'edge');
    if (!nodes.length && edges.length === 1) return `${verb} ${name(edges[0])}`;
    const what = nodes.length === 1 ? name(nodes[0]) : nodes.length ? `${nodes.length} items` : '';
    const links = edges.length ? `${edges.length} link${edges.length === 1 ? '' : 's'}` : '';
    return `${verb} ${[what, links].filter(Boolean).join(' and ')}`;
  };
  const added = ops.filter((o) => !o.before && o.after);
  const removed = ops.filter((o) => o.before && !o.after);
  const changed = ops.filter((o) => o.before && o.after);
  // Deleting an item also tidies what pointed at it: that's part of the delete, not a separate edit
  const deleting = removed.some((o) => o.target === 'node');
  return [part('Added', added), deleting ? '' : part('Changed', changed), part('Deleted', removed)].filter(Boolean).join('; ');
}

// The change sets that touched one entity, newest first
export const historyOf = (changes: ChangeSet[], id: string) => changes.filter((c) => c.ops.some((o) => o.id === id)).sort((a, b) => b.at.localeCompare(a.at));

// The fields that differ between two versions of an entity, for the history view
export function changedFields(op: ChangeOp): string[] {
  if (!op.before || !op.after) return [];
  const a = op.before as unknown as Record<string, unknown>;
  const b = op.after as unknown as Record<string, unknown>;
  return [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => k !== 'updatedAt' && JSON.stringify(a[k]) !== JSON.stringify(b[k]));
}

export const emptyModel = (id: string, name: string): CompanyModel => ({ id, name, demo: false, version: 0, updatedAt: now(), nodes: [], edges: [] });
