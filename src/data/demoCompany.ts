/**
 * DEMO DATA. Halden Cloud is a made-up B2B software company used to show the Company Map before a company maps itself.
 * Every name, person, system and number here is fictional, the model is flagged `demo: true`, and the map shows a
 * "Demo data" label wherever it appears. No agent here is connected to anything and no KPI has a measured value.
 *
 * The verification states are mixed on purpose (confirmed, inferred, unverified, outdated) to show how Corprax keeps
 * facts a person confirmed apart from facts read from documents.
 */
import type {
  AgentProfile,
  CompanyEdge,
  CompanyModel,
  CompanyNode,
  EdgeKind,
  NodeKind,
  NodeStatus,
  Permissions,
  Provenance,
  Verification,
} from '../lib/companyModel';

const AT = '2026-11-30T09:00:00.000Z';

const P: Record<'org' | 'people' | 'process' | 'system' | 'agent' | 'finance', Permissions> = {
  org: { view: ['owner', 'admin', 'manager', 'employee', 'developer'], edit: ['owner', 'admin'] },
  people: { view: ['owner', 'admin', 'manager'], edit: ['owner', 'admin'] },
  process: { view: ['owner', 'admin', 'manager', 'employee'], edit: ['owner', 'admin', 'manager'] },
  system: { view: ['owner', 'admin', 'manager', 'developer'], edit: ['admin', 'developer'] },
  agent: { view: ['owner', 'admin', 'manager', 'developer'], edit: ['admin', 'developer'] },
  finance: { view: ['owner', 'admin', 'manager'], edit: ['owner', 'admin'] },
};

const DEMO: Provenance = { kind: 'demo', label: 'Demo data (fictional)' };
const fromDoc = (doc: string, confidence: number): Provenance => ({ kind: 'demo', label: `Demo: as if read from "${doc}"`, confidence });

interface NodeOpts {
  owner?: string;
  dept?: string;
  wf?: string;
  status?: NodeStatus;
  v?: Verification;
  src?: Provenance;
  perm?: Permissions;
  meta?: Record<string, string>;
  agent?: AgentProfile;
}

const DEFAULT_PERM: Record<NodeKind, Permissions> = {
  company: P.org,
  department: P.org,
  team: P.org,
  employee: P.people,
  role: P.org,
  agent: P.agent,
  workflow: P.process,
  task: P.process,
  decision: P.process,
  approval: P.process,
  event: P.process,
  application: P.system,
  database: P.system,
  api: P.system,
  integration: P.system,
  external: P.system,
  document: P.process,
  kpi: P.finance,
  board: P.process,
  group: P.process,
};

const nodes: CompanyNode[] = [];
const n = (kind: NodeKind, id: string, name: string, description: string, o: NodeOpts = {}) =>
  nodes.push({
    id,
    kind,
    name,
    description,
    ownerId: o.owner,
    status: o.status ?? 'active',
    verification: o.v ?? 'confirmed',
    source: o.src ?? DEMO,
    permissions: o.perm ?? DEFAULT_PERM[kind],
    metadata: o.meta ?? {},
    departmentId: o.dept,
    workflowId: o.wf,
    agent: o.agent,
    updatedAt: AT,
  });

interface EdgeOpts {
  label?: string;
  description?: string;
  data?: string[];
  trigger?: string;
  frequency?: string;
  deps?: string[];
  access?: 'read' | 'write' | 'read-write';
  v?: Verification;
  src?: Provenance;
  perm?: Permissions;
}

const edges: CompanyEdge[] = [];
const e = (kind: EdgeKind, source: string, target: string, o: EdgeOpts = {}) =>
  edges.push({
    id: `${kind}:${source}->${target}`,
    source,
    target,
    kind,
    label: o.label,
    description: o.description,
    data: o.data,
    trigger: o.trigger,
    frequency: o.frequency,
    dependencies: o.deps,
    access: o.access,
    permissions: o.perm ?? (kind === 'reporting' || kind === 'assignment' ? P.org : kind === 'access' ? P.system : P.process),
    verification: o.v ?? 'confirmed',
    provenance: o.src ?? DEMO,
  });

// --- Organisation ----------------------------------------------------------------------------------------------

n('company', 'co', 'Halden Cloud', 'Fictional B2B software company: scheduling software for field-service businesses. ~140 staff, UK-based.', {
  owner: 'e-ceo',
  meta: { Industry: 'B2B SaaS', Headcount: '~140 (fictional)', HQ: 'Leeds, UK (fictional)' },
});

const depts: [string, string, string, string][] = [
  ['d-exec', 'Executive', 'Company leadership and strategy.', 'e-ceo'],
  ['d-sales', 'Sales & Success', 'New business, account management and customer onboarding.', 'e-cro'],
  ['d-support', 'Customer Support', 'Customer questions, incidents and refunds.', 'e-hos'],
  ['d-eng', 'Engineering', 'The product, the platform and internal IT.', 'e-cto'],
  ['d-fin', 'Finance', 'Billing, accounting, month-end close and reporting.', 'e-cfo'],
  ['d-people', 'People', 'Hiring, onboarding and employee experience.', 'e-hop'],
];
for (const [id, name, description, owner] of depts) {
  n('department', id, name, description, { owner, dept: id });
  // The chart reads company → Executive → CEO → departments → their heads → teams → people
  if (id === 'd-exec') e('reporting', id, 'co', { label: 'part of' });
  else e('reporting', id, 'e-ceo', { label: 'reports to' });
}

const teams: [string, string, string, string, string][] = [
  ['t-sales', 'Account Executives', 'Closes new business.', 'd-sales', 'e-cro'],
  ['t-success', 'Customer Success', 'Onboards and grows customers.', 'd-sales', 'e-cro'],
  ['t-frontline', 'Frontline Support', 'First response on every ticket.', 'd-support', 'e-hos'],
  ['t-techsupport', 'Technical Support', 'Escalated and technical tickets, SSO set-up.', 'd-support', 'e-hos'],
  ['t-platform', 'Platform', 'Infrastructure, provisioning and billing services.', 'd-eng', 'e-cto'],
  ['t-finops', 'Finance Operations', 'Billing, collections and the ledger.', 'd-fin', 'e-cfo'],
];
for (const [id, name, description, dept, owner] of teams) {
  n('team', id, name, description, { owner, dept });
  e('reporting', id, owner, { label: 'led by' });
}

// [id, name, title, dept, manager or team they report into, role]
const people: [string, string, string, string, string, string?][] = [
  ['e-ceo', 'Amara Osei', 'Chief Executive Officer', 'd-exec', 'd-exec'],
  ['e-cfo', 'Daniel Reyes', 'Chief Financial Officer', 'd-fin', 'd-fin'],
  ['e-cro', 'Priya Nair', 'VP Sales & Success', 'd-sales', 'd-sales'],
  ['e-cto', 'Tom Lindqvist', 'Chief Technology Officer', 'd-eng', 'd-eng'],
  ['e-hos', 'Grace Whitfield', 'Head of Support', 'd-support', 'd-support'],
  ['e-hop', 'Samir Haddad', 'Head of People', 'd-people', 'd-people'],
  ['e-ae1', 'Lucy Brennan', 'Account Executive', 'd-sales', 't-sales', 'r-ae'],
  ['e-csm1', 'Josh Patel', 'Customer Success Manager', 'd-sales', 't-success', 'r-csm'],
  ['e-sup1', 'Hannah Cole', 'Support Specialist', 'd-support', 't-frontline', 'r-support'],
  ['e-sup2', 'Marco Silva', 'Support Engineer', 'd-support', 't-techsupport', 'r-supeng'],
  ['e-eng1', 'Kenji Watanabe', 'Platform Engineer', 'd-eng', 't-platform', 'r-pe'],
  ['e-it', 'Ruth Adeyemi', 'IT & Systems Administrator', 'd-eng', 't-platform', 'r-it'],
  ['e-acct', 'Olivia Grant', 'Financial Accountant', 'd-fin', 't-finops', 'r-acct'],
  ['e-hrp', 'Ben Carter', 'People Partner', 'd-people', 'e-hop', 'r-people'],
];
for (const [id, name, title, dept, reportsTo, role] of people) {
  n('employee', id, name, title, { owner: dept, dept, meta: { Title: title, Employment: 'Full-time (fictional)' } });
  e('reporting', id, reportsTo, { label: reportsTo.startsWith('t-') ? 'member of' : reportsTo.startsWith('d-') ? 'heads' : 'reports to' });
  if (role) e('assignment', id, role, { label: 'holds' });
}

const roles: [string, string, string, string, NodeStatus?][] = [
  ['r-ae', 'Account Executive', 'Runs deals from qualified lead to closed-won.', 'd-sales'],
  ['r-csm', 'Customer Success Manager', 'Onboards new customers and owns renewals.', 'd-sales'],
  ['r-support', 'Support Specialist', 'Answers and resolves customer tickets; handles escalations from the triage agent.', 'd-support'],
  ['r-supeng', 'Support Engineer', 'Technical investigations, SSO and integration set-up.', 'd-support'],
  ['r-pe', 'Platform Engineer', 'Builds and runs the platform and internal APIs.', 'd-eng'],
  ['r-it', 'IT & Systems Administrator', 'Accounts, devices and internal tools.', 'd-eng'],
  ['r-acct', 'Financial Accountant', 'Ledger, reconciliations and management accounts.', 'd-fin'],
  ['r-billing', 'Billing Specialist', 'Raises invoices and chases payments. Vacant since the last hire left.', 'd-fin', 'vacant'],
  ['r-people', 'People Partner', 'Hiring and new-starter onboarding.', 'd-people'],
];
for (const [id, name, description, dept, status] of roles) n('role', id, name, description, { owner: dept, dept, status, meta: { 'Corprax job simulation': 'Not linked yet' } });

// --- Systems ---------------------------------------------------------------------------------------------------

n('application', 's-crm', 'Pipeline CRM', 'Leads, accounts, deals and the sales pipeline.', { owner: 'e-cro', dept: 'd-sales', meta: { Category: 'CRM', Users: '~30 (fictional)' } });
n('application', 's-helpdesk', 'Deskly Helpdesk', 'Customer tickets, macros and the help centre.', { owner: 'e-hos', dept: 'd-support', meta: { Category: 'Helpdesk' } });
n('application', 's-accounting', 'Ledgerline Accounting', 'General ledger, invoices and bank reconciliation.', { owner: 'e-cfo', dept: 'd-fin', meta: { Category: 'Accounting' } });
n('application', 's-hris', 'PeopleHub HRIS', 'Employee records, offers and leave.', { owner: 'e-hop', dept: 'd-people', meta: { Category: 'HRIS' } });
n('application', 's-invoice-sheet', 'Invoice tracker (spreadsheet)', 'An older spreadsheet once used to track invoices. Possibly replaced by Ledgerline.', {
  owner: 'e-acct',
  dept: 'd-fin',
  status: 'retired',
  v: 'outdated',
  src: fromDoc('Finance handbook 2023.pdf', 0.55),
  meta: { Category: 'Spreadsheet', Note: 'Duplicates invoices in Ledgerline' },
});
n('external', 's-workspace', 'Google Workspace', 'Email, calendar, documents and staff accounts.', { owner: 'e-it', dept: 'd-eng', meta: { Category: 'Productivity suite' } });
n('external', 's-slack', 'Slack', 'Internal chat and alerts.', { owner: 'e-it', dept: 'd-eng', meta: { Category: 'Chat' } });
n('external', 's-stripe', 'Stripe', 'Card payments, subscriptions and refunds.', { owner: 'e-cfo', dept: 'd-fin', meta: { Category: 'Payments' } });
n('database', 'db-customers', 'Customer DB', 'Production PostgreSQL: tenants, users, subscriptions and orders.', { owner: 'e-cto', dept: 'd-eng', meta: { Engine: 'PostgreSQL', Contains: 'Personal data' } });
n('database', 'db-warehouse', 'Analytics warehouse', 'Reporting copy of product and finance data for dashboards.', {
  owner: 'e-cto',
  dept: 'd-eng',
  v: 'unverified',
  meta: { Engine: 'Column store', Refresh: 'Nightly (stated, not checked)' },
});
n('api', 'api-billing', 'Billing API', 'Internal service that creates charges and refunds through Stripe.', { owner: 'e-eng1', dept: 'd-eng', meta: { Auth: 'Service token', Limit: 'Refunds over £250 need a finance approval id' } });
n('api', 'api-provision', 'Provisioning API', 'Creates and configures a new customer workspace.', { owner: 'e-eng1', dept: 'd-eng' });
n('integration', 'i-crm-accounting', 'CRM → Accounting sync', 'Copies closed-won deals into Ledgerline as draft invoices.', {
  owner: 'e-acct',
  dept: 'd-fin',
  status: 'degraded',
  meta: { Schedule: 'Hourly', Note: 'Fails on multi-currency deals' },
});
n('integration', 'i-helpdesk-crm', 'Helpdesk ↔ CRM sync', 'Shows a customer’s plan and account owner on each ticket.', {
  owner: 'e-hos',
  dept: 'd-support',
  v: 'inferred',
  src: fromDoc('Systems inventory.xlsx', 0.72),
});

// --- AI agents (none connected: demo) -----------------------------------------------------------------------------

n('agent', 'a-triage', 'Support Triage Agent', 'Classifies incoming tickets, drafts replies and issues small refunds within policy.', {
  owner: 'e-hos',
  dept: 'd-support',
  perm: P.agent,
  agent: {
    origin: 'in-house',
    adapter: 'model-provider',
    provider: 'Anthropic',
    version: 'v1.3',
    purpose: 'Resolve routine tickets and refunds up to £250; escalate everything else.',
    triggers: ['ev-refund', 'New ticket in Deskly'],
    scopes: [
      { systemId: 's-helpdesk', access: 'write', detail: 'Tickets: tag, reply as draft, close' },
      { systemId: 'api-billing', access: 'write', detail: 'Refunds ≤ £250 only' },
      { systemId: 'db-customers', access: 'read', detail: 'Orders and subscriptions for the ticket’s customer' },
    ],
    escalatesTo: 'r-support',
    connection: 'not-configured',
    evaluations: [],
  },
});
n('agent', 'a-recon', 'Reconciliation Agent', 'Matches Stripe payouts to ledger entries and drafts journal adjustments.', {
  owner: 'e-cfo',
  dept: 'd-fin',
  status: 'pilot',
  agent: {
    origin: 'in-house',
    adapter: 'model-provider',
    provider: 'OpenAI',
    version: 'v0.4',
    purpose: 'Prepare the month-end payment reconciliation for the accountant to review.',
    triggers: ['ev-monthend'],
    scopes: [
      { systemId: 's-stripe', access: 'read', detail: 'Payouts and balance transactions' },
      { systemId: 's-accounting', access: 'write', detail: 'Draft journals only (never posts)' },
    ],
    escalatesTo: 'e-acct',
    connection: 'not-configured',
    evaluations: [],
  },
});
n('agent', 'a-research', 'Lead Research Agent', 'A vendor’s agent that enriches new leads with company research.', {
  owner: 'e-cro',
  dept: 'd-sales',
  status: 'planned',
  v: 'inferred',
  src: fromDoc('Lead research vendor proposal.pdf', 0.6),
  agent: {
    origin: 'external',
    adapter: 'agent-endpoint',
    provider: 'External vendor',
    version: 'proposal',
    purpose: 'Add firmographics and a summary to every new lead.',
    triggers: ['New lead in Pipeline CRM'],
    scopes: [{ systemId: 's-crm', access: 'read', detail: 'Leads and accounts' }],
    connection: 'not-configured',
    evaluations: [],
  },
});
n('agent', 'a-it', 'IT Onboarding Agent', 'Creates a new starter’s accounts and groups from their offer details.', {
  owner: 'e-it',
  dept: 'd-eng',
  status: 'planned',
  agent: {
    origin: 'in-house',
    adapter: 'mcp-server',
    provider: 'Internal MCP server',
    version: 'design',
    purpose: 'Day-one accounts ready without manual set-up.',
    triggers: ['ev-offer'],
    scopes: [
      { systemId: 's-workspace', access: 'write', detail: 'Create users, add to groups' },
      { systemId: 's-hris', access: 'read', detail: 'New starter record' },
    ],
    escalatesTo: 'e-it',
    connection: 'not-configured',
    evaluations: [],
  },
});
e('reporting', 'a-triage', 'e-hos', { label: 'supervised by' });
e('reporting', 'a-recon', 'e-acct', { label: 'supervised by' });
e('reporting', 'a-research', 'e-cro', { label: 'supervised by', v: 'inferred', src: fromDoc('Lead research vendor proposal.pdf', 0.6) });
e('reporting', 'a-it', 'e-it', { label: 'supervised by' });
e('assignment', 'a-triage', 'r-support', { label: 'assists', description: 'Does part of the Support Specialist’s work and hands the rest back.' });

// --- Documents and KPIs ------------------------------------------------------------------------------------------

n('document', 'doc-refund', 'Refund policy v4', 'When refunds are allowed, limits and who approves.', { owner: 'e-cfo', dept: 'd-fin', meta: { Format: 'PDF' } });
n('document', 'doc-onboarding', 'Customer onboarding playbook', 'Steps and timings for a new customer’s first 30 days.', { owner: 'e-cro', dept: 'd-sales' });
n('document', 'doc-close', 'Month-end close checklist', 'Every close step, owner and deadline.', { owner: 'e-cfo', dept: 'd-fin' });
n('document', 'doc-mgmt', 'Management accounts', 'Monthly P&L, cash and KPIs for the leadership team.', { owner: 'e-cfo', dept: 'd-fin' });
n('document', 'doc-starter', 'New starter checklist', 'Accounts, equipment, training and day-one plan.', { owner: 'e-hop', dept: 'd-people', v: 'unverified' });

const noValue = 'Not measured: no data connected';
n('kpi', 'kpi-refund', 'Refund resolution time', 'Time from refund request to the customer being told the outcome.', { owner: 'e-hos', dept: 'd-support', meta: { Target: '< 24 hours', Current: noValue } });
n('kpi', 'kpi-ttv', 'Time to first value', 'Days from closed-won to the customer’s first scheduled job.', { owner: 'e-cro', dept: 'd-sales', meta: { Target: '< 14 days', Current: noValue } });
n('kpi', 'kpi-close', 'Days to close', 'Working days to close the month.', { owner: 'e-cfo', dept: 'd-fin', meta: { Target: '≤ 5 working days', Current: noValue } });
n('kpi', 'kpi-ready', 'Ready on day one', 'New starters with every account and device on their first day.', { owner: 'e-hop', dept: 'd-people', meta: { Target: '100%', Current: noValue } });
// A Project manager board and its groups, as the sync puts them on a company's map (src/lib/boardsOnMap.ts)
n('board', 'bd-demo-onboarding', 'Customer onboarding', 'A work board in Project manager: each new customer from signed to live.', { owner: 'e-cro', dept: 'd-sales', meta: { Source: 'Project manager', BoardId: 'demo-onboarding' } });
for (const [gid, name] of [['kickoff', 'Kick-off'], ['setup', 'Set-up'], ['live', 'Live']] as const) {
  n('group', `gp-demo-onboarding-${gid}`, name, 'A group on the Customer onboarding board.', { owner: 'e-cro', dept: 'd-sales', meta: { Source: 'Project manager', BoardId: 'demo-onboarding', GroupId: gid, Board: 'Customer onboarding' } });
  e('data', 'bd-demo-onboarding', `gp-demo-onboarding-${gid}`, { label: 'group' });
}
e('access', 'a-research', 'bd-demo-onboarding', { access: 'read', label: 'reads' });

// --- Workflows ---------------------------------------------------------------------------------------------------

// 1. Customer refund
n('workflow', 'wf-refund', 'Customer refund', 'From a refund request to the customer hearing the outcome.', { owner: 'e-hos', dept: 'd-support', meta: { Volume: 'Not measured' } });
n('event', 'ev-refund', 'Refund requested', 'A ticket is tagged as a refund request.', { wf: 'wf-refund', dept: 'd-support', owner: 'e-hos' });
n('task', 'tk-triage', 'Triage and verify request', 'Check the order, the customer’s history and the refund policy.', { wf: 'wf-refund', dept: 'd-support', owner: 'e-hos' });
n('decision', 'dc-amount', 'Refund ≤ £250?', 'Policy: small refunds go straight through; larger ones need finance.', { wf: 'wf-refund', dept: 'd-support', owner: 'e-hos' });
n('approval', 'ap-refund', 'Finance approval', 'A finance approver accepts or rejects refunds over £250.', { wf: 'wf-refund', dept: 'd-fin', owner: 'e-cfo' });
n('task', 'tk-issue', 'Issue refund', 'Create the refund through the Billing API.', { wf: 'wf-refund', dept: 'd-support', owner: 'e-hos' });
n('task', 'tk-notify', 'Notify customer', 'Reply on the ticket with the outcome and close it.', { wf: 'wf-refund', dept: 'd-support', owner: 'e-hos' });
e('control', 'wf-refund', 'ev-refund', { label: 'starts' });
e('control', 'ev-refund', 'tk-triage', { trigger: 'Ticket tagged "refund"', frequency: 'Per request' });
e('control', 'tk-triage', 'dc-amount');
e('control', 'dc-amount', 'tk-issue', { label: 'Yes' });
e('control', 'dc-amount', 'ap-refund', { label: 'No' });
e('control', 'ap-refund', 'tk-issue', { label: 'Approved' });
e('control', 'ap-refund', 'tk-notify', { label: 'Rejected' });
e('control', 'tk-issue', 'tk-notify');
e('task', 'a-triage', 'tk-triage', { label: 'performs' });
e('task', 'a-triage', 'tk-issue', { label: 'performs', description: 'Only within its ≤ £250 scope, or with a finance approval id.' });
e('task', 'a-triage', 'tk-notify', { label: 'drafts', description: 'Reply is a draft; a specialist sends it when the refund was rejected.' });
e('task', 'e-sup1', 'tk-notify', { label: 'sends rejections' });
e('task', 'e-cfo', 'ap-refund', { label: 'approves' });
e('data', 's-helpdesk', 'tk-triage', { data: ['Ticket', 'Customer email', 'Order reference'], trigger: 'New refund ticket', frequency: 'Per request' });
e('data', 'db-customers', 'tk-triage', { data: ['Order', 'Subscription', 'Past refunds'], access: 'read' });
e('data', 'doc-refund', 'tk-triage', { data: ['Refund rules and limits'] });
e('data', 'tk-issue', 'api-billing', { data: ['Refund amount', 'Charge id', 'Approval id (if over £250)'], deps: ['s-stripe'] });
e('data', 'tk-notify', 'kpi-refund', { data: ['Resolution timestamp'] });

// 2. New customer onboarding
n('workflow', 'wf-onboard', 'New customer onboarding', 'From closed-won to the customer’s first scheduled job.', { owner: 'e-cro', dept: 'd-sales' });
n('event', 'ev-won', 'Deal closed-won', 'A deal moves to closed-won in the CRM.', { wf: 'wf-onboard', dept: 'd-sales', owner: 'e-cro' });
n('task', 'tk-provision', 'Provision workspace', 'Create the customer’s workspace and admin user.', { wf: 'wf-onboard', dept: 'd-sales', owner: 'e-cro' });
n('task', 'tk-invoice', 'Raise first invoice', 'Check the synced draft invoice and send it.', { wf: 'wf-onboard', dept: 'd-fin', owner: 'e-cfo' });
n('decision', 'dc-enterprise', 'Enterprise plan?', 'Enterprise customers get SSO set-up before kickoff.', { wf: 'wf-onboard', dept: 'd-sales', owner: 'e-cro' });
n('task', 'tk-sso', 'Configure SSO', 'Set up single sign-on with the customer’s IT team.', { wf: 'wf-onboard', dept: 'd-support', owner: 'e-hos' });
n('task', 'tk-kickoff', 'Kickoff call', 'Agree goals, train admins, book the first scheduled job.', { wf: 'wf-onboard', dept: 'd-sales', owner: 'e-cro' });
e('control', 'wf-onboard', 'ev-won', { label: 'starts' });
e('control', 'ev-won', 'tk-provision', { trigger: 'Deal stage = closed-won', frequency: 'Per deal' });
e('control', 'ev-won', 'tk-invoice', { label: 'in parallel' });
e('control', 'tk-provision', 'dc-enterprise');
e('control', 'dc-enterprise', 'tk-sso', { label: 'Yes' });
e('control', 'dc-enterprise', 'tk-kickoff', { label: 'No' });
e('control', 'tk-sso', 'tk-kickoff');
e('task', 'e-csm1', 'tk-provision', { label: 'performs' });
e('task', 'e-csm1', 'tk-kickoff', { label: 'performs' });
e('task', 'e-sup2', 'tk-sso', { label: 'performs' });
e('task', 'r-billing', 'tk-invoice', { label: 'performs', description: 'Role is vacant: someone covers it informally.' });
e('data', 's-crm', 'ev-won', { data: ['Deal', 'Plan', 'Contacts'] });
e('data', 'tk-provision', 'api-provision', { data: ['Company name', 'Plan', 'Admin email'] });
e('data', 'tk-invoice', 's-accounting', { data: ['Invoice'] });
e('data', 'doc-onboarding', 'tk-kickoff', { data: ['Kickoff agenda'] });
e('data', 'tk-kickoff', 'kpi-ttv', { data: ['First scheduled job date'] });

// 3. Month-end close
n('workflow', 'wf-close', 'Month-end close', 'Reconcile, review and publish the month’s accounts.', { owner: 'e-cfo', dept: 'd-fin' });
n('event', 'ev-monthend', 'Month end', 'Last working day of the month.', { wf: 'wf-close', dept: 'd-fin', owner: 'e-cfo' });
n('task', 'tk-recon', 'Reconcile payments', 'Match Stripe payouts to the ledger; draft adjustments.', { wf: 'wf-close', dept: 'd-fin', owner: 'e-acct' });
n('decision', 'dc-variance', 'Variance over 1%?', 'Unmatched amounts above 1% of revenue need investigating.', { wf: 'wf-close', dept: 'd-fin', owner: 'e-acct' });
n('task', 'tk-investigate', 'Investigate variances', 'Find and fix the cause of each unmatched amount.', { wf: 'wf-close', dept: 'd-fin', owner: 'e-acct' });
n('approval', 'ap-close', 'CFO sign-off', 'The CFO approves the month’s accounts.', { wf: 'wf-close', dept: 'd-fin', owner: 'e-cfo' });
n('task', 'tk-publish', 'Publish management accounts', 'Share the pack with the leadership team.', { wf: 'wf-close', dept: 'd-fin', owner: 'e-acct' });
e('control', 'wf-close', 'ev-monthend', { label: 'starts' });
e('control', 'ev-monthend', 'tk-recon', { trigger: 'Calendar', frequency: 'Monthly' });
e('control', 'tk-recon', 'dc-variance');
e('control', 'dc-variance', 'tk-investigate', { label: 'Yes' });
e('control', 'dc-variance', 'ap-close', { label: 'No' });
e('control', 'tk-investigate', 'ap-close');
e('control', 'ap-close', 'tk-publish', { label: 'Approved' });
e('task', 'a-recon', 'tk-recon', { label: 'prepares' });
e('task', 'e-acct', 'tk-recon', { label: 'reviews' });
e('task', 'e-acct', 'tk-investigate', { label: 'performs' });
e('task', 'e-cfo', 'ap-close', { label: 'approves' });
e('task', 'e-acct', 'tk-publish', { label: 'performs' });
e('data', 's-stripe', 'tk-recon', { data: ['Payouts', 'Fees', 'Refunds'], frequency: 'Monthly' });
e('data', 's-accounting', 'tk-recon', { data: ['Bank lines', 'Ledger entries'] });
e('data', 'doc-close', 'tk-recon', { data: ['Close steps and deadlines'] });
e('data', 'tk-publish', 'doc-mgmt', { data: ['P&L', 'Cash', 'KPIs'] });
e('data', 'tk-publish', 'kpi-close', { data: ['Close date'] });

// 4. New starter onboarding (links to Corprax training and job simulations)
n('workflow', 'wf-starter', 'New starter onboarding', 'From an accepted offer to a ready, trained new starter.', { owner: 'e-hop', dept: 'd-people' });
n('event', 'ev-offer', 'Offer accepted', 'The candidate signs their offer in the HRIS.', { wf: 'wf-starter', dept: 'd-people', owner: 'e-hop' });
n('approval', 'ap-equipment', 'Equipment budget approval', 'Laptop and equipment spend over £1,500 needs the CFO.', { wf: 'wf-starter', dept: 'd-fin', owner: 'e-cfo' });
n('task', 'tk-accounts', 'Create accounts', 'Email, chat and the systems their role needs.', { wf: 'wf-starter', dept: 'd-eng', owner: 'e-it' });
n('task', 'tk-training', 'Assign training & job simulation', 'Role training and a practice job simulation in Corprax.', { wf: 'wf-starter', dept: 'd-people', owner: 'e-hop', meta: { 'In Corprax': 'Your team → Training' } });
n('task', 'tk-welcome', 'Day-one welcome', 'Buddy, first-week plan and equipment hand-over.', { wf: 'wf-starter', dept: 'd-people', owner: 'e-hop', v: 'unverified' });
e('control', 'wf-starter', 'ev-offer', { label: 'starts' });
e('control', 'ev-offer', 'ap-equipment', { trigger: 'Offer signed in PeopleHub', frequency: 'Per hire' });
e('control', 'ap-equipment', 'tk-accounts', { label: 'Approved' });
e('control', 'tk-accounts', 'tk-training');
e('control', 'tk-training', 'tk-welcome');
e('task', 'e-cfo', 'ap-equipment', { label: 'approves' });
e('task', 'e-it', 'tk-accounts', { label: 'performs' });
e('task', 'a-it', 'tk-accounts', { label: 'will perform', v: 'unverified', description: 'Planned: the agent is not built.' });
e('task', 'e-hrp', 'tk-training', { label: 'performs' });
e('task', 'e-hrp', 'tk-welcome', { label: 'performs', v: 'unverified' });
e('data', 's-hris', 'ev-offer', { data: ['Name', 'Role', 'Start date', 'Manager'] });
e('data', 'tk-accounts', 's-workspace', { data: ['New user', 'Groups'] });
e('data', 'doc-starter', 'tk-welcome', { data: ['Day-one plan'] });
e('data', 'tk-welcome', 'kpi-ready', { data: ['Ready / not ready'] });

// --- System access and system-to-system data -----------------------------------------------------------------------

const access: [string, string, 'read' | 'write' | 'read-write', Verification?][] = [
  ['e-ae1', 's-crm', 'read-write'],
  ['e-csm1', 's-crm', 'read-write'],
  ['e-csm1', 'api-provision', 'write'],
  ['e-sup1', 's-helpdesk', 'read-write'],
  ['e-sup2', 's-helpdesk', 'read-write'],
  ['e-sup2', 'db-customers', 'read'],
  ['e-eng1', 'db-customers', 'read-write'],
  ['e-eng1', 'api-billing', 'read-write'],
  ['e-eng1', 'api-provision', 'read-write'],
  ['e-it', 's-workspace', 'read-write'],
  ['e-it', 's-slack', 'read-write'],
  ['e-acct', 's-accounting', 'read-write'],
  ['e-acct', 's-stripe', 'read'],
  ['e-cfo', 'db-warehouse', 'read', 'unverified'],
  ['e-hop', 's-hris', 'read-write'],
  ['e-hrp', 's-hris', 'read-write'],
  ['a-triage', 's-helpdesk', 'read-write'],
  ['a-triage', 'api-billing', 'write'],
  ['a-triage', 'db-customers', 'read'],
  ['a-recon', 's-stripe', 'read'],
  ['a-recon', 's-accounting', 'write'],
  ['a-research', 's-crm', 'read', 'inferred'],
  // In the vendor's proposal but outside the agent's declared scopes: the map flags it
  ['a-research', 'db-customers', 'read', 'inferred'],
  ['a-it', 's-workspace', 'write', 'unverified'],
  ['a-it', 's-hris', 'read', 'unverified'],
];
for (const [actor, system, mode, v] of access)
  e('access', actor, system, { access: mode, label: mode === 'read' ? 'reads' : mode === 'write' ? 'writes' : 'reads & writes', v, src: v === 'inferred' ? fromDoc('Lead research vendor proposal.pdf', 0.6) : undefined });

e('data', 'api-billing', 's-stripe', { data: ['Charges', 'Refunds'], trigger: 'API call', frequency: 'Real-time' });
e('data', 's-stripe', 's-accounting', { data: ['Payouts', 'Fees'], trigger: 'Bank feed', frequency: 'Daily' });
e('data', 's-crm', 'i-crm-accounting', { data: ['Closed-won deals'], frequency: 'Hourly' });
e('data', 'i-crm-accounting', 's-accounting', { data: ['Draft invoices'], frequency: 'Hourly', description: 'Fails on multi-currency deals (degraded).' });
e('data', 's-helpdesk', 'i-helpdesk-crm', { data: ['Ticket requester'], v: 'inferred', src: fromDoc('Systems inventory.xlsx', 0.72) });
e('data', 'i-helpdesk-crm', 's-crm', { data: ['Account lookup'], v: 'inferred', src: fromDoc('Systems inventory.xlsx', 0.72) });
e('data', 'api-provision', 'db-customers', { data: ['New tenant', 'Admin user'], frequency: 'Per new customer' });
e('data', 'db-customers', 'db-warehouse', { data: ['Product usage', 'Subscriptions'], frequency: 'Nightly (stated)', v: 'unverified' });
e('data', 's-accounting', 'db-warehouse', { data: ['Ledger'], frequency: 'Nightly (stated)', v: 'unverified' });
e('data', 's-helpdesk', 's-slack', { data: ['Urgent ticket alerts'], frequency: 'Real-time' });

export const DEMO_COMPANY: CompanyModel = {
  id: 'demo-halden-cloud',
  name: 'Halden Cloud',
  demo: true,
  version: 1,
  updatedAt: AT,
  nodes,
  edges,
};
