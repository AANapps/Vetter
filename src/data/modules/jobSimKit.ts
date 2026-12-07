import { AssessmentTest, Capability, Question } from '../../types';
type TestRole = NonNullable<AssessmentTest['roles']>[number];
type Category = AssessmentTest['category'];
import { DeskPhase, DesktopConfig } from '../../lib/desktop';
import { tc } from '../simulationKit';

/**
 * The shape of every job simulation Corprax makes (not the tests a company designs for itself): 40 minutes on the
 * desktop (src/components/Desktop.tsx), in five parts.
 *
 *   1. Briefing                2 min (not marked)  Company, role, manager, tools
 *   2. Core task              12 min               The most important work of the job, simple first, then harder
 *   3. Curveball               6 min               Something changes or goes wrong; adapt
 *   4. Juggling and judgement 10 min               Several demands at once, plus one grey-area decision with a reason
 *   5. Report back             7 min               Summarise the work for a manager or another team
 *      Buffer                  3 min               Reading, switching tools and saving
 *
 * To fit 40 minutes: the data is pre-loaded (the candidate works, not sets up); every task counts twice (the report
 * back is marked on how it's written and on whether it names the issue planted in the day); two environments, three at
 * most, besides Mail; short instructions, since reading time counts.
 *
 * Each part's brief appears on the desktop as it starts, and its emails (the curveball, the new demands) land then.
 * Checks are numbered by part: 2.1, 2.2 … 5.3.
 *
 * A FOCUSED job simulation (the company asked to test one specific thing only, e.g. importing and exporting in one
 * app) has only the parts the company asked for, in spec.parts, each with its own title and minutes: no briefing,
 * curveball, juggling or report unless asked. The slots core/curveball/juggling/report then just order the parts.
 */

export type JobSimPart = 'core' | 'curveball' | 'juggling' | 'report';

export const JOB_SIM_PHASES: Omit<DeskPhase, 'brief'>[] = [
  { id: 'briefing', title: 'Briefing', minutes: 2, scored: false },
  { id: 'core', title: 'Core task', minutes: 12, scored: true },
  { id: 'curveball', title: 'Curveball', minutes: 6, scored: true },
  { id: 'juggling', title: 'Juggling and judgement', minutes: 10, scored: true },
  { id: 'report', title: 'Report back', minutes: 7, scored: true },
];
export const JOB_SIM_BUFFER_MINUTES = 3;
export const JOB_SIM_MINUTES = JOB_SIM_PHASES.reduce((n, p) => n + p.minutes, 0) + JOB_SIM_BUFFER_MINUTES;

// A check: the part it belongs to, what it looks for, how it's read off the desktop, the answer (or a rubric), and the
// AI-at-work capability it shows (src/lib/capabilities.ts), if it's not about the job's own skills
export type JobSimCheck = [part: JobSimPart, description: string, input: string, expected: string | { rubric: string[] }, capability?: Capability];

// The work environments besides Mail, Files, the AI assistant and the AI agents (which every desktop may have)
const SUPPORTING_APPS = ['mail', 'files', 'ai', 'agents', 'people'];

// A focused day's own parts (see above), in order
export type JobSimPartSpec = { id: JobSimPart | 'briefing'; title: string; minutes: number };

export interface JobSimSpec {
  testId: string;
  // A focused day: only these parts (otherwise the standard five)
  parts?: JobSimPartSpec[];
  // A focused day's title (otherwise "<role> Job Simulation: A Day at <company>")
  title?: string;
  questionId: string;
  // e.g. "Data Analyst"
  role: string;
  company: string;
  // The day, e.g. "Monday at Ridgeway Coffee"
  day: string;
  description: string;
  skillsTested: string[];
  roles: TestRole[];
  category: Category;
  passingScore?: number;
  // The scenario brief shown beside the desktop, and the briefing (company, role, manager, tools)
  scenario: string;
  scenarioWithoutAi?: string;
  briefing: string;
  // Each marked part's brief: short, since reading time counts
  briefs: Partial<Record<JobSimPart, string>>;
  // The briefing and briefs as they read with no AI in the day (the AI overlay's parts taken out), where they differ
  briefingWithoutAi?: string;
  briefsWithoutAi?: Partial<Record<JobSimPart, string>>;
  desktop: Omit<DesktopConfig, 'phases'>;
  checks: JobSimCheck[];
}

// The task's note on the agents, taken out again when a job runs the day with no AI (src/lib/jobTests.ts)
export const AGENTS_NOTE = "\n\nAI agents work alongside you (the Agents app): hand them work with a clear brief, check what they send back, flag what's wrong and approve only what you'd put your name to.";

const PART_NUMBER: Record<JobSimPart, number> = { core: 2, curveball: 3, juggling: 4, report: 5 };

export function jobSimulation(spec: JobSimSpec): AssessmentTest {
  const focused = !!spec.parts?.length;
  const shape: Omit<DeskPhase, 'brief'>[] = focused
    ? spec.parts!.map((p) => ({ id: p.id, title: p.title, minutes: Math.max(1, Math.round(p.minutes)), scored: p.id !== 'briefing' }))
    : JOB_SIM_PHASES;
  const phases: DeskPhase[] = shape.map((p) => {
    const without = p.id === 'briefing' ? spec.briefingWithoutAi : spec.briefsWithoutAi?.[p.id as JobSimPart];
    return { ...p, brief: (p.id === 'briefing' ? spec.briefing : spec.briefs[p.id as JobSimPart]) ?? '', ...(without && { briefWithoutAi: without }) };
  });
  const marked = phases.filter((p) => p.scored).map((p) => p.id as JobSimPart);
  const buffer = focused ? Math.min(JOB_SIM_BUFFER_MINUTES, 2) : JOB_SIM_BUFFER_MINUTES;
  const minutes = phases.reduce((n, p) => n + p.minutes, 0) + buffer;
  const desktop: DesktopConfig = { ...spec.desktop, phases };

  // The rules every Corprax job simulation keeps, checked when the library loads so a new one can't drift from them
  const problems: string[] = [];
  const environments = desktop.apps.filter((a) => !SUPPORTING_APPS.includes(a));
  if (environments.length > 3) problems.push(`${environments.length} environments (at most 3: ${environments.join(', ')})`);
  for (const m of desktop.inbox) if (m.phase && !phases.some((p) => p.id === m.phase)) problems.push(`email ${m.id} lands in an unknown part "${m.phase}"`);
  if (focused && new Set(phases.map((p) => p.id)).size !== phases.length) problems.push('a part is listed twice');
  if (focused && !marked.length) problems.push('no marked part');
  for (const part of marked) if (!spec.checks.some((c) => c[0] === part)) problems.push(`nothing marked in ${part}`);
  for (const c of spec.checks) if (!marked.includes(c[0])) problems.push(`a check is in ${c[0]}, which isn't a part of the day`);
  if (marked.includes('curveball') && !desktop.inbox.some((m) => m.phase === 'curveball')) problems.push('no curveball email');
  if (problems.length) throw new Error(`${spec.testId}: ${problems.join('; ')}`);

  const seen: Partial<Record<JobSimPart, number>> = {};
  // Numbered by the part's place in the day (a focused day starts at 1)
  const numberOf = (part: JobSimPart) => (focused ? phases.findIndex((p) => p.id === part) + 1 : PART_NUMBER[part]);
  const testCases = spec.checks.map(([part, d, input, e, capability], i) => {
    const n = (seen[part] = (seen[part] ?? 0) + 1);
    return { ...tc(`tc-${spec.questionId}-${i + 1}`, `${numberOf(part)}.${n} · ${d}`, input, typeof e === 'string' ? e : ''), ...(typeof e !== 'string' && { rubric: e.rubric }), ...(capability && { capability }) };
  });

  const plan = phases.map((p, i) => `${i + 1}. ${p.title}: ${p.minutes} min${p.scored ? '' : ' (not marked)'}`).join('\n');
  const task: Question = {
    id: spec.questionId,
    title: spec.day,
    type: 'desktop',
    prompt: `Your ${focused ? 'task' : 'day'} runs on the desktop in ${focused ? (phases.length === 1 ? 'one timed part' : `${phases.length} timed parts`) : 'five timed parts'}. Each part's tasks appear at the top of the desktop as it starts, and new emails land then. Everything stays open, so you can come back to earlier work.

${plan}
Plus ${buffer} min to read, switch between apps and check your work.

Your files and data are already on the computer. People reply to your emails.${desktop.apps.includes('agents') ? AGENTS_NOTE : ''}`,
    starterCode: '',
    desktop,
    testCases,
    timeLimitMinutes: minutes,
    weight: 100,
  };

  return {
    id: spec.testId,
    title: spec.title?.trim() || `${spec.role} Job Simulation: A Day at ${spec.company}`,
    description: spec.description,
    skillsTested: spec.skillsTested,
    roles: spec.roles,
    type: 'standard',
    category: spec.category,
    difficulty: 'Professional',
    passingScore: spec.passingScore ?? 70,
    scenario: { company: spec.company, role: spec.desktop.user.role, brief: spec.scenario },
    ...(spec.scenarioWithoutAi && { scenarioWithoutAi: spec.scenarioWithoutAi }),
    questions: [task],
    totalQuestions: 1,
    estimatedMinutes: minutes,
  };
}
