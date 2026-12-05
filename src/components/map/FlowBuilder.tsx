// The simple automation builder (user, 2026-12-05): like make.com. A trigger, then named steps as round nodes joined by
// arrows; "+" adds a step at the end of a path or between two; an "If" step splits into paths; every arrow can carry a
// condition, edited by clicking it. Click a node to change its name, type, app or who does it. Save puts it all on the
// Company Map (src/lib/flowBuilder.ts).
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Bot, Check, GitBranch, Loader2, Map as MapIcon, Plus, ShieldCheck, Trash2, User, X, Zap, Boxes } from 'lucide-react';
import type { CompanyModel } from '../../lib/companyModel';
import { KNOWN_TOOLS } from '../../lib/flowHealth';
import { SYSTEM_KINDS } from '../../lib/fitToMap';
import { STEP_TYPES, addAfter, insertOn, newStep, nextOf, removeStep, setWhen, trigger, updateNode, type BFlow, type BNode, type StepType } from '../../lib/flowBuilder';
import { ghostBtn, primaryBtn } from './EntityForms';

export const STEP_LOOK: Record<StepType, { icon: React.ComponentType<{ className?: string }>; ring: string; bg: string; text: string; label: string }> = {
  trigger: { icon: Zap, ring: 'ring-emerald-300', bg: 'bg-emerald-500', text: 'text-white', label: 'Trigger' },
  app: { icon: Boxes, ring: 'ring-sky-300', bg: 'bg-sky-500', text: 'text-white', label: 'App action' },
  agent: { icon: Bot, ring: 'ring-violet-300', bg: 'bg-violet-500', text: 'text-white', label: 'AI agent' },
  person: { icon: User, ring: 'ring-slate-300', bg: 'bg-slate-500', text: 'text-white', label: 'Person' },
  approval: { icon: ShieldCheck, ring: 'ring-amber-300', bg: 'bg-amber-500', text: 'text-white', label: 'Approval' },
  if: { icon: GitBranch, ring: 'ring-orange-300', bg: 'bg-orange-500', text: 'text-white', label: 'If / split' },
};

const inp = 'w-full h-9 px-2.5 rounded-md bg-white border border-slate-300 text-[13px] text-slate-900 placeholder:text-slate-400 outline-none focus:border-indigo-500';

// A round node with its name under it
export function Circle({ type, name, sub, selected, onClick, size = 'w-14 h-14' }: { type: StepType; name: string; sub?: string; selected?: boolean; onClick?: () => void; size?: string }) {
  const look = STEP_LOOK[type];
  const Icon = look.icon;
  return (
    <div className={`relative shrink-0 ${size}`}>
      <button
        type="button"
        onClick={onClick}
        aria-label={`${look.label}: ${name}`}
        className={`${size} rounded-full grid place-items-center ${look.bg} ${look.text} shadow-sm transition ${selected ? `ring-4 ${look.ring}` : 'hover:ring-4 hover:ring-slate-200'}`}
      >
        <Icon className="w-6 h-6" />
      </button>
      <div className="absolute left-1/2 top-full mt-1.5 w-36 -translate-x-1/2 text-center pointer-events-none">
        <div className="text-[12px] font-semibold leading-tight text-slate-900 line-clamp-2">{name || 'Untitled'}</div>
        {sub && <div className="mt-0.5 text-[10.5px] text-slate-500 truncate">{sub}</div>}
      </div>
    </div>
  );
}

// An arrow between two nodes, with its condition (click to edit) and a "+" to put a step between
function Arrow({ when, branch, canEdit, onWhen, onInsert }: { when: string; branch?: boolean; canEdit: boolean; onWhen: (w: string) => void; onInsert?: () => void }) {
  const [editing, setEditing] = useState(false);
  const [val, setVal] = useState(when);
  useEffect(() => setVal(when), [when]);
  const done = () => {
    setEditing(false);
    if (val.trim() !== when) onWhen(val.trim());
  };
  return (
    <div className="group relative w-36 shrink-0 h-14 flex items-center">
      <div className="relative w-full h-[2px] bg-slate-300">
        <span className="absolute -right-0.5 top-1/2 -translate-y-1/2 border-y-[5px] border-y-transparent border-l-[7px] border-l-slate-300" />
      </div>
      {/* The condition */}
      <div className="absolute left-0 right-0 -top-1.5 flex justify-center">
        {editing ? (
          <input
            autoFocus
            value={val}
            onChange={(e) => setVal(e.target.value)}
            onBlur={done}
            onKeyDown={(e) => (e.key === 'Enter' ? done() : e.key === 'Escape' ? (setVal(when), setEditing(false)) : undefined)}
            placeholder="e.g. total over £500"
            className="w-36 h-6 px-1.5 rounded border border-orange-400 bg-white text-[11px] text-slate-900 outline-none"
          />
        ) : when ? (
          <button type="button" disabled={!canEdit} onClick={() => setEditing(true)} title={canEdit ? 'Change the condition' : undefined} className="max-w-[8.5rem] truncate h-6 px-2 rounded-full border border-orange-300 bg-orange-50 text-[11px] font-medium text-orange-800 hover:border-orange-500">
            {/^(otherwise|else|yes|no)$/i.test(when) ? when : `If ${when}`}
          </button>
        ) : canEdit ? (
          <button type="button" onClick={() => setEditing(true)} className={`h-6 px-2 rounded-full border border-dashed text-[11px] ${branch ? 'border-orange-300 text-orange-700 bg-white' : 'border-slate-300 text-slate-500 bg-white opacity-0 group-hover:opacity-100 focus:opacity-100'}`}>
            + Condition
          </button>
        ) : null}
      </div>
      {canEdit && onInsert && (
        <button type="button" onClick={onInsert} title="Add a step here" aria-label="Add a step here" className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 mt-5 w-5 h-5 rounded-full grid place-items-center bg-white border border-slate-300 text-slate-500 opacity-0 group-hover:opacity-100 focus:opacity-100 hover:text-indigo-700 hover:border-indigo-400">
          <Plus className="w-3 h-3" />
        </button>
      )}
    </div>
  );
}

// One path of a split, with its part of the line joining the paths
function BranchRow({ i, n, children }: { i: number; n: number; children: React.ReactNode }) {
  return (
    <div className="relative flex items-center py-8">
      {n > 1 && <span className={`absolute left-0 w-[2px] bg-slate-300 ${i === 0 ? 'top-1/2 bottom-0' : i === n - 1 ? 'top-0 bottom-1/2' : 'top-0 bottom-0'}`} />}
      {children}
    </div>
  );
}

// What can be added: a small menu
function Picker({ onPick, onClose }: { onPick: (t: Exclude<StepType, 'trigger'>) => void; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-[70] grid place-items-center bg-slate-900/20" onMouseDown={onClose}>
      <div className="w-80 rounded-xl border border-slate-200 bg-white p-2 shadow-xl" onMouseDown={(e) => e.stopPropagation()}>
        <div className="px-2 py-1.5 text-[12px] font-semibold text-slate-700">Add a step</div>
        {(Object.keys(STEP_TYPES) as Exclude<StepType, 'trigger'>[]).map((t) => {
          const L = STEP_LOOK[t];
          const Icon = L.icon;
          return (
            <button key={t} type="button" onClick={() => onPick(t)} className="w-full flex items-center gap-3 rounded-lg px-2 py-2 text-left hover:bg-slate-50">
              <span className={`w-8 h-8 rounded-full grid place-items-center ${L.bg} text-white`}>
                <Icon className="w-4 h-4" />
              </span>
              <span>
                <span className="block text-[13px] font-medium text-slate-900">{STEP_TYPES[t].label}</span>
                <span className="block text-[11.5px] text-slate-500">{STEP_TYPES[t].hint}</span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

const AddButton = ({ onClick, label = 'Add a step' }: { onClick: () => void; label?: string }) => (
  <button type="button" onClick={onClick} title={label} aria-label={label} className="shrink-0 w-11 h-11 rounded-full grid place-items-center border-2 border-dashed border-slate-300 text-slate-400 hover:border-indigo-400 hover:text-indigo-600 bg-white">
    <Plus className="w-5 h-5" />
  </button>
);

const Stub = () => (
  <div className="w-12 shrink-0 h-[2px] bg-slate-200" />
);

interface Props {
  model: CompanyModel;
  start: BFlow;
  canEdit: boolean;
  isNew: boolean;
  onSave: (flow: BFlow) => Promise<void>;
  onClose: () => void;
  onDelete?: () => Promise<void>;
  onShowOnMap?: () => void;
  note?: string;
}

export function FlowBuilder({ model, start, canEdit, isNew, onSave, onClose, onDelete, onShowOnMap, note }: Props) {
  const [flow, setFlow] = useState<BFlow>(start);
  const [sel, setSel] = useState<string | null>(isNew ? trigger(start).id : null);
  const [picker, setPicker] = useState<{ from: string; to?: string; when?: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [deleting, setDeleting] = useState(false);
  const dirty = useMemo(() => JSON.stringify(flow) !== JSON.stringify(start), [flow, start]);
  const byId = (id: string) => flow.nodes.find((n) => n.id === id);
  const selected = sel ? byId(sel) : undefined;

  const tools = useMemo(() => [...new Set([...model.nodes.filter((n) => SYSTEM_KINDS.has(n.kind)).map((n) => n.name), ...KNOWN_TOOLS])], [model]);
  const people = useMemo(() => model.nodes.filter((n) => n.kind === 'employee' || n.kind === 'role'), [model]);
  const agents = useMemo(() => model.nodes.filter((n) => n.kind === 'agent'), [model]);

  const pick = (t: Exclude<StepType, 'trigger'>) => {
    if (!picker) return;
    const node = newStep(t);
    setFlow((f) => (picker.to ? insertOn(f, picker.from, picker.to, node) : addAfter(f, picker.from, node, picker.when ?? '')));
    setPicker(null);
    setSel(node.id);
  };

  const subOf = (n: BNode) => {
    if (n.type === 'agent') return n.whoName || 'New AI agent';
    if (n.type === 'person' || n.type === 'approval') return [n.whoName, n.tool].filter(Boolean).join(' · ') || STEP_LOOK[n.type].label;
    if (n.type === 'if') return `${nextOf(flow, n.id).length} paths`;
    return n.tool || STEP_LOOK[n.type].label;
  };

  // The flow drawn from the trigger: one row per path, splits stacked
  const draw = (id: string, seen: Set<string>): React.ReactNode => {
    const n = byId(id);
    if (!n) return null;
    if (seen.has(id))
      return (
        <button type="button" onClick={() => setSel(id)} className="shrink-0 h-7 px-2.5 rounded-full border border-slate-300 bg-white text-[11.5px] text-slate-600 hover:border-slate-500">
          ↪ back to “{n.name}”
        </button>
      );
    seen.add(id);
    // "Otherwise" paths last
    const outs = [...nextOf(flow, id)].sort((a, b) => Number(/^(otherwise|else)$/i.test(a.when)) - Number(/^(otherwise|else)$/i.test(b.when)));
    const split = n.type === 'if' || outs.length > 1;
    return (
      <div className="flex items-center">
        <Circle type={n.type} name={n.name} sub={subOf(n)} selected={sel === id} onClick={() => setSel(id)} />
        {!split && outs.length === 0 && canEdit && (
          <>
            <Stub />
            <AddButton onClick={() => setPicker({ from: id })} />
          </>
        )}
        {!split && outs.length === 1 && (
          <>
            <Arrow when={outs[0].when} canEdit={canEdit} onWhen={(w) => setFlow((f) => setWhen(f, id, outs[0].to, w))} onInsert={() => setPicker({ from: id, to: outs[0].to })} />
            {draw(outs[0].to, seen)}
          </>
        )}
        {split && (
          <>
            <Stub />
            <div className="flex flex-col">
              {outs.map((l, i) => (
                <BranchRow key={l.to} i={i} n={outs.length + (canEdit ? 1 : 0)}>
                  <Arrow when={l.when} branch canEdit={canEdit} onWhen={(w) => setFlow((f) => setWhen(f, id, l.to, w))} onInsert={() => setPicker({ from: id, to: l.to })} />
                  {draw(l.to, seen)}
                </BranchRow>
              ))}
              {canEdit && (
                <BranchRow i={outs.length} n={outs.length + 1}>
                  <div className="w-36 shrink-0 h-[2px] border-t-2 border-dashed border-slate-300" />
                  <button type="button" onClick={() => setPicker({ from: id, when: outs.length === 0 ? 'Yes' : 'Otherwise' })} className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full border-2 border-dashed border-slate-300 bg-white text-[12px] text-slate-500 hover:border-indigo-400 hover:text-indigo-700">
                    <Plus className="w-3.5 h-3.5" /> Add path
                  </button>
                </BranchRow>
              )}
            </div>
          </>
        )}
      </div>
    );
  };

  const save = async () => {
    setSaving(true);
    setError('');
    try {
      await onSave(flow);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const t = trigger(flow);
  // Steps nothing leads to (left over after edits), shown so they can be joined or deleted
  const reached = new Set<string>([t.id]);
  const stack = [t.id];
  while (stack.length) for (const l of nextOf(flow, stack.pop()!)) if (!reached.has(l.to)) (reached.add(l.to), stack.push(l.to));
  const loose = flow.nodes.filter((n) => !reached.has(n.id));

  return (
    <div className="fixed inset-0 z-[60] flex flex-col bg-white text-slate-800" role="dialog" aria-label="Automation builder">
      {/* Top bar */}
      <div className="shrink-0 h-14 px-3 flex items-center gap-3 border-b border-slate-200">
        <button className="p-2 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100" onClick={() => (!dirty || confirm('Close without saving your changes?')) && onClose()} aria-label="Back to automations">
          <ArrowLeft className="w-4 h-4" />
        </button>
        <input value={flow.name} onChange={(e) => setFlow({ ...flow, name: e.target.value })} disabled={!canEdit} aria-label="Automation name" className="min-w-0 flex-1 max-w-md h-9 px-2 rounded-md border border-transparent hover:border-slate-200 focus:border-indigo-400 outline-none text-[16px] font-semibold text-slate-900" />
        {dirty && <span className="text-[11.5px] text-amber-700">Unsaved changes</span>}
        <div className="ml-auto flex items-center gap-2">
          {error && <span className="text-[12px] text-rose-700 max-w-xs truncate" title={error}>{error}</span>}
          {onShowOnMap && !isNew && (
            <button className={`${ghostBtn} inline-flex items-center gap-1.5`} onClick={onShowOnMap}>
              <MapIcon className="w-3.5 h-3.5" /> On the map
            </button>
          )}
          {onDelete && canEdit && !isNew &&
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
        {/* Canvas */}
        <div className="flex-1 min-w-0 overflow-auto bg-slate-50 [background-image:radial-gradient(#cbd5e1_1px,transparent_1px)] [background-size:18px_18px]" onClick={(e) => e.target === e.currentTarget && setSel(null)}>
          {note && <div className="m-4 max-w-2xl rounded-lg border border-slate-200 bg-white px-3 py-2 text-[12.5px] text-slate-700">{note}</div>}
          <div className="inline-flex flex-col gap-10 p-12 pb-24 min-w-full">
            {draw(t.id, new Set())}
            {loose.length > 0 && (
              <div className="flex flex-wrap items-center gap-4 rounded-lg border border-dashed border-slate-300 bg-white/70 p-3">
                <span className="text-[11.5px] text-slate-500">Not joined to anything:</span>
                {loose.map((n) => (
                  <button key={n.id} type="button" onClick={() => setSel(n.id)} className="h-7 px-2.5 rounded-full border border-slate-300 bg-white text-[12px] text-slate-700">
                    {n.name}
                  </button>
                ))}
              </div>
            )}
          </div>
          {!sel && canEdit && <p className="px-12 -mt-16 text-[12px] text-slate-400">Click a circle to change it. Press + to add a step; hover an arrow to add a condition or a step in between.</p>}
        </div>

        {/* The selected step */}
        {selected && (
          <aside className="w-80 shrink-0 border-l border-slate-200 bg-white overflow-y-auto">
            <StepPanel
              key={selected.id}
              flow={flow}
              node={selected}
              canEdit={canEdit}
              tools={tools}
              people={people.map((p) => ({ id: p.id, name: p.name }))}
              agents={agents.map((a) => ({ id: a.id, name: a.name }))}
              onChange={(patch) => setFlow((f) => updateNode(f, selected.id, patch))}
              onWhen={(from, to, w) => setFlow((f) => setWhen(f, from, to, w))}
              onAddPath={() => setPicker({ from: selected.id, when: nextOf(flow, selected.id).length === 0 ? 'Yes' : 'Otherwise' })}
              onJoin={(to) => setFlow((f) => ({ ...f, links: [...f.links, { from: selected.id, to, when: '' }] }))}
              onUnlink={(to) => setFlow((f) => ({ ...f, links: f.links.filter((l) => !(l.from === selected.id && l.to === to)) }))}
              onDelete={() => (setFlow((f) => removeStep(f, selected.id)), setSel(null))}
              onClose={() => setSel(null)}
            />
          </aside>
        )}
      </div>
      {picker && <Picker onPick={pick} onClose={() => setPicker(null)} />}
    </div>
  );
}

function StepPanel({
  flow,
  node,
  canEdit,
  tools,
  people,
  agents,
  onChange,
  onWhen,
  onAddPath,
  onJoin,
  onUnlink,
  onDelete,
  onClose,
}: {
  flow: BFlow;
  node: BNode;
  canEdit: boolean;
  tools: string[];
  people: { id: string; name: string }[];
  agents: { id: string; name: string }[];
  onChange: (p: Partial<BNode>) => void;
  onWhen: (from: string, to: string, when: string) => void;
  onAddPath: () => void;
  onJoin: (to: string) => void;
  onUnlink: (to: string) => void;
  onDelete: () => void;
  onClose: () => void;
}) {
  const look = STEP_LOOK[node.type];
  const Icon = look.icon;
  const ins = flow.links.filter((l) => l.to === node.id);
  const outs = nextOf(flow, node.id);
  const name = (id: string) => flow.nodes.find((n) => n.id === id)?.name ?? '';
  const nameBox = useRef<HTMLInputElement>(null);
  useEffect(() => {
    // A just-added step: its name ready to type over
    if (STEP_TYPES[node.type as Exclude<StepType, 'trigger'>]?.name === node.name || node.name === 'When this happens') nameBox.current?.select();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const Label = ({ children }: { children: React.ReactNode }) => <div className="mb-1 text-[11.5px] font-medium text-slate-600">{children}</div>;
  const otherSteps = flow.nodes.filter((n) => n.id !== node.id && n.type !== 'trigger' && !outs.some((o) => o.to === n.id));

  return (
    <div className="p-4 space-y-4">
      <div className="flex items-center gap-2">
        <span className={`w-8 h-8 rounded-full grid place-items-center ${look.bg} text-white`}>
          <Icon className="w-4 h-4" />
        </span>
        <span className="flex-1 text-[13px] font-semibold text-slate-900">{look.label}</span>
        <button onClick={onClose} aria-label="Close" className="p-1 rounded text-slate-400 hover:text-slate-800">
          <X className="w-4 h-4" />
        </button>
      </div>

      <div>
        <Label>{node.type === 'trigger' ? 'What starts it' : node.type === 'if' ? 'What it checks' : 'Name'}</Label>
        <input ref={nameBox} autoFocus className={inp} value={node.name} disabled={!canEdit} onChange={(e) => onChange({ name: e.target.value })} placeholder={node.type === 'trigger' ? 'e.g. New row in Excel, or Every Monday at 9:00' : node.type === 'if' ? 'e.g. Order value' : 'e.g. Send the invoice'} />
        {node.type === 'trigger' && <p className="mt-1 text-[11px] text-slate-500">Something happening in an app, or a time like “Every day at 8:00”.</p>}
      </div>

      {node.type !== 'trigger' && canEdit && (
        <div>
          <Label>Who or what does it</Label>
          <div className="grid grid-cols-2 gap-1.5">
            {(Object.keys(STEP_TYPES) as Exclude<StepType, 'trigger'>[]).map((t) => {
              const L = STEP_LOOK[t];
              const I = L.icon;
              return (
                <button key={t} type="button" onClick={() => onChange({ type: t, who: undefined, whoName: undefined })} className={`flex items-center gap-1.5 h-8 px-2 rounded-md border text-[12px] ${node.type === t ? 'border-indigo-400 bg-indigo-50 text-indigo-800' : 'border-slate-200 text-slate-600 hover:bg-slate-50'}`}>
                  <I className="w-3.5 h-3.5" /> {STEP_TYPES[t].label}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {node.type !== 'if' && (
        <div>
          <Label>App {node.type === 'trigger' ? '(where it happens)' : 'it uses'}</Label>
          <input className={inp} list="flow-tools" value={node.tool} disabled={!canEdit} onChange={(e) => onChange({ tool: e.target.value })} placeholder="e.g. Excel, Gmail, HubSpot (optional)" />
          <datalist id="flow-tools">
            {tools.map((t) => (
              <option key={t} value={t} />
            ))}
          </datalist>
        </div>
      )}

      {node.type === 'agent' && (
        <div>
          <Label>Which AI agent</Label>
          <select className={inp} disabled={!canEdit} value={node.who ?? ''} onChange={(e) => onChange({ who: e.target.value || undefined, whoName: agents.find((a) => a.id === e.target.value)?.name })}>
            <option value="">A new agent: “{node.name} agent”</option>
            {agents.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </div>
      )}

      {(node.type === 'person' || node.type === 'approval') && (
        <div>
          <Label>{node.type === 'approval' ? 'Who approves' : 'Who does it'}</Label>
          <select className={inp} disabled={!canEdit} value={node.who ?? ''} onChange={(e) => onChange({ who: e.target.value || undefined, whoName: people.find((p) => p.id === e.target.value)?.name })}>
            <option value="">Anyone on the team</option>
            {people.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Conditions: the paths out of an If, or the condition to reach this step */}
      {node.type === 'if' || outs.length > 1 ? (
        <div>
          <Label>Paths: where it goes, and when</Label>
          <div className="space-y-2">
            {outs.map((o) => (
              <div key={o.to} className="rounded-md border border-orange-200 bg-orange-50/50 p-2">
                <input className={`${inp} h-8`} disabled={!canEdit} value={o.when} onChange={(e) => onWhen(node.id, o.to, e.target.value)} placeholder="e.g. Yes, Over £500, Otherwise" />
                <div className="mt-1 flex items-center text-[11px] text-slate-500">
                  <span className="flex-1 truncate">→ {name(o.to)}</span>
                  {canEdit && (
                    <button className="hover:text-rose-700" onClick={() => onUnlink(o.to)} title="Remove this path (the steps on it stay, not joined)">
                      Remove path
                    </button>
                  )}
                </div>
              </div>
            ))}
            {canEdit && (
              <button className={`${ghostBtn} w-full inline-flex items-center justify-center gap-1.5`} onClick={onAddPath}>
                <Plus className="w-3.5 h-3.5" /> Add path
              </button>
            )}
          </div>
        </div>
      ) : (
        ins.length === 1 && (
          <div>
            <Label>Only go here if… (optional)</Label>
            <input className={inp} disabled={!canEdit} value={ins[0].when} onChange={(e) => onWhen(ins[0].from, node.id, e.target.value)} placeholder="e.g. the customer is new" />
          </div>
        )
      )}

      {canEdit && otherSteps.length > 0 && (
        <div>
          <Label>Then go to an existing step (optional)</Label>
          <select className={inp} value="" onChange={(e) => e.target.value && onJoin(e.target.value)}>
            <option value="">Choose a step…</option>
            {otherSteps.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
      )}

      {canEdit && node.type !== 'trigger' && (
        <button className="inline-flex items-center gap-1.5 text-[12.5px] text-slate-500 hover:text-rose-700" onClick={onDelete}>
          <Trash2 className="w-3.5 h-3.5" /> Delete this step{outs.length > 1 ? ' and its paths' : ''}
        </button>
      )}
    </div>
  );
}
