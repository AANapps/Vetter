/**
 * Fitting new work onto the company (user, 2026-12-03): every automation, agent and board refers to the company's own
 * departments, people, tools and boards on the Company Map. Before an example is added, Corprax suggests the closest
 * match for each department, person and tool it names, the person confirms or changes it, and only what they leave as
 * "add new" is created. Pure: no AI, so it is instant and free.
 */
import type { CompanyModel, CompanyNode } from './companyModel';
import type { Flow } from '../components/WorkflowExplorer';
import type { AgentExample } from '../data/agentLibrary';

export const SYSTEM_KINDS = new Set(['application', 'database', 'api', 'integration', 'external', 'board', 'group']);
const PEOPLE_KINDS = new Set(['employee', 'role', 'team']);

// Words that mean the same department or tool, so "Support" finds "Customer Service" and "People" finds "HR"
const SAME: string[][] = [
  ['support', 'customer service', 'customer success', 'service desk', 'helpdesk', 'help desk', 'cs'],
  ['people', 'hr', 'human resources', 'talent', 'recruitment'],
  ['finance', 'accounts', 'accounting', 'billing', 'payroll'],
  ['operations', 'ops', 'delivery', 'logistics'],
  ['sales', 'business development', 'revenue', 'commercial'],
  ['marketing', 'growth', 'brand'],
  ['engineering', 'development', 'product', 'tech', 'it'],
  ['lead', 'manager', 'head', 'director', 'supervisor'],
  ['outlook', 'email', 'gmail', 'mail'],
  ['crm', 'hubspot', 'salesforce', 'pipedrive'],
  ['slack', 'teams', 'chat'],
  ['zendesk', 'freshdesk', 'intercom', 'helpdesk', 'tickets'],
];
const words = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 1 && !['the', 'and', 'of', 'team', 'dept', 'department'].includes(w));
const expand = (s: string) => {
  const ws = new Set(words(s));
  const low = ` ${words(s).join(' ')} `;
  for (const set of SAME) if (set.some((x) => ws.has(x) || low.includes(` ${x} `))) set.forEach((x) => x.split(' ').forEach((y) => ws.add(y)));
  return ws;
};

// How alike two names are, 0 to 1: the same name, then shared words (with the same-meaning words above)
export function likeness(a: string, b: string): number {
  if (a.trim().toLowerCase() === b.trim().toLowerCase()) return 1;
  const A = words(a);
  const B = words(b);
  if (!A.length || !B.length) return 0;
  const direct = A.filter((w) => B.includes(w)).length / Math.min(A.length, B.length);
  if (direct) return 0.5 + direct * 0.4;
  const EA = expand(a);
  const EB = expand(b);
  return [...EA].some((w) => EB.has(w)) ? 0.5 : 0;
}

export function closest(name: string, among: CompanyNode[]): CompanyNode | undefined {
  let best: CompanyNode | undefined;
  let score = 0;
  for (const n of among) {
    const s = likeness(name, n.name);
    if (s > score) [best, score] = [n, s];
  }
  return score >= 0.5 ? best : undefined;
}

// '' = add it new (departments, tools) or nobody yet (people)
export interface Fit {
  departments: Record<string, string>;
  people: Record<string, string>;
  tools: Record<string, string>;
  // Which table, sheet, list or group in each tool ("Deals", "Q4 pipeline"), shown on its links on the map
  detail?: Record<string, string>;
}
export const emptyFit = (): Fit => ({ departments: {}, people: {}, tools: {}, detail: {} });

export const departmentsOf = (m: CompanyModel) => m.nodes.filter((n) => n.kind === 'department');
export const peopleOf = (m: CompanyModel) => m.nodes.filter((n) => PEOPLE_KINDS.has(n.kind));
export const toolsOf = (m: CompanyModel) => m.nodes.filter((n) => SYSTEM_KINDS.has(n.kind));

// Someone in the department to suggest: a person or role whose name fits, or the only person there
const personFor = (m: CompanyModel, deptId: string | undefined, hint: string) => {
  const here = peopleOf(m).filter((p) => !deptId || p.departmentId === deptId);
  return closest(hint, here) ?? closest(hint, peopleOf(m)) ?? (here.length === 1 ? here[0] : undefined);
};

const NOT_TOOLS = new Set(['Trigger', 'Decision', 'Approval', 'Schedule']);
export const flowTools = (flow: Flow) => [...new Set(flow.steps.map((s) => s.tool).filter((t): t is string => !!t && !NOT_TOOLS.has(t)))];
// Steps a person does or approves, which are linked to someone on the map
export const flowPeopleSteps = (flow: Flow, who: Record<string, string>) => flow.steps.filter((s) => (who[s.id] ?? s.who) === 'person' || (who[s.id] ?? s.who) === 'approve');

export function suggestFlowFit(m: CompanyModel, flow: Flow, who: Record<string, string>): Fit {
  const fit = emptyFit();
  for (const l of flow.lanes) fit.departments[l] = closest(l, departmentsOf(m))?.id ?? '';
  for (const t of flowTools(flow)) fit.tools[t] = closest(t, toolsOf(m))?.id ?? '';
  for (const s of flowPeopleSteps(flow, who)) fit.people[s.id] = personFor(m, fit.departments[flow.lanes[s.lane]] || undefined, `${flow.lanes[s.lane]} lead`)?.id ?? '';
  return fit;
}

export function suggestAgentFit(m: CompanyModel, ex: AgentExample): Fit {
  const fit = emptyFit();
  fit.departments[ex.team] = closest(ex.team, departmentsOf(m))?.id ?? '';
  for (const s of ex.systems) fit.tools[s.name] = closest(s.name, toolsOf(m))?.id ?? '';
  fit.people.escalate = personFor(m, fit.departments[ex.team] || undefined, ex.escalatesTo)?.id ?? '';
  return fit;
}
