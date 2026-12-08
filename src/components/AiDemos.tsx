import React, { useRef } from 'react';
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

// A candidate's job simulation in miniature: an email comes in, they work it out in the spreadsheet and reply
const MiniDesktop: React.FC = () => {
  const t = (s: number) => ({ delay: s, duration: 0.3, ease: EASE });
  return (
    <div className="relative h-[16.5rem] rounded-xl overflow-hidden ring-1 ring-slate-900/[0.08] bg-gradient-to-br from-sky-100 via-indigo-100 to-pink-100">
      {/* Mail */}
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={t(0.1)} className="absolute left-2.5 top-2.5 w-[46%] rounded-lg bg-white shadow-md ring-1 ring-slate-900/[0.08] overflow-hidden">
        <div className="h-5 px-2 flex items-center text-[9px] font-semibold text-white bg-sky-600">Mail</div>
        <div className="p-2 space-y-1.5 text-[10px] leading-snug">
          <motion.div initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} transition={t(0.4)} className="rounded bg-sky-50 p-1.5">
            <div className="font-semibold text-slate-900">Sam · Head of Sales</div>
            <div className="text-slate-600">Can you send me last month’s weekly revenue before 10?</div>
          </motion.div>
          <motion.div initial={{ opacity: 0, x: 6 }} animate={{ opacity: 1, x: 0 }} transition={t(3.1)} className="rounded bg-emerald-50 p-1.5">
            <div className="font-semibold text-slate-900">You → Sam</div>
            <div className="text-slate-600">Revenue was £56,455, W3 up 13%. Sheet attached.</div>
          </motion.div>
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={t(3.5)} className="text-[9px] font-semibold text-emerald-700">
            ✓ Sent
          </motion.div>
        </div>
      </motion.div>
      {/* Spreadsheet */}
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={t(0.9)} className="absolute right-2.5 top-8 w-[50%] rounded-lg bg-white shadow-md ring-1 ring-slate-900/[0.08] overflow-hidden">
        <div className="h-5 px-2 flex items-center text-[9px] font-semibold text-white bg-emerald-600">Sheets · revenue.xlsx</div>
        <table className="w-full text-[9.5px] tabular-nums">
          <tbody>
            {SHEET.map((r, ri) => (
              <motion.tr key={ri} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={t(1.1 + ri * 0.2)} className={ri === 0 ? 'bg-slate-50 font-semibold' : ''}>
                {r.map((c, ci) => (
                  <td key={ci} className="border-b border-r border-slate-100 px-1.5 py-0.5 text-slate-700">
                    {c}
                  </td>
                ))}
              </motion.tr>
            ))}
            <motion.tr initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={t(2.2)}>
              <td className="px-1.5 py-0.5 font-semibold text-slate-900">Total</td>
              <td className="px-1.5 py-0.5 text-slate-700">1,265</td>
              <td className="px-1.5 py-0.5">
                <motion.span initial={{ backgroundColor: 'rgba(16,185,129,0.25)' }} animate={{ backgroundColor: 'rgba(16,185,129,0)' }} transition={{ delay: 2.6, duration: 0.8 }} className="rounded px-0.5 font-semibold text-slate-900">
                  £56,455
                </motion.span>
              </td>
            </motion.tr>
          </tbody>
        </table>
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={t(2.2)} className="px-1.5 py-1 text-[9px] font-mono text-indigo-700 bg-indigo-50/60">
          =SUM(C2:C4)
        </motion.div>
      </motion.div>
      {/* Database: the query behind the numbers */}
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={t(0.6)} className="absolute left-2.5 bottom-2.5 w-[42%] rounded-lg bg-white shadow-md ring-1 ring-slate-900/[0.08] overflow-hidden">
        <div className="h-5 px-2 flex items-center text-[9px] font-semibold text-white bg-amber-500">SQL · sales.db</div>
        <pre className="m-0 px-2 py-1.5 text-[9px] leading-snug font-mono text-slate-700 whitespace-pre-wrap">
          {'SELECT week, SUM(amount)\nFROM orders GROUP BY week;'}
        </pre>
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={t(1.0)} className="px-2 pb-1.5 text-[9px] font-semibold text-emerald-700">
          ✓ 3 rows exported
        </motion.div>
      </motion.div>
      {/* Team chat: a colleague's question mid-task */}
      <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={t(1.7)} className="absolute left-[46%] bottom-2.5 w-[29%] rounded-lg bg-white shadow-lg ring-1 ring-slate-900/[0.08] overflow-hidden z-10">
        <div className="h-5 px-2 flex items-center text-[9px] font-semibold text-white bg-violet-600">Chat · #sales</div>
        <div className="p-1.5 space-y-1 text-[9.5px] leading-snug">
          <div className="text-slate-600"><span className="font-semibold text-slate-900">Jo:</span> Was W3 the promo?</div>
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={t(2.5)} className="text-slate-600"><span className="font-semibold text-slate-900">You:</span> Yes, up 13%</motion.div>
        </div>
      </motion.div>
      {/* Dashboard: the chart built from the sheet */}
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={t(2.3)} className="absolute right-2.5 bottom-2.5 w-[21%] rounded-lg bg-white shadow-md ring-1 ring-slate-900/[0.08] overflow-hidden">
        <div className="h-5 px-2 flex items-center text-[9px] font-semibold text-white bg-indigo-600">Dashboard</div>
        <div className="h-14 px-2 pt-1.5 pb-1 flex items-end gap-1.5">
          {[62, 58, 88].map((h, i) => (
            <motion.span
              key={i}
              className={`flex-1 rounded-t ${i === 2 ? 'ai-gradient' : 'bg-slate-300'}`}
              initial={{ height: 0 }}
              animate={{ height: `${h}%` }}
              transition={{ delay: 2.6 + i * 0.12, duration: 0.4, ease: EASE }}
            />
          ))}
        </div>
      </motion.div>
    </div>
  );
};

// For companies (user, 2026-12-08): the job description goes in, a candidate does the job simulation on its desktop and
// submits, then everyone who took it is ranked. The ranking stays up a while before it starts again
export const AiTestWriterDemo: React.FC = () => {
  const { ref, stage } = useStages([1800, 5000, 1300, 9000]);
  const typed = useTypewriter(JD, stage === 0, 10);
  const title = stage === 0 ? 'Corprax AI · Job simulation' : stage === 1 ? 'Candidate’s desktop · Data Analyst' : stage === 2 ? 'Corprax AI · Marking' : 'Your candidates';
  return (
    <div ref={ref} className="ai-panel overflow-hidden text-left">
      <PanelTop title={title} busy={stage === 2} />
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
                <div className="mt-3 flex justify-end">
                  <motion.span
                    initial={{ opacity: 0.4 }}
                    animate={{ opacity: 1, scale: [1, 1, 0.94, 1] }}
                    transition={{ opacity: { delay: 4.0 }, scale: { delay: 4.4, duration: 0.35, times: [0, 0.3, 0.6, 1] } }}
                    className="btn-shine text-white rounded-full px-4 py-1.5 text-[13px] font-semibold"
                  >
                    Submit
                  </motion.span>
                </div>
              </motion.div>
            )}
            {stage === 2 && (
              <motion.div key="mark" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex items-center gap-2 text-sm py-2">
                <BrandSparkle className="w-4 h-4" busy />
                <span className="ai-shimmer font-medium">Submitted. Marking every step and ranking…</span>
              </motion.div>
            )}
            {stage === 3 && (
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
          <circle key={d} r={4} fill="#7b4cf0" opacity={0} style={{ filter: 'drop-shadow(0 0 3px rgba(123,76,240,0.7))' }}>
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
                <stop offset="0" stopColor="#2f6cf0" />
                <stop offset="0.5" stopColor="#7b4cf0" />
                <stop offset="1" stopColor="#e0458f" />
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
