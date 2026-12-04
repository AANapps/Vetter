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

// Every workflow, step, agent and tool that can't work, with what's missing, for the red marks (a step is marked too, as a
// map grouped by workflow shows the steps rather than the workflow)
export function brokenItems(model: CompanyModel, ok: Set<string>): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const n of model.nodes) {
    if (n.kind !== 'workflow' && n.kind !== 'agent' && !n.workflowId) continue;
    const missing = notConnected(model, n.id, ok);
    if (missing.length) out.set(n.id, missing);
  }
  // The tools themselves: any tool on the map with no working connection (boards are part of Corprax)
  for (const n of model.nodes) if (isTool(n) && !ok.has(n.id)) out.set(n.id, [n.name]);
  return out;
}

export const notWorkingText = (names: string[]) => `Not working: ${names.slice(0, 3).join(', ')}${names.length > 3 ? ` and ${names.length - 3} more` : ''} ${names.length === 1 ? 'isn’t' : 'aren’t'} connected`;

/**
 * The checklist in an automation's or agent's pop-up (user, 2026-12-03): every tool it uses with its connection
 * (connected, failing, waiting, not set up, or not on the map at all), then what its set-up is missing. Problems
 * first; ok items stay listed so the whole picture is there.
 */
export interface CheckItem {
  key: string;
  label: string;
  state: 'ok' | 'problem' | 'warning';
  detail: string;
  // The tool to connect, when the fix is a connection
  toolId?: string;
  tool?: string;
  // A step with nobody doing it: fixed by picking who does it
  stepId?: string;
  // How to fix it, opened as a small pop-up from the checklist
  fix?: Fix;
}

export type Fix =
  | { type: 'connect'; toolId: string }
  | { type: 'add-tool'; name: string; ownerId: string }
  | { type: 'instructions'; agentId: string }
  | { type: 'handover'; agentId: string }
  | { type: 'tools'; agentId: string }
  | { type: 'test'; agentId: string }
  | { type: 'approval'; agentId: string }
  | { type: 'agent-connection'; agentId: string }
  | { type: 'trigger'; workflowId: string }
  // How it runs (frequency, what it watches, fields): fixed in the pop-up's How it runs section
  | { type: 'run'; workflowId: string }
  | { type: 'assign'; stepId: string; replace?: string };

export function checklist(model: CompanyModel, id: string, connections: Pick<Connection, 'nodeId' | 'status' | 'statusDetail' | 'name'>[]): CheckItem[] {
  const node = model.nodes.find((n) => n.id === id);
  if (!node) return [];
  const byId = (x?: string) => (x ? model.nodes.find((n) => n.id === x) : undefined);
  const items: CheckItem[] = [];
  for (const t of toolsUsed(model, id)) {
    const key = `tool:${t.name}`;
    if (!t.node) {
      items.push({ key, label: t.name, state: 'problem', detail: 'Named in it, but not on your map or connected', tool: t.name, fix: { type: 'add-tool', name: t.name, ownerId: id } });
      continue;
    }
    if (t.node.kind === 'board') {
      items.push({ key, label: t.name, state: 'ok', detail: 'Project manager board: part of Corprax' });
      continue;
    }
    const mine = connections.filter((c) => c.nodeId === t.node!.id);
    const live = mine.find((c) => c.status === 'connected');
    const failed = mine.find((c) => c.status === 'failed');
    const waiting = mine.find((c) => c.status === 'pending' || c.status === 'disconnected');
    const fix: Fix = { type: 'connect', toolId: t.node.id };
    if (live) items.push({ key, label: t.name, state: 'ok', detail: 'Connected' });
    else if (failed) items.push({ key, label: t.name, state: 'problem', detail: `Connection failing${failed.statusDetail ? `: ${failed.statusDetail}` : ''}`, toolId: t.node.id, tool: t.name, fix });
    else if (waiting) items.push({ key, label: t.name, state: 'problem', detail: waiting.status === 'pending' ? 'Connection added but not tested yet' : 'Disconnected', toolId: t.node.id, tool: t.name, fix });
    else items.push({ key, label: t.name, state: 'problem', detail: 'Not connected', toolId: t.node.id, tool: t.name, fix });
  }

  const agentChecks = (a: CompanyNode, prefix = '') => {
    const p = a.agent;
    if (!p) return;
    const who = prefix ? `${a.name}: ` : '';
    if (!(p.instructions ?? '').trim()) items.push({ key: `${a.id}:instr`, label: `${who}Instructions`, state: 'problem', detail: 'No instructions: it doesn’t know how to do the job', fix: { type: 'instructions', agentId: a.id } });
    if (!byId(p.escalatesTo)) items.push({ key: `${a.id}:esc`, label: `${who}Hand-over`, state: 'problem', detail: 'Nobody to hand over to when it can’t or mustn’t act', fix: { type: 'handover', agentId: a.id } });
    if (!p.scopes.length && !toolsUsed(model, a.id).length) items.push({ key: `${a.id}:tools`, label: `${who}Tools`, state: 'warning', detail: 'It has no tools to work with', fix: { type: 'tools', agentId: a.id } });
    if (!p.evaluations.length) items.push({ key: `${a.id}:test`, label: `${who}Tested`, state: 'warning', detail: 'Not tested yet', fix: { type: 'test', agentId: a.id } });
    const ap = p.approval?.state ?? 'draft';
    if (ap !== 'approved') items.push({ key: `${a.id}:appr`, label: `${who}Approved`, state: ap === 'rejected' ? 'problem' : 'warning', detail: ap === 'rejected' ? 'Rejected: change it and ask again' : ap === 'pending' ? 'Waiting for an owner or admin' : 'Draft: an owner or admin approves it after testing', fix: { type: 'approval', agentId: a.id } });
    if (p.origin === 'external' && p.connection !== 'connected') items.push({ key: `${a.id}:conn`, label: `${who}Agent connection`, state: 'problem', detail: `The outside agent is ${CONNECTION_LABELS_LOWER[p.connection]}`, fix: { type: 'agent-connection', agentId: a.id } });
  };

  if (node.kind === 'agent') agentChecks(node);
  if (node.kind === 'workflow') {
    const steps = model.nodes.filter((n) => n.workflowId === id);
    if (!steps.some((n) => n.kind === 'event')) items.push({ key: 'trigger', label: 'Trigger', state: 'problem', detail: 'Nothing starts it', fix: { type: 'trigger', workflowId: id } });
    for (const st of steps.filter((n) => n.kind !== 'event')) {
      const doers = model.edges.filter((e) => e.kind === 'task' && e.target === st.id).map((e) => byId(e.source)).filter(Boolean) as CompanyNode[];
      if (!doers.length) items.push({ key: `step:${st.id}`, label: `Step: ${st.name}`, state: 'warning', detail: 'Nobody on your map is linked to do it', stepId: st.id, fix: { type: 'assign', stepId: st.id } });
      for (const d of doers) if (d.status === 'vacant') items.push({ key: `vac:${st.id}`, label: `Step: ${st.name}`, state: 'problem', detail: `${d.name} is a vacant role`, fix: { type: 'assign', stepId: st.id, replace: d.id } });
    }
    const agents = [...new Map(steps.flatMap((st) => model.edges.filter((e) => e.kind === 'task' && e.target === st.id).map((e) => byId(e.source))).filter((x): x is CompanyNode => x?.kind === 'agent').map((a) => [a.id, a])).values()];
    for (const a of agents) agentChecks(a, a.name);
  }
  const rank = { problem: 0, warning: 1, ok: 2 } as const;
  return items.sort((a, b) => rank[a.state] - rank[b.state]);
}

const CONNECTION_LABELS_LOWER: Record<string, string> = { 'not-configured': 'not set up', disconnected: 'disconnected', pending: 'not tested yet', connected: 'connected', failed: 'failing' };
