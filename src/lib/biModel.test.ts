import { describe, expect, it } from 'vitest';
import { BiChart, Dataset, chartData, chartFamily, chartSeries } from './deskApps';
import { compileMeasure, measureProblem, periodOf, relate, relationProblem } from './biModel';

const sales: Dataset = { name: 'sales.csv', label: 'sales.csv', grid: [['store', 'date', 'qty', 'price'], ['a', '2026-01-05', '2', '3'], ['a', '2026-02-03', '1', '4'], ['b', '2026-02-04', '5', '2']] };
const stores: Dataset = { name: 'stores.csv', label: 'stores.csv', grid: [['id', 'region'], ['a', 'North'], ['b', 'South']] };
const run = (f: string, rows = sales.grid.slice(1)) => compileMeasure(f, sales, [{ name: 'Units', table: 'sales.csv', formula: 'SUM([qty])' }])(rows, sales.grid.slice(1));
const chart = (c: Partial<BiChart>): BiChart => ({ id: 'x', title: '', source: 'sales.csv', kind: 'column', agg: 'sum', y: 'qty', ...c });

describe('BI model', () => {
  it('works out measures', () => {
    expect(run('SUM([qty])')).toBe(8);
    expect(run("SUMX(sales, [qty] * [price])")).toBe(20);
    expect(run('SUM(sales[qty]) + 2 * 3')).toBe(14);
    expect(run('10 - 2 - 3')).toBe(5);
    expect(run('DIVIDE([Units], COUNTROWS(sales))')).toBeCloseTo(8 / 3);
    expect(run('DIVIDE(1, 0)')).toBe(0);
    expect(run('CALCULATE(SUM([qty]), [store] = "a")')).toBe(3);
    expect(run('DISTINCTCOUNT([store])')).toBe(2);
    expect(run('Share = DIVIDE(SUM([qty]), CALCULATE(SUM([qty]), ALL(sales)))', [sales.grid[3]])).toBe(5 / 8);
  });
  it('says what’s wrong with one', () => {
    expect(measureProblem('SUM([nope])', sales, [])).toMatch(/no column or measure/);
    expect(measureProblem('SUM([qty]', sales, [])).toMatch(/Expected/);
    expect(measureProblem('[qty]', sales, [])).toMatch(/how to add up/);
    expect(measureProblem('VLOOKUP([qty])', sales, [])).toMatch(/isn’t a function/);
    expect(measureProblem('SUM([qty])', sales, [])).toBeNull();
    expect(measureProblem('[Loop]', sales, [{ name: 'Loop', table: 'sales.csv', formula: '[Loop]' }])).toMatch(/itself/);
  });
  it('relates tables, many to one only', () => {
    const [d] = relate([sales, stores], [{ from: { table: 'sales.csv', column: 'store' }, to: { table: 'stores.csv', column: 'id' } }]);
    expect(chartData(chart({ x: 'stores.region' }), d)).toMatchObject({ labels: ['North', 'South'], values: [3, 5] });
    expect(relationProblem(stores, 'id', sales, 'store')).toMatch(/more than once/);
    expect(relationProblem(sales, 'store', stores, 'id')).toBeNull();
    expect(relationProblem(sales, 'qty', stores, 'id')).toMatch(/No values match/);
  });
  it('groups dates, splits by a legend and uses measures', () => {
    expect(chartData(chart({ x: 'date', xBy: 'month' }), sales)).toMatchObject({ labels: ['Jan 2026', 'Feb 2026'], values: [2, 6] });
    expect(periodOf('2026-02-04', 'week').label).toBe('2 Feb 2026');
    expect(periodOf('2026-02-02', 'week').label).toBe('2 Feb 2026');
    expect(periodOf('2026-02-01', 'week').label).toBe('26 Jan 2026');
    expect(chartSeries(chart({ x: 'date', xBy: 'month', legend: 'store' }), sales).series).toEqual([{ name: 'a', values: [2, 1] }, { name: 'b', values: [0, 5] }]);
    expect(chartData(chart({ x: 'store', y: 'Value' }), sales, { measures: [{ name: 'Value', table: 'sales.csv', formula: 'SUMX(sales,[qty]*[price])' }] }).values).toEqual([10, 10]);
    expect(chartData(chart({ x: 'store' }), sales, { filters: [{ field: 'store', values: ['b'] }] }).values).toEqual([5]);
  });
  it('marks a version of a visual as that visual', () => expect((['stacked', 'area', 'donut', 'bar'] as const).map(chartFamily)).toEqual(['column', 'line', 'pie', 'bar']));
});
