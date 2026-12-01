/**
 * Company Map onboarding from documents: what the extraction endpoint (server/extractModel.ts) proposes, the review
 * the company does, and the change set that adds what they accepted. Everything added this way is "inferred" with
 * its document, evidence and confidence, until a person confirms it on the map.
 */
import { EDGE_KINDS, NODE_KINDS, type CompanyModel, type CompanyNode, type EdgeKind, type NodeKind } from './companyModel';
import { addEdgeOp, addNodeOp, createEdge, createNode, type Actor, type ChangeOp } from './modelChanges';

export interface ProposedEntity {
  ref: string;
  kind: NodeKind;
  name: string;
  description: string;
  department: string;
  workflow: string;
  evidence: string;
  confidence: number;
}

export interface ProposedLink {
  from: string;
  to: string;
  kind: EdgeKind;
  label: string;
  data: string[];
  evidence: string;
  confidence: number;
}

export interface Extraction {
  summary: string;
  entities: ProposedEntity[];
  relationships: ProposedLink[];
  model?: string;
  truncated?: boolean;
}

export interface ReviewEntity extends ProposedEntity {
  include: boolean;
  // Already on the map under this id: links use it, nothing new is made
  existingId?: string;
}

export interface ReviewLink extends ProposedLink {
  include: boolean;
}

const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');
const findByName = (model: CompanyModel, name: string, kind?: NodeKind) =>
  model.nodes.find((n) => norm(n.name) === norm(name) && (!kind || n.kind === kind)) ?? model.nodes.find((n) => norm(n.name) === norm(name));

// Clean what the AI sent (it can't be trusted to keep to the shape) and match it against the map
export function toReview(model: CompanyModel, x: Extraction): { entities: ReviewEntity[]; links: ReviewLink[] } {
  const kinds = new Set(Object.keys(NODE_KINDS));
  const edgeKinds = new Set(Object.keys(EDGE_KINDS));
  const clamp = (c: unknown) => Math.max(0, Math.min(1, Number(c) || 0));
  const seen = new Set<string>();
  const entities: ReviewEntity[] = [];
  for (const e of Array.isArray(x.entities) ? x.entities : []) {
    if (!e || !kinds.has(e.kind) || !String(e.name ?? '').trim() || seen.has(String(e.ref))) continue;
    seen.add(String(e.ref));
    const existing = findByName(model, e.name, e.kind);
    const confidence = clamp(e.confidence);
    entities.push({
      ref: String(e.ref),
      kind: e.kind,
      name: String(e.name).trim().slice(0, 120),
      description: String(e.description ?? '').trim().slice(0, 500),
      department: String(e.department ?? '').trim(),
      workflow: String(e.workflow ?? '').trim(),
      evidence: String(e.evidence ?? '').trim().slice(0, 300),
      confidence,
      existingId: existing?.id,
      include: !existing && confidence >= 0.5,
    });
  }
  const links: ReviewLink[] = (Array.isArray(x.relationships) ? x.relationships : [])
    .filter((l) => l && edgeKinds.has(l.kind) && l.from && l.to && l.from !== l.to)
    .map((l) => ({
      from: String(l.from),
      to: String(l.to),
      kind: l.kind,
      label: String(l.label ?? '').trim().slice(0, 60),
      data: (Array.isArray(l.data) ? l.data : []).map((d) => String(d).slice(0, 80)).slice(0, 12),
      evidence: String(l.evidence ?? '').trim().slice(0, 300),
      confidence: clamp(l.confidence),
      include: clamp(l.confidence) >= 0.5,
    }));
  return { entities, links };
}

// The id a link end points at: a reviewed entity (new or already on the map) or something on the map by name
export function resolveEnd(model: CompanyModel, entities: ReviewEntity[], newIds: Record<string, string>, end: string): string | undefined {
  const e = entities.find((x) => x.ref === end);
  if (e) return e.existingId ?? (e.include ? newIds[e.ref] : undefined);
  return model.nodes.find((n) => n.id === end)?.id ?? findByName(model, end)?.id;
}

export function reviewToOps(model: CompanyModel, entities: ReviewEntity[], links: ReviewLink[], fileName: string, actor: Actor, from: 'document' | 'prompt' = 'document'): ChangeOp[] {
  const ops: ChangeOp[] = [];
  const newIds: Record<string, string> = {};
  const made: CompanyNode[] = [];
  const source = (confidence: number, evidence: string) => ({
    verification: 'inferred' as const,
    provenance: { kind: from, label: fileName, confidence, evidence: evidence || undefined },
  });
  const toAdd = entities.filter((e) => e.include && !e.existingId);
  // Departments and workflows first, so members can point at them
  const order = (k: NodeKind) => (k === 'department' ? 0 : k === 'workflow' ? 1 : 2);
  for (const e of [...toAdd].sort((a, b) => order(a.kind) - order(b.kind))) {
    const within = (name: string, kind: NodeKind) => (name ? (made.find((n) => n.kind === kind && norm(n.name) === norm(name)) ?? findByName(model, name, kind))?.id : undefined);
    const node = createNode(
      { kind: e.kind, name: e.name, description: e.description || e.name, departmentId: within(e.department, 'department'), workflowId: e.kind === 'workflow' ? undefined : within(e.workflow, 'workflow') },
      actor,
      source(e.confidence, e.evidence)
    );
    newIds[e.ref] = node.id;
    made.push(node);
    ops.push(addNodeOp(node));
  }
  const edgeIds = new Set(model.edges.map((e) => e.id));
  for (const l of links.filter((x) => x.include)) {
    const s = resolveEnd(model, entities, newIds, l.from);
    const t = resolveEnd(model, entities, newIds, l.to);
    if (!s || !t || s === t) continue;
    const edge = createEdge({ source: s, target: t, kind: l.kind, label: l.label, data: l.data }, actor, source(l.confidence, l.evidence));
    if (edgeIds.has(edge.id)) continue;
    edgeIds.add(edge.id);
    ops.push(addEdgeOp(edge));
  }
  return ops;
}
