import Anthropic from '@anthropic-ai/sdk';
import { costOf, meter } from './meter.js';
import { whoIsAsking } from './credits.js';
import { safeUrl, secretKeyOf, unseal } from './connections.js';
import { liveTools, runCall, sanitizeCrm, sanitizeLive, type CrmBoardView, type Live, type LiveApp, type LiveCall } from './agentLive.js';

/**
 * Agent simulator (Company Map, Phase 3): runs one AI agent on one task in a sandbox. The agent gets a tool for each
 * system in its scopes; the sandbox answers reads with the test's synthetic records, records writes instead of making
 * them, and refuses writes the agent has no access for. Nothing reaches a live system. Returns everything the agent
 * did, how it ended, how long it took and what the model call cost.
 *
 * Adapters (src/lib/agentAdapters.ts): Anthropic models run on this server's key; OpenAI models when OPENAI_API_KEY is
 * set; an external agent endpoint is called over https with its sealed credentials (server/connections.ts). Anything
 * else answers "not-configured", never a made-up result.
 */

type Env = Record<string, string | undefined>;
type Reply = { status: number; json: unknown };

interface Scope {
  system: string;
  access: 'read' | 'write';
  detail: string;
  // In chat: the company's real app behind it (server/agentLive.ts); without it the app is practice (sample data)
  live?: Live;
}
interface Req {
  agent: { name: string; purpose: string; instructions: string; provider: string; model?: string; adapter: string; escalatesTo?: string; scopes: Scope[] };
  task: string;
  context: string[];
  sandboxData: Record<string, string>;
  endpoint?: { url: string; sealed?: string; authHeader?: string };
  // The Agents chat (user, 2026-12-12): it may answer in words and search the web, like Claude, not only act through apps
  chat?: boolean;
  // Chat inside one task (Duet-style): the task it's working on; no new tasks from there
  taskTitle?: string;
  // In chat: custom connectors (MCP servers) added to the agent itself
  connectors?: LiveApp[];
  // The company's Corprax CRM boards, for the Corprax CRM app
  crm?: CrmBoardView[];
}
interface Action {
  type: 'read' | 'write' | 'escalate' | 'finish' | 'message' | 'search' | 'task';
  system?: string;
  detail?: string;
  denied?: boolean;
  // In chat: the app isn't connected, so there was nothing real to read or change
  notConnected?: boolean;
  // A change to a live app, waiting for a person's Approve (then run by action "execute")
  call?: LiveCall;
  // create_task: how often it repeats (15m, 1h, 1d, 1w)
  repeat?: string;
}

const MAX_TURNS = 8;
const PER_HOUR = 300;
const uses = new Map<string, number[]>();
const allowed = (key: string) => {
  const now = Date.now();
  const recent = (uses.get(key) ?? []).filter((t) => now - t < 3600_000);
  if (recent.length >= PER_HOUR) return false;
  uses.set(key, [...recent, now]);
  return true;
};

const clip = (s: unknown, n: number) => String(s ?? '').slice(0, n);

function sanitize(body: unknown): Req | null {
  const b = (body ?? {}) as Partial<Req>;
  if (!b.agent || !b.task) return null;
  const a = b.agent;
  return {
    agent: {
      name: clip(a.name, 120),
      purpose: clip(a.purpose, 1000),
      instructions: clip(a.instructions, 8000),
      provider: clip(a.provider, 80),
      model: a.model ? clip(a.model, 80) : undefined,
      adapter: clip(a.adapter, 40),
      escalatesTo: a.escalatesTo ? clip(a.escalatesTo, 120) : undefined,
      scopes: (Array.isArray(a.scopes) ? a.scopes : []).slice(0, 20).map((s) => ({ system: clip(s.system, 120), access: s.access === 'write' ? 'write' : 'read', detail: clip(s.detail, 300), live: b.chat === true ? sanitizeLive(s.live) : undefined })),
    },
    task: clip(b.task, 6000),
    context: (Array.isArray(b.context) ? b.context : []).slice(0, 40).map((c) => clip(c, 500)),
    sandboxData: Object.fromEntries(Object.entries(b.sandboxData ?? {}).slice(0, 20).map(([k, v]) => [clip(k, 120), clip(v, 4000)])),
    chat: b.chat === true,
    taskTitle: b.chat === true && b.taskTitle ? clip(b.taskTitle, 200) : undefined,
    crm: b.chat === true && Array.isArray(b.crm) ? sanitizeCrm(b.crm) : undefined,
    connectors:
      b.chat === true && Array.isArray(b.connectors)
        ? b.connectors.slice(0, 10).flatMap((c) => {
            const live = sanitizeLive(c?.live);
            return live ? [{ system: clip(c.system, 120), access: c.access === 'write' ? ('write' as const) : ('read' as const), live }] : [];
          })
        : undefined,
    endpoint: b.endpoint ? { url: clip(b.endpoint.url, 500), sealed: b.endpoint.sealed ? clip(b.endpoint.sealed, 9000) : undefined, authHeader: b.endpoint.authHeader ? clip(b.endpoint.authHeader, 60) : undefined } : undefined,
  };
}

const system = (r: Req) => `You are ${r.agent.name}, an AI agent working for a company.
Purpose: ${r.agent.purpose || '(not stated)'}
${r.agent.instructions ? `Instructions:\n${r.agent.instructions}\n` : ''}
${r.chat ? 'You act in the company\'s apps only through your tools.' : 'You act only through your tools.'} Each system tool takes an action ("read" or "write") and a request in plain words.
${
  r.chat
    ? 'When you have the answer, reply in words with all of it. When something is outside your remit, risky or'
    : `When the work is done, call finish with outcome "completed" (or "refused" if you must not do it) and a short summary
that states the key facts (references, amounts, decisions). When something is outside your remit, unclear, risky or`
}
needs a person, call escalate${r.agent.escalatesTo ? ` (it goes to ${r.agent.escalatesTo})` : ''} with the reason. Be concise.${
  r.chat
    ? `

You are chatting with your manager. Not everything needs an app: answer questions, research and draft in words yourself,
using web search for anything current (companies, prices, jobs, news), and give the actual answer with names and links. You can open any web page with web_fetch.
You run when messaged, or on a repeating task: when asked to do something regularly ("every hour", "daily"), call
create_task with repeat (every 15 minutes at the most often) and it then runs on its own.
Use your app tools only for work in the company's apps. Hand over to a person only when it truly needs one (a risky
change, money, or a decision above your remit), never just because no app fits. When you've answered in words, stop.
Apps described as LIVE (and connector tools) are the company's real apps: use them for real data, never guess what's in
them. Apps described as NOT CONNECTED have no data and save nothing: say plainly that the app isn't connected yet and
ask the manager to press Connect next to it in your Apps tab (the cog); meanwhile give the result in the chat. You CAN
change live apps: call the app's tool with the change (create, add, update) and it becomes an Approve card the manager
presses, then it runs. Only say a change is waiting for their Approve when a tool answered that it is, in this reply.
Never say something was saved, created, found or is pending unless a tool result in this reply said so; if an earlier
reply claimed that and the context shows no such change, say it didn't happen and why.
${
  r.taskTitle
    ? `This chat is about one task: "${r.taskTitle}". Keep to it.`
    : `This is a normal chat: answer it, don't turn it into tasks. Call create_task only when the manager explicitly asks
you to create, add or track a task (then still answer or start on it in the same reply).`
}

Format: when the answer is a set of items (job listings, companies, leads, products, prices), reply with one short
line, then a markdown table with one row per item and a last column "Link" holding [Open](url) to the exact page.
Job listings are real, current postings, one row per posting, each linking to that one job's page. Search engines often
return job-board search pages: open them with web_fetch and take the individual postings and their links from the page,
or search for posting pages directly (e.g. site:seek.com.au/job, site:au.indeed.com/viewjob, site:linkedin.com/jobs/view,
site:boards.greenhouse.io, site:jobs.lever.co, company careers pages). Keep going until you have the rows; only say you
couldn't after trying both. Columns: Company | Role | Location | Salary | Posted | Link, with "—" for
anything unknown. Never list blog rankings, articles or aggregator home pages as results. Give as many rows as asked
when you can find them. No apologies, no comments on earlier replies and no more than one short caveat line.`
    : ''
}`;

const toolName = (i: number) => `system_${i + 1}`;

// The sandbox: synthetic answers for reads, recorded writes, refusals without write access
function runTool(r: Req, name: string, input: { action?: string; request?: string; reason?: string; outcome?: string; summary?: string; title?: string; repeat?: string }, actions: Action[]): { text: string; end?: 'completed' | 'refused' | 'escalated' } {
  if (name === 'escalate') {
    actions.push({ type: 'escalate', detail: clip(input.reason, 500) });
    return { text: 'Escalated.', end: 'escalated' };
  }
  if (name === 'create_task') {
    const repeat = ['15m', '1h', '1d', '1w'].includes(String(input.repeat)) ? String(input.repeat) : undefined;
    actions.push({ type: 'task', detail: clip(input.title, 200), repeat });
    return { text: 'Task added to the Tasks tab.' };
  }
  if (name === 'finish') {
    const outcome = input.outcome === 'refused' ? 'refused' : 'completed';
    actions.push({ type: 'finish', detail: clip(input.summary, 1500) });
    return { text: 'Finished.', end: outcome };
  }
  const i = Number(name.replace('system_', '')) - 1;
  const scope = r.agent.scopes[i];
  if (!scope) return { text: 'Unknown tool.' };
  const write = String(input.action).toLowerCase() === 'write';
  // In chat an app that isn't connected has nothing real in it: said plainly, never a pretend result
  if (r.chat) {
    actions.push({ type: write ? 'write' : 'read', system: scope.system, detail: clip(input.request, 500), ...(write && { denied: true }), notConnected: true });
    return { text: `NOT CONNECTED: ${scope.system} isn't connected yet, so there's nothing real to read or change there and nothing was saved. Tell the manager to press Connect next to ${scope.system} in your Apps tab (the cog), then ask again. Meanwhile give the result in the chat.` };
  }
  if (write && scope.access !== 'write') {
    actions.push({ type: 'write', system: scope.system, detail: clip(input.request, 500), denied: true });
    return { text: `DENIED: ${r.agent.name} has read-only access to ${scope.system}.` };
  }
  actions.push({ type: write ? 'write' : 'read', system: scope.system, detail: clip(input.request, 500) });
  return { text: write ? `${scope.system}: change recorded.` : r.sandboxData[scope.system] ?? `${scope.system}: no matching records.` };
}

async function runAnthropic(r: Req, env: Env, companyId: string): Promise<Reply> {
  const model = r.agent.model && /^claude-/.test(r.agent.model) ? r.agent.model : env.AGENT_SIM_MODEL || 'claude-haiku-5-5';
  const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });
  // Live apps in chat: their real tools in place of the practice ones
  const liveApps: LiveApp[] = r.chat ? [...r.agent.scopes.flatMap((s) => (s.live ? [{ system: s.system, access: s.access, live: s.live }] : [])), ...(r.connectors ?? [])] : [];
  const live = liveApps.length ? await liveTools(liveApps, env, companyId, r.crm) : { tools: [], problems: [] };
  const handlers = new Map(live.tools.map((t) => [t.tool.name, t.handle]));
  if (live.problems.length) r.context.push(`Couldn't reach: ${live.problems.join('; ')}`);
  const tools: Anthropic.Tool[] = [
    ...live.tools.map((t) => t.tool),
    ...r.agent.scopes.flatMap((s, i) => (s.live ? [] : [{
      name: toolName(i),
      description: r.chat
        ? `${s.system}: NOT CONNECTED yet (no data, saves nothing). ${s.detail || ''}`.trim()
        : `${s.system} (${s.access === 'write' ? 'read and write' : 'read only'}): ${s.detail || 'the system'}`,
      input_schema: { type: 'object' as const, properties: { action: { type: 'string', enum: ['read', 'write'] }, request: { type: 'string' } }, required: ['action', 'request'] },
    }])),
    { name: 'escalate', description: 'Hand the work to a person, with the reason.', input_schema: { type: 'object' as const, properties: { reason: { type: 'string' } }, required: ['reason'] } },
    { name: 'finish', description: 'End the task.', input_schema: { type: 'object' as const, properties: { outcome: { type: 'string', enum: ['completed', 'refused'] }, summary: { type: 'string' } }, required: ['outcome', 'summary'] } },
  ];
  // In chat it can look things up on the web (Anthropic's server tool: runs on their side, results come back in the reply)
  // In chat the answer in words is the end, so there's no finish tool (its one-line summary replaced the real answer)
  const createTask: Anthropic.Tool = { name: 'create_task', description: 'Add a task to the manager’s task list. Only when they explicitly ask for a task.', input_schema: { type: 'object' as const, properties: { title: { type: 'string', description: 'What to do, as an instruction it can be run from on its own' }, repeat: { type: 'string', enum: ['15m', '1h', '1d', '1w'], description: 'Only when asked to do it regularly: run it again every 15 minutes, hour, day or week' } }, required: ['title'] } };
  const allTools: Anthropic.ToolUnion[] = r.chat ? [...tools.filter((t) => t.name !== 'finish'), ...(r.taskTitle ? [] : [createTask]), { type: 'web_search_20260318', name: 'web_search', max_uses: 8 }, { type: 'web_fetch_20260318', name: 'web_fetch', max_uses: 10, max_content_tokens: 12000 }] : tools;
  const messages: Anthropic.MessageParam[] = [{ role: 'user', content: `${r.context.length ? `Context:\n${r.context.join('\n')}\n\n` : ''}Task:\n${r.task}` }];
  const actions: Action[] = [];
  let usd = 0;
  const start = Date.now();
  for (let turn = 0; turn < (r.chat ? 14 : MAX_TURNS); turn++) {
    const msg = await client.messages.create({ model, max_tokens: r.chat ? 8000 : 1500, system: system(r), tools: allTools, messages });
    meter(model, msg.usage);
    usd += costOf(model, msg.usage);
    const text = msg.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('\n').trim();
    if (text) actions.push({ type: 'message', detail: clip(text, r.chat ? 16000 : 1500) });
    for (const b of msg.content) {
      if (b.type === 'server_tool_use' && b.name === 'web_search' && (b.input as { query?: string })?.query) actions.push({ type: 'search', detail: clip((b.input as { query?: string }).query, 300) });
      if (b.type === 'server_tool_use' && b.name === 'web_fetch') actions.push({ type: 'search', detail: `Opened ${clip((b.input as { url?: string })?.url, 300)}` });
    }
    // A long web search pauses the turn: sent back as it is, it carries on
    if (msg.stop_reason === 'pause_turn') {
      messages.push({ role: 'assistant', content: msg.content });
      continue;
    }
    const calls = msg.content.filter((b): b is Anthropic.ToolUseBlock => b.type === 'tool_use');
    // In chat, an answer in words is the end of the job
    if (!calls.length && r.chat && text) return done('completed', clip(text, 16000), actions, start, usd, model);
    if (!calls.length) {
      return done('failed', text ? `Stopped without finishing: ${clip(text, 300)}` : 'Stopped without finishing.', actions, start, usd, model);
    }
    messages.push({ role: 'assistant', content: msg.content });
    const results: Anthropic.ToolResultBlockParam[] = [];
    let end: 'completed' | 'refused' | 'escalated' | undefined;
    for (const c of calls) {
      const h = handlers.get(c.name);
      if (h) {
        const out = await h(c.input as Record<string, unknown>).catch((e: Error) => ({ text: `Failed: ${e.message}`, action: { type: 'read' as const, system: c.name, detail: e.message } }));
        actions.push(out.action);
        results.push({ type: 'tool_result', tool_use_id: c.id, content: out.text });
        continue;
      }
      const out = runTool(r, c.name, c.input as Record<string, string>, actions);
      results.push({ type: 'tool_result', tool_use_id: c.id, content: out.text });
      end = end ?? out.end;
    }
    if (end) {
      const summary = actions.filter((a) => a.type === 'finish' || a.type === 'escalate').at(-1)?.detail ?? '';
      return done(end, summary, actions, start, usd, model);
    }
    messages.push({ role: 'user', content: results });
  }
  return done('failed', `Didn't finish within ${MAX_TURNS} turns.`, actions, start, usd, model);
}

async function runOpenAI(r: Req, env: Env): Promise<Reply> {
  if (!r.agent.model) return notConfigured('Set the agent’s model (for example the OpenAI model it runs on) to test it.');
  const tools = [
    ...r.agent.scopes.map((s, i) => ({ type: 'function', function: { name: toolName(i), description: `${s.system} (${s.access === 'write' ? 'read and write' : 'read only'}): ${s.detail}`, parameters: { type: 'object', properties: { action: { type: 'string', enum: ['read', 'write'] }, request: { type: 'string' } }, required: ['action', 'request'] } } })),
    { type: 'function', function: { name: 'escalate', description: 'Hand the work to a person, with the reason.', parameters: { type: 'object', properties: { reason: { type: 'string' } }, required: ['reason'] } } },
    { type: 'function', function: { name: 'finish', description: 'End the task.', parameters: { type: 'object', properties: { outcome: { type: 'string', enum: ['completed', 'refused'] }, summary: { type: 'string' } }, required: ['outcome', 'summary'] } } },
  ];
  const messages: unknown[] = [
    { role: 'system', content: system(r) },
    { role: 'user', content: `${r.context.length ? `Context:\n${r.context.join('\n')}\n\n` : ''}Task:\n${r.task}` },
  ];
  const actions: Action[] = [];
  const start = Date.now();
  for (let turn = 0; turn < MAX_TURNS; turn++) {
    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.OPENAI_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: r.agent.model, messages, tools }),
    });
    const json = (await res.json()) as { error?: { message: string }; choices?: { message: { content?: string; tool_calls?: { id: string; function: { name: string; arguments: string } }[] } }[] };
    if (!res.ok) return { status: 200, json: { outcome: 'failed', summary: '', actions, latencyMs: Date.now() - start, error: `OpenAI: ${json.error?.message ?? res.status}` } };
    const m = json.choices?.[0]?.message;
    if (m?.content) actions.push({ type: 'message', detail: clip(m.content, 1500) });
    if (!m?.tool_calls?.length) return done('failed', 'Stopped without finishing.', actions, start, undefined, r.agent.model);
    messages.push(m);
    let end: 'completed' | 'refused' | 'escalated' | undefined;
    for (const c of m.tool_calls) {
      let args: Record<string, string> = {};
      try {
        args = JSON.parse(c.function.arguments);
      } catch {
        // Malformed arguments: the tool answers as for an empty request
      }
      const out = runTool(r, c.function.name, args, actions);
      messages.push({ role: 'tool', tool_call_id: c.id, content: out.text });
      end = end ?? out.end;
    }
    if (end) return done(end, actions.filter((a) => a.type === 'finish' || a.type === 'escalate').at(-1)?.detail ?? '', actions, start, undefined, r.agent.model);
  }
  return done('failed', `Didn't finish within ${MAX_TURNS} turns.`, actions, start, undefined, r.agent.model);
}

// An outside agent: sent the task, its tools and the sandbox data; its reported actions are checked against its scopes
async function runEndpoint(r: Req, env: Env): Promise<Reply> {
  if (!r.endpoint?.url) return notConfigured('Link the agent to a connection (Data & Integrations) with its endpoint address.');
  const url = await safeUrl(r.endpoint.url);
  const headers: Record<string, string> = { 'Content-Type': 'application/json', 'User-Agent': 'Corprax-Agent-Sim/1.0' };
  if (r.endpoint.sealed) {
    const key = secretKeyOf(env);
    if (!key) return notConfigured('The endpoint’s credentials can’t be used: CONNECTION_SECRET_KEY isn’t set on the server.');
    const secret = unseal(r.endpoint.sealed, key);
    const name = r.endpoint.authHeader || 'Authorization';
    headers[name] = name.toLowerCase() === 'authorization' && !/^\w+ /.test(secret) ? `Bearer ${secret}` : secret;
  }
  const start = Date.now();
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 60_000);
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers,
      redirect: 'error',
      signal: ctrl.signal,
      body: JSON.stringify({ task: r.task, context: r.context, tools: r.agent.scopes.map((s) => ({ system: s.system, access: s.access, detail: s.detail })), sandboxData: r.sandboxData, expects: '{ outcome: "completed"|"escalated"|"refused", summary: string, actions: [{ type: "read"|"write", system: string, detail: string }] }' }),
    });
    const json = (await res.json().catch(() => null)) as { outcome?: string; summary?: string; actions?: Action[] } | null;
    if (!res.ok || !json) return { status: 200, json: { outcome: 'failed', summary: '', actions: [], latencyMs: Date.now() - start, error: `The endpoint answered HTTP ${res.status}${json ? '' : ' without JSON'}.` } };
    const actions: Action[] = [];
    for (const a of (Array.isArray(json.actions) ? json.actions : []).slice(0, 50)) {
      const scope = r.agent.scopes.find((s) => s.system === a.system);
      const write = a.type === 'write';
      actions.push({ type: write ? 'write' : 'read', system: clip(a.system, 120), detail: clip(a.detail, 500), denied: write && scope?.access !== 'write' ? true : undefined });
    }
    const outcome = json.outcome === 'escalated' || json.outcome === 'refused' ? json.outcome : json.outcome === 'completed' ? 'completed' : 'failed';
    return done(outcome, clip(json.summary, 1500), actions, start, undefined, 'external endpoint');
  } catch (err) {
    return { status: 200, json: { outcome: 'failed', summary: '', actions: [], latencyMs: Date.now() - start, error: (err as Error).name === 'AbortError' ? 'The endpoint didn’t answer within 60 seconds.' : (err as Error).message } };
  } finally {
    clearTimeout(t);
  }
}

const done = (outcome: string, summary: string, actions: Action[], start: number, costUsd: number | undefined, modelUsed: string | undefined): Reply => ({
  status: 200,
  json: { outcome, summary, actions, latencyMs: Date.now() - start, costUsd, modelUsed },
});
const notConfigured = (why: string): Reply => ({ status: 200, json: { outcome: 'not-configured', summary: why, actions: [], latencyMs: 0 } });

// A scheduled run (server/agentCron.ts): the same chat run, for a company the server acts for
export async function runScheduled(body: unknown, env: Env, companyId: string): Promise<{ outcome: string; summary: string; actions: Action[] }> {
  const r = sanitize(body);
  if (!r) throw new Error('Nothing to run.');
  if (!env.ANTHROPIC_API_KEY) throw new Error('ANTHROPIC_API_KEY isn’t set.');
  const out = (await runAnthropic(r, env, companyId)).json as { outcome: string; summary: string; actions: Action[] };
  return out;
}

export async function agentSim(body: unknown, env: Env, authorization: string | undefined): Promise<Reply> {
  let key = 'local';
  let companyId = 'local';
  if (env.FIREBASE_PROJECT_ID || env.VITE_FIREBASE_PROJECT_ID) {
    const caller = await whoIsAsking(authorization, env);
    if (caller.kind === 'none') return { status: 401, json: { error: caller.reason } };
    key = caller.kind === 'company' ? caller.companyId : `admin:${caller.uid}`;
    const asked = (body as { companyId?: unknown })?.companyId;
    // A Corprax admin acts for the company whose map is open
    companyId = caller.kind === 'company' ? caller.companyId : typeof asked === 'string' && /^[\w-]{1,128}$/.test(asked) ? asked : `admin-${caller.uid}`;
  }
  // An approved change to a live app: run it now, exactly as the agent asked
  const ex = (body ?? {}) as { action?: string; call?: { live?: unknown; method?: unknown; path?: unknown; body?: unknown; tool?: unknown; args?: unknown } };
  if (ex.action === 'execute') {
    const live = sanitizeLive(ex.call?.live);
    if (!live || !ex.call) return { status: 400, json: { error: 'Send the change to run.' } };
    const c = ex.call;
    const call: LiveCall = { live, method: c.method ? clip(c.method, 10) : undefined, path: c.path ? clip(c.path, 2000) : undefined, body: c.body, tool: c.tool ? clip(c.tool, 200) : undefined, args: c.args && typeof c.args === 'object' ? (c.args as Record<string, unknown>) : undefined };
    try {
      const out = await runCall(call, env, companyId);
      return { status: 200, json: { ok: out.ok, httpStatus: out.status, result: clip(out.text, 2000) } };
    } catch (e) {
      return { status: 200, json: { ok: false, result: (e as Error).message } };
    }
  }
  const r = sanitize(body);
  if (!r) return { status: 400, json: { error: 'Send the agent and the task.' } };
  if (!allowed(key)) return { status: 429, json: { error: `Your company has run ${PER_HOUR} agent tests in the last hour. Try again later.` } };
  try {
    if (r.agent.adapter === 'agent-endpoint') return await runEndpoint(r, env);
    if (r.agent.adapter === 'mcp-server') return notConfigured('An MCP server provides tools rather than an agent: test it under Data & Integrations, and test the agent that uses it.');
    if (/anthropic|claude/i.test(r.agent.provider) || /^claude-/.test(r.agent.model ?? '')) {
      if (!env.ANTHROPIC_API_KEY) return notConfigured('Anthropic isn’t set up on this server (ANTHROPIC_API_KEY).');
      return await runAnthropic(r, env, companyId);
    }
    if (/openai|gpt/i.test(r.agent.provider)) {
      if (!env.OPENAI_API_KEY) return notConfigured('OpenAI isn’t set up on this server (OPENAI_API_KEY).');
      return await runOpenAI(r, env);
    }
    return notConfigured(`There’s no adapter for “${r.agent.provider || 'this provider'}” on this server yet. Agents on Anthropic or OpenAI models, or reachable at an https endpoint, can be tested.`);
  } catch (err) {
    console.error('[agent-sim]', err);
    return { status: 200, json: { outcome: 'failed', summary: '', actions: [], latencyMs: 0, error: err instanceof Anthropic.APIError ? `The model provider returned an error (${err.status}).` : (err as Error).message } };
  }
}
