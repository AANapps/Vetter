// A candidate's job simulation built from a company's map (/assess/<link>). No account: the link is their temporary
// identity. They see only the cleaned copy saved for them, work with practice data, and hand in their answers once,
// before the link expires (firestore.rules: assessmentSessions).
import React, { useEffect, useState } from 'react';
import { Check, Clock, Loader2 } from 'lucide-react';
import { firebaseEnabled } from '../lib/firebase';
import { loadSession, submit, type AssessmentSession } from '../lib/assessments';
import { BrandWordmark } from './Brand';
import { PhoneBlock } from './PhoneBlock';
import { isPhone } from '../lib/device';

const DONE_KEY = (t: string) => `corprax-assessment-done:${t}`;

export function AssessmentView({ session, onSubmit, preview }: { session: AssessmentSession; onSubmit?: (name: string, answers: Record<string, string>) => Promise<void>; preview?: boolean }) {
  const [name, setName] = useState('');
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(() => !preview && localStorage.getItem(DONE_KEY(session.id)) === '1');
  const expired = Date.now() > session.expiresAtMs;
  const closed = session.status !== 'open' || expired;
  const missing = session.tasks.filter((t) => !answers[t.id]?.trim()).length;

  if (done)
    return (
      <div className="text-center py-16">
        <Check className="mx-auto w-8 h-8 text-emerald-600" />
        <h1 className="mt-3 text-xl font-semibold text-slate-900">Handed in</h1>
        <p className="mt-2 text-sm text-slate-600">{session.companyName} will review your answers. You can close this page.</p>
      </div>
    );

  return (
    <div className="space-y-6">
      <header>
        <div className="text-xs font-medium text-slate-500">{session.companyName}</div>
        <h1 className="mt-1 text-2xl font-semibold text-slate-900">{session.title}</h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">{session.intro}</p>
        <p className="mt-2 inline-flex items-center gap-1.5 text-xs text-slate-500">
          <Clock className="w-3.5 h-3.5" /> {expired ? 'This link has expired.' : `Open until ${new Date(session.expiresAtMs).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}.`}
          {preview && <b className="ml-2 text-amber-700">Preview: nothing is handed in.</b>}
        </p>
      </header>

      <section className="rounded-lg border border-slate-200 bg-slate-50 p-4">
        <h2 className="text-sm font-semibold text-slate-900">How this work flows</h2>
        <ol className="mt-2 space-y-1 text-sm text-slate-700 list-decimal pl-5">
          {session.steps.map((s, i) => (
            <li key={i}>
              <b className="font-medium">{s.name}</b> <span className="text-xs text-slate-500">({s.kind.toLowerCase()}, by {s.by})</span>
              {s.description && <span className="text-slate-600">: {s.description}</span>}
            </li>
          ))}
        </ol>
      </section>

      {session.syntheticData && (
        <section className="rounded-lg border border-amber-200 bg-amber-50 p-4">
          <h2 className="text-sm font-semibold text-amber-900">Practice data (made up for this assessment)</h2>
          <pre className="mt-2 whitespace-pre-wrap font-mono text-xs text-amber-900">{session.syntheticData}</pre>
        </section>
      )}

      <section className="space-y-5">
        {session.tasks.map((t, i) => (
          <div key={t.id}>
            <label className="block text-sm font-medium text-slate-900" htmlFor={t.id}>
              {i + 1}. {t.prompt}
            </label>
            {t.kind === 'choice' ? (
              <div className="mt-2 flex flex-wrap gap-2" role="radiogroup" aria-label={t.prompt}>
                {t.choices!.map((c) => (
                  <button
                    key={c}
                    type="button"
                    role="radio"
                    aria-checked={answers[t.id] === c}
                    disabled={closed}
                    onClick={() => setAnswers({ ...answers, [t.id]: c })}
                    className={`h-9 px-3 rounded-md border text-sm ${answers[t.id] === c ? 'border-indigo-600 bg-indigo-50 text-indigo-900' : 'border-slate-300 text-slate-700 hover:bg-slate-50'}`}
                  >
                    {c}
                  </button>
                ))}
              </div>
            ) : (
              <textarea id={t.id} disabled={closed} rows={4} maxLength={4000} value={answers[t.id] ?? ''} onChange={(e) => setAnswers({ ...answers, [t.id]: e.target.value })} className="mt-2 w-full rounded-md border border-slate-300 p-2 text-sm" />
            )}
          </div>
        ))}
      </section>

      <section className="border-t border-slate-200 pt-4 space-y-3">
        <label className="block text-sm font-medium text-slate-900">
          Your name, as you'd like {session.companyName} to see it
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={100} disabled={closed} className="mt-1 block w-full max-w-sm rounded-md border border-slate-300 px-2 h-9 text-sm" />
        </label>
        {error && <p className="text-sm text-red-700">{error}</p>}
        <button
          disabled={closed || busy || !name.trim() || missing > 0}
          onClick={async () => {
            if (!onSubmit) return;
            setBusy(true);
            setError('');
            try {
              await onSubmit(name.trim(), answers);
              if (!preview) localStorage.setItem(DONE_KEY(session.id), '1');
              setDone(true);
            } catch {
              setError(closed ? 'This link has closed.' : 'Your answers could not be handed in: they may already have been, or the link has closed.');
            }
            setBusy(false);
          }}
          className="h-10 px-4 rounded-md bg-indigo-600 text-white text-sm font-semibold disabled:opacity-40"
        >
          {busy ? 'Handing in…' : missing ? `Answer all ${session.tasks.length} questions to hand in (${missing} left)` : 'Hand in'}
        </button>
        <p className="text-xs text-slate-500">You can hand in once. This is a practice workplace: nothing you do here reaches the company's real systems.</p>
      </section>
    </div>
  );
}

export function AssessmentPage({ token }: { token: string }) {
  const [state, setState] = useState<{ loading: boolean; session?: AssessmentSession | null; error?: string }>({ loading: true });
  const [startedAt] = useState(() => new Date().toISOString());
  useEffect(() => {
    if (!firebaseEnabled) return setState({ loading: false, error: 'Assessments aren’t available on this site.' });
    loadSession(token)
      .then((session) => setState({ loading: false, session }))
      .catch(() => setState({ loading: false, error: 'This assessment couldn’t be loaded.' }));
  }, [token]);
  if (isPhone()) return <PhoneBlock what="assessment" />;
  return (
    <div className="min-h-screen bg-white">
      <div className="border-b border-slate-200 px-6 h-14 flex items-center">
        <BrandWordmark />
      </div>
      <main className="max-w-3xl mx-auto px-6 py-8">
        {state.loading ? (
          <Loader2 className="mx-auto w-6 h-6 animate-spin text-slate-400" />
        ) : state.error || !state.session ? (
          <p className="text-center text-slate-600">{state.error ?? 'This link isn’t valid. Check it with the company that sent it.'}</p>
        ) : (
          <AssessmentView session={state.session} onSubmit={(candidateName, answers) => submit(token, { candidateName, answers, startedAt, submittedAt: new Date().toISOString() })} />
        )}
      </main>
    </div>
  );
}
