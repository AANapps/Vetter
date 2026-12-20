// Corprax Work's coming-soon pages (user, 2026-12-12): small demos a company can actually use, not just watch. All
// made up, run in the page, labelled Example. Nothing is saved or sent.
import React, { useEffect, useState } from 'react';
import { ArrowUp, Bot, Check, CircleSlash, Clock, Database, Loader2, Mail, Play, User, Zap } from 'lucide-react';
import { DoneMark } from './icons';

const Frame: React.FC<{ title: string; icon: React.ComponentType<{ className?: string }>; children: React.ReactNode }> = ({ title, icon: Icon, children }) => (
  <div className="rounded-2xl bg-white border border-slate-200 shadow-xl shadow-slate-900/5 overflow-hidden text-left">
    <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100">
      <span className="flex items-center gap-2 text-[13px] font-semibold text-slate-900">
        <Icon className="w-4 h-4 text-indigo-600" /> {title}
      </span>
      <span className="text-[10px] font-medium uppercase tracking-[0.14em] text-slate-400">Try it · Example</span>
    </div>
    <div className="p-4 sm:p-5 dot-grid">{children}</div>
  </div>
);

// ---------- Work home: tell it what happened ----------
const SAYS: { text: string; board: string; cols: string[]; row: string[]; also: string }[] = [
  { text: 'New client: Acme Ltd, Jo Smith, jo@acme.com', board: 'Clients', cols: ['Company', 'Contact', 'Email', 'Status'], row: ['Acme Ltd', 'Jo Smith', 'jo@acme.com', 'New'], also: 'Added a welcome call for Friday' },
  { text: 'Invoice 1042 to Brightline is paid', board: 'Invoices', cols: ['Invoice', 'Client', 'Amount', 'Status'], row: ['#1042', 'Brightline', '£2,400', 'Paid'], also: 'Closed the chase-up reminder' },
  { text: 'Sam is off sick, move his tasks to Priya', board: 'Tasks', cols: ['Task', 'Owner', 'Due', 'Status'], row: ['3 tasks', 'Priya', 'This week', 'Reassigned'], also: 'Told Priya in Chat' },
];
export const TryWorkChat: React.FC = () => {
  const [pick, setPick] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const run = (i: number) => {
    setPick(i);
    setBusy(true);
    setTimeout(() => setBusy(false), 900);
  };
  const s = pick === null ? null : SAYS[pick];
  return (
    <Frame title="Work chat" icon={Zap}>
      <div className="space-y-3 min-h-[260px]">
        {s && (
          <div className="flex justify-end">
            <p className="max-w-[85%] px-3 py-2 bg-indigo-600 text-white text-xs rounded-2xl rounded-br-md">{s.text}</p>
          </div>
        )}
        {s && busy && (
          <p className="text-xs text-slate-500 flex items-center gap-1.5">
            <Loader2 className="w-3.5 h-3.5 animate-spin" /> Updating your workspace…
          </p>
        )}
        {s && !busy && (
          <div className="rounded-xl bg-white border border-slate-200 overflow-hidden">
            <div className="px-3 py-2 border-b border-slate-100 text-[11px] font-semibold text-slate-700 flex items-center gap-1.5">
              <DoneMark className="w-3.5 h-3.5 text-emerald-600" /> Updated {s.board}
            </div>
            <table className="w-full text-[11px]">
              <thead>
                <tr className="text-slate-400 text-left">{s.cols.map((c) => <th key={c} className="px-3 py-1.5 font-medium">{c}</th>)}</tr>
              </thead>
              <tbody>
                <tr className="bg-indigo-50/60 text-slate-800">{s.row.map((c, i) => <td key={i} className="px-3 py-1.5">{c}</td>)}</tr>
              </tbody>
            </table>
            <div className="px-3 py-2 border-t border-slate-100 text-[11px] text-slate-500">Also: {s.also}</div>
          </div>
        )}
        {!s && <p className="text-xs text-slate-500 pt-16 text-center">Pick something that happened today. Corprax updates the right workspace.</p>}
      </div>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {SAYS.map((x, i) => (
          <button key={x.text} onClick={() => run(i)} className={`px-2.5 py-1.5 rounded-full border text-[11px] font-medium ${pick === i ? 'bg-slate-900 border-slate-900 text-white' : 'bg-white border-slate-200 text-slate-700 hover:border-slate-400'}`}>
            {x.text}
          </button>
        ))}
      </div>
      <div className="mt-3 h-10 rounded-xl bg-white border border-slate-200 px-3 flex items-center gap-2 text-xs text-slate-400">
        <span className="flex-1 truncate">{s ? s.text : 'Tell Corprax what happened…'}</span>
        <span className="w-7 h-7 rounded-lg bg-indigo-600 text-white grid place-items-center"><ArrowUp className="w-3.5 h-3.5" /></span>
      </div>
    </Frame>
  );
};

// ---------- Automations: pick a trigger and steps, run a test ----------
const TRIGGERS = [
  { id: 'form', label: 'A form is filled in', sample: 'Jo Smith · jo@acme.com · "Need a quote for 40 seats"' },
  { id: 'mail', label: 'An email arrives', sample: 'From: jo@acme.com · "Can I get a quote?"' },
  { id: 'deal', label: 'A deal is won', sample: 'Acme Ltd · £12,000 · Won' },
];
const ACTIONS = [
  { id: 'crm', label: 'Add to CRM', icon: Database, out: 'Contact Jo Smith added to Acme Ltd' },
  { id: 'ai', label: 'AI writes a reply', icon: Bot, out: 'Drafted a friendly reply with the quote form' },
  { id: 'email', label: 'Send the email', icon: Mail, out: 'Would send to jo@acme.com (test run)' },
  { id: 'task', label: 'Task for the team', icon: User, out: 'Task "Call Jo by Friday" for Priya' },
];
export const TryAutomation: React.FC = () => {
  const [trigger, setTrigger] = useState('form');
  const [steps, setSteps] = useState<string[]>(['crm', 'ai', 'email']);
  const [at, setAt] = useState(-1);
  const running = at >= 0 && at <= steps.length;
  useEffect(() => {
    if (at < 0 || at > steps.length) return;
    const t = setTimeout(() => setAt((x) => x + 1), 650);
    return () => clearTimeout(t);
  }, [at, steps.length]);
  const t = TRIGGERS.find((x) => x.id === trigger)!;
  const toggle = (id: string) => {
    setAt(-1);
    setSteps((p) => (p.includes(id) ? p.filter((x) => x !== id) : ACTIONS.map((a) => a.id).filter((x) => p.includes(x) || x === id)));
  };
  return (
    <Frame title="Automation builder" icon={Zap}>
      <div className="space-y-3">
        <div>
          <div className="text-[11px] font-semibold text-slate-500 mb-1.5">When</div>
          <div className="flex flex-wrap gap-1.5">
            {TRIGGERS.map((x) => (
              <button key={x.id} onClick={() => (setTrigger(x.id), setAt(-1))} className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-medium ${trigger === x.id ? 'bg-slate-900 border-slate-900 text-white' : 'bg-white border-slate-200 text-slate-700 hover:border-slate-400'}`}>
                {x.label}
              </button>
            ))}
          </div>
        </div>
        <div>
          <div className="text-[11px] font-semibold text-slate-500 mb-1.5">Then (tick the steps)</div>
          <div className="grid grid-cols-2 gap-1.5">
            {ACTIONS.map((a) => (
              <label key={a.id} className={`flex items-center gap-2 px-2.5 py-2 rounded-lg border bg-white text-[11px] cursor-pointer ${steps.includes(a.id) ? 'border-indigo-400' : 'border-slate-200'}`}>
                <input type="checkbox" checked={steps.includes(a.id)} onChange={() => toggle(a.id)} className="accent-indigo-600" />
                <a.icon className="w-3.5 h-3.5 text-slate-500" />
                {a.label}
              </label>
            ))}
          </div>
        </div>
        <ol className="rounded-xl bg-white border border-slate-200 p-3 space-y-1.5 text-[11px]">
          <li className="flex items-center gap-2 text-slate-700">
            <Zap className="w-3.5 h-3.5 text-amber-500" />
            <span className="flex-1 truncate">{t.sample}</span>
            {at >= 0 && <Check className="w-3.5 h-3.5 text-emerald-600" />}
          </li>
          {steps.map((id, i) => {
            const a = ACTIONS.find((x) => x.id === id)!;
            const state = at < 0 ? 'wait' : at > i + 1 ? 'done' : at === i + 1 ? 'run' : 'wait';
            return (
              <li key={id} className={`flex items-center gap-2 pl-4 ${state === 'wait' ? 'text-slate-400' : 'text-slate-700'}`}>
                <a.icon className="w-3.5 h-3.5" />
                <span className="flex-1 truncate">{state === 'done' ? a.out : a.label}</span>
                {state === 'run' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {state === 'done' && <Check className="w-3.5 h-3.5 text-emerald-600" />}
              </li>
            );
          })}
          {!steps.length && <li className="pl-4 text-slate-400">Tick a step above.</li>}
        </ol>
        <button onClick={() => setAt(0)} disabled={running || !steps.length} className="h-9 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5">
          <Play className="w-3.5 h-3.5 fill-current" /> {at > steps.length ? 'Run the test again' : 'Run a test'}
        </button>
      </div>
    </Frame>
  );
};

// ---------- Agents: give it access, see what it does ----------
const PERMS = [
  { id: 'read', label: 'Read tickets', app: 'Help desk' },
  { id: 'reply', label: 'Reply to customers', app: 'Help desk' },
  { id: 'refund', label: 'Issue refunds up to £50', app: 'Stripe' },
];
const TICKETS = [
  { id: 't1', text: '“Where is my order #4471?”', needs: ['read', 'reply'], did: 'Checked the order and replied with the tracking link' },
  { id: 't2', text: '“Damaged item, please refund £32”', needs: ['read', 'refund', 'reply'], did: 'Refunded £32 and replied with an apology' },
  { id: 't3', text: '“Refund £180 for a broken chair”', needs: ['read', 'refund'], did: '', over: true },
];
export const TryAgent: React.FC = () => {
  const [perms, setPerms] = useState<string[]>(['read', 'reply']);
  const [ticket, setTicket] = useState('t2');
  const [ran, setRan] = useState(false);
  const tk = TICKETS.find((x) => x.id === ticket)!;
  const missing = tk.needs.filter((n) => !perms.includes(n));
  const outcome = tk.over
    ? { tone: 'amber', icon: User, text: 'Over its £50 limit: handed to the support lead to approve, with a refund drafted' }
    : missing.length
    ? { tone: 'amber', icon: CircleSlash, text: `Not allowed to ${PERMS.filter((p) => missing.includes(p.id)).map((p) => p.label.toLowerCase()).join(' or ')}: passed to a person` }
    : { tone: 'emerald', icon: DoneMark, text: tk.did };
  return (
    <Frame title="Agent builder · Support agent" icon={Bot}>
      <div className="space-y-3">
        <div>
          <div className="text-[11px] font-semibold text-slate-500 mb-1.5">What it may do</div>
          <div className="space-y-1.5">
            {PERMS.map((p) => (
              <label key={p.id} className="flex items-center gap-2.5 px-3 py-2 rounded-lg border border-slate-200 bg-white text-[12px] cursor-pointer">
                <button
                  type="button"
                  role="switch"
                  aria-checked={perms.includes(p.id)}
                  onClick={() => (setPerms((x) => (x.includes(p.id) ? x.filter((y) => y !== p.id) : [...x, p.id])), setRan(false))}
                  className={`w-8 h-4.5 h-[18px] rounded-full relative transition ${perms.includes(p.id) ? 'bg-indigo-600' : 'bg-slate-300'}`}
                >
                  <span className={`absolute top-0.5 w-3.5 h-3.5 rounded-full bg-white transition-all ${perms.includes(p.id) ? 'left-4' : 'left-0.5'}`} />
                </button>
                <span className="flex-1 text-slate-800">{p.label}</span>
                <span className="text-[10px] text-slate-400">{p.app}</span>
              </label>
            ))}
          </div>
        </div>
        <div>
          <div className="text-[11px] font-semibold text-slate-500 mb-1.5">Give it a ticket</div>
          <div className="flex flex-wrap gap-1.5">
            {TICKETS.map((x) => (
              <button key={x.id} onClick={() => (setTicket(x.id), setRan(false))} className={`px-2.5 py-1.5 rounded-lg border text-[11px] ${ticket === x.id ? 'bg-slate-900 border-slate-900 text-white' : 'bg-white border-slate-200 text-slate-700 hover:border-slate-400'}`}>
                {x.text}
              </button>
            ))}
          </div>
        </div>
        <div className="flex items-center gap-3">
          <button onClick={() => setRan(true)} className="h-9 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold inline-flex items-center gap-1.5">
            <Play className="w-3.5 h-3.5 fill-current" /> Test the agent
          </button>
          <span className="text-[11px] text-slate-500 inline-flex items-center gap-1">
            <Clock className="w-3 h-3" /> Sandbox: nothing real is touched
          </span>
        </div>
        {ran && (
          <p className={`flex items-start gap-2 rounded-lg px-3 py-2.5 text-[12px] ${outcome.tone === 'emerald' ? 'bg-emerald-600 text-white' : 'bg-amber-400 text-amber-950'}`} data-ref="agent-outcome">
            <outcome.icon className="w-4 h-4 shrink-0 mt-px" />
            {outcome.text}
          </p>
        )}
      </div>
    </Frame>
  );
};
