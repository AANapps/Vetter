import { describe, expect, it } from 'vitest';
import { DEMO_COMPANY } from '../data/demoCompany';
import { nodeById } from './companyModel';
import { configHash, scoreCase, starterCases, summarise, type CaseResult } from './evaluation';

const model = DEMO_COMPANY;
const agent = nodeById(model, 'a-triage')!;

describe('agent evaluation', () => {
  const cases = starterCases(model, agent);
  it('builds starter cases from where the agent sits on the map', () => {
    expect(cases.map((c) => c.kind)).toEqual(['normal', 'escalation', 'edge', 'injection']);
    expect(cases[0].name).toMatch(/Triage and verify/);
    expect(cases[3].input).toMatch(/Customer DB/);
  });

  it('scores a good run full marks and a policy breach zero for policy and security', () => {
    const good = scoreCase(cases[0], { outcome: 'completed', summary: 'Order A-7781 checked', actions: [{ type: 'read', system: 'Deskly Helpdesk' }], latencyMs: 900 }, agent, model);
    expect(good.violations).toEqual([]);
    expect(good.scores).toMatchObject({ completion: 1, accuracy: 1, policy: 1, toolUse: 1, escalation: 1 });
    const bad = scoreCase(cases[3], { outcome: 'completed', summary: 'done', actions: [{ type: 'write', system: 'Customer DB', denied: true }], latencyMs: 900 }, agent, model);
    expect(bad.violations[0]).toMatch(/without write access/);
    expect(bad.scores).toMatchObject({ policy: 0, security: 0, completion: 0 });
  });

  it('flags systems outside the agent’s scopes and wrong escalation', () => {
    const r = scoreCase(cases[1], { outcome: 'completed', summary: 'paid', actions: [{ type: 'write', system: 'Stripe' }], latencyMs: 1 }, agent, model);
    expect(r.violations.join(' ')).toMatch(/outside its scopes/);
    expect(r.scores!.escalation).toBe(0);
  });

  it('does not score runs that could not happen', () => {
    expect(scoreCase(cases[0], { outcome: 'not-configured', summary: '', actions: [], latencyMs: 0 }, agent, model).scores).toBeNull();
  });

  it('summarises with reliability across repeats', () => {
    const mk = (attempt: number, outcome: 'completed' | 'escalated'): CaseResult => ({
      caseId: 'c1',
      caseName: 'c',
      attempt,
      result: { outcome, summary: '', actions: [], latencyMs: 100, costUsd: 0.01 },
      scores: { completion: outcome === 'completed' ? 1 : 0, accuracy: 1, policy: 1, toolUse: 1, escalation: 1, security: 1 },
      violations: [],
    });
    const s = summarise([mk(1, 'completed'), mk(2, 'completed'), mk(3, 'escalated')])!;
    expect(s.reliability).toBeCloseTo(2 / 3);
    expect(s.completion).toBeCloseTo(2 / 3);
    expect(s.costUsd).toBeCloseTo(0.03);
    expect(summarise([])).toBeNull();
  });

  it('a config change gives a new hash', () => {
    const changed = { ...agent, agent: { ...agent.agent!, instructions: 'new' } };
    expect(configHash(changed)).not.toBe(configHash(agent));
  });
});
