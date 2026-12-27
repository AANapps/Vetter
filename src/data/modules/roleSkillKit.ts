import { AssessmentTest, Question } from '../../types';
import { DeskEmail, DesktopConfig } from '../../lib/desktop';
import { libraryPage } from '../../lib/libraryApps';
import { tc } from '../simulationKit';
import { forField } from './moduleField';

/**
 * The skills tests of the roles that began with a job simulation alone (roleSkillsTech.ts, roleSkillsBusiness.ts), in the
 * Data Analyst shape: two question sets, then two tasks of about five minutes on a desktop with the role's own app, each
 * with four numbered questions marked on their own checks. New ones wait for the Corprax team (AWAITING_APPROVAL).
 */

type Role = NonNullable<AssessmentTest['roles']>[number];

export interface Workplace {
  company: string;
  role: string; // the candidate's job title
  me: string; // their email
  time: string;
  brief: string;
  people: { name: string; role: string; email: string }[];
}

export type SkillCheck = [question: number, description: string, input: string, expected: string | string[]];

export const mailFrom = (w: Workplace, who: string, id: string, date: string, subject: string, body: string, attachments?: DeskEmail['attachments']): DeskEmail => {
  const p = w.people.find((x) => x.name === who);
  if (!p) throw new Error(`${id}: nobody called ${who} at ${w.company}`);
  return { id, from: `${p.name} <${p.email}>`, to: [w.me], date, subject, body, ...(attachments && { attachments }) };
};

export const skillTask = (
  w: Workplace,
  o: { id: string; title: string; prompt: string; apps: string[]; library?: { id: string; label: string; data: unknown }; checks: SkillCheck[]; minutes?: number } & Pick<DesktopConfig, 'inbox' | 'files' | 'work' | 'workbook' | 'workbookName'>
): Question => ({
  id: o.id,
  title: o.title,
  type: 'desktop',
  prompt: o.prompt,
  starterCode: '',
  desktop: {
    user: { name: 'You', email: w.me, role: w.role },
    company: w.company,
    time: w.time,
    apps: ['mail', ...o.apps, 'files'],
    contacts: w.people,
    inbox: o.inbox,
    files: o.files,
    work: o.work,
    workbook: o.workbook,
    workbookName: o.workbookName,
    ...(o.library && { customApps: [{ id: o.library.id, label: o.library.label, html: libraryPage(o.library.id, o.library.data) }] }),
  },
  testCases: o.checks.map(([n, d, input, e], i) => ({ ...tc(`tc-${o.id}-${i + 1}`, `Q${n} · ${d}`, input, typeof e === 'string' ? e : ''), ...(typeof e !== 'string' && { rubric: e }) })),
  timeLimitMinutes: o.minutes ?? 6,
  weight: 30,
});

export function skillTest(o: { id: string; skill: string; field: string; role: Role; category: AssessmentTest['category']; description: string; skillsTested: string[]; at: Workplace; sets: Question[]; tasks: Question[] }): AssessmentTest {
  // Marks scaled to 100, the heaviest question taking any rounding difference
  const raw = [...o.sets, ...o.tasks];
  const total = raw.reduce((n, q) => n + q.weight, 0);
  const questions = raw.map((q) => ({ ...q, weight: Math.round((q.weight / total) * 100) }));
  questions.reduce((a, b) => (b.weight > a.weight ? b : a)).weight += 100 - questions.reduce((n, q) => n + q.weight, 0);
  return forField(
    {
      id: o.id,
      title: o.skill,
      description: o.description,
      skillsTested: o.skillsTested,
      roles: [o.role],
      type: 'standard',
      category: o.category,
      difficulty: 'Professional',
      passingScore: 70,
      scenario: { company: o.at.company, role: o.at.role, brief: o.at.brief },
      questions,
      totalQuestions: questions.filter((q) => q.type !== 'case').length,
      estimatedMinutes: questions.reduce((n, q) => n + q.timeLimitMinutes, 0),
    },
    o.skill,
    o.field
  );
}
