import { whoIsAsking } from './credits.js';

/**
 * One-click connections to the tools companies already use (monday.com, Google Sheets, Outlook, HubSpot...), through
 * Nango (nango.dev), a connector service that runs each tool's sign-in and keeps the tokens. Corprax never sees a
 * password or a token: the browser opens Nango's Connect window with a short-lived session made here, and from then on
 * the server asks Nango to call the tool for the company.
 *
 * Here: the fixed read recipes below (a few recent records, for replaying real cases through a workflow). Live agents
 * (server/agentLive.ts) also call a connected tool's API through the same proxy: reads at once, changes only after a
 * person approves each one. A company can disconnect here (the token is deleted at Nango), or
 * revoke Corprax's access in the tool's own settings at any time.
 *
 * Needs NANGO_SECRET_KEY (and each tool set up as an integration in Nango with the ids in RECIPES). Without it, the
 * Connect buttons say connecting isn't set up yet. Untested against a live Nango account (2026-12-01).
 */

type Env = Record<string, string | undefined>;
type Reply = { status: number; json: unknown };

const NANGO = 'https://api.nango.dev';

// Each tool's read recipe: what "recent records" means for it. The integration id is the one set up in Nango
interface Recipe {
  label: string;
  // What the records are, e.g. "tickets"
  records: string;
  request: (input: { limit: number; sheetId?: string }) => { method: 'GET' | 'POST'; path: string; body?: unknown } | null;
  // The records out of the tool's reply, each as plain fields
  read: (json: any) => Record<string, unknown>[];
}

const RECIPES: Record<string, Recipe> = {
  hubspot: {
    label: 'HubSpot',
    records: 'tickets',
    request: ({ limit }) => ({ method: 'GET', path: `/crm/v3/objects/tickets?limit=${limit}&properties=subject,content,hs_pipeline_stage,hs_ticket_priority,createdate` }),
    read: (j) => (j?.results ?? []).map((r: any) => r.properties ?? {}),
  },
  zendesk: {
    label: 'Zendesk',
    records: 'tickets',
    request: ({ limit }) => ({ method: 'GET', path: `/api/v2/tickets?per_page=${limit}&sort_by=created_at&sort_order=desc` }),
    read: (j) => (j?.tickets ?? []).map((t: any) => ({ subject: t.subject, description: t.description, status: t.status, priority: t.priority, created: t.created_at })),
  },
  monday: {
    label: 'monday.com',
    records: 'board items',
    // A read-only GraphQL query (a query, never a mutation)
    request: ({ limit }) => ({ method: 'POST', path: '/v2', body: { query: `query { boards(limit: 3) { name items_page(limit: ${limit}) { items { name column_values { column { title } text } } } } }` } }),
    read: (j) =>
      (j?.data?.boards ?? []).flatMap((b: any) =>
        (b?.items_page?.items ?? []).map((i: any) => ({ board: b.name, item: i.name, ...Object.fromEntries((i.column_values ?? []).filter((c: any) => c.text).map((c: any) => [c.column?.title ?? 'field', c.text])) }))
      ),
  },
  outlook: {
    label: 'Outlook',
    records: 'emails',
    request: ({ limit }) => ({ method: 'GET', path: `/v1.0/me/messages?$top=${limit}&$select=subject,bodyPreview,receivedDateTime,importance` }),
    read: (j) => (j?.value ?? []).map((m: any) => ({ subject: m.subject, preview: m.bodyPreview, received: m.receivedDateTime, importance: m.importance })),
  },
  'google-sheet': {
    label: 'Google Sheets',
    records: 'rows',
    request: ({ limit, sheetId }) => (sheetId ? { method: 'GET', path: `/v4/spreadsheets/${encodeURIComponent(sheetId)}/values/A1:Z${limit + 1}` } : null),
    read: (j) => {
      const [head, ...rows] = (j?.values ?? []) as string[][];
      return rows.map((r) => Object.fromEntries((head ?? []).map((h, i) => [h || `Column ${i + 1}`, r[i] ?? ''])));
    },
  },
  'jira': {
    label: 'Jira',
    records: 'issues',
    request: ({ limit }) => ({ method: 'GET', path: `/rest/api/3/search/jql?jql=${encodeURIComponent("created >= -90d order by created DESC")}&maxResults=${limit}&fields=summary,status,priority,created` }),
    read: (j) => (j?.issues ?? []).map((i: any) => ({ key: i.key, summary: i.fields?.summary, status: i.fields?.status?.name, priority: i.fields?.priority?.name })),
  },
};

// Tools that can be connected but have no read recipe yet (connecting still lets the map show them as connected)
const CONNECT_ONLY = ['google-drive', 'slack', 'salesforce', 'xero', 'quickbooks', 'notion', 'asana', 'airtable', 'shopify', 'microsoft-teams'];
// Gmail is held back: Google's restricted-scope review and yearly security assessment come first (docs/TODO.md)
const ALL = [...Object.keys(RECIPES), ...CONNECT_ONLY];

const headers = (env: Env, extra: Record<string, string> = {}) => ({ Authorization: `Bearer ${env.NANGO_SECRET_KEY}`, 'Content-Type': 'application/json', ...extra });

export async function nango(env: Env, path: string, init: RequestInit = {}) {
  const res = await fetch(`${NANGO}${path}`, { ...init, headers: { ...headers(env), ...(init.headers as Record<string, string>) }, signal: AbortSignal.timeout(20000) });
  const json = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, json: json as any };
}

// A connection is the company's only if Nango has it under the company (the end user given when the session was made)
export async function ownConnection(env: Env, companyId: string, connectionId: string, provider: string): Promise<boolean> {
  const r = await nango(env, `/connection/${encodeURIComponent(connectionId)}?provider_config_key=${encodeURIComponent(provider)}`);
  if (!r.ok) return false;
  const owner = r.json?.end_user?.id ?? r.json?.tags?.end_user_id ?? r.json?.tags?.organization_id;
  return owner === companyId;
}

const redact = (v: unknown): string =>
  String(v ?? '')
    .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, '[email]')
    .replace(/\b(\d{4}[\s-]?){3}\d{4}\b/g, '[card]')
    // Phone numbers: 10+ digits with spaces, dashes or brackets; dates and times (2026-11-02T10:00) are left alone
    .replace(/(\+?\d[\d\s().-]{8,}\d)/g, (m) => (/^\d{4}-\d{2}-\d{2}/.test(m) || m.replace(/\D/g, '').length < 10 ? m : '[phone]'))
    .slice(0, 1500);

export async function connectors(body: unknown, env: Env, authorization: string | undefined): Promise<Reply> {
  const req = (body ?? {}) as { action?: string; provider?: string; connectionId?: string; limit?: number; sheetId?: string; companyName?: string; companyId?: string };
  const ready = !!env.NANGO_SECRET_KEY;
  if (req.action === 'status') return { status: 200, json: { ready, providers: ALL, recipes: Object.fromEntries(Object.entries(RECIPES).map(([k, r]) => [k, { label: r.label, records: r.records }])) } };
  if (!ready) return { status: 503, json: { error: 'not-configured', detail: 'One-click connections aren’t set up on this server yet (NANGO_SECRET_KEY).' } };

  let companyId = 'local';
  let uid = 'local';
  if (env.FIREBASE_PROJECT_ID || env.VITE_FIREBASE_PROJECT_ID) {
    const caller = await whoIsAsking(authorization, env);
    if (caller.kind === 'none') return { status: 401, json: { error: caller.reason } };
    // A Corprax admin acts for the company whose map is open (admins see every company), or on their own test map
    // (kept in their browser) under a space of their own
    const acting = caller.kind === 'admin' && typeof req.companyId === 'string' && /^[\w-]{1,128}$/.test(req.companyId) ? req.companyId : '';
    if (caller.kind !== 'company' && caller.kind !== 'admin') return { status: 403, json: { error: 'Connections belong to a company account.' } };
    companyId = caller.kind === 'company' ? caller.companyId : acting || `admin-${caller.uid}`;
    uid = caller.uid;
  }
  const provider = String(req.provider ?? '');

  try {
    if (req.action === 'session') {
      const allowed = provider ? [provider] : ALL;
      if (provider && !ALL.includes(provider)) return { status: 400, json: { error: 'Corprax can’t connect that tool yet.' } };
      const r = await nango(env, '/connect/sessions', {
        method: 'POST',
        body: JSON.stringify({ end_user: { id: companyId, display_name: String(req.companyName ?? companyId).slice(0, 120) }, organization: { id: companyId }, tags: { end_user_id: companyId, organization_id: companyId, connected_by: uid }, allowed_integrations: allowed }),
      });
      if (!r.ok) return { status: 502, json: { error: r.json?.error?.message ?? `The connector service said ${r.status}.` } };
      return { status: 200, json: { token: r.json?.data?.token, expiresAt: r.json?.data?.expires_at } };
    }

    const connectionId = String(req.connectionId ?? '');
    if (!connectionId || !ALL.includes(provider)) return { status: 400, json: { error: 'Pick a connection.' } };
    if (!(await ownConnection(env, companyId, connectionId, provider))) return { status: 403, json: { error: 'That connection isn’t your company’s, or it has been removed.' } };

    if (req.action === 'disconnect') {
      const r = await nango(env, `/connection/${encodeURIComponent(connectionId)}?provider_config_key=${encodeURIComponent(provider)}`, { method: 'DELETE' });
      if (!r.ok && r.status !== 404) return { status: 502, json: { error: `The connector service said ${r.status}.` } };
      return { status: 200, json: { disconnected: true } };
    }

    if (req.action === 'check') return { status: 200, json: { connected: true } };

    if (req.action === 'sample') {
      const recipe = RECIPES[provider];
      if (!recipe) return { status: 400, json: { error: `Corprax can’t read records from ${provider} yet: it can be connected, but replay needs one of ${Object.values(RECIPES).map((r) => r.label).join(', ')}.` } };
      const limit = Math.max(1, Math.min(20, Number(req.limit) || 10));
      const call = recipe.request({ limit, sheetId: req.sheetId ? String(req.sheetId).slice(0, 120) : undefined });
      if (!call) return { status: 400, json: { error: 'Say which Google Sheet to use: paste its link.' } };
      const r = await nango(env, `/proxy${call.path}`, {
        method: call.method,
        headers: { 'Connection-Id': connectionId, 'Provider-Config-Key': provider },
        ...(call.body !== undefined && { body: JSON.stringify(call.body) }),
      });
      if (!r.ok) return { status: 502, json: { error: `${recipe.label} said ${r.status}. Reconnect it, or check it has ${recipe.records}.` } };
      // Personal details hidden before anything leaves the server: emails, phone numbers and card numbers
      const records = recipe
        .read(r.json)
        .slice(0, limit)
        .map((rec) => Object.fromEntries(Object.entries(rec).slice(0, 20).map(([k, v]) => [String(k).slice(0, 60), redact(typeof v === 'object' ? JSON.stringify(v) : v)])));
      return { status: 200, json: { records, source: recipe.label, kind: recipe.records, at: new Date().toISOString() } };
    }
    return { status: 400, json: { error: 'Unknown action.' } };
  } catch (err) {
    console.error('[connectors]', err);
    return { status: 502, json: { error: 'Couldn’t reach the connector service. Try again in a moment.' } };
  }
}

export const _test = { redact, RECIPES };

// Live agent calls (server/agentLive.ts)
export const nangoCall = nango;
