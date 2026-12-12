// Forms for changing the map: an item (any node kind, with an AI agent's profile and scopes), a link between two
// items, and a confirm step. Dark, compact, keyboard-friendly. They return drafts; MapCanvas turns them into change sets.
import React, { useMemo, useState } from 'react';
import { ArrowLeftRight, Plus, Trash2, X } from 'lucide-react';
import {
  CLASS_LABELS,
  DEFAULT_EDGE_PERMISSIONS,
  DEFAULT_PERMISSIONS,
  EDGE_KINDS,
  MAP_ROLES,
  NODE_KINDS,
  type AccessRole,
  type AgentProfile,
  type CompanyEdge,
  type CompanyModel,
  type CompanyNode,
  type EdgeKind,
  type EntityClass,
  type MapRole,
  type NodeKind,
  type NodeStatus,
  type Permissions,
} from '../../lib/companyModel';
import { ADAPTERS } from '../../lib/agentAdapters';
import type { NodeDraft, EdgeDraft } from '../../lib/modelChanges';
import { KIND_ICONS, CLASS_COLOURS, tint } from './mapTheme';

export const Modal: React.FC<{ title: string; onClose: () => void; children: React.ReactNode; wide?: boolean; xwide?: boolean; footer?: React.ReactNode }> = ({ title, onClose, children, wide, xwide, footer }) => (
  <div className="absolute inset-0 z-40 flex items-start justify-center pt-10 pb-6 bg-[rgba(8,12,22,0.45)]" onMouseDown={onClose}>
    <div
      role="dialog"
      aria-label={title}
      className={`${xwide ? 'w-[min(1180px,96%)]' : wide ? 'w-[min(860px,94%)]' : 'w-[min(560px,94%)]'} max-h-[min(100%,calc(100dvh-4rem))] flex flex-col rounded-xl border border-slate-200 bg-white shadow-lg`}
      onMouseDown={(e) => e.stopPropagation()}
      onKeyDown={(e) => e.key === 'Escape' && (e.stopPropagation(), onClose())}
    >
      <div className="flex items-center justify-between px-4 h-11 border-b border-slate-200 shrink-0">
        <h2 className="text-[13px] font-semibold text-slate-900">{title}</h2>
        <button onClick={onClose} aria-label="Close" className="p-1 rounded text-slate-500 hover:text-slate-900 hover:bg-slate-100">
          <X className="w-4 h-4" />
        </button>
      </div>
      <div className="flex-1 min-h-0 overflow-y-auto px-4 py-3">{children}</div>
      {footer && <div className="shrink-0 flex items-center justify-end gap-2 px-4 py-3 border-t border-slate-200">{footer}</div>}
    </div>
  </div>
);

export const inputCls = 'w-full h-8 px-2 rounded-md bg-white border border-slate-200 text-[12.5px] text-slate-900 placeholder:text-slate-400 outline-none focus:border-indigo-400';
export const areaCls = 'w-full px-2 py-1.5 rounded-md bg-white border border-slate-200 text-[12.5px] text-slate-900 placeholder:text-slate-400 outline-none focus:border-indigo-400';
export const primaryBtn = 'h-8 px-3 whitespace-nowrap shrink-0 rounded-md bg-indigo-600 hover:bg-indigo-700 text-[12.5px] font-semibold text-white disabled:opacity-40 disabled:cursor-not-allowed';
export const ghostBtn = 'h-8 px-3 whitespace-nowrap shrink-0 rounded-md border border-slate-200 text-[12.5px] text-slate-700 hover:text-slate-900 hover:bg-slate-100 disabled:opacity-40';
export const dangerBtn = 'h-8 px-3 rounded-md border border-red-300 text-[12.5px] text-red-700 hover:bg-red-50';

export const Field: React.FC<{ label: string; hint?: string; children: React.ReactNode; className?: string }> = ({ label, hint, children, className }) => (
  <label className={`block ${className ?? ''}`}>
    <span className="block mb-1 text-[11px] font-medium text-slate-500">{label}</span>
    {children}
    {hint && <span className="block mt-1 text-[10.5px] text-slate-500">{hint}</span>}
  </label>
);

const NodeSelect: React.FC<{ model: CompanyModel; value?: string; onChange: (id: string | undefined) => void; kinds?: NodeKind[]; empty: string; exclude?: string; label?: string }> = ({ model, value, onChange, kinds, empty, exclude, label }) => {
  const options = model.nodes.filter((n) => (!kinds || kinds.includes(n.kind)) && n.id !== exclude).sort((a, b) => a.name.localeCompare(b.name));
  return (
    <select aria-label={label} value={value ?? ''} onChange={(e) => onChange(e.target.value || undefined)} className="w-full h-8 pl-2 text-[12.5px]">
      <option value="">{empty}</option>
      {options.map((n) => (
        <option key={n.id} value={n.id}>
          {n.name} · {NODE_KINDS[n.kind].label}
        </option>
      ))}
    </select>
  );
};

const STATUSES: NodeStatus[] = ['active', 'pilot', 'planned', 'degraded', 'vacant', 'retired'];
const ROLES: AccessRole[] = ['owner', 'admin', 'manager', 'developer', 'employee'];
const PROCESS_KINDS: NodeKind[] = ['task', 'decision', 'approval', 'event'];

const metaToText = (m: Record<string, string>) =>
  Object.entries(m)
    .map(([k, v]) => `${k}: ${v}`)
    .join('\n');
const textToMeta = (t: string) =>
  Object.fromEntries(
    t
      .split('\n')
      .map((l) => l.split(/:(.*)/s).map((x) => x?.trim()))
      .filter(([k, v]) => k && v)
      .slice(0, 30)
      .map(([k, v]) => [k.slice(0, 60), v.slice(0, 300)])
  );

export const PermissionsEditor: React.FC<{ value: Permissions; onChange: (p: Permissions) => void }> = ({ value, onChange }) => {
  const flip = (which: 'view' | 'edit', r: AccessRole) => {
    const has = value[which].includes(r);
    const next = has ? value[which].filter((x) => x !== r) : [...value[which], r];
    // Anyone who can edit can see; owners and admins always can
    const p = which === 'edit' && !has ? { view: [...new Set([...value.view, r])], edit: next } : which === 'view' && has ? { view: next, edit: value.edit.filter((x) => x !== r) } : { ...value, [which]: next };
    onChange({ view: [...new Set(['owner', 'admin', ...p.view])] as AccessRole[], edit: [...new Set(['owner', 'admin', ...p.edit])] as AccessRole[] });
  };
  return (
    <table className="text-[12px]">
      <thead>
        <tr className="text-slate-500">
          <th className="pr-4 text-left font-medium">Role</th>
          <th className="px-3 font-medium">Can view</th>
          <th className="px-3 font-medium">Can edit</th>
        </tr>
      </thead>
      <tbody>
        {ROLES.map((r) => {
          const fixed = r === 'owner' || r === 'admin';
          return (
            <tr key={r}>
              <td className="pr-4 py-0.5 text-slate-700">{MAP_ROLES[r as MapRole].label}</td>
              {(['view', 'edit'] as const).map((w) => (
                <td key={w} className="px-3 text-center">
                  <input type="checkbox" disabled={fixed} checked={fixed || value[w].includes(r)} onChange={() => flip(w, r)} aria-label={`${MAP_ROLES[r as MapRole].label} can ${w}`} />
                </td>
              ))}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
};

export interface EntityFormResult {
  draft: NodeDraft;
  permissions?: Permissions;
}

export function EntityForm({
  model,
  initial,
  canSetPermissions,
  onCancel,
  onSave,
  presetKind,
  presetWorkflowId,
  presetDepartmentId,
}: {
  model: CompanyModel;
  initial?: CompanyNode;
  canSetPermissions: boolean;
  onCancel: () => void;
  onSave: (r: EntityFormResult) => Promise<void>;
  presetKind?: NodeKind;
  presetWorkflowId?: string;
  presetDepartmentId?: string;
}) {
  const [kind, setKind] = useState<NodeKind>(initial?.kind ?? presetKind ?? 'department');
  const [name, setName] = useState(initial?.name ?? '');
  const [description, setDescription] = useState(initial?.description ?? '');
  const [ownerId, setOwnerId] = useState(initial?.ownerId);
  const [departmentId, setDepartmentId] = useState(initial ? (initial.departmentId === initial.id ? undefined : initial.departmentId) : presetDepartmentId);
  const [workflowId, setWorkflowId] = useState(initial?.workflowId ?? presetWorkflowId);
  const [status, setStatus] = useState<NodeStatus>(initial?.status ?? 'active');
  const [meta, setMeta] = useState(metaToText(initial?.metadata ?? {}));
  const [perms, setPerms] = useState<Permissions>(initial?.permissions ?? DEFAULT_PERMISSIONS[kind]);
  const [permsTouched, setPermsTouched] = useState(false);
  const [agent, setAgent] = useState<AgentProfile>(
    initial?.agent ?? { origin: 'in-house', adapter: 'model-provider', provider: '', version: 'v1', purpose: '', triggers: [], scopes: [], connection: 'not-configured', evaluations: [] }
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const systems = useMemo(() => model.nodes.filter((n) => NODE_KINDS[n.kind].cls === 'system'), [model]);

  const save = async () => {
    if (!name.trim()) return setError('Give it a name.');
    if (!description.trim()) return setError('Say in a sentence what it is or does.');
    if (kind === 'agent' && !agent.provider.trim()) return setError('Say which provider or system the agent runs on.');
    setBusy(true);
    setError('');
    try {
      await onSave({
        draft: {
          kind,
          name: name.trim().slice(0, 120),
          description: description.trim().slice(0, 1000),
          ownerId,
          departmentId,
          workflowId: PROCESS_KINDS.includes(kind) ? workflowId : undefined,
          status,
          metadata: textToMeta(meta),
          agent: kind === 'agent' ? { ...agent, triggers: agent.triggers.map((t) => t.trim()).filter(Boolean), scopes: agent.scopes.filter((s) => s.systemId) } : undefined,
        },
        permissions: canSetPermissions && (permsTouched || initial) ? perms : undefined,
      });
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };

  const classes = Object.keys(CLASS_LABELS) as EntityClass[];
  return (
    <Modal
      title={initial ? `Edit ${NODE_KINDS[initial.kind].label.toLowerCase()}` : 'Add to the map'}
      onClose={onCancel}
      wide={kind === 'agent'}
      footer={
        <>
          {error && <span className="mr-auto text-[12px] text-red-700">{error}</span>}
          <button className={ghostBtn} onClick={onCancel}>
            Cancel
          </button>
          <button className={primaryBtn} onClick={save} disabled={busy}>
            {busy ? 'Saving…' : initial ? 'Save changes' : 'Add'}
          </button>
        </>
      }
    >
      <div className="space-y-3">
        {!initial && (
          <div>
            <span className="block mb-1 text-[11px] font-medium text-slate-500">Type</span>
            <div className="space-y-1.5">
              {classes.map((c) => (
                <div key={c} className="flex flex-wrap items-center gap-1">
                  <span className="w-28 shrink-0 text-[10.5px] uppercase tracking-wider" style={{ color: CLASS_COLOURS[c] }}>
                    {CLASS_LABELS[c]}
                  </span>
                  {(Object.keys(NODE_KINDS) as NodeKind[])
                    .filter((k) => NODE_KINDS[k].cls === c && k !== 'board')
                    .map((k) => {
                      const Icon = KIND_ICONS[k];
                      const on = k === kind;
                      return (
                        <button
                          key={k}
                          type="button"
                          aria-pressed={on}
                          onClick={() => {
                            setKind(k);
                            if (!permsTouched) setPerms(DEFAULT_PERMISSIONS[k]);
                          }}
                          className="inline-flex items-center gap-1 h-6 px-2 rounded border text-[11.5px]"
                          style={on ? { color: CLASS_COLOURS[c], borderColor: tint(CLASS_COLOURS[c], 53), background: tint(CLASS_COLOURS[c], 9) } : { color: 'var(--map-neutral)', borderColor: 'var(--map-card-border)' }}
                        >
                          <Icon className="w-3 h-3" />
                          {NODE_KINDS[k].label}
                        </button>
                      );
                    })}
                </div>
              ))}
            </div>
          </div>
        )}
        <div className="grid grid-cols-2 gap-3">
          <Field label="Name">
            <input autoFocus className={inputCls} value={name} onChange={(e) => setName(e.target.value)} maxLength={120} placeholder={kind === 'employee' ? 'Full name' : 'Name'} />
          </Field>
          <Field label="Status">
            <select value={status} onChange={(e) => setStatus(e.target.value as NodeStatus)} className="w-full h-8 pl-2 text-[12.5px]">
              {STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <Field label="What it is or does">
          <textarea className={areaCls} rows={2} value={description} onChange={(e) => setDescription(e.target.value)} maxLength={1000} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Owner">
            <NodeSelect label="Owner" model={model} value={ownerId} onChange={setOwnerId} kinds={['employee', 'role', 'department', 'team']} empty="No owner" exclude={initial?.id} />
          </Field>
          {kind !== 'department' && kind !== 'company' && (
            <Field label="Department">
              <NodeSelect label="Department" model={model} value={departmentId} onChange={setDepartmentId} kinds={['department']} empty="None" />
            </Field>
          )}
          {PROCESS_KINDS.includes(kind) && (
            <Field label="Workflow">
              <NodeSelect label="Workflow" model={model} value={workflowId} onChange={setWorkflowId} kinds={['workflow']} empty="None" />
            </Field>
          )}
        </div>

        {kind === 'agent' && (
          <div className="rounded-lg border border-violet-200 bg-violet-50/60 p-3 space-y-3">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-violet-700">AI agent</div>
            <div className="grid grid-cols-4 gap-3">
              <Field label="Origin">
                <select value={agent.origin} onChange={(e) => setAgent({ ...agent, origin: e.target.value as AgentProfile['origin'] })} className="w-full h-8 pl-2 text-[12.5px]">
                  <option value="in-house">In-house</option>
                  <option value="external">External</option>
                </select>
              </Field>
              <Field label="Connects through">
                <select value={agent.adapter} onChange={(e) => setAgent({ ...agent, adapter: e.target.value as AgentProfile['adapter'] })} className="w-full h-8 pl-2 text-[12.5px]">
                  {Object.values(ADAPTERS).map((a) => (
                    <option key={a.kind} value={a.kind}>
                      {a.label}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Provider">
                <input className={inputCls} value={agent.provider} onChange={(e) => setAgent({ ...agent, provider: e.target.value })} placeholder="e.g. Anthropic, a vendor" />
              </Field>
              <Field label="Version">
                <input className={inputCls} value={agent.version} onChange={(e) => setAgent({ ...agent, version: e.target.value })} />
              </Field>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Purpose">
                <input className={inputCls} value={agent.purpose} onChange={(e) => setAgent({ ...agent, purpose: e.target.value })} />
              </Field>
              <Field label="Model (optional)">
                <input className={inputCls} value={agent.model ?? ''} onChange={(e) => setAgent({ ...agent, model: e.target.value || undefined })} />
              </Field>
              <Field label="Triggers" hint="One per line: what starts it">
                <textarea className={areaCls} rows={2} value={agent.triggers.map((t) => model.nodes.find((n) => n.id === t)?.name ?? t).join('\n')} onChange={(e) => setAgent({ ...agent, triggers: e.target.value.split('\n').map((t) => model.nodes.find((n) => n.name === t.trim())?.id ?? t) })} />
              </Field>
              <Field label="Escalates to" hint="Who takes over when it can't or mustn't act">
                <NodeSelect label="Escalates to" model={model} value={agent.escalatesTo} onChange={(id) => setAgent({ ...agent, escalatesTo: id })} kinds={['employee', 'role', 'team']} empty="No one (flagged as a risk)" />
              </Field>
            </div>
            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="text-[11px] font-medium text-slate-500">Scopes: the most it may ever reach</span>
                <button type="button" className="inline-flex items-center gap-1 text-[11.5px] text-indigo-700 hover:underline" onClick={() => setAgent({ ...agent, scopes: [...agent.scopes, { systemId: '', access: 'read', detail: '' }] })}>
                  <Plus className="w-3 h-3" /> Add scope
                </button>
              </div>
              {agent.scopes.length === 0 && <p className="text-[11.5px] text-slate-500">No access to any system yet.</p>}
              {agent.scopes.map((s, i) => (
                <div key={i} className="flex gap-2 mb-1.5">
                  <select aria-label="System" value={s.systemId} onChange={(e) => setAgent({ ...agent, scopes: agent.scopes.map((x, j) => (j === i ? { ...x, systemId: e.target.value } : x)) })} className="w-56 h-8 pl-2 text-[12.5px]">
                    <option value="">Pick a system</option>
                    {systems.map((n) => (
                      <option key={n.id} value={n.id}>
                        {n.name}
                      </option>
                    ))}
                  </select>
                  <select aria-label="Access" value={s.access} onChange={(e) => setAgent({ ...agent, scopes: agent.scopes.map((x, j) => (j === i ? { ...x, access: e.target.value as 'read' | 'write' } : x)) })} className="w-24 h-8 pl-2 text-[12.5px]">
                    <option value="read">read</option>
                    <option value="write">write</option>
                  </select>
                  <input aria-label="What exactly" className={inputCls} placeholder="What exactly, e.g. refunds up to £250" value={s.detail} onChange={(e) => setAgent({ ...agent, scopes: agent.scopes.map((x, j) => (j === i ? { ...x, detail: e.target.value } : x)) })} />
                  <button type="button" aria-label="Remove scope" className="p-1.5 text-slate-500 hover:text-red-700" onClick={() => setAgent({ ...agent, scopes: agent.scopes.filter((_, j) => j !== i) })}>
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
            <p className="text-[11px] text-slate-500">Connecting the agent and testing it come later (Phases 3–4). Until then it shows as not configured.</p>
          </div>
        )}

        <Field label="Details" hint='Optional, one per line as "Label: value"'>
          <textarea className={areaCls} rows={2} value={meta} onChange={(e) => setMeta(e.target.value)} placeholder="e.g. Contains: personal data" />
        </Field>
        {canSetPermissions && (
          <details className="rounded-md border border-slate-200 px-3 py-2" onToggle={() => setPermsTouched(true)}>
            <summary className="text-[12px] text-slate-700 cursor-pointer">Who can view and edit it</summary>
            <div className="mt-2">
              <PermissionsEditor value={perms} onChange={(p) => (setPerms(p), setPermsTouched(true))} />
            </div>
          </details>
        )}
      </div>
    </Modal>
  );
}

export interface EdgeFormResult {
  draft: EdgeDraft;
  permissions?: Permissions;
}

export function EdgeForm({
  model,
  initial,
  source,
  target,
  canSetPermissions,
  onCancel,
  onSave,
}: {
  model: CompanyModel;
  initial?: CompanyEdge;
  source: string;
  target: string;
  canSetPermissions: boolean;
  onCancel: () => void;
  onSave: (r: EdgeFormResult) => Promise<void>;
}) {
  const [ends, setEnds] = useState({ source, target });
  const [kind, setKind] = useState<EdgeKind>(initial?.kind ?? guessKind(model, source, target));
  const [label, setLabel] = useState(initial?.label ?? '');
  const [description, setDescription] = useState(initial?.description ?? '');
  const [data, setData] = useState((initial?.data ?? []).join(', '));
  const [trigger, setTrigger] = useState(initial?.trigger ?? '');
  const [frequency, setFrequency] = useState(initial?.frequency ?? '');
  const [access, setAccess] = useState<CompanyEdge['access']>(initial?.access ?? 'read');
  const [perms, setPerms] = useState<Permissions>(initial?.permissions ?? DEFAULT_EDGE_PERMISSIONS[kind]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const name = (id: string) => model.nodes.find((n) => n.id === id)?.name ?? id;

  const save = async () => {
    setBusy(true);
    setError('');
    try {
      await onSave({
        draft: { ...ends, kind, label, description, data: data.split(',').map((d) => d.trim()).filter(Boolean), trigger, frequency, access: kind === 'access' ? access : undefined },
        permissions: canSetPermissions ? perms : undefined,
      });
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };

  return (
    <Modal
      title={initial ? 'Edit link' : 'Link two items'}
      onClose={onCancel}
      footer={
        <>
          {error && <span className="mr-auto text-[12px] text-red-700">{error}</span>}
          <button className={ghostBtn} onClick={onCancel}>
            Cancel
          </button>
          <button className={primaryBtn} onClick={save} disabled={busy}>
            {busy ? 'Saving…' : initial ? 'Save changes' : 'Link'}
          </button>
        </>
      }
    >
      <div className="space-y-3">
        <div className="flex items-center gap-2 text-[12.5px] text-slate-800">
          <span className="truncate">{name(ends.source)}</span>
          <span className="text-slate-500">→</span>
          <span className="truncate">{name(ends.target)}</span>
          {!initial && (
            <button type="button" onClick={() => setEnds({ source: ends.target, target: ends.source })} className="ml-auto inline-flex items-center gap-1 text-[11.5px] text-indigo-700 hover:underline">
              <ArrowLeftRight className="w-3 h-3" /> Swap direction
            </button>
          )}
        </div>
        <Field label="Relationship">
          <select
            value={kind}
            disabled={!!initial}
            onChange={(e) => {
              setKind(e.target.value as EdgeKind);
              setPerms(DEFAULT_EDGE_PERMISSIONS[e.target.value as EdgeKind]);
            }}
            className="w-full h-8 pl-2 text-[12.5px]"
          >
            {(Object.keys(EDGE_KINDS) as EdgeKind[]).map((k) => (
              <option key={k} value={k}>
                {EDGE_KINDS[k].label}: {EDGE_KINDS[k].blurb}
              </option>
            ))}
          </select>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Label" hint={kind === 'control' ? 'For a decision branch, e.g. "Yes"' : undefined}>
            <input className={inputCls} value={label} onChange={(e) => setLabel(e.target.value)} maxLength={60} />
          </Field>
          {kind === 'access' ? (
            <Field label="Access">
              <select value={access} onChange={(e) => setAccess(e.target.value as CompanyEdge['access'])} className="w-full h-8 pl-2 text-[12.5px]">
                <option value="read">read</option>
                <option value="write">write</option>
                <option value="read-write">read & write</option>
              </select>
            </Field>
          ) : (
            <Field label="Data exchanged" hint="Comma-separated">
              <input className={inputCls} value={data} onChange={(e) => setData(e.target.value)} />
            </Field>
          )}
          <Field label="Trigger">
            <input className={inputCls} value={trigger} onChange={(e) => setTrigger(e.target.value)} placeholder="What makes it happen" />
          </Field>
          <Field label="Frequency">
            <input className={inputCls} value={frequency} onChange={(e) => setFrequency(e.target.value)} placeholder="e.g. Daily, per request" />
          </Field>
        </div>
        <Field label="Notes">
          <textarea className={areaCls} rows={2} value={description} onChange={(e) => setDescription(e.target.value)} />
        </Field>
        {canSetPermissions && (
          <details className="rounded-md border border-slate-200 px-3 py-2">
            <summary className="text-[12px] text-slate-700 cursor-pointer">Who can view and edit it</summary>
            <div className="mt-2">
              <PermissionsEditor value={perms} onChange={setPerms} />
            </div>
          </details>
        )}
      </div>
    </Modal>
  );
}

// A sensible first guess from what is being linked; the person can change it
function guessKind(model: CompanyModel, source: string, target: string): EdgeKind {
  const s = model.nodes.find((n) => n.id === source);
  const t = model.nodes.find((n) => n.id === target);
  if (!s || !t) return 'task';
  const cls = (n: CompanyNode) => NODE_KINDS[n.kind].cls;
  if (t.kind === 'role' && (s.kind === 'employee' || s.kind === 'agent')) return 'assignment';
  if ((cls(s) === 'human' || cls(s) === 'agent') && cls(t) === 'system') return 'access';
  if ((cls(s) === 'human' || cls(s) === 'agent') && cls(t) === 'process') return 'task';
  if (cls(s) === 'process' && cls(t) === 'process') return 'control';
  if (cls(s) === 'org' || cls(t) === 'org' || (cls(s) === 'human' && cls(t) === 'human')) return 'reporting';
  return 'data';
}

export function ConfirmDialog({ title, body, confirm, danger, onCancel, onConfirm }: { title: string; body: React.ReactNode; confirm: string; danger?: boolean; onCancel: () => void; onConfirm: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  return (
    <Modal
      title={title}
      onClose={onCancel}
      footer={
        <>
          {error && <span className="mr-auto text-[12px] text-red-700">{error}</span>}
          <button className={ghostBtn} onClick={onCancel}>
            Cancel
          </button>
          <button
            autoFocus
            className={danger ? dangerBtn : primaryBtn}
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await onConfirm();
              } catch (e) {
                setError((e as Error).message);
                setBusy(false);
              }
            }}
          >
            {busy ? 'Working…' : confirm}
          </button>
        </>
      }
    >
      <div className="text-[12.5px] leading-relaxed text-slate-700">{body}</div>
    </Modal>
  );
}
