// Examples (user, 2026-12-03): one pop-up, opened from the Automations and AI Agents areas, with example automations
// and example agents to try. Automations run in the lane view (change who does a step, when it runs, or say what to
// change); agents run their worked example step by step and can be changed (what they may change, whether a person
// approves). Either can be added to the map, where it starts as a draft.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Bot, Check, Pencil, Play, RotateCcw, X, Zap } from 'lucide-react';
import { nodeById, type CompanyModel } from '../../lib/companyModel';
import { departmentsOf, flowPeopleSteps, flowTools, peopleOf, suggestAgentFit, suggestFlowFit, toolsOf, type Fit } from '../../lib/fitToMap';
import type { ChangeOp } from '../../lib/modelChanges';
import type { MapStore } from '../../lib/modelStore';
import { agentToOps, flowToOps, type Schedule } from '../../lib/workflowLanes';
import { AUTOMATION_LIBRARY } from '../../data/automationLibrary';
import { AGENT_LIBRARY, type AgentExample } from '../../data/agentLibrary';
import { WorkflowExplorer, type Flow, type Who } from '../WorkflowExplorer';
import { ghostBtn, primaryBtn } from './EntityForms';

export type ExamplesTab = 'automations' | 'agents';
export type Added = { text: string; workflowId?: string; agentId?: string };
type Commit = (ops: ChangeOp[], summary?: string) => Promise<unknown>;

// Adding an example to the map: one audited change each, the same from either area
export async function addFlowExample(model: CompanyModel, store: MapStore, commit: Commit, flow: Flow, who: Record<string, Who>, schedule: Schedule, fit?: Fit): Promise<Added> {
  const { ops, workflowId } = flowToOps(model, flow, who, schedule, store.actor, fit);
  await commit(ops, `Added the "${flow.title}" automation from the library`);
  const agents = ops.filter((o) => o.after && 'kind' in o.after && o.after.kind === 'agent').length;
  return { text: `Added “${flow.title}” to your map${agents ? `, with ${agents} draft agent${agents === 1 ? '' : 's'}` : ''}.`, workflowId };
}
export async function addAgentExample(model: CompanyModel, store: MapStore, commit: Commit, ex: AgentExample, choice: AgentChoice): Promise<Added> {
  const { ops, agentId } = agentToOps(model, ex, choice, store.actor);
  await commit(ops, `Added the "${ex.name}" agent from the library (draft)`);
  return { text: `Added “${ex.name}” to your agents as a draft. Test it, then an owner or admin approves it.`, agentId };
}

// The company already has this example (added before; older ones matched by name): adding it again only says so
export const haveFlow = (m: CompanyModel, flow: Flow) => m.nodes.find((n) => n.kind === 'workflow' && (n.metadata.Example === flow.id || (n.metadata.Automation === 'Yes' && n.name.trim().toLowerCase() === flow.title.toLowerCase())));
export const haveAgent = (m: CompanyModel, ex: AgentExample) => m.nodes.find((n) => n.kind === 'agent' && (n.metadata.Example === ex.id || n.name.trim().toLowerCase() === ex.name.toLowerCase()));
type OpenMine = (kind: 'automation' | 'agent', id: string) => void;

function AlreadyHave({ name, kind, onOpen, onClose }: { name: string; kind: string; onOpen: () => void; onClose: () => void }) {
  return (
    <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg border border-sky-200 bg-sky-50 px-3 py-2.5 text-[13px] text-sky-900">
      <Check className="w-4 h-4" /> You already have “{name}”. It’s in your {kind}.
      <span className="ml-auto inline-flex gap-2">
        <button className={primaryBtn} onClick={onOpen}>
          Open yours
        </button>
        <button className={ghostBtn} onClick={onClose}>
          OK
        </button>
      </span>
    </div>
  );
}

export type AgentChoice = { write: Record<string, boolean>; approves: boolean; fit?: Fit };

// "Fits into your company": each department, person and tool an example names, matched to the company's own on the
// map (changeable); only what is left as "add new" is created, so new work connects to what is already there
type FitGroup = 'departments' | 'people' | 'tools';
type FitRow = { key: string; group: FitGroup; label: string; name: string; deptKey?: string };
export function FitPanel({ model, rows, fit, setFit }: { model: CompanyModel; rows: FitRow[]; fit: Fit; setFit: (f: Fit) => void }) {
  const depts = departmentsOf(model);
  const people = peopleOf(model);
  const tools = toolsOf(model);
  const toolName = (n: (typeof tools)[number]) => (n.kind === 'board' ? `Board: ${n.name}` : n.kind === 'group' ? `Board group: ${n.metadata.Board ?? ''} › ${n.name}` : n.name);
  const heads: Record<FitGroup, string> = { departments: 'Departments', people: 'People', tools: 'Tools and boards' };
  return (
    <div className="space-y-3">
      {(['departments', 'people', 'tools'] as const).map((g) => {
        const mine = rows.filter((r) => r.group === g);
        if (!mine.length) return null;
        return (
          <div key={g}>
            <div className="text-[11px] font-medium uppercase tracking-wider text-slate-500">{heads[g]}</div>
            <ul className="mt-1 space-y-1.5">
              {mine.map((r) => {
                const v = fit[g][r.key] ?? '';
                const dept = r.deptKey ? fit.departments[r.deptKey] : '';
                const list = g === 'departments' ? depts : g === 'tools' ? tools : [...people.filter((p) => dept && p.departmentId === dept), ...people.filter((p) => !dept || p.departmentId !== dept)];
                return (
                  <li key={r.key} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] items-center gap-2 text-[12.5px]">
                    <span className="text-slate-700 truncate" title={r.label}>
                      {r.label}
                    </span>
                    <span className="flex items-center gap-1.5 min-w-0">
                      <select
                        value={v}
                        onChange={(e) => setFit({ ...fit, [g]: { ...fit[g], [r.key]: e.target.value } })}
                        className="min-w-0 flex-1 h-8 rounded-md border border-slate-200 bg-white px-2 text-[12.5px] text-slate-900"
                      >
                        <option value="">{g === 'people' ? 'Nobody yet' : `Add new: ${r.name}`}</option>
                        {list.map((n) => (
                          <option key={n.id} value={n.id}>
                            {g === 'tools' ? toolName(n) : n.name}
                            {g === 'people' && n.departmentId ? ` · ${nodeById(model, n.departmentId)?.name ?? ''}` : ''}
                          </option>
                        ))}
                      </select>
                      <span className={`shrink-0 rounded px-1.5 py-px text-[10.5px] font-medium ${v ? 'bg-emerald-50 text-emerald-700' : g === 'people' ? 'bg-slate-100 text-slate-500' : 'bg-amber-50 text-amber-700'}`}>{v ? 'Yours' : g === 'people' ? 'None' : 'New'}</span>
                    </span>
                    {g === 'tools' && nodeById(model, v)?.kind !== 'group' && (
                      // The table, sheet, list or group in it: a board's groups are in the list above
                      <input
                        value={fit.detail?.[r.key] ?? ''}
                        onChange={(e) => setFit({ ...fit, detail: { ...fit.detail, [r.key]: e.target.value } })}
                        placeholder={nodeById(model, v)?.kind === 'board' ? 'Which group? Pick it above, or type it' : 'Which table, sheet or list? e.g. Deals'}
                        aria-label={`Which table, sheet or list in ${r.name}`}
                        className="col-start-2 h-7 rounded-md border border-slate-200 bg-white px-2 text-[12px] text-slate-900 placeholder:text-slate-400"
                      />
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </div>
  );
}

export const flowFitRows = (flow: Flow, who: Record<string, string>): FitRow[] => [
  ...flow.lanes.map((l) => ({ key: l, group: 'departments' as const, label: `${l} team`, name: l })),
  ...flowPeopleSteps(flow, who).map((st) => ({ key: st.id, group: 'people' as const, label: `${(who[st.id] ?? st.who) === 'approve' ? 'Approves' : 'Does'}: ${st.name}`, name: '', deptKey: flow.lanes[st.lane] })),
  ...flowTools(flow).map((t) => ({ key: t, group: 'tools' as const, label: `${t} · ${flow.steps.filter((st) => st.tool === t).map((st) => st.name.toLowerCase()).join(', ')}`, name: t })),
];
export const agentFitRows = (ex: AgentExample): FitRow[] => [
  { key: ex.team, group: 'departments', label: `${ex.team} team`, name: ex.team },
  { key: 'escalate', group: 'people', label: `${ex.approves ? 'Approves and takes hand-overs' : 'Takes hand-overs'} (${ex.escalatesTo})`, name: ex.escalatesTo, deptKey: ex.team },
  ...ex.systems.map((sy) => ({ key: sy.name, group: 'tools' as const, label: `${sy.name} · ${sy.detail}`, name: sy.name })),
];
const fitNote = 'Matched to what’s already on your Company Map: pick the tool or board each step uses, and which table, sheet or group in it. Only “Add new” makes something new.';

const LEVEL = { Simple: 'text-emerald-700 bg-emerald-50', Medium: 'text-amber-700 bg-amber-50', Advanced: 'text-violet-700 bg-violet-50' } as const;

// One example agent: what it does, its worked example run step by step, and the choices before adding it
export function AgentExampleCard({ ex, model, canAdd, onAdd, onChange, onOpen, startOpen }: { ex: AgentExample; model: CompanyModel; canAdd: boolean; onAdd?: (ex: AgentExample, choice: AgentChoice) => Promise<void>; onChange?: (text: string) => void; onOpen?: OpenMine; startOpen?: boolean }) {
  const [open, setOpen] = useState(!!startOpen);
  const [write, setWrite] = useState<Record<string, boolean>>(() => Object.fromEntries(ex.systems.map((s) => [s.name, s.access === 'write'])));
  const [approves, setApproves] = useState(ex.approves);
  const [run, setRun] = useState(-1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [fit, setFit] = useState<Fit | null>(null);
  const [already, setAlready] = useState<string | null>(null);
  useEffect(() => {
    if (run < 0 || run > ex.example.steps.length) return;
    const t = setTimeout(() => setRun((r) => r + 1), 800);
    return () => clearTimeout(t);
  }, [run, ex.example.steps.length]);
  const finished = run > ex.example.steps.length;

  if (!open)
    return (
      <button onClick={() => setOpen(true)} className="w-full text-left rounded-lg border border-slate-200 bg-white p-3 hover:border-slate-400 transition-colors">
        <div className="flex items-center gap-2">
          <Bot className="w-4 h-4 shrink-0 text-violet-600" />
          <span className="text-[13px] font-semibold text-slate-900 truncate">{ex.name}</span>
          <span className={`ml-auto shrink-0 rounded px-1.5 py-px text-[10.5px] font-medium ${LEVEL[ex.level]}`}>{ex.level}</span>
        </div>
        <p className="mt-1 text-[12px] leading-snug text-slate-500 line-clamp-2">{ex.purpose}</p>
      </button>
    );

  return (
    <div className="rounded-lg border border-slate-300 bg-white p-4 sm:col-span-2">
      <div className="flex items-start gap-2">
        <Bot className="w-4 h-4 mt-0.5 shrink-0 text-violet-600" />
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[14px] font-semibold text-slate-900">{ex.name}</span>
            <span className={`rounded px-1.5 py-px text-[10.5px] font-medium ${LEVEL[ex.level]}`}>{ex.level}</span>
            <span className="text-[11.5px] text-slate-500">{ex.team}</span>
          </div>
          <p className="mt-0.5 text-[12.5px] text-slate-600">{ex.purpose}</p>
        </div>
        <button onClick={() => setOpen(false)} aria-label="Close" className="ml-auto p-1 rounded text-slate-400 hover:text-slate-900">
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="mt-3 grid gap-4 md:grid-cols-2">
        {/* See it work */}
        <div className="rounded-lg bg-slate-50 border border-slate-200 p-3">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium uppercase tracking-wider text-slate-500">See it work</span>
            <button onClick={() => setRun(0)} className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11.5px] font-medium text-slate-700 hover:border-slate-400">
              {finished ? <RotateCcw className="w-3 h-3" /> : <Play className="w-3 h-3" />} {finished ? 'Again' : 'Run example'}
            </button>
          </div>
          <p className="mt-2 text-[12px] text-slate-500">When: {ex.trigger}</p>
          <p className="mt-1 text-[12.5px] text-slate-800">{ex.example.input}</p>
          <ol className="mt-2 space-y-1">
            {ex.example.steps.map((s, i) => (
              <li key={s} className={`flex items-center gap-2 text-[12px] transition-opacity ${run > i ? 'opacity-100 text-slate-800' : run === i ? 'opacity-100 text-slate-500' : 'opacity-40 text-slate-500'}`}>
                <span className={`w-4 h-4 shrink-0 rounded-full grid place-items-center text-[9.5px] ${run > i ? 'bg-emerald-500 text-white' : 'border border-slate-300'}`}>{run > i ? <Check className="w-2.5 h-2.5" /> : i + 1}</span>
                {s}
              </li>
            ))}
          </ol>
          {run >= ex.example.steps.length && (
            <p className="mt-2 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-1.5 text-[12px] text-emerald-900">
              {approves ? `Waits for ${ex.escalatesTo} to approve · ` : ''}
              {ex.example.output}
            </p>
          )}
        </div>

        {/* Make it yours */}
        <div>
          <span className="text-[11px] font-medium uppercase tracking-wider text-slate-500">What it can use</span>
          <ul className="mt-1.5 space-y-1">
            {ex.systems.map((s) => (
              <li key={s.name} className="flex items-center gap-2 text-[12.5px]">
                <span className="text-slate-900 font-medium">{s.name}</span>
                <span className="text-slate-500 text-[11.5px] truncate">{s.detail}</span>
                <span className="ml-auto inline-flex shrink-0 rounded-md border border-slate-200 p-0.5 text-[11px]">
                  {(['read', 'write'] as const).map((a) => (
                    <button key={a} onClick={() => setWrite((w) => ({ ...w, [s.name]: a === 'write' }))} className={`px-1.5 py-0.5 rounded ${(write[s.name] ? 'write' : 'read') === a ? 'bg-slate-900 text-white' : 'text-slate-500'}`}>
                      {a === 'read' ? 'Read' : 'Change'}
                    </button>
                  ))}
                </span>
              </li>
            ))}
          </ul>
          <label className="mt-3 flex items-start gap-2 text-[12.5px] text-slate-700">
            <input type="checkbox" checked={approves} onChange={(e) => setApproves(e.target.checked)} className="mt-0.5" />
            <span>
              {ex.escalatesTo} approves before it sends or changes anything
            </span>
          </label>
          <p className="mt-2 text-[12px] text-slate-500">Hands anything it can’t do to: {ex.escalatesTo}</p>
          <details className="mt-2 text-[12px] text-slate-600">
            <summary className="cursor-pointer text-slate-500">Its instructions</summary>
            <p className="mt-1 leading-relaxed">{ex.instructions}</p>
          </details>
          <div className="mt-3 flex flex-wrap gap-2">
            {canAdd && onAdd && !fit && (
              <button className={`${primaryBtn} inline-flex items-center gap-1.5`} onClick={() => {
                const mine = haveAgent(model, ex);
                if (mine) setAlready(mine.id);
                else setFit(suggestAgentFit(model, ex));
              }}>
                <Check className="w-3.5 h-3.5" /> Add to my agents
              </button>
            )}
            {onChange && (
              <button className={`${ghostBtn} inline-flex items-center gap-1.5`} onClick={() => onChange(`${ex.name}: ${ex.purpose} ${ex.instructions}`)}>
                <Pencil className="w-3.5 h-3.5" /> Describe my own version
              </button>
            )}
          </div>
        </div>
      </div>
      {already && <AlreadyHave name={ex.name} kind="agents" onOpen={() => onOpen?.('agent', already)} onClose={() => setAlready(null)} />}
      {fit && onAdd && (
        <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-3.5">
          <h3 className="text-[13px] font-semibold text-slate-900">Fits into your company</h3>
          <p className="mt-0.5 mb-3 text-[12px] text-slate-500">{fitNote}</p>
          <FitPanel model={model} rows={agentFitRows(ex)} fit={fit} setFit={setFit} />
          {error && <p className="mt-2 text-[12px] text-rose-700">{error}</p>}
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              className={`${primaryBtn} inline-flex items-center gap-1.5`}
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                setError('');
                try {
                  await onAdd(ex, { write, approves, fit });
                } catch (e) {
                  setError((e as Error).message);
                  setBusy(false);
                }
              }}
            >
              <Check className="w-3.5 h-3.5" /> Add to my agents and map
            </button>
            <button className={ghostBtn} onClick={() => setFit(null)}>
              Back
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

interface Props {
  model: CompanyModel;
  tab: ExamplesTab;
  focusId?: string;
  canApply: boolean;
  demoNote?: React.ReactNode;
  onAddFlow: (flow: Flow, who: Record<string, Who>, schedule: Schedule, fit: Fit) => Promise<void>;
  onAddAgent: (ex: AgentExample, choice: AgentChoice) => Promise<void>;
  onChangeAgent: (text: string) => void;
  onOpen: OpenMine;
  onClose: () => void;
}

export function ExamplesDialog({ model, tab: start, focusId, canApply, demoNote, onAddFlow, onAddAgent, onChangeAgent, onOpen, onClose }: Props) {
  const [tab, setTab] = useState<ExamplesTab>(start);
  // An example automation on its way to the map: where it fits first
  const [pending, setPending] = useState<{ flow: Flow; who: Record<string, Who>; schedule: Schedule; fit: Fit } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [already, setAlready] = useState<{ id: string; name: string } | null>(null);
  const fitBox = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (pending) fitBox.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [pending]);
  const rows = useMemo(() => (pending ? flowFitRows(pending.flow, pending.who) : []), [pending]);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [onClose]);
  const tabs: { id: ExamplesTab; label: string; icon: React.ElementType }[] = [
    { id: 'automations', label: `Automations (${AUTOMATION_LIBRARY.length})`, icon: Zap },
    { id: 'agents', label: `AI agents (${AGENT_LIBRARY.length})`, icon: Bot },
  ];
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center p-4 sm:p-8 bg-[rgba(8,12,22,0.45)]" onMouseDown={onClose}>
      <div role="dialog" aria-label="Library" className="w-full max-w-5xl max-h-full flex flex-col rounded-xl border border-slate-200 bg-white shadow-lg" onMouseDown={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-4 px-5 pt-4 border-b border-slate-200 shrink-0">
          <div className="pb-3">
            <h2 className="text-[15px] font-semibold text-slate-900">{tab === 'automations' ? 'Automation library' : 'Agent library'}</h2>
            <p className="text-[12px] text-slate-500">Try one, change it, then add it. Nothing changes on your map until you add it.</p>
          </div>
          <button onClick={onClose} aria-label="Close" className="ml-auto mb-3 p-1 rounded text-slate-500 hover:text-slate-900 hover:bg-slate-100">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div role="tablist" className="flex gap-5 px-5 border-b border-slate-200 shrink-0">
          {tabs.map((t) => (
            <button key={t.id} role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)} className={`-mb-px py-2.5 inline-flex items-center gap-1.5 text-[13px] border-b-2 ${tab === t.id ? 'border-slate-900 text-slate-900 font-semibold' : 'border-transparent text-slate-500 hover:text-slate-800'}`}>
              <t.icon className="w-3.5 h-3.5" /> {t.label}
            </button>
          ))}
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto p-5">
          {demoNote}
          {tab === 'automations' ? (
            <>
              <p className="mb-3 text-[12.5px] text-slate-500">Pick one along the top. Click a step to change who does it, or say what to change.</p>
              <WorkflowExplorer
                flows={AUTOMATION_LIBRARY}
                initialFlowId={focusId && AUTOMATION_LIBRARY.some((f) => f.id === focusId) ? focusId : 'lib-enquiry'}
                tag=""
                resetLabel="Reset"
                onUse={
                  canApply
                    ? (flow, who, schedule) => {
                        setError('');
                        const mine = haveFlow(model, flow);
                        if (mine) return setPending(null), setAlready({ id: mine.id, name: flow.title });
                        setAlready(null);
                        setPending({ flow, who, schedule, fit: suggestFlowFit(model, flow, who) });
                      }
                    : undefined
                }
                useLabel="Add to my map"
              />
              {already && <AlreadyHave name={already.name} kind="automations" onOpen={() => onOpen('automation', already.id)} onClose={() => setAlready(null)} />}
              {pending && (
                <div ref={fitBox} className="mt-4 rounded-lg border border-slate-300 bg-slate-50 p-4">
                  <h3 className="text-[13.5px] font-semibold text-slate-900">Fits into your company: {pending.flow.title}</h3>
                  <p className="mt-0.5 mb-3 text-[12px] text-slate-500">{fitNote}</p>
                  <FitPanel model={model} rows={rows} fit={pending.fit} setFit={(fit) => setPending({ ...pending, fit })} />
                  {error && <p className="mt-2 text-[12px] text-rose-700">{error}</p>}
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      className={`${primaryBtn} inline-flex items-center gap-1.5`}
                      disabled={busy}
                      onClick={async () => {
                        setBusy(true);
                        setError('');
                        try {
                          await onAddFlow(pending.flow, pending.who, pending.schedule, pending.fit);
                        } catch (e) {
                          setError((e as Error).message);
                        } finally {
                          setBusy(false);
                        }
                      }}
                    >
                      <Check className="w-3.5 h-3.5" /> Add to my map
                    </button>
                    <button className={`${ghostBtn} inline-flex items-center gap-1.5`} onClick={() => setPending(null)}>
                      <ArrowLeft className="w-3.5 h-3.5" /> Back
                    </button>
                  </div>
                </div>
              )}
            </>
          ) : (
            <>
              <p className="mb-3 text-[12.5px] text-slate-500">Open one to see it work on an example, choose what it may change, then add it.</p>
              <div className="grid gap-3 sm:grid-cols-2">
                {AGENT_LIBRARY.map((ex) => (
                  <AgentExampleCard key={ex.id} ex={ex} model={model} onOpen={onOpen} startOpen={ex.id === focusId} canAdd={canApply} onAdd={onAddAgent} onChange={onChangeAgent} />
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

// The few examples always shown under a list, and the button for the rest
export function ExampleStrip({ tab, onOpen }: { tab: ExamplesTab; onOpen: (tab: ExamplesTab, focusId?: string) => void }) {
  const items = tab === 'automations' ? AUTOMATION_LIBRARY.slice(0, 4).map((f) => ({ id: f.id, name: f.title, level: f.size, about: f.blurb })) : AGENT_LIBRARY.slice(0, 4).map((a) => ({ id: a.id, name: a.name, level: a.level, about: a.purpose }));
  const Icon = tab === 'automations' ? Zap : Bot;
  return (
    <section>
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-[13px] font-semibold text-slate-800">From the {tab === 'automations' ? 'automation' : 'agent'} library</h2>
        <button onClick={() => onOpen(tab)} className="text-[12.5px] font-medium text-slate-700 underline underline-offset-2 hover:text-slate-900">
          Open the {tab === 'automations' ? 'automation' : 'agent'} library
        </button>
      </div>
      <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {items.map((it) => (
          <button key={it.id} onClick={() => onOpen(tab, it.id)} className="text-left rounded-lg border border-dashed border-slate-300 bg-white p-3 hover:border-slate-500 hover:border-solid">
            <div className="flex items-center gap-1.5">
              <Icon className={`w-3.5 h-3.5 shrink-0 ${tab === 'automations' ? 'text-sky-600' : 'text-violet-600'}`} />
              <span className="text-[12.5px] font-semibold text-slate-900 truncate">{it.name}</span>
            </div>
            <p className="mt-1 text-[11.5px] leading-snug text-slate-500 line-clamp-2">{it.about}</p>
            <span className="mt-1.5 inline-block text-[10.5px] text-slate-400">{it.level} · Try it</span>
          </button>
        ))}
      </div>
    </section>
  );
}
