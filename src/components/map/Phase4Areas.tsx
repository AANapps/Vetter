// Phase 4 areas: Data & Integrations, the Agent Studio, Intelligence, Forecasting and Reports. Each states what its
// numbers rest on; nothing shows as connected, measured or approved unless it really is.
import React, { useEffect, useMemo, useState } from "react";
import {
  Check,
  Download,
  FileText,
  Loader2,
  Plug,
  Plus,
  Printer,
  RefreshCw,
  Send,
  Trash2,
} from "lucide-react";
import {
  MAP_ROLES,
  NODE_KINDS,
  newId,
  nodeById,
  type AgentProfile,
  type CompanyModel,
  type CompanyNode,
  type MapRole,
} from "../../lib/companyModel";
import { ADAPTERS } from "../../lib/agentAdapters";
import { Checklist } from "./Popup";
import { checklist } from "../../lib/flowHealth";
import {
  addEdgeOp,
  addNodeOp,
  createEdge,
  createNode,
  deleteEdgeOp,
  deleteNodeOps,
  historyOf,
  updateNodeOp,
  type ChangeOp,
  type ChangeSet,
} from "../../lib/modelChanges";
import type { MapStore } from "../../lib/modelStore";
import {
  CONNECTION_KINDS,
  logged,
  sealSecret,
  secretStorageReady,
  testConnection,
  type Connection,
  type ConnectionKind,
} from "../../lib/integrations";
import {
  askIntelligence,
  digest,
  type IntelAnswer,
} from "../../lib/intelligence";
import {
  SCENARIOS,
  defaultInputs,
  runForecast,
  stepMinutes,
  type ForecastInputs,
} from "../../lib/forecast";
import {
  REPORT_TEMPLATES,
  buildReport,
  reportMarkdown,
  type Report,
  type ReportTemplate,
} from "../../lib/reports";
import type { EvalRun } from "../../lib/evaluation";
import type { SimRun } from "../../lib/simulation";
import { useCollection } from "./SimulationsArea";
import {
  Field,
  Modal,
  areaCls,
  ghostBtn,
  inputCls,
  primaryBtn,
} from "./EntityForms";
import { CLASS_COLOURS, KIND_ICONS, tint } from "./mapTheme";

interface Base {
  model: CompanyModel;
  store: MapStore;
  canEdit: boolean;
  commit: (ops: ChangeOp[], summary?: string) => Promise<void>;
  onSelectNode: (id: string) => void;
}

const Badge: React.FC<{ colour: string; children: React.ReactNode }> = ({
  colour,
  children,
}) => (
  <span
    className="inline-flex items-center gap-1 px-1.5 rounded-sm border font-mono text-[10px] uppercase tracking-wide"
    style={{ color: colour, borderColor: tint(colour, 50) }}
  >
    {children}
  </span>
);
const Card: React.FC<{ children: React.ReactNode; className?: string }> = ({
  children,
  className,
}) => (
  <div
    className={`rounded-lg border border-slate-200 bg-white ${className ?? ""}`}
  >
    {children}
  </div>
);
const download = (name: string, text: string, type = "text/markdown") => {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

// ---------------------------------------------------------------------------------------------------------------
// Data & Integrations

const STATE_COLOUR: Record<Connection["status"], string> = {
  connected: "var(--map-c-connected)",
  failed: "var(--map-c-failed)",
  pending: "var(--map-c-pending)",
  disconnected: "var(--map-c-disconnected)",
  "not-supported": "var(--map-c-not-configured)",
};

export function IntegrationsArea({ model, store, canEdit, commit }: Base) {
  const list = useCollection<Connection>(store, "mapConnections").sort((a, b) =>
    a.name.localeCompare(b.name),
  );
  const [ready, setReady] = useState<boolean | null>(null);
  const [editing, setEditing] = useState<Connection | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  useEffect(() => {
    secretStorageReady()
      .then(setReady)
      .catch(() => setReady(false));
  }, []);

  const recheck = async (c: Connection) => {
    setBusy(c.id);
    const r = await testConnection(c);
    const next = logged(
      { ...c, ...r },
      store.actor.name,
      `Tested: ${r.status}${r.statusDetail ? `, ${r.statusDetail}` : ""}`,
    );
    await store.putDoc("mapConnections", next);
    // An external agent's connection state on the map follows the real test
    const agent = model.nodes.find(
      (n) => n.kind === "agent" && n.agent?.connectionId === c.id,
    );
    if (agent && canEdit && !store.readOnly) {
      const state =
        r.status === "connected"
          ? "connected"
          : r.status === "failed"
            ? "failed"
            : "disconnected";
      if (agent.agent!.connection !== state)
        await commit(
          [
            updateNodeOp(model, agent.id, {
              agent: { ...agent.agent!, connection: state },
            }),
          ],
          `Connection test for "${agent.name}": ${state}`,
        ).catch(() => {});
    }
    setBusy(null);
  };

  return (
    <div className="space-y-5 max-w-5xl">
      <div className="flex flex-wrap items-center gap-3">
        {canEdit && (
          <button
            className={`${primaryBtn} inline-flex items-center gap-1.5`}
            onClick={() =>
              setEditing({
                id: newId("conn"),
                name: "",
                kind: "rest-api",
                url: "",
                access: "read-only",
                scopes: [],
                status: "pending",
                statusDetail: "Not tested yet.",
                schema: [],
                log: [],
                createdAt: new Date().toISOString(),
              })
            }
          >
            <Plus className="w-3.5 h-3.5" /> Add connection
          </button>
        )}
        <span className="text-[12px] text-slate-500">
          Credential storage:{" "}
          {ready === null ? (
            "checking…"
          ) : ready ? (
            <b className="text-emerald-700">ready (sealed on the server)</b>
          ) : (
            <b className="text-amber-700">
              not set up: the server needs CONNECTION_SECRET_KEY
            </b>
          )}
        </span>
      </div>
      {list.length === 0 ? (
        <p className="text-[12.5px] text-slate-500">
          No connections yet. Connect your APIs, MCP servers and external
          agents; every connection starts read-only and only shows as connected
          after a real test.
        </p>
      ) : (
        <Card>
          <table className="w-full text-[12.5px]">
            <thead className="bg-slate-50 text-[11px] text-slate-500">
              <tr>
                {[
                  "Connection",
                  "Type",
                  "Status",
                  "Credentials",
                  "Access",
                  "Last checked",
                  "On the map",
                  "",
                ].map((h) => (
                  <th key={h} className="px-3 py-2 text-left font-medium">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {list.map((c) => (
                <tr key={c.id} className="align-top">
                  <td className="px-3 py-2">
                    <div className="font-medium text-slate-900">{c.name}</div>
                    <div className="font-mono text-[11px] text-slate-500 truncate max-w-[18rem]">
                      {c.url}
                    </div>
                  </td>
                  <td className="px-3 py-2 text-slate-700">
                    {CONNECTION_KINDS[c.kind].label}
                  </td>
                  <td className="px-3 py-2">
                    <Badge colour={STATE_COLOUR[c.status]}>{c.status}</Badge>
                    <div className="mt-0.5 text-[11px] text-slate-500 max-w-[14rem]">
                      {c.statusDetail}
                    </div>
                  </td>
                  <td className="px-3 py-2 text-[12px] text-slate-700">
                    {c.sealed ? `Sealed ${c.secretHint ?? ""}` : "None"}
                  </td>
                  <td className="px-3 py-2 text-slate-700">{c.access}</td>
                  <td className="px-3 py-2 text-[12px] text-slate-500">
                    {c.lastChecked
                      ? new Date(c.lastChecked).toLocaleString("en-GB", {
                          dateStyle: "short",
                          timeStyle: "short",
                        })
                      : "Never"}
                  </td>
                  <td className="px-3 py-2 text-[12px] text-slate-700">
                    {nodeById(model, c.nodeId)?.name ?? "—"}
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex gap-1">
                      <button
                        aria-label={`Test ${c.name}`}
                        title="Test now"
                        disabled={busy === c.id}
                        onClick={() => recheck(c)}
                        className="p-1 rounded text-slate-500 hover:text-slate-900 hover:bg-slate-100"
                      >
                        {busy === c.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <RefreshCw className="w-3.5 h-3.5" />
                        )}
                      </button>
                      {canEdit && (
                        <>
                          <button
                            aria-label={`Edit ${c.name}`}
                            onClick={() => setEditing(c)}
                            className="p-1 rounded text-slate-500 hover:text-slate-900 hover:bg-slate-100"
                          >
                            <Plug className="w-3.5 h-3.5" />
                          </button>
                          <button
                            aria-label={`Remove ${c.name}`}
                            onClick={() =>
                              store.removeDoc("mapConnections", c.id)
                            }
                            className="p-1 rounded text-slate-400 hover:text-red-700"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
      {list.some((c) => c.schema.length) && (
        <div className="grid md:grid-cols-2 gap-3">
          {list
            .filter((c) => c.schema.length)
            .map((c) => (
              <Card key={c.id} className="p-3">
                <div className="text-[12.5px] font-medium text-slate-900">
                  {c.name}: available
                </div>
                <ul className="mt-1 max-h-48 overflow-y-auto font-mono text-[11px] text-slate-600">
                  {c.schema.map((x) => (
                    <li key={x}>{x}</li>
                  ))}
                </ul>
              </Card>
            ))}
        </div>
      )}
      {list.some((c) => c.log.length) && (
        <details>
          <summary className="text-[12px] text-slate-700 cursor-pointer">
            Connection audit log
          </summary>
          <ul className="mt-2 space-y-0.5 text-[12px] text-slate-600">
            {list
              .flatMap((c) => c.log.map((l) => ({ ...l, name: c.name })))
              .sort((a, b) => b.at.localeCompare(a.at))
              .slice(0, 100)
              .map((l, i) => (
                <li key={i} className="font-mono text-[11px]">
                  {new Date(l.at).toLocaleString("en-GB")} · {l.by} · {l.name}:{" "}
                  {l.event}
                </li>
              ))}
          </ul>
        </details>
      )}
      {editing && (
        <ConnectionForm
          model={model}
          initial={editing}
          ready={!!ready}
          onCancel={() => setEditing(null)}
          onSave={async (c, linkAgent) => {
            const isNew = !list.some((x) => x.id === c.id);
            const saved = logged(
              c,
              store.actor.name,
              isNew ? "Added" : "Edited",
            );
            await store.putDoc("mapConnections", saved);
            if (linkAgent && canEdit && !store.readOnly) {
              const a = nodeById(model, linkAgent);
              if (a?.agent && a.agent.connectionId !== c.id)
                await commit(
                  [
                    updateNodeOp(model, a.id, {
                      agent: { ...a.agent, connectionId: c.id },
                    }),
                  ],
                  `Linked "${a.name}" to connection "${c.name}"`,
                );
            }
            setEditing(null);
            await recheck(saved);
          }}
        />
      )}
    </div>
  );
}

function ConnectionForm({
  model,
  initial,
  ready,
  onCancel,
  onSave,
}: {
  model: CompanyModel;
  initial: Connection;
  ready: boolean;
  onCancel: () => void;
  onSave: (c: Connection, linkAgent?: string) => Promise<void>;
}) {
  const [c, setC] = useState(initial);
  const [secret, setSecret] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const candidates = model.nodes.filter((n) =>
    c.kind === "agent-endpoint"
      ? n.kind === "agent"
      : NODE_KINDS[n.kind].cls === "system" && n.kind !== "board",
  );
  return (
    <Modal
      title={initial.name ? `Edit ${initial.name}` : "Add a connection"}
      onClose={onCancel}
      footer={
        <>
          {error && (
            <span className="mr-auto text-[12px] text-red-700">{error}</span>
          )}
          <button className={ghostBtn} onClick={onCancel}>
            Cancel
          </button>
          <button
            className={primaryBtn}
            disabled={busy || !c.name.trim() || !c.url.trim()}
            onClick={async () => {
              setBusy(true);
              setError("");
              let next = c;
              if (secret) {
                const s = await sealSecret(secret);
                if (s.error) {
                  setError(s.error);
                  setBusy(false);
                  return;
                }
                next = { ...c, sealed: s.sealed, secretHint: s.hint };
              }
              await onSave(
                { ...next, status: "pending", statusDetail: "Testing…" },
                c.kind === "agent-endpoint" ? c.nodeId : undefined,
              ).catch((e) => {
                setError((e as Error).message);
                setBusy(false);
              });
            }}
          >
            {busy ? "Saving…" : "Save and test"}
          </button>
        </>
      }
    >
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Name">
            <input
              className={inputCls}
              value={c.name}
              onChange={(e) => setC({ ...c, name: e.target.value })}
              placeholder="e.g. Helpdesk API"
            />
          </Field>
          <Field label="Type" hint={CONNECTION_KINDS[c.kind].blurb}>
            <select
              value={c.kind}
              onChange={(e) =>
                setC({
                  ...c,
                  kind: e.target.value as ConnectionKind,
                  nodeId: undefined,
                })
              }
              className="w-full h-8 pl-2 text-[12.5px]"
            >
              {(Object.keys(CONNECTION_KINDS) as ConnectionKind[]).map((k) => (
                <option key={k} value={k}>
                  {CONNECTION_KINDS[k].label}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <Field label="Address (https)">
          <input
            className={`${inputCls} font-mono`}
            value={c.url}
            onChange={(e) => setC({ ...c, url: e.target.value })}
            placeholder="https://api.example.com/v1/health"
          />
        </Field>
        {c.kind === "rest-api" && (
          <Field
            label="OpenAPI file (optional)"
            hint="Lists the API's endpoints after a test"
          >
            <input
              className={`${inputCls} font-mono`}
              value={c.openApiUrl ?? ""}
              onChange={(e) =>
                setC({ ...c, openApiUrl: e.target.value || undefined })
              }
            />
          </Field>
        )}
        <div className="grid grid-cols-[10rem_1fr] gap-3">
          <Field label="Credential header">
            <input
              className={`${inputCls} font-mono`}
              value={c.authHeader ?? "Authorization"}
              onChange={(e) => setC({ ...c, authHeader: e.target.value })}
            />
          </Field>
          <Field
            label={
              c.sealed
                ? `Credential (stored, sealed ${c.secretHint ?? ""}; type to replace)`
                : "Credential (API key or token)"
            }
            hint={
              ready
                ? "Sealed on the server; Corprax never shows it again."
                : "Credential storage isn’t set up on this server, so a credential can’t be saved yet."
            }
          >
            <input
              type="password"
              autoComplete="off"
              disabled={!ready}
              className={inputCls}
              value={secret}
              onChange={(e) => setSecret(e.target.value)}
            />
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field
            label={
              c.kind === "agent-endpoint"
                ? "Agent on the map"
                : "System on the map"
            }
          >
            <select
              value={c.nodeId ?? ""}
              onChange={(e) =>
                setC({ ...c, nodeId: e.target.value || undefined })
              }
              className="w-full h-8 pl-2 text-[12.5px]"
            >
              <option value="">None</option>
              {candidates.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.name}
                </option>
              ))}
            </select>
          </Field>
          <Field
            label="Access"
            hint="Read-only unless you need Corprax to change data"
          >
            <select
              value={c.access}
              onChange={(e) =>
                setC({ ...c, access: e.target.value as Connection["access"] })
              }
              className="w-full h-8 pl-2 text-[12.5px]"
            >
              <option value="read-only">Read-only</option>
              <option value="read-write">Read and write</option>
            </select>
          </Field>
        </div>
        <Field
          label="Scopes"
          hint="Comma-separated: what Corprax may use it for"
        >
          <input
            className={inputCls}
            value={c.scopes.join(", ")}
            onChange={(e) =>
              setC({
                ...c,
                scopes: e.target.value
                  .split(",")
                  .map((x) => x.trim())
                  .filter(Boolean),
              })
            }
          />
        </Field>
      </div>
    </Modal>
  );
}

// ---------------------------------------------------------------------------------------------------------------
// Agent Studio

const bump = (v: string) => {
  const m = v.match(/^v?(\d+)\.(\d+)/);
  return m ? `v${m[1]}.${Number(m[2]) + 1}` : "v0.1";
};

export function AgentStudio({
  model,
  store,
  canEdit,
  commit,
  role,
  changes,
  onTest,
  agentId,
  onClose,
  justMade,
  onCreated,
  missing = [],
  onShowOnMap,
  onConnect,
}: Base & {
  role: MapRole;
  changes: ChangeSet[];
  onTest: (id: string) => void;
  agentId?: string;
  onClose: () => void;
  justMade?: boolean;
  onCreated?: (id: string) => void;
  missing?: string[];
  onShowOnMap?: (id: string) => void;
  onConnect?: () => void;
}) {
  const existing = agentId ? nodeById(model, agentId) : undefined;
  const connections = useCollection<Connection>(store, "mapConnections");
  const evals = useCollection<EvalRun & { kind: string }>(
    store,
    "mapRuns",
  ).filter((r) => r.kind === "agent-eval" && r.agentId === agentId);
  const blank: AgentProfile = {
    origin: "in-house",
    adapter: "model-provider",
    provider: "Anthropic",
    model: "",
    version: "v0.1",
    purpose: "",
    instructions: "",
    triggers: [],
    scopes: [],
    connection: "not-configured",
    evaluations: [],
    approval: { state: "draft" },
  };
  const [name, setName] = useState(existing?.name ?? "");
  const [p, setP] = useState<AgentProfile>(existing?.agent ?? blank);
  const [owner, setOwner] = useState(existing?.ownerId ?? "");
  const [dept, setDept] = useState(existing?.departmentId ?? "");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const isAdmin = role === "owner" || role === "admin";
  const systems = model.nodes.filter(
    (n) => NODE_KINDS[n.kind].cls === "system",
  );
  const people = model.nodes.filter(
    (n) => n.kind === "employee" || n.kind === "role" || n.kind === "team",
  );
  const events = model.nodes.filter((n) => n.kind === "event");
  const approval = p.approval ?? { state: "draft" as const };

  const configChanged = (a: AgentProfile, b: AgentProfile) =>
    JSON.stringify([
      a.instructions,
      a.purpose,
      a.provider,
      a.model,
      a.adapter,
      a.scopes,
      a.escalatesTo,
      a.connectionId,
    ]) !==
    JSON.stringify([
      b.instructions,
      b.purpose,
      b.provider,
      b.model,
      b.adapter,
      b.scopes,
      b.escalatesTo,
      b.connectionId,
    ]);

  const save = async () => {
    if (!name.trim() || !p.purpose.trim())
      return setError("Give the agent a name and a purpose.");
    setBusy(true);
    setError("");
    try {
      const scopes = p.scopes.filter((s) => s.systemId);
      if (!existing) {
        const node = createNode(
          {
            kind: "agent",
            name,
            description: p.purpose,
            ownerId: owner || undefined,
            departmentId: dept || undefined,
            status: "planned",
            agent: { ...p, scopes, approval: { state: "draft" } },
          },
          store.actor,
        );
        const ops: ChangeOp[] = [addNodeOp(node)];
        if (owner)
          ops.push(
            addEdgeOp(
              createEdge(
                {
                  source: node.id,
                  target: owner,
                  kind: "reporting",
                  label: "supervised by",
                },
                store.actor,
              ),
            ),
          );
        for (const s of scopes)
          ops.push(
            addEdgeOp(
              createEdge(
                {
                  source: node.id,
                  target: s.systemId,
                  kind: "access",
                  access: s.access,
                  label: s.access === "write" ? "writes" : "reads",
                },
                store.actor,
              ),
            ),
          );
        await commit(ops, `Created agent "${name}" (draft ${p.version})`);
        // Straight on to the saved draft, to review and test it
        if (onCreated) return onCreated(node.id);
      } else {
        const changed = configChanged(existing.agent!, { ...p, scopes });
        const next: AgentProfile = {
          ...p,
          scopes,
          version:
            changed && existing.agent!.approval?.state === "approved"
              ? bump(p.version)
              : p.version,
          approval:
            changed && existing.agent!.approval?.state !== "draft"
              ? {
                  state: "draft",
                  note: "Changed after review: needs approval again.",
                }
              : p.approval,
        };
        const ops: ChangeOp[] = [
          updateNodeOp(model, existing.id, {
            name,
            description: p.purpose,
            ownerId: owner || undefined,
            departmentId: dept || undefined,
            agent: next,
          }),
        ];
        const access = model.edges.filter(
          (e) => e.kind === "access" && e.source === existing.id,
        );
        for (const e of access)
          if (!scopes.some((s) => s.systemId === e.target))
            ops.push(deleteEdgeOp(model, e.id));
        for (const s of scopes)
          if (!access.some((e) => e.target === s.systemId))
            ops.push(
              addEdgeOp(
                createEdge(
                  {
                    source: existing.id,
                    target: s.systemId,
                    kind: "access",
                    access: s.access,
                    label: s.access === "write" ? "writes" : "reads",
                  },
                  store.actor,
                ),
              ),
            );
        await commit(ops, `Updated agent "${name}" (${next.version})`);
      }
      onClose();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };

  const [confirmDelete, setConfirmDelete] = useState(false);
  const removeAgent = async () => {
    if (!existing) return;
    setBusy(true);
    try {
      await commit(
        deleteNodeOps(model, existing.id),
        `Deleted the agent "${existing.name}"`,
      );
      onClose();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };
  // The automations it works in
  const inWorkflows = existing
    ? [
        ...new Set(
          model.edges
            .filter((e) => e.kind === "task" && e.source === existing.id)
            .map((e) => nodeById(model, e.target)?.workflowId)
            .filter(Boolean) as string[],
        ),
      ]
        .map((w) => nodeById(model, w)?.name)
        .filter(Boolean)
    : [];

  const setApproval = async (
    state: NonNullable<AgentProfile["approval"]>["state"],
    note?: string,
  ) => {
    if (!existing) return;
    setBusy(true);
    try {
      await commit(
        [
          updateNodeOp(model, existing.id, {
            agent: {
              ...existing.agent!,
              approval: {
                state,
                by: store.actor.name,
                at: new Date().toISOString(),
                version: existing.agent!.version,
                note,
              },
            },
          }),
        ],
        state === "approved"
          ? `Approved "${existing.name}" ${existing.agent!.version} for deployment`
          : state === "pending"
            ? `Asked for approval of "${existing.name}" ${existing.agent!.version}`
            : `Rejected "${existing.name}" ${existing.agent!.version}`,
      );
      onClose();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };

  const latest = [...evals].sort((a, b) => b.at.localeCompare(a.at));
  const testedThisVersion = latest.find(
    (e) => e.agentVersion === p.version && e.summary,
  );

  return (
    <Modal
      wide
      xwide={!!existing}
      title={
        existing
          ? `Agent Studio · ${existing.name}`
          : "Agent Studio · new agent"
      }
      onClose={onClose}
      footer={
        <>
          {error && (
            <span className="mr-auto text-[12px] text-red-700">{error}</span>
          )}
          {existing &&
            canEdit &&
            (confirmDelete ? (
              <span className="mr-auto flex items-center gap-2 text-[12px] text-rose-900">
                Delete “{existing.name}” and remove it from the map?
                <button
                  className="h-8 px-3 rounded-md bg-rose-600 hover:bg-rose-700 text-[12.5px] font-semibold text-white"
                  disabled={busy}
                  onClick={() => void removeAgent()}
                >
                  Delete it
                </button>
                <button
                  className={ghostBtn}
                  onClick={() => setConfirmDelete(false)}
                >
                  Keep it
                </button>
              </span>
            ) : (
              <button
                className="mr-auto text-[12.5px] text-slate-500 hover:text-rose-700"
                onClick={() => setConfirmDelete(true)}
              >
                Delete
              </button>
            ))}
          {existing && onShowOnMap && (
            <button
              className={ghostBtn}
              onClick={() => onShowOnMap(existing.id)}
            >
              See it on the map
            </button>
          )}
          <button className={ghostBtn} onClick={onClose}>
            Close
          </button>
          {canEdit && (
            <button className={primaryBtn} disabled={busy} onClick={save}>
              {existing ? "Save changes" : "Create as draft"}
            </button>
          )}
        </>
      }
    >
      <div
        className={
          existing
            ? "grid gap-5 lg:grid-cols-[16rem_minmax(0,1fr)] items-start"
            : ""
        }
      >
        {existing && (
          <Checklist
            items={checklist(model, existing.id, connections)}
            onConnect={onConnect}
          />
        )}
        <div className="min-w-0">
          {existing && inWorkflows.length > 0 && (
            <p className="mb-3 text-[12px] text-slate-500">
              Works in: {inWorkflows.join(", ")}
            </p>
          )}
          {justMade && existing && (
            // Opened straight after the agent was made: what to do next
            <div className="mb-3 flex flex-wrap items-center gap-2 rounded-lg border border-violet-200 bg-violet-50 px-3 py-2 text-[12.5px] text-violet-900">
              <span>
                <b>{existing.name}</b> is saved as a draft and on your Company
                Map. Check its instructions, tools and who it hands over to,
                then test it before an owner or admin approves it.
              </span>
              <button
                className={`${primaryBtn} ml-auto`}
                onClick={() => onTest(existing.id)}
              >
                Test it
              </button>
            </div>
          )}
          <div className="grid grid-cols-[1fr_16rem] gap-5">
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <Field label="Name">
                  <input
                    className={inputCls}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    disabled={!canEdit}
                  />
                </Field>
                <Field label="Purpose">
                  <input
                    className={inputCls}
                    value={p.purpose}
                    onChange={(e) => setP({ ...p, purpose: e.target.value })}
                    disabled={!canEdit}
                  />
                </Field>
              </div>
              <Field
                label="Instructions"
                hint="How it should work, the rules it follows and when it must stop and hand over"
              >
                <textarea
                  className={`${areaCls} font-mono text-[12px]`}
                  rows={7}
                  value={p.instructions ?? ""}
                  onChange={(e) => setP({ ...p, instructions: e.target.value })}
                  disabled={!canEdit}
                />
              </Field>
              <div className="grid grid-cols-3 gap-3">
                <Field label="Runs on">
                  <select
                    value={p.adapter}
                    onChange={(e) =>
                      setP({
                        ...p,
                        adapter: e.target.value as AgentProfile["adapter"],
                        origin:
                          e.target.value === "model-provider"
                            ? "in-house"
                            : "external",
                      })
                    }
                    className="w-full h-8 pl-2 text-[12.5px]"
                    disabled={!canEdit}
                  >
                    {Object.values(ADAPTERS).map((a) => (
                      <option key={a.kind} value={a.kind}>
                        {a.label}
                      </option>
                    ))}
                  </select>
                </Field>
                {p.adapter === "model-provider" ? (
                  <>
                    <Field label="Provider">
                      <select
                        value={p.provider}
                        onChange={(e) =>
                          setP({ ...p, provider: e.target.value })
                        }
                        className="w-full h-8 pl-2 text-[12.5px]"
                        disabled={!canEdit}
                      >
                        {["Anthropic", "OpenAI", "Google", "Other"].map((x) => (
                          <option key={x}>{x}</option>
                        ))}
                      </select>
                    </Field>
                    <Field label="Model">
                      <input
                        className={`${inputCls} font-mono`}
                        value={p.model ?? ""}
                        onChange={(e) => setP({ ...p, model: e.target.value })}
                        placeholder={
                          p.provider === "Anthropic"
                            ? "claude-haiku-5-5"
                            : "model id"
                        }
                        disabled={!canEdit}
                      />
                    </Field>
                  </>
                ) : (
                  <Field label="Connection" hint="From Data & Integrations">
                    <select
                      value={p.connectionId ?? ""}
                      onChange={(e) =>
                        setP({
                          ...p,
                          connectionId: e.target.value || undefined,
                          provider:
                            connections.find((c) => c.id === e.target.value)
                              ?.name ?? p.provider,
                        })
                      }
                      className="w-full h-8 pl-2 text-[12.5px]"
                      disabled={!canEdit}
                    >
                      <option value="">None yet</option>
                      {connections
                        .filter(
                          (c) =>
                            c.kind ===
                            (p.adapter === "mcp-server"
                              ? "mcp-server"
                              : "agent-endpoint"),
                        )
                        .map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name} ({c.status})
                          </option>
                        ))}
                    </select>
                  </Field>
                )}
              </div>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[11px] font-medium text-slate-500">
                    Tools and data access: the most it may ever reach
                  </span>
                  {canEdit && (
                    <button
                      className="inline-flex items-center gap-1 text-[12px] text-indigo-700 hover:underline"
                      onClick={() =>
                        setP({
                          ...p,
                          scopes: [
                            ...p.scopes,
                            { systemId: "", access: "read", detail: "" },
                          ],
                        })
                      }
                    >
                      <Plus className="w-3 h-3" /> Add
                    </button>
                  )}
                </div>
                {p.scopes.map((s, i) => (
                  <div key={i} className="flex gap-2 mb-1.5">
                    <select
                      aria-label="System"
                      value={s.systemId}
                      onChange={(e) =>
                        setP({
                          ...p,
                          scopes: p.scopes.map((x, j) =>
                            j === i ? { ...x, systemId: e.target.value } : x,
                          ),
                        })
                      }
                      className="w-52 h-8 pl-2 text-[12.5px]"
                      disabled={!canEdit}
                    >
                      <option value="">Pick a system</option>
                      {systems.map((n) => (
                        <option key={n.id} value={n.id}>
                          {n.name}
                        </option>
                      ))}
                    </select>
                    <select
                      aria-label="Access"
                      value={s.access}
                      onChange={(e) =>
                        setP({
                          ...p,
                          scopes: p.scopes.map((x, j) =>
                            j === i
                              ? {
                                  ...x,
                                  access: e.target.value as "read" | "write",
                                }
                              : x,
                          ),
                        })
                      }
                      className="w-24 h-8 pl-2 text-[12.5px]"
                      disabled={!canEdit}
                    >
                      <option value="read">read</option>
                      <option value="write">write</option>
                    </select>
                    <input
                      aria-label="What exactly"
                      className={inputCls}
                      value={s.detail}
                      onChange={(e) =>
                        setP({
                          ...p,
                          scopes: p.scopes.map((x, j) =>
                            j === i ? { ...x, detail: e.target.value } : x,
                          ),
                        })
                      }
                      placeholder="What exactly"
                      disabled={!canEdit}
                    />
                    {canEdit && (
                      <button
                        aria-label="Remove"
                        className="p-1.5 text-slate-400 hover:text-red-700"
                        onClick={() =>
                          setP({
                            ...p,
                            scopes: p.scopes.filter((_, j) => j !== i),
                          })
                        }
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
                {p.scopes.length === 0 && (
                  <p className="text-[12px] text-slate-500">
                    No access to any system.
                  </p>
                )}
              </div>
              <div className="grid grid-cols-3 gap-3">
                <Field label="Starts on">
                  <select
                    value={p.triggers[0] ?? ""}
                    onChange={(e) =>
                      setP({
                        ...p,
                        triggers: e.target.value ? [e.target.value] : [],
                      })
                    }
                    className="w-full h-8 pl-2 text-[12.5px]"
                    disabled={!canEdit}
                  >
                    <option value="">Manually</option>
                    {events.map((ev) => (
                      <option key={ev.id} value={ev.id}>
                        {ev.name}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Escalates to">
                  <select
                    value={p.escalatesTo ?? ""}
                    onChange={(e) =>
                      setP({ ...p, escalatesTo: e.target.value || undefined })
                    }
                    className="w-full h-8 pl-2 text-[12.5px]"
                    disabled={!canEdit}
                  >
                    <option value="">Nobody (a risk)</option>
                    {people.map((n) => (
                      <option key={n.id} value={n.id}>
                        {n.name}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Supervised by">
                  <select
                    value={owner}
                    onChange={(e) => setOwner(e.target.value)}
                    className="w-full h-8 pl-2 text-[12.5px]"
                    disabled={!canEdit}
                  >
                    <option value="">Nobody</option>
                    {people
                      .filter((n) => n.kind === "employee")
                      .map((n) => (
                        <option key={n.id} value={n.id}>
                          {n.name}
                        </option>
                      ))}
                  </select>
                </Field>
              </div>
              <Field label="Department">
                <select
                  value={dept}
                  onChange={(e) => setDept(e.target.value)}
                  className="w-full h-8 pl-2 text-[12.5px]"
                  disabled={!canEdit}
                >
                  <option value="">None</option>
                  {model.nodes
                    .filter((n) => n.kind === "department")
                    .map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                </select>
              </Field>
            </div>

            <aside className="space-y-4 text-[12px]">
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Version
                </div>
                <div className="font-mono text-[14px] text-slate-900">
                  {p.version}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Approval
                </div>
                <Badge
                  colour={
                    approval.state === "approved"
                      ? "var(--map-v-confirmed)"
                      : approval.state === "rejected"
                        ? "var(--map-v-outdated)"
                        : "var(--map-v-inferred)"
                  }
                >
                  {approval.state}
                </Badge>
                {approval.by && (
                  <div className="mt-1 text-slate-500">
                    {approval.by}
                    {approval.at
                      ? `, ${new Date(approval.at).toLocaleDateString("en-GB")}`
                      : ""}
                    {approval.version ? ` (${approval.version})` : ""}
                  </div>
                )}
                {approval.note && (
                  <div className="mt-1 text-amber-700">{approval.note}</div>
                )}
                {existing && (
                  <div className="mt-2 flex flex-col gap-1.5">
                    {canEdit && approval.state === "draft" && (
                      <button
                        className={ghostBtn}
                        disabled={busy || !testedThisVersion}
                        title={
                          testedThisVersion ? "" : "Test this version first"
                        }
                        onClick={() => setApproval("pending")}
                      >
                        <Send className="inline w-3.5 h-3.5 mr-1" /> Ask for
                        approval
                      </button>
                    )}
                    {isAdmin && approval.state === "pending" && (
                      <>
                        <button
                          className={primaryBtn}
                          disabled={busy}
                          onClick={() => setApproval("approved")}
                        >
                          <Check className="inline w-3.5 h-3.5 mr-1" /> Approve{" "}
                          {p.version}
                        </button>
                        <button
                          className={ghostBtn}
                          disabled={busy}
                          onClick={() =>
                            setApproval("rejected", "Needs changes")
                          }
                        >
                          Reject
                        </button>
                      </>
                    )}
                    {!isAdmin && approval.state === "pending" && (
                      <span className="text-slate-500">
                        Waiting for an owner or administrator.
                      </span>
                    )}
                  </div>
                )}
                <p className="mt-2 text-[11px] text-slate-500">
                  Approval means this exact version may be deployed. Running
                  agents live is not available yet; export the configuration to
                  run it on your own platform.
                </p>
              </div>
              {existing && (
                <div className="flex flex-col gap-1.5">
                  <button
                    className={ghostBtn}
                    onClick={() => onTest(existing.id)}
                  >
                    Test in the simulator
                  </button>
                  <button
                    className={ghostBtn}
                    onClick={() =>
                      download(
                        `${existing.name.replace(/\W+/g, "-")}-${p.version}.json`,
                        JSON.stringify(
                          {
                            name: existing.name,
                            ...p,
                            scopes: p.scopes.map((s) => ({
                              ...s,
                              system: nodeById(model, s.systemId)?.name,
                            })),
                          },
                          null,
                          2,
                        ),
                        "application/json",
                      )
                    }
                  >
                    <Download className="inline w-3.5 h-3.5 mr-1" /> Export
                    configuration
                  </button>
                </div>
              )}
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Tests by version
                </div>
                {latest.length === 0 ? (
                  <p className="text-slate-500">Not tested yet.</p>
                ) : (
                  <ul className="font-mono text-[11px] text-slate-700">
                    {latest.slice(0, 8).map((e) => (
                      <li key={e.id}>
                        {e.agentVersion} ·{" "}
                        {e.summary
                          ? `${Math.round(e.summary.overall * 100)}%`
                          : e.status}{" "}
                        · {new Date(e.at).toLocaleDateString("en-GB")}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              {existing && changes.length > 0 && (
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    History
                  </div>
                  <ul className="text-[11px] text-slate-600 space-y-0.5">
                    {historyOf(changes, existing.id)
                      .slice(0, 8)
                      .map((c) => (
                        <li key={c.id}>
                          v{c.version} · {c.summary} · {c.actorName}
                        </li>
                      ))}
                  </ul>
                </div>
              )}
              <p className="text-[11px] text-slate-500">
                You are {MAP_ROLES[role].label.toLowerCase()}. Only owners and
                administrators can approve; Corprax's rules enforce it.
              </p>
            </aside>
          </div>
        </div>
      </div>
    </Modal>
  );
}

// ---------------------------------------------------------------------------------------------------------------
// Intelligence

const SUGGESTED = [
  "Where are our bottlenecks?",
  "Which tasks could an AI agent take on, and what would it need?",
  "Which systems overlap or look unused?",
  "What are our biggest operational risks?",
  "How ready are our agents to be trusted?",
];

export function IntelligenceArea({ model, store, onSelectNode }: Base) {
  const runs = useCollection<{ id: string; kind: string }>(store, "mapRuns");
  const forecasts = useCollection<ForecastInputs>(store, "mapForecasts");
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [answers, setAnswers] = useState<
    { q: string; a: IntelAnswer | { error: string } }[]
  >([]);
  const ask = async (question: string) => {
    if (!question.trim()) return;
    setBusy(true);
    const d = digest(
      model,
      runs.filter((r) => r.kind === "workflow") as unknown as SimRun[],
      runs.filter((r) => r.kind === "agent-eval") as unknown as EvalRun[],
      forecasts,
    );
    const a = await askIntelligence(question, d);
    setAnswers((x) => [{ q: question, a }, ...x]);
    setQ("");
    setBusy(false);
  };
  const ref = (id: string) => nodeById(model, id);
  return (
    <div className="max-w-4xl space-y-4">
      <p className="text-[12.5px] text-slate-500">
        Answers come only from what you can see of the map, your simulations,
        agent tests and forecasts. Each recommendation shows its evidence and
        what kind of evidence it is.
      </p>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          ask(q);
        }}
      >
        <input
          className={inputCls}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Ask about how the company operates…"
          aria-label="Question"
        />
        <button
          className={`${primaryBtn} inline-flex items-center gap-1.5`}
          disabled={busy || !q.trim()}
        >
          {busy ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Send className="w-3.5 h-3.5" />
          )}{" "}
          Ask
        </button>
      </form>
      <div className="flex flex-wrap gap-1.5">
        {SUGGESTED.map((s) => (
          <button
            key={s}
            disabled={busy}
            onClick={() => ask(s)}
            className="h-7 px-2.5 rounded-md border border-slate-200 text-[12px] text-slate-600 hover:text-slate-900 hover:bg-slate-50"
          >
            {s}
          </button>
        ))}
      </div>
      {answers.map(({ q: question, a }, i) => (
        <Card key={i} className="p-4 space-y-3">
          <div className="text-[12.5px] font-semibold text-slate-900">
            {question}
          </div>
          {"error" in a ? (
            <p className="text-[12.5px] text-red-700">{a.error}</p>
          ) : (
            <>
              <div className="text-[12.5px] leading-relaxed text-slate-700 whitespace-pre-wrap">
                {a.answer}
              </div>
              {a.recommendations.map((r, j) => (
                <div key={j} className="rounded-md border border-slate-200 p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[12.5px] font-medium text-slate-900">
                      {r.title}
                    </span>
                    <Badge colour="var(--map-neutral)">{r.type}</Badge>
                    <Badge
                      colour={
                        r.basis === "measured"
                          ? "var(--map-v-confirmed)"
                          : r.basis === "simulation"
                            ? "var(--map-s-pilot)"
                            : "var(--map-v-inferred)"
                      }
                    >
                      {r.basis}
                    </Badge>
                    <Badge
                      colour={
                        r.uncertainty === "low"
                          ? "var(--map-v-confirmed)"
                          : r.uncertainty === "medium"
                            ? "var(--map-v-inferred)"
                            : "var(--map-v-outdated)"
                      }
                    >
                      {r.uncertainty} uncertainty
                    </Badge>
                  </div>
                  <dl className="mt-2 grid grid-cols-[6rem_1fr] gap-x-3 gap-y-0.5 text-[12px]">
                    {(["benefit", "cost", "risk", "dependencies"] as const).map(
                      (k) => (
                        <React.Fragment key={k}>
                          <dt className="text-slate-500 capitalize">{k}</dt>
                          <dd className="text-slate-700">{r[k]}</dd>
                        </React.Fragment>
                      ),
                    )}
                    <dt className="text-slate-500">Evidence</dt>
                    <dd className="flex flex-wrap gap-x-2">
                      {r.evidence.map((id) =>
                        ref(id) ? (
                          <button
                            key={id}
                            onClick={() => onSelectNode(id)}
                            className="text-indigo-700 hover:underline"
                          >
                            {ref(id)!.name}
                          </button>
                        ) : (
                          <span key={id} className="text-slate-500">
                            {id}
                          </span>
                        ),
                      )}
                    </dd>
                  </dl>
                </div>
              ))}
              {a.caveats && (
                <p className="text-[11.5px] text-slate-500">{a.caveats}</p>
              )}
              <p className="font-mono text-[10.5px] text-slate-400">
                AI analysis{a.model ? ` · ${a.model}` : ""}
                {model.demo ? " · demo data" : ""}
              </p>
            </>
          )}
        </Card>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------------------
// Forecasting

export function ForecastingArea({ model, store, canEdit }: Base) {
  const saved = useCollection<ForecastInputs>(store, "mapForecasts").sort(
    (a, b) => b.createdAt.localeCompare(a.createdAt),
  );
  const [inputs, setInputs] = useState<ForecastInputs>(() =>
    defaultInputs(model),
  );
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    if (!loaded && saved[0]) {
      setInputs({ ...defaultInputs(model), ...saved[0] });
      setLoaded(true);
    }
  }, [saved, loaded, model]);
  const results = useMemo(() => runForecast(model, inputs), [model, inputs]);
  const flows = model.nodes.filter((n) => n.kind === "workflow");
  const cur = inputs.currency;
  const money = (x: number) => `${cur}${Math.round(x).toLocaleString("en-GB")}`;
  const num = (
    k: keyof ForecastInputs,
    label: string,
    step = 1,
    hint?: string,
  ) => (
    <Field label={label} hint={hint}>
      <input
        type="number"
        step={step}
        className={inputCls}
        value={inputs[k] as number}
        onChange={(e) => setInputs({ ...inputs, [k]: Number(e.target.value) })}
      />
    </Field>
  );
  const hasVolume = inputs.workflows.some((w) => w.volumePerMonth > 0);
  const all = results.flatMap((r) => r.months.map((m) => m.totalCost));
  // The chart spans the data's own range, so the gaps between scenarios show; the axis says where it starts
  const hi = Math.max(1, ...all) * 1.02;
  const lo = Math.max(0, Math.min(...all) * 0.97);
  const y = (v: number) => 160 - ((v - lo) / (hi - lo || 1)) * 140;
  const colours = ["var(--map-org)", "var(--map-human)", "var(--map-agent)"];

  return (
    <div className="space-y-5 max-w-6xl">
      <p className="text-[12.5px] text-slate-500">
        Estimates from your assumptions below, shown with a range. Nothing here
        is a measurement or a promise.
      </p>
      <div className="grid lg:grid-cols-[22rem_1fr] gap-5">
        <Card className="p-4 space-y-3">
          <Field label="Name">
            <input
              className={inputCls}
              value={inputs.name}
              onChange={(e) => setInputs({ ...inputs, name: e.target.value })}
            />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            {num("horizonMonths", "Months ahead")}
            {num("hourlyCost", `People cost per hour (${cur})`, 1)}
            {num("hoursPerFte", "Hours per person a month")}
            {num("agentCostPerStep", `Agent cost per step (${cur})`, 0.01)}
            {num(
              "reviewShare",
              "People review share",
              0.05,
              "0–1, collaboration",
            )}
            {num("automationShare", "Automated share", 0.05, "0–1, automation")}
            {num("uncertaintyPct", "Uncertainty ±%")}
          </div>
          <div>
            <div className="mb-1 text-[11px] font-medium text-slate-500">
              Volume per workflow
            </div>
            {flows.map((f) => {
              const w = inputs.workflows.find((x) => x.workflowId === f.id) ?? {
                workflowId: f.id,
                volumePerMonth: 0,
                growthPctPerMonth: 0,
              };
              const set = (patch: Partial<typeof w>) =>
                setInputs({
                  ...inputs,
                  workflows: [
                    ...inputs.workflows.filter((x) => x.workflowId !== f.id),
                    { ...w, ...patch },
                  ],
                });
              return (
                <div
                  key={f.id}
                  className="grid grid-cols-[1fr_5rem_4.5rem] gap-2 items-center mb-1"
                >
                  <span className="text-[12px] text-slate-700 truncate">
                    {f.name}
                  </span>
                  <input
                    aria-label={`${f.name} runs per month`}
                    type="number"
                    min={0}
                    className={`${inputCls} !h-7`}
                    value={w.volumePerMonth}
                    onChange={(e) =>
                      set({ volumePerMonth: Number(e.target.value) })
                    }
                    title="Runs per month"
                  />
                  <input
                    aria-label={`${f.name} growth per month`}
                    type="number"
                    className={`${inputCls} !h-7`}
                    value={w.growthPctPerMonth}
                    onChange={(e) =>
                      set({ growthPctPerMonth: Number(e.target.value) })
                    }
                    title="Growth % a month"
                  />
                </div>
              );
            })}
            <div className="text-[10.5px] text-slate-500">
              runs / month · growth % / month
            </div>
          </div>
          <details>
            <summary className="text-[12px] text-slate-700 cursor-pointer">
              Minutes per step
            </summary>
            <div className="mt-2 max-h-64 overflow-y-auto space-y-1">
              {model.nodes
                .filter(
                  (n) =>
                    n.workflowId &&
                    (n.kind === "task" ||
                      n.kind === "approval" ||
                      n.kind === "decision"),
                )
                .map((s) => (
                  <div
                    key={s.id}
                    className="grid grid-cols-[1fr_4.5rem] gap-2 items-center"
                  >
                    <span className="text-[11.5px] text-slate-600 truncate">
                      {s.name}
                    </span>
                    <input
                      aria-label={`Minutes for ${s.name}`}
                      type="number"
                      min={0}
                      className={`${inputCls} !h-7`}
                      value={stepMinutes(inputs, s)}
                      onChange={(e) =>
                        setInputs({
                          ...inputs,
                          minutes: {
                            ...inputs.minutes,
                            [s.id]: Number(e.target.value),
                          },
                        })
                      }
                    />
                  </div>
                ))}
            </div>
          </details>
          {canEdit && (
            <button
              className={ghostBtn}
              onClick={() =>
                store.putDoc("mapForecasts", {
                  ...inputs,
                  createdAt: new Date().toISOString(),
                })
              }
            >
              Save forecast
            </button>
          )}
        </Card>
        <div className="space-y-4 min-w-0">
          {!hasVolume ? (
            <Card className="p-6 text-center text-[12.5px] text-slate-500">
              Add how many times each workflow runs a month to see the forecast.
            </Card>
          ) : (
            <>
              <div className="grid md:grid-cols-3 gap-3">
                {results.map((r, i) => (
                  <Card key={r.id} className="p-3">
                    <div className="flex items-center gap-2">
                      <span
                        className="w-2.5 h-2.5 rounded-sm"
                        style={{ background: colours[i] }}
                      />
                      <span className="text-[12.5px] font-medium text-slate-900">
                        {SCENARIOS[r.id].label}
                      </span>
                    </div>
                    <div className="mt-1 font-mono text-[18px] text-slate-900">
                      {money(r.totals.totalCost)}
                    </div>
                    <div className="font-mono text-[11px] text-slate-500">
                      range {money(r.low)}–{money(r.high)}
                    </div>
                    <dl className="mt-2 grid grid-cols-2 gap-x-2 text-[11.5px]">
                      <dt className="text-slate-500">People hours</dt>
                      <dd className="font-mono text-slate-700">
                        {Math.round(r.totals.peopleHours).toLocaleString(
                          "en-GB",
                        )}
                      </dd>
                      <dt className="text-slate-500">Avg people</dt>
                      <dd className="font-mono text-slate-700">
                        {r.totals.avgFte.toFixed(1)}
                      </dd>
                      <dt className="text-slate-500">Agent steps</dt>
                      <dd className="font-mono text-slate-700">
                        {Math.round(r.totals.agentSteps).toLocaleString(
                          "en-GB",
                        )}
                      </dd>
                      <dt className="text-slate-500">vs current</dt>
                      <dd
                        className={`font-mono ${r.savingVsCurrent > 0 ? "text-emerald-700" : "text-slate-700"}`}
                      >
                        {r.id === "current"
                          ? "—"
                          : `${r.savingVsCurrent >= 0 ? "−" : "+"}${money(Math.abs(r.savingVsCurrent))}`}
                      </dd>
                    </dl>
                    <p className="mt-2 text-[11px] text-slate-500">
                      {SCENARIOS[r.id].blurb}
                    </p>
                  </Card>
                ))}
              </div>
              <Card className="p-4">
                <div className="mb-2 text-[12px] font-medium text-slate-700">
                  Total cost per month (estimate; the axis doesn't start at
                  zero)
                </div>
                <svg
                  viewBox={`0 0 ${inputs.horizonMonths * 40 + 40} 180`}
                  className="w-full h-48"
                  role="img"
                  aria-label="Monthly cost by scenario"
                >
                  {[0, 0.5, 1].map((t) => (
                    <g key={t}>
                      <line
                        x1="36"
                        x2={inputs.horizonMonths * 40 + 36}
                        y1={160 - t * 140}
                        y2={160 - t * 140}
                        style={{ stroke: "var(--map-card-border)" }}
                      />
                      <text
                        x="32"
                        y={163 - t * 140}
                        textAnchor="end"
                        style={{ fill: "var(--map-neutral)", fontSize: 9 }}
                        className="font-mono"
                      >
                        {money(lo + (hi - lo) * t)}
                      </text>
                    </g>
                  ))}
                  {results.map((r, i) => (
                    <polyline
                      key={r.id}
                      fill="none"
                      style={{ stroke: colours[i], strokeWidth: 2 }}
                      points={r.months
                        .map((m, j) => `${40 + j * 40},${y(m.totalCost)}`)
                        .join(" ")}
                    />
                  ))}
                  {results[0].months.map((m, j) => (
                    <text
                      key={j}
                      x={40 + j * 40}
                      y="175"
                      textAnchor="middle"
                      style={{ fill: "var(--map-neutral)", fontSize: 9 }}
                      className="font-mono"
                    >
                      {m.month}
                    </text>
                  ))}
                </svg>
              </Card>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------------------
// Reports

export function ReportsArea({ model, store, canEdit, onSelectNode }: Base) {
  const runs = useCollection<{ id: string; kind: string }>(store, "mapRuns");
  const forecasts = useCollection<ForecastInputs>(store, "mapForecasts").sort(
    (a, b) => b.createdAt.localeCompare(a.createdAt),
  );
  const saved = useCollection<Report>(store, "mapReports").sort((a, b) =>
    b.at.localeCompare(a.at),
  );
  const [report, setReport] = useState<Report | null>(null);
  const make = (t: ReportTemplate) =>
    setReport(
      buildReport(t, {
        model,
        runs: runs.filter((r) => r.kind === "workflow") as unknown as SimRun[],
        evals: runs.filter(
          (r) => r.kind === "agent-eval",
        ) as unknown as EvalRun[],
        forecast: forecasts[0],
      }),
    );
  return (
    <div className="grid grid-cols-[18rem_1fr] gap-5 max-w-6xl">
      <aside className="space-y-4">
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
            Templates
          </div>
          {(Object.keys(REPORT_TEMPLATES) as ReportTemplate[]).map((t) => (
            <button
              key={t}
              onClick={() => make(t)}
              className="block w-full text-left rounded-md border border-slate-200 px-2.5 py-2 mb-1 hover:bg-slate-50"
            >
              <div className="text-[12.5px] font-medium text-slate-900">
                {REPORT_TEMPLATES[t].label}
              </div>
              <div className="text-[11px] text-slate-500">
                {REPORT_TEMPLATES[t].blurb}
              </div>
            </button>
          ))}
        </div>
        {saved.length > 0 && (
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
              Saved
            </div>
            {saved.slice(0, 20).map((r) => (
              <button
                key={r.id}
                onClick={() => setReport(r)}
                className="block w-full text-left text-[12px] text-slate-700 hover:underline"
              >
                {r.title} · {new Date(r.at).toLocaleDateString("en-GB")}
              </button>
            ))}
          </div>
        )}
      </aside>
      <section className="min-w-0">
        {!report ? (
          <Card className="p-6 text-center text-[12.5px] text-slate-500">
            <FileText className="mx-auto w-6 h-6 text-slate-400" />
            Pick a template. Reports are built by rules from your map,
            simulations, agent tests and forecasts, and say what each part rests
            on.
          </Card>
        ) : (
          <Card className="p-5 print:border-0">
            <div className="flex flex-wrap items-start gap-2">
              <div>
                <h2 className="text-[17px] font-semibold text-slate-900">
                  {report.title}: {report.company}
                </h2>
                <p className="text-[11.5px] text-slate-500">
                  {new Date(report.at).toLocaleString("en-GB")} · map v
                  {report.modelVersion}
                  {report.demo ? " · demo data (fictional)" : ""}
                </p>
              </div>
              <div className="ml-auto flex gap-1.5 print:hidden">
                {canEdit && !saved.some((s) => s.id === report.id) && (
                  <button
                    className={ghostBtn}
                    onClick={() => store.putDoc("mapReports", report)}
                  >
                    Save
                  </button>
                )}
                <button
                  className={`${ghostBtn} inline-flex items-center gap-1`}
                  onClick={() =>
                    download(
                      `${report.title.replace(/\W+/g, "-")}.md`,
                      reportMarkdown(report),
                    )
                  }
                >
                  <Download className="w-3.5 h-3.5" /> Markdown
                </button>
                <button
                  className={`${ghostBtn} inline-flex items-center gap-1`}
                  onClick={() => window.print()}
                >
                  <Printer className="w-3.5 h-3.5" /> Print / PDF
                </button>
              </div>
            </div>
            {report.sections.map((s, i) => (
              <section key={i} className="mt-5">
                <div className="flex items-center gap-2">
                  <h3 className="text-[13.5px] font-semibold text-slate-900">
                    {s.heading}
                  </h3>
                  {s.basis.map((b) => (
                    <Badge
                      key={b}
                      colour={
                        b === "estimate" || b === "assumption"
                          ? "var(--map-v-inferred)"
                          : b === "simulation"
                            ? "var(--map-s-pilot)"
                            : "var(--map-neutral)"
                      }
                    >
                      {b}
                    </Badge>
                  ))}
                </div>
                <ul className="mt-1.5 list-disc pl-5 space-y-0.5 text-[12.5px] text-slate-700">
                  {s.lines.map((l, j) => (
                    <li key={j}>{l}</li>
                  ))}
                </ul>
                {s.refs.length > 0 && (
                  <div className="mt-1 flex flex-wrap gap-x-2 text-[11px] print:hidden">
                    <span className="text-slate-500">On the map:</span>
                    {[...new Set(s.refs)].slice(0, 15).map((id) => {
                      const n = nodeById(model, id);
                      if (!n) return null;
                      const Icon = KIND_ICONS[n.kind];
                      return (
                        <button
                          key={id}
                          onClick={() => onSelectNode(id)}
                          className="inline-flex items-center gap-1 text-indigo-700 hover:underline"
                        >
                          <Icon
                            className="w-3 h-3"
                            style={{
                              color: CLASS_COLOURS[NODE_KINDS[n.kind].cls],
                            }}
                          />
                          {n.name}
                        </button>
                      );
                    })}
                  </div>
                )}
              </section>
            ))}
          </Card>
        )}
      </section>
    </div>
  );
}
