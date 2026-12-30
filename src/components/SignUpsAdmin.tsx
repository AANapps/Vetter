import React, { useEffect, useState } from 'react';
import { RefreshCw, Users } from 'lucide-react';
import { SignUp, accountError, allSignUps } from '../lib/accounts';

const STATUS: Record<string, string> = { setup: 'Not finished signing up', 'pending-approval': 'Waiting for its owner', 'pending-review': 'Waiting to open', rejected: 'Suspended' };
const DAY = 86400000;

/**
 * Admin → Sign-ups: everyone who has signed up, candidates and companies (user, 2026-12-30), with how many this week and
 * month. Read when the tab is opened and on Refresh.
 */
export const SignUpsAdmin: React.FC = () => {
  const [list, setList] = useState<SignUp[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [kind, setKind] = useState<'all' | SignUp['kind']>('all');
  const [q, setQ] = useState('');
  const load = () => {
    setError(null);
    allSignUps()
      .then(setList)
      .catch((err) => setError(accountError(err)));
  };
  useEffect(load, []);
  const all = list ?? [];
  const since = (days: number, k: SignUp['kind']) => all.filter((s) => s.kind === k && s.at && Date.now() - s.at.getTime() < days * DAY).length;
  const total = (k: SignUp['kind']) => all.filter((s) => s.kind === k).length;
  const text = q.trim().toLowerCase();
  const shown = all.filter((s) => (kind === 'all' || s.kind === kind) && (!text || [s.name, s.email, s.company].some((v) => v?.toLowerCase().includes(text))));
  return (
    <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4" data-ref="admin-signups">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-bold flex items-center gap-2">
          <Users className="w-4 h-4 text-indigo-600" />
          Candidate and company sign-ups
        </h2>
        <button onClick={load} className="text-xs font-semibold text-slate-600 hover:text-slate-900 flex items-center gap-1">
          <RefreshCw className="w-3.5 h-3.5" />
          Refresh
        </button>
      </div>
      {error && <p className="text-sm text-red-700">{error}</p>}
      {!list && !error && <p className="text-sm text-slate-500">Loading…</p>}
      {list && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {(['candidate', 'company'] as const).map((k) => (
              <div key={k} className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div className="text-xs font-semibold text-slate-600">{k === 'candidate' ? 'Candidates' : 'Company accounts'}</div>
                <div className="text-2xl font-bold text-slate-900">{total(k)}</div>
                <div className="text-xs text-slate-500">
                  {since(7, k)} in the last 7 days · {since(30, k)} in the last 30
                </div>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <div className="inline-flex rounded-lg border border-slate-200 overflow-hidden" role="group" aria-label="Show">
              {(['all', 'candidate', 'company'] as const).map((k) => (
                <button key={k} onClick={() => setKind(k)} aria-pressed={kind === k} className={`h-9 px-3 text-xs font-semibold ${kind === k ? 'bg-indigo-600 text-white' : 'text-slate-700 hover:bg-slate-50'}`}>
                  {k === 'all' ? 'Everyone' : k === 'candidate' ? 'Candidates' : 'Companies'}
                </button>
              ))}
            </div>
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search name, email or company"
              aria-label="Search sign-ups"
              className="flex-1 min-w-[12rem] h-9 px-3 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>
          {shown.length === 0 ? (
            <p className="text-sm text-slate-600">{all.length ? 'No sign-up matches.' : 'No sign-ups yet.'}</p>
          ) : (
            <ul className="divide-y divide-slate-100 max-h-[36rem] overflow-y-auto">
              {shown.map((s) => (
                <li key={s.uid} className="py-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-sm">
                  <span className="min-w-0">
                    <span className="font-semibold text-slate-900">{s.name || 'Name not given'}</span>
                    {s.company && <span className="text-slate-600"> · {s.company}</span>}
                    <a href={`mailto:${s.email}`} className="block text-xs text-indigo-700 hover:underline break-all">
                      {s.email}
                    </a>
                  </span>
                  <span className="flex items-center gap-2 text-xs text-slate-500">
                    {STATUS[s.status] && <span>{STATUS[s.status]}</span>}
                    <span className="h-6 px-2.5 inline-flex items-center rounded-full bg-indigo-50 text-indigo-700 text-[11px] font-semibold">{s.kind === 'candidate' ? 'Candidate' : 'Company'}</span>
                    <span className="w-24 text-right">{s.at?.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) ?? ''}</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
};
