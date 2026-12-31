// A job simulation on the Company Map (user, 2026-12-14): the job the company described for hiring becomes the first
// rough draft of its map (the role, its department, the apps it uses and its day's work as a process, one step per
// task), and the way into Work: "Agent implementation" asks the map's AI which of those steps an AI agent could take.
// Drafted without AI from the sim itself, so it costs nothing, and marked "to check" until someone confirms it.
import { plainBrief } from './brief';
import type { AssessmentTest } from '../types';
import { isJobSim } from '../types';
import { nodeById, type CompanyModel, type CompanyNode } from './companyModel';
import { addEdgeOp, addNodeOp, createEdge, createNode, type Actor, type ChangeOp } from './modelChanges';

const APP_NAMES: Record<string, string> = {
  mail: 'Email',
  browser: 'Web browser',
  sheet: 'Spreadsheet',
  sql: 'Database',
  code: 'Code editor',
  people: 'HR system',
  chat: 'Team chat',
  helpdesk: 'Help desk',
  crm: 'CRM',
  docs: 'Docs',
  bi: 'BI dashboards',
  forms: 'Forms',
  calendar: 'Calendar',
  kb: 'Knowledge base',
  projects: 'Project board',
};
const SKIP = new Set(['files', 'ai', 'agents']);

const desk = (t: AssessmentTest) => t.questions.find((q) => q.type === 'desktop' && q.desktop?.phases?.length)?.desktop;
const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);
const firstSentence = (s: string) => s.replace(/\s+/g, ' ').trim().replace(/([.!?])\s[\s\S]*$/, '$1');
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

export const roleOf = (t: AssessmentTest) => t.scenario?.role?.trim() || t.title.replace(/\s*[-–:(].*$/, '').replace(/\b(job )?simulation\b/i, '').trim() || t.title;

// What the job sim says the job is: its role, the apps used and each scored part of the day
export function jobSimWork(t: AssessmentTest) {
  const d = desk(t);
  const apps = [...new Set([...(d?.apps ?? []), ...(d?.more ?? [])].map(String).filter((a) => !SKIP.has(a)).map((a) => APP_NAMES[a] ?? a))];
  const steps = (d?.phases ?? []).filter((p) => p.scored).map((p) => ({ name: clip(firstSentence(plainBrief(p.brief).replace(/^\d+\.\s+/, '')) || p.title, 70), description: plainBrief(p.brief).trim(), phase: p.title }));
  return { role: roleOf(t), apps, steps };
}

export const workflowFor = (model: CompanyModel, testId: string) => model.nodes.find((n) => n.kind === 'workflow' && n.metadata.JobSimId === testId);

// The changes that put the job on the map. Things already there (the role, a department or app of the same name) are
// linked to, not added twice. Nothing when it's on the map already.
export function jobSimOps(model: CompanyModel, t: AssessmentTest, actor: Actor, departmentId?: string): { ops: ChangeOp[]; workflowId: string } {
  const found = workflowFor(model, t.id);
  if (found) return { ops: [], workflowId: found.id };
  const { role, apps, steps } = jobSimWork(t);
  const source = { provenance: { kind: 'document' as const, label: `From the job simulation "${t.title}"` }, verification: 'inferred' as const };
  const ops: ChangeOp[] = [];
  const add = (n: CompanyNode) => (ops.push(addNodeOp(n)), n);
  const link = (from: string, to: string, kind: 'control' | 'task' | 'access' | 'assignment', label?: string) => ops.push(addEdgeOp(createEdge({ source: from, target: to, kind, label }, actor, source)));

  const dept = departmentId && nodeById(model, departmentId)?.kind === 'department' ? departmentId : undefined;
  const roleNode = model.nodes.find((n) => n.kind === 'role' && same(n.name, role)) ?? add(createNode({ kind: 'role', name: role, description: t.description.slice(0, 400), departmentId: dept, metadata: { JobSimId: t.id } }, actor, source));
  const wf = add(createNode({ kind: 'workflow', name: `${role}: the day's work`, description: `What a ${role} does, from the job simulation "${t.title}".`, ownerId: roleNode.id, departmentId: dept ?? roleNode.departmentId, metadata: { JobSimId: t.id } }, actor, source));
  link(roleNode.id, wf.id, 'task', 'does');
  let prev = wf.id;
  for (const s of steps) {
    const step = add(createNode({ kind: 'task', name: s.name, description: s.description, ownerId: roleNode.id, departmentId: wf.departmentId, workflowId: wf.id, metadata: { Part: s.phase } }, actor, source));
    link(prev, step.id, 'control', prev === wf.id ? 'starts' : undefined);
    prev = step.id;
  }
  for (const a of apps) {
    const app = model.nodes.find((n) => ['application', 'database', 'external', 'integration'].includes(n.kind) && same(n.name, a)) ?? add(createNode({ kind: 'application', name: a, description: '', metadata: {} }, actor, source));
    if (!model.edges.some((e) => e.source === roleNode.id && e.target === app.id && e.kind === 'access')) link(roleNode.id, app.id, 'access', 'uses');
  }
  return { ops, workflowId: wf.id };
}

// What the map's AI is asked for an agent implementation plan of the job's day
export const agentCheckPrompt = (model: CompanyModel, workflowId: string, t: AssessmentTest) =>
  `Recommend, step by step, how to automate the workflow "${nodeById(model, workflowId)?.name ?? t.title}" (id ${workflowId}). It is a job's day taken from our job simulation "${t.title}". For each step say whether to keep a person, use a rule-based automation, an AI agent, or an AI agent with a person approving, and why. Say which steps are worth giving an agent first.`;

export const jobSims = (tests: AssessmentTest[], businessId?: string) => (businessId ? tests.filter((t) => t.businessId === businessId && isJobSim(t)) : []);
