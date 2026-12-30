import { collection, doc, getDocs, query, setDoc, where } from 'firebase/firestore';
import { AssessmentTest, Capability, Question, ResultBreakdown } from '../types';
import { db, firebaseEnabled } from './firebase';
import { assistantText } from './aiMarking';
import { assistantAnswer, matchAnswer, emailAnswer, multiAnswer, orderAnswer, orderedQuestions } from './questionTypes';
import type { QuestionRunResult } from './grading';
import { HANDS_ON } from './finalWork';
import { codeAnswer } from './languages';

/**
 * What a candidate actually answered on a test taken for a company, so the company can see the work behind the score
 * and check the marking. Kept in its own collection, which only the candidate, that company and the Corprax team can
 * read (firestore.rules), never on the public profile: the answers would give a test away.
 *
 * Each question is stored as the candidate saw it and as it was marked (the wording, their answer in words, the right
 * answer, every automatic check with what it expected and what it found), so it still reads right if the test is
 * changed later.
 */

export interface AnswerRecord {
  id: string;
  // The question's number as the candidate saw it; tasks and cases carry their label instead
  label: string;
  type: Question['type'];
  title: string;
  prompt: string;
  // Its share of the test's marks, and what it scored out of 100
  weight: number;
  score: number;
  aiMarked?: boolean;
  // The candidate's answer, readable: the option picked, the order they put things in, the text or code written
  answer: string;
  // Hands-on work: the conversation with the test's AI assistant, apart from the saved work so that can be opened
  aiChat?: string;
  // A skills test's desktop around its tasks (files saved, emails sent), kept once, on the first hands-on task
  desk?: string;
  // What a right answer is, where there's one to show
  correct?: string;
  feedback: string[];
  // The automatic checks on code, SQL and hands-on tasks: what each expected and what the candidate's work gave
  // credit: a partly-met check's share of a full mark; capability: the AI-at-work capability it shows (job simulations)
  checks?: { description: string; expected: string; actual: string; passed: boolean; credit?: number; capability?: Capability; skipped?: boolean }[];
  // The task a question is about, when it's about one
  task?: string;
}

export interface Submission {
  id: string;
  candidateId: string;
  candidateName: string;
  businessId: string;
  jobId?: string;
  testId: string;
  testTitle: string;
  score: number;
  // A job simulation: whether the AI assistant was on the desktop when it was taken
  aiAssistant?: boolean;
  // The AI score, apart from score (the job score), with each AI competency's and the AI condition
  ai?: ResultBreakdown['ai'];
  completedAt: string;
  answers: AnswerRecord[];
}

// Firestore refuses a document over 1 MiB; a hands-on task's saved state can be big, so each part is capped
const MAX_FIELD = 20_000;
const MAX_DOC = 900_000;
const MAX_DESKTOP = 600_000;
const cap = (text: string, max = MAX_FIELD) => (text.length > max ? `${text.slice(0, max)}\n… (cut short: ${text.length - max} more characters)` : text);

const lettered = (options: string[] = [], picked: number[]) => picked.map((i) => `${String.fromCharCode(65 + i)}. ${options[i] ?? '(unknown option)'}`).join('\n');

// One answer in words, and the right one, by how the question is answered
function readable(q: Question, raw: string): { answer: string; correct?: string } {
  switch (q.type) {
    case 'choice':
      return { answer: raw === '' ? '' : lettered(q.options, [Number(raw)]), correct: q.correctOption !== undefined ? lettered(q.options, [q.correctOption]) : undefined };
    case 'multi':
      return { answer: lettered(q.options, multiAnswer(raw)), correct: lettered(q.options, q.correctOptions ?? []) };
    case 'text':
      return { answer: raw, correct: (q.acceptedAnswers ?? []).join('  ·  ') };
    case 'written':
      return { answer: raw, correct: (q.rubric ?? []).filter((p) => p.trim()).map((p) => `• ${p}`).join('\n') };
    case 'assistant':
      return {
        answer: assistantAnswer(raw).final.trim() || assistantAnswer(raw).chat.length ? assistantText(raw) : '',
        correct: [
          'The work:',
          ...(q.rubric ?? []).filter((p) => p.trim()).map((p) => `• ${p}`),
          'Using the assistant:',
          ...(q.assistant?.process ?? []).map((p) => `• ${p}`),
        ].join('\n'),
      };
    case 'email': {
      const r = emailAnswer(raw);
      const t = q.email;
      return {
        answer: r.body.trim() || r.to.length ? `To: ${r.to.join(', ') || '(no one)'}\nCc: ${r.cc.join(', ') || '(no one)'}\nSubject: ${r.subject}\n\n${r.body}` : '',
        correct: [
          t ? `To: ${t.to.join(', ')}` : '',
          t?.cc.length ? `Cc: ${t.cc.join(', ')}` : '',
          t?.avoid.length ? `Not to: ${t.avoid.join(', ')}` : '',
          ...(q.rubric ?? []).filter((p) => p.trim()).map((p) => `• ${p}`),
        ].filter(Boolean).join('\n'),
      };
    }
    case 'order':
      return {
        answer: raw ? orderAnswer(q, raw).map((i, n) => `${n + 1}. ${q.items?.[i] ?? ''}`).join('\n') : '',
        correct: (q.items ?? []).map((item, n) => `${n + 1}. ${item}`).join('\n'),
      };
    case 'match': {
      const placed = matchAnswer(q, raw);
      return {
        answer: (q.pairs ?? []).map((p, i) => `${p.left} → ${placed[i] === null || placed[i] === undefined ? '(left empty)' : q.pairs![placed[i]!].right}`).join('\n'),
        correct: (q.pairs ?? []).map((p) => `${p.left} → ${p.right}`).join('\n'),
      };
    }
    case 'code':
      return { answer: codeAnswer(q, raw) };
    case 'sql':
    case 'schema':
      return { answer: raw === q.starterCode ? '' : raw };
    // Hands-on tasks are marked on what the candidate left behind; the checks show it, and the raw state is kept too
    default:
      return { answer: raw && raw !== q.starterCode ? raw : '' };
  }
}

export function answerRecords(
  test: AssessmentTest,
  codes: Record<string, string>,
  scores: Record<string, number>,
  feedback: Record<string, string[]>,
  runs: Record<string, QuestionRunResult>,
  aiMarked: Record<string, unknown>
): AnswerRecord[] {
  const ordered = orderedQuestions(test.questions);
  const tasks = ordered.filter((q) => q.type === 'case' || q.type === 'app' || q.type === 'sheet' || q.type === 'database');
  let number = 0;
  return ordered.flatMap((q): AnswerRecord[] => {
    // A case is material to read, with nothing to answer
    if (q.type === 'case') return [];
    number += 1;
    const run = runs[q.id];
    const { answer, correct } = readable(q, codes[q.id] ?? '');
    const task = q.taskId ? ordered.find((t) => t.id === q.taskId) : undefined;
    return [
      {
        id: q.id,
        label: `${number}`,
        type: q.type,
        title: q.title,
        prompt: cap(q.prompt, 4000),
        weight: q.weight,
        score: scores[q.id] ?? 0,
        ...(aiMarked[q.id] !== undefined && { aiMarked: true }),
        // Hands-on work's whole saved state is kept, so the company can open it as they left it
        answer: HANDS_ON.includes(q.type) ? cap(answer, MAX_DESKTOP) : cap(answer),
        ...(correct && { correct: cap(correct, 4000) }),
        feedback: feedback[q.id] ?? [],
        ...(run && 'testCaseResults' in run && run.testCaseResults.length > 0 && {
          checks: run.testCaseResults.map((r) => {
            const capability = q.testCases?.find((tc) => tc.id === r.id)?.capability;
            return { description: r.description, expected: cap(String(r.expected ?? ''), 2000), actual: cap(String(r.actual ?? ''), 2000), passed: r.passed, ...(!r.passed && r.credit && { credit: Math.round(r.credit * 100) / 100 }), ...(capability && { capability }), ...(r.skipped && { skipped: true }) };
          }),
        }),
        ...(task && { task: `${task.type === 'case' ? 'Case' : 'Task'} ${tasks.indexOf(task) + 1}: ${task.title}` }),
      },
    ];
  });
}

// Saved state of hands-on work is the first thing dropped if the whole thing is too big to store
export function fitted(sub: Submission): Submission {
  const size = () => new Blob([JSON.stringify(sub)]).size;
  if (size() <= MAX_DOC) return sub;
  // The biggest goes first, so the rest can still be opened
  for (const { id } of sub.answers.filter((a) => HANDS_ON.includes(a.type)).sort((a, b) => b.answer.length - a.answer.length)) {
    sub = { ...sub, answers: sub.answers.map((a) => (a.id === id ? { ...a, answer: '(too large to keep)' } : a)) };
    if (size() <= MAX_DOC) return sub;
  }
  sub = { ...sub, answers: sub.answers.map(({ desk: _, ...a }) => a) };
  if (size() <= MAX_DOC) return sub;
  return { ...sub, answers: sub.answers.map((a) => ({ ...a, answer: cap(a.answer, 2000) })) };
}

// Without Firebase (the demo), answers stay in this browser
const LOCAL = 'vetter-submissions';
const local = (): Submission[] => {
  try {
    return JSON.parse(localStorage.getItem(LOCAL) ?? '[]');
  } catch {
    return [];
  }
};

export async function saveSubmission(sub: Submission): Promise<void> {
  const data = JSON.parse(JSON.stringify(fitted(sub))) as Submission;
  if (!firebaseEnabled) {
    try {
      localStorage.setItem(LOCAL, JSON.stringify([data, ...local()].slice(0, 50)));
    } catch {
      // Storage full or blocked: the score is still saved, only the answers aren't
    }
    return;
  }
  await setDoc(doc(db(), 'submissions', data.id), data);
}

// Taken on their own, for no company: kept under the candidate, who alone can read it, until they apply somewhere with it
export const ownBusinessId = (candidateId: string) => `own:${candidateId}`;

// Which of a candidate's kept answers a company gets when they apply: for each of the job's tests it doesn't have
// already, the attempt the job counts (by its score), else the latest
export function answersToShare(all: Submission[], job: { id: string; businessId?: string; testIds: string[] }, counted: Record<string, number | undefined>): Submission[] {
  if (!job.businessId) return [];
  return job.testIds.flatMap((testId) => {
    const theirs = all.filter((s) => s.testId === testId).sort((a, b) => b.completedAt.localeCompare(a.completedAt));
    if (!theirs.length || theirs.some((s) => s.businessId === job.businessId)) return [];
    const from = theirs.find((s) => s.score === counted[testId]) ?? theirs[0];
    return [{ ...from, id: `${from.id}__${job.id}`, businessId: job.businessId!, jobId: job.id }];
  });
}

// Applying with a test done earlier (from the library, or for another company): this company gets those answers too, so
// See results opens on them (user, 2026-12-30)
export async function shareAnswers(candidateId: string, job: { id: string; businessId?: string; testIds: string[] }, counted: Record<string, number | undefined>): Promise<void> {
  if (!job.businessId || !job.testIds.length) return;
  const all = firebaseEnabled
    ? (await getDocs(query(collection(db(), 'submissions'), where('candidateId', '==', candidateId)))).docs.map((d) => d.data() as Submission)
    : local().filter((s) => s.candidateId === candidateId);
  for (const s of answersToShare(all, job, counted)) await saveSubmission(s);
}

// A candidate's answers on a company's tests, newest first. The query names the company, as the rules require
export async function loadSubmissions(businessId: string, candidateId: string): Promise<Submission[]> {
  const all = firebaseEnabled
    ? (await getDocs(query(collection(db(), 'submissions'), where('businessId', '==', businessId), where('candidateId', '==', candidateId)))).docs.map((d) => d.data() as Submission)
    : local().filter((s) => s.businessId === businessId && s.candidateId === candidateId);
  return all.sort((a, b) => b.completedAt.localeCompare(a.completedAt));
}
