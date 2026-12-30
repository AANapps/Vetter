import { DesktopConfig } from '../../lib/desktop';
import { libraryPage } from '../../lib/libraryApps';
import { toCsv } from '../../lib/csv';
import { jobSimulation } from './jobSimKit';

/**
 * The Digital Marketing Specialist job simulation: a Tuesday in December at Wren & Moss, an online candle shop. Three
 * environments: Beacon (the ads account with web analytics and tracking tags), BI (the fortnight's dashboard) and
 * the Browser (the marketing playbook).
 *
 * Core: the search terms report (block the wasteful, keep the refill searches that just have no sale yet), a disapproved
 * ad with a health claim, moving budget by return within the playbook's limits, and the fortnight's figures. Curveball:
 * conversions fall to zero and the founder wants everything paused, but orders are fine: the tag broke. Juggling: the
 * last-order ad within the character limits, an influencer who doesn't want to say "ad", an email
 * test where the subject line with more opens sold less, and a list of emails with no
 * consent. Report back: the fortnightly report, which should say what the day planted: this week's results are understated
 * by the tracking fault, and the gifts page takes 7.9 seconds on a phone.
 */

const DOMAIN = 'wrenandmoss.co.uk';
const ME = `riley.shaw@${DOMAIN}`;
const TESS = `tess.bright@${DOMAIN}`;
const IMOGEN = `imogen.wren@${DOMAIN}`;
const FINN = `finn.doyle@${DOMAIN}`;
const JOEL = `joel.king@${DOMAIN}`;
const ANA = `ana.reid@${DOMAIN}`;
const POPPY = 'hello@poppyathome.co.uk';
const PLAYBOOK = 'playbook.wrenandmoss.local';
const DAYS = ['24 Nov', '25 Nov', '26 Nov', '27 Nov', '28 Nov', '29 Nov', '30 Nov', '1 Dec', '2 Dec', '3 Dec', '4 Dec', '5 Dec', '6 Dec', '7 Dec'];

const term = (id: string, text: string, campaign: string, clicks: number, cost: number, conv: number) => ({ id, term: text, campaign, clicks, cost, conv });

const BEACON = {
  product: 'Beacon',
  account: 'Wren & Moss',
  user: 'Riley Shaw',
  site: 'wrenandmoss.co.uk',
  range: '24 November to 7 December',
  campaigns: [
    { id: 'brand', name: 'Brand search', type: 'Search', status: 'Active', budget: 30, impr: 8900, clicks: 980, cost: 392, conv: 118, value: 4012 },
    { id: 'shopping', name: 'Shopping, all candles', type: 'Shopping', status: 'Active', budget: 60, limited: true, impr: 142000, clicks: 2410, cost: 838, conv: 126, value: 4410 },
    { id: 'gifts', name: 'Gift searches', type: 'Search', status: 'Active', budget: 50, impr: 31500, clicks: 1150, cost: 690, conv: 41, value: 1476 },
    { id: 'display', name: 'Display, home lovers', type: 'Display', status: 'Active', budget: 60, impr: 1120000, clicks: 3900, cost: 836, conv: 17, value: 561 },
  ],
  terms: [
    term('t01', 'candle gift set', 'gifts', 212, 131.4, 14),
    term('t02', 'luxury scented candle gift', 'gifts', 148, 96.2, 11),
    term('t03', 'christmas candle gift box', 'gifts', 131, 82.5, 9),
    term('t04', 'candle making kit', 'gifts', 74, 44.4, 0),
    term('t05', 'how to make candles at home', 'gifts', 66, 38.3, 0),
    term('t06', 'free candle samples', 'gifts', 38, 21.1, 0),
    term('t07', 'candle shop jobs', 'gifts', 29, 17.4, 0),
    term('t08', 'soy candle refill', 'gifts', 31, 19.8, 0),
    term('t09', 'candle present for mum', 'gifts', 44, 27.9, 4),
    term('t10', 'wren and moss', 'brand', 610, 231, 82),
    term('t11', 'wren moss candles', 'brand', 244, 98, 31),
    term('t12', 'candles near me', 'gifts', 9, 6.1, 0),
  ],
  ads: [
    { id: 'ad-gifts', campaign: 'gifts', status: 'Disapproved', reason: 'Disapproved yesterday: health claim. Ads can’t say a product treats or cures a condition.', headlines: ['Cures Anxiety & Stress', 'Hand-Poured Soy Candles', 'Free Delivery Over £30'], descriptions: ['Our lavender candle is proven to cure anxiety. Hand-poured in Devon.', 'Order today and relax tonight.'], url: 'wrenandmoss.co.uk/gifts' },
    { id: 'ad-brand', campaign: 'brand', status: 'Approved', headlines: ['Wren & Moss | Official Site', 'Hand-Poured in Devon'], descriptions: ['Soy candles, refills and gift sets. Free delivery over £30.'], url: 'wrenandmoss.co.uk' },
  ],
  pages: ['wrenandmoss.co.uk/gifts', 'wrenandmoss.co.uk/refills', 'wrenandmoss.co.uk/candles', 'wrenandmoss.co.uk'],
  analytics: {
    channels: [
      { name: 'Paid search and shopping', sessions: 4540, orders: 285, revenue: 9898 },
      { name: 'Display', sessions: 3900, orders: 17, revenue: 561 },
      { name: 'Organic search', sessions: 6120, orders: 214, revenue: 7390 },
      { name: 'Email', sessions: 2280, orders: 166, revenue: 6225 },
      { name: 'Social', sessions: 3010, orders: 48, revenue: 1570 },
    ],
    landing: [
      { page: '/candles', sessions: 2410, bounce: 38, orders: 126, load: 2.1 },
      { page: '/gifts', sessions: 1150, bounce: 71, orders: 41, load: 7.9 },
      { page: '/', sessions: 980, bounce: 29, orders: 118, load: 1.9 },
    ],
    days: DAYS,
    series: [
      { name: 'Conversions counted in Beacon', values: [24, 23, 26, 31, 27, 22, 23, 24, 25, 23, 26, 25, 3, 0] },
      { name: 'Orders in the shop', values: [52, 50, 56, 66, 58, 49, 51, 52, 54, 51, 57, 56, 55, 58] },
      { name: 'Ad clicks', values: [590, 602, 611, 655, 640, 580, 588, 594, 601, 597, 612, 606, 585, 579] },
    ],
  },
  tags: [
    { name: 'Page view', status: 'Working', fires: 'Every page', last: 'A minute ago', detail: 'No problems' },
    { name: 'Purchase (counts conversions)', status: 'Not firing', fires: '/order-confirmed', last: 'Sun 6 Dec, 08:42', detail: 'Not seen since site release 2.31 (Sun 09:00). That release moved the confirmation page from /order-confirmed to /thank-you.' },
    { name: 'Add to basket', status: 'Working', fires: 'Basket button', last: '2 minutes ago', detail: 'No problems' },
  ],
  history: [
    { what: 'Budgets unchanged since', by: 'Tess Bright', when: '16 Nov' },
    { what: 'Refills page added to the site', by: 'Finn Doyle', when: '4 Dec' },
  ],
};

// The dashboard's data: each campaign by week, with the fortnight before still in the file
const RESULTS_FILE = 'campaign_results.csv';
const [NOW, BEFORE] = ['24 Nov to 7 Dec', '10 Nov to 23 Nov'];
const EARLIER: Record<string, [number, number, number]> = { brand: [371, 109, 3706], shopping: [829, 119, 4165], gifts: [655, 44, 1584], display: [840, 15, 495] };
const RESULTS_CSV = toCsv([
  ['Period', 'Week', 'Campaign', 'Cost', 'Conversions', 'Revenue'],
  ...[BEFORE, NOW].flatMap((period) =>
    [1, 2].flatMap((week) =>
      BEACON.campaigns.map((c) => {
        const totals = period === NOW ? [c.cost, c.conv, c.value] : EARLIER[c.id];
        return [period, `Week ${week}`, c.name, ...totals.map((n) => (week === 1 ? Math.round(n * 0.54) : n - Math.round(n * 0.54)))];
      })
    )
  ),
]);

const DESKTOP: Omit<DesktopConfig, 'phases'> = {
  user: { name: 'Riley Shaw', email: ME, role: 'Digital Marketing Specialist' },
  company: 'Wren & Moss',
  time: 'Tue 09:10',
  apps: ['mail', 'beacon', 'bi', 'browser', 'files', 'ai'],
  files: [{ name: RESULTS_FILE, content: RESULTS_CSV }],
  work: { bi: { name: 'Wren & Moss marketing' } },
  customApps: [{ id: 'beacon', label: 'Beacon Ads', html: libraryPage('beacon', BEACON) }],
  contacts: [
    { name: 'Tess Bright', role: 'Head of Marketing', email: TESS },
    { name: 'Imogen Wren', role: 'Founder', email: IMOGEN },
    { name: 'Finn Doyle', role: 'Web Developer', email: FINN, helpsWith: 'the website and its tracking' },
    { name: 'Ana Reid', role: 'Email Marketing Executive', email: ANA },
    { name: 'Joel King', role: 'Sales Manager', email: JOEL },
    { name: 'Poppy at Home', role: 'Influencer, 42,000 followers', email: POPPY },
  ],
  homepage: PLAYBOOK,
  inbox: [
    {
      id: 'm-tess',
      from: `Tess Bright <${TESS}>`,
      to: [ME],
      date: 'Tue 09:00',
      subject: 'Ads this morning',
      body: `Morning Riley,\n\nCan you do the fortnightly tidy-up of the ads account? The rules are in the playbook (${PLAYBOOK}).\n\n1. Search terms: block the ones wasting money, and only those.\n2. The gifts ad was disapproved. Fix the wording and send it back for review.\n3. Budgets: we spend £200 a day in total and that can’t change, but move money to where it earns most.\n4. Build the fortnight’s dashboard in BI from ${RESULTS_FILE}, with three visuals titled exactly: Cost and Conversions (cards), and Revenue by campaign (bars, largest first). 24 November to 7 December only: the file still has the fortnight before in it.\n\nTess`,
    },
    {
      id: 'm-imogen',
      phase: 'curveball',
      from: `Imogen Wren <${IMOGEN}>`,
      to: [ME],
      cc: [TESS],
      date: 'Tue 09:44',
      subject: 'ZERO sales from ads yesterday??',
      body: 'Riley, I’ve just looked at Beacon and we had NO conversions yesterday and 3 on Sunday. We’re spending £200 a day on nothing, in December! Please pause every campaign now until we know what’s wrong. What’s going on?\n\nImogen',
    },
    {
      id: 'm-tess-2',
      phase: 'juggling',
      from: `Tess Bright <${TESS}>`,
      to: [ME],
      date: 'Tue 09:58',
      subject: 'Last-order ad',
      body: 'Riley, please write the last-order ad for the Gift searches campaign and send it for review. The facts, all of which people need:\n\n- Order by 2pm on Friday 18 December for delivery before Christmas\n- Gift sets from £24\n- Free delivery over £30\n\nLanding page: /gifts. No made-up claims, please, one disapproval a week is plenty.\n\nTess',
    },
    {
      id: 'm-ana',
      phase: 'juggling',
      from: `Ana Reid <${ANA}>`,
      to: [ME],
      date: 'Tue 09:59',
      subject: 'Which subject line won?',
      body: `Hi Riley, the test for the Christmas email has finished: the same email with two subject lines, 2,500 subscribers each. The results are at ${PLAYBOOK}/email-test. A got far more opens, so shall I send A to the other 14,000 this afternoon? Let me know which, and why.\n\nAna`,
    },
    {
      id: 'm-poppy',
      phase: 'juggling',
      from: `Poppy at Home <${POPPY}>`,
      to: [ME],
      date: 'Tue 10:00',
      subject: 'Our collab!',
      body: 'Hiya Riley!\n\nSo excited to post about the candles on Thursday, the £350 has landed, thank you!! Quick one: I’d rather not put “ad” on it as my followers engage way less with those. I’ll just say I found you guys and I’m obsessed. OK?\n\nPoppy x',
    },
    {
      id: 'm-joel',
      phase: 'juggling',
      from: `Joel King <${JOEL}>`,
      to: [ME],
      date: 'Tue 10:02',
      subject: '4,100 emails for your Christmas mailing',
      body: 'Riley, I’ve got 4,100 shoppers’ email addresses from the Exeter Christmas Fair (the organiser gave the visitor list to every stallholder). Can you send them the Christmas offer today? Easy money. I need a yes by lunch.\n\nJoel',
    },
  ],
  replies: [
    {
      id: 'finn-fix',
      to: FINN,
      mustMention: [['tag', 'tracking', 'conversion', 'purchase'], ['thank-you', 'order-confirmed', 'confirmation', '2.31']],
      reply: { from: `Finn Doyle <${FINN}>`, subject: 'Re: purchase tag', body: 'Ah, that’s us. 2.31 renamed the confirmation page and nobody told the tag. I’ll point it at /thank-you and it’ll be live by 11:30. Orders since Sunday 09:00 won’t be counted after the fact, though I can export them for you: about 105 in the shop.\n\nFinn' },
      otherwise: { from: `Finn Doyle <${FINN}>`, subject: 'Re: your email', body: 'Can you tell me which tag or page, and since when? Finn' },
    },
  ],
  pages: [
    {
      url: `${PLAYBOOK}/email-test`,
      site: 'Wren & Moss · Marketing playbook',
      title: 'Email test: Christmas gift sets',
      blocks: [
        { kind: 'h1', text: 'Email test: Christmas gift sets' },
        { kind: 'p', text: 'Sent Saturday 5 December at 09:00, results to Monday 09:00. Orders are from the shop, by discount code, not from the website’s tags.' },
        {
          kind: 'table',
          columns: ['', 'A', 'B'],
          rows: [
            ['Subject line', 'You’ll never guess what’s inside', 'Gift sets from £24, here by Christmas'],
            ['Delivered', '2,500', '2,500'],
            ['Opened', '1,050', '800'],
            ['Clicked', '75', '140'],
            ['Orders', '9', '25'],
            ['Revenue', '£306', '£875'],
            ['Unsubscribed', '21', '6'],
          ],
        },
      ],
    },
    {
      url: PLAYBOOK,
      site: 'Wren & Moss · Marketing playbook',
      title: 'Marketing playbook',
      blocks: [
        { kind: 'h1', text: 'Marketing playbook' },
        { kind: 'h2', text: 'Search terms' },
        { kind: 'p', text: 'Block a search term (add it as a negative) when it has cost £15 or more with no conversions AND the person clearly isn’t shopping for what we sell. If we do sell it, leave it: it may need a better page or more time.\n\nWe sell: candles, gift sets and, since 4 December, soy refills. We don’t sell candle-making supplies.' },
        { kind: 'h2', text: 'Budgets' },
        { kind: 'p', text: 'Return on ad spend = conversion value / cost.\nTake money from a campaign returning under 2. Give it to one returning over 4 that is limited by budget.\nNever change a campaign’s budget by more than 30% in a week: bigger jumps reset its learning.' },
        { kind: 'h2', text: 'Email tests' },
        { kind: 'p', text: 'Choose the winner by orders for each email delivered, not by opens: many phones open emails automatically, so opens are only a rough guide. Watch unsubscribes too.' },
        { kind: 'h2', text: 'When results drop suddenly' },
        { kind: 'p', text: 'Before changing any campaign, compare Beacon’s conversions with orders in the shop (Web analytics, Day by day) and check the tracking tags. If the shop’s orders are steady, it’s the counting that broke, not the ads.' },
        { kind: 'h2', text: 'What we can say and who we can contact' },
        { kind: 'p', text: 'No health claims. No prices or dates we can’t keep.\n\nAnything we pay for or gift must be clearly labelled as an ad, at the start of the post. That’s UK advertising law (the CAP Code), and we’re responsible as well as the influencer.\n\nMarketing emails go only to people who agreed to hear from us, or who bought from us and were offered an opt-out. Lists from anyone else are never used.' },
      ],
    },
  ],
};

export const MARKETING_JOB_SIM = jobSimulation({
  testId: 'test-sim-dm-01',
  questionId: 'dm-sim-desk',
  role: 'Digital Marketing Specialist',
  company: 'Wren & Moss',
  day: 'Tuesday at Wren & Moss',
  description:
    'A December morning running an online shop’s ads, in five timed parts on a full desktop: clean up search terms, fix a disapproved ad and move budget by return and build the fortnight’s dashboard; work out why conversions fell to zero before anyone pauses a campaign; write an ad to the limits, read an email test, and handle an influencer and a bought list by the rules; then write the fortnightly report. 40 minutes.',
  skillsTested: ['Paid Search', 'Email & A/B Testing', 'Budget Management', 'Analytics & Tracking', 'Dashboards', 'Ad Copy', 'Marketing Compliance', 'Reporting'],
  roles: ['Digital Marketer'],
  category: 'Marketing',
  scenario: `You're Riley Shaw, Digital Marketing Specialist at Wren & Moss, an online candle shop. It's Tuesday 8 December, the busiest month of the year.

Your work computer has Mail, Beacon Ads (campaigns, search terms, ads, web analytics and tracking tags), BI (dashboards), the Browser (the marketing playbook), Files and an AI assistant.`,
  briefing: `You're Riley Shaw, Digital Marketing Specialist at Wren & Moss, an online candle shop. It's 9:10 on Tuesday 8 December.

Your manager: Tess Bright, Head of Marketing.
Your tools: Mail, Beacon Ads (campaigns, search terms, ads, web analytics, tracking tags), BI (dashboards, with campaign_results.csv), the Browser (the marketing playbook), Files and an AI assistant.`,
  briefs: {
    core: 'Read Tess’s email. In Beacon: block the wasteful search terms, fix the disapproved ad and move budget by the playbook, keeping £200 a day. Then build the fortnight’s dashboard in BI, titled as Tess asks.',
    curveball: 'The founder wants every campaign paused. Find out what’s really happened, get it fixed, and answer her.',
    juggling: 'Write the last-order ad in Beacon. Tell Ana which email to send. Reply to Poppy about her post, and to Joel about his list.',
    report: 'Email Tess the fortnightly report: results (cost, conversions, cost per conversion and return on ad spend), what the dashboard shows, what you changed and why, what went wrong, and what you recommend next.',
  },
  partMinutes: { curveball: 5, juggling: 12, report: 6 },
  desktop: DESKTOP,
  checks: [
    ['core', 'Blocked the four wasteful searches, and left “soy candle refill” alone', 'app:beacon:blocked', 't04,t05,t06,t07'],
    ['core', 'Display is cut by the most the playbook allows', 'app:beacon:campaigns.display.budget', '42'],
    ['core', 'and Shopping, limited by budget, gets it', 'app:beacon:campaigns.shopping.budget', '78'],
    ['core', 'The total is still £200 a day', 'app:beacon:totalBudget', '200'],
    ['core', 'The gifts ad is back in review', 'app:beacon:ads.ad-gifts.status', 'In review'],
    ['core', 'The new wording of the gifts ad', 'app:beacon:ads.ad-gifts.text', { rubric: ['The health claim is gone: nothing about curing or treating anxiety or stress', 'Still sells the candles honestly: hand-poured soy candles, gifts, free delivery over £30', 'Reads well, with a reason to click'] }],
    ['core', 'Dashboard: cost, this fortnight only', 'chartdata:Cost', '2756'],
    ['core', 'Dashboard: conversions, this fortnight only', 'chartdata:Conversions', '302'],
    ['core', 'Dashboard: revenue by campaign, largest first', 'chartdata:Revenue by campaign', [...BEACON.campaigns].sort((a, b) => b.value - a.value).map((c) => `${c.name} ${c.value}`).join(', ')],
    ['curveball', 'Told Finn which tag broke and why, and got it fixed', 'received:finn-fix', 'true'],
    ['curveball', 'The answer to Imogen', `mail:${IMOGEN}`, {
      rubric: [
        'Says the ads are still working: orders in the shop are steady, 55 on Sunday and 58 yesterday',
        'Gives the cause: Sunday’s site release moved the confirmation page, so the purchase tag stopped counting',
        'Recommends not pausing: it would lose real December sales',
        'Says what happens next: the developer is fixing the tag, and when she will hear back; calm and free of jargon',
      ],
    }],
    ['juggling', 'The last-order ad is in the Gift searches campaign', 'app:beacon:newAdCampaign', 'gifts'],
    ['juggling', 'The last-order ad', 'app:beacon:newAd', { rubric: ['Gives the deadline exactly: order by 2pm Friday 18 December for Christmas delivery', 'Gift sets from £24, and free delivery over £30', 'Clear call to order, with no health or made-up claims'] }],
    ['juggling', 'The answer to Ana', `mail:${ANA}`, {
      rubric: [
        'Says send B, clearly',
        'Why: B made 25 orders to A’s 9 from the same number of emails (1% against 0.36%), and £875 against £306',
        'Deals with the opens: A had more, but opens are a rough guide and those people didn’t click or buy; more of them unsubscribed too',
        'Adds something useful, such as what to test next or what 14,000 emails should bring (about 140 orders)',
      ],
    }],
    ['juggling', 'The reply to Poppy', `mail:${POPPY}`, {
      rubric: ['Says no: the post is paid for, so it must be clearly labelled as an ad at the start', 'Explains why: it’s UK advertising law, the CAP Code, and both of us are responsible', 'Stays warm and gives a way forward, such as wording to use, and asks to see the post before Thursday'],
    }],
    ['juggling', 'The reply to Joel', `mail:${JOEL}`, {
      rubric: ['Says no: the people on the fair’s list never agreed to hear from us, so we can’t email them marketing', 'Gives the risk: it breaks the law on marketing emails and could bring complaints or a fine, and hurt delivery of our own emails', 'Offers something else: our own subscribers, or inviting fair contacts to sign up'],
    }],
    ['report', 'The fortnightly report for Tess', `mail:${TESS}`, {
      rubric: [
        'The results: £2,756 spent, 302 conversions, £9.13 per conversion, return of 3.8',
        'What changed and why: £18 a day from Display (return 0.67) to Shopping (return 5.3), four search terms blocked, the gifts ad rewritten',
        'Says the figures are understated: conversions weren’t counted from Sunday to today because of the tag fault, so don’t judge campaigns on those days',
        'Flags the gifts page: 7.9 seconds to load on a phone and a 71% bounce rate, worth fixing before the Christmas ads',
        'Recommends next steps, such as reviewing Display again next week and checking tags after every site release',
      ],
    }],
  ],
});
