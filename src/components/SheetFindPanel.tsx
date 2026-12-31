import React, { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { FindOptions, Hit } from '../lib/sheetFind';

/**
 * Find and Replace, as Excel's: it stays open over the sheet, which can still be clicked, scrolled and edited. Replace
 * changes the match selected and moves to the next one; Replace all changes every one at once.
 */

const btn = 'h-7 px-2.5 rounded border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-semibold disabled:opacity-50 disabled:hover:bg-white';
const primary = 'h-7 px-2.5 rounded bg-emerald-700 hover:bg-emerald-800 text-white font-semibold disabled:opacity-50';
const field = 'w-full h-7 px-2 border border-slate-300 rounded bg-white focus:outline-none focus:border-emerald-500';

type Options = Omit<FindOptions, 'area'>;

export const FindPanel: React.FC<{
  mode: 'find' | 'replace';
  onMode: (m: 'find' | 'replace') => void;
  // The cells picked before or while it's open, e.g. "C2:C40": they become where it looks
  selection: string | null;
  onFind: (o: Options, back: boolean) => string;
  onFindAll: (o: Options) => { hit: Hit; where: string; text: string }[];
  onGo: (h: Hit) => void;
  onReplace: (o: Options, replacement: string) => string;
  onReplaceAll: (o: Options, replacement: string) => string;
  onPress: () => void;
  onClose: () => void;
}> = ({ mode, onMode, selection, onFind, onFindAll, onGo, onReplace, onReplaceAll, onPress, onClose }) => {
  const [o, setO] = useState<Options>({ find: '', matchCase: false, whole: false, lookIn: 'formulas', within: selection ? 'selection' : 'sheet', by: 'rows' });
  const [replacement, setReplacement] = useState('');
  const [message, setMessage] = useState('');
  const [found, setFound] = useState<ReturnType<typeof onFindAll> | null>(null);
  const [area, setArea] = useState(selection);
  const [at, setAt] = useState({ x: 0, y: 0 });
  const drag = useRef<{ x: number; y: number } | null>(null);
  const first = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!selection) return;
    setArea(selection);
    setO((p) => ({ ...p, within: 'selection' }));
  }, [selection]);
  useEffect(() => {
    first.current?.focus();
  }, [mode]);
  const set = (change: Partial<Options>) => {
    setO((p) => ({ ...p, ...change }));
    setMessage('');
    setFound(null);
  };
  // Replacing always works on what's typed in the cells, as in Excel
  const opts: Options = mode === 'replace' ? { ...o, lookIn: 'formulas' } : o;
  const say = (text: string) => (setFound(null), setMessage(text));
  const select = (label: string, value: string, options: [string, string][], pick: (v: string) => void) => (
    <label className="flex items-center gap-1.5 text-slate-600">
      {label}
      <select value={value} onChange={(e) => pick(e.target.value)} className="h-6 px-1 border border-slate-300 rounded bg-white text-slate-800">
        {options.map(([v, l]) => (
          <option key={v} value={v}>{l}</option>
        ))}
      </select>
    </label>
  );
  return (
    <div
      role="dialog"
      aria-label="Find and replace"
      data-ref="find-panel"
      onMouseDownCapture={onPress}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === 'Escape') onClose();
      }}
      style={{ transform: `translate(${at.x}px, ${at.y}px)` }}
      className="absolute right-4 top-[150px] z-40 w-[430px] max-w-[92%] bg-white border border-slate-300 rounded-lg shadow-xl text-xs text-slate-900 select-text"
    >
      <div
        onPointerDown={(e) => {
          if ((e.target as HTMLElement).closest('button')) return;
          drag.current = { x: e.clientX - at.x, y: e.clientY - at.y };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => drag.current && setAt({ x: e.clientX - drag.current.x, y: e.clientY - drag.current.y })}
        onPointerUp={() => (drag.current = null)}
        className="flex items-end gap-1 pl-2 pr-3 pt-1.5 border-b border-slate-200 cursor-move select-none"
      >
        <div role="tablist" aria-label="Find or replace" className="flex">
          {(['find', 'replace'] as const).map((m) => (
            <button key={m} role="tab" aria-selected={mode === m} onClick={() => (onMode(m), setMessage(''))} className={`px-3 h-7 border-b-2 ${mode === m ? 'border-emerald-700 font-semibold' : 'border-transparent text-slate-600 hover:text-slate-900'}`}>
              {m === 'find' ? 'Find' : 'Replace'}
            </button>
          ))}
        </div>
        <button onClick={onClose} className="ml-auto mb-1.5 text-slate-400 hover:text-slate-700" aria-label="Close">
          <X className="w-4 h-4" />
        </button>
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (o.find) say(onFind(opts, false));
        }}
        className="p-3 space-y-2.5"
      >
        <label className="flex items-center gap-2">
          <span className="w-20 shrink-0 text-slate-600">Find what</span>
          <input ref={first} value={o.find} onChange={(e) => set({ find: e.target.value })} className={field} />
        </label>
        {mode === 'replace' && (
          <label className="flex items-center gap-2">
            <span className="w-20 shrink-0 text-slate-600">Replace with</span>
            <input value={replacement} onChange={(e) => setReplacement(e.target.value)} className={field} />
          </label>
        )}
        <div className="flex flex-wrap gap-x-3 gap-y-1.5">
          {select('Within', o.within, [['sheet', 'Sheet'], ['workbook', 'Workbook'], ...(area ? [['selection', area] as [string, string]] : [])], (v) => set({ within: v as Options['within'] }))}
          {select('Search', o.by, [['rows', 'By rows'], ['columns', 'By columns']], (v) => set({ by: v as Options['by'] }))}
          {mode === 'find' && select('Look in', o.lookIn, [['formulas', 'Formulas'], ['values', 'Values']], (v) => set({ lookIn: v as Options['lookIn'] }))}
        </div>
        <div className="flex gap-4 text-slate-700">
          <label className="flex items-center gap-1.5">
            <input type="checkbox" checked={o.matchCase} onChange={(e) => set({ matchCase: e.target.checked })} className="accent-emerald-700" />
            Match case
          </label>
          <label className="flex items-center gap-1.5">
            <input type="checkbox" checked={o.whole} onChange={(e) => set({ whole: e.target.checked })} className="accent-emerald-700" />
            Match entire cell contents
          </label>
        </div>
        <div className="flex flex-wrap justify-end gap-1.5">
          {mode === 'replace' ? (
            <>
              <button type="button" className={btn} disabled={!o.find} onClick={() => say(onReplaceAll(opts, replacement))}>Replace all</button>
              <button type="button" className={btn} disabled={!o.find} onClick={() => say(onReplace(opts, replacement))} title="Replace this match and go to the next">Replace next</button>
            </>
          ) : (
            <button type="button" className={btn} disabled={!o.find} onClick={() => {
              const all = onFindAll(opts);
              setFound(all);
              setMessage(all.length ? `${all.length} cell${all.length === 1 ? '' : 's'} found` : `Couldn't find "${o.find}".`);
            }}>Find all</button>
          )}
          <button type="button" className={btn} disabled={!o.find} onClick={() => say(onFind(opts, true))}>Find previous</button>
          <button type="submit" className={primary} disabled={!o.find}>Find next</button>
        </div>
        <p role="status" className="min-h-4 text-[11px] text-slate-600">{message || 'Use * for any text, ? for any one character, ~* for a real *.'}</p>
      </form>
      {mode === 'find' && !!found?.length && (
        <ul className="max-h-36 overflow-y-auto border-t border-slate-200 py-1">
          {found.slice(0, 500).map((f) => (
            <li key={f.where}>
              <button onClick={() => onGo(f.hit)} className="w-full flex gap-3 px-3 h-6 items-center text-left hover:bg-emerald-50">
                <span className="w-28 shrink-0 truncate font-mono text-emerald-800">{f.where}</span>
                <span className="truncate">{f.text}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};
