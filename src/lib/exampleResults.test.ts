import { describe, expect, it } from 'vitest';
import { nodeExec } from '../data/modules/jobSimHarness';
import { splitScore } from './capabilities';
import { CLIENT_SIMS, simForClient, swapAll, swapper } from './clientSims';
import { deskTestsPassed } from './deskCode';
import { checkDesktop } from './desktop';
import { EXAMPLE_CANDIDATES, exampleAnswers } from './exampleResults';

const CLIENT = { company: 'Smith & Co', managerName: 'Sarah Jones', managerRole: 'Head of Data' };

describe('example candidates on a client’s results page', () => {
  it('no example candidate shares a name with someone in a simulation', () => {
    const text = JSON.stringify(CLIENT_SIMS);
    expect(EXAMPLE_CANDIDATES.filter((c) => text.includes(c.name) || new RegExp(`\\b${c.name.split(' ')[0]}\\b`).test(text)).map((c) => c.name)).toEqual([]);
  });

  for (const sim of CLIENT_SIMS)
    it(`${sim.title}: they rank from strong to weak`, async () => {
      const own = simForClient({ simId: sim.id, ...CLIENT })!;
      const q = own.questions[0];
      const scores: number[] = [];
      for (const { answer } of exampleAnswers(sim)) {
        const state = JSON.stringify(swapAll(answer, swapper(sim, CLIENT)));
        const passed = q.desktop?.project ? await deskTestsPassed(q.desktop.project, JSON.parse(state).code ?? {}, nodeExec) : {};
        scores.push(splitScore(q, await checkDesktop(q, state, passed)).score);
      }
      const all = scores.join(', ');
      expect(scores[0], all).toBeGreaterThanOrEqual(75);
      expect(scores[4], all).toBeLessThanOrEqual(50);
      expect(scores[4], all).toBeGreaterThan(0);
      expect(scores[0], all).toBe(Math.max(...scores));
      expect(new Set(scores).size, all).toBeGreaterThanOrEqual(3);
    });
});
