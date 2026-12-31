import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AreaChart, BarChartHorizontal, ChartNoAxesCombined, Columns3, LineChart, ListChecks, PieChart, ScatterChart, StickyNote, Strikethrough, Tag, Target, AlignCenter, AlignLeft, AlignRight, BetweenHorizontalStart, BetweenVerticalStart, Bold, Copy, Grid2x2, Italic, PaintBucket, PanelTopClose, Percent, PoundSterling, Scissors, Sigma, Trash2, Underline, ArrowDownAZ, ArrowDownToLine, ArrowUpZA, ClipboardPaste, Download, FileUp, Plus, Redo2, Replace, Rows3, Table2, Undo2, X, BarChart3, Filter, Paintbrush, SlidersHorizontal, Grid3x3, Database, RefreshCw, Save, Mail, CalendarDays } from 'lucide-react';
import { createPortal } from 'react-dom';
import { AiSpark } from './icons';
import { ChartBox, CHART_KINDS } from './SheetChart';
import { GoalSeekDialog, NamesDialog, NoteDialog, PasteSpecialDialog, PasteWhat, PivotDialog, PivotPane, SortDialog, SortLevel, TextColumnsDialog, ValidationDialog, splitText } from './SheetTools';
import { addPivot, pivotDetail, refreshPivot } from '../lib/pivot';
import { CondFormatDialog, FilterMenu, PickDialog, STYLE_CLASS, SlicerBox, TABLE_STYLE, TableDialog, columnValues } from './SheetExtras';
import { FindPanel } from './SheetFindPanel';
import { DateFormatDialog, FormatCellsDialog, QUICK_FORMATS, formatLabel } from './SheetNumberFormat';
import { FindOptions, Hit, findCells, nextHit, replaceHits } from '../lib/sheetFind';
import { FORMATS, alignsRight, formatColour, stamp, stepDecimals, typedEntry } from '../lib/sheetFormat';
import { dateNumber } from '../lib/sheetDates';
import { ContextMenu } from './desk/DeskChrome';
import { OpenFileDialog } from './desk/explorer';
import { Confirm, accent } from './desk/shared';
import { flashFill } from '../lib/flashFill';
import { PowerQueryEditor } from './PowerQueryEditor';
import { queryRows, runQuery } from '../lib/powerQuery';
import { CaseFile } from '../types';
import {
  Calc,
  CellFormat,
  CellStyle,
  FUNCTION_GROUPS,
  SHEET_FUNCTIONS,
  Workbook,
  cellAddr,
  colIndex,
  colName,
  displayValue,
  freeSheetName,
  isError,
  renameSheetIn,
  parseAddr,
  parseNumber,
  parseWorkbook,
  parseRange,
  rangeText,
  Sheet,
  reorderRows,
  setCells,
  sheetFromRows,
  shiftCells,
  shiftFormula,
  toText,
  usedSize,
} from '../lib/spreadsheet';
import { parseCsv, toCsv } from '../lib/csv';
import { copyGrid, gridFromClipboard, parseTsv } from '../lib/deskData';

interface Pos {
  r: number;
  c: number;
}

interface Edit {
  sheet: number;
  r: number;
  c: number;
  draft: string;
  // Where a reference picked by clicking sits in the draft, so the next click replaces it
  point?: { start: number; end: number; anchor: Pos };
}

interface Clip {
  sheet: number;
  r: number;
  c: number;
  raw: string[][];
  values: string[][];
  tsv: string;
  cut: boolean;
  // Each cell's number format and look, which a paste brings along
  looks: Look[][];
}
interface Look {
  format?: CellFormat;
  style?: CellStyle;
}

type Dialog = 'find' | 'dupes' | 'pivot' | 'import' | 'table' | 'cf' | 'slicer' | 'query' | 'format' | 'dates' | 'sort' | 'split' | 'special' | 'validation' | 'goal' | 'note' | 'names' | null;

const DEFAULT_WIDTH = 96;
const MAX_FIT = 280;

// Columns open wide enough to read what's in them (a long note, over 45 characters, isn't counted)
const fitWidths = (wb: Workbook): Record<string, number> => {
  const out: Record<string, number> = {};
  wb.sheets.forEach((sh, i) => {
    for (const [addr, raw] of Object.entries(sh.cells)) {
      const m = /^([A-Z]+)\d+$/.exec(addr);
      if (!m || raw.startsWith('=') || raw.length > 45) continue;
      const c = [...m[1]].reduce((n, l) => n * 26 + l.charCodeAt(0) - 64, 0) - 1;
      const w = Math.min(MAX_FIT, Math.ceil(raw.length * 6.9 + 16));
      if (w > (out[`${i}:${c}`] ?? DEFAULT_WIDTH)) out[`${i}:${c}`] = w;
    }
  });
  return out;
};
const ROW_HEIGHT = 22;
// Ctrl+Shift with a number, as in Excel
const FORMAT_KEYS: Record<string, CellFormat> = { Backquote: 'general', Digit1: 'number', Digit2: 'hh:mm', Digit3: 'dd-mmm-yy', Digit4: 'currency', Digit5: '0%', Digit6: FORMATS.scientific };
// The ribbon's tabs, and the functions offered on Formulas
const TABS = ['File', 'Home', 'Insert', 'Formulas', 'Data', 'Review', 'View'] as const;
type Tab = (typeof TABS)[number];
// The ones people reach for most, first among the suggestions while typing =CO…
const COMMON = 'SUM AVERAGE COUNT COUNTA COUNTIF COUNTIFS COUNTBLANK SUMIF SUMIFS SUMPRODUCT AVERAGEIF AVERAGEIFS IF IFS IFERROR XLOOKUP VLOOKUP INDEX MATCH MAX MIN MEDIAN ROUND TEXT TRIM LEFT RIGHT MID LEN DATE TODAY FILTER UNIQUE SORT STDEV.S'.split(' ');
const suggestFor = (draft: string): string[] => {
  const typed = draft.startsWith('=') && /(?:^=|[(,+\-*/^&<>=;{ ])([A-Za-z][A-Za-z0-9.]*)$/.exec(draft)?.[1].toUpperCase();
  // Not inside quotes, and not once it's written in full
  if (!typed || (draft.match(/"/g) ?? []).length % 2) return [];
  const found = SHEET_FUNCTIONS.filter((f) => f.startsWith(typed));
  const rank = (f: string) => (f === typed ? -1 : COMMON.includes(f) ? COMMON.indexOf(f) : COMMON.length);
  return found.sort((a, b) => rank(a) - rank(b) || a.localeCompare(b)).slice(0, 8);
};
const FILLS = ['', '#ffff00', '#ffe699', '#f8cbad', '#e2efda', '#c6e0b4', '#ddebf7', '#bdd7ee', '#d9d9d9', '#217346', '#1f4e78', '#c00000'];
const INKS = ['', '#c00000', '#ff0000', '#ed7d31', '#7f6000', '#217346', '#0070c0', '#1f4e78', '#7030a0', '#7f7f7f', '#ffffff'];
const POINT_AFTER = /[=(,+\-*/^&<>:]\s*$/;

// What a value sorts by: numbers, and dates by their day however they're written
const sortNumber = (v: unknown) => (typeof v === 'number' ? v : typeof v === 'string' ? dateNumber(v) : null);

const quoteSheet = (name: string) => (/^[A-Za-z_][\w.]*$/.test(name) ? name : `'${name.replace(/'/g, "''")}'`);

// Closes brackets left open, as Excel does when a formula is entered
function closeBrackets(draft: string) {
  if (!draft.startsWith('=')) return draft;
  let depth = 0;
  let inString = false;
  for (const ch of draft) {
    if (ch === '"') inString = !inString;
    else if (!inString && ch === '(') depth++;
    else if (!inString && ch === ')') depth--;
  }
  return depth > 0 ? draft + ')'.repeat(depth) : draft;
}

interface SpreadsheetWindowProps {
  value: string;
  onChange: (json: string) => void;
  fileName: string;
  files?: CaseFile[];
  // On a desktop: exports are saved to its Files, and a file opened from Files arrives here to import
  onSaveFile?: (f: CaseFile) => void;
  // On a desktop with Mail: attaches the workbook to an email
  onEmail?: () => void;
  incoming?: { name: string; content: string; key: number };
  // In a desktop window, whose own title bar already names the file: no second one, so more rows show
  inWindow?: boolean;
  // Results review: go to a cell (A1, or Sheet!A1), shown selected (user, 2026-12-12)
  focusCell?: { ref: string; n: number };
}

export const SpreadsheetWindow: React.FC<SpreadsheetWindowProps> = ({ value, onChange, fileName, files = [], onSaveFile, onEmail, incoming, inWindow, focusCell }) => {
  const [wb, setWb] = useState<Workbook>(() => parseWorkbook(value));
  const [sheet, setSheet] = useState(0);
  const [active, setActive] = useState<Pos>({ r: 0, c: 0 });
  const [end, setEnd] = useState<Pos>({ r: 0, c: 0 });
  const [edit, setEdit] = useState<Edit | null>(null);
  const [undo, setUndo] = useState<Workbook[]>([]);
  const [redo, setRedo] = useState<Workbook[]>([]);
  const [clip, setClip] = useState<Clip | null>(null);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [findMode, setFindMode] = useState<'find' | 'replace'>('replace');
  const [toast, setToast] = useState<string | null>(null);
  const [widths, setWidths] = useState<Record<string, number>>(() => fitWidths(wb));
  const [renaming, setRenaming] = useState<number | null>(null);
  const [fillTo, setFillTo] = useState<Pos | null>(null);
  // The column whose filter menu is open (its offset in the filtered range)
  const [filterMenu, setFilterMenu] = useState<number | null>(null);

  const [tab, setTab] = useState<Tab>('Home');
  // How this person looks at the sheet, which isn't part of the answer
  const [zoom, setZoom] = useState(1);
  const [gridlines, setGridlines] = useState(true);
  const [frozen, setFrozen] = useState<Record<number, boolean>>({});
  const [frozenCol, setFrozenCol] = useState<Record<number, boolean>>({});
  const [showFormulas, setShowFormulas] = useState(false);
  const [tabMenu, setTabMenu] = useState<{ i: number; x: number } | null>(null);
  // Whether the PivotTable Fields pane was closed, and a cell's list of allowed values, dropped down
  const [paneShut, setPaneShut] = useState(false);
  const [dropList, setDropList] = useState(false);
  // Only the rows on screen are drawn, so a sheet of thousands stays quick
  const [view, setView] = useState({ top: 0, height: 900 });
  const [cellMenu, setCellMenu] = useState<{ x: number; y: number } | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const cellInputRef = useRef<HTMLInputElement>(null);
  const barInputRef = useRef<HTMLInputElement>(null);
  const mouse = useRef<null | 'select' | 'point' | 'fill'>(null);
  const resize = useRef<{ key: string; startX: number; startW: number; zoom: number } | null>(null);

  const calc = useMemo(() => new Calc(wb), [wb]);
  const current = wb.sheets[sheet];
  const used = usedSize(current);
  const rowCount = Math.max(used.rows + 30, 60);
  const colCount = Math.max(used.cols + 4, 14);
  const range = { r1: Math.min(active.r, end.r), c1: Math.min(active.c, end.c), r2: Math.max(active.r, end.r), c2: Math.max(active.c, end.c) };
  const multi = range.r1 !== range.r2 || range.c1 !== range.c2;
  // A sheet the app has just written opens wide enough to read
  const fitTo = (next: Workbook, at: number) => setWidths((w) => ({ ...w, ...Object.fromEntries(Object.entries(fitWidths(next)).filter(([k, v]) => k.startsWith(`${at}:`) && v > (w[k] ?? DEFAULT_WIDTH))) }));
  const widthOf = (c: number) => widths[`${sheet}:${c}`] ?? DEFAULT_WIDTH;
  const rawAt = (r: number, c: number, s = sheet) => wb.sheets[s]?.cells[cellAddr(r, c)] ?? '';
  const shown = (r: number, c: number, s = sheet) => displayValue(calc.value(s, r, c), wb.sheets[s].formats?.[cellAddr(r, c)]);

  const flash = (text: string) => {
    setToast(text);
    window.setTimeout(() => setToast((t) => (t === text ? null : t)), 4000);
  };

  const shut = () => {
    setDialog(null);
    focusGrid();
  };

  // Every change goes through here: it can be undone, and the answer is saved
  const commit = (next: Workbook) => {
    setUndo((u) => [...u.slice(-49), wb]);
    setRedo([]);
    setWb(next);
    onChange(JSON.stringify(next));
  };

  // A change to the sheet on show (its tables, filter, rules, charts, slicers)
  const updateSheet = (fn: (s: Sheet) => Sheet, base = wb) => commit({ ...base, sheets: base.sheets.map((s, i) => (i === sheet ? fn(s) : s)) });

  // The block of data around a cell, as Excel picks it for a table or a chart: every touching filled row and column
  const currentRegion = (p: Pos) => {
    let r1 = p.r;
    let r2 = p.r;
    let c1 = p.c;
    let c2 = p.c;
    const filledRow = (r: number) => Array.from({ length: c2 - c1 + 3 }, (_, j) => c1 - 1 + j).some((c) => c >= 0 && rawAt(r, c) !== '');
    const filledCol = (c: number) => Array.from({ length: r2 - r1 + 3 }, (_, i) => r1 - 1 + i).some((r) => r >= 0 && rawAt(r, c) !== '');
    for (let grown = true; grown; ) {
      grown = false;
      if (r1 > 0 && filledRow(r1 - 1)) (r1--, (grown = true));
      if (filledRow(r2 + 1)) (r2++, (grown = true));
      if (c1 > 0 && filledCol(c1 - 1)) (c1--, (grown = true));
      if (filledCol(c2 + 1)) (c2++, (grown = true));
    }
    return { r1, c1, r2, c2 };
  };
  const tableAt = (p: Pos, s: Sheet = current) =>
    (s.tables ?? []).find((t) => {
      const r = parseRange(t.ref);
      return r && p.r >= r.r1 && p.r <= r.r2 && p.c >= r.c1 && p.c <= r.c2;
    });
  const selectionOrRegion = () => (multi ? range : currentRegion(active));

  const allTables = wb.sheets.flatMap((s) => s.tables ?? []);
  const makeTable = (name: string, ref: string, style: 'blue' | 'green' | 'orange' | 'gray') => {
    // The table's own header look takes over from any the cells had
    const area = parseRange(ref);
    updateSheet((s) => ({
      ...s,
      tables: [...(s.tables ?? []), { name, ref, style }],
      filter: s.filter ?? { ref, criteria: {} },
      ...(s.styles && area && { styles: Object.fromEntries(Object.entries(s.styles).filter(([a]) => { const p = parseAddr(a)!; return !(p.r === area.r1 && p.c >= area.c1 && p.c <= area.c2); })) }),
    }));
    setDialog(null);
    flash(`Table ${name} made from ${ref}. Use ${name}[Column] in formulas.`);
    focusGrid();
  };

  const toggleFilter = () => {
    if (current.filter) {
      updateSheet((s) => ({ ...s, filter: undefined }));
      flash('Filter removed.');
      return;
    }
    const t = tableAt(active);
    const ref = t?.ref ?? rangeText(selectionOrRegion());
    updateSheet((s) => ({ ...s, filter: { ref, criteria: {} } }));
    flash(`Filter on ${ref}: use the ▾ buttons on the headers.`);
  };

  const filterArea = current.filter ? parseRange(current.filter.ref) : null;

  // Sorts the rows of a block (its first row the headers) by one of its columns
  const sortArea = (area: { r1: number; r2: number }, col: number, descending: boolean) => {
    const total = area.r2 - area.r1;
    if (total < 2) return;
    const order = Array.from({ length: total }, (_, i) => i).sort((a, b) => {
      const x = calc.value(sheet, area.r1 + 1 + a, col);
      const y = calc.value(sheet, area.r1 + 1 + b, col);
      const blank = (v: unknown) => v === null || v === '';
      if (blank(x) !== blank(y)) return blank(x) ? 1 : -1;
      const nx = sortNumber(x);
      const ny = sortNumber(y);
      let d = nx !== null && ny !== null ? nx - ny : nx !== null ? -1 : ny !== null ? 1 : toText(x).toLowerCase().localeCompare(toText(y).toLowerCase());
      if (descending) d = -d;
      return d || a - b;
    });
    commit(reorderRows(wb, sheet, area.r1 + 1, order, total));
    flash(`Sorted ${total} rows by ${toText(calc.value(sheet, area.r1, col)) || `column ${colName(col)}`}, ${descending ? 'largest or Z first' : 'smallest or A first'}.`);
  };

  const addChart = (kind: NonNullable<Sheet['charts']>[number]['kind'] = 'column') => {
    // Beside a PivotTable, the chart is of the table without its totals
    const size = !multi && current.pivot?.size;
    const area = size ? { r1: 0, c1: Math.max(0, (current.pivot!.rows.length || 1) - 1), r2: size.rows - 2, c2: size.cols - 1 - (current.pivot!.cols.length ? current.pivot!.values.length : 0) } : selectionOrRegion();
    if (area.r2 <= area.r1 || area.c2 <= area.c1) return flash('Select the data for the chart first: a column of labels and at least one column of numbers, with headers.');
    const ref = rangeText(area);
    const header = toText(calc.value(sheet, area.r1, area.c1 + 1));
    updateSheet((s) => ({ ...s, charts: [...(s.charts ?? []), { id: `chart-${Date.now().toString(36)}`, kind, ref, title: header ? `${header} by ${toText(calc.value(sheet, area.r1, area.c1))}` : 'Chart' }] }));
    flash(`Chart added from ${ref}. Click it for its type, titles and labels.`);
  };

  const addSlicer = (column: string) => {
    const t = tableAt(active)!;
    updateSheet((s) => ({ ...s, slicers: [...(s.slicers ?? []), { id: `slicer-${Date.now().toString(36)}`, table: t.name, column, selected: [] }] }));
    setDialog(null);
    flash(`Slicer for ${column} added: click a value to filter ${t.name}.`);
    focusGrid();
  };

  // Flash Fill: the column is filled from the examples typed at its top
  const doFlashFill = () => {
    const c = active.c;
    const t = tableAt(active);
    const area = t ? parseRange(t.ref)! : { r1: 0, r2: Math.max(used.rows - 1, 0), c1: 0, c2: Math.max(used.cols - 1, 0) };
    const first = area.r1 + 1;
    const rows: string[][] = [];
    const examples: Record<number, string> = {};
    for (let r = first; r <= area.r2; r++) {
      rows.push(Array.from({ length: Math.max(area.c2 + 1, used.cols) }, (_, j) => (j === c ? '' : toText(calc.value(sheet, r, j)))));
      const typed = rawAt(r, c);
      if (typed && !typed.startsWith('=')) examples[r - first] = typed;
    }
    const filled = flashFill(rows, examples);
    if (!filled) return flash("Flash Fill couldn't see a pattern. Type one or two more examples in this column, then try again (Ctrl+E).");
    const updates: Record<string, string> = {};
    filled.forEach((v, i) => {
      if (!rawAt(first + i, c) && v) updates[cellAddr(first + i, c)] = v;
    });
    if (!Object.keys(updates).length) return flash('Flash Fill had nothing left to fill.');
    commit(setCells(wb, sheet, updates));
    flash(`Flash Fill filled ${Object.keys(updates).length} cells.`);
  };

  // Power Query: each query loads to its own sheet as a table named after it; Refresh runs them all again
  const loadQueries = (queries: NonNullable<typeof wb.queries>, base = wb) => {
    let sheets = [...base.sheets];
    const out: typeof queries = [];
    const problems: string[] = [];
    for (const q of queries) {
      const t = runQuery(q, files, queries);
      if (typeof t === 'string') {
        problems.push(`${q.name}: ${t}`);
        out.push(q);
        continue;
      }
      const rows = queryRows(t);
      const loaded = sheetFromRows('', rows);
      const ref = rangeText({ r1: 0, c1: 0, r2: Math.max(rows.length - 1, 1), c2: Math.max(t.headers.length - 1, 0) });
      const name = q.loadTo && sheets.some((x) => x.name.toLowerCase() === q.loadTo!.toLowerCase()) ? q.loadTo : freeSheetName({ sheets }, q.name);
      const i = sheets.findIndex((x) => x.name.toLowerCase() === name.toLowerCase());
      const tableName = q.name.replace(/[^A-Za-z0-9_]/g, '_');
      const takenElsewhere = sheets.some((x, j) => j !== i && (x.tables ?? []).some((tb) => tb.name.toLowerCase() === tableName.toLowerCase()));
      const tables = takenElsewhere ? [] : [{ name: tableName, ref, style: 'green' as const }];
      const sh = { ...(i >= 0 ? sheets[i] : {}), name, cells: loaded.cells, tables, filter: { ref, criteria: {} } };
      if (i >= 0) sheets[i] = sh;
      else sheets = [...sheets, sh];
      out.push({ ...q, loadTo: name });
    }
    commit({ ...base, sheets, queries: out });
    return problems;
  };
  const refreshAll = () => {
    const pivots = wb.sheets.filter((x) => x.pivot).length;
    if (!wb.queries?.length && !pivots) return flash('There are no queries or PivotTables to refresh.');
    if (pivots && !wb.queries?.length) {
      commit(refreshPivots());
      return flash(`Refreshed ${pivots} PivotTable${pivots === 1 ? '' : 's'}.`);
    }
    const problems = loadQueries(wb.queries!, refreshPivots());
    flash(problems.length ? `Refreshed with problems: ${problems.join('; ')}` : `Refreshed ${wb.queries!.length} ${wb.queries!.length === 1 ? 'query' : 'queries'}.`);
  };

  const doUndo = () => {
    const prev = undo[undo.length - 1];
    if (!prev) return;
    setUndo((u) => u.slice(0, -1));
    setRedo((r) => [...r, wb]);
    setWb(prev);
    setSheet((s) => Math.min(s, prev.sheets.length - 1));
    onChange(JSON.stringify(prev));
  };
  const doRedo = () => {
    const next = redo[redo.length - 1];
    if (!next) return;
    setRedo((r) => r.slice(0, -1));
    setUndo((u) => [...u, wb]);
    setWb(next);
    onChange(JSON.stringify(next));
  };

  // Not when Find and replace is being typed in
  const focusGrid = () => window.setTimeout(() => document.activeElement?.closest('[data-ref="find-panel"]') || gridRef.current?.focus({ preventScroll: true }), 0);

  const select = (p: Pos, extend = false) => {
    const clamped = { r: Math.max(0, p.r), c: Math.max(0, p.c) };
    if (extend) setEnd(clamped);
    else {
      setActive(clamped);
      setEnd(clamped);
    }
  };

  const hiddenRows = useMemo(() => new Set([...calc.hiddenRows(sheet), ...(current.hiddenRows ?? [])]), [calc, sheet, current.hiddenRows]);
  const hiddenCols = useMemo(() => new Set(current.hiddenCols ?? []), [current.hiddenCols]);
  const shownRows = useMemo(() => Array.from({ length: rowCount }, (_, r) => r).filter((r) => !hiddenRows.has(r)), [rowCount, hiddenRows]);
  const shownCols = useMemo(() => Array.from({ length: colCount }, (_, c) => c).filter((c) => !hiddenCols.has(c)), [colCount, hiddenCols]);
  useEffect(() => {
    const box = gridRef.current;
    if (!box) return;
    const look = () => setView((v) => (Math.abs(v.top - box.scrollTop) < 1 && v.height === box.clientHeight ? v : { top: box.scrollTop, height: box.clientHeight || 900 }));
    look();
    box.addEventListener('scroll', look, { passive: true });
    const size = new ResizeObserver(look);
    size.observe(box);
    return () => {
      box.removeEventListener('scroll', look);
      size.disconnect();
    };
  }, []);
  const firstShown = Math.max(0, Math.floor(view.top / ROW_HEIGHT) - 12);
  const lastShown = Math.min(shownRows.length, firstShown + Math.ceil(view.height / ROW_HEIGHT) + 26);
  const drawn = shownRows.slice(firstShown, lastShown);
  // A frozen first row is always drawn
  const pinTop = !!frozen[sheet] && drawn[0] !== shownRows[0];

  // Keep the cell being moved to on screen, except after picking a whole row or column from its header: that
  // selection runs to the last row or column, and the view stays where it is (user, 2026-12-12)
  const keepView = useRef(false);
  useEffect(() => {
    if (!focusCell) return;
    const m = focusCell.ref.match(/^(?:'?([^'!]+)'?!)?\$?([A-Za-z]{1,3})\$?(\d+)$/);
    if (!m) return;
    const at = m[1] ? wb.sheets.findIndex((s) => s.name.toLowerCase() === m[1].toLowerCase()) : -1;
    if (at >= 0) setSheet(at);
    const pos = { r: Number(m[3]) - 1, c: colIndex(m[2]) };
    setActive(pos);
    setEnd(pos);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusCell?.n]);
  useEffect(() => {
    if (keepView.current) {
      keepView.current = false;
      return;
    }
    const box = gridRef.current;
    if (!box) return;
    let cell = box.querySelector(`[data-cell="${end.r}:${end.c}"]`);
    if (!cell) {
      // Not drawn yet (it's off screen): scroll to where its row is
      const at = shownRows.indexOf(end.r);
      if (at < 0) return;
      box.scrollTop = Math.max(0, (at + 1) * ROW_HEIGHT - box.clientHeight / 2);
      setView({ top: box.scrollTop, height: box.clientHeight });
      window.requestAnimationFrame(() => {
        cell = box.querySelector(`[data-cell="${end.r}:${end.c}"]`);
        const c = cell?.getBoundingClientRect();
        const b = box.getBoundingClientRect();
        if (c && c.right > b.right - 14) box.scrollLeft += (c.right - b.right + 14) / zoom;
        else if (c && c.left < b.left + 40 * zoom) box.scrollLeft -= (b.left + 40 * zoom - c.left) / zoom;
      });
      return;
    }
    // Measured by hand: the sticky headers cover the top row and first column
    const b = box.getBoundingClientRect();
    const e = cell.getBoundingClientRect();
    const top = ROW_HEIGHT * zoom * (frozen[sheet] && end.r > 0 ? 2 : 1);
    if (e.top < b.top + top) box.scrollTop -= (b.top + top - e.top) / zoom;
    else if (e.bottom > b.bottom - 14) box.scrollTop += (e.bottom - b.bottom + 14) / zoom;
    if (e.left < b.left + 40 * zoom) box.scrollLeft -= (b.left + 40 * zoom - e.left) / zoom;
    else if (e.right > b.right - 14) box.scrollLeft += (e.right - b.right + 14) / zoom;
  }, [end.r, end.c, sheet]);

  // Typing goes to the cell, or to the formula bar while a formula points at another sheet
  useEffect(() => {
    if (!edit) return;
    const input = edit.sheet === sheet ? cellInputRef.current : barInputRef.current;
    if (input && document.activeElement !== barInputRef.current) {
      input.focus();
      const at = edit.point ? edit.point.end : input.value.length;
      input.setSelectionRange(at, at);
    }
  }, [edit?.sheet, edit?.r, edit?.c, sheet, edit?.point?.end]);

  useEffect(() => {
    const up = () => {
      if (mouse.current === 'fill' && fillTo) applyFill(fillTo);
      mouse.current = null;
      setFillTo(null);
      resize.current = null;
    };
    const move = (e: MouseEvent) => {
      const r = resize.current;
      if (r) setWidths((w) => ({ ...w, [r.key]: Math.max(36, r.startW + (e.clientX - r.startX) / r.zoom) }));
    };
    window.addEventListener('mouseup', up);
    window.addEventListener('mousemove', move);
    return () => {
      window.removeEventListener('mouseup', up);
      window.removeEventListener('mousemove', move);
    };
  });

  // ---------- Editing ----------

  const startEdit = (draft?: string) => setEdit({ sheet, r: active.r, c: active.c, draft: draft ?? rawAt(active.r, active.c) });

  const commitEdit = (move: 'down' | 'right' | 'up' | 'left' | 'none' = 'down') => {
    if (!edit) return;
    const typed = closeBrackets(edit.draft);
    const refused = typed !== rawAt(edit.r, edit.c, edit.sheet) && typed !== '' && !typed.startsWith('=') && breaksRule(edit.sheet, edit.r, edit.c, typed);
    if (refused) {
      flash(refused);
      setEdit(null);
      return focusGrid();
    }
    if (typed !== rawAt(edit.r, edit.c, edit.sheet)) {
      const here = cellAddr(edit.r, edit.c);
      // 14 Mar 2026 goes in as a date, £5 as currency and 12% as a percentage, as Excel takes them
      const { raw, format } = typed.startsWith('=') ? { raw: typed, format: undefined } : typedEntry(typed, wb.sheets[edit.sheet].formats?.[here]);
      let next = setCells(wb, edit.sheet, { [here]: raw });
      if (format) next = { ...next, sheets: next.sheets.map((x, i) => (i === edit.sheet ? { ...x, formats: { ...x.formats, [here]: format } } : x)) };
      const sh = next.sheets[edit.sheet];
      // A table grows to take in a row typed just below it or a column typed just right of it
      const grow = (sh.tables ?? []).map((t) => {
        const r = parseRange(t.ref)!;
        if (raw && edit.r === r.r2 + 1 && edit.c >= r.c1 && edit.c <= r.c2) return { t, to: rangeText({ ...r, r2: r.r2 + 1 }) };
        if (raw && edit.c === r.c2 + 1 && edit.r >= r.r1 && edit.r <= r.r2) return { t, to: rangeText({ ...r, c2: r.c2 + 1 }) };
        return null;
      }).find(Boolean);
      if (grow) {
        next = {
          ...next,
          sheets: next.sheets.map((x, i) =>
            i === edit.sheet ? { ...x, tables: x.tables!.map((t) => (t === grow.t ? { ...t, ref: grow.to } : t)), filter: x.filter && x.filter.ref === grow.t.ref ? { ...x.filter, ref: grow.to } : x.filter } : x
          ),
        };
      }
      // A formula typed in an empty table column fills the whole column (a calculated column)
      const t = tableAt({ r: edit.r, c: edit.c }, next.sheets[edit.sheet]);
      const tr = t && parseRange(t.ref);
      if (tr && raw.startsWith('=') && edit.r > tr.r1) {
        const others = Array.from({ length: tr.r2 - tr.r1 }, (_, i) => tr.r1 + 1 + i).filter((r) => r !== edit.r);
        if (others.every((r) => !(next.sheets[edit.sheet].cells[cellAddr(r, edit.c)] ?? ''))) {
          const fillUp: Record<string, string> = {};
          for (const r of others) fillUp[cellAddr(r, edit.c)] = shiftFormula(raw, r - edit.r, 0);
          next = setCells(next, edit.sheet, fillUp);
        }
      }
      commit(next);
    }
    setSheet(edit.sheet);
    const next = {
      r: edit.r + (move === 'down' ? 1 : move === 'up' ? -1 : 0),
      c: edit.c + (move === 'right' ? 1 : move === 'left' ? -1 : 0),
    };
    setEdit(null);
    select(next);
    focusGrid();
  };

  // Data validation: what a cell takes, and why an entry isn't it
  const ruleAt = (r: number, c: number, s = sheet) =>
    (wb.sheets[s].validation ?? []).find((v) => {
      const a = parseRange(v.ref);
      return a && r >= a.r1 && r <= a.r2 && c >= a.c1 && c <= a.c2;
    });
  const breaksRule = (s: number, r: number, c: number, typed: string): string | false => {
    const rule = ruleAt(r, c, s);
    if (!rule) return false;
    const refusal = "This value doesn't match the data validation restrictions defined for this cell";
    if (rule.kind === 'list') return rule.list!.some((x) => x.toLowerCase() === typed.trim().toLowerCase()) ? false : `${refusal}: pick ${rule.list!.join(', ')}.`;
    const read = (x: string) => (rule.kind === 'date' ? dateNumber(x) : parseNumber(x));
    const n = read(typed);
    const [min, max] = [rule.min ? read(rule.min) : null, rule.max ? read(rule.max) : null];
    return n === null || (min !== null && n < min) || (max !== null && n > max) ? `${refusal}: a ${rule.kind}${rule.min ? ` from ${rule.min}` : ''}${rule.max ? ` to ${rule.max}` : ''}.` : false;
  };

  const cancelEdit = () => {
    if (!edit) return;
    setSheet(edit.sheet);
    setEdit(null);
    focusGrid();
  };

  const pointable = (e: Edit) => e.draft.startsWith('=') && (!!e.point || POINT_AFTER.test(e.draft));

  // Clicking a cell while writing a formula puts its address in the formula
  const pointAt = (anchor: Pos, to: Pos) => {
    if (!edit) return;
    const prefix = sheet !== edit.sheet ? `${quoteSheet(current.name)}!` : '';
    const r1 = Math.min(anchor.r, to.r);
    const r2 = Math.max(anchor.r, to.r);
    const c1 = Math.min(anchor.c, to.c);
    const c2 = Math.max(anchor.c, to.c);
    const text = prefix + cellAddr(r1, c1) + (r1 !== r2 || c1 !== c2 ? `:${cellAddr(r2, c2)}` : '');
    const start = edit.point ? edit.point.start : edit.draft.length;
    const before = edit.draft.slice(0, start);
    const after = edit.point ? edit.draft.slice(edit.point.end) : '';
    setEdit({ ...edit, draft: before + text + after, point: { start, end: start + text.length, anchor } });
  };

  // ---------- Cells ----------

  const clearRange = () => {
    const updates: Record<string, string> = {};
    for (let r = range.r1; r <= range.r2; r++) for (let c = range.c1; c <= range.c2; c++) if (rawAt(r, c)) updates[cellAddr(r, c)] = '';
    if (Object.keys(updates).length) commit(setCells(wb, sheet, updates));
  };

  // Number formats and looks put on cells of this sheet; a cell given neither is left plain
  const putLooks = (base: Workbook, looks: [string, Look][], on = sheet): Workbook => ({
    ...base,
    sheets: base.sheets.map((s, i) => {
      if (i !== on) return s;
      const formats = { ...s.formats };
      const styles = { ...s.styles };
      for (const [a, look] of looks) {
        if (look.format) formats[a] = look.format;
        else delete formats[a];
        if (look.style) styles[a] = look.style;
        else delete styles[a];
      }
      return { ...s, formats, styles };
    }),
  });
  const lookAt = (r: number, c: number): Look => ({ format: current.formats?.[cellAddr(r, c)], style: current.styles?.[cellAddr(r, c)] });

  const fill = (direction: 'down' | 'right', target = range) => {
    const updates: Record<string, string> = {};
    const looks: [string, Look][] = [];
    if (direction === 'down') {
      const from = target.r1 === target.r2 ? target.r1 - 1 : target.r1;
      if (from < 0) return;
      for (let c = target.c1; c <= target.c2; c++)
        for (let r = from + 1; r <= target.r2; r++) (updates[cellAddr(r, c)] = shiftFormula(rawAt(from, c), r - from, 0)), looks.push([cellAddr(r, c), lookAt(from, c)]);
    } else {
      const from = target.c1 === target.c2 ? target.c1 - 1 : target.c1;
      if (from < 0) return;
      for (let r = target.r1; r <= target.r2; r++)
        for (let c = from + 1; c <= target.c2; c++) (updates[cellAddr(r, c)] = shiftFormula(rawAt(r, from), 0, c - from)), looks.push([cellAddr(r, c), lookAt(r, from)]);
    }
    commit(putLooks(setCells(wb, sheet, updates), looks));
  };

  // Dragging the fill handle copies the selection down or across to where it's let go
  const applyFill = (to: Pos) => {
    if (to.r > range.r2 && to.r - range.r2 >= to.c - range.c2) {
      fill('down', { ...range, r2: to.r });
      setEnd({ r: to.r, c: range.c2 });
    } else if (to.c > range.c2) {
      fill('right', { ...range, c2: to.c });
      setEnd({ r: range.r2, c: to.c });
    }
  };

  // Double-clicking the fill handle fills down as far as the data next to it goes
  const autoFill = () => {
    const filled = (c: number) => {
      let r = range.r2;
      while (c >= 0 && rawAt(r + 1, c) !== '') r++;
      return r;
    };
    const last = Math.max(filled(range.c1 - 1), filled(range.c2 + 1));
    if (last > range.r2) {
      fill('down', { ...range, r2: last });
      setEnd({ r: last, c: range.c2 });
    }
  };

  const grab = (cut: boolean): Clip => {
    const raw: string[][] = [];
    const values: string[][] = [];
    const looks: Look[][] = [];
    for (let r = range.r1; r <= range.r2; r++) {
      raw.push([]);
      values.push([]);
      looks.push([]);
      for (let c = range.c1; c <= range.c2; c++) {
        raw[raw.length - 1].push(rawAt(r, c));
        looks[looks.length - 1].push(lookAt(r, c));
        values[values.length - 1].push(toText(calc.value(sheet, r, c)));
      }
    }
    return { sheet, r: range.r1, c: range.c1, raw, values, tsv: values.map((row) => row.join('\t')).join('\n'), cut, looks };
  };

  const pasteGrid = (grid: string[][], shiftFrom?: Pos, cutFrom?: Clip, looks?: Look[][]) => {
    let next = wb;
    if (cutFrom) {
      const cleared: Record<string, string> = {};
      cutFrom.raw.forEach((row, i) => row.forEach((_, j) => (cleared[cellAddr(cutFrom.r + i, cutFrom.c + j)] = '')));
      next = putLooks(setCells(next, cutFrom.sheet, cleared), Object.keys(cleared).map((a) => [a, {}]), cutFrom.sheet);
    }
    const updates: Record<string, string> = {};
    grid.forEach((row, i) =>
      row.forEach((raw, j) => {
        const dr = shiftFrom ? active.r + i - (shiftFrom.r + i) : 0;
        const dc = shiftFrom ? active.c + j - (shiftFrom.c + j) : 0;
        updates[cellAddr(active.r + i, active.c + j)] = shiftFrom && !cutFrom ? shiftFormula(raw, dr, dc) : raw;
      })
    );
    next = setCells(next, sheet, updates);
    if (looks) next = putLooks(next, looks.flatMap((row, i) => row.map((look, j): [string, Look] => [cellAddr(active.r + i, active.c + j), look])));
    commit(next);
    setEnd({ r: active.r + grid.length - 1, c: active.c + Math.max(...grid.map((r) => r.length)) - 1 });
  };

  type ClipEvent = { preventDefault: () => void; clipboardData: DataTransfer | null };
  const onCopy = (e: ClipEvent, cut: boolean) => {
    if (edit) return;
    e.preventDefault();
    const c = grab(cut);
    e.clipboardData?.setData('text/plain', c.tsv);
    setClip(c);
  };

  const onPaste = (e: ClipEvent) => {
    if (edit || !e.clipboardData) return;
    e.preventDefault();
    const text = e.clipboardData.getData('text/plain');
    if (clip && text.replace(/\r/g, '') === clip.tsv) {
      pasteGrid(clip.raw, { r: clip.r, c: clip.c }, clip.cut ? clip : undefined, clip.looks);
      if (clip.cut) setClip(null);
      return;
    }
    // Cells from another spreadsheet (tab-separated), a table from a page, document or report (HTML), or a CSV's lines
    // all land a value a cell; anything else goes in as lines down the column
    const grid = gridFromClipboard(text, e.clipboardData.getData('text/html'));
    if (grid && !text.includes('\t')) flash(`Pasted ${grid.length} rows split into ${grid[0]?.length ?? 1} columns.`);
    pasteGrid(grid ?? text.replace(/\r/g, '').replace(/\n$/, '').split('\n').map((line) => [line]));
  };

  // On a desktop that turns text selection off, the browser sends copy, cut and paste to the page rather than to the
  // grid, even with the grid focused: catch them there while the grid has focus (user, 2026-12-07: "paste is not allowed")
  const clipRef = useRef({ onCopy, onPaste });
  clipRef.current = { onCopy, onPaste };
  useEffect(() => {
    const mine = (e: Event) => {
      const grid = gridRef.current;
      return !!grid && document.activeElement === grid && (e.target === document.body || e.target === document.documentElement);
    };
    const copy = (e: ClipboardEvent) => mine(e) && clipRef.current.onCopy(e, false);
    const cut = (e: ClipboardEvent) => mine(e) && clipRef.current.onCopy(e, true);
    const paste = (e: ClipboardEvent) => mine(e) && clipRef.current.onPaste(e);
    document.addEventListener('copy', copy);
    document.addEventListener('cut', cut);
    document.addEventListener('paste', paste);
    return () => {
      document.removeEventListener('copy', copy);
      document.removeEventListener('cut', cut);
      document.removeEventListener('paste', paste);
    };
  }, []);

  // The Cut and Copy buttons do what the keys do: the browser's own copy, taken from the grid
  const copyNow = (what: 'cut' | 'copy') => {
    gridRef.current?.focus({ preventScroll: true });
    if (!document.execCommand(what)) flash(`Your browser blocked that: use Ctrl+${what === 'cut' ? 'X' : 'C'}.`);
  };

  const pasteValues = () => {
    if (!clip) return flash('Copy some cells first (Ctrl+C), then paste their values.');
    pasteGrid(clip.values);
  };

  const pasteSpecial = (what: PasteWhat, transpose: boolean) => {
    setDialog(null);
    if (!clip) return flash('Copy some cells first (Ctrl+C), then use Paste special.');
    const flip = <T,>(g: T[][]): T[][] => (transpose ? g[0].map((_, j) => g.map((row) => row[j])) : g);
    if (what === 'formats') {
      commit(putLooks(wb, flip(clip.looks).flatMap((row, i) => row.map((look, j): [string, Look] => [cellAddr(active.r + i, active.c + j), look]))));
      return focusGrid();
    }
    const at = { r: active.r, c: active.c };
    // Each formula shifts by how far its own cell moved
    const grid = what === 'values' ? flip(clip.values) : flip(clip.raw.map((row, i) => row.map((raw, j) => shiftFormula(raw, at.r + (transpose ? j : i) - (clip.r + i), at.c + (transpose ? i : j) - (clip.c + j)))));
    pasteGrid(grid, undefined, undefined, what === 'all' ? flip(clip.looks) : undefined);
    focusGrid();
  };

  // Sorts by several columns at once, the first the most important
  const sortLevels = (levels: SortLevel[]) => {
    const area = sortable();
    setDialog(null);
    const total = area.r2 - area.r1;
    if (total < 2) return flash('There are no rows to sort.');
    const compare = (a: number, b: number, l: SortLevel) => {
      const [x, y] = [calc.value(sheet, area.r1 + 1 + a, l.c), calc.value(sheet, area.r1 + 1 + b, l.c)];
      const blank = (v: unknown) => v === null || v === '';
      if (blank(x) || blank(y)) return blank(x) === blank(y) ? 0 : blank(x) ? 1 : -1;
      const [nx, ny] = [sortNumber(x), sortNumber(y)];
      const d = nx !== null && ny !== null ? nx - ny : nx !== null ? -1 : ny !== null ? 1 : toText(x).toLowerCase().localeCompare(toText(y).toLowerCase());
      return l.desc ? -d : d;
    };
    const order = Array.from({ length: total }, (_, i) => i).sort((a, b) => levels.reduce((d, l) => d || compare(a, b, l), 0) || a - b);
    commit(reorderRows(wb, sheet, area.r1 + 1, order, total));
    flash(`Sorted ${total} rows by ${levels.map((l) => toText(calc.value(sheet, area.r1, l.c)) || colName(l.c)).join(', then ')}.`);
    focusGrid();
  };
  const sortable = () => {
    const t = tableAt(active);
    return (t && parseRange(t.ref)) || (filterArea && active.r >= filterArea.r1 && active.r <= filterArea.r2 ? filterArea : multi && range.r2 > range.r1 && range.r2 < rowCount - 1 ? range : currentRegion(active));
  };

  const textToColumns = (by: string) => {
    const updates: Record<string, string> = {};
    let n = 0;
    for (let r = range.r1; r <= Math.min(range.r2, used.rows - 1); r++) {
      const parts = splitText(toText(calc.value(sheet, r, range.c1)), by);
      if (parts.length > 1) n++;
      parts.forEach((x, j) => (updates[cellAddr(r, range.c1 + j)] = x));
    }
    commit(setCells(wb, sheet, updates));
    setDialog(null);
    flash(n ? `${n} cell${n === 1 ? '' : 's'} split into columns.` : 'Nothing to split: that delimiter isn’t in the column.');
    focusGrid();
  };

  // Goal Seek: the changing cell is moved until the formula cell gives the value asked for
  const goalSeek = (setTo: string, goal: number, by: string): string => {
    const s = parseAddr(setTo)!;
    const b = parseAddr(by)!;
    if (!rawAt(s.r, s.c).startsWith('=')) return `${setTo.toUpperCase()} must hold a formula.`;
    if (rawAt(b.r, b.c).startsWith('=')) return `${by.toUpperCase()} must hold a value, not a formula.`;
    const addr = cellAddr(b.r, b.c);
    const run = (x: number) => {
      const v = new Calc(setCells(wb, sheet, { [addr]: String(x) })).value(sheet, s.r, s.c);
      return typeof v === 'number' ? v - goal : NaN;
    };
    const near = 1e-7 * Math.max(1, Math.abs(goal));
    let x0 = parseNumber(rawAt(b.r, b.c) || '0') ?? 0;
    let x1 = x0 ? x0 * 1.01 : 1;
    let f0 = run(x0);
    let f1 = run(x1);
    for (let i = 0; i < 60 && Math.abs(f1) > near && Number.isFinite(f1) && f1 !== f0; i++) {
      const x2 = x1 - (f1 * (x1 - x0)) / (f1 - f0);
      [x0, f0, x1] = [x1, f1, x2];
      f1 = run(x1);
    }
    if (!(Math.abs(f1) <= Math.max(near, 0.001))) return `Goal Seek with ${setTo.toUpperCase()} may not have found a solution.`;
    commit(setCells(wb, sheet, { [addr]: String(Number(x1.toPrecision(10))) }));
    return `Goal Seek found a solution: ${by.toUpperCase()} is now ${Number(x1.toPrecision(6))}.`;
  };

  // Rows or columns hidden, or those inside the selection shown again
  const hide = (axis: 'row' | 'col', on: boolean) => {
    const [key, a, b] = axis === 'row' ? (['hiddenRows', range.r1, range.r2] as const) : (['hiddenCols', range.c1, range.c2] as const);
    updateSheet((x) => {
      const was = x[key] ?? [];
      const now = on ? [...new Set([...was, ...Array.from({ length: b - a + 1 }, (_, i) => a + i)])] : a === b ? [] : was.filter((n) => n < a || n > b);
      return { ...x, [key]: now };
    });
    focusGrid();
  };
  const fixedRef = () => `${quoteSheet(current.name)}!$${colName(range.c1)}$${range.r1 + 1}${multi ? `:$${colName(range.c2)}$${Math.min(range.r2, rowCount - 1) + 1}` : ''}`;
  const goToRef = (ref: string) => {
    const m = /^(?:'?((?:[^'!]|'')+)'?!)?(.+)$/.exec(ref.trim());
    const a = m && parseRange(m[2].replace(/\$/g, '').includes(':') ? m[2].replace(/\$/g, '') : `${m[2].replace(/\$/g, '')}:${m[2].replace(/\$/g, '')}`);
    if (!a) return flash(`"${ref}" isn't a cell or range.`);
    const at = m![1] ? wb.sheets.findIndex((x) => x.name.toLowerCase() === m![1].toLowerCase()) : sheet;
    if (at < 0) return flash(`There's no sheet called ${m![1]}.`);
    setSheet(at);
    setActive({ r: a.r1, c: a.c1 });
    setEnd({ r: a.r2, c: a.c2 });
    focusGrid();
  };
  const setNote = (text: string) => {
    updateSheet((x) => {
      const notes = { ...x.notes };
      if (text) notes[cellAddr(active.r, active.c)] = text;
      else delete notes[cellAddr(active.r, active.c)];
      return { ...x, notes };
    });
    setDialog(null);
    focusGrid();
  };
  const activeNote = current.notes?.[cellAddr(active.r, active.c)] ?? '';
  const duplicateSheet = (i: number) => {
    const copy = { ...structuredClone(wb.sheets[i]), name: freeSheetName(wb, wb.sheets[i].name), tables: undefined };
    const next = { ...wb, sheets: [...wb.sheets.slice(0, i + 1), copy, ...wb.sheets.slice(i + 1)] };
    commit(next);
    setWidths(fitWidths(next));
    setSheet(i + 1);
  };
  const moveSheet = (i: number, by: -1 | 1) => {
    if (i + by < 0 || i + by >= wb.sheets.length) return;
    const sheets = [...wb.sheets];
    [sheets[i], sheets[i + by]] = [sheets[i + by], sheets[i]];
    commit({ ...wb, sheets });
    setWidths(fitWidths({ ...wb, sheets }));
    setSheet(i + by);
  };
  const setBorders = (which: 'all' | 'outside' | 'top' | 'bottom' | 'none') => {
    const styles = { ...(current.styles ?? {}) };
    for (let r = range.r1; r <= range.r2; r++)
      for (let c = range.c1; c <= range.c2; c++) {
        const { bt: _t, bb: _b, bl: _l, br: _r, ...rest } = styles[cellAddr(r, c)] ?? {};
        const next: CellStyle = { ...(which === 'none' ? rest : styles[cellAddr(r, c)]) };
        const [t, b, l, e] = [r === range.r1, r === range.r2, c === range.c1, c === range.c2];
        if (which === 'all' || ((which === 'outside' || which === 'top') && t)) next.bt = true;
        if (which === 'all' || ((which === 'outside' || which === 'bottom') && b)) next.bb = true;
        if (which === 'all' || (which === 'outside' && l)) next.bl = true;
        if (which === 'all' || (which === 'outside' && e)) next.br = true;
        styles[cellAddr(r, c)] = next;
      }
    updateSheet((x) => ({ ...x, styles }));
    focusGrid();
  };
  const refreshPivots = () => {
    let next = wb;
    wb.sheets.forEach((x, i) => x.pivot && (next = refreshPivot(next, i)));
    return next;
  };

  const activeFormat: CellFormat = current.formats?.[cellAddr(active.r, active.c)] ?? 'general';
  // Every selected cell given a format (or its own next one); a column widens when the new look needs the room
  const setFormat = (format: CellFormat | ((was: CellFormat, r: number, c: number) => CellFormat)) => {
    const formats = { ...(current.formats ?? {}) };
    const wider: Record<string, number> = {};
    for (let r = range.r1; r <= range.r2; r++)
      for (let c = range.c1; c <= range.c2; c++) {
        const a = cellAddr(r, c);
        const to = typeof format === 'function' ? format(formats[a] ?? 'general', r, c) : format;
        if (to === (formats[a] ?? 'general')) continue;
        if (to === 'general') delete formats[a];
        else formats[a] = to;
        const v = r < used.rows ? calc.value(sheet, r, c) : null;
        if (!alignsRight(v, to)) continue;
        const w = Math.min(MAX_FIT, Math.ceil(displayValue(v, to).length * 6.9 + 16));
        if (w > (wider[`${sheet}:${c}`] ?? widthOf(c))) wider[`${sheet}:${c}`] = w;
      }
    setWidths((w) => ({ ...w, ...wider }));
    commit({ ...wb, sheets: wb.sheets.map((s, i) => (i === sheet ? { ...s, formats } : s)) });
  };
  const moveDecimals = (by: 1 | -1) => {
    // Blank cells in the selection stay as they are, unless a blank cell is all that's picked
    setFormat((was, r, c) => (multi && rawAt(r, c) === '' && calc.value(sheet, r, c) === null ? was : stepDecimals(was, by, calc.value(sheet, r, c))));
    focusGrid();
  };

  // ---------- Find and replace ----------

  const openFind = (mode: 'find' | 'replace') => {
    setFindMode(mode);
    setDialog('find');
  };
  // The block it was told to look in: finding moves the selection, so it's kept from when it was picked
  const findArea = useRef<FindOptions['area']>(null);
  if (multi) findArea.current = { sheet, ...range };
  const findIn = (o: Omit<FindOptions, 'area'>, book = wb) => findCells(book, book === wb ? calc : new Calc(book), sheet, { ...o, area: findArea.current });
  const goTo = (h: Hit) => {
    setSheet(h.sheet);
    select(h);
  };
  const whereIs = (h: Hit) => (h.sheet === sheet ? '' : `${quoteSheet(wb.sheets[h.sheet].name)}!`) + cellAddr(h.r, h.c);

  const activeStyle: CellStyle = current.styles?.[cellAddr(active.r, active.c)] ?? {};
  // Bold, fills and so on, on every selected cell (a whole row or column only as far as the grid shows)
  const setStyle = (change: CellStyle) => {
    const styles = { ...(current.styles ?? {}) };
    for (let r = range.r1; r <= range.r2; r++)
      for (let c = range.c1; c <= range.c2; c++) {
        const next = Object.fromEntries(Object.entries({ ...styles[cellAddr(r, c)], ...change }).filter(([, v]) => v)) as CellStyle;
        if (Object.keys(next).length) styles[cellAddr(r, c)] = next;
        else delete styles[cellAddr(r, c)];
      }
    updateSheet((x) => ({ ...x, styles }));
    focusGrid();
  };

  // AutoSum: with numbers selected, the total goes under each column; otherwise a formula for the numbers above (or to
  // the left) is typed in, ready to check and enter
  const autoSum = (fn = 'SUM') => {
    const isNumber = (r: number, c: number) => typeof calc.value(sheet, r, c) === 'number';
    if (range.r2 > range.r1) {
      const last = Math.min(range.r2, used.rows - 1);
      const row = range.r2 >= used.rows - 1 ? last + 1 : rawAt(range.r2, range.c1) === '' ? range.r2 : range.r2 + 1;
      const updates: Record<string, string> = {};
      for (let c = range.c1; c <= range.c2; c++) {
        const to = Math.min(last, row - 1);
        if (Array.from({ length: to - range.r1 + 1 }, (_, i) => range.r1 + i).some((r) => isNumber(r, c)) && rawAt(row, c) === '') updates[cellAddr(row, c)] = `=${fn}(${cellAddr(range.r1, c)}:${cellAddr(to, c)})`;
      }
      if (!Object.keys(updates).length) return flash('There are no numbers in the selection, or the cells below it are full.');
      commit(setCells(wb, sheet, updates));
      select({ r: row, c: range.c1 });
      return focusGrid();
    }
    let r = active.r;
    while (r > 0 && isNumber(r - 1, active.c)) r--;
    let c = active.c;
    if (r === active.r) while (c > 0 && isNumber(active.r, c - 1)) c--;
    startEdit(r < active.r ? `=${fn}(${cellAddr(r, active.c)}:${cellAddr(active.r - 1, active.c)})` : c < active.c ? `=${fn}(${cellAddr(active.r, c)}:${cellAddr(active.r, active.c - 1)})` : `=${fn}(`);
  };

  const insertOrDelete = (axis: 'row' | 'col', insert: boolean) => {
    const at = axis === 'row' ? range.r1 : range.c1;
    const count = axis === 'row' ? range.r2 - range.r1 + 1 : range.c2 - range.c1 + 1;
    commit(shiftCells(wb, sheet, axis, at, insert ? count : -count));
  };

  // Sorts the rows under the header row by the active cell's column, as Excel's sort with headers does
  const sortBy = (descending: boolean) => {
    const t = tableAt(active);
    const area = t ? parseRange(t.ref) : filterArea && active.r >= filterArea.r1 && active.r <= filterArea.r2 ? filterArea : null;
    if (area) return sortArea(area, active.c, descending);
    const total = used.rows - 1;
    if (total < 2) return;
    const col = active.c;
    const order = Array.from({ length: total }, (_, i) => i).sort((a, b) => {
      const x = calc.value(sheet, a + 1, col);
      const y = calc.value(sheet, b + 1, col);
      const blank = (v: unknown) => v === null || v === '';
      if (blank(x) !== blank(y)) return blank(x) ? 1 : -1;
      const nx = sortNumber(x);
      const ny = sortNumber(y);
      let d = nx !== null && ny !== null ? nx - ny : nx !== null ? -1 : ny !== null ? 1 : toText(x).toLowerCase().localeCompare(toText(y).toLowerCase());
      if (descending) d = -d;
      return d || a - b;
    });
    commit(reorderRows(wb, sheet, 1, order, total));
    flash(`Sorted ${total} rows by ${toText(calc.value(sheet, 0, col)) || `column ${colName(col)}`}, ${descending ? 'Z to A' : 'A to Z'}.`);
  };

  const exportCsv = () => {
    const rows = Array.from({ length: used.rows }, (_, r) => Array.from({ length: used.cols }, (_, c) => toText(calc.value(sheet, r, c))));
    if (onSaveFile) onSaveFile({ name: `${current.name}.csv`, content: toCsv(rows) });
    else flash('In the test, this saves the sheet to Files.');
  };

  const importCsv = (name: string, text: string) => {
    const rows = /\.tsv$/i.test(name) ? parseTsv(text) : parseCsv(text);
    const sheetName = freeSheetName(wb, name.replace(/\.(csv|tsv|txt)$/i, ''));
    const next = { ...wb, sheets: [...wb.sheets, sheetFromRows(sheetName, rows)] };
    commit(next);
    setSheet(next.sheets.length - 1);
    select({ r: 0, c: 0 });
    setDialog(null);
    flash(`Imported ${name}: ${Math.max(rows.length - 1, 0)} rows into the sheet "${sheetName}".`);
    focusGrid();
  };

  // A file opened from Files comes in as a new sheet, once per opening
  const took = useRef(0);
  useEffect(() => {
    if (!incoming || took.current === incoming.key) return;
    took.current = incoming.key;
    importCsv(incoming.name, incoming.content);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [incoming?.key]);

  const addSheet = () => {
    const next = { ...wb, sheets: [...wb.sheets, { name: freeSheetName(wb, `Sheet${wb.sheets.length + 1}`), cells: {} }] };
    commit(next);
    setSheet(next.sheets.length - 1);
    select({ r: 0, c: 0 });
  };

  const renameSheet = (i: number, name: string) => {
    setRenaming(null);
    const clean = name.trim();
    if (!clean || clean === wb.sheets[i].name) return;
    if (wb.sheets.some((s, j) => j !== i && s.name.toLowerCase() === clean.toLowerCase())) return flash(`There's already a sheet called "${clean}".`);
    commit(renameSheetIn(wb, i, clean));
  };

  // The sheet they're being asked about deleting
  const [dropping, setDropping] = useState<number | null>(null);
  const deleteSheet = (i: number) => {
    if (wb.sheets.length < 2) return;
    commit({ ...wb, sheets: wb.sheets.filter((_, j) => j !== i) });
    setSheet(Math.max(0, i - 1));
  };

  // Ctrl+arrow: to the edge of the block of data, as in Excel
  const jump = (dr: number, dc: number): Pos => {
    let { r, c } = end;
    const filled = (p: Pos) => rawAt(p.r, p.c) !== '';
    const inside = (p: Pos) => p.r >= 0 && p.c >= 0 && p.r < rowCount && p.c < colCount;
    const step = (p: Pos) => ({ r: p.r + dr, c: p.c + dc });
    let p = { r, c };
    if (filled(p) && inside(step(p)) && filled(step(p))) {
      while (inside(step(p)) && filled(step(p))) p = step(p);
      return p;
    }
    p = step(p);
    while (inside(p) && !filled(p)) {
      if (!inside(step(p))) return p;
      p = step(p);
    }
    return inside(p) ? p : { r: Math.max(0, Math.min(rowCount - 1, p.r)), c: Math.max(0, Math.min(colCount - 1, p.c)) };
  };

  const onGridKey = (e: React.KeyboardEvent) => {
    if (edit || (dialog && dialog !== 'find') || renaming !== null) return;
    const ctrl = e.ctrlKey || e.metaKey;
    const moves: Record<string, [number, number]> = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
    if (moves[e.key]) {
      e.preventDefault();
      const [dr, dc] = moves[e.key];
      const to = ctrl ? jump(dr, dc) : { r: end.r + dr, c: end.c + dc };
      // Hidden rows and columns are stepped over
      while (dr && to.r > 0 && to.r < rowCount - 1 && hiddenRows.has(to.r)) to.r += dr;
      while (dc && to.c > 0 && to.c < colCount - 1 && hiddenCols.has(to.c)) to.c += dc;
      select(to, e.shiftKey);
      return;
    }
    if (ctrl) {
      const k = e.key.toLowerCase();
      if (k === 'z') {
        e.preventDefault();
        if (e.shiftKey) doRedo();
        else doUndo();
      } else if (k === 'y') {
        e.preventDefault();
        doRedo();
      } else if (k === 'd') {
        e.preventDefault();
        fill('down');
      } else if (k === 'r') {
        e.preventDefault();
        fill('right');
      } else if (k === 'a') {
        e.preventDefault();
        setActive({ r: 0, c: 0 });
        setEnd({ r: Math.max(used.rows - 1, 0), c: Math.max(used.cols - 1, 0) });
      } else if (k === 'f' || k === 'h') {
        e.preventDefault();
        openFind(k === 'f' ? 'find' : 'replace');
      } else if (e.code === 'Semicolon') {
        e.preventDefault();
        startEdit(stamp(e.shiftKey ? 'time' : 'date'));
      } else if (e.code === 'Digit1' && !e.shiftKey) {
        e.preventDefault();
        setDialog('format');
      } else if (e.shiftKey && FORMAT_KEYS[e.code]) {
        e.preventDefault();
        setFormat(FORMAT_KEYS[e.code]);
      } else if (e.code === 'Backquote') {
        e.preventDefault();
        setShowFormulas((v) => !v);
      } else if (e.altKey && k === 'v') {
        e.preventDefault();
        setDialog('special');
      } else if (k === '5') {
        e.preventDefault();
        setStyle({ s: !activeStyle.s });
      } else if (e.key === 'Home' || e.key === 'End') {
        e.preventDefault();
        select(e.key === 'Home' ? { r: 0, c: 0 } : { r: Math.max(0, used.rows - 1), c: Math.max(0, used.cols - 1) }, e.shiftKey);
      } else if (k === 'b' || k === 'i' || k === 'u') {
        e.preventDefault();
        setStyle({ [k]: !activeStyle[k] });
      } else if (k === 'e') {
        e.preventDefault();
        doFlashFill();
      } else if (k === 't') {
        e.preventDefault();
        setDialog('table');
      } else if (k === 'l' && e.shiftKey) {
        e.preventDefault();
        toggleFilter();
      }
      return;
    }
    switch (e.key) {
      case 'Enter':
        e.preventDefault();
        select({ r: active.r + (e.shiftKey ? -1 : 1), c: active.c });
        return;
      case 'Tab':
        e.preventDefault();
        select({ r: active.r, c: active.c + (e.shiftKey ? -1 : 1) });
        return;
      case 'F2':
        e.preventDefault();
        startEdit();
        return;
      case 'Delete':
      case 'Backspace':
        e.preventDefault();
        clearRange();
        return;
      case 'Escape':
        setClip(null);
        setDropList(false);
        return;
      case 'Home':
        e.preventDefault();
        select({ r: end.r, c: 0 }, e.shiftKey);
        return;
      case 'PageDown':
      case 'PageUp': {
        e.preventDefault();
        const page = Math.max(1, Math.floor((gridRef.current?.clientHeight ?? 400) / ROW_HEIGHT) - 2) * (e.key === 'PageUp' ? -1 : 1);
        const at = Math.max(0, shownRows.indexOf(end.r));
        select({ r: shownRows[Math.max(0, Math.min(shownRows.length - 1, at + page))], c: end.c }, e.shiftKey);
        return;
      }
    }
    if (e.key.length === 1 && !e.altKey) {
      e.preventDefault();
      startEdit(e.key);
    }
  };

  // Functions that fit what's being typed, picked with the arrows and Tab, or a click
  const suggestions = edit && !edit.point ? suggestFor(edit.draft) : [];
  const [suggestAt, setSuggestAt] = useState(0);
  const [suggestOff, setSuggestOff] = useState('');
  const suggesting = suggestions.length > 0 && suggestOff !== edit?.draft;
  useEffect(() => setSuggestAt(0), [edit?.draft]);
  const takeSuggestion = (name: string) => edit && setEdit({ ...edit, draft: `${edit.draft.replace(/[A-Za-z][A-Za-z0-9.]*$/, '')}${name}(`, point: undefined });
  const onEditKey = (e: React.KeyboardEvent) => {
    if (suggesting) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        return setSuggestAt((i) => (i + (e.key === 'ArrowDown' ? 1 : suggestions.length - 1)) % suggestions.length);
      }
      if (e.key === 'Tab') {
        e.preventDefault();
        return takeSuggestion(suggestions[suggestAt] ?? suggestions[0]);
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        return setSuggestOff(edit!.draft);
      }
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      commitEdit(e.shiftKey ? 'up' : 'down');
    } else if (e.key === 'Tab') {
      e.preventDefault();
      commitEdit(e.shiftKey ? 'left' : 'right');
    } else if (e.key === 'Escape') {
      e.preventDefault();
      cancelEdit();
    }
  };

  const onCellDown = (e: React.MouseEvent, p: Pos) => {
    if (e.button !== 0) return;
    if (edit && pointable(edit) && !(edit.sheet === sheet && edit.r === p.r && edit.c === p.c)) {
      e.preventDefault();
      pointAt(p, p);
      mouse.current = 'point';
      return;
    }
    if (edit) {
      if (edit.sheet === sheet && edit.r === p.r && edit.c === p.c) return;
      commitEdit('none');
    }
    e.preventDefault();
    setDropList(false);
    gridRef.current?.focus({ preventScroll: true });
    select(p, e.shiftKey);
    mouse.current = 'select';
  };

  const onCellEnter = (p: Pos) => {
    if (mouse.current === 'select') setEnd(p);
    else if (mouse.current === 'point' && edit?.point) pointAt(edit.point.anchor, p);
    else if (mouse.current === 'fill') setFillTo(p);
  };

  // ---------- Status bar ----------

  const stats = useMemo(() => {
    if (!multi) return null;
    let count = 0;
    let numbers = 0;
    let sum = 0;
    for (let r = range.r1; r <= Math.min(range.r2, range.r1 + 5000); r++)
      for (let c = range.c1; c <= range.c2; c++) {
        const v = calc.value(sheet, r, c);
        if (v === null || v === '') continue;
        count++;
        if (typeof v === 'number') {
          numbers++;
          sum += v;
        }
      }
    return { count, numbers, sum };
  }, [calc, sheet, range.r1, range.r2, range.c1, range.c2, multi]);

  const beside = shownCols.filter((c) => c <= used.cols).reduce((a, c) => a + widthOf(c), 0);
  const sortHeaders = () => {
    const a = sortable();
    return Array.from({ length: a.c2 - a.c1 + 1 }, (_, i) => a.c1 + i).map((c) => ({ c, label: toText(calc.value(sheet, a.r1, c)) || `Column ${colName(c)}` }));
  };
  const headers = Array.from({ length: Math.max(used.cols, 1) }, (_, c) => ({ c, label: toText(calc.value(sheet, 0, c)) || `Column ${colName(c)}` }));
  // Each table's look: its header row and banded rows
  const tableLook = new Map<string, string>();
  for (const t of current.tables ?? []) {
    const r = parseRange(t.ref);
    if (!r) continue;
    const look = TABLE_STYLE[t.style ?? 'blue'];
    for (let i = r.r1; i <= r.r2; i++) for (let j = r.c1; j <= r.c2; j++) tableLook.set(`${i}:${j}`, i === r.r1 ? look.head : (i - r.r1) % 2 === 0 ? look.band : '');
  }
  // Charts and slicers sit to the right of the data
  const besideData = 40 + beside + 12;
  const activeRaw = rawAt(active.r, active.c);
  const barValue = edit ? edit.draft : activeRaw;
  const mode = edit ? (pointable(edit) ? 'Point' : 'Edit') : 'Ready';
  const fillRange = fillTo
    ? fillTo.r > range.r2 && fillTo.r - range.r2 >= fillTo.c - range.c2
      ? { ...range, r2: fillTo.r }
      : fillTo.c > range.c2
        ? { ...range, c2: fillTo.c }
        : null
    : null;

  return (
    <div ref={rootRef} className={`theme-light relative flex flex-col h-full min-h-0 bg-white overflow-hidden text-slate-900 select-none ${inWindow ? '' : 'border border-slate-300 rounded-lg shadow-sm'}`}>
      {/* Title bar */}
      {!inWindow && (
      <div className="h-8 bg-[#217346] text-white flex items-center justify-between px-3 shrink-0">
        <div className="flex items-center gap-2 text-xs">
          <span className="w-4 h-4 rounded-sm bg-white text-[#217346] grid place-items-center"><Table2 className="w-3 h-3" /></span>
          <span>{fileName}</span>
          <span className="text-white/70">&middot; Saved</span>
        </div>
        <span className="w-6 h-6 rounded-full bg-white/20" aria-hidden="true" />
      </div>
      )}
      {/* Ribbon tabs */}
      <div role="tablist" aria-label="Ribbon" className="h-8 flex items-end px-1.5 bg-[#f3f2f1] shrink-0 text-[12.5px] text-[#424242]">
        {TABS.map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={`relative px-3 h-8 ${t === tab ? 'text-[#1b1b1b] font-semibold' : 'hover:bg-white/70'}`}>
            {t}
            {t === tab && <span className="absolute inset-x-2.5 bottom-0.5 h-[3px] rounded-full bg-[#217346]" />}
          </button>
        ))}
      </div>

      {/* Ribbon: the chosen tab's tools */}
      <div className="bg-[#f3f2f1] px-1.5 pb-1.5 shrink-0">
        <div className="flex flex-nowrap overflow-x-auto items-stretch h-[88px] px-1.5 pt-1.5 pb-0.5 rounded-lg bg-white shadow-[0_1px_4px_rgba(0,0,0,.16)] text-[11.5px]" data-ref="ribbon">
          {tab === 'File' && (
            <RibbonGroup label="This workbook">
              <RibbonButton big icon={<FileUp className="text-[#217346]" />} label="Import CSV" onClick={() => setDialog('import')} />
              <RibbonButton big icon={<Download className="text-[#217346]" />} label="Export CSV" title="Save this sheet to Files as a CSV" onClick={exportCsv} />
              {onEmail && (
                <>
                  <RibbonButton big icon={<Save className="text-[#217346]" />} label="Save" title="Your work saves as you go" onClick={() => flash(`${fileName} is saved. Attach it from Mail, or press Email workbook.`)} />
                  <RibbonButton big icon={<Mail className="text-[#217346]" />} label="Email workbook" title={`Attach ${fileName} to an email`} onClick={onEmail} />
                </>
              )}
            </RibbonGroup>
          )}
          {tab === 'Home' && (
            <>
              <RibbonGroup label="Undo">
                <div className="flex flex-col">
                  <RibbonButton icon={<Undo2 className="w-4 h-4 text-[#2b579a]" />} label="" title="Undo (Ctrl+Z)" onClick={doUndo} disabled={!undo.length} />
                  <RibbonButton icon={<Redo2 className="w-4 h-4 text-[#2b579a]" />} label="" title="Redo (Ctrl+Y)" onClick={doRedo} disabled={!redo.length} />
                </div>
              </RibbonGroup>
              <RibbonGroup label="Clipboard">
                <RibbonButton big icon={<ClipboardPaste className="text-[#a4691f]" />} label="Paste special" title="Choose what to paste: values, formulas, formats, or turned on its side (Ctrl+Alt+V)" onClick={() => setDialog('special')} />
                <RibbonButton big icon={<ClipboardPaste className="text-[#a4691f]" />} label="Paste values" title="Paste the values of the cells you copied, not their formulas (Ctrl+V pastes everything)" onClick={pasteValues} />
                <div className="flex flex-col">
                  <RibbonButton icon={<Scissors className="w-3.5 h-3.5" />} label="Cut" title="Cut (Ctrl+X)" onClick={() => copyNow('cut')} />
                  <RibbonButton icon={<Copy className="w-3.5 h-3.5" />} label="Copy" title="Copy (Ctrl+C)" onClick={() => copyNow('copy')} />
                </div>
              </RibbonGroup>
              <RibbonGroup label="Font and alignment">
                <div className="flex flex-col gap-1">
                  <div className="flex items-center gap-0.5">
                    <Toggle on={!!activeStyle.b} title="Bold (Ctrl+B)" onClick={() => setStyle({ b: !activeStyle.b })}><Bold className="w-4 h-4" /></Toggle>
                    <Toggle on={!!activeStyle.i} title="Italic (Ctrl+I)" onClick={() => setStyle({ i: !activeStyle.i })}><Italic className="w-4 h-4" /></Toggle>
                    <Toggle on={!!activeStyle.u} title="Underline (Ctrl+U)" onClick={() => setStyle({ u: !activeStyle.u })}><Underline className="w-4 h-4" /></Toggle>
                    <Toggle on={!!activeStyle.s} title="Strikethrough (Ctrl+5)" onClick={() => setStyle({ s: !activeStyle.s })}><Strikethrough className="w-4 h-4" /></Toggle>
                    <select value={activeStyle.size ?? 11} onChange={(e) => setStyle({ size: Number(e.target.value) === 11 ? undefined : Number(e.target.value) })} aria-label="Font size" className="h-6 w-12 px-0.5 border border-[#c8c6c4] rounded bg-white">
                      {[8, 9, 10, 11, 12, 14, 16].map((n) => <option key={n}>{n}</option>)}
                    </select>
                  </div>
                  <div className="flex items-center gap-0.5">
                    {([['left', AlignLeft], ['center', AlignCenter], ['right', AlignRight]] as const).map(([k, Icon]) => (
                      <Toggle key={k} on={activeStyle.align === k} title={`Align ${k === 'center' ? 'centre' : k}`} onClick={() => setStyle({ align: activeStyle.align === k ? undefined : k })}><Icon className="w-4 h-4" /></Toggle>
                    ))}
                    <select value="" onChange={(e) => setBorders(e.target.value as 'all')} aria-label="Borders" title="Borders" className="h-6 w-[84px] px-0.5 border border-[#c8c6c4] rounded bg-white">
                      <option value="" hidden>Borders</option>
                      <option value="all">All borders</option>
                      <option value="outside">Outside borders</option>
                      <option value="top">Top border</option>
                      <option value="bottom">Bottom border</option>
                      <option value="none">No border</option>
                    </select>
                  </div>
                </div>
                <div className="flex flex-col gap-1">
                  <Swatches label="Fill colour" colours={FILLS} none="No fill" onPick={(fill) => setStyle({ fill })}>
                    <PaintBucket className="w-3.5 h-3.5" />
                    <span className="block w-4 h-1 border border-black/10" style={{ background: activeStyle.fill || '#fff' }} />
                  </Swatches>
                  <Swatches label="Font colour" colours={INKS} none="Automatic" onPick={(color) => setStyle({ color })}>
                    <span className="block text-[12px] font-semibold leading-[14px]">A</span>
                    <span className="block w-4 h-1" style={{ background: activeStyle.color || '#1b1b1b' }} />
                  </Swatches>
                </div>
              </RibbonGroup>
              <RibbonGroup label="Number">
                <div className="flex flex-col gap-1">
                  <select
                    value={QUICK_FORMATS.some((q) => q.format === activeFormat) ? activeFormat : 'own'}
                    onChange={(e) => {
                      if (e.target.value === 'more') return setDialog('format');
                      setFormat(e.target.value);
                      focusGrid();
                    }}
                    aria-label="Number format"
                    className="h-6 w-[136px] px-1 border border-[#c8c6c4] rounded bg-white"
                  >
                    {!QUICK_FORMATS.some((q) => q.format === activeFormat) && <option value="own" hidden>{formatLabel(activeFormat)}</option>}
                    {QUICK_FORMATS.map((q) => (
                      <option key={q.label} value={q.format}>{q.label}</option>
                    ))}
                    <option value="more">More number formats…</option>
                  </select>
                  <div className="flex items-center gap-0.5">
                    <Toggle on={false} title="Currency, £" onClick={() => (setFormat('currency'), focusGrid())}><PoundSterling className="w-3.5 h-3.5" /></Toggle>
                    <Toggle on={false} title="Percentage" onClick={() => (setFormat('0%'), focusGrid())}><Percent className="w-3.5 h-3.5" /></Toggle>
                    <Toggle on={false} title="Comma style: 1,234.00" onClick={() => (setFormat('number'), focusGrid())}><span className="text-[15px] font-bold leading-none -mt-1.5">,</span></Toggle>
                    <Toggle on={false} title="Increase decimal: show more decimal places" onClick={() => moveDecimals(1)}><DecimalIcon more /></Toggle>
                    <Toggle on={false} title="Decrease decimal: show fewer decimal places" onClick={() => moveDecimals(-1)}><DecimalIcon /></Toggle>
                  </div>
                </div>
                <RibbonButton big icon={<CalendarDays className="text-[#2b579a]" />} label="Date format" title="Choose how dates are written: day, month, year, order and separator" onClick={() => setDialog('dates')} />
              </RibbonGroup>
              <RibbonGroup label="Styles">
                <RibbonButton big icon={<Paintbrush className="text-[#c55a11]" />} label="Conditional formatting" title="Colour cells by a rule" onClick={() => setDialog('cf')} />
                <RibbonButton big icon={<Grid3x3 className="text-[#2b579a]" />} label="Format as Table" title="Format as Table (Ctrl+T)" onClick={() => setDialog('table')} />
              </RibbonGroup>
              <RibbonGroup label="Cells">
                <div className="grid grid-cols-2">
                  <RibbonButton icon={<BetweenHorizontalStart className="w-3.5 h-3.5 text-[#217346]" />} label="Insert row" title="Insert rows above the selection" onClick={() => insertOrDelete('row', true)} />
                  <RibbonButton icon={<BetweenVerticalStart className="w-3.5 h-3.5 text-[#217346]" />} label="Insert column" title="Insert columns left of the selection" onClick={() => insertOrDelete('col', true)} />
                  <RibbonButton icon={<Trash2 className="w-3.5 h-3.5 text-[#c00000]" />} label="Delete row" title="Delete the selected rows" onClick={() => insertOrDelete('row', false)} />
                  <RibbonButton icon={<Trash2 className="w-3.5 h-3.5 text-[#c00000]" />} label="Delete column" title="Delete the selected columns" onClick={() => insertOrDelete('col', false)} />
                </div>
              </RibbonGroup>
              <RibbonGroup label="Editing">
                <div className="flex flex-col">
                  <RibbonButton icon={<Sigma className="w-3.5 h-3.5 text-[#217346]" />} label="AutoSum" title="Add up the numbers above, or the columns selected" onClick={() => autoSum()} />
                  <RibbonButton icon={<ArrowDownToLine className="w-3.5 h-3.5 text-[#2b579a]" />} label="Fill down" title="Copy the top cell down the selection (Ctrl+D)" onClick={() => fill('down')} />
                </div>
                <div className="flex flex-col">
                  <RibbonButton icon={<ArrowDownAZ className="w-3.5 h-3.5 text-[#2b579a]" />} label="Sort A–Z" title="Sort the rows under the header by this column" onClick={() => sortBy(false)} />
                  <RibbonButton icon={<Filter className="w-3.5 h-3.5 text-[#2b579a]" />} label={current.filter ? 'Clear filter' : 'Filter'} title="Filter buttons on the headers (Ctrl+Shift+L)" onClick={toggleFilter} />
                </div>
                <RibbonButton big icon={<Replace className="text-[#2b579a]" />} label="Find & replace" title="Find (Ctrl+F) and replace (Ctrl+H)" onClick={() => openFind('replace')} />
              </RibbonGroup>
            </>
          )}
          {tab === 'Insert' && (
            <>
              <RibbonGroup label="Tables">
                <RibbonButton big icon={<Table2 className="text-[#2b579a]" />} label="PivotTable" onClick={() => setDialog('pivot')} />
                <RibbonButton big icon={<Grid3x3 className="text-[#2b579a]" />} label="Table" title="Format as Table (Ctrl+T)" onClick={() => setDialog('table')} />
              </RibbonGroup>
              <RibbonGroup label="Charts">
                <RibbonButton big icon={<BarChart3 className="text-[#c55a11]" />} label="Column chart" title="A column chart of the selected data (labels in the first column)" onClick={() => addChart()} />
                <div className="grid grid-cols-3">
                  {CHART_KINDS.filter((k) => ['bar', 'line', 'combo', 'scatter', 'pie', 'area'].includes(k.id)).map((k) => (
                    <RibbonButton key={k.id} icon={CHART_ICONS[k.id]} label={k.label.split(/[ :]/)[k.id === 'bar' ? 1 : 0].replace(/^b/, 'B')} title={k.label} onClick={() => addChart(k.id)} />
                  ))}
                </div>
              </RibbonGroup>
              <RibbonGroup label="Filters">
                <RibbonButton
                  big
                  icon={<SlidersHorizontal className="text-[#217346]" />}
                  label="Slicer"
                  title="Buttons that filter a table by one column"
                  onClick={() => (tableAt(active) ? setDialog('slicer') : flash('Click a cell in a table first (Insert > Table), then add a slicer.'))}
                />
              </RibbonGroup>
            </>
          )}
          {tab === 'Formulas' && (
            <>
              <RibbonGroup label="Quick totals">
                <RibbonButton big icon={<Sigma className="text-[#217346]" />} label="AutoSum" title="Add up the numbers above, or the columns selected" onClick={() => autoSum()} />
                <div className="grid grid-cols-2">
                  {(['AVERAGE', 'COUNT', 'MAX', 'MIN'] as const).map((f) => (
                    <RibbonButton key={f} icon={null} label={f[0] + f.slice(1).toLowerCase()} title={`${f} of the numbers above, or of the columns selected`} onClick={() => autoSum(f)} />
                  ))}
                </div>
              </RibbonGroup>
              <RibbonGroup label="Defined names">
                <RibbonButton big icon={<Tag className="text-[#2b579a]" />} label="Name Manager" title="Give a range a name to use in formulas" onClick={() => setDialog('names')} />
              </RibbonGroup>
              <RibbonGroup label="Auditing">
                <RibbonButton big icon={<Sigma className="text-[#c55a11]" />} label={showFormulas ? 'Hide formulas' : 'Show formulas'} title="Formulas in their cells instead of the results (Ctrl+`)" onClick={() => setShowFormulas(!showFormulas)} />
              </RibbonGroup>
              <RibbonGroup label="Function library">
                {FUNCTION_GROUPS.map(([group, names]) => (
                  <label key={group} className="flex flex-col gap-1 px-1.5">
                    <span className="text-[#605e5c]">{group}</span>
                    <select value="" onChange={(e) => startEdit(`=${e.target.value}(`)} aria-label={`${group} functions`} className="h-6 w-28 px-1 border border-[#c8c6c4] rounded bg-white">
                      <option value="">Insert…</option>
                      {names.map((n) => (
                        <option key={n}>{n}</option>
                      ))}
                    </select>
                  </label>
                ))}
              </RibbonGroup>
            </>
          )}
          {tab === 'Data' && (
            <>
              <RibbonGroup label="Get & transform">
                <RibbonButton big icon={<Database className="text-[#217346]" />} label="Get data" title="Power Query: load, clean and combine files" onClick={() => setDialog('query')} />
                <RibbonButton big icon={<FileUp className="text-[#217346]" />} label="Import CSV" onClick={() => setDialog('import')} />
                <RibbonButton big icon={<RefreshCw className="text-[#2b579a]" />} label="Refresh all" title="Run every query again, and refresh every PivotTable" onClick={refreshAll} disabled={!wb.queries?.length && !wb.sheets.some((x) => x.pivot)} />
              </RibbonGroup>
              <RibbonGroup label="Sort & filter">
                <div className="flex flex-col">
                  <RibbonButton icon={<ArrowDownAZ className="w-4 h-4 text-[#2b579a]" />} label="Sort A–Z" title="Sort the rows under the header by this column" onClick={() => sortBy(false)} />
                  <RibbonButton icon={<ArrowUpZA className="w-4 h-4 text-[#2b579a]" />} label="Sort Z–A" title="Sort the rows under the header by this column, largest first" onClick={() => sortBy(true)} />
                </div>
                <RibbonButton big icon={<ArrowDownAZ className="text-[#2b579a]" />} label="Sort" title="Sort by several columns" onClick={() => setDialog('sort')} />
                <RibbonButton big icon={<Filter className="text-[#2b579a]" />} label={current.filter ? 'Clear filter' : 'Filter'} title="Filter buttons on the headers (Ctrl+Shift+L)" onClick={toggleFilter} />
              </RibbonGroup>
              <RibbonGroup label="Data tools">
                <RibbonButton big icon={<AiSpark />} label="Flash Fill" title="Fill the column from the examples you typed (Ctrl+E)" onClick={doFlashFill} />
                <RibbonButton big icon={<Rows3 className="text-[#c00000]" />} label="Remove duplicates" onClick={() => setDialog('dupes')} />
                <RibbonButton big icon={<Columns3 className="text-[#2b579a]" />} label="Text to columns" title="Split a column at each comma, space or other delimiter" onClick={() => setDialog('split')} />
                <RibbonButton big icon={<ListChecks className="text-[#217346]" />} label="Data validation" title="Limit what can be typed in the selected cells" onClick={() => setDialog('validation')} />
              </RibbonGroup>
              <RibbonGroup label="Forecast">
                <RibbonButton big icon={<Target className="text-[#c55a11]" />} label="Goal Seek" title="Find the input that gives the result you want" onClick={() => setDialog('goal')} />
              </RibbonGroup>
            </>
          )}
          {tab === 'Review' && (
            <RibbonGroup label="Notes">
              <RibbonButton big icon={<StickyNote className="text-[#a4691f]" />} label={activeNote ? 'Edit note' : 'New note'} title="A note on the selected cell" onClick={() => setDialog('note')} />
              <RibbonButton big icon={<Trash2 className="text-[#c00000]" />} label="Delete note" disabled={!activeNote} onClick={() => setNote('')} />
              <RibbonButton
                big
                icon={<StickyNote className="text-[#2b579a]" />}
                label="Next note"
                disabled={!Object.keys(current.notes ?? {}).length}
                onClick={() => {
                  const all = Object.keys(current.notes ?? {}).map((a) => parseAddr(a)!).sort((a, b) => a.r - b.r || a.c - b.c);
                  select(all.find((p) => p.r > active.r || (p.r === active.r && p.c > active.c)) ?? all[0]);
                  focusGrid();
                }}
              />
            </RibbonGroup>
          )}
          {tab === 'View' && (
            <>
              <RibbonGroup label="Show">
                <label className="flex items-center gap-1.5 px-2">
                  <input type="checkbox" checked={gridlines} onChange={(e) => setGridlines(e.target.checked)} className="accent-[#217346]" />
                  Gridlines
                </label>
                {current.pivot && (
                  <label className="flex items-center gap-1.5 px-2">
                    <input type="checkbox" checked={!paneShut} onChange={(e) => setPaneShut(!e.target.checked)} className="accent-[#217346]" />
                    PivotTable Fields
                  </label>
                )}
              </RibbonGroup>
              <RibbonGroup label="Window">
                <RibbonButton big icon={<PanelTopClose className="text-[#2b579a]" />} label={frozen[sheet] ? 'Unfreeze top row' : 'Freeze top row'} title="Keep the first row in view while you scroll" onClick={() => setFrozen((f) => ({ ...f, [sheet]: !f[sheet] }))} />
                <RibbonButton big icon={<PanelTopClose className="text-[#2b579a] -rotate-90" />} label={frozenCol[sheet] ? 'Unfreeze first column' : 'Freeze first column'} title="Keep column A in view while you scroll" onClick={() => setFrozenCol((f) => ({ ...f, [sheet]: !f[sheet] }))} />
              </RibbonGroup>
              <RibbonGroup label="Zoom">
                <RibbonButton big icon={<Grid2x2 className="text-[#2b579a]" />} label="100%" title="Back to full size" onClick={() => setZoom(1)} />
              </RibbonGroup>
            </>
          )}
        </div>
      </div>

      {/* Formula bar */}
      <div className="relative flex items-center gap-2 px-2 py-1 border-b border-slate-200 shrink-0">
        <NameBox names={wb.names} address={multi ? `${cellAddr(range.r1, range.c1)}:${cellAddr(range.r2, range.c2)}` : cellAddr(active.r, active.c)} onGo={(p) => {
            select(p);
            focusGrid();
          }}
          onRef={goToRef}
          onName={(name) => {
            // Typing a new name with cells selected names them, as Excel's name box does
            commit({ ...wb, names: { ...wb.names, [name]: fixedRef() } });
            flash(`${rangeText(range)} is now named ${name}. Use it in formulas, e.g. =SUM(${name}).`);
            focusGrid();
          }} />
        <span className="text-slate-400 italic font-serif text-sm px-1" aria-hidden="true">
          fx
        </span>
        <input
          ref={barInputRef}
          value={barValue}
          aria-label="Formula bar"
          spellCheck={false}
          onFocus={() => !edit && startEdit()}
          onChange={(e) => setEdit((ed) => (ed ? { ...ed, draft: e.target.value, point: undefined } : { sheet, r: active.r, c: active.c, draft: e.target.value }))}
          onKeyDown={onEditKey}
          className="flex-1 min-w-0 h-6 px-2 text-xs font-mono border border-slate-200 rounded focus:outline-none focus:border-emerald-500 select-text"
        />
        {suggesting && (
          <ul role="listbox" aria-label="Functions" data-ref="sheet-suggest" className="absolute top-full left-28 z-40 w-56 max-h-56 overflow-y-auto rounded border border-slate-300 bg-white shadow-lg py-1 text-xs font-mono">
            {suggestions.map((f, i) => (
              <li key={f}>
                <button type="button" role="option" aria-selected={i === suggestAt} onMouseDown={(e) => (e.preventDefault(), takeSuggestion(f))} className={`w-full px-2.5 h-6 text-left ${i === suggestAt ? 'bg-emerald-600 text-white' : 'hover:bg-emerald-50'}`}>
                  {f}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Grid, and a PivotTable's fields beside it */}
      <div className="flex-1 min-h-0 flex">
      <div
        ref={gridRef}
        tabIndex={0}
        onKeyDown={onGridKey}
        onCopy={(e) => onCopy(e, false)}
        onCut={(e) => onCopy(e, true)}
        onPaste={onPaste}
        onContextMenu={(e) => {
          const at = (e.target as HTMLElement).closest('[data-cell]')?.getAttribute('data-cell')?.split(':').map(Number);
          if (!at || edit) return;
          e.preventDefault();
          e.stopPropagation();
          gridRef.current?.focus({ preventScroll: true });
          if (at[0] < range.r1 || at[0] > range.r2 || at[1] < range.c1 || at[1] > range.c2) select({ r: at[0], c: at[1] });
          const box = rootRef.current!.getBoundingClientRect();
          setCellMenu({ x: Math.min(e.clientX - box.left, box.width - 232), y: Math.max(0, Math.min(e.clientY - box.top, box.height - 590)) });
        }}
        style={{ zoom }}
        className="flex-1 min-w-0 overflow-auto focus:outline-none relative bg-white"
        aria-label={`Sheet ${current.name}`}
      >
        <table className="border-separate border-spacing-0 text-xs table-fixed" style={{ width: 40 + shownCols.reduce((a, c) => a + widthOf(c), 0), fontFamily: "'Aptos Narrow','Aptos',Calibri,Carlito,'Segoe UI',system-ui,sans-serif" }}>
          <colgroup>
            <col style={{ width: 40 }} />
            {shownCols.map((c) => (
              <col key={c} style={{ width: widthOf(c) }} />
            ))}
          </colgroup>
          <thead>
            <tr>
              <th className="sticky top-0 left-0 z-30 bg-slate-100 border-r border-b border-slate-300" style={{ height: ROW_HEIGHT }} />
              {shownCols.map((c) => (
                <th
                  key={c}
                  onMouseDown={(e) => {
                    if (edit) commitEdit('none');
                    e.preventDefault();
                    gridRef.current?.focus({ preventScroll: true });
                    keepView.current = true;
                    setActive({ r: 0, c: e.shiftKey ? active.c : c });
                    setEnd({ r: rowCount - 1, c });
                  }}
                  style={c === 0 && frozenCol[sheet] ? { left: 40, zIndex: 25 } : undefined}
                  className={`sticky top-0 z-20 border-r border-b border-slate-300 font-normal text-[11px] relative cursor-default ${
                    c >= range.c1 && c <= range.c2 ? 'bg-[#caead8] text-[#0f5132] font-semibold border-b-2 !border-b-[#217346]' : 'bg-[#f5f5f5] text-[#424242]'
                  }`}
                >
                  {colName(c)}
                  <span
                    onMouseDown={(e) => {
                      e.stopPropagation();
                      e.preventDefault();
                      resize.current = { key: `${sheet}:${c}`, startX: e.clientX, startW: widthOf(c), zoom };
                    }}
                    onDoubleClick={(e) => {
                      // Fits the column to what's in it
                      e.stopPropagation();
                      let w = 40;
                      for (let r = 0; r < used.rows; r++) w = Math.max(w, Math.min(MAX_FIT, Math.ceil(shown(r, c).length * 6.6 + 18)));
                      setWidths((x) => ({ ...x, [`${sheet}:${c}`]: w }));
                    }}
                    className="absolute right-0 top-0 h-full w-1.5 cursor-col-resize"
                  />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {firstShown > (pinTop ? 1 : 0) && <tr aria-hidden="true" key="above" style={{ height: (firstShown - (pinTop ? 1 : 0)) * ROW_HEIGHT }}><td colSpan={shownCols.length + 1} className="p-0" /></tr>}
            {(pinTop ? [shownRows[0], ...drawn] : drawn).map((r) => (
              <tr key={r} style={{ height: ROW_HEIGHT }}>
                <td
                  onMouseDown={(e) => {
                    if (edit) commitEdit('none');
                    e.preventDefault();
                    gridRef.current?.focus({ preventScroll: true });
                    keepView.current = true;
                    setActive({ r: e.shiftKey ? active.r : r, c: 0 });
                    setEnd({ r, c: colCount - 1 });
                  }}
                  style={r === 0 && frozen[sheet] ? { top: ROW_HEIGHT } : undefined}
                  className={`sticky left-0 ${r === 0 && frozen[sheet] ? 'z-[12]' : 'z-10'} border-r border-b border-slate-300 text-center text-[11px] ${
                    r >= range.r1 && r <= range.r2 ? 'bg-[#caead8] text-[#0f5132] font-semibold border-r-2 !border-r-[#217346]' : 'bg-[#f5f5f5] text-[#424242]'
                  } ${hiddenRows.has(r + 1) || (r > 0 && hiddenRows.has(r - 1)) ? 'text-sky-700' : ''}`}
                >
                  {r + 1}
                </td>
                {shownCols.map((c) => {
                  const isActive = active.r === r && active.c === c;
                  const inRange = r >= range.r1 && r <= range.r2 && c >= range.c1 && c <= range.c2;
                  const editingHere = edit && edit.sheet === sheet && edit.r === r && edit.c === c;
                  const inFill = fillRange && r >= fillRange.r1 && r <= fillRange.r2 && c >= fillRange.c1 && c <= fillRange.c2;
                  const inClip = clip && clip.sheet === sheet && r >= clip.r && r < clip.r + clip.raw.length && c >= clip.c && c < clip.c + clip.raw[0].length;
                  const v = editingHere ? null : calc.value(sheet, r, c);
                  const note = current.notes?.[cellAddr(r, c)];
                  const leftPin = c === 0 && !!frozenCol[sheet];
                  const text = editingHere ? '' : showFormulas && rawAt(r, c).startsWith('=') ? rawAt(r, c) : displayValue(v, current.formats?.[cellAddr(r, c)]);
                  const format = current.formats?.[cellAddr(r, c)];
                  const numeric = alignsRight(v, format);
                  const ink = formatColour(v, format);
                  // Accounting: the currency sign on the left, the amount on the right
                  const account = format?.includes('* ') && typeof v === 'number' ? /^\s*(-?[£$€¥])\s*(.*)$/.exec(text) : null;
                  const isErrorValue = isError(v);
                  const cond = editingHere ? null : calc.condStyle(sheet, r, c);
                  const st = current.styles?.[cellAddr(r, c)];
                  const pinned = r === 0 && !!frozen[sheet];
                  const look = tableLook.get(`${r}:${c}`) ?? '';
                  const filterCol = filterArea && r === filterArea.r1 && c >= filterArea.c1 && c <= filterArea.c2 ? c - filterArea.c1 : null;
                  const filtered = filterCol !== null && !!current.filter?.criteria[String(filterCol)];
                  return (
                    <td
                      key={c}
                      data-cell={`${r}:${c}`}
                      onMouseDown={(e) => onCellDown(e, { r, c })}
                      onMouseEnter={() => onCellEnter({ r, c })}
                      onDoubleClick={() => {
                        if (edit) return;
                        // A PivotTable's number opens the rows behind it, on a new sheet
                        const detail = current.pivot ? pivotDetail(wb, sheet, r, c) : null;
                        if (!detail) return startEdit();
                        commit(detail);
                        fitTo(detail, detail.sheets.length - 1);
                        setSheet(detail.sheets.length - 1);
                        select({ r: 0, c: 0 });
                      }}
                      title={note}
                      className={`${pinned || leftPin ? `sticky ${pinned && leftPin ? 'z-[13]' : 'z-[11]'} bg-white ${pinned ? '!border-b-slate-500' : ''}` : 'relative'} ${leftPin ? '!border-r-slate-500' : ''} border-r border-b ${gridlines ? 'border-[#e1e1e1]' : 'border-transparent'} px-1 overflow-hidden whitespace-nowrap ${numeric ? 'text-right' : 'text-left'} ${look} ${
                        cond && cond.scale === undefined ? STYLE_CLASS[cond.style] : ''
                      } ${inRange && !isActive ? 'bg-emerald-50 text-slate-900' : ''} ${inFill ? 'bg-emerald-50/70' : ''} ${isErrorValue ? 'text-rose-700' : ''} ${filterCol !== null ? 'pr-5' : ''}`}
                      style={{ maxWidth: widthOf(c), ...(ink && { color: ink }), ...(pinned && { top: ROW_HEIGHT }), ...(leftPin && { left: 40 }), ...(st && cellLook(st, !(inRange && !isActive) && !(cond && cond.scale === undefined))), ...(cond?.scale !== undefined && !inRange && { background: `rgba(16,185,129,${0.1 + 0.55 * cond.scale})` }) }}
                    >
                      {editingHere ? (
                        <input
                          ref={cellInputRef}
                          value={edit!.draft}
                          spellCheck={false}
                          onChange={(e) => setEdit({ ...edit!, draft: e.target.value, point: undefined })}
                          onKeyDown={onEditKey}
                          className="absolute inset-0 w-full h-full px-1 text-xs font-mono bg-white border-2 border-emerald-600 focus:outline-none z-10 select-text"
                        />
                      ) : account ? (
                        <span className="flex justify-between"><span>{account[1]}</span><span>{account[2]}</span></span>
                      ) : (
                        text
                      )}
                      {filterCol !== null && !editingHere && (
                        <button
                          onMouseDown={(e) => e.stopPropagation()}
                          onClick={() => setFilterMenu(filterCol)}
                          title={filtered ? 'Filtered: click to change' : 'Filter or sort this column'}
                          aria-label={`Filter ${text}`}
                          className={`absolute right-0.5 top-1/2 -translate-y-1/2 w-4 h-4 grid place-items-center rounded-sm border text-[9px] leading-none z-[5] ${
                            filtered ? 'bg-sky-600 border-sky-700 text-white' : 'bg-white border-slate-300 text-slate-600 hover:bg-slate-100'
                          }`}
                        >
                          {filtered ? <Filter className="w-2.5 h-2.5" /> : '▾'}
                        </button>
                      )}
                      {note && <span className="pointer-events-none absolute right-0 top-0 border-t-[7px] border-l-[7px] border-t-[#c00000] border-l-transparent" />}
                      {isActive && !editingHere && !multi && ruleAt(r, c)?.kind === 'list' && (
                        <button onMouseDown={(e) => e.stopPropagation()} onClick={() => setDropList(!dropList)} aria-label="Pick from the list" data-ref="cell-list" className="absolute right-0 top-0 bottom-0 w-4 grid place-items-center z-[6] bg-[#f3f2f1] border border-[#ababab] text-[8px]">▼</button>
                      )}
                      {isActive && !editingHere && <span className="pointer-events-none absolute inset-0 border-2 border-emerald-600" />}
                      {inClip && <span className="pointer-events-none absolute inset-0 border border-dashed border-emerald-500" />}
                      {!edit && r === range.r2 && c === range.c2 && (
                        <span
                          title="Drag to fill, double-click to fill down"
                          onMouseDown={(e) => {
                            e.stopPropagation();
                            e.preventDefault();
                            mouse.current = 'fill';
                          }}
                          onDoubleClick={(e) => {
                            e.stopPropagation();
                            autoFill();
                          }}
                          className="absolute -bottom-[3px] -right-[3px] w-[7px] h-[7px] bg-emerald-600 border border-white cursor-crosshair z-10"
                        />
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
            {lastShown < shownRows.length && <tr aria-hidden="true" key="below" style={{ height: (shownRows.length - lastShown) * ROW_HEIGHT }}><td colSpan={shownCols.length + 1} className="p-0" /></tr>}
          </tbody>
        </table>
        {dropList && ruleAt(active.r, active.c)?.kind === 'list' && !hiddenCols.has(active.c) && (
          <ul role="listbox" aria-label="Allowed values" onMouseDown={(e) => e.stopPropagation()} className="absolute z-30 max-h-48 overflow-y-auto bg-white border border-[#ababab] shadow-md text-xs" style={{ left: 40 + shownCols.filter((c) => c < active.c).reduce((a, c) => a + widthOf(c), 0), top: (shownRows.indexOf(active.r) + 2) * ROW_HEIGHT, minWidth: widthOf(active.c) }}>
            {ruleAt(active.r, active.c)!.list!.map((x) => (
              <li key={x}><button role="option" aria-selected={rawAt(active.r, active.c) === x} onClick={() => (setDropList(false), commit(setCells(wb, sheet, { [cellAddr(active.r, active.c)]: x })), focusGrid())} className="block w-full h-6 px-2 text-left hover:bg-[#cfe8da]">{x}</button></li>
            ))}
          </ul>
        )}
        {/* Charts and slicers, beside the data until they're moved */}
        {(current.slicers?.length ?? 0) > 0 && (
          <div className="absolute top-7 flex flex-col gap-3 z-20" style={{ left: besideData }}>
            {(current.slicers ?? []).length > 0 && (
              <div className="flex gap-2">
                {(current.slicers ?? []).map((sl) => {
                  const t = (current.tables ?? []).find((x) => x.name.toLowerCase() === sl.table.toLowerCase());
                  const tr = t && parseRange(t.ref);
                  const col = tr ? Array.from({ length: tr.c2 - tr.c1 + 1 }, (_, j) => tr.c1 + j).find((j) => toText(calc.value(sheet, tr.r1, j)).toLowerCase() === sl.column.toLowerCase()) : undefined;
                  const vals = tr && col !== undefined ? [...new Set(columnValues(calc, sheet, tr.r1 + 1, tr.r2, col))].sort() : [];
                  return (
                    <SlicerBox
                      key={sl.id}
                      slicer={sl}
                      values={vals}
                      onChange={(next) => updateSheet((x) => ({ ...x, slicers: x.slicers!.map((y) => (y.id === sl.id ? next : y)) }))}
                      onDelete={() => updateSheet((x) => ({ ...x, slicers: x.slicers!.filter((y) => y.id !== sl.id) }))}
                    />
                  );
                })}
              </div>
            )}
          </div>
        )}
        {(current.charts ?? []).map((ch, i) => (
          <ChartBox
            key={ch.id}
            calc={calc}
            sheet={sheet}
            chart={ch}
            zoom={zoom}
            home={{ x: besideData, y: 30 + (current.slicers?.length ? 230 : 0) + i * 300 }}
            onChange={(next) => updateSheet((x) => ({ ...x, charts: x.charts!.map((y) => (y.id === ch.id ? next : y)) }))}
            onDelete={() => updateSheet((x) => ({ ...x, charts: x.charts!.filter((y) => y.id !== ch.id) }))}
            onCopy={async () => {
              const d = calc.chartData(sheet, ch);
              const rows = d ? [['', ...d.series.map((x) => x.name)], ...d.categories.map((c, j) => [c, ...d.series.map((x) => String(x.values[j]))])] : [];
              flash((await copyGrid(rows)) ? 'The chart’s numbers are copied. To send the chart itself, save it as a picture.' : 'Your browser blocked the copy.');
            }}
            onSaveImage={onSaveFile && ((svg) => onSaveFile({ name: `${(ch.title || 'Chart').replace(/[\\/:*?"<>|]/g, ' ').trim()}.svg`, content: svg }))}
          />
        ))}
      </div>
      {current.pivot && !paneShut && (
        <PivotPane
          wb={wb}
          calc={calc}
          pivot={current.pivot}
          onChange={(p) => {
            const next = refreshPivot(wb, sheet, p);
            commit(next);
            fitTo(next, sheet);
          }}
          onRefresh={() => (commit(refreshPivot(wb, sheet)), flash('PivotTable refreshed.'))}
          onClose={() => setPaneShut(true)}
        />
      )}
      </div>

      {/* Sheet tabs */}
      <div className="flex items-center gap-0.5 px-2 border-t border-[#e1dfdd] bg-[#f3f2f1] shrink-0 overflow-x-auto h-8">
        {wb.sheets.map((s, i) =>
          renaming === i ? (
            <input
              key={i}
              autoFocus
              defaultValue={s.name}
              onBlur={(e) => renameSheet(i, e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') renameSheet(i, (e.target as HTMLInputElement).value);
                if (e.key === 'Escape') setRenaming(null);
              }}
              className="h-6 w-28 px-2 text-xs border border-emerald-500 rounded focus:outline-none"
            />
          ) : (
            <div
              key={i}
              onMouseDown={(e) => {
                // While a formula is being written, switching sheets lets it point at cells there
                if (edit && pointable(edit)) e.preventDefault();
                else if (edit) commitEdit('none');
                setSheet(i);
                if (!edit) select({ r: 0, c: 0 });
              }}
              onDoubleClick={() => setRenaming(i)}
              title="Double-click to rename, right-click for more"
              onContextMenu={(e) => (e.preventDefault(), e.stopPropagation(), setTabMenu({ i, x: Math.min(e.clientX - rootRef.current!.getBoundingClientRect().left, rootRef.current!.clientWidth - 232) }))}
              className={`group flex items-center gap-1 h-6 px-3 text-xs rounded-b cursor-pointer ${
                i === sheet ? 'bg-white text-emerald-800 font-semibold border-x border-b border-slate-300 -mt-px' : 'text-slate-600 hover:bg-slate-200'
              }`}
            >
              <span>{s.name}</span>
              {i === sheet && wb.sheets.length > 1 && (
                <button
                  onMouseDown={(e) => e.stopPropagation()}
                  onClick={() => setDropping(i)}
                  className="opacity-0 group-hover:opacity-100 text-slate-400 hover:text-rose-600"
                  aria-label={`Delete sheet ${s.name}`}
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          )
        )}
        <button onClick={addSheet} className="ml-1 p-1 text-slate-500 hover:text-emerald-700 hover:bg-slate-200 rounded" aria-label="Add a sheet" title="Add a sheet">
          <Plus className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Status bar */}
      <div className="h-6 flex items-center justify-between px-3 bg-[#f3f2f1] border-t border-[#e1dfdd] text-[11px] text-[#424242] shrink-0">
        <span>{toast ?? mode}</span>
        {stats && (
          <span className="ml-auto mr-5 tabular-nums space-x-4">
            {stats.numbers > 0 && <span>Average: {displayValue(stats.sum / stats.numbers)}</span>}
            <span>Count: {stats.count}</span>
            {stats.numbers > 0 && <span>Sum: {displayValue(stats.sum)}</span>}
          </span>
        )}
        <label className="flex items-center gap-2 shrink-0">
          <input type="range" min={0.5} max={2} step={0.1} value={zoom} onChange={(e) => setZoom(Number(e.target.value))} aria-label="Zoom" className="w-24 h-1 accent-[#217346]" />
          <span className="w-9 text-right tabular-nums">{Math.round(zoom * 100)}%</span>
        </label>
      </div>

      {tabMenu && (
        <ContextMenu
          x={tabMenu.x}
          y={Math.max(0, (rootRef.current?.clientHeight ?? 400) - 280)}
          onClose={() => setTabMenu(null)}
          items={[
            { label: 'Rename', onPick: () => setRenaming(tabMenu.i) },
            { label: 'Duplicate', onPick: () => duplicateSheet(tabMenu.i) },
            { label: 'Move left', onPick: () => moveSheet(tabMenu.i, -1), line: true },
            { label: 'Move right', onPick: () => moveSheet(tabMenu.i, 1) },
            ...(wb.sheets.length > 1 ? [{ label: 'Delete', onPick: () => setDropping(tabMenu.i), line: true }] : []),
          ]}
        />
      )}
      {cellMenu && (
        <ContextMenu
          x={cellMenu.x}
          y={cellMenu.y}
          onClose={() => setCellMenu(null)}
          items={[
            { label: 'Cut', onPick: () => copyNow('cut') },
            { label: 'Copy', onPick: () => copyNow('copy') },
            { label: 'Paste values', onPick: pasteValues },
            { label: 'Paste special…', onPick: () => setDialog('special') },
            { label: 'Insert row above', onPick: () => insertOrDelete('row', true), line: true },
            { label: 'Insert column left', onPick: () => insertOrDelete('col', true) },
            { label: 'Delete row', onPick: () => insertOrDelete('row', false) },
            { label: 'Delete column', onPick: () => insertOrDelete('col', false) },
            { label: 'Clear contents', onPick: clearRange },
            { label: 'Hide rows', onPick: () => hide('row', true), line: true },
            { label: 'Hide columns', onPick: () => hide('col', true) },
            ...(current.hiddenRows?.length ? [{ label: 'Unhide rows', onPick: () => hide('row', false) }] : []),
            ...(current.hiddenCols?.length ? [{ label: 'Unhide columns', onPick: () => hide('col', false) }] : []),
            { label: activeNote ? 'Edit note' : 'New note', onPick: () => setDialog('note'), line: true },
            { label: 'Format cells…', onPick: () => setDialog('format') },
            { label: 'Date format…', onPick: () => setDialog('dates') },
            { label: 'Sort A–Z', onPick: () => sortBy(false), line: true },
            { label: 'Sort Z–A', onPick: () => sortBy(true) },
          ]}
        />
      )}

      {dropping !== null && wb.sheets[dropping] && (
        <div style={accent('#217346', '#e3f1e8')}>
          <Confirm title="Delete this sheet?" text={`"${wb.sheets[dropping].name}" will be deleted. Formulas that use it will show #REF!.`} yes="Delete" onYes={() => deleteSheet(dropping)} onClose={() => setDropping(null)} />
        </div>
      )}
      {dialog === 'find' && (
        <FindPanel
          mode={findMode}
          onMode={setFindMode}
          selection={multi ? rangeText(range) : null}
          onPress={() => edit && commitEdit('none')}
          onClose={() => {
            setDialog(null);
            focusGrid();
          }}
          onFind={(o, back) => {
            const hits = findIn(o);
            const hit = nextHit(hits, { sheet, ...active }, o.by, back);
            if (!hit) return `Couldn't find "${o.find}".`;
            goTo(hit);
            return `Match ${hits.indexOf(hit) + 1} of ${hits.length}: ${whereIs(hit)}`;
          }}
          onFindAll={(o) => findIn(o).map((hit) => ({ hit, where: whereIs(hit), text: o.lookIn === 'values' ? shown(hit.r, hit.c, hit.sheet) : rawAt(hit.r, hit.c, hit.sheet) }))}
          onGo={goTo}
          onReplace={(o, replacement) => {
            const hits = findIn(o);
            if (!hits.length) return `Couldn't find "${o.find}".`;
            // Not on a match yet: the first press goes to one, so it's seen before it's changed
            const here = hits.find((h) => h.sheet === sheet && h.r === active.r && h.c === active.c);
            if (!here) {
              const hit = nextHit(hits, { sheet, ...active }, o.by)!;
              goTo(hit);
              return `${whereIs(hit)} matches. Press Replace next to change it.`;
            }
            const done = replaceHits(wb, [here], o, replacement);
            commit(done.wb);
            const left = findIn(o, done.wb);
            const hit = nextHit(left, here, o.by);
            if (!hit) return `Replaced ${whereIs(here)}. No more matches.`;
            goTo(hit);
            return `Replaced ${whereIs(here)}. ${left.length} left; next is ${whereIs(hit)}.`;
          }}
          onReplaceAll={(o, replacement) => {
            const done = replaceHits(wb, findIn(o), o, replacement);
            if (!done.count) return `Couldn't find "${o.find}".`;
            commit(done.wb);
            return `All done. We made ${done.count} replacement${done.count === 1 ? '' : 's'}.`;
          }}
        />
      )}
      {dialog === 'format' && (
        <FormatCellsDialog
          value={calc.value(sheet, active.r, active.c)}
          format={activeFormat}
          range={multi ? rangeText(range) : cellAddr(active.r, active.c)}
          onApply={(f) => {
            setFormat(f);
            setDialog(null);
            focusGrid();
          }}
          onClose={() => {
            setDialog(null);
            focusGrid();
          }}
        />
      )}

      {dialog === 'dupes' && (
        <DuplicatesDialog
          headers={headers}
          onClose={() => {
            setDialog(null);
            focusGrid();
          }}
          onRemove={(cols) => {
            const total = used.rows - 1;
            const seen = new Set<string>();
            const keep: number[] = [];
            for (let i = 0; i < total; i++) {
              const key = JSON.stringify(cols.map((c) => toText(calc.value(sheet, i + 1, c)).toLowerCase()));
              if (seen.has(key)) continue;
              seen.add(key);
              keep.push(i);
            }
            const removed = total - keep.length;
            if (removed) commit(reorderRows(wb, sheet, 1, keep, total));
            setDialog(null);
            flash(removed ? `${removed} duplicate row${removed === 1 ? '' : 's'} found and removed; ${keep.length} unique rows remain.` : 'No duplicate rows found.');
            focusGrid();
          }}
        />
      )}

      {dialog === 'pivot' && (
        <PivotDialog
          range={rangeText(tableAt(active) ? parseRange(tableAt(active)!.ref)! : selectionOrRegion())}
          onClose={shut}
          onCreate={(ref) => {
            const next = addPivot(wb, current.name, ref);
            commit(next);
            setSheet(next.sheets.length - 1);
            setPaneShut(false);
            select({ r: 0, c: 0 });
            setDialog(null);
            flash('PivotTable added: tick its fields on the right.');
            focusGrid();
          }}
        />
      )}
      {dialog === 'dates' && (
        <DateFormatDialog
          value={calc.value(sheet, active.r, active.c)}
          format={activeFormat}
          range={multi ? rangeText(range) : cellAddr(active.r, active.c)}
          onApply={(f) => (setFormat(f), shut())}
          onClose={shut}
        />
      )}
      {dialog === 'sort' && <SortDialog headers={sortHeaders()} first={active.c} onSort={sortLevels} onClose={shut} />}
      {dialog === 'split' && <TextColumnsDialog sample={Array.from({ length: Math.min(5, range.r2 - range.r1 + 1) }, (_, i) => shown(range.r1 + i, range.c1))} onSplit={textToColumns} onClose={shut} />}
      {dialog === 'special' && <PasteSpecialDialog onPaste={pasteSpecial} onClose={shut} />}
      {dialog === 'validation' && (
        <ValidationDialog
          range={rangeText(range)}
          current={ruleAt(active.r, active.c)}
          onSave={(v) => {
            const old = ruleAt(active.r, active.c);
            updateSheet((x) => ({ ...x, validation: [...(v ? [v] : []), ...(x.validation ?? []).filter((y) => y !== old && y.ref !== rangeText(range))] }));
            shut();
          }}
          onClose={shut}
        />
      )}
      {dialog === 'goal' && <GoalSeekDialog cell={cellAddr(active.r, active.c)} onSeek={goalSeek} onClose={shut} />}
      {dialog === 'note' && <NoteDialog cell={cellAddr(active.r, active.c)} note={activeNote} onSave={setNote} onClose={shut} />}
      {dialog === 'names' && <NamesDialog names={wb.names ?? {}} range={fixedRef()} onChange={(names) => commit({ ...wb, names })} onGo={(ref) => (shut(), goToRef(ref))} onClose={shut} />}

      {dialog === 'query' && (
        <PowerQueryEditor
          files={files}
          queries={wb.queries ?? []}
          onClose={() => {
            setDialog(null);
            focusGrid();
          }}
          onLoad={(queries) => {
            const problems = loadQueries(queries);
            setDialog(null);
            flash(problems.length ? `Loaded with problems: ${problems.join('; ')}` : `Loaded ${queries.length} ${queries.length === 1 ? 'query' : 'queries'} to ${queries.length === 1 ? 'a sheet' : 'sheets'}.`);
            focusGrid();
          }}
        />
      )}

      {dialog === 'table' && (
        <TableDialog
          title="Create table"
          range={rangeText(selectionOrRegion())}
          name={(() => {
            for (let i = 1; ; i++) if (!allTables.some((t) => t.name.toLowerCase() === `table${i}`)) return `Table${i}`;
          })()}
          taken={allTables.map((t) => t.name)}
          onSave={makeTable}
          onClose={() => {
            setDialog(null);
            focusGrid();
          }}
        />
      )}

      {dialog === 'slicer' && tableAt(active) && (
        <PickDialog
          title={`Insert slicer: ${tableAt(active)!.name}`}
          label="Filter the table by"
          options={(() => {
            const r = parseRange(tableAt(active)!.ref)!;
            return Array.from({ length: r.c2 - r.c1 + 1 }, (_, j) => toText(calc.value(sheet, r.r1, r.c1 + j))).filter(Boolean);
          })()}
          onPick={addSlicer}
          onClose={() => {
            setDialog(null);
            focusGrid();
          }}
        />
      )}

      {dialog === 'cf' && (
        <CondFormatDialog
          range={rangeText(range)}
          rules={current.conditional ?? []}
          onAdd={(f) => {
            updateSheet((x) => ({ ...x, conditional: [...(x.conditional ?? []), f] }));
            flash(`Rule added to ${f.ref}.`);
          }}
          onRemove={(i) => updateSheet((x) => ({ ...x, conditional: (x.conditional ?? []).filter((_, j) => j !== i) }))}
          onClose={() => {
            setDialog(null);
            focusGrid();
          }}
        />
      )}

      {filterMenu !== null && filterArea && current.filter && (
        <FilterMenu
          header={toText(calc.value(sheet, filterArea.r1, filterArea.c1 + filterMenu)) || colName(filterArea.c1 + filterMenu)}
          values={columnValues(calc, sheet, filterArea.r1 + 1, filterArea.r2, filterArea.c1 + filterMenu)}
          numeric={Array.from({ length: filterArea.r2 - filterArea.r1 }, (_, i) => calc.value(sheet, filterArea.r1 + 1 + i, filterArea.c1 + filterMenu)).some((v) => typeof v === 'number')}
          current={current.filter.criteria[String(filterMenu)]}
          onSort={(desc) => {
            sortArea(filterArea, filterArea.c1 + filterMenu, desc);
            setFilterMenu(null);
          }}
          onApply={(crit) => {
            const off = String(filterMenu);
            updateSheet((x) => {
              const criteria = { ...(x.filter?.criteria ?? {}) };
              if (crit) criteria[off] = crit;
              else delete criteria[off];
              return { ...x, filter: { ref: x.filter!.ref, criteria } };
            });
            setFilterMenu(null);
            focusGrid();
          }}
          onClose={() => setFilterMenu(null)}
        />
      )}

      {dialog === 'import' && <ImportDialog files={files} accept="CSV" onClose={() => setDialog(null)} onImport={importCsv} />}
    </div>
  );
};

const CHART_ICONS: Record<string, React.ReactNode> = {
  bar: <BarChartHorizontal className="w-3.5 h-3.5 text-[#c55a11]" />,
  line: <LineChart className="w-3.5 h-3.5 text-[#2b579a]" />,
  area: <AreaChart className="w-3.5 h-3.5 text-[#217346]" />,
  combo: <ChartNoAxesCombined className="w-3.5 h-3.5 text-[#c55a11]" />,
  scatter: <ScatterChart className="w-3.5 h-3.5 text-[#2b579a]" />,
  pie: <PieChart className="w-3.5 h-3.5 text-[#217346]" />,
};

// A cell's own look; its fill gives way to the selection and to conditional formatting
const cellLook = (st: CellStyle, fill: boolean): React.CSSProperties => ({
  ...(st.b && { fontWeight: 700 }),
  ...(st.i && { fontStyle: 'italic' }),
  ...((st.u || st.s) && { textDecoration: [st.u && 'underline', st.s && 'line-through'].filter(Boolean).join(' ') }),
  // Points, as Excel sizes type: 11 is the usual
  ...(st.size && { fontSize: `${(st.size / 11) * 13}px`, lineHeight: 1 }),
  ...(st.bt && { boxShadow: 'inset 0 1px 0 #404040' }),
  ...(st.bb && { borderBottomColor: '#404040' }),
  ...(st.br && { borderRightColor: '#404040' }),
  ...(st.bl && { boxShadow: st.bt ? 'inset 1px 1px 0 #404040' : 'inset 1px 0 0 #404040' }),
  ...(st.color && fill && { color: st.color }),
  ...(st.fill && fill && { background: st.fill }),
  ...(st.align && { textAlign: st.align }),
});

const RibbonGroup: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <div className="flex flex-col justify-between px-1.5 border-r border-[#e1dfdd] last:border-r-0 shrink-0">
    <div className="flex-1 flex items-center gap-1">{children}</div>
    <div className="text-[10.5px] text-[#605e5c] text-center">{label}</div>
  </div>
);

// ←.0 .00 and →.00 .0, as on Excel's buttons
const DecimalIcon: React.FC<{ more?: boolean }> = ({ more }) => (
  <span className="block text-[8.5px] leading-[9px] font-semibold tabular-nums text-left w-5">
    <span className="block"><span className="text-[#2b579a]">{more ? '←' : '→'}</span>{more ? '.0' : ''}</span>
    <span className="block text-right">{more ? '.00' : '.0'}</span>
  </span>
);

const Toggle: React.FC<{ on: boolean; title: string; onClick: () => void; children: React.ReactNode }> = ({ on, title, onClick, children }) => (
  <button onClick={onClick} title={title} aria-label={title} aria-pressed={on} className={`min-w-6 h-6 px-1 grid place-items-center rounded ${on ? 'bg-[#cfe8da]' : 'hover:bg-[#edebe9]'}`}>
    {children}
  </button>
);

// A colour picker that drops over the sheet (fixed, as the ribbon clips what hangs below it)
const Swatches: React.FC<{ label: string; none: string; colours: string[]; onPick: (colour: string | undefined) => void; children: React.ReactNode }> = ({ label, none, colours, onPick, children }) => {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const at = ref.current?.getBoundingClientRect();
  useEffect(() => {
    if (!open) return;
    const shut = (e: Event) => (e instanceof KeyboardEvent ? e.key === 'Escape' : !ref.current?.contains(e.target as Node)) && setOpen(false);
    document.addEventListener('pointerdown', shut);
    document.addEventListener('keydown', shut);
    return () => {
      document.removeEventListener('pointerdown', shut);
      document.removeEventListener('keydown', shut);
    };
  }, [open]);
  return (
    <div ref={ref}>
      <button onClick={() => setOpen(!open)} title={label} aria-label={label} aria-expanded={open} className="h-6 px-1 flex items-center gap-1 rounded hover:bg-[#edebe9]">
        <span className="grid justify-items-center">{children}</span>
        <span className="text-[8px]">▼</span>
      </button>
      {open && at && createPortal(
        <div onPointerDown={(e) => e.stopPropagation()} className="theme-light fixed z-[400] p-2 rounded-md bg-white shadow-xl ring-1 ring-black/10 text-xs text-slate-800" style={{ left: at.left, top: at.bottom + 4 }}>
          <button onClick={() => (onPick(undefined), setOpen(false))} className="w-full h-7 px-1.5 text-left rounded hover:bg-slate-100">{none}</button>
          <div className="mt-1 grid grid-cols-6 gap-1">
            {colours.filter(Boolean).map((c) => (
              <button key={c} onClick={() => (onPick(c), setOpen(false))} aria-label={`${label} ${c}`} className="w-5 h-5 border border-black/20 hover:ring-2 ring-[#217346]" style={{ background: c }} />
            ))}
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};

export const RibbonButton: React.FC<{ icon: React.ReactNode; label: string; title?: string; onClick: () => void; disabled?: boolean; big?: boolean }> = ({ icon, label, title, onClick, disabled, big }) => (
  <button
    onClick={onClick}
    disabled={disabled}
    title={title ?? label}
    className={`rounded text-[#242424] hover:bg-[#edebe9] disabled:opacity-40 disabled:hover:bg-transparent ${
      big ? 'h-[60px] min-w-[56px] max-w-[84px] px-1.5 flex flex-col items-center justify-start pt-1 gap-1 leading-[13px] text-center [&>svg]:w-6 [&>svg]:h-6 [&>svg]:shrink-0 [&>svg]:stroke-[1.6]' : 'flex items-center gap-1 px-1.5 h-[26px] whitespace-nowrap'
    }`}
  >
    {icon}
    {label && <span>{label}</span>}
  </button>
);

const NameBox: React.FC<{ address: string; names?: Record<string, string>; onGo: (p: Pos) => void; onName: (name: string) => void; onRef: (ref: string) => void }> = ({ address, names, onGo, onName, onRef }) => {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <input
      value={draft ?? address}
      aria-label="Name box"
      onFocus={(e) => {
        setDraft(address);
        e.target.select();
      }}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => setDraft(null)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          const typed = (draft ?? '').trim();
          const p = parseAddr(typed);
          const named = Object.entries(names ?? {}).find(([n]) => n.toLowerCase() === typed.toLowerCase());
          if (p) onGo(p);
          else if (named || typed.includes(':') || typed.includes('!')) onRef(named?.[1] ?? typed);
          else if (/^[A-Za-z_][\w.]*$/.test(typed)) onName(typed);
          setDraft(null);
          (e.target as HTMLInputElement).blur();
        }
      }}
      className="w-24 h-6 px-2 text-xs font-mono border border-slate-200 rounded focus:outline-none focus:border-emerald-500 select-text"
    />
  );
};

export const DialogShell: React.FC<{ title: string; wide?: boolean; onClose: () => void; children: React.ReactNode; footer: React.ReactNode }> = ({ title, wide, onClose, children, footer }) => (
  <div className="absolute inset-0 z-40 flex items-center justify-center bg-slate-900/20" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
    <div role="dialog" aria-label={title} className={`bg-white border border-slate-300 rounded-lg shadow-xl ${wide ? 'w-[460px]' : 'w-[380px]'} max-w-[92%] text-xs select-text`}>
      <div className="flex items-center justify-between px-4 py-2.5 border-b border-slate-200">
        <span className="font-semibold text-slate-900">{title}</span>
        <button onClick={onClose} className="text-slate-400 hover:text-slate-700" aria-label="Close">
          <X className="w-4 h-4" />
        </button>
      </div>
      <div className="p-4 space-y-3">{children}</div>
      <div className="flex justify-end gap-2 px-4 py-2.5 border-t border-slate-200 bg-slate-50 rounded-b-lg">{footer}</div>
    </div>
  </div>
);

const primaryBtn = 'px-3 py-1.5 rounded bg-emerald-700 hover:bg-emerald-800 text-white font-semibold disabled:opacity-50';
const secondaryBtn = 'px-3 py-1.5 rounded border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-semibold';
const fieldClass = 'w-full h-7 px-2 border border-slate-300 rounded focus:outline-none focus:border-emerald-500';

const DuplicatesDialog: React.FC<{ headers: { c: number; label: string }[]; onClose: () => void; onRemove: (cols: number[]) => void }> = ({ headers, onClose, onRemove }) => {
  const [cols, setCols] = useState<number[]>(headers.map((h) => h.c));
  return (
    <DialogShell
      title="Remove duplicates"
      onClose={onClose}
      footer={
        <>
          <button className={secondaryBtn} onClick={onClose}>
            Cancel
          </button>
          <button className={primaryBtn} disabled={!cols.length} onClick={() => onRemove(cols)}>
            OK
          </button>
        </>
      }
    >
      <p className="text-slate-600">Rows count as duplicates when they match in every column ticked. The first of each stays. Row 1 is treated as headers.</p>
      <div className="flex gap-3 text-[11px]">
        <button className="text-emerald-700 font-semibold" onClick={() => setCols(headers.map((h) => h.c))}>
          Select all
        </button>
        <button className="text-emerald-700 font-semibold" onClick={() => setCols([])}>
          Unselect all
        </button>
      </div>
      <div className="max-h-48 overflow-y-auto border border-slate-200 rounded p-2 space-y-1">
        {headers.map((h) => (
          <label key={h.c} className="flex items-center gap-2 text-slate-800">
            <input
              type="checkbox"
              className="accent-emerald-700"
              checked={cols.includes(h.c)}
              onChange={(e) => setCols((cs) => (e.target.checked ? [...cs, h.c].sort((a, b) => a - b) : cs.filter((c) => c !== h.c)))}
            />
            {h.label}
          </label>
        ))}
      </div>
    </DialogShell>
  );
};

// Picks a file to import, in the desktop's Open window
export const ImportDialog: React.FC<{ files: CaseFile[]; accept: string; onClose: () => void; onImport: (name: string, text: string) => void }> = ({ files, accept, onClose, onImport }) => (
  <OpenFileDialog
    title={`Import ${accept}`}
    kind="CSV and text files"
    action="Import"
    files={files.map((f) => ({ name: f.name, size: f.content.length }))}
    onClose={onClose}
    onPick={([name]) => onImport(name, files.find((f) => f.name === name)!.content)}
  />
);
