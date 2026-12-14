// The right-hand inspector: everything the model knows about the selected node or relationship. Sections with no data
// say so and say what will fill them; nothing here is estimated or made up.
import React, { useContext } from 'react';
import { AlertDot } from './Popup';
import { BrokenContext } from './MapNodes';
import { ArrowRight, Check, CircleAlert, History, Info, Lock, Pencil, Plus, Trash2, X } from 'lucide-react';
import {
  CONNECTION_LABELS,
  EDGE_KINDS,
  NODE_KINDS,
  VERIFICATION_LABELS,
  inputsOutputs,
  neighbours,
  nodeById,
  structuralFindings,
  type CompanyEdge,
  type CompanyModel,
  type CompanyNode,
  type EdgeKind,
  type Permissions,
  type Provenance,
  type Verification,
} from '../../lib/companyModel';
import { ADAPTERS } from '../../lib/agentAdapters';
import { changedFields, type ChangeSet } from '../../lib/modelChanges';
import { CLASS_COLOURS, CONNECTION_COLOURS, EDGE_STYLES, KIND_ICONS, NEUTRAL, STATUS_COLOURS, VERIFICATION_COLOURS, tint } from './mapTheme';

export type Selection = { type: 'node'; id: string } | { type: 'edge'; id: string } | null;

// What the person may do to the selected item, decided by MapCanvas from their role and the item's permissions
export interface InspectorActions {
  canEdit: boolean;
  onEdit: () => void;
  onDelete: () => void;
  onVerify: (v: Verification) => void;
  // "Add action" on a department, team, role or person; "Edit action" on an action (src/lib/actions.ts)
  onAction?: () => void;
  actionLabel?: string;
  // A person or AI agent: give them a task (a board task or the agent's Tasks)
  onDelegate?: () => void;
  // Someone on the map without a Corprax account yet
  onInvite?: () => void;
}

interface Props {
  model: CompanyModel;
  selection: Selection;
  onSelect: (s: Selection) => void;
  onClose: () => void;
  actions?: InspectorActions;
  // The change sets that touched this item; null when the person's role can't read history
  history: ChangeSet[] | null;
  // Where permissions are enforced: 'server' for a company's own map, 'none' for the demo and browser-only maps
  enforcement: 'server' | 'none';
}

const Section: React.FC<{ title: string; children: React.ReactNode; right?: React.ReactNode }> = ({ title, children, right }) => (
  <section className="px-4 py-3 border-t border-slate-200">
    <div className="flex items-center justify-between mb-2">
      <h3 className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-500">{title}</h3>
      {right}
    </div>
    {children}
  </section>
);

const Row: React.FC<{ k: string; children: React.ReactNode; mono?: boolean }> = ({ k, children, mono }) => (
  <div className="flex gap-3 py-0.5 text-[12px]">
    <div className="w-24 shrink-0 text-slate-500">{k}</div>
    <div className={`min-w-0 flex-1 text-slate-800 break-words ${mono ? 'font-mono text-[11px]' : ''}`}>{children}</div>
  </div>
);

const Chip: React.FC<{ colour: string; children: React.ReactNode; title?: string }> = ({ colour, children, title }) => (
  <span title={title} className="inline-flex items-center gap-1 px-1.5 py-px rounded border text-[10.5px] font-medium" style={{ color: colour, borderColor: tint(colour, 33), background: tint(colour, 7) }}>
    {children}
  </span>
);

const Empty: React.FC<{ children: React.ReactNode }> = ({ children }) => <p className="text-[11.5px] leading-relaxed text-slate-500">{children}</p>;

const NodeLink: React.FC<{ node: CompanyNode; onSelect: Props['onSelect'] }> = ({ node, onSelect }) => {
  const Icon = KIND_ICONS[node.kind];
  return (
    <button onClick={() => onSelect({ type: 'node', id: node.id })} className="inline-flex items-center gap-1.5 max-w-full text-left text-slate-800 hover:text-slate-900 hover:underline underline-offset-2">
      <Icon className="w-3.5 h-3.5 shrink-0" style={{ color: CLASS_COLOURS[NODE_KINDS[node.kind].cls] }} />
      <span className="truncate">{node.name}</span>
    </button>
  );
};

const VerificationLine: React.FC<{ v: Verification; source: Provenance; confirmedBy?: string; confirmedAt?: string }> = ({ v, source, confirmedBy, confirmedAt }) => (
  <>
    <Row k="Verification">
      <Chip colour={VERIFICATION_COLOURS[v]}>{VERIFICATION_LABELS[v]}</Chip>
      {v === 'confirmed' && confirmedBy && (
        <span className="ml-1.5 text-[11px] text-slate-500">
          by {confirmedBy}
          {confirmedAt ? `, ${new Date(confirmedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}` : ''}
        </span>
      )}
    </Row>
    <Row k="Source">
      {source.label}
      {source.confidence !== undefined && <span className="text-slate-500"> · {Math.round(source.confidence * 100)}% extraction confidence</span>}
      {source.evidence && <div className="mt-1 pl-2 border-l-2 border-slate-200 text-[11.5px] italic text-slate-500">“{source.evidence}”</div>}
    </Row>
  </>
);

function HistorySection({ model, history, id }: { model: CompanyModel; history: ChangeSet[] | null; id: string }) {
  return (
    <Section title="History" right={<History className="w-3.5 h-3.5 text-slate-400" />}>
      {history === null ? (
        <Empty>Change history is visible to owners and administrators.</Empty>
      ) : history.length === 0 ? (
        <Empty>{model.demo ? 'The demo company has no history.' : 'No recorded changes yet.'}</Empty>
      ) : (
        <ol className="space-y-2">
          {history.slice(0, 20).map((c) => {
            const op = c.ops.find((o) => o.id === id)!;
            const what = !op.before ? 'Added' : !op.after ? 'Deleted' : `Changed ${changedFields(op).join(', ') || 'details'}`;
            return (
              <li key={c.id} className="text-[11.5px] leading-snug">
                <div className="text-slate-700">{what}</div>
                <div className="text-slate-500">
                  {c.actorName} · {new Date(c.at).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })} · v{c.version}
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </Section>
  );
}

const PermissionsBlock: React.FC<{ p: Permissions; enforcement: Props['enforcement'] }> = ({ p, enforcement }) => (
  <>
    <Row k="Can view">
      <div className="flex flex-wrap gap-1">{p.view.map((r) => <Chip key={r} colour={NEUTRAL}>{r}</Chip>)}</div>
    </Row>
    <Row k="Can edit">
      <div className="flex flex-wrap gap-1">{p.edit.map((r) => <Chip key={r} colour={NEUTRAL}>{r}</Chip>)}</div>
    </Row>
    <p className="mt-1.5 flex items-start gap-1.5 text-[11px] text-slate-500">
      <Lock className="w-3 h-3 mt-0.5 shrink-0" />
      {enforcement === 'server'
        ? 'Enforced by Corprax for everyone at your company: others cannot see or change it beyond this.'
        : 'Not enforced here: this map is the demo or kept in this browser only.'}
    </p>
  </>
);

const EdgeKindChip: React.FC<{ kind: EdgeKind }> = ({ kind }) => <Chip colour={EDGE_STYLES[kind].colour}>{EDGE_KINDS[kind].label}</Chip>;

function NodeInspector({ model, node, onSelect, history, enforcement }: { model: CompanyModel; node: CompanyNode; onSelect: Props['onSelect'] } & Pick<Props, 'history' | 'enforcement'>) {
  const owner = nodeById(model, node.ownerId);
  const dept = nodeById(model, node.departmentId);
  const wf = nodeById(model, node.workflowId);
  const { inputs, outputs } = inputsOutputs(model, node.id);
  const nb = neighbours(model, node.id);
  const findings = structuralFindings(model, node.id);
  const relations = [...nb.outgoing.map((x) => ({ ...x, dir: 'out' as const })), ...nb.incoming.map((x) => ({ ...x, dir: 'in' as const }))];
  const byKind = new Map<EdgeKind, typeof relations>();
  for (const r of relations) byKind.set(r.edge.kind, [...(byKind.get(r.edge.kind) ?? []), r]);
  const agent = node.agent;
  const meta = Object.entries(node.metadata);

  return (
    <>
      <Section title="Purpose">
        <p className="text-[12.5px] leading-relaxed text-slate-700">{node.description}</p>
      </Section>

      <Section title="Details">
        <Row k="ID" mono>
          {node.id}
        </Row>
        <Row k="Owner">{owner ? <NodeLink node={owner} onSelect={onSelect} /> : <span className="text-slate-500">None recorded</span>}</Row>
        {dept && dept.id !== node.id && <Row k="Department">{<NodeLink node={dept} onSelect={onSelect} />}</Row>}
        {wf && <Row k="Workflow">{<NodeLink node={wf} onSelect={onSelect} />}</Row>}
        <Row k="Status">
          <Chip colour={STATUS_COLOURS[node.status]}>{node.status}</Chip>
        </Row>
        <VerificationLine v={node.verification} source={node.source} confirmedBy={node.confirmedBy} confirmedAt={node.confirmedAt} />
        <Row k="Updated">{new Date(node.updatedAt).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}</Row>
      </Section>

      {agent && (
        <Section title="Agent">
          <Row k="Origin">{agent.origin === 'in-house' ? 'In-house' : 'External'}</Row>
          <Row k="Adapter">
            {ADAPTERS[agent.adapter].label}
            <div className="text-[11px] text-slate-500 mt-0.5">{ADAPTERS[agent.adapter].blurb}</div>
          </Row>
          <Row k="Provider">
            {agent.provider}
            {agent.model ? ` · ${agent.model}` : ''}
          </Row>
          <Row k="Version">{agent.version}</Row>
          <Row k="Purpose">{agent.purpose}</Row>
          <Row k="Triggers">
            <div className="flex flex-col gap-0.5">
              {agent.triggers.map((t) => {
                const tn = nodeById(model, t);
                return <div key={t}>{tn ? <NodeLink node={tn} onSelect={onSelect} /> : t}</div>;
              })}
            </div>
          </Row>
          <Row k="Escalates to">
            {nodeById(model, agent.escalatesTo) ? <NodeLink node={nodeById(model, agent.escalatesTo)!} onSelect={onSelect} /> : <span className="text-amber-700">No escalation path</span>}
          </Row>
          <div className="mt-2 mb-1 text-[11px] text-slate-500">Granted scopes (the most it may ever reach)</div>
          <div className="rounded border border-slate-200 divide-y divide-slate-100">
            {agent.scopes.map((s) => {
              const sys = nodeById(model, s.systemId);
              return (
                <div key={s.systemId + s.detail} className="px-2 py-1.5 text-[11.5px]">
                  <div className="flex items-center justify-between gap-2">
                    {sys ? <NodeLink node={sys} onSelect={onSelect} /> : s.systemId}
                    <Chip colour={s.access === 'write' ? 'var(--map-v-inferred)' : 'var(--map-v-confirmed)'}>{s.access}</Chip>
                  </div>
                  <div className="text-slate-500 mt-0.5">{s.detail}</div>
                </div>
              );
            })}
          </div>
          <div className="mt-3 rounded-md border border-slate-200 bg-slate-50 p-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[11.5px] text-slate-700">Connection</span>
              <Chip colour={CONNECTION_COLOURS[agent.connection]}>{CONNECTION_LABELS[agent.connection]}</Chip>
            </div>
            <p className="mt-1.5 text-[11px] leading-relaxed text-slate-500">
              {model.demo ? 'Demo agents are never connected. ' : ''}Connecting needs: {ADAPTERS[agent.adapter].serverRequires.join('; ')}. Credentials are held on the server only (Phase {ADAPTERS[agent.adapter].phase === 3 ? '3–4' : ADAPTERS[agent.adapter].phase}).
            </p>
            <div className="mt-2 flex gap-1.5">
              <button disabled className="px-2 py-1 rounded text-[11px] border border-slate-200 text-slate-500 cursor-not-allowed" title="Needs server-side credentials: Phase 4">
                Connect
              </button>
              <button disabled className="px-2 py-1 rounded text-[11px] border border-slate-200 text-slate-500 cursor-not-allowed" title="The agent simulator arrives in Phase 3">
                Test in simulator
              </button>
            </div>
          </div>
          <div className="mt-2 text-[11px] text-slate-500">
            Evaluations: {agent.evaluations.length === 0 ? 'none run. Scores appear only after real test runs, labelled simulated or production.' : agent.evaluations.length}
          </div>
        </Section>
      )}

      <Section title="Inputs and outputs">
        {inputs.length === 0 && outputs.length === 0 ? (
          <Empty>No work or data flows in or out on the map.</Empty>
        ) : (
          <div className="grid grid-cols-2 gap-3 text-[11.5px]">
            <div>
              <div className="text-slate-500 mb-1">In</div>
              {inputs.length ? inputs.map((x) => <div key={x.edge.id} className="py-0.5"><NodeLink node={x.node} onSelect={onSelect} /></div>) : <span className="text-slate-400">—</span>}
            </div>
            <div>
              <div className="text-slate-500 mb-1">Out</div>
              {outputs.length ? outputs.map((x) => <div key={x.edge.id} className="py-0.5"><NodeLink node={x.node} onSelect={onSelect} /></div>) : <span className="text-slate-400">—</span>}
            </div>
          </div>
        )}
      </Section>

      <Section title={`Connections · ${relations.length}`}>
        {relations.length === 0 ? (
          <Empty>Not connected to anything yet.</Empty>
        ) : (
          <div className="space-y-2.5">
            {[...byKind.entries()].map(([kind, rs]) => (
              <div key={kind}>
                <div className="mb-1">
                  <EdgeKindChip kind={kind} />
                </div>
                {rs.map((r) => (
                  <div key={r.edge.id + r.dir} className="group flex items-center gap-2 py-0.5 text-[11.5px]">
                    <span className="w-16 shrink-0 text-slate-500 truncate">{r.edge.label ?? (r.dir === 'out' ? 'to' : 'from')}</span>
                    <span className="text-slate-400">{r.dir === 'out' ? '→' : '←'}</span>
                    <span className="min-w-0 flex-1 truncate">
                      <NodeLink node={r.node} onSelect={onSelect} />
                    </span>
                    <button onClick={() => onSelect({ type: 'edge', id: r.edge.id })} className="shrink-0 opacity-0 group-hover:opacity-100 text-[10.5px] text-slate-500 hover:text-slate-900">
                      inspect
                    </button>
                  </div>
                ))}
              </div>
            ))}
          </div>
        )}
      </Section>

      <Section title="Risks · structural checks">
        {findings.length === 0 ? (
          <Empty>No structural issues found.</Empty>
        ) : (
          <ul className="space-y-1">
            {findings.map((f) => (
              <li key={f.text} className="flex items-start gap-1.5 text-[11.5px] leading-snug">
                {f.level === 'warn' ? <CircleAlert className="w-3.5 h-3.5 mt-px shrink-0 text-amber-400" /> : <Info className="w-3.5 h-3.5 mt-px shrink-0 text-slate-500" />}
                <span className="text-slate-700">{f.text}</span>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-2 text-[10.5px] text-slate-400">Read from how the map is connected, not from live data.</p>
      </Section>

      <Section title="Permissions">
        <PermissionsBlock p={node.permissions} enforcement={enforcement} />
      </Section>

      {meta.length > 0 && (
        <Section title="Metadata">
          {meta.map(([k, v]) => (
            <Row key={k} k={k}>
              {v}
            </Row>
          ))}
        </Section>
      )}

      <Section title="Activity and performance">
        <Empty>No activity recorded. Live activity and performance need connected systems (Phase 4); simulation results arrive with the simulator (Phase 3).</Empty>
      </Section>

      <HistorySection model={model} history={history} id={node.id} />
    </>
  );
}

function EdgeInspector({ model, edge, onSelect, history, enforcement }: { model: CompanyModel; edge: CompanyEdge; onSelect: Props['onSelect'] } & Pick<Props, 'history' | 'enforcement'>) {
  const from = nodeById(model, edge.source)!;
  const to = nodeById(model, edge.target)!;
  return (
    <>
      <Section title="Direction">
        <div className="flex items-center gap-2 text-[12.5px]">
          <NodeLink node={from} onSelect={onSelect} />
          <ArrowRight className="w-3.5 h-3.5 shrink-0" style={{ color: EDGE_STYLES[edge.kind].colour }} />
          <NodeLink node={to} onSelect={onSelect} />
        </div>
        {edge.description && <p className="mt-2 text-[12px] leading-relaxed text-slate-700">{edge.description}</p>}
      </Section>
      <Section title="Relationship">
        <Row k="Type">
          <EdgeKindChip kind={edge.kind} />
          <div className="text-[11px] text-slate-500 mt-0.5">{EDGE_KINDS[edge.kind].blurb}</div>
        </Row>
        {edge.label && <Row k="Label">{edge.label}</Row>}
        {edge.access && <Row k="Access">{edge.access}</Row>}
        <Row k="Data">
          {edge.data?.length ? <div className="flex flex-wrap gap-1">{edge.data.map((d) => <Chip key={d} colour="var(--map-e-data)">{d}</Chip>)}</div> : <span className="text-slate-500">Not recorded</span>}
        </Row>
        <Row k="Trigger">{edge.trigger ?? <span className="text-slate-500">Not recorded</span>}</Row>
        <Row k="Frequency">{edge.frequency ?? <span className="text-slate-500">Not recorded</span>}</Row>
        <Row k="Depends on">
          {edge.dependencies?.length ? (
            <div className="flex flex-col gap-0.5">
              {edge.dependencies.map((d) => {
                const dn = nodeById(model, d);
                return <div key={d}>{dn ? <NodeLink node={dn} onSelect={onSelect} /> : d}</div>;
              })}
            </div>
          ) : (
            <span className="text-slate-500">Nothing recorded</span>
          )}
        </Row>
        <Row k="ID" mono>
          {edge.id}
        </Row>
      </Section>
      <Section title="Verification">
        <VerificationLine v={edge.verification} source={edge.provenance} confirmedBy={edge.confirmedBy} confirmedAt={edge.confirmedAt} />
      </Section>
      <Section title="Permissions">
        <PermissionsBlock p={edge.permissions} enforcement={enforcement} />
      </Section>
      <Section title="Activity">
        <Empty>No traffic recorded. Volumes and timings need connected systems (Phase 4).</Empty>
      </Section>
      <HistorySection model={model} history={history} id={edge.id} />
    </>
  );
}

export const Inspector: React.FC<Props> = ({ model, selection, onSelect, onClose, actions, history, enforcement }) => {
  const node = selection?.type === 'node' ? nodeById(model, selection.id) : undefined;
  const missing = useContext(BrokenContext).get(node?.id ?? '');
  const edge = selection?.type === 'edge' ? model.edges.find((e) => e.id === selection.id) : undefined;
  if (!node && !edge) return null;

  const colour = node ? CLASS_COLOURS[NODE_KINDS[node.kind].cls] : EDGE_STYLES[edge!.kind].colour;
  const Icon = node ? KIND_ICONS[node.kind] : ArrowRight;
  const title = node ? node.name : `${nodeById(model, edge!.source)?.name} → ${nodeById(model, edge!.target)?.name}`;
  const kicker = node ? NODE_KINDS[node.kind].label : EDGE_KINDS[edge!.kind].label;

  return (
    <aside aria-label="Inspector" className="w-[340px] shrink-0 h-full flex flex-col border-l border-slate-200 bg-white">
      <header className="px-4 pt-3 pb-3 flex items-start gap-3">
        <div className="shrink-0 w-9 h-9 rounded-md grid place-items-center" style={{ background: tint(colour, 12), color: colour }}>
          <Icon className="w-4.5 h-4.5" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-[10.5px] font-semibold uppercase tracking-wider" style={{ color: colour }}>
            {kicker}
          </div>
          <h2 className="text-[14px] font-semibold text-slate-900 leading-snug break-words">{title}</h2>
          {model.demo && <div className="mt-1 text-[10.5px] text-amber-700">Demo data · fictional</div>}
          {node?.kind === 'employee' && !node.metadata.AccountUid && (
            <div className="mt-1 inline-flex items-center gap-1.5 text-[11px] text-amber-700">
              Not on Corprax yet
              {actions?.onInvite && (
                <button onClick={actions.onInvite} className="underline underline-offset-2 hover:text-amber-900">
                  Invite
                </button>
              )}
            </div>
          )}
          {actions?.canEdit && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {actions.onDelegate && (
                <button onClick={actions.onDelegate} className="inline-flex items-center gap-1 h-6 px-2 rounded bg-emerald-600 text-[11px] text-white hover:bg-emerald-700">
                  <Plus className="w-3 h-3" /> Give a task
                </button>
              )}
              {actions.onAction && (
                <button onClick={actions.onAction} className="inline-flex items-center gap-1 h-6 px-2 rounded bg-indigo-600 text-[11px] text-white hover:bg-indigo-700">
                  <Plus className="w-3 h-3" /> {actions.actionLabel}
                </button>
              )}
              <button onClick={actions.onEdit} className="inline-flex items-center gap-1 h-6 px-2 rounded border border-slate-200 text-[11px] text-slate-700 hover:text-slate-900 hover:bg-slate-100">
                <Pencil className="w-3 h-3" /> Edit
              </button>
              {(node?.verification ?? edge?.verification) !== 'confirmed' && (
                <button onClick={() => actions.onVerify('confirmed')} className="inline-flex items-center gap-1 h-6 px-2 rounded border border-emerald-300 text-[11px] text-emerald-700 hover:bg-emerald-50">
                  <Check className="w-3 h-3" /> Confirm
                </button>
              )}
              {(node?.verification ?? edge?.verification) !== 'outdated' && (
                <button onClick={() => actions.onVerify('outdated')} className="h-6 px-2 rounded border border-slate-200 text-[11px] text-slate-500 hover:text-slate-900 hover:bg-slate-100">
                  Mark outdated
                </button>
              )}
              <button onClick={actions.onDelete} className="inline-flex items-center gap-1 h-6 px-2 rounded border border-red-300 text-[11px] text-red-700 hover:bg-red-50">
                <Trash2 className="w-3 h-3" /> Delete
              </button>
            </div>
          )}
        </div>
        <button onClick={onClose} aria-label="Close inspector" className="shrink-0 p-1 rounded text-slate-500 hover:text-slate-900 hover:bg-slate-100">
          <X className="w-4 h-4" />
        </button>
      </header>
      {node && missing && (
        // What stops it working, from the same check as the red marks (src/lib/flowHealth.ts)
        <div className="mx-4 mb-3 flex items-start gap-2 rounded-md border border-rose-200 bg-rose-50 px-2.5 py-2 text-[12px] text-rose-900">
          <AlertDot size={15} title="To fix" />
          <span>
            {NODE_KINDS[node.kind].cls === 'system'
              ? `${node.name} isn’t connected, so nothing can use it yet. Connect it under Connections.`
              : `${missing.join(', ')} ${missing.length === 1 ? 'isn’t' : 'aren’t'} connected, so this can’t run. Connect ${missing.length === 1 ? 'it' : 'them'} under Connections.`}
          </span>
        </div>
      )}
      <div className="flex-1 overflow-y-auto pb-6">
        {node ? <NodeInspector model={model} node={node} onSelect={onSelect} history={history} enforcement={enforcement} /> : <EdgeInspector model={model} edge={edge!} onSelect={onSelect} history={history} enforcement={enforcement} />}
      </div>
    </aside>
  );
};
