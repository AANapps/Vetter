import { AssessmentTest, Question } from '../../types';
import { MarkId } from '../../lib/fuseBoard';

/**
 * The first 3D hands-on simulation: an electrician isolates a fuse board, wires in a new garage socket and tests it.
 * The work is done on a 3D board (src/components/sim3d); its rules and marking are in src/lib/fuseBoard.ts. It stays
 * with the Corprax team until an admin approves it (AWAITING_APPROVAL in src/lib/libraryVisibility.ts).
 */

// Shown to the candidate in the brief, so they say what's marked without giving the steps away
const CHECKS: [part: number, mark: MarkId, description: string][] = [
  [1, 'lockedFirst', 'The supply is isolated properly before the board is opened'],
  [1, 'proved', 'The board is properly proved dead before any work starts'],
  [1, 'loose', 'The existing connections are left sound'],
  [2, 'device', 'The right protective device is fitted'],
  [2, 'cable', 'The right cable is used'],
  [2, 'boardLN', 'Line and neutral are in the right terminals at the board'],
  [2, 'neutralLead', 'The device’s own neutral is connected correctly'],
  [2, 'earth', 'The earth core is finished and connected correctly at both ends'],
  [2, 'socket', 'The socket is wired correctly'],
  [2, 'torque', 'Every new terminal is tightened to the job pack’s figure'],
  [2, 'nothingLive', 'The wiring is finished with nothing done on or near live parts'],
  [3, 'r1r2', 'R1+R2 is measured and recorded'],
  [3, 'insulation', 'Insulation resistance is measured and recorded for all three pairs'],
  [3, 'tidyLive', 'The circuit is fully ready before it is made live'],
  [3, 'zs', 'Zs is measured and recorded, with the right maximum'],
  [3, 'rcd', 'The RCD trip time is measured and recorded'],
  [3, 'verdict', 'The test sheet has the right way number and verdict for the work done'],
  [3, 'leftOn', 'The board is left safe and ready to use'],
];

const TASK: Question = {
  id: 'q-el-board-1',
  title: 'Wire in a garage socket',
  type: 'app',
  scene3d: 'fuse-board',
  contextData: 'Fuse board, 14 Alder Close',
  prompt: `Mrs Okafor wants a double socket in her garage for a freezer and power tools. The route is agreed and the socket’s box is on the wall. Everything you need is in the tools, the parts and the job pack.

Q1. Make the board safe to work on. With the cover off, look over the existing connections and put right anything you find.

Q2. Wire in the new socket circuit from a spare way to the garage. Choose the device and the cable from the job pack.

Q3. Test the circuit, fill in the test sheet and leave the board ready for Mrs Okafor to use.`,
  starterCode: '',
  testCases: CHECKS.map(([part, mark, description]) => ({ id: `tc-el-${mark}`, description: `Q${part} · ${description}`, input: `marks.${mark}`, expectedOutput: 'yes' })),
  timeLimitMinutes: 30,
  weight: 100,
};

export const ELECTRICIAN_SIM_ID = 'test-sim-el-01';

export const ELECTRICIAN_TESTS: AssessmentTest[] = [
  {
    id: ELECTRICIAN_SIM_ID,
    title: 'Fuse Board: Wire In and Test a New Socket',
    category: 'Trades',
    difficulty: 'Professional',
    type: 'standard',
    description: 'Work on a 3D fuse board: isolate it and prove it dead, fit the right device and cable, wire a new socket circuit, then test it and complete the test sheet.',
    estimatedMinutes: 30,
    passingScore: 70,
    totalQuestions: 1,
    skillsTested: ['Safe isolation', 'Circuit wiring', 'Inspection and testing', 'Cable and device selection'],
    roles: ['Electrician'],
    scenario: {
      company: 'Brightwell Electrical',
      role: 'Electrician',
      brief: 'You’re on a one-day job at 14 Alder Close for Brightwell Electrical. The house has a modern metal fuse board with two spare ways.',
    },
    questions: [TASK],
  },
];
