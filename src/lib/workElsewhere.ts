import { CaseFile, Question } from '../types';
import { fileGrid } from './deskData';
import { Calc, Workbook, cellAddr, checkSheet, parseAddr, rewriteRefs, sheetFromRows, toText, usedSize } from './spreadsheet';

/**
 * Right work in another place: a candidate who answers on a sheet of their own, or in other columns, has still done the
 * work. A spreadsheet check that fails where it looked is tried again where the candidate worked:
 *   1. on each sheet they made, laid out the same way (no AI needed: foundOnOtherSheets)
 *   2. where Corprax's AI says the work is (server/gradeAnswers.ts, type "workbook"). The AI only points at cells; the
 *      same check, with the same expected answer, then runs on them (applyMoves), so it can't pass wrong work
 * Only cells the candidate wrote count: the data they were given, or a given file imported as it came, never does.
 */

type Ref = Parameters<Parameters<typeof rewriteRefs>[1]>[0];
type Check = { id: string; description: string; input: string; expected: string };
export type CheckResult = { id: string; passed: boolean; actual: string; credit?: number; skipped?: boolean };
export type Move = { check: string; from: string; to: string };

const lower = (s: string) => s.trim().toLowerCase();
const formulaOf = (input: string) => {
  const f = input.startsWith('sheet:') ? input.slice(6) : input;
  return f.startsWith('=') ? f : `=${f}`;
};
const refsIn = (formula: string): Ref[] => {
  const out: Ref[] = [];
  rewriteRefs(formula, (r) => (out.push(r), r));
  return out;
};
const sheetOf = (wb: Workbook, ref: Ref) => (ref.sheet === undefined ? wb.sheets[0] : wb.sheets.find((s) => lower(s.name) === lower(ref.sheet!)));
const refKey = (wb: Workbook, r: Ref) => JSON.stringify([lower(r.sheet ?? wb.sheets[0].name), r.a.c, r.a.r, r.b?.c ?? null, r.b?.r ?? null]);
const inRef = (ref: Ref, addr: string) => {
  const p = parseAddr(addr);
  if (!p) return false;
  const b = ref.b ?? ref.a;
  const between = (n: number, x: number, y: number) => n >= Math.min(x, y) && n <= Math.max(x, y);
  return between(p.c, ref.a.c, b.c) && (ref.a.r === null || b.r === null || between(p.r, ref.a.r, b.r));
};

// The cells the candidate wrote, sheet by sheet (by lower-case name)
export function writtenCells(wb: Workbook, starter: Workbook, given: CaseFile[] = []): Map<string, Set<string>> {
  const imports = given.flatMap((f) => {
    const g = fileGrid(f);
    return g ? [sheetFromRows('', g).cells] : [];
  });
  const same = (a: Record<string, string>, b: Record<string, string>) => {
    const filled = (x: Record<string, string>) => Object.keys(x).filter((k) => x[k] !== '');
    const ka = filled(a);
    return ka.length === filled(b).length && ka.every((k) => a[k] === b[k]);
  };
  const out = new Map<string, Set<string>>();
  for (const s of wb.sheets) {
    const was = starter.sheets.find((x) => lower(x.name) === lower(s.name))?.cells;
    if (!was && [...imports, ...starter.sheets.map((x) => x.cells)].some((c) => same(s.cells, c))) continue;
    const mine = Object.keys(s.cells).filter((a) => s.cells[a] !== '' && s.cells[a] !== was?.[a]);
    if (mine.length) out.set(lower(s.name), new Set(mine));
  }
  return out;
}

// The check run again with some references pointed elsewhere; every new place must hold something the candidate wrote
function rerun(wb: Workbook, written: Map<string, Set<string>>, c: Check, move: (r: Ref) => Ref | null) {
  let moved = 0;
  let allowed = true;
  const places = new Set<string>();
  const formula = rewriteRefs(formulaOf(c.input), (r) => {
    const to = move(r);
    if (!to) return r;
    moved++;
    const sheet = sheetOf(wb, to);
    const mine = sheet && written.get(lower(sheet.name));
    if (!sheet || !mine || ![...mine].some((a) => inRef(to, a))) allowed = false;
    else places.add(sheet.name);
    return to;
  });
  if (!moved || !allowed) return null;
  const r = checkSheet(wb, formula, c.expected);
  return r.passed ? { actual: `${r.actual} (found on the sheet “${[...places].join('”, “')}”)` } : null;
}

// Whether a check's answer is particular enough that finding it on another sheet can't be chance
const particular = (c: Check) => c.expected.includes(' / ') || /(?<![A-Za-z$\d])\d{4,}/.test(`${c.expected} ${c.input}`);

const failedChecks = (q: Pick<Question, 'testCases' | 'type'>, results: CheckResult[]): Check[] =>
  q.testCases
    // Words marked against points are read as they are: there's no one right value to find elsewhere
    .filter((tc) => !tc.rubric?.length && (q.type === 'sheet' || tc.input.startsWith('sheet:')) && results.some((r) => r.id === tc.id && !r.passed && !r.skipped))
    .map((tc) => ({ id: tc.id, description: tc.description, input: tc.input, expected: tc.expectedOutput }));

// Step 1: the same layout on another sheet. Returns the checks met there, by id
export function foundOnOtherSheets(q: Pick<Question, 'testCases' | 'type'>, results: CheckResult[], wb: Workbook, starter: Workbook, given: CaseFile[] = []): Record<string, string> {
  const failed = failedChecks(q, results);
  const out: Record<string, string> = {};
  if (!failed.length) return out;
  const written = writtenCells(wb, starter, given);
  const looked = new Set(failed.flatMap((c) => refsIn(formulaOf(c.input)).map((r) => lower(r.sheet ?? wb.sheets[0].name))));
  for (const from of looked)
    for (const s of wb.sheets) {
      if (lower(s.name) === from || !written.has(lower(s.name))) continue;
      const met = failed.flatMap((c) => {
        const r = out[c.id] === undefined ? rerun(wb, written, c, (ref) => (lower(ref.sheet ?? wb.sheets[0].name) === from ? { ...ref, sheet: s.name } : null)) : null;
        return r ? [{ c, actual: r.actual }] : [];
      });
      // Or several plainer answers, all there together: every check that failed on that sheet (two at least), or any three
      const about = failed.filter((c) => refsIn(formulaOf(c.input)).some((r) => lower(r.sheet ?? wb.sheets[0].name) === from));
      const together = met.length >= 3 || (met.length === about.length && met.length >= 2);
      if (together || met.some((m) => particular(m.c))) for (const m of met) out[m.c.id] = m.actual;
    }
  return out;
}

// Step 2: what the AI is shown, or null when the candidate wrote nothing outside the places the checks look
export function workToFind(q: Pick<Question, 'testCases' | 'type'>, results: CheckResult[], wb: Workbook, starter: Workbook, given: CaseFile[] = []): { checks: string; work: string } | null {
  const failed = failedChecks(q, results);
  const written = writtenCells(wb, starter, given);
  if (!failed.length || !written.size) return null;
  const looked = q.testCases.filter((tc) => q.type === 'sheet' || tc.input.startsWith('sheet:')).flatMap((tc) => refsIn(formulaOf(tc.input)));
  const elsewhere = wb.sheets.some((s) => [...(written.get(lower(s.name)) ?? [])].some((a) => !looked.some((r) => sheetOf(wb, r) === s && inRef(r, a))));
  if (!elsewhere) return null;
  const calc = new Calc(wb);
  const mine = wb.sheets.flatMap((s, i) => (written.has(lower(s.name)) ? [{ s, i }] : []));
  const room = Math.floor(15000 / mine.length);
  const work = mine.map(({ s, i }) => {
    const cells = written.get(lower(s.name))!;
    const used = usedSize(s);
    let text = `SHEET ${s.name} (${used.rows} rows)\n`;
    for (let r = 0; r < used.rows && text.length < room; r++) {
      const row: string[] = [];
      for (let c = 0; c < used.cols; c++) {
        const a = cellAddr(r, c);
        const raw = s.cells[a];
        if (!raw) continue;
        row.push(`${a}${cells.has(a) ? '' : ' (given)'}: ${toText(calc.value(i, r, c)).slice(0, 80)}${raw.startsWith('=') ? ` [${raw.slice(0, 100)}]` : ''}`);
      }
      if (row.length) text += `${row.join(' | ')}\n`;
    }
    return text.slice(0, room);
  });
  return {
    checks: failed.map((c) => `${c.id}: ${c.description}\n  formula: ${formulaOf(c.input)}\n  should give: ${c.expected}`).join('\n').slice(0, 15000),
    work: work.join('\n'),
  };
}

// The AI's moves, tried: the checks met with their references pointed where it said, by id
export function applyMoves(q: Pick<Question, 'testCases' | 'type'>, results: CheckResult[], wb: Workbook, starter: Workbook, given: CaseFile[], moves: Move[]): Record<string, string> {
  const written = writtenCells(wb, starter, given);
  const out: Record<string, string> = {};
  const read = (text: string) => {
    const refs = refsIn(`=${String(text).replace(/^=/, '')}`);
    return refs.length === 1 ? refs[0] : null;
  };
  for (const c of failedChecks(q, results)) {
    const to = new Map<string, Ref>();
    for (const m of moves.filter((x) => x.check === c.id)) {
      const a = read(m.from);
      const b = read(m.to);
      // One cell for one cell, a range for a range: the check still reads as much as it did
      if (a && b && !!a.b === !!b.b) to.set(refKey(wb, a), b);
    }
    // Two references read from one place would let one right cell stand for several
    if (new Set([...to.values()].map((r) => refKey(wb, r))).size !== to.size) continue;
    const r = to.size ? rerun(wb, written, c, (ref) => to.get(refKey(wb, ref)) ?? null) : null;
    if (r) out[c.id] = r.actual;
  }
  return out;
}

// Marks the checks met elsewhere as passed
export function credit<T extends CheckResult>(results: T[], met: Record<string, string>): T[] {
  return results.map((r) => (met[r.id] !== undefined ? { ...r, passed: true, credit: undefined, actual: met[r.id] } : r));
}
