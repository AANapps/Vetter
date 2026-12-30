import { turnText } from './aiFiles';
import { splitScore } from './capabilities';
import { AssessmentTest, Question } from '../types';
import { QuestionRunResult } from './grading';
import { givenFiles, parseDesktop } from './desktop';
import { parseWorkbook } from './spreadsheet';
import { Move, applyMoves, credit, workToFind } from './workElsewhere';
import { codeAnswer, languageById } from './languages';
import { ASSISTANT_RESULT_SHARE, assistantAnswer, emailAnswer, emailMark } from './questionTypes';

// A second marking by Corprax's AI for code, SQL and short answers that the automatic checks didn't give full marks.
// It can only raise a score, never lower it, and code that still fails its checks can't reach full marks.

const MARKED_BY_AI: Question['type'][] = ['text', 'written', 'email', 'assistant', 'code', 'sql', 'schema', 'app', 'desktop'];
// An app task goes to the AI only for the writing done in it (its checks with marking points)
const writingChecks = (q: Question) => q.testCases.filter((tc) => tc.rubric?.length);
// The most a task can get from the AI while its automatic checks still fail
const CAP: Partial<Record<Question['type'], number>> = { code: 90, sql: 90, schema: 90, text: 100, written: 100 };
const TIMEOUT_MS = 45000;

export interface AiMark {
  score: number;
  feedback: string;
  // The checks still missed, when the AI found work the automatic checks didn't
  missed?: string[];
}

// The workbook a spreadsheet or desktop task was worked in, what it started as, and the files that came with the day
function workbookOf(q: Question, answer: string) {
  if (q.type === 'sheet') return { wb: parseWorkbook(answer || q.starterCode), starter: parseWorkbook(q.starterCode), given: [] };
  const state = parseDesktop(answer, q.desktop!);
  return { wb: parseWorkbook(state.workbook), starter: parseWorkbook(q.desktop!.workbook ?? ''), given: givenFiles(q.desktop!, state) };
}
const FIND = ':find';

function describe(q: Question, run: QuestionRunResult): { reference: string; autoResult: string } {
  if (q.type === 'app' || q.type === 'desktop') {
    const pieces = writingChecks(q).map((tc, i) => `PIECE ${i + 1}: ${tc.description}\nMarking points, each an equal share:\n${(tc.rubric ?? []).map((p, k) => `${k + 1}. ${p}`).join('\n')}`);
    return { reference: pieces.join('\n\n'), autoResult: 'Only the writing is to be marked here; the rest of the task was checked automatically.' };
  }
  if (q.type === 'text') return { reference: `Accepted answers: ${(q.acceptedAnswers ?? []).join(' | ')}`, autoResult: "Didn't match an accepted answer exactly." };
  if (q.type === 'assistant') {
    const points = (list: string[]) => list.map((p, i) => `${i + 1}. ${p}`).join('\n');
    return {
      reference: `THE WORK HANDED IN, ${ASSISTANT_RESULT_SHARE}% of the score, against these points, each an equal share:\n${points(q.rubric ?? [])}${
        q.solutionCode ? `\nModel work:\n${q.solutionCode}` : ''
      }\n\nHOW THEY USED THE ASSISTANT, ${100 - ASSISTANT_RESULT_SHARE}% of the score, from the conversation, against these points, each an equal share:\n${points(
        q.assistant?.process ?? []
      )}\n\nThe material they were given:\n${q.assistant?.material ?? '(none)'}\n\nThe assistant's private notes, including the weakness planted in it:\n${q.assistant?.brief ?? ''}`,
      autoResult: 'A rough first mark on the final work only; mark the work and the conversation properly.',
    };
  }
  if (q.type === 'email') {
    const last = q.email?.thread.at(-1);
    return {
      reference: `The email being replied to, from ${last?.from ?? 'a colleague'}: ${last?.subject ?? ''}\n${last?.body ?? ''}\n\nMarking points for the reply, each an equal share:\n${(q.rubric ?? []).map((p, i) => `${i + 1}. ${p}`).join('\n')}${q.solutionCode ? `\n\nModel reply:\n${q.solutionCode}` : ''}`,
      autoResult: 'Who it was sent to is marked separately. Mark only what the reply says and how it says it.',
    };
  }
  if (q.type === 'written')
    return {
      reference: `Marking points, each an equal share:\n${(q.rubric ?? []).map((p, i) => `${i + 1}. ${p}`).join('\n')}${q.solutionCode ? `\n\nModel answer:\n${q.solutionCode}` : ''}`,
      autoResult: 'A rough first mark from matching words only; mark it properly against the points.',
    };
  const cases = run.testCaseResults
    .map((tc) => `${tc.passed ? 'PASSED' : 'FAILED'} ${tc.description}: input ${tc.input}, expected ${tc.expected}, got ${tc.actual}${tc.error ? ` (error: ${tc.error})` : ''}`)
    .join('\n');
  const failedToRun = run.type === 'sql' && !run.success ? `Query failed: ${run.errorMessage}\n` : '';
  return {
    reference: [
      q.language ? `A program in ${q.language === 'any' ? 'any language the candidate picks' : languageById(q.language)?.label ?? q.language}, reading each test case's input on standard input and printing the answer.` : '',
      q.solutionCode ? `Reference solution${q.language === 'any' ? ' (in Python)' : ''}:\n${q.solutionCode}` : '',
      q.contextData ? `Context: ${q.contextData}` : '',
    ]
      .filter(Boolean)
      .join('\n\n'),
    autoResult: `${failedToRun}${cases || 'No checks ran.'}`,
  };
}

const emailText = (answer: string) => {
  const r = emailAnswer(answer);
  return `To: ${r.to.join(', ')}\nCc: ${r.cc.join(', ')}\nSubject: ${r.subject}\n\n${r.body}`;
};

// The conversation with the assistant, then the work handed in
export const assistantText = (answer: string) => {
  const r = assistantAnswer(answer);
  const chat = r.chat.map((t) => `${t.role === 'user' ? 'CANDIDATE' : 'ASSISTANT'}: ${turnText(t)}`).join('\n\n');
  return `THE CONVERSATION (${r.chat.filter((t) => t.role === 'user').length} messages from the candidate):\n${chat || '(they did not use the assistant)'}\n\nTHE WORK HANDED IN:\n${r.final}`;
};

// Marks from the AI for the tasks worth a second look, or an empty result when it isn't available
export async function aiMarks(test: AssessmentTest, codes: Record<string, string>, perQuestion: Record<string, number>, runs: Record<string, QuestionRunResult>) {
  // The writing typed in an app task, piece by piece, as the AI reads it
  const appWriting = (q: Question, answer: string) => {
    const results = runs[q.id]?.testCaseResults ?? [];
    return writingChecks(q)
      .map((tc, i) => `PIECE ${i + 1}: ${tc.description}\n${results.find((r) => r.id === tc.id)?.actual ?? '(nothing written)'}`)
      .join('\n\n');
  };
  const items = test.questions
    .filter((q) => MARKED_BY_AI.includes(q.type) && perQuestion[q.id] < 100 && runs[q.id])
    .filter((q) => (q.type !== 'app' && q.type !== 'desktop') || writingChecks(q).length > 0)
    // Code is read as written (on a task open to any language, with the language picked), blank if left as it started
    .map((q) => ({ q, answer: q.type === 'code' && q.language ? codeAnswer(q, codes[q.id] ?? '') : codes[q.id] ?? '' }))
    // Nothing written, or the starter code untouched, has nothing to give credit for
    .filter(({ q, answer }) => answer.trim() !== '' && answer.trim() !== q.starterCode.trim())
    // An email goes to the marker as it was sent; nothing typed in the body is nothing to mark
    .filter(({ q, answer }) => q.type !== 'email' || emailAnswer(answer).body.trim() !== '')
    .filter(({ q, answer }) => q.type !== 'assistant' || assistantAnswer(answer).final.trim() !== '')
    .map(({ q, answer }) => ({
      id: q.id,
      type: q.type,
      title: q.title,
      prompt: q.prompt,
      answer: q.type === 'email' ? emailText(answer) : q.type === 'assistant' ? assistantText(answer) : q.type === 'app' || q.type === 'desktop' ? appWriting(q, answer) : answer,
      autoScore: perQuestion[q.id],
      ...describe(q, runs[q.id]),
    }));
  // Spreadsheet checks that failed where the candidate worked somewhere else too: the AI says where the work is, and the
  // same checks are run there (src/lib/workElsewhere.ts)
  const finds = test.questions.flatMap((q) => {
    const run = runs[q.id];
    if ((q.type !== 'sheet' && !(q.type === 'desktop' && q.desktop)) || !run) return [];
    const { wb, starter, given } = workbookOf(q, codes[q.id] ?? '');
    const find = workToFind(q, run.testCaseResults, wb, starter, given);
    return find ? [{ id: `${q.id}${FIND}`, type: 'workbook', title: q.title, prompt: q.prompt, answer: find.work, autoScore: perQuestion[q.id], reference: find.checks, autoResult: 'These checks failed where they looked.' }] : [];
  });
  if (items.length + finds.length === 0) return {};

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch('/api/grade-answers', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ items: [...finds, ...items] }),
      signal: controller.signal,
    });
    if (!res.ok) return {};
    const { marks } = (await res.json()) as { marks?: { id: string; score: number; feedback: string; moves?: Move[] }[] };
    const result: Record<string, AiMark> = {};
    // First the work found elsewhere, so a task's score counts it along with its writing
    for (const m of marks ?? []) {
      const q = finds.some((f) => f.id === m.id) && test.questions.find((x) => `${x.id}${FIND}` === m.id);
      if (!q || !m.moves?.length) continue;
      const run = runs[q.id];
      const { wb, starter, given } = workbookOf(q, codes[q.id] ?? '');
      const met = applyMoves(q, run.testCaseResults, wb, starter, given, m.moves);
      if (!Object.keys(met).length) continue;
      run.testCaseResults = credit(run.testCaseResults, met);
      result[q.id] = { score: splitScore(q, run.testCaseResults).score, feedback: '', missed: run.testCaseResults.filter((r) => !r.passed && !r.skipped).map((r) => r.description) };
    }
    for (const m of marks ?? []) {
      const q = test.questions.find((x) => x.id === m.id);
      if (!q || !items.some((it) => it.id === m.id)) continue;
      // A short answer the AI judges right in meaning gets full marks: typos and extra words cost nothing
      const aiScore = q.type === 'text' && m.score >= 80 ? 100 : Math.round(m.score);
      // A written answer is marked by the AI alone: the first mark only matched words, which can be gamed
      // An app task: the AI's mark replaces the rough one for its writing; its other checks stand as they were
      if (q.type === 'app' || q.type === 'desktop') {
        // Every writing check takes the AI's mark as its credit, so the job and AI scores (and the answers kept) use it
        const results = runs[q.id].testCaseResults;
        const ai = Math.max(0, Math.min(100, aiScore)) / 100;
        for (const r of results) if (q.testCases.find((tc) => tc.id === r.id)?.rubric?.length) r.credit = ai;
        result[q.id] = { score: splitScore(q, results).score, feedback: String(m.feedback ?? '').slice(0, 300) };
        continue;
      }
      const score = q.type === 'email' ? emailMark(q, emailAnswer(codes[q.id] ?? ''), Math.max(0, Math.min(100, aiScore))) : q.type === 'written' || q.type === 'assistant' ? Math.max(0, Math.min(100, aiScore)) : Math.max(perQuestion[q.id], Math.min(aiScore, CAP[q.type] ?? 90));
      result[q.id] = { score, feedback: String(m.feedback ?? '').slice(0, 300) };
    }
    return result;
  } catch {
    // Unreachable or too slow: the automatic marks stand
    return {};
  } finally {
    clearTimeout(timer);
  }
}
