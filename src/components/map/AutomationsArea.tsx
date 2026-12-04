// The Company Map's Automations area (user, 2026-12-03): describe an automation and Corprax cooks it from how the
// company works (or suggests one when the box is empty), shows it in the lane view to try and change, and applies it
// to the map; the company's own automations, changeable the same way; and a library from simple to complex. Every
// change is a normal map change (audited, undoable), so new workflows and draft agents appear on the Company Map.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Loader2, Map as MapIcon, MessageSquareText, Sparkles, Trash2, X, Zap } from 'lucide-react';
import type { CompanyModel } from '../../lib/companyModel';
import { addedIds, askMap, compactOps, replyToOps } from '../../lib/mapAgent';
import { addEdgeOp, applyOps, createEdge, describeOps, invertOps, type ChangeOp } from '../../lib/modelChanges';
import type { MapStore } from '../../lib/modelStore';
import { agentsOnlyIn, automationsOf, deleteAutomationOps, flowsFromModel, whoChangeOps, type Schedule } from '../../lib/workflowLanes';
import { WorkflowExplorer, type Flow, type Who } from '../WorkflowExplorer';
import { ghostBtn, primaryBtn } from './EntityForms';
import { Checklist, Popup, NotWorking } from './Popup';
import { useCollection } from './SimulationsArea';
import type { Connection } from '../../lib/integrations';
import { checklist, toolsUsed, type CheckItem } from '../../lib/flowHealth';
import { FixDialog } from './ChecklistFix';
import { nodeById } from '../../lib/companyModel';
import { RunSettingsPanel } from './RunSettingsPanel';
import { EditChat, type EditTurn } from './EditChat';
import { readRunSettings, runChecks, runSettingsOps, type RunSettings } from '../../lib/runSettings';
import { whenText } from '../../lib/schedule';
import { ExampleStrip, ExamplesDialog, addAgentExample, addFlowExample, type ExamplesTab } from './ExamplesDialog';

interface Props {
  model: CompanyModel;
  store: MapStore;
  canEdit: boolean;
  demo: boolean;
  companyName: string;
  commit: (ops: ChangeOp[], summary?: string) => Promise<unknown>;
  onShowOnMap: (workflowId: string) => void;
  onLeaveDemo: () => void;
  // A description from the home chat: typed in and built straight away
  preset?: { text: string; nonce: number };
  // An example agent's "Describe my own version": opens the AI Agents area with it typed in
  onAgentText: (text: string) => void;
  // Open one of the company's agents (from "You already have it" in the examples)
  onAgentOpen: (id: string) => void;
  // A draft agent was just added from the library: open it in the Agent Studio
  onAgentMade: (id: string) => void;
  // Workflows and agents that can't work (a tool they use isn't connected), with the missing tools; and where to connect
  broken: Map<string, string[]>;
  onConnect: () => void;
  isAdmin: boolean;
  // Open an agent's tests (Simulations)
  onTestAgent: (id: string) => void;
}

// What the AI is asked: a new workflow on the map, in the shape the lane view reads
const brief = (text: string, hasMap: boolean) =>
  [
    `Create this automation on our map: ${text.trim()}`,
    hasMap ? 'Use our existing departments, people, roles, tools and Project manager boards (kind board, and their groups) by their exact names wherever they fit, and link each step to the person or role who does or approves it; add something new only when nothing on our map fits.' : '',
    'Add it as a new workflow: an event that starts it (if it runs on a schedule, name the event with exactly when, e.g. "Every Monday and Tuesday at 9:00"; when something new in a tool starts it, like a new row in Excel, link the event to that tool with a data link), then each step in order as a task, decision or approval in the right department, joined by control links;',
    'an AI agent for each step an agent should do, linked to that step with a task link ("does", or "drafts" when a person approves);',
    'and the systems each step uses, with data links. Keep a person approving anything that moves money or speaks for the company. Keep it short: 3 to 8 steps.', text.trim() ? 'In your reply, say when it runs exactly as asked: every day of the week named ("every Monday and Tuesday"), never just the first.' : '',
  ]
    .filter(Boolean)
    .join(' ');

// What the AI is asked when an automation is changed by saying it: all of the message, nothing else
const editBrief = (title: string, id: string, text: string) =>
  [
    `Change the automation "${title}" (workflow id ${id}) as asked below. Do EVERY part of the message, not just the first, and change nothing else.`,
    'Edit its existing steps by id (updates, removals); add new steps as tasks, decisions or approvals in the right department; to put a step between two others, unlink them and join old → new → next with control links.',
    'Link who does each step with task links (an AI agent: add one, "does", or "drafts" when a person approves) and the tools each step uses with data links. Keep a person approving anything that moves money or speaks for the company.',
    'Fill run for this workflow with everything the message says about when and how it runs: frequency and every weekday named, time, what it watches, what counts as new, match on, where it creates things, fields, duplicates and errors.',
    'In your reply, say in one or two short sentences what you changed.',
    `MESSAGE: ${text}`,
  ].join(' ');

export function AutomationsArea({ model, store, canEdit, demo, companyName, commit, onShowOnMap, onLeaveDemo, preset, onAgentText, onAgentOpen, onAgentMade, broken, onConnect, isAdmin, onTestAgent }: Props) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [question, setQuestion] = useState('');
  type Draft = { ops: ChangeOp[]; flows: Flow[]; preview: CompanyModel; reply: string; prompt: string; rev: number };
  const [draft, setDraft] = useState<Draft | null>(null);
  const [done, setDone] = useState<{ text: string; workflowId?: string } | null>(null);
  const mine = useMemo(() => automationsOf(model), [model]);
  const connections = useCollection<Connection>(store, 'mapConnections');
  // Unsaved changes in the open pop-up's lane view, so its checklist follows them as they're made
  const [unsaved, setUnsaved] = useState<{ flow: Flow; who: Record<string, Who>; schedule: Schedule } | null>(null);
  const withUnsaved = (base: CompanyModel, flowId: string) => {
    if (!unsaved || unsaved.flow.id !== flowId) return base;
    try {
      return applyOps(base, whoChangeOps(base, unsaved.flow, unsaved.who, null, store.actor));
    } catch {
      return base;
    }
  };
  const track = (flow: Flow, who: Record<string, Who>, schedule: Schedule) => setUnsaved({ flow, who, schedule });
  // Unsaved "How it runs" settings in the open pop-up (a draft's are applied with it)
  const [runEdit, setRunEdit] = useState<{ flowId: string; s: RunSettings } | null>(null);
  const runPanel = useRef<HTMLElement>(null);
  // The checklist: tools and set-up, then how it runs (following unsaved edits)
  const checks = (base: CompanyModel, flowId: string, prompt = '') => {
    const m = withUnsaved(base, flowId);
    const run = runEdit?.flowId === flowId ? runEdit.s : readRunSettings(m, flowId, prompt);
    const rank = { problem: 0, warning: 1, ok: 2 } as const;
    return [...checklist(m, flowId, connections), ...runChecks(m, flowId, run)].sort((a, b) => rank[a.state] - rank[b.state]);
  };
  // How it runs as it stands (unsaved edits first)
  const runNow = (base: CompanyModel, flowId: string, prompt = '') => (runEdit?.flowId === flowId ? runEdit.s : readRunSettings(base, flowId, prompt));
  const [runOpen, setRunOpen] = useState(false);
  const onFix = (i: CheckItem) => (i.fix?.type === 'run' ? (setRunOpen(true), setTimeout(() => runPanel.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 0)) : setFixing(i));
  // The checklist item being fixed, in its small pop-up
  const [fixing, setFixing] = useState<CheckItem | null>(null);
  const canApply = canEdit && !demo;
  // The automation open in the pop-up: the new draft, or one of the company's own
  const [openId, setOpenId] = useState<string | null>(null);
  const opened = mine.find((f) => f.id === openId);
  const [examples, setExamples] = useState<{ tab: ExamplesTab; focusId?: string } | null>(null);
  // Deleting the open automation: asked first, with its own agents going too unless unticked
  const [deleting, setDeleting] = useState<{ id: string; withAgents: boolean } | null>(null);
  const remove = async () => {
    if (!deleting) return;
    const flow = mine.find((f) => f.id === deleting.id);
    try {
      await commit(deleteAutomationOps(model, deleting.id, deleting.withAgents), `Deleted the "${flow?.title ?? 'automation'}" automation`);
      setDone({ text: `Deleted “${flow?.title ?? 'the automation'}” and removed it from your map.` });
      setDeleting(null);
      setOpenId(null);
    } catch (e) {
      setError((e as Error).message);
    }
  };
  const started = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (!preset || started.current === preset.nonce) return;
    started.current = preset.nonce;
    setText(preset.text);
    void create(preset.text);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preset]);
  // Where the outcome shows: brought into view when something is added from further down the page
  const top = useRef<HTMLElement>(null);
  useEffect(() => {
    if (done || error) top.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [done, error]);

  const create = async (what = text) => {
    if (!what.trim()) return;
    setBusy(true);
    setError('');
    setQuestion('');
    setDraft(null);
    setDone(null);
    try {
      const r = await askMap(brief(what, model.nodes.length > 0), model, companyName);
      if ('error' in r) return setError(r.error);
      if (r.question) return setQuestion(r.question);
      const ops = replyToOps(model, r, store.actor);
      if (!ops.length) return setError(r.reply || 'Corprax couldn’t make an automation from that. Say what should start it and what should happen.');
      const preview = applyOps(model, ops);
      const added = new Set(addedIds(ops));
      const all = flowsFromModel(preview);
      const flows = all.filter((f) => added.has(f.id)).length ? all.filter((f) => added.has(f.id)) : all.filter((f) => f.steps.some((s) => added.has(s.id)));
      setDraft({ ops, flows, preview, reply: r.reply, prompt: what, rev: 0 });
      setRunEdit(null);
      if (flows.length) setOpenId('draft');
    } finally {
      setBusy(false);
    }
  };

  // The AI's draft, plus whatever was changed in the view before applying
  const applyDraft = async (flow: Flow | undefined, who: Record<string, Who>, schedule: Schedule) => {
    if (!draft) return;
    const extra = flow ? whoChangeOps(draft.preview, flow, who, null, store.actor) : [];
    const run = flow ? runSettingsOps(applyOps(draft.preview, extra), flow.id, runNow(draft.preview, flow.id, draft.prompt)) : [];
    try {
      await commit([...draft.ops, ...extra, ...run], `Added an automation${flow ? `: "${flow.title}"` : ''}`);
      setDone({ text: `Added “${flow?.title ?? 'the automation'}” to your map. Its agents start as drafts until someone approves them.`, workflowId: flow?.id });
      setDraft(null);
      setText('');
      setOpenId(flow?.id ?? null);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  // The pop-up's one Save (pinned in its footer): the lane view's changes and How it runs together
  const [saving, setSaving] = useState(false);
  const saveMine = async (flow: Flow) => {
    const who = unsaved?.flow.id === flow.id ? unsaved.who : null;
    const ops = who ? whoChangeOps(model, flow, who, null, store.actor) : [];
    const run = runEdit?.flowId === flow.id ? runSettingsOps(applyOps(model, ops), flow.id, runEdit.s) : [];
    if (!ops.length && !run.length) return setDone({ text: `No changes to save in “${flow.title}”.`, workflowId: flow.id });
    setSaving(true);
    try {
      await commit([...ops, ...run], `Changed the "${flow.title}" automation`);
      setRunEdit(null);
      setDone({ text: `Saved “${flow.title}” on your map${ops.length ? `: ${describeOps(ops)}` : ''}.`, workflowId: flow.id });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  // The edit chat: changes go straight in (a draft's into the draft), each one undoable
  const [chatOpen, setChatOpen] = useState(false);
  const [undoDrafts, setUndoDrafts] = useState<Draft[]>([]);
  const [undoOps, setUndoOps] = useState<{ ops: ChangeOp[]; title: string }[]>([]);
  useEffect(() => {
    setChatOpen(false);
    setUndoDrafts([]);
    setUndoOps([]);
    setRunOpen(false);
  }, [openId]);
  const sendEdit = async (text: string): Promise<EditTurn> => {
    const isDraft = openId === 'draft' && !!draft;
    const base = isDraft ? draft!.preview : model;
    const flow = isDraft ? draft!.flows[0] : opened;
    if (!flow) return { said: text, reply: 'This automation isn’t open any more.', changed: '', error: true };
    const r = await askMap(editBrief(flow.title, flow.id, text), base, companyName);
    if ('error' in r) return { said: text, reply: r.error, changed: '', error: true };
    if (r.question) return { said: text, reply: r.question, changed: '' };
    const ops = replyToOps(base, r, store.actor);
    if (!ops.length) return { said: text, reply: r.reply || 'Nothing needed changing.', changed: '' };
    setRunEdit(null);
    if (isDraft) {
      const preview = applyOps(base, ops);
      const ids = new Set(draft!.flows.map((f) => f.id));
      const flows = flowsFromModel(preview).filter((f) => ids.has(f.id));
      if (!flows.length) return { said: text, reply: 'That would remove the whole automation. Use Discard for that.', changed: '', error: true };
      setUndoDrafts((u) => [...u, draft!]);
      setDraft({ ...draft!, ops: compactOps([...draft!.ops, ...ops]), preview, flows, rev: draft!.rev + 1 });
    } else {
      await commit(ops, `Changed the "${flow.title}" automation: ${text.slice(0, 80)}`);
      setUndoOps((u) => [...u, { ops, title: flow.title }]);
    }
    return { said: text, reply: r.reply || 'Done.', changed: describeOps(ops) };
  };
  const undoEdit = async () => {
    if (openId === 'draft') {
      const prev = undoDrafts[undoDrafts.length - 1];
      if (!prev) return;
      setUndoDrafts((u) => u.slice(0, -1));
      setDraft({ ...prev, rev: (draft?.rev ?? 0) + 1 });
      setRunEdit(null);
      return;
    }
    const last = undoOps[undoOps.length - 1];
    if (!last) return;
    await commit(invertOps(last.ops), `Undid a change to the "${last.title}" automation`);
    setUndoOps((u) => u.slice(0, -1));
    setRunEdit(null);
  };
  const editBtn = (
    <button className={`${ghostBtn} inline-flex items-center gap-1.5`} onClick={() => setChatOpen(true)}>
      <MessageSquareText className="w-3.5 h-3.5" /> Edit
    </button>
  );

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
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-[15px] font-semibold text-slate-900">Create an automation</h2>
            <p className="mt-0.5 max-w-2xl text-[12.5px] text-slate-500">An automation is a workflow that runs by itself: something starts it, then each step is done by a person, an AI agent or both. Say what should happen and Corprax builds it around how you work.</p>
          </div>
          <button type="button" className={`${ghostBtn} inline-flex items-center gap-1.5`} onClick={() => setExamples({ tab: 'automations' })}>
            <Sparkles className="w-3.5 h-3.5" /> Automation library
          </button>
        </div>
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
            <button className={`${primaryBtn} inline-flex items-center gap-1.5`} disabled={busy || !text.trim()}>
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />} {busy ? 'Building it…' : 'Create'}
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
        {draft && !draft.flows.length && (
          <div className="mt-3">
            <p className="rounded-lg border border-slate-200 px-3 py-2 text-[13px] text-slate-700">{draft.reply || describeOps(draft.ops)}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {canApply && (
                <button className={primaryBtn} onClick={() => void applyDraft(undefined, {}, { when: 'event', days: 3, time: '9:00' })}>
                  Apply to my map
                </button>
              )}
              <button className={ghostBtn} onClick={() => setDraft(null)}>
                Discard
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Every automation the company has: a card each, View opens it */}
      <section>
        <h2 className="text-[13px] font-semibold text-slate-800">
          {demo ? 'Demo company’s' : 'Your'} automations ({mine.length})
        </h2>
        {mine.length ? (
          <div className="mt-2 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {mine.map((f) => {
              const agents = f.steps.filter((st) => st.who === 'agent' || st.who === 'approve').length;
              const missing = broken.get(f.id) ?? [];
              return (
                <div key={f.id} className={`flex items-center gap-3 rounded-lg border bg-white p-3 ${done?.workflowId === f.id ? 'border-sky-300' : 'border-slate-200'}`}>
                  <Zap className="w-4 h-4 shrink-0 text-sky-600" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[13px] font-semibold text-slate-900 truncate">{f.title}</span>
                      {missing.length > 0 && <NotWorking names={missing} short />}
                    </div>
                    <p className="text-[11.5px] text-slate-500 truncate">
                      {f.steps.length - 1} step{f.steps.length === 2 ? '' : 's'} · {agents ? `${agents} by AI` : 'no AI yet'}
                      {f.when && f.when !== 'event' ? ' · scheduled' : ''}
                    </p>
                  </div>
                  <button className={`${ghostBtn} shrink-0`} onClick={() => setOpenId(f.id)}>
                    View
                  </button>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="mt-2 rounded-lg border border-dashed border-slate-300 px-4 py-6 text-center text-[13px] text-slate-500">No automations yet. Describe one above, or start from the library below.</p>
        )}
      </section>

      {/* The new draft, to try and apply */}
      {draft && draft.flows.length > 0 && openId === 'draft' && (
        <Popup
          width="max-w-7xl"
          title={draft.flows[0].title}
          sub={draft.reply || 'What Corprax built from your description. Try it, change any step, then apply it to your map.'}
          badge={<span className="rounded px-1.5 py-px text-[10.5px] font-medium bg-violet-50 text-violet-700">New draft</span>}
          onClose={() => setOpenId(null)}
          footer={
            <>
              {canApply && editBtn}
              <button className={`${ghostBtn} inline-flex items-center gap-1.5`} onClick={() => (setDraft(null), setOpenId(null))}>
                <X className="w-3.5 h-3.5" /> Discard
              </button>
              {canApply && (
                <button
                  className={`${primaryBtn} ml-auto inline-flex items-center gap-1.5`}
                  onClick={() => {
                    const u = unsaved?.flow.id === draft.flows[0].id ? unsaved : null;
                    void applyDraft(u?.flow ?? draft.flows[0], u?.who ?? Object.fromEntries(draft.flows[0].steps.map((st) => [st.id, st.who])), u?.schedule ?? { when: 'event', days: 3, time: '9:00', weekdays: [0] });
                  }}
                >
                  <Check className="w-3.5 h-3.5" /> Apply to my map
                </button>
              )}
            </>
          }
        >
          <WorkflowExplorer key={`draft-${draft.rev}`} flows={draft.flows} tag="Draft" resetLabel="As drafted" onChange={track} talk={false} scheduleNote={whenText(runNow(draft.preview, draft.flows[0].id, draft.prompt))} />
          <div className="mt-5 grid gap-5 lg:grid-cols-[17rem_minmax(0,1fr)] items-start">
            <Checklist items={checks(draft.preview, draft.flows[0].id, draft.prompt)} onFix={onFix} />
            <div className="min-w-0">
              <AutomationFacts model={draft.preview} flowId={draft.flows[0].id} />
              <RunSettingsPanel key={`run-draft-${draft.rev}`} ref={runPanel} model={draft.preview} flowId={draft.flows[0].id} prompt={draft.prompt} canEdit={canApply} open={runOpen} onOpen={setRunOpen} onChange={(s) => setRunEdit({ flowId: draft.flows[0].id, s })} />
            </div>
          </div>
        </Popup>
      )}

      {/* One of the company's own: everything about it, change it, delete it */}
      {opened && (
        <Popup
          width="max-w-7xl"
          title={opened.title}
          sub={opened.blurb}
          badge={(broken.get(opened.id) ?? []).length > 0 ? <NotWorking names={broken.get(opened.id)!} size={18} /> : undefined}
          onClose={() => (setOpenId(null), setDeleting(null))}
          footer={
            <>
              {canApply && editBtn}
              <button className={`${ghostBtn} inline-flex items-center gap-1.5`} onClick={() => (setOpenId(null), onShowOnMap(opened.id))}>
                <MapIcon className="w-3.5 h-3.5" /> See it on the map
              </button>
              {(broken.get(opened.id) ?? []).length > 0 && (
                <button className={ghostBtn} onClick={() => (setOpenId(null), onConnect())}>
                  Connect {broken.get(opened.id)!.length === 1 ? broken.get(opened.id)![0] : 'the tools'}
                </button>
              )}
              {canApply &&
                (deleting?.id === opened.id ? (
                  <span className="ml-auto flex flex-wrap items-center gap-2 text-[12.5px] text-rose-900">
                    {agentsOnlyIn(model, opened.id).length > 0 && (
                      <label className="flex items-center gap-1.5">
                        <input type="checkbox" checked={deleting.withAgents} onChange={(e) => setDeleting({ ...deleting, withAgents: e.target.checked })} />
                        Also delete its {agentsOnlyIn(model, opened.id).length} AI agent{agentsOnlyIn(model, opened.id).length === 1 ? '' : 's'}
                      </label>
                    )}
                    <button className="h-8 px-3 rounded-md bg-rose-600 hover:bg-rose-700 text-[12.5px] font-semibold text-white" onClick={() => void remove()}>
                      Delete it
                    </button>
                    <button className={ghostBtn} onClick={() => setDeleting(null)}>
                      Keep it
                    </button>
                  </span>
                ) : (
                  <button className="ml-auto inline-flex items-center gap-1.5 text-[12.5px] text-slate-500 hover:text-rose-700" onClick={() => setDeleting({ id: opened.id, withAgents: true })}>
                    <Trash2 className="w-3.5 h-3.5" /> Delete
                  </button>
                ))}
              {canApply && deleting?.id !== opened.id && (
                <button className={`${primaryBtn} inline-flex items-center gap-1.5`} disabled={saving} onClick={() => void saveMine(opened)}>
                  {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />} Save
                </button>
              )}
            </>
          }
        >
          <WorkflowExplorer key={`mine-${opened.id}-${model.version}`} flows={[opened]} tag={demo ? 'Demo data' : ''} resetLabel="As saved" onChange={track} talk={false} scheduleNote={whenText(runNow(model, opened.id))} />
          <div className="mt-5 grid gap-5 lg:grid-cols-[17rem_minmax(0,1fr)] items-start">
            <Checklist items={checks(model, opened.id)} onFix={onFix} />
            <div className="min-w-0">
              <AutomationFacts model={model} flowId={opened.id} missing={broken.get(opened.id)} />
              <RunSettingsPanel ref={runPanel} model={model} flowId={opened.id} canEdit={canApply} open={runOpen} onOpen={setRunOpen} onChange={(s) => setRunEdit({ flowId: opened.id, s })} />
            </div>
          </div>
        </Popup>
      )}

      {chatOpen && (opened || (openId === 'draft' && draft)) && (
        <EditChat
          title={`Edit “${openId === 'draft' ? draft!.flows[0].title : opened!.title}”`}
          placeholder="e.g. Run every Monday and Friday at 8:00, add a step where I approve the total, and skip rows already on the board."
          onSend={sendEdit}
          onUndo={undoEdit}
          canUndo={openId === 'draft' ? undoDrafts.length > 0 : undoOps.length > 0}
          onClose={() => setChatOpen(false)}
        />
      )}

      {fixing && <FixDialog item={fixing} ctx={{ model, store, canEdit: canApply, isAdmin, commit, onTest: (id) => (setFixing(null), setOpenId(null), onTestAgent(id)) }} onClose={() => setFixing(null)} />}

      <ExampleStrip tab="automations" onOpen={(tab, focusId) => setExamples({ tab, focusId })} />

      {examples && (
        <ExamplesDialog
          model={model}
          onOpen={(kind, id) => (setExamples(null), kind === 'automation' ? setOpenId(id) : onAgentOpen(id))}
          tab={examples.tab}
          focusId={examples.focusId}
          canApply={canApply}
          demoNote={demoNote}
          onAddFlow={async (flow, who, schedule, fit) => {
            const r = await addFlowExample(model, store, commit, flow, who, schedule, fit);
            setDone(r);
            setOpenId(r.workflowId ?? null);
            setExamples(null);
          }}
          onAddAgent={async (ex, choice) => {
            const r = await addAgentExample(model, store, commit, ex, choice);
            setDone(r);
            setExamples(null);
            if (r.agentId) onAgentMade(r.agentId);
          }}
          onChangeAgent={(t) => (setExamples(null), onAgentText(t))}
          onClose={() => setExamples(null)}
        />
      )}
    </div>
  );
}

// What an automation is made of, from the map: its trigger and schedule, teams, who does the steps, the AI agents
// and the tools, each tool marked when it isn't connected
function AutomationFacts({ model, flowId, missing = [] }: { model: CompanyModel; flowId: string; missing?: string[] }) {
  const wf = nodeById(model, flowId);
  if (!wf) return null;
  const steps = model.nodes.filter((n) => n.workflowId === flowId);
  const trigger = steps.find((n) => n.kind === 'event');
  const doers = model.edges.filter((e) => e.kind === 'task' && steps.some((st) => st.id === e.target)).map((e) => nodeById(model, e.source)).filter(Boolean) as CompanyModel['nodes'];
  const agents = [...new Map(doers.filter((d) => d.kind === 'agent').map((d) => [d.id, d])).values()];
  const people = [...new Map(doers.filter((d) => d.kind !== 'agent').map((d) => [d.id, d])).values()];
  const depts = [...new Set(steps.map((st) => st.departmentId).filter(Boolean) as string[])].map((d) => nodeById(model, d)?.name).filter(Boolean);
  const tools = toolsUsed(model, flowId);
  const Fact = ({ label, children }: { label: string; children: React.ReactNode }) => (
    <div>
      <dt className="text-[10.5px] uppercase tracking-wider text-slate-400">{label}</dt>
      <dd className="mt-0.5 text-[12.5px] text-slate-800">{children}</dd>
    </div>
  );
  return (
    <dl className="mb-4 grid gap-x-6 gap-y-3 rounded-lg border border-slate-200 bg-slate-50 p-3.5 sm:grid-cols-2 lg:grid-cols-3">
      <Fact label="Starts when">{[trigger?.name, wf.metadata.Runs ?? trigger?.metadata.Schedule ?? wf.metadata.Checks].filter(Boolean).join(' · ') || '—'}</Fact>
      <Fact label="Teams">{depts.join(', ') || '—'}</Fact>
      <Fact label="Steps">{steps.filter((st) => st.kind !== 'event').length}</Fact>
      <Fact label="AI agents">{agents.length ? agents.map((a) => `${a.name} (${a.agent?.approval?.state ?? 'draft'})`).join(', ') : 'None'}</Fact>
      <Fact label="People">{people.map((p) => p.name).join(', ') || 'Nobody linked yet'}</Fact>
      <Fact label="Tools">
        {tools.length
          ? tools.map((t, i) => (
              <span key={t.name}>
                {i > 0 && ', '}
                <span className={missing.includes(t.name) ? 'text-rose-700 font-medium' : ''} title={missing.includes(t.name) ? 'Not connected' : 'Connected'}>
                  {t.name}
                  {missing.includes(t.name) ? ' (not connected)' : ''}
                </span>
              </span>
            ))
          : '—'}
      </Fact>
    </dl>
  );
}
