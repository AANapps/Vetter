import { describe, expect, it } from 'vitest';
import { DEMO_COMPANY } from '../data/demoCompany';
import { REPORT_TEMPLATES, buildReport, reportMarkdown, type ReportTemplate } from './reports';
import { defaultInputs } from './forecast';
import { emptyScenario, simulateWorkflow } from './simulation';

const model = DEMO_COMPANY;

describe('reports', () => {
  it('builds every template, each section stating its basis', () => {
    for (const t of Object.keys(REPORT_TEMPLATES) as ReportTemplate[]) {
      const r = buildReport(t, { model, runs: [], evals: [] });
      expect(r.sections.length, t).toBeGreaterThan(0);
      for (const s of r.sections) expect(s.basis.length).toBeGreaterThan(0);
    }
  });

  it('risk analysis finds the sole approver, the vacant role and agent risks', () => {
    const r = buildReport('risk-analysis', { model, runs: [], evals: [] });
    const text = r.sections.map((s) => `${s.heading}: ${s.lines.join(' ')}`).join('\n');
    expect(text).toMatch(/Single points of failure: Daniel Reyes/);
    expect(text).toMatch(/Vacant roles: Billing Specialist/);
    expect(text).toMatch(/AI agent risks: .*Lead Research Agent/);
  });

  it('workflow efficiency uses the latest simulation, labelled', async () => {
    const run = await simulateWorkflow(model, { ...emptyScenario('wf-refund'), decisions: { 'dc-amount': 'Yes' } });
    const r = buildReport('workflow-efficiency', { model, runs: [run], evals: [] });
    const refund = r.sections.find((s) => s.heading === 'Customer refund')!;
    expect(refund.basis).toContain('simulation');
    expect(refund.lines.join(' ')).toMatch(/assumed timings/);
  });

  it('business case needs a forecast, and is labelled an estimate when there is one', () => {
    expect(buildReport('automation-case', { model, runs: [], evals: [] }).sections[0].heading).toBe('No forecast yet');
    const forecast = { ...defaultInputs(model), workflows: [{ workflowId: 'wf-starter', volumePerMonth: 10, growthPctPerMonth: 2 }] };
    const r = buildReport('automation-case', { model, runs: [], evals: [], forecast });
    expect(r.sections.filter((s) => s.basis.includes('estimate'))).toHaveLength(3);
    expect(reportMarkdown(r)).toMatch(/Not guaranteed/);
    expect(reportMarkdown(r)).toMatch(/Demo data/);
  });
});
