import React, { useState } from 'react';
import { CellFormat, CellValue } from '../lib/spreadsheet';
import { FORMATS, FormatKind, decimalsIn, displayValue, formatCode, formatColour, formatKind, withDecimals } from '../lib/sheetFormat';
import { DialogShell } from './SpreadsheetWindow';

/** The spreadsheet's number formats: the ribbon's list, and Format Cells (Ctrl+1) with every category and custom codes. */

const primaryBtn = 'px-3 py-1.5 rounded bg-emerald-700 hover:bg-emerald-800 text-white font-semibold disabled:opacity-50';
const secondaryBtn = 'px-3 py-1.5 rounded border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-semibold';
const fieldClass = 'w-full h-7 px-2 border border-slate-300 rounded bg-white focus:outline-none focus:border-emerald-500';

// The ribbon's list, with what each would make of the cell
export const QUICK_FORMATS: { label: string; format: CellFormat }[] = [
  { label: 'General', format: 'general' },
  { label: 'Number', format: 'number' },
  { label: 'Currency', format: 'currency' },
  { label: 'Accounting', format: FORMATS.accounting },
  { label: 'Short Date', format: FORMATS.shortDate },
  { label: 'Long Date', format: FORMATS.longDate },
  { label: '4 Feb', format: 'd mmm' },
  { label: 'Feb 4', format: 'mmm d' },
  { label: '4 Feb 2026', format: 'd mmm yyyy' },
  { label: '04/02 (day/month)', format: 'dd/mm' },
  { label: '02/04 (month/day)', format: 'mm/dd' },
  { label: 'Time', format: FORMATS.time },
  { label: 'Percentage', format: 'percent' },
  { label: 'Fraction', format: FORMATS.fraction },
  { label: 'Scientific', format: FORMATS.scientific },
  { label: 'Text', format: FORMATS.text },
];
const KIND_LABEL: Record<FormatKind, string> = { general: 'General', number: 'Number', currency: 'Currency', accounting: 'Accounting', date: 'Date', time: 'Time', percent: 'Percentage', fraction: 'Fraction', scientific: 'Scientific', text: 'Text' };
export const formatLabel = (f: CellFormat) => QUICK_FORMATS.find((q) => q.format === f)?.label ?? KIND_LABEL[formatKind(f)];

const DATES = ['dd/mm/yyyy', 'dd mmmm yyyy', 'dddd, d mmmm yyyy', 'd mmm yyyy', 'dd-mmm-yy', 'dd/mm/yy', 'd/m/yyyy', 'd/m/yy', 'dd.mm.yyyy', 'yyyy-mm-dd', 'mm/dd/yyyy', 'mmmm d, yyyy', 'mmm-yy', 'mmmm yyyy', 'd mmmm', 'mmmm d', 'd mmm', 'mmm d', 'mmm d, yyyy', 'dd/mm', 'mm/dd', 'd/m', 'm/d', 'm/d/yyyy', 'dddd', 'yyyy', 'dd/mm/yyyy hh:mm'];
const TIMES = ['hh:mm:ss', 'hh:mm', 'h:mm AM/PM', 'h:mm:ss AM/PM', '[h]:mm:ss', 'mm:ss', 'dd/mm/yyyy hh:mm'];
const FRACTIONS: [string, string][] = [['# ?/?', 'Up to one digit (1/4)'], ['# ??/??', 'Up to two digits (21/25)'], ['# ???/???', 'Up to three digits (312/943)']];
const CUSTOM = ['General', '0', '0.00', '#,##0', '#,##0.00', '#,##0;[Red]-#,##0', '£#,##0', '£#,##0.00', '£#,##0.00;[Red]-£#,##0.00', '0%', '0.00%', '0.00E+00', 'dd/mm/yyyy', 'dd-mmm-yy', 'mmm-yy', 'yyyy-mm-dd', 'hh:mm', '[h]:mm:ss', '#,##0,"k"', '0.0,,"m"', '00000', '@'];
const SYMBOLS = [['£', '£ Pound'], ['$', '$ Dollar'], ['€', '€ Euro'], ['¥', '¥ Yen']];
const CATEGORIES = ['general', 'number', 'currency', 'accounting', 'date', 'time', 'percent', 'fraction', 'scientific', 'text', 'custom'] as const;
type Category = (typeof CATEGORIES)[number];

const FORTY_FIVE_THOUSAND = 45000; // a day in 2023, to show date types when the cell has no date

export const FormatCellsDialog: React.FC<{ value: CellValue; format: CellFormat; range: string; onApply: (f: CellFormat) => void; onClose: () => void }> = ({ value, format, range, onApply, onClose }) => {
  const kind = formatKind(format);
  const code = formatCode(format);
  const [cat, setCat] = useState<Category>(kind);
  const [places, setPlaces] = useState(['number', 'currency', 'accounting', 'percent', 'scientific'].includes(kind) ? decimalsIn(format) : 2);
  const [comma, setComma] = useState(kind === 'number' ? code.includes(',') : true);
  const [symbol, setSymbol] = useState(/[£$€¥]/.exec(code)?.[0] ?? '£');
  const [red, setRed] = useState(/\[red\]/i.test(code));
  const [date, setDate] = useState(kind === 'date' ? code : DATES[0]);
  const [time, setTime] = useState(kind === 'time' ? code : TIMES[0]);
  const [fraction, setFraction] = useState(kind === 'fraction' ? code : FRACTIONS[0][0]);
  const [custom, setCustom] = useState(code);

  const built = ((): CellFormat => {
    const signed = (base: string) => withDecimals(red ? `${base};[Red]-${base}` : base, places);
    switch (cat) {
      case 'general': return 'general';
      case 'number': return signed(comma ? '#,##0' : '0');
      case 'currency': return signed(`${symbol}#,##0`);
      case 'accounting': return withDecimals(FORMATS.accounting.replace(/£/g, symbol), places);
      case 'date': return date;
      case 'time': return time;
      case 'percent': return withDecimals('0%', places);
      case 'fraction': return fraction;
      case 'scientific': return withDecimals('0E+00', places);
      case 'text': return '@';
      case 'custom': return /^general$/i.test(custom.trim()) ? 'general' : custom;
    }
  })();
  const sample = displayValue(value, built);
  const pick = (c: Category) => {
    if (c === 'custom') setCustom(formatCode(built));
    setCat(c);
  };
  const example = (f: string) => {
    const own = displayValue(value, f);
    return typeof value === 'number' || own !== displayValue(value) ? own : displayValue(FORTY_FIVE_THOUSAND + 0.5625, f);
  };

  const list = (options: [string, string][], at: string, set: (v: string) => void, label: string) => (
    <div role="listbox" aria-label={label} className="h-32 overflow-y-auto border border-slate-300 rounded">
      {options.map(([v, text]) => (
        <button key={v} type="button" role="option" aria-selected={v === at} onClick={() => set(v)} className={`block w-full px-2 h-6 text-left truncate ${v === at ? 'bg-emerald-700 text-white' : 'hover:bg-emerald-50'}`}>
          {text}
        </button>
      ))}
    </div>
  );
  const withOwn = (types: string[], own: string) => (types.includes(own) ? types : [own, ...types]).map((t): [string, string] => [t, example(t)]);

  return (
    <DialogShell
      title={`Format cells: ${range}`}
      wide
      onClose={onClose}
      footer={
        <>
          <button className={secondaryBtn} onClick={onClose}>
            Cancel
          </button>
          <button className={primaryBtn} disabled={cat === 'custom' && !custom.trim()} onClick={() => onApply(built)}>
            OK
          </button>
        </>
      }
    >
      <div className="flex gap-3">
        <div role="listbox" aria-label="Category" className="w-28 shrink-0 border border-slate-300 rounded py-0.5 self-start">
          {CATEGORIES.map((c) => (
            <button key={c} type="button" role="option" aria-selected={c === cat} onClick={() => pick(c)} className={`block w-full px-2 h-6 text-left ${c === cat ? 'bg-emerald-700 text-white' : 'hover:bg-emerald-50'}`}>
              {c === 'custom' ? 'Custom' : KIND_LABEL[c]}
            </button>
          ))}
        </div>
        <div className="flex-1 min-w-0 space-y-3">
          <div className="border border-slate-200 rounded px-2 py-1.5">
            <div className="text-[11px] text-slate-500">Sample</div>
            <div data-ref="format-sample" className="h-5 truncate text-slate-900" style={{ color: formatColour(value, built) }}>{sample}</div>
          </div>
          {['number', 'currency', 'accounting', 'percent', 'scientific'].includes(cat) && (
            <label className="flex items-center gap-2 text-slate-700">
              Decimal places
              <input type="number" min={0} max={15} value={places} onChange={(e) => setPlaces(Math.max(0, Math.min(15, Math.round(Number(e.target.value)) || 0)))} className={`${fieldClass} !w-16`} />
            </label>
          )}
          {cat === 'number' && (
            <label className="flex items-center gap-1.5 text-slate-700">
              <input type="checkbox" checked={comma} onChange={(e) => setComma(e.target.checked)} className="accent-emerald-700" />
              Use 1000 separator (,)
            </label>
          )}
          {(cat === 'currency' || cat === 'accounting') && (
            <label className="flex items-center gap-2 text-slate-700">
              Symbol
              <select value={symbol} onChange={(e) => setSymbol(e.target.value)} className={`${fieldClass} !w-28`}>
                {SYMBOLS.map(([v, l]) => (
                  <option key={v} value={v}>{l}</option>
                ))}
              </select>
            </label>
          )}
          {(cat === 'number' || cat === 'currency') && (
            <label className="flex items-center gap-1.5 text-slate-700">
              <input type="checkbox" checked={red} onChange={(e) => setRed(e.target.checked)} className="accent-emerald-700" />
              Negative numbers in red
            </label>
          )}
          {cat === 'date' && list(withOwn(DATES, date), date, setDate, 'Date type')}
          {cat === 'time' && list(withOwn(TIMES, time), time, setTime, 'Time type')}
          {cat === 'fraction' && list(FRACTIONS, fraction, setFraction, 'Fraction type')}
          {cat === 'custom' && (
            <>
              <label className="block space-y-1">
                <span className="text-slate-600">Type</span>
                <input value={custom} onChange={(e) => setCustom(e.target.value)} spellCheck={false} className={`${fieldClass} font-mono`} />
              </label>
              {list(CUSTOM.map((c): [string, string] => [c, c]), custom, setCustom, 'Custom formats')}
            </>
          )}
          {cat === 'general' && <p className="text-slate-500">Shows the value as it was entered, with no set format.</p>}
          {cat === 'text' && <p className="text-slate-500">Numbers typed in these cells are kept as text, exactly as typed.</p>}
          {cat === 'date' && typeof value === 'string' && value !== '' && displayValue(value, 'dd/mm/yyyy') === value && !/^\d{2}\/\d{2}\/\d{4}$/.test(value) && (
            <p className="text-slate-500">This cell holds text, not a date, so a date format won't change it. DATEVALUE turns text into a date.</p>
          )}
        </div>
      </div>
    </DialogShell>
  );
};
