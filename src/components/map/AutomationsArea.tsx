// The Company Map's Automations area (user, 2026-12-03): describe an automation and Corprax cooks it from how the
// company works (or suggests one when the box is empty), shows it in the lane view to try and change, and applies it
// to the map; the company's own automations, changeable the same way; and a library from simple to complex. Every
// change is a normal map change (audited, undoable), so new workflows and draft agents appear on the Company Map.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Loader2, Map as MapIcon, Sparkles, X } from 'lucide-react';
import type { CompanyModel } from '../../lib/companyModel';
import { addedIds, askMap, replyToOps } from '../../lib/mapAgent';
import { applyOps, describeOps, type ChangeOp } from '../../lib/modelChanges';
import type { MapStore } from '../../lib/modelStore';
import { automationsOf, flowToOps, flowsFromModel, whoChangeOps, type Schedule } from '../../lib/workflowLanes';
import { AUTOMATION_LIBRARY } from '../../data/automationLibrary';
import { WorkflowExplorer, type Flow, type Who } from '../WorkflowExplorer';
import { ghostBtn, primaryBtn } from './EntityForms';

interface Props {
  model: CompanyModel;
  store: MapStore;
  canEdit: boolean;
  demo: boolean;
  companyName: string;
  commit: (ops: ChangeOp[], summary?: string) => Promise<unknown>;
  onShowOnMap: (workflowId: string) => void;
  onLeaveDemo: () => void;
}

// What the AI is asked: a new workflow on the map, in the shape the lane view reads
const brief = (text: string, hasMap: boolean) =>
  [
    text.trim()
      ? `Create this automation on our map: ${text.trim()}`
      : hasMap
        ? 'Suggest one useful automation for us, based on how we already work (our departments, tools and workflows), and create it on our map.'
        : 'Suggest one useful, common automation for a small business and create it on our map.',
    hasMap ? 'Fit it to our existing departments, people and tools where they match.' : '',
    'Add it as a new workflow: an event that starts it (say if it runs on a schedule), then each step in order as a task, decision or approval in the right department, joined by control links;',
    'an AI agent for each step an agent should do, linked to that step with a task link ("does", or "drafts" when a person approves);',
    'and the systems each step uses, with data links. Keep a person approving anything that moves money or speaks for the company. Keep it short: 3 to 8 steps.',
  ]
    .filter(Boolean)
    .join(' ');

export function AutomationsArea({ model, store, canEdit, demo, companyName, commit, onShowOnMap, onLeaveDemo }: Props) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [question, setQuestion] = useState('');
  const [draft, setDraft] = useState<{ ops: ChangeOp[]; flows: Flow[]; preview: CompanyModel; reply: string } | null>(null);
  const [done, setDone] = useState<{ text: string; workflowId?: string } | null>(null);
  const mine = useMemo(() => automationsOf(model), [model]);
  const canApply = canEdit && !demo;
  // Where the outcome shows: brought into view when something is added from further down the page
  const top = useRef<HTMLElement>(null);
  useEffect(() => {
    if (done || error) top.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [done, error]);

  const create = async () => {
    setBusy(true);
    setError('');
    setQuestion('');
    setDraft(null);
    setDone(null);
    try {
      const r = await askMap(brief(text, model.nodes.length > 0), model, companyName);
      if ('error' in r) return setError(r.error);
      if (r.question) return setQuestion(r.question);
      const ops = replyToOps(model, r, store.actor);
      if (!ops.length) return setError(r.reply || 'Corprax couldn’t make an automation from that. Say what should start it and what should happen.');
      const preview = applyOps(model, ops);
      const added = new Set(addedIds(ops));
      const all = flowsFromModel(preview);
      const flows = all.filter((f) => added.has(f.id)).length ? all.filter((f) => added.has(f.id)) : all.filter((f) => f.steps.some((s) => added.has(s.id)));
      setDraft({ ops, flows, preview, reply: r.reply });
    } finally {
      setBusy(false);
    }
  };

  // The AI's draft, plus whatever was changed in the view before applying
  const applyDraft = async (flow: Flow | undefined, who: Record<string, Who>, schedule: Schedule) => {
    if (!draft) return;
    const extra = flow ? whoChangeOps(draft.preview, flow, who, schedule, store.actor) : [];
    try {
      await commit([...draft.ops, ...extra], `Added an automation${flow ? `: "${flow.title}"` : ''}`);
      setDone({ text: `Added “${flow?.title ?? 'the automation'}” to your map. Its agents start as drafts until someone approves them.`, workflowId: flow?.id });
      setDraft(null);
      setText('');
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const addFromLibrary = async (flow: Flow, who: Record<string, Who>, schedule: Schedule) => {
    try {
      const { ops, workflowId } = flowToOps(model, flow, who, schedule, store.actor);
      await commit(ops, `Added the "${flow.title}" automation from the library`);
      setDone({ text: `Added “${flow.title}” to your map, with ${ops.filter((o) => o.after && 'kind' in o.after && o.after.kind === 'agent').length} draft agent(s).`, workflowId });
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const saveMine = async (flow: Flow, who: Record<string, Who>, schedule: Schedule) => {
    const ops = whoChangeOps(model, flow, who, schedule, store.actor);
    if (!ops.length) return setDone({ text: `No changes to save in “${flow.title}”.`, workflowId: flow.id });
    try {
      await commit(ops, `Changed the "${flow.title}" automation`);
      setDone({ text: `Saved “${flow.title}” on your map: ${describeOps(ops)}.`, workflowId: flow.id });
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const demoNote = demo && (
    <p className="mt-2 text-[12px] text-amber-800">
      You’re looking at the demo company, which can’t be changed.{' '}
      <button className="underline underline-offset-2" onClick={onLeaveDemo}>
        Switch to your company
      </button>{' '}
      to apply automations.
    </p>
  );

  return (
    <div className="space-y-8">
      {/* Create: the main way in */}
      <section ref={top} className="rounded-xl border border-slate-200 bg-white p-5 scroll-mt-4">
        <h2 className="text-[15px] font-semibold text-slate-900">Create an automation</h2>
        <p className="mt-0.5 text-[12.5px] text-slate-500">
          Say what should happen. Corprax builds it around how your company already works, you try it, then apply it to your map. Leave it empty and Corprax suggests one.
        </p>
        <form
          className="mt-3"
          onSubmit={(e) => {
            e.preventDefault();
            void create();
          }}
        >
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={3}
            aria-label="Describe an automation"
            placeholder="e.g. When an invoice is 7 days late, remind the client by email. I approve before it’s sent. After 3 reminders, tell the account manager."
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-[13.5px] text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-slate-400"
          />
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <button className={`${primaryBtn} inline-flex items-center gap-1.5`} disabled={busy}>
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />} {busy ? 'Building it…' : text.trim() ? 'Create' : 'Suggest one for us'}
            </button>
            <span className="text-[11.5px] text-slate-400">Nothing changes on your map until you apply it.</span>
          </div>
        </form>
        {demoNote}
        {error && <p className="mt-3 text-[12.5px] text-rose-700">{error}</p>}
        {question && (
          <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-[13px] text-slate-800">
            <p>{question}</p>
            <p className="mt-1 text-[11.5px] text-slate-500">Add the answer to your description above and press Create again.</p>
          </div>
        )}
        {done && (
          <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-[13px] text-emerald-900">
            <Check className="w-4 h-4" /> {done.text}
            {done.workflowId && (
              <button className="ml-auto inline-flex items-center gap-1 text-[12.5px] font-medium underline-offset-2 hover:underline" onClick={() => onShowOnMap(done.workflowId!)}>
                <MapIcon className="w-3.5 h-3.5" /> See it on the map
              </button>
            )}
          </div>
        )}
        {draft && (
          <div className="mt-4">
            {draft.reply && <p className="mb-2 text-[13px] text-slate-700">{draft.reply}</p>}
            {draft.flows.length ? (
              <WorkflowExplorer
                flows={draft.flows}
                tag="Draft"
                resetLabel="As drafted"
                onUse={canApply ? (f, who, sch) => void applyDraft(f, who, sch) : undefined}
                useLabel="Apply to my map"
              />
            ) : (
              <p className="rounded-lg border border-slate-200 px-3 py-2 text-[13px] text-slate-700">{describeOps(draft.ops)}</p>
            )}
            <div className="mt-2 flex flex-wrap gap-2">
              {canApply && !draft.flows.length && (
                <button className={primaryBtn} onClick={() => void applyDraft(undefined, {}, { when: 'event', days: 3, time: '9:00' })}>
                  Apply to my map
                </button>
              )}
              <button className={`${ghostBtn} inline-flex items-center gap-1.5`} onClick={() => setDraft(null)}>
                <X className="w-3.5 h-3.5" /> Discard
              </button>
              <button className={ghostBtn} onClick={() => void create()} disabled={busy}>
                Try again
              </button>
            </div>
          </div>
        )}
      </section>

      {/* The company's own */}
      <section>
        <h2 className="text-[15px] font-semibold text-slate-900">{demo ? 'The demo company’s automations' : 'Your automations'}</h2>
        <p className="mt-0.5 mb-3 text-[12.5px] text-slate-500">
          {mine.length
            ? 'Workflows where an AI agent does or drafts a step. Change who does each step or when it runs, then save it to the map.'
            : 'None yet. Create one above, or add one from the library below.'}
        </p>
        {mine.length > 0 && (
          <WorkflowExplorer
            key={`mine-${model.version}`}
            flows={mine}
            tag={demo ? 'Demo data' : ''}
            resetLabel="As saved"
            onUse={canApply ? (f, who, sch) => void saveMine(f, who, sch) : undefined}
            useLabel="Save to my map"
          />
        )}
      </section>

      {/* Library */}
      <section>
        <h2 className="text-[15px] font-semibold text-slate-900">Library</h2>
        <p className="mt-0.5 mb-3 text-[12.5px] text-slate-500">Ready-made automations, simple to complex. Try them: change any step, or say what you want different. Then add one to your map.</p>
        <WorkflowExplorer flows={AUTOMATION_LIBRARY} initialFlowId="lib-enquiry" tag="Library" resetLabel="Reset" onUse={canApply ? (f, who, sch) => void addFromLibrary(f, who, sch) : undefined} />
        {demoNote}
      </section>
    </div>
  );
}
