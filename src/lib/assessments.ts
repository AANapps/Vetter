/**
 * Job assessments from the company map (Phase 5). An employer picks a workflow (and the role a candidate would do it
 * in); Corprax builds a job simulation from its steps: the work to do, the decisions to make and the approvals to
 * give, with synthetic practice data. It's saved as a sealed, cleaned copy (step names and what each step is; never
 * people's names, the live model or any credentials) under an unguessable link that expires.
 *
 * A candidate needs no account: the link is their temporary identity, they can only read that copy and hand in their
 * answers once, before it expires. They never see or change the company's map, workflows, agents or systems
 * (firestore.rules: assessmentSessions). Employers review the answers themselves.
 */
import { candidateOrigin } from './hireHost';
import { collection, doc, getDoc, onSnapshot, query, setDoc, updateDoc, where, type Unsubscribe } from 'firebase/firestore';
import { db, firebaseEnabled } from './firebase';
import { NODE_KINDS, nodeById, type CompanyModel, type CompanyNode } from './companyModel';
import { emptyScenario, simulateWorkflow, type Scenario } from './simulation';

export interface AssessmentTask {
  id: string;
  kind: 'text' | 'choice';
  prompt: string;
  choices?: string[];
  stepName?: string;
}

export interface AssessmentSession {
  id: string;
  companyId: string;
  companyName: string;
  title: string;
  roleName: string;
  workflowName: string;
  intro: string;
  steps: { name: string; kind: string; description: string; by: string }[];
  syntheticData: string;
  tasks: AssessmentTask[];
  candidateLabel: string;
  createdBy: string;
  createdAt: string;
  expiresAtMs: number;
  status: 'open' | 'closed';
  review?: { score: number | null; notes: string; by: string; at: string };
}

export interface AssessmentSubmission {
  answers: Record<string, string>;
  candidateName: string;
  startedAt: string;
  submittedAt: string;
}

export function newToken(): string {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

// Who does a step, as a candidate may see it: roles and "an AI agent", never a person's name
function doerLabel(model: CompanyModel, step: CompanyNode): string {
  const doers = model.edges.filter((e) => e.kind === 'task' && e.target === step.id).map((e) => nodeById(model, e.source)).filter(Boolean) as CompanyNode[];
  const labels = doers.map((d) => {
    if (d.kind === 'agent') return 'an AI agent';
    if (d.kind === 'role' || d.kind === 'team') return d.name;
    const role = model.edges.find((e) => e.kind === 'assignment' && e.source === d.id);
    return role ? nodeById(model, role.target)?.name ?? 'a colleague' : d.metadata.Title ?? 'a colleague';
  });
  return [...new Set(labels)].join(', ') || 'unassigned';
}

// The steps a role does: those its role node or anyone holding it is linked to
export function stepsForRole(model: CompanyModel, workflowId: string, roleId?: string): Set<string> {
  const steps = model.nodes.filter((n) => n.workflowId === workflowId);
  if (!roleId) return new Set(steps.map((s) => s.id));
  const holders = new Set([roleId, ...model.edges.filter((e) => e.kind === 'assignment' && e.target === roleId).map((e) => e.source)]);
  return new Set(model.edges.filter((e) => e.kind === 'task' && holders.has(e.source)).map((e) => e.target).filter((t) => steps.some((s) => s.id === t)));
}

export async function buildAssessment(model: CompanyModel, workflowId: string, roleId: string | undefined, scenario?: Scenario): Promise<Omit<AssessmentSession, 'id' | 'companyId' | 'companyName' | 'createdBy' | 'createdAt' | 'expiresAtMs' | 'status' | 'candidateLabel'>> {
  const wf = nodeById(model, workflowId);
  if (!wf) throw new Error('That workflow is no longer on the map.');
  const role = nodeById(model, roleId);
  // Steps in the order the workflow runs them (a simulated pass), then any it didn't reach
  const run = await simulateWorkflow(model, scenario ?? emptyScenario(workflowId));
  const ordered = [...run.steps.map((s) => nodeById(model, s.stepId)!), ...model.nodes.filter((n) => n.workflowId === workflowId && !run.steps.some((s) => s.stepId === n.id))].filter(Boolean);
  const unique = ordered.filter((n, i) => ordered.findIndex((x) => x.id === n.id) === i);
  const mine = stepsForRole(model, workflowId, roleId);
  const branches = (id: string) => model.edges.filter((e) => e.kind === 'control' && e.source === id).map((e) => e.label).filter(Boolean) as string[];
  const tasks: AssessmentTask[] = [];
  for (const s of unique) {
    const ours = mine.has(s.id) || (!roleId && s.kind !== 'event');
    if (!ours) continue;
    if (s.kind === 'task') tasks.push({ id: `t-${s.id}`, kind: 'text', stepName: s.name, prompt: `${s.name}: ${s.description} Using the practice data, do this step: write what you would do, check and produce, and what you would send on.` });
    if (s.kind === 'decision') {
      const b = branches(s.id);
      tasks.push({ id: `t-${s.id}`, kind: 'choice', stepName: s.name, prompt: `${s.name} ${s.description} Which way does this case go?`, choices: b.length ? b : ['Yes', 'No'] });
      tasks.push({ id: `t-${s.id}-why`, kind: 'text', stepName: s.name, prompt: `Why? Point to what in the practice data decides it.` });
    }
    if (s.kind === 'approval') {
      tasks.push({ id: `t-${s.id}`, kind: 'choice', stepName: s.name, prompt: `${s.name}: ${s.description} Would you approve it?`, choices: ['Approve', 'Reject', 'Ask for more information'] });
      tasks.push({ id: `t-${s.id}-why`, kind: 'text', stepName: s.name, prompt: 'Explain your decision as you would to the person who asked.' });
    }
  }
  if (!tasks.length) throw new Error(role ? `${role.name} doesn't do any step in this workflow: link the role (or someone holding it) to the steps it does.` : 'This workflow has no steps to assess.');
  const data = scenario && Object.keys(scenario.data).length ? Object.entries(scenario.data).map(([k, v]) => `${k}: ${v}`).join('\n') : '';
  return {
    title: `${role?.name ?? 'Job'} simulation: ${wf.name}`,
    roleName: role?.name ?? '',
    workflowName: wf.name,
    intro: `You'll work through part of how this team handles "${wf.name}", using practice data made up for this assessment. Answer as you would on the job.`,
    steps: unique.filter((s) => s.kind !== 'workflow').map((s) => ({ name: s.name, kind: NODE_KINDS[s.kind].label, description: s.description, by: doerLabel(model, s) })),
    syntheticData: data,
    tasks,
  };
}

// --- Firestore ------------------------------------------------------------------------------------------------------

const ref = (token: string) => doc(db(), 'assessmentSessions', token);

export async function saveSession(s: AssessmentSession) {
  if (!firebaseEnabled) throw new Error('Candidate links need company accounts on this site.');
  await setDoc(ref(s.id), s);
}

export function watchSessions(companyId: string, onChange: (list: AssessmentSession[]) => void): Unsubscribe {
  return onSnapshot(
    query(collection(db(), 'assessmentSessions'), where('companyId', '==', companyId)),
    (snap) => onChange(snap.docs.map((d) => d.data() as AssessmentSession).sort((a, b) => b.createdAt.localeCompare(a.createdAt))),
    () => onChange([])
  );
}

export async function loadSession(token: string): Promise<AssessmentSession | null> {
  const s = await getDoc(ref(token));
  return s.exists() ? (s.data() as AssessmentSession) : null;
}

export async function loadSubmission(token: string): Promise<AssessmentSubmission | null> {
  const s = await getDoc(doc(db(), 'assessmentSessions', token, 'submission', 'main')).catch(() => null);
  return s?.exists() ? (s.data() as AssessmentSubmission) : null;
}

export async function submit(token: string, sub: AssessmentSubmission) {
  await setDoc(doc(db(), 'assessmentSessions', token, 'submission', 'main'), sub);
}

export async function reviewSession(token: string, review: AssessmentSession['review'], status?: AssessmentSession['status']) {
  await updateDoc(ref(token), { review, ...(status && { status }) });
}

export const sessionLink = (token: string) => `${candidateOrigin()}/assess/${token}`;
