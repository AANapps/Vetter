import { describe, expect, it } from 'vitest';
import { DEMO_COMPANY } from '../data/demoCompany';
import { defaultInputs, runForecast } from './forecast';

const model = DEMO_COMPANY;

describe('forecasting', () => {
  it('is zero until the company gives volumes: nothing is made up', () => {
    const r = runForecast(model, defaultInputs(model));
    expect(r.every((s) => s.totals.totalCost === 0)).toBe(true);
  });

  it('works out hours, people and cost from the assumptions, with growth and a range', () => {
    const inputs = { ...defaultInputs(model), horizonMonths: 2, workflows: [{ workflowId: 'wf-close', volumePerMonth: 1, growthPctPerMonth: 100 }] };
    const [current] = runForecast(model, inputs);
    // Month-end close: recon (agent is a pilot, so the agent does it), investigate 15, CFO sign-off 30, variance decision 2, publish 15
    expect(current.months[0].peopleHours).toBeCloseTo((15 + 30 + 2 + 15) / 60);
    expect(current.months[0].agentSteps).toBe(1);
    expect(current.months[1].runs).toBe(2);
    expect(current.low).toBeLessThan(current.totals.totalCost);
    expect(current.high).toBeGreaterThan(current.totals.totalCost);
  });

  it('collaboration hands planned agents their steps; automation saves more', () => {
    const inputs = { ...defaultInputs(model), workflows: [{ workflowId: 'wf-starter', volumePerMonth: 10, growthPctPerMonth: 0 }] };
    const [current, collab, auto] = runForecast(model, inputs);
    // The IT onboarding agent is only planned: it does nothing today
    expect(current.months[0].agentSteps).toBe(0);
    expect(collab.months[0].agentSteps).toBeGreaterThan(0);
    expect(collab.totals.peopleHours).toBeLessThan(current.totals.peopleHours);
    expect(auto.totals.peopleHours).toBeLessThan(collab.totals.peopleHours);
    expect(auto.savingVsCurrent).toBeGreaterThan(0);
  });
});
