import { dateNumber, serialText } from './sheetDates';
import type { Dataset } from './deskApps';

/**
 * The BI app's data model, as Power BI has one: relationships between tables (a lookup table's columns usable with the
 * table that points at it), measures (a small DAX), and dates grouped by year, quarter, month or week.
 */

export interface BiRelation {
  // The many side (each row points at one row of the other), and the one side, whose column has each value once
  from: { table: string; column: string };
  to: { table: string; column: string };
}
export interface BiMeasure {
  name: string;
  table: string;
  formula: string;
}
export type DateBy = 'year' | 'quarter' | 'month' | 'week';

const low = (s: string) => s.trim().toLowerCase();
export const biNumber = (v: string | undefined): number | null => {
  const t = String(v ?? '').replace(/[£$€,%\s]/g, '');
  const n = Number(t);
  return t !== '' && Number.isFinite(n) ? n : null;
};
const short = (label: string) => label.replace(/ \((database|[^()]*\.xlsx|Spreadsheet)\)$/, '').replace(/\.(csv|tsv)$/i, '');

// Why two columns can't be related, or null
export function relationProblem(from: Dataset | undefined, a: string, to: Dataset | undefined, b: string): string | null {
  const i = from?.grid[0].indexOf(a) ?? -1;
  const j = to?.grid[0].indexOf(b) ?? -1;
  if (!from || !to || i < 0 || j < 0) return 'Pick a table and a column on each side.';
  if (from.name === to.name) return 'Pick two different tables.';
  const keys = to.grid.slice(1).map((r) => low(r[j] ?? '')).filter(Boolean);
  if (new Set(keys).size !== keys.length) return `${b} in ${to.label} has the same value more than once, so it can’t be the “one” side. Try it the other way round.`;
  const have = new Set(keys);
  if (!from.grid.slice(1).some((r) => have.has(low(r[i] ?? '')))) return 'No values match between the two columns.';
  return null;
}

// Each table with its related tables' columns beside its own, named Table.Column
export function relate(datasets: Dataset[], relations: BiRelation[] = []): Dataset[] {
  if (!relations.length) return datasets;
  return datasets.map((d) => {
    let grid = d.grid;
    for (const r of relations.filter((x) => x.from.table === d.name)) {
      const to = datasets.find((x) => x.name === r.to.table);
      const i = d.grid[0].indexOf(r.from.column);
      const j = to?.grid[0].indexOf(r.to.column) ?? -1;
      if (!to || i < 0 || j < 0) continue;
      const others = to.grid[0].map((h, k) => ({ h, k })).filter((x) => x.k !== j);
      const found = new Map(to.grid.slice(1).map((row) => [low(row[j] ?? ''), row]));
      grid = grid.map((row, n) => [...row, ...others.map((x) => (n ? found.get(low(row[i] ?? ''))?.[x.k] ?? '' : `${short(to.label)}.${x.h}`))]);
    }
    return grid === d.grid ? d : { ...d, grid };
  });
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
// A date's period: what it sorts by, and what it's called
export function periodOf(text: string, by: DateBy): { key: string; label: string } {
  const n = dateNumber(text);
  if (n === null) return { key: text, label: text || '(Blank)' };
  const [y, m] = serialText(Math.floor(n)).split('-').map(Number);
  if (by === 'year') return { key: `${y}`, label: `${y}` };
  if (by === 'quarter') return { key: `${y}-${Math.ceil(m / 3)}`, label: `Q${Math.ceil(m / 3)} ${y}` };
  if (by === 'month') return { key: `${y}-${String(m).padStart(2, '0')}`, label: `${MONTHS[m - 1]} ${y}` };
  // Weeks start on Monday; day 2 of the calendar's count is a Monday
  const monday = Math.floor(n) - ((Math.floor(n) - 2 + 7) % 7);
  const [wy, wm, wd] = serialText(monday).split('-').map(Number);
  return { key: serialText(monday), label: `${wd} ${MONTHS[wm - 1]} ${wy}` };
}
export const isDateColumn = (d: Dataset | undefined, h: string | undefined) => {
  const i = h && d ? d.grid[0].indexOf(h) : -1;
  if (i < 0) return false;
  const some = d!.grid.slice(1, 25).map((r) => r[i]).filter(Boolean);
  return some.length > 0 && some.every((v) => dateNumber(v) !== null);
};
export const isNumberColumn = (d: Dataset | undefined, h: string | undefined) => {
  const i = h && d ? d.grid[0].indexOf(h) : -1;
  if (i < 0) return false;
  const some = d!.grid.slice(1, 60).map((r) => r[i]).filter((v) => v !== undefined && v !== '');
  return some.length > 0 && some.every((v) => biNumber(v) !== null);
};

// ---------- Measures ----------

type Tok = { k: 'num' | 'str' | 'col' | 'word' | 'op'; v: string };
type Ast =
  | { k: 'num'; v: number }
  | { k: 'str'; v: string }
  | { k: 'col'; v: string }
  | { k: 'table'; v: string }
  | { k: 'op'; op: string; a: Ast; b: Ast }
  | { k: 'fn'; name: string; args: Ast[] };

const TOKEN = /\s*(?:(\d+(?:\.\d+)?)|"((?:[^"]|"")*)"|((?:'[^']+'|[A-Za-z_][\w.]*)?\[[^\]]+\])|('[^']+'|[A-Za-z_][\w.]*)|(<=|>=|<>|&&|\|\||[-+*/(),=<>]))/y;
function tokens(src: string): Tok[] {
  const out: Tok[] = [];
  TOKEN.lastIndex = 0;
  const text = src.trim();
  while (TOKEN.lastIndex < text.length) {
    const at = TOKEN.lastIndex;
    const m = TOKEN.exec(text);
    if (!m) throw new Error(`I can’t read “${text.slice(at, at + 12)}”.`);
    if (m[1] !== undefined) out.push({ k: 'num', v: m[1] });
    else if (m[2] !== undefined) out.push({ k: 'str', v: m[2].replace(/""/g, '"') });
    else if (m[3] !== undefined) out.push({ k: 'col', v: /\[([^\]]+)\]$/.exec(m[3])![1] });
    else if (m[4] !== undefined) out.push({ k: 'word', v: m[4].replace(/^'|'$/g, '') });
    else out.push({ k: 'op', v: m[5] });
  }
  return out;
}
const RANK: Record<string, number> = { '||': 1, '&&': 2, '=': 3, '<>': 3, '<': 3, '>': 3, '<=': 3, '>=': 3, '+': 4, '-': 4, '*': 5, '/': 5 };
function parse(src: string): Ast {
  // "Total Sales = SUM(...)", as measures are written, or the formula alone
  const toks = tokens(src.replace(/^\s*[A-Za-z][\w %£$]*?\s*=(?!=)/, ''));
  let i = 0;
  const next = (v: string) => {
    if (toks[i]?.v !== v || toks[i].k !== 'op') throw new Error(`Expected “${v}”${toks[i] ? ` before “${toks[i].v}”` : ' at the end'}.`);
    i++;
  };
  const one = (): Ast => {
    const t = toks[i++];
    if (!t) throw new Error('The formula ends too soon.');
    if (t.k === 'num') return { k: 'num', v: Number(t.v) };
    if (t.k === 'str') return { k: 'str', v: t.v };
    if (t.k === 'col') return { k: 'col', v: t.v };
    if (t.k === 'op') {
      if (t.v === '(') {
        const e = expr(0);
        next(')');
        return e;
      }
      if (t.v === '-') return { k: 'op', op: '-', a: { k: 'num', v: 0 }, b: one() };
      throw new Error(`“${t.v}” isn’t expected there.`);
    }
    if (toks[i]?.v !== '(') return { k: 'table', v: t.v };
    i++;
    const args: Ast[] = [];
    while (toks[i] && toks[i].v !== ')') {
      args.push(expr(0));
      if (toks[i]?.v === ',') i++;
      else break;
    }
    next(')');
    return { k: 'fn', name: t.v.toUpperCase(), args };
  };
  const expr = (min: number): Ast => {
    let a = one();
    while (toks[i]?.k === 'op' && RANK[toks[i].v] > min) {
      const op = toks[i++].v;
      a = { k: 'op', op, a, b: expr(RANK[op]) };
    }
    return a;
  };
  const out = expr(0);
  if (toks[i]) throw new Error(`“${toks[i].v}” isn’t expected there.`);
  return out;
}

export const DAX_FUNCTIONS = ['SUM', 'AVERAGE', 'MIN', 'MAX', 'COUNT', 'COUNTROWS', 'DISTINCTCOUNT', 'DIVIDE', 'CALCULATE', 'ALL', 'SUMX', 'AVERAGEX', 'IF', 'AND', 'OR', 'NOT', 'ROUND', 'ABS'];

export type MeasureFn = (rows: string[][], all: string[][]) => number;

// A measure ready to run on any group of its table's rows (all: the table before the visual's own grouping)
export function compileMeasure(formula: string, d: Dataset, measures: BiMeasure[] = [], depth = 0): MeasureFn {
  if (depth > 8) throw new Error('A measure can’t use itself.');
  const tree = parse(formula);
  const head = d.grid[0];
  const colAt = (name: string) => head.findIndex((h) => low(h) === low(name) || low(h).endsWith(`.${low(name)}`));
  const used = new Map<string, MeasureFn>();
  const check = (n: Ast): void => {
    if (n.k === 'col' && colAt(n.v) < 0 && !used.has(low(n.v))) {
      const m = measures.find((x) => low(x.name) === low(n.v));
      if (!m) throw new Error(`There’s no column or measure called [${n.v}].`);
      used.set(low(n.v), compileMeasure(m.formula, d, measures, depth + 1));
    }
    if (n.k === 'op') (check(n.a), check(n.b));
    if (n.k === 'fn') {
      if (!DAX_FUNCTIONS.includes(n.name)) throw new Error(`${n.name} isn’t a function here. Use ${DAX_FUNCTIONS.join(', ')}.`);
      const need = ({ DIVIDE: 2, IF: 2, SUMX: 2, AVERAGEX: 2, CALCULATE: 1, ROUND: 1 } as Record<string, number>)[n.name] ?? (n.name === 'COUNTROWS' || n.name === 'ALL' ? 0 : 1);
      if (n.args.length < need) throw new Error(`${n.name} needs ${need === 1 ? 'something' : `${need} things`} in its brackets.`);
      n.args.forEach(check);
      if (['SUM', 'AVERAGE', 'MIN', 'MAX', 'COUNT', 'DISTINCTCOUNT'].includes(n.name) && (n.args[0].k !== 'col' || colAt(n.args[0].v) < 0)) throw new Error(`${n.name} takes one column, e.g. ${n.name}([${head.find((h) => isNumberColumn(d, h)) ?? head[0]}]).`);
    }
  };
  check(tree);
  type Ctx = { rows: string[][]; all: string[][]; row?: string[] };
  const num = (v: number | string) => (typeof v === 'number' ? v : biNumber(v) ?? 0);
  const run = (n: Ast, c: Ctx): number | string => {
    switch (n.k) {
      case 'num':
      case 'str':
        return n.v;
      case 'table':
        throw new Error(`${n.v} is a table: use COUNTROWS or name a column.`);
      case 'col': {
        const i = colAt(n.v);
        if (i < 0) return used.get(low(n.v))!(c.rows, c.all);
        if (!c.row) throw new Error(`Say how to add up [${n.v}], e.g. SUM([${n.v}]).`);
        return biNumber(c.row[i]) ?? c.row[i] ?? '';
      }
      case 'op': {
        const a = run(n.a, c);
        const b = run(n.b, c);
        const text = typeof a === 'string' && typeof b === 'string';
        const d2 = text ? low(a as string).localeCompare(low(b as string)) : num(a) - num(b);
        switch (n.op) {
          case '+': return num(a) + num(b);
          case '-': return num(a) - num(b);
          case '*': return num(a) * num(b);
          case '/': return num(a) / num(b);
          case '&&': return a && b ? 1 : 0;
          case '||': return a || b ? 1 : 0;
          case '=': return d2 === 0 ? 1 : 0;
          case '<>': return d2 !== 0 ? 1 : 0;
          case '<': return d2 < 0 ? 1 : 0;
          case '>': return d2 > 0 ? 1 : 0;
          case '<=': return d2 <= 0 ? 1 : 0;
          default: return d2 >= 0 ? 1 : 0;
        }
      }
      case 'fn': {
        const col = () => c.rows.map((r) => r[colAt((n.args[0] as { v: string }).v)] ?? '');
        const ns = () => col().map(biNumber).filter((x): x is number => x !== null);
        const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
        switch (n.name) {
          case 'SUM': return sum(ns());
          case 'AVERAGE': { const xs = ns(); return xs.length ? sum(xs) / xs.length : 0; }
          case 'MIN': { const xs = ns(); return xs.length ? xs.reduce((a, b) => Math.min(a, b)) : 0; }
          case 'MAX': { const xs = ns(); return xs.length ? xs.reduce((a, b) => Math.max(a, b)) : 0; }
          case 'COUNT': return col().filter((x) => x !== '').length;
          case 'DISTINCTCOUNT': return new Set(col().map(low).filter(Boolean)).size;
          case 'COUNTROWS': return c.rows.length;
          case 'DIVIDE': { const b = num(run(n.args[1], c)); return b ? num(run(n.args[0], c)) / b : n.args[2] ? num(run(n.args[2], c)) : 0; }
          case 'ROUND': { const p = 10 ** (n.args[1] ? num(run(n.args[1], c)) : 0); return Math.round(num(run(n.args[0], c)) * p) / p; }
          case 'ABS': return Math.abs(num(run(n.args[0], c)));
          case 'IF': return run(n.args[0], c) ? run(n.args[1], c) : n.args[2] ? run(n.args[2], c) : 0;
          case 'AND': return n.args.every((a) => run(a, c)) ? 1 : 0;
          case 'OR': return n.args.some((a) => run(a, c)) ? 1 : 0;
          case 'NOT': return run(n.args[0], c) ? 0 : 1;
          case 'SUMX':
          case 'AVERAGEX': {
            const xs = c.rows.map((row) => num(run(n.args[1], { ...c, row })));
            return n.name === 'SUMX' ? sum(xs) : xs.length ? sum(xs) / xs.length : 0;
          }
          case 'CALCULATE': {
            let rows = c.rows;
            if (n.args.slice(1).some((a) => a.k === 'fn' && a.name === 'ALL')) rows = c.all;
            for (const f of n.args.slice(1)) if (!(f.k === 'fn' && f.name === 'ALL')) rows = rows.filter((row) => run(f, { ...c, row }));
            return run(n.args[0], { rows, all: c.all });
          }
          default: throw new Error(`${n.name} goes inside CALCULATE.`);
        }
      }
    }
  };
  return (rows, all) => {
    const v = num(run(tree, { rows, all }));
    return Number.isFinite(v) ? v : 0;
  };
}

// What's wrong with a measure, in words, or null when it works
export function measureProblem(formula: string, d: Dataset, measures: BiMeasure[]): string | null {
  try {
    compileMeasure(formula, d, measures)(d.grid.slice(1, 50), d.grid.slice(1));
    return null;
  } catch (e) {
    return (e as Error).message;
  }
}
