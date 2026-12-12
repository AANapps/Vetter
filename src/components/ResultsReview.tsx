import React, { useEffect, useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2, ChevronRight, Loader2, MousePointerClick, X, XCircle } from 'lucide-react';
import { AssessmentTest, Question } from '../types';
import { hydrateTest } from '../lib/appRefs';
import { AnswerRecord, Submission, loadSubmissions } from '../lib/submissions';
import { usePlan } from '../lib/plan';
import { Desktop, DeskFocus } from './Desktop';
import { caseFor, focusOf } from '../lib/resultsReview';
import { desktopApps } from '../lib/desktop';

/**
 * See results (user, 2026-12-12), for companies from a job's test results: the candidate's simulation as they left it,
 * and beside it every question and check, passed or failed and why. Clicking a check opens the app it's about, at the
 * spot it checked (the cell, the email). Everything shown was saved when they submitted: no AI runs here.
 */
export const ResultsReview: React.FC<{
  businessId: string;
  candidateId: string;
  candidateName: string;
  testIds: string[];
  tests: AssessmentTest[];
  onClose: () => void;
}> = ({ businessId, candidateId, candidateName, testIds, tests, onClose }) => {
  const [subs, setSubs] = useState<Submission[] | null>(null);
  const [error, setError] = useState(false);
  const [subId, setSubId] = useState<string | null>(null);
  const [focus, setFocus] = useState<DeskFocus | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const { can, upgrade } = usePlan();
  const allowed = can('full-reports');

  useEffect(() => {
    if (allowed) return;
    upgrade('Seeing each answer and the marking behind it comes with every paid plan.');
    onClose();
  }, [allowed]);
  useEffect(() => {
    if (!allowed) return;
    loadSubmissions(businessId, candidateId)
      .then((all) => {
        // The latest attempt at each of the job's tests
        const latest = testIds.map((id) => all.filter((s) => s.testId === id).sort((a, b) => b.completedAt.localeCompare(a.completedAt))[0]).filter((s): s is Submission => !!s);
        setSubs(latest);
        setSubId(latest[0]?.id ?? null);
      })
      .catch((err) => (console.error("Couldn't load answers", err), setError(true)));
  }, [businessId, candidateId]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const sub = subs?.find((s) => s.id === subId);
  const test = sub && tests.find((t) => t.id === sub.testId);
  // The desktop they worked on, when the test has one and it was kept whole
  const desk = useMemo(() => {
    if (!sub || !test) return null;
    const full = hydrateTest(test);
    const a = sub.answers.find((x) => x.type === 'desktop');
    const q = a && full.questions.find((x) => x.id === a.id && x.desktop);
    if (!a || !q || !opens(a.answer)) return null;
    return { a, q, apps: desktopApps(q.desktop!.apps, q.desktop!.apps.includes('ai'), false).map(String) };
  }, [sub?.id, test?.id]);
  const questionOf = (a: AnswerRecord): Question | undefined => (test ? hydrateTest(test).questions.find((q) => q.id === a.id) : undefined);

  const go = (key: string, a: AnswerRecord, check: NonNullable<AnswerRecord['checks']>[number], i: number) => {
    setPicked(key);
    const q = questionOf(a);
    const tc = q && caseFor(q, check.description, i);
    const f = tc && desk && a.id === desk.a.id ? focusOf(tc.input, desk.apps) : null;
    if (f) setFocus({ ...f, n: Date.now() });
  };

  return (
    <div className="fixed inset-0 z-[60] flex flex-col bg-slate-900/80 backdrop-blur-sm p-2 sm:p-4" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={`${candidateName}'s results`} onClick={(e) => e.stopPropagation()} className="flex-1 min-h-0 flex flex-col bg-white rounded-2xl shadow-2xl overflow-hidden" data-ref="results-review">
        <div className="px-4 py-2.5 border-b border-slate-200 flex items-center gap-3">
          <div className="min-w-0">
            <div className="text-sm font-bold text-slate-900 truncate">{candidateName}&rsquo;s results</div>
            <div className="text-xs text-slate-500">Their work as they submitted it. Click a check to see that spot in their desktop.</div>
          </div>
          {subs && subs.length > 1 && (
            <div className="flex gap-1 ml-3 overflow-x-auto">
              {subs.map((s) => (
                <button
                  key={s.id}
                  onClick={() => (setSubId(s.id), setFocus(null), setPicked(null))}
                  className={`shrink-0 px-3 h-8 rounded-lg text-xs font-semibold ${s.id === subId ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'}`}
                >
                  {s.testTitle}
                </button>
              ))}
            </div>
          )}
          <button onClick={onClose} aria-label="Close" className="ml-auto p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100">
            <X className="w-5 h-5" />
          </button>
        </div>

        {error ? (
          <p className="flex-1 grid place-items-center text-sm text-rose-700">
            <span className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4" />
              Couldn&rsquo;t load the results. Check your connection and try again.
            </span>
          </p>
        ) : !subs ? (
          <p className="flex-1 grid place-items-center text-sm text-slate-500">
            <span className="flex items-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin" />
              Loading results…
            </span>
          </p>
        ) : !sub ? (
          <p className="flex-1 grid place-items-center text-sm text-slate-500 px-6 text-center">No results kept for {candidateName} on this job&rsquo;s tests yet.</p>
        ) : (
          <div className="flex-1 min-h-0 flex flex-col lg:flex-row">
            {/* Their desktop */}
            {desk && (
              <div className="flex-1 min-h-[50vh] lg:min-h-0 min-w-0 p-2 bg-slate-100">
                <Desktop key={sub.id} question={desk.q} answer={desk.a.answer} onChange={() => {}} company={test?.scenario?.company ?? test?.companyName} readOnly focus={focus} />
              </div>
            )}

            {/* What was marked */}
            <aside className={desk ? 'lg:w-[380px] shrink-0 border-t lg:border-t-0 lg:border-l border-slate-200 overflow-y-auto' : 'flex-1 min-h-0 w-full max-w-3xl mx-auto overflow-y-auto'}>
              <div className="px-4 py-3 border-b border-slate-100 flex items-baseline justify-between gap-2">
                <span className="text-sm font-bold text-slate-900 truncate">{sub.testTitle}</span>
                <span className="font-mono font-bold tabular-nums text-slate-900">{sub.score}/100</span>
              </div>
              <ol className="divide-y divide-slate-100">
                {sub.answers.map((a) => (
                  <li key={a.id} className="px-4 py-3 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-[11px] text-slate-500">
                          {a.label} · {a.weight}% of the marks
                        </div>
                        <div className="text-[13px] font-semibold text-slate-900">{a.title}</div>
                      </div>
                      <span className={`shrink-0 font-mono text-xs font-bold tabular-nums ${a.score === 100 ? 'text-emerald-700' : a.score > 0 ? 'text-amber-700' : 'text-rose-700'}`}>{a.score}</span>
                    </div>
                    {a.type !== 'desktop' && a.type !== 'app' && a.type !== 'sheet' && (
                      <div className="text-xs rounded-lg bg-slate-50 border border-slate-200 px-2.5 py-2 space-y-1">
                        <div className="whitespace-pre-wrap break-words text-slate-800 max-h-40 overflow-auto">{a.answer || '(no answer)'}</div>
                        {a.correct && <div className="text-slate-500"><b className="text-slate-600">Right answer:</b> {a.correct}</div>}
                      </div>
                    )}
                    {a.checks && a.checks.length > 0 && (
                      <ul className="space-y-1">
                        {a.checks.map((c, i) => {
                          const key = `${a.id}:${i}`;
                          const q = questionOf(a);
                          const tc = q && caseFor(q, c.description, i);
                          const jumps = !!(tc && desk && a.id === desk.a.id && focusOf(tc.input, desk.apps));
                          return (
                            <li key={key}>
                              <button
                                onClick={() => go(key, a, c, i)}
                                className={`w-full text-left rounded-lg border px-2.5 py-2 text-xs transition ${picked === key ? 'ring-2 ring-indigo-500' : ''} ${
                                  c.skipped ? 'border-slate-200 bg-slate-50 text-slate-500' : c.passed ? 'border-emerald-200 bg-emerald-50/60 hover:bg-emerald-50' : 'border-rose-200 bg-rose-50/60 hover:bg-rose-50'
                                }`}
                              >
                                <span className="flex items-start gap-1.5 font-semibold text-slate-800">
                                  {c.passed ? <CheckCircle2 className="w-3.5 h-3.5 mt-px shrink-0 text-emerald-600" /> : <XCircle className="w-3.5 h-3.5 mt-px shrink-0 text-rose-600" />}
                                  <span className="flex-1">{c.description}</span>
                                  {jumps && <ChevronRight className="w-3.5 h-3.5 mt-px shrink-0 text-slate-400" />}
                                </span>
                                {/* Why: what it looked for and what their work had */}
                                {c.skipped ? (
                                  <span className="block mt-0.5 pl-5 text-[11px]">Not counted: AI was optional here and they did it without it.</span>
                                ) : (
                                  <span className="mt-1 pl-5 grid grid-cols-[auto_minmax(0,1fr)] gap-x-2 gap-y-0.5 text-[11px] text-slate-600">
                                    <span className="text-slate-400">Looked for</span>
                                    <span className="break-words line-clamp-3">{c.expected || '—'}</span>
                                    <span className="text-slate-400">Found</span>
                                    <span className="break-words line-clamp-4">{c.actual || '—'}</span>
                                  </span>
                                )}
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                    {a.feedback.length > 0 && a.score < 100 && (
                      <ul className="pl-4 list-disc text-[11px] text-slate-600 space-y-0.5">
                        {a.feedback.slice(0, 3).map((f) => (
                          <li key={f}>{f}</li>
                        ))}
                      </ul>
                    )}
                  </li>
                ))}
              </ol>
              {desk && (
                <p className="px-4 py-3 text-[11px] text-slate-500 flex items-center gap-1.5">
                  <MousePointerClick className="w-3.5 h-3.5" />
                  Checks with an arrow open the spot in their desktop.
                </p>
              )}
            </aside>
          </div>
        )}
      </div>
    </div>
  );
};

const opens = (text: string) => {
  try {
    const v = JSON.parse(text);
    return !!v && typeof v === 'object';
  } catch {
    return false;
  }
};
