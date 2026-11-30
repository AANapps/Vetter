import { describe, expect, it } from 'vitest';
import { DEMO_COMPANY } from '../data/demoCompany';
import { buildAssessment, newToken, stepsForRole } from './assessments';
import { emptyScenario } from './simulation';

const model = DEMO_COMPANY;
const people = model.nodes.filter((n) => n.kind === 'employee').map((n) => n.name);

describe('job assessments from the map', () => {
  it('finds the steps a role does through the people who hold it', () => {
    // The Financial Accountant role is held by Olivia Grant, who reconciles, investigates and publishes
    expect([...stepsForRole(model, 'wf-close', 'r-acct')].sort()).toEqual(['tk-investigate', 'tk-publish', 'tk-recon']);
  });

  it('builds tasks in workflow order with practice data, and never names real people', async () => {
    const scenario = { ...emptyScenario('wf-refund'), data: { Customer: 'C-1042 (made up)', Amount: '£320' }, decisions: { 'dc-amount': 'No' } };
    const a = await buildAssessment(model, 'wf-refund', undefined, scenario);
    expect(a.tasks.map((t) => t.kind)).toContain('choice');
    expect(a.tasks.find((t) => t.stepName === 'Refund ≤ £250?')!.choices).toEqual(['Yes', 'No']);
    expect(a.syntheticData).toContain('£320');
    const text = JSON.stringify(a);
    for (const name of people) expect(text).not.toContain(name);
    expect(a.steps.find((s) => s.name === 'Finance approval')!.by).toBe('Chief Financial Officer');
  });

  it('explains when a role does nothing in the workflow', async () => {
    await expect(buildAssessment(model, 'wf-refund', 'r-pe')).rejects.toThrow(/doesn't do any step/);
  });

  it('makes long unguessable links', () => {
    const a = newToken();
    expect(a).toMatch(/^[A-Za-z0-9_-]{32}$/);
    expect(newToken()).not.toBe(a);
  });
});
