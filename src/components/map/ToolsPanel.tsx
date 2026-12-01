// One-click connections to the company's tools (src/lib/connectors.ts): Connect, Disconnect, and the access log.
import React, { useEffect, useState } from 'react';
import { Check, Loader2, Plug, Unplug } from 'lucide-react';
import type { MapStore } from '../../lib/modelStore';
import { EXPIRY_DAYS, TOOLS, connectTool, connectorsReady, disconnectTool, isStale, toolById, withLog, type ToolConnection } from '../../lib/connectors';
import { useCollection } from './SimulationsArea';
import { ghostBtn } from './EntityForms';

export function useTools(store: MapStore) {
  const all = useCollection<ToolConnection>(store, 'mapTools');
  return all.filter((t) => t.status === 'connected');
}

let readyCache: Promise<boolean> | null = null;
export function useConnectorsReady() {
  const [ready, setReady] = useState<boolean | null>(null);
  useEffect(() => {
    readyCache ??= connectorsReady();
    readyCache.then(setReady);
  }, []);
  return ready;
}

// Connects one tool and saves the connection; returns an error message or null
export async function connectAndSave(store: MapStore, provider: string, companyName: string): Promise<string | null> {
  const tool = toolById(provider);
  if (!tool) return 'Corprax can’t connect that tool yet.';
  if (tool.held) return `${tool.label}: ${tool.held}.`;
  const r = await connectTool(provider, companyName);
  if (!r) return null;
  if ('error' in r) return r.error;
  const at = new Date().toISOString();
  const c: ToolConnection = { id: `${provider}-${r.connectionId}`.slice(0, 120), provider, connectionId: r.connectionId, label: tool.label, status: 'connected', access: 'read-only', connectedAt: at, connectedBy: store.actor.name, lastUsed: at, log: [] };
  await store.putDoc('mapTools', withLog(c, store.actor.name, 'Connected (read-only)'));
  return null;
}

export function ConnectButton({ store, provider, companyName, connected }: { store: MapStore; provider: string; companyName: string; connected: boolean }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const tool = toolById(provider);
  if (connected)
    return (
      <span className="inline-flex items-center gap-1 h-7 px-2 rounded-md border border-emerald-300 bg-emerald-50 text-[11.5px] text-emerald-800">
        <Check className="w-3.5 h-3.5" /> {tool?.label ?? provider} connected
      </span>
    );
  return (
    <span className="inline-flex flex-col">
      <button
        className="inline-flex items-center gap-1 h-7 px-2 rounded-md border border-slate-300 bg-white text-[11.5px] text-slate-800 hover:bg-slate-100 disabled:opacity-50"
        disabled={busy || store.readOnly || !!tool?.held}
        title={tool?.held}
        onClick={async () => {
          setBusy(true);
          setError((await connectAndSave(store, provider, companyName)) ?? '');
          setBusy(false);
        }}
      >
        {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plug className="w-3.5 h-3.5" />} Connect {tool?.label ?? provider}
      </button>
      {error && <span className="mt-0.5 text-[11px] text-red-700 max-w-[16rem]">{error}</span>}
    </span>
  );
}

export function ToolsPanel({ store, companyName }: { store: MapStore; companyName: string }) {
  const all = useCollection<ToolConnection>(store, 'mapTools');
  const ready = useConnectorsReady();
  const [open, setOpen] = useState<string | null>(null);
  const [error, setError] = useState('');

  // Connections nobody has used for 90 days are disconnected (on the next visit by someone who can edit the map)
  useEffect(() => {
    if (store.readOnly) return;
    for (const c of all.filter((x) => isStale(x))) {
      disconnectTool(c).then((err) => {
        if (!err) store.putDoc('mapTools', withLog({ ...c, status: 'disconnected' }, 'Corprax', `Disconnected: unused for ${EXPIRY_DAYS} days`));
      });
    }
  }, [all, store]);

  const connected = all.filter((c) => c.status === 'connected');
  const disconnect = async (c: ToolConnection) => {
    setError('');
    const err = await disconnectTool(c);
    if (err) return setError(err);
    await store.putDoc('mapTools', withLog({ ...c, status: 'disconnected' }, store.actor.name, 'Disconnected: access token deleted'));
  };

  return (
    <section className="space-y-4">
      <div>
        <h2 className="text-[14px] font-semibold text-slate-900">Your tools</h2>
        <p className="mt-1 text-[12.5px] text-slate-500 max-w-2xl">
          Connect in one click: you sign in to the tool and Corprax gets read-only access. Corprax never sees your password, writes nothing to the tool, and only reads a few recent records when you replay real cases. Disconnect any time
          here, or remove Corprax in the tool’s own settings. Unused connections are disconnected after {EXPIRY_DAYS} days.
        </p>
        {ready === false && <p className="mt-2 text-[12px] text-amber-700">One-click connections aren’t switched on for this site yet (the connector service key isn’t set).</p>}
        {error && <p className="mt-2 text-[12px] text-red-700">{error}</p>}
      </div>

      {connected.length > 0 && (
        <ul className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
          {connected.map((c) => (
            <li key={c.id} className="px-3 py-2.5">
              <div className="flex items-center gap-3">
                <Check className="w-4 h-4 text-emerald-600" />
                <div className="flex-1 min-w-0">
                  <div className="text-[13px] font-medium text-slate-900">{c.label}</div>
                  <div className="text-[11.5px] text-slate-500">
                    Read-only · connected by {c.connectedBy} on {new Date(c.connectedAt).toLocaleDateString()} · last used {new Date(c.lastUsed).toLocaleDateString()}
                  </div>
                </div>
                <button className={ghostBtn} onClick={() => setOpen(open === c.id ? null : c.id)}>
                  Access log
                </button>
                {!store.readOnly && (
                  <button className={`${ghostBtn} inline-flex items-center gap-1`} onClick={() => disconnect(c)}>
                    <Unplug className="w-3.5 h-3.5" /> Disconnect
                  </button>
                )}
              </div>
              {open === c.id && (
                <ol className="mt-2 ml-7 space-y-0.5 text-[11.5px] text-slate-600">
                  {c.log.map((l, i) => (
                    <li key={i}>
                      {new Date(l.at).toLocaleString()} · {l.by}: {l.event}
                    </li>
                  ))}
                </ol>
              )}
            </li>
          ))}
        </ul>
      )}

      <div className="flex flex-wrap gap-2">
        {TOOLS.filter((t) => !connected.some((c) => c.provider === t.id)).map((t) => (
          <ConnectButton key={t.id} store={store} provider={t.id} companyName={companyName} connected={false} />
        ))}
      </div>
    </section>
  );
}
