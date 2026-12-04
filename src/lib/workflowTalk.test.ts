import { describe, expect, it } from 'vitest';
import { FLOWS } from '../components/WorkflowExplorer';
import { interpret, TalkState } from './workflowTalk';

const start = (flowId: string): TalkState => ({
  flowId,
  who: Object.fromEntries(FLOWS.find((f) => f.id === flowId)!.steps.map((s) => [s.id, s.who])),
  when: 'event',
  days: 3,
  time: '9:00',
});

describe('workflow demo talk', () => {
  it('reads a schedule, a step and approval in one sentence', () => {
    const r = interpret('Every 3 days, chase payment. I approve first', FLOWS, start('medium'));
    expect(r.kind).toBe('plan');
    if (r.kind !== 'plan') return;
    expect(r.change.when).toBe('every');
    expect(r.change.days).toBe(3);
    expect(r.change.who.chase).toBe('approve');
    expect(r.change.who.invoice).toBe('person');
  });
  it('asks about approval before automating a step that moves money', () => {
    const r = interpret('automate the refunds', FLOWS, start('small'));
    expect(r.kind).toBe('ask');
    if (r.kind !== 'ask') return;
    expect(r.options.map((o) => o.change.who.refund)).toEqual(['approve', 'agent']);
  });
  it('asks which steps when only the who is said', () => {
    const r = interpret('let AI take over', FLOWS, start('medium'));
    expect(r.kind).toBe('ask');
  });
  it('switches example when the steps named are in another one', () => {
    const r = interpret('Fraud checks: AI flags, I approve', FLOWS, start('medium'));
    expect(r.kind === 'plan' && r.change.flowId).toBe('large');
    expect(r.kind === 'plan' && r.change.who.fraud).toBe('approve');
  });
  it('keeps hands-on work with a person when automating everything', () => {
    const r = interpret('Automate everything you can', FLOWS, start('large'));
    expect(r.kind === 'plan' && r.change.who.pick).toBe('person');
    expect(r.kind === 'plan' && r.change.who.stock).toBe('agent');
    expect(r.kind === 'plan' && r.change.who.fraud).toBe('approve');
  });
  it('reads a time of day', () => {
    const r = interpret('run it every day at 7am', FLOWS, start('large'));
    expect(r.kind === 'plan' && r.change.when).toBe('daily');
    expect(r.kind === 'plan' && r.change.time).toBe('7:00');
  });
});

describe('days of the week in the talk bar', () => {
  it('keeps every day named', () => {
    const r = interpret('run it every Monday and Tuesday at 9am', FLOWS, start('medium'));
    expect(JSON.stringify(r)).toContain('Runs every Monday and Tuesday at 9:00');
  });
});
