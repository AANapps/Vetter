import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Cable, ClipboardList, FileText, Gauge, Hand, Link2, Lock, Package, RotateCcw, Scissors, X, Zap } from 'lucide-react';
import {
  BoardAction, BoardState, CABLES, DEVICES, DeviceKind, MAX_ZS, MftFn, RUN_METRES, START, SheetEntries, Tone, WIRE_NAMES, WireId, act, packBoard, terminalName, unpackBoard, wireAt,
} from '../../lib/fuseBoard';
import { BoardScene, Pick, Tool, View, createBoardScene } from './boardScene';

/**
 * The fuse board job: the 3D board filling the window, tools down the left, and the job pack, parts and test sheet on
 * the right. The candidate's answer is the board as they leave it (src/lib/fuseBoard.ts).
 */

const DriverIcon: React.FC<{ className?: string; torque?: boolean }> = ({ className, torque }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    <path d="M14 10 4 20" />
    <path d="m13 7 4-4a2 2 0 0 1 2.8 0l1.2 1.2a2 2 0 0 1 0 2.8l-4 4z" />
    {torque && <path d="M14 20a5 5 0 0 0 5-5m0 0-2 1.5M19 15l1.6 2" />}
  </svg>
);

const TOOLS: { id: Tool; label: string; icon: React.FC<{ className?: string }>; help: string }[] = [
  { id: 'hand', label: 'Hand', icon: Hand, help: 'Work a switch, move a wire, fit a part' },
  { id: 'lock', label: 'Lock-off kit', icon: Lock, help: 'Click the main switch to lock or unlock it' },
  { id: 'driver', label: 'Screwdriver', icon: DriverIcon, help: 'Click the cover or socket to take it off or fit it, or a terminal to loosen it' },
  { id: 'volt', label: 'Voltage tester', icon: Zap, help: 'Click two terminals to test between them' },
  { id: 'strip', label: 'Strippers', icon: Scissors, help: 'Click the end of the new cable' },
  { id: 'sleeve', label: 'Earth sleeving', icon: Cable, help: 'Click the end of the new cable' },
  { id: 'torque', label: 'Torque driver', icon: (p) => <DriverIcon torque {...p} />, help: 'Set the torque, then click a terminal to tighten it' },
  { id: 'link', label: 'Link lead', icon: Link2, help: 'Click two terminals to join them, or the lead to take it off' },
  { id: 'mft', label: 'Test meter', icon: Gauge, help: 'Pick a test, then click two terminals, or the fitted socket' },
];

const FUNCTIONS: { id: MftFn; label: string; hint: string }[] = [
  { id: 'ohm', label: 'Continuity', hint: 'Click two terminals' },
  { id: 'ir', label: 'Insulation 500 V', hint: 'Click two terminals' },
  { id: 'zs', label: 'Loop Zs', hint: 'Click the fitted socket' },
  { id: 'rcd', label: 'RCD 30 mA', hint: 'Click the fitted socket' },
];

const TONE: Record<Tone, string> = {
  ok: 'bg-white border-slate-200 text-slate-800',
  info: 'bg-white border-slate-200 text-slate-800',
  warn: 'bg-amber-50 border-amber-300 text-amber-950',
  danger: 'bg-rose-600 border-rose-700 text-white',
};

type Panel = 'pack' | 'parts' | 'sheet';

const Cell: React.FC<{ children: React.ReactNode; head?: boolean }> = ({ children, head }) =>
  head ? <th className="px-2 py-1 text-left font-semibold text-slate-600 align-bottom">{children}</th> : <td className="px-2 py-1 tabular-nums text-slate-800 border-t border-slate-100">{children}</td>;

const JobPack: React.FC = () => (
  <div className="space-y-4 text-xs text-slate-700">
    <section className="space-y-1">
      <h3 className="font-bold text-slate-900">The job</h3>
      <ul className="list-disc pl-4 space-y-1">
        <li>One double socket in the garage, on its own 20 A circuit (a radial).</li>
        <li>The socket needs 30 mA RCD protection.</li>
        <li>Use the smallest cable that can carry 20 A along the whole route.</li>
        <li>Route: {RUN_METRES} m. Clipped to the wall, then in conduit in an insulated wall for the last drop.</li>
        <li>Terminals, board and socket: 2.0 N·m.</li>
      </ul>
    </section>
    <section className="space-y-1">
      <h3 className="font-bold text-slate-900">Cable ratings (amps)</h3>
      <table className="w-full text-xs border border-slate-200">
        <thead className="bg-slate-50">
          <tr>
            <Cell head>Twin and earth</Cell>
            <Cell head>Clipped to a wall</Cell>
            <Cell head>Conduit, insulated wall</Cell>
          </tr>
        </thead>
        <tbody>
          {CABLES.map((c) => (
            <tr key={c.kind}>
              <Cell>{c.kind} mm²</Cell>
              <Cell>{c.clipped}</Cell>
              <Cell>{c.insulated}</Cell>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
    <section className="space-y-1">
      <h3 className="font-bold text-slate-900">Highest Zs allowed</h3>
      <table className="w-full text-xs border border-slate-200">
        <thead className="bg-slate-50">
          <tr>
            <Cell head>Device</Cell>
            {MAX_ZS.map(([d]) => (
              <Cell key={d} head>{d}</Cell>
            ))}
          </tr>
        </thead>
        <tbody>
          <tr>
            <Cell>Ohms</Cell>
            {MAX_ZS.map(([d, z]) => (
              <Cell key={d}>{z.toFixed(2)}</Cell>
            ))}
          </tr>
        </tbody>
      </table>
    </section>
    <section className="space-y-1">
      <h3 className="font-bold text-slate-900">Other limits</h3>
      <p>Insulation resistance: at least 1 MΩ. RCD: trips within 300 ms.</p>
    </section>
  </div>
);

const SHEET_ROWS: { key: keyof SheetEntries; label: string; unit?: string }[] = [
  { key: 'way', label: 'Way number' },
  { key: 'r1r2', label: 'R1+R2', unit: 'Ω' },
  { key: 'irLN', label: 'Insulation, L to N', unit: 'MΩ' },
  { key: 'irLE', label: 'Insulation, L to earth', unit: 'MΩ' },
  { key: 'irNE', label: 'Insulation, N to earth', unit: 'MΩ' },
  { key: 'zs', label: 'Zs measured', unit: 'Ω' },
  { key: 'maxZs', label: 'Highest Zs allowed', unit: 'Ω' },
  { key: 'rcd', label: 'RCD trip time', unit: 'ms' },
];

export interface FuseBoardSimProps {
  value: string;
  onChange: (json: string) => void;
}

const FuseBoardSim: React.FC<FuseBoardSimProps> = ({ value, onChange }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sceneRef = useRef<BoardScene | null>(null);
  const [state, setState] = useState<BoardState>(() => unpackBoard(value));
  const stateRef = useRef(state);
  const [tool, setTool] = useState<Tool>('hand');
  const [carried, setCarried] = useState<WireId | null>(null);
  const [part, setPart] = useState<DeviceKind | null>(null);
  const [points, setPoints] = useState<string[]>([]);
  const [display, setDisplay] = useState('');
  const [fn, setFn] = useState<MftFn>('ohm');
  const [nm, setNm] = useState(1.2);
  const [panel, setPanel] = useState<Panel | null>('pack');
  const [note, setNote] = useState<{ tone: Tone; text: string; n: number } | null>(null);
  const [tip, setTip] = useState<{ pick: Pick; x: number; y: number } | null>(null);
  const [failed, setFailed] = useState(false);

  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const tell = useCallback((tone: Tone, text: string) => setNote((n) => ({ tone, text, n: (n?.n ?? 0) + 1 })), []);
  const go = useCallback(
    (a: BoardAction) => {
      const out = act(stateRef.current, a);
      if (out.state !== stateRef.current) {
        stateRef.current = out.state;
        setState(out.state);
        onChangeRef.current(packBoard(out.state));
      }
      if (out.say) tell(out.say.tone, out.say.text);
      if (out.display !== undefined) setDisplay(out.display);
      return out;
    },
    [tell]
  );
  useEffect(() => {
    if (!note) return;
    const t = setTimeout(() => setNote(null), note.tone === 'danger' ? 7000 : 4000);
    return () => clearTimeout(t);
  }, [note]);

  const choose = (t: Tool) => {
    setTool(t);
    setCarried(null);
    setPart(null);
    setPoints([]);
    setDisplay('');
    setTip(null);
  };

  // What a click on the board does with the tool in hand
  const use = (pick: Pick | null) => {
    const s = stateRef.current;
    if (!pick) return;
    if (pick.kind === 'term') {
      const id = pick.id;
      if (tool === 'driver' || tool === 'torque') {
        const out = go(tool === 'driver' ? { t: 'loosen', term: id } : { t: 'tighten', term: id, nm });
        if (out.say?.tone === 'ok') sceneRef.current?.drive(id, tool === 'driver' ? -1 : 1);
        return;
      }
      if (tool === 'volt' || tool === 'link' || tool === 'mft') {
        if (tool === 'mft' && (fn === 'zs' || fn === 'rcd')) return tell('info', 'This test plugs into the fitted socket.');
        if (points.length !== 1) {
          setPoints([id]);
          setDisplay('');
          return;
        }
        if (points[0] === id) return;
        const [a, b] = [points[0], id];
        if (tool === 'link') {
          go({ t: 'link', a, b });
          setPoints([]);
        } else {
          setPoints([a, b]);
          go(tool === 'volt' ? { t: 'volt', a, b } : { t: 'mft', fn, a, b });
        }
      }
      return;
    }
    switch (pick.kind) {
      case 'main':
        return void go({ t: tool === 'lock' ? 'lock' : 'main' });
      case 'toggle':
        return void go({ t: 'toggle' });
      case 'cover':
        return void go({ t: 'cover' });
      case 'plate':
        if (tool === 'mft') return fn === 'zs' || fn === 'rcd' ? void go({ t: 'mft', fn }) : tell('info', 'This test needs the terminals: take the socket off the wall.');
        return void go({ t: 'plate' });
      case 'sheath':
        if (tool === 'strip' && s.stripped[pick.end]) return tell('info', 'Already stripped.');
        return void go(tool === 'strip' ? { t: 'strip', end: pick.end } : { t: 'sleeve', end: pick.end });
      case 'way':
        if (part && go({ t: 'fit', kind: part, way: pick.way }).state.device) setPart(null);
        return;
      case 'link':
        return void go({ t: 'unlink' });
      case 'wire': {
        // Out of its terminal first, if it's in one
        if (s.wires[pick.id] && go({ t: 'wire', wire: pick.id, to: null }).state.wires[pick.id]) return;
        if (pick.id.startsWith('s') || !s.mainOn) setCarried(pick.id);
        else go({ t: 'wire', wire: pick.id, to: 'x' });
      }
    }
  };
  const drop = (wire: WireId, to: string | null) => {
    if (to) go({ t: 'wire', wire, to });
    setCarried(null);
  };
  const describe = (p: Pick): string => {
    const s = stateRef.current;
    switch (p.kind) {
      case 'term': {
        const w = wireAt(s, p.id);
        return `${terminalName(p.id)}${w ? ` · ${s.tight[p.id] ? `${s.tight[p.id].toFixed(1)} N·m` : 'not tightened'}` : ''}`;
      }
      case 'wire':
        return p.id.endsWith('E') && s.sleeved[p.id === 'bE' ? 'board' : 'socket'] ? WIRE_NAMES[p.id].replace('Bare earth', 'Sleeved earth') : WIRE_NAMES[p.id];
      case 'sheath':
        return `New cable, ${p.end} end`;
      case 'way':
        return `Way ${p.way}, spare`;
      case 'main':
        return `Main switch: ${s.mainOn ? 'on' : 'off'}${s.locked ? ', locked' : ''}`;
      case 'toggle':
        return `New circuit: ${s.deviceOn ? 'on' : 'off'}`;
      case 'cover':
        return s.coverOn ? 'Board cover: unscrew it' : 'Board cover: fit it';
      case 'plate':
        return tool === 'mft' ? 'Garage socket: plug the tester in' : s.plateOn ? 'Garage socket: take it off the wall' : 'Garage socket: screw it to the wall';
      case 'link':
        return 'Link lead: take it off';
    }
  };

  // The scene is made once; it calls whatever these are now
  const calls = useRef({ use, drop });
  calls.current = { use, drop };
  useEffect(() => {
    let scene: BoardScene;
    try {
      scene = createBoardScene(canvasRef.current!, {
        onHover: (p, x, y) => setTip(p ? { pick: p, x, y } : null),
        onUse: (p) => calls.current.use(p),
        onDrop: (w, t) => calls.current.drop(w, t),
      });
    } catch {
      setFailed(true);
      return;
    }
    sceneRef.current = scene;
    if (import.meta.env.DEV) (window as unknown as { __board?: BoardScene }).__board = scene;
    return () => {
      sceneRef.current = null;
      scene.dispose();
    };
  }, []);
  useEffect(() => sceneRef.current?.update(state, tool === 'volt' || tool === 'mft' || tool === 'link' ? points : [], !!part), [state, points, part, tool]);
  useEffect(() => void sceneRef.current?.setTool(tool), [tool]);
  useEffect(() => void sceneRef.current?.carry(carried), [carried]);

  // Escape puts down whatever is in hand
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && (setCarried(null), setPart(null), setPoints([]));
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const reset = () => {
    if (!window.confirm('Start the job again from the beginning? Your work on the board will be lost.')) return;
    stateRef.current = START;
    setState(START);
    onChange('');
    choose('hand');
    sceneRef.current?.goTo('job');
  };
  const holding = useMemo(() => (carried ? `${WIRE_NAMES[carried]}: click a terminal` : part ? `${DEVICES.find((d) => d.kind === part)!.label}: click a spare way on the board` : null), [carried, part]);
  const chip = 'px-2.5 h-8 rounded-md text-xs font-semibold border transition-colors';

  if (failed)
    return (
      <div className="h-full grid place-items-center p-6 text-center text-sm text-slate-700">
        <p className="max-w-sm">This simulation needs 3D graphics, and this browser has them turned off or doesn’t support them. Try an up-to-date Chrome, Edge, Firefox or Safari.</p>
      </div>
    );

  return (
    <div className="h-full flex flex-col bg-white text-slate-900 select-none">
      <div className="flex-1 min-h-0 flex">
        <nav aria-label="Tools" className="w-[104px] shrink-0 border-r border-slate-200 p-1.5 space-y-1 overflow-y-auto">
          {TOOLS.map(({ id, label, icon: Icon, help }) => (
            <button
              key={id}
              data-tool={id}
              onClick={() => choose(id)}
              aria-pressed={tool === id}
              title={help}
              className={`w-full min-h-[52px] px-1 py-1.5 rounded-lg flex flex-col items-center justify-center gap-1 text-[11px] leading-tight font-semibold transition-colors ${
                tool === id ? 'bg-indigo-600 text-white' : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Icon className="w-[18px] h-[18px]" />
              {label}
            </button>
          ))}
        </nav>

        <div className="relative flex-1 min-w-0 overflow-hidden bg-slate-200">
          <canvas ref={canvasRef} className="absolute inset-0 w-full h-full touch-none" aria-label="The fuse board, the new cable run and the garage socket, in 3D" />

          <div className="absolute top-3 left-3 flex gap-1" role="group" aria-label="Views">
            {([['job', 'Whole job'], ['board', 'Board'], ['socket', 'Socket']] as [View, string][]).map(([v, text]) => (
              <button key={v} data-view={v} onClick={() => sceneRef.current?.goTo(v)} className={`${chip} bg-white/95 border-slate-300 hover:border-slate-500 text-slate-800`}>
                {text}
              </button>
            ))}
          </div>

          {note && (
            <div key={note.n} role="status" className={`absolute top-14 inset-x-3 mx-auto w-fit max-w-md px-4 py-2.5 rounded-lg border shadow-lg text-sm font-medium pointer-events-none ${TONE[note.tone]}`}>
              {note.text}
            </div>
          )}
          {tip && !holding && (
            <div className="absolute z-10 px-2 py-1 rounded-md bg-slate-900 text-white text-xs font-medium whitespace-nowrap pointer-events-none -translate-x-1/2 -translate-y-full" style={{ left: tip.x, top: tip.y - 14 }}>
              {describe(tip.pick)}
            </div>
          )}
          {tip && holding && (
            <div className="absolute z-10 px-2 py-1 rounded-md bg-indigo-700 text-white text-xs font-medium whitespace-nowrap pointer-events-none -translate-x-1/2 -translate-y-full" style={{ left: tip.x, top: tip.y - 22 }}>
              {describe(tip.pick)}
            </div>
          )}

          {/* The tool in hand: what it does, its settings and what it reads */}
          <div className="absolute bottom-3 inset-x-3 mx-auto w-fit max-w-full bg-white border border-slate-300 rounded-xl shadow-lg px-3 py-2.5 flex flex-wrap items-center justify-center gap-x-3 gap-y-2">
            {holding ? (
              <>
                <span className="text-xs font-semibold text-slate-900">{holding}</span>
                <button onClick={() => (setCarried(null), setPart(null))} className={`${chip} border-slate-300 hover:border-slate-500`}>
                  Put it down
                </button>
              </>
            ) : (
              <span className="text-xs text-slate-700">{tool === 'mft' ? FUNCTIONS.find((f) => f.id === fn)!.hint : TOOLS.find((t) => t.id === tool)!.help}</span>
            )}
            {tool === 'torque' && (
              <div className="flex gap-1" role="group" aria-label="Torque">
                {[1.2, 2, 3].map((n) => (
                  <button key={n} data-nm={n} aria-pressed={nm === n} onClick={() => setNm(n)} className={`${chip} ${nm === n ? 'bg-indigo-600 border-indigo-600 text-white' : 'border-slate-300 hover:border-slate-500'}`}>
                    {n.toFixed(1)} N·m
                  </button>
                ))}
              </div>
            )}
            {tool === 'mft' && (
              <div className="flex flex-wrap gap-1" role="group" aria-label="Test">
                {FUNCTIONS.map((f) => (
                  <button key={f.id} data-fn={f.id} aria-pressed={fn === f.id} onClick={() => (setFn(f.id), setPoints([]), setDisplay(''))} className={`${chip} ${fn === f.id ? 'bg-indigo-600 border-indigo-600 text-white' : 'border-slate-300 hover:border-slate-500'}`}>
                    {f.label}
                  </button>
                ))}
              </div>
            )}
            {tool === 'link' && state.link && (
              <button onClick={() => (setPoints([]), go({ t: 'unlink' }))} className={`${chip} border-slate-300 hover:border-slate-500`}>
                Take the lead off
              </button>
            )}
            {(tool === 'volt' || tool === 'mft') && (
              <output data-reading className={`min-w-[7.5rem] h-9 px-3 rounded-md grid place-items-center font-mono text-base font-bold tabular-nums ${/^230|LIVE/.test(display) ? 'bg-rose-600 text-white' : 'bg-slate-900 text-emerald-300'}`}>
                {display || (points.length === 1 ? '1 of 2' : '---')}
              </output>
            )}
            {tool === 'volt' && (
              <button data-prove onClick={() => (setPoints([]), go({ t: 'prove' }))} className={`${chip} border-slate-300 hover:border-slate-500`}>
                Try it on the proving unit
              </button>
            )}
          </div>
        </div>

        {panel && (
          <aside className="w-[300px] shrink-0 border-l border-slate-200 flex flex-col min-h-0">
            <div className="h-11 px-4 flex items-center justify-between border-b border-slate-200 shrink-0">
              <h2 className="text-sm font-bold">{panel === 'pack' ? 'Job pack' : panel === 'parts' ? 'Parts' : 'Test sheet'}</h2>
              <button onClick={() => setPanel(null)} aria-label="Close" className="p-1.5 -mr-1.5 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 select-text">
              {panel === 'pack' && <JobPack />}
              {panel === 'parts' && (
                <div className="space-y-5">
                  <section className="space-y-2">
                    <h3 className="text-xs font-bold">Devices</h3>
                    {DEVICES.map((d) => {
                      const fitted = state.device?.kind === d.kind;
                      return (
                        <button
                          key={d.kind}
                          data-part={d.kind}
                          disabled={!!state.device && !fitted}
                          onClick={() => (fitted ? go({ t: 'unfit' }) : (choose('hand'), setPart(d.kind), state.coverOn && tell('info', 'The cover is on. Take it off to reach the rail.')))}
                          className={`w-full p-2.5 rounded-lg border text-left disabled:opacity-50 ${fitted || part === d.kind ? 'border-indigo-600 bg-indigo-50' : 'border-slate-200 hover:border-slate-400'}`}
                        >
                          <span className="block text-xs font-semibold">{d.label}</span>
                          <span className="block text-xs text-slate-600">{fitted ? `Fitted in way ${state.device!.way}. Click to take it off` : d.detail}</span>
                        </button>
                      );
                    })}
                  </section>
                  <section className="space-y-2">
                    <h3 className="text-xs font-bold">Cable</h3>
                    {CABLES.map((c) => (
                      <button
                        key={c.kind}
                        data-part={c.kind}
                        onClick={() => go({ t: 'cable', kind: c.kind })}
                        className={`w-full p-2.5 rounded-lg border text-left ${state.cable === c.kind ? 'border-indigo-600 bg-indigo-50' : 'border-slate-200 hover:border-slate-400'}`}
                      >
                        <span className="block text-xs font-semibold">{c.label}</span>
                        <span className="block text-xs text-slate-600">{state.cable === c.kind ? 'Run to the garage' : 'Click to run it to the garage'}</span>
                      </button>
                    ))}
                  </section>
                </div>
              )}
              {panel === 'sheet' && (
                <div className="space-y-2.5">
                  {SHEET_ROWS.map((r) => (
                    <label key={r.key} className="flex items-center justify-between gap-3 text-xs">
                      <span className="text-slate-700">{r.label}</span>
                      <span className="flex items-center gap-1.5">
                        <input
                          data-sheet={r.key}
                          value={state.sheet[r.key]}
                          onChange={(e) => go({ t: 'sheet', key: r.key, value: e.target.value.slice(0, 20) })}
                          autoComplete="off"
                          className="w-20 h-8 px-2 border border-slate-300 rounded-md text-right tabular-nums focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        />
                        <span className="w-6 text-slate-500">{r.unit}</span>
                      </span>
                    </label>
                  ))}
                  <fieldset className="pt-2 space-y-1.5">
                    <legend className="text-xs text-slate-700">The new circuit is</legend>
                    <div className="grid grid-cols-2 gap-1.5 pt-1">
                      {['Satisfactory', 'Unsatisfactory'].map((v) => (
                        <button key={v} data-verdict={v} aria-pressed={state.sheet.verdict === v} onClick={() => go({ t: 'sheet', key: 'verdict', value: v })} className={`${chip} ${state.sheet.verdict === v ? 'bg-indigo-600 border-indigo-600 text-white' : 'border-slate-300 hover:border-slate-500'}`}>
                          {v}
                        </button>
                      ))}
                    </div>
                  </fieldset>
                </div>
              )}
            </div>
          </aside>
        )}

        <nav aria-label="Papers and parts" className="w-[76px] shrink-0 border-l border-slate-200 p-1.5 flex flex-col gap-1">
          {([['pack', 'Job pack', FileText], ['parts', 'Parts', Package], ['sheet', 'Test sheet', ClipboardList]] as const).map(([id, text, Icon]) => (
            <button
              key={id}
              data-panel={id}
              aria-pressed={panel === id}
              onClick={() => setPanel(panel === id ? null : id)}
              className={`min-h-[52px] rounded-lg flex flex-col items-center justify-center gap-1 text-[11px] font-semibold ${panel === id ? 'bg-slate-900 text-white' : 'text-slate-700 hover:bg-slate-100'}`}
            >
              <Icon className="w-[18px] h-[18px]" />
              {text}
            </button>
          ))}
          <button onClick={reset} className="mt-auto min-h-[52px] rounded-lg flex flex-col items-center justify-center gap-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-100">
            <RotateCcw className="w-[18px] h-[18px]" />
            Reset
          </button>
        </nav>
      </div>
    </div>
  );
};

export default FuseBoardSim;
