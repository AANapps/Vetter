/**
 * Project manager boards on the Company Map (user, 2026-12-03): the map is the central point, so every board and its
 * groups are on it, synced automatically. A new board is placed in the department its name fits best (changeable on
 * the map); renames follow the board; a board deleted in Project manager leaves the map. Deleting a board or group
 * from the map takes it off the map only: the board keeps working and is marked (Project.onMap / offMapGroups) so the
 * sync doesn't bring it back; "Show on company map" on the board does. Boards and groups count as tools, so agents
 * and automation steps can use them, which shows as links on the map.
 */
import type { Project } from '../types';
import type { CompanyModel, CompanyNode } from './companyModel';
import { addEdgeOp, addNodeOp, applyOps, createEdge, createNode, deleteNodeOps, updateNodeOp, type Actor, type ChangeOp } from './modelChanges';
import { closest, departmentsOf } from './fitToMap';

export const boardNodeId = (boardId: string) => `bd-${boardId}`;
export const groupNodeId = (boardId: string, groupId: string) => `gp-${boardId}-${groupId}`;

// What a CRM board belongs to when its name doesn't say
const KIND_DEPT: Partial<Record<NonNullable<Project['kind']>, string>> = { leads: 'Sales', contacts: 'Sales', accounts: 'Sales', deals: 'Sales' };

export function suggestBoardDepartment(model: CompanyModel, board: Project): string | undefined {
  const depts = departmentsOf(model);
  return (closest(board.name, depts) ?? (board.kind && KIND_DEPT[board.kind] ? closest(KIND_DEPT[board.kind]!, depts) : undefined))?.id;
}

export function boardSyncOps(model: CompanyModel, boards: Project[], actor: Actor): ChangeOp[] {
  const ops: ChangeOp[] = [];
  let m = model;
  const push = (more: ChangeOp[]) => {
    ops.push(...more);
    m = applyOps(m, more);
  };
  const node = (id: string) => m.nodes.find((n) => n.id === id);
  const live = new Map(boards.filter((b) => b.onMap !== false).map((b) => [b.id, b]));

  // Off the map: boards deleted in Project manager or taken off the map, and their groups
  for (const n of model.nodes) {
    const bid = n.metadata.BoardId;
    if (!bid || (n.kind !== 'board' && n.kind !== 'group')) continue;
    const b = live.get(bid);
    const gone = !b || (n.kind === 'group' && (!b.groups.some((g) => g.id === n.metadata.GroupId) || (b.offMapGroups ?? []).includes(n.metadata.GroupId)));
    if (gone && node(n.id)) push(deleteNodeOps(m, n.id));
  }

  for (const b of live.values()) {
    const id = boardNodeId(b.id);
    let bn: CompanyNode | undefined = node(id);
    const about = b.description?.trim() || `A ${b.kind === 'records' ? 'records' : b.kind && b.kind !== 'project' ? `CRM ${b.kind}` : 'work'} board in Project manager, with ${b.groups.length} group${b.groups.length === 1 ? '' : 's'}.`;
    if (!bn) {
      bn = createNode({ kind: 'board', name: b.name, description: about, departmentId: suggestBoardDepartment(m, b), status: 'active', metadata: { BoardId: b.id, Source: 'Project manager' } }, actor, undefined, id);
      push([addNodeOp(bn)]);
    } else if (bn.name !== b.name) {
      push([updateNodeOp(m, id, { name: b.name })]);
      bn = node(id)!;
    }
    for (const g of b.groups) {
      if ((b.offMapGroups ?? []).includes(g.id)) continue;
      const gid = groupNodeId(b.id, g.id);
      const gn = node(gid);
      if (!gn) {
        push([
          addNodeOp(createNode({ kind: 'group', name: g.name, description: `A group on the ${b.name} board.`, departmentId: bn.departmentId, status: 'active', metadata: { BoardId: b.id, GroupId: g.id, Board: b.name, Source: 'Project manager' } }, actor, undefined, gid)),
          addEdgeOp(createEdge({ source: id, target: gid, kind: 'data', label: 'group' }, actor)),
        ]);
      } else if (gn.name !== g.name || gn.metadata.Board !== b.name) {
        push([updateNodeOp(m, gid, { name: g.name, metadata: { ...gn.metadata, Board: b.name } })]);
      }
    }
  }
  return ops;
}

// Boards and groups someone deleted from the map in this change, to mark them off the map in Project manager
export function takenOffMap(ops: ChangeOp[]): { boardId: string; groupId?: string }[] {
  return ops
    .filter((o) => o.target === 'node' && o.before && !o.after)
    .map((o) => o.before as CompanyNode)
    .filter((n) => (n.kind === 'board' || n.kind === 'group') && n.metadata.BoardId)
    .map((n) => (n.kind === 'board' ? { boardId: n.metadata.BoardId } : { boardId: n.metadata.BoardId, groupId: n.metadata.GroupId }));
}
