import { describe, expect, it } from 'vitest';
import { DA_MODULE_TESTS } from './daModules';
import { EXCEL_FILES } from './excelSims';
import { Question } from '../../types';
import { parseCsv } from '../../lib/csv';
import { checkDesktop, emptyDesktop } from '../../lib/desktop';
import { BiChart } from '../../lib/deskApps';
import { queryRows, runQuery } from '../../lib/powerQuery';
import { Query, Sheet, Workbook, checkSheet, parseWorkbook, sheetFromRows } from '../../lib/spreadsheet';

/**
 * The analyst tests' spreadsheet tasks, worked through as a good candidate would: every check must pass on the model
 * answer, and the workbook as given must not already pass it.
 */

const sheet = (wb: Workbook, name: string) => wb.sheets.find((s) => s.name === name)!;
const lastRow = (s: Sheet) => Math.max(...Object.keys(s.cells).filter((a) => /^A\d/.test(a)).map((a) => Number(a.slice(1))));
// A formula written once and filled down, # standing for the row
const fill = (s: Sheet, col: string, formula: string, to = lastRow(s), from = 2) => {
  for (let r = from; r <= to; r++) s.cells[`${col}${r}`] = formula.replace(/#/g, String(r));
};
const rowsOf = (s: Sheet, cols: string[]) => Array.from({ length: lastRow(s) - 1 }, (_, i) => cols.map((c) => s.cells[`${c}${i + 2}`] ?? ''));
const failures = (q: Question, wb: Workbook) =>
  q.testCases.flatMap((c) => {
    const r = checkSheet(wb, c.input, c.expectedOutput);
    return r.passed ? [] : [`${c.description}: expected ${c.expectedOutput}, got ${r.actual}`];
  });
const region = (v: string) => {
  const t = v.trim().toLowerCase();
  return ({ wset: 'West', nrth: 'North', soth: 'South' } as Record<string, string>)[t] ?? t[0].toUpperCase() + t.slice(1);
};
const unique = (rows: string[][]) => rows.filter((r, i) => r[0] && rows.findIndex((x) => x[0] === r[0]) === i);

// Importing & Cleaning uses two of the tasks again, under its own ids
const own = (id: string) => id.replace(/^prep-/, '');

const ANSWERS: Record<string, (wb: Workbook) => void> = {
  'xls-t1': (wb) => {
    const s = sheet(wb, 'Orders');
    const rows = unique(rowsOf(s, ['A', 'B', 'C', 'D', 'E'])).map((r) => [r[0], r[1], r[2], r[3].replace(' GBP', ''), r[4]]);
    const clean = sheetFromRows('Orders', [['Order ID', 'Customer', 'Region', 'Amount', 'Order date', 'Date', 'First name'], ...rows]);
    fill(clean, 'F', '=DATEVALUE(E#)');
    fill(clean, 'G', '=PROPER(LEFT(TRIM(B#),FIND(" ",TRIM(B#))-1))');
    clean.tables = [{ name: 'Orders', ref: `A1:G${lastRow(clean)}` }];
    wb.sheets = [clean];
  },
  'xls-t2': (wb) => {
    const o = sheet(wb, 'Orders');
    const n = lastRow(o);
    fill(o, 'F', '=XLOOKUP(B#,Products!A:A,Products!B:B,"Not found")');
    fill(o, 'G', '=IFERROR(C#*VLOOKUP(B#,Products!A:C,3,FALSE),0)');
    fill(o, 'H', '=IF(G#>=150,"Large","Small")');
    ['SUM', 'AVERAGE', 'MEDIAN'].forEach((f, i) => (sheet(wb, 'Summary').cells[`B${i + 2}`] = `=${f}(Orders!G2:G${n})`));
    fill(sheet(wb, 'Summary'), 'B', `=SUMIFS(Orders!G:G,Orders!D:D,A#,Orders!E:E,"Web")`, 11, 8);
    fill(sheet(wb, 'Summary'), 'C', `=COUNTIFS(Orders!D:D,A#,Orders!H:H,"Large")`, 11, 8);
  },
  'xls-t3': (wb) => {
    const s = sheet(wb, 'Sales');
    const head = ['A', 'B', 'C', 'D', 'E', 'F', 'G'];
    const rows = rowsOf(s, head).sort((a, b) => Number(b[5]) - Number(a[5]));
    const sorted = sheetFromRows('Sales', [head.map((c) => s.cells[`${c}1`]), ...rows]);
    const n = lastRow(sorted);
    sorted.filter = { ref: `A1:G${n}`, criteria: { 2: { values: ['North'] }, 6: { values: ['Refunded'] } } };
    wb.sheets[wb.sheets.indexOf(s)] = sorted;
    sheet(wb, 'Lists').cells.A2 = `=FILTER(Sales!A2:G${n},(Sales!G2:G${n}="Paid")*(Sales!F2:F${n}>500))`;
  },
  'xls-t4': (wb) => {
    const q: Query = { name: 'Sales', sources: EXCEL_FILES.map((f) => f.name), steps: [{ kind: 'promote' }, { kind: 'remove-blank-rows' }, { kind: 'clean-case', columns: ['Region'], mode: 'proper' }], loadTo: 'Sales' };
    const table = runQuery(q, EXCEL_FILES);
    if (typeof table === 'string') throw new Error(table);
    const sales = sheetFromRows('Sales', queryRows(table));
    const n = lastRow(sales);
    sales.tables = [{ name: 'Sales', ref: `A1:F${n}` }];
    sales.conditional = [{ ref: `F2:F${n}`, rule: 'greater', value: '1000', style: 'green' }];
    sales.slicers = [{ id: 's1', table: 'Sales', column: 'Region', selected: ['West'] }];
    const pivot = sheetFromRows('Pivot', [['Region', 'Sum of Revenue'], ...['East', 'North', 'South', 'West'].map((r) => [r, `=SUMIFS(Sales!F:F,Sales!C:C,"${r}")`])]);
    pivot.charts = [{ id: 'c1', kind: 'column', ref: 'A1:B5', title: 'Revenue by region' }];
    wb.queries = [q];
    wb.sheets.push(sales, pivot);
  },
  'xls-t5': (wb) => {
    const m = sheet(wb, 'Monthly');
    fill(m, 'E', '=B#', 16);
    m.cells.E12 = '=B12-26500';
    fill(m, 'E', '=FORECAST.LINEAR(A#,E$2:E$16,A$2:A$16)', 19, 17);
    m.charts = [{ id: 'c1', kind: 'line', ref: 'D1:E19', title: 'Normal sales' }];
    Object.assign(sheet(wb, 'Plan').cells, { B2: '=SUM(Monthly!E17:E19)', B4: '=B2-B3' });
  },
  'cl-t1': (wb) => {
    const s = sheet(wb, 'Members');
    const rows = unique(rowsOf(s, ['A', 'B', 'C', 'D'])).map((r) => [r[0], r[1], region(r[2]), r[3]]);
    const clean = sheetFromRows('Members', [['Member ID', 'Name', 'Region', 'Age', 'Check'], ...rows]);
    fill(clean, 'E', '=IF(OR(D#="",D#<0,D#>120),"Invalid","OK")');
    clean.cells.J2 = '=COUNTIFS(C:C,"North",E:E,"OK")';
    wb.sheets = [clean];
  },
  'cl-t2': (wb) => {
    const s = sheet(wb, 'Invoices');
    fill(s, 'D', '=VALUE(SUBSTITUTE(SUBSTITUTE(TRIM(C#),"£",""),",",""))');
    fill(s, 'E', '=PROPER(TRIM(B#))');
    fill(s, 'F', '=IF(D#<0,"Credit","Invoice")');
    s.cells.I2 = '=SUMIFS(D:D,F:F,"Invoice")';
  },
  'mt-t1': (wb) => {
    const s = sheet(wb, 'Test');
    fill(s, 'E', '=C#/B#', 3);
    fill(s, 'F', '=D#/B#', 3);
    s.cells.E5 = '=E3/E2-1';
    s.cells.E6 = '=(E3-E2)*100';
  },
  'mt-t2': (wb) => {
    const c = sheet(wb, 'Cohorts');
    fill(c, 'E', '=C#/B#');
    fill(c, 'F', '=D#/B#');
    fill(c, 'G', '=1-D#/C#');
    const p = sheet(wb, 'Payments');
    Object.assign(p.cells, { D2: '=AVERAGE(A:A)', D3: '=MEDIAN(A:A)', D4: '=STDEV.S(A:A)', D5: '=(SUM(A:A)-MAX(A:A))/(COUNT(A:A)-1)' });
    Object.assign(sheet(wb, 'Unit').cells, { B7: '=B2/B3', B8: '=B4/B5', B9: '=B7/B8' });
  },
  'im-t1': (wb) => {
    const files = DA_MODULE_TESTS.find((t) => t.id === 'test-da-importing')!.scenario!.files!;
    wb.sheets.push(sheetFromRows('suppliers', parseCsv(files[0].content).map((r) => r.map((v) => (/^0\d/.test(String(v)) ? `'${v}` : v)))));
    fill(sheet(wb, 'Stock'), 'C', '=XLOOKUP(B#,suppliers!A:A,suppliers!D:D)');
    fill(sheet(wb, 'Prices'), 'C', '=VALUE(SUBSTITUTE(SUBSTITUTE(B#,".",""),",","."))');
    fill(sheet(wb, 'Orders'), 'C', '=DATE(RIGHT(B#,4),MID(B#,4,2),LEFT(B#,2))');
  },
};

describe('data analyst spreadsheet tasks', () => {
  const sheets = DA_MODULE_TESTS.flatMap((t) => t.questions).filter((q) => q.type === 'sheet');

  it('has a model answer for every one', () => {
    expect([...new Set(sheets.map((q) => own(q.id)))].sort()).toEqual(Object.keys(ANSWERS).sort());
  });

  for (const q of sheets) {
    it(`${q.id} ${q.title}: solved work earns every mark, the workbook as given earns none`, () => {
      const start = parseWorkbook(q.starterCode);
      expect(q.testCases.length - failures(q, start).length).toBe(0);
      const wb = parseWorkbook(q.starterCode);
      ANSWERS[own(q.id)](wb);
      expect(failures(q, wb)).toEqual([]);
    });
  }
});

describe('data analyst workplaces', () => {
  it('every test has colleagues, and every email in the inbox comes from one of them', () => {
    for (const t of DA_MODULE_TESTS.filter((x) => x.scenario?.inbox)) {
      const people = (t.scenario?.people ?? []).map((p) => `${p.name} <${p.email}>`);
      expect(people.length, t.id).toBeGreaterThan(0);
      expect(t.scenario?.inbox?.length, t.id).toBeGreaterThan(0);
      t.scenario!.inbox!.forEach((m) => expect(people).toContain(m.from));
    }
  });
});

describe('data analyst dashboard and AI tasks', () => {
  const task = (id: string) => DA_MODULE_TESTS.flatMap((t) => t.questions).find((q) => q.id === id)!;
  const built = (charts: Omit<BiChart, 'id' | 'source'>[]) => {
    const q = task('rp-d1');
    const answer = { ...emptyDesktop(q.desktop!), desk: { bi: { charts: charts.map((c, i) => ({ ...c, id: `c${i}`, source: 'plant_orders_2026.csv' })) } } };
    return checkDesktop(q, JSON.stringify(answer)).filter((r) => !r.passed).map((r) => `${r.description}: ${r.actual}`);
  };
  const delivered = { field: 'Status', values: ['Delivered'] };
  const may = { field: 'Month', values: ['2026-05'] };
  const page = (filters: BiChart['filters'], trend: BiChart['filters']): Omit<BiChart, 'id' | 'source'>[] => [
    // A card keeps whatever category the new visual started with
    { title: 'May plant revenue', kind: 'card', x: 'Order ID', y: 'Revenue', agg: 'sum', filters },
    { title: 'May plant orders', kind: 'card', agg: 'count', filters },
    { title: 'Plant revenue by month', kind: 'line', x: 'Month', y: 'Revenue', agg: 'sum', filters: trend },
    { title: 'May plant revenue by region', kind: 'column', x: 'Region', y: 'Revenue', agg: 'sum', sort: 'value-desc', filters },
    { title: 'Top 5 plants in May', kind: 'bar', x: 'Product', y: 'Revenue', agg: 'sum', sort: 'value-desc', top: 5, filters },
  ];

  it('the dashboard built as asked earns every mark', () => {
    expect(built(page([delivered, may], [delivered]))).toEqual([]);
  });

  it('leaving the refunded orders in loses every figure', () => {
    expect(built(page([may], [])).length).toBe(5);
  });

  it('an untouched desktop earns nothing on any of them', () => {
    for (const id of ['rp-d1', 'rp-d2', 'ai-da-t1', 'ai-da-t2'])
      for (const r of checkDesktop(task(id), '')) expect([r.passed, r.credit ?? 0], `${id} ${r.description}`).toEqual([false, 0]);
  });

  it('every file an agent works from is on the computer', () => {
    for (const id of ['ai-da-t1', 'ai-da-t2']) {
      const cfg = task(id).desktop!;
      for (const t of cfg.work!.agents!.tasks) for (const f of t.data ?? []) expect(cfg.files!.map((x) => x.name)).toContain(f);
    }
  });

  it('question ids are unique within a test', () => {
    for (const t of DA_MODULE_TESTS) expect(new Set(t.questions.map((q) => q.id)).size, t.id).toBe(t.questions.length);
  });
});
