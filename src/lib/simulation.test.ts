import { describe, expect, it } from 'vitest';
import { DEMO_COMPANY } from '../data/demoCompany';
import { validateModel } from './companyModel';
import { applyOps } from './modelChanges';
import { compareRuns, duplicateWorkflowOps, emptyScenario, simulateWorkflow } from './simulation';

const model = DEMO_COMPANY;
const me = { uid: 'u', name: 'Tester' };

describe('workflow simulator', () => {
  it('runs the refund workflow: small refund goes straight through', async () => {
    const s = { ...emptyScenario('wf-refund'), decisions: { 'dc-amount': 'Yes' } };
    const r = await simulateWorkflow(model, s);
    expect(r.mode).toBe('simulated');
    expect(r.outcome).toBe('completed');
    expect(r.steps.map((x) => x.stepId)).toEqual(['ev-refund', 'tk-triage', 'dc-amount', 'tk-issue', 'tk-notify']);
    expect(r.steps.find((x) => x.stepId === 'tk-issue')!.systemCalls[0]).toMatch(/Would send to Billing API.*not sent/);
    expect(r.agentSteps).toBeGreaterThan(0);
  });

  it('takes the approval path, and a rejection skips the refund', async () => {
    const approved = await simulateWorkflow(model, { ...emptyScenario('wf-refund'), decisions: { 'dc-amount': 'No' } });
    expect(approved.steps.map((x) => x.stepId)).toContain('ap-refund');
    expect(approved.steps.map((x) => x.stepId)).toContain('tk-issue');
    const rejected = await simulateWorkflow(model, { ...emptyScenario('wf-refund'), decisions: { 'dc-amount': 'No' }, approvals: { 'ap-refund': 'reject' } });
    expect(rejected.steps.map((x) => x.stepId)).not.toContain('tk-issue');
    expect(rejected.steps.at(-1)!.stepId).toBe('tk-notify');
  });

  it('an exception stops the run as failed', async () => {
    const r = await simulateWorkflow(model, { ...emptyScenario('wf-refund'), failAt: ['tk-triage'] });
    expect(r.outcome).toBe('failed');
    expect(r.steps.at(-1)!.status).toBe('error');
  });

  it('warns about unset decisions and vacant roles; uses assumed minutes', async () => {
    const r = await simulateWorkflow(model, emptyScenario('wf-onboard'));
    expect(r.warnings.join('\n')).toMatch(/No branch set/);
    expect(r.warnings.join('\n')).toMatch(/vacant role/);
    expect(r.steps.every((s) => s.assumedMinutes || s.kind === 'event')).toBe(true);
    const timed = await simulateWorkflow(model, { ...emptyScenario('wf-onboard'), minutes: { 'tk-kickoff': 60 } });
    expect(timed.steps.find((s) => s.stepId === 'tk-kickoff')!.minutes).toBe(60);
  });

  it('runs agent steps through a runner in live mode, and stops if the agent fails', async () => {
    const runner = async () => ({ outcome: 'failed' as const, summary: 'could not', actions: [], latencyMs: 5 });
    const r = await simulateWorkflow(model, { ...emptyScenario('wf-refund'), agentMode: 'live' }, runner);
    expect(r.outcome).toBe('failed');
    expect(r.steps.at(-1)!.agent?.outcome).toBe('failed');
  });

  it('duplicates a workflow as a proposal and compares runs', async () => {
    const { ops, newId } = duplicateWorkflowOps(model, 'wf-close', me);
    const next = { ...applyOps(model, ops), version: model.version + 1 };
    expect(validateModel(next)).toEqual([]);
    const copySteps = next.nodes.filter((n) => n.workflowId === newId);
    expect(copySteps).toHaveLength(model.nodes.filter((n) => n.workflowId === 'wf-close').length);
    const a = await simulateWorkflow(next, { ...emptyScenario('wf-close'), decisions: { 'dc-variance': 'Yes' } });
    const b = await simulateWorkflow(next, { ...emptyScenario(newId) });
    expect(b.steps.length).toBeGreaterThan(0);
    expect(compareRuns(a, b).find((c) => c.metric === 'Steps')).toBeDefined();
  });
});
