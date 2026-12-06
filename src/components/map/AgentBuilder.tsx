// The agent builder, like make.com (user, 2026-12-06: same style as automations): a trigger module picked from the
// apps → the AI agent → each app it uses as a module, where you tick what it may do there (reads or changes follow
// from that), and who it hands over to. Click a module to set it up; + Add app opens the app picker. Save puts it on
// the Company Map (src/lib/agentBuilder.ts).
import React, { useState } from 'react';
import { ArrowLeft, Check, FlaskConical, Loader2, Map as MapIcon, Plus, Settings2, Trash2, X } from 'lucide-react';
import type { CompanyModel } from '../../lib/companyModel';
import { accessOf, appKey, triggerText, type AgentApp, type AgentDraft } from '../../lib/agentBuilder';
import { appById, appForTool, moduleOf, type ModuleKind } from '../../lib/appCatalog';
import { AppMark, AppPicker, ModuleCircle, inp } from './AppModules';
import { ghostBtn, primaryBtn } from './EntityForms';

const Line = ({ label }: { label?: string }) => (
  <div className="relative w-36 shrink-0 h-16 flex items-center">
    <div className="relative w-full h-[2px] bg-slate-300">
      <span className="absolute -right-0.5 top-1/2 -translate-y-1/2 border-y-[5px] border-y-transparent border-l-[7px] border-l-slate-300" />
    </div>
    {label && (
      <div className="absolute left-0 right-0 top-1 flex justify-center">
        <span className="h-6 px-2 rounded-full border border-slate-300 bg-white text-[11px] leading-6 text-slate-600">{label}</span>
      </div>
    )}
  </div>
);

function Row({ i, n, children }: { i: number; n: number; children: React.ReactNode }) {
  return (
    <div className="relative flex items-center py-9">
      {n > 1 && <span className={`absolute left-0 w-[2px] bg-slate-300 ${i === 0 ? 'top-1/2 bottom-0' : i === n - 1 ? 'top-0 bottom-1/2' : 'top-0 bottom-0'}`} />}
      {children}
    </div>
  );
}

type Sel = 'trigger' | 'agent' | 'handover' | { app: string } | null;
const BUILT_IN = ['schedule', 'flow', 'ai', 'team'];

interface Props {
  model: CompanyModel;
  start: AgentDraft;
  isNew: boolean;
  canEdit: boolean;
  note?: string;
  approval?: string;
  onSave: (d: AgentDraft) => Promise<void>;
  onClose: () => void;
  onDelete?: () => Promise<void>;
  onTest?: () => void;
  onMore?: () => void;
  onShowOnMap?: () => void;
}

export function AgentBuilder({ model, start, isNew, canEdit, note, approval, onSave, onClose, onDelete, onTest, onMore, onShowOnMap }: Props) {
  // Apps saved before the catalog get matched to it
  const [base] = useState<AgentDraft>(() => ({ ...start, apps: start.apps.map((a) => (a.app ? a : { ...a, app: appForTool(a.name)?.id })) }));
  const [d, setD] = useState<AgentDraft>(base);
  const [sel, setSel] = useState<Sel>(isNew ? 'agent' : null);
  const [picker, setPicker] = useState<{ kinds: ModuleKind[]; app?: string; for: 'trigger' | 'add' | { app: string } } | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [deleting, setDeleting] = useState(false);
  const dirty = JSON.stringify(d) !== JSON.stringify(base);
  const people = model.nodes.filter((n) => n.kind === 'employee' || n.kind === 'role');
  const handoverName = people.find((p) => p.id === d.handover)?.name;
  const rows = d.apps.length + 1 + (canEdit ? 1 : 0);
  const isSel = (s: Sel) => JSON.stringify(s) === JSON.stringify(sel);
  const setApp = (key: string, patch: Partial<AgentApp>) => setD((x) => ({ ...x, apps: x.apps.map((a) => (a.key === key ? { ...a, ...patch } : a)) }));
  const save = async () => {
    setSaving(true);
    setError('');
    try {
      await onSave({ ...d, trigger: triggerText(d), apps: d.apps.map((a) => ({ ...a, access: accessOf(a) })) });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  };
  const selApp = sel && typeof sel === 'object' ? d.apps.find((a) => a.key === sel.app) : undefined;
  const trigMod = moduleOf(d.triggerApp, d.triggerModule);
  const mayLabel = (a: AgentApp) => (a.app && a.actions ? (a.actions.length ? (accessOf(a) === 'write' ? 'reads & changes' : 'reads') : 'nothing ticked') : a.access === 'write' ? 'reads & changes' : 'reads');

  return (
    <div className="fixed inset-0 z-[60] flex flex-col bg-white text-slate-800" role="dialog" aria-label="Agent builder">
      <div className="shrink-0 h-14 px-3 flex items-center gap-3 border-b border-slate-200">
        <button className="p-2 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100" onClick={() => (!dirty || confirm('Close without saving your changes?')) && onClose()} aria-label="Back to agents">
          <ArrowLeft className="w-4 h-4" />
        </button>
        <input value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} disabled={!canEdit} aria-label="Agent name" className="min-w-0 flex-1 max-w-md h-9 px-2 rounded-md border border-transparent hover:border-slate-200 focus:border-indigo-400 outline-none text-[16px] font-semibold text-slate-900" />
        {approval && <span className="text-[11px] rounded px-1.5 py-px bg-slate-100 text-slate-600">{approval}</span>}
        {dirty && <span className="text-[11.5px] text-amber-700">Unsaved changes</span>}
        <div className="ml-auto flex items-center gap-2">
          {error && <span className="text-[12px] text-rose-700 max-w-xs truncate" title={error}>{error}</span>}
          {onShowOnMap && (
            <button className={`${ghostBtn} inline-flex items-center gap-1.5`} onClick={onShowOnMap}>
              <MapIcon className="w-3.5 h-3.5" /> On the map
            </button>
          )}
          {onTest && (
            <button className={`${ghostBtn} inline-flex items-center gap-1.5`} onClick={onTest}>
              <FlaskConical className="w-3.5 h-3.5" /> Test
            </button>
          )}
          {onMore && (
            <button className={`${ghostBtn} inline-flex items-center gap-1.5`} onClick={onMore} title="Approval, model and advanced settings">
              <Settings2 className="w-3.5 h-3.5" /> Approve &amp; settings
            </button>
          )}
          {onDelete &&
            canEdit &&
            (deleting ? (
              <span className="inline-flex items-center gap-1.5">
                <button className="h-8 px-3 rounded-md bg-rose-600 hover:bg-rose-700 text-[12.5px] font-semibold text-white" onClick={() => void onDelete()}>
                  Delete it
                </button>
                <button className={ghostBtn} onClick={() => setDeleting(false)}>
                  Keep
                </button>
              </span>
            ) : (
              <button className={`${ghostBtn} inline-flex items-center gap-1.5`} onClick={() => setDeleting(true)}>
                <Trash2 className="w-3.5 h-3.5" /> Delete
              </button>
            ))}
          {canEdit && (
            <button className={`${primaryBtn} inline-flex items-center gap-1.5`} disabled={saving || (!dirty && !isNew)} onClick={() => void save()}>
              {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />} Save
            </button>
          )}
        </div>
      </div>

      <div className="flex-1 min-h-0 flex">
        <div className="flex-1 min-w-0 overflow-auto bg-slate-50 dot-grid" onClick={(e) => e.target === e.currentTarget && setSel(null)}>
          {note && <div className="m-4 max-w-2xl rounded-lg border border-slate-200 bg-white px-3 py-2 text-[12.5px] text-slate-700">{note}</div>}
          <div className="inline-flex items-center p-12 pb-24">
            <ModuleCircle
              appId={d.triggerApp}
              moduleId={d.triggerModule}
              name={trigMod?.label ?? d.trigger}
              num={1}
              empty="Choose a trigger"
              sub={trigMod ? undefined : d.trigger || 'What starts it'}
              selected={isSel('trigger')}
              onClick={() => (canEdit && !trigMod && !d.trigger ? setPicker({ kinds: ['trigger'], for: 'trigger' }) : setSel('trigger'))}
            />
            <Line />
            <ModuleCircle appId="ai" name={d.name} title={d.name || 'AI agent'} sub={d.does ? `${d.does.slice(0, 40)}${d.does.length > 40 ? '…' : ''}` : 'AI agent'} selected={isSel('agent')} onClick={() => setSel('agent')} size={72} />
            <div className="w-12 shrink-0 h-[2px] bg-slate-200" />
            <div className="flex flex-col">
              {d.apps.map((a, i) => (
                <Row key={a.key} i={i} n={rows}>
                  <Line label={mayLabel(a)} />
                  <ModuleCircle appId={a.app} name={a.name} sub={a.app ? `${a.actions?.length ?? 0} module${a.actions?.length === 1 ? '' : 's'} allowed` : a.name || 'Choose an app'} selected={isSel({ app: a.key })} onClick={() => setSel({ app: a.key })} />
                </Row>
              ))}
              {canEdit && (
                <Row i={d.apps.length} n={rows}>
                  <div className="w-36 shrink-0 h-[2px] border-t-2 border-dashed border-slate-300" />
                  <button type="button" onClick={() => setPicker({ kinds: ['action', 'search'], for: 'add' })} className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full border-2 border-dashed border-slate-300 bg-white text-[12px] text-slate-500 hover:border-indigo-400 hover:text-indigo-700">
                    <Plus className="w-3.5 h-3.5" /> Add an app
                  </button>
                </Row>
              )}
              <Row i={rows - 1} n={rows}>
                <Line label="hands over to" />
                <ModuleCircle appId="team" name={handoverName ?? 'Nobody yet'} title="Hands over to" sub={handoverName ?? 'Nobody yet'} selected={isSel('handover')} onClick={() => setSel('handover')} />
              </Row>
            </div>
          </div>
          {!sel && <p className="px-12 -mt-16 text-[12px] text-slate-400">Click a module to set it up. In each app, tick what the agent may do there.</p>}
        </div>

        {sel && (
          <aside className="w-96 shrink-0 border-l border-slate-200 bg-white overflow-y-auto p-4 space-y-4">
            <div className="flex items-center gap-2.5">
              <AppMark app={appById(sel === 'trigger' ? d.triggerApp : sel === 'agent' ? 'ai' : sel === 'handover' ? 'team' : selApp?.app)} size={36} />
              <span className="flex-1 text-[13.5px] font-semibold text-slate-900">{sel === 'trigger' ? 'What starts it' : sel === 'agent' ? 'The agent' : sel === 'handover' ? 'Hands over to' : (appById(selApp?.app)?.name ?? selApp?.name ?? 'App')}</span>
              <button onClick={() => setSel(null)} aria-label="Close" className="p-1 rounded text-slate-400 hover:text-slate-800">
                <X className="w-4 h-4" />
              </button>
            </div>

            {sel === 'trigger' && (
              <>
                <div className="text-[12.5px] text-slate-700">{trigMod ? `${appById(d.triggerApp)!.name}: ${trigMod.label}` : d.trigger || 'No trigger yet'}</div>
                {canEdit && (
                  <button className="text-[12px] font-medium text-indigo-700 hover:underline" onClick={() => setPicker({ kinds: ['trigger'], for: 'trigger' })}>
                    {trigMod || d.trigger ? 'Change the trigger' : 'Choose a trigger'}
                  </button>
                )}
                {trigMod?.fields.map((f) => (
                  <div key={f.key}>
                    <div className="mb-1 text-[11.5px] font-medium text-slate-600">{f.label}</div>
                    {f.kind === 'select' ? (
                      <select className={inp} disabled={!canEdit} value={d.triggerValues?.[f.key] ?? f.options?.[0] ?? ''} onChange={(e) => setD({ ...d, triggerValues: { ...d.triggerValues, [f.key]: e.target.value } })}>
                        {f.options?.map((o) => (
                          <option key={o} value={o}>
                            {o || '(any)'}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input className={inp} disabled={!canEdit} value={d.triggerValues?.[f.key] ?? ''} onChange={(e) => setD({ ...d, triggerValues: { ...d.triggerValues, [f.key]: e.target.value } })} placeholder={f.placeholder} />
                    )}
                  </div>
                ))}
              </>
            )}

            {sel === 'agent' && (
              <>
                <div>
                  <div className="mb-1 text-[11.5px] font-medium text-slate-600">Name</div>
                  <input autoFocus className={inp} disabled={!canEdit} value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} />
                </div>
                <div>
                  <div className="mb-1 text-[11.5px] font-medium text-slate-600">What it does</div>
                  <textarea rows={7} className={`${inp} h-auto py-2`} disabled={!canEdit} value={d.does} onChange={(e) => setD({ ...d, does: e.target.value })} placeholder="e.g. Reads new support emails, tags them billing or technical and opens a ticket. Anything unclear goes to the support lead." />
                </div>
              </>
            )}

            {sel === 'handover' && (
              <div>
                <div className="mb-1 text-[11.5px] font-medium text-slate-600">When it can’t or mustn’t act, it hands over to</div>
                <select className={inp} disabled={!canEdit} value={d.handover ?? ''} onChange={(e) => setD({ ...d, handover: e.target.value || undefined })}>
                  <option value="">Nobody</option>
                  {people.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {selApp && (
              <>
                {appById(selApp.app) ? (
                  <div>
                    <div className="mb-1.5 text-[11.5px] font-medium text-slate-600">What it may do in {appById(selApp.app)!.name}</div>
                    {(['search', 'action'] as const).map((k) => {
                      const mods = appById(selApp.app)!.modules.filter((m) => m.kind === k);
                      if (!mods.length) return null;
                      return (
                        <div key={k} className="mb-2">
                          <div className="text-[10.5px] font-semibold uppercase tracking-wide text-slate-400">{k === 'search' ? 'Look things up' : 'Change things'}</div>
                          {mods.map((m) => {
                            const on = selApp.actions?.includes(m.id) ?? false;
                            return (
                              <label key={m.id} className="flex items-center gap-2 py-1 text-[12.5px] text-slate-800">
                                <input type="checkbox" disabled={!canEdit} checked={on} onChange={() => setApp(selApp.key, { actions: on ? (selApp.actions ?? []).filter((x) => x !== m.id) : [...(selApp.actions ?? []), m.id] })} />
                                {m.label}
                              </label>
                            );
                          })}
                        </div>
                      );
                    })}
                    <p className="text-[11px] text-slate-500">Only look-ups ticked: it can read. Anything under “Change things”: it can change data there.</p>
                  </div>
                ) : (
                  <>
                    <input autoFocus className={inp} disabled={!canEdit} value={selApp.name} onChange={(e) => setApp(selApp.key, { name: e.target.value })} placeholder="e.g. Gmail, Zendesk, Excel" />
                    <div className="grid grid-cols-2 gap-1.5">
                      {(['read', 'write'] as const).map((a) => (
                        <button key={a} type="button" disabled={!canEdit} onClick={() => setApp(selApp.key, { access: a })} className={`h-8 rounded-md border text-[12px] ${selApp.access === a ? 'border-indigo-400 bg-indigo-50 text-indigo-800' : 'border-slate-200 text-slate-600'}`}>
                          {a === 'read' ? 'Only reads' : 'Reads & changes'}
                        </button>
                      ))}
                    </div>
                  </>
                )}
                {canEdit && (
                  <button className="inline-flex items-center gap-1.5 text-[12.5px] text-slate-500 hover:text-rose-700" onClick={() => (setD({ ...d, apps: d.apps.filter((a) => a.key !== selApp.key) }), setSel(null))}>
                    <Trash2 className="w-3.5 h-3.5" /> Remove this app
                  </button>
                )}
              </>
            )}
          </aside>
        )}
      </div>

      {picker && (
        <AppPicker
          kinds={picker.kinds}
          hide={picker.for === 'trigger' ? ['flow', 'ai', 'team'] : BUILT_IN}
          title={picker.for === 'add' ? 'Which app does it use?' : undefined}
          onPick={(app, mod) => {
            if (picker.for === 'trigger') {
              setD((x) => ({ ...x, triggerApp: app.id, triggerModule: mod.id, triggerValues: {}, trigger: `${app.name}: ${mod.label}` }));
              setSel('trigger');
            } else {
              const have = d.apps.find((a) => a.app === app.id);
              if (have) {
                setApp(have.key, { actions: [...new Set([...(have.actions ?? []), mod.id])] });
                setSel({ app: have.key });
              } else {
                const key = appKey();
                setD((x) => ({ ...x, apps: [...x.apps, { key, name: app.name, app: app.id, actions: [mod.id], access: mod.kind === 'action' ? 'write' : 'read' }] }));
                setSel({ app: key });
              }
            }
            setPicker(null);
          }}
          onClose={() => setPicker(null)}
        />
      )}
    </div>
  );
}
