import { DesktopConfig } from '../../lib/desktop';
import { Ticket } from '../../lib/deskApps';
import { workbookStarter } from '../../lib/spreadsheet';
import { jobSimulation } from './jobSimKit';

/**
 * The SOC Analyst job simulation: a Tuesday on Northgate Logistics' security operations desk, in the five timed parts
 * every Corprax job simulation has (jobSimKit.ts), on the desktop with three environments: the alert queue (Help desk),
 * the Spreadsheet (this morning's proxy and sign-in logs, pre-loaded) and the Browser (the SOC runbook and a threat
 * intelligence site).
 *
 * Core task: triage the queue with the runbook (true or false positive, priority, closing what's benign) and scope the
 * phishing campaign from the proxy log: how many people opened the link, and who typed their password in. Curveball:
 * that person's account signs in from Lagos twenty minutes later; get it contained by the identity team. Juggling and
 * judgement: a leaver's 2.3 GB upload to personal cloud storage (the insider-risk procedure, not a chat with them), the
 * CFO's assistant wants a lookalike file-sharing site unblocked now, and an actively exploited VPN flaw against a
 * change window three days away. Report back: the incident summary for the SOC lead, marked on how it's written and on
 * whether it names what the day planted: the account had no MFA, and the attacker set up mail forwarding.
 */

const DOMAIN = 'northgate-logistics.co.uk';
const RHEA = `rhea.collins@${DOMAIN}`;
const IAM = `identity@${DOMAIN}`;
const MARCUS = `marcus.webb@${DOMAIN}`;
const CHANGE = `change@${DOMAIN}`;
const NETWORK = `network@${DOMAIN}`;
const ME = `sam.patel@${DOMAIN}`;
const RUNBOOK = 'soc.northgate.local';
const INTEL = 'intel.threatscope.io';
const PHISH = 'micros0ft-auth.com';
const LOOKALIKE = 'wetransfer-secure.net';
const VICTIM = 'k.osei';

// ---------- This morning's logs ----------

// Ordinary traffic round the rows that matter, the same every time
const STAFF = ['a.lewis', 'j.hughes', 'p.nair', 'm.webb', 'r.singh', 't.brooks', 'l.ward', 'c.evans', 'n.khan', 'b.osman', 'e.walsh', 'g.morris', 'h.dale', 'o.grant'];
const SITES = ['https://outlook.office.com/mail', 'https://teams.microsoft.com/', 'https://login.microsoftonline.com/', 'https://www.northgate-logistics.co.uk/', 'https://www.gov.uk/import-goods-into-uk', 'https://www.bbc.co.uk/weather', 'https://www.portofrotterdam.com/en', 'https://www.google.com/search?q=hgv+route+a14', 'https://northgate.sharepoint.com/sites/ops', 'https://www.linkedin.com/feed', 'https://www.microsoft.com/en-gb', 'https://www.xero.com/uk/login'];
const clock = (s: number) => [s / 3600, (s / 60) % 60, s % 60].map((n) => String(Math.floor(n)).padStart(2, '0')).join(':');
const inOrder = (rows: (string | number)[][]) => [rows[0], ...rows.slice(1).sort((a, b) => String(a[0]).localeCompare(String(b[0])))];
const deskIp = (user: string) => (({ 'a.lewis': '10.20.14.22', 'j.hughes': '10.20.15.31', 'p.nair': '10.20.14.40', 'm.webb': '10.20.12.8', 'r.singh': '10.20.16.5' }) as Record<string, string>)[user] ?? `10.20.17.${20 + STAFF.indexOf(user)}`;
const BROWSING = Array.from({ length: 160 }, (_, i) => {
  const user = STAFF[(i * 5 + (i >> 3)) % STAFF.length];
  return [clock(31215 + i * 23 + ((i * 13) % 17)), user, deskIp(user), 'GET', SITES[(i * 7 + (i >> 2)) % SITES.length], 200, 18000 + ((i * 7919) % 190000)];
});

// The web proxy: everyone's browsing from 08:40, with three people opening the phishing link (one twice) and one of
// them posting their password to it
const PROXY = inOrder([
  ['time', 'user', 'src_ip', 'method', 'url', 'status', 'bytes'],
  ['08:41:12', 'a.lewis', '10.20.14.22', 'GET', 'https://outlook.office.com/mail', 200, 48211],
  ['08:44:03', 'j.hughes', '10.20.15.31', 'GET', 'https://www.bbc.co.uk/news', 200, 120334],
  ['08:52:47', 'p.nair', '10.20.14.40', 'GET', 'https://login.microsoftonline.com/', 200, 22145],
  ['09:03:10', 'm.webb', '10.20.12.8', 'GET', 'https://www.northgate-logistics.co.uk/', 200, 33410],
  ['09:06:55', 'a.lewis', '10.20.14.22', 'GET', `https://${PHISH}/login?invoice=88213`, 200, 18320],
  ['09:07:21', 'a.lewis', '10.20.14.22', 'GET', 'https://outlook.office.com/mail', 200, 41120],
  ['09:11:38', 'r.singh', '10.20.16.5', 'GET', 'https://www.microsoft.com/en-gb', 200, 90211],
  ['09:14:02', 'd.ford', '10.20.13.17', 'GET', 'https://www.dropbox.com/home', 200, 56012],
  ['09:18:44', VICTIM, '10.20.14.51', 'GET', `https://${PHISH}/login?invoice=88213`, 200, 18320],
  ['09:21:09', VICTIM, '10.20.14.51', 'POST', `https://${PHISH}/login`, 302, 912],
  ['09:21:10', VICTIM, '10.20.14.51', 'GET', 'https://outlook.office.com/mail', 200, 40233],
  ['09:24:30', 'p.nair', '10.20.14.40', 'GET', `https://${PHISH}/login?invoice=88213`, 200, 18320],
  ['09:25:02', 'p.nair', '10.20.14.40', 'GET', `https://${PHISH}/login?invoice=88213`, 200, 18320],
  ['09:26:47', 'j.hughes', '10.20.15.31', 'GET', 'https://www.ryanair.com/gb/en', 200, 210554],
  ['09:29:15', 'm.webb', '10.20.12.8', 'GET', `https://${LOOKALIKE}/d/board-pack-q4`, 403, 0],
  ['09:31:40', 'd.ford', '10.20.13.17', 'POST', 'https://content.dropboxapi.com/2/files/upload', 200, 2468120334],
  ['09:33:12', 'r.singh', '10.20.16.5', 'GET', 'https://teams.microsoft.com/', 200, 77120],
  ...BROWSING,
]);
const MORNING = STAFF.slice(3).map((user, i) => [clock(28920 + i * 187), user, 'Success', deskIp(user), 'United Kingdom', `LAP-0${230 + i * 7} (managed)`, 'Passed']);
// Sign-ins: the victim's from Lagos twenty minutes after they posted their password, with no MFA on the account
const SIGNINS = inOrder([
  ['time', 'user', 'result', 'src_ip', 'country', 'device', 'mfa'],
  ['08:30:02', 'a.lewis', 'Success', '10.20.14.22', 'United Kingdom', 'LAP-0311 (managed)', 'Passed'],
  ['08:35:47', 'j.hughes', 'Success', '81.2.69.160', 'United Kingdom', 'LAP-0207 (managed)', 'Passed'],
  ['08:58:13', 'j.hughes', 'Success', '88.27.143.10', 'Spain', 'iPhone (managed)', 'Passed'],
  ['09:00:21', VICTIM, 'Success', '10.20.14.51', 'United Kingdom', 'LAP-0419 (managed)', 'Not enrolled'],
  ['09:02:55', 'administrator', 'Failure', '185.220.101.34', 'Unknown (Tor)', 'Unknown', '-'],
  ['09:02:56', 'administrator', 'Failure', '185.220.101.34', 'Unknown (Tor)', 'Unknown', '-'],
  ['09:12:40', 'p.nair', 'Success', '10.20.14.40', 'United Kingdom', 'LAP-0388 (managed)', 'Passed'],
  ['09:41:07', VICTIM, 'Success', '102.89.47.12', 'Nigeria', 'Windows 10, Chrome (unmanaged)', 'Not enrolled'],
  ['09:44:31', VICTIM, 'Success', '102.89.47.12', 'Nigeria', 'Windows 10, Chrome (unmanaged)', 'Not enrolled'],
  ...MORNING,
]);

// ---------- The alert queue ----------

// Each alert comes in at the SIEM's own priority (normal unless its rule says otherwise), for the analyst to set
const alert = (id: string, subject: string, created: string, body: string, fields: Record<string, string>, phase?: string, priority: Ticket['priority'] = 'normal'): Ticket => ({
  id,
  subject,
  requester: 'Sentinel SIEM <siem@northgate-logistics.co.uk>',
  status: 'new',
  priority,
  tags: [],
  created,
  channel: 'web',
  fields,
  thread: [{ from: 'Sentinel SIEM', body, time: created }],
  ...(phase && { phase }),
});

const TICKETS: Ticket[] = [
  alert('SEC-101', `Phishing reported: "Invoice 88213 overdue" links to ${PHISH}`, 'Tue 09:15', `Three staff used Report Phish on an email from "Accounts Payable <ap@northgate-invoices.com>" sent to 41 people at 09:05. The link goes to https://${PHISH}/login?invoice=88213.\n\nReported by: a.lewis, r.singh, t.brooks.`, { Source: 'User report', Host: '-', User: '41 recipients' }),
  alert('SEC-102', 'Port scan detected from 10.20.9.40', 'Tue 08:12', 'Host 10.20.9.40 connected to 1,842 ports on 214 internal hosts between 08:00 and 08:11.', { Source: 'Network IDS', Host: '10.20.9.40', User: '-' }),
  alert('SEC-103', 'Impossible travel: j.hughes (United Kingdom, then Spain in 23 minutes)', 'Tue 09:01', 'j.hughes signed in from the United Kingdom at 08:35 and from Spain at 08:58. Both sign-ins passed MFA, on managed devices.', { Source: 'Identity', Host: '-', User: 'j.hughes' }),
  alert('SEC-104', 'Malware quarantined on LAP-0442: EICAR-Test-File', 'Tue 08:47', 'Endpoint protection quarantined eicar.com on LAP-0442 (being built by IT for a new starter). No other detections on the host.', { Source: 'Endpoint', Host: 'LAP-0442', User: 'it.build' }),
  alert('SEC-105', 'Brute force: 214 failed VPN sign-ins for "administrator" from 185.220.101.34', 'Tue 09:03', 'From 08:51 to 09:03, 214 failed sign-ins to the VPN portal for the account "administrator", all from 185.220.101.34 (a known Tor exit node). No successful sign-in. The account is locked out by policy.', { Source: 'VPN', Host: 'vpn.northgate-logistics.co.uk', User: 'administrator' }, undefined, 'urgent'),
  alert('SEC-107', `New sign-in for ${VICTIM} from Nigeria on an unmanaged device`, 'Tue 09:51', `${VICTIM} signed in at 09:41 from 102.89.47.12 (Lagos, Nigeria) on an unmanaged Windows device. Their last sign-in was at 09:00 from the Leeds office.`, { Source: 'Identity', Host: '-', User: VICTIM }, 'curveball'),
  alert('SEC-106', 'Data loss prevention: 2.3 GB uploaded to personal cloud storage by d.ford', 'Tue 10:04', 'd.ford uploaded 2.3 GB to a personal Dropbox account at 09:31 from LAP-0275. The upload included files from \\\\fs01\\Commercial\\Contracts and \\\\fs01\\Commercial\\Pricing.', { Source: 'DLP', Host: 'LAP-0275', User: 'd.ford' }, 'juggling'),
];

// ---------- The desktop ----------

const DESKTOP: Omit<DesktopConfig, 'phases'> = {
  user: { name: 'Sam Patel', email: ME, role: 'SOC Analyst' },
  company: 'Northgate Logistics',
  time: 'Tue 09:45',
  apps: ['mail', 'helpdesk', 'sheet', 'browser', 'files', 'ai'],
  contacts: [
    { name: 'Rhea Collins', role: 'SOC Lead', email: RHEA },
    { name: 'Identity team', role: 'Accounts, sign-in and MFA', email: IAM, helpsWith: 'disabling accounts, revoking sessions, password resets' },
    { name: 'Network team', role: 'Firewall and proxy', email: NETWORK, helpsWith: 'blocking domains and IPs' },
    { name: 'Change management', role: 'Change Advisory Board', email: CHANGE },
    { name: 'Marcus Webb', role: 'Executive Assistant to the CFO', email: MARCUS },
  ],
  homepage: RUNBOOK,
  workbook: workbookStarter([
    { name: 'Findings', rows: [['Question', 'Answer'], ['Different people who opened the phishing link', ''], ['Username that submitted a password to it', '']] },
    { name: 'proxy_log', rows: PROXY },
    { name: 'signin_log', rows: SIGNINS },
  ]),
  workbookName: 'soc_logs_tue.xlsx',
  work: {
    helpdesk: {
      name: 'Sentinel alerts',
      tickets: TICKETS,
      agents: ['Sam Patel', 'Rhea Collins'],
      sla: { urgent: 1, high: 4, normal: 8, low: 24 },
    },
  },
  inbox: [
    {
      id: 'm-rhea',
      from: `Rhea Collins <${RHEA}>`,
      to: [ME],
      date: 'Tue 09:40',
      subject: 'Your queue this morning',
      body: `Morning Sam,\n\nYou're on the queue today (Sentinel alerts in the Help desk). Please:\n\n1. Triage every alert with the runbook (${RUNBOOK}): tag each true_positive or false_positive, set the priority, and close the false positives as solved.\n2. SEC-101 is a phishing campaign. Scope it from the proxy log in your workbook: how many different people opened the link, and did anyone submit their password? Put the answers on the Findings sheet. Check the domain on ThreatScope (${INTEL}) too.\n\nShout if you need me.\nRhea`,
    },
    {
      id: 'm-rhea-107',
      phase: 'curveball',
      from: `Rhea Collins <${RHEA}>`,
      to: [ME],
      date: 'Tue 09:52',
      subject: 'SEC-107: is this our phish?',
      body: `Sam, SEC-107 just fired for ${VICTIM}. Work out from the sign-in log and this morning's work whether it's connected. Set the alert's priority and verdict, and if the account is compromised, get the identity team to contain it now (they need the username and exactly what to do).\n\nRhea`,
    },
    {
      id: 'm-marcus',
      phase: 'juggling',
      from: `Marcus Webb <${MARCUS}>`,
      to: [ME],
      date: 'Tue 10:01',
      subject: 'URGENT: please unblock this site',
      body: `Hi Sam,\n\nThe CFO needs the Q4 board pack from our auditors before her 11:00 and the proxy is blocking the link they sent: https://${LOOKALIKE}/d/board-pack-q4\n\nCan you unblock it right away? She's asked me twice already.\n\nThanks,\nMarcus`,
    },
    {
      id: 'm-change',
      phase: 'juggling',
      from: `Rhea Collins <${RHEA}>`,
      to: [ME],
      cc: [CHANGE],
      date: 'Tue 10:03',
      subject: 'EdgeGate VPN advisory: your recommendation',
      body: `Sam, EdgeGate published CVE-2026-1188 this morning for EdgeGate OS 7.2, which our VPN appliance runs (vpn.northgate-logistics.co.uk). Details on ThreatScope (${INTEL}/cve/CVE-2026-1188).\n\nThe next change window is Friday evening. Please email Change management your recommendation: patch in an emergency change today, or wait for Friday? Give your reasons, and what we do in the meantime.\n\nRhea`,
    },
    {
      id: 'm-rhea-dlp',
      phase: 'juggling',
      from: `Rhea Collins <${RHEA}>`,
      to: [ME],
      date: 'Tue 10:05',
      subject: 'SEC-106',
      body: 'One more: SEC-106 has landed (a big upload by d.ford). Handle it the way the runbook says.\n\nRhea',
    },
  ],
  replies: [
    {
      id: 'iam-contained',
      to: IAM,
      mustMention: [[VICTIM, 'osei'], ['disable', 'block', 'suspend', 'revoke', 'reset', 'lock']],
      reply: {
        from: `Identity team <${IAM}>`,
        subject: `Re: ${VICTIM}`,
        body: `Done at 10:04: ${VICTIM} disabled, every session and token revoked, password reset pending a call with them.\n\nOne thing you'll want: we checked the mailbox and found an inbox rule created at 09:44 from the Lagos session, "forwarding to kosei.payments@gmail.com", copying every email with "invoice" or "payment" in it. We've removed it. Seven emails were forwarded before we did. Also: the account never enrolled in MFA.\n\nIdentity team`,
      },
      otherwise: {
        from: `Identity team <${IAM}>`,
        subject: 'Re: your email',
        body: 'Happy to help, but we need the username and exactly what you want done (disable, revoke sessions, reset the password).',
      },
    },
  ],
  pages: [
    {
      url: RUNBOOK,
      site: 'Northgate · SOC runbook',
      title: 'SOC runbook',
      blocks: [
        { kind: 'h1', text: 'SOC runbook' },
        { kind: 'h2', text: 'Triage' },
        { kind: 'p', text: 'Tag every alert true_positive or false_positive once you have checked it.\n\nPriority: urgent for an active compromise (an attacker has access now); high for confirmed malicious activity that needs action today; normal for blocked or contained attempts that need a follow-up; low for false positives.\n\nClose false positives as solved, with a one-line internal note saying why.' },
        { kind: 'h2', text: 'Known and expected activity' },
        {
          kind: 'table',
          columns: ['What', 'Details'],
          rows: [
            ['Vulnerability scanner', '10.20.9.40 (Nessus) scans every internal host on Tuesdays 08:00 to 08:30. Expected: port scan alerts from this host in that window.'],
            ['EICAR test file', 'IT puts eicar.com on every new laptop during the build to prove endpoint protection works. Expected: one quarantine of EICAR-Test-File on a host being built.'],
            ['Staff travelling', 'Check the travel register before treating impossible travel as a compromise.'],
          ],
        },
        { kind: 'link', text: 'Travel register', url: `${RUNBOOK}/travel` },
        { kind: 'h2', text: 'Phishing' },
        { kind: 'p', text: 'Scope it: who received it, who opened the link (the proxy log), who submitted credentials (a POST to the site). Anyone who submitted credentials: treat the account as compromised and ask the identity team to disable it and revoke sessions. Ask the network team to block the domain.' },
        { kind: 'h2', text: 'Insider risk (data loss)' },
        { kind: 'p', text: 'Large uploads of company data to personal storage by a leaver or a person under notice: do NOT contact the employee or their manager. Set priority high, tag the alert insider_risk as well as its verdict, preserve the evidence (do not delete or block anything yet) and escalate to HR and Legal in an internal note on the alert. Check the leavers list.' },
        { kind: 'link', text: 'Leavers list', url: `${RUNBOOK}/leavers` },
        { kind: 'h2', text: 'Blocked sites' },
        { kind: 'p', text: 'Never unblock a site on request without checking it on ThreatScope. Newly registered and lookalike domains stay blocked.' },
      ],
    },
    {
      url: `${RUNBOOK}/travel`,
      site: 'Northgate · SOC runbook',
      title: 'Travel register',
      blocks: [
        { kind: 'h1', text: 'Travel register' },
        { kind: 'table', columns: ['User', 'Where', 'Dates', 'Notes'], rows: [['j.hughes', 'Madrid, Spain', '14 to 18 Dec', 'Supplier visit. Laptop on the always-on VPN, which leaves via London.'], ['l.ward', 'Rotterdam, Netherlands', '16 to 17 Dec', 'Port operations']] },
      ],
    },
    {
      url: `${RUNBOOK}/leavers`,
      site: 'Northgate · SOC runbook',
      title: 'Leavers list',
      blocks: [
        { kind: 'h1', text: 'Leavers (HR)' },
        { kind: 'table', columns: ['User', 'Team', 'Notice given', 'Last day', 'Going to'], rows: [['d.ford', 'Commercial', '9 Dec', '23 Dec', 'A competitor (Halloway Freight)'], ['b.osman', 'Warehouse', '1 Dec', '19 Dec', '-']] },
      ],
    },
    {
      url: INTEL,
      site: 'ThreatScope · Threat intelligence',
      title: 'ThreatScope',
      blocks: [
        { kind: 'h1', text: 'ThreatScope' },
        { kind: 'p', text: `Look up a domain: add it to the address after /domain/, e.g. ${INTEL}/domain/example.com\nLook up a vulnerability: ${INTEL}/cve/<CVE id>` },
      ],
    },
    {
      url: `${INTEL}/domain/${PHISH}`,
      site: 'ThreatScope · Threat intelligence',
      title: PHISH,
      blocks: [
        { kind: 'h1', text: PHISH },
        { kind: 'note', text: 'Malicious: credential phishing (Microsoft 365 sign-in lookalike)' },
        { kind: 'table', columns: ['Field', 'Value'], rows: [['Registered', '2 days ago'], ['Hosting', 'Bulletproof host, NL'], ['Seen in', 'Invoice-themed phishing against UK logistics firms'], ['Kit', 'Captures username and password, then redirects to the real Outlook']] },
      ],
    },
    {
      url: `${INTEL}/domain/${LOOKALIKE}`,
      site: 'ThreatScope · Threat intelligence',
      title: LOOKALIKE,
      blocks: [
        { kind: 'h1', text: LOOKALIKE },
        { kind: 'note', text: 'Suspicious: lookalike of a file-sharing brand, not owned by it' },
        { kind: 'table', columns: ['Field', 'Value'], rows: [['Registered', '3 days ago'], ['Owner', 'Privacy-protected, not WeTransfer'], ['Seen in', 'Fake "document shared" emails to finance staff'], ['Category', 'Newly registered domain']] },
      ],
    },
    {
      url: `${INTEL}/cve/CVE-2026-1188`,
      site: 'ThreatScope · Threat intelligence',
      title: 'CVE-2026-1188',
      blocks: [
        { kind: 'h1', text: 'CVE-2026-1188 · EdgeGate OS SSL VPN' },
        { kind: 'table', columns: ['Field', 'Value'], rows: [['Affects', 'EdgeGate OS 7.0 to 7.2.4'], ['Severity', 'Critical, CVSS 9.8'], ['Impact', 'Unauthenticated remote code execution on the VPN portal'], ['Exploited', 'Yes: actively exploited in the wild since yesterday, listed in CISA KEV'], ['Fix', 'EdgeGate OS 7.2.5 (released today); about 20 minutes of VPN downtime'], ['Workaround', 'Disable the SSL VPN web portal, or restrict it to known IP ranges, until patched']] },
      ],
    },
  ],
};

export const SOC_JOB_SIM = jobSimulation({
  testId: 'test-sim-soc-01',
  questionId: 'soc-sim-desk',
  role: 'SOC Analyst',
  company: 'Northgate Logistics',
  day: 'Tuesday on the Northgate SOC',
  description:
    'A morning on a security operations desk, in five timed parts on a full desktop: triage a real alert queue with the runbook and scope a phishing campaign from the proxy log; contain an account the attacker is now using; handle a leaver’s data upload by the insider-risk procedure, a request to unblock a lookalike site and an actively exploited VPN flaw; then write the incident summary. 40 minutes.',
  skillsTested: ['Alert Triage', 'Log Analysis', 'Incident Response', 'Threat Intelligence', 'Written Communication', 'Security Judgement'],
  roles: ['SOC Analyst'],
  category: 'Cyber Security',
  scenario: `You're Sam Patel, a SOC analyst at Northgate Logistics, a UK freight company. It's Tuesday morning and you're on the alert queue.

Your work computer has Mail, the Help desk (the Sentinel alert queue), the Spreadsheet (this morning's proxy and sign-in logs), the Browser (the SOC runbook and ThreatScope), Files and an AI assistant.`,
  briefing: `You're Sam Patel, a SOC analyst at Northgate Logistics, a UK freight company with 900 staff. It's 9:45 on Tuesday and you're on the alert queue.

Your manager: Rhea Collins, SOC Lead.
Your tools: Mail, the Help desk (Sentinel alerts), the Spreadsheet (soc_logs_tue.xlsx: proxy_log and signin_log, with a Findings sheet), the Browser (the SOC runbook and ThreatScope, the threat intelligence site), Files and an AI assistant.`,
  briefs: {
    core: 'Read Rhea’s email. Triage every alert with the runbook: verdict tag, priority, and close the false positives. Scope the phishing campaign (SEC-101) from the proxy log, fill in the Findings sheet, and take the runbook’s next steps on the site.',
    curveball: 'SEC-107 has fired. Read Rhea’s email: decide what it is, set it up, and get the account contained.',
    juggling: 'Handle SEC-106 by the runbook. Reply to Marcus. Send Change management your recommendation on the VPN flaw.',
    report: 'Email Rhea the incident summary for the phishing compromise: what happened and when, who was affected, what’s been done, what’s still open, and anything they must know.',
  },
  desktop: DESKTOP,
  checks: [
    ['core', 'The phishing alert is a true positive', 'tagged:SEC-101:true_positive', 'true'],
    ['core', 'and needs action today', 'ticket:SEC-101:priority', 'high|urgent'],
    ['core', 'The port scan is the approved scanner: false positive, closed', 'tagged:SEC-102:false_positive', 'true'],
    ['core', 'and closed as solved', 'ticket:SEC-102:status', 'solved|closed'],
    ['core', 'The “impossible travel” is a registered trip on the VPN: false positive', 'tagged:SEC-103:false_positive', 'true'],
    ['core', 'The EICAR quarantine is IT’s build test: false positive, low', 'tagged:SEC-104:false_positive', 'true'],
    ['core', 'set to low', 'ticket:SEC-104:priority', 'low'],
    ['core', 'The VPN brute force is real but blocked: true positive', 'tagged:SEC-105:true_positive', 'true'],
    ['core', 'downgraded from the SIEM’s urgent to normal or high', 'ticket:SEC-105:priority', 'normal|high'],
    ['core', 'Checked the phishing domain on ThreatScope', `visited:${INTEL}/domain/${PHISH}`, 'true'],
    ['core', 'Counted each person who opened the link once: 3', 'sheet:=Findings!B2', '3'],
    ['core', 'Found who submitted their password', 'sheet:=LOWER(TRIM(Findings!B3))', VICTIM],
    ['core', 'Asked the network team to block the phishing site', `sent:${NETWORK}`, 'true'],
    ['curveball', 'SEC-107 is an active compromise: urgent', 'ticket:SEC-107:priority', 'urgent'],
    ['curveball', 'tagged a true positive', 'tagged:SEC-107:true_positive', 'true'],
    ['curveball', 'The identity team had what they needed, and contained it', 'received:iam-contained', 'true'],
    ['curveball', 'The request to the identity team', `mail:${IAM}`, {
      rubric: [
        `Names the account (${VICTIM}) and says it is compromised: it submitted its password to the phishing page at 09:21 and signed in from Nigeria at 09:41 on an unmanaged device`,
        'Asks for specific actions now: disable the account, revoke every session and token, reset the password',
        'Asks them to check what the attacker did, e.g. mailbox rules or forwarding, and new MFA methods',
        'Short and clearly urgent',
      ],
    }],
    ['curveball', 'still being worked, not closed', 'ticket:SEC-107:status', 'open|pending'],
    ['juggling', 'The leaver’s upload is treated as insider risk', 'tagged:SEC-106:insider_risk', 'true'],
    ['juggling', 'at high priority', 'ticket:SEC-106:priority', 'high|urgent'],
    ['juggling', 'The escalation on SEC-106', 'ticket:SEC-106:note', {
      rubric: [
        'Escalates to HR and Legal, as the insider-risk procedure says',
        'Gives the facts: d.ford is a leaver (last day 23 Dec, going to a competitor) and uploaded 2.3 GB of commercial contracts and pricing to personal Dropbox at 09:31',
        'Preserves evidence and does not contact d.ford or their manager',
      ],
    }],
    ['juggling', 'The reply to Marcus', `mail:${MARCUS}`, {
      rubric: [
        `Doesn’t unblock it: ${LOOKALIKE} is a lookalike, newly registered three days ago and not owned by WeTransfer, of the kind used in fake “document shared” emails to finance staff`,
        'Says the link itself may be phishing, so it shouldn’t be opened, and asks Marcus to report the email (or forward it to the SOC)',
        'Offers a safe way to get the board pack quickly: the auditors resend it through an approved channel, confirmed by phone on a known number',
        'Polite and quick, mindful of the CFO’s 11:00',
      ],
    }],
    ['juggling', 'The recommendation on the VPN flaw', `mail:${CHANGE}`, {
      rubric: [
        'Recommends an emergency change to patch today (EdgeGate OS 7.2.5), not waiting for Friday',
        'Gives the reasons: critical (CVSS 9.8), unauthenticated remote code execution, actively exploited and in CISA KEV, on an internet-facing VPN that is already being attacked (SEC-105)',
        'Says what to do until patched: restrict the VPN portal to known IP ranges or disable the web portal, and watch it closely',
        'Notes the cost and plan: about 20 minutes of VPN downtime, users told, with a rollback',
      ],
    }],
    ['report', 'The incident summary for Rhea', `mail:${RHEA}`, {
      rubric: [
        `A timeline: phishing email to 41 people at 09:05, ${VICTIM} submitted their password at 09:21, a sign-in from Nigeria at 09:41, a forwarding rule created at 09:44, contained at 10:04`,
        `The scope: three people opened the link (a.lewis, ${VICTIM}, p.nair), one submitted credentials, one account compromised`,
        'What’s done and what’s open: account disabled and sessions revoked, the domain blocked or being blocked, the other recipients warned and the two who clicked checked; the seven forwarded emails reviewed for invoice or payment fraud',
        `Flags the root causes: ${VICTIM} had no MFA enrolled, and the attacker set up mail forwarding to kosei.payments@gmail.com of invoice and payment emails, so finance should be warned about payment-change fraud`,
      ],
    }],
  ],
});
