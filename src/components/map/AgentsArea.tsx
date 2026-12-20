// The Company Map's AI Agents area, redone like Claude Duet (user, 2026-12-12: "no flow design like automations. simple tabs
// within AI"). Your agents down the left like chat threads; each agent opens on its own simple tabs: Chat (give it work in
// plain words), Tasks (everything asked, and how it ended), Approvals (changes it wants to make, waiting for a person),
// Apps (what it may see or change) and Settings. A new agent starts from one sentence, no builder.
// Agents run in practice mode (server/agentSim.ts): they read sample data and every change waits here, nothing reaches a
// live app. Chats, tasks and approvals are kept in this browser until agents run live.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUp, Plug, Check, ClipboardList, Inbox, Eye, Loader2, MapPin, MessageSquare, Pencil, Plus, Search, Settings, Trash2, X, XCircle } from 'lucide-react';
import { AiSpark, DoneMark } from '../icons';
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
import { ErrorBoundary } from '../ErrorBoundary';
import { BrandSparkle } from '../Brand';
import { appById } from '../../lib/appCatalog';
import { ExamplesDialog, addAgentExample, addFlowExample } from './ExamplesDialog';
import { useCollection } from './SimulationsArea';
import { ConnectButton } from './ToolsPanel';
import { TOOLS, sheetIdOf, type ToolConnection } from '../../lib/connectors';
import { sealSecret, testConnection, logged, type Connection } from '../../lib/integrations';
import { CORPRAX_CRM, applyToCrm, connectorsOf, crmView, liveFor, runApproved, type AgentCrm } from '../../lib/agentLive';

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
  // The company's Corprax CRM and project boards (the Corprax CRM app)
  crm?: AgentCrm;
}

// Like Claude Duet (user, 2026-12-13): Chat, Tasks (with what's waiting on you) and Make (what it made); apps and
// settings behind the cog
type Tab = 'chat' | 'tasks' | 'make' | 'connectors' | 'settings';
type Step = { type: string; system?: string; detail?: string; denied?: boolean; notConnected?: boolean; call?: unknown };
// call: a change to a live app, run only when approved; result: what the app said
// call: kept as JSON text (Firestore can't hold every API body); auto: added on a scheduled run without asking
type Ask = { id: string; system: string; detail: string; state: 'waiting' | 'approved' | 'declined'; call?: unknown; result?: string; failed?: boolean; running?: boolean; auto?: boolean };
// Messages without a taskId are the agent's normal chat; a task has its own thread (Duet-style, user 2026-12-13: tasks
// only when asked for, chat inside a task works like normal chat)
// Saved in the company's account (companies/{id}/agentMsgs and agentTasks); scheduled runs add to them on the server
type Msg = { id: string; at: string; from: 'you' | 'agent'; text: string; steps?: Step[]; outcome?: string; asks?: Ask[]; taskId?: string; agentId?: string; scheduled?: boolean };
// repeat: runs on its own every 15m/1h/1d/1w (server/agentCron.ts), next at nextRun
type Task = { id: string; title: string; at: string; done?: boolean; agentId?: string; repeat?: string; nextRun?: string; lastRun?: string; lastResult?: string };
const REPEATS: { id: string; label: string }[] = [
  { id: '', label: 'Doesn’t repeat' },
  { id: '15m', label: 'Every 15 minutes' },
  { id: '1h', label: 'Every hour' },
  { id: '1d', label: 'Every day' },
  { id: '1w', label: 'Every week' },
];
const repeatLabel = (r?: string) => REPEATS.find((x) => x.id === (r ?? ''))?.label ?? '';
// A changed repeat runs first at the next check (within a few minutes)
const withRepeat = (t: Task, repeat: string): Task => (repeat ? { ...t, repeat, nextRun: new Date().toISOString() } : { ...t, repeat: undefined, nextRun: undefined });
const parseCall = (c: unknown) => {
  if (typeof c !== 'string') return c;
  try {
    return JSON.parse(c);
  } catch {
    return undefined;
  }
};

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
const loadTasks = (k: string): Task[] => {
  try {
    return JSON.parse(localStorage.getItem(`${k}.tasks`) ?? '[]') as Task[];
  } catch {
    return [];
  }
};

const avatar = (size = 'w-9 h-9') => (
  <span className={`${size} shrink-0 rounded-full grid place-items-center bg-white border border-slate-200`}>
    <BrandSparkle className="w-[58%] h-[58%]" />
  </span>
);

export function AgentsArea({ model, store, canEdit, canApprove, demo, companyName, commit, showOnMap, onLeaveDemo, broken, preset, crm }: Props) {
  const agents = useMemo(() => model.nodes.filter((n) => n.kind === 'agent'), [model]);
  const canApply = canEdit && !demo;
  const [selected, setSelected] = useState<string | 'new' | null>(null);
  const [tab, setTab] = useState<Tab>('chat');
  const [examples, setExamples] = useState(false);
  const [note, setNote] = useState('');
  const current = selected && selected !== 'new' ? agents.find((a) => a.id === selected) : undefined;
  // First agent open by default; "new" when there are none
  useEffect(() => {
    if (selected === 'new' || selected === 'everything') return;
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
  const allMsgs = useCollection<Msg>(store, 'agentMsgs');
  const allTasks = useCollection<Task>(store, 'agentTasks');
  const [openAt, setOpenAt] = useState<{ taskId?: string; nonce: number } | undefined>();
  const openFrom = (agentId: string, taskId?: string) => (setSelected(agentId), setTab('chat'), setOpenAt({ taskId, nonce: Date.now() }));
  // Agents grouped by their department, like Duet's groups
  const groupsOf = useMemo(() => {
    const byDept = new Map<string, CompanyNode[]>();
    for (const a of agents) {
      const dept = nodeById(model, a.departmentId)?.name ?? '';
      byDept.set(dept, [...(byDept.get(dept) ?? []), a]);
    }
    return [...byDept.entries()].sort(([a], [b]) => (a ? (b ? a.localeCompare(b) : -1) : 1));
  }, [agents, model]);
  const allWaiting = allMsgs.reduce((n, m) => n + (m.asks?.filter((a) => a.state === 'waiting').length ?? 0), 0);
  const waiting = (id: string) => allMsgs.filter((m) => m.agentId === id).reduce((n, m) => n + (m.asks?.filter((a) => a.state === 'waiting').length ?? 0), 0);

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-white">
      {demo && (
        <p className="shrink-0 px-4 py-1.5 text-[12px] text-amber-800 bg-amber-50">
          This is the demo company, which can’t be changed.{' '}
          <button className="underline underline-offset-2" onClick={onLeaveDemo}>
            Switch to your company
          </button>
        </p>
      )}
      {note && (
        <p className="shrink-0 flex items-center gap-1.5 px-4 py-1.5 text-[12.5px] text-emerald-900 bg-emerald-50">
          <Check className="w-4 h-4" /> {note}
        </p>
      )}
      <div className="grid grid-cols-[11rem_minmax(0,1fr)] md:grid-cols-[13rem_minmax(0,1fr)] lg:grid-cols-[16rem_minmax(0,1fr)] flex-1 min-h-0 overflow-hidden">
        {/* Your agents, like chat threads */}
        <nav aria-label="Your agents" className="border-r border-slate-200 bg-slate-50/60 flex flex-col min-h-0 min-w-0">
          <div className="px-3 pt-3 pb-2 flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Agents</span>
            <button onClick={() => setExamples(true)} className="text-[11.5px] font-medium text-slate-500 hover:text-slate-900">
              Templates
            </button>
          </div>
          <div className="flex flex-col gap-0.5 px-2 pb-2 min-h-0 overflow-y-auto">
            {canApply && (
              <button
                onClick={() => (setSelected('new'), setStartText(undefined))}
                className={`shrink-0 flex items-center gap-2.5 h-10 px-2.5 rounded-lg text-[13px] font-medium ${selected === 'new' ? 'bg-slate-200/60 text-slate-900' : 'text-slate-600 hover:bg-slate-200/40'}`}
              >
                <span className="w-7 h-7 rounded-full grid place-items-center border border-dashed border-slate-300 text-slate-500">
                  <Plus className="w-3.5 h-3.5" />
                </span>
                New agent
              </button>
            )}
            <button
              onClick={() => setSelected('everything')}
              className={`shrink-0 flex items-center gap-2.5 h-10 px-2.5 rounded-lg text-[13px] font-medium ${selected === 'everything' ? 'bg-slate-200/60 text-slate-900' : 'text-slate-600 hover:bg-slate-200/40'}`}
            >
              <span className="w-7 h-7 rounded-full grid place-items-center bg-slate-100 text-slate-600">
                <Inbox className="w-3.5 h-3.5" />
              </span>
              <span className="flex-1 text-left">Everything</span>
              {allWaiting > 0 && <span className="shrink-0 min-w-[1.25rem] h-5 px-1 rounded-full bg-amber-500 text-white text-[10.5px] font-bold grid place-items-center">{allWaiting}</span>}
            </button>
            {groupsOf.map(([dept, list]) => (
              <React.Fragment key={dept || 'none'}>
                {(groupsOf.length > 1 || dept) && <div className="px-2.5 pt-3 pb-1 text-[10.5px] font-semibold uppercase tracking-wider text-slate-400 truncate">{dept || 'Other'}</div>}
                {list.map((a) => {
                  const on = a.id === selected;
                  const n = waiting(a.id);
                  const missing = broken.get(a.id) ?? [];
                  return (
                    <button
                      key={a.id}
                      onClick={() => (setSelected(a.id), setTab('chat'))}
                      className={`shrink-0 flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left ${on ? 'bg-slate-200/60' : 'hover:bg-slate-200/40'}`}
                    >
                      {avatar('w-7 h-7')}
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-1">
                          <span className={`truncate text-[13px] ${on ? 'font-semibold text-slate-900' : 'font-medium text-slate-700'}`}>{a.name}</span>
                          {missing.length > 0 && <NotWorking names={missing} size={13} />}
                        </span>
                        {a.agent?.approval?.state && a.agent.approval.state !== 'draft' && <span className="block truncate text-[11px] text-slate-500">{STATUS[a.agent.approval.state].label}</span>}
                      </span>
                      {n > 0 && <span className="shrink-0 min-w-[1.25rem] h-5 px-1 rounded-full bg-amber-500 text-white text-[10.5px] font-bold grid place-items-center">{n}</span>}
                    </button>
                  );
                })}
              </React.Fragment>
            ))}
          </div>
        </nav>

        {/* The open agent */}
        <section className="min-h-0 min-w-0 flex flex-col">
          {selected === 'everything' ? (
            <Everything agents={agents} msgs={allMsgs} tasks={allTasks} onOpen={openFrom} />
          ) : selected === 'new' ? (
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
            <ErrorBoundary key={current.id} where="agent" onBack={() => setTab('chat')}>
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
              crm={crm}
              openAt={openAt}
            />
            </ErrorBoundary>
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
// An agent straight from what was asked: a short name, the words as its job, and the apps they mention
// The one-click app that fits an app's name, for its Connect button
const squash = (x: string) => x.toLowerCase().replace(/[^a-z]/g, '').replace(/s$/, '');
export const toolFor = (name: string) => {
  const n = squash(name);
  return n ? TOOLS.find((t) => !t.held && [t.label, t.id].some((x) => squash(x) === n || (n.length > 3 && squash(x).includes(n)) || n.includes(squash(x)))) : undefined;
};

// Connect buttons for apps that aren't connected yet, right in the chat (user, 2026-12-14)
export function ConnectRow({ names, store, companyName, label }: { names: string[]; store: MapStore; companyName: string; label: string }) {
  const tools = [...new Map(names.flatMap((n) => (toolFor(n) ? [[toolFor(n)!.id, toolFor(n)!]] : []))).values()];
  if (!tools.length) return null;
  return (
    <div className="flex flex-wrap items-center gap-2 text-[12px] text-slate-500">
      <span>{label}</span>
      {tools.map((t) => (
        <ConnectButton key={t.id} store={store} provider={t.id} companyName={companyName} connected={false} />
      ))}
    </div>
  );
}

// Every agent starts as a draft: until it's approved, this bar is on every tab with the button that activates it
function ApproveBar({ agent, model, store, canEdit, canApprove, commit }: { agent: CompanyNode; model: CompanyModel; store: MapStore; canEdit: boolean; canApprove: boolean; commit: Props['commit'] }) {
  const [busy, setBusy] = useState(false);
  const state = agent.agent?.approval?.state ?? 'draft';
  if (state === 'approved' || !agent.agent) return null;
  const set = async (s: 'pending' | 'approved') => {
    setBusy(true);
    try {
      const p = agent.agent!;
      await commit([updateNodeOp(model, agent.id, { agent: { ...p, approval: { state: s, by: store.actor.name, at: new Date().toISOString(), version: p.version } } })], s === 'approved' ? `Approved "${agent.name}"` : `Asked for approval of "${agent.name}"`);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="shrink-0 mx-4 mb-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 flex flex-wrap items-center gap-2 text-[12.5px] text-amber-900">
      <span className="flex-1 min-w-[12rem]">
        {state === 'pending' ? 'Waiting for approval. It isn’t active yet: repeating tasks won’t run until it’s approved.' : state === 'rejected' ? 'Rejected. Change it, then approve it to activate it.' : 'Draft: not active yet. Try it in Chat, then approve it to activate it.'}
      </span>
      {canApprove ? (
        <button disabled={busy} onClick={() => void set('approved')} className="h-8 px-3.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[12.5px] font-semibold disabled:opacity-50">
          Approve and activate
        </button>
      ) : (
        canEdit &&
        state !== 'pending' && (
          <button disabled={busy} onClick={() => void set('pending')} className="h-8 px-3.5 rounded-lg border border-amber-300 bg-white text-[12.5px] font-semibold text-amber-900 hover:bg-amber-100 disabled:opacity-50">
            Ask for approval
          </button>
        )
      )}
    </div>
  );
}

function agentFromWords(text: string, name?: string): AgentDraft {
  const words = text.trim().replace(/^(please\s+)?(create|make|build|set up|add)\s+(me\s+)?(an?\s+)?(ai\s+)?agent\s*(that|to|which|who|for)?\s*/i, '');
  const short = (name?.trim() || words.split(/[.,;:\n]/)[0].split(/\s+/).slice(0, 5).join(' ') || 'New agent').slice(0, 60);
  const lower = text.toLowerCase();
  const apps: AgentApp[] = [...TOOLS.filter((t) => !t.held && lower.includes(t.label.toLowerCase().replace(/\.com$/, ''))).map((t) => t.label), ...(/\bcrm\b/i.test(text) ? [CORPRAX_CRM] : [])].map((n) => ({ key: appKey(), name: n, access: 'read' as const }));
  return { name: short.charAt(0).toUpperCase() + short.slice(1), does: text.trim().slice(0, 1000), trigger: '', apps };
}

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
      const ops = replyToOps(model, r, store.actor);
      const preview = applyOps(model, ops);
      const added = new Set(ops.filter((o) => !o.before && o.after).map((o) => o.id));
      const made = preview.nodes.find((n) => n.kind === 'agent' && added.has(n.id));
      const d = made && agentFromModel(preview, made.id);
      // The AI only talked (asked, or said back what it would do): the agent is still made from the words, so asking
      // for one always ends with one (user, 2026-12-14); anything missing is changed after, in Settings and Connectors
      const draft: AgentDraft = d
        ? { ...d, id: undefined, handover: d.handover && nodeById(model, d.handover) ? d.handover : undefined }
        : agentFromWords(what, r.entities?.find((e) => e.kind === 'agent')?.name);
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

// ======================= Everything: every agent's latest, newest first (Duet's feed) =======================
function Everything({ agents, msgs, tasks, onOpen }: { agents: CompanyNode[]; msgs: Msg[]; tasks: Task[]; onOpen: (agentId: string, taskId?: string) => void }) {
  const name = (id?: string) => agents.find((a) => a.id === id)?.name;
  const feed = msgs.filter((m) => m.from === 'agent' && name(m.agentId)).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 60);
  const waiting = msgs.flatMap((m) => (m.asks ?? []).filter((a) => a.state === 'waiting').map((a) => ({ a, m }))).filter(({ m }) => name(m.agentId));
  const plain = (t: string) => t.split('\n').filter((l) => !l.trim().startsWith('|')).join(' ').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/[*_#`>]/g, '').replace(/\s+/g, ' ').trim();
  const when = (at: string) => new Date(at).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  return (
    <>
      <header className="shrink-0 h-14 px-4 flex items-center">
        <h2 className="text-[14px] font-semibold text-slate-900">Everything</h2>
      </header>
      <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4">
        <div className="max-w-3xl mx-auto space-y-6">
        {waiting.length > 0 && (
          <section className="space-y-1.5">
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-amber-700">Needs you ({waiting.length})</h3>
            {waiting.slice(0, 20).map(({ a, m }) => (
              <button key={a.id} onClick={() => onOpen(m.agentId!, m.taskId)} className="w-full flex items-center gap-2.5 rounded-xl bg-amber-50 px-3 py-2.5 text-left hover:bg-amber-100/70">
                {avatar('w-6 h-6')}
                <span className="min-w-0 flex-1 truncate text-[12.5px] text-slate-800">
                  <span className="font-semibold">{name(m.agentId)}</span> wants to change {a.system}: {a.detail}
                </span>
                <span className="shrink-0 text-[11.5px] font-semibold text-amber-800">Review</span>
              </button>
            ))}
          </section>
        )}
        {feed.length ? (
          <ul className="divide-y divide-slate-100">
            {feed.map((m) => {
              const task = tasks.find((t) => t.id === m.taskId);
              return (
                <li key={m.id}>
                  <button onClick={() => onOpen(m.agentId!, m.taskId)} className="w-full flex gap-3 px-2 -mx-2 py-3.5 rounded-lg text-left hover:bg-slate-50">
                    {avatar('w-8 h-8')}
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1.5 text-[12px] text-slate-500">
                        <span className="font-semibold text-slate-900">{name(m.agentId)}</span>
                        {task && <span className="truncate">· {task.title}</span>}
                        {m.scheduled && <span className="shrink-0 rounded bg-slate-100 px-1 text-[10.5px]">Scheduled</span>}
                        <span className="ml-auto shrink-0">{when(m.at)}</span>
                      </span>
                      <span className="mt-0.5 block text-[13px] text-slate-700 line-clamp-2">{plain(m.text)}</span>
                      {hasTable(m.text) && <span className="mt-1 inline-block text-[11.5px] text-indigo-700">Has a table</span>}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="pt-10 text-center text-[13px] text-slate-500">Nothing yet. Give an agent a job and its work shows here.</p>
        )}
        </div>
      </div>
    </>
  );
}

// ======================= One agent, on simple tabs =======================
const TABS: { id: Tab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'chat', label: 'Chat', icon: MessageSquare },
  { id: 'tasks', label: 'Tasks', icon: ClipboardList },
  { id: 'make', label: 'Make', icon: AiSpark },
  // Its apps on a tab of their own, and the cog with the other tabs (user, 2026-12-14)
  { id: 'connectors', label: 'Connectors', icon: Plug },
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
  crm?: AgentCrm;
  // From the Everything feed: open this task's chat (or the main chat)
  openAt?: { taskId?: string; nonce: number };
}) {
  const { agent, model, tab, setTab, companyName } = props;
  const k = keyOf(companyName, agent.id);
  const { store } = props;
  const msgDocs = useCollection<Msg>(store, 'agentMsgs');
  const taskDocs = useCollection<Task>(store, 'agentTasks');
  const msgs = useMemo(() => msgDocs.filter((m) => m.agentId === agent.id).sort((a, b) => a.at.localeCompare(b.at)), [msgDocs, agent.id]);
  const tasks = useMemo(() => taskDocs.filter((t) => t.agentId === agent.id).sort((a, b) => a.at.localeCompare(b.at)), [taskDocs, agent.id]);
  const latest = useRef(msgs);
  latest.current = msgs;
  // Saves only what changed (never deletes: scheduled runs may have added messages meanwhile)
  const upsert = <T extends { id: string }>(c: 'agentMsgs' | 'agentTasks', now: T[], next: T[]) => {
    const before = new Map(now.map((x) => [x.id, JSON.stringify(x)]));
    for (const x of next) if (before.get(x.id) !== JSON.stringify(x)) void store.putDoc(c, { ...x, agentId: agent.id }).catch((e) => console.error('[agents]', e));
  };
  const save = (next: Msg[]) => {
    upsert('agentMsgs', latest.current, next);
    latest.current = next;
    props.onChanged();
  };
  const saveTasks = (next: Task[]) => upsert('agentTasks', tasks, next);
  const removeTask = (id: string) => void store.removeDoc('agentTasks', id);
  const clearAll = () => {
    for (const m of msgs) void store.removeDoc('agentMsgs', m.id);
    for (const t of tasks) void store.removeDoc('agentTasks', t.id);
  };
  // Chats from before they were kept in the account (this browser only): moved in once
  useEffect(() => {
    if (store.readOnly) return;
    const old = load(k);
    const oldTasks = loadTasks(k);
    if (!old.length && !oldTasks.length) return;
    for (const m of old) void store.putDoc('agentMsgs', { ...m, agentId: agent.id, asks: m.asks?.map((a) => ({ ...a, call: a.call && typeof a.call !== 'string' ? JSON.stringify(a.call) : a.call })) });
    for (const t of oldTasks) void store.putDoc('agentTasks', { ...t, agentId: agent.id });
    try {
      localStorage.removeItem(k);
      localStorage.removeItem(`${k}.tasks`);
    } catch {
      // Left behind: moved again next time, same ids, no copies
    }
  }, [k]);
  const [taskId, setTaskId] = useState<string | undefined>();
  const task = tasks.find((t) => t.id === taskId);
  const openTask = (id?: string) => (setTaskId(id), setTab('chat'));
  useEffect(() => {
    if (props.openAt) openTask(props.openAt.taskId);
  }, [props.openAt?.nonce]);
  const asks = msgs.flatMap((m) => (m.asks ?? []).map((a) => ({ ...a, msg: m })));
  const open = asks.filter((a) => a.state === 'waiting').length;
  const patchAsk = (id: string, patch: Partial<Ask>) => save(latest.current.map((m) => (m.asks?.some((a) => a.id === id) ? { ...m, asks: m.asks.map((a) => (a.id === id ? { ...a, ...patch } : a)) } : m)));
  // Approving a change to a live app runs it for real, exactly as asked
  const decide = async (id: string, state: Ask['state']) => {
    const ask = asks.find((a) => a.id === id);
    if (state !== 'approved' || !ask?.call) return patchAsk(id, { state });
    patchAsk(id, { state, running: true });
    const call = parseCall(ask.call) as { live?: { kind?: string }; body?: { actions?: unknown[] } } | undefined;
    const r =
      call?.live?.kind === 'corprax'
        ? props.crm
          ? applyToCrm(props.crm, (call.body?.actions ?? []) as Parameters<typeof applyToCrm>[1])
          : { ok: false, result: 'The Corprax CRM isn’t open for this map: switch to your company’s view and approve it again.' }
        : await runApproved(call);
    patchAsk(id, { running: false, result: r.result.slice(0, 1500), failed: !r.ok });
    // A new Google Sheet it made becomes its findings sheet: it keeps adding to that one from now on
    const c = (parseCall(ask.call) ?? {}) as { method?: string; path?: string; live?: { provider?: string } };
    const sheetId = r.ok && c.live?.provider === 'google-sheet' && c.method === 'POST' && /^\/?v4\/spreadsheets\/?(\?|$)/.test(c.path ?? '') ? r.result.match(/"spreadsheetId"\s*:\s*"([\w-]{20,})"/)?.[1] : undefined;
    if (sheetId) {
      const url = `https://docs.google.com/spreadsheets/d/${sheetId}/edit`;
      await setFindingsSheet(url);
      const from = latest.current.find((m) => m.asks?.some((a) => a.id === id));
      save([...latest.current, { id: uid(), at: new Date().toISOString(), from: 'agent', text: `Made your findings sheet: [Open it](${url}). I’ll keep adding to this one.`, taskId: from?.taskId }]);
    }
  };
  // The one Google Sheet it keeps its findings in (kept on the agent, so the whole team's chats use it)
  const setFindingsSheet = async (url: string) => {
    const meta = { ...(agent.metadata ?? {}) };
    if (url) meta.FindingsSheet = url;
    else delete meta.FindingsSheet;
    if (props.canEdit) await props.commit([updateNodeOp(model, agent.id, { metadata: meta })], url ? `${agent.name}: findings sheet set` : `${agent.name}: findings sheet removed`).catch(() => {});
  };
  const status = STATUS[agent.agent?.approval?.state ?? 'draft'] ?? STATUS.draft;
  const [about, setAbout] = useState(false);

  return (
    <>
      <header className="shrink-0 h-14 px-4 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3">
        <div className="min-w-0 flex items-center gap-2.5">
          {avatar('w-7 h-7')}
          <div className="min-w-0">
            <button onClick={() => setAbout((x) => !x)} title="What this agent does" className="block max-w-full truncate text-left text-[14px] font-semibold text-slate-900 hover:underline underline-offset-2">
              {agent.name} <span className="font-normal text-[12px] text-slate-400">{about ? 'Hide' : 'About'}</span>
            </button>
          </div>
          {status.label !== 'Draft' && <span className={`shrink-0 rounded px-1.5 py-px text-[11px] font-medium ${status.cls}`}>{status.label}</span>}
        </div>
        <div role="tablist" className="inline-flex p-0.5 rounded-full bg-slate-100">
          {TABS.map((t) => (
            <button
              key={t.id}
              role="tab"
              aria-selected={tab === t.id}
              title={t.label}
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-1.5 h-8 ${t.id === 'settings' ? 'px-2.5' : 'px-4'} rounded-full text-[13px] font-medium ${tab === t.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}
            >
              {t.id === 'settings' ? <Settings className="w-4 h-4" aria-label="Settings" /> : t.label}
              {t.id === 'tasks' && open > 0 && <span className="min-w-[1.1rem] h-[1.1rem] px-1 rounded-full bg-amber-500 text-white text-[10px] font-bold grid place-items-center">{open}</span>}
            </button>
          ))}
        </div>
        <div />
      </header>
      <ApproveBar agent={agent} model={model} store={store} canEdit={props.canEdit} canApprove={props.canApprove} commit={props.commit} />
      {about && (
        <div className="shrink-0 px-4 pb-3">
          <div className="max-w-3xl mx-auto">
            <AgentSummary agent={agent} model={model} />
          </div>
        </div>
      )}
      <div className="flex-1 min-h-0 flex flex-col">
        <TabBoundary key={tab} onBack={() => setTab('chat')}>
        {tab === 'chat' && <Chat {...props} msgs={msgs} save={save} decide={decide} task={task} tasks={tasks} saveTasks={saveTasks} openTask={openTask} />}
        {tab === 'tasks' && (
          <div className="flex-1 min-h-0 overflow-y-auto [&>*]:max-w-3xl [&>*]:mx-auto">
            {asks.some((a) => a.state === 'waiting') && (
              <section className="px-5 pt-4 space-y-2">
                <h3 className="text-[11px] font-semibold uppercase tracking-wider text-amber-700">Needs you ({asks.filter((a) => a.state === 'waiting').length})</h3>
                {asks.filter((a) => a.state === 'waiting').map((a) => (
                  <AskCard key={a.id} ask={a} decide={decide} />
                ))}
              </section>
            )}
            <Tasks msgs={msgs} tasks={tasks} saveTasks={saveTasks} removeTask={removeTask} onOpen={openTask} canEdit={props.canEdit} />
          </div>
        )}
        {tab === 'make' && <Made agent={agent} msgs={msgs} tasks={tasks} onOpen={openTask} />}
        {tab === 'connectors' && (
          <div className="flex-1 min-h-0 overflow-y-auto [&>*]:max-w-3xl [&>*]:mx-auto">
            <Apps {...props} />
          </div>
        )}
        {tab === 'settings' && (
          <div className="flex-1 min-h-0 overflow-y-auto [&>*]:max-w-3xl [&>*]:mx-auto">
            <div className="px-5 pt-4">
              <AgentSummary agent={agent} model={model} />
            </div>
            <AgentSettings {...props} onClearChat={() => (clearAll(), setTaskId(undefined))} />
          </div>
        )}
        </TabBoundary>
      </div>
    </>
  );
}

// ---- Chat: give it work in plain words ----
function Chat({ crm, agent, model, store, canEdit, companyName, msgs: all, save, decide, setTab, task, tasks, saveTasks, openTask }: { agent: CompanyNode; model: CompanyModel; canEdit: boolean; companyName: string; crm?: AgentCrm; store: MapStore; msgs: Msg[]; save: (m: Msg[]) => void; decide: (id: string, s: Ask['state']) => void; setTab: (t: Tab) => void; task?: Task; tasks: Task[]; saveTasks: (t: Task[]) => void; openTask: (id?: string) => void }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  // This thread only: the normal chat, or one task's chat
  const msgs = all.filter((m) => m.taskId === task?.id);
  const taskOf = task;
  const tools = useCollection<ToolConnection>(store, 'mapTools');
  const conns = useCollection<Connection>(store, 'mapConnections');
  useEffect(() => {
    void end.current?.scrollIntoView({ block: 'end' });
  }, [msgs.length, busy, task?.id]);
  const apps = agent.agent?.scopes.length ?? 0;
  const notLive = (agentFromModel(model, agent.id)?.apps ?? []).filter((a) => !liveFor(a.key, a.name, tools, conns)).map((a) => a.name);

  const send = async () => {
    const task = text.trim();
    const thread = taskOf;
    if (!task || busy || !agent.agent) return;
    const mine: Msg = { id: uid(), at: new Date().toISOString(), from: 'you', text: task, taskId: thread?.id };
    const before = [...all, mine];
    save(before);
    setText('');
    setBusy(true);
    // The last few turns, so it can carry on from what was said
    const sheet = agent.metadata?.FindingsSheet;
    const sheetsLive = agent.agent?.scopes.some((sc) => liveFor(sc.systemId, nodeById(model, sc.systemId)?.name ?? '', tools, conns)?.kind === 'nango' && (liveFor(sc.systemId, nodeById(model, sc.systemId)?.name ?? '', tools, conns) as { provider: string }).provider === 'google-sheet');
    const context = [
      ...(sheet
        ? [`Your findings sheet (Google Sheets, id ${sheetIdOf(sheet) ?? ''}): ${sheet}. When findings are to be saved, append them there (read its tabs and header row first); never create another sheet unless the manager asks for a new one.`]
        : sheetsLive
          ? ['You have no findings sheet yet. If the manager wants findings kept in a Google Sheet, create one: POST /v4/spreadsheets with a clear title, a first tab and a header row in its data. Once approved it becomes your findings sheet and you add to it from then on.']
          : []),
      ...msgs.slice(-6).map((m) => `${m.from === 'you' ? 'Manager' : agent.name}: ${m.text}${(m.asks ?? []).map((a) => ` [Change to ${a.system} (${a.detail}): ${a.state}${a.result ? `, ${a.failed ? 'failed' : 'done'}: ${a.result.slice(0, 300)}` : ''}]`).join('')}`),
    ];
    const req = agentRequest(model, agent, task, context, {});
    req.agent.scopes = req.agent.scopes.map((s) => ({ ...s, live: liveFor(s.systemId, s.system, tools, conns) }));
    const usesCrm = req.agent.scopes.some((s) => s.live?.kind === 'corprax');
    const r = await runAgentSim({ ...req, chat: true, taskTitle: thread?.title, connectors: connectorsOf(agent, conns), ...(usesCrm && crm && { crm: crmView(crm) }) });
    setBusy(false);
    const steps = r.actions.filter((a) => a.type === 'read' || a.type === 'write' || a.type === 'escalate' || a.type === 'search' || a.type === 'task');
    // Tasks only when asked for one (it calls create_task then)
    const made = r.actions.filter((a) => a.type === 'task' && a.detail).map((a) => withRepeat({ id: uid(), title: a.detail!, at: new Date().toISOString() }, (a as { repeat?: string }).repeat ?? ''));
    if (made.length) saveTasks([...tasks, ...made]);
    // Its full answer in words, not a finish/escalate summary
    const said = r.actions.filter((a) => a.type === 'message').map((a) => a.detail).filter(Boolean).pop() ?? r.actions.filter((a) => a.type === 'finish').map((a) => a.detail).filter(Boolean).pop();
    const reply =
      r.error === 'no-credit' ? 'Your company is out of AI credit, so I can’t work on this yet.' : r.error ? 'Something went wrong and I couldn’t start. Try again in a moment.' : said || r.summary || 'Done.';
    const asks: Ask[] = steps.filter((s) => s.type === 'write' && !s.denied).map((s) => ({ id: uid(), system: s.system ?? 'an app', detail: s.detail ?? '', state: 'waiting', ...((s as Step).call ? { call: JSON.stringify((s as Step).call) } : {}) }));
    save([...before, { id: uid(), at: new Date().toISOString(), from: 'agent', text: reply, steps: steps.map((s) => ({ ...s, call: undefined })), outcome: r.outcome, asks, taskId: thread?.id }]);
  };

  return (
    <>
      {task && (
        <div className="px-5 py-2 border-b border-slate-200 flex items-center gap-2 text-[12.5px]">
          <button onClick={() => openTask(undefined)} className="text-slate-500 hover:text-slate-800">
            ← Chat
          </button>
          <ClipboardList className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          <span className="min-w-0 flex-1 truncate font-medium text-slate-800">{task.title}</span>
          {canEdit ? (
            <select
              aria-label="Repeat"
              value={task.repeat ?? ''}
              onChange={(e) => saveTasks(tasks.map((t) => (t.id === task.id ? withRepeat(t, e.target.value) : t)))}
              className="shrink-0 h-7 rounded-md border border-slate-300 bg-white px-1.5 text-[12px] text-slate-700"
            >
              {REPEATS.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.label}
                </option>
              ))}
            </select>
          ) : (
            task.repeat && <span className="shrink-0 text-[12px] text-slate-500">{repeatLabel(task.repeat)}</span>
          )}
          {canEdit && (
            <button onClick={() => saveTasks(tasks.map((t) => (t.id === task.id ? { ...t, done: !t.done } : t)))} className="shrink-0 h-7 px-2.5 rounded-md border border-slate-300 text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1">
              <Check className="w-3.5 h-3.5" /> {task.done ? 'Reopen' : 'Mark done'}
            </button>
          )}
        </div>
      )}
      <div className="flex-1 min-h-0 overflow-y-auto px-5 py-6">
        <div className="max-w-3xl mx-auto space-y-6">
        {task && !msgs.length && <p className="text-center pt-10 text-[13px] text-slate-500">Chat with {agent.name} about this task.</p>}
        {!task && !msgs.length && (
          <div className="max-w-md mx-auto text-center pt-10">
            {avatar('w-11 h-11 mx-auto')}
            <p className="mt-3 text-[14px] font-medium text-slate-800">Give {agent.name} a job</p>
            <div className="mt-4">
              <AgentSummary agent={agent} model={model} />
            </div>
            <p className="mt-3 text-[12.5px] text-slate-500">
              {apps ? `Ask it anything. It can search the web and works in ${apps} app${apps === 1 ? '' : 's'}, asking you before it changes anything.` : 'Ask it anything: it can answer and search the web. Add apps in Connectors for work in your tools.'}
            </p>
          </div>
        )}
        {msgs.map((m) =>
          m.from === 'you' ? (
            <div key={m.id} className="flex justify-end">
              <div className="max-w-[80%] rounded-2xl bg-slate-100 text-slate-900 px-4 py-2.5 text-[14px] whitespace-pre-wrap">{m.text}</div>
            </div>
          ) : (
            <div key={m.id} className="flex gap-3">
              <BrandSparkle className="w-5 h-5 mt-0.5 shrink-0" />
              <div className="min-w-0 flex-1 space-y-2.5">
                <div className="max-w-full text-[14.5px] leading-relaxed text-slate-900 [&>p:first-child]:mt-0">
                  <Markdown text={m.text} exportTables />
                </div>
                {canEdit && m.steps?.some((s) => s.notConnected) && (
                  <ConnectRow names={m.steps.filter((s) => s.notConnected && s.system && notLive.includes(s.system)).map((s) => s.system!)} store={store} companyName={companyName} label="Connect to make it real:" />
                )}
                {!!m.steps?.length && (
                  <details className="text-[12px] text-slate-500">
                    <summary className="cursor-pointer select-none">What it did ({m.steps.length})</summary>
                    <ul className="mt-1.5 space-y-1 pl-1">
                      {m.steps.map((s, i) => (
                        <li key={i} className="flex gap-1.5">
                          {s.type === 'task' ? <ClipboardList className="w-3.5 h-3.5 mt-px shrink-0" /> : s.type === 'search' ? <Search className="w-3.5 h-3.5 mt-px shrink-0" /> : s.type === 'read' ? <Eye className="w-3.5 h-3.5 mt-px shrink-0" /> : s.type === 'escalate' ? <ArrowUp className="w-3.5 h-3.5 mt-px shrink-0 text-amber-600" /> : s.denied ? <XCircle className="w-3.5 h-3.5 mt-px shrink-0 text-rose-600" /> : <Pencil className="w-3.5 h-3.5 mt-px shrink-0 text-indigo-600" />}
                          <span>
                            {s.type === 'task' ? 'Added a task' : s.type === 'search' ? 'Searched the web' : s.notConnected ? `${s.system} isn’t connected` : s.type === 'read' ? `Looked in ${s.system}` : s.type === 'escalate' ? 'Handed to a person' : s.denied ? `Wasn’t allowed to change ${s.system}` : `Wants to change ${s.system}`}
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
          <div className="flex gap-3 items-center text-[13px] text-slate-500">
            <BrandSparkle className="w-5 h-5 shrink-0" busy />
            <Loader2 className="w-4 h-4 animate-spin" /> Working on it…
          </div>
        )}
        </div>
        <div ref={end} />
      </div>
      <div className="px-5 pb-4 pt-2 max-w-3xl w-full mx-auto">
        {canEdit && notLive.length > 0 && (
          <div className="mb-2">
            <ConnectRow names={notLive} store={store} companyName={companyName} label="Not connected yet:" />
          </div>
        )}
        <form className="rounded-3xl border border-slate-200 bg-white shadow-[0_2px_12px_rgba(15,23,42,0.06)] focus-within:border-slate-300 flex items-end gap-2 p-2" onSubmit={(e) => (e.preventDefault(), void send())}>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && (e.preventDefault(), void send())}
            rows={1}
            disabled={!canEdit}
            aria-label={`Message ${agent.name}`}
            placeholder={canEdit ? (task ? `Message ${agent.name} about this task…` : `Ask ${agent.name} anything…`) : 'Only owners, admins and editors can give agents work.'}
            className="flex-1 resize-none max-h-32 px-2.5 py-2 text-[13.5px] text-slate-900 placeholder:text-slate-400 outline-none bg-transparent"
          />
          <button disabled={busy || !text.trim() || !canEdit} aria-label="Send" className="w-9 h-9 shrink-0 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white grid place-items-center disabled:opacity-30">
            <ArrowUp className="w-4 h-4" />
          </button>
        </form>
        <p className="mt-1.5 text-center text-[11px] text-slate-400">
          Searches the web and works in its apps. Every change waits for your OK.{' '}
          <button className="underline underline-offset-2" onClick={() => setTab('connectors')}>
            Its connectors
          </button>
        </p>
      </div>
    </>
  );
}

// What the app said, in words: a raw API reply (JSON) is summed up, with the reply itself behind Details
function ResultLine({ text, failed }: { text: string; failed?: boolean }) {
  const body = text.replace(/^HTTP \d+\.\s*/, '');
  const raw = /^[\[{]/.test(body.trim());
  let summary = body;
  if (raw) {
    try {
      const j = JSON.parse(body);
      const err = j?.error?.message ?? j?.message ?? (typeof j?.error === 'string' ? j.error : '');
      const sheet = j?.spreadsheetUrl ?? (j?.spreadsheetId ? `https://docs.google.com/spreadsheets/d/${j.spreadsheetId}/edit` : '');
      const rows = j?.updates?.updatedRows;
      summary = failed ? `The app said: ${err || 'it couldn’t do it'}` : rows ? `Added ${rows} row${rows === 1 ? '' : 's'}.` : sheet ? 'Sheet created.' : 'Done.';
    } catch {
      summary = failed ? 'The app refused it.' : 'Done.';
    }
  }
  return (
    <div className="mt-1 text-[11.5px] text-slate-500">
      <span className="whitespace-pre-wrap break-words">{raw ? summary : body.slice(0, 400)}</span>
      {raw && (
        <details className="mt-0.5">
          <summary className="cursor-pointer select-none">Details</summary>
          <pre className="mt-1 max-h-32 overflow-auto rounded bg-slate-50 p-2 text-[10.5px] whitespace-pre-wrap break-all">{text}</pre>
        </details>
      )}
    </div>
  );
}

function AskCard({ ask, decide }: { ask: Ask; decide: (id: string, s: Ask['state']) => void }) {
  return (
    <div className={`rounded-2xl px-3.5 py-3 text-[12.5px] ${ask.state === 'waiting' ? 'bg-amber-50 ring-1 ring-amber-200/70' : 'bg-slate-50'}`}>
      <div className="font-semibold text-slate-800">
        Change {ask.system} {ask.call ? <span className="ml-1 rounded bg-emerald-100 px-1 py-px text-[10px] font-bold uppercase text-emerald-800">Live</span> : <span className="ml-1 rounded bg-slate-100 px-1 py-px text-[10px] font-bold uppercase text-slate-500">Practice</span>}
      </div>
      {ask.detail && <div className="mt-0.5 text-slate-600 whitespace-pre-wrap">{ask.detail}</div>}
      {ask.state === 'waiting' ? (
        <div className="mt-2 flex gap-1.5">
          <button onClick={() => decide(ask.id, 'approved')} className="h-7 px-3 rounded-md bg-indigo-600 hover:bg-indigo-700 text-white text-[12px] font-semibold inline-flex items-center gap-1">
            <Check className="w-3.5 h-3.5" /> Approve
          </button>
          <button onClick={() => decide(ask.id, 'declined')} className="h-7 px-3 rounded-md border border-slate-300 text-slate-700 text-[12px] font-semibold hover:bg-slate-50 inline-flex items-center gap-1">
            <X className="w-3.5 h-3.5" /> Decline
          </button>
        </div>
      ) : (
        <>
          <div className={`mt-1.5 inline-flex items-center gap-1 text-[11.5px] font-semibold ${ask.state === 'approved' ? (ask.failed ? 'text-rose-700' : 'text-emerald-700') : 'text-slate-500'}`}>
            {ask.running ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : ask.state === 'approved' && !ask.failed ? <DoneMark className="w-3.5 h-3.5" /> : <XCircle className="w-3.5 h-3.5" />}
            {ask.state === 'declined' ? 'Declined' : ask.running ? 'Running…' : ask.failed ? (ask.auto ? 'Tried automatically, but it failed' : 'Approved, but it failed') : ask.auto ? 'Added automatically (scheduled run)' : ask.call ? 'Approved and done' : `Nothing was saved: ${ask.system} isn’t connected (practice). Connect it in the Connectors tab to make real changes`}
          </div>
          {ask.result && <ResultLine text={ask.result} failed={ask.failed} />}
        </>
      )}
    </div>
  );
}

// ---- Tasks: only what was made a task (asked for in chat, or added here); each opens its own chat ----
function Tasks({ msgs, tasks, saveTasks, removeTask, onOpen, canEdit }: { msgs: Msg[]; tasks: Task[]; saveTasks: (t: Task[]) => void; removeTask: (id: string) => void; onOpen: (id: string) => void; canEdit: boolean }) {
  const [title, setTitle] = useState('');
  const add = () => {
    const t = title.trim();
    if (!t) return;
    const task = { id: uid(), title: t, at: new Date().toISOString() };
    saveTasks([...tasks, task]);
    setTitle('');
    onOpen(task.id);
  };
  const statusOf = (t: Task) => {
    const mine = msgs.filter((m) => m.taskId === t.id);
    if (mine.some((m) => m.asks?.some((a) => a.state === 'waiting'))) return { label: 'Needs your OK', cls: 'bg-amber-50 text-amber-700' };
    if (t.done) return OUTCOME.completed;
    return mine.length ? { label: 'In progress', cls: 'bg-indigo-50 text-indigo-700' } : { label: 'To do', cls: 'bg-slate-100 text-slate-600' };
  };
  return (
    <div className="flex-1 min-h-0 flex flex-col">
      {canEdit && (
        <form className="px-5 pt-3 flex gap-2" onSubmit={(e) => (e.preventDefault(), add())}>
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="New task…" aria-label="New task" className="flex-1 h-9 rounded-lg border border-slate-300 px-3 text-[13px] outline-none focus:border-indigo-400" />
          <button disabled={!title.trim()} className="h-9 px-3 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[12.5px] font-semibold inline-flex items-center gap-1 disabled:opacity-30">
            <Plus className="w-4 h-4" /> Add
          </button>
        </form>
      )}
      {!tasks.length ? (
        <Empty text="No tasks yet. Add one here, or ask it in Chat to make a task." />
      ) : (
        <ul className="flex-1 overflow-y-auto px-5 py-3 divide-y divide-slate-100">
          {[...tasks].reverse().map((t) => {
            const o = statusOf(t);
            return (
              <li key={t.id} className="flex items-center gap-2">
                <button onClick={() => onOpen(t.id)} className="min-w-0 flex-1 py-3 flex items-start gap-3 text-left hover:bg-slate-50 rounded-lg px-2 -mx-2">
                  <span className="min-w-0 flex-1">
                    <span className={`block text-[13.5px] line-clamp-2 ${t.done ? 'text-slate-400 line-through' : 'text-slate-900'}`}>{t.title}</span>
                    <span className="block mt-0.5 text-[11.5px] text-slate-400">
                      {t.repeat && !t.done ? `${repeatLabel(t.repeat)}${t.lastRun ? ` · last ran ${new Date(t.lastRun).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}` : ' · first run within a few minutes'}` : new Date(t.at).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </span>
                  <span className={`shrink-0 rounded px-1.5 py-px text-[11px] font-medium ${o.cls}`}>{o.label}</span>
                </button>
                {canEdit && (
                  <button aria-label="Delete task" onClick={() => removeTask(t.id)} className="shrink-0 p-1.5 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

// ---- Make: what it made (Duet's Make tab): its findings sheet, sheets it created, and every table it wrote ----
const hasTable = (text: string) => /\n?\|[^\n]+\|\s*\n\|[\s:|-]+\|/.test(text);
function Made({ agent, msgs, tasks, onOpen }: { agent: CompanyNode; msgs: Msg[]; tasks: Task[]; onOpen: (id?: string) => void }) {
  const [open, setOpen] = useState<string | null>(null);
  const sheet = agent.metadata?.FindingsSheet;
  const tables = msgs.filter((m) => m.from === 'agent' && hasTable(m.text)).reverse();
  const when = (at: string) => new Date(at).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  if (!sheet && !tables.length) return <Empty text="Nothing made yet. Sheets it keeps and tables it writes appear here." />;
  return (
    <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 space-y-2 [&>*]:max-w-3xl [&>*]:mx-auto">
      {sheet && (
        <a href={sheet} target="_blank" rel="noreferrer" className="flex items-center gap-3 rounded-xl border border-slate-200 px-3.5 py-3 hover:bg-slate-50">
          <span className="w-9 h-9 shrink-0 rounded-lg grid place-items-center bg-emerald-50 text-emerald-700 text-[11px] font-bold">GS</span>
          <span className="min-w-0 flex-1">
            <span className="block text-[13.5px] font-medium text-slate-900">Findings sheet</span>
            <span className="block truncate text-[11.5px] text-slate-500">Google Sheets · it keeps adding to this one</span>
          </span>
        </a>
      )}
      {tables.map((m) => {
        const first = m.text.split('\n').find((l) => l.trim() && !l.trim().startsWith('|'))?.replace(/[*_#]/g, '').trim() || 'Table';
        const rows = m.text.split('\n').filter((l) => l.trim().startsWith('|')).length - 2;
        const task = tasks.find((t) => t.id === m.taskId);
        return (
          <div key={m.id} className="rounded-xl border border-slate-200">
            <button onClick={() => setOpen(open === m.id ? null : m.id)} className="w-full flex items-center gap-3 px-3.5 py-3 text-left hover:bg-slate-50 rounded-xl">
              <span className="w-9 h-9 shrink-0 rounded-lg grid place-items-center bg-indigo-50 text-indigo-700">
                <ClipboardList className="w-4 h-4" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13.5px] font-medium text-slate-900">{first}</span>
                <span className="block truncate text-[11.5px] text-slate-500">
                  {Math.max(rows, 0)} rows · {when(m.at)}
                  {task ? ` · ${task.title}` : ''}
                </span>
              </span>
            </button>
            {open === m.id && (
              <div className="px-3.5 pb-3 text-[13px]">
                <Markdown text={m.text} exportTables />
                <button onClick={() => onOpen(m.taskId)} className="mt-1 text-[12px] text-indigo-700 underline underline-offset-2">
                  Open the chat
                </button>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

// ---- Apps: what it may see or change ----
function Apps({ agent, model, store, canEdit, commit, companyName }: { agent: CompanyNode; model: CompanyModel; store: MapStore; canEdit: boolean; commit: Props['commit']; companyName: string }) {
  const d = agentFromModel(model, agent.id);
  const tools = useCollection<ToolConnection>(store, 'mapTools');
  const conns = useCollection<Connection>(store, 'mapConnections');
  // The one-click app that fits an app's name, for its Connect button
  const [adding, setAdding] = useState('');
  const [busy, setBusy] = useState(false);
  const [saveError, setSaveError] = useState('');
  if (!d) return null;
  const write = async (apps: AgentApp[], summary: string) => {
    setBusy(true);
    setSaveError('');
    try {
      if (store.readOnly) throw new Error('This map can only be viewed here, so its agents can’t be changed.');
      const { ops } = agentToOps(model, { ...d, apps }, store.actor);
      if (ops.length) await commit(ops, summary);
    } catch (e) {
      // Said, not swallowed: a refused save used to look like a button that does nothing
      setSaveError(`Couldn’t save: ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  };
  // Access follows the app's allowed actions: Can change allows all of them, Can see only its searches
  const setAccess = (x: AgentApp, v: 'read' | 'write'): AgentApp => {
    const mods = appById(x.app)?.modules.filter((m) => m.kind !== 'trigger');
    return mods ? { ...x, access: v, actions: mods.filter((m) => v === 'write' || m.kind === 'search').map((m) => m.id) } : { ...x, access: v, actions: undefined };
  };
  const access = (a: AgentApp) => (a.app && a.actions ? (a.actions.length ? a.access : 'read') : a.access);
  return (
    <div className="px-5 py-4 space-y-3">
      {saveError && <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[12.5px] text-rose-800">{saveError}</p>}
      {!canEdit && <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[12.5px] text-amber-900">You can view this agent but not change it on this map.</p>}
      <p className="text-[12.5px] text-slate-500">It can only use these apps. Connected apps are live (your real data); the rest are practice with sample data. “Can change” still asks you before every change.</p>
      {d.apps.length ? (
        <ul className="rounded-xl border border-slate-200 divide-y divide-slate-100">
          {d.apps.map((a) => (
            <li key={a.key} className="flex items-center gap-3 px-3.5 py-2.5">
              <span className="flex-1 min-w-0 flex items-center gap-2 flex-wrap">
                <span className="truncate text-[13.5px] font-medium text-slate-900">{a.name}</span>
                {liveFor(a.key, a.name, tools, conns) ? (
                  <span className="rounded bg-emerald-100 px-1.5 py-px text-[10.5px] font-bold uppercase text-emerald-800">Live</span>
                ) : (
                  <>
                    <span className="rounded bg-slate-100 px-1.5 py-px text-[10.5px] font-bold uppercase text-slate-500">Practice</span>
                    {canEdit && toolFor(a.name) && <ConnectButton store={store} provider={toolFor(a.name)!.id} companyName={companyName} connected={false} />}
                  </>
                )}
              </span>
              <div className="inline-flex rounded-lg border border-slate-200 p-0.5 text-[12px]">
                {(['read', 'write'] as const).map((v) => (
                  <button
                    key={v}
                    disabled={!canEdit || busy}
                    onClick={() => access(a) !== v && void write(d.apps.map((x) => (x.key === a.key ? setAccess(x, v) : x)), `${agent.name}: ${v === 'write' ? 'can change' : 'can only see'} ${a.name}`)}
                    className={`h-7 px-2.5 rounded-md font-medium ${access(a) === v ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100'}`}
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
            {[...new Set([...model.nodes.filter((n) => SYSTEM_KINDS.has(n.kind)).map((n) => n.name), ...TOOLS.filter((t) => !t.held).map((t) => t.label)])].map((name) => (
              <option key={name} value={name} />
            ))}
          </datalist>
          <button disabled={!adding.trim() || busy} className="h-9 px-3.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[13px] font-semibold disabled:opacity-40 inline-flex items-center gap-1">
            <Plus className="w-4 h-4" /> Add
          </button>
        </form>
      )}
      {canEdit && (
        <div>
          <p className="text-[11.5px] text-slate-400 mb-1.5">One-click apps (add, then Connect to make it live)</p>
          <div className="flex flex-wrap gap-1.5">
            {!d.apps.some((a) => liveFor(a.key, a.name, [], [])?.kind === 'corprax') && (
              <button disabled={busy} onClick={() => void write([...d.apps, { key: appKey(), name: CORPRAX_CRM, access: 'read' }], `${agent.name}: added ${CORPRAX_CRM}`)} className="h-7 px-2.5 rounded-full border border-indigo-200 bg-indigo-50 text-[12px] text-indigo-700 hover:bg-indigo-100 inline-flex items-center gap-1">
                <Plus className="w-3 h-3" /> {CORPRAX_CRM}
              </button>
            )}
            {TOOLS.filter((t) => !t.held && !d.apps.some((a) => toolFor(a.name)?.id === t.id)).map((t) => (
              <button key={t.id} disabled={busy} onClick={() => void write([...d.apps, { key: appKey(), name: t.label, access: 'read' }], `${agent.name}: added ${t.label}`)} className="h-7 px-2.5 rounded-full border border-slate-200 text-[12px] text-slate-600 hover:bg-slate-50 inline-flex items-center gap-1">
                <Plus className="w-3 h-3" /> {t.label}
              </button>
            ))}
          </div>
        </div>
      )}
      <FindingsSheet agent={agent} model={model} canEdit={canEdit} commit={commit} />
      <Connectors agent={agent} store={store} canEdit={canEdit} conns={conns} />
    </div>
  );
}

// The one Google Sheet the agent keeps its findings in: made by the agent (after Approve) or an existing one pasted here
function FindingsSheet({ agent, model, canEdit, commit }: { agent: CompanyNode; model: CompanyModel; canEdit: boolean; commit: Props['commit'] }) {
  const url = agent.metadata?.FindingsSheet;
  const [link, setLink] = useState('');
  const set = (v: string) => {
    const meta = { ...(agent.metadata ?? {}) };
    if (v) meta.FindingsSheet = v;
    else delete meta.FindingsSheet;
    void commit([updateNodeOp(model, agent.id, { metadata: meta })], v ? `${agent.name}: findings sheet set` : `${agent.name}: findings sheet removed`);
  };
  return (
    <section className="pt-3 space-y-2">
      <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Findings sheet</h3>
      {url ? (
        <div className="flex items-center gap-2 rounded-xl border border-slate-200 px-3.5 py-2.5 text-[13px]">
          <a href={url} target="_blank" rel="noreferrer" className="min-w-0 flex-1 truncate text-indigo-700 underline underline-offset-2">
            {url}
          </a>
          {canEdit && (
            <button onClick={() => set('')} className="shrink-0 text-[12px] text-slate-500 hover:text-rose-600">
              Forget
            </button>
          )}
        </div>
      ) : (
        <>
          <p className="text-[12px] text-slate-500">It keeps adding findings to one Google Sheet. Ask it in Chat to make one, or paste an existing sheet’s link.</p>
          {canEdit && (
            <form className="flex gap-2" onSubmit={(e) => (e.preventDefault(), sheetIdOf(link) && (set(`https://docs.google.com/spreadsheets/d/${sheetIdOf(link)}/edit`), setLink('')))}>
              <input value={link} onChange={(e) => setLink(e.target.value)} placeholder="Google Sheet link" className="flex-1 h-9 px-3 rounded-lg border border-slate-200 text-[13px] outline-none focus:border-indigo-400" />
              <button disabled={!sheetIdOf(link)} className="h-9 px-3 rounded-lg border border-slate-300 text-[12.5px] font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40">
                Use it
              </button>
            </form>
          )}
        </>
      )}
    </section>
  );
}

// Custom connectors, like Claude's: any MCP server by its address (and a token if it needs one), tested before use
function Connectors({ agent, store, canEdit, conns }: { agent: CompanyNode; store: MapStore; canEdit: boolean; conns: Connection[] }) {
  const mine = conns.filter((c) => c.nodeId === agent.id && c.kind === 'mcp-server');
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [token, setToken] = useState('');
  const [canChange, setCanChange] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const add = async () => {
    setBusy(true);
    setError('');
    try {
      let sealed: string | undefined;
      let hint: string | undefined;
      if (token.trim()) {
        const r = await sealSecret(token.trim());
        if (r.error) return setError(r.error);
        sealed = r.sealed;
        hint = r.hint;
      }
      const at = new Date().toISOString();
      const base: Connection = { id: `mcp-${uid()}`, name: name.trim() || new URL(url.trim()).hostname, kind: 'mcp-server', url: url.trim(), nodeId: agent.id, sealed, secretHint: hint, access: canChange ? 'read-write' : 'read-only', scopes: [], status: 'pending', statusDetail: '', schema: [], log: [], createdAt: at, createdBy: store.actor.name };
      const tested = { ...base, ...(await testConnection(base)) };
      await store.putDoc('mapConnections', logged(tested, store.actor.name, `Added for ${agent.name}: ${tested.status}`));
      if (tested.status !== 'connected') return setError(`Saved, but it didn’t connect: ${tested.statusDetail}`);
      setOpen(false);
      setName('');
      setUrl('');
      setToken('');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="pt-3 space-y-2">
      <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Custom connectors</h3>
      {mine.map((c) => (
        <div key={c.id} className="flex items-center gap-2 rounded-xl border border-slate-200 px-3.5 py-2.5">
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[13.5px] font-medium text-slate-900">{c.name}</span>
            <span className="block truncate text-[11.5px] text-slate-500">
              {c.status === 'connected' ? `${c.schema.length} tools` : c.statusDetail || c.status} · {c.access === 'read-write' ? 'can change (asks first)' : 'can see'}
            </span>
          </span>
          <span className={`rounded px-1.5 py-px text-[10.5px] font-bold uppercase ${c.status === 'connected' ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-50 text-rose-700'}`}>{c.status === 'connected' ? 'Live' : 'Not working'}</span>
          {canEdit && (
            <button aria-label={`Remove ${c.name}`} onClick={() => void store.removeDoc('mapConnections', c.id)} className="p-1.5 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50">
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>
      ))}
      {canEdit &&
        (open ? (
          <form className="rounded-xl border border-slate-200 p-3 space-y-2" onSubmit={(e) => (e.preventDefault(), void add())}>
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Name, e.g. Stripe" className="w-full h-9 px-3 rounded-lg border border-slate-200 text-[13px] outline-none focus:border-indigo-400" />
            <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="MCP server URL (https://…)" className="w-full h-9 px-3 rounded-lg border border-slate-200 text-[13px] outline-none focus:border-indigo-400" />
            <input value={token} onChange={(e) => setToken(e.target.value)} type="password" placeholder="Access token or API key (if it needs one)" className="w-full h-9 px-3 rounded-lg border border-slate-200 text-[13px] outline-none focus:border-indigo-400" />
            <label className="flex items-center gap-2 text-[12.5px] text-slate-600">
              <input type="checkbox" checked={canChange} onChange={(e) => setCanChange(e.target.checked)} /> Can change things (asks you first every time)
            </label>
            {error && <p className="text-[12px] text-rose-700">{error}</p>}
            <div className="flex gap-2">
              <button disabled={busy || !/^https:\/\//.test(url.trim())} className="h-8 px-3 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[12.5px] font-semibold disabled:opacity-40 inline-flex items-center gap-1">
                {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />} Connect
              </button>
              <button type="button" onClick={() => setOpen(false)} className="h-8 px-3 rounded-lg border border-slate-300 text-[12.5px] text-slate-700">
                Cancel
              </button>
            </div>
          </form>
        ) : (
          <button onClick={() => setOpen(true)} className="h-8 px-3 rounded-lg border border-slate-300 text-[12.5px] font-semibold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1">
            <Plus className="w-4 h-4" /> Add custom connector
          </button>
        ))}
    </section>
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
    <div className="px-5 py-4 border-t border-slate-200">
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
            Clear chat and tasks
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

// A tab that breaks shows what went wrong here instead of blanking the whole app (user, 2026-12-14: Tasks and Make
// turned the screen white)
class TabBoundary extends React.Component<{ children: React.ReactNode; onBack: () => void }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  componentDidCatch(error: Error) {
    console.error('[agents tab]', error);
  }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="flex-1 grid place-items-center p-8 text-center">
        <div className="max-w-md">
          <p className="text-[14px] font-medium text-slate-800">This part couldn’t be shown.</p>
          <p className="mt-1 text-[12px] text-slate-500 break-words">{this.state.error.message}</p>
          <button onClick={this.props.onBack} className="mt-3 h-8 px-3 rounded-lg border border-slate-300 text-[12.5px] font-medium text-slate-700 hover:bg-slate-50">
            Back to Chat
          </button>
        </div>
      </div>
    );
  }
}

// What the agent is: its job, when it works, its apps and who it hands over to (user, 2026-12-14: a new agent showed
// only its name)
function AgentSummary({ agent, model }: { agent: CompanyNode; model: CompanyModel }) {
  const d = agentFromModel(model, agent.id);
  const does = d?.does || agent.agent?.purpose || agent.description || '';
  const handover = d?.handover ? nodeById(model, d.handover)?.name : undefined;
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 text-left text-[13px]">
      <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">What it does</div>
      <p className="mt-1 text-slate-800 whitespace-pre-wrap">{does || 'No job written yet. Add one in Settings.'}</p>
      {d?.trigger && (
        <>
          <div className="mt-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">When it works</div>
          <p className="mt-1 text-slate-700">{d.trigger}</p>
        </>
      )}
      <div className="mt-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">Apps</div>
      {d?.apps.length ? (
        <ul className="mt-1 flex flex-wrap gap-1.5">
          {d.apps.map((a) => (
            <li key={a.key} className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-[12px] text-slate-700">
              {a.name} <span className="text-slate-400">· {a.access === 'write' ? 'can change' : 'can see'}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-1 text-slate-500">None yet. It can still answer and search the web.</p>
      )}
      {handover && (
        <>
          <div className="mt-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">Hands over to</div>
          <p className="mt-1 text-slate-700">{handover}</p>
        </>
      )}
    </div>
  );
}

const Empty = ({ text }: { text: string }) => <div className="flex-1 grid place-items-center p-8 text-center text-[13px] text-slate-500">{text}</div>;
