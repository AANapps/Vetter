import { describe, expect, it } from 'vitest';
import type { Project } from '../types';
import { boardNodeId, boardSyncOps, groupNodeId, takenOffMap } from './boardsOnMap';
import { addNodeOp, applyOps, createNode, deleteNodeOps, emptyModel } from './modelChanges';
import { suggestAgentFit, likeness } from './fitToMap';
import { AGENT_LIBRARY } from '../data/agentLibrary';

const actor = { uid: 'u', name: 'Tester' };
const board = (o: Partial<Project> = {}): Project => ({ id: 'b1', businessId: 'c', name: 'Sales pipeline', groups: [{ id: 'g1', name: 'New', colour: 0 }, { id: 'g2', name: 'Won', colour: 1 }], createdAt: '', ...o });
const withSales = () => applyOps(emptyModel('c', 'Co'), [addNodeOp(createNode({ kind: 'department', name: 'Sales & Marketing', description: '' }, actor, undefined, 'd-sales'))]);

describe('boards on the company map', () => {
  it('adds each board with its groups, in the department its name fits, and is then in step', () => {
    const m0 = withSales();
    const m = applyOps(m0, boardSyncOps(m0, [board()], actor));
    expect(m.nodes.find((n) => n.id === boardNodeId('b1'))?.departmentId).toBe('d-sales');
    expect(m.nodes.filter((n) => n.kind === 'group').map((n) => n.name)).toEqual(['New', 'Won']);
    expect(m.edges.some((e) => e.source === boardNodeId('b1') && e.target === groupNodeId('b1', 'g2'))).toBe(true);
    expect(boardSyncOps(m, [board()], actor)).toEqual([]);
  });
  it('follows renames and removals, and leaves boards and groups taken off the map off it', () => {
    const m0 = withSales();
    const m = applyOps(m0, boardSyncOps(m0, [board()], actor));
    const renamed = applyOps(m, boardSyncOps(m, [board({ name: 'Pipeline', groups: [{ id: 'g1', name: 'New leads', colour: 0 }] })], actor));
    expect(renamed.nodes.find((n) => n.id === boardNodeId('b1'))?.name).toBe('Pipeline');
    expect(renamed.nodes.filter((n) => n.kind === 'group').map((n) => n.name)).toEqual(['New leads']);
    const off = applyOps(m, boardSyncOps(m, [board({ onMap: false })], actor));
    expect(off.nodes.some((n) => n.kind === 'board' || n.kind === 'group')).toBe(false);
    const ops = deleteNodeOps(m, groupNodeId('b1', 'g1'));
    expect(takenOffMap(ops)).toEqual([{ boardId: 'b1', groupId: 'g1' }]);
    const after = applyOps(m, ops);
    expect(boardSyncOps(after, [board({ offMapGroups: ['g1'] })], actor)).toEqual([]);
  });
});

describe('fitting new work to the company', () => {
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
