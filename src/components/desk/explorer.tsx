import React, { createContext, useContext, useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, ArrowRight, ArrowUp, ChevronDown, ChevronRight, ChevronUp, Download, FileText, Home, LayoutGrid, List, Paperclip, Search, Users, X } from 'lucide-react';
import { fullscreenElement } from '../../lib/fullscreen';
import { fileKind } from '../../lib/deskData';

/**
 * What File Explorer and the Open window share: the computer's folders, how each kind of file looks and is described,
 * and the Open window itself. Attaching or importing in any app opens that window (user, 2026-12-31), over the desktop's
 * own files only: the browser's file window would take the candidate out of the test.
 */

// 'all' is Home: every folder, and every file on the computer
export type Folder = 'all' | 'mine' | 'downloads' | 'attachments' | 'shared';
export const FOLDERS: { id: Folder; label: string; Icon: typeof Home; tint: string }[] = [
  { id: 'all', label: 'Home', Icon: Home, tint: '#4a7fb5' },
  { id: 'mine', label: 'Documents', Icon: FileText, tint: '#4a7fb5' },
  { id: 'downloads', label: 'Downloads', Icon: Download, tint: '#2e8b57' },
  { id: 'attachments', label: 'Attachments', Icon: Paperclip, tint: '#7a6bb0' },
  { id: 'shared', label: 'Shared with me', Icon: Users, tint: '#3b8ea5' },
];
export const folderLabel = (id: Folder) => FOLDERS.find((f) => f.id === id)!.label;

export interface ExplorerFile {
  name: string;
  // How much is in it, in characters
  size: number;
}

// The computer the Open window looks at. Outside a desktop there is none, and it shows only what it's given
export interface Computer {
  files: ExplorerFile[];
  origin: (name: string) => Folder;
  modified: (name: string) => string;
}
const ComputerContext = createContext<Computer>({ files: [], origin: () => 'mine', modified: () => '' });
export const ComputerProvider = ComputerContext.Provider;
export const useComputer = () => useContext(ComputerContext);

const extOf = (name: string) => name.match(/\.([^.]+)$/)?.[1].toLowerCase() ?? '';
const TYPES: Record<string, string> = { xlsx: 'Excel workbook', xls: 'Excel workbook', csv: 'CSV file', tsv: 'TSV file', docx: 'Word document', doc: 'Word document', rtf: 'Rich text', pdf: 'PDF document', txt: 'Text document', md: 'Markdown file', json: 'JSON file', log: 'Log file', sql: 'SQL file', py: 'Python file', js: 'JavaScript file', html: 'Web page', htm: 'Web page', svg: 'SVG image', png: 'PNG image', jpg: 'JPG image', jpeg: 'JPG image', gif: 'GIF image', pbix: 'BI report' };
export const typeOf = (name: string) => TYPES[extOf(name)] ?? (extOf(name) ? `${extOf(name).toUpperCase()} file` : 'File');
export const sizeLabel = (size: number) => `${Math.max(1, Math.ceil(size / 1024)).toLocaleString('en-GB')} KB`;

// A folder, drawn rather than a line icon
export const FolderArt: React.FC<{ size?: number }> = ({ size = 16 }) => {
  const id = useId();
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" className="shrink-0" aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffdf82" />
          <stop offset="1" stopColor="#f6b73c" />
        </linearGradient>
      </defs>
      <path d="M3 12a4 4 0 0 1 4-4h11l5 5h18a4 4 0 0 1 4 4v7H3z" fill="#d9961a" />
      <path d="M3 20a3 3 0 0 1 3-3h36a3 3 0 0 1 3 3v17a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4z" fill={`url(#${id})`} />
    </svg>
  );
};

// A file as a sheet of paper with a folded corner, and its kind on a coloured badge
export const FileArt: React.FC<{ name: string; size?: number }> = ({ name, size = 16 }) => {
  const ext = extOf(name);
  const kind = fileKind(name);
  const [fill, mark] =
    kind === 'csv' || /^xlsx?$/.test(ext) ? ['#1d7a45', /^xlsx?$/.test(ext) ? 'X' : 'a,'] : kind === 'doc' ? ['#1f5bb5', 'W'] : ext === 'pdf' ? ['#c8372d', 'PDF'] : ext === 'pbix' ? ['#d19a0b', 'BI'] : kind === 'image' ? ['#7a5bc0', ''] : ['py', 'js', 'sql', 'json'].includes(ext) ? ['#4b5b6b', '{}'] : ['', ''];
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" className="shrink-0" aria-hidden="true">
      <path d="M10 3h20l10 10v29a3 3 0 0 1-3 3H10a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3z" fill="#fff" stroke="#9aa3ad" strokeWidth="1.800" />
      <path d="M30 3v7a3 3 0 0 0 3 3h7z" fill="#dfe4e9" stroke="#9aa3ad" strokeWidth="1.500" />
      {kind === 'image' ? (
        <>
          <rect x="12" y="19" width="23" height="19" rx="2" fill="#cfe5f7" />
          <circle cx="18" cy="25" r="2.500" fill="#f3b63f" />
          <path d="M12 36l8-8 5 5 4-4 6 6v1a2 2 0 0 1-2 2H14a2 2 0 0 1-2-2z" fill="#4f9d69" />
        </>
      ) : fill ? (
        <>
          <rect x="2" y="20" width="30" height="19" rx="3" fill={fill} />
          <text x="17" y="34.500" textAnchor="middle" fontSize={mark.length > 2 ? 12 : 15} fontWeight="700" fill="#fff" fontFamily="'Segoe UI',system-ui,sans-serif">{mark}</text>
        </>
      ) : (
        <path d="M13 20h21M13 26h21M13 32h14" stroke="#8b95a0" strokeWidth="2.200" strokeLinecap="round" />
      )}
    </svg>
  );
};

type Key = 'name' | 'modified' | 'type' | 'size';
const nav = 'w-8 h-8 grid place-items-center rounded hover:bg-black/5 text-[#5c5c5c] disabled:opacity-35 disabled:hover:bg-transparent';

/**
 * The Open window: folders down the side, the files in the one that's open, a File name box and a file type list. `files`
 * are the ones the app can open; the computer's others show under All files, as they do on a real computer.
 */
export const OpenFileDialog: React.FC<{
  title?: string;
  files: ExplorerFile[];
  // What the app opens, for the type list, e.g. "CSV files"
  kind?: string;
  multiple?: boolean;
  // The button: Open, Attach, Import
  action?: string;
  onPick: (names: string[]) => void;
  onClose: () => void;
  // Another way in, under the files (e.g. pasting a table)
  extra?: React.ReactNode;
}> = ({ title = 'Open', files, kind = 'All files', multiple, action = 'Open', onPick, onClose, extra }) => {
  const pc = useComputer();
  const everything = useMemo(() => [...files, ...pc.files.filter((f) => !files.some((x) => x.name === f.name))], [files, pc.files]);
  const others = everything.length > files.length;
  const [trail, setTrail] = useState<{ list: Folder[]; at: number }>({ list: ['all'], at: 0 });
  const folder = trail.list[trail.at];
  const [all, setAll] = useState(false);
  const [sel, setSel] = useState<string[]>([]);
  const [typed, setTyped] = useState('');
  const [q, setQ] = useState('');
  const [view, setView] = useState<'details' | 'icons'>('details');
  const [sort, setSort] = useState<{ key: Key; desc: boolean }>({ key: 'name', desc: false });
  const [error, setError] = useState('');
  const box = useRef<HTMLDivElement>(null);
  // Focus goes back to where it was as the window closes
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    box.current?.focus();
    return () => {
      before?.focus?.();
    };
  }, []);
  const go = (f: Folder) => {
    if (f !== folder) setTrail((t) => ({ list: [...t.list.slice(0, t.at + 1), f], at: t.at + 1 }));
    setQ('');
  };
  const pick = (names: string[]) => {
    setSel(names);
    setTyped(names.length > 1 ? names.map((n) => `"${n}"`).join(' ') : names[0] ?? '');
    setError('');
  };
  const want = q.trim().toLowerCase();
  const text = (f: ExplorerFile) => (sort.key === 'name' ? f.name : sort.key === 'type' ? typeOf(f.name) : pc.modified(f.name));
  const list = (all ? everything : files)
    .filter((f) => (folder === 'all' || pc.origin(f.name) === folder) && (!want || f.name.toLowerCase().includes(want)))
    .sort((a, b) => (sort.desc ? -1 : 1) * (sort.key === 'size' ? a.size - b.size : text(a).localeCompare(text(b), undefined, { numeric: true })));
  const open = (names?: string[]) => {
    const quoted = [...typed.matchAll(/"([^"]+)"/g)].map((m) => m[1]);
    const asked = names ?? (quoted.length ? quoted : typed.trim() ? [typed.trim()] : []);
    if (!asked.length) return setError('Choose a file first.');
    const found = asked.map((n) => everything.find((f) => f.name.toLowerCase() === n.toLowerCase()) ?? everything.find((f) => f.name.replace(/\.[^.]+$/, '').toLowerCase() === n.toLowerCase()));
    const missing = asked.find((_, i) => !found[i]);
    if (missing) return setError(`${missing}: file not found. Check the file name and try again.`);
    const wrong = found.find((f) => !files.some((x) => x.name === f!.name));
    if (wrong) return setError(`${wrong.name} can’t be opened here. This needs ${kind}.`);
    onPick(multiple ? found.map((f) => f!.name) : [found[0]!.name]);
  };
  const click = (name: string, e: React.MouseEvent) => {
    if (!multiple || !(e.ctrlKey || e.metaKey || e.shiftKey)) return pick([name]);
    if (e.shiftKey && sel.length) {
      const [a, b] = [list.findIndex((f) => f.name === sel[0]), list.findIndex((f) => f.name === name)];
      const run = list.slice(Math.min(a, b), Math.max(a, b) + 1).map((f) => f.name);
      return pick(a < 0 ? [name] : [sel[0], ...run.filter((n) => n !== sel[0])]);
    }
    pick(sel.includes(name) ? sel.filter((n) => n !== name) : [...sel, name]);
  };
  const keys = (e: React.KeyboardEvent) => {
    e.stopPropagation();
    if (e.key === 'Escape') return (e.preventDefault(), onClose());
    const el = e.target as HTMLElement;
    // Tab stays in the window
    if (e.key === 'Tab') {
      const stops = [...box.current!.querySelectorAll<HTMLElement>('button:not([disabled]), input, select, textarea')];
      const last = e.shiftKey ? stops[0] : stops[stops.length - 1];
      if (el === last || el === box.current) (e.preventDefault(), (e.shiftKey ? stops[stops.length - 1] : stops[0])?.focus());
      return;
    }
    if (el.closest('input, textarea, select')) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const at = list.findIndex((f) => f.name === sel[sel.length - 1]);
      const next = list[Math.max(0, Math.min(list.length - 1, at + (e.key === 'ArrowDown' ? 1 : -1)))];
      if (next) pick([next.name]);
    } else if (e.key === 'Enter' && sel.length && (el === box.current || el.closest('[data-file]'))) (e.preventDefault(), open());
    else if (e.key === 'Backspace') go('all');
  };
  const head = (key: Key, label: string, right = false) => (
    <button onClick={() => setSort((s) => ({ key, desc: s.key === key && !s.desc }))} className={`h-full flex items-center gap-1 hover:text-[#1a1a1a] ${right ? 'justify-end' : ''}`}>
      {label}
      {sort.key === key && (sort.desc ? <ChevronDown className="w-3 h-3" /> : <ChevronUp className="w-3 h-3" />)}
    </button>
  );
  const cols = 'grid grid-cols-[minmax(0,1fr)_110px_120px_64px] gap-2';
  const stop = (e: React.SyntheticEvent) => e.stopPropagation();
  const top = fullscreenElement();
  return createPortal(
    // A portal's events still reach the app that opened it, so they stop here
    <div className="fixed inset-0 z-[300] bg-black/20 grid place-items-center p-4 select-none" onClick={stop} onDoubleClick={stop} onMouseDown={stop} onPointerDown={stop} onPaste={stop} onCopy={stop} onContextMenu={(e) => (e.preventDefault(), stop(e))} onKeyDown={keys} onKeyUp={stop}>
      <div ref={box} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title} data-ref="open-file" className="w-full max-w-[780px] h-[520px] max-h-full flex flex-col bg-white text-[#1a1a1a] text-[12.5px] rounded-lg overflow-hidden border border-[#b5b5b5] shadow-[0_24px_64px_rgba(0,0,0,.35)] outline-none">
        <div className="h-9 shrink-0 pl-3 flex items-center gap-2 bg-[#f3f3f3]">
          <FolderArt />
          <span className="text-xs">{title}</span>
          <button onClick={onClose} aria-label="Close" className="ml-auto w-11 h-9 grid place-items-center hover:bg-[#c42b1c] hover:text-white"><X className="w-4 h-4" /></button>
        </div>
        <div className="h-11 shrink-0 flex items-center gap-1 px-2 bg-[#f3f3f3]">
          <button className={nav} disabled={trail.at === 0} onClick={() => setTrail((t) => ({ ...t, at: t.at - 1 }))} aria-label="Back" title="Back"><ArrowLeft className="w-4 h-4" /></button>
          <button className={nav} disabled={trail.at >= trail.list.length - 1} onClick={() => setTrail((t) => ({ ...t, at: t.at + 1 }))} aria-label="Forward" title="Forward"><ArrowRight className="w-4 h-4" /></button>
          <button className={nav} disabled={folder === 'all'} onClick={() => go('all')} aria-label="Up" title="Up to Home"><ArrowUp className="w-4 h-4" /></button>
          <Crumbs folder={folder} onGo={go} />
          <label className="w-48 h-8 px-2 bg-white border border-[#e5e5e5] focus-within:border-b-[#005fb8] rounded flex items-center gap-1.5">
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Search ${folderLabel(folder)}`} aria-label="Search files" className="flex-1 min-w-0 outline-none bg-transparent" />
            <Search className="w-3.5 h-3.5 text-[#767676]" />
          </label>
        </div>
        <div className="h-9 shrink-0 flex items-center px-3 border-b border-[#e5e5e5] text-xs text-[#5c5c5c]">
          {multiple ? 'Hold Ctrl to choose more than one file' : ''}
          <button onClick={() => setView(view === 'details' ? 'icons' : 'details')} aria-label="Change the view" title={view === 'details' ? 'Large icons' : 'Details'} className="ml-auto w-8 h-7 grid place-items-center rounded hover:bg-black/5">
            {view === 'details' ? <LayoutGrid className="w-4 h-4" /> : <List className="w-4 h-4" />}
          </button>
        </div>
        <div className="flex-1 min-h-0 flex">
          <FolderPane folder={folder} onGo={go} className="w-44 hidden sm:block" />
          <div className="flex-1 min-w-0 overflow-y-auto">
            {view === 'details' && (
              <div className={`${cols} sticky top-0 bg-white px-3 h-7 items-center text-[11.5px] text-[#5c5c5c] border-b border-[#e5e5e5]`}>
                {head('name', 'Name')}
                {head('modified', 'Date modified')}
                {head('type', 'Type')}
                {head('size', 'Size', true)}
              </div>
            )}
            {list.length === 0 && <p className="p-6 text-center text-xs text-[#5c5c5c]">{want ? 'No items match your search.' : folder === 'all' && !all ? `No ${kind} on this computer yet. Save one from an email, a site or another app first.` : 'This folder is empty.'}</p>}
            <ul className={view === 'icons' ? 'p-2 grid grid-cols-[repeat(auto-fill,minmax(100px,1fr))] gap-1' : 'py-1'}>
              {list.map((f) => {
                const on = sel.includes(f.name);
                const props = { 'data-file': f.name, title: f.name, 'aria-pressed': on, onClick: (e: React.MouseEvent) => click(f.name, e), onDoubleClick: () => open([f.name]) };
                return (
                  <li key={f.name}>
                    {view === 'icons' ? (
                      <button {...props} className={`w-full p-2 flex flex-col items-center gap-1.5 rounded ${on ? 'bg-[#cce8ff]' : 'hover:bg-[#e5f3ff]'}`}>
                        <FileArt name={f.name} size={44} />
                        <span className="w-full text-[11.5px] leading-tight text-center line-clamp-2 [overflow-wrap:anywhere]">{f.name}</span>
                      </button>
                    ) : (
                      <button {...props} className={`${cols} w-full text-left px-3 h-7 items-center ${on ? 'bg-[#cce8ff]' : 'hover:bg-[#e5f3ff]'}`}>
                        <span className="flex items-center gap-2 min-w-0"><FileArt name={f.name} /><span className="truncate">{f.name}</span></span>
                        <span className="text-[11.5px] text-[#5c5c5c] truncate">{pc.modified(f.name)}</span>
                        <span className="text-[11.5px] text-[#5c5c5c] truncate">{typeOf(f.name)}</span>
                        <span className="text-[11.5px] text-[#5c5c5c] text-right">{sizeLabel(f.size)}</span>
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
        {extra && <div className="shrink-0 px-4 py-2 border-t border-[#e5e5e5]">{extra}</div>}
        <div className="shrink-0 px-4 py-3 border-t border-[#e5e5e5] bg-[#f3f3f3] space-y-2">
          <form onSubmit={(e) => (e.preventDefault(), open())} className="flex items-center gap-2">
            <label htmlFor="open-file-name" className="shrink-0">File name:</label>
            <input id="open-file-name" value={typed} onChange={(e) => (setTyped(e.target.value), setSel([]), setError(''))} autoComplete="off" className="flex-1 min-w-0 h-8 px-2 bg-white border border-[#d1d1d1] rounded outline-none focus:border-[#005fb8]" />
            <select value={all ? 'all' : 'kind'} onChange={(e) => (setAll(e.target.value === 'all'), pick([]))} aria-label="File type" className="w-44 h-8 px-1.5 bg-white border border-[#d1d1d1] rounded">
              <option value="kind">{kind}</option>
              {others && <option value="all">All files (*.*)</option>}
            </select>
            <button type="submit" className="h-8 min-w-[80px] px-3 rounded bg-[#005fb8] hover:bg-[#0a6cc7] text-white" data-ref="open-file-ok">{action}</button>
            <button type="button" onClick={onClose} className="h-8 min-w-[80px] px-3 rounded border border-[#d1d1d1] bg-white hover:bg-[#f9f9f9]">Cancel</button>
          </form>
          {error && <p role="alert" className="text-xs text-[#b3261e]">{error}</p>}
        </div>
      </div>
    </div>,
    top && top !== document.documentElement ? top : document.body
  );
};

// Where you are, as the address bar shows it
export const Crumbs: React.FC<{ folder: Folder; onGo: (f: Folder) => void }> = ({ folder, onGo }) => {
  const here = FOLDERS.find((f) => f.id === folder)!;
  return (
    <div className="flex-1 min-w-0 h-8 px-2 bg-white border border-[#e5e5e5] rounded flex items-center gap-1 text-[12.5px]">
      <here.Icon className="w-4 h-4 shrink-0" style={{ color: here.tint }} />
      <ChevronRight className="w-3.5 h-3.5 shrink-0 text-[#767676]" />
      <button onClick={() => onGo('all')} className="px-1 rounded hover:bg-black/5">Home</button>
      {folder !== 'all' && (
        <>
          <ChevronRight className="w-3.5 h-3.5 shrink-0 text-[#767676]" />
          <span className="px-1 truncate">{here.label}</span>
        </>
      )}
    </div>
  );
};

// The folders down the side
export const FolderPane: React.FC<{ folder: Folder; onGo: (f: Folder) => void; className?: string }> = ({ folder, onGo, className = 'w-48' }) => (
  <nav className={`${className} shrink-0 border-r border-[#e5e5e5] py-2 overflow-y-auto`} aria-label="Folders">
    {FOLDERS.map((f) => (
      <React.Fragment key={f.id}>
        <button onClick={() => onGo(f.id)} aria-current={folder === f.id || undefined} className={`relative w-[calc(100%-8px)] mx-1 h-8 px-3 rounded text-left text-xs flex items-center gap-2.5 ${folder === f.id ? 'bg-[#e9e9e9]' : 'hover:bg-black/5'}`}>
          {folder === f.id && <span className="absolute left-0 h-4 w-[3px] rounded-full bg-[#005fb8]" />}
          <f.Icon className="w-4 h-4 shrink-0" style={{ color: f.tint }} />
          <span className="truncate">{f.label}</span>
        </button>
        {f.id === 'all' && <div className="mx-3 my-1.5 border-t border-[#e5e5e5]" />}
      </React.Fragment>
    ))}
  </nav>
);
