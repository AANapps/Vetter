/**
 * The simple agent builder (user, 2026-12-05: "simple like make.com"): an agent is what starts it, the agent itself
 * (name and what it does), the apps it uses (each read-only or allowed to change things) and who it hands over to.
 * Read off the Company Map and written back as ordinary map changes, so the agent stays on the map with its links.
 */
import { nodeById, type CompanyModel } from './companyModel';
import { addEdgeOp, addNodeOp, applyOps, createEdge, createNode, deleteEdgeOp, updateNodeOp, type Actor, type ChangeOp } from './modelChanges';
import { SYSTEM_KINDS } from './fitToMap';
import { BLANK_AGENT } from './workflowLanes';

export interface AgentApp {
  key: string;
  name: string;
  access: 'read' | 'write';
}

export interface AgentDraft {
  id?: string;
  name: string;
  does: string;
  trigger: string;
  apps: AgentApp[];
  // A person or role node id
  handover?: string;
}

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
export const appKey = () => Math.random().toString(36).slice(2, 9);

export const blankAgent = (): AgentDraft => ({ name: 'New agent', does: '', trigger: '', apps: [] });

export function agentFromModel(m: CompanyModel, id: string): AgentDraft | null {
  const a = nodeById(m, id);
  if (!a || a.kind !== 'agent') return null;
  const apps = new Map<string, AgentApp>();
  for (const s of a.agent?.scopes ?? []) {
    const sys = nodeById(m, s.systemId);
    if (sys) apps.set(sys.id, { key: sys.id, name: sys.name, access: s.access });
  }
  for (const e of m.edges.filter((e) => e.kind === 'access' && e.source === id)) {
    const sys = nodeById(m, e.target);
    if (sys && !apps.has(sys.id)) apps.set(sys.id, { key: sys.id, name: sys.name, access: e.access === 'read' ? 'read' : 'write' });
  }
  const handover = a.agent?.escalatesTo ?? m.edges.find((e) => e.kind === 'reporting' && e.source === id)?.target;
  return { id, name: a.name, does: a.agent?.instructions || a.agent?.purpose || a.description, trigger: a.agent?.triggers.find((t) => !nodeById(m, t)) ?? nodeById(m, a.agent?.triggers[0])?.name ?? '', apps: [...apps.values()], ...(handover && { handover }) };
}

export function agentToOps(model: CompanyModel, d: AgentDraft, actor: Actor): { ops: ChangeOp[]; agentId: string } {
  const ops: ChangeOp[] = [];
  let m = model;
  const push = (more: ChangeOp[]) => {
    ops.push(...more);
    m = applyOps(m, more);
  };
  const name = d.name.trim() || 'AI agent';
  const purpose = d.does.trim().split(/(?<=[.!?])\s/)[0] || name;

  // The apps, reused by name or added
  const systems = d.apps
    .filter((a) => a.name.trim())
    .map((a) => {
      let sys = m.nodes.find((x) => SYSTEM_KINDS.has(x.kind) && same(x.name, a.name));
      if (!sys) {
        sys = createNode({ kind: 'application', name: a.name.trim(), description: `${a.name.trim()} (added with the "${name}" agent)` }, actor);
        push([addNodeOp(sys)]);
      }
      return { sys, access: a.access };
    });
  const scopes = systems.map(({ sys, access }) => ({ systemId: sys.id, access, detail: '' }));

  let agent = d.id ? nodeById(m, d.id) : undefined;
  if (!agent) {
    agent = createNode({ kind: 'agent', name, description: purpose, status: 'planned', agent: { ...BLANK_AGENT(purpose, d.trigger.trim() ? [d.trigger.trim()] : []), instructions: d.does.trim(), scopes, ...(d.handover && { escalatesTo: d.handover }) } }, actor);
    push([addNodeOp(agent)]);
  } else {
    const profile = agent.agent ?? BLANK_AGENT(purpose, []);
    push([
      updateNodeOp(m, agent.id, {
        name,
        description: purpose,
        agent: { ...profile, purpose, instructions: d.does.trim(), triggers: d.trigger.trim() ? [d.trigger.trim()] : [], scopes: scopes.map((s) => ({ ...s, detail: profile.scopes.find((x) => x.systemId === s.systemId)?.detail ?? '' })), escalatesTo: d.handover },
      }),
    ]);
  }
  const id = agent.id;

  // Its access links match its apps
  const want = new Map(systems.map(({ sys, access }) => [sys.id, access]));
  for (const e of m.edges.filter((e) => e.kind === 'access' && e.source === id)) {
    const acc = want.get(e.target);
    if (!acc || (acc === 'read') !== (e.access === 'read')) push([deleteEdgeOp(m, e.id)]);
  }
  for (const [sysId, access] of want) {
    if (!m.edges.some((e) => e.kind === 'access' && e.source === id && e.target === sysId)) push([addEdgeOp(createEdge({ source: id, target: sysId, kind: 'access', access, label: access === 'write' ? 'writes' : 'reads' }, actor))]);
  }
  // And who it hands over to
  for (const e of m.edges.filter((e) => e.kind === 'reporting' && e.source === id && e.target !== d.handover)) push([deleteEdgeOp(m, e.id)]);
  if (d.handover && nodeById(m, d.handover) && !m.edges.some((e) => e.kind === 'reporting' && e.source === id && e.target === d.handover)) push([addEdgeOp(createEdge({ source: id, target: d.handover, kind: 'reporting', label: 'hands over to' }, actor))]);
  return { ops, agentId: id };
}
