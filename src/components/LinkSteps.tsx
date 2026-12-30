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
  // Added to the small grey line when no account is needed
  note?: string;
}> = ({ company, tests, minutes, free, onStart, note }) => {
  const account = free
    ? { title: 'Create a free account', body: tests > 1 ? 'After the first test, to see your feedback' : 'Takes a minute' }
    : { title: 'Create a free account', body: 'Or sign in. You come straight back here.' };
  const take = { title: tests > 1 ? `Take the ${tests} tests` : 'Take the test', body: `${minutes ? `About ${minutes} min` : 'In one sitting'}${minutes ? ', full screen' : ''}` };
  const last = onStart
    ? { title: 'Apply', body: company ? `${company} sees your results` : 'Your results go with it' }
    : { title: free && !company ? 'See your feedback' : 'Submit', body: free && !company ? 'And your result goes on your profile' : company ? `${company} gets your results` : 'See your feedback, and your result goes on your profile' };
  const steps = (free ? [take, account, last] : [account, take, last]).map((s, i) => ({ ...s, n: i + 1 }));
  // A job's or a company's link is an application; a library test on its own isn't
  const title = onStart || company ? 'How to apply' : 'How it works';
  return (
    <section aria-label={title} className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4" data-ref="link-steps">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900">{title}</h2>
          <p className="text-xs text-slate-500">{free ? `No account needed to start.${note ? ` ${note}` : ''}` : <>Three steps, and you&rsquo;re done.</>}</p>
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

// Done before signing up: the result waits in this browser, and the account is all that's left (user, 2026-12-30: closing
// the sign-up pop-up looked as if the test had been lost)
export const GuestDoneCard: React.FC<{ title: string; company?: string; more?: number; onJoin: () => void }> = ({ title, company, more = 0, onJoin }) => (
  <section className="rounded-2xl border border-slate-200 bg-white p-5 flex flex-col sm:flex-row sm:items-center gap-4" data-ref="guest-done">
    <DoneDot className="w-9 h-9" />
    <span className="min-w-0 flex-1">
      <span className="block text-base font-bold text-slate-900">Test done</span>
      <span className="block text-sm text-slate-600">
        Your answers to {title} are saved on this device for 24 hours. Create a free account to{' '}
        {company ? `send them to ${company} and see your feedback` : 'see your feedback and put the result on your profile'}
        {more > 0 ? `, then take the other ${more === 1 ? 'test' : `${more} tests`}` : ''}.
      </span>
    </span>
    <button onClick={onJoin} className="shrink-0 h-10 px-5 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold whitespace-nowrap">
      Create free account
    </button>
  </section>
);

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
