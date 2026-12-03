// Examples (user, 2026-12-03): one pop-up, opened from the Automations and AI Agents areas, with example automations
// and example agents to try. Automations run in the lane view (change who does a step, when it runs, or say what to
// change); agents run their worked example step by step and can be changed (what they may change, whether a person
// approves). Either can be added to the map, where it starts as a draft.
import React, { useEffect, useState } from 'react';
import { Bot, Check, Pencil, Play, RotateCcw, X, Zap } from 'lucide-react';
import type { CompanyModel } from '../../lib/companyModel';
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
export async function addFlowExample(model: CompanyModel, store: MapStore, commit: Commit, flow: Flow, who: Record<string, Who>, schedule: Schedule): Promise<Added> {
  const { ops, workflowId } = flowToOps(model, flow, who, schedule, store.actor);
  await commit(ops, `Added the "${flow.title}" automation from the examples`);
  const agents = ops.filter((o) => o.after && 'kind' in o.after && o.after.kind === 'agent').length;
  return { text: `Added “${flow.title}” to your map${agents ? `, with ${agents} draft agent${agents === 1 ? '' : 's'}` : ''}.`, workflowId };
}
export async function addAgentExample(model: CompanyModel, store: MapStore, commit: Commit, ex: AgentExample, choice: { write: Record<string, boolean>; approves: boolean }): Promise<Added> {
  const { ops, agentId } = agentToOps(model, ex, choice, store.actor);
  await commit(ops, `Added the "${ex.name}" agent from the examples (draft)`);
  return { text: `Added “${ex.name}” to your agents as a draft. Test it, then an owner or admin approves it.`, agentId };
}

const LEVEL = { Simple: 'text-emerald-700 bg-emerald-50', Medium: 'text-amber-700 bg-amber-50', Advanced: 'text-violet-700 bg-violet-50' } as const;

// One example agent: what it does, its worked example run step by step, and the choices before adding it
export function AgentExampleCard({ ex, canAdd, onAdd, onChange, startOpen }: { ex: AgentExample; canAdd: boolean; onAdd?: (ex: AgentExample, choice: { write: Record<string, boolean>; approves: boolean }) => Promise<void>; onChange?: (text: string) => void; startOpen?: boolean }) {
  const [open, setOpen] = useState(!!startOpen);
  const [write, setWrite] = useState<Record<string, boolean>>(() => Object.fromEntries(ex.systems.map((s) => [s.name, s.access === 'write'])));
  const [approves, setApproves] = useState(ex.approves);
  const [run, setRun] = useState(-1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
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
          {error && <p className="mt-2 text-[12px] text-rose-700">{error}</p>}
          <div className="mt-3 flex flex-wrap gap-2">
            {canAdd && onAdd && (
              <button
                className={`${primaryBtn} inline-flex items-center gap-1.5`}
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  setError('');
                  try {
                    await onAdd(ex, { write, approves });
                  } catch (e) {
                    setError((e as Error).message);
                    setBusy(false);
                  }
                }}
              >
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
    </div>
  );
}

interface Props {
  tab: ExamplesTab;
  focusId?: string;
  canApply: boolean;
  demoNote?: React.ReactNode;
  onAddFlow: (flow: Flow, who: Record<string, Who>, schedule: Schedule) => Promise<void>;
  onAddAgent: (ex: AgentExample, choice: { write: Record<string, boolean>; approves: boolean }) => Promise<void>;
  onChangeAgent: (text: string) => void;
  onClose: () => void;
}

export function ExamplesDialog({ tab: start, focusId, canApply, demoNote, onAddFlow, onAddAgent, onChangeAgent, onClose }: Props) {
  const [tab, setTab] = useState<ExamplesTab>(start);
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
      <div role="dialog" aria-label="Examples" className="w-full max-w-5xl max-h-full flex flex-col rounded-xl border border-slate-200 bg-white shadow-lg" onMouseDown={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-4 px-5 pt-4 border-b border-slate-200 shrink-0">
          <div className="pb-3">
            <h2 className="text-[15px] font-semibold text-slate-900">Examples</h2>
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
              <WorkflowExplorer flows={AUTOMATION_LIBRARY} initialFlowId={focusId && AUTOMATION_LIBRARY.some((f) => f.id === focusId) ? focusId : 'lib-enquiry'} tag="" resetLabel="Reset" onUse={canApply ? onAddFlow : undefined} useLabel="Add to my map" />
            </>
          ) : (
            <>
              <p className="mb-3 text-[12.5px] text-slate-500">Open one to see it work on an example, choose what it may change, then add it.</p>
              <div className="grid gap-3 sm:grid-cols-2">
                {AGENT_LIBRARY.map((ex) => (
                  <AgentExampleCard key={ex.id} ex={ex} startOpen={ex.id === focusId} canAdd={canApply} onAdd={onAddAgent} onChange={onChangeAgent} />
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
        <h2 className="text-[13px] font-semibold text-slate-800">Examples</h2>
        <button onClick={() => onOpen(tab)} className="text-[12.5px] font-medium text-slate-700 underline underline-offset-2 hover:text-slate-900">
          See all {tab === 'automations' ? 'automation' : 'agent'} examples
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
