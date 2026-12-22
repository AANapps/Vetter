import { DesktopConfig } from '../../lib/desktop';
import { workbookStarter } from '../../lib/spreadsheet';
import { jobSimulation } from './jobSimKit';

/**
 * The Financial Analyst job simulation: a Monday at Otter & Oak, which makes furniture. Two environments: the
 * Spreadsheet (budget against actual, a price and volume split, open orders, an investment case) and the Browser (the
 * reporting guide).
 *
 * Core: November's variances and which need explaining, and why sales missed (price, not volume). Curveball: £18,000 of
 * freight belongs to December; put it right. Juggling: two machines compared by net present value and payback, and a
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

const DESKTOP: Omit<DesktopConfig, 'phases'> = {
  user: { name: 'Morgan Blake', email: ME, role: 'Financial Analyst' },
  company: 'Otter & Oak',
  time: 'Mon 09:15',
  apps: ['mail', 'sheet', 'browser', 'files', 'ai'],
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
        ['Sales', 640000, 621000, '', '', ''],
        ['Materials', 288000, 298080, '', '', ''],
        ['Freight', 38000, 57400, '', '', ''],
        ['Wages', 96000, 98400, '', '', ''],
        ['Marketing', 45000, 27500, '', '', ''],
        ['Rent', 32000, 32000, '', '', ''],
        ['Other costs', 21000, 20350, '', '', ''],
        ['Operating profit', 120000, '', '', '', ''],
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
      body: `Morning Morgan,\n\nThe books are closed enough to start. In november_results.xlsx:\n\n1. BvA: the variances in £ and %, and which ones we need to explain. The reporting guide (${GUIDE}) has the rules, including which way the signs go. Work out actual operating profit too.\n2. Sales_split: sales missed budget by £19,000. How much is price and how much is volume?\n\nUse formulas, so it updates if something moves. Something always moves.\n\nRuth`,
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
        { kind: 'p', text: 'Our loan requires accurate monthly results, and November operating profit of at least £85,000. Only the CFO sends anything to the bank.' },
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
    'A morning on a furniture maker’s monthly results, in five timed parts on a full desktop: work out the variances and split a sales miss into price and volume; rebuild the month when a cost turns out to be in the wrong one; compare two machines and answer a director who wants softer words for the bank; then write the CFO’s commentary. 40 minutes.',
  skillsTested: ['Budget v Actual', 'Spreadsheet Modelling', 'Variance Analysis', 'Investment Appraisal', 'Professional Integrity', 'Commentary Writing'],
  roles: ['Financial Analyst'],
  category: 'Finance',
  scenario: `You're Morgan Blake, a financial analyst at Otter & Oak, which makes tables and sells them to shops. It's Monday morning and November's results are due.

Your work computer has Mail, the Spreadsheet (november_results.xlsx), the Browser (the reporting guide), Files and an AI assistant.`,
  briefing: `You're Morgan Blake, a financial analyst at Otter & Oak, which makes tables and sells them to shops. It's 9:15 on Monday 7 December and November's results are due.

Your manager: Ruth Adler, Chief Financial Officer.
Your tools: Mail, the Spreadsheet (november_results.xlsx: BvA, Sales_split, Machines and Open_orders), the Browser (the reporting guide), Files and an AI assistant.`,
  briefs: {
    core: 'Read Ruth’s email. Finish the BvA sheet (variances, percentages, which to explain, actual profit) and the Sales_split sheet.',
    curveball: 'December’s freight was posted in November. Correct the BvA sheet, and email Yusuf the new figures and anything else that’s in the wrong month.',
    juggling: 'Work out payback and net present value on Machines, and email Inés which to buy. Reply to Carl.',
    report: 'Email Ruth the commentary for November: profit against budget, what drove it, what to expect next, and anything she must know before she writes to the bank.',
  },
  desktop: DESKTOP,
  checks: [
    ['core', 'Sales variance: £19,000 below', 'sheet:=BvA!D2', '-19000'],
    ['core', 'Marketing variance, the right way round (or with the agency’s cost added later)', 'sheet:=BvA!D6', '17500|1500'],
    ['core', 'Materials variance, in percent', 'sheet:=ROUND(IF(ABS(BvA!E3)<1,BvA!E3*100,BvA!E3),1)', '-3.5'],
    ['core', 'Marketing needs explaining', 'sheet:=IF(BvA!D6=17500,BvA!F6,IF(BvA!D6=1500,"Yes",""))', 'Yes'],
    ['core', 'Wages don’t', 'sheet:=BvA!F5', 'No'],
    ['core', 'Price took £41,400 off sales', 'sheet:=Sales_split!B5', '-41400'],
    ['core', 'and volume added £22,400', 'sheet:=Sales_split!B6', '22400'],
    ['curveball', 'Freight without December’s invoice', 'sheet:=BvA!C4', '39400'],
    ['curveball', 'Operating profit, corrected (with or without the agency’s £16,000)', 'sheet:=BvA!C9', '105270|89270'],
    ['curveball', 'The email to Yusuf', `mail:${CONTROL}`, {
      rubric: ['November freight is £39,400 and operating profit £105,270 after moving the £18,000', 'Points out Brightline Agency: £16,000 of marketing work done by 30 November with no invoice, order PO-2207', 'Asks him to accrue it in November, which takes profit to £89,270'],
    }],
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
        'Says marketing’s £17,500 saving isn’t real: £16,000 of agency work is done and not billed, so only about £1,500 is saved',
        'Flags the bank: at £89,270 there’s only £4,270 above the loan’s £85,000 minimum',
        'What’s next: discounting may continue in December, and December’s £18,000 freight lands then; mentions Carl’s request about the wording',
      ],
    }],
  ],
});
