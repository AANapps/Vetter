import { describe, expect, it } from 'vitest';
import { STANDARD_ASSESSMENTS } from '../mockData';
import { AGENT_QUESTIONS, withAgentWork } from './aiAgentTasks';
import { AGENT_TASKS_OPEN } from '../../lib/features';
import { RETIRED_TESTS } from '../../lib/libraryVisibility';
import { JobPosting } from '../../types';
import { withJobAi } from '../../lib/jobTests';

// As they are with the agents on, whether or not they're on yet
const ALL = withAgentWork(STANDARD_ASSESSMENTS, !AGENT_TASKS_OPEN);

describe('a live agent in every AI test of a job category', () => {
  it('every skills test in the AI categories has one, last, in a total of 100 marks', () => {
    const ai = ALL.filter((t) => !RETIRED_TESTS.has(t.id) && (['AI Engineering', 'AI Strategy'].includes(t.category) || AGENT_QUESTIONS[t.familyId ?? t.id]) && t.id !== 'test-sim-aie-01');
    expect(ai.length).toBeGreaterThanOrEqual(15);
    for (const t of ai) {
      const last = t.questions[t.questions.length - 1];
      expect([t.id, last.desktop?.apps.includes('agents')]).toEqual([t.id, true]);
      expect([t.id, t.questions.reduce((n, q) => n + q.weight, 0)]).toEqual([t.id, 100]);
      expect(t.questions.every((q) => q.type === 'case' || q.weight > 0)).toBe(true);
    }
    for (const id of Object.keys(AGENT_QUESTIONS)) expect(ai.some((t) => t.id === id)).toBe(true);
  });
  it('each has three blind spots, its files, and nothing in the prompt that gives them away', () => {
    for (const [id, q] of Object.entries(AGENT_QUESTIONS)) {
      const task = q.desktop!.work!.agents!.tasks[0];
      expect([id, task.pitfalls.length]).toEqual([id, 3]);
      const names = q.desktop!.files!.map((f) => f.name);
      expect(task.data!.every((d) => names.includes(d))).toBe(true);
      expect(JSON.stringify(q)).not.toMatch(/undefined|NaN/);
      for (const p of task.pitfalls) expect(q.prompt).not.toContain(p.why);
    }
  });
  it('works out its figures from the files', () => {
    const facts = (id: string) => AGENT_QUESTIONS[id].desktop!.work!.agents!.tasks[0].facts!;
    const rows = (id: string, f: string) => AGENT_QUESTIONS[id].desktop!.files!.find((x) => x.name === f)!.content.trim().split('\n').slice(1);
    const log = rows('test-pyeng-01', 'job_log.csv').map((r) => r.split(','));
    const ok = new Set(log.filter((r) => r[2] === 'ok').map((r) => r[0]));
    expect(new Set(log.filter((r) => !ok.has(r[0])).map((r) => r[0])).size).toBe(5);
    const rag = rows('test-rag-01', 'retrieval_test.csv');
    expect(facts('test-rag-01')).toContain(`${rag.filter((r) => r.includes('-2026')).length} of 40`);
    const human = rows('test-llmeval-01', 'human_review.csv');
    const judge = rows('test-llmeval-01', 'judge_results.csv').filter((r) => !r.includes(',billing,') && /,pass\s*$/.test(r)).length;
    expect(facts('test-llmeval-01')).toContain(`${judge + human.filter((r) => /,pass,/.test(r)).length} of 50`);
    for (const id of ['R-304', 'R-308', 'R-315', 'R-322']) expect(rows('test-agents-01', 'refund_runs.csv').find((r) => r.startsWith(id))).toContain('completed');
  });
  it('a job with AI turned off leaves no agent task without its agent', () => {
    for (const id of Object.keys(AGENT_QUESTIONS)) {
      const t = withJobAi(ALL.find((x) => x.id === id)!, { aiMode: 'none' } as JobPosting);
      for (const q of t.questions) if (q.type === 'desktop') expect([id, q.testCases.length > 0]).toEqual([id, true]);
    }
  });
});
