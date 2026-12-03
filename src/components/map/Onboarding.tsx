// Mapping a company: a step-by-step wizard (departments, people, systems, workflows) and documents read by AI into
// proposals the company reviews. What people type is confirmed (they said it); what comes from documents is added as
// inferred, with its source, evidence and confidence, until someone confirms it on the map. Saved as one change set.
import React, { useMemo, useRef, useState } from 'react';
import { Check, FileUp, Loader2, Plus, Trash2 } from 'lucide-react';
import { EDGE_KINDS, NODE_KINDS, type CompanyModel, type CompanyNode, type NodeKind } from '../../lib/companyModel';
import { addEdgeOp, addNodeOp, applyOps, createEdge, createNode, type Actor, type ChangeOp } from '../../lib/modelChanges';
import { reviewToOps, toReview, type Extraction, type ReviewEntity, type ReviewLink } from '../../lib/extraction';
import { ACCEPTED, readDocument } from '../../lib/documentText';
import { aiFetch } from '../../lib/aiRequest';
import { Modal, ghostBtn, inputCls, primaryBtn, areaCls } from './EntityForms';
import { CLASS_COLOURS, KIND_ICONS } from './mapTheme';

export interface Colleague {
  name: string;
  title?: string;
}

const STEPS = ['Departments', 'People', 'Systems', 'Workflows', 'Documents', 'Save'] as const;
type Step = (typeof STEPS)[number];

const DEPT_SUGGESTIONS = ['Executive', 'Sales', 'Marketing', 'Customer Support', 'Customer Success', 'Engineering', 'Product', 'Finance', 'People', 'Operations', 'Legal', 'IT'];
const SYSTEM_KINDS: NodeKind[] = ['application', 'database', 'api', 'integration', 'external'];

interface PersonRow {
  key: string;
  name: string;
  title: string;
  dept: string;
  reportsTo: string;
}
interface SystemRow {
  key: string;
  name: string;
  kind: NodeKind;
  dept: string;
  what: string;
}
interface FlowRow {
  key: string;
  name: string;
  dept: string;
  steps: string;
}
interface DocReview {
  fileName: string;
  status: 'reading' | 'done' | 'error';
  error?: string;
  summary?: string;
  truncated?: boolean;
  entities: ReviewEntity[];
  links: ReviewLink[];
}

const key = () => Math.random().toString(36).slice(2, 9);

export function Onboarding({
  model,
  actor,
  colleagues,
  companyName,
  start = 'Departments',
  onCancel,
  onSave,
}: {
  model: CompanyModel;
  actor: Actor;
  colleagues: Colleague[];
  companyName: string;
  start?: Step;
  onCancel: () => void;
  onSave: (ops: ChangeOp[], summary: string) => Promise<void>;
}) {
  const [step, setStep] = useState<Step>(start);
  const existingDepts = model.nodes.filter((n) => n.kind === 'department');
  const [depts, setDepts] = useState<string[]>([]);
  const [deptInput, setDeptInput] = useState('');
  const [people, setPeople] = useState<PersonRow[]>([]);
  const [systems, setSystems] = useState<SystemRow[]>([]);
  const [flows, setFlows] = useState<FlowRow[]>([]);
  const [docs, setDocs] = useState<DocReview[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const fileInput = useRef<HTMLInputElement>(null);

  const allDeptNames = [...existingDepts.map((d) => d.name), ...depts];
  const existingPeople = model.nodes.filter((n) => n.kind === 'employee');

  // Everything typed in, as operations on the model: confirmed, since a person entered it
  const manual = useMemo(() => {
    const ops: ChangeOp[] = [];
    const made: CompanyNode[] = [];
    const find = (name: string, kind: NodeKind) => {
      const n = name.trim().toLowerCase();
      return made.find((x) => x.kind === kind && x.name.toLowerCase() === n) ?? model.nodes.find((x) => x.kind === kind && x.name.toLowerCase() === n);
    };
    const add = (node: CompanyNode) => (made.push(node), ops.push(addNodeOp(node)), node);
    const link = (source: string, target: string, kind: keyof typeof EDGE_KINDS, label?: string) => ops.push(addEdgeOp(createEdge({ source, target, kind, label }, actor)));

    let company = model.nodes.find((n) => n.kind === 'company');
    const anything = depts.length || people.some((p) => p.name.trim()) || systems.some((s) => s.name.trim()) || flows.some((f) => f.name.trim());
    if (!company && anything) company = add(createNode({ kind: 'company', name: companyName, description: `${companyName}'s operating model.` }, actor));
    for (const d of depts) {
      const node = add(createNode({ kind: 'department', name: d, description: `The ${d} department.` }, actor));
      if (company) link(node.id, company.id, 'reporting', 'part of');
    }
    const rows = people.filter((p) => p.name.trim());
    const personNodes = rows.map((p) =>
      add(createNode({ kind: 'employee', name: p.name, description: p.title || 'Employee', departmentId: find(p.dept, 'department')?.id, metadata: p.title ? { Title: p.title } : {} }, actor))
    );
    rows.forEach((p, i) => {
      const manager = p.reportsTo && (find(p.reportsTo, 'employee') ?? undefined);
      if (manager && manager.id !== personNodes[i].id) link(personNodes[i].id, manager.id, 'reporting', 'reports to');
      else if (p.dept && find(p.dept, 'department')) link(personNodes[i].id, find(p.dept, 'department')!.id, 'reporting', 'member of');
    });
    for (const s of systems.filter((x) => x.name.trim())) add(createNode({ kind: s.kind, name: s.name, description: s.what || NODE_KINDS[s.kind].label, departmentId: find(s.dept, 'department')?.id }, actor));
    for (const f of flows.filter((x) => x.name.trim())) {
      const dept = find(f.dept, 'department')?.id;
      const wf = add(createNode({ kind: 'workflow', name: f.name, description: `The ${f.name} process.`, departmentId: dept }, actor));
      let prev = wf.id;
      f.steps
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean)
        .slice(0, 30)
        .forEach((line, i) => {
          const kind: NodeKind = line.endsWith('?') ? 'decision' : /^(approve|approval|sign[- ]off)/i.test(line) ? 'approval' : 'task';
          const stepNode = add(createNode({ kind, name: line.slice(0, 120), description: line, workflowId: wf.id, departmentId: dept }, actor));
          link(prev, stepNode.id, 'control', i === 0 ? 'starts' : undefined);
          prev = stepNode.id;
        });
    }
    return ops;
  }, [model, depts, people, systems, flows, actor, companyName]);

  const withManual = useMemo(() => ({ ...applyOps(model, manual), version: model.version }), [model, manual]);

  // Documents, on top of what was typed in, so they can link to it by name
  const allOps = useMemo(() => {
    let m = withManual;
    const ops = [...manual];
    for (const d of docs.filter((x) => x.status === 'done')) {
      const more = reviewToOps(m, d.entities, d.links, d.fileName, actor);
      m = applyOps(m, more);
      ops.push(...more);
    }
    return ops;
  }, [withManual, manual, docs, actor]);

  const readFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    for (const file of [...files].slice(0, 10)) {
      setDocs((d) => [...d, { fileName: file.name, status: 'reading', entities: [], links: [] }]);
      const update = (patch: Partial<DocReview>) => setDocs((d) => d.map((x) => (x.fileName === file.name ? { ...x, ...patch } : x)));
      try {
        const payload = await readDocument(file);
        const res = await aiFetch('/api/extract-model', { ...payload, existing: withManual.nodes.map((n) => ({ name: n.name, kind: n.kind })) });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(json.error === 'not-configured' ? "Corprax's AI isn't set up on this server (ANTHROPIC_API_KEY)." : json.error || `Couldn't read it (${res.status}).`);
        const r = toReview(withManual, json as Extraction);
        update({ status: 'done', summary: (json as Extraction).summary, truncated: (json as Extraction).truncated, ...r });
      } catch (e) {
        update({ status: 'error', error: (e as Error).message });
      }
    }
  };

  const added = allOps.filter((o) => !o.before && o.target === 'node').length;
  const links = allOps.filter((o) => !o.before && o.target === 'edge').length;
  const inferred = allOps.filter((o) => (o.after as CompanyNode | null)?.verification === 'inferred').length;
  const idx = STEPS.indexOf(step);

  const save = async () => {
    setBusy(true);
    setError('');
    try {
      await onSave(allOps, `Mapped the company: added ${added} items and ${links} links${inferred ? ` (${inferred} from documents, to review)` : ''}`);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };

  return (
    <Modal
      title={`Map ${companyName}`}
      onClose={onCancel}
      wide
      footer={
        <>
          {error && <span className="mr-auto text-[12px] text-red-700">{error}</span>}
          {!error && <span className="mr-auto text-[11.5px] text-slate-500">{added + links > 0 ? `${added} items and ${links} links ready to save` : 'Nothing added yet. Skip any step.'}</span>}
          {idx > 0 && (
            <button className={ghostBtn} onClick={() => setStep(STEPS[idx - 1])}>
              Back
            </button>
          )}
          {step !== 'Save' ? (
            <button className={primaryBtn} onClick={() => setStep(STEPS[idx + 1])} disabled={docs.some((d) => d.status === 'reading')}>
              Next
            </button>
          ) : (
            <button className={primaryBtn} onClick={save} disabled={busy || added + links === 0}>
              {busy ? 'Saving…' : 'Save to the map'}
            </button>
          )}
        </>
      }
    >
      <ol className="flex gap-1 mb-4">
        {STEPS.map((s, i) => (
          <li key={s} className="flex-1">
            <button onClick={() => setStep(s)} className={`w-full text-left pb-1.5 border-b-2 text-[11.5px] ${s === step ? 'border-slate-900 text-indigo-700' : i < idx ? 'border-slate-300 text-slate-700' : 'border-slate-200 text-slate-500'}`}>
              {i + 1}. {s}
            </button>
          </li>
        ))}
      </ol>

      {step === 'Departments' && (
        <div className="space-y-3">
          <p className="text-[12.5px] text-slate-500">Start with how the company is divided. You can add teams, roles and everything else later on the map.</p>
          {existingDepts.length > 0 && <p className="text-[12px] text-slate-500">Already on the map: {existingDepts.map((d) => d.name).join(', ')}</p>}
          <div className="flex flex-wrap gap-1.5">
            {depts.map((d) => (
              <span key={d} className="inline-flex items-center gap-1 h-7 pl-2.5 pr-1 rounded-md border border-slate-300 bg-slate-50 text-[12px] text-slate-900">
                {d}
                <button aria-label={`Remove ${d}`} onClick={() => setDepts(depts.filter((x) => x !== d))} className="p-0.5 text-slate-500 hover:text-red-700">
                  <Trash2 className="w-3 h-3" />
                </button>
              </span>
            ))}
          </div>
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              const v = deptInput.trim();
              if (v && !allDeptNames.some((d) => d.toLowerCase() === v.toLowerCase())) setDepts([...depts, v.slice(0, 80)]);
              setDeptInput('');
            }}
          >
            <input className={inputCls} value={deptInput} onChange={(e) => setDeptInput(e.target.value)} placeholder="Add a department and press Enter" aria-label="Department name" />
            <button className={ghostBtn}>Add</button>
          </form>
          <div className="flex flex-wrap gap-1">
            {DEPT_SUGGESTIONS.filter((d) => !allDeptNames.some((x) => x.toLowerCase() === d.toLowerCase())).map((d) => (
              <button key={d} onClick={() => setDepts([...depts, d])} className="inline-flex items-center gap-1 h-6 px-2 rounded border border-slate-200 text-[11.5px] text-slate-500 hover:text-slate-900 hover:border-slate-300">
                <Plus className="w-3 h-3" /> {d}
              </button>
            ))}
          </div>
        </div>
      )}

      {step === 'People' && (
        <div className="space-y-2">
          <p className="text-[12.5px] text-slate-500">The people who do the work, where they sit and who they report to. Only owners, admins and managers can see people.</p>
          {colleagues.length > 0 && (
            <button
              onClick={() =>
                setPeople([
                  ...people,
                  ...colleagues
                    .filter((c) => !people.some((p) => p.name === c.name) && !existingPeople.some((p) => p.name === c.name))
                    .map((c) => ({ key: key(), name: c.name, title: c.title ?? '', dept: '', reportsTo: '' })),
                ])
              }
              className="text-[12px] text-indigo-700 hover:underline"
            >
              Add your {colleagues.length} colleague{colleagues.length === 1 ? '' : 's'} on Corprax
            </button>
          )}
          {people.map((p, i) => (
            <div key={p.key} className="grid grid-cols-[1fr_1fr_10rem_10rem_auto] gap-2">
              <input aria-label="Name" className={inputCls} placeholder="Name" value={p.name} onChange={(e) => setPeople(people.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} />
              <input aria-label="Job title" className={inputCls} placeholder="Job title" value={p.title} onChange={(e) => setPeople(people.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)))} />
              <select aria-label="Department" value={p.dept} onChange={(e) => setPeople(people.map((x, j) => (j === i ? { ...x, dept: e.target.value } : x)))} className="h-8 pl-2 text-[12.5px]">
                <option value="">Department</option>
                {allDeptNames.map((d) => (
                  <option key={d}>{d}</option>
                ))}
              </select>
              <select aria-label="Reports to" value={p.reportsTo} onChange={(e) => setPeople(people.map((x, j) => (j === i ? { ...x, reportsTo: e.target.value } : x)))} className="h-8 pl-2 text-[12.5px]">
                <option value="">Reports to</option>
                {[...existingPeople.map((x) => x.name), ...people.filter((x) => x.key !== p.key && x.name.trim()).map((x) => x.name)].map((n) => (
                  <option key={n}>{n}</option>
                ))}
              </select>
              <button aria-label="Remove" onClick={() => setPeople(people.filter((_, j) => j !== i))} className="p-1.5 text-slate-500 hover:text-red-700">
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
          <button onClick={() => setPeople([...people, { key: key(), name: '', title: '', dept: '', reportsTo: '' }])} className={`${ghostBtn} inline-flex items-center gap-1`}>
            <Plus className="w-3.5 h-3.5" /> Add a person
          </button>
        </div>
      )}

      {step === 'Systems' && (
        <div className="space-y-2">
          <p className="text-[12.5px] text-slate-500">The software, databases and outside services the company runs on. Use their real names, e.g. your CRM or helpdesk.</p>
          {systems.map((s, i) => (
            <div key={s.key} className="grid grid-cols-[1fr_9rem_10rem_1.3fr_auto] gap-2">
              <input aria-label="System name" className={inputCls} placeholder="Name" value={s.name} onChange={(e) => setSystems(systems.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} />
              <select aria-label="Type" value={s.kind} onChange={(e) => setSystems(systems.map((x, j) => (j === i ? { ...x, kind: e.target.value as NodeKind } : x)))} className="h-8 pl-2 text-[12.5px]">
                {SYSTEM_KINDS.map((k) => (
                  <option key={k} value={k}>
                    {NODE_KINDS[k].label}
                  </option>
                ))}
              </select>
              <select aria-label="Owning department" value={s.dept} onChange={(e) => setSystems(systems.map((x, j) => (j === i ? { ...x, dept: e.target.value } : x)))} className="h-8 pl-2 text-[12.5px]">
                <option value="">Owned by</option>
                {allDeptNames.map((d) => (
                  <option key={d}>{d}</option>
                ))}
              </select>
              <input aria-label="What it's for" className={inputCls} placeholder="What it's for" value={s.what} onChange={(e) => setSystems(systems.map((x, j) => (j === i ? { ...x, what: e.target.value } : x)))} />
              <button aria-label="Remove" onClick={() => setSystems(systems.filter((_, j) => j !== i))} className="p-1.5 text-slate-500 hover:text-red-700">
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
          <button onClick={() => setSystems([...systems, { key: key(), name: '', kind: 'application', dept: '', what: '' }])} className={`${ghostBtn} inline-flex items-center gap-1`}>
            <Plus className="w-3.5 h-3.5" /> Add a system
          </button>
        </div>
      )}

      {step === 'Workflows' && (
        <div className="space-y-3">
          <p className="text-[12.5px] text-slate-500">
            A process, step by step, one step per line. A line ending in "?" becomes a decision; one starting "Approve" or "Sign off" an approval. Link who does each step on the map afterwards.
          </p>
          {flows.map((f, i) => (
            <div key={f.key} className="rounded-md border border-slate-200 p-2.5 space-y-2">
              <div className="grid grid-cols-[1fr_12rem_auto] gap-2">
                <input aria-label="Workflow name" className={inputCls} placeholder="e.g. Customer refund" value={f.name} onChange={(e) => setFlows(flows.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} />
                <select aria-label="Department" value={f.dept} onChange={(e) => setFlows(flows.map((x, j) => (j === i ? { ...x, dept: e.target.value } : x)))} className="h-8 pl-2 text-[12.5px]">
                  <option value="">Department</option>
                  {allDeptNames.map((d) => (
                    <option key={d}>{d}</option>
                  ))}
                </select>
                <button aria-label="Remove" onClick={() => setFlows(flows.filter((_, j) => j !== i))} className="p-1.5 text-slate-500 hover:text-red-700">
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
              <textarea aria-label="Steps" className={areaCls} rows={4} placeholder={'Customer asks for a refund\nCheck the order\nOver £250?\nApprove refund\nIssue refund'} value={f.steps} onChange={(e) => setFlows(flows.map((x, j) => (j === i ? { ...x, steps: e.target.value } : x)))} />
            </div>
          ))}
          <button onClick={() => setFlows([...flows, { key: key(), name: '', dept: '', steps: '' }])} className={`${ghostBtn} inline-flex items-center gap-1`}>
            <Plus className="w-3.5 h-3.5" /> Add a workflow
          </button>
        </div>
      )}

      {step === 'Documents' && (
        <div className="space-y-3">
          <p className="text-[12.5px] text-slate-500">
            Upload policies, org charts, process documents, systems lists or workflow diagrams (PDF, Word, Excel, PowerPoint, CSV, text or images, up to 3MB each). Corprax's AI proposes what they describe, with the words it came from;
            you choose what to add. Added items stay <b className="text-amber-700">inferred</b> until someone confirms them. Free during the beta.
          </p>
          <input ref={fileInput} type="file" multiple accept={ACCEPTED} className="hidden" onChange={(e) => (readFiles(e.target.files), (e.target.value = ''))} />
          <button onClick={() => fileInput.current?.click()} className={`${ghostBtn} inline-flex items-center gap-1.5`}>
            <FileUp className="w-3.5 h-3.5" /> Upload documents
          </button>
          {docs.map((d, di) => (
            <DocReviewCard key={d.fileName + di} doc={d} model={withManual} onChange={(next) => setDocs(docs.map((x, j) => (j === di ? next : x)))} onRemove={() => setDocs(docs.filter((_, j) => j !== di))} />
          ))}
        </div>
      )}

      {step === 'Save' && (
        <div className="space-y-2 text-[12.5px] text-slate-700">
          <p>
            Ready to add <b className="text-slate-900">{added}</b> items and <b className="text-slate-900">{links}</b> links to the map, saved as one change in the history (an owner or administrator can undo it).
          </p>
          {inferred > 0 && <p className="text-amber-700">{inferred} come from documents and will show as inferred until someone confirms them.</p>}
          <ul className="mt-2 grid grid-cols-2 gap-x-6 gap-y-0.5 text-[12px] text-slate-500">
            {Object.entries(
              allOps.filter((o) => !o.before && o.target === 'node').reduce<Record<string, number>>((acc, o) => {
                const k = (o.after as CompanyNode).kind;
                acc[k] = (acc[k] ?? 0) + 1;
                return acc;
              }, {})
            ).map(([k, n]) => (
              <li key={k}>
                {n} {(n === 1 ? NODE_KINDS[k as NodeKind].label : NODE_KINDS[k as NodeKind].plural).toLowerCase()}
              </li>
            ))}
          </ul>
        </div>
      )}
    </Modal>
  );
}

function DocReviewCard({ doc, model, onChange, onRemove }: { doc: DocReview; model: CompanyModel; onChange: (d: DocReview) => void; onRemove: () => void }) {
  const nameOf = (end: string) => doc.entities.find((e) => e.ref === end)?.name ?? end;
  const usable = (end: string) => {
    const e = doc.entities.find((x) => x.ref === end);
    return e ? e.include || !!e.existingId : model.nodes.some((n) => n.name.toLowerCase() === end.toLowerCase());
  };
  return (
    <div className="rounded-lg border border-slate-200">
      <div className="flex items-center gap-2 px-3 py-2 border-b border-slate-200">
        {doc.status === 'reading' ? <Loader2 className="w-3.5 h-3.5 animate-spin text-indigo-700" /> : doc.status === 'done' ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <span className="w-3.5 text-red-700">!</span>}
        <span className="text-[12.5px] font-medium text-slate-800 truncate">{doc.fileName}</span>
        <span className="text-[11.5px] text-slate-500 truncate">{doc.status === 'reading' ? 'Reading…' : doc.status === 'error' ? doc.error : doc.summary}</span>
        <button onClick={onRemove} aria-label={`Remove ${doc.fileName}`} className="ml-auto p-1 text-slate-500 hover:text-red-700">
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>
      {doc.status === 'done' && (
        <div className="px-3 py-2 space-y-2">
          {doc.truncated && <p className="text-[11.5px] text-amber-700">The document was long and the AI stopped early: some things in it may be missing.</p>}
          {doc.entities.length === 0 && <p className="text-[12px] text-slate-500">Nothing about how the company operates was found.</p>}
          {doc.entities.map((e, i) => {
            const Icon = KIND_ICONS[e.kind];
            return (
              <div key={e.ref} className="grid grid-cols-[auto_9rem_1fr_auto] items-start gap-2">
                <input type="checkbox" className="mt-2" aria-label={`Add ${e.name}`} disabled={!!e.existingId} checked={e.include} onChange={() => onChange({ ...doc, entities: doc.entities.map((x, j) => (j === i ? { ...x, include: !x.include } : x)) })} />
                <select aria-label="Type" value={e.kind} disabled={!!e.existingId} onChange={(ev) => onChange({ ...doc, entities: doc.entities.map((x, j) => (j === i ? { ...x, kind: ev.target.value as NodeKind } : x)) })} className="h-8 pl-2 text-[12px]">
                  {(Object.keys(NODE_KINDS) as NodeKind[]).filter((k) => k !== 'board').map((k) => (
                    <option key={k} value={k}>
                      {NODE_KINDS[k].label}
                    </option>
                  ))}
                </select>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <Icon className="w-3.5 h-3.5 shrink-0" style={{ color: CLASS_COLOURS[NODE_KINDS[e.kind].cls] }} />
                    <input aria-label="Name" className={`${inputCls} !h-7`} value={e.name} disabled={!!e.existingId} onChange={(ev) => onChange({ ...doc, entities: doc.entities.map((x, j) => (j === i ? { ...x, name: ev.target.value } : x)) })} />
                  </div>
                  {e.evidence && <div className="mt-0.5 text-[11px] italic text-slate-500 truncate" title={e.evidence}>“{e.evidence}”</div>}
                </div>
                <span className={`mt-1.5 text-[11px] tabular-nums ${e.existingId ? 'text-slate-500' : e.confidence >= 0.8 ? 'text-emerald-700' : e.confidence >= 0.5 ? 'text-amber-700' : 'text-red-700'}`}>
                  {e.existingId ? 'on the map' : `${Math.round(e.confidence * 100)}%`}
                </span>
              </div>
            );
          })}
          {doc.links.length > 0 && (
            <details>
              <summary className="text-[12px] text-slate-700 cursor-pointer">{doc.links.filter((l) => l.include && usable(l.from) && usable(l.to)).length} of {doc.links.length} links will be added</summary>
              <div className="mt-1 space-y-0.5">
                {doc.links.map((l, i) => {
                  const ok = usable(l.from) && usable(l.to);
                  return (
                    <label key={i} className={`flex items-center gap-2 text-[11.5px] ${ok ? 'text-slate-700' : 'text-slate-400'}`} title={l.evidence}>
                      <input type="checkbox" disabled={!ok} checked={ok && l.include} onChange={() => onChange({ ...doc, links: doc.links.map((x, j) => (j === i ? { ...x, include: !x.include } : x)) })} />
                      {nameOf(l.from)} → {nameOf(l.to)} <span className="text-slate-500">({EDGE_KINDS[l.kind].label.toLowerCase()}{l.label ? `: ${l.label}` : ''})</span>
                      <span className="ml-auto tabular-nums text-slate-500">{Math.round(l.confidence * 100)}%</span>
                    </label>
                  );
                })}
              </div>
            </details>
          )}
        </div>
      )}
    </div>
  );
}

