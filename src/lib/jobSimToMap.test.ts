import { describe, expect, it } from 'vitest';
import type { AssessmentTest } from '../types';
import { emptyModel, applyOps } from './modelChanges';
import { jobSimOps, jobSimWork, workflowFor } from './jobSimToMap';

const sim = {
  id: 'sim1',
  title: 'Support Agent job simulation',
  description: 'A day in support.',
  scenario: { company: 'Acme', role: 'Support Agent', brief: '' },
  questions: [
    {
      type: 'desktop',
      desktop: {
        apps: ['mail', 'files', 'helpdesk', 'sheet'],
        phases: [
          { id: 'p0', title: 'Briefing', minutes: 2, scored: false, brief: 'Read this.' },
          { id: 'p1', title: 'Core', minutes: 15, scored: true, brief: 'Answer the five open tickets. Use the refund policy.' },
          { id: 'p2', title: 'Report back', minutes: 5, scored: true, brief: 'Email your lead a summary.' },
        ],
      },
    },
  ],
} as unknown as AssessmentTest;

describe('job sim on the map', () => {
  it('reads the role, apps and scored tasks', () => {
    const w = jobSimWork(sim);
    expect(w.role).toBe('Support Agent');
    expect(w.apps).toEqual(['Email', 'Help desk', 'Spreadsheet']);
    expect(w.steps.map((s) => s.name)).toEqual(['Answer the five open tickets.', 'Email your lead a summary.']);
  });
  it('adds a role, a workflow with one step per task, and apps; once only', () => {
    const actor = { uid: 'u', name: 'Sam' };
    const m0 = emptyModel('c', 'Acme');
    const { ops, workflowId } = jobSimOps(m0, sim, actor);
    const m1 = applyOps(m0, ops);
    expect(workflowFor(m1, 'sim1')?.id).toBe(workflowId);
    expect(m1.nodes.filter((n) => n.kind === 'task')).toHaveLength(2);
    expect(m1.nodes.filter((n) => n.kind === 'application')).toHaveLength(3);
    expect(m1.nodes.every((n) => n.verification === 'inferred')).toBe(true);
    expect(jobSimOps(m1, sim, actor).ops).toHaveLength(0);
  });
});
