// Calls the agent simulator (server/agentSim.ts) for one task. Failures come back as results with an error, so a test
// suite carries on and the report says what couldn't run.
import { aiFetch } from './aiRequest';
import { actingCompany } from './connectors';
import type { AgentSimRequest, AgentSimResult } from './evaluation';

export interface EndpointConnection {
  url: string;
  sealed?: string;
  authHeader?: string;
}

export async function runAgentSim(req: AgentSimRequest, endpoint?: EndpointConnection): Promise<AgentSimResult> {
  try {
    const res = await aiFetch('/api/agent-sim', { ...req, endpoint, companyId: actingCompany() });
    const json = await res.json().catch(() => ({}));
    if (res.status === 402) return { outcome: 'not-configured', summary: 'Your company is out of AI credit.', actions: [], latencyMs: 0, error: 'no-credit' };
    if (!res.ok) return { outcome: 'failed', summary: '', actions: [], latencyMs: 0, error: json.error ?? `HTTP ${res.status}` };
    return json as AgentSimResult;
  } catch (e) {
    return { outcome: 'failed', summary: '', actions: [], latencyMs: 0, error: (e as Error).message };
  }
}
