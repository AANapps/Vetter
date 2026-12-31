import { describe, expect, it } from 'vitest';
import { Calc, parseWorkbook, setCells, workbookStarter } from './spreadsheet';
import { addPivot, pivotDetail, pivotFields, pivotSource, refreshPivot } from './pivot';

const wb = parseWorkbook(workbookStarter([{ name: 'Data', rows: [['Store', 'Day', 'Sales'], ['Leeds', '2026-01-05', 10], ['Bath', '2026-02-05', 5], ['Leeds', '2026-02-06', 7]] }]));
const table = (w: typeof wb, at: number) => {
  const c = new Calc(w);
  const { rows, cols } = w.sheets[at].pivot!.size!;
  return Array.from({ length: rows }, (_, r) => Array.from({ length: cols }, (_, k) => c.value(at, r, k)));
};

describe('PivotTables', () => {
  const made = addPivot(wb, 'Data', 'A1:C4', { rows: ['Store'], values: [{ field: 'Sales', how: 'Sum' }] });
  const at = made.sheets.length - 1;
  it('adds up by row', () => {
    const t = table(made, at);
    expect(t.map((r) => r.map(String))).toEqual(expect.arrayContaining([['Bath', '5'], ['Leeds', '17']]));
    expect(t[t.length - 1][1]).toBe(22);
  });
  it('follows its data when refreshed', () => {
    const next = refreshPivot(setCells(made, 0, { C3: '50' }), at);
    expect(table(next, at).find((r) => r[0] === 'Bath')![1]).toBe(50);
  });
  it('opens the rows behind a number', () => {
    const r = table(made, at).findIndex((x) => x[0] === 'Leeds');
    const d = pivotDetail(made, at, r, 1)!;
    expect(new Calc(d).value(d.sheets.length - 1, 2, 2)).toBe(7);
  });
  it('offers date parts', () => expect(pivotFields(pivotSource(wb, new Calc(wb), made.sheets[at].pivot!)!).join()).toMatch(/Month/));
});

it('named ranges work in formulas, and a bad one is an error, not a crash', () => {
  const named = { ...setCells(wb, 0, { E1: '=SUM(Takings)', E2: '=SUM(Broken)' }), names: { Takings: 'Data!$C$2:$C$4', Broken: '((' } };
  const c = new Calc(named);
  expect(c.value(0, 0, 4)).toBe(22);
  expect(String((c.value(0, 1, 4) as { code?: string })?.code ?? JSON.stringify(c.value(0, 1, 4)))).toMatch(/#/);
});
