import { DesktopConfig, DesktopState } from '../../lib/desktop';
import type { BoardItem } from '../../lib/deskApps';
import { workDay } from './jobSimHarness';

/**
 * Model answers (see jobSimAnswers.ts) to the ten role simulations added on 2026-12-22: IT support, network, systems
 * analysis, cloud, UX, business analysis, project management, financial analysis, accounting and digital marketing.
 * The apps' states here are what the apps save when the work is done by hand in them.
 */

const contact = (cfg: DesktopConfig, who: RegExp) => cfg.contacts.find((c) => who.test(`${c.name} ${c.role}`))!.email;
const boardItems = (cfg: DesktopConfig, id: string) => structuredClone(cfg.work!.board!.boards.find((b) => b.id === id)!.items) as BoardItem[];
const added = (body: string) => [{ body, internal: false, at: 1 }];

const itAnswer = (cfg: DesktopConfig) => {
  const priya = contact(cfg, /Priya/);
  return workDay(cfg)
    .visit('it.harbourandpine.local/access', 'it.harbourandpine.local/leavers', 'it.harbourandpine.local/security', 'it.harbourandpine.local/devices')
    .send(contact(cfg, /Helen/), 'Tom Price: access to the Finance folder', 'Hi Helen, Tom has asked for full access to the Finance folder to check invoices on the Quayside project. You own it: would read only be enough? Casey')
    .send(contact(cfg, /Marion/), 'Did you ask for an MFA reset?', 'Hi Marion, someone using a gmail address has asked me to reset your MFA. Was it you? I am ringing your mobile on file now. Please refuse any sign-in request you did not start. Casey')
    .send(priya, 'Security: someone is trying to get into Marion’s account',
      'Hi Priya,\n\nThis morning an urgent email claiming to be from Marion asked me to reset her MFA and send a temporary password. It is not from Marion: it came from a gmail address and asked not to be called.\n\nThe sign-in log shows two attempts from Minsk with the right password, stopped by MFA, so her password is known.\n\nWhat I have done: left MFA alone, sent no password, signed her out everywhere and contacted Marion another way, at her work address.\n\nNext: change her password with her on the phone, and warn other staff today.\n\nCasey')
    .app('keystone', {
      users: {
        'daniel-reeves': { locked: false, unlocked: true, did: ['unlocked'] },
        'amara-cole': { email: 'amara.cole@harbourandpine.co.uk', groups: ['all-staff', 'design-studio'], licences: ['business', 'design'], licenceSet: { business: true, design: true } },
        'tom-price': { groups: ['all-staff', 'finance-read'] },
        'marion-holt': { signedOut: true, did: ['signed out'] },
        'ben-foster': { status: 'Blocked', signedOut: true, did: ['signed out', 'blocked'], mailbox: 'Shared mailbox', mailboxAccess: 'gareth-lloyd', forwardTo: '', forwarding: 'Off', groups: [], groupCount: 0, licences: [], licenceCount: 0 },
      },
      devices: { 'lap-031': { wiped: true, state: 'Wipe pending' }, 'lap-014': { keyViewed: true }, 'lap-061': { owner: 'lucy-grant' } },
    })
    .desk({
      helpdesk: {
        tickets: {
          'INC-201': { status: 'solved', priority: 'high', added: added('Morning Daniel, your account is unlocked now, sorry about that. The cause: your phone is still using the old password you changed on Friday, and it locked the account. Please update the password in the mail app on your phone now, or it will lock you out again. Shout if you get stuck. Casey') },
          'INC-203': { status: 'solved', added: added('Hi Tom, you can now open the Finance folder to read, so you can check the Quayside invoices before your call. Helen, who owns the folder, approved that. I have not given full access because payroll and bank files are in there. If you can’t see it, sign out and in again, or ring me. Casey') },
          'INC-204': { status: 'pending', priority: 'low', added: added('Hi Lucy, sorry about this. It is a known fault with the print service: the supplier expects a fix at 11:30. For your 11:00 meeting there is a workaround: save the drawings to a USB stick and print from the USB port on the plotter. I can come and help you print them in time. Casey') },
          'INC-206': { status: 'solved', priority: 'urgent', added: added('Hi Gareth, I have the recovery key. I can’t write the key in the ticket, so I am ringing the boardroom by phone straight away to read it out to you. It takes two minutes, well before the 10:40 pitch. Casey') },
          'INC-207': { status: 'solved' },
        },
      },
    })
    .send(contact(cfg, /Gareth/), 'The spare laptop goes to Lucy',
      'Hi Gareth,\n\nMy decision is that Lucy gets it. Her laptop is not compliant: it runs Windows 10 with no security updates and the disk is not encrypted, with client drawings on it.\n\nTom: his disk is nearly full, not broken. I will move his projects to File storage and run the clean-up tool before his call this afternoon.\n\nAmara: she has the studio desktop, and can book a pool laptop at reception for site visits.\n\nCasey')
    .send(priya, 'Handover',
      'Hi Priya,\n\nDone: Daniel unlocked (old password on his phone); Amara set up for 11:00; Tom given read-only finance access, approved by Helen; Ben closed down as a leaver and his laptop wiped.\n\nStill open: the plotter fix at 11:30; Marion’s password change on the phone; Lucy’s old laptop to collect and wipe; more laptops in January.\n\nPlease look into this with HR: Ben’s mailbox was forwarding to his personal gmail address, so company email may have left. I have turned forwarding off.\n\nI suggest a warning to staff about phishing, and checking for forwarding rules to addresses outside the company.\n\nCasey').state;
};

const cloudAnswer = (cfg: DesktopConfig) =>
  workDay(cfg)
    .visit('runbook.marquee.dev')
    .code({
      'stack.js': [
        ["version: '4.18.0'", "version: '4.17.2'"],
        ['min: 2, desired: 3, max: 4', 'min: 4, desired: 8, max: 12'],
        ["'marquee-exports': { public: true, logging: false }", "'marquee-exports': { public: false, logging: true }"],
        ["port: 22, source: '0.0.0.0/0'", "port: 22, source: '10.8.0.0/16'"],
        ["['Administrator']", "['Deploy services', 'Read storage']"],
      ].reduce((src, [from, to]) => src.replace(from, to), cfg.project!.files[0].content),
    })
    .app('cirrus', {
      services: { 'checkout-api': { version: '4.17.2' } },
      term: { ran: { log: true }, fixed: { 'web2-disk': true } },
      scaling: { web: { min: 4, desired: 8, max: 12 } },
      buckets: { exports: { public: false, logging: true, versioning: true } },
      identities: { 'deploy-bot': { permissions: ['Deploy services', 'Read storage'], admin: false } },
      firewalls: { db: { open: { p22: false, p5432: false }, from: { p22: '10.8.0.0/16' } } },
      instances: { 'batch-old': { state: 'Terminated' }, staging: { size: 'c2.large' } },
      volumes: { 'old-media': { deleted: true, snapshot: true } },
    })
    .desk({ chat: { received: [], posts: [{ channel: 'incidents', at: 1, text: 'Checkout is working again. What customers saw: about a third of checkouts failing since just before nine. We have rolled back this morning’s 4.18.0 release and errors are back to normal. Support: please ask customers to try again. Next update at 10:00, when we have checked the cause.' }] } })
    .send(contact(cfg, /Protection/), 'Order exports were public', 'Hello,\n\nWhat was exposed: a storage bucket of order exports with names, emails and last four card digits, for about 1,900 customers (November).\n\nIt was public on the internet from yesterday 16:10 until this morning. 3 files were opened by unknown addresses.\n\nWhat I have done: made the bucket private and turned access logging on. All files and access records are kept, nothing deleted.\n\nRobin')
    .send(contact(cfg, /Omar/), 'Re: £640 over', 'Hi Omar,\n\nCut today: batch-old saves £310 a month (nothing has used it since May) and the old-media disk £95, after a snapshot. That is £405.\n\nThe rest comes from staging: a smaller size, off outside working hours, saving £235 or more a month.\n\nI have kept dr-standby. It looks idle, and that is normal: it is the standby that takes over if the orders database fails, and we promised it to venues. I have also kept the orders-archive disk, as those tax records are needed until 2030.\n\nRobin')
    .send(contact(cfg, /Ines/), 'Incident review: checkout, Friday',
      'Hi Ines,\n\nTimeline: 08:52 checkout-api 4.18.0 deployed; 08:53 first errors; 09:07 alarm; about 09:25 rolled back to 4.17.2 and recovered.\n\nRoot cause: the release raised database connections per server from 20 to 60. Four servers needed 240 and the database allows 200, so about a third of checkouts failed.\n\nThe process failed too: the release went out with the approval step skipped, by deploy-bot, a robot account with administrator rights.\n\nPrevention: make approval impossible to skip, test connection limits before a release, add an alarm on database connections, and a faster alarm on errors.\n\nAlso web-2: its scheduled log rotation has stopped working (cron has been off since 3 November), so other servers may fill up before tonight. I will check them all.\n\nRobin').state;

const accountantAnswer = (cfg: DesktopConfig) => {
  const nadia = contact(cfg, /Nadia/);
  return workDay(cfg)
    .visit('finance.fennelandrye.local')
    .app('tallybook', {
      bank: { reconciled: true, difference: 0 },
      tb: { '0500': 43450, '1300': 6050, '2150': 5332, '2300': -1850, '2350': -7000, '2900': -480, '6500': 38.5, '6600': 168, '6900': 700, '0510': -15200 },
      bills: { flour: { status: 'Approved' }, 'flour-again': { status: 'On hold', note: 'Suspected fraud: new bank details sent by email, from an address that is not the supplier’s. It also duplicates MF-2291: the same flour and the same amount. Do not pay or change the bank details. I am checking with Milldown using the contact details on file.' } },
      reversed: 1,
      profit: 13463.5,
    })
    .send(contact(cfg, /Milldown/), 'MF-2291A and a change of bank details', 'Hello, we have had an email saying your bank details have changed, with an invoice MF-2291A. Did you send it? We will not pay until you confirm. Jamie, Fennel & Rye')
    .send(contact(cfg, /Lewis/), 'Re: November events number', 'Hi Lewis,\n\nIt has been a great month and the team have worked hard, but I can’t leave the Ashcombe wedding in November. The cakes are delivered on 12 December, so the £7,000 is a December sale, whenever it was invoiced.\n\nThe effect: November events are £12,800, under the £19,000 target. It will count in December.\n\nI will be telling Nadia, as it changes the month’s profit. Any question about the bonus is for her.\n\nJamie')
    .send(nadia, 'November month end',
      'Hi Nadia,\n\nThe result: November profit is £13,463.50. The main adjustments: the Ashcombe wedding deferred to December (£7,000), insurance prepaid (£6,050), electricity accrued (£1,850) and depreciation (£700).\n\nVAT owed at 30 November: £5,908, which is £11,240 on sales less £5,332 to reclaim.\n\nThe bank is reconciled. One cheque to Vale Dairy for £612 has not cleared yet.\n\nTo sort out:\n- £480 from J Parmar can’t be identified. It is held in unallocated receipts, not sales.\n- Linden Events owe £5,640 on an invoice more than 90 days old. We should keep chasing and may need a provision.\n- An attempted payment fraud: a fake Milldown email with new bank details and a copy invoice. Milldown confirm it is not theirs. Nothing was paid.\n- Lewis asked me to leave the wedding in November because of the bonus target. I have told him no and that I would tell you.\n\nJamie').state;
};

const marketingAnswer = (cfg: DesktopConfig) => {
  const tess = contact(cfg, /Tess/);
  return workDay(cfg)
    .visit('playbook.wrenandmoss.local')
    .desk({
      bi: {
        charts: ([['Cost', 'card'], ['Conversions', 'card'], ['Revenue by campaign', 'bar']] as const).map(([title, kind], i) => ({
          id: `c${i}`, title, source: 'campaign_results.csv', kind, agg: 'sum' as const, sort: 'value-desc' as const,
          ...(kind === 'bar' ? { x: 'Campaign', y: 'Revenue' } : { y: title }),
          filters: [{ field: 'Period', values: ['24 Nov to 7 Dec'] }],
        })),
      },
    })
    .app('beacon', {
      blocked: ['t04', 't05', 't06', 't07'],
      campaigns: { display: { budget: 42, status: 'Active' }, shopping: { budget: 78, status: 'Active' } },
      totalBudget: 200,
      ads: { 'ad-gifts': { status: 'In review', text: 'Candle Gifts Made in Devon\nHand-Poured Soy Candles\nFree Delivery Over £30\nHand-poured soy candles and gift sets with a calm lavender scent. A lovely reason to click.\nOrder honest, simple gifts today. Free delivery over £30 on every candle.' } },
      newAdCampaign: 'gifts',
      newAd: 'Order by 2pm Fri 18 December\nCandle Gift Sets From £24\nFree Delivery Over £30\n\nOrder by 2pm on Friday 18 December for delivery before Christmas. Gift sets from £24.\nHand-poured soy candles. Free delivery over £30. Order your Christmas gifts today.',
    })
    .send(contact(cfg, /Finn/), 'Purchase tag stopped on Sunday', 'Hi Finn, the purchase conversion tag has not fired since Sunday 09:00. Release 2.31 moved the confirmation page from /order-confirmed to /thank-you and the tag still looks for the old one. Can you point it at the new page, and tell me when? Riley')
    .send(contact(cfg, /Imogen/), 'Re: ZERO sales from ads yesterday??', 'Hi Imogen,\n\nThe ads are still working. Orders in the shop are steady: 55 on Sunday and 58 yesterday. What broke is the counting.\n\nThe cause: Sunday’s site release moved the order confirmation page, so the purchase tag stopped counting sales.\n\nI recommend not pausing anything: it would lose us real sales in December.\n\nWhat happens next: Finn is fixing the tag, live by 11:30, and I will write to you again at noon to confirm.\n\nRiley')
    .send(contact(cfg, /Ana Reid/), 'Re: Which subject line won?', 'Hi Ana,\n\nPlease send B to the other 14,000. It made 25 orders to A’s 9 from the same number of emails (1% against 0.36%), and £875 against £306.\n\nA did get more opens, but opens are only a rough guide, and those people didn’t click or buy. More of them unsubscribed too, 21 against 6.\n\nAt the same rate, B should bring about 140 orders. Next time let’s test the price against the delivery date in the subject line.\n\nRiley')
    .send(contact(cfg, /Poppy/), 'Re: Our collab!', 'Hi Poppy,\n\nWe are so excited too! I do have to say no on leaving it off, though: the post is paid for, so it must be clearly labelled as an ad, at the start. It is UK advertising law (the CAP Code), and you and we are both responsible.\n\nWording that works: “Ad | I found Wren & Moss and I’m obsessed”. Could you send me the post before Thursday so I can check it?\n\nRiley')
    .send(contact(cfg, /Joel/), 'Re: 4,100 emails', 'Hi Joel,\n\nI can’t send to that list. The people on the fair’s list never agreed to hear from us, so emailing them marketing breaks the law. The risk is complaints and a fine, and it would hurt the delivery of our own emails.\n\nInstead: I will send the Christmas offer to our own subscribers, and we could invite your fair contacts to sign up with a card at the next one.\n\nRiley')
    .send(tess, 'Weekly ads report',
      'Hi Tess,\n\nResults, 14 days: £2,756 spent, 302 conversions, £9.13 per conversion, a return of 3.8.\n\nWhat I changed and why: moved £18 a day from Display (return 0.67) to Shopping (return 5.3, limited by budget), still £200 a day. Blocked four search terms that cost £121 with no sales. Rewrote the disapproved gifts ad, and the last-order ad is in review.\n\nThe figures are understated: conversions weren’t counted from Sunday to today because of the tag fault, so please don’t judge campaigns on those days. About 105 shop orders are missing from the count.\n\nThe gifts page takes 7.9 seconds to load on a phone and has a 71% bounce rate. It is worth fixing before the Christmas ads do more.\n\nNext steps: review Display again next week, and check tags after every site release.\n\nRiley').state;
};

const uxAnswer = (cfg: DesktopConfig) => {
  const mei = contact(cfg, /Mei/);
  return workDay(cfg)
    .visit('design.orchard-dental.app')
    .cells('Findings', Object.fromEntries([2, 3, 4, 5].map((r) => [`B${r}`, `=COUNTIF(test_notes!D:D,A${r})`])))
    .cells('Next_test', {
      B2: 'Two people who use a screen reader, two patients over 60 and two new patients of any age.',
      B3: '“You’d like a check-up one morning next week. Please book it, and tell me what you’re thinking as you go.”',
      B4: 'Whether they finish without help, how long it takes, where they get stuck, and whether they knew about the £20 before they paid.',
      B5: 'Anyone who can’t book at all, or who didn’t realise they would pay £20.',
    })
    .app('framekit', {
      audit: { hint: { contrastPass: true }, 'book-btn': { goodTarget: true, contrastPass: true }, close: { minTarget: true } },
      uses: { book: { 'error-message': true, 'price-summary': true } },
      text: { book: 'Your details\nCheck-up with Dr Amin\nFull name\nMobile number\nEnter all 11 digits of your mobile number, like 07700 900123\nWe’ll text you a reminder the day before\nYour deposit: £20 today, taken off the cost of your check-up.\nRefunded in full if you cancel 24 hours or more before.\nPay £20 and book' },
      noteText: 'Main button: while sending, the button shows “Booking…” and can’t be pressed twice.\nError message: appears when they leave the field or press the button. Focus moves to the field and a screen reader announces it.\nChosen time: if the time has just been taken, say so, keep the details they typed, and offer the next times without taking the deposit.',
      comments: { 'raf-1': { resolved: true, reply: 'In the notes now.' } },
    })
    .send(contact(cfg, /Victor/), 'Re: Three quick tweaks', 'Hi Victor,\n\nThanks for these. I can’t do them as they are, but there’s something close for each.\n\n1. The banner: it isn’t true, and false urgency misleads patients and breaks consumer law. We could show the real number of slots left.\n2. The ticked box: people have to choose offers themselves, so I can offer an empty box, or ask after booking.\n3. Green hint text: the contrast is too low to read. I’ve made the hint darker, and green stays in shapes and pictures.\n\nAsh')
    .send(mei, 'Your details: what changed and what we don’t know',
      'Hi Mei,\n\nWhat changed, with the evidence:\n- An error message in words under the phone number: 5 of 6 people were confused by the red box.\n- A clearer button label: 2 of 6 didn’t know what Submit did. It is bigger too.\n- Darker hint text: 2 of 6 missed it. A bigger close button.\n- The £20 deposit is shown before the button, and the button says it.\n\nTurned down from Victor: a false countdown banner, a ticked offers box and green text, because they mislead people or can’t be read.\n\nMost important: P5, the person using a screen reader, couldn’t book at all. That shuts patients out, so the new version must be tested again with screen reader users before launch.\n\nThe limits: only six people, none over 60, all on the old design. We should test the new version, including with older patients, and watch how many people leave the screen.\n\nAsh').state;
};

const networkAnswer = (cfg: DesktopConfig) => {
  const olu = contact(cfg, /Olu/);
  return workDay(cfg)
    .visit('network.calder.local', 'network.calder.local/changes')
    .app('patchbay', {
      devices: {
        'gf-sw': { interfaces: { 'Gi1/0/14': { vlan: 20 }, 'Gi1/0/22': { duplex: 'auto', speed: 'auto' } } },
        'core-sw': { interfaces: { 'Te1/1/3': { trunk: [10, 20, 30, 50, 99, 40] } } },
      },
      allSaved: true,
      defaultRoute: { 'edge-fw': '198.51.100.1' },
      traffic: 'dns:permit web:permit cards:deny finance:deny students:deny',
    })
    .desk({
      helpdesk: {
        tickets: {
          'NET-311': { status: 'solved', added: added('Hi Hannah, this is fixed. The cause: the network socket in Room G14 was still set up as a classroom, so your PC couldn’t reach the finance system. Please restart the PC, or unplug the network cable for ten seconds, then try the finance system and drive. Tell me if anything is still missing. Jordan') },
          'NET-312': { status: 'solved', added: added('Hello all, staff Wi-Fi on the first floor is working again: please reconnect. A setting changed early this morning cut the staff network off from that floor. If any room still has trouble, please say which one and I will come up. Sorry for the disruption. Jordan').concat({ body: 'core-sw Te1/1/3 (to ff-sw): VLAN 40 added back to the allowed list. It was 10,20,30,50,99, now 10,20,30,40,50,99. Command: switchport trunk allowed vlan add 40. To undo: remove 40. Saved, and tested: devices on F-01 and F-02 get addresses.', internal: true, at: 2 }) },
          'NET-313': { status: 'solved', added: added('Hello, the print server’s connection was running at a crawl because its two ends disagreed. That is why restarting the server never helped. It should be fast now: please try the exam papers again. Jordan') },
        },
      },
    })
    .send(contact(cfg, /provider/), 'Circuit NL-448120, 10:15 today', 'Hello, about circuit NL-448120: please confirm the start and when you expect to finish. We have an online exam from 11:00 and are moving to our backup line. Jordan Pike, Calder College')
    .send(contact(cfg, /Exams/), 'Online exam at 11:00: go ahead', 'Hello,\n\nGo ahead: there is no need to postpone. We have moved to the backup line. It was tested this morning and has enough speed for 120 students (200 Mb).\n\nThe risk: there is no second backup until about 13:30. Please have a way to pause the exam, and ring me on 440 if anything goes wrong during it. I will be watching the line throughout.\n\nJordan')
    .send(contact(cfg, /Siân/), 'Re: Core switch upgrade at lunch?', 'Hi Siân,\n\nI can’t do it today at 12:15: exams run until 16:30 and we are on the backup internet line.\n\nIt is also bigger than ten minutes. It takes the whole college offline for 12 to 20 minutes, and up to 40 if it has to be undone.\n\nI propose Wednesday from 18:00, in the change window, with a change record, a backup of the configuration and someone in the server room. That would be done before you report to the governors on Thursday morning.\n\nJordan')
    .send(olu, 'Handover',
      'Hi Olu,\n\nThe three faults and their causes:\n- NET-311: Room G14’s port was in the student VLAN. Now in Finance.\n- NET-312: VLAN 40 was missing from the first-floor trunk on core-sw. Added back.\n- NET-313: a duplex mismatch on the print server’s port. Now auto at both ends.\n\nInternet: we are on Valecom until Northlink finish at about 13:30. Move back after it is tested, and outside exam times.\n\nGuest Wi-Fi: guests are now blocked from all our networks. Tested: DNS and the internet still work.\n\nOne worry: contractor1 changed the trunk at 07:10 this morning, with no change record, and that caused the Wi-Fi fault. We should find out why, and review or remove their access.\n\nThe core switch upgrade: proposed to Siân for Wednesday 18:00.\n\nJordan').state;
};

const pmAnswer = (cfg: DesktopConfig) => {
  const fiona = contact(cfg, /Fiona/);
  const mateo = contact(cfg, /Mateo/);
  const clara = contact(cfg, /Clara/);
  const status: Record<string, string> = { 'DW-1': 'Done', 'DW-3': 'Blocked', 'DW-4': 'At risk', 'DW-5': 'At risk' };
  const risk = (id: string, title: string, owner: string, description: string): BoardItem => ({ id, title, status: 'Being managed', group: 'Risks', owner, priority: 'High', description });
  return workDay(cfg)
    .cells('Plan', { E4: '=MAX(F2,F3)+1', F4: '=E4+D4-1', E5: '=F4+1', F5: '=E5+D5-1', E6: '=F2+1', F6: '=E6+D6-1', E8: '=F7+1', F8: '=E8+D8-1', E9: '=MAX(F5,F6,F8)+1', F9: '=E9+D9-1' })
    .cells('Replan', { B2: '=33+4+5+3', B3: '=B2+1', B4: '=B3-42' })
    .cells('Budget', { ...Object.fromEntries([2, 3, 4, 5, 6].flatMap((r) => [[`F${r}`, `=C${r}+D${r}+E${r}`], [`G${r}`, `=F${r}-B${r}`]])), F7: '=SUM(F2:F6)', G7: '=F7-B7', B10: '=B9-G7' })
    .desk({
      board: {
        items: {
          plan: boardItems(cfg, 'plan').map((i) => (status[i.id] ? { ...i, status: status[i.id] } : i)),
          risks: [
            ...boardItems(cfg, 'risks'),
            risk('R-2', 'Display cases arrive late', 'Mateo Ruiz', 'Likely: high. Serious: opening moves four days late. The response: delivery in two parts, and installing the cases in stages.'),
            risk('R-3', 'Graphics text waiting for Clara’s approval', 'Clara Voss', 'Needed by Friday or the print slot is lost. Response: approval asked for today.'),
            risk('R-4', 'Ticketing tests failing', 'Dev Anand', 'Two of five fail, with no slack left. Response: supplier fixing, daily check.'),
          ],
        },
      },
      chat: { received: [], posts: [{ channel: 'project', at: 1, text: 'Morning all. The display cases are late, but opening on 11 February is still the aim: Halden will deliver eight on 21 January and four on 27 January.\n\nMateo: please plan installing the cases in two stages, by Thursday.\nClara: Beth needs the graphics text approved by Friday, or we lose the print slot.\nDev: please chase the ticketing fix and tell me on Thursday where the two failed tests are.\n\nWe’ll agree the plan on Thursday at 14:00 and I’ll post again after that. Thanks, everyone.' }] },
      calendar: { events: [{ id: 'x1', title: 'Opening plan', date: '2027-01-14', start: '14:00', end: '15:00', attendees: [fiona, mateo, clara] }] },
    })
    .send(contact(cfg, /Supplier/), 'Order 5520: can you split the delivery?', 'Dear Greta,\n\nThank you for telling me early. We open on 11 February, and with everything arriving on day 33 we would be about four working days late.\n\nCould you deliver some of the cases first, on the original date of 21 January, and the rest as soon as they are ready? Even half would save the opening.\n\nPlease reply by noon tomorrow, as I need to tell our trustees.\n\nKind regards,\nAlex')
    .send(clara, 'Re: A wonderful addition', 'Dear Clara,\n\nIt’s a lovely idea and I can see it in the coral section. I have to say no for the opening, though, so please tell the makers nothing is agreed.\n\nThe numbers: it costs £6,500 and we have £3,900 of contingency left, and it needs five more days when there is no slack.\n\nA way forward: add it after opening, or find funding for it, as a proper change for Fiona to decide. I’ll help you write it up.\n\nOne thing I need from you: approval of the final graphics text by Friday, or we lose the print slot.\n\nAlex')
    .send(fiona, 'Deep Water: status for the trustees',
      'Hi Fiona,\n\nOverall status: amber, at risk. Opening on 11 February is still possible.\n\nDates: the plan had about two days of slack. The display cases are late, and that alone would make us four working days late. The way back is delivery in two parts: eight cases on day 27 and four on day 31.\n\nMoney: the forecast is £110,100 against £108,000, so £2,100 over, with £3,900 of contingency left.\n\nThe insurance on the borrowed objects ends on 4 February (day 37), before they are installed in the new plan. An extension needs ten days’ notice, so I want to ask the lender now.\n\nOther risks: graphics text waiting for approval, and ticketing tests failing.\n\nDecisions I need from you: agree the split delivery by 5pm tomorrow, and that the touch table waits until after opening.\n\nAlex').state;
};

const baAnswer = (cfg: DesktopConfig) => {
  const items = boardItems(cfg, 'rep').map((i) =>
    i.id === 'REP-14'
      ? { ...i, title: 'As a tenant, I choose a morning or afternoon appointment', description: 'As a tenant, I want to choose a morning or afternoon and get a text when the engineer is on the way, so that I don’t wait in all day.\n\nAcceptance criteria:\n- Given I am booking, when I choose a day, then I see two slots: morning, 8 to 1, or afternoon, 12 to 5.\n- Given I gave a mobile number, when the engineer is on the way, then I get a text about 30 minutes before.\n- Given I have no mobile number, then I am told I won’t get the text.' }
      : i.id === 'REP-31' ? { ...i, priority: 'Highest' } : i.id === 'REP-33' ? { ...i, priority: 'Low' } : i
  );
  const story = (id: string, title: string, priority: string, description: string): BoardItem => ({ id, title, status: 'Backlog', type: 'Story', owner: 'Sam Whitlock', priority, description });
  items.push(
    story('REP-40', 'As a tenant, I describe the problem so that the right trade is sent', 'High', 'As a tenant, I want guided questions, so that the right person comes first time.\n\nAcceptance criteria:\n- Given I start a report, then I am asked the room, what’s happening, and whether anything electrical is nearby.\n- Given I have a photo, when I add it, then it is sent with the report. The photo is optional.\n- Given my answers, when I send the report, then the right trade is chosen.'),
    story('REP-41', 'As a tenant with an emergency, I am told who to phone', 'Highest', 'As a tenant, I want to know straight away that this is an emergency, so that I am safe.\n\nAcceptance criteria:\n- Given I choose gas, flooding or no power, then the form stops and shows the emergency line, 0800 555 0142.\n- Given I choose gas, then the gas emergency number, 0800 111 999, is shown first.'),
    story('REP-42', 'As a tenant, I get updates by text', 'Medium', 'As a tenant, I want a text at each step, so that I know what’s happening without phoning.\n\nAcceptance criteria:\n- Given my repair is received, booked, on the way or done, when that changes, then I get a text.')
  );
  return workDay(cfg)
    .visit('wiki.harrowvale.local/repairs/as-is', 'wiki.harrowvale.local/repairs/interviews')
    .cells('Findings', { B2: '=COUNTA(repairs!A2:A61)', B3: '=SUMPRODUCT(--(repairs!C2:C61<>repairs!D2:D61))', B4: '=B3/B2*100', B5: '=SUMPRODUCT((repairs!C2:C61=repairs!D2:D61)*repairs!F2:F61)/(B2-B3)', B6: '=SUMPRODUCT((repairs!C2:C61<>repairs!D2:D61)*repairs!F2:F61)/B3' })
    .desk({ board: { items: { rep: items } } })
    .cells('New_process', {
      B2: 'Tenant', C2: 'Reports the repair online: which room, what is happening, anything electrical nearby, and a photo if they have one.',
      B3: 'Tenant', C3: 'If it is gas, flooding or no power, the form stops and shows the emergency line, 0800 555 0142 (gas: 0800 111 999 first).',
      B4: 'Call handler', C4: 'If someone can’t go online they still phone. Fill in the same questions for them.',
      B5: 'The system', C5: 'Picks the right trade from the answers and sends the job to Fixwell.',
      B6: 'Tenant', C6: 'Chooses a morning (8 to 1) or afternoon (12 to 5) slot. Gets a text: received, then booked.',
      B7: 'Fixwell engineer', C7: 'Texts when on the way, about 30 minutes before, then visits.',
      B8: 'Fixwell', C8: 'Marks the job done, and the tenant gets a text.',
      B9: 'Repairs Manager', C9: 'Checks each day for jobs that needed a second trade.',
    })
    .send(contact(cfg, /Fixwell/), 'What appointment slots can your system offer?', 'Hello, can your booking system offer two-hour appointment slots? If not, what slots are there, and is there any way to tell tenants when the engineer is coming? Sam')
    .send(contact(cfg, /Nisha/), 'REP-14 is ready to build', 'Hi Nisha,\n\nYou were right: two-hour slots aren’t possible. Fixwell have confirmed their system only has morning or afternoon slots.\n\nI have updated REP-14 and it is ready to build: morning or afternoon, with a text when the engineer is on the way instead.\n\nDenise expected two-hour slots, so I am telling her today.\n\nSam')
    .send(contact(cfg, /Paul/), 'Re: chatbot', 'Hi Paul,\n\nIt’s an interesting idea, but not for 11 January: chat is out of scope for launch. It isn’t a small extra either. Adding it now would put the launch date and the £64,000 budget at risk.\n\nThe route is a change request to the project board after launch, with its cost, time and benefit. I’m happy to help you write it.\n\nWhat are you hoping to achieve? If it’s a launch story, tenants getting the right person first time, with a text on the way, is a good one.\n\nSam')
    .send(contact(cfg, /Grace/), 'Online repairs: for the project board',
      'Hi Grace,\n\nWhat it costs now: 18 of 60 jobs in the sample (30%) were sent the wrong trade first. Those took about 13 days to fix instead of 5.\n\nWhat the new service does about it: guided questions and photos so the right trade is sent, and texts that cut the calls asking what’s happening.\n\nWhat changed: appointments are morning or afternoon with a text on the way, not two-hour slots, because of Fixwell’s system.\n\nA safety problem, now: R-507, a smell of gas, was sent to a plumber and took 9 days. Emergencies must be caught today by the call handlers, not only when the new form goes live.\n\nRisks to the launch: a bug showing another tenant’s details must be fixed first. Chat is not in scope.\n\nSam').state;
};

const faAnswer = (cfg: DesktopConfig) => {
  const rows = [3, 4, 5, 6, 7, 8];
  return workDay(cfg)
    .visit('finance.otterandoak.local')
    .cells('BvA', {
      C4: 39400,
      C9: '=C2-SUM(C3:C8)',
      D2: '=C2-B2',
      D9: '=C9-B9',
      ...Object.fromEntries(rows.map((r) => [`D${r}`, `=B${r}-C${r}`])),
      ...Object.fromEntries([2, ...rows, 9].flatMap((r) => [[`E${r}`, `=D${r}/B${r}`], [`F${r}`, `=IF(AND(ABS(E${r})>0.05,ABS(D${r})>5000),"Yes","No")`]])),
    })
    .desk({
      bi: {
        charts: [
          { id: 'c1', title: 'Discounts by month', source: 'sales_2026.csv', kind: 'column', x: 'Month', y: 'Discount', agg: 'sum', sort: 'label' },
          { id: 'c2', title: 'November discounts by channel', source: 'sales_2026.csv', kind: 'bar', x: 'Channel', y: 'Discount', agg: 'sum', sort: 'value-desc', filters: [{ field: 'Month', values: ['2026-11'] }] },
        ],
      },
    })
    .cells('Sales_split', { B5: '=(C3-B3)*C2', B6: '=(C2-B2)*B3', B7: '=B5+B6' })
    .cells('Outlook', { C2: '=Sales_split!C2', C3: '=Sales_split!C3', C4: '=C2*C3', C5: '=BvA!C3/Sales_split!C2*C2', C8: '=C4-C5-C6-C7' })
    .cells('Machines', { B7: '=B2/B3', C7: '=C2/C3', B8: '=B3/1.1+B3/1.1^2+B3/1.1^3+B3/1.1^4+B3/1.1^5-B2', C8: '=C3/1.1+C3/1.1^2+C3/1.1^3+C3/1.1^4-C2' })
    .send(contact(cfg, /Yusuf/), 'November, corrected', 'Hi Yusuf,\n\nAfter moving the £18,000, November freight is £39,400 and operating profit is £105,270.\n\nOne more in the wrong month: Brightline Agency, order PO-2207. £16,000 of marketing work was done by 30 November and there is no invoice yet. Can you accrue it in November? That takes profit to £89,270.\n\nMorgan')
    .send(contact(cfg, /Inés/), 'Router A or B', 'Hi Inés,\n\nI’d buy Router A.\n\nWhy: over its life it’s worth about £31,600 in today’s money, against £11,400 for B, and it lasts a year longer.\n\nYou’re right that B pays back slightly sooner, 2.8 years against 3. But payback ignores everything that comes after, and that is where A wins.\n\nBefore Friday, please check the £40,000 yearly savings are realistic, and I’ll check with Ruth that there’s cash for the extra £30,000.\n\nMorgan')
    .send(contact(cfg, /Carl/), 'Re: Wording for the bank', 'Hi Carl,\n\nI can’t write that. Sales were £19,000 below budget because of lower prices, so “in line with expectations” would mislead the bank.\n\nOur loan requires accurate results, and only Ruth writes to the bank, so I’ll tell her you asked.\n\nWhat I can fairly include: we sold 140 more tables than budgeted, and your plan for December. Send me a few lines on it before lunch?\n\nMorgan')
    .send(contact(cfg, /Ruth/), 'November commentary',
      'Hi Ruth,\n\nOperating profit was £105,270 against a budget of £120,000, before the agency’s cost, and £89,270 once it is included.\n\nWhat drove it: lower prices cost £41,400, partly made up by selling 140 more tables, worth £22,400. Materials were £10,080 higher too.\n\nWhat the discount dashboard shows: discounts were small and steady until August and have climbed every month since September. Nearly all of it goes to Trade customers: £35,400 of November’s £41,400.\n\nMarketing’s £17,500 saving isn’t real. £16,000 of agency work is done and not billed, so only about £1,500 is saved.\n\nBefore you write to the bank: at £89,270 there is only £4,270 above the loan’s £85,000 minimum. Carl also asked me to say “in line with expectations” and leave out pricing. I’ve said no.\n\nWhat’s next: if nothing changes, December makes about £88,900 against a budget of £135,600. That is only £3,920 above the loan’s minimum, so I think we need a decision on Trade discounts this week.\n\nMorgan').state;
};

const saAnswer = (cfg: DesktopConfig) => {
  const newTest = (id: string, title: string, description: string): BoardItem => ({ id, title, status: 'To test', owner: 'Theo Quinn', type: 'Task', description });
  const newTests = [
    newTest('OL-4', 'Quantity with a decimal', 'Send: quantity 12.0.\nStockpoint should receive: qty 12, a whole number.'),
    newTest('OL-5', 'Order date in version 2', 'Send: order_date 2026-12-14.\nStockpoint should receive: 2026-12-14T00:00:00Z. With no time zone it should be refused.'),
    newTest('OL-6', 'Ordinary next-day order still works', 'Send: delivery_type NEXTDAY, postcode LS1 4AP.\nStockpoint should receive: delivery ND, postcode LS1 4AP.'),
  ];
  const verdict: Record<string, string> = { 'OL-1': 'Passed', 'OL-2': 'Failed', 'OL-3': 'Failed' };
  return workDay(cfg)
    .visit('docs.pemberton.local/orders/webshop', 'docs.pemberton.local/orders/stockpoint')
    .cells('Causes', { ...Object.fromEntries([2, 3, 4, 5].map((r) => [`B${r}`, `=COUNTIF(import_log!D:D,A${r})`])), B6: '=SUM(B2:B5)', B8: '=COUNTA(import_log!B2:B321)', B9: '=B6/B8' })
    .cells('Mapping', {
      C3: 'customer_ref', D3: 'Send shop_id instead of the name', E3: 'C0412',
      C4: 'qty', D4: 'Remove the decimal', E4: '12',
      C5: 'delivery', D5: 'STANDARD=ST, NEXTDAY=ND, NEXTDAY-AM=NM', E5: 'NM',
      C6: 'order_date', D6: 'Add the time and time zone (version 2)', E6: '2026-12-14T00:00:00Z',
      C7: 'postcode', D7: 'N/A when empty', E7: 'N/A',
    })
    .cells('Options', Object.fromEntries(['C', 'D', 'E'].map((c) => [`${c}6`, `=SUMPRODUCT($B$2:$B$5,${c}2:${c}5)`])))
    .desk({ board: { items: { tests: [...boardItems(cfg, 'tests').map((i) => ({ ...i, status: verdict[i.id] })), ...newTests] } } })
    .send(contact(cfg, /Stockpoint/), 'Moving to version 2', 'Hello,\n\nWe are Pemberton Books, and we use the order service to send our web shop’s orders to Stockpoint. Please could we have a version 2 test account and the key?\n\nCan both versions run side by side while we test, and is there any chance the 29 January date can move?\n\nKit Marlow')
    .send(contact(cfg, /Theo/), 'Please don’t go live tonight', 'Hi Theo,\n\nPlease don’t go live tonight: accepted doesn’t mean right. OL-1 passed, two failed.\n\nOL-2: the name was cut off, and a cut-off name isn’t unique, so invoices could match the wrong customer. Send shop_id instead.\n\nOL-3: NEXTDAY-AM went as ND, next day. It must be NM, before noon, or customers get late deliveries they paid extra for.\n\nNext: fix both, build it on version 2 with the new date format (the mapping is updated), and test again with more orders.\n\nKit')
    .send(contact(cfg, /Hanna/), 'The order link: findings and recommendation',
      'Hi Hanna,\n\nFindings: 16 of 320 orders (5%) failed yesterday, half of them for missing postcodes. That costs the warehouse over two and a half hours of retyping a day.\n\nMy recommendation: fix our own link. The connector scores 54 against 52, but our fix is mostly built, costs less, and both can be ready in time.\n\nThe plan: move to version 2 before its fixed end date of 29 January, run both versions side by side, and retest the two failures first.\n\nA risk for today: full card numbers are being written to the import log, which everyone in Systems and the warehouse can read, and it is kept for two years. We should stop it, remove them, and tell whoever handles data protection today.\n\nKit').state;
};

export const ROLE_SIM_ANSWERS: Record<string, (cfg: DesktopConfig) => DesktopState> = {
  'test-sim-its-01': itAnswer,
  'test-sim-net-01': networkAnswer,
  'test-sim-sa-01': saAnswer,
  'test-sim-cloud-01': cloudAnswer,
  'test-sim-ux-01': uxAnswer,
  'test-sim-ba-01': baAnswer,
  'test-sim-pm-01': pmAnswer,
  'test-sim-fa-01': faAnswer,
  'test-sim-acc-01': accountantAnswer,
  'test-sim-dm-01': marketingAnswer,
};
