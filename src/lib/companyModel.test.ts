import { describe, expect, it } from 'vitest';
import { DEMO_COMPANY } from '../data/demoCompany';
import {
  MAP_VIEWS,
  NODE_KINDS,
  canSee,
  canViewCompanyMap,
  connectedIds,
  emptyFilters,
  inputsOutputs,
  searchNodes,
  structuralFindings,
  validateModel,
  visibleGraph,
  type CompanyModel,
  type MapView,
  type NodeKind,
} from './companyModel';
import { ARRANGEMENTS, directionFor, layoutGraph, nodeSize } from './companyMapLayout';

const model = DEMO_COMPANY;

describe('demo company', () => {
  it('is a valid model with no dangling references', () => {
    expect(validateModel(model)).toEqual([]);
  });

  it('is flagged as demo data, and every fact says it is demo', () => {
    expect(model.demo).toBe(true);
    expect(model.nodes.every((n) => n.source.kind === 'demo')).toBe(true);
    expect(model.edges.every((e) => e.provenance.kind === 'demo')).toBe(true);
  });

  it('covers every node kind the brief asks for', () => {
    const kinds = new Set(model.nodes.map((n) => n.kind));
    for (const k of Object.keys(NODE_KINDS) as NodeKind[]) expect(kinds.has(k), k).toBe(true);
  });

  it('never claims a connected agent, a run evaluation or a measured KPI', () => {
    for (const n of model.nodes.filter((x) => x.kind === 'agent')) {
      expect(n.agent!.connection).not.toBe('connected');
      expect(n.agent!.evaluations).toEqual([]);
    }
    for (const k of model.nodes.filter((x) => x.kind === 'kpi')) expect(k.metadata.Current).toMatch(/Not measured/);
  });

  it('has every node with name, description, owner (bar the company), status, permissions', () => {
    for (const n of model.nodes) {
      expect(n.name && n.description).toBeTruthy();
      if (n.kind !== 'company') expect(n.ownerId, n.id).toBeTruthy();
      expect(n.permissions.view.length).toBeGreaterThan(0);
    }
  });
});

describe('validateModel', () => {
  it('catches dangling edges, duplicate ids and missing agent profiles', () => {
    const broken: CompanyModel = {
      ...model,
      nodes: [...model.nodes, { ...model.nodes[0] }, { ...model.nodes.find((n) => n.kind === 'agent')!, id: 'x-agent', agent: undefined }],
      edges: [...model.edges, { ...model.edges[0], id: 'bad', target: 'nope' }],
    };
    const errs = validateModel(broken).join('\n');
    expect(errs).toMatch(/Duplicate node id co/);
    expect(errs).toMatch(/x-agent has no agent profile/);
    expect(errs).toMatch(/Edge bad target nope missing/);
  });
});

describe('views and filters', () => {
  it('each view shows only its kinds, and only edges whose ends are both shown', () => {
    for (const view of Object.keys(MAP_VIEWS) as MapView[]) {
      const g = visibleGraph(model, emptyFilters(view));
      const ids = new Set(g.nodes.map((n) => n.id));
      const kinds = MAP_VIEWS[view].kinds;
      if (kinds !== 'all') for (const n of g.nodes) expect(kinds).toContain(n.kind);
      const edgeKinds = MAP_VIEWS[view].edges;
      for (const e of g.edges) {
        expect(ids.has(e.source) && ids.has(e.target)).toBe(true);
        if (edgeKinds !== 'all') expect(edgeKinds).toContain(e.kind);
      }
      expect(g.nodes.length).toBeGreaterThan(0);
    }
  });

  it('everything view shows the whole model', () => {
    const g = visibleGraph(model, emptyFilters('all'));
    expect(g.nodes.length).toBe(model.nodes.length);
    expect(g.edges.length).toBe(model.edges.length);
  });

  it('the org view is reporting lines and roles only', () => {
    const g = visibleGraph(model, emptyFilters('org'));
    expect(g.nodes.some((n) => n.kind === 'application')).toBe(false);
    expect(g.edges.every((e) => e.kind === 'reporting' || e.kind === 'assignment')).toBe(true);
  });

  it('the process view only includes people and agents that do a step', () => {
    const g = visibleGraph(model, emptyFilters('process'));
    const ids = new Set(g.nodes.map((n) => n.id));
    expect(ids.has('a-triage')).toBe(true);
    // The CEO does no workflow step
    expect(ids.has('e-ceo')).toBe(false);
  });

  it('narrows to one workflow', () => {
    const g = visibleGraph(model, { ...emptyFilters('process'), workflowId: 'wf-refund' });
    const ids = new Set(g.nodes.map((n) => n.id));
    expect(ids.has('dc-amount')).toBe(true);
    expect(ids.has('tk-recon')).toBe(false);
    expect(g.nodes.filter((n) => n.workflowId).every((n) => n.workflowId === 'wf-refund')).toBe(true);
  });

  it('filters by kind, department, verification and edge kind', () => {
    expect(visibleGraph(model, { ...emptyFilters(), kinds: ['agent'] }).nodes.every((n) => n.kind === 'agent')).toBe(true);
    expect(visibleGraph(model, { ...emptyFilters(), departments: ['d-fin'] }).nodes.every((n) => n.departmentId === 'd-fin')).toBe(true);
    const inferred = visibleGraph(model, { ...emptyFilters(), verification: ['inferred'] }).nodes;
    expect(inferred.length).toBeGreaterThan(0);
    expect(inferred.every((n) => n.verification === 'inferred')).toBe(true);
    expect(visibleGraph(model, { ...emptyFilters(), edgeKinds: ['data'] }).edges.every((e) => e.kind === 'data')).toBe(true);
  });
});

describe('lookups', () => {
  it('search ranks name matches first and finds by owner, kind and provider', () => {
    expect(searchNodes(model, 'refund')[0].name).toMatch(/^Refund/);
    expect(searchNodes(model, 'anthropic').map((n) => n.id)).toContain('a-triage');
    expect(searchNodes(model, '')).toEqual([]);
  });

  it('neighbours and inputs/outputs follow edge direction', () => {
    const { inputs, outputs } = inputsOutputs(model, 'tk-triage');
    expect(inputs.map((x) => x.node.id)).toEqual(expect.arrayContaining(['ev-refund', 's-helpdesk', 'a-triage']));
    expect(outputs.map((x) => x.node.id)).toContain('dc-amount');
    expect(connectedIds(model, 'dc-amount')).toEqual(new Set(['dc-amount', 'tk-triage', 'tk-issue', 'ap-refund']));
  });
});

describe('structural checks', () => {
  const texts = (id: string) => structuralFindings(model, id).map((f) => f.text).join('\n');
  it('flags an agent with no escalation path and access beyond its scopes', () => {
    expect(texts('a-research')).toMatch(/No escalation path/);
    expect(texts('a-research')).toMatch(/outside its declared scopes/);
  });
  it('flags the CFO as sole approver on several approvals', () => {
    expect(texts('e-cfo')).toMatch(/Sole approver on 3 approvals/);
  });
  it('flags a vacant role and a retired system no one uses', () => {
    expect(texts('r-billing')).toMatch(/vacant/);
    expect(texts('s-invoice-sheet')).toMatch(/Nothing on the map uses it/);
  });
  it('reports unconfirmed facts', () => {
    expect(texts('i-helpdesk-crm')).toMatch(/Inferred/);
  });
});

describe('access', () => {
  it('candidates never see the company map; companies and the Corprax team do', () => {
    expect(canViewCompanyMap('candidate')).toBe(false);
    expect(canViewCompanyMap('recruiter')).toBe(true);
    expect(canViewCompanyMap('admin')).toBe(true);
  });
  it('no node in the demo model is visible to the candidate role', () => {
    expect(model.nodes.some((n) => canSee(n.permissions, 'candidate'))).toBe(false);
    expect(model.edges.some((e) => canSee(e.permissions, 'candidate'))).toBe(false);
  });
});

describe('layout', () => {
  it('positions every visible node, in every view, with and without grouping', () => {
    for (const view of Object.keys(MAP_VIEWS) as MapView[]) {
      const g = visibleGraph(model, emptyFilters(view));
      for (const grouping of ['none', 'department', 'workflow', 'owner', 'type'] as const) {
        const l = layoutGraph(g, directionFor(view), grouping);
        for (const n of g.nodes) {
          expect(Number.isFinite(l.positions[n.id]?.x), `${view}/${grouping}/${n.id}`).toBe(true);
          expect(Number.isFinite(l.positions[n.id]?.y)).toBe(true);
        }
      }
    }
  });

  it('puts managers above their reports in the org chart', () => {
    const l = layoutGraph(visibleGraph(model, emptyFilters('org')), 'TB');
    expect(l.positions['e-ceo'].y).toBeLessThan(l.positions['e-cfo'].y);
    expect(l.positions['e-cfo'].y).toBeLessThan(l.positions['e-acct'].y);
  });

  it('runs process steps left to right in order', () => {
    const l = layoutGraph(visibleGraph(model, { ...emptyFilters('process'), workflowId: 'wf-refund' }), 'LR');
    expect(l.positions['ev-refund'].x).toBeLessThan(l.positions['tk-triage'].x);
    expect(l.positions['tk-triage'].x).toBeLessThan(l.positions['dc-amount'].x);
  });

  it('group boxes contain all their members', () => {
    const g = visibleGraph(model, emptyFilters('all'));
    const l = layoutGraph(g, 'LR', 'department');
    for (const box of l.groups) {
      for (const n of g.nodes.filter((x) => x.departmentId === box.key)) {
        const p = l.positions[n.id];
        const s = nodeSize(n.kind);
        expect(p.x).toBeGreaterThanOrEqual(box.x);
        expect(p.y).toBeGreaterThanOrEqual(box.y);
        expect(p.x + s.width).toBeLessThanOrEqual(box.x + box.width);
        expect(p.y + s.height).toBeLessThanOrEqual(box.y + box.height);
      }
    }
  });
});

describe('group layout', () => {
  it('department boxes do not overlap each other', () => {
    for (const view of ['all', 'systems', 'org'] as MapView[]) {
      const l = layoutGraph(visibleGraph(model, emptyFilters(view)), directionFor(view), 'department');
      for (const a of l.groups)
        for (const b of l.groups) {
          if (a.id >= b.id) continue;
          const overlap = a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
          expect(overlap, `${view}: ${a.key} / ${b.key}`).toBe(false);
        }
    }
  });
});

describe('arrangements', () => {
  it('lays out every item in every arrangement', () => {
    const g = visibleGraph(model, emptyFilters('all'));
    for (const [name, a] of Object.entries(ARRANGEMENTS)) {
      const l = layoutGraph(g, a.direction ?? 'LR', a.grouping, a.tree);
      for (const n of g.nodes) expect(Number.isFinite(l.positions[n.id]?.x), `${name}/${n.id}`).toBe(true);
    }
  });

  it('the hierarchy puts departments above what sits in them', () => {
    const g = visibleGraph(model, emptyFilters('all'));
    const l = layoutGraph(g, 'TB', 'none', true);
    for (const n of g.nodes.filter((x) => x.departmentId && !x.ownerId && !x.workflowId && g.nodes.some((d) => d.id === x.departmentId)))
      expect(l.positions[n.departmentId!].y, n.id).toBeLessThan(l.positions[n.id].y);
  });

  it('packs items with no links into a grid, not one long row', () => {
    const nodes = Array.from({ length: 20 }, (_, i) => ({ ...model.nodes[0], id: `loose-${i}`, kind: 'application' as const }));
    const l = layoutGraph({ nodes, edges: [] }, 'LR');
    const rows = new Set(nodes.map((n) => l.positions[n.id].y));
    expect(rows.size).toBeGreaterThan(2);
  });

  it('no two items overlap', () => {
    const g = visibleGraph(model, emptyFilters('all'));
    for (const [name, a] of Object.entries(ARRANGEMENTS)) {
      const l = layoutGraph(g, a.direction ?? 'LR', a.grouping, a.tree);
      const boxes = g.nodes.map((n) => ({ id: n.id, ...l.positions[n.id], ...nodeSize(n.kind) }));
      for (const p of boxes)
        for (const q of boxes) {
          if (p.id >= q.id) continue;
          const overlap = p.x < q.x + q.width - 1 && q.x < p.x + p.width - 1 && p.y < q.y + q.height - 1 && q.y < p.y + p.height - 1;
          expect(overlap, `${name}: ${p.id} / ${q.id}`).toBe(false);
        }
    }
  });
});
