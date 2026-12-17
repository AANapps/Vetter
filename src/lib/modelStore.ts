/**
 * Where a company model lives. With accounts on, each company's model is in Firestore under companies/{id}:
 *   mapNodes/{id}, mapEdges/{id}   the entities (full documents, replaced whole on each change)
 *   mapMeta/model                  { version, lastChangeId, updatedAt, updatedBy }: every change bumps the version
 *   mapAudit/{changeId}            the change sets: who changed what, before and after (append-only)
 *   mapMeta/layout                 where people placed things on the map, per view
 *   mapRoles/{uid}                 each colleague's role on the map (the company owner is always 'owner')
 * firestore.rules enforces roles and per-entity permissions, and refuses any change saved without its audit entry.
 *
 * Without accounts (the local demo app) the same interface keeps a model in this browser. The demo company is
 * read-only.
 */
import { useEffect, useState } from 'react';
import { saveToStorage } from './safeStorage';
import { FieldPath, collection, deleteDoc, doc, limit, onSnapshot, orderBy, query, setDoc, where, writeBatch, type Unsubscribe } from 'firebase/firestore';
import { db } from './firebase';
import { fromFirestore, toFirestore } from './firestoreSafe';
import { NODE_KINDS, type CompanyEdge, type CompanyModel, type CompanyNode, type MapRole } from './companyModel';
import { applyOps, emptyModel, type ChangeSet } from './modelChanges';
import { DEMO_COMPANY } from '../data/demoCompany';

export type Positions = Record<string, { x: number; y: number }>;
// Keyed by view and grouping, e.g. "org:none"
export type SavedLayout = Record<string, Positions>;

export interface RoleEntry {
  uid: string;
  role: MapRole;
  name: string;
  email?: string;
}

export interface MapState {
  loading: boolean;
  error?: string;
  model: CompanyModel;
  // Newest first; only owners and administrators can read the log
  changes: ChangeSet[];
  layout: SavedLayout;
  role: MapRole;
  roles: RoleEntry[];
}

export type MapSource =
  | { kind: 'company'; companyId: string; companyName: string; uid: string; userName: string; ownerUid: string }
  | { kind: 'local'; userName: string }
  | { kind: 'demo' };

export interface MapStore {
  source: MapSource;
  readOnly: boolean;
  actor: { uid: string; name: string };
  subscribe(onChange: (s: MapState) => void): () => void;
  commit(change: ChangeSet): Promise<void>;
  saveLayout(key: string, positions: Positions): Promise<void>;
  setRole(entry: RoleEntry): Promise<void>;
  removeRole(uid: string): Promise<void>;
  // Work done on top of the map (Phases 3–4): scenarios, simulation runs, agent test suites, forecasts, reports and
  // connections. Each is a list of documents with an id; runs are never changed once saved
  watchCollection<T extends { id: string }>(c: MapCollection, onChange: (docs: T[]) => void): () => void;
  putDoc<T extends { id: string }>(c: MapCollection, doc: T): Promise<void>;
  removeDoc(c: MapCollection, id: string): Promise<void>;
}

export type MapCollection = 'mapScenarios' | 'mapRuns' | 'mapSuites' | 'mapForecasts' | 'mapReports' | 'mapConnections' | 'mapTools' | 'agentMsgs' | 'agentTasks';

// For the browser-only and demo stores: the same collections kept in memory (and, for the local map, in this browser)
function memoryCollections(persistKey?: string) {
  const data = new Map<MapCollection, Record<string, unknown>>();
  const listeners = new Map<MapCollection, Set<(docs: unknown[]) => void>>();
  const load = (c: MapCollection) => {
    if (data.has(c)) return data.get(c)!;
    let v: Record<string, unknown> = {};
    try {
      if (persistKey) v = JSON.parse(localStorage.getItem(`${persistKey}:${c}`) ?? '{}');
    } catch {
      v = {};
    }
    data.set(c, v);
    return v;
  };
  const emit = (c: MapCollection) => listeners.get(c)?.forEach((l) => l(Object.values(load(c))));
  const save = (c: MapCollection, v: Record<string, unknown>) => {
    data.set(c, v);
    try {
      if (persistKey) saveToStorage(`${persistKey}:${c}`, JSON.stringify(v));
    } catch {
      // Full or private: kept for this visit
    }
    emit(c);
  };
  return {
    watchCollection<T extends { id: string }>(c: MapCollection, onChange: (docs: T[]) => void) {
      const set = listeners.get(c) ?? new Set();
      set.add(onChange as (docs: unknown[]) => void);
      listeners.set(c, set);
      onChange(Object.values(load(c)) as T[]);
      return () => set.delete(onChange as (docs: unknown[]) => void);
    },
    async putDoc<T extends { id: string }>(c: MapCollection, d: T) {
      save(c, { ...load(c), [d.id]: d });
    },
    async removeDoc(c: MapCollection, id: string) {
      const next = { ...load(c) };
      delete next[id];
      save(c, next);
    },
  };
}

// Firestore takes at most 500 writes in one batch; the meta and audit documents take two
const MAX_OPS = 450;

// ---------------------------------------------------------------------------------------------------------------

function firestoreStore(src: Extract<MapSource, { kind: 'company' }>): MapStore {
  const base = ['companies', src.companyId] as const;
  const col = (name: string) => collection(db(), ...base, name);
  const ref = (name: string, id: string) => doc(db(), ...base, name, id);

  return {
    source: src,
    readOnly: false,
    actor: { uid: src.uid, name: src.userName },
    subscribe(onChange) {
      let role: MapRole | null = src.uid === src.ownerUid ? 'owner' : null;
      let nodes: CompanyNode[] = [];
      let edges: CompanyEdge[] = [];
      let version = 0;
      let updatedAt = new Date(0).toISOString();
      let changes: ChangeSet[] = [];
      let layout: SavedLayout = {};
      let roles: RoleEntry[] = [];
      let ready = { nodes: false, edges: false, meta: false };
      let error: string | undefined;
      let inner: Unsubscribe[] = [];

      const emit = () =>
        onChange({
          // A part that can't load (no access, no connection) ends the wait with the error, never an endless spinner
          loading: !error && (!role || !ready.nodes || !ready.edges || !ready.meta),
          error,
          // Links to items of a kind no longer used (board groups, 2026-12-03) are left out with them
          model: { id: src.companyId, name: src.companyName, demo: false, version, updatedAt, nodes, edges: edges.filter((e) => !e.source.startsWith('gp-') && !e.target.startsWith('gp-')) },
          changes,
          layout,
          role: role ?? 'employee',
          roles,
        });
      const fail = (what: string) => (err: Error) => {
        console.error(`[company map] ${what}`, err);
        error = err.message.includes('permission') ? `You don't have access to ${what}.` : `Couldn't load ${what}. Check your connection and refresh.`;
        emit();
      };

      // Everything that depends on the person's role, (re)started when it's known or changes
      const startForRole = (r: MapRole) => {
        inner.forEach((u) => u());
        ready = { nodes: false, edges: false, meta: false };
        const seeAll = r === 'owner' || r === 'admin';
        const visible = (name: string) => (seeAll ? col(name) : query(col(name), where('permissions.view', 'array-contains', r)));
        inner = [
          onSnapshot(visible('mapNodes'), (s) => ((nodes = s.docs.map((d) => fromFirestore(d.data()) as CompanyNode).filter((n) => n.kind in NODE_KINDS)), (ready.nodes = true), emit()), fail('the map')),
          onSnapshot(visible('mapEdges'), (s) => ((edges = s.docs.map((d) => fromFirestore(d.data()) as CompanyEdge)), (ready.edges = true), emit()), fail('the map')),
          onSnapshot(
            ref('mapMeta', 'model'),
            (s) => {
              version = (s.data()?.version as number) ?? 0;
              updatedAt = (s.data()?.updatedAt as string) ?? updatedAt;
              ready.meta = true;
              emit();
            },
            fail('the map')
          ),
          onSnapshot(ref('mapMeta', 'layout'), (s) => ((layout = (s.data()?.positions as SavedLayout) ?? {}), emit()), fail('the layout')),
          onSnapshot(col('mapRoles'), (s) => ((roles = s.docs.map((d) => ({ uid: d.id, ...d.data() }) as RoleEntry)), emit()), fail('roles')),
          ...(seeAll
            ? [onSnapshot(query(col('mapAudit'), orderBy('at', 'desc'), limit(300)), (s) => ((changes = s.docs.map((d) => fromFirestore(d.data()) as ChangeSet)), emit()), fail('the history'))]
            : []),
        ];
      };

      if (role) startForRole(role);
      const roleUnsub =
        role === 'owner'
          ? () => {}
          : onSnapshot(
              ref('mapRoles', src.uid),
              (s) => {
                const next = ((s.data()?.role as MapRole) ?? 'employee') as MapRole;
                if (next !== role) {
                  role = next;
                  startForRole(next);
                }
                emit();
              },
              fail('your role')
            );
      emit();
      return () => {
        roleUnsub();
        inner.forEach((u) => u());
      };
    },
    async commit(change) {
      if (change.ops.length > MAX_OPS) throw new Error(`That's ${change.ops.length} changes at once; save them in parts of up to ${MAX_OPS}.`);
      const batch = writeBatch(db());
      batch.set(ref('mapMeta', 'model'), { version: change.version, lastChangeId: change.id, updatedAt: change.at, updatedBy: change.actorUid });
      batch.set(ref('mapAudit', change.id), toFirestore(change));
      for (const op of change.ops) {
        const r = ref(op.target === 'node' ? 'mapNodes' : 'mapEdges', op.id);
        if (op.after) batch.set(r, toFirestore(op.after));
        else batch.delete(r);
      }
      try {
        await batch.commit();
      } catch (err) {
        const msg = String((err as Error).message);
        if (msg.includes('permission')) throw new Error("You don't have permission to make that change, or someone else changed the map at the same moment. Refresh and try again.");
        throw err;
      }
    },
    async saveLayout(key, positions) {
      // Replaces this view's positions whole (so a reset clears them) and leaves the other views alone
      await setDoc(ref('mapMeta', 'layout'), { positions: { [key]: positions } }, { mergeFields: [new FieldPath('positions', key)] });
    },
    async setRole(entry) {
      await setDoc(ref('mapRoles', entry.uid), { role: entry.role, name: entry.name, ...(entry.email && { email: entry.email }), setBy: src.uid, at: new Date().toISOString() });
    },
    async removeRole(uid) {
      await deleteDoc(ref('mapRoles', uid));
    },
    watchCollection<T extends { id: string }>(c: MapCollection, onChange: (docs: T[]) => void) {
      return onSnapshot(
        col(c),
        (snap) => onChange(snap.docs.map((d) => fromFirestore(d.data()) as T)),
        (err) => {
          console.error(`[company map] ${c}`, err);
          onChange([]);
        }
      );
    },
    async putDoc<T extends { id: string }>(c: MapCollection, d: T) {
      await setDoc(ref(c, d.id), toFirestore({ ...d, createdBy: (d as { createdBy?: string }).createdBy ?? src.uid }));
    },
    async removeDoc(c, id) {
      await deleteDoc(ref(c, id));
    },
  };
}

// ---------------------------------------------------------------------------------------------------------------

const LOCAL_KEY = 'corprax-map:local';
interface LocalData {
  model: CompanyModel;
  changes: ChangeSet[];
  layout: SavedLayout;
}

function localStore(userName: string): MapStore {
  const listeners = new Set<(s: MapState) => void>();
  const read = (): LocalData => {
    try {
      const raw = localStorage.getItem(LOCAL_KEY);
      if (raw) {
        const d = JSON.parse(raw) as LocalData;
        // Items of a kind no longer used (board groups, 2026-12-03) are dropped with their links
        const nodes = d.model.nodes.filter((n) => n.kind in NODE_KINDS);
        const ids = new Set(nodes.map((n) => n.id));
        return { ...d, model: { ...d.model, nodes, edges: d.model.edges.filter((e) => ids.has(e.source) && ids.has(e.target)) } };
      }
    } catch {
      // Unreadable: start again
    }
    return { model: emptyModel('local', 'Your company'), changes: [], layout: {} };
  };
  let data = read();
  const emit = () => listeners.forEach((l) => l({ loading: false, model: data.model, changes: data.changes, layout: data.layout, role: 'owner', roles: [] }));
  const write = (next: LocalData) => {
    data = next;
    try {
      saveToStorage(LOCAL_KEY, JSON.stringify(next));
    } catch {
      // Full or private: kept for this visit only
    }
    emit();
  };
  return {
    source: { kind: 'local', userName },
    readOnly: false,
    actor: { uid: 'local', name: userName },
    subscribe(onChange) {
      listeners.add(onChange);
      onChange({ loading: false, model: data.model, changes: data.changes, layout: data.layout, role: 'owner', roles: [] });
      return () => listeners.delete(onChange);
    },
    async commit(change) {
      if (change.version !== data.model.version + 1) throw new Error('The map changed in another tab. Refresh and try again.');
      const model = { ...applyOps(data.model, change.ops), version: change.version, updatedAt: change.at };
      write({ ...data, model, changes: [change, ...data.changes].slice(0, 300) });
    },
    async saveLayout(key, positions) {
      write({ ...data, layout: { ...data.layout, [key]: positions } });
    },
    async setRole() {
      throw new Error('Roles need company accounts.');
    },
    async removeRole() {
      throw new Error('Roles need company accounts.');
    },
    ...memoryCollections(LOCAL_KEY),
  };
}

function demoStore(): MapStore {
  return {
    source: { kind: 'demo' },
    readOnly: true,
    actor: { uid: 'demo', name: 'Demo' },
    subscribe(onChange) {
      onChange({ loading: false, model: DEMO_COMPANY, changes: [], layout: {}, role: 'owner', roles: [] });
      return () => {};
    },
    commit: async () => {
      throw new Error('The demo company is read-only.');
    },
    saveLayout: async () => {},
    setRole: async () => {
      throw new Error('The demo company is read-only.');
    },
    removeRole: async () => {
      throw new Error('The demo company is read-only.');
    },
    // Simulations, tests and forecasts can be tried on the demo: kept for this visit only
    ...demoCollections,
  };
}
const demoCollections = memoryCollections();

// The map kept in this browser is one store for the whole visit: leaving a Work tab and coming back (which remounts the
// page) finds it as it was, even when the browser's storage is full and saves only live in memory
let localOne: MapStore | null = null;
export function storeFor(source: MapSource): MapStore {
  if (source.kind === 'local') return (localOne ??= localStore(source.userName));
  return source.kind === 'company' ? firestoreStore(source) : demoStore();
}

export function useMapStore(store: MapStore): MapState {
  const [state, setState] = useState<MapState>({ loading: true, model: emptyModel('', ''), changes: [], layout: {}, role: 'employee', roles: [] });
  useEffect(() => store.subscribe(setState), [store]);
  return state;
}
