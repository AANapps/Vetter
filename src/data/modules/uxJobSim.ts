import { DesktopConfig } from '../../lib/desktop';
import { libraryPage } from '../../lib/libraryApps';
import { workbookStarter } from '../../lib/spreadsheet';
import { jobSimulation } from './jobSimKit';

/**
 * The UX/UI Designer job simulation: a Wednesday at Orchard, whose app books dentist appointments. Three environments:
 * Framekit (the design tool), the Spreadsheet (notes from six usability tests) and the Browser (the design guide).
 *
 * Core: count what the tests found, then fix the booking screen: contrast, target sizes, a missing error message and a
 * button that doesn't say what it does. Curveball: the deposit has to be shown before booking. Juggling: notes for the
 * developer on the states a drawing doesn't show, a marketing director who wants a false countdown and a ticked box,
 * and a brand green that can't be read. Report back: the design summary, which should say what the day planted: the one
 * person using a screen reader couldn't finish, and nobody over 60 was tested.
 */

const DOMAIN = 'orchard-dental.app';
const ME = `ash.linton@${DOMAIN}`;
const MEI = `mei.tanaka@${DOMAIN}`;
const RAF = `raf.costa@${DOMAIN}`;
const VICTOR = `victor.lane@${DOMAIN}`;
const GUIDE = 'design.orchard-dental.app';

const text = (id: string, name: string, value: string, x: number, y: number, w: number, h: number, size: number, color: string, more: Record<string, unknown> = {}) => ({ id, name, text: value, x, y, w, h, size, color, ...more });
const field = (id: string, name: string, value: string, y: number, border = '#8a94a0') => text(id, name, value, 20, y, 320, 46, 16, '#1e2a32', { fill: '#ffffff', border, radius: 8, pad: 12 });

const FRAMEKIT = {
  product: 'Framekit',
  file: 'Booking app, version 3',
  user: 'Ash Linton',
  swatches: [
    { name: 'Ink', hex: '#1e2a32' },
    { name: 'Slate', hex: '#55626d' },
    { name: 'Light grey', hex: '#a7b0b8' },
    { name: 'Orchard green', hex: '#3fae78' },
    { name: 'Deep green', hex: '#1c6b47' },
    { name: 'Alert red', hex: '#b3261e' },
    { name: 'Mist', hex: '#eef3f0' },
    { name: 'White', hex: '#ffffff' },
  ],
  components: [
    { id: 'error-message', name: 'Error message', layer: { text: 'Say what’s wrong and how to fix it', x: 20, y: 60, w: 320, h: 22, size: 14, weight: 500, color: '#b3261e' } },
    { id: 'price-summary', name: 'Price summary', layer: { text: 'What you’ll pay', x: 20, y: 560, w: 320, h: 52, size: 14, color: '#1e2a32', fill: '#eef3f0', radius: 8, pad: 12 } },
    { id: 'checkbox', name: 'Checkbox, empty', layer: { text: '☐  Label', x: 20, y: 500, w: 320, h: 44, size: 14, color: '#1e2a32', tap: true } },
    { id: 'info-note', name: 'Information note', layer: { text: 'Something useful to know', x: 20, y: 500, w: 320, h: 44, size: 14, color: '#1e2a32', fill: '#eef3f0', radius: 8, pad: 12 } },
  ],
  frames: [
    {
      id: 'book',
      name: 'Your details',
      w: 360,
      h: 700,
      about: 'The last step before an appointment is booked. Shown with a phone number that’s too short.',
      layers: [
        { id: 'header', name: 'Header', x: 0, y: 0, w: 360, h: 64, fill: '#1c6b47' },
        text('title', 'Title', 'Your details', 20, 18, 240, 28, 20, '#ffffff', { weight: 600 }),
        text('close', 'Close button', '✕', 326, 24, 18, 18, 16, '#ffffff', { tap: true, align: 'center' }),
        text('slot', 'Chosen time', 'Check-up with Dr Amin\nThursday 17 December, 10:20', 20, 82, 320, 46, 16, '#1e2a32', { weight: 500 }),
        text('name-label', 'Name label', 'Full name', 20, 146, 320, 20, 14, '#1e2a32', { weight: 500 }),
        field('name-field', 'Name field', 'Priya Nair', 170),
        text('phone-label', 'Phone label', 'Mobile number', 20, 234, 320, 20, 14, '#1e2a32', { weight: 500 }),
        field('phone-field', 'Phone field', '07700 9001', 258, '#b3261e'),
        text('hint', 'Phone hint', 'We’ll text you a reminder the day before', 20, 340, 320, 20, 14, '#a7b0b8'),
        text('reason-label', 'Reason label', 'Anything the dentist should know? (optional)', 20, 380, 320, 20, 14, '#1e2a32', { weight: 500 }),
        field('reason-field', 'Reason field', '', 404),
        text('book-btn', 'Main button', 'Submit', 20, 630, 320, 30, 16, '#ffffff', { fill: '#3fae78', radius: 8, align: 'center', weight: 600, tap: true, link: 'done' }),
      ],
    },
    {
      id: 'done',
      name: 'Booked',
      w: 360,
      h: 700,
      about: 'Shown once the appointment is booked.',
      layers: [
        { id: 'd-header', name: 'Header', x: 0, y: 0, w: 360, h: 64, fill: '#1c6b47' },
        text('d-title', 'Title', 'You’re booked in', 20, 18, 300, 28, 20, '#ffffff', { weight: 600 }),
        text('d-slot', 'Chosen time', 'Check-up with Dr Amin\nThursday 17 December, 10:20\n14 Orchard Street, Leeds', 20, 90, 320, 70, 16, '#1e2a32'),
        text('d-cal', 'Calendar button', 'Add to calendar', 20, 190, 320, 48, 16, '#1c6b47', { fill: '#ffffff', border: '#1c6b47', radius: 8, align: 'center', weight: 600, tap: true }),
        text('d-change', 'Change link', 'Change or cancel this appointment', 20, 254, 320, 44, 16, '#1c6b47', { tap: true }),
      ],
    },
  ],
  comments: [{ id: 'raf-1', frame: 'book', x: 342, y: 281, by: 'Raf Costa', text: 'Building this now. The drawing shows one state. What happens while it’s sending, when does the error appear, and what if the time has just been taken by someone else? Please put it in the handoff notes.' }],
};

// Six people booked a check-up on the current screen. Problems, one row each
const NOTES: (string | number)[][] = [
  ['Person', 'Age', 'Booked it?', 'Problem', 'What we saw'],
  ['P1', 29, 'Yes', 'Error unclear', 'Saw the red box round the phone number, didn’t know what was wrong. Retyped it three times.'],
  ['P1', 29, 'Yes', 'Button label', '“Submit what? Is that it booked?”'],
  ['P2', 41, 'Yes', 'Hint not seen', 'Asked if we’d send a reminder. The grey text says so.'],
  ['P2', 41, 'Yes', 'Error unclear', '“It’s gone red. Why?”'],
  ['P3', 34, 'Yes', 'Button label', 'Stopped with a thumb over Submit, worried about being charged.'],
  ['P4', 52, 'Yes', 'Error unclear', 'Thought red meant the phone number was required.'],
  ['P4', 52, 'Yes', 'Close too small', 'Took four taps to close the page.'],
  ['P5', 38, 'No', 'Error unclear', 'Uses a screen reader. Nothing was read out when the number was wrong. Gave up after six minutes.'],
  ['P6', 45, 'Yes', 'Error unclear', 'Noticed the red only after pressing Submit twice.'],
  ['P6', 45, 'Yes', 'Hint not seen', 'Held the phone closer to read the grey text, then skipped it.'],
];

const DESKTOP: Omit<DesktopConfig, 'phases'> = {
  user: { name: 'Ash Linton', email: ME, role: 'UX/UI Designer' },
  company: 'Orchard',
  time: 'Wed 09:20',
  apps: ['mail', 'framekit', 'sheet', 'browser', 'files', 'ai'],
  customApps: [{ id: 'framekit', label: 'Framekit', html: libraryPage('framekit', FRAMEKIT) }],
  contacts: [
    { name: 'Mei Tanaka', role: 'Design Lead', email: MEI },
    { name: 'Raf Costa', role: 'App Developer', email: RAF },
    { name: 'Victor Lane', role: 'Marketing Director', email: VICTOR },
  ],
  homepage: GUIDE,
  workbook: workbookStarter([
    { name: 'Findings', rows: [['Problem', 'People who had it (of 6)'], ['Error unclear', ''], ['Button label', ''], ['Hint not seen', ''], ['Close too small', '']] },
    { name: 'Next_test', rows: [['Plan for testing the new screen', 'Your plan'], ['Who we’ll invite (six people)', ''], ['The task, in the words we’ll say to them', ''], ['What we’ll watch and measure', ''], ['What would stop us releasing it', '']] },
    { name: 'test_notes', rows: NOTES },
  ]),
  workbookName: 'usability_tests.xlsx',
  inbox: [
    {
      id: 'm-mei',
      from: `Mei Tanaka <${MEI}>`,
      to: [ME],
      date: 'Wed 09:10',
      subject: 'The “Your details” screen',
      body: `Morning Ash,\n\nOne in four people leaves the booking on “Your details”. We watched six people use it last week, and the notes are in your spreadsheet (test_notes).\n\n1. Fill in the Findings sheet: how many of the six had each problem.\n2. Fix those problems on the screen in Framekit, following the design guide (${GUIDE}). Raf starts building this afternoon.\n\nKeep the layout people know. We’re fixing it, not redesigning it.\n\nMei`,
    },
    {
      id: 'm-legal',
      phase: 'curveball',
      from: `Mei Tanaka <${MEI}>`,
      to: [ME],
      date: 'Wed 09:42',
      subject: 'We have to show the deposit',
      body: 'Ash, something from Legal that has to go in today’s version. New patients pay a £20 deposit when they book, and we only tell them in the confirmation email. That has to change: they must see it on “Your details”, before the button.\n\nThe facts: £20 today, taken off the cost of the check-up. Refunded in full if they cancel 24 hours or more before.\n\nMake room for it where people will notice, and make sure the button doesn’t hide that they’re paying.\n\nMei',
    },
    {
      id: 'm-mei-test',
      phase: 'juggling',
      from: `Mei Tanaka <${MEI}>`,
      to: [ME],
      date: 'Wed 09:53',
      subject: 'Testing the new version next week',
      body: 'Ash, I’ve booked six sessions next Wednesday to test the new screen. Please fill in the Next_test sheet so I can start inviting people today. Look at who we had last time and choose who we most need to hear from. A line or two in each box is plenty.\n\nMei',
    },
    {
      id: 'm-victor',
      phase: 'juggling',
      from: `Victor Lane <${VICTOR}>`,
      to: [ME],
      date: 'Wed 09:55',
      subject: 'Three quick tweaks',
      body: 'Hi Ash,\n\nThree easy wins for the booking screen:\n\n1. A red banner at the top: “Only 2 slots left today!” It doesn’t need to be connected to anything, it just gets people moving.\n2. A “Send me offers” box, already ticked.\n3. Can the hint text be our Orchard green? The grey is so dull, and green is the brand.\n\nI’d love these in before Raf starts. Thanks!\nVictor',
    },
  ],
  pages: [
    {
      url: GUIDE,
      site: 'Orchard · Design guide',
      title: 'Design guide',
      blocks: [
        { kind: 'h1', text: 'Design guide' },
        { kind: 'h2', text: 'Readable' },
        { kind: 'p', text: 'We meet WCAG 2.2 AA. Text needs a contrast of at least 4.5:1 against what’s behind it (3:1 if it’s 24px or larger). Framekit shows the contrast of any text you select.\n\nOrchard green is for shapes and pictures. Its contrast with white is too low for text, or for white text on it: use Deep green.' },
        { kind: 'h2', text: 'Easy to tap' },
        { kind: 'p', text: 'Main buttons are at least 44px high. Anything else you can tap is at least 24 by 24px, and icon buttons are better at 44.' },
        { kind: 'h2', text: 'Errors' },
        { kind: 'p', text: 'Never use colour alone. Put an Error message (the component) directly under the field, saying what’s wrong and how to fix it: “Enter your postcode, like LS1 4AP”. It must be announced by screen readers.' },
        { kind: 'h2', text: 'Words' },
        { kind: 'p', text: 'A button says what happens when you press it: “Send message”, not “Submit”. If pressing it costs money, it says so.' },
        { kind: 'h2', text: 'Honest' },
        { kind: 'p', text: 'No pressure that isn’t true, no boxes ticked for people, and prices shown before they commit. These are the law as well as our promise.' },
        { kind: 'h2', text: 'Handoff notes' },
        { kind: 'p', text: 'Select a layer, open Handoff and add a note. Cover what a drawing can’t show: loading, errors, empty and success states, keyboard focus, and what a screen reader says.' },
      ],
    },
  ],
};

export const UX_JOB_SIM = jobSimulation({
  testId: 'test-sim-ux-01',
  questionId: 'ux-sim-desk',
  role: 'UX/UI Designer',
  company: 'Orchard',
  day: 'Wednesday at Orchard',
  description:
    'A morning designing a dentist-booking app, in five timed parts on a full desktop with a real design tool: turn six usability tests into findings and fix the screen they’re about; fit in a price people must see; write handoff notes, plan the next test and answer a director who wants a fake countdown; then sum up the design and its limits. 40 minutes.',
  skillsTested: ['Usability Findings', 'User Research', 'Interface Design', 'Accessibility', 'UX Writing', 'Developer Handoff', 'Design Judgement'],
  roles: ['UX/UI Designer'],
  category: 'Design',
  scenario: `You're Ash Linton, a UX/UI designer at Orchard, an app for booking dentist appointments. It's Wednesday morning, and the developer starts building your screen this afternoon.

Your work computer has Mail, Framekit (the design tool), the Spreadsheet (notes from six usability tests), the Browser (the design guide), Files and an AI assistant.`,
  briefing: `You're Ash Linton, a UX/UI designer at Orchard, an app for booking dentist appointments. It's 9:20 on Wednesday.

Your manager: Mei Tanaka, Design Lead.
Your tools: Mail, Framekit (the design tool: click a layer to change it, drag it to move it), the Spreadsheet (usability_tests.xlsx), the Browser (the design guide), Files and an AI assistant.`,
  briefs: {
    core: 'Read Mei’s email. Fill in the Findings sheet from the test notes, then fix the problems on “Your details” in Framekit, following the design guide.',
    curveball: 'Legal needs the £20 deposit shown before people book. Add it to “Your details”.',
    juggling: 'Answer Raf’s comment with handoff notes in Framekit. Plan next week’s test on the Next_test sheet. Reply to Victor about his three tweaks, and make any that are right.',
    report: 'Email Mei the design summary: what you changed and the evidence for each, what you decided against, and what we still don’t know.',
  },
  partMinutes: { curveball: 5, juggling: 12, report: 6 },
  desktop: DESKTOP,
  checks: [
    ['core', 'Error unclear: 5 of 6 people', 'sheet:=Findings!B2', '5'],
    ['core', 'Button label: 2', 'sheet:=Findings!B3', '2'],
    ['core', 'Hint not seen: 2', 'sheet:=Findings!B4', '2'],
    ['core', 'The hint can be read (4.5:1 or more)', 'app:framekit:audit.hint.contrastPass', 'true'],
    ['core', 'The main button is big enough to tap', 'app:framekit:audit.book-btn.goodTarget', 'true'],
    ['core', 'and its words can be read', 'app:framekit:audit.book-btn.contrastPass', 'true'],
    ['core', 'The close button is big enough to tap', 'app:framekit:audit.close.minTarget', 'true'],
    ['core', 'The screen has an error message in words', 'app:framekit:uses.book.error-message', 'true'],
    ['curveball', 'The price is on the screen before the button', 'app:framekit:uses.book.price-summary', 'true'],
    ['curveball', 'The screen’s words, with the error, price and button', 'app:framekit:text.book', {
      rubric: [
        'The error says what’s wrong with the mobile number and how to fix it, such as enter all 11 digits, like 07700 900123',
        'The deposit: £20 today, taken off the cost of the check-up',
        'Refunded in full if cancelled 24 hours or more before',
        'The button says what happens, including the payment, such as “Pay £20 and book”',
      ],
    }],
    ['juggling', 'The handoff notes', 'app:framekit:noteText', {
      rubric: [
        'While sending: the button shows it’s booking and can’t be pressed twice',
        'The error: when it appears (leaving the field or pressing the button), focus moves to the field and a screen reader announces it',
        'If the time has just been taken: say so, keep the details typed, and offer the next times without taking the deposit',
        'Specific enough for a developer to build from',
      ],
    }],
    ['juggling', 'Raf’s comment is resolved', 'app:framekit:comments.raf-1.resolved', 'true'],
    ['juggling', 'The plan for the next test', 'sheet:=TEXTJOIN(" | ",TRUE,Next_test!B2:B5)', {
      rubric: [
        'Invites people last time missed: screen reader users, and patients over 60',
        'A realistic task that doesn’t lead them, such as book a check-up for next week, without saying which button to press',
        'Measures whether they finish without help, where they get stuck, and whether they knew about the £20 before paying',
        'A clear bar for not releasing, such as anyone unable to book, or not realising they’d pay',
      ],
    }],
    ['juggling', 'The reply to Victor', `mail:${VICTOR}`, {
      rubric: [
        'No to the banner: it isn’t true, and false urgency misleads patients and breaks consumer law; offers showing the real number of slots left',
        'No to the ticked box: people have to choose offers themselves; offers an empty box or asking after booking',
        'No to green hint text: the contrast is too low to read; the hint is now darker, and green stays in shapes',
        'Friendly, with reasons and alternatives for each',
      ],
    }],
    ['report', 'The design summary for Mei', `mail:${MEI}`, {
      rubric: [
        'What changed, with evidence: error message in words (5 of 6 were confused), a clearer button label (2 of 6), darker hint text (2 of 6), bigger close button',
        'The deposit is shown before the button, and what was turned down from Victor and why',
        'Flags P5: the person using a screen reader couldn’t book at all, so this shuts patients out and must be tested again with screen reader users',
        'Says the limits: six people, none over 60, on the old design, so test the new version, including older patients, and watch how many leave the screen',
      ],
    }],
  ],
});
