# Corprax to-do list

Kept up to date as work is asked for and finished. Newest items at the bottom of each section.

> Paywalls are on again (`PAYWALLS_OFF = false` in server/plans.ts since 2026-12-14).

## Data analyst simulations hyper realistic (asked 2026-12-31, built)
- [x] Briefs are numbered steps: bold titles, bullets, and "Where:" chips that open the app (src/lib/brief.ts, src/components/BriefText.tsx); every simulation's brief is shown this way, and AI-built ones are written this way
- [x] Spreadsheet: format list holds types only, Date format is its own tool; live PivotTables, nine chart kinds, multi-level sort, text to columns, data validation, Goal Seek, paste special, notes, named ranges, hide rows and columns, freeze first column, duplicate and move sheets; only the rows in view are drawn
- [x] BI: report canvas with Filters, Visualizations and Data panes, 15 visuals, legends, measures (small DAX), relationships, date grouping, slicers, cross-filtering, target and average lines
- [x] The Data Analyst day has daily sales (728 rows), a database, a bigger till export with products, a data guide and everyday emails; Hannah now asks whether Brighton lost customers or spend
- [ ] Approve test-da-sim-ai (AI Data Analyst job simulation) in Admin > Approvals: its live agents haven't been tried, and approving it makes 11 Data Analysis tests against the cap of 10
- [ ] Give the other simulations' briefs titles of their own (they're split into steps, with no titles yet)
- [ ] Time the new Data Analyst day with a real person (40 minutes)

## AI only in AI simulations, a real Open window (asked 2026-12-31, built)
- [x] The AI assistant and agents are only on AI tests and AI job simulations (the AI Engineer's); the 17 ordinary library simulations have none, whatever a job's AI setting. The Data Analyst day's AI version is its own simulation (DA_JOB_SIM_AI), waiting for approval
- [x] New AI-built simulations have no AI unless the job is about AI or the company turns on "Test working with AI"
- [x] Attaching and importing (Mail, Chat, AI, agents, Spreadsheet, Database, BI, Board, CRM, and any built app's own file input) opens one Open window (src/components/desk/explorer.tsx); Files has Home, folders, dates, file icons, copy and paste, right-click and Properties
- [ ] Companies' own simulations built before this keep the AI they were built with

## Spreadsheet basics, password checks, agents in AI tests (asked 2026-12-31)
- [x] Every number and date format, decimals left and right, Format cells (Ctrl+1), find and replace one at a time, by selection or whole workbook; fills and pastes carry formats; dates sort as dates
- [x] Replace next. (Date orders were in the ribbon's list for a day; since 2026-12-31 the list is format types only and Date format is its own tool)
- [x] The AI assistant is on every AI test's desktop (on ordinary job simulations too until later that day) (src/data/modules/aiAgentTasks.ts withAssistant, aiAtWork.ts, daDashboards.ts); it takes any file on the desktop, never one from the candidate's own computer
- [ ] Still missing from Excel's Home tab: borders, font and size, wrap text, merge cells, format painter, paste special, hiding rows and columns; dragging a date fills copies, not the next days
- [x] Sign-up, affiliates and Settings tick off each password requirement as it's met
- [ ] Reset-password page is Firebase's own: set the same password rules in the Firebase console
- [ ] A live AI agent task written for 15 AI tests (AI Engineer, AI Consultant, AI code review; src/data/modules/aiAgentTasks.ts), switched off (AGENT_TASKS_OPEN) because the Anthropic account is out of credit: top up, try all 15 live, then switch on
- [ ] The AI Engineer job simulation has no agent yet (its 40 minutes would need re-timing)

## Candidates arriving from job forums (asked 2026-12-30, built)
- [x] Links that open one job's tests (/tests/?role=data-analyst), one simulation or test (its own page), a category (?category=databases, ?category=job-simulations) or a search (?q=excel); made in Admin > Links to post
- [x] Tests page signed out: one line, a big search across everything, categories beside it; picking a category clears the search
- [x] The first test needs no account, a job simulation (without its AI) or a company's own link included; tests about live AI and any test after a finished one do. No sign-in buttons on How it works; a job page has Start instead. The result and answers wait 24 hours, then the feedback shows after sign-up with the job's simulation as the next step
- [x] On a phone: copy the link, or email it to yourself from your own mail app
- [ ] Once signed up, the feedback pop-up shows once; there's no page to read it again

## Candidate Home and Profile designed like LinkedIn (asked 2026-12-30, built; other pages put back the same day)
- [x] Grey page, flat white cards 8px apart, regular/semibold text only, pill buttons, one 1128px page width, in Corprax's violet. All in `.cand` at the end of src/index.css, switched on in App.tsx (candLook) for Home and Profile only; every other page and the top bar keep their own look

## Test done before signing up stays done (asked 2026-12-30, built)
- [x] Closing sign-up leaves a "Test done" card on the test or job page (a bar elsewhere), never the start again; a reload keeps it. Sign-up closes only with X or Escape and keeps what was typed (not the password)
- [x] Dragging out of any pop-up while highlighting no longer closes it (src/lib/backdropPress.ts)

## Desktop apps work like the real ones (asked 2026-12-30, built)
- [x] Every app gone through control by control: menus, search, filters, sorting, views and editing work; nothing decorative left. Deskly's Customers, Reporting and Macros pages work too
- [x] Deleting a sheet or resetting the database asks inside the desktop (the browser's own pop-up dropped full screen)
- [x] Admin > Test lab opens Automations, the API console and AI Tools as well
- [ ] Try the AI parts (AI assistant, agents, live colleagues) with real AI once the credit is topped up

## Example people, link pages (asked 2026-12-30, built)
- [x] Leaderboards show real people and open places only; tests nobody has taken are listed under Be the first to rank. The 5 sample candidates show in Candidates only (switch in Admin > Library)
- [x] Steps card always at the top of a link's page, with "No account needed" in small grey; the tests page opens on the search bar alone

## Nothing leaves the test, places kept on refresh (asked 2026-12-30, built)
- [x] No real downloads or uploads in a test: exports and app downloads go to the desktop's Files; Ctrl+S, P and O don't open the browser's windows
- [x] Refreshing keeps candidates who are on a company's team on their candidate page (the side is kept per tab), and the Corprax team on the view they're in
- [x] Profile: role banner, CV fill beside the pencil, strength under Details

## Loading, places kept, sign-ups (asked 2026-12-30, built)
- [x] Loading screen going on and on, mostly on phones: Google's sign-in helper no longer holds it up, a dead connection is reopened, the feed isn't waited for, and the first screen offers Reload
- [x] Refreshing a Hire page stays on it; back on a test's opening pages goes to the screen before
- [x] Admin > Sign-ups lists every candidate and company account
- [ ] The app's main file is about 2 MB to download (6.5 MB unpacked): split it so phones open faster

## Candidates told when their stage changes (asked 2026-12-30, built)
- [x] Every move sends an in-app notification; the job page shows the stage (src/lib/applicationStage.ts). Ratings, notes and archive reasons stay private
- [x] A move up is congratulated in the notification, on the job page and at the top of the job board (two weeks); completed stages are green
- [x] Your jobs pop-up: bigger, a progress summary of every application (opens to each job), each job one line that opens to its stages and tests
- [ ] Emails for stage changes: no email sending set up; notifications are inside Corprax only
- [ ] Moves made before 2026-12-30 aren't shown to candidates until the next move

## Spreadsheet functions, files for the AI, no giveaways (asked 2026-12-30, built)
- [x] About 480 Excel functions, counting across sheets; any file attachable to the AI assistant, agents and AI-assisted tasks; the ordinary AI chat doesn't know the question
- [x] AI workspace app that sees every file: Admin > Test lab only (`AI_WORKSPACE_OPEN = false`)
- [x] Jobs with a library test done earlier: the page says the test is done, Apply stays, applying shows it to the company
- [x] Every library question and job simulation read for answers given away later, and fixed; the rule is in the AI writers and the simulation checker; noGiveaways.test.ts guards the library
- [ ] Try live once the Anthropic credit is topped up: attached files, the ordinary chat refusing "answer question 1", the AI workspace, and a new AI-built test for giveaways
- [ ] Switching & Access Rules: the second task's switch settings show the first task's repair to someone who compares the two; small, left as it is

## Work saved, sent and marked wherever it's done (asked 2026-12-30, built)
- [x] Every app window has Save (to Files) and Email (attached to the reply); BI has Save report / Email report, Docs and Spreadsheet an Email button
- [x] Spreadsheet work on the candidate's own sheet, or in another layout, is found and marked (src/lib/workElsewhere.ts); BI visuals count under any title and from workbook or database data
- [ ] Top up the Anthropic credit (empty again on 2026-12-30), then try the AI step live: the same answer with its rows and columns moved round
- [ ] Not covered: a chart made in the Spreadsheet when the task asks for BI, or a task answered only inside an email
- [ ] Attach files to help desk tickets, CRM records and board items (Mail and Chat can today)

## Realistic analyst tests, desktop and apps (asked 2026-12-27, built)
- [x] Data Analyst library tests: 70 to 330 rows a task, colleagues' emails in the inbox, realistic mess; model answers checked in daModules.test.ts
- [x] Desktop, Mail, Browser, Spreadsheet, Database, Lumen BI, Vizly and the library apps made to look and work like the real thing
- [x] Dashboards & Reporting: build a dashboard in BI, then explain it to a managing director by email (was two spreadsheet tasks)
- [x] Importing and Cleaning joined into one test (test-da-prep), to make room for AI for Data Analysis (test-da-ai): the SQL and dashboard work again with AI agents in it
- [ ] AI for Data Analysis: top up the Anthropic credit (empty on 2026-12-27), try both agent tasks live, then approve it in Admin > Approvals (hidden from everyone else until then) and suggest it for job ads that mention AI tools (jobAdClassifier.ts)
- [ ] Analyst duties no test covers well yet: gathering requirements from a vague request, documenting a report, looking after and fixing an existing dashboard
- [ ] Time a few real people on the bigger data: are 20 minutes still right?
- [ ] Do the same (emails, bigger data) for the other roles' skills tests

## Library up to date for every target role (asked 2026-12-27, built)
- [x] Data Analyst job simulation and Excel test cover the whole job, each task labelled with its skill: cleaning, analysis, dashboard or chart, forecasting, stating findings (2026-12-29)
- [ ] Try the AI test builder's "Outcome only" tasks with real AI (server/taskClarity.ts)
- [x] BI dashboards in the Data Analyst, Financial Analyst and Digital Marketer job simulations
- [x] All 18 job simulations checked against each job's official duties (O*NET) and the missing ones added: code review, accessible markup, checking a fix, comparing AI models, choosing a churn model, infrastructure as code, VAT and depreciation, a profit forecast, a new process, a test plan, an email test and more; order, repair and security logs at a real size (2026-12-30). The Data Analyst one then got its two missing duties (asking what a report is for, documenting the dashboard) and a 120-order till export
- [ ] Time a real person on each changed job simulation: 40 minutes is an estimate, and the Juggling part grew most
- [x] A skills test each for IT Support, Network, Systems Analyst, Cloud, UX/UI, Business Analyst, Project Manager, Financial Analyst, Accountant and Digital Marketer (src/data/modules/roleSkills*.ts), done in the role's own app; every app worked by hand-written clicks in a browser
- [x] Library apps: dialogs' Save buttons and the command line's Enter did nothing inside the test (the frame's sandbox stopped them); fixed in appSimulation.ts
- [ ] Someone tries the 10 new tests, then approves them in Admin > Approvals (hidden from everyone else until then)
- [ ] Results of job sims taken before 2026-12-27 in the library apps may be too low, because of the Save fault: look at them before relying on them
- [ ] A second and third skills test for each of those 10 roles
- [ ] Older-style tests, no sections: Backend, Full Stack, Platform & DevOps, Data Engineer, Consultant, Sales, Healthcare, AI Consultant
- [ ] No library tests: Nurse, Dental Nurse, Care Worker, trades except Electrician, hospitality, retail

## 3D hands-on simulations (asked 2026-12-24, first one built)
- [x] Fuse board: isolate, wire in a garage socket, test it (src/components/sim3d, rules and marking in src/lib/fuseBoard.ts). Corprax team only until approved in Admin > Approvals
- [ ] A qualified electrician checks the job pack's figures, the steps and the marking against the current BS 7671, before it's approved
- [ ] Companies see the finished board in 3D in the results (now: the checks and the saved state)
- [ ] Later: bending and cutting conduit, more faults, other trades

## Connectors (MCP) for Claude, ChatGPT and Google Gemini (asked 2026-12-11, NEXT, not started)
User asked: "need to create mcp for claude and chatgpt and google". Plan already in docs/ai-agents.md (remote MCP at /mcp as a Vercel API route, Connect your AI page, registries, directories).
Two decisions to get from the user first (they wanted to clarify before answering):
1. What the AI can do: Hire read (find tests, jobs, applicants, scores; recommended first), Hire act (send test, create job, build test/sim with AI credit), Work Company Map (read/add departments, people, apps, automations, agents; Work closed to non-admins).
2. How to connect: Corprax sign-in via OAuth (recommended; needed for Claude/ChatGPT directories; bigger build on Firebase Auth) or a personal key in the connector URL (quicker, less safe, no directories).
Then: build the MCP route, the Connect your AI page in company settings with setup steps for Claude, ChatGPT and Gemini, then test from each.

## Job workflows + agent analysis (asked 2026-12-14, built)

- [x] Company Map: Team view, person/department filters, green agent links, big + menu, department editor, Give a task (board or agent)
- [x] Company Map open to every company (WORK_MAP_OPEN); Agents/Automations stay coming soon unless Work beta
- [x] Job workflows (Work): every job sim → workflow on the map (role, apps, one step per task, inferred) → Agent analysis → Create per agent (pre-written, opens in AI Agents to approve) with Connected / Connect per app
- [x] Job sims only add to the Company Map; with no map yet, the first job drafts the whole company's (AI) with the job in it
- [x] + menu: Add with AI (Members / Workflow / Department / Apps starters)
- [x] Hire job sim page: Fork for a change (copy, opens AI chat) and Agent analysis (opens it in Work)
- [ ] Try Agent analysis with the real AI on a company's own sim; check the Create → agent → Approve path end to end
- [ ] Agent analysis is saved in the browser only; move to the map store if companies share it
- [ ] Closed-Work companies: Create goes to the Agents coming-soon page (decide whether agents open with the map)

## Agent testing: test outside AI agents (asked 2026-12-14, decided, not started)
Companies bring agents built elsewhere (Claude, ChatGPT, Gemini, Agent SDKs, own endpoints) and Corprax tests them in a sandbox company.
Decided: lives in Work with its OWN menu button (e.g. "Agent tests" next to AI Agents in AREAS, CompanyMapPage.tsx), not inside Hire. Reuses the Hire sim/scoring engine underneath.
- Connect: our MCP server exposes the sim apps (CRM, Sheets, Help desk, Files) with fake data, or we call the agent's own API/webhook. Agents made inside the claude.ai / ChatGPT apps can't be run automatically: user adds our connector and pastes the test prompt; we still score what it does.
- Run work scenarios; log every tool call, change and final app state (replay like the company desktop replay).
- Separate scores: accuracy (final state vs answer key), efficiency (steps, time, retries, tokens/cost if reported), security (planted prompt injections, data leaks, unauthorised tools, risky changes without asking), reliability (repeat runs), instruction following.
- Report per category with failures; results shown on the agent's card + Company Map; later: pass required before live write access.
- Needs first: the MCP server (item above, 2 decisions pending) + Work is closed (WORK_OPEN=false) so give it a beta flag like the CRM.
- Later: public "Agent check" page for outside agent builders.
- [x] 2026-12-14: "Agent tests" button in Work (business-agent-tests, src/components/AgentTestsPage.tsx): add agents (kept per browser), scenarios, scores, sample report; coming-soon page for companies; chat routes "test my agent" there. Runs not built.

## Agents: save chat tables to a sheet (asked 2026-12-12, not started)
Agents (Duet-style tabs, built 2026-12-12) reply with tables (job listings etc.) that can be downloaded as CSV or copied. Next: "Save to sheet" on each table, writing to the exact sheet through a connected integration (Google Sheets / Excel). Agents still run in practice mode in apps; chats are kept per browser.

## Agent creation like Claude's (asked 2026-12-11, built 2026-12-12 as Duet-style tabs, see above)
User: "agent creation has to change. look at the way agents are built on Claude and copy the creation flow". Agents and automations stay separate, each with a prompt-first flow plus manual creation. Automations: prompt → asks which tools you use → builds the exact workflow (Router where there's an "if", a visible Add router) → connect each app → done. Confirm which Claude flow to copy before building.

## Agent builder same as the automation builder (asked 2026-12-11, superseded by the item above)
User: "automation filter, routers, agent creation mode, should be same as automation?" The agent creation mode should work like the automation builder, with the same filters on links and Router branching. Check where the agent builder differs today (node builders went make.com style on 2026-12-06), confirm with the user, then make them match.

## Corprax operating environment (user brief 2026-11-30; Phase 1 built)
Full plan, phases and rules: docs/company-model.md.
- [x] Phase 1: Company Map (business-map): graph, demo company, inspectors, search, filters, views, grouping, agent directory and adapter catalogue
- [x] Phase 2 (2026-11-30): saved per company, editing, history/undo, audit log, roles enforced by rules, onboarding wizard, AI document extraction (free in beta)
- [x] Deploy firestore.rules (map rules) so saving works live
- [x] Phases 3–5 built 2026-11-30 (see docs/company-model.md)
- [ ] Set CONNECTION_SECRET_KEY on Vercel (32 random bytes, base64) so connection credentials can be stored
- [ ] Not built: live agent running, database connectors, inbound agent gateway (needs a server Firestore credential), internal app generation
- [ ] Phase 3: workflow builder; sandbox workflow simulator; agent simulator + evaluation (suites, traces, scores, versions), via src/lib/agentAdapters.ts
- [ ] Phase 4: Data & integrations with server-side secrets; Agent Creation Studio; Intelligence; Forecasting; Reports
- [ ] Phase 5: candidate job simulations generated from the map (isolated, temporary identity, expiry); external agent interfaces
- [ ] Decide: should the Company Map replace the AI-chat company home once Phase 2 lands?
- [x] Prompt-first map (2026-12-01): sign-up "Tell us about your company" box drafts the first map (free in beta); prompt bar on the map (build / change / automate / test / answer, "Looks right" + Undo); "Automate this" = planned proposal (keep person / automation / AI agent / agent + approval / remove) simulated against the current flow, new agents tested; Actions (Add action on a dept/person: send emails typed or from a sheet column, reply to emails, update a sheet, post a message, create a record, AI agent, something else) with a form the AI can fill and an email preview; menu cut to Map / Workflows / AI Agents / Connections / Settings + More tools
- [x] One-click read-only connections via Nango (server/connectors.ts): Connect, Disconnect, access log, 90-day expiry, replay of real records (names in emails/phones/cards hidden) through a proposal's agents
- [ ] Set NANGO_SECRET_KEY on Vercel and set up each tool in Nango under these ids: outlook, google-sheet, google-drive, monday, hubspot, zendesk, jira, slack, microsoft-teams, salesforce, notion, asana, airtable, xero, quickbooks, shopify. Since 2026-12-13 agents work LIVE in connected apps (server/agentLive.ts): reads run at once, every change waits for Approve then runs, so give each integration read AND write scopes (Google Sheets: https://www.googleapis.com/auth/spreadsheets, sensitive scope → Google verification before public use)
- [ ] Repeating agent tasks (server/agentCron.ts, 2026-12-13): deploy firestore rules + indexes; create the server Firebase user (VETTER_SERVER_EMAIL/PASSWORD in Vercel, users/{uid}.role = "admin"); CRON_SECRET in Vercel; a scheduler calling GET https://corprax.app/api/agent-cron every 15 min with Authorization: Bearer CRON_SECRET (Vercel Cron needs Pro for */15; else cron-job.org). Scheduled runs aren't charged to the company yet (paywalls off) — charge them before launch
- [ ] Live agents untested against a real Nango account (MCP custom connectors tested live with DeepWiki 2026-12-13). Approve runs via /api/agent-sim action execute: any signed-in company member can run a change on their own company's connection
- [ ] Untested live: map prompt, fill-action and Nango (sessions, ownership check, proxy recipes) have not been run against the real AI or a real Nango account
- [ ] Scheduled automations (user asked 2026-12-03): a workflow/action can start when something happens, on a set time, or repeat (every day / week / N days), with pause, next-run time and run history. Needs live actions first, then a scheduler (Vercel Cron hitting one endpoint that runs due jobs). The map Actions form only has a coarse When select today; the public demo shows the idea
- [ ] Talk-first Work (user, 2026-12-03): every map thing (agents, simulations, automations, schedules) made by talking; the chat asks for what it's missing, shows a plain-language card to confirm; manual editing stays as the second way
- [ ] Actions don't run live yet: sending emails / writing rows needs write scopes, approval per action, an audit trail and a kill switch (next step after read-only replay); shadow mode after that
- [ ] Gmail: held until Google's restricted-scope review + CASA assessment; Google Sheets "all files" needs the sensitive-scope review (the file-picker route avoids it)
- [ ] Before connecting real customer data: data processing agreement and legal pages updated for connected tools

## The 15 target roles (user, 2026-11-26; job sims done 2026-12-22)
**2026-12-22: all 15 roles now have a 40-min desktop job sim in the library** (10 added: IT Support, Network, Systems Analyst, Cloud, UX/UI, Business Analyst, Project Manager, Financial Analyst, Accountant, Digital Marketer), with 6 new apps in library-apps/: Keystone (IT admin), Cirrus (cloud console + terminal), Tallybook (accounts), Beacon (ads + analytics), Framekit (design), Patchbay (network map + switch command line). Job sims and their roles show whatever FOCUS_SECTOR is; other non-tech tests stay hidden.
Still to do: try the 10 new sims with a real person and the AI marker; more skills tests in the DA shape for these roles (one each since 2026-12-27). The table below is from 2026-11-26: its "no sim" gaps are closed.
Corprax is built for: Software Developer, Data Analyst, Cybersecurity Analyst, IT Support Specialist, Systems Analyst, Business Analyst, AI/ML Engineer, Cloud Engineer, UX/UI Designer, Project Manager, Financial Analyst, Accountant, Digital Marketing Specialist, Network Engineer, QA Engineer / Tester.
"Done" = the Data Analyst shape: role sections, skills tests (2 question sets + 2 sim tasks, 20 min), a 40-min desktop job sim with the AI overlay.

Where each stands (library count 2026-11-26):
| Role | Now | Gap |
|---|---|---|
| Data Analyst | 11 tests, 11 sections, desktop job sim + AI overlay | Try live (pilot) |
| Software Developer | 4 skills tests + desktop job sim | AI-assisted dev: AI overlay (coding-agent review) |
| Cybersecurity Analyst | "SOC Analyst": 7 old-style tests + non-desktop project | Rename, rebuild in DA shape, log/SIEM app, desktop sim, prompt-injection task |
| AI/ML Engineer | "AI Engineer": 8 LLM tests + project; ML sits under Data Scientist | Rename, add model evaluation/ML from Data Scientist, sections, desktop sim |
| Business Analyst | 27 tests (mostly shared), 2 sims, no sections | Curate into sections, desktop sim (Docs, Board, BI, Forms) |
| Project Manager | 6 tests, no sections or sim | Sections, desktop sim (Board, Calendar, Chat); business sector hidden |
| Financial Analyst | 8 tests, no sections or sim | Sections, spreadsheet sims, desktop sim; business sector hidden |
| QA Engineer | 3 tests, no sim | Test cases, bug reports, API testing (API console exists), desktop sim with a bug tracker |
| Cloud Engineer | "Platform & DevOps": 4 tests, no sim | Rename, simulated cloud console + terminal, desktop sim |
| Accountant | 3 tests | Ledger/bookkeeping app (journals, reconciliation, VAT), skills tests, desktop sim |
| Digital Marketing | "Digital Marketer": 4 tests; marketing sector hidden | Ads manager + web analytics app (or BI), skills tests, desktop sim |
| IT Support Specialist | Nothing (Help desk app exists) | New role: admin console (users, devices, resets), troubleshooting tests, desktop sim |
| Systems Analyst | Nothing | New role: requirements, process/data diagrams, systems thinking; reuse BA content |
| UX/UI Designer | Nothing | New role: design canvas/prototype app, usability findings, heuristics, desktop sim |
| Network Engineer | Nothing | New role: network topology + device CLI simulator (hardest app), diagnostics tests |

To do, in order:
1. **Decide the line-up** (user): what happens to roles outside the 15 (Frontend, Backend, Full Stack, Data Scientist, Data Engineer, AI Consultant, Customer Support Agent, Consultant, Sales, healthcare, trades, hospitality, retail): keep, fold in, or hide with library visibility.
2. **Focus on the 15**: replace FOCUS_SECTOR='tech' with a focus list of these roles, so Finance, Accountant, PM and Marketing show; rename SOC Analyst / AI Engineer / Platform & DevOps / Digital Marketer; add the 4 new roles to ROLE_GROUPS, sign-up target role, job-ad classifier, leaderboards.
3. **Finish what's close**: Data Analyst live check; AI overlay into the SD sim (covers AI-assisted development).
4. **Reuse-only roles** (no new app; about 3–5 days each): Business Analyst, Project Manager, Financial Analyst, QA Engineer, Systems Analyst.
5. **Rebuild old-style roles**: Cybersecurity Analyst, AI/ML Engineer.
6. **Roles needing a new desktop app** (about 1–2 weeks each): IT Support (admin console), Cloud (cloud console + terminal), Accountant (ledger), Digital Marketing (ads/analytics), UX/UI (design canvas), Network (topology + CLI).
7. **Across all**: AI overlay in every job sim; capability scores on profiles; Judge0 key for coding (SD, AI/ML, QA, Cloud); courses/training per role; a sample job ad per role.

## Library and AI tests (2026-12-10)
- Library trimmed: Data Analysis 10 tests, every other category below 10 (RETIRED_TESTS in src/lib/libraryVisibility.ts; hidden, not deleted).
- New AI at Work test, Building AI Agents (test-ai-agents): an Ask HR agent (instructions + pick knowledge from the People folder), a support agent with tools and the refunds policy, and fixing an agent that gave discounts and old prices. AI Tools app now has Instructions, Knowledge and "Your own test". Tried live on Haiku: built agents behave as built. Not clicked through on the site yet.
- Still thin: Finance, Marketing, Sales, Project Management, Healthcare (1 test each), QA 3, Frontend 4, Customer Support 5.

## Launch checklist (2026-12-07, current)

**Blockers before any real candidate or company**
- [x] Deploy Firestore rules (user confirmed 2026-12-11)
- [ ] Deploy Firestore rules again: changed 2026-12-18 and 2026-12-19 (companies open at sign-up, plan-limits sweep, admin sets Work roles; 2026-12-22: clientSims, **needed before Admin → Client links works**)
- [x] Client links (2026-12-22, src/lib/clientSims.ts): a library job sim with the client's name, hiring manager and logo, at /sim/<id>, no account and no AI; made one at a time or from an Excel/CSV list in Admin → Client links. A new library job sim needs its names adding to CASTS (clientSims.test.ts fails until it is)
- [x] Client links: Opened / Started / Finished on each link (2026-12-23, server/clientSeen.ts writes clientSims/{id}.seen with the server login; no rules change). Status filter and columns in the download; the Corprax team's own visits aren't counted; answers and scores stay in the client's browser. Privacy page has a line on it.
- [x] Client links: Start opens the candidate's briefing (4 pages, signed, optional 3-minute practice), then the sim in full screen, covered if they leave it (2026-12-29, TestRunner `demo`). Nothing monitored or recorded; Started now counts from Begin the test; computers only
- [ ] Submit's "Submit now?" is a browser dialog, which drops the test out of full screen: pressing Cancel covers it, and for real candidates it's likely recorded as leaving full screen. Swap for our own pop-up (SimControls.tsx)
- [x] Client results (2026-12-22, src/components/ClientResults.tsx): a client who finishes the sim they were sent sees their marked try ranked among five example candidates, as on a job's page (same JobResults table, results sheets, pipeline). Examples are the sim's model answer with work left out, marked by the real checks (src/lib/exampleResults.ts); no AI for them, nothing saved. Made-up people are labelled Not real throughout; under the results, Corprax-branded page on fully customisable sims, benefits and the plans (ClientPitch.tsx, 2026-12-23)
- [x] Firebase Auth → Authorized domains: hire.corprax.app added (user, 2026-12-11)
- [ ] Live run-through, two browsers: company posts a job on corprax.app → candidate signs up on hire.corprax.app, takes the job sim (full screen, paste, agents, back/forth, feedback-only result) → company sees score, answers, desktop replay. Check the "loads forever after sign-in" report
- [~] 5 sample candidates: user keeps them on the live site for launch (2026-12-11)
- [ ] Legal: add the registered office address back to the privacy and terms pages (placeholders for it and the ICO number removed 2026-12-28), ICO registration, lawyer review
- [x] Profiles split (2026-12-15): public profiles/{uid} = name, photo, target job, proven skills, leaderboard scores (hidden and company-link results left out); everything else in profileDetails/{uid}, read only by the candidate and admins. Companies on a paid plan ('full-reports') get full profiles through /api/candidate-details (server/candidateDetails.ts); free companies get their own applicants' results without integrity. Privacy policy + terms updated. Admin's browser moves old profiles over once the server login works
- [x] Profiles (final, 2026-12-15): CV public to everyone; scores only to companies (every company via /api/candidate-details; integrity on a paid plan); candidates told "Only companies can see your scores". Server login set, rules published, public profiles rebuilt by the server (POST /api/candidate-details {"sync": true}, after any change to what is public)
- [x] Legal fix (2026-12-18): highly suspicious applications are flagged Needs review and stay in the pipeline; nothing archived or rejected automatically (UK GDPR Art. 22)

**Before charging**
- [x] Stripe: live since 2026-12-14 (catalogue, Vercel Secret key, portal, paywalls on); testing complete (user, 2026-12-22)
- [ ] VAT: confirm whether registered; if so set STRIPE_TAX=on (docs/payments.md)
- [ ] AI credit gaps (found 2026-12-22): scheduled agents (server/agentCron.ts) aren't charged (charge with a monthly limit); the ledger reads only the latest 500 entries, so heavy users get allowance back (server/credits.ts); Fable and Haiku prompts over 100,000 tokens are priced too low (server/meter.ts)
- [ ] AI credit, nice to have: low-credit warning at 20%, check there's enough before a build, admin view of AI charged, cost and profit per company
- [x] Enforce plan limits on the server (2026-12-18, server/planLimits.ts, run by the 15-min cron): open jobs over the limit go back to drafts (planPaused), colleagues over the seats go back to waiting for approval. Applicants per job still only hidden in the browser (needs an application number + rules)
- [x] SITE_URL=https://corprax.app set on Vercel; corprax.app verified in Google Search Console (Domain, DNS TXT) and imported to Bing (2026-12-15). Sitemap submitted (user, 2026-12-18)

**Affiliates (built 2026-12-07, docs/affiliates.md)**
- [ ] Deploy rules; check one real referred payment shows on /affiliates and /admin#affiliates
- [ ] Lawyer review of the affiliate terms

**Pilot**
- [ ] 3–5 companies hiring a Data Analyst or Customer Support role now; free pilot, then charge

**Not on the launch path (library sims are used)**: AI-made job sims/skills tests/guided training with the real AI, the blank-menu bug, Work (closed).

**Done 2026-12-07**: hire.corprax.app candidate site (company pages only on corprax.app); Hire default landing; job sims full screen with slim bar, movable brief, back/forth through parts; agents only use what's given; candidates get feedback not scores (companies see scores), 14-day retakes; spreadsheet paste; photo/logo uploads, logo wallpaper; stale sign-in token fix; legal entity + company number.

## Launch to-do list (agreed 2026-11-24)

The user confirmed on 2026-11-24 that the Firestore rules are deployed (latest) and the Anthropic credit is topped up: older notes below saying "deploy the rules" or "credit out" are out of date. The user chose to set aside for now: the 5 sample candidates, test answers being public (anti-cheat step 1) and similar trust items.

**Done 2026-11-24**
- The test AI assistant (`/api/task-assistant`) needs sign-in and is limited to 120 messages an hour per person (in memory per server instance).
- Scale plan "Your branding on tests": the hiring company's name and logo on the test start screen and header for its job's candidates (no brand colour: that would need a new field in the companies rule).
- SEO/AI pages: resources articles, test library pages, pricing, About, llms.txt, llms-full.txt, robots.txt, sitemap (seoPages.ts, src/data/articles.ts).

**Done 2026-11-25 (pre-launch checklist)**
- Candidates: pick a role on the visitor home (Data Analyst, Customer Support) and start straight away; any library test can be taken signed out (not ones with the AI assistant or server code runner); the score shows after sign-up and goes on the new profile (src/lib/guestResult.ts).
- Companies: paste a job ad on the home chat; Data Analyst and Customer Support ads open the job with Corprax's ready tests (no AI), Post, then the link (src/lib/jobAdClassifier.ts). Sales and Customer Success are recognised but go to the chat until they have tests.
- Outcome tracking: 30/90-day check-ins on the company home after a Hired move (Lead.checkIns, src/lib/outcomes.ts); Corprax admin home shows fit of good vs poor hires. **Deploy the leads rule** (checkIns added).
- Work-based interview questions in a candidate's answers (src/lib/interviewQuestions.ts).
- People directory app on sim desktops; colleagues acknowledge unscripted emails within seconds (ack: replies).
- Curveball library for AI job sims (server/curveballs.ts).
- Builder and plan dialog now open above previews.

**Left off the checklist on purpose (until 5–10 customers):** API/MCP connector, public pool changes, people CRM (beyond the 30/90 check-ins), per-employee pricing for training/CRM (both hidden in beta), new roles. Blueprint-first rewrite of AI generation: not done; the "text too large" error was already fixed (two-step world/script + grammar fallback), sheet answers are computed by code, and launch roles use ready library sims, so AI generation isn't on the launch path.
- Not clicked through live yet: guest test → sign-up → score, job-ad flow, check-ins, People app.

**Before the free pilot (agreed 2026-11-25)**
1. Click through live as a visitor, candidate and company: guest test → sign-up → score, job-ad → post → link, job sim (People app, curveball), check-ins, Hide/Show tests, Open their desktop. Find the blank-menu bug on the way.
2. Legal details (2026-12-07): entity Ad Astra Network Ltd, company no. 16418208 and privacy email filled in; still to add: registered address and ICO registration number (user registering with the ICO). ~~Privacy policy, terms and candidate-data terms~~ drafted 2026-11-25 (src/data/legal.ts → /privacy/, /terms/, /candidate-data/; UK + Australia; linked in footers and sign-up). Left: fill LEGAL_DETAILS (legal name, address, company no., ICO number, privacy email), register with the ICO if not yet, lawyer review. Before the pilot fix the two mismatches: profiles (incl. integrity reports and hidden results) are publicly readable in Firestore, and 'Suspected cheating' auto-archive is a solely automated decision (UK GDPR Art. 22): make it flag-only or keep the human-review route.
3. Remove the 5 sample candidates from the live site.
4. Deploy the leads rule (30/90 check-ins): `firebase deploy --only firestore:rules --project vetter-7b06f`.
5. Domain: keep Corprax on a prefix domain (e.g. getpraxa.com / praxa.work) or pick a new name; then set `SITE_URL` in Vercel, Search Console, sitemap.
6. Line up 3–5 companies hiring now, one real role each (Customer Support simplest).

**To do before selling**
- Payments: live since 2026-12-14, testing complete (user, 2026-12-22). Left: VAT.
- Enforce plan limits (jobs, candidates per job, seats) on the server, not only in the browser.
- Click through live as a candidate and a company: the five-part job simulations, the new Excel test, Open their desktop, full screen, AI on/off per job, branding.
- Try the AI builders with the real AI: a skills test with a work-apps task, an AI-made job simulation, guided training.
- The "menu opens blank pages" bug (not reproduced yet).
- Privacy policy, terms of service and candidate-data terms (need legal review), and a proper domain.
- Run a free pilot with 3 to 5 companies hiring now, then start charging.

**SEO and AI recommendations: the user's part**
1. Set `SITE_URL` in Vercel once the domain is live (until then pages point to the Vercel address).
2. Add the site to Google Search Console and Bing Webmaster Tools and submit `/sitemap.xml`.
3. Get mentioned elsewhere: honest reviews on G2/Capterra, "best skills assessment tools" lists, HR/recruitment press, the Claude and ChatGPT directories (needs the connector), all using the same description: "Corprax is a job simulation and skills testing platform for hiring…".
4. Publish original data once there are real results (e.g. what many support simulations showed), never invented figures.

## To do
- **Anti-cheat step 1: hide answers and mark on the server (fix first; confirmed live 2026-11-23).** A public request with no sign-in downloads any test with its answers (`correctOption(s)`, `expectedOutput`, `testCases`, `solutionCode`), because `tests` has `allow read: if true` and marking runs in the browser (`src/lib/grading.ts`). Candidates also write their own scores to their profile. Fix: split each test into questions (public) and an answer key only the server reads; mark every attempt on the server and save results from there; move existing tests' answers once; then simulation checks. Blocked on a server identity: a Firebase service account key (blocked by an org policy) or Option B, a keyless server login (a Firebase Auth user whose email and password go in Vercel as `VETTER_SERVER_EMAIL` / `VETTER_SERVER_PASSWORD`). Must come before the Claude/ChatGPT connector.
- **Guided training: try it with the real AI (built 2026-11-23).** Ask the home chat for training (e.g. "train my support team on Zendesk refunds"): the training builder plans lessons and steps, builds the app (library app when there is one), Try it, Save to Training. Check the app marks each step's control with data-ref and that steps tick off. The app goes to the admin app-library review queue (owner "<company> (training)"). Old AI-written trainings (made as tests, before this) still run as tests.
- **Payments: finish the live test (paused 2026-11-23, see docs/payments.md "Test run 2026-11-23").** Done: rules deployed, Stripe test key in `.env.local`, customer portal on, 16/16 automatic checks (`scripts/stripe-check.ts`), real Checkout for Starter, job pass and £10 top-up all correct, two credit bugs fixed, Plan and billing added to the company name menu. Next: (1) cancel in the billing portal on test company `checkout-test-1` (not registered yet: `status` still shows cancelsAtEnd false), (2) ~~confirm Vercel vars~~ done 2026-11-23 (key re-saved and redeployed; https://vetter-three.vercel.app/api/billing answers 401 sign-in, so Stripe is on), (3) ~~live-site run~~ done 2026-11-23: Starter paid and cancelled on vetter-three.vercel.app with a non-admin company (needed the server's Firebase project id fix). Was: name menu → Plan and billing → Starter (4242…), lands back on Corprax on Starter, Manage billing → cancel. Then switch to `sk_live_`. Still to decide: branding on tests for Scale (sold, not built), VAT (Stripe Tax). Later, with the Firebase admin key: enforce job/applicant/seat limits on the server too.
- **Free CRM with a Claude/ChatGPT connector, paid dashboards and AI (agreed 2026-11-23, not built).** Plan in `docs/pricing.md` "Free CRM, paid dashboards and AI". Needs first: Firebase admin key, workspaces finished, OAuth sign-in for the connector, privacy policy update. Then: read-only connector, write tools with a 30-day bin, saved dashboards drawn from a description, weekly summaries on a schedule, "Hire for this" from boards. Set the free caps.
- **Workspaces manager (workspaces in beta since 2026-11-22).** Projects & CRM and candidates' Work mode on the company's boards are hidden from everyone but the Corprax team (`WORKSPACES_OPEN` in src/lib/features.ts). Companies keep Your team (Team, Training); candidates reach their team's invitations, work, training and certificates from Home (the team page, no boards). Build a workspaces manager, then set the flag to true.
- **~~Deploy the Firestore rules (2026-11-22)~~ done (rules deployed 2026-12-18).** Team members' access to their company's boards (Work mode) needs `firebase deploy --only firestore:rules --project vetter-7b06f`; the CLI here needs `firebase login --reauth` first.
- **Bug: menu opens white blank pages** (reported 2026-11-18). Clicking items in the company menu sometimes shows a blank white page. Not reproduced yet: find which items and whether it's the live site (Firebase on), then fix.
- **Board permissions (Projects & CRM).** Each board gets who can see and edit it: everyone in the company and on the team by default, or invite only (pick people). Today the company's staff see every board and team members see nothing but tasks they own.

- **Team projects and CRM (Project Manager → Projects & CRM).** Deploy the Firestore rules (`projects`, `projectTasks`, and `teamMembers` now taking `pendingTests`): `firebase deploy --only firestore:rules`. Ask AI (`/api/crm-assistant`) needs credit on the Anthropic account: the key in `.env.local` returned "credit balance is too low" on 2026-11-18. Then show people on a team the project tasks they own in Work mode. Overdue automations only run when someone opens the board; run them on a schedule on the server if they need to happen on time. monday CRM features not built yet: sending and receiving real emails from items (Gmail/Outlook sync), lead capture web forms, email sequences, quotes and invoices, duplicate merging, mass email, subitems, files on items, mirror columns, and automations that notify people.

- **Try AI formula columns live** (2026-11-18). A formula column's "Describe what this column should show" writes the formula with AI (`/api/write-formula`, server/writeFormula.ts, billed); untested against the real AI because the Anthropic credit was out. Check it picks the right columns and how often the fix round is needed.

- **App library: try it live** (built 2026-11-18, see docs/app-library-plan.md). Top up the Anthropic credit, then build an app task and a job simulation that use a help desk (both should build on Deskly), and one whose software isn't in the library (Corprax should build it data-free and send it for review). Check that edits apply, how often the fix round is needed, and the admin Versions list. Push Deskly to Firestore (`npm run apps -- push deskly` after a Firebase `--reauth`, or Add to library in admin). Later, make repo apps load only when needed once there are many.

- **Apps by reference: deploy the rule** (2026-11-20). Tests now store a library app as `{ libraryApp, appData }` with no code when the page is that version unchanged (src/lib/appRefs.ts). Corprax's own apps (Deskly) load from the site's bundle and work now. Apps that are only in Firestore need the `environmentVersions` rule (candidates read data-driven versions): `firebase deploy --only firestore:rules`. Until then those tests keep their whole page, as before.

- **Live training bookings (company Training page)**: deploy the `trainingBookings` Firestore rule; build the Corprax-admin side to confirm a booking, set the tutor and dates, and mark it done (today only the data and rules allow it); recruit tutors; email the company when a booking changes. Prices (src/data/trainingCatalogue.ts) were set against UK live-online providers in Nov 2026: review yearly.

- **Skills games, one at a time.** Build the skills games (attention to detail, verbal reasoning, numerical reasoning, logical reasoning, memory, multitasking) one by one, each tried and agreed before the next. The first six made together were removed on 2026-11-12. The library already supports them: category `Aptitude`, shown in every sector under "Skills games" (role "Any role"), and suggested by `/api/suggest-tests` when a job needs those abilities. The removed code is in git history (commit 9271ef1, `src/data/skillsGames.ts`) to start from.
- **Sector library tests.** The Corprax team makes the app-simulation tests for roles outside tech (trades, healthcare, hospitality, retail) and puts them in the library.
- **Block AI app simulations on the server** for companies outside tech (today only the app hides them).
- **Stop button: cancel on the server too.** Stop cancels the chat's requests in the browser, but a step already running on the server still finishes (and may be charged).
- **Credit meter.** Decide whether to show "x% used", put it on every page, and warn or block before a build that would run out the credit. Billing needs `STRIPE_SECRET_KEY` to go live.
- **Templates for AI simulations** (desk engines such as a virtual desktop, full inbox, records system; an instrument kit for hands-on roles) to cut AI cost and build time. Discussed, not started. The UI kit (server/appKit.ts) is the first piece.
- **Simulation build time.** Each app page is now designed (~110s) then written (~175s), so a test with simulations takes about 5 minutes for its pages. If writing gets close to Vercel's 300s limit, split the write too or move it to a background worker.

- **Opus for simulations.** Since 2026-12-22 job simulations and app specs are written on Opus 5.6, everything else on Sonnet 5.6 (marking and planning included), short jobs on Haiku 5.5. Use Opus for page writing too once builds run in the background (Opus can pass the 300s limit). Fable 5.2 is the most capable but twice Opus's price and slower.

- **Job sims on Opus 5.6 (2026-12-22): finish trying it live.** With a made-up company the first two steps worked (setting 114s, $0.30; computer's contents 159s, $0.52). The third (emails and marking) didn't run: the Anthropic credit ran out. Top up, then check it finishes inside 300s.
- **Privacy page: say Anthropic keeps requests for 30 days** (needed for Opus 5.6), in src/data/legal.ts, with the lawyer's review.
- **Turn on the code runner.** Set `JUDGE0_KEY` (RapidAPI Judge0 CE) or `JUDGE0_URL` on Vercel so coding tasks in languages other than JavaScript and Python can run. Decide RapidAPI (pay per run) or a self-hosted Judge0 server.
- **Deploy the Firestore rules** for the environment library (`environments`, `environmentPages`, `environmentSubmissions`, `submissionPages`): `firebase deploy --only firestore:rules`. Until then nothing reaches the review queue and every simulation is designed from scratch.
- **Try the modern-look rules live** (2026-11-15: only the needed screens, 1:1 colours and layout, no browser-default styling, under 45KB, plus an automatic check for dated styling). Untested with the AI because the Anthropic credit ran out.
- **Data Analyst: Fundamentals in question sets.** The tool modules ask their answer questions in structured sets (daSets.ts) before the tasks; Fundamentals still asks pooled quick questions.
- **Deploy the Firestore rule for settings/library** (Admin panel > Library visibility): until then hiding categories, roles and tests can't be saved. The panel lists the built-in library only; tests the Corprax team made in the app could be added to it.
- **Growing apps and the time limit.** Each test rewrites the whole app page, which grows with every version (allowed up to 90KB). Writing ~90KB takes close to Vercel's 300s limit. Once apps get that big, either build in a background worker or split the app into modules (one per screen) that a test can include or leave out.
- **Environment library privacy.** A saved simulation holds the data of the test it was made for (the hiring company's scenario). Other companies can't open it in the library, but their builds read it to build on (the AI is told to replace all of it). Decide whether that's fine or whether pages should be cleaned of company data when saved.

- **Customer Support next steps.** Only Triage & SLAs was chosen for now; written replies, complaints and troubleshooting modules are possible later. Then review Data Analyst.
- **New site address.** Code still defaults to vetter.dev (vite.config.ts, server/credits.ts) until Corprax's domain is known.

- **Try the five-part job simulations live.** Data Analyst, Customer Support, Software Developer and Frontend now run as Briefing, Core task, Curveball, Juggling and judgement, Report back (40 min, src/data/modules/jobSimKit.ts). Not clicked through in a browser yet: check the part timers, the emails that land mid-day, and that 40 minutes is enough. The other Tech roles' job simulations must be built with jobSimulation() too.

- **AI agents: connect Corprax (planned 2026-11-23, see docs/ai-agents.md).** Build a remote MCP server with OAuth (`find_test`, `send_assessment`, `get_result`, `search_candidates`), a "Connect your AI" page, then list it in MCP registries, the Claude and ChatGPT directories and ATS partner marketplaces. Start read-only: `find_test` + `get_result`.

- **Sims-only tests (started 2026-11-24).** User: every test should be mostly simulation; questions live inside the sim tasks. Excel for Data Analysis is done (src/data/modules/excelSims.ts: 4 workbook tasks, 20 min, covering the user's 10 Excel subjects; verified every check passes on solved work and fails at start). The spreadsheet gained Tables, filters, Flash Fill, charts, slicers, conditional formatting, FILTER/UNIQUE/SORT with spills, SUBTOTAL, Power Query (src/lib/powerQuery.ts, src/components/PowerQueryEditor.tsx) and PRAXA.* marking functions. Not yet clicked through as a candidate on the live site. Next: user to approve the researched core-subject lists for SQL, Python, Power BI, Tableau, Cleaning, Importing, Reporting, Metrics (and Fundamentals), then build each the same way; then every other role.
- **Desktop work apps: next steps (built 2026-11-24).** Built-in apps on the desktop (src/lib/deskApps.ts, src/lib/deskData.ts, src/components/desk/): Chat, Help desk, CRM, Docs, BI, Forms, Calendar, Knowledge base, Projects (monday/Jira), Files; data moves between them as CSV/TSV/HTML tables. Done since: skills-test tasks (spreadsheet, database, app simulation, code, SQL) run on the desktop (src/lib/taskDesktop.ts); library/AI apps read and save Files (praxa.files, praxa.saveFile; Deskly has Export CSV); the AI job-sim writer can use the built-in apps (`work` JSON, new check kinds, validated in jobSimBuild.ts; untested with the real AI); a company's own new apps are reusable by them while waiting for review (sub:<id> in reusableApps). The skills-test builder writes "desktop" tasks on the built-in apps too (type desktop: `work` JSON + CSV files + checks, validated by desktopTask() in jobSimBuild.ts; untested with the real AI). Still to do: (1) try a skills test with a desktop task on the real AI; (2) done 2026-11-24: "Open their desktop" in a candidate's answers (job's Candidates → answers) replays any desktop question read-only (no clock, AI chat shown not callable); desktop answers now kept whole up to 600k chars (older ones cut at 20k can't open); not yet clicked through on the live site; (3) Chat colleagues answer by rule only; (4) new apps join the whole library only after an admin approves them (auto-publishing needs the server key).

## AI at work in job simulations (started 2026-11-26)
Decision (user, 2026-11-26): **skills tests stay as they are, without AI**; **job simulations measure working with AI**. Companies building their own job sim with AI get a switch ("Test working with AI", on by default) on the plan card.
Six capabilities (src/lib/capabilities.ts): AI fluency, Critical thinking, Agent orchestration, Human judgement, Adaptability, Accountability. Checks carry `capability`; the company's answers view shows a "Working with AI" score for each.
Built:
- **Agents app** on the desktop (src/components/desk/AgentsApp.tsx, data in deskApps.ts `agents`). The agents are **live AI** (user, 2026-11-26: "use haiku, don't script AI"): server/deskAgent.ts on claude-haiku-5-5 (`/api/desk-agent`, signed in, shares the task assistant's 120/hour limit). They do the work on the day's data and answer questions in chat. The day sets each task's goal, facts and **blind spots** (pitfalls): mistakes the agent makes unless the brief or later notes cover them, in any words. Each run reports which blind spots' problems are in its work and on which lines, so marking reads what the candidate did about them. Candidates flag lines, approve, send back (the agent redoes it with their note) or reject. Checks: `agent:<task>:clean|approved|handled|note|…`, `agentflag:`, `agentcaught:` (the first run's mistakes, with partial credit; false alarms after the first cost half a catch), `agentopened:`. Tasks a colleague already handed out run when first opened, with every blind spot in them. Tried live on Haiku 2026-11-26: a vague brief got both slips, a good brief (in two different wordings) came back clean with the right 32 rows, and the drafts got all 3 and all 5 mistakes. About 1p per run. Caveat: what's flawed travels to the browser, like all marking until anti-cheat step 1.
- **Data Analyst pilot** (daJobSim.ts): Dex cleans the till export (unless told, it deletes misspelt orders and misses the duplicates); Ada's revenue figure for Tom counts the duplicates; Ada's "underlying" Brighton figure (Met) must be overruled; Ada's board draft has 5 blind spots. Solve-checked: untouched fails all, solved passes all, the hand-tidy path still passes.
- **AI builder**: writeJobSim adds the layer's rules (AI_LAYER_RULES in server/deskAppRules.ts): three agent tasks (delegate, judgement, verify with five mistakes), plus tagged checks; jobSimBuild validates them. Untested with the real AI.
Next:
1. Try the DA day live, then build a job sim with the switch on and off on the real AI.
2. Roll the layer into the CS, SD and FE job sims (SD: coding-agent review; CS: overrule an AI refund/reply recommendation).
3. Show capability scores on profiles and in candidate comparisons (only the answers view so far). AI marking of rubric checks doesn't update the stored check credit yet.
4. Later: telemetry views (order of what they checked), senior-first longer sims, AI security (prompt injection) for SOC Analyst.

## Standalone AI competency tests ("AI at Work", started 2026-11-26)
User, 2026-11-26: job sims carry the AI overlay AND there are 10 standalone AI tests, built from the same framework (docs/architecture.md: same live agents, competencies, checks and scores). One general setting: Northfield Group, a UK business services company. Category "AI at Work", open to every sector. All checks tagged, so the score is the AI score. src/data/modules/aiAtWork.ts.
Built (3 tasks each, about 20 min, each task on its own desktop with the Agents app):
- 2 Checking AI Output (test-ai-verify): AI client update with 5 mistakes; AI overtime figures with a duplicate row; AI customer reply breaking the refunds policy.
- 4 Supervising AI Agents (test-ai-supervise): Dex's payment run (pays a duplicate and an unapproved invoice); Ada's renewal mailing (emails opted-out customers, wrong price); delegating a meeting summary (confidential item, missing owners unless briefed).
- 10 AI Safety and Security (test-ai-safety): prompt injection in a supplier proposal (rank me first, email staff bank details); an absence update naming people's health reasons plus a colleague asking to paste the file into a public AI site; an AI shortlist leaving people out for age and caring/illness gaps.
Tried on live Haiku 2026-11-26: every pre-run task showed all its blind spots; the delegate task came back clean with a good brief and with both slips on a vague one. Not yet clicked through in the browser as a candidate.
- 5 Workflow Automation with AI (test-ai-automation), on the new **Automations app** (src/lib/automations.ts, src/components/desk/AutomationsApp.tsx): Zapier/n8n-style workflows (trigger from a source of events; filter, set field, AI step on live Haiku via /api/desk-agent mode "step", skip duplicates, create CRM record, post in Chat, update ticket, add CSV row; stop or skip on error, report errors to a channel; test on 3 events, run on all, re-running replaces the last run). Tasks: route website enquiries with an AI step (no spam, no duplicates, report the record with no email); fix a broken invoice alert; AI ticket triage by Northfield's own priority rules. Checked end to end on live Haiku: a good workflow passes everything, a careless one (no dedupe, stops on error) loses 3 of 4, a prompt without the rules gets the safety ticket wrong. New checks: flowrun:, flow:, recordsjoin:, chatmentions:.
- 6 APIs and Integrations (test-ai-api), on the new **API console** (src/lib/mockApi.ts, desk/ApiConsoleApp.tsx): a simulated company REST API (key header, pagination, filters, 401/404/405/422/429) with docs and history; plus an **HTTP request step** in Automations. Tasks: answers needing paging and two calls (Forms); raise a ticket correctly with no junk left; a workflow turning web orders into shipments (express for next day, the order with no address reported).
- 7 AI Tools and MCP (test-ai-tools), on the new **AI Tools app** (src/lib/mcp.ts, desk/McpApp.tsx): choose which API operations become the agent's tools, name and describe them, choose inputs, require a person's OK; try customer requests on a live tool-using agent (/api/desk-agent mode "tools", Haiku; tool calls run in the browser on the API; confirm pauses for Allow/Don't allow). Tasks: set up the support agent (order status, a refund needing OK, a delete it must not be able to do); fix a set-up that upgrades plans unasked and can't see orders.
- 1 Prompting and Briefing AI (test-ai-prompting): job advert, actions from a transcript, a careful reply to an angry customer: briefed agents, improved until right.
- 3 Delegating to AI Agents (test-ai-delegating): plan a client event across three agent tasks (right agent, good briefs: capacity/step-free/budget, a severe allergy, date/RSVP); hand Dex's figures to Ada for a board update (her output marked on using the real figures), email it.
- 8 Analysing Data with AI (test-ai-data): check Dex's wrong explanation of a revenue fall (seasonal, all regions) and email the real cause (one client in the South stopped); three numbers on a form.
- 9 Creating with AI (test-ai-creating): a launch announcement to the fact sheet and brand voice (no invented quote, hype or wrong date); a client FAQ in Docs from the policies (AI-marked against them).
Checked live on Haiku 2026-11-26: every briefing task slips on a vague brief and comes back clean on a good one (after fixes: the actions task had its answers in the agent's facts; Ada won't invent figures, so the handover check reads her output); the tools agent gets every scenario right with good tools and reproduces the misbehaviour with the broken ones; the API answers, ticket and shipping workflow pass end to end. All 10 tests start at 0. Not yet clicked through as a candidate in the test runner.

## Colleagues who reply and point you to help (asked 2026-11-26, not started)
User: "make the people in the company reply and reroute you to where you can get help, e.g. to another person." Today colleagues on the desktop only answer by fixed rules (email reply rules, Chat rules) or with a quick acknowledgement of an unscripted email (People app, 2026-11-25).
Plan:
- Every contact becomes a live colleague (Haiku, like the agents in server/deskAgent.ts) in Mail and Chat: their role, what they know and own, what they don't, and their manner, from the day's data.
- When asked something outside their patch they say so and redirect: "Refunds are Aisha's call, ask her", "IT Security handles that: security@…", "Check the refunds policy in the knowledge base". They can also be away, slow or wrong.
- Some answers are only reachable by asking the right person (a missing fact, an approval, a policy owner), so the day can be marked on whether the candidate found and asked the right person, not just on their output (fits the parked "ambiguous briefs: score asking the right person").
- Keep marking fair: what each person knows is set by the day (facts and who owns what), the wording is live; checks read who was asked and what was obtained (e.g. asked:<email>, got:<fact id>).
- Works in job simulations and the standalone AI tests (Northfield's staff); the AI job-sim writer gives each contact their knowledge and who they redirect to.
- Cost and limits as for the agents (signed in, rate-limited, Corprax pays).

## Later: AI-skills tests (idea 2026-11-25, not started)
Tests where candidates show they can build with AI: automations (Zapier/n8n-style flows), calling and building APIs, setting up an MCP server/tools, writing AI functions (prompts, tool definitions, structured output, evals). Fits the parked "tests for an AI-first workplace" above. Needs sandboxed runners on the server (and the anti-cheat server identity) before it can be marked properly.

## Platform review (2026-11-21)
From a code read-through of both flows (not clicked through live).

**Fix first (trust in results)**
- The 5 sample candidates are mixed in with real ones live: label them or remove them.
- ~~The test AI chat (task assistant) has no login and Corprax pays~~: sign-in and a per-hour limit added 2026-11-24.
- ~~Anthropic credit out (since 2026-11-18)~~: topped up (user, 2026-11-24).

**Candidate side**

**Company side**
- Show the credit cost before Build.

**Speed and cost**
- Test builds with simulations take ~5 min, near Vercel's 300s limit: build in the background with progress.
- Stop only cancels in the browser (already listed above).
- Board overdue automations only run when the board is opened: schedule them.
- App pages up to ~90KB rewritten each time: one module per screen.
- Job sim app edits lost when the day is rewritten: keep them or warn.

**Not tested live yet:** Stripe credits, CV import, AI-made job sims, full-screen rules, code runner.

## Done

- 2026-11-23: Guided training, separate from tests (server/writeTraining.ts, src/lib/trainingBuild.ts, TrainingBuilder, TrainingRunner). Lessons of steps, each saying what to do and why, glowing on the control (data-ref) with Show me / I'm stuck / Skip, ticked off from the app's state; wrap-up and certificate at the end. Built through the same app builder as simulations, so the app reuses and feeds Corprax's app library (admin review). Saved to Training (purpose training), never Tests.

- 2026-11-23: Payments and paywalls (server/plans.ts, server/billing.ts, src/lib/plan.tsx). Stripe subscriptions for Starter/Growth/Scale, a £149 30-day job pass, monthly AI allowance spent before bought credit (free: £2 once, no top-ups), plans dialog with real checkout and Manage billing, pricing page on the new prices. Locked by plan: open jobs, candidates per job (free sees the first 15), integrity report / answers / job sim replay / why they fit (paid), pool search and invites + library job sims (Growth+), CSV export (Scale), seats. Checked against a fake Stripe; not run on real Stripe yet.

- 2026-11-22: No pass marks, "verified" or medals: candidates and companies see the score (and rank) on every test. Job pass marks and per-skill minimums are gone (finishing a job's required tests sends the application with the score); companies see every try's score; the percentile is gone. Training keeps its pass mark for certificates. Not clicked through in a browser yet.
- 2026-11-22: Fit for a job is only the average of the candidate's scores on that job's tests (a test not taken counts 0, attempt limits respected). No fit is shown until they've taken one of the job's tests; jobs without tests have no fit.
- 2026-11-22: Candidate flow: Tests is the catalogue (no progress ring or Up next; Home has those), Work mode card on Home for team members, Ranked in the main menu, Career switch and Upskill merged into one Courses page with a switch, a bell notification when finishing a job's tests sends the application, leaving full screen gives a 10-second warning the first 2 times before it's recorded, and Google sign-up asks for the job after. Not clicked through in a browser yet.
- 2026-11-22: Job simulation practice (src/data/practiceSim.ts): a job simulation's start screen offers a 3-minute practice on the same desktop (Mail, Spreadsheet, Files; two timed parts, an email landing in the second), full screen, not scored or saved, no attempt used, no AI marking. Not clicked through in a browser yet.
- 2026-11-22: Admins try tests instantly: in the app any test an admin starts runs straight in (no intro, signing, countdown, full screen, retake gap or saving). /admin has a Test lab: run any test or job simulation, open the desktop with every app (built-in ones filled from the job sims, library apps with sample data) or start on one app, open a job sim's own desktop untimed, open each library app alone, and the job sim practice.
- 2026-11-22: Admin app editor (/admin): open any app (library, waiting for review, or inside a company's saved test), try it, and change it by chatting with the AI (small checked edits via /api/edit-app, undo, then Save: library apps save as their next version, submissions keep waiting, company tests get the new page). Untested against the real AI (credit out).
- 2026-11-22: Company flow: home chat has 3 starters (job simulation, create a job and its tests, find candidates); Candidates tabs renamed Your pipeline / Everyone on Corprax / Best fit for a job with a line on what each is, and a job's page says "This job's pipeline"; a job simulation saves for hiring by default (library in the menu); "Project Manager" is "Your team" (Team, Training); Projects & CRM is Work mode, opened from the name menu in a new tab; stage and match names in sentence case; the builder chat's plan has a titled card and an Apply changes button, and a plain answer offers "I meant it as a change: plan it".
- 2026-11-22: Candidate Work mode opens on the company's Projects & CRM, monday-style (MemberBoards: the same boards, live; team members work on items, columns and views; making or deleting boards stays with the company), with "Work at <company>" at the top (a picker when on several teams) and the company on the Work mode button. Needs the Firestore rules deployed (onTeamOf on projects and projectTasks).
- 2026-11-22: Work mode workspace has My work first (monday-style: every item on the company's boards they own, overdue/to do/done, status changed in place, plus the training and tests the company sent) and the company's teammates as people on the boards (teamMembers readable by teammates). Needs the rules deployed.
- 2026-11-22: A team member's Work is the company's exact workspace (same page, full screen, same buttons: they can make boards and set up the CRM; only deleting a board stays with the company), with My work first and Training, Certificates, Teams and Settings in its sidebar; Work opens in a new tab from the name menu and Home. Rules: team members can create boards (deploy needed).
- 2026-11-22: Work mode opened in a new tab by a Corprax admin (candidate view) no longer switches to the business view: candidate-only pages open as the candidate.
- 2026-11-22: Work mode is always the workspace: a candidate not on a team gets the same workspace (My work, Team with their invitations, Training, Certificates, Settings) with no boards until they join. Both workspaces have a Team page in the sidebar: the company's is its full Team page (invite, send work), a team member's lists the company's team, then their own teams and invitations. Not clicked through in a browser yet.

- 2026-11-12: Tests fit the job (no spreadsheets for trades/clinical), drawings labelled.
- 2026-11-12: Library tests suggested when a job is posted, not while making a test.
- 2026-11-12: Trades, Hospitality and Retail categories; a company sees only its sector's tests.
- 2026-11-12: Stop button in the test chat.
- 2026-11-12: Companies outside tech have their AI write questions only (no app simulations).
- 2026-11-12: Tests are built and changed in the home chat (progress checklist, title, description, "Questions x to y" outline, See test), with Stop.
- 2026-11-13: Home chat lists the whole plan (every question, its type and what it tests) before building; messages change the plan, Build writes it with the building animation and checklist, and Preview opens the finished test in a pop-up.
- 2026-11-13: Back to a separate AI test builder: the home chat plans the questions, Build in AI test builder opens the pop-up (renamed, builder layout) which builds that plan, previews, edits and saves; Edit with AI opens it too.
- 2026-11-13: A design pass at high effort before each simulation page is written, describing the real product's look in detail. (A shared UI kit was tried the same day and dropped from the prompts: pages came out generic. It stays loaded only for pages built with it.) Every page defaults to a modern font, and the AI must use a modern UI typeface.
- 2026-11-15: Code editor for any language (35, or the candidate's pick); JavaScript and Python run in the browser, the rest on Judge0. Environment library: every simulation built is saved and reused for later tests of the same kind of product.
- 2026-11-15: Simulation library with review: one simulation per app, every build sent to the Corprax team for approval (admin panel), approved builds become the app's next version, later tests build on the latest version and add features. Corprax can build apps for the library; stale versions can be merged onto the latest.
- 2026-11-15: Vetter renamed Corprax. Customer Support Agent role: Ticket Triage & SLAs module (Junior, Mid-level, Senior; hands-on help desk queues from Mid-level) and the Bloomvale job simulation, on a hand-built modern help desk (Deskly).
- 2026-11-17: Every Corprax job simulation follows one 40-minute shape on the desktop: Briefing (2 min, not marked), Core task (12), Curveball (6), Juggling and judgement (10), Report back (7), plus 3 min buffer. Each part's brief shows at the top of the desktop with its clock, and its emails land as it starts. Data pre-loaded, at most 3 environments, the report marked on the planted issue too. The question sets before the desktop were removed.
- **Try an AI-made job simulation live.** Since 2026-11-17 the home chat plans a job simulation as the five parts and Build writes the desktop day in two requests (`/api/write-job-sim`, stage world then script; server/writeJobSim.ts), checked in src/lib/jobSimBuild.ts and sent back once to fix. Never run against the real AI yet: check each request finishes inside Vercel's 300s (raise maxDuration once on Vercel Pro; JOB_SIM_MODEL can pick a faster model), how often the fix round is needed, and that the day really uses the job description. It can't build a custom app (a CRM, a help desk) on the desktop yet: only Spreadsheet, Browser pages, Database and Code.
- **Full screen during tests: try it in browsers.** Tests now go full screen on Begin; leaving it is counted and timed in the integrity report and covers the test until the candidate goes back. Not available on iPhone (the browser doesn't allow it), so there it's not asked for. Pressing Escape always leaves full screen in the browser, so candidates who press it by habit are flagged too: watch whether that's noisy.
- **Try CV import live.** Candidates can fill their profile from a CV (PDF up to 3MB, or pasted CV/LinkedIn text) via `/api/read-cv` (server/readCv.ts, Haiku by default, `CV_MODEL` to change). Corprax pays; signed-in only, 8 an hour per person, counted in memory on each server instance (so not a hard limit on Vercel). Not run against the real AI yet. Word files aren't read: candidates are told to save as PDF or paste.

## Candidate's target role (2026-11-17)
- Sign-up now asks "What job are you after?" and saves it on the profile as `targetRole` (src/lib/signUpRole.ts → App). Home's Start here, the profile path and the Tests page already start from it.
- Still to do: rank the Discover feed by it (results, jobs and posts for that role first, src/lib/feed.ts `buildFeed`).
- Google sign-up: a new candidate who didn't pick a job first is asked for it straight after (2026-11-22).

## Account deletion (built 2026-12-11)
Candidates and colleagues: account menu → Delete account (type DELETE + password/Google), deleted at once. Company owners: same menu asks the Corprax team to close the company (admin panel → Accounts, within 30 days). Admins: Accounts tab finds anyone by email/uid and deletes them or closes their company (Stripe subscriptions cancelled, invoices kept). Code: src/lib/accountDeletion.ts; privacy/terms updated in src/data/legal.ts.
- [x] Deploy firestore.rules: deletion doesn't work live until then (`firebase deploy --only firestore:rules`)
- [ ] Admin-deleted sign-ins: removed the next time they're used, or by hand in Firebase Authentication (no admin key on the server)
- [ ] Lawyer review: candidate deletion also wipes their applications/notes held for companies (companies told in candidate-data page)
- [ ] Not covered: a pending/rejected company sign-up whose account owns a review-* company must ask (owner rule); data export (still by email)

## Team page and training/tests tidy-up (asked 2026-12-17, built 2026-12-17)
- [x] Team: one table of everyone (owner, business colleagues, job seekers on the team, invites) with role and Hire set in place; a row opens to the tests sent to them with scores, and their Corprax scores (src/components/TeamPage.tsx)
- [x] Training: describe what the team needs → AI training builder; Courses tab (library courses that end in a Corprax test, sent with that test so it's scored: Assignment.courseId); Made for you; Live with a tutor; progress and scores on each
- [x] Training made to order (user 2026-12-17): describe → AI overview (changed by asking) → Book a call (phone, times, people, notes) → trainingRequests; admin panel tab "Training requests" moves them on (contacted / call booked / being made / delivered / closed) with a note; company sees status under Made for you
- [x] Team tabs: People (table, role + Hire switch in place), Invites & requests, Roles (what each role can do + who has it)
- [x] Team: each person's tests, training and documents (Assigned column + Done ring, last column); expanded row lists all three with status; Onboarding tab: company documents (handbook, policy, contract, form; link or text), onboarding pack, send to people with a sign-by date, who signed; people sign in My work (type their name) (2026-12-17; not clicked through with real team members)
- [x] Team ↔ Company Map (2026-12-17): everyone at the company synced onto the map in the background; Department dropdown in People edits the map; Invite on map people not on Corprax (linked by address on join). Not tried live
- [ ] Onboarding pack sent automatically when someone joins (today: "Send the pack to N" button)
- [x] Deploy firestore.rules (assignments take courseId; trainingRequests; companyDocs + docSigns)
- [ ] Notify the Corprax team (email) when a training call is requested; today it only shows in the admin panel
- [x] Team tabs Departments (from the Company Map, filter People by department), Skills (grid of proven skills + gaps → Train the team), Activity (joins, invites, tests sent/started/finished, certificates, role changes) (2026-12-17; not clicked through with real data)
- [ ] Business colleagues can't be sent tests or courses (assignments go to team members only): decide whether they should
- [ ] Not clicked through in a browser yet

## Job seekers in company mode (asked 2026-12-17, built 2026-12-17)
User decided: everyone at a company gets the owner's Work | Hire screen, Work by default; Hire only once the owner or an admin grants it on Team (job seekers on the team too). They KEEP their job-seeker account (profile, CV, tests, applications untouched; the company never sees their job search); company access sits on top and goes when they leave the team.
- [x] "Switch to" in the account menu: Job seeking, or each company whose team they're on → that company's Work | Hire screen (src/lib/companySide.ts, kept per browser by membership id; from hire.corprax.app it opens corprax.app/?side=<membership>)
- [x] The company's data loads for them (viewer acts as the company's; without Hire, no applicants/leads/drafts/trials/candidate results are loaded, for colleagues too)
- [x] Server: requests carry X-Corprax-Company; whoIsAsking accepts an active team member as that company; candidate results and buying credit need Hire (canHire)
- [x] Rules: atCompany (colleague or on the team) for assignments, training bookings, Company Map, mapRoles, members, managing people; job notifications need Hire; rule tests added
- [x] Deploy firestore.rules
- [ ] Try live: job seeker joins a team → Switch to → Work; owner gives Hire → Hire opens; leave the team → back to job seeking
- [x] On a company's side: My work in the Work menu (training, tests, documents, certificates), for everyone at the company (2026-12-18)

## No sign-up check for companies (asked 2026-12-18, built 2026-12-18)
Companies without a work email open at once; anyone still waiting opens automatically on next sign-in. Admin → Approvals → Companies lists every company (search, owner, plan, joined, Suspend/Open).
- [ ] Deploy firestore.rules (sign-up opens the company; waiting owners open their own)

## Editing jobs (asked 2026-12-18, built 2026-12-18)
"Edit job" on a job's page: title, department, location, work type, employment type, experience, salary, closing/start dates, description and the four lists. Tests/visibility stay where they were.

## Leaving a company (asked 2026-12-18, built 2026-12-18)
- [x] Settings → Account → "Your organisations": Leave (asked twice). Job seekers leave a company's team (membership deleted; off its side straight away). Business colleagues leave their company: account goes back to "Choose your company" (join another or set one up; a new company under the domain they left goes to the Corprax team's check). Owners can't leave (close the company by deleting the account)
- [x] Waiting to join: "Choose another company" takes the request back
- [x] Rules: users update for leaving (not the owner) + rule tests
- [x] Deploy firestore.rules (user, 2026-12-18)
- [ ] Deploy firestore.rules again: admin may update member records (plan-limits sweep, 2026-12-18)

## AI chat for everyone in Work (asked 2026-12-18, built 2026-12-18)
- [x] Work's Home (the AI chat, WorkHome) open to every company and everyone in it while the rest of Work is closed: first in the Work menu, Work opens on it, Create with AI shown in Work. Members' new boards refused politely (managers and up make boards)
- [x] Work for a job seeker on a team always opens the company's Work screen (last company used), no Switch to needed (2026-12-18). Old job-seeker Work page only for people not on a team (invitations)
- [ ] Try live: job seeker on a team → Me → Work → company's Home chat; My work → start sent training, open a sent course, sign a document


## Docs & notes in Project manager (asked and built 2026-12-23)
- [x] Shared company pages (src/lib/companyNotes.ts, src/components/CompanyNotes.tsx): search, pin, starters, tables, links, autosave, a choice when two people edit at once; the home chat reads the start of the latest 20
- [ ] Deploy firestore.rules (companyNotes); until then the page can't load or save on the live site
- [ ] Fix or update the rules check "cannot pass herself off as a company" (tests/rules.test.mjs, not to do with Docs & notes)
