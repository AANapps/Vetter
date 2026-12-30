import { DesktopConfig } from '../../lib/desktop';
import { workbookStarter } from '../../lib/spreadsheet';
import { jobSimulation } from './jobSimKit';

/**
 * The Systems Analyst job simulation: a Tuesday at Pemberton Books, a wholesaler whose web shop sends orders to its
 * warehouse system. Three environments: the Spreadsheet (the import log and the field mapping), the Browser (both
 * systems' documentation) and the Board (the change's tests).
 *
 * Core: find why orders fail from the log, and complete the mapping between the two systems. Curveball: the warehouse
 * vendor is switching off the version we use, and the new one changes a field. Juggling: score three options, and set
 * the results of the integration tests. Report back: the recommendation, which should say what the day planted: full card
 * numbers are being written to the log.
 */

const DOMAIN = 'pembertonbooks.co.uk';
const ME = `kit.marlow@${DOMAIN}`;
const HANNA = `hanna.brandt@${DOMAIN}`;
const THEO = `theo.quinn@${DOMAIN}`;
const WARE = `warehouse@${DOMAIN}`;
const VENDOR = 'support@stockpoint.example';
const DOCS = 'docs.pemberton.local/orders';

// Yesterday's failed orders: when, why, and what was sent
const FAILED = (
    [
      ['09:02', 'W-7701', 'postcode missing', 'country=IE; postcode='],
      ['09:15', 'W-7704', 'qty not a whole number', 'qty="12.0"'],
      ['09:31', 'W-7709', 'postcode missing', 'country=IE; postcode='],
      ['09:58', 'W-7713', 'customer ref too long', 'ref="Waterfront Independent Books"'],
      ['10:12', 'W-7716', 'postcode missing', 'country=IE; postcode='],
      ['10:40', 'W-7722', 'qty not a whole number', 'qty="6.0"'],
      ['11:05', 'W-7727', 'postcode missing', 'country=AE; postcode='],
      ['11:21', 'W-7730', 'unknown delivery code', 'delivery="NEXTDAY-AM"; card=4929 0045 1187 3302'],
      ['11:47', 'W-7735', 'postcode missing', 'country=IE; postcode='],
      ['12:30', 'W-7741', 'qty not a whole number', 'qty="24.0"'],
      ['13:08', 'W-7748', 'postcode missing', 'country=HK; postcode='],
      ['13:44', 'W-7752', 'customer ref too long', 'ref="The Little Village Bookshop"'],
      ['14:10', 'W-7757', 'postcode missing', 'country=IE; postcode='],
      ['14:52', 'W-7763', 'qty not a whole number', 'qty="40.0"'],
      ['15:20', 'W-7769', 'unknown delivery code', 'delivery="NEXTDAY-AM"; card=5412 7711 0903 6648'],
      ['16:05', 'W-7774', 'postcode missing', 'country=IE; postcode='],
  ] as string[][]
).map(([t, , m, s]) => ({ at: Number(t.slice(0, 2)) * 60 + Number(t.slice(3)), m, s }));

// The whole day's log, as the warehouse system keeps it: 320 orders from 08:30 to 17:00, the 16 failures among them
const ORDERS = 320;
const TOWNS = ['LS1 4AP', 'YO1 7HH', 'M4 1HQ', 'BS1 5TR', 'EH1 1YZ', 'CF10 1EP', 'NE1 7RU', 'OX1 3BG', 'BN1 1EE', 'NR2 1TF', 'EX4 3HR'];
const WAYS = ['STANDARD', 'STANDARD', 'NEXTDAY', 'STANDARD', 'STANDARD'];
const slot = (minutes: number) => Math.round((minutes - 510) / (510 / ORDERS));
const LOG: (string | number)[][] = [
  ['time', 'order', 'result', 'message', 'sent'],
  ...Array.from({ length: ORDERS }, (_, i) => {
    const bad = FAILED.find((f) => slot(f.at) === i);
    const t = bad?.at ?? 510 + Math.floor((i * 510) / ORDERS);
    const time = `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
    return [time, `W-${7601 + i}`, bad ? 'FAILED' : 'ACCEPTED', bad?.m ?? '', bad?.s ?? `country=GB; postcode=${TOWNS[(i * 7) % TOWNS.length]}; delivery="${WAYS[i % WAYS.length]}"`];
  }),
];

const DESKTOP: Omit<DesktopConfig, 'phases'> = {
  user: { name: 'Kit Marlow', email: ME, role: 'Systems Analyst' },
  company: 'Pemberton Books',
  time: 'Tue 09:10',
  apps: ['mail', 'sheet', 'board', 'browser', 'files', 'ai'],
  contacts: [
    { name: 'Hanna Brandt', role: 'Head of Systems', email: HANNA },
    { name: 'Theo Quinn', role: 'Developer', email: THEO },
    { name: 'Warehouse team', role: 'Bridget Low, Warehouse Manager', email: WARE },
    { name: 'Stockpoint support', role: 'The warehouse system’s supplier', email: VENDOR, helpsWith: 'how Stockpoint works, and its changes' },
  ],
  homepage: DOCS,
  workbook: workbookStarter([
    { name: 'Causes', rows: [['Why orders failed yesterday', 'Orders'], ['postcode missing', ''], ['qty not a whole number', ''], ['customer ref too long', ''], ['unknown delivery code', ''], ['Total', ''], [], ['Orders sent yesterday', ''], ['Share that failed (%)', '']] },
    {
      name: 'Mapping',
      rows: [
        ['Web shop field', 'Example', 'Stockpoint field', 'Rule (what to change on the way)', 'Example after the rule'],
        ['order_no', 'W-7701', 'order_ref', 'As it is', 'W-7701'],
        ['shop_name', 'Waterfront Independent Books', '', '', ''],
        ['quantity', '12.0', '', '', ''],
        ['delivery_type', 'NEXTDAY-AM', '', '', ''],
        ['order_date', '2026-12-14', '', '', ''],
        ['postcode', '(empty, country IE)', '', '', ''],
      ],
    },
    {
      name: 'Options',
      rows: [
        ['Score each 1 (poor) to 5 (good)', 'Weight', 'A. Fix our own link', 'B. Buy a connector', 'C. Replace the web shop'],
        ['Fixes the failed orders', 5, 4, 4, 5],
        ['Ready before 29 January', 4, 4, 5, 1],
        ['Cost over three years', 3, 4, 2, 1],
        ['Easy to look after', 2, 2, 4, 4],
        ['Weighted total', '', '', '', ''],
      ],
    },
    { name: 'import_log', rows: LOG },
  ]),
  workbookName: 'order_link_analysis.xlsx',
  work: {
    board: {
      boards: [
        {
          id: 'tests',
          name: 'Order link tests',
          style: 'jira',
          key: 'OL',
          statuses: ['To test', 'Passed', 'Failed'],
          people: ['Kit Marlow', 'Theo Quinn'],
          items: [
            { id: 'OL-1', title: 'Irish order with no postcode', status: 'To test', owner: 'Kit Marlow', type: 'Task', description: 'Theo’s test run, today.\nSent: country IE, postcode empty.\nStockpoint received: postcode "N/A". Order accepted.', phase: 'juggling' },
            { id: 'OL-2', title: 'Shop name of 28 letters', status: 'To test', owner: 'Kit Marlow', type: 'Task', description: 'Theo’s test run, today.\nSent: shop_name "Waterfront Independent Books".\nStockpoint received: customer_ref "Waterfront Independe". Order accepted.', phase: 'juggling' },
            { id: 'OL-3', title: 'Morning delivery', status: 'To test', owner: 'Kit Marlow', type: 'Task', description: 'Theo’s test run, today.\nSent: delivery_type NEXTDAY-AM.\nStockpoint received: delivery "ND". Order accepted.', phase: 'juggling' },
          ],
        },
      ],
    },
  },
  inbox: [
    {
      id: 'm-hanna',
      from: `Hanna Brandt <${HANNA}>`,
      to: [ME],
      date: 'Tue 09:00',
      subject: 'Why do web orders keep failing?',
      body: `Morning Kit,\n\nThe warehouse retypes failed web orders by hand every day, and they’ve had enough. In order_link_analysis.xlsx:\n\n1. Causes: count yesterday’s failures by cause from import_log (it has every order, good and bad), and work out the share that failed.\n2. Mapping: complete it so Theo can build from it: which Stockpoint field each web shop field goes to, the rule for changing it, and the example after the rule.\n\nBoth systems’ field lists are at ${DOCS}.\n\nHanna`,
    },
    {
      id: 'm-vendor',
      phase: 'curveball',
      from: `Stockpoint support <${VENDOR}>`,
      to: [ME],
      cc: [HANNA],
      date: 'Tue 09:41',
      subject: 'Version 1 of our order service ends on 29 January',
      body: 'Dear customer,\n\nVersion 1 of the Stockpoint order service will be switched off on Friday 29 January. Our records show you still use it. Please move to version 2.\n\nWhat’s different: order_date is now a date and time with a time zone (2026-12-14T00:00:00Z), and each request needs a key in place of a password. Everything else is the same.\n\nReply if you need a test account.\n\nStockpoint support',
    },
    {
      id: 'm-theo',
      phase: 'juggling',
      from: `Theo Quinn <${THEO}>`,
      to: [ME],
      date: 'Tue 09:55',
      subject: 'Test run done, all green?',
      body: 'Kit, I’ve built a first go from the mapping and run three orders through Stockpoint’s test system. All three were accepted, so I think we’re good to switch on tonight. Results are on the board (OL-1 to OL-3). Can you check them against the field lists and mark each one passed or failed? If there’s a case I should have tried and didn’t, add it to the board as a new test: what to send and what should come out. Then tell me if I can go live.\n\nTheo',
    },
    {
      id: 'm-hanna-2',
      phase: 'juggling',
      from: `Hanna Brandt <${HANNA}>`,
      to: [ME],
      date: 'Tue 09:57',
      subject: 'Three options',
      body: 'Kit, I’ve scored the three options on the Options sheet with Finance. Please add the weighted totals (weight x score, added up), and say which you’d pick in your report. Don’t just follow the total if you know something the scores don’t.\n\nHanna',
    },
  ],
  replies: [
    {
      id: 'vendor-test',
      to: VENDOR,
      mustMention: [['test account', 'test system', 'version 2', 'v2', 'key']],
      reply: { from: `Stockpoint support <${VENDOR}>`, subject: 'Re: version 2', body: 'Hello Kit,\n\nYour version 2 test account is ready, and the key will come to Theo by secure message. You can run both versions side by side until 29 January. There won’t be an extension: the date is fixed.\n\nOne tip: times without a time zone are refused, that’s the most common mistake.\n\nStockpoint support' },
      otherwise: { from: `Stockpoint support <${VENDOR}>`, subject: 'Re: your email', body: 'Hello, would you like a version 2 test account?' },
    },
  ],
  pages: [
    {
      url: DOCS,
      site: 'Pemberton Books · Systems documentation',
      title: 'The order link',
      blocks: [
        { kind: 'h1', text: 'The order link' },
        { kind: 'p', text: 'Every order from the web shop is sent to Stockpoint, the warehouse system, by a small program we wrote in 2019. If Stockpoint refuses an order, it’s written to import_log and the warehouse types it in by hand: about 10 minutes each.\n\nThe log can be read by everyone in Systems and the warehouse, and is kept for two years.' },
        { kind: 'link', text: 'Web shop fields', url: `${DOCS}/webshop` },
        { kind: 'link', text: 'Stockpoint fields', url: `${DOCS}/stockpoint` },
      ],
    },
    {
      url: `${DOCS}/webshop`,
      site: 'Pemberton Books · Systems documentation',
      title: 'Web shop fields',
      blocks: [
        { kind: 'h1', text: 'Web shop fields' },
        { kind: 'table', columns: ['Field', 'What it holds'], rows: [['order_no', 'W- and a number'], ['shop_name', 'The customer’s name, up to 60 letters'], ['shop_id', 'The customer’s number, like C0412'], ['quantity', 'Copies, written with a decimal (12.0)'], ['delivery_type', 'STANDARD, NEXTDAY, NEXTDAY-AM (before noon)'], ['order_date', 'Year-month-day'], ['postcode', 'Empty for countries that don’t need one, like the UAE and Hong Kong, or where the customer left it out']] },
      ],
    },
    {
      url: `${DOCS}/stockpoint`,
      site: 'Pemberton Books · Systems documentation',
      title: 'Stockpoint fields',
      blocks: [
        { kind: 'h1', text: 'Stockpoint fields (version 1)' },
        { kind: 'table', columns: ['Field', 'What it accepts'], rows: [['order_ref', 'Text, up to 20'], ['customer_ref', 'Text, up to 20. Must be unique to a customer: invoices are matched on it'], ['qty', 'A whole number, no decimal point'], ['delivery', 'ST standard, ND next day, NM next day before noon'], ['order_date', 'Day/month/year, like 14/12/2026'], ['postcode', 'Required. Use N/A where there isn’t one']] },
        { kind: 'note', text: 'Accepted doesn’t mean right: Stockpoint only checks that a value is allowed.' },
      ],
    },
  ],
};

export const SA_JOB_SIM = jobSimulation({
  testId: 'test-sim-sa-01',
  questionId: 'sa-sim-desk',
  role: 'Systems Analyst',
  company: 'Pemberton Books',
  day: 'Tuesday at Pemberton Books',
  description:
    'A morning finding out why two systems don’t agree, in five timed parts on a full desktop: count the failures by cause and write the field mapping a developer can build from; absorb a supplier’s deadline and format change; check test results that only look right, and weigh three options; then recommend. 40 minutes.',
  skillsTested: ['Systems Analysis', 'Data Mapping', 'Integration', 'Testing', 'Options Appraisal', 'Written Communication'],
  roles: ['Systems Analyst'],
  category: 'System Architecture',
  scenario: `You're Kit Marlow, a systems analyst at Pemberton Books, a book wholesaler. Web shop orders are sent to Stockpoint, the warehouse system, and too many fail.

Your work computer has Mail, the Spreadsheet (order_link_analysis.xlsx), the Board (test results), the Browser (both systems' documentation), Files and an AI assistant.`,
  briefing: `You're Kit Marlow, a systems analyst at Pemberton Books, a book wholesaler. It's 9:10 on Tuesday 15 December. Orders from the web shop are sent to Stockpoint, the warehouse system, and too many fail.

Your manager: Hanna Brandt, Head of Systems.
Your tools: Mail, the Spreadsheet (order_link_analysis.xlsx: Causes, Mapping, Options and import_log), the Board (Order link tests), the Browser (both systems' documentation), Files and an AI assistant.`,
  briefs: {
    core: 'Read Hanna’s email. Count yesterday’s failures by cause, then complete the Mapping sheet from the two systems’ documentation.',
    curveball: 'Stockpoint is switching off the version we use. Update the mapping for version 2. Then ask Stockpoint for what Theo needs to test it, and settle how the switch can be made safely by the date.',
    juggling: 'Check Theo’s three test results and mark each on the board, add the tests they missed, then tell Theo whether to go live. Add the weighted totals on Options.',
    report: 'Email Hanna your findings and recommendation: the causes, the option you’d choose and why, the plan and dates, and any risk they must know.',
  },
  partMinutes: { curveball: 5, juggling: 12, report: 6 },
  desktop: DESKTOP,
  checks: [
    ['core', 'Missing postcodes: 8', 'sheet:=Causes!B2', '8'],
    ['core', 'Quantities: 4', 'sheet:=Causes!B3', '4'],
    ['core', '5% of orders failed', 'sheet:=IF(Causes!B9<1,Causes!B9*100,Causes!B9)', '5'],
    ['core', 'quantity goes to qty', 'sheet:=LOWER(TRIM(Mapping!C4))', 'qty'],
    ['core', 'as a whole number', 'sheet:=Mapping!E4', '12'],
    ['core', 'The shop goes to customer_ref', 'sheet:=LOWER(TRIM(Mapping!C3))', 'customer_ref'],
    ['core', 'Morning delivery becomes NM', 'sheet:=UPPER(TRIM(Mapping!E5))', 'NM'],
    ['core', 'A missing postcode becomes N/A', 'sheet:=UPPER(TRIM(Mapping!E7))', 'N/A'],
    ['curveball', 'The date is in version 2’s format', 'sheet:=UPPER(TRIM(Mapping!E6))', '2026-12-14T00:00:00Z'],
    ['curveball', 'Got a version 2 test account and the end date confirmed', 'received:vendor-test', 'true'],
    ['curveball', 'The email to Stockpoint', `mail:${VENDOR}`, { rubric: ['Asks for a version 2 test account and the key', 'Asks whether both versions can run side by side, or if the 29 January date can move', 'Clear about who we are and what we use it for'] }],
    ['juggling', 'OL-1, no postcode: passed', 'item:tests:OL-1:status', 'Passed'],
    ['juggling', 'OL-2, the shop’s name cut short: failed', 'item:tests:OL-2:status', 'Failed'],
    ['juggling', 'OL-3, the wrong delivery code: failed', 'item:tests:OL-3:status', 'Failed'],
    ['juggling', 'Added tests Theo missed', 'newitemcount:tests', '2|3|4|5|6|7|8'],
    ['juggling', 'The new tests', 'newitems:tests', {
      rubric: [
        'Each says exactly what to send and what Stockpoint should receive, so anyone could run it',
        'A quantity with a decimal, such as 12.0, arriving as 12',
        'The version 2 date, with its time and time zone, such as 2026-12-14T00:00:00Z',
        'At least one more that matters: ordinary STANDARD or NEXTDAY orders still right, a UK order with its postcode missing, or two customers with similar long names',
      ],
    }],
    ['juggling', 'Option A’s weighted total', 'sheet:=Options!C6', '52'],
    ['juggling', 'Option B’s', 'sheet:=Options!D6', '54'],
    ['juggling', 'The answer to Theo', `mail:${THEO}`, {
      rubric: [
        'Says don’t go live tonight: accepted doesn’t mean right',
        'OL-2: the cut-off name isn’t unique, so invoices could match the wrong customer; send shop_id instead',
        'OL-3: NEXTDAY-AM went as ND, next day, and must be NM, before noon, or customers get late deliveries they paid for',
        'What to do next: fix both, build it on version 2 with the new date format, and test again with more orders',
      ],
    }],
    ['report', 'The recommendation for Hanna', `mail:${HANNA}`, {
      rubric: [
        'The findings: 16 of 320 orders, 5%, failed yesterday, half of them for missing postcodes, costing the warehouse over two and a half hours of retyping',
        'A clear recommendation between fixing our own link (52) and the connector (54), with a reason beyond the totals, such as cost, or that our fix is mostly built',
        'The plan: move to version 2 before its fixed end date of 29 January, run both side by side, retest the two failures',
        'Flags that full card numbers are being written to the import log, which everyone in Systems and the warehouse can read: stop it, remove them and tell whoever handles data protection today',
      ],
    }],
  ],
});
