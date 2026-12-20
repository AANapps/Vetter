import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useInView, useReducedMotion } from 'motion/react';
import { ArrowRight, ArrowUp, Bot, Check, MessageSquareText, RotateCcw, Undo2, User, UserCheck, Zap } from 'lucide-react';
import { AiSpark } from './icons';
import { Change, Reply, When, interpret, whenText } from '../lib/workflowTalk';

// A big, hands-on workflow view: pick a workflow (small to large), watch a case flow through it lane by lane, change
// who does each step by saying it or by clicking, then take the result further. Used on the public Work page with
// made-up examples (onApply pre-fills sign-up) and in the app's Company Map Flows view with the company's own (or
// the demo company's) workflows, read from the model by src/lib/workflowLanes.ts (onApply sends it to the map's
// prompt bar). The numbers are rough illustrations, not promises.

export type Who = 'trigger' | 'person' | 'approve' | 'agent';
export interface Step {
  id: string;
  name: string;
  lane: number;
  col: number;
  tool: string;
  // Hands-on minutes when a person does it
  minutes: number;
  who: Who;
  // What Corprax would suggest; absent = must stay with a person (physical work, judgement)
  suggest?: Who;
  next?: string[];
  // Labels on the way out, by the next step's id ("Yes", "Approved")
  labels?: Record<string, string>;
  // A second (third…) row in the same lane, when two steps of one team sit in the same column
  row?: number;
}
export interface Flow {
  id: string;
  size: string;
  title: string;
  blurb: string;
  lanes: string[];
  // Cases a month, when known: shows hours back a month
  perMonth?: number;
  // When it runs, if not as each case comes in
  when?: When;
  days?: number;
  time?: string;
  weekdays?: number[];
  // The library's category (Sales, Finance…), for library automations
  category?: string;
  steps: Step[];
}

export const FLOWS: Flow[] = [
  {
    id: 'small',
    size: 'Small',
    title: 'Refund request',
    blurb: 'One team, five steps',
    lanes: ['Support', 'Finance'],
    perMonth: 300,
    steps: [
      { id: 't', name: 'Ticket arrives', lane: 0, col: 0, tool: 'Zendesk', minutes: 0, who: 'trigger', next: ['check'] },
      { id: 'check', name: 'Check the order', lane: 0, col: 1, tool: 'Shopify', minutes: 6, who: 'person', suggest: 'agent', next: ['decide'] },
      { id: 'decide', name: 'Decide the refund', lane: 0, col: 2, tool: 'Policy doc', minutes: 3, who: 'person', suggest: 'approve', next: ['refund'] },
      { id: 'refund', name: 'Issue the refund', lane: 1, col: 3, tool: 'Stripe', minutes: 4, who: 'person', suggest: 'approve', next: ['reply'] },
      { id: 'reply', name: 'Reply to customer', lane: 0, col: 4, tool: 'Zendesk', minutes: 5, who: 'person', suggest: 'agent' },
    ],
  },
  {
    id: 'medium',
    size: 'Medium',
    title: 'New client onboarding',
    blurb: 'Three teams, eight steps',
    lanes: ['Sales', 'Finance', 'Delivery'],
    perMonth: 40,
    steps: [
      { id: 't', name: 'Deal won', lane: 0, col: 0, tool: 'HubSpot', minutes: 0, who: 'trigger', next: ['contract'] },
      { id: 'contract', name: 'Send the contract', lane: 0, col: 1, tool: 'DocuSign', minutes: 10, who: 'person', suggest: 'approve', next: ['invoice', 'account'] },
      { id: 'invoice', name: 'Raise first invoice', lane: 1, col: 2, tool: 'Xero', minutes: 8, who: 'person', suggest: 'agent', next: ['chase'] },
      { id: 'account', name: 'Set up account', lane: 2, col: 2, tool: 'Admin panel', minutes: 15, who: 'person', suggest: 'agent', next: ['welcome'] },
      { id: 'welcome', name: 'Welcome email', lane: 2, col: 3, tool: 'Outlook', minutes: 6, who: 'person', suggest: 'agent', next: ['kickoff'] },
      { id: 'chase', name: 'Chase payment', lane: 1, col: 4, tool: 'Xero', minutes: 7, who: 'person', suggest: 'approve', next: ['handover'] },
      { id: 'kickoff', name: 'Run kick-off call', lane: 2, col: 4, tool: 'Teams', minutes: 45, who: 'person', next: ['handover'] },
      { id: 'handover', name: 'Project handover', lane: 2, col: 5, tool: 'monday.com', minutes: 10, who: 'person', suggest: 'agent' },
    ],
  },
  {
    id: 'large',
    size: 'Large',
    title: 'Order to cash',
    blurb: 'Four teams, twelve steps',
    lanes: ['Sales', 'Operations', 'Finance', 'Support'],
    perMonth: 1200,
    steps: [
      { id: 't', name: 'Order placed', lane: 0, col: 0, tool: 'Shopify', minutes: 0, who: 'trigger', next: ['fraud'] },
      { id: 'fraud', name: 'Fraud check', lane: 1, col: 1, tool: 'Shopify', minutes: 3, who: 'person', suggest: 'approve', next: ['stock', 'invoice'] },
      { id: 'stock', name: 'Check stock', lane: 1, col: 2, tool: 'Google Sheets', minutes: 4, who: 'person', suggest: 'agent', next: ['pick'] },
      { id: 'invoice', name: 'Raise invoice', lane: 2, col: 2, tool: 'Xero', minutes: 3, who: 'person', suggest: 'agent', next: ['reconcile'] },
      { id: 'pick', name: 'Pick & pack', lane: 1, col: 3, tool: 'Warehouse', minutes: 8, who: 'person', next: ['ship'] },
      { id: 'ship', name: 'Book courier', lane: 1, col: 4, tool: 'ShipStation', minutes: 3, who: 'person', suggest: 'agent', next: ['update'] },
      { id: 'reconcile', name: 'Reconcile payment', lane: 2, col: 4, tool: 'Stripe', minutes: 2, who: 'person', suggest: 'agent', next: ['report'] },
      { id: 'update', name: 'Order update email', lane: 3, col: 5, tool: 'Outlook', minutes: 2, who: 'person', suggest: 'agent', next: ['upsell', 'wismo'] },
      { id: 'report', name: 'Month-end report', lane: 2, col: 5, tool: 'Power BI', minutes: 1, who: 'person', suggest: 'approve' },
      { id: 'upsell', name: 'Follow-up offer', lane: 0, col: 6, tool: 'HubSpot', minutes: 3, who: 'person', suggest: 'approve' },
      { id: 'wismo', name: '“Where’s my order?”', lane: 3, col: 6, tool: 'Zendesk', minutes: 4, who: 'person', suggest: 'agent', next: ['review'] },
      { id: 'review', name: 'Ask for a review', lane: 3, col: 7, tool: 'Trustpilot', minutes: 1, who: 'person', suggest: 'agent' },
    ],
  },
];

const WHO: Record<Who, { label: string; short: string; colour: string; icon: React.ElementType }> = {
  trigger: { label: 'Starts the workflow', short: 'TRIGGER', colour: '#0ea5e9', icon: Zap },
  person: { label: 'A person does it', short: 'PERSON', colour: '#10b981', icon: User },
  approve: { label: 'AI agent, a person approves', short: 'AGENT + APPROVAL', colour: '#f59e0b', icon: UserCheck },
  agent: { label: 'AI agent does it', short: 'AI AGENT', colour: '#8b5cf6', icon: Bot },
};
// How long a step takes in the animation (seconds): people are the slow part
const RUN: Record<Who, number> = { trigger: 0.4, person: 1.8, approve: 1.0, agent: 0.45 };
// Hands-on share of a person's minutes that stays with them
const HANDS_ON: Record<Who, number> = { trigger: 0, person: 1, approve: 0.2, agent: 0 };

// Geometry, in real pixels: the canvas scrolls sideways on narrow screens instead of shrinking the text
const GUTTER = 100;
const COL = 162;
const LANE = 104;
const NW = 140;
const NH = 62;
const TRAVEL = 0.5;
// Where each lane starts and how tall it is (a lane grows a row for each pair of its steps sharing a column)
const geometry = (flow: Flow) => {
  const rows = flow.lanes.map((_, i) => Math.max(1, ...flow.steps.filter((s) => s.lane === i).map((s) => (s.row ?? 0) + 1)));
  const tops = rows.map((_, i) => 26 + rows.slice(0, i).reduce((a, b) => a + b, 0) * LANE);
  return { rows, tops, height: 26 + rows.reduce((a, b) => a + b, 0) * LANE + 14 };
};
type Geo = ReturnType<typeof geometry>;
const cx = (s: Step) => GUTTER + 20 + s.col * COL + NW / 2;
const cy = (s: Step, g: Geo) => g.tops[s.lane] + (s.row ?? 0) * LANE + LANE / 2;

type Pt = [number, number];
const edge = (a: Step, b: Step, g: Geo): [Pt, Pt, Pt, Pt] => {
  const p0: Pt = [cx(a) + NW / 2, cy(a, g)];
  const p3: Pt = [cx(b) - NW / 2, cy(b, g)];
  const dx = Math.max(30, (p3[0] - p0[0]) / 2);
  return [p0, [p0[0] + dx, p0[1]], [p3[0] - dx, p3[1]], p3];
};
const bez = ([p0, p1, p2, p3]: [Pt, Pt, Pt, Pt], t: number): Pt => {
  const u = 1 - t;
  const f = (i: 0 | 1) => u * u * u * p0[i] + 3 * u * u * t * p1[i] + 3 * u * t * t * p2[i] + t * t * t * p3[i];
  return [f(0), f(1)];
};

// When each step starts and ends in one run of a case, given who does each step
const schedule = (steps: Step[], who: Record<string, Who>) => {
  const prev: Record<string, string[]> = {};
  steps.forEach((s) => s.next?.forEach((n) => (prev[n] = [...(prev[n] ?? []), s.id])));
  const at: Record<string, { start: number; end: number }> = {};
  const order = [...steps].sort((a, b) => a.col - b.col);
  for (const s of order) {
    const start = Math.max(0, ...(prev[s.id] ?? []).map((p) => (at[p]?.end ?? 0) + TRAVEL));
    at[s.id] = { start, end: start + RUN[who[s.id]] };
  }
  return { at, total: Math.max(...Object.values(at).map((t) => t.end)) };
};

// The demo as text for sign-up, so the map starts from it
const describe = (flow: Flow, who: Record<string, Who>, start: string) => {
  const lines = flow.steps.map((s) => {
    if (s.who === 'trigger') return `- Starts: ${start}${s.tool && s.tool !== 'Trigger' ? ` (${s.tool})` : ''}`;
    const by = who[s.id] === 'trigger' ? 'starts it' : who[s.id] === 'person' ? `${flow.lanes[s.lane]} does it` : who[s.id] === 'approve' ? `AI agent, ${flow.lanes[s.lane]} approves` : 'AI agent';
    return `- ${s.name}${s.tool ? ` (${s.tool})` : ''}: ${by}`;
  });
  return `Our ${flow.title.toLowerCase()} workflow, across ${flow.lanes.join(', ')}:\n${lines.join('\n')}\n\nWhat's different for us: `;
};

// When the workflow starts: when something happens in a tool, or on a schedule
const WHEN_LABEL = (w: When, days: number, event: string, time = '9:00', weekdays: number[] = [0]) => (w === 'event' ? event : whenText(w, days, time, weekdays).replace(/^e/, 'E'));

// Ideas under the talk bar, for each example
const IDEAS: Record<string, string[] | undefined> = {
  small: ['Let AI handle refunds, I approve them', 'Automate the replies to customers', 'Run it every morning at 8'],
  medium: ['Every 3 days, chase payment. I approve first', 'Automate invoices and the welcome email', 'Let AI take over'],
  large: ['Automate everything you can', 'Fraud checks: AI flags, I approve', 'Run it every day at 7am'],
};

export const DRAFT_KEY = 'corprax.workflowDraft';

// Ideas for a workflow without its own: automate its first step that suits an agent, everything, a schedule
const ideasFor = (flow: Flow) =>
  IDEAS[flow.id] ?? [
    ...flow.steps.filter((s) => s.suggest === 'agent').slice(0, 1).map((s) => `Automate “${s.name.toLowerCase()}”`),
    'Automate everything you can',
    'Run it every day at 9am',
  ];

interface Props {
  // Taking the result further; without it, the "Now make it yours" part is left out
  onApply?: (text: string) => void;
  // The workflows to show; the public examples when left out
  flows?: Flow[];
  initialFlowId?: string;
  applyLabel?: string;
  applyHint?: string;
  // The tag in the corner: "Example", "Demo data", or none
  tag?: string;
  resetLabel?: string;
  // In the app, the view fills its pane: no card shadow, no rounded edge
  bare?: boolean;
  // Told which workflow is showing, as it changes
  onFlowChange?: (flow: Flow) => void;
  // Adding the workflow as it is set up now (who does each step, when it runs) straight to the map
  onUse?: (flow: Flow, who: Record<string, Who>, schedule: { when: When; days: number; time: string; weekdays: number[] }) => void;
  // Every change as it's made, before it's saved (an automation's checklist follows it)
  onChange?: (flow: Flow, who: Record<string, Who>, schedule: { when: When; days: number; time: string; weekdays: number[] }) => void;
  useLabel?: string;
  // In an automation's pop-up, when it runs is set in How it runs: shown here as that text, not changed here
  scheduleNote?: string;
  // A sentence in the talk bar that says when it runs goes to How it runs; returns what it now says (null: nothing read)
  onScheduleSaid?: (text: string) => string | null;
  // The "Just say it" bar; off where changes are made in a chat of their own (an automation's pop-up)
  talk?: boolean;
}

export const WorkflowExplorer: React.FC<Props> = ({
  onApply,
  flows = FLOWS,
  initialFlowId,
  applyLabel = 'Map my workflow free',
  applyHint = 'Edit the steps, teams and tools to match how you work. Corprax maps your version and tests it before anything runs.',
  tag = 'Example',
  resetLabel = 'All by hand',
  bare = false,
  onFlowChange,
  onUse,
  onChange,
  useLabel = 'Add to my map',
  scheduleNote,
  onScheduleSaid,
  talk = true,
}) => {
  const [flowId, setFlowId] = useState(initialFlowId ?? (flows === FLOWS ? 'medium' : flows[0]?.id));
  const flow = flows.find((f) => f.id === flowId) ?? flows[0];
  const current = useMemo(() => Object.fromEntries(flow.steps.map((s) => [s.id, s.who])), [flow]);
  const suggested = useMemo(() => Object.fromEntries(flow.steps.map((s) => [s.id, s.suggest ?? s.who])), [flow]);
  const [who, setWho] = useState<Record<string, Who>>(current);
  const [picked, setPicked] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [edited, setEdited] = useState(false);
  const [when, setWhen] = useState<When>(flow.when ?? 'event');
  const [days, setDays] = useState(flow.days ?? 3);
  const [weekdays, setWeekdays] = useState<number[]>(flow.weekdays ?? [0]);
  const [time, setTime] = useState(flow.time ?? '9:00');
  useEffect(() => {
    onChange?.(flow, who, { when, days, time, weekdays });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flow, who, when, days, time, weekdays]);
  const startLabel = scheduleNote ?? WHEN_LABEL(when, days, `When: ${flow.steps[0].name.toLowerCase()}`, time, weekdays);
  // Talking to it: what was said, the reply (a plan to confirm, a question, or help) and what Undo goes back to
  const [said, setSaid] = useState('');
  const [input, setInput] = useState('');
  const [reply, setReply] = useState<Reply | { kind: 'done'; lines: string[] } | null>(null);
  const [undo, setUndo] = useState<Change | null>(null);
  const ask = (text: string) => {
    if (!text.trim()) return;
    setSaid(text.trim());
    setInput('');
    setReply(interpret(text, flows, { flowId: flow.id, who, when, days, time, weekdays }));
  };
  const apply = (c: Change) => {
    if (onScheduleSaid && c.lines.some((l) => l.startsWith('Runs '))) {
      const now = onScheduleSaid(said);
      c = { ...c, when: 'event', lines: c.lines.map((l) => (l.startsWith('Runs ') ? (now ? `How it runs: ${now}` : '') : l)).filter(Boolean) };
    }
    setUndo({ flowId: flow.id, who, when, days, time, weekdays, lines: [] });
    if (c.flowId !== flow.id) setEdited(false);
    setFlowId(c.flowId);
    setWho(c.who);
    setWhen(c.when);
    setDays(c.days);
    setWeekdays(c.weekdays ?? [0]);
    setTime(c.time);
    setPicked(null);
    setReply({ kind: 'done', lines: c.lines });
  };
  const goBack = () => {
    if (!undo) return;
    setFlowId(undo.flowId);
    setWho(undo.who);
    setWhen(undo.when);
    setDays(undo.days);
    setWeekdays(undo.weekdays ?? [0]);
    setTime(undo.time);
    setUndo(null);
    setReply(null);
    setSaid('');
  };
  useEffect(() => {
    if (!edited) setDraft(describe(flow, who, startLabel));
  }, [flow, who, edited, startLabel]);

  useEffect(() => {
    onFlowChange?.(flow);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flow]);

  const byId = useMemo(() => Object.fromEntries(flow.steps.map((s) => [s.id, s])), [flow]);
  const { at, total } = useMemo(() => schedule(flow.steps, who), [flow, who]);

  // One case flowing through, on a loop while the demo is on screen
  const box = useRef<HTMLDivElement>(null);
  const inView = useInView(box, { margin: '-10% 0px' });
  const reduce = useReducedMotion();
  const [clock, setClock] = useState(0);
  useEffect(() => {
    if (reduce || !inView) return;
    let raf = 0;
    let t0 = performance.now() - clock * 1000;
    const loop = total + 1.6;
    const tick = (now: number) => {
      let t = (now - t0) / 1000;
      if (t > loop) {
        t0 = now;
        t = 0;
      }
      setClock(t);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // The clock restarts from where it is when the flow or the choices change
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inView, reduce, total]);
  const t = reduce ? total + 1 : clock;

  // Rough per-case and per-month numbers for the current choices, against everyone doing it by hand
  const stats = useMemo(() => {
    const work = flow.steps.filter((s) => s.who !== 'trigger');
    const mins = (w: Record<string, Who>) => work.reduce((n, s) => n + s.minutes * HANDS_ON[w[s.id]], 0);
    const before = mins(current);
    const now = mins(who);
    const saved = flow.perMonth ? ((before - now) * flow.perMonth) / 60 : 0;
    return {
      now: Math.round(now),
      before: Math.round(before),
      automated: work.filter((s) => who[s.id] !== 'person').length,
      steps: work.length,
      approvals: work.filter((s) => who[s.id] === 'approve').length,
      hours: Math.round(saved),
      share: before ? Math.round(((before - now) / before) * 100) : 0,
    };
  }, [flow, who, current]);

  const cols = Math.max(...flow.steps.map((s) => s.col)) + 1;
  const width = GUTTER + 40 + cols * COL - (COL - NW);
  const geo = useMemo(() => geometry(flow), [flow]);
  const height = geo.height;
  const step = picked ? byId[picked] : null;

  return (
    <div ref={box} className={`bg-white overflow-hidden text-left ${bare ? '' : 'rounded-2xl border border-slate-200 shadow-sm'}`}>
      {/* Versions */}
      <div className="flex flex-wrap items-center gap-3 justify-between px-4 sm:px-5 py-3 border-b border-slate-100">
        {/* One workflow (an automation in its own pop-up): its title is above, so no picker */}
        {flows.length > 1 ? (
        <div role="tablist" aria-label="Workflows, small to large" className="inline-flex max-w-full min-w-0 overflow-x-auto rounded-xl bg-slate-100 p-1">
          {flows.map((f) => (
            <button
              key={f.id}
              role="tab"
              aria-selected={f.id === flow.id}
              onClick={() => {
                // Everything for the new workflow at once, so no render mixes one workflow's steps with another's choices
                setFlowId(f.id);
                setWho(Object.fromEntries(f.steps.map((s) => [s.id, s.who])));
                setPicked(null);
                setWhen(f.when ?? 'event');
                setDays(f.days ?? 3);
                setWeekdays(f.weekdays ?? [0]);
                setTime(f.time ?? '9:00');
                setEdited(false);
                setReply(null);
                setSaid('');
              }}
              className={`shrink-0 px-3 sm:px-4 py-1.5 rounded-lg text-left transition-colors ${f.id === flow.id ? 'bg-white shadow-sm text-slate-900' : 'text-slate-500 hover:text-slate-900'}`}
            >
              <span className="block text-[13px] font-semibold leading-tight">{f.size}</span>
              <span className="block text-[11px] leading-tight text-slate-500">{f.title}</span>
            </button>
          ))}
        </div>
        ) : (
          <span />
        )}
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <button onClick={() => setWho(current)} className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-slate-300">
            <RotateCcw className="w-3.5 h-3.5" /> {resetLabel}
          </button>
          <button
            onClick={() => setWho(suggested)}
            className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium ${onUse || onChange ? 'ai-pastel' : 'bg-gradient-to-r from-indigo-600 via-violet-600 to-fuchsia-600 text-white hover:opacity-90'}`}
          >
            <AiSpark plain={!(onUse || onChange)} className="w-3.5 h-3.5" /> Suggested automation
          </button>
          {onUse && (
            <button onClick={() => onUse(flow, who, { when, days, time, weekdays })} className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800">
              <Check className="w-3.5 h-3.5" /> {useLabel}
            </button>
          )}
          {tag && <span className="hidden sm:inline text-[10px] font-medium uppercase tracking-[0.14em] text-slate-400 ml-1">{tag}</span>}
        </div>
      </div>

      {/* Just say it: the talk-first way; clicking steps below is the by-hand way */}
      {talk && (
      <div className="px-4 sm:px-5 py-4 border-b border-slate-100 bg-slate-50/60">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            ask(input);
          }}
          className="flex items-center gap-2 rounded-xl bg-white border border-slate-200 pl-3 pr-1.5 py-1.5 focus-within:border-slate-400"
        >
          <MessageSquareText className="w-4 h-4 text-slate-400 shrink-0" />
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            aria-label="Say what to change in this workflow"
            placeholder="Just say it, e.g. “Every Monday, chase late payments. I approve first.”"
            className="flex-1 min-w-0 bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none py-1"
          />
          <button type="submit" aria-label="Send" disabled={!input.trim()} className="w-8 h-8 rounded-lg bg-slate-900 text-white grid place-items-center disabled:bg-slate-300">
            <ArrowUp className="w-4 h-4" />
          </button>
        </form>
        {!reply || reply.kind === 'help' ? (
          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            {reply?.kind === 'help' && <p className="w-full text-xs text-slate-600">{reply.text}</p>}
            <span className="text-[11px] text-slate-400">Try:</span>
            {ideasFor(flow).map((i) => (
              <button key={i} onClick={() => ask(i)} className="rounded-full border border-slate-200 bg-white px-3 py-1 text-xs text-slate-600 hover:border-slate-300 hover:text-slate-900">
                {i}
              </button>
            ))}
          </div>
        ) : (
          <div className="mt-3 flex flex-col gap-2 text-sm">
            <p className="self-end max-w-[85%] rounded-2xl rounded-br-md bg-slate-900 text-white px-3 py-1.5 text-[13px]">{said}</p>
            <div className="self-start max-w-[92%] rounded-2xl rounded-bl-md bg-white border border-slate-200 px-3.5 py-2.5">
              {reply.kind === 'ask' && (
                <>
                  <p className="text-[13px] text-slate-800">{reply.text}</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {reply.options.map((o) => (
                      <button key={o.label} onClick={() => setReply({ kind: 'plan', change: o.change })} className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-slate-400">
                        {o.label}
                      </button>
                    ))}
                  </div>
                </>
              )}
              {reply.kind === 'plan' && (
                <>
                  <p className="text-[13px] text-slate-800">{reply.change.lines.length ? 'Here’s the change. Look right?' : 'That’s already how it works.'}</p>
                  {reply.change.lines.length > 0 && (
                    <ul className="mt-1.5 space-y-0.5 text-[13px] text-slate-600">
                      {reply.change.lines.map((l) => (
                        <li key={l} className="flex gap-1.5">
                          <span className="text-slate-400">•</span> {l}
                        </li>
                      ))}
                    </ul>
                  )}
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    {reply.change.lines.length > 0 && (
                      <button onClick={() => apply(reply.change)} className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800">
                        <Check className="w-3.5 h-3.5" /> Looks right
                      </button>
                    )}
                    <button onClick={() => setReply(null)} className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-slate-300">
                      {reply.change.lines.length ? 'Not quite' : 'OK'}
                    </button>
                  </div>
                </>
              )}
              {reply.kind === 'done' && (
                <>
                  <p className="text-[13px] text-slate-800 inline-flex items-center gap-1.5">
                    <Check className="w-3.5 h-3.5 text-emerald-600" /> Done. Watch the case run through it below.
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {undo && (
                      <button onClick={goBack} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-slate-300">
                        <Undo2 className="w-3.5 h-3.5" /> Undo
                      </button>
                    )}
                    <button onClick={() => setReply(null)} className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-slate-300">
                      Say something else
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        )}
      </div>

      )}

      {/* The flow, lane by lane */}
      <div className="overflow-x-auto" style={{ backgroundImage: 'radial-gradient(rgb(148 163 184 / 0.22) 1px, transparent 1px)', backgroundSize: '18px 18px' }}>
        <svg width="100%" viewBox={`0 0 ${width} ${height}`} style={{ maxWidth: width, minWidth: width * 0.75 }} className="block mx-auto h-auto" role="img" aria-label={`Example ${flow.title} workflow: ${flow.steps.length} steps across ${flow.lanes.join(', ')}`}>
          {flow.lanes.map((l, i) => (
            <g key={`${i}-${l}`}>
              <rect x={8} y={geo.tops[i] + 6} width={width - 16} height={geo.rows[i] * LANE - 12} rx={12} className={i % 2 ? 'wf-lane-b' : 'wf-lane-a'} />
              <foreignObject x={18} y={geo.tops[i] + 6} width={GUTTER - 10} height={geo.rows[i] * LANE - 12}>
                <div className="h-full flex items-center text-[12px] font-semibold leading-tight text-slate-600">{l}</div>
              </foreignObject>
            </g>
          ))}
          <style>{`@keyframes wf-flow { to { stroke-dashoffset: -24; } } .wf-flow { animation: wf-flow 1.1s linear infinite; }`}</style>
          <text x={24} y={16} fontSize={10} fontFamily="ui-monospace, monospace" letterSpacing="0.08em" fill="#94a3b8">
            TEAM
          </text>

          {/* Hand-offs */}
          {flow.steps.flatMap((a) =>
            (a.next ?? []).map((n) => {
              const b = byId[n];
              const pts = edge(a, b, geo);
              const [p0, p1, p2, p3] = pts;
              const from = at[a.id].end;
              const k = (t - from) / TRAVEL;
              const moving = k >= 0 && k <= 1;
              const passed = t > from + TRAVEL;
              const dot = moving ? bez(pts, k) : null;
              const crossTeam = a.lane !== b.lane;
              return (
                <g key={`${a.id}-${n}`}>
                  <path
                    d={`M ${p0[0]} ${p0[1]} C ${p1[0]} ${p1[1]}, ${p2[0]} ${p2[1]}, ${p3[0]} ${p3[1]}`}
                    fill="none"
                    className={passed || moving ? 'wf-edge-on' : 'wf-edge'}
                    strokeWidth={passed || moving ? 1.75 : 1.25}
                    strokeDasharray={crossTeam ? '5 4' : undefined}
                    style={{ transition: 'stroke 0.3s' }}
                  />
                  <path d={`M ${p3[0] - 7} ${p3[1] - 4} L ${p3[0]} ${p3[1]} L ${p3[0] - 7} ${p3[1] + 4}`} fill="none" className={passed ? 'wf-edge-on' : 'wf-edge'} strokeWidth={1.25} />
                  <path
                    d={`M ${p0[0]} ${p0[1]} C ${p1[0]} ${p1[1]}, ${p2[0]} ${p2[1]}, ${p3[0]} ${p3[1]}`}
                    fill="none"
                    className={`${moving ? 'wf-trail-on' : 'wf-trail'}${reduce ? '' : ' wf-flow'}`}
                    strokeWidth={2}
                    strokeLinecap="round"
                    strokeDasharray="1 11"
                  />
                  {dot && <circle cx={dot[0]} cy={dot[1]} r={4.5} className="wf-dot" />}
                  {a.labels?.[n] && (() => {
                    // On a short hop the label sits above the line instead of on it
                    const short = p3[0] - p0[0] < 70 && Math.abs(p3[1] - p0[1]) < 10;
                    const [mx, my0] = bez(pts, 0.5);
                    const my = short ? my0 - 20 : my0;
                    const w = a.labels![n].length * 6 + 12;
                    return (
                      <g>
                        <rect x={mx - w / 2} y={my - 9} width={w} height={18} rx={9} className="wf-pill" />
                        <text x={mx} y={my + 4} textAnchor="middle" fontSize={10.5} className="wf-pill-text">
                          {a.labels![n]}
                        </text>
                      </g>
                    );
                  })()}
                </g>
              );
            })
          )}

          {/* Steps */}
          {flow.steps.map((s) => {
            const w = who[s.id];
            const meta = WHO[w];
            const Icon = meta.icon;
            const { start, end } = at[s.id];
            const state = t < start ? 'wait' : t < end ? 'run' : 'done';
            const sel = picked === s.id;
            const x = cx(s) - NW / 2;
            const y = cy(s, geo) - NH / 2;
            const canClick = true;
            const isTrigger = s.who === 'trigger';
            return (
              <g
                key={s.id}
                onClick={() => canClick && setPicked(sel ? null : s.id)}
                onKeyDown={(e) => canClick && (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), setPicked(sel ? null : s.id))}
                tabIndex={canClick ? 0 : -1}
                role={canClick ? 'button' : undefined}
                aria-label={canClick ? `${s.name}: ${meta.label}. Change who does it` : s.name}
                style={{ cursor: canClick ? 'pointer' : 'default', outline: 'none' }}
              >
                <rect x={x} y={y} width={NW} height={NH} rx={9} className={`wf-node ${sel ? 'wf-node-sel' : state === 'run' ? 'wf-node-run' : ''}`} strokeWidth={sel ? 2 : state === 'run' ? 1.5 : 1} style={{ transition: 'stroke 0.25s' }} />
                <rect x={x} y={y} width={4} height={NH} rx={2} fill={meta.colour} />
                <foreignObject x={x + 12} y={y + 7} width={NW - 18} height={NH - 10} style={{ pointerEvents: 'none' }}>
                  <div style={{ fontFamily: 'inherit' }}>
                    <div className="flex items-center gap-1 font-mono text-[9.5px] tracking-wider" style={{ color: meta.colour }}>
                      <Icon className="w-3 h-3 shrink-0" /> {meta.short}
                    </div>
                    <div className="text-[13px] font-medium leading-tight text-slate-900 truncate mt-0.5">{isTrigger && scheduleNote === undefined && when !== 'event' ? (s.tool && s.tool !== 'Schedule' && s.tool !== 'Trigger' ? `Scheduled · ${s.tool}` : 'Scheduled') : s.name}</div>
                    <div className="text-[11px] leading-tight text-slate-500 truncate mt-0.5">{isTrigger && scheduleNote !== undefined ? scheduleNote : isTrigger && when !== 'event' ? WHEN_LABEL(when, days, '', time, weekdays) : s.tool}</div>
                  </div>
                </foreignObject>
                {state === 'run' && (
                  <rect x={x + 4} y={y + NH - 3} width={(NW - 8) * Math.min(1, (t - start) / (end - start))} height={2} rx={1} fill={meta.colour} />
                )}
                {state === 'done' && (
                  <circle cx={x + NW - 10} cy={y + 10} r={4} fill="#10b981" />
                )}
              </g>
            );
          })}
        </svg>
      </div>

      {/* Change one step, and what the choices add up to */}
      <div className="grid gap-px bg-slate-100 border-t border-slate-100 lg:grid-cols-[1.4fr_1fr]">
        <div className="bg-white px-4 sm:px-5 py-4 min-h-[7.5rem]">
          {step && step.who === 'trigger' && scheduleNote !== undefined ? (
            <>
              <p className="text-sm font-semibold text-slate-900">When does it run?</p>
              <p className="mt-2 text-xs text-slate-600">
                {scheduleNote}. Change it in <span className="font-medium">How it runs</span>, below.
              </p>
            </>
          ) : step && step.who === 'trigger' ? (
            <>
              <p className="text-sm font-semibold text-slate-900">When does it run?</p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {(['event', 'daily', 'weekly', 'every'] as When[]).map((w) => (
                  <button
                    key={w}
                    onClick={() => setWhen(w)}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${when === w ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 text-slate-700 hover:border-slate-300'}`}
                  >
                    {w === 'event' ? `When: ${step.name.toLowerCase()}` : w === 'daily' ? 'Every day' : w === 'weekly' ? 'On set days' : 'Every few days'}
                  </button>
                ))}
                {when === 'weekly' &&
                  ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d, i) => (
                    <button
                      key={d}
                      aria-pressed={weekdays.includes(i)}
                      onClick={() => setWeekdays(weekdays.includes(i) ? (weekdays.length > 1 ? weekdays.filter((x) => x !== i) : weekdays) : [...weekdays, i].sort())}
                      className={`rounded-md border px-2 py-1 text-xs font-medium ${weekdays.includes(i) ? 'border-sky-600 bg-sky-50 text-sky-800' : 'border-slate-200 text-slate-500 hover:border-slate-300'}`}
                    >
                      {d}
                    </button>
                  ))}
                {when === 'every' && (
                  <label className="inline-flex items-center gap-1.5 text-xs text-slate-600">
                    every
                    <input type="number" min={2} max={30} value={days} onChange={(e) => setDays(Math.max(2, Math.min(30, Number(e.target.value) || 2)))} className="w-14 rounded-md border border-slate-200 px-2 py-1 text-xs" />
                    days
                  </label>
                )}
              </div>
              <p className="mt-2 text-xs text-slate-500">
                {when === 'event' ? `Runs once for each new item in ${step.tool}, as it comes in.` : `Runs on a timer and picks up everything new in ${step.tool} since the last run.`}
              </p>
            </>
          ) : step ? (
            <>
              <p className="text-sm font-semibold text-slate-900">
                {step.name} <span className="font-normal text-slate-500">· {flow.lanes[step.lane]} · {step.tool}</span>
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                {(['person', 'approve', 'agent'] as Who[]).map((w) => {
                  const Icon = WHO[w].icon;
                  const off = w !== 'person' && !step.suggest;
                  return (
                    <button
                      key={w}
                      disabled={off}
                      onClick={() => setWho((cur) => ({ ...cur, [step.id]: w }))}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                        who[step.id] === w ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 text-slate-700 hover:border-slate-300'
                      } disabled:opacity-40 disabled:cursor-not-allowed`}
                    >
                      <Icon className="w-3.5 h-3.5" /> {WHO[w].label}
                    </button>
                  );
                })}
              </div>
              <p className="mt-2 text-xs text-slate-500">
                {!step.suggest
                  ? 'This one stays with a person: it’s hands-on work or a judgement call.'
                  : step.suggest === 'approve'
                    ? 'Suggested: an agent prepares it and a person approves, because it moves money or speaks for you.'
                    : 'Suggested: an agent can do this alone, with a person on hand when it’s unsure.'}
              </p>
            </>
          ) : (
            <p className="text-sm text-slate-600">
              <span className="font-semibold text-slate-900">Or do it by hand:</span> click any step to choose who does it, or the first step to set when it runs: a person, an AI agent with a person approving, or an AI agent.
              The case running through shows how the flow changes.
            </p>
          )}
        </div>
        <div className="bg-white px-4 sm:px-5 py-4 grid grid-cols-3 gap-3">
          <div>
            <p className="text-[11px] text-slate-500">Hands-on time per case</p>
            <p className="mt-1 text-xl font-semibold tracking-tight text-slate-900">
              {stats.now} min
            </p>
            {stats.now !== stats.before && <p className="text-[11px] text-slate-400 line-through">{stats.before} min</p>}
          </div>
          <div>
            <p className="text-[11px] text-slate-500">Steps automated</p>
            <p className="mt-1 text-xl font-semibold tracking-tight text-slate-900">
              {stats.automated}/{stats.steps}
            </p>
            <p className="text-[11px] text-slate-400">{stats.approvals} with approval</p>
          </div>
          <div>
            {flow.perMonth ? (
              <>
                <p className="text-[11px] text-slate-500">Hours back a month</p>
                <p className="mt-1 text-xl font-semibold tracking-tight text-slate-900">{stats.hours}</p>
                <p className="text-[11px] text-slate-400">at {flow.perMonth.toLocaleString()} cases</p>
              </>
            ) : (
              <>
                <p className="text-[11px] text-slate-500">Hands-on time saved</p>
                <p className="mt-1 text-xl font-semibold tracking-tight text-slate-900">{stats.share}%</p>
                <p className="text-[11px] text-slate-400">rough estimate</p>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Take it to your own workflow */}
      {onApply && (
      <div className="border-t border-slate-100 bg-slate-50/70 px-4 sm:px-5 py-5">
        <label htmlFor="wf-draft" className="block text-sm font-semibold text-slate-900">
          Now make it yours
        </label>
        <p className="mt-0.5 text-xs text-slate-500">{applyHint}</p>
        <textarea
          id="wf-draft"
          rows={5}
          value={draft}
          onChange={(e) => {
            setDraft(e.target.value);
            setEdited(true);
          }}
          className="mt-3 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 font-mono leading-relaxed focus:outline-none focus:border-slate-400"
        />
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <button onClick={() => onApply(draft)} className="group inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-slate-900 text-white text-sm font-medium hover:bg-slate-800">
            {applyLabel} <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
          </button>
          {edited && (
            <button
              onClick={() => {
                setEdited(false);
                setDraft(describe(flow, who, startLabel));
              }}
              className="text-xs text-slate-500 hover:text-slate-900"
            >
              Reset to the example
            </button>
          )}
          <span className="text-[11px] text-slate-400">Rough numbers, for illustration. Nothing runs until you approve it.</span>
        </div>
      </div>
      )}
    </div>
  );
};
