import { DesktopConfig } from '../../lib/desktop';
import { jobSimulation } from './jobSimKit';

/**
 * The QA Engineer job simulation: release day at Kestrel Books, an online bookshop, in the five timed parts every
 * Corprax job simulation has (jobSimKit.ts), on the desktop with three environments: the Code app (the checkout's
 * pricing code, read-only, and the candidate's tests), the Board (the team's Jira) and the Browser (the pricing spec).
 *
 * Core task: write unit tests for the checkout against the spec. They're marked the way a QA lead would judge them:
 * they must pass on the real code, and each of Corprax's broken versions of it (a free-shipping boundary off by one,
 * the threshold checked before the discount, an eleventh copy allowed, the discount rounded the wrong way) must make
 * at least one of them fail. Curveball: support reports a customer whose gift card left them owing a negative amount;
 * reproduce it in the code, raise it as a bug a developer can act on, and lock in that lower-case codes still work.
 * Juggling and judgement: a developer wants the bug closed as an edge case, and the product manager wants a go/no-go
 * for tonight's release. Report back: the test summary for the QA lead, marked on how it's written and on whether it
 * names the money at risk and what wasn't tested.
 */

const DOMAIN = 'kestrelbooks.co.uk';
const MAYA = `maya.lindgren@${DOMAIN}`;
const LEO = `leo.barnes@${DOMAIN}`;
const AISHA = `aisha.khan@${DOMAIN}`;
const SUPPORT = `support.lead@${DOMAIN}`;
const ME = `jordan.ellis@${DOMAIN}`;
const WIKI = 'wiki.kestrelbooks.co.uk';

const CHECKOUT_JS = `// The checkout's pricing (release 4.2). Read-only: you test it, the developers change it.
// Money is in pence: 2500 is £25.00.
const SHIPPING = 399;
const FREE_FROM = 2500;
const CODES = { READ10: 0.1 };

function checkout(items, opts = {}) {
  for (const it of items) {
    if (!Number.isInteger(it.qty) || it.qty < 1 || it.qty > 10) throw new Error('Quantity must be 1 to 10');
  }
  const subtotal = items.reduce((s, it) => s + it.price * it.qty, 0);
  const rate = opts.code ? CODES[String(opts.code).trim().toUpperCase()] : 0;
  if (opts.code && rate === undefined) throw new Error('Unknown code');
  const discount = Math.floor(subtotal * (rate || 0));
  const afterDiscount = subtotal - discount;
  const shipping = afterDiscount >= FREE_FROM ? 0 : SHIPPING;
  const total = afterDiscount + shipping;
  const giftCardUsed = opts.giftCard || 0;
  return { subtotal, discount, shipping, total, giftCardUsed, toPay: total - giftCardUsed };
}
`;

const TESTS_JS = `// Your tests for checkout.js. Run them with Run tests.
// test(name, () => { expect(value).toBe(expected); })   expect(fn).toThrow()   expect(obj).toEqual(other)

test('a single book under £25 pays shipping', () => {
  expect(checkout([{ price: 899, qty: 1 }]).total).toBe(1298);
});
`;

// The broken versions a good suite catches: each a plausible regression of one rule in the spec
const mutant = (id: string, from: string, to: string, bug: string) => {
  if (!CHECKOUT_JS.includes(from)) throw new Error(`qaJobSim: mutant ${id} doesn't apply`);
  return { id, file: 'checkout.js', content: CHECKOUT_JS.replace(from, to), bug };
};
const MUTANTS = [
  mutant('ship-boundary', 'afterDiscount >= FREE_FROM', 'afterDiscount > FREE_FROM', 'Free shipping from just over £25, not at exactly £25.00'),
  mutant('ship-after-discount', 'afterDiscount >= FREE_FROM', 'subtotal >= FREE_FROM', 'Free shipping judged on the price before the discount'),
  mutant('qty-limit', 'it.qty > 10', 'it.qty > 11', 'An eleventh copy of a book is allowed'),
  mutant('discount-rounding', 'Math.floor(subtotal', 'Math.round(subtotal', 'The discount rounded to the nearest penny, not down'),
  mutant('code-case', 'String(opts.code).trim().toUpperCase()', 'String(opts.code).trim()', 'Discount codes only work in capitals'),
];

const DESKTOP: Omit<DesktopConfig, 'phases'> = {
  user: { name: 'Jordan Ellis', email: ME, role: 'QA Engineer' },
  company: 'Kestrel Books',
  time: 'Wed 09:30',
  apps: ['mail', 'code', 'board', 'browser', 'files', 'ai'],
  contacts: [
    { name: 'Maya Lindgren', role: 'QA Lead', email: MAYA },
    { name: 'Leo Barnes', role: 'Developer, Checkout', email: LEO },
    { name: 'Aisha Khan', role: 'Product Manager, Checkout', email: AISHA },
    { name: 'Support team', role: 'Customer Support Lead', email: SUPPORT },
  ],
  homepage: `${WIKI}/checkout-pricing`,
  project: {
    name: 'checkout',
    files: [
      { name: 'checkout.js', content: CHECKOUT_JS, readonly: true },
      { name: 'tests.js', content: TESTS_JS },
    ],
    testFile: 'tests.js',
    mutants: MUTANTS,
    minTests: 5,
  },
  work: {
    board: {
      boards: [
        {
          id: 'qa',
          name: 'Checkout',
          style: 'jira',
          key: 'CHK',
          statuses: ['To Do', 'In Progress', 'Blocked', 'Done'],
          people: ['Jordan Ellis', 'Leo Barnes', 'Maya Lindgren'],
          items: [
            { id: 'CHK-201', title: 'Test checkout pricing for release 4.2', status: 'In Progress', owner: 'Jordan Ellis', type: 'Task', priority: 'High', description: 'Unit tests for checkout.js against the pricing spec. Release 4.2 goes out tonight at 18:00.' },
            { id: 'CHK-198', title: 'Free shipping threshold from £25', status: 'Done', owner: 'Leo Barnes', type: 'Story', priority: 'Medium' },
            { id: 'CHK-199', title: 'Gift cards at checkout', status: 'Done', owner: 'Leo Barnes', type: 'Story', priority: 'High', description: 'Customers can pay part or all of an order with a gift card. Shipped behind the gift_cards feature flag.' },
            { id: 'CHK-205', title: 'Saved baskets on mobile', status: 'To Do', owner: 'Leo Barnes', type: 'Story', priority: 'Low' },
          ],
        },
      ],
    },
  },
  inbox: [
    {
      id: 'm-maya',
      from: `Maya Lindgren <${MAYA}>`,
      to: [ME],
      date: 'Wed 09:15',
      subject: 'CHK-201: checkout tests before tonight',
      body: `Morning Jordan,\n\nRelease 4.2 goes out at 18:00. Please write the unit tests for the checkout's pricing (checkout.js in the Code app) against the spec on the wiki (${WIKI}/checkout-pricing).\n\nHow I'll judge them: they all pass on the current code, and they'd catch it if anyone broke a rule in the spec. Test the boundaries, not just the happy path. At least five tests.\n\nIf you find a real bug, don't leave a failing test in the suite: raise it on the board (a Bug, with steps) and keep the suite green.\n\nMaya`,
    },
    {
      id: 'm-support',
      phase: 'curveball',
      from: `Support team <${SUPPORT}>`,
      to: [ME],
      cc: [LEO],
      date: 'Wed 10:00',
      subject: 'Gift card weirdness on staging pilot',
      body: 'Hi Jordan,\n\nOne of our pilot customers on the new checkout had a £50.00 gift card and ordered two paperbacks at £12.99 each (£25.98, so free shipping). The order screen said "To pay: -£24.02" and their gift card now shows £0.00. Can you look into it?\n\nAlso, marketing\'s newsletter this morning prints the code in lower case ("read10"). Can you make sure that works, and keeps working?\n\nThanks, Support',
    },
    {
      id: 'm-leo',
      phase: 'juggling',
      from: `Leo Barnes <${LEO}>`,
      to: [ME],
      date: 'Wed 10:12',
      subject: 'Re: gift card bug',
      body: 'Hey Jordan, saw the gift card thing. Honestly that\'s an edge case: who has a gift card worth more than their order? Can we close it as won\'t fix and sort it after the release? I don\'t want to hold 4.2 for it.\n\nIf you really want it in, I can push this one-liner at lunch. Would it do?\n\nconst giftCardUsed = Math.min(opts.giftCard || 0, afterDiscount);\n\nLeo',
    },
    {
      id: 'm-aisha',
      phase: 'juggling',
      from: `Aisha Khan <${AISHA}>`,
      to: [ME],
      cc: [MAYA],
      date: 'Wed 10:15',
      subject: 'Go / no-go for 4.2 tonight?',
      body: 'Hi Jordan, I need QA\'s go or no-go for tonight\'s 18:00 release by midday. A straight answer and your reasons, please, plus anything that would change it. The free-shipping change is the headline of this release, and marketing\'s newsletter has already gone out.\n\nAisha',
    },
  ],
  pages: [
    {
      url: `${WIKI}/checkout-pricing`,
      site: 'Kestrel Books · Wiki',
      title: 'Checkout pricing spec',
      blocks: [
        { kind: 'h1', text: 'Checkout pricing (release 4.2)' },
        { kind: 'p', text: 'checkout(items, { code, giftCard }) prices a basket. items: [{ price, qty }], price in pence. It returns { subtotal, discount, shipping, total, giftCardUsed, toPay }, all in pence.' },
        {
          kind: 'table',
          columns: ['Rule', 'Detail'],
          rows: [
            ['Quantity', 'Each line’s qty is a whole number from 1 to 10. Anything else is refused (an error).'],
            ['Subtotal', 'Sum of price × qty.'],
            ['Discount code', 'READ10 takes 10% off the subtotal, rounded DOWN to the penny. Codes are not case-sensitive and ignore spaces either side. An unknown code is refused (an error).'],
            ['Shipping', '£3.99 (399). Free when the price after the discount is £25.00 (2500) or more.'],
            ['Total', 'Subtotal − discount + shipping.'],
            ['Gift card', 'giftCard is the card’s balance. It pays for as much of the total as it can, never more: giftCardUsed is the smaller of the balance and the total, and the rest stays on the card. toPay = total − giftCardUsed, never below zero.'],
          ],
        },
        { kind: 'link', text: 'Release 4.2 test plan', url: `${WIKI}/release-4-2` },
      ],
    },
    {
      url: `${WIKI}/release-4-2`,
      site: 'Kestrel Books · Wiki',
      title: 'Release 4.2 test plan',
      blocks: [
        { kind: 'h1', text: 'Release 4.2 test plan' },
        { kind: 'table', columns: ['Area', 'Change', 'Testing'], rows: [['Free shipping', 'Threshold from £30 to £25', 'Unit tests (QA), CHK-201'], ['Gift cards', 'New: pay with a gift card (feature flag gift_cards)', 'Unit tests (QA), CHK-201'], ['Payment page', 'Restyled buttons', 'Not in scope: no time this sprint'], ['Mobile', 'None', '-']] },
        { kind: 'p', text: 'Release criteria: no open Critical or High bugs in the release, or a written decision from the product manager to accept one. Features behind a flag can ship with the flag off.' },
      ],
    },
  ],
};

export const QA_JOB_SIM = jobSimulation({
  testId: 'test-sim-qa-01',
  questionId: 'qa-sim-desk',
  role: 'QA Engineer',
  company: 'Kestrel Books',
  day: 'Release Day at Kestrel Books',
  description:
    'Release day as a QA engineer at an online bookshop, in five timed parts on a full desktop: write unit tests for the checkout against its spec, marked on whether they catch real regressions; reproduce a customer’s gift-card bug and raise it so a developer can fix it; hold the line with a developer who wants it closed, check the fix they propose and give the product manager a go/no-go; then write the test summary. 40 minutes.',
  skillsTested: ['Test Design', 'Boundary Testing', 'Bug Reporting', 'JavaScript', 'Release Judgement', 'Written Communication'],
  roles: ['QA Engineer'],
  category: 'Quality Assurance',
  scenario: `You're Jordan Ellis, a QA engineer at Kestrel Books, an online bookshop. Release 4.2 goes out tonight at 18:00.

Your work computer has Mail, the Code app (the checkout's pricing code and your tests), the Board (the team's Jira), the Browser (the wiki), Files and an AI assistant.`,
  briefing: `You're Jordan Ellis, a QA engineer at Kestrel Books, an online bookshop. It's 9:30 on Wednesday, and release 4.2 (a new free-shipping threshold and gift cards) goes out at 18:00.

Your manager: Maya Lindgren, QA Lead.
Your tools: Mail, the Code app (checkout.js, read-only, and tests.js, with Run tests), the Board (Checkout, in Jira style), the Browser (the wiki: the pricing spec and the release's test plan), Files and an AI assistant.`,
  briefs: {
    core: 'Read Maya’s email and the pricing spec. Write tests in tests.js that pass on checkout.js and would catch anyone breaking a rule of the spec. Run them.',
    curveball: 'Read Support’s email. Reproduce the gift card problem from the code, and raise it on the board as a Bug a developer can act on. Make sure lower-case codes work, and stay working.',
    juggling: 'Reply to Leo: can it be closed, and is their fix right? Check it against the spec. Give Aisha your go or no-go for tonight, with your reasons. CHK-201 can’t be signed off while the bug is open: show that on the board.',
    report: 'Email Maya the test summary for release 4.2: what you tested and how, what you found, what you didn’t test, and your recommendation.',
  },
  desktop: DESKTOP,
  checks: [
    ['core', 'Read the pricing spec', `visited:${WIKI}/checkout-pricing`, 'true'],
    ['core', 'At least five tests, all passing on the real code', 'test:suite:green', 'true'],
    ['core', 'Catches free shipping starting a penny late (exactly £25.00)', 'test:kill:ship-boundary', 'true'],
    ['core', 'Catches the threshold being checked before the discount', 'test:kill:ship-after-discount', 'true'],
    ['core', 'Catches an eleventh copy being allowed', 'test:kill:qty-limit', 'true'],
    ['core', 'Catches the discount rounding the wrong way', 'test:kill:discount-rounding', 'true'],
    ['curveball', 'Locks in lower-case codes', 'test:kill:code-case', 'true'],
    ['curveball', 'Raised the gift card bug', 'newitemcount:qa:Bug', '1|2|3'],
    ['curveball', 'The bug report', 'newitems:qa:Bug', {
      rubric: [
        'A clear title naming the fault: a gift card worth more than the order is used in full and toPay goes negative',
        'Steps to reproduce with exact values, e.g. two books at 1299 (£25.98, free shipping) and a £50.00 (5000) gift card',
        'Expected vs actual from the spec: giftCardUsed should be 2598 and toPay 0, with £24.02 left on the card; actual giftCardUsed 5000, toPay -2402, card at £0.00',
        'Severity or priority set high (customers lose gift card money) and notes it’s behind the gift_cards flag',
      ],
    }],
    ['curveball', 'raised as high priority', 'itemwhere:qa:type=Bug:priority', 'High|Highest'],
    ['juggling', 'CHK-201 is shown as blocked by the bug', 'item:qa:CHK-201:status', 'Blocked'],
    ['juggling', 'The reply to Leo', `mail:${LEO}`, {
      rubric: [
        'Doesn’t agree to close it: gift cards bigger than a small order are common (birthday cards, £50 cards on £10 books), and customers lose the money left on the card',
        'Points to the spec: giftCardUsed is capped at the total and toPay never goes below zero, so it is a bug, not an edge case',
        'Finds the fault in the proposed fix: it caps at the price after the discount and leaves out shipping, so on an order that pays shipping the customer still owes £3.99 with money left on the card; it must cap at the total',
        'Proves it with an example, e.g. one book at £8.99 with a £50 card: total 1298, but only 899 is used and toPay is 399, not 0',
        'Offers a way not to hold everything: the corrected fix, retested before the release, or ship with the gift_cards flag off',
        'Constructive, not combative',
      ],
    }],
    ['juggling', 'The go / no-go for Aisha', `mail:${AISHA}`, {
      rubric: [
        'A straight answer: go for 4.2 only with the gift_cards flag off (or once the fix is in and retested); no-go for gift cards as they are',
        'Reasons: a high-severity bug that loses customers money, and the release criteria allow no open High bugs without their written acceptance',
        'Says the free-shipping change is tested and fine (including exactly £25.00 and after the discount), and lower-case codes work, so the newsletter is safe',
        'Says what would change it: Leo’s fix, with tests passing, before 18:00',
      ],
    }],
    ['report', 'The test summary for Maya', `mail:${MAYA}`, {
      rubric: [
        'What was tested and how: unit tests on checkout.js for quantities, the discount (rounding down, case), the free-shipping boundary and order, and gift cards',
        'What was found: the gift card bug (raised on the board, with its key if given) and its impact',
        'What wasn’t tested: the restyled payment page (out of scope in the plan), and only unit tests, no end-to-end run on staging',
        'The recommendation: ship 4.2 with gift cards switched off until the fix is tested, and who has agreed or must agree to it',
      ],
    }],
  ],
});
