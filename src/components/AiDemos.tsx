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

// The apps in the order the candidate works in them, and how long each is on screen (ms)
const DESK_APPS = [
  { id: 'mail', label: 'Mail', bar: 'bg-sky-600', ms: 2600 },
  { id: 'sql', label: 'SQL · sales.db', bar: 'bg-amber-500', ms: 3000 },
  { id: 'sheet', label: 'Sheets · revenue.xlsx', bar: 'bg-emerald-600', ms: 3000 },
  { id: 'reply', label: 'Mail · Reply', bar: 'bg-sky-600', ms: 2600 },
] as const;
const DESK_MS = DESK_APPS.reduce((n, a) => n + a.ms, 0);

// A ticked "done" line under each app once its job is finished
const Done: React.FC<{ at: number; text: string }> = ({ at, text }) => (
  <motion.div initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: at, duration: 0.25 }} className="mt-2 inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700">
    <Check className="w-3 h-3" strokeWidth={3} /> {text}
  </motion.div>
);

// A candidate's job simulation in miniature, one app at a time (user, 2026-12-08): the email, the query, the spreadsheet,
// then the reply, each finished before the next opens
const MiniDesktop: React.FC = () => {
  const [app, setApp] = useState(0);
  useEffect(() => {
    if (app >= DESK_APPS.length - 1) return;
    const id = window.setTimeout(() => setApp((n) => n + 1), DESK_APPS[app].ms);
    return () => window.clearTimeout(id);
  }, [app]);
  const t = (s: number) => ({ delay: s, duration: 0.3, ease: EASE });
  const cur = DESK_APPS[app];
  return (
    <div className="relative h-[15.5rem] rounded-xl overflow-hidden ring-1 ring-slate-900/[0.08] bg-gradient-to-br from-sky-100 via-indigo-100 to-pink-100">
      <AnimatePresence mode="wait">
        <motion.div
          key={cur.id}
          initial={{ opacity: 0, scale: 0.96, y: 8 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.97 }}
          transition={{ duration: 0.3, ease: EASE }}
          className="absolute left-3 right-3 top-3 bottom-10 rounded-lg bg-white shadow-lg ring-1 ring-slate-900/[0.08] overflow-hidden flex flex-col"
        >
          <div className={`h-6 px-2.5 flex items-center text-[10px] font-semibold text-white shrink-0 ${cur.bar}`}>{cur.label}</div>
          <div className="p-3 text-[11px] leading-snug flex-1 min-h-0">
            {cur.id === 'mail' && (
              <>
                <motion.div initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} transition={t(0.3)} className="rounded-md bg-sky-50 p-2.5">
                  <div className="font-semibold text-slate-900">Sam · Head of Sales</div>
                  <div className="mt-0.5 text-slate-600">Can you send me last month’s weekly revenue before 10? Orders and the change week on week please.</div>
                </motion.div>
                <Done at={1.4} text="Read and flagged" />
              </>
            )}
            {cur.id === 'sql' && (
              <>
                <motion.pre initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={t(0.2)} className="rounded-md bg-slate-900 text-slate-100 p-2 text-[10px] font-mono whitespace-pre-wrap">
                  {'SELECT week, COUNT(*) AS orders,\n  SUM(amount) AS revenue\nFROM orders GROUP BY week;'}
                </motion.pre>
                <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={t(1.2)} className="mt-2 text-[10px] text-slate-600 font-mono">
                  3 rows · 0.02s
                </motion.div>
                <Done at={1.8} text="Query run, results exported" />
              </>
            )}
            {cur.id === 'sheet' && (
              <>
                <table className="w-full text-[10px] tabular-nums">
                  <tbody>
                    {SHEET.map((r, ri) => (
                      <motion.tr key={ri} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={t(0.2 + ri * 0.2)} className={ri === 0 ? 'bg-slate-50 font-semibold' : ''}>
                        {r.map((c, ci) => (
                          <td key={ci} className="border-b border-r border-slate-100 px-1.5 py-0.5 text-slate-700">
                            {c}
                          </td>
                        ))}
                      </motion.tr>
                    ))}
                    <motion.tr initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={t(1.2)}>
                      <td className="px-1.5 py-0.5 font-semibold text-slate-900">Total</td>
                      <td className="px-1.5 py-0.5 text-slate-700">1,265</td>
                      <td className="px-1.5 py-0.5">
                        <motion.span initial={{ backgroundColor: 'rgba(16,185,129,0.3)' }} animate={{ backgroundColor: 'rgba(16,185,129,0)' }} transition={{ delay: 1.6, duration: 0.9 }} className="rounded px-0.5 font-semibold text-slate-900">
                          £56,455
                        </motion.span>
                      </td>
                    </motion.tr>
                  </tbody>
                </table>
                <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={t(1.2)} className="mt-1 text-[10px] font-mono text-indigo-700">
                  =SUM(C2:C4)
                </motion.div>
                <Done at={1.9} text="Totals and W3 change (+13%)" />
              </>
            )}
            {cur.id === 'reply' && (
              <>
                <div className="text-[10px] text-slate-500">To: Sam · Re: Weekly revenue</div>
                <motion.div initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} transition={t(0.3)} className="mt-1.5 rounded-md bg-emerald-50 p-2.5 text-slate-700">
                  Revenue last month was £56,455 on 1,265 orders. W3 was the best week, up 13%. Sheet attached.
                </motion.div>
                <Done at={1.3} text="Sent at 09:42" />
              </>
            )}
          </div>
        </motion.div>
      </AnimatePresence>
      {/* Taskbar: the app open now is lit */}
      <div className="absolute inset-x-0 bottom-0 h-7 bg-white/80 backdrop-blur flex items-center justify-center gap-1.5">
        {(['mail', 'sql', 'sheet'] as const).map((id) => {
          const a = DESK_APPS.find((x) => x.id === id)!;
          const on = cur.id === id || (id === 'mail' && cur.id === 'reply');
          return <span key={id} className={`w-4 h-4 rounded ${a.bar} transition-all ${on ? 'ring-2 ring-offset-1 ring-indigo-400' : 'opacity-50'}`} />;
        })}
      </div>
    </div>
  );
};

// For companies (user, 2026-12-08): the job description goes in, a candidate does the job simulation on its desktop and
// submits, then everyone who took it is ranked. The ranking stays up a while before it starts again
export const AiTestWriterDemo: React.FC = () => {
  const { ref, stage } = useStages([1800, DESK_MS + 1200, 1300, 9000]);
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
                    transition={{ opacity: { delay: DESK_MS / 1000 - 0.4 }, scale: { delay: DESK_MS / 1000 + 0.3, duration: 0.35, times: [0, 0.3, 0.6, 1] } }}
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
