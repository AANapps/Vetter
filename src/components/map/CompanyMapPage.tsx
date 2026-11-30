// Corprax's operating environment: the Company Map at the centre and the areas around it. Phase 1 builds the map and
// the directories that read the company model (Departments, Workflows, AI Agents); the other areas say plainly what
// they will do, which phase brings them and what already exists in Corprax today. See docs/company-model.md.
import React, { useCallback, useEffect, useState } from 'react';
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
} from 'lucide-react';
import { CONNECTION_LABELS, nodeById, structuralFindings, type CompanyModel, type MapView } from '../../lib/companyModel';
import { ADAPTERS } from '../../lib/agentAdapters';
import { DEMO_COMPANY } from '../../data/demoCompany';
import { MapCanvas, type ActivityEntry, type MapIntent } from './MapCanvas';
import { CLASS_COLOURS, CONNECTION_COLOURS, STATUS_COLOURS, VERIFICATION_COLOURS } from './mapTheme';
import type { AppTab } from '../Navigation';

type Area = 'map' | 'departments' | 'workflows' | 'agents' | 'simulations' | 'assessments' | 'integrations' | 'intelligence' | 'forecasting' | 'reports' | 'settings';

const AREAS: { id: Area; label: string; icon: React.ComponentType<{ className?: string }>; phase: number }[] = [
  { id: 'map', label: 'Company Map', icon: Network, phase: 1 },
  { id: 'departments', label: 'Departments', icon: Layers, phase: 1 },
  { id: 'workflows', label: 'Workflows', icon: Workflow, phase: 1 },
  { id: 'agents', label: 'AI Agents', icon: Bot, phase: 1 },
  { id: 'simulations', label: 'Simulations', icon: FlaskConical, phase: 3 },
  { id: 'assessments', label: 'Job Assessments', icon: ClipboardCheck, phase: 5 },
  { id: 'integrations', label: 'Data & Integrations', icon: PlugZap, phase: 4 },
  { id: 'intelligence', label: 'Intelligence', icon: Lightbulb, phase: 4 },
  { id: 'forecasting', label: 'Forecasting', icon: TrendingUp, phase: 4 },
  { id: 'reports', label: 'Reports', icon: FileChartColumn, phase: 4 },
  { id: 'settings', label: 'Settings', icon: Settings, phase: 2 },
];

// What each later area will do, honestly, and where Corprax already covers part of it
const PLANNED: Partial<Record<Area, { what: string[]; today?: { label: string; tab: AppTab } }>> = {
  simulations: {
    what: [
      'Open any workflow from the map in an isolated sandbox: each step runs as a task, decision, system call or human approval.',
      'Scenarios with synthetic data, exceptions and alternative paths; every input, output, decision and error recorded.',
      'Test several AI agents on the same company workflow and compare completion, accuracy, policy compliance, escalation, latency and cost. Simulated results are always labelled as simulated.',
      'Compare the current process with a proposed one.',
    ],
  },
  assessments: {
    what: [
      'Job simulations built from this map: a candidate works a real workflow (e.g. Customer refund) in a sandbox with synthetic data.',
      'Candidates get a temporary identity, an isolated session and an expiry, and can never change the company model or reach live systems.',
    ],
    today: { label: 'Corprax job simulations and tests are live today under Hiring → Jobs', tab: 'business-jobs' },
  },
  integrations: {
    what: [
      'Connect databases, business apps, APIs and external agent systems, read-only by default.',
      'Status, auth state, scopes, last sync, schemas and audit log per connection. Credentials stored and used on the server only.',
      'No connection is shown as connected until it really is.',
    ],
  },
  intelligence: {
    what: [
      'Ask questions of the company model, workflows and simulation results.',
      'Recommendations (bottlenecks, duplicated systems, automation and agent opportunities) with evidence, benefit, cost, risk and uncertainty, and assumptions labelled.',
    ],
  },
  forecasting: {
    what: ['Workload, capacity, staffing, cost and agent-usage scenarios: current team vs human-agent collaboration vs more automation, with assumptions, sources and uncertainty shown. Never presented as guaranteed.'],
  },
  reports: {
    what: ['Operational health, workflow efficiency, AI readiness, agent performance, automation business cases, workforce forecasts and risk reports, each linking back to the nodes, sources and simulation runs behind it.'],
  },
  settings: {
    what: [
      'Roles: owner, admin, manager, employee, developer, agent, candidate, with least-privilege access enforced on the server.',
      'Company onboarding wizard: upload documents and spreadsheets or add people, systems and workflows by hand; extracted facts stay inferred until a person confirms them.',
      'Version history and an audit log of every change.',
    ],
    today: { label: 'Invite and manage your team today under Your team → Team', tab: 'business-team' },
  },
};

const COLLAPSE_KEY = 'corprax-map-nav-collapsed';

interface Props {
  // The company's own model from Phase 2; until then the labelled demo company
  model?: CompanyModel;
  onGoTo: (tab: AppTab) => void;
}

export const CompanyMapPage: React.FC<Props> = ({ model = DEMO_COMPANY, onGoTo }) => {
  const [area, setArea] = useState<Area>('map');
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem(COLLAPSE_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [intent, setIntent] = useState<MapIntent | undefined>();
  const [activity, setActivity] = useState<ActivityEntry[]>([]);
  const log = useCallback((text: string) => setActivity((a) => [{ at: new Date().toISOString(), text }, ...a].slice(0, 200)), []);

  useEffect(() => {
    try {
      localStorage.setItem(COLLAPSE_KEY, collapsed ? '1' : '0');
    } catch {
      // Private mode: the choice just isn't kept
    }
  }, [collapsed]);

  const showOnMap = (i: Omit<MapIntent, 'nonce'>) => {
    setIntent({ ...i, nonce: Date.now() });
    setArea('map');
  };

  const current = AREAS.find((a) => a.id === area)!;

  return (
    <div className="corprax-map flex h-full min-h-0 bg-[#0a0d14] text-slate-200 font-sans">
      {/* Area navigation */}
      <nav aria-label="Corprax areas" className={`shrink-0 flex flex-col border-r border-white/[0.07] bg-[#0c1018] transition-[width] duration-150 ${collapsed ? 'w-12' : 'w-52'}`}>
        <div className={`flex items-center h-11 border-b border-white/[0.07] ${collapsed ? 'justify-center' : 'justify-between px-3'}`}>
          {!collapsed && <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Operations</span>}
          <button onClick={() => setCollapsed((c) => !c)} aria-label={collapsed ? 'Expand navigation' : 'Collapse navigation'} className="p-1 rounded text-slate-500 hover:text-white hover:bg-white/5">
            {collapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
          </button>
        </div>
        <ul className="flex-1 overflow-y-auto py-1.5">
          {AREAS.map((a) => {
            const Icon = a.icon;
            const on = a.id === area;
            return (
              <li key={a.id}>
                <button
                  onClick={() => setArea(a.id)}
                  aria-current={on ? 'page' : undefined}
                  title={collapsed ? a.label : undefined}
                  className={`w-full flex items-center gap-2.5 h-8 text-[12.5px] ${collapsed ? 'justify-center' : 'px-3'} ${on ? 'bg-white/[0.07] text-white' : 'text-slate-400 hover:text-slate-100 hover:bg-white/[0.03]'}`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  {!collapsed && (
                    <>
                      <span className="flex-1 text-left truncate">{a.label}</span>
                      {a.phase > 1 && <span className="text-[9.5px] text-slate-600">P{a.phase}</span>}
                    </>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
        {!collapsed && (
          <div className="p-3 border-t border-white/[0.07] text-[10.5px] leading-relaxed text-slate-500">
            {model.demo ? (
              <>
                Showing <span className="text-amber-200/80">demo data</span>. Mapping your own company (upload, manual entry, connected systems) comes with onboarding in Phase 2.
              </>
            ) : (
              `${model.name} · version ${model.version}`
            )}
          </div>
        )}
      </nav>

      <div className="flex-1 min-w-0 flex flex-col">
        {area === 'map' ? (
          <MapCanvas model={model} intent={intent} log={log} activity={activity} />
        ) : (
          <div className="flex-1 overflow-y-auto">
            <div className="max-w-6xl px-6 py-6">
              <header className="mb-5">
                <div className="flex items-center gap-2 text-[11px] text-slate-500">
                  {model.name}
                  {model.demo && <span className="px-1.5 py-px rounded border border-amber-400/30 text-amber-200/80">Demo data</span>}
                </div>
                <h1 className="mt-1 text-[20px] font-semibold text-slate-100">{current.label}</h1>
              </header>
              {area === 'departments' && <DepartmentsArea model={model} showOnMap={showOnMap} />}
              {area === 'workflows' && <WorkflowsArea model={model} showOnMap={showOnMap} />}
              {area === 'agents' && <AgentsArea model={model} showOnMap={showOnMap} />}
              {PLANNED[area] && <PlannedArea phase={current.phase} plan={PLANNED[area]!} onGoTo={onGoTo} />}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

// ---------------------------------------------------------------------------------------------------------------

type ShowOnMap = (i: { view?: MapView; workflowId?: string; departmentId?: string; focusId?: string }) => void;

const th = 'px-3 py-2 text-left text-[10.5px] font-semibold uppercase tracking-wider text-slate-500';
const td = 'px-3 py-2 text-[12.5px] text-slate-300 align-top';
const linkBtn = 'text-[12px] text-cyan-300 hover:underline whitespace-nowrap';

const Table: React.FC<{ head: string[]; children: React.ReactNode }> = ({ head, children }) => (
  <div className="rounded-lg border border-white/[0.07] overflow-x-auto">
    <table className="w-full">
      <thead className="bg-white/[0.02] border-b border-white/[0.07]">
        <tr>{head.map((h) => <th key={h} className={th}>{h}</th>)}</tr>
      </thead>
      <tbody className="divide-y divide-white/[0.05]">{children}</tbody>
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
              <div className="text-slate-100 font-medium">{d.name}</div>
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

function WorkflowsArea({ model, showOnMap }: { model: CompanyModel; showOnMap: ShowOnMap }) {
  const flows = model.nodes.filter((n) => n.kind === 'workflow');
  return (
    <>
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
                <div className="text-slate-100 font-medium">{w.name}</div>
                <div className="text-[11.5px] text-slate-500">{w.description}</div>
              </td>
              <td className={td}>{nodeById(model, w.ownerId)?.name ?? '—'}</td>
              <td className={td}>{steps.length}</td>
              <td className={td}>{actorNodes.filter((a) => a.kind === 'employee' || a.kind === 'role').length}</td>
              <td className={td}>{actorNodes.filter((a) => a.kind === 'agent').length}</td>
              <td className={td}>{steps.filter((s) => s.kind === 'approval').length}</td>
              <td className={td}>{warnings ? <span className="text-amber-300">{warnings} to review</span> : <span className="text-slate-500">None</span>}</td>
              <td className={td}>
                <button className={linkBtn} onClick={() => showOnMap({ view: 'process', workflowId: w.id })}>
                  Open on map
                </button>
              </td>
            </tr>
          );
        })}
      </Table>
      <p className="mt-3 text-[11.5px] text-slate-500">The visual workflow builder (new processes, branches, approvals, integrations and agent steps) arrives in Phase 3.</p>
    </>
  );
}

function AgentsArea({ model, showOnMap }: { model: CompanyModel; showOnMap: ShowOnMap }) {
  const agents = model.nodes.filter((n) => n.kind === 'agent' && n.agent);
  const workflowsOf = (id: string) => {
    const steps = model.edges.filter((e) => e.kind === 'task' && e.source === id).map((e) => nodeById(model, e.target)?.workflowId);
    return [...new Set(steps.filter(Boolean) as string[])].map((w) => nodeById(model, w)!.name);
  };
  return (
    <div className="space-y-8">
      <Table head={['Agent', 'Origin · adapter', 'Provider · version', 'Status', 'Connection', 'Scopes', 'Escalates to', 'Workflows', 'Evaluations', '']}>
        {agents.map((a) => {
          const p = a.agent!;
          return (
            <tr key={a.id}>
              <td className={`${td} min-w-[230px]`}>
                <div className="flex items-center gap-1.5 text-slate-100 font-medium">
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
                    <span className={s.access === 'write' ? 'text-amber-300' : 'text-emerald-300'}>{s.access}</span> {nodeById(model, s.systemId)?.name}
                  </div>
                ))}
              </td>
              <td className={td}>{nodeById(model, p.escalatesTo)?.name ?? <span className="text-amber-300">None</span>}</td>
              <td className={td}>{workflowsOf(a.id).join(', ') || '—'}</td>
              <td className={td}>
                <span className="text-slate-500">None run</span>
              </td>
              <td className={td}>
                <button className={linkBtn} onClick={() => showOnMap({ view: 'systems', focusId: a.id })}>
                  Show on map
                </button>
              </td>
            </tr>
          );
        })}
      </Table>

      <section>
        <h2 className="text-[13px] font-semibold text-slate-200">Connecting agents</h2>
        <p className="mt-1 mb-3 max-w-3xl text-[12px] leading-relaxed text-slate-400">
          Corprax is provider-independent: an agent is an entity on the map with scopes, triggers and an escalation path, and an adapter does the talking. Any provider or
          external agent system plugs in through one of these. None are configured yet, so no agent here is connected or has been tested.
        </p>
        <div className="grid gap-3 md:grid-cols-3">
          {Object.values(ADAPTERS).map((ad) => (
            <div key={ad.kind} className="rounded-lg border border-white/[0.07] bg-white/[0.015] p-3.5">
              <div className="flex items-center justify-between">
                <span className="text-[12.5px] font-semibold text-slate-100">{ad.label}</span>
                <span className="text-[10.5px] text-slate-500">Phase {ad.phase === 3 ? '3–4' : ad.phase}</span>
              </div>
              <p className="mt-1 text-[11.5px] leading-relaxed text-slate-400">{ad.blurb}</p>
              <div className="mt-2 text-[10.5px] uppercase tracking-wider text-slate-500">Server needs</div>
              <ul className="mt-1 space-y-0.5 text-[11.5px] text-slate-400 list-disc pl-4">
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
    <div className="max-w-3xl rounded-lg border border-white/[0.07] bg-white/[0.015] p-5">
      <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded border border-white/10 text-[11px] text-slate-400">
        <ChartColumn className="w-3 h-3" /> Not built yet · Phase {phase}
      </div>
      <ul className="mt-3 space-y-2 text-[12.5px] leading-relaxed text-slate-300 list-disc pl-5">
        {plan.what.map((w) => (
          <li key={w}>{w}</li>
        ))}
      </ul>
      {plan.today && (
        <button onClick={() => onGoTo(plan.today!.tab)} className="mt-4 text-[12px] text-cyan-300 hover:underline">
          {plan.today.label} →
        </button>
      )}
    </div>
  );
}

