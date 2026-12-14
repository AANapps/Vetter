/**
 * The simple agent builder (user, 2026-12-05: "simple like make.com"): an agent is what starts it, the agent itself
 * (name and what it does), the apps it uses (each read-only or allowed to change things) and who it hands over to.
 * Read off the Company Map and written back as ordinary map changes, so the agent stays on the map with its links.
 */
import { nodeById, type CompanyModel } from './companyModel';
import { addEdgeOp, addNodeOp, applyOps, createEdge, createNode, deleteEdgeOp, updateEdgeOp, updateNodeOp, type Actor, type ChangeOp } from './modelChanges';
import { SYSTEM_KINDS } from './fitToMap';
import { BLANK_AGENT } from './workflowLanes';
import { appById, appForTool, moduleOf } from './appCatalog';

export interface AgentApp {
  key: string;
  name: string;
  access: 'read' | 'write';
  // make.com style: the catalog app and the modules the agent may use in it (src/lib/appCatalog.ts)
  app?: string;
  actions?: string[];
}

export interface AgentDraft {
  id?: string;
  name: string;
  does: string;
  trigger: string;
  // The trigger as a module, when picked from the apps
  triggerApp?: string;
  triggerModule?: string;
  triggerValues?: Record<string, string>;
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
    if (sys) apps.set(sys.id, { key: sys.id, name: sys.name, access: s.access, ...withActions(sys.name, s.detail) });
  }
  for (const e of m.edges.filter((e) => e.kind === 'access' && e.source === id)) {
    const sys = nodeById(m, e.target);
    if (sys && !apps.has(sys.id)) apps.set(sys.id, { key: sys.id, name: sys.name, access: e.access === 'read' ? 'read' : 'write', ...withActions(sys.name, '') });
  }
  const handover = a.agent?.escalatesTo ?? m.edges.find((e) => e.kind === 'reporting' && e.source === id)?.target;
  let triggerValues: Record<string, string> | undefined;
  try {
    triggerValues = a.metadata.TriggerFields ? JSON.parse(a.metadata.TriggerFields) : undefined;
  } catch {
    triggerValues = undefined;
  }
  return {
    id,
    name: a.name,
    does: a.agent?.instructions || a.agent?.purpose || a.description,
    trigger: a.agent?.triggers.find((t) => !nodeById(m, t)) ?? nodeById(m, a.agent?.triggers[0])?.name ?? '',
    ...(moduleOf(a.metadata.TriggerApp, a.metadata.TriggerModule) && { triggerApp: a.metadata.TriggerApp, triggerModule: a.metadata.TriggerModule }),
    ...(triggerValues && { triggerValues }),
    apps: [...apps.values()],
    ...(handover && { handover }),
  };
}

// The trigger's text, from its module ("Outlook: Watch emails")
export const triggerText = (d: AgentDraft) => {
  const mod = moduleOf(d.triggerApp, d.triggerModule);
  return mod ? `${appById(d.triggerApp)!.name}: ${mod.label}` : d.trigger;
};

// An app's catalog match and the modules it may use, read from its scope ("May: Send an email; Search emails")
function withActions(name: string, detail: string): Pick<AgentApp, 'app' | 'actions'> {
  const app = appForTool(name);
  if (!app) return {};
  const may = /^May: (.*)$/m.exec(detail)?.[1].split(';').map((x) => x.trim().toLowerCase());
  // Nothing ticked yet (saved before modules): its access stays as it was
  if (!may) return { app: app.id };
  return { app: app.id, actions: app.modules.filter((m) => m.kind !== 'trigger' && may.includes(m.label.toLowerCase())).map((m) => m.id) };
}

// What it may do in an app, as the scope's detail
const mayText = (a: AgentApp) => {
  const labels = (a.actions ?? []).map((id) => moduleOf(a.app, id)?.label).filter(Boolean);
  return labels.length ? `May: ${labels.join('; ')}` : '';
};

// Changing anything in an app means write access; only searches is read
export const accessOf = (a: AgentApp): 'read' | 'write' => (a.app && a.actions ? (a.actions.some((id) => moduleOf(a.app, id)?.kind === 'action') ? 'write' : 'read') : a.access);

export function agentToOps(model: CompanyModel, d: AgentDraft, actor: Actor): { ops: ChangeOp[]; agentId: string } {
  const ops: ChangeOp[] = [];
  let m = model;
  const push = (more: ChangeOp[]) => {
    ops.push(...more);
    m = applyOps(m, more);
  };
  const name = d.name.trim() || 'AI agent';
  const purpose = d.does.trim().replace(/([.!?])\s[\s\S]*$/, '$1') || name;

  // The apps, reused by name or added
  const systems = d.apps
    .filter((a) => a.name.trim())
    .map((a) => {
      let sys = m.nodes.find((x) => SYSTEM_KINDS.has(x.kind) && same(x.name, a.name));
      if (!sys) {
        sys = createNode({ kind: 'application', name: a.name.trim(), description: `${a.name.trim()} (added with the "${name}" agent)` }, actor);
        push([addNodeOp(sys)]);
      }
      // Nothing ticked is said outright, so an earlier list isn't kept in its place
      return { sys, access: accessOf(a), detail: a.actions ? mayText(a) || 'May: none' : mayText(a) };
    });
  const scopes = systems.map(({ sys, access, detail }) => ({ systemId: sys.id, access, detail }));
  const trigger = triggerText(d).trim();
  const triggerMeta = (cur: Record<string, string>) => {
    const meta = { ...cur };
    for (const k of ['TriggerApp', 'TriggerModule', 'TriggerFields']) delete meta[k];
    if (d.triggerApp && d.triggerModule) Object.assign(meta, { TriggerApp: d.triggerApp, TriggerModule: d.triggerModule });
    const vals = Object.fromEntries(Object.entries(d.triggerValues ?? {}).filter(([, v]) => v.trim()));
    if (Object.keys(vals).length) meta.TriggerFields = JSON.stringify(vals);
    return meta;
  };

  let agent = d.id ? nodeById(m, d.id) : undefined;
  if (!agent) {
    agent = createNode({ kind: 'agent', name, description: purpose, status: 'planned', metadata: triggerMeta({}), agent: { ...BLANK_AGENT(purpose, trigger ? [trigger] : []), instructions: d.does.trim(), scopes, ...(d.handover && { escalatesTo: d.handover }) } }, actor);
    push([addNodeOp(agent)]);
  } else {
    const profile = agent.agent ?? BLANK_AGENT(purpose, []);
    push([
      updateNodeOp(m, agent.id, {
        name,
        description: purpose,
        metadata: triggerMeta(agent.metadata),
        agent: { ...profile, purpose, instructions: d.does.trim(), triggers: trigger ? [trigger] : [], scopes: scopes.map((s) => ({ ...s, detail: s.detail || (profile.scopes.find((x) => x.systemId === s.systemId)?.detail ?? '') })), escalatesTo: d.handover },
      }),
    ]);
  }
  const id = agent.id;

  // Its access links match its apps
  const want = new Map(systems.map(({ sys, access }) => [sys.id, access]));
  for (const e of m.edges.filter((e) => e.kind === 'access' && e.source === id)) {
    const acc = want.get(e.target);
    if (!acc) push([deleteEdgeOp(m, e.id)]);
    // Changed in place: a link's id is fixed by its ends, so deleting and adding it again reads as a duplicate
    else if ((acc === 'read') !== (e.access === 'read')) push([updateEdgeOp(m, e.id, { access: acc, label: acc === 'write' ? 'writes' : 'reads' })]);
  }
  for (const [sysId, access] of want) {
    if (!m.edges.some((e) => e.kind === 'access' && e.source === id && e.target === sysId)) push([addEdgeOp(createEdge({ source: id, target: sysId, kind: 'access', access, label: access === 'write' ? 'writes' : 'reads' }, actor))]);
  }
  // And who it hands over to
  for (const e of m.edges.filter((e) => e.kind === 'reporting' && e.source === id && e.target !== d.handover)) push([deleteEdgeOp(m, e.id)]);
  if (d.handover && nodeById(m, d.handover) && !m.edges.some((e) => e.kind === 'reporting' && e.source === id && e.target === d.handover)) push([addEdgeOp(createEdge({ source: id, target: d.handover, kind: 'reporting', label: 'hands over to' }, actor))]);
  return { ops, agentId: id };
}
