import { runScheduled } from './agentSim.js';
import { runCall, type Live, type LiveCall } from './agentLive.js';
import { dueIn, getDoc, listDocs, serverLogin, setDoc } from './firestoreRest.js';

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
  const c = conns.find((c) => c.nodeId === systemId && c.status === 'connected' && (c.kind === 'mcp-server' || c.kind === 'rest-api'));
  if (c) return { kind: c.kind === 'mcp-server' ? 'mcp' : 'rest', url: c.url, sealed: c.sealed, authHeader: c.authHeader, label: c.name };
  const t = tools.find((t) => t.status === 'connected' && (t.nodeId === systemId || sameApp(t.label ?? '', name) || sameApp(t.provider ?? '', name)));
  if (t) return { kind: 'nango', provider: t.provider, connectionId: t.connectionId, label: t.label };
  return undefined;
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
  return { status: 200, json: { ran: results.length, results } };
}
