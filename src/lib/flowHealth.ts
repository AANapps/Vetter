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

// The tools an agent or workflow uses: an agent's access links and scopes; a workflow's steps' data links and the
// tools of the agents doing its steps
export function toolsUsed(model: CompanyModel, id: string): CompanyNode[] {
  const byId = (x: string) => model.nodes.find((n) => n.id === x);
  const node = byId(id);
  if (!node) return [];
  const out = new Map<string, CompanyNode>();
  const add = (n?: CompanyNode) => isTool(n) && out.set(n.id, n);
  const agentTools = (a: CompanyNode) => {
    for (const s of a.agent?.scopes ?? []) add(byId(s.systemId));
    for (const e of model.edges) if (e.kind === 'access' && e.source === a.id) add(byId(e.target));
  };
  if (node.kind === 'agent') agentTools(node);
  if (node.kind === 'workflow') {
    const steps = new Set(model.nodes.filter((n) => n.workflowId === id).map((n) => n.id));
    for (const e of model.edges) {
      if (e.kind === 'data' && (steps.has(e.target) || steps.has(e.source))) add(byId(steps.has(e.target) ? e.source : e.target));
      if (e.kind === 'task' && steps.has(e.target)) {
        const doer = byId(e.source);
        if (doer?.kind === 'agent') agentTools(doer);
      }
    }
  }
  return [...out.values()];
}

// What stops it working: the tools it uses that aren't connected ([] = nothing in the way)
export function notConnected(model: CompanyModel, id: string, ok: Set<string>): CompanyNode[] {
  return toolsUsed(model, id).filter((t) => !ok.has(t.id));
}

// Every workflow and agent that can't work, with what's missing, for the map's red marks
export function brokenItems(model: CompanyModel, ok: Set<string>): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const n of model.nodes) {
    if (n.kind !== 'workflow' && n.kind !== 'agent') continue;
    const missing = notConnected(model, n.id, ok);
    if (missing.length) out.set(n.id, missing.map((t) => t.name));
  }
  return out;
}

export const notWorkingText = (names: string[]) => `Not working: ${names.slice(0, 3).join(', ')}${names.length > 3 ? ` and ${names.length - 3} more` : ''} ${names.length === 1 ? 'isn’t' : 'aren’t'} connected`;
