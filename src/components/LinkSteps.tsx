import React from 'react';
import { CheckCircle2 } from 'lucide-react';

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
    { n: 3, title: 'Submit', body: `${company ?? 'The company'} gets your results` },
  ];
  return (
    <section aria-label="How it works" className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4" data-ref="link-steps">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900">How it works</h2>
          <p className="text-xs text-slate-500">Three steps, and you&rsquo;re done.</p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button onClick={onSignIn} className="h-9 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold">
            Sign in
          </button>
          <button onClick={onJoin} className="h-9 px-4 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 text-sm font-semibold">
            Create account
          </button>
        </div>
      </div>
      <ol className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {steps.map((st) => (
          <li key={st.n} className={`p-3 rounded-xl border flex items-start gap-3 ${st.n === 1 ? 'border-indigo-300 bg-indigo-50/40' : 'border-slate-200'}`}>
            <span className={`w-7 h-7 rounded-full grid place-items-center shrink-0 text-xs font-bold ${st.n === 1 ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-500'}`}>{st.n}</span>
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

export const SubmittedCard: React.FC<{ company?: string; when?: string; what?: string }> = ({ company, when, what = 'Your test' }) => (
  <section className="rounded-2xl bg-emerald-600 text-white p-5 flex items-center gap-4" data-ref="link-submitted">
    <span className="w-10 h-10 rounded-full bg-white/20 grid place-items-center shrink-0">
      <CheckCircle2 className="w-6 h-6" />
    </span>
    <span className="min-w-0">
      <span className="block text-base font-bold">Submitted</span>
      <span className="block text-sm text-emerald-50">
        {what} {what.endsWith('s') && what !== 'Your test' ? 'were' : 'was'} submitted{when ? ` on ${new Date(when).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}` : ''}.{' '}
        {company ? `${company} has your results.` : 'Your result is saved.'}
      </span>
    </span>
  </section>
);
