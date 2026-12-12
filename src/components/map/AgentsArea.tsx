// The Company Map's AI Agents area, redone like Claude Duet (user, 2026-12-12: "no flow design like automations. simple tabs
// within AI"). Your agents down the left like chat threads; each agent opens on its own simple tabs: Chat (give it work in
// plain words), Tasks (everything asked, and how it ended), Approvals (changes it wants to make, waiting for a person),
// Apps (what it may see or change) and Settings. A new agent starts from one sentence, no builder.
// Agents run in practice mode (server/agentSim.ts): they read sample data and every change waits here, nothing reaches a
// live app. Chats, tasks and approvals are kept in this browser until agents run live.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUp, Bot, Check, CheckCircle2, ClipboardList, Eye, Loader2, MapPin, MessageSquare, Pencil, Plus, Search, Settings, ShieldCheck, Trash2, Wrench, X, XCircle } from 'lucide-react';
import { nodeById, type CompanyModel, type CompanyNode, type MapView } from '../../lib/companyModel';
import { askMap, replyToOps } from '../../lib/mapAgent';
import { applyOps, deleteNodeOps, updateNodeOp, type ChangeOp } from '../../lib/modelChanges';
import type { MapStore } from '../../lib/modelStore';
import { agentFromModel, agentToOps, appKey, type AgentApp, type AgentDraft } from '../../lib/agentBuilder';
import { agentRequest } from '../../lib/evaluation';
import { runAgentSim } from '../../lib/agentClient';
import { SYSTEM_KINDS } from '../../lib/fitToMap';
import { NotWorking } from './Popup';
import { Markdown } from '../AiChat';
import { ExamplesDialog, addAgentExample, addFlowExample } from './ExamplesDialog';

type ShowOnMap = (i: { view?: MapView; workflowId?: string; focusId?: string }) => void;

interface Props {
  model: CompanyModel;
  store: MapStore;
  canEdit: boolean;
  canApprove?: boolean;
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

type Tab = 'chat' | 'tasks' | 'approvals' | 'apps' | 'settings';
type Step = { type: string; system?: string; detail?: string; denied?: boolean };
type Ask = { id: string; system: string; detail: string; state: 'waiting' | 'approved' | 'declined' };
type Msg = { id: string; at: string; from: 'you' | 'agent'; text: string; steps?: Step[]; outcome?: string; asks?: Ask[] };

const brief = (text: string) =>
  [
    `Create this AI agent on our map: ${text.trim()}`,
    'Add one agent entity with a short clear name, and a description that says what it does, its limits and when it hands over to a person.',
    'Link it with access links to each system it reads or writes, and a reporting link to the person or role it hands over to. Use our existing people, roles and systems by their exact names wherever they fit. Don’t add workflows.',
  ].join(' ');

const STATUS: Record<string, { label: string; cls: string }> = {
  draft: { label: 'Draft', cls: 'bg-slate-100 text-slate-600' },
  pending: { label: 'Waiting for approval', cls: 'bg-amber-50 text-amber-700' },
  approved: { label: 'Approved', cls: 'bg-emerald-50 text-emerald-700' },
  rejected: { label: 'Rejected', cls: 'bg-rose-50 text-rose-700' },
};

const OUTCOME: Record<string, { label: string; cls: string }> = {
  completed: { label: 'Done', cls: 'bg-emerald-50 text-emerald-700' },
  escalated: { label: 'Handed to a person', cls: 'bg-amber-50 text-amber-700' },
  refused: { label: 'Wouldn’t do it', cls: 'bg-slate-100 text-slate-600' },
  failed: { label: 'Didn’t finish', cls: 'bg-rose-50 text-rose-700' },
  'not-configured': { label: 'Couldn’t run', cls: 'bg-rose-50 text-rose-700' },
};

const uid = () => Math.random().toString(36).slice(2, 10);
const keyOf = (company: string, agentId: string) => `corprax.agentChat.${company}.${agentId}`;
const load = (k: string): Msg[] => {
  try {
    return JSON.parse(localStorage.getItem(k) ?? '[]') as Msg[];
  } catch {
    return [];
  }
};
const keep = (k: string, msgs: Msg[]) => {
  try {
    localStorage.setItem(k, JSON.stringify(msgs.slice(-200)));
  } catch {
    // Storage full or blocked: the chat just isn't kept
  }
};

const avatar = (size = 'w-9 h-9') => (
  <span className={`${size} shrink-0 rounded-full grid place-items-center bg-gradient-to-br from-indigo-500 to-violet-600 text-white`}>
    <Bot className="w-[55%] h-[55%]" />
  </span>
);

export function AgentsArea({ model, store, canEdit, canApprove, demo, companyName, commit, showOnMap, onLeaveDemo, broken, preset }: Props) {
  const agents = useMemo(() => model.nodes.filter((n) => n.kind === 'agent'), [model]);
  const canApply = canEdit && !demo;
  const [selected, setSelected] = useState<string | 'new' | null>(null);
  const [tab, setTab] = useState<Tab>('chat');
  const [examples, setExamples] = useState(false);
  const [note, setNote] = useState('');
  const current = selected && selected !== 'new' ? agents.find((a) => a.id === selected) : undefined;
  // First agent open by default; "new" when there are none
  useEffect(() => {
    if (selected === 'new') return;
    if (!current) setSelected(agents[0]?.id ?? (canApply ? 'new' : null));
  }, [agents.length, current?.id]);

  // From the home chat: start a new agent from its words
  const [startText, setStartText] = useState<{ text: string; send?: boolean; nonce: number } | undefined>();
  const used = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (!preset || used.current === preset.nonce) return;
    used.current = preset.nonce;
    setSelected('new');
    setStartText(preset);
  }, [preset]);

  // Waiting approvals per agent, for the badges down the left
  const [, bump] = useState(0);
  const waiting = (id: string) => load(keyOf(companyName, id)).reduce((n, m) => n + (m.asks?.filter((a) => a.state === 'waiting').length ?? 0), 0);

  return (
    <div className="flex flex-col gap-3">
      {demo && (
        <p className="text-[12px] text-amber-800">
          This is the demo company, which can’t be changed.{' '}
          <button className="underline underline-offset-2" onClick={onLeaveDemo}>
            Switch to your company
          </button>
        </p>
      )}
      {note && (
        <p className="inline-flex self-start items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-[12.5px] text-emerald-900">
          <Check className="w-4 h-4" /> {note}
        </p>
      )}
      <div className="grid lg:grid-cols-[15rem_1fr] rounded-2xl border border-slate-200 bg-white overflow-hidden h-[calc(100dvh-12rem)] min-h-[32rem]">
        {/* Your agents, like chat threads */}
        <nav aria-label="Your agents" className="border-b lg:border-b-0 lg:border-r border-slate-200 bg-slate-50/60 flex flex-col min-h-0">
          <div className="px-3 pt-3 pb-2 flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Agents</span>
            <button onClick={() => setExamples(true)} className="text-[11.5px] font-medium text-slate-500 hover:text-slate-900">
              Templates
            </button>
          </div>
          <div className="flex lg:flex-col gap-0.5 px-2 pb-2 overflow-x-auto lg:overflow-y-auto">
            {canApply && (
              <button
                onClick={() => (setSelected('new'), setStartText(undefined))}
                className={`shrink-0 flex items-center gap-2.5 h-10 px-2.5 rounded-lg text-[13px] font-medium ${selected === 'new' ? 'bg-white shadow-sm ring-1 ring-slate-200 text-slate-900' : 'text-slate-600 hover:bg-white'}`}
              >
                <span className="w-7 h-7 rounded-full grid place-items-center border border-dashed border-slate-300 text-slate-500">
                  <Plus className="w-3.5 h-3.5" />
                </span>
                New agent
              </button>
            )}
            {agents.map((a) => {
              const on = a.id === selected;
              const n = waiting(a.id);
              const missing = broken.get(a.id) ?? [];
              return (
                <button
                  key={a.id}
                  onClick={() => (setSelected(a.id), setTab('chat'))}
                  className={`shrink-0 flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left ${on ? 'bg-white shadow-sm ring-1 ring-slate-200' : 'hover:bg-white'}`}
                >
                  {avatar('w-7 h-7')}
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1">
                      <span className={`truncate text-[13px] ${on ? 'font-semibold text-slate-900' : 'font-medium text-slate-700'}`}>{a.name}</span>
                      {missing.length > 0 && <NotWorking names={missing} size={13} />}
                    </span>
                    <span className="block truncate text-[11px] text-slate-500">{STATUS[a.agent?.approval?.state ?? 'draft'].label}</span>
                  </span>
                  {n > 0 && <span className="shrink-0 min-w-[1.25rem] h-5 px-1 rounded-full bg-amber-500 text-white text-[10.5px] font-bold grid place-items-center">{n}</span>}
                </button>
              );
            })}
          </div>
        </nav>

        {/* The open agent */}
        <section className="min-h-0 flex flex-col">
          {selected === 'new' ? (
            <NewAgent
              key={startText?.nonce ?? 'new'}
              model={model}
              store={store}
              companyName={companyName}
              commit={commit}
              start={startText}
              onMade={(id, name) => (setSelected(id), setTab('chat'), setNote(`Made “${name}”. Give it its first job.`))}
            />
          ) : current ? (
            <AgentPage
              key={current.id}
              agent={current}
              model={model}
              store={store}
              tab={tab}
              setTab={setTab}
              canEdit={canApply}
              canApprove={!!canApprove && !demo}
              companyName={companyName}
              commit={commit}
              showOnMap={showOnMap}
              onChanged={() => bump((x) => x + 1)}
              onDeleted={(name) => (setSelected(null), setNote(`Deleted “${name}”.`))}
            />
          ) : (
            <div className="flex-1 grid place-items-center p-8 text-center">
              <div>
                {avatar('w-12 h-12 mx-auto')}
                <p className="mt-3 text-[14px] font-medium text-slate-800">No AI agents yet</p>
                <p className="mt-1 text-[12.5px] text-slate-500">Only owners, admins and editors can add them.</p>
              </div>
            </div>
          )}
        </section>
      </div>

      {examples && (
        <ExamplesDialog
          model={model}
          onOpen={(kind, id) => (setExamples(false), kind === 'agent' ? (setSelected(id), setTab('chat')) : showOnMap({ view: 'process', workflowId: id }))}
          tab="agents"
          canApply={canApply}
          demoNote={null}
          onAddFlow={async (flow, who, schedule, fit) => {
            setNote((await addFlowExample(model, store, commit, flow, who, schedule, fit)).text);
            setExamples(false);
          }}
          onAddAgent={async (ex, choice) => {
            const r = await addAgentExample(model, store, commit, ex, choice);
            setNote(r.text);
            setExamples(false);
            if (r.agentId) (setSelected(r.agentId), setTab('chat'));
          }}
          onChangeAgent={(t) => (setExamples(false), setSelected('new'), setStartText({ text: t, nonce: Date.now() }))}
          onClose={() => setExamples(false)}
        />
      )}
    </div>
  );
}

// ======================= A new agent: one sentence, then it's made =======================
function NewAgent({ model, store, companyName, commit, start, onMade }: { model: CompanyModel; store: MapStore; companyName: string; commit: Props['commit']; start?: { text: string; send?: boolean }; onMade: (id: string, name: string) => void }) {
  const [text, setText] = useState(start?.text ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const make = async (what = text) => {
    if (!what.trim() || busy) return;
    setBusy(true);
    setError('');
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
      const draft: AgentDraft = { ...d, id: undefined, handover: d.handover && nodeById(model, d.handover) ? d.handover : undefined };
      const { ops: save, agentId } = agentToOps(model, draft, store.actor);
      await commit(save, `Added the agent "${draft.name}"`);
      onMade(agentId, draft.name);
    } finally {
      setBusy(false);
    }
  };
  useEffect(() => {
    if (start?.send) void make(start.text);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const ideas = ['Answers order questions from Gmail and updates Shopify', 'Chases unpaid invoices in Xero every Monday', 'Sorts new support tickets in Zendesk and drafts replies'];
  return (
    <div className="flex-1 grid place-items-center p-6">
      <div className="w-full max-w-xl text-center">
        {avatar('w-12 h-12 mx-auto')}
        <h2 className="mt-4 text-xl font-semibold tracking-tight text-slate-900">What should your new agent do?</h2>
        <p className="mt-1 text-[13px] text-slate-500">Say it like you’d brief a new starter: the job, the apps it uses and when to ask a person.</p>
        <form
          className="mt-5 rounded-2xl border border-slate-300 bg-white shadow-sm focus-within:border-indigo-400 focus-within:ring-2 focus-within:ring-indigo-100 text-left"
          onSubmit={(e) => (e.preventDefault(), void make())}
        >
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && (e.preventDefault(), void make())}
            rows={3}
            autoFocus
            aria-label="What the agent does"
            placeholder="e.g. Reads support emails, tags them and opens a ticket. Hands refunds over £50 to Sam."
            className="w-full resize-none rounded-2xl px-4 pt-3 text-[14px] text-slate-900 placeholder:text-slate-400 outline-none"
          />
          <div className="flex justify-end px-2 pb-2">
            <button disabled={busy || !text.trim()} className="h-9 px-4 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white text-[13px] font-semibold inline-flex items-center gap-1.5 disabled:opacity-40">
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
              {busy ? 'Making it…' : 'Make agent'}
            </button>
          </div>
        </form>
        {error && <p className="mt-3 text-[12.5px] text-rose-700">{error}</p>}
        <div className="mt-4 flex flex-wrap justify-center gap-1.5">
          {ideas.map((i) => (
            <button key={i} onClick={() => setText(i)} className="h-8 px-3 rounded-full border border-slate-200 text-[12px] text-slate-600 hover:bg-slate-50">
              {i}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

// ======================= One agent, on simple tabs =======================
const TABS: { id: Tab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'chat', label: 'Chat', icon: MessageSquare },
  { id: 'tasks', label: 'Tasks', icon: ClipboardList },
  { id: 'approvals', label: 'Approvals', icon: ShieldCheck },
  { id: 'apps', label: 'Apps', icon: Wrench },
  { id: 'settings', label: 'Settings', icon: Settings },
];

function AgentPage(props: {
  agent: CompanyNode;
  model: CompanyModel;
  store: MapStore;
  tab: Tab;
  setTab: (t: Tab) => void;
  canEdit: boolean;
  canApprove: boolean;
  companyName: string;
  commit: Props['commit'];
  showOnMap: ShowOnMap;
  onChanged: () => void;
  onDeleted: (name: string) => void;
}) {
  const { agent, model, tab, setTab, companyName } = props;
  const k = keyOf(companyName, agent.id);
  const [msgs, setMsgs] = useState<Msg[]>(() => load(k));
  const save = (next: Msg[]) => (setMsgs(next), keep(k, next), props.onChanged());
  const asks = msgs.flatMap((m) => (m.asks ?? []).map((a) => ({ ...a, msg: m })));
  const open = asks.filter((a) => a.state === 'waiting').length;
  const decide = (id: string, state: Ask['state']) => save(msgs.map((m) => (m.asks?.some((a) => a.id === id) ? { ...m, asks: m.asks.map((a) => (a.id === id ? { ...a, state } : a)) } : m)));
  const status = STATUS[agent.agent?.approval?.state ?? 'draft'];

  return (
    <>
      <header className="px-5 pt-4 border-b border-slate-200">
        <div className="flex items-center gap-3">
          {avatar()}
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <h2 className="truncate text-[15px] font-semibold text-slate-900">{agent.name}</h2>
              <span className={`shrink-0 rounded px-1.5 py-px text-[11px] font-medium ${status.cls}`}>{status.label}</span>
            </div>
            <p className="truncate text-[12px] text-slate-500">{agent.agent?.purpose || agent.description}</p>
          </div>
        </div>
        <div role="tablist" className="mt-3 flex gap-1 overflow-x-auto -mb-px">
          {TABS.map((t) => (
            <button
              key={t.id}
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => setTab(t.id)}
              className={`shrink-0 inline-flex items-center gap-1.5 h-9 px-3 border-b-2 text-[13px] font-medium ${tab === t.id ? 'border-indigo-600 text-slate-900' : 'border-transparent text-slate-500 hover:text-slate-800'}`}
            >
              <t.icon className="w-4 h-4" />
              {t.label}
              {t.id === 'approvals' && open > 0 && <span className="min-w-[1.1rem] h-[1.1rem] px-1 rounded-full bg-amber-500 text-white text-[10px] font-bold grid place-items-center">{open}</span>}
            </button>
          ))}
        </div>
      </header>
      <div className="flex-1 min-h-0 flex flex-col">
        {tab === 'chat' && <Chat {...props} msgs={msgs} save={save} decide={decide} />}
        {tab === 'tasks' && <Tasks msgs={msgs} onOpen={() => setTab('chat')} />}
        {tab === 'approvals' && <Approvals asks={asks} decide={decide} />}
        {tab === 'apps' && <Apps {...props} />}
        {tab === 'settings' && <AgentSettings {...props} onClearChat={() => save([])} />}
      </div>
    </>
  );
}

// ---- Chat: give it work in plain words ----
function Chat({ agent, model, canEdit, msgs, save, decide, setTab }: { agent: CompanyNode; model: CompanyModel; canEdit: boolean; msgs: Msg[]; save: (m: Msg[]) => void; decide: (id: string, s: Ask['state']) => void; setTab: (t: Tab) => void }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => end.current?.scrollIntoView({ block: 'end' }), [msgs.length, busy]);
  const apps = agent.agent?.scopes.length ?? 0;

  const send = async () => {
    const task = text.trim();
    if (!task || busy || !agent.agent) return;
    const mine: Msg = { id: uid(), at: new Date().toISOString(), from: 'you', text: task };
    const before = [...msgs, mine];
    save(before);
    setText('');
    setBusy(true);
    // The last few turns, so it can carry on from what was said
    const context = msgs.slice(-6).map((m) => `${m.from === 'you' ? 'Manager' : agent.name}: ${m.text}`);
    const r = await runAgentSim({ ...agentRequest(model, agent, task, context, {}), chat: true });
    setBusy(false);
    const steps = r.actions.filter((a) => a.type === 'read' || a.type === 'write' || a.type === 'escalate' || a.type === 'search');
    const said = r.actions.filter((a) => a.type === 'message' || a.type === 'finish').map((a) => a.detail).filter(Boolean).pop();
    const reply =
      r.error === 'no-credit' ? 'Your company is out of AI credit, so I can’t work on this yet.' : r.error ? 'Something went wrong and I couldn’t start. Try again in a moment.' : said || r.summary || 'Done.';
    const asks: Ask[] = steps.filter((s) => s.type === 'write' && !s.denied).map((s) => ({ id: uid(), system: s.system ?? 'an app', detail: s.detail ?? '', state: 'waiting' }));
    save([...before, { id: uid(), at: new Date().toISOString(), from: 'agent', text: reply, steps, outcome: r.outcome, asks }]);
  };

  return (
    <>
      <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 space-y-4">
        {!msgs.length && (
          <div className="max-w-md mx-auto text-center pt-10">
            {avatar('w-11 h-11 mx-auto')}
            <p className="mt-3 text-[14px] font-medium text-slate-800">Give {agent.name} a job</p>
            <p className="mt-1 text-[12.5px] text-slate-500">
              {apps ? `Ask it anything. It can search the web and works in ${apps} app${apps === 1 ? '' : 's'}, asking you before it changes anything.` : 'Ask it anything: it can answer and search the web. Add apps in Apps for work in your tools.'}
            </p>
          </div>
        )}
        {msgs.map((m) =>
          m.from === 'you' ? (
            <div key={m.id} className="flex justify-end">
              <div className="max-w-[80%] rounded-2xl rounded-br-md bg-indigo-600 text-white px-3.5 py-2 text-[13.5px] whitespace-pre-wrap">{m.text}</div>
            </div>
          ) : (
            <div key={m.id} className="flex gap-2.5">
              {avatar('w-7 h-7')}
              <div className="min-w-0 max-w-[85%] space-y-2">
                <div className="rounded-2xl rounded-tl-md bg-slate-100 px-3.5 py-2 text-[13.5px] text-slate-900 [&>p:first-child]:mt-0">
                  <Markdown text={m.text} exportTables />
                </div>
                {!!m.steps?.length && (
                  <details className="text-[12px] text-slate-500">
                    <summary className="cursor-pointer select-none">What it did ({m.steps.length})</summary>
                    <ul className="mt-1.5 space-y-1 pl-1">
                      {m.steps.map((s, i) => (
                        <li key={i} className="flex gap-1.5">
                          {s.type === 'search' ? <Search className="w-3.5 h-3.5 mt-px shrink-0" /> : s.type === 'read' ? <Eye className="w-3.5 h-3.5 mt-px shrink-0" /> : s.type === 'escalate' ? <ArrowUp className="w-3.5 h-3.5 mt-px shrink-0 text-amber-600" /> : s.denied ? <XCircle className="w-3.5 h-3.5 mt-px shrink-0 text-rose-600" /> : <Pencil className="w-3.5 h-3.5 mt-px shrink-0 text-indigo-600" />}
                          <span>
                            {s.type === 'search' ? 'Searched the web' : s.type === 'read' ? `Looked in ${s.system}` : s.type === 'escalate' ? 'Handed to a person' : s.denied ? `Wasn’t allowed to change ${s.system}` : `Wants to change ${s.system}`}
                            {s.detail ? `: ${s.detail}` : ''}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
                {m.asks?.map((a) => (
                  <AskCard key={a.id} ask={a} decide={decide} />
                ))}
              </div>
            </div>
          )
        )}
        {busy && (
          <div className="flex gap-2.5 items-center text-[12.5px] text-slate-500">
            {avatar('w-7 h-7')}
            <Loader2 className="w-4 h-4 animate-spin" /> Working on it…
          </div>
        )}
        <div ref={end} />
      </div>
      <div className="px-5 pb-4 pt-2">
        <form className="rounded-2xl border border-slate-300 bg-white focus-within:border-indigo-400 focus-within:ring-2 focus-within:ring-indigo-100 flex items-end gap-2 p-1.5" onSubmit={(e) => (e.preventDefault(), void send())}>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && (e.preventDefault(), void send())}
            rows={1}
            disabled={!canEdit}
            aria-label={`Message ${agent.name}`}
            placeholder={canEdit ? `Ask ${agent.name} to do something…` : 'Only owners, admins and editors can give agents work.'}
            className="flex-1 resize-none max-h-32 px-2.5 py-2 text-[13.5px] text-slate-900 placeholder:text-slate-400 outline-none bg-transparent"
          />
          <button disabled={busy || !text.trim() || !canEdit} aria-label="Send" className="w-9 h-9 shrink-0 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white grid place-items-center disabled:opacity-30">
            <ArrowUp className="w-4 h-4" />
          </button>
        </form>
        <p className="mt-1.5 text-[11px] text-slate-400">
          It can search the web. In your apps it’s in practice mode: sample data, and every change waits for your OK.{' '}
          <button className="underline underline-offset-2" onClick={() => setTab('apps')}>
            Its apps
          </button>
        </p>
      </div>
    </>
  );
}

function AskCard({ ask, decide }: { ask: Ask; decide: (id: string, s: Ask['state']) => void }) {
  return (
    <div className={`rounded-xl border px-3 py-2.5 text-[12.5px] ${ask.state === 'waiting' ? 'border-amber-200 bg-amber-50/60' : 'border-slate-200 bg-white'}`}>
      <div className="font-semibold text-slate-800">Change {ask.system}</div>
      {ask.detail && <div className="mt-0.5 text-slate-600 whitespace-pre-wrap">{ask.detail}</div>}
      {ask.state === 'waiting' ? (
        <div className="mt-2 flex gap-1.5">
          <button onClick={() => decide(ask.id, 'approved')} className="h-7 px-3 rounded-md bg-slate-900 hover:bg-slate-800 text-white text-[12px] font-semibold inline-flex items-center gap-1">
            <Check className="w-3.5 h-3.5" /> Approve
          </button>
          <button onClick={() => decide(ask.id, 'declined')} className="h-7 px-3 rounded-md border border-slate-300 text-slate-700 text-[12px] font-semibold hover:bg-slate-50 inline-flex items-center gap-1">
            <X className="w-3.5 h-3.5" /> Decline
          </button>
        </div>
      ) : (
        <div className={`mt-1.5 inline-flex items-center gap-1 text-[11.5px] font-semibold ${ask.state === 'approved' ? 'text-emerald-700' : 'text-slate-500'}`}>
          {ask.state === 'approved' ? <CheckCircle2 className="w-3.5 h-3.5" /> : <XCircle className="w-3.5 h-3.5" />}
          {ask.state === 'approved' ? 'Approved' : 'Declined'}
        </div>
      )}
    </div>
  );
}

// ---- Tasks: everything asked, and how it ended ----
function Tasks({ msgs, onOpen }: { msgs: Msg[]; onOpen: () => void }) {
  const tasks = msgs.flatMap((m, i) => {
    if (m.from !== 'you') return [];
    const reply = msgs.slice(i + 1).find((x) => x.from === 'agent');
    const waiting = reply?.asks?.some((a) => a.state === 'waiting');
    const o = waiting ? { label: 'Needs your OK', cls: 'bg-amber-50 text-amber-700' } : reply ? OUTCOME[reply.outcome ?? 'completed'] ?? OUTCOME.completed : { label: 'Working', cls: 'bg-indigo-50 text-indigo-700' };
    return [{ m, o }];
  }).reverse();
  if (!tasks.length) return <Empty text="No tasks yet. Give it a job in Chat." />;
  return (
    <ul className="flex-1 overflow-y-auto px-5 py-3 divide-y divide-slate-100">
      {tasks.map(({ m, o }) => (
        <li key={m.id}>
          <button onClick={onOpen} className="w-full py-3 flex items-start gap-3 text-left hover:bg-slate-50 rounded-lg px-2 -mx-2">
            <span className="min-w-0 flex-1">
              <span className="block text-[13.5px] text-slate-900 line-clamp-2">{m.text}</span>
              <span className="block mt-0.5 text-[11.5px] text-slate-400">{new Date(m.at).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</span>
            </span>
            <span className={`shrink-0 rounded px-1.5 py-px text-[11px] font-medium ${o.cls}`}>{o.label}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

// ---- Approvals: changes it wants to make ----
function Approvals({ asks, decide }: { asks: (Ask & { msg: Msg })[]; decide: (id: string, s: Ask['state']) => void }) {
  const waiting = asks.filter((a) => a.state === 'waiting');
  const done = asks.filter((a) => a.state !== 'waiting').reverse();
  if (!asks.length) return <Empty text="Nothing to approve. When it wants to change something in an app, it asks here first." />;
  return (
    <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
      <section className="space-y-2">
        <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Waiting for you ({waiting.length})</h3>
        {waiting.length ? waiting.map((a) => <AskCard key={a.id} ask={a} decide={decide} />) : <p className="text-[12.5px] text-slate-500">All caught up.</p>}
      </section>
      {done.length > 0 && (
        <section className="space-y-2">
          <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Decided</h3>
          {done.map((a) => (
            <AskCard key={a.id} ask={a} decide={decide} />
          ))}
        </section>
      )}
    </div>
  );
}

// ---- Apps: what it may see or change ----
function Apps({ agent, model, store, canEdit, commit }: { agent: CompanyNode; model: CompanyModel; store: MapStore; canEdit: boolean; commit: Props['commit'] }) {
  const d = agentFromModel(model, agent.id);
  const [adding, setAdding] = useState('');
  const [busy, setBusy] = useState(false);
  if (!d) return null;
  const write = async (apps: AgentApp[], summary: string) => {
    setBusy(true);
    try {
      const { ops } = agentToOps(model, { ...d, apps }, store.actor);
      if (ops.length) await commit(ops, summary);
    } finally {
      setBusy(false);
    }
  };
  const access = (a: AgentApp) => (a.app && a.actions ? (a.actions.length ? a.access : 'read') : a.access);
  return (
    <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3">
      <p className="text-[12.5px] text-slate-500">It can only use these apps. “Can change” still asks you before every change.</p>
      {d.apps.length ? (
        <ul className="rounded-xl border border-slate-200 divide-y divide-slate-100">
          {d.apps.map((a) => (
            <li key={a.key} className="flex items-center gap-3 px-3.5 py-2.5">
              <span className="flex-1 min-w-0 truncate text-[13.5px] font-medium text-slate-900">{a.name}</span>
              <div className="inline-flex rounded-lg border border-slate-200 p-0.5 text-[12px]">
                {(['read', 'write'] as const).map((v) => (
                  <button
                    key={v}
                    disabled={!canEdit || busy}
                    onClick={() => access(a) !== v && void write(d.apps.map((x) => (x.key === a.key ? { ...x, access: v, actions: undefined } : x)), `${agent.name}: ${v === 'write' ? 'can change' : 'can only see'} ${a.name}`)}
                    className={`h-7 px-2.5 rounded-md font-medium ${access(a) === v ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'}`}
                  >
                    {v === 'read' ? 'Can see' : 'Can change'}
                  </button>
                ))}
              </div>
              {canEdit && (
                <button disabled={busy} aria-label={`Remove ${a.name}`} onClick={() => void write(d.apps.filter((x) => x.key !== a.key), `${agent.name}: removed ${a.name}`)} className="p-1.5 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50">
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-xl border-2 border-dashed border-slate-200 px-4 py-6 text-center text-[12.5px] text-slate-500">No apps yet.</p>
      )}
      {canEdit && (
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const name = adding.trim();
            if (!name || d.apps.some((x) => x.name.toLowerCase() === name.toLowerCase())) return;
            setAdding('');
            void write([...d.apps, { key: appKey(), name, access: 'read' }], `${agent.name}: added ${name}`);
          }}
        >
          <input
            value={adding}
            onChange={(e) => setAdding(e.target.value)}
            list="agent-apps"
            placeholder="Add an app, e.g. Gmail, Shopify, Xero"
            className="flex-1 h-9 px-3 rounded-lg border border-slate-200 text-[13px] outline-none focus:border-indigo-400"
          />
          <datalist id="agent-apps">
            {model.nodes
              .filter((n) => SYSTEM_KINDS.has(n.kind))
              .map((n) => (
                <option key={n.id} value={n.name} />
              ))}
          </datalist>
          <button disabled={!adding.trim() || busy} className="h-9 px-3.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[13px] font-semibold disabled:opacity-40 inline-flex items-center gap-1">
            <Plus className="w-4 h-4" /> Add
          </button>
        </form>
      )}
    </div>
  );
}

// ---- Settings: name, its brief, who it hands over to, approval ----
function AgentSettings({ agent, model, store, canEdit, canApprove, commit, showOnMap, onDeleted, onClearChat }: { agent: CompanyNode; model: CompanyModel; store: MapStore; canEdit: boolean; canApprove: boolean; commit: Props['commit']; showOnMap: ShowOnMap; onDeleted: (name: string) => void; onClearChat: () => void }) {
  const d = agentFromModel(model, agent.id);
  const [name, setName] = useState(d?.name ?? '');
  const [does, setDoes] = useState(d?.does ?? '');
  const [handover, setHandover] = useState(d?.handover ?? '');
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  if (!d) return null;
  const people = model.nodes.filter((n) => n.kind === 'employee' || n.kind === 'role');
  const changed = name !== d.name || does !== d.does || handover !== (d.handover ?? '');
  const state = agent.agent?.approval?.state ?? 'draft';
  const setApproval = async (s: 'pending' | 'approved' | 'rejected') => {
    const p = agent.agent!;
    await commit([updateNodeOp(model, agent.id, { agent: { ...p, approval: { state: s, by: store.actor.name, at: new Date().toISOString(), version: p.version } } })], s === 'approved' ? `Approved "${agent.name}"` : s === 'pending' ? `Asked for approval of "${agent.name}"` : `Rejected "${agent.name}"`);
  };
  const field = 'w-full rounded-lg border border-slate-200 px-3 py-2 text-[13.5px] text-slate-900 outline-none focus:border-indigo-400 disabled:bg-slate-50';
  return (
    <div className="flex-1 overflow-y-auto px-5 py-4">
      <div className="max-w-xl space-y-4">
        <label className="block">
          <span className="text-[12px] font-semibold text-slate-700">Name</span>
          <input value={name} disabled={!canEdit} onChange={(e) => (setName(e.target.value), setSaved(false))} className={`mt-1 ${field}`} />
        </label>
        <label className="block">
          <span className="text-[12px] font-semibold text-slate-700">What it does</span>
          <textarea value={does} disabled={!canEdit} rows={5} onChange={(e) => (setDoes(e.target.value), setSaved(false))} className={`mt-1 ${field} resize-y`} />
        </label>
        <label className="block">
          <span className="text-[12px] font-semibold text-slate-700">When it’s stuck, it asks</span>
          <select value={handover} disabled={!canEdit} onChange={(e) => (setHandover(e.target.value), setSaved(false))} className={`mt-1 ${field} h-10`}>
            <option value="">No one yet</option>
            {people.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        {canEdit && (
          <div className="flex items-center gap-3">
            <button
              disabled={!changed || busy}
              onClick={async () => {
                setBusy(true);
                try {
                  const { ops } = agentToOps(model, { ...d, name, does, handover: handover || undefined }, store.actor);
                  if (ops.length) await commit(ops, `Changed the agent "${name}"`);
                  setSaved(true);
                } finally {
                  setBusy(false);
                }
              }}
              className="h-9 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[13px] font-semibold disabled:opacity-40"
            >
              Save
            </button>
            {saved && <span className="text-[12.5px] text-emerald-700 inline-flex items-center gap-1"><Check className="w-4 h-4" /> Saved</span>}
          </div>
        )}

        <section className="pt-4 border-t border-slate-200 space-y-2">
          <h3 className="text-[13px] font-semibold text-slate-900">Approval</h3>
          <p className="text-[12.5px] text-slate-500">
            {state === 'approved' ? 'Approved to work for the company.' : state === 'pending' ? 'Waiting for an owner or admin to approve it.' : state === 'rejected' ? 'Rejected. Change it and ask again.' : 'A draft. When you’re happy with how it works in Chat, ask for approval.'}
          </p>
          <div className="flex flex-wrap gap-2">
            {canEdit && (state === 'draft' || state === 'rejected') && (
              <button onClick={() => void setApproval('pending')} className="h-8 px-3 rounded-lg border border-slate-300 text-[12.5px] font-semibold text-slate-700 hover:bg-slate-50">
                Ask for approval
              </button>
            )}
            {canApprove && state !== 'approved' && (
              <button onClick={() => void setApproval('approved')} className="h-8 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[12.5px] font-semibold">
                Approve
              </button>
            )}
            {canApprove && state === 'pending' && (
              <button onClick={() => void setApproval('rejected')} className="h-8 px-3 rounded-lg border border-slate-300 text-[12.5px] font-semibold text-slate-700 hover:bg-slate-50">
                Reject
              </button>
            )}
          </div>
        </section>

        <section className="pt-4 border-t border-slate-200 flex flex-wrap gap-2">
          <button onClick={() => showOnMap({ view: 'systems', focusId: agent.id })} className="h-8 px-3 rounded-lg border border-slate-300 text-[12.5px] font-semibold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1.5">
            <MapPin className="w-3.5 h-3.5" /> Show on the map
          </button>
          <button onClick={onClearChat} className="h-8 px-3 rounded-lg border border-slate-300 text-[12.5px] font-semibold text-slate-700 hover:bg-slate-50">
            Clear chat
          </button>
          {canEdit && (
            <button
              onClick={async () => {
                if (!window.confirm(`Delete “${agent.name}”? It comes off the map too.`)) return;
                await commit(deleteNodeOps(model, agent.id), `Deleted the agent "${agent.name}"`);
                onClearChat();
                onDeleted(agent.name);
              }}
              className="h-8 px-3 rounded-lg border border-rose-200 text-[12.5px] font-semibold text-rose-700 hover:bg-rose-50 inline-flex items-center gap-1.5"
            >
              <Trash2 className="w-3.5 h-3.5" /> Delete agent
            </button>
          )}
        </section>
      </div>
    </div>
  );
}

const Empty = ({ text }: { text: string }) => <div className="flex-1 grid place-items-center p-8 text-center text-[13px] text-slate-500">{text}</div>;
