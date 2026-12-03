import { describe, expect, it } from 'vitest';
import { DEMO_COMPANY } from '../data/demoCompany';
import { flowsFromModel } from './workflowLanes';
import { interpret } from './workflowTalk';

describe('workflow lanes from the company model', () => {
  const flows = flowsFromModel(DEMO_COMPANY);
  it('turns each demo workflow into a lane diagram, small to large', () => {
    expect(flows.length).toBeGreaterThan(2);
    const sizes = flows.map((f) => f.steps.length);
    expect([...sizes].sort((a, b) => a - b)).toEqual(sizes);
    for (const f of flows) {
      // Every step is right of the steps before it, and no two share a spot
      const spot = new Set(f.steps.map((s) => `${s.lane}:${s.col}:${s.row ?? 0}`));
      expect(spot.size).toBe(f.steps.length);
      for (const s of f.steps) for (const n of s.next ?? []) expect(f.steps.find((x) => x.id === n)!.col).toBeGreaterThan(s.col);
    }
  });
  it('reads the refund workflow: lanes, the agent, the branch labels', () => {
    const r = flows.find((f) => f.id === 'wf-refund')!;
    expect(r.lanes).toEqual(['Customer Support', 'Finance']);
    expect(r.steps.find((s) => s.id === 'ev-refund')!.who).toBe('trigger');
    expect(r.steps.find((s) => s.id === 'ap-refund')!.who).toBe('person');
    expect(Object.values(r.steps.find((s) => s.id === 'dc-amount')!.labels ?? {})).toContain('No');
  });
  it('lets the talk bar change a company workflow by step name', () => {
    const r = flows.find((f) => f.id === 'wf-refund')!;
    const reply = interpret('automate triage, I approve', flows, { flowId: r.id, who: Object.fromEntries(r.steps.map((s) => [s.id, s.who])), when: 'event', days: 3, time: '9:00' });
    expect(reply.kind === 'plan' && reply.change.who['tk-triage']).toBe('approve');
  });
});
