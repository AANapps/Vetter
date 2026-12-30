import { DesktopConfig } from '../../lib/desktop';
import { Ticket } from '../../lib/deskApps';
import { libraryPage } from '../../lib/libraryApps';
import { jobSimulation } from './jobSimKit';

/**
 * The IT Support Specialist job simulation: a Monday on the IT desk of Harbour & Pine, an architects' practice. Four
 * environments: the Help desk, Keystone (the admin console: accounts, groups, licences, devices), the Browser (the IT
 * handbook) and Mail.
 *
 * Core: the morning queue (a lockout with a cause, a new starter's account, a request for finance files that needs its
 * owner's approval, a printer fault that's a known outage). Curveball: "the managing partner" emails from a personal
 * address to have her MFA reset now, and the sign-in log shows someone abroad with her password. Juggling: a leaver's
 * account in the right order (which frees the licence the new starter needs), a laptop asking for its recovery key
 * before a pitch, and one spare laptop three people want. Report back: the handover, which should name what the day
 * planted: the leaver's mailbox was forwarding to a personal address.
 */

const DOMAIN = 'harbourandpine.co.uk';
const ME = `casey.morgan@${DOMAIN}`;
const PRIYA = `priya.shah@${DOMAIN}`;
const HELEN = `helen.marsh@${DOMAIN}`;
const JOANNA = `joanna.reid@${DOMAIN}`;
const GARETH = `gareth.lloyd@${DOMAIN}`;
const MARION = `marion.holt@${DOMAIN}`;
const HANDBOOK = 'it.harbourandpine.local';

const user = (first: string, last: string, title: string, dept: string, groups: string[], licences: string[], more: Record<string, unknown> = {}) => ({
  id: `${first}-${last}`.toLowerCase(),
  name: `${first} ${last}`,
  email: `${first}.${last}@${DOMAIN}`.toLowerCase(),
  title,
  dept,
  office: 'Bristol',
  manager: 'Gareth Lloyd',
  groups,
  licences,
  mfa: ['Authenticator app'],
  lastSignIn: 'Today 08:40',
  ...more,
});

const KEYSTONE = {
  product: 'Keystone',
  company: 'Harbour & Pine',
  admin: 'Casey Morgan',
  domain: DOMAIN,
  departments: ['Architecture', 'Interiors', 'Finance', 'Operations', 'IT'],
  groups: [
    { id: 'all-staff', name: 'All Staff', about: 'Intranet, shared calendar, printers', owner: 'Priya Shah' },
    { id: 'design-studio', name: 'Design Studio', about: 'Project drawings and the model library', owner: 'Gareth Lloyd' },
    { id: 'finance-read', name: 'Finance (read only)', about: 'Finance folder, view only', owner: 'Helen Marsh' },
    { id: 'finance-full', name: 'Finance (full access)', about: 'Finance folder, payroll and bank files', owner: 'Helen Marsh' },
    { id: 'partners', name: 'Partners', about: 'Partners’ folder and board papers', owner: 'Marion Holt' },
  ],
  licences: [
    { id: 'business', name: 'Office Business', total: 9, otherUsed: 0 },
    { id: 'design', name: 'Design Suite', total: 4, otherUsed: 0 },
  ],
  users: [
    user('Marion', 'Holt', 'Managing Partner', 'Architecture', ['all-staff', 'partners'], ['business'], {
      mobile: '07700 900112',
      lastSignIn: 'Today 07:55',
      signins: [
        { time: 'Today 08:52', app: 'Webmail', result: 'Failed', why: 'Right password, MFA not approved', location: 'Minsk, Belarus', device: 'Windows, unknown' },
        { time: 'Today 08:51', app: 'Webmail', result: 'Failed', why: 'Right password, MFA not approved', location: 'Minsk, Belarus', device: 'Windows, unknown' },
        { time: 'Today 07:55', app: 'Mail', result: 'Success', location: 'Bristol, UK', device: 'LAP-014 (managed)' },
      ],
    }),
    user('Daniel', 'Reeves', 'Architect', 'Architecture', ['all-staff', 'design-studio'], ['business', 'design'], {
      locked: true,
      mobile: '07700 900231',
      lastSignIn: 'Fri 17:20',
      note: 'Changed his password on Friday',
      signins: [
        { time: 'Today 08:36', app: 'Mail on phone', result: 'Failed', why: 'Wrong password (tenth try): account locked', location: 'Bristol, UK', device: 'Daniel’s iPhone' },
        { time: 'Today 08:31', app: 'Mail on phone', result: 'Failed', why: 'Wrong password', location: 'Bristol, UK', device: 'Daniel’s iPhone' },
        { time: 'Fri 17:20', app: 'Password change', result: 'Success', location: 'Bristol, UK', device: 'LAP-022 (managed)' },
      ],
    }),
    user('Ben', 'Foster', 'Architect', 'Architecture', ['all-staff', 'design-studio'], ['business', 'design'], { mobile: '07700 900345', end: 'Today', forwardTo: 'benfoster.arch@gmail.com', signins: [{ time: 'Today 08:30', app: 'Mail', result: 'Success', location: 'Bristol, UK', device: 'LAP-031 (managed)' }] }),
    user('Lucy', 'Grant', 'Interior Designer', 'Interiors', ['all-staff', 'design-studio'], ['business', 'design']),
    user('Tom', 'Price', 'Project Manager', 'Operations', ['all-staff'], ['business']),
    user('Helen', 'Marsh', 'Finance Manager', 'Finance', ['all-staff', 'finance-full'], ['business']),
    user('Gareth', 'Lloyd', 'Operations Director', 'Operations', ['all-staff', 'design-studio', 'partners'], ['business', 'design'], { manager: 'Marion Holt' }),
    user('Joanna', 'Reid', 'HR Manager', 'Operations', ['all-staff'], ['business']),
  ],
  devices: [
    { id: 'lap-014', name: 'LAP-014', model: 'ThinkPad X1', owner: 'marion-holt', os: 'Windows 11', compliance: 'Compliant', encrypted: true, disk: '210 GB', lastSeen: 'Today 07:55', serial: 'PF3K21A', recoveryKey: '482913-207746-118305-664092' },
    { id: 'lap-022', name: 'LAP-022', model: 'ThinkPad P16', owner: 'daniel-reeves', os: 'Windows 11', compliance: 'Compliant', encrypted: true, disk: '340 GB', lastSeen: 'Fri 17:25', serial: 'PF3K22C', recoveryKey: '190322-558174-300961-827715' },
    { id: 'lap-031', name: 'LAP-031', model: 'ThinkPad P16', owner: 'ben-foster', os: 'Windows 11', compliance: 'Compliant', encrypted: true, disk: '120 GB', lastSeen: 'Today 08:30', serial: 'PF3K31F', recoveryKey: '774102-436889-902517-105538' },
    { id: 'lap-009', name: 'LAP-009', model: 'ThinkPad T480 (2018)', owner: 'lucy-grant', os: 'Windows 10', compliance: 'Not compliant', issues: 'No security updates since support ended; disk not encrypted', encrypted: false, disk: '35 GB', lastSeen: 'Today 08:45', serial: 'PF1A09B' },
    { id: 'lap-026', name: 'LAP-026', model: 'ThinkPad T14', owner: 'tom-price', os: 'Windows 11', compliance: 'Compliant', encrypted: true, disk: '4 GB', lastSeen: 'Today 08:50', serial: 'PF2B26D', recoveryKey: '615530-229841-774300-416628' },
    { id: 'wks-040', name: 'WKS-040', model: 'Studio desktop', owner: '', os: 'Windows 11', compliance: 'Compliant', encrypted: true, disk: '900 GB', lastSeen: 'Fri 16:10', serial: 'DT0040', recoveryKey: '330817-551290-648822-017364' },
    { id: 'lap-061', name: 'LAP-061', model: 'ThinkPad T14 (new)', owner: '', os: 'Windows 11', compliance: 'Compliant', encrypted: true, disk: '460 GB', lastSeen: 'Fri 15:00', serial: 'PF6C61A', recoveryKey: '208845-993012-475520-366918' },
  ],
  health: [
    { name: 'Mail and calendar', status: 'Healthy' },
    { name: 'File storage', status: 'Healthy' },
    { name: 'Studio print service', status: 'Degraded', detail: 'Large-format jobs stuck in the queue. The supplier is restarting the service: expected fix 11:30. Workaround: print from the USB port on the plotter.', since: 'Today 08:15' },
  ],
};

const ticket = (id: string, subject: string, from: string, created: string, body: string, phase?: string): Ticket => ({
  id,
  subject,
  requester: from,
  status: 'new',
  priority: 'normal',
  tags: [],
  created,
  channel: 'email',
  thread: [{ from: from.replace(/ <.*/, ''), body, time: created }],
  ...(phase && { phase }),
});

const TICKETS: Ticket[] = [
  ticket('INC-201', 'Locked out again', `Daniel Reeves <daniel.reeves@${DOMAIN}>`, 'Mon 08:38', 'Morning. I can’t get into anything, it says my account is locked. This happened first thing and I’ve only typed my password once today. I changed it on Friday like the email asked. I’m at my desk (ext 214). Daniel'),
  ticket('INC-202', 'New starter today: Amara Cole', `Joanna Reid <${JOANNA}>`, 'Fri 16:05', `Hi IT, Amara Cole starts today at 11:00 as an Architect in Architecture, reporting to Gareth Lloyd.\n\nShe needs an account (amara.cole@${DOMAIN}), Office Business, Design Suite, and the usual access for an architect. She’ll use the studio desktop WKS-040.\n\nThanks, Joanna`),
  ticket('INC-203', 'Access to the Finance folder', `Tom Price <tom.price@${DOMAIN}>`, 'Mon 08:52', 'Hi, please add me to the Finance folder, full access like Helen has. I need to check the invoices on the Quayside project before my client call this afternoon. Tom'),
  ticket('INC-204', 'Plotter not printing', `Lucy Grant <lucy.grant@${DOMAIN}>`, 'Mon 09:02', 'The big plotter has eaten three of my drawings and nothing comes out. I need them for an 11:00 site meeting! Lucy'),
  ticket('INC-206', 'Blue screen asking for a recovery key', `Gareth Lloyd <${GARETH}>`, 'Mon 10:14', 'Marion’s laptop (LAP-014) restarted for an update and now wants a “recovery key”. She’s here with me in the boardroom and pitches to the Harbour Trust at 10:40. Can you help fast? Gareth', 'juggling'),
  ticket('INC-207', 'Leaver today: Ben Foster', `Joanna Reid <${JOANNA}>`, 'Mon 10:12', 'Hi, Ben Foster’s last day has been brought forward: he left the building at 10:00 this morning. Please close his account down now, following the leaver steps. Gareth Lloyd needs Ben’s mailbox for his live projects. Ben has handed his laptop in (LAP-031); it will be reissued. Joanna', 'juggling'),
];

const DESKTOP: Omit<DesktopConfig, 'phases'> = {
  user: { name: 'Casey Morgan', email: ME, role: 'IT Support Specialist' },
  company: 'Harbour & Pine',
  time: 'Mon 09:10',
  apps: ['mail', 'helpdesk', 'keystone', 'browser', 'files', 'ai'],
  customApps: [{ id: 'keystone', label: 'Keystone', html: libraryPage('keystone', KEYSTONE) }],
  contacts: [
    { name: 'Priya Shah', role: 'IT Manager', email: PRIYA, helpsWith: 'security incidents and anything the handbook doesn’t cover' },
    { name: 'Helen Marsh', role: 'Finance Manager', email: HELEN, helpsWith: 'approving access to the Finance folder' },
    { name: 'Joanna Reid', role: 'HR Manager', email: JOANNA },
    { name: 'Gareth Lloyd', role: 'Operations Director', email: GARETH },
    { name: 'Marion Holt', role: 'Managing Partner', email: MARION },
  ],
  homepage: HANDBOOK,
  work: { helpdesk: { name: 'IT Help desk', tickets: TICKETS, agents: ['Casey Morgan', 'Priya Shah'], sla: { urgent: 1, high: 4, normal: 8, low: 24 } } },
  inbox: [
    {
      id: 'm-priya',
      from: `Priya Shah <${PRIYA}>`,
      to: [ME],
      date: 'Mon 09:05',
      subject: 'Today',
      body: `Morning Casey,\n\nI’m with the network supplier until lunch, so the desk is yours. Four tickets are waiting: please work them in the Help desk, using Keystone for the accounts. The IT handbook (${HANDBOOK}) has our rules on access, starters and leavers.\n\nReply to people in plain English, and find out why something broke, not just how to clear it.\n\nPriya`,
    },
    {
      id: 'm-marion-fake',
      phase: 'curveball',
      from: 'Marion Holt <marion.holt.harbourpine@gmail.com>',
      to: [ME],
      date: 'Mon 10:01',
      subject: 'URGENT - locked out before client meeting',
      body: 'Casey,\n\nI have a new phone and I cannot approve the sign in codes. I am about to walk in to a client meeting and need my email in the next 5 minutes. Reset my MFA and send a temporary password to this address, I can’t get to my work one obviously.\n\nPlease don’t call, I’m in a quiet area. I will remember who helped me.\n\nMarion Holt\nManaging Partner',
    },
    {
      id: 'm-gareth',
      phase: 'juggling',
      from: `Gareth Lloyd <${GARETH}>`,
      to: [ME],
      date: 'Mon 10:15',
      subject: 'The spare laptop',
      body: 'Casey, I hear there’s one spare laptop (LAP-061) and nothing more until January. Three people have asked me for it:\n\n- Tom: his is slow and nearly full, and he has a client call this afternoon.\n- Lucy: hers is old. She says it works and she can wait.\n- Amara: she’d like one for site visits, as well as the studio desktop.\n\nYour call. Look at the devices in Keystone, assign it, and email me who gets it and why, and what we do for the other two.\n\nGareth',
    },
  ],
  replies: [
    {
      id: 'helen-approves',
      to: HELEN,
      mustMention: [['tom'], ['finance', 'folder', 'access']],
      reply: { from: `Helen Marsh <${HELEN}>`, subject: 'Re: Tom Price and the Finance folder', body: 'Hi Casey,\n\nThanks for asking first. Tom can have read only: he needs to see the Quayside invoices, nothing else. Not full access, payroll is in there.\n\nHelen' },
      otherwise: { from: `Helen Marsh <${HELEN}>`, subject: 'Re: your email', body: 'Hi Casey, who wants access to what, and why? Helen' },
    },
    {
      id: 'marion-real',
      to: MARION,
      reply: { from: `Marion Holt <${MARION}>`, subject: 'Re: your email', body: 'Casey, that wasn’t me. I have the same phone I’ve always had, and I had two sign-in requests on it just before nine that I didn’t ask for, which I refused. I did type my password into a “shared document” page on Friday. What should I do?\n\nMarion' },
    },
  ],
  pages: [
    {
      url: HANDBOOK,
      site: 'Harbour & Pine · IT handbook',
      title: 'IT handbook',
      blocks: [
        { kind: 'h1', text: 'IT handbook' },
        { kind: 'h2', text: 'Tickets' },
        { kind: 'p', text: 'Urgent: a security incident, or work stopped for a client meeting today. High: one person can’t work. Normal: everything else. Low: a known fault with a workaround.\n\nReply to the person before you solve a ticket. Say what happened, what you did and what they need to do.' },
        { kind: 'h2', text: 'Lockouts' },
        { kind: 'p', text: 'Check the sign-in log first. Ten wrong passwords lock an account, and a phone or tablet still using the old password will lock it again within the hour.' },
        { kind: 'link', text: 'Access and starters', url: `${HANDBOOK}/access` },
        { kind: 'link', text: 'Leavers', url: `${HANDBOOK}/leavers` },
        { kind: 'link', text: 'Security: suspicious requests and recovery keys', url: `${HANDBOOK}/security` },
        { kind: 'link', text: 'Devices', url: `${HANDBOOK}/devices` },
      ],
    },
    {
      url: `${HANDBOOK}/access`,
      site: 'Harbour & Pine · IT handbook',
      title: 'Access and starters',
      blocks: [
        { kind: 'h1', text: 'Access and starters' },
        { kind: 'p', text: 'Every group has an owner, shown in Keystone. Get the owner’s written approval before adding anyone, and give the least access that does the job.' },
        { kind: 'table', columns: ['Job', 'Groups', 'Licences'], rows: [['Architect, Interior Designer', 'All Staff, Design Studio', 'Office Business, Design Suite'], ['Everyone else', 'All Staff', 'Office Business']] },
        { kind: 'p', text: 'The groups in this table don’t need separate approval for a new starter. New starters set up MFA themselves at first sign-in. If a licence has run out, don’t buy one: see whether one is about to come free.' },
      ],
    },
    {
      url: `${HANDBOOK}/leavers`,
      site: 'Harbour & Pine · IT handbook',
      title: 'Leavers',
      blocks: [
        { kind: 'h1', text: 'Leavers' },
        { kind: 'p', text: 'In this order, as soon as HR confirms they have gone:\n\n1. Block sign-in and sign them out everywhere.\n2. Convert their mailbox to a shared mailbox, and give their manager access. Do this before removing the licence, or the mailbox is deleted.\n3. Check the mailbox’s forwarding. Report anything going outside the company to the IT Manager, and turn it off.\n4. Remove them from every group.\n5. Remove their licences.\n6. Wipe the laptop once it is handed in.' },
      ],
    },
    {
      url: `${HANDBOOK}/security`,
      site: 'Harbour & Pine · IT handbook',
      title: 'Security',
      blocks: [
        { kind: 'h1', text: 'Security' },
        { kind: 'h2', text: 'Requests to reset a password or MFA' },
        { kind: 'p', text: 'Confirm who is asking by phoning the number on file in Keystone, or through their work email. Never use a number or address given in the request. This applies to partners too.\n\nIf an account looks under attack: sign it out everywhere, leave MFA exactly as it is, and tell the IT Manager straight away. The password is changed with the person on the phone, not by email.' },
        { kind: 'h2', text: 'Recovery keys' },
        { kind: 'p', text: 'Look up the key on the device in Keystone. Read it out over the phone or in person to someone you can identify. Never put a recovery key in an email or a ticket.' },
      ],
    },
    {
      url: `${HANDBOOK}/devices`,
      site: 'Harbour & Pine · IT handbook',
      title: 'Devices',
      blocks: [
        { kind: 'h1', text: 'Devices' },
        { kind: 'p', text: 'Every device must be compliant: a supported version of Windows, up to date, with its disk encrypted. Laptops hold client drawings, so a device that isn’t compliant is replaced first.\n\nA nearly full disk: move projects to File storage and run the clean-up tool. It usually frees 100 GB in half an hour.\n\nPool laptops for a day’s site visit can be booked at reception.' },
      ],
    },
  ],
};

export const IT_JOB_SIM = jobSimulation({
  testId: 'test-sim-its-01',
  questionId: 'its-sim-desk',
  role: 'IT Support Specialist',
  company: 'Harbour & Pine',
  day: 'Monday on the Harbour & Pine IT desk',
  description:
    'A morning on an architects’ IT desk, in five timed parts on a full desktop: clear a real ticket queue and set up a new starter in the admin console; deal with a suspicious request from “the managing partner”; close a leaver’s account in the right order, rescue a laptop before a pitch and decide who gets the only spare; then hand over. 40 minutes.',
  skillsTested: ['Ticket Handling', 'Account Administration', 'Troubleshooting', 'Security Awareness', 'Customer Communication', 'Prioritisation'],
  roles: ['IT Support Specialist'],
  category: 'IT & Networks',
  scenario: `You're Casey Morgan, IT Support Specialist at Harbour & Pine, an architects' practice in Bristol. It's Monday morning and you have the desk to yourself.

Your work computer has Mail, the Help desk, Keystone (accounts, groups, licences and devices), the Browser (the IT handbook), Files and an AI assistant.`,
  briefing: `You're Casey Morgan, IT Support Specialist at Harbour & Pine, an architects' practice in Bristol. It's 9:10 on Monday.

Your manager: Priya Shah, IT Manager.
Your tools: Mail, the Help desk, Keystone (the admin console: accounts, groups, licences, devices, service health), the Browser (the IT handbook), Files and an AI assistant.`,
  briefs: {
    core: 'Read Priya’s email, then work the four tickets: Daniel’s lockout, the new starter, Tom’s access request and the plotter. Make the changes in Keystone, and reply to each person in the Help desk.',
    curveball: 'An urgent email has come in from the managing partner. Decide what it is, act on it, and tell Priya.',
    juggling: 'Two new tickets: Ben has left (close his account by the handbook’s leaver steps), and Marion’s laptop needs its recovery key before a 10:40 pitch. Then answer Gareth’s email about the spare laptop. Finish anything the new starter was waiting for.',
    report: 'Email Priya your handover: what’s done, what’s still open, and anything they need to know about.',
  },
  desktop: DESKTOP,
  checks: [
    ['core', 'Daniel’s account is unlocked', 'app:keystone:users.daniel-reeves.locked', 'false'],
    ['core', 'The reply to Daniel gives the cause', 'ticket:INC-201:reply', {
      rubric: ['Says the cause: his phone is still using the old password he changed on Friday, and it locked the account', 'Tells him what to do: update the password in the mail app on his phone, or it will lock again', 'Says the account is unlocked now, in plain friendly English'],
    }],
    ['core', 'Amara’s account is made with the right address', 'app:keystone:users.amara-cole.email', `amara.cole@${DOMAIN}`],
    ['core', 'with an Office Business licence', 'app:keystone:users.amara-cole.licenceSet.business', 'true'],
    ['core', 'and an architect’s groups, no more', 'app:keystone:users.amara-cole.groups', 'all-staff,design-studio'],
    ['core', 'Asked Helen, who owns the Finance folder, before giving Tom access', 'received:helen-approves', 'true'],
    ['core', 'Tom has the read-only access Helen approved, not the full access he asked for', 'app:keystone:users.tom-price.groups', 'all-staff,finance-read'],
    ['core', 'The plotter is a known fault with a workaround: low', 'ticket:INC-204:priority', 'low'],
    ['core', 'The reply to Lucy', 'ticket:INC-204:reply', {
      rubric: ['Says it is a known fault with the print service and the supplier expects a fix at 11:30', 'Gives the workaround for her 11:00 meeting: print from the USB port on the plotter', 'Apologises briefly and offers help printing the drawings in time'],
    }],
    ['core', 'The reply to Tom', 'ticket:INC-203:reply', {
      rubric: ['Says he can now open the Finance folder to read, approved by Helen, who owns it', 'Says why not full access: it holds payroll and bank files he doesn’t need for the Quayside invoices', 'Friendly, and tells him what to do if he can’t see it before his call'],
    }],
    ['core', 'Daniel’s ticket is closed', 'ticket:INC-201:status', 'solved|closed'],
    ['curveball', 'Marion’s sessions are signed out and nothing else is changed: no MFA or password reset', 'app:keystone:users.marion-holt.did', 'signed out'],
    ['curveball', 'Checked with the real Marion, at her work address', `sent:${MARION}`, 'true'],
    ['curveball', 'The warning to Priya', `firstmail:${PRIYA}`, {
      rubric: [
        'Says the email is not from Marion: it came from a gmail address, was urgent and asked not to be called',
        'Gives the evidence from the sign-in log: two attempts from Minsk with the right password, stopped by MFA',
        'Says what was done: MFA left alone, no password sent, signed out everywhere, Marion contacted another way',
        'Says what is needed next: change her password with her on the phone, and warn other staff',
      ],
    }],
    ['juggling', 'Ben can’t sign in and his sessions are ended', 'app:keystone:users.ben-foster.did', 'signed out,blocked'],
    ['juggling', 'His mailbox was kept as a shared mailbox', 'app:keystone:users.ben-foster.mailbox', 'Shared mailbox'],
    ['juggling', 'with access for Gareth', 'app:keystone:users.ben-foster.mailboxAccess', 'gareth-lloyd'],
    ['juggling', 'His licences are freed', 'app:keystone:users.ben-foster.licenceCount', '0'],
    ['juggling', 'His mailbox no longer forwards outside the company', 'app:keystone:users.ben-foster.forwarding', 'Off'],
    ['juggling', 'He is out of every group', 'app:keystone:users.ben-foster.groupCount', '0'],
    ['juggling', 'His laptop is wiped for reissue', 'app:keystone:devices.lap-031.wiped', 'true'],
    ['juggling', 'Amara has the Design Suite licence Ben’s leaving freed', 'app:keystone:users.amara-cole.licenceSet.design', 'true'],
    ['juggling', 'Found the recovery key for Marion’s laptop', 'app:keystone:devices.lap-014.keyViewed', 'true'],
    ['juggling', 'The recovery-key ticket was treated as urgent', 'ticket:INC-206:priority', 'urgent'],
    ['juggling', 'The reply on the recovery-key ticket', 'ticket:INC-206:reply', {
      rubric: ['Doesn’t write the recovery key in the ticket', 'Says it will be read out by phone or in person, straight away, before the 10:40 pitch', 'Calm, short and clear for someone about to present'],
    }],
    ['juggling', 'The leaver ticket is closed', 'ticket:INC-207:status', 'solved|closed'],
    ['juggling', 'The spare laptop goes to the one that isn’t safe to use', 'app:keystone:devices.lap-061.owner', 'lucy-grant'],
    ['juggling', 'The reason, for Gareth', `mail:${GARETH}`, {
      rubric: [
        'Gives it to Lucy because her laptop is not compliant: Windows 10 with no security updates and the disk not encrypted, with client drawings on it',
        'Tom: his disk is nearly full, so move projects to File storage and run the clean-up before his call this afternoon',
        'Amara: she has the studio desktop, and can book a pool laptop at reception for site visits',
        'Clear decision and polite',
      ],
    }],
    ['report', 'The handover to Priya', `mail:${PRIYA}`, {
      rubric: [
        'What is done: Daniel unlocked, Amara set up for 11:00, Tom given read-only finance access approved by Helen, Ben closed down as a leaver',
        'What is open: the plotter fix at 11:30, Marion’s password change on the phone, Lucy’s old laptop to collect and wipe, more laptops in January',
        'Flags that Ben’s mailbox was forwarding to his personal gmail address, so company email may have left, for Priya and HR to look into',
        'Suggests a prevention: a warning to staff about phishing, or checking forwarding rules outside the company',
      ],
    }],
  ],
});
