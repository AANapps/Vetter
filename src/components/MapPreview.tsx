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

// ---------- The company as a tree: company, departments, people and agents, the systems they use ----------

type Kind = 'org' | 'person' | 'agent' | 'system';
const COLOUR: Record<Kind, string> = { org: '#64748b', person: '#10b981', agent: '#8b5cf6', system: '#0ea5e9' };
const TYPE: Record<Kind, string> = { org: 'DEPARTMENT', person: 'PERSON', agent: 'AI AGENT', system: 'SYSTEM' };

interface TreeNode {
  id: string;
  name: string;
  kind: Kind;
  x: number;
  y: number;
  parent?: string;
  level: number;
}

const NODES: TreeNode[] = [
  { id: 'co', name: 'Halden Cloud', kind: 'org', x: 330, y: 32, level: 0 },
  { id: 'sup', name: 'Support', kind: 'org', x: 115, y: 122, parent: 'co', level: 1 },
  { id: 'fin', name: 'Finance', kind: 'org', x: 330, y: 122, parent: 'co', level: 1 },
  { id: 'eng', name: 'Engineering', kind: 'org', x: 545, y: 122, parent: 'co', level: 1 },
  { id: 'p1', name: 'Support lead', kind: 'person', x: 62, y: 212, parent: 'sup', level: 2 },
  { id: 'a1', name: 'Triage agent', kind: 'agent', x: 168, y: 212, parent: 'sup', level: 2 },
  { id: 'p2', name: 'Controller', kind: 'person', x: 277, y: 212, parent: 'fin', level: 2 },
  { id: 'a2', name: 'Invoice agent', kind: 'agent', x: 383, y: 212, parent: 'fin', level: 2 },
  { id: 'p3', name: 'Eng manager', kind: 'person', x: 492, y: 212, parent: 'eng', level: 2 },
  { id: 'a3', name: 'Review agent', kind: 'agent', x: 598, y: 212, parent: 'eng', level: 2 },
  { id: 's1', name: 'Zendesk', kind: 'system', x: 168, y: 312, parent: 'a1', level: 3 },
  { id: 's2', name: 'Xero', kind: 'system', x: 383, y: 312, parent: 'a2', level: 3 },
  { id: 's3', name: 'GitHub', kind: 'system', x: 598, y: 312, parent: 'a3', level: 3 },
];
const byId = Object.fromEntries(NODES.map((n) => [n.id, n]));
const W = 96;
const H = 38;
const edgePath = (a: TreeNode, b: TreeNode) => {
  const y1 = a.y + H / 2;
  const y2 = b.y - H / 2;
  const mid = (y1 + y2) / 2;
  return `M ${a.x} ${y1} C ${a.x} ${mid}, ${b.x} ${mid}, ${b.x} ${y2}`;
};
// Which agent is highlighted, and what the inspector says about it
const FOCUS = [
  { id: 'a1', text: 'Triage agent · reads Zendesk · hands over to the Support lead' },
  { id: 'a2', text: 'Invoice agent · reads Xero · the Controller approves' },
  { id: 'a3', text: 'Review agent · reads GitHub · flags to the Eng manager' },
];
const TREE_TIMES = [3000, 3000, 3000];

export const CompanyTreeDemo: React.FC = () => {
  const { ref, stage } = useStages(TREE_TIMES);
  const focus = FOCUS[stage];
  const lit = new Set([focus.id, byId[focus.id].parent, NODES.find((n) => n.parent === focus.id)?.id]);
  return (
    <div ref={ref} className="rounded-2xl bg-white border border-slate-200 overflow-hidden text-left shadow-sm">
      <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100">
        <div className="text-[13px] font-semibold text-slate-900">Company Map · Organisation</div>
        <Tag />
      </div>
      <div style={{ backgroundImage: 'radial-gradient(rgb(148 163 184 / 0.25) 1px, transparent 1px)', backgroundSize: '16px 16px' }}>
        <svg viewBox="0 0 660 345" className="w-full h-auto block" role="img" aria-label="Example company map: departments, people, AI agents and the systems they use">
          {NODES.filter((n) => n.parent).map((n) => {
            const p = byId[n.parent!];
            const data = n.kind === 'system';
            const on = lit.has(n.id) && lit.has(p.id);
            return (
              <g key={`e-${n.id}`}>
                <motion.path
                  d={edgePath(p, n)}
                  fill="none"
                  stroke={on ? '#64748b' : '#cbd5e1'}
                  strokeWidth={on ? 1.5 : 1}
                  strokeDasharray={data ? '4 4' : undefined}
                  initial={{ pathLength: 0 }}
                  whileInView={{ pathLength: 1 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.7, delay: 0.25 + n.level * 0.45, ease: EASE }}
                />
                {data && on && (
                  <motion.circle
                    key={`dot-${stage}`}
                    r={3}
                    fill={COLOUR.system}
                    initial={{ cx: n.x, cy: n.y - H / 2, opacity: 0 }}
                    animate={{ cy: [n.y - H / 2, p.y + H / 2], opacity: [0, 1, 1, 0] }}
                    transition={{ duration: 1.2, repeat: Infinity, ease: 'easeInOut' }}
                  />
                )}
              </g>
            );
          })}
          {NODES.map((n) => {
            const on = lit.has(n.id);
            return (
              <motion.g
                key={n.id}
                initial={{ opacity: 0, y: 6 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.5, delay: n.level * 0.45, ease: EASE }}
              >
                <rect x={n.x - W / 2} y={n.y - H / 2} width={W} height={H} rx={6} fill="white" stroke={on ? '#64748b' : '#e2e8f0'} strokeWidth={on ? 1.25 : 1} style={{ transition: 'stroke 0.3s' }} />
                <rect x={n.x - W / 2} y={n.y - H / 2} width={3} height={H} rx={1.5} fill={COLOUR[n.kind]} />
                <text x={n.x - W / 2 + 10} y={n.y - 4} fontSize={7.5} fontFamily="ui-monospace, monospace" letterSpacing="0.06em" fill="#94a3b8">
                  {n.level === 0 ? 'COMPANY' : TYPE[n.kind]}
                </text>
                <text x={n.x - W / 2 + 10} y={n.y + 10} fontSize={11} fontWeight={500} fill="#0f172a">
                  {n.name}
                </text>
              </motion.g>
            );
          })}
        </svg>
      </div>
      <div className="px-4 py-3 border-t border-slate-100 flex items-center gap-2 text-xs text-slate-600 min-h-[2.75rem]">
        <Bot className="w-3.5 h-3.5 text-violet-500 shrink-0" />
        <AnimatePresence mode="wait">
          <motion.span key={stage} initial={{ opacity: 0, y: 3 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -3 }} transition={{ duration: 0.25 }}>
            {focus.text}
          </motion.span>
        </AnimatePresence>
        <span className="ml-auto hidden sm:flex items-center gap-3 font-mono text-[10px] text-slate-400">
          {(['person', 'agent', 'system'] as Kind[]).map((k) => (
            <span key={k} className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-sm" style={{ background: COLOUR[k] }} /> {TYPE[k]}
            </span>
          ))}
        </span>
      </div>
    </div>
  );
};
