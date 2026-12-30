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
import { AiWorkspaceApp } from './desk/AiWorkspaceApp';
import { AiFile, aiFile, workbookText } from '../lib/aiFiles';
import { AgentsApp } from './desk/AgentsApp';
import { AutomationsApp } from './desk/AutomationsApp';
import { ApiConsoleApp } from './desk/ApiConsoleApp';
import { McpApp } from './desk/McpApp';
import { BrandSparkle, LOGO_NAME } from './Brand';
import { AppIcon, BinIcon, FileIcon } from './desk/AppIcon';
import { ContextMenu, EDGES, NotificationPanel, RecycleBin, SnapMenu, SnapPreview, SnapSide, TitleBarSlot, Wallpaper } from './desk/DeskChrome';
import { BoardApp } from './desk/BoardApp';
import { freeName, gridFromClipboard, gridToText } from '../lib/deskData';
import { copyOfWindow } from './desk/windowCopy';
import { ConnectionCard } from './desk/Connectivity';
import { parseDatabaseWork } from '../lib/databaseWork';
import { Save, Files, GitBranch, LayoutGrid, Check, ChevronDown, ChevronUp, Clock, Search, Square, Copy, Wifi, Volume2, BatteryMedium, Bell } from 'lucide-react';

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
  aiworkspace: { label: 'AI workspace', Icon: AiSpark, tint: 'bg-indigo-700' },
  people: { label: 'People', Icon: Contact, tint: 'bg-cyan-700' },
};

const REPLY_DELAY_MS = 2500;

// A custom app's look on the desktop and taskbar
export const baseAppInfo = (cfg: DesktopConfig, app: string) =>
  (APPS as Record<string, (typeof APPS)[DeskApp]>)[app] ?? { label: cfg.customApps?.find((c) => c.id === app)?.label ?? app, Icon: LayoutGrid, tint: 'bg-teal-600' };

// An app whose window the page supplies, for a skills test's task: its own spreadsheet, database, code editor or app
// simulation, kept in the task's own answer, on the desktop beside Files, Mail and the rest
export interface DeskSlot {
  id: string;
  label: string;
  // A built-in app whose icon it borrows
  look?: DeskApp;
  // Its work as a file, for the title bar's Save and Email; without one, a copy of what its window shows
  copy?: () => CaseFile;
  // Its work as an AI reads it, when that isn't the copy (a workbook's sheets)
  read?: () => AiFile;
  render: (ctx: DeskCtx) => React.ReactNode;
}

// A timed day's parts, handed to the test's floating controls (TestRunner) instead of the bar along the top
export interface DeskPhaseState {
  phases: DeskPhase[];
  at: number;
  // Seconds left in the part it's at (null with no clock, as in the last part)
  left: number | null;
  advance: () => void;
}

// Where a results review points the desktop: an app, and in it a cell or the email sent to someone
export interface DeskFocus {
  app: string;
  cell?: string;
  mail?: boolean;
  mailTo?: string;
  // A file, shown in Files
  file?: string;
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
  // In a test the desktop starts empty, with a triangle bouncing over the app to open first, gone once it's opened
  // (user, 2026-12-12). Emails waiting come first, whatever app the task is in (user, 2026-12-30)
  const startHere = startApp ?? (cfg.apps.includes('mail') ? 'mail' : null);
  const first = testMode ? null : startHere;
  const [pointing, setPointing] = useState(testMode);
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
  // Read only, the day stays at the part the candidate reached, with no clock. The last part has none either: nothing
  // lands after it, so it runs until they submit or the whole test's time is up (user, 2026-12-29)
  const phaseLeft = !readOnly && phaseAt < phases.length - 1 && state.phaseStartedAt != null ? phases[phaseAt].minutes * 60 - Math.floor((now - state.phaseStartedAt) / 1000) : null;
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
  const pointAt = !pointing ? null : unread > 0 ? 'mail' : startHere;

  // Windows: minimised ones stay open (so nothing is lost) but hidden. Each opens windowed beside the desktop's
  // shortcuts, cascading, and can be dragged by its title bar; maximised, it fills the screen above the taskbar
  const [minimised, setMinimised] = useState<string[]>([]);
  // Which is in front: kept apart from open so bringing a window forward never moves it in the page (an app in a frame
  // would reload)
  const [stack, setStack] = useState<string[]>(first ? [first] : []);
  const [placed, setPlaced] = useState<Record<string, { x: number; y: number; w?: number; h?: number }>>({});
  // Every window opens filling the screen (user, 2026-12-04: windowed, a sheet showed about 10 rows); Restore down
  // puts it beside the shortcuts
  const [maxed, setMaxed] = useState<string[]>(first ? [first] : []);
  // Snapped to half the screen, so two apps can be used side by side
  const [snapped, setSnapped] = useState<Record<string, 'left' | 'right'>>({});
  const [snapTo, setSnapTo] = useState<SnapSide | null>(null);
  // A window being moved or resized: a sheet over the apps keeps the pointer (an app in a frame would swallow it)
  const [moving, setMoving] = useState(false);
  // Each window's title bar, where its app can put its own buttons (InTitleBar)
  const [slots, setSlots] = useState<Record<string, HTMLElement>>({});
  const [panel, setPanel] = useState(false);
  const [menuAt, setMenuAt] = useState<{ x: number; y: number } | null>(null);
  const [bigIcons, setBigIcons] = useState(false);
  const [bin, setBin] = useState<CaseFile[]>([]);
  const [binOpen, setBinOpen] = useState(false);
  // An email picked in the notifications, opened in Mail
  const [openMail, setOpenMail] = useState<{ id: string; n: number } | null>(null);
  // Where a window opens: beside the shortcuts, each new one a step down and right
  const spot = (n: number) => ({ x: 96 + 24 * (n % 3), y: 10 + 20 * (n % 3) });
  const posOf = (app: string): { x: number; y: number; w?: number; h?: number } => placed[app] ?? spot(Math.max(open.indexOf(app), 0));
  const [selected, setSelected] = useState<string | null>(null);
  const [startOpen, setStartOpen] = useState(false);
  // Where the triangle sits: over that app on the taskbar, measured from the screen's left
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
    if (app === pointAt) setPointing(false);
    if (!open.includes(app)) setMaxed((prev) => (prev.includes(app) ? prev : [...prev, app]));
    setOpen((prev) => (prev.includes(app) ? prev : [...prev, app]));
    setStack((prev) => [...prev.filter((a) => a !== app), app]);
    setMinimised((prev) => prev.filter((a) => a !== app));
    setActive(app);
    setStartOpen(false);
  };
  // Results review: open the app a check is about, at the spot it checked (user, 2026-12-12)
  useEffect(() => {
    if (focus?.file) setFocusFile(focus.file);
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
  const toggleMaximise = (app: string) => {
    setSnapped(({ [app]: _, ...rest }) => rest);
    setMaxed((prev) => (prev.includes(app) && !snapped[app] ? prev.filter((a) => a !== app) : [...prev.filter((a) => a !== app), app]));
  };
  const snap = (app: string, side: SnapSide) => {
    if (side === 'full') {
      setSnapped(({ [app]: _, ...rest }) => rest);
      setMaxed((prev) => [...prev.filter((a) => a !== app), app]);
    } else {
      setMaxed((prev) => prev.filter((a) => a !== app));
      setSnapped((prev) => ({ ...prev, [app]: side }));
    }
  };
  const screenRef = useRef<HTMLDivElement>(null);
  const track = (onMove: (ev: PointerEvent) => void, onEnd?: () => void) => {
    const up = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      setMoving(false);
      onEnd?.();
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  };
  // Dragging a window by its title bar: a full or snapped one comes away at its own size, and letting go at the top or
  // a side fills the screen or half of it
  const drag = (app: string, e: React.PointerEvent) => {
    const box = screenRef.current?.getBoundingClientRect();
    if (e.button !== 0 || !box || box.width < 700 || (e.target as HTMLElement).closest('button')) return;
    const was = posOf(app);
    const width = was.w ?? box.width - 160;
    const docked = maxed.includes(app) || !!snapped[app];
    const from = docked ? { x: Math.max(0, e.clientX - box.left - width / 2), y: 0 } : was;
    const start = { x: e.clientX, y: e.clientY };
    let moved = false;
    let side: SnapSide | null = null;
    track(
      (ev) => {
        if (!moved && Math.abs(ev.clientX - start.x) + Math.abs(ev.clientY - start.y) < 6) return;
        if (!moved) {
          moved = true;
          setMoving(true);
          setMaxed((prev) => prev.filter((a) => a !== app));
          setSnapped(({ [app]: _, ...rest }) => rest);
        }
        const x = Math.max(-200, Math.min(box.width - 120, from.x + ev.clientX - start.x));
        const y = Math.max(0, Math.min(box.height - 40, from.y + ev.clientY - start.y));
        setPlaced((prev) => ({ ...prev, [app]: { ...was, x, y } }));
        side = ev.clientX - box.left < 14 ? 'left' : box.right - ev.clientX < 14 ? 'right' : ev.clientY - box.top < 6 ? 'full' : null;
        setSnapTo(side);
      },
      () => {
        setSnapTo(null);
        if (side) snap(app, side);
      }
    );
  };
  // Pulling a window's edge or corner
  const stretch = (app: string, edge: string, e: React.PointerEvent) => {
    const box = screenRef.current?.getBoundingClientRect();
    if (!box) return;
    e.preventDefault();
    e.stopPropagation();
    const at = posOf(app);
    const from = { x: at.x, y: at.y, w: at.w ?? box.width - 160, h: at.h ?? box.height - 66 };
    const start = { x: e.clientX, y: e.clientY };
    setMoving(true);
    track((ev) => {
      const dx = ev.clientX - start.x;
      const dy = ev.clientY - start.y;
      const next = { ...from };
      if (edge.includes('e')) next.w = Math.max(420, from.w + dx);
      if (edge.includes('s')) next.h = Math.max(260, from.h + dy);
      if (edge.includes('w')) (next.w = Math.max(420, from.w - dx)), (next.x = from.x + from.w - next.w);
      if (edge.includes('n')) (next.h = Math.max(260, Math.min(from.y + from.h, from.h - dy))), (next.y = from.y + from.h - next.h);
      setPlaced((prev) => ({ ...prev, [app]: next }));
    });
  };
  const showDesktop = () => {
    const all = open.every((a) => minimised.includes(a));
    setMinimised(all ? [] : [...open]);
    setActive(all ? stack[stack.length - 1] ?? null : null);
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
    if (slot && app === slot.id) return q.contextData && slot.look && ['sheet', 'sql'].includes(slot.look) ? `${q.contextData} - ${label}` : label;
    if (app === 'mail') return `Inbox - ${cfg.user.email} - ${label}`;
    if (app === 'sheet') return `${cfg.workbookName ?? 'Book1'} - ${label}`;
    if (app === 'sql') return `${cfg.databaseName ?? 'Database'} - ${label}`;
    return label;
  };

  // A new email to someone picked in People (n: each pick opens a fresh draft)
  const [composeTo, setComposeTo] = useState<{ to: string; n: number; attach?: string } | null>(null);
  const emailFile = (name: string) => (setComposeTo((c) => ({ to: '', n: (c?.n ?? 0) + 1, attach: name })), launch('mail'));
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
  const aiFiles = () => {
    const own = slot?.read?.() ?? (slot?.copy && aiFile(slot.copy()));
    const all: AiFile[] = [
      ...(hasApp(cfg, 'sheet') && slot?.look !== 'sheet' ? [{ name: cfg.workbookName ?? 'Book1.xlsx', text: workbookText(state.workbook) }] : []),
      ...(own ? [own] : []),
      ...files.map(aiFile),
      ...(cfg.project && hasApp(cfg, 'code') ? cfg.project.files.map((f) => ({ name: f.name, text: state.code?.[f.name] ?? f.content })) : []),
    ];
    return all.filter((f, i) => all.findIndex((x) => x.name === f.name) === i);
  };
  const ctx: DeskCtx = {
    cfg,
    state,
    files,
    aiFiles,
    saveFile,
    removeFile: (name) => {
      const gone = (latest.current.myFiles ?? []).find((x) => x.name === name);
      save({ myFiles: (latest.current.myFiles ?? []).filter((x) => x.name !== name) });
      if (gone && !readOnly) setBin((prev) => [...prev.filter((x) => x.name !== name), gone]);
      setToast(`${name} moved to the Recycle Bin`);
    },
    openFile,
    emailFile,
    toast: setToast,
    setWork: (app, next) => save({ desk: { ...(latest.current.desk ?? {}), [app]: next } }),
    reached,
    latest: () => latest.current,
    readOnly,
    me: { name: cfg.user.name, email: cfg.user.email },
  };
  const work = cfg.work ?? {};

  // Save and Email on every window's title bar, so work in any app can go to Files, an email or a chat. Mail and Files
  // have no work of their own to send, and BI and Docs have their own buttons for it
  const canCopy = (app: string) => !readOnly && !['mail', 'files', 'bi', 'docs', 'people', 'ai', 'aiworkspace'].includes(app) && !(slot && app === slot.id && q.scene3d);
  const workbookFile = cfg.workbookName ?? 'Book1.xlsx';
  const copyApp = async (app: string, email: boolean, el: HTMLElement) => {
    // The workbook saves as it goes, and is always there to attach
    if (app === 'sheet') return email ? emailFile(workbookFile) : setToast(`${workbookFile} is saved. Attach it from Mail`);
    try {
      const label = appInfo(cfg, app).label;
      const f =
        slot && app === slot.id && slot.copy
          ? slot.copy()
          : app === 'sql'
            ? { name: 'queries.sql', content: parseDatabaseWork(latest.current.database).script }
            : app === 'code' && cfg.project
              ? { name: 'code.txt', content: cfg.project.files.filter((x) => latest.current.code?.[x.name] !== undefined && latest.current.code[x.name] !== x.content).map((x) => `===== ${x.name} =====\n${latest.current.code[x.name]}`).join('\n\n') || '(no changes yet)' }
              : await copyOfWindow(el, label);
      // An earlier copy is replaced; a file they were given never is
      const own = (latest.current.myFiles ?? []).some((x) => x.name === f.name);
      const name = own || !files.some((x) => x.name === f.name) ? f.name : freeName(f.name, files.map((x) => x.name));
      saveFile({ ...f, name }, email ? '' : `${name} saved to Files. Attach it from Mail`);
      if (email) emailFile(name);
    } catch {
      setToast('That couldn’t be saved. Try again in a moment');
    }
  };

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
          inWindow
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
            openMail={openMail}
            onRead={(id) => !state.read.includes(id) && save({ read: [...state.read, id] })}
            onUnread={(id) => save({ read: state.read.filter((x) => x !== id) })}
            onApp={launch}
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
            onEmail={hasApp(cfg, 'mail') && !readOnly ? () => emailFile(workbookFile) : undefined}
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
            inWindow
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
      case 'aiworkspace':
        return <AiWorkspaceApp ctx={ctx} />;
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
        return <AiPanel files={aiFiles} company={company ?? cfg.company} chat={state.ai} onChat={(ai) => save({ ai })} />;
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
        style={{ background: '#14397a' }}
        onPointerDown={(e) => {
          if (e.target === e.currentTarget) {
            setSelected(null);
            setStartOpen(false);
          }
        }}
        onContextMenu={(e) => {
          if ((e.target as HTMLElement).closest('section, [role="dialog"], button, input')) return;
          e.preventDefault();
          const box = e.currentTarget.getBoundingClientRect();
          setMenuAt({ x: Math.min(e.clientX - box.left, box.width - 232), y: Math.max(0, Math.min(e.clientY - box.top, box.height - 200)) });
        }}
      >
        <Wallpaper />
        {/* A logo in the middle of the wallpaper, as on a work laptop (user, 2026-12-10): Corprax's on its own tests and
            job simulations, the company's (or its name, without a logo) on a company's own */}
        <div className="absolute inset-0 grid place-items-center pointer-events-none" aria-hidden="true">
          <div className="grid justify-items-center text-white [text-shadow:0_2px_14px_rgba(3,11,36,.55)]">
            {wallpaper?.image ? (
              // Any logo reads on white, whatever its colours
              <span className="rounded-2xl bg-white/95 shadow-2xl px-7 py-5">
                <img src={wallpaper.image} alt="" referrerPolicy="no-referrer" className="block w-[min(26vw,240px)] h-[min(16vh,120px)] object-contain" />
              </span>
            ) : wallpaper?.name ? (
              // The whole name, however long: smaller the longer it is, over as many lines as it needs
              <span className={`block max-w-[min(60vw,560px)] text-center text-balance [overflow-wrap:anywhere] leading-tight font-semibold tracking-tight ${wallpaper.name.length > 36 ? 'text-2xl sm:text-3xl' : 'text-3xl sm:text-4xl'}`}>{wallpaper.name}</span>
            ) : (
              <span className="flex items-center gap-3">
                <span className="w-14 h-14 rounded-2xl bg-white/95 shadow-xl grid place-items-center">
                  <BrandSparkle className="w-9 h-9" />
                </span>
                <span className="text-4xl sm:text-5xl font-semibold tracking-tight">{LOGO_NAME}</span>
              </span>
            )}
            {wallpaper?.powered && (
              <span className="mt-5 flex items-center justify-center gap-2 text-sm font-medium">
                Powered by
                <span className="flex items-center gap-1.5 rounded-lg bg-white/95 px-2 py-1 [text-shadow:none]">
                  <BrandSparkle className="w-4 h-4" />
                  <span className="brand-word text-base">{LOGO_NAME}</span>
                </span>
              </span>
            )}
          </div>
        </div>
        {/* Part of the home screen, so every window opens over it */}
        {!readOnly && <ConnectionCard />}
        {briefing && <Briefing cfg={cfg} phases={phases} left={phaseLeft} onStart={() => advance(0)} />}
        {/* Shortcuts down the left, as on any desktop: click to select, double-click (or Enter) to open */}
        <div className="absolute inset-y-0 left-0 p-2 flex flex-col flex-wrap content-start gap-1" onPointerDown={(e) => e.target === e.currentTarget && setSelected(null)}>
          {(
            [
              ...cfg.apps.map((app) => {
                const { label, Icon, tint } = appInfo(cfg, app);
                return { key: app, label, open: () => launch(app), badge: app === 'mail' ? unread : 0, art: (size: number) => <AppIcon app={slot && app === slot.id ? slot.look ?? app : app} Icon={Icon} tint={tint} size={size} /> };
              }),
              // The computer's files sit on the desktop too: the ones they were given and the ones they save
              ...files
                .filter((f) => ['mine', 'shared'].includes(origin(f)))
                .slice(0, 8)
                .map((f) => ({ key: `file:${f.name}`, label: f.name, open: () => openFile(f.name), badge: 0, art: (size: number) => <FileIcon name={f.name} size={size} /> })),
              ...(readOnly ? [] : [{ key: 'bin', label: 'Recycle Bin', open: () => setBinOpen(true), badge: 0, art: (size: number) => <BinIcon full={bin.length > 0} size={size} /> }]),
            ] as { key: string; label: string; open: () => void; badge: number; art: (size: number) => React.ReactNode }[]
          ).map((it) => (
            <button
              key={it.key}
              onClick={() => setSelected(it.key)}
              onDoubleClick={it.open}
              onKeyDown={(e) => e.key === 'Enter' && it.open()}
              title={`Double-click to open ${it.label}`}
              className={`${bigIcons ? 'w-[96px]' : 'w-[88px]'} py-1.5 px-1 flex flex-col items-center gap-1 rounded border text-white ${
                selected === it.key ? 'bg-white/25 border-white/40' : 'border-transparent hover:bg-white/15'
              }`}
              data-ref={`icon-${it.key}`}
            >
              <span className="relative">
                {it.art(bigIcons ? 60 : 42)}
                {it.badge > 0 && <span className="absolute -top-1 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-[10px] font-bold grid place-items-center">{it.badge}</span>}
              </span>
              <span className="w-full text-[11.5px] leading-tight text-center line-clamp-2 [overflow-wrap:anywhere] [text-shadow:0_1px_2px_rgba(0,0,0,0.9),0_0_4px_rgba(0,0,0,0.5)]">{it.label}</span>
            </button>
          ))}
        </div>
        {binOpen && (
          <RecycleBin
            files={bin}
            onClose={() => setBinOpen(false)}
            onRestore={(f) => {
              saveFile(f, `${f.name} restored to Files`);
              setBin((prev) => prev.filter((x) => x !== f));
            }}
          />
        )}
        {visible.length === 0 && !briefing && !testMode && (
          <p className="absolute bottom-4 left-1/2 -translate-x-1/2 px-3 py-1.5 rounded-full bg-black/25 text-xs text-white/90 backdrop-blur-sm">
            Double-click an app on the desktop, or pick it on the taskbar. Your inbox is a good place to start.
          </p>
        )}
        {open.map((app) => {
          const info = appInfo(cfg, app);
          // Small screens have no room for windows side by side: there every window fills the screen
          const small = (screenRef.current?.clientWidth ?? 1000) < 700;
          const half = small ? undefined : snapped[app];
          const at = maxed.includes(app) || small || half ? null : posOf(app);
          const focused = active === app;
          return (
            <section
              key={app}
              aria-label={info.label}
              onPointerDown={() => !focused && launch(app)}
              style={{ zIndex: 10 + stack.indexOf(app), ...(at && { left: at.x, top: at.y, width: at.w ?? 'calc(100% - 160px)', height: at.h ?? 'calc(100% - 66px)' }), ...(half && { top: 0, bottom: 0, width: '50%', [half]: 0 }) }}
              // Each app keeps its own light look in dark mode, like the real tools it stands in for: their fixed colours
              // (an Excel ribbon, an Outlook pane) never mix with dark mode's flipped ones (user, 2026-12-08)
              // Windows open by growing into place and minimise by shrinking down to the taskbar (user, 2026-12-12)
              className={`desk-win theme-light absolute bg-white flex flex-col overflow-hidden select-text ${at ? 'rounded-lg border shadow-[0_22px_60px_rgba(2,8,30,.5)]' : half ? 'border' : 'inset-0'} ${
                focused ? 'border-slate-400/70' : 'border-slate-300'
              } ${minimised.includes(app) ? 'desk-win-min' : ''}`}
            >
              <header
                onPointerDown={(e) => drag(app, e)}
                onDoubleClick={(e) => !(e.target as HTMLElement).closest('button') && toggleMaximise(app)}
                className={`h-8 shrink-0 flex items-center gap-2 pl-2.5 select-none ${focused ? 'bg-[#eef2f8]' : 'bg-[#f3f3f3]'}`}
              >
                <AppIcon app={slot && app === slot.id ? slot.look ?? app : app} Icon={info.Icon} tint={info.tint} size={17} />
                <span className={`text-xs truncate ${focused ? 'text-[#1b1b1b]' : 'text-[#8a8a8a]'}`}>{titleOf(app)}</span>
                <span className="ml-auto flex items-stretch h-full">
                  <span ref={(el) => void (el && slots[app] !== el && setSlots((prev) => ({ ...prev, [app]: el })))} className="flex items-center gap-1 pr-2" />
                  {canCopy(app) &&
                    [
                      { label: 'Save', title: 'Save a copy to Files', Icon: Save, email: false },
                      ...(hasApp(cfg, 'mail') ? [{ label: 'Email', title: 'Attach a copy to an email', Icon: Mail, email: true }] : []),
                    ].map(({ label, title, Icon, email }) => (
                      <button key={label} onClick={(e) => copyApp(app, email, e.currentTarget.closest('section')!.querySelector<HTMLElement>('[data-window-body]')!)} title={title} aria-label={`${title}: ${info.label}`} className="self-center h-6 px-2 rounded hover:bg-black/10 flex items-center gap-1 text-[11px] text-[#424242]" data-ref={`window-${label.toLowerCase()}`}>
                        <Icon className="w-3 h-3" />
                        {!small && label}
                      </button>
                    ))}
                  <button onClick={() => minimise(app)} aria-label={`Minimise ${info.label}`} title="Minimise" className="w-11 grid place-items-center hover:bg-black/10 text-[#1b1b1b]">
                    <Minus className="w-3.5 h-3.5" strokeWidth={1.5} />
                  </button>
                  <span className="group/snap relative flex">
                    <button onClick={() => toggleMaximise(app)} aria-label={at || half ? `Maximise ${info.label}` : `Restore ${info.label}`} title={at || half ? 'Maximise' : 'Restore down'} className="w-11 grid place-items-center hover:bg-black/10 text-[#1b1b1b]">
                      {at || half ? <Square className="w-3 h-3" strokeWidth={1.5} /> : <Copy className="w-3 h-3 -scale-x-100" strokeWidth={1.5} />}
                    </button>
                    {!small && <SnapMenu onSnap={(side) => snap(app, side)} />}
                  </span>
                  <button onClick={() => close(app)} aria-label={`Close ${info.label}`} title="Close" className="w-11 grid place-items-center hover:bg-[#c42b1c] hover:text-white text-[#1b1b1b]">
                    <X className="w-4 h-4" strokeWidth={1.5} />
                  </button>
                </span>
              </header>
              <div className="flex-1 min-h-0 overflow-hidden" data-window-body>
                <TitleBarSlot.Provider value={slots[app] ?? null}>{appWindow(app)}</TitleBarSlot.Provider>
              </div>
              {at && EDGES.map(({ edge, className }) => <span key={edge} onPointerDown={(e) => stretch(app, edge, e)} className={`absolute z-30 touch-none ${className}`} aria-hidden="true" />)}
            </section>
          );
        })}
        {snapTo && <SnapPreview side={snapTo} />}
        {moving && <div className="absolute inset-0 z-[58]" />}
        {menuAt && (
          <ContextMenu
            x={menuAt.x}
            y={menuAt.y}
            onClose={() => setMenuAt(null)}
            items={[
              { label: 'Large icons', onPick: () => setBigIcons(true), ticked: bigIcons },
              { label: 'Medium icons', onPick: () => setBigIcons(false), ticked: !bigIcons },
              { label: 'Open Files', onPick: () => launch('files'), line: true },
              { label: 'Show desktop', onPick: showDesktop },
            ]}
          />
        )}
        {panel && (
          <NotificationPanel
            unread={[...inbox].reverse().filter((m) => !state.read.includes(m.id))}
            time={dayClock.time}
            day={dayClock.day}
            onClose={() => setPanel(false)}
            onOpen={(id) => {
              setPanel(false);
              setOpenMail((m) => ({ id, n: (m?.n ?? 0) + 1 }));
              launch('mail');
            }}
          />
        )}
        {/* A white triangle bouncing over the app to open first, on the taskbar */}
        {pointAt && pointX !== null && !briefing && (
          <svg viewBox="0 0 28 20" className="open-first absolute bottom-1.5 z-[96] w-7 h-5 -ml-3.5 pointer-events-none drop-shadow-[0_2px_4px_rgba(0,0,0,0.45)]" style={{ left: pointX }} aria-hidden="true" data-ref="open-first">
            <path d="M4 3h20L14 17z" fill="white" stroke="white" strokeWidth="3" strokeLinejoin="round" />
          </svg>
        )}
        {/* The Start menu: every app, and who's signed in */}
        {startOpen && <StartMenu cfg={cfg} unread={unread} onLaunch={launch} onClose={() => setStartOpen(false)} appInfo={appInfo} lookOf={(app) => (slot && app === slot.id ? slot.look ?? app : app)} />}
        {/* Notifications pop up bottom right, just above the connection card so both can be read (user, 2026-12-30) */}
        {toast && (
          <div role="status" className="absolute right-3 bottom-[76px] z-[60] w-80 max-w-[calc(100%-1.5rem)] bg-white/95 backdrop-blur text-slate-800 rounded-lg shadow-2xl border border-slate-200 p-3 flex gap-3">
            <AppIcon app={/email/i.test(toast) ? 'mail' : 'files'} Icon={Mail} tint="bg-sky-600" size={30} />
            <span className="min-w-0">
              <span className="block text-[11px] font-semibold text-slate-500">{cfg.company}</span>
              <span className="block text-xs">{toast}</span>
            </span>
          </div>
        )}
      </div>
      {/* The taskbar: Start, the apps in the middle (a line under the ones open), and the tray with the clock */}
      <nav aria-label="Taskbar" className="theme-light h-12 shrink-0 bg-[#e9eef6] border-t border-white/70 flex items-center gap-2 pl-2" data-ref="taskbar">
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
            <svg viewBox="0 0 24 24" className="w-6 h-6" aria-hidden="true">
              <path d="M4 4h7.4v7.4H4zM12.6 4H20v7.4h-7.4zM4 12.6h7.4V20H4zM12.6 12.6H20V20h-7.4z" fill="#1274d1" />
            </svg>
          </button>
          <button onClick={() => setStartOpen(true)} data-keeps-open className="hidden lg:flex items-center gap-2 h-8 w-44 px-3 mx-1 rounded-full bg-white/80 hover:bg-white border border-slate-300/80 text-xs text-slate-600">
            <Search className="w-3.5 h-3.5" />
            Search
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
                <AppIcon app={slot && app === slot.id ? slot.look ?? app : app} Icon={Icon} tint={tint} size={28} />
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
          <button onClick={() => setPanel((v) => !v)} data-keeps-open aria-expanded={panel} aria-label={`Notifications${unread ? `: ${unread} unread emails` : ''}`} title={cfg.user.name} className="relative h-10 pl-2 pr-2 rounded-md hover:bg-white/80 text-right text-[11.5px] leading-tight flex items-center gap-2">
            <span className="flex flex-col">
              <span className="tabular-nums">{dayClock.time}</span>
              <span>{dayClock.day}</span>
            </span>
            <Bell className="w-4 h-4" />
            {unread > 0 && <span className="absolute top-2 right-1.5 w-2 h-2 rounded-full bg-rose-600" />}
          </button>
          <button onClick={showDesktop} aria-label="Show desktop" title="Show desktop" className="w-2 h-12 border-l border-slate-300/80 hover:bg-white/80" />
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
const StartMenu: React.FC<{ cfg: DesktopConfig; unread: number; onLaunch: (app: string) => void; onClose: () => void; appInfo: typeof baseAppInfo; lookOf: (app: string) => string }> = ({ cfg, unread, onLaunch, onClose, appInfo, lookOf }) => {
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
                  <span className="relative">
                    <AppIcon app={lookOf(app)} Icon={Icon} tint={tint} size={36} />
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
      <p className="text-xs text-slate-500">New work lands as each part starts. Everything stays open, so you can finish earlier tasks later. Each part moves on by itself when its time is up; the last one runs until you submit or the test&rsquo;s time is up.</p>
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
        <span className="ml-auto" />
        {left !== null && (
          <span className={`shrink-0 flex items-center gap-1 text-xs font-bold tabular-nums ${left <= 60 ? 'text-amber-600' : 'text-slate-700'}`} title="Time left in this part">
            <Clock className="w-3.5 h-3.5" />
            {clock(left)}
          </span>
        )}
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
            {cur.brief}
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
  // Someone picked in People: a new email to them, opened once. Or a file sent from another app (attach): it joins the
  // email being written, else a reply to the one open, else a new one
  composeTo?: { to: string; n: number; attach?: string } | null;
  onComposed?: () => void;
  // Results review: open the last email sent to this address (or the last sent at all)
  focusSent?: { to?: string; n: number } | null;
  // An email picked in the notifications
  openMail?: { id: string; n: number } | null;
  onUnread: (id: string) => void;
  onApp: (app: string) => void;
}> = ({ cfg, state, inbox, files, onRead, onSend, onOpenFile, composeTo, onComposed, focusSent, openMail, onUnread, onApp }) => {
  const [find, setFind] = useState('');
  const [only, setOnly] = useState<'all' | 'unread'>('all');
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
    const file = composeTo.attach;
    const base = file && draft ? draft : file && current ? replyTo(current, false) : { to: composeTo.to, cc: '', subject: '', body: '', attachments: [] };
    setDraft({ ...base, attachments: file ? [...base.attachments.filter((a) => a !== file), file] : [] });
    onComposed?.();
  }, [composeTo?.n]);
  useEffect(() => {
    if (!openMail) return;
    setFolder('inbox');
    setDraft(null);
    setFind('');
    setOpenId(openMail.id);
    onRead(openMail.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openMail?.n]);
  const has = (...text: string[]) => text.join(' ').toLowerCase().includes(find.trim().toLowerCase());
  const newest = [...inbox].reverse().filter((m) => has(m.from, m.subject, m.body, ...(m.attachments ?? []).map((a) => a.name)) && (only === 'all' || !state.read.includes(m.id) || m.id === openId));
  // Grouped by day, as an inbox is: "Mon 09:16" is today when the day starts on a Monday
  const dayOf = (date: string) => date.match(/^\S+/)?.[0] ?? '';
  const today = dayOf(cfg.time);
  const current = inbox.find((m) => m.id === openId);
  const sentList = state.sent.map((m, at) => ({ m, at })).reverse().filter(({ m }) => has(...m.to, m.subject, m.body));
  const nameOf = (addr: string) => parseAddress(addr).name || parseAddress(addr).email;

  const startReply = (m: DeskEmail, all: boolean) => setDraft(replyTo(m, all));
  function replyTo(m: DeskEmail, all: boolean) {
    const from = parseAddress(m.from).email;
    const others = all ? [...m.to, ...(m.cc ?? [])].map((a) => parseAddress(a).email).filter((e) => e && e.toLowerCase() !== cfg.user.email.toLowerCase() && e !== from) : [];
    return { to: from, cc: others.join(', '), subject: /^re:/i.test(m.subject) ? m.subject : `Re: ${m.subject}`, body: `\n\n---\nOn ${m.date}, ${nameOf(m.from)} wrote:\n${m.body}`, attachments: [] as string[] };
  }
  const forward = (m: DeskEmail) => setDraft({ to: '', cc: '', subject: `Fw: ${m.subject}`, body: `\n\n---\nForwarded from ${nameOf(m.from)}:\n${m.body}`, attachments: (m.attachments ?? []).map((a) => a.name) });

  return (
    <div className="h-full flex flex-col text-sm text-[#242424]" data-ref="mail">
      {/* The mail app's top bar and ribbon */}
      <div className="h-11 shrink-0 bg-[#0f6cbd] text-white flex items-center px-3 gap-3">
        <span className="text-[15px] font-semibold w-44">Mail</span>
        <label className="w-full max-w-lg h-8 rounded bg-white text-[#424242] text-xs flex items-center gap-2 px-2.5">
          <Search className="w-3.5 h-3.5 text-[#0f6cbd]" />
          <input value={find} onChange={(e) => setFind(e.target.value)} placeholder="Search mail" aria-label="Search mail" className="flex-1 min-w-0 bg-transparent outline-none" data-ref="mail-search" />
          {find && <button onClick={() => setFind('')} aria-label="Clear search"><X className="w-3.5 h-3.5" /></button>}
        </label>
        <span className="flex-1" />
        <span className="w-8 h-8 rounded-full bg-white/20 grid place-items-center text-[11px] font-semibold">{cfg.user.name.split(/\s+/).map((w) => w[0]).slice(0, 2).join('')}</span>
      </div>
      <div className="h-12 shrink-0 bg-[#f5f5f5] border-b border-[#e0e0e0] flex items-center gap-2 px-3 overflow-x-auto [&>*]:shrink-0">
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
            <span className="w-px h-6 bg-[#e0e0e0]" />
            <button onClick={() => (onUnread(current.id), setOpenId(null))} className="h-8 px-2 rounded hover:bg-black/5 text-xs flex items-center gap-1.5"><Mail className="w-4 h-4 text-[#0f6cbd]" />Mark as unread</button>
          </>
        )}
      </div>
      <div className="flex-1 min-h-0 flex">
      {/* The rail between the mail app and the others beside it */}
      {(['calendar', 'people'] as const).some((a) => cfg.apps.includes(a)) && (
        <nav aria-label="Go to" className="w-12 shrink-0 bg-[#ebebeb] border-r border-[#e0e0e0] flex flex-col items-center gap-1 pt-2">
          <span className="w-10 h-10 grid place-items-center rounded bg-white text-[#0f6cbd] shadow-sm" aria-current="page" title="Mail"><Mail className="w-5 h-5" /></span>
          {cfg.apps.includes('calendar') && <button onClick={() => onApp('calendar')} title="Calendar" aria-label="Calendar" className="w-10 h-10 grid place-items-center rounded text-[#616161] hover:bg-white"><CalendarDays className="w-5 h-5" /></button>}
          {cfg.apps.includes('people') && <button onClick={() => onApp('people')} title="People" aria-label="People" className="w-10 h-10 grid place-items-center rounded text-[#616161] hover:bg-white"><Users className="w-5 h-5" /></button>}
        </nav>
      )}
      <aside className="hidden lg:block w-48 shrink-0 border-r border-[#e0e0e0] bg-[#f5f5f5] p-2 space-y-0.5">
        <div className="px-2.5 py-1 text-[11px] font-semibold text-[#424242] truncate" title={cfg.user.email}>{cfg.user.email}</div>
        {(['inbox', 'sent'] as const).map((f) => (
          <button key={f} onClick={() => (setFolder(f), setOpenId(null), setSentAt(null))} className={`w-full h-8 px-2.5 rounded flex items-center gap-2 text-xs ${folder === f ? 'bg-[#ebf3fc] text-[#242424] font-semibold' : 'text-[#424242] hover:bg-black/5'}`}>
            {f === 'inbox' ? <Inbox className="w-4 h-4" /> : <Send className="w-4 h-4" />}
            {f === 'inbox' ? 'Inbox' : 'Sent'}
            <span className="ml-auto tabular-nums text-[#0f6cbd] font-semibold">{f === 'inbox' ? inbox.filter((m) => !state.read.includes(m.id)).length || '' : state.sent.length || ''}</span>
          </button>
        ))}
      </aside>
      {/* On a phone the list and the open item take turns */}
      <div className={`w-80 max-sm:w-auto max-sm:flex-1 min-w-0 shrink-0 border-r border-[#e0e0e0] overflow-y-auto bg-white ${draft || sentOpen || current ? 'max-sm:hidden' : ''}`}>
        <div className="sticky top-0 z-[1] bg-white h-10 px-3 flex items-end gap-4 border-b border-[#e0e0e0] text-xs">
          {folder === 'inbox' ? (
            (['all', 'unread'] as const).map((k) => (
              <button key={k} onClick={() => setOnly(k)} aria-pressed={only === k} className={`pb-2 border-b-2 ${only === k ? 'font-semibold border-[#0f6cbd]' : 'border-transparent text-[#616161] hover:text-[#242424]'}`}>
                {k === 'all' ? 'All' : 'Unread'}
              </button>
            ))
          ) : (
            <span className="pb-2 font-semibold">Sent items</span>
          )}
          {/* Narrow windows have no folder list */}
          <button onClick={() => (setFolder(folder === 'inbox' ? 'sent' : 'inbox'), setOpenId(null), setSentAt(null))} className="lg:hidden ml-auto pb-2 text-[#0f6cbd]">{folder === 'inbox' ? 'Sent' : 'Inbox'}</button>
        </div>
        {folder === 'inbox' && newest.length === 0 && <p className="p-4 text-xs text-slate-500">{find ? `Nothing found for “${find}”.` : only === 'unread' ? 'You’re all caught up.' : 'Nothing here yet.'}</p>}
        {folder === 'inbox'
          ? newest.map((m, i) => {
              const unread = !state.read.includes(m.id);
              const day = dayOf(m.date) === today ? 'Today' : dayOf(m.date);
              const prev = i > 0 && (dayOf(newest[i - 1].date) === today ? 'Today' : dayOf(newest[i - 1].date));
              return (
                <React.Fragment key={m.id}>
                {day !== prev && <div className="px-3 pt-2.5 pb-1 text-[11px] font-semibold text-[#616161]">{day}</div>}
                <button onClick={() => (setOpenId(m.id), onRead(m.id), setDraft(null))} className={`relative w-full text-left pl-3.5 pr-3 py-2.5 flex gap-2.5 border-b border-[#f0f0f0] ${openId === m.id ? 'bg-[#ebf3fc]' : 'hover:bg-[#f5f5f5]'}`}>
                  {(unread || openId === m.id) && <span className={`absolute left-0 top-0 bottom-0 w-[3px] ${openId === m.id ? 'bg-[#0f6cbd]' : 'bg-[#0f6cbd]/70'}`} />}
                  <DeskAvatar name={nameOf(m.from)} size={32} />
                  <span className="block flex-1 min-w-0">
                  <span className="flex items-center gap-1.5">
                    <span className={`truncate ${unread ? 'font-semibold text-slate-900' : 'text-slate-700'}`}>{nameOf(m.from)}</span>
                    {m.attachments?.length ? <Paperclip className="w-3.5 h-3.5 ml-auto text-slate-400 shrink-0" /> : null}
                    <span className={`text-[11px] text-slate-500 shrink-0 ${m.attachments?.length ? 'ml-1' : 'ml-auto'}`}>{day === 'Today' ? m.date.replace(/^\S+\s*/, '') : m.date}</span>
                  </span>
                  <span className={`block truncate text-xs ${unread ? 'font-semibold text-[#0f6cbd]' : 'text-[#424242]'}`}>{m.subject}</span>
                  <span className="block truncate text-xs text-[#707070]">{m.body.replace(/\s+/g, ' ')}</span>
                  </span>
                </button>
                </React.Fragment>
              );
            })
          : sentList.length === 0
            ? <p className="p-4 text-xs text-slate-500">Nothing sent yet.</p>
            : sentList.map(({ m, at }) => {
                return (
                  <button key={at} onClick={() => (setSentAt(at), setDraft(null))} className={`w-full text-left px-3 py-2.5 border-b border-slate-100 ${sentAt === at ? 'bg-[#ebf3fc]' : 'hover:bg-[#f5f5f5]'}`}>
                    <div className="truncate text-slate-700">To: {m.to.join(', ')}</div>
                    <div className="truncate text-xs text-slate-800 font-medium">{m.subject || '(no subject)'}</div>
                    <div className="truncate text-xs text-slate-400">{m.attachments.length ? `📎 ${m.attachments.join(', ')} · ` : ''}{m.body.split('\n')[0]}</div>
                  </button>
                );
              })}
      </div>
      <div className={`flex-1 min-w-0 overflow-y-auto ${draft || sentOpen || current ? '' : 'max-sm:hidden'}`}>
        {!draft && (sentOpen || current) && (
          <button onClick={() => (setOpenId(null), setSentAt(null))} className="sm:hidden m-3 mb-0 text-xs font-semibold text-[#0f6cbd]">← Back to the list</button>
        )}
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
          <div className="h-full grid place-items-center text-center text-xs text-[#616161]">
            <div>
              <Inbox className="w-14 h-14 mx-auto text-[#c7d9ea]" strokeWidth={1} />
              <p className="mt-2 text-sm font-semibold text-[#242424]">Select an item to read</p>
              <p className="mt-0.5">Nothing is selected</p>
            </div>
          </div>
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
  const field = 'flex-1 min-w-0 h-9 px-1 border-b border-[#e0e0e0] text-sm focus:outline-none focus:border-[#0f6cbd]';
  const tag = 'w-14 h-7 shrink-0 rounded border border-[#d1d1d1] grid place-items-center text-xs text-[#424242]';
  return (
    <div className="p-5 space-y-1.5 min-h-full flex flex-col" data-ref="mail-composer">
      <datalist id="desk-contacts">
        {cfg.contacts.map((c) => (
          <option key={c.email} value={c.email}>
            {c.name} · {c.role}
          </option>
        ))}
      </datalist>
      <label className="flex items-center gap-2">
        <span className={tag}>To</span>
        <input list="desk-contacts" value={draft.to} onChange={(e) => onDraft({ ...draft, to: e.target.value })} className={field} placeholder="name@company.com" data-ref="mail-to" />
      </label>
      <label className="flex items-center gap-2">
        <span className={tag}>Cc</span>
        <input list="desk-contacts" value={draft.cc} onChange={(e) => onDraft({ ...draft, cc: e.target.value })} className={field} />
      </label>
      <label className="flex items-center gap-2">
        <input value={draft.subject} onChange={(e) => onDraft({ ...draft, subject: e.target.value })} className={`${field} font-semibold`} placeholder="Add a subject" aria-label="Subject" data-ref="mail-subject" />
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
        rows={12} aria-label="Message" className="w-full flex-1 min-h-[180px] px-1 py-3 text-sm leading-relaxed resize-none focus:outline-none" data-ref="mail-body" />
      <div className="flex flex-wrap items-center gap-2 border-t border-[#e0e0e0] pt-3">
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
          <button onClick={send} className="h-9 px-4 rounded-md bg-[#0f6cbd] hover:bg-[#115ea3] text-white text-xs font-semibold flex items-center gap-1.5" data-ref="mail-send">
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

// A site's little mark: its first letter on a colour of its own
const SITE_TINTS = ['#0b7a75', '#8a3ffc', '#c2410c', '#1d4ed8', '#be185d', '#3f6212', '#7c2d12', '#155e75'];
const SiteMark: React.FC<{ name: string; size?: number }> = ({ name, size = 16 }) => (
  <span className="shrink-0 grid place-items-center text-white font-bold" style={{ width: size, height: size, borderRadius: size / 4, fontSize: size * 0.58, background: SITE_TINTS[[...name].reduce((n, c) => n + c.charCodeAt(0), 0) % SITE_TINTS.length] }} aria-hidden="true">
    {(name.match(/[a-z0-9]/i)?.[0] ?? '?').toUpperCase()}
  </span>
);

const BrowserApp: React.FC<{ cfg: DesktopConfig; onVisit: (url: string) => void; onDownload: (f: CaseFile) => void }> = ({ cfg, onVisit, onDownload }) => {
  const pages = cfg.pages ?? [];
  const home = cfg.homepage ?? pages[0]?.url ?? 'about:blank';
  // Each tab keeps its own way back and forth
  const [tabs, setTabs] = useState<{ id: number; history: string[]; at: number }[]>([{ id: 0, history: [home], at: 0 }]);
  const [tabId, setTabId] = useState(0);
  const tab = tabs.find((t) => t.id === tabId) ?? tabs[0];
  const { history, at } = tab;
  const setTab = (next: Partial<typeof tab>) => setTabs((prev) => prev.map((t) => (t.id === tab.id ? { ...t, ...next } : t)));
  const setAt = (fn: (a: number) => number) => setTab({ at: fn(at) });
  const url = history[at];
  const [address, setAddress] = useState(url);
  const norm = (u: string) => u.trim().replace(/^https?:\/\//i, '').replace(/\/+$/, '').toLowerCase();
  const pageAt = (u: string) => pages.find((p) => norm(p.url) === norm(u));
  const page = pageAt(url);
  useEffect(() => {
    setAddress(url);
    if (page) onVisit(page.url);
  }, [url, tabId]);
  const go = (u: string) => {
    const next = [...history.slice(0, at + 1), u];
    setTab({ history: next, at: next.length - 1 });
  };
  const newTab = (u = home) => {
    const id = Math.max(...tabs.map((t) => t.id)) + 1;
    setTabs((prev) => [...prev, { id, history: [u], at: 0 }]);
    setTabId(id);
  };
  const closeTab = (id: number) => {
    if (tabs.length === 1) return setTabs([{ id, history: [home], at: 0 }]);
    const i = tabs.findIndex((t) => t.id === id);
    const left = tabs.filter((t) => t.id !== id);
    setTabs(left);
    if (id === tab.id) setTabId(left[Math.max(0, i - 1)].id);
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
            <button onClick={(e) => (e.ctrlKey || e.metaKey ? newTab(b.url) : go(b.url))} onAuxClick={(e) => e.button === 1 && newTab(b.url)} title={`${b.url} (Ctrl+click for a new tab)`} className="text-sm text-sky-700 hover:underline font-medium">{b.text}</button>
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
        {tabs.map((t) => {
          const u = t.history[t.at];
          const site = pageAt(u)?.site ?? u;
          const on = t.id === tab.id;
          return (
            <div key={t.id} className={`h-8 min-w-0 flex-[0_1_224px] pl-3 pr-1.5 rounded-t-lg flex items-center gap-2 text-xs text-[#202124] ${on ? 'bg-white' : 'hover:bg-white/50'}`}>
              <button onClick={() => setTabId(t.id)} aria-current={on ? 'page' : undefined} className="min-w-0 flex-1 h-full flex items-center gap-2 text-left">
                <SiteMark name={site} />
                <span className="truncate">{site}</span>
              </button>
              <button onClick={() => closeTab(t.id)} aria-label={`Close ${site}`} className="w-5 h-5 shrink-0 grid place-items-center rounded-full hover:bg-black/10 text-[#5f6368]"><X className="w-3 h-3" /></button>
            </div>
          );
        })}
        <button onClick={() => newTab()} aria-label="New tab" title="New tab" className="h-7 w-7 mb-0.5 grid place-items-center rounded-full hover:bg-black/10 text-[#5f6368] text-lg leading-none">+</button>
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
      <div className="h-8 shrink-0 flex items-center px-3 bg-white border-b border-[#dadce0] text-xs text-[#3c4043]">
        <button onClick={() => go(home)} className="h-6 px-2 rounded-full hover:bg-[#f1f3f4] flex items-center gap-1.5"><SiteMark name={pageAt(home)?.site ?? 'Home'} />{pageAt(home)?.site ?? 'Home'}</button>
      </div>
      <div className="flex-1 min-h-0 overflow-y-auto bg-[#f6f7f9]">
        {page ? (
          <div className="min-h-full flex flex-col">
            <div className="border-b border-slate-200 bg-white">
              <div className="mx-auto max-w-5xl px-8 h-14 flex items-center gap-3">
                <SiteMark name={page.site} size={28} />
                <span className="text-[15px] font-semibold text-slate-900">{page.site}</span>
              </div>
            </div>
            <div className="flex-1 mx-auto w-full max-w-5xl bg-white border-x border-slate-200 px-8 py-7 space-y-3.5">{page.blocks.map(block)}</div>
          </div>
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
