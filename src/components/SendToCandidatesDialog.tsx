import React, { useEffect, useState } from 'react';
import { Search, Send, X } from 'lucide-react';
import { AssessmentTest, User } from '../types';
import { Pic } from './Pic';

/**
 * Sending one test or job simulation to candidates on Corprax, from the test's page: search, tick one or many, send.
 * It goes through a job (the open one it's on, or an invite-only one made for it), so results come back to the company.
 */
export const SendToCandidatesDialog: React.FC<{
  test: AssessmentTest;
  candidates: User[];
  // Already sent it (through one of the company's jobs)
  alreadySent: (candidateId: string) => boolean;
  onSend: (candidateIds: string[]) => void;
  onClose: () => void;
}> = ({ test, candidates, alreadySent, onSend, onClose }) => {
  const [query, setQuery] = useState('');
  const [who, setWho] = useState<string[]>([]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopImmediatePropagation();
      onClose();
    };
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  }, [onClose]);
  const q = query.trim().toLowerCase();
  const shown = candidates
    .filter((c) => !q || `${c.name} ${c.title} ${c.location} ${c.verifiedSkills.map((s) => s.skillName).join(' ')}`.toLowerCase().includes(q))
    .slice(0, 100);
  const toggle = (id: string) => setWho((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  const open = shown.filter((c) => !alreadySent(c.id));
  const allTicked = open.length > 0 && open.every((c) => who.includes(c.id));

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-slate-900/60" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label="Send to candidates" onClick={(e) => e.stopPropagation()} className="bg-white sm:rounded-2xl rounded-t-2xl max-w-lg w-full max-h-[90dvh] shadow-2xl flex flex-col">
        <div className="px-5 pt-4 pb-3 border-b border-slate-200 flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h2 className="text-lg font-bold text-slate-900">Send to candidates</h2>
            <p className="text-sm text-slate-500 truncate">{test.title}</p>
          </div>
          <button onClick={onClose} aria-label="Close" className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="px-5 pt-3 space-y-2">
          <label className="relative block">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by name, role, place or skill"
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-indigo-500"
            />
          </label>
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-500">{shown.length === 100 ? 'First 100 matches' : `${shown.length} ${shown.length === 1 ? 'candidate' : 'candidates'}`}</span>
            {open.length > 0 && (
              <button
                onClick={() => setWho(allTicked ? who.filter((id) => !open.some((c) => c.id === id)) : [...new Set([...who, ...open.map((c) => c.id)])])}
                className="font-semibold text-indigo-700 hover:underline"
              >
                {allTicked ? 'Clear' : 'Select all'}
              </button>
            )}
          </div>
        </div>
        <ul className="flex-1 overflow-y-auto px-3 py-2">
          {shown.map((c) => {
            const sent = alreadySent(c.id);
            return (
              <li key={c.id}>
                <label className={`flex items-center gap-3 px-2 py-2 rounded-lg ${sent ? 'opacity-60' : 'hover:bg-slate-50 cursor-pointer'}`}>
                  <input type="checkbox" disabled={sent} checked={sent || who.includes(c.id)} onChange={() => toggle(c.id)} className="w-4 h-4 accent-indigo-600" />
                  <Pic src={c.avatarUrl} alt="" referrerPolicy="no-referrer" className="w-8 h-8 rounded-full object-cover bg-slate-100 shrink-0" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-slate-900 truncate">{c.name}</span>
                    <span className="block text-[11px] text-slate-500 truncate">{[c.title, c.location].filter(Boolean).join(' · ')}</span>
                  </span>
                  {sent && <span className="text-[11px] font-semibold text-emerald-700">Sent</span>}
                </label>
              </li>
            );
          })}
          {shown.length === 0 && <li className="px-2 py-6 text-center text-sm text-slate-500">No candidates match that.</li>}
        </ul>
        <div className="px-5 py-3 border-t border-slate-200 flex items-center justify-between gap-3">
          <span className="text-xs text-slate-500">They'll see it on their home and in their notifications.</span>
          <button
            onClick={() => who.length && (onSend(who), onClose())}
            disabled={!who.length}
            className="px-4 py-2 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 rounded-lg inline-flex items-center gap-1.5 shrink-0"
          >
            <Send className="w-4 h-4" />
            Send{who.length ? ` to ${who.length}` : ''}
          </button>
        </div>
      </div>
    </div>
  );
};
