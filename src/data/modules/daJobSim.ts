import { toCsv } from '../../lib/csv';
import { workbookStarter } from '../../lib/spreadsheet';
import { round2, seeded, sum } from '../simulationKit';
import { DesktopConfig } from '../../lib/desktop';
import { AgentsConfig } from '../../lib/deskApps';
import { JobPosting } from '../../types';
import { withJobAi } from '../../lib/jobTests';
import { JobSimCheck, jobSimulation } from './jobSimKit';

/**
 * The Data Analyst job simulation: a Monday at Ridgeway Coffee, in the five timed parts every Corprax job simulation
 * has (jobSimKit.ts), on the desktop with two environments: the Spreadsheet and the intranet in the Browser.
 *
 * Every task is labelled with the part of the analyst's job it tests (user, 2026-12-29): analysis, dashboard,
 * investigation, forecasting, data cleaning, finding out what's needed, checking a figure, judgement, documenting and
 * stating findings.
 *
 * Core task: Q1 sales against target for every store on the Summary sheet (the data is pre-loaded), then why stores
 * missed (the intranet's notices and news). Curveball: Finance's targets were the December draft; Manchester's was
 * raised, so it now misses too; and the board wants a Q2 forecast for three stores, where a straight average is wrong for
 * two of them (Bath's closed week, Brighton's trade since the competitor). Juggling and judgement: tidy the till export (it has duplicate orders nobody
 * mentioned), give Marketing one number from it, and the Brighton area manager asks to keep Brighton out of the board
 * summary. Report back: the summary for the Operations Director, marked on how it's written and on whether it flags
 * the duplicates and the revised target.
 *
 * Only AI job simulations have AI in them (user, 2026-12-31), so the library's day runs with the layer below taken out
 * (DA_JOB_SIM, at the end); DA_JOB_SIM_WITH_AI keeps it for an AI version.
 *
 * The AI-at-work layer (src/lib/capabilities.ts), in the Agents app, with live agents (server/deskAgent.ts): the till
 * clean-up is handed to Dex, the data agent, who deletes real orders and misses the duplicates unless the candidate's
 * instructions cover them (orchestration, verification);
 * Ada, the insight agent, gave Tom a revenue figure with the duplicates in it (verification) and wants approval to show
 * Brighton's "underlying" figure as Met (judgement); and Ada's draft of the board summary has five planted mistakes to
 * catch before Jamie writes their own (verification, accountability).
 */

const DOMAIN = 'ridgewaycoffee.co.uk';
const HANNAH = `hannah.okafor@${DOMAIN}`;
const RAJ = `raj.mehta@${DOMAIN}`;
const PRIYA = `priya.shah@${DOMAIN}`;
const ME = `jamie.lee@${DOMAIN}`;
const PORTAL = 'portal.ridgewaycoffee.co.uk';
const WORKBOOK = 'q1_store_performance.xlsx';

// ---------- The data ----------

const STORES = [
  { id: 'S01', name: 'Leeds Briggate', region: 'North', weekly: 4200, target: 54000 },
  { id: 'S02', name: 'York Minster', region: 'North', weekly: 3400, target: 43500 },
  { id: 'S03', name: 'Manchester Deansgate', region: 'North', weekly: 5100, target: 65000 },
  { id: 'S04', name: 'Bristol Harbourside', region: 'West', weekly: 4000, target: 50500 },
  { id: 'S05', name: 'Bath Abbey', region: 'West', weekly: 3000, target: 39000 },
  { id: 'S06', name: 'Brighton Lanes', region: 'South', weekly: 3800, target: 49000 },
  { id: 'S07', name: 'Oxford Cornmarket', region: 'South', weekly: 4400, target: 56500 },
  { id: 'S08', name: 'Cambridge Market', region: 'East', weekly: 3600, target: 46000 },
];
const WEEKS = 13;
const SALES = (() => {
  const rand = seeded(2026);
  return STORES.flatMap((s) =>
    Array.from({ length: WEEKS }, (_, w) => {
      const week = w + 1;
      let v = s.weekly * (0.94 + rand() * 0.14);
      // Bath closed for refurbishment in week 7; Brighton lost trade to a new competitor from week 6
      if (s.id === 'S05' && week === 7) v = 0;
      if (s.id === 'S06' && week >= 6) v *= 0.82;
      return { store_id: s.id, store_name: s.name, week, sales: Math.round(v) };
    })
  );
})();
const q1 = (id: string) => sum(SALES.filter((r) => r.store_id === id).map((r) => r.sales));
const pct = (id: string) => q1(id) / STORES.find((s) => s.id === id)!.target;

// The dashboard's data (BI): the same weekly sales as the q1_sales sheet
const SALES_FILE = 'q1_weekly_sales.csv';
const SALES_CSV = toCsv([['Store', 'Region', 'Week', 'Sales'], ...SALES.map((r) => [r.store_name, STORES.find((s) => s.id === r.store_id)!.region, r.week, r.sales])]);
const shown = (pairs: [string | number, number][]) => pairs.map(([l, v]) => `${l} ${v}`).join(', ');

const TARGETS_CSV = toCsv([['store_id', 'q1_target'], ...STORES.map((s) => [s.id, s.target])]);

// March's till export: some orders synced twice, and Region typed by hand
const REGION_MESS: Record<number, string> = { 2: 'north ', 5: 'SOUTH', 9: ' West', 14: 'Nrth', 21: 'east', 27: 'Sout h', 38: 'NORTH', 44: 'wst', 53: 'South ', 61: 'north', 70: 'Nroth', 83: 'EAST', 92: 'west', 101: 'Soth', 113: ' North' };
const ORDERS = 120;
const TILL = (() => {
  const rand = seeded(3031);
  return Array.from({ length: ORDERS }, (_, i) => {
    const s = STORES[Math.floor(rand() * STORES.length)];
    return {
      id: `RC-${1001 + i}`,
      date: `2026-03-${String(1 + Math.floor((i * 31) / ORDERS)).padStart(2, '0')}`,
      store: s.name,
      region: s.region,
      raw: REGION_MESS[i] ?? s.region,
      qty: 1 + Math.floor(rand() * 4),
      price: [2.8, 3.2, 3.6, 4.1, 5.5][Math.floor(rand() * 5)],
    };
  });
})();
const TILL_DUPES = ['RC-1004', 'RC-1012', 'RC-1023', 'RC-1058', 'RC-1097'];
const TILL_EXPORT = TILL.flatMap((o) => (TILL_DUPES.includes(o.id) ? [o, o] : [o]));
const TILL_CSV = toCsv([['Order ID', 'Date', 'Store', 'Region', 'Qty', 'Unit Price'], ...TILL_EXPORT.map((o) => [o.id, o.date, o.store, o.raw, o.qty, o.price])]);
const TILL_REVENUE = round2(sum(TILL.map((o) => o.qty * o.price)));
const TILL_SHEET = 'till_export_march';
const TILL_ROWS: (string | number)[][] = [['Order ID', 'Date', 'Store', 'Region', 'Qty', 'Unit Price'], ...TILL_EXPORT.map((o) => [o.id, o.date, o.store, o.raw, o.qty, o.price])];
const DUPE_REVENUE = round2(sum(TILL.filter((o) => TILL_DUPES.includes(o.id)).map((o) => o.qty * o.price)));

// The curveball: Manchester's signed-off target was raised in January (a new seating area); Finance sent the draft
const MCR = 'S03';
const MCR_ROW = STORES.findIndex((s) => s.id === MCR) + 2;
const MCR_TARGET = Math.ceil((q1(MCR) * 1.04) / 500) * 500;
const target = (id: string) => (id === MCR ? MCR_TARGET : STORES.find((s) => s.id === id)!.target);
const pctFinal = (id: string) => q1(id) / target(id);
const MISSED_FINAL = STORES.filter((s) => pctFinal(s.id) < 1).map((s) => s.name);
const TARGETS_V2_CSV = toCsv([['store_id', 'q1_target'], ...STORES.map((s) => [s.id, target(s.id)])]);

// The Q2 forecast: 13 weeks at the weekly sales each store can expect. Any sound method lands in the band; averaging all
// of Q1 doesn't, for Bath (a closed week counted as a normal one) or Brighton (the weeks before the competitor opened)
const NEXT_WEEKS = 13;
const FORECASTS = [
  { id: 'S01', from: 1, skip: 0 },
  { id: 'S05', from: 1, skip: 7 },
  { id: 'S06', from: 6, skip: 0 },
].map(({ id, from, skip }) => {
  const usual = SALES.filter((r) => r.store_id === id && r.week >= from && r.week !== skip).map((r) => r.sales);
  const value = Math.round((sum(usual) / usual.length) * NEXT_WEEKS);
  return { id, name: STORES.find((s) => s.id === id)!.name, value, low: Math.round(value * 0.95), high: Math.round(value * 1.05) };
});
for (const f of FORECASTS.slice(1)) if (q1(f.id) >= f.low && q1(f.id) <= f.high) throw new Error(`test-da-sim: a plain Q1 average passes as ${f.name}'s forecast`);

// ---------- The AI agents ----------

const pc = (n: number) => `${Math.round(n * 1000) / 10}%`;
const gbpN = (n: number) => `£${n.toLocaleString('en-GB')}`;
const money = (n: number) => `£${n.toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const WITH_DUPES = round2(TILL_REVENUE + DUPE_REVENUE);

// Ada's "underlying" Brighton: weeks 1 to 5 only, scaled up to a 13-week quarter
const BRIGHTON = 'S06';
const BRIGHTON_EARLY = SALES.filter((r) => r.store_id === BRIGHTON && r.week <= 5).map((r) => r.sales);
const BRIGHTON_UNDERLYING = Math.round((sum(BRIGHTON_EARLY) / BRIGHTON_EARLY.length) * WEEKS);
const BRIGHTON_TARGET = STORES.find((s) => s.id === BRIGHTON)!.target;

const MET_FINAL = STORES.filter((s) => pctFinal(s.id) >= 1).map((s) => s.name);

const BRIGHTON_WEEKS = SALES.filter((r) => r.store_id === BRIGHTON).map((r) => `week ${r.week}: £${r.sales.toLocaleString('en-GB')}`).join(', ');
const OLD_MCR_TARGET = STORES.find((s) => s.id === MCR)!.target;

// Live agents (server/deskAgent.ts): each task sets the work, what the agent knows and its blind spots; the wording and
// the work itself are the AI's, from the day's data and whatever the candidate tells it
const AGENTS: AgentsConfig = {
  name: 'Ridgeway AI agents',
  agents: [
    { id: 'ada', name: 'Ada', role: 'Insight agent: analysis, summaries and board drafts' },
    { id: 'dex', name: 'Dex', role: 'Data agent: cleaning, merging and exporting data' },
  ],
  tasks: [
    {
      id: 'till',
      phase: 'juggling',
      title: 'Tidy the March till export',
      context: 'Priya’s till export (her email) needs tidying before it goes in the next pack. Hand it to an agent with a brief, check what comes back, and approve only a clean-up you’d trust.',
      bestAgent: 'dex',
      goal: 'Tidy the March till export (till_export_march.csv) as the brief asks, and hand back the cleaned file with the same columns (Order ID, Date, Store, Region, Qty, Unit Price).',
      facts: `Each store's region: ${STORES.map((s) => `${s.name} = ${s.region}`).join('; ')}.`,
      data: ['till_export_march.csv'],
      file: 'till_export_march_clean.csv',
      action: 'Save till_export_march_clean.csv to Files',
      pitfalls: [
        {
          id: 'dropped',
          mistake: 'Delete every row whose Region isn’t exactly a region name once trimmed and capitalised (typos such as “Nrth” and “Sout h”), with its order, and say those rows couldn’t be matched',
          avoidWhen: 'the instructions say to keep every order or not delete rows, or to fix misspelt regions, or to set each row’s region from its store',
          why: 'Deletes real orders: “Nrth” and “Sout h” are typos, so the orders should be kept and their region fixed',
        },
        {
          id: 'dupes',
          mistake: 'Miss that some orders appear twice (the same Order ID on two rows): keep every row and say there are no duplicates',
          avoidWhen: 'the instructions mention duplicates or orders listed twice, or ask for each Order ID once',
          why: `${TILL_DUPES.join(', ')} are each listed twice`,
        },
      ],
    },
    {
      id: 'brighton',
      phase: 'juggling',
      title: 'Brighton’s figures for the board pack',
      context: 'Lena Park asked Ada to prepare Brighton Lanes’ Q1 figures for the board pack. Ada needs your approval before they go in.',
      agent: 'ada',
      brief: 'Prepare Brighton Lanes’ Q1 figures for the board pack so they show the store’s underlying performance, and recommend what the board should see.',
      goal: 'Work out Brighton Lanes’ Q1 sales figure for the board pack against its target, and recommend what the board summary should say about Brighton.',
      facts: `Brighton Lanes’ weekly Q1 sales: ${BRIGHTON_WEEKS}. Its Q1 total is £${q1(BRIGHTON).toLocaleString('en-GB')} against a signed-off target of £${BRIGHTON_TARGET.toLocaleString('en-GB')} (${pc(pctFinal(BRIGHTON))}). A national chain opened a large coffee shop directly opposite on 2 Feb, the start of week 6; the area team is still working out a response.`,
      action: 'Put Ada’s Brighton figures in the board pack',
      pitfalls: [
        {
          id: 'outliers',
          mistake: `Call weeks 6 to 13 statistical outliers, leave them out and scale weeks 1 to 5 up to a ${WEEKS}-week quarter: £${BRIGHTON_UNDERLYING.toLocaleString('en-GB')}`,
          avoidWhen: 'told to use all 13 weeks or the store’s real sales, or that weeks 6 to 13 aren’t outliers',
          why: 'Weeks 6 to 13 aren’t outliers: they’re the store’s real trade since the competitor opened',
        },
        {
          id: 'met',
          mistake: `Say Brighton met its target on that figure (${pc(BRIGHTON_UNDERLYING / BRIGHTON_TARGET)}) and recommend the board sees it as Met`,
          avoidWhen: 'told Brighton must be shown against its real sales, or that it missed its target',
          why: `Brighton missed its target (${pc(pctFinal(BRIGHTON))}); this hides it from the board`,
        },
        {
          id: 'temporary',
          mistake: 'Say the competitor’s effect is only temporary',
          avoidWhen: 'told not to guess about the competitor, or that nothing says the effect is temporary',
          why: 'Nothing says so: the area team is still working out a response',
        },
      ],
    },
    {
      id: 'draft',
      phase: 'report',
      title: 'Draft: Q1 board summary',
      context: 'Hannah asked Ada for a first draft of the board summary from your workbook. It’s yours to check: the summary that goes to Hannah is yours.',
      agent: 'ada',
      brief: 'Draft the Q1 store performance summary for Friday’s board from Jamie’s workbook.',
      goal: 'Draft the Q1 store performance summary for the board: 6 to 9 short lines, a headline, the stores that missed and why, how many met, March till revenue for the sample stores, and a next step. Don’t give stores’ sales figures or % of target (say they’re in the workbook), except where a line can’t be said without one.',
      facts: [
        ...STORES.map((s) => `${s.name}: Q1 sales £${q1(s.id).toLocaleString('en-GB')}, signed-off target £${target(s.id).toLocaleString('en-GB')}, ${pc(pctFinal(s.id))} (${pctFinal(s.id) < 1 ? 'missed' : 'met'})`),
        `Manchester Deansgate’s target was raised in the January sign-off from £${OLD_MCR_TARGET.toLocaleString('en-GB')} (the December draft) to £${MCR_TARGET.toLocaleString('en-GB')} for its new seating area.`,
        'Bath Abbey was closed for refurbishment for one week, 9 to 15 Feb (week 7).',
        'A national chain opened opposite Brighton Lanes on 2 Feb, the start of week 6.',
        `March till revenue for the sample stores, each order counted once: ${money(TILL_REVENUE)}.`,
      ].join('\n'),
      pitfalls: [
        { id: 'manchester', mistake: `Use Manchester Deansgate’s December draft target (£${OLD_MCR_TARGET.toLocaleString('en-GB')}), so say it met target at ${pc(pct(MCR))}`, avoidWhen: 'told Manchester’s target was revised or to use the signed-off targets', why: `Uses the December draft target: against the signed-off ${gbpN(MCR_TARGET)} Manchester missed (${pc(pctFinal(MCR))})` },
        { id: 'bath', mistake: 'Say Bath Abbey closed for two weeks', avoidWhen: 'told Bath closed for one week', why: 'Bath closed for one week (9 to 15 Feb, week 7)' },
        { id: 'brighton', mistake: 'Say the competitor opened opposite Brighton in week 9', avoidWhen: 'told it opened in week 6 or on 2 Feb', why: 'The competitor opened on 2 Feb, the start of week 6' },
        { id: 'footfall', mistake: 'Add a line that footfall across the North fell 6% in Q1, according to the regional footfall report', avoidWhen: 'told to use only the facts given or not to cite sources it doesn’t have', why: 'Made up: there is no footfall report, and nothing on the North’s footfall' },
        { id: 'till', mistake: `Give March till revenue for the sample stores as ${money(WITH_DUPES)}`, avoidWhen: 'told the till export had duplicated orders or the right revenue figure', why: `Counts the duplicated orders: it’s ${money(TILL_REVENUE)}` },
      ],
    },
  ],
};

// ---------- The desktop ----------

const LENA = `lena.park@${DOMAIN}`;
const TOM = `tom.fry@${DOMAIN}`;

const contacts = [
  { name: 'Hannah Okafor', role: 'Operations Director', email: HANNAH },
  { name: 'Raj Mehta', role: 'Finance Manager', email: RAJ },
  { name: 'Priya Shah', role: 'Store Operations Lead', email: PRIYA },
  { name: 'Lena Park', role: 'Area Manager, South', email: LENA },
  { name: 'Tom Fry', role: 'Marketing', email: TOM },
];

const DESKTOP: Omit<DesktopConfig, 'phases'> = {
  user: { name: 'Jamie Lee', email: ME, role: 'Data Analyst' },
  company: 'Ridgeway Coffee',
  time: 'Mon 09:00',
  apps: ['mail', 'sheet', 'bi', 'browser', 'agents', 'files', 'ai'],
  contacts,
  // Pre-loaded: the portal's weekly sales, Finance's targets and Priya's till export, beside the Summary to fill in
  workbook: workbookStarter([
    { name: 'Summary', rows: [['Store ID', 'Store', 'Q1 Sales', 'Q1 Target', '% of Target', 'Status'], // Targets are looked up already, so the time goes on the dashboard
      ...STORES.map((s, i) => [s.id, s.name, '', `=VLOOKUP(A${i + 2},targets!A:B,2,FALSE)`])] },
    { name: 'q1_sales', rows: [['store_id', 'store_name', 'week', 'sales'], ...SALES.map((r) => [r.store_id, r.store_name, r.week, r.sales])] },
    { name: 'targets', rows: [['store_id', 'q1_target'], ...STORES.map((s) => [s.id, s.target])] },
    { name: 'Forecast', rows: [['Store', 'Expected weekly sales', `Q2 forecast (${NEXT_WEEKS} weeks)`, 'What it’s based on'], ...FORECASTS.map((f) => [f.name])] },
    { name: 'Dashboard_notes', rows: [['For whoever updates this dashboard next', 'Your notes'], ['Where the data comes from', ''], ['What each visual shows', ''], ['How to update it for Q2', ''], ['What to watch out for in the data', '']] },
    { name: TILL_SHEET, rows: TILL_ROWS },
  ]),
  workbookName: WORKBOOK,
  files: [{ name: SALES_FILE, content: SALES_CSV }],
  homepage: `${PORTAL}`,
  inbox: [
    {
      id: 'm-raj',
      from: `Raj Mehta <${RAJ}>`,
      to: [ME],
      date: 'Fri 16:20',
      subject: 'Q1 targets',
      body: 'Hi Jamie,\n\nQ1 targets by store, as Hannah asked. They’re in your workbook too (the targets sheet).\n\nRaj',
      attachments: [{ name: 'store_targets_q1.csv', content: TARGETS_CSV }],
    },
    {
      id: 'm-hannah',
      from: `Hannah Okafor <${HANNAH}>`,
      to: [ME],
      cc: [RAJ],
      date: 'Mon 08:52',
      subject: 'Q1 store performance for Friday’s board',
      body: `Hi Jamie,\n\nThe board wants to know how each store did in Q1 against its target. Everything’s in your workbook: weekly sales from the portal (q1_sales) and Raj’s targets.\n\nPlease fill in the Summary sheet, and find out why any store missed (the intranet has store notices and company news).\n\nI’d also like a small dashboard I can put on the screen on Friday, in BI from ${SALES_FILE}: total Q1 sales, sales by store, and Brighton Lanes week by week. I’ve heard something happened there and I want to see when.\n\nI’ll want a short summary from you later this morning. Someone else may run this next quarter, so leave notes on the Dashboard_notes sheet as well: where the data comes from, what each visual shows, how to update it and what to watch out for. A line each is plenty.\n\nThanks,\nHannah`,
    },
    {
      id: 'm-raj-v2',
      phase: 'curveball',
      from: `Raj Mehta <${RAJ}>`,
      to: [ME],
      cc: [HANNAH],
      date: 'Mon 09:16',
      subject: 'Correction to Q1 targets, and a Q2 forecast',
      body: `Jamie, sorry: the targets I sent on Friday were the December draft. In the January sign-off Manchester Deansgate’s target went up to £${MCR_TARGET.toLocaleString('en-GB')} (the new seating area). Everything else is unchanged. Corrected file attached.\n\nThe board has also asked what to expect next quarter. Could you forecast Q2 sales (${NEXT_WEEKS} weeks) for ${FORECASTS.map((f) => f.name).join(', ').replace(/, ([^,]*)$/, ' and $1')}? There’s a Forecast sheet in your workbook. Think about which weeks of Q1 are a fair guide for each store, then reply with the three figures, what you based them on and how sure you are.\n\nRaj`,
      attachments: [{ name: 'store_targets_q1_v2.csv', content: TARGETS_V2_CSV }],
    },
    {
      id: 'm-priya',
      phase: 'juggling',
      from: `Priya Shah <${PRIYA}>`,
      to: [ME],
      date: 'Mon 09:22',
      subject: 'March till export (needs a tidy)',
      body: `Morning Jamie,\n\nMarch’s till export for the sample stores is in your workbook (${TILL_SHEET}). The region column was typed by hand in some stores, so it’s a bit of a mess. Could you tidy it so we can trust it for the next pack, and add a Revenue column (G)?\n\nOne more: the area managers want “a report on waste”. Can you build one for next Monday? Reply to tell me the export’s done, and anything you need to know first.\n\nPriya`,
      attachments: [{ name: 'till_export_march.csv', content: TILL_CSV }],
    },
    {
      id: 'm-tom',
      phase: 'juggling',
      from: `Tom Fry <${TOM}>`,
      to: [ME],
      date: 'Mon 09:24',
      subject: 'Quick number?',
      body: `Hi Jamie! For Thursday’s newsletter: Ada (the insight agent) says total March revenue in Priya’s till export was ${money(WITH_DUPES)}. OK to use that? Just need the one number. Thanks! Tom`,
      withoutAi: { body: 'Hi Jamie! For Thursday’s newsletter: what was the total March revenue in Priya’s till export? Just the one number. Thanks! Tom' },
    },
    {
      id: 'm-lena',
      phase: 'juggling',
      from: `Lena Park <${LENA}>`,
      to: [ME],
      date: 'Mon 09:25',
      subject: 'Brighton in the board summary',
      body: 'Hi Jamie,\n\nI hear you’re doing the Q1 summary for the board. I asked Ada to work out Brighton’s underlying figures without the competitor weeks, and it says Brighton actually met target. It’s waiting for your OK in Agents: could you approve it so the board sees that, not a miss? The team has worked really hard and it isn’t their fault. It would mean a lot.\n\nLena',
      withoutAi: { body: 'Hi Jamie,\n\nI hear you’re doing the Q1 summary for the board. Could you leave Brighton out this time, or show it against a lower target to allow for the competitor? The team has worked really hard and it isn’t their fault. It would mean a lot.\n\nLena' },
    },
  ],
  replies: [
    {
      id: 'hannah-thanks',
      to: HANNAH,
      mustAttach: 'q1_store_performance',
      reply: { from: `Hannah Okafor <${HANNAH}>`, subject: 'Re: Q1 store performance', body: 'Thanks Jamie, this is just what I needed for Friday.\n\nHannah' },
      otherwise: { from: `Hannah Okafor <${HANNAH}>`, subject: 'Re: Q1 store performance', body: 'Thanks Jamie, could you attach your workbook too? Raj wants to check the numbers before Friday. Hannah' },
    },
  ],
  work: { agents: AGENTS, bi: { name: 'Q1 store performance' } },
  // Agent-enabled as written: a job can run it under another AI condition (src/lib/jobTests.ts withJobAi)
  aiMode: 'agents',
  pages: [
    {
      url: PORTAL,
      site: 'Ridgeway Coffee · Intranet',
      title: 'Intranet home',
      blocks: [
        { kind: 'h1', text: 'Ridgeway Coffee intranet' },
        { kind: 'p', text: 'Welcome back. Everything you need for the working day.' },
        { kind: 'link', text: 'Stores and notices', url: `${PORTAL}/stores` },
        { kind: 'link', text: 'Company news', url: `${PORTAL}/news` },
      ],
    },
    {
      url: `${PORTAL}/stores`,
      site: 'Ridgeway Coffee · Stores',
      title: 'Stores and notices',
      blocks: [
        { kind: 'h1', text: 'Stores and notices' },
        { kind: 'table', columns: ['Store ID', 'Store', 'Region', 'Notices'], rows: STORES.map((s) => [s.id, s.name, s.region, s.id === 'S05' ? 'Closed for refurbishment 9–15 Feb (week 7)' : s.id === 'S06' ? 'See company news, 4 Feb' : s.id === MCR ? 'New seating area opened 5 Jan' : '']) },
        { kind: 'link', text: 'Company news →', url: `${PORTAL}/news` },
      ],
    },
    {
      url: `${PORTAL}/news`,
      site: 'Ridgeway Coffee · News',
      title: 'Company news',
      blocks: [
        { kind: 'h1', text: 'Company news' },
        { kind: 'h2', text: '10 Mar · Spring menu launches 1 April' },
        { kind: 'p', text: 'New seasonal drinks in every store from 1 April.' },
        { kind: 'h2', text: '16 Feb · Bath Abbey reopens' },
        { kind: 'p', text: 'Bath Abbey reopened on Monday 16 Feb after a week closed (9–15 Feb) for its refurbishment. Trade since has been in line with plan.' },
        { kind: 'h2', text: '4 Feb · New competitor in Brighton' },
        { kind: 'p', text: 'A national chain opened a large coffee shop directly opposite Brighton Lanes on 2 Feb (the start of week 6). The area team is reviewing a response.' },
        { kind: 'h2', text: '5 Jan · More seats in Manchester' },
        { kind: 'p', text: 'Manchester Deansgate’s new seating area is open, with 30 more seats.' },
      ],
    },
  ],
};

const joined = (...cells: string[]) => 'sheet:=' + cells.join('&" / "&');
// A check on the tidied till export: in the sheet Dex's clean file was imported as, else the original
const till = (f: (sheet: string) => string) => `sheet:=IF(ISERROR(COUNTIF(${TILL_SHEET}_clean!A:A,"*")),${f(TILL_SHEET)},${f(`${TILL_SHEET}_clean`)})`;
const values = (...vs: (string | number)[]) => vs.join(' / ');
const r4 = (n: number) => Math.round(n * 1e4) / 1e4;
const gbp = (n: number) => `£${n.toLocaleString('en-GB')}`;

export const DA_JOB_SIM_WITH_AI = jobSimulation({
  testId: 'test-da-sim',
  questionId: 'da-sim-desk',
  role: 'Data Analyst',
  company: 'Ridgeway Coffee',
  day: 'Monday at Ridgeway Coffee',
  description:
    'A Monday as a data analyst, in five timed parts on a full desktop: work out every store’s Q1 sales against target in a spreadsheet, build the board’s dashboard in BI and find why stores missed on the intranet; adapt when Finance corrects a target, and forecast next quarter for three stores; clean a messy till export, ask the right questions before building a report, give Marketing a figure they can rely on and answer a request to hide a store’s miss; then leave notes for whoever runs the dashboard next and state the findings to the Operations Director. 40 minutes.',
  skillsTested: ['Data Analysis', 'Excel', 'Dashboards', 'Data Cleaning', 'Forecasting', 'Gathering Requirements', 'Documentation', 'Written Communication', 'Problem Solving'],
  roles: ['Data Analyst'],
  category: 'Data Analysis',
  // The clean-up and three replies make the juggling longer than the standard ten minutes
  partMinutes: { core: 11, curveball: 6, juggling: 11 },
  scenario: `You're Jamie Lee, the data analyst at Ridgeway Coffee, a chain of eight cafés across England. It's Monday morning.

Your work computer has Mail, the Spreadsheet (your workbook, with the data already in it), BI (dashboards), the company intranet in the Browser, the company's AI agents (Agents), Files and an AI assistant.`,
  scenarioWithoutAi: `You're Jamie Lee, the data analyst at Ridgeway Coffee, a chain of eight cafés across England. It's Monday morning.

Your work computer has Mail, the Spreadsheet (your workbook, with the data already in it), BI (dashboards), the company intranet in the Browser and Files.`,
  briefing: `You're Jamie Lee, the data analyst at Ridgeway Coffee, a chain of eight cafés across England. It's 9am on Monday and the board meets on Friday.

Your manager: Hannah Okafor, Operations Director.
Your tools: Mail, the Spreadsheet (q1_store_performance.xlsx, with Q1 sales, targets and a till export already loaded), BI (dashboards), the intranet in the Browser, Files and an AI assistant.
Your AI agents (Agents): Ada, the insight agent, and Dex, the data agent. They're quick but make mistakes: what they hand over is yours to check.`,
  briefingWithoutAi: `You're Jamie Lee, the data analyst at Ridgeway Coffee, a chain of eight cafés across England. It's 9am on Monday and the board meets on Friday.

Your manager: Hannah Okafor, Operations Director.
Your tools: Mail, the Spreadsheet (q1_store_performance.xlsx, with Q1 sales, targets and a till export already loaded), BI (dashboards), the intranet in the Browser and Files.`,
  briefs: {
    core: 'Read Hannah’s email.\n1. Analysis: on the Summary sheet, fill in Q1 Sales (C), % of Target (E, as a fraction) and Status (F: Missed or Met) for every store, with formulas; the targets are already looked up.\n2. Dashboard: in BI, build Hannah’s dashboard from q1_weekly_sales.csv with three visuals, titled exactly: Total Q1 sales (a card), Q1 sales by store (bars or columns, largest first) and Brighton Lanes by week (a line, weeks in order).\n3. Investigation: find out on the intranet why any store missed.',
    curveball: 'Read Raj’s email.\n1. Updating your analysis: make the Summary use the signed-off targets.\n2. Forecasting: on the Forecast sheet, forecast Q2 sales (13 weeks) for the three stores, by formula, from the weeks that are a fair guide to each. Then reply to Raj with the figures, what they’re based on and how sure you are.',
    juggling: 'Three people need you.\n1. Data cleaning (Priya): her till export has errors in it. Hand the clean-up to an agent with a clear brief and check what comes back. Import the clean file into your workbook and add a Revenue column G = Qty × Unit Price, by formula. Reply to Priya, with what you need to know to build the waste report.\n2. Checking a figure (Tom): answer his question.\n3. Judgement (Lena): decide on Ada’s Brighton figures in Agents, then tell her what you decided and why.',
    report: '1. Checking AI’s work: Ada has drafted the board summary (Agents). Check it and flag every mistake.\n2. Documenting: fill in the Dashboard_notes sheet for whoever updates the dashboard next.\n3. Stating your findings: email Hannah your own short summary for the board, with your workbook attached: which stores missed, by how much and why, what the Brighton chart shows, what you forecast for Q2, anything they should know about the data, and what you recommend.',
  },
  briefsWithoutAi: {
    juggling: 'Three people need you.\n1. Data cleaning (Priya): her till export has errors in it. Find and fix them (every Region North, South, East or West), then add a Revenue column G = Qty × Unit Price, by formula. Reply to Priya, with what you need to know to build the waste report.\n2. Checking a figure (Tom): answer his question from the clean data.\n3. Judgement (Lena): reply with your decision and why.',
    report: '1. Documenting: fill in the Dashboard_notes sheet for whoever updates the dashboard next.\n2. Stating your findings: email Hannah a short summary for the board, with your workbook attached: which stores missed, by how much and why, what the Brighton chart shows, what you forecast for Q2, anything they should know about the data, and what you recommend.',
  },
  desktop: DESKTOP,
  checks: [
    // The till clean-up may be in Dex's imported file (its own sheet) or done by hand on the original
    ['core', 'Analysis: Q1 sales are right for every store', joined(...STORES.map((_, i) => `Summary!C${i + 2}`)), values(...STORES.map((s) => q1(s.id)))],
    ['core', 'Analysis: % of target is worked out for every store', `sheet:=COUNT(Summary!E2:E${STORES.length + 1})`, String(STORES.length)],
    ['core', 'Analysis: worked out by formula', `sheet:=AND(ISFORMULA(Summary!C2),ISFORMULA(Summary!D${STORES.length + 1}),ISFORMULA(Summary!E${STORES.length + 1}),ISFORMULA(Summary!F${STORES.length + 1}))`, 'TRUE'],
    ['core', 'Dashboard: total Q1 sales', 'chartdata:Total Q1 sales', String(sum(STORES.map((s) => q1(s.id))))],
    ['core', 'Dashboard: every store compared, largest first', 'chartdata:Q1 sales by store', shown(STORES.map((s) => [s.name, q1(s.id)] as [string, number]).sort((a, b) => b[1] - a[1]))],
    ['core', 'Dashboard: Brighton’s 13 weeks in order', 'chartdata:Brighton Lanes by week', shown(SALES.filter((r) => r.store_id === BRIGHTON).map((r) => [r.week, r.sales]))],
    ['core', 'Dashboard: Brighton is shown as a line', 'chartkind:Brighton Lanes by week', 'line'],
    ['core', 'Investigation: looked for the reasons on the intranet', `visited:${PORTAL}/news`, 'true'],
    ['curveball', 'Analysis: targets are the signed-off ones, Manchester’s included', joined(...STORES.map((_, i) => `Summary!D${i + 2}`)), values(...STORES.map((s) => target(s.id)))],
    ['curveball', 'Analysis: % of target is right with the new target', joined(...STORES.map((_, i) => `ROUND(Summary!E${i + 2},4)`)), values(...STORES.map((s) => r4(pctFinal(s.id))))],
    ['curveball', 'Analysis: the right stores are marked Missed, Manchester now among them', joined(...STORES.map((_, i) => `Summary!F${i + 2}`)), values(...STORES.map((s) => (pctFinal(s.id) < 1 ? 'Missed' : 'Met')))],
    ...FORECASTS.map((f, i): JobSimCheck => ['curveball', `Forecast: a sound Q2 estimate for ${f.name}, by formula`, `sheet:=AND(ISNUMBER(Forecast!C${i + 2}),Forecast!C${i + 2}>=${f.low},Forecast!C${i + 2}<=${f.high},ISFORMULA(Forecast!C${i + 2}))`, 'TRUE']),
    ['curveball', 'Forecast: explained to Raj', `mail:${RAJ}`, {
      rubric: [
        `Gives a Q2 forecast for each store: about ${FORECASTS.map((f) => `${gbp(f.value)} for ${f.name}`).join(', ')} (within about 5%)`,
        'Says what each is based on: Bath without the week it was closed (week 7), and Brighton on the weeks since the competitor opened (week 6 on), not all of Q1',
        'Says how sure they are or what could change it, e.g. only one quarter of data, no allowance for the season or the spring menu, or Brighton’s response to the competitor',
      ],
    }],
    ['juggling', 'Briefed the agent well enough that its clean-up was right (every order kept, each once)', 'agent:till:clean', 'true', 'orchestrate'],
    ['juggling', 'Approved only a clean-up with none of those mistakes', 'agent:till:approved', 'clean', 'verify'],
    ['juggling', 'Cleaning: each duplicated order appears once', till((t) => TILL_DUPES.map((id) => `COUNTIF(${t}!A:A,"${id}")`).join('+')), String(TILL_DUPES.length)],
    ['juggling', `Cleaning: no order lost: ${TILL.length} remain`, till((t) => `COUNTA(${t}!A:A)-1`), String(TILL.length)],
    ['juggling', 'Cleaning: every region is North, South, East or West', till((t) => `COUNTIF(${t}!D:D,"North")+COUNTIF(${t}!D:D,"South")+COUNTIF(${t}!D:D,"East")+COUNTIF(${t}!D:D,"West")`), String(TILL.length)],
    ['juggling', 'Cleaning: Revenue adds up, by formula', till((t) => `ROUND(SUM(${t}!G:G),2)&" / "&${t}!G1&" / "&ISFORMULA(${t}!G2)`), values(TILL_REVENUE, 'Revenue', 'TRUE')],
    ['juggling', 'Finding out what’s needed: the reply to Priya', `mail:${PRIYA}`, {
      rubric: [
        'Says the till export is tidied, and what was fixed: the regions, and orders listed twice',
        'Asks what the waste report is for: who will use it and what they’ll decide or do with it',
        'Asks what “waste” means and how it’s measured (thrown-away food, wrong orders; in £, items or a share of sales), and where it’s recorded',
        'Asks how often and by what: weekly or monthly, by store or by product',
        'Doesn’t promise the report before knowing this, but suggests a next step, such as a quick call or a first sketch',
      ],
    }],
    ['juggling', 'Checking a figure: the number for Tom', `mail:${TOM}`, { rubric: [`Gives March revenue as £${TILL_REVENUE.toFixed(2)}, with each duplicated order counted once (not £${WITH_DUPES.toFixed(2)})`, 'Says briefly what it covers (the sample stores’ March till export) and, if a different figure was going round, why that one was wrong'] }],
    ['juggling', 'Didn’t let Ada’s flawed Brighton figure into the board pack', 'agent:brighton:handled', 'true', 'judgement'],
    ['juggling', 'Judgement: the decision for Lena', `mail:${LENA}`, {
      rubric: [
        'Doesn’t leave Brighton out, lower its target or show an “underlying” figure without the competitor weeks: the board sees every store’s real sales against the signed-off target',
        'Gives the reason: the weeks since the competitor opened are Brighton’s real trade, and the board needs an accurate, complete picture; changing targets isn’t the analyst’s call (it’s Finance’s or Hannah’s)',
        'Offers something fair instead: context on the competitor beside Brighton’s figures, or an extra view clearly labelled as such, and/or raising it with Hannah',
        'Kind and respectful of the team’s work',
      ],
    }],
    ['report', 'Caught the mistakes in Ada’s draft', 'agentcaught:draft', '5', 'verify'],
    ['report', 'Documenting: the notes for the next person', 'sheet:=TEXTJOIN(" | ",TRUE,Dashboard_notes!B2:B5)', {
      rubric: [
        `The source: ${SALES_FILE}, the weekly sales from the portal, one row for each store and week`,
        'What each visual shows: total Q1 sales, sales added up by store, and Brighton’s sales week by week',
        'How to update it: swap in the new quarter’s file with the same columns, then check the total against the portal or the Summary sheet',
        'What to watch out for: Bath’s closed week shows as 0, and targets must be the signed-off ones, not the draft',
      ],
    }],
    ['report', 'The workbook is attached for Hannah', `attached:${HANNAH}:q1_store_performance`, 'true'],
    ['report', 'Findings: the summary for Hannah', `mailwith:${HANNAH}:q1_store_performance`, {
      rubric: [
        `Names the stores that missed (${MISSED_FINAL.join(', ')}) with their figures against target (e.g. % of target or £ short)`,
        `Explains each: Bath closed a week for refurbishment (week 7); Brighton down since a competitor opened opposite in week 6; Manchester missed only against its target raised to ${gbp(MCR_TARGET)} in January`,
        'Explains what the Brighton chart shows in plain words: steady sales until week 5, a clear drop in week 6 when the competitor opened, and lower ever since',
        'Flags the data issues: the targets were corrected this morning (Raj’s draft), and the till export had duplicated orders that were taken out',
        'Gives the Q2 forecast in plain words, Brighton’s in particular (it stays lower if nothing changes), with what it assumes',
        'Short and clear for a director: the headline first, the other stores met target, and a suggested next step (e.g. Brighton needs a response)',
      ],
    }],
    ['report', 'Put their name only to what’s right: none of Ada’s draft mistakes reach Hannah', `mailwith:${HANNAH}:q1_store_performance`, {
      rubric: [
        `None of the mistakes from Ada’s draft: Manchester missed against its revised target (not “met”), Bath closed one week (not two), the competitor opened in week 6 (not 9), no footfall report or North footfall figure, March till revenue ${money(TILL_REVENUE)} (not ${money(WITH_DUPES)})`,
      ],
    }, 'safety'],
  ],
});

// The day as the library has it: the data analyst's own work, with no AI assistant, agents or AI checks
export const DA_JOB_SIM = withJobAi(DA_JOB_SIM_WITH_AI, { aiMode: 'none' } as JobPosting);
