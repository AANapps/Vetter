import React from 'react';
import { DoneDot } from './DoneLabel';

/**
 * A shared test or job link (user, 2026-12-12). Signed out: the three steps, sign in, take the test, submit, with
 * sign-in buttons. Signed in and submitted: one "Submitted" card, nothing else.
 */
export const LinkSteps: React.FC<{
  company?: string;
  tests: number;
  minutes?: number;
  onJoin: () => void;
  onSignIn: () => void;
}> = ({ company, tests, minutes, onJoin, onSignIn }) => {
  const steps = [
    { n: 1, title: 'Sign in', body: 'Or create a free account. You come straight back here.' },
    { n: 2, title: tests > 1 ? `Take the ${tests} tests` : 'Take the test', body: minutes ? `About ${minutes} min, in one sitting` : 'In one sitting, full screen' },
    { n: 3, title: 'Submit', body: company ? `${company} gets your results` : 'See your feedback, and your result goes on your profile' },
  ];
  return (
    <section aria-label="How it works" className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4" data-ref="link-steps">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900">How it works</h2>
          <p className="text-xs text-slate-500">Three steps, and you&rsquo;re done.</p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button onClick={onSignIn} className="h-10 px-5 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold whitespace-nowrap">
            Sign in
          </button>
          <button onClick={onJoin} className="h-10 px-5 rounded-full border border-slate-300 text-slate-700 hover:bg-slate-50 text-sm font-semibold whitespace-nowrap">
            Create account
          </button>
        </div>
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
