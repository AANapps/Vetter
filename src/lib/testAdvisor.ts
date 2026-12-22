import { signedInHeaders } from './aiRequest';
import { aiSimulationsFor } from './sectors';
import { AssessmentTest, Business, JobPosting, TestKind, User } from '../types';
import { Suggestion, libraryFor, matchExisting } from './testGeneration';
import { orderedQuestions, QUESTION_STYLES, groupQuestions } from './questionTypes';
import type { BuildStep, ChatState, TestPlan } from './testChat';

// A test built in the home chat, kept by the app so it carries on while the company looks at the test: the test chat's
// state (its draft is the saved test), the saved test's id, and while it's working, its progress
export interface HomeBuild {
  chat: ChatState;
  kind: TestKind;
  testId?: string;
  working: boolean;
  stage?: string;
  steps?: BuildStep[];
  // Before it's built: the plan the company is looking over, which each message changes until it presses Build
  planning?: boolean;
  plan?: TestPlan;
}

// One line of a test's outline: the questions it numbers, what they are and what they cover
export interface OutlineItem {
  from: number;
  to: number;
  label: string;
  detail: string;
}

// A test's questions as the candidate meets them, in sections: each hands-on task or case with its questions, and
// runs of the same kind of question together
export function testOutline(test: AssessmentTest): OutlineItem[] {
  const styleOf = (type: string) => QUESTION_STYLES.find((s) => s.type === type)?.label ?? type;
  const items: (OutlineItem & { type?: string; titles?: string[] })[] = [];
  let n = 0;
  for (const group of groupQuestions(orderedQuestions(test.questions))) {
    const counted = group.questions.filter((q) => q.type !== 'case');
    if (!counted.length) continue;
    const from = n + 1;
    n += counted.length;
    if (group.task) {
      const rest = counted.length - (group.task.type === 'case' ? 0 : 1);
      items.push({ from, to: n, label: group.task.title, detail: `${group.task.type === 'case' ? 'Case study' : styleOf(group.task.type)}${rest > 0 ? `, then ${rest} ${rest === 1 ? 'question' : 'questions'} on it` : ''}` });
      continue;
    }
    // Plain questions of the same kind in a row share a line
    const q = counted[0];
    const last = items[items.length - 1];
    if (last?.type === q.type && last.to === from - 1) {
      last.to = n;
      last.titles!.push(q.title);
    } else items.push({ from, to: n, label: styleOf(q.type), detail: '', type: q.type, titles: [q.title] });
  }
  return items.map((i) => ({ from: i.from, to: i.to, label: i.label, detail: i.titles ? `${i.titles.slice(0, 4).join(', ')}${i.titles.length > 4 ? '…' : ''}` : i.detail }));
}

// The company home's chat (server/testAdvisor.ts does the AI side): who they're hiring in, a roadmap, the library tests
// that fit and custom pieces worth building out. Without the AI, the library is still matched on the words used.

export interface CustomIdea {
  title: string;
  kind: 'app' | 'sheet' | 'database' | 'code' | 'written' | 'mixed';
  why: string;
  // What the test chat is seeded with, to build it
  brief: string;
}

export interface AdvisorTurn {
  role: 'user' | 'assistant';
  text: string;
  roadmap?: { step: string; detail: string }[];
  existing?: Suggestion[];
  custom?: CustomIdea[];
  // Candidates on Corprax who suit the role, when the company asked to see some, each with why
  people?: SuggestedPerson[];
  // The company's own job or job simulation the people were found for, when the company named one
  forJob?: string;
  forTest?: string;
  forTitle?: string;
  // Live, tutor-led training from Corprax's catalogue that matches what the company asked for (ids in TRAINING)
  training?: string[];
  // What the chat took the company to want: people, a test, both, or it couldn't tell and asked
  intent?: AdvisorIntent;
  // Quick answers to a question the reply asks
  options?: string[];
  // A button to where this is done, in the other product (src/lib/crossRoute.ts): Work's agents, map or CRM
  go?: { tab: string; label: string };
  // For a test: what Corprax's AI would write it from
  brief?: string;
  // Set when the reply is a failure rather than advice
  error?: boolean;
  // Written by Corprax itself on coming back from the AI creator: what was just made (saved, or kept as a draft)
  created?: {
    title: string;
    kind: TestKind;
    testId?: string;
    draft?: boolean;
    questions: number;
    apps: number;
    // Built in this chat: what it covers, and its questions in sections ("Questions 1–4: ...")
    description?: string;
    outline?: OutlineItem[];
    // A change to a test already made in this chat
    updated?: boolean;
  };
  // Every question Corprax plans to write, listed for the company to change before pressing Build
  plan?: TestPlan;
  // Planning failed before there was a plan: what to try again with
  retryPlan?: { brief: string; kind: TestKind };
  // It failed because the company's AI credit ran out
  needsCredit?: boolean;
  // The second step, once the kind is picked: what it should focus on, from the ideas worth building or typed in
  // (written by Corprax itself)
  askFocus?: { brief: string; kind: TestKind; ideas: CustomIdea[] };
}

export type AdvisorIntent = 'candidates' | 'test' | 'both' | 'training' | 'answer' | 'unclear';

export interface SuggestedPerson {
  candidateId: string;
  reason: string;
  // Skills the role needs that they haven't verified, and a brief for a test that would check them
  gaps?: string[];
  testBrief?: string;
}

export const CUSTOM_KIND_LABELS: Record<CustomIdea['kind'], string> = {
  app: 'App simulation',
  sheet: 'Spreadsheet task',
  database: 'Database task',
  code: 'Coding task',
  written: 'Written case',
  mixed: 'Custom test',
};

// Without the AI, what a message is after: a test when it names one, people when it's looking for someone
const ASKS_FOR_TEST = /\b(tests?|assessments?|exams?|quiz|screening task)\b/i;
const ASKS_FOR_PEOPLE = /\b(candidates?|people|applicants?|who (could|might|would)|talent|profiles?|looking for|need(s|ing)? (a|an|some)|hiring (a|an)|find (me )?(a|an|some|someone))\b/i;

// Without the AI: candidates whose title or verified skills share words with what was asked, best scores first
function matchPeople(asked: string, candidates: User[]) {
  const words = asked.toLowerCase().split(/[^a-z0-9+#]+/).filter((w) => w.length > 2 && !['the', 'and', 'for', 'who', 'candidates', 'candidate', 'people', 'show', 'some', 'with', 'that', 'could', 'might', 'suit', 'role'].includes(w));
  return candidates
    .map((c) => {
      const hay = `${c.title} ${c.verifiedSkills.map((s) => s.skillName).join(' ')}`.toLowerCase();
      const hits = words.filter((w) => hay.includes(w)).length;
      const best = [...c.verifiedSkills].sort((a, b) => b.score - a.score).slice(0, 2);
      return { c, hits, best };
    })
    .filter((m) => m.hits > 0)
    .sort((a, b) => b.hits - a.hits || (b.best[0]?.score ?? 0) - (a.best[0]?.score ?? 0))
    .slice(0, 5)
    .map(({ c, best }) => ({
      candidateId: c.id,
      reason: `${c.title || 'Candidate'}${best.length ? `, scored ${best.map((s) => `${s.skillName} (${s.score})`).join(' and ')}` : ''}.`,
    }));
}

export async function askAdvisor(turns: AdvisorTurn[], tests: AssessmentTest[], business?: Business, candidates: User[] = [], jobs: JobPosting[] = [], hub?: Record<string, unknown>): Promise<AdvisorTurn> {
  const library = libraryFor(tests, business);
  // The company's own jobs and job simulations, so "find me the best candidates for my job" means the one it named
  const titleOf = (id: string) => tests.find((t) => t.id === id)?.title ?? id;
  const myJobs = jobs.filter((j) => !business || j.businessId === business.id);
  // (the Corprax team, with no company, gets every company's)
  const mySims = tests.filter((t) => t.type === 'custom' && !!t.businessId && (!business || t.businessId === business.id) && t.purpose !== 'training').reverse();
  const theirTests = new Set([...myJobs.flatMap((j) => j.testIds), ...mySims.map((t) => t.id)]);
  // Only so many fit in the chat: those who took the company's tests or were sent its jobs go first
  const linked = (c: User) => c.testResults.some((r) => theirTests.has(r.testId)) || myJobs.some((j) => j.invitations.some((i) => i.candidateId === c.id));
  candidates = [...candidates.filter(linked), ...candidates.filter((c) => !linked(c))];
  const messages = turns.filter((t) => !t.error).map(({ role, text }) => ({ role, text }));
  let res: Response | undefined;
  let body: Record<string, any> = {};
  try {
    res = await fetch('/api/test-advisor', {
      method: 'POST',
      // Signed in, so the chat is charged to the company's AI credit like the rest of Corprax's AI
      headers: await signedInHeaders(),
      body: JSON.stringify({
        messages,
        company: business?.name,
        // Everything about the company (src/lib/companyHub.ts), so the chat can answer anything about it
        ...(hub && { hub }),
        simulations: aiSimulationsFor(business),
        candidates: candidates.map((c) => ({
            id: c.id,
            title: c.title,
            location: c.location,
            ...(c.careerStage && { stage: c.careerStage }),
            years: c.yearsExperience,
            work: c.workPreference,
            ...((c.studySubject || c.university) && { studied: [c.studySubject, c.university].filter(Boolean).join(', ') }),
            skills: c.verifiedSkills.map((s) => ({ name: s.skillName, score: s.score, level: s.level })),
            ...(c.experience?.length && { jobs: c.experience.slice(0, 5).map((j) => `${j.role} at ${j.company}, ${j.start} to ${j.end ?? 'now'}`) }),
            tests: new Set(c.testResults.map((r) => r.testId)).size,
            // Their best score on each of this company's jobs' tests and its own job simulations
            ...(() => {
              const best: Record<string, number> = {};
              for (const r of c.testResults) if (theirTests.has(r.testId)) best[r.testId] = Math.max(best[r.testId] ?? 0, r.score);
              return Object.keys(best).length ? { scores: Object.entries(best).map(([test, score]) => ({ test, score })) } : {};
            })(),
            ...(myJobs.some((j) => j.invitations.some((i) => i.candidateId === c.id)) && {
              onJobs: myJobs.filter((j) => j.invitations.some((i) => i.candidateId === c.id)).map((j) => j.id),
            }),
        })),
        myJobs: myJobs.slice(0, 30).map((j) => ({
          id: j.id,
          title: business ? j.title : `${j.title} (${j.companyName})`,
          status: j.status,
          location: `${j.location} · ${j.workType}`,
          ...(j.experienceLevel && { level: j.experienceLevel }),
          description: j.description.slice(0, 1500),
          ...(j.responsibilities?.length && { responsibilities: j.responsibilities.slice(0, 10) }),
          ...(j.qualifications?.length && { qualifications: j.qualifications.slice(0, 10) }),
          skills: j.requirements.map((r) => `${r.skillName} (${r.importance})`),
          tests: j.testIds.map((id) => ({ id, title: titleOf(id) })),
        })),
        mySimulations: mySims.slice(0, 30).map((t) => ({
          id: t.id,
          title: business ? t.title : `${t.title} (${t.companyName ?? 'a company'})`,
          roles: t.roles ?? [],
          skills: t.skillsTested,
          description: t.description.slice(0, 600),
          onJobs: myJobs.filter((j) => j.testIds.includes(t.id)).map((j) => j.id),
        })),
        library: library.map((t) => ({
          id: t.id,
          title: t.title,
          category: t.category,
          difficulty: t.difficulty,
          skills: t.skillsTested,
          roles: t.roles ?? [],
          description: t.description,
          minutes: t.estimatedMinutes,
          types: [...new Set(t.questions.map((q) => q.type))],
        })),
      }),
    });
    body = await res.json().catch(() => ({}));
  } catch {
    return { role: 'assistant', text: "Couldn't reach Corprax. Check your connection and try again.", error: true };
  }

  // No AI here (or no endpoint at all): the library tests that share the most words with what they asked for
  if (!res.ok && (body.error === 'not-configured' || res.status === 404)) {
    const asked = messages.filter((m) => m.role === 'user').map((m) => m.text).join('\n');
    const lastAsk = messages[messages.length - 1]?.text ?? '';
    if (ASKS_FOR_PEOPLE.test(lastAsk) && !ASKS_FOR_TEST.test(lastAsk)) {
      const people = matchPeople(asked, candidates);
      return {
        role: 'assistant',
        text: people.length
          ? "Corprax's AI isn't switched on here, so these are the candidates whose titles and test scores match the words you used."
          : "Corprax's AI isn't switched on here, and no candidate's title or test scores match those words. Try naming the skills or the role.",
        intent: 'candidates',
        people,
      };
    }
    const existing = matchExisting(asked, library);
    return {
      role: 'assistant',
      text: existing.length
        ? "Corprax's AI isn't switched on here, so these are the library tests that match the words you used. Use one as it is, or edit a copy to make it your own."
        : "Corprax's AI isn't switched on here, and no library test matches those words. Try naming the skills or tools, or create a test yourself.",
      existing,
    };
  }
  if (res.status === 402) return { role: 'assistant', text: 'Your company is out of AI credit. Top up, or wait for next month’s included credit, to keep chatting.', error: true, needsCredit: true };
  if (!res.ok) return { role: 'assistant', text: body.error || `Something went wrong (${res.status}). Try again.`, error: true };

  const existing: Suggestion[] = ((body.existing ?? []) as { testId: string; reason: string }[]).flatMap(({ testId, reason }) => {
    const test = library.find((t) => t.id === testId);
    return test ? [{ test, reason }] : [];
  });
  return {
    role: 'assistant',
    text: String(body.reply ?? '').trim(),
    roadmap: body.roadmap ?? [],
    existing,
    custom: body.custom ?? [],
    people: body.people ?? [],
    ...(body.forJob && myJobs.some((j) => j.id === body.forJob) && { forJob: body.forJob }),
    ...(body.forTest && mySims.some((t) => t.id === body.forTest) && { forTest: body.forTest }),
    ...((myJobs.find((j) => j.id === body.forJob) ?? mySims.find((t) => t.id === body.forTest)) && { forTitle: (myJobs.find((j) => j.id === body.forJob) ?? mySims.find((t) => t.id === body.forTest))!.title }),
    intent: body.intent,
    options: (body.options ?? []).slice(0, 4),
    brief: String(body.brief ?? '').trim() || undefined,
  };
}
