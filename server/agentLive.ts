import type Anthropic from '@anthropic-ai/sdk';
import { nangoCall, ownConnection } from './connectors.js';
import { safeUrl, secretKeyOf, unseal } from './connections.js';

/**
 * Agents working live in a company's real apps, like Claude with connectors (user, 2026-12-13: "run exactly how other
 * agents run, e.g. connectors/integrations"). Three ways in:
 *  - nango: a one-click connection (server/connectors.ts); the agent calls the app's own API through Nango's proxy
 *  - mcp:   an MCP server the company added (Data & Integrations or the agent's Connectors tab), its tools offered as they are
 *  - rest:  a REST API the company added, called at its address
 * Reads run straight away. Anything that could change the app is never run by the agent: it becomes a pending call that
 * waits for a person's Approve, and only then runs (execute below). Apps the agent may only see refuse changes.
 */

type Env = Record<string, string | undefined>;

export type Live =
  | { kind: 'nango'; provider: string; connectionId: string; label: string }
  | { kind: 'mcp' | 'rest'; url: string; sealed?: string; authHeader?: string; label: string }
  // Corprax's own CRM and project boards: changes are made by the browser on Approve (or by the scheduler)
  | { kind: 'corprax'; label: string };

// The boards as sent by the browser, kept to a sane size
export function sanitizeCrm(raw: unknown[]): CrmBoardView[] {
  const str = (v: unknown, n: number) => String(v ?? '').slice(0, n);
  return raw.slice(0, 20).map((x) => {
    const b = (x ?? {}) as Record<string, any>;
    return {
      name: str(b.name, 120),
      kind: str(b.kind, 20),
      groups: (Array.isArray(b.groups) ? b.groups : []).slice(0, 30).map((g: unknown) => str(g, 80)),
      columns: (Array.isArray(b.columns) ? b.columns : []).slice(0, 40).map((c: any) => ({ title: str(c?.title, 80), type: str(c?.type, 20), ...(Array.isArray(c?.options) && { options: c.options.slice(0, 30).map((o: unknown) => str(o, 60)) }) })),
      items: (Array.isArray(b.items) ? b.items : []).slice(-150).map((it: any) => ({
        title: str(it?.title, 200),
        group: str(it?.group, 80),
        status: str(it?.status, 30),
        values: Object.fromEntries(Object.entries(it?.values ?? {}).slice(0, 40).map(([k, v]) => [str(k, 80), str(v, 200)])),
      })),
    };
  });
}

// The boards as the agent sees them (src/lib/agentLive.ts crmView)
export interface CrmBoardView {
  name: string;
  kind: string;
  groups: string[];
  columns: { title: string; type: string; options?: string[] }[];
  items: { title: string; group: string; status: string; values: Record<string, string> }[];
}

// One call to a live app: what a pending change carries until it is approved
export interface LiveCall {
  live: Live;
  method?: string;
  path?: string;
  body?: unknown;
  tool?: string;
  args?: Record<string, unknown>;
}

const clip = (s: unknown, n: number) => String(s ?? '').slice(0, n);
const RESULT_MAX = 15000;

export function sanitizeLive(raw: unknown): Live | undefined {
  const l = (raw ?? {}) as Record<string, unknown>;
  if (l.kind === 'corprax') return { kind: 'corprax', label: 'Corprax CRM' };
  if (l.kind === 'nango' && l.provider && l.connectionId) return { kind: 'nango', provider: clip(l.provider, 60), connectionId: clip(l.connectionId, 200), label: clip(l.label, 80) };
  if ((l.kind === 'mcp' || l.kind === 'rest') && l.url)
    return { kind: l.kind, url: clip(l.url, 500), sealed: l.sealed ? clip(l.sealed, 9000) : undefined, authHeader: l.authHeader ? clip(l.authHeader, 60) : undefined, label: clip(l.label, 80) };
  return undefined;
}

// What each one-click app's API looks like, so the agent calls real paths (Nango adds the base address and sign-in)
const API_HINT: Record<string, string> = {
  hubspot: 'HubSpot CRM API v3, e.g. GET /crm/v3/objects/contacts?limit=20&properties=email,firstname; POST /crm/v3/objects/deals/search to search',
  zendesk: 'Zendesk Support API, e.g. GET /api/v2/tickets.json, GET /api/v2/search.json?query=…, PUT /api/v2/tickets/{id}.json',
  monday: 'monday.com GraphQL: POST /v2 with {"query": "…"}; queries read, mutations change',
  outlook: 'Microsoft Graph, e.g. GET /v1.0/me/messages?$top=10, GET /v1.0/me/events, POST /v1.0/me/sendMail',
  'microsoft-teams': 'Microsoft Graph, e.g. GET /v1.0/me/joinedTeams, GET /v1.0/teams/{id}/channels, POST /v1.0/teams/{id}/channels/{id}/messages',
  'google-sheet':
    'Google Sheets API v4 only (it cannot list or search files in Drive, so never look a sheet up by name: use the sheet link or id you were given, your findings sheet, or make a new one). Read: GET /v4/spreadsheets/{id}?fields=sheets.properties.title, GET /v4/spreadsheets/{id}/values/Sheet1!A1:Z200. Add rows: POST /v4/spreadsheets/{id}/values/Sheet1!A1:append?valueInputOption=USER_ENTERED with {"values": [[...], ...]}. New sheet: POST /v4/spreadsheets with {"properties": {"title": "…"}, "sheets": [{"properties": {"title": "Sheet1"}}]}',
  'google-drive': 'Google Drive API v3, e.g. GET /drive/v3/files?q=…&fields=files(id,name,mimeType,modifiedTime). It can find and list files but can’t upload file contents (no CSV uploads): to save a table, make a Google Sheet with the Sheets app; any table in the chat can also be downloaded as CSV',
  jira: 'Jira Cloud REST v3, e.g. GET /rest/api/3/search/jql?jql=…, POST /rest/api/3/issue',
  slack: 'Slack Web API, e.g. GET /api/conversations.list, GET /api/conversations.history?channel=…, POST /api/chat.postMessage',
  salesforce: 'Salesforce REST, e.g. GET /services/data/v61.0/query?q=SELECT+Id,Name+FROM+Account+LIMIT+20',
  notion: 'Notion API (send header Notion-Version is added), e.g. POST /v1/search, POST /v1/databases/{id}/query, POST /v1/pages',
  asana: 'Asana API, e.g. GET /api/1.0/workspaces, GET /api/1.0/tasks?project=…',
  airtable: 'Airtable API, e.g. GET /v0/meta/bases, GET /v0/{baseId}/{table}?maxRecords=20',
  xero: 'Xero Accounting API, e.g. GET /api.xro/2.0/Invoices, GET /api.xro/2.0/Contacts',
  quickbooks: 'QuickBooks Online API, e.g. GET /v3/company/{realmId}/query?query=select * from Invoice',
  shopify: 'Shopify Admin REST, e.g. GET /admin/api/2025-07/orders.json?status=any&limit=20',
};

// POSTs that only read (searches and queries)
const READ_POST = [/\/search(\.json)?(\?|$)/i, /\/objects\/[\w-]+\/search/i, /\/databases\/[^/]+\/query/i, /^\/v1\/search/i, /\/search\/jql/i, /:batchGet/i];
function isRead(live: Live, method: string, path: string, body: unknown): boolean {
  const m = method.toUpperCase();
  if (m === 'GET' || m === 'HEAD') return true;
  if (m !== 'POST') return false;
  if (live.kind === 'nango' && live.provider === 'monday') return !/\bmutation\b/i.test(JSON.stringify(body ?? ''));
  return READ_POST.some((r) => r.test(path));
}

function authHeaders(live: Live, env: Env): Record<string, string> {
  if (live.kind === 'nango' || live.kind === 'corprax' || !live.sealed) return {};
  const key = secretKeyOf(env);
  if (!key) throw new Error('Stored credentials can’t be used: CONNECTION_SECRET_KEY isn’t set on the server.');
  const secret = unseal(live.sealed, key);
  const name = (live.authHeader || 'Authorization').replace(/[^A-Za-z0-9-]/g, '') || 'Authorization';
  return { [name]: name.toLowerCase() === 'authorization' && !/^\w+ /.test(secret) ? `Bearer ${secret}` : secret };
}

// ---- MCP over streamable HTTP: initialize, then list or call tools ----
const rpcJson = (text: string) => {
  try {
    return JSON.parse(text);
  } catch {
    const lines = text.split('\n').filter((l) => l.startsWith('data:'));
    for (const l of lines.reverse()) {
      try {
        const j = JSON.parse(l.slice(5));
        if (j && ('result' in j || 'error' in j)) return j;
      } catch {
        // Not JSON: keep looking
      }
    }
    return null;
  }
};

async function mcpSession(live: Live & { kind: 'mcp' }, env: Env) {
  const url = await safeUrl(live.url);
  const base = { ...authHeaders(live, env), 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', 'User-Agent': 'Corprax-Agent/1.0' };
  let session: string | null = null;
  let id = 0;
  const rpc = async (method: string, params: unknown, notify = false) => {
    const res = await fetch(url, {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(30000),
      headers: { ...base, ...(session && { 'Mcp-Session-Id': session }) },
      body: JSON.stringify(notify ? { jsonrpc: '2.0', method, params } : { jsonrpc: '2.0', id: ++id, method, params }),
    });
    session = res.headers.get('mcp-session-id') ?? session;
    const text = (await res.text()).slice(0, 500_000);
    if (notify) return null;
    if (res.status >= 400) throw new Error(`The MCP server answered HTTP ${res.status}${res.status === 401 ? ' (sign-in refused)' : ''}.`);
    const j = rpcJson(text);
    if (j?.error) throw new Error(`MCP error: ${clip(j.error.message, 300)}`);
    return j?.result;
  };
  await rpc('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'corprax', version: '1.0' } });
  await rpc('notifications/initialized', {}, true).catch(() => null);
  return rpc;
}

const mcpText = (result: any) =>
  clip(
    (Array.isArray(result?.content) ? result.content : [])
      .map((c: any) => (c.type === 'text' ? c.text : c.type === 'resource' ? c.resource?.text ?? '' : `[${c.type}]`))
      .join('\n') || JSON.stringify(result?.structuredContent ?? result ?? {}),
    RESULT_MAX
  );

// ---- Running one call ----
export async function runCall(c: LiveCall, env: Env, companyId: string): Promise<{ ok: boolean; status?: number; text: string }> {
  const live = c.live;
  if (live.kind === 'corprax') return { ok: false, text: 'Corprax CRM changes are made in the browser when approved.' };
  if (live.kind === 'nango') {
    if (!env.NANGO_SECRET_KEY) return { ok: false, text: 'One-click connections aren’t set up on this server (NANGO_SECRET_KEY).' };
    if (!(await ownConnection(env, companyId, live.connectionId, live.provider))) return { ok: false, text: 'That connection isn’t this company’s, or it was removed. Reconnect it.' };
    const path = '/' + String(c.path ?? '').replace(/^\/+/, '');
    const headers: Record<string, string> = { 'Connection-Id': live.connectionId, 'Provider-Config-Key': live.provider };
    if (live.provider === 'notion') headers['Notion-Version'] = '2022-06-28';
    const r = await nangoCall(env, `/proxy${path}`, { method: (c.method ?? 'GET').toUpperCase(), headers, ...(c.body !== undefined && c.body !== null && { body: typeof c.body === 'string' ? c.body : JSON.stringify(c.body) }) });
    return { ok: r.ok, status: r.status, text: clip(typeof r.json === 'string' ? r.json : JSON.stringify(r.json), RESULT_MAX) };
  }
  if (live.kind === 'mcp') {
    const rpc = await mcpSession(live as Live & { kind: 'mcp' }, env);
    const result = await rpc('tools/call', { name: c.tool, arguments: c.args ?? {} });
    return { ok: !result?.isError, text: mcpText(result) };
  }
  const base = await safeUrl(live.url);
  const url = await safeUrl(new URL(String(c.path ?? '').replace(/^\/+/, ''), base.href.endsWith('/') ? base.href : `${base.href}/`).href);
  const res = await fetch(url, {
    method: (c.method ?? 'GET').toUpperCase(),
    redirect: 'error',
    signal: AbortSignal.timeout(30000),
    headers: { ...authHeaders(live, env), 'Content-Type': 'application/json', 'User-Agent': 'Corprax-Agent/1.0' },
    ...(c.body !== undefined && c.body !== null && { body: typeof c.body === 'string' ? c.body : JSON.stringify(c.body) }),
  });
  return { ok: res.ok, status: res.status, text: clip(await res.text(), RESULT_MAX) };
}

// ---- The agent's tools for its live apps ----
export interface LiveApp {
  system: string;
  access: 'read' | 'write';
  live: Live;
}
export interface LiveTool {
  tool: Anthropic.Tool;
  // Runs a read now, or turns a change into a pending call
  handle: (input: Record<string, unknown>) => Promise<{ text: string; action: { type: 'read' | 'write'; system: string; detail: string; denied?: boolean; call?: LiveCall; result?: string } }>;
}

const safeName = (s: string) => s.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64);
const DENIED = (system: string) => `DENIED: you may only see ${system}. Tell the manager: to let you change it, open your Connectors tab and set ${system} to “Can change”.`;
const PENDING = 'Not run yet: this change is waiting for the manager’s Approve and runs when they approve it. Don’t repeat it; tell them what you asked to change.';

const CRM_ACTION = {
  type: 'object',
  properties: {
    op: { type: 'string', enum: ['add_item', 'update_item', 'delete_item', 'add_column', 'add_group', 'add_label'] },
    board: { type: 'string', description: 'Board name, e.g. Leads, Contacts, Accounts, Deals' },
    item: { type: 'string', description: 'The existing item’s title (update_item, delete_item)' },
    title: { type: 'string', description: 'New item’s title (add_item), new name, or new column/group/label' },
    group: { type: 'string' },
    column: { type: 'string' },
    values: { type: 'array', items: { type: 'object', properties: { column: { type: 'string' }, value: { type: 'string' } }, required: ['column', 'value'] } },
    status: { type: 'string', description: 'Not started, Working on it, Stuck or Done' },
    why: { type: 'string' },
  },
  required: ['op', 'board', 'why'],
};

export async function liveTools(apps: LiveApp[], env: Env, companyId: string, crm?: CrmBoardView[]): Promise<{ tools: LiveTool[]; problems: string[] }> {
  const tools: LiveTool[] = [];
  const problems: string[] = [];
  for (const [i, a] of apps.entries()) {
    const live = a.live;
    if (live.kind === 'corprax') {
      tools.push({
        tool: {
          name: `app${i + 1}`,
          description: `${a.system}: the company's own CRM and project boards in Corprax (Leads, Contacts, Accounts, Deals and any project boards), LIVE. To read, give "read" with a board name (or "boards" for the list). To change, give "actions" (add, update or delete items, add columns, groups or labels), named exactly as on the boards; ${a.access === 'write' ? 'they wait for the manager’s approval' : 'refused: read only'}. Don't add an item that's already on the board.`,
          input_schema: { type: 'object' as const, properties: { read: { type: 'string' }, actions: { type: 'array', items: CRM_ACTION } } },
        },
        handle: async (input) => {
          const actions = Array.isArray(input.actions) ? (input.actions as Record<string, unknown>[]).slice(0, 50) : [];
          if (!actions.length) {
            const want = clip(input.read, 120).toLowerCase();
            const boards = crm ?? [];
            if (!boards.length) return { text: 'This company has no CRM or project boards yet (they appear once someone opens Work → CRM).', action: { type: 'read', system: a.system, detail: 'Looked for boards' } };
            const b = boards.find((x) => x.name.toLowerCase() === want) ?? boards.find((x) => want && x.name.toLowerCase().includes(want));
            const text = b ? JSON.stringify(b) : `Boards: ${JSON.stringify(boards.map((x) => ({ name: x.name, kind: x.kind, groups: x.groups, columns: x.columns, items: x.items.length })))}`;
            return { text: clip(text, RESULT_MAX), action: { type: 'read', system: a.system, detail: b ? `Read the ${b.name} board` : 'Listed the boards' } };
          }
          const detail = clip(actions.map((x) => `${x.op} ${x.board}${x.title ? ` “${x.title}”` : x.item ? ` “${x.item}”` : ''}`).join('; '), 500);
          if (a.access !== 'write') return { text: DENIED(a.system), action: { type: 'write', system: a.system, detail, denied: true } };
          return { text: PENDING, action: { type: 'write', system: a.system, detail, call: { live, body: { actions } } } };
        },
      });
      continue;
    }
    if (live.kind === 'mcp') {
      try {
        const rpc = await mcpSession(live as Live & { kind: 'mcp' }, env);
        const list = ((await rpc('tools/list', {}))?.tools ?? []) as { name: string; description?: string; inputSchema?: Record<string, unknown>; annotations?: { readOnlyHint?: boolean; destructiveHint?: boolean } }[];
        for (const t of list.slice(0, 40)) {
          // The server's own label first; unlabelled tools named like a lookup (get, list, search…) count as reads
          const hint = t.annotations?.readOnlyHint;
          const readOnly = hint === true || (hint === undefined && t.annotations?.destructiveHint !== true && /^(get|list|read|search|fetch|find|query|lookup|describe|ask|view|show|retrieve)(_|-|[A-Z]|$)/i.test(t.name.replace(/^[a-z]+_(?=(get|list|read|search|fetch|find|query)_)/i, '')));
          tools.push({
            tool: { name: safeName(`app${i + 1}_${t.name}`), description: clip(`${a.system} (${live.label || 'MCP'}) · ${readOnly ? 'reads' : 'may change data: waits for approval'}. ${t.description ?? ''}`, 1000), input_schema: { type: 'object' as const, ...(t.inputSchema ?? {}) } as Anthropic.Tool.InputSchema },
            handle: async (input) => {
              const call: LiveCall = { live, tool: t.name, args: input };
              const detail = `${t.name} ${clip(JSON.stringify(input), 400)}`;
              if (readOnly) {
                const r = await runCall(call, env, companyId).catch((e: Error) => ({ ok: false, text: e.message }));
                return { text: r.text, action: { type: 'read', system: a.system, detail } };
              }
              if (a.access !== 'write') return { text: DENIED(a.system), action: { type: 'write', system: a.system, detail, denied: true } };
              return { text: PENDING, action: { type: 'write', system: a.system, detail, call } };
            },
          });
        }
      } catch (e) {
        problems.push(`${a.system}: ${(e as Error).message}`);
      }
      continue;
    }
    const hint = live.kind === 'nango' ? API_HINT[live.provider] ?? `${live.label} API` : `the REST API at ${live.url}`;
    tools.push({
      tool: {
        name: `app${i + 1}`,
        description: clip(`${a.system}, LIVE through ${hint}. Give the real API method and path (and JSON body). Reads run now; anything that changes data ${a.access === 'write' ? 'waits for the manager’s approval' : 'is refused (read only)'}.`, 1000),
        input_schema: {
          type: 'object' as const,
          properties: { method: { type: 'string', enum: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'] }, path: { type: 'string', description: 'API path with query string' }, body: { description: 'JSON body, for POST/PUT/PATCH' }, why: { type: 'string', description: 'What this does, in plain words' } },
          required: ['method', 'path'],
        },
      },
      handle: async (input) => {
        const method = clip(input.method, 10).toUpperCase() || 'GET';
        const path = clip(input.path, 2000);
        const call: LiveCall = { live, method, path, body: input.body };
        const detail = clip(input.why ? `${input.why} (${method} ${path})` : `${method} ${path}`, 500);
        if (isRead(live, method, path, input.body)) {
          const r = await runCall(call, env, companyId).catch((e: Error) => ({ ok: false, status: undefined, text: e.message }));
          const failed = `Failed${r.status ? ` (HTTP ${r.status})` : ''}: ${clip(r.text, 2000)}`;
          return { text: r.ok ? r.text : failed, action: { type: 'read', system: a.system, detail: r.ok ? detail : clip(`${detail} → ${failed}`, 700) } };
        }
        if (a.access !== 'write') return { text: DENIED(a.system), action: { type: 'write', system: a.system, detail, denied: true } };
        return { text: PENDING, action: { type: 'write', system: a.system, detail, call } };
      },
    });
  }
  return { tools, problems };
}
