/**
 * Automatic layout for the Company Map (dagre). Pure: takes the visible part of the model and returns positions, so
 * it is tested without a browser. Org charts run top to bottom with managers above; processes and systems run left
 * to right in the direction work and data flow.
 */
import dagre from '@dagrejs/dagre';
import { NODE_KINDS, type CompanyEdge, type CompanyNode, type EntityClass, type Graph, type MapView, type NodeKind } from './companyModel';

export type Direction = 'LR' | 'TB';
export type Grouping = 'none' | 'department' | 'workflow' | 'owner' | 'type';

// How the map is arranged (user, 2026-12-11: "sort by employee, organisation, hierarchy"): a direction, a grouping,
// and for the hierarchy the tree that departments and owners make even where no line is drawn
export type Arrangement = 'flow' | 'hierarchy' | 'organisation' | 'employee' | 'workflow' | 'type';
export const ARRANGEMENTS: Record<Arrangement, { label: string; blurb: string; grouping: Grouping; direction?: Direction; tree?: boolean }> = {
  flow: { label: 'Flow', blurb: 'Left to right, the way work and data move', grouping: 'none' },
  hierarchy: { label: 'Hierarchy', blurb: 'Top down: the company, departments, managers, then their people and what they own', grouping: 'none', direction: 'TB', tree: true },
  organisation: { label: 'Department', blurb: 'A box for each department with everything in it', grouping: 'department' },
  employee: { label: 'Employee', blurb: 'A box for each person with what they own', grouping: 'owner' },
  workflow: { label: 'Workflow', blurb: 'A box for each workflow with its steps', grouping: 'workflow' },
  type: { label: 'Type', blurb: 'People, AI agents, apps, steps and documents each together', grouping: 'type' },
};

// The groups by type, named
export const TYPE_GROUPS: Record<EntityClass, string> = { org: 'Teams', human: 'People', agent: 'AI agents', process: 'Steps', system: 'Apps', info: 'Documents' };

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
  grouping === 'department'
    ? n.departmentId
    : grouping === 'workflow'
      ? n.workflowId ?? (n.kind === 'workflow' ? n.id : undefined)
      : grouping === 'owner'
        ? n.ownerId
        : grouping === 'type'
          ? `type:${NODE_KINDS[n.kind].cls}`
          : undefined;

// Reporting lines point up the hierarchy (person → manager); laid out reversed so managers sit on top
const layoutEnds = (e: CompanyEdge) => (e.kind === 'reporting' ? [e.target, e.source] : [e.source, e.target]);

const graphOpts = (direction: Direction) => ({ rankdir: direction, nodesep: direction === 'TB' ? 20 : 34, ranksep: direction === 'TB' ? 44 : 56, marginx: 0, marginy: 0 });

// One dagre pass over some nodes and the edges between them; positions are top-left corners. Items with no links are
// packed in a tidy grid under (or beside) the linked ones, instead of one long row
function runDagre(nodes: { id: string; width: number; height: number }[], edges: { a: string; b: string; weight: number; id: string }[], direction: Direction) {
  const linked = new Set(edges.flatMap((e) => [e.a, e.b]));
  const joined = nodes.filter((n) => linked.has(n.id));
  const loose = nodes.filter((n) => !linked.has(n.id));
  const pos: Record<string, { x: number; y: number }> = {};
  let x1 = 0,
    y1 = 0;
  if (joined.length) {
    const g = new dagre.graphlib.Graph({ multigraph: true });
    g.setGraph(graphOpts(direction));
    g.setDefaultEdgeLabel(() => ({}));
    for (const n of joined) g.setNode(n.id, { width: n.width, height: n.height });
    for (const e of edges) if (e.a !== e.b) g.setEdge(e.a, e.b, { weight: e.weight }, e.id);
    dagre.layout(g);
    for (const n of joined) {
      const p = g.node(n.id);
      pos[n.id] = { x: p.x - n.width / 2, y: p.y - n.height / 2 };
      x1 = Math.max(x1, pos[n.id].x + n.width);
      y1 = Math.max(y1, pos[n.id].y + n.height);
    }
  }
  if (loose.length) {
    const cellW = Math.max(...loose.map((n) => n.width)) + 24;
    const cellH = Math.max(...loose.map((n) => n.height)) + 20;
    // Roughly square, but no wider than the linked part (when there is one) so the map stays compact
    const cols = Math.max(1, Math.min(Math.ceil(Math.sqrt(loose.length * 1.6)), joined.length ? Math.max(3, Math.floor(x1 / cellW)) : 99));
    const top = joined.length ? y1 + 48 : 0;
    loose.forEach((n, i) => {
      pos[n.id] = { x: (i % cols) * cellW, y: top + Math.floor(i / cols) * cellH };
    });
  }
  return pos;
}

const weightOf = (e: CompanyEdge) => (e.kind === 'control' ? 3 : e.kind === 'reporting' ? 2 : 1);

export function layoutGraph(graph: Graph, direction: Direction, grouping: Grouping = 'none', tree = false): Layout {
  const sized = (n: CompanyNode) => ({ id: n.id, ...nodeSize(n.kind) });
  const allEdges = graph.edges.map((e) => {
    const [a, b] = layoutEnds(e);
    return { a, b, weight: weightOf(e), id: e.id };
  });
  // The hierarchy: the company over its departments, a department over what sits in it, an owner over what they own,
  // a workflow over its steps (only for laying out: no line is drawn)
  if (tree) {
    const shown = new Set(graph.nodes.map((n) => n.id));
    const company = graph.nodes.find((n) => n.kind === 'company');
    for (const n of graph.nodes) {
      const parent = n.ownerId && shown.has(n.ownerId) ? n.ownerId : n.workflowId && shown.has(n.workflowId) ? n.workflowId : n.departmentId && shown.has(n.departmentId) ? n.departmentId : n.kind === 'department' && company ? company.id : undefined;
      if (parent && parent !== n.id) allEdges.push({ a: parent, b: n.id, weight: 4, id: `tree:${parent}>${n.id}` });
    }
  }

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

  // The blocks packed in tidy rows, biggest groups first and loose items last, so the map reads like a board of boxes
  // rather than boxes strung far apart by their links
  const GAP = 40;
  const order = [...inner.entries()].sort(([a, x], [b, y]) => {
    const soloA = a.startsWith('solo:') ? 1 : 0;
    const soloB = b.startsWith('solo:') ? 1 : 0;
    return soloA - soloB || y.width * y.height - x.width * x.height;
  });
  const area = order.reduce((n, [, b]) => n + (b.width + GAP) * (b.height + GAP), 0);
  const rowWidth = Math.max(Math.sqrt(area) * 1.5, ...order.map(([, b]) => b.width));
  const outer: Record<string, { x: number; y: number }> = {};
  let cx = 0,
    cy = 0,
    rowH = 0;
  for (const [id, b] of order) {
    if (cx > 0 && cx + b.width > rowWidth) {
      cx = 0;
      cy += rowH + GAP;
      rowH = 0;
    }
    outer[id] = { x: cx, y: cy };
    cx += b.width + GAP;
    rowH = Math.max(rowH, b.height);
  }

  const positions: Layout['positions'] = {};
  const groups: LaidOutGroup[] = [];
  for (const [block, b] of inner) {
    const o = outer[block];
    for (const n of members.get(block)!) positions[n.id] = { x: Math.round(o.x + b.offX + b.pos[n.id].x), y: Math.round(o.y + b.offY + b.pos[n.id].y) };
    if (block.startsWith('group:')) groups.push({ id: block, key: block.slice('group:'.length), x: Math.round(o.x), y: Math.round(o.y), width: Math.round(b.width), height: Math.round(b.height) });
  }
  return { positions, groups, parentOf };
}
