// Corprax Work's home (user, 2026-12-02): a mini dashboard of what needs doing (overdue, due today, coming up), a
// work joke, and a floating AI chat that acts on the Project manager and CRM straight away. "A new client just came
// in" adds them to Accounts; "the website copy is done" completes that task. Each change shows the record it made or
// edited, on its board, with the board's headers, and can be undone. Deleting still asks first.
// The AI is the boards' Ask AI (server/crmAssistant.ts, home mode); changes go through src/lib/crmActions.ts.
import { Mascot } from './Mascot';
import { openTab, routeFor } from '../lib/crossRoute';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, ArrowRight, ArrowUp, Bot, Lightbulb, MessageSquareText, TrendingUp, Users, CalendarClock, Check, ChevronRight, FolderKanban, Loader2, Network, Search, SquarePen, Undo2 } from 'lucide-react';
import { DoneMark } from './icons';
import { ChatSearch } from './ChatSearch';
import { SavedChat, archive, loadCurrent, loadHistory, newChatId, removeFromHistory, saveCurrentAs, today as chatToday, workChatSlot } from '../lib/chatHistory';
import { Business, Project, ProjectColumn, ProjectTask } from '../types';
import { AiMark } from './Brand';
import { StarterArt, StarterArtKind } from './StarterArt';
import type { AppTab } from './Navigation';
import { aiFetch } from '../lib/aiRequest';
import { creditShownInChat, openCredits } from '../lib/creditPrompt';
import { CrmAction, applyActions, describeAction } from '../lib/crmActions';
import { boardForAi, money, setupCrm } from '../lib/crm';
import { STATUS_LABEL, runAutomations, withLog } from '../lib/projectAutomations';

type Person = { uid: string; name: string; pic?: string };

interface Props {
  business?: Business;
  me: Person;
  people: Person[];
  projects: Project[];
  tasks: ProjectTask[];
  onSaveProject: (p: Project) => void;
  onSaveTask: (t: ProjectTask) => void;
  onDeleteTask: (t: ProjectTask) => void;
  onGoTo: (tab: AppTab) => void;
  // A suggested solution opened where it's built, with the description typed in (automations, agents, the map…)
  onSolve?: (s: Solution) => void;
}

// The home chat's answer to a goal or problem: what to build, as a button (server/crmAssistant.ts)
export interface Solution {
  kind: 'automation' | 'agent' | 'board' | 'connect' | 'map' | 'hire' | 'train';
  label: string;
  prompt: string;
}

// A light work joke, a different one each day
const QUIPS = [
  'Today’s forecast: 80% chance of meetings that could have been emails.',
  'The coffee machine has been told you’re here. It’s preparing itself.',
  'Your to-do list missed you. Mostly the overdue bits.',
  'Reply-all is a choice. Choose wisely.',
  'Deadlines are like buses: none for ages, then three at once.',
  'Somewhere a spreadsheet is waiting for its formula. Be its hero.',
  'Inbox zero is a myth. Task zero, though? Let’s have a go.',
  'Remember: “quick call” is never quick, and rarely just a call.',
  'You’re on mute. Just kidding. Probably.',
  'Every great company started with someone ticking one small task off. Your turn.',
];

// The animated cards at the top: the rest of Work, one click away
const STARTERS: { art: StarterArtKind; icon: React.ComponentType<{ className?: string }>; tone: string; title: string; body: string; go: AppTab }[] = [
  { art: 'board', icon: FolderKanban, tone: 'from-amber-500 to-orange-500', title: 'Project manager', body: 'Boards, owners and deadlines, with your sales pipeline beside them.', go: 'business-projects' },
  { art: 'agent', icon: Bot, tone: 'from-indigo-600 to-indigo-600', title: 'Create an AI agent', body: 'Give it a job, tools and limits, then test it in a sandbox.', go: 'business-agents' },
  { art: 'map', icon: Network, tone: 'from-indigo-600 to-indigo-600', title: 'Map your workflows', body: 'See how work flows between people, agents and systems.', go: 'business-map' },
];

// The AI's reply laid out: paragraphs, bullet and numbered lists, and "Heading:" lines in bold. Stray markdown
// (**, #, backticks) is taken out
const ReplyText: React.FC<{ text: string; struck?: boolean }> = ({ text, struck }) => {
  const clean = text.replace(/\*\*(.+?)\*\*/g, '$1').replace(/`([^`]+)`/g, '$1').replace(/^#{1,6}\s+/gm, '');
  const blocks: ({ kind: 'p'; text: string } | { kind: 'ul' | 'ol'; items: string[] })[] = [];
  for (const raw of clean.split('\n')) {
    const line = raw.trim();
    const bullet = line.match(/^[-•*]\s+(.*)$/);
    const num = line.match(/^\d+[.)]\s+(.*)$/);
    const last = blocks[blocks.length - 1];
    if (!line) blocks.push({ kind: 'p', text: '' });
    else if (bullet || num) {
      const kind = bullet ? 'ul' : 'ol';
      const item = (bullet ?? num)![1];
      if (last && last.kind === kind) last.items.push(item);
      else blocks.push({ kind, items: [item] });
    } else if (last && last.kind === 'p' && last.text) last.text += ` ${line}`;
    else blocks.push({ kind: 'p', text: line });
  }
  const lead = (t: string) => {
    const m = t.match(/^([^:]{2,40}):\s+(.*)$/);
    return m ? (
      <>
        <span className="font-semibold text-slate-900">{m[1]}:</span> {m[2]}
      </>
    ) : (
      t
    );
  };
  return (
    <div className={`space-y-2 text-sm leading-relaxed ${struck ? 'line-through text-slate-400' : 'text-slate-700'}`}>
      {blocks.map((b, i) =>
        b.kind === 'p' ? (
          b.text ? <p key={i}>{/:$/.test(b.text) ? <span className="font-semibold text-slate-900">{b.text}</span> : lead(b.text)}</p> : null
        ) : b.kind === 'ul' ? (
          <ul key={i} className="space-y-1 pl-1">
            {b.items.map((it, k) => (
              <li key={k} className="flex gap-2">
                <span className="mt-2 w-1.5 h-1.5 rounded-full bg-indigo-400 shrink-0" />
                <span>{lead(it)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <ol key={i} className="space-y-1 pl-1">
            {b.items.map((it, k) => (
              <li key={k} className="flex gap-2">
                <span className="w-5 shrink-0 text-right font-semibold text-indigo-600 tabular-nums">{k + 1}.</span>
                <span>{lead(it)}</span>
              </li>
            ))}
          </ol>
        )
      )}
    </div>
  );
};

const CRM_KINDS = ['leads', 'contacts', 'accounts', 'deals'];
const isCrm = (p?: Project) => !!p?.kind && CRM_KINDS.includes(p.kind);
const iso = (d: Date) => d.toISOString().slice(0, 10);
const addDays = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return iso(d);
};
const dueLabel = (due: string, today: string) => {
  if (due === today) return 'Today';
  if (due === addDays(1)) return 'Tomorrow';
  const days = Math.round((Date.parse(due) - Date.parse(today)) / 86400000);
  if (days < 0) return `${-days} ${days === -1 ? 'day' : 'days'} late`;
  return new Date(due).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
};

// A cell as the board shows it
const cellText = (col: ProjectColumn, t: ProjectTask, names: Record<string, string>, all: ProjectTask[]) => {
  const v = t.values?.[col.id];
  if (v === undefined || v === '') return '';
  if (col.type === 'label') return col.options?.find((o) => o.id === v)?.label ?? '';
  if (col.type === 'people') return (v as string[]).map((u) => names[u] ?? 'someone').join(', ');
  if (col.type === 'connect') return (v as string[]).map((i) => all.find((x) => x.id === i)?.title ?? '').filter(Boolean).join(', ');
  if (col.type === 'money') return money(v as number, col.currency);
  if (col.type === 'checkbox') return v ? '✓' : '';
  return String(v);
};

type Change = { board: Project; after?: ProjectTask; before?: ProjectTask };
type Turn = {
  role: 'user' | 'assistant';
  text: string;
  // A button to where this is done, in Hire (src/lib/crossRoute.ts)
  go?: { tab: string; label: string };
  changes?: Change[];
  notes?: string[];
  skipped?: string[];
  undo?: () => void;
  undone?: boolean;
  // Deletions wait for a yes
  pending?: CrmAction[];
  solutions?: Solution[];
};

// A turn as kept on this device: the records it changed become lines of text, and undo / waiting deletes aren't kept
type SavedWorkTurn = Pick<Turn, 'role' | 'text' | 'go' | 'notes' | 'skipped' | 'solutions'>;
const slimWork = (turns: Turn[]): SavedWorkTurn[] =>
  turns.slice(-40).map((t) => {
    const changed = (t.changes ?? []).map((c) => `${!c.before ? 'Added to' : !c.after ? 'Deleted from' : 'Updated on'} ${c.board.name}: ${(c.after ?? c.before)?.title ?? ''}`);
    const notes = [...changed, ...(t.notes ?? [])];
    return { role: t.role, text: t.text, ...(t.go && { go: t.go }), ...(t.solutions?.length && { solutions: t.solutions }), ...(notes.length && { notes }), ...(t.skipped?.length && { skipped: t.skipped }) };
  });

export const WorkHome: React.FC<Props> = ({ business, me, people, projects, tasks, onSaveProject, onSaveTask, onDeleteTask, onGoTo, onSolve }) => {
  const today = iso(new Date());
  const week = addDays(7);
  const names = useMemo(() => Object.fromEntries(people.map((p) => [p.uid, p.name.replace(/ \(you\)$/, '')])), [people]);
  const boardOf = (id: string) => projects.find((p) => p.id === id);
  const first = me.name.split(' ')[0];
  const hour = new Date().getHours();
  const hello = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  const quip = QUIPS[Math.floor(Date.now() / 86400000) % QUIPS.length];
  // A CRM, or a Clients board from the Project manager's set-up, is somewhere for the chat to put clients
  const hasCrm = projects.some((p) => isCrm(p) || p.kind === 'records');

  // Tasks on project boards (CRM records aren't to-dos): theirs, or everyone's when none are theirs
  const isTodoBoard = (b?: Project) => !!b && (!b.kind || b.kind === 'project');
  const work = tasks.filter((t) => isTodoBoard(boardOf(t.projectId)));
  const mineAll = work.filter((t) => t.ownerUids.includes(me.uid));
  const [scope, setScope] = useState<'mine' | 'all'>(mineAll.some((t) => t.status !== 'done') ? 'mine' : 'all');
  const list = scope === 'mine' ? mineAll : work;
  const open = list.filter((t) => t.status !== 'done');
  const overdue = open.filter((t) => t.dueDate && t.dueDate < today).sort((a, b) => a.dueDate!.localeCompare(b.dueDate!));
  const dueToday = open.filter((t) => t.dueDate === today);
  const upcoming = open.filter((t) => t.dueDate && t.dueDate > today && t.dueDate <= week).sort((a, b) => a.dueDate!.localeCompare(b.dueDate!));
  const undated = open.filter((t) => !t.dueDate);
  const doneWeek = list.filter((t) => t.status === 'done' && (t.updatedAt ?? t.createdAt) >= addDays(-7));

  const complete = (t: ProjectTask) => {
    const b = boardOf(t.projectId);
    if (!b) return;
    const next = { ...t, status: 'done' as const, updatedAt: new Date().toISOString() };
    onSaveTask(withLog(runAutomations(b, t, next, names), me.name, 'marked it done from Home'));
  };

  // The chat
  const [turns, setTurns] = useState<Turn[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  // The last answer failed because the AI credit ran out: the error carries a Top up link
  const [noCredit, setNoCredit] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const scrollEnd = () => setTimeout(() => endRef.current?.scrollIntoView({ block: 'end', behavior: 'smooth' }), 50);

  // The chat is kept on this device, each person's own (src/lib/chatHistory.ts): each day opens on a new chat, and
  // Search chats finds, opens and deletes earlier ones. Saving is declared before loading, so the empty first render
  // never overwrites what was kept
  const slot = business ? workChatSlot(business.id, me.uid) : null;
  const loaded = useRef<string | null>(null);
  const chat = useRef({ id: '', day: '' });
  const [history, setHistory] = useState<SavedChat<SavedWorkTurn>[]>([]);
  const [searchOpen, setSearchOpen] = useState(false);
  useEffect(() => {
    if (slot && loaded.current === slot) saveCurrentAs(slot, chat.current.id, slimWork(turns));
  }, [turns, slot]);
  useEffect(() => {
    if (!slot || loaded.current === slot) return;
    loaded.current = slot;
    const current = loadCurrent<SavedWorkTurn>(slot);
    chat.current = { id: current.id, day: current.day };
    setTurns(current.turns);
    setHistory(loadHistory<SavedWorkTurn>(slot));
  }, [slot]);
  // The chat on screen goes into the history, and an earlier one (or a new one) takes its place
  const switchChat = (to?: SavedChat<SavedWorkTurn>) => {
    if (busy) return;
    setError('');
    setSearchOpen(false);
    if (!slot) return setTurns(to?.turns ?? []);
    archive(slot, { id: chat.current.id, title: '', day: chat.current.day || chatToday(), updated: Date.now(), turns: slimWork(turns) });
    if (to) removeFromHistory(slot, to.id);
    chat.current = { id: to?.id ?? newChatId(), day: chatToday() };
    setTurns(to?.turns ?? []);
    setHistory(loadHistory<SavedWorkTurn>(slot));
    if (to) scrollEnd();
  };
  const deleteChat = (id: string) => {
    if (!slot) return;
    removeFromHistory(slot, id);
    setHistory(loadHistory<SavedWorkTurn>(slot));
  };

  const ctx = (save: { saveProject: (p: Project) => void; saveTask: (t: ProjectTask) => void; deleteTask: (t: ProjectTask) => void }) => ({
    boards: projects,
    tasks,
    people,
    by: me.name,
    current: projects[0],
    ...save,
  });
  // Makes the changes, and collects each record as it was and is now, to show
  const run = (actions: CrmAction[]) => {
    const changes = new Map<string, Change>();
    const boards = new Map<string, Project>();
    const r = applyActions(
      actions,
      ctx({
        saveProject: (p) => {
          boards.set(p.id, p);
          onSaveProject(p);
        },
        saveTask: (t) => {
          changes.set(t.id, { board: boardOf(t.projectId)!, after: t, before: tasks.find((x) => x.id === t.id) });
          onSaveTask(t);
        },
        deleteTask: (t) => {
          changes.set(t.id, { board: boardOf(t.projectId)!, before: t });
          onDeleteTask(t);
        },
      })
    );
    const list = [...changes.values()].filter((c) => c.board).map((c) => ({ ...c, board: boards.get(c.board.id) ?? c.board }));
    const notes = actions.filter((a) => !['add_item', 'update_item', 'delete_item'].includes(a.op)).map(describeAction);
    return { changes: list, notes, skipped: r.skipped, undo: r.undo };
  };

  const ask = async (q: string) => {
    if (!q.trim() || busy) return;
    const next: Turn[] = [...turns, { role: 'user', text: q.trim() }];
    setInput('');
    // Asking to hire, make a test or train the team: shown the way to Hire, without asking the AI
    const route = routeFor(q, 'work');
    if (route) {
      setTurns([...next, { role: 'assistant', text: route.text, go: { tab: route.tab, label: route.label } }]);
      scrollEnd();
      return;
    }
    setTurns(next);
    setBusy(true);
    setError('');
    setNoCredit(false);
    scrollEnd();
    try {
      const res = await aiFetch('/api/crm-assistant', {
        company: business?.name,
        home: true,
        board: `No board open: they're on Corprax Work's home. Today is ${today}. They are ${me.name}. Team: ${people.map((p) => names[p.uid]).join(', ')}.`,
        boards: projects.map((p) => p.name),
        others: projects.slice(0, 14).map((b) => boardForAi(b, tasks.filter((t) => t.projectId === b.id).slice(0, 80), tasks, names)),
        messages: next.slice(-12).map(({ role, text }) => ({ role, text })),
      });
      const body = (await res.json().catch(() => ({}))) as { reply?: string; actions?: CrmAction[]; solutions?: Solution[]; error?: string };
      if (res.status === 402) {
        creditShownInChat();
        setNoCredit(true);
        setError('Your AI credit has run out.');
      }
      else if (!res.ok || typeof body.reply !== 'string') setError(body.error === 'not-configured' ? 'Corprax’s AI isn’t switched on here yet.' : body.error || 'The AI couldn’t answer. Try again.');
      else {
        const actions = (Array.isArray(body.actions) ? body.actions : []).filter((a) => a && typeof a.op === 'string');
        const risky = actions.filter((a) => a.op === 'delete_item' || a.op === 'remove_column' || a.op === 'remove_group');
        const safe = actions.filter((a) => !risky.includes(a));
        const made = safe.length ? run(safe) : undefined;
        const solutions = (Array.isArray(body.solutions) ? body.solutions : []).filter((s) => s && typeof s.label === 'string' && typeof s.prompt === 'string');
        setTurns([...next, { role: 'assistant', text: body.reply || 'Done.', ...made, ...(risky.length && { pending: risky }), ...(solutions.length && { solutions }) }]);
      }
    } catch {
      setError('The AI couldn’t be reached. Check your connection and try again.');
    } finally {
      setBusy(false);
      scrollEnd();
    }
  };
  const confirmPending = (i: number) => {
    const t = turns[i];
    if (!t.pending) return;
    const made = run(t.pending);
    const merged: Turn = { ...t, pending: undefined, changes: [...(t.changes ?? []), ...made.changes], notes: [...(t.notes ?? []), ...made.notes], skipped: [...(t.skipped ?? []), ...made.skipped], undo: () => (made.undo(), t.undo?.()) };
    setTurns(turns.map((x, j) => (j === i ? merged : x)));
  };
  const undo = (i: number) => {
    turns[i].undo?.();
    setTurns(turns.map((x, j) => (j === i ? { ...x, undone: true } : x)));
  };

  const taskRow = (t: ProjectTask, tone: 'late' | 'soon') => {
    const b = boardOf(t.projectId);
    return (
      <li key={t.id} className="group flex items-center gap-3 px-4 py-2.5 hover:bg-slate-50/80 transition-colors">
        <button onClick={() => complete(t)} aria-label={`Mark "${t.title}" done`} className="w-[18px] h-[18px] shrink-0 rounded-full border-[1.5px] border-slate-300 hover:border-emerald-500 hover:bg-emerald-50 flex items-center justify-center transition-colors">
          <Check className="w-3 h-3 text-emerald-600 opacity-0 group-hover:opacity-100" />
        </button>
        <button onClick={() => onGoTo('business-projects')} className="flex-1 min-w-0 text-left">
          <span className="block text-sm font-medium text-slate-900 truncate">{t.title}</span>
          <span className="block text-[11px] text-slate-500 truncate">
            {b?.name}
            {scope === 'all' && t.ownerUids.length > 0 && ` · ${t.ownerUids.map((u) => names[u] ?? 'someone').join(', ')}`}
          </span>
        </button>
        <span className={`shrink-0 text-[11px] font-medium tabular-nums px-2 py-0.5 rounded-md ring-1 ring-inset ${tone === 'late' ? 'bg-rose-50 text-rose-700 ring-rose-100' : t.dueDate === today ? 'bg-amber-50 text-amber-700 ring-amber-100' : 'bg-slate-50 text-slate-600 ring-slate-200'}`}>
          {dueLabel(t.dueDate!, today)}
        </span>
      </li>
    );
  };

  // Insights from the boards, worked out here (no AI, so free)
  const crmBoard = (k: string) => projects.find((p) => p.kind === k);
  const dealsBoard = crmBoard('deals');
  const leadsBoard = crmBoard('leads');
  const deals = dealsBoard ? tasks.filter((t) => t.projectId === dealsBoard.id) : [];
  const openDeals = deals.filter((t) => !['won', 'lost'].includes(String(t.values?.stage ?? '')));
  const pipeline = openDeals.reduce((n, t) => n + (Number(t.values?.value) || 0), 0);
  const currency = dealsBoard?.columns?.find((c) => c.id === 'value')?.currency ?? '£';
  const closing = openDeals.filter((t) => {
    const d = String(t.values?.close ?? '');
    return d >= today && d <= week;
  });
  const newLeads = leadsBoard ? tasks.filter((t) => t.projectId === leadsBoard.id && t.createdAt >= addDays(-7)) : [];
  const stuck = work.filter((t) => t.status === 'stuck');
  const load = new Map<string, number>();
  work.filter((t) => t.status !== 'done').forEach((t) => t.ownerUids.forEach((u) => load.set(u, (load.get(u) ?? 0) + 1)));
  const busiest = [...load.entries()].sort((a, b) => b[1] - a[1])[0];
  const insights: { icon: React.ComponentType<{ className?: string }>; tone: string; bar?: string; figure: string; label: string; ask: string }[] = [
    ...(dealsBoard ? [{ icon: TrendingUp, tone: 'text-emerald-600 bg-emerald-50', bar: 'bg-emerald-500', figure: money(pipeline, currency) || `${currency}0`, label: `Open pipeline across ${openDeals.length} ${openDeals.length === 1 ? 'deal' : 'deals'}`, ask: 'Summarise my open pipeline: the biggest deals and what each needs next.' }] : []),
    ...(dealsBoard ? [{ icon: CalendarClock, tone: 'text-indigo-600 bg-indigo-50', bar: 'bg-indigo-500', figure: String(closing.length), label: `${closing.length === 1 ? 'Deal closes' : 'Deals close'} in the next 7 days`, ask: 'Which deals close this week, and what do they need to get over the line?' }] : []),
    ...(leadsBoard ? [{ icon: TrendingUp, tone: 'text-sky-600 bg-sky-50', bar: 'bg-sky-500', figure: String(newLeads.length), label: `New ${newLeads.length === 1 ? 'lead' : 'leads'} this week`, ask: 'Summarise the leads that came in this week and which to follow up first.' }] : []),
    { icon: AlertTriangle, tone: 'text-rose-600 bg-rose-50', bar: 'bg-rose-500', figure: String(stuck.length), label: `${stuck.length === 1 ? 'Task is' : 'Tasks are'} stuck`, ask: 'Which tasks are stuck, and what could unblock each one?' },
    ...(busiest ? [{ icon: Users, tone: 'text-violet-600 bg-violet-50', bar: 'bg-violet-500', figure: String(busiest[1]), label: `Open tasks with ${names[busiest[0]] ?? 'someone'}, the busiest`, ask: 'How is work spread across the team? Who could take something off the busiest person?' }] : []),
  ];
  const PROMPTS = [
    'What are my overdue tasks today?',
    'What should I focus on first today?',
    'Which deals close this week?',
    'Who has the most on their plate?',
    'Summarise this week’s new leads',
    'What did the team finish this week?',
  ];
  // One-line tabs flowing right to left just above the chat box (user, 2026-12-18: text only, no images or icons):
  // places in Work, prompts to try and insights, mixed
  const pill = (key: string, text: string, onClick: () => void) => (
    <button key={key} onClick={onClick} className="h-8 px-3.5 rounded-full bg-white/90 backdrop-blur ring-1 ring-slate-200 hover:ring-indigo-300 hover:text-indigo-700 text-xs font-medium text-slate-600 whitespace-nowrap transition-colors">
      {text}
    </button>
  );
  const cards: React.ReactNode[] = [];
  const queues = [
    STARTERS.map((c) => pill(`go:${c.title}`, c.title, () => onGoTo(c.go))),
    PROMPTS.map((q) => pill(`ask:${q}`, q, () => ask(q))),
    insights.map((x) => pill(`ins:${x.label}`, `${x.figure} · ${x.label}`, () => ask(x.ask))),
  ];
  for (let i = 0; queues.some((q) => q.length); i++) {
    const q = queues[i % 3];
    if (q.length) cards.push(q.shift());
  }

  // The numbers, each with its share of the open work as a thin bar (done: of what was finished or is still open)
  const openCount = open.length;
  const stats = [
    { label: 'Overdue', n: overdue.length, of: openCount, dot: 'bg-rose-500', bar: 'bg-rose-500', note: 'past their date' },
    { label: 'Due today', n: dueToday.length, of: openCount, dot: 'bg-amber-500', bar: 'bg-amber-500', note: 'to finish today' },
    { label: 'Next 7 days', n: upcoming.length, of: openCount, dot: 'bg-indigo-500', bar: 'bg-indigo-500', note: 'coming up' },
    { label: 'Done this week', n: doneWeek.length, of: doneWeek.length + openCount, dot: 'bg-emerald-500', bar: 'bg-emerald-500', note: `of ${doneWeek.length + openCount} tasks` },
  ];
  const dateLine = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });

  // Once a conversation starts the dashboard goes and the conversation takes the page, as in Hire's chat (user,
  // 2026-12-20); a new chat brings the dashboard back
  const talking = turns.length > 0 || busy || !!error;

  return (
    <div className="relative h-[calc(100dvh-3.5rem-1px)] lg:h-[100dvh] overflow-y-auto bg-[#f7f8fa] work-home">
      {talking ? (
        <div className="max-w-3xl mx-auto px-4 sm:px-6 pt-8 sm:pt-12 pb-48 space-y-4">
          {turns.map((t, i) =>
            t.role === 'user' ? (
              <div key={i} className="flex justify-end">
                <p className="max-w-[85%] px-4 py-2.5 bg-indigo-600 text-white text-sm rounded-2xl rounded-br-md whitespace-pre-wrap shadow-md shadow-indigo-200/60">{t.text}</p>
              </div>
            ) : (
              <div key={i} className="space-y-2">
                <div className="flex gap-2.5">
                  <span className="w-6 h-6 shrink-0 rounded-lg bg-gradient-to-br from-indigo-600 via-violet-600 to-fuchsia-600 text-white flex items-center justify-center">
                    <AiMark bare className="w-3.5 h-3.5" />
                  </span>
                  <div className="flex-1 min-w-0 pt-0.5">
                    <ReplyText text={t.text} struck={t.undone} />
                  </div>
                </div>
                {t.go && (
                  <div className="ml-8">
                    <button onClick={() => openTab(t.go!.tab)} className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-semibold bg-slate-900 text-white hover:bg-slate-800" data-ref="cross-route">
                      {t.go.label} <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
                {t.solutions && (
                  <div className="ml-8 flex flex-wrap gap-2">
                    {t.solutions.map((s, k) => (
                      <button
                        key={s.label}
                        onClick={() => (onSolve ? onSolve(s) : onGoTo('business-map'))}
                        title={s.prompt}
                        className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-semibold ${k === 0 ? 'bg-slate-900 text-white hover:bg-slate-800' : 'border border-slate-200 text-slate-700 hover:border-slate-300'}`}
                      >
                        {s.label} <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    ))}
                  </div>
                )}
                {t.changes?.map((c, k) => <RecordPreview key={k} change={c} names={names} all={tasks} undone={t.undone} />)}
                {t.notes?.map((n) => (
                  <p key={n} className="text-xs text-slate-600 pl-8">• {n}</p>
                ))}
                {t.skipped && t.skipped.length > 0 && <p className="text-xs text-amber-700 pl-8">Couldn’t do: {t.skipped.join('; ')}</p>}
                {t.pending && (
                  <div className="ml-8 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800 space-y-2">
                    {t.pending.map((a) => (
                      <div key={describeAction(a)}>{describeAction(a)}</div>
                    ))}
                    <div className="flex gap-2">
                      <button onClick={() => confirmPending(i)} className="h-7 px-3 rounded-md bg-rose-600 text-white font-semibold">
                        Yes, do it
                      </button>
                      <button onClick={() => setTurns(turns.map((x, j) => (j === i ? { ...x, pending: undefined } : x)))} className="h-7 px-3 rounded-md bg-white border border-rose-200 font-semibold">
                        Keep it
                      </button>
                    </div>
                  </div>
                )}
                {t.undo && !t.undone && (t.changes?.length || t.notes?.length) ? (
                  <button onClick={() => undo(i)} className="ml-8 inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-slate-900">
                    <Undo2 className="w-3.5 h-3.5" /> Undo
                  </button>
                ) : null}
              </div>
            )
          )}
          {busy && (
            <p className="text-sm text-slate-500 flex items-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin" /> Working on it…
            </p>
          )}
          {error && (
            <p className="text-sm text-rose-600">
              {error}
              {noCredit && (
                <>
                  {' '}
                  <button onClick={openCredits} className="font-semibold text-indigo-700 hover:text-indigo-900 underline underline-offset-2">
                    Top up credit
                  </button>{' '}
                  to keep going.
                </>
              )}
            </p>
          )}
          <div ref={endRef} />
        </div>
      ) : (
      <div className="max-w-5xl mx-auto px-4 sm:px-6 pt-8 sm:pt-12 pb-64 space-y-5">
        {/* Hello, and the joke of the day */}
        <header className="flex flex-wrap items-end justify-between gap-4 pb-1">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400">{dateLine}</p>
            <h1 className="mt-1.5 text-[26px] sm:text-[30px] leading-tight font-semibold tracking-[-0.02em] text-slate-900">
              {hello}, {first}
            </h1>
            <p className="mt-1 text-sm text-slate-500">{quip}</p>
          </div>
          <div role="radiogroup" aria-label="Whose tasks" className="inline-flex p-[3px] rounded-[10px] bg-white ring-1 ring-slate-200 shadow-[0_1px_2px_rgba(15,23,42,0.04)] text-xs font-medium">
            {(['mine', 'all'] as const).map((s) => (
              <button
                key={s}
                role="radio"
                aria-checked={scope === s}
                onClick={() => setScope(s)}
                className={`h-7 px-3.5 rounded-[7px] transition-colors ${scope === s ? 'bg-slate-900 text-white' : 'text-slate-500 hover:text-slate-900'}`}
              >
                {s === 'mine' ? 'My tasks' : 'Everyone'}
              </button>
            ))}
          </div>
        </header>

        {/* The numbers: one panel, four cells, each with its share of the work as a thin bar */}
        <div className="grid grid-cols-2 sm:grid-cols-4 rounded-2xl bg-white ring-1 ring-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.04)] overflow-hidden divide-slate-100 [&>*]:border-slate-100 [&>*:nth-child(odd)]:border-r sm:[&>*]:border-r sm:[&>*:last-child]:border-r-0 [&>*:nth-child(-n+2)]:border-b sm:[&>*:nth-child(-n+2)]:border-b-0">
          {stats.map((s) => (
            <div key={s.label} className="px-5 py-4">
              <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
                <span className={`w-1.5 h-1.5 rounded-full ${s.n ? s.dot : 'bg-slate-300'}`} />
                {s.label}
              </div>
              <div className={`mt-2 text-[28px] leading-none font-semibold tracking-tight tabular-nums ${s.n ? 'text-slate-900' : 'text-slate-300'}`}>{s.n}</div>
              <div className="mt-3 h-1 rounded-full bg-slate-100 overflow-hidden">
                <div className={`h-full rounded-full ${s.bar} transition-[width] duration-500`} style={{ width: `${s.of ? Math.round((s.n / s.of) * 100) : 0}%` }} />
              </div>
              <div className="mt-1.5 text-[11px] text-slate-400">{s.note}</div>
            </div>
          ))}
        </div>

        {/* Overdue, and what's coming up */}
        <div className="grid gap-4 lg:grid-cols-2">
          <Panel icon={AlertTriangle} iconTone="text-rose-600 bg-rose-50" title="Overdue" count={overdue.length} sub="past their due date">
            {overdue.length ? (
              <ul className="divide-y divide-slate-100 max-h-80 overflow-y-auto">{overdue.map((t) => taskRow(t, 'late'))}</ul>
            ) : (
              <EmptyState icon={DoneMark} tone="text-emerald-600 bg-emerald-50" title="Nothing late" text="Every task is on time. Lovely." />
            )}
          </Panel>
          <Panel icon={CalendarClock} iconTone="text-indigo-600 bg-indigo-50" title="Coming up" count={dueToday.length + upcoming.length} sub="today and the next 7 days">
            {dueToday.length + upcoming.length ? (
              <ul className="divide-y divide-slate-100 max-h-80 overflow-y-auto">{[...dueToday, ...upcoming].map((t) => taskRow(t, 'soon'))}</ul>
            ) : (
              <EmptyState icon={CalendarClock} tone="text-slate-500 bg-slate-100" title="A clear week" text="Nothing due in the next 7 days. Tell the chat below to add a task." />
            )}
          </Panel>
        </div>

        {/* What has no date */}
        <div className="flex flex-wrap items-center gap-2 text-sm">
          {undated.length > 0 && (
            <button onClick={() => onGoTo('business-projects')} className="mr-auto text-xs text-slate-500 hover:text-indigo-700">
              {undated.length} open {undated.length === 1 ? 'task has' : 'tasks have'} no due date <ChevronRight className="inline w-3 h-3" />
            </button>
          )}
        </div>

      </div>
      )}

      {searchOpen && <ChatSearch chats={history} onOpen={(c) => switchChat(c)} onDelete={deleteChat} onClose={() => setSearchOpen(false)} />}

      {/* The chat box, at the foot of the page */}
      <div className="fixed bottom-0 left-0 right-0 lg:left-16 z-30 px-4 pb-4 sm:pb-6 pt-6 pointer-events-none work-chat-foot">
        <div className={`${talking ? 'max-w-3xl' : 'max-w-2xl'} mx-auto space-y-2 pointer-events-auto`}>
          {/* Ideas, prompts and insights as one-line tabs, flowing right to left; paused while the pointer is on them */}
          {!talking && <FlowStrip items={cards} pills />}
          <div className="relative pt-9">
          {/* Rax walks along the top of the chat box (src/components/Mascot.tsx) */}
          <Mascot size={50} mood={busy ? 'busy' : input.trim() ? 'typing' : 'rest'} lines={RAX_LINES} className="absolute inset-x-4 -top-[9px] z-10" />
          <form
            onSubmit={(e) => {
              e.preventDefault();
              ask(input);
            }}
            className="flex items-end gap-2 p-2 rounded-2xl bg-white border border-slate-200 shadow-xl shadow-slate-900/10 work-chat-box"
          >
            <AiMark bare className="w-5 h-5 shrink-0 mb-2 ml-1" />
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  ask(input);
                }
              }}
              rows={1}
              placeholder="e.g. New client: Acme Ltd, Jo Smith, jo@acme.com  ·  The website copy is done"
              aria-label="Tell Corprax what happened or what to do"
              className="flex-1 resize-none bg-transparent px-1 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none max-h-32"
            />
            {slot && (
              <button type="button" onClick={() => setSearchOpen(true)} aria-label="Search chats" title="Search chats" className="w-9 h-9 shrink-0 rounded-xl text-slate-400 hover:text-slate-900 hover:bg-slate-100 flex items-center justify-center">
                <Search className="w-4 h-4" />
              </button>
            )}
            {turns.length > 0 && (
              <button type="button" onClick={() => switchChat()} disabled={busy} aria-label="New chat" title="New chat" className="w-9 h-9 shrink-0 rounded-xl text-slate-400 hover:text-slate-900 hover:bg-slate-100 flex items-center justify-center disabled:opacity-30">
                <SquarePen className="w-4 h-4" />
              </button>
            )}
            <button type="submit" disabled={!input.trim() || busy} aria-label="Send" className="w-9 h-9 shrink-0 rounded-xl bg-slate-900 text-white flex items-center justify-center disabled:opacity-30">
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <ArrowUp className="w-4 h-4" />}
            </button>
          </form>
          </div>
        </div>
      </div>
    </div>
  );
};

// What Rax says when he's clicked
const RAX_LINES = ['Hi, I’m Rax. What’s on today?', 'Tell me what got done and I’ll cheer.', 'One thing at a time. You’ve got this.', 'Ready when you are.'];

// A panel on Home: an icon chip, the title with its count, a note on the right, then its list
const Panel: React.FC<{ icon: React.ComponentType<{ className?: string }>; iconTone: string; title: string; count: number; sub: string; children: React.ReactNode }> = ({ icon: Icon, iconTone, title, count, sub, children }) => (
  <section className="rounded-2xl bg-white ring-1 ring-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.04)] overflow-hidden">
    <h2 className="px-4 py-3 border-b border-slate-100 flex items-center gap-2.5">
      <span className={`w-7 h-7 rounded-lg flex items-center justify-center ${iconTone}`}>
        <Icon className="w-3.5 h-3.5" />
      </span>
      <span className="text-sm font-semibold text-slate-900">{title}</span>
      <span className="min-w-[1.375rem] h-5 px-1.5 rounded-md bg-slate-100 text-[11px] font-semibold tabular-nums text-slate-600 flex items-center justify-center">{count}</span>
      <span className="ml-auto text-[11px] text-slate-400">{sub}</span>
    </h2>
    {children}
  </section>
);

const EmptyState: React.FC<{ icon: React.ComponentType<{ className?: string }>; tone: string; title: string; text: string }> = ({ icon: Icon, tone, title, text }) => (
  <div className="px-4 py-8 flex flex-col items-center text-center">
    <span className={`w-10 h-10 rounded-full flex items-center justify-center ${tone}`}>
      <Icon className="w-5 h-5" />
    </span>
    <p className="mt-3 text-sm font-semibold text-slate-900">{title}</p>
    <p className="mt-0.5 text-xs text-slate-500 max-w-[16rem]">{text}</p>
  </div>
);

// One record as it lands: where it goes (board › group), the board's headers, and the row, with changed cells marked
const RecordPreview: React.FC<{ change: Change; names: Record<string, string>; all: ProjectTask[]; undone?: boolean }> = ({ change, names, all, undone }) => {
  const { board, after, before } = change;
  const t = after ?? before!;
  const kind = !before ? 'Added to' : !after ? 'Deleted from' : 'Updated on';
  const group = board.groups.find((g) => g.id === t.groupId)?.name;
  const area = 'Project manager';
  const hidden = board.hidden ?? [];
  type Col = { key: string; title: string; text: (x: ProjectTask) => string };
  const cols: Col[] = [
    { key: 'name', title: board.itemName ?? 'Name', text: (x) => x.title },
    ...(!hidden.includes('status') ? [{ key: 'status', title: 'Status', text: (x: ProjectTask) => STATUS_LABEL[x.status] }] : []),
    ...(!hidden.includes('owner') ? [{ key: 'owner', title: 'Owner', text: (x: ProjectTask) => x.ownerUids.map((u) => names[u] ?? 'someone').join(', ') }] : []),
    ...(!hidden.includes('due') ? [{ key: 'due', title: 'Due', text: (x: ProjectTask) => x.dueDate ?? '' }] : []),
    ...(board.columns ?? []).filter((c) => c.type !== 'formula').map((c) => ({ key: c.id, title: c.title, text: (x: ProjectTask) => cellText(c, x, names, all) })),
  ];
  // Kept to what matters: the name, then columns with something in them, up to 7
  const shownCols = cols.filter((c, i) => i === 0 || c.text(t) || (before && after && c.text(before) !== c.text(after))).slice(0, 7);
  const tone = !before ? 'border-emerald-200' : !after ? 'border-rose-200' : 'border-amber-200';
  return (
    <div className={`ml-8 rounded-lg border ${tone} bg-white overflow-hidden ${undone ? 'opacity-50' : ''}`}>
      <div className="px-3 py-1.5 bg-slate-50 border-b border-slate-100 text-[11px] text-slate-500 flex items-center gap-1">
        <span className={`font-semibold ${!before ? 'text-emerald-700' : !after ? 'text-rose-700' : 'text-amber-700'}`}>{undone ? 'Undone:' : kind}</span>
        <span>{area}</span>
        <ChevronRight className="w-3 h-3" />
        <span className="font-semibold text-slate-700">{board.name}</span>
        {group && (
          <>
            <ChevronRight className="w-3 h-3" />
            <span>{group}</span>
          </>
        )}
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="text-left text-slate-500">
              {shownCols.map((c) => (
                <th key={c.key} className="px-3 py-1.5 font-semibold whitespace-nowrap border-b border-slate-100">
                  {c.title}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr className={!after ? 'line-through text-slate-400' : 'text-slate-800'}>
              {shownCols.map((c) => {
                const now = c.text(t);
                const was = before && after ? c.text(before) : now;
                const changed = before && after && was !== now;
                return (
                  <td key={c.key} className={`px-3 py-1.5 whitespace-nowrap ${changed ? 'bg-amber-50' : ''}`}>
                    {changed && was && <span className="mr-1 line-through text-slate-400">{was}</span>}
                    <span className={changed ? 'font-semibold text-amber-800' : ''}>{now || '–'}</span>
                  </td>
                );
              })}
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
};

// The strip of cards along the bottom: flows right to left on its own, and can be scrolled by hand (wheel, trackpad,
// drag on touch). It stops while the pointer is on it or someone is scrolling, then carries on from there. The cards
// are there twice, so it loops without a jump
const FlowStrip: React.FC<{ items: React.ReactNode[]; pills?: boolean }> = ({ items, pills }) => {
  const ref = useRef<HTMLDivElement>(null);
  const held = useRef(false);
  const idleAt = useRef(0);
  useEffect(() => {
    const el = ref.current;
    if (!el || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let frame = 0;
    let last = performance.now();
    let pos = el.scrollLeft;
    const tick = (now: number) => {
      const dt = Math.min(64, now - last);
      last = now;
      const half = el.scrollWidth / 2;
      if (!held.current && now > idleAt.current) {
        pos += dt * 0.03;
        if (pos >= half) pos -= half;
        el.scrollLeft = pos;
      } else {
        pos = el.scrollLeft;
        // Scrolled past either copy's end by hand: back into the loop
        if (pos >= half) el.scrollLeft = pos -= half;
        else if (pos <= 0 && half) el.scrollLeft = pos += half;
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [items.length]);
  const pause = () => (idleAt.current = performance.now() + 1500);
  return (
    <div
      ref={ref}
      onMouseEnter={() => (held.current = true)}
      onMouseLeave={() => ((held.current = false), pause())}
      onWheel={pause}
      onTouchStart={() => (held.current = true)}
      onTouchEnd={() => ((held.current = false), pause())}
      onFocus={() => (held.current = true)}
      onBlur={() => (held.current = false)}
      className={`ai-marquee-mask overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${pills ? '' : '-mx-4 sm:-mx-6'}`}
    >
      <div className="flex w-max py-1">
        {[...items, ...items].map((c, i) => (
          <div key={i} className={pills ? 'shrink-0 pl-2' : 'shrink-0 w-[12.5rem] h-[10.5rem] pl-2.5'} inert={i >= items.length || undefined}>
            {c}
          </div>
        ))}
      </div>
    </div>
  );
};
