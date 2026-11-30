import { describe, expect, it } from 'vitest';
import { DEMO_COMPANY } from '../data/demoCompany';
import { validateModel } from './companyModel';
import {
  addEdgeOp,
  addNodeOp,
  applyOps,
  changedFields,
  createEdge,
  createNode,
  deleteNodeOps,
  describeOps,
  emptyModel,
  historyOf,
  makeChangeSet,
  revertChangeSet,
  revertConflicts,
  updateNodeOp,
  verifyOps,
} from './modelChanges';
import { reviewToOps, toReview, type Extraction } from './extraction';

const me = { uid: 'u1', name: 'Alice' };
const base = { ...DEMO_COMPANY, demo: false };
const commit = (m: typeof base, cs: ReturnType<typeof makeChangeSet>) => ({ ...applyOps(m, cs.ops), version: cs.version });

describe('change sets', () => {
  it('adds a node typed in by a person as confirmed, with default permissions', () => {
    const n = createNode({ kind: 'application', name: ' Payroll ', description: 'Pays people' }, me);
    expect(n.name).toBe('Payroll');
    expect(n.verification).toBe('confirmed');
    expect(n.confirmedBy).toBe('Alice');
    expect(n.permissions.edit).toContain('developer');
    const cs = makeChangeSet(base, [addNodeOp(n)], 'Add payroll', me);
    expect(cs.version).toBe(base.version + 1);
    expect(commit(base, cs).nodes.some((x) => x.id === n.id)).toBe(true);
  });

  it('a department belongs to itself', () => {
    const d = createNode({ kind: 'department', name: 'Legal', description: 'x' }, me);
    expect(d.departmentId).toBe(d.id);
  });

  it('refuses changes that would leave dangling links or duplicates', () => {
    const edge = createEdge({ source: 'e-ceo', target: 'nope', kind: 'reporting' }, me);
    expect(() => makeChangeSet(base, [addEdgeOp(edge)], 'x', me)).toThrow(/missing/);
    const dup = createEdge({ source: 'e-cfo', target: 'd-fin', kind: 'reporting' }, me);
    expect(() => makeChangeSet(base, [addEdgeOp(dup)], 'x', me)).toThrow(/already linked/);
    expect(() => makeChangeSet(base, [], 'x', me)).toThrow(/Nothing changed/);
  });

  it('deleting a node removes its links and clears references to it', () => {
    const ops = deleteNodeOps(base, 'e-hos');
    const next = applyOps(base, ops);
    expect(validateModel(next)).toEqual([]);
    expect(next.edges.some((e) => e.source === 'e-hos' || e.target === 'e-hos')).toBe(false);
    expect(next.nodes.find((n) => n.id === 'd-support')!.ownerId).toBeUndefined();
    expect(describeOps(ops)).toMatch(/Deleted/);
  });

  it('deleting a system also takes it out of agents’ scopes', () => {
    const next = applyOps(base, deleteNodeOps(base, 'api-billing'));
    expect(next.nodes.find((n) => n.id === 'a-triage')!.agent!.scopes.some((s) => s.systemId === 'api-billing')).toBe(false);
    expect(validateModel(next)).toEqual([]);
  });

  it('reverting a change set restores the model exactly', () => {
    const cs = makeChangeSet(base, deleteNodeOps(base, 'e-hos'), 'remove', me);
    const after = commit(base, cs);
    const undo = revertChangeSet(after, cs, me);
    expect(undo.reverts).toBe(cs.id);
    const restored = commit(after, undo);
    const key = (m: typeof base) => JSON.stringify([[...m.nodes].sort((a, b) => a.id.localeCompare(b.id)).map((n) => n.id + n.ownerId), [...m.edges].map((e) => e.id).sort()]);
    expect(key(restored)).toBe(key(base));
    expect(validateModel(restored)).toEqual([]);
  });

  it('warns before undoing a change that someone has since built on', () => {
    const cs = makeChangeSet(base, [updateNodeOp(base, 's-crm', { description: 'one' })], 'a', me);
    let m = commit(base, cs);
    expect(revertConflicts(m, cs)).toEqual([]);
    m = commit(m, makeChangeSet(m, [updateNodeOp(m, 's-crm', { description: 'two' })], 'b', me));
    expect(revertConflicts(m, cs)[0]).toMatch(/changed since/);
  });

  it('confirming records who did it; history lists changes to one item', () => {
    const cs = makeChangeSet(base, verifyOps(base, ['i-helpdesk-crm', 'inferred-nothing'], 'confirmed', me), 'confirm', me);
    const n = cs.ops[0].after as (typeof base.nodes)[number];
    expect(n.verification).toBe('confirmed');
    expect(n.confirmedBy).toBe('Alice');
    expect(changedFields(cs.ops[0])).toEqual(expect.arrayContaining(['verification', 'confirmedBy']));
    expect(historyOf([cs], 'i-helpdesk-crm')).toHaveLength(1);
    expect(historyOf([cs], 'e-ceo')).toHaveLength(0);
  });
});

describe('document extraction review', () => {
  const x: Extraction = {
    summary: 'A refund policy',
    entities: [
      { ref: 'e1', kind: 'department', name: 'Legal', description: 'Legal team', department: '', workflow: '', evidence: 'Legal', confidence: 0.95 },
      { ref: 'e2', kind: 'employee', name: 'Sam Lee', description: 'Counsel', department: 'Legal', workflow: '', evidence: 'Sam Lee, counsel', confidence: 0.9 },
      { ref: 'e3', kind: 'application', name: 'deskly helpdesk', description: 'Helpdesk', department: '', workflow: '', evidence: 'Deskly', confidence: 0.9 },
      { ref: 'e4', kind: 'kpi', name: 'Guess', description: 'unclear', department: '', workflow: '', evidence: '', confidence: 0.3 },
      { ref: 'e5', kind: 'bogus' as never, name: 'Bad kind', description: '', department: '', workflow: '', evidence: '', confidence: 1 },
    ],
    relationships: [
      { from: 'e2', to: 'e1', kind: 'reporting', label: 'member of', data: [], evidence: 'in Legal', confidence: 0.9 },
      { from: 'e2', to: 'e3', kind: 'access', label: '', data: [], evidence: 'uses Deskly', confidence: 0.8 },
      { from: 'e2', to: 'Amara Osei', kind: 'reporting', label: 'reports to', data: [], evidence: 'reports to the CEO', confidence: 0.7 },
      { from: 'e4', to: 'e1', kind: 'data', label: '', data: [], evidence: '', confidence: 0.3 },
      { from: 'e2', to: 'nobody', kind: 'task', label: '', data: [], evidence: '', confidence: 0.9 },
    ],
  };

  it('drops bad kinds, matches what is already on the map and leaves low-confidence items unticked', () => {
    const r = toReview(base, x);
    expect(r.entities.map((e) => e.ref)).toEqual(['e1', 'e2', 'e3', 'e4']);
    expect(r.entities.find((e) => e.ref === 'e3')!.existingId).toBe('s-helpdesk');
    expect(r.entities.find((e) => e.ref === 'e3')!.include).toBe(false);
    expect(r.entities.find((e) => e.ref === 'e4')!.include).toBe(false);
  });

  it('adds accepted items as inferred with their document, evidence and confidence, linked to each other and the map', () => {
    const r = toReview(base, x);
    const ops = reviewToOps(base, r.entities, r.links, 'Policy.pdf', me);
    const next = applyOps(base, ops);
    expect(validateModel(next)).toEqual([]);
    const sam = next.nodes.find((n) => n.name === 'Sam Lee')!;
    const legal = next.nodes.find((n) => n.name === 'Legal')!;
    expect(sam.verification).toBe('inferred');
    expect(sam.source).toMatchObject({ kind: 'document', label: 'Policy.pdf', confidence: 0.9, evidence: 'Sam Lee, counsel' });
    expect(sam.departmentId).toBe(legal.id);
    const samEdges = next.edges.filter((e) => e.source === sam.id);
    expect(samEdges.map((e) => e.target).sort()).toEqual([legal.id, 'e-ceo', 's-helpdesk'].sort());
    expect(samEdges.every((e) => e.verification === 'inferred')).toBe(true);
    // The unticked KPI and its link, and the link to nothing, are left out
    expect(next.nodes.some((n) => n.name === 'Guess')).toBe(false);
    expect(ops).toHaveLength(2 + 3);
  });

  it('works on an empty map too', () => {
    const empty = emptyModel('c', 'C');
    const r = toReview(empty, x);
    const next = applyOps(empty, reviewToOps(empty, r.entities, r.links, 'p.pdf', me));
    expect(validateModel(next)).toEqual([]);
    expect(next.nodes.map((n) => n.name).sort()).toEqual(['Legal', 'Sam Lee', 'deskly helpdesk']);
  });
});

describe('describing changes', () => {
  it('names a single item and counts its links', () => {
    expect(describeOps(deleteNodeOps(base, 'a-recon'))).toBe('Deleted ai agent "Reconciliation Agent" and 4 links');
    const e = createEdge({ source: 'e-ceo', target: 's-crm', kind: 'access' }, me);
    expect(describeOps([addEdgeOp(e)])).toBe('Added system access link');
    expect(describeOps([updateNodeOp(base, 's-crm', { description: 'x' })])).toBe('Changed application "Pipeline CRM"');
  });
});
