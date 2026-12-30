import React, { useEffect, useMemo, useState } from 'react';
import { AlertCircle, ChevronLeft, ChevronRight, Loader2, MousePointerClick, X, XCircle } from 'lucide-react';
import { DoneMark } from './icons';
import { AssessmentTest, Question, TestResult } from '../types';
import { hydrateTest } from '../lib/appRefs';
import { AnswerRecord, Submission, loadSubmissions } from '../lib/submissions';
import { usePlan } from '../lib/plan';
import { Desktop, DeskFocus, DeskSlot, baseAppInfo } from './Desktop';
import { caseFor, focusOf } from '../lib/resultsReview';
import { DesktopConfig, desktopApps } from '../lib/desktop';
import { FinalView, HANDS_ON, finalViews, opensWork, sheetViews, workOf } from '../lib/finalWork';
import { taskDesktop, taskSlot, taskWorkbook } from '../lib/taskDesktop';
import { parseWorkbook } from '../lib/spreadsheet';
import { SpreadsheetWindow } from './SpreadsheetWindow';
import { DatabaseWindow } from './DatabaseWindow';
import { AppWindow } from './AppWindow';
import { Sim3D } from './sim3d/Sim3D';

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
  // Their results on tests, for one whose answers weren't kept: its score and breakdown still show
  results?: TestResult[];
  // Whether they've applied: until then a test they did elsewhere hasn't been shared
  applied?: boolean;
  // Everyone's answers, when they're already here (a client's page): nothing is loaded, and no plan is needed
  submissions?: Submission[];
  // Shown beside the name, e.g. that the candidate isn't real
  tag?: string;
  onClose: () => void;
}> = ({ businessId, candidateId, candidateName, testIds, tests, results = [], applied, submissions, tag, onClose }) => {
  const [subs, setSubs] = useState<Submission[] | null>(null);
  const [error, setError] = useState(false);
  const [subId, setSubId] = useState<string | null>(null);
  const [focus, setFocus] = useState<DeskFocus | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  // The question being looked at: one at a time, with Next and Previous (user, 2026-12-12)
  const [qAt, setQAt] = useState(0);
  const { can, upgrade } = usePlan();
  const allowed = !!submissions || can('full-reports');

  // Tests they have a result on but no answers here, each with the attempt that scored best
  const scoreOnly = (have: Submission[]) =>
    testIds.flatMap((id) => {
      if (have.some((s) => s.testId === id)) return [];
      const best = results.filter((r) => r.testId === id).sort((a, b) => b.score - a.score)[0];
      return best ? [{ id: `score:${id}`, testTitle: tests.find((t) => t.id === id)?.title ?? 'Test', result: best }] : [];
    });
  useEffect(() => {
    if (allowed) return;
    upgrade('Seeing each answer and the marking behind it comes with every paid plan.');
    onClose();
  }, [allowed]);
  useEffect(() => {
    if (!allowed) return;
    (submissions ? Promise.resolve(submissions.filter((s) => s.candidateId === candidateId)) : loadSubmissions(businessId, candidateId))
      .then((all) => {
        // The latest attempt at each of the job's tests
        const latest = testIds.map((id) => all.filter((s) => s.testId === id).sort((a, b) => b.completedAt.localeCompare(a.completedAt))[0]).filter((s): s is Submission => !!s);
        setSubs(latest);
        setSubId(latest[0]?.id ?? scoreOnly(latest)[0]?.id ?? null);
      })
      .catch((err) => (console.error("Couldn't load answers", err), setError(true)));
  }, [businessId, candidateId]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if ((e.target as HTMLElement)?.closest?.('input, textarea, [contenteditable="true"]')) return;
      if (e.key === 'ArrowRight') step(1);
      if (e.key === 'ArrowLeft') step(-1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, subId, subs]);

  const sub = subs?.find((s) => s.id === subId);
  const scored = subs ? scoreOnly(subs) : [];
  const onlyScore = scored.find((s) => s.id === subId);
  // Every question in the bar: a job simulation's desktop is one answer, so each of its tasks (1.1, 2.3…) is its own step (user, 2026-12-12)
  const items = useMemo(() => stepsOf(sub?.answers ?? []), [sub?.id]);
  const item = items[Math.min(qAt, Math.max(0, items.length - 1))];
  const cur = item?.a;
  const step = (d: number) => {
    setQAt((i) => Math.max(0, Math.min(items.length - 1, i + d)));
    setFocus(null);
    setPicked(null);
  };
  const test = sub && tests.find((t) => t.id === sub.testId);
  // The desktop they worked on, when the test has one and it was kept whole
  const desk = useMemo(() => {
    if (!sub || !test || !cur || !HANDS_ON.includes(cur.type)) return null;
    const q = hydrateTest(test).questions.find((x) => x.id === cur.id);
    const work = workOf(cur);
    if (!q || !opensWork(work)) return null;
    if (q.desktop) {
      const cfg: DesktopConfig = q.desktop;
      return { a: cur, q, answer: work, apps: desktopApps(cfg.apps, cfg.apps.includes('ai'), false).map(String), views: finalViews(cfg, work, (app) => baseAppInfo(cfg, app).label) };
    }
    if (cur.type === 'desktop' || (cur.type === 'app' && !q.scene3d && !q.appHtml)) return null;
    // A skills test's task: its own app on the test's desktop, with the files saved and emails sent around it
    const cfg = taskDesktop(test, q, false);
    const slot = taskSlot(q);
    const around = sub.answers.find((a) => a.desk)?.desk ?? '';
    const views: FinalView[] = [
      ...(q.type === 'sheet' ? sheetViews(parseWorkbook(work), parseWorkbook(q.starterCode), slot.id) : [{ key: slot.id, label: slot.label, focus: { app: slot.id } }]),
      ...finalViews({ ...cfg, apps: ['mail', 'files'] }, around, (app) => baseAppInfo(cfg, app).label),
    ];
    return { a: cur, q: { ...q, desktop: cfg }, answer: around, apps: [slot.id, 'mail', 'files'], views, slot, work };
  }, [sub?.id, test, cur?.id]);
  // A skills test's task opens in its own app, on their saved work
  const slot: DeskSlot | undefined = desk?.slot && {
    ...desk.slot,
    render: () =>
      desk.q.type === 'sheet' ? (
        <SpreadsheetWindow inWindow value={desk.work} onChange={() => {}} fileName={taskWorkbook(desk.q)} focusCell={focus?.cell ? { ref: focus.cell, n: focus.n } : undefined} />
      ) : desk.q.type === 'database' ? (
        <DatabaseWindow inWindow value={desk.work} onChange={() => {}} tables={desk.q.tables ?? []} databaseName={desk.q.contextData || 'Database'} />
      ) : desk.q.scene3d ? (
        <Sim3D scene={desk.q.scene3d} value={desk.work} onChange={() => {}} />
      ) : (
        <AppWindow inWindow value={desk.work} onChange={() => {}} html={desk.q.appHtml ?? ''} appName={desk.q.contextData || desk.q.title} />
      ),
  };
  // On a task with a dashboard to show, it's what opens first
  useEffect(() => {
    if (desk && item?.check === undefined && desk.views[0]) setFocus({ ...desk.views[0].focus, n: Date.now() });
  }, [desk]);
  const questionOf = (a: AnswerRecord): Question | undefined => (test ? hydrateTest(test).questions.find((q) => q.id === a.id) : undefined);

  const go = (key: string, a: AnswerRecord, check: NonNullable<AnswerRecord['checks']>[number], i: number) => {
    setPicked(key);
    const q = questionOf(a);
    const tc = q && caseFor(q, check.description, i);
    const f = tc && desk && a.id === desk.a.id ? focusOf(tc.input, desk.apps) : null;
    if (f) setFocus({ ...f, n: Date.now() });
  };
  // On a task of the desktop, open the spot it checked straight away
  useEffect(() => {
    if (item?.check !== undefined && cur?.checks) go(`${cur.id}:${item.check}`, cur, cur.checks[item.check], item.check);
  }, [item?.key, desk?.a.id]);
  const shown = cur?.checks ? (item?.check !== undefined ? [item.check] : cur.checks.map((_, i) => i)) : [];

  return (
    <div className="fixed inset-0 z-[60] flex flex-col bg-slate-900/80 backdrop-blur-sm p-2 sm:p-4" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={`${candidateName}'s results`} onClick={(e) => e.stopPropagation()} className="flex-1 min-h-0 flex flex-col bg-white rounded-2xl shadow-2xl overflow-hidden" data-ref="results-review">
        <div className="px-4 py-2.5 border-b border-slate-200 flex items-center gap-3">
          <div className="min-w-0">
            <div className="text-sm font-bold text-slate-900 truncate">{candidateName}&rsquo;s results{tag && <span className="ml-2 ai-pastel px-2 py-0.5 rounded-full text-[10px] font-semibold align-middle">{tag}</span>}</div>
            <div className="text-xs text-slate-500">Their work as they submitted it. Click a check to see that spot in their desktop.</div>
          </div>
          {subs && subs.length + scored.length > 1 && (
            <div className="flex gap-1 ml-3 overflow-x-auto">
              {[...subs, ...scored].map((s) => (
                <button
                  key={s.id}
                  onClick={() => (setSubId(s.id), setQAt(0), setFocus(null), setPicked(null))}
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
        ) : onlyScore ? (
          <ScoreOnly title={onlyScore.testTitle} result={onlyScore.result} test={tests.find((t) => t.id === onlyScore.result.testId)} name={candidateName} applied={applied} />
        ) : !sub ? (
          <p className="flex-1 grid place-items-center text-sm text-slate-500 px-6 text-center">No results kept for {candidateName} on this job&rsquo;s tests yet.</p>
        ) : (
          <div className="flex-1 min-h-0 flex flex-col lg:flex-row">
            {/* Their desktop */}
            {/* Their desktop for this question, or their answer when it has none */}
            {desk ? (
              <div className="flex-1 min-h-[50vh] lg:min-h-0 min-w-0 p-2 bg-slate-100 flex flex-col gap-2">
                {desk.views.length > 0 && (
                  <div className="shrink-0 flex items-center gap-1.5 overflow-x-auto" data-ref="final-work">
                    <span className="shrink-0 px-1 text-xs font-bold text-slate-700">What they made</span>
                    {desk.views.map((v) => (
                      <button
                        key={v.key}
                        onClick={() => (setPicked(null), setFocus({ ...v.focus, n: Date.now() }))}
                        className="shrink-0 h-8 px-3 rounded-full border border-slate-300 bg-white hover:border-indigo-400 text-xs font-semibold text-slate-800"
                      >
                        {v.label}
                        {v.detail && <span className="ml-1.5 font-normal text-slate-500">{v.detail}</span>}
                      </button>
                    ))}
                  </div>
                )}
                <div className="flex-1 min-h-0">
                <Desktop key={`${sub.id}:${cur.id}`} question={desk.q} answer={desk.answer} slot={slot} startApp={slot?.id} onChange={() => {}} company={test?.scenario?.company ?? test?.companyName} readOnly focus={focus} />
                </div>
              </div>
            ) : (
              <div className="flex-1 min-h-[40vh] lg:min-h-0 min-w-0 overflow-y-auto bg-slate-50 p-6">
                {cur && (
                  <div className="max-w-2xl mx-auto space-y-4">
                    <div>
                      <div className="text-xs text-slate-500">Question {cur.label}</div>
                      <h3 className="text-lg font-bold text-slate-900">{cur.title}</h3>
                    </div>
                    <div className="text-sm text-slate-700 whitespace-pre-wrap rounded-xl bg-white border border-slate-200 p-4">{cur.prompt}</div>
                    <div className="rounded-xl bg-white border border-slate-200 p-4">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Their answer</div>
                      <div className={`mt-1.5 text-sm text-slate-900 whitespace-pre-wrap break-words ${cur.type === 'code' || cur.type === 'sql' ? 'font-mono text-[13px]' : ''}`}>{HANDS_ON.includes(cur.type) ? (cur.answer ? 'This work can’t be opened here: it was too big to keep whole, or the test has changed since. The marking beside it still stands.' : 'They left this task as they found it.') : cur.answer || '(no answer)'}</div>
                    </div>
                    {cur.correct && (
                      <div className="rounded-xl bg-white border border-slate-200 p-4">
                        <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">{cur.type === 'written' || cur.type === 'email' ? 'What a strong answer covers' : 'Right answer'}</div>
                        <div className="mt-1.5 text-sm text-slate-700 whitespace-pre-wrap">{cur.correct}</div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* What was marked on this question, and the way to the next */}
            <aside className="lg:w-[380px] shrink-0 border-t lg:border-t-0 lg:border-l border-slate-200 flex flex-col min-h-0">
              <div className="px-4 py-3 border-b border-slate-100 space-y-2.5">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-sm font-bold text-slate-900 truncate">{sub.testTitle}</span>
                  <span className="font-mono font-bold tabular-nums text-slate-900">{sub.score}/100</span>
                </div>
                {/* Every question, coloured by how it went: click to go to it */}
                <div className="flex flex-wrap gap-1" aria-label="Questions">
                  {items.map((it, i) => (
                    <button
                      key={it.key}
                      onClick={() => step(i - qAt)}
                      aria-current={it.key === item?.key ? 'step' : undefined}
                      title={`${it.label}. ${it.title}: ${it.skipped ? 'not counted' : it.score}`}
                      className={`min-w-[2.25rem] h-7 px-1.5 rounded-md text-[11px] font-semibold border ${
                        it.key === item?.key ? 'ring-2 ring-indigo-500 ring-offset-1' : ''
                      } ${it.skipped ? 'bg-slate-400 border-slate-400 text-white' : it.score === 100 ? 'bg-emerald-600 border-emerald-600 text-white' : it.score > 0 ? 'bg-amber-500 border-amber-500 text-white' : 'bg-rose-600 border-rose-600 text-white'}`}
                    >
                      {it.label}
                    </button>
                  ))}
                </div>
              </div>
              {cur && (
                <div className="flex-1 min-h-0 overflow-y-auto px-4 py-3 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[11px] text-slate-500">
                        Question {qAt + 1} of {items.length} · {item.check !== undefined ? `Task ${item.label} of ${cur.title}` : `${cur.weight}% of the marks`}
                      </div>
                      <div className="text-[14px] font-semibold text-slate-900">{item.title}</div>
                    </div>
                    <span className={`shrink-0 font-mono text-sm font-bold tabular-nums ${item.skipped ? 'text-slate-500' : item.score === 100 ? 'text-emerald-700' : item.score > 0 ? 'text-amber-700' : 'text-rose-700'}`}>{item.skipped ? '—' : `${item.score}/100`}</span>
                  </div>
                  {cur.checks && cur.checks.length > 0 ? (
                    <>
                      <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        {item.check !== undefined ? 'What was marked' : `What was marked · ${cur.checks.filter((c) => c.passed).length} of ${cur.checks.length} passed`}
                      </div>
                      <ul className="space-y-1">
                        {shown.map((i) => {
                          const c = cur.checks![i];
                          const key = `${cur.id}:${i}`;
                          const q = questionOf(cur);
                          const tc = q && caseFor(q, c.description, i);
                          const jumps = !!(tc && desk && focusOf(tc.input, desk.apps));
                          return (
                            <li key={key}>
                              <button
                                onClick={() => go(key, cur, c, i)}
                                className={`w-full text-left rounded-lg border px-2.5 py-2 text-xs transition ${picked === key ? 'ring-2 ring-indigo-500' : ''} ${
                                  c.skipped ? 'border-slate-200 bg-slate-50 text-slate-500' : c.passed ? 'border-emerald-200 bg-emerald-50/60 hover:bg-emerald-50' : 'border-rose-200 bg-rose-50/60 hover:bg-rose-50'
                                }`}
                              >
                                <span className="flex items-start gap-1.5 font-semibold text-slate-800">
                                  {c.passed ? <DoneMark className="w-3.5 h-3.5 mt-px shrink-0 text-emerald-600" /> : <XCircle className="w-3.5 h-3.5 mt-px shrink-0 text-rose-600" />}
                                  <span className="flex-1">{c.description}</span>
                                  {jumps && <ChevronRight className="w-3.5 h-3.5 mt-px shrink-0 text-slate-400" />}
                                </span>
                                {c.skipped ? (
                                  <span className="block mt-0.5 pl-5 text-[11px]">Not counted: AI was optional here and they did it without it.</span>
                                ) : (
                                  <span className="mt-1 pl-5 grid grid-cols-[auto_minmax(0,1fr)] gap-x-2 gap-y-0.5 text-[11px] text-slate-600">
                                    <span className="text-slate-400">Looked for</span>
                                    <span className={`break-words ${item.check !== undefined ? 'whitespace-pre-wrap' : 'line-clamp-3'}`}>{c.expected || '—'}</span>
                                    <span className="text-slate-400">Found</span>
                                    <span className={`break-words ${item.check !== undefined ? 'whitespace-pre-wrap' : 'line-clamp-4'}`}>{c.actual || '—'}</span>
                                  </span>
                                )}
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                      {desk && (
                        <p className="text-[11px] text-slate-500 flex items-center gap-1.5">
                          <MousePointerClick className="w-3.5 h-3.5" />
                          Checks with an arrow open that spot in their desktop.
                        </p>
                      )}
                    </>
                  ) : (
                    <p className={`text-xs rounded-lg px-3 py-2 ${cur.score === 100 ? 'bg-emerald-50 text-emerald-800' : 'bg-rose-50 text-rose-800'}`}>
                      {cur.score === 100 ? 'Right.' : cur.score > 0 ? 'Partly right.' : 'Not right.'}
                      {cur.aiMarked ? ' Marked by Corprax’s AI.' : ''}
                    </p>
                  )}
                  {cur.aiChat && (
                    <details className="rounded-lg border border-slate-200 px-3 py-2 text-xs">
                      <summary className="cursor-pointer font-semibold text-slate-700">Their messages with the AI assistant</summary>
                      <p className="mt-2 whitespace-pre-wrap break-words text-slate-700">{cur.aiChat}</p>
                    </details>
                  )}
                  {cur.feedback.length > 0 && cur.score < 100 && (
                    <ul className="pl-4 list-disc text-[11px] text-slate-600 space-y-0.5">
                      {cur.feedback.slice(0, 4).map((f) => (
                        <li key={f}>{f}</li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
              <div className="px-4 py-3 border-t border-slate-200 flex items-center gap-2">
                <button onClick={() => step(-1)} disabled={qAt === 0} className="h-9 px-3 rounded-lg border border-slate-300 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 inline-flex items-center gap-1">
                  <ChevronLeft className="w-4 h-4" /> Previous
                </button>
                <button
                  onClick={() => step(1)}
                  disabled={qAt >= items.length - 1}
                  className="flex-1 h-9 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold disabled:opacity-40 inline-flex items-center justify-center gap-1"
                  data-ref="review-next"
                >
                  {qAt >= items.length - 1 ? 'Last question' : 'Next question'} <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </aside>
          </div>
        )}
      </div>
    </div>
  );
};

interface Step {
  key: string;
  a: AnswerRecord;
  // The desktop task this step is (an index into a.checks), when the answer is split by task
  check?: number;
  label: string;
  title: string;
  score: number;
  skipped?: boolean;
}

// One step per question, and one per task where a desktop's checks are numbered by part ("2.3 · Sent the summary")
function stepsOf(answers: AnswerRecord[]): Step[] {
  return answers.flatMap((a): Step[] => {
    const checks = a.checks ?? [];
    const numbered = checks.map((c) => /^(\d+\.\d+)\s*·\s*(.*)$/s.exec(c.description));
    if (a.type !== 'desktop' || checks.length < 2 || numbered.some((m) => !m)) return [{ key: a.id, a, label: a.label, title: a.title, score: a.score }];
    return checks.map((c, i) => ({
      key: `${a.id}:${i}`,
      a,
      check: i,
      label: numbered[i]![1],
      title: numbered[i]![2],
      score: c.passed ? 100 : Math.round((c.credit ?? 0) * 100),
      ...(c.skipped && { skipped: true }),
    }));
  });
}

// A test done before, on their own or for another company, with no answers here: the score, its breakdown and why
const ScoreOnly: React.FC<{ title: string; result: TestResult; test?: AssessmentTest; name: string; applied?: boolean }> = ({ title, result, test, name, applied }) => {
  const b = result.breakdown;
  const rows = (b?.aspects ?? []).map((a) => ({ ...a, name: a.name || (test?.aspects?.find((x) => x.id === a.id)?.name ?? a.id) }));
  return (
    <div className="flex-1 min-h-0 overflow-y-auto bg-slate-50 p-6" data-ref="score-only">
      <div className="max-w-2xl mx-auto rounded-2xl bg-white border border-slate-200 p-6 space-y-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h3 className="text-lg font-bold text-slate-900">{title}</h3>
            <p className="text-sm text-slate-500">
              Done on {new Date(result.completedTime ?? result.completedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}
              {result.durationSeconds ? ` in ${Math.max(1, Math.round(result.durationSeconds / 60))} min` : ''}
            </p>
          </div>
          <span className="font-mono text-2xl font-extrabold tabular-nums text-slate-900">{result.score}/100</span>
        </div>
        {rows.length > 0 && (
          <ul className="space-y-2.5">
            {rows.map((a) => (
              <li key={a.id} className="text-sm">
                <div className="flex justify-between gap-3">
                  <span className="text-slate-700">{a.name}</span>
                  <span className="font-mono font-semibold tabular-nums text-slate-900">{a.score}</span>
                </div>
                <div className="mt-1 h-1.5 rounded-full bg-slate-100 overflow-hidden" aria-hidden>
                  <div className="h-full rounded-full bg-indigo-600" style={{ width: `${a.score}%` }} />
                </div>
              </li>
            ))}
          </ul>
        )}
        {b?.ai && <p className="text-sm text-slate-700">Working with AI: <span className="font-mono font-semibold">{b.ai.score}/100</span></p>}
        <p className="text-sm text-slate-500">
          {applied === false
            ? `${name} did this test before you sent it. Their answers come with their application, once they apply.`
            : `${name} did this test before applying, when answers weren't kept for tests taken outside a job, so only the score is here. Ask them to talk you through their work at interview.`}
        </p>
      </div>
    </div>
  );
};
