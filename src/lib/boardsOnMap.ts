/**
 * The company's work on the Company Map (user, 2026-12-03): the map is the central point, so it stays in step with
 * Project manager and the team.
 *
 * Boards: every board is on the map, placed in the department its name fits best (changeable on the map); renames
 * follow the board; a board deleted in Project manager leaves the map. Deleting a board from the map takes it off the
 * map only: the board keeps working and is marked (Project.onMap = false) so the sync doesn't bring it back; "Show on
 * company map" on the board does. Boards count as tools, so agents and automation steps can use them. Board groups
 * are not on the map (user: clutter).
 *
 * People: each person on the team (their account) is one person on the map, linked by metadata.AccountUid: matched
 * to a person already there by name, or added. Someone who owns tasks on a board is linked to it ("works on").
 */
import type { Project } from '../types';
import type { CompanyEdge, CompanyModel, CompanyNode } from './companyModel';
import { addEdgeOp, addNodeOp, applyOps, createEdge, createNode, deleteEdgeOp, deleteNodeOps, updateNodeOp, type Actor, type ChangeOp } from './modelChanges';
import { closest, departmentsOf } from './fitToMap';

export const boardNodeId = (boardId: string) => `bd-${boardId}`;
export const memberNodeId = (uid: string) => `e-acct-${uid}`;
export interface Member {
  uid: string;
  name: string;
  // Their sign-in address: links them to a person on the map invited from the Team page (metadata.InviteEmail)
  email?: string;
}
const WORKS_ON = 'works on';

// What a CRM board belongs to when its name doesn't say
const KIND_DEPT: Partial<Record<NonNullable<Project['kind']>, string>> = { leads: 'Sales', contacts: 'Sales', accounts: 'Sales', deals: 'Sales' };

export function suggestBoardDepartment(model: CompanyModel, board: Project): string | undefined {
  const depts = departmentsOf(model);
  return (closest(board.name, depts) ?? (board.kind && KIND_DEPT[board.kind] ? closest(KIND_DEPT[board.kind]!, depts) : undefined))?.id;
}

const same = (a: string, b: string) => a.trim().toLowerCase().replace(/\s+/g, ' ') === b.trim().toLowerCase().replace(/\s+/g, ' ');

/**
 * Everything needed to bring the map in step: boards (owners = the account uids owning tasks on each board) and,
 * when given, the team's members. Returns [] when already in step.
 */
export function workSyncOps(model: CompanyModel, boards: Project[], actor: Actor, members?: Member[], owners: Record<string, string[]> = {}): ChangeOp[] {
  const ops: ChangeOp[] = [];
  let m = model;
  const push = (more: ChangeOp[]) => {
    ops.push(...more);
    m = applyOps(m, more);
  };
  const node = (id: string) => m.nodes.find((n) => n.id === id);
  const live = new Map(boards.filter((b) => b.onMap !== false).map((b) => [b.id, b]));

  // Boards deleted in Project manager or taken off the map leave it
  for (const n of model.nodes) if (n.kind === 'board' && n.metadata.BoardId && !live.has(n.metadata.BoardId) && node(n.id)) push(deleteNodeOps(m, n.id));

  for (const b of live.values()) {
    const id = boardNodeId(b.id);
    const bn = node(id);
    const about = b.description?.trim() || `A ${b.kind === 'records' ? 'records' : b.kind && b.kind !== 'project' ? `CRM ${b.kind}` : 'work'} board in Project manager.`;
    if (!bn) push([addNodeOp(createNode({ kind: 'board', name: b.name, description: about, departmentId: suggestBoardDepartment(m, b), status: 'active', metadata: { BoardId: b.id, Source: 'Project manager' } }, actor, undefined, id))]);
    else if (bn.name !== b.name) push([updateNodeOp(m, id, { name: b.name })]);
  }

  if (!members) return ops;

  // Each team member is one person on the map
  const personOf: Record<string, string> = {};
  for (const mb of members) {
    const linked = m.nodes.find((n) => n.kind === 'employee' && n.metadata.AccountUid === mb.uid);
    if (linked) {
      personOf[mb.uid] = linked.id;
      continue;
    }
    // A person on the map invited by address, then one with the same name
    const byInvite = mb.email ? m.nodes.find((n) => n.kind === 'employee' && !n.metadata.AccountUid && n.metadata.InviteEmail && same(n.metadata.InviteEmail, mb.email!)) : undefined;
    const byName = byInvite ?? m.nodes.find((n) => n.kind === 'employee' && !n.metadata.AccountUid && same(n.name, mb.name));
    if (byName) {
      const rest = { ...byName.metadata };
      delete rest.InviteEmail;
      push([updateNodeOp(m, byName.id, { metadata: { ...rest, AccountUid: mb.uid } })]);
      personOf[mb.uid] = byName.id;
    } else {
      const p = createNode({ kind: 'employee', name: mb.name, description: `${mb.name}, on the team in Corprax. Give them a department and job on the map.`, status: 'active', metadata: { AccountUid: mb.uid, Source: 'Team' } }, actor, undefined, memberNodeId(mb.uid));
      push([addNodeOp(p)]);
      personOf[mb.uid] = p.id;
    }
  }
  // Someone who has left the team stays on the map as a person, without the account link
  const uids = new Set(members.map((x) => x.uid));
  for (const n of m.nodes.filter((x) => x.kind === 'employee' && x.metadata.AccountUid && !uids.has(x.metadata.AccountUid))) {
    const rest = { ...n.metadata };
    delete rest.AccountUid;
    push([updateNodeOp(m, n.id, { metadata: rest })]);
  }

  // Who works on each board: the owners of its tasks
  const want = new Set<string>();
  for (const b of live.values()) for (const uid of owners[b.id] ?? []) if (personOf[uid]) want.add(`${personOf[uid]}|${boardNodeId(b.id)}`);
  const have = (e: CompanyEdge) => e.kind === 'task' && e.label === WORKS_ON && node(e.target)?.kind === 'board';
  for (const e of m.edges.filter(have)) if (!want.has(`${e.source}|${e.target}`)) push([deleteEdgeOp(m, e.id)]);
  for (const key of want) {
    const [source, target] = key.split('|');
    if (!m.edges.some((e) => have(e) && e.source === source && e.target === target)) push([addEdgeOp(createEdge({ source, target, kind: 'task', label: WORKS_ON }, actor))]);
  }
  return ops;
}

// Boards someone deleted from the map in this change, to mark them off the map in Project manager
export function takenOffMap(ops: ChangeOp[]): string[] {
  return ops
    .filter((o) => o.target === 'node' && o.before && !o.after)
    .map((o) => o.before as CompanyNode)
    .filter((n) => n.kind === 'board' && n.metadata.BoardId)
    .map((n) => n.metadata.BoardId);
}
