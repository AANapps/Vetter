import React, { useState } from 'react';
import { ChevronDown, ChevronRight, Phone } from 'lucide-react';
import { REQUEST_STATUS, RequestStatus, TrainingRequest, updateTrainingRequest, useTrainingRequests } from '../lib/trainingRequests';

/**
 * The admin panel's Training requests (user, 2026-12-17): every company's training made to order, with the AI overview,
 * who to call and when suits them. The Corprax team moves each one on (contacted, call booked, being made, delivered)
 * and keeps a note; the company sees the status on its Training page.
 */
export const TrainingRequestsAdmin: React.FC = () => {
  const requests = useTrainingRequests('all');
  const [open, setOpen] = useState<string | null>(null);
  const [filter, setFilter] = useState<'open' | 'all'>('open');
  const [error, setError] = useState('');
  const shown = requests.filter((r) => filter === 'all' || !['done', 'closed'].includes(r.status));
  const move = (r: TrainingRequest, change: Partial<Pick<TrainingRequest, 'status' | 'adminNote'>>) => {
    setError('');
    updateTrainingRequest(r.id, change).catch((e) => setError(e instanceof Error ? e.message : 'Couldn’t save that.'));
  };

  return (
    <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-bold flex items-center gap-2">
          <Phone className="w-4 h-4 text-indigo-600" />
          Training requests
          <span className="text-xs font-normal text-slate-500">{requests.filter((r) => r.status === 'new').length} waiting for a call</span>
        </h2>
        <div className="flex gap-1 p-1 bg-slate-100 rounded-lg">
          {(['open', 'all'] as const).map((f) => (
            <button key={f} onClick={() => setFilter(f)} className={`px-3 py-1 rounded-md text-xs font-semibold ${filter === f ? 'bg-white shadow-xs text-slate-900' : 'text-slate-600'}`}>
              {f === 'open' ? 'Open' : 'All'}
            </button>
          ))}
        </div>
      </div>
      {error && <p className="text-sm text-red-700">{error}</p>}
      {shown.length === 0 && <p className="text-sm text-slate-600">No {filter === 'open' ? 'open ' : ''}requests.</p>}
      <ul className="divide-y divide-slate-100">
        {shown.map((r) => {
          const isOpen = open === r.id;
          return (
            <li key={r.id} className="py-3 text-sm space-y-2">
              <div className="flex flex-wrap items-start gap-3">
                <button onClick={() => setOpen(isOpen ? null : r.id)} className="flex-1 min-w-0 text-left flex gap-2">
                  {isOpen ? <ChevronDown className="w-4 h-4 mt-0.5 text-slate-400 shrink-0" /> : <ChevronRight className="w-4 h-4 mt-0.5 text-slate-400 shrink-0" />}
                  <span className="min-w-0">
                    <span className="block font-semibold text-slate-900">{r.overview.title}</span>
                    <span className="block text-xs text-slate-500">
                      {r.companyName} · {r.name} · {new Date(r.createdAt).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                      {r.people ? ` · ${r.people} people` : ''}
                    </span>
                  </span>
                </button>
                <select
                  value={r.status}
                  onChange={(e) => move(r, { status: e.target.value as RequestStatus })}
                  aria-label="Status"
                  className={`h-8 px-2 rounded-lg border text-xs font-semibold ${REQUEST_STATUS[r.status].tone}`}
                >
                  {(Object.keys(REQUEST_STATUS) as RequestStatus[]).map((s) => (
                    <option key={s} value={s}>
                      {REQUEST_STATUS[s].label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="pl-6 text-xs text-slate-600 flex flex-wrap gap-x-3 gap-y-1">
                {r.phone && (
                  <a href={`tel:${r.phone}`} className="text-indigo-700 hover:underline">
                    {r.phone}
                  </a>
                )}
                <a href={`mailto:${r.email}`} className="text-indigo-700 hover:underline break-all">
                  {r.email}
                </a>
                {r.callTimes && <span>Call: {r.callTimes}</span>}
              </div>
              {isOpen && (
                <div className="pl-6 space-y-3">
                  <div className="p-3 rounded-lg bg-slate-50 text-xs text-slate-700">
                    <span className="font-semibold text-slate-900">They asked for: </span>
                    {r.brief}
                    {r.notes && (
                      <>
                        <br />
                        <span className="font-semibold text-slate-900">Notes: </span>
                        {r.notes}
                      </>
                    )}
                  </div>
                  <div className="space-y-1.5">
                    <p className="text-slate-700">{r.overview.summary}</p>
                    <p className="text-xs text-slate-500">
                      {r.overview.appName ? `In ${r.overview.appName} · ` : ''}about {r.overview.minutes} minutes
                    </p>
                    <ol className="list-decimal pl-5 space-y-1.5">
                      {r.overview.lessons.map((l, i) => (
                        <li key={i}>
                          <span className="font-semibold text-slate-900">{l.title}</span>
                          <span className="text-slate-600"> · {l.intro}</span>
                          {l.steps.length > 0 && (
                            <ul className="list-disc pl-5 text-xs text-slate-600">
                              {l.steps.map((s, j) => (
                                <li key={j}>{s}</li>
                              ))}
                            </ul>
                          )}
                        </li>
                      ))}
                    </ol>
                  </div>
                  <label className="block space-y-1">
                    <span className="text-xs font-semibold text-slate-700">Your note (not shown on the company’s pages)</span>
                    <textarea
                      defaultValue={r.adminNote ?? ''}
                      onBlur={(e) => e.target.value !== (r.adminNote ?? '') && move(r, { adminNote: e.target.value.slice(0, 2000) })}
                      rows={2}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
                    />
                  </label>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
};
