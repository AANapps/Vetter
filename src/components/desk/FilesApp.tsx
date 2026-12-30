import React, { useEffect, useRef, useState } from 'react';
import { ArrowDownUp, ArrowLeft, ArrowRight, ArrowUp, ChevronDown, ChevronRight, ChevronUp, Copy, CopyPlus, FilePlus2, FileSpreadsheet, FileText, FolderOpen, Home, Image, LayoutGrid, List, Mail, PanelRight, Pencil, RotateCw, Search, Trash2, X } from 'lucide-react';
import { CaseFile } from '../../types';
import { hasApp } from '../../lib/desktop';
import { cleanHtml, copyGrid, fileGrid, fileKind, freeName } from '../../lib/deskData';
import { DeskCtx, Menu, accent } from './shared';

// Command-bar buttons, flat until hovered
const btn = 'h-8 px-2.5 rounded hover:bg-black/5 text-xs text-[#1a1a1a] inline-flex items-center gap-1.5 disabled:opacity-40';
// A file's type and size, as the Details view lists them
const TYPES: Record<string, string> = { csv: 'CSV file', doc: 'Document', image: 'Image', text: 'Text file', other: 'File' };
const typeOf = (name: string) => (/\.pbix$/i.test(name) ? 'BI report' : TYPES[fileKind(name)] ?? 'File');
// A picture, whatever the file is called: an image, or a saved BI report
const isPicture = (f: CaseFile) => /^\s*<svg/i.test(f.content);
const sizeOf = (f: CaseFile) => `${Math.max(1, Math.ceil(f.content.length / 1024)).toLocaleString('en-GB')} KB`;

export type Folder = 'all' | 'mine' | 'shared' | 'attachments' | 'downloads';

// Which app opens which kind of file, among the apps on this desktop
const OPENERS: { app: string; label: string; kinds: string[] }[] = [
  { app: 'sheet', label: 'Spreadsheet', kinds: ['csv'] },
  { app: 'sql', label: 'Database', kinds: ['csv'] },
  { app: 'bi', label: 'BI report', kinds: ['csv'] },
  { app: 'docs', label: 'Docs', kinds: ['doc'] },
];

// File Explorer: the computer's files by where they came from, a preview of each (tables, documents, images, text), and
// what can be done with them: open in another app, copy as a table, attach (from Mail or Chat),
// and for their own files rename and delete. Nothing goes to or comes from the candidate's own computer: the browser's file
// windows take them out of the test (user, 2026-12-30)
type SortKey = 'name' | 'type' | 'size';
const FOLDERS: { id: Folder; label: string }[] = [
  { id: 'all', label: 'All files' },
  { id: 'mine', label: 'My files' },
  { id: 'shared', label: 'Shared with me' },
  { id: 'attachments', label: 'Attachments' },
  { id: 'downloads', label: 'Downloads' },
];

export const FilesApp: React.FC<{ ctx: DeskCtx; focus: string | null; origin: (f: CaseFile) => Folder }> = ({ ctx, focus, origin }) => {
  // The folders been through, for back and forward
  const [trail, setTrail] = useState<{ list: Folder[]; at: number }>({ list: ['all'], at: 0 });
  const folder = trail.list[trail.at];
  const [sel, setSel] = useState<string | null>(focus ?? ctx.files[0]?.name ?? null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({ key: 'name', desc: false });
  const [view, setView] = useState<'details' | 'icons'>('details');
  const [preview, setPreview] = useState(true);
  const [spin, setSpin] = useState(false);
  const [menu, setMenu] = useState<{ x: number; y: number; name: string } | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const go = (f: Folder) => {
    if (f !== folder) setTrail((t) => ({ list: [...t.list.slice(0, t.at + 1), f], at: t.at + 1 }));
    setQ('');
  };
  useEffect(() => {
    if (focus) (setSel(focus), go('all'), setPreview(true));
  }, [focus]);
  useEffect(() => {
    if (!menu) return;
    const shut = () => setMenu(null);
    window.addEventListener('click', shut);
    return () => window.removeEventListener('click', shut);
  }, [menu]);
  const want = q.trim().toLowerCase();
  const value = (f: CaseFile) => (sort.key === 'name' ? f.name.toLowerCase() : sort.key === 'type' ? typeOf(f.name) : f.content.length);
  const list = ctx.files
    // A search looks in names and in what's written in them, as File Explorer's does
    .filter((f) => (folder === 'all' || origin(f) === folder) && (!want || f.name.toLowerCase().includes(want) || (!isPicture(f) && f.content.toLowerCase().includes(want))))
    .sort((a, b) => {
      const [x, y] = [value(a), value(b)];
      return (sort.desc ? -1 : 1) * (typeof x === 'number' ? x - (y as number) : x.localeCompare(y as string, undefined, { numeric: true }));
    });
  const file = ctx.files.find((f) => f.name === sel);
  const mine = (f: CaseFile) => !ctx.readOnly && (ctx.state.myFiles ?? []).some((x) => x.name === f.name);
  const here = FOLDERS.find((f) => f.id === folder)!.label;
  const icon = (n: string, size = 'w-4 h-4') => {
    const k = fileKind(n);
    return k === 'csv' ? <FileSpreadsheet className={`${size} text-emerald-700 shrink-0`} /> : k === 'doc' ? <FileText className={`${size} text-sky-700 shrink-0`} /> : k === 'image' ? <Image className={`${size} text-violet-600 shrink-0`} /> : <FileText className={`${size} text-slate-500 shrink-0`} />;
  };
  const opener = (f: CaseFile) => OPENERS.find((o) => o.kinds.includes(fileKind(f.name)) && hasApp(ctx.cfg, o.app))?.app;
  const openIt = (f: CaseFile) => (opener(f) ? ctx.openFile(f.name, opener(f)) : (setSel(f.name), setPreview(true)));
  const names = ctx.files.map((f) => f.name);
  const make = (name: string, content: string, app?: string) => {
    const n = freeName(name, names);
    ctx.saveFile({ name: n, content }, '');
    if (app) return ctx.openFile(n, app);
    setSel(n);
    setPreview(true);
    setRenaming(n);
  };
  const duplicate = (f: CaseFile) => {
    const n = freeName(f.name.replace(/(\.[^.]+)?$/, ' - Copy$1'), names);
    ctx.saveFile({ name: n, content: f.content }, `${n} made`);
    setSel(n);
  };
  const remove = (f: CaseFile) => (ctx.removeFile(f.name), setSel(null));
  const copyTable = async (f: CaseFile) => ctx.toast((await copyGrid(fileGrid(f)!)) ? 'Copied as a table. Paste it into Spreadsheet, Docs, Mail or Chat.' : 'Copy was blocked: open it in Spreadsheet instead.');
  const actions = (f: CaseFile) => [
    { label: 'Open', onPick: () => openIt(f) },
    ...OPENERS.filter((o) => o.kinds.includes(fileKind(f.name)) && hasApp(ctx.cfg, o.app)).map((o) => ({ label: `Open in ${o.label}`, onPick: () => ctx.openFile(f.name, o.app) })),
    ...(fileGrid(f) ? [{ label: 'Copy table', onPick: () => void copyTable(f) }] : []),
    ...(!ctx.readOnly && hasApp(ctx.cfg, 'mail') ? [{ label: 'Attach to an email', onPick: () => ctx.emailFile(f.name) }] : []),
    ...(ctx.readOnly ? [] : [{ label: 'Make a copy', onPick: () => duplicate(f), line: true }]),
    ...(mine(f) ? [{ label: 'Rename', keys: 'F2', onPick: () => setRenaming(f.name) }, { label: 'Delete', keys: 'Del', onPick: () => remove(f) }] : []),
  ];
  const rename = (f: CaseFile, typed: string) => {
    const v = typed.trim();
    const ext = f.name.match(/\.[^.]+$/)?.[0] ?? '';
    const n = v.endsWith(ext) ? v : `${v}${ext}`;
    setRenaming(null);
    if (!v || n === f.name) return;
    if (names.includes(n)) return ctx.toast(`There's already a file called ${n}.`);
    ctx.saveFile({ name: n, content: f.content }, '', f.name);
    setSel(n);
  };
  const keys = (e: React.KeyboardEvent) => {
    if ((e.target as HTMLElement).closest('input, textarea')) return;
    const at = list.findIndex((f) => f.name === sel);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      setSel(list[Math.max(0, Math.min(list.length - 1, at + (e.key === 'ArrowDown' ? 1 : -1)))]?.name ?? null);
    } else if (e.key === 'Enter' && file) (e.preventDefault(), openIt(file));
    else if (e.key === 'F2' && file && mine(file)) setRenaming(file.name);
    else if (e.key === 'Delete' && file && mine(file)) remove(file);
    else if (e.key === 'Backspace') go('all');
  };
  const nav = 'w-8 h-8 grid place-items-center rounded hover:bg-black/5 text-[#5c5c5c] disabled:opacity-35 disabled:hover:bg-transparent';
  const head = (key: SortKey, label: string, right = false) => (
    <button onClick={() => setSort((s) => ({ key, desc: s.key === key && !s.desc }))} className={`h-full flex items-center gap-1 hover:text-[#1a1a1a] ${right ? 'justify-end' : ''}`}>
      {label}
      {sort.key === key && (sort.desc ? <ChevronDown className="w-3 h-3" /> : <ChevronUp className="w-3 h-3" />)}
    </button>
  );
  const nameBox = (f: CaseFile) => (
    <form onSubmit={(e) => (e.preventDefault(), rename(f, String(new FormData(e.currentTarget).get('n') ?? '')))} className="px-2 py-1">
      <input name="n" autoFocus onFocus={(e) => e.target.select()} defaultValue={f.name.replace(/\.[^.]+$/, '')} onKeyDown={(e) => e.key === 'Escape' && setRenaming(null)} onBlur={(e) => e.currentTarget.form?.requestSubmit()} aria-label="New name" className="w-full h-7 px-2 border border-sky-500 rounded text-xs" />
    </form>
  );
  const onRow = (f: CaseFile) => ({
    onClick: () => setSel(f.name),
    onDoubleClick: () => openIt(f),
    onContextMenu: (e: React.MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
      setSel(f.name);
      const box = root.current!.getBoundingClientRect();
      setMenu({ x: Math.min(e.clientX - box.left, box.width - 230), y: Math.min(e.clientY - box.top, Math.max(0, box.height - 270)), name: f.name });
    },
  });
  const menuFile = ctx.files.find((f) => f.name === menu?.name);
  return (
    <div ref={root} className="relative h-full flex flex-col text-sm bg-white text-[#1a1a1a]" data-ref="files" style={accent('#005fb8', '#cce8ff')} onKeyDown={keys}>
      {/* Address bar: back, forward, up, refresh, where you are, and search */}
      <div className="h-11 shrink-0 flex items-center gap-1 px-2 bg-[#f3f3f3]">
        <button className={nav} disabled={trail.at === 0} onClick={() => setTrail((t) => ({ ...t, at: t.at - 1 }))} aria-label="Back" title="Back"><ArrowLeft className="w-4 h-4" /></button>
        <button className={nav} disabled={trail.at >= trail.list.length - 1} onClick={() => setTrail((t) => ({ ...t, at: t.at + 1 }))} aria-label="Forward" title="Forward"><ArrowRight className="w-4 h-4" /></button>
        <button className={nav} disabled={folder === 'all'} onClick={() => go('all')} aria-label="Up" title="Up to All files"><ArrowUp className="w-4 h-4" /></button>
        <button className={nav} onClick={() => (setSpin(true), setTimeout(() => setSpin(false), 500))} aria-label="Refresh" title="Refresh"><RotateCw className={`w-4 h-4 ${spin ? 'animate-spin' : ''}`} /></button>
        <div className="flex-1 min-w-0 h-8 px-2 bg-white border border-[#e5e5e5] rounded flex items-center gap-1.5 text-[12.5px]">
          <FolderOpen className="w-4 h-4 text-[#e8a33d]" />
          <ChevronRight className="w-3.5 h-3.5 text-[#8a8a8a]" />
          <button onClick={() => go('all')} className="px-1 rounded hover:bg-black/5">This PC</button>
          <ChevronRight className="w-3.5 h-3.5 text-[#8a8a8a]" />
          {here}
        </div>
        <label className="w-56 h-8 px-2 bg-white border border-[#e5e5e5] focus-within:border-b-[#005fb8] rounded flex items-center gap-1.5 text-[12.5px]">
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Search ${here}`} aria-label="Search files" className="flex-1 min-w-0 outline-none bg-transparent" data-ref="files-search" />
          {q ? <button onClick={() => setQ('')} aria-label="Clear search"><X className="w-3.5 h-3.5" /></button> : <Search className="w-3.5 h-3.5 text-[#8a8a8a]" />}
        </label>
      </div>
      {/* Command bar */}
      <div className="h-11 shrink-0 flex items-center gap-1 px-2 border-b border-[#e5e5e5] bg-[#f9f9f9]">
        {!ctx.readOnly && (
          <Menu
            label="New"
            className={btn}
            items={[
              hasApp(ctx.cfg, 'docs') && { label: 'Document', onPick: () => make('New document.docx', '<p></p>', 'docs') },
              { label: 'Text file', onPick: () => make('New text file.txt', '') },
            ]}
          >
            <FilePlus2 className="w-4 h-4 text-[#005fb8]" />
            New
            <ChevronDown className="w-3 h-3" />
          </Menu>
        )}
        <span className="w-px h-6 bg-[#e5e5e5] mx-1" />
        <button className={btn} disabled={!file || ctx.readOnly} onClick={() => file && duplicate(file)} aria-label="Make a copy" title="Make a copy"><CopyPlus className="w-4 h-4" /></button>
        <button className={btn} disabled={!file || !mine(file)} onClick={() => file && setRenaming(file.name)} aria-label="Rename" title={file && !mine(file) ? 'Only your own files can be renamed' : 'Rename (F2)'}><Pencil className="w-4 h-4" /></button>
        {hasApp(ctx.cfg, 'mail') && <button className={btn} disabled={!file || ctx.readOnly} onClick={() => file && ctx.emailFile(file.name)} aria-label="Attach to an email" title="Attach to an email"><Mail className="w-4 h-4" /></button>}
        <button className={btn} disabled={!file || !mine(file)} onClick={() => file && remove(file)} aria-label="Delete" title={file && !mine(file) ? 'Only your own files can be deleted' : 'Delete'}><Trash2 className="w-4 h-4" /></button>
        <span className="w-px h-6 bg-[#e5e5e5] mx-1" />
        <Menu
          label="Sort"
          className={btn}
          items={[
            ...(['name', 'type', 'size'] as const).map((k) => ({ label: k[0].toUpperCase() + k.slice(1), ticked: sort.key === k, onPick: () => setSort((s) => ({ ...s, key: k })) })),
            { label: 'Ascending', line: true, ticked: !sort.desc, onPick: () => setSort((s) => ({ ...s, desc: false })) },
            { label: 'Descending', ticked: sort.desc, onPick: () => setSort((s) => ({ ...s, desc: true })) },
          ]}
        >
          <ArrowDownUp className="w-4 h-4" />
          Sort
        </Menu>
        <Menu
          label="View"
          className={btn}
          items={[
            { label: 'Large icons', ticked: view === 'icons', onPick: () => setView('icons') },
            { label: 'Details', ticked: view === 'details', onPick: () => setView('details') },
          ]}
        >
          {view === 'icons' ? <LayoutGrid className="w-4 h-4" /> : <List className="w-4 h-4" />}
          View
        </Menu>
        <button className={`${btn} ml-auto ${preview ? 'bg-black/5' : ''}`} aria-pressed={preview} onClick={() => setPreview(!preview)}><PanelRight className="w-4 h-4" />Preview</button>
      </div>
      <div className="flex-1 min-h-0 flex">
        <nav className="w-48 shrink-0 border-r border-[#e5e5e5] py-2 bg-[#f9f9f9]" aria-label="Folders">
          <button onClick={() => go('all')} className="w-[calc(100%-8px)] mx-1 h-8 px-2 rounded text-xs flex items-center gap-2 hover:bg-black/5"><Home className="w-4 h-4 text-[#5c5c5c]" />Home</button>
          {FOLDERS.map((f) => (
            <button key={f.id} onClick={() => go(f.id)} className={`w-[calc(100%-8px)] mx-1 h-8 pl-6 pr-2 rounded text-left text-xs flex items-center gap-2 ${folder === f.id ? 'bg-[#e5e5e5]' : 'hover:bg-black/5'}`}>
              <FolderOpen className="w-4 h-4 text-[#e8a33d]" />
              {f.label}
              <span className="ml-auto text-[#5f5f5f]">{f.id === 'all' ? ctx.files.length : ctx.files.filter((x) => origin(x) === f.id).length}</span>
            </button>
          ))}
        </nav>
        <div className={`${preview ? 'w-[340px] shrink-0 border-r border-[#e5e5e5]' : 'flex-1'} overflow-y-auto`}>
          {view === 'details' && list.length > 0 && (
            <div className="sticky top-0 z-[1] bg-white grid grid-cols-[1fr_80px_56px] px-3 h-7 items-center text-[11.5px] text-[#5c5c5c] border-b border-[#e5e5e5]">
              {head('name', 'Name')}
              {head('type', 'Type')}
              {head('size', 'Size', true)}
            </div>
          )}
          {list.length === 0 && <p className="p-4 text-xs text-slate-500">{want ? `Nothing found for “${q.trim()}”.` : 'No files here yet. Attachments you receive, files you download and anything you save or export appear in Files.'}</p>}
          <ul className={view === 'icons' ? 'p-2 grid grid-cols-[repeat(auto-fill,minmax(96px,1fr))] gap-1' : ''}>
            {list.map((f) => (
              <li key={f.name}>
                {renaming === f.name ? (
                  nameBox(f)
                ) : view === 'icons' ? (
                  <button {...onRow(f)} title={f.name} className={`w-full p-2 flex flex-col items-center gap-1.5 rounded ${sel === f.name ? 'bg-[#cce8ff]' : 'hover:bg-[#e5f3ff]'}`}>
                    {icon(f.name, 'w-10 h-10')}
                    <span className="w-full text-[11.5px] leading-tight text-center line-clamp-2 [overflow-wrap:anywhere]">{f.name}</span>
                  </button>
                ) : (
                  <button {...onRow(f)} className={`w-full text-left px-3 h-8 grid grid-cols-[1fr_80px_56px] items-center ${sel === f.name ? 'bg-[#cce8ff]' : 'hover:bg-[#e5f3ff]'}`}>
                    <span className="flex items-center gap-2 min-w-0">
                      {icon(f.name)}
                      <span className="truncate text-[12.5px]">{f.name}</span>
                    </span>
                    <span className="text-[11.5px] text-[#5c5c5c] truncate">{typeOf(f.name)}</span>
                    <span className="text-[11.5px] text-[#5c5c5c] text-right">{sizeOf(f)}</span>
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>
        {preview && (
          <div className="flex-1 min-w-0 flex flex-col">
            {file ? <Preview key={file.name} ctx={ctx} file={file} mine={mine(file)} onCopy={() => void copyTable(file)} /> : <p className="p-4 text-xs text-slate-500">Select a file to preview it.</p>}
          </div>
        )}
      </div>
      <div className="h-6 shrink-0 px-3 flex items-center gap-4 border-t border-[#e5e5e5] bg-[#f3f3f3] text-[11.5px] text-[#5c5c5c]">
        <span>{list.length} item{list.length === 1 ? '' : 's'}</span>
        {file && <span>1 selected · {sizeOf(file)}</span>}
      </div>
      {menu && menuFile && (
        <div role="menu" className="absolute z-40 w-56 py-1 bg-white border border-[#d1d1d1] rounded-md shadow-[0_8px_24px_rgba(0,0,0,.18)] text-[12.5px]" style={{ left: menu.x, top: menu.y }}>
          {actions(menuFile).map((a) => (
            <button key={a.label} role="menuitem" onClick={a.onPick} className="w-full h-7 px-3 flex items-center text-left hover:bg-black/5">
              {a.label}
              {'keys' in a && <span className="ml-auto text-[11px] text-[#767676]">{a.keys}</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

const Preview: React.FC<{ ctx: DeskCtx; file: CaseFile; mine: boolean; onCopy: () => void }> = ({ ctx, file, mine, onCopy }) => {
  const grid = fileGrid(file);
  const kind = fileKind(file.name);
  // Their own text files are typed in where they're shown, as in a notepad, and save as they go
  const editable = mine && !grid && kind !== 'doc' && !isPicture(file);
  return (
    <>
      <div className="shrink-0 flex flex-wrap items-center gap-1.5 px-3 py-2 border-b border-slate-200">
        <span className="text-xs font-semibold text-slate-700 truncate mr-1">{file.name}</span>
        {OPENERS.filter((o) => o.kinds.includes(kind) && hasApp(ctx.cfg, o.app)).map((o) => (
          <button key={o.app} className={btn} onClick={() => ctx.openFile(file.name, o.app)} data-ref={`open-in-${o.app}`}>
            Open in {o.label}
          </button>
        ))}
        {grid && (
          <button className={btn} onClick={onCopy}>
            <Copy className="w-3.5 h-3.5" />
            Copy table
          </button>
        )}
      </div>
      <div className="flex-1 min-h-0 overflow-auto p-4">
        {grid ? (
          <>
            <p className="text-[11px] text-slate-500 mb-1">{Math.max(grid.length - 1, 0)} rows · {grid[0]?.length ?? 0} columns{grid.length > 301 ? ' · first 300 shown' : ''}</p>
            <table className="text-[12.5px] border border-slate-200 select-text">
              <tbody>
                {grid.slice(0, 301).map((r, i) => (
                  <tr key={i} className={i === 0 ? 'bg-slate-50 font-semibold' : ''}>
                    {r.map((c, j) => (
                      <td key={j} className="px-2 py-1 border border-slate-100 whitespace-nowrap">
                        {c}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        ) : kind === 'doc' ? (
          <div className="desk-doc max-w-2xl bg-white border border-slate-200 shadow-sm px-10 py-8 text-[13.5px] leading-relaxed select-text [&_table]:border-collapse [&_td]:border [&_td]:border-slate-300 [&_td]:px-2 [&_th]:border [&_th]:border-slate-300 [&_th]:px-2 [&_h1]:text-xl [&_h1]:font-bold [&_h2]:text-lg [&_h2]:font-bold [&_ul]:list-disc [&_ul]:pl-6 [&_ol]:list-decimal [&_ol]:pl-6" dangerouslySetInnerHTML={{ __html: cleanHtml(file.content, false, true) }} />
        ) : isPicture(file) ? (
          <img alt={file.name} src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(file.content)}`} className="max-w-full border border-slate-200 bg-white" />
        ) : editable ? (
          <textarea value={file.content} onChange={(e) => ctx.saveFile({ name: file.name, content: e.target.value }, '')} aria-label={file.name} placeholder="Type here. It saves as you go." className="w-full h-full min-h-[200px] text-[12.5px] font-mono text-slate-800 outline-none resize-none" data-ref="files-text" />
        ) : (
          <pre className="text-[12.5px] whitespace-pre-wrap font-mono text-slate-800 select-text">{file.content}</pre>
        )}
      </div>
    </>
  );
};
