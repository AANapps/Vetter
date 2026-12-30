import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, ChevronDown, ChevronUp, Copy, Download, Home, Lock, MoreVertical, RotateCw, Search, Star, X } from 'lucide-react';
import { CaseFile } from '../../types';
import { DeskBlock, DesktopConfig } from '../../lib/desktop';
import { copyGrid } from '../../lib/deskData';
import { Menu } from './shared';

// A site's little mark: its first letter on a colour of its own
const SITE_TINTS = ['#0b7a75', '#8a3ffc', '#c2410c', '#1d4ed8', '#be185d', '#3f6212', '#7c2d12', '#155e75'];
const SiteMark: React.FC<{ name: string; size?: number }> = ({ name, size = 16 }) => (
  <span className="shrink-0 grid place-items-center text-white font-bold" style={{ width: size, height: size, borderRadius: size / 4, fontSize: size * 0.58, background: SITE_TINTS[[...name].reduce((n, c) => n + c.charCodeAt(0), 0) % SITE_TINTS.length] }} aria-hidden="true">
    {(name.match(/[a-z0-9]/i)?.[0] ?? '?').toUpperCase()}
  </span>
);

const SEARCH = 'search:';
const HISTORY = 'browser://history';
const norm = (u: string) => u.trim().replace(/^https?:\/\//i, '').replace(/\/+$/, '').toLowerCase();
const wordsOf = (b: DeskBlock) => (b.kind === 'table' ? [b.caption ?? '', ...b.columns, ...b.rows.flat().map(String)].join(' ') : b.text);

// Chrome: tabs, back and forward, bookmarks, history, find on the page, zoom, and a search of the day's sites
export const BrowserApp: React.FC<{ cfg: DesktopConfig; onVisit: (url: string) => void; onDownload: (f: CaseFile) => void; toast: (t: string) => void }> = ({ cfg, onVisit, onDownload, toast }) => {
  const pages = cfg.pages ?? [];
  const home = cfg.homepage ?? pages[0]?.url ?? 'about:blank';
  // Each tab keeps its own way back and forth
  const [tabs, setTabs] = useState<{ id: number; history: string[]; at: number }[]>([{ id: 0, history: [home], at: 0 }]);
  const [tabId, setTabId] = useState(0);
  const [shut, setShut] = useState<string[]>([]);
  const [marks, setMarks] = useState<string[]>([home]);
  const [been, setBeen] = useState<string[]>([]);
  const [zoom, setZoom] = useState(100);
  const [find, setFind] = useState<string | null>(null);
  const [hit, setHit] = useState(0);
  const [hits, setHits] = useState(0);
  const [loading, setLoading] = useState(false);
  const [hints, setHints] = useState(false);
  const body = useRef<HTMLDivElement>(null);
  const findBox = useRef<HTMLInputElement>(null);
  const tab = tabs.find((t) => t.id === tabId) ?? tabs[0];
  const { history, at } = tab;
  const setTab = (next: Partial<typeof tab>) => setTabs((prev) => prev.map((t) => (t.id === tab.id ? { ...t, ...next } : t)));
  const url = history[at];
  const [address, setAddress] = useState(url);
  const pageAt = (u: string) => pages.find((p) => norm(p.url) === norm(u));
  const page = pageAt(url);
  const words = url.startsWith(SEARCH) ? url.slice(SEARCH.length) : null;
  const nameOf = (u: string) => (u.startsWith(SEARCH) ? `${u.slice(SEARCH.length)} - Search` : u === HISTORY ? 'History' : pageAt(u)?.site ?? u);
  // The page flashes its loading bar, as a real one does
  const load = () => {
    setLoading(true);
    setTimeout(() => setLoading(false), 350);
  };
  useEffect(() => {
    setAddress(words ?? url);
    load();
    body.current?.scrollTo({ top: 0 });
    if (page) {
      onVisit(page.url);
      setBeen((prev) => [page.url, ...prev.filter((u) => u !== page.url)]);
    }
  }, [url, tabId]);
  const go = (u: string) => {
    if (u === url) return load();
    const next = [...history.slice(0, at + 1), u];
    setTab({ history: next, at: next.length - 1 });
  };
  // What's typed in the address bar: an address, else words to search for
  const typed = (v: string) => {
    const t = v.trim();
    if (t) go(pageAt(t) || (/^\S+\.\S+$/.test(t) && !/\s/.test(t)) || /^browser:/.test(t) ? t : SEARCH + t);
    setHints(false);
  };
  const newTab = (u = home) => {
    const id = Math.max(...tabs.map((t) => t.id)) + 1;
    setTabs((prev) => [...prev, { id, history: [u], at: 0 }]);
    setTabId(id);
  };
  const closeTab = (id: number) => {
    const gone = tabs.find((t) => t.id === id);
    if (gone) setShut((prev) => [...prev, gone.history[gone.at]]);
    if (tabs.length === 1) return setTabs([{ id, history: [home], at: 0 }]);
    const i = tabs.findIndex((t) => t.id === id);
    const left = tabs.filter((t) => t.id !== id);
    setTabs(left);
    if (id === tab.id) setTabId(left[Math.max(0, i - 1)].id);
  };
  const reopen = () => {
    const u = shut[shut.length - 1];
    if (!u) return;
    setShut(shut.slice(0, -1));
    newTab(u);
  };
  const starred = marks.some((m) => norm(m) === norm(url));
  const star = () => {
    setMarks(starred ? marks.filter((m) => norm(m) !== norm(url)) : [...marks, url]);
    toast(starred ? 'Bookmark removed' : 'Bookmark added');
  };
  const openFind = () => {
    setFind((f) => f ?? '');
    requestAnimationFrame(() => findBox.current?.select());
  };

  // Find on the page: every match marked, the current one brought into view
  const mark = (text: string): React.ReactNode => {
    const w = find?.trim();
    if (!w) return text;
    return text.split(new RegExp(`(${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi')).map((p, i) => (i % 2 ? <mark key={i} className="bg-[#ffff00] text-inherit">{p}</mark> : p));
  };
  useEffect(() => {
    const all = [...(body.current?.querySelectorAll('mark') ?? [])] as HTMLElement[];
    setHits(all.length);
    const now = all.length ? ((hit % all.length) + all.length) % all.length : 0;
    all.forEach((m, i) => (m.style.background = i === now ? '#ff9632' : ''));
    all[now]?.scrollIntoView({ block: 'center' });
  }, [find, hit, url]);
  useEffect(() => setHit(0), [find, url]);

  const results = useMemo(() => {
    const list = (words ?? '').toLowerCase().split(/\s+/).filter(Boolean);
    if (!list.length) return [];
    return pages
      .map((p) => {
        const text = p.blocks.map(wordsOf).join(' · ');
        const all = `${p.site} ${p.title} ${text}`.toLowerCase();
        const at = Math.max(0, text.toLowerCase().indexOf(list[0]) - 40);
        return { p, score: list.filter((w) => all.includes(w)).length, text: `${at ? '…' : ''}${text.slice(at, at + 170)}…` };
      })
      .filter((r) => r.score)
      .sort((a, b) => b.score - a.score);
  }, [words, pages]);
  const suggestions = address.trim() && norm(address) !== norm(url) ? [...new Set([...marks, ...been])].filter((u) => `${u} ${nameOf(u)}`.toLowerCase().includes(address.trim().toLowerCase())).slice(0, 5) : [];

  const block = (b: DeskBlock, i: number) => {
    switch (b.kind) {
      case 'h1':
        return <h1 key={i} className="text-2xl font-bold text-slate-900">{mark(b.text)}</h1>;
      case 'h2':
        return <h2 key={i} className="text-lg font-semibold text-slate-900 pt-2">{mark(b.text)}</h2>;
      case 'p':
        return <p key={i} className="text-sm leading-relaxed text-slate-700 whitespace-pre-wrap">{mark(b.text)}</p>;
      case 'note':
        return <p key={i} className="text-sm leading-relaxed text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 whitespace-pre-wrap">{mark(b.text)}</p>;
      case 'link':
        return (
          <p key={i}>
            <button onClick={(e) => (e.ctrlKey || e.metaKey ? newTab(b.url) : go(b.url))} onAuxClick={(e) => e.button === 1 && newTab(b.url)} title={`${b.url} (Ctrl+click for a new tab)`} className={`text-sm hover:underline font-medium ${been.some((u) => norm(u) === norm(b.url)) ? 'text-[#681da8]' : 'text-sky-700'}`}>{mark(b.text)}</button>
          </p>
        );
      case 'download':
        return (
          <p key={i}>
            <button onClick={() => onDownload(b.file)} className="h-9 px-3 rounded-lg border border-slate-200 hover:bg-slate-50 text-sm font-medium text-slate-800 inline-flex items-center gap-2">
              <Download className="w-4 h-4 text-emerald-700" />
              {mark(b.text)}
            </button>
          </p>
        );
      case 'table':
        return (
          <div key={i} className="group relative overflow-x-auto border border-slate-200 rounded-lg">
            {b.caption && <div className="px-3 py-2 text-xs font-semibold text-slate-600 bg-slate-50 border-b border-slate-200">{mark(b.caption)}</div>}
            <button
              onClick={async () => toast((await copyGrid([b.columns, ...b.rows.map((r) => r.map(String))])) ? 'Table copied. Paste it into Spreadsheet, Docs, Mail or Chat.' : 'Copy was blocked: select the table and press Ctrl+C.')}
              className="absolute right-1 top-1 h-6 px-2 rounded bg-white border border-slate-200 text-[11px] text-slate-600 flex items-center gap-1 opacity-0 group-hover:opacity-100 focus:opacity-100"
            >
              <Copy className="w-3 h-3" />
              Copy table
            </button>
            <table className="min-w-full text-[13px] select-text">
              <thead className="bg-slate-50">
                <tr>{b.columns.map((c) => <th key={c} className="px-3 py-1.5 text-left font-semibold text-slate-600 border-b border-slate-200">{mark(c)}</th>)}</tr>
              </thead>
              <tbody>
                {b.rows.map((r, k) => (
                  <tr key={k} className="border-b border-slate-100 last:border-0">
                    {r.map((c, j) => <td key={j} className={`px-3 py-1.5 ${typeof c === 'number' ? 'text-right tabular-nums' : ''}`}>{mark(String(c))}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
    }
  };
  const round = 'w-8 h-8 shrink-0 grid place-items-center rounded-full hover:bg-slate-200 disabled:opacity-30';
  return (
    <div
      className="h-full flex flex-col"
      data-ref="browser"
      onKeyDown={(e) => {
        const k = e.key.toLowerCase();
        if (e.key === 'Escape' && find !== null) setFind(null);
        else if ((e.ctrlKey || e.metaKey) && ['f', 'd', '=', '+', '-', '0'].includes(k)) {
          e.preventDefault();
          if (k === 'f') openFind();
          else if (k === 'd') star();
          else setZoom((z) => (k === '0' ? 100 : Math.max(50, Math.min(200, z + (k === '-' ? -10 : 10)))));
        } else if (e.altKey && e.key === 'ArrowLeft') setTab({ at: Math.max(0, at - 1) });
        else if (e.altKey && e.key === 'ArrowRight') setTab({ at: Math.min(history.length - 1, at + 1) });
      }}
    >
      {/* The tab strip */}
      <div className="h-9 shrink-0 bg-[#dee1e6] flex items-end px-2 gap-1">
        {tabs.map((t) => {
          const site = nameOf(t.history[t.at]);
          const on = t.id === tab.id;
          return (
            <div key={t.id} onAuxClick={(e) => e.button === 1 && closeTab(t.id)} className={`h-8 min-w-0 flex-[0_1_224px] pl-3 pr-1.5 rounded-t-lg flex items-center gap-2 text-xs text-[#202124] ${on ? 'bg-white' : 'hover:bg-white/50'}`}>
              <button onClick={() => setTabId(t.id)} aria-current={on ? 'page' : undefined} className="min-w-0 flex-1 h-full flex items-center gap-2 text-left">
                {on && loading ? <span className="w-4 h-4 shrink-0 rounded-full border-2 border-[#1a73e8] border-t-transparent animate-spin" /> : <SiteMark name={site} />}
                <span className="truncate">{site}</span>
              </button>
              <button onClick={() => closeTab(t.id)} aria-label={`Close ${site}`} className="w-5 h-5 shrink-0 grid place-items-center rounded-full hover:bg-black/10 text-[#5f6368]"><X className="w-3 h-3" /></button>
            </div>
          );
        })}
        <button onClick={() => newTab()} aria-label="New tab" title="New tab" className="h-7 w-7 mb-0.5 grid place-items-center rounded-full hover:bg-black/10 text-[#5f6368] text-lg leading-none">+</button>
      </div>
      <div className="h-10 shrink-0 flex items-center gap-1 px-2 bg-white border-b border-[#dadce0]">
        <button onClick={() => setTab({ at: Math.max(0, at - 1) })} disabled={at === 0} aria-label="Back" title="Back" className={round}><ArrowLeft className="w-4 h-4" /></button>
        <button onClick={() => setTab({ at: Math.min(history.length - 1, at + 1) })} disabled={at >= history.length - 1} aria-label="Forward" title="Forward" className={round}><ArrowRight className="w-4 h-4" /></button>
        <button onClick={load} aria-label="Reload" title="Reload" className={round}><RotateCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} /></button>
        <button onClick={() => go(home)} aria-label="Home" title="Home" className={round}><Home className="w-4 h-4" /></button>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            typed(address);
          }}
          className="relative flex-1 flex items-center gap-2 h-8 px-3 rounded-full bg-[#f1f3f4] border-2 border-transparent focus-within:bg-white focus-within:border-[#1a73e8]"
        >
          {words === null ? <Lock className="w-3.5 h-3.5 text-[#5f6368]" /> : <Search className="w-3.5 h-3.5 text-[#5f6368]" />}
          <input value={address} onFocus={(e) => e.target.select()} onBlur={() => setTimeout(() => setHints(false), 150)} onChange={(e) => (setAddress(e.target.value), setHints(true))} className="flex-1 min-w-0 text-sm outline-none bg-transparent" aria-label="Search or type an address" data-ref="browser-address" />
          <button type="button" onClick={star} disabled={!page} aria-pressed={starred} aria-label={starred ? 'Remove bookmark' : 'Bookmark this page'} title={starred ? 'Remove bookmark' : 'Bookmark this page (Ctrl+D)'} className="w-6 h-6 grid place-items-center rounded-full hover:bg-black/10 disabled:opacity-30">
            <Star className={`w-4 h-4 ${starred ? 'fill-[#1a73e8] text-[#1a73e8]' : 'text-[#5f6368]'}`} />
          </button>
          {hints && (suggestions.length > 0 || address.trim().includes(' ')) && (
            <div className="absolute z-30 inset-x-0 top-9 py-1 bg-white border border-[#dadce0] rounded-xl shadow-lg text-[13px]">
              {suggestions.map((u) => (
                <button key={u} type="button" onMouseDown={() => (go(u), setHints(false))} className="w-full px-4 py-1.5 flex items-center gap-2.5 text-left hover:bg-[#f1f3f4]"><SiteMark name={nameOf(u)} /><span className="truncate">{nameOf(u)} <span className="text-[#5f6368]">- {u}</span></span></button>
              ))}
              <button type="button" onMouseDown={() => typed(address)} className="w-full px-4 py-1.5 flex items-center gap-2.5 text-left hover:bg-[#f1f3f4]"><Search className="w-4 h-4 text-[#5f6368]" />{address}</button>
            </div>
          )}
        </form>
        <Menu
          label="Menu"
          right
          className={round}
          items={[
            { label: 'New tab', onPick: () => newTab() },
            { label: 'Reopen closed tab', onPick: reopen, off: !shut.length },
            { label: 'History', onPick: () => go(HISTORY), line: true },
            { label: starred ? 'Remove bookmark' : 'Bookmark this page', keys: 'Ctrl+D', onPick: star, off: !page },
            { label: 'Find on this page', keys: 'Ctrl+F', onPick: openFind, line: true },
            { label: 'Zoom in', keys: 'Ctrl++', onPick: () => setZoom((z) => Math.min(200, z + 10)) },
            { label: 'Zoom out', keys: 'Ctrl+-', onPick: () => setZoom((z) => Math.max(50, z - 10)) },
            { label: `Reset zoom (${zoom}%)`, keys: 'Ctrl+0', onPick: () => setZoom(100) },
          ]}
        >
          <MoreVertical className="w-4 h-4" />
        </Menu>
      </div>
      {/* Bookmarks */}
      <div className="h-8 shrink-0 flex items-center gap-0.5 px-3 bg-white border-b border-[#dadce0] text-xs text-[#3c4043] overflow-hidden">
        {marks.map((m) => (
          <button key={m} onClick={(e) => (e.ctrlKey || e.metaKey ? newTab(m) : go(m))} title={m} className="h-6 max-w-44 px-2 rounded-full hover:bg-[#f1f3f4] flex items-center gap-1.5"><SiteMark name={nameOf(m)} /><span className="truncate">{marks.filter((x) => nameOf(x) === nameOf(m)).length > 1 ? pageAt(m)?.title ?? nameOf(m) : nameOf(m)}</span></button>
        ))}
      </div>
      <div className="relative flex-1 min-h-0">
        {find !== null && (
          <div className="absolute right-4 top-2 z-20 h-10 pl-3 pr-1 flex items-center gap-1 bg-white border border-[#dadce0] rounded-lg shadow-lg text-xs">
            <input ref={findBox} autoFocus value={find} onChange={(e) => setFind(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), setHit((h) => h + (e.shiftKey ? -1 : 1)))} aria-label="Find on this page" placeholder="Find on this page" className="w-40 text-sm outline-none" data-ref="browser-find" />
            <span className="w-12 text-right text-[#5f6368] tabular-nums">{find.trim() ? `${hits ? (((hit % hits) + hits) % hits) + 1 : 0}/${hits}` : ''}</span>
            <button onClick={() => setHit((h) => h - 1)} aria-label="Previous match" className="w-7 h-7 grid place-items-center rounded-full hover:bg-slate-100"><ChevronUp className="w-4 h-4" /></button>
            <button onClick={() => setHit((h) => h + 1)} aria-label="Next match" className="w-7 h-7 grid place-items-center rounded-full hover:bg-slate-100"><ChevronDown className="w-4 h-4" /></button>
            <button onClick={() => setFind(null)} aria-label="Close find" className="w-7 h-7 grid place-items-center rounded-full hover:bg-slate-100"><X className="w-4 h-4" /></button>
          </div>
        )}
        <div ref={body} className="h-full overflow-y-auto bg-[#f6f7f9]" tabIndex={-1}>
          <div className="min-h-full flex flex-col" style={{ zoom: zoom / 100 }}>
            {page ? (
              <div className="flex-1 flex flex-col">
                <div className="border-b border-slate-200 bg-white">
                  <div className="mx-auto max-w-5xl px-8 h-14 flex items-center gap-3">
                    <SiteMark name={page.site} size={28} />
                    <span className="text-[15px] font-semibold text-slate-900">{page.site}</span>
                  </div>
                </div>
                <div className="flex-1 mx-auto w-full max-w-5xl bg-white border-x border-slate-200 px-8 py-7 space-y-3.5">{page.blocks.map(block)}</div>
              </div>
            ) : words !== null ? (
              <div className="min-h-[60vh] bg-white px-10 py-6 space-y-5 text-[#202124]" data-ref="browser-results">
                <p className="text-xs text-[#70757a]">{results.length} result{results.length === 1 ? '' : 's'} for “{words}”</p>
                {results.map(({ p, text }) => (
                  <div key={p.url} className="max-w-2xl">
                    <div className="flex items-center gap-2 text-xs text-[#4d5156]"><SiteMark name={p.site} size={20} /><span>{p.site}<span className="block text-[11px]">{p.url}</span></span></div>
                    <button onClick={() => go(p.url)} className="text-[19px] text-[#1a0dab] hover:underline text-left">{p.title || p.site}</button>
                    <p className="text-[13px] text-[#4d5156]">{text}</p>
                  </div>
                ))}
                {!results.length && <p className="text-sm">Nothing matched. Try fewer or different words.</p>}
              </div>
            ) : url === HISTORY ? (
              <div className="min-h-[60vh] mx-auto max-w-3xl px-6 py-6 space-y-3">
                <div className="flex items-center"><h1 className="text-xl">History</h1><button onClick={() => setBeen([])} className="ml-auto text-xs text-[#1a73e8] hover:underline">Clear history</button></div>
                <ul className="bg-white rounded-lg border border-slate-200 divide-y divide-slate-100">
                  {been.map((u) => (
                    <li key={u}><button onClick={() => go(u)} className="w-full px-4 py-2.5 flex items-center gap-3 text-sm text-left hover:bg-slate-50"><SiteMark name={nameOf(u)} /><span className="truncate">{pageAt(u)?.title ?? nameOf(u)}</span><span className="ml-auto text-xs text-slate-500 truncate max-w-[40%]">{u}</span></button></li>
                  ))}
                  {!been.length && <li className="px-4 py-3 text-sm text-slate-500">Nothing here.</li>}
                </ul>
              </div>
            ) : (
              <div className="min-h-[60vh] grid place-items-center text-center px-6">
                <div>
                  <p className="text-lg font-semibold text-slate-800">This site can’t be reached</p>
                  <p className="text-sm text-slate-500 mt-1">Check the address for a typo: {url}</p>
                  <button onClick={() => go(SEARCH + url)} className="mt-4 h-9 px-4 rounded-full bg-[#1a73e8] text-white text-sm">Search for it</button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
