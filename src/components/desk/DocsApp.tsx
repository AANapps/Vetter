import React, { useEffect, useRef, useState } from 'react';
import { AlignCenter, AlignLeft, AlignRight, Baseline, Bold, Copy, FilePlus2, Highlighter, IndentDecrease, IndentIncrease, Italic, Link2, List, ListOrdered, Mail, Redo2, RemoveFormatting, Save, Strikethrough, Table2, Underline, Undo2, X } from 'lucide-react';
import { CaseFile } from '../../types';
import { cleanHtml, fileKind, freeName, gridFromClipboard, gridToHtml, htmlToText } from '../../lib/deskData';
import { Confirm, DeskCtx, Menu, Modal, accent, btn, input, primary } from './shared';

const clean = (html: string) => cleanHtml(html, true, true);
const COLOURS = [['Black', '#000000'], ['Grey', '#5f6368'], ['Red', '#c5221f'], ['Orange', '#b45309'], ['Green', '#137333'], ['Blue', '#1a73e8'], ['Purple', '#8430ce']];
const MARKERS = [['None', 'transparent'], ['Yellow', '#fff475'], ['Green', '#ccff90'], ['Blue', '#a7ffeb'], ['Pink', '#fdcfe8']];

// Word/Google Docs: documents are files (".docx", kept as HTML) so they can be attached to emails, shared in chat and
// marked by their words. Pasting cells from Spreadsheet, a table from a web page or a CSV's lines makes a real table.
export const DocsApp: React.FC<{ ctx: DeskCtx; focus?: string | null }> = ({ ctx, focus }) => {
  const docs = ctx.files.filter((f) => fileKind(f.name) === 'doc');
  const [name, setName] = useState<string | null>(focus ?? null);
  useEffect(() => {
    if (focus) setName(focus);
  }, [focus]);
  const doc = docs.find((d) => d.name === name);
  return doc ? (
    <Editor key={doc.name} ctx={ctx} doc={doc} onClose={() => setName(null)} onRename={setName} onOpen={setName} />
  ) : (
    <div className="h-full overflow-y-auto bg-white text-[13px]" data-ref="docs">
      <div className="h-14 px-4 flex items-center gap-3 border-b border-slate-200">
        <span className="w-7 h-9 shrink-0 rounded-sm bg-[#4285f4] relative grid place-items-center" aria-hidden="true"><span className="w-3.5 space-y-[3px]"><span className="block h-[2px] bg-white" /><span className="block h-[2px] bg-white" /><span className="block h-[2px] bg-white w-2/3" /></span></span>
        <span className="text-[20px] text-[#444746]">Docs</span>
      </div>
      {/* Start a new document */}
      <div className="bg-[#f1f3f4] py-5">
        <div className="max-w-3xl mx-auto px-6">
          <div className="text-[15px] text-[#202124] mb-3">Start a new document</div>
          <button
            className="text-left group"
            onClick={() => {
              const n = freeName('Untitled document.docx', ctx.files.map((f) => f.name));
              ctx.saveFile({ name: n, content: '<p></p>' }, '');
              setName(n);
            }}
            data-ref="docs-new"
          >
            <span className="w-32 h-40 bg-white border border-[#dadce0] rounded group-hover:border-[#4285f4] grid place-items-center">
              <FilePlus2 className="w-10 h-10 text-[#4285f4]" strokeWidth={1.5} />
            </span>
            <span className="block mt-1.5 text-[13px] text-[#202124]">Blank document</span>
          </button>
        </div>
      </div>
      <div className="max-w-3xl mx-auto p-6 space-y-4">
        <div className="text-[15px] font-medium text-[#202124]">Recent documents</div>
        {docs.length === 0 && <p className="text-xs text-slate-500">No documents yet. Start a blank one.</p>}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {docs.map((d) => (
            <button key={d.name} onClick={() => setName(d.name)} className="text-left group">
              <div className="h-44 bg-white border border-[#dadce0] rounded group-hover:border-[#4285f4] p-3 overflow-hidden text-[7px] leading-tight text-slate-500 whitespace-pre-wrap">{htmlToText(d.content).slice(0, 600)}</div>
              <div className="mt-1 text-xs font-medium text-slate-800 truncate">{d.name}</div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};

const Editor: React.FC<{ ctx: DeskCtx; doc: CaseFile; onClose: () => void; onRename: (n: string) => void; onOpen: (n: string) => void }> = ({ ctx, doc, onClose, onRename, onOpen }) => {
  const ref = useRef<HTMLDivElement>(null);
  const [title, setTitle] = useState(doc.name.replace(/\.(docx?|html?)$/i, ''));
  const [dirty, setDirty] = useState(false);
  const [words, setWords] = useState(0);
  useEffect(() => {
    if (ref.current) ref.current.innerHTML = clean(doc.content);
    count();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const count = () => setWords((htmlToText(ref.current?.innerHTML ?? '').match(/\S+/g) ?? []).length);
  const html = () => clean(ref.current?.innerHTML ?? '');
  const save = (quiet = false) => {
    const n = `${title.trim() || 'Untitled document'}.docx`;
    if (n !== doc.name && ctx.files.some((f) => f.name === n)) return void ctx.toast(`There's already a file called ${n}.`);
    ctx.saveFile({ name: n, content: html() }, quiet ? '' : undefined, doc.name);
    if (n !== doc.name) onRename(n);
    setDirty(false);
    return n;
  };
  // Saves on its own a moment after typing stops, as online editors do
  useEffect(() => {
    if (!dirty) return;
    const t = setTimeout(() => save(true), 1500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dirty, words]);
  const exec = (cmd: string, arg?: string) => {
    ref.current?.focus();
    document.execCommand(cmd, false, arg);
    setDirty(true);
    count();
  };
  // Colours and alignment are kept as styles; the rest as plain tags
  const styled = (cmd: string, arg?: string) => {
    document.execCommand('styleWithCSS', false, 'true');
    exec(cmd, arg);
    document.execCommand('styleWithCSS', false, 'false');
  };
  const [zoom, setZoom] = useState(100);
  const [outline, setOutline] = useState(false);
  const [heads, setHeads] = useState<{ level: number; text: string }[]>([]);
  const [spell, setSpell] = useState(true);
  const [box, setBox] = useState<'find' | 'count' | 'link' | 'delete' | null>(null);
  const [find, setFind] = useState({ what: '', with: '' });
  const [href, setHref] = useState('');
  const kept = useRef<Range | null>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (outline) setHeads([...(ref.current?.querySelectorAll('h1,h2,h3') ?? [])].map((h) => ({ level: Number(h.tagName[1]), text: h.textContent ?? '' })));
  }, [outline, words, dirty]);
  // A box over the page takes the cursor: where it was is kept, and put back before the change
  const keep = () => {
    const s = window.getSelection();
    kept.current = s?.rangeCount && ref.current?.contains(s.anchorNode) ? s.getRangeAt(0).cloneRange() : null;
  };
  const back = () => {
    ref.current?.focus();
    const s = window.getSelection();
    if (s && kept.current) (s.removeAllRanges(), s.addRange(kept.current));
  };
  const addLink = () => {
    const url = /^(https?:\/\/|mailto:)/i.test(href.trim()) ? href.trim() : /@/.test(href) ? `mailto:${href.trim()}` : `https://${href.trim()}`;
    setBox(null);
    back();
    if (window.getSelection()?.isCollapsed) exec('insertHTML', `<a href="${url.replace(/"/g, '&quot;')}">${href.trim().replace(/</g, '&lt;')}</a>`);
    else exec('createLink', url);
    setHref('');
  };
  const matches = () => {
    const w = find.what.toLowerCase();
    return w ? (ref.current?.innerText ?? '').toLowerCase().split(w).length - 1 : 0;
  };
  const findNext = () => {
    const finder = window as unknown as { find: (t: string, c?: boolean, b?: boolean, wrap?: boolean) => boolean };
    const s = window.getSelection();
    if (!s?.anchorNode || !ref.current?.contains(s.anchorNode)) {
      const r = document.createRange();
      r.setStart(ref.current!, 0);
      (s?.removeAllRanges(), s?.addRange(r));
    }
    // The browser looks over the whole screen: only a match in the document counts
    if (find.what && matches()) for (let i = 0; i < 40 && finder.find(find.what, false, false, true); i++) if (ref.current?.contains(window.getSelection()?.anchorNode ?? null)) break;
    s?.anchorNode?.parentElement?.scrollIntoView({ block: 'center' });
  };
  const replaceAll = () => {
    if (!find.what || !ref.current) return;
    const re = new RegExp(find.what.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
    let n = 0;
    const walk = document.createTreeWalker(ref.current, NodeFilter.SHOW_TEXT);
    for (let t = walk.nextNode(); t; t = walk.nextNode()) t.textContent = (t.textContent ?? '').replace(re, () => (n++, find.with));
    if (n) (setDirty(true), count());
    ctx.toast(n ? `${n} replaced` : `“${find.what}” isn’t in this document`);
  };
  // The table cell the cursor is in, for adding and taking away rows and columns
  const cellNow = () => {
    const at = window.getSelection()?.anchorNode;
    const cell = (at instanceof Element ? at : at?.parentElement)?.closest('td,th') as HTMLTableCellElement | null;
    return cell && ref.current?.contains(cell) ? cell : null;
  };
  const table = (what: 'row' | 'col' | 'delrow' | 'delcol' | 'del') => {
    const cell = cellNow();
    const t = cell?.closest('table');
    if (!cell || !t) return ctx.toast('Click in a table first.');
    const row = cell.parentElement as HTMLTableRowElement;
    const at = cell.cellIndex;
    if (what === 'row') {
      const made = document.createElement('tr');
      [...row.cells].forEach(() => (made.appendChild(document.createElement('td')).innerHTML = '<br>'));
      if (row.closest('thead')) (t.tBodies[0] ?? t.appendChild(document.createElement('tbody'))).prepend(made);
      else row.after(made);
    } else if (what === 'col') [...t.rows].forEach((r) => {
        const c = document.createElement(r.cells[at]?.tagName.toLowerCase() ?? 'td');
        c.innerHTML = '<br>';
        r.cells[Math.min(at, r.cells.length - 1)]?.after(c);
      });
    else if (what === 'del' || (what === 'delrow' && t.rows.length === 1) || (what === 'delcol' && row.cells.length === 1)) t.remove();
    else if (what === 'delrow') row.remove();
    else [...t.rows].forEach((r) => r.cells[at]?.remove());
    setDirty(true);
    count();
  };
  const copyText = async (cut = false) => {
    try {
      await navigator.clipboard.writeText(window.getSelection()?.toString() || htmlToText(html()));
      if (cut) exec('delete');
      else ctx.toast('Copied');
    } catch {
      ctx.toast('Copy was blocked: select the text and press Ctrl+C.');
    }
  };
  const makeNew = (n: string, content: string) => {
    save(true);
    const free = freeName(n, ctx.files.map((f) => f.name));
    ctx.saveFile({ name: free, content }, '');
    onOpen(free);
  };
  const selected = () => (window.getSelection()?.toString().match(/\S+/g) ?? []).length;
  const today = () => new Date(ctx.cfg.work?.calendar?.today ?? Date.now()).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  const menus: { label: string; items: React.ComponentProps<typeof Menu>['items'] }[] = [
    {
      label: 'File',
      items: [
        { label: 'New document', onPick: () => makeNew('Untitled document.docx', '<p></p>') },
        { label: 'Open…', onPick: () => (save(true), onClose()) },
        { label: 'Make a copy', onPick: () => makeNew(`Copy of ${doc.name}`, html()) },
        { label: 'Save', keys: 'Ctrl+S', onPick: () => void save(), line: true },
        { label: 'Save as text', onPick: () => ctx.saveFile({ name: `${title.trim() || 'Untitled document'}.txt`, content: htmlToText(html()) }) },
        { label: 'Rename', onPick: () => titleRef.current?.select() },
        { label: 'Email as attachment', onPick: () => { const n = save(true); if (n) ctx.emailFile(n); } },
        { label: 'Move to bin', onPick: () => setBox('delete'), off: !(ctx.state.myFiles ?? []).some((f) => f.name === doc.name), line: true },
      ],
    },
    {
      label: 'Edit',
      items: [
        { label: 'Undo', keys: 'Ctrl+Z', onPick: () => exec('undo') },
        { label: 'Redo', keys: 'Ctrl+Y', onPick: () => exec('redo') },
        { label: 'Cut', keys: 'Ctrl+X', onPick: () => void copyText(true), off: !selected(), line: true },
        { label: 'Copy', keys: 'Ctrl+C', onPick: () => void copyText() },
        { label: 'Select all', keys: 'Ctrl+A', onPick: () => exec('selectAll') },
        { label: 'Find and replace', keys: 'Ctrl+H', onPick: () => setBox('find'), line: true },
      ],
    },
    {
      label: 'View',
      items: [
        { label: 'Outline', ticked: outline, onPick: () => setOutline(!outline) },
        ...[75, 100, 125, 150].map((z, i) => ({ label: `${z}%`, ticked: zoom === z, onPick: () => setZoom(z), line: i === 0 })),
      ],
    },
    {
      label: 'Insert',
      items: [
        ...[[2, 2], [3, 3], [4, 5]].map(([c, r]) => ({ label: `Table ${c} × ${r}`, onPick: () => exec('insertHTML', gridToHtml([Array.from({ length: c }, (_, i) => `Column ${i + 1}`), ...Array.from({ length: r - 1 }, () => new Array(c).fill(''))]) + '<p></p>') })),
        { label: 'Link', keys: 'Ctrl+K', onPick: () => (keep(), setBox('link')), line: true },
        { label: 'Horizontal line', onPick: () => exec('insertHTML', '<hr><p></p>') },
        { label: 'Date', onPick: () => exec('insertText', today()) },
      ],
    },
    {
      label: 'Format',
      items: [
        { label: 'Bold', keys: 'Ctrl+B', onPick: () => exec('bold') },
        { label: 'Italic', keys: 'Ctrl+I', onPick: () => exec('italic') },
        { label: 'Underline', keys: 'Ctrl+U', onPick: () => exec('underline') },
        { label: 'Strikethrough', onPick: () => exec('strikeThrough') },
        { label: 'Align left', onPick: () => styled('justifyLeft'), line: true },
        { label: 'Align centre', onPick: () => styled('justifyCenter') },
        { label: 'Align right', onPick: () => styled('justifyRight') },
        { label: 'Add a row below', onPick: () => table('row'), line: true },
        { label: 'Add a column right', onPick: () => table('col') },
        { label: 'Delete row', onPick: () => table('delrow') },
        { label: 'Delete column', onPick: () => table('delcol') },
        { label: 'Delete table', onPick: () => table('del') },
        { label: 'Clear formatting', onPick: () => (exec('removeFormat'), exec('formatBlock', 'P')), line: true },
      ],
    },
    {
      label: 'Tools',
      items: [
        { label: 'Word count', keys: 'Ctrl+Shift+C', onPick: () => setBox('count') },
        { label: 'Underline spelling mistakes', ticked: spell, onPick: () => setSpell(!spell) },
      ],
    },
  ];
  const onPaste = (e: React.ClipboardEvent) => {
    const text = e.clipboardData.getData('text/plain');
    const rich = e.clipboardData.getData('text/html');
    const g = gridFromClipboard(text, rich);
    e.preventDefault();
    if (g && (text.includes('\t') || /<table/i.test(rich) || g.length > 1)) exec('insertHTML', gridToHtml(g) + '<p></p>');
    else if (rich) exec('insertHTML', clean(rich));
    else exec('insertText', text);
  };
  const tool = (label: string, Icon: React.ComponentType<{ className?: string }>, run: () => void) => (
    <button onMouseDown={(e) => e.preventDefault()} onClick={run} title={label} aria-label={label} className="w-7 h-7 grid place-items-center rounded hover:bg-[#dde3ea] text-[#444746]">
      <Icon className="w-4 h-4" />
    </button>
  );
  return (
    <div className="h-full flex flex-col bg-[#f9fbfd] text-[13px]" data-ref="docs-editor" style={accent('#0b57d0', '#d3e3fd')}>
      <div className="shrink-0 px-3 pt-2 pb-2 space-y-1.5">
        <div className="flex items-center gap-2">
          <button onClick={() => (save(true), onClose())} title="Back to documents" aria-label="Back to documents">
            <span className="w-7 h-9 shrink-0 rounded-sm bg-[#4285f4] relative grid place-items-center" aria-hidden="true"><span className="w-3.5 space-y-[3px]"><span className="block h-[2px] bg-white" /><span className="block h-[2px] bg-white" /><span className="block h-[2px] bg-white w-2/3" /></span></span>
          </button>
          <div className="min-w-0 flex-1">
          <input ref={titleRef} value={title} onChange={(e) => (setTitle(e.target.value), setDirty(true))} onBlur={() => save(true)} className="h-7 px-1.5 text-[18px] text-[#1f1f1f] rounded hover:ring-1 hover:ring-slate-300 focus:ring-2 focus:ring-[#0b57d0]/40 outline-none w-full max-w-md" aria-label="Document name" data-ref="docs-title" />
            <div className="flex text-[13px] text-[#444746]" data-ref="docs-menus">{menus.map((m) => <Menu key={m.label} label={m.label} items={m.items} />)}</div>
          </div>
          <span className="text-[11px] text-[#444746]">{dirty ? 'Saving…' : 'Saved to Files'}</span>
          <button className="h-9 px-5 rounded-full bg-[#c2e7ff] hover:bg-[#b3dcf7] text-[#001d35] text-[13px] font-medium inline-flex items-center gap-1.5" onClick={() => save()} title="Save (Ctrl+S)">
            <Save className="w-4 h-4" />
            Save
          </button>
          <button
            className={btn}
            onClick={() => {
              const n = save(true);
              if (n) ctx.emailFile(n);
            }}
            title="Save, and attach it to an email"
          >
            <Mail className="w-3.5 h-3.5" />
            Email
          </button>
          <button
            className={btn}
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(htmlToText(html()));
                ctx.toast('Copied the text. Paste it into an email or chat.');
              } catch {
                ctx.toast('Copy was blocked: select the text and press Ctrl+C.');
              }
            }}
          >
            <Copy className="w-3.5 h-3.5" />
            Copy text
          </button>
        </div>
        <div className="flex items-center gap-0.5 h-10 px-2 rounded-full bg-[#edf2fa]">
          {tool('Undo', Undo2, () => exec('undo'))}
          {tool('Redo', Redo2, () => exec('redo'))}
          <span className="w-px h-5 bg-[#c7c7c7] mx-1" />
          <select onChange={(e) => (exec('formatBlock', e.target.value), (e.target.value = ''))} defaultValue="" className="w-32 h-7 px-2 rounded bg-transparent hover:bg-[#dde3ea] text-[13px] text-[#444746] outline-none" aria-label="Style">
            <option value="" disabled>
              Style
            </option>
            <option value="P">Normal text</option>
            <option value="H1">Heading 1</option>
            <option value="H2">Heading 2</option>
            <option value="H3">Heading 3</option>
            <option value="BLOCKQUOTE">Quote</option>
          </select>
          {tool('Bold (Ctrl+B)', Bold, () => exec('bold'))}
          {tool('Italic (Ctrl+I)', Italic, () => exec('italic'))}
          {tool('Underline (Ctrl+U)', Underline, () => exec('underline'))}
          {tool('Strikethrough', Strikethrough, () => exec('strikeThrough'))}
          <Menu label="Text colour" className="w-7 h-7 grid place-items-center rounded hover:bg-[#dde3ea] text-[#444746]" items={COLOURS.map(([l, c]) => ({ label: l, onPick: () => styled('foreColor', c) }))}><Baseline className="w-4 h-4" /></Menu>
          <Menu label="Highlight" className="w-7 h-7 grid place-items-center rounded hover:bg-[#dde3ea] text-[#444746]" items={MARKERS.map(([l, c]) => ({ label: l, onPick: () => styled('hiliteColor', c) }))}><Highlighter className="w-4 h-4" /></Menu>
          {tool('Link (Ctrl+K)', Link2, () => (keep(), setBox('link')))}
          <span className="w-px h-5 bg-[#c7c7c7] mx-1" />
          {tool('Align left', AlignLeft, () => styled('justifyLeft'))}
          {tool('Align centre', AlignCenter, () => styled('justifyCenter'))}
          {tool('Align right', AlignRight, () => styled('justifyRight'))}
          <span className="w-px h-5 bg-[#c7c7c7] mx-1" />
          {tool('Bulleted list', List, () => exec('insertUnorderedList'))}
          {tool('Numbered list', ListOrdered, () => exec('insertOrderedList'))}
          {tool('Decrease indent', IndentDecrease, () => exec('outdent'))}
          {tool('Increase indent', IndentIncrease, () => exec('indent'))}
          {tool('Insert a table', Table2, () => exec('insertHTML', gridToHtml([['Column 1', 'Column 2', 'Column 3'], ['', '', ''], ['', '', '']]) + '<p></p>'))}
          {tool('Clear formatting', RemoveFormatting, () => (exec('removeFormat'), exec('formatBlock', 'P')))}
          <button onClick={() => setBox('count')} className="ml-auto px-2 h-7 rounded hover:bg-[#dde3ea] text-[11px] text-[#444746] tabular-nums whitespace-nowrap">{words} words</button>
        </div>
      </div>
      <div className="relative flex-1 min-h-0 flex border-t border-[#dadce0]">
      {outline && (
        <nav className="w-52 shrink-0 p-4 overflow-y-auto text-[13px]" aria-label="Outline">
          <div className="mb-2 flex items-center font-medium text-[#444746]">Outline<button onClick={() => setOutline(false)} aria-label="Close outline" className="ml-auto w-6 h-6 grid place-items-center rounded hover:bg-black/5"><X className="w-3.5 h-3.5" /></button></div>
          {heads.map((h, i) => (
            <button key={i} onClick={() => ref.current?.querySelectorAll('h1,h2,h3')[i]?.scrollIntoView({ behavior: 'smooth' })} style={{ paddingLeft: h.level * 10 - 6 }} className="w-full py-1 text-left rounded hover:bg-black/5 truncate">{h.text || '(empty heading)'}</button>
          ))}
          {!heads.length && <p className="text-xs text-[#5f6368]">Headings you add appear here.</p>}
        </nav>
      )}
      {box === 'find' && (
        <div className="absolute right-5 top-3 z-20 w-80 p-3 space-y-2 bg-white border border-[#dadce0] rounded-lg shadow-lg" role="dialog" aria-label="Find and replace">
          <div className="flex items-center font-medium">Find and replace<button onClick={() => setBox(null)} aria-label="Close" className="ml-auto w-6 h-6 grid place-items-center rounded hover:bg-black/5"><X className="w-4 h-4" /></button></div>
          <input autoFocus value={find.what} onChange={(e) => setFind({ ...find, what: e.target.value })} onKeyDown={(e) => e.key === 'Enter' && findNext()} placeholder="Find" aria-label="Find" className={input} />
          <input value={find.with} onChange={(e) => setFind({ ...find, with: e.target.value })} placeholder="Replace with" aria-label="Replace with" className={input} />
          <div className="flex items-center gap-2"><span className="text-xs text-[#5f6368]">{find.what ? `${matches()} found` : ''}</span><button onClick={findNext} className={`${btn} ml-auto`}>Next</button><button onClick={replaceAll} className={primary} disabled={!find.what}>Replace all</button></div>
        </div>
      )}
      <div className="flex-1 min-w-0 overflow-y-auto py-4">
        <div
          ref={ref}
          contentEditable
          suppressContentEditableWarning
          onInput={() => (setDirty(true), count())}
          onPaste={onPaste}
          onKeyDown={(e) => {
            const k = e.key.toLowerCase();
            if (e.key === 'Tab') {
              // Tab moves between a table's cells, and indents a list
              e.preventDefault();
              const cell = cellNow();
              if (!cell) return exec(e.shiftKey ? 'outdent' : 'indent');
              const cells = [...cell.closest('table')!.querySelectorAll('td,th')];
              const next = cells[cells.indexOf(cell) + (e.shiftKey ? -1 : 1)];
              if (next) window.getSelection()?.selectAllChildren(next);
              else if (!e.shiftKey) table('row');
              return;
            }
            if (!(e.ctrlKey || e.metaKey) || !['s', 'k', 'h', 'f'].includes(k)) return;
            e.preventDefault();
            if (k === 's') save();
            else if (k === 'k') (keep(), setBox('link'));
            else setBox('find');
          }}
          spellCheck={spell}
          className="desk-doc mx-auto w-[min(760px,calc(100%-2rem))] min-h-[980px] bg-white shadow-[0_1px_3px_rgba(60,64,67,.15)] border border-[#dadce0] px-[72px] py-[72px] outline-none text-[14.5px] leading-[1.5] text-black select-text" style={{ fontFamily: 'Arial, Helvetica, sans-serif', zoom: zoom / 100 }}
          aria-label="Document"
          data-ref="docs-body"
        />
      </div>
      </div>
      {box === 'count' && (
        <Modal title="Word count" onClose={() => setBox(null)}>
          {[
            ['Words', words],
            ['Characters', htmlToText(html()).length],
            ['Characters without spaces', htmlToText(html()).replace(/\s/g, '').length],
            ['Pages', Math.max(1, Math.ceil(words / 450))],
          ].map(([l, n]) => (
            <div key={l} className="flex justify-between"><span>{l}</span><span className="tabular-nums">{n}</span></div>
          ))}
        </Modal>
      )}
      {box === 'link' && (
        <Modal title="Link" onClose={() => setBox(null)} footer={<button className={primary} disabled={!href.trim()} onClick={addLink}>Add link</button>}>
          <input autoFocus value={href} onChange={(e) => setHref(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && href.trim() && addLink()} placeholder="Web or email address" aria-label="Address" className={input} />
        </Modal>
      )}
      {box === 'delete' && <Confirm title="Move to bin?" text={`${doc.name} goes to the Recycle Bin.`} yes="Move to bin" onClose={() => setBox(null)} onYes={() => (ctx.removeFile(doc.name), onClose())} />}
      <style>{`.desk-doc h1{font-size:1.6em;font-weight:700;margin:.6em 0 .3em}.desk-doc h2{font-size:1.3em;font-weight:700;margin:.6em 0 .3em}.desk-doc h3{font-size:1.1em;font-weight:600;margin:.5em 0 .2em}.desk-doc p{margin:.35em 0}.desk-doc ul{list-style:disc;padding-left:1.6em}.desk-doc ol{list-style:decimal;padding-left:1.6em}.desk-doc a{color:#1155cc;text-decoration:underline}.desk-doc hr{margin:1em 0;border-color:#cbd5e1}.desk-doc blockquote{border-left:3px solid #cbd5e1;padding-left:.8em;color:#475569}.desk-doc table{border-collapse:collapse;margin:.5em 0;width:100%}.desk-doc td,.desk-doc th{border:1px solid #cbd5e1;padding:4px 8px;min-width:40px;text-align:left}.desk-doc th{background:#f1f5f9;font-weight:600}`}</style>
    </div>
  );
};
