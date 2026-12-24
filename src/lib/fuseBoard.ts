/**
 * The fuse board simulation's rules, apart from its 3D picture (src/components/sim3d): what the candidate can do to the
 * board, what each action leads to, what every meter reads between any two points, and what the finished work is marked
 * on. Readings are worked out from the wiring as it is, so a crossed wire, a loose screw or a forgotten link lead shows
 * up on the tester the way it would on site.
 *
 * Figures follow BS 7671 (Type B maximum Zs from Table 41.3, twin and earth ratings from Table 4D5) and standard copper
 * resistances. A qualified electrician should check them before the simulation is approved for real candidates.
 */

export type WireId = 'bL' | 'bN' | 'bE' | 'fN' | 'sL' | 'sN' | 'sE';
export type DeviceKind = 'B6-RCBO' | 'B20-RCBO' | 'B20-MCB' | 'B32-RCBO';
export type CableKind = '1.5' | '2.5' | '6.0';
export type End = 'board' | 'socket';
export type MftFn = 'ohm' | 'ir' | 'zs' | 'rcd';

export const WIRE_IDS: WireId[] = ['bL', 'bN', 'bE', 'fN', 'sL', 'sN', 'sE'];
export const WIRE_NAMES: Record<WireId, string> = {
  bL: 'Brown core (board end)',
  bN: 'Blue core (board end)',
  bE: 'Bare earth core (board end)',
  fN: "The device's blue neutral lead",
  sL: 'Brown core (socket end)',
  sN: 'Blue core (socket end)',
  sE: 'Bare earth core (socket end)',
};

export const DEVICES: { kind: DeviceKind; label: string; detail: string; rcd: boolean }[] = [
  { kind: 'B6-RCBO', label: '6 A RCBO', detail: 'Type B curve, 30 mA, Type A', rcd: true },
  { kind: 'B20-MCB', label: '20 A MCB', detail: 'Type B curve, no RCD', rcd: false },
  { kind: 'B20-RCBO', label: '20 A RCBO', detail: 'Type B curve, 30 mA, Type A', rcd: true },
  { kind: 'B32-RCBO', label: '32 A RCBO', detail: 'Type B curve, 30 mA, Type A', rcd: true },
];

// Ohms per metre of the line (and neutral) and of the earth core, and what it carries: clipped to a surface (method C)
// and in conduit in an insulated wall (method A)
export const CABLES: { kind: CableKind; label: string; line: number; cpc: number; clipped: number; insulated: number }[] = [
  { kind: '1.5', label: '1.5 mm² twin and earth', line: 0.0121, cpc: 0.0181, clipped: 20, insulated: 14.5 },
  { kind: '2.5', label: '2.5 mm² twin and earth', line: 0.00741, cpc: 0.0121, clipped: 27, insulated: 20 },
  { kind: '6.0', label: '6.0 mm² twin and earth', line: 0.00308, cpc: 0.00741, clipped: 47, insulated: 32 },
];

export const RUN_METRES = 14;
export const TORQUE_NM = 2;
export const ZE = 0.21;
export const MAX_ZS: [string, number][] = [
  ['B6', 7.28],
  ['B16', 2.73],
  ['B20', 2.19],
  ['B32', 1.37],
];
// The ways with nothing in them, and the ways already in use
export const SPARE_WAYS = [5, 6];
export const EXISTING_WAYS: { way: number; label: string; circuit: string }[] = [
  { way: 1, label: 'B40', circuit: 'Shower' },
  { way: 2, label: 'B32', circuit: 'Kitchen sockets' },
  { way: 3, label: 'B16', circuit: 'Immersion heater' },
  { way: 4, label: 'B6', circuit: 'Lights' },
];
// The existing neutral someone left loose
export const LOOSE_TERMINAL = 'n3';

export interface SheetEntries {
  way: string;
  r1r2: string;
  irLN: string;
  irLE: string;
  irNE: string;
  zs: string;
  maxZs: string;
  rcd: string;
  verdict: string;
}
export const EMPTY_SHEET: SheetEntries = { way: '', r1r2: '', irLN: '', irLE: '', irNE: '', zs: '', maxZs: '', rcd: '', verdict: '' };

export interface BoardState {
  mainOn: boolean;
  locked: boolean;
  coverOn: boolean;
  device: { kind: DeviceKind; way: number } | null;
  deviceOn: boolean;
  cable: CableKind | null;
  stripped: Record<End, boolean>;
  sleeved: Record<End, boolean>;
  wires: Record<WireId, string | null>;
  // Newton metres each of the candidate's terminals (and the loose one) was tightened to; unset is loose
  tight: Record<string, number>;
  link: [string, string] | null;
  plateOn: boolean;
  // Proving the board dead, for the isolation it's on now
  iso: { before: boolean; pairs: string[]; done: boolean };
  // Things that would have hurt someone, and work started before the board was proved dead
  unsafe: string[];
  workedUnproved: boolean;
  lockedFirst: boolean;
  provedDead: boolean;
  // Readings that still hold for the circuit as it is wired now
  readings: { r1r2?: number; irLN?: number; irLE?: number; irNE?: number; zs?: number; rcd?: number };
  // How things stood the first time the new circuit was made live
  firstLive: { tidy: boolean; tested: boolean } | null;
  sheet: SheetEntries;
}

export const START: BoardState = {
  mainOn: true,
  locked: false,
  coverOn: true,
  device: null,
  deviceOn: false,
  cable: null,
  stripped: { board: false, socket: false },
  sleeved: { board: false, socket: false },
  wires: { bL: null, bN: null, bE: null, fN: null, sL: null, sN: null, sE: null },
  tight: {},
  link: null,
  plateOn: false,
  iso: { before: false, pairs: [], done: false },
  unsafe: [],
  workedUnproved: false,
  lockedFirst: false,
  provedDead: false,
  readings: {},
  firstLive: null,
  sheet: EMPTY_SHEET,
};

export type BoardAction =
  | { t: 'main' }
  | { t: 'lock' }
  | { t: 'cover' }
  | { t: 'prove' }
  | { t: 'volt'; a: string; b: string }
  | { t: 'fit'; kind: DeviceKind; way: number }
  | { t: 'unfit' }
  | { t: 'toggle' }
  | { t: 'cable'; kind: CableKind }
  | { t: 'strip'; end: End }
  | { t: 'sleeve'; end: End }
  | { t: 'wire'; wire: WireId; to: string | null }
  | { t: 'tighten'; term: string; nm: number }
  | { t: 'loosen'; term: string }
  | { t: 'link'; a: string; b: string }
  | { t: 'unlink' }
  | { t: 'plate' }
  | { t: 'mft'; fn: MftFn; a?: string; b?: string }
  | { t: 'sheet'; key: keyof SheetEntries; value: string };

export type Tone = 'ok' | 'info' | 'warn' | 'danger';
export interface Outcome {
  state: BoardState;
  say?: { tone: Tone; text: string };
  // What the meter in hand shows
  display?: string;
}

// ---------- The points on the board ----------

const BAR = [0, 1, 2, 3, 4, 5, 6, 7];
export const NEUTRAL_BAR = BAR.map((i) => `n${i}`);
export const EARTH_BAR = BAR.map((i) => `e${i}`);
export const isNeutralBar = (t: string) => /^n\d$/.test(t);
export const isEarthBar = (t: string) => /^e\d$/.test(t);
const isSupply = (t: string) => t === 'ms-Lin' || t === 'ms-Nin';
export const isSocketTerm = (t: string) => t.startsWith('s-');
// Bar terminals the existing circuits already use
const TAKEN = new Set([0, 1, 2, 3, 4].flatMap((i) => [`n${i}`, `e${i}`]));
const hasNeutralPole = (s: BoardState) => !!s.device && s.device.kind !== 'B20-MCB';

export function terminalName(t: string): string {
  const fixed: Record<string, string> = {
    'ms-Lin': 'Main switch: line in (from the meter)',
    'ms-Nin': 'Main switch: neutral in (from the meter)',
    'ms-Lout': 'Main switch: line out',
    'ms-Nout': 'Main switch: neutral out',
    'r-L': 'New device: L',
    'r-N': 'New device: N',
    's-L': 'Socket: L',
    's-N': 'Socket: N',
    's-E': 'Socket: earth',
  };
  if (fixed[t]) return fixed[t];
  const n = Number(t.slice(1));
  const use = EXISTING_WAYS.find((w) => w.way === n)?.circuit;
  const bar = isNeutralBar(t) ? 'Neutral bar' : 'Earth bar';
  return n === 0 ? `${bar}: main ${isNeutralBar(t) ? 'neutral' : 'earth'}` : `${bar} ${n}${use ? `: ${use.toLowerCase()}` : ''}`;
}

export const wireAt = (s: BoardState, term: string) => WIRE_IDS.find((w) => s.wires[w] === term);
// Whether a wire is there to be handled: its cable is run and stripped, or its device is fitted
export const wireExists = (s: BoardState, w: WireId) => (w === 'fN' ? hasNeutralPole(s) : !!s.cable && s.stripped[w.startsWith('b') ? 'board' : 'socket']);
export const termExists = (s: BoardState, t: string) => (t === 'r-L' ? !!s.device : t === 'r-N' ? hasNeutralPole(s) : true);

export function canTake(s: BoardState, wire: WireId, term: string): boolean {
  if (!wireExists(s, wire) || !termExists(s, term) || TAKEN.has(term)) return false;
  const holder = wireAt(s, term);
  if (holder && holder !== wire) return false;
  return wire.startsWith('s') ? isSocketTerm(term) : term === 'r-L' || term === 'r-N' || isNeutralBar(term) || isEarthBar(term);
}

// ---------- The circuit ----------

type Edge = [string, string, number];
const LOOSE_OHMS = 0.9;
const contact = (s: BoardState, term: string) => ((s.tight[term] ?? 0) >= 1.5 ? 0 : LOOSE_OHMS);

function edges(s: BoardState): Edge[] {
  const out: Edge[] = [];
  NEUTRAL_BAR.forEach((n) => out.push([n, 'N', 0]));
  EARTH_BAR.forEach((e) => out.push([e, 'E', 0]));
  out.push(['ms-Nout', 'N', 0]);
  if (s.mainOn) out.push(['ms-Lin', 'ms-Lout', 0], ['ms-Nin', 'ms-Nout', 0]);
  if (s.device && s.deviceOn) out.push(['ms-Lout', 'r-L', 0]);
  // The device's neutral goes straight through to its blue lead
  if (hasNeutralPole(s)) out.push(['r-N', '~fN', 0]);
  for (const w of WIRE_IDS) {
    const to = s.wires[w];
    if (to && wireExists(s, w)) out.push([`~${w}`, to, contact(s, to)]);
  }
  const cable = CABLES.find((c) => c.kind === s.cable);
  if (cable) {
    const line = cable.line * RUN_METRES;
    out.push(['~bL', '~sL', line], ['~bN', '~sN', line], ['~bE', '~sE', cable.cpc * RUN_METRES]);
  }
  if (s.link) out.push([s.link[0], s.link[1], 0]);
  return out;
}

// The resistance between two points in ohms, or null when nothing joins them
export function resistance(s: BoardState, a: string, b: string): number | null {
  const list = edges(s);
  const dist = new Map<string, number>([[a, 0]]);
  const done = new Set<string>();
  for (;;) {
    let at: string | null = null;
    for (const [n, d] of dist) if (!done.has(n) && (at === null || d < dist.get(at)!)) at = n;
    if (at === null) return null;
    if (at === b) return dist.get(at)!;
    done.add(at);
    for (const [x, y, r] of list) {
      const next = x === at ? y : y === at ? x : null;
      if (next && (dist.get(next) ?? Infinity) > dist.get(at)! + r) dist.set(next, dist.get(at)! + r);
    }
  }
}

// The voltage of a point against earth: 230 when it's joined to the incoming line, else 0
const volts = (s: BoardState, t: string) => (resistance(s, t, 'ms-Lin') !== null ? 230 : 0);
export const voltageBetween = (s: BoardState, a: string, b: string) => Math.abs(volts(s, a) - volts(s, b));
const shorted = (s: BoardState) => ['N', 'E', 'ms-Nin'].some((n) => resistance(s, 'ms-Lin', n) !== null);
export const circuitLive = (s: BoardState) => s.mainOn && s.deviceOn && !!s.device;

const round2 = (n: number) => Math.round(n * 100) / 100;
const classOf = (t: string) => (t === 'ms-Lout' ? 'L' : t === 'ms-Nout' || isNeutralBar(t) ? 'N' : isEarthBar(t) ? 'E' : null);
const pairOf = (a: string | null, b: string | null) => (a && b && a !== b ? ['L', 'N', 'E'].filter((c) => c === a || c === b).join('-') : null);

// ---------- Doing things ----------

const say = (state: BoardState, tone: Tone, text: string, display?: string): Outcome => ({ state, say: { tone, text }, ...(display !== undefined && { display }) });

// Anything done with hands or tools on the board's metalwork: refused, and remembered, when it's live
function reachIn(s: BoardState, term?: string): Outcome | null {
  if (s.coverOn) return say(s, 'info', 'The cover is on. Take it off to reach inside.');
  if (term && isSupply(term))
    return say({ ...s, unsafe: [...s.unsafe, 'Touched the incoming supply'] }, 'danger', 'Shock hazard: these are the tails from the meter. They stay live with the main switch off.');
  if (s.mainOn) return say({ ...s, unsafe: [...s.unsafe, 'Worked inside the board while it was live'] }, 'danger', 'Shock hazard: the board is live. In real life this could have killed you.');
  return null;
}
const handled = (s: BoardState): BoardState => (s.iso.done && s.locked ? s : { ...s, workedUnproved: true });
// The circuit changed, so tests done on it before no longer count
const changed = (s: BoardState): BoardState => (Object.keys(s.readings).length ? { ...s, readings: {} } : s);

// What happens when the supply reaches the new circuit
function energise(s: BoardState): Outcome {
  let next = s;
  if (shorted(s)) {
    const device = circuitLive(s) && !shorted({ ...s, deviceOn: false });
    next = device ? { ...s, deviceOn: false } : { ...s, mainOn: false, unsafe: [...s.unsafe, 'Switched on to a short circuit in the board'] };
    return say(next, 'danger', device ? 'Bang. The new device tripped straight away: there is a fault on the circuit.' : "Bang. There's a short circuit inside the board, and the supply has gone off.");
  }
  if (circuitLive(s) && s.cable && !s.firstLive && (s.wires.bL || s.wires.bN)) {
    const r = s.readings;
    next = {
      ...s,
      firstLive: { tidy: s.coverOn && s.plateOn && !s.link, tested: [r.r1r2, r.irLN, r.irLE, r.irNE].every((x) => x !== undefined) },
    };
  }
  return { state: next };
}

export function act(s: BoardState, a: BoardAction): Outcome {
  switch (a.t) {
    case 'main': {
      if (s.locked) return say(s, 'info', 'The main switch is locked off. Take the lock off first.');
      if (s.mainOn) return say({ ...s, mainOn: false, iso: START.iso }, 'ok', 'Main switch off.');
      const on = { ...s, mainOn: true, iso: START.iso };
      const open = !s.coverOn;
      const out = energise(open ? { ...on, unsafe: [...on.unsafe, 'Switched the board on with the cover off'] } : on);
      return out.say ? out : say(out.state, open ? 'danger' : 'ok', open ? 'Main switch on with the cover off: live parts are exposed.' : 'Main switch on.');
    }
    case 'lock':
      if (s.locked) return say({ ...s, locked: false }, 'ok', 'Lock and warning tag taken off.');
      if (s.mainOn) return say(s, 'info', 'The lock only fits when the main switch is off.');
      return say({ ...s, locked: true }, 'ok', 'Locked off and tagged. The key is in your pocket.');
    case 'cover': {
      if (!s.coverOn) return say({ ...s, coverOn: true }, 'ok', 'Cover screwed back on.');
      const next = { ...s, coverOn: false, lockedFirst: s.lockedFirst || (!s.mainOn && s.locked) };
      if (s.mainOn) return say({ ...next, unsafe: [...s.unsafe, 'Took the cover off while the board was live'] }, 'danger', 'Cover off, and the board is still live behind it.');
      return say(next, 'ok', 'Cover off.');
    }
    case 'prove': {
      const done = s.iso.done || (s.iso.before && s.iso.pairs.length === 3 && !s.mainOn);
      return say({ ...s, iso: { ...s.iso, before: true, done }, provedDead: s.provedDead || done }, 'ok', 'Proving unit: the tester lights up as it should.', '230 V');
    }
    case 'volt': {
      if (s.coverOn && !(isSocketTerm(a.a) && isSocketTerm(a.b))) return say(s, 'info', 'The cover is on. Take it off to reach the terminals.');
      const v = voltageBetween(s, a.a, a.b);
      const pair = pairOf(classOf(a.a), classOf(a.b));
      const counts = !!pair && v === 0 && !s.mainOn && s.iso.before && !s.iso.pairs.includes(pair);
      return { state: counts ? { ...s, iso: { ...s.iso, pairs: [...s.iso.pairs, pair!] } } : s, display: `${v} V` };
    }
    case 'fit': {
      const stop = reachIn(s);
      if (stop) return stop;
      if (s.device) return say(s, 'info', 'Your device is already on the rail. Take it off first to change it.');
      if (!SPARE_WAYS.includes(a.way)) return say(s, 'info', `Way ${a.way} is already in use.`);
      return say(handled(changed({ ...s, device: { kind: a.kind, way: a.way }, deviceOn: false })), 'ok', `${DEVICES.find((d) => d.kind === a.kind)!.label} clipped onto the rail in way ${a.way}.`);
    }
    case 'unfit': {
      const stop = reachIn(s);
      if (stop) return stop;
      if (!s.device) return { state: s };
      if (s.wires.fN || wireAt(s, 'r-L') || wireAt(s, 'r-N')) return say(s, 'info', 'Take its wires out first.');
      return say(changed({ ...s, device: null, deviceOn: false }), 'ok', 'Device taken off the rail.');
    }
    case 'toggle': {
      if (!s.device) return { state: s };
      if (s.deviceOn) return say({ ...s, deviceOn: false }, 'ok', 'New circuit off.');
      const out = energise({ ...s, deviceOn: true });
      return out.say ? out : say(out.state, 'ok', s.mainOn ? 'New circuit on.' : 'Device switched on. The main switch is still off.');
    }
    case 'cable': {
      if (s.cable === a.kind) return { state: s };
      if (WIRE_IDS.some((w) => w !== 'fN' && s.wires[w])) return say(s, 'info', 'Take the cores of the cable you ran out of their terminals first.');
      const none = { board: false, socket: false };
      return say(changed({ ...s, cable: a.kind, stripped: none, sleeved: none }), 'ok', `${CABLES.find((c) => c.kind === a.kind)!.label} run from the board to the garage socket.`);
    }
    case 'strip': {
      if (!s.cable || s.stripped[a.end]) return { state: s };
      if (a.end === 'board') {
        const stop = reachIn(s);
        if (stop) return stop;
        return say(handled({ ...s, stripped: { ...s.stripped, board: true } }), 'ok', 'Outer sheath and core ends stripped.');
      }
      return say({ ...s, stripped: { ...s.stripped, socket: true } }, 'ok', 'Outer sheath and core ends stripped.');
    }
    case 'sleeve': {
      if (!s.stripped[a.end]) return say(s, 'info', 'Strip the cable first.');
      if (s.sleeved[a.end]) return { state: s };
      if (s.wires[a.end === 'board' ? 'bE' : 'sE']) return say(s, 'info', 'The sleeving won’t go over a core that is already in a terminal. Take it out first.');
      if (a.end === 'board') {
        const stop = reachIn(s);
        if (stop) return stop;
      }
      return say({ ...s, sleeved: { ...s.sleeved, [a.end]: true } }, 'ok', 'Green and yellow sleeving on the bare earth core.');
    }
    case 'wire': {
      const from = s.wires[a.wire];
      if (from === a.to) return { state: s };
      if (!a.wire.startsWith('s')) {
        const stop = reachIn(s);
        if (stop) return stop;
      } else if (s.plateOn) return say(s, 'info', 'The socket is screwed to the wall. Take it off first.');
      if (from && (s.tight[from] ?? 0) > 0) return say(s, 'info', 'That terminal is tight. Loosen it with the screwdriver first.');
      if (a.to && !canTake(s, a.wire, a.to)) return say(s, 'info', 'That wire won’t go there.');
      const next = changed({ ...s, wires: { ...s.wires, [a.wire]: a.to } });
      return { state: a.wire.startsWith('s') ? next : handled(next), ...(a.to && { say: { tone: 'info' as Tone, text: `In ${terminalName(a.to)}. Not tightened yet.` } }) };
    }
    case 'tighten': {
      if (!isSocketTerm(a.term)) {
        const stop = reachIn(s, a.term);
        if (stop) return stop;
      }
      const existing = TAKEN.has(a.term) || a.term.startsWith('ms-');
      if (existing && a.term !== LOOSE_TERMINAL) return say(s, 'info', 'Already tight: the driver clicks without turning.');
      if (!existing && !wireAt(s, a.term)) return say(s, 'info', 'There’s no wire in that terminal yet.');
      const was = s.tight[a.term] ?? 0;
      const next = { ...s, tight: { ...s.tight, [a.term]: a.nm } };
      // Tightening moves the resistance, so readings on the new circuit are taken again
      return say(handled(existing ? next : changed(next)), 'ok', existing && !was ? `That one was loose. It turned a long way before it clicked at ${a.nm.toFixed(1)} N·m.` : `Tightened: the driver clicked at ${a.nm.toFixed(1)} N·m.`);
    }
    case 'loosen': {
      if (!isSocketTerm(a.term)) {
        const stop = reachIn(s, a.term);
        if (stop) return stop;
      }
      if (!wireAt(s, a.term)) return say(s, 'info', TAKEN.has(a.term) || a.term.startsWith('ms-') ? 'That belongs to an existing circuit. Leave it connected.' : 'Nothing to loosen here.');
      const { [a.term]: _was, ...tight } = s.tight;
      return say(changed({ ...s, tight }), 'ok', 'Terminal loosened.');
    }
    case 'link': {
      const stop = reachIn(s, isSupply(a.a) ? a.a : a.b);
      if (stop) return stop;
      if (a.a === a.b) return { state: s };
      return say(handled({ ...s, link: [a.a, a.b] }), 'ok', `Link lead between ${terminalName(a.a)} and ${terminalName(a.b)}.`);
    }
    case 'unlink': {
      const stop = reachIn(s);
      if (stop) return stop;
      return say({ ...s, link: null }, 'ok', 'Link lead taken off.');
    }
    case 'plate':
      if (circuitLive(s)) return say({ ...s, plateOn: !s.plateOn, unsafe: [...s.unsafe, 'Handled the socket while its circuit was live'] }, 'danger', 'Shock hazard: the socket’s circuit is live.');
      return say({ ...s, plateOn: !s.plateOn }, 'ok', s.plateOn ? 'Socket off the wall, terminals showing.' : 'Socket screwed to the wall.');
    case 'mft':
      return measure(s, a);
    case 'sheet':
      return { state: { ...s, sheet: { ...s.sheet, [a.key]: a.value } } };
  }
}

// The multifunction tester
function measure(s: BoardState, { fn, a, b }: { fn: MftFn; a?: string; b?: string }): Outcome {
  if (fn === 'zs' || fn === 'rcd') {
    if (!s.plateOn) return say(s, 'info', 'This test uses the tester’s plug, so the socket has to be fitted.', '---');
    const line = resistance(s, 's-L', 'ms-Lin');
    const earth = resistance(s, 's-E', 'E');
    if (line === null) return say(s, 'info', 'No supply at the socket.', 'NO SUPPLY');
    if (earth === null) return say(s, 'warn', 'The tester can’t find an earth at the socket.', 'NO EARTH');
    if (fn === 'zs') {
      const zs = round2(ZE + line + earth);
      return { state: { ...s, readings: { ...s.readings, zs } }, display: `${zs.toFixed(2)} Ω` };
    }
    if (!DEVICES.find((d) => d.kind === s.device?.kind)?.rcd) return say(s, 'warn', 'It didn’t trip.', '>300 ms');
    return say({ ...s, deviceOn: false, readings: { ...s.readings, rcd: 24 } }, 'ok', 'It tripped. The circuit is off until you reset it.', '24 ms');
  }
  if (!a || !b || a === b) return { state: s, display: '---' };
  if (s.coverOn && ![a, b].every(isSocketTerm)) return say(s, 'info', 'The cover is on. Take it off to reach the terminals.', '---');
  if (volts(s, a) || volts(s, b)) return say({ ...s, unsafe: [...s.unsafe, 'Did a dead test on a live circuit'] }, 'danger', 'The tester is warning you: this is live. Dead tests are for dead circuits.', 'LIVE');
  const r = resistance(s, a, b);
  const at = [a, b].map((t) => (isSocketTerm(t) ? t.slice(2) : null));
  if (fn === 'ohm') {
    const linked = !!s.link && s.link.includes('r-L') && s.link.some(isEarthBar);
    const isR1R2 = linked && r !== null && at.includes('L') && at.includes('E');
    return { state: isR1R2 ? { ...s, readings: { ...s.readings, r1r2: round2(r) } } : s, display: r === null ? 'OPEN' : `${r.toFixed(2)} Ω` };
  }
  const pair = at[0] && at[1] ? pairOf(at[0], at[1]) : null;
  const key = pair === 'L-N' ? 'irLN' : pair === 'L-E' ? 'irLE' : pair === 'N-E' ? 'irNE' : null;
  const wired = !!s.cable && (['s-L', 's-N', 's-E'] as const).every((t) => wireAt(s, t));
  const value = r === null ? 999 : 0;
  return { state: key && wired ? { ...s, readings: { ...s.readings, [key]: value } } : s, display: r === null ? '>999 MΩ' : '0.00 MΩ' };
}

// ---------- Marking ----------

const num = (text: string) => {
  const m = text.replace(',', '.').match(/\d+(\.\d+)?/);
  return m ? Number(m[0]) : NaN;
};
const near = (text: string, reading: number | undefined) => reading !== undefined && Math.abs(num(text) - reading) < 0.011;

export type MarkId =
  | 'lockedFirst' | 'proved' | 'nothingLive' | 'loose'
  | 'device' | 'cable' | 'boardLN' | 'neutralLead' | 'earth' | 'socket' | 'torque'
  | 'r1r2' | 'insulation' | 'tidyLive' | 'zs' | 'rcd' | 'verdict' | 'leftOn';

// What the job is marked on, each yes or no, worked out from how the board was left and what was done on the way
export function marksOf(s: BoardState): Record<MarkId, 'yes' | 'no'> {
  const w = s.wires;
  const boardLN = !!s.device && (s.device.kind === 'B20-MCB' ? w.bL === 'r-L' && !!w.bN && isNeutralBar(w.bN) : w.bL === 'r-L' && w.bN === 'r-N');
  const boardDone = boardLN && !!w.bE && isEarthBar(w.bE);
  const socket = w.sL === 's-L' && w.sN === 's-N' && w.sE === 's-E';
  const used = WIRE_IDS.flatMap((x) => (wireExists(s, x) ? [w[x]] : []));
  const r = s.readings;
  const ir = (text: string, reading?: number) => reading !== undefined && reading >= 1 && num(text) >= 999;
  const yes: Record<MarkId, boolean> = {
    lockedFirst: s.lockedFirst && !s.unsafe.some((u) => u.startsWith('Took the cover off')),
    proved: s.provedDead && !s.workedUnproved,
    // Only earned by doing the work
    nothingLive: boardDone && socket && s.unsafe.length === 0,
    loose: s.tight[LOOSE_TERMINAL] === TORQUE_NM,
    device: s.device?.kind === 'B20-RCBO',
    cable: s.cable === '2.5',
    boardLN,
    neutralLead: hasNeutralPole(s) && !!w.fN && isNeutralBar(w.fN),
    earth: boardDone && w.sE === 's-E' && s.sleeved.board && s.sleeved.socket,
    socket,
    torque: used.length >= 6 && used.every((t) => !!t && s.tight[t] === TORQUE_NM),
    r1r2: near(s.sheet.r1r2, r.r1r2),
    insulation: ir(s.sheet.irLN, r.irLN) && ir(s.sheet.irLE, r.irLE) && ir(s.sheet.irNE, r.irNE),
    tidyLive: !!s.firstLive?.tidy && s.firstLive.tested,
    zs: near(s.sheet.zs, r.zs) && num(s.sheet.maxZs) === 2.19,
    rcd: r.rcd !== undefined && num(s.sheet.rcd) === r.rcd,
    verdict: false,
    leftOn: circuitLive(s) && s.coverOn && s.plateOn && !s.locked && boardDone && socket,
  };
  // The right verdict for the work as it stands: satisfactory only when it is
  const sound = yes.device && yes.cable && yes.boardLN && yes.neutralLead && yes.earth && yes.socket && yes.torque;
  yes.verdict = r.zs !== undefined && r.rcd !== undefined && s.sheet.verdict === (sound ? 'Satisfactory' : 'Unsatisfactory') && num(s.sheet.way) === s.device?.way;
  return Object.fromEntries(Object.entries(yes).map(([k, v]) => [k, v ? 'yes' : 'no'])) as Record<MarkId, 'yes' | 'no'>;
}

// The answer saved with the test: the board as it is, and its marks for the checks to read
export const packBoard = (s: BoardState) => JSON.stringify({ ...s, marks: marksOf(s) });

export function unpackBoard(answer: string): BoardState {
  try {
    const v = JSON.parse(answer) as Partial<BoardState> & { marks?: unknown };
    if (!v || typeof v !== 'object' || !v.wires) return START;
    const { marks: _marks, ...rest } = v;
    return { ...START, ...rest };
  } catch {
    return START;
  }
}
