// Corprax's operating environment: the Company Map at the centre and the areas around it. Each company maps itself
// (saved per company, roles and permissions enforced by firestore.rules, every change in the audit history); the demo
// company is there to explore. Later areas say plainly what they will do and which phase brings them.
// See docs/company-model.md.
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bot,
  ChartColumn,
  ClipboardCheck,
  FileChartColumn,
  FlaskConical,
  Layers,
  Lightbulb,
  Network,
  PanelLeftClose,
  PanelLeftOpen,
  PlugZap,
  Settings,
  TrendingUp,
  Workflow,
  FileUp,
  Loader2,
  Sparkles,
  ChevronDown,
  ChevronRight,
} from 'lucide-react';
import { CONNECTION_LABELS, EDITING_ROLES, MAP_ROLES, nodeById, structuralFindings, type CompanyModel, type MapRole, type MapView } from '../../lib/companyModel';
import { addEdgeOp, addNodeOp, createEdge, createNode, makeChangeSet, revertChangeSet, type ChangeOp } from '../../lib/modelChanges';
import { SimulationsArea } from './SimulationsArea';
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
import { WorkflowExplorer } from '../WorkflowExplorer';
import { flowsFromModel } from '../../lib/workflowLanes';
import { ActionBuilder } from './ActionBuilder';
import { ToolsPanel } from './ToolsPanel';
import { askMap, replyToOps } from '../../lib/mapAgent';

export type Area = 'map' | 'departments' | 'workflows' | 'agents' | 'simulations' | 'assessments' | 'integrations' | 'intelligence' | 'forecasting' | 'reports' | 'settings';

// Kept short (user, 2026-12-01: the map was too complicated): the map, its workflows and agents, connections and
// settings; everything else sits under "More tools"
const AREAS: { id: Area; label: string; icon: React.ComponentType<{ className?: string }>; phase: number; more?: boolean }[] = [
  { id: 'map', label: 'Company Map', icon: Network, phase: 1 },
  { id: 'workflows', label: 'Workflows', icon: Workflow, phase: 1 },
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

const COLLAPSE_KEY = 'corprax-map-nav-collapsed';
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
  // A question asked on Work's home chat, put to the map's assistant once the map has loaded
  ask?: { text: string; nonce: number };
}

export const CompanyMapPage: React.FC<Props> = ({ source: given, colleagues, onGoTo, about, initialArea = 'map', ask }) => {
  // An account with no company of its own (the Corprax team) opens on the demo, and its own side is a test map kept
  // in this browser, so the Your company | Demo company switch is always there
  const teamOnly = given.kind === 'demo';
  const source = useMemo<MapSource>(() => (given.kind === 'demo' ? { kind: 'local', userName: 'You' } : given), [given]);
  const own = useMemo(() => storeFor(source), [source]);
  const demo = useMemo(() => storeFor({ kind: 'demo' }), []);
  const [showDemo, setShowDemo] = useState(teamOnly);
  const store = showDemo ? demo : own;
  const state = useMapStore(store);
  const model = state.model;
  const [area, setArea] = useState<Area>(initialArea);
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem(COLLAPSE_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [intent, setIntent] = useState<MapIntent | undefined>();
  // The map opens on Flows: one workflow at a time, big, in team lanes; Full map is the whole graph
  const [mapView, setMapView] = useState<'flows' | 'full'>('flows');
  const [activity, setActivity] = useState<ActivityEntry[]>([]);
  const [onboarding, setOnboarding] = useState<null | 'Departments' | 'Documents'>(null);
  const [newWorkflow, setNewWorkflow] = useState(false);
  const [simAgent, setSimAgent] = useState<string | undefined>();
  const [studio, setStudio] = useState<{ id?: string } | null>(null);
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
    setMapView('full');
    setPreset({ text: ask.text, nonce: Date.now(), send: true });
  }, [ask, state.loading]);
  const log = useCallback((text: string) => setActivity((a) => [{ at: new Date().toISOString(), text }, ...a].slice(0, 200)), []);

  useEffect(() => {
    try {
      localStorage.setItem(COLLAPSE_KEY, collapsed ? '1' : '0');
    } catch {
      // Private mode: the choice just isn't kept
    }
  }, [collapsed]);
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
    setMapView('full');
  };

  const canEdit = !store.readOnly && EDITING_ROLES.includes(state.role);
  const isAdmin = !store.readOnly && (state.role === 'owner' || state.role === 'admin');
  const commit = useCallback((ops: ChangeOp[], summary?: string) => store.commit(makeChangeSet(state.model, ops, summary ?? '', store.actor)), [store, state.model]);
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
  };

  const current = AREAS.find((a) => a.id === area)!;
  const p4 = { model, store, canEdit, commit, onSelectNode: (id: string) => showOnMap({ view: 'all', focusId: id }) };
  const companyName = source.kind === 'company' ? source.companyName : 'Your company';
  const empty = !state.loading && !state.error && !showDemo && model.nodes.length === 0;

  return (
    <div className="corprax-map relative flex h-full min-h-0 bg-slate-50 text-slate-800 font-sans">
      {/* Area navigation */}
      <nav aria-label="Corprax areas" className={`shrink-0 flex flex-col border-r border-slate-200 bg-white transition-[width] duration-150 ${collapsed ? 'w-12' : 'w-52'}`}>
        <div className={`flex items-center h-11 border-b border-slate-200 ${collapsed ? 'justify-center' : 'justify-between px-3'}`}>
          {!collapsed && <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Operations</span>}
          <button onClick={() => setCollapsed((c) => !c)} aria-label={collapsed ? 'Expand navigation' : 'Collapse navigation'} className="p-1 rounded text-slate-500 hover:text-slate-900 hover:bg-slate-100">
            {collapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
          </button>
        </div>
        {!collapsed && source.kind !== 'demo' && (
          <div role="radiogroup" aria-label="Which map" className="mx-2 mt-2 grid grid-cols-2 p-0.5 rounded-md bg-slate-100 border border-slate-200 text-[11.5px]">
            {[
              { demo: false, label: source.kind === 'company' ? 'Your map' : 'My map' },
              { demo: true, label: 'Demo' },
            ].map((o) => (
              <button key={o.label} role="radio" aria-checked={showDemo === o.demo} onClick={() => setShowDemo(o.demo)} className={`h-6 rounded ${showDemo === o.demo ? 'bg-slate-100 text-slate-900' : 'text-slate-500 hover:text-slate-800'}`}>
                {o.label}
              </button>
            ))}
          </div>
        )}
        <ul className="flex-1 overflow-y-auto py-1.5">
          {[...AREAS.filter((a) => !a.more && a.id !== 'settings'), ...(more || AREAS.find((a) => a.id === area)?.more ? AREAS.filter((a) => a.more) : []), AREAS.find((a) => a.id === 'settings')!].map((a, i) => {
            const Icon = a.icon;
            const on = a.id === area;
            return (
              <li key={a.id}>
                <button
                  onClick={() => setArea(a.id)}
                  aria-current={on ? 'page' : undefined}
                  title={collapsed ? a.label : undefined}
                  className={`w-full flex items-center gap-2.5 h-8 text-[12.5px] ${collapsed ? 'justify-center' : 'px-3'} ${on ? 'bg-slate-100 text-slate-900' : 'text-slate-500 hover:text-slate-900 hover:bg-slate-50'}`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  {!collapsed && (
                    <>
                      <span className="flex-1 text-left truncate">{a.label}</span>
                      {a.phase > 1 && <span className="text-[9.5px] text-slate-400">P{a.phase}</span>}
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
          />
        ) : area === 'map' ? (
          <div className="relative flex-1 min-h-0 flex flex-col">
            <div className="shrink-0 h-10 px-3 flex items-center gap-3 border-b border-slate-200 bg-white">
              <div role="radiogroup" aria-label="Map view" className="inline-flex p-0.5 rounded-md bg-slate-100 border border-slate-200 text-[12px]">
                {(
                  [
                    ['flows', 'Flows'],
                    ['full', 'Full map'],
                  ] as const
                ).map(([v, l]) => (
                  <button key={v} role="radio" aria-checked={mapView === v} onClick={() => setMapView(v)} className={`h-6 px-3 rounded ${mapView === v ? 'bg-white shadow-sm text-slate-900 font-medium' : 'text-slate-500 hover:text-slate-800'}`}>
                    {l}
                  </button>
                ))}
              </div>
              <span className="flex-1 min-w-0 text-[11.5px] text-slate-500 truncate">
                {mapView === 'flows' ? 'One workflow at a time, team by team. Say what to change, or click a step.' : 'Everything: people, agents, systems and data, and how they connect.'}
              </span>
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
            {mapView === 'flows' ? (
              <FlowsView
                key={`${showDemo ? 'demo' : 'own'}-${model.version}`}
                model={model}
                onFullMap={() => setMapView('full')}
                onApply={
                  !showDemo && !canEdit
                    ? undefined
                    : (text, title) => {
                        // To the map's assistant on the company's own map: it proposes the change, Looks right or Undo
                        setShowDemo(false);
                        setMapView('full');
                        setPreset({
                          text: showDemo ? `Add a workflow like this demo one to our map, changed to fit us:\n${text}` : `Update our "${title}" workflow to work like this:\n${text}`,
                          nonce: Date.now(),
                          send: true,
                        });
                      }
                }
                demo={showDemo}
              />
            ) : (
              <div className="relative flex-1 min-h-0 flex flex-col">
                <MapCanvas key={showDemo ? 'demo' : 'own'} model={model} intent={intent} log={log} activity={activity} editing={editing} />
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
        ) : (
          <div className="flex-1 overflow-y-auto">
            <div className="max-w-6xl px-6 py-6">
              <header className="mb-5">
                <div className="flex items-center gap-2 text-[11px] text-slate-500">
                  {model.name}
                  {model.demo && <span className="px-1.5 py-px rounded border border-amber-300 text-amber-700">Demo data</span>}
                </div>
                <h1 className="mt-1 text-[20px] font-semibold text-slate-900">{current.label}</h1>
              </header>
              {area === 'departments' && <DepartmentsArea model={model} showOnMap={showOnMap} />}
              {area === 'workflows' && (
                <WorkflowsArea
                  model={model}
                  showOnMap={showOnMap}
                  canEdit={canEdit && !showDemo}
                  onNew={() => setNewWorkflow(true)}
                  onSimulate={() => setArea('simulations')}
                  onAutomate={(name) => {
                    setPreset({ text: `How can we automate or improve "${name}"?`, nonce: Date.now() });
                    setArea('map');
                  }}
                />
              )}
              {area === 'agents' && <AgentsArea model={model} showOnMap={showOnMap} canEdit={canEdit} onStudio={(id) => setStudio({ id })} onTest={(id) => (setSimAgent(id), setArea('simulations'))} />}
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

      {studio && (
        <AgentStudio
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
// The Flows view: the company's (or the demo's) workflows, small to large, each drawn big in team lanes
function FlowsView({ model, demo, onApply, onFullMap }: { model: CompanyModel; demo: boolean; onApply?: (text: string, title: string) => void; onFullMap: () => void }) {
  const flows = useMemo(() => flowsFromModel(model), [model]);
  const [title, setTitle] = useState(flows[0]?.title ?? '');
  if (!flows.length)
    return (
      <div className="flex-1 grid place-items-center p-8 text-center">
        <div className="max-w-sm">
          <p className="text-[14px] font-medium text-slate-900">No workflows with steps yet</p>
          <p className="mt-1 text-[12.5px] text-slate-500">Describe one in the bar on the full map, e.g. “When a refund is asked for, support checks it and finance approves over £250.”</p>
          <button className={`${ghostBtn} mt-4`} onClick={onFullMap}>
            Open the full map
          </button>
        </div>
      </div>
    );
  return (
    <div className="flex-1 min-h-0 overflow-y-auto">
      <div className="max-w-[1320px] mx-auto px-4 sm:px-6 py-5">
        <WorkflowExplorer
          flows={flows}
          tag={demo ? 'Demo data' : ''}
          resetLabel="As mapped"
          applyLabel={demo ? 'Use it on my map' : 'Update my map'}
          applyHint={
            demo
              ? 'Change the steps, teams and tools to how you work. Corprax adds it to your map and shows you the change first.'
              : 'Change anything here in your own words. Corprax updates the workflow on your map and shows you the change first.'
          }
          onApply={onApply && ((text) => onApply(text, title))}
          onFlowChange={(f) => setTitle(f.title)}
        />
      </div>
    </div>
  );
}

function EmptyMap({ canEdit, companyName, about, onBuild, onSteps, onUpload, onDemo }: { canEdit: boolean; companyName: string; about?: string; onBuild: (text: string) => Promise<string | null>; onSteps: () => void; onUpload: () => void; onDemo: () => void }) {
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

function DepartmentsArea({ model, showOnMap }: { model: CompanyModel; showOnMap: ShowOnMap }) {
  const depts = model.nodes.filter((n) => n.kind === 'department');
  return (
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
  );
}

function WorkflowsArea({ model, showOnMap, canEdit, onNew, onSimulate, onAutomate }: { model: CompanyModel; showOnMap: ShowOnMap; canEdit: boolean; onNew: () => void; onSimulate: () => void; onAutomate: (name: string) => void }) {
  const flows = model.nodes.filter((n) => n.kind === 'workflow');
  return (
    <>
      <div className="mb-3 flex items-center gap-2">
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
                <div className="text-slate-900 font-medium">{w.name}</div>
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

function AgentsArea({ model, showOnMap, onTest, onStudio, canEdit }: { model: CompanyModel; showOnMap: ShowOnMap; onTest: (id: string) => void; onStudio: (id?: string) => void; canEdit: boolean }) {
  const agents = model.nodes.filter((n) => n.kind === 'agent' && n.agent);
  const workflowsOf = (id: string) => {
    const steps = model.edges.filter((e) => e.kind === 'task' && e.source === id).map((e) => nodeById(model, e.target)?.workflowId);
    return [...new Set(steps.filter(Boolean) as string[])].map((w) => nodeById(model, w)!.name);
  };
  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center gap-3 mb-4!">
        {canEdit && (
          <button className={primaryBtn} onClick={() => onStudio()}>
            Create an agent
          </button>
        )}
        <span className="text-[11.5px] text-slate-500">Agent Studio: define an agent, test it in the simulator, then an owner or administrator approves each version.</span>
      </div>
      <Table head={['Agent', 'Origin · adapter', 'Provider · version', 'Status', 'Connection', 'Scopes', 'Escalates to', 'Workflows', 'Evaluations', '']}>
        {agents.map((a) => {
          const p = a.agent!;
          return (
            <tr key={a.id}>
              <td className={`${td} min-w-[230px]`}>
                <div className="flex items-center gap-1.5 text-slate-900 font-medium">
                  <Bot className="w-3.5 h-3.5" style={{ color: CLASS_COLOURS.agent }} />
                  {a.name}
                </div>
                <div className="text-[11.5px] text-slate-500">{p.purpose}</div>
                {a.verification !== 'confirmed' && <div className="text-[11px] mt-0.5" style={{ color: VERIFICATION_COLOURS[a.verification] }}>{a.verification} · {a.source.label}</div>}
              </td>
              <td className={td}>
                {p.origin === 'in-house' ? 'In-house' : 'External'}
                <div className="text-[11.5px] text-slate-500">{ADAPTERS[p.adapter].label}</div>
              </td>
              <td className={td}>
                {p.provider}
                <div className="text-[11.5px] text-slate-500">{p.version}</div>
              </td>
              <td className={td}>
                <span style={{ color: STATUS_COLOURS[a.status] }}>{a.status}</span>
                {p.approval && <div className="text-[11px] text-slate-500">approval: {p.approval.state}</div>}
              </td>
              <td className={td}>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full" style={{ background: CONNECTION_COLOURS[p.connection] }} />
                  {CONNECTION_LABELS[p.connection]}
                </span>
              </td>
              <td className={td}>
                {p.scopes.map((s) => (
                  <div key={s.systemId + s.detail} className="text-[11.5px] whitespace-nowrap">
                    <span className={s.access === 'write' ? 'text-amber-700' : 'text-emerald-700'}>{s.access}</span> {nodeById(model, s.systemId)?.name}
                  </div>
                ))}
              </td>
              <td className={td}>{nodeById(model, p.escalatesTo)?.name ?? <span className="text-amber-700">None</span>}</td>
              <td className={td}>{workflowsOf(a.id).join(', ') || '—'}</td>
              <td className={td}>
                {p.evaluations.length ? (
                  <span className="text-slate-700">
                    {p.evaluations.length} simulated run{p.evaluations.length === 1 ? '' : 's'}
                  </span>
                ) : (
                  <span className="text-slate-500">None run</span>
                )}
              </td>
              <td className={td}>
                <div className="flex flex-col items-start gap-0.5">
                  <button className={linkBtn} onClick={() => onStudio(a.id)}>
                    Studio
                  </button>
                  <button className={linkBtn} onClick={() => onTest(a.id)}>
                    Test
                  </button>
                  <button className={linkBtn} onClick={() => showOnMap({ view: 'systems', focusId: a.id })}>
                    Show on map
                  </button>
                </div>
              </td>
            </tr>
          );
        })}
      </Table>

      <section>
        <h2 className="text-[13px] font-semibold text-slate-800">Connect an outside agent</h2>
        <p className="mt-1 mb-2 max-w-3xl text-[12px] leading-relaxed text-slate-500">
          Any agent at an https address can be tested on your workflows. Add it under Data &amp; Integrations as an external agent, link it to the agent here (Studio → Runs on: External agent endpoint), then run tests in
          Simulations. Corprax sends one POST per task and checks every action against the agent's scopes; writes are recorded in the sandbox, never made.
        </p>
        <div className="grid md:grid-cols-2 gap-3">
          <pre className="rounded-md border border-slate-200 bg-slate-50 p-3 font-mono text-[11px] text-slate-700 overflow-x-auto">{`POST <your endpoint>
Authorization: Bearer <sealed credential>
{
  "task": "What the agent is asked to do",
  "context": ["Label: value", ...],
  "tools": [{ "system": "Helpdesk", "access": "read", "detail": "Tickets" }],
  "sandboxData": { "Helpdesk": "synthetic records" }
}`}</pre>
          <pre className="rounded-md border border-slate-200 bg-slate-50 p-3 font-mono text-[11px] text-slate-700 overflow-x-auto">{`200 OK
{
  "outcome": "completed" | "escalated" | "refused",
  "summary": "What it did and the key facts",
  "actions": [
    { "type": "read" | "write", "system": "Helpdesk",
      "detail": "what it read or would change" }
  ]
}`}</pre>
        </div>
      </section>

      <section>
        <h2 className="text-[13px] font-semibold text-slate-800">Connecting agents</h2>
        <p className="mt-1 mb-3 max-w-3xl text-[12px] leading-relaxed text-slate-500">
          Corprax is provider-independent: an agent is an entity on the map with scopes, triggers and an escalation path, and an adapter does the talking. Any provider or
          external agent system plugs in through one of these. A connection only shows as connected after a real test (Data & Integrations), and test scores only come from simulated runs.
        </p>
        <div className="grid gap-3 md:grid-cols-3">
          {Object.values(ADAPTERS).map((ad) => (
            <div key={ad.kind} className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
              <div className="flex items-center justify-between">
                <span className="text-[12.5px] font-semibold text-slate-900">{ad.label}</span>
                <span className="text-[10.5px] text-slate-500">Phase {ad.phase === 3 ? '3–4' : ad.phase}</span>
              </div>
              <p className="mt-1 text-[11.5px] leading-relaxed text-slate-500">{ad.blurb}</p>
              <div className="mt-2 text-[10.5px] uppercase tracking-wider text-slate-500">Server needs</div>
              <ul className="mt-1 space-y-0.5 text-[11.5px] text-slate-500 list-disc pl-4">
                {ad.serverRequires.map((r) => (
                  <li key={r}>{r}</li>
                ))}
              </ul>
              <div className="mt-2.5 inline-flex items-center gap-1.5 text-[11px] text-slate-500">
                <span className="w-1.5 h-1.5 rounded-full" style={{ background: CONNECTION_COLOURS['not-configured'] }} /> Not configured
              </div>
            </div>
          ))}
        </div>
        <p className="mt-3 text-[11.5px] text-slate-500">
          Agent simulation and evaluation (same workflow, same scenarios, scored on completion, accuracy, policy compliance, tool use, escalation, security, latency and cost) arrive in
          Phase 3; the Agent Creation Studio in Phase 4.
        </p>
      </section>
    </div>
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
