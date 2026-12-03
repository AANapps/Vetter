/**
 * The Company Map's workflows as lane diagrams for the Flows view (src/components/WorkflowExplorer.tsx): each
 * workflow's steps (events, tasks, decisions, approvals) laid out left to right in the order work moves, one lane per
 * department, with who does each step (a person, an AI agent, a person approving) and the main tool it uses, read
 * from the model's edges. Pure, so it's tested without a browser.
 */
import type { CompanyModel, CompanyNode } from './companyModel';
import type { Flow, Step, Who } from '../components/WorkflowExplorer';

const STEP_KINDS = new Set(['event', 'task', 'decision', 'approval']);
const SYSTEM_KINDS = new Set(['application', 'database', 'api', 'integration', 'external']);
// Steps that move money or speak for the company: suggested with a person approving
const SENSITIVE = /refund|pay|invoice|charge|contract|offer|price|quote|send|email|notify|reply|publish|post|order|purchase|budget|salary/i;
// Rough hands-on minutes when a person does it, by kind (no measured values in the model)
const MINUTES: Record<string, number> = { task: 10, decision: 3, approval: 5, event: 0 };

// Small, medium, large: by rank among the company's workflows, so a set of similar ones still spreads out
const sizeByRank = (i: number, n: number) => (n < 3 ? (i === 0 ? 'Small' : 'Large') : i < n / 3 ? 'Small' : i >= (2 * n) / 3 ? 'Large' : 'Medium');

export function flowsFromModel(model: CompanyModel): Flow[] {
  const byId = new Map(model.nodes.map((n) => [n.id, n]));
  const deptName = (id?: string) => (id && byId.get(id)?.name) || 'Unassigned';

  const flows = model.nodes
    .filter((w) => w.kind === 'workflow')
    .map((wf): Flow | null => {
      const steps = model.nodes.filter((n) => n.workflowId === wf.id && STEP_KINDS.has(n.kind));
      if (steps.length < 2) return null;
      const ids = new Set(steps.map((s) => s.id));
      const control = model.edges.filter((e) => e.kind === 'control' && ids.has(e.source) && ids.has(e.target));

      // Columns: the longest path from the start, so every step sits right of the ones before it (loops cut)
      const col: Record<string, number> = Object.fromEntries(steps.map((s) => [s.id, 0]));
      for (let i = 0; i < steps.length; i++) {
        let moved = false;
        for (const e of control) {
          if (col[e.target] < col[e.source] + 1 && col[e.source] + 1 < steps.length) {
            col[e.target] = col[e.source] + 1;
            moved = true;
          }
        }
        if (!moved) break;
      }

      // Lanes: departments, in the order work first reaches them
      const order = [...steps].sort((a, b) => col[a.id] - col[b.id]);
      const lanes: string[] = [];
      for (const s of order) {
        const d = deptName(s.departmentId ?? wf.departmentId);
        if (!lanes.includes(d)) lanes.push(d);
      }

      // Who does it: an AI agent with a task edge into the step; an approval is a person's call; else a person
      const doer = (s: CompanyNode): Who => {
        if (s.kind === 'event') return 'trigger';
        if (s.kind === 'approval') return 'person';
        const agents = model.edges.filter((e) => e.kind === 'task' && e.target === s.id && byId.get(e.source)?.kind === 'agent');
        if (!agents.length) return 'person';
        // An agent that only drafts leaves the step with a person approving
        return agents.every((e) => /draft|suggest|prepare/i.test(e.label ?? '')) ? 'approve' : 'agent';
      };
      const toolOf = (s: CompanyNode) => {
        const linked = model.edges
          .filter((e) => (e.kind === 'data' || e.kind === 'access') && (e.source === s.id || e.target === s.id))
          .map((e) => byId.get(e.source === s.id ? e.target : e.source))
          .find((n) => n && SYSTEM_KINDS.has(n.kind));
        return linked?.name ?? (s.kind === 'approval' ? 'Approval' : s.kind === 'decision' ? 'Decision' : s.kind === 'event' ? 'Trigger' : '');
      };

      // Two steps of one lane in one column: the second goes on a row below
      const taken = new Map<string, number>();
      const out: Step[] = order.map((s) => {
        const lane = lanes.indexOf(deptName(s.departmentId ?? wf.departmentId));
        const key = `${lane}:${col[s.id]}`;
        const row = taken.get(key) ?? 0;
        taken.set(key, row + 1);
        const who = doer(s);
        const out = control.filter((e) => e.source === s.id);
        const labels = Object.fromEntries(out.filter((e) => e.label).map((e) => [e.target, e.label!]));
        return {
          id: s.id,
          name: s.name,
          lane,
          col: col[s.id],
          row,
          tool: toolOf(s),
          minutes: MINUTES[s.kind] ?? 5,
          who,
          suggest: who === 'trigger' || s.kind === 'approval' ? undefined : SENSITIVE.test(`${s.name} ${toolOf(s)}`) ? 'approve' : 'agent',
          next: out.map((e) => e.target),
          ...(Object.keys(labels).length && { labels }),
        };
      });
      const work = out.filter((s) => s.who !== 'trigger').length;
      return {
        id: wf.id,
        size: '',
        title: wf.name,
        blurb: `${lanes.length} team${lanes.length > 1 ? 's' : ''}, ${work} step${work > 1 ? 's' : ''}`,
        lanes,
        steps: out,
      };
    })
    .filter((f): f is Flow => !!f);
  return flows.sort((a, b) => a.steps.length - b.steps.length).map((f, i, all) => ({ ...f, size: all.length === 1 ? 'Workflow' : sizeByRank(i, all.length) }));
}
