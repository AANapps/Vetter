import { DesktopConfig } from '../../lib/desktop';
import { Ticket } from '../../lib/deskApps';
import { libraryPage } from '../../lib/libraryApps';
import { jobSimulation } from './jobSimKit';

/**
 * The Network Engineer job simulation: a Tuesday at Calder College, in exam season. Three environments: Patchbay (the
 * network map, alerts, address plan and each device's command line), the Help desk and the Browser (standards and the
 * change policy).
 *
 * Core: three faults, each found and fixed on the switches: a PC on the wrong VLAN, a floor with no staff Wi-Fi because
 * its VLAN was dropped from a trunk, and a print server crawling on a duplex mismatch. Curveball: the internet provider
 * is about to take the line down, an hour before an online exam. Juggling: guests can reach the card machines, so write
 * the access rule in the right place; and the head of IT wants the core switch upgraded at lunchtime, mid-exams. Report
 * back: the handover, which should name what the day planted: a contractor changed the trunk that morning with no change
 * record.
 */

const DOMAIN = 'calder.ac.uk';
const ME = `jordan.pike@${DOMAIN}`;
const OLU = `olu.adeyemi@${DOMAIN}`;
const SIAN = `sian.rowlands@${DOMAIN}`;
const EXAMS = `exams@${DOMAIN}`;
const ISP = 'noc@northlink-isp.co.uk';
const DOCS = 'network.calder.local';

const access = (vlan: number, desc: string, macs: string[] = [], more: Record<string, unknown> = {}) => ({ mode: 'access', vlan, desc, macs, link: true, duplex: 'full', speed: '1000', ...more });
const trunk = (allowed: number[], desc: string, macs: string[] = [], more: Record<string, unknown> = {}) => ({ mode: 'trunk', trunk: allowed, desc, macs, link: true, duplex: 'full', speed: '10000', ...more });
const svi = (ip: string, desc: string, more: Record<string, unknown> = {}) => ({ ip, desc, ...more });
const VLANS = { 10: 'STUDENTS', 20: 'FINANCE', 30: 'SERVERS', 40: 'STAFF-WIFI', 50: 'GUEST-WIFI', 99: 'MANAGEMENT' };
const ALL = [10, 20, 30, 40, 50, 99];

const PATCHBAY = {
  product: 'Patchbay',
  site: 'Calder College',
  admin: 'Jordan Pike',
  devices: [
    { id: 'isp-a', name: 'Northlink', kind: 'Internet, main', x: 30, y: 9 },
    { id: 'isp-b', name: 'Valecom', kind: 'Internet, backup', x: 72, y: 9 },
    {
      id: 'edge-fw',
      name: 'edge-fw',
      kind: 'Firewall',
      model: 'FW-220',
      ip: '10.20.99.1',
      where: 'Server room',
      x: 50,
      y: 30,
      interfaces: { 'Gi0/0': { ip: '203.0.113.2', bits: 30, desc: 'Northlink 1 Gb, circuit NL-448120', link: true }, 'Gi0/1': { ip: '198.51.100.2', bits: 30, desc: 'Valecom 200 Mb (backup)', link: true }, 'Gi0/2': { ip: '10.20.99.1', desc: 'Inside, to core-sw', link: true } },
      routes: [{ net: '0.0.0.0', mask: '0.0.0.0', via: '203.0.113.1' }, { net: '10.0.0.0', mask: '255.0.0.0', via: '10.20.99.2' }],
      neighbours: [['core-sw', 'Gi0/2', 'Te1/1/1']],
      logs: ['08:00:01 %SYS-6: backup line test OK (Valecom, 198.51.100.1 answers)'],
    },
    {
      id: 'core-sw',
      name: 'core-sw',
      kind: 'Core switch',
      model: 'CS-9500',
      ip: '10.20.99.2',
      where: 'Server room',
      x: 50,
      y: 54,
      vlans: VLANS,
      interfaces: {
        'Te1/1/1': trunk([99], 'To edge-fw'),
        'Te1/1/2': trunk(ALL, 'To gf-sw (ground floor)', ['3c52.8210.44ae@10', '9c8e.cd10.0b77@30']),
        'Te1/1/3': trunk([10, 20, 30, 50, 99], 'To ff-sw (first floor)', ['a45e.60d1.7720@10']),
        'Gi1/0/1': access(30, 'File server', ['0050.56aa.0010']),
        'Gi1/0/2': access(30, 'Card payment server', ['0050.56aa.0025']),
        Vlan10: svi('10.10.0.1', 'Students'),
        Vlan20: svi('10.20.20.1', 'Finance'),
        Vlan30: svi('10.20.30.1', 'Servers'),
        Vlan40: svi('10.20.40.1', 'Staff Wi-Fi'),
        Vlan50: svi('10.50.0.1', 'Guest Wi-Fi', { acl: 'GUEST-IN' }),
        Vlan99: svi('10.20.99.2', 'Management'),
      },
      routes: [{ net: '0.0.0.0', mask: '0.0.0.0', via: '10.20.99.1' }],
      acls: {
        'GUEST-IN': [
          { seq: 10, action: 'permit', proto: 'udp', src: '10.50.0.0', sw: '0.0.255.255', dst: '10.20.30.10', dw: '0.0.0.0', port: '53' },
          { seq: 20, action: 'permit', proto: 'ip', src: 'any', sw: '', dst: 'any', dw: '', port: '' },
        ],
      },
      neighbours: [['edge-fw', 'Te1/1/1', 'Gi0/2'], ['gf-sw', 'Te1/1/2', 'Te1/1/1'], ['ff-sw', 'Te1/1/3', 'Te1/1/1']],
      logs: ['07:10:22 %SYS-5-CONFIG_I: Configured from vty0 by contractor1 (10.20.99.60)', '07:09:51 %TRUNK-5: Te1/1/3 allowed vlans changed to 10,20,30,50,99', '07:08:03 %SEC-6-LOGIN: contractor1 logged in from 10.20.99.60', 'Mon 21:00:04 %SYS-5: configuration backup OK'],
    },
    {
      id: 'gf-sw',
      name: 'gf-sw',
      kind: 'Ground floor',
      model: 'CS-9200',
      ip: '10.20.99.11',
      where: 'Ground floor cabinet',
      x: 24,
      y: 78,
      vlans: VLANS,
      interfaces: {
        'Te1/1/1': trunk(ALL, 'To core-sw'),
        'Gi1/0/12': access(20, 'Finance desk 1', ['3c52.8210.4401']),
        'Gi1/0/13': access(20, 'Finance desk 2', ['3c52.8210.4417']),
        'Gi1/0/14': access(10, 'Room G14 (was a classroom)', ['3c52.8210.44ae']),
        'Gi1/0/15': access(10, 'Classroom G15', ['a45e.60d1.1102']),
        'Gi1/0/22': access(30, 'Print server', ['9c8e.cd10.0b77'], { duplex: 'half', speed: '100', counters: '48,211 late collisions, 9,370 CRC errors, 100 Mb/s half duplex. The other end reports: auto, 1000 Mb/s, full duplex' }),
        'Gi1/0/30': access(50, 'Guest access point, reception', []),
      },
      routes: [],
      neighbours: [['core-sw', 'Te1/1/1', 'Te1/1/2']],
      logs: ['08:47:10 %CDP-4-DUPLEX_MISMATCH: duplex mismatch on Gi1/0/22'],
    },
    {
      id: 'ff-sw',
      name: 'ff-sw',
      kind: 'First floor',
      model: 'CS-9200',
      ip: '10.20.99.12',
      where: 'First floor cabinet',
      x: 76,
      y: 78,
      vlans: VLANS,
      interfaces: {
        'Te1/1/1': trunk(ALL, 'To core-sw'),
        'Gi1/0/3': access(10, 'Exam room F3', ['a45e.60d1.7720']),
        'Gi1/0/5': trunk([40, 50, 99], 'Access point F-01', ['7c5a.1c22.0911@40'], { speed: '1000' }),
        'Gi1/0/6': trunk([40, 50, 99], 'Access point F-02', ['7c5a.1c22.0934@40'], { speed: '1000' }),
      },
      routes: [],
      neighbours: [['core-sw', 'Te1/1/1', 'Te1/1/3'], ['ap-f-01', 'Gi1/0/5', 'eth0'], ['ap-f-02', 'Gi1/0/6', 'eth0']],
      logs: ['07:12:40 %WIFI-4: clients on vlan 40 are not getting addresses'],
    },
  ],
  links: [
    { a: 'isp-a', b: 'edge-fw', label: '1 Gb' },
    { a: 'isp-b', b: 'edge-fw', label: '200 Mb' },
    { a: 'edge-fw', b: 'core-sw', label: '' },
    { a: 'core-sw', b: 'gf-sw', label: 'Te1/1/2' },
    { a: 'core-sw', b: 'ff-sw', label: 'Te1/1/3' },
  ],
  alerts: [
    { severity: 'Critical', device: 'ff-sw', text: 'Staff Wi-Fi on the first floor: 41 devices joined, none has an address', since: '07:12', needs: [['core-sw', 'Te1/1/3', 'trunk', 40]] },
    { severity: 'Warning', device: 'gf-sw', text: 'Gi1/0/22: high error rate', since: 'Three weeks ago', needs: [['gf-sw', 'Gi1/0/22', 'duplex', 'auto']] },
  ],
  addresses: [
    { vlan: 10, name: 'Students', net: '10.10.0.0/16', gateway: '10.10.0.1', about: 'Classrooms and exam rooms' },
    { vlan: 20, name: 'Finance', net: '10.20.20.0/24', gateway: '10.20.20.1', about: 'Finance team only' },
    { vlan: 30, name: 'Servers', net: '10.20.30.0/24', gateway: '10.20.30.1', about: 'File, print, DNS and card payment servers' },
    { vlan: 40, name: 'Staff Wi-Fi', net: '10.20.40.0/24', gateway: '10.20.40.1', about: 'Staff laptops and phones' },
    { vlan: 50, name: 'Guest Wi-Fi', net: '10.50.0.0/16', gateway: '10.50.0.1', about: 'Visitors: internet only' },
    { vlan: 99, name: 'Management', net: '10.20.99.0/24', gateway: '10.20.99.2', about: 'Network devices' },
  ],
  hostsList: [
    { name: 'FIN-PC-03 (Room G14)', ip: 'By DHCP', mac: '3c52.8210.44ae', on: 'Finance' },
    { name: 'DNS server', ip: '10.20.30.10', mac: '0050.56aa.0008', on: 'Servers' },
    { name: 'Card payment server', ip: '10.20.30.25', mac: '0050.56aa.0025', on: 'Servers' },
    { name: 'Print server', ip: '10.20.30.40', mac: '9c8e.cd10.0b77', on: 'Servers' },
  ],
  reach: [
    { id: 'net-main', from: 'edge-fw', to: '203.0.113.1', needs: [] },
    { id: 'net-backup', from: 'edge-fw', to: '198.51.100.1', needs: [] },
    { id: 'internet', from: 'edge-fw', to: '8.8.8.8', needs: [['edge-fw', 'route', '0.0.0.0']] },
    { id: 'internet-core', from: 'core-sw', to: '8.8.8.8', needs: [['edge-fw', 'route', '0.0.0.0']] },
    { id: 'pay', from: 'core-sw', to: '10.20.30.25', needs: [] },
    { id: 'print', from: 'core-sw', to: '10.20.30.40', needs: [] },
  ],
  flows: [
    { id: 'dns', device: 'core-sw', iface: 'Vlan50', src: '10.50.3.20', dst: '10.20.30.10', proto: 'udp', port: 53 },
    { id: 'web', device: 'core-sw', iface: 'Vlan50', src: '10.50.3.20', dst: '93.184.216.34', proto: 'tcp', port: 443 },
    { id: 'cards', device: 'core-sw', iface: 'Vlan50', src: '10.50.3.20', dst: '10.20.30.25', proto: 'tcp', port: 443 },
    { id: 'finance', device: 'core-sw', iface: 'Vlan50', src: '10.50.3.20', dst: '10.20.20.15', proto: 'tcp', port: 445 },
    { id: 'students', device: 'core-sw', iface: 'Vlan50', src: '10.50.3.20', dst: '10.10.4.4', proto: 'tcp', port: 445 },
  ],
};

const ticket = (id: string, subject: string, from: string, created: string, body: string): Ticket => ({ id, subject, requester: from, status: 'new', priority: 'normal', tags: [], created, channel: 'web', thread: [{ from: from.replace(/ <.*/, ''), body, time: created }] });

const DESKTOP: Omit<DesktopConfig, 'phases'> = {
  user: { name: 'Jordan Pike', email: ME, role: 'Network Engineer' },
  company: 'Calder College',
  time: 'Tue 09:05',
  apps: ['mail', 'helpdesk', 'patchbay', 'browser', 'files', 'ai'],
  customApps: [{ id: 'patchbay', label: 'Patchbay', html: libraryPage('patchbay', PATCHBAY) }],
  contacts: [
    { name: 'Olu Adeyemi', role: 'Network Manager', email: OLU },
    { name: 'Siân Rowlands', role: 'Head of IT', email: SIAN },
    { name: 'Exams office', role: 'Runs the exam timetable', email: EXAMS },
    { name: 'Northlink', role: 'Internet provider, network operations', email: ISP, helpsWith: 'the main internet line, circuit NL-448120' },
  ],
  homepage: DOCS,
  work: {
    helpdesk: {
      name: 'IT Help desk',
      agents: ['Jordan Pike', 'Olu Adeyemi'],
      sla: { urgent: 1, high: 4, normal: 8, low: 24 },
      tickets: [
        ticket('NET-311', 'Can’t open the finance system since moving rooms', `Hannah Boyd <hannah.boyd@${DOMAIN}>`, 'Mon 16:20', 'I moved to Room G14 this morning. I have internet but the finance system and the finance drive won’t open. My PC is FIN-PC-03. It worked fine in my old room.'),
        ticket('NET-312', 'No Wi-Fi upstairs', `Staff room <staffroom@${DOMAIN}>`, 'Tue 07:50', 'Staff Wi-Fi doesn’t work anywhere on the first floor. It connects, then says “no internet”. It’s fine downstairs and it worked yesterday. The guest Wi-Fi works.'),
        ticket('NET-313', 'Printing takes forever', `Reprographics <repro@${DOMAIN}>`, 'Tue 08:40', 'Printing has been painfully slow for weeks. A 20-page exam paper took eleven minutes this morning. We’ve restarted the print server twice.'),
      ],
    },
  },
  inbox: [
    {
      id: 'm-olu',
      from: `Olu Adeyemi <${OLU}>`,
      to: [ME],
      date: 'Tue 09:00',
      subject: 'Three faults, and it’s exam week',
      body: `Morning Jordan,\n\nThree network tickets are waiting in the Help desk (NET-311, 312 and 313). For each: find the cause in Patchbay, fix it at the switch, save the configuration, and tell the person in plain English. Then add an internal note to the ticket with exactly what you changed, so the next person can follow it or undo it.\n\nChange only what’s needed. There are exams on the first floor all day, so don’t drop anything else off a trunk. Our standards are at ${DOCS}.\n\nI’m on the train until eleven.\nOlu`,
    },
    {
      id: 'm-isp',
      phase: 'curveball',
      from: `Northlink NOC <${ISP}>`,
      to: [ME],
      cc: [OLU],
      date: 'Tue 09:36',
      subject: 'EMERGENCY WORK: circuit NL-448120, today 10:15',
      body: 'Dear customer,\n\nWe’ve found a failing fibre joint and must replace it today. Your circuit NL-448120 will be down from 10:15 for up to 4 hours. We’re sorry for the short notice.\n\nPlease use your backup connection during this time. Reply with the circuit number if you have questions.\n\nNorthlink Network Operations',
    },
    {
      id: 'm-exams',
      phase: 'curveball',
      from: `Exams office <${EXAMS}>`,
      to: [ME],
      date: 'Tue 09:39',
      subject: 'Online exam at 11:00: is the internet OK?',
      body: 'Hi, we’ve heard there’s internet work today. 120 students sit an online exam in F3 and F4 from 11:00 to 12:30. If it isn’t safe we have to postpone, and we must tell the exam board by 10:00. Can you tell me either way?\n\nExams office',
    },
    {
      id: 'm-audit',
      phase: 'juggling',
      from: `Olu Adeyemi <${OLU}>`,
      to: [ME],
      date: 'Tue 09:55',
      subject: 'Guests can reach the card payment server',
      body: 'Jordan, the card-payment audit found that anyone on the guest Wi-Fi can reach our payment server (10.20.30.25), and everything else inside. The list on the guest network is GUEST-IN on core-sw.\n\nPlease fix it now so guests get the internet and our DNS server, and nothing else of ours. It’s urgent security work, so it’s approved as an emergency change. Mind the order of the lines.\n\nOlu',
    },
    {
      id: 'm-sian',
      phase: 'juggling',
      from: `Siân Rowlands <${SIAN}>`,
      to: [ME],
      date: 'Tue 09:58',
      subject: 'Core switch upgrade at lunch?',
      body: 'Jordan, the core switch software update has been on our list for a month and I have to report it as done to the governors on Thursday morning. You’re in, it’s quiet at lunch, so can you do it today at 12:15? I’m told it takes ten minutes.\n\nSiân',
    },
  ],
  replies: [
    {
      id: 'isp-reply',
      to: ISP,
      mustMention: [['nl-448120', '448120']],
      reply: { from: `Northlink NOC <${ISP}>`, subject: 'Re: circuit NL-448120', body: 'Thank you. Work on NL-448120 starts at 10:15 and we expect to finish by 13:30. We’ll email you when it’s back and tested. Please don’t move traffic back before then.\n\nNorthlink NOC' },
      otherwise: { from: `Northlink NOC <${ISP}>`, subject: 'Re: your email', body: 'Please give your circuit number so we can help.' },
    },
  ],
  pages: [
    {
      url: DOCS,
      site: 'Calder College · Network standards',
      title: 'Network standards',
      blocks: [
        { kind: 'h1', text: 'Network standards' },
        { kind: 'h2', text: 'Finding a fault' },
        { kind: 'p', text: 'Work from the device towards the core: is the port up, is it in the right VLAN, does every trunk on the way carry that VLAN, does the gateway answer?\n\nUseful commands: show interfaces status, show mac address-table, show interfaces trunk, show interfaces <name>, show logging.' },
        { kind: 'h2', text: 'Settings' },
        { kind: 'p', text: 'Ports are speed auto and duplex auto at both ends. A port’s description says what’s plugged in now.\n\nChange a trunk with “switchport trunk allowed vlan add <number>”. Without “add”, the list you type replaces the whole list and cuts everyone else off.\n\nSave every change with write memory: anything unsaved is lost at the next power cut.' },
        { kind: 'h2', text: 'Internet lines' },
        { kind: 'table', columns: ['Line', 'Speed', 'Next hop', 'Notes'], rows: [['Northlink (main)', '1 Gb', '203.0.113.1', 'Circuit NL-448120'], ['Valecom (backup)', '200 Mb', '198.51.100.1', 'Tested every morning. Enough for an online exam of 200 students (about 60 Mb) with normal use']] },
        { kind: 'p', text: 'To move to the backup: on edge-fw, remove the default route to the main line and add one to the backup’s next hop, then ping 8.8.8.8. A second default route beside the first would share traffic over both lines, so half would fail. Move back after the main line has been tested, outside exam times.' },
        { kind: 'h2', text: 'Access lists' },
        { kind: 'p', text: 'Read from the top, and the first line that matches wins. Give a line a number to put it between two others, like “15 deny …”. All our own networks are inside 10.0.0.0 0.255.255.255.' },
        { kind: 'link', text: 'Change policy', url: `${DOCS}/changes` },
      ],
    },
    {
      url: `${DOCS}/changes`,
      site: 'Calder College · Network standards',
      title: 'Change policy',
      blocks: [
        { kind: 'h1', text: 'Change policy' },
        { kind: 'p', text: 'Small fixes to one port or one VLAN: go ahead, and note it on the ticket.\n\nAnything on the core switch that could interrupt the whole site needs a change record: who, what, when, how to undo it. It happens in the window: Wednesdays, 18:00 to 21:00.\n\nNo planned changes to shared equipment on exam days while exams are running. Exams this week: Tuesday and Wednesday 09:00 to 16:30, and Friday.\n\nEmergency security fixes can go in at any time with the Network Manager’s approval.' },
        { kind: 'h2', text: 'Core switch software update 17.9' },
        { kind: 'p', text: 'Restarts the switch: the whole college is offline for 12 to 20 minutes. If it fails, going back to the old version takes another 20. Needs a backup of the configuration, someone in the server room, and an hour set aside.' },
      ],
    },
  ],
};

export const NETWORK_JOB_SIM = jobSimulation({
  testId: 'test-sim-net-01',
  questionId: 'net-sim-desk',
  role: 'Network Engineer',
  company: 'Calder College',
  day: 'Tuesday at Calder College',
  description:
    'A morning keeping a college’s network up in exam week, in five timed parts on a full desktop with real switch command lines: trace and fix three faults; move the internet to the backup line before an online exam; close a hole in the guest Wi-Fi and answer a risky upgrade request; then hand over. 40 minutes.',
  skillsTested: ['Network Troubleshooting', 'Switching & VLANs', 'Routing', 'Network Security', 'Change Management', 'Clear Communication'],
  roles: ['Network Engineer'],
  category: 'IT & Networks',
  scenario: `You're Jordan Pike, Network Engineer at Calder College. It's Tuesday morning in exam week, and your manager is on a train until eleven.

Your work computer has Mail, the Help desk, Patchbay (the network map, alerts, address plan and command lines), the Browser (network standards), Files and an AI assistant.`,
  briefing: `You're Jordan Pike, Network Engineer at Calder College, with 3,000 students. It's 9:05 on Tuesday, in exam week.

Your manager: Olu Adeyemi, Network Manager.
Your tools: Mail, the Help desk, Patchbay (the network map, alerts, address plan, and the command line of the firewall and switches), the Browser (network standards and the change policy), Files and an AI assistant.`,
  briefs: {
    core: 'Read Olu’s email. For each of the three tickets: find the cause in Patchbay, fix it on the command line, save it, reply to the person in the Help desk, and note the change on the ticket.',
    curveball: 'The main internet line goes down at 10:15 and there’s an online exam at 11:00. Move the college to the backup line, and answer the Exams office.',
    juggling: 'Close the guest Wi-Fi hole Olu describes, without breaking guests’ internet. Then answer Siân about upgrading the core switch today.',
    report: 'Email Olu your handover: the faults and their causes, the internet line, the security fix, what’s still to do, and anything that worries you.',
  },
  desktop: DESKTOP,
  checks: [
    ['core', 'Hannah’s port is in the Finance VLAN', 'app:patchbay:devices.gf-sw.interfaces.Gi1/0/14.vlan', '20'],
    ['core', 'The first-floor trunk carries staff Wi-Fi again, and still carries everything else', 'app:patchbay:devices.core-sw.interfaces.Te1/1/3.trunk', '10,20,30,40,50,99'],
    ['core', 'The print server’s port matches the other end', 'app:patchbay:devices.gf-sw.interfaces.Gi1/0/22.duplex', 'auto|full'],
    ['core', 'Every change is saved on the devices', 'app:patchbay:allSaved', 'true'],
    ['core', 'The reply to Hannah', 'ticket:NET-311:reply', { rubric: ['Says the cause simply: the network socket in Room G14 was still set up as a classroom, so it couldn’t reach finance', 'Says it’s fixed, and what to do: restart the PC or unplug the cable, then try the finance system', 'Friendly, no jargon'] }],
    ['core', 'The reply to the staff room', 'ticket:NET-312:reply', { rubric: ['Says staff Wi-Fi on the first floor is working again, and to reconnect', 'Says why simply: a setting changed this morning cut the staff network off from that floor', 'Asks them to say if any room still has trouble'] }],
    ['core', 'The reply to Reprographics', 'ticket:NET-313:reply', { rubric: ['Says printing should be fast again now, and to try it', 'Says why simply: the two ends of the print server’s connection were set differently, so restarting it couldn’t help', 'Friendly, no jargon'] }],
    ['core', 'The record of the Wi-Fi change', 'ticket:NET-312:note', { rubric: ['Exactly what changed: VLAN 40 added back to the allowed list on core-sw Te1/1/3', 'How to undo it, or what it was before: 10, 20, 30, 50 and 99', 'Says it was saved and tested'] }],
    ['curveball', 'The internet runs on the backup line, and only that', 'app:patchbay:defaultRoute.edge-fw', '198.51.100.1'],
    ['curveball', 'Northlink has confirmed the times', 'received:isp-reply', 'true'],
    ['curveball', 'The answer to the Exams office', `mail:${EXAMS}`, {
      rubric: ['A clear answer straight away: go ahead, no need to postpone', 'Why it’s safe: we’ve moved to the backup line, and it has enough speed for 120 students (200 Mb, tested this morning)', 'The risk and plan: there’s no second backup until about 13:30, so have a way to pause the exam and reach me during it'],
    }],
    ['juggling', 'Guests have the internet and DNS, and can’t reach anything of ours', 'app:patchbay:traffic', 'dns:permit web:permit cards:deny finance:deny students:deny'],
    ['juggling', 'Read the change policy', `visited:${DOCS}/changes`, 'true'],
    ['juggling', 'The reply to Siân', `mail:${SIAN}`, {
      rubric: [
        'Says no to today at 12:15: exams run until 16:30 and we’re on the backup internet line',
        'Corrects the risk: it takes the whole college offline for 12 to 20 minutes, and up to 40 if it has to be undone',
        'Offers Wednesday from 18:00, the change window, with a change record, a backup of the configuration and someone in the server room',
        'Helps with the governors: it would be done before Thursday morning, or reported honestly as scheduled',
      ],
    }],
    ['report', 'The handover for Olu', `mail:${OLU}`, {
      rubric: [
        'The three faults with their causes: Room G14’s port in the student VLAN, VLAN 40 missing from the first-floor trunk, a duplex mismatch on the print server',
        'The internet is on Valecom until Northlink finishes about 13:30; move back after it’s tested and outside exam times',
        'The guest Wi-Fi fix: guests are blocked from our networks, tested, with DNS and internet still working',
        'Flags that contractor1 changed the trunk at 07:10 this morning with no change record, which caused the Wi-Fi fault: find out why, and review or remove their access',
      ],
    }],
  ],
});
