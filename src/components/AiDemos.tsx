import React, { useEffect, useRef, useState } from 'react';
import { BrandSparkle } from './Brand';
import { AnimatePresence, motion, useInView } from 'motion/react';
import { ArrowRight, BarChart3, Check, Clock, Database, FileText, LayoutDashboard, Send } from 'lucide-react';
import { useStages, useTypewriter } from './Motion';

// Looping illustrations of Corprax's AI at work for the public pages. Both are labelled Example: the job, the answer
// and the figures are made up to show the flow, not taken from a real account

const EASE = [0.22, 1, 0.36, 1] as const;

const ExampleTag = () => <span className="text-[10px] font-medium uppercase tracking-[0.14em] text-slate-400">Example</span>;

const PanelTop: React.FC<{ title: string; busy?: boolean }> = ({ title, busy }) => (
  <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-900/[0.06]">
    <div className="flex items-center gap-2.5">
      <BrandSparkle className="w-6 h-6" busy={busy} />
      <span className="text-[13px] font-semibold text-slate-900">{title}</span>
    </div>
    <ExampleTag />
  </div>
);

const JD =
  'Data Analyst, Payments team. You’ll own weekly revenue reporting in SQL and Sheets, clean messy exports and explain what moved to non-technical leads.';

// The candidates at the end, best first
const RANKED = [
  { n: 'Priya Shah', i: 'PS', score: 92, tag: 'Top match' },
  { n: 'Tom Okafor', i: 'TO', score: 84 },
  { n: 'Lena Fischer', i: 'LF', score: 77 },
  { n: 'Marcus Reid', i: 'MR', score: 61 },
];
const SHEET = [
  ['Week', 'Orders', 'Revenue'],
  ['W1', '412', '£18,240'],
  ['W2', '398', '£17,905'],
  ['W3', '455', '£20,310'],
];

// A candidate's job simulation on a screen, 6 seconds long (user, 2026-12-08): the mouse opens the email, works the
// total out in the sheet, types the reply, sends it and submits. Everything runs off one clock, so the pointer, the
// clicks and the typing stay in step. Positions are % of the screen
const SIM_S = 6;
const PATH: [number, number, number][] = [
  // [time s, x %, y %]
  [0, 58, 62],
  [0.6, 26, 31],
  [0.8, 26, 31],
  [1.4, 89, 70],
  [2.6, 89, 70],
  [3.1, 10, 58],
  [3.3, 10, 58],
  [4.8, 41, 88],
  [5.05, 41, 88],
  [5.5, 93, 5.5],
  [6, 93, 5.5],
];
const CLICKS = [0.7, 1.5, 3.2, 4.95, 5.6];
const FORMULA = '=SUM(C2:C4)';
const REPLY = 'Hi Sam, revenue was £56,455 last month. W3 was up 13% with the promo. Sheet attached.';
const smooth = (k: number) => k * k * (3 - 2 * k);
const pointerAt = (t: number) => {
  for (let i = 1; i < PATH.length; i++) {
    const [t1, x1, y1] = PATH[i];
    const [t0, x0, y0] = PATH[i - 1];
    if (t <= t1) {
      const k = smooth(Math.min(1, Math.max(0, (t - t0) / (t1 - t0))));
      return { x: x0 + (x1 - x0) * k, y: y0 + (y1 - y0) * k };
    }
  }
  const last = PATH[PATH.length - 1];
  return { x: last[1], y: last[2] };
};
const typed = (text: string, t: number, from: number, to: number) => text.slice(0, Math.round(text.length * Math.min(1, Math.max(0, (t - from) / (to - from)))));

const useClock = () => {
  const [t, setT] = useState(0);
  useEffect(() => {
    let id = 0;
    const start = performance.now();
    const tick = () => {
      const s = (performance.now() - start) / 1000;
      setT(Math.min(s, SIM_S));
      if (s < SIM_S) id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, []);
  return t;
};

const Win: React.FC<{ title: string; bar: string; className: string; children: React.ReactNode }> = ({ title, bar, className, children }) => (
  <div className={`absolute rounded-md bg-white shadow-md ring-1 ring-slate-900/[0.08] overflow-hidden ${className}`}>
    <div className={`h-[8.5%] min-h-[18px] px-2 flex items-center text-[9px] font-semibold text-white ${bar}`}>{title}</div>
    {children}
  </div>
);

const MiniDesktop: React.FC = () => {
  const t = useClock();
  const pos = pointerAt(t);
  const opened = t >= 0.7;
  const cell = t >= 1.5;
  const total = t >= 2.5;
  const replying = t >= 3.2;
  const sent = t >= 4.95;
  const submitted = t >= 5.6;
  const clicking = CLICKS.some((c) => t >= c && t < c + 0.35);
  const reply = typed(REPLY, t, 3.3, 4.7);
  return (
    <div>
      {/* The screen */}
      <div className="rounded-xl bg-slate-800 p-1.5 shadow-lg">
        <div className="relative h-[15rem] rounded-lg overflow-hidden bg-gradient-to-br from-indigo-100 via-indigo-50 to-slate-100 select-none">
          {/* The simulation's own bar: role, time left, Submit */}
          <div className="absolute inset-x-0 top-0 h-[11%] bg-white/85 backdrop-blur border-b border-slate-900/[0.06] flex items-center justify-between pl-2.5 pr-[3%]">
            <span className="flex items-center gap-1.5 text-[9.5px] font-semibold text-slate-800">
              <BrandSparkle className="w-3 h-3" /> Data Analyst · Job simulation
            </span>
            <span className="flex items-center gap-2.5">
              <span className="font-mono text-[9px] tabular-nums text-slate-500">{`00:${String(38 - Math.floor(t)).padStart(2, '0')}:12`}</span>
              <span className={`rounded-full px-2.5 py-0.5 text-[9px] font-semibold text-white btn-shine transition-transform duration-150 ${submitted && t < 5.85 ? 'scale-90' : ''}`}>
                {submitted ? 'Submitted ✓' : 'Submit'}
              </span>
            </span>
          </div>

          {/* Mail */}
          <Win title="Mail" bar="bg-sky-600" className="left-[3%] top-[15%] w-[44%] h-[81%]">
            <div className="p-1.5 space-y-1.5 text-[9.5px] leading-snug">
              <div className={`rounded px-1.5 py-1 transition-colors ${opened ? 'bg-sky-100 ring-1 ring-sky-300' : 'bg-sky-50'}`}>
                <div className="font-semibold text-slate-900 flex items-center gap-1">
                  {!opened && <span className="w-1.5 h-1.5 rounded-full bg-sky-600" />}Sam · Head of Sales
                </div>
                <div className="text-slate-600 truncate">Weekly revenue, before 10?</div>
              </div>
              {opened && !replying && (
                <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="text-slate-600">
                  Can you send me last month’s weekly revenue and what changed?
                </motion.div>
              )}
              {opened && !replying && (
                <motion.span initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="inline-block rounded bg-slate-100 ring-1 ring-slate-300 px-2 py-0.5 font-semibold text-slate-700">
                  Reply
                </motion.span>
              )}
              {replying && (
                <div className="rounded ring-1 ring-slate-200 p-1.5 min-h-[4.6rem] text-slate-700">
                  {reply}
                  {!sent && <span className="ai-caret" />}
                </div>
              )}
            </div>
            {replying && (
              <span className={`absolute right-[8%] bottom-[5%] rounded px-2 py-0.5 text-[9px] font-semibold ${sent ? 'bg-emerald-600 text-white' : 'bg-sky-600 text-white'}`}>
                {sent ? 'Sent ✓' : 'Send'}
              </span>
            )}
          </Win>

          {/* Sheets */}
          <Win title="Sheets · revenue.xlsx" bar="bg-emerald-600" className="left-[50%] top-[15%] w-[47%] h-[81%]">
            <div className="h-[10%] px-1.5 flex items-center gap-1.5 border-b border-slate-100 text-[9px] font-mono">
              <span className="italic text-slate-400">fx</span>
              <span className="text-indigo-700">{cell ? typed(FORMULA, t, 1.6, 2.4) : ''}</span>
              {cell && !total && <span className="ai-caret" />}
            </div>
            <table className="w-full text-[9.5px] tabular-nums">
              <tbody>
                {SHEET.map((r, ri) => (
                  <tr key={ri} className={ri === 0 ? 'bg-slate-50 font-semibold' : ''}>
                    {r.map((c, ci) => (
                      <td key={ci} className="border-b border-r border-slate-100 px-1.5 py-[3px] text-slate-700">
                        {c}
                      </td>
                    ))}
                  </tr>
                ))}
                <tr>
                  <td className="px-1.5 py-[3px] font-semibold text-slate-900">Total</td>
                  <td className="px-1.5 py-[3px] text-slate-700">1,265</td>
                  <td className={`px-1.5 py-[3px] font-semibold text-slate-900 ${cell ? 'outline outline-2 -outline-offset-2 outline-emerald-500' : ''} ${total && t < 3.2 ? 'bg-emerald-100' : ''}`}>
                    {total ? '£56,455' : ''}
                  </td>
                </tr>
              </tbody>
            </table>
          </Win>

          {/* The mouse, and a ring where it clicks */}
          <div className="absolute pointer-events-none z-20" style={{ left: `${pos.x}%`, top: `${pos.y}%` }}>
            {clicking && <span className="absolute -left-2.5 -top-2.5 w-5 h-5 rounded-full bg-indigo-500/30 animate-ping" />}
            <svg width="14" height="18" viewBox="0 0 14 18" className={`drop-shadow transition-transform duration-100 ${clicking ? 'scale-90' : ''}`}>
              <path d="M1 1 L1 14.5 L4.6 11.2 L7.1 16.6 L9.4 15.6 L6.9 10.3 L11.8 10.3 Z" fill="#0f172a" stroke="#ffffff" strokeWidth="1.2" strokeLinejoin="round" />
            </svg>
          </div>
        </div>
      </div>
      {/* Stand */}
      <div className="mx-auto w-14 h-2.5 bg-slate-300" style={{ clipPath: 'polygon(15% 0, 85% 0, 100% 100%, 0 100%)' }} />
      <div className="mx-auto w-28 h-1 rounded-full bg-slate-300" />
    </div>
  );
};

// For companies (user, 2026-12-08): the job description goes in, a candidate does the job simulation on its desktop and
// submits, then everyone who took it is ranked. The ranking stays up a while before it starts again
export const AiTestWriterDemo: React.FC = () => {
  const { ref, stage } = useStages([1800, SIM_S * 1000 + 400, 9000]);
  const typed = useTypewriter(JD, stage === 0, 10);
  const title = stage === 0 ? 'Corprax AI · Job simulation' : stage === 1 ? 'A candidate taking it' : 'Your candidates · marked and ranked';
  return (
    <div ref={ref} className="ai-panel overflow-hidden text-left">
      <PanelTop title={title} />
      <div className="p-5 space-y-4">
        {/* The prompt: in full while it's typed, then a line */}
        <div className="rounded-xl bg-slate-50 ring-1 ring-slate-900/[0.06] p-3.5">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
            <FileText className="w-3.5 h-3.5" /> Job description
          </div>
          <p className={`mt-1.5 text-[13px] leading-relaxed text-slate-700 min-h-[4.5rem]`}>
            {stage === 0 ? typed : JD}
            {stage === 0 && <span className="ai-caret" />}
          </p>
        </div>

        <div className="min-h-[17.5rem]">
          <AnimatePresence mode="wait">
            {stage === 0 && <motion.div key="e" exit={{ opacity: 0 }} />}
            {stage === 1 && (
              <motion.div key="desk" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                <MiniDesktop />
              </motion.div>
            )}
            {stage === 2 && (
              <motion.div key="rank" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                <div className="text-[11px] font-medium uppercase tracking-[0.12em] text-slate-400">Ranked by the work they did</div>
                <ul className="mt-2.5 space-y-2">
                  {RANKED.map((c, i) => (
                    <motion.li
                      key={c.n}
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: i * 0.15, duration: 0.3, ease: EASE }}
                      className={`flex items-center gap-3 rounded-xl px-3 py-2 ring-1 ${i === 0 ? 'ring-violet-200 bg-violet-50/60' : 'ring-slate-900/[0.06] bg-white'}`}
                    >
                      <span className="w-4 text-xs font-semibold tabular-nums text-slate-400">{i + 1}</span>
                      <span className="w-7 h-7 rounded-full bg-slate-100 text-[10px] font-semibold text-slate-600 grid place-items-center shrink-0">{c.i}</span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-1.5 text-[13px] font-semibold text-slate-900">
                          {c.n}
                          {c.tag && <span className="rounded-full btn-shine text-white px-1.5 py-px text-[9px] font-semibold">{c.tag}</span>}
                        </span>
                        <span className="mt-1 block h-1 rounded-full bg-slate-100 overflow-hidden">
                          <motion.span
                            className="block h-full rounded-full ai-gradient"
                            initial={{ width: 0 }}
                            animate={{ width: `${c.score}%` }}
                            transition={{ delay: 0.2 + i * 0.15, duration: 0.6, ease: EASE }}
                          />
                        </span>
                      </span>
                      <span className="font-mono text-sm font-semibold tabular-nums text-slate-900">{c.score}</span>
                    </motion.li>
                  ))}
                </ul>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
};

const ANSWER = 'Refunds are booked as new negative rows, but the dashboard sums gross orders first, so a refund never comes off.';
// The candidate's test, question by question, as the AI marks it
const MARKED = [
  { q: 'Join orders to customers', mark: 'right' },
  { q: 'Monthly revenue in a pivot', mark: 'right' },
  { q: 'Clean the duplicate rows', mark: 'right' },
  { q: 'Spot the refund bug', mark: 'partly' },
  { q: 'Explain it to your manager', mark: 'right' },
] as const;

// For candidates: someone finishes a test, the AI marks each answer, and they've passed. Feedback only, no score
export const AiMarkingDemo: React.FC = () => {
  const { ref, stage } = useStages([2600, MARKED.length * 380 + 500, 6000]);
  const typed = useTypewriter(ANSWER, stage === 0, 14);
  return (
    <div ref={ref} className="ai-panel overflow-hidden text-left">
      <PanelTop title={stage === 0 ? 'Data Analyst skills test' : 'Corprax AI · Marking'} busy={stage === 1} />
      <div className="p-5 space-y-4 min-h-[19rem]">
        <AnimatePresence mode="wait">
          {stage === 0 && (
            <motion.div key="test" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="space-y-4">
              {/* The questions, the last one on the go */}
              <div className="flex items-center gap-1.5">
                {MARKED.map((m, i) => (
                  <span
                    key={m.q}
                    className={`w-7 h-7 rounded-full text-xs font-semibold grid place-items-center ${
                      i < MARKED.length - 1 ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200' : 'cx-bubble-on'
                    }`}
                  >
                    {i + 1}
                  </span>
                ))}
              </div>
              <div>
                <div className="text-[11px] font-medium uppercase tracking-[0.12em] text-slate-400">Question 5 of 5 · Written answer</div>
                <p className="mt-1.5 text-[14px] font-medium text-slate-900">Why could the revenue dashboard be counting refunded orders?</p>
              </div>
              <div className="rounded-xl bg-slate-50 ring-1 ring-slate-900/[0.06] p-3.5 text-[13px] leading-relaxed text-slate-700 min-h-[4.5rem]">
                {typed}
                <span className="ai-caret" />
              </div>
              <div className="flex justify-end">
                <span className="btn-shine text-white rounded-full px-4 py-1.5 text-[13px] font-semibold">Submit test</span>
              </div>
            </motion.div>
          )}
          {stage >= 1 && (
            <motion.div key="mark" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="space-y-3">
              <ul className="space-y-2">
                {MARKED.map((m, i) => (
                  <motion.li
                    key={m.q}
                    initial={stage === 2 ? false : { opacity: 0, x: -6 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: i * 0.38, duration: 0.3, ease: EASE }}
                    className="flex items-center justify-between gap-3 text-[13px]"
                  >
                    <span className="text-slate-700 truncate">
                      {i + 1}. {m.q}
                    </span>
                    <motion.span
                      initial={stage === 2 ? false : { opacity: 0, scale: 0.6 }}
                      animate={{ opacity: 1, scale: 1 }}
                      transition={{ delay: i * 0.38 + 0.3, duration: 0.25, ease: EASE }}
                      className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${m.mark === 'right' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}
                    >
                      {m.mark === 'right' ? 'Right' : 'Partly right'}
                    </motion.span>
                  </motion.li>
                ))}
              </ul>
              <AnimatePresence>
                {stage === 2 && (
                  <motion.div
                    initial={{ opacity: 0, y: 8, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    transition={{ duration: 0.45, ease: EASE }}
                    className="btn-shine text-white rounded-xl px-4 py-3"
                  >
                    <div className="flex items-center gap-2 text-[14px] font-semibold">
                      <span className="w-5 h-5 rounded-full bg-white/25 grid place-items-center">
                        <Check className="w-3 h-3" strokeWidth={3} />
                      </span>
                      You passed
                    </div>
                    <p className="mt-1 text-[12px] text-white/90">On your profile now. To improve: say how you’d fix the refund bug, not just find it.</p>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
};

const AGENT_PROMPT = 'I want an agent to create weekly dashboards and send them to the team every week.';
// The agent as a flow on the map: nodes, and the edges data flows along (user, 2026-12-08: nodes, not a list)
const NODE_W = 148;
const NODE_H = 44;
const NODES = [
  { Icon: Clock, title: 'Every Monday', sub: '9:00, weekly', x: 14, y: 18 },
  { Icon: Database, title: 'Look up database', sub: 'Orders, last 7 days', x: 14, y: 136 },
  { Icon: BarChart3, title: 'Analyse', sub: 'Totals and changes', x: 174, y: 76 },
  { Icon: LayoutDashboard, title: 'Create dashboard', sub: 'Weekly sales', x: 334, y: 18 },
  { Icon: Send, title: 'Send to everyone', sub: 'Sales team, 12', x: 334, y: 136 },
];
const PEOPLE = [{ x: 352, i: 'AM' }, { x: 408, i: 'JB' }, { x: 464, i: 'SK' }];
const PEOPLE_Y = 238;
const EDGES = [
  'M 88 62 C 88 95, 88 100, 88 136',
  'M 162 158 C 172 158, 160 98, 174 98',
  'M 322 98 C 336 98, 320 40, 334 40',
  'M 408 62 C 408 95, 408 100, 408 136',
  ...PEOPLE.map((p) => `M 408 180 C 408 205, ${p.x} 205, ${p.x} ${PEOPLE_Y - 13}`),
];
const STEP = 0.55; // seconds for data to cross one edge in the test run

// Dots of data running along each edge in turn: the chain one edge after another, then out to every person at once
const DataFlow: React.FC<{ loop: boolean }> = ({ loop }) => {
  const cycle = 5 * STEP + (loop ? 1.2 : 0);
  return (
    <svg viewBox="0 0 496 262" className="absolute inset-0 w-full h-full pointer-events-none" aria-hidden="true">
      {EDGES.map((d, i) => {
        const start = Math.min(i, 4) * STEP;
        const a = (start / cycle).toFixed(3);
        const b = ((start + STEP) / cycle).toFixed(3);
        return (
          <circle key={d} r={4} fill="#24509a" opacity={0} style={{ filter: 'drop-shadow(0 0 3px rgba(123,76,240,0.7))' }}>
            <animateMotion
              path={d}
              dur={`${cycle}s`}
              repeatCount={loop ? 'indefinite' : '1'}
              fill="freeze"
              calcMode="linear"
              keyPoints="0;0;1;1"
              keyTimes={`0;${a};${b};1`}
            />
            <animate
              attributeName="opacity"
              dur={`${cycle}s`}
              repeatCount={loop ? 'indefinite' : '1'}
              fill="freeze"
              values="0;0;1;1;0;0"
              keyTimes={`0;${a};${(+a + 0.01).toFixed(3)};${(+b - 0.01).toFixed(3)};${b};1`}
            />
          </circle>
        );
      })}
    </svg>
  );
};

// For Corprax Work (user, 2026-12-08): someone asks for an agent in a sentence, Corprax lays it out as nodes on the map,
// data runs through it once as a test, then it's live with data flowing on its schedule
export const AgentFlowDemo: React.FC = () => {
  const { ref, stage } = useStages([AGENT_PROMPT.length * 16 + 500, NODES.length * 350 + 900, 5 * STEP * 1000 + 600, 8000]);
  const typed = useTypewriter(AGENT_PROMPT, stage === 0, 16);
  // When data reaches each node in the test run (the edge into it finishes)
  const reachAt = (i: number) => (i === 0 ? 0.1 : i * STEP);
  return (
    <div ref={ref} className="ai-panel overflow-hidden text-left">
      <PanelTop title="Corprax AI · Agent builder" busy={stage === 1 || stage === 2} />
      <div className="p-5 space-y-4">
        {/* The prompt comes first */}
        <div className="rounded-xl bg-slate-50 ring-1 ring-slate-900/[0.06] p-3.5">
          <div className="text-[11px] font-medium text-slate-500">You</div>
          <p className="mt-1 text-[13px] leading-relaxed text-slate-800 min-h-[2.6rem]">
            {stage === 0 ? typed : AGENT_PROMPT}
            {stage === 0 && <span className="ai-caret" />}
          </p>
        </div>
        {/* The map */}
        <div className="dot-grid relative rounded-xl ring-1 ring-slate-900/[0.06] overflow-hidden">
          <svg viewBox="0 0 496 262" className="w-full h-auto block" aria-hidden="true">
            <defs>
              <linearGradient id="af-edge" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="496" y2="262">
                <stop offset="0" stopColor="#24509a" />
                <stop offset="0.5" stopColor="#24509a" />
                <stop offset="1" stopColor="#24509a" />
              </linearGradient>
            </defs>
            {stage >= 1 &&
              EDGES.map((d, i) => (
                <motion.path
                  key={d}
                  d={d}
                  fill="none"
                  stroke={stage >= 2 ? 'url(#af-edge)' : '#cbd5e1'}
                  strokeWidth={1.75}
                  strokeLinecap="round"
                  initial={stage >= 2 ? false : { pathLength: 0 }}
                  animate={{ pathLength: 1 }}
                  transition={{ delay: stage === 1 ? 0.3 + Math.min(i, 4) * 0.35 : 0, duration: 0.35 }}
                />
              ))}
            {stage >= 1 &&
              NODES.map((n, i) => (
                <motion.g
                  key={n.title}
                  initial={stage >= 2 ? false : { opacity: 0, scale: 0.85 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ delay: stage === 1 ? i * 0.35 : 0, duration: 0.3, ease: EASE }}
                  style={{ transformOrigin: `${n.x + NODE_W / 2}px ${n.y + NODE_H / 2}px` }}
                >
                  <foreignObject x={n.x} y={n.y} width={NODE_W} height={NODE_H}>
                    <div className="h-full flex items-center gap-2 rounded-lg bg-white ring-1 ring-slate-900/[0.1] px-2 shadow-sm">
                      <span className="w-6 h-6 rounded-md btn-shine text-white grid place-items-center shrink-0">
                        <n.Icon className="w-3 h-3" />
                      </span>
                      <span className="min-w-0 flex-1 leading-tight">
                        <span className="block text-[11px] font-semibold text-slate-900 truncate">{n.title}</span>
                        <span className="block text-[10px] text-slate-500 truncate">{n.sub}</span>
                      </span>
                    </div>
                  </foreignObject>
                  {/* Ticked as the test run's data reaches it: a badge on its corner */}
                  {stage >= 2 && (
                    <motion.g
                      initial={stage >= 3 ? false : { scale: 0 }}
                      animate={{ scale: 1 }}
                      transition={{ delay: stage === 2 ? reachAt(i) + 0.35 : 0, duration: 0.2 }}
                      style={{ transformOrigin: `${n.x + NODE_W - 2}px ${n.y + 2}px` }}
                    >
                      <circle cx={n.x + NODE_W - 2} cy={n.y + 2} r={7} fill="#10b981" stroke="#ffffff" strokeWidth={2} />
                      <path d={`M ${n.x + NODE_W - 5} ${n.y + 2} l 2 2 l 4 -4`} fill="none" stroke="#ffffff" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
                    </motion.g>
                  )}
                </motion.g>
              ))}
            {stage >= 1 &&
              PEOPLE.map((p, i) => (
                <motion.g
                  key={p.i}
                  initial={stage >= 2 ? false : { opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ delay: stage === 1 ? 1.6 + i * 0.1 : 0 }}
                >
                  <circle cx={p.x} cy={PEOPLE_Y} r={13} fill="#ffffff" stroke="#cbd5e1" />
                  <text x={p.x} y={PEOPLE_Y + 3.5} textAnchor="middle" fontSize="9.5" fontWeight="600" fill="#475569">
                    {p.i}
                  </text>
                </motion.g>
              ))}
          </svg>
          {/* Data flowing along the edges: once through as the test run, then on a loop while live. Its own SVG, remounted per
              stage, so the animation clock starts with the stage */}
          {stage >= 2 && <DataFlow key={stage} loop={stage === 3} />}
        </div>
        <div className="h-9 flex items-center justify-between gap-3">
          <AnimatePresence mode="wait">
            {stage === 1 && (
              <motion.span key="b" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="ai-shimmer text-[13px] font-medium">
                Building the agent on your map…
              </motion.span>
            )}
            {stage === 2 && (
              <motion.span key="t" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="ai-shimmer text-[13px] font-medium">
                Test run with this week’s data…
              </motion.span>
            )}
            {stage === 3 && (
              <motion.div key="l" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="w-full flex items-center justify-between gap-3">
                <span className="text-xs text-slate-500">Test passed · next run Monday 9:00</span>
                <span className="btn-shine text-white rounded-full px-4 py-2 text-[13px] font-semibold inline-flex items-center gap-1.5">
                  Turn on agent <ArrowRight className="w-3.5 h-3.5" />
                </span>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
};

// A slow sideways stream of the skills Corprax tests, under the heroes
const SKILLS = [
  'SQL',
  'Python',
  'React',
  'Excel modelling',
  'Data cleaning',
  'Financial analysis',
  'QA and testing',
  'Node APIs',
  'Dashboards',
  'Sales discovery',
  'Marketing analytics',
  'Clinical reasoning',
  'Consulting cases',
  'Written communication',
];
// It only moves while it's on screen
export const SkillsMarquee: React.FC = () => {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref);
  return (
  <div ref={ref} className="ai-marquee-mask overflow-hidden" aria-hidden="true">
    <div className="ai-marquee" data-paused={!inView}>
      {[...SKILLS, ...SKILLS].map((s, i) => (
        <span key={i} className="mx-2 shrink-0 rounded-full border border-slate-200 bg-white px-4 py-1.5 text-[13px] font-medium text-slate-600">
          {s}
        </span>
      ))}
    </div>
  </div>
  );
};
