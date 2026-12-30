import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { STANDARD_ASSESSMENTS } from '../data/mockData';
import { AssessmentTest, isJobSim } from '../types';
import { feedbackFrom, guestCanTake, guestTry, markGuestTry, peekGuestResult, saveGuestResult, takeGuestResult, whyAccount } from './guestResult';
import type { AnswerRecord } from './submissions';
import { browseFromUrl, browseUrl, roleFromUrl, roleUrl, testPathOf } from './testsUrl';

const at = (url: string) => {
  const u = new URL(url, 'https://hire.example');
  return { pathname: u.pathname, search: u.search };
};
const byId = (id: string) => STANDARD_ASSESSMENTS.find((t) => t.id === id) as AssessmentTest;

describe('links to the Tests page', () => {
  const roles = ['Data Analyst', 'Data Engineer', 'Customer Support Agent', 'UX/UI Designer'] as const;
  it('opens on a job, by its whole name or the start of it', () => {
    for (const r of roles) expect(roleFromUrl(roles, at(roleUrl(r)))).toEqual({ label: r, roles: [r] });
    expect(roleFromUrl(roles, at('/tests/?role=customer-support'))?.label).toBe('Customer Support Agent');
    expect(roleFromUrl(roles, at('/tests/?role=astronaut'))).toBeNull();
    expect(roleFromUrl(roles, at('/tests/'))).toBeNull();
    expect(roleFromUrl(roles, at('/jobs/?role=data-analyst'))).toBeNull();
  });
  it('keeps a search or a category, one at a time, and whatever else the link carried', () => {
    expect(browseUrl('excel', 'databases', at('/tests/?utm_source=forum'))).toBe('/tests/?utm_source=forum&q=excel');
    expect(browseUrl('', 'databases', at('/tests/?q=excel'))).toBe('/tests/?category=databases');
    expect(browseUrl('', null, at('/tests/?q=excel'))).toBe('/tests/');
    expect(browseUrl('excel', null, at('/tests/da-sql/'))).toBeNull();
    expect(browseFromUrl(at('/tests/?category=databases'))).toEqual({ q: '', category: 'databases' });
  });
  it('gives a test its own page', () => expect(testPathOf('test-sim-support-01')).toBe('/tests/sim-support-01/'));
});

describe('a test without an account', () => {
  let store: Record<string, string>;
  beforeEach(() => {
    store = {};
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store[k] ?? null,
      setItem: (k: string, v: string) => {
        if (v.length > 5000) throw new Error('full');
        store[k] = v;
      },
      removeItem: (k: string) => delete store[k],
    });
  });
  afterEach(() => {
    takeGuestResult();
    vi.unstubAllGlobals();
  });
  const result = { testId: 'test-da-sql', testTitle: 'SQL', score: 70, durationSeconds: 60, startedAt: '', completedTime: new Date().toISOString() };

  it('covers skills tests, never the AI at Work tests', () => {
    for (const t of STANDARD_ASSESSMENTS) if (t.category === 'AI at Work') expect(guestCanTake(t), t.title).toBe(false);
    for (const id of ['test-dafund-01', 'test-da-excel', 'test-da-sql', 'test-support-triage-01']) expect(guestCanTake(byId(id)), id).toBe(true);
  });
  it('is one finished test, a job simulation included: leaving one part way blocks nothing', () => {
    expect(whyAccount(byId('test-da-sql'))).toBeNull();
    expect(whyAccount(STANDARD_ASSESSMENTS.find(isJobSim)!)).toBeNull();
    markGuestTry('test-da-sql');
    expect(guestTry()?.testId).toBe('test-da-sql');
    expect(whyAccount(byId('test-da-excel'))).toBeNull();
    saveGuestResult(result);
    expect(whyAccount(byId('test-da-excel'))).toMatch(/done a test already/);
  });
  it('keeps the result even when the answers do not fit: all of it in the page, the score after a reload', async () => {
    saveGuestResult({ ...result, answers: [{ answer: 'x'.repeat(6000) } as AnswerRecord] });
    expect(peekGuestResult()?.answers).toHaveLength(1);
    vi.resetModules();
    const reloaded = await import('./guestResult');
    expect(reloaded.peekGuestResult()).toMatchObject({ score: 70 });
    expect(reloaded.peekGuestResult()?.answers).toBeUndefined();
  });
  it('gives feedback with no scores in it', () => {
    const a = { title: 'Totals', score: 50, feedback: ['Missed the tax (40/100)'], checks: [{ description: 'Sum is right', passed: true }, { description: 'Tax', passed: false }] } as unknown as AnswerRecord;
    expect(feedbackFrom([a])).toEqual({ well: [{ title: 'Totals', text: 'Sum is right' }], work: [{ title: 'Totals', text: 'Missed the tax' }] });
  });
});
