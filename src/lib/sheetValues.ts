import { dateNumber, dateSerial } from './sheetDates';

/**
 * What a spreadsheet cell can be worth, and how Excel reads, compares and converts it. Shared by the formula engine
 * (spreadsheet.ts) and its functions (sheetFunctions.ts).
 */

export class SheetError {
  constructor(public code: string) {}
  toString() {
    return this.code;
  }
}

export type CellValue = number | string | boolean | null | SheetError;

export const err = (code: string) => new SheetError(code);
export const isErr = (v: unknown): v is SheetError => v instanceof SheetError;

const NUMBER = /^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i;
const GROUPED = /^[-+]?\d{1,3}(,\d{3})+(\.\d+)?$/;

// A number typed or held as text: plain, with thousands commas, a currency sign or a percent sign
export function parseNumber(text: string): number | null {
  let s = text.trim();
  if (!s) return null;
  let scale = 1;
  if (s.endsWith('%')) {
    scale = 0.01;
    s = s.slice(0, -1).trim();
  }
  s = s.replace(/^([-+]?)[£$€]/, '$1');
  if (NUMBER.test(s)) return Number(s) * scale;
  if (GROUPED.test(s)) return Number(s.replace(/,/g, '')) * scale;
  return null;
}

export function formatGeneral(n: number): string {
  if (!Number.isFinite(n)) return '#NUM!';
  if (Number.isInteger(n)) return String(n);
  return String(Number(n.toPrecision(11)));
}

export function toText(v: CellValue): string {
  if (v === null) return '';
  if (typeof v === 'boolean') return v ? 'TRUE' : 'FALSE';
  if (typeof v === 'number') return formatGeneral(v);
  return String(v);
}

export function toNumber(v: CellValue): number | SheetError {
  if (isErr(v)) return v;
  if (v === null) return 0;
  if (typeof v === 'number') return v;
  if (typeof v === 'boolean') return v ? 1 : 0;
  // A date or time held as text counts as Excel's day number
  const n = parseNumber(v) ?? (v.trim() ? dateSerial(v) : null);
  return n === null ? err('#VALUE!') : n;
}

export function toBool(v: CellValue): boolean | SheetError {
  if (isErr(v)) return v;
  if (typeof v === 'boolean') return v;
  if (v === null) return false;
  if (typeof v === 'number') return v !== 0;
  const upper = v.toUpperCase();
  if (upper === 'TRUE') return true;
  if (upper === 'FALSE') return false;
  return err('#VALUE!');
}

// Excel's ordering for comparisons: numbers, then text (ignoring case), then TRUE/FALSE; blank is 0 or ""
export function compareValues(a: CellValue, b: CellValue): number {
  const rank = (v: CellValue) => (typeof v === 'number' ? 0 : typeof v === 'string' ? 1 : 2);
  if (a === null) a = typeof b === 'string' ? '' : typeof b === 'boolean' ? false : 0;
  if (b === null) b = typeof a === 'string' ? '' : typeof a === 'boolean' ? false : 0;
  // A date against a number: by its day number
  if (typeof a === 'string' && typeof b === 'number') a = dateNumber(a) ?? a;
  else if (typeof b === 'string' && typeof a === 'number') b = dateNumber(b) ?? b;
  if (rank(a) !== rank(b)) return rank(a) - rank(b);
  if (typeof a === 'string') return a.toLowerCase().localeCompare(String(b).toLowerCase());
  return Number(a) - Number(b);
}

const wildcard = (pattern: string) =>
  new RegExp(
    `^${pattern.replace(/~([*?])|([*?])|[.+^${}()|[\]\\]/g, (m, escaped, wild) => (escaped ? `\\${escaped}` : wild === '*' ? '.*' : wild === '?' ? '.' : `\\${m}`))}$`,
    'is'
  );

// SUMIF-style criteria: 5, ">100", "<>North", "Nor*", "" (blank)
export function criterion(c: CellValue): (v: CellValue) => boolean {
  if (isErr(c)) return (v) => isErr(v) && v.code === c.code;
  if (typeof c === 'number') return (v) => (typeof v === 'number' ? v === c : typeof v === 'string' && (parseNumber(v) ?? dateNumber(v)) === c);
  if (typeof c === 'boolean') return (v) => v === c;
  const text = toText(c);
  const m = /^(<=|>=|<>|<|>|=)?([\s\S]*)$/.exec(text)!;
  const op = m[1] ?? '=';
  const target = m[2];
  const n = parseNumber(target);
  // Dates match however each is written, and compare as dates
  const day = n === null ? dateNumber(target.trim()) : null;
  if (op === '=' || op === '<>') {
    let test: (v: CellValue) => boolean;
    if (target === '') test = (v) => v === null || v === '';
    else if (n !== null) test = (v) => (typeof v === 'number' ? v === n : typeof v === 'string' && v.trim() !== '' && parseNumber(v) === n);
    else {
      const re = wildcard(target);
      test = (v) => (typeof v === 'string' && (re.test(v) || (day !== null && dateNumber(v) === day))) || (typeof v === 'number' && v === day) || (typeof v === 'boolean' && re.test(toText(v))) || (isErr(v) && re.test(v.code));
    }
    return op === '=' ? test : (v) => !test(v);
  }
  const cmp = (v: CellValue) => {
    if (n !== null || day !== null) {
      const at = typeof v === 'number' ? v : typeof v === 'string' ? dateNumber(v) : null;
      return at === null ? NaN : at - (n ?? day)!;
    }
    return typeof v === 'string' ? v.toLowerCase().localeCompare(target.toLowerCase()) : NaN;
  };
  return (v) => {
    const d = cmp(v);
    if (Number.isNaN(d)) return false;
    return op === '<' ? d < 0 : op === '>' ? d > 0 : op === '<=' ? d <= 0 : d >= 0;
  };
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// A date typed any common way, as Corprax holds dates (YYYY-MM-DD): 14/03/2026, 14-03-2026, 14 Mar 2026, Mar 14 2026,
// 2026-03-14, 14.03.26
export function dateText(text: string): string | null {
  const t = text.trim();
  const mon = (m: string) => MONTHS.findIndex((x) => x.toLowerCase() === m.slice(0, 3).toLowerCase()) + 1;
  const iso = (y: number, m: number, d: number) => {
    if (y < 100) y += 2000;
    const dt = new Date(Date.UTC(y, m - 1, d));
    return m >= 1 && m <= 12 && dt.getUTCDate() === d ? dt.toISOString().slice(0, 10) : null;
  };
  let m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(t);
  if (m) return iso(+m[1], +m[2], +m[3]);
  m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/.exec(t);
  if (m) return iso(+m[3], +m[2], +m[1]);
  m = /^(\d{1,2})[\s-]+([A-Za-z]{3,9})[\s-,]+(\d{2,4})$/.exec(t);
  if (m && mon(m[2])) return iso(+m[3], mon(m[2]), +m[1]);
  m = /^([A-Za-z]{3,9})\s+(\d{1,2}),?\s+(\d{2,4})$/.exec(t);
  if (m && mon(m[1])) return iso(+m[3], mon(m[1]), +m[2]);
  return null;
}

// A grid as ARRAYTOTEXT writes it
export const matrixText = (m: CellValue[][], strict: boolean) =>
  strict ? `{${m.map((row) => row.map((v) => (typeof v === 'string' ? `"${v.replace(/"/g, '""')}"` : toText(v))).join(',')).join(';')}}` : m.flat().map(toText).join(', ');
