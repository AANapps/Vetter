import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowRight, Bot, Check, Database, Loader2, User, Workflow } from 'lucide-react';
import { useStages, useTypewriter } from './Motion';

// Looping illustrations of the Company Map for the public page, in the map's restrained style (plain cards, a thin
// category edge, monospace types, muted colour). Everything here is made up and labelled Example

const EASE = [0.22, 1, 0.36, 1] as const;
const Tag = () => <span className="text-[10px] font-medium uppercase tracking-[0.14em] text-slate-400">Example</span>;

// ---------- An agent workflow running, step by step ----------

const PROMPT = 'Automate refunds under £50, a person approves the rest';
const STEPS = [
  { type: 'SYSTEM', name: 'Ticket arrives', sub: 'Zendesk', icon: Database, edge: 'border-l-sky-500', done: 'Read 1 ticket' },
  { type: 'AI AGENT', name: 'Checks order, drafts refund', sub: 'Refund agent', icon: Bot, edge: 'border-l-violet-500', done: '£72 · over limit' },
  { type: 'PERSON', name: 'Approves over £50', sub: 'Support lead', icon: User, edge: 'border-l-emerald-500', done: 'Approved' },
  { type: 'SYSTEM', name: 'Refund issued', sub: 'Stripe', icon: Database, edge: 'border-l-sky-500', done: 'Would send (sandbox)' },
];
// Typing the prompt, each step running, then the summary
const FLOW_TIMES = [2600, 1300, 1900, 1700, 1300, 3000];

export const AgentWorkflowDemo: React.FC = () => {
  const { ref, stage } = useStages(FLOW_TIMES);
  const typed = useTypewriter(PROMPT, stage === 0, 30);
  const running = stage - 1; // index of the step running now
  return (
    <div ref={ref} className="rounded-2xl bg-white border border-slate-200 overflow-hidden text-left shadow-sm">
      <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100">
        <div className="flex items-center gap-2 text-[13px] font-semibold text-slate-900">
          <Workflow className="w-4 h-4" /> Workflow simulator · Customer refund
        </div>
        <Tag />
      </div>
      <div className="p-4 sm:p-5 space-y-4" style={{ backgroundImage: 'radial-gradient(rgb(148 163 184 / 0.25) 1px, transparent 1px)', backgroundSize: '16px 16px' }}>
        <div className="rounded-xl bg-white border border-slate-200 px-3 py-2.5 text-sm text-slate-700 flex items-center gap-2 min-h-[2.75rem]">
          <span className="font-mono text-[11px] text-slate-400">›</span>
          <span className="flex-1">
            {stage === 0 ? typed : PROMPT}
            {stage === 0 && <span className="inline-block w-px h-4 bg-slate-400 align-middle ml-0.5 animate-pulse" />}
          </span>
          <ArrowRight className="w-4 h-4 text-slate-400" />
        </div>
        <ol>
          {STEPS.map((s, i) => {
            const Icon = s.icon;
            const state = stage === 0 ? 'wait' : i < running || stage === STEPS.length + 1 ? 'done' : i === running ? 'run' : 'wait';
            return (
              <li key={s.name}>
                <div
                  className={`rounded-lg bg-white border border-l-[3px] ${s.edge} px-3 py-2 flex items-center gap-3 transition-all duration-300 ${
                    state === 'run' ? 'border-slate-400 shadow-sm' : 'border-slate-200'
                  } ${state === 'wait' ? 'opacity-60' : ''}`}
                >
                  <Icon className="w-4 h-4 text-slate-500 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <div className="font-mono text-[10px] tracking-wider text-slate-400">
                      {s.type} · {s.sub}
                    </div>
                    <div className="text-sm font-medium text-slate-900 truncate">{s.name}</div>
                  </div>
                  <span className="text-xs text-slate-500 shrink-0 inline-flex items-center gap-1">
                    {state === 'run' && (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" /> {i === 2 ? 'Waiting' : 'Running'}
                      </>
                    )}
                    {state === 'done' && (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-600" /> {s.done}
                      </>
                    )}
                  </span>
                </div>
                {i < STEPS.length - 1 && (
                  <div className="relative ml-5 h-3 border-l border-dashed border-slate-300">
                    {state === 'run' && (
                      <motion.span
                        className="absolute -left-[3px] w-1.5 h-1.5 rounded-full bg-slate-500"
                        initial={{ top: 0, opacity: 0 }}
                        animate={{ top: 10, opacity: [0, 1, 0] }}
                        transition={{ duration: 0.9, repeat: Infinity, ease: 'easeInOut' }}
                      />
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ol>
        <div className="h-6">
          <AnimatePresence>
            {stage === STEPS.length + 1 && (
              <motion.div initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.4, ease: EASE }} className="flex flex-wrap gap-2 text-[11px] font-mono text-slate-500">
                <span className="rounded-md bg-slate-100 px-2 py-1">Simulated · nothing sent</span>
                <span className="rounded-md bg-slate-100 px-2 py-1">1 hand-over to a person</span>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
};
