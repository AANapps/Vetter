// The automation builder, like make.com (user, 2026-12-06: "exactly like make.com"): a trigger module, then numbered
// modules joined by lines. + opens the app picker (app, then trigger/action/search); a module's panel has its fields,
// with data from earlier modules to click in; a Router splits into routes; the funnel on any line sets up a filter
// (label, AND/OR condition rows, fallback route). Save puts it all on the Company Map (src/lib/flowBuilder.ts).
import React, { useMemo, useState } from 'react';
import { ArrowLeft, Bot, Boxes, Check, Filter as FilterIcon, GitBranch, Loader2, Map as MapIcon, Plus, ShieldCheck, Trash2, User, X, Zap } from 'lucide-react';
import type { CompanyModel } from '../../lib/companyModel';
import { addAfter, insertOn, moduleStep, nextOf, removeStep, setFilter, trigger, updateNode, type BFlow, type BNode, type StepType } from '../../lib/flowBuilder';
import { appById, emptyRule, filterText, hasFilter, moduleOf, type AppDef, type AppModule, type Filter } from '../../lib/appCatalog';
import { AppMark, AppPicker, DataChips, FilterDialog, ModuleCircle, inp, useInsertAtCursor, type DataSource } from './AppModules';
import { ghostBtn, primaryBtn } from './EntityForms';

export const STEP_LOOK: Record<StepType, { icon: React.ComponentType<{ className?: string }>; ring: string; bg: string; text: string; label: string }> = {
  trigger: { icon: Zap, ring: 'ring-emerald-300', bg: 'bg-emerald-500', text: 'text-white', label: 'Trigger' },
  app: { icon: Boxes, ring: 'ring-sky-300', bg: 'bg-sky-500', text: 'text-white', label: 'App action' },
  agent: { icon: Bot, ring: 'ring-violet-300', bg: 'bg-violet-500', text: 'text-white', label: 'AI agent' },
  person: { icon: User, ring: 'ring-slate-300', bg: 'bg-slate-500', text: 'text-white', label: 'Person' },
  approval: { icon: ShieldCheck, ring: 'ring-amber-300', bg: 'bg-amber-500', text: 'text-white', label: 'Approval' },
  if: { icon: GitBranch, ring: 'ring-orange-300', bg: 'bg-orange-500', text: 'text-white', label: 'If / split' },
};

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

// An arrow between two modules: make.com's filter on the line (click to set it up) and, on hover, + to add a module in
// between
function Arrow({ filter, canEdit, onFilter, onInsert }: { filter?: Filter; canEdit: boolean; onFilter: () => void; onInsert?: () => void }) {
  const set = hasFilter(filter) || !!filter?.label;
  const text = filterText(filter);
  return (
    <div className="group relative w-36 shrink-0 h-16 flex items-center">
      <div className={`relative w-full h-[2px] ${set ? 'bg-orange-300' : 'bg-slate-300'}`}>
        <span className={`absolute -right-0.5 top-1/2 -translate-y-1/2 border-y-[5px] border-y-transparent border-l-[7px] ${set ? 'border-l-orange-300' : 'border-l-slate-300'}`} />
      </div>
      {/* The filter */}
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        {set && <span className="absolute bottom-full -mb-3 max-w-[8.5rem] truncate h-6 px-2 rounded-full border border-orange-300 bg-orange-50 text-[11px] leading-6 font-medium text-orange-800">{text}</span>}
        {(set || canEdit) && (
          <button type="button" onClick={onFilter} disabled={!canEdit && !set} title={set ? `Filter: ${text}` : 'Set up a filter'} aria-label={set ? `Filter: ${text}` : 'Set up a filter'} className={`w-6 h-6 rounded-full grid place-items-center border bg-white ${set ? 'border-orange-400 text-orange-600' : 'border-slate-300 text-slate-400 opacity-60 group-hover:opacity-100 hover:text-orange-600 hover:border-orange-400'}`}>
            <FilterIcon className="w-3 h-3" />
          </button>
        )}
      </div>
      {canEdit && onInsert && (
        <button type="button" onClick={onInsert} title="Add a module here" aria-label="Add a module here" className="absolute left-1/2 top-1/2 -translate-x-1/2 mt-5 w-5 h-5 rounded-full grid place-items-center bg-white border border-slate-300 text-slate-500 opacity-0 group-hover:opacity-100 focus:opacity-100 hover:text-indigo-700 hover:border-indigo-400">
          <Plus className="w-3 h-3" />
        </button>
      )}
    </div>
  );
}

// One route of a Router, with its part of the line joining the routes
function BranchRow({ i, n, children }: { i: number; n: number; children: React.ReactNode }) {
  return (
    <div className="relative flex items-center py-9">
      {n > 1 && <span className={`absolute left-0 w-[2px] bg-slate-300 ${i === 0 ? 'top-1/2 bottom-0' : i === n - 1 ? 'top-0 bottom-1/2' : 'top-0 bottom-0'}`} />}
      {children}
    </div>
  );
}

const AddButton = ({ onClick, label = 'Add another module' }: { onClick: () => void; label?: string }) => (
  <button type="button" onClick={onClick} title={label} aria-label={label} className="shrink-0 w-10 h-10 rounded-full grid place-items-center border-2 border-dashed border-slate-300 text-slate-400 hover:border-indigo-400 hover:text-indigo-600 bg-white">
    <Plus className="w-5 h-5" />
  </button>
);

const Stub = () => <div className="w-12 shrink-0 h-[2px] bg-slate-200" />;

type PickerState = { from: string; to?: string } | { replace: string; app?: string } | null;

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
  const t = trigger(flow);
  const [sel, setSel] = useState<string | null>(null);
  // A new automation starts by choosing what starts it
  const [picker, setPicker] = useState<PickerState>(isNew && !t.app ? { replace: t.id } : null);
  const [filterOn, setFilterOn] = useState<{ from: string; to: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [deleting, setDeleting] = useState(false);
  const dirty = useMemo(() => JSON.stringify(flow) !== JSON.stringify(start), [flow, start]);
  const byId = (id: string) => flow.nodes.find((n) => n.id === id);
  const selected = sel ? byId(sel) : undefined;

  const people = useMemo(() => model.nodes.filter((n) => n.kind === 'employee' || n.kind === 'role'), [model]);
  const agents = useMemo(() => model.nodes.filter((n) => n.kind === 'agent'), [model]);

  // Module numbers, in the order they're drawn (make.com's 1, 2, 3…)
  const nums = useMemo(() => {
    const out = new Map<string, number>();
    const walk = (id: string) => {
      if (out.has(id)) return;
      out.set(id, out.size + 1);
      for (const l of nextOf(flow, id)) walk(l.to);
    };
    walk(trigger(flow).id);
    for (const n of flow.nodes) if (!out.has(n.id)) out.set(n.id, out.size + 1);
    return out;
  }, [flow]);

  // The modules before one (all it can take data from)
  const sourcesFor = (id: string): DataSource[] => {
    const before = new Set<string>();
    const stack = flow.links.filter((l) => l.to === id).map((l) => l.from);
    while (stack.length) {
      const x = stack.pop()!;
      if (before.has(x) || x === id) continue;
      before.add(x);
      stack.push(...flow.links.filter((l) => l.to === x).map((l) => l.from));
    }
    return flow.nodes
      .filter((n) => before.has(n.id))
      .map((n) => ({ num: nums.get(n.id) ?? 0, app: appById(n.app), label: moduleOf(n.app, n.module)?.label ?? n.name, outputs: moduleOf(n.app, n.module)?.outputs ?? [] }))
      .sort((a, b) => a.num - b.num);
  };

  const pick = (app: AppDef, mod: AppModule) => {
    if (!picker) return;
    if ('replace' in picker) {
      const cur = byId(picker.replace);
      if (cur) setFlow((f) => ({ ...f, nodes: f.nodes.map((n) => (n.id === cur.id ? moduleStep(app.id, mod.id, cur) : n)) }));
      setSel(picker.replace);
    } else {
      const node = moduleStep(app.id, mod.id);
      setFlow((f) => (picker.to ? insertOn(f, picker.from, picker.to, node) : addAfter(f, picker.from, node)));
      setSel(node.id);
    }
    setPicker(null);
  };

  const fromRouter = (from: string) => byId(from)?.type === 'if';

  // The flow drawn from the trigger: one row per route, Routers stacked
  const draw = (id: string, seen: Set<string>): React.ReactNode => {
    const n = byId(id);
    if (!n) return null;
    if (seen.has(id))
      return (
        <button type="button" onClick={() => setSel(id)} className="shrink-0 h-7 px-2.5 rounded-full border border-slate-300 bg-white text-[11.5px] text-slate-600 hover:border-slate-500">
          ↪ back to {nums.get(id)}. {n.name}
        </button>
      );
    seen.add(id);
    // Fallback routes last
    const outs = [...nextOf(flow, id)].sort((a, b) => Number(!!a.filter?.fallback || /^(otherwise|else)$/i.test(a.when)) - Number(!!b.filter?.fallback || /^(otherwise|else)$/i.test(b.when)));
    const split = n.type === 'if' || outs.length > 1;
    const isTrigger = n.id === t.id;
    const circle = (
      <ModuleCircle
        appId={n.app}
        moduleId={n.module}
        name={n.name}
        num={nums.get(id)}
        selected={sel === id}
        empty={isTrigger ? 'Choose a trigger' : undefined}
        sub={!n.app ? n.name : undefined}
        onClick={() => (!n.app && canEdit ? setPicker({ replace: id }) : setSel(id))}
      />
    );
    return (
      <div className="flex items-center">
        {circle}
        {!split && outs.length === 0 && canEdit && (n.app || !isTrigger) && (
          <>
            <Stub />
            <AddButton onClick={() => setPicker({ from: id })} />
          </>
        )}
        {!split && outs.length === 1 && (
          <>
            <Arrow filter={outs[0].filter} canEdit={canEdit} onFilter={() => setFilterOn({ from: id, to: outs[0].to })} onInsert={() => setPicker({ from: id, to: outs[0].to })} />
            {draw(outs[0].to, seen)}
          </>
        )}
        {split && (
          <>
            <Stub />
            <div className="flex flex-col">
              {outs.map((l, i) => (
                <BranchRow key={l.to} i={i} n={outs.length + (canEdit ? 1 : 0)}>
                  <Arrow filter={l.filter ?? (l.when ? { label: l.when, groups: [] } : undefined)} canEdit={canEdit} onFilter={() => setFilterOn({ from: id, to: l.to })} onInsert={() => setPicker({ from: id, to: l.to })} />
                  {draw(l.to, seen)}
                </BranchRow>
              ))}
              {canEdit && (
                <BranchRow i={outs.length} n={outs.length + 1}>
                  <div className="w-36 shrink-0 h-[2px] border-t-2 border-dashed border-slate-300" />
                  <button type="button" onClick={() => setPicker({ from: id })} className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full border-2 border-dashed border-slate-300 bg-white text-[12px] text-slate-500 hover:border-indigo-400 hover:text-indigo-700">
                    <Plus className="w-3.5 h-3.5" /> Add a route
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

  // Modules nothing leads to (left over after edits), shown so they can be joined or deleted
  const reached = new Set<string>([t.id]);
  const stack = [t.id];
  while (stack.length) for (const l of nextOf(flow, stack.pop()!)) if (!reached.has(l.to)) (reached.add(l.to), stack.push(l.to));
  const loose = flow.nodes.filter((n) => !reached.has(n.id));
  const editing = filterOn && flow.links.find((l) => l.from === filterOn.from && l.to === filterOn.to);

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
        <div className="flex-1 min-w-0 overflow-auto bg-slate-50 dot-grid" onClick={(e) => e.target === e.currentTarget && setSel(null)}>
          {note && <div className="m-4 max-w-2xl rounded-lg border border-slate-200 bg-white px-3 py-2 text-[12.5px] text-slate-700">{note}</div>}
          <div className="inline-flex flex-col gap-10 p-12 pb-24 min-w-full">
            {draw(t.id, new Set())}
            {loose.length > 0 && (
              <div className="flex flex-wrap items-center gap-4 rounded-lg border border-dashed border-slate-300 bg-white/70 p-3">
                <span className="text-[11.5px] text-slate-500">Not joined to anything:</span>
                {loose.map((n) => (
                  <button key={n.id} type="button" onClick={() => setSel(n.id)} className="h-7 px-2.5 rounded-full border border-slate-300 bg-white text-[12px] text-slate-700">
                    {nums.get(n.id)}. {n.name}
                  </button>
                ))}
              </div>
            )}
          </div>
          {!sel && canEdit && t.app && <p className="px-12 -mt-16 text-[12px] text-slate-400">Click a module to set it up. + adds the next module; the funnel on a line sets up a filter.</p>}
        </div>

        {/* The selected module */}
        {selected && (
          <aside className="w-96 shrink-0 border-l border-slate-200 bg-white overflow-y-auto">
            <ModulePanel
              key={selected.id}
              flow={flow}
              node={selected}
              num={nums.get(selected.id)}
              isTrigger={selected.id === t.id}
              canEdit={canEdit}
              sources={sourcesFor(selected.id)}
              people={people.map((p) => ({ id: p.id, name: p.name }))}
              agents={agents.map((a) => ({ id: a.id, name: a.name }))}
              onChange={(patch) => setFlow((f) => updateNode(f, selected.id, patch))}
              onChangeModule={(sameApp) => setPicker({ replace: selected.id, ...(sameApp && { app: selected.app }) })}
              onFilter={(to) => setFilterOn({ from: selected.id, to })}
              onAddRoute={() => setPicker({ from: selected.id })}
              onDelete={() => (setFlow((f) => removeStep(f, selected.id)), setSel(null))}
              onClose={() => setSel(null)}
            />
          </aside>
        )}
      </div>
      {picker && (
        <AppPicker
          kinds={'replace' in picker && picker.replace === t.id ? ['trigger'] : ['action', 'search']}
          startApp={'replace' in picker ? picker.app : undefined}
          onPick={pick}
          onClose={() => setPicker(null)}
        />
      )}
      {filterOn && editing && (
        <FilterDialog
          start={editing.filter ?? (editing.when ? { label: editing.when, groups: [[emptyRule()]] } : undefined)}
          canFallback={fromRouter(filterOn.from)}
          sources={sourcesFor(filterOn.to)}
          onSave={(f) => {
            setFlow((x) => setFilter(x, filterOn.from, filterOn.to, f && (hasFilter(f) || f.label.trim()) ? f : undefined));
            setFilterOn(null);
          }}
          onClose={() => setFilterOn(null)}
        />
      )}
    </div>
  );
}

function ModulePanel({
  flow,
  node,
  num,
  isTrigger,
  canEdit,
  sources,
  people,
  agents,
  onChange,
  onChangeModule,
  onFilter,
  onAddRoute,
  onDelete,
  onClose,
}: {
  flow: BFlow;
  node: BNode;
  num?: number;
  isTrigger: boolean;
  canEdit: boolean;
  sources: DataSource[];
  people: { id: string; name: string }[];
  agents: { id: string; name: string }[];
  onChange: (p: Partial<BNode>) => void;
  onChangeModule: (sameApp: boolean) => void;
  onFilter: (to: string) => void;
  onAddRoute: () => void;
  onDelete: () => void;
  onClose: () => void;
}) {
  const app = appById(node.app);
  const mod = moduleOf(node.app, node.module);
  const outs = nextOf(flow, node.id);
  const name = (id: string) => flow.nodes.find((n) => n.id === id)?.name ?? '';
  const values = node.values ?? {};
  const setValue = (key: string, v: string) => onChange({ values: { ...values, [key]: v } });
  const { focus, insert } = useInsertAtCursor();
  const Label = ({ children }: { children: React.ReactNode }) => <div className="mb-1 text-[11.5px] font-medium text-slate-600">{children}</div>;

  return (
    <div className="p-4 space-y-4">
      <div className="flex items-center gap-2.5">
        <AppMark app={app} size={36} />
        <div className="flex-1 min-w-0">
          <div className="text-[13.5px] font-semibold text-slate-900 truncate">{app?.name ?? 'No app chosen'}</div>
          <div className="text-[11.5px] text-slate-500 truncate">
            {num}. {mod?.label ?? 'Choose what it does'}
          </div>
        </div>
        <button onClick={onClose} aria-label="Close" className="p-1 rounded text-slate-400 hover:text-slate-800">
          <X className="w-4 h-4" />
        </button>
      </div>
      {canEdit && (
        <div className="flex gap-3 text-[12px]">
          {app && app.modules.length > 1 && (
            <button className="font-medium text-indigo-700 hover:underline" onClick={() => onChangeModule(true)}>
              {mod ? 'Change what it does' : 'Choose what it does'}
            </button>
          )}
          <button className="font-medium text-indigo-700 hover:underline" onClick={() => onChangeModule(false)}>
            {app ? 'Change app' : 'Choose an app'}
          </button>
        </div>
      )}

      <div>
        <Label>Name in this automation</Label>
        <input className={inp} value={node.name} disabled={!canEdit} onChange={(e) => onChange({ name: e.target.value })} />
      </div>

      {/* The module's own fields */}
      {mod?.fields.map((f) => (
        <div key={f.key}>
          <Label>
            {f.label}
            {f.required && <span className="text-rose-600"> *</span>}
          </Label>
          {f.kind === 'select' ? (
            <select className={inp} disabled={!canEdit} value={values[f.key] ?? f.options?.[0] ?? ''} onChange={(e) => setValue(f.key, e.target.value)}>
              {f.options?.map((o) => (
                <option key={o} value={o}>
                  {o || '(any)'}
                </option>
              ))}
            </select>
          ) : f.kind === 'person' ? (
            <select className={inp} disabled={!canEdit} value={node.who ?? ''} onChange={(e) => onChange({ who: e.target.value || undefined, whoName: people.find((p) => p.id === e.target.value)?.name })}>
              <option value="">Anyone on the team</option>
              {people.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          ) : f.kind === 'agent' ? (
            <select className={inp} disabled={!canEdit} value={node.who ?? ''} onChange={(e) => onChange({ who: e.target.value || undefined, whoName: agents.find((a) => a.id === e.target.value)?.name })}>
              <option value="">A new agent: “{node.name} agent”</option>
              {agents.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          ) : f.kind === 'textarea' ? (
            <textarea rows={4} className={`${inp} h-auto py-2`} disabled={!canEdit} value={values[f.key] ?? ''} {...focus((v) => setValue(f.key, v))} onChange={(e) => setValue(f.key, e.target.value)} placeholder={f.placeholder} />
          ) : (
            <input className={inp} type={f.kind === 'number' ? 'number' : 'text'} disabled={!canEdit} value={values[f.key] ?? ''} {...focus((v) => setValue(f.key, v))} onChange={(e) => setValue(f.key, e.target.value)} placeholder={f.placeholder} />
          )}
        </div>
      ))}
      {mod && mod.fields.some((f) => f.kind === 'text' || f.kind === 'textarea') && canEdit && <DataChips sources={sources} onPick={insert} />}

      {/* A module with no catalog app (made before apps): its app as typed */}
      {!app && (
        <div>
          <Label>App</Label>
          <input className={inp} disabled={!canEdit} value={node.tool} onChange={(e) => onChange({ tool: e.target.value })} placeholder="e.g. Excel" />
        </div>
      )}

      {/* A Router's routes */}
      {node.type === 'if' && (
        <div>
          <Label>Routes</Label>
          <div className="space-y-1.5">
            {outs.map((o, i) => (
              <button key={o.to} type="button" disabled={!canEdit} onClick={() => onFilter(o.to)} className="w-full flex items-center gap-2 rounded-md border border-slate-200 px-2.5 py-2 text-left hover:border-orange-300">
                <FilterIcon className={`w-3.5 h-3.5 ${o.when ? 'text-orange-600' : 'text-slate-400'}`} />
                <span className="flex-1 min-w-0">
                  <span className="block text-[12.5px] text-slate-900 truncate">{o.when || `Route ${i + 1}: no filter`}</span>
                  <span className="block text-[11px] text-slate-500 truncate">→ {name(o.to)}</span>
                </span>
              </button>
            ))}
            {canEdit && (
              <button className={`${ghostBtn} w-full inline-flex items-center justify-center gap-1.5`} onClick={onAddRoute}>
                <Plus className="w-3.5 h-3.5" /> Add a route
              </button>
            )}
          </div>
        </div>
      )}

      {canEdit && !isTrigger && (
        <button className="inline-flex items-center gap-1.5 text-[12.5px] text-slate-500 hover:text-rose-700" onClick={onDelete}>
          <Trash2 className="w-3.5 h-3.5" /> Delete this module{outs.length > 1 ? ' and its routes' : ''}
        </button>
      )}
    </div>
  );
}
