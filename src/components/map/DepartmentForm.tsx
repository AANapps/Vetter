// Making or changing a department and who and what is in it (user, 2026-12-14: "create new department > select what
// users/apps/agents are in that department"). Membership is the node's own department, or a "works in" link, so a person
// can be in several departments.
import React, { useMemo, useState } from 'react';
import { Check } from 'lucide-react';
import { NODE_KINDS, WORKS_IN, departmentsOf, membersOf, type CompanyModel, type CompanyNode, type NodeKind } from '../../lib/companyModel';
import { addEdgeOp, addNodeOp, createEdge, createNode, deleteEdgeOp, updateNodeOp, type Actor, type ChangeOp } from '../../lib/modelChanges';
import { Modal } from './EntityForms';
import { KIND_ICONS, CLASS_COLOURS } from './mapTheme';

const GROUPS: { label: string; kinds: NodeKind[] }[] = [
  { label: 'People', kinds: ['employee', 'role'] },
  { label: 'AI agents', kinds: ['agent'] },
  { label: 'Apps', kinds: ['application', 'database', 'api', 'integration', 'external', 'board'] },
  { label: 'Processes', kinds: ['workflow'] },
];

// The changes that make the department, and its members exactly the ones picked
export function departmentOps(model: CompanyModel, actor: Actor, dept: CompanyNode | undefined, name: string, description: string, picked: Set<string>): { ops: ChangeOp[]; id: string } {
  const ops: ChangeOp[] = [];
  let id = dept?.id ?? '';
  if (!dept) {
    const node = createNode({ kind: 'department', name, description }, actor);
    id = node.id;
    ops.push(addNodeOp(node));
  } else if (name.trim() !== dept.name || description.trim() !== dept.description) {
    ops.push(updateNodeOp(model, dept.id, { name: name.trim(), description: description.trim() }));
  }
  const now = new Set(dept ? membersOf(model, dept.id) : []);
  for (const m of picked) {
    if (now.has(m)) continue;
    const n = model.nodes.find((x) => x.id === m);
    if (!n) continue;
    // Nowhere yet: this becomes their department; already in one: a "works in" link adds this one
    if (!n.departmentId || !model.nodes.some((x) => x.id === n.departmentId)) ops.push(updateNodeOp(model, n.id, { departmentId: id }));
    else ops.push(addEdgeOp(createEdge({ source: n.id, target: id, kind: 'assignment', label: WORKS_IN }, actor)));
  }
  for (const m of now) {
    if (picked.has(m)) continue;
    const link = model.edges.find((e) => e.source === m && e.target === id && e.kind === 'assignment');
    if (link) ops.push(deleteEdgeOp(model, link.id));
    const n = model.nodes.find((x) => x.id === m);
    if (n?.departmentId === id) {
      // Their own department goes; another one they work in takes its place
      const other = departmentsOf(model, m).find((d) => d !== id);
      ops.push(updateNodeOp(model, m, { departmentId: other }));
      const otherLink = other && model.edges.find((e) => e.source === m && e.target === other && e.kind === 'assignment');
      if (otherLink) ops.push(deleteEdgeOp(model, otherLink.id));
    }
  }
  return { ops, id };
}

export function DepartmentForm({ model, actor, initial, onCancel, onSave }: { model: CompanyModel; actor: Actor; initial?: CompanyNode; onCancel: () => void; onSave: (ops: ChangeOp[], summary: string, id: string) => Promise<void> }) {
  const [name, setName] = useState(initial?.name ?? '');
  const [description, setDescription] = useState(initial?.description ?? '');
  const [picked, setPicked] = useState<Set<string>>(() => new Set(initial ? membersOf(model, initial.id) : []));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const groups = useMemo(() => GROUPS.map((g) => ({ ...g, nodes: model.nodes.filter((n) => g.kinds.includes(n.kind)).sort((a, b) => a.name.localeCompare(b.name)) })).filter((g) => g.nodes.length), [model]);
  const flip = (id: string) => setPicked((p) => {
    const next = new Set(p);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    return next;
  });
  const deptNames = (n: CompanyNode) => departmentsOf(model, n.id).filter((d) => d !== initial?.id).map((d) => model.nodes.find((x) => x.id === d)?.name).filter(Boolean).join(', ');

  const save = async () => {
    if (!name.trim()) return setError('Give the department a name.');
    setBusy(true);
    setError('');
    try {
      const { ops, id } = departmentOps(model, actor, initial, name, description, picked);
      if (!ops.length) return onCancel();
      await onSave(ops, initial ? `Changed the ${name.trim()} department` : `Added the ${name.trim()} department`, id);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      title={initial ? `Edit ${initial.name}` : 'New department'}
      onClose={onCancel}
      wide
      footer={
        <div className="flex items-center justify-end gap-2">
          {error && <span className="mr-auto text-[12px] text-red-700">{error}</span>}
          <button onClick={onCancel} className="h-8 px-3 rounded-md border border-slate-200 text-[12.5px] text-slate-700 hover:bg-slate-100">
            Cancel
          </button>
          <button onClick={() => void save()} disabled={busy} className="h-8 px-4 rounded-md bg-indigo-600 hover:bg-indigo-700 text-white text-[12.5px] font-semibold disabled:opacity-50">
            {busy ? 'Saving…' : initial ? 'Save department' : 'Add department'}
          </button>
        </div>
      }
    >
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="text-[12px] font-medium text-slate-700">Name</span>
            <input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Customer Support" className="mt-1 w-full h-9 rounded-md border border-slate-200 px-2.5 text-[13px]" />
          </label>
          <label className="block">
            <span className="text-[12px] font-medium text-slate-700">What it does</span>
            <input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Optional" className="mt-1 w-full h-9 rounded-md border border-slate-200 px-2.5 text-[13px]" />
          </label>
        </div>
        <p className="text-[12px] text-slate-500">Pick who and what is in it. Someone can be in more than one department.</p>
        {groups.length === 0 && <p className="text-[12.5px] text-slate-500">Nothing on the map yet to put in it. Add people, apps or agents with the + button, then come back.</p>}
        {groups.map((g) => (
          <section key={g.label}>
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              {g.label} <span className="normal-case tracking-normal font-normal">({g.nodes.filter((n) => picked.has(n.id)).length} picked)</span>
            </h3>
            <div className="mt-1.5 grid gap-1.5 sm:grid-cols-2">
              {g.nodes.map((n) => {
                const on = picked.has(n.id);
                const Icon = KIND_ICONS[n.kind];
                const also = deptNames(n);
                return (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => flip(n.id)}
                    aria-pressed={on}
                    className={`flex items-center gap-2 rounded-lg border px-2.5 py-2 text-left ${on ? 'border-indigo-400 bg-indigo-50' : 'border-slate-200 hover:bg-slate-50'}`}
                  >
                    <span className={`w-4 h-4 shrink-0 rounded border grid place-items-center ${on ? 'bg-indigo-600 border-indigo-600 text-white' : 'border-slate-300'}`}>{on && <Check className="w-3 h-3" />}</span>
                    <Icon className="w-3.5 h-3.5 shrink-0" style={{ color: CLASS_COLOURS[NODE_KINDS[n.kind].cls] }} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[12.5px] text-slate-900">{n.name}</span>
                      {also && <span className="block truncate text-[11px] text-slate-500">Also in {also}</span>}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </Modal>
  );
}

// Giving a person or an AI agent a task from the map
export function DelegateForm({ node, boards, onCancel, onSave }: { node: CompanyNode; boards: { id: string; name: string }[]; onCancel: () => void; onSave: (title: string, boardId: string, due?: string) => Promise<void> }) {
  const agent = node.kind === 'agent';
  const [title, setTitle] = useState('');
  const [boardId, setBoardId] = useState(boards[0]?.id ?? '');
  const [due, setDue] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const noAccount = !agent && !node.metadata.AccountUid;
  const save = async () => {
    if (!title.trim()) return setError('Say what the task is.');
    if (!agent && !boardId) return setError('Make a board in Project manager first, then give tasks from here.');
    setBusy(true);
    try {
      await onSave(title.trim(), boardId, due || undefined);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };
  return (
    <Modal
      title={`Give ${node.name} a task`}
      onClose={onCancel}
      footer={
        <div className="flex items-center justify-end gap-2">
          {error && <span className="mr-auto text-[12px] text-red-700">{error}</span>}
          <button onClick={onCancel} className="h-8 px-3 rounded-md border border-slate-200 text-[12.5px] text-slate-700 hover:bg-slate-100">
            Cancel
          </button>
          <button onClick={() => void save()} disabled={busy} className="h-8 px-4 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-[12.5px] font-semibold disabled:opacity-50">
            {busy ? 'Adding…' : 'Give task'}
          </button>
        </div>
      }
    >
      <div className="space-y-3">
        <label className="block">
          <span className="text-[12px] font-medium text-slate-700">Task</span>
          <input autoFocus value={title} onChange={(e) => setTitle(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && void save()} placeholder={agent ? 'e.g. Find 10 analyst jobs in Sydney and add them to the sheet' : 'e.g. Call back the three new leads'} className="mt-1 w-full h-9 rounded-md border border-slate-200 px-2.5 text-[13px]" />
        </label>
        {agent ? (
          <p className="text-[12px] text-slate-500">It goes on {node.name}&rsquo;s Tasks tab. Open the agent to run it; repeating tasks run on their own once the agent is approved.</p>
        ) : (
          <>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="text-[12px] font-medium text-slate-700">Board</span>
                <select value={boardId} onChange={(e) => setBoardId(e.target.value)} className="mt-1 w-full h-9 rounded-md border border-slate-200 px-2 text-[13px]">
                  {boards.length === 0 && <option value="">No boards yet</option>}
                  {boards.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="text-[12px] font-medium text-slate-700">Due</span>
                <input type="date" value={due} onChange={(e) => setDue(e.target.value)} className="mt-1 w-full h-9 rounded-md border border-slate-200 px-2 text-[13px]" />
              </label>
            </div>
            {noAccount && <p className="text-[12px] text-amber-700">{node.name} isn&rsquo;t on Corprax yet, so the task is added without an owner. Invite them to assign it.</p>}
          </>
        )}
      </div>
    </Modal>
  );
}
