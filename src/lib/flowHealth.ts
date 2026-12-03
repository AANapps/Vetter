/**
 * Is it working? (user, 2026-12-03): an automation or agent that uses a tool Corprax isn't connected to (WhatsApp with
 * no connection) can't work, and shows a red "not working" mark on the map and in the lists, naming what to connect.
 * A tool works once it has a connection that passed a real test (Data & Integrations, src/lib/integrations.ts);
 * Project manager boards are part of Corprax, so they always work. Pure.
 */
import type { CompanyModel, CompanyNode } from './companyModel';
import { NODE_KINDS } from './companyModel';
import type { Connection } from './integrations';

const isTool = (n?: CompanyNode): n is CompanyNode => !!n && NODE_KINDS[n.kind]?.cls === 'system';

export function connectedTools(model: CompanyModel, connections: Pick<Connection, 'nodeId' | 'status'>[]): Set<string> {
  const ok = new Set(connections.filter((c) => c.status === 'connected' && c.nodeId).map((c) => c.nodeId!));
  for (const n of model.nodes) if (n.kind === 'board') ok.add(n.id);
  return ok;
}

// Tools people name in a step or an agent's instructions without the tool being on the map ("Send a WhatsApp
// message"): still a tool it needs, so still not working until it is connected
export const KNOWN_TOOLS = ['WhatsApp', 'Telegram', 'SMS', 'Twilio', 'Slack', 'Microsoft Teams', 'Outlook', 'Gmail', 'Google Calendar', 'Google Sheets', 'Google Drive', 'Google Docs', 'Excel', 'SharePoint', 'OneDrive', 'Dropbox', 'Notion', 'Airtable', 'HubSpot', 'Salesforce', 'Pipedrive', 'Zendesk', 'Freshdesk', 'Intercom', 'Xero', 'QuickBooks', 'Sage', 'Stripe', 'PayPal', 'Shopify', 'WooCommerce', 'Mailchimp', 'Klaviyo', 'Jira', 'Asana', 'Trello', 'monday.com', 'ClickUp', 'Calendly', 'Zoom', 'DocuSign', 'BambooHR', 'Okta', 'LinkedIn', 'Facebook', 'Instagram', 'TikTok', 'Buffer', 'WordPress', 'Expensify', 'Power BI', 'Tableau'];
const escape = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const mentions = (text: string, name: string) => name.length >= 3 && new RegExp(`(^|[^a-z0-9])${escape(name.toLowerCase())}([^a-z0-9]|$)`).test(text.toLowerCase());

// The tools an agent or workflow uses, by name with the map item when there is one: every link between it (or its
// steps, or the agents doing its steps) and a tool on the map, an agent's scopes, and tools named in their wording
export function toolsUsed(model: CompanyModel, id: string): { name: string; node?: CompanyNode }[] {
  const byId = (x: string) => model.nodes.find((n) => n.id === x);
  const node = byId(id);
  if (!node) return [];
  const out = new Map<string, { name: string; node?: CompanyNode }>();
  const add = (n?: CompanyNode) => isTool(n) && out.set(n.name.trim().toLowerCase(), { name: n.name, node: n });
  const tools = model.nodes.filter(isTool);
  const texts: string[] = [];
  const linkedTo = (ids: Set<string>) => {
    for (const e of model.edges) {
      if (ids.has(e.source)) add(byId(e.target));
      if (ids.has(e.target)) add(byId(e.source));
    }
  };
  const agentTools = (a: CompanyNode) => {
    for (const s of a.agent?.scopes ?? []) add(byId(s.systemId));
    linkedTo(new Set([a.id]));
    texts.push(a.name, a.description, a.agent?.purpose ?? '', a.agent?.instructions ?? '', ...(a.agent?.triggers ?? []));
  };
  if (node.kind === 'agent') agentTools(node);
  if (node.kind === 'workflow' || node.workflowId) {
    // A workflow: all its steps; a step: just itself
    const steps = node.kind === 'workflow' ? model.nodes.filter((n) => n.workflowId === id) : [node];
    const ids = new Set([id, ...steps.map((n) => n.id)]);
    linkedTo(ids);
    if (node.kind === 'workflow') texts.push(node.description, ...Object.values(node.metadata));
    texts.push(...steps.flatMap((st) => [st.name, st.description, ...Object.values(st.metadata)]));
    for (const e of model.edges) {
      if (ids.has(e.target) && e.kind === 'task') {
        const doer = byId(e.source);
        if (doer?.kind === 'agent') agentTools(doer);
      }
      if (ids.has(e.source) || ids.has(e.target)) texts.push(e.label ?? '', e.description ?? '', e.trigger ?? '', ...(e.data ?? []));
    }
  }
  const text = texts.filter(Boolean).join(' \n ');
  for (const t of tools) if (!out.has(t.name.trim().toLowerCase()) && mentions(text, t.name)) add(t);
  for (const k of KNOWN_TOOLS) if (!out.has(k.toLowerCase()) && mentions(text, k)) out.set(k.toLowerCase(), { name: k });
  return [...out.values()];
}

// What stops it working: the tools it uses with no tested connection, or not on the map at all ([] = nothing)
export function notConnected(model: CompanyModel, id: string, ok: Set<string>): string[] {
  return toolsUsed(model, id)
    .filter((t) => !t.node || !ok.has(t.node.id))
    .map((t) => t.name);
}

// Every workflow, step and agent that can't work, with what's missing, for the red marks (a step is marked too, as a
// map grouped by workflow shows the steps rather than the workflow)
export function brokenItems(model: CompanyModel, ok: Set<string>): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const n of model.nodes) {
    if (n.kind !== 'workflow' && n.kind !== 'agent' && !n.workflowId) continue;
    const missing = notConnected(model, n.id, ok);
    if (missing.length) out.set(n.id, missing);
  }
  return out;
}

export const notWorkingText = (names: string[]) => `Not working: ${names.slice(0, 3).join(', ')}${names.length > 3 ? ` and ${names.length - 3} more` : ''} ${names.length === 1 ? 'isn’t' : 'aren’t'} connected`;
