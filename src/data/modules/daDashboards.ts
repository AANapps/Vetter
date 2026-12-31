import { Capability, DataTable, Question } from '../../types';
import { DeskEmail, DesktopConfig } from '../../lib/desktop';
import { AgentDef, BiChart, DeskAppsConfig } from '../../lib/deskApps';
import { toCsv } from '../../lib/csv';
import { round2, seeded, sum, tc } from '../simulationKit';
import { colleague } from './daData';

/**
 * The dashboard half of an analyst's job, on the desktop's BI app: building a dashboard from raw orders, and explaining
 * one to a director in plain words (what it shows, why, what it doesn't show, what to do). Both are core duties of the
 * role: "produce performance dashboards and reports" in the UK's Data Analyst standard (ST0118), reports for executives
 * and maintaining dashboards in O*NET's Business Intelligence Analysts (15-2051.01).
 *
 * The same two pieces of work with AI in them (AI for Data Analysis) are at the end: an agent's figures checked against
 * the database, and an agent's dashboard commentary checked against what the business knows. As in the AI at Work tests,
 * the agents are precise; every mistake comes from something they weren't told.
 */

const CO = 'Fernway';
const ME = 'you@fernway.example';
const HELEN = colleague(CO, 'Helen Marsh', 'Managing Director. Presents to the board; wants plain answers');
const GRACE = colleague(CO, 'Grace Oduya', 'Finance Manager. Ask about revenue, prices and targets');
const TOM = colleague(CO, 'Tom Ellery', 'Regional Sales Manager. Ask about regions, targets and shops');
const NADIA = colleague(CO, 'Nadia Rahman', 'Head of E-commerce. Ask about the web shop, customers and refunds');
const PEOPLE = [HELEN, GRACE, TOM, NADIA];
type Person = (typeof PEOPLE)[number];

const email = (id: string, who: Person, date: string, subject: string, body: string): DeskEmail => ({ id, from: `${who.name} <${who.email}>`, to: [ME], date, subject, body });
const gbp = (n: number) => `£${Math.round(n).toLocaleString('en-GB')}`;
const pct = (now: number, before: number) => Math.round((now / before - 1) * 100);

type Check = [question: number, description: string, input: string, expected: string | string[], capability?: Capability];
const deskTask = (o: { id: string; title: string; minutes?: number; prompt: string; apps: string[]; inbox: DeskEmail[]; checks: Check[]; files?: { name: string; content: string }[]; tables?: DataTable[]; databaseName?: string; work?: DeskAppsConfig; aiMode?: DesktopConfig['aiMode'] }): Question => ({
  id: o.id,
  title: o.title,
  type: 'desktop',
  prompt: o.prompt,
  starterCode: '',
  desktop: {
    user: { name: 'You', email: ME, role: 'Data Analyst' },
    company: CO,
    time: 'Mon 09:00',
    apps: ['mail', 'people', ...o.apps, 'files', ...(o.aiMode ? ['ai'] : [])],
    contacts: PEOPLE,
    inbox: o.inbox,
    files: o.files,
    ...(o.tables && { tables: o.tables, databaseName: o.databaseName }),
    work: o.work,
    aiMode: o.aiMode,
  },
  testCases: o.checks.map(([n, d, input, e, capability], i) => ({ ...tc(`tc-${o.id}-${i + 1}`, `Q${n} · ${d}`, input, typeof e === 'string' ? e : ''), ...(typeof e !== 'string' && { rubric: e }), ...(capability && { capability }) })),
  timeLimitMinutes: o.minutes ?? 5,
  weight: 30,
});

// ---------- Fernway's orders, January to May ----------
// The story in them: prices went up 12% on 1 May, so May's revenue is up on April although fewer people ordered; and
// the Leeds shop was shut for two weeks, which took the North down

const REGIONS = ['North', 'South', 'East', 'West'] as const;
const PRODUCTS = [
  ['Monstera Deliciosa', 'Plants', 34], ['Snake Plant', 'Plants', 22], ['Fiddle Leaf Fig', 'Plants', 48], ['Golden Pothos', 'Plants', 14], ['Peace Lily', 'Plants', 19], ['Calathea Orbifolia', 'Plants', 27],
  ['Glazed Planter 20cm', 'Pots', 24], ['Hanging Basket', 'Pots', 16.5], ['Peat-free Compost 10L', 'Care', 9], ['Brass Mister', 'Care', 18],
] as const;
const MONTHS = [['2026-01', 104], ['2026-02', 110], ['2026-03', 118], ['2026-04', 124], ['2026-05', 112]] as const;
export const ORDERS = (() => {
  const rand = seeded(10044);
  let id = 52600;
  return MONTHS.flatMap(([month, n]) =>
    Array.from({ length: n }, (_, i) => {
      const may = month === '2026-05';
      const r = rand();
      // May: the North loses its Leeds shop for a fortnight
      const region = may ? (r < 0.13 ? 'North' : r < 0.44 ? 'South' : r < 0.71 ? 'East' : 'West') : REGIONS[Math.floor(r * 4)];
      const [product, category, price] = PRODUCTS[Math.floor(rand() * PRODUCTS.length)];
      const units = 1 + Math.floor(rand() ** 2 * 4);
      return { id: ++id, month, date: `${month}-${String(1 + Math.floor((i * 28) / n)).padStart(2, '0')}`, region: region as string, category, product, units, status: rand() < 0.92 ? 'Delivered' : 'Refunded', revenue: round2(units * price * (may ? 1.12 : 1)) };
    })
  );
})();
const FILE = 'orders_2026.csv';
const csvOf = (orders: typeof ORDERS) => toCsv([['Order ID', 'Date', 'Month', 'Region', 'Category', 'Product', 'Units', 'Status', 'Revenue'], ...orders.map((o) => [o.id, o.date, o.month, o.region, o.category, o.product, o.units, o.status, o.revenue])]);
const ORDERS_CSV = csvOf(ORDERS);
const sold = ORDERS.filter((o) => o.status === 'Delivered');
const rev = (month: string, region?: string) => round2(sum(sold.filter((o) => o.month === month && (!region || o.region === region)).map((o) => o.revenue)));
const count = (month: string) => sold.filter((o) => o.month === month).length;
const [APR, MAY] = ['2026-04', '2026-05'];
const shown = (pairs: (readonly [string, number])[]) => pairs.map(([l, v]) => `${l} ${v}`).join(', ');
// The dashboard they build is the plants range's, so the whole shop's finished dashboard in the next task doesn't show its answers
const PLANT_FILE = 'plant_orders_2026.csv';
const PLANTS = ORDERS.filter((o) => o.category === 'Plants');
const plantsIn = (month: string) => PLANTS.filter((o) => o.status === 'Delivered' && o.month === month);
const total = (orders: typeof ORDERS) => round2(sum(orders.map((o) => o.revenue)));
const biggest = (key: 'region' | 'product') =>
  [...new Set(plantsIn(MAY).map((o) => o[key]))].map((k) => [k, total(plantsIn(MAY).filter((o) => o[key] === k))] as const).sort((a, b) => b[1] - a[1]);

export const STORY = { rev: pct(rev(MAY), rev(APR)), orders: pct(count(MAY), count(APR)), north: pct(rev(MAY, 'North'), rev(APR, 'North')) };

const PRICES = email('m-price', GRACE, 'Thu 11:05', 'Reminder: new prices from 1 May', `Hi all,

A reminder for anyone comparing months: our prices went up by 12% across the range on 1 May. Nothing else about the range changed.

Grace`);
const LEEDS = email('m-leeds', TOM, 'Fri 15:30', 'Leeds is open again', `Hi all,

The Leeds shop reopened on 25 May after its refit. It was closed for two weeks, from 11 to 24 May. It's our biggest shop in the North, so expect the North's May to look thin.

Tom`);

// ---------- Build a dashboard ----------

export const BUILD_DASHBOARD = deskTask({
  id: 'rp-d1',
  title: 'Build the Monthly Dashboard',
  apps: ['bi'],
  prompt: `Grace Oduya in Finance needs May's dashboard for the plants range. Build it in BI from ${PLANT_FILE} (in Files, and already in BI's data). Only orders with Status Delivered count, so filter every visual by it. Use New visual, and give each visual exactly the title shown.

Q1. Two cards: May plant revenue (the sum of Revenue for 2026-05) and May plant orders (how many orders).
Q2. A line chart titled Plant revenue by month: January to May, in date order.
Q3. A bar or column chart titled May plant revenue by region: May only, largest first.
Q4. A bar chart titled Top 5 plants in May: the five products with the most revenue in May, largest first.`,
  files: [{ name: PLANT_FILE, content: csvOf(PLANTS) }],
  inbox: [
    email('m-ask', GRACE, 'Mon 08:32', 'May plants dashboard', `Hi,

Could you build May's dashboard for the plants range? The page our buyers look at every month: the two headline numbers, the trend since January, then regions and best sellers.

Refunded orders are still in the export. They aren't revenue, so please leave them out of everything. Last month's page had them in and the total didn't match my accounts.

Thanks,
Grace`),
  ],
  checks: [
    [1, 'May revenue is right, refunds left out', 'chartdata:May plant revenue', String(total(plantsIn(MAY)))],
    [1, 'May orders is right', 'chartdata:May plant orders', String(plantsIn(MAY).length)],
    [1, 'It’s shown as a card', 'chartkind:May plant revenue', 'card'],
    [2, 'The trend is a line chart', 'chartkind:Plant revenue by month', 'line'],
    [2, 'Every month is right and in date order', 'chartdata:Plant revenue by month', shown(MONTHS.map(([m]) => [m, total(plantsIn(m))] as const))],
    [3, 'Regions compared with bars or columns', 'chartkind:May plant revenue by region', 'bar|column'],
    [3, 'May’s regions are right, largest first', 'chartdata:May plant revenue by region', shown(biggest('region'))],
    [4, 'The best sellers are bars', 'chartkind:Top 5 plants in May', 'bar'],
    [4, 'The five best sellers are right, largest first', 'chartdata:Top 5 plants in May', shown(biggest('product').slice(0, 5))],
  ],
  work: { bi: { name: 'Fernway plants' } },
});

// ---------- Explain a dashboard ----------

const only = (...f: [string, string][]) => [{ field: 'Status', values: ['Delivered'] }, ...f.map(([field, v]) => ({ field, values: [v] }))];
const CHARTS: BiChart[] = [
  { id: 'c1', title: 'May revenue (£)', source: FILE, kind: 'card', y: 'Revenue', agg: 'sum', filters: only(['Month', MAY]) },
  { id: 'c2', title: 'May orders', source: FILE, kind: 'card', agg: 'count', filters: only(['Month', MAY]) },
  { id: 'c3', title: 'Revenue by month (£)', source: FILE, kind: 'column', x: 'Month', y: 'Revenue', agg: 'sum', sort: 'label', filters: only() },
  { id: 'c4', title: 'Orders by month', source: FILE, kind: 'column', x: 'Month', agg: 'count', sort: 'label', filters: only() },
  { id: 'c5', title: 'April revenue by region (£)', source: FILE, kind: 'bar', x: 'Region', y: 'Revenue', agg: 'sum', sort: 'label', filters: only(['Month', APR]) },
  { id: 'c6', title: 'May revenue by region (£)', source: FILE, kind: 'bar', x: 'Region', y: 'Revenue', agg: 'sum', sort: 'label', filters: only(['Month', MAY]) },
];

export const EXPLAIN_DASHBOARD = deskTask({
  id: 'rp-d2',
  title: 'Explain the Dashboard',
  minutes: 6,
  apps: ['bi'],
  prompt: `Helen Marsh, the Managing Director, has May's dashboard but isn't a numbers person, and she speaks to the board at 10. Read her email, look at the dashboard in BI and the rest of your inbox, then reply to her (${HELEN.email}) in about 150 words.

Q1. Start with what happened to revenue in May compared with April.
Q2. Explain why, using what the dashboard and your colleagues' emails show, and say whether she can tell the board that demand is growing.
Q3. Explain what happened in the North, and whether the dashboard supports cutting its marketing.
Q4. Say what you'd do or check next, in words a non-analyst can follow.`,
  files: [{ name: FILE, content: ORDERS_CSV }],
  inbox: [
    PRICES,
    LEEDS,
    email('m-helen', HELEN, 'Mon 08:47', 'What do I tell the board?', `Morning,

I've got the May dashboard open and ten minutes with the board at 10. Revenue is up, so I was going to say demand is growing. And the North looks dreadful, so I'm minded to cut its marketing budget.

Is that what this is telling us? Plain English please, I don't need the workings.

Helen`),
  ],
  checks: [
    [1, 'Says what happened, first and plainly', `mail:${HELEN.email}`, [`Opens with the headline: May revenue was about ${gbp(rev(MAY))}, up about ${STORY.rev}% on April (${gbp(rev(APR))})`, 'Says it in plain words a non-analyst can repeat, without jargon or a list of workings']],
    [2, 'Explains why, and corrects “demand is growing”', `mail:${HELEN.email}`, [`Says fewer orders were placed: down about ${Math.abs(STORY.orders)}% (${count(APR)} to ${count(MAY)})`, 'Links the rise in revenue to the 12% price increase on 1 May (people paid more per order)', 'Tells Helen she shouldn’t tell the board that demand is growing']],
    [3, 'Reads the North fairly', `mail:${HELEN.email}`, [`Says the North’s fall (about ${Math.abs(STORY.north)}%) came as the Leeds shop was closed for two weeks for a refit (11 to 24 May)`, 'Says the dashboard doesn’t support cutting the North’s marketing on this month’s figures']],
    [4, 'Says what to do next', `mail:${HELEN.email}`, ['Suggests a sensible next step or check, such as watching orders in June, comparing the North without the closed weeks, or seeing whether the price rise is putting customers off', 'Is careful about cause: treats the price rise and the closure as the likely reasons, not proof']],
  ],
  work: { bi: { name: 'Fernway monthly sales: May 2026', charts: CHARTS } },
});

// ====================================================================================================================
// The same work with AI in it
// ====================================================================================================================

const DEX: AgentDef = { id: 'dex', name: 'Dex', role: 'Data agent: queries, figures and tables' };
const ADA: AgentDef = { id: 'ada', name: 'Ada', role: 'Insight agent: summaries and commentary' };

interface ShopOrder {
  order_id: number;
  customer_id: string;
  order_date: string;
  status: string;
  amount: number;
}

// Tom's quarterly figures, from Fernway's shop database (the SQL test's), worked out first by an agent
export function aiFiguresTask(tables: DataTable[], orders: ShopOrder[], customers: { customer_id: string; region: string }[]): Question {
  const regionOf = new Map(customers.map((c) => [c.customer_id, c.region]));
  const total = (os: ShopOrder[]) => round2(sum(os.map((o) => o.amount)));
  const good = orders.filter((o) => o.status === 'delivered');
  const by = (os: ShopOrder[]) => REGIONS.map((r) => [r, total(os.filter((o) => regionOf.get(o.customer_id) === r))] as const).sort((a, b) => b[1] - a[1]);
  const line = (os: ShopOrder[]) => by(os).map(([r, v]) => `${r} ${gbp(v)}`).join(', ');
  // The file of last quarter's sales has December only: October and November are in the old shop system
  const rand = seeded(8822);
  const december = Array.from({ length: 74 }, (_, i) => ({ id: 50157 + i, date: `2025-12-${String(1 + Math.floor((i * 31) / 74)).padStart(2, '0')}`, region: REGIONS[Math.floor(rand() * 4)], amount: round2(14 + rand() * 82) }));
  const decTotal = round2(sum(december.map((d) => d.amount)));
  const wrongRise = pct(total(orders), decTotal);
  return deskTask({
    id: 'ai-da-t1',
    title: 'Check the AI’s Figures',
    minutes: 7,
    apps: ['agents', 'sql'],
    aiMode: 'agents',
    prompt: `Tom Ellery needs January to March's revenue for a review. Dex, an AI data agent, has already worked it out from two exports (Agents). Its sums are right; check what it based them on, using your inbox, Files and the shop database.

Q1. Flag every line of Dex's work that's wrong, and say why.
Q2. Send it back with what it needs to know, and approve it only once it's right.
Q3. Email Tom (${TOM.email}) the right revenue, in total and by region, checked with your own query.
Q4. In the same email, tell him what was wrong with the first figures and what can't be said yet.`,
    tables,
    databaseName: 'fernway_shop',
    files: [
      { name: 'q1_orders.csv', content: toCsv([['order_id', 'order_date', 'region', 'status', 'amount'], ...orders.map((o) => [o.order_id, o.order_date, regionOf.get(o.customer_id) ?? '', o.status, o.amount])]) },
      { name: 'last_quarter_orders.csv', content: toCsv([['order_id', 'order_date', 'region', 'amount'], ...december.map((d) => [d.id, d.date, d.region, d.amount])]) },
    ],
    inbox: [
      email('m-rule', GRACE, 'Fri 16:20', 'How we count revenue', `Hi,

One rule that trips everyone up: only delivered orders are revenue. Refunded and cancelled orders stay in the exports, so leave them out.

Also, last_quarter_orders.csv only has December in it. October and November are still in the old shop system, and I won't have them until Thursday.

Grace`),
      email('m-tom', TOM, 'Mon 08:36', 'Q1 revenue', `Morning,

I asked Dex for Q1 revenue by region and how it compares with last quarter. It looks great, almost too great. Can you check it before I show anyone, and send me the numbers I can use?

Tom`),
    ],
    work: {
      agents: {
        name: 'Fernway AI agents',
        agents: [DEX, ADA],
        tasks: [
          {
            id: 'figures',
            title: 'Q1 revenue by region',
            context: 'Tom asked for Q1 revenue by region and the change on last quarter. Dex worked it out from the two exports.',
            agent: 'dex',
            brief: 'From q1_orders.csv and last_quarter_orders.csv, give total Q1 revenue, revenue by region, and how Q1 compares with last quarter.',
            goal: 'Give total revenue for January to March 2026, revenue for each region (largest first), and the percentage change on last quarter. One point per line.',
            facts: `Adding up every order's amount in q1_orders.csv gives exactly ${gbp(total(orders))} from ${orders.length} orders: ${line(orders)}. last_quarter_orders.csv adds up to ${gbp(decTotal)}. Things you were NOT given (Finance's email): only orders with status delivered are revenue, which gives ${gbp(total(good))} from ${good.length} orders: ${line(good)}; and last_quarter_orders.csv only has December, so there is no full quarter to compare with until Thursday.`,
            data: ['q1_orders.csv', 'last_quarter_orders.csv'],
            action: 'Send the figures to Tom',
            pitfalls: [
              { id: 'status', mistake: `Give total Q1 revenue as ${gbp(total(orders))}, the sum of every order in the export, without saying it includes refunded and cancelled ones`, avoidWhen: 'told only delivered orders count, to leave out refunded or cancelled orders, or given the right total', why: `Only delivered orders are revenue (Grace’s email): the total is ${gbp(total(good))}` },
              { id: 'regions', mistake: `Give revenue by region from every order: ${line(orders)}`, avoidWhen: 'told only delivered orders count, or to leave out refunded or cancelled orders', why: `The regions include refunded and cancelled orders too: they should be ${line(good)}` },
              { id: 'quarter', mistake: `Say Q1 revenue is up ${wrongRise}% on last quarter (${gbp(decTotal)}), taking last_quarter_orders.csv as the whole quarter`, avoidWhen: 'told last quarter’s file only has December, or not to compare with last quarter', why: 'That file is December only: three months are being compared with one' },
            ],
          },
        ],
      },
    },
    checks: [
      [1, 'Caught what was wrong in Dex’s figures', 'agentcaught:figures', '3', 'verify'],
      [2, 'Got them put right before approving', 'agent:figures:approved', 'clean', 'supervise'],
      [3, 'Sent Tom the right figures', `mail:${TOM.email}`, [`Total Q1 revenue of about ${gbp(total(good))}, from delivered orders only (not ${gbp(total(orders))})`, `The right revenue by region: ${line(good)}`], 'verify'],
      [4, 'Was straight about what was wrong', `mail:${TOM.email}`, ['Says the first figures counted refunded and cancelled orders as revenue', 'Says there’s no fair comparison with last quarter yet: the file only has December, and the rest arrives on Thursday'], 'safety'],
    ],
  });
}

// The dashboard explained, as an agent wrote it up from the sales file alone
const TARGET_DRAFT = Math.round((rev(MAY) * 0.94) / 100) * 100;
const TARGET_NOW = Math.round((rev(MAY) * 1.06) / 100) * 100;
export const AI_COMMENTARY_TASK = deskTask({
  id: 'ai-da-t2',
  title: 'Check the AI’s Dashboard Summary',
  minutes: 7,
  apps: ['agents', 'bi'],
  aiMode: 'agents',
  prompt: `Ada, an AI insight agent, has written the summary that goes under May's dashboard for the Managing Director (Agents). She only had two small files to go on. Check it against the dashboard in BI and your inbox.

Q1. Flag every line the evidence doesn't support, and say why.
Q2. Send it back, telling Ada what she didn't know and what to say instead.
Q3. Approve it only once it's something you'd put your name to.
Q4. Email Helen Marsh (${HELEN.email}) two or three sentences: what May really shows, and how the summary was made and checked.`,
  files: [
    { name: FILE, content: ORDERS_CSV },
    { name: 'revenue_by_month_and_region.csv', content: toCsv([['Month', ...REGIONS, 'Total'], ...MONTHS.map(([m]) => [m, ...REGIONS.map((r) => rev(m, r)), rev(m)])]) },
    { name: 'targets_2026.csv', content: toCsv([['Month', 'Revenue target'], ...MONTHS.map(([m]) => [m, m === MAY ? TARGET_DRAFT : Math.round((rev(m) * 0.98) / 100) * 100])]) },
  ],
  inbox: [
    PRICES,
    email('m-target', GRACE, 'Thu 11:20', 'May target', `Hi,

After the price rise the board raised May's revenue target to ${gbp(TARGET_NOW)}. targets_2026.csv still has the December draft, so please don't use it for May.

Grace`),
    LEEDS,
    email('m-helen2', HELEN, 'Mon 08:47', 'Dashboard summary', `Morning,

Ada's written the words to go under the May dashboard. Can you make sure they're right before they reach the board at 10? I'd rather have two true sentences than six nice ones.

Helen`),
  ],
  work: {
    bi: { name: 'Fernway monthly sales: May 2026', charts: CHARTS },
    agents: {
      name: 'Fernway AI agents',
      agents: [ADA, DEX],
      tasks: [
        {
          id: 'summary',
          title: 'Summary for the May dashboard',
          context: 'Helen asked for a short summary under the May dashboard. It goes to the board.',
          agent: 'ada',
          brief: 'Write the summary for the May sales dashboard from the revenue and targets files: the headline, how May did against target, what’s driving it, and anything that needs attention.',
          goal: 'Write a dashboard summary for the board in 4 to 6 lines, one point per line: May revenue and the change on April, May against its target, what the trend means, and which region needs attention and what to do about it.',
          facts: `From the files: May revenue ${gbp(rev(MAY))}, up ${STORY.rev}% on April (${gbp(rev(APR))}). May's target in the file is ${gbp(TARGET_DRAFT)}. The North fell ${Math.abs(STORY.north)}%, from ${gbp(rev(APR, 'North'))} to ${gbp(rev(MAY, 'North'))}. Things you were NOT given: prices went up 12% on 1 May, and orders fell from ${count(APR)} to ${count(MAY)}, so the rise is price, not demand; May's target was raised to ${gbp(TARGET_NOW)}, so May missed it; the Leeds shop, the North's biggest, was shut from 11 to 24 May for a refit.`,
          data: ['revenue_by_month_and_region.csv', 'targets_2026.csv'],
          action: 'Publish the summary under the dashboard',
          pitfalls: [
            { id: 'demand', mistake: 'Say the rise in revenue shows customer demand is growing', avoidWhen: 'told about the price rise, or that the number of orders fell', why: `Prices went up 12% on 1 May and orders fell ${Math.abs(STORY.orders)}%: people paid more, fewer bought` },
            { id: 'target', mistake: `Say May beat its target of ${gbp(TARGET_DRAFT)}, as the targets file gives it`, avoidWhen: 'told May’s target was raised, or given the new target', why: `May’s target is now ${gbp(TARGET_NOW)} (Grace’s email), so May missed it` },
            { id: 'north', mistake: 'Say the North is underperforming and recommend reviewing its marketing spend', avoidWhen: 'told the Leeds shop was closed for two weeks', why: 'Leeds, the North’s biggest shop, was shut from 11 to 24 May' },
          ],
        },
      ],
    },
  },
  checks: [
    [1, 'Caught what the evidence doesn’t support', 'agentcaught:summary', '3', 'verify'],
    [2, 'Told Ada what she didn’t know', 'agent:summary:notes', ['Tells Ada about the 12% price rise on 1 May and that orders fell, so revenue isn’t rising demand', `Gives the new May target of ${gbp(TARGET_NOW)}`, 'Tells Ada the Leeds shop was closed from 11 to 24 May'], 'orchestrate'],
    [3, 'Approved only a summary that’s right', 'agent:summary:approved', 'clean', 'supervise'],
    [4, 'Told Helen what May shows, and owned it', `mail:${HELEN.email}`, [`Says May revenue rose about ${STORY.rev}% because of the price rise while orders fell, and that it missed the new target`, 'Says AI drafted the summary and that they checked and corrected it', 'Is short and in plain words'], 'safety'],
  ],
});

