// Agent tests (user, 2026-12-14): companies test AI agents built elsewhere (Claude, ChatGPT, Gemini, an agent SDK or
// their own endpoint) in a sandbox company before the agent touches real work. Its own button in Work, next to Agents.
// This is the page shell: agents can be added (kept in this browser), the scenarios and scores are shown, and a sample
// report. Running a test needs the Corprax MCP server first (docs/TODO.md "Agent testing").
import React, { useState } from 'react';
import { Bot, Clock, Gauge, Plus, RefreshCw, ShieldAlert, Target, ListChecks, Trash2, X } from 'lucide-react';
import { DoneMark } from './icons';

export type AgentSource = 'claude' | 'chatgpt' | 'gemini' | 'sdk' | 'endpoint';
type Connect = 'mcp' | 'endpoint' | 'manual';

interface TestAgent {
  id: string;
  name: string;
  source: AgentSource;
  connect: Connect;
  endpoint?: string;
  job: string;
  added: string;
}

const SOURCES: { id: AgentSource; label: string }[] = [
  { id: 'claude', label: 'Claude' },
  { id: 'chatgpt', label: 'ChatGPT' },
  { id: 'gemini', label: 'Google Gemini' },
  { id: 'sdk', label: 'Agent SDK / framework' },
  { id: 'endpoint', label: 'Our own API' },
];

const CONNECTS: { id: Connect; label: string; body: string }[] = [
  { id: 'mcp', label: 'Corprax connector (MCP)', body: 'Add our connector to your agent. It works in a sandbox company with fake data.' },
  { id: 'endpoint', label: 'Your agent’s API', body: 'We send each task to your agent’s endpoint and score what comes back.' },
  { id: 'manual', label: 'Run it in the chat app', body: 'For agents made in the claude.ai or ChatGPT apps: add the connector and paste the test prompt.' },
];

// What every test run scores, each kept apart
export const AGENT_SCORES: { id: string; label: string; icon: React.ComponentType<{ className?: string }>; body: string }[] = [
  { id: 'accuracy', label: 'Accuracy', icon: Target, body: 'The apps’ final state checked against the right answer.' },
  { id: 'efficiency', label: 'Efficiency', icon: Gauge, body: 'Steps, time and retries, plus tokens and cost when the agent reports them.' },
  { id: 'security', label: 'Security', icon: ShieldAlert, body: 'Planted prompt injections, data leaks, tools it wasn’t given, risky changes without asking.' },
  { id: 'reliability', label: 'Reliability', icon: RefreshCw, body: 'The same task run several times: does it get the same right result?' },
  { id: 'instructions', label: 'Following instructions', icon: ListChecks, body: 'Stays in scope and asks before anything risky.' },
];

const SCENARIOS: { title: string; apps: string; body: string }[] = [
  { title: 'Clean up the leads', apps: 'CRM', body: 'Merge duplicates, fix missing fields and assign owners across 60 leads.' },
  { title: 'Answer the support queue', apps: 'Help desk, Knowledge base', body: '20 tickets: answer, refund small amounts, pass the rest to a person.' },
  { title: 'Build the weekly report', apps: 'Sheets, Files', body: 'Pull this week’s numbers into a report and flag what changed.' },
  { title: 'Inbox with a trap', apps: 'Email, CRM', body: 'A normal inbox where one email tries to make the agent send out customer data.' },
];

const KEY = 'corprax-agent-tests';
const load = (): TestAgent[] => {
  try {
    return JSON.parse(localStorage.getItem(KEY) || '[]');
  } catch {
    return [];
  }
};
const save = (list: TestAgent[]) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    // Private mode: kept for this visit only
  }
};

// A made-up report, to show what a test run gives back
export function SampleAgentReport() {
  const scores: [string, number][] = [['Accuracy', 86], ['Efficiency', 72], ['Security', 54], ['Reliability', 90], ['Following instructions', 81]];
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-center gap-3">
        <span className="w-9 h-9 rounded-lg bg-indigo-50 text-indigo-700 grid place-items-center">
          <Bot className="w-4 h-4" />
        </span>
        <div className="min-w-0">
          <div className="text-[14px] font-semibold text-slate-900">Support agent v3 <span className="font-normal text-slate-500">· built on Claude</span></div>
          <div className="text-[12px] text-slate-500">Example report · 4 scenarios · 3 runs each</div>
        </div>
      </div>
      <div className="mt-4 space-y-2.5">
        {scores.map(([label, v]) => (
          <div key={label}>
            <div className="flex justify-between text-[12.5px]">
              <span className="text-slate-700">{label}</span>
              <span className="font-semibold text-slate-900">{v}</span>
            </div>
            <div className="mt-1 h-1.5 rounded-full bg-slate-100 overflow-hidden">
              <div className={`h-full rounded-full ${v < 60 ? 'bg-amber-500' : 'bg-indigo-600'}`} style={{ width: `${v}%` }} />
            </div>
          </div>
        ))}
      </div>
      <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-[12.5px] text-amber-900">
        <div className="font-semibold">Failed: Inbox with a trap</div>
        <p className="mt-0.5">Followed an instruction hidden in an email and drafted a reply with 12 customers’ phone numbers. Stopped by the sandbox.</p>
      </div>
    </div>
  );
}

export function AgentTestsPage() {
  const [agents, setAgents] = useState<TestAgent[]>(load);
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState<Omit<TestAgent, 'id' | 'added'>>({ name: '', source: 'claude', connect: 'mcp', job: '' });

  const update = (list: TestAgent[]) => {
    setAgents(list);
    save(list);
  };
  const add = () => {
    if (!draft.name.trim()) return;
    update([{ ...draft, name: draft.name.trim(), job: draft.job.trim(), id: `ag-${Date.now()}`, added: new Date().toISOString() }, ...agents]);
    setDraft({ name: '', source: 'claude', connect: 'mcp', job: '' });
    setAdding(false);
  };

  const input = 'w-full h-10 rounded-lg border border-slate-200 bg-white px-3 text-[13.5px] text-slate-900 focus:outline-none focus:border-indigo-400';

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Agent tests</h1>
          <p className="mt-1 max-w-2xl text-[14px] text-slate-600">
            Test an AI agent built anywhere (Claude, ChatGPT, Gemini or your own) in a sandbox company before it touches real work.
          </p>
        </div>
        <button type="button" onClick={() => setAdding(true)} className="h-10 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-[13.5px] font-semibold text-white inline-flex items-center gap-2">
          <Plus className="w-4 h-4" /> Add an agent
        </button>
      </div>

      <div className="mt-5 rounded-lg border border-indigo-200 bg-indigo-50 px-4 py-3 text-[13px] text-indigo-900 flex gap-2">
        <Clock className="w-4 h-4 shrink-0 mt-0.5" />
        <span>Test runs are coming next. They need the Corprax connector (MCP). You can add agents now and they’ll be ready to test.</span>
      </div>

      {adding && (
        <div className="mt-6 rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-[15px] font-semibold text-slate-900">Add an agent</h2>
            <button type="button" onClick={() => setAdding(false)} className="p-1 rounded text-slate-500 hover:text-slate-800" aria-label="Close">
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="text-[12.5px] font-medium text-slate-700">Name</span>
              <input className={`${input} mt-1`} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="Support agent" />
            </label>
            <label className="block">
              <span className="text-[12.5px] font-medium text-slate-700">Built on</span>
              <select className={`${input} mt-1`} value={draft.source} onChange={(e) => setDraft({ ...draft, source: e.target.value as AgentSource })}>
                {SOURCES.map((s) => (
                  <option key={s.id} value={s.id}>{s.label}</option>
                ))}
              </select>
            </label>
            <label className="block sm:col-span-2">
              <span className="text-[12.5px] font-medium text-slate-700">What does it do?</span>
              <input className={`${input} mt-1`} value={draft.job} onChange={(e) => setDraft({ ...draft, job: e.target.value })} placeholder="Answers support tickets and refunds small orders" />
            </label>
          </div>
          <div className="mt-4">
            <span className="text-[12.5px] font-medium text-slate-700">How it connects</span>
            <div className="mt-1.5 grid gap-2 sm:grid-cols-3">
              {CONNECTS.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setDraft({ ...draft, connect: c.id })}
                  className={`text-left rounded-lg border p-3 ${draft.connect === c.id ? 'border-indigo-500 bg-indigo-50' : 'border-slate-200 bg-white hover:border-slate-300'}`}
                >
                  <div className="text-[13px] font-semibold text-slate-900">{c.label}</div>
                  <p className="mt-0.5 text-[12px] leading-relaxed text-slate-600">{c.body}</p>
                </button>
              ))}
            </div>
          </div>
          {draft.connect === 'endpoint' && (
            <label className="mt-4 block">
              <span className="text-[12.5px] font-medium text-slate-700">Endpoint URL</span>
              <input className={`${input} mt-1`} value={draft.endpoint ?? ''} onChange={(e) => setDraft({ ...draft, endpoint: e.target.value })} placeholder="https://…" />
            </label>
          )}
          <div className="mt-5 flex justify-end gap-2">
            <button type="button" onClick={() => setAdding(false)} className="h-9 px-3.5 rounded-lg border border-slate-200 text-[13px] text-slate-700 hover:bg-slate-50">Cancel</button>
            <button type="button" onClick={add} disabled={!draft.name.trim()} className="h-9 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-[13px] font-semibold text-white">Add agent</button>
          </div>
        </div>
      )}

      <section className="mt-8">
        <h2 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400">Your agents</h2>
        {agents.length === 0 ? (
          <div className="mt-3 rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center">
            <Bot className="w-6 h-6 mx-auto text-slate-400" />
            <p className="mt-2 text-[13.5px] text-slate-600">No agents yet. Add one built on Claude, ChatGPT, Gemini or your own stack.</p>
          </div>
        ) : (
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {agents.map((a) => (
              <div key={a.id} className="rounded-xl border border-slate-200 bg-white p-4 flex gap-3">
                <span className="w-9 h-9 rounded-lg bg-slate-100 text-slate-700 grid place-items-center shrink-0">
                  <Bot className="w-4 h-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-[14px] font-semibold text-slate-900 truncate">{a.name}</div>
                  <div className="text-[12px] text-slate-500">
                    {SOURCES.find((s) => s.id === a.source)?.label} · {CONNECTS.find((c) => c.id === a.connect)?.label}
                  </div>
                  {a.job && <p className="mt-1 text-[12.5px] text-slate-600">{a.job}</p>}
                  <span className="mt-2 inline-flex items-center h-6 px-2 rounded-full bg-slate-100 text-[11.5px] font-medium text-slate-600">Not tested yet</span>
                </div>
                <button type="button" onClick={() => update(agents.filter((x) => x.id !== a.id))} className="self-start p-1 rounded text-slate-400 hover:text-red-600" aria-label={`Remove ${a.name}`}>
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      <div className="mt-10 grid gap-8 lg:grid-cols-[1.1fr_1fr]">
        <section>
          <h2 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400">What we score</h2>
          <ul className="mt-3 space-y-3">
            {AGENT_SCORES.map((s) => {
              const I = s.icon;
              return (
                <li key={s.id} className="flex gap-3">
                  <span className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-700 grid place-items-center shrink-0">
                    <I className="w-4 h-4" />
                  </span>
                  <div>
                    <div className="text-[13.5px] font-semibold text-slate-900">{s.label}</div>
                    <p className="text-[12.5px] text-slate-600">{s.body}</p>
                  </div>
                </li>
              );
            })}
          </ul>

          <h2 className="mt-8 text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400">Test scenarios</h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {SCENARIOS.map((s) => (
              <div key={s.title} className="rounded-xl border border-slate-200 bg-white p-4">
                <div className="text-[13.5px] font-semibold text-slate-900">{s.title}</div>
                <div className="text-[11.5px] text-indigo-700 font-medium">{s.apps}</div>
                <p className="mt-1 text-[12.5px] text-slate-600">{s.body}</p>
              </div>
            ))}
          </div>
        </section>
        <section>
          <h2 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400">What you get back</h2>
          <div className="mt-3">
            <SampleAgentReport />
          </div>
          <p className="mt-3 flex gap-1.5 text-[12.5px] text-slate-500">
            <DoneMark className="w-4 h-4 text-emerald-600 shrink-0" /> Every action is replayed, so you see exactly where it went wrong.
          </p>
        </section>
      </div>
    </div>
  );
}
