import { AssessmentTest, DataTable, Question, TestScenario } from '../../types';
import { formattedStarter, workbookStarter } from '../../lib/spreadsheet';
import { databaseStarter } from '../../lib/databaseWork';
import { parseCsv, toCsv } from '../../lib/csv';
import { SQL_SETS, PYTHON_SETS, CLEANING_SETS, REPORTING_SETS, METRICS_SETS, IMPORTING_SETS, POWERBI_SETS, TABLEAU_SETS } from './daSets';
import { simTask } from './simKit';
import { forField } from './moduleField';
import { EXCEL_SIM_TEST } from './excelSims';
import { powerBiApp } from './powerbiApp';
import { tableauApp } from './tableauApp';
import { round2, seeded, sum, tc } from '../simulationKit';
import { colleague, fullName, mail } from './daData';

/**
 * The Data Analyst modules: one Mid-level test per tool or skill, about 20 minutes. Every question is about the
 * module's own tool or skill. First two question sets (daSets.ts: a piece of the tool in use with four questions of
 * different kinds about it), then two practical tasks, each one workbook, database, data file or app with four numbered
 * questions in it (Q1 to Q4), each question marked on its own checks.
 * The data is generated from fixed seeds, so it's the same for every candidate, and every expected answer is worked out
 * here.
 */

const DA = ['Data Analyst'] as AssessmentTest['roles'];
const TASK_WEIGHT = 30;
const TASK_MINUTES = 5;

// A task's checks, by question: each Q's checks are named after it, so the result shows how each question went
type Checks = [question: number, description: string, check: string, expected?: string][];
const named = (id: string, checks: Checks) => checks.map(([n, d, c, e], i) => tc(`tc-${id}-${i + 1}`, `Q${n} · ${d}`, c, e ?? ''));

const sheetTask = (id: string, title: string, file: string, prompt: string, sheets: { name: string; rows: (string | number | null)[][] }[], checks: Checks, raw = false): Question => ({
  id,
  title,
  type: 'sheet',
  contextData: file,
  prompt,
  // A colleague's workbook has a styled header row; a system's raw export has none
  starterCode: (raw ? workbookStarter : formattedStarter)(sheets),
  testCases: named(id, checks),
  timeLimitMinutes: TASK_MINUTES,
  weight: TASK_WEIGHT,
});

// A database task: the candidate creates views; each check reads one, compared with the same view built by the solution
const dbTask = (id: string, title: string, database: string, prompt: string, tables: DataTable[], starter: string, solution: string, checks: Checks): Question => ({
  id,
  title,
  type: 'database',
  contextData: database,
  prompt,
  tables,
  starterCode: databaseStarter(starter),
  solutionCode: solution,
  testCases: named(id, checks),
  timeLimitMinutes: TASK_MINUTES,
  weight: TASK_WEIGHT,
});

// A Python task: one program answers all four questions. Its input is the question (q1 to q4) on the first line, then
// the data as CSV, and what it prints for that question is compared with the expected output. Each question runs on two
// files, so the answer has to be worked out, not typed in. The expected output is hidden: printing it is the task
const pyStarter = (questions: string[]) => `import sys
import pandas as pd

question = sys.stdin.readline().strip()  # q1, q2, q3 or q4
df = pd.read_csv(sys.stdin)

${questions.map((q, i) => `${i ? 'elif' : 'if'} question == 'q${i + 1}':\n    # Q${i + 1}: ${q}\n    pass`).join('\n')}
`;
const pyTask = (
  id: string,
  title: string,
  prompt: string,
  questions: string[],
  files: [name: string, csv: string][],
  expected: ((csv: string) => string)[],
  solution: string
): Question => ({
  id,
  title,
  type: 'code',
  language: 'python',
  prompt,
  starterCode: pyStarter(questions),
  solutionCode: solution,
  testCases: questions.flatMap((_, q) =>
    files.map(([name, csv], f) => ({ id: `tc-${id}-${q + 1}-${f + 1}`, description: `Q${q + 1} · ${name}`, input: `q${q + 1}\n${csv}`, expectedOutput: expected[q](csv), isHidden: true }))
  ),
  timeLimitMinutes: TASK_MINUTES,
  weight: TASK_WEIGHT,
});


// The question sets come first, the practical tasks last
const moduleTest = (id: string, title: string, description: string, skillsTested: string[], scenario: TestScenario, practical: Question[], sets: Question[]): AssessmentTest => {
  // Marks scaled to 100, the heaviest question taking any rounding difference
  const raw = [...sets, ...practical];
  const total = raw.reduce((n, q) => n + q.weight, 0) || 1;
  const questions = raw.map((q) => ({ ...q, weight: Math.round((q.weight / total) * 100) }));
  const drift = 100 - questions.reduce((n, q) => n + q.weight, 0);
  if (drift) {
    const top = questions.reduce((a, b) => (b.weight > a.weight ? b : a));
    top.weight += drift;
  }
  return {
    id,
    title,
    description,
    skillsTested,
    roles: DA,
    type: 'standard',
    category: 'Data Analysis',
    difficulty: 'Professional',
    passingScore: 70,
    scenario,
    questions,
    totalQuestions: questions.filter((q) => q.type !== 'case').length,
    estimatedMinutes: 20,
  };
};

const money = (n: number) => n.toFixed(2);
const pick = <T,>(rand: () => number, xs: readonly T[]) => xs[Math.floor(rand() * xs.length)];
const REGIONS = ['North', 'South', 'East', 'West'] as const;
const r4 = (n: number) => Math.round(n * 1e4) / 1e4;
const titleCase = (s: string) => s.trim().toLowerCase().replace(/(^|[^a-zà-ÿ’'])([a-zà-ÿ])/g, (_, a, b) => a + b.toUpperCase());
// Several cells read as one check: "a / b / c" (a | would mean "either answer" to the marker)
const joined = (...cells: string[]) => '=' + cells.join('&" / "&');
const values = (...vs: (string | number)[]) => vs.join(' / ');
const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
};


// Fernway, the houseplant shop most of the modules are about, and the people there who ask for things
const FW = {
  nadia: colleague('Fernway', 'Nadia Rahman', 'Head of E-commerce. Ask about the web shop, customers and refunds'),
  tom: colleague('Fernway', 'Tom Ellery', 'Regional Sales Manager. Ask about regions, targets and shops'),
  grace: colleague('Fernway', 'Grace Oduya', 'Finance Manager. Ask about revenue and how it is counted'),
  luca: colleague('Fernway', 'Luca Marin', 'Supply Chain Coordinator. Ask about suppliers, stock and price lists'),
};
const FW_PRODUCTS = [
  ['P01', 'Monstera Deliciosa', 'Plants', 34],
  ['P02', 'Snake Plant', 'Plants', 22],
  ['P03', 'Fiddle Leaf Fig', 'Plants', 48],
  ['P04', 'Golden Pothos', 'Plants', 14],
  ['P05', 'Peace Lily', 'Plants', 19],
  ['P06', 'Calathea Orbifolia', 'Plants', 27],
  ['P07', 'Terracotta Pot 15cm', 'Pots', 8.5],
  ['P08', 'Glazed Planter 20cm', 'Pots', 24],
  ['P09', 'Hanging Basket', 'Pots', 16.5],
  ['P10', 'Peat-free Compost 10L', 'Care', 9],
  ['P11', 'Liquid Plant Food', 'Care', 7.5],
  ['P12', 'Brass Mister', 'Care', 18],
] as const;

// =====================================================================================================
// SQL
// =====================================================================================================

const SQ_CITIES: Record<string, string[]> = { North: ['Leeds', 'Newcastle', 'York'], South: ['Brighton', 'Southampton', 'Reading'], East: ['Norwich', 'Cambridge', 'Ipswich'], West: ['Bristol', 'Exeter', 'Bath'] };
const SQ_CUSTOMERS = (() => {
  const rand = seeded(6161);
  return Array.from({ length: 64 }, (_, i) => {
    const region = pick(rand, REGIONS);
    // Signed up in turn, from June 2025 to late March 2026
    const signup_date = new Date(Date.UTC(2025, 5, 2) + Math.floor((i * 294) / 63 + rand() * 4) * 86400000).toISOString().slice(0, 10);
    return { customer_id: `C${101 + i}`, name: fullName(i), city: pick(rand, SQ_CITIES[region]), region: region as string, signup_date };
  });
})();
// Signed up but never bought
const SQ_QUIET = [6, 19, 27, 38, 45, 58, 63].map((i) => SQ_CUSTOMERS[i].customer_id);
const SQ_ORDERS = (() => {
  const rand = seeded(6262);
  const active = SQ_CUSTOMERS.filter((c) => !SQ_QUIET.includes(c.customer_id));
  return Array.from({ length: 330 }, (_, i) => {
    const order_date = new Date(Date.UTC(2026, 0, 1) + Math.floor((i * 90) / 330) * 86400000).toISOString().slice(0, 10);
    // Only customers who had signed up by then, some of them far keener than others
    const open = active.filter((c) => c.signup_date <= order_date);
    const { customer_id } = open[Math.floor(rand() ** 1.7 * open.length)];
    const status = rand() < 0.86 ? 'delivered' : rand() < 0.6 ? 'refunded' : 'cancelled';
    const items = Array.from({ length: 1 + Math.floor(rand() * 2.6) }, () => {
      const [product_id, , , unit_price] = pick(rand, FW_PRODUCTS);
      return { product_id: product_id as string, quantity: 1 + Math.floor(rand() ** 2 * 3), unit_price: unit_price as number };
    }).filter((x, j, all) => all.findIndex((y) => y.product_id === x.product_id) === j);
    const goods = sum(items.map((x) => x.quantity * x.unit_price));
    // What was paid: the goods, delivery on smaller orders, and now and then a 10% code
    const amount = round2(goods * (rand() < 0.2 ? 0.9 : 1) + (goods < 40 ? 4.95 : 0));
    return { order_id: 50231 + i, customer_id, order_date, status, channel: rand() < 0.62 ? 'web' : 'app', amount, items };
  });
})();
const SQ_TABLES: DataTable[] = [
  { name: 'customers', columns: ['customer_id', 'name', 'city', 'region', 'signup_date'], rows: SQ_CUSTOMERS.map((c) => ({ ...c })) },
  { name: 'orders', columns: ['order_id', 'customer_id', 'order_date', 'status', 'channel', 'amount'], rows: SQ_ORDERS.map(({ items: _, ...o }) => o) },
  { name: 'order_items', columns: ['order_id', 'product_id', 'quantity', 'unit_price'], rows: SQ_ORDERS.flatMap((o) => o.items.map((x) => ({ order_id: o.order_id, ...x }))) },
  { name: 'products', columns: ['product_id', 'name', 'category'], rows: FW_PRODUCTS.map(([product_id, name, category]) => ({ product_id, name, category })) },
];
const SQ_DB = 'fernway_shop';

const SQL_TEST = moduleTest(
  'test-da-sql',
  'SQL',
  'Two database tasks of four queries each on an online shop’s orders, order lines, products and customers (filtering, joining and grouping, finding what’s missing, window functions, dates, rates and repeat customers), then four questions on how SQL works.',
  ['SQL', 'Joins', 'Aggregation', 'Window Functions'],
  {
    company: 'Fernway',
    role: 'Data Analyst',
    brief: `Fernway sells houseplants online. Its shop database has four tables:

• customers: customer_id, name, city, region, signup_date
• orders: order_id, customer_id, order_date, status ('delivered', 'refunded' or 'cancelled'), channel, amount (what the customer paid)
• order_items: order_id, product_id, quantity, unit_price
• products: product_id, name, category

The first quarter of 2026 has just closed and colleagues want numbers from it; their emails are in your inbox. Save each answer as a view with the name given, so it can be checked. Only delivered orders count as revenue.`,
    people: [FW.nadia, FW.tom, FW.grace],
    inbox: [
      mail(FW.grace, 'Fri 16:20', 'How we count revenue', `Hi,

Welcome aboard. One rule that trips everyone up: only delivered orders are revenue. Refunded and cancelled orders stay in the orders table, so leave them out unless somebody asks about them.

Thanks,
Grace`),
      mail(FW.tom, 'Mon 08:36', 'Q1 numbers for the regional review', `Morning,

I'm presenting Q1 to the regional leads at 11. Could you pull revenue by region, the big March orders, and who our best customers are in each region?

Also, a few people seem to have signed up and never bought anything. I'd like to write to them, so a list please.

Cheers,
Tom`),
      mail(FW.nadia, 'Mon 08:51', 'Refunds and repeat buyers', `Hi,

Two worries before the trading meeting. Refunds feel higher than usual: what share of orders is refunded each month? And I want to know how quickly new sign-ups place a first order, and who keeps coming back.

What each product category sold would help too.

Nadia`),
    ],
  },
  [
    dbTask(
      'sql-t1',
      'Customers and Revenue',
      SQ_DB,
      `Tom Ellery, the Regional Sales Manager, needs these for this morning's review of January to March 2026.

Q1. View big_orders: every delivered order in March 2026 worth more than £100, with order_id, customer_id and amount.
Q2. View region_revenue: one row per region with delivered orders: region, orders (the number of delivered orders) and revenue (their total, rounded to 2 decimal places).
Q3. View no_orders: customer_id and name of every customer who has never placed an order of any kind.
Q4. View region_leaders: each customer's delivered revenue (customer_id, region, revenue rounded to 2 decimal places) and rank_in_region, 1 for the highest in their region.`,
      SQ_TABLES,
      '-- Q1\nCREATE VIEW big_orders AS\nSELECT\n\n-- Q2\n\n-- Q3\n\n-- Q4 (tip: RANK() OVER (PARTITION BY ... ORDER BY ...))\n',
      `CREATE VIEW big_orders AS SELECT order_id, customer_id, amount FROM orders WHERE status = 'delivered' AND order_date >= '2026-03-01' AND order_date < '2026-04-01' AND amount > 100;
CREATE VIEW region_revenue AS SELECT c.region, COUNT(*) AS orders, ROUND(SUM(o.amount), 2) AS revenue FROM orders o JOIN customers c ON c.customer_id = o.customer_id WHERE o.status = 'delivered' GROUP BY c.region;
CREATE VIEW no_orders AS SELECT c.customer_id, c.name FROM customers c LEFT JOIN orders o ON o.customer_id = c.customer_id WHERE o.order_id IS NULL;
CREATE VIEW region_leaders AS SELECT customer_id, region, revenue, RANK() OVER (PARTITION BY region ORDER BY revenue DESC) AS rank_in_region FROM (SELECT c.customer_id, c.region, ROUND(SUM(o.amount), 2) AS revenue FROM orders o JOIN customers c ON c.customer_id = o.customer_id WHERE o.status = 'delivered' GROUP BY c.customer_id, c.region);`,
      [
        [1, 'The right orders, with their customers and amounts', 'SELECT order_id, customer_id, amount FROM big_orders ORDER BY order_id'],
        [2, 'Order counts by region are right', 'SELECT region, orders FROM region_revenue ORDER BY region'],
        [2, 'Revenue by region is right', 'SELECT region, revenue FROM region_revenue ORDER BY region'],
        [3, 'Exactly the customers with no orders', 'SELECT customer_id, name FROM no_orders ORDER BY customer_id'],
        [4, 'Each customer’s revenue is right', 'SELECT customer_id, revenue FROM region_leaders ORDER BY customer_id'],
        [4, 'Ranks restart in each region, highest first', 'SELECT customer_id, rank_in_region FROM region_leaders ORDER BY customer_id'],
      ]
    ),
    dbTask(
      'sql-t2',
      'Products, Refunds and Habits',
      SQ_DB,
      `Nadia Rahman, Head of E-commerce, wants these before the trading meeting.

Q1. View category_sales: one row per product category: category, units (the total quantity sold) and sales (quantity × unit_price, rounded to 2 decimal places), from delivered orders only.
Q2. View refund_rate: month (as 'YYYY-MM'), orders (every order that month, any status), refunded (how many were refunded) and refund_rate (refunded ÷ orders, rounded to 3 decimal places).
Q3. View first_orders: for each customer who has ordered, customer_id, first_order (the date of their first order of any status) and days_to_first (whole days from signup_date to first_order).
Q4. View repeat_customers: customer_id and delivered_orders for customers with 8 or more delivered orders.`,
      SQ_TABLES,
      "-- Q1\nCREATE VIEW category_sales AS\nSELECT\n\n-- Q2 (tip: strftime('%Y-%m', order_date))\n\n-- Q3 (tip: julianday())\n\n-- Q4\n",
      `CREATE VIEW category_sales AS SELECT p.category, SUM(i.quantity) AS units, ROUND(SUM(i.quantity * i.unit_price), 2) AS sales FROM order_items i JOIN orders o ON o.order_id = i.order_id JOIN products p ON p.product_id = i.product_id WHERE o.status = 'delivered' GROUP BY p.category;
CREATE VIEW refund_rate AS SELECT strftime('%Y-%m', order_date) AS month, COUNT(*) AS orders, SUM(status = 'refunded') AS refunded, ROUND(SUM(status = 'refunded') * 1.0 / COUNT(*), 3) AS refund_rate FROM orders GROUP BY month;
CREATE VIEW first_orders AS SELECT c.customer_id, MIN(o.order_date) AS first_order, CAST(julianday(MIN(o.order_date)) - julianday(c.signup_date) AS INTEGER) AS days_to_first FROM customers c JOIN orders o ON o.customer_id = c.customer_id GROUP BY c.customer_id;
CREATE VIEW repeat_customers AS SELECT customer_id, COUNT(*) AS delivered_orders FROM orders WHERE status = 'delivered' GROUP BY customer_id HAVING COUNT(*) >= 8;`,
      [
        [1, 'Units by category are right', 'SELECT category, units FROM category_sales ORDER BY category'],
        [1, 'Sales by category are right', 'SELECT category, sales FROM category_sales ORDER BY category'],
        [2, 'Orders and refunds by month are right', 'SELECT month, orders, refunded FROM refund_rate ORDER BY month'],
        [2, 'Refund rate is right', 'SELECT month, refund_rate FROM refund_rate ORDER BY month'],
        [3, 'First orders are right', 'SELECT customer_id, first_order FROM first_orders ORDER BY customer_id'],
        [3, 'Days from signup are right', 'SELECT customer_id, days_to_first FROM first_orders ORDER BY customer_id'],
        [4, 'Exactly the repeat customers', 'SELECT customer_id, delivered_orders FROM repeat_customers ORDER BY customer_id'],
      ]
    ),
  ],
  SQL_SETS
);

// =====================================================================================================
// Python (pandas)
// =====================================================================================================

interface PyRow {
  order_id: number;
  date: string;
  customer_id: string;
  region: string;
  product: string;
  quantity: number;
  status: string;
  amount: number | null;
}
const PY_COLUMNS = ['order_id', 'date', 'customer_id', 'region', 'product', 'quantity', 'status', 'amount'] as const;
const pyRows = (seed: number, n: number, messy = false): PyRow[] => {
  const rand = seeded(seed);
  const rows: PyRow[] = Array.from({ length: n }, (_, i) => {
    const [, product, , price] = pick(rand, FW_PRODUCTS);
    const quantity = 1 + Math.floor(rand() ** 2 * 4);
    return {
      order_id: 48211 + i,
      date: new Date(Date.UTC(2026, 0, 2) + Math.floor((i * 88) / n) * 86400000).toISOString().slice(0, 10),
      customer_id: `C${101 + Math.floor(rand() * 64)}`,
      region: pick(rand, REGIONS),
      product,
      quantity,
      status: rand() < 0.88 ? 'delivered' : 'refunded',
      amount: round2(quantity * price + (rand() < 0.4 ? 4.95 : 0)),
    };
  });
  if (!messy) return rows;
  // What the shop's export really does: regions typed any way, amounts missing, and orders sent twice when it retries
  const out: PyRow[] = [];
  rows.forEach((r, i) => {
    const region = i % 9 === 2 ? `  ${r.region.toLowerCase()} ` : i % 11 === 6 ? r.region.toUpperCase() : i % 17 === 4 ? `${r.region} ` : r.region;
    const row = { ...r, region, amount: i % 16 === 5 ? null : r.amount };
    out.push(row);
    if (i % 13 === 5) out.push({ ...row });
  });
  out.push({ ...out[1] }, { ...out[4] });
  return out;
};
const pyCsv = (rows: PyRow[]) => toCsv([[...PY_COLUMNS], ...rows.map((r) => PY_COLUMNS.map((c) => r[c] ?? ''))]);
const parsePy = (csv: string): PyRow[] =>
  parseCsv(csv)
    .slice(1)
    .filter((r) => r.length > 1)
    .map((r) => {
      const at = (c: (typeof PY_COLUMNS)[number]) => String(r[PY_COLUMNS.indexOf(c)] ?? '');
      return { order_id: Number(at('order_id')), date: at('date'), customer_id: at('customer_id'), region: at('region'), product: at('product'), quantity: Number(at('quantity')), status: at('status'), amount: at('amount') === '' ? null : Number(at('amount')) };
    });
const PY_A = pyCsv(pyRows(7101, 140));
const PY_B = pyCsv(pyRows(7102, 96));
const PY_MA = pyCsv(pyRows(7103, 120, true));
const PY_MB = pyCsv(pyRows(7104, 88, true));

const delivered = (rows: PyRow[]) => rows.filter((r) => r.status === 'delivered');
const amountOf = (rows: PyRow[]) => sum(rows.map((r) => r.amount ?? 0));
const byKey = (rows: PyRow[], key: (r: PyRow) => string) =>
  [...new Set(rows.map(key))]
    .sort()
    .map((k) => `${k},${money(amountOf(delivered(rows).filter((r) => key(r) === k)))}`)
    .join('\n');
const deduped = (rows: PyRow[]) => {
  const seen = new Set<number>();
  return rows.filter((r) => (seen.has(r.order_id) ? false : (seen.add(r.order_id), true))).map((r) => ({ ...r, region: titleCase(r.region) }));
};

const PYTHON_TEST = moduleTest(
  'test-da-python',
  'Python',
  'Two pandas tasks of four questions each on real data (filtering, grouping, dates and rates; removing duplicates, missing values and tidying text), then four questions on how pandas works.',
  ['Python', 'pandas', 'Data Cleaning', 'Aggregation'],
  {
    company: 'Fernway',
    role: 'Data Analyst',
    brief: `Fernway's order exports are CSV files with the columns order_id, date (YYYY-MM-DD), customer_id, region, product, quantity, status ('delivered' or 'refunded') and amount. Two of them are in Files, so you can see what the data looks like: orders_q1.csv for the first task, orders_q1_raw.csv for the second.

In each task one program answers four questions. It's given the question (q1 to q4) on the first line, then the file; the starter code reads both and has a branch for each question. Print exactly what the question asks. Each question is run on two different files, so work the answer out from the data.`,
    people: [FW.nadia, FW.grace],
    files: [
      { name: 'orders_q1.csv', content: PY_A },
      { name: 'orders_q1_raw.csv', content: PY_MA },
    ],
    inbox: [
      mail(FW.nadia, 'Mon 08:40', 'Can we stop doing this by hand?', `Hi,

Every quarter somebody spends a morning in a spreadsheet working out delivered orders, revenue by region and by month, and the refund rate. Could you write a script that does it from the export? It has to work on next quarter's file too.

Thanks,
Nadia`),
      mail(FW.grace, 'Mon 08:55', 'Warning about the raw export', `Hi,

The raw export repeats some orders when it retries, regions are typed any old way, and a few amounts come out blank. Please clean it before anyone quotes a total from it.

Grace`),
    ],
  },
  [
    pyTask(
      'py-t1',
      'Orders by Region and Month',
      `Q1. Print two lines: the number of delivered orders, then their total amount to 2 decimal places (e.g. 1234.50).
Q2. Print one line per region, in alphabetical order, as region,revenue: the total of its delivered orders to 2 decimal places (e.g. East,512.40). A region whose orders were all refunded shows 0.00.
Q3. Print one line per month in the file, earliest first, as YYYY-MM,revenue: that month's delivered total to 2 decimal places.
Q4. Print the percentage of orders that were refunded, to 1 decimal place (e.g. 14.3).`,
      ['delivered orders and their total', 'delivered revenue by region', 'delivered revenue by month', 'percentage of orders refunded'],
      [
        ['right on the first file', PY_A],
        ['right on the second file', PY_B],
      ],
      [
        (c) => `${delivered(parsePy(c)).length}\n${money(amountOf(delivered(parsePy(c))))}`,
        (c) => byKey(parsePy(c), (r) => r.region),
        (c) => byKey(parsePy(c), (r) => r.date.slice(0, 7)),
        (c) => {
          const rows = parsePy(c);
          return ((rows.filter((r) => r.status === 'refunded').length / rows.length) * 100).toFixed(1);
        },
      ],
      `import sys
import pandas as pd

question = sys.stdin.readline().strip()
df = pd.read_csv(sys.stdin)
df['delivered'] = df['amount'].where(df['status'] == 'delivered', 0)

if question == 'q1':
    d = df[df['status'] == 'delivered']
    print(len(d))
    print(f"{d['amount'].sum():.2f}")
elif question == 'q2':
    for region, total in df.groupby('region')['delivered'].sum().sort_index().items():
        print(f"{region},{total:.2f}")
elif question == 'q3':
    df['month'] = pd.to_datetime(df['date']).dt.strftime('%Y-%m')
    for month, total in df.groupby('month')['delivered'].sum().sort_index().items():
        print(f"{month},{total:.2f}")
elif question == 'q4':
    print(f"{(df['status'] == 'refunded').mean() * 100:.1f}")
`
    ),
    pyTask(
      'py-t2',
      'Clean the Export',
      `This export has problems: some orders appear twice (the same order_id), some regions have stray spaces or the wrong capitals, and some amounts are missing. In every question, first keep only the first copy of each order_id.

Q1. Print the number of orders left.
Q2. Print how many of them have a missing amount.
Q3. Tidy region to the form North, South, East, West, then print the distinct regions in alphabetical order separated by commas (e.g. East,North,South).
Q4. Print the total amount of delivered orders to 2 decimal places, leaving out missing amounts.`,
      ['orders left after removing duplicates', 'missing amounts', 'tidy distinct regions', 'delivered total without missing amounts'],
      [
        ['right on the first file', PY_MA],
        ['right on the second file', PY_MB],
      ],
      [
        (c) => String(deduped(parsePy(c)).length),
        (c) => String(deduped(parsePy(c)).filter((r) => r.amount === null).length),
        (c) => [...new Set(deduped(parsePy(c)).map((r) => r.region))].sort().join(','),
        (c) => money(amountOf(delivered(deduped(parsePy(c))))),
      ],
      `import sys
import pandas as pd

question = sys.stdin.readline().strip()
df = pd.read_csv(sys.stdin)
df = df.drop_duplicates(subset='order_id', keep='first')

if question == 'q1':
    print(len(df))
elif question == 'q2':
    print(df['amount'].isna().sum())
elif question == 'q3':
    df['region'] = df['region'].str.strip().str.title()
    print(','.join(sorted(df['region'].unique())))
elif question == 'q4':
    print(f"{df.loc[df['status'] == 'delivered', 'amount'].sum():.2f}")
`
    ),
  ],
  PYTHON_SETS
);

// =====================================================================================================
// Data Cleaning
// =====================================================================================================

const CL_CLUBS = ['Harbourside', 'Station Road', 'The Mill', 'Kingsway', 'Riverside'];
const CL_MEMBERS = (() => {
  const rand = seeded(8181);
  return Array.from({ length: 96 }, (_, i) => ({
    id: `M${2041 + i}`,
    name: fullName(i + 200),
    region: pick(rand, REGIONS) as string,
    age: (18 + Math.floor(rand() * 52)) as number | null,
    club: pick(rand, CL_CLUBS),
    joined: `202${3 + Math.floor(rand() * 3)}-${String(1 + Math.floor(rand() * 12)).padStart(2, '0')}-${String(1 + Math.floor(rand() * 28)).padStart(2, '0')}`,
  }));
})();
// Regions as they were typed (and what was meant), and ages that can't be right
const CL_MESS: Record<number, [typed: string, meant: string]> = {
  3: ['north ', 'North'], 8: ['SOUTH', 'South'], 14: [' East', 'East'], 21: ['Wset', 'West'], 27: ['west', 'West'], 33: ['Nrth', 'North'], 40: ['south ', 'South'],
  46: ['EAST', 'East'], 52: ['  North', 'North'], 59: ['Wset', 'West'], 66: ['Soth', 'South'], 71: ['nORTH', 'North'], 80: ['east ', 'East'], 88: [' WEST ', 'West'],
};
const CL_AGES: Record<number, number | null> = { 11: null, 30: -4, 49: 214, 62: null, 77: 199, 90: 0 };
const CL_ROWS = CL_MEMBERS.map((m, i) => ({ ...m, raw: CL_MESS[i]?.[0] ?? m.region, region: CL_MESS[i]?.[1] ?? m.region, age: i in CL_AGES ? CL_AGES[i] : m.age }));
const clId = (i: number) => CL_MEMBERS[i].id;
const CL_DUPES = [5, 17, 36, 54, 73].map(clId);
// The old system wrote a repeated member again a few rows further on
const CL_EXPORT = (() => {
  const out: typeof CL_ROWS = [];
  CL_ROWS.forEach((m, i) => {
    out.push(m);
    const late = CL_ROWS[i - 3];
    if (late && CL_DUPES.includes(late.id)) out.push(late);
  });
  return out;
})();
const clValid = (m: (typeof CL_ROWS)[number]) => m.age !== null && m.age >= 0 && m.age <= 120;
const CL_INVALID = CL_ROWS.filter((m) => !clValid(m)).length;

const CL_CUSTOMERS = ['Harbour Foods', 'Brightline Ltd', 'Northwind Catering', 'Greenleaf Supplies', 'Oakfield Dairy', 'Summit Fitness', 'Parkside Cleaning', 'Riverbank Laundry'];
const CL_INVOICES = (() => {
  const rand = seeded(8282);
  const first: [string, string, string, number][] = [
    ['', '  harbour foods ', '£1,250.00', 1250],
    ['', 'BRIGHTLINE LTD', ' 45 ', 45],
    ['', 'northwind catering', '£312.50', 312.5],
    ['', ' Greenleaf  supplies', '2,040', 2040],
    ['', 'harbour foods', '-£40.00', -40],
  ];
  const rest = Array.from({ length: 43 }, (_, i): [string, string, string, number] => {
    const name = pick(rand, CL_CUSTOMERS);
    const customer = [name.toLowerCase(), `${name.toUpperCase()} `, ` ${name}`, name.replace(' ', '  '), name][Math.floor(rand() * 5)];
    const credit = i % 9 === 4;
    const n = round2((credit ? 15 : 60) + rand() * (credit ? 180 : 2600));
    const grouped = n.toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return ['', customer, credit ? `-£${grouped}` : [`£${grouped}`, grouped, ` ${n.toFixed(2)} `, `£ ${grouped}`][Math.floor(rand() * 4)], credit ? -n : n];
  });
  return [...first, ...rest].map(([, c, a, n], i) => [`INV-${3101 + i}`, c, a, n] as const);
})();
const CL_INV_LAST = CL_INVOICES.length + 1;
const CL_CREDITS = CL_INVOICES.filter((r) => r[3] < 0).length;
const clName = (i: number) => titleCase(CL_INVOICES[i][1].replace(/\s+/g, ' '));

const BW = {
  leah: colleague('Brightwell Gyms', 'Leah Whitcombe', 'Membership Manager. Ask about members, clubs and the new system'),
  paul: colleague('Brightwell Gyms', 'Paul Senior', 'Finance Officer. Ask about invoices and credit notes'),
};

const CLEANING_TEST = moduleTest(
  'test-da-cleaning',
  'Data Cleaning',
  'Two cleaning tasks of four questions each in a working spreadsheet (duplicates, inconsistent categories, invalid values, numbers and names stored badly), then four questions on cleaning data properly.',
  ['Data Cleaning', 'Data Quality', 'Validation', 'Excel'],
  {
    company: 'Brightwell Gyms',
    role: 'Data Analyst',
    brief: `Brightwell Gyms is moving its records into a new system, and the old exports are messy. Each task opens its own workbook. Fix the data so the new system gets it right.`,
    people: [BW.leah, BW.paul],
    inbox: [
      mail(BW.paul, 'Fri 15:47', 'Old invoice list', `Hi,

Here's the invoice list from the old finance system. It saved every amount as text, some with pound signs, some with spaces, and nobody ever agreed how to type a customer's name. I need the real invoiced total, and credit notes are not invoices.

Thanks,
Paul`),
      mail(BW.leah, 'Mon 08:44', 'Member export for the new system', `Morning,

The new system goes live tonight and it will reject anything that isn't clean. I've spotted members listed twice, regions typed by hand on the front desk, and at least one member who is apparently 214 years old.

Please don't delete anyone we should keep!

Leah`),
    ],
  },
  [
    sheetTask(
      'cl-t1',
      'The Member Export',
      'members_export.xlsx',
      `The new membership system loads this tonight, for Leah Whitcombe, the Membership Manager. Work on the Members sheet itself.

Q1. The export repeated some members: the same Member ID on two identical rows, not always next to each other. Leave one row per member, starting at A1 with no blank rows, and don't lose anyone.
Q2. Region was typed by hand. Make every value in column C read exactly North, South, East or West (no spaces, typos or odd capitals).
Q3. Column E (Check): with a formula on every row, show Invalid when Age is blank, below 0 or above 120, and OK otherwise.
Q4. In J2, with a formula, the number of North members whose Check is OK.`,
      [{ name: 'Members', rows: [['Member ID', 'Name', 'Region', 'Age', 'Check', 'Home club', 'Joined', null, null, 'Valid North members'], ...CL_EXPORT.map((m) => [m.id, m.name, m.raw, m.age, null, m.club, m.joined])] }],
      [
        [1, 'Each repeated member appears once', `=${CL_DUPES.map((d) => `COUNTIF(Members!A:A,"${d}")`).join('+')}`, String(CL_DUPES.length)],
        [1, `No member lost: ${CL_MEMBERS.length} remain`, '=COUNTA(Members!A:A)-1', String(CL_MEMBERS.length)],
        [2, 'Every region is one of the four', '=COUNTIF(Members!C:C,"North")+COUNTIF(Members!C:C,"South")+COUNTIF(Members!C:C,"East")+COUNTIF(Members!C:C,"West")', String(CL_MEMBERS.length)],
        [2, 'The typos went to the right region', joined(...([[21, 'West'], [33, 'North'], [66, 'South']] as const).map(([i, r]) => `COUNTIFS(Members!A:A,"${clId(i)}",Members!C:C,"${r}")`)), values(1, 1, 1)],
        [3, 'The invalid ages are flagged', joined('COUNTIF(Members!E:E,"Invalid")', 'COUNTIF(Members!E:E,"OK")'), values(CL_INVALID, CL_MEMBERS.length - CL_INVALID)],
        [3, 'A blank age is caught, and 0 is allowed', joined(`COUNTIFS(Members!A:A,"${clId(11)}",Members!E:E,"Invalid")`, `COUNTIFS(Members!A:A,"${clId(90)}",Members!E:E,"OK")`), values(1, 1)],
        [4, 'Valid North members are counted', '=Members!J2', String(CL_ROWS.filter((m) => m.region === 'North' && clValid(m)).length)],
        [4, 'Worked out by formula', '=ISFORMULA(Members!J2)', 'TRUE'],
      ],
      true
    ),
    sheetTask(
      'cl-t2',
      'The Invoice List',
      'invoices.xlsx',
      `The Invoices sheet came from the old finance system, for Paul Senior in Finance. Use formulas on every row (2 to ${CL_INV_LAST}).

Q1. Column D (Amount Value): the Amount as a real number. Amounts came in as text such as "£1,250.00" and " 45 "; credit notes are negative ("-£40.00").
Q2. Column E (Customer Clean): the customer name with no extra spaces, each word capitalised (e.g. Harbour Foods).
Q3. Column F (Type): Credit when the amount is negative, otherwise Invoice.
Q4. In I2, the total of invoices only, leaving credit notes out.`,
      [{ name: 'Invoices', rows: [['Invoice', 'Customer', 'Amount', 'Amount Value', 'Customer Clean', 'Type', null, null, 'Invoiced total'], ...CL_INVOICES.map(([i, c, a]) => [i, c, `'${a}`])] }],
      [
        [1, 'Every amount is a number', `=COUNT(Invoices!D2:D${CL_INV_LAST})`, String(CL_INVOICES.length)],
        [1, 'The amounts are right', joined('Invoices!D2', 'Invoices!D3', 'Invoices!D6', `ROUND(SUM(Invoices!D2:D${CL_INV_LAST}),2)`), values(1250, 45, -40, round2(sum(CL_INVOICES.map((r) => r[3]))))],
        [2, 'Customer names are tidy', joined('Invoices!E2', 'Invoices!E5', `Invoices!E${CL_INV_LAST}`), values('Harbour Foods', 'Greenleaf Supplies', clName(CL_INVOICES.length - 1))],
        [3, 'Credit notes are marked', joined(`COUNTIF(Invoices!F2:F${CL_INV_LAST},"Credit")`, `COUNTIF(Invoices!F2:F${CL_INV_LAST},"Invoice")`), values(CL_CREDITS, CL_INVOICES.length - CL_CREDITS)],
        [4, 'The invoiced total is right', '=ROUND(Invoices!I2,2)', String(round2(sum(CL_INVOICES.map((r) => r[3]).filter((n) => n > 0))))],
        [4, 'Worked out by formula', `=AND(ISFORMULA(Invoices!D${CL_INV_LAST}),ISFORMULA(Invoices!E${CL_INV_LAST}),ISFORMULA(Invoices!F${CL_INV_LAST}),ISFORMULA(Invoices!I2))`, 'TRUE'],
      ],
      true
    ),
  ],
  CLEANING_SETS
);

// =====================================================================================================
// Dashboards & Reporting
// =====================================================================================================

const RP_ORDERS = (() => {
  const rand = seeded(9393);
  return Array.from({ length: 168 }, (_, i) => {
    const [, product, , price] = pick(rand, FW_PRODUCTS);
    const units = 1 + Math.floor(rand() ** 2 * 5);
    return { id: 51874 + i, month: i < 76 ? '2026-04' : '2026-05', region: pick(rand, REGIONS) as string, product, units, revenue: round2(units * price + (rand() < 0.35 ? 4.95 : 0)) };
  });
})();
const rpRev = (m: string, r?: string) => round2(sum(RP_ORDERS.filter((o) => o.month === m && (!r || o.region === r)).map((o) => o.revenue)));
const RP_APR = rpRev('2026-04');
const RP_MAY = rpRev('2026-05');
const RP_MAY_N = RP_ORDERS.filter((o) => o.month === '2026-05').length;
// One exactly on 90% and one exactly on target, where a careless rule goes wrong
const RP_TARGETS = [
  ['Scotland', 18500, 19240], ['North East', 12000, 10800], ['North West', 24500, 23120], ['Yorkshire', 21000, 21000], ['East Midlands', 16500, 14190], ['West Midlands', 22000, 22660],
  ['East of England', 19500, 17940], ['London', 48000, 51360], ['South East', 36500, 31755], ['South West', 20500, 20090], ['Wales', 13500, 11610],
] as const;
const rag = (pct: number) => (pct >= 1 ? 'Green' : pct >= 0.9 ? 'Amber' : 'Red');
const RP_PRODUCTS = [
  ['Monstera Deliciosa', 14280], ['Fiddle Leaf Fig', 12960], ['Golden Pothos', 6146], ['Peace Lily', 5035], ['Calathea Orbifolia', 7398], ['ZZ Plant', 8120], ['Rubber Plant', 6890], ['Snake Plant', 15642],
  ['String of Pearls', 3215], ['Aloe Vera', 2980], ['Terracotta Pot 15cm', 4097], ['Glazed Planter 20cm', 9384], ['Hanging Basket', 3630], ['Peat-free Compost 10L', 5283], ['Liquid Plant Food', 2415], ['Brass Mister', 1926],
] as const;
const RP_P_LAST = RP_PRODUCTS.length + 1;
const RP_P_TOTAL = RP_P_LAST + 2;
const RP_P_TOP = RP_P_LAST + 4;
const RP_TOTAL = sum(RP_PRODUCTS.map((p) => p[1]));

const REPORTING_TEST = moduleTest(
  'test-da-reporting',
  'Dashboards & Reporting',
  'Two tasks of four questions each building a real KPI report in a spreadsheet (headline KPIs, month on month, region by month, performance against target, share of total and the top seller), then four questions on dashboards people can act on.',
  ['Dashboards', 'KPIs', 'Reporting', 'Data Visualisation'],
  {
    company: 'Fernway',
    role: 'Data Analyst',
    brief: `Fernway's leadership team gets a one-page KPI report every month. You're building May's. Each task opens its own workbook; use formulas so next month's report only needs new data.`,
    people: [FW.grace, FW.tom],
    inbox: [
      mail(FW.grace, 'Mon 08:32', 'May KPI pack', `Hi,

The leadership pack goes out at noon and May's page is still blank. I need revenue, orders, average order value and the change on April, then the regions side by side.

Formulas please, not typed numbers. Last month someone pasted values in and June's page started with April's figures.

Grace`),
      mail(FW.tom, 'Mon 08:49', 'Targets', `Morning,

Can the targets page show red, amber and green? On target or better is green, 90% and up is amber, anything lower is red. A region that lands exactly on 90% is amber; we had that argument last month.

Tom`),
    ],
  },
  [
    sheetTask(
      'rp-t1',
      'May’s KPIs',
      'kpi_may.xlsx',
      `Grace Oduya in Finance needs May's page of the leadership pack. The Orders sheet has April's and May's orders. Answer with formulas.

Q1. KPI sheet, B2: May revenue.
Q2. KPI sheet, B3: May orders, and B4: May average order value.
Q3. KPI sheet, B5: revenue change from April to May, as a fraction (e.g. 0.12 for +12%).
Q4. Report sheet, B2:C5: each region's revenue for April (column B) and May (column C), with one formula you can fill across and down.`,
      [
        { name: 'Orders', rows: [['Order ID', 'Month', 'Region', 'Product', 'Units', 'Revenue'], ...RP_ORDERS.map((o) => [o.id, o.month, o.region, o.product, o.units, o.revenue])] },
        { name: 'KPI', rows: [['KPI', 'May'], ['Revenue'], ['Orders'], ['Average order value'], ['Change vs April']] },
        { name: 'Report', rows: [['Region', '2026-04', '2026-05'], ...REGIONS.map((r) => [r])] },
      ],
      [
        [1, 'May revenue is right', '=ROUND(KPI!B2,2)', String(RP_MAY)],
        [2, 'May orders and average order value are right', joined('KPI!B3', 'ROUND(KPI!B4,2)'), values(RP_MAY_N, round2(RP_MAY / RP_MAY_N))],
        [3, 'The change on April is right', '=KPI!B5', `${RP_MAY / RP_APR - 1}|${(RP_MAY / RP_APR - 1) * 100}`],
        [3, 'The KPIs are formulas', '=AND(ISFORMULA(KPI!B2),ISFORMULA(KPI!B4),ISFORMULA(KPI!B5))', 'TRUE'],
        [4, 'April by region is right', joined(...REGIONS.map((_, i) => `ROUND(Report!B${i + 2},2)`)), values(...REGIONS.map((r) => rpRev('2026-04', r)))],
        [4, 'May by region is right', joined(...REGIONS.map((_, i) => `ROUND(Report!C${i + 2},2)`)), values(...REGIONS.map((r) => rpRev('2026-05', r)))],
        [4, 'Worked out by formula', '=AND(ISFORMULA(Report!B2),ISFORMULA(Report!C5))', 'TRUE'],
      ]
    ),
    sheetTask(
      'rp-t2',
      'Targets and Top Sellers',
      'targets.xlsx',
      `The second page of the pack: how each region did against its May target, and what sold. Answer with formulas.

Q1. Targets sheet, column D: each region's actual as a fraction of its target (e.g. 1.05).
Q2. Targets sheet, column E: status Green at or above target, Amber from 90% up to target, Red below 90%.
Q3. Products sheet, column C: each product's share of total revenue as a fraction, with one formula filled down that always divides by the total in B${RP_P_TOTAL}.
Q4. Products sheet, B${RP_P_TOP}: the name of the product with the highest revenue, found by formula (so it updates when the numbers change).`,
      [
        { name: 'Targets', rows: [['Region', 'Target', 'Actual', '% of Target', 'Status'], ...RP_TARGETS.map((r) => [...r])] },
        { name: 'Products', rows: [['Product', 'Revenue', 'Share'], ...RP_PRODUCTS.map((p) => [...p]), [null, null], ['Total', `=SUM(B2:B${RP_P_LAST})`], [null, null], ['Top product']] },
      ],
      [
        [1, 'Percent of target is right', joined(...RP_TARGETS.map((_, i) => `ROUND(Targets!D${i + 2},4)`)), values(...RP_TARGETS.map(([, t, a]) => r4(a / t)))],
        [2, 'Statuses are right', joined(...RP_TARGETS.map((_, i) => `Targets!E${i + 2}`)), values(...RP_TARGETS.map(([, t, a]) => rag(a / t)))],
        [2, 'Worked out by formula', `=AND(ISFORMULA(Targets!D${RP_TARGETS.length + 1}),ISFORMULA(Targets!E${RP_TARGETS.length + 1}))`, 'TRUE'],
        [3, 'Shares add up to 1', `=ROUND(SUM(Products!C2:C${RP_P_LAST}),6)`, '1'],
        [3, 'Each share is right', joined('ROUND(Products!C2,4)', `ROUND(Products!C${RP_P_LAST},4)`), values(r4(RP_PRODUCTS[0][1] / RP_TOTAL), r4(RP_PRODUCTS[RP_PRODUCTS.length - 1][1] / RP_TOTAL))],
        [4, 'The top product is found', `=Products!B${RP_P_TOP}`, 'Snake Plant'],
        [4, 'It’s a formula', `=ISFORMULA(Products!B${RP_P_TOP})`, 'TRUE'],
      ]
    ),
  ],
  REPORTING_SETS
);

// =====================================================================================================
// Metrics & Statistics
// =====================================================================================================

const MT_AB = { A: { visitors: 24800, orders: 868, revenue: 30380 }, B: { visitors: 25150, orders: 981, revenue: 33354 } };
const MT_A = MT_AB.A.orders / MT_AB.A.visitors;
const MT_B = MT_AB.B.orders / MT_AB.B.visitors;
const MT_COHORT = [
  ['Aug 2025', 9840, 6396, 5264], ['Sep 2025', 10215, 6742, 5516], ['Oct 2025', 11480, 7462, 5970], ['Nov 2025', 12930, 8792, 7121], ['Dec 2025', 15675, 9875, 7604], ['Jan 2026', 18240, 12038, 9630],
] as const;
const MT_VALUES = (() => {
  const rand = seeded(4545);
  // Mostly one of the app's monthly prices with a top-up, and one yearly business plan among them
  const v = Array.from({ length: 118 }, () => round2(pick(rand, [4.99, 7.99, 7.99, 12.99, 19.99]) + (rand() < 0.35 ? Math.floor(rand() * 600) / 100 : 0)));
  v[37] = 1188;
  return v;
})();
const MT_MEAN = sum(MT_VALUES) / MT_VALUES.length;
const MT_SD = Math.sqrt(sum(MT_VALUES.map((v) => (v - MT_MEAN) ** 2)) / (MT_VALUES.length - 1));
const MT_UNIT = { spend: 186400, newCustomers: 5230, revenue: 342900, activeUsers: 41800 };
const PK = {
  imani: colleague('Pocketly', 'Imani Clarke', 'Product Manager, Payments. Ask about the checkout test and retention'),
  josh: colleague('Pocketly', 'Josh Lindqvist', 'Head of Growth. Ask about marketing spend and new customers'),
};
const MT_CAC = MT_UNIT.spend / MT_UNIT.newCustomers;
const MT_ARPU = MT_UNIT.revenue / MT_UNIT.activeUsers;

const METRICS_TEST = moduleTest(
  'test-da-metrics',
  'Metrics & Statistics',
  'Two tasks of four questions each working out real business metrics in a spreadsheet (an A/B test’s conversion, uplift and revenue per visitor; retention, churn, averages, spread and unit economics), then four questions on reading them correctly.',
  ['Metrics', 'A/B Testing', 'Statistics', 'Retention'],
  {
    company: 'Pocketly',
    role: 'Product Analyst',
    brief: `Pocketly is a budgeting app. The product and marketing teams ask you for numbers they can trust. Each task opens its own workbook; use formulas.`,
    people: [PK.imani, PK.josh],
    inbox: [
      mail(PK.imani, 'Mon 08:38', 'Did the new checkout win?', `Hi,

The checkout test finished on Friday. The new version (B) looks better on the dashboard, but last time I told the board it was "up 0.4%" when I meant points, and I'd rather not do that again. Can you give me both: the relative uplift and the lift in percentage points?

Imani`),
      mail(PK.josh, 'Mon 08:53', 'Board numbers', `Hey,

For the board: how well do new users stick around, what's a typical payment, and how long until a new customer pays back what we spent to win them?

Heads up, one business customer paid for a whole year in one go, so the average payment looks silly.

Josh`),
    ],
  },
  [
    sheetTask(
      'mt-t1',
      'The Checkout Test',
      'checkout_test.xlsx',
      `The Test sheet has the totals from a two-week test of a new checkout (B) against the old one (A), for Imani Clarke, the Product Manager. Answer with formulas.

Q1. E2 and E3: conversion (orders ÷ visitors, as a fraction) for A and B.
Q2. E5: B's relative uplift in conversion over A, as a fraction (B ÷ A − 1).
Q3. E6: B's lift in conversion in percentage points (B − A, × 100).
Q4. F2 and F3: revenue per visitor for A and B.`,
      [{ name: 'Test', rows: [['Variant', 'Visitors', 'Orders', 'Revenue', 'Conversion', 'Revenue per visitor'], ...(['A', 'B'] as const).map((v) => [v, MT_AB[v].visitors, MT_AB[v].orders, MT_AB[v].revenue]), [], [null, null, null, 'Relative uplift'], [null, null, null, 'Lift (points)']] }],
      [
        [1, 'Conversion for A and B is right', joined('ROUND(Test!E2,6)', 'ROUND(Test!E3,6)'), values(Math.round(MT_A * 1e6) / 1e6, Math.round(MT_B * 1e6) / 1e6)],
        [2, 'Relative uplift is right', '=Test!E5', `${MT_B / MT_A - 1}|${(MT_B / MT_A - 1) * 100}`],
        [3, 'Lift in points is right', '=Test!E6', String((MT_B - MT_A) * 100)],
        [4, 'Revenue per visitor is right', joined('ROUND(Test!F2,4)', 'ROUND(Test!F3,4)'), values(r4(MT_AB.A.revenue / MT_AB.A.visitors), r4(MT_AB.B.revenue / MT_AB.B.visitors))],
        [4, 'Worked out by formula', '=AND(ISFORMULA(Test!E3),ISFORMULA(Test!E5),ISFORMULA(Test!F3))', 'TRUE'],
      ]
    ),
    sheetTask(
      'mt-t2',
      'Retention and Unit Economics',
      'business_metrics.xlsx',
      `Josh Lindqvist, Head of Growth, needs these for the board. Answer with formulas.

Q1. Cohorts sheet, E and F: month-1 and month-2 retention for each cohort, as fractions of its starting users.
Q2. Cohorts sheet, G: each cohort's churn between month 1 and month 2 (the share of its month-1 users lost by month 2).
Q3. Payments sheet: D2 the mean payment, D3 the median, D4 the standard deviation (sample) and D5 the mean with the single largest payment left out.
Q4. Unit sheet: B7 customer acquisition cost (spend per new customer), B8 average revenue per active user, and B9 how many months of that revenue pay back one customer's acquisition cost.`,
      [
        { name: 'Cohorts', rows: [['Cohort', 'Users', 'Active M1', 'Active M2', 'Retention M1', 'Retention M2', 'Churn M1→M2'], ...MT_COHORT.map((c) => [...c])] },
        { name: 'Payments', rows: [['Payment', null, 'Measure', 'Value'], ...MT_VALUES.map((v, i) => [v, null, ['Mean', 'Median', 'Std dev', 'Mean without the largest'][i] ?? null])] },
        { name: 'Unit', rows: [['Figure', 'Value'], ['Marketing spend (month)', MT_UNIT.spend], ['New customers (month)', MT_UNIT.newCustomers], ['Revenue (month)', MT_UNIT.revenue], ['Active users (month)', MT_UNIT.activeUsers], [], ['CAC'], ['ARPU (month)'], ['Payback (months)']] },
      ],
      [
        [1, 'Retention is right', joined(...MT_COHORT.flatMap((_, i) => [`ROUND(Cohorts!E${i + 2},4)`, `ROUND(Cohorts!F${i + 2},4)`])), values(...MT_COHORT.flatMap(([, u, a, b]) => [r4(a / u), r4(b / u)]))],
        [2, 'Churn between months is right', joined(...MT_COHORT.map((_, i) => `ROUND(Cohorts!G${i + 2},4)`)), values(...MT_COHORT.map(([, , a, b]) => r4(1 - b / a)))],
        [3, 'Mean and median are right', joined('ROUND(Payments!D2,4)', 'ROUND(Payments!D3,4)'), values(r4(MT_MEAN), r4(median(MT_VALUES)))],
        [3, 'Spread and the mean without the largest are right', joined('ROUND(Payments!D4,4)', 'ROUND(Payments!D5,4)'), values(r4(MT_SD), r4((sum(MT_VALUES) - Math.max(...MT_VALUES)) / (MT_VALUES.length - 1)))],
        [4, 'CAC, ARPU and payback are right', joined('ROUND(Unit!B7,4)', 'ROUND(Unit!B8,4)', 'ROUND(Unit!B9,4)'), values(r4(MT_CAC), r4(MT_ARPU), r4(MT_CAC / MT_ARPU))],
        [4, 'Worked out by formula', '=AND(ISFORMULA(Cohorts!G7),ISFORMULA(Payments!D5),ISFORMULA(Unit!B9))', 'TRUE'],
      ]
    ),
  ],
  METRICS_SETS
);

// =====================================================================================================
// Data Importing
// =====================================================================================================

const IM_SUPPLIERS = [
  ['00412', 'Greenleaf Nurseries', 'United Kingdom', 6], ['00087', 'Potter & Clay', 'Portugal', 12], ['01150', 'Rootstock Ltd', 'United Kingdom', 4], ['00239', 'Fern & Frond', 'Netherlands', 9],
  ['00731', 'Van der Berg Kwekerij', 'Netherlands', 7], ['00058', 'Gärtnerei Lindner', 'Germany', 10], ['01204', 'Verde Vivai', 'Italy', 14], ['00366', 'Moss & Stone', 'United Kingdom', 3],
  ['00915', 'Jardins du Midi', 'France', 11], ['00143', 'Copenhagen Pots', 'Denmark', 13], ['00580', 'Peat Free Co', 'Ireland', 5], ['01077', 'Terracotta Toscana', 'Italy', 15],
  ['00294', 'Blumenhaus Weber', 'Germany', 8], ['00812', 'Highland Mosses', 'United Kingdom', 6], ['00029', 'Oranjerie Groep', 'Netherlands', 9], ['01333', 'Sol y Sombra', 'Spain', 16],
] as const;
const IM_SUPPLIERS_CSV = toCsv([['supplier_code', 'supplier', 'country', 'lead_time_days'], ...IM_SUPPLIERS.map((r) => [...r])]);
const IM_LEAD: Record<string, number> = Object.fromEntries(IM_SUPPLIERS.map((r) => [r[0], r[3]]));
const IM_STOCK = (() => {
  const rand = seeded(5151);
  return Array.from({ length: 42 }, (_, i) => [`FW-${1040 + i * 7}`, i < 3 ? (['00412', '01150', '00087'] as const)[i] : pick(rand, IM_SUPPLIERS)[0]] as [string, string]);
})();
const IM_S_LAST = IM_STOCK.length + 1;
const euroText = (n: number) => n.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const IM_EURO = (() => {
  const rand = seeded(5252);
  const first = [1250.5, 89.9, 2004, 15.25, 640];
  return Array.from({ length: 28 }, (_, i) => {
    const n = first[i] ?? round2(rand() < 0.4 ? 1000 + rand() * 11000 : 6 + rand() * 900);
    return [`DE-${4401 + i}`, euroText(n), n] as [string, string, number];
  });
})();
const IM_E_LAST = IM_EURO.length + 1;
const IM_DATES = (() => {
  const rand = seeded(5353);
  const first = ['03/04/2026', '28/02/2026', '11/03/2026', '01/05/2026', '30/04/2026', '12/01/2026'];
  return Array.from({ length: 34 }, (_, i) => [`PO-${7702 + i}`, first[i] ?? `${String(1 + Math.floor(rand() * 28)).padStart(2, '0')}/${String(1 + Math.floor(rand() * 6)).padStart(2, '0')}/2026`] as [string, string]);
})();
const IM_D_LAST = IM_DATES.length + 1;
const IM_RAW: DataTable = (() => {
  const rand = seeded(5454);
  const good = (i: number) => {
    const region = pick(rand, REGIONS);
    const n = round2(rand() < 0.3 ? 1000 + rand() * 3000 : 20 + rand() * 900);
    return {
      order_ref: `R-${6001 + i}`,
      order_date: `${String(1 + Math.floor(rand() * 28)).padStart(2, '0')}/${String(3 + Math.floor(rand() * 3)).padStart(2, '0')}/2026`,
      supplier_code: pick(rand, IM_SUPPLIERS)[0] as string,
      amount: `£${n.toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
      region: [region, region.toLowerCase(), `${region} `, ` ${region}`, region.toUpperCase()][Math.floor(rand() * 5)],
    };
  };
  const rows = Array.from({ length: 74 }, (_, i) => good(i));
  // Rows that can't be loaded
  rows[9].amount = '';
  rows[22].order_date = 'TBC';
  rows[41].amount = '';
  rows[53].order_date = 'n/a';
  rows[66].order_date = '';
  return { name: 'orders_raw', columns: ['order_ref', 'order_date', 'supplier_code', 'amount', 'region'], rows };
})();
const IM_BAD = IM_RAW.rows.filter((r) => r.amount === '' || !/^\d\d\/\d\d\/\d{4}$/.test(String(r.order_date))).map((r) => `'${r.order_ref}'`).join(',');

const IMPORTING_TEST = moduleTest(
  'test-da-importing',
  'Data Importing',
  'Two tasks of four questions each bringing real files into a spreadsheet and a database without losing or changing anything (a CSV with leading-zero codes, European numbers, day-first dates, a raw text table loaded into clean types with bad rows set aside), then four questions on importing data safely.',
  ['Data Importing', 'CSV', 'Data Types', 'SQL'],
  {
    company: 'Fernway',
    role: 'Data Analyst',
    brief: `Fernway buys from suppliers across Europe, and their files come in every format. Your job is to get them in exactly as they were meant: every row, every code, every number and date right.

Files shared with you: suppliers.csv`,
    files: [{ name: 'suppliers.csv', content: IM_SUPPLIERS_CSV }],
    people: [FW.luca, FW.grace],
    inbox: [
      mail(FW.luca, 'Mon 08:35', 'Supplier files', `Hi,

Three files for the buying sheet: our supplier list (suppliers.csv, in Files), the German price list, and the purchase orders.

Last time somebody opened the supplier list and every code lost its zeros, so 00087 became 87 and nothing matched. And the Germans write 1.250,50 where we'd write 1,250.50. Please watch both.

Luca`),
      mail(FW.grace, 'Mon 08:57', 'Purchase orders table', `Hi,

IT loaded the purchase orders into the database, but as text. I need proper dates and amounts. If a row can't be loaded, don't guess: list it separately and I'll chase it.

Grace`),
    ],
  },
  [
    sheetTask(
      'im-t1',
      'Supplier Files',
      'supplier_files.xlsx',
      `Luca Marin in Supply Chain needs the buying sheet finished.

Q1. Import suppliers.csv (Data > Import CSV, then Files shared with you). It arrives as a new sheet named suppliers, with every supplier.
Q2. Stock sheet, column C (Lead Time): each SKU's supplier lead time in days, looked up from the imported sheet by supplier code. Watch the codes: they start with zeros.
Q3. Prices sheet, column C: a German supplier's prices came in as text, written the European way ("1.250,50" means 1250.50). Turn each into a real number with a formula.
Q4. Orders sheet, column C: the order dates came in as text in UK order, day first (03/04/2026 is 3 April). Turn each into a real date with a formula, so the month in column D (already =MONTH(C2)) is right.`,
      [
        { name: 'Stock', rows: [['SKU', 'Supplier Code', 'Lead Time'], ...IM_STOCK.map(([s, c]) => [s, `'${c}`])] },
        { name: 'Prices', rows: [['Item', 'Price (text)', 'Price'], ...IM_EURO.map(([i, p]) => [i, `'${p}`])] },
        { name: 'Orders', rows: [['Order', 'Date (text)', 'Date', 'Month'], ...IM_DATES.map(([o, d], i) => [o, `'${d}`, null, `=MONTH(C${i + 2})`])] },
      ],
      [
        [1, 'suppliers.csv is imported with every row', '=COUNTA(suppliers!A:A)', String(IM_SUPPLIERS.length + 1)],
        [1, 'Its codes kept their leading zeros', '=COUNTIF(suppliers!A:A,"00087")', '1'],
        [2, 'Lead times are looked up correctly', joined('Stock!C2', 'Stock!C3', 'Stock!C4'), values(...IM_STOCK.slice(0, 3).map(([, c]) => IM_LEAD[c]))],
        [2, 'Every SKU has its lead time', `=SUM(Stock!C2:C${IM_S_LAST})`, String(sum(IM_STOCK.map(([, c]) => IM_LEAD[c])))],
        [3, 'Prices are real numbers', joined('Prices!C2', `ROUND(SUM(Prices!C2:C${IM_E_LAST}),2)`), values(1250.5, round2(sum(IM_EURO.map((r) => r[2]))))],
        [3, 'Worked out by formula', `=AND(ISFORMULA(Prices!C2),ISFORMULA(Prices!C${IM_E_LAST}))`, 'TRUE'],
        [4, 'Months are right (day first)', joined('Orders!D2', 'Orders!D3', 'Orders!D4', 'Orders!D5'), values(...IM_DATES.slice(0, 4).map(([, d]) => Number(d.slice(3, 5))))],
        [4, 'Days are right, by formula', joined('DAY(Orders!C2)', 'DAY(Orders!C7)', `SUM(Orders!D2:D${IM_D_LAST})`, `ISFORMULA(Orders!C${IM_D_LAST})`), values(3, 12, sum(IM_DATES.map(([, d]) => Number(d.slice(3, 5)))), 'TRUE')],
      ]
    ),
    dbTask(
      'im-t2',
      'Load the Raw Table',
      'fernway_staging',
      `Grace Oduya in Finance needs the purchase orders in a form she can use. orders_raw was loaded straight from a file, so every column is text: dates are day first (DD/MM/YYYY), amounts have £ and commas, regions are messy, and a few rows can't be loaded. Build a view named orders_clean with order_ref and these columns, and a second view for the rest.

Q1. order_date as 'YYYY-MM-DD' text.
Q2. amount as a number.
Q3. region as North, South, East or West.
Q4. orders_clean leaves out rows with no amount or a date that isn't DD/MM/YYYY; put those rows' order_ref in a view named orders_rejected.`,
      [IM_RAW],
      "-- Tip: substr(), replace(), trim(), upper(), lower(), CAST(... AS REAL), LIKE '__/__/____'\nCREATE VIEW orders_clean AS\nSELECT\n\n-- Q4\n",
      `CREATE VIEW orders_clean AS SELECT order_ref, substr(order_date, 7, 4) || '-' || substr(order_date, 4, 2) || '-' || substr(order_date, 1, 2) AS order_date, CAST(replace(replace(amount, '£', ''), ',', '') AS REAL) AS amount, upper(substr(trim(region), 1, 1)) || lower(substr(trim(region), 2)) AS region FROM orders_raw WHERE amount <> '' AND order_date LIKE '__/__/____';
CREATE VIEW orders_rejected AS SELECT order_ref FROM orders_raw WHERE NOT (amount <> '' AND order_date LIKE '__/__/____');`,
      [
        [1, 'Dates are YYYY-MM-DD', `SELECT order_ref, order_date FROM orders_clean WHERE order_ref NOT IN (${IM_BAD}) ORDER BY order_ref`],
        [2, 'Amounts are numbers that add up', `SELECT ROUND(SUM(amount), 2) FROM orders_clean WHERE order_ref NOT IN (${IM_BAD})`],
        [3, 'Regions are tidy', `SELECT order_ref, region FROM orders_clean WHERE order_ref NOT IN (${IM_BAD}) ORDER BY order_ref`],
        [4, 'The bad rows are kept out of orders_clean', 'SELECT order_ref FROM orders_clean ORDER BY order_ref'],
        [4, 'and listed in orders_rejected', 'SELECT order_ref FROM orders_rejected ORDER BY order_ref'],
      ]
    ),
  ],
  IMPORTING_SETS
);

// =====================================================================================================
// Power BI
// =====================================================================================================

const PB_PRODUCTS = FW_PRODUCTS.map((p) => p[0]);
const PB_RAW = (() => {
  const rand = seeded(3131);
  const messy: Record<string, string[]> = { North: ['North', 'north', ' North', 'NORTH '], South: ['South', 'south ', 'SOUTH'], East: ['East', ' east', 'EAST'], West: ['West', 'west', 'West '] };
  const rows = Array.from({ length: 138 }, (_, i) => {
    const region = pick(rand, REGIONS);
    const [ProductKey, , , price] = pick(rand, FW_PRODUCTS);
    const Quantity = 1 + Math.floor(rand() ** 2 * 5);
    return { OrderID: 52301 + i, Date: `2026-03-${String(1 + Math.floor((i * 31) / 138)).padStart(2, '0')}`, Region: pick(rand, messy[region]), ProductKey, Quantity, Amount: (Quantity * price + (rand() < 0.35 ? 4.95 : 0)).toFixed(2) } as Record<string, string | number | null>;
  });
  // The web team's test orders, and empty rows from the export
  [[6, '05'], [31, '08'], [58, '13'], [90, '20'], [121, '27']].forEach(([at, day], i) => rows.splice(at as number, 0, { OrderID: 99001 + i, Date: `2026-03-${day}`, Region: 'TEST', ProductKey: PB_PRODUCTS[i], Quantity: 1, Amount: null }));
  const empty = { OrderID: null, Date: null, Region: null, ProductKey: null, Quantity: null, Amount: null };
  [15, 74, 112].forEach((at) => rows.splice(at, 0, { ...empty }));
  rows.push({ ...empty });
  return rows;
})();
const PB_REAL = PB_RAW.filter((r) => r.Region && r.Region !== 'TEST');
const PB_AMOUNT = round2(sum(PB_REAL.map((r) => Number(r.Amount))));

const PB_SALES = (() => {
  const rand = seeded(3232);
  return Array.from({ length: 180 }, (_, i) => {
    const [, Product, Category, price] = pick(rand, FW_PRODUCTS);
    const units = 1 + Math.floor(rand() ** 2 * 5);
    const amount = round2(units * price);
    return { OrderID: 50231 + i, Date: new Date(Date.UTC(2026, 0, 1) + Math.floor(i / 2) * 86400000).toISOString().slice(0, 10), Region: pick(rand, REGIONS), Channel: rand() < 0.45 ? 'Online' : 'Store', Category, Product, Amount: amount, Cost: round2(amount * (0.45 + rand() * 0.25)) };
  });
})();
const PB_TOTAL = round2(sum(PB_SALES.map((r) => r.Amount)));
const PB_MARGIN = (PB_TOTAL - sum(PB_SALES.map((r) => r.Cost))) / PB_TOTAL;
const PB_ONLINE = round2(sum(PB_SALES.filter((r) => r.Channel === 'Online').map((r) => r.Amount)));

const pbTask = (id: string, title: string, prompt: string, html: string, checks: Checks): Question => ({
  ...simTask(id, title, prompt, 'Lumen BI', html, checks.map(([n, d, path, e]) => [`Q${n} · ${d}`, path, e ?? '']), { minutes: TASK_MINUTES, weight: TASK_WEIGHT }),
});

const POWERBI_TEST = moduleTest(
  'test-da-powerbi',
  'Power BI',
  'Two question sets (DAX measures; the model and Power Query), then two tasks of four questions each in a working Power BI-style app: shape a raw table in Power Query and relate it in the model, then write DAX measures and build a visual.',
  ['Power BI', 'DAX', 'Power Query', 'Data Modelling'],
  {
    company: 'Fernway',
    role: 'Data Analyst',
    brief: `Fernway sells houseplants online and in shops, and reports in Power BI. Each task opens its own Power BI file in the app.`,
    people: [FW.nadia, FW.tom],
    inbox: [
      mail(FW.nadia, 'Mon 08:41', 'March sales export', `Hi,

The March export is loaded, but don't trust it yet: the web team left their test orders in (the region says TEST), there are empty rows, and the regions are typed any old way. Once it's clean it needs joining to Products and Date like the rest of the model.

Nadia`),
      mail(FW.tom, 'Mon 08:58', 'One chart for my 10 o\'clock', `Morning,

I just need one clear chart: total sales by region, bars please. And the margin and online sales as measures, so I can drop them on the page myself.

Thanks,
Tom`),
    ],
  },
  [
    pbTask(
      'pbi-t1',
      'Shape and Model the Sales Data',
      `Nadia Rahman, Head of E-commerce, needs March's sales in the model. The Sales query came straight from the web shop's export. Work in Power Query (the funnel on the left, open already), then the Model view.

Q1. Make Amount a Decimal number (select the column, then Data type).
Q2. Keep only real orders: remove the web team's test orders (Region TEST) and the blank rows.
Q3. Tidy Region so it reads exactly North, South, East or West (Format: Trim, then Capitalize Each Word).
Q4. In the Model view, relate Sales to Products on ProductKey and Sales to Date on Date: many to one, single direction.`,
      powerBiApp({
        product: 'Lumen BI',
        file: 'fernway_sales.pbix',
        kind: 'query',
        query: { name: 'Sales', columns: ['OrderID', 'Date', 'Region', 'ProductKey', 'Quantity', 'Amount'], rows: PB_RAW, types: { OrderID: 'Whole number', Date: 'Text', Region: 'Text', ProductKey: 'Text', Quantity: 'Whole number', Amount: 'Text' } },
        model: [
          { name: 'Sales', columns: ['OrderID', 'Date', 'Region', 'ProductKey', 'Quantity', 'Amount'] },
          { name: 'Products', columns: ['ProductKey', 'Product', 'Category'] },
          { name: 'Date', columns: ['Date', 'Month', 'Year'] },
        ],
      }),
      [
        [1, 'Amount is a decimal number', 'query.types.Amount', 'Decimal number'],
        [1, 'Its total is right', 'query.sum.Amount', String(PB_AMOUNT)],
        [2, 'Only the real orders are left', 'query.rows', String(PB_REAL.length)],
        [3, 'Regions read North, South, East or West', 'query.values.Region', '["East","North","South","West"]'],
        [4, 'Sales is related to Products', 'model.rel.Sales[ProductKey]>Products[ProductKey]', 'Many to one, Single'],
        [4, 'Sales is related to Date', 'model.rel.Sales[Date]>Date[Date]', 'Many to one, Single'],
      ]
    ),
    pbTask(
      'pbi-t2',
      'Measures and a Visual',
      `Tom Ellery, the Regional Sales Manager, needs this for a 10 o'clock meeting. The Sales table is loaded (Table view shows it). Use New measure and the formula bar: type Name = expression and press Enter.

Q1. A measure named Total Sales: the total of Amount.
Q2. A measure named Margin %: (total Amount − total Cost) ÷ total Amount, using DIVIDE.
Q3. A measure named Online Sales: Total Sales for the Online channel only, using CALCULATE.
Q4. On the report page, a Clustered bar chart of Total Sales by Region.`,
      powerBiApp({ product: 'Lumen BI', file: 'fernway_report.pbix', kind: 'report', table: { name: 'Sales', columns: ['OrderID', 'Date', 'Region', 'Channel', 'Category', 'Product', 'Amount', 'Cost'], rows: PB_SALES } }),
      [
        [1, 'Total Sales is right', 'measures.Total Sales.value', String(PB_TOTAL)],
        [1, 'It’s worked out from the data', 'measures.Total Sales.live', 'true'],
        [2, 'Margin % is right', 'measures.Margin %.value', `${PB_MARGIN}|${PB_MARGIN * 100}`],
        [2, 'It’s worked out from the data', 'measures.Margin %.live', 'true'],
        [3, 'Online Sales is right', 'measures.Online Sales.value', String(PB_ONLINE)],
        [3, 'It uses CALCULATE', 'measures.Online Sales.calc', 'true'],
        [4, 'The visual is a clustered bar chart', 'visual.type', 'Clustered bar chart'],
        [4, 'Region is on the axis', 'visual.axis', 'Region'],
        [4, 'Total Sales is the value', 'visual.values', '["Total Sales"]'],
      ]
    ),
  ],
  POWERBI_SETS
);

// =====================================================================================================
// Tableau
// =====================================================================================================

const TB_ORDERS = (() => {
  const rand = seeded(4242);
  const customers = ['Avery Shaw', 'Blake Moss', 'Casey Lin', 'Drew Patel', 'Ellis Fox', 'Frankie Rao', 'Gray Hughes', 'Harper Cole', 'Indy Ward', 'Jordan Kerr', 'Kit Lowe', 'Logan Price'];
  return Array.from({ length: 240 }, (_, i) => {
    const category = pick(rand, ['Technology', 'Furniture', 'Office Supplies']);
    const sales = round2((category === 'Technology' ? 120 : category === 'Furniture' ? 90 : 15) + rand() * (category === 'Office Supplies' ? 120 : 760));
    return {
      'Order ID': `OR-${3001 + i}`,
      'Order Date': `2025-${String(1 + Math.floor(rand() * 12)).padStart(2, '0')}-${String(1 + Math.floor(rand() * 28)).padStart(2, '0')}`,
      Region: pick(rand, ['Central', 'East', 'South', 'West']),
      Category: category,
      Segment: pick(rand, ['Consumer', 'Corporate', 'Home Office']),
      Customer: pick(rand, customers),
      Sales: sales,
      Profit: round2(sales * (-0.15 + rand() * 0.45)),
      Quantity: 1 + Math.floor(rand() * 6),
    };
  });
})();
const TB_DIMS = ['Order ID', 'Order Date', 'Region', 'Category', 'Segment', 'Customer'];
const tbBy = <K extends keyof (typeof TB_ORDERS)[number]>(rows: typeof TB_ORDERS, key: K) => {
  const out: Record<string, typeof TB_ORDERS> = {};
  rows.forEach((r) => (out[String(r[key])] ??= []).push(r));
  return out;
};
const TB_TECH = tbBy(TB_ORDERS.filter((r) => r.Category === 'Technology'), 'Region');
const TB_TECH_TOTAL = sum(TB_ORDERS.filter((r) => r.Category === 'Technology').map((r) => r.Sales));
const TB_TECH_TOP = Object.keys(TB_TECH).sort((a, b) => sum(TB_TECH[b].map((r) => r.Sales)) - sum(TB_TECH[a].map((r) => r.Sales)))[0];
const TB_RATIO = sum(TB_ORDERS.map((r) => r.Profit)) / sum(TB_ORDERS.map((r) => r.Sales));
const TB_LARGE = TB_ORDERS.filter((r) => r.Sales >= 500).length;
const TB_CUST = tbBy(TB_ORDERS, 'Customer');
const TB_CUST_MAX = Math.max(...Object.values(TB_CUST).map((rs) => sum(rs.map((r) => r.Sales))));
const TB_REG = tbBy(TB_ORDERS, 'Region');
const TB_RATIO_TOP = Object.keys(TB_REG).sort((a, b) => sum(TB_REG[b].map((r) => r.Profit)) / sum(TB_REG[b].map((r) => r.Sales)) - sum(TB_REG[a].map((r) => r.Profit)) / sum(TB_REG[a].map((r) => r.Sales)))[0];

const tbTask = (id: string, title: string, prompt: string, checks: Checks): Question =>
  simTask(id, title, prompt, 'Vizly', tableauApp({ product: 'Vizly', workbook: 'superstore_2025.twb', table: { name: 'Orders', columns: Object.keys(TB_ORDERS[0]), rows: TB_ORDERS }, dimensions: TB_DIMS }), checks.map(([n, d, path, e]) => [`Q${n} · ${d}`, path, e ?? '']), { minutes: TASK_MINUTES, weight: TASK_WEIGHT });

const TABLEAU_TEST = moduleTest(
  'test-da-tableau',
  'Tableau',
  'Two question sets (calculations and LODs; views and table calculations), then two tasks of four questions each in a working Tableau-style worksheet: build, filter, sort and label a view with a table calculation, then write calculated fields, an IF and a FIXED LOD, and chart one.',
  ['Tableau', 'Calculated Fields', 'LOD Expressions', 'Table Calculations'],
  {
    company: 'Superstore',
    role: 'Data Analyst',
    brief: `Superstore sells office products across four regions. Its 2025 orders are in the Orders data source. Each task opens its own worksheet in the app: drag fields from the Data pane to the shelves (or use the + beside a field), and click a pill for its menu.`,
  },
  [
    tbTask(
      'tab-t1',
      'Technology Sales by Region',
      `Q1. Show sales by region as horizontal bars: Region on Rows, SUM(Sales) on Columns.
Q2. Filter the view to the Technology category only.
Q3. Sort the regions from highest to lowest sales, and label each bar with its sales (SUM(Sales) on Label).
Q4. Show each region's share of Technology sales: a Quick Table Calculation of Percent of Total on SUM(Sales).`,
      [
        [1, 'Region is on Rows', 'shelves.rows', '["Region"]'],
        [1, 'SUM(Sales) is on Columns', 'shelves.columns', '["SUM(Sales)"]'],
        [2, 'Only Technology is kept', 'shelves.filters.Category', '["Technology"]'],
        [2, 'The view’s top region is right', 'view.top', TB_TECH_TOP],
        [3, 'Sorted highest first', 'shelves.sort', 'desc'],
        [3, 'Bars are labelled with sales', 'shelves.label', 'SUM(Sales)'],
        [4, 'Percent of Total is applied', 'tableCalc.SUM(Sales)', 'Percent of Total'],
        [4, 'The top region’s share is right', `view.values.${TB_TECH_TOP}`, String(Math.round((sum(TB_TECH[TB_TECH_TOP].map((r) => r.Sales)) / TB_TECH_TOTAL) * 1e6) / 1e6)],
      ]
    ),
    tbTask(
      'tab-t2',
      'Calculated Fields',
      `Use Create Calculated Field (in the toolbar) for each, named exactly as given.

Q1. Profit Ratio: total profit divided by total sales.
Q2. Order Size: "Large" when an order's Sales is 500 or more, otherwise "Small".
Q3. Customer Total: on every order, that customer's total sales across all their orders (a FIXED level of detail expression).
Q4. Build a view of Profit Ratio by Region (Region on Rows, Profit Ratio on Columns), sorted from highest to lowest.`,
      [
        [1, 'Profit Ratio is right', 'calcs.Profit Ratio.value', String(Math.round(TB_RATIO * 1e6) / 1e6)],
        [1, 'It’s a ratio of totals (an aggregate)', 'calcs.Profit Ratio.kind', 'aggregate'],
        [2, 'Large orders are counted right', 'calcs.Order Size.counts.Large', String(TB_LARGE)],
        [2, 'Small orders are counted right', 'calcs.Order Size.counts.Small', String(TB_ORDERS.length - TB_LARGE)],
        [3, 'The biggest customer total is right', 'calcs.Customer Total.max', String(round2(TB_CUST_MAX))],
        [3, 'It’s worked out on every row', 'calcs.Customer Total.kind', 'row'],
        [4, 'Profit Ratio by Region', 'shelves.columns', '["AGG(Profit Ratio)"]'],
        [4, 'Region is on Rows, highest first', 'shelves.sort', 'desc'],
        [4, 'The view’s top region is right', 'view.top', TB_RATIO_TOP],
      ]
    ),
  ],
  TABLEAU_SETS
);

// Each module is made for data analysis: Excel for Data Analysis, SQL for Data Analysis …
export const DA_MODULE_TESTS: AssessmentTest[] = [EXCEL_SIM_TEST, SQL_TEST, PYTHON_TEST, CLEANING_TEST, REPORTING_TEST, METRICS_TEST, IMPORTING_TEST, POWERBI_TEST, TABLEAU_TEST].map((t) =>
  forField(t, t.title, 'Data Analysis')
);
