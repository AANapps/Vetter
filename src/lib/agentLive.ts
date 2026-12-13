/**
 * Which of an agent's apps are live (the company's real app) and which are practice (sample data). An app is live when
 * it has a working connection: a one-click Nango connection (mapTools) for that system, or a tested REST/MCP connection
 * (mapConnections) linked to it. Custom connectors are MCP servers linked to the agent itself. Server side:
 * server/agentLive.ts. Approved changes run through runApproved.
 */
import { aiFetch } from './aiRequest';
import type { CompanyNode } from './companyModel';
import { actingCompany, type ToolConnection } from './connectors';
import type { LiveLink } from './evaluation';
import type { Connection } from './integrations';

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
const sameApp = (a: string, b: string) => {
  const x = norm(a);
  const y = norm(b);
  return !!x && !!y && (x === y || x.includes(y) || y.includes(x) || x.replace(/s$/, '') === y.replace(/s$/, ''));
};

export function liveFor(systemId: string, systemName: string, tools: ToolConnection[], conns: Connection[]): LiveLink | undefined {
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
