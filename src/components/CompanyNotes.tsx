import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Bold, Heading1, Heading2, Italic, Link2, List, ListOrdered, NotebookText, Pin, Plus, Redo2, Search, Table2, Trash2, Underline, Undo2, X } from 'lucide-react';
import { cleanHtml, gridFromClipboard, gridToHtml, htmlToText } from '../lib/deskData';
import { CompanyNote, MAX_NOTE, changeNote, createNote, deleteNote, useCompanyNotes } from '../lib/companyNotes';

/**
 * Project manager → Docs & notes: the company's shared pages. The list on the left (pinned first, then the latest
 * changed) with search; the open page on the right, saved as it's typed. Everyone at the company reads and edits.
 */

type Me = { uid: string; name: string };

const STARTERS: { name: string; blurb: string; title: () => string; body: string }[] = [
  { name: 'Blank page', blurb: 'Start from nothing', title: () => '', body: '' },
  {
    name: 'Meeting notes',
    blurb: 'Who came, what was decided, who does what',
    title: () => `Meeting notes, ${new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}`,
    body: '<h2>Who was there</h2><p><br></p><h2>What we talked about</h2><ul><li><br></li></ul><h2>Decisions</h2><ul><li><br></li></ul><h2>Next steps</h2><table><thead><tr><th>What</th><th>Who</th><th>By when</th></tr></thead><tbody><tr><td><br></td><td><br></td><td><br></td></tr></tbody></table><p><br></p>',
  },
  { name: 'How-to guide', blurb: 'Steps anyone can follow', title: () => 'How to ', body: '<h2>When to use this</h2><p><br></p><h2>What you need</h2><ul><li><br></li></ul><h2>Steps</h2><ol><li><br></li></ol><h2>If something goes wrong</h2><p><br></p>' },
  { name: 'Policy', blurb: 'A rule and who it covers', title: () => '', body: '<h2>What this covers</h2><p><br></p><h2>The policy</h2><p><br></p><h2>Who to ask</h2><p><br></p>' },
];

const when = (iso: string) => {
  const d = new Date(iso);
  const time = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  if (d.toDateString() === new Date().toDateString()) return `today at ${time}`;
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', ...(d.getFullYear() !== new Date().getFullYear() && { year: 'numeric' }) });
};
const problem = (e: unknown) => {
  const text = e instanceof Error ? e.message : String(e);
  return /permission/i.test(text) ? 'you don’t have access to do that. Try refreshing the page.' : text;
};

export const CompanyNotes: React.FC<{ businessId: string; company: string; me: Me; canDeleteAny: boolean }> = ({ businessId, company, me, canDeleteAny }) => {
  const { notes, error } = useCompanyNotes(businessId);
  const [openId, setOpenId] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [failed, setFailed] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const open = notes?.find((n) => n.id === openId);
  const term = q.trim().toLowerCase();
  const list = (notes ?? []).filter((n) => !term || `${n.title} ${htmlToText(n.body)}`.toLowerCase().includes(term));

  const start = (s: (typeof STARTERS)[number]) => {
    const at = new Date().toISOString();
    const id = `note-${crypto.randomUUID()}`;
    setFailed(null);
    createNote({ id, businessId, title: s.title(), body: s.body, createdBy: me.uid, createdByName: me.name, createdAt: at, updatedBy: me.uid, updatedByName: me.name, updatedAt: at, rev: 1 }).catch((e) =>
      setFailed(`Couldn’t add the page: ${problem(e)}`)
    );
    setOpenId(id);
    setStarting(false);
    setQ('');
  };
  const pin = (n: CompanyNote) => changeNote(n.id, { pinned: !n.pinned }).catch((e) => setFailed(`Couldn’t pin the page: ${problem(e)}`));

  const starters = (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
      {STARTERS.map((s) => (
        <button key={s.name} onClick={() => start(s)} className="p-4 rounded-xl border border-slate-200 hover:border-indigo-300 hover:bg-indigo-50/40 text-left">
          <span className="block text-sm font-bold text-slate-900">{s.name}</span>
          <span className="block text-xs text-slate-500">{s.blurb}</span>
        </button>
      ))}
    </div>
  );

  return (
    <div className="space-y-4">
      <div className={`flex flex-wrap items-end justify-between gap-3 ${open ? 'hidden md:flex' : ''}`}>
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">Docs &amp; notes</h2>
          <p className="text-sm text-slate-500">Meeting notes, how-tos and policies. Everyone at {company} can read and edit these.</p>
        </div>
        {!!notes?.length && (
          <button onClick={() => (setOpenId(null), setStarting(true))} className="h-9 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold inline-flex items-center gap-1.5">
            <Plus className="w-4 h-4" />
            New page
          </button>
        )}
      </div>
      {(failed || error) && (
        <p role="alert" className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
          {failed ?? `Couldn’t load the pages: ${problem(error)}`}
        </p>
      )}
      {notes === null ? (
        !error && <p className="text-sm text-slate-500">Loading…</p>
      ) : notes.length === 0 ? (
        <section className="p-6 rounded-2xl border border-slate-200 bg-white space-y-4">
          <h3 className="text-sm font-bold text-slate-900">Start your first page</h3>
          {starters}
        </section>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-[17rem_minmax(0,1fr)] gap-4 items-start">
          <div className={`rounded-2xl border border-slate-200 bg-white overflow-hidden ${open || starting ? 'hidden md:block' : ''}`}>
            <div className="p-2 border-b border-slate-100 relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search pages" aria-label="Search pages" className="w-full h-9 pl-8 pr-3 rounded-lg border border-slate-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500" />
            </div>
            <ul className="max-h-[70vh] overflow-y-auto divide-y divide-slate-100">
              {list.map((n) => (
                <li key={n.id} className={`flex items-start ${n.id === openId ? 'bg-indigo-50' : 'hover:bg-slate-50'}`}>
                  <button onClick={() => (setOpenId(n.id), setStarting(false))} aria-current={n.id === openId ? 'page' : undefined} className="min-w-0 flex-1 pl-3 py-2.5 text-left">
                    <span className={`block text-sm font-semibold truncate ${n.id === openId ? 'text-indigo-800' : 'text-slate-900'}`}>{n.title.trim() || 'Untitled'}</span>
                    <span className="block text-xs text-slate-500 truncate">{htmlToText(n.body).replace(/\s+/g, ' ').slice(0, 90) || 'Empty page'}</span>
                    <span className="block text-[11px] text-slate-400 truncate">
                      {n.updatedByName}, {when(n.updatedAt)}
                    </span>
                  </button>
                  <button onClick={() => pin(n)} aria-pressed={!!n.pinned} aria-label={n.pinned ? `Unpin ${n.title || 'Untitled'}` : `Pin ${n.title || 'Untitled'} to the top`} title={n.pinned ? 'Unpin' : 'Pin to the top'} className={`m-1.5 p-1.5 rounded-md ${n.pinned ? 'text-indigo-600' : 'text-slate-300 hover:text-slate-600'}`}>
                    <Pin className="w-3.5 h-3.5" fill={n.pinned ? 'currentColor' : 'none'} />
                  </button>
                </li>
              ))}
              {list.length === 0 && <li className="p-4 text-sm text-slate-500">No pages match “{q.trim()}”.</li>}
            </ul>
          </div>
          {open ? (
            <NoteEditor
              key={open.id}
              note={open}
              me={me}
              onBack={() => setOpenId(null)}
              onDelete={
                canDeleteAny || open.createdBy === me.uid
                  ? () => {
                      setOpenId(null);
                      deleteNote(open.id).catch((e) => setFailed(`Couldn’t delete the page: ${problem(e)}`));
                    }
                  : undefined
              }
            />
          ) : starting ? (
            <section className="p-6 rounded-2xl border border-slate-200 bg-white space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900">New page</h3>
                <button onClick={() => setStarting(false)} aria-label="Cancel" className="p-1 rounded text-slate-400 hover:text-slate-700">
                  <X className="w-4 h-4" />
                </button>
              </div>
              {starters}
            </section>
          ) : (
            <div className="hidden md:block p-10 rounded-2xl border border-dashed border-slate-300 bg-white text-center text-sm text-slate-500">
              <NotebookText className="w-6 h-6 mx-auto mb-2 text-slate-300" />
              Pick a page to read or edit it.
            </div>
          )}
        </div>
      )}
    </div>
  );
};

const NoteEditor: React.FC<{ note: CompanyNote; me: Me; onBack: () => void; onDelete?: () => void }> = ({ note, me, onBack, onDelete }) => {
  const ref = useRef<HTMLDivElement>(null);
  const [title, setTitle] = useState(note.title);
  const [state, setState] = useState<'saved' | 'saving' | 'failed'>('saved');
  const [error, setError] = useState('');
  const [empty, setEmpty] = useState(!htmlToText(note.body));
  // Someone else saved this page while there was unsaved typing here: nothing saves until one is picked
  const [clash, setClash] = useState(false);
  const [link, setLink] = useState<string | null>(null);
  const range = useRef<Range | null>(null);
  const timer = useRef<number | undefined>(undefined);
  // What's typed, readable while the page closes (the editor's own element is gone by then)
  const draft = useRef({ title: note.title, body: note.body, dirty: false, clash: false, rev: note.rev });
  const mine = useRef(new Set([note.updatedAt]));

  const show = (n: CompanyNote) => {
    draft.current = { title: n.title, body: n.body, dirty: false, clash: false, rev: n.rev };
    mine.current.add(n.updatedAt);
    if (ref.current) ref.current.innerHTML = cleanHtml(n.body, true) || '<p><br></p>';
    setTitle(n.title);
    setEmpty(!htmlToText(n.body));
    setClash(false);
    setState('saved');
  };

  const save = () => {
    window.clearTimeout(timer.current);
    const d = draft.current;
    if (!d.dirty || d.clash) return;
    const body = cleanHtml(d.body, true);
    if (body.length > MAX_NOTE) {
      setState('failed');
      setError('this page is too long. Split it into two.');
      return;
    }
    const at = new Date().toISOString();
    d.dirty = false;
    d.rev += 1;
    mine.current.add(at);
    changeNote(note.id, { title: d.title.trim(), body, updatedBy: me.uid, updatedByName: me.name, updatedAt: at, rev: d.rev }).then(
      () => !draft.current.dirty && setState('saved'),
      (e) => {
        draft.current.dirty = true;
        setState('failed');
        setError(problem(e));
      }
    );
  };
  const typed = () => {
    if (ref.current) draft.current.body = ref.current.innerHTML;
    draft.current.dirty = true;
    setEmpty(!htmlToText(draft.current.body) && !/<(li|table|h\d|hr)/i.test(draft.current.body));
    setState('saving');
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(save, 900);
  };

  useEffect(() => {
    document.execCommand('defaultParagraphSeparator', false, 'p');
    show(note);
    // Closing the page, or the tab, saves what's been typed
    window.addEventListener('pagehide', save);
    return () => {
      window.removeEventListener('pagehide', save);
      save();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // A change from someone else: shown straight away, unless there's typing here it would wipe out
  useEffect(() => {
    if (mine.current.has(note.updatedAt) || note.rev < draft.current.rev) return;
    if (draft.current.dirty) {
      draft.current.clash = true;
      setClash(true);
    } else show(note);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [note.updatedAt]);

  const exec = (cmd: string, arg?: string) => {
    ref.current?.focus();
    document.execCommand(cmd, false, arg);
    typed();
  };
  const onPaste = (e: React.ClipboardEvent) => {
    e.preventDefault();
    const text = e.clipboardData.getData('text/plain');
    const rich = e.clipboardData.getData('text/html');
    const grid = !rich && text.includes('\t') ? gridFromClipboard(text) : null;
    if (grid) exec('insertHTML', `${gridToHtml(grid)}<p><br></p>`);
    else if (rich) exec('insertHTML', cleanHtml(rich, true));
    else exec('insertText', text);
  };
  const askLink = () => {
    const sel = window.getSelection();
    range.current = sel?.rangeCount && ref.current?.contains(sel.anchorNode) ? sel.getRangeAt(0).cloneRange() : null;
    setLink('');
  };
  const addLink = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = (link ?? '').trim();
    setLink(null);
    if (!raw) return;
    const url = /^(https?:|mailto:)/i.test(raw) ? raw : /^[^\s/]+@[^\s/]+$/.test(raw) ? `mailto:${raw}` : `https://${raw}`;
    ref.current?.focus();
    const sel = window.getSelection();
    if (range.current && sel) {
      sel.removeAllRanges();
      sel.addRange(range.current);
    }
    if (range.current && !range.current.collapsed) exec('createLink', url);
    else {
      const a = document.createElement('a');
      a.href = url;
      a.textContent = raw;
      exec('insertHTML', `${a.outerHTML}&nbsp;`);
    }
  };

  const tool = (label: string, Icon: React.ComponentType<{ className?: string }>, run: () => void) => (
    <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={run} title={label} aria-label={label} className="w-8 h-8 grid place-items-center rounded-md text-slate-600 hover:bg-slate-100 hover:text-slate-900">
      <Icon className="w-4 h-4" />
    </button>
  );
  const gap = <span className="w-px h-5 bg-slate-200 mx-1" />;

  return (
    <article className="min-w-0 rounded-2xl border border-slate-200 bg-white">
      <div className="px-3 py-1.5 border-b border-slate-100 flex flex-wrap items-center gap-0.5 sticky top-0 z-10 bg-white rounded-t-2xl">
        <button onClick={onBack} aria-label="Back to all pages" className="md:hidden w-8 h-8 grid place-items-center rounded-md text-slate-600 hover:bg-slate-100">
          <ArrowLeft className="w-4 h-4" />
        </button>
        {tool('Undo', Undo2, () => exec('undo'))}
        {tool('Redo', Redo2, () => exec('redo'))}
        {gap}
        {tool('Heading', Heading1, () => exec('formatBlock', 'H2'))}
        {tool('Smaller heading', Heading2, () => exec('formatBlock', 'H3'))}
        <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => exec('formatBlock', 'P')} title="Normal text" className="h-8 px-2 rounded-md text-xs font-semibold text-slate-600 hover:bg-slate-100 hover:text-slate-900">
          Text
        </button>
        {gap}
        {tool('Bold', Bold, () => exec('bold'))}
        {tool('Italic', Italic, () => exec('italic'))}
        {tool('Underline', Underline, () => exec('underline'))}
        {gap}
        {tool('Bulleted list', List, () => exec('insertUnorderedList'))}
        {tool('Numbered list', ListOrdered, () => exec('insertOrderedList'))}
        {tool('Table', Table2, () => exec('insertHTML', '<table><thead><tr><th>Column 1</th><th>Column 2</th><th>Column 3</th></tr></thead><tbody><tr><td><br></td><td><br></td><td><br></td></tr><tr><td><br></td><td><br></td><td><br></td></tr></tbody></table><p><br></p>'))}
        {tool('Link', Link2, askLink)}
        <span className="ml-auto flex items-center gap-1">
          <span role="status" className={`text-[11px] ${state === 'failed' ? 'text-rose-700 font-semibold' : 'text-slate-400'}`}>
            {clash ? 'Not saved' : state === 'saving' ? 'Saving…' : state === 'failed' ? 'Not saved' : 'Saved'}
          </span>
          {onDelete && (
            <button
              onClick={() => {
                if (!window.confirm(`Delete “${title.trim() || 'Untitled'}” for everyone? This can’t be undone.`)) return;
                draft.current.dirty = false;
                window.clearTimeout(timer.current);
                onDelete();
              }}
              title="Delete page"
              aria-label="Delete page"
              className="w-8 h-8 grid place-items-center rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </span>
        {link !== null && (
          <form onSubmit={addLink} className="w-full flex items-center gap-2 py-1.5">
            <input autoFocus value={link} onChange={(e) => setLink(e.target.value)} onKeyDown={(e) => e.key === 'Escape' && setLink(null)} placeholder="Paste a web address" aria-label="Web address" className="flex-1 min-w-0 h-8 px-2.5 rounded-md border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500" />
            <button className="h-8 px-3 rounded-md bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold">Add link</button>
            <button type="button" onClick={() => setLink(null)} className="h-8 px-2 rounded-md text-xs font-semibold text-slate-600 hover:bg-slate-100">
              Cancel
            </button>
          </form>
        )}
      </div>
      {clash && (
        <div role="alert" className="m-3 p-3 rounded-lg border border-amber-200 bg-amber-50 text-xs text-amber-900 flex flex-wrap items-center gap-2">
          <span className="flex-1 min-w-[14rem]">{note.updatedByName} changed this page while you were typing. Which version do you want to keep?</span>
          <button onClick={() => show(note)} className="h-8 px-3 rounded-md border border-amber-300 bg-white font-semibold">
            Use theirs
          </button>
          <button
            onClick={() => {
              draft.current.clash = false;
              draft.current.rev = note.rev;
              setClash(false);
              save();
            }}
            className="h-8 px-3 rounded-md border border-amber-300 bg-white font-semibold"
          >
            Keep mine
          </button>
        </div>
      )}
      {state === 'failed' && !clash && (
        <div role="alert" className="m-3 p-3 rounded-lg border border-rose-200 bg-rose-50 text-xs text-rose-700 flex flex-wrap items-center gap-2">
          <span className="flex-1">Couldn’t save: {error} Your text is still here.</span>
          <button onClick={() => (setState('saving'), save())} className="h-8 px-3 rounded-md border border-rose-300 bg-white font-semibold">
            Try again
          </button>
        </div>
      )}
      <div className="px-5 sm:px-10 py-8 max-w-3xl mx-auto">
        <input
          value={title}
          autoFocus={!note.title}
          maxLength={200}
          onChange={(e) => {
            setTitle(e.target.value);
            draft.current.title = e.target.value;
            typed();
          }}
          onKeyDown={(e) => {
            if (e.key !== 'Enter') return;
            e.preventDefault();
            ref.current?.focus();
          }}
          placeholder="Untitled"
          aria-label="Page title"
          className="w-full bg-transparent text-2xl font-bold text-slate-900 tracking-tight placeholder:text-slate-300 focus:outline-none"
        />
        <p className="mt-1 mb-5 text-xs text-slate-400">
          Written by {note.createdByName}. Last changed by {note.updatedByName}, {when(note.updatedAt)}.
        </p>
        <div className="relative">
          {empty && <p className="absolute inset-x-0 top-0 text-[15px] leading-relaxed text-slate-400 pointer-events-none">Write something…</p>}
          <div
            ref={ref}
            contentEditable
            suppressContentEditableWarning
            role="textbox"
            aria-multiline="true"
            aria-label="Page text"
            onInput={typed}
            onPaste={onPaste}
            // Dropped content skips the paste clean-up, so it isn't taken
            onDrop={(e) => e.preventDefault()}
            onClick={(e) => {
              const a = (e.target as HTMLElement).closest('a');
              if (a) window.open(a.href, '_blank', 'noopener,noreferrer');
            }}
            className="note-page min-h-[45vh] outline-none text-[15px] leading-relaxed text-slate-800 break-words"
          />
        </div>
      </div>
      <style>{`.note-page>:first-child{margin-top:0}.note-page h1,.note-page h2{font-size:1.3em;font-weight:700;margin:1.1em 0 .3em}.note-page h3,.note-page h4{font-size:1.08em;font-weight:650;margin:.9em 0 .2em}.note-page p{margin:0 0 .5em}.note-page ul{list-style:disc;padding-left:1.5em;margin:.3em 0 .6em}.note-page ol{list-style:decimal;padding-left:1.5em;margin:.3em 0 .6em}.note-page a{color:var(--color-indigo-600);text-decoration:underline;cursor:pointer}.note-page blockquote{border-left:3px solid var(--color-slate-300);padding-left:.8em}.note-page table{border-collapse:collapse;margin:.6em 0;width:100%}.note-page td,.note-page th{border:1px solid var(--color-slate-300);padding:5px 9px;text-align:left;vertical-align:top}.note-page th{background:var(--color-slate-100);font-weight:600}`}</style>
    </article>
  );
};
