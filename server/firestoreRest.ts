/**
 * Firestore from the server without a service account (keys are blocked by the org policy): the server signs in as its
 * own Firebase user (VETTER_SERVER_EMAIL / VETTER_SERVER_PASSWORD, a user whose users/{uid} doc has role "admin") and
 * calls the Firestore REST API with that user's ID token, so the security rules apply to it like anyone else.
 * Used by scheduled agent runs (server/agentCron.ts).
 */
type Env = Record<string, string | undefined>;

const projectOf = (env: Env) => env.FIREBASE_PROJECT_ID || env.VITE_FIREBASE_PROJECT_ID || '';

let cached: { token: string; uid: string; until: number } | null = null;

export async function serverLogin(env: Env): Promise<{ token: string; uid: string }> {
  if (cached && cached.until > Date.now()) return cached;
  const key = env.VITE_FIREBASE_API_KEY || env.FIREBASE_API_KEY;
  if (!env.VETTER_SERVER_EMAIL || !env.VETTER_SERVER_PASSWORD || !key) throw new Error('The server login isn’t set up (VETTER_SERVER_EMAIL, VETTER_SERVER_PASSWORD, VITE_FIREBASE_API_KEY).');
  const res = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${encodeURIComponent(key)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: env.VETTER_SERVER_EMAIL, password: env.VETTER_SERVER_PASSWORD, returnSecureToken: true }),
  });
  const j = (await res.json()) as { idToken?: string; localId?: string; expiresIn?: string; error?: { message?: string } };
  if (!res.ok || !j.idToken) throw new Error(`Server login failed: ${j.error?.message ?? res.status}`);
  cached = { token: j.idToken, uid: j.localId ?? '', until: Date.now() + (Number(j.expiresIn ?? 3600) - 300) * 1000 };
  return cached;
}

// ---- Values in and out of Firestore's REST shape ----
type FsValue = Record<string, unknown>;
export function toValue(v: unknown): FsValue {
  if (v === null || v === undefined) return { nullValue: null };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  if (typeof v === 'string') return { stringValue: v };
  // An array inside an array is kept as { $nested: "<JSON>" }, as the browser does (src/lib/firestoreSafe.ts)
  if (Array.isArray(v)) return { arrayValue: { values: v.map((x) => (Array.isArray(x) ? { mapValue: { fields: { $nested: { stringValue: JSON.stringify(x) } } } } : toValue(x))) } };
  return { mapValue: { fields: Object.fromEntries(Object.entries(v as Record<string, unknown>).filter(([, x]) => x !== undefined).map(([k, x]) => [k, toValue(x)])) } };
}
export function fromValue(v: any): unknown {
  if (!v || typeof v !== 'object') return undefined;
  if ('stringValue' in v) return v.stringValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return v.doubleValue;
  if ('booleanValue' in v) return v.booleanValue;
  if ('nullValue' in v) return null;
  if ('timestampValue' in v) return v.timestampValue;
  if ('arrayValue' in v)
    return (v.arrayValue.values ?? []).map((x: any) => {
      const f = x?.mapValue?.fields;
      if (f && Object.keys(f).length === 1 && typeof f.$nested?.stringValue === 'string') {
        try {
          return JSON.parse(f.$nested.stringValue);
        } catch {
          return [];
        }
      }
      return fromValue(x);
    });
  if ('mapValue' in v) return fromFields(v.mapValue.fields ?? {});
  return undefined;
}
export const fromFields = (f: Record<string, unknown>) => Object.fromEntries(Object.entries(f).map(([k, x]) => [k, fromValue(x)]));

const base = (env: Env) => `https://firestore.googleapis.com/v1/projects/${projectOf(env)}/databases/(default)/documents`;

async function call(env: Env, url: string, init: RequestInit = {}) {
  const { token } = await serverLogin(env);
  const res = await fetch(url, { ...init, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', ...(init.headers as Record<string, string>) } });
  const json = (await res.json().catch(() => ({}))) as any;
  return { ok: res.ok, status: res.status, json };
}

export async function getDoc<T = Record<string, unknown>>(env: Env, path: string): Promise<T | null> {
  const r = await call(env, `${base(env)}/${path}`);
  return r.ok ? (fromFields(r.json.fields ?? {}) as T) : null;
}

export async function listDocs<T = Record<string, unknown>>(env: Env, path: string, max = 300): Promise<T[]> {
  const out: T[] = [];
  let page = '';
  do {
    const r = await call(env, `${base(env)}/${path}?pageSize=100${page ? `&pageToken=${encodeURIComponent(page)}` : ''}`);
    if (!r.ok) break;
    for (const d of r.json.documents ?? []) out.push(fromFields(d.fields ?? {}) as T);
    page = r.json.nextPageToken ?? '';
  } while (page && out.length < max);
  return out;
}

export async function setDoc(env: Env, path: string, data: Record<string, unknown>): Promise<void> {
  const r = await call(env, `${base(env)}/${path}`, { method: 'PATCH', body: JSON.stringify({ fields: (toValue(data) as any).mapValue.fields }) });
  if (!r.ok) throw new Error(`Couldn’t save ${path}: ${r.json?.error?.message ?? r.status}`);
}

// Every document in a collection group whose string field is at or before a value (e.g. tasks due by now)
export async function dueIn(env: Env, group: string, field: string, upTo: string, limit = 20): Promise<{ path: string; data: Record<string, unknown> }[]> {
  const r = await call(env, `${base(env)}:runQuery`, {
    method: 'POST',
    body: JSON.stringify({ structuredQuery: { from: [{ collectionId: group, allDescendants: true }], where: { fieldFilter: { field: { fieldPath: field }, op: 'LESS_THAN_OR_EQUAL', value: { stringValue: upTo } } }, limit } }),
  });
  if (!r.ok) throw new Error(`Couldn’t look for due ${group}: ${r.json?.[0]?.error?.message ?? r.json?.error?.message ?? r.status}`);
  return (Array.isArray(r.json) ? r.json : []).filter((x: any) => x.document).map((x: any) => ({ path: String(x.document.name).split('/documents/')[1], data: fromFields(x.document.fields ?? {}) }));
}

// Every document in a top-level collection with a field equal to a value (e.g. a company's boards)
// (or, with group, in every collection of that name, e.g. each job's invitations)
export async function whereEq<T = Record<string, unknown>>(env: Env, coll: string, field: string, value: string, limit = 2000, group = false): Promise<T[]> {
  const r = await call(env, `${base(env)}:runQuery`, {
    method: 'POST',
    body: JSON.stringify({ structuredQuery: { from: [{ collectionId: coll, ...(group && { allDescendants: true }) }], where: { fieldFilter: { field: { fieldPath: field }, op: 'EQUAL', value: { stringValue: value } } }, limit } }),
  });
  if (!r.ok) throw new Error(`Couldn’t read ${coll}: ${r.json?.[0]?.error?.message ?? r.json?.error?.message ?? r.status}`);
  return (Array.isArray(r.json) ? r.json : []).filter((x: any) => x.document).map((x: any) => fromFields(x.document.fields ?? {}) as T);
}

// Some fields of a document that already exists changed in one write, the rest left alone; false when there's no such
// document. Field names may be paths ('seen.openedAt'); add: numbers to count up
export async function patchDoc(env: Env, path: string, set: Record<string, string>, add: Record<string, number> = {}): Promise<boolean> {
  const fields: Record<string, unknown> = {};
  for (const [field, value] of Object.entries(set)) {
    const names = field.split('.');
    const last = names.pop()!;
    let at = fields;
    for (const n of names) at = (at[n] ??= {}) as Record<string, unknown>;
    at[last] = value;
  }
  const name = `${base(env)}/${path}`.split('/v1/')[1];
  const r = await call(env, `${base(env)}:commit`, {
    method: 'POST',
    body: JSON.stringify({
      writes: [
        {
          update: { name, fields: (toValue(fields) as any).mapValue.fields },
          updateMask: { fieldPaths: Object.keys(set) },
          updateTransforms: Object.entries(add).map(([fieldPath, n]) => ({ fieldPath, increment: toValue(n) })),
          currentDocument: { exists: true },
        },
      ],
    }),
  });
  if (r.ok) return true;
  if (r.status === 404 || r.json?.error?.status === 'FAILED_PRECONDITION') return false;
  throw new Error(`Couldn’t update ${path}: ${r.json?.error?.message ?? r.status}`);
}
