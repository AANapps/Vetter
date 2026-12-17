import { describe, expect, it } from 'vitest';
import type { Project } from '../types';
import { boardNodeId, memberNodeId, takenOffMap, workSyncOps } from './boardsOnMap';
import { addNodeOp, applyOps, createNode, deleteNodeOps, emptyModel } from './modelChanges';
import { suggestAgentFit, likeness } from './fitToMap';
import { AGENT_LIBRARY } from '../data/agentLibrary';

const actor = { uid: 'u', name: 'Tester' };
const board = (o: Partial<Project> = {}): Project => ({ id: 'b1', businessId: 'c', name: 'Sales pipeline', groups: [{ id: 'g1', name: 'New', colour: 0 }], createdAt: '', ...o });
const withSales = () => applyOps(emptyModel('c', 'Co'), [addNodeOp(createNode({ kind: 'department', name: 'Sales & Marketing', description: '' }, actor, undefined, 'd-sales'))]);

describe('boards and the team on the company map', () => {
  it('adds each board, in the department its name fits, and is then in step', () => {
    const m0 = withSales();
    const m = applyOps(m0, workSyncOps(m0, [board()], actor));
    expect(m.nodes.find((n) => n.id === boardNodeId('b1'))?.departmentId).toBe('d-sales');
    expect(m.nodes.filter((n) => n.kind === 'board')).toHaveLength(1);
    expect(workSyncOps(m, [board()], actor)).toEqual([]);
  });
  it('follows renames and removals, and leaves boards taken off the map off it', () => {
    const m0 = withSales();
    const m = applyOps(m0, workSyncOps(m0, [board()], actor));
    expect(applyOps(m, workSyncOps(m, [board({ name: 'Pipeline' })], actor)).nodes.find((n) => n.id === boardNodeId('b1'))?.name).toBe('Pipeline');
    expect(applyOps(m, workSyncOps(m, [board({ onMap: false })], actor)).nodes.some((n) => n.kind === 'board')).toBe(false);
    expect(applyOps(m, workSyncOps(m, [], actor)).nodes.some((n) => n.kind === 'board')).toBe(false);
    expect(takenOffMap(deleteNodeOps(m, boardNodeId('b1')))).toEqual(['b1']);
  });
  it('makes each team account one person, matched by name, and links them to the boards they own tasks on', () => {
    const m0 = applyOps(withSales(), [addNodeOp(createNode({ kind: 'employee', name: 'Jo  Patel', description: '' }, actor, undefined, 'e-jo'))]);
    const members = [{ uid: 'u-jo', name: 'Jo Patel' }, { uid: 'u-sam', name: 'Sam Lee' }];
    const m = applyOps(m0, workSyncOps(m0, [board()], actor, members, { b1: ['u-jo', 'u-sam'] }));
    expect(m.nodes.find((n) => n.id === 'e-jo')?.metadata.AccountUid).toBe('u-jo');
    expect(m.nodes.find((n) => n.id === memberNodeId('u-sam'))?.name).toBe('Sam Lee');
    expect(m.edges.filter((e) => e.target === boardNodeId('b1') && e.label === 'works on').map((e) => e.source).sort()).toEqual(['e-acct-u-sam', 'e-jo']);
    expect(workSyncOps(m, [board()], actor, members, { b1: ['u-jo', 'u-sam'] })).toEqual([]);
    // Sam leaves the team and Jo's tasks move off the board
    const after = applyOps(m, workSyncOps(m, [board()], actor, [members[0]], { b1: [] }));
    expect(after.nodes.find((n) => n.id === memberNodeId('u-sam'))?.metadata.AccountUid).toBeUndefined();
    expect(after.edges.some((e) => e.label === 'works on')).toBe(false);
  });
});

describe('fitting new work to the company', () => {
  it('links someone invited from the map by their address, keeping their department', () => {
    const m0 = applyOps(withSales(), [addNodeOp(createNode({ kind: 'employee', name: 'Priya S', description: '', departmentId: 'd-sales', metadata: { InviteEmail: 'priya@x.com' } }, actor, undefined, 'e-priya'))]);
    const m = applyOps(m0, workSyncOps(m0, [], actor, [{ uid: 'u-priya', name: 'Priya Shah', email: 'Priya@x.com' }]));
    const p = m.nodes.find((n) => n.id === 'e-priya')!;
    expect(p.metadata.AccountUid).toBe('u-priya');
    expect(p.metadata.InviteEmail).toBeUndefined();
    expect(p.departmentId).toBe('d-sales');
    expect(m.nodes.filter((n) => n.kind === 'employee')).toHaveLength(1);
  });
  it('finds departments, people and tools by meaning, not only exact name', () => {
    expect(likeness('Support', 'Customer Service')).toBeGreaterThanOrEqual(0.5);
    expect(likeness('Finance', 'Engineering')).toBe(0);
    const m = applyOps(emptyModel('c', 'Co'), [
      addNodeOp(createNode({ kind: 'department', name: 'Finance & Accounts', description: '' }, actor, undefined, 'd-fin')),
      addNodeOp(createNode({ kind: 'employee', name: 'Ana Ruiz', description: '', departmentId: 'd-fin' }, actor, undefined, 'e-ana')),
      addNodeOp(createNode({ kind: 'application', name: 'Xero', description: '' }, actor, undefined, 's-xero')),
    ]);
    const fit = suggestAgentFit(m, AGENT_LIBRARY.find((a) => a.id === 'ag-invoices')!);
    expect(fit.departments.Finance).toBe('d-fin');
    expect(fit.people.escalate).toBe('e-ana');
    expect(fit.tools).toEqual({ Xero: 's-xero', Outlook: '' });
  });
});
