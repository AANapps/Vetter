import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Check, Copy, FileDown, FileUp, Search, X } from 'lucide-react';
import { CaseFile } from '../../types';
import { DesktopConfig, DesktopState } from '../../lib/desktop';
import { DeskAppsState } from '../../lib/deskApps';
import { FileKind, Grid, copyGrid, fileKind, gridFromClipboard, toCsv } from '../../lib/deskData';
import { AiFile } from '../../lib/aiFiles';

// What every work app gets from the desktop: the day, the computer's files, and ways to save and hand things on
export interface DeskCtx {
  cfg: DesktopConfig;
  state: DesktopState;
  files: CaseFile[];
  // Saves a file to the computer (replacing one of that name, or the one it was renamed from) and says so; a note of ''
  // saves quietly
  saveFile: (f: CaseFile, note?: string, renamedFrom?: string) => void;
  // Takes one of the candidate's own files off the computer
  removeFile: (name: string) => void;
  // Opens a file in the app that reads it (Spreadsheet, Docs, BI…), or in Files
  openFile: (name: string, app?: string) => void;
  // Every file on the computer as an AI reads it: Files, the workbook, the code and the work in the task's own window
  aiFiles: () => AiFile[];
  // Attaches a file to the email being written, or to a reply to the one open in Mail, else to a new one
  emailFile: (name: string) => void;
  toast: (text: string) => void;
  // Updates one work app's state
  setWork: <K extends keyof DeskAppsState>(app: K, next: DeskAppsState[K]) => void;
  // Whether the day has reached a phase
  reached: (phase?: string) => boolean;
  // The desktop's state now (after an await, ctx.state may be out of date)
  latest: () => DesktopState;
  // The company looking back at the candidate's desktop: nothing changes and nothing is sent
  readOnly?: boolean;
  me: { name: string; email: string };
  // Opens another app at something in it: Mail (a new email to an address), Chat (the conversation with someone),
  // Calendar (a new meeting with them)
  openApp: (app: string, at?: string) => void;
  // Marks emails as read, all at once
  readAll: (ids: string[]) => void;
  // What this app was last asked to open at; n goes up each time
  at?: { app: string; value: string; n: number } | null;
}

// A drop-down of commands: a menu bar's File or Edit, a list's options. Closes on a pick, a click elsewhere or Escape.
// The page's selection is left alone, so a command can act on it
export interface MenuItem {
  label: string;
  onPick: () => void;
  keys?: string;
  off?: boolean;
  ticked?: boolean;
  // A line above it
  line?: boolean;
}
export const Menu: React.FC<{ label: string; items: (MenuItem | false | null | undefined)[]; className?: string; children?: React.ReactNode; right?: boolean; up?: boolean; wide?: boolean }> = ({ label, items, className, children, right, up, wide }) => {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const key = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('pointerdown', away, true);
    window.addEventListener('keydown', key);
    return () => {
      window.removeEventListener('pointerdown', away, true);
      window.removeEventListener('keydown', key);
    };
  }, [open]);
  const shown = items.filter(Boolean) as MenuItem[];
  const ticks = shown.some((i) => i.ticked !== undefined);
  return (
    <div ref={ref} className="relative inline-flex shrink-0">
      <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={(e) => (e.stopPropagation(), setOpen((v) => !v))} aria-haspopup="menu" aria-expanded={open} aria-label={children ? label : undefined} title={children ? label : undefined} className={className ?? 'px-1.5 h-6 rounded hover:bg-black/5'}>
        {children ?? label}
      </button>
      {open && (
        <div role="menu" aria-label={label} className={`absolute z-40 ${up ? 'bottom-full mb-1' : 'top-full mt-0.5'} ${right ? 'right-0' : 'left-0'} ${wide ? 'w-72' : 'w-56'} max-h-80 overflow-y-auto py-1 bg-white text-[#242424] border border-[#d1d1d1] rounded-md shadow-[0_8px_24px_rgba(0,0,0,.18)] text-[12.5px] font-normal`}>
          {shown.map((i, k) => (
            <React.Fragment key={`${i.label}-${k}`}>
              {i.line && k > 0 && <div className="my-1 border-t border-[#e5e5e5]" />}
              <button
                type="button"
                role="menuitem"
                disabled={i.off}
                onMouseDown={(e) => e.preventDefault()}
                onClick={(e) => (e.stopPropagation(), setOpen(false), i.onPick())}
                className="w-full min-h-7 px-3 py-1 flex items-center gap-2 text-left hover:bg-black/5 disabled:opacity-40 disabled:hover:bg-transparent"
              >
                {ticks && <span className="w-3.5 shrink-0">{i.ticked && <Check className="w-3.5 h-3.5" />}</span>}
                <span className="flex-1 min-w-0 truncate">{i.label}</span>
                {i.keys && <span className="text-[11px] text-[#767676]">{i.keys}</span>}
              </button>
            </React.Fragment>
          ))}
          {!shown.length && <p className="px-3 py-1.5 text-[#767676]">Nothing here yet.</p>}
        </div>
      )}
    </div>
  );
};

// A yes or no before something is lost, inside the desktop (the browser's own would drop full screen)
export const Confirm: React.FC<{ title: string; text: string; yes: string; onYes: () => void; onClose: () => void }> = ({ title, text, yes, onYes, onClose }) => (
  <Modal
    title={title}
    onClose={onClose}
    footer={
      <>
        <button className={btn} onClick={onClose}>
          Cancel
        </button>
        <button className={primary} onClick={() => (onClose(), onYes())}>
          {yes}
        </button>
      </>
    }
  >
    <p>{text}</p>
  </Modal>
);

export const btn = 'h-8 px-3 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 inline-flex items-center gap-1.5 disabled:opacity-40';
// Each app sets its own accent (--accent, --accent-soft, --accent-ink) on its root, like the real tool's brand colour
export const primary = 'h-8 px-3 rounded-md bg-[var(--accent,#0284c7)] hover:brightness-95 text-[var(--accent-ink,#fff)] text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-40';
export const input = 'w-full h-8 px-2.5 border border-slate-200 rounded-md text-[13px] bg-white focus:outline-none focus:border-[var(--accent,#0284c7)] focus:ring-2 focus:ring-[var(--accent-soft,#e0f2fe)]';

// A name from "Name <email>" or an email, for showing people
export const personName = (cfg: DesktopConfig, who: string) => {
  const email = (who.match(/<([^>]+)>/)?.[1] ?? who).trim().toLowerCase();
  if (email === cfg.user.email.toLowerCase()) return cfg.user.name;
  return cfg.contacts.find((c) => c.email.toLowerCase() === email)?.name ?? who.replace(/<[^>]+>/, '').trim() ?? who;
};
export const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('');
const TINTS = ['bg-sky-600', 'bg-emerald-600', 'bg-violet-600', 'bg-amber-600', 'bg-rose-600', 'bg-teal-600', 'bg-indigo-600', 'bg-fuchsia-600'];
export const Avatar: React.FC<{ name: string; size?: number; square?: boolean }> = ({ name, size = 28, square }) => {
  const tint = TINTS[[...name].reduce((a, c) => a + c.charCodeAt(0), 0) % TINTS.length];
  return (
    <span className={`shrink-0 ${square ? 'rounded-md' : 'rounded-full'} ${tint} text-white grid place-items-center font-semibold`} style={{ width: size, height: size, fontSize: size * 0.4 }} aria-hidden="true">
      {initials(name) || '?'}
    </span>
  );
};

// The buttons every table has: copy it (pastes into Spreadsheet, Docs, Mail as a table) and save it as a CSV in Files
export const TableActions: React.FC<{ ctx: DeskCtx; grid: () => Grid; name: string }> = ({ ctx, grid, name }) => (
  <>
    <button className={btn} onClick={async () => ctx.toast((await copyGrid(grid())) ? 'Copied. Paste it into Spreadsheet, Docs, Mail or Chat.' : 'Copy was blocked by the browser: use Save as CSV instead.')} title="Copy as a table">
      <Copy className="w-3.5 h-3.5" />
      Copy
    </button>
    <button className={btn} onClick={() => ctx.saveFile({ name: name.endsWith('.csv') ? name : `${name}.csv`, content: toCsv(grid()) })} title="Save to Files as a CSV">
      <FileDown className="w-3.5 h-3.5" />
      Save as CSV
    </button>
  </>
);

// A sortable, searchable table of records, the list view of the CRM, the help desk and forms
export function DataGrid<T extends Record<string, unknown>>({
  rows,
  columns,
  onOpen,
  selected,
  empty = 'Nothing here.',
}: {
  rows: T[];
  columns: { key: string; label: string; render?: (r: T) => React.ReactNode; num?: boolean; width?: number }[];
  onOpen?: (r: T) => void;
  selected?: (r: T) => boolean;
  empty?: string;
}) {
  const [sort, setSort] = useState<{ key: string; desc: boolean } | null>(null);
  const sorted = useMemo(() => {
    if (!sort) return rows;
    const val = (r: T) => r[sort.key];
    return [...rows].sort((a, b) => {
      const x = String(val(a) ?? '');
      const y = String(val(b) ?? '');
      const nx = Number(x.replace(/[£$€,%]/g, ''));
      const ny = Number(y.replace(/[£$€,%]/g, ''));
      const d = x && y && Number.isFinite(nx) && Number.isFinite(ny) ? nx - ny : x.localeCompare(y, undefined, { numeric: true });
      return sort.desc ? -d : d;
    });
  }, [rows, sort]);
  return (
    <table className="min-w-full text-[12.5px] select-text">
      <thead className="sticky top-0 bg-slate-50 z-[1]">
        <tr>
          {columns.map((c) => (
            <th key={c.key} style={c.width ? { width: c.width } : undefined} className={`px-3 py-2 font-semibold text-slate-600 border-b border-slate-200 whitespace-nowrap ${c.num ? 'text-right' : 'text-left'}`}>
              <button onClick={() => setSort((s) => (s?.key === c.key ? (s.desc ? null : { key: c.key, desc: true }) : { key: c.key, desc: false }))} className="inline-flex items-center gap-1 hover:text-slate-900">
                {c.label}
                {sort?.key === c.key && (sort.desc ? <ArrowDown className="w-3 h-3" /> : <ArrowUp className="w-3 h-3" />)}
              </button>
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {sorted.map((r, i) => (
          <tr key={String(r.id ?? i)} onClick={() => onOpen?.(r)} className={`border-b border-slate-100 ${onOpen ? 'cursor-pointer' : ''} ${selected?.(r) ? 'bg-[var(--accent-soft,#f0f9ff)]' : 'hover:bg-slate-50'}`}>
            {columns.map((c) => (
              <td key={c.key} className={`px-3 py-1.5 align-top ${c.num ? 'text-right tabular-nums' : ''}`}>
                {c.render ? c.render(r) : String(r[c.key] ?? '')}
              </td>
            ))}
          </tr>
        ))}
        {sorted.length === 0 && (
          <tr>
            <td colSpan={columns.length} className="px-3 py-6 text-center text-xs text-slate-400">
              {empty}
            </td>
          </tr>
        )}
      </tbody>
    </table>
  );
}

export const SearchBox: React.FC<{ value: string; onChange: (v: string) => void; placeholder?: string }> = ({ value, onChange, placeholder = 'Search' }) => (
  <label className="flex items-center gap-1.5 h-8 px-2.5 rounded-md border border-slate-200 bg-white focus-within:border-[var(--accent,#0284c7)] min-w-0">
    <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
    <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className="flex-1 min-w-0 text-[13px] outline-none bg-transparent" />
    {value && (
      <button onClick={() => onChange('')} aria-label="Clear search" className="text-slate-400 hover:text-slate-700">
        <X className="w-3.5 h-3.5" />
      </button>
    )}
  </label>
);

export const Modal: React.FC<{ title: string; onClose: () => void; children: React.ReactNode; footer?: React.ReactNode; wide?: boolean }> = ({ title, onClose, children, footer, wide }) => (
  // The middle scrolls; the title and the buttons always stay in view, however small the window
  <div className="absolute inset-0 z-50 bg-slate-900/30 flex items-center justify-center p-4 overflow-hidden" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
    <div role="dialog" aria-label={title} className={`w-full ${wide ? 'max-w-2xl' : 'max-w-md'} max-h-full min-h-0 flex flex-col bg-white rounded-lg shadow-2xl border border-slate-200`}>
      <div className="shrink-0 flex items-center px-4 h-11 border-b border-slate-200">
        <h3 className="text-sm font-semibold text-slate-800">{title}</h3>
        <button onClick={onClose} aria-label="Close" className="ml-auto w-7 h-7 grid place-items-center rounded hover:bg-slate-100">
          <X className="w-4 h-4" />
        </button>
      </div>
      <div className="flex-1 min-h-0 p-4 overflow-y-auto overscroll-contain space-y-3 text-[13px]">{children}</div>
      {footer && <div className="shrink-0 px-4 py-3 border-t border-slate-200 flex justify-end gap-2">{footer}</div>}
    </div>
  </div>
);

// Picks a file on the computer (of the kinds the app reads). Never the candidate's own computer: that would take them out of the test
export const FilePicker: React.FC<{ ctx: DeskCtx; kinds: FileKind[]; title: string; onPick: (f: CaseFile) => void; onClose: () => void; pasteTable?: boolean }> = ({ ctx, kinds, title, onPick, onClose, pasteTable }) => {
  const [pasted, setPasted] = useState('');
  const files = ctx.files.filter((f) => kinds.includes(fileKind(f.name)));
  return (
    <Modal title={title} onClose={onClose}>
      <div className="space-y-1.5">
        <div className="text-xs font-semibold text-slate-600">On this computer</div>
        {files.length === 0 && <p className="text-xs text-slate-400">No files of that kind yet. Save or export one, or download it from an email or a site.</p>}
        {files.map((f) => (
          <button key={f.name} onClick={() => onPick(f)} className="w-full flex items-center gap-2 px-3 py-2 border border-slate-200 rounded-md hover:border-[var(--accent,#0284c7)] hover:bg-[var(--accent-soft,#f0f9ff)] text-left">
            <FileUp className="w-4 h-4 text-slate-400" />
            <span className="truncate">{f.name}</span>
          </button>
        ))}
      </div>
      {pasteTable && (
        <div className="space-y-1.5">
          <div className="text-xs font-semibold text-slate-600">Or paste a table (from Spreadsheet, a web page or a CSV)</div>
          <textarea
            value={pasted}
            onChange={(e) => setPasted(e.target.value)}
            onPaste={(e) => {
              const g = gridFromClipboard(e.clipboardData.getData('text/plain'), e.clipboardData.getData('text/html'));
              if (g) {
                e.preventDefault();
                setPasted(toCsv(g));
              }
            }}
            rows={4}
            className="w-full px-2 py-1.5 border border-slate-200 rounded-md font-mono text-[11.5px]"
            placeholder="Ctrl+V here"
          />
          <button className={btn} disabled={!pasted.trim()} onClick={() => onPick({ name: 'Pasted table.csv', content: gridFromClipboard(pasted) ? toCsv(gridFromClipboard(pasted)!) : pasted })}>
            Use the pasted table
          </button>
        </div>
      )}
    </Modal>
  );
};

// Fills a select from a list, with an empty choice
export const Select: React.FC<{ value: string; onChange: (v: string) => void; options: string[]; empty?: string; className?: string; label?: string }> = ({ value, onChange, options, empty, className = input, label }) => (
  <select value={value} onChange={(e) => onChange(e.target.value)} className={className} aria-label={label}>
    {empty !== undefined && <option value="">{empty}</option>}
    {options.map((o) => (
      <option key={o} value={o}>
        {o}
      </option>
    ))}
  </select>
);

export const nowLabel = () => 'Just now';

// An app's accent colours, set on its root element
export const accent = (main: string, soft: string, ink = '#fff') => ({ '--accent': main, '--accent-soft': soft, '--accent-ink': ink }) as React.CSSProperties;
