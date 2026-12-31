import { describe, expect, it } from 'vitest';
import { Calc, Workbook, displayValue, sheetFromRows } from './spreadsheet';
import { FORMATS, alignsRight, formatKind, stepDecimals, typedEntry, withDecimals } from './sheetFormat';
import { FindOptions, findCells, nextHit, replaceHits } from './sheetFind';
import { passwordOk, passwordRules } from './password';

describe('number formats', () => {
  it('shows dates in the format picked, however they were typed', () => {
    for (const d of ['2026-03-14', '14/03/2026', 46095]) {
      expect(displayValue(d, FORMATS.shortDate)).toBe('14/03/2026');
      expect(displayValue(d, FORMATS.longDate)).toBe('14 March 2026');
      expect(displayValue(d, 'dddd, d mmmm yyyy')).toBe('Saturday, 14 March 2026');
      expect(displayValue(d, 'dd-mmm-yy')).toBe('14-Mar-26');
      expect(displayValue(d, 'mm/dd/yyyy')).toBe('03/14/2026');
    }
    expect(displayValue('2026-03-14')).toBe('2026-03-14');
    expect(displayValue('2026-03-14', 'number')).toBe('46,095.00');
    expect(displayValue('14:30', 'h:mm AM/PM')).toBe('2:30 PM');
    expect(displayValue('Order date', FORMATS.shortDate)).toBe('Order date');
    expect(displayValue(-1, FORMATS.shortDate)).toBe('########');
    expect(alignsRight('2026-03-14', FORMATS.shortDate)).toBe(true);
    expect(alignsRight('2026-03-14')).toBe(false);
  });
  it('keeps the formats saved in earlier answers', () => {
    expect(displayValue(-1234.5, 'currency')).toBe('-£1,234.50');
    expect(displayValue(1234.5, 'number')).toBe('1,234.50');
    expect(displayValue(0.125, 'percent')).toBe('12.5%');
    expect(displayValue('text', 'currency')).toBe('text');
  });
  it('knows what kind each is', () => {
    expect(['general', 'number', 'currency', 'percent', FORMATS.accounting, FORMATS.shortDate, 'mmm-yy', 'hh:mm', '[h]:mm:ss', '# ?/?', '0.00E+00', '@', '0', '£#,##0;[Red]-£#,##0'].map((f) => formatKind(f))).toEqual(
      ['general', 'number', 'currency', 'percent', 'accounting', 'date', 'date', 'time', 'time', 'fraction', 'scientific', 'text', 'number', 'currency']);
  });
  it('moves decimals left and right', () => {
    const show = (v: number, f: string, by: (1 | -1)[]) => displayValue(v, by.reduce((x, b) => stepDecimals(x, b, v), f));
    expect(show(3.14159, 'general', [-1])).toBe('3.1416');
    expect(show(5, 'general', [1, 1])).toBe('5.00');
    expect(show(5, 'general', [-1])).toBe('5');
    expect(show(1234.567, 'currency', [1])).toBe('£1,234.567');
    expect(show(1234.567, 'currency', [-1, -1, -1])).toBe('£1,235');
    expect(show(0.1234, 'percent', [1])).toBe('12.34%');
    expect(show(12345, FORMATS.scientific, [-1])).toBe('1.2E+04');
    expect(stepDecimals(FORMATS.shortDate, 1, '2026-03-14')).toBe(FORMATS.shortDate);
    expect(withDecimals('#,##0;[Red]-#,##0', 1)).toBe('#,##0.0;[Red]-#,##0.0');
    expect(displayValue(-1234.5, withDecimals(FORMATS.accounting, 1)).trim()).toBe('-£1,234.5');
  });
  it('takes typed dates, money and percentages as Excel does', () => {
    expect(typedEntry('14 Mar 2026')).toEqual({ raw: '2026-03-14', format: 'dd-mmm-yy' });
    expect(typedEntry('14/3/26')).toEqual({ raw: '2026-03-14', format: 'dd/mm/yyyy' });
    expect(typedEntry('£5.50')).toEqual({ raw: '£5.50', format: '£#,##0.00' });
    expect(typedEntry('12%')).toEqual({ raw: '12%', format: '0%' });
    expect(typedEntry('007', '@')).toEqual({ raw: "'007" });
    for (const t of ['42', 'Item 14 Mar', '2026-03-14', 'North', '1.2.26']) expect(typedEntry(t)).toEqual({ raw: t });
  });
});

describe('find and replace', () => {
  const wb: Workbook = { sheets: [sheetFromRows('A', [['Amount', 'Note'], ['12 GBP', 'gbp'], ['7 GBP', '=SUM(1,2)'], ['a*b', 'GBP GBP']]), sheetFromRows('B', [['GBP']])] };
  const o = (x: Partial<FindOptions>): FindOptions => ({ find: 'GBP', matchCase: false, whole: false, lookIn: 'formulas', within: 'sheet', by: 'rows', ...x });
  const at = (x: Partial<FindOptions>) => findCells(wb, new Calc(wb), 0, o(x)).map((h) => `${h.sheet}:${h.r}:${h.c}`);
  it('finds by rows, by columns, by case, whole cells, in a selection and in the workbook', () => {
    expect(at({})).toEqual(['0:1:0', '0:1:1', '0:2:0', '0:3:1']);
    expect(at({ by: 'columns' })).toEqual(['0:1:0', '0:2:0', '0:1:1', '0:3:1']);
    expect(at({ matchCase: true })).toEqual(['0:1:0', '0:2:0', '0:3:1']);
    expect(at({ whole: true })).toEqual(['0:1:1']);
    expect(at({ within: 'selection', area: { sheet: 0, r1: 0, r2: 9, c1: 0, c2: 0 } })).toEqual(['0:1:0', '0:2:0']);
    expect(at({ within: 'workbook' })).toHaveLength(5);
    expect(at({ find: '3', lookIn: 'values' })).toEqual(['0:2:1']);
    expect(at({ find: '~*' })).toEqual(['0:3:0']);
    expect(at({ find: '? GBP', whole: true })).toEqual(['0:2:0']);
  });
  it('replaces one match, then the next, then the rest', () => {
    const opts = o({ find: ' GBP' });
    const hits = findCells(wb, new Calc(wb), 0, opts);
    const one = replaceHits(wb, [hits[0]], opts, '');
    expect([one.count, one.wb.sheets[0].cells.A2, one.wb.sheets[0].cells.A3]).toEqual([1, '12', '7 GBP']);
    const left = findCells(one.wb, new Calc(one.wb), 0, opts);
    expect(nextHit(left, hits[0], 'rows')).toEqual({ sheet: 0, r: 2, c: 0 });
    expect(nextHit(left, left[0], 'rows', true)).toEqual(left[left.length - 1]);
    const all = replaceHits(wb, hits, opts, '$&');
    expect([all.count, all.wb.sheets[0].cells.A2]).toEqual([3, '12$&']);
    expect(replaceHits(wb, [{ sheet: 0, r: 1, c: 0 }], o({ find: '*' }), 'x').wb.sheets[0].cells.A2).toBe('x');
  });
});

it('ticks each password requirement as it is met', () => {
  const met = (p: string) => passwordRules(p).map((r) => r.ok);
  expect(met('')).toEqual([false, false, false, false, false]);
  expect(met('abc')).toEqual([false, false, true, false, false]);
  expect(met('Abcdefg1')).toEqual([true, true, true, true, false]);
  expect(passwordOk('Abcdefg1!')).toBe(true);
});
