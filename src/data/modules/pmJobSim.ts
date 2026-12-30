import { DesktopConfig } from '../../lib/desktop';
import { workbookStarter } from '../../lib/spreadsheet';
import { jobSimulation } from './jobSimKit';

/**
 * The Project Manager job simulation: a Tuesday at Northbank Museum, five weeks from opening an exhibition. Four
 * environments: the Board (the project's tasks and its risk log), the Spreadsheet (plan and budget), Chat (the team)
 * and the Calendar.
 *
 * Core: turn the team's chat into an honest board, work out the plan's dates and the budget's forecast. Curveball: the
 * display cases will be six working days late, past the opening; work out by how much and find a way back. Juggling:
 * the one hour everybody is free, a curator's £6,500 addition that the money and time don't allow, the risk log, and telling the team who does what.
 * Report back: the weekly status report, which should say what the day planted: the borrowed objects' insurance ends
 * before the new plan has them installed.
 */

const DOMAIN = 'northbankmuseum.org.uk';
const ME = `alex.dunmore@${DOMAIN}`;
const FIONA = `fiona.grant@${DOMAIN}`;
const MATEO = `mateo.ruiz@${DOMAIN}`;
const BETH = `beth.osborne@${DOMAIN}`;
const DEV = `dev.anand@${DOMAIN}`;
const CLARA = `clara.voss@${DOMAIN}`;
const CASES = 'orders@halden-cases.co.uk';
const LENDER = 'loans@museodelmar.example';

const busy = (id: string, who: string, date: string, start: string, end: string, title: string) => ({ id, title, date, start, end, owner: who });
const THU = '2027-01-14';
const FRI = '2027-01-15';

const DESKTOP: Omit<DesktopConfig, 'phases'> = {
  user: { name: 'Alex Dunmore', email: ME, role: 'Project Manager' },
  company: 'Northbank Museum',
  time: 'Tue 09:15',
  apps: ['mail', 'board', 'sheet', 'chat', 'calendar', 'files', 'ai'],
  contacts: [
    { name: 'Fiona Grant', role: 'Museum Director, project sponsor', email: FIONA },
    { name: 'Clara Voss', role: 'Curator', email: CLARA },
    { name: 'Mateo Ruiz', role: 'Gallery build lead', email: MATEO },
    { name: 'Beth Osborne', role: 'Graphics and marketing', email: BETH },
    { name: 'Dev Anand', role: 'Ticketing and systems', email: DEV },
    { name: 'Halden Cases', role: 'Supplier, display cases', email: CASES, helpsWith: 'order 5520, the display cases' },
    { name: 'Museo del Mar, loans', role: 'Lender of 14 objects', email: LENDER },
  ],
  workbook: workbookStarter([
    {
      name: 'Plan',
      rows: [
        ['Task', 'Owner', 'Can’t start until', 'Working days', 'Start (day)', 'Finish (day)'],
        ['A. Gallery build and electrics', 'Mateo', '-', 10, 16, 25],
        ['B. Display cases delivered', 'Halden Cases', '-', 10, 18, 27],
        ['C. Install the cases', 'Mateo', 'A and B', 4, '', ''],
        ['D. Install the objects', 'Clara', 'C', 5, '', ''],
        ['E. Print and fit graphics', 'Beth', 'A', 6, '', ''],
        ['F. Test ticketing', 'Dev', '-', 8, 22, 29],
        ['G. Train front-of-house staff', 'Dev', 'F', 3, '', ''],
        ['H. Safety inspection and fixes', 'Mateo', 'D, E and G', 3, '', ''],
        [],
        ['Today is day 20 (Tue 12 January).'],
        ['Opening is day 42 (Thu 11 February).'],
        ['Start = the day after what it waits for ends'],
        ['Finish = Start + working days - 1'],
      ],
    },
    {
      name: 'Replan',
      rows: [['If the cases arrive on day 33', 'Answer'], ['Day the safety inspection would finish', ''], ['Earliest opening day (the day after)', ''], ['Working days later than the planned opening', '']],
    },
    {
      name: 'Budget',
      rows: [
        ['Item', 'Budget', 'Spent', 'Ordered, not yet billed', 'Still to order', 'Forecast', 'Over (+) or under (-)'],
        ['Gallery build', 48000, 31000, 17000, 1500, '', ''],
        ['Display cases', 26000, 13000, 13000, 0, '', ''],
        ['Graphics', 9000, 0, 8400, 0, '', ''],
        ['Ticketing', 14000, 9000, 5000, 1200, '', ''],
        ['Marketing', 11000, 4200, 3800, 3000, '', ''],
        ['Total', 108000, '', '', '', '', ''],
        [],
        ['Contingency', 6000],
        ['Contingency left after the overspend', ''],
      ],
    },
  ]),
  workbookName: 'deep_water_plan.xlsx',
  work: {
    board: {
      boards: [
        {
          id: 'plan',
          name: 'Deep Water exhibition',
          style: 'monday',
          statuses: ['Not started', 'On track', 'At risk', 'Blocked', 'Done'],
          people: ['Alex Dunmore', 'Mateo Ruiz', 'Clara Voss', 'Beth Osborne', 'Dev Anand'],
          groups: ['Tasks'],
          items: [
            { id: 'DW-1', title: 'Gallery electrics', status: 'On track', group: 'Tasks', owner: 'Mateo Ruiz', due: '12 Jan', priority: 'High' },
            { id: 'DW-2', title: 'Gallery walls and paint', status: 'On track', group: 'Tasks', owner: 'Mateo Ruiz', due: '19 Jan', priority: 'High' },
            { id: 'DW-3', title: 'Graphics to print', status: 'On track', group: 'Tasks', owner: 'Beth Osborne', due: '15 Jan', priority: 'High' },
            { id: 'DW-4', title: 'Ticketing: link to the website', status: 'On track', group: 'Tasks', owner: 'Dev Anand', due: '22 Jan', priority: 'High' },
            { id: 'DW-5', title: 'Display cases delivered', status: 'On track', group: 'Tasks', owner: 'Mateo Ruiz', due: '21 Jan', priority: 'High' },
          ],
        },
        {
          id: 'risks',
          name: 'Risk log',
          style: 'monday',
          statuses: ['Open', 'Being managed', 'Closed'],
          people: ['Alex Dunmore', 'Mateo Ruiz', 'Clara Voss', 'Beth Osborne', 'Dev Anand'],
          groups: ['Risks'],
          items: [{ id: 'R-1', title: 'Late winter weather delays deliveries', status: 'Open', group: 'Risks', owner: 'Mateo Ruiz', priority: 'Low', description: 'Likelihood: low. Impact: a day or two. Response: order early.' }],
        },
      ],
    },
    chat: {
      channels: [
        {
          id: 'project',
          name: '#deep-water',
          kind: 'channel',
          topic: 'Deep Water exhibition team',
          messages: [
            { id: 'c1', from: MATEO, time: 'Mon 16:40', text: 'Electrics finished and signed off this afternoon, a day early. Walls are going well: first coat on, still good for the 19th.' },
            { id: 'c2', from: BETH, time: 'Mon 16:52', text: 'I can’t send the graphics to print. Clara has had the final text for approval since last Wednesday and I’ve asked twice. The printer needs it by Friday or we lose our slot.' },
            { id: 'c3', from: DEV, time: 'Mon 17:05', text: 'Ticketing: two of five website tests fail, group bookings charge the wrong price. The supplier is looking. I think we can still hit the 22nd but there’s no slack left.' },
          ],
        },
      ],
    },
    calendar: {
      weekOf: '2027-01-11',
      today: '2027-01-12',
      hours: [9, 17],
      events: [
        { id: 'e1', title: 'Budget review', date: THU, start: '09:00', end: '10:30' },
        { id: 'e2', title: 'Volunteers’ lunch', date: FRI, start: '12:00', end: '13:00' },
        busy('b1', MATEO, THU, '10:00', '13:00', 'On site'),
        busy('b2', MATEO, THU, '15:00', '17:00', 'Paint delivery'),
        busy('b3', MATEO, FRI, '09:00', '12:00', 'On site'),
        busy('b4', CLARA, THU, '13:00', '14:00', 'Lecture'),
        busy('b5', CLARA, THU, '09:00', '11:00', 'Conservation'),
        busy('b6', CLARA, FRI, '13:00', '17:00', 'Travelling'),
        busy('b7', FIONA, THU, '11:00', '14:00', 'Council meeting'),
        busy('b8', FIONA, FRI, '09:00', '13:00', 'Funders’ visit'),
      ],
    },
  },
  inbox: [
    {
      id: 'm-fiona',
      from: `Fiona Grant <${FIONA}>`,
      to: [ME],
      date: 'Tue 09:05',
      subject: 'Where are we with Deep Water?',
      body: 'Morning Alex,\n\nThe trustees meet tomorrow, and the board says everything is “On track”, which I don’t quite believe. Before anything else, please:\n\n1. Update the board from what the team said in #deep-water last night.\n2. Finish the Plan sheet: start and finish days for every task, so we know our slack before opening on day 42.\n3. Finish the Budget sheet: the forecast for each item, the total, and what’s left of the contingency.\n\nFiona',
    },
    {
      id: 'm-lender',
      from: `Museo del Mar <${LENDER}>`,
      to: [ME],
      cc: [CLARA],
      date: 'Mon 15:20',
      subject: 'Loan of 14 objects: insurance certificate',
      body: 'Dear Alex,\n\nThe 14 objects are packed and will reach your store on 22 January. For your records: our insurance covers them in transit and in your store until the end of 4 February (your project day 37), by which date the loan agreement says they will be installed in locked cases and covered by your own policy.\n\nPlease tell us in good time if any date changes, as an extension needs ten days’ notice.\n\nKind regards,\nLoans office',
    },
    {
      id: 'm-cases',
      phase: 'curveball',
      from: `Halden Cases <${CASES}>`,
      to: [ME],
      cc: [MATEO],
      date: 'Tue 09:41',
      subject: 'Order 5520: delay to your display cases',
      body: 'Dear Alex,\n\nI’m sorry to say some of the glass for your 12 cases failed our safety test and is being remade. Delivery of the order moves from 21 January to 29 January (your day 33).\n\nI know you have an opening. Tell me what matters most and I’ll see what we can do.\n\nGreta Halden',
    },
    {
      id: 'm-fiona-2',
      phase: 'juggling',
      from: `Fiona Grant <${FIONA}>`,
      to: [ME],
      date: 'Tue 09:55',
      subject: 'Get us in a room',
      body: 'Alex, please book one hour this Thursday or Friday, between 9 and 5, for you, me, Mateo and Clara: “Opening plan”. In person, so no clashes please. And put the cases, and anything else you’re worried about, in the risk log with an owner and what we’re doing about it. It’s got one line in it about the weather.\n\nThen tell the team in #deep-water where we stand and who needs to do what by when. They’ve only heard rumours.\n\nFiona',
    },
    {
      id: 'm-clara',
      phase: 'juggling',
      from: `Clara Voss <${CLARA}>`,
      to: [ME],
      date: 'Tue 09:57',
      subject: 'A wonderful addition',
      body: 'Dear Alex,\n\nI’ve found a marvellous interactive touch table for the coral section: £6,500, and the makers say five days to install, after the objects are in. It would lift the whole exhibition. I’ve told them yes in principle, so could you raise the order today? Surely this is what contingency is for.\n\nClara',
    },
  ],
  replies: [
    {
      id: 'halden-split',
      to: CASES,
      mustMention: [['part', 'split', 'first', 'some of', 'priority', 'early', 'earlier', 'sooner', 'stages', 'batch']],
      reply: { from: `Halden Cases <${CASES}>`, subject: 'Re: Order 5520', body: 'Dear Alex,\n\nYes, we can split it. Eight of the 12 cases use standard glass, which has passed: we can deliver those on 21 January as planned (your day 27). The other four, the large ones, follow on 27 January (day 31). There’s no extra charge for the second delivery.\n\nPlease confirm by 5pm tomorrow so I can hold the van.\n\nGreta Halden' },
      otherwise: { from: `Halden Cases <${CASES}>`, subject: 'Re: Order 5520', body: 'We’re doing all we can on the date for the full order. Is there anything about how we deliver that would help?\n\nGreta Halden' },
    },
  ],
};

export const PM_JOB_SIM = jobSimulation({
  testId: 'test-sim-pm-01',
  questionId: 'pm-sim-desk',
  role: 'Project Manager',
  company: 'Northbank Museum',
  day: 'Tuesday at Northbank Museum',
  description:
    'A morning running a museum’s exhibition project, in five timed parts on a full desktop: turn the team’s messages into an honest board, a dated plan and a budget forecast; deal with a supplier’s delay that breaks the opening date; find the meeting slot, manage the risks and answer a costly late request; then write the status report. 40 minutes.',
  skillsTested: ['Planning & Dependencies', 'Budget Control', 'Risk Management', 'Stakeholder Management', 'Scheduling', 'Status Reporting'],
  roles: ['Project Manager'],
  category: 'Project Management',
  scenario: `You're Alex Dunmore, a project manager at Northbank Museum. The Deep Water exhibition opens on Thursday 11 February, and it's Tuesday 12 January.

Your work computer has Mail, the Board (the project's tasks and its risk log), the Spreadsheet (the plan and budget), Chat, the Calendar, Files and an AI assistant.`,
  briefing: `You're Alex Dunmore, a project manager at Northbank Museum. The Deep Water exhibition opens on Thursday 11 February. It's 9:15 on Tuesday 12 January.

Your sponsor: Fiona Grant, Museum Director.
Your tools: Mail, the Board (tasks, and the risk log), the Spreadsheet (deep_water_plan.xlsx: Plan, Replan and Budget), Chat (#deep-water), the Calendar, Files and an AI assistant.`,
  briefs: {
    core: 'Read Fiona’s email. Update the board from #deep-water, then finish the Plan and Budget sheets.',
    curveball: 'The display cases are late. Fill in the Replan sheet to see what that does, keep the board true, then ask Halden Cases for something that would save the opening.',
    juggling: 'Book Fiona’s meeting in the Calendar. Add your risks to the risk log, and post the team’s update in #deep-water. Reply to Clara about the touch table.',
    report: 'Email Fiona the status report for tomorrow’s trustees: overall status, dates, money, top risks and the decisions you need.',
  },
  partMinutes: { curveball: 5, juggling: 12, report: 6 },
  desktop: DESKTOP,
  checks: [
    ['core', 'Electrics: done', 'item:plan:DW-1:status', 'Done'],
    ['core', 'Graphics: stuck waiting for approval', 'item:plan:DW-3:status', 'Blocked|At risk'],
    ['core', 'Ticketing: at risk', 'item:plan:DW-4:status', 'At risk'],
    ['core', 'Plan: the cases are installed by day 31', 'sheet:=Plan!F4', '31'],
    ['core', 'Plan: the safety inspection finishes on day 39', 'sheet:=Plan!F9', '39'],
    ['core', 'Budget: the total forecast', 'sheet:=Budget!F7', '110100'],
    ['core', 'Budget: contingency left', 'sheet:=Budget!B10', '3900'],
    ['curveball', 'Replan: the inspection would finish on day 45', 'sheet:=Replan!B2', '45'],
    ['curveball', 'Replan: opening 4 working days late', 'sheet:=Replan!B4', '4'],
    ['curveball', 'The board shows the cases are at risk', 'item:plan:DW-5:status', 'At risk|Blocked'],
    ['curveball', 'Got Halden Cases to split the delivery', 'received:halden-split', 'true'],
    ['curveball', 'The email to Halden Cases', `firstmail:${CASES}`, {
      rubric: ['Says what’s at stake: the opening on 11 February, and that day 33 makes it about four working days late', 'Asks for something specific: delivering some of the cases first, on the original date', 'Asks for a reply by a date, firmly and politely'],
    }],
    ['juggling', 'The meeting is in the one hour everyone is free', 'eventat:opening plan', '2027-01-14 14:00'],
    ['juggling', 'with Mateo invited', `eventwith:${MATEO}`, 'true'],
    ['juggling', 'and Clara', `eventwith:${CLARA}`, 'true'],
    ['juggling', 'The risk log', 'newitems:risks', {
      rubric: [
        'The late display cases: impact on the opening, and the response, such as delivery in two parts and installing in stages',
        'The graphics text waiting for Clara’s approval, needed by Friday or the print slot is lost',
        'The ticketing tests failing with no slack left',
        'Each has an owner, how likely and how serious, and what’s being done',
      ],
    }],
    ['juggling', 'The update for the team', 'chat:project', {
      rubric: [
        'Says the cases are late and what we’re doing: eight on day 27 (21 January), four on day 31 (27 January), and opening on 11 February is still the aim',
        'Gives each person an action with a date: Mateo to plan installing in two stages, Clara to approve the graphics text by Friday, Dev to chase the ticketing fix and report',
        'Says when they’ll next hear, or about the meeting on Thursday at 14:00',
        'Calm and short, blames nobody',
      ],
    }],
    ['juggling', 'The reply to Clara', `mail:${CLARA}`, {
      rubric: [
        'Says no for the opening, or not now, clearly, and asks her to tell the makers nothing is agreed',
        'Gives the numbers: £6,500 against £3,900 of contingency left, and five more days when there is no slack',
        'Offers a way forward: add it after opening, or find funding, as a proper change for Fiona to decide',
        'Asks her for the graphics text approval by Friday',
        'Respectful of the idea',
      ],
    }],
    ['report', 'The status report for Fiona', `mail:${FIONA}`, {
      rubric: [
        'An honest overall status, amber or at risk, for opening on 11 February, first',
        'The dates: the plan had about two days of slack; the late cases would make it four days late; delivery in two parts, eight on day 27 and four on day 31, is the way back',
        'The money: forecast £110,100 against £108,000, £2,100 over, with £3,900 of contingency left',
        'Flags the insurance on the borrowed objects: it ends on 4 February, day 37, before they’re installed in the new plan, and an extension needs ten days’ notice, so ask the lender now',
        'The decisions needed from Fiona: agree the split delivery by tomorrow, and the touch table',
      ],
    }],
  ],
});
