// The Company Map's Automations area, made simple (user, 2026-12-05: "simple like make.com"). A list of the company's
// automations as cards and one "New automation" button; each opens the node builder (FlowBuilder): a trigger, named
// steps joined by arrows, If-splits with conditions on the arrows. Describing one in words still works: the AI drafts
// it straight into the builder, where it is checked and saved. Every save is a normal map change (audited, undoable),
// so automations and their agents show on the Company Map.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Loader2, Plus } from 'lucide-react';
import { AiSpark } from '../icons';
import type { CompanyModel } from '../../lib/companyModel';
import { addedIds, askMap, replyToOps } from '../../lib/mapAgent';
import { applyOps, type ChangeOp } from '../../lib/modelChanges';
import type { MapStore } from '../../lib/modelStore';
import { automationsOf, deleteAutomationOps } from '../../lib/workflowLanes';
import { blankFlow, flowFromModel, flowToOps, type BFlow } from '../../lib/flowBuilder';
import { FlowBuilder, STEP_LOOK } from './FlowBuilder';
import { ghostBtn, primaryBtn } from './EntityForms';
import { NotWorking } from './Popup';
import { ExamplesDialog, addAgentExample, addFlowExample, type ExamplesTab } from './ExamplesDialog';

interface Props {
  model: CompanyModel;
  store: MapStore;
  canEdit: boolean;
  demo: boolean;
  companyName: string;
  commit: (ops: ChangeOp[], summary?: string) => Promise<unknown>;
  onShowOnMap: (workflowId: string) => void;
  onLeaveDemo: () => void;
  // A description from the home chat: drafted straight away
  preset?: { text: string; nonce: number };
  onAgentText: (text: string) => void;
  onAgentOpen: (id: string) => void;
  onAgentMade: (id: string) => void;
  broken: Map<string, string[]>;
  onConnect: () => void;
  isAdmin: boolean;
  onTestAgent: (id: string) => void;
}

// What the AI is asked: a new workflow on the map, which the builder then opens
const brief = (text: string, hasMap: boolean) =>
  [
    `Create this automation on our map: ${text.trim()}`,
    hasMap ? 'Use our existing people, roles and tools by their exact names wherever they fit.' : '',
    'Add it as a new workflow: an event that starts it (named with exactly what starts it, e.g. "New row in Excel" or "Every Monday at 9:00"), then each step in order as a task, approval or decision, joined by control links.',
    'Where it should go different ways, add a decision and label each control link out of it with its condition in a few words (e.g. "Over £500", "Otherwise").',
    'Link an AI agent to each step an agent should do (task link "does"), and the app each step uses with a data link. Keep a person approving anything that moves money or speaks for the company. 3 to 8 steps.',
  ]
    .filter(Boolean)
    .join(' ');

export function AutomationsArea({ model, store, canEdit, demo, companyName, commit, onShowOnMap, onLeaveDemo, preset, onAgentText, onAgentOpen, onAgentMade, broken }: Props) {
  const canApply = canEdit && !demo;
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');
  const [open, setOpen] = useState<{ flow: BFlow; isNew: boolean; note?: string } | null>(null);
  const [examples, setExamples] = useState<{ tab: ExamplesTab } | null>(null);

  // Every automation: marked so, or a workflow an agent works on
  const list = useMemo(() => {
    const auto = new Set(automationsOf(model).map((f) => f.id));
    return model.nodes.filter((n) => n.kind === 'workflow' && (n.metadata.Automation === 'Yes' || auto.has(n.id)));
  }, [model]);

  const openId = (id: string) => {
    const f = flowFromModel(model, id);
    if (f) setOpen({ flow: f, isNew: false });
  };

  const draftFromText = async (what = text) => {
    if (!what.trim()) return;
    setBusy(true);
    setError('');
    setDone('');
    try {
      const r = await askMap(brief(what, model.nodes.length > 0), model, companyName);
      if ('error' in r) return setError(r.error);
      if (r.question) return setError(r.question);
      const ops = replyToOps(model, r, store.actor);
      const preview = applyOps(model, ops);
      const added = new Set(addedIds(ops));
      const wf = preview.nodes.find((n) => n.kind === 'workflow' && added.has(n.id));
      const f = wf && flowFromModel(preview, wf.id);
      if (!f) return setError(r.reply || 'Corprax couldn’t make an automation from that. Say what starts it and what should happen.');
      // A draft: nothing is on the map until Save
      setOpen({ flow: { ...f, id: undefined }, isNew: true, note: r.reply || 'Drafted from your description. Change anything, then Save.' });
      setText('');
    } finally {
      setBusy(false);
    }
  };

  const started = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (!preset || started.current === preset.nonce) return;
    started.current = preset.nonce;
    setText(preset.text);
    void draftFromText(preset.text);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preset]);

  const save = async (flow: BFlow) => {
    const { ops, workflowId } = flowToOps(model, flow, store.actor);
    if (ops.length) await commit(ops, `${open?.isNew ? 'Added' : 'Changed'} the "${flow.name}" automation`);
    setDone(`Saved “${flow.name}”. It’s on your Company Map.`);
    const fresh = flowFromModel(applyOps(model, ops), workflowId);
    setOpen(fresh ? { flow: fresh, isNew: false } : null);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        {canApply && (
          <button className={`${primaryBtn} h-9 inline-flex items-center gap-1.5`} onClick={() => setOpen({ flow: blankFlow(), isNew: true })}>
            <Plus className="w-4 h-4" /> New automation
          </button>
        )}
        <button className={`${ghostBtn} h-9 inline-flex items-center gap-1.5`} onClick={() => setExamples({ tab: 'automations' })}>
          Templates
        </button>
        {canApply && (
          <form
            className="flex-1 min-w-[18rem] flex items-center gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void draftFromText();
            }}
          >
            <input value={text} onChange={(e) => setText(e.target.value)} aria-label="Describe an automation" placeholder="Or describe it: when a form is sent, add the lead to HubSpot; if it’s over £5k, tell sales…" className="flex-1 h-9 px-3 rounded-md border border-slate-200 bg-white text-[13px] text-slate-900 placeholder:text-slate-400 outline-none focus:border-indigo-400" />
            <button className={`${ghostBtn} ai-pastel border-0 h-9 inline-flex items-center gap-1.5`} disabled={busy || !text.trim()}>
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <AiSpark className="w-4 h-4" />} {busy ? 'Drafting…' : 'Draft it'}
            </button>
          </form>
        )}
      </div>
      {demo && (
        <p className="text-[12px] text-amber-800">
          This is the demo company, which can’t be changed.{' '}
          <button className="underline underline-offset-2" onClick={onLeaveDemo}>
            Switch to your company
          </button>
        </p>
      )}
      {error && <p className="text-[12.5px] text-rose-700">{error}</p>}
      {done && (
        <p className="inline-flex items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-[12.5px] text-emerald-900">
          <Check className="w-4 h-4" /> {done}
        </p>
      )}

      {list.length ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {list.map((w) => {
            const f = flowFromModel(model, w.id);
            const steps = f?.nodes ?? [];
            const paths = f?.links.filter((l) => l.when.trim()).length ?? 0;
            const missing = broken.get(w.id) ?? [];
            return (
              <button key={w.id} onClick={() => openId(w.id)} className="text-left rounded-xl border border-slate-200 bg-white p-4 hover:border-indigo-300 hover:shadow-sm transition">
                <div className="flex items-center gap-1.5">
                  <span className="flex-1 truncate text-[14px] font-semibold text-slate-900">{w.name}</span>
                  {missing.length > 0 && <NotWorking names={missing} />}
                </div>
                {/* The steps as small circles, in order */}
                <div className="mt-3 flex items-center">
                  {steps.slice(0, 7).map((s, i) => {
                    const L = STEP_LOOK[s.type];
                    const I = L.icon;
                    return (
                      <React.Fragment key={s.id}>
                        {i > 0 && <span className="w-3 h-[2px] bg-slate-200" />}
                        <span title={s.name} className={`w-7 h-7 rounded-full grid place-items-center ${L.bg} text-white`}>
                          <I className="w-3.5 h-3.5" />
                        </span>
                      </React.Fragment>
                    );
                  })}
                  {steps.length > 7 && <span className="ml-1.5 text-[11px] text-slate-400">+{steps.length - 7}</span>}
                </div>
                <p className="mt-2.5 text-[11.5px] text-slate-500">
                  {steps.length - 1} step{steps.length === 2 ? '' : 's'}
                  {paths ? ` · ${paths} condition${paths === 1 ? '' : 's'}` : ''}
                </p>
              </button>
            );
          })}
        </div>
      ) : (
        <div className="rounded-xl border-2 border-dashed border-slate-200 px-6 py-12 text-center">
          <p className="text-[14px] font-medium text-slate-800">No automations yet</p>
          <p className="mt-1 text-[12.5px] text-slate-500">Start with a trigger, then add steps. Split into paths with “If”.</p>
          {canApply && (
            <button className={`${primaryBtn} mt-4 h-9 inline-flex items-center gap-1.5`} onClick={() => setOpen({ flow: blankFlow(), isNew: true })}>
              <Plus className="w-4 h-4" /> New automation
            </button>
          )}
        </div>
      )}

      {open && (
        <FlowBuilder
          key={open.flow.id ?? 'new'}
          model={model}
          start={open.flow}
          isNew={open.isNew}
          note={open.note}
          canEdit={canApply}
          onSave={save}
          onClose={() => setOpen(null)}
          onShowOnMap={open.flow.id ? () => (setOpen(null), onShowOnMap(open.flow.id!)) : undefined}
          onDelete={
            open.flow.id
              ? async () => {
                  await commit(deleteAutomationOps(model, open.flow.id!, true), `Deleted the "${open.flow.name}" automation`);
                  setDone(`Deleted “${open.flow.name}”.`);
                  setOpen(null);
                }
              : undefined
          }
        />
      )}

      {examples && (
        <ExamplesDialog
          model={model}
          onOpen={(kind, id) => (setExamples(null), kind === 'automation' ? openId(id) : onAgentOpen(id))}
          tab={examples.tab}
          canApply={canApply}
          demoNote={null}
          onAddFlow={async (flow, who, schedule, fit) => {
            const r = await addFlowExample(model, store, commit, flow, who, schedule, fit);
            setDone(r.text);
            setExamples(null);
          }}
          onAddAgent={async (ex, choice) => {
            const r = await addAgentExample(model, store, commit, ex, choice);
            setDone(r.text);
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
