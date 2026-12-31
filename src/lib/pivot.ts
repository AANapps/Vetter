import { Calc, Sheet, SheetPivot, PivotHow, Workbook, cellAddr, freeSheetName, parseNumber, parseRange, rangeText, sheetFromRows, toText, usedSize } from './spreadsheet';
import { dateNumber, serialText } from './sheetDates';

/**
 * PivotTables that stay live: a sheet keeps what its PivotTable is made of (rows, columns, values, filters), and its
 * cells are written from the source data whenever the fields change or it's refreshed, as in Excel. The cells are
 * ordinary values, so formulas, charts and checks read them like any others.
 */

export const PIVOT_HOWS: PivotHow[] = ['Sum', 'Count', 'Average', 'Max', 'Min', 'Distinct count'];
export const PIVOT_SHOWS = [
  { id: undefined, label: 'No calculation' },
  { id: 'total', label: '% of grand total' },
  { id: 'column', label: '% of column total' },
  { id: 'row', label: '% of row total' },
] as const;

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const PARTS = ['Year', 'Quarter', 'Month'] as const;
const partOf = (field: string) => /^(.*) \((Year|Quarter|Month)\)$/.exec(field);

interface Source {
  headers: string[];
  // Each row's cells by header, as shown, and as numbers where they are
  rows: { sheetRow: number; text: string[]; num: (number | null)[] }[];
  dates: Set<string>;
}

// The source as it is now: rows added straight under it are taken in
export function pivotSource(wb: Workbook, calc: Calc, p: SheetPivot): Source | null {
  const s = wb.sheets.findIndex((x) => x.name.toLowerCase() === p.source.toLowerCase());
  const area = parseRange(p.ref);
  if (s < 0 || !area) return null;
  const last = usedSize(wb.sheets[s]).rows - 1;
  const cols = Array.from({ length: area.c2 - area.c1 + 1 }, (_, i) => area.c1 + i);
  let r2 = area.r2;
  while (r2 < last && cols.some((c) => (wb.sheets[s].cells[cellAddr(r2 + 1, c)] ?? '') !== '')) r2++;
  const headers = cols.map((c, i) => toText(calc.value(s, area.r1, c)) || `Column ${i + 1}`);
  const rows: Source['rows'] = [];
  for (let r = area.r1 + 1; r <= r2; r++) {
    const vs = cols.map((c) => calc.value(s, r, c));
    const text = vs.map((v) => (v === null ? '' : toText(v)));
    if (text.every((t) => t === '')) continue;
    rows.push({ sheetRow: r, text, num: vs.map((v) => (typeof v === 'number' ? v : typeof v === 'string' ? parseNumber(v) : null)) });
  }
  const dates = new Set(headers.filter((_, i) => rows.length > 0 && rows.slice(0, 20).every((r) => r.text[i] === '' || (/[-/ ]/.test(r.text[i]) && dateNumber(r.text[i]) !== null))));
  return { headers, rows, dates };
}

// The fields offered: the source's columns, and a date's year, quarter and month
export const pivotFields = (src: Source) => src.headers.flatMap((h) => (src.dates.has(h) ? [h, ...PARTS.map((x) => `${h} (${x})`)] : [h]));

const reader = (src: Source, field: string) => {
  const part = src.headers.includes(field) ? null : partOf(field);
  const i = src.headers.indexOf(part ? part[1] : field);
  return (row: Source['rows'][number]): string => {
    const t = i < 0 ? '' : row.text[i];
    if (!t) return '(blank)';
    if (!part) return t;
    const n = dateNumber(t);
    const iso = n === null ? '' : serialText(n);
    const [y, m] = iso.split('-');
    return !m ? t : part[2] === 'Year' ? y : part[2] === 'Quarter' ? `${y} Q${Math.ceil(Number(m) / 3)}` : `${MONTHS[Number(m) - 1]} ${y}`;
  };
};
const monthKey = (s: string) => {
  const m = /^([A-Z][a-z]{2}) (\d{4})$/.exec(s);
  return m && MONTHS.includes(m[1]) ? `${m[2]}-${String(MONTHS.indexOf(m[1]) + 1).padStart(2, '0')}` : s;
};
const byLabel = (a: string, b: string) => monthKey(a).localeCompare(monthKey(b), undefined, { numeric: true });

export const pivotValues = (src: Source, field: string) => {
  const read = reader(src, field);
  return [...new Set(src.rows.map(read))].sort(byLabel);
};

export const valueName = (v: SheetPivot['values'][number]) => `${v.how} of ${v.field}`;

const SEP = '\u0001';
const keptRows = (src: Source, p: SheetPivot) => {
  const tests = (p.filters ?? []).filter((f) => f.values.length).map((f) => ({ read: reader(src, f.field), values: new Set(f.values) }));
  return src.rows.filter((r) => tests.every((t) => t.values.has(t.read(r))));
};

export function pivotGrid(src: Source, p: SheetPivot): (string | number)[][] {
  const rows = keptRows(src, p);
  const rowRead = p.rows.map((f) => reader(src, f));
  const colRead = p.cols.map((f) => reader(src, f));
  // Labels differing only by case are one group, as in Excel; the first spelling met is the one shown
  const group = (reads: ((r: Source['rows'][number]) => string)[]) => {
    const found = new Map<string, { labels: string[]; rows: Set<Source['rows'][number]> }>();
    for (const r of rows) {
      const labels = reads.map((f) => f(r));
      const key = labels.join(SEP).toLowerCase();
      if (!found.has(key)) found.set(key, { labels, rows: new Set() });
      found.get(key)!.rows.add(r);
    }
    return [...found.values()].sort((a, b) => {
      for (let i = 0; i < a.labels.length; i++) {
        const d = byLabel(a.labels[i], b.labels[i]);
        if (d) return d;
      }
      return 0;
    });
  };
  const total = (xs: Source['rows'], v: SheetPivot['values'][number]) => {
    const i = src.headers.indexOf(v.field);
    if (v.how === 'Count') return xs.filter((r) => r.text[i]).length;
    if (v.how === 'Distinct count') return new Set(xs.map((r) => r.text[i]).filter(Boolean).map((t) => t.toLowerCase())).size;
    const ns = xs.map((r) => r.num[i]).filter((n): n is number => n !== null && n !== undefined);
    const sum = ns.reduce((a, b) => a + b, 0);
    const n = v.how === 'Sum' ? sum : !ns.length ? 0 : v.how === 'Average' ? sum / ns.length : ns.reduce((a, b) => (v.how === 'Max' ? Math.max(a, b) : Math.min(a, b)));
    return Number(n.toFixed(10));
  };
  if (!p.values.length && !p.rows.length && !p.cols.length) return [];
  const rowGroups = p.rows.length ? group(rowRead) : [];
  const colGroups = p.cols.length ? group(colRead) : [];
  const values = p.values;
  const cell = (xs: Source['rows'], v: SheetPivot['values'][number], rowSet: Source['rows'], colSet: Source['rows']) => {
    const n = total(xs, v);
    if (!v.show) return n;
    const of = total(v.show === 'total' ? rows : v.show === 'row' ? rowSet : colSet, v);
    return of ? Number((n / of).toFixed(6)) : 0;
  };
  const line = (rs: Source['rows']) => [
    ...colGroups.flatMap((c) => {
      const both = rs.length === rows.length ? [...c.rows] : rs.filter((r) => c.rows.has(r));
      return values.map((v) => cell(both, v, rs, [...c.rows]));
    }),
    ...values.map((v) => cell(rs, v, rs, rows)),
  ];
  const lead = Math.max(p.rows.length, 1);
  const pad = (labels: (string | number)[]) => [...labels, ...Array(Math.max(0, lead - labels.length)).fill('')];
  if (p.sort && values.length) {
    const dir = p.sort === 'desc' ? -1 : 1;
    // Largest or smallest first, within the row field before it
    rowGroups.sort((a, b) => {
      for (let i = 0; i < a.labels.length - 1; i++) if (a.labels[i] !== b.labels[i]) return byLabel(a.labels[i], b.labels[i]);
      return dir * (total([...a.rows], values[0]) - total([...b.rows], values[0]));
    });
  }
  const colHeads = colGroups.flatMap((c) => values.map((v) => (values.length > 1 ? `${c.labels.join(' ')} · ${valueName(v)}` : c.labels.join(' '))));
  const totals = values.map((v) => (colGroups.length ? (values.length > 1 ? `Total ${valueName(v)}` : 'Grand Total') : valueName(v)));
  const corner = p.rows.length ? (colGroups.length && values.length === 1 && p.rows.length === 1 ? [valueName(values[0])] : p.rows) : [colGroups.length && values[0] ? valueName(values[0]) : ''];
  return [
    [...pad(corner), ...colHeads, ...totals],
    ...rowGroups.map((g) => [...pad(g.labels), ...line([...g.rows])]),
    ...(values.length || rowGroups.length ? [[...pad(['Grand Total']), ...line(rows)]] : []),
  ];
}

// The PivotTable's cells written again from its source, over the ones it wrote before; the rest of the sheet stays
export function refreshPivot(wb: Workbook, at: number, next?: SheetPivot): Workbook {
  const sheet = wb.sheets[at];
  const p = next ?? sheet.pivot;
  if (!p) return wb;
  const src = pivotSource(wb, new Calc(wb), p);
  if (!src) return wb;
  const grid = pivotGrid(src, p);
  const old = sheet.pivot?.size ?? { rows: 0, cols: 0 };
  const size = { rows: grid.length, cols: Math.max(0, ...grid.map((r) => r.length)) };
  const cells = { ...sheet.cells };
  const formats = { ...sheet.formats };
  const styles = { ...sheet.styles };
  for (let r = 0; r < old.rows; r++)
    for (let c = 0; c < old.cols; c++) {
      const a = cellAddr(r, c);
      delete cells[a];
      delete formats[a];
      delete styles[a];
    }
  Object.assign(cells, sheetFromRows('', grid).cells);
  const lead = Math.max(p.rows.length, 1);
  grid.forEach((row, r) =>
    row.forEach((_, c) => {
      const a = cellAddr(r, c);
      const v = c >= lead && p.values.length ? p.values[(c - lead) % p.values.length] : null;
      if (r && v?.show) formats[a] = '0.0%';
      if (r === 0 || r === grid.length - 1) styles[a] = { b: true, fill: '#ddebf7', ...(r ? { bt: true } : { bb: true }) };
    })
  );
  return { ...wb, sheets: wb.sheets.map((s, i) => (i === at ? { ...s, cells, formats, styles, pivot: { ...p, size } } : s)) };
}

export function addPivot(wb: Workbook, source: string, ref: string, start: Partial<SheetPivot> = {}): Workbook {
  const name = freeSheetName(wb, 'Pivot');
  const pivot: SheetPivot = { source, ref, rows: [], cols: [], values: [], ...start };
  const next = { ...wb, sheets: [...wb.sheets, { name, cells: {}, pivot } as Sheet] };
  return refreshPivot(next, next.sheets.length - 1);
}

// The source rows behind one of its numbers (double-clicking it), on a new sheet as Excel does
export function pivotDetail(wb: Workbook, at: number, r: number, c: number): Workbook | null {
  const p = wb.sheets[at].pivot;
  const src = p && pivotSource(wb, new Calc(wb), p);
  if (!p || !src || !p.size || r < 1 || r >= p.size.rows || c >= p.size.cols) return null;
  const lead = Math.max(p.rows.length, 1);
  if (c < lead || !p.values.length) return null;
  const grid = pivotGrid(src, p);
  const labels = r === grid.length - 1 ? null : grid[r].slice(0, p.rows.length).map(String);
  const heads = grid[0].slice(lead);
  const col = c - lead;
  const colLabel = p.cols.length && col < heads.length - p.values.length ? String(heads[col]).split(' · ')[0] : null;
  const rowRead = p.rows.map((f) => reader(src, f));
  const colRead = p.cols.map((f) => reader(src, f));
  const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
  const rows = keptRows(src, p).filter((x) => (!labels || rowRead.every((f, i) => same(f(x), labels[i]))) && (colLabel === null || same(colRead.map((f) => f(x)).join(' '), colLabel)));
  const sheet = sheetFromRows(freeSheetName(wb, 'Detail'), [src.headers, ...rows.map((x) => x.text)]);
  const ref = rangeText({ r1: 0, c1: 0, r2: Math.max(rows.length, 1), c2: src.headers.length - 1 });
  return { ...wb, sheets: [...wb.sheets, { ...sheet, filter: { ref, criteria: {} } }] };
}
