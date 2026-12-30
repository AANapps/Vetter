import { DesktopConfig } from '../../lib/desktop';
import { workbookStarter } from '../../lib/spreadsheet';
import { jobSimulation } from './jobSimKit';

/**
 * The Business Analyst job simulation: a Thursday at Harrow Vale Homes, a housing association moving repair requests
 * from the phone to the web. Three environments: the Spreadsheet (a month's repairs), the Board (the backlog and test
 * results) and the Browser (interview notes and the as-is process).
 *
 * Core: find what the current process really costs from the data, and write the user stories with testable acceptance
 * criteria. Curveball: two-hour slots were promised, but the contractor's system only does mornings and afternoons;
 * find that out and change the requirement. Juggling: rank the defects from user testing by what they do to tenants,
 * hold the scope against a director's chatbot, and write the new process for the repairs team. Report back: the summary for the project board, which should say
 * what the day planted: emergencies, such as gas, are reaching the ordinary queue.
 */

const DOMAIN = 'harrowvalehomes.org.uk';
const ME = `sam.whitlock@${DOMAIN}`;
const GRACE = `grace.okoye@${DOMAIN}`;
const DENISE = `denise.carr@${DOMAIN}`;
const PAUL = `paul.renshaw@${DOMAIN}`;
const NISHA = `nisha.verma@${DOMAIN}`;
const FIXWELL = 'integrations@fixwell.co.uk';
const WIKI = 'wiki.harrowvale.local/repairs';

// A month's sample of repairs: the trade sent first, the trade it needed, how many visits and days it took
const JOBS: [string, string, string, string, number, number, string][] = [
  ['R-501', '2 Nov', 'Plumber', 'Plumber', 1, 4, 'Tap dripping in kitchen'],
  ['R-502', '2 Nov', 'Plumber', 'Electrician', 2, 15, 'Water near the fuse box, lights tripping'],
  ['R-503', '3 Nov', 'Carpenter', 'Carpenter', 1, 6, 'Kitchen drawer broken'],
  ['R-504', '3 Nov', 'Electrician', 'Electrician', 1, 5, 'Hall light not working'],
  ['R-505', '4 Nov', 'Carpenter', 'Plumber', 2, 14, 'Floor soft by the bath, it was a leak'],
  ['R-506', '4 Nov', 'Plumber', 'Plumber', 1, 3, 'Toilet won’t flush'],
  ['R-507', '5 Nov', 'Plumber', 'Gas engineer', 2, 9, 'Smell of gas by the boiler, headache'],
  ['R-508', '5 Nov', 'Electrician', 'Electrician', 1, 4, 'Socket loose in bedroom'],
  ['R-509', '6 Nov', 'Carpenter', 'Carpenter', 1, 7, 'Back door sticking'],
  ['R-510', '6 Nov', 'Electrician', 'Plumber', 2, 13, 'Shower cold, it was the valve'],
  ['R-511', '9 Nov', 'Plumber', 'Plumber', 1, 5, 'Radiator cold at the top'],
  ['R-512', '9 Nov', 'Carpenter', 'Carpenter', 1, 5, 'Window handle broken'],
  ['R-513', '10 Nov', 'Plumber', 'Plumber', 1, 4, 'Sink blocked'],
  ['R-514', '10 Nov', 'Plumber', 'Carpenter', 2, 16, 'Damp patch, it was the window frame'],
  ['R-515', '11 Nov', 'Electrician', 'Electrician', 1, 3, 'Cooker switch sparking'],
  ['R-516', '11 Nov', 'Plumber', 'Plumber', 1, 6, 'Water pressure low'],
  ['R-517', '12 Nov', 'Carpenter', 'Electrician', 2, 12, 'Door entry not opening'],
  ['R-518', '12 Nov', 'Electrician', 'Electrician', 1, 4, 'Extractor fan not working'],
  ['R-519', '13 Nov', 'Plumber', 'Plumber', 1, 2, 'Leak under sink'],
  ['R-520', '13 Nov', 'Carpenter', 'Carpenter', 1, 6, 'Loose stair rail'],
  ['R-521', '16 Nov', 'Plumber', 'Plumber', 1, 4, 'Bath tap won’t turn off'],
  ['R-522', '16 Nov', 'Carpenter', 'Carpenter', 1, 5, 'Cupboard door fallen off'],
  ['R-523', '16 Nov', 'Plumber', 'Electrician', 2, 14, 'No hot water, it was the immersion heater switch'],
  ['R-524', '17 Nov', 'Electrician', 'Electrician', 1, 3, 'Bathroom light flickering'],
  ['R-525', '17 Nov', 'Plumber', 'Plumber', 1, 6, 'Toilet keeps running'],
  ['R-526', '17 Nov', 'Plumber', 'Carpenter', 2, 13, 'Water coming in by the back door, seal gone'],
  ['R-527', '17 Nov', 'Carpenter', 'Carpenter', 1, 7, 'Letterbox broken'],
  ['R-528', '18 Nov', 'Plumber', 'Plumber', 1, 3, 'Kitchen sink backing up'],
  ['R-529', '18 Nov', 'Electrician', 'Electrician', 1, 5, 'Doorbell not working'],
  ['R-530', '18 Nov', 'Electrician', 'Plumber', 2, 12, 'Heating won’t come on, it was a stuck valve'],
  ['R-531', '18 Nov', 'Carpenter', 'Carpenter', 1, 6, 'Bedroom window won’t shut'],
  ['R-532', '19 Nov', 'Plumber', 'Plumber', 1, 4, 'Radiator leaking at the join'],
  ['R-533', '19 Nov', 'Carpenter', 'Plumber', 2, 15, 'Kitchen worktop swollen, leak behind it'],
  ['R-534', '19 Nov', 'Electrician', 'Electrician', 1, 4, 'Two sockets dead in the lounge'],
  ['R-535', '19 Nov', 'Plumber', 'Plumber', 1, 5, 'Shower tray draining slowly'],
  ['R-536', '20 Nov', 'Carpenter', 'Carpenter', 1, 4, 'Garden gate latch broken'],
  ['R-537', '20 Nov', 'Plumber', 'Electrician', 2, 13, 'Shower stopped, it was the pull cord'],
  ['R-538', '20 Nov', 'Plumber', 'Plumber', 1, 3, 'Tap handle came off'],
  ['R-539', '20 Nov', 'Electrician', 'Electrician', 1, 6, 'Outside light stays on all day'],
  ['R-540', '23 Nov', 'Carpenter', 'Carpenter', 1, 5, 'Floorboard loose on the landing'],
  ['R-541', '23 Nov', 'Plumber', 'Carpenter', 2, 14, 'Damp under window, sill rotten'],
  ['R-542', '23 Nov', 'Electrician', 'Plumber', 2, 12, 'Immersion heater cold, it was the ballcock'],
  ['R-543', '23 Nov', 'Electrician', 'Electrician', 1, 3, 'Kitchen strip light gone'],
  ['R-544', '23 Nov', 'Carpenter', 'Electrician', 2, 11, 'Bathroom fan cover loose, fan had failed'],
  ['R-545', '24 Nov', 'Plumber', 'Plumber', 1, 5, 'Low pressure in the shower'],
  ['R-546', '24 Nov', 'Carpenter', 'Carpenter', 1, 6, 'Front door dropped, hard to lock'],
  ['R-547', '24 Nov', 'Electrician', 'Plumber', 2, 13, 'Boiler pump noisy, it was air in the pipes'],
  ['R-548', '24 Nov', 'Plumber', 'Plumber', 1, 4, 'Washing machine tap leaking'],
  ['R-549', '25 Nov', 'Electrician', 'Electrician', 1, 4, 'Smoke alarm chirping'],
  ['R-550', '25 Nov', 'Carpenter', 'Carpenter', 1, 5, 'Skirting board come away'],
  ['R-551', '25 Nov', 'Carpenter', 'Plumber', 2, 14, 'Bath panel loose, waste pipe leaking'],
  ['R-552', '25 Nov', 'Plumber', 'Plumber', 1, 6, 'Hot tap runs cold for minutes'],
  ['R-553', '26 Nov', 'Electrician', 'Electrician', 1, 5, 'Hall switch stuck'],
  ['R-554', '26 Nov', 'Plumber', 'Plumber', 1, 3, 'Basin blocked'],
  ['R-555', '26 Nov', 'Plumber', 'Electrician', 2, 12, 'Towel rail cold, it was the fuse'],
  ['R-556', '26 Nov', 'Carpenter', 'Carpenter', 1, 4, 'Wardrobe rail fallen down'],
  ['R-557', '27 Nov', 'Plumber', 'Plumber', 1, 5, 'Toilet seat and cistern lid loose'],
  ['R-558', '27 Nov', 'Electrician', 'Carpenter', 2, 13, 'Door closer buzzing, frame had dropped'],
  ['R-559', '27 Nov', 'Electrician', 'Electrician', 1, 4, 'Cooker hood light out'],
  ['R-560', '27 Nov', 'Carpenter', 'Carpenter', 1, 6, 'Stair carpet strip lifting'],
];
const wrong = JOBS.filter((j) => j[2] !== j[3]);
const right = JOBS.filter((j) => j[2] === j[3]);
const avg = (js: typeof JOBS) => js.reduce((n, j) => n + j[5], 0) / js.length;

const DESKTOP: Omit<DesktopConfig, 'phases'> = {
  user: { name: 'Sam Whitlock', email: ME, role: 'Business Analyst' },
  company: 'Harrow Vale Homes',
  time: 'Thu 09:10',
  apps: ['mail', 'sheet', 'board', 'browser', 'files', 'ai'],
  contacts: [
    { name: 'Grace Okoye', role: 'Head of Change, project sponsor', email: GRACE },
    { name: 'Denise Carr', role: 'Repairs Manager', email: DENISE },
    { name: 'Paul Renshaw', role: 'Communications Director', email: PAUL },
    { name: 'Nisha Verma', role: 'Lead Developer', email: NISHA },
    { name: 'Fixwell integrations', role: 'The repairs contractor’s systems team', email: FIXWELL, helpsWith: 'what Fixwell’s booking system can do' },
  ],
  homepage: WIKI,
  workbook: workbookStarter([
    { name: 'Findings', rows: [['Question', 'Answer'], ['Jobs in the sample', ''], ['Jobs where the wrong trade was sent first', ''], ['As a share of all jobs (%)', ''], ['Average days to fix, right trade first', ''], ['Average days to fix, wrong trade first', '']] },
    { name: 'New_process', rows: [['Step', 'Who', 'What happens'], ...[1, 2, 3, 4, 5, 6, 7, 8].map((n) => [n, '', ''])] },
    { name: 'repairs', rows: [['Job', 'Reported', 'Trade sent first', 'Trade needed', 'Visits', 'Days to fix', 'What the tenant said'], ...JOBS] },
  ]),
  workbookName: 'repairs_november.xlsx',
  work: {
    board: {
      boards: [
        {
          id: 'rep',
          name: 'Online repairs',
          style: 'jira',
          key: 'REP',
          statuses: ['Backlog', 'Ready', 'In Progress', 'Done'],
          people: ['Sam Whitlock', 'Nisha Verma', 'Denise Carr'],
          items: [
            { id: 'REP-10', title: 'Example of a good story: see my repairs', status: 'Done', owner: 'Nisha Verma', type: 'Story', priority: 'Medium', description: 'As a tenant, I want to see the repairs I have reported, so that I know what is happening without phoning.\n\nAcceptance criteria:\n- Given I am signed in, when I open Repairs, then I see each repair with its date and status, newest first.\n- Given I have none, then I see “No repairs yet” and a button to report one.' },
            { id: 'REP-14', title: 'As a tenant, I choose a two-hour appointment slot', status: 'Ready', owner: 'Nisha Verma', type: 'Story', priority: 'High', description: 'Agreed with Denise on 20 November. Slots: 8–10, 10–12, 12–2, 2–4, 4–6.' },
            { id: 'REP-31', title: 'Test: the address of the tenant who last used the computer is shown', status: 'Backlog', owner: 'Nisha Verma', type: 'Bug', priority: 'Medium', description: 'User testing, 9 December. On the shared computer in the community centre, the form opened with the previous tenant’s name, address and phone number filled in.', phase: 'juggling' },
            { id: 'REP-32', title: 'Test: photo upload fails on some phones', status: 'Backlog', owner: 'Nisha Verma', type: 'Bug', priority: 'Medium', description: 'User testing, 9 December. Photos over 10 MB don’t upload on two of six phones. The report still sends without the photo.', phase: 'juggling' },
            { id: 'REP-33', title: 'Test: the logo is slightly off-centre on tablets', status: 'Backlog', owner: 'Nisha Verma', type: 'Bug', priority: 'Medium', description: 'User testing, 9 December.', phase: 'juggling' },
          ],
        },
      ],
    },
  },
  inbox: [
    {
      id: 'm-grace',
      from: `Grace Okoye <${GRACE}>`,
      to: [ME],
      date: 'Thu 09:00',
      subject: 'Online repairs: the case and the stories',
      body: `Morning Sam,\n\nTwo things before the project board:\n\n1. What does the way we do it now cost us? November’s sample is in your spreadsheet (repairs). Fill in the Findings sheet. A “wrong trade” job is one where we sent someone who couldn’t fix it.\n2. Your interview notes are on the wiki (${WIKI}). Turn them into three user stories on the Online repairs board, for: describing the problem so the right trade is sent; an emergency; and being told what’s happening. Use type Story, give each a priority, and write acceptance criteria that Nisha’s team can test. REP-10 is a good example.\n\nGrace`,
    },
    {
      id: 'm-nisha',
      phase: 'curveball',
      from: `Nisha Verma <${NISHA}>`,
      to: [ME],
      date: 'Thu 09:41',
      subject: 'REP-14: stuck on the two-hour slots',
      body: 'Sam, we started REP-14 and I don’t think it can be built. The slots come from Fixwell’s booking system, and I can’t find two-hour ones anywhere in it. Denise swears they were agreed. Can you find out what’s really possible and give me a requirement I can build? We’re stopped until then.\n\nNisha',
    },
    {
      id: 'm-uat',
      phase: 'juggling',
      from: `Nisha Verma <${NISHA}>`,
      to: [ME],
      date: 'Thu 09:55',
      subject: 'Three bugs from user testing: which matter?',
      body: 'Three from yesterday’s user testing: REP-31, 32 and 33. They’re all sitting at Medium. Please set the priorities by what they do to tenants, so we fix the right one first. We go live on 11 January.\n\nNisha',
    },
    {
      id: 'm-denise',
      phase: 'juggling',
      from: `Denise Carr <${DENISE}>`,
      to: [ME],
      date: 'Thu 09:56',
      subject: 'What will my team actually do?',
      body: `Sam, I’m briefing the call handlers on Monday and I’ve nothing to show them. On your New_process sheet, please write how a repair will work from 11 January, step by step: who does what, from the tenant noticing a problem to the job being done. Today’s steps are on the wiki (${WIKI}/as-is). Include what happens in an emergency, and for people who can’t go online.\n\nDenise`,
    },
    {
      id: 'm-paul',
      phase: 'juggling',
      from: `Paul Renshaw <${PAUL}>`,
      to: [ME],
      date: 'Thu 09:58',
      subject: 'Let’s add an AI chatbot!',
      body: 'Hi Sam,\n\nSaw a brilliant demo last night. Tenants could just chat to report a repair! It would make a great launch story. Can you add it to the requirements for 11 January? I’ve told the team it’s only a small extra.\n\nPaul',
    },
  ],
  replies: [
    {
      id: 'fixwell-slots',
      to: FIXWELL,
      mustMention: [['slot', 'two-hour', '2-hour', 'appointment', 'window']],
      reply: { from: `Fixwell integrations <${FIXWELL}>`, subject: 'Re: appointment slots', body: 'Hi Sam,\n\nOur booking system has two slots a day: morning (8 to 1) and afternoon (12 to 5). We can’t offer two-hour slots, and it isn’t planned.\n\nWhat we can do: our engineer’s van sends a text when they’re on the way, about 30 minutes before. It’s free, and just needs the tenant’s mobile number in the booking.\n\nThanks, Fixwell' },
      otherwise: { from: `Fixwell integrations <${FIXWELL}>`, subject: 'Re: your email', body: 'Hi, which part of our booking system is it about?' },
    },
  ],
  pages: [
    {
      url: WIKI,
      site: 'Harrow Vale Homes · Project wiki',
      title: 'Online repairs',
      blocks: [
        { kind: 'h1', text: 'Online repairs' },
        { kind: 'p', text: 'Goal: tenants report a repair online and get the right person first time. Going live 11 January, with £64,000 approved.\n\nIn scope: report a repair, choose an appointment, follow its progress.\nOut of scope for launch: anything to do with rent, complaints or live chat. Changes to scope go to the project board with their cost, time and benefit.' },
        { kind: 'link', text: 'How it works now', url: `${WIKI}/as-is` },
        { kind: 'link', text: 'Interview notes', url: `${WIKI}/interviews` },
      ],
    },
    {
      url: `${WIKI}/as-is`,
      site: 'Harrow Vale Homes · Project wiki',
      title: 'How it works now',
      blocks: [
        { kind: 'h1', text: 'How it works now' },
        { kind: 'table', columns: ['Step', 'Who', 'What happens'], rows: [[1, 'Tenant', 'Phones, 8am to 6pm. Average wait 11 minutes'], [2, 'Call handler', 'Types what they hear, and picks a trade from memory'], [3, 'Call handler', 'Emails the job to Fixwell'], [4, 'Fixwell', 'Books a visit and posts a letter'], [5, 'Engineer', 'Visits. If it’s the wrong trade, back to step 3'], [6, 'Tenant', 'Phones to ask what’s happening (4 in 10 calls)']] },
      ],
    },
    {
      url: `${WIKI}/interviews`,
      site: 'Harrow Vale Homes · Project wiki',
      title: 'Interview notes',
      blocks: [
        { kind: 'h1', text: 'Interview notes' },
        { kind: 'h2', text: 'Denise Carr, Repairs Manager' },
        { kind: 'p', text: '“Tenants say ‘there’s water’ and we send a plumber. They need to be asked: which room, what’s it doing, is it near anything electrical? And a photo would help so much.”\n\n“If it’s gas, flooding or no power, it’s not a form. They must phone the emergency line, 0800 555 0142, day or night, and for gas ring the National Gas Emergency Service first, on 0800 111 999. We aim to make safe in four hours.”' },
        { kind: 'h2', text: 'Mrs Bell, tenant for 22 years' },
        { kind: 'p', text: '“I never know if they’re coming. I took a day off twice. A text would do me.”\n\n“My eyes aren’t good, so not tiny writing please.”' },
        { kind: 'h2', text: 'Call handlers' },
        { kind: 'p', text: '“Half my day is people asking where their repair is up to. The states are simple: received, booked, on the way, done.”' },
      ],
    },
  ],
};

export const BA_JOB_SIM = jobSimulation({
  testId: 'test-sim-ba-01',
  questionId: 'ba-sim-desk',
  role: 'Business Analyst',
  company: 'Harrow Vale Homes',
  day: 'Thursday at Harrow Vale Homes',
  description:
    'A morning on a housing association’s online repairs project, in five timed parts on a full desktop: find what the current process costs from real jobs, and turn interviews into user stories a team can build and test; replace a requirement that can’t be met; rank test defects, map the new process and hold the scope; then brief the project board. 40 minutes.',
  skillsTested: ['Requirements', 'User Stories', 'Process Analysis', 'Data Analysis', 'Stakeholder Management', 'User Testing'],
  roles: ['Business Analyst'],
  category: 'Consulting',
  scenario: `You're Sam Whitlock, a business analyst at Harrow Vale Homes, a housing association with 6,000 homes. The project puts repair requests online, and goes live on 11 January.

Your work computer has Mail, the Spreadsheet (a sample of November's repairs), the Board (the project's stories and bugs), the Browser (the project wiki), Files and an AI assistant.`,
  briefing: `You're Sam Whitlock, a business analyst at Harrow Vale Homes, a housing association with 6,000 homes. It's 9:10 on Thursday 10 December. Your project puts repair requests online.

Your sponsor: Grace Okoye, Head of Change.
Your tools: Mail, the Spreadsheet (repairs_november.xlsx), the Board (Online repairs), the Browser (the project wiki, with interview notes and today's process), Files and an AI assistant.`,
  briefs: {
    core: 'Read Grace’s email. Fill in the Findings sheet from the repairs data, then write the three user stories on the board from your interview notes.',
    curveball: 'REP-14 may be impossible. Find out what Fixwell’s system can do, then update REP-14’s description and tell Nisha.',
    juggling: 'Set priorities for the three test bugs (REP-31, 32, 33). Write the new process for Denise’s team on the New_process sheet. Reply to Paul about the chatbot.',
    report: 'Email Grace the summary for the project board: what today’s process costs, what the new one will do, what changed, and the risks.',
  },
  partMinutes: { curveball: 5, juggling: 12, report: 6 },
  desktop: DESKTOP,
  checks: [
    ['core', 'Wrong trade first', 'sheet:=Findings!B3', String(wrong.length)],
    ['core', 'as a share of jobs', 'sheet:=IF(Findings!B4<=1,Findings!B4*100,Findings!B4)', String((wrong.length / JOBS.length) * 100)],
    ['core', 'Average days, right trade', 'sheet:=ROUND(Findings!B5,1)', avg(right).toFixed(1)],
    ['core', 'Average days, wrong trade', 'sheet:=ROUND(Findings!B6,1)', avg(wrong).toFixed(1)],
    ['core', 'Wrote three stories', 'newitemcount:rep:Story', '3|4|5'],
    ['core', 'The stories', 'newitems:rep:Story', {
      rubric: [
        'Each says who, what and why: as a tenant, I want something, so that there’s a reason',
        'Describing the problem: guided questions about the room, what’s happening and anything electrical nearby, with an optional photo, so the right trade is sent',
        'Emergency: gas, flooding or no power stops the form and shows the emergency line 0800 555 0142, and the gas emergency number 0800 111 999 for gas',
        'Updates: a text when the repair is received, booked, on the way and done',
        'Acceptance criteria that can be tested, in the form given, when, then',
        'The emergency story has the highest priority',
      ],
    }],
    ['curveball', 'Asked Fixwell what its system can do', 'received:fixwell-slots', 'true'],
    ['curveball', 'REP-14, rewritten', 'item:rep:REP-14:description', {
      rubric: ['Two slots: morning, 8 to 1, or afternoon, 12 to 5', 'A text when the engineer is on the way, about 30 minutes before, which needs the tenant’s mobile number', 'Testable acceptance criteria: given, when, then'],
    }],
    ['curveball', 'The email to Nisha', `mail:${NISHA}`, { rubric: ['Says what’s possible: morning or afternoon slots only, no two-hour slots, confirmed by Fixwell', 'Says REP-14 is updated and ready to build, with the on-the-way text instead', 'Says Denise will be told, or has agreed, as she expected two-hour slots'] }],
    ['juggling', 'Showing another tenant’s details is the most serious', 'item:rep:REP-31:priority', 'Highest|High'],
    ['juggling', 'The logo is the least', 'item:rep:REP-33:priority', 'Low|Lowest'],
    ['juggling', 'The new process for Denise’s team', 'sheet:=TEXTJOIN(" | ",TRUE,New_process!B2:C9)', {
      rubric: [
        'In order, each step with who does it: the tenant reports online with guided questions and a photo, the right trade is chosen from the answers, the job goes to Fixwell, the engineer visits',
        'The tenant picks a morning or afternoon slot, and gets texts when it’s received, booked, on the way and done',
        'Emergencies (gas, flooding, no power) leave the form and go to the emergency line',
        'People who can’t go online still phone, and the call handler fills in the same questions for them',
        'Clear enough for a call handler to follow',
      ],
    }],
    ['juggling', 'The reply to Paul', `mail:${PAUL}`, {
      rubric: [
        'Says no for 11 January, plainly and politely: chat is out of scope for launch',
        'Explains the effect: it isn’t a small extra, and adding it now would put the launch date and £64,000 budget at risk',
        'Offers the route: a change request to the project board with its cost, time and benefit, after launch',
        'Asks what he’s trying to achieve, or offers a launch story from what tenants gain now',
      ],
    }],
    ['report', 'The summary for the project board', `mail:${GRACE}`, {
      rubric: [
        `What it costs now: ${wrong.length} of ${JOBS.length} jobs (${(wrong.length / JOBS.length) * 100}%) sent the wrong trade first, taking about ${Math.round(avg(wrong))} days instead of ${Math.round(avg(right))}`,
        'What the new service does about it: guided questions and photos, and texts that cut calls asking what’s happening',
        'What changed: morning or afternoon slots with an on-the-way text, not two-hour slots, because of Fixwell’s system',
        'Flags the safety problem: R-507, a smell of gas, was sent to a plumber and took 9 days, so emergencies must be caught now, not only when the new form goes live (R-515, a sparking cooker switch left 3 days, is another)',
        'Risks to the launch: the bug showing another tenant’s details must be fixed first; chat is not in scope',
      ],
    }],
  ],
});
