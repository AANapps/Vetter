/**
 * Data & Integrations (Phase 4): the company's connections to its APIs, MCP servers and external agent endpoints.
 * A connection's state is only ever what a real test returned (server/connections.ts); credentials are sealed on the
 * server and kept here only as sealed text with a hint (the last four characters). Read-only by default.
 */
import { aiFetch } from './aiRequest';

export type ConnectionKind = 'rest-api' | 'mcp-server' | 'agent-endpoint' | 'database' | 'application';
export type ConnectionState = 'pending' | 'connected' | 'failed' | 'disconnected' | 'not-supported';

export const CONNECTION_KINDS: Record<ConnectionKind, { label: string; blurb: string }> = {
  'rest-api': { label: 'REST API', blurb: 'An https API: tested with a read-only GET; an OpenAPI file lists its endpoints.' },
  'mcp-server': { label: 'MCP server', blurb: 'Tools over the Model Context Protocol: tested by listing its tools.' },
  'agent-endpoint': { label: 'External agent', blurb: 'Another company’s or vendor’s agent at an https address: tested with a ping, then tested properly in Simulations.' },
  database: { label: 'Database', blurb: 'Direct database connections need a connector Corprax doesn’t run yet: connect through an API in front of it.' },
  application: { label: 'Business app', blurb: 'Connect an app through its API (REST or MCP).' },
};

export interface ConnectionLog {
  at: string;
  by: string;
  event: string;
}

export interface Connection {
  id: string;
  name: string;
  kind: ConnectionKind;
  url: string;
  // The system or agent on the map it belongs to
  nodeId?: string;
  authHeader?: string;
  sealed?: string;
  secretHint?: string;
  access: 'read-only' | 'read-write';
  scopes: string[];
  status: ConnectionState;
  statusDetail: string;
  httpStatus?: number;
  lastChecked?: string;
  schema: string[];
  openApiUrl?: string;
  log: ConnectionLog[];
  createdAt: string;
  createdBy?: string;
}

export const logged = (c: Connection, by: string, event: string): Connection => ({ ...c, log: [{ at: new Date().toISOString(), by, event }, ...c.log].slice(0, 100) });

async function post(payload: unknown) {
  const res = await aiFetch('/api/connections', payload);
  const json = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, json };
}

export async function secretStorageReady(): Promise<boolean> {
  const r = await post({ action: 'status' }).catch(() => null);
  return !!r?.json?.secretStorage;
}

export async function sealSecret(secret: string): Promise<{ sealed?: string; hint?: string; error?: string }> {
  const r = await post({ action: 'seal', secret });
  if (!r.ok) return { error: r.json.error === 'not-configured' ? r.json.detail : r.json.error ?? `HTTP ${r.status}` };
  return { sealed: r.json.sealed, hint: r.json.hint };
}

export async function testConnection(c: Connection): Promise<Pick<Connection, 'status' | 'statusDetail' | 'httpStatus' | 'lastChecked' | 'schema'>> {
  const r = await post({ action: 'test', kind: c.kind, url: c.url, authHeader: c.authHeader, sealed: c.sealed, openApiUrl: c.openApiUrl }).catch((e: Error) => ({ ok: false, status: 0, json: { error: e.message } }));
  if (!r.ok) return { status: 'failed', statusDetail: r.json.error ?? `HTTP ${r.status}`, lastChecked: new Date().toISOString(), schema: c.schema };
  return {
    status: r.json.state as ConnectionState,
    statusDetail: r.json.detail,
    httpStatus: r.json.httpStatus,
    lastChecked: r.json.at,
    schema: Array.isArray(r.json.schema) ? r.json.schema : c.schema,
  };
}
