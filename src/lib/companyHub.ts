import type { Assignment, AssessmentTest, Business, JobPosting, Project, ProjectTask, TeamMember, TestDraft, User } from '../types';
import { storeFor, type MapSource } from './modelStore';
import type { CompanyModel } from './companyModel';
import { companyNotesNow } from './companyNotes';
import { htmlToText } from './deskData';

/**
 * Everything about the company, cut down for the home chat (user, 2026-12-11: "the AI chat is a central hub"): its
 * profile, jobs and who applied, its own tests and drafts, training and who it's assigned to, the team, Project manager
 * boards, its docs and notes, and the Company Map (departments, people, apps, automations, AI agents). Sent with every message so the chat
 * can answer anything about the company and act on it.
 */
export interface HubInput {
  business?: Business;
  jobs: JobPosting[];
  tests: AssessmentTest[];
  drafts: TestDraft[];
  candidates: User[];
  team: TeamMember[];
  assignments: Assignment[];
  projects: Project[];
  tasks: ProjectTask[];
  mapSource?: MapSource;
}

const cut = (s: unknown, n: number) => {
  const t = String(s ?? '').replace(/\s+/g, ' ').trim();
  return t.length > n ? `${t.slice(0, n - 1)}…` : t;
};

// The map as it is now: the first full read of its store, or nothing after a short wait
function mapNow(source?: MapSource): Promise<CompanyModel | null> {
  if (!source || source.kind === 'demo') return Promise.resolve(null);
  return new Promise((resolve) => {
    let done = false;
    let stop: (() => void) | undefined;
    const finish = (m: CompanyModel | null) => {
      if (done) return;
      done = true;
      resolve(m);
      setTimeout(() => stop?.(), 0);
    };
    const timer = setTimeout(() => finish(null), 2500);
    try {
      stop = storeFor(source).subscribe((s) => {
        if (!s.loading) {
          clearTimeout(timer);
          finish(s.model);
        }
      });
    } catch {
      finish(null);
    }
  });
}

export async function companyHub(input: HubInput): Promise<Record<string, unknown>> {
  const { business } = input;
  const mine = <T extends { businessId?: string }>(list: T[]) => (business ? list.filter((x) => x.businessId === business.id) : list);
  const jobs = mine(input.jobs);
  const tests = input.tests.filter((t) => t.type === 'custom' && (!business || t.businessId === business.id));
  const titleOf = (id: string) => input.tests.find((t) => t.id === id)?.title ?? id;
  const best = (c: User, testId: string) => c.testResults.filter((r) => r.testId === testId).reduce((n, r) => Math.max(n, r.score), -1);
  const projects = mine(input.projects);
  const team = mine(input.team);
  const nameOfMember = (id: string) => team.find((m) => m.id === id)?.name ?? 'someone';
  const [map, notes] = await Promise.all([mapNow(input.mapSource), business ? companyNotesNow(business.id).catch(() => []) : []]);
  const nodeName = (id?: string) => (id && map?.nodes.find((n) => n.id === id)?.name) || undefined;
  const ofKind = (...kinds: string[]) => (map?.nodes ?? []).filter((n) => kinds.includes(n.kind));

  return {
    profile: business
      ? {
          name: business.name,
          industry: business.industry,
          headquarters: business.headquarters,
          size: business.companySize,
          website: business.websiteUrl,
          about: cut(business.description, 600),
          tools: business.techStack,
          plan: business.plan ?? 'free',
        }
      : { name: 'Corprax team (every company)' },
    jobs: jobs.slice(0, 40).map((j) => {
      const applied = input.candidates.filter((c) => c.appliedJobIds.includes(j.id));
      return {
        id: j.id,
        title: j.title,
        status: j.status,
        posted: j.postedDate,
        ...(j.closingDate && { closes: j.closingDate }),
        where: `${j.location} · ${j.workType}`,
        salary: j.salaryRange,
        tests: j.testIds.map(titleOf),
        sentTo: j.invitations.length,
        applicants: j.applicantCount,
        // Who applied, with their best score on each of the job's tests
        applied: applied.slice(0, 25).map((c) => ({
          id: c.id,
          name: c.name,
          title: c.title,
          scores: j.testIds.map((t) => ({ test: titleOf(t), score: best(c, t) })).filter((s) => s.score >= 0),
        })),
      };
    }),
    ownTests: tests.slice(0, 60).map((t) => {
      const took = input.candidates.filter((c) => c.testResults.some((r) => r.testId === t.id));
      const scores = took.map((c) => best(c, t.id));
      return {
        id: t.id,
        title: t.title,
        kind: t.purpose === 'training' ? 'training' : t.questions.some((q) => q.desktop) ? 'job simulation' : 'skills test',
        level: t.difficulty,
        minutes: t.estimatedMinutes,
        skills: t.skillsTested,
        onJobs: jobs.filter((j) => j.testIds.includes(t.id)).map((j) => j.title),
        taken: took.length,
        ...(scores.length && { averageScore: Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) }),
      };
    }),
    drafts: mine(input.drafts)
      .slice(0, 20)
      .map((d) => ({ title: (d as { title?: string }).title || 'Untitled draft' })),
    team: team.map((m) => ({ name: m.name, status: m.status, ...(m.joinedAt && { joined: m.joinedAt.slice(0, 10) }) })),
    training: mine(input.assignments)
      .slice(0, 60)
      .map((a) => ({ who: nameOfMember(a.memberId), test: titleOf(a.testId), assigned: a.assignedAt.slice(0, 10), ...(a.dueDate && { due: a.dueDate }) })),
    boards: projects.slice(0, 20).map((p) => {
      const tasks = input.tasks.filter((t) => t.projectId === p.id);
      return {
        name: p.name,
        kind: p.kind ?? 'project',
        items: tasks.length,
        open: tasks.filter((t) => t.status !== 'done').length,
        recent: tasks.slice(0, 12).map((t) => `${cut(t.title, 80)} (${t.status}${t.dueDate ? `, due ${t.dueDate}` : ''})`),
      };
    }),
    companyMap: map
      ? {
          departments: ofKind('department', 'team').map((n) => n.name),
          people: ofKind('employee', 'role')
            .slice(0, 60)
            .map((n) => `${n.name}${nodeName(n.departmentId) ? ` (${nodeName(n.departmentId)})` : ''}`),
          apps: ofKind('application', 'database', 'api', 'integration', 'external')
            .slice(0, 60)
            .map((n) => n.name),
          automations: ofKind('workflow')
            .slice(0, 40)
            .map((n) => ({ name: n.name, what: cut(n.description, 200), status: n.status, ...(nodeName(n.departmentId) && { department: nodeName(n.departmentId) }) })),
          agents: ofKind('agent')
            .slice(0, 40)
            .map((n) => ({ name: n.name, what: cut(n.description, 200), status: n.status, ...(nodeName(n.departmentId) && { department: nodeName(n.departmentId) }) })),
          documents: ofKind('document', 'kpi')
            .slice(0, 30)
            .map((n) => n.name),
        }
      : 'not set up yet',
    // Project manager → Docs & notes: pinned and latest first, the start of each
    docsAndNotes: notes.slice(0, 20).map((n) => ({ title: n.title || 'Untitled', changed: n.updatedAt.slice(0, 10), by: n.updatedByName, text: cut(htmlToText(n.body), 700) })),
  };
}
