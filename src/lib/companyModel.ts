/**
 * Corprax company model: the canonical, provider-independent description of how a company operates. Every screen
 * (the Company Map now; workflows, simulations, agent evaluation, forecasting and job simulations later) reads this
 * one structure. Nothing here depends on an LLM provider: AI agents are entities like people and systems, and the
 * provider they run on is a field of their profile.
 *
 * Phase 1 (2026-11-30): the types, a demo company (src/data/demoCompany.ts) and the pure queries the map uses (views,
 * filters, search, neighbours, structural checks). Saving, editing and permissions enforced on the server are Phase 2.
 * See docs/company-model.md.
 */

// ---------------------------------------------------------------------------------------------------------------
// Entities
// ---------------------------------------------------------------------------------------------------------------

export type NodeKind =
  | 'company'
  | 'department'
  | 'team'
  | 'employee'
  | 'role'
  | 'agent'
  | 'workflow'
  | 'task'
  | 'decision'
  | 'approval'
  | 'application'
  | 'database'
  | 'api'
  | 'integration'
  | 'external'
  | 'document'
  | 'event'
  | 'kpi'
  // A Project manager board, synced onto the map (src/lib/boardsOnMap.ts)
  | 'board';

// The broad class of an entity. Humans, agents and systems are always told apart on screen.
export type EntityClass = 'org' | 'human' | 'agent' | 'process' | 'system' | 'info';

export const NODE_KINDS: Record<NodeKind, { label: string; plural: string; cls: EntityClass }> = {
  company: { label: 'Company', plural: 'Company', cls: 'org' },
  department: { label: 'Department', plural: 'Departments', cls: 'org' },
  team: { label: 'Team', plural: 'Teams', cls: 'org' },
  employee: { label: 'Employee', plural: 'Employees', cls: 'human' },
  role: { label: 'Job role', plural: 'Job roles', cls: 'human' },
  agent: { label: 'AI agent', plural: 'AI agents', cls: 'agent' },
  workflow: { label: 'Workflow', plural: 'Workflows', cls: 'process' },
  task: { label: 'Task', plural: 'Tasks', cls: 'process' },
  decision: { label: 'Decision', plural: 'Decisions', cls: 'process' },
  approval: { label: 'Approval', plural: 'Approvals', cls: 'process' },
  event: { label: 'Event', plural: 'Events', cls: 'process' },
  application: { label: 'Application', plural: 'Applications', cls: 'system' },
  database: { label: 'Database', plural: 'Databases', cls: 'system' },
  api: { label: 'API', plural: 'APIs', cls: 'system' },
  integration: { label: 'Integration', plural: 'Integrations', cls: 'system' },
  external: { label: 'External service', plural: 'External services', cls: 'system' },
  document: { label: 'Document', plural: 'Documents', cls: 'info' },
  kpi: { label: 'KPI', plural: 'KPIs', cls: 'info' },
  board: { label: 'Board', plural: 'Boards', cls: 'system' },
};

export const CLASS_LABELS: Record<EntityClass, string> = {
  org: 'Organisation',
  human: 'People',
  agent: 'AI agents',
  process: 'Process',
  system: 'Systems & data',
  info: 'Documents & KPIs',
};

// How sure we are that a fact is true. Only a person can make something confirmed; anything read from a document or
// system starts as inferred, and nothing inferred is treated as fact until someone confirms it.
export type Verification = 'confirmed' | 'inferred' | 'unverified' | 'outdated';

export const VERIFICATION_LABELS: Record<Verification, string> = {
  confirmed: 'Confirmed',
  inferred: 'Inferred',
  unverified: 'Unverified',
  outdated: 'Outdated',
};

// Whether the thing is running today
export type NodeStatus = 'active' | 'pilot' | 'planned' | 'degraded' | 'vacant' | 'retired';

// Where a fact came from. 'demo' is the made-up demonstration company and is always labelled as such.
export interface Provenance {
  // 'prompt': drafted by Corprax's AI from what someone typed (src/lib/mapAgent.ts), inferred until confirmed
  kind: 'demo' | 'manual' | 'document' | 'integration' | 'prompt';
  label: string;
  // 0–1, only for facts a machine extracted (documents, integrations)
  confidence?: number;
  // The words in the source it came from
  evidence?: string;
}

// The company-side roles Corprax knows. Candidates never see the operational model (Phase 5 gives them sandboxes).
export type AccessRole = 'owner' | 'admin' | 'manager' | 'employee' | 'developer' | 'agent' | 'candidate';

export interface Permissions {
  view: AccessRole[];
  edit: AccessRole[];
}

// ---------------------------------------------------------------------------------------------------------------
// AI agents: connected through adapters, so any provider or external agent system can sit on the map
// ---------------------------------------------------------------------------------------------------------------

// How Corprax talks to an agent. Model providers run an in-house agent's instructions; endpoints and MCP servers
// are someone else's agent that Corprax calls. Credentials always live on the server (Phase 4), never in the browser.
export type AgentAdapterKind = 'model-provider' | 'agent-endpoint' | 'mcp-server';

export type ConnectionState = 'not-configured' | 'disconnected' | 'pending' | 'connected' | 'failed';

export const CONNECTION_LABELS: Record<ConnectionState, string> = {
  'not-configured': 'Not configured',
  disconnected: 'Disconnected',
  pending: 'Pending',
  connected: 'Connected',
  failed: 'Failed',
};

export interface AgentScope {
  // The system node the agent can reach
  systemId: string;
  access: 'read' | 'write';
  // What exactly, e.g. "tickets", "refunds ≤ £250"
  detail: string;
}

export interface AgentProfile {
  origin: 'in-house' | 'external';
  adapter: AgentAdapterKind;
  // e.g. "Anthropic", "OpenAI", "Vendor endpoint"; the provider is a field, never baked into the model
  provider: string;
  model?: string;
  version: string;
  purpose: string;
  // How it should behave: what it does, rules it follows, when it stops and hands over (the Agent Studio writes this)
  instructions?: string;
  // Before an in-house agent may be deployed, an owner or administrator approves this version (enforced in rules)
  approval?: { state: 'draft' | 'pending' | 'approved' | 'rejected'; by?: string; at?: string; note?: string; version?: string };
  // What starts it: an event node id or a description
  triggers: string[];
  scopes: AgentScope[];
  // Who it hands over to when it can't or mustn't act: a person or role node id
  escalatesTo?: string;
  // The live connection. Demo agents are never connected: nothing is called.
  connection: ConnectionState;
  // For an external agent endpoint: the connection (Data & Integrations) holding its address and sealed credentials
  connectionId?: string;
  // Test suites and runs arrive with the simulator (Phase 3); until then there are none and none are shown
  evaluations: AgentEvaluationRef[];
}

export interface AgentEvaluationRef {
  suiteId: string;
  runId: string;
  // Simulated runs are never shown as production results
  mode: 'simulated' | 'production';
  at: string;
}

// ---------------------------------------------------------------------------------------------------------------
// Nodes and edges
// ---------------------------------------------------------------------------------------------------------------

export interface CompanyNode {
  id: string;
  kind: NodeKind;
  name: string;
  description: string;
  // The node id of the person, role or department that owns it
  ownerId?: string;
  status: NodeStatus;
  verification: Verification;
  source: Provenance;
  permissions: Permissions;
  metadata: Record<string, string>;
  // The department it sits in (people, teams, systems a department owns)
  departmentId?: string;
  // The workflow a step belongs to (task, decision, approval, event)
  workflowId?: string;
  agent?: AgentProfile;
  // Who confirmed it and when, once a person has
  confirmedBy?: string;
  confirmedAt?: string;
  updatedAt: string;
}

// The four flows the brief asks to tell apart, and two structural links:
// reporting (who reports to whom), task (work handed to or done by someone), control (the order of steps and the
// branches of decisions), data (information moving), access (an actor using a system), assignment (a person or
// agent filling a job role).
export type EdgeKind = 'reporting' | 'task' | 'control' | 'data' | 'access' | 'assignment';

export const EDGE_KINDS: Record<EdgeKind, { label: string; blurb: string }> = {
  reporting: { label: 'Reporting', blurb: 'Who reports to whom' },
  task: { label: 'Task flow', blurb: 'Work done by or handed to someone' },
  control: { label: 'Control flow', blurb: 'Order of steps and decision branches' },
  data: { label: 'Data flow', blurb: 'Information moving between things' },
  access: { label: 'System access', blurb: 'A person or agent using a system' },
  assignment: { label: 'Holds role', blurb: 'A person or agent filling a job role' },
};

export interface CompanyEdge {
  id: string;
  source: string;
  target: string;
  kind: EdgeKind;
  label?: string;
  description?: string;
  // What moves along it
  data?: string[];
  trigger?: string;
  frequency?: string;
  // Other node ids it relies on
  dependencies?: string[];
  // For access edges
  access?: 'read' | 'write' | 'read-write';
  // A make.com-style filter on an automation's route (src/lib/appCatalog.ts); label is its short text
  filter?: { label: string; groups: { field: string; op: string; value: string }[][]; fallback?: boolean };
  permissions: Permissions;
  verification: Verification;
  provenance: Provenance;
  confirmedBy?: string;
  confirmedAt?: string;
}

export interface CompanyModel {
  id: string;
  name: string;
  // True for made-up demonstration data: the UI must say so wherever it is shown
  demo: boolean;
  version: number;
  updatedAt: string;
  nodes: CompanyNode[];
  edges: CompanyEdge[];
}

// ---------------------------------------------------------------------------------------------------------------
// Who may see the map
// ---------------------------------------------------------------------------------------------------------------

// The app's own roles: companies and the Corprax team see the map; candidates never do
export const canViewCompanyMap = (appRole: 'candidate' | 'recruiter' | 'admin') => appRole !== 'candidate';

// The roles people at a company hold on its map (agents and candidates never edit it). Stored per company
// (companies/{id}/mapRoles/{uid}); the owner is whoever owns the company. Enforced by firestore.rules.
export type MapRole = 'owner' | 'admin' | 'manager' | 'employee' | 'developer';
export const MAP_ROLES: Record<MapRole, { label: string; blurb: string }> = {
  owner: { label: 'Owner', blurb: 'Everything, including roles. The person who owns the company account.' },
  admin: { label: 'Administrator', blurb: 'Everything on the map, including roles and permissions.' },
  manager: { label: 'Manager', blurb: 'Edits organisation and processes; views systems and agents.' },
  developer: { label: 'Developer', blurb: 'Edits systems, data, integrations and AI agents.' },
  employee: { label: 'Employee', blurb: 'Views the organisation and processes. Cannot edit.' },
};
export const EDITING_ROLES: MapRole[] = ['owner', 'admin', 'manager', 'developer'];

// What a new entity of each kind may be seen and changed by, before anyone adjusts it. Owner and admin are always in.
const PERMS = {
  org: { view: ['owner', 'admin', 'manager', 'employee', 'developer'], edit: ['owner', 'admin', 'manager'] },
  people: { view: ['owner', 'admin', 'manager'], edit: ['owner', 'admin', 'manager'] },
  process: { view: ['owner', 'admin', 'manager', 'employee', 'developer'], edit: ['owner', 'admin', 'manager'] },
  system: { view: ['owner', 'admin', 'manager', 'developer'], edit: ['owner', 'admin', 'developer'] },
  agent: { view: ['owner', 'admin', 'manager', 'developer'], edit: ['owner', 'admin', 'developer'] },
  finance: { view: ['owner', 'admin', 'manager'], edit: ['owner', 'admin', 'manager'] },
} satisfies Record<string, Permissions>;

export const DEFAULT_PERMISSIONS: Record<NodeKind, Permissions> = {
  company: PERMS.org,
  department: PERMS.org,
  team: PERMS.org,
  employee: PERMS.people,
  role: PERMS.org,
  agent: PERMS.agent,
  workflow: PERMS.process,
  task: PERMS.process,
  decision: PERMS.process,
  approval: PERMS.process,
  event: PERMS.process,
  application: PERMS.system,
  database: PERMS.system,
  api: PERMS.system,
  integration: PERMS.system,
  external: PERMS.system,
  document: PERMS.process,
  kpi: PERMS.finance,
  board: PERMS.process,
};

export const DEFAULT_EDGE_PERMISSIONS: Record<EdgeKind, Permissions> = {
  reporting: PERMS.org,
  assignment: PERMS.org,
  task: PERMS.process,
  control: PERMS.process,
  data: PERMS.system,
  access: PERMS.system,
};

export const canEditEntity = (role: MapRole | undefined, perm: Permissions) => !!role && (role === 'owner' || role === 'admin' || perm.edit.includes(role));
export const canViewEntity = (role: MapRole | undefined, perm: Permissions) => !!role && (role === 'owner' || role === 'admin' || perm.view.includes(role));

// Short random ids, prefixed by kind so they read well in the audit log
export const newId = (prefix: string) => `${prefix}-${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36).slice(-3)}`;

export const canSee = (perm: Permissions, role: AccessRole) => perm.view.includes(role);
export const canEdit = (perm: Permissions, role: AccessRole) => perm.edit.includes(role);

// ---------------------------------------------------------------------------------------------------------------
// Views and filters
// ---------------------------------------------------------------------------------------------------------------

export type MapView = 'team' | 'all' | 'org' | 'process' | 'systems';

export const MAP_VIEWS: Record<MapView, { label: string; blurb: string; kinds: NodeKind[] | 'all'; edges: EdgeKind[] | 'all' }> = {
  // Who works where (user, 2026-12-14): every person, role and agent linked to each department they're in, and the
  // processes each department runs
  team: {
    label: 'Team',
    blurb: 'Every person and AI agent linked to the departments they work in, and the processes each runs',
    kinds: ['department', 'employee', 'agent', 'workflow'],
    edges: ['assignment', 'task'],
  },
  all: { label: 'Everything', blurb: 'The whole operating model', kinds: 'all', edges: 'all' },
  org: {
    label: 'Organisation',
    blurb: 'Departments, teams, people, roles and agents, by reporting line',
    kinds: ['company', 'department', 'team', 'employee', 'role', 'agent'],
    edges: ['reporting', 'assignment'],
  },
  process: {
    label: 'Processes',
    blurb: 'Workflows step by step, and who or what does each step',
    kinds: ['workflow', 'event', 'task', 'decision', 'approval', 'employee', 'role', 'agent', 'kpi', 'document'],
    edges: ['control', 'task', 'data'],
  },
  systems: {
    label: 'Systems & data',
    blurb: 'Applications, databases, APIs and who uses them',
    kinds: ['application', 'database', 'api', 'integration', 'external', 'agent', 'employee'],
    edges: ['data', 'access'],
  },
};

export interface MapFilters {
  view: MapView;
  // Empty means all
  kinds: NodeKind[];
  departments: string[];
  verification: Verification[];
  edgeKinds: EdgeKind[];
  workflowId?: string;
  // One person (or agent): them, the departments they're in and everything they're linked to
  personId?: string;
}

export const emptyFilters = (view: MapView = 'team'): MapFilters => ({ view, kinds: [], departments: [], verification: [], edgeKinds: [] });

// ---- Who works where: a person, role, agent or app can be in several departments ----
// Their own department (departmentId) plus each department they're linked to with a "works in" link
export const WORKS_IN = 'works in';
export const isMembership = (model: CompanyModel, e: CompanyEdge) => e.kind === 'assignment' && nodeById(model, e.target)?.kind === 'department';
export function departmentsOf(model: CompanyModel, id: string): string[] {
  const n = nodeById(model, id);
  if (!n || n.kind === 'department') return n ? [n.id] : [];
  const out = new Set<string>(n.departmentId && nodeById(model, n.departmentId) ? [n.departmentId] : []);
  for (const e of model.edges) if (e.source === id && isMembership(model, e)) out.add(e.target);
  return [...out];
}
export const membersOf = (model: CompanyModel, deptId: string) => model.nodes.filter((n) => n.id !== deptId && departmentsOf(model, n.id).includes(deptId)).map((n) => n.id);

// The links the Team view draws for someone's own department, where no "works in" link was saved
const MEMBER_KINDS = new Set<NodeKind>(['employee', 'role', 'agent', 'team']);
function departmentLinks(model: CompanyModel): CompanyEdge[] {
  const out: CompanyEdge[] = [];
  for (const n of model.nodes) {
    if (!n.departmentId || n.departmentId === n.id || !nodeById(model, n.departmentId)) continue;
    if (model.edges.some((e) => e.source === n.id && e.target === n.departmentId && e.kind === 'assignment')) continue;
    const runs = n.kind === 'workflow';
    if (!MEMBER_KINDS.has(n.kind) && !runs) continue;
    out.push({
      id: `dept:${n.id}`,
      source: runs ? n.departmentId : n.id,
      target: runs ? n.id : n.departmentId,
      kind: runs ? 'task' : 'assignment',
      label: runs ? 'runs' : WORKS_IN,
      permissions: DEFAULT_EDGE_PERMISSIONS.assignment,
      verification: n.verification,
      provenance: { kind: 'manual', label: 'Their department' },
    });
  }
  return out;
}

export interface Graph {
  nodes: CompanyNode[];
  edges: CompanyEdge[];
}

// The part of the model a view and its filters show. Edges only appear when both ends do; in the process view,
// people, roles and agents only appear if they take part in a workflow step, so the view stays about the process.
export function visibleGraph(model: CompanyModel, f: MapFilters): Graph {
  const view = MAP_VIEWS[f.view] ?? MAP_VIEWS.team;
  const allEdges = f.view === 'team' ? [...model.edges, ...departmentLinks(model)] : model.edges;
  const edgeKindOk = (k: EdgeKind) => (view.edges === 'all' || view.edges.includes(k)) && (f.edgeKinds.length === 0 || f.edgeKinds.includes(k));
  let nodes = model.nodes.filter(
    (n) =>
      (view.kinds === 'all' || view.kinds.includes(n.kind)) &&
      (f.kinds.length === 0 || f.kinds.includes(n.kind)) &&
      (f.verification.length === 0 || f.verification.includes(n.verification)) &&
      (f.departments.length === 0 || f.departments.includes(n.id) || departmentsOf(model, n.id).some((d) => f.departments.includes(d)))
  );

  if (f.personId) {
    const keep = new Set<string>([f.personId, ...departmentsOf(model, f.personId)]);
    for (const e of allEdges) {
      if (e.source === f.personId) keep.add(e.target);
      if (e.target === f.personId) keep.add(e.source);
    }
    nodes = nodes.filter((n) => keep.has(n.id));
  }

  if (f.workflowId) {
    const steps = new Set(model.nodes.filter((n) => n.workflowId === f.workflowId || n.id === f.workflowId).map((n) => n.id));
    const touching = new Set<string>(steps);
    for (const e of model.edges) {
      if (steps.has(e.source)) touching.add(e.target);
      if (steps.has(e.target)) touching.add(e.source);
    }
    nodes = nodes.filter((n) => touching.has(n.id));
  }

  if (f.view === 'process' || f.view === 'systems') {
    // Actors (and in Systems, roles) only when they connect to something process- or system-like that is shown
    const anchor = new Set(nodes.filter((n) => !isActor(n)).map((n) => n.id));
    const linked = new Set<string>();
    for (const e of allEdges) {
      if (!edgeKindOk(e.kind)) continue;
      if (anchor.has(e.source)) linked.add(e.target);
      if (anchor.has(e.target)) linked.add(e.source);
    }
    nodes = nodes.filter((n) => !isActor(n) || linked.has(n.id));
  }

  const ids = new Set(nodes.map((n) => n.id));
  const edges = allEdges.filter((e) => ids.has(e.source) && ids.has(e.target) && edgeKindOk(e.kind));
  return { nodes, edges };
}

const isActor = (n: CompanyNode) => n.kind === 'employee' || n.kind === 'role' || n.kind === 'agent';

// ---------------------------------------------------------------------------------------------------------------
// Lookups
// ---------------------------------------------------------------------------------------------------------------

export const nodeById = (model: CompanyModel, id: string | undefined) => (id ? model.nodes.find((n) => n.id === id) : undefined);

export interface Neighbourhood {
  incoming: { edge: CompanyEdge; node: CompanyNode }[];
  outgoing: { edge: CompanyEdge; node: CompanyNode }[];
}

export function neighbours(model: CompanyModel, id: string): Neighbourhood {
  const out: Neighbourhood = { incoming: [], outgoing: [] };
  for (const e of model.edges) {
    if (e.target === id) {
      const node = nodeById(model, e.source);
      if (node) out.incoming.push({ edge: e, node });
    }
    if (e.source === id) {
      const node = nodeById(model, e.target);
      if (node) out.outgoing.push({ edge: e, node });
    }
  }
  return out;
}

// Inputs are what flows in (data and control), outputs what flows out
export function inputsOutputs(model: CompanyModel, id: string) {
  const nb = neighbours(model, id);
  const flow = (k: EdgeKind) => k === 'data' || k === 'control' || k === 'task';
  return {
    inputs: nb.incoming.filter((x) => flow(x.edge.kind)),
    outputs: nb.outgoing.filter((x) => flow(x.edge.kind)),
  };
}

// Everything one hop away, for highlighting
export function connectedIds(model: CompanyModel, id: string): Set<string> {
  const ids = new Set([id]);
  for (const e of model.edges) {
    if (e.source === id) ids.add(e.target);
    if (e.target === id) ids.add(e.source);
  }
  return ids;
}

// Search names, kinds, descriptions, owners and metadata. Best matches first: name starts with, name contains, the rest.
export function searchNodes(model: CompanyModel, query: string, limit = 12): CompanyNode[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const scored: { n: CompanyNode; s: number }[] = [];
  for (const n of model.nodes) {
    const name = n.name.toLowerCase();
    const owner = nodeById(model, n.ownerId)?.name.toLowerCase() ?? '';
    const hay = `${NODE_KINDS[n.kind].label} ${n.description} ${owner} ${Object.values(n.metadata).join(' ')} ${n.agent?.provider ?? ''}`.toLowerCase();
    const s = name.startsWith(q) ? 3 : name.includes(q) ? 2 : hay.includes(q) ? 1 : 0;
    if (s) scored.push({ n, s });
  }
  return scored.sort((a, b) => b.s - a.s || a.n.name.localeCompare(b.n.name)).slice(0, limit).map((x) => x.n);
}

// ---------------------------------------------------------------------------------------------------------------
// Structural checks: facts read straight off the map's structure, never guesses about performance
// ---------------------------------------------------------------------------------------------------------------

export interface StructuralFinding {
  level: 'info' | 'warn';
  text: string;
}

export function structuralFindings(model: CompanyModel, id: string): StructuralFinding[] {
  const n = nodeById(model, id);
  if (!n) return [];
  const out: StructuralFinding[] = [];
  if (n.verification !== 'confirmed') out.push({ level: 'warn', text: `${VERIFICATION_LABELS[n.verification]}: no one has confirmed this yet.` });
  if (!n.ownerId && n.kind !== 'company') out.push({ level: 'warn', text: 'No owner recorded.' });
  if (n.status === 'degraded') out.push({ level: 'warn', text: 'Marked as degraded.' });
  if (n.status === 'vacant') out.push({ level: 'warn', text: 'Role is vacant: work routed here has no one to do it.' });

  if (n.kind === 'agent' && n.agent) {
    if (!n.agent.escalatesTo) out.push({ level: 'warn', text: 'No escalation path: nothing says who takes over when it cannot act.' });
    const writes = n.agent.scopes.filter((s) => s.access === 'write');
    if (writes.length) out.push({ level: 'info', text: `Can write to ${writes.length} system${writes.length === 1 ? '' : 's'}: ${writes.map((s) => nodeById(model, s.systemId)?.name ?? s.systemId).join(', ')}.` });
    if (n.agent.evaluations.length === 0) out.push({ level: 'info', text: 'Not evaluated yet: no test runs recorded.' });
    // Access on the map beyond its declared scopes
    const declared = new Set(n.agent.scopes.map((s) => s.systemId));
    const undeclared = model.edges.filter((e) => e.kind === 'access' && e.source === n.id && !declared.has(e.target));
    if (undeclared.length) out.push({ level: 'warn', text: `Uses ${undeclared.length} system${undeclared.length === 1 ? '' : 's'} outside its declared scopes.` });
  }

  if (n.kind === 'employee' || n.kind === 'role') {
    // The only approver on several approvals is a bottleneck and a single point of failure
    const approvals = model.edges.filter((e) => e.kind === 'task' && e.source === n.id && nodeById(model, e.target)?.kind === 'approval');
    const sole = approvals.filter((a) => model.edges.filter((e) => e.kind === 'task' && e.target === a.target).length === 1);
    if (sole.length >= 2) out.push({ level: 'warn', text: `Sole approver on ${sole.length} approvals: a likely bottleneck and single point of failure.` });
  }

  if (n.kind === 'application' || n.kind === 'database' || n.kind === 'api' || n.kind === 'external') {
    const users = model.edges.filter((e) => e.kind === 'access' && e.target === n.id);
    const writers = users.filter((e) => e.access !== 'read');
    if (writers.some((e) => nodeById(model, e.source)?.kind === 'agent')) out.push({ level: 'info', text: 'An AI agent can change data here.' });
    if (users.length === 0 && !model.edges.some((e) => e.kind === 'data' && (e.source === n.id || e.target === n.id))) out.push({ level: 'warn', text: 'Nothing on the map uses it: possibly unused or not mapped yet.' });
  }

  if (n.kind === 'decision') {
    const branches = model.edges.filter((e) => e.kind === 'control' && e.source === n.id);
    if (branches.length < 2) out.push({ level: 'warn', text: 'A decision with fewer than two branches.' });
  }
  return out;
}

// A quick tally for the status bar
export function verificationCounts(nodes: CompanyNode[]): Record<Verification, number> {
  const c: Record<Verification, number> = { confirmed: 0, inferred: 0, unverified: 0, outdated: 0 };
  for (const n of nodes) c[n.verification]++;
  return c;
}

// Problems with the model itself: dangling references, duplicate ids. Used by tests now and imports in Phase 2.
export function validateModel(model: CompanyModel): string[] {
  const errors: string[] = [];
  const ids = new Set<string>();
  for (const n of model.nodes) {
    if (ids.has(n.id)) errors.push(`Duplicate node id ${n.id}`);
    ids.add(n.id);
    if (!n.name.trim()) errors.push(`Node ${n.id} has no name`);
  }
  for (const n of model.nodes) {
    if (n.ownerId && !ids.has(n.ownerId)) errors.push(`Node ${n.id} owner ${n.ownerId} missing`);
    if (n.departmentId && !ids.has(n.departmentId)) errors.push(`Node ${n.id} department ${n.departmentId} missing`);
    if (n.workflowId && !ids.has(n.workflowId)) errors.push(`Node ${n.id} workflow ${n.workflowId} missing`);
    if (n.kind === 'agent' && !n.agent) errors.push(`Agent ${n.id} has no agent profile`);
    for (const s of n.agent?.scopes ?? []) if (!ids.has(s.systemId)) errors.push(`Agent ${n.id} scope ${s.systemId} missing`);
    if (n.agent?.escalatesTo && !ids.has(n.agent.escalatesTo)) errors.push(`Agent ${n.id} escalation ${n.agent.escalatesTo} missing`);
  }
  const edgeIds = new Set<string>();
  for (const e of model.edges) {
    if (edgeIds.has(e.id)) errors.push(`Duplicate edge id ${e.id}`);
    edgeIds.add(e.id);
    if (!ids.has(e.source)) errors.push(`Edge ${e.id} source ${e.source} missing`);
    if (!ids.has(e.target)) errors.push(`Edge ${e.id} target ${e.target} missing`);
    if (e.source === e.target) errors.push(`Edge ${e.id} loops to itself`);
  }
  return errors;
}
