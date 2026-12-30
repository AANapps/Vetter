import { AssessmentTest, Question } from '../../types';
import { formattedStarter, workbookStarter } from '../../lib/spreadsheet';
import { toCsv } from '../../lib/csv';
import { choice, written } from '../questionKit';
import { round2, seeded, sum, tc } from '../simulationKit';
import { colleague, mail } from './daData';

/**
 * Excel for Data Analysis: five workbook tasks and the findings from them in 20 minutes, each titled with the part of
 * the job it tests (user, 2026-12-29: not just sums). Together they cover what an analyst does in Excel every week: cleaning data (duplicates, blanks, numbers and dates stored as text, TRIM and
 * Flash Fill), Excel Tables, sorting and filtering, SUM/AVERAGE/MEDIAN, IF/SUMIFS/COUNTIFS, XLOOKUP, FILTER,
 * PivotTables, Power Query, charts with conditional formatting and slicers, forecasting, and saying what it all means. Each task's numbered steps are marked on the finished workbook; the questions beside it are answered from
 * what the candidate's own work shows (an option picked, or findings written for the manager).
 * The data comes from fixed seeds, so every candidate gets the same workbooks, and every answer is worked out here.
 */

const ASK_MINUTES = 0.5;
const REGIONS = ['North', 'South', 'East', 'West'] as const;
const pick = <T,>(rand: () => number, xs: readonly T[]) => xs[Math.floor(rand() * xs.length)];
const joined = (...cells: string[]) => '=' + cells.join('&" / "&');
const values = (...vs: (string | number)[]) => vs.join(' / ');
const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
};
const pounds = (n: number) => `£${Math.round(n).toLocaleString('en-GB')}`;

type Checks = [step: number, description: string, check: string, expected: string][];
const sheetTask = (id: string, title: string, file: string, prompt: string, sheets: { name: string; rows: (string | number | null)[][] }[], checks: Checks, minutes: number, raw = false): Question => ({
  id,
  title,
  type: 'sheet',
  contextData: file,
  prompt,
  // A colleague's workbook has a styled header row; the till's raw export has none
  starterCode: (raw ? workbookStarter : formattedStarter)(sheets),
  testCases: checks.map(([n, d, c, e], i) => tc(`tc-${id}-${i + 1}`, `Step ${n} · ${d}`, c, e)),
  timeLimitMinutes: minutes,
  weight: minutes * 5,
});
const ask = { minutes: ASK_MINUTES, weight: 2 };

// =====================================================================================================
// Task 1: cleaning a till export, then making it a Table
// =====================================================================================================

const FIRST = ['asha', 'ben', 'chloe', 'dan', 'ella', 'finn', 'gita', 'harry', 'isla', 'jack', 'kemi', 'liam', 'maya', 'noah', 'olivia', 'pete', 'rosa'];
const LAST = ['patel', 'cole', 'wu', 'reid', 'shaw', 'moss', 'rao', 'lim', 'kerr', 'byrne', 'ade', 'hughes', 'okoro', 'walsh'];
const messy = (rand: () => number, s: string) => {
  const cased = rand() < 0.33 ? s.toUpperCase() : rand() < 0.5 ? s : s[0].toUpperCase() + s.slice(1);
  return cased;
};
const C1_N = 74;
const C1 = (() => {
  const rand = seeded(7101);
  return Array.from({ length: C1_N }, (_, i) => {
    const f = FIRST[i % FIRST.length];
    const l = LAST[(i * 5) % LAST.length];
    const day = 2 + Math.floor((i * 29) / C1_N);
    const amount = round2(25 + rand() * 340);
    const style = i % 4;
    const date = style === 0 ? `${String(day).padStart(2, '0')}/03/2026` : style === 1 ? `2026-03-${String(day).padStart(2, '0')}` : style === 2 ? `${day} Mar 2026` : `Mar ${day} 2026`;
    return {
      id: `LK-${1001 + i}`,
      customer: `${rand() < 0.5 ? '  ' : ''}${messy(rand, f)} ${messy(rand, l)}${rand() < 0.4 ? ' ' : ''}`,
      first: f[0].toUpperCase() + f.slice(1),
      region: pick(rand, REGIONS) as string,
      amount,
      // Some amounts came out of the till as text with the currency after them
      amountText: i % 5 === 2 ? `${amount.toFixed(2)} GBP` : String(amount),
      date,
      iso: `2026-03-${String(day).padStart(2, '0')}`,
    };
  });
})();
const C1_DUPES = ['LK-1004', 'LK-1013', 'LK-1038', 'LK-1061'];
const C1_ROWS: (string | number | null)[][] = [];
C1.forEach((o, i) => {
  C1_ROWS.push([o.id, o.customer, o.region, o.amountText, o.date]);
  if (C1_DUPES.includes(o.id)) C1_ROWS.push([o.id, o.customer, o.region, o.amountText, o.date]);
  if (i === 10 || i === 47) C1_ROWS.push([null, null, null, null, null]);
});
const C1_TOTAL = round2(sum(C1.map((o) => o.amount)));
const C1_LAST = C1.length + 1;
const firstCount = (name: string) => C1.filter((o) => o.first === name).length;
const C1_TEXT_AMOUNTS = C1.filter((_, i) => i % 5 === 2).length;

const TASK_CLEAN = sheetTask(
  'xls-t1',
  'Data Cleaning: the Till Export',
  'till_export_march.xlsx',
  `For Marcus Bell, who runs the shops. The Orders sheet is March's till export, straight out of the system. Clean it so it can be analysed, then make it a Table. Keep the columns where they are (A to E).

1. Remove the duplicate orders (the same Order ID twice) and the empty rows, so each order appears once with no gaps.
2. ${C1_TEXT_AMOUNTS} amounts came out as text with " GBP" on the end. Make every amount in column D a number (Find & replace works).
3. Column F, headed Date: each order's date as a real date, from the mixed formats in column E (DATEVALUE), filled down to the last order.
4. Column G, headed First name: each customer's first name, with a capital letter and no spaces (Flash Fill with Ctrl+E, or TRIM, PROPER and LEFT/FIND).
5. Format the data (A1 to G${C1_LAST}) as a Table named Orders.`,
  [{ name: 'Orders', rows: [['Order ID', 'Customer', 'Region', 'Amount', 'Order date'], ...C1_ROWS] }],
  [
    [1, 'Each repeated order appears once', `=${C1_DUPES.map((d) => `COUNTIF(Orders!A:A,"${d}")`).join('+')}`, String(C1_DUPES.length)],
    [1, `All ${C1.length} orders kept, with no gap`, '=COUNTA(Orders!A:A)-1&" / "&COUNTBLANK(Orders!A2:A' + C1_LAST + ')', values(C1.length, 0)],
    [2, 'Every amount is a number', `=COUNT(Orders!D2:D${C1_LAST + 3})&" / "&ROUND(SUM(Orders!D:D),2)`, values(C1.length, C1_TOTAL)],
    [3, 'Every date is a real date', `=COUNTIF(Orders!F:F,"2026-03-*")&" / "&Orders!F${C1_LAST}`, values(C1.length, C1[C1.length - 1].iso)],
    [3, 'Dates are worked out by formula', `=ISFORMULA(Orders!F${C1_LAST})`, 'TRUE'],
    [4, 'First names are clean', joined(...['Asha', 'Chloe', 'Liam'].map((n) => `COUNTIF(Orders!G:G,"${n}")`)), values(firstCount('Asha'), firstCount('Chloe'), firstCount('Liam'))],
    [4, 'No stray spaces in first names', `=SUMPRODUCT(LEN(Orders!G2:G${C1_LAST}))`, String(sum(C1.map((o) => o.first.length)))],
    [5, 'The data is a Table named Orders', '=PRAXA.TABLE("Orders")', `Orders!A1:G${C1_LAST}`],
  ],
  4,
  true
);

// =====================================================================================================
// Task 2: lookups, rules and the numbers a manager asks for
// =====================================================================================================

const PRODUCTS = [
  ['LO-101', 'Trail Tent 2P', 159],
  ['LO-102', 'Ridge Tent 4P', 249],
  ['LO-201', 'Down Sleeping Bag', 119],
  ['LO-302', 'Trail Runners', 99],
  ['LO-401', 'Rain Shell Jacket', 140],
  ['LO-402', 'Fleece Midlayer', 55],
  ['LO-501', 'Camp Stove', 45],
  ['LO-502', 'Titanium Mug', 22],
  ['LO-103', 'Bivvy Bag', 89],
  ['LO-202', 'Self-inflating Mat', 65],
  ['LO-203', 'Travel Pillow', 18],
  ['LO-301', 'Hiking Boots', 135],
  ['LO-303', 'Merino Socks', 16],
  ['LO-403', 'Waterproof Trousers', 75],
  ['LO-503', 'Cookset for Two', 38],
  ['LO-601', 'Head Torch', 32],
  ['LO-602', '65L Rucksack', 170],
  ['LO-603', 'Trekking Poles', 48],
] as const;
const C2 = (() => {
  const rand = seeded(7202);
  const rows = Array.from({ length: 96 }, (_, i) => ({
    id: `LF-${7001 + i}`,
    sku: pick(rand, PRODUCTS)[0] as string,
    qty: 1 + Math.floor(rand() * 3),
    region: pick(rand, REGIONS) as string,
    channel: rand() < 0.55 ? 'Web' : 'Store',
  }));
  rows[17] = { ...rows[17], sku: 'LO-999' };
  return rows;
})();
const price = (sku: string) => PRODUCTS.find((p) => p[0] === sku)?.[2] ?? 0;
const line = (o: (typeof C2)[number]) => o.qty * price(o.sku);
const C2_LAST = C2.length + 1;
const C2_LINES = C2.map(line);
const LARGE = 150;
const inR = (r: string) => C2.filter((o) => o.region === r);
const webSales = (r: string) => sum(inR(r).filter((o) => o.channel === 'Web').map(line));
const bigOrders = (r: string) => inR(r).filter((o) => line(o) >= LARGE).length;
const TOP_WEB = [...REGIONS].sort((a, b) => webSales(b) - webSales(a))[0];

const TASK_LOOKUPS = sheetTask(
  'xls-t2',
  'Data Analysis: Lookups, Rules and Summary',
  'orders_q1.xlsx',
  `The Orders sheet has this quarter's orders; the Products sheet lists every product and its price. Use formulas throughout, filled down to the last order (row ${C2_LAST}).

1. Orders column F (Product): the product name for each SKU, looked up from Products with XLOOKUP (or VLOOKUP or INDEX/MATCH), showing Not found when the SKU isn't listed.
2. Orders column G (Line total): Qty × the product's price, or 0 when the SKU isn't found.
3. Orders column H (Size): Large when the line total is £${LARGE} or more, otherwise Small (IF).
4. Summary sheet, B2 to B4: total sales, the average order and the median order.
5. Summary sheet, rows 8 to 11, for each region: column B the Web channel's sales (SUMIFS), column C the number of Large orders (COUNTIFS).`,
  [
    { name: 'Orders', rows: [['Order ID', 'SKU', 'Qty', 'Region', 'Channel', 'Product', 'Line total', 'Size'], ...C2.map((o) => [o.id, o.sku, o.qty, o.region, o.channel])] },
    { name: 'Products', rows: [['SKU', 'Product', 'Price'], ...PRODUCTS.map((p) => [...p])] },
    {
      name: 'Summary',
      rows: [
        ['Measure', 'Value'],
        ['Total sales'],
        ['Average order'],
        ['Median order'],
        [],
        [],
        ['Region', 'Web sales', 'Large orders'],
        ...REGIONS.map((r) => [r]),
      ],
    },
  ],
  [
    [1, 'Product names are looked up', joined('Orders!F2', `Orders!F${C2_LAST}`), values(PRODUCTS.find((p) => p[0] === C2[0].sku)![1], PRODUCTS.find((p) => p[0] === C2[C2.length - 1].sku)![1])],
    [1, 'The unknown SKU shows Not found, by formula', `=COUNTIF(Orders!F:F,"Not found")&" / "&ISFORMULA(Orders!F${C2_LAST})`, values(1, 'TRUE')],
    [2, 'Line totals are right, by formula', `=SUM(Orders!G2:G${C2_LAST})&" / "&ISFORMULA(Orders!G${C2_LAST})`, values(sum(C2_LINES), 'TRUE')],
    [3, 'Sizes are right, by formula', `=COUNTIF(Orders!H:H,"Large")&" / "&COUNTIF(Orders!H:H,"Small")&" / "&ISFORMULA(Orders!H${C2_LAST})`, values(C2_LINES.filter((n) => n >= LARGE).length, C2_LINES.filter((n) => n < LARGE).length, 'TRUE')],
    [
      4,
      'Total, average and median',
      joined('ROUND(Summary!B2,2)', 'ROUND(Summary!B3,2)', 'ROUND(Summary!B4,2)'),
      values(sum(C2_LINES), round2(sum(C2_LINES) / C2_LINES.length), median(C2_LINES)),
    ],
    [4, 'The measures are formulas', '=AND(ISFORMULA(Summary!B2),ISFORMULA(Summary!B3),ISFORMULA(Summary!B4))', 'TRUE'],
    [5, 'Web sales by region (SUMIFS)', joined('Summary!B8', 'Summary!B9', 'Summary!B10', 'Summary!B11'), values(...REGIONS.map(webSales))],
    [5, 'Large orders by region (COUNTIFS)', joined('Summary!C8', 'Summary!C9', 'Summary!C10', 'Summary!C11'), values(...REGIONS.map(bigOrders))],
  ],
  3
);

// =====================================================================================================
// Task 3: sorting, filtering and a dynamic array to explore the data
// =====================================================================================================

const REPS = ['Priya Shah', 'Tom Hale', 'Ana Ruiz', 'Joe Kent', 'Mia Ford', 'Sam Okafor'];
const ITEMS = ['Tent', 'Sleeping bag', 'Jacket', 'Boots', 'Stove', 'Rucksack', 'Head torch'];
const C3 = (() => {
  const rand = seeded(7303);
  return Array.from({ length: 112 }, (_, i) => {
    const units = 1 + Math.floor(rand() * 6);
    return {
      date: `2026-03-${String(1 + Math.floor((i * 31) / 112)).padStart(2, '0')}`,
      rep: pick(rand, REPS),
      region: pick(rand, REGIONS) as string,
      product: pick(rand, ITEMS),
      units,
      revenue: Math.round(units * (60 + rand() * 140)),
      status: rand() < 0.8 ? 'Paid' : 'Refunded',
    };
  });
})();
// Every revenue different, so sorting has one right answer
const C3_SEEN = new Set<number>();
C3.forEach((s) => {
  while (C3_SEEN.has(s.revenue)) s.revenue++;
  C3_SEEN.add(s.revenue);
});
const C3_LAST = C3.length + 1;
const C3_SORTED = [...C3].sort((a, b) => b.revenue - a.revenue);
// Rows whose rep and product change when sorted, so keeping rows together is checked on rows that really moved
const C3_MOVED = C3_SORTED.map((x, i) => i).filter((i) => C3[i].rep !== C3_SORTED[i].rep && C3[i].product !== C3_SORTED[i].product).slice(0, 3);
const NORTH_REFUNDS = C3.filter((s) => s.region === 'North' && s.status === 'Refunded').length;
const BIG = 500;
const BIG_PAID = C3.filter((s) => s.status === 'Paid' && s.revenue > BIG).length;

const TASK_ANSWERS = sheetTask(
  'xls-t3',
  'Exploring Data: Sort, Filter and Find',
  'march_sales.xlsx',
  `The Sales sheet has every sale in March. Your manager, Hester Vaughan, wants to look into refunds and big sales.

1. Sort the Sales data by Revenue, largest first, keeping each row together.
2. Turn on the filter and show only North sales that were Refunded. Leave the filter on.
3. Lists sheet, A2: one formula that returns every Paid sale with revenue over £${BIG}, all seven columns (FILTER).`,
  [
    { name: 'Sales', rows: [['Date', 'Rep', 'Region', 'Product', 'Units', 'Revenue', 'Status'], ...C3.map((s) => [s.date, s.rep, s.region, s.product, s.units, s.revenue, s.status])] },
    { name: 'Lists', rows: [[`Paid sales over £${BIG}`]] },
  ],
  [
    [1, 'Sorted by revenue, largest first', joined('Sales!F2', 'Sales!F3', `Sales!F${C3_LAST}`), values(C3_SORTED[0].revenue, C3_SORTED[1].revenue, C3_SORTED[C3.length - 1].revenue)],
    [1, 'Each row kept together', joined(...C3_MOVED.map((i) => `Sales!B${i + 2}&"-"&Sales!D${i + 2}`)), values(...C3_MOVED.map((i) => `${C3_SORTED[i].rep}-${C3_SORTED[i].product}`))],
    [2, 'The filter shows North refunds only', '=PRAXA.VISIBLE("Sales")', String(NORTH_REFUNDS)],
    [3, `Paid sales over £${BIG}, every column`, '=ROWS(Lists!A2#)&" / "&COLUMNS(Lists!A2#)&" / "&ISFORMULA(Lists!A2)', values(BIG_PAID, 7, 'TRUE')],
  ],
  2
);

// =====================================================================================================
// Task 4: Power Query, a PivotTable, a chart, conditional formatting and a slicer
// =====================================================================================================

const STORES = ['Leeds', 'York', 'Hull', 'Bath', 'Derby'];
const MONTHS = [
  ['jan', '01'],
  ['feb', '02'],
  ['mar', '03'],
] as const;
const C4 = (() => {
  const rand = seeded(7404);
  return MONTHS.flatMap(([m, mm]) =>
    Array.from({ length: 36 }, (_, i) => {
      const region = pick(rand, REGIONS) as string;
      const units = 2 + Math.floor(rand() * 18);
      return { month: m, date: `2026-${mm}-${String(1 + Math.floor((i * 28) / 36)).padStart(2, '0')}`, store: pick(rand, STORES), region, product: pick(rand, ITEMS), units, revenue: Math.round(units * (40 + rand() * 60)) };
    })
  );
})();
// The files as the stores sent them: regions typed any old way and a blank line in each
const typed = (r: string, i: number) => (i % 3 === 0 ? r.toLowerCase() : i % 3 === 1 ? r.toUpperCase() : r);
export const EXCEL_FILES = MONTHS.map(([m]) => {
  const rows = C4.filter((s) => s.month === m);
  const lines: string[][] = [['Date', 'Store', 'Region', 'Product', 'Units', 'Revenue']];
  rows.forEach((s, i) => {
    lines.push([s.date, s.store, typed(s.region, i), s.product, String(s.units), String(s.revenue)]);
    if (i === 5 || i === 22) lines.push(['', '', '', '', '', '']);
  });
  return { name: `${m}_store_sales.csv`, content: toCsv(lines) };
});
const C4_ROWS = C4.length + 1;
const regionRevenue = (r: string) => sum(C4.filter((s) => s.region === r).map((s) => s.revenue));
const HIGH = 1000;
const HIGH_COUNT = C4.filter((s) => s.revenue > HIGH).length;
const MONTH_TOTALS = MONTHS.map(([m]) => sum(C4.filter((s) => s.month === m).map((s) => s.revenue)));
const BEST_MONTH = ['January', 'February', 'March'][MONTH_TOTALS.indexOf(Math.max(...MONTH_TOTALS))];

const TASK_REPORT = sheetTask(
  'xls-t4',
  'Reporting: PivotTable, Chart and Slicer',
  'q1_report.xlsx',
  `The three monthly store files (jan_store_sales.csv, feb_store_sales.csv, mar_store_sales.csv) are in Files. Build the quarter's report from them.

1. Get data (Power Query): combine the three files into one query named Sales, remove the blank rows, and capitalise each word of Region. Close & Load it (it loads to a sheet called Sales).
2. Insert a PivotTable from the Sales sheet: Rows Region, Values Sum of Revenue (it goes on a sheet called Pivot).
3. Insert a column chart of revenue by region from the PivotTable (the four regions, not the grand total).
4. On the Sales sheet, conditional formatting: highlight every Revenue over £${HIGH.toLocaleString('en-GB')} (column F).
5. Add a slicer on the Sales table for Region, and pick West.`,
  [{ name: 'Report', rows: [['Q1 store report'], ['Build it from the monthly files in Files: Data > Get data.']] }],
  [
    [1, 'Three files combined, blank rows removed', `=COUNTA(Sales!A:A)-1&" / "&AND(ISNUMBER(SEARCH("jan_store",PRAXA.QUERIES())),ISNUMBER(SEARCH("feb_store",PRAXA.QUERIES())),ISNUMBER(SEARCH("mar_store",PRAXA.QUERIES())))`, values(C4.length, 'TRUE')],
    [1, 'Regions capitalised in the query', '=ISNUMBER(SEARCH("clean-case",PRAXA.QUERIES()))&" / "&COUNTIF(Sales!C:C,"North")', values('TRUE', C4.filter((s) => s.region === 'North').length)],
    [2, 'The PivotTable totals each region', joined(...REGIONS.map((r) => `ROUND(VLOOKUP("${r}",Pivot!A:B,2,FALSE),0)`)), values(...REGIONS.map(regionRevenue))],
    [3, 'A column chart of revenue by region', '=OR(ISNUMBER(SEARCH("column region by sum of revenue",PRAXA.CHARTS())),ISNUMBER(SEARCH("bar region by sum of revenue",PRAXA.CHARTS())))', 'TRUE'],
    [4, `Revenue over £${HIGH} highlighted`, `=PRAXA.CFCOUNT(Sales!F2:F${C4_ROWS})`, String(HIGH_COUNT)],
    [5, 'A Region slicer showing West', '=ISNUMBER(SEARCH("sales.region=west",PRAXA.SLICERS()))', 'TRUE'],
  ],
  4
);

// =====================================================================================================
// Task 5: forecasting next quarter from 15 months of sales, with a one-off order to leave out; then the findings
// =====================================================================================================

const NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const monthName = (n: number) => `${NAMES[(n - 1) % 12]} ${2025 + Math.floor((n - 1) / 12)}`;
const C5_N = 15;
const C5_AHEAD = [16, 17, 18];
const ONE_OFF = { month: 11, amount: 26500 };
const C5_NORMAL = (() => {
  const rand = seeded(7505);
  return Array.from({ length: C5_N }, (_, i) => Math.round((42000 + 900 * (i + 1) + (rand() - 0.5) * 2600) / 10) * 10);
})();
const lineThrough = (ys: number[]) => {
  const mx = (ys.length + 1) / 2;
  const my = sum(ys) / ys.length;
  const slope = sum(ys.map((y, i) => (i + 1 - mx) * (y - my))) / sum(ys.map((_, i) => (i + 1 - mx) ** 2));
  return (x: number) => my + slope * (x - mx);
};
const C5_LINE = lineThrough(C5_NORMAL);
const C5_FORECAST = C5_AHEAD.map(C5_LINE);
const C5_TOTAL = sum(C5_FORECAST);
// A target the forecast falls about 4% short of
const C5_TARGET = Math.round((C5_TOTAL * 1.04) / 1000) * 1000;
const C5_GAP = C5_TARGET - C5_TOTAL;
const C5_LAST = 1 + C5_N + C5_AHEAD.length;

const TASK_FORECAST = sheetTask(
  'xls-t5',
  'Forecasting: Next Quarter’s Sales',
  'sales_forecast.xlsx',
  `The Monthly sheet has Larkfield's total sales for the last ${C5_N} months. Forecast April to June 2026 so Hester can compare it with the target.

1. Column E (Normal sales), rows 2 to ${C5_N + 1}: each month's sales with any one-off order taken out (see the notes in column C).
2. Column E, rows ${C5_N + 2} to ${C5_LAST}: the forecast for April, May and June, from the trend in normal sales (FORECAST.LINEAR, using the month numbers in column A).
3. Plan sheet: B2 the forecast for the quarter, and B4 the forecast minus the target.
4. Insert a line chart of Normal sales by month, from January 2025 to June 2026 (D1 to E${C5_LAST}).`,
  [
    {
      name: 'Monthly',
      rows: [
        ['No.', 'Sales', 'Note', 'Month', 'Normal sales'],
        ...C5_NORMAL.map((v, i) => {
          const oneOff = i + 1 === ONE_OFF.month;
          return [i + 1, v + (oneOff ? ONE_OFF.amount : 0), oneOff ? `Includes a one-off school order of ${pounds(ONE_OFF.amount)}` : null, monthName(i + 1)];
        }),
        ...C5_AHEAD.map((n) => [n, null, 'Forecast', monthName(n)]),
      ],
    },
    { name: 'Plan', rows: [['Quarter', 'Apr to Jun 2026'], ['Forecast'], ['Target', C5_TARGET], ['Forecast minus target']] },
  ],
  [
    [1, 'The one-off order is taken out, every other month kept', `=ROUND(SUM(Monthly!E2:E${C5_N + 1}),0)&" / "&ROUND(Monthly!E${ONE_OFF.month + 1},0)`, values(sum(C5_NORMAL), C5_NORMAL[ONE_OFF.month - 1])],
    [2, 'April, May and June follow the trend', joined(...C5_AHEAD.map((n) => `ROUND(Monthly!E${n + 1},0)`)), values(...C5_FORECAST.map(Math.round))],
    [2, 'The forecast is a formula', `=ISFORMULA(Monthly!E${C5_LAST})`, 'TRUE'],
    [3, 'The quarter’s forecast against its target', '=ROUND(Plan!B2,0)&" / "&ROUND(Plan!B4,0)&" / "&ISFORMULA(Plan!B4)', values(Math.round(C5_TOTAL), Math.round(C5_TOTAL - C5_TARGET), 'TRUE')],
    [4, 'A line chart of normal sales by month', '=ISNUMBER(SEARCH("line month by normal sales",PRAXA.CHARTS()))', 'TRUE'],
  ],
  3
);

const FINDINGS = written(
  'xls-t5-a',
  'Findings: Tell Hester What It Means',
  `Hester takes your forecast to the board and isn't a spreadsheet person. Write her 80 to 120 words from your Monthly and Plan sheets: how sales have been going, what you forecast for April to June against the target, what the unusual month was about, how far she can rely on the forecast, and what you suggest.`,
  [
    'Says sales have been growing steadily month on month since January 2025 (by roughly £900 a month)',
    `Gives the forecast for April to June, about ${pounds(C5_TOTAL)}, and that it falls about ${pounds(C5_GAP)} short of the ${pounds(C5_TARGET)} target`,
    `Explains that November's peak was a one-off school order (${pounds(ONE_OFF.amount)}), left out because it can't be counted on again`,
    'Says what limits the forecast: it assumes the trend carries on, with only 15 months of data and no allowance for the season',
    'Ends with a sensible suggestion that follows from the figures (e.g. a plan to close the gap, revisiting the target, or going after more school orders)',
    'Plain words a non-analyst can follow, the main point first',
  ],
  `Sales are growing steadily, by roughly £900 a month since January 2025, but not fast enough to hit next quarter's target. I forecast about ${pounds(C5_TOTAL)} for April to June, about ${pounds(C5_GAP)} short of the ${pounds(C5_TARGET)} target. November looks like a peak, but it was a one-off school order of ${pounds(ONE_OFF.amount)}, so I left it out: we can't count on it again. The forecast assumes the trend carries on, and with only 15 months of data it makes no allowance for the season, so treat it as a guide. I suggest we contact schools now, as one order that size would close the gap.`,
  { minutes: 3, weight: 17, taskId: 'xls-t5' }
);

// =====================================================================================================

const HESTER = colleague('Larkfield Outdoor', 'Hester Vaughan', 'Head of Retail, your manager. Ask about what the numbers are for');
const MARCUS = colleague('Larkfield Outdoor', 'Marcus Bell', 'Shops Manager. Ask about the tills and the store files');

export const EXCEL_SIM_TEST: AssessmentTest = (() => {
  const questions: Question[] = [
    TASK_CLEAN,
    TASK_LOOKUPS,
    choice('xls-t2-a', 'Best Web Region', 'Which region had the highest Web sales this quarter?', [...REGIONS], REGIONS.indexOf(TOP_WEB), { ...ask, taskId: TASK_LOOKUPS.id }),
    TASK_ANSWERS,
    TASK_REPORT,
    choice('xls-t4-a', 'Best Month', 'Which month had the highest total revenue across the stores?', ['January', 'February', 'March'], ['January', 'February', 'March'].indexOf(BEST_MONTH), { ...ask, taskId: TASK_REPORT.id }),
    TASK_FORECAST,
    FINDINGS,
  ];
  const total = sum(questions.map((q) => q.weight));
  const scaled = questions.map((q) => ({ ...q, weight: Math.round((q.weight / total) * 100) }));
  scaled[0].weight += 100 - sum(scaled.map((q) => q.weight));
  return {
    id: 'test-da-excel',
    title: 'Excel',
    description:
      'Five spreadsheet tasks, each a different part of the job: data cleaning (duplicates, blanks, text amounts and dates, Flash Fill); analysis with XLOOKUP, IF, SUMIFS and COUNTIFS; exploring data with sorting, filters and FILTER; a quarterly report with Power Query, a PivotTable, a chart and a slicer; and a forecast for next quarter. Then the candidate states their findings for the manager in plain words.',
    skillsTested: ['Excel', 'Data Cleaning', 'XLOOKUP', 'SUMIFS', 'Dynamic Arrays', 'PivotTables', 'Power Query', 'Charts', 'Forecasting', 'Communicating Findings'],
    roles: ['Data Analyst'] as AssessmentTest['roles'],
    type: 'standard',
    category: 'Data Analysis',
    difficulty: 'Professional',
    passingScore: 70,
    scenario: {
      company: 'Larkfield Outdoor',
      role: 'Data Analyst',
      brief: `Larkfield Outdoor sells camping gear online and in five shops. Colleagues send you spreadsheets to finish; each task opens its own workbook, and the stores' monthly files are in Files.

Use formulas wherever a step asks for them, so the workbook still works when the data changes. Each task's title says which part of the job it covers. Answer the questions beside a task from what your workbook shows.`,
      files: EXCEL_FILES,
      people: [HESTER, MARCUS],
      inbox: [
        mail(MARCUS, 'Fri 17:05', 'Till export and store files', `Hi,

March's till export is your first task. It's a mess, sorry: the till sends some orders twice, puts GBP after some amounts, and writes dates however it likes.

The three monthly store files are in Files. Each shop types its region its own way, and there are blank lines in all of them.

Marcus`),
        mail(HESTER, 'Mon 08:42', 'What I need this morning', `Morning,

Five things for the quarterly review, in this order: a clean March export, the quarter's orders summarised, a look into March's refunds and big sales, the store report with a chart, and a forecast for April to June. Then tell me in plain words what the forecast means: I'm taking it to the board.

Please use formulas where the task asks. I'll be dropping April's data into the same workbooks.

Thanks,
Hester`),
      ],
    },
    questions: scaled,
    totalQuestions: scaled.length,
    estimatedMinutes: 20,
  };
})();
