import { describe, expect, it } from 'vitest';
import { STANDARD_ASSESSMENTS } from '../mockData';
import { isJobSim } from '../../types';
import { checkDesktop, emptyDesktop } from '../../lib/desktop';
import { deskTestsPassed } from '../../lib/deskCode';
import { brokenReferences, nodeExec } from './jobSimHarness';
import { JOB_SIM_ANSWERS } from './jobSimAnswers';

/**
 * Every Corprax job simulation, checked like a company would want it checked (user, 2026-12-19): every check reads
 * something the day really has, nothing is earned by doing nothing, and a model answer, worked through the day as a
 * strong candidate would, earns every objective mark and makes the points each written rubric asks for.
 */

const SIMS = STANDARD_ASSESSMENTS.filter(isJobSim);

const run = async (sim: (typeof SIMS)[number], answer: string) => {
  const q = sim.questions[0];
  const project = q.desktop?.project;
  const passed = project ? await deskTestsPassed(project, JSON.parse(answer).code ?? {}, nodeExec) : {};
  return checkDesktop(q, answer, passed);
};

describe('job simulations', () => {
  it('there are job simulations for each target role', () => {
    expect(SIMS.length).toBeGreaterThanOrEqual(18);
  });

  for (const sim of SIMS) {
    const q = sim.questions[0];
    describe(sim.title, () => {
      it('every check reads something the day has', () => {
        expect(brokenReferences(q)).toEqual([]);
      });

      it('is thorough: several checks in every marked part, written work and objective checks both', () => {
        const parts = (q.desktop!.phases ?? []).filter((p) => p.scored);
        for (const [i, p] of parts.entries()) {
          const n = q.testCases.filter((tc) => tc.description.startsWith(`${i + 2}.`)).length;
          expect(n, `${p.title} has ${n} checks`).toBeGreaterThanOrEqual(p.id === 'report' ? 1 : 2);
        }
        expect(q.testCases.filter((tc) => !tc.rubric?.length).length).toBeGreaterThanOrEqual(6);
        expect(q.testCases.filter((tc) => tc.rubric?.length).length).toBeGreaterThanOrEqual(3);
      });

      it('an empty desktop earns nothing', async () => {
        const results = await run(sim, JSON.stringify(emptyDesktop(q.desktop!)));
        expect(results.filter((r) => r.passed || (r.credit ?? 0) > 0).map((r) => r.description)).toEqual([]);
      });

      const answer = JOB_SIM_ANSWERS[sim.id];
      it('has a model answer', () => expect(answer, `no model answer for ${sim.id}`).toBeTruthy());
      if (!answer) return;

      it('a model answer earns every objective mark and meets the rubrics', async () => {
        const results = await run(sim, JSON.stringify(answer(q.desktop!)));
        const live = new Set(q.testCases.filter((tc) => tc.capability).map((tc) => tc.id));
        // The AI overlay's checks need live agents, so they're left to the agents' own tests
        const missed = results.filter((r) => !live.has(r.id) && !r.passed && !(q.testCases.find((tc) => tc.id === r.id)?.rubric?.length));
        expect(missed.map((r) => `${r.description}: got ${r.actual}, wanted ${r.expected}`)).toEqual([]);
        const weak = results.filter((r) => !live.has(r.id) && q.testCases.find((tc) => tc.id === r.id)?.rubric?.length && (r.credit ?? 0) < 0.35);
        expect(weak.map((r) => `${r.description}: ${Math.round((r.credit ?? 0) * 100)}%`)).toEqual([]);
      });
    });
  }
});
