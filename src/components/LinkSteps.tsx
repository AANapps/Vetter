import React from 'react';
import { DoneDot } from './DoneLabel';

/**
 * A shared test or job link (user, 2026-12-12), signed out: the three steps. No sign-in buttons on it (user, 2026-12-30):
 * a first test needs no account, so taking it comes first; when one is needed, Start asks for it. Signed in and
 * submitted: one "Submitted" card, nothing else.
 */
export const LinkSteps: React.FC<{
  company?: string;
  tests: number;
  minutes?: number;
  // The first test can be taken before signing up
  free?: boolean;
  // A job's page: start its first test
  onStart?: () => void;
}> = ({ company, tests, minutes, free, onStart }) => {
  const account = free
    ? { title: 'Create a free account', body: tests > 1 ? 'After the first test, to see your feedback' : 'To see your feedback and keep your result' }
    : { title: 'Create a free account', body: 'Or sign in. You come straight back here.' };
  const take = { title: tests > 1 ? `Take the ${tests} tests` : 'Take the test', body: `${minutes ? `About ${minutes} min` : 'In one sitting'}${free ? ', no account needed to start' : ', full screen'}` };
  const last = onStart
    ? { title: 'Apply', body: company ? `${company} sees your results` : 'Your results go with it' }
    : { title: 'Submit', body: company ? `${company} gets your results` : 'See your feedback, and your result goes on your profile' };
  const steps = (free ? [take, account, last] : [account, take, last]).map((s, i) => ({ ...s, n: i + 1 }));
  return (
    <section aria-label="How it works" className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4" data-ref="link-steps">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900">How it works</h2>
          <p className="text-xs text-slate-500">Three steps, and you&rsquo;re done.</p>
        </div>
        {onStart && (
          <button onClick={onStart} className="shrink-0 h-10 px-5 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold whitespace-nowrap">
            {tests > 1 ? 'Start test 1' : 'Start the test'}
          </button>
        )}
      </div>
      <ol className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {steps.map((st) => (
          <li key={st.n} className={`pt-3 border-t-2 flex items-start gap-3 ${st.n === 1 ? 'border-indigo-600' : 'border-slate-200'}`}>
            <span className={`w-6 h-6 rounded-full grid place-items-center shrink-0 text-[11px] font-bold ${st.n === 1 ? 'bg-indigo-600 text-white' : 'border border-slate-300 text-slate-400'}`}>{st.n}</span>
            <span className="min-w-0">
              <span className="block text-sm font-bold text-slate-900">{st.title}</span>
              <span className="block text-xs text-slate-500">{st.body}</span>
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
};

export const SubmittedCard: React.FC<{ company?: string; when?: string; what?: string; applied?: boolean }> = ({ company, when, what = 'Your test', applied }) => (
  <section className="rounded-2xl border border-slate-200 bg-white p-5 flex items-center gap-4" data-ref="link-submitted">
    <DoneDot className="w-9 h-9" />
    <span className="min-w-0">
      <span className="block text-base font-bold text-slate-900">{applied ? 'Applied' : 'Submitted'}</span>
      <span className="block text-sm text-slate-500">
        {applied ? (
          <>Your application is in. {company ?? 'The company'} has {what.toLowerCase()} {what.endsWith('s') ? 'results' : 'result'}.</>
        ) : (
          <>
        {what} {what.endsWith('s') && what !== 'Your test' ? 'were' : 'was'} submitted{when ? ` on ${new Date(when).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}` : ''}.{' '}
        {company ? `${company} has your results.` : 'Your result is saved.'}
          </>
        )}
      </span>
    </span>
  </section>
);
