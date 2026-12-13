/**
 * One-click connections to the tools a company uses (server/connectors.ts, through Nango). The company presses Connect,
 * signs in to the tool in Nango's window, and the connection is saved here (companies/{id}/mapTools) with an access
 * log. Read-only: Corprax reads a few recent records to replay real cases, and writes nothing to the tool.
 *
 * Revoking: Disconnect here deletes the token at Nango; the company can also remove Corprax in the tool's own settings
 * (Google account → Security → Third-party access; Microsoft My Apps; each app's integrations page). Connections not
 * used for 90 days are disconnected the next time someone opens the map.
 */
import { aiFetch } from './aiRequest';

export interface ToolInfo {
  id: string;
  label: string;
  // What it's for, in a few words
  blurb: string;
  // Can Corprax read records from it for replay?
  readable: boolean;
  // Waiting on the tool's own review before Corprax can offer it
  held?: string;
}

// Kept in step with server/connectors.ts and server/mapAgent.ts
export const TOOLS: ToolInfo[] = [
  { id: 'outlook', label: 'Outlook', blurb: 'Email', readable: true },
  { id: 'gmail', label: 'Gmail', blurb: 'Email', readable: false, held: 'Coming after Google’s security review' },
  { id: 'google-sheet', label: 'Google Sheets', blurb: 'Spreadsheets', readable: true },
  { id: 'google-drive', label: 'Google Drive', blurb: 'Files', readable: false },
  { id: 'monday', label: 'monday.com', blurb: 'Boards and projects', readable: true },
  { id: 'hubspot', label: 'HubSpot', blurb: 'CRM and tickets', readable: true },
  { id: 'zendesk', label: 'Zendesk', blurb: 'Support tickets', readable: true },
  { id: 'jira', label: 'Jira', blurb: 'Issues', readable: true },
  { id: 'slack', label: 'Slack', blurb: 'Messages', readable: false },
  { id: 'microsoft-teams', label: 'Microsoft Teams', blurb: 'Messages', readable: false },
  { id: 'salesforce', label: 'Salesforce', blurb: 'CRM', readable: false },
  { id: 'notion', label: 'Notion', blurb: 'Docs', readable: false },
  { id: 'asana', label: 'Asana', blurb: 'Projects', readable: false },
  { id: 'airtable', label: 'Airtable', blurb: 'Tables', readable: false },
  { id: 'xero', label: 'Xero', blurb: 'Accounts', readable: false },
  { id: 'quickbooks', label: 'QuickBooks', blurb: 'Accounts', readable: false },
  { id: 'shopify', label: 'Shopify', blurb: 'Shop', readable: false },
];
export const toolById = (id: string) => TOOLS.find((t) => t.id === id);

export interface ToolConnection {
  id: string;
  provider: string;
  // Nango's connection id
  connectionId: string;
  label: string;
  // The system on the map it belongs to, when there is one
  nodeId?: string;
  status: 'connected' | 'disconnected';
  access: 'read-only';
  connectedAt: string;
  connectedBy: string;
  lastUsed: string;
  // What was read and when, newest first: the company's access log
  log: { at: string; by: string; event: string }[];
  createdBy?: string;
}

export const EXPIRY_DAYS = 90;
export const isStale = (c: ToolConnection, now = Date.now()) => c.status === 'connected' && now - new Date(c.lastUsed || c.connectedAt).getTime() > EXPIRY_DAYS * 86400_000;
export const withLog = (c: ToolConnection, by: string, event: string): ToolConnection => ({ ...c, log: [{ at: new Date().toISOString(), by, event }, ...c.log].slice(0, 200) });

// The company whose map is open: a Corprax admin has no company of their own, so the server acts for this one
let acting: string | undefined;
export const setActingCompany = (id: string | undefined) => void (acting = id);
export const actingCompany = () => acting;

async function post(payload: unknown) {
  const res = await aiFetch('/api/connectors', { ...(payload as object), companyId: acting });
  const json = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, json };
}

export async function connectorsReady(): Promise<boolean> {
  const r = await post({ action: 'status' }).catch(() => null);
  return !!r?.json?.ready;
}

// Opens Nango's Connect window for one tool; resolves with the new connection, or null if they closed it
export async function connectTool(provider: string, companyName: string): Promise<{ connectionId: string } | { error: string } | null> {
  const r = await post({ action: 'session', provider, companyName });
  if (!r.ok) return { error: r.json.error === 'not-configured' ? r.json.detail : r.json.error ?? `HTTP ${r.status}` };
  const { default: Nango } = await import('@nangohq/frontend');
  return new Promise((resolve) => {
    let done = false;
    const finish = (v: { connectionId: string } | { error: string } | null) => {
      if (done) return;
      done = true;
      resolve(v);
    };
    const ui = new Nango().openConnectUI({
      detectClosedAuthWindow: true,
      themeOverride: 'light',
      onEvent: (event) => {
        if (event.type === 'connect') {
          finish({ connectionId: event.payload.connectionId });
          ui.close();
        } else if (event.type === 'error') finish({ error: event.payload.errorMessage });
        else if (event.type === 'close') finish(null);
      },
    });
    ui.setSessionToken(r.json.token);
  });
}

export async function disconnectTool(c: ToolConnection): Promise<string | null> {
  const r = await post({ action: 'disconnect', provider: c.provider, connectionId: c.connectionId });
  return r.ok ? null : r.json.error ?? `HTTP ${r.status}`;
}

export interface Sample {
  records: Record<string, string>[];
  source: string;
  kind: string;
  at: string;
}

export async function readSample(c: ToolConnection, opts: { limit?: number; sheetId?: string } = {}): Promise<Sample | { error: string }> {
  const r = await post({ action: 'sample', provider: c.provider, connectionId: c.connectionId, limit: opts.limit ?? 10, sheetId: opts.sheetId });
  if (!r.ok) return { error: r.json.error === 'not-configured' ? r.json.detail : r.json.error ?? `HTTP ${r.status}` };
  return r.json as Sample;
}

// A Google Sheet's id from its link (or the id itself)
export const sheetIdOf = (text: string) => text.match(/\/spreadsheets\/d\/([\w-]{20,})/)?.[1] ?? (/^[\w-]{20,}$/.test(text.trim()) ? text.trim() : undefined);
