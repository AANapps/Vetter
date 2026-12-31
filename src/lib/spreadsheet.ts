import { CellValue, SheetError, compareValues, criterion, dateText, err, formatGeneral, isErr, matrixText, parseNumber, toBool, toNumber, toText } from './sheetValues';
import { formatKind } from './sheetFormat';
import type { CellFormat } from './sheetFormat';
import { Arg, MORE_FUNCTIONS, isMoreFunction, moreFunction, pullNumbers, xmatch } from './sheetFunctions';
import { dateNumber, dateSerial, dateSum, holdsDate, serialText, textFormat } from './sheetDates';

export { SheetError, dateText, formatGeneral, parseNumber, toText } from './sheetValues';
export type { CellValue } from './sheetValues';

/**
 * The spreadsheet behind spreadsheet tasks: a workbook of sheets whose cells hold what the candidate typed,
 * and a formula engine that works them out the way Excel does (references, ranges, Excel's functions, LET and LAMBDA,
 * relative references that move when copied). The functions that only need values are in sheetFunctions.ts. Tasks are marked by formulas run against the finished workbook.
 */

export { displayValue } from './sheetFormat';
export type { CellFormat } from './sheetFormat';

// An Excel Table (Format as Table): a named range whose first row is the headers. Formulas can use structured
// references (Orders[Qty], Orders[@Qty], [@Qty]) that follow the table as it grows
export interface SheetTable {
  name: string;
  ref: string;
  style?: 'blue' | 'green' | 'orange' | 'gray';
}

// AutoFilter on a range (its first row the headers): per column, the values kept or a condition
export interface FilterCriterion {
  values?: string[];
  op?: '>' | '<' | '>=' | '<=' | '=' | '<>' | 'contains' | 'top' | 'bottom' | 'blank' | 'nonblank';
  value?: string;
}
export interface SheetFilter {
  ref: string;
  // Keyed by the column's offset in the range (0 = its first column)
  criteria: Record<string, FilterCriterion>;
}

// Conditional formatting: a rule on a range and the colour cells that meet it are shown in
export type CondRule = 'greater' | 'less' | 'between' | 'equal' | 'contains' | 'duplicate' | 'unique' | 'top' | 'bottom' | 'above' | 'below' | 'blank' | 'scale';
export interface CondFormat {
  ref: string;
  rule: CondRule;
  value?: string;
  value2?: string;
  style: 'red' | 'green' | 'yellow' | 'bold';
}

// A chart over a range: its first column the categories, the other columns the series, headers in its first row
export interface SheetChart {
  id: string;
  kind: SheetChartKind;
  ref: string;
  title: string;
  xTitle?: string;
  yTitle?: string;
  // The numbers written on the chart, and a straight trend line through each series
  labels?: boolean;
  trend?: boolean;
  // Where it was dragged to on the sheet, and its width, in pixels; beside the data until it's moved
  at?: { x: number; y: number };
  w?: number;
}
export type SheetChartKind = 'column' | 'stacked' | 'bar' | 'line' | 'area' | 'combo' | 'scatter' | 'pie' | 'doughnut';
// The plain chart each kind is a version of, which is what a check asks for
const CHART_FAMILY: Partial<Record<SheetChartKind, string>> = { stacked: 'column', combo: 'column', area: 'line', doughnut: 'pie' };

// A PivotTable, on a sheet of its own from A1: where its data is and the fields in each area (src/lib/pivot.ts)
export type PivotHow = 'Sum' | 'Count' | 'Average' | 'Max' | 'Min' | 'Distinct count';
export interface SheetPivot {
  source: string;
  ref: string;
  rows: string[];
  cols: string[];
  values: { field: string; how: PivotHow; show?: 'total' | 'column' | 'row' }[];
  filters?: { field: string; values: string[] }[];
  // By the first value; by label when unset
  sort?: 'desc' | 'asc';
  // The cells it last wrote
  size?: { rows: number; cols: number };
}

// What a cell may hold (Data validation): one of a list, or a number or date between two
export interface SheetValidation {
  ref: string;
  kind: 'list' | 'number' | 'date';
  list?: string[];
  min?: string;
  max?: string;
}

// A slicer: buttons for one column of a table; the values picked filter the table (none picked shows all)
export interface SheetSlicer {
  id: string;
  table: string;
  column: string;
  selected: string[];
}

// How a cell looks, as set from the ribbon: never read by a check, only shown
export interface CellStyle {
  b?: boolean;
  i?: boolean;
  u?: boolean;
  fill?: string;
  color?: string;
  align?: 'left' | 'center' | 'right';
  s?: boolean;
  size?: number;
  // Borders: top, bottom, left, right
  bt?: boolean;
  bb?: boolean;
  bl?: boolean;
  br?: boolean;
}

export interface Sheet {
  name: string;
  // What was typed in each cell, by address ("B2"): a value, or a formula starting with "="
  cells: Record<string, string>;
  formats?: Record<string, CellFormat>;
  styles?: Record<string, CellStyle>;
  tables?: SheetTable[];
  filter?: SheetFilter;
  conditional?: CondFormat[];
  charts?: SheetChart[];
  slicers?: SheetSlicer[];
  pivot?: SheetPivot;
  validation?: SheetValidation[];
  // Notes on cells, by address
  notes?: Record<string, string>;
  // Rows and columns hidden by hand (counted from 0)
  hiddenRows?: number[];
  hiddenCols?: number[];
}

// A Power Query query: where its data comes from (files on the desktop, appended), the steps applied in order, and
// the sheet it loads to. Refresh runs it again on the files as they are now
export type QueryStep =
  | { kind: 'promote' }
  | { kind: 'remove-columns'; columns: string[] }
  | { kind: 'keep-columns'; columns: string[] }
  | { kind: 'rename'; column: string; to: string }
  | { kind: 'trim'; columns: string[] }
  | { kind: 'clean-case'; columns: string[]; mode: 'proper' | 'upper' | 'lower' }
  | { kind: 'replace'; column: string; find: string; with: string }
  | { kind: 'type'; column: string; to: 'number' | 'text' | 'date' }
  | { kind: 'remove-blank-rows' }
  | { kind: 'remove-duplicates'; columns: string[] }
  | { kind: 'filter'; column: string; op: '=' | '<>' | '>' | '<' | 'contains' | 'nonblank'; value: string }
  | { kind: 'split'; column: string; by: string; into: string[] }
  | { kind: 'merge'; query: string; on: string; otherOn: string; columns: string[] };
export interface Query {
  name: string;
  sources: string[];
  steps: QueryStep[];
  loadTo?: string;
}

export interface Workbook {
  sheets: Sheet[];
  queries?: Query[];
  // Named ranges: a name and what it refers to, e.g. Targets → targets!$A$2:$B$9
  names?: Record<string, string>;
}

// ---------- Addresses ----------

export const colName = (c: number) => {
  let s = '';
  for (let n = c + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
};
export const colIndex = (letters: string) => [...letters.toUpperCase()].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1;
export const cellAddr = (r: number, c: number) => `${colName(c)}${r + 1}`;
export function parseAddr(a: string): { r: number; c: number } | null {
  const m = /^\$?([A-Z]{1,3})\$?(\d+)$/i.exec(a.trim());
  return m ? { r: Number(m[2]) - 1, c: colIndex(m[1]) } : null;
}

// How far a sheet's typed cells reach: rows and columns used, counted from A1
export function usedSize(sheet: Sheet): { rows: number; cols: number } {
  let rows = 0;
  let cols = 0;
  for (const [a, raw] of Object.entries(sheet.cells)) {
    if (raw === '') continue;
    const p = parseAddr(a);
    if (!p) continue;
    rows = Math.max(rows, p.r + 1);
    cols = Math.max(cols, p.c + 1);
  }
  return { rows, cols };
}

export function sheetFromRows(name: string, rows: (string | number | null)[][]): Sheet {
  const cells: Record<string, string> = {};
  rows.forEach((row, r) =>
    row.forEach((v, c) => {
      if (v !== null && v !== '') cells[cellAddr(r, c)] = String(v);
    })
  );
  return { name, cells };
}

// The starting workbook of a spreadsheet task, kept as its starter code
export const workbookStarter = (sheets: { name: string; rows: (string | number | null)[][] }[]) =>
  JSON.stringify({ sheets: sheets.map((s) => sheetFromRows(s.name, s.rows)) });

// The same, with each sheet's header row in bold on a light fill, as a colleague's workbook usually arrives. A header
// row is a first row of two or more labels
export const formattedStarter = (sheets: { name: string; rows: (string | number | null)[][]; formats?: Record<string, CellFormat> }[]) =>
  JSON.stringify({
    sheets: sheets.map((s) => {
      const head = s.rows[0] ?? [];
      const labels = head.flatMap((v, c) => (typeof v === 'string' && v ? [c] : []));
      const styles = labels.length > 1 ? Object.fromEntries(labels.map((c) => [cellAddr(0, c), { b: true, fill: '#e2efda' } as CellStyle])) : undefined;
      return { ...sheetFromRows(s.name, s.rows), ...(styles && { styles }), ...(s.formats && { formats: s.formats }) };
    }),
  });

export function parseWorkbook(json: string): Workbook {
  try {
    const wb = JSON.parse(json) as Workbook;
    if (Array.isArray(wb?.sheets) && wb.sheets.length) return wb;
  } catch {
    /* falls through to an empty workbook */
  }
  return { sheets: [{ name: 'Sheet1', cells: {} }] };
}

// ---------- Typed values ----------

// What a typed entry (not a formula) is worth
function literal(raw: string): CellValue {
  if (raw === '') return null;
  if (raw.startsWith("'")) return raw.slice(1);
  const n = parseNumber(raw);
  if (n !== null) return n;
  const upper = raw.trim().toUpperCase();
  if (upper === 'TRUE') return true;
  if (upper === 'FALSE') return false;
  return raw;
}

// ---------- Tokens ----------

interface RefPart {
  c: number;
  r: number | null; // null for a whole column (A:A)
  absC: boolean;
  absR: boolean;
}
interface RefToken {
  sheet?: string; // as written, without quotes
  a: RefPart;
  b?: RefPart;
  // A2#: the whole range a dynamic array formula in A2 spills into
  spill?: boolean;
  // Jan:Mar!B2, the same cells on every sheet from one to the other
  sheetTo?: string;
  // 2:5, whole rows
  rows?: boolean;
}

// A structured reference to an Excel Table: Orders[Qty], Orders[@Qty], Orders[#All], [@Qty] inside the table
interface TableRef {
  table?: string;
  part: 'data' | 'all' | 'headers' | 'this';
  c1?: string;
  c2?: string;
}

type Token =
  | { t: 'num'; v: number; pos: number; end: number }
  | { t: 'str'; v: string; pos: number; end: number }
  | { t: 'bool'; v: boolean; pos: number; end: number }
  | { t: 'err'; v: string; pos: number; end: number }
  | { t: 'ref'; v: RefToken; pos: number; end: number }
  | { t: 'func'; v: string; pos: number; end: number }
  | { t: 'op'; v: string; pos: number; end: number }
  | { t: 'name'; v: string; pos: number; end: number }
  | { t: 'sref'; v: TableRef; pos: number; end: number };

const SHEET_PREFIX = /(?:'((?:[^']|'')+)'|([A-Za-z_][\w.]*(?::[A-Za-z_][\w.]*)?))!/y;
const ROW_PART = /(\$?)(\d+):(\$?)(\d+)(?![\w.])/y;
const LAST_COL = 16383;
const CELL_PART = /(\$?)([A-Za-z]{1,3})(\$?)(\d+)/y;
const COL_PART = /(\$?)([A-Za-z]{1,3})(?![\w(])/y;

function matchAt(re: RegExp, s: string, i: number) {
  re.lastIndex = i;
  return re.exec(s);
}

function refAt(s: string, i: number): { v: RefToken; end: number } | null {
  let j = i;
  let sheet: string | undefined;
  let to: { sheetTo?: string } = {};
  const pre = matchAt(SHEET_PREFIX, s, j);
  if (pre) {
    sheet = pre[1] !== undefined ? pre[1].replace(/''/g, "'") : pre[2];
    j = SHEET_PREFIX.lastIndex;
    // A sheet's name can't hold a colon, so one means every sheet from the first to the second
    const colon = sheet.indexOf(':');
    if (colon > 0) {
      to = { sheetTo: sheet.slice(colon + 1) };
      sheet = sheet.slice(0, colon);
    }
  }
  const rows = matchAt(ROW_PART, s, j);
  if (rows) {
    const part = (abs: string, n: string, c: number): RefPart => ({ c, r: Number(n) - 1, absC: true, absR: !!abs });
    return { v: { sheet, ...to, a: part(rows[1], rows[2], 0), b: part(rows[3], rows[4], LAST_COL), rows: true }, end: ROW_PART.lastIndex };
  }
  const cell = matchAt(CELL_PART, s, j);
  if (cell && !/[\w(]/.test(s[CELL_PART.lastIndex] ?? '')) {
    const a: RefPart = { c: colIndex(cell[2]), r: Number(cell[4]) - 1, absC: !!cell[1], absR: !!cell[3] };
    let end = CELL_PART.lastIndex;
    if (s[end] === ':') {
      const second = matchAt(CELL_PART, s, end + 1);
      if (second && !/[\w(]/.test(s[CELL_PART.lastIndex] ?? '')) {
        const b: RefPart = { c: colIndex(second[2]), r: Number(second[4]) - 1, absC: !!second[1], absR: !!second[3] };
        return { v: { sheet, ...to, a, b }, end: CELL_PART.lastIndex };
      }
    }
    if (s[end] === '#') return { v: { sheet, ...to, a, spill: true }, end: end + 1 };
    return { v: { sheet, ...to, a }, end };
  }
  // A whole column, which only counts as a range: A:A, $B:$D
  const col = matchAt(COL_PART, s, j);
  if (col && s[COL_PART.lastIndex] === ':') {
    const second = matchAt(COL_PART, s, COL_PART.lastIndex + 1);
    if (second) {
      return {
        v: { sheet, ...to, a: { c: colIndex(col[2]), r: null, absC: !!col[1], absR: false }, b: { c: colIndex(second[2]), r: null, absC: !!second[1], absR: false } },
        end: COL_PART.lastIndex,
      };
    }
  }
  return null;
}

// Orders[Qty], Orders[@Qty], Orders[@[Unit Price]], Orders[[#All],[Qty]], Orders[[Qty]:[Price]], Orders[#All], Orders[],
// and [@Qty] inside a table
function tableRefAt(s: string, i: number): { v: TableRef; end: number } | null {
  const name = matchAt(/([A-Za-z_][\w.]*)?\[/y, s, i);
  if (!name) return null;
  let depth = 0;
  let j = i + (name[1]?.length ?? 0);
  const start = j;
  for (; j < s.length; j++) {
    if (s[j] === '[') depth++;
    else if (s[j] === ']' && --depth === 0) break;
  }
  if (depth !== 0) return null;
  const inner = s.slice(start + 1, j).trim();
  const v: TableRef = { ...(name[1] && { table: name[1] }), part: 'data' };
  const items = inner.startsWith('[') ? [...inner.matchAll(/\[([^\]]*)\]/g)].map((m) => m[1].trim()) : inner.startsWith('@') ? ['@', inner.slice(1).replace(/^\[|\]$/g, '').trim()] : inner ? [inner] : [];
  const cols: string[] = [];
  for (const it of items) {
    const low = it.toLowerCase();
    if (low === '#all') v.part = 'all';
    else if (low === '#headers') v.part = 'headers';
    else if (low === '#data') v.part = 'data';
    else if (low === '#this row' || low === '@') v.part = 'this';
    else if (it.startsWith('@')) {
      v.part = 'this';
      if (it.slice(1).trim()) cols.push(it.slice(1).trim());
    } else if (it) cols.push(it);
  }
  // [[Qty]:[Price]] is written as two items with a colon between them
  if (cols.length) v.c1 = cols[0];
  if (cols.length > 1) v.c2 = cols[cols.length - 1];
  return { v, end: j + 1 };
}

const OPERATORS = ['<=', '>=', '<>', '+', '-', '*', '/', '^', '&', '=', '<', '>', '(', ')', ',', '%', ':', '{', '}', ';', '@'];

export function tokenize(formula: string): Token[] {
  const s = formula;
  const tokens: Token[] = [];
  let i = 0;
  while (i < s.length) {
    const ch = s[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (ch === '"') {
      let j = i + 1;
      let v = '';
      while (j < s.length) {
        if (s[j] === '"') {
          if (s[j + 1] === '"') {
            v += '"';
            j += 2;
            continue;
          }
          break;
        }
        v += s[j++];
      }
      tokens.push({ t: 'str', v, pos: i, end: j + 1 });
      i = j + 1;
      continue;
    }
    // Whole rows, 2:5 (a number otherwise)
    if (/[\d$]/.test(ch) && matchAt(ROW_PART, s, i)) {
      const ref = refAt(s, i)!;
      tokens.push({ t: 'ref', v: ref.v, pos: i, end: ref.end });
      i = ref.end;
      continue;
    }
    const num = matchAt(/(\d+\.?\d*|\.\d+)(e[-+]?\d+)?/iy, s, i);
    if (num && !/[A-Za-z]/.test(s[i + num[0].length] ?? '')) {
      tokens.push({ t: 'num', v: Number(num[0]), pos: i, end: i + num[0].length });
      i += num[0].length;
      continue;
    }
    if (ch === '#') {
      const e = matchAt(/#(DIV\/0!|VALUE!|REF!|NAME\?|N\/A|NUM!|NULL!|SPILL!|CALC!)/y, s, i);
      if (e) {
        tokens.push({ t: 'err', v: e[0], pos: i, end: i + e[0].length });
        i += e[0].length;
        continue;
      }
    }
    const sref = tableRefAt(s, i);
    if (sref) {
      tokens.push({ t: 'sref', v: sref.v, pos: i, end: sref.end });
      i = sref.end;
      continue;
    }
    if (/[A-Za-z_'$]/.test(ch)) {
      const fn = matchAt(/([A-Za-z_][\w.]*)\s*\(/y, s, i);
      if (fn) {
        // Files from Excel mark newer functions as _xlfn.XLOOKUP
        tokens.push({ t: 'func', v: fn[1].toUpperCase().replace(/^(_XLFN\.|_XLWS\.|_XLPM\.)+/, ''), pos: i, end: i + fn[1].length });
        i += fn[1].length;
        continue;
      }
      const ref = refAt(s, i);
      if (ref) {
        tokens.push({ t: 'ref', v: ref.v, pos: i, end: ref.end });
        i = ref.end;
        continue;
      }
      const word = matchAt(/[A-Za-z_][\w.]*/y, s, i);
      if (word) {
        const upper = word[0].toUpperCase();
        if (upper === 'TRUE' || upper === 'FALSE') tokens.push({ t: 'bool', v: upper === 'TRUE', pos: i, end: i + word[0].length });
        else tokens.push({ t: 'name', v: word[0], pos: i, end: i + word[0].length });
        i += word[0].length;
        continue;
      }
    }
    const op = OPERATORS.find((o) => s.startsWith(o, i));
    if (!op) throw new Error(`Unexpected "${ch}"`);
    tokens.push({ t: 'op', v: op, pos: i, end: i + op.length });
    i += op.length;
  }
  return tokens;
}

// ---------- Parsing ----------

type Node =
  | { k: 'num'; v: number }
  | { k: 'str'; v: string }
  | { k: 'bool'; v: boolean }
  | { k: 'err'; v: string }
  | { k: 'ref'; v: RefToken }
  | { k: 'sref'; v: TableRef }
  // A value already worked out (one cell of a range a function is applied across)
  | { k: 'val'; v: Evaluated; empty?: boolean }
  // A name given by LET or LAMBDA, or a function named without its brackets, as in BYROW(A1:C3,SUM)
  | { k: 'name'; v: string }
  | { k: 'fn'; name: string; args: Node[] }
  // LAMBDA(x,x+1)(2)
  | { k: 'apply'; fn: Node; args: Node[] }
  // {1,2;3,4}
  | { k: 'array'; rows: Node[][] }
  // INDEX(…):INDEX(…)
  | { k: 'span'; a: Node; b: Node }
  | { k: 'neg'; a: Node }
  | { k: 'pct'; a: Node }
  | { k: 'bin'; op: string; a: Node; b: Node };

function parseFormula(body: string): Node {
  const tokens = tokenize(body);
  let p = 0;
  const peek = () => tokens[p];
  const isOp = (v: string) => peek()?.t === 'op' && peek()!.v === v;
  const expectOp = (v: string) => {
    if (!isOp(v)) throw new Error(`Expected "${v}"`);
    p++;
  };

  const binary = (ops: string[], next: () => Node) => (): Node => {
    let left = next();
    while (peek()?.t === 'op' && ops.includes(peek()!.v as string)) {
      const op = tokens[p++].v as string;
      left = { k: 'bin', op, a: left, b: next() };
    }
    return left;
  };

  // The arguments in brackets after a function
  const list = (): Node[] => {
    expectOp('(');
    const args: Node[] = [];
    if (!isOp(')')) {
      for (;;) {
        // An empty argument, as in IF(A1,,1), counts as blank
        args.push(isOp(',') || isOp(')') ? { k: 'val', v: null, empty: true } : comparison());
        if (isOp(',')) {
          p++;
          continue;
        }
        break;
      }
    }
    expectOp(')');
    return args;
  };

  const primary = (): Node => {
    const tok = tokens[p++];
    if (!tok) throw new Error('The formula ends too soon');
    switch (tok.t) {
      case 'num':
        return { k: 'num', v: tok.v };
      case 'str':
        return { k: 'str', v: tok.v };
      case 'bool':
        return { k: 'bool', v: tok.v };
      case 'err':
        return { k: 'err', v: tok.v };
      case 'ref':
        return { k: 'ref', v: tok.v };
      case 'sref':
        return { k: 'sref', v: tok.v };
      case 'name':
        return { k: 'name', v: tok.v.toUpperCase() };
      case 'func':
        return { k: 'fn', name: tok.v, args: list() };
      case 'op':
        if (tok.v === '(') {
          const inner = comparison();
          expectOp(')');
          return inner;
        }
        if (tok.v === '-') return { k: 'neg', a: unary() };
        if (tok.v === '+' || tok.v === '@') return unary();
        if (tok.v === '{') {
          const rows: Node[][] = [[]];
          for (;;) {
            rows[rows.length - 1].push(unary());
            const next = tokens[p++];
            if (next?.t !== 'op') break;
            if (next.v === ';') rows.push([]);
            else if (next.v === '}') return { k: 'array', rows };
            else if (next.v !== ',') break;
          }
          throw new Error('A list in {} is not finished');
        }
    }
    throw new Error(`Unexpected "${tok.t === 'op' ? tok.v : 'value'}"`);
  };
  const postfix = (): Node => {
    let n = primary();
    for (;;) {
      if (isOp('%')) {
        p++;
        n = { k: 'pct', a: n };
      } else if (isOp(':')) {
        p++;
        n = { k: 'span', a: n, b: primary() };
      } else if (isOp('(') && (n.k === 'fn' || n.k === 'apply')) n = { k: 'apply', fn: n, args: list() };
      else break;
    }
    return n;
  };
  const unary = (): Node => postfix();
  const power = binary(['^'], unary);
  const product = binary(['*', '/'], power);
  const sum = binary(['+', '-'], product);
  const concat = binary(['&'], sum);
  const comparison = binary(['=', '<>', '<', '>', '<=', '>='], concat);

  const tree = comparison();
  if (p < tokens.length) throw new Error('Something after the end of the formula');
  return tree;
}

// ---------- Rewriting references ----------

const quoteSheet = (name: string) => (/^[A-Za-z_][\w.]*$/.test(name) ? name : `'${name.replace(/'/g, "''")}'`);

function writePart(part: RefPart) {
  return `${part.absC ? '$' : ''}${colName(part.c)}${part.r === null ? '' : `${part.absR ? '$' : ''}${part.r + 1}`}`;
}
function writeRef(ref: RefToken) {
  const plain = (n: string) => quoteSheet(n) === n;
  const sheet = ref.sheet === undefined ? '' : ref.sheetTo === undefined ? `${quoteSheet(ref.sheet)}!` : plain(ref.sheet) && plain(ref.sheetTo) ? `${ref.sheet}:${ref.sheetTo}!` : `'${`${ref.sheet}:${ref.sheetTo}`.replace(/'/g, "''")}'!`;
  if (ref.rows && ref.b) return `${sheet}${ref.a.absR ? '$' : ''}${ref.a.r! + 1}:${ref.b.absR ? '$' : ''}${ref.b.r! + 1}`;
  return `${sheet}${writePart(ref.a)}${ref.b ? `:${writePart(ref.b)}` : ''}${ref.spill ? '#' : ''}`;
}

// Rewrites every reference in a formula; returning null for one makes it #REF!. Plain values pass through.
export function rewriteRefs(raw: string, fn: (ref: RefToken) => RefToken | null): string {
  if (!raw.startsWith('=')) return raw;
  let tokens: Token[];
  try {
    tokens = tokenize(raw.slice(1));
  } catch {
    return raw;
  }
  let out = '';
  let last = 0;
  const body = raw.slice(1);
  for (const tok of tokens) {
    if (tok.t !== 'ref') continue;
    const next = fn(tok.v);
    out += body.slice(last, tok.pos) + (next ? writeRef(next) : '#REF!');
    last = tok.end;
  }
  return `=${out}${body.slice(last)}`;
}

// A formula as it reads after copying it dr rows down and dc columns across: relative references move
export function shiftFormula(raw: string, dr: number, dc: number): string {
  const move = (part: RefPart): RefPart | null => {
    const c = part.absC ? part.c : part.c + dc;
    const r = part.r === null || part.absR ? part.r : part.r + dr;
    if (c < 0 || (r !== null && r < 0)) return null;
    return { ...part, c, r };
  };
  return rewriteRefs(raw, (ref) => {
    const a = move(ref.a);
    const b = ref.b ? move(ref.b) : undefined;
    if (!a || b === null) return null;
    return { ...ref, a, b };
  });
}

// ---------- Evaluating ----------

class Range {
  constructor(public sheet: number, public r1: number, public c1: number, public r2: number, public c2: number) {}
  get rows() {
    return this.r2 - this.r1 + 1;
  }
  get cols() {
    return this.c2 - this.c1 + 1;
  }
}

// A dynamic array's result (FILTER, UNIQUE, SORT, a calculation over ranges): it spills into the cells below and right
class Arr {
  constructor(public v: CellValue[][]) {}
  get rows() {
    return this.v.length;
  }
  get cols() {
    return this.v[0]?.length ?? 0;
  }
}

// A LAMBDA, or a function handed to another by name
class Lambda {
  constructor(public run: (args: Evaluated[]) => Evaluated) {}
}

type Evaluated = CellValue | Range | Arr | Lambda;

// The names in reach while a LET or LAMBDA is worked out
interface Scope {
  names: Map<string, Evaluated>;
  up: Scope | null;
}
// What a LAMBDA's parameter holds when it wasn't given
const OMITTED = new Arr([[null]]);

// A range written as A1:F41 (or one cell), on no sheet in particular
export function parseRange(ref: string): { r1: number; c1: number; r2: number; c2: number } | null {
  const [a, b = a] = ref.replace(/^.*!/, '').split(':');
  const p = parseAddr(a ?? '');
  const q = parseAddr(b ?? '');
  if (!p || !q) return null;
  return { r1: Math.min(p.r, q.r), c1: Math.min(p.c, q.c), r2: Math.max(p.r, q.r), c2: Math.max(p.c, q.c) };
}
export const rangeText = (r: { r1: number; c1: number; r2: number; c2: number }) => `${cellAddr(r.r1, r.c1)}:${cellAddr(r.r2, r.c2)}`;

function round(n: number, digits: number, mode: 'half' | 'up' | 'down') {
  const f = 10 ** digits;
  const x = Math.abs(n) * f;
  const r = mode === 'half' ? Math.round(Number(x.toPrecision(15))) : mode === 'up' ? Math.ceil(Number(x.toPrecision(15))) : Math.floor(Number(x.toPrecision(15)));
  return (Math.sign(n) * r) / f;
}


export class Calc {
  private cache = new Map<string, CellValue>();
  private visiting = new Set<string>();
  private parsed = new Map<string, Node | SheetError>();
  private sizes: { rows: number; cols: number }[];
  // The cell being worked out (for [@Column] references), and dynamic arrays' spilled cells and sizes
  private scope: Scope | null = null;
  // Arguments workbookCall worked out already, for call to carry on with
  private reuse: Node[] | null = null;
  private here: { sheet: number; r: number; c: number } | null = null;
  private spilled = new Map<string, CellValue>();
  private spillSize = new Map<string, { rows: number; cols: number }>();
  private spillState: 'none' | 'running' | 'done' = 'none';

  constructor(private wb: Workbook) {
    this.sizes = wb.sheets.map(usedSize);
  }

  // Every formula worked out once so each dynamic array's spill is known, then again with the spills in place
  private ensureSpills() {
    if (this.spillState !== 'none') return;
    this.spillState = 'running';
    for (let pass = 0; pass < 2; pass++) {
      if (pass) this.cache.clear();
      this.wb.sheets.forEach((sh, i) => {
        for (const [a, raw] of Object.entries(sh.cells)) {
          if (!raw.startsWith('=')) continue;
          const p = parseAddr(a);
          if (p) this.value(i, p.r, p.c);
        }
      });
    }
    this.spillState = 'done';
  }

  // The size of the array a cell's formula spills (1 × 1 when it doesn't)
  spillOf(sheet: number, r: number, c: number): { rows: number; cols: number } | null {
    this.ensureSpills();
    return this.spillSize.get(`${sheet}:${r}:${c}`) ?? null;
  }
  // Whether a cell shows part of another cell's spilled array
  isSpilled(sheet: number, r: number, c: number): boolean {
    this.ensureSpills();
    return this.spilled.has(`${sheet}:${r}:${c}`);
  }

  sheetIndex(name: string | undefined, current: number): number {
    if (name === undefined) return current;
    return this.wb.sheets.findIndex((s) => s.name.toLowerCase() === name.toLowerCase());
  }

  raw(sheet: number, r: number, c: number): string {
    return this.wb.sheets[sheet]?.cells[cellAddr(r, c)] ?? '';
  }

  value(sheet: number, r: number, c: number): CellValue {
    const key = `${sheet}:${r}:${c}`;
    if (this.cache.has(key)) return this.cache.get(key)!;
    const raw = this.raw(sheet, r, c);
    if (raw === '') {
      this.ensureSpills();
      const v = this.spilled.get(key) ?? null;
      if (this.spillState === 'done') this.cache.set(key, v);
      return v;
    }
    if (!raw.startsWith('=') || raw.length === 1) {
      const v = literal(raw);
      this.cache.set(key, v);
      return v;
    }
    if (this.visiting.has(key)) return err('#CIRC!');
    this.visiting.add(key);
    const before = this.here;
    const scope = this.scope;
    this.here = { sheet, r, c };
    this.scope = null;
    const res = this.evalFormula(raw, sheet);
    this.here = before;
    this.scope = scope;
    const v = this.isMulti(res) ? this.spill(sheet, r, c, this.mat(res)) : this.single(res);
    this.visiting.delete(key);
    this.cache.set(key, v);
    return v;
  }

  // A dynamic array spills from its cell into those below and right, unless one of them already holds something
  private spill(sheet: number, r: number, c: number, m: CellValue[][]): CellValue {
    const key = `${sheet}:${r}:${c}`;
    for (let i = 0; i < m.length; i++)
      for (let j = 0; j < m[i].length; j++) {
        if ((i || j) && this.raw(sheet, r + i, c + j) !== '') {
          this.spillSize.delete(key);
          return err('#SPILL!');
        }
      }
    for (let i = 0; i < m.length; i++) for (let j = 0; j < m[i].length; j++) if (i || j) this.spilled.set(`${sheet}:${r + i}:${c + j}`, m[i][j]);
    this.spillSize.set(key, { rows: m.length, cols: m[0]?.length ?? 1 });
    return m[0]?.[0] ?? null;
  }

  private isMulti(v: Evaluated): v is Range | Arr {
    return (v instanceof Range || v instanceof Arr) && (v.rows !== 1 || v.cols !== 1);
  }

  // Any value as a grid: a range's cells, an array, or one value
  private mat(v: Evaluated): CellValue[][] {
    if (v instanceof Range) return this.grid(v);
    if (v instanceof Arr) return v.v;
    return [[v instanceof Lambda ? err('#CALC!') : v]];
  }

  // Works out a formula ("=...") as if it sat on the given sheet
  evalFormula(raw: string, sheet: number): Evaluated {
    let node = this.parsed.get(raw);
    if (!node) {
      try {
        node = parseFormula(raw.slice(1));
      } catch {
        node = err('#ERROR!');
      }
      this.parsed.set(raw, node);
    }
    if (isErr(node)) return node;
    return this.eval(node, sheet);
  }

  // A formula's single value, as a cell holding it would show
  result(raw: string, sheet: number): CellValue {
    return this.single(this.evalFormula(raw, sheet));
  }

  // A range used where one value is wanted: its only cell, otherwise #VALUE!
  private single(v: Evaluated): CellValue {
    if (v instanceof Lambda) return err('#CALC!');
    if (v instanceof Arr) return v.rows === 1 && v.cols === 1 ? v.v[0][0] : err('#VALUE!');
    if (!(v instanceof Range)) return v;
    if (v.rows === 1 && v.cols === 1) return this.value(v.sheet, v.r1, v.c1);
    return err('#VALUE!');
  }

  // The same cells on several sheets, one under another: Jan:Mar!B2:B20
  private across(ref: RefToken): Arr | SheetError {
    const [i, j] = [this.sheetIndex(ref.sheet, 0), this.sheetIndex(ref.sheetTo, 0)];
    if (i < 0 || j < 0) return err('#REF!');
    const out: CellValue[][] = [];
    for (let k = Math.min(i, j); k <= Math.max(i, j); k++) {
      const r = this.range({ ...ref, sheet: this.wb.sheets[k].name, sheetTo: undefined }, k);
      if (isErr(r)) return r;
      out.push(...this.grid(r));
    }
    return new Arr(out);
  }

  private range(ref: RefToken, current: number): Range | SheetError {
    if (ref.sheetTo !== undefined) return err('#VALUE!');
    const sheet = this.sheetIndex(ref.sheet, current);
    if (sheet < 0) return err('#REF!');
    if (ref.spill && ref.a.r !== null) {
      this.value(sheet, ref.a.r, ref.a.c);
      const size = this.spillSize.get(`${sheet}:${ref.a.r}:${ref.a.c}`) ?? { rows: 1, cols: 1 };
      return new Range(sheet, ref.a.r, ref.a.c, ref.a.r + size.rows - 1, ref.a.c + size.cols - 1);
    }
    const b = ref.b ?? ref.a;
    // Whole columns stop at the last row in use
    const lastRow = Math.max(this.sizes[sheet].rows - 1, 0);
    const r1 = ref.a.r ?? 0;
    const r2 = b.r ?? lastRow;
    // Whole rows stop at the last column in use
    if (ref.rows) return new Range(sheet, Math.min(r1, r2), 0, Math.max(r1, r2), Math.max(this.sizes[sheet].cols - 1, 0));
    return new Range(sheet, Math.min(r1, r2), Math.min(ref.a.c, b.c), Math.max(r1, r2), Math.max(ref.a.c, b.c));
  }

  // ---------- Filters, slicers, conditional formatting and charts, as shown and as marked ----------

  private hiddenCache = new Map<number, Set<number>>();
  // The rows a sheet's filter and slicers hide
  hiddenRows(sheet: number): Set<number> {
    const cached = this.hiddenCache.get(sheet);
    if (cached) return cached;
    const hidden = new Set<number>();
    const sh = this.wb.sheets[sheet];
    const shownText = (v: CellValue) => (v === null ? '' : toText(v));
    const f = sh?.filter;
    const area = f ? parseRange(f.ref) : null;
    if (f && area) {
      for (const [off, crit] of Object.entries(f.criteria)) {
        const c = area.c1 + Number(off);
        const col: CellValue[] = [];
        for (let r = area.r1 + 1; r <= area.r2; r++) col.push(this.value(sheet, r, c));
        const nums = col.filter((v): v is number => typeof v === 'number').sort((x, y) => x - y);
        const n = Number(crit.value ?? 10);
        const cut = crit.op === 'top' ? nums[Math.max(nums.length - n, 0)] : crit.op === 'bottom' ? nums[Math.min(n, nums.length) - 1] : undefined;
        col.forEach((v, i) => {
          const r = area.r1 + 1 + i;
          let keep = true;
          if (crit.values) keep = crit.values.some((x) => x.toLowerCase() === shownText(v).toLowerCase());
          else if (crit.op === 'blank') keep = v === null || v === '';
          else if (crit.op === 'nonblank') keep = !(v === null || v === '');
          else if (crit.op === 'contains') keep = shownText(v).toLowerCase().includes(String(crit.value ?? '').toLowerCase());
          else if (crit.op === 'top') keep = typeof v === 'number' && cut !== undefined && v >= cut;
          else if (crit.op === 'bottom') keep = typeof v === 'number' && cut !== undefined && v <= cut;
          else if (crit.op) {
            const want = literal(String(crit.value ?? ''));
            const d = compareValues(v, want);
            const comparable = typeof want === 'number' ? typeof v === 'number' : true;
            keep = comparable && (crit.op === '>' ? d > 0 : crit.op === '<' ? d < 0 : crit.op === '>=' ? d >= 0 : crit.op === '<=' ? d <= 0 : crit.op === '=' ? d === 0 : d !== 0);
          }
          if (!keep) hidden.add(r);
        });
      }
    }
    for (const sl of sh?.slicers ?? []) {
      if (!sl.selected.length) continue;
      const t = this.table(sl.table);
      if (!t || t.sheet !== sheet) continue;
      let c = -1;
      for (let j = t.r.c1; j <= t.r.c2; j++) if (toText(this.value(sheet, t.r.r1, j)).toLowerCase() === sl.column.toLowerCase()) c = j;
      if (c < 0) continue;
      for (let r = t.r.r1 + 1; r <= t.r.r2; r++) if (!sl.selected.some((x) => x.toLowerCase() === shownText(this.value(sheet, r, c)).toLowerCase())) hidden.add(r);
    }
    this.hiddenCache.set(sheet, hidden);
    return hidden;
  }

  filterText(sheet: number): string {
    const sh = this.wb.sheets[sheet];
    const area = sh?.filter ? parseRange(sh.filter.ref) : null;
    if (!sh?.filter || !area) return '';
    return Object.entries(sh.filter.criteria)
      .map(([off, c]) => {
        const head = toText(this.value(sheet, area.r1, area.c1 + Number(off)));
        if (c.values) return `${head}=${c.values.join(',')}`;
        if (c.op === 'blank' || c.op === 'nonblank') return `${head} ${c.op}`;
        return `${head}${c.op === 'contains' || c.op === 'top' || c.op === 'bottom' ? ` ${c.op} ` : c.op}${c.value ?? ''}`;
      })
      .join('; ');
  }

  private ruleStats = new Map<CondFormat, { nums: number[]; counts: Map<string, number> }>();
  // The colour a cell is shown in by the sheet's conditional formatting (the first rule it meets), and for a colour
  // scale how far along it is (0 to 1)
  condStyle(sheet: number, r: number, c: number): { style: CondFormat['style']; scale?: number } | null {
    for (const f of this.wb.sheets[sheet]?.conditional ?? []) {
      const area = parseRange(f.ref);
      if (!area || r < area.r1 || r > area.r2 || c < area.c1 || c > area.c2) continue;
      const v = this.value(sheet, r, c);
      let stats = this.ruleStats.get(f);
      if (!stats) {
        const all: CellValue[] = [];
        for (let i = area.r1; i <= area.r2; i++) for (let j = area.c1; j <= area.c2; j++) all.push(this.value(sheet, i, j));
        const counts = new Map<string, number>();
        for (const x of all) if (x !== null && x !== '') counts.set(toText(x).toLowerCase(), (counts.get(toText(x).toLowerCase()) ?? 0) + 1);
        stats = { nums: all.filter((x): x is number => typeof x === 'number').sort((a, b) => a - b), counts };
        this.ruleStats.set(f, stats);
      }
      const n = typeof v === 'number' ? v : null;
      const a = parseNumber(f.value ?? '');
      const b = parseNumber(f.value2 ?? '');
      const k = Math.max(1, Math.round(a ?? 10));
      const mean = stats.nums.length ? stats.nums.reduce((x, y) => x + y, 0) / stats.nums.length : 0;
      let hit = false;
      switch (f.rule) {
        case 'greater':
          hit = n !== null && a !== null && n > a;
          break;
        case 'less':
          hit = n !== null && a !== null && n < a;
          break;
        case 'between':
          hit = n !== null && a !== null && b !== null && n >= Math.min(a, b) && n <= Math.max(a, b);
          break;
        case 'equal':
          hit = a !== null ? n === a : v !== null && toText(v).toLowerCase() === String(f.value ?? '').toLowerCase();
          break;
        case 'contains':
          hit = v !== null && toText(v).toLowerCase().includes(String(f.value ?? '').toLowerCase());
          break;
        case 'duplicate':
          hit = v !== null && v !== '' && (stats.counts.get(toText(v).toLowerCase()) ?? 0) > 1;
          break;
        case 'unique':
          hit = v !== null && v !== '' && stats.counts.get(toText(v).toLowerCase()) === 1;
          break;
        case 'top':
          hit = n !== null && n >= stats.nums[Math.max(stats.nums.length - k, 0)];
          break;
        case 'bottom':
          hit = n !== null && n <= stats.nums[Math.min(k, stats.nums.length) - 1];
          break;
        case 'above':
          hit = n !== null && n > mean;
          break;
        case 'below':
          hit = n !== null && n < mean;
          break;
        case 'blank':
          hit = v === null || v === '';
          break;
        case 'scale': {
          if (n === null || !stats.nums.length) break;
          const lo = stats.nums[0];
          const hi = stats.nums[stats.nums.length - 1];
          return { style: f.style, scale: hi === lo ? 1 : (n - lo) / (hi - lo) };
        }
      }
      if (hit) return { style: f.style };
    }
    return null;
  }

  // A chart's categories and series, read from its range
  chartData(sheet: number, ch: SheetChart): { categories: string[]; series: { name: string; values: number[] }[] } | null {
    const r = parseRange(ch.ref);
    if (!r) return null;
    const hidden = this.hiddenRows(sheet);
    const rows: number[] = [];
    for (let i = r.r1 + 1; i <= r.r2; i++) if (!hidden.has(i)) rows.push(i);
    const categories = rows.map((i) => toText(this.value(sheet, i, r.c1)));
    const series = [];
    for (let j = r.c1 + 1; j <= r.c2; j++)
      series.push({
        name: toText(this.value(sheet, r.r1, j)),
        values: rows.map((i) => {
          const v = this.value(sheet, i, j);
          return typeof v === 'number' ? v : parseNumber(toText(v)) ?? 0;
        }),
      });
    return { categories, series };
  }

  chartText(sheet: number, ch: SheetChart): string {
    const r = parseRange(ch.ref);
    if (!r) return ch.kind;
    const cat = toText(this.value(sheet, r.r1, r.c1));
    const series: string[] = [];
    for (let j = r.c1 + 1; j <= r.c2; j++) series.push(toText(this.value(sheet, r.r1, j)));
    return `${CHART_FAMILY[ch.kind] ?? ch.kind} ${cat} by ${series.join(', ')}${ch.title ? ` "${ch.title}"` : ''}`.toLowerCase();
  }

  // A table by name, on any sheet, or the table the cell being worked out sits in
  table(name?: string): { sheet: number; t: SheetTable; r: { r1: number; c1: number; r2: number; c2: number } } | null {
    for (let i = 0; i < this.wb.sheets.length; i++)
      for (const t of this.wb.sheets[i].tables ?? []) {
        const r = parseRange(t.ref);
        if (!r) continue;
        if (name ? t.name.toLowerCase() === name.toLowerCase() : this.here && this.here.sheet === i && this.here.r >= r.r1 && this.here.r <= r.r2 && this.here.c >= r.c1 && this.here.c <= r.c2)
          return { sheet: i, t, r };
      }
    return null;
  }

  private tableRange(ref: TableRef): Range | SheetError {
    const found = this.table(ref.table);
    if (!found) return err('#REF!');
    const { sheet, r } = found;
    const colOf = (name?: string) => {
      if (name === undefined) return null;
      for (let c = r.c1; c <= r.c2; c++) if (toText(literal(this.raw(sheet, r.r1, c))).trim().toLowerCase() === name.trim().toLowerCase()) return c;
      return -1;
    };
    const a = colOf(ref.c1);
    const b = ref.c2 !== undefined ? colOf(ref.c2) : a;
    if (a === -1 || b === -1) return err('#REF!');
    const c1 = a ?? r.c1;
    const c2 = b ?? r.c2;
    if (ref.part === 'this') {
      if (!this.here || this.here.sheet !== sheet || this.here.r <= r.r1 || this.here.r > r.r2) return err('#VALUE!');
      return new Range(sheet, this.here.r, Math.min(c1, c2), this.here.r, Math.max(c1, c2));
    }
    const r1 = ref.part === 'data' ? r.r1 + 1 : r.r1;
    const r2 = ref.part === 'headers' ? r.r1 : r.r2;
    return new Range(sheet, r1, Math.min(c1, c2), Math.max(r1, r2), Math.max(c1, c2));
  }

  private grid(r: Range): CellValue[][] {
    const out: CellValue[][] = [];
    for (let i = r.r1; i <= r.r2; i++) {
      const row: CellValue[] = [];
      for (let j = r.c1; j <= r.c2; j++) row.push(this.value(r.sheet, i, j));
      out.push(row);
    }
    return out;
  }

  private cells(r: Range): CellValue[] {
    return this.grid(r).flat();
  }

  private eval(node: Node, sheet: number): Evaluated {
    switch (node.k) {
      case 'num':
        return node.v;
      case 'str':
        return node.v;
      case 'bool':
        return node.v;
      case 'err':
        return err(node.v);
      case 'ref':
        return node.v.sheetTo === undefined ? this.range(node.v, sheet) : this.across(node.v);
      case 'sref':
        return this.tableRange(node.v);
      case 'val':
        return node.v;
      case 'name': {
        const found = this.lookupName(node.v);
        if (found !== undefined) return found;
        const table = this.table(node.v);
        if (table) return this.tableRange({ table: node.v, part: 'data' });
        const named = Object.entries(this.wb.names ?? {}).find(([n]) => n.toLowerCase() === node.v.toLowerCase());
        if (named) {
          try {
            const to = parseFormula(named[1]);
            return to.k === 'ref' ? this.eval(to, sheet) : err('#REF!');
          } catch {
            return err('#REF!');
          }
        }
        return isFunction(node.v) ? new Lambda((args) => this.call(node.v, args.map((v) => ({ k: 'val' as const, v })), sheet)) : err('#NAME?');
      }
      case 'apply': {
        const fn = this.eval(node.fn, sheet);
        if (isErr(fn)) return fn;
        return fn instanceof Lambda ? fn.run(node.args.map((n) => (n.k === 'val' && n.empty ? OMITTED : this.eval(n, sheet)))) : err('#REF!');
      }
      case 'array': {
        const cols = node.rows[0].length;
        if (node.rows.some((row) => row.length !== cols)) return err('#VALUE!');
        return new Arr(node.rows.map((row) => row.map((n) => this.single(this.eval(n, sheet)))));
      }
      case 'span': {
        const a = this.eval(node.a, sheet);
        const b = this.eval(node.b, sheet);
        if (isErr(a)) return a;
        if (isErr(b)) return b;
        if (!(a instanceof Range) || !(b instanceof Range) || a.sheet !== b.sheet) return err('#VALUE!');
        return new Range(a.sheet, Math.min(a.r1, b.r1), Math.min(a.c1, b.c1), Math.max(a.r2, b.r2), Math.max(a.c2, b.c2));
      }
      case 'neg': {
        const a = this.eval(node.a, sheet);
        if (this.isMulti(a)) return new Arr(this.mat(a).map((row) => row.map((v) => this.binary('*', v, -1))));
        const n = toNumber(this.single(a));
        return isErr(n) ? n : -n;
      }
      case 'pct': {
        const a = this.eval(node.a, sheet);
        if (this.isMulti(a)) return new Arr(this.mat(a).map((row) => row.map((v) => this.binary('/', v, 100))));
        const n = toNumber(this.single(a));
        return isErr(n) ? n : n / 100;
      }
      case 'bin': {
        const a = this.eval(node.a, sheet);
        const b = this.eval(node.b, sheet);
        // Over ranges or arrays, cell by cell (a single value goes with every cell), as Excel's dynamic arrays do
        if (this.isMulti(a) || this.isMulti(b)) {
          const x = this.mat(a);
          const y = this.mat(b);
          const rows = Math.max(x.length, y.length);
          const cols = Math.max(x[0]?.length ?? 1, y[0]?.length ?? 1);
          const at = (m: CellValue[][], i: number, j: number): CellValue => {
            const ii = m.length === 1 ? 0 : i;
            const jj = (m[0]?.length ?? 1) === 1 ? 0 : j;
            return m[ii]?.[jj] === undefined ? err('#N/A') : m[ii][jj];
          };
          return new Arr(Array.from({ length: rows }, (_, i) => Array.from({ length: cols }, (_, j) => this.binary(node.op, at(x, i, j), at(y, i, j)))));
        }
        return this.binary(node.op, this.single(a), this.single(b));
      }
      case 'fn':
        return this.call(node.name, node.args, sheet);
    }
  }

  private binary(op: string, a: CellValue, b: CellValue): CellValue {
    if (isErr(a)) return a;
    if (isErr(b)) return b;
    if (op === '&') return toText(a) + toText(b);
    if (['=', '<>', '<', '>', '<=', '>='].includes(op)) {
      const d = compareValues(a, b);
      return op === '=' ? d === 0 : op === '<>' ? d !== 0 : op === '<' ? d < 0 : op === '>' ? d > 0 : op === '<=' ? d <= 0 : d >= 0;
    }
    if ((op === '+' || op === '-') && (typeof a === 'string' || typeof b === 'string')) {
      const day = dateSum(op, a, b);
      if (day !== undefined) return day;
    }
    const x = toNumber(a);
    const y = toNumber(b);
    if (isErr(x)) return x;
    if (isErr(y)) return y;
    switch (op) {
      case '+':
        return x + y;
      case '-':
        return x - y;
      case '*':
        return x * y;
      case '/':
        return y === 0 ? err('#DIV/0!') : x / y;
      case '^':
        return x ** y;
    }
    return err('#VALUE!');
  }

  // Numbers to add up, count or average: from ranges only real numbers count; typed arguments are converted
  private numbers(args: Evaluated[]): (number[] & { dates?: boolean }) | SheetError {
    const out: number[] & { dates?: boolean } = [];
    for (const a of args) {
      try {
        const { ns, dates } = pullNumbers({ v: this.mat(a), grid: a instanceof Range || a instanceof Arr });
        for (const n of ns) out.push(n);
        if (dates) out.dates = true;
      } catch (e) {
        if (isErr(e)) return e;
        throw e;
      }
    }
    return out;
  }

  // The names LET and LAMBDA have given values to, nearest first
  private lookupName(name: string): Evaluated | undefined {
    for (let s = this.scope; s; s = s.up) if (s.names.has(name)) return s.names.get(name);
    return undefined;
  }
  private within<T>(scope: Scope | null, work: () => T): T {
    const before = this.scope;
    this.scope = scope;
    try {
      return work();
    } finally {
      this.scope = before;
    }
  }

  private values(a: Evaluated): CellValue[] {
    return this.mat(a).flat();
  }

  private call(name: string, argNodes: Node[], sheet: number): Evaluated {
    // A function of single values given a range or array works cell by cell and returns an array, as in Excel 365
    if (LIFTED.has(name)) {
      const evaluated = argNodes.map((n) => this.eval(n, sheet));
      if (evaluated.some((v) => this.isMulti(v))) {
        const ms = evaluated.map((v) => this.mat(v));
        const rows = Math.max(...ms.map((m) => m.length));
        const cols = Math.max(...ms.map((m) => m[0]?.length ?? 1));
        const at = (m: CellValue[][], i: number, j: number): CellValue => m[m.length === 1 ? 0 : i]?.[(m[0]?.length ?? 1) === 1 ? 0 : j] ?? err('#N/A');
        return new Arr(
          Array.from({ length: rows }, (_, i) =>
            Array.from({ length: cols }, (_, j) => this.single(this.call(name, ms.map((m) => ({ k: 'val' as const, v: at(m, i, j) })), sheet)))
          )
        );
      }
      // Worked out already: used as they are rather than again
      argNodes = evaluated.map((v, i) => ({ k: 'val' as const, v, empty: isEmpty(argNodes[i]) }));
    }
    const own = this.workbookCall(name, argNodes, sheet);
    if (own !== undefined) return own;
    if (this.reuse) {
      argNodes = this.reuse;
      this.reuse = null;
    }
    const arg = (i: number) => (i < argNodes.length ? this.eval(argNodes[i], sheet) : null);
    const one = (i: number) => this.single(arg(i));
    const all = () => argNodes.map((n) => this.eval(n, sheet));
    const num = (i: number, fallback?: number): number | SheetError => ((i >= argNodes.length || isEmpty(argNodes[i])) && fallback !== undefined ? fallback : toNumber(one(i)));
    const text = (i: number): string | SheetError => {
      const v = one(i);
      return isErr(v) ? v : toText(v);
    };
    const need = (min: number, max = Infinity) => argNodes.length >= min && argNodes.length <= max;

    switch (name) {
      case 'SUM':
      case 'AVERAGE':
      case 'MIN':
      case 'MAX':
      case 'COUNT':
      case 'MEDIAN':
      case 'STDEV':
      case 'STDEV.S':
      case 'PRODUCT': {
        if (name === 'COUNT') {
          return all().reduce<number>((n, a) => n + this.values(a).filter((v) => typeof v === 'number' || holdsDate(v) || (!(a instanceof Range || a instanceof Arr) && (typeof v === 'boolean' || parseNumber(toText(v)) !== null))).length, 0);
        }
        const ns = this.numbers(all());
        if (isErr(ns)) return ns;
        // The latest, earliest or middle of some dates is a date
        const shown = (n: number) => (ns.dates && n >= 1 ? serialText(n) : n);
        if (name === 'SUM') return ns.reduce((s, n) => s + n, 0);
        if (name === 'PRODUCT') return ns.reduce((s, n) => s * n, 1);
        if (name === 'MIN') return ns.length ? shown(ns.reduce((x, y) => Math.min(x, y))) : 0;
        if (name === 'MAX') return ns.length ? shown(ns.reduce((x, y) => Math.max(x, y))) : 0;
        if (!ns.length) return err('#DIV/0!');
        const mean = ns.reduce((s, n) => s + n, 0) / ns.length;
        if (name === 'AVERAGE') return shown(mean);
        if (name === 'MEDIAN') {
          const sorted = [...ns].sort((x, y) => x - y);
          const mid = Math.floor(sorted.length / 2);
          return shown(sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2);
        }
        if (ns.length < 2) return err('#DIV/0!');
        return Math.sqrt(ns.reduce((s, n) => s + (n - mean) ** 2, 0) / (ns.length - 1));
      }
      // Excel's inclusive method: the value at position (n − 1) × k in the sorted list, between neighbours
      case 'QUARTILE':
      case 'QUARTILE.INC':
      case 'PERCENTILE':
      case 'PERCENTILE.INC': {
        const ns = this.numbers([arg(0)]);
        if (isErr(ns)) return ns;
        const k0 = one(1);
        if (isErr(k0)) return k0;
        const k = typeof k0 === 'number' ? k0 : parseNumber(toText(k0));
        if (k === null || !ns.length) return err('#NUM!');
        const p = name.startsWith('QUARTILE') ? Math.trunc(k) / 4 : k;
        if (p < 0 || p > 1) return err('#NUM!');
        const sorted = [...ns].sort((x, y) => x - y);
        const pos = (sorted.length - 1) * p;
        const lo = Math.floor(pos);
        return sorted[lo] + (sorted[Math.min(lo + 1, sorted.length - 1)] - sorted[lo]) * (pos - lo);
      }
      case 'COUNTA':
        return all().reduce<number>((n, a) => n + this.values(a).filter((v) => v !== null && v !== '').length, 0);
      case 'COUNTBLANK':
        return all().reduce<number>((n, a) => n + this.values(a).filter((v) => v === null || v === '').length, 0);
      case 'ROUND':
      case 'ROUNDUP':
      case 'ROUNDDOWN': {
        const n = num(0);
        const d = num(1, 0);
        if (isErr(n)) return n;
        if (isErr(d)) return d;
        return round(n, Math.trunc(d), name === 'ROUND' ? 'half' : name === 'ROUNDUP' ? 'up' : 'down');
      }
      case 'ABS':
      case 'INT':
      case 'SQRT': {
        const n = num(0);
        if (isErr(n)) return n;
        if (name === 'SQRT') return n < 0 ? err('#NUM!') : Math.sqrt(n);
        return name === 'ABS' ? Math.abs(n) : Math.floor(n);
      }
      case 'MOD': {
        const n = num(0);
        const d = num(1);
        if (isErr(n)) return n;
        if (isErr(d)) return d;
        return d === 0 ? err('#DIV/0!') : n - d * Math.floor(n / d);
      }
      case 'IF': {
        if (!need(2, 3)) return err('#N/A');
        const cond = toBool(one(0));
        if (isErr(cond)) return cond;
        return cond ? arg(1) : argNodes.length > 2 ? arg(2) : false;
      }
      case 'IFS': {
        for (let i = 0; i + 1 < argNodes.length; i += 2) {
          const cond = toBool(one(i));
          if (isErr(cond)) return cond;
          if (cond) return one(i + 1);
        }
        return err('#N/A');
      }
      case 'IFERROR': {
        const v = one(0);
        return isErr(v) ? one(1) : v;
      }
      case 'IFNA': {
        const v = one(0);
        return isErr(v) && v.code === '#N/A' ? one(1) : v;
      }
      case 'AND':
      case 'OR': {
        const bools: boolean[] = [];
        for (const a of all()) {
          for (const v of this.values(a)) {
            if (v === null || (a instanceof Range && typeof v === 'string')) continue;
            const b = toBool(v);
            if (isErr(b)) return b;
            bools.push(b);
          }
        }
        if (!bools.length) return err('#VALUE!');
        return name === 'AND' ? bools.every(Boolean) : bools.some(Boolean);
      }
      case 'NOT': {
        const b = toBool(one(0));
        return isErr(b) ? b : !b;
      }
      case 'SUMIF':
      case 'AVERAGEIF':
      case 'COUNTIF': {
        const range = arg(0);
        if (isErr(range)) return range;
        if (!(range instanceof Range)) return err('#VALUE!');
        const test = criterion(one(1));
        const checked = this.grid(range);
        if (name === 'COUNTIF') return checked.flat().filter(test).length;
        const sumArg = argNodes.length > 2 ? arg(2) : range;
        if (!(sumArg instanceof Range)) return err('#VALUE!');
        // The sum range takes the shape of the checked range, from its top-left cell
        const sums = this.grid(new Range(sumArg.sheet, sumArg.r1, sumArg.c1, sumArg.r1 + range.rows - 1, sumArg.c1 + range.cols - 1));
        const picked: number[] = [];
        checked.forEach((row, i) => row.forEach((v, j) => test(v) && typeof sums[i][j] === 'number' && picked.push(sums[i][j] as number)));
        if (name === 'SUMIF') return picked.reduce((s, n) => s + n, 0);
        return picked.length ? picked.reduce((s, n) => s + n, 0) / picked.length : err('#DIV/0!');
      }
      case 'SUMIFS':
      case 'AVERAGEIFS':
      case 'COUNTIFS': {
        const start = name === 'COUNTIFS' ? 0 : 1;
        const target = name === 'COUNTIFS' ? null : arg(0);
        if (isErr(target)) return target;
        if (target !== null && !(target instanceof Range)) return err('#VALUE!');
        const pairs: { range: Range; test: (v: CellValue) => boolean }[] = [];
        for (let i = start; i + 1 < argNodes.length; i += 2) {
          const r = arg(i);
          if (!(r instanceof Range)) return err('#VALUE!');
          pairs.push({ range: r, test: criterion(one(i + 1)) });
        }
        if (!pairs.length) return err('#N/A');
        const shape = target ?? pairs[0].range;
        if (pairs.some((p) => p.range.rows !== shape.rows || p.range.cols !== shape.cols)) return err('#VALUE!');
        const picked: CellValue[] = [];
        for (let i = 0; i < shape.rows; i++)
          for (let j = 0; j < shape.cols; j++) {
            if (pairs.every((p) => p.test(this.value(p.range.sheet, p.range.r1 + i, p.range.c1 + j))))
              picked.push(target ? this.value(target.sheet, target.r1 + i, target.c1 + j) : true);
          }
        if (name === 'COUNTIFS') return picked.length;
        const ns = picked.filter((v): v is number => typeof v === 'number');
        if (name === 'SUMIFS') return ns.reduce((s, n) => s + n, 0);
        return ns.length ? ns.reduce((s, n) => s + n, 0) / ns.length : err('#DIV/0!');
      }
      case 'VLOOKUP':
      case 'HLOOKUP': {
        const key = one(0);
        if (isErr(key)) return key;
        const table = arg(1);
        if (isErr(table)) return table;
        if (!(table instanceof Range || table instanceof Arr)) return err('#VALUE!');
        const at = (r: number, c: number): CellValue => (table instanceof Range ? this.value(table.sheet, table.r1 + r, table.c1 + c) : (table.v[r]?.[c] ?? null));
        const given = num(2);
        if (isErr(given)) return given;
        const idx = Math.trunc(given);
        // The fourth argument is range_lookup: TRUE or left out looks for the nearest match, FALSE for an exact one
        const approximate = argNodes.length > 3 ? toBool(one(3)) : true;
        if (isErr(approximate)) return approximate;
        const vertical = name === 'VLOOKUP';
        const span = vertical ? table.cols : table.rows;
        if (idx < 1) return err('#VALUE!');
        if (idx > span) return err('#REF!');
        const length = vertical ? table.rows : table.cols;
        const keyAt = (i: number) => (vertical ? at(i, 0) : at(0, i));
        let found = -1;
        if (!approximate) {
          const test = typeof key === 'string' ? criterion(key) : (v: CellValue) => compareValues(v, key) === 0 && v !== null;
          for (let i = 0; i < length && found < 0; i++) if (test(keyAt(i))) found = i;
        } else {
          // Like Excel's: assumes the first column is sorted and takes the last value not above the key
          for (let i = 0; i < length; i++) {
            const v = keyAt(i);
            if (v === null) continue;
            if (compareValues(v, key) > 0) break;
            found = i;
          }
        }
        if (found < 0) return err('#N/A');
        return vertical ? at(found, idx - 1) : at(idx - 1, found);
      }
      case 'MATCH': {
        const key = one(0);
        if (isErr(key)) return key;
        const look = arg(1);
        if (isErr(look)) return look;
        if (!(look instanceof Range || look instanceof Arr)) return err('#N/A');
        const type = argNodes.length > 2 ? toNumber(one(2)) : 1;
        if (isErr(type)) return type;
        const keys = this.mat(look).flat();
        if (type === 0) {
          const test = typeof key === 'string' ? criterion(key) : (v: CellValue) => v !== null && compareValues(v, key) === 0;
          const i = keys.findIndex(test);
          return i < 0 ? err('#N/A') : i + 1;
        }
        let found = -1;
        for (let i = 0; i < keys.length; i++) {
          if (keys[i] === null) continue;
          const d = compareValues(keys[i], key);
          if (type > 0 ? d > 0 : d < 0) break;
          found = i;
        }
        return found < 0 ? err('#N/A') : found + 1;
      }
      case 'TRIM': {
        const t = text(0);
        return isErr(t) ? t : t.trim().replace(/ +/g, ' ');
      }
      case 'CLEAN': {
        const t = text(0);
        return isErr(t) ? t : t.replace(/[\x00-\x1f]/g, '');
      }
      case 'UPPER':
      case 'LOWER':
      case 'PROPER': {
        const t = text(0);
        if (isErr(t)) return t;
        if (name === 'UPPER') return t.toUpperCase();
        if (name === 'LOWER') return t.toLowerCase();
        return t.toLowerCase().replace(/(^|[^a-z])([a-z])/g, (_m, before, ch) => before + ch.toUpperCase());
      }
      case 'LEN': {
        const t = text(0);
        return isErr(t) ? t : t.length;
      }
      case 'LEFT':
      case 'RIGHT': {
        const t = text(0);
        const n = num(1, 1);
        if (isErr(t)) return t;
        if (isErr(n)) return n;
        return name === 'LEFT' ? t.slice(0, n) : n <= 0 ? '' : t.slice(-n);
      }
      case 'MID': {
        const t = text(0);
        const start = num(1);
        const n = num(2);
        if (isErr(t)) return t;
        if (isErr(start)) return start;
        if (isErr(n)) return n;
        return start < 1 ? err('#VALUE!') : t.substr(start - 1, n);
      }
      case 'FIND':
      case 'SEARCH': {
        const needle = text(0);
        const hay = text(1);
        const from = num(2, 1);
        if (isErr(needle)) return needle;
        if (isErr(hay)) return hay;
        if (isErr(from)) return from;
        const i = name === 'FIND' ? hay.indexOf(needle, from - 1) : hay.toLowerCase().indexOf(needle.toLowerCase(), from - 1);
        return i < 0 ? err('#VALUE!') : i + 1;
      }
      case 'SUBSTITUTE': {
        // The fourth argument picks which one to change
        if (argNodes.length > 3 && !isEmpty(argNodes[3])) {
          const [t, from, to, which] = [text(0), text(1), text(2), num(3)];
          for (const v of [t, from, to, which]) if (isErr(v)) return v;
          if ((which as number) < 1) return err('#VALUE!');
          const bits = (t as string).split(from as string);
          const at = Math.trunc(which as number);
          return from === '' || at >= bits.length ? t : bits.slice(0, at).join(from as string) + to + bits.slice(at).join(from as string);
        }
        const t = text(0);
        const from = text(1);
        const to = text(2);
        if (isErr(t)) return t;
        if (isErr(from)) return from;
        if (isErr(to)) return to;
        return from === '' ? t : t.split(from).join(to);
      }
      case 'CONCAT':
      case 'CONCATENATE': {
        let out = '';
        for (const a of all())
          for (const v of this.values(a)) {
            if (isErr(v)) return v;
            out += toText(v);
          }
        return out;
      }
      case 'TEXTJOIN': {
        const sep = text(0);
        const skip = toBool(one(1));
        if (isErr(sep)) return sep;
        if (isErr(skip)) return skip;
        const parts: string[] = [];
        for (const a of argNodes.slice(2).map((n) => this.eval(n, sheet)))
          for (const v of this.values(a)) {
            if (isErr(v)) return v;
            if (skip && (v === null || v === '')) continue;
            parts.push(toText(v));
          }
        return parts.join(sep);
      }
      case 'EXACT': {
        const a = text(0);
        const b = text(1);
        if (isErr(a)) return a;
        if (isErr(b)) return b;
        return a === b;
      }
      case 'VALUE': {
        const v = one(0);
        if (typeof v === 'number') return v;
        return toNumber(v === null ? 0 : toText(v));
      }
      case 'TEXT': {
        const v = one(0);
        const f = text(1);
        if (isErr(v)) return v;
        if (isErr(f)) return f;
        return textFormat(v, f);
      }
      case 'ISBLANK': {
        const v = one(0);
        return v === null;
      }
      case 'ISNUMBER':
        // A date is a number to Excel
        return typeof one(0) === 'number' || holdsDate(one(0));
      case 'ISTEXT':
        return typeof one(0) === 'string' && !holdsDate(one(0));
      case 'ISERROR':
        return isErr(one(0));
      case 'ISNA': {
        const v = one(0);
        return isErr(v) && v.code === '#N/A';
      }
      case 'ISFORMULA': {
        const node = argNodes[0];
        if (node?.k !== 'ref') return err('#VALUE!');
        const r = this.range(node.v, sheet);
        if (isErr(r)) return r;
        return this.raw(r.sheet, r.r1, r.c1).startsWith('=');
      }
      case 'ROWS':
      case 'COLUMNS': {
        const r = arg(0);
        if (!(r instanceof Range || r instanceof Arr)) return 1;
        return name === 'ROWS' ? r.rows : r.cols;
      }
      // ---------- Dynamic arrays ----------
      case 'FILTER': {
        if (!need(2, 3)) return err('#N/A');
        const m = this.mat(arg(0));
        const inc = this.mat(arg(1));
        const byRow = inc.length === m.length && (inc[0]?.length ?? 0) === 1;
        const byCol = !byRow && inc.length === 1 && (inc[0]?.length ?? 0) === (m[0]?.length ?? 0);
        if (!byRow && !byCol) return err('#VALUE!');
        const keep = (v: CellValue) => {
          if (isErr(v)) return v;
          const b = typeof v === 'string' ? parseNumber(v) ?? toBool(v) : toBool(v);
          return isErr(b) ? false : !!b;
        };
        const flags = byRow ? inc.map((row) => keep(row[0])) : inc[0].map(keep);
        const bad = flags.find(isErr);
        if (bad) return bad as SheetError;
        const out = byRow ? m.filter((_, i) => flags[i]) : m.map((row) => row.filter((_, j) => flags[j]));
        if (!out.length || !out[0].length) return argNodes.length > 2 ? one(2) : err('#CALC!');
        return new Arr(out);
      }
      case 'UNIQUE': {
        const m = this.mat(arg(0));
        const byCol = argNodes.length > 1 ? toBool(one(1)) : false;
        const once = argNodes.length > 2 ? toBool(one(2)) : false;
        if (isErr(byCol)) return byCol;
        if (isErr(once)) return once;
        const lines = byCol ? m[0].map((_, j) => m.map((row) => row[j])) : m;
        const keyOf = (line: CellValue[]) => line.map((v) => toText(v).toLowerCase()).join('\u0001');
        const counts = new Map<string, number>();
        for (const l of lines) counts.set(keyOf(l), (counts.get(keyOf(l)) ?? 0) + 1);
        const seen = new Set<string>();
        const kept = lines.filter((l) => {
          const k = keyOf(l);
          if (seen.has(k) || (once && counts.get(k)! > 1)) return false;
          seen.add(k);
          return true;
        });
        if (!kept.length) return err('#CALC!');
        return new Arr(byCol ? kept[0].map((_, i) => kept.map((l) => l[i])) : kept);
      }
      case 'SORT': {
        const m = this.mat(arg(0));
        const idx = num(1, 1);
        const order = num(2, 1);
        const byCol = argNodes.length > 3 ? toBool(one(3)) : false;
        if (isErr(idx)) return idx;
        if (isErr(order)) return order;
        if (isErr(byCol)) return byCol;
        const lines = byCol ? m[0].map((_, j) => m.map((row) => row[j])) : m;
        if (idx < 1 || idx > (lines[0]?.length ?? 0)) return err('#VALUE!');
        const sorted = [...lines].sort((a, b) => compareValues(a[idx - 1], b[idx - 1]) * (order < 0 ? -1 : 1));
        return new Arr(byCol ? sorted[0].map((_, i) => sorted.map((l) => l[i])) : sorted);
      }
      case 'SORTBY': {
        const m = this.mat(arg(0));
        const keys: { col: CellValue[]; dir: number }[] = [];
        for (let i = 1; i < argNodes.length; i += 2) {
          const k = this.mat(arg(i)).map((row) => row[0]);
          const d = i + 1 < argNodes.length ? num(i + 1) : 1;
          if (isErr(d)) return d;
          if (k.length !== m.length) return err('#VALUE!');
          keys.push({ col: k, dir: d < 0 ? -1 : 1 });
        }
        const order = m.map((_, i) => i).sort((a, b) => {
          for (const k of keys) {
            const d = compareValues(k.col[a], k.col[b]) * k.dir;
            if (d) return d;
          }
          return a - b;
        });
        return new Arr(order.map((i) => m[i]));
      }
      case 'SEQUENCE': {
        const rows = num(0);
        const cols = num(1, 1);
        const start = num(2, 1);
        const step = num(3, 1);
        for (const n of [rows, cols, start, step]) if (isErr(n)) return n;
        const [R, C, S, T] = [rows, cols, start, step] as number[];
        if (R < 1 || C < 1) return err('#CALC!');
        return new Arr(Array.from({ length: R }, (_, i) => Array.from({ length: C }, (_, j) => S + (i * C + j) * T)));
      }
      // Straight-line forecasting: least squares over the pairs where both cells are numbers
      case 'FORECAST':
      case 'FORECAST.LINEAR':
      case 'SLOPE':
      case 'INTERCEPT': {
        const at = name.startsWith('FORECAST') ? 1 : 0;
        if (!need(at + 2, at + 2)) return err('#VALUE!');
        const x = at ? num(0) : 0;
        if (isErr(x)) return x;
        const ys = this.mat(this.eval(argNodes[at], sheet)).flat();
        const xs = this.mat(this.eval(argNodes[at + 1], sheet)).flat();
        const bad = [...ys, ...xs].find(isErr);
        if (bad) return bad;
        if (ys.length !== xs.length) return err('#N/A');
        const pairs = ys.flatMap((y, i): [number, number][] => (typeof y === 'number' && typeof xs[i] === 'number' ? [[xs[i] as number, y]] : []));
        const mx = pairs.reduce((s, p) => s + p[0], 0) / pairs.length;
        const my = pairs.reduce((s, p) => s + p[1], 0) / pairs.length;
        const spread = pairs.reduce((s, p) => s + (p[0] - mx) ** 2, 0);
        if (!spread) return err('#DIV/0!');
        const slope = pairs.reduce((s, p) => s + (p[0] - mx) * (p[1] - my), 0) / spread;
        return name === 'SLOPE' ? slope : my - slope * mx + (name === 'INTERCEPT' ? 0 : slope * x);
      }
      case 'SUMPRODUCT': {
        const ms = all().map((a) => this.mat(a));
        if (!ms.length) return err('#VALUE!');
        const rows = ms[0].length;
        const cols = ms[0][0]?.length ?? 0;
        if (ms.some((m) => m.length !== rows || (m[0]?.length ?? 0) !== cols)) return err('#VALUE!');
        let total = 0;
        for (let i = 0; i < rows; i++)
          for (let j = 0; j < cols; j++) {
            let prod = 1;
            for (const m of ms) {
              const v = m[i][j];
              if (isErr(v)) return v;
              prod *= typeof v === 'number' ? v : typeof v === 'boolean' ? Number(v) : 0;
            }
            total += prod;
          }
        return total;
      }
      // ---------- Corprax's marking: what the candidate built besides cells ----------
      case 'PRAXA.TABLE': {
        const t = text(0);
        if (isErr(t)) return t;
        const found = this.table(t);
        return found ? `${this.wb.sheets[found.sheet].name}!${rangeText(found.r)}` : err('#N/A');
      }
      case 'PRAXA.TABLES':
        return this.wb.sheets.reduce((n, sh) => n + (sh.tables?.length ?? 0), 0);
      case 'PRAXA.CHARTS':
        return this.wb.sheets
          .flatMap((sh, i) => (sh.charts ?? []).map((ch) => this.chartText(i, ch)))
          .join(' | ');
      case 'PRAXA.CF': {
        const t = text(0);
        if (isErr(t)) return t;
        const i = this.sheetIndex(t, sheet);
        if (i < 0) return err('#REF!');
        return (this.wb.sheets[i].conditional ?? []).map((f) => `${f.rule}${f.value !== undefined && f.value !== '' ? ` ${f.value}` : ''}${f.value2 ? ` ${f.value2}` : ''} on ${f.ref}`).join(' | ');
      }
      case 'PRAXA.CFCOUNT': {
        // How many cells of a range a sheet's rules colour
        const node = argNodes[0];
        if (node?.k !== 'ref') return err('#VALUE!');
        const r = this.range(node.v, sheet);
        if (isErr(r)) return r;
        let n = 0;
        for (let i = r.r1; i <= r.r2; i++) for (let j = r.c1; j <= r.c2; j++) if (this.condStyle(r.sheet, i, j)) n++;
        return n;
      }
      case 'PRAXA.FILTER': {
        const t = text(0);
        if (isErr(t)) return t;
        const i = this.sheetIndex(t, sheet);
        if (i < 0) return err('#REF!');
        return this.filterText(i);
      }
      case 'PRAXA.VISIBLE': {
        const t = text(0);
        if (isErr(t)) return t;
        const i = this.sheetIndex(t, sheet);
        if (i < 0) return err('#REF!');
        const sh = this.wb.sheets[i];
        const area = parseRange(sh.filter?.ref ?? sh.tables?.[0]?.ref ?? '') ?? { r1: 0, r2: Math.max(this.sizes[i].rows - 1, 0) };
        const hidden = this.hiddenRows(i);
        let n = 0;
        for (let r = area.r1 + 1; r <= area.r2; r++) if (!hidden.has(r)) n++;
        return n;
      }
      case 'PRAXA.SLICERS':
        return this.wb.sheets.flatMap((sh) => (sh.slicers ?? []).map((sl) => `${sl.table}.${sl.column}${sl.selected.length ? `=${sl.selected.join(',')}` : ''}`)).join(' | ');
      case 'PRAXA.QUERIES':
        return (this.wb.queries ?? []).map((q) => `${q.name}: ${q.sources.join('+')} -> ${q.steps.map((st) => st.kind).join(', ')}${q.loadTo ? ` -> ${q.loadTo}` : ''}`).join(' | ');
      case 'PRAXA.FORMAT': {
        const node = argNodes[0];
        if (node?.k !== 'ref') return err('#VALUE!');
        const r = this.range(node.v, sheet);
        if (isErr(r)) return r;
        return formatKind(this.wb.sheets[r.sheet].formats?.[cellAddr(r.r1, r.c1)]);
      }
    }
    // A name from LET or LAMBDA called as a function
    const named = this.lookupName(name);
    if (named instanceof Lambda) return named.run(argNodes.map((n) => (isEmpty(n) ? OMITTED : this.eval(n, sheet))));
    const more = moreFunction(name, isMoreFunction(name) ? argNodes.map((n) => this.asArg(n, sheet)) : []);
    if (more === undefined) return err('#NAME?');
    return Array.isArray(more) ? new Arr(more) : more;
  }

  private asArg(n: Node, sheet: number): Arg {
    if (isEmpty(n)) return { v: [[null]], grid: false, empty: true };
    const v = this.eval(n, sheet);
    return { v: this.mat(v), grid: v instanceof Range || v instanceof Arr };
  }

  // Functions that take references, names or functions rather than values alone; undefined for any other
  private workbookCall(name: string, args: Node[], sheet: number): Evaluated | undefined {
    if (!OWN.has(name) && !(name in EACH)) return undefined;
    const has = (i: number) => i < args.length && !isEmpty(args[i]);
    const ev = (i: number): Evaluated => (i < args.length ? this.eval(args[i], sheet) : null);
    const val = (v: Evaluated): Node => ({ k: 'val', v });
    const num = (i: number, fallback?: number): number => {
      if (!has(i) && fallback !== undefined) return fallback;
      const n = toNumber(this.single(ev(i)));
      if (isErr(n)) throw n;
      return n;
    };
    const lambda = (i: number): Lambda => {
      const f = ev(i);
      if (isErr(f)) throw f;
      if (!(f instanceof Lambda)) throw err('#VALUE!');
      return f;
    };
    try {
      // INDIRECT over a list of sheets, as in SUMPRODUCT(COUNTIF(INDIRECT("'"&{"Jan","Feb"}&"'!B:B"),"Yes")): one answer each
      if (/IFS?$/.test(name) && name !== 'IF' && name !== 'IFS') {
        const lists = args.map((n) => (n.k === 'fn' && n.name === 'INDIRECT' ? this.eval(n.args[0], sheet) : null));
        const first = lists.find((v) => this.isMulti(v));
        if (first) {
          const shape = this.mat(first);
          return new Arr(
            shape.map((row, r) =>
              row.map((_, c) =>
                this.single(this.call(name, args.map((n, i) => (this.isMulti(lists[i]) && n.k === 'fn' ? { ...n, args: [val(this.mat(lists[i])[r]?.[c] ?? null), ...n.args.slice(1)] } : n)), sheet))
              )
            )
          );
        }
      }
      // A list where one value to look up, count or rank is expected gives an answer for each
      const each = (EACH[name]?.(args.length) ?? []).filter((i) => i < args.length);
      if (each.length) {
        const got = each.map((i) => ({ i, v: this.eval(args[i], sheet) }));
        const known = args.map((n, i) => {
          const g = got.find((x) => x.i === i);
          return g && !isEmpty(n) ? val(g.v) : n;
        });
        const lists = got.filter((g) => this.isMulti(g.v)).map((g) => ({ i: g.i, m: this.mat(g.v) }));
        if (lists.length) {
          const R = Math.max(...lists.map((l) => l.m.length));
          const C = Math.max(...lists.map((l) => l.m[0].length));
          return new Arr(
            Array.from({ length: R }, (_, r) =>
              Array.from({ length: C }, (_x, c) => {
                const one = this.call(name, known.map((n, i) => {
                  const l = lists.find((x) => x.i === i);
                  return l ? val(l.m[l.m.length === 1 ? 0 : r]?.[l.m[0].length === 1 ? 0 : c] ?? null) : n;
                }), sheet);
                return this.mat(one)[0]?.[0] ?? null;
              })
            )
          );
        }
        args = known;
      }
      switch (name) {
        case 'IF': {
          // Only the side that's needed is worked out, unless the test is a list
          if (args.length < 2 || args.length > 3) return err('#N/A');
          const test = ev(0);
          if (!this.isMulti(test)) {
            const cond = toBool(this.single(test));
            return isErr(cond) ? cond : cond ? ev(1) : args.length > 2 ? ev(2) : false;
          }
          const ms = [this.mat(test), this.mat(ev(1)), args.length > 2 ? this.mat(ev(2)) : [[false]]];
          const R = Math.max(...ms.map((m) => m.length));
          const C = Math.max(...ms.map((m) => m[0].length));
          const at = (m: CellValue[][], r: number, c: number): CellValue => {
            const v = m[m.length === 1 ? 0 : r]?.[m[0].length === 1 ? 0 : c];
            return v === undefined ? err('#N/A') : v;
          };
          return new Arr(
            Array.from({ length: R }, (_, r) =>
              Array.from({ length: C }, (_x, c) => {
                const cond = toBool(at(ms[0], r, c));
                return isErr(cond) ? cond : at(ms[cond ? 1 : 2], r, c);
              })
            )
          );
        }
        case 'SWITCH': {
          const v = this.single(ev(0));
          if (isErr(v)) return v;
          let i = 1;
          for (; i + 1 < args.length; i += 2) {
            const want = this.single(ev(i));
            if (isErr(want)) return want;
            if (compareValues(v, want) === 0) return ev(i + 1);
          }
          return i < args.length ? ev(i) : err('#N/A');
        }
        case 'CHOOSE': {
          const i = Math.trunc(num(0));
          return i < 1 || i >= args.length ? err('#VALUE!') : ev(i);
        }
        case 'TRUE':
          return true;
        case 'FALSE':
          return false;
        case 'LET': {
          if (args.length < 3 || args.length % 2 === 0) return err('#VALUE!');
          const scope: Scope = { names: new Map(), up: this.scope };
          return this.within(scope, () => {
            for (let i = 0; i + 1 < args.length; i += 2) {
              const n = args[i];
              if (n.k !== 'name') return err('#NAME?');
              scope.names.set(n.v, ev(i + 1));
            }
            return ev(args.length - 1);
          });
        }
        case 'LAMBDA': {
          const params = args.slice(0, -1).map((n) => (n.k === 'name' ? n.v : n.k === 'sref' && n.v.c1 ? n.v.c1.toUpperCase() : ''));
          if (!args.length || params.some((p) => !p)) return err('#VALUE!');
          const up = this.scope;
          const body = args[args.length - 1];
          return new Lambda((given) => {
            if (given.length > params.length) return err('#VALUE!');
            return this.within({ names: new Map(params.map((p, i) => [p, given[i] ?? (i < given.length ? null : OMITTED)])), up }, () => this.eval(body, sheet));
          });
        }
        case 'ISOMITTED':
          return ev(0) === OMITTED;
        case 'MAP': {
          const ms = args.slice(0, -1).map((_, i) => this.mat(ev(i)));
          const f = lambda(args.length - 1);
          const R = Math.max(...ms.map((m) => m.length));
          const C = Math.max(...ms.map((m) => m[0].length));
          return new Arr(Array.from({ length: R }, (_, r) => Array.from({ length: C }, (_x, c) => this.single(f.run(ms.map((m) => (m[r]?.[c] === undefined ? err('#N/A') : m[r][c])))))));
        }
        case 'REDUCE':
        case 'SCAN': {
          const m = this.mat(ev(1));
          const f = lambda(2);
          let acc: Evaluated = has(0) ? ev(0) : null;
          let first = !has(0);
          const out = m.map((row) =>
            row.map((v) => {
              acc = first ? v : f.run([acc, v]);
              first = false;
              return name === 'SCAN' ? this.single(acc) : null;
            })
          );
          return name === 'SCAN' ? new Arr(out) : acc;
        }
        case 'BYROW':
        case 'BYCOL': {
          const m = this.mat(ev(0));
          const f = lambda(1);
          if (name === 'BYROW') return new Arr(m.map((row) => [this.single(f.run([new Arr([row])]))]));
          return new Arr([m[0].map((_, j) => this.single(f.run([new Arr(m.map((row) => [row[j]]))])))]);
        }
        case 'MAKEARRAY': {
          const [R, C] = [Math.trunc(num(0)), Math.trunc(num(1))];
          const f = lambda(2);
          if (R < 1 || C < 1 || R * C > 100000) return err('#VALUE!');
          return new Arr(Array.from({ length: R }, (_, r) => Array.from({ length: C }, (_x, c) => this.single(f.run([r + 1, c + 1])))));
        }
        case 'GROUPBY':
        case 'PIVOTBY':
          return this.groupBy(name === 'PIVOTBY', args, sheet);
        case 'ROW':
        case 'COLUMN': {
          if (!args.length) return this.here ? (name === 'ROW' ? this.here.r : this.here.c) + 1 : 1;
          const r = ev(0);
          if (isErr(r)) return r;
          if (!(r instanceof Range)) return err('#VALUE!');
          if (r.rows === 1 && r.cols === 1) return (name === 'ROW' ? r.r1 : r.c1) + 1;
          return name === 'ROW' ? new Arr(Array.from({ length: r.rows }, (_, i) => [r.r1 + i + 1])) : new Arr([Array.from({ length: r.cols }, (_, i) => r.c1 + i + 1)]);
        }
        case 'ADDRESS': {
          const [r, c, kind] = [Math.trunc(num(0)), Math.trunc(num(1)), Math.trunc(num(2, 1))];
          if (r < 1 || c < 1 || kind < 1 || kind > 4) return err('#VALUE!');
          const [absR, absC] = [kind === 1 || kind === 2, kind === 1 || kind === 3];
          const on = has(4) ? `${quoteSheet(toText(this.single(ev(4))))}!` : '';
          if (has(3) && num(3) === 0) return `${on}R${absR ? r : `[${r}]`}C${absC ? c : `[${c}]`}`;
          return `${on}${absC ? '$' : ''}${colName(c - 1)}${absR ? '$' : ''}${r}`;
        }
        case 'INDIRECT': {
          const v = this.single(ev(0));
          if (isErr(v)) return v;
          const t = toText(v).trim();
          if (has(1) && num(1) === 0) {
            const m = /^(?:(.+)!)?R(\d+)C(\d+)(?::R(\d+)C(\d+))?$/i.exec(t);
            if (!m) return err('#REF!');
            const on = m[1] ? this.sheetIndex(m[1].replace(/^'|'$/g, ''), sheet) : sheet;
            return on < 0 ? err('#REF!') : new Range(on, +m[2] - 1, +m[3] - 1, +(m[4] ?? m[2]) - 1, +(m[5] ?? m[3]) - 1);
          }
          const ref = refAt(t, 0);
          if (ref && ref.end === t.length) return ref.v.sheetTo === undefined ? this.range(ref.v, sheet) : err('#REF!');
          const inTable = tableRefAt(t, 0);
          if (inTable && inTable.end === t.length) return this.tableRange(inTable.v);
          return t && this.table(t) ? this.tableRange({ table: t, part: 'data' }) : err('#REF!');
        }
        case 'OFFSET': {
          const r = ev(0);
          if (isErr(r)) return r;
          if (!(r instanceof Range)) return err('#VALUE!');
          const [dr, dc, h, w] = [num(1, 0), num(2, 0), num(3, r.rows), num(4, r.cols)].map(Math.trunc);
          if (!h || !w) return err('#REF!');
          const r1 = r.r1 + dr + (h < 0 ? h + 1 : 0);
          const c1 = r.c1 + dc + (w < 0 ? w + 1 : 0);
          return r1 < 0 || c1 < 0 ? err('#REF!') : new Range(r.sheet, r1, c1, r1 + Math.abs(h) - 1, c1 + Math.abs(w) - 1);
        }
        case 'INDEX': {
          const r = ev(0);
          if (isErr(r)) return r;
          const m = r instanceof Range ? null : this.mat(r);
          const [rows, cols] = r instanceof Range ? [r.rows, r.cols] : [m!.length, m![0].length];
          // INDEX(column, n) and INDEX(row, n) both pick the nth cell; 0 means the whole row or column
          const one = rows === 1 && args.length < 3;
          const [i, j] = one ? [1, Math.trunc(num(1, 0))] : [Math.trunc(num(1, 0)), Math.trunc(num(2, cols === 1 ? 1 : 0))];
          if (i < 0 || j < 0) return err('#VALUE!');
          if (i > rows || j > cols) return err('#REF!');
          const [r1, r2] = i ? [i - 1, i - 1] : [0, rows - 1];
          const [c1, c2] = j ? [j - 1, j - 1] : [0, cols - 1];
          if (r instanceof Range) return new Range(r.sheet, r.r1 + r1, r.c1 + c1, r.r1 + r2, r.c1 + c2);
          return new Arr(m!.slice(r1, r2 + 1).map((row) => row.slice(c1, c2 + 1)));
        }
        case 'XLOOKUP': {
          const key = this.single(ev(0));
          if (isErr(key)) return key;
          const look = ev(1);
          const ret = ev(2);
          if (isErr(look)) return look;
          if (isErr(ret)) return ret;
          const [lm, rm] = [this.mat(look), this.mat(ret)];
          const down = lm[0].length === 1;
          if (!down && lm.length !== 1) return err('#VALUE!');
          if ((down ? rm.length !== lm.length : rm[0].length !== lm[0].length) && !(lm.length === 1 && down)) return err('#VALUE!');
          const i = xmatch(lm.flat(), key, Math.trunc(num(4, 0)), Math.trunc(num(5, 1)));
          if (i < 0) return has(3) ? ev(3) : err('#N/A');
          if (ret instanceof Range) return down ? new Range(ret.sheet, ret.r1 + i, ret.c1, ret.r1 + i, ret.c2) : new Range(ret.sheet, ret.r1, ret.c1 + i, ret.r2, ret.c1 + i);
          return new Arr(down ? [rm[i]] : rm.map((row) => [row[i]]));
        }
        case 'MAXIFS':
        case 'MINIFS': {
          const target = ev(0);
          if (!(target instanceof Range)) return isErr(target) ? target : err('#VALUE!');
          const tests: { r: Range; ok: (v: CellValue) => boolean }[] = [];
          for (let i = 1; i + 1 < args.length; i += 2) {
            const r = ev(i);
            if (!(r instanceof Range) || r.rows !== target.rows || r.cols !== target.cols) return isErr(r) ? r : err('#VALUE!');
            tests.push({ r, ok: criterion(this.single(ev(i + 1))) });
          }
          const kept: CellValue[] = [];
          for (let r = 0; r < target.rows; r++) for (let c = 0; c < target.cols; c++) if (tests.every((t) => t.ok(this.value(t.r.sheet, t.r.r1 + r, t.r.c1 + c)))) kept.push(this.value(target.sheet, target.r1 + r, target.c1 + c));
          return this.call(name.slice(0, 3), [val(new Arr([kept.length ? kept : [null]]))], sheet);
        }
        case 'SHEET': {
          if (!args.length) return sheet + 1;
          const v = ev(0);
          const i = v instanceof Range ? v.sheet : this.sheetIndex(toText(this.single(v)), sheet);
          return i < 0 ? err('#N/A') : i + 1;
        }
        case 'SHEETS': {
          const n = args[0];
          if (n?.k === 'ref' && n.v.sheetTo !== undefined) return Math.abs(this.sheetIndex(n.v.sheetTo, 0) - this.sheetIndex(n.v.sheet, 0)) + 1;
          return n ? 1 : this.wb.sheets.length;
        }
        case 'AREAS':
          return ev(0) instanceof Range ? 1 : err('#VALUE!');
        case 'ISREF':
          return ev(0) instanceof Range || (args[0]?.k === 'ref' && !!args[0].v.sheetTo);
        case 'FORMULATEXT': {
          const r = ev(0);
          if (!(r instanceof Range)) return isErr(r) ? r : err('#VALUE!');
          const raw = this.raw(r.sheet, r.r1, r.c1);
          return raw.startsWith('=') ? raw : err('#N/A');
        }
        case 'HYPERLINK':
          return has(1) ? this.single(ev(1)) : this.single(ev(0));
        case 'CELL': {
          const what = toText(this.single(ev(0))).toLowerCase();
          const r = args.length > 1 ? ev(1) : this.here ? new Range(this.here.sheet, this.here.r, this.here.c, this.here.r, this.here.c) : null;
          if (!(r instanceof Range)) return isErr(r) ? r : err('#VALUE!');
          const v = this.value(r.sheet, r.r1, r.c1);
          if (what === 'address') return `${r.sheet === sheet ? '' : `${quoteSheet(this.wb.sheets[r.sheet].name)}!`}$${colName(r.c1)}$${r.r1 + 1}`;
          if (what === 'row') return r.r1 + 1;
          if (what === 'col') return r.c1 + 1;
          if (what === 'contents') return v;
          if (what === 'type') return v === null ? 'b' : typeof v === 'string' && !holdsDate(v) ? 'l' : 'v';
          if (what === 'filename') return `[Workbook.xlsx]${this.wb.sheets[r.sheet].name}`;
          return err('#VALUE!');
        }
        // SUBTOTAL leaves out rows a filter hides and other subtotals; AGGREGATE can leave out errors too
        case 'SUBTOTAL':
        case 'AGGREGATE': {
          const more = name === 'AGGREGATE';
          const code = Math.trunc(num(0));
          const fn = SUBTOTALS[(more ? code : code % 100) - 1];
          if (!fn || (!more && (code % 100 > 11 || code > 111))) return err('#VALUE!');
          const option = more ? Math.trunc(num(1, 0)) : 1;
          const withK = more && code >= 14;
          const [skipHidden, skipErrors, skipNested] = [!more || [1, 3, 5, 7].includes(option), [2, 3, 6, 7].includes(option), option <= 3];
          const kept: CellValue[] = [];
          for (const n of args.slice(more ? 2 : 1, withK ? 3 : undefined)) {
            const a = this.eval(n, sheet);
            if (isErr(a)) return a;
            if (!(a instanceof Range)) {
              if (!withK) return err('#VALUE!');
              kept.push(...this.mat(a).flat().filter((v) => !(skipErrors && isErr(v))));
              continue;
            }
            const hidden = skipHidden ? this.hiddenRows(a.sheet) : null;
            for (let i = a.r1; i <= a.r2; i++) {
              if (hidden?.has(i)) continue;
              for (let j = a.c1; j <= a.c2; j++) {
                if (skipNested && /^=\s*(SUBTOTAL|AGGREGATE)\s*\(/i.test(this.raw(a.sheet, i, j))) continue;
                const v = this.value(a.sheet, i, j);
                if (!(skipErrors && isErr(v))) kept.push(v);
              }
            }
          }
          return this.call(fn, [val(new Arr([kept.length ? kept : [null]])), ...(withK ? [args[3]] : [])], sheet);
        }
      }
      // A function in EACH whose list is now single: the rest of call works it out with the values already known
      if (each.length) this.reuse = args;
      return undefined;
    } catch (e) {
      if (isErr(e)) return e;
      throw e;
    }
  }

  // GROUPBY(rows, values, function, …) and PIVOTBY(rows, columns, values, function, …): a summary with a total line
  private groupBy(pivot: boolean, args: Node[], sheet: number): Evaluated {
    const k = pivot ? 1 : 0;
    const need = (i: number) => this.mat(this.eval(args[i] ?? { k: 'err', v: '#VALUE!' }, sheet));
    const option = (i: number, fallback: number) => {
      const n = i < args.length && !isEmpty(args[i]) ? toNumber(this.single(this.eval(args[i], sheet))) : fallback;
      return isErr(n) ? fallback : Math.trunc(n);
    };
    let rows = need(0);
    let across = pivot ? need(1) : rows.map((): CellValue[] => ['']);
    let values = need(1 + k);
    const f = args[2 + k] ? this.eval(args[2 + k], sheet) : null;
    if (!(f instanceof Lambda)) return isErr(f) ? f : err('#VALUE!');
    if (rows.length !== values.length || across.length !== values.length) return err('#VALUE!');
    // Headers are taken as such when the first value is text and the next a number, unless told
    const headers = option(3 + k, typeof values[0]?.[0] === 'string' && typeof values[1]?.[0] === 'number' ? 1 : 0);
    const heads = headers === 1 || headers === 3 ? { rows: rows[0], values: values[0] } : null;
    if (heads) {
      rows = rows.slice(1);
      across = across.slice(1);
      values = values.slice(1);
    }
    const total = option(4 + k, 1);
    const order = option(5 + k, 1);
    const keyOf = (line: CellValue[]) => line.map((v) => toText(v).toLowerCase()).join('\u0001');
    const groups = (lines: CellValue[][]) => {
      const seen = new Map<string, CellValue[]>();
      for (const l of lines) if (!seen.has(keyOf(l))) seen.set(keyOf(l), l);
      return [...seen.values()].sort((a, b) => a.reduce<number>((d, v, i) => d || compareValues(v, b[i]), 0));
    };
    const rowKeys = groups(rows);
    const colKeys = groups(across);
    const cell = (rk: CellValue[] | null, ck: CellValue[] | null, v: number): CellValue => {
      const kept = values.flatMap((row, i) => ((!rk || keyOf(rows[i]) === keyOf(rk)) && (!ck || keyOf(across[i]) === keyOf(ck)) ? [[row[v]]] : []));
      return kept.length ? this.single(f.run([new Arr(kept)])) : '';
    };
    const line = (rk: CellValue[] | null) => [...colKeys.flatMap((ck) => values[0].map((_, v) => cell(rk, ck, v))), ...(pivot && total ? values[0].map((_, v) => cell(rk, null, v)) : [])];
    let body = rowKeys.map((rk) => [...rk, ...line(rk)]);
    if (Math.abs(order) > 1 || order < 0) body = body.sort((a, b) => compareValues(a[Math.abs(order) - 1] ?? null, b[Math.abs(order) - 1] ?? null) * Math.sign(order));
    const lead = (text: CellValue): CellValue[] => rows[0].map((_, i) => (i ? '' : text));
    const out: CellValue[][] = [];
    if (pivot) out.push([...lead(''), ...colKeys.flatMap((ck) => values[0].map(() => ck.map(toText).join(' '))), ...(total ? values[0].map(() => 'Total') : [])]);
    else if (heads && headers === 3) out.push([...heads.rows, ...heads.values]);
    out.push(...body);
    if (total) out.splice(total < 0 ? out.length - body.length : out.length, 0, [...lead('Total'), ...line(null)]);
    return new Arr(out);
  }

}

const isEmpty = (n: Node | undefined) => n?.k === 'val' && !!n.empty;

// What SUBTOTAL and AGGREGATE's first number stands for
const SUBTOTALS = ['AVERAGE', 'COUNT', 'COUNTA', 'MAX', 'MIN', 'PRODUCT', 'STDEV.S', 'STDEV.P', 'SUM', 'VAR.S', 'VAR.P', 'MEDIAN', 'MODE.SNGL', 'LARGE', 'SMALL', 'PERCENTILE.INC', 'QUARTILE.INC', 'PERCENTILE.EXC', 'QUARTILE.EXC'];
// Functions worked out in workbookCall, and those in call's own list
const OWN = new Set('IF SWITCH CHOOSE TRUE FALSE LET LAMBDA ISOMITTED MAP REDUCE SCAN BYROW BYCOL MAKEARRAY GROUPBY PIVOTBY ROW COLUMN ADDRESS INDIRECT OFFSET INDEX XLOOKUP MAXIFS MINIFS SHEET SHEETS AREAS ISREF FORMULATEXT HYPERLINK CELL SUBTOTAL AGGREGATE'.split(' '));
const CORE = `SUM AVERAGE MIN MAX COUNT MEDIAN STDEV STDEV.S PRODUCT QUARTILE QUARTILE.INC PERCENTILE PERCENTILE.INC COUNTA COUNTBLANK ROUND ROUNDUP ROUNDDOWN ABS INT SQRT MOD IFS IFERROR IFNA AND OR NOT
  SUMIF AVERAGEIF COUNTIF SUMIFS AVERAGEIFS COUNTIFS VLOOKUP HLOOKUP MATCH TRIM CLEAN UPPER LOWER PROPER LEN LEFT RIGHT MID FIND SEARCH SUBSTITUTE CONCAT CONCATENATE TEXTJOIN EXACT VALUE TEXT ISBLANK ISNUMBER ISTEXT
  ISERROR ISNA ISFORMULA ROWS COLUMNS FILTER UNIQUE SORT SORTBY SEQUENCE FORECAST FORECAST.LINEAR SLOPE INTERCEPT SUMPRODUCT`.split(/\s+/);
export const SHEET_FUNCTIONS = [...new Set([...CORE, ...OWN, ...MORE_FUNCTIONS])].sort();
// The functions by the groups Excel's Formulas tab has, for the ribbon; whatever fits none of them is maths
const GROUPS: [string, RegExp][] = [
  ['Logical', /^(IF|IFS|IFERROR|IFNA|AND|OR|NOT|XOR|SWITCH|LET|LAMBDA|TRUE|FALSE|MAP|REDUCE|SCAN|BYROW|BYCOL|MAKEARRAY|ISOMITTED)$/],
  ['Lookup & reference', /^([XVH]?LOOKUP|X?MATCH|INDEX|INDIRECT|OFFSET|CHOOSE(COLS|ROWS)?|FILTER|UNIQUE|SORT(BY)?|ROWS?|COLUMNS?|ADDRESS|AREAS|TRANSPOSE|[HV]STACK|TAKE|DROP|EXPAND|TO(COL|ROW)|WRAP(COLS|ROWS)|GROUPBY|PIVOTBY|FORMULATEXT|HYPERLINK)$/],
  ['Date & time', /^(DATE(DIF|VALUE)?|DAYS?|DAYS360|E(DATE|OMONTH)|HOUR|MINUTE|SECOND|MONTH|YEAR(FRAC)?|NOW|TODAY|TIME(VALUE)?|WEEK(DAY|NUM)|ISOWEEKNUM|WORKDAY(\.INTL)?|NETWORKDAYS(\.INTL)?)$/],
  ['Text', /^(TEXT.*|TRIM|CLEAN|UPPER|LOWER|PROPER|(LEN|LEFT|RIGHT|MID|FIND|SEARCH|REPLACE)B?|SUBSTITUTE|CONCAT(ENATE)?|EXACT|VALUE(TOTEXT)?|(UNI)?(CHAR|CODE)|UNICODE|REPT|FIXED|DOLLAR|NUMBERVALUE|T|REGEX.*|ARRAYTOTEXT|ENCODEURL|ASC|DBCS|JIS)$/],
  ['Financial', /^(ACCRINTM?|AMOR.*|COUP.*|CUM.*|DB|DDB|DISC|DOLLAR(DE|FR)|M?DURATION|EFFECT|NOMINAL|FV(SCHEDULE)?|INTRATE|[IP]PMT|PMT|[MX]?IRR|ISPMT|NPER|X?NPV|ODD[FL].*|PDURATION|PRICE.*|PV|RATE|RECEIVED|RRI|SLN|SYD|TBILL.*|VDB|YIELD.*)$/],
  ['Statistics', /^(AVE.*|COUNT.*|MAX.*|MIN(A|IFS)?|MEDIAN|MODE.*|STD.*|VAR.*|LARGE|SMALL|RANK.*|PERCENT(ILE|RANK).*|QUARTILE.*|CORREL|COVAR.*|FORECAST.*|TREND|GROWTH|LINEST|LOGEST|SLOPE|INTERCEPT|RSQ|STEYX|FREQUENCY|(GEO|HAR|TRIM)MEAN|DEVSQ|SKEW.*|KURT|PEARSON|FISHER.*|PERMUT.*|PROB|STANDARDIZE|GAUSS|PHI|GAMMA.*|CONFIDENCE.*|CRITBINOM|(BETA|BINOM|NEGBINOM|CHI|CHISQ|EXPON|F|T|Z|HYPGEOM|LOG|LOGNORM|NORM|NORMS|POISSON|WEIBULL)\.?(S\.)?(DIST|INV|TEST).*|WEIBULL|POISSON)$/],
  ['Information', /^(IS(BLANK|ERR|ERROR|EVEN|ODD|FORMULA|LOGICAL|NA|NONTEXT|NUMBER|REF|TEXT)|N|NA|TYPE|ERROR\.TYPE|CELL|SHEETS?)$/],
  ['Engineering', /^(IM.*|BESSEL.*|BIT.*|(BIN|DEC|HEX|OCT)2.*|COMPLEX|CONVERT|DELTA|ERF.*|GESTEP)$/],
  ['Database', /^D(AVERAGE|COUNTA?|GET|MAX|MIN|PRODUCT|STDEVP?|SUM|VARP?)$/],
];
export const FUNCTION_GROUPS: [string, string[]][] = [
  ...GROUPS.map(([name], i): [string, string[]] => [name, SHEET_FUNCTIONS.filter((f) => GROUPS.findIndex(([, re]) => re.test(f)) === i)]),
  ['Maths', SHEET_FUNCTIONS.filter((f) => !GROUPS.some(([, re]) => re.test(f)))],
];
const isFunction = (name: string) => CORE.includes(name) || OWN.has(name) || isMoreFunction(name);
// Which arguments may be a list, with an answer for each, by how many arguments there are
const from = (first: number) => (n: number) => Array.from({ length: Math.max(0, Math.ceil((n - first) / 2)) }, (_, i) => first + i * 2);
const EACH: Record<string, (n: number) => number[]> = {
  MATCH: () => [0], VLOOKUP: () => [0, 2], HLOOKUP: () => [0, 2], XLOOKUP: () => [0], INDEX: () => [1, 2], CHOOSE: () => [0], SWITCH: () => [0], FORECAST: () => [0], 'FORECAST.LINEAR': () => [0],
  COUNTIF: () => [1], SUMIF: () => [1], AVERAGEIF: () => [1], COUNTIFS: from(1), SUMIFS: from(2), AVERAGEIFS: from(2), MAXIFS: from(2), MINIFS: from(2),
  PERCENTILE: () => [1], 'PERCENTILE.INC': () => [1], QUARTILE: () => [1], 'QUARTILE.INC': () => [1],
};

// ---------- Showing values ----------

// Functions of single values, applied cell by cell when given a range
const LIFTED = new Set(['LEN', 'TRIM', 'CLEAN', 'UPPER', 'LOWER', 'PROPER', 'LEFT', 'RIGHT', 'MID', 'FIND', 'SEARCH', 'SUBSTITUTE', 'VALUE', 'TEXT', 'EXACT', 'ISNUMBER', 'ISTEXT', 'ISBLANK', 'ISERROR', 'ISNA', 'ROUND', 'ROUNDUP', 'ROUNDDOWN', 'ABS', 'INT', 'SQRT', 'MOD', 'IFERROR', 'IFNA', 'NOT']);

export const isError = isErr;

// ---------- Marking ----------

// A check is a formula run against the finished workbook (as if on its first sheet) and the value it should give.
// Numbers match within a small tolerance; text ignores case and outer spaces; "a|b" accepts either
export function checkSheet(wb: Workbook, formula: string, expected: string): { passed: boolean; actual: string } {
  const v = new Calc(wb).result(formula.startsWith('=') ? formula : `=${formula}`, 0);
  const actual = isErr(v) ? v.code : toText(v);
  const passed = expected.split('|').some((want) => {
    const n = parseNumber(want);
    if (n !== null && typeof v === 'number') return Math.abs(v - n) <= 0.005 + Math.abs(n) * 0.0005;
    return actual.trim().toLowerCase() === want.trim().toLowerCase();
  });
  return { passed, actual };
}

// ---------- Changing the workbook ----------

// A copy of the workbook with some of one sheet's cells changed; an empty string clears a cell
export function setCells(wb: Workbook, sheet: number, updates: Record<string, string>): Workbook {
  const cells = { ...wb.sheets[sheet].cells };
  for (const [a, raw] of Object.entries(updates)) {
    if (raw === '') delete cells[a];
    else cells[a] = raw;
  }
  return { ...wb, sheets: wb.sheets.map((s, i) => (i === sheet ? { ...s, cells } : s)) };
}

// Rows or columns inserted (count > 0) or deleted (count < 0) on one sheet. Cells move, and every formula in the
// workbook follows the cells it pointed at; references to deleted cells become #REF!
export function shiftCells(wb: Workbook, sheet: number, axis: 'row' | 'col', at: number, count: number): Workbook {
  const n = Math.abs(count);
  const target = wb.sheets[sheet].name.toLowerCase();
  const movePoint = (p: number): number | null => {
    if (count > 0) return p >= at ? p + count : p;
    if (p < at) return p;
    return p >= at + n ? p - n : null;
  };
  const moveSpan = (p1: number, p2: number): [number, number] | null => {
    if (count > 0) return [movePoint(p1)!, movePoint(p2)!];
    const a = p1 < at ? p1 : p1 >= at + n ? p1 - n : at;
    const b = p2 < at ? p2 : p2 >= at + n ? p2 - n : at - 1;
    return b < a ? null : [a, b];
  };
  const fixFormula = (raw: string, onSheet: number) =>
    rewriteRefs(raw, (ref) => {
      const pointsHere = ref.sheet === undefined ? onSheet === sheet : ref.sheet.toLowerCase() === target;
      if (!pointsHere || ref.sheetTo !== undefined || (ref.rows && axis === 'col')) return ref;
      const key = axis === 'row' ? 'r' : 'c';
      const a = ref.a[key];
      if (a === null) return ref; // whole columns stretch across inserted and deleted rows
      if (!ref.b) {
        const moved = movePoint(a);
        return moved === null ? null : { ...ref, a: { ...ref.a, [key]: moved } };
      }
      const span = moveSpan(a, ref.b[key] as number);
      if (!span) return null;
      return { ...ref, a: { ...ref.a, [key]: span[0] }, b: { ...ref.b, [key]: span[1] } };
    });

  // A range on the changed sheet (a table, filter, rule or chart) stretches or shrinks with the rows or columns
  const fixRange = (ref: string): string | null => {
    const r = parseRange(ref);
    if (!r) return ref;
    const [p1, p2] = axis === 'row' ? [r.r1, r.r2] : [r.c1, r.c2];
    const span = moveSpan(p1, p2);
    if (!span) return null;
    return rangeText(axis === 'row' ? { ...r, r1: span[0], r2: span[1] } : { ...r, c1: span[0], c2: span[1] });
  };
  const keep = <T extends { ref: string }>(xs: T[] | undefined) => xs?.flatMap((x) => {
    const ref = fixRange(x.ref);
    return ref ? [{ ...x, ref }] : [];
  });
  return {
    ...wb,
    ...(wb.names && { names: Object.fromEntries(Object.entries(wb.names).map(([n, ref]) => [n, fixFormula(`=${ref}`, -1).slice(1)])) }),
    sheets: wb.sheets.map((s, i) => {
      if (i === sheet) {
        const filterRef = s.filter ? fixRange(s.filter.ref) : null;
        s = { ...s, tables: keep(s.tables), conditional: keep(s.conditional), charts: keep(s.charts), filter: s.filter && filterRef ? { ...s.filter, ref: filterRef } : undefined, validation: keep(s.validation) };
        const hidden = axis === 'row' ? 'hiddenRows' : 'hiddenCols';
        if (s[hidden]?.length) s = { ...s, [hidden]: s[hidden]!.flatMap((x) => movePoint(x) ?? []) };
      }
      const cells: Record<string, string> = {};
      for (const [a, raw] of Object.entries(s.cells)) {
        const fixed = fixFormula(raw, i);
        const p = parseAddr(a)!;
        if (i !== sheet) {
          cells[a] = fixed;
          continue;
        }
        const moved = movePoint(axis === 'row' ? p.r : p.c);
        if (moved === null) continue;
        cells[axis === 'row' ? cellAddr(moved, p.c) : cellAddr(p.r, moved)] = fixed;
      }
      const moveLooks = <T,>(looks: Record<string, T> | undefined): Record<string, T> | undefined => looks
        ? Object.fromEntries(
            Object.entries(looks).flatMap(([a, f]): [string, T][] => {
              const p = parseAddr(a)!;
              if (i !== sheet) return [[a, f]];
              const moved = movePoint(axis === 'row' ? p.r : p.c);
              return moved === null ? [] : [[axis === 'row' ? cellAddr(moved, p.c) : cellAddr(p.r, moved), f]];
            })
          )
        : undefined;
      // A PivotTable's source range follows its sheet
      const from = s.pivot && s.pivot.source.toLowerCase() === target ? fixRange(s.pivot.ref) : null;
      return { ...s, cells, formats: moveLooks(s.formats), ...(s.styles && { styles: moveLooks(s.styles) }), ...(s.notes && { notes: moveLooks(s.notes) }), ...(from && { pivot: { ...s.pivot!, ref: from } }) };
    }),
  };
}

// Rows of one sheet rearranged: row order[i] (counted from `from`) ends up at position i. Formulas move with
// their rows, their relative references with them, as when Excel sorts. Rows past the end of order are cleared.
export function reorderRows(wb: Workbook, sheet: number, from: number, order: number[], total: number): Workbook {
  const s = wb.sheets[sheet];
  const cells: Record<string, string> = {};
  // Where each row goes, worked out once, so a sheet of hundreds of rows sorts at once
  const to = new Map(order.map((src, i) => [from + src, from + i]));
  const inside = (r: number) => r >= from && r < from + total;
  for (const [a, raw] of Object.entries(s.cells)) {
    const p = parseAddr(a)!;
    if (!inside(p.r)) cells[a] = raw;
    else if (to.has(p.r)) cells[cellAddr(to.get(p.r)!, p.c)] = shiftFormula(raw, to.get(p.r)! - p.r, 0);
  }
  const moveLooks = <T,>(looks: Record<string, T>): Record<string, T> => {
    const out: Record<string, T> = {};
    for (const [a, look] of Object.entries(looks)) {
      const p = parseAddr(a)!;
      if (!inside(p.r)) out[a] = look;
      else if (to.has(p.r)) out[cellAddr(to.get(p.r)!, p.c)] = look;
    }
    return out;
  };
  return { ...wb, sheets: wb.sheets.map((x, i) => (i === sheet ? { ...x, cells, formats: moveLooks(s.formats ?? {}), ...(s.styles && { styles: moveLooks(s.styles) }), ...(s.notes && { notes: moveLooks(s.notes) }) } : x)) };
}

// A sheet renamed, with every formula that points at it following
export function renameSheetIn(wb: Workbook, i: number, name: string): Workbook {
  const old = wb.sheets[i].name.toLowerCase();
  const to = (n?: string) => (n?.toLowerCase() === old ? name : n);
  const fix = (raw: string) => rewriteRefs(raw, (ref) => (ref.sheet?.toLowerCase() === old || ref.sheetTo?.toLowerCase() === old ? { ...ref, sheet: to(ref.sheet), ...(ref.sheetTo !== undefined && { sheetTo: to(ref.sheetTo) }) } : ref));
  return { ...wb, ...(wb.names && { names: Object.fromEntries(Object.entries(wb.names).map(([n, ref]) => [n, fix(`=${ref}`).slice(1)])) }), sheets: wb.sheets.map((s, j) => ({ ...s, ...(j === i && { name }), ...(s.pivot && { pivot: { ...s.pivot, source: to(s.pivot.source)! } }), cells: Object.fromEntries(Object.entries(s.cells).map(([a, raw]) => [a, raw.startsWith('=') ? fix(raw) : raw])) })) };
}

// A sheet name that isn't taken yet: "Pivot", "Pivot (2)"...
export function freeSheetName(wb: Workbook, wanted: string): string {
  const base = wanted.replace(/[\\/?*[\]:!']/g, ' ').trim().slice(0, 28) || 'Sheet';
  const taken = new Set(wb.sheets.map((s) => s.name.toLowerCase()));
  if (!taken.has(base.toLowerCase())) return base;
  for (let i = 2; ; i++) if (!taken.has(`${base} (${i})`.toLowerCase())) return `${base} (${i})`;
}
