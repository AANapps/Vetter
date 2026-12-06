// make.com-style pieces shared by the automation and agent builders (user, 2026-12-06): an app's round module with its
// number, the app → module picker, and the filter editor for a route (label + condition rows, AND/OR).
import React, { useMemo, useState } from 'react';
import { ArrowLeft, Plus, Search, Trash2, X } from 'lucide-react';
import { APPS, CATEGORIES, NO_VALUE, OPERATORS, appById, emptyRule, moduleOf, type AppDef, type AppModule, type Filter, type ModuleKind, type Operator } from '../../lib/appCatalog';
import { ghostBtn, primaryBtn } from './EntityForms';

export const inp = 'w-full h-9 px-2.5 rounded-md bg-white border border-slate-300 text-[13px] text-slate-900 placeholder:text-slate-400 outline-none focus:border-indigo-500';

// An app's mark in a coloured circle
export function AppMark({ app, size = 56 }: { app?: AppDef; size?: number }) {
  return (
    <span className="rounded-full grid place-items-center text-white font-bold shadow-sm select-none" style={{ width: size, height: size, background: app?.color ?? '#94a3b8', fontSize: Math.round(size * (app && app.mark.length > 1 ? 0.3 : 0.38)) }}>
      {app?.mark ?? '?'}
    </span>
  );
}

// A module on the canvas: the app's circle, its number, the app's name and what the module does under it
export function ModuleCircle({ appId, moduleId, name, num, selected, empty, title, sub, onClick, size = 64 }: { appId?: string; moduleId?: string; name: string; num?: number; selected?: boolean; empty?: string; title?: string; sub?: string; onClick?: () => void; size?: number }) {
  const app = appById(appId);
  const mod = moduleOf(appId, moduleId);
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <button type="button" onClick={onClick} aria-label={`${app?.name ?? 'Choose an app'}: ${name}`} className={`rounded-full transition ${selected ? 'ring-4 ring-indigo-300' : 'hover:ring-4 hover:ring-slate-200'}`}>
        {app ? (
          <AppMark app={app} size={size} />
        ) : (
          <span className="rounded-full grid place-items-center border-2 border-dashed border-slate-400 bg-white text-slate-400" style={{ width: size, height: size }}>
            <Plus className="w-6 h-6" />
          </span>
        )}
      </button>
      {num !== undefined && app && <span className="absolute -top-1 -right-1 min-w-5 h-5 px-1 rounded-full grid place-items-center bg-white border border-slate-300 text-[10.5px] font-semibold text-slate-700">{num}</span>}
      <div className="absolute left-1/2 top-full mt-1.5 w-40 -translate-x-1/2 text-center pointer-events-none">
        <div className="text-[12.5px] font-semibold leading-tight text-slate-900 truncate">{title ?? app?.name ?? empty ?? 'Choose an app'}</div>
        <div className="mt-0.5 text-[11px] leading-tight text-slate-500 line-clamp-2">{sub ?? (mod && name === mod.label ? mod.label : name) ?? ''}</div>
      </div>
    </div>
  );
}

const KIND_TITLE: Record<ModuleKind, string> = { trigger: 'Triggers', action: 'Actions', search: 'Searches' };

// Pick an app, then one of its modules. `kinds` limits what can be picked (a trigger slot only takes triggers)
export function AppPicker({ kinds, startApp, hide, title, onPick, onClose }: { kinds: ModuleKind[]; startApp?: string; hide?: string[]; title?: string; onPick: (app: AppDef, mod: AppModule) => void; onClose: () => void }) {
  const [q, setQ] = useState('');
  const [appId, setAppId] = useState<string | undefined>(startApp);
  const app = appById(appId);
  const apps = useMemo(() => {
    const n = q.trim().toLowerCase();
    return APPS.filter((a) => !hide?.includes(a.id) && a.modules.some((m) => kinds.includes(m.kind)) && (!n || a.name.toLowerCase().includes(n) || a.aliases?.some((x) => x.toLowerCase().includes(n)) || a.modules.some((m) => m.label.toLowerCase().includes(n))));
  }, [q, kinds, hide]);
  return (
    <div className="fixed inset-0 z-[70] grid place-items-center bg-slate-900/25 p-4" onMouseDown={onClose}>
      <div className="w-full max-w-lg max-h-[80vh] flex flex-col rounded-xl border border-slate-200 bg-white shadow-xl" onMouseDown={(e) => e.stopPropagation()}>
        <div className="shrink-0 flex items-center gap-2 px-3 h-12 border-b border-slate-200">
          {app && !startApp && (
            <button onClick={() => setAppId(undefined)} aria-label="All apps" className="p-1 rounded text-slate-500 hover:text-slate-900">
              <ArrowLeft className="w-4 h-4" />
            </button>
          )}
          <span className="flex-1 text-[13.5px] font-semibold text-slate-900">{app ? app.name : title ?? (kinds.includes('trigger') && kinds.length === 1 ? 'What starts it?' : 'Add a module')}</span>
          <button onClick={onClose} aria-label="Close" className="p-1 rounded text-slate-400 hover:text-slate-800">
            <X className="w-4 h-4" />
          </button>
        </div>
        {!app ? (
          <>
            <div className="shrink-0 p-3 pb-1">
              <label className="relative block">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                <input autoFocus className={`${inp} pl-8`} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search apps, e.g. Outlook, monday.com, Excel" />
              </label>
            </div>
            <div className="flex-1 overflow-y-auto p-3 pt-1 space-y-3">
              {CATEGORIES.map((c) => {
                const list = apps.filter((a) => a.category === c);
                if (!list.length) return null;
                return (
                  <div key={c}>
                    <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">{c}</div>
                    <div className="grid grid-cols-4 gap-1.5">
                      {list.map((a) => (
                        <button key={a.id} type="button" onClick={() => setAppId(a.id)} className="flex flex-col items-center gap-1.5 rounded-lg p-2 hover:bg-slate-50">
                          <AppMark app={a} size={40} />
                          <span className="text-[11.5px] text-center leading-tight text-slate-700">{a.name}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
              {!apps.length && <p className="py-6 text-center text-[12.5px] text-slate-500">No app called that yet. Try Webhooks to connect any other system.</p>}
            </div>
          </>
        ) : (
          <div className="flex-1 overflow-y-auto p-2">
            {(['trigger', 'action', 'search'] as ModuleKind[])
              .filter((k) => kinds.includes(k))
              .map((k) => {
                const mods = app.modules.filter((m) => m.kind === k);
                if (!mods.length) return null;
                return (
                  <div key={k} className="mb-2">
                    <div className="px-2 py-1 text-[11px] font-semibold uppercase tracking-wide text-slate-400">{KIND_TITLE[k]}</div>
                    {mods.map((m) => (
                      <button key={m.id} type="button" onClick={() => onPick(app, m)} className="w-full flex items-center gap-3 rounded-lg px-2 py-2 text-left hover:bg-slate-50">
                        <AppMark app={app} size={32} />
                        <span className="min-w-0">
                          <span className="block text-[13px] font-medium text-slate-900">{m.label}</span>
                          {m.hint && <span className="block text-[11.5px] text-slate-500">{m.hint}</span>}
                        </span>
                      </button>
                    ))}
                  </div>
                );
              })}
          </div>
        )}
      </div>
    </div>
  );
}

// Data from earlier modules, to click into a field (make.com's mapping panel)
export interface DataSource {
  num: number;
  app?: AppDef;
  label: string;
  outputs: string[];
}

export function DataChips({ sources, onPick }: { sources: DataSource[]; onPick: (token: string) => void }) {
  const usable = sources.filter((s) => s.outputs.length);
  if (!usable.length) return null;
  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50 p-2">
      <div className="mb-1.5 text-[11px] font-medium text-slate-600">Data from earlier modules: click to put it in the box you're in</div>
      <div className="space-y-1.5">
        {usable.map((s) => (
          <div key={s.num}>
            <div className="text-[10.5px] text-slate-500">
              {s.num}. {s.app?.name ?? ''} · {s.label}
            </div>
            <div className="mt-0.5 flex flex-wrap gap-1">
              {s.outputs.map((o) => (
                <button key={o} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => onPick(`{{${s.num}.${o}}}`)} className="h-6 px-2 rounded-full text-[11px] font-medium text-white" style={{ background: s.app?.color ?? '#64748b' }}>
                  {o}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// Put text at the cursor of the field last typed in
export function useInsertAtCursor() {
  const [target, setTarget] = useState<{ el: HTMLInputElement | HTMLTextAreaElement; set: (v: string) => void } | null>(null);
  const focus = (set: (v: string) => void) => ({ onFocus: (e: React.FocusEvent<HTMLInputElement | HTMLTextAreaElement>) => setTarget({ el: e.currentTarget, set }) });
  const insert = (token: string) => {
    if (!target) return;
    const { el, set } = target;
    const at = el.selectionStart ?? el.value.length;
    const end = el.selectionEnd ?? at;
    set(el.value.slice(0, at) + token + el.value.slice(end));
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(at + token.length, at + token.length);
    });
  };
  return { focus, insert, ready: !!target };
}

// The filter on a route: a label, then condition rows (AND), in groups (OR)
export function FilterDialog({ start, canFallback, sources, onSave, onClose }: { start?: Filter; canFallback: boolean; sources: DataSource[]; onSave: (f: Filter | undefined) => void; onClose: () => void }) {
  const [f, setF] = useState<Filter>(start ?? { label: '', groups: [[emptyRule()]] });
  const { focus, insert } = useInsertAtCursor();
  const setRule = (g: number, r: number, patch: Partial<Filter['groups'][number][number]>) => setF((x) => ({ ...x, groups: x.groups.map((grp, i) => (i === g ? grp.map((rule, j) => (j === r ? { ...rule, ...patch } : rule)) : grp)) }));
  const removeRule = (g: number, r: number) => setF((x) => ({ ...x, groups: x.groups.map((grp, i) => (i === g ? grp.filter((_, j) => j !== r) : grp)).filter((grp) => grp.length) }));
  return (
    <div className="fixed inset-0 z-[70] grid place-items-center bg-slate-900/25 p-4" onMouseDown={onClose}>
      <div className="w-full max-w-xl max-h-[85vh] flex flex-col rounded-xl border border-slate-200 bg-white shadow-xl" onMouseDown={(e) => e.stopPropagation()}>
        <div className="shrink-0 flex items-center px-4 h-12 border-b border-slate-200">
          <span className="flex-1 text-[13.5px] font-semibold text-slate-900">Set up a filter</span>
          <button onClick={onClose} aria-label="Close" className="p-1 rounded text-slate-400 hover:text-slate-800">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          <div>
            <div className="mb-1 text-[11.5px] font-medium text-slate-600">Label</div>
            <input autoFocus className={inp} value={f.label} onChange={(e) => setF({ ...f, label: e.target.value })} placeholder="e.g. New corporate client" />
          </div>
          {canFallback && (
            <label className="flex items-start gap-2 text-[12.5px] text-slate-700">
              <input type="checkbox" className="mt-0.5" checked={!!f.fallback} onChange={(e) => setF({ ...f, fallback: e.target.checked })} />
              <span>
                Fallback route
                <span className="block text-[11.5px] text-slate-500">Taken when no other route's filter matches.</span>
              </span>
            </label>
          )}
          {!f.fallback && (
            <div className="space-y-2">
              <div className="text-[11.5px] font-medium text-slate-600">Condition</div>
              {f.groups.map((grp, g) => (
                <div key={g}>
                  {g > 0 && <div className="my-2 text-center text-[11px] font-semibold text-orange-700">OR</div>}
                  <div className="rounded-lg border border-slate-200 p-2 space-y-2">
                    {grp.map((r, i) => (
                      <div key={i}>
                        {i > 0 && <div className="mb-2 text-[11px] font-semibold text-slate-500">AND</div>}
                        <div className="grid grid-cols-[1fr_9.5rem] gap-1.5">
                          <input className={inp} value={r.field} {...focus((v) => setRule(g, i, { field: v }))} onChange={(e) => setRule(g, i, { field: e.target.value })} placeholder="Value to check, e.g. {{1.Status}}" />
                          <select className={inp} value={r.op} onChange={(e) => setRule(g, i, { op: e.target.value as Operator })}>
                            {OPERATORS.map((o) => (
                              <option key={o} value={o}>
                                {o}
                              </option>
                            ))}
                          </select>
                          {!NO_VALUE.includes(r.op) && <input className={inp} value={r.value} {...focus((v) => setRule(g, i, { value: v }))} onChange={(e) => setRule(g, i, { value: e.target.value })} placeholder="e.g. Won, or 500" />}
                          <button type="button" onClick={() => removeRule(g, i)} className="justify-self-start inline-flex items-center gap-1 text-[11.5px] text-slate-500 hover:text-rose-700">
                            <Trash2 className="w-3 h-3" /> Remove
                          </button>
                        </div>
                      </div>
                    ))}
                    <button type="button" className="inline-flex items-center gap-1 text-[12px] font-medium text-indigo-700" onClick={() => setF((x) => ({ ...x, groups: x.groups.map((grp, i) => (i === g ? [...grp, emptyRule()] : grp)) }))}>
                      <Plus className="w-3.5 h-3.5" /> Add AND rule
                    </button>
                  </div>
                </div>
              ))}
              <button type="button" className="inline-flex items-center gap-1 text-[12px] font-medium text-orange-700" onClick={() => setF((x) => ({ ...x, groups: [...x.groups, [emptyRule()]] }))}>
                <Plus className="w-3.5 h-3.5" /> Add OR rule
              </button>
              <DataChips sources={sources} onPick={insert} />
            </div>
          )}
        </div>
        <div className="shrink-0 flex items-center gap-2 px-4 h-14 border-t border-slate-200">
          {start && (
            <button className={`${ghostBtn} inline-flex items-center gap-1.5`} onClick={() => onSave(undefined)}>
              <Trash2 className="w-3.5 h-3.5" /> Delete filter
            </button>
          )}
          <span className="flex-1" />
          <button className={ghostBtn} onClick={onClose}>
            Cancel
          </button>
          <button className={primaryBtn} onClick={() => onSave({ ...f, groups: f.groups.map((g) => g.filter((r) => r.field.trim())).filter((g) => g.length) })}>
            OK
          </button>
        </div>
      </div>
    </div>
  );
}
