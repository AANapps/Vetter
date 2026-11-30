import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import { whoIsAsking } from './credits.js';

/**
 * Data & Integrations (Company Map, Phase 4): a company's connections to its own APIs, MCP servers and external agent
 * endpoints. Credentials are sealed here with AES-256-GCM under CONNECTION_SECRET_KEY (32 bytes, base64), which only
 * the server has; the company's records keep only the sealed text, so the browser never holds a usable secret.
 * Testing a connection really calls it (read-only: GET, MCP initialize + tools/list, or a ping), with a short timeout,
 * https only, and never to private or internal addresses. Direct database connections need a connector Corprax
 * doesn't run yet, and say so.
 */

type Env = Record<string, string | undefined>;
type Reply = { status: number; json: unknown };

export type ConnectionKind = 'rest-api' | 'mcp-server' | 'agent-endpoint' | 'database' | 'application';

export const secretKeyOf = (env: Env): Buffer | null => {
  const raw = env.CONNECTION_SECRET_KEY;
  if (!raw) return null;
  const key = Buffer.from(raw, 'base64');
  return key.length === 32 ? key : null;
};

export function seal(secret: string, key: Buffer): string {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', key, iv);
  const body = Buffer.concat([c.update(secret, 'utf8'), c.final()]);
  return `v1:${Buffer.concat([iv, c.getAuthTag(), body]).toString('base64')}`;
}

export function unseal(sealed: string, key: Buffer): string {
  if (!sealed.startsWith('v1:')) throw new Error('Unknown sealed format');
  const raw = Buffer.from(sealed.slice(3), 'base64');
  const d = createDecipheriv('aes-256-gcm', key, raw.subarray(0, 12));
  d.setAuthTag(raw.subarray(12, 28));
  return Buffer.concat([d.update(raw.subarray(28)), d.final()]).toString('utf8');
}

const PRIVATE_V4 = [
  [0x0a000000, 8],
  [0x7f000000, 8],
  [0xa9fe0000, 16],
  [0xac100000, 12],
  [0xc0a80000, 16],
  [0x64400000, 10],
  [0x00000000, 8],
] as const;
const v4Private = (ip: string) => {
  const n = ip.split('.').reduce((a, p) => (a << 8) + Number(p), 0) >>> 0;
  return PRIVATE_V4.some(([base, bits]) => n >>> (32 - bits) === base >>> (32 - bits));
};
const v6Private = (ip: string) => {
  const l = ip.toLowerCase();
  return l === '::1' || l === '::' || l.startsWith('fc') || l.startsWith('fd') || l.startsWith('fe80') || l.startsWith('::ffff:');
};

// Only public https addresses: no localhost, private networks or cloud metadata
export async function safeUrl(raw: string): Promise<URL> {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error('That isn’t a valid address.');
  }
  if (url.protocol !== 'https:') throw new Error('Connections must use https.');
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.internal')) throw new Error('Internal addresses are not allowed.');
  const addrs = isIP(host) ? [{ address: host, family: isIP(host) }] : await lookup(host, { all: true }).catch(() => []);
  if (!addrs.length) throw new Error('That address could not be found.');
  for (const a of addrs) if ((a.family === 4 && v4Private(a.address)) || (a.family === 6 && v6Private(a.address))) throw new Error('Private and internal network addresses are not allowed.');
  return url;
}

async function call(url: URL, init: RequestInit, ms = 8000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  try {
    const res = await fetch(url, { ...init, signal: ctrl.signal, redirect: 'error' });
    const text = (await res.text()).slice(0, 200_000);
    return { res, text };
  } finally {
    clearTimeout(t);
  }
}

// MCP over streamable HTTP answers as JSON or as server-sent events; this reads either
const rpcJson = (text: string) => {
  try {
    return JSON.parse(text);
  } catch {
    const line = text.split('\n').find((l) => l.startsWith('data:'));
    return line ? JSON.parse(line.slice(5)) : null;
  }
};

export interface TestRequest {
  kind: ConnectionKind;
  url: string;
  authHeader?: string;
  sealed?: string;
  openApiUrl?: string;
}

export async function testConnection(req: TestRequest, env: Env): Promise<{ state: 'connected' | 'failed' | 'not-supported'; detail: string; httpStatus?: number; schema?: string[] }> {
  if (req.kind === 'database' || req.kind === 'application')
    return {
      state: 'not-supported',
      detail:
        req.kind === 'database'
          ? 'Direct database connections need a connector service Corprax doesn’t run yet. Connect through an API in front of the database instead.'
          : 'Business apps connect through their API: add this one as a REST API or MCP server with its address and credentials.',
    };
  const url = await safeUrl(req.url);
  const headers: Record<string, string> = { 'User-Agent': 'Corprax-Connection-Test/1.0' };
  if (req.sealed) {
    const key = secretKeyOf(env);
    if (!key) return { state: 'failed', detail: 'Stored credentials can’t be used: CONNECTION_SECRET_KEY isn’t set on the server.' };
    const secret = unseal(req.sealed, key);
    const name = (req.authHeader || 'Authorization').replace(/[^A-Za-z0-9-]/g, '') || 'Authorization';
    headers[name] = name.toLowerCase() === 'authorization' && !/^\w+ /.test(secret) ? `Bearer ${secret}` : secret;
  }
  try {
    if (req.kind === 'rest-api') {
      const { res } = await call(url, { method: 'GET', headers });
      let schema: string[] | undefined;
      if (req.openApiUrl) {
        const spec = await call(await safeUrl(req.openApiUrl), { method: 'GET', headers });
        const paths = (JSON.parse(spec.text)?.paths ?? {}) as Record<string, Record<string, unknown>>;
        schema = Object.entries(paths).flatMap(([p, ops]) => Object.keys(ops).filter((m) => /^(get|post|put|patch|delete)$/i.test(m)).map((m) => `${m.toUpperCase()} ${p}`)).slice(0, 200);
      }
      const ok = res.status < 400;
      return { state: ok ? 'connected' : 'failed', httpStatus: res.status, detail: ok ? `Reached it (HTTP ${res.status}).` : res.status === 401 || res.status === 403 ? `Refused the credentials (HTTP ${res.status}).` : `Answered with HTTP ${res.status}.`, schema };
    }
    if (req.kind === 'mcp-server') {
      const h = { ...headers, 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' };
      const init = await call(url, { method: 'POST', headers: h, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'corprax', version: '1.0' } } }) });
      if (init.res.status >= 400) return { state: 'failed', httpStatus: init.res.status, detail: `The MCP server answered HTTP ${init.res.status}.` };
      const session = init.res.headers.get('mcp-session-id');
      const list = await call(url, { method: 'POST', headers: { ...h, ...(session && { 'Mcp-Session-Id': session }) }, body: JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} }) });
      const tools = (rpcJson(list.text)?.result?.tools ?? []) as { name: string; description?: string }[];
      return { state: 'connected', httpStatus: list.res.status, detail: `MCP server reached: ${tools.length} tool${tools.length === 1 ? '' : 's'}.`, schema: tools.map((t) => `${t.name}${t.description ? `: ${t.description.slice(0, 100)}` : ''}`).slice(0, 200) };
    }
    const { res } = await call(url, { method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify({ ping: true, from: 'corprax' }) });
    return { state: res.status < 400 ? 'connected' : 'failed', httpStatus: res.status, detail: res.status < 400 ? `The agent endpoint answered (HTTP ${res.status}).` : `The agent endpoint answered HTTP ${res.status}.` };
  } catch (err) {
    const msg = (err as Error).name === 'AbortError' ? 'It didn’t answer within 8 seconds.' : (err as Error).message;
    return { state: 'failed', detail: msg };
  }
}

export async function connections(body: unknown, env: Env, authorization: string | undefined): Promise<Reply> {
  const req = (body ?? {}) as { action?: string; secret?: string } & Partial<TestRequest>;
  if (env.FIREBASE_PROJECT_ID || env.VITE_FIREBASE_PROJECT_ID) {
    const caller = await whoIsAsking(authorization, env);
    if (caller.kind === 'none') return { status: 401, json: { error: caller.reason } };
  }
  if (req.action === 'status') return { status: 200, json: { secretStorage: !!secretKeyOf(env) } };
  if (req.action === 'seal') {
    const key = secretKeyOf(env);
    if (!key) return { status: 503, json: { error: 'not-configured', detail: 'Secret storage isn’t set up: the server needs CONNECTION_SECRET_KEY (32 random bytes, base64).' } };
    const secret = String(req.secret ?? '');
    if (!secret || secret.length > 4000) return { status: 400, json: { error: 'Give the credential (up to 4,000 characters).' } };
    return { status: 200, json: { sealed: seal(secret, key), hint: `…${secret.slice(-4)}` } };
  }
  if (req.action === 'test') {
    if (!req.kind || !req.url) return { status: 400, json: { error: 'Give the connection type and address.' } };
    try {
      return { status: 200, json: { ...(await testConnection(req as TestRequest, env)), at: new Date().toISOString() } };
    } catch (err) {
      return { status: 200, json: { state: 'failed', detail: (err as Error).message, at: new Date().toISOString() } };
    }
  }
  return { status: 400, json: { error: 'Unknown action.' } };
}
