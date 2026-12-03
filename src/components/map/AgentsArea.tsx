// The Company Map's AI Agents area (user, 2026-12-03): simple and prompt-first, like Automations. Describe an agent
// and Corprax drafts it from how the company works; every agent the company has is listed as a card; examples are
// always on show, and the Examples pop-up has them all to try. Agents start as drafts: tested, then approved by an
// owner or administrator in the Agent Studio. Connecting someone else's agent sits at the bottom, folded away.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Bot, Check, ChevronRight, Loader2, Sparkles, X } from 'lucide-react';
import { CONNECTION_LABELS, nodeById, type CompanyModel, type CompanyNode, type MapView } from '../../lib/companyModel';
import { ADAPTERS } from '../../lib/agentAdapters';
import { askMap, replyToOps } from '../../lib/mapAgent';
import { applyOps, deleteNodeOps, type ChangeOp } from '../../lib/modelChanges';
import type { MapStore } from '../../lib/modelStore';
import { CONNECTION_COLOURS } from './mapTheme';
import { ghostBtn, primaryBtn } from './EntityForms';
import { ExampleStrip, ExamplesDialog, addAgentExample, addFlowExample, type Added, type ExamplesTab } from './ExamplesDialog';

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
  // A draft agent was just made: open it in the Agent Studio
  onMade: (id: string) => void;
  // A description from elsewhere (the home chat, an example's "Describe my own version"): typed in, ready to create
  preset?: { text: string; nonce: number; send?: boolean };
}

const brief = (text: string) =>
  [
    text.trim() ? `Create this AI agent on our map: ${text.trim()}` : 'Suggest one useful AI agent for us, based on how we already work, and create it on our map.',
    'Add one agent entity with a short clear name, and a description that says what it does, its limits and when it hands over to a person.',
    'Put it in the department it works for. Link it with access links to each system or Project manager board it reads or writes, and a reporting link to the person or role it hands over to. Use our existing departments, people, roles, systems and boards by their exact names wherever they fit; add something new only when nothing on our map fits.',
    'If it should do steps in one of our existing workflows, link it to those steps with task links. Don’t add new workflows.',
  ].join(' ');

const APPROVAL: Record<string, { label: string; cls: string }> = {
  draft: { label: 'Draft', cls: 'bg-slate-100 text-slate-600' },
  pending: { label: 'Waiting for approval', cls: 'bg-amber-50 text-amber-700' },
  approved: { label: 'Approved', cls: 'bg-emerald-50 text-emerald-700' },
  rejected: { label: 'Rejected', cls: 'bg-rose-50 text-rose-700' },
};

function AgentCard({ model, a, onStudio, onTest, showOnMap, onDelete, isNew }: { model: CompanyModel; a: CompanyNode; onStudio?: (id: string) => void; onTest?: (id: string) => void; showOnMap?: ShowOnMap; onDelete?: (a: CompanyNode) => Promise<void>; isNew?: boolean }) {
  const [confirm, setConfirm] = useState(false);
  const p = a.agent!;
  const ap = APPROVAL[p.approval?.state ?? 'draft'];
  const workflows = [...new Set(model.edges.filter((e) => e.kind === 'task' && e.source === a.id).map((e) => nodeById(model, e.target)?.workflowId).filter(Boolean) as string[])].map((w) => nodeById(model, w)?.name).filter(Boolean);
  return (
    <div className={`rounded-lg border bg-white p-3.5 ${isNew ? 'border-violet-300' : 'border-slate-200'}`}>
      <div className="flex items-center gap-2">
        <Bot className="w-4 h-4 shrink-0 text-violet-600" />
        <span className="text-[13.5px] font-semibold text-slate-900 truncate">{a.name}</span>
        <span className={`ml-auto shrink-0 rounded px-1.5 py-px text-[10.5px] font-medium ${ap.cls}`}>{ap.label}</span>
      </div>
      <p className="mt-1 text-[12px] leading-snug text-slate-600 line-clamp-2">{p.purpose || a.description}</p>
      <dl className="mt-2 space-y-0.5 text-[11.5px] text-slate-500">
        <div>
          <dt className="inline">Uses: </dt>
          <dd className="inline text-slate-700">{p.scopes.length ? p.scopes.map((s) => `${nodeById(model, s.systemId)?.name ?? 'a system'} (${s.access === 'write' ? 'changes' : 'reads'})`).join(', ') : 'nothing yet'}</dd>
        </div>
        <div>
          <dt className="inline">Hands over to: </dt>
          <dd className={`inline ${p.escalatesTo ? 'text-slate-700' : 'text-amber-700'}`}>{nodeById(model, p.escalatesTo)?.name ?? 'nobody yet'}</dd>
        </div>
        {workflows.length > 0 && (
          <div>
            <dt className="inline">In: </dt>
            <dd className="inline text-slate-700">{workflows.join(', ')}</dd>
          </div>
        )}
        <div>
          <dt className="inline">Runs on: </dt>
          <dd className="inline text-slate-700">
            {p.provider} · {CONNECTION_LABELS[p.connection]} · {p.evaluations.length ? `${p.evaluations.length} test run${p.evaluations.length === 1 ? '' : 's'}` : 'not tested'}
          </dd>
        </div>
      </dl>
      {(onStudio || onTest || showOnMap) && (
        <div className="mt-2.5 flex flex-wrap gap-3 text-[12px] font-medium">
          {onStudio && (
            <button className="text-slate-700 hover:text-slate-900 hover:underline" onClick={() => onStudio(a.id)}>
              Open
            </button>
          )}
          {onTest && (
            <button className="text-slate-700 hover:text-slate-900 hover:underline" onClick={() => onTest(a.id)}>
              Test
            </button>
          )}
          {showOnMap && (
            <button className="text-slate-700 hover:text-slate-900 hover:underline" onClick={() => showOnMap({ view: 'systems', focusId: a.id })}>
              Show on map
            </button>
          )}
          {onDelete && !confirm && (
            <button className="ml-auto text-slate-400 hover:text-rose-700 hover:underline" onClick={() => setConfirm(true)}>
              Delete
            </button>
          )}
        </div>
      )}
      {confirm && onDelete && (
        <div className="mt-2 rounded-md border border-rose-200 bg-rose-50 px-2.5 py-2 text-[12px] text-rose-900">
          Delete “{a.name}”? It’s removed from your map with its links; any steps it did go back to having nobody.
          <div className="mt-1.5 flex gap-2">
            <button className="h-7 px-2.5 rounded-md bg-rose-600 hover:bg-rose-700 font-semibold text-white" onClick={() => void onDelete(a)}>
              Delete
            </button>
            <button className="h-7 px-2.5 rounded-md border border-slate-200 bg-white text-slate-700" onClick={() => setConfirm(false)}>
              Keep it
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export function AgentsArea({ model, store, canEdit, demo, companyName, commit, showOnMap, onStudio, onTest, onLeaveDemo, onMade, preset }: Props) {
  const agents = useMemo(() => model.nodes.filter((n) => n.kind === 'agent' && n.agent), [model]);
  const canApply = canEdit && !demo;
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [question, setQuestion] = useState('');
  const [draft, setDraft] = useState<{ ops: ChangeOp[]; preview: CompanyModel; agents: CompanyNode[]; reply: string } | null>(null);
  const [done, setDone] = useState<Added | null>(null);
  const [examples, setExamples] = useState<{ tab: ExamplesTab; focusId?: string } | null>(null);
  const top = useRef<HTMLElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);

  const used = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (!preset || used.current === preset.nonce) return;
    used.current = preset.nonce;
    setText(preset.text);
    setExamples(null);
    top.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    if (preset.send) void create(preset.text);
    else box.current?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preset]);
  useEffect(() => {
    if (done || error) top.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [done, error]);

  const create = async (what = text) => {
    setBusy(true);
    setError('');
    setQuestion('');
    setDraft(null);
    setDone(null);
    try {
      const r = await askMap(brief(what), model, companyName);
      if ('error' in r) return setError(r.error);
      if (r.question) return setQuestion(r.question);
      const ops = replyToOps(model, r, store.actor);
      const preview = applyOps(model, ops);
      const added = new Set(ops.filter((o) => !o.before && o.after).map((o) => o.id));
      const made = preview.nodes.filter((n) => n.kind === 'agent' && n.agent && added.has(n.id));
      if (!made.length) return setError(r.reply || 'Corprax couldn’t make an agent from that. Say what it should do and which tools it uses.');
      setDraft({ ops, preview, agents: made, reply: r.reply });
    } finally {
      setBusy(false);
    }
  };
  const apply = async () => {
    if (!draft) return;
    try {
      await commit(draft.ops, `Added the agent${draft.agents.length === 1 ? '' : 's'} ${draft.agents.map((a) => `"${a.name}"`).join(', ')} (draft)`);
      setDone({ text: `Added ${draft.agents.map((a) => `“${a.name}”`).join(', ')} as a draft. Test it, then an owner or admin approves it.`, agentId: draft.agents[0].id });
      setDraft(null);
      setText('');
      onMade(draft.agents[0].id);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const demoNote = demo && (
    <p className="mt-2 text-[12px] text-amber-800">
      You’re looking at the demo company, which can’t be changed.{' '}
      <button className="underline underline-offset-2" onClick={onLeaveDemo}>
        Switch to your company
      </button>{' '}
      to add agents.
    </p>
  );

  return (
    <div className="space-y-8">
      <section ref={top} className="rounded-xl border border-slate-200 bg-white p-5 scroll-mt-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-[15px] font-semibold text-slate-900">Create an agent</h2>
            <p className="mt-1 max-w-2xl text-[12.5px] text-slate-500">An AI agent does one job for your team: say what it does and which tools it uses. It starts as a draft: you test it, then an owner or admin approves it.</p>
          </div>
          <button className={`${ghostBtn} inline-flex items-center gap-1.5`} onClick={() => setExamples({ tab: 'agents' })}>
            <Sparkles className="w-3.5 h-3.5" /> Agent library
          </button>
        </div>
        <form
          className="mt-3"
          onSubmit={(e) => {
            e.preventDefault();
            void create();
          }}
        >
          <textarea
            ref={box}
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={3}
            aria-label="Describe an agent"
            placeholder="e.g. Reads new support emails, tags them billing or technical, and opens a ticket in Zendesk. Anything unclear goes to the support lead."
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-[13.5px] text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-slate-400"
          />
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <button className={`${primaryBtn} inline-flex items-center gap-1.5`} disabled={busy || !canApply}>
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />} {busy ? 'Creating it…' : text.trim() ? 'Create' : 'Suggest one for us'}
            </button>
            {canApply && (
              <button type="button" className="text-[12px] text-slate-500 hover:text-slate-900 underline underline-offset-2" onClick={() => onStudio()}>
                or set one up by hand
              </button>
            )}
          </div>
        </form>
        {demoNote}
        {error && <p className="mt-3 text-[12.5px] text-rose-700">{error}</p>}
        {question && (
          <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-[13px] text-slate-800">
            <p>{question}</p>
            <p className="mt-1 text-[11.5px] text-slate-500">Add the answer to your description above and press Create again.</p>
          </div>
        )}
        {draft && (
          <div className="mt-4">
            {draft.reply && <p className="mb-2 text-[13px] text-slate-700">{draft.reply}</p>}
            <div className="grid gap-3 md:grid-cols-2">
              {draft.agents.map((a) => (
                <AgentCard key={a.id} model={draft.preview} a={a} isNew />
              ))}
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <button className={`${primaryBtn} inline-flex items-center gap-1.5`} onClick={() => void apply()}>
                <Check className="w-3.5 h-3.5" /> Add to my agents
              </button>
              <button className={`${ghostBtn} inline-flex items-center gap-1.5`} onClick={() => setDraft(null)}>
                <X className="w-3.5 h-3.5" /> Discard
              </button>
            </div>
          </div>
        )}
        {done && (
          <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-[13px] text-emerald-900">
            <Check className="w-4 h-4" /> {done.text}
            {done.agentId && (
              <span className="ml-auto inline-flex gap-3 text-[12.5px] font-medium">
                <button className="hover:underline" onClick={() => onTest(done.agentId!)}>
                  Test it
                </button>
                <button className="hover:underline" onClick={() => onStudio(done.agentId)}>
                  Open
                </button>
              </span>
            )}
          </div>
        )}
      </section>

      <section>
        <h2 className="text-[13px] font-semibold text-slate-800">
          {demo ? 'Demo company’s' : 'Your'} agents ({agents.length})
        </h2>
        {agents.length ? (
          <div className="mt-2 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {agents.map((a) => (
              <AgentCard
                key={a.id}
                model={model}
                a={a}
                onStudio={onStudio}
                onTest={onTest}
                showOnMap={showOnMap}
                onDelete={
                  canApply
                    ? async (x) => {
                        try {
                          await commit(deleteNodeOps(model, x.id), `Deleted the agent "${x.name}"`);
                          setDone({ text: `Deleted “${x.name}” and removed it from your map.` });
                        } catch (e) {
                          setError((e as Error).message);
                        }
                      }
                    : undefined
                }
                isNew={a.id === done?.agentId}
              />
            ))}
          </div>
        ) : (
          <p className="mt-2 rounded-lg border border-dashed border-slate-300 px-4 py-6 text-center text-[13px] text-slate-500">No agents yet. Describe one above, or start from the library below.</p>
        )}
      </section>

      <ExampleStrip tab="agents" onOpen={(tab, focusId) => setExamples({ tab, focusId })} />

      <details className="group rounded-lg border border-slate-200 bg-white">
        <summary className="flex items-center gap-1.5 cursor-pointer list-none px-4 py-3 text-[13px] font-semibold text-slate-800">
          <ChevronRight className="w-4 h-4 text-slate-400 transition-transform group-open:rotate-90" /> Connect an agent someone else runs
        </summary>
        <div className="px-4 pb-4 space-y-8">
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
      </section>
        </div>
      </details>

      {examples && (
        <ExamplesDialog
          model={model}
          onOpen={(kind, id) => (setExamples(null), kind === 'agent' ? onStudio(id) : showOnMap({ view: 'process', workflowId: id }))}
          tab={examples.tab}
          focusId={examples.focusId}
          canApply={canApply}
          demoNote={demoNote}
          onAddFlow={async (flow, who, schedule, fit) => {
            setDone(await addFlowExample(model, store, commit, flow, who, schedule, fit));
            setExamples(null);
          }}
          onAddAgent={async (ex, choice) => {
            const r = await addAgentExample(model, store, commit, ex, choice);
            setDone(r);
            setExamples(null);
            if (r.agentId) onMade(r.agentId);
          }}
          onChangeAgent={(t) => {
            setText(t);
            setExamples(null);
            box.current?.focus();
          }}
          onClose={() => setExamples(null)}
        />
      )}
    </div>
  );
}
