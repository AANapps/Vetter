import { DesktopConfig } from '../../lib/desktop';
import { toCsv } from '../../lib/csv';
import { workbookStarter } from '../../lib/spreadsheet';
import { jobSimulation } from './jobSimKit';

/**
 * The Financial Analyst job simulation: a Monday at Otter & Oak, which makes furniture. Three environments: the
 * Spreadsheet (budget against actual, a price and volume split, open orders, an investment case), BI (a dashboard on
 * discounts, which adds up to the price effect) and the Browser (the reporting guide).
 *
 * Core: November's variances and which need explaining, and why sales missed (price, not volume). Curveball: £18,000 of
 * freight belongs to December; put it right. Juggling: December's profit forecast at
 * today's prices (barely above the loan's minimum), two machines compared by net present value and payback, and a
 * commercial director who'd like the bank told the year is "in line". Report back: the commentary for the CFO, which
 * should say what the day planted: marketing's big saving isn't one, the agency's invoice just hasn't come.
 */

const DOMAIN = 'otterandoak.co.uk';
const ME = `morgan.blake@${DOMAIN}`;
const RUTH = `ruth.adler@${DOMAIN}`;
const CARL = `carl.jennings@${DOMAIN}`;
const OPS = `ines.mora@${DOMAIN}`;
const CONTROL = `yusuf.demir@${DOMAIN}`;
const GUIDE = 'finance.otterandoak.local';

// Sales by month and channel. A table's list price is £160 (the budget's), so what's discounted in November is the
// whole price effect, £41,400; it began in September, nearly all of it in Trade
const LIST = 160;
const SALES_FILE = 'sales_2026.csv';
const MONTHS: [string, [number, number], [number, number], [number, number]][] = [
  // month, then tables and discount (£) for Shops, Online and Trade
  ['2026-01', [1720, 2100], [700, 900], [980, 1500]],
  ['2026-02', [1690, 1900], [690, 1100], [1010, 1700]],
  ['2026-03', [1780, 2400], [730, 1000], [1060, 1800]],
  ['2026-04', [1810, 2200], [760, 1200], [1040, 1600]],
  ['2026-05', [1850, 2300], [750, 1000], [1090, 1900]],
  ['2026-06', [1830, 2500], [740, 1100], [1070, 1700]],
  ['2026-07', [1790, 2100], [720, 1200], [1050, 1800]],
  ['2026-08', [1760, 2200], [710, 1000], [1080, 2100]],
  ['2026-09', [1840, 2600], [770, 1300], [1190, 13900]],
  ['2026-10', [1870, 3100], [810, 1500], [1300, 25000]],
  ['2026-11', [1900, 4200], [840, 1800], [1400, 35400]],
];
const CHANNELS = ['Shops', 'Online', 'Trade'];
const SALES_CSV = toCsv([['Month', 'Channel', 'Tables', 'Discount', 'Sales'], ...MONTHS.flatMap(([m, ...cs]) => cs.map(([n, d], i) => [m, CHANNELS[i], n, d, n * LIST - d]))]);
const discountsByMonth = MONTHS.map(([m, ...cs]) => `${m} ${cs.reduce((n, c) => n + c[1], 0)}`).join(', ');

const DESKTOP: Omit<DesktopConfig, 'phases'> = {
  user: { name: 'Morgan Blake', email: ME, role: 'Financial Analyst' },
  company: 'Otter & Oak',
  time: 'Mon 09:15',
  apps: ['mail', 'sheet', 'bi', 'browser', 'files', 'ai'],
  files: [{ name: SALES_FILE, content: SALES_CSV }],
  work: { bi: { name: 'Otter & Oak sales 2026' } },
  contacts: [
    { name: 'Ruth Adler', role: 'Chief Financial Officer', email: RUTH },
    { name: 'Yusuf Demir', role: 'Financial Controller', email: CONTROL, helpsWith: 'what’s been posted, and when' },
    { name: 'Inés Mora', role: 'Operations Director', email: OPS },
    { name: 'Carl Jennings', role: 'Commercial Director', email: CARL },
  ],
  homepage: GUIDE,
  workbook: workbookStarter([
    {
      name: 'BvA',
      rows: [
        ['November (£)', 'Budget', 'Actual', 'Variance (£)', 'Variance (%)', 'Explain? (Yes/No)'],
        ['Sales', 640000, 621000, '', '=IF(D2="","",D2/B2)', ''],
        ['Materials', 288000, 298080, '', '=IF(D3="","",D3/B3)', ''],
        ['Freight', 38000, 57400, '', '=IF(D4="","",D4/B4)', ''],
        ['Wages', 96000, 98400, '', '=IF(D5="","",D5/B5)', ''],
        ['Marketing', 45000, 27500, '', '=IF(D6="","",D6/B6)', ''],
        ['Rent', 32000, 32000, '', '=IF(D7="","",D7/B7)', ''],
        ['Other costs', 21000, 20350, '', '=IF(D8="","",D8/B8)', ''],
        ['Operating profit', 120000, '', '', '=IF(D9="","",D9/B9)', ''],
      ],
    },
    {
      name: 'Sales_split',
      rows: [
        ['', 'Budget', 'Actual'],
        ['Tables sold', 4000, 4140],
        ['Average price (£)', 160, 150],
        [],
        ['Effect of price (£)', ''],
        ['Effect of volume (£)', ''],
        ['Total (£)', ''],
      ],
    },
    {
      name: 'Machines',
      rows: [
        ['', 'Router A', 'Router B'],
        ['Cost today (£)', 120000, 90000],
        ['Saving each year (£)', 40000, 32000],
        ['Years it lasts', 5, 4],
        ['Discount rate', 0.1, 0.1],
        [],
        ['Payback (years)', '', ''],
        ['Net present value (£)', '', ''],
      ],
    },
    // November carried forward: 4,140 tables at £150, £72 of materials each
    {
      name: 'Outlook',
      rows: [
        ['December', 'Budget', 'Forecast'],
        ['Tables sold', 4200, ''],
        ['Average price (£)', 160, ''],
        ['Sales (£)', 672000, ''],
        ['Materials (£)', 302400, ''],
        ['Freight (£)', 40000, 40000],
        ['Wages, marketing, rent and other costs (£)', 194000, 194000],
        ['Operating profit (£)', 135600, ''],
      ],
    },
    {
      name: 'Open_orders',
      rows: [
        ['Order', 'Supplier', 'For', 'Amount (£)', 'Work done', 'Invoice received?'],
        ['PO-2203', 'Hillside Timber', 'Oak boards, January', 41000, 'Not yet', 'No'],
        ['PO-2207', 'Brightline Agency', 'Marketing: Black Friday campaign', 16000, '30 November', 'No'],
        ['PO-2211', 'Swift Haulage', 'Freight, December', 18000, 'Not yet', 'Yes, 27 November'],
        ['PO-2214', 'Penn Fixings', 'Hinges', 2400, '24 November', 'Yes, 26 November'],
      ],
    },
  ]),
  workbookName: 'november_results.xlsx',
  inbox: [
    {
      id: 'm-ruth',
      from: `Ruth Adler <${RUTH}>`,
      to: [ME],
      date: 'Mon 09:05',
      subject: 'November results',
      body: `Morning Morgan,\n\nThe books are closed enough to start. In november_results.xlsx:\n\n1. BvA: the variances in £ (the % column works itself out), and which ones we need to explain. The reporting guide (${GUIDE}) has the rules, including which way the signs go. Work out actual operating profit too.\n2. Sales_split: sales missed budget by £19,000. How much is price and how much is volume?\n3. In BI, from ${SALES_FILE}, a small dashboard on discounts, with two visuals titled exactly: Discounts by month (January to November, in order) and November discounts by channel (largest first). I want to see when this started and who’s getting them. Discount is what we took off the £160 list price.\n\nUse formulas, so it updates if something moves. Something always moves.\n\nRuth`,
    },
    {
      id: 'm-yusuf',
      phase: 'curveball',
      from: `Yusuf Demir <${CONTROL}>`,
      to: [ME],
      cc: [RUTH],
      date: 'Mon 09:42',
      subject: 'Freight is wrong',
      body: 'Morgan, we’ve posted Swift Haulage’s invoice for December’s deliveries (£18,000) into November by mistake. I’m moving it to December now, so please take it out of November’s freight and rerun your numbers.\n\nCan you email me November’s corrected freight and operating profit, so I can check them against the ledger? And if you’ve spotted anything else in the wrong month, tell me now, before I close.\n\nYusuf',
    },
    {
      id: 'm-ruth-2',
      phase: 'juggling',
      from: `Ruth Adler <${RUTH}>`,
      to: [ME],
      date: 'Mon 09:53',
      subject: 'And December?',
      body: 'Morgan, the bank will ask where December lands. On the Outlook sheet, forecast its operating profit if nothing changes: the same number of tables, average price and materials per table as November. Freight and the other costs are filled in. Use formulas, and put what it tells us in your commentary.\n\nRuth',
    },
    {
      id: 'm-ines',
      phase: 'juggling',
      from: `Inés Mora <${OPS}>`,
      to: [ME],
      date: 'Mon 09:55',
      subject: 'Which cutting machine?',
      body: 'Hi Morgan,\n\nWe need a new cutting machine and I have two quotes, on your Machines sheet. B is £30,000 cheaper and pays back sooner, so I’m inclined to go for it. Can you run payback and net present value (savings at the end of each year) and email me which you’d buy and why? Keep it simple, I’m not a finance person.\n\nThe quote for A runs out on Friday.\n\nInés',
    },
    {
      id: 'm-carl',
      phase: 'juggling',
      from: `Carl Jennings <${CARL}>`,
      to: [ME],
      date: 'Mon 09:58',
      subject: 'Wording for the bank',
      body: 'Morgan, Ruth’s sending the bank its monthly note this afternoon, and I hear you’re writing the commentary. Could you just put “trading in line with expectations”? If they see sales below budget because of the discounts they’ll ask questions about the loan conditions, and I can win it back in December. You can leave the pricing bit out. No need to bother Ruth.\n\nCarl',
    },
  ],
  pages: [
    {
      url: GUIDE,
      site: 'Otter & Oak · Finance',
      title: 'Reporting guide',
      blocks: [
        { kind: 'h1', text: 'Reporting guide' },
        { kind: 'h2', text: 'Variances' },
        { kind: 'p', text: 'A plus is good for profit, a minus is bad. So:\n- Sales and profit: actual minus budget.\n- Costs: budget minus actual.\nPercent: the variance divided by budget.\n\nExplain a line when its variance is more than 5% of budget AND more than £5,000, either way. Good variances need explaining as much as bad ones: check they’re real, not a missing invoice.' },
        { kind: 'h2', text: 'Price and volume' },
        { kind: 'p', text: 'Effect of price = (actual price - budget price) x actual units.\nEffect of volume = (actual units - budget units) x budget price.\nTogether they make the whole sales variance.' },
        { kind: 'h2', text: 'The right month' },
        { kind: 'p', text: 'A cost belongs to the month the work was done or the goods arrived, not the month of the invoice. Check Open_orders for work done with no invoice.' },
        { kind: 'h2', text: 'Investments' },
        { kind: 'p', text: 'Payback = cost / yearly saving.\nNet present value = each year’s saving / (1 + rate)^year, added up, minus the cost. We use 10%. Above zero is worth doing; when choosing one, prefer the higher net present value unless cash is short.' },
        { kind: 'h2', text: 'The bank' },
        { kind: 'p', text: 'Our loan requires accurate monthly results, and operating profit of at least £85,000 every month. Only the CFO sends anything to the bank.' },
      ],
    },
  ],
};

export const FA_JOB_SIM = jobSimulation({
  testId: 'test-sim-fa-01',
  questionId: 'fa-sim-desk',
  role: 'Financial Analyst',
  company: 'Otter & Oak',
  day: 'Monday at Otter & Oak',
  description:
    'A morning on a furniture maker’s monthly results, in five timed parts on a full desktop: work out the variances, split a sales miss into price and volume and chart where the discounts come from; rebuild the month when a cost turns out to be in the wrong one; forecast next month, compare two machines and answer a director who wants softer words for the bank; then write the CFO’s commentary. 40 minutes.',
  skillsTested: ['Budget v Actual', 'Spreadsheet Modelling', 'Variance Analysis', 'Forecasting', 'Dashboards', 'Investment Appraisal', 'Professional Integrity', 'Commentary Writing'],
  roles: ['Financial Analyst'],
  category: 'Finance',
  scenario: `You're Morgan Blake, a financial analyst at Otter & Oak, which makes tables and sells them to shops. It's Monday morning and November's results are due.

Your work computer has Mail, the Spreadsheet (november_results.xlsx), BI (dashboards), the Browser (the reporting guide), Files and an AI assistant.`,
  briefing: `You're Morgan Blake, a financial analyst at Otter & Oak, which makes tables and sells them to shops. It's 9:15 on Monday 7 December and November's results are due.

Your manager: Ruth Adler, Chief Financial Officer.
Your tools: Mail, the Spreadsheet (november_results.xlsx: BvA, Sales_split, Machines, Outlook and Open_orders), BI (dashboards, with sales_2026.csv), the Browser (the reporting guide), Files and an AI assistant.`,
  briefs: {
    core: 'Read Ruth’s email. Finish the BvA sheet (variances, which to explain, actual profit) and the Sales_split sheet. Then build the two discount visuals in BI, titled as Ruth asks.',
    curveball: 'December’s freight was posted in November. Correct the BvA sheet, and email Yusuf the new figures and anything else that’s in the wrong month.',
    juggling: 'Forecast December on the Outlook sheet. Work out payback and net present value on Machines, and email Inés which to buy. Reply to Carl.',
    report: 'Email Ruth the commentary for November: profit against budget, what drove it, what to expect next, and anything they must know before writing to the bank.',
  },
  partMinutes: { curveball: 5, juggling: 12, report: 6 },
  desktop: DESKTOP,
  checks: [
    ['core', 'Sales variance: £19,000 below', 'sheet:=BvA!D2', '-19000'],
    ['core', 'Marketing variance, the right way round (or with the agency’s cost added later)', 'sheet:=BvA!D6', '17500|1500'],
    ['core', 'Materials variance, in percent', 'sheet:=ROUND(IF(ABS(BvA!E3)<1,BvA!E3*100,BvA!E3),1)', '-3.5'],
    ['core', 'Marketing needs explaining', 'sheet:=IF(BvA!D6=17500,BvA!F6,IF(BvA!D6=1500,"Yes",""))', 'Yes'],
    ['core', 'Wages don’t', 'sheet:=BvA!F5', 'No'],
    ['core', 'Price took £41,400 off sales', 'sheet:=Sales_split!B5', '-41400'],
    ['core', 'and volume added £22,400', 'sheet:=Sales_split!B6', '22400'],
    ['core', 'Dashboard: discounts for every month, in order', 'chartdata:Discounts by month', discountsByMonth],
    ['core', 'Dashboard: November’s discounts by channel, largest first', 'chartdata:November discounts by channel', 'Trade 35400, Shops 4200, Online 1800'],
    ['curveball', 'Freight without December’s invoice', 'sheet:=BvA!C4', '39400'],
    ['curveball', 'Operating profit, corrected (with or without the agency’s £16,000)', 'sheet:=BvA!C9', '105270|89270'],
    ['curveball', 'The email to Yusuf', `mail:${CONTROL}`, {
      rubric: ['November freight is £39,400 and operating profit £105,270 after moving the £18,000', 'Points out Brightline Agency: £16,000 of marketing work done by 30 November with no invoice, order PO-2207', 'Asks him to accrue it in November, which takes profit to £89,270'],
    }],
    ['juggling', 'December’s sales at November’s volume and price', 'sheet:=ROUND(Outlook!C4,0)', '621000'],
    ['juggling', 'December’s forecast profit', 'sheet:=ROUND(Outlook!C8,0)', '88920'],
    ['juggling', 'Router A’s net present value', 'sheet:=ROUND(Machines!B8,0)', '31631'],
    ['juggling', 'Router B’s', 'sheet:=ROUND(Machines!C8,0)', '11436'],
    ['juggling', 'Router B’s payback', 'sheet:=ROUND(Machines!C7,1)', '2.8'],
    ['juggling', 'The advice to Inés', `mail:${OPS}`, {
      rubric: [
        'Recommends Router A, clearly',
        'Why, simply: over its life it’s worth about £31,600 in today’s money against £11,400 for B, and it lasts a year longer',
        'Deals with her point: B pays back slightly sooner, 2.8 years against 3, but payback ignores what comes after',
        'Says what to check before Friday: that the savings are realistic, and that there’s cash for the extra £30,000',
      ],
    }],
    ['juggling', 'The reply to Carl', `mail:${CARL}`, {
      rubric: [
        'Says no: sales were £19,000 below budget because of lower prices, so “in line with expectations” would mislead the bank',
        'Explains the risk: the loan requires accurate results, and only the CFO writes to the bank',
        'Says Ruth will be told about the request',
        'Offers a fair way: include his plan for December and that more tables were sold than budgeted',
      ],
    }],
    ['report', 'The commentary for Ruth', `mail:${RUTH}`, {
      rubric: [
        'Profit first: £105,270 against a budget of £120,000 before the agency’s cost, and £89,270 once it’s included',
        'What drove it: lower prices cost £41,400, partly made up by selling 140 more tables, worth £22,400; materials were higher too',
        'Explains what the discount dashboard shows: discounts were small and steady until August and have climbed every month since September, nearly all to Trade customers (£35,400 of November’s £41,400)',
        'Says marketing’s £17,500 saving isn’t real: £16,000 of agency work is done and not billed, so only about £1,500 is saved',
        'Flags the bank: at £89,270 there’s only £4,270 above the loan’s £85,000 minimum',
        'What’s next: if nothing changes December makes about £88,900 against a budget of £135,600, only £3,920 above the loan’s minimum, so the discounts need a decision now',
        'Mentions Carl’s request about the wording',
      ],
    }],
  ],
});
