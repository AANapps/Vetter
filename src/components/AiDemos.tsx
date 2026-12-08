import React, { useRef } from 'react';
import { BrandSparkle } from './Brand';
import { AnimatePresence, motion, useInView } from 'motion/react';
import { ArrowRight, Check, FileText } from 'lucide-react';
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
