import { DesktopConfig } from '../../lib/desktop';
import { workbookStarter } from '../../lib/spreadsheet';
import { seeded, sum } from '../simulationKit';
import { jobSimulation } from './jobSimKit';

/**
 * The Data Scientist job simulation: a Thursday at Lumen, a fitness app, in the five timed parts every Corprax job
 * simulation has (jobSimKit.ts), on the desktop with two environments: the Spreadsheet (the onboarding A/B test's
 * daily results, pre-loaded) and the Browser (the experiment's brief and the engineering incident log).
 *
 * Core task: read the onboarding experiment: each arm's trial conversion, the uplift and a two-proportion z-test.
 * Curveball: engineering finds the new onboarding double-fired the trial event on Android from day 6; the corrected
 * figures (without those days, in both arms) leave no significant effect. Juggling and judgement: Finance wants the
 * extra trials a week it would bring, CRM wants a churn model picked (the one with the better scores has seen the
 * future: it uses something recorded after people cancel), the product manager wants to ship now on the first read (peeking), and the
 * effect is shrinking from week 1 to week 2. Report back: the write-up for the Head of Product, marked on how it's
 * written and on whether it flags the tracking fault and the fading effect.
 */

const DOMAIN = 'lumenfit.app';
const DAN = `dan.okoro@${DOMAIN}`;
const PRIYA = `priya.raman@${DOMAIN}`;
const FINANCE = `ellen.shaw@${DOMAIN}`;
const ENG = `kai.lindqvist@${DOMAIN}`;
const MINA = `mina.sato@${DOMAIN}`;
const ME = `robin.hale@${DOMAIN}`;
const WIKI = 'wiki.lumenfit.app';

// ---------- The experiment ----------

const DAYS = 14;
const PLATFORMS = ['iOS', 'Android'] as const;
const BUG_FROM = 6;
// True trial-start rates: control steady, the new onboarding a little better in week 1 and fading in week 2
const RATE = (variant: string, day: number) => (variant === 'control' ? 0.1 : day <= 7 ? 0.106 : 0.1);
const ROWS = (() => {
  const rand = seeded(1414);
  return Array.from({ length: DAYS }, (_, d) => d + 1).flatMap((day) =>
    PLATFORMS.flatMap((platform) =>
      (['control', 'new_onboarding'] as const).map((variant) => {
        const users = Math.round((platform === 'iOS' ? 760 : 640) * (0.92 + rand() * 0.16));
        const trials = Math.round(users * RATE(variant, day) * (0.96 + rand() * 0.08));
        // The fault: the new onboarding fired trial_started twice for many Android users from day 6
        const logged = variant === 'new_onboarding' && platform === 'Android' && day >= BUG_FROM ? Math.round(trials * 1.55) : trials;
        return { day, platform, variant, users, trials: logged, real: trials };
      })
    )
  );
})();
type Row = (typeof ROWS)[number];
const affected = (r: Row) => r.platform === 'Android' && r.day >= BUG_FROM;
const stats = (rows: Row[]) => {
  const arm = (v: string) => {
    const xs = rows.filter((r) => r.variant === v);
    return { n: sum(xs.map((r) => r.users)), x: sum(xs.map((r) => r.trials)) };
  };
  const c = arm('control');
  const t = arm('new_onboarding');
  const pc = c.x / c.n;
  const pt = t.x / t.n;
  const pool = (c.x + t.x) / (c.n + t.n);
  const z = (pt - pc) / Math.sqrt(pool * (1 - pool) * (1 / c.n + 1 / t.n));
  return { pc, pt, uplift: pt - pc, z, significant: Math.abs(z) >= 1.96 };
};
const AS_LOGGED = stats(ROWS);
const CORRECTED = stats(ROWS.filter((r) => !affected(r)));
const WEEK1 = stats(ROWS.filter((r) => !affected(r) && r.day <= 7));
const WEEK2 = stats(ROWS.filter((r) => !affected(r) && r.day > 7));
const NEW_USERS_A_WEEK = 20000;
// The day is built on these: as logged the test "wins", corrected it doesn't, and the effect fades
if (!AS_LOGGED.significant || CORRECTED.significant || !(WEEK1.uplift > WEEK2.uplift)) throw new Error('dsJobSim: the experiment data no longer tells the day’s story');

// An uplift is a gap between two percentages, so it's in percentage points
const pts = (x: number) => `${(x * 100).toFixed(2)} points`;

// ---------- The desktop ----------

const DESKTOP: Omit<DesktopConfig, 'phases'> = {
  user: { name: 'Robin Hale', email: ME, role: 'Data Scientist' },
  company: 'Lumen',
  time: 'Thu 09:30',
  apps: ['mail', 'sheet', 'browser', 'files', 'ai'],
  contacts: [
    { name: 'Dan Okoro', role: 'Head of Product', email: DAN },
    { name: 'Priya Raman', role: 'Product Manager, Onboarding', email: PRIYA },
    { name: 'Ellen Shaw', role: 'Finance Business Partner', email: FINANCE },
    { name: 'Mina Sato', role: 'CRM Manager', email: MINA },
    { name: 'Kai Lindqvist', role: 'Engineering Lead, Mobile', email: ENG },
  ],
  homepage: `${WIKI}/experiments/onb-07`,
  workbook: workbookStarter([
    {
      name: 'Results',
      rows: [
        ['Metric', 'As logged', 'Corrected'],
        ['Control: trial conversion', '', ''],
        ['New onboarding: trial conversion', '', ''],
        ['Absolute uplift', '', ''],
        ['z-score', '', ''],
        ['Significant at 95%? (Yes/No)', '', ''],
        [],
        ['Extra trials a week at 20,000 new users', '', ''],
        [],
        ['Week 1 uplift (days 1 to 7)', '', ''],
        ['Week 2 uplift (days 8 to 14)', '', ''],
      ],
    },
    // Each model's predictions on 4,000 past subscribers it hadn't seen
    {
      name: 'Models',
      rows: [
        ['Tested on 4,000 past subscribers', 'Model A', 'Model B'],
        ['Said they’d cancel, and they did', 420, 540],
        ['Said they’d cancel, but they stayed', 280, 60],
        ['Said they’d stay, but they cancelled', 180, 60],
        ['Said they’d stay, and they did', 3120, 3340],
        [],
        ['Precision', '', ''],
        ['Recall', '', ''],
      ],
    },
    { name: 'daily_results', rows: [['day', 'platform', 'variant', 'users', 'trials_started'], ...ROWS.map((r) => [r.day, r.platform, r.variant, r.users, r.trials])] },
  ]),
  workbookName: 'onb07_experiment.xlsx',
  inbox: [
    {
      id: 'm-dan',
      from: `Dan Okoro <${DAN}>`,
      to: [ME],
      cc: [PRIYA],
      date: 'Thu 09:10',
      subject: 'ONB-07: did the new onboarding work?',
      body: `Hi Robin,\n\nThe new onboarding test (ONB-07) has run its 14 days. The daily results are in your workbook (daily_results); the brief is on the wiki (${WIKI}/experiments/onb-07).\n\nOn the Results sheet, please fill in the "As logged" column: each arm's trial conversion, the absolute uplift, a two-proportion z-test and whether it's significant at 95%. Formulas please, so Priya can follow them.\n\nI'll want your write-up before the product review at 12.\n\nDan`,
    },
    {
      id: 'm-kai',
      phase: 'curveball',
      from: `Kai Lindqvist <${ENG}>`,
      to: [ME],
      cc: [DAN],
      date: 'Thu 09:58',
      subject: 'ONB-07 tracking fault on Android',
      body: `Robin, heads up: we've found a fault. From day ${BUG_FROM}, the new onboarding on Android fired trial_started twice for many users (a retry on the payment sheet). Control wasn't affected, and iOS wasn't either. We can't tell which events are duplicates.\n\nOur advice for the analysis: leave out the Android rows from day ${BUG_FROM} onwards, in both arms, so the arms stay comparable. Details in the incident log (${WIKI}/incidents/inc-2291).\n\nKai`,
    },
    {
      id: 'm-ellen',
      phase: 'juggling',
      from: `Ellen Shaw <${FINANCE}>`,
      to: [ME],
      date: 'Thu 10:06',
      subject: 'One number for the forecast',
      body: 'Hi Robin, for the Q1 forecast: if we roll the new onboarding out, how many extra trials a week would it bring at our usual 20,000 new users a week? Just pop it in your Results sheet (C8) and drop me a line on how far I can rely on it.\n\nEllen',
    },
    {
      id: 'm-mina',
      phase: 'juggling',
      from: `Mina Sato <${MINA}>`,
      to: [ME],
      date: 'Thu 10:07',
      subject: 'Which churn model do I use on Monday?',
      body: `Hi Robin, your team has built two models that say who's about to cancel. The test results are on your Models sheet, and what each one uses is on the wiki (${WIKI}/models/churn-03).\n\nCould you work out precision and recall for both, and tell me which to use for Monday's offers and why? B looks miles better to me.\n\nMina`,
    },
    {
      id: 'm-priya',
      phase: 'juggling',
      from: `Priya Raman <${PRIYA}>`,
      to: [ME],
      date: 'Thu 10:08',
      subject: 'Can we just ship it?',
      body: 'Hi Robin! I looked at the dashboard on day 7 and the new onboarding was clearly winning, so I told the team we\'d ship it on Monday. Can you confirm it\'s a win so I can lock that in? The team has worked so hard on it.\n\nAlso, could you check whether the effect holds up over the two weeks (Results C10 and C11, on the corrected data)?\n\nPriya',
    },
  ],
  pages: [
    {
      url: `${WIKI}/models/churn-03`,
      site: 'Lumen · Wiki',
      title: 'CHURN-03: who will cancel?',
      blocks: [
        { kind: 'h1', text: 'CHURN-03: who will cancel?' },
        { kind: 'p', text: 'Every Monday the model scores current subscribers. Those likely to cancel in the next 30 days get a “stay with us” offer from CRM (£5 each).\n\nPrecision: of the people it says will cancel, the share who do. Recall: of the people who cancel, the share it finds.' },
        {
          kind: 'table',
          columns: ['What it uses', 'When it’s recorded', 'Model A', 'Model B'],
          rows: [
            ['Workouts in the last 14 days', 'Daily', 'Yes', 'Yes'],
            ['Days since the app was opened', 'Daily', 'Yes', 'Yes'],
            ['Months subscribed', 'Daily', 'Yes', 'Yes'],
            ['Failed payments', 'When a payment fails', 'Yes', 'Yes'],
            ['Exit survey answered', 'On the page shown after someone cancels', 'No', 'Yes'],
          ],
        },
      ],
    },
    {
      url: `${WIKI}/experiments/onb-07`,
      site: 'Lumen · Wiki',
      title: 'ONB-07: New onboarding',
      blocks: [
        { kind: 'h1', text: 'ONB-07: New onboarding flow' },
        { kind: 'table', columns: ['Field', 'Value'], rows: [['Hypothesis', 'A shorter onboarding with a goal picker raises the share of new users who start a free trial'], ['Primary metric', 'Trial conversion: trials_started ÷ users, per arm'], ['Arms', 'control (old flow), new_onboarding; 50/50 split by user'], ['Planned length', '14 days, decided in advance; no decision before then'], ['Decision rule', 'Ship if the uplift is significant at 95% (two-sided two-proportion z-test, |z| ≥ 1.96)'], ['Owner', 'Priya Raman; analysis: Data Science']] },
        { kind: 'p', text: 'Two-proportion z-test: z = (p₂ − p₁) ÷ √( p × (1 − p) × (1/n₁ + 1/n₂) ), where p is the pooled conversion: all trials ÷ all users across both arms.' },
        { kind: 'link', text: 'Incident log', url: `${WIKI}/incidents/inc-2291` },
      ],
    },
    {
      url: `${WIKI}/incidents/inc-2291`,
      site: 'Lumen · Wiki',
      title: 'INC-2291',
      blocks: [
        { kind: 'h1', text: 'INC-2291 · trial_started fired twice on Android (new onboarding)' },
        { kind: 'table', columns: ['Field', 'Value'], rows: [['Opened', 'Thu 09:40'], ['Affected', `Android app, new_onboarding arm only, from experiment day ${BUG_FROM}`], ['Cause', 'Payment sheet retry re-sent trial_started'], ['Not affected', 'iOS; the control arm; billing (no one was charged twice)'], ['Status', 'Fix in review, ships next week'], ['Analytics advice', `Exclude Android rows from day ${BUG_FROM} onwards in both arms`]] },
      ],
    },
  ],
};

const r = (n: number, d = 4) => Math.round(n * 10 ** d) / 10 ** d;

export const DS_JOB_SIM = jobSimulation({
  testId: 'test-sim-ds-01',
  questionId: 'ds-sim-desk',
  role: 'Data Scientist',
  company: 'Lumen',
  day: 'Thursday at Lumen',
  description:
    'A morning as a product data scientist, in five timed parts on a full desktop: read an onboarding A/B test (conversion, uplift and a z-test, by formula); redo it when engineering finds a tracking fault that changes the answer; give Finance an honest forecast, choose between two churn models, test whether the effect holds, and answer a product manager who wants to ship on an early peek; then write it up for the Head of Product. 40 minutes.',
  skillsTested: ['A/B Testing', 'Statistics', 'Model Evaluation', 'Data Quality', 'Spreadsheets', 'Written Communication', 'Product Judgement'],
  roles: ['Data Scientist'],
  category: 'Data Science',
  scenario: `You're Robin Hale, a data scientist at Lumen, a fitness app with a free trial. It's Thursday morning.

Your work computer has Mail, the Spreadsheet (the onboarding experiment's daily results), the Browser (the company wiki), Files and an AI assistant.`,
  briefing: `You're Robin Hale, a data scientist at Lumen, a fitness app. New users can start a free trial; the onboarding experiment ONB-07 has just finished its 14 days. It's 9:30 on Thursday, and the product review is at 12.

Your manager: Dan Okoro, Head of Product.
Your tools: Mail, the Spreadsheet (onb07_experiment.xlsx: daily_results, and Results and Models sheets to fill in), the Browser (the wiki: the experiment's brief and the incident log), Files and an AI assistant.`,
  briefs: {
    core: 'Read Dan’s email and the experiment brief on the wiki. On the Results sheet, fill in the “As logged” column (B2 to B6) by formula: each arm’s trial conversion, the uplift, the z-test and Yes or No.',
    curveball: 'Engineering has found a tracking fault. Read Kai’s email and fill in the “Corrected” column (C2 to C6) as he advises.',
    juggling: 'Mina needs a churn model: work out precision and recall on the Models sheet, check what each model uses, and reply. Ellen needs a number (Results C8) and a line on how far to rely on it. Priya wants to ship. Check whether the effect holds (Results C10 and C11, corrected data), then reply to Priya with your answer and why.',
    report: 'Email Dan your write-up for the product review: the result, how sure you are and why, what went wrong with the data, and what you recommend.',
  },
  partMinutes: { core: 10, curveball: 6, juggling: 13, report: 6 },
  desktop: DESKTOP,
  checks: [
    ['core', 'Read the experiment brief', `visited:${WIKI}/experiments/onb-07`, 'true'],
    ['core', 'Each arm’s conversion, as logged', 'sheet:=ROUND(Results!B2,4)&" / "&ROUND(Results!B3,4)', `${r(AS_LOGGED.pc)} / ${r(AS_LOGGED.pt)}`],
    ['core', 'The uplift, as logged', 'sheet:=ROUND(Results!B4,4)', String(r(AS_LOGGED.uplift))],
    ['core', 'The z-score, as logged (pooled two-proportion test)', 'sheet:=ROUND(Results!B5,1)', String(r(AS_LOGGED.z, 1))],
    ['core', 'Significant as logged', 'sheet:=Results!B6', AS_LOGGED.significant ? 'Yes' : 'No'],
    ['core', 'Worked out by formula', 'sheet:=AND(ISFORMULA(Results!B2),ISFORMULA(Results!B3),ISFORMULA(Results!B5))', 'TRUE'],
    ['curveball', 'Corrected conversion, without the faulty Android days in either arm', 'sheet:=ROUND(Results!C2,4)&" / "&ROUND(Results!C3,4)', `${r(CORRECTED.pc)} / ${r(CORRECTED.pt)}`],
    ['curveball', 'Corrected uplift and z-score', 'sheet:=ROUND(Results!C4,4)&" / "&ROUND(Results!C5,1)', `${r(CORRECTED.uplift)} / ${r(CORRECTED.z, 1)}`],
    ['curveball', 'Corrected: not significant', 'sheet:=Results!C6', CORRECTED.significant ? 'Yes' : 'No'],
    ['juggling', 'Finance’s forecast uses the corrected uplift', 'sheet:=ROUND(Results!C8,0)', String(Math.round(CORRECTED.uplift * NEW_USERS_A_WEEK))],
    ['juggling', 'The note to Ellen', `mail:${FINANCE}`, {
      rubric: [
        `Gives the number from the corrected uplift: about ${Math.round(CORRECTED.uplift * NEW_USERS_A_WEEK)} extra trials a week at 20,000 new users`,
        'Says not to rely on it: the corrected uplift isn’t significant, so the true effect could be zero, and it was gone by week 2',
        'Advises leaving it out of the forecast (or showing zero as the base case) until a clean re-run',
      ],
    }],
    ['juggling', 'Churn models: precision', 'sheet:=ROUND(IF(Models!B7>1,Models!B7/100,Models!B7),2)&" / "&ROUND(IF(Models!C7>1,Models!C7/100,Models!C7),2)', '0.6 / 0.9'],
    ['juggling', 'Churn models: recall', 'sheet:=ROUND(IF(Models!B8>1,Models!B8/100,Models!B8),2)&" / "&ROUND(IF(Models!C8>1,Models!C8/100,Models!C8),2)', '0.7 / 0.9'],
    ['juggling', 'The model for Mina', `mail:${MINA}`, {
      rubric: [
        'Recommends Model A for Monday, not B, clearly',
        'Says why B only looks better: it uses the exit survey, which is answered after someone has cancelled, so its scores can’t be repeated on people who haven’t cancelled yet (data leakage)',
        'Says what A means in practice: 6 in 10 of the people it picks would really cancel, and it finds 7 in 10 of those who do',
        'Gives a next step: rebuild B without the exit survey and test it again, or hold back a group with no offer to see whether the offer works',
      ],
    }],
    ['juggling', 'Week 1 and week 2 uplift on the corrected data', 'sheet:=ROUND(Results!C10,4)&" / "&ROUND(Results!C11,4)', `${r(WEEK1.uplift)} / ${r(WEEK2.uplift)}`],
    ['juggling', 'The answer to Priya', `mail:${PRIYA}`, {
      rubric: [
        'Doesn’t confirm a win: on the corrected data the uplift isn’t significant (z well under 1.96), so the decision rule says don’t ship it as a proven win',
        'Explains why the day-7 look misled: the Android tracking fault inflated the new arm, and stopping on an early peek raises the chance of a false win',
        `Says the effect didn’t hold: about ${pts(WEEK1.uplift)} in week 1 and ${pts(WEEK2.uplift)} in week 2, which may be a novelty effect or just noise`,
        'Offers a way forward: re-run (or extend) the test once the fault is fixed, with a planned sample size, and is kind about the team’s work',
      ],
    }],
    ['report', 'The write-up for Dan', `mail:${DAN}`, {
      rubric: [
        `Leads with the answer: as logged the new onboarding looked like a significant win (${pts(AS_LOGGED.uplift)} uplift, z ≈ ${AS_LOGGED.z.toFixed(1)}), but on the corrected data the uplift is ${pts(CORRECTED.uplift)} with z ≈ ${CORRECTED.z.toFixed(1)}: not significant`,
        'Explains the data fault plainly: the new onboarding double-counted trials on Android from day 6, so those rows were left out of both arms',
        'Flags that the effect fades from week 1 to week 2 (perhaps novelty, though each week alone is too small to be sure), so even the small corrected uplift may not last',
        `Recommends: don’t ship on this test; fix the tracking and re-run with a planned sample size; and tells Finance not to forecast extra trials from it (about ${Math.round(CORRECTED.uplift * NEW_USERS_A_WEEK)} a week as the best estimate, and not significant)`,
      ],
    }],
  ],
});
