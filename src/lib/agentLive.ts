/**
 * Which of an agent's apps are live (the company's real app) and which are practice (sample data). An app is live when
 * it has a working connection: a one-click Nango connection (mapTools) for that system, or a tested REST/MCP connection
 * (mapConnections) linked to it. Custom connectors are MCP servers linked to the agent itself. Server side:
 * server/agentLive.ts. Approved changes run through runApproved.
 */
import { aiFetch } from './aiRequest';
import type { CompanyNode } from './companyModel';
import { actingCompany, type ToolConnection } from './connectors';
import type { CrmBoardView, LiveLink } from './evaluation';
import type { Project, ProjectTask } from '../types';
import { applyActions, type CrmAction } from './crmActions';
import type { Connection } from './integrations';

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
const sameApp = (a: string, b: string) => {
  const x = norm(a);
  const y = norm(b);
  return !!x && !!y && (x === y || x.includes(y) || y.includes(x) || x.replace(/s$/, '') === y.replace(/s$/, ''));
};

// Corprax's own CRM and project boards: always live for the company, no connection needed
export const CORPRAX_CRM = 'Corprax CRM';
export const isCorpraxCrm = (name: string) => /^corprax\b/i.test(name.trim());

export function liveFor(systemId: string, systemName: string, tools: ToolConnection[], conns: Connection[]): LiveLink | undefined {
  if (isCorpraxCrm(systemName)) return { kind: 'corprax', label: CORPRAX_CRM };
  const c = conns.find((c) => c.nodeId === systemId && c.status === 'connected' && (c.kind === 'mcp-server' || c.kind === 'rest-api'));
  if (c) return { kind: c.kind === 'mcp-server' ? 'mcp' : 'rest', url: c.url, sealed: c.sealed, authHeader: c.authHeader, label: c.name };
  const t = tools.find((t) => t.status === 'connected' && (t.nodeId === systemId || sameApp(t.label, systemName) || sameApp(t.provider, systemName)));
  if (t) return { kind: 'nango', provider: t.provider, connectionId: t.connectionId, label: t.label };
  return undefined;
}

export const connectorsOf = (agent: CompanyNode, conns: Connection[]) =>
  conns
    .filter((c) => c.nodeId === agent.id && c.kind === 'mcp-server' && c.status === 'connected')
    .map((c) => ({ system: c.name, access: c.access === 'read-write' ? ('write' as const) : ('read' as const), live: { kind: 'mcp' as const, url: c.url, sealed: c.sealed, authHeader: c.authHeader, label: c.name } }));

// Runs a change the manager approved, exactly as the agent asked for it
export async function runApproved(call: unknown): Promise<{ ok: boolean; result: string }> {
  try {
    const res = await aiFetch('/api/agent-sim', { action: 'execute', call, companyId: actingCompany() });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) return { ok: false, result: j.error ?? `HTTP ${res.status}` };
    return { ok: !!j.ok, result: `${j.httpStatus ? `HTTP ${j.httpStatus}. ` : ''}${j.result ?? ''}`.trim() };
  } catch (e) {
    return { ok: false, result: (e as Error).message };
  }
}

// ---- The Corprax CRM for agents ----
export interface AgentCrm {
  boards: Project[];
  tasks: ProjectTask[];
  people: { uid: string; name: string }[];
  by: string;
  saveProject: (p: Project) => void;
  saveTask: (t: ProjectTask) => void;
  deleteTask: (t: ProjectTask) => void;
}

const STATUS: Record<string, string> = { todo: 'Not started', working: 'Working on it', stuck: 'Stuck', done: 'Done' };
const show = (v: unknown) => (Array.isArray(v) ? v.join(', ') : v === undefined || v === null ? '' : String(v)).slice(0, 200);

// What the agent sees of the boards: names, groups, columns and the latest items, each value under its column's title
export function crmView(crm: AgentCrm): CrmBoardView[] {
  return crm.boards.slice(0, 20).map((b) => {
    const cols = b.columns ?? [];
    const label = (colId: string, v: unknown) => cols.find((c) => c.id === colId)?.options?.find((o) => o.id === v)?.label ?? show(v);
    return {
      name: b.name,
      kind: b.kind ?? 'project',
      groups: b.groups.map((g) => g.name),
      columns: cols.map((c) => ({ title: c.title, type: c.type, ...(c.options && { options: c.options.map((o) => o.label) }) })),
      items: crm.tasks
        .filter((t) => t.projectId === b.id)
        .slice(-150)
        .map((t) => ({
          title: t.title,
          group: b.groups.find((g) => g.id === t.groupId)?.name ?? '',
          status: STATUS[t.status] ?? t.status,
          values: Object.fromEntries(Object.entries(t.values ?? {}).map(([k, v]) => [cols.find((c) => c.id === k)?.title ?? k, label(k, v)]).filter(([, v]) => v)),
        })),
    };
  });
}

// An approved change to the Corprax CRM, made here in the browser like Ask AI's Apply
export function applyToCrm(crm: AgentCrm, actions: CrmAction[]): { ok: boolean; result: string } {
  if (!crm.boards.length) return { ok: false, result: 'This company has no CRM or project boards yet: open Work → CRM once to set it up.' };
  const r = applyActions(actions, { ...crm, current: crm.boards[0] });
  return { ok: r.done > 0, result: `${r.done} change${r.done === 1 ? '' : 's'} made in the Corprax CRM.${r.skipped.length ? ` Skipped: ${r.skipped.join('; ')}` : ''}` };
}
