/**
 * Automatic layout for the Company Map (dagre). Pure: takes the visible part of the model and returns positions, so
 * it is tested without a browser. Org charts run top to bottom with managers above; processes and systems run left
 * to right in the direction work and data flow.
 */
import dagre from '@dagrejs/dagre';
import type { CompanyEdge, CompanyNode, Graph, MapView, NodeKind } from './companyModel';

export type Direction = 'LR' | 'TB';
export type Grouping = 'none' | 'department' | 'workflow';

export const directionFor = (view: MapView): Direction => (view === 'org' ? 'TB' : 'LR');

// Every item is a round node with its name under it (user, 2026-12-05: the map should read like the automation
// builder); the box holds the circle and the name
export const CIRCLE = 52;
export const BIG_CIRCLE = 60;
const BIG = new Set<NodeKind>(['company', 'department', 'workflow']);
export const circleOf = (kind: NodeKind) => (BIG.has(kind) ? BIG_CIRCLE : CIRCLE);

export function nodeSize(kind: NodeKind): { width: number; height: number } {
  return { width: 140, height: circleOf(kind) + 44 };
}

export interface LaidOutGroup {
  id: string;
  // The department or workflow node this group stands for
  key: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Layout {
  // Top-left corner of each node, absolute
  positions: Record<string, { x: number; y: number }>;
  groups: LaidOutGroup[];
  // For each grouped node, the group id it sits in
  parentOf: Record<string, string>;
}

const PAD = 20;
const HEADER = 26;

export const groupKeyOf = (n: CompanyNode, grouping: Grouping): string | undefined =>
  grouping === 'department' ? n.departmentId : grouping === 'workflow' ? n.workflowId ?? (n.kind === 'workflow' ? n.id : undefined) : undefined;

// Reporting lines point up the hierarchy (person → manager); laid out reversed so managers sit on top
const layoutEnds = (e: CompanyEdge) => (e.kind === 'reporting' ? [e.target, e.source] : [e.source, e.target]);

const graphOpts = (direction: Direction) => ({ rankdir: direction, nodesep: direction === 'TB' ? 20 : 34, ranksep: direction === 'TB' ? 44 : 56, marginx: 0, marginy: 0 });

// One dagre pass over some nodes and the edges between them; positions are top-left corners
function runDagre(nodes: { id: string; width: number; height: number }[], edges: { a: string; b: string; weight: number; id: string }[], direction: Direction) {
  const g = new dagre.graphlib.Graph({ multigraph: true });
  g.setGraph(graphOpts(direction));
  g.setDefaultEdgeLabel(() => ({}));
  for (const n of nodes) g.setNode(n.id, { width: n.width, height: n.height });
  for (const e of edges) g.setEdge(e.a, e.b, { weight: e.weight }, e.id);
  dagre.layout(g);
  const pos: Record<string, { x: number; y: number }> = {};
  for (const n of nodes) {
    const p = g.node(n.id);
    pos[n.id] = { x: p.x - n.width / 2, y: p.y - n.height / 2 };
  }
  return pos;
}

const weightOf = (e: CompanyEdge) => (e.kind === 'control' ? 3 : e.kind === 'reporting' ? 2 : 1);

export function layoutGraph(graph: Graph, direction: Direction, grouping: Grouping = 'none'): Layout {
  const sized = (n: CompanyNode) => ({ id: n.id, ...nodeSize(n.kind) });
  const allEdges = graph.edges.map((e) => {
    const [a, b] = layoutEnds(e);
    return { a, b, weight: weightOf(e), id: e.id };
  });

  if (grouping === 'none') {
    const pos = runDagre(graph.nodes.map(sized), allEdges, direction);
    const positions: Layout['positions'] = {};
    for (const id in pos) positions[id] = { x: Math.round(pos[id].x), y: Math.round(pos[id].y) };
    return { positions, groups: [], parentOf: {} };
  }

  // Grouped: lay out each group on its own, then lay the groups out as blocks, so boxes never overlap.
  // Nodes outside any group are blocks of their own.
  const blockOf: Record<string, string> = {};
  const parentOf: Record<string, string> = {};
  const members = new Map<string, CompanyNode[]>();
  for (const n of graph.nodes) {
    const key = groupKeyOf(n, grouping);
    const block = key ? `group:${key}` : `solo:${n.id}`;
    blockOf[n.id] = block;
    if (key) parentOf[n.id] = block;
    members.set(block, [...(members.get(block) ?? []), n]);
  }

  const inner = new Map<string, { pos: Record<string, { x: number; y: number }>; width: number; height: number; offX: number; offY: number }>();
  for (const [block, ns] of members) {
    const ids = new Set(ns.map((n) => n.id));
    const pos = runDagre(ns.map(sized), allEdges.filter((e) => ids.has(e.a) && ids.has(e.b)), direction);
    let x0 = Infinity,
      y0 = Infinity,
      x1 = -Infinity,
      y1 = -Infinity;
    for (const n of ns) {
      const s = nodeSize(n.kind);
      x0 = Math.min(x0, pos[n.id].x);
      y0 = Math.min(y0, pos[n.id].y);
      x1 = Math.max(x1, pos[n.id].x + s.width);
      y1 = Math.max(y1, pos[n.id].y + s.height);
    }
    const solo = block.startsWith('solo:');
    const padX = solo ? 0 : PAD;
    const padTop = solo ? 0 : PAD + HEADER;
    const padBottom = solo ? 0 : PAD;
    inner.set(block, { pos, width: x1 - x0 + padX * 2, height: y1 - y0 + padTop + padBottom, offX: padX - x0, offY: padTop - y0 });
  }

  // Edges between blocks, once each way
  const seen = new Set<string>();
  const blockEdges: { a: string; b: string; weight: number; id: string }[] = [];
  for (const e of allEdges) {
    const a = blockOf[e.a],
      b = blockOf[e.b];
    if (a === b || seen.has(`${a}>${b}`)) continue;
    seen.add(`${a}>${b}`);
    blockEdges.push({ a, b, weight: e.weight, id: `${a}>${b}` });
  }
  const outer = runDagre([...inner.entries()].map(([id, b]) => ({ id, width: b.width, height: b.height })), blockEdges, direction === 'TB' ? 'TB' : 'LR');

  const positions: Layout['positions'] = {};
  const groups: LaidOutGroup[] = [];
  for (const [block, b] of inner) {
    const o = outer[block];
    for (const n of members.get(block)!) positions[n.id] = { x: Math.round(o.x + b.offX + b.pos[n.id].x), y: Math.round(o.y + b.offY + b.pos[n.id].y) };
    if (block.startsWith('group:')) groups.push({ id: block, key: block.slice('group:'.length), x: Math.round(o.x), y: Math.round(o.y), width: Math.round(b.width), height: Math.round(b.height) });
  }
  return { positions, groups, parentOf };
}
