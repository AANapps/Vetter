import React, { useMemo, useState } from 'react';
import { X } from 'lucide-react';
import { Calc, CondFormat, CondRule, FilterCriterion, SheetSlicer, toText } from '../lib/spreadsheet';
import { DialogShell } from './SpreadsheetWindow';

/**
 * The spreadsheet's Excel features beyond cells: the filter menu on a header, conditional formatting rules, charts,
 * slicers and naming a table. Each changes the workbook through the window's commit, so it can be undone and is saved.
 */

const primaryBtn = 'px-3 py-1.5 rounded bg-emerald-700 hover:bg-emerald-800 text-white font-semibold disabled:opacity-50';
const secondaryBtn = 'px-3 py-1.5 rounded border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-semibold';
const fieldClass = 'w-full h-7 px-2 border border-slate-300 rounded focus:outline-none focus:border-emerald-500';

// ---------- Filter ----------

// A header's filter: sort, tick the values to keep, or a number or text condition
export const FilterMenu: React.FC<{
  header: string;
  values: string[];
  current?: FilterCriterion;
  numeric: boolean;
  onApply: (c: FilterCriterion | null) => void;
  onSort: (descending: boolean) => void;
  onClose: () => void;
}> = ({ header, values, current, numeric, onApply, onSort, onClose }) => {
  const distinct = useMemo(() => [...new Set(values.map((v) => v))].sort((a, b) => (numeric ? Number(a) - Number(b) : a.localeCompare(b))), [values, numeric]);
  const [picked, setPicked] = useState<string[]>(current?.values ?? distinct);
  const [search, setSearch] = useState('');
  const [op, setOp] = useState<FilterCriterion['op'] | ''>(current?.op ?? '');
  const [value, setValue] = useState(current?.value ?? '');
  const shown = distinct.filter((v) => v.toLowerCase().includes(search.toLowerCase()));
  const all = picked.length === distinct.length;
  const apply = () => {
    if (op) return onApply({ op, value });
    onApply(all ? null : { values: picked });
  };
  return (
    <DialogShell
      title={`Filter: ${header}`}
      onClose={onClose}
      footer={
        <>
          <button className={secondaryBtn} onClick={() => onApply(null)}>
            Clear filter
          </button>
          <button className={primaryBtn} onClick={apply} disabled={!op && !picked.length}>
            OK
          </button>
        </>
      }
    >
      <div className="flex gap-2">
        <button className={secondaryBtn} onClick={() => onSort(false)}>
          Sort {numeric ? 'smallest to largest' : 'A to Z'}
        </button>
        <button className={secondaryBtn} onClick={() => onSort(true)}>
          Sort {numeric ? 'largest to smallest' : 'Z to A'}
        </button>
      </div>
      <label className="block space-y-1">
        <span className="text-slate-600">{numeric ? 'Number filters' : 'Text filters'}</span>
        <div className="flex gap-1.5">
          <select value={op ?? ''} onChange={(e) => setOp(e.target.value as FilterCriterion['op'] | '')} className={fieldClass}>
            <option value="">(tick values below)</option>
            {numeric ? (
              <>
                <option value=">">Greater than</option>
                <option value=">=">Greater than or equal to</option>
                <option value="<">Less than</option>
                <option value="<=">Less than or equal to</option>
                <option value="=">Equals</option>
                <option value="<>">Does not equal</option>
                <option value="top">Top N</option>
                <option value="bottom">Bottom N</option>
              </>
            ) : (
              <>
                <option value="=">Equals</option>
                <option value="<>">Does not equal</option>
                <option value="contains">Contains</option>
              </>
            )}
            <option value="blank">Blanks only</option>
            <option value="nonblank">Not blank</option>
          </select>
          {op && op !== 'blank' && op !== 'nonblank' && <input value={value} onChange={(e) => setValue(e.target.value)} placeholder={op === 'top' || op === 'bottom' ? '10' : 'value'} className={`${fieldClass} w-28`} />}
        </div>
      </label>
      {!op && (
        <div className="space-y-1.5">
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search" className={fieldClass} />
          <div className="max-h-48 overflow-y-auto border border-slate-200 rounded p-1.5 space-y-0.5">
            <label className="flex items-center gap-2 font-semibold">
              <input type="checkbox" checked={all} onChange={() => setPicked(all ? [] : distinct)} />
              (Select all)
            </label>
            {shown.map((v) => (
              <label key={v} className="flex items-center gap-2">
                <input type="checkbox" checked={picked.includes(v)} onChange={() => setPicked((p) => (p.includes(v) ? p.filter((x) => x !== v) : [...p, v]))} />
                {v === '' ? '(Blanks)' : v}
              </label>
            ))}
          </div>
        </div>
      )}
    </DialogShell>
  );
};

// ---------- Conditional formatting ----------

const RULES: { rule: CondRule; label: string; values: 0 | 1 | 2 }[] = [
  { rule: 'greater', label: 'Greater than', values: 1 },
  { rule: 'less', label: 'Less than', values: 1 },
  { rule: 'between', label: 'Between', values: 2 },
  { rule: 'equal', label: 'Equal to', values: 1 },
  { rule: 'contains', label: 'Text that contains', values: 1 },
  { rule: 'duplicate', label: 'Duplicate values', values: 0 },
  { rule: 'unique', label: 'Unique values', values: 0 },
  { rule: 'top', label: 'Top N items', values: 1 },
  { rule: 'bottom', label: 'Bottom N items', values: 1 },
  { rule: 'above', label: 'Above average', values: 0 },
  { rule: 'below', label: 'Below average', values: 0 },
  { rule: 'blank', label: 'Blank cells', values: 0 },
  { rule: 'scale', label: 'Colour scale (green, by value)', values: 0 },
];
export const STYLE_CLASS: Record<CondFormat['style'], string> = {
  red: 'bg-rose-100 text-rose-800',
  green: 'bg-emerald-100 text-emerald-800',
  yellow: 'bg-amber-100 text-amber-900',
  bold: 'font-bold',
};

export const CondFormatDialog: React.FC<{
  range: string;
  rules: CondFormat[];
  onAdd: (f: CondFormat) => void;
  onRemove: (i: number) => void;
  onClose: () => void;
}> = ({ range, rules, onAdd, onRemove, onClose }) => {
  const [rule, setRule] = useState<CondRule>('greater');
  const [value, setValue] = useState('');
  const [value2, setValue2] = useState('');
  const [style, setStyle] = useState<CondFormat['style']>('red');
  const spec = RULES.find((r) => r.rule === rule)!;
  return (
    <DialogShell
      title="Conditional formatting"
      onClose={onClose}
      footer={
        <>
          <button className={secondaryBtn} onClick={onClose}>
            Close
          </button>
          <button
            className={primaryBtn}
            disabled={(spec.values > 0 && !value.trim() && rule !== 'top' && rule !== 'bottom') || (spec.values > 1 && !value2.trim())}
            onClick={() => onAdd({ ref: range, rule, ...(spec.values > 0 && { value: value.trim() || '10' }), ...(spec.values > 1 && { value2: value2.trim() }), style })}
          >
            Add rule to {range}
          </button>
        </>
      }
    >
      <label className="block space-y-1">
        <span className="text-slate-600">Format cells that are</span>
        <select value={rule} onChange={(e) => setRule(e.target.value as CondRule)} className={fieldClass}>
          {RULES.map((r) => (
            <option key={r.rule} value={r.rule}>
              {r.label}
            </option>
          ))}
        </select>
      </label>
      {spec.values > 0 && (
        <div className="flex gap-2 items-center">
          <input value={value} onChange={(e) => setValue(e.target.value)} placeholder={rule === 'top' || rule === 'bottom' ? '10' : 'value'} className={fieldClass} />
          {spec.values > 1 && (
            <>
              <span className="text-slate-500">and</span>
              <input value={value2} onChange={(e) => setValue2(e.target.value)} placeholder="value" className={fieldClass} />
            </>
          )}
        </div>
      )}
      {rule !== 'scale' && (
        <label className="block space-y-1">
          <span className="text-slate-600">With</span>
          <select value={style} onChange={(e) => setStyle(e.target.value as CondFormat['style'])} className={fieldClass}>
            <option value="red">Light red fill with dark red text</option>
            <option value="green">Green fill with dark green text</option>
            <option value="yellow">Yellow fill with dark yellow text</option>
            <option value="bold">Bold text</option>
          </select>
        </label>
      )}
      {rules.length > 0 && (
        <div className="space-y-1">
          <div className="text-slate-600">Rules on this sheet</div>
          {rules.map((f, i) => (
            <div key={i} className="flex items-center gap-2 px-2 py-1 border border-slate-200 rounded">
              <span className={`w-3 h-3 rounded-sm ${STYLE_CLASS[f.style]} border border-slate-300`} />
              <span className="flex-1">
                {RULES.find((r) => r.rule === f.rule)?.label} {f.value ?? ''} {f.value2 ? `and ${f.value2}` : ''} · {f.ref}
              </span>
              <button onClick={() => onRemove(i)} className="text-slate-400 hover:text-rose-600" aria-label="Delete rule">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </DialogShell>
  );
};

// ---------- Slicers ----------

export const SlicerBox: React.FC<{ slicer: SheetSlicer; values: string[]; onChange: (s: SheetSlicer) => void; onDelete: () => void }> = ({ slicer, values, onChange, onDelete }) => (
  <div className="bg-white border border-slate-300 rounded shadow-md w-44 select-none" onMouseDown={(e) => e.stopPropagation()}>
    <div className="flex items-center gap-1 px-2 py-1 border-b border-slate-200 bg-slate-50">
      <span className="flex-1 text-xs font-semibold text-slate-800 truncate">{slicer.column}</span>
      {slicer.selected.length > 0 && (
        <button onClick={() => onChange({ ...slicer, selected: [] })} className="text-[10px] text-emerald-700 hover:underline" title="Clear filter">
          Clear
        </button>
      )}
      <button onClick={onDelete} className="p-0.5 text-slate-400 hover:text-rose-600" aria-label="Delete slicer">
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
    <div className="p-1.5 space-y-1 max-h-48 overflow-y-auto">
      {values.map((v) => {
        const on = slicer.selected.includes(v);
        return (
          <button
            key={v}
            onClick={(e) => onChange({ ...slicer, selected: e.ctrlKey || e.metaKey ? (on ? slicer.selected.filter((x) => x !== v) : [...slicer.selected, v]) : on && slicer.selected.length === 1 ? [] : [v] })}
            className={`w-full text-left px-2 py-1 rounded text-[11px] border ${on ? 'bg-sky-100 border-sky-400 text-sky-900 font-semibold' : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'}`}
          >
            {v || '(blank)'}
          </button>
        );
      })}
      <p className="text-[9px] text-slate-400 px-1">Ctrl+click to pick several</p>
    </div>
  </div>
);

// ---------- Tables ----------

export const TableDialog: React.FC<{ range: string; name: string; taken: string[]; title: string; onSave: (name: string, ref: string, style: 'blue' | 'green' | 'orange' | 'gray') => void; onClose: () => void }> = ({
  range,
  name,
  taken,
  title,
  onSave,
  onClose,
}) => {
  const [n, setN] = useState(name);
  const [ref, setRef] = useState(range);
  const [style, setStyle] = useState<'blue' | 'green' | 'orange' | 'gray'>('blue');
  const valid = /^[A-Za-z_][A-Za-z0-9_.]*$/.test(n) && !/^[A-Za-z]{1,3}\d+$/.test(n);
  const clash = taken.some((t) => t.toLowerCase() === n.toLowerCase());
  return (
    <DialogShell
      title={title}
      onClose={onClose}
      footer={
        <>
          <button className={secondaryBtn} onClick={onClose}>
            Cancel
          </button>
          <button className={primaryBtn} disabled={!valid || clash || !/^[A-Z]+\d+:[A-Z]+\d+$/i.test(ref)} onClick={() => onSave(n, ref.toUpperCase(), style)}>
            OK
          </button>
        </>
      }
    >
      <label className="block space-y-1">
        <span className="text-slate-600">Where is the data for your table? (row 1 holds the headers)</span>
        <input value={ref} onChange={(e) => setRef(e.target.value)} className={`${fieldClass} font-mono`} />
      </label>
      <label className="block space-y-1">
        <span className="text-slate-600">Table name</span>
        <input value={n} onChange={(e) => setN(e.target.value)} className={`${fieldClass} font-mono`} />
        {!valid && <span className="text-rose-600">Start with a letter; letters, numbers and _ only, and not a cell address.</span>}
        {valid && clash && <span className="text-rose-600">There's already a table with that name.</span>}
      </label>
      <label className="block space-y-1">
        <span className="text-slate-600">Style</span>
        <select value={style} onChange={(e) => setStyle(e.target.value as 'blue')} className={fieldClass}>
          <option value="blue">Blue, banded rows</option>
          <option value="green">Green, banded rows</option>
          <option value="orange">Orange, banded rows</option>
          <option value="gray">Grey, banded rows</option>
        </select>
      </label>
    </DialogShell>
  );
};

export const TABLE_STYLE: Record<string, { head: string; band: string }> = {
  blue: { head: 'bg-sky-700 text-white font-semibold', band: 'bg-sky-50' },
  green: { head: 'bg-emerald-700 text-white font-semibold', band: 'bg-emerald-50' },
  orange: { head: 'bg-orange-600 text-white font-semibold', band: 'bg-orange-50' },
  gray: { head: 'bg-slate-600 text-white font-semibold', band: 'bg-slate-100' },
};

export const PickDialog: React.FC<{ title: string; label: string; options: string[]; onPick: (v: string) => void; onClose: () => void }> = ({ title, label, options, onPick, onClose }) => {
  const [v, setV] = useState(options[0] ?? '');
  return (
    <DialogShell
      title={title}
      onClose={onClose}
      footer={
        <>
          <button className={secondaryBtn} onClick={onClose}>
            Cancel
          </button>
          <button className={primaryBtn} disabled={!v} onClick={() => onPick(v)}>
            OK
          </button>
        </>
      }
    >
      <label className="block space-y-1">
        <span className="text-slate-600">{label}</span>
        <select value={v} onChange={(e) => setV(e.target.value)} className={fieldClass}>
          {options.map((o) => (
            <option key={o}>{o}</option>
          ))}
        </select>
      </label>
    </DialogShell>
  );
};

export const columnValues = (calc: Calc, sheet: number, r1: number, r2: number, c: number) => {
  const out: string[] = [];
  for (let r = r1; r <= r2; r++) {
    const v = calc.value(sheet, r, c);
    out.push(v === null ? '' : toText(v));
  }
  return out;
};
