// The simple agent builder (user, 2026-12-05: "simple like make.com"): what starts it → the agent → the apps it uses
// (each with "reads" or "reads & changes" on its arrow) and who it hands over to, as round named nodes. Click a node to
// change it; + adds an app. Save puts it on the Company Map (src/lib/agentBuilder.ts).
import React, { useMemo, useState } from 'react';
import { ArrowLeft, Check, FlaskConical, Loader2, Map as MapIcon, Plus, Settings2, Trash2, X } from 'lucide-react';
import type { CompanyModel } from '../../lib/companyModel';
import { KNOWN_TOOLS } from '../../lib/flowHealth';
import { SYSTEM_KINDS } from '../../lib/fitToMap';
import { appKey, type AgentDraft } from '../../lib/agentBuilder';
import { Circle } from './FlowBuilder';
import { ghostBtn, primaryBtn } from './EntityForms';

const inp = 'w-full h-9 px-2.5 rounded-md bg-white border border-slate-300 text-[13px] text-slate-900 placeholder:text-slate-400 outline-none focus:border-indigo-500';

const Line = ({ label, onClick }: { label?: string; onClick?: () => void }) => (
  <div className="relative w-36 shrink-0 h-14 flex items-center">
    <div className="relative w-full h-[2px] bg-slate-300">
      <span className="absolute -right-0.5 top-1/2 -translate-y-1/2 border-y-[5px] border-y-transparent border-l-[7px] border-l-slate-300" />
    </div>
    {label && (
      <div className="absolute left-0 right-0 -top-1.5 flex justify-center">
        <button type="button" disabled={!onClick} onClick={onClick} title={onClick ? 'Click to change' : undefined} className="h-6 px-2 rounded-full border border-slate-300 bg-white text-[11px] text-slate-600 hover:border-slate-500">
          {label}
        </button>
      </div>
    )}
  </div>
);

function Row({ i, n, children }: { i: number; n: number; children: React.ReactNode }) {
  return (
    <div className="relative flex items-center py-8">
      {n > 1 && <span className={`absolute left-0 w-[2px] bg-slate-300 ${i === 0 ? 'top-1/2 bottom-0' : i === n - 1 ? 'top-0 bottom-1/2' : 'top-0 bottom-0'}`} />}
      {children}
    </div>
  );
}

type Sel = 'trigger' | 'agent' | 'handover' | { app: string } | null;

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
  const [d, setD] = useState<AgentDraft>(start);
  const [sel, setSel] = useState<Sel>(isNew ? 'agent' : null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [deleting, setDeleting] = useState(false);
  const dirty = JSON.stringify(d) !== JSON.stringify(start);
  const tools = useMemo(() => [...new Set([...model.nodes.filter((n) => SYSTEM_KINDS.has(n.kind)).map((n) => n.name), ...KNOWN_TOOLS])], [model]);
  const people = useMemo(() => model.nodes.filter((n) => n.kind === 'employee' || n.kind === 'role'), [model]);
  const handoverName = people.find((p) => p.id === d.handover)?.name;
  const rows = d.apps.length + 1 + (canEdit ? 1 : 0);
  const isSel = (s: Sel) => JSON.stringify(s) === JSON.stringify(sel);
  const addApp = () => {
    const key = appKey();
    setD({ ...d, apps: [...d.apps, { key, name: '', access: 'read' }] });
    setSel({ app: key });
  };
  const setApp = (key: string, patch: Partial<AgentDraft['apps'][number]>) => setD((x) => ({ ...x, apps: x.apps.map((a) => (a.key === key ? { ...a, ...patch } : a)) }));
  const save = async () => {
    setSaving(true);
    setError('');
    try {
      await onSave(d);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  };
  const selApp = sel && typeof sel === 'object' ? d.apps.find((a) => a.key === sel.app) : undefined;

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
        <div className="flex-1 min-w-0 overflow-auto bg-slate-50 [background-image:radial-gradient(#cbd5e1_1px,transparent_1px)] [background-size:18px_18px]" onClick={(e) => e.target === e.currentTarget && setSel(null)}>
          {note && <div className="m-4 max-w-2xl rounded-lg border border-slate-200 bg-white px-3 py-2 text-[12.5px] text-slate-700">{note}</div>}
          <div className="inline-flex items-center p-12 pb-24">
            <Circle type="trigger" name={d.trigger || 'When it starts'} sub="Trigger" selected={isSel('trigger')} onClick={() => setSel('trigger')} />
            <Line />
            <Circle type="agent" name={d.name} sub={d.does ? `${d.does.slice(0, 40)}${d.does.length > 40 ? '…' : ''}` : 'AI agent'} selected={isSel('agent')} onClick={() => setSel('agent')} size="w-16 h-16" />
            <div className="w-12 shrink-0 h-[2px] bg-slate-200" />
            <div className="flex flex-col">
              {d.apps.map((a, i) => (
                <Row key={a.key} i={i} n={rows}>
                  <Line label={a.access === 'write' ? 'reads & changes' : 'reads'} onClick={canEdit ? () => setApp(a.key, { access: a.access === 'write' ? 'read' : 'write' }) : undefined} />
                  <Circle type="app" name={a.name || 'Choose an app'} sub="App" selected={isSel({ app: a.key })} onClick={() => setSel({ app: a.key })} />
                </Row>
              ))}
              {canEdit && (
                <Row i={d.apps.length} n={rows}>
                  <div className="w-36 shrink-0 h-[2px] border-t-2 border-dashed border-slate-300" />
                  <button type="button" onClick={addApp} className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full border-2 border-dashed border-slate-300 bg-white text-[12px] text-slate-500 hover:border-indigo-400 hover:text-indigo-700">
                    <Plus className="w-3.5 h-3.5" /> Add app
                  </button>
                </Row>
              )}
              <Row i={rows - 1} n={rows}>
                <Line label="hands over to" />
                <Circle type="person" name={handoverName ?? 'Nobody yet'} sub="When it can’t or mustn’t act" selected={isSel('handover')} onClick={() => setSel('handover')} />
              </Row>
            </div>
          </div>
          {!sel && <p className="px-12 -mt-16 text-[12px] text-slate-400">Click a circle to change it. Click “reads” on an arrow to let the agent change things in that app.</p>}
        </div>

        {sel && (
          <aside className="w-80 shrink-0 border-l border-slate-200 bg-white overflow-y-auto p-4 space-y-4">
            <div className="flex items-center">
              <span className="flex-1 text-[13px] font-semibold text-slate-900">{sel === 'trigger' ? 'What starts it' : sel === 'agent' ? 'The agent' : sel === 'handover' ? 'Hands over to' : 'App'}</span>
              <button onClick={() => setSel(null)} aria-label="Close" className="p-1 rounded text-slate-400 hover:text-slate-800">
                <X className="w-4 h-4" />
              </button>
            </div>
            {sel === 'trigger' && (
              <input autoFocus className={inp} disabled={!canEdit} value={d.trigger} onChange={(e) => setD({ ...d, trigger: e.target.value })} placeholder="e.g. A new support email arrives, or Every day at 9:00" />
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
              <select className={inp} disabled={!canEdit} value={d.handover ?? ''} onChange={(e) => setD({ ...d, handover: e.target.value || undefined })}>
                <option value="">Nobody</option>
                {people.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            )}
            {selApp && (
              <>
                <input autoFocus className={inp} list="agent-tools" disabled={!canEdit} value={selApp.name} onChange={(e) => setApp(selApp.key, { name: e.target.value })} placeholder="e.g. Gmail, Zendesk, Excel" />
                <datalist id="agent-tools">
                  {tools.map((t) => (
                    <option key={t} value={t} />
                  ))}
                </datalist>
                <div className="grid grid-cols-2 gap-1.5">
                  {(['read', 'write'] as const).map((a) => (
                    <button key={a} type="button" disabled={!canEdit} onClick={() => setApp(selApp.key, { access: a })} className={`h-8 rounded-md border text-[12px] ${selApp.access === a ? 'border-indigo-400 bg-indigo-50 text-indigo-800' : 'border-slate-200 text-slate-600'}`}>
                      {a === 'read' ? 'Only reads' : 'Reads & changes'}
                    </button>
                  ))}
                </div>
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
    </div>
  );
}
