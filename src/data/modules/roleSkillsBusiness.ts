import { AssessmentTest } from '../../types';
import { toCsv } from '../../lib/csv';
import { workbookStarter } from '../../lib/spreadsheet';
import { choice, match, multi, order, short, written } from '../questionKit';
import { round2, seeded, sum } from '../simulationKit';
import { questionSet } from './daSets';
import { Workplace, mailFrom, skillTask, skillTest } from './roleSkillKit';

/**
 * Skills tests for the business roles (see roleSkillKit.ts). Business analysts, financial analysts and marketers each
 * build a dashboard and explain it, as those jobs do.
 */

const shown = (pairs: (readonly [string, number])[]) => pairs.map(([l, v]) => `${l} ${v}`).join(', ');
const group = <T,>(rows: T[], key: (r: T) => string, value: (rs: T[]) => number) =>
  [...new Set(rows.map(key))].map((k) => [k, round2(value(rows.filter((r) => key(r) === k)))] as const);
const largest = (pairs: (readonly [string, number])[]) => [...pairs].sort((a, b) => b[1] - a[1]);

// ====================================================================================================================
// Business Analyst: process data and requirements
// ====================================================================================================================

const COUNCIL: Workplace = {
  company: 'Fairlea Council',
  role: 'Business Analyst',
  me: 'you@fairlea.example',
  time: 'Mon 09:00',
  brief: 'Fairlea Council issues parking permits to residents. People complain that it takes too long. You’re the business analyst finding out why, and what should change.',
  people: [
    { name: 'Joan Amadi', role: 'Head of Customer Services', email: 'joan.amadi@fairlea.example' },
    { name: 'Rhys Cole', role: 'Permit Team Leader', email: 'rhys.cole@fairlea.example' },
  ],
};
const PERMIT_FILE = 'permit_applications.csv';
const PERMITS = (() => {
  const rand = seeded(4107);
  return Array.from({ length: 180 }, (_, i) => {
    const r = rand();
    const channel = r < 0.5 ? 'Online' : r < 0.75 ? 'Phone' : 'Paper';
    const back = rand() < (channel === 'Online' ? 0.18 : channel === 'Phone' ? 0.3 : 0.55);
    const why = rand();
    const reason = !back ? 'None' : why < 0.62 ? 'No proof of address' : why < 0.85 ? 'Wrong fee' : 'No signature';
    const days = Math.round({ Online: 3, Phone: 5, Paper: 9 }[channel]! + rand() * 3 + (back ? 9 + rand() * 4 : 0));
    return { ref: `P-${3001 + i}`, month: ['2026-09', '2026-10', '2026-11'][Math.floor(i / 60)], channel, back: back ? 'Yes' : 'No', reason, days };
  });
})();
const mean = (rs: typeof PERMITS) => sum(rs.map((r) => r.days)) / rs.length;
const BACK = PERMITS.filter((p) => p.back === 'Yes');
const REASONS = largest(group(BACK, (p) => p.reason, (rs) => rs.length));
const BY_CHANNEL = largest(group(PERMITS, (p) => p.channel, mean));
const BY_BACK = largest(group(PERMITS, (p) => p.back, mean));

const BA_TEST = skillTest({
  id: 'test-ba-process',
  skill: 'Process Data & Requirements',
  field: 'Business Analysis',
  role: 'Business Analyst',
  category: 'Consulting',
  description: 'Two question sets (reading a process, clear requirements), then two tasks: build a dashboard that shows where a slow process loses its time and explain it to a director; then rank what people ask for and write a story a team can build and test.',
  skillsTested: ['Process Analysis', 'Dashboards', 'Requirements', 'Prioritisation', 'User Stories'],
  at: COUNCIL,
  sets: [
    ...questionSet('ba-pr-s1', 'Reading a Process', 'How a permit is issued', `Step                         Who          Work     Waiting before it
1. Open the application      Post room    2 min    1 day
2. Check the documents       Permit team  6 min    3 days
3. Take the payment          Finance      3 min    2 days
4. Print and post            Post room    4 min    1 day

If a document is missing, it goes back to the resident and starts again at step 1.`, [
      short('ba-pr-s1-a', 'Real Work', 'How many minutes of work does one permit take, when nothing is missing?', ['15', '15 minutes', '15 min', '15 mins']),
      choice('ba-pr-s1-b', 'Where the Time Goes', 'A permit takes about a week. What’s the best way to speed it up?', ['Cut the waiting between teams', 'Ask everyone to work faster', 'Hire someone for step 4', 'Buy a faster printer'], 0),
      multi('ba-pr-s1-c', 'Fix the Cause', 'Which would tackle missing documents at the cause? Tick all that apply.', ['An online form that can’t be sent without the document', 'A clear list of what’s needed before people start', 'A second person to send applications back', 'A stricter letter to residents'], [0, 1]),
      written('ba-pr-s1-d', 'Three Questions', 'You’re about to interview the permit team. Write three questions that would show you what really happens, not what should.', ['Open questions about real cases, such as talking through the last application they dealt with', 'Asks what goes wrong or what they do when it does', 'Asks for evidence or numbers, such as how often, how long or where it’s recorded'], '1. Talk me through the last application you handled, from opening it to posting the permit. 2. What makes you send one back, and what happens to it then? 3. How often did that happen last month, and where would I see it recorded?'),
    ]),
    ...questionSet('ba-pr-s2', 'What They Need', 'Notes from a workshop', `"We need an app." (Head of Customer Services)
"I never know if you've got my form." (Resident)
"The system must keep payment records for seven years." (Finance)
"Half my day is people asking where their permit is." (Call handler)`, [
      choice('ba-pr-s2-a', 'We Need an App', 'What’s the best reply to “We need an app”?', ['“What would people be able to do that they can’t today?”', '“Which phones should it work on?”', '“I’ll write that down as a requirement”', '“Apps are expensive”'], 0),
      choice('ba-pr-s2-b', 'One Need, Two People', 'Which need do the resident and the call handler share?', ['Knowing how far an application has got', 'An app', 'A faster payment', 'Longer phone hours'], 0),
      match('ba-pr-s2-c', 'Name It', 'Match each to what it is.', [['Keep payments for seven years', 'A legal rule'], ['See how far my application has got', 'A user need'], ['We need an app', 'A solution, not a need'], ['Permits in 3 days, not 7', 'A measure of success']]),
      written('ba-pr-s2-d', 'Make It Testable', 'Write one acceptance criterion for “residents can see how far their application has got”. Use given, when, then.', ['Uses given, when and then', 'Names what the resident does and exactly what they see, such as the stage and the date', 'Could be passed or failed by a tester'], 'Given I have applied and have my reference number, when I enter it on the permits page, then I see its stage (received, being checked, paid or posted) and the date it got there.'),
    ]),
  ],
  tasks: [
    skillTask(COUNCIL, {
      id: 'ba-pr-t1',
      title: 'Why Permits Take So Long',
      minutes: 7,
      apps: ['bi'],
      prompt: `Joan wants to see where the time goes. Build three visuals in BI from ${PERMIT_FILE}, each with exactly the title shown, then explain them. Days is how long an application took; Sent back is Yes when something was missing.

Q1. Average days by channel: bars or columns, the average of Days for each Channel, slowest first.
Q2. Average days by sent back: the average of Days for Sent back Yes and No, slowest first.
Q3. Reasons sent back: how many applications for each Reason, only those with Sent back Yes, most common first.
Q4. Email Joan (joan.amadi@fairlea.example): what the dashboard shows, and the one change you'd make first.`,
      files: [{ name: PERMIT_FILE, content: toCsv([['Ref', 'Month', 'Channel', 'Sent back', 'Reason', 'Days'], ...PERMITS.map((p) => [p.ref, p.month, p.channel, p.back, p.reason, p.days])]) }],
      work: { bi: { name: 'Parking permits' } },
      inbox: [mailFrom(COUNCIL, 'Joan Amadi', 'm1', 'Mon 08:44', 'Permits', `Morning,

Everyone has a theory about why permits are slow. Mine is that the team needs two more people. Before I ask for the money, show me what the last three months say. A small dashboard and a few plain lines, please.

Joan`)],
      checks: [
        [1, 'Average days for each channel, slowest first', 'chartdata:Average days by channel', shown(BY_CHANNEL)],
        [2, 'Average days when sent back, and when not', 'chartdata:Average days by sent back', shown(BY_BACK)],
        [3, 'Why applications are sent back, most common first', 'chartdata:Reasons sent back', shown(REASONS)],
        [4, 'The dashboard explained', 'mail:joan.amadi@fairlea.example', [
          `Being sent back is what costs the time: about ${Math.round(BY_BACK[0][1])} days instead of ${Math.round(BY_BACK[1][1])}`,
          `The commonest reason is no proof of address: ${REASONS[0][1]} of ${BACK.length} sent back`,
          'Paper is the slowest channel and online the fastest',
          'Recommends a first change that follows from it, such as asking for proof of address before an application can be sent',
          'Answers Joan’s idea: the data doesn’t show that more people would fix it',
        ]],
      ],
    }),
    skillTask(COUNCIL, {
      id: 'ba-pr-t2',
      title: 'What Gets Built First',
      apps: ['board'],
      prompt: `The team can build about half of this by spring. The requests are on the board; what we know about each is in Rhys's email.

Q1. Set the priority of PER-1 to PER-4: one Highest, one High and two Low.
Q2. Add a story (type Story) for a resident finding out how far their application has got, with who, what and why.
Q3. Give it at least two acceptance criteria that can be tested, one of them for a reference number that doesn't exist.
Q4. Reply to Rhys (rhys.cole@fairlea.example): what comes first and why, and what waits.`,
      work: {
        board: {
          boards: [
            {
              id: 'per', name: 'Permits online', style: 'jira', key: 'PER', statuses: ['Backlog', 'Ready', 'Done'], people: ['You', 'Rhys Cole'],
              items: [
                { id: 'PER-1', title: 'Upload proof of address before sending', status: 'Backlog', type: 'Story', priority: 'Medium', owner: 'You' },
                { id: 'PER-2', title: 'Choose a colour for the permit', status: 'Backlog', type: 'Story', priority: 'Medium', owner: 'You' },
                { id: 'PER-3', title: 'Keep payment records for seven years', status: 'Backlog', type: 'Story', priority: 'Medium', owner: 'You' },
                { id: 'PER-4', title: 'Sign in with a fingerprint', status: 'Backlog', type: 'Story', priority: 'Medium', owner: 'You' },
              ],
            },
          ],
        },
      },
      inbox: [mailFrom(COUNCIL, 'Rhys Cole', 'm1', 'Mon 08:58', 'The wish list', `Hi, here's what I know:

- PER-3, payment records: it's the law. We can't take a single payment online without it.
- PER-1, proof of address: the biggest cause of delay. Everything else works without it, just slowly.
- PER-2, permit colours: two councillors love it.
- PER-4, fingerprints: nice, but passwords work.

One more isn't on the board: about 40 calls a day are people asking where their permit is. Everyone gets a reference number like P-3001.

I'd start with the colours, they're quick and people will notice. You?

Rhys`)],
      checks: [
        [1, 'The legal one is first', 'item:per:PER-3:priority', 'Highest'],
        [1, 'then the biggest cause of delay', 'item:per:PER-1:priority', 'High'],
        [1, 'The nice extras wait', 'item:per:PER-2:priority', 'Low|Lowest'],
        [1, 'Fingerprints too', 'item:per:PER-4:priority', 'Low|Lowest'],
        [2, 'The story', 'newitems:per:Story', ['As a resident, I want to see how far my application has got, so that I don’t have to phone', 'It’s about the need, not a design or a technology']],
        [3, 'Its acceptance criteria', 'newitems:per:Story', ['Given a real reference number, when I enter it, then I see the stage and its date', 'Given a reference number that doesn’t exist, then a clear message says so and what to do next']],
        [4, 'The reply to Rhys', 'mail:rhys.cole@fairlea.example', ['Payment records come first: it’s the law, and nothing can go live without it', 'Proof of address is next, as it’s the biggest cause of delay', 'Colours and fingerprints wait, said politely and with the reason', 'Tracking an application has been added, to cut 40 calls a day']],
      ],
    }),
  ],
});

// ====================================================================================================================
// Project Manager: plans and risks
// ====================================================================================================================

const CLINIC_MOVE: Workplace = {
  company: 'Hartley Vets',
  role: 'Project Manager',
  me: 'you@hartleyvets.example',
  time: 'Wed 09:00',
  brief: 'Hartley Vets is opening a new booking website. You’re the project manager: the plan, the risks and telling people where things stand.',
  people: [
    { name: 'Grete Lund', role: 'Owner, project sponsor', email: 'grete.lund@hartleyvets.example' },
    { name: 'Owen Pryce', role: 'Web Developer', email: 'owen.pryce@hartleyvets.example' },
    { name: 'Mina Sato', role: 'Practice Manager', email: 'mina.sato@hartleyvets.example' },
  ],
};
const PM_TEST = skillTest({
  id: 'test-pm-planning',
  skill: 'Planning & Risk',
  field: 'Project Management',
  role: 'Project Manager',
  category: 'Project Management',
  description: 'Two question sets (money and progress, people and scope), then two tasks: build a schedule with its slack and test what a delay does; then turn a morning’s news into an honest project board, a risk and a status report.',
  skillsTested: ['Scheduling', 'Critical Path', 'Risk Management', 'Budget Tracking', 'Status Reporting'],
  at: CLINIC_MOVE,
  sets: [
    ...questionSet('pm-pl-s1', 'Money and Progress', 'Project so far', `Budget: £60,000 for 10 weeks of work.

End of week 5:
• Planned to be 50% done
• Really 40% done
• Spent £33,000`, [
      short('pm-pl-s1-a', 'What the Work Is Worth', 'What is the work done so far worth, in pounds? (40% of the budget.)', ['24000', '24,000', '£24,000', '£24000', '24k', '£24k']),
      choice('pm-pl-s1-b', 'Where It Stands', 'How is the project doing?', ['Behind schedule and over budget', 'Behind schedule but under budget', 'Ahead of schedule but over budget', 'On track: half the budget is left'], 0),
      short('pm-pl-s1-c', 'At This Rate', 'If the rest costs as much for each percent as so far, what will the whole project cost, in pounds?', ['82500', '82,500', '£82,500', '£82500', '82.5k', '£82.5k']),
      written('pm-pl-s1-d', 'Telling the Sponsor', 'Write the two or three sentences you’d send the sponsor today.', ['States it plainly: 40% done against 50% planned, with £33,000 spent', 'Gives the forecast: about £82,500 against £60,000 if nothing changes', 'Offers choices or a next step, such as cutting scope, more time or more money, with a date to decide'], 'We’re behind and over: 40% done against 50% planned, with £33,000 spent. If nothing changes we’ll finish near £82,500, not £60,000. I’ll bring you three options by Friday: cut features, extend, or add budget.'),
    ]),
    ...questionSet('pm-pl-s2', 'People and Scope', 'This week', `• The sponsor asks for one more feature, "only small"
• A supplier says "it should be fine for the 14th"
• Two team members disagree about who approves the text
• The team says everything is "90% done", for the third week running`, [
      choice('pm-pl-s2-a', '“Only Small”', 'What do you do with the sponsor’s request?', ['Find out what it does to time, cost and quality, then let them choose', 'Add it: they’re the sponsor', 'Refuse it: scope is fixed', 'Ask the team to do it in the evenings'], 0),
      choice('pm-pl-s2-b', 'It Should Be Fine', 'What’s the best answer to the supplier?', ['“What’s left to do, and what could stop it?”', '“Great, thanks”', '“It must be there on the 14th”', '“Can you do the 10th?”'], 0),
      match('pm-pl-s2-c', 'Which List', 'Match each to where it belongs.', [['The supplier might be late', 'Risk'], ['The supplier is late', 'Issue'], ['We’re counting on the clinic closing on Sunday', 'Assumption'], ['Testing can’t start before the build ends', 'Dependency']]),
      written('pm-pl-s2-d', 'Still 90%', 'How would you find out how much is really left?', ['Breaks the work into small pieces that are either finished or not', 'Asks what’s left and how long each piece will take, not a percentage', 'Asks to see it working, or what’s in the way'], 'I’d drop percentages. We’d list what’s left in pieces of a day or two, each finished or not finished, with an estimate and an owner. Then I’d ask to see the finished pieces working and ask what’s blocking the rest.'),
    ]),
  ],
  tasks: [
    skillTask(CLINIC_MOVE, {
      id: 'pm-pl-t1',
      title: 'Build the Schedule',
      apps: ['sheet'],
      prompt: `The Plan sheet lists the work, in working days. Work starts on day 1. A task starts the day after the last task it waits for finishes, and finishes on Start + Days - 1. Use formulas.

Q1. Fill in Start and Finish for every task.
Q2. Fill in Slack: how many days each task could slip without moving the launch.
Q3. On What if: Owen says Build will take 4 days longer. Which day would we launch (B2)?
Q4. Instead, only Content takes 2 days longer. Which day would we launch (B3)?`,
      workbook: workbookStarter([
        { name: 'Plan', rows: [['Task', 'Waits for', 'Days', 'Start', 'Finish', 'Slack'], ['Design', '-', 5], ['Content', 'Design', 8], ['Build', 'Design', 10], ['Testing', 'Content and Build', 4], ['Staff training', 'Build', 3], ['Launch', 'Testing and Staff training', 1]] },
        { name: 'What if', rows: [['If', 'Launch day'], ['Build takes 4 days longer', ''], ['Content takes 2 days longer', '']] },
      ]),
      workbookName: 'booking_site_plan.xlsx',
      inbox: [mailFrom(CLINIC_MOVE, 'Grete Lund', 'm1', 'Wed 08:40', 'When do we launch?', `Morning,

I'd like to print the launch day on our Christmas cards. Which day is it, how sure are we, and which jobs do I need to worry about?

Grete`)],
      checks: [
        [1, 'Every start', 'sheet:=Plan!D2&" "&Plan!D3&" "&Plan!D4&" "&Plan!D5&" "&Plan!D6&" "&Plan!D7', '1 6 6 16 16 20'],
        [1, 'Every finish', 'sheet:=Plan!E2&" "&Plan!E3&" "&Plan!E4&" "&Plan!E5&" "&Plan!E6&" "&Plan!E7', '5 13 15 19 18 20'],
        [1, 'By formula', 'sheet:=AND(ISFORMULA(Plan!D5),ISFORMULA(Plan!E5))', 'TRUE'],
        [2, 'Content can slip 2 days', 'sheet:=Plan!F3', '2'],
        [2, 'Staff training 1', 'sheet:=Plan!F6', '1'],
        [2, 'and the rest not at all', "sheet:=IF(COUNT(Plan!F2,Plan!F4,Plan!F5,Plan!F7)=4,Plan!F2+Plan!F4+Plan!F5+Plan!F7,\"\")", '0'],
        [3, 'A longer Build moves the launch', "sheet:='What if'!B2", '24'],
        [4, 'A longer Content doesn’t: it has the slack', "sheet:='What if'!B3", '20'],
      ],
    }),
    skillTask(CLINIC_MOVE, {
      id: 'pm-pl-t2',
      title: 'An Honest Status Report',
      apps: ['board'],
      prompt: `Three emails arrived this morning. The launch is on Friday 27 November.

Q1. Update each task's status on the board, to match what people have told you.
Q2. Add the new risk to the board (type Risk): what might happen, what it would do, and what you'll do about it.
Q3. Email Grete (grete.lund@hartleyvets.example) a status report. Start with whether the launch date is safe.
Q4. In it, ask Grete for the one decision you need, with a date.`,
      work: {
        board: {
          boards: [
            {
              id: 'site', name: 'Booking website', style: 'monday', statuses: ['Not started', 'On track', 'At risk', 'Blocked', 'Done'], people: ['You', 'Owen Pryce', 'Mina Sato'],
              items: [
                { id: 'W-1', title: 'Booking form', status: 'On track', type: 'Task', owner: 'Owen Pryce', due: '18 Nov', priority: 'High' },
                { id: 'W-2', title: 'Card payments', status: 'On track', type: 'Task', owner: 'Owen Pryce', due: '20 Nov', priority: 'High' },
                { id: 'W-3', title: 'Staff training', status: 'On track', type: 'Task', owner: 'Mina Sato', due: '24 Nov', priority: 'Medium' },
              ],
            },
          ],
        },
      },
      inbox: [
        mailFrom(CLINIC_MOVE, 'Owen Pryce', 'm1', 'Wed 08:31', 'Update', `Hi, the booking form is finished and tested.

Payments: I can't do anything until the bank approves our account. They want a form signed by the owner. Once they have it, they take 5 working days, and I need 1 day after that. If it's signed by this Friday (13 November) we're fine for the 27th. If not, we could launch with "pay at the clinic".

Owen`),
        mailFrom(CLINIC_MOVE, 'Mina Sato', 'm2', 'Wed 08:47', 'Training', `Training is booked for the 24th and everyone's coming. All good.

One thing: two of our four receptionists have a cough and one is off already. If they're all ill in launch week, there's nobody to answer questions about the new site.

Mina`),
      ],
      checks: [
        [1, 'The booking form is done', 'item:site:W-1:status', 'Done'],
        [1, 'Payments are blocked, not on track', 'item:site:W-2:status', 'Blocked'],
        [2, 'The risk', 'newitems:site:Risk', ['What might happen: several receptionists are ill in launch week', 'What it would do: nobody to answer questions about the new site', 'What will be done, such as training someone else, temporary cover or help from another person']],
        [3, 'The status report', 'mail:grete.lund@hartleyvets.example', ['Opens with the answer: the 27 November launch is at risk, and safe only if the bank’s form is signed by Friday 13 November', 'Says what’s done and on track: the booking form is finished, and training is booked for the 24th', 'Mentions the risk of receptionists being ill, and what’s planned', 'Short and plain']],
        [4, 'The decision', 'mail:grete.lund@hartleyvets.example', ['Asks Grete to sign the bank’s form by Friday 13 November', 'Gives the fallback: launch with pay at the clinic if it’s late']],
      ],
    }),
  ],
});

// ====================================================================================================================
// Financial Analyst: forecasts, and a dashboard explained
// ====================================================================================================================

const BIKES: Workplace = {
  company: 'Halden Bikes',
  role: 'Financial Analyst',
  me: 'you@haldenbikes.example',
  time: 'Tue 09:00',
  brief: 'Halden Bikes makes and sells city bikes. You’re the financial analyst: forecasts, budgets and explaining the numbers to people who run the business.',
  people: [
    { name: 'Paula Reyes', role: 'Finance Director', email: 'paula.reyes@haldenbikes.example' },
    { name: 'Kofi Mensah', role: 'Workshop Manager', email: 'kofi.mensah@haldenbikes.example' },
  ],
};
const COST_FILE = 'department_costs.csv';
const COST_ROWS: [string, string, number, number][] = (
  [
    ['Workshop', [41000, 41000, 41000, 42000, 42000, 42000], [40800, 41300, 41100, 42900, 61500, 43100]],
    ['Marketing', [18000, 18000, 18000, 20000, 20000, 20000], [18100, 17900, 18200, 23400, 24100, 25200]],
    ['Shops', [36000, 36000, 36000, 36000, 36000, 36000], [36200, 35700, 36100, 35800, 36300, 36100]],
    ['Office', [15000, 15000, 15000, 15000, 15000, 15000], [14900, 15200, 14800, 14100, 13900, 13700]],
  ] as [string, number[], number[]][]
).flatMap(([d, budget, actual]) => budget.map((b, i) => [`2026-0${i + 4}`, d, b, actual[i]] as [string, string, number, number]));
const Q3_ROWS = COST_ROWS.filter((r) => r[0] >= '2026-07');
const OVER = largest(group(Q3_ROWS, (r) => r[1], (rs) => sum(rs.map((r) => r[3] - r[2]))));
const SPEND = group(COST_ROWS, (r) => r[0], (rs) => sum(rs.map((r) => r[3])));
const Q3_OVER = sum(OVER.map((o) => o[1]));

const FA_TEST = skillTest({
  id: 'test-fa-forecasting',
  skill: 'Forecasting & Dashboards',
  field: 'Financial Analysis',
  role: 'Financial Analyst',
  category: 'Finance',
  description: 'Two question sets (reading a profit and loss, is it worth it), then two tasks: build a quarter’s forecast that moves when its assumptions do; then build a costs dashboard and explain what’s a one-off and what isn’t.',
  skillsTested: ['Forecasting', 'Spreadsheet Modelling', 'Dashboards', 'Variance Analysis', 'Commentary Writing'],
  at: BIKES,
  sets: [
    ...questionSet('fa-fc-s1', 'Reading the Numbers', 'Profit and loss, £000', `                    2025    2024
Sales                800     700
Cost of sales        520     420
Gross profit         280     280
Overheads            200     190
Operating profit      80      90

Customers owe us £120,000 at the end of 2025 (£70,000 a year earlier).`, [
      short('fa-fc-s1-a', 'Gross Margin', 'What is 2025’s gross margin, in percent?', ['35', '35%', '35 %', '35 percent']),
      choice('fa-fc-s1-b', 'More Sales, Less Profit', 'Sales rose by £100,000. Why did profit fall?', ['Cost of sales rose as much as sales, and overheads rose too', 'Overheads doubled', 'Fewer bikes were sold', 'Customers paid late'], 0),
      choice('fa-fc-s1-c', 'Where’s the Cash', 'What does the rise in what customers owe do to cash?', ['It takes £50,000 out: sales made but not yet paid', 'It adds £50,000', 'Nothing: cash and profit are the same', 'It lowers profit by £50,000'], 0),
      written('fa-fc-s1-d', 'In Two Sentences', 'Explain 2025 to a shop manager who has never read a profit and loss.', ['Says sales grew but each sale made less: costs rose as fast as sales', 'Says profit fell from £90,000 to £80,000', 'No jargon, or explains it'], 'We sold £100,000 more than last year, but what we sold cost us £100,000 more to make, so we earned nothing extra from it. Our running costs went up a little too, so we ended with £80,000 profit instead of £90,000.'),
    ]),
    ...questionSet('fa-fc-s2', 'Is It Worth It', 'A new paint line', `Cost today: £50,000
Saves £15,000 a year for 5 years
We use a 10% discount rate. £1 a year for 5 years is worth £3.79 today.`, [
      short('fa-fc-s2-a', 'Payback', 'How many years until it has paid for itself? (One decimal place.)', ['3.3', '3.3 years', '3.33']),
      short('fa-fc-s2-b', 'Net Present Value', 'What is its net present value, in pounds? (£15,000 x 3.79, less the cost.)', ['6850', '6,850', '£6,850', '£6850']),
      choice('fa-fc-s2-c', 'What That Means', 'The net present value is above zero. What does that say?', ['It earns more than the 10% we ask for', 'It pays back in under a year', 'It has no risk', 'It makes £6,850 a year'], 0),
      multi('fa-fc-s2-d', 'Before Saying Yes', 'What would you check first? Tick all that apply.', ['Where the £15,000 saving comes from', 'What happens if it saves only £12,000', 'Whether there’s cash for it now', 'What colour the paint is'], [0, 1, 2]),
    ]),
  ],
  tasks: [
    skillTask(BIKES, {
      id: 'fa-fc-t1',
      title: 'Forecast the Last Quarter',
      apps: ['sheet'],
      prompt: `Build October to December on the Forecast sheet, from the Assumptions sheet. Use formulas that point at the assumptions, so the forecast moves when they do.

Q1. Sales: each month grows by the monthly growth on the month before. September's actual is in column B.
Q2. Gross profit, overheads and operating profit for each month. The one-off cost falls in December, in overheads.
Q3. On Answers: the quarter's operating profit (B2), and what it would be if the gross margin were 37% (B3).
Q4. On Answers: the sales a normal month needs to break even, with no one-off cost and the 40% margin (B4).`,
      workbook: workbookStarter([
        { name: 'Assumptions', rows: [['Assumption', 'Value'], ['Monthly sales growth', 0.02], ['Gross margin', 0.4], ['Overheads each month (£)', 52000], ['One-off cost in December (£)', 6000]] },
        { name: 'Forecast', rows: [['£', 'Sep (actual)', 'Oct', 'Nov', 'Dec'], ['Sales', 200000], ['Gross profit', 80000], ['Overheads', 52000], ['Operating profit', 28000]] },
        { name: 'Answers', rows: [['Question', 'Answer (£)'], ['Operating profit, October to December', ''], ['The same, with a gross margin of 37%', ''], ['Sales needed to break even in a normal month', '']] },
      ]),
      workbookName: 'q4_forecast.xlsx',
      inbox: [mailFrom(BIKES, 'Paula Reyes', 'm1', 'Tue 08:36', 'Q4 forecast', `Morning,

I need the last quarter's forecast. The assumptions are agreed. I'll change them while I'm talking to the bank, so please link everything: no typed-in answers.

The £6,000 in December is moving the paint shop. It won't happen again.

Paula`)],
      checks: [
        [1, 'December’s sales', 'sheet:=ROUND(Forecast!E2,0)', '212242'],
        [1, 'linked to the growth assumption', 'sheet:=AND(ISFORMULA(Forecast!C2),ISFORMULA(Forecast!D2),ISFORMULA(Forecast!E2))', 'TRUE'],
        [2, 'October’s operating profit', 'sheet:=ROUND(Forecast!C5,0)', '29600'],
        [2, 'December’s, with the one-off', 'sheet:=ROUND(Forecast!E5,0)', '26897'],
        [3, 'The quarter’s operating profit', 'sheet:=ROUND(Answers!B2,0)', '87729'],
        [3, 'and at 37%', 'sheet:=ROUND(Answers!B3,0)', '68999'],
        [4, 'Break-even sales', 'sheet:=ROUND(Answers!B4,0)', '130000'],
      ],
    }),
    skillTask(BIKES, {
      id: 'fa-fc-t2',
      title: 'A Costs Dashboard, Explained',
      minutes: 7,
      apps: ['bi'],
      prompt: `Paula wants to see where costs went over budget from July to September. Build two visuals in BI from ${COST_FILE}, titled exactly as shown, then explain them. The Over column is actual cost minus budget.

Q1. Spend by month: a line, the sum of Actual for April to September, in date order.
Q2. Over budget by department: bars or columns, the sum of Over for 2026-07, 2026-08 and 2026-09 only, largest first.
Q3. Email Paula (paula.reyes@haldenbikes.example): how far over we are, and which departments did it. Use Kofi's email.
Q4. In the same email, say which overspend will happen again and which won't, and what you'd do.`,
      files: [{ name: COST_FILE, content: toCsv([['Month', 'Department', 'Budget', 'Actual', 'Over'], ...COST_ROWS.map(([m, d, b, a]) => [m, d, b, a, a - b])]) }],
      work: { bi: { name: 'Halden costs' } },
      inbox: [
        mailFrom(BIKES, 'Paula Reyes', 'm1', 'Tue 08:50', 'Costs, July to September', `The board will ask why costs jumped in August, and whether to freeze the workshop's spending. A small dashboard and a short note, please. I need to know what's a one-off and what isn't.

Paula`),
        mailFrom(BIKES, 'Kofi Mensah', 'm2', 'Mon 16:20', 'August', `Hi, before anyone asks: the spray booth failed its safety check in August and we had to replace the filters and motor, £18,900. It's good for ten years now. Otherwise the workshop is about where it should be.

Kofi`),
      ],
      checks: [
        [1, 'Spend for each month, in order', 'chartdata:Spend by month', shown(SPEND)],
        [1, 'as a line', 'chartkind:Spend by month', 'line'],
        [2, 'Overspend by department, July to September, largest first', 'chartdata:Over budget by department', shown(OVER)],
        [3, 'How far over, and who', 'mail:paula.reyes@haldenbikes.example', [`Total: about £${Q3_OVER.toLocaleString('en-GB')} over budget from July to September`, `The workshop is £${OVER[0][1].toLocaleString('en-GB')} over and marketing £${OVER[1][1].toLocaleString('en-GB')} over`, 'August jumped because the spray booth had to be repaired, £18,900']],
        [4, 'What happens again', 'mail:paula.reyes@haldenbikes.example', ['The spray booth is a one-off, so freezing the workshop’s spending wouldn’t help', 'Marketing is over every month and rising, so it’s the one that will go on', 'Recommends a next step, such as asking marketing to explain or changing its budget']],
      ],
    }),
  ],
});

// ====================================================================================================================
// Accountant: bookkeeping and month end, in Tallybook
// ====================================================================================================================

const STUDIO: Workplace = {
  company: 'Marram Studio',
  role: 'Accountant',
  me: 'you@marramstudio.example',
  time: 'Tue 09:00',
  brief: 'Marram Studio designs shop interiors. You keep its books in Tallybook, its accounts software, and close each month.',
  people: [
    { name: 'Bea Holloway', role: 'Finance Manager', email: 'bea.holloway@marramstudio.example' },
  ],
};
const LEDGER: [string, string, string, number][] = [
  ['0500', 'Equipment', 'Asset', 20000], ['1000', 'Bank', 'Asset', 12400], ['1100', 'Trade debtors', 'Asset', 18600], ['1300', 'Prepayments', 'Asset', 0],
  ['2000', 'Trade creditors', 'Liability', -6200], ['2100', 'VAT on sales', 'Liability', -4100], ['2150', 'VAT to reclaim', 'Asset', 1000], ['2300', 'Accruals', 'Liability', 0], ['3000', 'Share capital', 'Equity', -100],
  ['4000', 'Design fees', 'Income', -42000], ['4900', 'Interest received', 'Income', 0], ['6000', 'Wages', 'Expense', 21000], ['6100', 'Rent', 'Expense', 950], ['6300', 'Software', 'Expense', 1200], ['6400', 'Van costs', 'Expense', 210],
  ['6500', 'Bank charges', 'Expense', 0], ['6600', 'Client entertaining', 'Expense', 0], ['6700', 'Office costs', 'Expense', 320], ['6750', 'Cleaning', 'Expense', 0],
];
const tallybook = (part: 'bank' | 'bills') => ({
  product: 'Tallybook',
  company: 'Marram Studio',
  period: 'November 2026',
  periodEnd: '30 Nov 2026',
  codes: { bank: '1000', creditors: '2000', vatIn: '2150', vatOut: '2100' },
  accounts: [...LEDGER, ['3100', 'Retained earnings', 'Equity', -sum(LEDGER.map((a) => a[3]))] as [string, string, string, number]].sort((a, b) => a[0].localeCompare(b[0])).map(([code, name, type, opening]) => ({ code, name, type, opening })),
  checklist: [{ step: part === 'bank' ? 'Bank reconciled' : 'Bills and adjustments', owner: 'You', status: 'To do' }],
  bank:
    part === 'bank'
      ? {
          name: 'Current account, to 30 November',
          closing: 12725.5,
          lines: [
            { id: 's1', date: '25 Nov', desc: 'FPI CORNER STORES LTD', amount: 1860 },
            { id: 's2', date: '27 Nov', desc: 'SO HARBOUR ESTATES', amount: -950 },
            { id: 's3', date: '30 Nov', desc: 'ACCOUNT CHARGES', amount: -14.5 },
            { id: 's4', date: '30 Nov', desc: 'INTEREST PAID TO YOU', amount: 22 },
          ],
          book: [
            { id: 'b1', date: '25 Nov', desc: 'Corner Stores, invoice 208', amount: 1200 },
            { id: 'b2', date: '25 Nov', desc: 'Corner Stores, invoice 211', amount: 660 },
            { id: 'b3', date: '27 Nov', desc: 'Harbour Estates, rent', amount: -950 },
            { id: 'b4', date: '28 Nov', desc: 'Finch Joinery, cheque 0412', amount: -318 },
          ],
        }
      : { name: 'Current account, to 30 November', closing: 12400, lines: [], book: [] },
  bills:
    part === 'bills'
      ? [
          { id: 'paper', supplier: 'Paperhouse', ref: 'PH-118', date: '12 Nov', account: '6700', vatCode: 'standard', net: 80, vat: 16, text: 'Paper and folders.' },
          { id: 'van', supplier: 'Swift Garage', ref: '7741', date: '18 Nov', account: '6700', vatCode: 'standard', net: 340, vat: 68, text: 'New brake pads for the studio van.' },
          { id: 'wine', supplier: 'Cask & Vine', ref: 'CV-90', date: '20 Nov', account: '6700', vatCode: 'standard', net: 150, vat: 30, text: 'Dinner with two clients from Corner Stores.' },
          { id: 'printer', supplier: 'Oakline', ref: 'OK-3307', date: '24 Nov', account: '6700', vatCode: 'standard', net: 1800, vat: 360, text: 'Large plan printer. Expected to last five years.' },
        ]
      : [],
});

const ACC_TEST = skillTest({
  id: 'test-acc-bookkeeping',
  skill: 'Bookkeeping & Month End',
  field: 'Accounting',
  role: 'Accountant',
  category: 'Finance',
  description: 'Two question sets (debits and credits, the right month), then two tasks in working accounts software: reconcile a bank account; then check scanned bills and post the month-end adjustments.',
  skillsTested: ['Bank Reconciliation', 'Double Entry', 'VAT', 'Accruals & Prepayments', 'Accounts Software'],
  at: STUDIO,
  sets: [
    ...questionSet('ac-bk-s1', 'Debits and Credits', 'Today’s entries', `1. Sold design work on credit: £1,000 plus 20% VAT
2. Paid a supplier £360 that we already owed
3. Bought a £2,400 camera, on credit (ignore VAT)
4. The owner put £5,000 into the business`, [
      match('ac-bk-s1-a', 'Which Account Is Debited', 'Match each entry to the account it debits.', [['1. The sale', 'Trade debtors'], ['2. Paying the supplier', 'Trade creditors'], ['3. The camera', 'Equipment'], ['4. The owner’s money', 'Bank']]),
      short('ac-bk-s1-b', 'What the Customer Owes', 'How much is debited to trade debtors for entry 1, in pounds?', ['1200', '1,200', '£1,200', '£1200']),
      choice('ac-bk-s1-c', 'Paying a Supplier', 'What does entry 2 do to profit?', ['Nothing: the cost was counted when the bill came in', 'Lowers it by £360', 'Raises it by £360', 'Lowers it by £300'], 0),
      choice('ac-bk-s1-d', 'It Balances, So It’s Right?', 'The trial balance balances. Which mistake could still be there?', ['A van repair posted to office costs', 'A debit with no credit', 'A credit of £90 against a debit of £900', 'None: balancing proves it’s right'], 0),
    ]),
    ...questionSet('ac-bk-s2', 'The Right Month', 'November’s loose ends', `The year ends on 31 December. It's 30 November.

• Electricity for November: about £300. The bill comes in January
• Insurance: £2,400 paid on 1 November for 12 months
• A customer paid £900 for work we'll do in December
• A customer who owes £1,500 has gone out of business`, [
      match('ac-bk-s2-a', 'What It Needs', 'Match each to what it needs in November.', [['Electricity, no bill yet', 'An accrual'], ['Insurance paid ahead', 'A prepayment'], ['Paid for December’s work', 'Deferred income'], ['The customer who can’t pay', 'Write off a bad debt']]),
      short('ac-bk-s2-b', 'Insurance', 'How much insurance is November’s cost, in pounds?', ['200', '£200', '200.00']),
      choice('ac-bk-s2-c', 'Leave Out the Electricity', 'What if the electricity is left out?', ['November’s profit is £300 too high', 'November’s profit is £300 too low', 'Only the bank is wrong', 'Nothing: there’s no bill'], 0),
      written('ac-bk-s2-d', '“But They’ve Paid Us!”', 'The sales manager wants the £900 counted in November, as the money’s in the bank. Reply in two or three sentences.', ['Says no: income counts when the work is done, which is December', 'Explains that the £900 is held as deferred income (we owe the customer the work) until then', 'Friendly, and says it will count in December'], 'Good news that it’s in early! It counts when we do the work, though, and that’s December, so for now it sits as deferred income: we owe them the job. It’ll be in December’s sales in full.'),
    ]),
  ],
  tasks: [
    skillTask(STUDIO, {
      id: 'ac-bk-t1',
      title: 'Reconcile the Bank',
      apps: ['tallybook'],
      library: { id: 'tallybook', label: 'Tallybook', data: tallybook('bank') },
      prompt: `Reconcile November's bank account in Tallybook.

Q1. Match every statement line that's already in the books. One of them pays two invoices.
Q2. Post the bank's own charges and interest to the right accounts.
Q3. Get the difference to nothing.
Q4. Email Bea (bea.holloway@marramstudio.example): the statement balance and the books' balance, and exactly why they differ.`,
      inbox: [mailFrom(STUDIO, 'Bea Holloway', 'm1', 'Tue 08:45', 'November bank', `Morning,

Could you reconcile the bank for November? The auditors will want one line from me on why our balance and the bank's aren't the same, so please send me that.

Bea`)],
      checks: [
        [1, 'Corner Stores’ payment is matched to both invoices', 'app:tallybook:matched.s1', 'b1,b2'],
        [2, 'The charges are a cost', 'app:tallybook:tb.6500', '14.5'],
        [2, 'The interest is income', 'app:tallybook:tb.4900', '-22'],
        [3, 'Reconciled, with no difference', 'app:tallybook:bank.reconciled', 'true'],
        [4, 'The explanation for Bea', 'mail:bea.holloway@marramstudio.example', ['Gives both balances: £12,725.50 on the statement and £12,407.50 in the books', 'Explains the £318 between them: cheque 0412 to Finch Joinery hasn’t been cashed yet', 'Says everything else is matched, with charges of £14.50 and interest of £22 posted']],
      ],
    }),
    skillTask(STUDIO, {
      id: 'ac-bk-t2',
      title: 'Bills and Adjustments',
      apps: ['tallybook'],
      library: { id: 'tallybook', label: 'Tallybook', data: tallybook('bills') },
      prompt: `Finish November in Tallybook, by the rules in Bea's email.

Q1. The scanner put all four bills in Office costs. Put each in the right account and approve it.
Q2. Get each bill's VAT right.
Q3. The cleaners worked in November but haven't sent a bill. Post it as an accrual that reverses next month.
Q4. Move the part of the software payment that belongs to later months to Prepayments.`,
      inbox: [mailFrom(STUDIO, 'Bea Holloway', 'm1', 'Tue 08:51', 'Rules for November', `Hi,

- Anything over £500 that lasts more than a year is equipment, not a cost.
- We can't reclaim VAT on entertaining clients: the VAT is part of the cost.
- Cleaning for November: they've told me £420. No VAT.
- Software: we paid £1,200 on 1 November for 12 months. It's all in November's software costs.

Bea`)],
      checks: [
        [1, 'The printer is equipment', 'app:tallybook:tb.0500', '21800'],
        [1, 'The brake pads are a van cost', 'app:tallybook:tb.6400', '550'],
        [1, 'The paper is an office cost, and nothing else was added there', 'app:tallybook:tb.6700', '400'],
        [2, 'The client dinner includes its VAT', 'app:tallybook:tb.6600', '180'],
        [2, 'Only the VAT that can be reclaimed is', 'app:tallybook:tb.2150', '1444'],
        [3, 'The cleaning is accrued', 'app:tallybook:tb.2300', '-420'],
        [3, 'and reverses next month', 'app:tallybook:reversed', '1'],
        [4, 'Eleven months of software are prepaid', 'app:tallybook:tb.1300', '1100'],
        [4, 'leaving one month as November’s cost', 'app:tallybook:tb.6300', '100'],
      ],
    }),
  ],
});

// ====================================================================================================================
// Digital Marketer: ads in Beacon, and a dashboard explained
// ====================================================================================================================

const RUGS: Workplace = {
  company: 'Loom & Latch',
  role: 'Digital Marketing Specialist',
  me: 'you@loomandlatch.example',
  time: 'Thu 09:00',
  brief: 'Loom & Latch sells handmade wool rugs online. You run its adverts in Beacon, an ads account with web analytics, and report on what works.',
  people: [
    { name: 'Freya Lindqvist', role: 'Founder', email: 'freya.lindqvist@loomandlatch.example' },
    { name: 'Tariq Aziz', role: 'Head of Marketing', email: 'tariq.aziz@loomandlatch.example' },
  ],
};
const CHANNEL_FILE = 'channel_results.csv';
const CHANNEL_ROWS: [string, string, number, number, number][] = (
  [
    ['Social', [5200, 5600, 6100, 6900], [14, 13, 15, 14], [1540, 1420, 1610, 1500]],
    ['Email', [900, 940, 910, 960], [38, 41, 40, 44], [4560, 4900, 4780, 5270]],
    ['Search ads', [1800, 1750, 1820, 1790], [36, 34, 37, 35], [4210, 3980, 4390, 4120]],
    ['Unpaid search', [2100, 2150, 2080, 2120], [30, 31, 29, 30], [3450, 3600, 3340, 3470]],
  ] as [string, number[], number[], number[]][]
).flatMap(([c, visits, orders, revenue]) => visits.map((v, i) => [`Week ${i + 1}`, c, v, orders[i], revenue[i]] as [string, string, number, number, number]));
const totalOf = (col: 2 | 3 | 4) => largest(group(CHANNEL_ROWS, (r) => r[1], (rs) => sum(rs.map((r) => r[col]))));
const term = (id: string, text: string, clicks: number, cost: number, conv: number) => ({ id, term: text, campaign: 'rugs', clicks, cost, conv });
const DM_TEST = skillTest({
  id: 'test-dm-ads',
  skill: 'Paid Ads & Dashboards',
  field: 'Digital Marketing',
  role: 'Digital Marketer',
  category: 'Marketing',
  description: 'Two question sets (is it working, words that sell honestly), then two tasks: tidy a working ads account by the numbers; then build a dashboard of every channel and tell a founder what it means for the budget.',
  skillsTested: ['Paid Search', 'Budget Management', 'Dashboards', 'Web Analytics', 'Ad Copy'],
  at: RUGS,
  sets: [
    ...questionSet('dm-ad-s1', 'Is It Working?', 'Last month', `Campaign     Cost    Clicks   Orders   Revenue
Brand        £200    800      40       £4,800
Rugs         £900    1,200    30       £3,600
Display      £500    2,500    2        £240`, [
      short('dm-ad-s1-a', 'Return on Ad Spend', 'What did Rugs bring back for each £1 spent, in pounds?', ['4', '£4', '4.0', '4.00', '£4.00', '4x', '4:1']),
      short('dm-ad-s1-b', 'Cost of an Order', 'What did one order from Display cost, in pounds?', ['250', '£250', '250.00', '£250.00']),
      choice('dm-ad-s1-c', 'Brand Looks Amazing', 'Brand has the best return. Why not put the whole budget there?', ['Those people were already looking for us, and only so many search our name', 'Brand clicks cost too much', 'It has too many orders', 'Brand adverts aren’t allowed to grow'], 0),
      written('dm-ad-s1-d', 'Stop Display?', 'Would you turn Display off? Say what you’d check first.', ['Gives a view: on orders alone it loses money, £500 for £240', 'Checks what it’s for, such as whether people who saw it came back and bought another way', 'Suggests a fair test or a limit, such as pausing it for two weeks and watching total orders'], 'On orders alone it loses money: £500 spent for £240. First I’d check whether people who saw it bought later through another channel. If I can’t tell, I’d pause it for two weeks and see whether total orders move. If they don’t, it stays off.'),
    ]),
    ...questionSet('dm-ad-s2', 'Words That Sell Honestly', 'A colleague’s draft email', `Subject: LAST CHANCE!!! 70% OFF EVERYTHING

Hi, our rugs are the best in the world and never fade. The sale ends tonight! (It runs until the end of next week.) Click here.

To: everyone who has ever emailed us`, [
      multi('dm-ad-s2-a', 'Not True, Not Allowed', 'Which parts could break advertising rules? Tick all that apply.', ['“Ends tonight”, when it doesn’t', '“Never fade”, with nothing to prove it', '“Click here”', '“70% off everything”, if some rugs aren’t'], [0, 1, 3]),
      choice('dm-ad-s2-b', 'Who Gets It', 'What’s wrong with the list it’s going to?', ['Emailing us once isn’t agreeing to marketing', 'It’s too short', 'It should go to bought lists as well', 'Nothing'], 0),
      choice('dm-ad-s2-c', 'Test the Subject', 'You try two subject lines. What makes it a fair test?', ['Random halves of the list, sent at the same time, with only the subject different', 'One this week, one next week', 'Your best customers get the better one', 'Changing the subject and the picture'], 0),
      written('dm-ad-s2-d', 'Do It Better', 'Rewrite the subject and first line so they’re true and still make people want to look. The sale: up to 70% off 40 rugs, until Friday 4 December.', ['True: up to 70% off, 40 rugs, until Friday 4 December', 'No false hurry or unproven claim', 'Gives a reason to look, in a calm tone'], 'Subject: Up to 70% off 40 handmade rugs, until Friday. First line: We’re making room for the spring rugs, so 40 of this year’s are up to 70% off until Friday 4 December.'),
    ]),
  ],
  tasks: [
    skillTask(RUGS, {
      id: 'dm-ad-t1',
      title: 'Tidy the Ads Account',
      apps: ['beacon'],
      library: {
        id: 'beacon',
        label: 'Beacon Ads',
        data: {
          product: 'Beacon',
          account: 'Loom & Latch',
          user: 'You',
          site: 'loomandlatch.example',
          range: '1 to 30 November',
          campaigns: [
            { id: 'brand', name: 'Brand', type: 'Search', status: 'Active', budget: 10, impr: 6100, clicks: 640, cost: 210, conv: 38, value: 4560 },
            { id: 'rugs', name: 'Wool rugs', type: 'Search', status: 'Active', budget: 40, limited: true, impr: 48000, clicks: 1610, cost: 1180, conv: 49, value: 5880 },
            { id: 'display', name: 'Display, homes', type: 'Display', status: 'Active', budget: 30, impr: 900000, clicks: 2900, cost: 880, conv: 4, value: 460 },
          ],
          terms: [term('t1', 'handmade wool rug', 310, 226, 14), term('t2', 'rug cleaning near me', 120, 84, 0), term('t3', 'large wool rug', 240, 180, 9), term('t4', 'how to weave a rug', 96, 61, 0), term('t5', 'round wool rug', 41, 32, 0), term('t6', 'rug shop jobs', 52, 38, 0)],
          ads: [{ id: 'ad1', campaign: 'rugs', status: 'Disapproved', reason: 'Disapproved: “never fades” can’t be proved.', headlines: ['Wool Rugs That Never Fade', 'Handmade in Wales'], descriptions: ['Our wool rugs never fade, guaranteed for ever.', 'Order a free sample today.'], url: 'loomandlatch.example/rugs' }],
          pages: ['loomandlatch.example/rugs', 'loomandlatch.example'],
          analytics: { channels: [], landing: [], days: [], series: [] },
          tags: [{ name: 'Purchase (counts conversions)', status: 'Working', fires: '/thank-you', last: '4 minutes ago', detail: 'No problems' }],
          history: [],
        },
      },
      prompt: `Do the monthly tidy-up in Beacon, by the rules in Tariq's email.

Q1. Search terms: block the ones wasting money, and only those.
Q2. Move daily budget from the weakest campaign to the one that earns well and is held back, keeping the total the same.
Q3. Rewrite the disapproved advert, so everything in it is true.
Q4. Send it back for review.`,
      inbox: [mailFrom(RUGS, 'Tariq Aziz', 'm1', 'Thu 08:42', 'Monthly tidy-up', `Morning,

- Block a search term when it has spent £30 or more with no sales AND the person isn't shopping for a rug. If they are shopping for one, leave it: it may just need time.
- Move £10 a day from the campaign with the worst return to the one with a good return that's limited by its budget. The total stays at £80 a day.
- The rug advert was turned down. True things we can say: handmade in Wales, pure wool, free samples, 5-year guarantee.

Tariq`)],
      checks: [
        [1, 'Blocked the three that aren’t shopping, and left “round wool rug”', 'app:beacon:blocked', 't2,t4,t6'],
        [2, 'Wool rugs gets £10 more', 'app:beacon:campaigns.rugs.budget', '50'],
        [2, 'Display gives it up', 'app:beacon:campaigns.display.budget', '20'],
        [3, 'The advert’s new words', 'app:beacon:ads.ad1.text', ['Nothing about never fading or lasting for ever', 'Uses true points: handmade in Wales, pure wool, free samples or the 5-year guarantee', 'Gives a reason to click']],
        [4, 'The advert is back in review', 'app:beacon:ads.ad1.status', 'In review'],
      ],
    }),
    skillTask(RUGS, {
      id: 'dm-ad-t2',
      title: 'Which Channel Earns Its Keep',
      minutes: 7,
      apps: ['bi'],
      prompt: `Freya wants to double what we spend on social. Build three visuals in BI from ${CHANNEL_FILE}, titled exactly as shown, then answer.

Q1. Visits by channel: bars or columns, the sum of Visits, largest first.
Q2. Revenue by channel: bars or columns, the sum of Revenue, largest first.
Q3. Social visits by week: a line, Social only, weeks in order.
Q4. Email Freya (freya.lindqvist@loomandlatch.example): what the dashboard shows, and whether to double social.`,
      files: [{ name: CHANNEL_FILE, content: toCsv([['Week', 'Channel', 'Visits', 'Orders', 'Revenue'], ...CHANNEL_ROWS]) }],
      work: { bi: { name: 'Loom & Latch channels' } },
      inbox: [mailFrom(RUGS, 'Freya Lindqvist', 'm1', 'Thu 08:30', 'Social is flying!', `Our social visits are up by a third in four weeks! It's our biggest channel by miles. I want to double what we spend on it. Can you put it on a page for me and tell me I'm right?

Freya`)],
      checks: [
        [1, 'Visits for each channel, largest first', 'chartdata:Visits by channel', shown(totalOf(2))],
        [2, 'Revenue for each channel, largest first', 'chartdata:Revenue by channel', shown(totalOf(4))],
        [3, 'Social’s visits, week by week', 'chartdata:Social visits by week', shown(CHANNEL_ROWS.filter((r) => r[1] === 'Social').map((r) => [r[0], r[2]] as const))],
        [3, 'as a line', 'chartkind:Social visits by week', 'line'],
        [4, 'The answer for Freya', 'mail:freya.lindqvist@loomandlatch.example', [
          'Agrees with what’s true: social has the most visits, up about a third in four weeks',
          'Says those visits hardly buy: social brings the least revenue, and its orders haven’t grown',
          'Says email earns the most from the fewest visits',
          'Advises against doubling social now, and offers a next step, such as putting it into email or testing a better page for social visitors',
          'Kind, short and without jargon',
        ]],
      ],
    }),
  ],
});

export const BUSINESS_SKILL_TESTS: AssessmentTest[] = [BA_TEST, PM_TEST, FA_TEST, ACC_TEST, DM_TEST];
