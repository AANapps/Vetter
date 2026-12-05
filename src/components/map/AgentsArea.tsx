// The Company Map's AI Agents area, made simple (user, 2026-12-05: "simple like make.com"). The company's agents as
// cards and one "New agent" button; each opens the node builder (AgentBuilder): what starts it → the agent → its apps
// and who it hands over to. Describing one in words still works: the AI drafts it straight into the builder. Agents
// start as drafts; testing and approval stay in the Agent Studio ("Approve & settings").
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Bot, Check, Loader2, Plus, Sparkles } from 'lucide-react';
import { nodeById, type CompanyModel, type MapView } from '../../lib/companyModel';
import { askMap, replyToOps } from '../../lib/mapAgent';
import { applyOps, deleteNodeOps, type ChangeOp } from '../../lib/modelChanges';
import type { MapStore } from '../../lib/modelStore';
import { agentFromModel, agentToOps, blankAgent, type AgentDraft } from '../../lib/agentBuilder';
import { AgentBuilder } from './AgentBuilder';
import { ghostBtn, primaryBtn } from './EntityForms';
import { NotWorking } from './Popup';
import { ExamplesDialog, addAgentExample, addFlowExample, type ExamplesTab } from './ExamplesDialog';

type ShowOnMap = (i: { view?: MapView; workflowId?: string; focusId?: string }) => void;

interface Props {
  model: CompanyModel;
  store: MapStore;
  canEdit: boolean;
  demo: boolean;
  companyName: string;
  commit: (ops: ChangeOp[], summary?: string) => Promise<unknown>;
  showOnMap: ShowOnMap;
  onStudio: (id?: string) => void;
  onTest: (id: string) => void;
  onLeaveDemo: () => void;
  onMade: (id: string) => void;
  broken: Map<string, string[]>;
  preset?: { text: string; nonce: number; send?: boolean };
}

const brief = (text: string) =>
  [
    `Create this AI agent on our map: ${text.trim()}`,
    'Add one agent entity with a short clear name, and a description that says what it does, its limits and when it hands over to a person.',
    'Link it with access links to each system it reads or writes, and a reporting link to the person or role it hands over to. Use our existing people, roles and systems by their exact names wherever they fit. Don’t add workflows.',
  ].join(' ');

const APPROVAL: Record<string, { label: string; cls: string }> = {
  draft: { label: 'Draft', cls: 'bg-slate-100 text-slate-600' },
  pending: { label: 'Waiting for approval', cls: 'bg-amber-50 text-amber-700' },
  approved: { label: 'Approved', cls: 'bg-emerald-50 text-emerald-700' },
  rejected: { label: 'Rejected', cls: 'bg-rose-50 text-rose-700' },
};

export function AgentsArea({ model, store, canEdit, demo, companyName, commit, showOnMap, onStudio, onTest, onLeaveDemo, onMade, broken, preset }: Props) {
  const agents = useMemo(() => model.nodes.filter((n) => n.kind === 'agent'), [model]);
  const canApply = canEdit && !demo;
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');
  const [open, setOpen] = useState<{ d: AgentDraft; isNew: boolean; note?: string } | null>(null);
  const [examples, setExamples] = useState<{ tab: ExamplesTab } | null>(null);

  const openId = (id: string) => {
    const d = agentFromModel(model, id);
    if (d) setOpen({ d, isNew: false });
  };

  const draftFromText = async (what = text) => {
    if (!what.trim()) return;
    setBusy(true);
    setError('');
    setDone('');
    try {
      const r = await askMap(brief(what), model, companyName);
      if ('error' in r) return setError(r.error);
      if (r.question) return setError(r.question);
      const ops = replyToOps(model, r, store.actor);
      const preview = applyOps(model, ops);
      const added = new Set(ops.filter((o) => !o.before && o.after).map((o) => o.id));
      const made = preview.nodes.find((n) => n.kind === 'agent' && added.has(n.id));
      const d = made && agentFromModel(preview, made.id);
      if (!d) return setError(r.reply || 'Corprax couldn’t make an agent from that. Say what it should do and which apps it uses.');
      // A draft: apps by name, the hand-over only if it's already on the map; nothing changes until Save
      setOpen({ d: { ...d, id: undefined, handover: d.handover && nodeById(model, d.handover) ? d.handover : undefined }, isNew: true, note: r.reply || 'Drafted from your description. Change anything, then Save.' });
      setText('');
    } finally {
      setBusy(false);
    }
  };

  const used = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (!preset || used.current === preset.nonce) return;
    used.current = preset.nonce;
    setText(preset.text);
    if (preset.send) void draftFromText(preset.text);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preset]);

  const save = async (d: AgentDraft) => {
    const { ops, agentId } = agentToOps(model, d, store.actor);
    if (ops.length) await commit(ops, `${open?.isNew ? 'Added' : 'Changed'} the agent "${d.name}"`);
    setDone(open?.isNew ? `Added “${d.name}” as a draft. Test it, then an owner or admin approves it.` : `Saved “${d.name}”.`);
    const fresh = agentFromModel(applyOps(model, ops), agentId);
    setOpen(fresh ? { d: fresh, isNew: false } : null);
  };

  const opened = open?.d.id ? nodeById(model, open.d.id) : undefined;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        {canApply && (
          <button className={`${primaryBtn} h-9 inline-flex items-center gap-1.5`} onClick={() => setOpen({ d: blankAgent(), isNew: true })}>
            <Plus className="w-4 h-4" /> New agent
          </button>
        )}
        <button className={`${ghostBtn} h-9`} onClick={() => setExamples({ tab: 'agents' })}>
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
            <input value={text} onChange={(e) => setText(e.target.value)} aria-label="Describe an agent" placeholder="Or describe it: reads support emails, tags them and opens a Zendesk ticket…" className="flex-1 h-9 px-3 rounded-md border border-slate-200 bg-white text-[13px] text-slate-900 placeholder:text-slate-400 outline-none focus:border-indigo-400" />
            <button className={`${ghostBtn} h-9 inline-flex items-center gap-1.5`} disabled={busy || !text.trim()}>
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />} {busy ? 'Drafting…' : 'Draft it'}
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

      {agents.length ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {agents.map((a) => {
            const ap = APPROVAL[a.agent?.approval?.state ?? 'draft'];
            const apps = a.agent?.scopes.length ?? 0;
            const missing = broken.get(a.id) ?? [];
            return (
              <button key={a.id} onClick={() => openId(a.id)} className="text-left flex items-start gap-3 rounded-xl border border-slate-200 bg-white p-4 hover:border-indigo-300 hover:shadow-sm transition">
                <span className="w-10 h-10 shrink-0 rounded-full grid place-items-center bg-violet-500 text-white">
                  <Bot className="w-5 h-5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5">
                    <span className="truncate text-[14px] font-semibold text-slate-900">{a.name}</span>
                    {missing.length > 0 && <NotWorking names={missing} />}
                  </span>
                  <span className="block mt-0.5 text-[12px] text-slate-500 line-clamp-2">{a.agent?.purpose || a.description}</span>
                  <span className="mt-2 flex items-center gap-2 text-[11px]">
                    <span className={`rounded px-1.5 py-px font-medium ${ap.cls}`}>{ap.label}</span>
                    <span className="text-slate-400">
                      {apps} app{apps === 1 ? '' : 's'}
                    </span>
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      ) : (
        <div className="rounded-xl border-2 border-dashed border-slate-200 px-6 py-12 text-center">
          <p className="text-[14px] font-medium text-slate-800">No AI agents yet</p>
          <p className="mt-1 text-[12.5px] text-slate-500">Give it a name, say what it does and pick the apps it uses.</p>
          {canApply && (
            <button className={`${primaryBtn} mt-4 h-9 inline-flex items-center gap-1.5`} onClick={() => setOpen({ d: blankAgent(), isNew: true })}>
              <Plus className="w-4 h-4" /> New agent
            </button>
          )}
        </div>
      )}

      {open && (
        <AgentBuilder
          key={open.d.id ?? 'new'}
          model={model}
          start={open.d}
          isNew={open.isNew}
          note={open.note}
          canEdit={canApply}
          approval={opened ? APPROVAL[opened.agent?.approval?.state ?? 'draft'].label : undefined}
          onSave={save}
          onClose={() => setOpen(null)}
          onShowOnMap={opened ? () => (setOpen(null), showOnMap({ view: 'systems', focusId: opened.id })) : undefined}
          onTest={opened ? () => (setOpen(null), onTest(opened.id)) : undefined}
          onMore={opened ? () => (setOpen(null), onStudio(opened.id)) : undefined}
          onDelete={
            opened
              ? async () => {
                  await commit(deleteNodeOps(model, opened.id), `Deleted the agent "${opened.name}"`);
                  setDone(`Deleted “${opened.name}”.`);
                  setOpen(null);
                }
              : undefined
          }
        />
      )}

      {examples && (
        <ExamplesDialog
          model={model}
          onOpen={(kind, id) => (setExamples(null), kind === 'agent' ? openId(id) : showOnMap({ view: 'process', workflowId: id }))}
          tab={examples.tab}
          canApply={canApply}
          demoNote={null}
          onAddFlow={async (flow, who, schedule, fit) => {
            setDone((await addFlowExample(model, store, commit, flow, who, schedule, fit)).text);
            setExamples(null);
          }}
          onAddAgent={async (ex, choice) => {
            const r = await addAgentExample(model, store, commit, ex, choice);
            setDone(r.text);
            setExamples(null);
            if (r.agentId) onMade(r.agentId);
          }}
          onChangeAgent={(t) => (setText(t), setExamples(null))}
          onClose={() => setExamples(null)}
        />
      )}
    </div>
  );
}
