import { parseAddress } from './emailTasks';
import { AiMode, CaseFile, DataTable, EmailContact, Question } from '../types';
import { checkSheet, parseWorkbook } from './spreadsheet';
import { matchesExpected, parseAppState, readPath } from './appSimulation';
import { roughWrittenMark } from './questionTypes';
import { credit, foundOnOtherSheets } from './workElsewhere';
import { AI_WORKSPACE_OPEN } from './features';
import type { DeskProject } from './deskCode';
import { DeskAppsConfig, DeskAppsState, DeskWorkApp, agentCatches, chartFamily, chatChannels, deskAppValue } from './deskApps';

/**
 * A desktop for job simulations: a computer like the candidate's own at work, with a taskbar of apps (Mail, Browser,
 * Files, Spreadsheet, Database, AI). Each job simulation fills it from data (its emails, its web pages, its files and
 * which apps it has), so any role's day can be built on it: an analyst's, a marketer's, a support agent's.
 *
 * Mail: an inbox of emails (some with attachments), a composer with the company's address book, and people who write
 * back. A reply rule says who answers which email (to whom, about what, with which attachment), so asking the right
 * person the right thing gets the files and answers the day needs.
 * Browser: a small web of pages (an intranet, a supplier's portal, a public statistics site) with links, tables and
 * downloads, reached by typing their address or following links.
 * Files: everything handed over or downloaded, to open, attach to an email, or import into the spreadsheet.
 *
 * The candidate's answer is the desktop's state, marked by checks written as:
 *   sheet:=FORMULA            a formula run on the workbook (as a spreadsheet task's checks are)
 *   sent:<address>            whether an email went to that address (To or Cc)
 *   attached:<address>:<text> whether an email to that address carried a file whose name contains the text
 *   mail:<address>            the last email sent to that address (marked against its rubric by the AI)
 *   firstmail:<address>       the first email sent to that address
 *   mailwith:<address>:<file> the email to that address that carried the file (else the first)
 *   mailcount:<address>       how many emails went to that address
 *   earned:<rule id>          the email that earned that person's reply
 *   received:<rule id>        whether that person wrote back (the candidate's email earned the reply)
 *   visited:<url>             whether the page was opened
 *   downloaded:<file name>    whether the file was downloaded or saved
 *   app:<app id>:<path>       a path in a custom app's state (e.g. app:deskly:tickets.9001.status)
 *   test:<check id>           one of Corprax's tests, run on the Code app's files when marked
 *   filehas:<file>:<pattern>  whether a Code app file contains a pattern (a regular expression)
 *   state:<path>              any other part of the state
 * and the work apps' checks (file:, chat:, ticket:, record:, event:, form:, kbviewed:, item:, chart: …), listed in
 * src/lib/deskApps.ts.
 */

export interface DeskEmail {
  id: string;
  from: string;
  to: string[];
  cc?: string[];
  date: string;
  subject: string;
  body: string;
  attachments?: CaseFile[];
  // The phase this email lands in (its id), for a curveball or a new demand; without one it's waiting at the start
  phase?: string;
  // How it reads with no AI in the day (the AI overlay's mentions taken out); null: it isn't sent at all
  withoutAi?: { subject?: string; body?: string } | null;
}

// A phase of a timed job simulation (see src/data/modules/jobSimKit.ts): Briefing, Core task, Curveball, Juggling
// and judgement, Report back. Each starts when the one before runs out of time or the candidate moves on, and its
// emails arrive as it starts. The work stays open throughout, so earlier tasks can still be finished later.
export interface DeskPhase {
  id: string;
  title: string;
  minutes: number;
  // The briefing isn't marked
  scored: boolean;
  // What's asked now, shown on the desktop as the phase starts (kept short: reading time counts)
  brief: string;
  // The brief with no AI in the day
  briefWithoutAi?: string;
}

// Someone who writes back: when the candidate sends an email to this address that matches, the reply arrives
export interface DeskReplyRule {
  id: string;
  to: string;
  // Words the email must contain (any one of each group), e.g. [['target', 'targets'], ['q1', 'quarter']]
  mustMention?: string[][];
  // A file the email must carry (part of its name)
  mustAttach?: string;
  reply: Omit<DeskEmail, 'id' | 'to' | 'date'> & { to?: string[] };
  // What the person says when the email doesn't have what they need, if anything
  otherwise?: Omit<DeskEmail, 'id' | 'to' | 'date'>;
}

// A web page: blocks of headings, text, links, tables and downloads
export type DeskBlock =
  | { kind: 'h1' | 'h2' | 'p' | 'note'; text: string }
  | { kind: 'link'; text: string; url: string }
  | { kind: 'table'; caption?: string; columns: string[]; rows: (string | number)[][] }
  | { kind: 'download'; text: string; file: CaseFile };

export interface DeskPage {
  url: string;
  title: string;
  // The site it belongs to, shown in the page's header
  site: string;
  blocks: DeskBlock[];
}

export type DeskApp = 'mail' | 'browser' | 'files' | 'sheet' | 'sql' | 'ai' | 'code' | 'people' | DeskWorkApp;

// Every desktop has the basic apps (Mail and Files, and the AI assistant where the test allows it); beyond them, the
// taskbar shows only the apps that test uses
export const BASIC_DESK_APPS: DeskApp[] = ['mail', 'files', 'ai'];
// Whether the desktop has an app, on the taskbar or only in the Start menu
export const hasApp = (cfg: { apps: (DeskApp | string)[]; more?: (DeskApp | string)[] }, app: string) => cfg.apps.includes(app) || !!cfg.more?.includes(app);

export function desktopApps(apps: (DeskApp | string)[], ai: boolean, people = false): (DeskApp | string)[] {
  const work = [...new Set(apps.filter((a) => !(BASIC_DESK_APPS as string[]).includes(a) && a !== 'people' && (AI_WORKSPACE_OPEN || a !== 'aiworkspace')))];
  return ['mail', ...(people ? ['people'] : []), ...work, 'files', ...(ai ? ['ai'] : [])];
}
// The staff directory comes with any desktop that has colleagues to contact (two or more besides the candidate)
export const hasDirectory = (cfg: Pick<DesktopConfig, 'contacts' | 'user'>) => cfg.contacts.filter((c) => c.email.toLowerCase() !== cfg.user.email.toLowerCase()).length >= 2;

// A job's own software on the desktop (a help desk, a CRM, a till): a hand-built app page that saves its state with
// praxa.save, kept in the desktop's state under its id and checked with app:<id>:<path>
export interface DeskCustomApp {
  id: string;
  label: string;
  // The page; while stored, left out when it's a library app's version unchanged (src/lib/appRefs.ts)
  html: string;
  // The app from Corprax's app library it is, and its version, and (stored without html) its data as JSON
  libraryApp?: { id: string; version: number };
  data?: string;
}

export interface DesktopConfig {
  user: { name: string; email: string; role: string };
  company: string;
  // The time the day starts, as shown on the taskbar clock
  time: string;
  // The taskbar's apps, in order: the basic ones and the apps the test uses (built-in ids and custom apps' ids)
  apps: (DeskApp | string)[];
  // Apps only in the Start menu, on the taskbar only while open (the admin test lab's every app)
  more?: (DeskApp | string)[];
  customApps?: DeskCustomApp[];
  contacts: EmailContact[];
  inbox: DeskEmail[];
  replies?: DeskReplyRule[];
  pages?: DeskPage[];
  homepage?: string;
  files?: CaseFile[];
  // The spreadsheet's starting workbook (JSON), and the database's tables
  workbook?: string;
  workbookName?: string;
  tables?: DataTable[];
  databaseName?: string;
  // The Code app's project
  project?: DeskProject;
  // A timed day in phases; without them the whole day is there from the start
  phases?: DeskPhase[];
  // The work apps' starting data (chat, help desk, CRM, docs, BI, forms, calendar, knowledge base, board): see deskApps.ts
  work?: DeskAppsConfig;
  // The AI condition it runs under (src/lib/capabilities.ts AI_MODES); unset is as written
  aiMode?: AiMode;
}

export interface SentEmail {
  to: string[];
  cc: string[];
  subject: string;
  body: string;
  attachments: string[];
  at: number;
}

export interface DesktopState {
  sent: SentEmail[];
  // Replies that have arrived, by rule id, with the order they came in
  received: string[];
  // Emails opened, by id
  read: string[];
  visited: string[];
  downloads: CaseFile[];
  workbook: string;
  database: string;
  ai: { role: 'user' | 'assistant'; text: string; files?: string[] }[];
  // Each custom app's saved state (JSON), by app id
  appStates: Record<string, string>;
  // The Code app's files as the candidate left them, by name
  code: Record<string, string>;
  // Files the candidate saved on the computer: exports, documents, uploads. A file saved under a name already on the
  // computer replaces it there (an edited document, a re-exported CSV)
  myFiles?: CaseFile[];
  // The work apps' state (see deskApps.ts)
  desk?: DeskAppsState;
  // The phase the day has reached (an index into the config's phases) and when it started (ms since 1970)
  phase?: number;
  phaseStartedAt?: number;
}

export const emptyDesktop = (cfg: DesktopConfig): DesktopState => ({
  sent: [],
  received: [],
  read: [],
  visited: [],
  downloads: [],
  workbook: cfg.workbook ?? JSON.stringify({ sheets: [{ name: 'Sheet1', cells: {} }] }),
  database: JSON.stringify({ script: '', changes: [] }),
  ai: [],
  appStates: {},
  code: {},
});

export function parseDesktop(json: string, cfg: DesktopConfig): DesktopState {
  const base = emptyDesktop(cfg);
  try {
    const s = JSON.parse(json);
    return { ...base, ...(s && typeof s === 'object' ? s : {}) };
  } catch {
    return base;
  }
}

const lower = (s: string) => s.trim().toLowerCase();
const recipients = (m: SentEmail) => [...m.to, ...m.cc].map(lower);

// Whether a sent email earns a person's reply
export function earnsReply(rule: DeskReplyRule, m: SentEmail): boolean {
  if (!recipients(m).includes(lower(rule.to))) return false;
  const text = `${m.subject}\n${m.body}`.toLowerCase();
  if (rule.mustMention?.some((group) => !group.some((w) => text.includes(w.toLowerCase())))) return false;
  if (rule.mustAttach && !m.attachments.some((a) => a.toLowerCase().includes(rule.mustAttach!.toLowerCase()))) return false;
  return true;
}

// Every email in the inbox now: the ones waiting at the start, then the rest in the order they landed (replies, and a
// phase's emails, kept in received as "@<email id>" when the phase starts), newest last
export function inboxOf(cfg: DesktopConfig, state: DesktopState): (DeskEmail & { reply?: boolean })[] {
  const later = state.received
    .map((key) => {
      if (key.startsWith('@')) {
        const m = cfg.inbox.find((x) => x.id === key.slice(1));
        return m && arrived(cfg, state, m) ? m : null;
      }
      if (key.startsWith('ack:')) return ackEmail(cfg, state, key);
      const [ruleId, kind] = key.split('#');
      const rule = cfg.replies?.find((r) => r.id === ruleId);
      if (!rule) return null;
      const body: (Omit<DeskEmail, 'id' | 'to' | 'date'> & { to?: string[] }) | undefined = kind === 'otherwise' ? rule.otherwise : rule.reply;
      if (!body) return null;
      return { ...body, id: key, to: body.to ?? [cfg.user.email], date: 'Just now', reply: true };
    })
    .filter(Boolean) as (DeskEmail & { reply?: boolean })[];
  const landed = new Set(later.map((m) => m.id));
  // A phase's email that has no arrival kept (an answer saved another way) still shows once its phase is reached
  return [...cfg.inbox.filter((m) => !landed.has(m.id) && arrived(cfg, state, m)), ...later];
}

// Whether an email has landed yet: it has no phase, or the day has reached its phase
export function arrived(cfg: DesktopConfig, state: DesktopState, m: DeskEmail): boolean {
  if (!m.phase || !cfg.phases?.length) return true;
  const at = cfg.phases.findIndex((p) => p.id === m.phase);
  return at < 0 || (state.phase ?? 0) >= at;
}

// The emails that land when the day reaches a phase
export const landingIn = (cfg: DesktopConfig, phase: number): DeskEmail[] => {
  const id = cfg.phases?.[phase]?.id;
  return id ? cfg.inbox.filter((m) => m.phase === id) : [];
};

// The replies a newly sent email brings: the person's answer, or their "I need more" once. A colleague with nothing
// scripted for this email still writes back once, a short acknowledgement (ack:<email>:<sent number>), so the
// directory's people answer like real ones without giving anything away
export function repliesFor(cfg: DesktopConfig, state: DesktopState, m: SentEmail): string[] {
  const out: string[] = [];
  const answered = new Set<string>();
  for (const rule of cfg.replies ?? []) {
    if (recipients(m).includes(lower(rule.to))) answered.add(lower(rule.to));
    if (state.received.includes(rule.id)) continue;
    if (earnsReply(rule, m)) out.push(rule.id);
    else if (rule.otherwise && recipients(m).includes(lower(rule.to)) && !state.received.includes(`${rule.id}#otherwise`)) out.push(`${rule.id}#otherwise`);
  }
  const acked = new Set(state.received.filter((k) => k.startsWith('ack:')).map((k) => k.split(':')[1]));
  for (const to of m.to.map((a) => lower(parseAddress(a).email))) {
    const known = cfg.contacts.some((c) => lower(parseAddress(c.email).email) === to);
    if (known && !answered.has(to) && !acked.has(to) && to !== lower(cfg.user.email)) out.push(`ack:${to}:${m.at}`);
  }
  return out;
}

// A colleague's acknowledgement of an email nothing in the day is scripted for
function ackEmail(cfg: DesktopConfig, state: DesktopState, key: string): (DeskEmail & { reply?: boolean }) | null {
  const [, to, at] = key.split(':');
  const contact = cfg.contacts.find((c) => lower(parseAddress(c.email).email) === to);
  const sent = state.sent.find((x) => String(x.at) === at);
  if (!contact) return null;
  const me = cfg.user.name.split(' ')[0];
  return {
    id: key,
    from: `${contact.name} <${parseAddress(contact.email).email}>`,
    to: [cfg.user.email],
    date: 'Just now',
    subject: sent ? (/^re:/i.test(sent.subject) ? sent.subject : `Re: ${sent.subject || '(no subject)'}`) : 'Re: your email',
    body: `Hi ${me},\n\nThanks, got this. I'm tied up for the rest of the day, so go with your best judgement and note any assumptions in what you send back.\n\n${contact.name.split(' ')[0]}`,
    reply: true,
  };
}

// Every file on the computer: the candidate's own (saved, exported, edited), handed over at the start, attached to
// emails received, shared in chat, downloaded, and the documents the day starts with
export function filesOf(cfg: DesktopConfig, state: DesktopState): CaseFile[] {
  const reached = (phase?: string) => arrived(cfg, state, { phase } as DeskEmail);
  const chat = cfg.work?.chat ? chatChannels(cfg.work.chat, state.desk?.chat, cfg.user.email, reached).flatMap((c) => c.all.filter((m) => !m.mine).flatMap((m) => m.attachments ?? [])) : [];
  const docs = (cfg.work?.docs?.templates ?? []).map((t) => ({ name: t.name, content: t.html }));
  const all = [...(state.myFiles ?? []), ...(cfg.files ?? []), ...inboxOf(cfg, state).flatMap((m) => m.attachments ?? []), ...chat, ...state.downloads, ...docs];
  const seen = new Set<string>();
  return all.filter((f) => (seen.has(f.name) ? false : (seen.add(f.name), true)));
}

// The files the day gave them: everything but what they saved themselves
export const givenFiles = (cfg: DesktopConfig, state: DesktopState) => filesOf(cfg, { ...state, myFiles: [] });

// A check on the desktop: its value, read as the check's kind says
export function desktopValue(cfg: DesktopConfig, state: DesktopState, input: string): unknown {
  const at = input.indexOf(':');
  const kind = at < 0 ? input : input.slice(0, at);
  const rest = at < 0 ? '' : input.slice(at + 1);
  const work = deskAppValue(cfg.work ?? {}, state.desk ?? {}, { files: filesOf(cfg, state), reached: (phase) => arrived(cfg, state, { phase } as DeskEmail), tables: cfg.tables, workbook: state.workbook }, kind, rest);
  if (work.known) return work.value;
  switch (kind) {
    case 'sent':
      return state.sent.some((m) => recipients(m).includes(lower(rest)));
    case 'attached': {
      const [addr, ...name] = rest.split(':');
      return state.sent.some((m) => recipients(m).includes(lower(addr)) && m.attachments.some((a) => a.toLowerCase().includes(name.join(':').toLowerCase())));
    }
    case 'mail': {
      const to = state.sent.filter((m) => recipients(m).includes(lower(rest)));
      return to.length ? `${to[to.length - 1].subject}\n\n${to[to.length - 1].body}` : '';
    }
    case 'firstmail': {
      const to = state.sent.filter((m) => recipients(m).includes(lower(rest)));
      return to.length ? `${to[0].subject}\n\n${to[0].body}` : '';
    }
    case 'mailwith': {
      // The first email to that address carrying the file, else the first one sent to them
      const [addr, ...name] = rest.split(':');
      const to = state.sent.filter((m) => recipients(m).includes(lower(addr)));
      const m = to.find((x) => x.attachments.some((a) => a.toLowerCase().includes(name.join(':').toLowerCase()))) ?? to[0];
      return m ? `${m.subject}\n\n${m.body}` : '';
    }
    case 'earned': {
      // The email that earned a reply rule's answer
      const rule = cfg.replies?.find((r) => r.id === rest);
      const m = rule && state.sent.find((x) => earnsReply(rule, x));
      return m ? `${m.subject}\n\n${m.body}` : '';
    }
    case 'mailcount':
      return state.sent.filter((m) => recipients(m).includes(lower(rest))).length;
    case 'received':
      return state.received.includes(rest);
    case 'visited':
      return state.visited.some((u) => lower(u) === lower(rest));
    case 'downloaded':
      return state.downloads.some((f) => lower(f.name) === lower(rest));
    case 'state':
      return readPath(state, rest);
    case 'filehas': {
      // Whether a project file (as the candidate left it) contains a pattern (a regular expression)
      const [file, ...pattern] = rest.split(':');
      const text = state.code?.[file] ?? cfg.project?.files.find((f) => f.name === file)?.content ?? '';
      try {
        return new RegExp(pattern.join(':'), 'i').test(text);
      } catch {
        return false;
      }
    }
    case 'app': {
      const [id, ...path] = rest.split(':');
      return readPath(parseAppState(state.appStates?.[id] ?? '') ?? {}, path.join(':'));
    }
    default:
      return undefined;
  }
}

// Every check run on the desktop as the candidate left it. Checks written test:<id> are Corprax's tests on the Code app's
// files, run beforehand (testsPassed)
export function checkDesktop(q: Question, answer: string, testsPassed: Record<string, boolean> = {}) {
  const cfg = q.desktop!;
  const state = parseDesktop(answer, cfg);
  const wb = parseWorkbook(state.workbook);
  const results = q.testCases.map((tc) => {
    const r = checkOne(tc);
    // AI permitted: delegating to an agent was optional, so not doing it is left out of the score, not marked wrong
    return unusedAgent(cfg, state, tc) ? { ...r, skipped: true } : r;
  });
  // Right work done on another sheet, or in a visual under another title, still counts
  const met = { ...foundOnOtherSheets(q, results, wb, parseWorkbook(cfg.workbook ?? ''), givenFiles(cfg, state)), ...otherCharts() };
  return Object.keys(met).length ? credit(results, met) : results;

  // A visual that shows exactly the numbers asked for, under a title of the candidate's own, when none has the title
  // asked for; what's asked of its kind is then read from that visual
  function otherCharts(): Record<string, string> {
    const out: Record<string, string> = {};
    const charts = state.desk?.bi?.charts ?? [];
    const titled = (words: string) => charts.some((c) => c.title.toLowerCase().includes(words.toLowerCase()));
    const taken = new Set<string>();
    for (const tc of q.testCases) {
      const words = tc.input.slice(10);
      if (!tc.input.startsWith('chartdata:') || titled(words)) continue;
      const read = (c: (typeof charts)[number], kind: string) => {
        const alone: DesktopState = { ...state, desk: { ...state.desk, bi: { ...state.desk?.bi, charts: [{ ...c, title: words }] } } };
        return desktopValue(cfg, alone, `${kind}:${words}`);
      };
      const c = charts.find((x) => !taken.has(x.id) && matchesExpected(read(x, 'chartdata'), tc.expectedOutput));
      if (!c) continue;
      taken.add(c.id);
      const note = `(in the visual “${c.title || 'untitled'}”)`;
      out[tc.id] = `${String(read(c, 'chartdata'))} ${note}`;
      for (const k of q.testCases) if (k.input === `chartkind:${words}` && matchesExpected(chartFamily(c.kind), k.expectedOutput)) out[k.id] = `${chartFamily(c.kind)} ${note}`;
    }
    return out;
  }
  function checkOne(tc: Question['testCases'][number]) {
    if (tc.input.startsWith('test:')) {
      const passed = !!testsPassed[tc.input.slice(5)];
      return { id: tc.id, description: tc.description, passed, input: tc.input, expected: 'passes', actual: passed ? 'passes' : 'fails', executionMs: 0 };
    }
    if (tc.input.startsWith('sheet:')) {
      const r = checkSheet(wb, tc.input.slice(6), tc.expectedOutput);
      // Words written in the workbook (a plan, a process), marked against points as an email is
      if (tc.rubric?.length)
        return { id: tc.id, description: tc.description, passed: false, credit: roughWrittenMark({ rubric: tc.rubric } as Question, r.actual) / 100, input: tc.input, expected: tc.rubric.join(' · '), actual: r.actual || '(nothing written)', executionMs: 0 };
      return { id: tc.id, description: tc.description, passed: r.passed, input: tc.input, expected: tc.expectedOutput, actual: r.actual, executionMs: 0 };
    }
    // Spotting an agent's planted mistakes: credit for each caught, half of one taken off for every false alarm after
    // the first, so flagging every line doesn't pay
    if (tc.input.startsWith('agentcaught:')) {
      const t = cfg.work?.agents?.tasks.find((x) => x.id.toLowerCase() === tc.input.slice(12).trim().toLowerCase());
      const c = t ? agentCatches(t, state.desk?.agents?.tasks?.[t.id]) : { caught: [], wrong: [], total: 0 };
      const credit = c.total ? Math.max(0, c.caught.length - 0.5 * Math.max(0, c.wrong.length - 1)) / c.total : 0;
      const actual = `${c.caught.length} of ${c.total} caught${c.wrong.length ? `, ${c.wrong.length} false alarm${c.wrong.length === 1 ? '' : 's'}` : ''}`;
      return { id: tc.id, description: tc.description, passed: credit >= 1, credit: Math.min(1, credit), input: tc.input, expected: `all ${c.total} caught`, actual, executionMs: 0 };
    }
    const actual = desktopValue(cfg, state, tc.input);
    if (tc.rubric?.length) {
      const text = typeof actual === 'string' ? actual : '';
      const credit = roughWrittenMark({ rubric: tc.rubric } as Question, text) / 100;
      return { id: tc.id, description: tc.description, passed: false, credit, input: tc.input, expected: tc.rubric.join(' · '), actual: text || '(nothing written)', executionMs: 0 };
    }
    const shown = actual === undefined ? '(not set)' : typeof actual === 'string' ? actual : JSON.stringify(actual);
    return { id: tc.id, description: tc.description, passed: matchesExpected(actual, tc.expectedOutput), input: tc.input, expected: tc.expectedOutput, actual: shown, executionMs: 0 } as { id: string; description: string; passed: boolean; credit?: number; skipped?: boolean; input: string; expected: string; actual: string; executionMs: number };
  }
}

// A check on work the candidate could hand to an agent, under "AI permitted", when they didn't: it doesn't count
function unusedAgent(cfg: DesktopConfig, state: DesktopState, tc: Question['testCases'][number]) {
  if (cfg.aiMode !== 'permitted' || !tc.capability) return false;
  const m = tc.input.match(/^agent(?:flag|caught|opened)?:([^:]+)/);
  const t = m && cfg.work?.agents?.tasks.find((x) => x.id.toLowerCase() === m[1].trim().toLowerCase());
  // Work a colleague already handed an agent is there to review, used or not; only work they could delegate is optional
  return !!t && !t.agent && !(state.desk?.agents?.tasks?.[t.id]?.runs?.length);
}
