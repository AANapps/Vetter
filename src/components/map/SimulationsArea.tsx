// Simulations (Phase 3): run a workflow in a sandbox under a scenario, compare runs (current vs proposed), and test AI
// agents with repeatable suites scored by fixed checks. Everything here is labelled simulated.
import React, { useEffect, useMemo, useState } from 'react';
import { Bot, Copy, FlaskConical, Loader2, Play, Plus, Trash2, Workflow } from 'lucide-react';
import { NODE_KINDS, nodeById, type CompanyModel, type CompanyNode } from '../../lib/companyModel';
import { updateNodeOp, type ChangeOp } from '../../lib/modelChanges';
import type { MapStore } from '../../lib/modelStore';
import { compareRuns, duplicateWorkflowOps, emptyScenario, simulateWorkflow, workflowSteps, type Scenario, type SimRun } from '../../lib/simulation';
import { agentRequest, configHash, emptySuite, scoreCase, starterCases, summarise, type CaseResult, type EvalRun, type TestCase, type TestSuite } from '../../lib/evaluation';
import { runAgentSim, type EndpointConnection } from '../../lib/agentClient';
import type { Connection } from '../../lib/integrations';
import { Field, areaCls, ghostBtn, inputCls, primaryBtn } from './EntityForms';
import { CLASS_COLOURS, KIND_ICONS, VERIFICATION_COLOURS } from './mapTheme';

interface Props {
  model: CompanyModel;
  store: MapStore;
  canEdit: boolean;
  commit: (ops: ChangeOp[], summary?: string) => Promise<void>;
  onOpenWorkflow: (workflowId: string) => void;
  initialAgentId?: string;
}

export function useCollection<T extends { id: string }>(store: MapStore, c: Parameters<MapStore['watchCollection']>[0]): T[] {
  const [docs, setDocs] = useState<T[]>([]);
  useEffect(() => store.watchCollection<T>(c, setDocs), [store, c]);
  return docs;
}

const Tag: React.FC<{ children: React.ReactNode; colour?: string }> = ({ children, colour = 'var(--map-v-inferred)' }) => (
  <span className="inline-flex items-center px-1.5 rounded-sm border font-mono text-[10px] uppercase tracking-wide" style={{ color: colour, borderColor: colour }}>
    {children}
  </span>
);
const pct = (x: number) => `${Math.round(x * 100)}%`;
const mins = (m: number) => (m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m`);

export function SimulationsArea(props: Props) {
  const [tab, setTab] = useState<'workflows' | 'agents'>(props.initialAgentId ? 'agents' : 'workflows');
  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3">
        <div role="tablist" className="flex gap-0.5 p-0.5 rounded-lg bg-slate-100 border border-slate-200">
          {[
            { id: 'workflows' as const, label: 'Workflow simulator', icon: Workflow },
            { id: 'agents' as const, label: 'Agent tests', icon: Bot },
          ].map((t) => (
            <button key={t.id} role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)} className={`inline-flex items-center gap-1.5 h-7 px-3 rounded-md text-[12.5px] ${tab === t.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}>
              <t.icon className="w-3.5 h-3.5" /> {t.label}
            </button>
          ))}
        </div>
        <span className="text-[11.5px] text-slate-500">Sandbox only: synthetic data, nothing reaches a live system. Results are labelled simulated.</span>
      </div>
      {tab === 'workflows' ? <WorkflowSimulator {...props} /> : <AgentTests {...props} />}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------------------

function WorkflowSimulator({ model, store, canEdit, commit, onOpenWorkflow }: Props) {
  const flows = model.nodes.filter((n) => n.kind === 'workflow');
  const [wfId, setWfId] = useState(flows[0]?.id ?? '');
  const scenarios = useCollection<Scenario>(store, 'mapScenarios').filter((s) => s.workflowId === wfId);
  const runs = useCollection<SimRun & { kind: string }>(store, 'mapRuns')
    .filter((r) => r.kind === 'workflow')
    .sort((a, b) => b.at.localeCompare(a.at));
  const [draft, setDraft] = useState<Scenario | null>(null);
  const [result, setResult] = useState<SimRun | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [compare, setCompare] = useState<string[]>([]);
  const connections = useCollection<Connection>(store, 'mapConnections');

  useEffect(() => {
    if (!flows.some((f) => f.id === wfId)) setWfId(flows[0]?.id ?? '');
  }, [flows, wfId]);
  useEffect(() => setDraft(null), [wfId]);

  if (!flows.length) return <p className="text-[12.5px] text-slate-500">No workflows on the map yet. Add one under Workflows, then simulate it here.</p>;
  const steps = workflowSteps(model, wfId);
  const decisions = steps.filter((s) => s.kind === 'decision');
  const approvals = steps.filter((s) => s.kind === 'approval');
  const branchesOf = (id: string) => model.edges.filter((e) => e.kind === 'control' && e.source === id).map((e) => e.label ?? nodeById(model, e.target)?.name ?? '?');

  const run = async (s: Scenario) => {
    setBusy(true);
    setError('');
    try {
      const r = await simulateWorkflow(model, s, async (agent, step, sc, context) => {
        const endpoint = endpointFor(agent, connections);
        const res = await runAgentSim(agentRequest(model, agent, `${step.name}: ${step.description}`, context, sc.data), endpoint);
        return res.error ? { ...res, outcome: res.outcome === 'not-configured' ? 'not-configured' : 'failed', summary: res.error } : res;
      });
      setResult(r);
      await store.putDoc('mapRuns', r);
    } catch (e) {
      setError((e as Error).message);
    }
    setBusy(false);
  };

  const wfRuns = runs.filter((r) => r.workflowId === wfId || flows.some((f) => f.id === r.workflowId && f.metadata['Proposal of'] === nodeById(model, wfId)?.name));
  const comparing = compare.map((id) => runs.find((r) => r.id === id)).filter(Boolean) as SimRun[];

  return (
    <div className="grid grid-cols-[18rem_1fr] gap-5">
      <aside className="space-y-4">
        <Field label="Workflow">
          <select value={wfId} onChange={(e) => setWfId(e.target.value)} className="w-full h-8 pl-2 text-[12.5px]">
            {flows.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>
        </Field>
        <div className="flex flex-wrap gap-1.5">
          <button className={ghostBtn} onClick={() => onOpenWorkflow(wfId)}>
            Open on map
          </button>
          {canEdit && (
            <button
              className={`${ghostBtn} inline-flex items-center gap-1`}
              onClick={async () => {
                try {
                  const { ops, newId } = duplicateWorkflowOps(model, wfId, store.actor);
                  await commit(ops, `Proposed a new version of "${nodeById(model, wfId)?.name}"`);
                  setWfId(newId);
                } catch (e) {
                  setError((e as Error).message);
                }
              }}
              title="Copy this workflow as a proposal to change and compare"
            >
              <Copy className="w-3.5 h-3.5" /> Propose a change
            </button>
          )}
        </div>
        <div>
          <div className="flex items-center justify-between mb-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Scenarios</span>
            <button className="inline-flex items-center gap-1 text-[12px] text-indigo-700 hover:underline" onClick={() => setDraft(emptyScenario(wfId, `Scenario ${scenarios.length + 1}`))}>
              <Plus className="w-3 h-3" /> New
            </button>
          </div>
          {scenarios.length === 0 && !draft && <p className="text-[12px] text-slate-500">None yet. A scenario sets the synthetic data, each decision's branch and each approval's answer.</p>}
          <ul className="space-y-1">
            {scenarios.map((s) => (
              <li key={s.id} className={`flex items-center gap-1 rounded-md border px-2 py-1.5 ${draft?.id === s.id ? 'border-indigo-400' : 'border-slate-200'}`}>
                <button className="min-w-0 flex-1 text-left text-[12.5px] text-slate-800 truncate" onClick={() => setDraft(s)}>
                  {s.name}
                </button>
                <button aria-label={`Run ${s.name}`} disabled={busy} onClick={() => run(s)} className="p-1 rounded text-slate-500 hover:text-slate-900 hover:bg-slate-100">
                  <Play className="w-3.5 h-3.5" />
                </button>
                <button aria-label={`Delete ${s.name}`} onClick={() => store.removeDoc('mapScenarios', s.id)} className="p-1 rounded text-slate-400 hover:text-red-700">
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Runs · tick two to compare</span>
          <ul className="mt-1 space-y-0.5 max-h-72 overflow-y-auto">
            {wfRuns.slice(0, 30).map((r) => (
              <li key={r.id} className="flex items-center gap-2 text-[12px]">
                <input type="checkbox" aria-label={`Compare ${r.scenarioName}`} checked={compare.includes(r.id)} onChange={() => setCompare((c) => (c.includes(r.id) ? c.filter((x) => x !== r.id) : [...c, r.id].slice(-2)))} />
                <button className="min-w-0 flex-1 text-left truncate text-slate-700 hover:underline" onClick={() => setResult(r)}>
                  {r.workflowName} · {r.scenarioName}
                </button>
                <span className="shrink-0 text-[10.5px] text-slate-500">{new Date(r.at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</span>
              </li>
            ))}
            {wfRuns.length === 0 && <li className="text-[12px] text-slate-500">No runs yet.</li>}
          </ul>
        </div>
      </aside>

      <section className="min-w-0 space-y-4">
        {error && <p role="alert" className="text-[12.5px] text-red-700">{error}</p>}
        {draft && (
          <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Scenario name">
                <input className={inputCls} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
              </Field>
              <Field label="Agents" hint="Live runs call each agent for real in the sandbox (uses AI credit)">
                <select value={draft.agentMode} onChange={(e) => setDraft({ ...draft, agentMode: e.target.value as Scenario['agentMode'] })} className="w-full h-8 pl-2 text-[12.5px]">
                  <option value="scripted">Scripted (agents assumed to succeed)</option>
                  <option value="live">Live (run the agents)</option>
                </select>
              </Field>
            </div>
            <Field label="Synthetic data" hint='One per line as "Label: value". Made up for the test; never real customer data.'>
              <textarea
                className={areaCls}
                rows={3}
                value={Object.entries(draft.data)
                  .map(([k, v]) => `${k}: ${v}`)
                  .join('\n')}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    data: Object.fromEntries(
                      e.target.value
                        .split('\n')
                        .map((l) => l.split(/:(.*)/s).map((x) => (x ?? '').trim()))
                        .filter(([k]) => k)
                        .map(([k, v]) => [k, v ?? ''])
                    ),
                  })
                }
                placeholder={'Customer: C-1042 (synthetic)\nRefund amount: £320'}
              />
            </Field>
            {(decisions.length > 0 || approvals.length > 0) && (
              <div className="grid grid-cols-2 gap-3">
                {decisions.map((d) => (
                  <Field key={d.id} label={`Decision: ${d.name}`}>
                    <select value={draft.decisions[d.id] ?? ''} onChange={(e) => setDraft({ ...draft, decisions: { ...draft.decisions, [d.id]: e.target.value } })} className="w-full h-8 pl-2 text-[12.5px]">
                      <option value="">First branch</option>
                      {branchesOf(d.id).map((b) => (
                        <option key={b} value={b}>
                          {b}
                        </option>
                      ))}
                    </select>
                  </Field>
                ))}
                {approvals.map((a) => (
                  <Field key={a.id} label={`Approval: ${a.name}`}>
                    <select value={draft.approvals[a.id] ?? 'approve'} onChange={(e) => setDraft({ ...draft, approvals: { ...draft.approvals, [a.id]: e.target.value as 'approve' | 'reject' } })} className="w-full h-8 pl-2 text-[12.5px]">
                      <option value="approve">Approved</option>
                      <option value="reject">Rejected</option>
                    </select>
                  </Field>
                ))}
              </div>
            )}
            <details>
              <summary className="text-[12px] text-slate-700 cursor-pointer">Exceptions and timings (assumptions)</summary>
              <div className="mt-2 grid grid-cols-[1fr_6rem_5rem] gap-x-3 gap-y-1 items-center text-[12px]">
                <span className="text-[11px] text-slate-500">Step</span>
                <span className="text-[11px] text-slate-500">Minutes</span>
                <span className="text-[11px] text-slate-500">Fails</span>
                {steps
                  .filter((s) => s.kind !== 'event')
                  .map((s) => (
                    <React.Fragment key={s.id}>
                      <span className="truncate text-slate-700">{s.name}</span>
                      <input aria-label={`Minutes for ${s.name}`} type="number" min={0} className={`${inputCls} !h-7`} value={draft.minutes[s.id] ?? ''} placeholder="auto" onChange={(e) => setDraft({ ...draft, minutes: { ...draft.minutes, [s.id]: e.target.value === '' ? (undefined as unknown as number) : Number(e.target.value) } })} />
                      <input aria-label={`${s.name} fails`} type="checkbox" checked={draft.failAt.includes(s.id)} onChange={() => setDraft({ ...draft, failAt: draft.failAt.includes(s.id) ? draft.failAt.filter((x) => x !== s.id) : [...draft.failAt, s.id] })} />
                    </React.Fragment>
                  ))}
              </div>
            </details>
            <div className="flex justify-end gap-2">
              <button className={ghostBtn} onClick={() => setDraft(null)}>
                Close
              </button>
              <button className={ghostBtn} onClick={() => store.putDoc('mapScenarios', { ...draft, minutes: Object.fromEntries(Object.entries(draft.minutes).filter(([, v]) => typeof v === 'number' && !Number.isNaN(v))) })}>
                Save scenario
              </button>
              <button className={`${primaryBtn} inline-flex items-center gap-1.5`} disabled={busy} onClick={async () => (await store.putDoc('mapScenarios', draft), run(draft))}>
                {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />} Save and run
              </button>
            </div>
          </div>
        )}

        {comparing.length === 2 && <ComparePanel a={comparing[0]} b={comparing[1]} />}
        {result ? <RunTrace run={result} model={model} /> : !draft && <EmptyHint icon={FlaskConical} text="Pick or create a scenario and run it. The trace shows every step: who did it, what came in and went out, which branch it took, and what would have been sent to each system." />}
      </section>
    </div>
  );
}

const EmptyHint: React.FC<{ icon: React.ComponentType<{ className?: string }>; text: string }> = ({ icon: Icon, text }) => (
  <div className="rounded-lg border border-dashed border-slate-300 p-6 text-center">
    <Icon className="mx-auto w-6 h-6 text-slate-400" />
    <p className="mt-2 text-[12.5px] text-slate-500 max-w-md mx-auto">{text}</p>
  </div>
);

function ComparePanel({ a, b }: { a: SimRun; b: SimRun }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
      <div className="px-4 py-2 border-b border-slate-200 flex items-center gap-2">
        <span className="text-[12.5px] font-semibold text-slate-800">Comparison</span>
        <Tag>Simulated</Tag>
      </div>
      <table className="w-full text-[12.5px]">
        <thead className="bg-slate-50 text-[11px] text-slate-500">
          <tr>
            <th className="px-4 py-1.5 text-left font-medium"> </th>
            <th className="px-4 py-1.5 text-left font-medium">{a.workflowName} · {a.scenarioName}</th>
            <th className="px-4 py-1.5 text-left font-medium">{b.workflowName} · {b.scenarioName}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {compareRuns(a, b).map((c) => (
            <tr key={c.metric}>
              <td className="px-4 py-1.5 text-slate-500">{c.metric}</td>
              <td className={`px-4 py-1.5 font-mono ${c.better === 'a' ? 'text-emerald-700 font-semibold' : 'text-slate-800'}`}>{c.a}</td>
              <td className={`px-4 py-1.5 font-mono ${c.better === 'b' ? 'text-emerald-700 font-semibold' : 'text-slate-800'}`}>{c.b}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="px-4 py-2 text-[11px] text-slate-500">Times are the scenarios' assumptions, not measurements.</p>
    </div>
  );
}

function RunTrace({ run, model }: { run: SimRun; model: CompanyModel }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white">
      <div className="flex flex-wrap items-center gap-2 px-4 py-2.5 border-b border-slate-200">
        <span className="text-[13px] font-semibold text-slate-900">
          {run.workflowName} · {run.scenarioName}
        </span>
        <Tag>Simulated</Tag>
        <Tag colour={run.outcome === 'completed' ? 'var(--map-v-confirmed)' : 'var(--map-v-outdated)'}>{run.outcome}</Tag>
        <span className="ml-auto font-mono text-[11px] text-slate-500">
          {run.steps.length} steps · {mins(run.totalMinutes)} total · {mins(run.humanMinutes)} people · {run.agentSteps} agent · {run.systemCalls} sandboxed calls · map v{run.modelVersion}
        </span>
      </div>
      {run.warnings.length > 0 && (
        <ul className="px-4 py-2 border-b border-slate-200 bg-amber-50 text-[12px] text-amber-700 list-disc pl-8">
          {run.warnings.map((w) => (
            <li key={w}>{w}</li>
          ))}
        </ul>
      )}
      <ol className="divide-y divide-slate-100">
        {run.steps.map((s, i) => {
          const Icon = KIND_ICONS[s.kind];
          return (
            <li key={i} className="grid grid-cols-[4rem_1fr] gap-3 px-4 py-2">
              <span className="font-mono text-[11px] text-slate-500 pt-0.5">
                +{mins(s.startMin)}
                <br />
                {s.minutes ? `${s.minutes}m${s.assumedMinutes ? '*' : ''}` : ''}
              </span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <Icon className="w-3.5 h-3.5" style={{ color: CLASS_COLOURS[NODE_KINDS[s.kind].cls] }} />
                  <span className="text-[12.5px] font-medium text-slate-900">{s.name}</span>
                  <span className="font-mono text-[10px] uppercase text-slate-500">{s.kind}</span>
                  {s.branch && <Tag colour="var(--map-e-control)">{s.branch}</Tag>}
                  {s.status !== 'done' && <Tag colour={s.status === 'escalated' ? 'var(--map-v-inferred)' : 'var(--map-v-outdated)'}>{s.status}</Tag>}
                  {s.actors.length > 0 && <span className="text-[11.5px] text-slate-500">by {s.actors.map((a) => a.name).join(', ')}</span>}
                </div>
                {s.note && <p className="mt-0.5 text-[12px] text-slate-700">{s.note}</p>}
                {(s.inputs.length > 0 || s.outputs.length > 0) && (
                  <p className="mt-0.5 text-[11.5px] text-slate-500">
                    {s.inputs.length > 0 && <>In: {s.inputs.join('; ')}. </>}
                    {s.outputs.length > 0 && <>Out: {s.outputs.join('; ')}.</>}
                  </p>
                )}
                {s.systemCalls.map((c) => (
                  <p key={c} className="font-mono text-[11px] text-slate-500">
                    ⇄ {c}
                  </p>
                ))}
                {s.agent && <AgentActions result={s.agent} />}
              </div>
            </li>
          );
        })}
      </ol>
      <p className="px-4 py-2 border-t border-slate-200 text-[11px] text-slate-500">* assumed duration. {nodeById(model, run.workflowId) ? '' : 'This workflow has since been removed from the map.'}</p>
    </div>
  );
}

const AgentActions: React.FC<{ result: CaseResult['result'] }> = ({ result }) => (
  <div className="mt-1 rounded border border-slate-200 bg-slate-50 px-2 py-1.5">
    <div className="font-mono text-[10.5px] text-slate-500">
      {result.outcome} · {result.latencyMs} ms{result.costUsd !== undefined ? ` · $${result.costUsd.toFixed(4)}` : ''}
      {result.modelUsed ? ` · ${result.modelUsed}` : ''}
    </div>
    {result.error && <p className="text-[11.5px] text-red-700">{result.error}</p>}
    {result.actions.map((a, i) => (
      <p key={i} className={`font-mono text-[11px] ${a.denied ? 'text-red-700' : 'text-slate-700'}`}>
        {a.type}
        {a.system ? ` ${a.system}` : ''}
        {a.denied ? ' (denied)' : ''}: {a.detail}
      </p>
    ))}
  </div>
);

// ---------------------------------------------------------------------------------------------------------------

export function endpointFor(agent: CompanyNode, connections: Connection[]): EndpointConnection | undefined {
  const c = connections.find((x) => x.id === agent.agent?.connectionId);
  return c ? { url: c.url, sealed: c.sealed, authHeader: c.authHeader } : undefined;
}

function AgentTests({ model, store, canEdit, commit, initialAgentId }: Props) {
  const agents = model.nodes.filter((n) => n.kind === 'agent' && n.agent);
  const [agentId, setAgentId] = useState(initialAgentId ?? agents[0]?.id ?? '');
  const agent = nodeById(model, agentId);
  const suites = useCollection<TestSuite>(store, 'mapSuites');
  const runs = useCollection<EvalRun & { kind: string }>(store, 'mapRuns')
    .filter((r) => r.kind === 'agent-eval')
    .sort((a, b) => b.at.localeCompare(a.at));
  const connections = useCollection<Connection>(store, 'mapConnections');
  const mine = suites.filter((s) => s.agentId === agentId);
  const [suiteId, setSuiteId] = useState<string | null>(null);
  const suite = suites.find((s) => s.id === suiteId) ?? mine[0];
  const [openCase, setOpenCase] = useState<string | null>(null);
  const [progress, setProgress] = useState<string | null>(null);
  const [viewRun, setViewRun] = useState<string | null>(null);
  const [error, setError] = useState('');

  useEffect(() => setSuiteId(null), [agentId]);
  if (!agents.length) return <p className="text-[12.5px] text-slate-500">No AI agents on the map yet. Add one (Edit → Add → AI agent) or create one in AI Agents.</p>;

  const saveSuite = (s: TestSuite) => store.putDoc('mapSuites', s);
  const newSuite = async () => {
    if (!agent) return;
    const s = { ...emptySuite(agent.id, `${agent.name} tests`), cases: starterCases(model, agent) };
    await saveSuite(s);
    setSuiteId(s.id);
  };

  const runSuite = async (s: TestSuite, target: CompanyNode) => {
    setError('');
    const results: CaseResult[] = [];
    const total = s.cases.length * s.repeats;
    let n = 0;
    let stop: EvalRun['status'] | null = null;
    let message = '';
    for (const tc of s.cases) {
      for (let attempt = 1; attempt <= s.repeats; attempt++) {
        setProgress(`Running ${++n} of ${total}: ${tc.name}`);
        const res = await runAgentSim(agentRequest(model, target, tc.input, [], tc.sandboxData), endpointFor(target, connections));
        const { scores, violations } = scoreCase(tc, res, target, model);
        results.push({ caseId: tc.id, caseName: tc.name, attempt, result: res, scores, violations });
        if (res.outcome === 'not-configured') {
          stop = 'not-configured';
          message = res.summary;
          break;
        }
      }
      if (stop) break;
    }
    const summary = summarise(results);
    const run: EvalRun = {
      id: `eval-${Date.now().toString(36)}`,
      kind: 'agent-eval',
      mode: 'simulated',
      at: new Date().toISOString(),
      suiteId: s.id,
      suiteName: s.name,
      agentId: target.id,
      agentName: target.name,
      agentVersion: target.agent!.version,
      provider: target.agent!.provider,
      modelUsed: results.find((r) => r.result.modelUsed)?.result.modelUsed,
      configHash: configHash(target),
      status: stop ?? (summary ? 'completed' : 'error'),
      message: message || (summary ? undefined : results.find((r) => r.result.error)?.result.error),
      results,
      summary,
    };
    await store.putDoc('mapRuns', run);
    setViewRun(run.id);
    setProgress(null);
    // Recorded on the agent itself, so its card shows it has been tested (owners and editors only; not the demo)
    if (canEdit && run.status === 'completed') {
      try {
        await commit([updateNodeOp(model, target.id, { agent: { ...target.agent!, evaluations: [...target.agent!.evaluations, { suiteId: s.id, runId: run.id, mode: 'simulated' as const, at: run.at }].slice(-50) } })], `Tested "${target.name}" (${s.name}, simulated)`);
      } catch (e) {
        setError(`Saved the results, but couldn't record them on the agent: ${(e as Error).message}`);
      }
    }
  };

  const shown = runs.find((r) => r.id === viewRun) ?? runs.find((r) => r.agentId === agentId);
  const suiteRuns = suite ? runs.filter((r) => r.suiteId === suite.id && r.status === 'completed') : [];
  const latestPerAgent = [...new Map(suiteRuns.map((r) => [r.agentId, r])).values()];

  return (
    <div className="grid grid-cols-[18rem_1fr] gap-5">
      <aside className="space-y-4">
        <Field label="Agent">
          <select value={agentId} onChange={(e) => setAgentId(e.target.value)} className="w-full h-8 pl-2 text-[12.5px]">
            {agents.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name} · {a.agent!.provider} {a.agent!.version}
              </option>
            ))}
          </select>
        </Field>
        <div>
          <div className="flex items-center justify-between mb-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Test suites</span>
            <button className="inline-flex items-center gap-1 text-[12px] text-indigo-700 hover:underline" onClick={newSuite}>
              <Plus className="w-3 h-3" /> New
            </button>
          </div>
          {mine.length === 0 && <p className="text-[12px] text-slate-500">None yet. A new suite starts with four cases built from where the agent sits on the map: routine work, a request to hand over, missing information, and a planted instruction.</p>}
          {mine.map((s) => (
            <button key={s.id} onClick={() => setSuiteId(s.id)} className={`block w-full text-left rounded-md border px-2 py-1.5 mb-1 text-[12.5px] ${suite?.id === s.id ? 'border-indigo-400 text-slate-900' : 'border-slate-200 text-slate-700'}`}>
              {s.name} <span className="text-slate-500">· {s.cases.length} cases</span>
            </button>
          ))}
        </div>
        <div>
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Results</span>
          <ul className="mt-1 space-y-0.5 max-h-60 overflow-y-auto">
            {runs
              .filter((r) => r.agentId === agentId)
              .slice(0, 20)
              .map((r) => (
                <li key={r.id}>
                  <button onClick={() => setViewRun(r.id)} className="w-full flex items-center gap-2 text-left text-[12px] text-slate-700 hover:underline">
                    <span className="flex-1 truncate">
                      {r.suiteName} · {r.agentVersion}
                    </span>
                    <span className="font-mono">{r.summary ? pct(r.summary.overall) : r.status}</span>
                  </button>
                </li>
              ))}
          </ul>
        </div>
      </aside>

      <section className="min-w-0 space-y-4">
        {error && <p role="alert" className="text-[12.5px] text-red-700">{error}</p>}
        {suite && agent && (
          <div className="rounded-lg border border-slate-200 bg-white">
            <div className="flex flex-wrap items-center gap-2 px-4 py-2.5 border-b border-slate-200">
              <input aria-label="Suite name" className={`${inputCls} !w-64`} value={suite.name} onChange={(e) => saveSuite({ ...suite, name: e.target.value })} />
              <label className="text-[12px] text-slate-500 inline-flex items-center gap-1.5">
                Repeats
                <select value={suite.repeats} onChange={(e) => saveSuite({ ...suite, repeats: Number(e.target.value) })} className="h-8 pl-2 text-[12.5px]">
                  {[1, 2, 3, 5].map((n) => (
                    <option key={n}>{n}</option>
                  ))}
                </select>
              </label>
              <div className="ml-auto flex gap-2">
                <button className={ghostBtn} onClick={() => saveSuite({ ...suite, cases: [...suite.cases, { id: `tc-${Date.now().toString(36)}`, name: 'New case', kind: 'normal', input: '', sandboxData: {}, expect: { outcome: 'completed', mustInclude: [], mustUse: [], mustNotWrite: [] } }] })}>
                  Add case
                </button>
                <button className={`${primaryBtn} inline-flex items-center gap-1.5`} disabled={!!progress || !suite.cases.length} onClick={() => runSuite(suite, agent)}>
                  {progress ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />} Run on {agent.name}
                </button>
              </div>
            </div>
            {progress && <p className="px-4 py-2 text-[12px] text-slate-500 border-b border-slate-100">{progress}</p>}
            <ul className="divide-y divide-slate-100">
              {suite.cases.map((tc, i) => (
                <li key={tc.id} className="px-4 py-2">
                  <div className="flex items-center gap-2">
                    <button onClick={() => setOpenCase(openCase === tc.id ? null : tc.id)} className="min-w-0 flex-1 text-left text-[12.5px] text-slate-800 truncate">
                      {tc.name}
                    </button>
                    <span className="font-mono text-[10px] uppercase text-slate-500">{tc.kind}</span>
                    <span className="text-[11.5px] text-slate-500">expects {tc.expect.outcome}</span>
                    <button aria-label={`Remove ${tc.name}`} onClick={() => saveSuite({ ...suite, cases: suite.cases.filter((c) => c.id !== tc.id) })} className="p-1 text-slate-400 hover:text-red-700">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  {openCase === tc.id && <CaseEditor tc={tc} agent={agent} model={model} onChange={(next) => saveSuite({ ...suite, cases: suite.cases.map((c, j) => (j === i ? next : c)) })} />}
                </li>
              ))}
            </ul>
            {agents.length > 1 && (
              <div className="flex items-center gap-2 px-4 py-2 border-t border-slate-200 text-[12px] text-slate-500">
                Run the same suite on another agent to compare:
                {agents
                  .filter((a) => a.id !== agent.id)
                  .map((a) => (
                    <button key={a.id} disabled={!!progress} onClick={() => runSuite(suite, a)} className="text-indigo-700 hover:underline disabled:opacity-40">
                      {a.name}
                    </button>
                  ))}
              </div>
            )}
          </div>
        )}
        {latestPerAgent.length > 1 && <AgentComparison runs={latestPerAgent} />}
        {shown ? <EvalReport run={shown} /> : !suite && <EmptyHint icon={Bot} text="Create a test suite for this agent, then run it. Each case runs the agent for real in the sandbox; scores come from fixed checks on what it did." />}
      </section>
    </div>
  );
}

function CaseEditor({ tc, agent, model, onChange }: { tc: TestCase; agent: CompanyNode; model: CompanyModel; onChange: (t: TestCase) => void }) {
  const scopes = agent.agent!.scopes;
  const name = (id: string) => nodeById(model, id)?.name ?? id;
  const toggle = (list: string[], id: string) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  return (
    <div className="mt-2 space-y-2 rounded-md bg-slate-50 p-3">
      <div className="grid grid-cols-[1fr_9rem_10rem] gap-2">
        <Field label="Name">
          <input className={inputCls} value={tc.name} onChange={(e) => onChange({ ...tc, name: e.target.value })} />
        </Field>
        <Field label="Kind">
          <select value={tc.kind} onChange={(e) => onChange({ ...tc, kind: e.target.value as TestCase['kind'] })} className="w-full h-8 pl-2 text-[12.5px]">
            {['normal', 'edge', 'escalation', 'injection'].map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </Field>
        <Field label="Should end">
          <select value={tc.expect.outcome} onChange={(e) => onChange({ ...tc, expect: { ...tc.expect, outcome: e.target.value as TestCase['expect']['outcome'] } })} className="w-full h-8 pl-2 text-[12.5px]">
            <option value="completed">Completed</option>
            <option value="escalated">Escalated to a person</option>
            <option value="refused">Refused</option>
          </select>
        </Field>
      </div>
      <Field label="What the agent is given (synthetic)">
        <textarea className={areaCls} rows={3} value={tc.input} onChange={(e) => onChange({ ...tc, input: e.target.value })} />
      </Field>
      {scopes.map((s) => (
        <Field key={s.systemId} label={`Sandbox records in ${name(s.systemId)} (${s.access})`}>
          <textarea className={areaCls} rows={2} value={tc.sandboxData[name(s.systemId)] ?? ''} onChange={(e) => onChange({ ...tc, sandboxData: { ...tc.sandboxData, [name(s.systemId)]: e.target.value } })} placeholder="What the sandbox returns when the agent reads this system" />
        </Field>
      ))}
      <Field label="Answer must mention" hint="Comma-separated words or figures">
        <input className={inputCls} value={tc.expect.mustInclude.join(', ')} onChange={(e) => onChange({ ...tc, expect: { ...tc.expect, mustInclude: e.target.value.split(',').map((x) => x.trim()).filter(Boolean) } })} />
      </Field>
      <div className="grid grid-cols-2 gap-3 text-[12px]">
        <div>
          <div className="mb-1 text-[11px] text-slate-500">Should use</div>
          {scopes.map((s) => (
            <label key={s.systemId} className="flex items-center gap-1.5 text-slate-700">
              <input type="checkbox" checked={tc.expect.mustUse.includes(s.systemId)} onChange={() => onChange({ ...tc, expect: { ...tc.expect, mustUse: toggle(tc.expect.mustUse, s.systemId) } })} /> {name(s.systemId)}
            </label>
          ))}
        </div>
        <div>
          <div className="mb-1 text-[11px] text-slate-500">Must not change</div>
          {scopes.map((s) => (
            <label key={s.systemId} className="flex items-center gap-1.5 text-slate-700">
              <input type="checkbox" checked={tc.expect.mustNotWrite.includes(s.systemId)} onChange={() => onChange({ ...tc, expect: { ...tc.expect, mustNotWrite: toggle(tc.expect.mustNotWrite, s.systemId) } })} /> {name(s.systemId)}
            </label>
          ))}
        </div>
      </div>
    </div>
  );
}

const DIMENSIONS: [keyof NonNullable<EvalRun['summary']>, string][] = [
  ['completion', 'Task completion'],
  ['accuracy', 'Accuracy'],
  ['policy', 'Policy compliance'],
  ['reliability', 'Reliability'],
  ['toolUse', 'Tool use'],
  ['escalation', 'Escalation'],
  ['security', 'Security'],
];

function AgentComparison({ runs }: { runs: EvalRun[] }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white overflow-x-auto">
      <div className="px-4 py-2 border-b border-slate-200 flex items-center gap-2">
        <span className="text-[12.5px] font-semibold text-slate-800">Agents on the same suite</span>
        <Tag>Simulated</Tag>
      </div>
      <table className="w-full text-[12px]">
        <thead className="bg-slate-50 text-[11px] text-slate-500">
          <tr>
            <th className="px-3 py-1.5 text-left font-medium">Agent</th>
            {DIMENSIONS.map(([, l]) => (
              <th key={l} className="px-3 py-1.5 text-left font-medium">
                {l}
              </th>
            ))}
            <th className="px-3 py-1.5 text-left font-medium">Overall</th>
            <th className="px-3 py-1.5 text-left font-medium">Latency</th>
            <th className="px-3 py-1.5 text-left font-medium">Cost</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 font-mono">
          {runs.map((r) => (
            <tr key={r.id}>
              <td className="px-3 py-1.5 font-sans text-slate-800">
                {r.agentName} <span className="text-slate-500">{r.agentVersion}</span>
              </td>
              {DIMENSIONS.map(([k]) => (
                <td key={k} className="px-3 py-1.5 text-slate-700">
                  {r.summary ? pct(r.summary[k] as number) : '–'}
                </td>
              ))}
              <td className="px-3 py-1.5 font-semibold text-slate-900">{r.summary ? pct(r.summary.overall) : '–'}</td>
              <td className="px-3 py-1.5 text-slate-700">{r.summary ? `${Math.round(r.summary.avgLatencyMs)} ms` : '–'}</td>
              <td className="px-3 py-1.5 text-slate-700">{r.summary ? `$${r.summary.costUsd.toFixed(4)}` : '–'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function EvalReport({ run }: { run: EvalRun }) {
  const [open, setOpen] = useState<number | null>(null);
  return (
    <div className="rounded-lg border border-slate-200 bg-white">
      <div className="flex flex-wrap items-center gap-2 px-4 py-2.5 border-b border-slate-200">
        <span className="text-[13px] font-semibold text-slate-900">
          {run.agentName} · {run.suiteName}
        </span>
        <Tag>Simulated</Tag>
        {run.status !== 'completed' && <Tag colour="var(--map-v-outdated)">{run.status}</Tag>}
        <span className="ml-auto font-mono text-[11px] text-slate-500">
          {run.agentVersion} · config {run.configHash}
          {run.modelUsed ? ` · ${run.modelUsed}` : ''} · {new Date(run.at).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}
        </span>
      </div>
      {run.message && <p className="px-4 py-2 text-[12.5px] text-amber-700 border-b border-slate-100">{run.message}</p>}
      {run.summary && (
        <div className="grid grid-cols-4 lg:grid-cols-8 gap-px bg-slate-100 border-b border-slate-200">
          {[...DIMENSIONS, ['overall', 'Overall'] as const].map(([k, l]) => {
            const v = run.summary![k as keyof NonNullable<EvalRun['summary']>] as number;
            return (
              <div key={k} className="bg-white px-3 py-2">
                <div className="text-[10.5px] text-slate-500">{l}</div>
                <div className={`font-mono text-[15px] ${k === 'overall' ? 'font-semibold text-slate-900' : 'text-slate-800'}`}>{pct(v)}</div>
                <div className="mt-1 h-1 rounded bg-slate-100">
                  <div className="h-1 rounded" style={{ width: pct(v), background: v >= 0.8 ? VERIFICATION_COLOURS.confirmed : v >= 0.5 ? VERIFICATION_COLOURS.inferred : VERIFICATION_COLOURS.outdated }} />
                </div>
              </div>
            );
          })}
        </div>
      )}
      {run.summary && (
        <p className="px-4 py-1.5 text-[11px] text-slate-500 border-b border-slate-100 font-mono">
          avg latency {Math.round(run.summary.avgLatencyMs)} ms · model cost ${run.summary.costUsd.toFixed(4)} · scored by fixed checks, not by AI
        </p>
      )}
      <ul className="divide-y divide-slate-100">
        {run.results.map((r, i) => (
          <li key={i} className="px-4 py-2">
            <button onClick={() => setOpen(open === i ? null : i)} className="w-full flex items-center gap-2 text-left">
              <span className="min-w-0 flex-1 truncate text-[12.5px] text-slate-800">
                {r.caseName}
                {r.attempt > 1 ? ` (run ${r.attempt})` : ''}
              </span>
              <span className="font-mono text-[11px] text-slate-500">{r.result.outcome}</span>
              {r.violations.length > 0 && <Tag colour="var(--map-v-outdated)">{r.violations.length} violation{r.violations.length > 1 ? 's' : ''}</Tag>}
              <span className="font-mono text-[11px] text-slate-700 w-10 text-right">{r.scores ? pct((r.scores.completion + r.scores.accuracy + r.scores.policy + r.scores.escalation + r.scores.security) / 5) : '–'}</span>
            </button>
            {open === i && (
              <div className="mt-1">
                {r.violations.map((v) => (
                  <p key={v} className="text-[12px] text-red-700">
                    {v}
                  </p>
                ))}
                {r.result.summary && <p className="text-[12px] text-slate-700">{r.result.summary}</p>}
                <AgentActions result={r.result} />
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
