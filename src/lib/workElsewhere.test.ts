import { describe, expect, it } from 'vitest';
import { STANDARD_ASSESSMENTS } from '../data/mockData';
import { JOB_SIM_ANSWERS } from '../data/modules/jobSimAnswers';
import { Question } from '../types';
import { checkDesktop, emptyDesktop } from './desktop';
import { Workbook, parseWorkbook, sheetFromRows } from './spreadsheet';
import { applyMoves, foundOnOtherSheets, workToFind, writtenCells } from './workElsewhere';

const book = (...sheets: [string, (string | number)[][]][]): Workbook => ({ sheets: sheets.map(([n, rows]) => sheetFromRows(n, rows)) });
const tc = (id: string, input: string, expectedOutput: string) => ({ id, description: id, input, expectedOutput });
const starter = book(['Summary', [['Store', 'Sales']]], ['data', [['Store', 'Sales'], ['Leeds', 1200], ['Leeds', 34], ['Bath', 900]]]);
const q = { type: 'sheet', testCases: [tc('a', 'sheet:=Summary!B2&" / "&Summary!B3', '1234 / 900'), tc('b', 'sheet:=ISFORMULA(Summary!B2)', 'TRUE')] } as unknown as Question;
const failed = q.testCases.map((c) => ({ id: c.id, passed: false, actual: '' }));
const mine = (rows: (string | number)[][], name = 'My answer') => ({ sheets: [...starter.sheets, sheetFromRows(name, rows)] });
const SUM = (s: string) => `=SUMIF(data!A:A,"${s}",data!B:B)`;

describe('work done in another place', () => {
  it('counts on a new sheet laid out the same way, formulas and all', () => {
    const wb = mine([['Store', 'Sales'], ['Leeds', SUM('Leeds')], ['Bath', SUM('Bath')]]);
    expect(Object.keys(foundOnOtherSheets(q, failed, wb, starter))).toEqual(['a', 'b']);
  });
  it('doesn’t count when it’s wrong', () => {
    const wb = mine([['Store', 'Sales'], ['Leeds', 1200], ['Bath', 900]]);
    expect(foundOnOtherSheets(q, failed, wb, starter)).toEqual({});
  });
  it('is found in another layout where the AI points, and only if the check passes there', () => {
    const wb = mine([['Shop', '', 'Total'], ['Bath', '', SUM('Bath')], ['Leeds', '', SUM('Leeds')]]);
    expect(foundOnOtherSheets(q, failed, wb, starter)).toEqual({});
    expect(workToFind(q, failed, wb, starter)?.work).toContain('C3: 1234');
    const move = (from: string, to: string, check = 'a') => ({ check, from, to });
    const at = (...m: ReturnType<typeof move>[]) => Object.keys(applyMoves(q, failed, wb, starter, [], m));
    expect(at(move('Summary!B2', "'My answer'!C3"), move('Summary!B3', "'My answer'!C2"), move('Summary!B2', "'My answer'!C3", 'b'))).toEqual(['a', 'b']);
    expect(at(move('Summary!B2', "'My answer'!C2"), move('Summary!B3', "'My answer'!C3"))).toEqual([]);
    // Never on the data they were given, a sheet that isn't there, or something that isn't a place
    expect(at(move('Summary!B2', 'data!B2'), move('Summary!B3', 'data!B4'))).toEqual([]);
    expect(at(move('Summary!B2', 'Nope!B2'), move('Summary!B3', '900'))).toEqual([]);
  });
  it('ignores a given file imported as it came, and asks no AI when there’s nothing to find', () => {
    const rows = [['Store', 'Sales'], ['Leeds', '1234'], ['Bath', '900']];
    const given = [{ name: 'answer.csv', content: rows.map((r) => r.join(',')).join('\n') }];
    const wb = mine(rows, 'answer');
    expect(writtenCells(wb, starter, given).size).toBe(0);
    expect(foundOnOtherSheets(q, failed, wb, starter, given)).toEqual({});
    expect(workToFind(q, failed, wb, starter, given)).toBeNull();
    expect(workToFind(q, failed, starter, starter)).toBeNull();
  });
});

// Every job simulation's model answer, with what was filled in on each given sheet done on a new sheet instead
describe('job simulations answered on a sheet of the candidate’s own', () => {
  for (const sim of STANDARD_ASSESSMENTS) {
    const answer = JOB_SIM_ANSWERS[sim.id];
    const question = sim.questions[0];
    const cfg = question?.desktop;
    if (!answer || !cfg?.workbook) continue;
    const start = parseWorkbook(cfg.workbook);
    const state = answer(cfg);
    const wb = parseWorkbook(state.workbook);
    const written = writtenCells(wb, start);
    const looked = new Set(question.testCases.flatMap((c) => (c.input.startsWith('sheet:') ? [...c.input.matchAll(/([A-Za-z_]\w*)!/g)].map((m) => m[1].toLowerCase()) : [])));
    for (const given of start.sheets) {
      if (!written.has(given.name.toLowerCase()) || !looked.has(given.name.toLowerCase())) continue;
      it(`${sim.title}: ${given.name}`, () => {
        const moved: Workbook = { sheets: [...wb.sheets.map((s) => (s.name === given.name ? given : s)), { ...wb.sheets.find((s) => s.name === given.name)!, name: 'My work' }] };
        const run = (w: string) => checkDesktop(question, JSON.stringify({ ...state, workbook: w }));
        const after = run(JSON.stringify(moved));
        const lost = run(state.workbook).filter((r) => r.input.startsWith('sheet:') && r.passed && !after.find((x) => x.id === r.id)!.passed);
        if (!lost.length) return;
        // What one plain number can't prove by itself goes to the AI, whose pointer the check then confirms
        expect(workToFind(question, after, moved, start)).toBeTruthy();
        const refs = (input: string) => [...input.matchAll(new RegExp(`\\b${given.name}!(\\$?[A-Z]+\\$?\\d*(?::\\$?[A-Z]+\\$?\\d*)?)`, 'g'))].map((m) => m[1]);
        const moves = lost.flatMap((r) => refs(r.input).map((ref) => ({ check: r.id, from: `${given.name}!${ref}`, to: `'My work'!${ref}` })));
        const met = applyMoves(question, after, moved, start, [], moves);
        expect(lost.filter((r) => met[r.id] === undefined).map((r) => `${r.description}: ${r.input}`)).toEqual([]);
      });
    }
  }
});

describe('dashboards', () => {
  const sim = STANDARD_ASSESSMENTS.find((t) => t.id === 'test-da-sim')!;
  const question = sim.questions[0];
  const cfg = question.desktop!;
  const charts = JOB_SIM_ANSWERS['test-da-sim'](cfg).desk!.bi!.charts;
  const dash = (list: typeof charts) =>
    checkDesktop(question, JSON.stringify({ ...emptyDesktop(cfg), desk: { bi: { charts: list } } }))
      .filter((r) => r.input.startsWith('chart'))
      .map((r) => r.passed);
  it('count under titles of the candidate’s own', () => expect(dash(charts.map((c, i) => ({ ...c, title: `Visual ${i}` })))).toEqual([true, true, true, true]));
  it('count when built from the workbook’s own data', () => {
    const name = (f?: string) => ({ Store: 'store_name', Week: 'week', Sales: 'sales' })[f ?? ''] ?? f;
    expect(dash(charts.map((c) => ({ ...c, source: 'sheet:q1_sales', x: name(c.x), y: name(c.y), filters: c.filters?.map((f) => ({ ...f, field: name(f.field)! })) })))).toEqual([true, true, true, true]);
  });
  it('don’t count when the numbers are wrong', () => expect(dash(charts.map((c) => ({ ...c, title: 'x', agg: 'count' as const })))).toEqual([false, false, false, false]));
});
