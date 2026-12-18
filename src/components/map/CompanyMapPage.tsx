// Corprax's operating environment: the Company Map at the centre and the areas around it. Each company maps itself
// (saved per company, roles and permissions enforced by firestore.rules, every change in the audit history); the demo
// company is there to explore. Later areas say plainly what they will do and which phase brings them.
// See docs/company-model.md.
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { setActingCompany } from '../../lib/connectors';
import type { AgentCrm } from '../../lib/agentLive';
import {
  Bot,
  ChartColumn,
  ClipboardCheck,
  FileChartColumn,
  FlaskConical,
  Layers,
  Lightbulb,
  Network,
  PanelLeftOpen,
  PlugZap,
  Zap,
  Settings,
  TrendingUp,
  Workflow,
  FileUp,
  Loader2,
  Sparkles,
  ChevronDown,
  ChevronRight,
  Briefcase,
} from 'lucide-react';
import { CONNECTION_LABELS, EDITING_ROLES, MAP_ROLES, nodeById, structuralFindings, type CompanyModel, type MapRole, type MapView } from '../../lib/companyModel';
import { addEdgeOp, addNodeOp, createEdge, createNode, makeChangeSet, revertChangeSet, type ChangeOp } from '../../lib/modelChanges';
import { SimulationsArea, useCollection } from './SimulationsArea';
import { NotWorking } from './Popup';
import { brokenItems, connectedTools } from '../../lib/flowHealth';
import type { Connection } from '../../lib/integrations';
import { AgentStudio, ForecastingArea, IntegrationsArea, IntelligenceArea, ReportsArea } from './Phase4Areas';
import { AssessmentsArea } from './AssessmentsArea';
import { Field, Modal, inputCls } from './EntityForms';
import { storeFor, useMapStore, type MapSource, type MapStore, type MapState } from '../../lib/modelStore';
import { watchMemberRequests } from '../../lib/accounts';
import { Onboarding, type Colleague } from './Onboarding';
import { ghostBtn, primaryBtn } from './EntityForms';
import type { EvalRun } from '../../lib/evaluation';
import { ADAPTERS } from '../../lib/agentAdapters';
import { MapCanvas, type ActivityEntry, type MapEditing, type MapIntent } from './MapCanvas';
import { CLASS_COLOURS, CONNECTION_COLOURS, STATUS_COLOURS, VERIFICATION_COLOURS } from './mapTheme';
import type { AppTab } from '../Navigation';
import { PromptBar } from './PromptBar';
import { AutomationsArea } from './AutomationsArea';
import { AgentsArea } from './AgentsArea';
import { takenOffMap, workSyncOps, type Member } from '../../lib/boardsOnMap';
import type { AssessmentTest, Project } from '../../types';
import { ActionBuilder } from './ActionBuilder';
import { ToolsPanel } from './ToolsPanel';
import { askMap, replyToOps } from '../../lib/mapAgent';
import { JobWorkflowsArea } from './JobWorkflowsArea';

export type Area = 'jobs' | 'map' | 'automations' | 'departments' | 'workflows' | 'agents' | 'simulations' | 'assessments' | 'integrations' | 'intelligence' | 'forecasting' | 'reports' | 'settings';

// Kept short (user, 2026-12-01 and 2026-12-05: the map was too complicated; make it as simple as make.com): the map, its workflows and agents, connections and
// settings; everything else sits under "More tools"
const AREAS: { id: Area; label: string; icon: React.ComponentType<{ className?: string }>; phase: number; more?: boolean }[] = [
  { id: 'map', label: 'Company Map', icon: Network, phase: 1 },
  { id: 'jobs', label: 'Job workflows', icon: Briefcase, phase: 1 },
  { id: 'automations', label: 'Automations', icon: Zap, phase: 1 },
  { id: 'workflows', label: 'Workflows', icon: Workflow, phase: 1, more: true },
  { id: 'agents', label: 'AI Agents', icon: Bot, phase: 1 },
  { id: 'integrations', label: 'Connections', icon: PlugZap, phase: 1 },
  { id: 'departments', label: 'Departments', icon: Layers, phase: 1, more: true },
  { id: 'simulations', label: 'Simulations', icon: FlaskConical, phase: 1, more: true },
  { id: 'assessments', label: 'Job Assessments', icon: ClipboardCheck, phase: 1, more: true },
  { id: 'intelligence', label: 'Intelligence', icon: Lightbulb, phase: 1, more: true },
  { id: 'forecasting', label: 'Forecasting', icon: TrendingUp, phase: 1, more: true },
  { id: 'reports', label: 'Reports', icon: FileChartColumn, phase: 1, more: true },
  { id: 'settings', label: 'Settings', icon: Settings, phase: 1 },
];

// What each later area will do, honestly, and where Corprax already covers part of it
const PLANNED: Partial<Record<Area | `_${string}`, { what: string[]; today?: { label: string; tab: AppTab } }>> = {
  _simulations: {
    what: [
      'Open any workflow from the map in an isolated sandbox: each step runs as a task, decision, system call or human approval.',
      'Scenarios with synthetic data, exceptions and alternative paths; every input, output, decision and error recorded.',
      'Test several AI agents on the same company workflow and compare completion, accuracy, policy compliance, escalation, latency and cost. Simulated results are always labelled as simulated.',
      'Compare the current process with a proposed one.',
    ],
  },
  _assessments: {
    what: [
      'Job simulations built from this map: a candidate works a real workflow (e.g. Customer refund) in a sandbox with synthetic data.',
      'Candidates get a temporary identity, an isolated session and an expiry, and can never change the company model or reach live systems.',
    ],
    today: { label: 'Corprax job simulations and tests are live today under Hire → Jobs', tab: 'business-jobs' },
  },
  _integrations: {
    what: [
      'Connect databases, business apps, APIs and external agent systems, read-only by default.',
      'Status, auth state, scopes, last sync, schemas and audit log per connection. Credentials stored and used on the server only.',
      'No connection is shown as connected until it really is.',
    ],
  },
  _intelligence: {
    what: [
      'Ask questions of the company model, workflows and simulation results.',
      'Recommendations (bottlenecks, duplicated systems, automation and agent opportunities) with evidence, benefit, cost, risk and uncertainty, and assumptions labelled.',
    ],
  },
  _forecasting: {
    what: ['Workload, capacity, staffing, cost and agent-usage scenarios: current team vs human-agent collaboration vs more automation, with assumptions, sources and uncertainty shown. Never presented as guaranteed.'],
  },
  _reports: {
    what: ['Operational health, workflow efficiency, AI readiness, agent performance, automation business cases, workforce forecasts and risk reports, each linking back to the nodes, sources and simulation runs behind it.'],
  },
};

const DEMO_KEY = 'corprax-map:showDemo';
const MORE_KEY = 'corprax-map-nav-more';

interface Props {
  // The company's own map (Firestore), a map kept in this browser (no accounts), or only the demo (the Corprax team)
  source: MapSource;
  // People to offer when mapping: the company's colleagues and team
  colleagues: Colleague[];
  onGoTo: (tab: AppTab) => void;
  // What the company said about itself at sign-up, to draft its first map from
  about?: string;
  // The area it opens at: the menu's Map, AI agents and Insights all open this page
  initialArea?: Area;
  // Called once a request has been opened, so it isn't opened again when the page next mounts (clicking Agents after it showed the map)
  onRequestDone?: () => void;
  // A question asked on Work's home chat, put to the map's assistant once the map has loaded
  ask?: { text: string; nonce: number };
  // A solution from Work's home chat: the area to open, and for the map or Automations what to build
  request?: { area: Area; text?: string; nonce: number };
  // The company's Project manager boards and team, synced onto its map: boards, people (by account) and who works
  // on which board (the account uids owning tasks on it); and marking boards deleted from the map
  boards?: Project[];
  members?: Member[];
  boardOwners?: Record<string, string[]>;
  onBoardsOffMap?: (boardIds: string[]) => void;
  // The company's Corprax CRM and project boards, for agents with the Corprax CRM app
  crm?: AgentCrm;
  // Work is closed to this company but its map is open (user, 2026-12-14: the map is the gateway to Work): Agents and
  // Automations open their coming-soon pages instead
  mapOnly?: boolean;
  // The company's job simulations: each one a workflow with an agent analysis (Job workflows)
  jobSims?: AssessmentTest[];
}

const LOCKED: Partial<Record<Area, AppTab>> = { agents: 'business-agents', automations: 'business-automations' };

export const CompanyMapPage: React.FC<Props> = ({ source: given, colleagues, onGoTo, about, initialArea = 'map', onRequestDone, ask, request, boards, members, boardOwners, onBoardsOffMap, crm, mapOnly, jobSims = [] }) => {
  // An account with no company of its own (the Corprax team) opens on the demo, and its own side is a test map kept
  // in this browser, so the Your company | Demo company switch is always there
  const teamOnly = given.kind === 'demo';
  const source = useMemo<MapSource>(() => (given.kind === 'demo' ? { kind: 'local', userName: 'You' } : given), [given]);
  const own = useMemo(() => storeFor(source), [source]);
  useEffect(() => (setActingCompany(source.kind === 'company' ? source.companyId : undefined), () => setActingCompany(undefined)), [source]);
  const demo = useMemo(() => storeFor({ kind: 'demo' }), []);
  // Your company or the demo: the last choice is kept (leaving a Work tab and coming back, or refreshing, used to flip
  // the Corprax team back to the demo, which looked like their own work had gone); your own map by default
  const [showDemo, setShowDemoState] = useState(() => {
    try {
      return localStorage.getItem(DEMO_KEY) === '1';
    } catch {
      return false;
    }
  });
  const setShowDemo = useCallback((demo: boolean) => {
    setShowDemoState(demo);
    try {
      localStorage.setItem(DEMO_KEY, demo ? '1' : '0');
    } catch {
      /* kept for this visit */
    }
  }, []);
  const store = showDemo ? demo : own;
  const state = useMapStore(store);
  const model = state.model;
  const [area, setArea] = useState<Area>(initialArea);
  // What can't work: workflows and agents using a tool with no tested connection (red marks on the map and lists)
  const connections = useCollection<Connection>(store, 'mapConnections');
  const broken = useMemo(() => brokenItems(model, connectedTools(model, connections)), [model, connections]);
  // The area menu is a rail of icons that opens over the page while the pointer is on it, like the main menu beside it
  // (user, 2026-12-18); keyboard users open it by tabbing in
  const [navOpen, setNavOpen] = useState(false);
  const collapsed = !navOpen;
  const navTimer = React.useRef<number | undefined>(undefined);
  const hoverNav = (open: boolean) => {
    window.clearTimeout(navTimer.current);
    navTimer.current = window.setTimeout(() => setNavOpen(open), open ? 120 : 200);
  };
  useEffect(() => () => window.clearTimeout(navTimer.current), []);
  const [intent, setIntent] = useState<MapIntent | undefined>();
  const [activity, setActivity] = useState<ActivityEntry[]>([]);
  const [onboarding, setOnboarding] = useState<null | 'Departments' | 'Documents'>(null);
  const [newWorkflow, setNewWorkflow] = useState(false);
  const [simAgent, setSimAgent] = useState<string | undefined>();
  // The Agent Studio; justMade: opened by itself for an agent that was just made (a draft)
  const [studio, setStudio] = useState<{ id?: string; justMade?: boolean } | null>(null);
  const [action, setAction] = useState<{ editId?: string; ownerId?: string } | null>(null);
  const [preset, setPreset] = useState<{ text: string; nonce: number; send?: boolean } | undefined>();
  const [more, setMore] = useState(() => {
    try {
      return localStorage.getItem(MORE_KEY) === '1';
    } catch {
      return false;
    }
  });
  // Asked from Work's home: sent once the map is ready (on the company's own map, never the demo)
  const asked = React.useRef<number | undefined>(undefined);
  useEffect(() => {
    if (!ask || asked.current === ask.nonce || state.loading) return;
    asked.current = ask.nonce;
    setShowDemo(false);
    setArea('map');
    setPreset({ text: ask.text, nonce: Date.now(), send: true });
  }, [ask, state.loading]);
  // From the home chat: open the area it named, on the company's own map, with the description ready to build
  const [autoPreset, setAutoPreset] = useState<{ text: string; nonce: number } | undefined>();
  const [agentPreset, setAgentPreset] = useState<{ text: string; nonce: number; send?: boolean } | undefined>();
  const handled = React.useRef<number | undefined>(undefined);
  const [jobOpen, setJobOpen] = useState<{ testId: string; nonce: number } | undefined>();
  useEffect(() => {
    if (!request || handled.current === request.nonce || state.loading) return;
    handled.current = request.nonce;
    if (!teamOnly) setShowDemo(false);
    setArea(request.area);
    if (request.area === 'automations' && request.text) setAutoPreset({ text: request.text, nonce: request.nonce });
    if (request.area === 'agents' && request.text) setAgentPreset({ text: request.text, nonce: request.nonce, send: true });
    if (request.area === 'jobs' && request.text) setJobOpen({ testId: request.text, nonce: request.nonce });
    if (request.area === 'map' && request.text) setPreset({ text: request.text, nonce: Date.now(), send: true });
    onRequestDone?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [request, state.loading]);
  const log = useCallback((text: string) => setActivity((a) => [{ at: new Date().toISOString(), text }, ...a].slice(0, 200)), []);

  useEffect(() => {
    try {
      localStorage.setItem(MORE_KEY, more ? '1' : '0');
    } catch {
      // Not kept
    }
  }, [more]);

  const showOnMap = (i: Omit<MapIntent, 'nonce'>) => {
    setIntent({ ...i, nonce: Date.now() });
    setArea('map');
  };

  const canEdit = !store.readOnly && EDITING_ROLES.includes(state.role);
  const isAdmin = !store.readOnly && (state.role === 'owner' || state.role === 'admin');
  // Boards or groups deleted from the map stay off it (marked on the board in Project manager); kept here too so the
  // sync below doesn't put them back before the board's mark arrives
  const offMap = React.useRef<string[]>([]);
  const commit = useCallback(
    async (ops: ChangeOp[], summary?: string) => {
      await store.commit(makeChangeSet(state.model, ops, summary ?? '', store.actor));
      const off = takenOffMap(ops);
      if (off.length && !showDemo) {
        offMap.current.push(...off);
        onBoardsOffMap?.(off);
      }
    },
    [store, state.model, showDemo, onBoardsOffMap]
  );
  // Every Project manager board and team member on the map, kept in step (the map is the company's central point)
  const syncing = React.useRef(false);
  useEffect(() => {
    if (!boards || showDemo || state.loading || !canEdit || !model.nodes.length || syncing.current) return;
    const marked = boards.map((b) => (offMap.current.includes(b.id) ? { ...b, onMap: false } : b));
    const ops = workSyncOps(model, marked, store.actor, members, boardOwners).slice(0, 400);
    if (!ops.length) return;
    syncing.current = true;
    store
      .commit(makeChangeSet(model, ops, 'Boards and team from Project manager', store.actor))
      .catch(() => {})
      .finally(() => (syncing.current = false));
  }, [boards, members, boardOwners, showDemo, state.loading, canEdit, model, store]);
  const editing: MapEditing = {
    role: state.role,
    readOnly: store.readOnly,
    enforcement: store.source.kind === 'company' ? 'server' : 'none',
    actor: store.actor,
    changes: state.changes,
    canReadHistory: isAdmin,
    savedLayout: state.layout,
    saveLayout: (k, p) => store.saveLayout(k, p),
    commit,
    revert: (change) => store.commit(revertChangeSet(state.model, change, store.actor)),
    onAction: (o) => setAction(o),
    onPrompt: (text) => setPreset({ text, nonce: Date.now(), send: true }),
    onOpenArea: (a) => (mapOnly ? onGoTo(LOCKED[a]!) : setArea(a)),
    ...(crm && !showDemo && !store.readOnly && {
      delegate: {
        boards: crm.boards.filter((b) => !b.kind || b.kind === 'project').map((b) => ({ id: b.id, name: b.name })),
        toPerson: async (person, title, boardId, due) => {
          const b = crm.boards.find((x) => x.id === boardId);
          if (!b) throw new Error('That board has gone. Pick another.');
          const at = new Date().toISOString();
          const uid = person.metadata.AccountUid;
          crm.saveTask({
            id: `task-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
            businessId: b.businessId,
            projectId: b.id,
            groupId: b.groups[0]?.id ?? '',
            title: uid ? title : `${title} (for ${person.name})`,
            status: 'todo',
            ownerUids: uid ? [uid] : [],
            ...(due && { dueDate: due }),
            log: [{ at, by: crm.by, text: `Given to ${person.name} from the Company Map` }],
            createdAt: at,
          });
        },
        toAgent: async (agent, title) => {
          await store.putDoc('agentTasks', { id: Math.random().toString(36).slice(2, 10), title, at: new Date().toISOString(), agentId: agent.id });
        },
      },
    }),
    ...(onGoTo && { onInvite: () => onGoTo('business-team') }),
  };

  const current = AREAS.find((a) => a.id === area)!;
  const p4 = { model, store, canEdit, commit, onSelectNode: (id: string) => showOnMap({ view: 'all', focusId: id }) };
  const companyName = source.kind === 'company' ? source.companyName : 'Your company';
  const empty = !state.loading && !state.error && !showDemo && model.nodes.length === 0;

  return (
    <div className="corprax-map relative flex h-full min-h-0 bg-slate-50 text-slate-800 font-sans">
      {/* Area navigation */}
      <div className="relative w-12 shrink-0">
      <nav
        aria-label="Corprax areas"
        onMouseEnter={() => hoverNav(true)}
        onMouseLeave={() => hoverNav(false)}
        onFocus={(e) => e.target.matches(':focus-visible') && setNavOpen(true)}
        onBlur={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && !e.currentTarget.matches(':hover') && hoverNav(false)}
        className={`absolute inset-y-0 left-0 z-30 flex flex-col overflow-hidden border-r border-slate-200 bg-white transition-[width,box-shadow] duration-200 ease-out ${collapsed ? 'w-12' : 'w-52 shadow-2xl shadow-slate-900/15'}`}
      >
        <div className={`flex items-center h-11 shrink-0 border-b border-slate-200 ${collapsed ? 'justify-center' : 'px-3'}`}>
          {collapsed ? <PanelLeftOpen className="w-4 h-4 text-slate-400" aria-hidden /> : <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 whitespace-nowrap">Operations</span>}
        </div>
        <ul className="flex-1 overflow-y-auto py-1.5">
          {[...AREAS.filter((a) => !a.more && a.id !== 'settings'), ...(more || AREAS.find((a) => a.id === area)?.more ? AREAS.filter((a) => a.more) : []), AREAS.find((a) => a.id === 'settings')!].map((a, i) => {
            const Icon = a.icon;
            const on = a.id === area;
            return (
              <li key={a.id}>
                <button
                  onClick={() => {
                    setNavOpen(false);
                    if (mapOnly && LOCKED[a.id]) onGoTo(LOCKED[a.id]!);
                    else setArea(a.id);
                  }}
                  aria-current={on ? 'page' : undefined}
                  title={collapsed ? a.label : undefined}
                  className={`w-full flex items-center gap-2.5 h-8 text-[12.5px] ${collapsed ? 'justify-center' : 'px-3'} ${on ? 'bg-slate-100 text-slate-900' : 'text-slate-500 hover:text-slate-900 hover:bg-slate-50'}`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  {!collapsed && (
                    <>
                      <span className="flex-1 text-left truncate">{a.label}</span>
                      {a.phase > 1 && <span className="text-[9.5px] text-slate-400">P{a.phase}</span>}
                      {mapOnly && LOCKED[a.id] && <span className="text-[9.5px] text-indigo-600">Soon</span>}
                    </>
                  )}
                </button>
                {/* "More tools" sits after the core areas */}
                {i === AREAS.filter((x) => !x.more && x.id !== 'settings').length - 1 && !collapsed && (
                  <button onClick={() => setMore((m) => !m)} className="w-full flex items-center gap-1.5 h-7 px-3 mt-1 text-[11px] text-slate-400 hover:text-slate-700">
                    {more ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />} More tools
                  </button>
                )}
              </li>
            );
          })}
        </ul>
        {!collapsed && (
          <div className="p-3 border-t border-slate-200 text-[10.5px] leading-relaxed text-slate-500 space-y-2">
            {canEdit && !empty && (
              <button onClick={() => setOnboarding('Documents')} className="w-full inline-flex items-center justify-center gap-1.5 h-7 rounded-md border border-slate-200 text-[11.5px] text-slate-700 hover:text-slate-900 hover:bg-slate-100">
                <FileUp className="w-3.5 h-3.5" /> Add from documents
              </button>
            )}
            {showDemo ? (
              <div>
                Showing <span className="text-amber-700">demo data</span>: Halden Cloud is fictional.
              </div>
            ) : (
              <div>
                {model.name} · v{model.version} · you are {MAP_ROLES[state.role].label.toLowerCase()}
                {source.kind === 'local' && <div className="text-amber-700">{teamOnly ? 'A test map kept in this browser: your account has no company of its own.' : 'Kept in this browser only (no accounts on this site).'}</div>}
              </div>
            )}
          </div>
        )}
      </nav>
      </div>

      <div className="flex-1 min-w-0 flex flex-col">
        {state.loading ? (
          <div className="flex-1 grid place-items-center text-[13px] text-slate-500">
            <span className="inline-flex items-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin" /> Loading the map…
            </span>
          </div>
        ) : state.error ? (
          <div className="flex-1 grid place-items-center">
            <div role="alert" className="max-w-md text-center">
              <p className="text-[13px] text-red-700">{state.error}</p>
              <button className={`${ghostBtn} mt-3`} onClick={() => setShowDemo(true)}>
                Explore the demo instead
              </button>
            </div>
          </div>
        ) : empty && area === 'map' ? (
          <EmptyMap
            key={preset?.send ? preset.nonce : 'empty'}
            canEdit={canEdit}
            companyName={companyName}
            // A first ask from Work's home fills the description to draft the map from
            about={preset?.send ? preset.text : about}
            onBuild={async (text) => {
              const r = await askMap(text, model, companyName);
              if ('error' in r) return r.error;
              if (r.question) return r.question;
              const ops = replyToOps(model, r, store.actor);
              if (!ops.length) return r.reply || 'Corprax couldn’t find anything to add. Say a bit more about your teams, tools and processes.';
              await commit(ops, 'Drafted the map from what the company said about itself');
              log(`Drafted the map: ${ops.filter((o) => o.target === 'node').length} items`);
              return null;
            }}
            onSteps={() => setOnboarding('Departments')}
            onUpload={() => setOnboarding('Documents')}
            onDemo={() => setShowDemo(true)}
            onFromJob={jobSims.length ? () => setArea('jobs') : undefined}
          />
        ) : area === 'map' ? (
          <div className="relative flex-1 min-h-0 flex flex-col">
            <div className="shrink-0 h-10 px-3 flex items-center gap-3 border-b border-slate-200 bg-white">
              <span className="flex-1" />
              {/* Your map or the demo company, also here so it's there with the side menu folded away */}
              {source.kind !== 'demo' && (
                <div role="radiogroup" aria-label="Which company" className="shrink-0 inline-flex p-0.5 rounded-md bg-slate-100 border border-slate-200 text-[12px]">
                  {[
                    { demo: false, label: source.kind === 'company' ? 'Your company' : 'My company' },
                    { demo: true, label: 'Demo company' },
                  ].map((o) => (
                    <button key={o.label} role="radio" aria-checked={showDemo === o.demo} onClick={() => setShowDemo(o.demo)} className={`h-6 px-3 rounded ${showDemo === o.demo ? (o.demo ? 'bg-amber-50 text-amber-800 shadow-sm font-medium' : 'bg-white shadow-sm text-slate-900 font-medium') : 'text-slate-500 hover:text-slate-800'}`}>
                      {o.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
            {(
              <div className="relative flex-1 min-h-0 flex flex-col">
                <MapCanvas key={showDemo ? 'demo' : 'own'} model={model} intent={intent} log={log} activity={activity} editing={editing} broken={broken} />
                {!showDemo && (
                  <PromptBar
                    model={model}
                    store={store}
                    canEdit={canEdit}
                    companyName={companyName}
                    commit={(ops, summary) => commit(ops, summary)}
                    onAddAction={() => setAction({})}
                    showOnMap={showOnMap}
                    preset={preset}
                  />
                )}
              </div>
            )}
          </div>
        ) : area === 'agents' ? (
          // AI agents fill the whole area, like Claude Duet: no page title or padded column around them
          <div className="flex-1 min-w-0 min-h-0 flex flex-col">
                <AgentsArea
                  model={model}
                  store={store}
                  canEdit={canEdit}
                  canApprove={isAdmin}
                  demo={showDemo}
                  companyName={companyName}
                  commit={commit}
                  showOnMap={showOnMap}
                  onStudio={(id) => setStudio({ id })}
                  onMade={(id) => setStudio({ id, justMade: true })}
                  broken={broken}
                  onTest={(id) => (setSimAgent(id), setArea('simulations'))}
                  onLeaveDemo={() => setShowDemo(false)}
                  preset={agentPreset}
                  crm={showDemo ? undefined : crm}
                />
          </div>
        ) : (
          <div className="flex-1 min-w-0 overflow-y-auto">
            <div className="max-w-6xl px-6 py-6">
              <header className="mb-5">
                <div className="flex items-center gap-2 text-[11px] text-slate-500">
                  {model.name}
                  {model.demo && <span className="px-1.5 py-px rounded border border-amber-300 text-amber-700">Demo data</span>}
                </div>
                <h1 className="mt-1 text-[20px] font-semibold text-slate-900">{current.label}</h1>
              </header>
              {area === 'departments' && <DepartmentsArea model={model} showOnMap={showOnMap} canEdit={canEdit} onAdd={(d) => commit([addNodeOp(createNode({ kind: 'department', ...d }, store.actor))], `Added the ${d.name} department`).then(() => log(`Added the ${d.name} department`))} />}
              {area === 'automations' && (
                <AutomationsArea
                  model={model}
                  store={store}
                  canEdit={canEdit}
                  demo={showDemo}
                  companyName={companyName}
                  commit={commit}
                  onShowOnMap={(workflowId) => showOnMap({ view: 'process', workflowId })}
                  onLeaveDemo={() => setShowDemo(false)}
                  preset={autoPreset}
                  onAgentOpen={(id) => setStudio({ id })}
                  onAgentMade={(id) => setStudio({ id, justMade: true })}
                  broken={broken}
                  onConnect={() => setArea('integrations')}
                  isAdmin={isAdmin}
                  onTestAgent={(id) => (setSimAgent(id), setArea('simulations'))}
                  onAgentText={(text) => (setAgentPreset({ text, nonce: Date.now() }), setArea('agents'))}
                />
              )}
              {area === 'jobs' && (
                <JobWorkflowsArea
                  model={model}
                  store={store}
                  canEdit={canEdit && !showDemo}
                  companyName={companyName}
                  sims={showDemo ? [] : jobSims}
                  commit={commit}
                  open={jobOpen}
                  about={about}
                  onShowWorkflow={(id) => showOnMap({ view: 'process', workflowId: id })}
                  onCreateAgent={(text) => (mapOnly ? onGoTo('business-agents') : (setAgentPreset({ text, nonce: Date.now(), send: true }), setArea('agents')))}
                />
              )}
              {area === 'workflows' && (
                <WorkflowsArea
                  model={model}
                  showOnMap={showOnMap}
                  canEdit={canEdit && !showDemo}
                  onNew={() => setNewWorkflow(true)}
                  onSimulate={() => setArea('simulations')}
                  broken={broken}
                  onAutomate={(name) => {
                    setPreset({ text: `How can we automate or improve "${name}"?`, nonce: Date.now() });
                    setArea('map');
                  }}
                />
              )}
              {area === 'integrations' && (
                <div className="space-y-8">
                  {!showDemo && <ToolsPanel store={store} companyName={companyName} />}
                  <details className="group" open={showDemo}>
                    <summary className="cursor-pointer text-[13px] font-semibold text-slate-700">Advanced: your own APIs, MCP servers and agent endpoints</summary>
                    <div className="mt-3">
                      <IntegrationsArea {...p4} />
                    </div>
                  </details>
                </div>
              )}
              {area === 'intelligence' && <IntelligenceArea {...p4} />}
              {area === 'forecasting' && <ForecastingArea {...p4} />}
              {area === 'reports' && <ReportsArea {...p4} />}
              {area === 'assessments' && <AssessmentsArea model={model} store={store} source={source} showDemo={showDemo} canEdit={canEdit} onGoTo={onGoTo} />}
              {area === 'simulations' && (
                <SimulationsArea
                  key={`${showDemo}-${simAgent ?? ''}`}
                  model={model}
                  store={store}
                  canEdit={canEdit}
                  commit={commit}
                  initialAgentId={simAgent}
                  onOpenWorkflow={(id) => showOnMap({ view: 'process', workflowId: id })}
                />
              )}
              {area === 'settings' && <SettingsArea store={store} state={state} source={source} showDemo={showDemo} onMap={() => setOnboarding('Departments')} onGoTo={onGoTo} />}
              {PLANNED[area] && <PlannedArea phase={current.phase} plan={PLANNED[area]!} onGoTo={onGoTo} />}
            </div>
          </div>
        )}
      </div>

      {/* A just-made agent opens once it has arrived on the map, so the Studio shows it rather than a blank form */}
      {studio && (!studio.id || nodeById(model, studio.id)) && (
        <AgentStudio
          key={studio.id ?? 'new'}
          justMade={studio.justMade}
          onCreated={(id) => setStudio({ id, justMade: true })}
          missing={studio.id ? broken.get(studio.id) : undefined}
          onShowOnMap={(id) => (setStudio(null), showOnMap({ view: 'systems', focusId: id }))}
          onConnect={() => (setStudio(null), setArea('integrations'))}
          {...p4}
          role={state.role}
          changes={isAdmin ? state.changes : []}
          agentId={studio.id}
          onClose={() => setStudio(null)}
          onTest={(id) => {
            setStudio(null);
            setSimAgent(id);
            setArea('simulations');
          }}
        />
      )}
      {action && (
        <ActionBuilder
          model={model}
          store={store}
          companyName={companyName}
          editId={action.editId}
          ownerId={action.ownerId}
          onClose={() => setAction(null)}
          commit={async (ops, summary) => {
            await commit(ops, summary);
            log(summary);
          }}
          onPrompt={(text) => setPreset({ text, nonce: Date.now() })}
        />
      )}
      {newWorkflow && (
        <NewWorkflowDialog
          model={model}
          onCancel={() => setNewWorkflow(false)}
          onCreate={async (name, departmentId) => {
            const wf = createNode({ kind: 'workflow', name, description: `The ${name} process.`, departmentId }, store.actor);
            const start = createNode({ kind: 'event', name: 'Start', description: `What starts ${name}.`, workflowId: wf.id, departmentId }, store.actor);
            await commit([addNodeOp(wf), addNodeOp(start), addEdgeOp(createEdge({ source: wf.id, target: start.id, kind: 'control', label: 'starts' }, store.actor))], `Created workflow "${name}"`);
            setNewWorkflow(false);
            showOnMap({ view: 'process', workflowId: wf.id, focusId: start.id, edit: true });
          }}
        />
      )}
      {onboarding && (
        <Onboarding
          model={model}
          actor={store.actor}
          colleagues={colleagues}
          companyName={model.name || companyName}
          start={onboarding}
          onCancel={() => setOnboarding(null)}
          onSave={async (ops, summary) => {
            await commit(ops, summary);
            log(summary);
            setOnboarding(null);
            setArea('map');
          }}
        />
      )}
    </div>
  );
};

// Prompt-first: the company says what it does, its teams, tools and processes in its own words (prefilled from
// sign-up) and Corprax drafts the map in one go. Step-by-step and documents remain for those who prefer them
function EmptyMap({ canEdit, companyName, about, onBuild, onSteps, onUpload, onDemo, onFromJob }: { canEdit: boolean; companyName: string; about?: string; onBuild: (text: string) => Promise<string | null>; onSteps: () => void; onUpload: () => void; onDemo: () => void; onFromJob?: () => void }) {
  const [text, setText] = useState(about ?? '');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  if (!canEdit)
    return (
      <div className="flex-1 grid place-items-center px-6">
        <div className="max-w-lg text-center">
          <Network className="mx-auto w-8 h-8 text-slate-400" />
          <h1 className="mt-3 text-[18px] font-semibold text-slate-900">{companyName} hasn't been mapped yet</h1>
          <p className="mt-2 text-[13px] text-slate-500">Ask an owner, administrator, manager or developer at your company to start the map.</p>
          <button className={`${ghostBtn} mt-4`} onClick={onDemo}>
            Explore the demo company
          </button>
        </div>
      </div>
    );
  return (
    <div className="flex-1 grid place-items-center px-6">
      <form
        className="w-full max-w-xl"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!text.trim()) return;
          setBusy(true);
          setNote('');
          const msg = await onBuild(text);
          setBusy(false);
          if (msg) setNote(msg);
        }}
      >
        <Network className="mx-auto w-8 h-8 text-slate-400" />
        <h1 className="mt-3 text-center text-[18px] font-semibold text-slate-900">Tell Corprax about {companyName}</h1>
        <p className="mt-1 text-center text-[13px] text-slate-500">Your teams, who does what, the tools you use and how work gets done. Corprax draws the map; you check it.</p>
        <textarea
          className="mt-4 w-full min-h-[9rem] px-3 py-2 rounded-xl border border-slate-300 bg-white text-[13px] text-slate-900 placeholder:text-slate-400 outline-none focus:border-indigo-400"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="e.g. We're a 20-person accounting firm. Sales (2 people) bring in clients through HubSpot, Operations onboard them in monday.com, Finance sends invoices from Xero and chases late payers by email in Outlook…"
          autoFocus
        />
        {note && <p className="mt-2 text-[12.5px] text-slate-700 bg-slate-50 border border-slate-200 rounded-md px-2.5 py-1.5">{note}</p>}
        <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
          <button className={`${primaryBtn} h-9 inline-flex items-center gap-1.5`} disabled={busy || !text.trim()}>
            {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />} {busy ? 'Drawing your map…' : 'Build my map'}
          </button>
          <button type="button" className={`${ghostBtn} inline-flex items-center gap-1.5`} onClick={onUpload}>
            <FileUp className="w-3.5 h-3.5" /> Upload documents
          </button>
          {onFromJob && (
            <button type="button" className={`${ghostBtn} inline-flex items-center gap-1.5`} onClick={onFromJob}>
              <Briefcase className="w-3.5 h-3.5" /> Start from a job simulation
            </button>
          )}
        </div>
        <div className="mt-3 text-center text-[11.5px] text-slate-500">
          <button type="button" className="hover:text-slate-800 underline-offset-2 hover:underline" onClick={onSteps}>
            Set it up step by step
          </button>
          {' · '}
          <button type="button" className="hover:text-slate-800 underline-offset-2 hover:underline" onClick={onDemo}>
            Explore the demo
          </button>
        </div>
      </form>
    </div>
  );
}

function SettingsArea({ store, state, source, showDemo, onMap, onGoTo }: { store: MapStore; state: MapState; source: MapSource; showDemo: boolean; onMap: () => void; onGoTo: (t: AppTab) => void }) {
  const isAdmin = !store.readOnly && (state.role === 'owner' || state.role === 'admin');
  const [members, setMembers] = useState<{ uid: string; name: string; email?: string }[]>([]);
  const [error, setError] = useState('');
  // The owner can list everyone at the company; administrators see who already has a role
  useEffect(() => {
    if (source.kind !== 'company' || showDemo || source.uid !== source.ownerUid) return;
    return watchMemberRequests(source.companyId, (list) => setMembers(list.filter((m) => m.status === 'active' && m.uid !== source.ownerUid)));
  }, [source, showDemo]);

  if (showDemo || source.kind === 'demo') return <p className="text-[12.5px] text-slate-500">The demo company has no settings. Switch to your map to manage roles.</p>;
  if (source.kind === 'local') return <p className="text-[12.5px] text-slate-500">This map is kept in this browser, so there are no roles: on a site with company accounts, each colleague gets a role here.</p>;

  const people = [...state.roles.map((r) => ({ uid: r.uid, name: r.name, email: r.email })), ...members.filter((m) => !state.roles.some((r) => r.uid === m.uid))];
  const roleOf = (uid: string) => state.roles.find((r) => r.uid === uid)?.role ?? 'employee';
  const choosable: MapRole[] = ['admin', 'manager', 'developer', 'employee'];

  return (
    <div className="space-y-8 max-w-3xl">
      <section>
        <h2 className="text-[13px] font-semibold text-slate-800">Roles on the map</h2>
        <p className="mt-1 mb-3 text-[12px] text-slate-500">
          What each colleague can see and change. Enforced by Corprax's servers, not just hidden on screen. You are <b className="text-slate-800">{MAP_ROLES[state.role].label}</b>.
        </p>
        <div className="grid grid-cols-2 gap-2 mb-4">
          {(Object.keys(MAP_ROLES) as MapRole[]).map((r) => (
            <div key={r} className="rounded-md border border-slate-200 px-3 py-2">
              <div className="text-[12px] font-medium text-slate-800">{MAP_ROLES[r].label}</div>
              <div className="text-[11.5px] text-slate-500">{MAP_ROLES[r].blurb}</div>
            </div>
          ))}
        </div>
        {error && <p className="mb-2 text-[12px] text-red-700">{error}</p>}
        {people.length === 0 ? (
          <p className="text-[12px] text-slate-500">
            {isAdmin ? 'No colleagues have joined your company on Corprax yet. Everyone who joins starts as an employee.' : 'Only owners and administrators manage roles.'}
          </p>
        ) : (
          <div className="rounded-lg border border-slate-200 divide-y divide-slate-100">
            {people.map((p) => (
              <div key={p.uid} className="flex items-center gap-3 px-3 py-2">
                <div className="min-w-0 flex-1">
                  <div className="text-[12.5px] text-slate-800 truncate">{p.name}</div>
                  {p.email && <div className="text-[11px] text-slate-500 truncate">{p.email}</div>}
                </div>
                {isAdmin && p.uid !== source.uid ? (
                  <select
                    aria-label={`Role for ${p.name}`}
                    value={roleOf(p.uid)}
                    onChange={(e) => {
                      setError('');
                      store.setRole({ uid: p.uid, name: p.name, email: p.email, role: e.target.value as MapRole }).catch((err) => setError((err as Error).message));
                    }}
                    className="h-8 w-40 pl-2 text-[12.5px]"
                  >
                    {choosable.map((r) => (
                      <option key={r} value={r}>
                        {MAP_ROLES[r].label}
                      </option>
                    ))}
                  </select>
                ) : (
                  <span className="text-[12px] text-slate-500">{MAP_ROLES[roleOf(p.uid)].label}</span>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
      {EDITING_ROLES.includes(state.role) && (
        <section>
          <h2 className="text-[13px] font-semibold text-slate-800">Mapping</h2>
          <p className="mt-1 mb-2 text-[12px] text-slate-500">Add departments, people, systems and workflows step by step, or from documents.</p>
          <button className={ghostBtn} onClick={onMap}>
            Open the mapping wizard
          </button>
        </section>
      )}
      <section>
        <h2 className="text-[13px] font-semibold text-slate-800">Your team</h2>
        <button onClick={() => onGoTo('business-team')} className="mt-1 text-[12px] text-indigo-700 hover:underline">
          Invite and manage your team under Your team → Team →
        </button>
      </section>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------------------

type ShowOnMap = (i: { view?: MapView; workflowId?: string; departmentId?: string; focusId?: string; edit?: boolean }) => void;

const th = 'px-3 py-2 text-left text-[10.5px] font-semibold uppercase tracking-wider text-slate-500';
const td = 'px-3 py-2 text-[12.5px] text-slate-700 align-top';
const linkBtn = 'text-[12px] text-indigo-700 hover:underline whitespace-nowrap';

const Table: React.FC<{ head: string[]; children: React.ReactNode }> = ({ head, children }) => (
  <div className="rounded-lg border border-slate-200 overflow-x-auto">
    <table className="w-full">
      <thead className="bg-slate-50 border-b border-slate-200">
        <tr>{head.map((h) => <th key={h} className={th}>{h}</th>)}</tr>
      </thead>
      <tbody className="divide-y divide-slate-100">{children}</tbody>
    </table>
  </div>
);

// The departments, and a form to add one: it goes straight onto the Company Map (user, 2026-12-11)
function DepartmentsArea({ model, showOnMap, canEdit, onAdd }: { model: CompanyModel; showOnMap: ShowOnMap; canEdit: boolean; onAdd: (d: { name: string; description: string; ownerId?: string }) => Promise<unknown> }) {
  const depts = model.nodes.filter((n) => n.kind === 'department');
  const people = model.nodes.filter((n) => n.kind === 'employee');
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [about, setAbout] = useState('');
  const [head, setHead] = useState('');
  const [error, setError] = useState('');
  const taken = depts.some((d) => d.name.trim().toLowerCase() === name.trim().toLowerCase());
  const save = async () => {
    if (!name.trim() || taken) return;
    setError('');
    try {
      await onAdd({ name: name.trim(), description: about.trim() || `The ${name.trim()} department.`, ...(head && { ownerId: head }) });
      setName('');
      setAbout('');
      setHead('');
      setAdding(false);
    } catch (e) {
      setError(String((e as Error)?.message ?? e));
    }
  };
  return (
    <>
      {canEdit && (
        <div className="mb-3">
          {adding ? (
            <div className="max-w-xl p-3 rounded-lg border border-slate-200 bg-white space-y-2">
              <input autoFocus className={inputCls} placeholder="Department name, e.g. Marketing" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && save()} aria-label="Department name" />
              <input className={inputCls} placeholder="What it does (optional)" value={about} onChange={(e) => setAbout(e.target.value)} aria-label="What it does" />
              <select className={inputCls} value={head} onChange={(e) => setHead(e.target.value)} aria-label="Head of department">
                <option value="">Head of department (optional)</option>
                {people.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
              {taken && <p className="text-[11.5px] text-amber-700">There's already a department called that.</p>}
              {error && <p className="text-[11.5px] text-red-600">{error}</p>}
              <div className="flex items-center gap-2">
                <button className={primaryBtn} disabled={!name.trim() || taken} onClick={save}>
                  Add to the map
                </button>
                <button className={ghostBtn} onClick={() => setAdding(false)}>
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <button className={primaryBtn} onClick={() => setAdding(true)}>
              New department
            </button>
          )}
        </div>
      )}
      {!depts.length && <p className="mb-3 text-[12.5px] text-slate-500">No departments yet.{canEdit ? ' Add one and it appears on the Company Map.' : ''}</p>}
    <Table head={['Department', 'Head', 'Teams', 'People', 'Agents', 'Systems owned', 'Workflows', '']}>
      {depts.map((d) => {
        const inDept = model.nodes.filter((n) => n.departmentId === d.id && n.id !== d.id);
        const count = (k: string[]) => inDept.filter((n) => k.includes(n.kind)).length;
        const head = nodeById(model, d.ownerId);
        return (
          <tr key={d.id}>
            <td className={td}>
              <div className="text-slate-900 font-medium">{d.name}</div>
              <div className="text-[11.5px] text-slate-500">{d.description}</div>
            </td>
            <td className={td}>{head?.name ?? '—'}</td>
            <td className={td}>{count(['team'])}</td>
            <td className={td}>{count(['employee'])}</td>
            <td className={td}>{count(['agent'])}</td>
            <td className={td}>{count(['application', 'database', 'api', 'integration', 'external'])}</td>
            <td className={td}>{count(['workflow'])}</td>
            <td className={td}>
              <button className={linkBtn} onClick={() => showOnMap({ view: 'all', departmentId: d.id, focusId: d.id })}>
                Show on map
              </button>
            </td>
          </tr>
        );
      })}
    </Table>
    </>
  );
}

function WorkflowsArea({ model, showOnMap, canEdit, onNew, onSimulate, onAutomate, broken }: { model: CompanyModel; showOnMap: ShowOnMap; canEdit: boolean; onNew: () => void; onSimulate: () => void; onAutomate: (name: string) => void; broken: Map<string, string[]> }) {
  const flows = model.nodes.filter((n) => n.kind === 'workflow');
  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        {canEdit && (
          <button className={primaryBtn} onClick={onNew}>
            New workflow
          </button>
        )}
        <button className={ghostBtn} onClick={onSimulate}>
          Simulate a workflow
        </button>
        <span className="text-[11.5px] text-slate-500">The builder is the map in edit mode: select a step and add the next task, decision or approval; drag between items to link who does each step.</span>
      </div>
      <Table head={['Workflow', 'Owner', 'Steps', 'People', 'AI agents', 'Approvals', 'Checks', '']}>
        {flows.map((w) => {
          const steps = model.nodes.filter((n) => n.workflowId === w.id);
          const stepIds = new Set(steps.map((s) => s.id));
          const actors = new Set(model.edges.filter((e) => e.kind === 'task' && stepIds.has(e.target)).map((e) => e.source));
          const actorNodes = [...actors].map((id) => nodeById(model, id)!).filter(Boolean);
          const warnings = steps.flatMap((s) => structuralFindings(model, s.id)).filter((f) => f.level === 'warn').length + actorNodes.filter((a) => a.status === 'vacant').length;
          return (
            <tr key={w.id}>
              <td className={td}>
                <div className="flex flex-wrap items-center gap-1.5 text-slate-900 font-medium">
                  {w.name}
                  {broken.has(w.id) && <NotWorking names={broken.get(w.id)!} />}
                </div>
                <div className="text-[11.5px] text-slate-500">{w.description}</div>
              </td>
              <td className={td}>{nodeById(model, w.ownerId)?.name ?? '—'}</td>
              <td className={td}>{steps.length}</td>
              <td className={td}>{actorNodes.filter((a) => a.kind === 'employee' || a.kind === 'role').length}</td>
              <td className={td}>{actorNodes.filter((a) => a.kind === 'agent').length}</td>
              <td className={td}>{steps.filter((s) => s.kind === 'approval').length}</td>
              <td className={td}>{warnings ? <span className="text-amber-700">{warnings} to review</span> : <span className="text-slate-500">None</span>}</td>
              <td className={td}>
                <div className="flex flex-col items-start gap-0.5">
                  <button className={linkBtn} onClick={() => showOnMap({ view: 'process', workflowId: w.id })}>
                    Open on map
                  </button>
                  {canEdit && (
                    <button className={linkBtn} onClick={() => onAutomate(w.name)}>
                      Automate this
                    </button>
                  )}
                  {canEdit && (
                    <button className={linkBtn} onClick={() => showOnMap({ view: 'process', workflowId: w.id, focusId: w.id, edit: true })}>
                      Edit in builder
                    </button>
                  )}
                </div>
              </td>
            </tr>
          );
        })}
      </Table>
    </>
  );
}

function PlannedArea({ phase, plan, onGoTo }: { phase: number; plan: NonNullable<(typeof PLANNED)[Area]>; onGoTo: (t: AppTab) => void }) {
  return (
    <div className="max-w-3xl rounded-lg border border-slate-200 bg-slate-50 p-5">
      <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded border border-slate-200 text-[11px] text-slate-500">
        <ChartColumn className="w-3 h-3" /> Not built yet · Phase {phase}
      </div>
      <ul className="mt-3 space-y-2 text-[12.5px] leading-relaxed text-slate-700 list-disc pl-5">
        {plan.what.map((w) => (
          <li key={w}>{w}</li>
        ))}
      </ul>
      {plan.today && (
        <button onClick={() => onGoTo(plan.today!.tab)} className="mt-4 text-[12px] text-indigo-700 hover:underline">
          {plan.today.label} →
        </button>
      )}
    </div>
  );
}


function NewWorkflowDialog({ model, onCancel, onCreate }: { model: CompanyModel; onCancel: () => void; onCreate: (name: string, departmentId?: string) => Promise<void> }) {
  const [name, setName] = useState('');
  const [dept, setDept] = useState('');
  const [error, setError] = useState('');
  return (
    <Modal
      title="New workflow"
      onClose={onCancel}
      footer={
        <>
          {error && <span className="mr-auto text-[12px] text-red-700">{error}</span>}
          <button className={ghostBtn} onClick={onCancel}>
            Cancel
          </button>
          <button className={primaryBtn} disabled={!name.trim()} onClick={() => onCreate(name.trim(), dept || undefined).catch((e) => setError((e as Error).message))}>
            Create and open the builder
          </button>
        </>
      }
    >
      <div className="space-y-3">
        <Field label="Name">
          <input autoFocus className={inputCls} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Supplier onboarding" />
        </Field>
        <Field label="Department">
          <select value={dept} onChange={(e) => setDept(e.target.value)} className="w-full h-8 pl-2 text-[12.5px]">
            <option value="">None</option>
            {model.nodes
              .filter((n) => n.kind === 'department')
              .map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
          </select>
        </Field>
      </div>
    </Modal>
  );
}
