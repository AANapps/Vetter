import { describe, expect, it } from 'vitest';
import { DEMO_COMPANY } from '../data/demoCompany';
import { nodeById, validateModel, type CompanyModel } from './companyModel';
import { applyOps, emptyModel, invertOps } from './modelChanges';
import { compactOps, compareProposal, proposalOps, replayCases, replyToOps, type AutomationPlan, type MapAgentReply, type StepPlan } from './mapAgent';

const me = { uid: 'u', name: 'Tester' };
const blankReply = (over: Partial<MapAgentReply>): MapAgentReply => ({
  intent: 'change',
  reply: '',
  question: '',
  entities: [],
  updates: [],
  removals: [],
  links: [],
  tools: [],
  automation: { workflowId: '', summary: '', benefit: '', cost: '', risk: '', uncertainty: 'high', steps: [] },
  testAgentId: '',
  ...over,
});
const step = (stepId: string, recommendation: StepPlan['recommendation'], over: Partial<StepPlan> = {}): StepPlan => ({
  stepId,
  recommendation,
  why: '',
  automation: { trigger: '', action: '', system: '' },
  agent: { name: '', purpose: '', instructions: '', systems: [], escalatesTo: '' },
  ...over,
});

describe('map prompt: changes', () => {
  it('builds a first map from a description, all inferred from the prompt', () => {
    const empty = emptyModel('c', 'Acme');
    const r = blankReply({
      intent: 'build',
      entities: [
        { ref: 'n1', kind: 'department', name: 'Finance', description: 'Money.', department: '', workflow: '' },
        { ref: 'n2', kind: 'employee', name: 'Sarah', description: 'Finance manager.', department: 'Finance', workflow: '' },
        { ref: 'n3', kind: 'application', name: 'Xero', description: 'Accounts.', department: 'Finance', workflow: '' },
      ],
      links: [
        { from: 'n2', to: 'n1', kind: 'reporting', label: '', data: [] },
        { from: 'n2', to: 'Xero', kind: 'access', label: '', data: [] },
      ],
    });
    const next = applyOps(empty, replyToOps(empty, r, me));
    expect(validateModel(next)).toEqual([]);
    expect(next.nodes).toHaveLength(3);
    expect(next.nodes.every((n) => n.verification === 'inferred' && n.source.kind === 'prompt')).toBe(true);
    expect(next.nodes.find((n) => n.name === 'Sarah')!.departmentId).toBe(next.nodes.find((n) => n.name === 'Finance')!.id);
    expect(next.edges).toHaveLength(2);
  });

  it('renames, removes and links by exact id, without re-adding what exists; undo restores the map', () => {
    const r = blankReply({
      entities: [{ ref: 'n1', kind: 'department', name: 'Customer Support', description: 'dup', department: '', workflow: '' }],
      updates: [{ id: 'tk-notify', name: 'Tell the customer', description: '' }],
      removals: ['kpi-refund'],
      links: [{ from: 'e-sup1', to: 'tk-triage', kind: 'task', label: 'helps', data: [] }],
    });
    const ops = replyToOps(DEMO_COMPANY, r, me);
    const next = applyOps(DEMO_COMPANY, ops);
    expect(validateModel(next)).toEqual([]);
    expect(next.nodes.filter((n) => n.name === 'Customer Support')).toHaveLength(1);
    expect(nodeById(next, 'tk-notify')!.name).toBe('Tell the customer');
    expect(nodeById(next, 'kpi-refund')).toBeUndefined();
    expect(next.edges.some((e) => e.source === 'e-sup1' && e.target === 'tk-triage' && e.kind === 'task')).toBe(true);
    const back = applyOps(next, invertOps(ops));
    expect(back.nodes.length).toBe(DEMO_COMPANY.nodes.length);
    expect(back.edges.length).toBe(DEMO_COMPANY.edges.length);
  });

  it('compacts several ops on one item into one', () => {
    const n = DEMO_COMPANY.nodes[0];
    const ops = compactOps([
      { target: 'node', id: n.id, before: n, after: { ...n, name: 'A' } },
      { target: 'node', id: n.id, before: { ...n, name: 'A' }, after: { ...n, name: 'B' } },
      { target: 'node', id: 'x', before: null, after: n },
      { target: 'node', id: 'x', before: n, after: null },
    ]);
    expect(ops).toHaveLength(1);
    expect(ops[0].before).toBe(n);
    expect((ops[0].after as typeof n).name).toBe('B');
  });
});

describe('map prompt: automate a workflow', () => {
  const plan: AutomationPlan = {
    workflowId: 'wf-refund',
    summary: '',
    benefit: '',
    cost: '',
    risk: '',
    uncertainty: 'medium',
    steps: [
      step('tk-triage', 'keep-human'),
      step('dc-amount', 'keep-human'),
      step('ap-refund', 'automation', { automation: { trigger: 'Refund over £250', action: 'Route to finance queue', system: 'Billing API' } }),
      step('tk-issue', 'remove'),
      step('tk-notify', 'agent-with-approval', { agent: { name: 'Reply drafter', purpose: 'Drafts refund replies', instructions: 'Be kind.', systems: [{ system: 'Helpdesk', access: 'read' }], escalatesTo: 'Hannah Cole' } }),
      step('not-a-step', 'agent'),
    ],
  };

  it('makes a planned proposal and leaves the live workflow untouched', () => {
    const p = proposalOps(DEMO_COMPANY, plan, me);
    const next = applyOps(DEMO_COMPANY, p.ops);
    expect(validateModel(next)).toEqual([]);
    expect(p.skipped).toBe(1);
    // The original is as it was
    for (const n of DEMO_COMPANY.nodes) expect(nodeById(next, n.id)).toEqual(n);
    const wf = nodeById(next, p.proposalId)!;
    expect(wf.status).toBe('planned');
    const steps = next.nodes.filter((n) => n.workflowId === p.proposalId);
    // Issue refund removed; an approval added after the agent's draft
    expect(steps.some((s) => s.name === 'Issue refund')).toBe(false);
    const approval = steps.find((s) => s.name === 'Approve: Notify customer')!;
    expect(approval).toBeTruthy();
    expect(next.edges.some((e) => e.kind === 'task' && e.source === 'e-sup1' && e.target === approval.id)).toBe(true);
    // One new draft agent doing the notify step, escalating to Hannah
    expect(p.agentIds).toHaveLength(1);
    const agent = nodeById(next, p.agentIds[0])!;
    expect(agent.agent!.approval!.state).toBe('draft');
    expect(agent.agent!.escalatesTo).toBe('e-sup1');
    const notify = steps.find((s) => s.name === 'Notify customer')!;
    expect(next.edges.filter((e) => e.kind === 'task' && e.target === notify.id).map((e) => e.source)).toEqual([agent.id]);
    // The automated approval has no one doing it
    const ap = steps.find((s) => s.name === 'Finance approval')!;
    expect(ap.metadata.Automation).toMatch(/Route to finance queue/);
    expect(next.edges.some((e) => e.kind === 'task' && e.target === ap.id)).toBe(false);
  });

  it('simulates the proposal against the current flow', async () => {
    const p = proposalOps(DEMO_COMPANY, plan, me);
    const next = applyOps(DEMO_COMPANY, p.ops);
    const cmp = await compareProposal(next, 'wf-refund', p.proposalId);
    expect(cmp.now.outcome).toBe('completed');
    expect(cmp.next.outcome).toBe('completed');
    expect(cmp.next.steps.some((s) => s.name === 'Issue refund')).toBe(false);
    expect(cmp.rows.find((r) => r.metric === 'Steps')).toBeTruthy();
  });

  it('refuses a workflow that is not on the map', () => {
    expect(() => proposalOps(DEMO_COMPANY, { ...plan, workflowId: 'nope' }, me)).toThrow();
  });
});

describe('replay cases', () => {
  it('turns real records into cases that check access, with no fixed answer', () => {
    const agent = DEMO_COMPANY.nodes.find((n) => n.kind === 'agent' && n.agent)!;
    const cases = replayCases(agent, [{ subject: 'Refund please', status: 'open' }], 'HubSpot');
    expect(cases).toHaveLength(1);
    expect(cases[0].input).toMatch(/subject: Refund please/);
    expect(cases[0].expect.mustInclude).toEqual([]);
  });
});

export type _M = CompanyModel;
