// The Company Map's prompt bar (prompt-first, 2026-12-01): type what you want and Corprax does it on the map: build,
// change, automate a workflow (a proposal, simulated against the current flow, its new agents tested or replayed on
// real records), test an agent, or answer. One click to confirm ("Looks right") or undo. src/lib/mapAgent.ts.
import React, { useState } from 'react';
import { ArrowUp, Check, FlaskConical, Loader2, Map as MapIcon, Plus, RotateCcw, X, Zap } from 'lucide-react';
import { AiSpark } from '../icons';
import { nodeById, type CompanyModel } from '../../lib/companyModel';
import { applyOps, invertOps, updateNodeOp, verifyOps, type ChangeOp } from '../../lib/modelChanges';
import type { MapStore } from '../../lib/modelStore';
import { RECOMMENDATION_LABELS, addedIds, askMap, compareProposal, proposalOps, replayCases, replyToOps, testAgent, type MapAgentReply, type AgentTestOutcome } from '../../lib/mapAgent';
import type { RunComparison } from '../../lib/simulation';
import { readSample, sheetIdOf, toolById, withLog } from '../../lib/connectors';
import { Markdown } from '../AiChat';
import { ConnectButton, useTools } from './ToolsPanel';
import type { MapIntent } from './MapCanvas';

interface Props {
  model: CompanyModel;
  store: MapStore;
  canEdit: boolean;
  companyName: string;
  commit: (ops: ChangeOp[], summary: string) => Promise<void>;
  onAddAction: () => void;
  showOnMap: (i: Omit<MapIntent, 'nonce'>) => void;
  // Text to put in the bar (e.g. "Automate Invoice approval" from the Workflows list), with a nonce to re-apply
  // Text to put in the bar; with send, it's asked at once (from Work's home chat)
  preset?: { text: string; nonce: number; send?: boolean };
}

interface Result {
  prompt: string;
  reply: MapAgentReply;
  ops: ChangeOp[];
  undone?: boolean;
  confirmed?: boolean;
  proposal?: { workflowId: string; proposalId: string; agentIds: string[]; rows: RunComparison[]; skipped: number };
  tests?: AgentTestOutcome[];
  replay?: { source: string; outcomes: AgentTestOutcome[] };
}

const pct = (x?: number) => (x === undefined ? '–' : `${Math.round(x * 100)}%`);
const EXAMPLES = ['Add a Finance team with Sarah as manager', 'How can we automate invoice approval?', 'Email new leads a welcome message'];

export function PromptBar({ model, store, canEdit, companyName, commit, onAddAction, showOnMap, preset }: Props) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [result, setResult] = useState<Result | null>(null);
  const [open, setOpen] = useState(true);
  const tools = useTools(store);
  const actor = store.actor;

  const send = async (prompt = text) => {
    if (!prompt.trim() || busy) return;
    setBusy('Working…');
    setError('');
    const r = await askMap(prompt, model, companyName);
    if ('error' in r) {
      setBusy(null);
      return setError(r.error);
    }
    const res: Result = { prompt, reply: r, ops: [] };
    try {
      if ((r.intent === 'build' || r.intent === 'change') && canEdit) {
        res.ops = replyToOps(model, r, actor);
        if (res.ops.length) await commit(res.ops, `From a prompt: ${prompt.slice(0, 80)}`);
      } else if (r.intent === 'automate' && canEdit && r.automation?.workflowId) {
        setBusy('Building the proposal…');
        const p = proposalOps(model, r.automation, actor);
        await commit(p.ops, `Proposal for "${nodeById(model, r.automation.workflowId)?.name}" from a prompt`);
        res.ops = p.ops;
        setBusy('Simulating both flows…');
        const cmp = await compareProposal(applyOps(model, p.ops), r.automation.workflowId, p.proposalId);
        await store.putDoc('mapRuns', cmp.now).catch(() => undefined);
        await store.putDoc('mapRuns', cmp.next).catch(() => undefined);
        res.proposal = { workflowId: r.automation.workflowId, proposalId: p.proposalId, agentIds: p.agentIds, rows: cmp.rows, skipped: p.skipped };
      } else if (r.intent === 'test' && r.testAgentId) {
        const agent = nodeById(model, r.testAgentId);
        if (agent?.agent) res.tests = [await runTest(agent.id, model)];
      }
      setResult(res);
      setText('');
    } catch (e) {
      setError((e as Error).message);
      setResult(res);
    }
    setBusy(null);
  };

  // Saves the run and suite, and records the test on the agent
  const record = async (out: AgentTestOutcome, m: CompanyModel) => {
    await store.putDoc('mapSuites', out.suite).catch(() => undefined);
    await store.putDoc('mapRuns', out.run).catch(() => undefined);
    const a = nodeById(m, out.agentId);
    if (canEdit && a?.agent && out.run.status === 'completed')
      await commit([updateNodeOp(m, a.id, { agent: { ...a.agent, evaluations: [...a.agent.evaluations, { suiteId: out.suite.id, runId: out.run.id, mode: 'simulated' as const, at: out.run.at }].slice(-50) } })], `Tested "${a.name}" (${out.suite.name}, simulated)`).catch(() => undefined);
  };

  React.useEffect(() => {
    if (!preset) return;
    setText(preset.text);
    setOpen(true);
    if (preset.send) void send(preset.text);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preset?.nonce]);

  const runTest = async (agentId: string, m: CompanyModel) => {
    const agent = nodeById(m, agentId)!;
    const out = await testAgent(m, agent, { onProgress: (t) => setBusy(`Testing ${t}`) });
    await record(out, m);
    return out;
  };

  const testNewAgents = async () => {
    if (!result?.proposal) return;
    setError('');
    const outs: AgentTestOutcome[] = [];
    for (const id of result.proposal.agentIds) if (nodeById(model, id)?.agent) outs.push(await runTest(id, model));
    setResult({ ...result, tests: outs });
    setBusy(null);
  };

  const replay = async (connId: string) => {
    if (!result?.proposal) return;
    const c = tools.find((t) => t.id === connId);
    if (!c) return;
    setError('');
    setBusy(`Reading recent records from ${c.label}…`);
    const sheetId = c.provider === 'google-sheet' ? sheetIdOf(window.prompt('Paste the Google Sheet’s link to replay its rows') ?? '') : undefined;
    const sample = await readSample(c, { limit: 10, sheetId });
    if ('error' in sample) {
      setBusy(null);
      return setError(sample.error);
    }
    await store.putDoc('mapTools', withLog({ ...c, lastUsed: new Date().toISOString() }, actor.name, `Read ${sample.records.length} ${sample.kind} to replay "${nodeById(model, result.proposal.workflowId)?.name}"`));
    if (!sample.records.length) {
      setBusy(null);
      return setError(`${sample.source} returned no ${sample.kind}.`);
    }
    const outs: AgentTestOutcome[] = [];
    for (const id of result.proposal.agentIds) {
      const agent = nodeById(model, id);
      if (!agent?.agent) continue;
      const out = await testAgent(model, agent, { cases: replayCases(agent, sample.records, sample.source), suiteName: `${agent.name}: ${sample.records.length} real ${sample.kind} from ${sample.source}`, onProgress: (t) => setBusy(`Replaying ${t}`) });
      await record(out, model);
      outs.push(out);
    }
    setResult({ ...result, replay: { source: `${sample.records.length} real ${sample.kind} from ${sample.source}, read ${new Date(sample.at).toLocaleString()}`, outcomes: outs } });
    setBusy(null);
  };

  const undo = async () => {
    if (!result) return;
    setError('');
    try {
      await commit(invertOps(result.ops), `Undid: ${result.prompt.slice(0, 80)}`);
      setResult({ ...result, undone: true });
    } catch (e) {
      setError(`Couldn’t undo: ${(e as Error).message}. Something it changed may have been edited since; use History.`);
    }
  };

  const confirm = async () => {
    if (!result) return;
    const ids = addedIds(result.ops).filter((id) => nodeById(model, id) || model.edges.some((e) => e.id === id));
    const ops = verifyOps(model, ids, 'confirmed', actor);
    if (ops.length) await commit(ops, `Confirmed what was added from a prompt`).catch((e) => setError((e as Error).message));
    setResult({ ...result, confirmed: true });
  };

  const r = result?.reply;
  const added = result ? result.ops.filter((o) => !o.before && o.target === 'node').length : 0;
  const changed = result ? result.ops.filter((o) => o.before && o.after && o.target === 'node').length : 0;
  const removed = result ? result.ops.filter((o) => o.before && !o.after && o.target === 'node').length : 0;
  const readable = tools.filter((t) => toolById(t.provider)?.readable);

  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-12 z-30 flex justify-center px-4 sm:px-56">
      <div className="pointer-events-auto w-full max-w-2xl">
        {open && (busy || error || result) && (
          <div className="mb-2 max-h-[55vh] overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-lg p-3 text-[12.5px] text-slate-700">
            <div className="flex items-start gap-2">
              <div className="flex-1 min-w-0 space-y-2">
                {busy && (
                  <div className="inline-flex items-center gap-2 text-slate-500">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" /> {busy}
                  </div>
                )}
                {error && <div className="text-red-700">{error}</div>}
                {r && !busy && (
                  <>
                    <div className="text-[11px] text-slate-400">“{result!.prompt}”</div>
                    {r.question ? <div className="font-medium text-slate-900">{r.question}</div> : <Markdown text={r.reply} />}
                    {result!.ops.length > 0 && !result!.proposal && (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <span className="text-[11.5px] text-slate-500">
                          {[added && `${added} added`, changed && `${changed} changed`, removed && `${removed} removed`].filter(Boolean).join(', ') || 'Links updated'}
                          {result!.undone ? ' · undone' : result!.confirmed ? ' · confirmed' : ' · marked inferred until you confirm'}
                        </span>
                        {!result!.undone && !result!.confirmed && added > 0 && (
                          <button onClick={confirm} className="inline-flex items-center gap-1 h-7 px-2 rounded-md bg-indigo-600 text-white text-[11.5px] hover:bg-indigo-700">
                            <Check className="w-3.5 h-3.5" /> Looks right
                          </button>
                        )}
                        {!result!.undone && (
                          <button onClick={undo} className="inline-flex items-center gap-1 h-7 px-2 rounded-md border border-slate-200 text-[11.5px] hover:bg-slate-100">
                            <RotateCcw className="w-3.5 h-3.5" /> Undo
                          </button>
                        )}
                      </div>
                    )}
                    {r.tools?.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {r.tools
                          .filter((t) => toolById(t.provider))
                          .map((t) => (
                            <ConnectButton key={t.provider} store={store} provider={t.provider} companyName={companyName} connected={tools.some((c) => c.provider === t.provider)} />
                          ))}
                      </div>
                    )}
                    {result!.proposal && r.automation && <ProposalView result={result!} model={model} />}
                    {result!.proposal && !result!.undone && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        <button onClick={() => showOnMap({ view: 'process', workflowId: result!.proposal!.proposalId })} className="inline-flex items-center gap-1 h-7 px-2 rounded-md border border-slate-200 text-[11.5px] hover:bg-slate-100">
                          <MapIcon className="w-3.5 h-3.5" /> Show on map
                        </button>
                        {result!.proposal.agentIds.length > 0 && (
                          <button onClick={testNewAgents} className="inline-flex items-center gap-1 h-7 px-2 rounded-md border border-slate-200 text-[11.5px] hover:bg-slate-100">
                            <FlaskConical className="w-3.5 h-3.5" /> Test the new agent{result!.proposal.agentIds.length === 1 ? '' : 's'}
                          </button>
                        )}
                        {result!.proposal.agentIds.length > 0 &&
                          readable.map((c) => (
                            <button key={c.id} onClick={() => replay(c.id)} className="inline-flex items-center gap-1 h-7 px-2 rounded-md border border-slate-200 text-[11.5px] hover:bg-slate-100">
                              <Zap className="w-3.5 h-3.5" /> Replay on real {c.label} records
                            </button>
                          ))}
                        <button onClick={undo} className="inline-flex items-center gap-1 h-7 px-2 rounded-md border border-slate-200 text-[11.5px] hover:bg-slate-100">
                          <RotateCcw className="w-3.5 h-3.5" /> Discard proposal
                        </button>
                      </div>
                    )}
                    {result!.tests && <TestsView title="Agent tests (simulated cases)" outs={result!.tests} />}
                    {result!.replay && <TestsView title={`Replay: ${result!.replay.source}`} outs={result!.replay.outcomes} />}
                  </>
                )}
              </div>
              <button aria-label="Close" onClick={() => (setResult(null), setError(''))} className="p-1 text-slate-400 hover:text-slate-700">
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
          className="flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white shadow-lg p-1.5"
        >
          {canEdit && (
            <button type="button" onClick={onAddAction} title="Add an action: send emails, update a sheet, an AI agent…" className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-slate-200 text-[12px] text-slate-700 hover:bg-slate-100">
              <Plus className="w-3.5 h-3.5" /> Action
            </button>
          )}
          <AiSpark className="w-4 h-4 ml-1 text-indigo-500 shrink-0" />
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            onFocus={() => setOpen(true)}
            placeholder={canEdit ? `Ask or tell Corprax, e.g. “${EXAMPLES[(model.version ?? 0) % EXAMPLES.length]}”` : 'Ask about the map'}
            className="flex-1 min-w-0 h-8 bg-transparent text-[13px] text-slate-900 placeholder:text-slate-400 outline-none"
            aria-label="Ask or tell Corprax"
          />
          <button disabled={!text.trim() || !!busy} aria-label="Send" className="grid place-items-center w-8 h-8 rounded-lg bg-indigo-600 text-white disabled:opacity-40">
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <ArrowUp className="w-4 h-4" />}
          </button>
        </form>
      </div>
    </div>
  );
}

function ProposalView({ result, model }: { result: Result; model: CompanyModel }) {
  const a = result.reply.automation;
  const p = result.proposal!;
  return (
    <div className="space-y-2 pt-1">
      <ul className="space-y-1">
        {a.steps.map((s) => (
          <li key={s.stepId} className="flex gap-2">
            <span className={`shrink-0 h-5 px-1.5 rounded text-[10.5px] leading-5 border ${s.recommendation === 'keep-human' ? 'border-slate-200 text-slate-600' : s.recommendation === 'automation' ? 'border-sky-300 text-sky-800 bg-sky-50' : s.recommendation === 'remove' ? 'border-slate-300 text-slate-500 line-through' : 'border-violet-300 text-violet-800 bg-violet-50'}`}>
              {RECOMMENDATION_LABELS[s.recommendation]}
            </span>
            <span>
              <span className="font-medium text-slate-900">{nodeById(model, s.stepId)?.name ?? 'Step'}</span> <span className="text-slate-500">{s.why}</span>
            </span>
          </li>
        ))}
      </ul>
      <table className="w-full text-[11.5px]">
        <thead>
          <tr className="text-slate-500">
            <th className="text-left font-normal">Simulated, standard case</th>
            <th className="text-right font-normal">Now</th>
            <th className="text-right font-normal">Proposed</th>
          </tr>
        </thead>
        <tbody>
          {p.rows
            .filter((row) => row.metric !== 'System calls (sandboxed)')
            .map((row) => (
              <tr key={row.metric} className="border-t border-slate-100">
                <td>{row.metric}</td>
                <td className={`text-right ${row.better === 'a' ? 'text-emerald-700 font-medium' : ''}`}>{row.a}</td>
                <td className={`text-right ${row.better === 'b' ? 'text-emerald-700 font-medium' : ''}`}>{row.b}</td>
              </tr>
            ))}
        </tbody>
      </table>
      <p className="text-[11px] text-slate-500">
        Benefit: {a.benefit} · Cost: {a.cost} · Risk: {a.risk} · Uncertainty: {a.uncertainty}. Minutes are assumptions, not measurements. The live workflow is unchanged; new agents are drafts until an owner approves them.
        {p.skipped > 0 && ` ${p.skipped} recommendation${p.skipped === 1 ? '' : 's'} pointed at steps not in the workflow and were left out.`}
      </p>
    </div>
  );
}

function TestsView({ title, outs }: { title: string; outs: AgentTestOutcome[] }) {
  return (
    <div className="pt-1">
      <div className="text-[11.5px] font-medium text-slate-800">{title}</div>
      {outs.length === 0 && <div className="text-[11.5px] text-slate-500">No agents to test.</div>}
      {outs.map((o) => (
        <div key={o.run.id} className="mt-1 rounded border border-slate-200 p-2 text-[11.5px]">
          <div className="font-medium text-slate-900">{o.run.agentName}</div>
          {o.run.summary ? (
            <div className="text-slate-600">
              Overall {pct(o.run.summary.overall)} · completion {pct(o.run.summary.completion)} · policy {pct(o.run.summary.policy)} · security {pct(o.run.summary.security)} · {o.run.results.length} cases · {(o.run.summary.avgLatencyMs / 1000).toFixed(1)}s each · ${o.run.summary.costUsd.toFixed(3)}
            </div>
          ) : (
            <div className="text-amber-700">{o.run.message ?? 'Couldn’t run.'}</div>
          )}
          <ul className="mt-1 space-y-0.5 text-slate-600">
            {o.run.results.slice(0, 10).map((c, i) => (
              <li key={i}>
                {c.caseName}: <span className="text-slate-900">{c.result.outcome}</span>
                {c.violations.length > 0 && <span className="text-red-700"> · {c.violations.join('; ')}</span>}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}
