/**
 * Taking a test before signing up: a visitor opens a link and starts straight away, a job simulation or a company's own
 * test too (user, 2026-12-30). The marked result is kept in this browser (not shown) until they create an account, then
 * saved to their new profile like any other result, with their feedback, and to the company whose link it was. One
 * finished test each: the next needs the account.
 */
import { AssessmentTest, JobPosting, PrivacyAgreement, ResultBreakdown, isJobSim } from '../types';
import type { AnswerRecord } from './submissions';
import type { IntegrityReport } from './integrity';
import { languageById } from './languages';
import { withJobAi } from './jobTests';

export interface GuestResult {
  testId: string;
  testTitle: string;
  score: number;
  durationSeconds: number;
  startedAt: string;
  completedTime: string;
  integrity?: IntegrityReport;
  breakdown?: ResultBreakdown;
  // Their answers, for their feedback and for a company they apply to with it; left out when the browser has no room
  answers?: AnswerRecord[];
  privacy?: PrivacyAgreement;
  // The company whose link it was taken from: it gets the result once they sign up
  ref?: string;
}

const KEY = 'praxa-guest-result';
// Kept a day: long enough to sign up and verify the email, short enough not to surprise someone sharing the computer
const KEEP_MS = 24 * 60 * 60 * 1000;

// Parts that need an account: anything answered by live AI, and the server code runner (Corprax pays for them)
const AI_APPS = ['ai', 'aiworkspace', 'agents', 'automations', 'mcp'];
// A test as a visitor takes it: a job simulation runs without its AI assistant and agents, marked without them, as on
// client links (src/lib/clientSims.ts), and a library test's tasks without the AI assistant
export const forGuest = (test: AssessmentTest): AssessmentTest => (isJobSim(test) ? withJobAi(test, { aiInSimulations: false } as JobPosting) : test.type === 'standard' && !test.businessId && test.questions.some((q) => q.aiAllowed) ? { ...test, questions: test.questions.map(({ aiAllowed: _ai, ...q }) => q) } : test);
export const guestCanTake = (given: AssessmentTest) => {
  const test = forGuest(given);
  return test.category !== 'AI at Work' && !test.questions.some(
    (q) => q.aiAllowed || q.type === 'assistant' || q.desktop?.apps.some((a) => AI_APPS.includes(a)) || q.desktop?.more?.some((a) => AI_APPS.includes(a)) || (!!q.language && q.language !== 'any' && (languageById(q.language)?.runtime ?? 'browser') === 'server')
  );
};

// The last test begun without an account, with the privacy notice they agreed to
const TRY_KEY = 'praxa-guest-try';
export function markGuestTry(testId: string, privacy?: PrivacyAgreement) {
  try {
    localStorage.setItem(TRY_KEY, JSON.stringify({ testId, at: new Date().toISOString(), privacy }));
  } catch {
    /* private mode: nothing to remember it by */
  }
}
export function guestTry(): { testId: string; at: string; privacy?: PrivacyAgreement } | null {
  try {
    return JSON.parse(localStorage.getItem(TRY_KEY) || 'null');
  } catch {
    return null;
  }
}

// Why a visitor needs an account for this test, or null when they can start it now
export function whyAccount(test: AssessmentTest): string | null {
  if (peekGuestResult()) return 'You’ve done a test already. Create a free account to see your feedback and take more.';
  if (!guestCanTake(test)) return 'This test uses live AI or runs code on our servers, so it needs a free account.';
  return null;
}

// Also held here, whole, for when the browser has no room for it or won't keep anything
let held: GuestResult | null = null;
// The last one read, so asking again doesn't unpack it again
let read: { raw: string; result: GuestResult } | null = null;

export function saveGuestResult(r: GuestResult) {
  held = r;
  const { answers, ...rest } = r;
  // Without the answers when they don't fit
  for (const kept of answers ? [r, rest] : [rest]) {
    try {
      return localStorage.setItem(KEY, JSON.stringify(kept));
    } catch {
      /* full, or private mode: held in the page alone, until the tab closes */
    }
  }
}

// What went well and what to work on, from the marked answers, as shown at the end of a test: no numbers
export function feedbackFrom(answers: AnswerRecord[]): { well: { title: string; text: string }[]; work: { title: string; text: string }[] } {
  const plain = (t: string) => t.replace(/\s*\(\d+\/100\)/g, '').replace(/\b\d+\/100\b/g, '').trim();
  const lines = (a: AnswerRecord, list: string[]) => list.slice(0, 2).map((t) => ({ title: a.title, text: plain(t) })).filter((x) => x.text);
  return {
    well: answers
      .flatMap((a) => {
        const met = (a.checks ?? []).filter((c) => c.passed).map((c) => c.description);
        return lines(a, met.length ? met : a.score === 100 ? ['Right answer'] : []);
      })
      .slice(0, 6),
    work: answers.flatMap((a) => lines(a, a.feedback)).slice(0, 8),
  };
}

const fresh = (r: GuestResult | null) => (r && Date.now() - new Date(r.completedTime).getTime() <= KEEP_MS ? r : null);
export function peekGuestResult(): GuestResult | null {
  try {
    if (held) return fresh(held);
    const raw = localStorage.getItem(KEY);
    if (raw && read?.raw !== raw) read = { raw, result: JSON.parse(raw) as GuestResult };
    return fresh(raw ? read!.result : null);
  } catch {
    return null;
  }
}

// The waiting result, removed so it's saved once
export function takeGuestResult(): GuestResult | null {
  const r = peekGuestResult();
  held = null;
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* nothing kept */
  }
  return r;
}
