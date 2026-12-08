import React, { useEffect, useState } from 'react';
import { Monitor, Search, Send, X } from 'lucide-react';
import { AssessmentTest, isHiringSim, isJobSim, isPublic, levelName } from '../types';
import { isMainVersion } from '../lib/testLevels';

/**
 * Picking tests and job simulations to send candidates: the company's own, or Corprax's library, each split into job
 * simulations and tests. Several can go at once (they're sent together, as one job).
 */
export const SendTestsDialog: React.FC<{
  // Who it's for, e.g. "Sam Lee" or "4 candidates"
  who: string;
  tests: AssessmentTest[];
  businessId: string;
  onSend: (testIds: string[]) => void;
  onClose: () => void;
}> = ({ who, tests, businessId, onSend, onClose }) => {
  const [tab, setTab] = useState<'yours' | 'library'>('yours');
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopImmediatePropagation();
      onClose();
    };
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  }, [onClose]);

  const isSim = (t: AssessmentTest) => isJobSim(t) || isHiringSim(t);
  const yours = tests.filter((t) => t.type === 'custom' && t.businessId === businessId && t.purpose !== 'training');
  const library = tests.filter((t) => t.businessId !== businessId && isPublic(t) && isMainVersion(t) && t.purpose !== 'training');
  const list = tab === 'yours' ? yours : library;
  const q = query.trim().toLowerCase();
  const shown = list.filter((t) => !q || `${t.title} ${t.category} ${(t.roles ?? []).join(' ')} ${t.skillsTested.join(' ')}`.toLowerCase().includes(q));
  const groups = [
    { label: 'Job simulations', list: shown.filter(isSim) },
    { label: 'Tests', list: shown.filter((t) => !isSim(t)) },
  ];
  const toggle = (id: string) => setPicked((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  return (
    <div className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center sm:p-4 bg-slate-900/60" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label="Choose tests or job simulations to send" onClick={(e) => e.stopPropagation()} className="bg-white sm:rounded-2xl rounded-t-2xl max-w-xl w-full max-h-[90dvh] shadow-2xl flex flex-col">
        <div className="px-5 pt-4 pb-3 border-b border-slate-200 flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h2 className="text-lg font-bold text-slate-900">Send tests or job simulations</h2>
            <p className="text-sm text-slate-500 truncate">To {who}</p>
          </div>
          <button onClick={onClose} aria-label="Close" className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="px-5 pt-3 space-y-3">
          <div className="flex gap-1 p-1 bg-slate-100 rounded-lg w-fit" role="tablist">
            {(
              [
                ['yours', `Yours (${yours.length})`],
                ['library', `Corprax library (${library.length})`],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                role="tab"
                aria-selected={tab === id}
                onClick={() => setTab(id)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md ${tab === id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-800'}`}
              >
                {label}
              </button>
            ))}
          </div>
          <label className="relative block">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by title, role or skill"
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-indigo-500"
            />
          </label>
        </div>
        <div className="flex-1 overflow-y-auto px-3 py-3 space-y-4">
          {groups.map(
            (g) =>
              g.list.length > 0 && (
                <section key={g.label}>
                  <h3 className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    {g.label} · {g.list.length}
                  </h3>
                  <ul>
                    {g.list.map((t) => (
                      <li key={t.id}>
                        <label className="flex items-center gap-3 px-2 py-2 rounded-lg hover:bg-slate-50 cursor-pointer">
                          <input type="checkbox" checked={picked.includes(t.id)} onChange={() => toggle(t.id)} className="w-4 h-4 accent-indigo-600" />
                          {isSim(t) && <Monitor className="w-4 h-4 text-indigo-500 shrink-0" />}
                          <span className="min-w-0 flex-1">
                            <span className="block text-sm font-semibold text-slate-900 truncate">{t.title}</span>
                            <span className="block text-[11px] text-slate-500 truncate">
                              {t.roles?.[0] ?? t.category} · {levelName(t.difficulty)} · ~{t.estimatedMinutes} min
                            </span>
                          </span>
                        </label>
                      </li>
                    ))}
                  </ul>
                </section>
              )
          )}
          {shown.length === 0 && (
            <p className="px-2 py-6 text-center text-sm text-slate-500">
              {list.length === 0 ? (tab === 'yours' ? "You haven't made any tests or job simulations yet." : 'Nothing in the library yet.') : 'Nothing matches that.'}
            </p>
          )}
        </div>
        <div className="px-5 py-3 border-t border-slate-200 flex items-center justify-between gap-3">
          <span className="text-xs text-slate-500">{picked.length > 1 ? 'Sent together, as one invite-only job.' : "They'll see it on their home and in their notifications."}</span>
          <button
            onClick={() => picked.length && (onSend(picked), onClose())}
            disabled={!picked.length}
            className="px-4 py-2 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 rounded-lg inline-flex items-center gap-1.5 shrink-0"
          >
            <Send className="w-4 h-4" />
            Send{picked.length ? ` ${picked.length}` : ''}
          </button>
        </div>
      </div>
    </div>
  );
};
