/**
 * Taking a library test before signing up: a visitor picks a skills test and starts straight away. The marked result is
 * kept in this browser (not shown) until they create an account, then saved to their new profile like any other result,
 * with their feedback. One test each; job simulations always need an account (user, 2026-12-30).
 */
import { AssessmentTest, PrivacyAgreement, ResultBreakdown, isJobSim } from '../types';
import type { AnswerRecord } from './submissions';
import type { IntegrityReport } from './integrity';
import { languageById } from './languages';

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
}

const KEY = 'praxa-guest-result';
// Kept a day: long enough to sign up and verify the email, short enough not to surprise someone sharing the computer
const KEEP_MS = 24 * 60 * 60 * 1000;

// Parts that need an account: anything answered by live AI, and the server code runner (Corprax pays for them)
const AI_APPS = ['ai', 'aiworkspace', 'agents', 'automations', 'mcp'];
export const guestCanTake = (test: AssessmentTest) =>
  !isJobSim(test) &&
  test.category !== 'AI at Work' &&
  !test.questions.some(
    (q) => q.aiAllowed || q.type === 'assistant' || q.desktop?.apps.some((a) => AI_APPS.includes(a)) || q.desktop?.more?.some((a) => AI_APPS.includes(a)) || (!!q.language && q.language !== 'any' && (languageById(q.language)?.runtime ?? 'browser') === 'server')
  );

// The one test this browser can take without an account: used from the moment it's begun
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
  if (isJobSim(test)) return 'Create a free account to take this job simulation. Your feedback is saved to your profile.';
  if (peekGuestResult()) return 'Your free test is done. Create a free account to see your feedback and take more tests.';
  if (guestTry()) return 'You’ve used your free test. Create a free account to take more.';
  if (!guestCanTake(test)) return 'This test uses live AI or runs code on our servers, so it needs a free account.';
  return null;
}

export function saveGuestResult(r: GuestResult) {
  const { answers, ...rest } = r;
  // Without the answers when they don't fit
  for (const kept of answers ? [r, rest] : [rest]) {
    try {
      return localStorage.setItem(KEY, JSON.stringify(kept));
    } catch {
      /* full, or private mode: the result is lost, as if they'd closed the tab */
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

export function peekGuestResult(): GuestResult | null {
  try {
    const r = JSON.parse(localStorage.getItem(KEY) || 'null') as GuestResult | null;
    if (!r || Date.now() - new Date(r.completedTime).getTime() > KEEP_MS) return null;
    return r;
  } catch {
    return null;
  }
}

// The waiting result, removed so it's saved once
export function takeGuestResult(): GuestResult | null {
  const r = peekGuestResult();
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* nothing kept */
  }
  return r;
}
