import React, { useEffect, useMemo, useRef, useState } from 'react';
import { MailBody } from './MailBody';
import {
  ArrowLeft,
  ArrowRight,
  Bot,
  CornerUpLeft,
  Database,
  Download,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  Forward,
  Globe,
  Inbox,
  Lock,
  Mail,
  Minus,
  Paperclip,
  PenSquare,
  ReplyAll,
  RotateCw,
  Send,
  X,
  Code2,
  Play,
} from 'lucide-react';
import { CaseFile, Question } from '../types';
import { DeskApp, DeskBlock, DeskEmail, DeskPhase, DesktopConfig, DesktopState, SentEmail, filesOf, inboxOf, landingIn, parseDesktop, repliesFor, desktopApps, hasApp, hasDirectory } from '../lib/desktop';
import { parseAddress } from '../lib/emailTasks';
import { parseCsv } from '../lib/csv';
import { SpreadsheetWindow } from './SpreadsheetWindow';
import { DatabaseWindow } from './DatabaseWindow';
import { AiPanel } from './Workspace';
import { ChatMessages } from './AiChat';
import { AppWindow } from './AppWindow';
import { CodeField } from './CodeField';
import { DeskProject, TestRun, runDeskTests } from '../lib/deskCode';
import { BarChart3, ChevronLeft, ChevronRight, GripHorizontal, BookOpen, CalendarDays, ClipboardList, Contact, FileType2, Headphones, KanbanSquare, MessagesSquare, Users, Wrench, Zap } from 'lucide-react';
import { AiSpark } from './icons';
import { PeopleApp } from './desk/PeopleApp';
import { Avatar as DeskAvatar, DeskCtx } from './desk/shared';
import { FilesApp, Folder } from './desk/FilesApp';
import { ChatApp } from './desk/ChatApp';
import { HelpdeskApp } from './desk/HelpdeskApp';
import { CrmApp } from './desk/CrmApp';
import { DocsApp } from './desk/DocsApp';
import { BiApp } from './desk/BiApp';
import { FormsApp } from './desk/FormsApp';
import { CalendarApp } from './desk/CalendarApp';
import { KbApp } from './desk/KbApp';
import { AgentsApp } from './desk/AgentsApp';
import { AutomationsApp } from './desk/AutomationsApp';
import { ApiConsoleApp } from './desk/ApiConsoleApp';
import { McpApp } from './desk/McpApp';
import { BrandSparkle, LOGO_NAME } from './Brand';
import { BoardApp } from './desk/BoardApp';
import { freeName, gridFromClipboard, gridToText } from '../lib/deskData';
import { Files, GitBranch, LayoutGrid, Check, ChevronDown, ChevronUp, Clock, Search, Square, Copy, Wifi, Volume2, BatteryMedium, Bell } from 'lucide-react';

// What's in the middle of the wallpaper: the company's logo or name on its own tests; nothing given means Corprax's
// (powered: Corprax's own mark under it, on a simulation sent to a client)
export type DeskWallpaper = { image?: string; name?: string; powered?: boolean };

/**
 * The desktop a job simulation is worked on, made to feel like an everyday work computer: a wallpaper with shortcuts
 * down the left (double-click to open), windows that stack, minimise, restore down and drag, and a taskbar along the
 * bottom with Start (a searchable app menu), the apps in the middle (Mail with its unread count, Browser, Files,
 * Spreadsheet, Database, AI) and a tray with the day's clock and notifications. Built from the question's desktop config, so every job simulation reuses it with its own emails, pages and files.
 * Everything the candidate does is kept as the answer (see src/lib/desktop.ts).
 */

const APPS: Record<DeskApp, { label: string; Icon: React.ComponentType<{ className?: string }>; tint: string }> = {
  mail: { label: 'Mail', Icon: Mail, tint: 'bg-sky-600' },
  browser: { label: 'Browser', Icon: Globe, tint: 'bg-emerald-600' },
  files: { label: 'Files', Icon: FolderOpen, tint: 'bg-amber-500' },
  sheet: { label: 'Spreadsheet', Icon: FileSpreadsheet, tint: 'bg-green-700' },
  sql: { label: 'Database', Icon: Database, tint: 'bg-indigo-600' },
  ai: { label: 'AI assistant', Icon: Bot, tint: 'bg-violet-600' },
  code: { label: 'Code', Icon: Code2, tint: 'bg-slate-900' },
  chat: { label: 'Chat', Icon: MessagesSquare, tint: 'bg-[#4a154b]' },
  helpdesk: { label: 'Help desk', Icon: Headphones, tint: 'bg-emerald-700' },
  crm: { label: 'CRM', Icon: Users, tint: 'bg-[#0176d3]' },
  docs: { label: 'Docs', Icon: FileType2, tint: 'bg-blue-700' },
  bi: { label: 'BI reports', Icon: BarChart3, tint: 'bg-yellow-500' },
  forms: { label: 'Forms', Icon: ClipboardList, tint: 'bg-violet-600' },
  calendar: { label: 'Calendar', Icon: CalendarDays, tint: 'bg-sky-700' },
  kb: { label: 'Knowledge base', Icon: BookOpen, tint: 'bg-teal-700' },
  board: { label: 'Projects', Icon: KanbanSquare, tint: 'bg-rose-500' },
  agents: { label: 'Agents', Icon: AiSpark, tint: 'bg-violet-700' },
  automations: { label: 'Automations', Icon: Zap, tint: 'bg-orange-600' },
  api: { label: 'API console', Icon: Send, tint: 'bg-[#ff6c37]' },
  mcp: { label: 'AI Tools', Icon: Wrench, tint: 'bg-teal-700' },
  people: { label: 'People', Icon: Contact, tint: 'bg-cyan-700' },
};

const REPLY_DELAY_MS = 2500;

// A custom app's look on the desktop and taskbar
const baseAppInfo = (cfg: DesktopConfig, app: string) =>
  (APPS as Record<string, (typeof APPS)[DeskApp]>)[app] ?? { label: cfg.customApps?.find((c) => c.id === app)?.label ?? app, Icon: LayoutGrid, tint: 'bg-teal-600' };

// An app whose window the page supplies, for a skills test's task: its own spreadsheet, database, code editor or app
// simulation, kept in the task's own answer, on the desktop beside Files, Mail and the rest
export interface DeskSlot {
  id: string;
  label: string;
  // A built-in app whose icon it borrows
  look?: DeskApp;
  render: (ctx: DeskCtx) => React.ReactNode;
}

// A timed day's parts, handed to the test's floating controls (TestRunner) instead of the bar along the top
export interface DeskPhaseState {
  phases: DeskPhase[];
  at: number;
  // Seconds left in the part it's at (null with no clock)
  left: number | null;
  advance: () => void;
}

// Where a results review points the desktop: an app, and in it a cell or the email sent to someone
export interface DeskFocus {
  app: string;
  cell?: string;
  mail?: boolean;
  mailTo?: string;
  n: number;
}

export const Desktop: React.FC<{ question: Question; answer: string; onChange: (answer: string) => void; company?: string; startApp?: string; slot?: DeskSlot; readOnly?: boolean; frameless?: boolean; wallpaper?: DeskWallpaper; onPhases?: (p: DeskPhaseState | null) => void; testPane?: React.ReactNode; focus?: DeskFocus | null }> = ({
  question: q,
  answer,
  onChange,
  company,
  startApp,
  slot,
  readOnly,
  frameless,
  wallpaper,
  onPhases,
  testPane,
  focus,
}) => {
  // In a test, its controls sit in a white row across the top (user, 2026-12-12)
  const testMode = !!testPane;
  // The basic apps are always there; the AI assistant only where the desktop has it
  const cfg = useMemo(() => ({ ...q.desktop!, apps: desktopApps(q.desktop!.apps, q.desktop!.apps.includes('ai'), hasDirectory(q.desktop!)) }), [q.desktop]);
  const appInfo = (c: DesktopConfig, app: string) => (slot && app === slot.id ? { ...(APPS[slot.look ?? 'code'] ?? APPS.code), label: slot.label } : baseAppInfo(c, app));
  const state = useMemo(() => parseDesktop(answer, cfg), [answer, cfg]);
  // The latest state, for replies that arrive after the candidate has done more
  const latest = useRef(state);
  latest.current = state;
  // Read only (a company looking at a candidate's finished work): everything opens, nothing changes
  const save = (change: Partial<DesktopState>) => {
    if (readOnly) return;
    // Kept at once, so several changes in a row (an automation writing to several apps) all stick
    latest.current = { ...latest.current, ...change };
    onChange(JSON.stringify(latest.current));
  };
  // The day starts in the inbox when there is one
  // In a test the desktop starts empty, with an arrow bouncing beside the app to open first, gone once it's opened
  // (user, 2026-12-12)
  const startHere = startApp ?? (cfg.apps.includes('mail') ? 'mail' : null);
  const first = testMode ? null : startHere;
  const [pointAt, setPointAt] = useState<string | null>(testMode ? startHere : null);
  const [open, setOpen] = useState<string[]>(first ? [first] : []);
  const [active, setActive] = useState<string | null>(first);
  const [toast, setToast] = useState<string | null>(null);
  const [focusFile, setFocusFile] = useState<string | null>(null);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(t);
  }, [toast]);

  // A timed day: the phase it has reached, its clock, and moving on (when its time runs out, or when the candidate is ready)
  const phases = cfg.phases ?? [];
  const phaseAt = Math.min(state.phase ?? 0, Math.max(phases.length - 1, 0));
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!phases.length) return;
    if (latest.current.phaseStartedAt == null) save({ phase: latest.current.phase ?? 0, phaseStartedAt: Date.now() });
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phases.length]);
  const advance = (from: number) => {
    const cur = latest.current;
    if (readOnly) return;
    if ((cur.phase ?? 0) !== from || from >= phases.length - 1) return;
    const next = from + 1;
    const landing = landingIn(cfg, next);
    save({ phase: next, phaseStartedAt: Date.now(), received: [...cur.received, ...landing.map((m) => `@${m.id}`).filter((k) => !cur.received.includes(k))] });
    setToast(landing.length ? `${phases[next].title}: new email from ${parseAddress(landing[0].from).name || 'a colleague'}` : `Now: ${phases[next].title}`);
  };
  // Read only, the day stays at the part the candidate reached, with no clock
  const phaseLeft = !readOnly && phases.length && state.phaseStartedAt != null ? phases[phaseAt].minutes * 60 - Math.floor((now - state.phaseStartedAt) / 1000) : null;
  useEffect(() => {
    if (phaseLeft !== null && phaseLeft <= 0) advance(phaseAt);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phaseLeft !== null && phaseLeft <= 0, phaseAt]);
  const briefing = !readOnly && phases.length > 0 && phaseAt === 0 && !phases[0].scored;
  const advanceRef = useRef(advance);
  advanceRef.current = advance;
  useEffect(() => {
    if (!onPhases) return;
    onPhases(phases.length && !readOnly ? { phases, at: phaseAt, left: phaseLeft, advance: () => advanceRef.current(latest.current.phase ?? 0) } : null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phases, phaseAt, phaseLeft, readOnly]);
  useEffect(() => () => onPhases?.(null), []);

  const inbox = inboxOf(cfg, state);
  const files = filesOf(cfg, state);
  const unread = inbox.filter((m) => !state.read.includes(m.id)).length;

  // Windows: minimised ones stay open (so nothing is lost) but hidden. Each opens windowed beside the desktop's
  // shortcuts, cascading, and can be dragged by its title bar; maximised, it fills the screen above the taskbar
  const [minimised, setMinimised] = useState<string[]>([]);
  // Which is in front: kept apart from open so bringing a window forward never moves it in the page (an app in a frame
  // would reload)
  const [stack, setStack] = useState<string[]>(first ? [first] : []);
  const [placed, setPlaced] = useState<Record<string, { x: number; y: number }>>({});
  // Every window opens filling the screen (user, 2026-12-04: windowed, a sheet showed about 10 rows); Restore down
  // puts it beside the shortcuts
  const [maxed, setMaxed] = useState<string[]>(first ? [first] : []);
  // Where a window opens: beside the shortcuts, each new one a step down and right
  const spot = (n: number) => ({ x: 96 + 24 * (n % 3), y: 10 + 20 * (n % 3) });
  const posOf = (app: string) => placed[app] ?? spot(Math.max(open.indexOf(app), 0));
  const [selected, setSelected] = useState<string | null>(null);
  const [startOpen, setStartOpen] = useState(false);
  // Where the arrow sits: over that app on the taskbar, measured from the screen's left
  const [pointX, setPointX] = useState<number | null>(null);
  useEffect(() => {
    if (!pointAt) return;
    const place = () => {
      const btn = document.querySelector<HTMLElement>(`[data-ref="taskbar-${pointAt}"]`);
      const box = screenRef.current?.getBoundingClientRect();
      if (!btn || !box) return;
      const r = btn.getBoundingClientRect();
      setPointX(r.left + r.width / 2 - box.left);
    };
    place();
    window.addEventListener('resize', place);
    const t = setTimeout(place, 300);
    return () => {
      window.removeEventListener('resize', place);
      clearTimeout(t);
    };
  }, [pointAt]);
  const launch = (app: string) => {
    if (app === pointAt) setPointAt(null);
    if (!open.includes(app)) setMaxed((prev) => (prev.includes(app) ? prev : [...prev, app]));
    setOpen((prev) => (prev.includes(app) ? prev : [...prev, app]));
    setStack((prev) => [...prev.filter((a) => a !== app), app]);
    setMinimised((prev) => prev.filter((a) => a !== app));
    setActive(app);
    setStartOpen(false);
  };
  // Results review: open the app a check is about, at the spot it checked (user, 2026-12-12)
  useEffect(() => {
    if (focus) launch(focus.app);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus?.n]);
  const topmost = (except: string, stackNow = stack, minNow = minimised) => [...stackNow].reverse().find((a) => a !== except && !minNow.includes(a)) ?? null;
  const minimise = (app: string) => {
    const next = [...minimised.filter((a) => a !== app), app];
    setMinimised(next);
    if (active === app) setActive(topmost(app, stack, next));
  };
  const close = (app: string) => {
    const next = stack.filter((a) => a !== app);
    setOpen((prev) => prev.filter((a) => a !== app));
    setStack(next);
    setMinimised((prev) => prev.filter((a) => a !== app));
    if (active === app) setActive(topmost(app, next));
  };
  const toggleMaximise = (app: string) => setMaxed((prev) => (prev.includes(app) ? prev.filter((a) => a !== app) : [...prev, app]));
  // Dragging a restored window by its title bar
  const screenRef = useRef<HTMLDivElement>(null);
  const drag = (app: string, e: React.PointerEvent) => {
    if (maxed.includes(app) || (e.target as HTMLElement).closest('button')) return;
    const from = posOf(app);
    const start = { x: e.clientX, y: e.clientY };
    const box = screenRef.current?.getBoundingClientRect();
    const move = (ev: PointerEvent) => {
      const x = Math.max(-200, Math.min((box?.width ?? 1000) - 120, from.x + ev.clientX - start.x));
      const y = Math.max(0, Math.min((box?.height ?? 600) - 40, from.y + ev.clientY - start.y));
      setPlaced((prev) => ({ ...prev, [app]: { x, y } }));
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };
  // The computer's clock: the day's start time (e.g. "Mon 09:00"), moving on in real time
  const [mountedAt] = useState(() => Date.now());
  const [tick, setTick] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setTick(Date.now()), 15000);
    return () => clearInterval(t);
  }, []);
  const dayClock = (() => {
    const m = cfg.time.match(/^(.*?)\s*(\d{1,2}):(\d{2})$/);
    if (!m) return { time: cfg.time, day: '' };
    const mins = Number(m[2]) * 60 + Number(m[3]) + Math.floor((tick - mountedAt) / 60000);
    return { time: `${String(Math.floor(mins / 60) % 24).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`, day: m[1] };
  })();
  const titleOf = (app: string) => {
    const label = appInfo(cfg, app).label;
    if (app === 'mail') return `Inbox · ${cfg.user.email}`;
    if (app === 'sheet') return `${cfg.workbookName ?? 'Book1'} · ${label}`;
    if (app === 'sql') return `${cfg.databaseName ?? 'Database'} · ${label}`;
    return label;
  };

  // A new email to someone picked in People (n: each pick opens a fresh draft)
  const [composeTo, setComposeTo] = useState<{ to: string; n: number } | null>(null);
  // Sending: the email is kept, and whoever it earns a reply from writes back a moment later
  const sendEmail = (m: Omit<SentEmail, 'at'>) => {
    const sent: SentEmail = { ...m, at: latest.current.sent.length + 1 };
    const coming = repliesFor(cfg, latest.current, sent);
    save({ sent: [...latest.current.sent, sent] });
    setToast(`Email sent to ${[...m.to, ...m.cc].join(', ')}`);
    if (coming.length)
      setTimeout(() => {
        save({ received: [...latest.current.received, ...coming.filter((c) => !latest.current.received.includes(c))] });
        const first = coming[0].split('#')[0];
        const rule = cfg.replies?.find((r) => r.id === first);
        const acked = first.startsWith('ack:') ? cfg.contacts.find((c) => parseAddress(c.email).email.toLowerCase() === first.split(':')[1])?.name : undefined;
        setToast(`New email from ${acked ?? (parseAddress((coming[0].includes('#') ? rule?.otherwise?.from : rule?.reply.from) ?? '').name || 'a colleague')}`);
      }, REPLY_DELAY_MS);
  };

  // Files: the candidate's own replace any of the same name; a renamed file leaves its old name
  const saveFile = (given: CaseFile, note?: string, renamedFrom?: string) => {
    // An export never overwrites a file the candidate was given (an attachment, a download): it takes a free name
    const own = latest.current.myFiles ?? [];
    const f = !renamedFrom && !own.some((x) => x.name === given.name) && files.some((x) => x.name === given.name) ? { ...given, name: freeName(given.name, files.map((x) => x.name)) } : given;
    const mine = own.filter((x) => x.name !== f.name && x.name !== renamedFrom);
    save({ myFiles: [...mine, f] });
    if (note !== '') setToast(note ?? `${f.name} saved to Files`);
  };
  // Where a file came from, for the Files app's folders
  const origin = (f: CaseFile): Folder =>
    (latest.current.myFiles ?? []).some((x) => x.name === f.name)
      ? 'mine'
      : (cfg.files ?? []).some((x) => x.name === f.name)
        ? 'shared'
        : latest.current.downloads.some((x) => x.name === f.name)
          ? 'downloads'
          : 'attachments';
  // A file handed to the app that opens it: Spreadsheet and Database import it, Docs opens it, Files shows it
  const [incoming, setIncoming] = useState<{ app: string; name: string; content: string; key: number } | null>(null);
  const openFile = (name: string, app?: string) => {
    const f = files.find((x) => x.name === name);
    if (!app || !hasApp(cfg, app) || !f) {
      setFocusFile(name);
      return launch('files');
    }
    if (app === 'docs') setFocusFile(name);
    setIncoming({ app, name, content: f.content, key: Date.now() });
    launch(app);
  };
  const reached = (phase?: string) => !phase || !phases.length || (latest.current.phase ?? 0) >= phases.findIndex((p) => p.id === phase);
  const ctx: DeskCtx = {
    cfg,
    state,
    files,
    saveFile,
    removeFile: (name) => (save({ myFiles: (latest.current.myFiles ?? []).filter((x) => x.name !== name) }), setToast(`${name} deleted`)),
    openFile,
    toast: setToast,
    setWork: (app, next) => save({ desk: { ...(latest.current.desk ?? {}), [app]: next } }),
    reached,
    latest: () => latest.current,
    readOnly,
    me: { name: cfg.user.name, email: cfg.user.email },
  };
  const work = cfg.work ?? {};

  const appWindow = (app: string) => {
    if (slot && app === slot.id) return slot.render(ctx);
    const custom = cfg.customApps?.find((c) => c.id === app);
    if (custom)
      return (
        <AppWindow
          value={state.appStates?.[app] ?? ''}
          onChange={(json) => save({ appStates: { ...(latest.current.appStates ?? {}), [app]: json } })}
          html={custom.html ?? ''}
          appName={custom.label}
          files={files}
          onSaveFile={(f) => saveFile(f)}
        />
      );
    switch (app) {
      case 'mail':
        return (
          <MailApp
            cfg={cfg}
            state={state}
            inbox={inbox}
            files={files}
            composeTo={composeTo}
            onComposed={() => setComposeTo(null)}
            focusSent={focus?.app === 'mail' && focus.mail ? { to: focus.mailTo, n: focus.n } : null}
            onRead={(id) => !state.read.includes(id) && save({ read: [...state.read, id] })}
            onSend={sendEmail}
            onOpenFile={(name) => (setFocusFile(name), launch('files'))}
          />
        );
      case 'people':
        return (
          <PeopleApp
            cfg={cfg}
            inbox={inbox}
            onEmail={(email) => (setComposeTo((c) => ({ to: email, n: (c?.n ?? 0) + 1 })), launch('mail'))}
            onOpenFile={(name) => (setFocusFile(name), launch('files'))}
          />
        );
      case 'browser':
        return (
          <BrowserApp
            cfg={cfg}
            onVisit={(url) => !latest.current.visited.includes(url) && save({ visited: [...latest.current.visited, url] })}
            onDownload={(f) => {
              if (!latest.current.downloads.some((d) => d.name === f.name)) save({ downloads: [...latest.current.downloads, f] });
              setToast(`${f.name} downloaded to Files`);
            }}
          />
        );
      case 'files':
        return <FilesApp ctx={ctx} focus={focusFile} origin={origin} />;
      case 'sheet':
        return (
          <SpreadsheetWindow
            value={state.workbook}
            onChange={(wb) => save({ workbook: wb })}
            fileName={cfg.workbookName ?? 'Book1.xlsx'}
            inWindow
            focusCell={focus?.app === 'sheet' && focus.cell ? { ref: focus.cell, n: focus.n } : undefined}
            files={files.filter((f) => /\.(csv|tsv|txt)$/i.test(f.name))}
            onSaveFile={saveFile}
            incoming={incoming?.app === 'sheet' ? incoming : undefined}
          />
        );
      case 'sql':
        return (
          <DatabaseWindow
            value={state.database}
            onChange={(db) => save({ database: db })}
            tables={cfg.tables ?? []}
            databaseName={cfg.databaseName ?? 'Database'}
            files={files.filter((f) => /\.(csv|tsv)$/i.test(f.name))}
            onSaveFile={saveFile}
            incoming={incoming?.app === 'sql' ? incoming : undefined}
          />
        );
      case 'chat':
        return work.chat ? <ChatApp ctx={ctx} cfg={work.chat} /> : null;
      case 'helpdesk':
        return work.helpdesk ? <HelpdeskApp ctx={ctx} cfg={work.helpdesk} /> : null;
      case 'crm':
        return work.crm ? <CrmApp ctx={ctx} cfg={work.crm} /> : null;
      case 'docs':
        return <DocsApp ctx={ctx} focus={incoming?.app === 'docs' ? incoming.name : null} />;
      case 'bi':
        return <BiApp ctx={ctx} cfg={work.bi ?? {}} />;
      case 'forms':
        return work.forms ? <FormsApp ctx={ctx} cfg={work.forms} /> : null;
      case 'calendar':
        return work.calendar ? <CalendarApp ctx={ctx} cfg={work.calendar} /> : null;
      case 'kb':
        return work.kb ? <KbApp ctx={ctx} cfg={work.kb} /> : null;
      case 'board':
        return work.board ? <BoardApp ctx={ctx} cfg={work.board} /> : null;
      case 'agents':
        return work.agents ? <AgentsApp ctx={ctx} cfg={work.agents} /> : null;
      case 'automations':
        return work.automations ? <AutomationsApp ctx={ctx} cfg={work.automations} /> : null;
      case 'api':
        return work.api ? <ApiConsoleApp ctx={ctx} cfg={work.api} /> : null;
      case 'mcp':
        return work.mcp ? <McpApp ctx={ctx} cfg={work.mcp} /> : null;
      case 'code':
        return cfg.project ? <CodeApp project={cfg.project} files={state.code ?? {}} onFiles={(code) => save({ code: { ...(latest.current.code ?? {}), ...code } })} /> : null;
      case 'ai':
        // Read only: their conversation with the assistant, without asking it anything new
        if (readOnly)
          return (
            <div className="h-full overflow-y-auto px-4 sm:px-6 py-6 bg-white select-text">
              <div className="max-w-3xl mx-auto">
                {state.ai.length ? <ChatMessages chat={state.ai} readOnly /> : <p className="text-sm text-slate-500">They didn&rsquo;t use the AI assistant.</p>}
              </div>
            </div>
          );
        return <AiPanel task={`${cfg.user.role} at ${cfg.company}. ${q.prompt}`.slice(0, 4000)} company={company ?? cfg.company} chat={state.ai} onChat={(ai) => save({ ai })} />;
    }
  };

  const visible = open.filter((a) => !minimised.includes(a));
  return (
    <div className={`h-full flex flex-col overflow-hidden select-none ${frameless ? '' : 'rounded-lg border border-slate-300 shadow-sm'}`} data-ref="desktop">
      {phases.length > 0 && !briefing && !onPhases && !readOnly && <PhaseBar phases={phases} at={phaseAt} left={phaseLeft} onNext={() => advance(phaseAt)} />}
      {/* In a test, its controls are a plain white row of their own across the top (user, 2026-12-12) */}
      {testPane && <div className="h-12 shrink-0 bg-white border-b border-slate-200 flex items-center px-2 relative z-[100]">{testPane}</div>}
      {/* The screen: a wallpaper with the computer's shortcuts, and the open windows over it */}
      <div
        ref={screenRef}
        className="relative flex-1 min-h-0 overflow-hidden"
        style={{
          background:
            'radial-gradient(ellipse at 70% 110%, rgba(56,189,248,0.55) 0, transparent 55%), radial-gradient(ellipse at 15% -10%, rgba(129,140,248,0.55) 0, transparent 50%), linear-gradient(160deg, #1e3a8a 0%, #2563eb 45%, #0ea5e9 100%)',
        }}
        onPointerDown={(e) => {
          if (e.target === e.currentTarget) {
            setSelected(null);
            setStartOpen(false);
          }
        }}
      >
        {/* A logo in the middle of the wallpaper, as on a work laptop (user, 2026-12-10): Corprax's on its own tests and
            job simulations, the company's (or its name, without a logo) on a company's own */}
        <div className="absolute inset-0 grid place-items-center pointer-events-none" aria-hidden="true">
          <div className="rounded-3xl bg-white/90 shadow-2xl ring-1 ring-white/40 px-8 py-6 sm:px-10 sm:py-8 opacity-90">
            {wallpaper?.image ? (
              <img src={wallpaper.image} alt="" referrerPolicy="no-referrer" className="block w-[min(32vw,320px)] h-[min(22vh,180px)] object-contain" />
            ) : wallpaper?.name ? (
              // The whole name, however long: smaller the longer it is, over as many lines as it needs
              <span className={`block max-w-[min(60vw,560px)] text-center text-balance [overflow-wrap:anywhere] leading-tight font-bold tracking-tight text-slate-800 ${wallpaper.name.length > 36 ? 'text-2xl sm:text-3xl' : 'text-3xl sm:text-4xl'}`}>{wallpaper.name}</span>
            ) : (
              <span className="flex items-center gap-3">
                <BrandSparkle className="w-12 h-12 sm:w-14 sm:h-14" />
                <span className="brand-word text-4xl sm:text-5xl">{LOGO_NAME}</span>
              </span>
            )}
            {wallpaper?.powered && (
              <span className="mt-5 pt-4 border-t border-slate-200 flex items-center justify-center gap-2 text-sm font-medium text-slate-600">
                Powered by
                <span className="flex items-center gap-1.5">
                  <BrandSparkle className="w-5 h-5" />
                  <span className="brand-word text-lg">{LOGO_NAME}</span>
                </span>
              </span>
            )}
          </div>
        </div>
        {briefing && <Briefing cfg={cfg} phases={phases} left={phaseLeft} onStart={() => advance(0)} />}
        {/* Shortcuts down the left, as on any desktop: click to select, double-click (or Enter) to open */}
        <div className="absolute inset-y-0 left-0 p-2 flex flex-col flex-wrap content-start gap-1" onPointerDown={(e) => e.target === e.currentTarget && setSelected(null)}>
          {cfg.apps.map((app) => {
            const { label, Icon, tint } = appInfo(cfg, app);
            return (
              <button
                key={app}
                onClick={() => setSelected(app)}
                onDoubleClick={() => launch(app)}
                onKeyDown={(e) => e.key === 'Enter' && launch(app)}
                title={`Double-click to open ${label}`}
                className={`w-[76px] py-2 flex flex-col items-center gap-1 rounded border text-white ${
                  selected === app ? 'bg-white/25 border-white/40' : 'border-transparent hover:bg-white/15'
                }`}
                data-ref={`icon-${app}`}
              >
                <span className={`relative w-10 h-10 rounded-lg ${tint} grid place-items-center shadow-md ring-1 ring-inset ring-white/25`}>
                  <Icon className="w-5 h-5" />
                  {app === 'mail' && unread > 0 && <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-[10px] font-bold grid place-items-center">{unread}</span>}
                </span>
                <span className="text-[11px] leading-tight text-center [text-shadow:0_1px_2px_rgba(0,0,0,0.7)]">{label}</span>
              </button>
            );
          })}
        </div>
        {visible.length === 0 && !briefing && !testMode && (
          <p className="absolute bottom-4 left-1/2 -translate-x-1/2 px-3 py-1.5 rounded-full bg-black/25 text-xs text-white/90 backdrop-blur-sm">
            Double-click an app on the desktop, or pick it on the taskbar. Your inbox is a good place to start.
          </p>
        )}
        {open.map((app) => {
          const info = appInfo(cfg, app);
          // Small screens have no room for windows side by side: there every window fills the screen
          const at = maxed.includes(app) || (screenRef.current?.clientWidth ?? 1000) < 700 ? null : posOf(app);
          const focused = active === app;
          return (
            <section
              key={app}
              aria-label={info.label}
              onPointerDown={() => !focused && launch(app)}
              style={{ zIndex: 10 + stack.indexOf(app), ...(at && { left: at.x, top: at.y, width: 'calc(100% - 160px)', height: 'calc(100% - 66px)' }) }}
              // Each app keeps its own light look in dark mode, like the real tools it stands in for: their fixed colours
              // (an Excel ribbon, an Outlook pane) never mix with dark mode's flipped ones (user, 2026-12-08)
              // Windows open by growing into place and minimise by shrinking down to the taskbar (user, 2026-12-12)
              className={`desk-win theme-light absolute bg-white flex flex-col overflow-hidden select-text border ${at ? 'rounded-lg shadow-2xl' : 'inset-0'} ${
                focused ? 'border-slate-400/70' : 'border-slate-300'
              } ${minimised.includes(app) ? 'desk-win-min' : ''}`}
            >
              <header
                onPointerDown={(e) => drag(app, e)}
                onDoubleClick={(e) => !(e.target as HTMLElement).closest('button') && toggleMaximise(app)}
                className={`h-8 shrink-0 flex items-center gap-2 pl-3 select-none ${focused ? 'bg-slate-100' : 'bg-slate-50 text-slate-400'} ${at ? 'cursor-move' : ''}`}
              >
                {React.createElement(info.Icon, { className: `w-3.5 h-3.5 ${focused ? 'text-slate-600' : 'text-slate-400'}` })}
                <span className={`text-xs truncate ${focused ? 'text-slate-700' : 'text-slate-500'}`}>{titleOf(app)}</span>
                <span className="ml-auto flex items-stretch h-full">
                  <button onClick={() => minimise(app)} aria-label={`Minimise ${info.label}`} title="Minimise" className="w-11 grid place-items-center hover:bg-slate-200 text-slate-600">
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <button onClick={() => toggleMaximise(app)} aria-label={at ? `Maximise ${info.label}` : `Restore ${info.label}`} title={at ? 'Maximise' : 'Restore down'} className="w-11 grid place-items-center hover:bg-slate-200 text-slate-600">
                    {at ? <Square className="w-3 h-3" /> : <Copy className="w-3 h-3 -scale-x-100" />}
                  </button>
                  <button onClick={() => close(app)} aria-label={`Close ${info.label}`} title="Close" className="w-11 grid place-items-center hover:bg-rose-600 hover:text-white text-slate-600">
                    <X className="w-4 h-4" />
                  </button>
                </span>
              </header>
              <div className="flex-1 min-h-0 overflow-hidden">{appWindow(app)}</div>
            </section>
          );
        })}
        {/* A filled white arrow bouncing over the app to open first, on the taskbar */}
        {pointAt && pointX !== null && !briefing && (
          <svg viewBox="0 0 24 24" className="open-first absolute bottom-1 z-[96] w-7 h-7 -ml-3.5 pointer-events-none drop-shadow-[0_2px_4px_rgba(0,0,0,0.45)]" style={{ left: pointX }} aria-hidden="true" data-ref="open-first">
            <path d="M9 2h6v10h5l-8 10-8-10h5z" fill="white" />
          </svg>
        )}
        {/* The Start menu: every app, and who's signed in */}
        {startOpen && <StartMenu cfg={cfg} unread={unread} onLaunch={launch} onClose={() => setStartOpen(false)} appInfo={appInfo} />}
        {/* Notifications pop up bottom right, like the computer's own */}
        {toast && (
          <div role="status" className="absolute right-3 bottom-3 z-[60] w-80 max-w-[calc(100%-1.5rem)] bg-white/95 backdrop-blur text-slate-800 rounded-lg shadow-2xl border border-slate-200 p-3 flex gap-3">
            <span className="w-8 h-8 shrink-0 rounded-md bg-sky-600 text-white grid place-items-center">
              <Mail className="w-4 h-4" />
            </span>
            <span className="min-w-0">
              <span className="block text-[11px] font-semibold text-slate-500">{cfg.company}</span>
              <span className="block text-xs">{toast}</span>
            </span>
          </div>
        )}
      </div>
      {/* The taskbar: Start, the apps in the middle (a line under the ones open), and the tray with the clock */}
      <nav aria-label="Taskbar" className="h-12 shrink-0 bg-slate-100/95 backdrop-blur border-t border-slate-300 flex items-center gap-2 px-2" data-ref="taskbar">
        {/* The apps sit in the middle, as on Windows */}
        <span className="flex-1 basis-0 min-w-0" />
        <TaskbarApps>
          <button
            onClick={() => setStartOpen((v) => !v)}
            aria-expanded={startOpen}
            aria-label="Start"
            title="Start"
            className={`w-10 h-10 grid place-items-center rounded-md ${startOpen ? 'bg-white shadow-sm' : 'hover:bg-white/80'}`}
          >
            <LayoutGrid className="w-5 h-5 text-sky-600" />
          </button>
          {[...cfg.apps, ...open.filter((a) => cfg.more?.includes(a) && !cfg.apps.includes(a))].map((app) => {
            const { label, Icon, tint } = appInfo(cfg, app);
            const isOpen = open.includes(app);
            const isActive = active === app && !minimised.includes(app);
            return (
              <button
                key={app}
                onClick={() => (isActive ? minimise(app) : launch(app))}
                aria-pressed={isActive}
                title={label}
                aria-label={label}
                data-ref={`taskbar-${app}`}
                className={`relative w-10 h-10 grid place-items-center rounded-md transition-colors ${isActive ? 'bg-white shadow-sm' : 'hover:bg-white/80'}`}
              >
                <span className={`w-7 h-7 rounded-md ${tint} text-white grid place-items-center`}>
                  <Icon className="w-4 h-4" />
                </span>
                {app === 'mail' && unread > 0 && (
                  <span className="absolute top-0.5 right-0.5 min-w-[15px] h-[15px] px-1 rounded-full bg-rose-500 text-white text-[9px] font-bold grid place-items-center">{unread}</span>
                )}
                {isOpen && <span className={`absolute bottom-0.5 left-1/2 -translate-x-1/2 h-[3px] rounded-full ${isActive ? 'w-4 bg-sky-600' : 'w-1.5 bg-slate-400'}`} />}
              </button>
            );
          })}
        </TaskbarApps>
        <span className="flex-1 basis-0 min-w-max flex items-center justify-end gap-1 text-slate-700">
          <span className={`hidden sm:flex items-center gap-2 h-9 px-2 rounded-md hover:bg-white/80`} aria-hidden="true">
            <ChevronUp className="w-3.5 h-3.5" />
            <Wifi className="w-4 h-4" />
            <Volume2 className="w-4 h-4" />
            <BatteryMedium className="w-4 h-4" />
          </span>
          <span className="h-9 px-2 rounded-md hover:bg-white/80 text-right text-[11px] leading-tight flex flex-col justify-center" title={cfg.user.name}>
            <span className="font-medium tabular-nums">{dayClock.time}</span>
            <span className="text-slate-500">{dayClock.day}</span>
          </span>
          <button onClick={() => launch('mail')} disabled={!cfg.apps.includes('mail')} aria-label={`Notifications${unread ? `: ${unread} unread emails` : ''}`} className="relative w-9 h-9 grid place-items-center rounded-md hover:bg-white/80 disabled:hover:bg-transparent">
            <Bell className="w-4 h-4" />
            {unread > 0 && <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-rose-500" />}
          </button>
        </span>
      </nav>
    </div>
  );
};

// The taskbar's middle (Start, search and the apps): when there are more than fit, < and > scroll through them
const TaskbarApps: React.FC<{ children: React.ReactNode; left?: boolean }> = ({ children, left }) => {
  const ref = useRef<HTMLSpanElement>(null);
  const [edge, setEdge] = useState({ left: false, right: false });
  const check = () => {
    const el = ref.current;
    if (!el) return;
    const left = el.scrollLeft > 1;
    const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 1;
    // The same object when nothing changed: a new one each time redrew the taskbar without end
    setEdge((prev) => (prev.left === left && prev.right === right ? prev : { left, right }));
  };
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    check();
    const ro = new ResizeObserver(check);
    ro.observe(el);
    Array.from(el.children).forEach((c) => ro.observe(c));
    return () => ro.disconnect();
  });
  const scroll = (dir: number) => ref.current?.scrollBy({ left: dir * Math.max(120, (ref.current?.clientWidth ?? 200) * 0.7), behavior: 'smooth' });
  const arrow = 'w-6 h-10 shrink-0 grid place-items-center rounded-md text-slate-500 hover:bg-white/80';
  return (
    <span className={`min-w-0 flex items-center shrink ${left ? 'flex-1' : 'max-w-[60%]'}`}>
      {edge.left && (
        <button onClick={() => scroll(-1)} className={arrow} aria-label="Earlier apps" title="Earlier apps">
          <ChevronLeft className="w-4 h-4" />
        </button>
      )}
      <span ref={ref} onScroll={check} className="min-w-0 flex items-center gap-1 overflow-x-auto [&>*]:shrink-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {children}
      </span>
      {edge.right && (
        <button onClick={() => scroll(1)} className={arrow} aria-label="More apps" title="More apps">
          <ChevronRight className="w-4 h-4" />
        </button>
      )}
    </span>
  );
};

// The Start menu: the computer's apps (searchable), and the person signed in
const StartMenu: React.FC<{ cfg: DesktopConfig; unread: number; onLaunch: (app: string) => void; onClose: () => void; appInfo: typeof baseAppInfo }> = ({ cfg, unread, onLaunch, onClose, appInfo }) => {
  const [q, setQ] = useState('');
  const apps = [...cfg.apps, ...(cfg.more ?? []).filter((a) => !cfg.apps.includes(a))].filter((a) => appInfo(cfg, a).label.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <div className="absolute bottom-2 left-1/2 -translate-x-1/2 z-[70] w-[min(560px,calc(100%-1rem))] bg-white/95 backdrop-blur-xl rounded-xl shadow-2xl border border-slate-200 select-text" role="dialog" aria-label="Start">
      <div className="p-5 space-y-4">
        <label className="flex items-center gap-2 h-9 px-3 rounded-full bg-slate-100 border border-slate-200 focus-within:border-sky-500">
          <Search className="w-4 h-4 text-slate-400" />
          <input
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') onClose();
              if (e.key === 'Enter' && apps[0]) onLaunch(apps[0]);
            }}
            placeholder="Search for apps"
            className="flex-1 bg-transparent text-sm outline-none"
          />
        </label>
        <div>
          <div className="text-xs font-semibold text-slate-700 mb-2">Pinned</div>
          <div className="grid grid-cols-4 sm:grid-cols-6 gap-1">
            {apps.map((app) => {
              const { label, Icon, tint } = appInfo(cfg, app);
              return (
                <button key={app} onClick={() => onLaunch(app)} className="py-2.5 rounded-md hover:bg-slate-100 flex flex-col items-center gap-1.5">
                  <span className={`relative w-9 h-9 rounded-lg ${tint} text-white grid place-items-center`}>
                    <Icon className="w-5 h-5" />
                    {app === 'mail' && unread > 0 && <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-rose-500 text-[9px] font-bold grid place-items-center">{unread}</span>}
                  </span>
                  <span className="text-[11px] text-slate-700 text-center leading-tight">{label}</span>
                </button>
              );
            })}
            {apps.length === 0 && <p className="col-span-full text-xs text-slate-500 py-3">No apps match.</p>}
          </div>
        </div>
      </div>
      <div className="px-5 py-3 border-t border-slate-200 bg-slate-50/80 rounded-b-xl flex items-center gap-2.5">
        <span className="w-8 h-8 rounded-full bg-sky-600 text-white grid place-items-center text-xs font-bold">{cfg.user.name[0]}</span>
        <span className="min-w-0">
          <span className="block text-xs font-semibold text-slate-800 truncate">{cfg.user.name}</span>
          <span className="block text-[11px] text-slate-500 truncate">
            {cfg.user.role} · {cfg.company}
          </span>
        </span>
      </div>
    </div>
  );
};

// ---------- The day's phases ----------

const clock = (secs: number | null) => (secs === null ? '' : `${Math.floor(Math.max(secs, 0) / 60)}:${String(Math.max(secs, 0) % 60).padStart(2, '0')}`);

// The briefing, over the desktop: who you are, where, for whom, with which tools, and how the day runs. Not marked
const Briefing: React.FC<{ cfg: DesktopConfig; phases: DeskPhase[]; left: number | null; onStart: () => void }> = ({ cfg, phases, left, onStart }) => (
  <div className="absolute inset-0 z-[80] bg-slate-900/70 backdrop-blur-sm grid place-items-center p-4 overflow-y-auto select-text" data-ref="briefing">
    <div className="w-full max-w-xl bg-white rounded-xl shadow-2xl p-6 space-y-4">
      <div className="flex items-center gap-2">
        <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-600">{phases[0].title} · not marked</span>
        <span className="ml-auto flex items-center gap-1 text-xs font-semibold text-slate-500 tabular-nums">
          <Clock className="w-3.5 h-3.5" />
          {clock(left)}
        </span>
      </div>
      <h2 className="text-lg font-bold text-slate-900">
        {cfg.user.role} at {cfg.company}
      </h2>
      <p className="text-sm leading-relaxed text-slate-700 whitespace-pre-line">{phases[0].brief}</p>
      <ol className="grid gap-1.5 text-xs">
        {phases.slice(1).map((p, i) => (
          <li key={p.id} className="flex items-center gap-2 rounded-md bg-slate-50 px-3 py-2">
            <span className="w-5 h-5 grid place-items-center rounded-full bg-indigo-100 text-indigo-700 font-bold text-[10px]">{i + 2}</span>
            <span className="font-semibold text-slate-800">{p.title}</span>
            <span className="ml-auto text-slate-500">{p.minutes} min</span>
          </li>
        ))}
      </ol>
      <p className="text-xs text-slate-500">New work lands as each part starts. Everything stays open, so you can finish earlier tasks later. Each part moves on by itself when its time is up.</p>
      <button onClick={onStart} className="w-full h-10 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold flex items-center justify-center gap-2" data-ref="briefing-start">
        Start the day
        <ArrowRight className="w-4 h-4" />
      </button>
    </div>
  </div>
);

// Along the top of the desktop: the day's parts, the one running with its clock, and what it asks for
const PhaseBar: React.FC<{ phases: DeskPhase[]; at: number; left: number | null; onNext: () => void }> = ({ phases, at, left, onNext }) => {
  const [shown, setShown] = useState(true);
  // The part being looked at: any part reached so far, back and forth (user, 2026-12-07). The clock stays with the part
  // the day is at, and every part's work stays open in the apps
  const [view, setView] = useState(at);
  useEffect(() => {
    setShown(true);
    setView(at);
  }, [at]);
  const look = (i: number) => {
    setView(Math.max(0, Math.min(at, i)));
    setShown(true);
  };
  // The part's brief card opens in the middle of the screen and can be dragged anywhere over the desktop; it stays where it was put for the next part
  const [off, setOff] = useState({ x: 0, y: 0 });
  const drag = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest('button')) return;
    e.preventDefault();
    const start = { x: e.clientX - off.x, y: e.clientY - off.y };
    const move = (ev: PointerEvent) =>
      setOff({ x: Math.max(-(window.innerWidth / 2 - 100), Math.min(window.innerWidth / 2 - 100, ev.clientX - start.x)), y: Math.max(-(window.innerHeight / 2 - 60), Math.min(window.innerHeight / 2 - 60, ev.clientY - start.y)) });
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };
  const cur = phases[view] ?? phases[at];
  const last = at === phases.length - 1;
  const over = left !== null && left <= 0;
  return (
    <div className="relative z-[72] shrink-0 bg-white border-b border-slate-200 select-text" data-ref="phase-bar">
      <div className="flex items-center gap-1.5 px-2 py-1 overflow-x-auto">
        {phases.map((p, i) => {
          // Back on an earlier part: that one is selected, and the running part dims until they go back to it
          const back = shown && view < at;
          const sel = back && i === view;
          return (
            <button
              key={p.id}
              onClick={() => look(i)}
              disabled={i > at}
              aria-current={i === at ? 'step' : undefined}
              aria-pressed={shown && i === view}
              title={i > at ? 'Not reached yet' : i === at ? 'The part you’re on' : 'Go back to this part (its work is still open)'}
              className={`shrink-0 flex items-center gap-1.5 h-6 px-2.5 rounded-full text-[11px] font-semibold transition-colors disabled:cursor-default ${
                sel
                  ? 'bg-emerald-700 text-white ring-2 ring-offset-1 ring-indigo-500'
                  : i === at
                  ? back
                    ? 'bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200 hover:bg-indigo-100'
                    : 'bg-indigo-600 text-white hover:bg-indigo-500'
                  : i < at
                  ? 'bg-emerald-700 text-white hover:bg-emerald-800'
                  : 'bg-slate-100 text-slate-500'
              }`}
            >
              {i < at ? <Check className="w-3 h-3" strokeWidth={3} /> : <span>{i + 1}</span>}
              <span className={i === at || sel ? '' : 'hidden lg:inline'}>{p.title}</span>
              <span className="opacity-70">{p.minutes}m</span>
            </button>
          );
        })}
        {shown && view < at && (
          <button onClick={() => look(at)} className="shrink-0 h-6 px-2.5 rounded-full text-[11px] font-semibold text-indigo-700 hover:bg-indigo-50 flex items-center gap-1" data-ref="phase-back">
            Back to {phases[at].title}
            <ArrowRight className="w-3 h-3" />
          </button>
        )}
        <span className={`ml-auto shrink-0 flex items-center gap-1 text-xs font-bold tabular-nums ${over ? 'text-rose-600' : left !== null && left <= 60 ? 'text-amber-600' : 'text-slate-700'}`} title="Time left in this part">
          <Clock className="w-3.5 h-3.5" />
          {clock(left)}
        </span>
        {!last && (
          <button onClick={onNext} className="btn-shine shrink-0 h-7 px-3 rounded-md text-white text-[11px] font-semibold flex items-center gap-1" data-ref="phase-next">
            Next
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        )}
        <button onClick={() => (shown ? setShown(false) : look(at))} aria-expanded={shown} aria-label={shown ? 'Hide the brief' : 'Show the brief'} className={`shrink-0 h-7 px-3 flex items-center gap-1.5 rounded-md text-[11px] font-bold shadow-sm ring-1 bg-gradient-to-r from-violet-600 to-blue-600 text-white ring-violet-700 hover:from-violet-500 hover:to-blue-500 ${shown ? 'ring-2 ring-offset-1 ring-violet-400' : ''}`} data-ref="brief-toggle">
          <FileText className="w-3.5 h-3.5" />
          Brief
          {shown ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </button>
      </div>
      {shown && (
        <div
          className="fixed left-1/2 top-1/2 z-[95] w-[min(580px,calc(100vw-1rem))] flex flex-col max-h-[50vh] rounded-xl bg-white shadow-2xl ring-2 ring-violet-400 border-l-4 border-violet-500 overflow-hidden"
          style={{ transform: `translate(calc(-50% + ${off.x}px), calc(-50% + ${off.y}px))` }}
          data-ref="phase-brief"
        >
          {/* Its title bar: drag to move, × to close (Brief opens it again) */}
          <div onPointerDown={drag} className="shrink-0 h-9 pl-3.5 pr-1 flex items-center gap-2 bg-white border-b border-violet-200 cursor-move select-none touch-none">
            <GripHorizontal className="w-3.5 h-3.5 text-violet-400" />
            <FileText className="w-4 h-4 text-blue-600" />
            <span className="flex-1 truncate text-[12.5px] font-bold text-slate-900">
              <span className="mr-1.5 text-[10px] font-bold uppercase tracking-wider text-violet-700">Brief</span>
              {view + 1}. {cur.title}
              {view < at && <span className="ml-2 font-normal text-emerald-700">Earlier part · its work is still open</span>}
            </span>
            {/* Back and forth through the parts reached so far */}
            <button onClick={() => look(view - 1)} disabled={view === 0} aria-label="Previous part" title="Previous part" className="w-6 h-6 grid place-items-center rounded hover:bg-slate-200 text-slate-500 disabled:opacity-30 disabled:hover:bg-transparent">
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <button onClick={() => look(view + 1)} disabled={view >= at} aria-label="Next part" title={view >= at ? 'This is the part you’re on' : 'Next part'} className="w-6 h-6 grid place-items-center rounded hover:bg-slate-200 text-slate-500 disabled:opacity-30 disabled:hover:bg-transparent">
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
            <button onClick={() => setShown(false)} aria-label="Close the brief" title="Close (Brief opens it again)" className="w-6 h-6 grid place-items-center rounded hover:bg-violet-100 text-slate-500">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <p className="overflow-y-auto px-4 py-3 text-[13.5px] leading-relaxed text-slate-800 whitespace-pre-line select-text">
            {view === at && last && over ? 'Time’s up for this part. Use the few minutes left to check your work, then submit.' : cur.brief}
          </p>
        </div>
      )}
    </div>
  );
};

// ---------- Mail ----------

const MailApp: React.FC<{
  cfg: DesktopConfig;
  state: DesktopState;
  inbox: (DeskEmail & { reply?: boolean })[];
  files: CaseFile[];
  onRead: (id: string) => void;
  onSend: (m: Omit<SentEmail, 'at'>) => void;
  onOpenFile: (name: string) => void;
  // Someone picked in People: a new email to them, opened once
  composeTo?: { to: string; n: number } | null;
  onComposed?: () => void;
  // Results review: open the last email sent to this address (or the last sent at all)
  focusSent?: { to?: string; n: number } | null;
}> = ({ cfg, state, inbox, files, onRead, onSend, onOpenFile, composeTo, onComposed, focusSent }) => {
  const [folder, setFolder] = useState<'inbox' | 'sent'>('inbox');
  const [openId, setOpenId] = useState<string | null>(null);
  // A sent email open to read, by its place in state.sent
  const [sentAt, setSentAt] = useState<number | null>(null);
  useEffect(() => {
    if (!focusSent) return;
    const want = focusSent.to?.toLowerCase();
    const idx = state.sent.map((m, i) => (!want || [...m.to, ...(m.cc ?? [])].some((a) => a.toLowerCase().includes(want)) ? i : -1)).filter((i) => i >= 0).at(-1);
    setFolder('sent');
    setOpenId(null);
    setDraft(null);
    setSentAt(idx ?? null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusSent?.n]);
  const sentOpen = folder === 'sent' && sentAt !== null ? state.sent[sentAt] : undefined;
  const [draft, setDraft] = useState<{ to: string; cc: string; subject: string; body: string; attachments: string[] } | null>(null);
  useEffect(() => {
    if (!composeTo) return;
    setDraft({ to: composeTo.to, cc: '', subject: '', body: '', attachments: [] });
    onComposed?.();
  }, [composeTo?.n]);
  const newest = [...inbox].reverse();
  const current = inbox.find((m) => m.id === openId);
  const sentList = [...state.sent].reverse();
  const nameOf = (addr: string) => parseAddress(addr).name || parseAddress(addr).email;

  const startReply = (m: DeskEmail, all: boolean) => {
    const from = parseAddress(m.from).email;
    const others = all ? [...m.to, ...(m.cc ?? [])].map((a) => parseAddress(a).email).filter((e) => e && e.toLowerCase() !== cfg.user.email.toLowerCase() && e !== from) : [];
    setDraft({ to: from, cc: others.join(', '), subject: /^re:/i.test(m.subject) ? m.subject : `Re: ${m.subject}`, body: `\n\n---\nOn ${m.date}, ${nameOf(m.from)} wrote:\n${m.body}`, attachments: [] });
  };
  const forward = (m: DeskEmail) => setDraft({ to: '', cc: '', subject: `Fw: ${m.subject}`, body: `\n\n---\nForwarded from ${nameOf(m.from)}:\n${m.body}`, attachments: (m.attachments ?? []).map((a) => a.name) });

  return (
    <div className="h-full flex flex-col text-sm text-[#242424]" data-ref="mail">
      {/* The mail app's top bar and ribbon */}
      <div className="h-11 shrink-0 bg-[#0f6cbd] text-white flex items-center px-3 gap-3">
        <span className="text-[15px] font-semibold">Mail</span>
        <div className="mx-auto w-full max-w-md h-8 rounded bg-white/90 text-[#616161] text-xs flex items-center gap-2 px-2.5">
          <Search className="w-3.5 h-3.5 text-[#0f6cbd]" />
          Search
        </div>
        <span className="w-8 h-8 rounded-full bg-white/20 grid place-items-center text-[11px] font-semibold">{cfg.user.name.split(/\s+/).map((w) => w[0]).slice(0, 2).join('')}</span>
      </div>
      <div className="h-12 shrink-0 bg-[#f5f5f5] border-b border-[#e0e0e0] flex items-center gap-2 px-3">
        <button onClick={() => setDraft({ to: '', cc: '', subject: '', body: '', attachments: [] })} className="h-8 px-3 rounded bg-[#0f6cbd] hover:bg-[#115ea3] text-white text-xs font-semibold flex items-center gap-1.5" data-ref="mail-new">
          <PenSquare className="w-4 h-4" />
          New mail
        </button>
        {current && !draft && (
          <>
            <span className="w-px h-6 bg-[#e0e0e0]" />
            <button onClick={() => startReply(current, false)} className="h-8 px-2 rounded hover:bg-black/5 text-xs flex items-center gap-1.5"><CornerUpLeft className="w-4 h-4 text-[#0f6cbd]" />Reply</button>
            <button onClick={() => startReply(current, true)} className="h-8 px-2 rounded hover:bg-black/5 text-xs flex items-center gap-1.5"><ReplyAll className="w-4 h-4 text-[#0f6cbd]" />Reply all</button>
            <button onClick={() => forward(current)} className="h-8 px-2 rounded hover:bg-black/5 text-xs flex items-center gap-1.5"><Forward className="w-4 h-4 text-[#0f6cbd]" />Forward</button>
          </>
        )}
      </div>
      <div className="flex-1 min-h-0 flex">
      <aside className="w-48 shrink-0 border-r border-[#e0e0e0] bg-[#f5f5f5] p-2 space-y-0.5">
        <div className="px-2.5 pb-1 text-[11px] font-semibold text-[#616161]">Folders</div>
        {(['inbox', 'sent'] as const).map((f) => (
          <button key={f} onClick={() => (setFolder(f), setOpenId(null), setSentAt(null))} className={`w-full h-8 px-2.5 rounded flex items-center gap-2 text-xs ${folder === f ? 'bg-[#ebf3fc] text-[#242424] font-semibold' : 'text-[#424242] hover:bg-black/5'}`}>
            {f === 'inbox' ? <Inbox className="w-4 h-4" /> : <Send className="w-4 h-4" />}
            {f === 'inbox' ? 'Inbox' : 'Sent'}
            <span className="ml-auto tabular-nums text-[#0f6cbd] font-semibold">{f === 'inbox' ? inbox.filter((m) => !state.read.includes(m.id)).length || '' : state.sent.length || ''}</span>
          </button>
        ))}
      </aside>
      <div className="w-80 shrink-0 border-r border-[#e0e0e0] overflow-y-auto bg-white">
        <div className="h-10 px-3 flex items-end gap-4 border-b border-[#e0e0e0] text-xs">
          <span className="pb-2 font-semibold border-b-2 border-[#0f6cbd]">Focused</span>
          <span className="pb-2 text-[#616161]">Other</span>
        </div>
        {folder === 'inbox'
          ? newest.map((m) => {
              const unread = !state.read.includes(m.id);
              return (
                <button key={m.id} onClick={() => (setOpenId(m.id), onRead(m.id), setDraft(null))} className={`relative w-full text-left pl-4 pr-3 py-2.5 border-b border-[#f0f0f0] ${openId === m.id ? 'bg-[#ebf3fc]' : 'hover:bg-[#f5f5f5]'}`}>
                  {(unread || openId === m.id) && <span className={`absolute left-0 top-0 bottom-0 w-[3px] ${openId === m.id ? 'bg-[#0f6cbd]' : 'bg-[#0f6cbd]/70'}`} />}
                  <div className="flex items-center gap-1.5">
                                        <span className={`truncate ${unread ? 'font-semibold text-slate-900' : 'text-slate-700'}`}>{nameOf(m.from)}</span>
                    {m.attachments?.length ? <Paperclip className="w-3.5 h-3.5 ml-auto text-slate-400 shrink-0" /> : null}
                    <span className={`text-[11px] text-slate-500 shrink-0 ${m.attachments?.length ? 'ml-1' : 'ml-auto'}`}>{m.date}</span>
                  </div>
                  <div className={`truncate text-xs ${unread ? 'font-semibold text-[#0f6cbd]' : 'text-[#424242]'}`}>{m.subject}</div>
                  <div className="truncate text-xs text-slate-400">{m.body.replace(/\s+/g, ' ')}</div>
                </button>
              );
            })
          : sentList.length === 0
            ? <p className="p-4 text-xs text-slate-500">Nothing sent yet.</p>
            : sentList.map((m, i) => {
                const at = state.sent.length - 1 - i;
                return (
                  <button key={i} onClick={() => (setSentAt(at), setDraft(null))} className={`w-full text-left px-3 py-2.5 border-b border-slate-100 ${sentAt === at ? 'bg-[#ebf3fc]' : 'hover:bg-[#f5f5f5]'}`}>
                    <div className="truncate text-slate-700">To: {m.to.join(', ')}</div>
                    <div className="truncate text-xs text-slate-800 font-medium">{m.subject || '(no subject)'}</div>
                    <div className="truncate text-xs text-slate-400">{m.attachments.length ? `📎 ${m.attachments.join(', ')} · ` : ''}{m.body.split('\n')[0]}</div>
                  </button>
                );
              })}
      </div>
      <div className="flex-1 min-w-0 overflow-y-auto">
        {draft ? (
          <Composer cfg={cfg} files={files} draft={draft} onDraft={setDraft} onCancel={() => setDraft(null)} onSend={(m) => (onSend(m), setDraft(null))} />
        ) : sentOpen ? (
          <article className="p-6 space-y-4" data-ref="mail-sent-open">
            <h2 className="text-[20px] font-semibold text-[#242424]">{sentOpen.subject || '(no subject)'}</h2>
            <div className="text-xs text-[#616161] space-y-0.5">
              <div>
                <span className="text-[14px] font-semibold text-[#242424]">{cfg.user.name}</span> &lt;{cfg.user.email}&gt;
              </div>
              <div>To: {sentOpen.to.join(', ')}{sentOpen.cc?.length ? ` · Cc: ${sentOpen.cc.join(', ')}` : ''}</div>
            </div>
            <div className="border-t border-slate-100 pt-4"><MailBody text={sentOpen.body} /></div>
            {sentOpen.attachments.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-2">
                {sentOpen.attachments.map((a) => (
                  <span key={a} className="h-9 px-3 rounded-lg border border-slate-200 bg-slate-50 text-xs flex items-center gap-2">
                    <FileText className="w-4 h-4 text-slate-500" />
                    {a}
                  </span>
                ))}
              </div>
            )}
          </article>
        ) : current ? (
          <article className="p-6 space-y-4">
            <h2 className="text-[20px] font-semibold text-[#242424]">{current.subject}</h2>
            <div className="flex gap-3 text-xs text-[#616161]">
              <DeskAvatar name={nameOf(current.from)} size={40} />
              <div className="space-y-0.5 min-w-0">
                <div>
                  <span className="text-[14px] font-semibold text-[#242424]">{nameOf(current.from)}</span> &lt;{parseAddress(current.from).email}&gt;
                </div>
                <div>To: {current.to.join(', ')}{current.cc?.length ? ` · Cc: ${current.cc.join(', ')}` : ''}</div>
                <div>{current.date}</div>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <button onClick={() => startReply(current, false)} className="h-8 px-3 rounded-md border border-slate-200 hover:bg-slate-50 text-xs flex items-center gap-1.5" data-ref="mail-reply"><CornerUpLeft className="w-3.5 h-3.5" />Reply</button>
              <button onClick={() => startReply(current, true)} className="h-8 px-3 rounded-md border border-slate-200 hover:bg-slate-50 text-xs flex items-center gap-1.5"><ReplyAll className="w-3.5 h-3.5" />Reply all</button>
              <button onClick={() => forward(current)} className="h-8 px-3 rounded-md border border-slate-200 hover:bg-slate-50 text-xs flex items-center gap-1.5"><Forward className="w-3.5 h-3.5" />Forward</button>
            </div>
            <div className="border-t border-slate-100 pt-4"><MailBody text={current.body} /></div>
            {current.attachments?.length ? (
              <div className="flex flex-wrap gap-2 pt-2">
                {current.attachments.map((a) => (
                  <button key={a.name} onClick={() => onOpenFile(a.name)} className="h-9 px-3 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs flex items-center gap-2" title="Saved to Files. Open it there, or import it in the spreadsheet">
                    <FileText className="w-4 h-4 text-slate-500" />
                    {a.name}
                    <span className="text-slate-400">· in Files</span>
                  </button>
                ))}
              </div>
            ) : null}
          </article>
        ) : (
          <div className="h-full grid place-items-center text-xs text-slate-400">Select an item to read</div>
        )}
      </div>
      </div>
    </div>
  );
};

const Composer: React.FC<{
  cfg: DesktopConfig;
  files: CaseFile[];
  draft: { to: string; cc: string; subject: string; body: string; attachments: string[] };
  onDraft: (d: { to: string; cc: string; subject: string; body: string; attachments: string[] }) => void;
  onCancel: () => void;
  onSend: (m: Omit<SentEmail, 'at'>) => void;
}> = ({ cfg, files, draft, onDraft, onCancel, onSend }) => {
  const [error, setError] = useState('');
  const workbook = hasApp(cfg, 'sheet') ? cfg.workbookName ?? 'Book1.xlsx' : null;
  const attachable = [...(workbook ? [workbook] : []), ...files.map((f) => f.name)];
  const list = (s: string) =>
    s
      .split(/[,;]/)
      .map((x) => x.trim())
      .filter(Boolean)
      .map((x) => parseAddress(x).email || x);
  const send = () => {
    const to = list(draft.to);
    if (!to.length) return setError('Add who it’s to.');
    const bad = [...to, ...list(draft.cc)].filter((e) => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e));
    if (bad.length) return setError(`Check the address: ${bad.join(', ')}`);
    if (!draft.body.trim()) return setError('Write something before sending.');
    onSend({ to, cc: list(draft.cc), subject: draft.subject.trim(), body: draft.body, attachments: draft.attachments });
  };
  const field = 'w-full h-9 px-3 border border-slate-200 rounded-md text-sm focus:outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20';
  return (
    <div className="p-5 space-y-2.5" data-ref="mail-composer">
      <datalist id="desk-contacts">
        {cfg.contacts.map((c) => (
          <option key={c.email} value={c.email}>
            {c.name} · {c.role}
          </option>
        ))}
      </datalist>
      <label className="flex items-center gap-2">
        <span className="w-14 text-xs text-slate-500">To</span>
        <input list="desk-contacts" value={draft.to} onChange={(e) => onDraft({ ...draft, to: e.target.value })} className={field} placeholder="name@company.com" data-ref="mail-to" />
      </label>
      <label className="flex items-center gap-2">
        <span className="w-14 text-xs text-slate-500">Cc</span>
        <input list="desk-contacts" value={draft.cc} onChange={(e) => onDraft({ ...draft, cc: e.target.value })} className={field} />
      </label>
      <label className="flex items-center gap-2">
        <span className="w-14 text-xs text-slate-500">Subject</span>
        <input value={draft.subject} onChange={(e) => onDraft({ ...draft, subject: e.target.value })} className={field} data-ref="mail-subject" />
      </label>
      <details className="text-xs">
        <summary className="cursor-pointer text-slate-600 py-1">Address book ({cfg.contacts.length})</summary>
        <ul className="mt-1 grid sm:grid-cols-2 gap-1">
          {cfg.contacts.map((c) => (
            <li key={c.email}>
              <button onClick={() => onDraft({ ...draft, to: draft.to.trim() ? `${draft.to.replace(/[,;\s]+$/, '')}, ${c.email}` : c.email })} className="w-full text-left px-2 py-1 rounded hover:bg-slate-100">
                <span className="font-medium text-slate-800">{c.name}</span> <span className="text-slate-500">· {c.role}</span>
                <span className="block text-slate-400">{c.email}</span>
              </button>
            </li>
          ))}
        </ul>
      </details>
      <textarea
        value={draft.body}
        onChange={(e) => onDraft({ ...draft, body: e.target.value })}
        onPaste={(e) => {
          // A table copied from Spreadsheet, a report or a page comes in lined up in columns
          const html = e.clipboardData.getData('text/html');
          const text = e.clipboardData.getData('text/plain');
          const g = (text.includes('\t') || /<table/i.test(html)) && gridFromClipboard(text, html);
          if (!g) return;
          e.preventDefault();
          const el = e.currentTarget;
          const at = el.selectionStart ?? draft.body.length;
          onDraft({ ...draft, body: `${draft.body.slice(0, at)}${gridToText(g)}\n${draft.body.slice(el.selectionEnd ?? at)}` });
        }}
        rows={12} className="w-full px-3 py-2 border border-slate-200 rounded-md text-sm leading-relaxed focus:outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20" data-ref="mail-body" />
      <div className="flex flex-wrap items-center gap-2">
        <label className="h-8 pl-2 pr-1 rounded-md border border-slate-200 flex items-center gap-1.5 text-xs text-slate-600">
          <Paperclip className="w-3.5 h-3.5" />
          <select value="" onChange={(e) => e.target.value && !draft.attachments.includes(e.target.value) && onDraft({ ...draft, attachments: [...draft.attachments, e.target.value] })} className="bg-transparent outline-none text-xs" aria-label="Attach a file" data-ref="mail-attach">
            <option value="">Attach a file…</option>
            {attachable.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
        {draft.attachments.map((a) => (
          <span key={a} className="h-8 pl-2.5 pr-1 rounded-md bg-slate-100 text-xs flex items-center gap-1">
            📎 {a}
            <button onClick={() => onDraft({ ...draft, attachments: draft.attachments.filter((x) => x !== a) })} aria-label={`Remove ${a}`} className="w-6 h-6 grid place-items-center rounded hover:bg-slate-200">
              <X className="w-3.5 h-3.5" />
            </button>
          </span>
        ))}
        <span className="ml-auto flex gap-2">
          <button onClick={onCancel} className="h-9 px-4 rounded-md border border-slate-200 text-xs font-semibold hover:bg-slate-50">Discard</button>
          <button onClick={send} className="h-9 px-4 rounded-md bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold flex items-center gap-1.5" data-ref="mail-send">
            <Send className="w-3.5 h-3.5" />
            Send
          </button>
        </span>
      </div>
      {error && <p className="text-xs text-rose-600">{error}</p>}
    </div>
  );
};

// ---------- Browser ----------

const BrowserApp: React.FC<{ cfg: DesktopConfig; onVisit: (url: string) => void; onDownload: (f: CaseFile) => void }> = ({ cfg, onVisit, onDownload }) => {
  const pages = cfg.pages ?? [];
  const [history, setHistory] = useState<string[]>([cfg.homepage ?? pages[0]?.url ?? 'about:blank']);
  const [at, setAt] = useState(0);
  const url = history[at];
  const [address, setAddress] = useState(url);
  const norm = (u: string) => u.trim().replace(/^https?:\/\//i, '').replace(/\/+$/, '').toLowerCase();
  const page = pages.find((p) => norm(p.url) === norm(url));
  useEffect(() => {
    setAddress(url);
    if (page) onVisit(page.url);
  }, [url]);
  const go = (u: string) => {
    const next = [...history.slice(0, at + 1), u];
    setHistory(next);
    setAt(next.length - 1);
  };
  const block = (b: DeskBlock, i: number) => {
    switch (b.kind) {
      case 'h1':
        return <h1 key={i} className="text-2xl font-bold text-slate-900">{b.text}</h1>;
      case 'h2':
        return <h2 key={i} className="text-lg font-semibold text-slate-900 pt-2">{b.text}</h2>;
      case 'p':
        return <p key={i} className="text-sm leading-relaxed text-slate-700 whitespace-pre-wrap">{b.text}</p>;
      case 'note':
        return <p key={i} className="text-sm leading-relaxed text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 whitespace-pre-wrap">{b.text}</p>;
      case 'link':
        return (
          <p key={i}>
            <button onClick={() => go(b.url)} className="text-sm text-sky-700 hover:underline font-medium">{b.text}</button>
          </p>
        );
      case 'download':
        return (
          <p key={i}>
            <button onClick={() => onDownload(b.file)} className="h-9 px-3 rounded-lg border border-slate-200 hover:bg-slate-50 text-sm font-medium text-slate-800 inline-flex items-center gap-2">
              <Download className="w-4 h-4 text-emerald-700" />
              {b.text}
            </button>
          </p>
        );
      case 'table':
        return (
          <div key={i} className="overflow-x-auto border border-slate-200 rounded-lg">
            {b.caption && <div className="px-3 py-2 text-xs font-semibold text-slate-600 bg-slate-50 border-b border-slate-200">{b.caption}</div>}
            <table className="min-w-full text-[13px] select-text">
              <thead className="bg-slate-50">
                <tr>{b.columns.map((c) => <th key={c} className="px-3 py-1.5 text-left font-semibold text-slate-600 border-b border-slate-200">{c}</th>)}</tr>
              </thead>
              <tbody>
                {b.rows.map((r, k) => (
                  <tr key={k} className="border-b border-slate-100 last:border-0">
                    {r.map((c, j) => <td key={j} className={`px-3 py-1.5 ${typeof c === 'number' ? 'text-right tabular-nums' : ''}`}>{c}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
    }
  };
  return (
    <div className="h-full flex flex-col" data-ref="browser">
      {/* The tab strip */}
      <div className="h-9 shrink-0 bg-[#dee1e6] flex items-end px-2 gap-1">
        <div className="relative h-8 w-56 px-3 rounded-t-lg bg-white flex items-center gap-2 text-xs text-[#202124]">
          <span className="w-4 h-4 rounded-sm bg-[#5f6368] text-white grid place-items-center text-[9px] font-bold shrink-0">{(page?.site ?? '?')[0]}</span>
          <span className="truncate">{page?.site ?? url}</span>
          <span className="ml-auto text-[#5f6368]" aria-hidden="true">×</span>
        </div>
        <span className="h-8 w-8 grid place-items-center text-[#5f6368] text-lg" aria-hidden="true">+</span>
      </div>
      <div className="h-10 shrink-0 flex items-center gap-1 px-2 bg-white border-b border-[#dadce0]">
        <button onClick={() => setAt((a) => Math.max(0, a - 1))} disabled={at === 0} aria-label="Back" className="w-8 h-8 grid place-items-center rounded-full hover:bg-slate-200 disabled:opacity-30"><ArrowLeft className="w-4 h-4" /></button>
        <button onClick={() => setAt((a) => Math.min(history.length - 1, a + 1))} disabled={at >= history.length - 1} aria-label="Forward" className="w-8 h-8 grid place-items-center rounded-full hover:bg-slate-200 disabled:opacity-30"><ArrowRight className="w-4 h-4" /></button>
        <button onClick={() => go(url)} aria-label="Reload" className="w-8 h-8 grid place-items-center rounded-full hover:bg-slate-200"><RotateCw className="w-4 h-4" /></button>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (address.trim()) go(address.trim());
          }}
          className="flex-1 flex items-center gap-2 h-8 px-3 rounded-full bg-[#f1f3f4] border-2 border-transparent focus-within:bg-white focus-within:border-[#1a73e8]"
        >
          <Lock className="w-3.5 h-3.5 text-[#5f6368]" />
          <input value={address} onChange={(e) => setAddress(e.target.value)} className="flex-1 min-w-0 text-sm outline-none bg-transparent" aria-label="Address" data-ref="browser-address" />
        </form>
      </div>
      <div className="flex-1 min-h-0 overflow-y-auto bg-white">
        {page ? (
          <>
            <div className="px-6 py-2.5 border-b border-slate-200 bg-slate-900 text-white text-sm font-semibold">{page.site}</div>
            <div className="px-6 py-5 max-w-4xl space-y-3">{page.blocks.map(block)}</div>
          </>
        ) : (
          <div className="h-full grid place-items-center text-center px-6">
            <div>
              <p className="text-lg font-semibold text-slate-800">This site can’t be reached</p>
              <p className="text-sm text-slate-500 mt-1">Check the address for a typo: {url}</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

// ---------- Code ----------

const CodeApp: React.FC<{ project: DeskProject; files: Record<string, string>; onFiles: (files: Record<string, string>) => void }> = ({ project, files, onFiles }) => {
  const [open, setOpen] = useState(project.files[0]?.name ?? '');
  const [run, setRun] = useState<TestRun | null>(null);
  const [busy, setBusy] = useState(false);
  const file = project.files.find((f) => f.name === open);
  const text = (name: string) => files[name] ?? project.files.find((f) => f.name === name)?.content ?? '';
  const runTests = async () => {
    setBusy(true);
    try {
      setRun(await runDeskTests(project, Object.fromEntries(project.files.map((f) => [f.name, text(f.name)])), 'mine'));
    } finally {
      setBusy(false);
    }
  };
  const passed = run?.results.filter((r) => r.pass).length ?? 0;
  return (
    <div className="h-full flex flex-col text-sm bg-[#1e1e1e] text-[#cccccc]" data-ref="code">
      <div className="flex-1 min-h-0 flex">
      {/* Activity bar */}
      <nav className="w-12 shrink-0 bg-[#333333] flex flex-col items-center pt-2 gap-1 text-[#858585]" aria-hidden="true">
        <span className="w-12 h-11 grid place-items-center text-white border-l-2 border-white"><Files className="w-6 h-6" strokeWidth={1.5} /></span>
        <span className="w-12 h-11 grid place-items-center"><Search className="w-6 h-6" strokeWidth={1.5} /></span>
        <span className="w-12 h-11 grid place-items-center"><GitBranch className="w-6 h-6" strokeWidth={1.5} /></span>
      </nav>
      <aside className="w-52 shrink-0 bg-[#252526] flex flex-col">
        <div className="px-5 h-9 flex items-center text-[11px] tracking-wide text-[#bbbbbb]">EXPLORER</div>
        <div className="px-2 h-6 flex items-center gap-1 text-[11px] font-bold uppercase text-[#cccccc]">
          <ChevronDown className="w-3.5 h-3.5" />
          {project.name}
        </div>
        {project.files.map((f) => (
          <button key={f.name} onClick={() => setOpen(f.name)} className={`text-left pl-6 pr-3 h-6 text-[13px] flex items-center gap-1.5 ${open === f.name ? 'bg-[#37373d] text-white outline outline-1 outline-[#007fd4] -outline-offset-1' : 'hover:bg-[#2a2d2e]'}`}>
            <span className="text-[10px] font-bold text-[#e8c34b] w-4 shrink-0">{/\.ts$/.test(f.name) ? 'TS' : /\.json$/.test(f.name) ? '{}' : 'JS'}</span>
            <span className={`truncate ${files[f.name] !== undefined && files[f.name] !== f.content ? 'text-[#e2c08d]' : ''}`}>{f.name}</span>
            {files[f.name] !== undefined && files[f.name] !== f.content && <span className="ml-auto text-[10px] text-[#e2c08d]" title="Changed">M</span>}
          </button>
        ))}
      </aside>
      <div className="flex-1 min-w-0 flex flex-col">
        <div className="h-9 shrink-0 flex items-stretch bg-[#252526] text-[13px]">
          <span className="px-3 flex items-center gap-2 bg-[#1e1e1e] text-white border-t border-[#007acc]">
            {open}
            {file?.readonly && <span className="text-[10px] text-[#858585]">read only</span>}
          </span>
          <button onClick={runTests} disabled={busy} title={`Run tests (${project.testFile})`} className="ml-auto mr-2 my-1 px-2.5 rounded hover:bg-white/10 disabled:opacity-50 text-[#89d185] text-xs flex items-center gap-1.5" data-ref="code-run">
            <Play className="w-4 h-4" />
            {busy ? 'Running…' : 'Run tests'}
          </button>
        </div>
        <div className="flex-1 min-h-0 overflow-auto">
          {file && (
            <CodeField
              key={open}
              value={text(open)}
              onChange={(v) => !file.readonly && onFiles({ [open]: v })}
              language="JavaScript"
              ariaLabel={open}
              className="h-full"
            />
          )}
        </div>
        <div className="h-44 shrink-0 border-t border-[#414141] bg-[#1e1e1e] flex flex-col">
        <div className="h-8 shrink-0 px-4 flex items-end gap-5 text-[11px] text-[#969696]">
          <span>PROBLEMS</span>
          <span>OUTPUT</span>
          <span className="pb-1 text-[#e7e7e7] border-b border-[#e7e7e7]">TERMINAL</span>
        </div>
        <div className="flex-1 overflow-y-auto px-4 py-1 font-mono text-[12px]" data-ref="code-results" aria-live="polite">
          {!run ? (
            <span className="text-[#858585]">$ Press Run tests to run {project.testFile} against your code.</span>
          ) : (
            <>
              <div className={passed === run.results.length && !run.error ? 'text-emerald-400' : 'text-amber-300'}>
                {passed} of {run.results.length} tests passed{run.error ? ` · ${run.error}` : ''}
              </div>
              {run.results.map((r, i) => (
                <div key={i} className={r.pass ? 'text-emerald-300' : 'text-rose-300'}>
                  {r.pass ? '✓' : '✗'} {r.name}
                  {r.error ? <span className="text-slate-400"> · {r.error}</span> : null}
                </div>
              ))}
            </>
          )}
        </div>
        </div>
      </div>
      </div>
      {/* Status bar */}
      <div className="h-6 shrink-0 bg-[#007acc] text-white text-[11px] flex items-center gap-4 px-3">
        <span className="inline-flex items-center gap-1"><GitBranch className="w-3 h-3" />main</span>
        <span>{run ? `${passed}/${run.results.length} tests passed` : 'Ready'}</span>
        <span className="ml-auto">UTF-8</span>
        <span>JavaScript</span>
      </div>
    </div>
  );
};
