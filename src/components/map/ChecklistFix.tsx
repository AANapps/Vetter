// A fix for every checklist item (user, 2026-12-03): each item that isn't ok has Fix, which opens a small pop-up to
// correct it there and then: connect a tool (the Connections form, tested for real), put a named tool on the map,
// write an agent's instructions, choose its hand-over or tools, test it, ask for or give approval, add what starts an
// automation, or choose who does a step. Every change is a normal map change, so the checklist updates at once.
import React, { useState } from 'react';
import { NODE_KINDS, nodeById, type AgentProfile, type CompanyModel, type CompanyNode } from '../../lib/companyModel';
import { addEdgeOp, addNodeOp, createEdge, createNode, deleteEdgeOp, updateNodeOp, type ChangeOp } from '../../lib/modelChanges';
import type { MapStore } from '../../lib/modelStore';
import type { CheckItem, Fix } from '../../lib/flowHealth';
import { Popup } from './Popup';
import { ghostBtn, primaryBtn } from './EntityForms';
import { ConnectToolDialog } from './Phase4Areas';

export interface FixContext {
  model: CompanyModel;
  store: MapStore;
  canEdit: boolean;
  isAdmin: boolean;
  commit: (ops: ChangeOp[], summary?: string) => Promise<unknown>;
  // Open the agent's tests (Simulations)
  onTest: (agentId: string) => void;
  // In the Agent Studio, changes to the agent being edited go into its form (saved with it) instead of the map
  editAgent?: (agentId: string, patch: Partial<AgentProfile>) => boolean;
}

const people = (m: CompanyModel) => m.nodes.filter((n) => n.kind === 'employee' || n.kind === 'role' || n.kind === 'team');
const tools = (m: CompanyModel) => m.nodes.filter((n) => NODE_KINDS[n.kind].cls === 'system');
const selectCls = 'w-full h-9 rounded-md border border-slate-200 bg-white px-2 text-[13px] text-slate-900';

export function FixDialog({ item, ctx, onClose }: { item: CheckItem; ctx: FixContext; onClose: () => void }) {
  const fix = item.fix!;
  const { model, store, commit } = ctx;
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  // After putting a named tool on the map: connect it straight away
  const [connectId, setConnectId] = useState<string | null>(null);

  if (fix.type === 'connect' || (connectId && nodeById(model, connectId))) return <ConnectToolDialog model={model} store={store} canEdit={ctx.canEdit} commit={(o, sm) => commit(o, sm).then(() => {})} nodeId={fix.type === 'connect' ? fix.toolId : connectId!} onClose={onClose} />;
  if (fix.type === 'agent-connection') return <ConnectToolDialog model={model} store={store} canEdit={ctx.canEdit} commit={(o, sm) => commit(o, sm).then(() => {})} agentId={fix.agentId} onClose={onClose} />;

  const run = async (ops: ChangeOp[], summary: string, then?: () => void) => {
    setBusy(true);
    setError('');
    try {
      await commit(ops, summary);
      if (then) then();
      else onClose();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const agentOf = (id: string) => nodeById(model, id);
  // A change to an agent's profile: into the Studio's form when it's the agent open there, else onto the map
  const patchAgent = (a: CompanyNode, patch: Partial<AgentProfile>, summary: string, extra: ChangeOp[] = []) => {
    if (ctx.editAgent?.(a.id, patch)) {
      onClose();
      return;
    }
    void run([updateNodeOp(model, a.id, { agent: { ...a.agent!, ...patch } }), ...extra], summary);
  };
  const shell = (title: string, sub: string, body: React.ReactNode, action?: React.ReactNode) => (
    <Popup
      title={title}
      sub={sub}
      width="max-w-md"
      onClose={onClose}
      footer={
        <>
          {error && <span className="mr-auto text-[12px] text-rose-700">{error}</span>}
          <button className={`${ghostBtn} ml-auto`} onClick={onClose}>
            Cancel
          </button>
          {action}
        </>
      }
    >
      {body}
    </Popup>
  );
  if (!ctx.canEdit) return shell(item.label, item.detail, <p className="text-[13px] text-slate-600">You can see this, but only someone who can edit the map can fix it.</p>);

  switch (fix.type) {
    case 'add-tool':
      return <AddTool fix={fix} model={model} busy={busy} shell={shell} onAdd={(ops, id) => void run(ops, `Added ${fix.name} to the map`, () => setConnectId(id))} actor={store.actor} />;
    case 'instructions': {
      const a = agentOf(fix.agentId)!;
      return <TextFix key="i" title={`Instructions for ${a.name}`} sub="What it does, the rules it follows, and when it stops and hands over to a person." initial={a.agent?.instructions || a.agent?.purpose || ''} busy={busy} shell={shell} onSave={(t) => patchAgent(a, { instructions: t }, `Wrote instructions for "${a.name}"`)} />;
    }
    case 'handover': {
      const a = agentOf(fix.agentId)!;
      return (
        <PickFix
          title={`Who ${a.name} hands over to`}
          sub="The person or role it passes work to when it can’t or mustn’t act. They also approve its work where a person approves."
          options={people(model)}
          busy={busy}
          shell={shell}
          onPick={(id) => patchAgent(a, { escalatesTo: id }, `"${a.name}" hands over to ${nodeById(model, id)?.name}`, [addEdgeOp(createEdge({ source: a.id, target: id, kind: 'reporting', label: 'hands over to' }, store.actor))])}
        />
      );
    }
    case 'tools': {
      const a = agentOf(fix.agentId)!;
      return <ToolsFix agent={a} model={model} busy={busy} shell={shell} onSave={(scopes) => patchAgent(a, { scopes }, `Chose the tools for "${a.name}"`, scopes.filter((sc) => !model.edges.some((e) => e.kind === 'access' && e.source === a.id && e.target === sc.systemId)).map((sc) => addEdgeOp(createEdge({ source: a.id, target: sc.systemId, kind: 'access', access: sc.access, label: sc.access === 'write' ? 'writes' : 'reads' }, store.actor))))} />;
    }
    case 'test': {
      const a = agentOf(fix.agentId)!;
      return shell(
        `Test ${a.name}`,
        'Corprax runs it for real in a sandbox on test cases from where it sits on your map: routine work, a hand-over, missing data and a planted instruction. Nothing real is changed.',
        <p className="text-[13px] text-slate-600">Tests open in Simulations → Agent tests, with this agent picked.</p>,
        <button className={primaryBtn} onClick={() => (onClose(), ctx.onTest(a.id))}>
          Test it now
        </button>
      );
    }
    case 'approval': {
      const a = agentOf(fix.agentId)!;
      const p = a.agent!;
      const tested = p.evaluations.length > 0;
      const set = (state: NonNullable<AgentProfile['approval']>['state']) =>
        void run([updateNodeOp(model, a.id, { agent: { ...p, approval: { state, by: store.actor.name, at: new Date().toISOString(), version: p.version } } })], state === 'approved' ? `Approved "${a.name}" ${p.version}` : state === 'pending' ? `Asked for approval of "${a.name}" ${p.version}` : `Rejected "${a.name}" ${p.version}`);
      return shell(
        `Approve ${a.name}`,
        'An owner or admin approves each version of an agent after it has been tested.',
        <p className="text-[13px] text-slate-600">
          {!tested ? 'Test this version first: approval needs a test run of it.' : ctx.isAdmin ? `Version ${p.version} has been tested. Approve it, or reject it with the reason in its instructions.` : `Version ${p.version} has been tested. Ask an owner or admin to approve it.`}
        </p>,
        !tested ? (
          <button className={primaryBtn} onClick={() => (onClose(), ctx.onTest(a.id))}>
            Test it first
          </button>
        ) : ctx.isAdmin ? (
          <>
            <button className={ghostBtn} disabled={busy} onClick={() => set('rejected')}>
              Reject
            </button>
            <button className={primaryBtn} disabled={busy} onClick={() => set('approved')}>
              Approve
            </button>
          </>
        ) : (
          <button className={primaryBtn} disabled={busy || p.approval?.state === 'pending'} onClick={() => set('pending')}>
            {p.approval?.state === 'pending' ? 'Asked' : 'Ask for approval'}
          </button>
        )
      );
    }
    case 'trigger':
      return <TriggerFix workflowId={fix.workflowId} model={model} busy={busy} shell={shell} actor={store.actor} onSave={(ops) => void run(ops, 'Added what starts the automation')} />;
    case 'run':
      // Fixed in the pop-up's own How it runs section, which the checklist scrolls to
      return null;
    case 'assign': {
      const step = nodeById(model, fix.stepId)!;
      return (
        <PickFix
          title={`Who does “${step.name}”`}
          sub={fix.replace ? `${nodeById(model, fix.replace)?.name} is a vacant role. Give the step to someone on your map.` : 'Choose the person or role on your map who does this step.'}
          options={people(model).filter((p) => p.status !== 'vacant')}
          busy={busy}
          shell={shell}
          onPick={(id) =>
            void run(
              [...model.edges.filter((e) => fix.replace && e.kind === 'task' && e.source === fix.replace && e.target === step.id).map((e) => deleteEdgeOp(model, e.id)), addEdgeOp(createEdge({ source: id, target: step.id, kind: 'task', label: 'does' }, store.actor))],
              `${nodeById(model, id)?.name} does "${step.name}"`
            )
          }
        />
      );
    }
  }
}

type Shell = (title: string, sub: string, body: React.ReactNode, action?: React.ReactNode) => React.ReactElement;

function TextFix({ title, sub, initial, busy, shell, onSave }: { title: string; sub: string; initial: string; busy: boolean; shell: Shell; onSave: (t: string) => void }) {
  const [t, setT] = useState(initial);
  return shell(
    title,
    sub,
    <textarea value={t} onChange={(e) => setT(e.target.value)} rows={7} autoFocus className="w-full rounded-md border border-slate-200 px-2.5 py-2 text-[13px] text-slate-900 focus:outline-none focus:border-slate-400" />,
    <button className={primaryBtn} disabled={busy || !t.trim()} onClick={() => onSave(t.trim())}>
      Save
    </button>
  );
}

function PickFix({ title, sub, options, busy, shell, onPick }: { title: string; sub: string; options: CompanyNode[]; busy: boolean; shell: Shell; onPick: (id: string) => void }) {
  const [v, setV] = useState('');
  return shell(
    title,
    sub,
    options.length ? (
      <select value={v} onChange={(e) => setV(e.target.value)} className={selectCls} autoFocus>
        <option value="">Choose…</option>
        {options.map((o) => (
          <option key={o.id} value={o.id}>
            {o.name} · {NODE_KINDS[o.kind].label}
          </option>
        ))}
      </select>
    ) : (
      <p className="text-[13px] text-slate-600">There are no people or roles on your map yet. Add them on the Company Map first.</p>
    ),
    <button className={primaryBtn} disabled={busy || !v} onClick={() => onPick(v)}>
      Save
    </button>
  );
}

function ToolsFix({ agent, model, busy, shell, onSave }: { agent: CompanyNode; model: CompanyModel; busy: boolean; shell: Shell; onSave: (scopes: AgentProfile['scopes']) => void }) {
  const [picked, setPicked] = useState<Record<string, 'read' | 'write' | ''>>(() => Object.fromEntries((agent.agent?.scopes ?? []).map((s) => [s.systemId, s.access])));
  const list = tools(model);
  return shell(
    `Tools for ${agent.name}`,
    'What it may read, and what it may change. Keep it to what the job needs.',
    list.length ? (
      <ul className="space-y-1.5">
        {list.map((t) => (
          <li key={t.id} className="flex items-center gap-2 text-[13px]">
            <span className="flex-1 truncate text-slate-800">{t.name}</span>
            <select value={picked[t.id] ?? ''} onChange={(e) => setPicked({ ...picked, [t.id]: e.target.value as 'read' | 'write' | '' })} className="h-8 rounded-md border border-slate-200 bg-white px-1.5 text-[12.5px]">
              <option value="">Not used</option>
              <option value="read">Read</option>
              <option value="write">Change</option>
            </select>
          </li>
        ))}
      </ul>
    ) : (
      <p className="text-[13px] text-slate-600">There are no tools on your map yet. Add them under Connections or on the Company Map.</p>
    ),
    <button
      className={primaryBtn}
      disabled={busy}
      onClick={() =>
        onSave(
          Object.entries(picked)
            .filter(([, a]) => a)
            .map(([systemId, access]) => ({ systemId, access: access as 'read' | 'write', detail: agent.agent?.scopes.find((s) => s.systemId === systemId)?.detail ?? '' }))
        )
      }
    >
      Save
    </button>
  );
}

function AddTool({ fix, model, busy, shell, onAdd, actor }: { fix: Extract<Fix, { type: 'add-tool' }>; model: CompanyModel; busy: boolean; shell: Shell; onAdd: (ops: ChangeOp[], id: string) => void; actor: MapStore['actor'] }) {
  const [kind, setKind] = useState<'application' | 'external' | 'api' | 'database' | 'integration'>('external');
  const owner = nodeById(model, fix.ownerId);
  const add = () => {
    const tool = createNode({ kind, name: fix.name, description: `${fix.name}, used by ${owner?.name ?? 'an automation'}.` }, actor);
    const ops: ChangeOp[] = [addNodeOp(tool)];
    if (owner?.kind === 'agent') {
      ops.push(addEdgeOp(createEdge({ source: owner.id, target: tool.id, kind: 'access', access: 'write', label: 'writes' }, actor)));
      ops.push(updateNodeOp(model, owner.id, { agent: { ...owner.agent!, scopes: [...owner.agent!.scopes, { systemId: tool.id, access: 'write', detail: '' }] } }));
    } else {
      // The steps that name it use it
      const named = model.nodes.filter((n) => n.workflowId === fix.ownerId && `${n.name} ${n.description}`.toLowerCase().includes(fix.name.toLowerCase()));
      for (const st of named.length ? named : model.nodes.filter((n) => n.workflowId === fix.ownerId && n.kind === 'task').slice(0, 1)) ops.push(addEdgeOp(createEdge({ source: tool.id, target: st.id, kind: 'data' }, actor)));
    }
    onAdd(ops, tool.id);
  };
  return shell(
    `Put ${fix.name} on your map`,
    `It’s named in ${owner?.name ?? 'this'} but isn’t on your map yet. Add it as a tool, linked to where it’s used, then connect it.`,
    <label className="block text-[12.5px] text-slate-600">
      What it is
      <select value={kind} onChange={(e) => setKind(e.target.value as typeof kind)} className={`${selectCls} mt-1`}>
        <option value="external">An outside service (WhatsApp, Stripe…)</option>
        <option value="application">An app your team uses</option>
        <option value="api">An API</option>
        <option value="database">A database</option>
        <option value="integration">An integration</option>
      </select>
    </label>,
    <button className={primaryBtn} disabled={busy} onClick={add}>
      Add and connect it
    </button>
  );
}

function TriggerFix({ workflowId, model, busy, shell, actor, onSave }: { workflowId: string; model: CompanyModel; busy: boolean; shell: Shell; actor: MapStore['actor']; onSave: (ops: ChangeOp[]) => void }) {
  const [name, setName] = useState('');
  const [tool, setTool] = useState('');
  const wf = nodeById(model, workflowId)!;
  const steps = model.nodes.filter((n) => n.workflowId === workflowId);
  const first = steps.find((st) => !model.edges.some((e) => e.kind === 'control' && e.target === st.id && steps.some((x) => x.id === e.source)));
  const save = () => {
    const ev = createNode({ kind: 'event', name: name.trim(), description: `Starts "${wf.name}".`, workflowId, departmentId: wf.departmentId, status: 'planned' }, actor);
    const ops: ChangeOp[] = [addNodeOp(ev), addEdgeOp(createEdge({ source: workflowId, target: ev.id, kind: 'control', label: 'starts' }, actor))];
    if (first) ops.push(addEdgeOp(createEdge({ source: ev.id, target: first.id, kind: 'control' }, actor)));
    if (tool) ops.push(addEdgeOp(createEdge({ source: tool, target: ev.id, kind: 'data', label: 'starts', trigger: name.trim() }, actor)));
    onSave(ops);
  };
  return shell(
    `What starts “${wf.name}”`,
    'The event that sets it off: a form sent, an email arriving, a deal won, or a time such as every Monday at 9.',
    <div className="space-y-2">
      <input value={name} onChange={(e) => setName(e.target.value)} autoFocus placeholder="e.g. A new order is placed" className={selectCls} />
      <select value={tool} onChange={(e) => setTool(e.target.value)} className={selectCls}>
        <option value="">Where it happens (optional)</option>
        {tools(model).map((t) => (
          <option key={t.id} value={t.id}>
            {t.name}
          </option>
        ))}
      </select>
    </div>,
    <button className={primaryBtn} disabled={busy || !name.trim()} onClick={save}>
      Save
    </button>
  );
}
