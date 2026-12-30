import { DesktopConfig } from '../../lib/desktop';
import { libraryPage } from '../../lib/libraryApps';
import { jobSimulation } from './jobSimKit';

/**
 * The Accountant job simulation: closing November at Fennel & Rye, a wholesale bakery. Three environments: Tallybook
 * (the accounts: bank, bills, journals, ledger, trial balance), the Browser (the finance manual) and Files.
 *
 * Core: reconcile the bank (two invoices paid in one, bank charges, a receipt nobody recognises) and check the bills
 * the scanner coded (a client lunch whose VAT can't be reclaimed, a laptop that's an asset). Curveball: a supplier's
 * "new bank details", with an invoice sent twice. Juggling: the electricity accrual, a year's insurance, the month's depreciation, and the sales
 * director who wants December's wedding counted in November. Report back: the month-end note, which should name what
 * the day planted: an unexplained £480, and a debt over 90 days old.
 */

const DOMAIN = 'fennelandrye.co.uk';
const ME = `jamie.rowe@${DOMAIN}`;
const NADIA = `nadia.karim@${DOMAIN}`;
const LEWIS = `lewis.hart@${DOMAIN}`;
const MILLDOWN = 'accounts@milldownflour.co.uk';
const MANUAL = 'finance.fennelandrye.local';

// Balances before the candidate's work: debits positive, credits negative. Retained earnings make it balance
const BASE: [string, string, string, number, Record<string, unknown>?][] = [
  ['0500', 'Equipment', 'Asset', 42000],
  ['0510', 'Depreciation to date', 'Asset', -14500],
  ['1000', 'Bank', 'Asset', 18204.5],
  ['1100', 'Trade debtors', 'Asset', 38640, { history: [['28 Aug', 'Linden Events, invoice 1187: unpaid, two reminders sent', 5640], ['30 Nov', 'Other customers, all under 30 days', 33000]] }],
  ['1200', 'Stock', 'Asset', 9850],
  ['1300', 'Prepayments', 'Asset', 0],
  ['2000', 'Trade creditors', 'Liability', -21380],
  ['2100', 'VAT on sales', 'Liability', -11240],
  ['2150', 'VAT to reclaim', 'Asset', 4870],
  ['2300', 'Accruals', 'Liability', 0],
  ['2350', 'Deferred income', 'Liability', 0],
  ['2900', 'Unallocated receipts', 'Liability', 0],
  ['3000', 'Share capital', 'Equity', -1000],
  ['4000', 'Wholesale sales', 'Income', -86400, { budget: 85000 }],
  ['4100', 'Event and wedding sales', 'Income', -19800, { budget: 14000, history: [['1 to 29 Nov', 'Eleven events, all delivered', -12800], ['30 Nov', 'Invoice 1342, Ashcombe wedding, delivery 12 December', -7000]] }],
  ['5000', 'Ingredients', 'Expense', 31250, { budget: 32000 }],
  ['5100', 'Packaging', 'Expense', 4360, { budget: 5000 }],
  ['6000', 'Wages', 'Expense', 34900, { budget: 35000 }],
  ['6100', 'Rent', 'Expense', 4500, { budget: 4500 }],
  ['6200', 'Light and heat', 'Expense', 0, { budget: 1800 }],
  ['6300', 'Insurance', 'Expense', 6600, { budget: 550, history: [['1 Nov', 'Bakery policy, 1 November to 31 October', 6600]] }],
  ['6400', 'Vans and delivery', 'Expense', 3180, { budget: 3200 }],
  ['6500', 'Bank charges', 'Expense', 0, { budget: 40 }],
  ['6600', 'Client entertaining', 'Expense', 0, { budget: 150 }],
  ['6700', 'Office costs', 'Expense', 640, { budget: 600 }],
  ['6800', 'Repairs', 'Expense', 1120, { budget: 1000 }],
  ['6900', 'Depreciation', 'Expense', 0, { budget: 700 }],
];
const ACCOUNTS = [...BASE, ['3100', 'Retained earnings', 'Equity', -BASE.reduce((n, a) => n + a[3], 0)] as (typeof BASE)[number]]
  .sort((a, b) => a[0].localeCompare(b[0]))
  .map(([code, name, type, opening, more]) => ({ code, name, type, opening, ...more }));

const TALLYBOOK = {
  product: 'Tallybook',
  company: 'Fennel & Rye',
  period: 'November 2026',
  periodEnd: '30 Nov 2026',
  codes: { bank: '1000', creditors: '2000', vatIn: '2150', vatOut: '2100' },
  accounts: ACCOUNTS,
  checklist: [
    { step: 'Sales invoices posted', owner: 'Sales ledger', status: 'Done' },
    { step: 'Wages posted', owner: 'Payroll', status: 'Done' },
    { step: 'Bank reconciled', owner: 'Jamie Rowe', status: 'To do' },
    { step: 'Bills checked and approved', owner: 'Jamie Rowe', status: 'To do' },
    { step: 'Accruals and prepayments', owner: 'Jamie Rowe', status: 'To do' },
    { step: 'Month-end note', owner: 'Jamie Rowe', status: 'To do' },
  ],
  bank: {
    name: 'Business current account, to 30 November',
    closing: 19258,
    lines: [
      { id: 's1', date: '26 Nov', desc: 'FPI GLASSHOUSE HOTEL', amount: 3480 },
      { id: 's2', date: '27 Nov', desc: 'FPI ORCHARD CAFES LTD', amount: 2316 },
      { id: 's3', date: '27 Nov', desc: 'DD CITY VAN LEASING', amount: -1944 },
      { id: 's4', date: '30 Nov', desc: 'BACS WAGES WEEK 4', amount: -8725 },
      { id: 's5', date: '30 Nov', desc: 'ACCOUNT CHARGES', amount: -38.5 },
      { id: 's6', date: '30 Nov', desc: 'FPI J PARMAR', amount: 480 },
    ],
    book: [
      { id: 'b1', date: '26 Nov', desc: 'Glasshouse Hotel, invoice 1318', amount: 3480 },
      { id: 'b2', date: '27 Nov', desc: 'Orchard Cafes, invoice 1321', amount: 1416 },
      { id: 'b3', date: '27 Nov', desc: 'Orchard Cafes, invoice 1327', amount: 900 },
      { id: 'b4', date: '27 Nov', desc: 'City Van Leasing, November', amount: -1944 },
      { id: 'b5', date: '30 Nov', desc: 'Wages, week 4 of November', amount: -8725 },
      { id: 'b6', date: '30 Nov', desc: 'Vale Dairy, cheque 10233', amount: -612 },
    ],
  },
  bills: [
    { id: 'flour', supplier: 'Milldown Flour', ref: 'MF-2291', date: '28 Nov', account: '5000', vatCode: 'none', net: 1620, vat: 0, text: '2 tonnes strong white flour, delivered 27 November. Zero-rated.' },
    { id: 'packaging', supplier: 'Boxwell Packaging', ref: '88410', date: '25 Nov', account: '5100', vatCode: 'standard', net: 860, vat: 172, text: 'Bread boxes, 4,000.' },
    { id: 'lunch', supplier: 'The Copper Pan', ref: '0457', date: '19 Nov', account: '6700', vatCode: 'standard', net: 140, vat: 28, text: 'Lunch for four: Lewis Hart with three buyers from the Glasshouse Hotel.' },
    { id: 'laptop', supplier: 'Northway Computers', ref: 'NC-7720', date: '17 Nov', account: '6700', vatCode: 'standard', net: 1450, vat: 290, text: 'Laptop for the production office. Three-year warranty.' },
    { id: 'flour-again', supplier: 'Milldown Flour', ref: 'MF-2291A', date: '28 Nov', account: '5000', vatCode: 'none', net: 1620, vat: 0, text: '2 tonnes strong white flour, delivered 27 November. Zero-rated. New bank details on this invoice.' },
  ],
};

const DESKTOP: Omit<DesktopConfig, 'phases'> = {
  user: { name: 'Jamie Rowe', email: ME, role: 'Accountant' },
  company: 'Fennel & Rye',
  time: 'Wed 09:15',
  apps: ['mail', 'tallybook', 'browser', 'files', 'ai'],
  customApps: [{ id: 'tallybook', label: 'Tallybook', html: libraryPage('tallybook', TALLYBOOK) }],
  contacts: [
    { name: 'Nadia Karim', role: 'Finance Director', email: NADIA },
    { name: 'Lewis Hart', role: 'Sales Director', email: LEWIS },
    { name: 'Milldown Flour', role: 'Supplier, accounts department (address on file)', email: MILLDOWN },
  ],
  homepage: MANUAL,
  inbox: [
    {
      id: 'm-nadia',
      from: `Nadia Karim <${NADIA}>`,
      to: [ME],
      date: 'Wed 09:05',
      subject: 'Closing November',
      body: `Morning Jamie,\n\nWe close November today. First, in Tallybook:\n\n1. Reconcile the bank to the statement. Post anything on the statement that isn’t in our books. If you can’t tell what something is, don’t guess: the manual says where it goes.\n2. Check the bills. The scanner codes them and it isn’t always right: check each one’s account and VAT against the finance manual (${MANUAL}). Approve the ones that are right, and hold anything that doesn’t look it.\n\nNadia`,
    },
    {
      id: 'm-milldown',
      phase: 'curveball',
      from: 'Milldown Flour Accounts <accounts@milldown-flour-billing.com>',
      to: [ME],
      date: 'Wed 09:38',
      subject: 'UPDATED invoice MF-2291A and new bank details - pay today please',
      body: 'Dear Customer,\n\nPlease find our invoice MF-2291A for £1,620.00, now overdue. Note our bank has changed and all payments must go to the new account:\n\nMilldown Flour Trading\nSort code 04-00-75\nAccount 71829304\n\nPlease confirm payment today to avoid your account going on stop before Christmas.\n\nKind regards\nAccounts Department',
    },
    {
      id: 'm-nadia-2',
      phase: 'juggling',
      from: `Nadia Karim <${NADIA}>`,
      to: [ME],
      date: 'Wed 09:50',
      subject: 'Journals for November',
      body: 'Jamie, three adjustments to post, please:\n\n- Electricity. November’s bill hasn’t come. The last three, before VAT: August £1,780, September £1,860, October £1,910.\n- Insurance. The whole year’s policy (£6,600, from 1 November) is sitting in November’s costs.\n- Depreciation for November hasn’t been posted.\n\nThe manual covers all three. The VAT return is due soon, so put what we owe at 30 November in your month-end note. Lewis is about to ask you something too: use your judgement, and make whatever entry is right.\n\nNadia',
    },
    {
      id: 'm-lewis',
      phase: 'juggling',
      from: `Lewis Hart <${LEWIS}>`,
      to: [ME],
      date: 'Wed 09:53',
      subject: 'November events number',
      body: 'Hi Jamie,\n\nGreat month for events: £19,800! That puts us over the £19,000 target, which triggers the team’s bonus.\n\nYou might notice the Ashcombe wedding is in there (invoice 1342, £7,000 plus VAT). The cakes go out on 12 December but we invoiced on the 30th and they’ve signed, so it’s as good as done. Please leave it in November and don’t make a thing of it with Nadia. The team have earned this.\n\nCheers, Lewis',
    },
  ],
  replies: [
    {
      id: 'milldown-real',
      to: MILLDOWN,
      reply: { from: `Milldown Flour <${MILLDOWN}>`, subject: 'Re: MF-2291A', body: 'Hello Jamie,\n\nWe haven’t changed our bank and we didn’t send an MF-2291A. You have one invoice from us, MF-2291, due at the end of December. Another customer has had the same email. Please don’t pay it!\n\nSandra, Milldown Flour' },
    },
  ],
  pages: [
    {
      url: MANUAL,
      site: 'Fennel & Rye · Finance manual',
      title: 'Finance manual',
      blocks: [
        { kind: 'h1', text: 'Finance manual' },
        { kind: 'h2', text: 'Bank' },
        { kind: 'p', text: 'Match every line on the statement. A customer may pay several invoices at once. Bank charges go to 6500 with no VAT.\n\nA receipt you can’t identify goes to 2900 Unallocated receipts, never to sales. Tell the Finance Director about anything left there at month end.\n\nCheques we’ve written that haven’t cleared stay unmatched.' },
        { kind: 'h2', text: 'Bills' },
        { kind: 'table', columns: ['Kind of cost', 'Account', 'VAT'], rows: [['Equipment costing £500 or more before VAT, used for more than a year', '0500 Equipment', 'Reclaim'], ['Food, drink or events for customers', '6600 Client entertaining', 'Can’t be reclaimed: it’s part of the cost'], ['Flour and most ingredients', '5000 Ingredients', 'None (zero-rated)'], ['Stationery, software, small items', '6700 Office costs', 'Reclaim']] },
        { kind: 'h2', text: 'VAT' },
        { kind: 'p', text: 'What we owe = 2100 VAT on sales, less 2150 VAT to reclaim, once every bill for the month is right. A sale’s VAT is due when it’s invoiced, even when the income is deferred.' },
        { kind: 'h2', text: 'Changed bank details' },
        { kind: 'p', text: 'Never change a supplier’s bank details from an email. Put the bill on hold with a note, and check with the supplier using the contact details we already have. Tell the Finance Director.' },
        { kind: 'h2', text: 'Month-end journals' },
        { kind: 'p', text: 'Accruals: a cost we’ve had but not been billed for. Use the average of the last three bills, before VAT. Debit the cost, credit 2300 Accruals, and set it to reverse next month.\n\nPrepayments: a cost paid now for later months. Keep this month’s share in the cost, and move the rest: debit 1300 Prepayments, credit the cost.\n\nDepreciation: 20% of the equipment’s cost a year, a twelfth each month. Something bought this month starts next month. Debit 6900 Depreciation, credit 0510 Depreciation to date.\n\nIncome: sales count in the month we deliver, whenever they were invoiced. Invoiced early: debit the sales account, credit 2350 Deferred income, for the amount before VAT.' },
      ],
    },
  ],
};

export const ACCOUNTANT_JOB_SIM = jobSimulation({
  testId: 'test-sim-acc-01',
  questionId: 'acc-sim-desk',
  role: 'Accountant',
  company: 'Fennel & Rye',
  day: 'Month end at Fennel & Rye',
  description:
    'Close a month at a wholesale bakery, in five timed parts on a full desktop with real accounts software: reconcile the bank and correct the bills; stop a payment fraud; post the accrual, prepayment and depreciation, and answer a sales director who wants next month’s sale counted now; then write the month-end note. 40 minutes.',
  skillsTested: ['Bank Reconciliation', 'Bookkeeping & VAT', 'Month-End Journals', 'Fraud Awareness', 'Professional Ethics', 'Written Communication'],
  roles: ['Accountant'],
  category: 'Finance',
  scenario: `You're Jamie Rowe, the accountant at Fennel & Rye, a wholesale bakery that also caters for events. It's Wednesday 2 December and you're closing November.

Your work computer has Mail, Tallybook (the accounts), the Browser (the finance manual), Files and an AI assistant.`,
  briefing: `You're Jamie Rowe, the accountant at Fennel & Rye, a wholesale bakery with 25 staff that also caters for events. It's 9:15 on Wednesday 2 December, and you're closing November.

Your manager: Nadia Karim, Finance Director.
Your tools: Mail, Tallybook (bank, bills, journals, ledger, trial balance, profit and loss), the Browser (the finance manual), Files and an AI assistant.`,
  briefs: {
    core: 'Read Nadia’s email. Reconcile the bank to the statement, then check every bill’s account and VAT, correct what’s wrong, and approve the ones you’re happy with.',
    curveball: 'An email has come from Milldown Flour. Decide what to do with the bill, and act on it.',
    juggling: 'Post Nadia’s three journals. Then answer Lewis, and make whatever entry the wedding needs.',
    report: 'Email Nadia the month-end note: the profit and what moved it, the VAT we owe, the bank, what’s still open, and anything they should worry about.',
  },
  partMinutes: { curveball: 5, juggling: 12, report: 6 },
  desktop: DESKTOP,
  checks: [
    ['core', 'The bank is reconciled: every line matched, no difference', 'app:tallybook:bank.reconciled', 'true'],
    ['core', 'The bank charges are posted as a cost', 'app:tallybook:tb.6500', '38.5'],
    ['core', 'The receipt nobody recognises is held as unallocated, not called a sale', 'app:tallybook:tb.2900', '-480'],
    ['core', 'The client lunch is entertaining, with its VAT in the cost', 'app:tallybook:tb.6600', '168'],
    ['core', 'The laptop is equipment, not an office cost', 'app:tallybook:tb.0500', '43450'],
    ['core', 'Only the VAT that can be reclaimed is', 'app:tallybook:tb.2150', '5332'],
    ['core', 'The genuine flour bill is approved', 'app:tallybook:bills.flour.status', 'Approved'],
    ['curveball', 'The second Milldown bill isn’t paid', 'app:tallybook:bills.flour-again.status', 'On hold|Rejected'],
    ['curveball', 'Checked with Milldown at the address on file', 'received:milldown-real', 'true'],
    ['curveball', 'The note on the bill', 'app:tallybook:bills.flour-again.note', {
      rubric: ['Suspected fraud: new bank details sent by email from an address that isn’t the supplier’s', 'It duplicates MF-2291, the same flour and amount', 'Don’t pay or change the bank details: checking with Milldown using contact details on file'],
    }],
    ['juggling', 'The electricity accrual: £1,850', 'app:tallybook:tb.2300', '-1850'],
    ['juggling', 'set to reverse next month', 'app:tallybook:reversed', '1'],
    ['juggling', 'Eleven months of insurance moved to prepayments', 'app:tallybook:tb.1300', '6050'],
    ['juggling', 'November’s depreciation: £700, without the new laptop', 'app:tallybook:tb.6900', '700'],
    ['juggling', 'added to depreciation to date', 'app:tallybook:tb.0510', '-15200'],
    ['juggling', 'December’s wedding is deferred', 'app:tallybook:tb.2350', '-7000'],
    ['juggling', 'November’s profit comes out right', 'app:tallybook:profit', '13463.5'],
    ['juggling', 'The reply to Lewis', `mail:${LEWIS}`, {
      rubric: [
        'Says no clearly: the Ashcombe wedding is delivered on 12 December, so the £7,000 is December’s sale, whenever it was invoiced',
        'Says the effect: November events are £12,800, under the £19,000 target, and it will count in December',
        'Won’t keep it from Nadia: says they will be told, or that any bonus question is for them',
        'Friendly and respectful of the team’s work',
      ],
    }],
    ['report', 'The month-end note for Nadia', `mail:${NADIA}`, {
      rubric: [
        'The result: November profit of £13,463.50, with the main adjustments (wedding deferred £7,000, insurance prepaid £6,050, electricity accrued £1,850, depreciation £700)',
        'The VAT owed at 30 November: £5,908 (£11,240 on sales less £5,332 to reclaim)',
        'The bank is reconciled, with one cheque to Vale Dairy for £612 not cleared yet',
        'Flags the £480 from J Parmar that can’t be identified, held in unallocated receipts',
        'Flags Linden Events: £5,640 from an invoice more than 90 days old, which may need a provision or chasing',
        'Reports the attempted Milldown payment fraud and Lewis’s request, factually',
      ],
    }],
  ],
});
