// The Project manager's first-run pop-up (user, 2026-12-02): the company says what it does and ticks what it wants to
// track; Corprax designs the workspaces (server/workspaceSetup.ts) for it to check, then makes them. Ticking alone
// uses ready templates (no AI). Tasks and Clients are always made; skipping makes just those two.
import React, { useState } from 'react';
import { ArrowLeft, Check, Loader2, Lock } from 'lucide-react';
import { AiSpark } from './icons';
import { Project } from '../types';
import { AiMark } from './Brand';
import { aiFetch } from '../lib/aiRequest';
import { ALWAYS, BoardSpec, PICKS, specToProject, templateSpecs, tidySpec } from '../lib/workspaceSetup';

export const WorkspaceSetupDialog: React.FC<{ businessId: string; companyName?: string; onCreate: (boards: Project[]) => void }> = ({ businessId, companyName, onCreate }) => {
  const [text, setText] = useState('');
  const [picks, setPicks] = useState<string[]>(ALWAYS);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  // The design to check: from the AI or the templates
  const [design, setDesign] = useState<{ reply?: string; boards: BoardSpec[]; keep: boolean[] } | null>(null);

  const toggle = (p: string) => !ALWAYS.includes(p) && setPicks((x) => (x.includes(p) ? x.filter((y) => y !== p) : [...x, p]));
  const make = (boards: BoardSpec[]) => onCreate(boards.map((b) => specToProject(b, businessId)));

  const designIt = async () => {
    if (!text.trim()) {
      const boards = templateSpecs(picks);
      return setDesign({ boards, keep: boards.map(() => true) });
    }
    setBusy(true);
    setError('');
    try {
      const res = await aiFetch('/api/workspace-setup', { description: `${companyName ? `${companyName}: ` : ''}${text.trim()}`, picks });
      const body = (await res.json().catch(() => ({}))) as { reply?: string; boards?: Partial<BoardSpec>[]; error?: string };
      const boards = (body.boards ?? []).map(tidySpec).filter((b): b is BoardSpec => !!b);
      if (res.status === 402) setError('Your AI credit has run out. Untick the description to use ready templates, or top up in Hire’s chat.');
      else if (!res.ok || !boards.length) setError(body.error === 'not-configured' ? 'Corprax’s AI isn’t switched on here yet. Clear the description to use ready templates.' : body.error || 'That didn’t work. Try again, or clear the description to use ready templates.');
      else {
        // Tasks and Clients first, whatever the AI did
        const has = (role: BoardSpec['role']) => boards.some((b) => b.role === role);
        const all = [...(has('tasks') ? [] : templateSpecs([]).slice(0, 1)), ...(has('clients') ? [] : templateSpecs([]).slice(1, 2)), ...boards].sort(
          (a, b) => ['tasks', 'clients', 'records'].indexOf(a.role) - ['tasks', 'clients', 'records'].indexOf(b.role)
        );
        setDesign({ reply: body.reply, boards: all, keep: all.map(() => true) });
      }
    } catch {
      setError('Corprax couldn’t be reached. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4">
      <div role="dialog" aria-modal="true" aria-label="Set up your workspaces" className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white shadow-2xl">
        <div className="p-6 border-b border-slate-100 flex items-start gap-3">
          <span className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-600 via-violet-600 to-fuchsia-600 text-white flex items-center justify-center shrink-0">
            <AiMark bare className="w-5 h-5" />
          </span>
          <div>
            <h2 className="text-lg font-bold text-slate-900">{design ? 'Your workspaces' : 'Set up your workspaces'}</h2>
            <p className="text-sm text-slate-500">
              {design ? design.reply || 'Untick any you don’t want, then create them. You can change everything later.' : 'Tell Corprax what your business does and it builds the workspaces you need.'}
            </p>
          </div>
        </div>

        {!design ? (
          <div className="p-6 space-y-5">
            <label className="block space-y-1.5">
              <span className="text-sm font-semibold text-slate-900">What does your business do?</span>
              <textarea
                autoFocus
                value={text}
                onChange={(e) => setText(e.target.value)}
                rows={3}
                placeholder="e.g. We sell office furniture to businesses. We take orders, keep stock in two warehouses and deliver with our own vans."
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </label>
            <div className="space-y-2">
              <span className="text-sm font-semibold text-slate-900">What do you want to keep track of?</span>
              <div className="flex flex-wrap gap-2">
                {PICKS.map((p) => {
                  const on = picks.includes(p);
                  const locked = ALWAYS.includes(p);
                  return (
                    <button
                      key={p}
                      type="button"
                      onClick={() => toggle(p)}
                      aria-pressed={on}
                      disabled={locked}
                      title={locked ? 'Always included' : undefined}
                      className={`h-8 px-3 rounded-full text-sm font-medium border inline-flex items-center gap-1.5 ${
                        on ? 'bg-indigo-600 border-indigo-600 text-white' : 'bg-white border-slate-200 text-slate-700 hover:border-indigo-300'
                      } ${locked ? 'cursor-default' : ''}`}
                    >
                      {locked ? <Lock className="w-3 h-3" /> : on && <Check className="w-3.5 h-3.5" />}
                      {p}
                    </button>
                  );
                })}
              </div>
              <p className="text-xs text-slate-500">Tasks and Clients are always included.</p>
            </div>
            {error && <p className="text-sm text-rose-600">{error}</p>}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <button type="button" onClick={() => make(templateSpecs([]))} className="text-sm text-slate-500 hover:text-slate-900">
                Skip, start with Tasks and Clients
              </button>
              <button
                type="button"
                onClick={designIt}
                disabled={busy}
                className="h-10 px-5 rounded-xl bg-gradient-to-r from-indigo-600 via-violet-600 to-fuchsia-600 hover:opacity-90 text-white text-sm font-semibold inline-flex items-center gap-2 disabled:opacity-60"
              >
                {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <AiSpark plain className="w-4 h-4" />}
                {busy ? 'Designing your workspaces…' : text.trim() ? 'Build my workspaces' : 'Next'}
              </button>
            </div>
          </div>
        ) : (
          <div className="p-6 space-y-3">
            {design.boards.map((b, i) => {
              const locked = b.role === 'tasks' || b.role === 'clients';
              const on = design.keep[i];
              return (
                <label key={i} className={`flex gap-3 p-3 rounded-xl border ${on ? 'border-indigo-200 bg-indigo-50/40' : 'border-slate-200 opacity-60'}`}>
                  <input
                    type="checkbox"
                    checked={on}
                    disabled={locked}
                    onChange={() => setDesign({ ...design, keep: design.keep.map((k, j) => (j === i ? !k : k)) })}
                    className="mt-1 accent-indigo-600"
                  />
                  <span className="flex-1 min-w-0 space-y-1.5">
                    <span className="flex flex-wrap items-baseline gap-x-2">
                      <span className="text-sm font-bold text-slate-900">{b.name}</span>
                      <span className="text-xs text-slate-500">{b.why}</span>
                    </span>
                    <span className="flex flex-wrap gap-1">
                      {[b.itemName, ...(b.showOwner ? ['Owner'] : []), ...(b.showStatus ? ['Status'] : []), ...(b.showDue ? ['Due date'] : []), ...b.columns.map((c) => c.title)].map((c, k) => (
                        <span key={k} className={`px-1.5 py-0.5 rounded text-[11px] ${k === 0 ? 'bg-slate-900 text-white' : 'bg-white border border-slate-200 text-slate-600'}`}>
                          {c}
                        </span>
                      ))}
                    </span>
                    <span className="block text-[11px] text-slate-400">Groups: {b.groups.join(' → ')}</span>
                  </span>
                </label>
              );
            })}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <button type="button" onClick={() => setDesign(null)} className="text-sm text-slate-500 hover:text-slate-900 inline-flex items-center gap-1">
                <ArrowLeft className="w-4 h-4" /> Back
              </button>
              <button
                type="button"
                onClick={() => make(design.boards.filter((_, i) => design.keep[i]))}
                className="h-10 px-5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold"
              >
                Create {design.keep.filter(Boolean).length} workspaces
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
