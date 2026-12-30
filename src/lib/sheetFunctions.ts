import * as formulajs from '@formulajs/formulajs';
import { CellValue, SheetError, compareValues, criterion, dateText, matrixText, parseNumber, toBool, toNumber, toText } from './sheetValues';
import { DAY_MS, dateSerial, holdsDate, serialParts, serialText } from './sheetDates';

/**
 * The rest of Excel's functions, beside the everyday ones worked out in spreadsheet.ts: text, dates, statistics,
 * lookups on arrays, arrays, databases, finance, engineering. The distributions, complex numbers, conversions and loans
 * come from Formula.js (MIT); the others are written here. Each takes its arguments as grids of values and gives back a
 * value or a grid; an error is thrown as a SheetError. Functions that need the workbook itself (OFFSET, INDIRECT, LET,
 * LAMBDA…) are in spreadsheet.ts.
 */

export interface Arg {
  v: CellValue[][];
  // From a range or an array rather than a single typed value
  grid: boolean;
  // Left empty, as the fourth argument of XLOOKUP(a,b,c,,-1)
  empty?: boolean;
}
type Out = CellValue | CellValue[][];

const fail = (code: string): never => {
  throw new SheetError(code);
};
const isErr = (v: unknown): v is SheetError => v instanceof SheetError;
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const mean = (xs: number[]) => (xs.length ? sum(xs) / xs.length : fail('#DIV/0!'));
const devsq = (xs: number[]) => {
  const m = mean(xs);
  return sum(xs.map((x) => (x - m) ** 2));
};
const transpose = <T,>(m: T[][]): T[][] => (m[0] ?? []).map((_, j) => m.map((row) => row[j]));
const finite = (n: number) => (Number.isFinite(n) ? n : fail('#NUM!'));

// Numbers out of a grid as Excel's statistics take them: text, blanks and TRUE/FALSE don't count, an error does. Dates
// count as numbers, except in a mixed block, where the numbers are what's meant
export function pullNumbers(a: Arg): { ns: number[]; dates: boolean } {
  const ns: number[] = [];
  const ds: number[] = [];
  for (const row of a.v)
    for (const v of row) {
      if (isErr(v)) throw v;
      if (typeof v === 'number') ns.push(v);
      else if (typeof v === 'string' && holdsDate(v)) ds.push(dateSerial(v)!);
      else if (!a.grid && !a.empty) {
        const n = toNumber(v);
        if (isErr(n)) throw n;
        ns.push(n);
      } else if (a.empty) ns.push(0);
    }
  return ns.length ? { ns, dates: false } : { ns: ds, dates: ds.length > 0 };
}

export class Args {
  // Whether the numbers last taken were dates, so their largest, smallest or average is shown as one
  dates = false;
  constructor(public a: Arg[]) {}
  get length() {
    return this.a.length;
  }
  has(i: number) {
    return i < this.a.length && !this.a[i].empty;
  }
  // One value, an error left as it is
  raw(i: number): CellValue {
    const m = this.a[i]?.v;
    if (!m) return fail('#VALUE!');
    if (m.length !== 1 || m[0].length !== 1) return fail('#VALUE!');
    return m[0][0];
  }
  one(i: number): CellValue {
    const v = this.raw(i);
    if (isErr(v)) throw v;
    return v;
  }
  n(i: number, fallback?: number): number {
    if (!this.has(i) && fallback !== undefined) return fallback;
    const n = toNumber(this.one(i));
    if (isErr(n)) throw n;
    return n;
  }
  int(i: number, fallback?: number) {
    return Math.trunc(this.n(i, fallback));
  }
  t(i: number, fallback?: string): string {
    if (!this.has(i) && fallback !== undefined) return fallback;
    return toText(this.one(i));
  }
  b(i: number, fallback?: boolean): boolean {
    if (!this.has(i) && fallback !== undefined) return fallback;
    const b = toBool(this.one(i));
    if (isErr(b)) throw b;
    return b;
  }
  d(i: number): number {
    return dateSerial(this.one(i)) ?? fail('#VALUE!');
  }
  m(i: number): CellValue[][] {
    return this.a[i]?.v ?? fail('#VALUE!');
  }
  flat(i: number): CellValue[] {
    return this.m(i).flat();
  }
  // Numbers of one argument, or of every argument from one on
  nums(i: number): number[] {
    const { ns, dates } = pullNumbers(this.a[i] ?? fail('#VALUE!'));
    this.dates = dates;
    return ns;
  }
  all(from = 0): number[] {
    const got = this.a.slice(from).map(pullNumbers);
    this.dates = got.some((g) => g.dates);
    return got.flatMap((g) => g.ns);
  }
  // Every cell a number, for matrices
  matrix(i: number): number[][] {
    return this.m(i).map((row) => row.map((v) => (typeof v === 'number' ? v : typeof v === 'string' && holdsDate(v) ? dateSerial(v)! : isErr(v) ? fail(v.code) : fail('#VALUE!'))));
  }
  // The rows where both of two arguments are numbers
  pairs(i: number, j: number): [number[], number[]] {
    const x = this.flat(i);
    const y = this.flat(j);
    if (x.length !== y.length) fail('#N/A');
    const bad = [...x, ...y].find(isErr);
    if (bad) throw bad;
    const num = (v: CellValue) => (typeof v === 'number' ? v : typeof v === 'string' && holdsDate(v) ? dateSerial(v) : null);
    const kept = x.flatMap((v, k): [number, number][] => (num(v) !== null && num(y[k]) !== null ? [[num(v)!, num(y[k])!]] : []));
    return [kept.map((p) => p[0]), kept.map((p) => p[1])];
  }
  asDate(n: number): CellValue {
    return this.dates && n >= 1 ? serialText(n) : n;
  }
}
type Fn = (a: Args) => Out;

// ---------- Statistics' building blocks ----------

const sorted = (xs: number[]) => [...xs].sort((a, b) => a - b);
const variance = (xs: number[], sample: boolean) => (xs.length < (sample ? 2 : 1) ? fail('#DIV/0!') : devsq(xs) / (xs.length - (sample ? 1 : 0)));
// AVERAGEA and the like: text counts as 0 and TRUE as 1
const withText = (a: Args) =>
  a.a.flatMap((arg) =>
    arg.v.flat().flatMap((v): number[] => {
      if (isErr(v)) throw v;
      if (v === null) return [];
      if (typeof v === 'number') return [v];
      if (typeof v === 'boolean') return [v ? 1 : 0];
      return holdsDate(v) ? [dateSerial(v)!] : arg.grid ? [0] : [a.n(a.a.indexOf(arg))];
    })
  );
const percentileExc = (xs: number[], k: number) => {
  const s = sorted(xs);
  const pos = k * (s.length + 1);
  if (!s.length || pos < 1 || pos > s.length) return fail('#NUM!');
  const lo = Math.floor(pos);
  return s[lo - 1] + (pos - lo) * ((s[lo] ?? s[lo - 1]) - s[lo - 1]);
};
const percentRank = (xs: number[], x: number, digits: number, exc: boolean) => {
  const s = sorted(xs);
  if (!s.length || x < s[0] || x > s[s.length - 1]) return fail('#N/A');
  const below = s.filter((v) => v < x).length;
  let at = below;
  if (s[below] !== x) at = below - 1 + (x - s[below - 1]) / (s[below] - s[below - 1]);
  const p = exc ? (at + 1) / (s.length + 1) : s.length === 1 ? 1 : at / (s.length - 1);
  return Math.floor(Number((p * 10 ** digits).toPrecision(13))) / 10 ** digits;
};
const modes = (xs: number[]) => {
  const counts = new Map<number, number>();
  for (const x of xs) counts.set(x, (counts.get(x) ?? 0) + 1);
  const most = Math.max(...counts.values());
  return !xs.length || most < 2 ? fail('#N/A') : [...counts].filter(([, n]) => n === most).map(([x]) => x);
};
const covariance = ([x, y]: [number[], number[]], sample: boolean) => {
  if (x.length < (sample ? 2 : 1)) return fail('#DIV/0!');
  const mx = mean(x);
  const my = mean(y);
  return sum(x.map((v, i) => (v - mx) * (y[i] - my))) / (x.length - (sample ? 1 : 0));
};
const correlation = (p: [number[], number[]]) => {
  const d = Math.sqrt(devsq(p[0]) * devsq(p[1]));
  return d ? (covariance(p, false) * p[0].length) / d : fail('#DIV/0!');
};
const rank = (a: Args, average: boolean) => {
  const x = a.n(0);
  const xs = a.nums(1);
  if (!xs.includes(x)) return fail('#N/A');
  const up = a.has(2) && a.n(2) !== 0;
  const ahead = xs.filter((v) => (up ? v < x : v > x)).length + 1;
  return average ? ahead + (xs.filter((v) => v === x).length - 1) / 2 : ahead;
};

// ---------- Matrices and least squares ----------

const multiply = (a: number[][], b: number[][]) => (a[0].length !== b.length ? fail('#VALUE!') : a.map((row) => b[0].map((_, j) => sum(row.map((v, k) => v * b[k][j])))));
// The inverse and determinant by elimination, taking the largest pivot each time
function invert(m: number[][]): { inv: number[][] | null; det: number } {
  const n = m.length;
  if (m.some((row) => row.length !== n)) return fail('#VALUE!');
  const w = m.map((row, i) => [...row, ...row.map((_, j) => (i === j ? 1 : 0))]);
  let det = 1;
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(w[r][c]) > Math.abs(w[p][c])) p = r;
    if (Math.abs(w[p][c]) < 1e-13) return { inv: null, det: 0 };
    if (p !== c) {
      [w[p], w[c]] = [w[c], w[p]];
      det = -det;
    }
    const d = w[c][c];
    det *= d;
    w[c] = w[c].map((v) => v / d);
    for (let r = 0; r < n; r++) {
      if (r === c || !w[r][c]) continue;
      const f = w[r][c];
      w[r] = w[r].map((v, k) => v - f * w[c][k]);
    }
  }
  return { inv: w.map((row) => row.slice(n)), det };
}

// Least squares: y on one or more columns of x, through the origin or not. The data is centred first, which keeps the
// sums small enough to be exact
function fit(a: Args, log: boolean) {
  const ym = a.matrix(0);
  const wide = ym.length === 1 && ym[0].length > 1;
  const y = ym.flat().map((v) => (log ? (v > 0 ? Math.log(v) : fail('#NUM!')) : v));
  let x = a.has(1) ? a.matrix(1) : y.map((_, i) => [i + 1]);
  if (a.has(1) && (wide || x.length !== y.length)) x = x.length === 1 || wide ? transpose(x) : x;
  if (x.length !== y.length) x = x.flat().length === y.length ? x.flat().map((v) => [v]) : fail('#REF!');
  return { x, y, wide };
}
function regress(x: number[][], y: number[], withConst: boolean) {
  const k = x[0].length;
  const n = y.length;
  const mx = Array.from({ length: k }, (_, j) => (withConst ? mean(x.map((r) => r[j])) : 0));
  const my = withConst ? mean(y) : 0;
  const cx = x.map((r) => r.map((v, j) => v - mx[j]));
  const cy = y.map((v) => v - my);
  const { inv } = invert(multiply(transpose(cx), cx));
  if (!inv) return fail('#NUM!');
  const m = multiply(inv, multiply(transpose(cx), cy.map((v) => [v]))).map((r) => r[0]);
  const b = my - sum(m.map((v, j) => v * mx[j]));
  const resid = sum(y.map((v, i) => (v - b - sum(m.map((c, j) => c * x[i][j]))) ** 2));
  const total = sum(cy.map((v) => v * v));
  const df = n - k - (withConst ? 1 : 0);
  const s2 = df > 0 ? resid / df : 0;
  const se = m.map((_, j) => Math.sqrt(s2 * inv[j][j]));
  const seb = withConst ? Math.sqrt(s2 * (1 / n + sum(mx.map((v, i) => sum(mx.map((u, j) => v * inv[i][j] * u)))))) : new SheetError('#N/A');
  return { m, b, resid, reg: total - resid, total, df, s2, se, seb, k };
}
const linest = (log: boolean): Fn => (a) => {
  const { x, y } = fit(a, log);
  const f = regress(x, y, a.b(2, true));
  const shown = (v: number) => (log ? Math.exp(v) : v);
  const first: CellValue[] = [...[...f.m].reverse().map(shown), shown(f.b)];
  if (!a.b(3, false)) return [first];
  const na = new SheetError('#N/A');
  const row = (p: CellValue, q: CellValue): CellValue[] => first.map((_, i) => (i === 0 ? p : i === 1 ? q : na));
  return [first, [...[...f.se].reverse(), f.seb], row(f.total ? f.reg / f.total : 1, Math.sqrt(f.s2)), row(f.s2 ? f.reg / f.k / f.s2 : new SheetError('#NUM!'), f.df), row(f.reg, f.resid)];
};
const trend = (log: boolean): Fn => (a) => {
  const { x, y, wide } = fit(a, log);
  const f = regress(x, y, a.b(3, true));
  const given = a.has(2) ? a.matrix(2) : null;
  const sideways = given ? given[0].length !== f.k || (f.k === 1 && given.length === 1) : wide;
  const at = given ? (sideways ? transpose(given) : given) : x;
  if (at.some((r) => r.length !== f.k)) return fail('#REF!');
  const out = at.map((r) => {
    const v = f.b + sum(r.map((c, j) => c * f.m[j]));
    return [log ? Math.exp(v) : v];
  });
  return sideways ? transpose(out) : out;
};

// ---------- Dates ----------

const parts = (n: number) => serialParts(n);
const serial = (y: number, m: number, d: number) => Math.round(Date.UTC(y, m - 1, d) / DAY_MS) + 25569;
const addMonths = (n: number, months: number, end: boolean) => {
  const p = parts(n);
  if (end) return serial(p.y, p.m + months + 1, 0);
  const last = parts(serial(p.y, p.m + months + 1, 0)).d;
  return serial(p.y, p.m + months, Math.min(p.d, last));
};
// Monday 0 … Sunday 6
const dow = (n: number) => (((Math.floor(n) - 2) % 7) + 7) % 7;
const holidays = (a: Args, i: number) => new Set(a.has(i) ? a.flat(i).flatMap((v) => (dateSerial(v) === null || v === null ? [] : [Math.floor(dateSerial(v)!)])) : []);
// Which days are off: 1 to 7 a pair, 11 to 17 a single day, or seven 0s and 1s from Monday
const weekend = (a: Args, i: number): boolean[] => {
  const v = a.has(i) ? a.one(i) : 1;
  if (typeof v === 'string' && /^[01]{7}$/.test(v)) return v === '1111111' ? fail('#VALUE!') : [...v].map((c) => c === '1');
  const n = a.int(i, 1);
  if (n >= 1 && n <= 7) return Array.from({ length: 7 }, (_, d) => d === (n + 4) % 7 || d === (n + 5) % 7);
  if (n >= 11 && n <= 17) return Array.from({ length: 7 }, (_, d) => d === (n - 5) % 7);
  return fail('#NUM!');
};
const networkDays = (from: number, to: number, off: boolean[], hol: Set<number>) => {
  const [lo, hi] = [Math.min(from, to), Math.max(from, to)].map(Math.floor);
  if (hi - lo > 400000) return fail('#NUM!');
  let n = 0;
  for (let d = lo; d <= hi; d++) if (!off[dow(d)] && !hol.has(d)) n++;
  return to < from ? -n : n;
};
const workDay = (from: number, days: number, off: boolean[], hol: Set<number>) => {
  let d = Math.floor(from);
  if (Math.abs(days) > 200000) return fail('#NUM!');
  for (let left = Math.abs(days); left > 0; ) {
    d += Math.sign(days);
    if (!off[dow(d)] && !hol.has(d)) left--;
  }
  return d;
};
const isoWeek = (n: number) => {
  const thursday = Math.floor(n) - dow(n) + 3;
  return 1 + Math.floor((thursday - serial(parts(thursday).y, 1, 1)) / 7);
};
const days360 = (from: number, to: number, european: boolean) => {
  const a = parts(from);
  const b = parts(to);
  const lastFeb = (p: { y: number; m: number; d: number }) => p.m === 2 && p.d === parts(serial(p.y, 3, 0)).d;
  let d1 = a.d;
  let d2 = b.d;
  if (european) {
    d1 = Math.min(d1, 30);
    d2 = Math.min(d2, 30);
  } else {
    if (lastFeb(a)) d1 = 30;
    if (d2 === 31 && d1 >= 30) d2 = 30;
    if (d1 === 31) d1 = 30;
  }
  return (b.y - a.y) * 360 + (b.m - a.m) * 30 + d2 - d1;
};
const leap = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
const yearFrac = (from: number, to: number, basis: number): number => {
  if (from > to) [from, to] = [to, from];
  const a = parts(from);
  const b = parts(to);
  switch (basis) {
    case 0: {
      const lastFeb = (p: { y: number; m: number; d: number }) => p.m === 2 && p.d === parts(serial(p.y, 3, 0)).d;
      let d1 = a.d;
      let d2 = b.d;
      if (lastFeb(a) && lastFeb(b)) d2 = 30;
      if (lastFeb(a)) d1 = 30;
      if (d2 === 31 && d1 >= 30) d2 = 30;
      if (d1 === 31) d1 = 30;
      return ((b.y - a.y) * 360 + (b.m - a.m) * 30 + d2 - d1) / 360;
    }
    case 1: {
      if (from === to) return 0;
      const within = b.y === a.y || (b.y === a.y + 1 && (a.m > b.m || (a.m === b.m && a.d >= b.d)));
      if (within) {
        const feb29 = [a.y, b.y].some((y) => leap(y) && serial(y, 2, 29) >= from && serial(y, 2, 29) <= to);
        return (to - from) / ((a.y === b.y ? leap(a.y) : feb29) ? 366 : 365);
      }
      const years = b.y - a.y + 1;
      return (to - from) / ((serial(b.y + 1, 1, 1) - serial(a.y, 1, 1)) / years);
    }
    case 2:
      return (to - from) / 360;
    case 3:
      return (to - from) / 365;
    case 4:
      return days360(from, to, true) / 360;
  }
  return fail('#NUM!');
};
const dateDif = (from: number, to: number, unit: string) => {
  if (from > to) return fail('#NUM!');
  const a = parts(from);
  const b = parts(to);
  const months = (b.y - a.y) * 12 + b.m - a.m - (b.d < a.d ? 1 : 0);
  switch (unit.toUpperCase()) {
    case 'D':
      return Math.floor(to) - Math.floor(from);
    case 'M':
      return months;
    case 'Y':
      return Math.floor(months / 12);
    case 'YM':
      return months % 12;
    case 'MD':
      return b.d >= a.d ? b.d - a.d : Math.floor(to) - serial(b.y, b.m - 1, a.d);
    case 'YD': {
      const start = serial(b.y, a.m, a.d) <= Math.floor(to) ? serial(b.y, a.m, a.d) : serial(b.y - 1, a.m, a.d);
      return Math.floor(to) - start;
    }
  }
  return fail('#NUM!');
};
const secondsOf = (n: number) => Math.round((n - Math.floor(n)) * 86400) % 86400;

// ---------- Bonds ----------

// The coupon dates either side of settlement, counted back from maturity, and the days Excel counts between them
function coupons(settle: number, mature: number, freq: number, basis: number) {
  if (settle >= mature || ![1, 2, 4].includes(freq) || basis < 0 || basis > 4) return fail('#NUM!');
  const step = 12 / freq;
  const endOfMonth = parts(mature + 1).d === 1;
  const back = (k: number) => addMonths(mature, -k * step, endOfMonth);
  let n = 0;
  while (back(n) > settle) n++;
  const prev = back(n);
  const next = back(n - 1);
  const between = (x: number, y: number) => (basis === 0 ? days360(x, y, false) : basis === 4 ? days360(x, y, true) : y - x);
  const E = basis === 1 ? next - prev : basis === 3 ? 365 / freq : 360 / freq;
  const A = between(prev, settle);
  const DSC = basis === 0 || basis === 4 ? E - A : next - settle;
  return { n, prev, next, E, A, DSC };
}
const bondPrice = (settle: number, mature: number, rate: number, yld: number, redemption: number, freq: number, basis: number) => {
  const { n, E, A, DSC } = coupons(settle, mature, freq, basis);
  const c = (100 * rate) / freq;
  const accrued = (c * A) / E;
  if (n === 1) return (redemption + c) / (1 + ((DSC / E) * yld) / freq) - accrued;
  const v = 1 + yld / freq;
  return redemption / v ** (n - 1 + DSC / E) + sum(Array.from({ length: n }, (_, k) => c / v ** (k + DSC / E))) - accrued;
};
const duration = (a: Args) => {
  const [s, m, c, y] = [a.d(0), a.d(1), a.n(2), a.n(3)];
  const f = a.int(4);
  const { n, E, DSC } = coupons(s, m, f, a.int(5, 0));
  const flows = Array.from({ length: n }, (_, k) => ({ t: k + DSC / E, cash: (100 * c) / f + (k === n - 1 ? 100 : 0) }));
  const pv = flows.map((x) => x.cash / (1 + y / f) ** x.t);
  return { years: sum(pv.map((p, i) => p * flows[i].t)) / sum(pv) / f, per: 1 + y / f };
};
// The rate at which a function is zero, by halving the gap once two values either side are found
function solve(f: (r: number) => number, lo = -0.9999, guess = 0.1): number {
  const tries = [guess, 0, 0.01, 0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10, 100, 1000, -0.05, -0.1, -0.2, -0.5, -0.8, -0.95, -0.99, lo].filter((r) => r >= lo).sort((a, b) => a - b);
  let best: [number, number] | null = null;
  for (let i = 0; i + 1 < tries.length; i++) {
    const [p, q] = [f(tries[i]), f(tries[i + 1])];
    if (p === 0) return tries[i];
    if (Number.isFinite(p) && Number.isFinite(q) && p * q < 0 && (!best || Math.abs(tries[i] - guess) < Math.abs(best[0] - guess))) best = [tries[i], tries[i + 1]];
  }
  if (!best) return fail('#NUM!');
  let [a, b] = best;
  const sa = Math.sign(f(a));
  for (let i = 0; i < 200; i++) {
    const mid = (a + b) / 2;
    if (Math.sign(f(mid)) === sa) a = mid;
    else b = mid;
  }
  return Number(((a + b) / 2).toPrecision(14));
}
const xnpv = (rate: number, values: number[], dates: number[]) => sum(values.map((v, i) => v / (1 + rate) ** ((dates[i] - dates[0]) / 365)));

// ---------- Databases (DSUM and family) ----------

// The field's values in the rows meeting the criteria block: conditions along a row all hold, any row will do
function records(a: Args): CellValue[] {
  const db = a.m(0);
  const heads = db[0].map((h) => toText(h).trim().toLowerCase());
  const col = (name: CellValue) => (typeof name === 'number' ? name - 1 : heads.indexOf(toText(name).trim().toLowerCase()));
  const crit = a.m(2);
  const cols = crit[0].map(col);
  const field = a.has(1) ? col(a.one(1)) : -2;
  if (field === -1 || field >= heads.length) return fail('#VALUE!');
  const tests = crit.slice(1).map((row) =>
    row.flatMap((c, j) => {
      if (c === null || c === '') return [];
      // Plain text means "begins with" here, as it does in Excel
      const plain = typeof c === 'string' && !/^[<>=]/.test(c) && parseNumber(c) === null && !holdsDate(c);
      return [{ col: cols[j], test: criterion(plain ? `${c}*` : c) }];
    })
  );
  const kept = db.slice(1).filter((row) => tests.some((all) => all.every((t) => t.col >= 0 && t.test(row[t.col]))));
  return kept.map((row) => (field === -2 ? 1 : row[field]));
}
const recordNumbers = (a: Args) => pullNumbers({ v: [records(a)], grid: true }).ns;

// ---------- Lookups ----------

// XLOOKUP and XMATCH: exact (0), next smaller (-1), next larger (1) or wildcards (2), from the first or the last
export function xmatch(keys: CellValue[], key: CellValue, mode: number, search: number): number {
  const order = keys.map((_, i) => i);
  if (search === -1 || search === -2) order.reverse();
  if (mode === 2) {
    const test = criterion(typeof key === 'string' ? `=${key}` : key);
    return order.find((i) => test(keys[i])) ?? -1;
  }
  const blankKey = key === null || key === '';
  const exact = order.find((i) => (keys[i] === null ? blankKey : !isErr(keys[i]) && compareValues(keys[i], key) === 0));
  if (exact !== undefined || mode === 0) return exact ?? -1;
  let best = -1;
  for (const i of order) {
    const v = keys[i];
    if (v === null || isErr(v) || typeof v !== typeof key) continue;
    const d = compareValues(v, key);
    if (mode < 0 ? d > 0 : d < 0) continue;
    if (best < 0 || (mode < 0 ? compareValues(v, keys[best]) > 0 : compareValues(v, keys[best]) < 0)) best = i;
  }
  return best;
}
const lookup: Fn = (a) => {
  const m = a.m(1);
  const byRow = !a.has(2) && m[0].length > m.length;
  const keys = a.has(2) ? m.flat() : byRow ? m[0] : m.map((r) => r[0]);
  const out = a.has(2) ? a.flat(2) : byRow ? m[m.length - 1] : m.map((r) => r[r.length - 1]);
  const key = a.one(0);
  let found = -1;
  keys.forEach((v, i) => {
    if (v !== null && !isErr(v) && typeof v === typeof key && compareValues(v, key) <= 0) found = i;
  });
  return found < 0 ? fail('#N/A') : (out[found] ?? null);
};

// ---------- Arrays ----------

const NA = new SheetError('#N/A');
const pick = (m: CellValue[][], a: Args) => {
  const wanted = a.a.slice(1).flatMap((x) => x.v.flat()).map((v) => Math.trunc(Number(toNumber(v))));
  return wanted.map((n) => (n === 0 || !n || Math.abs(n) > m.length ? fail('#VALUE!') : m[n > 0 ? n - 1 : m.length + n]));
};
const slice = <T,>(xs: T[], n: number, drop: boolean): T[] => (drop ? (n >= 0 ? xs.slice(n) : xs.slice(0, n)) : n >= 0 ? xs.slice(0, n) : xs.slice(n));
const takeDrop = (drop: boolean): Fn => (a) => {
  let m = a.m(0);
  if (a.has(1)) m = slice(m, a.int(1), drop);
  if (a.has(2)) m = m.map((row) => slice(row, a.int(2), drop));
  return m.length && m[0].length ? m : fail('#CALC!');
};
const toLine = (a: Args): CellValue[] => {
  const m = a.b(2, false) ? transpose(a.m(0)) : a.m(0);
  const skip = a.int(1, 0);
  const out = m.flat().filter((v) => !((skip === 1 || skip === 3) && v === null) && !((skip === 2 || skip === 3) && isErr(v)));
  return out.length ? out : fail('#CALC!');
};
const wrap = (a: Args): CellValue[][] => {
  const xs = a.flat(0);
  const n = a.int(1);
  if (n < 1) return fail('#NUM!');
  const fill = a.has(2) ? a.one(2) : NA;
  return Array.from({ length: Math.ceil(xs.length / n) }, (_, i) => Array.from({ length: n }, (_x, j) => (i * n + j < xs.length ? xs[i * n + j] : fill)));
};
const vstack = (ms: CellValue[][][]) => {
  const cols = Math.max(...ms.map((m) => m[0]?.length ?? 0));
  return ms.flatMap((m) => m.map((row) => Array.from({ length: cols }, (_, j) => (j < row.length ? row[j] : NA))));
};

// ---------- Text ----------

const delimiters = (a: Args, i: number) => a.flat(i).map((v) => (isErr(v) ? fail(v.code) : toText(v)));
// Every place one of the delimiters stands, longest first where two start together
function cuts(text: string, delims: string[], ignoreCase: boolean): { at: number; end: number }[] {
  const t = ignoreCase ? text.toLowerCase() : text;
  const ds = delims.filter(Boolean).map((d) => (ignoreCase ? d.toLowerCase() : d)).sort((x, y) => y.length - x.length);
  const out: { at: number; end: number }[] = [];
  for (let i = 0; i < t.length; ) {
    const d = ds.find((x) => t.startsWith(x, i));
    if (d) out.push({ at: i, end: i + d.length });
    i += d?.length ?? 1;
  }
  return out;
}
const beside = (before: boolean): Fn => (a) => {
  const text = a.t(0);
  const n = a.int(2, 1);
  if (!n) return fail('#VALUE!');
  const found = cuts(text, delimiters(a, 1), a.n(3, 0) === 1);
  // The end (or start) of the text can count as a delimiter too
  if (a.n(4, 0) === 1) {
    if (n > 0) found.push({ at: text.length, end: text.length });
    else found.unshift({ at: 0, end: 0 });
  }
  const hit = found[n > 0 ? n - 1 : found.length + n];
  if (!hit) return a.has(5) ? a.one(5) : fail('#N/A');
  return before ? text.slice(0, hit.at) : text.slice(hit.end);
};
const splitAt = (text: string, delims: string[], ignoreCase: boolean) => {
  const out: string[] = [];
  let from = 0;
  for (const c of cuts(text, delims, ignoreCase)) {
    out.push(text.slice(from, c.at));
    from = c.end;
  }
  return [...out, text.slice(from)];
};
const regex = (a: Args, i: number, flags: string, caseAt: number) => {
  try {
    return new RegExp(a.t(i), flags + (a.n(caseAt, 0) === 1 ? 'i' : ''));
  } catch {
    return fail('#VALUE!');
  }
};
const rounded = (n: number, digits: number) => {
  const f = 10 ** digits;
  return (Math.sign(n) * Math.round(Number((Math.abs(n) * f).toPrecision(15)))) / f;
};
const grouped = (n: number, digits: number, commas: boolean) => rounded(n, digits).toLocaleString('en-GB', { minimumFractionDigits: Math.max(digits, 0), maximumFractionDigits: Math.max(digits, 0), useGrouping: commas });
// Rounding to a multiple, free of the noise of fractions such as 0.1
const steps = (n: number, by: number, how: (x: number) => number) => (by === 0 ? 0 : Number((how(Number((n / by).toPrecision(14))) * by).toPrecision(15)));

// ---------- Single values: applied cell by cell to a range ----------

const ONE: Record<string, Fn> = {
  SIGN: (a) => Math.sign(a.n(0)),
  TRUNC: (a) => {
    const f = 10 ** a.int(1, 0);
    return Math.trunc(Number((a.n(0) * f).toPrecision(15))) / f;
  },
  POWER: (a) => finite(a.n(0) ** a.n(1)),
  EXP: (a) => Math.exp(a.n(0)),
  LN: (a) => (a.n(0) > 0 ? Math.log(a.n(0)) : fail('#NUM!')),
  LOG10: (a) => (a.n(0) > 0 ? Math.log10(a.n(0)) : fail('#NUM!')),
  LOG: (a) => (a.n(0) > 0 && a.n(1, 10) > 0 ? (a.n(1, 10) === 10 ? Math.log10(a.n(0)) : a.n(1) === 2 ? Math.log2(a.n(0)) : Math.log(a.n(0)) / Math.log(a.n(1))) : fail('#NUM!')),
  PI: () => Math.PI,
  MROUND: (a) => (a.n(0) * a.n(1) < 0 ? fail('#NUM!') : steps(a.n(0), a.n(1), Math.round)),
  CEILING: (a) => (a.n(0) > 0 && a.n(1) < 0 ? fail('#NUM!') : steps(a.n(0), a.n(1), Math.ceil)),
  FLOOR: (a) => (a.n(1) === 0 && a.n(0) !== 0 ? fail('#DIV/0!') : a.n(0) > 0 && a.n(1) < 0 ? fail('#NUM!') : steps(a.n(0), a.n(1), Math.floor)),
  'CEILING.MATH': (a) => steps(a.n(0), Math.abs(a.n(1, 1)), a.n(0) < 0 && a.n(2, 0) !== 0 ? Math.floor : Math.ceil),
  'FLOOR.MATH': (a) => steps(a.n(0), Math.abs(a.n(1, 1)), a.n(0) < 0 && a.n(2, 0) !== 0 ? Math.ceil : Math.floor),
  'CEILING.PRECISE': (a) => steps(a.n(0), Math.abs(a.n(1, 1)), Math.ceil),
  'ISO.CEILING': (a) => steps(a.n(0), Math.abs(a.n(1, 1)), Math.ceil),
  'FLOOR.PRECISE': (a) => steps(a.n(0), Math.abs(a.n(1, 1)), Math.floor),
  EVEN: (a) => Math.sign(a.n(0)) * steps(Math.abs(a.n(0)), 2, Math.ceil),
  ODD: (a) => (a.n(0) === 0 ? 1 : Math.sign(a.n(0)) * (steps(Math.abs(a.n(0)) + 1, 2, Math.ceil) - 1)),
  QUOTIENT: (a) => (a.n(1) === 0 ? fail('#DIV/0!') : Math.trunc(a.n(0) / a.n(1))),
  RAND: () => Math.random(),
  RANDBETWEEN: (a) => {
    const lo = Math.ceil(a.n(0));
    const hi = Math.floor(a.n(1));
    return lo > hi ? fail('#NUM!') : lo + Math.floor(Math.random() * (hi - lo + 1));
  },
  COMBIN: (a) => {
    const [n, k] = [a.int(0), a.int(1)];
    if (k < 0 || n < k) return fail('#NUM!');
    let out = 1;
    for (let i = 1; i <= Math.min(k, n - k); i++) out = (out * (n - i + 1)) / i;
    return Math.round(out);
  },

  // Text
  REPLACE: (a) => (a.int(1) < 1 || a.int(2) < 0 ? fail('#VALUE!') : a.t(0).slice(0, a.int(1) - 1) + a.t(3) + a.t(0).slice(a.int(1) - 1 + a.int(2))),
  REPT: (a) => (a.int(1) < 0 || a.t(0).length * a.int(1) > 32767 ? fail('#VALUE!') : a.t(0).repeat(a.int(1))),
  CHAR: (a) => (a.int(0) < 1 || a.int(0) > 255 ? fail('#VALUE!') : new TextDecoder('windows-1252').decode(new Uint8Array([a.int(0)]))),
  UNICHAR: (a) => (a.int(0) < 1 || a.int(0) > 0x10ffff ? fail('#VALUE!') : String.fromCodePoint(a.int(0))),
  CODE: (a) => {
    const ch = a.t(0)[0];
    if (!ch) return fail('#VALUE!');
    for (let i = 128; i < 160; i++) if (new TextDecoder('windows-1252').decode(new Uint8Array([i])) === ch) return i;
    return ch.charCodeAt(0) < 256 ? ch.charCodeAt(0) : 63;
  },
  UNICODE: (a) => a.t(0).codePointAt(0) ?? fail('#VALUE!'),
  T: (a) => (typeof a.one(0) === 'string' ? a.one(0) : ''),
  N: (a) => {
    const v = a.one(0);
    return typeof v === 'number' ? v : typeof v === 'boolean' ? Number(v) : typeof v === 'string' && holdsDate(v) ? dateSerial(v)! : 0;
  },
  FIXED: (a) => grouped(a.n(0), a.int(1, 2), !a.b(2, false)),
  DOLLAR: (a) => `${a.n(0) < 0 ? '-' : ''}£${grouped(Math.abs(a.n(0)), a.int(1, 2), true)}`,
  NUMBERVALUE: (a) => {
    const dec = a.t(1, '.')[0] ?? '.';
    const group = a.t(2, ',')[0] ?? ',';
    const text = a.t(0).replace(/\s/g, '');
    if (!text) return 0;
    const [, body, percents] = /^(.*?)(%*)$/.exec(text)!;
    const clean = body.split(group).join('').replace(dec, '.');
    return /^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(clean) ? Number(clean) / 100 ** percents.length : fail('#VALUE!');
  },
  TEXTBEFORE: (a) => beside(true)(a),
  TEXTAFTER: (a) => beside(false)(a),
  REGEXTEST: (a) => regex(a, 1, 'u', 2).test(a.t(0)),
  REGEXREPLACE: (a) => {
    const n = a.int(3, 0);
    const text = a.t(0);
    if (!n) return text.replace(regex(a, 1, 'gu', 4), a.t(2));
    const all = [...text.matchAll(regex(a, 1, 'gu', 4))];
    const hit = all[n > 0 ? n - 1 : all.length + n];
    return hit ? text.slice(0, hit.index) + hit[0].replace(regex(a, 1, 'u', 4), a.t(2)) + text.slice(hit.index + hit[0].length) : text;
  },
  ENCODEURL: (a) => encodeURIComponent(a.t(0)).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`),
  VALUETOTEXT: (a) => {
    const v = a.raw(0);
    return typeof v === 'string' && a.n(1, 0) === 1 ? `"${v.replace(/"/g, '""')}"` : toText(v);
  },
  LENB: (a) => a.t(0).length,
  LEFTB: (a) => a.t(0).slice(0, a.int(1, 1)),
  RIGHTB: (a) => (a.int(1, 1) ? a.t(0).slice(-a.int(1, 1)) : ''),
  MIDB: (a) => (a.int(1) < 1 ? fail('#VALUE!') : a.t(0).slice(a.int(1) - 1, a.int(1) - 1 + a.int(2))),
  ASC: (a) => a.t(0).replace(/[\uff01-\uff5e]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0)).replace(/\u3000/g, ' '),
  DBCS: (a) => a.t(0).replace(/[!-~]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0xfee0)).replace(/ /g, '\u3000'),
  JIS: (a) => ONE.DBCS(a),

  // Information: these look at an error rather than pass it on
  NA: () => fail('#N/A'),
  ISERR: (a) => isErr(a.raw(0)) && (a.raw(0) as SheetError).code !== '#N/A',
  ISLOGICAL: (a) => typeof a.raw(0) === 'boolean',
  ISNONTEXT: (a) => typeof a.raw(0) !== 'string' || holdsDate(a.raw(0) as string),
  ISEVEN: (a) => Math.trunc(Math.abs(a.n(0))) % 2 === 0,
  ISODD: (a) => Math.trunc(Math.abs(a.n(0))) % 2 === 1,
  'ERROR.TYPE': (a) => {
    const v = a.raw(0);
    const i = isErr(v) ? ['#NULL!', '#DIV/0!', '#VALUE!', '#REF!', '#NAME?', '#NUM!', '#N/A', '#GETTING_DATA', '#SPILL!', '', '', '', '', '#CALC!'].indexOf(v.code) : -1;
    return i < 0 ? fail('#N/A') : i + 1;
  },

  // Dates and times
  TODAY: () => {
    const d = new Date();
    return serialText(serial(d.getFullYear(), d.getMonth() + 1, d.getDate()));
  },
  NOW: () => {
    const d = new Date();
    return serialText(serial(d.getFullYear(), d.getMonth() + 1, d.getDate()) + (d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds()) / 86400);
  },
  DATE: (a) => {
    const y = a.int(0);
    const n = serial(y >= 0 && y < 1900 ? y + 1900 : y, a.int(1), a.int(2));
    return n < 0 || !Number.isFinite(n) ? fail('#NUM!') : serialText(n, true);
  },
  YEAR: (a) => parts(a.d(0)).y,
  MONTH: (a) => parts(a.d(0)).m,
  DAY: (a) => parts(a.d(0)).d,
  HOUR: (a) => Math.floor(secondsOf(a.d(0)) / 3600),
  MINUTE: (a) => Math.floor(secondsOf(a.d(0)) / 60) % 60,
  SECOND: (a) => secondsOf(a.d(0)) % 60,
  TIME: (a) => {
    const s = a.int(0) * 3600 + a.int(1) * 60 + a.int(2);
    return s < 0 ? fail('#NUM!') : serialText((s % 86400) / 86400);
  },
  TIMEVALUE: (a) => secondsOf(a.d(0)) / 86400,
  DATEVALUE: (a) => {
    const t = a.t(0);
    const iso = dateText(t.replace(/[ T]\d{1,2}:\d{2}(:\d{2})?\s*([ap]m)?$/i, ''));
    return iso ?? fail('#VALUE!');
  },
  EDATE: (a) => serialText(addMonths(a.d(0), a.int(1), false), true),
  EOMONTH: (a) => serialText(addMonths(a.d(0), a.int(1), true), true),
  WEEKDAY: (a) => {
    const d = dow(a.d(0));
    const type = a.int(1, 1);
    if (type === 1) return ((d + 1) % 7) + 1;
    if (type === 2) return d + 1;
    if (type === 3) return d;
    return type >= 11 && type <= 17 ? ((d - (type - 11) + 7) % 7) + 1 : fail('#NUM!');
  },
  WEEKNUM: (a) => {
    const n = Math.floor(a.d(0));
    const type = a.int(1, 1);
    if (type === 21) return isoWeek(n);
    const start = type === 1 || type === 17 ? 6 : type === 2 || type === 11 ? 0 : type >= 12 && type <= 16 ? type - 11 : fail('#NUM!');
    const jan1 = serial(parts(n).y, 1, 1);
    return Math.floor((n - jan1 + ((dow(jan1) - start + 7) % 7)) / 7) + 1;
  },
  ISOWEEKNUM: (a) => isoWeek(a.d(0)),
  DAYS: (a) => Math.floor(a.d(0)) - Math.floor(a.d(1)),
  DAYS360: (a) => days360(a.d(0), a.d(1), a.b(2, false)),
  DATEDIF: (a) => dateDif(a.d(0), a.d(1), a.t(2)),
  YEARFRAC: (a) => yearFrac(Math.floor(a.d(0)), Math.floor(a.d(1)), a.int(2, 0)),

  // Bonds and depreciation Formula.js leaves out
  PRICE: (a) => bondPrice(a.d(0), a.d(1), a.n(2), a.n(3), a.n(4), a.int(5), a.int(6, 0)),
  YIELD: (a) => solve((y) => bondPrice(a.d(0), a.d(1), a.n(2), y, a.n(4), a.int(5), a.int(6, 0)) - a.n(3), -0.99, 0.05),
  DURATION: (a) => duration(a).years,
  MDURATION: (a) => duration(a).years / duration(a).per,
  COUPNUM: (a) => coupons(a.d(0), a.d(1), a.int(2), a.int(3, 0)).n,
  COUPPCD: (a) => serialText(coupons(a.d(0), a.d(1), a.int(2), a.int(3, 0)).prev),
  COUPNCD: (a) => serialText(coupons(a.d(0), a.d(1), a.int(2), a.int(3, 0)).next),
  COUPDAYBS: (a) => coupons(a.d(0), a.d(1), a.int(2), a.int(3, 0)).A,
  COUPDAYSNC: (a) => coupons(a.d(0), a.d(1), a.int(2), a.int(3, 0)).DSC,
  COUPDAYS: (a) => coupons(a.d(0), a.d(1), a.int(2), a.int(3, 0)).E,
  ACCRINTM: (a) => a.n(3, 1000) * a.n(2) * yearFrac(a.d(0), a.d(1), a.int(4, 0)),
  INTRATE: (a) => (a.n(3) - a.n(2)) / a.n(2) / yearFrac(a.d(0), a.d(1), a.int(4, 0)),
  RECEIVED: (a) => a.n(2) / (1 - a.n(3) * yearFrac(a.d(0), a.d(1), a.int(4, 0))),
  DISC: (a) => (a.n(3) - a.n(2)) / a.n(3) / yearFrac(a.d(0), a.d(1), a.int(4, 0)),
  PRICEDISC: (a) => a.n(3) * (1 - a.n(2) * yearFrac(a.d(0), a.d(1), a.int(4, 0))),
  YIELDDISC: (a) => (a.n(3) / a.n(2) - 1) / yearFrac(a.d(0), a.d(1), a.int(4, 0)),
  PRICEMAT: (a) => {
    const basis = a.int(5, 0);
    const [toSettle, toEnd, held] = [yearFrac(a.d(2), a.d(0), basis), yearFrac(a.d(2), a.d(1), basis), yearFrac(a.d(0), a.d(1), basis)];
    return (100 + toEnd * a.n(3) * 100) / (1 + held * a.n(4)) - toSettle * a.n(3) * 100;
  },
  YIELDMAT: (a) => {
    const basis = a.int(5, 0);
    const [toSettle, toEnd, held] = [yearFrac(a.d(2), a.d(0), basis), yearFrac(a.d(2), a.d(1), basis), yearFrac(a.d(0), a.d(1), basis)];
    return ((1 + toEnd * a.n(3)) / (a.n(4) / 100 + toSettle * a.n(3)) - 1) / held;
  },
  TBILLPRICE: (a) => 100 * (1 - (a.n(2) * (a.d(1) - a.d(0))) / 360),
  TBILLYIELD: (a) => ((100 - a.n(2)) / a.n(2)) * (360 / (a.d(1) - a.d(0))),
  TBILLEQ: (a) => {
    const days = a.d(1) - a.d(0);
    if (days <= 182) return (365 * a.n(2)) / (360 - a.n(2) * days);
    const price = 1 - (a.n(2) * days) / 360;
    const x = days / 365;
    return (-2 * x + 2 * Math.sqrt(x * x - (2 * x - 1) * (1 - 1 / price))) / (2 * x - 1);
  },
  VDB: (a) => {
    const [cost, salvage, life, from, to] = [a.n(0), a.n(1), a.n(2), a.n(3), a.n(4)];
    const factor = a.n(5, 2);
    const stay = a.b(6, false);
    if (from < 0 || to < from || to > life) return fail('#NUM!');
    // The balance falls by the declining rate, or evenly over what's left once that takes more
    let left = cost;
    let out = 0;
    for (let p = 0; p < Math.ceil(to); p++) {
      const declining = Math.min((left * factor) / life, Math.max(left - salvage, 0));
      const straight = Math.max(left - salvage, 0) / (life - p);
      const used = !stay && straight > declining ? straight : declining;
      out += used * Math.max(0, Math.min(p + 1, to) - Math.max(p, from));
      left -= used;
    }
    return out;
  },
  AMORLINC: (a) => {
    const [cost, salvage, period, rate] = [a.n(0), a.n(3), a.int(4), a.n(5)];
    const first = cost * rate * yearFrac(a.d(1), a.d(2), a.int(6, 0));
    const each = cost * rate;
    const total = cost - salvage;
    if (period === 0) return Math.min(first, total);
    const before = first + (period - 1) * each;
    return Math.max(0, Math.min(each, total - before));
  },
  AMORDEGRC: (a) => {
    const [cost, salvage, period] = [a.n(0), a.n(3), a.int(4)];
    const life = 1 / a.n(5);
    const rate = a.n(5) * (life < 3 ? 1 : life < 5 ? 1.5 : life <= 6 ? 2 : 2.5);
    let nth = Math.round(yearFrac(a.d(1), a.d(2), a.int(6, 0)) * rate * cost);
    let left = cost - nth;
    let rest = left - salvage;
    for (let n = 0; n < period; n++) {
      nth = Math.round(rate * left);
      rest -= nth;
      if (rest < 0) return period - n <= 1 ? Math.round(left * 0.5) : 0;
      left -= nth;
    }
    return nth;
  },
  // An odd last period: from the last coupon before settlement to maturity
  ODDLPRICE: (a) => {
    const [s, m, last, rate, y, red, f] = [a.d(0), a.d(1), a.d(2), a.n(3), a.n(4), a.n(5), a.int(6)];
    const basis = a.int(7, 0);
    const c = (100 * rate) / f;
    const [dc, a1, ds] = [yearFrac(last, m, basis) * f, yearFrac(last, s, basis) * f, yearFrac(s, m, basis) * f];
    return (red + dc * c) / (1 + (ds * y) / f) - a1 * c;
  },
  ODDLYIELD: (a) => {
    const [s, m, last, rate, pr, red, f] = [a.d(0), a.d(1), a.d(2), a.n(3), a.n(4), a.n(5), a.int(6)];
    const basis = a.int(7, 0);
    const c = (100 * rate) / f;
    const [dc, a1, ds] = [yearFrac(last, m, basis) * f, yearFrac(last, s, basis) * f, yearFrac(s, m, basis) * f];
    return ((red + dc * c) / (pr + a1 * c) - 1) * (f / ds);
  },
};

// ---------- Ranges and arrays taken whole ----------

const MANY: Record<string, Fn> = {
  'STDEV.P': (a) => Math.sqrt(variance(a.all(), false)),
  'VAR.S': (a) => variance(a.all(), true),
  'VAR.P': (a) => variance(a.all(), false),
  STDEVA: (a) => Math.sqrt(variance(withText(a), true)),
  STDEVPA: (a) => Math.sqrt(variance(withText(a), false)),
  VARA: (a) => variance(withText(a), true),
  VARPA: (a) => variance(withText(a), false),
  AVERAGEA: (a) => mean(withText(a)),
  MAXA: (a) => withText(a).reduce((x, y) => Math.max(x, y), -Infinity) || 0,
  MINA: (a) => withText(a).reduce((x, y) => Math.min(x, y), Infinity) || 0,
  'MODE.SNGL': (a) => {
    const m = modes(a.all())[0];
    return a.asDate(m);
  },
  'MODE.MULT': (a) => modes(a.all()).map((x) => [x]),
  LARGE: (a) => {
    const xs = sorted(a.nums(0));
    const k = Math.ceil(a.n(1));
    return k < 1 || k > xs.length ? fail('#NUM!') : a.asDate(xs[xs.length - k]);
  },
  SMALL: (a) => {
    const xs = sorted(a.nums(0));
    const k = Math.trunc(a.n(1));
    return k < 1 || k > xs.length ? fail('#NUM!') : a.asDate(xs[k - 1]);
  },
  'RANK.EQ': (a) => rank(a, false),
  'RANK.AVG': (a) => rank(a, true),
  'PERCENTILE.EXC': (a) => percentileExc(a.nums(0), a.n(1)),
  'QUARTILE.EXC': (a) => percentileExc(a.nums(0), a.int(1) / 4),
  'PERCENTRANK.INC': (a) => percentRank(a.nums(0), a.n(1), a.int(2, 3), false),
  'PERCENTRANK.EXC': (a) => percentRank(a.nums(0), a.n(1), a.int(2, 3), true),
  GEOMEAN: (a) => {
    const xs = a.all();
    return !xs.length || xs.some((x) => x <= 0) ? fail('#NUM!') : Math.exp(sum(xs.map(Math.log)) / xs.length);
  },
  HARMEAN: (a) => {
    const xs = a.all();
    return !xs.length || xs.some((x) => x <= 0) ? fail('#NUM!') : xs.length / sum(xs.map((x) => 1 / x));
  },
  TRIMMEAN: (a) => {
    const xs = sorted(a.nums(0));
    const p = a.n(1);
    if (p < 0 || p >= 1) return fail('#NUM!');
    const cut = Math.floor((xs.length * p) / 2);
    return mean(xs.slice(cut, xs.length - cut));
  },
  AVEDEV: (a) => {
    const xs = a.all();
    const m = mean(xs);
    return mean(xs.map((x) => Math.abs(x - m)));
  },
  DEVSQ: (a) => devsq(a.all()),
  SKEW: (a) => {
    const xs = a.all();
    const n = xs.length;
    if (n < 3) return fail('#DIV/0!');
    const s = Math.sqrt(variance(xs, true)) || fail('#DIV/0!');
    const m = mean(xs);
    return (n / ((n - 1) * (n - 2))) * sum(xs.map((x) => ((x - m) / s) ** 3));
  },
  'SKEW.P': (a) => {
    const xs = a.all();
    const s = xs.length < 3 ? fail('#DIV/0!') : Math.sqrt(variance(xs, false)) || fail('#DIV/0!');
    const m = mean(xs);
    return sum(xs.map((x) => ((x - m) / s) ** 3)) / xs.length;
  },
  KURT: (a) => {
    const xs = a.all();
    const n = xs.length;
    if (n < 4) return fail('#DIV/0!');
    const s = Math.sqrt(variance(xs, true)) || fail('#DIV/0!');
    const m = mean(xs);
    return ((n * (n + 1)) / ((n - 1) * (n - 2) * (n - 3))) * sum(xs.map((x) => ((x - m) / s) ** 4)) - (3 * (n - 1) ** 2) / ((n - 2) * (n - 3));
  },
  CORREL: (a) => correlation(a.pairs(0, 1)),
  PEARSON: (a) => correlation(a.pairs(0, 1)),
  RSQ: (a) => correlation(a.pairs(0, 1)) ** 2,
  'COVARIANCE.P': (a) => covariance(a.pairs(0, 1), false),
  'COVARIANCE.S': (a) => covariance(a.pairs(0, 1), true),
  STEYX: (a) => {
    const [y, x] = a.pairs(0, 1);
    if (x.length < 3) return fail('#DIV/0!');
    return Math.sqrt(Math.max(0, devsq(y) - (covariance([x, y], false) * x.length) ** 2 / devsq(x)) / (x.length - 2));
  },
  FREQUENCY: (a) => {
    const xs = a.nums(0);
    const bins = a.nums(1);
    const order = sorted(bins);
    const counts = new Map<number, number>();
    for (const x of xs) {
      const b = order.find((v) => x <= v) ?? Infinity;
      counts.set(b, (counts.get(b) ?? 0) + 1);
    }
    const seen = new Set<number>();
    return [...bins, Infinity].map((b) => [seen.has(b) ? 0 : (seen.add(b), counts.get(b) ?? 0)]);
  },
  PERCENTOF: (a) => {
    const total = sum(a.nums(1));
    return total ? sum(a.nums(0)) / total : fail('#DIV/0!');
  },
  SUMSQ: (a) => sum(a.all().map((x) => x * x)),
  SUMX2MY2: (a) => sum(((p) => p[0].map((x, i) => x * x - p[1][i] ** 2))(a.pairs(0, 1))),
  SUMX2PY2: (a) => sum(((p) => p[0].map((x, i) => x * x + p[1][i] ** 2))(a.pairs(0, 1))),
  SUMXMY2: (a) => sum(((p) => p[0].map((x, i) => (x - p[1][i]) ** 2))(a.pairs(0, 1))),
  GCD: (a) => a.all().map(Math.trunc).reduce((x, y) => {
    if (x < 0 || y < 0) return fail('#NUM!');
    while (y) [x, y] = [y, x % y];
    return x;
  }, 0),
  LCM: (a) => a.all().map(Math.trunc).reduce((x, y) => {
    if (x < 0 || y < 0) return fail('#NUM!');
    let [p, q] = [x, y];
    while (q) [p, q] = [q, p % q];
    return p ? (x / p) * y : 0;
  }, 1),
  MULTINOMIAL: (a) => {
    let n = 0;
    let out = 1;
    for (const x of a.all().map(Math.trunc)) for (let i = 1; i <= x; i++) out = (out * ++n) / i;
    return Math.round(out);
  },
  SERIESSUM: (a) => sum(a.nums(3).map((c, i) => c * a.n(0) ** (a.n(1) + i * a.n(2)))),
  MMULT: (a) => multiply(a.matrix(0), a.matrix(1)),
  MDETERM: (a) => Number(invert(a.matrix(0)).det.toPrecision(14)),
  MINVERSE: (a) => invert(a.matrix(0)).inv ?? fail('#NUM!'),
  MUNIT: (a) => Array.from({ length: a.int(0) }, (_, i) => Array.from({ length: a.int(0) }, (_x, j) => (i === j ? 1 : 0))),
  LINEST: linest(false),
  LOGEST: linest(true),
  TREND: trend(false),
  GROWTH: trend(true),
  XOR: (a) => {
    const bs = a.a.flatMap((arg) => arg.v.flat().flatMap((v): boolean[] => {
      if (isErr(v)) throw v;
      if (v === null || (arg.grid && typeof v === 'string')) return [];
      const b = toBool(v);
      return isErr(b) ? fail(b.code) : [b];
    }));
    return bs.length ? bs.filter(Boolean).length % 2 === 1 : fail('#VALUE!');
  },

  // Money over time
  NPV: (a) => sum(a.all(1).map((v, i) => v / (1 + a.n(0)) ** (i + 1))),
  IRR: (a) => {
    const vs = a.nums(0);
    if (!vs.some((v) => v > 0) || !vs.some((v) => v < 0)) return fail('#NUM!');
    return solve((r) => sum(vs.map((v, i) => v / (1 + r) ** i)), -0.9999, a.n(1, 0.1));
  },
  XNPV: (a) => (a.nums(1).length !== a.nums(2).length ? fail('#NUM!') : xnpv(a.n(0), a.nums(1), a.nums(2))),
  XIRR: (a) => {
    const vs = a.nums(0);
    const ds = a.nums(1);
    if (vs.length !== ds.length || !vs.some((v) => v > 0) || !vs.some((v) => v < 0)) return fail('#NUM!');
    return solve((r) => xnpv(r, vs, ds), -0.9999, a.n(2, 0.1));
  },
  MIRR: (a) => {
    const vs = a.nums(0);
    const n = vs.length;
    const out = sum(vs.map((v, i) => (v < 0 ? v / (1 + a.n(1)) ** i : 0)));
    const back = sum(vs.map((v, i) => (v > 0 ? v * (1 + a.n(2)) ** (n - 1 - i) : 0)));
    return !out || !back ? fail('#DIV/0!') : (back / -out) ** (1 / (n - 1)) - 1;
  },
  FVSCHEDULE: (a) => a.nums(1).reduce((v, r) => v * (1 + r), a.n(0)),

  // Databases
  DSUM: (a) => sum(recordNumbers(a)),
  DCOUNT: (a) => recordNumbers(a).length,
  DCOUNTA: (a) => records(a).filter((v) => v !== null && v !== '').length,
  DAVERAGE: (a) => mean(recordNumbers(a)),
  DMAX: (a) => recordNumbers(a).reduce((x, y) => Math.max(x, y), -Infinity),
  DMIN: (a) => recordNumbers(a).reduce((x, y) => Math.min(x, y), Infinity),
  DPRODUCT: (a) => recordNumbers(a).reduce((x, y) => x * y, 1),
  DSTDEV: (a) => Math.sqrt(variance(recordNumbers(a), true)),
  DSTDEVP: (a) => Math.sqrt(variance(recordNumbers(a), false)),
  DVAR: (a) => variance(recordNumbers(a), true),
  DVARP: (a) => variance(recordNumbers(a), false),
  DGET: (a) => {
    const r = records(a);
    return r.length === 1 ? r[0] : fail(r.length ? '#NUM!' : '#VALUE!');
  },

  // Lookups and arrays
  LOOKUP: lookup,
  XMATCH: (a) => {
    const i = xmatch(a.flat(1), a.one(0), a.int(2, 0), a.int(3, 1));
    return i < 0 ? fail('#N/A') : i + 1;
  },
  TRANSPOSE: (a) => transpose(a.m(0)),
  VSTACK: (a) => vstack(a.a.map((x) => x.v)),
  HSTACK: (a) => transpose(vstack(a.a.map((x) => transpose(x.v)))),
  TOCOL: (a) => toLine(a).map((v) => [v]),
  TOROW: (a) => [toLine(a)],
  WRAPROWS: (a) => wrap(a),
  WRAPCOLS: (a) => transpose(wrap(a)),
  TAKE: takeDrop(false),
  DROP: takeDrop(true),
  CHOOSEROWS: (a) => pick(a.m(0), a),
  CHOOSECOLS: (a) => transpose(pick(transpose(a.m(0)), a)),
  EXPAND: (a) => {
    const m = a.m(0);
    const [R, C] = [a.int(1, m.length), a.int(2, m[0].length)];
    if (R < m.length || C < m[0].length) return fail('#VALUE!');
    const fill = a.has(3) ? a.one(3) : NA;
    return Array.from({ length: R }, (_, i) => Array.from({ length: C }, (_x, j) => (i < m.length && j < m[0].length ? m[i][j] : fill)));
  },
  RANDARRAY: (a) => {
    const [R, C, lo, hi, whole] = [a.int(0, 1), a.int(1, 1), a.n(2, 0), a.n(3, 1), a.b(4, false)];
    if (R < 1 || C < 1 || lo > hi || R * C > 100000) return fail('#VALUE!');
    return Array.from({ length: R }, () => Array.from({ length: C }, () => (whole ? lo + Math.floor(Math.random() * (hi - lo + 1)) : lo + Math.random() * (hi - lo))));
  },
  TEXTSPLIT: (a) => {
    const text = a.t(0);
    const [skip, ignoreCase] = [a.b(3, false), a.n(4, 0) === 1];
    const lines = a.has(2) ? splitAt(text, delimiters(a, 2), ignoreCase) : [text];
    const rows = (skip ? lines.filter(Boolean) : lines).map((l) => {
      const cells = a.has(1) ? splitAt(l, delimiters(a, 1), ignoreCase) : [l];
      return skip ? cells.filter(Boolean) : cells;
    });
    const cols = Math.max(...rows.map((r) => r.length));
    const fill = a.has(5) ? a.one(5) : NA;
    return rows.length ? rows.map((r) => Array.from({ length: cols }, (_, j) => (j < r.length ? r[j] : fill))) : fail('#CALC!');
  },
  REGEXEXTRACT: (a) => {
    const mode = a.int(2, 0);
    if (mode === 1) {
      const all = [...a.t(0).matchAll(regex(a, 1, 'gu', 3))].map((m) => m[0]);
      return all.length ? all.map((x) => [x]) : fail('#N/A');
    }
    const m = regex(a, 1, 'u', 3).exec(a.t(0));
    if (!m) return fail('#N/A');
    return mode === 2 ? [m.slice(1).map((x) => x ?? '')] : m[0];
  },
  ARRAYTOTEXT: (a) => matrixText(a.m(0), a.n(1, 0) === 1),
  NETWORKDAYS: (a) => networkDays(a.d(0), a.d(1), [5, 6].reduce((o, d) => ((o[d] = true), o), Array<boolean>(7).fill(false)), holidays(a, 2)),
  'NETWORKDAYS.INTL': (a) => networkDays(a.d(0), a.d(1), weekend(a, 2), holidays(a, 3)),
  WORKDAY: (a) => serialText(workDay(a.d(0), a.int(1), [false, false, false, false, false, true, true], holidays(a, 2))),
  'WORKDAY.INTL': (a) => serialText(workDay(a.d(0), a.int(1), weekend(a, 2), holidays(a, 3))),
  TYPE: (a) => {
    if (a.a[0]?.v.length !== 1 || a.a[0].v[0].length !== 1) return 64;
    const v = a.raw(0);
    return isErr(v) ? 16 : typeof v === 'boolean' ? 4 : typeof v === 'string' && !holdsDate(v) ? 2 : 1;
  },
};

// Older names for the same function
const ALIASES: Record<string, string> = {
  STDEVP: 'STDEV.P', VAR: 'VAR.S', VARP: 'VAR.P', MODE: 'MODE.SNGL', RANK: 'RANK.EQ', PERCENTRANK: 'PERCENTRANK.INC', COVAR: 'COVARIANCE.P',
  NORMDIST: 'NORM.DIST', NORMINV: 'NORM.INV', NORMSINV: 'NORM.S.INV', LOGINV: 'LOGNORM.INV', BINOMDIST: 'BINOM.DIST', CRITBINOM: 'BINOM.INV',
  POISSON: 'POISSON.DIST', EXPONDIST: 'EXPON.DIST', WEIBULL: 'WEIBULL.DIST', GAMMADIST: 'GAMMA.DIST', GAMMAINV: 'GAMMA.INV', CONFIDENCE: 'CONFIDENCE.NORM',
  CHIDIST: 'CHISQ.DIST.RT', CHIINV: 'CHISQ.INV.RT', CHITEST: 'CHISQ.TEST', FDIST: 'F.DIST.RT', FINV: 'F.INV.RT', FTEST: 'F.TEST', TINV: 'T.INV.2T', TTEST: 'T.TEST', ZTEST: 'Z.TEST',
  'GAMMALN.PRECISE': 'GAMMALN', 'ERF.PRECISE': 'ERF', 'ERFC.PRECISE': 'ERFC',
};

// From Formula.js, each on single values
const LIB_ONE = new Set(
  `SIN COS TAN ASIN ACOS ATAN ATAN2 SINH COSH TANH ASINH ACOSH ATANH SEC CSC COT SECH CSCH COTH ACOT ACOTH DEGREES RADIANS SQRTPI FACT FACTDOUBLE COMBINA PERMUT PERMUTATIONA
  ROMAN ARABIC BASE DECIMAL BIN2DEC BIN2HEX BIN2OCT DEC2BIN DEC2HEX DEC2OCT HEX2BIN HEX2DEC HEX2OCT OCT2BIN OCT2DEC OCT2HEX BITAND BITOR BITXOR BITLSHIFT BITRSHIFT
  BESSELI BESSELJ BESSELK BESSELY CONVERT DELTA GESTEP ERF ERFC COMPLEX IMABS IMAGINARY IMARGUMENT IMCONJUGATE IMCOS IMCOSH IMCOT IMCSC IMCSCH IMDIV IMEXP IMLN IMLOG10 IMLOG2
  IMPOWER IMREAL IMSEC IMSECH IMSIN IMSINH IMSQRT IMSUB IMTAN
  NORM.DIST NORM.INV NORM.S.DIST NORM.S.INV LOGNORM.DIST LOGNORM.INV BINOM.DIST BINOM.DIST.RANGE BINOM.INV NEGBINOM.DIST POISSON.DIST EXPON.DIST WEIBULL.DIST GAMMA GAMMA.DIST GAMMA.INV GAMMALN
  BETA.DIST BETA.INV CHISQ.DIST CHISQ.DIST.RT CHISQ.INV CHISQ.INV.RT F.DIST F.DIST.RT F.INV F.INV.RT T.DIST T.DIST.2T T.DIST.RT T.INV T.INV.2T HYPGEOM.DIST CONFIDENCE.NORM CONFIDENCE.T
  FISHER FISHERINV GAUSS PHI STANDARDIZE
  PMT IPMT PPMT PV FV NPER RATE CUMIPMT CUMPRINC EFFECT NOMINAL SLN SYD DB DDB ISPMT PDURATION RRI DOLLARDE DOLLARFR ACCRINT`.split(/\s+/)
);
// From Formula.js, on ranges
const LIB_MANY = new Set('Z.TEST PROB IMSUM IMPRODUCT'.split(' '));

const library = (name: string): ((...args: unknown[]) => unknown) | undefined => {
  let at: unknown = formulajs;
  for (const part of name.split('.')) at = (at as Record<string, unknown> | undefined)?.[part];
  return typeof at === 'function' ? (at as (...args: unknown[]) => unknown) : undefined;
};
function fromLibrary(name: string, a: Args): Out {
  const give = (v: CellValue): unknown => {
    if (isErr(v)) throw v;
    if (typeof v === 'string' && holdsDate(v)) return dateSerial(v);
    // A number held as text works where a number does (but "3+4i" or "1010" of a complex or binary number stay text)
    if (typeof v === 'string' && !/^(IM|BIN2|HEX2|OCT2|DECIMAL|ARABIC|CONVERT|COMPLEX)/.test(name) && parseNumber(v) !== null) return parseNumber(v);
    return v ?? 0;
  };
  const args = a.a.map((x) => (x.empty ? undefined : x.grid && LIB_MANY.has(name) ? x.v.map((row) => row.map(give)) : give(x.v[0][0])));
  const out = library(name)!(...args);
  if (out instanceof Error) return fail(/^#/.test(out.message) ? out.message : '#VALUE!');
  if (typeof out === 'number') return finite(out);
  if (typeof out === 'string' || typeof out === 'boolean') return out;
  return fail('#VALUE!');
}

// Kept right where Formula.js differs from Excel
const normCdf = (z: number) => (formulajs as unknown as { NORM: { S: { DIST: (z: number, c: boolean) => number } } }).NORM.S.DIST(z, true);
Object.assign(ONE, {
  NORMSDIST: (a: Args) => normCdf(a.n(0)),
  LOGNORMDIST: (a: Args) => (a.n(0) > 0 ? normCdf((Math.log(a.n(0)) - a.n(1)) / a.n(2)) : fail('#NUM!')),
  TDIST: (a: Args) => fromLibrary(a.n(2) === 1 ? 'T.DIST.RT' : 'T.DIST.2T', new Args(a.a.slice(0, 2))),
  BETADIST: (a: Args) => fromLibrary('BETA.DIST', new Args([...a.a.slice(0, 3), { v: [[true]], grid: false }, ...a.a.slice(3)])),
  BETAINV: (a: Args) => fromLibrary('BETA.INV', a),
  NEGBINOMDIST: (a: Args) => fromLibrary('NEGBINOM.DIST', new Args([...a.a.slice(0, 3), { v: [[false]], grid: false }])),
  HYPGEOMDIST: (a: Args) => fromLibrary('HYPGEOM.DIST', new Args([...a.a.slice(0, 4), { v: [[false]], grid: false }])),
  CONVERT: (a: Args) => {
    // Temperatures, which Formula.js can't do, through kelvin
    const unit = (t: string) => ({ C: 'C', cel: 'C', F: 'F', fah: 'F', K: 'K', kel: 'K', Rank: 'R', Reau: 'E' })[t];
    const [from, to] = [unit(a.t(1)), unit(a.t(2))];
    if (!from || !to) return fromLibrary('CONVERT', a);
    const n = a.n(0);
    const kelvin = from === 'C' ? n + 273.15 : from === 'F' ? ((n + 459.67) * 5) / 9 : from === 'R' ? (n * 5) / 9 : from === 'E' ? n * 1.25 + 273.15 : n;
    const out = to === 'C' ? kelvin - 273.15 : to === 'F' ? (kelvin * 9) / 5 - 459.67 : to === 'R' ? (kelvin * 9) / 5 : to === 'E' ? (kelvin - 273.15) / 1.25 : kelvin;
    return Number(out.toPrecision(14));
  },
} satisfies Record<string, Fn>);
const dist = (name: string, ...xs: CellValue[]) => fromLibrary(name, new Args(xs.map((x) => ({ v: [[x]], grid: false })))) as number;
Object.assign(MANY, {
  'T.TEST': (a: Args) => {
    const [tails, type] = [a.int(2), a.int(3)];
    if (tails < 1 || tails > 2 || type < 1 || type > 3) return fail('#NUM!');
    let t: number;
    let df: number;
    if (type === 1) {
      const [x, y] = a.pairs(0, 1);
      const d = x.map((v, i) => v - y[i]);
      df = d.length - 1;
      t = mean(d) / Math.sqrt(variance(d, true) / d.length);
    } else {
      const [x, y] = [a.nums(0), a.nums(1)];
      const [vx, vy] = [variance(x, true) / x.length, variance(y, true) / y.length];
      if (type === 2) {
        df = x.length + y.length - 2;
        t = (mean(x) - mean(y)) / Math.sqrt(((devsq(x) + devsq(y)) / df) * (1 / x.length + 1 / y.length));
      } else {
        df = (vx + vy) ** 2 / (vx ** 2 / (x.length - 1) + vy ** 2 / (y.length - 1));
        t = (mean(x) - mean(y)) / Math.sqrt(vx + vy);
      }
    }
    if (!Number.isFinite(t)) return fail('#DIV/0!');
    return (dist('BETA.DIST', df / (df + t * t), df / 2, 0.5, true) * tails) / 2;
  },
  'F.TEST': (a: Args) => {
    const [x, y] = [a.nums(0), a.nums(1)];
    const [vx, vy] = [variance(x, true), variance(y, true)];
    if (!vx || !vy) return fail('#DIV/0!');
    const p = dist('F.DIST.RT', vx / vy, x.length - 1, y.length - 1);
    return 2 * Math.min(p, 1 - p);
  },
  'CHISQ.TEST': (a: Args) => {
    const [seen, due] = [a.matrix(0), a.matrix(1)];
    const [R, C] = [seen.length, seen[0].length];
    if (due.length !== R || due[0].length !== C || R * C === 1) return fail('#N/A');
    const x = sum(seen.flatMap((row, i) => row.map((v, j) => (v - due[i][j]) ** 2 / (due[i][j] || fail('#DIV/0!')))));
    return dist('CHISQ.DIST.RT', x, R > 1 && C > 1 ? (R - 1) * (C - 1) : R * C - 1);
  },
} satisfies Record<string, Fn>);

// Which arguments may be a list of values to look up or rank, one answer each, as in LARGE(A1:A9,{1,2,3})
const EACH: Record<string, number[]> = { LARGE: [1], SMALL: [1], 'RANK.EQ': [0], 'RANK.AVG': [0], 'PERCENTILE.EXC': [1], 'QUARTILE.EXC': [1], 'PERCENTRANK.INC': [1], 'PERCENTRANK.EXC': [1], LOOKUP: [0], XMATCH: [0], TRIMMEAN: [1], NETWORKDAYS: [0, 1], 'NETWORKDAYS.INTL': [0, 1], WORKDAY: [0, 1], 'WORKDAY.INTL': [0, 1] };

const known = (name: string) => ALIASES[name] ?? name;
export const isMoreFunction = (name: string) => {
  const n = known(name);
  return Object.hasOwn(ONE, n) || Object.hasOwn(MANY, n) || LIB_ONE.has(n) || LIB_MANY.has(n);
};
export const MORE_FUNCTIONS = [...new Set([...Object.keys(ONE), ...Object.keys(MANY), ...Object.keys(ALIASES), ...LIB_ONE, ...LIB_MANY])].sort();

// Works out one of these functions, or undefined when there's no such function
export function moreFunction(asked: string, args: Arg[]): Out | undefined {
  const name = known(asked);
  if (!isMoreFunction(name)) return undefined;
  const single: Fn | null = Object.hasOwn(ONE, name) ? ONE[name] : (LIB_ONE.has(name) ? (a: Args) => fromLibrary(name, a) : null);
  const run = single ?? MANY[name] ?? ((a: Args) => fromLibrary(name, a));
  const safe = (xs: Arg[]): Out => {
    try {
      const out = run(new Args(xs));
      return typeof out === 'number' ? finite(out) : out;
    } catch (e) {
      return isErr(e) ? e : new SheetError('#VALUE!');
    }
  };
  // Cell by cell, a single value going with every cell
  const lists = (single ? args.map((_, i) => i) : EACH[name] ?? []).filter((i) => args[i] && (args[i].v.length > 1 || (args[i].v[0]?.length ?? 0) > 1));
  if (!lists.length) return safe(args);
  const R = Math.max(...lists.map((i) => args[i].v.length));
  const C = Math.max(...lists.map((i) => args[i].v[0].length));
  return Array.from({ length: R }, (_, r) =>
    Array.from({ length: C }, (_x, c) => {
      const out = safe(args.map((x, i) => (lists.indexOf(i) >= 0 ? { v: [[x.v[x.v.length === 1 ? 0 : r]?.[x.v[0].length === 1 ? 0 : c] ?? (r < x.v.length || x.v.length === 1 ? null : NA)]], grid: false } : x)));
      return Array.isArray(out) ? (out[0]?.[0] ?? null) : out;
    })
  );
}
