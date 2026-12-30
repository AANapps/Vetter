import { AssessmentTest } from '../../types';
import { workbookStarter } from '../../lib/spreadsheet';
import { choice, match, multi, order, short, written } from '../questionKit';
import { questionSet } from './daSets';
import { Workplace, mailFrom, skillTask, skillTest } from './roleSkillKit';

/** Skills tests for the IT, systems and design roles (see roleSkillKit.ts). */

// ====================================================================================================================
// IT Support: accounts and devices, in Keystone
// ====================================================================================================================

const CLINIC: Workplace = {
  company: 'Brightwater Clinics',
  role: 'IT Support Specialist',
  me: 'you@brightwater.example',
  time: 'Tue 09:00',
  brief: 'Brightwater runs three physiotherapy clinics. You’re on the IT support desk, with Keystone, the IT admin console, for accounts, access and devices.',
  people: [
    { name: 'Nora Feld', role: 'IT Manager', email: 'nora.feld@brightwater.example' },
    { name: 'Eli Grant', role: 'Contractor, clinic refit', email: 'eli.grant@brightwater.example' },
    { name: 'Priti Nair', role: 'Physiotherapist', email: 'priti.nair@brightwater.example' },
  ],
};
const person = (first: string, last: string, title: string, dept: string, groups: string[], licences: string[], more: Record<string, unknown> = {}) => ({
  id: `${first}-${last}`.toLowerCase(), name: `${first} ${last}`, email: `${first}.${last}@brightwater.example`.toLowerCase(), title, dept, office: 'Harbour Road', manager: 'Nora Feld', groups, licences, mfa: ['Authenticator app'], lastSignIn: 'Today 08:20', ...more,
});
const keystone = (devices: unknown[], extra: Record<string, Record<string, unknown>> = {}) => ({
  product: 'Keystone',
  company: 'Brightwater Clinics',
  admin: 'You',
  domain: 'brightwater.example',
  departments: ['Front desk', 'Billing', 'Clinical', 'IT'],
  groups: [
    { id: 'all-staff', name: 'All Staff', about: 'Intranet, calendar, printers', owner: 'Nora Feld' },
    { id: 'front-desk', name: 'Front Desk', about: 'Appointments and the phone system', owner: 'Dana Wills' },
    { id: 'billing', name: 'Billing', about: 'Invoices and card refunds', owner: 'Marcus Bell' },
    { id: 'records-read', name: 'Patient Records (read only)', about: 'View patient notes', owner: 'Dr Amy Osei' },
    { id: 'records-full', name: 'Patient Records (full access)', about: 'View, change and export patient notes', owner: 'Dr Amy Osei' },
    { id: 'site-plans', name: 'Site Plans', about: 'Floor plans and the refit schedule', owner: 'Nora Feld' },
  ],
  licences: [
    { id: 'office', name: 'Office Business', total: 12, otherUsed: 0 },
    { id: 'billing-suite', name: 'Billing Suite', total: 2, otherUsed: 0 },
  ],
  users: [
    person('Sam', 'Okoro', 'Receptionist', 'Front desk', ['all-staff', 'front-desk'], ['office']),
    person('Marcus', 'Bell', 'Billing Manager', 'Billing', ['all-staff', 'billing'], ['office', 'billing-suite']),
    person('Leah', 'Moss', 'Billing Assistant', 'Billing', ['all-staff'], ['billing-suite'], { status: 'Blocked', end: '30 June', note: 'Left on 30 June', lastSignIn: '30 June 16:02' }),
    person('Dana', 'Wills', 'Front Desk Manager', 'Front desk', ['all-staff', 'front-desk'], ['office']),
    person('Eli', 'Grant', 'Contractor', 'IT', ['all-staff'], ['office'], { end: '30 November' }),
    person('Priti', 'Nair', 'Physiotherapist', 'Clinical', ['all-staff', 'records-read'], ['office'], { mobile: '07700 900418', ...(extra.priti ?? {}) }),
  ],
  devices,
  health: [{ name: 'Mail and calendar', status: 'Healthy' }, { name: 'File storage', status: 'Healthy' }],
});
const laptop = (id: string, model: string, owner: string, more: Record<string, unknown> = {}) => ({ id, name: id.toUpperCase(), model, owner, os: 'Windows 11', compliance: 'Compliant', encrypted: true, disk: '300 GB', lastSeen: 'Today 08:20', serial: `BW-${id.slice(-3)}`, recoveryKey: '402981-118374-559201', ...more });

const IT_TEST = skillTest({
  id: 'test-its-accounts',
  skill: 'Accounts & Devices',
  field: 'IT Support',
  role: 'IT Support Specialist',
  category: 'IT & Networks',
  description: 'Two question sets (finding a fault, access and security), then two tasks in an IT admin console: handle a move, a full licence and a risky access request; then deal with a lost laptop before it becomes a data breach.',
  skillsTested: ['Troubleshooting', 'User Administration', 'Access Control', 'Device Security', 'User Communication'],
  at: CLINIC,
  sets: [
    ...questionSet('its-ac-s1', 'Finding the Fault', 'Ticket notes', `Ticket 881 · Room 4's PC "has no internet"

• Other PCs in Room 4 work; the phone on the same desk works
• ipconfig on the PC shows: IPv4 Address 169.254.18.7, Subnet Mask 255.255.0.0, Default Gateway (blank)
• ping 127.0.0.1 works; ping 10.0.4.1 (the gateway) fails
• The cable was moved yesterday when the desk was cleaned`, [
      short('its-ac-s1-a', 'What’s Missing', 'An address starting 169.254 means the PC didn’t get one from which service? (Its short name.)', ['dhcp', 'DHCP', 'dhcp server', 'the dhcp server']),
      order('its-ac-s1-b', 'Cheapest Check First', 'Put the checks in a sensible order, first to last.', ['Look at the cable and the light on the network port', 'Try a cable that works on the desk next to it', 'Renew the address with ipconfig /renew', 'Reinstall the network driver']),
      choice('its-ac-s1-c', 'What Rules Out the Router', 'What best shows the fault isn’t with the internet connection or the router?', ['Other PCs in the same room work', 'ping 127.0.0.1 works', 'The PC has an IP address', 'The desk was cleaned'], 0),
      written('its-ac-s1-d', 'Tell the User', 'It was the cable, pushed into the wrong socket. Write the reply that closes the ticket, for a receptionist who isn’t technical.', ['Says it’s fixed and what was wrong, in plain words: the cable was in the wrong socket after the desk was moved', 'Tells them what to do if it happens again, such as checking the cable or calling the desk', 'Friendly, short and doesn’t blame anyone'], 'Hi, your PC is back online. The network cable had gone into the wrong socket when the desk was moved, so I’ve put it back and labelled it. If it drops again, check the cable is in the socket marked PC, and call us on 200 if that doesn’t help. Sorry for the wait!'),
    ]),
    ...questionSet('its-ac-s2', 'Who Gets Access', 'Access policy', `Brightwater's access policy:

• Give the least access that does the job
• Every group has an owner; only the owner approves access to it
• When someone changes job, their old access goes the same day
• Passwords and MFA are reset only after calling the person on the number on file`, [
      choice('its-ac-s2-a', 'The Boss Says So', 'A manager asks you to add their new assistant to a group another manager owns. It’s urgent. What do you do?', ['Ask the group’s owner, and say how soon you’ll come back', 'Add them: a manager asked', 'Add them for today and ask later', 'Refuse: assistants don’t get access'], 0),
      multi('its-ac-s2-b', 'Suspicious Request', 'Which of these make a password reset request suspicious? Tick all that apply.', ['It comes from a personal email address', 'It asks you not to call', 'It gives a new phone number to use', 'It’s sent on a Monday', 'It mentions their job title'], [0, 1, 2]),
      match('its-ac-s2-c', 'Right Tool', 'Match each need to what meets it.', [['A stolen password alone can’t get in', 'MFA'], ['A lost laptop’s files can’t be read', 'Disk encryption'], ['A leaver can’t sign in', 'Block sign-in'], ['Someone changed job', 'Review their groups']]),
      short('its-ac-s2-d', 'Moving On', 'A receptionist moves to Billing. You add the Billing group. By the policy, which group must you remove? (Two words.)', ['front desk', 'Front Desk', 'the front desk group', 'front desk group', 'reception']),
    ]),
  ],
  tasks: [
    skillTask(CLINIC, {
      id: 'its-ac-t1',
      title: 'Three Access Requests',
      apps: ['keystone'],
      library: { id: 'keystone', label: 'Keystone', data: keystone([laptop('lap-201', 'ThinkPad T14', 'sam-okoro'), laptop('lap-205', 'ThinkPad T14', 'marcus-bell')]) },
      prompt: `Work through Nora's email in Keystone. Follow the access policy: least access, the owner approves, and old access goes when someone changes job.

Q1. Sam Okoro moves to Billing today. Set Sam's groups for the new job.
Q2. Sam needs a Billing Suite licence, and there are none left. Find one that isn't needed and move it.
Q3. Eli Grant wants full access to Patient Records. Give Eli only what the owner approved.
Q4. Reply to Eli (eli.grant@brightwater.example): what they've got, and why not the rest.`,
      inbox: [
        mailFrom(CLINIC, 'Nora Feld', 'm1', 'Tue 08:41', 'Two requests for this morning', `Morning,

1. Sam Okoro starts in Billing today and won't cover reception any more. Marcus Bell has approved the Billing group. Sam needs the Billing Suite licence too. We can't buy more this quarter.

2. Eli Grant, the refit contractor, has asked for access. I put it to Dr Osei, who owns Patient Records. The answer: "No. A contractor measuring rooms has no reason to see patient notes." Eli can have Site Plans, which I own.

Nora`),
        mailFrom(CLINIC, 'Eli Grant', 'm2', 'Tue 08:12', 'Access please', `Hi, can you give me full access to Patient Records? I need to see which treatment rooms are busiest so I can plan the building work. It's quicker if I look myself. Thanks, Eli`),
      ],
      checks: [
        [1, 'Sam has Billing, and no longer has the front desk', 'app:keystone:users.sam-okoro.groups', 'all-staff,billing'],
        [2, 'The licence came from Leah, who left in June', 'app:keystone:users.leah-moss.licenceCount', '0'],
        [2, 'and Sam has it, with Office still there', 'app:keystone:users.sam-okoro.licences', 'office,billing-suite'],
        [3, 'Eli has Site Plans and no patient records', 'app:keystone:users.eli-grant.groups', 'all-staff,site-plans'],
        [4, 'The reply to Eli', 'mail:eli.grant@brightwater.example', ['Says plainly that Patient Records wasn’t approved, as patient notes are only for people who need them to do their job', 'Says Eli now has Site Plans, with the floor plans and refit schedule', 'Offers another way to learn which rooms are busiest, such as asking for a summary without patient details']],
      ],
    }),
    skillTask(CLINIC, {
      id: 'its-ac-t2',
      title: 'A Lost Laptop',
      apps: ['keystone'],
      library: {
        id: 'keystone',
        label: 'Keystone',
        data: keystone(
          [
            laptop('lap-208', 'ThinkPad X1', 'priti-nair', { lastSeen: 'Today 07:58', lastPlace: 'Unknown' }),
            laptop('lap-212', 'ThinkPad T480', '', { os: 'Windows 10', compliance: 'Not compliant', issues: 'No security updates; disk not encrypted', encrypted: false, lastSeen: 'Fri 12:00' }),
            laptop('lap-219', 'ThinkPad T14', '', { lastSeen: 'Mon 15:30' }),
            laptop('lap-205', 'ThinkPad T14', 'marcus-bell'),
          ],
          {
            priti: {
              lastSignIn: 'Today 07:58',
              signins: [
                { time: 'Today 07:58', app: 'Webmail', result: 'Success', location: 'Birmingham, UK', device: 'LAP-208 (managed)' },
                { time: 'Today 07:56', app: 'Webmail', result: 'Failed', why: 'Wrong password', location: 'Birmingham, UK', device: 'LAP-208 (managed)' },
                { time: 'Mon 18:10', app: 'Patient Records', result: 'Success', location: 'Bristol, UK', device: 'LAP-208 (managed)' },
              ],
            },
          }
        ),
      },
      prompt: `Priti Nair left a laptop on a train last night. Read the inbox, then act in Keystone.

Q1. Look at Priti's sign-in log, then make the account safe: sign out everywhere and reset the password, giving it in a way the policy allows.
Q2. Make sure nobody can read what's on the lost laptop.
Q3. Give Priti a spare laptop that's safe to use.
Q4. Report to Nora (nora.feld@brightwater.example): what happened, what the log shows, what you did, and what needs deciding.`,
      inbox: [
        mailFrom(CLINIC, 'Priti Nair', 'm1', 'Tue 08:35', 'Lost laptop :(', `Hi, I'm so sorry, I left my laptop (LAP-208) on the 18:40 train to Birmingham last night. I got off in Bristol. My password was on a sticky note in the case. I've got clinic at 10, can I have another one? I'm on my mobile, the number you have. Priti`),
        mailFrom(CLINIC, 'Nora Feld', 'm2', 'Mon 09:00', 'Reminder: lost devices', `Hi all,

If a device is lost: sign the person out everywhere, reset their password, wipe the device, then tell me. In that order, within the hour. Temporary passwords go by phone call or a text to the number on file, never by email.

Spares must be compliant and encrypted.

If patient data may have been seen, I have to decide with Dr Osei whether to report it, within 72 hours. So give me times and facts, not guesses.

Nora`),
      ],
      checks: [
        [1, 'Signed out everywhere', 'app:keystone:users.priti-nair.signedOut', 'true'],
        [1, 'Password reset, given by phone or a text to the number on file', 'app:keystone:users.priti-nair.resetVia', 'Phone call|Text to mobile on file'],
        [2, 'The lost laptop is wiped', 'app:keystone:devices.lap-208.wiped', 'true'],
        [3, 'Priti has the compliant spare', 'app:keystone:devices.lap-219.owner', 'priti-nair'],
        [4, 'The report to Nora', 'mail:nora.feld@brightwater.example', ['Says what happened: laptop LAP-208 was left on a train on Monday evening, with the password on a note in the case', 'Gives what the log shows: a successful sign-in to webmail from the laptop at 07:58 today in Birmingham, after Priti had lost it', 'Lists what was done: signed out everywhere, password reset, laptop wiped, a spare given', 'Says someone may have seen emails, so whether to report it needs deciding within 72 hours, without claiming more than is known']],
      ],
    }),
  ],
});

// ====================================================================================================================
// Network: switching and access rules, in Patchbay
// ====================================================================================================================

const DEPOT: Workplace = {
  company: 'Tidewell Parcels',
  role: 'Network Engineer',
  me: 'you@tidewell.example',
  time: 'Wed 09:00',
  brief: 'Tidewell Parcels sorts parcels in one large depot. You look after its network, with Patchbay: a live map, an address plan and each switch’s command line (Cisco style).',
  people: [
    { name: 'Hugo Lind', role: 'Head of IT', email: 'hugo.lind@tidewell.example' },
    { name: 'Asha Menon', role: 'Depot Manager', email: 'asha.menon@tidewell.example' },
  ],
};
const LANS = { 10: 'OFFICE', 20: 'SCANNERS', 30: 'SERVERS', 99: 'MANAGEMENT' };
const port = (vlan: number, desc: string, mac: string, more: Record<string, unknown> = {}) => ({ mode: 'access', vlan, desc, macs: [mac], link: true, duplex: 'full', speed: '1000', ...more });
const uplink = (trunk: number[], desc: string) => ({ mode: 'trunk', trunk, desc, macs: [], link: true, duplex: 'full', speed: '10000' });
const patchbay = (o: { faults: boolean }) => ({
  product: 'Patchbay',
  site: 'Tidewell depot',
  admin: 'You',
  devices: [
    { id: 'wan-rtr', name: 'wan-rtr', kind: 'Router', model: 'RT-120', ip: '10.40.99.1', where: 'Server room', x: 50, y: 14, interfaces: { 'Gi0/1': { ip: '10.40.99.1', desc: 'Inside, to core', link: true } }, routes: [{ net: '0.0.0.0', mask: '0.0.0.0', via: '203.0.113.9' }], neighbours: [['core', 'Gi0/1', 'Te1/1/1']] },
    {
      id: 'core', name: 'core', kind: 'Core switch', model: 'CS-9500', ip: '10.40.99.2', where: 'Server room', x: 50, y: 48, vlans: LANS,
      interfaces: {
        'Te1/1/1': uplink([99], 'To wan-rtr'),
        'Te1/1/2': uplink(o.faults ? [10, 99] : [10, 20, 99], 'To floor-sw (sorting floor)'),
        'Gi1/0/1': port(30, 'Stock server', '0050.56bb.0010'),
        'Gi1/0/9': { mode: 'access', vlan: 99, desc: 'Link to the Hull depot (10.40.99.6)', macs: [], link: true, duplex: 'full', speed: '1000' },
        Vlan10: { ip: '10.40.10.1', desc: 'Office' },
        Vlan20: { ip: '10.40.20.1', desc: 'Scanners', acl: 'SCANNERS-IN' },
        Vlan30: { ip: '10.40.30.1', desc: 'Servers' },
        Vlan99: { ip: '10.40.99.2', desc: 'Management' },
      },
      routes: [{ net: '0.0.0.0', mask: '0.0.0.0', via: '10.40.99.1' }],
      acls: { 'SCANNERS-IN': [{ seq: 10, action: 'permit', proto: 'ip', src: 'any', sw: '', dst: 'any', dw: '', port: '' }] },
      neighbours: [['wan-rtr', 'Te1/1/1', 'Gi0/1'], ['floor-sw', 'Te1/1/2', 'Te1/1/1']],
      logs: o.faults ? ['Tue 17:42:10 %TRUNK-5: Te1/1/2 allowed vlans changed to 10,99'] : [],
    },
    {
      id: 'floor-sw', name: 'floor-sw', kind: 'Sorting floor', model: 'CS-9200', ip: '10.40.99.11', where: 'Sorting floor cabinet', x: 50, y: 82, vlans: LANS,
      interfaces: {
        'Te1/1/1': uplink([10, 20, 99], 'To core'),
        'Gi1/0/3': port(20, 'Scanner dock, belt 1', '00a0.f811.2031'),
        'Gi1/0/8': port(20, 'Scanner dock, belt 2', '00a0.f811.2044', o.faults ? { shutdown: true, link: false } : {}),
        'Gi1/0/12': port(o.faults ? 20 : 10, 'Supervisor’s PC', '3c52.8210.5510'),
      },
      routes: [], neighbours: [['core', 'Te1/1/1', 'Te1/1/2']],
    },
  ],
  links: [{ a: 'wan-rtr', b: 'core', label: '' }, { a: 'core', b: 'floor-sw', label: 'Te1/1/2' }],
  alerts: o.faults
    ? [
        { severity: 'Critical', device: 'core', text: 'Belt 1 scanners: joined, but none can reach the stock server', since: 'Tue 17:42', needs: [['core', 'Te1/1/2', 'trunk', 20]] },
        { severity: 'Critical', device: 'floor-sw', text: 'Gi1/0/8 is down', since: 'Tue 17:30', needs: [['floor-sw', 'Gi1/0/8', 'up']] },
      ]
    : [],
  addresses: [
    { vlan: 10, name: 'Office', net: '10.40.10.0/24', gateway: '10.40.10.1', about: 'Staff PCs, supervisors’ too' },
    { vlan: 20, name: 'Scanners', net: '10.40.20.0/24', gateway: '10.40.20.1', about: 'Handheld scanners and their docks' },
    { vlan: 30, name: 'Servers', net: '10.40.30.0/24', gateway: '10.40.30.1', about: 'Stock server 10.40.30.10, payroll server 10.40.30.20' },
    { vlan: 99, name: 'Management', net: '10.40.99.0/24', gateway: '10.40.99.2', about: 'Network devices' },
  ],
  hostsList: [{ name: 'Stock server', ip: '10.40.30.10', mac: '0050.56bb.0010', on: 'Servers' }, { name: 'Payroll server', ip: '10.40.30.20', mac: '0050.56bb.0020', on: 'Servers' }],
  reach: [{ id: 'hull', from: 'core', to: '10.60.0.10', needs: [['core', 'route', '10.60.0.0', '10.40.99.6']] }, { id: 'stock', from: 'core', to: '10.40.30.10', needs: [] }],
  flows: [
    { id: 'stock', device: 'core', iface: 'Vlan20', src: '10.40.20.31', dst: '10.40.30.10', proto: 'tcp', port: 443 },
    { id: 'payroll', device: 'core', iface: 'Vlan20', src: '10.40.20.31', dst: '10.40.30.20', proto: 'tcp', port: 443 },
    { id: 'web', device: 'core', iface: 'Vlan20', src: '10.40.20.31', dst: '93.184.216.34', proto: 'tcp', port: 443 },
  ],
});

const NETWORK_TEST = skillTest({
  id: 'test-net-switching',
  skill: 'Switching & Access Rules',
  field: 'Network Engineering',
  role: 'Network Engineer',
  category: 'IT & Networks',
  description: 'Two question sets (addresses and subnets, reading a switch), then two tasks on working switch command lines: find and fix three faults that stopped a sorting belt, then lock down the scanners’ network and add a route.',
  skillsTested: ['Subnetting', 'VLANs & Trunks', 'Access Lists', 'Routing', 'Fault Finding'],
  at: DEPOT,
  sets: [
    ...questionSet('net-sw-s1', 'Addresses and Subnets', 'Address plan', `A new office gets 192.168.40.0/26. The router will use the first usable address.

Another site already uses 192.168.40.128/25.`, [
      short('net-sw-s1-a', 'How Many Devices', 'How many usable addresses does a /26 have, before the router takes one?', ['62']),
      short('net-sw-s1-b', 'The Mask', 'Write /26 as a subnet mask.', ['255.255.255.192']),
      choice('net-sw-s1-c', 'Do They Clash', 'Does 192.168.40.0/26 overlap the other site’s 192.168.40.128/25?', ['No: it ends at .63, and the other starts at .128', 'Yes: both start 192.168.40', 'Yes: a /25 always contains a /26', 'Only if both use the same router'], 0),
      written('net-sw-s1-d', 'Room to Grow', 'The office has 55 devices and expects 90 in a year. Would you give it this /26? Say what you’d do and why.', ['Says no: a /26 holds 62 devices, too few for 90', 'Suggests a /25, with 126 usable addresses', 'Checks it doesn’t clash: 192.168.40.0/25 ends at .127, just below the other site'], 'No. A /26 holds 62, so 55 devices fit today but 90 won’t. I’d give it 192.168.40.0/25, which has 126 usable addresses and ends at .127, so it still doesn’t overlap the other site’s 192.168.40.128/25. Renumbering later costs far more than doing it now.'),
    ]),
    ...questionSet('net-sw-s2', 'Reading a Switch', 'show interfaces status', `sw3# show interfaces status
Port      Name          Status      Vlan    Duplex  Speed
Gi1/0/1   Reception     connected   10      full    1000
Gi1/0/2   Printer       connected   10      half    100
Gi1/0/3   CCTV          disabled    40      auto    auto
Gi1/0/4   Spare         notconnect  1       auto    auto
Te1/1/1   Uplink        connected   trunk   full    10000`, [
      match('net-sw-s2-a', 'What It Tells You', 'Match each port to the likeliest story.', [['Gi1/0/2, half duplex at 100', 'Slow, with errors: the two ends disagree'], ['Gi1/0/3, disabled', 'Someone shut the port down'], ['Gi1/0/4, notconnect', 'Nothing is plugged in'], ['Te1/1/1, trunk', 'Carries several VLANs']]),
      short('net-sw-s2-b', 'Bring It Back', 'In Gi1/0/3’s interface settings, which command turns the port on? (Two words.)', ['no shutdown', 'no shut']),
      choice('net-sw-s2-c', 'After a Power Cut', 'Yesterday’s fix has gone after a power cut. What was forgotten?', ['Saving it: write memory', 'Restarting the switch', 'Naming the VLAN', 'Setting the port to full duplex'], 0),
      order('net-sw-s2-d', 'Nobody Can Print', 'Put the checks in order, from the printer outwards.', ['Is the printer on, with a link light?', 'Is its port connected, in the right VLAN?', 'Does the uplink carry that VLAN?', 'Can the print server reach the printer’s address?']),
    ]),
  ],
  tasks: [
    skillTask(DEPOT, {
      id: 'net-sw-t1',
      title: 'The Belts Have Stopped',
      apps: ['patchbay'],
      library: { id: 'patchbay', label: 'Patchbay', data: patchbay({ faults: true }) },
      prompt: `Someone worked on the switches last night, and this morning the sorting floor can't scan. Read Asha's email, then use Patchbay's map, alerts, address plan and command lines.

Q1. Belt 2: get its scanner dock's port working.
Q2. Belt 1: its scanners can't reach the stock server. Fix it without breaking what already works.
Q3. The supervisor's PC is on the wrong network. Put it on the right one.
Q4. Make sure your changes would survive a power cut.`,
      inbox: [mailFrom(DEPOT, 'Asha Menon', 'm1', 'Wed 08:50', 'Nothing scans!', `Morning,

- Belt 2: the scanner dock is completely dead.
- Belt 1: the scanners join but say "can't reach stock".
- The supervisor's PC on the floor can't open the shared drive. It worked yesterday. It should be on the office network like every other PC.

Someone was in the cabinet last night. 6,000 parcels are waiting.

Asha`)],
      checks: [
        [1, 'Belt 2’s port is on', 'app:patchbay:devices.floor-sw.interfaces.Gi1/0/8.shutdown', 'false'],
        [2, 'The trunk carries the scanners again, and still carries the rest', 'app:patchbay:devices.core.interfaces.Te1/1/2.trunk', '10,20,99'],
        [3, 'The supervisor’s PC is in the Office VLAN', 'app:patchbay:devices.floor-sw.interfaces.Gi1/0/12.vlan', '10'],
        [4, 'Everything is saved', 'app:patchbay:allSaved', 'true'],
      ],
    }),
    skillTask(DEPOT, {
      id: 'net-sw-t2',
      title: 'Lock Down the Scanners',
      apps: ['patchbay'],
      library: { id: 'patchbay', label: 'Patchbay', data: patchbay({ faults: false }) },
      prompt: `Read Hugo's email, then work on the core switch in Patchbay.

Q1. Change the access list SCANNERS-IN, so scanners (10.40.20.0/24) reach the stock server (10.40.30.10) on TCP port 443 and nothing else: not the payroll server, not the internet.
Q2. Add a route so the core reaches the Hull depot's network, 10.60.0.0/16, through 10.40.99.6.
Q3. Make sure your changes would survive a restart.
Q4. Email Hugo (hugo.lind@tidewell.example): what changed, how you checked it, and how to undo it.`,
      inbox: [mailFrom(DEPOT, 'Hugo Lind', 'm1', 'Wed 08:30', 'Two changes, approved for this morning', `Hi,

1. The scanners run old software we can't update. At the moment they can go anywhere: payroll, the internet, all of it. They only need the stock server, over HTTPS. Close the rest.

2. Hull comes online today. Its network is 10.60.0.0/16, behind 10.40.99.6. The core doesn't know the way yet.

Afterwards, send me a few lines I can put in the change record: what, how you know it works, and how we'd go back.

Hugo`)],
      checks: [
        [1, 'Scanners reach the stock server, and nothing else', 'app:patchbay:traffic', 'stock:permit payroll:deny web:deny'],
        [2, 'The core reaches Hull', 'app:patchbay:reach.hull', 'true'],
        [3, 'Saved', 'app:patchbay:allSaved', 'true'],
        [4, 'The note for the change record', 'mail:hugo.lind@tidewell.example', ['Says what changed: SCANNERS-IN now allows only the stock server, 10.40.30.10, on port 443, and a route to 10.60.0.0/16 through 10.40.99.6 was added', 'Says how it was checked, such as pinging Hull and testing that scanners reach stock but not payroll or the internet', 'Says how to undo it: put back the permit any line, and remove the route']],
      ],
    }),
  ],
});

// ====================================================================================================================
// Systems analysis: data mapping and testing
// ====================================================================================================================

const LIBRARY: Workplace = {
  company: 'Marlow Libraries',
  role: 'Systems Analyst',
  me: 'you@marlowlibraries.example',
  time: 'Thu 09:00',
  brief: 'Marlow Libraries is moving its members from an old system (Quill) to a new one (Folio). You’re the systems analyst who checks that the data and the software will work.',
  people: [
    { name: 'Rosa Quinn', role: 'Head of Digital', email: 'rosa.quinn@marlowlibraries.example' },
    { name: 'Devon Ashe', role: 'Developer', email: 'devon.ashe@marlowlibraries.example' },
  ],
};
// Quill's members: what stops one loading is a missing email, a repeated card number or an unknown type
const MEMBER_TYPES = ['Adult', 'Child', 'Senior'];
const MEMBERS: (string | number)[][] = Array.from({ length: 40 }, (_, i) => {
  const card = i === 17 ? 'M1009' : i === 31 ? 'M1022' : `M${1001 + i}`;
  const type = [6, 20, 28].includes(i) ? 'Staff child' : MEMBER_TYPES[i % 3];
  return [card, `Member ${i + 1}`, [3, 11, 19, 26, 35].includes(i) ? '' : `member${i + 1}@mail.example`, type, `${String((i % 28) + 1).padStart(2, '0')}/0${(i % 9) + 1}/2024`];
});
const NO_EMAIL = MEMBERS.filter((m) => !m[2]).length;
const BAD_TYPE = MEMBERS.filter((m) => !MEMBER_TYPES.includes(String(m[3]))).length;
const firsts = new Set<string>();
const REPEATS = MEMBERS.filter((m) => (firsts.has(String(m[0])) ? true : (firsts.add(String(m[0])), false))).length;
const READY = MEMBERS.length - NO_EMAIL - BAD_TYPE - REPEATS;

const SYSTEMS_TEST = skillTest({
  id: 'test-sa-mapping',
  skill: 'Data Mapping & Testing',
  field: 'Systems Analysis',
  role: 'Systems Analyst',
  category: 'System Architecture',
  description: 'Two question sets (how systems fit together, a clear requirement), then two tasks on a system move: measure what in the old data won’t load and map it to the new system; then judge test results against the specification and report the bug.',
  skillsTested: ['Data Mapping', 'Data Quality', 'Requirements', 'System Testing', 'Defect Reporting'],
  at: LIBRARY,
  sets: [
    ...questionSet('sa-mp-s1', 'How the Systems Fit', 'Order flow', `A member reserves a book:

1. The website sends the reservation to the Reservations service
2. The service checks stock in the Catalogue (about 1 second)
3. It saves the reservation and puts a message on a queue
4. The Email service reads the queue and emails the member

At lunchtime the Email service is often down for ten minutes.`, [
      choice('sa-mp-s1-a', 'Email Is Down', 'What happens to a reservation made while the Email service is down?', ['It’s saved, and the email goes once the service is back', 'It fails, and the member must try again', 'It’s saved, but the email is lost', 'The website stops working'], 0),
      choice('sa-mp-s1-b', 'Catalogue Is Down', 'And while the Catalogue is down?', ['It can’t be completed: step 2 waits for the Catalogue’s answer', 'Nothing changes', 'Only the email is late', 'It goes on the queue instead'], 0),
      match('sa-mp-s1-c', 'The Right Diagram', 'Match what you want to show to the diagram for it.', [['Who does what, step by step', 'Swimlane process map'], ['Which systems exchange data', 'Data flow (context) diagram'], ['Tables and how they relate', 'Entity relationship diagram'], ['Messages between systems in time order', 'Sequence diagram']]),
      written('sa-mp-s1-d', 'Two of Everything', 'Some members get the same email twice, always after the Email service restarts. Suggest the likely cause and what you’d ask the developers to change.', ['Likely cause: the service sent the email but stopped before marking the message as done, so it’s read again after the restart', 'Asks for each message or reservation to have an id, checked before sending, so a repeat does nothing', 'Says how to confirm it, such as comparing the duplicate times with the restarts in the logs'], 'Probably the Email service sends the email, then stops before telling the queue the message is done, so the message is read again after the restart. I’d check the duplicates’ times against the restarts in the log. The fix: give every reservation email an id, record it when sent, and skip any id already recorded.'),
    ]),
    ...questionSet('sa-mp-s2', 'A Clear Requirement', 'Draft requirements', `R1. The system should be fast.
R2. Members can renew a loan online unless someone else has reserved the book.
R3. The system must use a blue button.
R4. Only signed-in staff can see a member's address.`, [
      choice('sa-mp-s2-a', 'Can’t Be Tested', 'Which one can’t be tested as it’s written?', ['R1', 'R2', 'R3', 'R4'], 0),
      match('sa-mp-s2-b', 'What Kind', 'Match each to its kind.', [['R2, renewing a loan', 'Functional requirement'], ['R1, being fast', 'Performance requirement'], ['R3, a blue button', 'A design choice, not a need'], ['R4, who sees addresses', 'Security requirement']]),
      multi('sa-mp-s2-c', 'Testing R2', 'Which tests does R2 need? Tick all that apply.', ['Renew a book nobody has reserved', 'Try to renew a book someone else has reserved', 'Renew a book the same member has reserved', 'Check the button’s colour', 'Print the member’s address'], [0, 1, 2]),
      written('sa-mp-s2-d', 'Rewrite R1', 'Rewrite the one you chose, so a tester could pass or fail it.', ['Names an action, such as searching the catalogue or opening a page', 'Gives a number and unit, such as results within 2 seconds', 'Gives the conditions, such as 95% of searches with 200 people using it at once'], 'When a member searches the catalogue, results appear within 2 seconds for 95% of searches, with 200 members using the site at the same time.'),
    ]),
  ],
  tasks: [
    skillTask(LIBRARY, {
      id: 'sa-mp-t1',
      title: 'Will the Data Load?',
      apps: ['sheet'],
      prompt: `The Members sheet is a sample of ${MEMBERS.length} from Quill. Folio's rules are in Devon's email. Each member has one problem at most. Use formulas.

Q1. On Check, count the members with no email (B2) and with a type Folio doesn't know (B3).
Q2. Count the members whose card number repeats one already used (B4: the second use, not the first).
Q3. Work out how many are ready to load (B5), and as a percentage of the sample (B6).
Q4. On Mapping, fill in column C with the value Folio needs for member M1013.`,
      workbook: workbookStarter([
        { name: 'Check', rows: [['Problem', 'Members'], ['No email', ''], ['Unknown type', ''], ['Repeated card number', ''], ['Ready to load', ''], ['Ready to load (%)', '']] },
        { name: 'Mapping', rows: [['Quill field', 'Folio field', 'Value for M1013'], ['CARD', 'member_id (without the M)', ''], ['TYPE', 'category_code', ''], ['JOINED', 'joined_on', '']] },
        { name: 'Members', rows: [['CARD', 'NAME', 'EMAIL', 'TYPE', 'JOINED'], ...MEMBERS] },
      ]),
      workbookName: 'quill_to_folio.xlsx',
      inbox: [mailFrom(LIBRARY, 'Devon Ashe', 'm1', 'Thu 08:40', 'What Folio accepts', `Hi,

Folio turns away a member when:
- there's no email
- the card number has been used already
- TYPE isn't Adult, Child or Senior

It stores things differently from Quill:
- member_id: the card number without the M (M2040 becomes 2040)
- category_code: Adult = AD, Child = CH, Senior = SN
- joined_on: year-month-day, like 2024-03-09. Quill writes day/month/year.

Devon`)],
      checks: [
        [1, 'No email', 'sheet:=Check!B2', String(NO_EMAIL)],
        [1, 'Unknown type', 'sheet:=Check!B3', String(BAD_TYPE)],
        [2, 'Repeated card numbers', 'sheet:=Check!B4', String(REPEATS)],
        [3, 'Ready to load', 'sheet:=Check!B5', String(READY)],
        [3, 'As a percentage', 'sheet:=IF(Check!B6<=1,Check!B6*100,Check!B6)', String((READY / MEMBERS.length) * 100)],
        [4, 'The number', 'sheet:=Mapping!C2&""', '1013'],
        [4, 'The type', 'sheet:=Mapping!C3', 'AD'],
        [4, 'The date', 'sheet:=IF(ISNUMBER(Mapping!C4),TEXT(Mapping!C4,"yyyy-mm-dd"),Mapping!C4)', '2024-04-13'],
      ],
    }),
    skillTask(LIBRARY, {
      id: 'sa-mp-t2',
      title: 'Pass or Fail',
      apps: ['board'],
      prompt: `Folio's loan rules have been tested. The board has each test with what happened; the rules are in Rosa's email.

Q1. Set each test's status to Passed or Failed.
Q2. Add one item to the board for the bug, of type Bug. Give the steps, what should happen and what did.
Q3. Set the bug's priority by what it does to members.
Q4. Email Rosa (rosa.quinn@marlowlibraries.example): can we go live on Monday, and why?`,
      work: {
        board: {
          boards: [
            {
              id: 'tests', name: 'Folio testing', style: 'jira', key: 'FOL', statuses: ['To check', 'Passed', 'Failed'], people: ['You', 'Devon Ashe'],
              items: [
                { id: 'FOL-1', title: 'An adult borrows an eighth book', status: 'To check', type: 'Test', priority: 'Medium', owner: 'You', description: 'Set up: an adult with 7 books out.\nDid: borrowed one more.\nResult: loan made, due in 21 days.' },
                { id: 'FOL-2', title: 'An adult borrows a ninth book', status: 'To check', type: 'Test', priority: 'Medium', owner: 'You', description: 'Set up: an adult with 8 books out.\nDid: tried to borrow one more.\nResult: refused, “You’ve reached your limit”.' },
                { id: 'FOL-3', title: 'A child returns a book four days late', status: 'To check', type: 'Test', priority: 'Medium', owner: 'You', description: 'Set up: a child’s book, due on Monday.\nDid: returned it on Friday.\nResult: returned. A fine of 80p was added to the child’s account.' },
                { id: 'FOL-4', title: 'An adult returns a book three days late', status: 'To check', type: 'Test', priority: 'Medium', owner: 'You', description: 'Set up: an adult’s book, due on Monday.\nDid: returned it on Thursday.\nResult: returned. A fine of 60p was added.' },
              ],
            },
          ],
        },
      },
      inbox: [mailFrom(LIBRARY, 'Rosa Quinn', 'm1', 'Thu 08:52', 'The loan rules', `Morning,

The rules Folio has to follow:
- Adults: up to 8 books at once, for 21 days.
- A late book costs an adult 20p a day.
- Children are never fined. We promised that to every school in the county.

We'd like to go live on Monday. A third of our members are children. Are we ready?

Rosa`)],
      checks: [
        [1, 'The eighth book is allowed', 'item:tests:FOL-1:status', 'Passed'],
        [1, 'The ninth is refused, as it should be', 'item:tests:FOL-2:status', 'Passed'],
        [1, 'The child’s fine is a failure', 'item:tests:FOL-3:status', 'Failed'],
        [1, 'The adult’s fine is right', 'item:tests:FOL-4:status', 'Passed'],
        [2, 'One bug, reported as a bug', 'newitemcount:tests:Bug', '1'],
        [2, 'The bug report', 'newitems:tests:Bug', ['Steps a developer can repeat: a child’s book, due on Monday, returned on Friday, four days late', 'What should happen: children are never fined', 'What happened: a fine of 80p was added to the child’s account']],
        [3, 'Its priority is high', 'itemwhere:tests:type=Bug:priority', 'High|Highest'],
        [4, 'The answer for Rosa', 'mail:rosa.quinn@marlowlibraries.example', ['Says not yet: don’t go live on Monday until the bug is fixed and tested again', 'Gives the reason: children are being fined, which breaks the promise to schools and affects a third of members', 'Says what works: the loan limit and adult fines passed', 'Says what’s next, such as a fix from Devon, a retest, or going live with fines switched off']],
      ],
    }),
  ],
});

// ====================================================================================================================
// Cloud: operations and security, in Cirrus
// ====================================================================================================================

const STREAM: Workplace = {
  company: 'Pinecast',
  role: 'Cloud Engineer',
  me: 'you@pinecast.example',
  time: 'Mon 09:30',
  brief: 'Pinecast hosts podcasts. You run its cloud account, in Cirrus: releases, servers, storage, access and costs.',
  people: [
    { name: 'Lena Brook', role: 'Head of Engineering', email: 'lena.brook@pinecast.example' },
    { name: 'Theo Nash', role: 'Finance', email: 'theo.nash@pinecast.example' },
  ],
};
const HOURS = ['08:00', '08:15', '08:30', '08:45', '09:00', '09:15'];
const GOOD = 'deploy:player-api:2.8.4';
const cirrus = (o: { incident: boolean }) => ({
  product: 'Cirrus',
  account: 'Pinecast production',
  region: 'London',
  user: 'You',
  login: 'you',
  budget: 4000,
  alarms: o.incident ? [{ name: 'player-api: slow replies', since: '08:47', detail: 'Episodes take 9 seconds to start (normally under 1)', fixedBy: GOOD }] : [],
  events: o.incident ? [{ time: '08:44', what: 'Deployed player-api 2.9.0', by: 'release-bot' }, { time: '08:05', what: 'Deployed site 5.1.0', by: 'release-bot' }] : [{ time: 'Fri 17:55', what: 'Changed pinecast-drafts: public access on', by: 'j.reyes' }],
  // The check-up doesn't list player-api: its version there would give away the first task's answer
  services: [
    ...(o.incident ? [{ id: 'player-api', name: 'player-api', version: '2.9.0', versions: [{ v: '2.9.0', when: 'Today 08:44', by: 'release-bot', what: 'Reads episode lists straight from the database (cache removed)' }, { v: '2.8.4', when: '19 Nov', by: 'release-bot', what: 'Security fix for private episodes. Needed' }, { v: '2.8.3', when: '12 Nov', by: 'release-bot', what: 'Private episodes could be guessed' }] }] : []),
    { id: 'site', name: 'site', version: '5.1.0', versions: [{ v: '5.1.0', when: 'Today 08:05', by: 'release-bot', what: 'New footer' }, { v: '5.0.9', when: '20 Nov', by: 'release-bot', what: 'Search page' }] },
  ],
  scaling: [{ id: 'player', name: 'player-api', size: 'c2.large', min: 2, desired: 3, max: 4, policy: 'CPU over 60%' }],
  sizes: ['c2.medium', 'c2.large', 'c2.xlarge'],
  instances: [
    { id: 'encoder-old', name: 'encoder-old', size: 'c2.xlarge', state: 'Running', cpu: '0%', purpose: 'Audio conversion', cost: 280, note: 'Replaced by the encoder service in August. No jobs since 4 August.' },
    { id: 'db-replica', name: 'db-replica', size: 'c2.xlarge', state: 'Running', cpu: '3%', purpose: 'Standby copy of the database', cost: 310, note: 'Takes over if the main database fails.' },
  ],
  volumes: [],
  balancers: [{ name: 'public', dns: 'play.pinecast.example', targets: [{ name: 'player-1', health: 'Healthy' }, { name: 'player-2', health: 'Healthy' }, { name: 'player-3', health: 'Healthy' }] }],
  metrics: [
    { title: 'Time to start an episode', unit: 's', labels: HOURS, points: o.incident ? [0.7, 0.8, 0.7, 4.1, 8.8, 9.1] : [0.7, 0.8, 0.7, 0.8, 0.7, 0.7], limit: 2, after: [1.4, 0.8], afterLabels: ['Now', '+5 min'], ...(o.incident && { fixedBy: GOOD }) },
    { title: 'Database reads a second', unit: '/s', labels: HOURS, points: o.incident ? [210, 220, 215, 3900, 7800, 8100] : [210, 220, 215, 220, 218, 215], limit: 5000, after: [600, 220], afterLabels: ['Now', '+5 min'], ...(o.incident && { fixedBy: GOOD }) },
  ],
  buckets: [
    { id: 'episodes', name: 'pinecast-episodes', contents: 'Published episodes, played on the site', public: true, usedBy: 'player-api', size: '6 TB', versioning: true, logging: false },
    { id: 'drafts', name: 'pinecast-drafts', contents: 'Unpublished episodes and hosts’ contracts', public: !o.incident, usedBy: 'Hosts, signed in', size: '180 GB', versioning: false, logging: false },
  ],
  firewalls: [{ id: 'db', name: 'main-db', about: 'In front of the main database', rules: [{ port: '5432', source: o.incident ? '10.0.0.0/16' : '0.0.0.0/0', desc: o.incident ? 'Our servers' : 'Our servers (opened wider for a test)' }] }],
  permissions: ['Administrator', 'Deploy services', 'Read storage', 'Write storage', 'Manage databases'],
  identities: [
    { id: 'release-bot', name: 'release-bot', type: 'Service', permissions: ['Deploy services'], key: 'AK…2K9P', lastUsed: 'Today 08:44' },
    { id: 'old-encoder', name: 'old-encoder', type: 'Service', permissions: ['Administrator'], key: 'AK…8R1T', lastUsed: '4 August', note: 'Was used by encoder-old. Nothing uses it now.' },
  ],
  costs: [{ name: 'Servers', last: 1900, now: 1910, about: 'player-api, site, encoder-old, db-replica' }, { name: 'Storage', last: 1240, now: 1330, about: 'Episodes and drafts' }],
  hosts: { workstation: { help: ['Nothing to do here today'], commands: [] } },
});

const CLOUD_TEST = skillTest({
  id: 'test-cloud-ops',
  skill: 'Operations & Security',
  field: 'Cloud Engineering',
  role: 'Cloud Engineer',
  category: 'System Architecture',
  description: 'Two question sets (staying up, access and cost), then two tasks in a working cloud console: bring a slow service back after a bad release and get ready for a launch; then close what’s been left open to the internet.',
  skillsTested: ['Incident Response', 'Release Management', 'Scaling', 'Cloud Security', 'Cost Control'],
  at: STREAM,
  sets: [
    ...questionSet('cl-op-s1', 'Staying Up', 'Architecture note', `Pinecast's site today:

• 3 web servers, all in one zone of the London region
• One database in the same zone, backed up every night at 02:00
• A load balancer that sends traffic only to servers passing a health check
• Promise to customers: no more than 1 hour of lost data`, [
      choice('cl-op-s1-a', 'The Weak Point', 'The zone loses power. What happens?', ['The whole site goes down: every server and the database are in it', 'The load balancer moves everything to another zone', 'Only the database stops', 'Nothing: there are 3 servers'], 0),
      short('cl-op-s1-b', 'Lost Data', 'The database fails at 23:00 and is restored from the last backup. How many hours of data are lost?', ['21', '21 hours', '21h', 'twenty one', 'twenty-one']),
      multi('cl-op-s1-c', 'Keeping the Promise', 'Which would help keep the promise about lost data? Tick all that apply.', ['Backups every 30 minutes', 'A standby copy of the database in another zone, kept up to date', 'Restoring to any point in time from the database’s log', 'A bigger web server', 'A fourth web server in the same zone'], [0, 1, 2]),
      written('cl-op-s1-d', 'One Change First', 'You can make one change this month. Which, and why that one before the others?', ['Picks one clear change that tackles the biggest risk, such as a standby database in a second zone', 'Links it to the promise: up to 24 hours of data could be lost today, against 1 hour promised', 'Admits what it leaves for later, such as web servers in one zone, or the cost'], 'A standby database in a second zone, kept in step with the main one. Today a failure could lose nearly a day of data against a promise of one hour, and data can’t be rebuilt the way web servers can. Spreading the web servers over two zones comes next: until then a zone failure still takes the site down for a while.'),
    ]),
    ...questionSet('cl-op-s2', 'Access and Cost', 'A policy from the account', `Attached to every developer:

{
  "Effect": "Allow",
  "Action": "storage:*",
  "Resource": "*"
}

Developers need to read files in the bucket app-logs.`, [
      choice('cl-op-s2-a', 'What It Allows', 'What does this let a developer do?', ['Anything to any bucket, deleting included', 'Read app-logs only', 'Read every bucket, but change none', 'Nothing until a bucket is named'], 0),
      short('cl-op-s2-b', 'Tighten It', 'Which one word should replace the * after storage: so that developers can only look? (Its name is what they need to do.)', ['read', 'get', 'Read', 'Get', 'storage:read', 'storage:get']),
      match('cl-op-s2-c', 'Cut the Bill', 'Match each waste to its fix.', [['A test server on all night', 'Turn it off out of hours'], ['A server at 5% CPU', 'A smaller size'], ['Logs from 2019 on fast disks', 'Move to archive storage'], ['A steady server, needed for years', 'Commit for a discount']]),
      choice('cl-op-s2-d', 'A Key in the Code', 'An access key was pushed to a public code site ten minutes ago, then deleted. What’s first?', ['Turn that key off and make a new one', 'Nothing: it was deleted', 'Make the code private', 'Ask who saw it'], 0),
    ]),
  ],
  tasks: [
    skillTask(STREAM, {
      id: 'cl-op-t1',
      title: 'Episodes Won’t Start',
      apps: ['cirrus'],
      library: { id: 'cirrus', label: 'Cirrus', data: cirrus({ incident: true }) },
      prompt: `Read Lena's email, then look at the alarms, charts and releases in Cirrus.

Q1. Find the release behind the slow player, and go back to the right version. Read what each version did.
Q2. Get player-api ready for tonight's launch, as Lena asks: set its minimum, desired and maximum servers.
Q3. Email Lena (lena.brook@pinecast.example): what listeners saw, the cause, and what you did.
Q4. In the same email, say what should change before that release goes out again.`,
      inbox: [mailFrom(STREAM, 'Lena Brook', 'm1', 'Mon 09:22', 'Player is crawling', `Morning,

Listeners say episodes take ages to start. Can you find out why and get it back? Fix it first, explain after.

Also, a big show launches at 19:00 tonight. We expect to need 6 servers for player-api. Set it to run 6 from now, never drop below 4, and let it grow to 10.

Lena`)],
      checks: [
        [1, 'Back to 2.8.4, the last good version, with its security fix', 'app:cirrus:services.player-api.version', '2.8.4'],
        [2, 'Six servers', 'app:cirrus:scaling.player.desired', '6'],
        [2, 'Never below four', 'app:cirrus:scaling.player.min', '4'],
        [2, 'Room for ten', 'app:cirrus:scaling.player.max', '10'],
        [3, 'What happened and what was done', 'mail:lena.brook@pinecast.example', ['What listeners saw: episodes took about 9 seconds to start, from about 08:45', 'The cause: release 2.9.0 at 08:44 removed the cache, so database reads went from about 200 to 8,000 a second', 'What was done: rolled back to 2.8.4, and servers set for tonight']],
        [4, 'What must change first', 'mail:lena.brook@pinecast.example', ['Keep or replace the cache before 2.9.0 goes out again', 'Test it under real load, or release it to a few servers first', 'An alarm on database reads or start time, so it’s caught sooner']],
      ],
    }),
    skillTask(STREAM, {
      id: 'cl-op-t2',
      title: 'Left Open',
      apps: ['cirrus'],
      library: { id: 'cirrus', label: 'Cirrus', data: cirrus({ incident: false }) },
      prompt: `Lena asked for a Monday check of the account. Put these right in Cirrus, and leave alone what's meant to be the way it is.

Q1. Storage: close the bucket that shouldn't be public, and turn its access logging on.
Q2. Firewall: the database must only be reachable from our own servers, 10.0.0.0/16, on port 5432.
Q3. Access: turn off the key of the account nothing uses.
Q4. Cost: turn off the server nothing uses, then email Theo (theo.nash@pinecast.example) the monthly saving, and why the other quiet server stays.`,
      inbox: [
        mailFrom(STREAM, 'Lena Brook', 'm1', 'Mon 09:10', 'Monday check', `Hi, please go through storage, firewalls and access. People open things "for a test" on Friday and forget.

Published episodes are public on purpose. Drafts and contracts never are.

Lena`),
        mailFrom(STREAM, 'Theo Nash', 'm2', 'Mon 09:14', 'Two idle servers?', `Hello! The bill shows two servers doing almost nothing: encoder-old and db-replica. Can we turn both off? How much would we save?

Theo`),
      ],
      checks: [
        [1, 'Drafts and contracts are private', 'app:cirrus:buckets.drafts.public', 'false'],
        [1, 'with access logging on', 'app:cirrus:buckets.drafts.logging', 'true'],
        [2, 'The database is closed to the internet', 'app:cirrus:firewalls.db.open.p5432', 'false'],
        [2, 'and open to our servers', 'app:cirrus:firewalls.db.from.p5432', '10.0.0.0/16'],
        [3, 'The unused key is off', 'app:cirrus:identities.old-encoder.keyOff', 'true'],
        [4, 'The old encoder is off', 'app:cirrus:instances.encoder-old.state', 'Stopped|Terminated'],
        [4, 'The answer for Theo', 'mail:theo.nash@pinecast.example', ['Says encoder-old is off, saving £280 a month: it was replaced in August', 'Keeps db-replica: it’s the standby that takes over if the main database fails, and being quiet is normal', 'In plain words, without jargon']],
      ],
    }),
  ],
});

// ====================================================================================================================
// UX/UI: interface design, in Framekit
// ====================================================================================================================

const TICKET_CO: Workplace = {
  company: 'Kerbside',
  role: 'UX/UI Designer',
  me: 'you@kerbside.example',
  time: 'Tue 10:00',
  brief: 'Kerbside is an app for paying for parking. You design its screens in Framekit, a design tool with frames, layers, swatches and components.',
  people: [
    { name: 'Ivy Chen', role: 'Product Manager', email: 'ivy.chen@kerbside.example' },
    { name: 'Marek Dvorak', role: 'App Developer', email: 'marek.dvorak@kerbside.example' },
  ],
};
const layer = (id: string, name: string, value: string, x: number, y: number, w: number, h: number, size: number, color: string, more: Record<string, unknown> = {}) => ({ id, name, text: value, x, y, w, h, size, color, ...more });
const framekit = (frames: unknown[], comments: unknown[] = []) => ({
  product: 'Framekit',
  file: 'Kerbside app',
  user: 'You',
  swatches: [{ name: 'Ink', hex: '#1f2430' }, { name: 'Slate', hex: '#566072' }, { name: 'Pale grey', hex: '#b4bac4' }, { name: 'Kerb blue', hex: '#1d4e89' }, { name: 'Sky', hex: '#7fb2e5' }, { name: 'Alert red', hex: '#b3261e' }, { name: 'Mist', hex: '#eef2f7' }, { name: 'White', hex: '#ffffff' }],
  components: [
    { id: 'error-message', name: 'Error message', layer: { text: 'Say what’s wrong and how to fix it', x: 20, y: 60, w: 320, h: 40, size: 14, weight: 500, color: '#b3261e' } },
    { id: 'main-button', name: 'Main button', layer: { text: 'Do the thing', x: 20, y: 560, w: 320, h: 48, size: 16, weight: 600, color: '#ffffff', fill: '#1d4e89', radius: 8, align: 'center', tap: true } },
    { id: 'info-note', name: 'Information note', layer: { text: 'Something useful to know', x: 20, y: 480, w: 320, h: 48, size: 14, color: '#1f2430', fill: '#eef2f7', radius: 8, pad: 12 } },
  ],
  frames,
  comments,
});
const UX_TEST = skillTest({
  id: 'test-ux-interface',
  skill: 'Interface Design & Accessibility',
  field: 'UX/UI Design',
  role: 'UX/UI Designer',
  category: 'Design',
  description: 'Two question sets (what the research says, accessible screens), then two tasks in a working design tool: make a payment screen readable, tappable and clear; then design an empty screen and hand it to a developer.',
  skillsTested: ['Usability', 'Accessibility', 'Visual Design', 'UX Writing', 'Developer Handoff'],
  at: TICKET_CO,
  sets: [
    ...questionSet('ux-in-s1', 'What the Research Says', 'Usability test notes', `Five people tried to extend their parking in the app:

• 4 of 5 opened Account first; Extend is under Sessions
• 1 of 5 said the blue should be brighter
• 3 of 5 weren't sure the payment had gone through, and checked their bank
• Everyone finished; the average was 2 minutes 40 seconds
• Two said "I'd use it every day!"`, [
      order('ux-in-s1-a', 'What to Fix First', 'Put the findings in order, most important first.', ['4 of 5 looked in the wrong place for Extend', '3 of 5 weren’t sure they had paid', '1 of 5 wanted a brighter blue']),
      choice('ux-in-s1-b', '“I’d Use It Every Day”', 'How much weight does that quote deserve?', ['Little: what people say they’ll do often isn’t what they do', 'A lot: it proves people want it', 'It should lead the report', 'None: quotes are never useful'], 0),
      choice('ux-in-s1-c', 'Five People', 'What can a test with five people tell you?', ['Which problems exist, not what share of all users have them', 'That 80% of users will look in Account', 'Nothing: it needs 100', 'Which colour sells more'], 0),
      written('ux-in-s1-d', 'Did I Pay?', 'What would you change so people know they’ve paid, and how would you check it worked?', ['A clear confirmation straight after paying: paid, how much and until when', 'Something that lasts, such as a receipt by email or in the session, with the new end time showing', 'Checks it: test again with new people, or watch for fewer repeat payments or support questions'], 'Straight after paying, show “Paid £2.40. You’re parked until 15:30”, with the new time on the session screen and a receipt by email. Then I’d run the same task with five new people and ask when their parking ends, and see whether “did my payment go through?” messages to support fall.'),
    ]),
    ...questionSet('ux-in-s2', 'Screens for Everyone', 'Design review', `Notes on a new sign-up form:

• Hint text: pale grey on white, contrast 1.9 to 1
• Fields that need fixing turn red, with no other change
• Labels sit inside the fields and vanish as you type
• The Next button is 28 by 28 pixels`, [
      short('ux-in-s2-a', 'Readable', 'What contrast must normal-size text have to meet WCAG level AA? (A number, to 1.)', ['4.5', '4.5:1', '4.5 to 1', '4.5 : 1']),
      choice('ux-in-s2-b', 'Only Red', 'Why isn’t a red box enough to show a mistake?', ['People who can’t tell the colour, or can’t see it, get no message, and nobody learns how to fix it', 'Red is a rude colour', 'Red has low contrast on white', 'It is enough'], 0),
      multi('ux-in-s2-c', 'Vanishing Labels', 'What goes wrong when the label disappears as you type? Tick all that apply.', ['People forget what the field was for', 'It’s hard to check answers before sending', 'The grey label can look like an answer already given', 'The form sends twice'], [0, 1, 2]),
      match('ux-in-s2-d', 'Say It Better', 'Match each message to a clearer one.', [['“Invalid date”', '“Enter the date like this: 14 June 2026”'], ['“OK”, on deleting a card', '“Remove card”'], ['“Error 402”', '“Your card was declined. Try another card”'], ['“404”', '“We can’t find that page. Go back to the map”']]),
    ]),
  ],
  tasks: [
    skillTask(TICKET_CO, {
      id: 'ux-in-t1',
      title: 'Fix the Payment Screen',
      apps: ['framekit'],
      library: {
        id: 'framekit',
        label: 'Framekit',
        data: framekit([
          {
            id: 'pay', name: 'Pay for parking', w: 360, h: 700, about: 'Shown when the number plate typed is too short.',
            layers: [
              { id: 'bar', name: 'Header', x: 0, y: 0, w: 360, h: 60, fill: '#1d4e89' },
              layer('title', 'Title', 'Pay for parking', 20, 16, 260, 28, 20, '#ffffff', { weight: 600 }),
              layer('where', 'Place', 'Station Road, zone 4417', 20, 80, 320, 24, 16, '#1f2430', { weight: 500 }),
              layer('until', 'Time and price', 'Until 15:30 · £2.40', 20, 108, 320, 22, 14, '#b4bac4'),
              layer('plate-label', 'Plate label', 'Number plate', 20, 160, 320, 20, 14, '#1f2430', { weight: 500 }),
              layer('plate', 'Plate field', 'AB12', 20, 184, 320, 48, 16, '#1f2430', { fill: '#ffffff', border: '#b3261e', radius: 8, pad: 12 }),
              layer('pay-btn', 'Pay button', 'Submit', 20, 620, 320, 28, 16, '#ffffff', { fill: '#7fb2e5', radius: 8, align: 'center', weight: 600, tap: true }),
            ],
          },
        ]),
      },
      prompt: `People are making mistakes on this screen. Fix it in Framekit: select a layer to change it, and watch its contrast on the right.

Q1. The time and price can't be read. Make their contrast pass.
Q2. The Pay button: make it at least 44 high, and its words readable.
Q3. The box is red but nothing says why. Add the Error message component under the field, and write what's wrong and how to fix it.
Q4. Reword the button so it says what happens when it's pressed.`,
      inbox: [mailFrom(TICKET_CO, 'Ivy Chen', 'm1', 'Tue 09:40', 'Payment screen', `Hi, three weeks of support messages, in short: "I can't read the price", "it's gone red, why?", and "does Submit mean I've paid?"

A full number plate has 7 characters, like AB12 CDE. The price on this screen is £2.40.

Ivy`)],
      checks: [
        [1, 'The time and price can be read', 'app:framekit:audit.until.contrastPass', 'true'],
        [2, 'The button is big enough to tap', 'app:framekit:audit.pay-btn.goodTarget', 'true'],
        [2, 'and its words can be read', 'app:framekit:audit.pay-btn.contrastPass', 'true'],
        [3, 'There’s an error message', 'app:framekit:uses.pay.error-message', 'true'],
        [3, 'It says what’s wrong and how to fix it', 'app:framekit:text.pay', ['The error says the number plate is too short or incomplete, and to enter all 7 characters', 'It gives an example, such as AB12 CDE']],
        [4, 'The button says what it does', 'app:framekit:audit.pay-btn.text', ['Says the action and the price, such as Pay £2.40']],
      ],
    }),
    skillTask(TICKET_CO, {
      id: 'ux-in-t2',
      title: 'An Empty Screen and a Handoff',
      apps: ['framekit'],
      library: {
        id: 'framekit',
        label: 'Framekit',
        data: framekit(
          [
            {
              id: 'sessions', name: 'Your parking', w: 360, h: 700, about: 'What a new customer sees before they’ve parked.',
              layers: [
                { id: 'bar', name: 'Header', x: 0, y: 0, w: 360, h: 60, fill: '#1d4e89' },
                layer('title', 'Title', 'Your parking', 20, 16, 260, 28, 20, '#ffffff', { weight: 600 }),
                layer('empty', 'Empty message', 'No data', 20, 260, 320, 60, 16, '#566072', { align: 'center' }),
              ],
            },
          ],
          [{ id: 'c1', frame: 'sessions', x: 180, y: 290, by: 'Marek Dvorak', text: 'Before I build this: what shows while the list is loading, and what if there’s no signal? Please put it in the handoff notes.' }]
        ),
      },
      prompt: `New customers land on this screen before they've ever parked. It says "No data".

Q1. Rewrite the empty message: say what will appear here, in friendly words.
Q2. Add the Main button component, and word it so people can start.
Q3. Marek asks about two more states. Answer in a handoff note on the empty message: loading, and no signal.
Q4. Reply to Marek's comment and resolve it, saying where to find the answer.`,
      inbox: [mailFrom(TICKET_CO, 'Ivy Chen', 'm1', 'Tue 09:46', 'New customers leave here', `Hi, 4 in 10 new customers leave on this screen. They think the app is broken. What we want them to do is start their first parking session: they tap the button, type the zone number on the sign, and pay.

Marek starts building after lunch.

Ivy`)],
      checks: [
        [1, 'The message helps', 'app:framekit:text.sessions', ['Says there’s no parking yet and that sessions will show here', 'Friendly and plain: “No data” is gone', 'The button starts the first session, such as Start parking']],
        [2, 'The screen has a main button', 'app:framekit:uses.sessions.main-button', 'true'],
        [3, 'The handoff notes', 'app:framekit:noteText', ['Loading: what shows while the list loads, such as grey placeholders, and not the empty message', 'No signal: says there’s no connection, keeps what was last loaded if there is any, and offers Try again']],
        [4, 'Marek’s comment is resolved', 'app:framekit:comments.c1.resolved', 'true'],
      ],
    }),
  ],
});

export const TECH_SKILL_TESTS: AssessmentTest[] = [IT_TEST, NETWORK_TEST, SYSTEMS_TEST, CLOUD_TEST, UX_TEST];
