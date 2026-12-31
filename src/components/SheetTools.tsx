import React, { useMemo, useState } from 'react';
import { GripVertical, RefreshCw, Search, X } from 'lucide-react';
import { Calc, SheetPivot, SheetValidation, Workbook, parseRange } from '../lib/spreadsheet';
import { PIVOT_HOWS, PIVOT_SHOWS, pivotFields, pivotSource, pivotValues, valueName } from '../lib/pivot';
import { DialogShell } from './SpreadsheetWindow';

/** The spreadsheet's Data tab windows, and the PivotTable Fields pane beside a PivotTable's sheet. */

const ok = 'px-4 py-1.5 rounded bg-[#217346] hover:bg-[#1a5c38] text-white font-semibold disabled:opacity-50';
const no = 'px-3 py-1.5 rounded border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-semibold';
const field = 'w-full h-7 px-2 border border-slate-300 rounded bg-white focus:outline-none focus:border-[#217346]';
const Buttons: React.FC<{ onClose: () => void; onOk: () => void; off?: boolean; label?: string }> = ({ onClose, onOk, off, label = 'OK' }) => (
  <>
    <button className={no} onClick={onClose}>Cancel</button>
    <button className={ok} disabled={off} onClick={onOk}>{label}</button>
  </>
);

// ---------- Sort by several columns ----------

export interface SortLevel {
  c: number;
  desc: boolean;
}
export const SortDialog: React.FC<{ headers: { c: number; label: string }[]; first: number; onSort: (levels: SortLevel[]) => void; onClose: () => void }> = ({ headers, first, onSort, onClose }) => {
  const [levels, setLevels] = useState<SortLevel[]>([{ c: headers.some((h) => h.c === first) ? first : headers[0]?.c ?? 0, desc: false }]);
  const set = (i: number, change: Partial<SortLevel>) => setLevels(levels.map((l, j) => (j === i ? { ...l, ...change } : l)));
  return (
    <DialogShell title="Sort" wide onClose={onClose} footer={<Buttons onClose={onClose} onOk={() => onSort(levels)} />}>
      {levels.map((l, i) => (
        <div key={i} className="flex items-center gap-2">
          <span className="w-14 shrink-0 text-slate-600">{i ? 'Then by' : 'Sort by'}</span>
          <select value={l.c} onChange={(e) => set(i, { c: Number(e.target.value) })} className={field} aria-label={`Column ${i + 1}`}>
            {headers.map((h) => <option key={h.c} value={h.c}>{h.label}</option>)}
          </select>
          <select value={l.desc ? 'd' : 'a'} onChange={(e) => set(i, { desc: e.target.value === 'd' })} className={field} aria-label={`Order ${i + 1}`}>
            <option value="a">A to Z, smallest to largest</option>
            <option value="d">Z to A, largest to smallest</option>
          </select>
          <button onClick={() => setLevels(levels.filter((_, j) => j !== i))} disabled={levels.length < 2} aria-label="Delete level" className="disabled:opacity-30 text-slate-500 hover:text-rose-600"><X className="w-4 h-4" /></button>
        </div>
      ))}
      <button disabled={levels.length >= Math.min(headers.length, 6)} onClick={() => setLevels([...levels, { c: headers.find((h) => !levels.some((l) => l.c === h.c))?.c ?? headers[0].c, desc: false }])} className="text-[#217346] font-semibold disabled:opacity-40">+ Add level</button>
    </DialogShell>
  );
};

// ---------- Text to columns ----------

export const splitText = (text: string, by: string) => (by === ' ' ? text.trim().split(/\s+/) : text.split(by).map((x) => x.trim()));
export const TextColumnsDialog: React.FC<{ sample: string[]; onSplit: (by: string) => void; onClose: () => void }> = ({ sample, onSplit, onClose }) => {
  const [by, setBy] = useState(',');
  const [own, setOwn] = useState('-');
  const mark = by === 'own' ? own : by;
  const parts = mark ? sample.slice(0, 5).map((s) => splitText(s, mark)) : [];
  return (
    <DialogShell title="Convert text to columns" wide onClose={onClose} footer={<Buttons onClose={onClose} onOk={() => onSplit(mark)} off={!mark} label="Finish" />}>
      <p className="text-slate-600">Splits the selected column at each delimiter. The parts go in the cells to its right, over anything there.</p>
      <div className="flex flex-wrap gap-x-4 gap-y-1">
        {[[',', 'Comma'], [';', 'Semicolon'], [' ', 'Space'], ['\t', 'Tab'], ['own', 'Other:']].map(([v, l]) => (
          <label key={l} className="flex items-center gap-1.5"><input type="radio" name="by" checked={by === v} onChange={() => setBy(v)} className="accent-[#217346]" />{l}</label>
        ))}
        <input value={own} onChange={(e) => (setOwn(e.target.value), setBy('own'))} aria-label="Other delimiter" className="w-12 h-6 px-1 border border-slate-300 rounded" />
      </div>
      <div className="text-slate-600">Data preview</div>
      <div className="border border-slate-300 overflow-auto max-h-32 font-mono">
        <table><tbody>{parts.map((p, i) => <tr key={i}>{p.map((x, j) => <td key={j} className="px-2 py-0.5 border-r border-b border-slate-200 whitespace-nowrap">{x}</td>)}</tr>)}</tbody></table>
      </div>
    </DialogShell>
  );
};

// ---------- Paste special ----------

export type PasteWhat = 'all' | 'values' | 'formulas' | 'formats';
export const PasteSpecialDialog: React.FC<{ onPaste: (what: PasteWhat, transpose: boolean) => void; onClose: () => void }> = ({ onPaste, onClose }) => {
  const [what, setWhat] = useState<PasteWhat>('values');
  const [flip, setFlip] = useState(false);
  return (
    <DialogShell title="Paste special" onClose={onClose} footer={<Buttons onClose={onClose} onOk={() => onPaste(what, flip)} />}>
      <div className="grid grid-cols-2 gap-1.5">
        {([['all', 'All'], ['values', 'Values'], ['formulas', 'Formulas'], ['formats', 'Formats']] as const).map(([v, l]) => (
          <label key={v} className="flex items-center gap-2"><input type="radio" name="what" checked={what === v} onChange={() => setWhat(v)} className="accent-[#217346]" />{l}</label>
        ))}
      </div>
      <label className="flex items-center gap-2 pt-2 border-t border-slate-200"><input type="checkbox" checked={flip} onChange={(e) => setFlip(e.target.checked)} className="accent-[#217346]" />Transpose (turn rows into columns)</label>
    </DialogShell>
  );
};

// ---------- Data validation ----------

export const ValidationDialog: React.FC<{ range: string; current?: SheetValidation; onSave: (v: SheetValidation | null) => void; onClose: () => void }> = ({ range, current, onSave, onClose }) => {
  const [kind, setKind] = useState<SheetValidation['kind'] | 'any'>(current?.kind ?? 'list');
  const [list, setList] = useState(current?.list?.join(', ') ?? '');
  const [min, setMin] = useState(current?.min ?? '');
  const [max, setMax] = useState(current?.max ?? '');
  const items = list.split(',').map((x) => x.trim()).filter(Boolean);
  return (
    <DialogShell title={`Data validation: ${range}`} onClose={onClose} footer={<Buttons onClose={onClose} off={kind === 'list' ? !items.length : kind !== 'any' && !min && !max} onOk={() => onSave(kind === 'any' ? null : kind === 'list' ? { ref: range, kind, list: items } : { ref: range, kind, min, max })} />}>
      <label className="block space-y-1">
        <span className="text-slate-600">Allow</span>
        <select value={kind} onChange={(e) => setKind(e.target.value as typeof kind)} className={field}>
          <option value="any">Any value</option>
          <option value="list">List</option>
          <option value="number">Number</option>
          <option value="date">Date</option>
        </select>
      </label>
      {kind === 'list' && (
        <label className="block space-y-1"><span className="text-slate-600">Source (separate items with commas)</span><input autoFocus value={list} onChange={(e) => setList(e.target.value)} placeholder="North, South, East, West" className={field} /></label>
      )}
      {(kind === 'number' || kind === 'date') && (
        <div className="grid grid-cols-2 gap-2">
          <label className="block space-y-1"><span className="text-slate-600">Minimum</span><input value={min} onChange={(e) => setMin(e.target.value)} placeholder={kind === 'date' ? '2026-01-01' : '0'} className={field} /></label>
          <label className="block space-y-1"><span className="text-slate-600">Maximum</span><input value={max} onChange={(e) => setMax(e.target.value)} placeholder={kind === 'date' ? '2026-03-31' : '100'} className={field} /></label>
        </div>
      )}
    </DialogShell>
  );
};

// ---------- Goal seek, notes, names ----------

export const GoalSeekDialog: React.FC<{ cell: string; onSeek: (set: string, to: number, by: string) => string; onClose: () => void }> = ({ cell, onSeek, onClose }) => {
  const [set, setSet] = useState(cell);
  const [to, setTo] = useState('');
  const [by, setBy] = useState('');
  const [said, setSaid] = useState('');
  const one = (s: string) => /^\$?[A-Z]{1,3}\$?\d+$/i.test(s.trim());
  return (
    <DialogShell title="Goal Seek" onClose={onClose} footer={<Buttons onClose={onClose} off={!one(set) || !one(by) || to.trim() === '' || !Number.isFinite(Number(to))} onOk={() => setSaid(onSeek(set.trim(), Number(to), by.trim()))} />}>
      {([['Set cell', set, setSet], ['To value', to, setTo], ['By changing cell', by, setBy]] as const).map(([l, v, put]) => (
        <label key={l} className="grid grid-cols-[110px_1fr] items-center"><span className="text-slate-600">{l}</span><input value={v} onChange={(e) => put(e.target.value)} className={field} /></label>
      ))}
      {said && <p className="text-slate-800">{said}</p>}
    </DialogShell>
  );
};

export const NoteDialog: React.FC<{ cell: string; note: string; onSave: (text: string) => void; onClose: () => void }> = ({ cell, note, onSave, onClose }) => {
  const [text, setText] = useState(note);
  return (
    <DialogShell title={`Note on ${cell}`} onClose={onClose} footer={<Buttons onClose={onClose} onOk={() => onSave(text.trim())} label="Save" />}>
      <textarea autoFocus rows={4} value={text} onChange={(e) => setText(e.target.value)} aria-label="Note" className="w-full p-2 border border-slate-300 rounded bg-[#fffbe0] focus:outline-none focus:border-[#217346]" />
    </DialogShell>
  );
};

export const NamesDialog: React.FC<{ names: Record<string, string>; range: string; onChange: (names: Record<string, string>) => void; onGo: (ref: string) => void; onClose: () => void }> = ({ names, range, onChange, onGo, onClose }) => {
  const [name, setName] = useState('');
  const [ref, setRef] = useState(range);
  const bad = !/^[A-Za-z_][\w.]*$/.test(name) || /^([A-Z]{1,3}\d+|[RC]\d*)$/i.test(name);
  return (
    <DialogShell title="Name Manager" wide onClose={onClose} footer={<button className={ok} onClick={onClose}>Close</button>}>
      <div className="border border-slate-300 rounded divide-y divide-slate-200 max-h-40 overflow-y-auto">
        {Object.entries(names).map(([n, r]) => (
          <div key={n} className="flex items-center gap-2 px-2 h-7">
            <button onClick={() => onGo(r)} className="font-semibold text-[#217346] hover:underline">{n}</button>
            <span className="font-mono text-slate-600 truncate">={r}</span>
            <button onClick={() => onChange(Object.fromEntries(Object.entries(names).filter(([x]) => x !== n)))} aria-label={`Delete ${n}`} className="ml-auto text-slate-400 hover:text-rose-600"><X className="w-3.5 h-3.5" /></button>
          </div>
        ))}
        {!Object.keys(names).length && <p className="p-2 text-slate-500">No names yet. Use a name in place of a range: =SUM(Sales).</p>}
      </div>
      <div className="flex gap-2">
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Name" aria-label="Name" className={field} />
        <input value={ref} onChange={(e) => setRef(e.target.value)} aria-label="Refers to" className={`${field} font-mono`} />
        <button className={ok} disabled={bad || !ref.trim()} onClick={() => (onChange({ ...names, [name]: ref.trim().replace(/^=/, '') }), setName(''))}>Add</button>
      </div>
    </DialogShell>
  );
};

// ---------- PivotTable ----------

export const PivotDialog: React.FC<{ range: string; onCreate: (ref: string) => void; onClose: () => void }> = ({ range, onCreate, onClose }) => {
  const [ref, setRef] = useState(range);
  const area = parseRange(ref);
  return (
    <DialogShell title="PivotTable from table or range" onClose={onClose} footer={<Buttons onClose={onClose} off={!area || area.r2 <= area.r1} onOk={() => onCreate(ref.trim().toUpperCase())} />}>
      <label className="block space-y-1"><span className="text-slate-600">Table/Range (its first row the headers)</span><input value={ref} onChange={(e) => setRef(e.target.value)} className={`${field} font-mono`} /></label>
      <p className="text-slate-600">It goes on a new worksheet, where you choose its fields.</p>
    </DialogShell>
  );
};

type Area = 'filters' | 'cols' | 'rows' | 'values';
const AREAS: { id: Area; label: string }[] = [
  { id: 'filters', label: 'Filters' },
  { id: 'cols', label: 'Columns' },
  { id: 'rows', label: 'Rows' },
  { id: 'values', label: 'Values' },
];

// Which fields a PivotTable has where: ticked in the list, dragged between areas, or moved from a field's own menu
export const PivotPane: React.FC<{ wb: Workbook; calc: Calc; pivot: SheetPivot; onChange: (p: SheetPivot) => void; onRefresh: () => void; onClose: () => void }> = ({ wb, calc, pivot, onChange, onRefresh, onClose }) => {
  const [find, setFind] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const [drag, setDrag] = useState<{ field: string; from: Area | null; i: number } | null>(null);
  const src = useMemo(() => pivotSource(wb, calc, pivot), [wb, calc, pivot]);
  if (!src) return <aside className="w-64 shrink-0 border-l border-[#d1d1d1] bg-white p-3 text-xs text-slate-600">The PivotTable&rsquo;s source, {pivot.source}!{pivot.ref}, is no longer in the workbook.</aside>;
  const fields = pivotFields(src);
  const numeric = (f: string) => {
    const i = src.headers.indexOf(f);
    const filled = i < 0 ? [] : src.rows.filter((r) => r.text[i] !== '');
    return filled.length > 0 && !src.dates.has(f) && filled.every((r) => r.num[i] !== null);
  };
  const base = (f: string) => (src.headers.includes(f) ? f : f.replace(/ \([A-Za-z]+\)$/, ''));
  const without = (p: SheetPivot, from: Area | null, i: number): SheetPivot =>
    from === 'values' ? { ...p, values: p.values.filter((_, j) => j !== i) } : from === 'filters' ? { ...p, filters: (p.filters ?? []).filter((_, j) => j !== i) } : from ? { ...p, [from]: p[from].filter((_, j) => j !== i) } : p;
  const put = (f: string, to: Area, p = pivot): SheetPivot => {
    if (to === 'values') return { ...p, values: [...p.values, { field: base(f), how: numeric(base(f)) ? 'Sum' : 'Count' }] };
    // A field is in one of rows, columns and filters at a time, as in Excel
    const clean = { ...p, rows: p.rows.filter((x) => x !== f), cols: p.cols.filter((x) => x !== f), filters: (p.filters ?? []).filter((x) => x.field !== f) };
    return to === 'filters' ? { ...clean, filters: [...clean.filters, { field: f, values: [] }] } : { ...clean, [to]: [...clean[to], f] };
  };
  const inUse = (f: string) => pivot.rows.includes(f) || pivot.cols.includes(f) || pivot.values.some((v) => v.field === f) || !!pivot.filters?.some((x) => x.field === f);
  const tick = (f: string) =>
    onChange(inUse(f) ? { ...pivot, rows: pivot.rows.filter((x) => x !== f), cols: pivot.cols.filter((x) => x !== f), values: pivot.values.filter((v) => v.field !== f), filters: pivot.filters?.filter((x) => x.field !== f) } : put(f, numeric(f) ? 'values' : 'rows'));
  const items = (a: Area) => (a === 'values' ? pivot.values.map((v) => ({ field: v.field, label: valueName(v) })) : a === 'filters' ? (pivot.filters ?? []).map((f) => ({ field: f.field, label: f.values.length ? `${f.field} (${f.values.length})` : f.field })) : pivot[a].map((f) => ({ field: f, label: f })));
  return (
    <aside className="w-64 shrink-0 flex flex-col min-h-0 border-l border-[#d1d1d1] bg-[#faf9f8] text-[12px] text-[#242424] select-none" data-ref="pivot-pane" onMouseDown={(e) => e.stopPropagation()}>
      <div className="flex items-center px-3 h-9 shrink-0">
        <span className="text-[15px] text-[#217346] font-semibold">PivotTable Fields</span>
        <button onClick={onRefresh} title="Refresh from the source data" aria-label="Refresh" className="ml-auto w-6 h-6 grid place-items-center rounded hover:bg-[#edebe9]"><RefreshCw className="w-3.5 h-3.5" /></button>
        <button onClick={onClose} aria-label="Close PivotTable Fields" className="w-6 h-6 grid place-items-center rounded hover:bg-[#edebe9]"><X className="w-3.5 h-3.5" /></button>
      </div>
      <div className="px-3 shrink-0"><label className="flex items-center gap-1.5 h-7 px-2 border border-[#c8c6c4] bg-white"><Search className="w-3 h-3 text-slate-500" /><input value={find} onChange={(e) => setFind(e.target.value)} placeholder="Search" aria-label="Search fields" className="flex-1 min-w-0 outline-none select-text" /></label></div>
      <div className="mx-3 my-1.5 flex-1 min-h-[90px] overflow-y-auto border border-[#e1dfdd] bg-white py-1" data-ref="pivot-fields">
        {fields.filter((f) => f.toLowerCase().includes(find.toLowerCase())).map((f) => (
          <label key={f} draggable onDragStart={() => setDrag({ field: f, from: null, i: 0 })} className="flex items-center gap-2 h-6 px-2 hover:bg-[#e3f1e8] cursor-pointer">
            <input type="checkbox" checked={inUse(f)} onChange={() => tick(f)} className="accent-[#217346]" />
            <span className={`truncate ${inUse(f) ? 'font-semibold' : ''}`}>{f}</span>
          </label>
        ))}
      </div>
      <p className="px-3 text-[11px] text-[#605e5c] shrink-0">Drag fields between areas below:</p>
      <div className="grid grid-cols-2 gap-px m-3 mt-1 bg-[#e1dfdd] border border-[#e1dfdd] shrink-0">
        {AREAS.map((a) => (
          <div
            key={a.id}
            data-ref={`pivot-${a.id}`}
            onDragOver={(e) => e.preventDefault()}
            onDrop={() => {
              if (drag) onChange(put(drag.field, a.id, without(pivot, drag.from, drag.i)));
              setDrag(null);
            }}
            className="bg-white min-h-[84px] p-1"
          >
            <div className="text-[11px] font-semibold text-[#605e5c] px-1">{a.label}</div>
            {items(a.id).map((x, i) => {
              const key = `${a.id}:${i}`;
              return (
                <div key={key} className="relative">
                  <button draggable onDragStart={() => setDrag({ field: x.field, from: a.id, i })} onClick={() => setOpen(open === key ? null : key)} title={x.label} className="w-full h-6 mt-0.5 px-1 flex items-center border border-[#e1dfdd] bg-[#faf9f8] hover:bg-[#e3f1e8] text-left">
                    <GripVertical className="w-3 h-3 shrink-0 text-[#a19f9d]" />
                    <span className="flex-1 truncate">{x.label}</span>
                    <span className="text-[8px]">▼</span>
                  </button>
                  {open === key && (
                    <>
                      <div className="fixed inset-0 z-30" onClick={() => setOpen(null)} />
                      <div className={`absolute z-40 bottom-full ${a.id === 'cols' || a.id === 'values' ? 'right-0' : 'left-0'} w-52 max-h-72 overflow-y-auto p-1.5 bg-white border border-[#c8c6c4] shadow-lg space-y-1`}>
                        {a.id === 'values' && (
                          <>
                            <label className="block">Summarise values by
                              <select value={pivot.values[i].how} onChange={(e) => onChange({ ...pivot, values: pivot.values.map((v, j) => (j === i ? { ...v, how: e.target.value as (typeof v)['how'] } : v)) })} className={field}>{PIVOT_HOWS.map((h) => <option key={h}>{h}</option>)}</select>
                            </label>
                            <label className="block">Show values as
                              <select value={pivot.values[i].show ?? ''} onChange={(e) => onChange({ ...pivot, values: pivot.values.map((v, j) => (j === i ? { ...v, show: (e.target.value || undefined) as (typeof v)['show'] } : v)) })} className={field}>{PIVOT_SHOWS.map((h) => <option key={h.label} value={h.id ?? ''}>{h.label}</option>)}</select>
                            </label>
                          </>
                        )}
                        {a.id === 'rows' && (
                          <label className="block">Sort
                            <select value={pivot.sort ?? ''} onChange={(e) => onChange({ ...pivot, sort: (e.target.value || undefined) as SheetPivot['sort'] })} className={field}><option value="">A to Z by label</option><option value="desc">Largest value first</option><option value="asc">Smallest value first</option></select>
                          </label>
                        )}
                        {a.id === 'filters' && (
                          <div className="max-h-40 overflow-y-auto">
                            {pivotValues(src, x.field).map((v) => {
                              const on = pivot.filters![i].values;
                              return (
                                <label key={v} className="flex items-center gap-2 h-6"><input type="checkbox" checked={on.includes(v)} onChange={() => onChange({ ...pivot, filters: pivot.filters!.map((f, j) => (j === i ? { ...f, values: on.includes(v) ? on.filter((y) => y !== v) : [...on, v] } : f)) })} className="accent-[#217346]" /><span className="truncate">{v}</span></label>
                              );
                            })}
                            <p className="text-[11px] text-[#605e5c]">None ticked shows them all.</p>
                          </div>
                        )}
                        {AREAS.filter((b) => b.id !== a.id).map((b) => (
                          <button key={b.id} onClick={() => (setOpen(null), onChange(put(x.field, b.id, without(pivot, a.id, i))))} className="block w-full h-6 px-1 text-left hover:bg-[#edebe9]">Move to {b.label}</button>
                        ))}
                        <button onClick={() => (setOpen(null), onChange(without(pivot, a.id, i)))} className="block w-full h-6 px-1 text-left text-[#c00000] hover:bg-[#edebe9]">Remove field</button>
                      </div>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </aside>
  );
};
