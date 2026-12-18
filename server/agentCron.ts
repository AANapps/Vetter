import { runScheduled } from './agentSim.js';
import { enforcePlanLimits } from './planLimits.js';
import { runCall, type Live, type LiveCall } from './agentLive.js';
import { dueIn, getDoc, listDocs, serverLogin, setDoc, whereEq } from './firestoreRest.js';
import type { CrmBoardView } from './agentLive.js';

/**
 * Repeating agent tasks (user, 2026-12-13: "every 15 min at most"). Called every few minutes by a scheduler with
 * CRON_SECRET (Vercel Cron sends it as a Bearer token). Finds tasks whose nextRun has come
 * (companies/{id}/agentTasks), claims each by moving nextRun on first, runs the agent on the task in chat mode, and
 * saves its reply into the task's chat (companies/{id}/agentMsgs) like any other.
 * Changes: new rows appended to the agent's own findings sheet run straight away (the user chose that for scheduled
 * runs); every other change waits as an Approve card, as in chat.
 * Runs as the server's own Firebase user (server/firestoreRest.ts). Not charged to the company yet: paywalls are off.
 */
type Env = Record<string, string | undefined>;
type Reply = { status: number; json: unknown };

export const EVERY: Record<string, number> = { '15m': 15, '1h': 60, '1d': 1440, '1w': 10080 };
const PER_RUN = 6;
const uid = () => Math.random().toString(36).slice(2, 10);

interface Task {
  id: string;
  agentId: string;
  title: string;
  at: string;
  done?: boolean;
  repeat?: string;
  nextRun?: string;
  lastRun?: string;
  lastResult?: string;
  createdBy?: string;
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
const sameApp = (a: string, b: string) => {
  const x = norm(a);
  const y = norm(b);
  return !!x && !!y && (x === y || x.includes(y) || y.includes(x) || x.replace(/s$/, '') === y.replace(/s$/, ''));
};
// As src/lib/agentLive.ts liveFor
function liveFor(systemId: string, name: string, tools: any[], conns: any[]): Live | undefined {
  if (/^corprax\b/i.test(name.trim())) return { kind: 'corprax', label: 'Corprax CRM' };
  const c = conns.find((c) => c.nodeId === systemId && c.status === 'connected' && (c.kind === 'mcp-server' || c.kind === 'rest-api'));
  if (c) return { kind: c.kind === 'mcp-server' ? 'mcp' : 'rest', url: c.url, sealed: c.sealed, authHeader: c.authHeader, label: c.name };
  const t = tools.find((t) => t.status === 'connected' && (t.nodeId === systemId || sameApp(t.label ?? '', name) || sameApp(t.provider ?? '', name)));
  if (t) return { kind: 'nango', provider: t.provider, connectionId: t.connectionId, label: t.label };
  return undefined;
}

// ---- The Corprax CRM on a scheduled run (as src/lib/agentLive.ts crmView, and add_item from src/lib/crmActions.ts) ----
const STATUS: Record<string, string> = { todo: 'Not started', working: 'Working on it', stuck: 'Stuck', done: 'Done' };
const STATUS_ID: Record<string, string> = { 'not started': 'todo', 'working on it': 'working', stuck: 'stuck', done: 'done' };
function crmViewOf(boards: any[], tasks: any[]): CrmBoardView[] {
  return boards.slice(0, 20).map((b) => {
    const cols: any[] = b.columns ?? [];
    const label = (colId: string, v: unknown) => cols.find((c) => c.id === colId)?.options?.find((o: any) => o.id === v)?.label ?? (Array.isArray(v) ? v.join(', ') : String(v ?? ''));
    return {
      name: b.name,
      kind: b.kind ?? 'project',
      groups: (b.groups ?? []).map((g: any) => g.name),
      columns: cols.map((c) => ({ title: c.title, type: c.type, ...(c.options && { options: c.options.map((o: any) => o.label) }) })),
      items: tasks
        .filter((t) => t.projectId === b.id)
        .slice(-150)
        .map((t) => ({ title: t.title, group: (b.groups ?? []).find((g: any) => g.id === t.groupId)?.name ?? '', status: STATUS[t.status] ?? t.status, values: Object.fromEntries(Object.entries(t.values ?? {}).map(([k, v]) => [cols.find((c) => c.id === k)?.title ?? k, String(label(k, v)).slice(0, 200)])) })),
    };
  });
}
// A new item, made on the server: new items are the one CRM change a scheduled run makes without asking
async function addCrmItem(env: Env, companyId: string, boards: any[], tasks: any[], a: any, by: string): Promise<string> {
  const lc = (x: unknown) => String(x ?? '').trim().toLowerCase();
  const b = boards.find((x) => lc(x.name) === lc(a.board));
  if (!b) return `No board called "${a.board}".`;
  const title = String(a.title ?? '').trim().slice(0, 300);
  if (!title) return 'No title.';
  if (tasks.some((t) => t.projectId === b.id && lc(t.title) === lc(title))) return `"${title}" is already on ${b.name}.`;
  const cols: any[] = b.columns ?? [];
  const values: Record<string, string> = {};
  for (const auto of b.automations ?? []) if (auto.when === 'created' && auto.then === 'setLabel' && auto.toColumnId && auto.toOptionId) values[auto.toColumnId] = auto.toOptionId;
  for (const v of Array.isArray(a.values) ? a.values : []) {
    const c = cols.find((x) => lc(x.title) === lc(v.column));
    if (!c) continue;
    if (c.options) {
      const o = c.options.find((x: any) => lc(x.label) === lc(v.value));
      if (o) values[c.id] = o.id;
    } else values[c.id] = String(v.value ?? '').slice(0, 1000);
  }
  const group = (b.groups ?? []).find((g: any) => lc(g.name) === lc(a.group)) ?? (b.groups ?? [])[0];
  const now = new Date().toISOString();
  const task = { id: `task-${Date.now().toString(36)}-${uid()}`, businessId: companyId, projectId: b.id, groupId: group?.id ?? '', title, status: STATUS_ID[lc(a.status)] ?? 'todo', ownerUids: [], values, log: [{ at: now, by, text: 'Added by an agent on a scheduled run' }], createdAt: now };
  await setDoc(env, `projectTasks/${task.id}`, task);
  tasks.push(task);
  return `Added "${title}" to ${b.name}.`;
}

const sheetIdOf = (url?: string) => url?.match(/\/spreadsheets\/d\/([\w-]{20,})/)?.[1];

async function runTask(env: Env, companyId: string, task: Task): Promise<string> {
  const root = `companies/${companyId}`;
  const agent = await getDoc<any>(env, `${root}/mapNodes/${task.agentId}`);
  if (!agent?.agent) {
    await setDoc(env, `${root}/agentTasks/${task.id}`, { ...task, repeat: undefined, nextRun: undefined, lastResult: 'Stopped: the agent was deleted.' });
    return 'agent gone';
  }
  const p = agent.agent;
  // Only approved agents are active: a draft's repeating tasks wait (checked again next time) until it's approved
  if (p.approval?.state !== 'approved') return 'Waiting: approve the agent to activate it.';
  if (!/anthropic|claude/i.test(p.provider ?? '') && !/^claude-/.test(p.model ?? '')) return 'not an Anthropic agent';
  const [tools, conns, msgs] = await Promise.all([listDocs<any>(env, `${root}/mapTools`), listDocs<any>(env, `${root}/mapConnections`), listDocs<any>(env, `${root}/agentMsgs`, 1000)]);
  const scopes = await Promise.all(
    (p.scopes ?? []).map(async (s: any) => {
      const sys = await getDoc<any>(env, `${root}/mapNodes/${s.systemId}`);
      const name = sys?.name ?? s.systemId;
      return { system: name, access: s.access, detail: s.detail ?? '', live: liveFor(s.systemId, name, tools, conns) };
    })
  );
  const connectors = conns
    .filter((c) => c.nodeId === task.agentId && c.kind === 'mcp-server' && c.status === 'connected')
    .map((c) => ({ system: c.name, access: c.access === 'read-write' ? 'write' : 'read', live: { kind: 'mcp', url: c.url, sealed: c.sealed, authHeader: c.authHeader, label: c.name } }));
  const usesCrm = scopes.some((s: any) => s.live?.kind === 'corprax');
  const [crmBoards, crmTasks] = usesCrm ? await Promise.all([whereEq<any>(env, 'projects', 'businessId', companyId), whereEq<any>(env, 'projectTasks', 'businessId', companyId)]) : [[], []];
  const sheet: string | undefined = agent.metadata?.FindingsSheet;
  const sheetId = sheetIdOf(sheet);
  const thread = msgs.filter((m) => m.agentId === task.agentId && m.taskId === task.id).sort((a, b) => String(a.at).localeCompare(String(b.at)));
  const context = [
    `This is a scheduled run of this task (repeats every ${task.repeat}${task.lastRun ? `; last run ${task.lastRun}` : ''}). Nobody is chatting: do the task now and report briefly what's new.`,
    ...(sheet ? [`Your findings sheet (Google Sheets, id ${sheetId}): ${sheet}. Read it first and append only findings not already there (same link or same item); if nothing is new, say so and add nothing.`] : []),
    ...thread.slice(-6).map((m) => `${m.from === 'you' ? 'Manager' : agent.name}: ${String(m.text ?? '').slice(0, 1500)}`),
  ];
  const result = await runScheduled(
    {
      agent: { name: agent.name, purpose: p.purpose ?? '', instructions: p.instructions ?? '', provider: p.provider ?? '', model: p.model, adapter: p.adapter ?? '', scopes },
      task: task.title,
      context,
      sandboxData: {},
      chat: true,
      taskTitle: task.title,
      connectors,
      ...(usesCrm && { crm: crmViewOf(crmBoards, crmTasks) }),
    },
    env,
    companyId
  );
  const steps = result.actions.filter((a) => ['read', 'write', 'escalate', 'search'].includes(a.type));
  const asks = [];
  for (const s of steps.filter((s) => s.type === 'write' && !s.denied)) {
    const call = s.call as LiveCall | undefined;
    const isAppend =
      !!call && !!sheetId && call.live.kind === 'nango' && call.live.provider === 'google-sheet' && call.method === 'POST' && (call.path ?? '').includes(`/v4/spreadsheets/${sheetId}/values/`) && (call.path ?? '').includes(':append');
    if (call?.live.kind === 'corprax') {
      // New items go straight in; anything else on the boards waits for Approve
      const actions = ((call.body as { actions?: any[] })?.actions ?? []) as any[];
      const adds = actions.filter((x) => x.op === 'add_item');
      const rest = actions.filter((x) => x.op !== 'add_item');
      if (adds.length) {
        const out: string[] = [];
        for (const x of adds) out.push(await addCrmItem(env, companyId, crmBoards, crmTasks, x, agent.name).catch((e: Error) => `Failed: ${e.message}`));
        asks.push({ id: uid(), system: s.system ?? 'Corprax CRM', detail: adds.map((x) => `add “${x.title}” to ${x.board}`).join('; ').slice(0, 500), state: 'approved', auto: true, result: out.join(' ').slice(0, 1500), failed: out.every((x) => x.startsWith('Failed')) });
      }
      if (rest.length) asks.push({ id: uid(), system: s.system ?? 'Corprax CRM', detail: rest.map((x) => `${x.op} ${x.board}`).join('; ').slice(0, 500), state: 'waiting', call: JSON.stringify({ live: call.live, body: { actions: rest } }) });
      continue;
    }
    if (isAppend) {
      const r = await runCall(call!, env, companyId).catch((e: Error) => ({ ok: false, text: e.message }));
      asks.push({ id: uid(), system: s.system ?? 'an app', detail: s.detail ?? '', state: 'approved', auto: true, call: JSON.stringify(call), result: r.text.slice(0, 1500), failed: !r.ok });
    } else asks.push({ id: uid(), system: s.system ?? 'an app', detail: s.detail ?? '', state: 'waiting', ...(call && { call: JSON.stringify(call) }) });
  }
  const said = result.actions.filter((a) => a.type === 'message').map((a) => a.detail).filter(Boolean).pop() ?? result.summary ?? 'Done.';
  const { uid: me } = await serverLogin(env);
  const id = uid();
  await setDoc(env, `${root}/agentMsgs/${id}`, {
    id,
    agentId: task.agentId,
    taskId: task.id,
    at: new Date().toISOString(),
    from: 'agent',
    text: said,
    steps: steps.map(({ call, ...rest }) => rest),
    outcome: result.outcome,
    asks,
    scheduled: true,
    createdBy: me,
  });
  return result.outcome;
}

export async function agentCron(env: Env, authorization: string | undefined): Promise<Reply> {
  if (!env.CRON_SECRET || authorization !== `Bearer ${env.CRON_SECRET}`) return { status: 401, json: { error: 'Not allowed.' } };
  const now = new Date();
  let due: { path: string; data: Record<string, unknown> }[];
  try {
    due = await dueIn(env, 'agentTasks', 'nextRun', now.toISOString(), PER_RUN);
  } catch (e) {
    return { status: 500, json: { error: (e as Error).message } };
  }
  const results = await Promise.all(
    due.map(async ({ path, data }) => {
      const companyId = path.split('/')[1];
      const task = data as unknown as Task;
      const every = EVERY[task.repeat ?? ''];
      try {
        if (!every || task.done) {
          await setDoc(env, path, { ...task, nextRun: undefined });
          return { task: task.id, skipped: true };
        }
        // Claimed first, so a slow run isn't started twice
        const claimed = { ...task, nextRun: new Date(now.getTime() + every * 60_000).toISOString(), lastRun: now.toISOString() };
        await setDoc(env, path, claimed);
        const outcome = await runTask(env, companyId, claimed);
        await setDoc(env, path, { ...claimed, lastResult: outcome });
        return { task: task.id, outcome };
      } catch (e) {
        console.error('[agent-cron]', path, e);
        await setDoc(env, path, { ...task, nextRun: new Date(now.getTime() + Math.max(every || 60, 60) * 60_000).toISOString(), lastResult: `Failed: ${(e as Error).message.slice(0, 300)}` }).catch(() => {});
        return { task: task.id, error: (e as Error).message };
      }
    })
  );
  // Plan limits, checked on the server every run (server/planLimits.ts)
  const limits = await enforcePlanLimits(env).catch((e) => ({ error: (e as Error).message }));
  return { status: 200, json: { ran: results.length, results, limits } };
}
