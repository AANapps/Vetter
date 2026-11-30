/**
 * Agent adapters: the provider-independent way Corprax connects to AI agents. The company model only stores an
 * agent's adapter kind, provider name and scopes (src/lib/companyModel.ts AgentProfile); the adapter does the talking.
 *
 * Phase 1 declares the contract and the catalogue so the map can show each agent's honest connection state. Nothing
 * here calls anything: running agents, the simulator and evaluations come in Phase 3, credentials (stored and used on
 * the server only, never in the browser) in Phase 4, external agent interfaces in Phase 5. See docs/company-model.md.
 */
import type { AgentAdapterKind, AgentScope } from './companyModel';

export interface AdapterDescriptor {
  kind: AgentAdapterKind;
  label: string;
  blurb: string;
  // What the server needs before this adapter can connect. Secrets are named, never stored or shown here.
  serverRequires: string[];
  // Which phase makes it live
  phase: 3 | 4 | 5;
}

export const ADAPTERS: Record<AgentAdapterKind, AdapterDescriptor> = {
  'model-provider': {
    kind: 'model-provider',
    label: 'Model provider',
    blurb: 'An in-house agent: Corprax runs its instructions and tools on a model from any provider (Anthropic, OpenAI, Google, open models).',
    serverRequires: ['Provider API key, stored server-side', 'Model and version pin'],
    phase: 3,
  },
  'agent-endpoint': {
    kind: 'agent-endpoint',
    label: 'External agent endpoint',
    blurb: "Someone else's agent reached over HTTPS: Corprax sends it the task and scenario and records what it does.",
    serverRequires: ['Endpoint URL', 'Auth token or OAuth client, stored server-side', 'Allow-list of tools it may call'],
    phase: 5,
  },
  'mcp-server': {
    kind: 'mcp-server',
    label: 'MCP server',
    blurb: 'An agent or toolset exposed over the Model Context Protocol, with its tools mapped to systems on the map.',
    serverRequires: ['Server URL', 'Credentials, stored server-side', 'Tool-to-system mapping'],
    phase: 5,
  },
};

// The contract every adapter will implement (Phase 3+). Kept here so the simulator, evaluator and studio are built
// against one interface. An adapter may only reach systems within the scopes it is given: the sandbox enforces it.
export interface AgentStepRequest {
  agentId: string;
  // Sandbox run, never production unless explicitly authorised execution is configured
  runId: string;
  mode: 'simulated' | 'production';
  task: string;
  context: Record<string, unknown>;
  scopes: AgentScope[];
}

export interface AgentAction {
  at: string;
  type: 'tool-call' | 'message' | 'escalation' | 'decision' | 'error';
  systemId?: string;
  input?: unknown;
  output?: unknown;
  note?: string;
}

export interface AgentStepResult {
  actions: AgentAction[];
  outcome: 'completed' | 'escalated' | 'failed' | 'refused';
  latencyMs: number;
  // Provider-reported cost, when known; never estimated here
  costUsd?: number;
}

export interface AgentAdapter {
  kind: AgentAdapterKind;
  connect(agentId: string): Promise<{ state: 'connected' | 'failed'; detail?: string }>;
  step(req: AgentStepRequest): Promise<AgentStepResult>;
}
