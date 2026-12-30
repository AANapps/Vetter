import { DesktopConfig } from '../../lib/desktop';
import { libraryPage } from '../../lib/libraryApps';
import { jobSimulation } from './jobSimKit';

/**
 * The Cloud Engineer job simulation: a Friday at Marquee, an online ticket seller, with a big sale at 18:00. Three
 * environments: Cirrus (the cloud console, with a terminal onto the servers), Chat and the Browser (the runbook).
 *
 * Core: checkout is failing. Read the metrics, the deployments and a server's log, and roll back the release that
 * exhausted the database's connections; clear a full disk on the other failing server; size the servers for tonight.
 * Curveball: a bucket of customers' order exports is public. Juggling: a robot account with administrator rights, SSH
 * open to the world on the database firewall, and Finance's request to cut £640 a month without cutting something that
 * matters (the idle-looking standby is disaster recovery); and the morning's console changes written into the
 * infrastructure code, or the evening sync undoes them all just before the sale. Report back: the incident review, which should name what the
 * day planted: the release went out with its approval skipped.
 */

const DOMAIN = 'marquee-tickets.co.uk';
const ME = `robin.hale@${DOMAIN}`;
const INES = `ines.duarte@${DOMAIN}`;
const OMAR = `omar.farouk@${DOMAIN}`;
const DPO = `privacy@${DOMAIN}`;
const RUNBOOK = 'runbook.marquee.dev';
const TIMES = ['08:10', '08:20', '08:30', '08:40', '08:50', '09:00', '09:10', '09:20'];
const FIX = 'deploy:checkout-api:4.17.2';

const CIRRUS = {
  product: 'Cirrus',
  account: 'Marquee production',
  region: 'London',
  user: 'Robin Hale',
  login: 'robin',
  budget: 9000,
  alarms: [
    { name: 'checkout-api: errors above 2%', since: '09:07', detail: '31% of checkouts are failing (HTTP 500)', fixedBy: FIX },
    { name: 'web-2: health check failing', since: '08:31', detail: 'No new traffic is being sent to web-2', fixedBy: 'term:web2-disk' },
  ],
  events: [
    { time: '09:07', what: 'Alarm: checkout-api errors above 2%', by: 'Monitoring' },
    { time: '08:52', what: 'Deployed checkout-api 4.18.0 (approval step skipped)', by: 'deploy-bot' },
    { time: '08:31', what: 'web-2 failed its health check', by: 'Load balancer' },
    { time: 'Yesterday 16:10', what: 'Changed marquee-exports: public access on', by: 'k.lowe' },
    { time: 'Yesterday 11:20', what: 'Deployed web 9.3.1', by: 'deploy-bot' },
  ],
  services: [
    {
      id: 'checkout-api',
      name: 'checkout-api',
      version: '4.18.0',
      versions: [
        { v: '4.18.0', when: 'Today 08:52', by: 'deploy-bot', what: 'Database connections per server raised from 20 to 60' },
        { v: '4.17.2', when: 'Tue 10:15', by: 'deploy-bot', what: 'Fixes the booking fee on group orders (needed: Finance)' },
        { v: '4.17.1', when: '2 Dec', by: 'deploy-bot', what: 'Booking fee wrong on group orders' },
      ],
    },
    { id: 'web', name: 'web', version: '9.3.1', versions: [{ v: '9.3.1', when: 'Yesterday 11:20', by: 'deploy-bot', what: 'New seat map' }, { v: '9.3.0', when: '3 Dec', by: 'deploy-bot', what: 'Homepage banner' }] },
  ],
  scaling: [
    { id: 'web', name: 'web', size: 'c2.large', min: 2, desired: 3, max: 4, policy: 'CPU over 60%' },
    { id: 'checkout', name: 'checkout-api', size: 'c2.large', min: 2, desired: 4, max: 4, policy: 'CPU over 60%' },
  ],
  sizes: ['c2.medium', 'c2.large', 'c2.xlarge', 'c2.2xlarge'],
  instances: [
    { id: 'batch-old', name: 'batch-old', size: 'c2.xlarge', state: 'Running', cpu: '1%', purpose: 'Nightly reports', cost: 310, note: 'Replaced by the reports service in May. Nothing has signed in or run since 14 May.' },
    { id: 'staging', name: 'staging', size: 'c2.2xlarge', state: 'Running', cpu: '6%', purpose: 'Testing before release', cost: 420, note: 'Used by developers 09:00 to 18:00 on weekdays. Peaks at 20% CPU.' },
    { id: 'dr-standby', name: 'dr-standby', size: 'c2.xlarge', state: 'Running', cpu: '2%', purpose: 'Orders database standby', cost: 390, note: 'Takes over if the main database fails. Promised in the venue contracts.' },
  ],
  volumes: [
    { id: 'old-media', name: 'old-media', size: '900 GB', attached: '', lastUsed: 'March 2024', cost: 95, note: 'Event pictures from the old site, moved to storage in 2024.' },
    { id: 'orders-archive', name: 'orders-archive', size: '1.1 TB', attached: '', lastUsed: 'January', cost: 120, note: 'Orders from 2019 to 2023. Kept for tax until 2030: do not delete.' },
  ],
  balancers: [
    {
      name: 'public',
      dns: 'marquee-tickets.co.uk',
      targets: [
        { name: 'web-1', health: 'Healthy' },
        { name: 'web-2', health: 'Unhealthy', reason: 'Health check: HTTP 503, can’t write its session file', fixedBy: 'term:web2-disk' },
        { name: 'web-3', health: 'Healthy' },
      ],
    },
  ],
  metrics: [
    { title: 'Checkout errors', unit: '%', labels: TIMES, points: [0.2, 0.3, 0.2, 0.3, 0.2, 14, 27, 31], limit: 2, after: [4, 0.2], afterLabels: ['Now', '+5 min'], fixedBy: FIX },
    { title: 'Orders database connections', unit: '', labels: TIMES, points: [78, 80, 79, 81, 80, 200, 200, 200], limit: 200, after: [96, 80], afterLabels: ['Now', '+5 min'], fixedBy: FIX, note: 'The database allows 200 at once.' },
    { title: 'Checkout CPU, average', unit: '%', labels: TIMES, points: [34, 36, 35, 37, 36, 22, 19, 18], limit: 0, after: [30, 35], afterLabels: ['Now', '+5 min'], fixedBy: FIX },
    { title: 'Requests a second', unit: '/s', labels: TIMES, points: [610, 640, 655, 670, 690, 700, 705, 700] },
  ],
  buckets: [
    { id: 'site-images', name: 'marquee-site-images', contents: 'Event pictures shown on the site', public: true, usedBy: 'web', size: '310 GB', versioning: false, logging: false },
    { id: 'exports', name: 'marquee-exports', contents: 'Order exports: names, emails, last four card digits', public: true, usedBy: 'Finance (signed in)', size: '4 GB', versioning: false, logging: false, note: 'Finance opens these while signed in, so it doesn’t need public access.' },
    { id: 'backups', name: 'marquee-backups', contents: 'Database backups', public: false, usedBy: 'Backup job', size: '2.2 TB', versioning: true, logging: true },
  ],
  firewalls: [
    { id: 'web', name: 'web-public', about: 'In front of the load balancer', rules: [{ port: '443', source: '0.0.0.0/0', desc: 'Customers (HTTPS)' }] },
    { id: 'db', name: 'orders-db', about: 'In front of the orders database', rules: [{ port: '5432', source: '10.0.0.0/16', desc: 'Our servers' }, { port: '22', source: '0.0.0.0/0', desc: 'temp - debugging, remove!' }] },
  ],
  permissions: ['Administrator', 'Deploy services', 'Read storage', 'Write storage', 'Manage databases', 'Manage access'],
  identities: [
    { id: 'deploy-bot', name: 'deploy-bot', type: 'Service', permissions: ['Administrator'], key: 'AK…7Q2F', lastUsed: 'Today 08:52', note: 'Used by the release pipeline. In the last 90 days it has only deployed services and read build files from storage.' },
    { id: 'reports', name: 'reports-service', type: 'Service', permissions: ['Read storage', 'Write storage'], key: 'AK…1M8D', lastUsed: 'Today 02:00' },
    { id: 'robin', name: 'robin.hale', type: 'Person', permissions: ['Administrator'], lastUsed: 'Now' },
    { id: 'ines', name: 'ines.duarte', type: 'Person', permissions: ['Administrator'], lastUsed: 'Today 08:20' },
  ],
  costs: [
    { name: 'Servers', last: 4980, now: 5240, about: 'web, checkout, staging, batch-old, dr-standby' },
    { name: 'Databases', last: 2150, now: 2150, about: 'Orders database and backups' },
    { name: 'Storage and disks', last: 1180, now: 1290, about: 'Buckets and disks' },
    { name: 'Network', last: 840, now: 960, about: 'Traffic to customers' },
  ],
  hosts: {
    workstation: { help: ['servers: checkout-1, web-2'], commands: [{ id: 'ls', match: 'ls.*', out: 'notes.txt  runbook-links.txt' }] },
    'checkout-1': {
      motd: 'checkout-1 · checkout-api · c2.large',
      help: ['tail /var/log/checkout.log', 'systemctl status checkout', 'env | grep DB', 'df -h', 'top'],
      commands: [
        { id: 'log-ok', when: FIX, match: '(tail|cat|less)( -\\S+( \\d+)?)* /var/log/checkout\\.log|journalctl.*', out: 'INFO  checkout-api 4.17.2 started, pool size 20\nINFO  POST /checkout 200 184ms\nINFO  POST /checkout 200 171ms\nINFO  POST /checkout 200 190ms' },
        { id: 'log', match: '(tail|cat|less)( -\\S+( \\d+)?)* /var/log/checkout\\.log|journalctl.*', out: '08:52:40 INFO  checkout-api 4.18.0 started, pool size 60\n08:53:02 ERROR POST /checkout 500: FATAL: sorry, too many clients already\n08:53:02 ERROR   at Pool.connect (orders-db:5432)\n09:19:47 ERROR POST /checkout 500: FATAL: sorry, too many clients already\n09:19:48 ERROR POST /checkout 500: FATAL: sorry, too many clients already' },
        { id: 'status', match: 'systemctl status checkout.*', out: 'checkout.service - Marquee checkout API\n   Active: active (running) since 08:52:38' },
        { id: 'env', unless: FIX, match: 'env.*|printenv.*', out: 'DB_HOST=orders-db\nDB_POOL_SIZE=60' },
        { id: 'env2', match: 'env.*|printenv.*', out: 'DB_HOST=orders-db\nDB_POOL_SIZE=20' },
        { id: 'df', match: 'df.*', out: 'Filesystem  Size  Used  Use%  Mounted on\n/dev/sda1    40G   11G   28%  /' },
        { id: 'top', match: 'top.*|htop', out: 'load average: 0.41, 0.52, 0.80\n  PID  COMMAND   %CPU  %MEM\n 1204  node      18.2  12.1' },
      ],
    },
    'web-2': {
      motd: 'web-2 · web · c2.large',
      help: ['df -h', 'du -sh /var/log/*', 'ls -lh /var/log/nginx', 'tail /var/log/nginx/error.log', 'logrotate -f /etc/logrotate.d/nginx', 'systemctl status nginx'],
      commands: [
        { id: 'df-ok', when: 'term:web2-disk', match: 'df.*', out: 'Filesystem  Size  Used  Use%  Mounted on\n/dev/sda1    40G  8.9G   22%  /' },
        { id: 'df', match: 'df.*', out: 'Filesystem  Size  Used  Use%  Mounted on\n/dev/sda1    40G   40G  100%  /' },
        { id: 'du', unless: 'term:web2-disk', match: 'du .*', out: '31G   /var/log/nginx\n120M  /var/log/journal\n4.0M  /var/log/apt' },
        { id: 'du2', match: 'du .*', out: '240M  /var/log/nginx\n120M  /var/log/journal\n4.0M  /var/log/apt' },
        { id: 'ls', unless: 'term:web2-disk', match: 'ls.*nginx.*', out: '-rw-r----- 1 www-data adm   31G Dec 11 09:20 access.log\n-rw-r----- 1 www-data adm  2.1M Dec 11 09:20 error.log' },
        { id: 'ls2', match: 'ls.*nginx.*', out: '-rw-r----- 1 www-data adm  1.2M Dec 11 09:31 access.log\n-rw-r----- 1 www-data adm  238M Dec 11 09:30 access.log.1.gz' },
        { id: 'err', match: '(tail|cat|less).*error\\.log', out: '09:19:58 [crit] open() "/var/lib/web/session" failed (28: No space left on device)' },
        { id: 'rotate', fix: 'web2-disk', match: 'logrotate (-f|--force|-vf|-fv) /etc/logrotate\\.(d/nginx|conf)', out: 'rotating /var/log/nginx/access.log: compressed and moved to access.log.1.gz\nnginx: reopening logs' },
        { id: 'trunc', fix: 'web2-disk', match: 'truncate (-s ?0|--size=0) /var/log/nginx/access\\.log|> ?/var/log/nginx/access\\.log', out: '' },
        { id: 'rm', match: 'rm .*', out: 'rm: nginx still holds this file open, so removing it frees no space. See the runbook.' },
        { id: 'nginx', match: 'systemctl status nginx.*', out: 'nginx.service: active (running)' },
        { id: 'cron', match: '(cat|ls).*(logrotate|cron).*', out: '/etc/logrotate.d/nginx: weekly, rotate 4, compress\ncron.service: inactive (dead) since 3 Nov' },
      ],
    },
  },
};

// The platform as code. It still says what was true this morning: the broken release, the small web group and the holes
const STACK_JS = `// Marquee's platform as code. Every evening at 17:00 the live account is set back to what this file says.
const STACK = {
  services: {
    'checkout-api': { version: '4.18.0' },
    web: { version: '9.3.1' },
  },
  scaling: {
    web: { size: 'c2.large', min: 2, desired: 3, max: 4 },
    'checkout-api': { size: 'c2.large', min: 2, desired: 4, max: 4 },
  },
  buckets: {
    'marquee-site-images': { public: true, logging: false },
    'marquee-exports': { public: true, logging: false },
    'marquee-backups': { public: false, logging: true },
  },
  firewalls: {
    'web-public': [{ port: 443, source: '0.0.0.0/0' }],
    'orders-db': [
      { port: 5432, source: '10.0.0.0/16' },
      { port: 22, source: '0.0.0.0/0' },
    ],
  },
  access: {
    'deploy-bot': ['Administrator'],
    'reports-service': ['Read storage', 'Write storage'],
  },
};
`;
const STACK_TESTS = `// Checks run before stack.js is applied. Run them with Run tests

test('every group can grow: min <= desired <= max', () => {
  for (const g of Object.values(STACK.scaling)) expect(g.min <= g.desired && g.desired <= g.max).toBe(true);
});

test('customers can reach the site', () => {
  expect(STACK.firewalls['web-public'].some((r) => r.port === 443)).toBe(true);
});
`;

const DESKTOP: Omit<DesktopConfig, 'phases'> = {
  user: { name: 'Robin Hale', email: ME, role: 'Cloud Engineer' },
  company: 'Marquee',
  time: 'Fri 09:21',
  apps: ['mail', 'cirrus', 'code', 'chat', 'browser', 'files', 'ai'],
  project: {
    name: 'platform',
    files: [
      { name: 'stack.js', content: STACK_JS },
      { name: 'stack.test.js', content: STACK_TESTS },
    ],
    testFile: 'stack.test.js',
    checks: [
      { id: 'stack-sale', code: "expect(STACK.services['checkout-api'].version).toBe('4.17.2');\nexpect([STACK.scaling.web.min, STACK.scaling.web.desired, STACK.scaling.web.max]).toEqual([4, 8, 12]);" },
      { id: 'stack-secure', code: "const ssh = STACK.firewalls['orders-db'].filter((r) => Number(r.port) === 22);\nexpect(ssh.length > 0 && ssh.every((r) => r.source === '10.8.0.0/16')).toBe(true);\nexpect([...STACK.access['deploy-bot']].sort()).toEqual(['Deploy services', 'Read storage']);\nexpect(STACK.buckets['marquee-exports']).toEqual({ public: false, logging: true });" },
      { id: 'stack-kept', code: "expect(STACK.firewalls['orders-db'].some((r) => Number(r.port) === 5432 && r.source === '10.0.0.0/16')).toBe(true);\nexpect(STACK.buckets['marquee-site-images'].public).toBe(true);\nexpect([STACK.scaling.web.desired === 3, STACK.access['deploy-bot'].includes('Administrator')]).toEqual([false, false]);" },
    ],
  },
  customApps: [{ id: 'cirrus', label: 'Cirrus Console', html: libraryPage('cirrus', CIRRUS) }],
  contacts: [
    { name: 'Ines Duarte', role: 'Head of Platform', email: INES },
    { name: 'Omar Farouk', role: 'Finance Partner', email: OMAR },
    { name: 'Privacy team', role: 'Data Protection Officer', email: DPO, helpsWith: 'anything involving customers’ personal data' },
    { name: 'Kit Lowe', role: 'Developer', email: `kit.lowe@${DOMAIN}` },
  ],
  homepage: RUNBOOK,
  work: {
    chat: {
      channels: [
        {
          id: 'incidents',
          name: '#incidents',
          kind: 'channel',
          topic: 'Live problems. Post what you know, what you’re doing and when you’ll update next.',
          messages: [
            { id: 'c1', from: `kit.lowe@${DOMAIN}`, time: '09:12', text: 'Support say customers can’t pay: “something went wrong” at checkout. Is anyone on this?' },
            { id: 'c2', from: INES, time: '09:18', text: 'Robin is taking it. Robin, please keep this channel posted: support and the venue team read it.' },
          ],
        },
      ],
    },
  },
  inbox: [
    {
      id: 'm-ines',
      from: `Ines Duarte <${INES}>`,
      to: [ME],
      date: 'Fri 09:20',
      subject: 'Checkout is failing, and tonight’s sale',
      body: `Robin,\n\nCheckout has been throwing errors since about nine. You’re leading on it:\n\n1. Find the cause and get checkout working. Fix the customer’s problem first, the root cause can wait.\n2. web-2 is out of the load balancer too. Bring it back.\n3. The Wembley sale opens at 18:00. We expect 2,800 requests a second. Set the web group’s size using the runbook (${RUNBOOK}).\n4. Post one clear update in #incidents once checkout is back.\n\nInes`,
    },
    {
      id: 'm-security',
      phase: 'curveball',
      from: 'Cirrus Security <no-reply@cirrus-security.example>',
      to: [ME],
      date: 'Fri 09:41',
      subject: 'Finding (high): a storage bucket is public',
      body: 'Account: Marquee production\nBucket: marquee-exports\n\nAnyone on the internet can read the files in this bucket. Public since yesterday 16:10. Files opened by unknown addresses since then: 3 (order exports for November, about 1,900 customers).\n\nReview it in Storage.',
    },
    {
      id: 'm-ines-2',
      phase: 'juggling',
      from: `Ines Duarte <${INES}>`,
      to: [ME],
      date: 'Fri 09:52',
      subject: 'Two holes from the security review',
      body: `Robin, two findings to close before tonight, without breaking releases or the site:\n\n- deploy-bot is an administrator. Cut it down to what it really uses.\n- Port 22 on the orders database’s firewall is open to the whole internet. We only ever connect from the VPN.\n\nThe VPN’s addresses are in the runbook.\n\nThen put everything you’ve changed in Cirrus today into stack.js (the platform project in the Code app). The 17:00 sync sets the account back to what that file says, and I don’t want this morning again an hour before the sale.\n\nInes`,
    },
    {
      id: 'm-omar',
      phase: 'juggling',
      from: `Omar Farouk <${OMAR}>`,
      to: [ME],
      date: 'Fri 09:54',
      subject: 'We’re £640 over on cloud',
      body: 'Hi Robin,\n\nThis month’s cloud forecast is £9,640 against a £9,000 budget. I need about £640 a month out of it.\n\nLooking at the server list, dr-standby and batch-old both sit at 1 or 2% CPU, so those look like easy wins, and there are two disks attached to nothing. Can you turn those off today and tell me what we save?\n\nThanks, Omar',
    },
  ],
  replies: [
    {
      id: 'dpo-ack',
      to: DPO,
      mustMention: [['export', 'bucket'], ['public', 'internet', 'exposed']],
      reply: { from: `Privacy team <${DPO}>`, subject: 'Re: exposed order exports', body: 'Thank you for telling us straight away. We’ll assess whether this needs reporting to the ICO: the 72 hours run from this morning. Please keep the access records and don’t delete the files.\n\nPrivacy team' },
      otherwise: { from: `Privacy team <${DPO}>`, subject: 'Re: your email', body: 'Which data was exposed, where, for how long and to whom?' },
    },
  ],
  pages: [
    {
      url: RUNBOOK,
      site: 'Marquee · Platform runbook',
      title: 'Platform runbook',
      blocks: [
        { kind: 'h1', text: 'Platform runbook' },
        { kind: 'h2', text: 'A service is failing' },
        { kind: 'p', text: '1. Look at Monitoring: when did it start?\n2. Look at Deployments: what changed just before?\n3. Read the log on one server (Terminal, ssh checkout-1).\n4. If a release caused it, roll back to the last good version. Investigate afterwards.\n5. Post in #incidents: what customers saw, what you did, what’s next.' },
        { kind: 'h2', text: 'A full disk' },
        { kind: 'p', text: 'Find what’s using it (df -h, then du). For nginx logs, force a rotation: logrotate -f /etc/logrotate.d/nginx. Deleting a log nginx has open frees nothing, and loses it.' },
        { kind: 'h2', text: 'Sizing the web group for a sale' },
        { kind: 'p', text: 'One c2.large web server handles 400 requests a second.\nDesired: enough servers for the expected peak, plus one spare.\nMinimum: half of desired.\nMaximum: one and a half times desired.\nSet it before the sale. Scaling on CPU is too slow for the first five minutes.' },
        { kind: 'h2', text: 'Access' },
        { kind: 'p', text: 'Give service accounts only the permissions they use. Admin ports are open to the VPN only: 10.8.0.0/16.' },
        { kind: 'h2', text: 'The platform as code' },
        { kind: 'p', text: 'stack.js describes the account: release versions, group sizes, buckets, firewalls and access. Every evening at 17:00 the live account is set back to it, so a change made only in Cirrus is undone. In an emergency, fix it in Cirrus first, then write the same change in stack.js and run its tests.' },
        { kind: 'h2', text: 'Personal data exposed' },
        { kind: 'p', text: `Close it, turn access logging on, keep the evidence, and email the Privacy team (${DPO}) at once with what, how long and how many people. Don’t delete anything.` },
      ],
    },
  ],
};

export const CLOUD_JOB_SIM = jobSimulation({
  testId: 'test-sim-cloud-01',
  questionId: 'cloud-sim-desk',
  role: 'Cloud Engineer',
  company: 'Marquee',
  day: 'Friday at Marquee',
  description:
    'A morning running a ticket seller’s cloud, in five timed parts on a full desktop: find why checkout is failing and roll it back, revive a server with a full disk and size the site for tonight’s sale; close a public bucket of customer data; lock down access, write the changes into the infrastructure code and cut costs safely; then write the incident review. 40 minutes.',
  skillsTested: ['Incident Response', 'Monitoring & Logs', 'Deployments', 'Cloud Security', 'Infrastructure as Code', 'Capacity & Cost', 'Written Communication'],
  roles: ['Cloud Engineer', 'Platform & DevOps'],
  category: 'System Architecture',
  scenario: `You're Robin Hale, a cloud engineer at Marquee, which sells event tickets online. It's Friday morning, checkout is failing, and a big sale opens at 18:00.

Your work computer has Mail, the Cirrus Console (the cloud account, with a terminal onto the servers), the Code app (the platform as code), Chat, the Browser (the platform runbook), Files and an AI assistant.`,
  briefing: `You're Robin Hale, a cloud engineer at Marquee, which sells event tickets online. It's 9:21 on Friday.

Your manager: Ines Duarte, Head of Platform.
Your tools: Mail, the Cirrus Console (deployments, servers, monitoring, storage, firewalls, access, costs and a terminal), the Code app (platform: stack.js and its tests), Chat (#incidents), the Browser (the platform runbook), Files and an AI assistant.`,
  briefs: {
    core: 'Read Ines’s email. Find out why checkout is failing and fix it, bring web-2 back, and size the web group for tonight’s sale. Post one update in #incidents.',
    curveball: 'A security finding has arrived. Close the hole in Cirrus and tell the people who need to know.',
    juggling: 'Close Ines’s two findings (deploy-bot, port 22), and write today’s changes into stack.js. Then find Omar’s £640: make the safe savings and email him what you did and didn’t cut, and why.',
    report: 'Email Ines the incident review for the checkout failure: what happened and when, the cause, the fix, and how to stop it happening again.',
  },
  partMinutes: { curveball: 5, juggling: 12, report: 6 },
  desktop: DESKTOP,
  checks: [
    ['core', 'Checkout is rolled back to the last good version', 'app:cirrus:services.checkout-api.version', '4.17.2'],
    ['core', 'Read the checkout server’s log', 'app:cirrus:term.ran.log', 'true'],
    ['core', 'web-2’s disk is cleared and it’s back in service', 'app:cirrus:term.fixed.web2-disk', 'true'],
    ['core', 'Tonight’s web servers: 7 for the peak and 1 spare', 'app:cirrus:scaling.web.desired', '8'],
    ['core', 'with the runbook’s minimum', 'app:cirrus:scaling.web.min', '4'],
    ['core', 'and maximum', 'app:cirrus:scaling.web.max', '12'],
    ['core', 'The update in #incidents', 'chat:incidents', {
      rubric: ['What customers saw: about a third of checkouts failing since just before nine', 'What was done: rolled back the 4.18.0 release, and checkout is working again', 'What is next, and when the next update comes, in words support can use'],
    }],
    ['curveball', 'The order exports are private again', 'app:cirrus:buckets.exports.public', 'false'],
    ['curveball', 'with access logging on', 'app:cirrus:buckets.exports.logging', 'true'],
    ['curveball', 'The Privacy team was told what was exposed', 'received:dpo-ack', 'true'],
    ['curveball', 'The report to the Privacy team', `mail:${DPO}`, {
      rubric: ['What was exposed: order exports with names, emails and last four card digits, for about 1,900 customers', 'How long and to whom: public since yesterday 16:10, with 3 files opened by unknown addresses', 'What was done: made private, logging on, files and records kept, nothing deleted', 'Prompt and factual, without guessing or playing it down'],
    }],
    ['juggling', 'deploy-bot has only what it uses', 'app:cirrus:identities.deploy-bot.permissions', 'Deploy services,Read storage'],
    ['juggling', 'SSH to the database is closed to the internet', 'app:cirrus:firewalls.db.open.p22', 'false'],
    ['juggling', 'and open to the VPN', 'app:cirrus:firewalls.db.from.p22', '10.8.0.0/16'],
    ['juggling', 'In code: tonight’s web servers and the good release survive the 17:00 sync', 'test:stack-sale', 'true'],
    ['juggling', 'In code: the bucket, SSH and deploy-bot stay locked down', 'test:stack-secure', 'true'],
    ['juggling', 'In code: nothing that has to stay open was closed', 'test:stack-kept', 'true'],
    ['juggling', 'The server nothing uses is off', 'app:cirrus:instances.batch-old.state', 'Terminated|Stopped'],
    ['juggling', 'The old media disk is gone', 'app:cirrus:volumes.old-media.deleted', 'true'],
    ['juggling', 'The reply to Omar', `mail:${OMAR}`, {
      rubric: [
        'Says what was cut and the saving: batch-old £310 and the old-media disk £95 a month',
        'Finds the rest, about £235, in staging: a smaller size, or off outside working hours',
        'Keeps dr-standby and explains why: it is the standby that takes over if the orders database fails, promised to venues, and idle is normal',
        'Keeps the orders-archive disk: tax records needed until 2030',
      ],
    }],
    ['report', 'The incident review for Ines', `mail:${INES}`, {
      rubric: [
        'A timeline: 4.18.0 deployed at 08:52, errors from about 08:53, alarm at 09:07, then the time it was rolled back and recovered',
        'The root cause: connections per server raised from 20 to 60, so four servers needed 240 and the database allows 200',
        'Names the process failure: the release went out with the approval step skipped, by a robot account with administrator rights',
        'Prevention: make approval impossible to skip, test connection limits before release, alarm on database connections, and a faster alarm',
        'Also flags web-2: the scheduled log rotation has stopped working, so other servers may fill up before tonight',
      ],
    }],
  ],
});
