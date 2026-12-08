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

// What the AI makes, ticked off one by one
const BUILD = [
  'Read the job: Data Analyst, Payments team',
  'Planned the skills: SQL, spreadsheets, cleaning, explaining',
  'Built the desktop: Mail, Sheets and a SQL workbench',
  'Wrote the tasks, and a curveball for the afternoon',
  'Set how every step is marked',
];

// A list item that appears, works for a moment, then ticks
const Tick: React.FC<{ text: string; i: number; step?: number; done?: boolean }> = ({ text, i, step = 0.42, done }) => (
  <motion.li
    initial={done ? false : { opacity: 0, x: -6 }}
    animate={{ opacity: 1, x: 0 }}
    transition={{ delay: i * step, duration: 0.3, ease: EASE }}
    className="flex items-center gap-2.5 text-[13px] text-slate-700"
  >
    <span className="relative w-4 h-4 shrink-0">
      {!done && (
        <motion.span
          className="absolute inset-0 rounded-full border-2 border-slate-200 border-t-violet-500 animate-spin"
          initial={{ opacity: 1 }}
          animate={{ opacity: 0 }}
          transition={{ delay: i * step + step * 0.9, duration: 0.15 }}
        />
      )}
      <motion.span
        className="absolute inset-0 rounded-full bg-emerald-500 text-white flex items-center justify-center"
        initial={done ? false : { scale: 0 }}
        animate={{ scale: 1 }}
        transition={{ delay: done ? 0 : i * step + step * 0.9, duration: 0.25, ease: EASE }}
      >
        <Check className="w-2.5 h-2.5" strokeWidth={3.5} />
      </motion.span>
    </span>
    <span className="truncate">{text}</span>
  </motion.li>
);

// For companies: a job description goes in, the AI ticks off what it's making, then the test is ready to create. Quick to
// play out, then the finished state stays up for 10 seconds before it starts again (user, 2026-12-08)
export const AiTestWriterDemo: React.FC = () => {
  const { ref, stage } = useStages([1800, BUILD.length * 420 + 500, 10000]);
  const typed = useTypewriter(JD, stage === 0, 10);
  const jd = stage === 0 ? typed : JD;
  return (
    <div ref={ref} className="ai-panel overflow-hidden text-left">
      <PanelTop title="Corprax AI · Test writer" busy={stage === 1} />
      <div className="p-5 space-y-4">
        <div className="rounded-xl bg-slate-50 ring-1 ring-slate-900/[0.06] p-3.5">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
            <FileText className="w-3.5 h-3.5" /> Job description
          </div>
          <p className="mt-1.5 text-[13px] leading-relaxed text-slate-700 min-h-[4.5rem]">
            {jd}
            {stage === 0 && <span className="ai-caret" />}
          </p>
        </div>

        <div className="min-h-[13.5rem]">
          {stage >= 1 && (
            <div>
              <div className="text-[11px] font-medium uppercase tracking-[0.12em] text-slate-400">{stage === 1 ? 'Making your job simulation' : 'Made'}</div>
              <ul className="mt-2.5 space-y-2">
                {BUILD.map((b, i) => (
                  <Tick key={b} text={b} i={i} done={stage === 2} />
                ))}
              </ul>
              <AnimatePresence>
                {stage === 2 && (
                  <motion.div
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.4, ease: EASE }}
                    className="mt-4 flex items-center justify-between gap-3"
                  >
                    <span className="text-xs text-slate-500">18 questions · 40-min job simulation</span>
                    <span className="btn-shine text-white rounded-full px-4 py-2 text-[13px] font-semibold inline-flex items-center gap-1.5">
                      Create test <ArrowRight className="w-3.5 h-3.5" />
                    </span>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )}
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
