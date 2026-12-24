import React, { useState } from 'react';
import { FlaskConical, Play } from 'lucide-react';
import { AssessmentTest, levelName } from '../types';
import { STANDARD_ASSESSMENTS } from '../data/mockData';
import { AWAITING_APPROVAL, approveTest, awaitingApproval, saveLibraryVisibility, useLibraryVisibility } from '../lib/libraryVisibility';
import { DoneMark } from './icons';
import { TestRunner } from './TestRunner';

/**
 * Admin panel > Approvals: Corprax's own new tests, which only the Corprax team can see until one of them approves it
 * here. Trying one runs it straight in, as the test lab does, and saves nothing.
 */
export const NewTestsAdmin: React.FC = () => {
  const v = useLibraryVisibility();
  const [trying, setTrying] = useState<AssessmentTest | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const waiting = STANDARD_ASSESSMENTS.filter((t) => AWAITING_APPROVAL.has(t.id) && awaitingApproval(v, t.id));
  if (!waiting.length) return null;

  const approve = async (t: AssessmentTest) => {
    if (!window.confirm(`Approve ${t.title}? Every company and candidate will see it in the library.`)) return;
    setBusy(true);
    setError(null);
    try {
      await saveLibraryVisibility(approveTest(v, t.id));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Couldn’t save the approval. Try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
      <h3 className="font-bold flex items-center gap-2">
        <FlaskConical className="w-4 h-4 text-indigo-600" />
        New Corprax tests ({waiting.length})
      </h3>
      <p className="text-xs text-slate-500">Only the Corprax team can see these. Approved, a test goes into the library for every company and candidate.</p>
      {error && <p className="text-sm text-red-700">{error}</p>}
      <ul className="divide-y divide-slate-100">
        {waiting.map((t) => (
          <li key={t.id} className="py-3 flex flex-wrap items-center justify-between gap-3 text-sm">
            <span className="min-w-0 flex-1 basis-64">
              <span className="font-semibold">{t.title}</span>
              <span className="block text-xs text-slate-600">
                {t.roles?.join(', ')} · {levelName(t.difficulty)} · {t.estimatedMinutes} min
              </span>
              <span className="block text-xs text-slate-500">{t.description}</span>
            </span>
            <span className="flex gap-2">
              <button onClick={() => setTrying(t)} className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg flex items-center gap-1">
                <Play className="w-3.5 h-3.5" />
                Try it
              </button>
              <button disabled={busy} onClick={() => approve(t)} className="px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-700 disabled:opacity-50 rounded-lg flex items-center gap-1">
                <DoneMark className="w-3.5 h-3.5" />
                Approve
              </button>
            </span>
          </li>
        ))}
      </ul>
      {trying && <TestRunner test={trying} preview instant onClose={() => setTrying(null)} onComplete={() => setTrying(null)} />}
    </section>
  );
};
