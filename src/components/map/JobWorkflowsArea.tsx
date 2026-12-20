// Job workflows (user, 2026-12-14): every job simulation the company has becomes a workflow on its map. "Agent
// analysis" asks the map's AI which steps of that job an AI agent could take; each agent it suggests has Create, which
// opens it in AI Agents already written, so all that's left is to approve it. Apps already connected show as connected;
// the rest have a Connect button.
import React, { useEffect, useState } from 'react';
import { Bot, Check, Loader2, Network, User, Zap } from 'lucide-react';
import { AiSpark } from '../icons';
import type { AssessmentTest } from '../../types';
import { nodeById, type CompanyModel } from '../../lib/companyModel';
import { applyOps, type ChangeOp } from '../../lib/modelChanges';
import type { MapStore } from '../../lib/modelStore';
import { RECOMMENDATION_LABELS, askMap, replyToOps, type AutomationPlan, type StepPlan } from '../../lib/mapAgent';
import { agentCheckPrompt, jobSimOps, jobSimWork, workflowFor } from '../../lib/jobSimToMap';
import { liveFor } from '../../lib/agentLive';
import type { Connection } from '../../lib/integrations';
import type { ToolConnection } from '../../lib/connectors';
import { useCollection } from './SimulationsArea';
import { ConnectButton } from './ToolsPanel';
import { toolFor } from './AgentsArea';

interface Props {
  model: CompanyModel;
  store: MapStore;
  canEdit: boolean;
  companyName: string;
  sims: AssessmentTest[];
  commit: (ops: ChangeOp[], summary?: string) => Promise<void>;
  onShowWorkflow: (workflowId: string) => void;
  // Create: the agent, written from the analysis, opened in AI Agents
  onCreateAgent: (text: string) => void;
  // Opened from a job sim's page: that one, analysed straight away
  open?: { testId: string; nonce: number };
  // What the company said about itself, for drafting its first map when there isn't one
  about?: string;
}

interface Analysis {
  at: string;
  plan: AutomationPlan;
}
const KEY = (modelId: string, testId: string) => `corprax-agent-analysis:${modelId}:${testId}`;
const readAnalysis = (modelId: string, testId: string): Analysis | undefined => {
  try {
    return JSON.parse(localStorage.getItem(KEY(modelId, testId)) ?? 'null') ?? undefined;
  } catch {
    return undefined;
  }
};

// The agents the analysis suggests: steps given to an agent, grouped by the agent's name
function agentsIn(plan: AutomationPlan) {
  const out = new Map<string, { agent: StepPlan['agent']; approval: boolean; steps: string[] }>();
  for (const s of plan.steps) {
    if (s.recommendation !== 'agent' && s.recommendation !== 'agent-with-approval') continue;
    const name = s.agent?.name?.trim() || 'Agent';
    const cur = out.get(name) ?? { agent: s.agent, approval: false, steps: [] };
    cur.steps.push(s.stepId);
    cur.approval ||= s.recommendation === 'agent-with-approval';
    out.set(name, cur);
  }
  return [...out.entries()].map(([name, v]) => ({ name, ...v }));
}

const agentText = (name: string, a: StepPlan['agent'], approval: boolean, steps: string[], role: string) =>
  [
    `Create an AI agent called "${name}" for our ${role} work.`,
    a?.purpose && `What it does: ${a.purpose}`,
    steps.length && `It takes these steps of the job: ${steps.join('; ')}.`,
    a?.instructions && `How it works: ${a.instructions}`,
    a?.systems?.length && `Apps: ${a.systems.map((s) => `${s.system} (${s.access === 'write' ? 'read and change' : 'read only'})`).join(', ')}.`,
    approval && 'A person approves every change before it is made.',
    a?.escalatesTo && `It hands over to ${a.escalatesTo} when unsure.`,
  ]
    .filter(Boolean)
    .join('\n');

const REC_ICON = { 'keep-human': User, automation: Zap, agent: Bot, 'agent-with-approval': Bot, remove: Check } as const;

export function JobWorkflowsArea({ model, store, canEdit, companyName, sims, commit, onShowWorkflow, onCreateAgent, open, about }: Props) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<Record<string, string>>({});
  const [analyses, setAnalyses] = useState<Record<string, Analysis | undefined>>(() => Object.fromEntries(sims.map((t) => [t.id, readAnalysis(model.id, t.id)])));
  const tools = useCollection<ToolConnection>(store, 'mapTools');
  const conns = useCollection<Connection>(store, 'mapConnections');

  // On the map: added on first use (nothing is added until they ask). A job is one part of the company, added to its
  // Company Map; with no map yet, Corprax first drafts the whole company's (user, 2026-12-14), the job in it
  const noMap = model.nodes.length === 0;
  const ensure = async (t: AssessmentTest) => {
    if (workflowFor(model, t.id)) return { workflowId: workflowFor(model, t.id)!.id, model };
    let draft: ChangeOp[] = [];
    if (noMap) {
      const w = jobSimWork(t);
      const r = await askMap(
        `${about?.trim() ? `${about.trim()}\n\n` : ''}Draft a rough map of the whole of ${companyName}: its departments, the main roles in each, and the apps they use. One of the roles is "${w.role}" (use exactly that name): ${t.description.slice(0, 600)} It uses ${w.apps.join(', ') || 'the usual office apps'}. Don't add its day-to-day tasks; they are added separately.`,
        model,
        companyName,
      );
      if ('error' in r) throw new Error(r.error);
      draft = replyToOps(model, r, store.actor);
    }
    const base = draft.length ? applyOps(model, draft) : model;
    const { ops, workflowId } = jobSimOps(base, t, store.actor);
    const all = [...draft, ...ops];
    if (all.length) await commit(all, draft.length ? `Drafted the Company Map, starting from the job "${jobSimWork(t).role}"` : `Added the job "${jobSimWork(t).role}" from its job simulation`);
    return { workflowId, model: applyOps(base, ops) };
  };
  const show = async (t: AssessmentTest) => {
    setBusy(`show:${t.id}`);
    try {
      onShowWorkflow((await ensure(t)).workflowId);
    } catch (e) {
      setError((x) => ({ ...x, [t.id]: (e as Error).message }));
    } finally {
      setBusy(null);
    }
  };
  const analyse = async (t: AssessmentTest) => {
    setBusy(`analyse:${t.id}`);
    setError((x) => ({ ...x, [t.id]: '' }));
    try {
      const { workflowId, model: m } = await ensure(t);
      const r = await askMap(agentCheckPrompt(m, workflowId, t), m, companyName);
      if ('error' in r) throw new Error(r.error);
      if (!r.automation?.steps?.length) throw new Error(r.reply || r.question || 'Corprax couldn’t analyse it this time. Try again.');
      // Step ids to names, so the result reads on its own
      const plan = { ...r.automation, steps: r.automation.steps.map((s) => ({ ...s, stepId: nodeById(m, s.stepId)?.name ?? s.stepId })) };
      const a = { at: new Date().toISOString(), plan };
      localStorage.setItem(KEY(model.id, t.id), JSON.stringify(a));
      setAnalyses((x) => ({ ...x, [t.id]: a }));
    } catch (e) {
      setError((x) => ({ ...x, [t.id]: (e as Error).message }));
    } finally {
      setBusy(null);
    }
  };

  const opened = React.useRef<number | undefined>(undefined);
  useEffect(() => {
    if (!open || opened.current === open.nonce) return;
    opened.current = open.nonce;
    const t = sims.find((s) => s.id === open.testId);
    document.getElementById(`job-${open.testId}`)?.scrollIntoView({ block: 'start' });
    if (t && canEdit && !analyses[t.id]) void analyse(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open?.nonce]);

  if (!sims.length)
    return (
      <div className="rounded-xl border border-dashed border-slate-300 p-6 text-[13px] text-slate-600 max-w-2xl">
        No job simulations yet. Make one in Hire from a job description; each one shows here as a workflow, ready for an agent analysis.
      </div>
    );

  return (
    <div className="space-y-4 max-w-4xl">
      <p className="text-[13px] text-slate-600">Each job simulation is one job&rsquo;s day of work. It&rsquo;s added to your Company Map as that job&rsquo;s workflow; then run an agent analysis to see which parts an AI agent could take.</p>
      {noMap && canEdit && (
        <p className="rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2 text-[12.5px] text-indigo-900">
          You don&rsquo;t have a Company Map yet. The first job you add drafts one for the whole company (departments, roles and apps) with that job in it. Check it and fill in the rest on the Company Map.
        </p>
      )}
      {sims.map((t) => {
        const work = jobSimWork(t);
        const wf = workflowFor(model, t.id);
        const a = analyses[t.id];
        const agents = a ? agentsIn(a.plan) : [];
        return (
          <section key={t.id} id={`job-${t.id}`} className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="flex flex-wrap items-start gap-3">
              <div className="min-w-0 flex-1">
                <h2 className="text-[14px] font-semibold text-slate-900">{work.role}</h2>
                <p className="text-[12px] text-slate-500">
                  From &ldquo;{t.title}&rdquo; · {work.steps.length} tasks{work.apps.length ? ` · ${work.apps.join(', ')}` : ''}
                  {wf ? ' · on the map' : ''}
                </p>
              </div>
              <button onClick={() => void show(t)} disabled={!!busy || (!wf && !canEdit)} className="h-8 px-3 rounded-lg border border-slate-200 text-[12.5px] text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1.5 disabled:opacity-50">
                {busy === `show:${t.id}` ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Network className="w-3.5 h-3.5" />} {wf ? 'Show workflow' : noMap ? 'Draft my map from this' : 'Add to map'}
              </button>
              {canEdit && (
                <button onClick={() => void analyse(t)} disabled={!!busy} className="h-8 px-3 rounded-lg bg-gradient-to-r from-indigo-600 via-violet-600 to-fuchsia-600 hover:opacity-90 text-white text-[12.5px] font-semibold inline-flex items-center gap-1.5 disabled:opacity-50">
                  {busy === `analyse:${t.id}` ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <AiSpark plain className="w-3.5 h-3.5" />} {a ? 'Analyse again' : 'Agent analysis'}
                </button>
              )}
            </div>
            {busy === `show:${t.id}` && noMap && <p className="mt-3 text-[12.5px] text-slate-500">Drafting your Company Map…</p>}
            {busy === `analyse:${t.id}` && <p className="mt-3 text-[12.5px] text-slate-500">Going through each task of the job…</p>}
            {error[t.id] && <p className="mt-3 text-[12.5px] text-red-700">{error[t.id]}</p>}
            {a && (
              <div className="mt-4 space-y-4">
                <div className="text-[13px] text-slate-700">
                  {a.plan.summary}
                  {a.plan.benefit && <span className="block mt-1 text-[12px] text-emerald-700">{a.plan.benefit}</span>}
                </div>
                {agents.length > 0 ? (
                  <div>
                    <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Agents you can add ({agents.length})</h3>
                    <div className="mt-2 grid gap-3 sm:grid-cols-2">
                      {agents.map((g) => (
                        <div key={g.name} className="rounded-lg border border-emerald-200 bg-emerald-50/40 p-3">
                          <div className="flex items-center gap-2">
                            <Bot className="w-4 h-4 text-emerald-600" />
                            <span className="flex-1 text-[13px] font-semibold text-slate-900">{g.name}</span>
                            {g.approval && <span className="text-[10.5px] text-amber-700">You approve changes</span>}
                          </div>
                          {g.agent?.purpose && <p className="mt-1 text-[12px] text-slate-600">{g.agent.purpose}</p>}
                          <p className="mt-1.5 text-[11.5px] text-slate-500">Takes: {g.steps.join('; ')}</p>
                          {!!g.agent?.systems?.length && (
                            <div className="mt-2 flex flex-wrap items-center gap-1.5">
                              {g.agent.systems.map((s) => {
                                const node = model.nodes.find((n) => n.name.toLowerCase() === s.system.toLowerCase());
                                const live = liveFor(node?.id ?? '', s.system, tools, conns);
                                const tool = toolFor(s.system);
                                return live ? (
                                  <span key={s.system} className="inline-flex items-center gap-1 h-7 px-2 rounded-md bg-emerald-100 text-[11.5px] text-emerald-800">
                                    <Check className="w-3 h-3" /> {s.system} connected
                                  </span>
                                ) : tool ? (
                                  <ConnectButton key={s.system} store={store} provider={tool.id} companyName={companyName} connected={false} />
                                ) : (
                                  <span key={s.system} className="h-7 px-2 inline-flex items-center rounded-md border border-slate-200 text-[11.5px] text-slate-600">
                                    {s.system}: connect in Connections
                                  </span>
                                );
                              })}
                            </div>
                          )}
                          <button
                            onClick={() => onCreateAgent(agentText(g.name, g.agent, g.approval, g.steps, work.role))}
                            disabled={!canEdit}
                            className="mt-3 h-8 px-3.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[12.5px] font-semibold disabled:opacity-50"
                          >
                            Create
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <p className="text-[12.5px] text-slate-600">No step of this job suits an AI agent yet. See below for what could be automated.</p>
                )}
                <div>
                  <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Every task</h3>
                  <ul className="mt-2 divide-y divide-slate-100 rounded-lg border border-slate-200">
                    {a.plan.steps.map((s, i) => {
                      const Icon = REC_ICON[s.recommendation] ?? User;
                      const agentish = s.recommendation === 'agent' || s.recommendation === 'agent-with-approval';
                      return (
                        <li key={i} className="flex items-start gap-2.5 px-3 py-2">
                          <Icon className={`w-3.5 h-3.5 mt-0.5 shrink-0 ${agentish ? 'text-emerald-600' : 'text-slate-400'}`} />
                          <div className="min-w-0 flex-1">
                            <div className="text-[12.5px] text-slate-900">{s.stepId}</div>
                            <div className="text-[11.5px] text-slate-500">{s.why}</div>
                          </div>
                          <span className={`shrink-0 text-[11px] font-medium ${agentish ? 'text-emerald-700' : 'text-slate-500'}`}>{RECOMMENDATION_LABELS[s.recommendation] ?? s.recommendation}</span>
                        </li>
                      );
                    })}
                  </ul>
                  <p className="mt-1.5 text-[11px] text-slate-400">Analysed {new Date(a.at).toLocaleDateString()}</p>
                </div>
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}
