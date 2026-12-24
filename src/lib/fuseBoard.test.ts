import { describe, expect, it } from 'vitest';
import { act, BoardAction, BoardState, marksOf, packBoard, START, unpackBoard, voltageBetween } from './fuseBoard';
import { checkAppState } from './appSimulation';
import { STANDARD_ASSESSMENTS } from '../data/mockData';
import { approveTest, awaitingApproval, EMPTY_VISIBILITY, testHidden, toggleTestHidden } from './libraryVisibility';
import { inCompanySector } from './sectors';
import { ELECTRICIAN_TESTS } from '../data/modules/electricianSim';

const run = (actions: BoardAction[], from: BoardState = START) => actions.reduce((s, a) => act(s, a).state, from);
const Q = ELECTRICIAN_TESTS[0].questions[0];
const score = (s: BoardState) => checkAppState(Q, packBoard(s)).filter((c) => c.passed).length;

const ISOLATE: BoardAction[] = [
  { t: 'main' }, { t: 'lock' }, { t: 'cover' }, { t: 'prove' },
  { t: 'volt', a: 'ms-Lout', b: 'ms-Nout' }, { t: 'volt', a: 'e0', b: 'ms-Lout' }, { t: 'volt', a: 'n0', b: 'e0' },
  { t: 'prove' },
];
const tighten = (...terms: string[]): BoardAction[] => terms.map((term) => ({ t: 'tighten', term, nm: 2 }));
const WIRE: BoardAction[] = [
  ...tighten('n3'),
  { t: 'fit', kind: 'B20-RCBO', way: 5 }, { t: 'cable', kind: '2.5' },
  { t: 'strip', end: 'board' }, { t: 'strip', end: 'socket' }, { t: 'sleeve', end: 'board' }, { t: 'sleeve', end: 'socket' },
  { t: 'wire', wire: 'bL', to: 'r-L' }, { t: 'wire', wire: 'bN', to: 'r-N' }, { t: 'wire', wire: 'bE', to: 'e5' }, { t: 'wire', wire: 'fN', to: 'n5' },
  { t: 'wire', wire: 'sL', to: 's-L' }, { t: 'wire', wire: 'sN', to: 's-N' }, { t: 'wire', wire: 'sE', to: 's-E' },
  ...tighten('r-L', 'r-N', 'e5', 'n5', 's-L', 's-N', 's-E'),
];
const DEAD: BoardAction[] = [
  { t: 'link', a: 'r-L', b: 'e6' }, { t: 'mft', fn: 'ohm', a: 's-L', b: 's-E' }, { t: 'unlink' },
  { t: 'mft', fn: 'ir', a: 's-L', b: 's-N' }, { t: 'mft', fn: 'ir', a: 's-L', b: 's-E' }, { t: 'mft', fn: 'ir', a: 's-N', b: 's-E' },
];
const LIVE: BoardAction[] = [
  { t: 'plate' }, { t: 'cover' }, { t: 'lock' }, { t: 'main' }, { t: 'toggle' },
  { t: 'mft', fn: 'zs' }, { t: 'mft', fn: 'rcd' }, { t: 'toggle' },
];
const SHEET: BoardAction[] = Object.entries({ way: '5', r1r2: '0.27', irLN: '>999', irLE: '>999', irNE: '>999', zs: '0.48', maxZs: '2.19', rcd: '24 ms', verdict: 'Satisfactory' }).map(
  ([key, value]) => ({ t: 'sheet', key, value }) as BoardAction
);
const ALL = [...ISOLATE, ...WIRE, ...DEAD, ...LIVE, ...SHEET];

describe('the fuse board simulation', () => {
  it('gives a job done right every mark, and an untouched board none', () => {
    const done = run(ALL);
    expect(Object.entries(marksOf(done)).filter(([, v]) => v !== 'yes')).toEqual([]);
    expect(score(done)).toBe(Q.testCases.length);
    expect(score(START)).toBe(0);
    expect(Q.testCases.length).toBe(Object.keys(marksOf(START)).length);
  });
  it('keeps the incoming tails live with the main switch off', () => {
    const off = run([{ t: 'main' }, { t: 'cover' }]);
    expect(voltageBetween(off, 'ms-Lin', 'e0')).toBe(230);
    expect(voltageBetween(off, 'ms-Lout', 'e0')).toBe(0);
    expect(run([{ t: 'tighten', term: 'ms-Lin', nm: 2 }], off).unsafe).toHaveLength(1);
  });
  it('refuses and remembers work on a live board', () => {
    const s = run([{ t: 'cover' }, { t: 'fit', kind: 'B20-RCBO', way: 5 }]);
    expect(s.device).toBeNull();
    expect(s.unsafe).toHaveLength(2);
  });
  it('does not count proving dead when the tester was not proved first, or not proved again', () => {
    expect(run(ISOLATE.filter((_, i) => i !== 3)).provedDead).toBe(false);
    expect(run(ISOLATE.slice(0, -1)).provedDead).toBe(false);
  });
  it('trips when the link lead is left on', () => {
    const s = run([...ISOLATE, ...WIRE, DEAD[0], { t: 'plate' }, { t: 'cover' }, { t: 'lock' }, { t: 'main' }]);
    const out = act(s, { t: 'toggle' });
    expect(out.say?.tone).toBe('danger');
    expect(out.state.deviceOn).toBe(false);
    expect(out.state.mainOn).toBe(true);
  });
  it('shows a loose terminal in the readings', () => {
    const loose = run([...ISOLATE, ...WIRE.filter((a) => !(a.t === 'tighten' && a.term === 's-E')), DEAD[0]]);
    expect(act(loose, { t: 'mft', fn: 'ohm', a: 's-L', b: 's-E' }).display).toBe('1.17 Ω');
  });
  it('shows a short on the insulation test while the link is on', () => {
    const s = run([...ISOLATE, ...WIRE, DEAD[0]]);
    expect(act(s, { t: 'mft', fn: 'ir', a: 's-L', b: 's-E' }).display).toBe('0.00 MΩ');
  });
  it('drops old test results when the wiring changes', () => {
    const s = run([...ISOLATE, ...WIRE, ...DEAD, { t: 'loosen', term: 's-N' }]);
    expect(s.readings).toEqual({});
  });
  it('never trips a device with no RCD, and marks the wrong device down', () => {
    const mcb = WIRE.map((a) => (a.t === 'fit' ? { ...a, kind: 'B20-MCB' as const } : a.t === 'wire' && a.wire === 'bN' ? { ...a, to: 'n5' } : a)).filter((a) => !(a.t === 'wire' && a.wire === 'fN'));
    const s = run([...ISOLATE, ...mcb, ...DEAD, ...LIVE.slice(0, 5)]);
    expect(act(s, { t: 'mft', fn: 'rcd' }).display).toBe('>300 ms');
    expect(marksOf(s).device).toBe('no');
  });
  it('resumes from a saved answer', () => {
    const s = run(ALL);
    expect(unpackBoard(packBoard(s))).toEqual(s);
    expect(unpackBoard('')).toEqual(START);
  });
});

describe('approving a new library test', () => {
  const listed = STANDARD_ASSESSMENTS.filter((t) => t.questions.some((q) => q.scene3d));
  it('is in the library once, hidden until approved, then shown to every sector', () => {
    expect(listed.map((t) => t.id)).toEqual(['test-sim-el-01']);
    const [t] = listed;
    expect(testHidden(EMPTY_VISIBILITY, t)).toBe(true);
    const approved = approveTest(EMPTY_VISIBILITY, t.id);
    expect(awaitingApproval(approved, t.id)).toBe(false);
    expect(testHidden(approved, t)).toBe(false);
    expect(inCompanySector('tech')(t)).toBe(true);
    // Hidden again later, it stays approved
    expect(testHidden(toggleTestHidden(approved, t.id), t)).toBe(true);
    expect(testHidden(toggleTestHidden(toggleTestHidden(approved, t.id), t.id), t)).toBe(false);
  });
});
