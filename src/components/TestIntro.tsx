import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BrandSparkle } from './Brand';
import { Pic } from './Pic';
import { BackButton } from './BackButton';
import { AlertTriangle, ArrowRight, Check, Loader2, Lock, X } from 'lucide-react';
import { AssessmentTest, PrivacyAgreement, isJobSim, timerOf, levelName } from '../types';
import { QUESTION_TYPE_LABELS, describeChecks } from '../lib/testRoles';
import { groupQuestions, isAnswerType, isWorkspaceType } from '../lib/questionTypes';
import { LEGAL_DETAILS, PRIVACY } from '../data/legal';
import { CaseBrief } from './CaseBrief';
import { ChecksMode, TestChecks, screenProblem, useTestChecks } from './TestChecks';
import { RETAKE_DAYS } from '../lib/results';

// What the candidate agrees to do. What's recorded is on the Checks page, so it isn't said again here
const RULES = [
  'Work alone. No help from other people, and no AI assistants, code generators or web searches.',
  'Your data is your own: the numbers in the tasks are different for every candidate, so someone else’s answers won’t fit yours.',
  'Don’t screenshot, copy or share the questions, during or after the test. One attempt at a time, on your own account.',
];
// Not on a job's test: its attempts are set out on the first page
const RETAKE_RULE = `Starting is recorded as an attempt. On a Corprax test, once you’ve opened every question (on a job simulation, reached its last part), quitting without submitting means you can’t retake it for ${RETAKE_DAYS} days.`;

// Shown before and during every test
export const CHEATING_WARNING =
  'Suspected cheating is flagged to the company, which sees what the checks recorded and may reject the application.';

type Page = 'Information' | 'Test modules' | 'Checks' | 'Conduct';

interface TestIntroProps {
  test: AssessmentTest;
  onBegin: () => void;
  onClose: () => void;
  // Signed and Begin pressed: from here the try counts, before the countdown even ends
  onCommit?: (agreed: PrivacyAgreement) => void;
  // Taken for a job: which try this is, and how many the job allows (no limit when unset)
  attempt?: { number: number; limit?: number };
  // A job simulation: a 3-minute practice on the desktop first, not scored or saved
  onPractice?: () => void;
  // The hiring company's own name and logo on the test (Scale plan), in place of Corprax's
  brand?: { name: string; logo?: string };
  // A client trying the example sent to them: says the rules are what candidates agree to, and nothing is recorded
  demo?: boolean;
  // The anti-cheat checks: a candidate must allow them to go on, someone trying the test out can skip them. Left out
  // for training, which isn't watched for cheating
  checks?: ChecksMode;
}

// A short, steady reference for this sitting, shown like an exam paper's number
const referenceFor = (testId: string) => {
  let h = 0;
  for (const c of testId) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const d = new Date();
  return `VT-${(h % 100000).toString().padStart(5, '0')}-${d.getFullYear().toString().slice(2)}${String(d.getMonth() + 1).padStart(2, '0')}${String(
    d.getDate()
  ).padStart(2, '0')}`;
};

// The job's attempt limit, stated plainly: what's allowed, which try this is, and exactly when it starts to count
const AttemptTerms: React.FC<{ attempt: { number: number; limit?: number }; isLast: boolean }> = ({ attempt, isLast }) => (
  <div className={`rounded-xl border p-5 space-y-2 ${isLast ? 'border-slate-200 bg-indigo-50' : 'border-slate-200 bg-indigo-50'}`}>
    <Label>Attempts</Label>
    <p className="font-semibold text-slate-900">
      {attempt.limit !== undefined ? (
        <>
          This job allows {attempt.limit} {attempt.limit === 1 ? 'attempt' : 'attempts'} at this test. This is attempt {attempt.number} of {attempt.limit}
          {isLast ? ': your last.' : '.'}
        </>
      ) : (
        <>This job has no limit on attempts. This is attempt {attempt.number}, and the company sees every one.</>
      )}
    </p>
    <ul className="list-disc pl-5 space-y-1 text-slate-700">
      <li>
        Nothing counts until you sign the declaration and press <strong>Begin the test</strong>. Until then you can leave freely.
      </li>
      <li>From that moment the attempt is recorded for the company and counts, even if you close, reload or exit without submitting.</li>
      {attempt.limit !== undefined && <li>Only your first {attempt.limit === 1 ? 'attempt counts' : `${attempt.limit} attempts count`} towards the job.</li>}
    </ul>
  </div>
);

// The short version of the privacy policy, for this test: keep it true to src/data/legal.ts
const PrivacyNotice: React.FC<{ job: boolean; training: boolean; company?: string }> = ({ job, training, company }) => (
  <>
    <dl className="border border-slate-200 rounded-xl divide-y divide-slate-200" data-ref="privacy-notice">
      {[
        ['What we keep', 'Your answers, the work you make, your time and scores, and your messages with the AI assistant if the test has one.'],
        ...(training ? [] : [['What the checks record', 'What you do on the test page, such as leaving it or pasting. The Checks page lists each one. We never use your camera or microphone, or record your screen.']]),
        [
          'Who sees it',
          training
            ? 'The company that gave you this training, and the Corprax team.'
            : job
              ? `${company ?? 'The company'} sees your answers, work, results and what the checks recorded. So can the Corprax team.`
              : 'Companies on Corprax can see your scores and what the checks recorded. A company that sent you this test also sees your answers and work. So can the Corprax team.',
        ],
        ['How it’s marked', 'Automatically, with AI marking some written answers. People at the company decide who to take forward, not the marking or the checks.'],
        ['Your choices', `You can ask for a copy, a correction or deletion at ${LEGAL_DETAILS.email}, or delete your account at any time.`],
      ].map(([k, v]) => (
        <div key={k} className="p-4 sm:grid sm:grid-cols-[11rem_minmax(0,1fr)] sm:gap-4">
          <dt className="font-semibold text-slate-900">{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
    <p>
      The full{' '}
      <a href="/privacy/" target="_blank" rel="noreferrer" className="font-semibold text-indigo-700 underline">
        privacy policy
      </a>{' '}
      has the details.
    </p>
  </>
);

const Label: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-500">{children}</div>
);

// Before the clock starts: the test read like an exam's front pages, one at a time, ending in a signed declaration
export const TestIntro: React.FC<TestIntroProps> = ({ test, onBegin, onClose, onCommit, attempt, onPractice, brand, demo, checks }) => {
  const isLastAttempt = attempt?.limit !== undefined && attempt.number >= attempt.limit;
  const [slide, setSlide] = useState(0);
  const [accepted, setAccepted] = useState(false);
  const [signature, setSignature] = useState('');
  const [countdown, setCountdown] = useState<number | null>(null);
  const reference = useMemo(() => referenceFor(test.id), [test.id]);

  const groups = useMemo(() => groupQuestions(test.questions), [test.questions]);
  const limit = timerOf(test);
  const answerable = test.questions.filter((q) => q.type !== 'case');
  const signed = signature.trim().length >= 2;
  // The privacy notice, ticked on its own beside the declaration before anything can start (user, 2026-12-30)
  const [agreedAt, setAgreedAt] = useState<string | null>(null);
  const checked = useTestChecks();
  const checksOk = checks !== 'required' || checked.passed;
  const ready = accepted && !!agreedAt && signed && checksOk;
  // Each page is read from its top
  const mainRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (mainRef.current) mainRef.current.scrollTop = 0;
  }, [slide]);
  const pages: Page[] = ['Information', 'Test modules', ...(checks ? ['Checks' as const] : []), 'Conduct'];
  const page = pages[slide];
  const last = slide === pages.length - 1;

  // Three seconds' notice, then the clock starts
  useEffect(() => {
    if (countdown === null) return;
    if (countdown === 0) {
      onBegin();
      return;
    }
    const t = setTimeout(() => setCountdown((c) => (c === null ? c : c - 1)), 1000);
    return () => clearTimeout(t);
  }, [countdown, onBegin]);

  // Escape leaves, unless the countdown is running
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && countdown === null && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [countdown, onClose]);

  const has = (check: (t: AssessmentTest['questions'][number]) => boolean) => test.questions.some(check);
  const instructions = [
    'Move between sections freely using the tabs at the top, in any order.',
    has((q) => isWorkspaceType(q.type)) &&
      'Spreadsheet, database and app tasks open a working copy of the tool. Do the work there and leave it: it’s marked as you leave it.',
    has((q) => q.type === 'case') && 'Case studies give you material to read, with questions about it beside it.',
    has((q) => q.type === 'desktop' && !!q.desktop?.phases?.length) &&
      (has((q) => q.type === 'desktop' && !!q.desktop?.apps.includes('ai'))
        ? 'The desktop has an AI assistant. Use it as you would at work, to draft, check and speed things up: it can be wrong, so check what it gives you. The company sees your conversation with it.'
        : 'The company has turned off the AI assistant for this simulation: do the work on your own.'),
    has((q) => q.type === 'assistant') && 'AI-assisted tasks give you an AI assistant to work with. Use it as you would at work: it can be wrong, and how you use it is marked as well as what you hand in.',
    has((q) => q.type === 'email') && 'Email tasks put a thread in your inbox. Reply as you would at work: who you send it to and copy in is marked, as well as what you say.',
    has((q) => q.type === 'written') && 'Written answers are marked on the points a strong answer makes, not on length or polish.',
    has((q) => !isAnswerType(q.type) && !isWorkspaceType(q.type) && q.type !== 'case') &&
      'Code tasks can be run against their checks as often as you like. Your latest code is what’s marked.',
    has((q) => isAnswerType(q.type)) && 'Answers can be changed until you submit. Multi-part questions give credit for each part you get right.',
  ].filter(Boolean) as string[];

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-slate-50 text-slate-900 font-sans" role="dialog" aria-modal="true" aria-label={`${test.title}: before you start`}>
      {/* Exam header */}
      <header className="shrink-0 bg-white border-b border-slate-200">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 h-14 flex items-center gap-3">
          {brand?.logo ? (
            <Pic src={brand.logo} alt="" referrerPolicy="no-referrer" className="w-8 h-8 rounded-lg object-cover border border-slate-200" />
          ) : (
            <BrandSparkle className="w-8 h-8" />
          )}
          <div className="min-w-0">
            <div className="text-[10px] uppercase tracking-[0.2em] text-slate-500">{brand ? `${brand.name} assessment` : 'Corprax assessment'}</div>
            <div className="text-sm font-bold text-slate-900 truncate">{test.title}</div>
          </div>
          <div className="ml-auto hidden sm:block text-right">
            <div className="text-[10px] uppercase tracking-[0.2em] text-slate-500">Reference</div>
            <div className="text-xs font-mono tabular-nums text-slate-700">{reference}</div>
          </div>
          <button
            onClick={onClose}
            disabled={countdown !== null}
            className="ml-2 p-1.5 rounded-lg text-slate-400 hover:text-slate-900 hover:bg-slate-100 disabled:opacity-30"
            aria-label="Leave"
            title="Leave without starting"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        {/* Steps */}
        <ol className="max-w-4xl mx-auto px-4 sm:px-6 grid grid-flow-col auto-cols-fr gap-2 pb-3">
          {pages.map((title, i) => (
            <li key={title}>
              <button
                onClick={() => i < slide && setSlide(i)}
                disabled={i >= slide}
                className="w-full text-left disabled:cursor-default"
                aria-current={i === slide ? 'step' : undefined}
              >
                <div className={`h-0.5 rounded-full ${i <= slide ? 'bg-indigo-600' : 'bg-slate-200'}`} />
                <div className={`mt-1.5 text-[11px] flex items-center gap-1 ${i === slide ? 'text-indigo-700 font-semibold' : i < slide ? 'text-slate-700' : 'text-slate-400'}`}>
                  {i < slide ? <Check className="w-3 h-3" /> : <span className="font-mono">{i + 1}.</span>}
                  <span className="truncate">{title}</span>
                </div>
              </button>
            </li>
          ))}
        </ol>
      </header>

      {/* The page */}
      <main ref={mainRef} className="flex-1 min-h-0 overflow-y-auto">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 py-6 sm:py-10">
          <article key={slide} className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden animate-in fade-in duration-200">
            <div className="px-6 sm:px-10 pt-8 pb-5 border-b border-slate-200 flex items-end justify-between gap-4">
              <div>
                <Label>
                  Section {slide + 1} of {pages.length}
                </Label>
                <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">{page}</h1>
              </div>
              <div className="text-right text-[11px] text-slate-500 font-mono hidden sm:block">
                {test.category} &middot; {levelName(test.difficulty)}
              </div>
            </div>

            <div className="px-6 sm:px-10 py-8 space-y-6 text-sm leading-relaxed text-slate-700">
              {demo && (slide === 0 || last) && (
                <p role="note" className="rounded-xl border border-indigo-200 bg-indigo-50/60 p-4 text-slate-800">
                  {last
                    ? 'These are the rules your candidates agree to. In this example your activity isn’t recorded, the name you sign with isn’t kept, and you can try it again whenever you like.'
                    : 'This is the briefing your candidates go through before they start. The job simulation opens in full screen at the end of it.'}
                </p>
              )}
              {page === 'Information' && (
                <>
                  <div>
                    <Label>Assessment</Label>
                    <h2 className="mt-1 text-lg font-bold text-slate-900">{test.title}</h2>
                    <p className="mt-2">{test.description}</p>
                  </div>
                  <dl className="grid grid-cols-2 border border-slate-200 rounded-xl overflow-hidden divide-x divide-slate-200">
                    {[
                      ['Duration', limit === null ? `No limit (about ${test.estimatedMinutes} min)` : `${limit} minutes`],
                      ['Questions', `${answerable.length}`],
                    ].map(([k, v]) => (
                      <div key={k} className="p-4">
                        <dt className="text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-500">{k}</dt>
                        <dd className={k === 'Duration' ? 'mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-indigo-600' : 'mt-1 font-semibold text-slate-900'}>{v}</dd>
                      </div>
                    ))}
                  </dl>
                  <div>
                    <Label>Timing</Label>
                    <ul className="mt-2 space-y-1.5 list-disc pl-5 marker:text-slate-400" data-ref="intro-timing">
                      <li>
                        The clock starts when you press <strong>Begin the test</strong>, stays on screen, and can&rsquo;t be paused.
                      </li>
                      {limit !== null && (
                        <li>
                          When time runs out, the test is <strong>submitted automatically</strong> with whatever you&rsquo;ve done.
                        </li>
                      )}
                      <li>
                        Leaving before you submit <strong>throws away your answers</strong>.
                      </li>
                      {!demo && checks && <li>Your finishing time is recorded and breaks ties on the leaderboard.</li>}
                    </ul>
                  </div>
                  {onPractice && isJobSim(test) && (
                    <div className="rounded-xl border border-indigo-200 bg-indigo-50/60 p-4 flex flex-col sm:flex-row sm:items-center gap-3">
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold text-slate-900">New to job simulations? Try a 3-minute practice first.</p>
                        <p className="text-xs text-slate-600">The same desktop and timed parts with a tiny task. Not scored or saved, and it doesn&rsquo;t use an attempt.</p>
                      </div>
                      <button onClick={onPractice} className="shrink-0 px-4 py-2 rounded-full bg-white border border-indigo-300 text-indigo-700 hover:border-indigo-500 text-xs font-semibold">
                        Try the practice
                      </button>
                    </div>
                  )}
                  {test.scenario && <CaseBrief scenario={test.scenario} defaultOpen />}
                  {(() => {
                    // Which questions the company lets them use AI on, numbered as they'll see them
                    const numbered = groupQuestions(test.questions).flatMap((g) => g.questions).filter((q) => q.type !== 'case');
                    const allowed = numbered.flatMap((q, i) => (q.aiAllowed ? [i + 1] : []));
                    const inbox = (test.scenario?.inbox?.length ?? 0) > 0;
                    return (
                      <>
                        {inbox && (
                          <p className="text-slate-700">
                            Like a real day at work, there are <strong>emails in your inbox</strong> about the tasks. Check them as you go.
                          </p>
                        )}
                        {allowed.length > 0 && (
                          <p className="text-slate-700">
                            {test.companyName ?? 'The company'} allows AI on question{allowed.length === 1 ? '' : 's'}{' '}
                            <strong>{allowed.length === 1 ? allowed[0] : `${allowed.slice(0, -1).join(', ')} and ${allowed.at(-1)}`}</strong>: an AI assistant tab opens
                            on {allowed.length === 1 ? 'it' : 'those'}, and they see how you used it. Anywhere else, work on your own.
                          </p>
                        )}
                      </>
                    );
                  })()}
                  {attempt && <AttemptTerms attempt={attempt} isLast={isLastAttempt} />}
                </>
              )}

              {page === 'Test modules' && (
                <>
                  <p>The test is made up of the following. Marks show each part&rsquo;s share of your final score. The guide times are suggestions: spend your time as you choose.</p>
                  <table className="w-full text-xs border-t border-slate-200">
                    <thead>
                      <tr className="text-left text-[10px] uppercase tracking-[0.15em] text-slate-500 border-b border-slate-200">
                        <th className="py-2 pr-3 font-semibold w-10">No.</th>
                        <th className="py-2 pr-3 font-semibold">Item</th>
                        <th className="py-2 pr-3 font-semibold text-right">Marks</th>
                        <th className="py-2 font-semibold text-right">Guide</th>
                      </tr>
                    </thead>
                    <tbody>
                      {groups.flatMap((g) =>
                        g.questions.map((q) => (
                          <tr key={q.id} className="border-b border-slate-200 align-top">
                            <td className="py-2.5 pr-3 font-mono text-slate-500">
                              {q.type === 'case' ? '—' : answerable.indexOf(q) + 1}
                            </td>
                            <td className={`py-2.5 pr-3 ${q.taskId ? 'pl-4' : ''}`}>
                              <div className="font-semibold text-slate-900">
                                {q.type === 'case' ? 'Case study: ' : ''}
                                {q.title}
                              </div>
                              <div className="text-[11px] text-slate-500 mt-0.5">
                                {QUESTION_TYPE_LABELS[q.type]} &middot; {describeChecks(q)}
                              </div>
                            </td>
                            <td className="py-2.5 pr-3 text-right font-mono tabular-nums whitespace-nowrap">{q.type === 'case' ? 'to read' : `${q.weight}%`}</td>
                            <td className="py-2.5 text-right font-mono tabular-nums text-slate-500 whitespace-nowrap">{q.timeLimitMinutes} min</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                  <div>
                    <Label>Instructions</Label>
                    <ol className="mt-2 space-y-1.5 list-decimal pl-5 marker:font-mono marker:text-slate-400">
                      {instructions.map((t) => (
                        <li key={t}>{t}</li>
                      ))}
                    </ol>
                  </div>
                </>
              )}

              {page === 'Checks' && checks && <TestChecks checks={checked} mode={checks} />}

              {page === 'Conduct' && (
                <>
                  <p>By beginning the test you agree to these rules.</p>
                  <ol className="space-y-2.5">
                    {[...RULES, ...(attempt || !checks ? [] : [RETAKE_RULE])].map((r) =>
                      test.questions.some((q) => q.aiAllowed || (q.type === 'desktop' && !!q.desktop?.apps.includes('ai'))) && r.startsWith('Work alone.')
                        ? 'Work alone. No help from other people, and no outside AI, code generators or web searches. Where the company allows AI, use the AI assistant tab in the test.'
                        : r
                    ).map((rule, i) => (
                      <li key={rule} className="flex gap-3">
                        <span className="font-mono text-xs text-slate-400 pt-0.5">{String(i + 1).padStart(2, '0')}</span>
                        <span>{rule}</span>
                      </li>
                    ))}
                  </ol>
                  {checks && <CheatingWarning />}
                  {/* Each task and how it's marked, read before signing (user, 2026-12-12); the same list opens from the
                      brief's i during the test */}
                  {test.questions.some((q) => q.testCases.length) && (
                    <details className="border border-slate-200 rounded-xl bg-white group" data-ref="intro-marking">
                      <summary className="cursor-pointer list-none px-5 py-3.5 flex items-center justify-between gap-3">
                        <span>
                          <Label>How it&rsquo;s marked</Label>
                          <span className="block text-xs text-slate-500 mt-0.5">Each task and what&rsquo;s checked when you submit</span>
                        </span>
                        <span className="text-xs font-semibold text-indigo-700 group-open:hidden">Show</span>
                        <span className="text-xs font-semibold text-indigo-700 hidden group-open:inline">Hide</span>
                      </summary>
                      <ol className="px-5 pb-4 space-y-3">
                        {test.questions.filter((q) => q.testCases.length).map((q, i) => (
                          <li key={q.id}>
                            <div className="text-sm font-semibold text-slate-900">
                              Task {i + 1}: {q.title} <span className="font-normal text-slate-500">&middot; {q.weight}%</span>
                            </div>
                            <ul className="mt-1 space-y-1 pl-4 list-disc marker:text-slate-300 text-[13px] text-slate-700">
                              {q.testCases.map((tc) => (
                                <li key={tc.id}>{tc.description}</li>
                              ))}
                            </ul>
                          </li>
                        ))}
                      </ol>
                    </details>
                  )}
                  {!checksOk && (
                    <p role="alert" className="text-[13px] font-medium text-rose-700">
                      {screenProblem(checked.screen) ?? 'A check hasn’t been allowed.'}{' '}
                      <button onClick={() => setSlide(pages.indexOf('Checks'))} className="font-semibold underline">
                        Back to Checks
                      </button>
                    </p>
                  )}
                  <div className="border border-indigo-200 rounded-xl p-5 space-y-4 bg-indigo-50/40">
                    <Label>Candidate declaration</Label>
                    <details className="border border-slate-200 rounded-xl bg-white group" data-ref="intro-privacy">
                      <summary className="cursor-pointer list-none px-5 py-3.5 flex items-center justify-between gap-3">
                        <span>
                          <span className="block text-sm font-semibold text-slate-900">Privacy notice</span>
                          <span className="block text-xs text-slate-500 mt-0.5">What we keep, who sees it and your choices</span>
                        </span>
                        <span className="text-xs font-semibold text-indigo-700 group-open:hidden">Show</span>
                        <span className="text-xs font-semibold text-indigo-700 hidden group-open:inline">Hide</span>
                      </summary>
                      <div className="px-5 pb-4 space-y-3">
                        <PrivacyNotice job={!!attempt} training={!checks} company={brand?.name ?? test.companyName} />
                      </div>
                    </details>
                    <label className="flex items-start gap-3 cursor-pointer text-slate-900">
                      <input type="checkbox" checked={!!agreedAt} onChange={(e) => setAgreedAt(e.target.checked ? new Date().toISOString() : null)} className="mt-1 w-4 h-4 accent-indigo-600" data-ref="privacy-agree" />
                      <span>I have read the privacy notice and I agree to it.</span>
                    </label>
                    <label className="flex items-start gap-3 cursor-pointer text-slate-900">
                      <input type="checkbox" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} className="mt-1 w-4 h-4 accent-indigo-600" data-ref="declaration-agree" />
                      <span>
                        I have read {checks ? 'the checks and rules' : 'the rules'}. I will take this test alone, without outside help, and I understand that breaking the rules can
                        void my result.
                        {attempt &&
                          ` I understand that pressing Begin uses ${
                            attempt.limit !== undefined ? `attempt ${attempt.number} of ${attempt.limit}` : 'an attempt'
                          }, even if I leave without submitting.`}
                      </span>
                    </label>
                    <label className="block">
                      <span className="block text-[11px] text-slate-500">Type your full name to sign</span>
                      <input
                        value={signature}
                        onChange={(e) => setSignature(e.target.value)}
                        autoComplete="name"
                        className="mt-1 w-full sm:w-80 px-0 py-1.5 bg-transparent border-0 border-b-2 border-slate-300 focus:border-indigo-600 focus:outline-none text-base font-semibold text-slate-900"
                      />
                    </label>
                    <div className="text-[11px] text-slate-500 font-mono">
                      {new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })} &middot; {reference}
                    </div>
                  </div>
                </>
              )}
            </div>
          </article>
        </div>
      </main>

      {/* Moving through */}
      <footer className="shrink-0 bg-white border-t border-slate-200">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 py-3 flex items-center gap-3">
          {slide > 0 ? (
            <BackButton onClick={() => setSlide(slide - 1)}>Back</BackButton>
          ) : (
            <button onClick={onClose} className="px-3 py-2 text-xs font-semibold text-slate-600 hover:text-indigo-700">
              Not now
            </button>
          )}
          <span className="ml-auto text-[11px] font-mono text-slate-400 tabular-nums">
            {slide + 1} / {pages.length}
          </span>
          {last ? (
            <button
              onClick={() => {
                onCommit?.({ at: agreedAt!, version: PRIVACY.updated });
                setCountdown(3);
              }}
              disabled={!ready}
              title={ready ? undefined : !checksOk ? 'A check needs your attention: go back to Checks' : 'Tick both boxes and sign with your name first'}
              className="px-5 py-2.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg shadow-xs disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-2"
            >
              <Lock className="w-3.5 h-3.5" />
              Begin the test
            </button>
          ) : (
            <button
              onClick={() => setSlide(slide + 1)}
              disabled={page === 'Checks' && !checksOk}
              title={page === 'Checks' && !checksOk ? 'Allow the checks first' : undefined}
              className="px-5 py-2.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg shadow-xs disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-2"
            >
              Continue
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </footer>

      {/* The last seconds before the clock starts */}
      {countdown !== null && countdown > 0 && (
        <div className="absolute inset-0 z-10 bg-slate-900 text-white flex flex-col items-center justify-center gap-4" aria-live="assertive">
          {/* A job simulation's desktop connects here; a test's, when it first opens one (user, 2026-12-30) */}
          {isJobSim(test) && (
            <p className="mb-6 flex items-center gap-3 text-xl font-semibold" data-ref="connecting-desktop">
              <Loader2 className="w-5 h-5 animate-spin text-indigo-300" aria-hidden="true" />
              Connecting to Corprax desktop…
            </p>
          )}
          <Label>
            <span className="text-slate-400">Your test begins in</span>
          </Label>
          <div key={countdown} className="font-mono text-8xl font-bold tabular-nums animate-in zoom-in-95 fade-in duration-300">
            {countdown}
          </div>
          <div className="text-xs text-slate-400">Stay in full screen, on this tab, until you submit.</div>
        </div>
      )}
    </div>
  );
};

export const CheatingWarning: React.FC<{ compact?: boolean }> = ({ compact }) => (
  <div role="note" className={`flex items-start gap-2.5 border border-slate-300 bg-indigo-50 text-slate-800 rounded-xl ${compact ? 'px-3 py-2 text-xs' : 'p-4 text-sm'}`}>
    <AlertTriangle className={`${compact ? 'w-3.5 h-3.5' : 'w-4 h-4'} text-indigo-600 shrink-0 mt-0.5`} />
    <span>
      <strong className="font-semibold">Cheating is detected.</strong> {CHEATING_WARNING}
    </span>
  </div>
);
