# Corprax company model and Company Map

Corprax is evolving from a hiring and assessment platform into an operating environment for businesses: a structured,
interactive and increasingly executable model of how a company works. It connects people, AI agents, workflows,
software, data and decisions. Hiring, job simulations and training run on that model too. (User brief, 2026-11-30.)

## Phases

Summary (details of each phase below):

| Phase | Scope | State |
|---|---|---|
| 1 | Company Map: interactive graph, demo data, inspectors, search, filters, views, grouping; Departments / Workflows / AI Agents directories | **Built 2026-11-30** |
| 2 | Each company's own model: saving, editing, history/undo, audit log, roles enforced on the server, onboarding wizard, AI document extraction | **Built 2026-11-30** (rules need deploying) |
| 3 | Workflow builder, sandbox workflow simulator, agent simulator and evaluation | **Built 2026-11-30** |
| 4 | Data & integrations, Agent Creation Studio, Intelligence, Forecasting, Reports | **Built 2026-11-30** (needs CONNECTION_SECRET_KEY for stored credentials) |
| 5 | Candidate job simulations built from the map, external agent interfaces | **Built 2026-11-30** |

Restyled 2026-11-30 to a light, simple, slightly technical look (user: the dark/neon version looked like "AI slop").

### Phase 1: the Company Map (built 2026-11-30)
- Interactive graph as the company area's centrepiece (company menu → Operations → Company Map, `/business/map/`).
- 18 entity types (company, department, team, employee, job role, AI agent, workflow, task, decision, approval,
  application, database, API, integration, external service, document, event, KPI) in 6 classes. People, agents and
  systems always look different.
- Relationships kept apart: reporting, task flow, control flow, data flow, system access, holds role.
- Views: Everything, Organisation, Processes (one workflow at a time), Systems & data. Zoom, pan, minimap, search
  (Ctrl/⌘K), filters (type, department, verification, relationship), grouping by department or workflow, legend,
  optional data-flow animation.
- Inspector for every item and link: purpose, owner, inputs/outputs, connections, permissions, source and confidence,
  structural risks (sole approver, vacant role, agent with no escalation or reaching outside its scopes, unused
  system), metadata. Empty sections say what will fill them; nothing is invented.
- Directories: Departments, Workflows, AI Agents (with the agent adapter catalogue). Other areas show what they will
  do and which phase brings them.
- Demo company Halden Cloud (fictional, labelled everywhere): 90 items, 139 links, 4 workflows, 4 agents.

### Phase 2: each company maps itself (built 2026-11-30)
- Saved per company in Firestore; a browser-only map when the site runs without accounts; the demo is read-only.
- Editing: add any item (agents with provider, scopes, triggers, escalation), link by dragging, edit, delete,
  confirm, mark outdated, saved positions for everyone.
- Every change is a change set (before/after, who, when): audit log, version history, undo with conflict warnings.
- Roles owner / administrator / manager / developer / employee, plus per-item view/edit permissions, enforced in
  `firestore.rules` (tested in the emulator). Candidates and other companies can't read anything.
- Onboarding wizard: departments → people → systems → workflows → documents → save.
- Documents (PDF, Word, Excel, PowerPoint, CSV, text, images) read by Claude into proposals with evidence and
  confidence; the company picks what to add; added items stay **inferred** until a person confirms them. Free during
  the beta (user decision), rate-limited.
- **To do: deploy `firestore.rules`** so saving works on the live site.

### Phase 3: simulate workflows and test agents (built 2026-11-30)
- Visual workflow builder: new processes with steps, decision branches, approvals, integration and agent steps.
- Workflow simulator: pick a workflow on the map and run it in an isolated sandbox. Each step runs as a task,
  decision, system interaction or human approval. Test scenarios, synthetic data, exceptions, alternative paths and
  simulated agents. Every action, input, output, decision and error recorded. Compare the current process with a
  proposed one. Never touches live systems unless authorised execution is set up.
- Agent simulator and evaluation: connect agents from any provider through the adapters (`src/lib/agentAdapters.ts`:
  model provider, external endpoint, MCP server). Run several agents on the same company workflow and scenarios.
  Measure task completion, accuracy, policy compliance, reliability, tool use, escalation, security, latency and
  cost. Score breakdowns, action traces, failures, side-by-side comparisons. Repeatable test suites and agent version
  tracking. Simulated results always labelled as simulated, never shown as production results.
- Needs: a provider API key on the server for each agent provider.

### Phase 4: connect, create, advise, forecast, report (built 2026-11-30)
- Data & integrations: connect databases, business apps, APIs and external agent systems. Connection status, auth
  status, scopes, permissions, last sync, schemas, audit logs. Read-only by default. Credentials stored and used on
  the server only, never in the browser. Never shown as connected unless they really are.
- Agent Creation Studio: define an in-house agent's purpose, instructions, model provider, tools, systems, data
  access, permissions, triggers and escalation rules. Test environment, evaluation results, version history, approval
  before deployment. Agents appear on the map, linked to the workflows and systems they use, and can't reach beyond
  their permissions.
- Intelligence assistant: answers questions from the company model, authorised data, workflows and simulation
  results. Finds inefficient processes, duplicated systems, bottlenecks, risks, automation and agent opportunities.
  Each recommendation shows evidence, benefit, cost, risk, dependencies and uncertainty, with assumptions, estimates,
  measured facts and simulation outputs labelled.
- Forecasting: workload, cost, capacity, staffing, agent usage, process completion, expected savings. Scenarios such
  as current team vs human-agent collaboration vs more automation, with assumptions, sources, uncertainty and
  horizons. Never presented as guaranteed.
- Reports: operational health, workflow efficiency, AI readiness, agent performance, automation business cases,
  workforce forecasts, risk analysis. Each conclusion links back to its nodes, sources and simulation runs. Export
  where possible.
- Generating small internal apps from structured requirements (future): testable, permission-controlled, versioned,
  approved before deployment. No pretending arbitrary software can be generated safely without validation.
- Needs: secure secret storage on the server, and per-integration credentials from each company.

### Phase 5: job simulations from the map, external agents (built 2026-11-30)
- Candidate job simulations built from the company's own workflows, in a controlled sandbox with synthetic or
  specifically authorised data. Builds on the existing job-sim engine (desktop, work apps, AI overlay).
- Candidates get a temporary identity, restricted permissions, an isolated session and an expiry. They work only on
  their sandbox tasks: read-only to the company model, never touching nodes, workflows, databases, agent settings or
  live systems, and never given production credentials.
- Employers see results and evidence, with human oversight.
- External agent interfaces: outside agents connect to Corprax (endpoints, MCP) to be tested or to work within their
  granted scopes.

### What was built for Phases 3–5 (2026-11-30)

- **Workflow builder**: Workflows → New workflow, or Edit in builder; on the map in edit mode, select a step and add
  the next task, decision or approval; drag between items to link who does each step.
- **Workflow simulator** (`src/lib/simulation.ts`, Simulations → Workflow simulator): scenarios with synthetic data,
  branch per decision, answer per approval, failing steps and assumed minutes; scripted or live agents; traces with
  actors, inputs, outputs and would-be system calls (never sent); "Propose a change" copies a workflow to edit and
  compare; side-by-side comparison of runs.
- **Agent tests** (`src/lib/evaluation.ts`, `server/agentSim.ts`, Simulations → Agent tests): suites start with
  routine / hand-over / missing-data / planted-instruction cases; every case runs the agent for real in a sandbox
  (synthetic reads, recorded writes, refused writes without access); scored by fixed checks on what it did
  (completion, accuracy, policy, reliability over repeats, tool use, escalation, security), plus latency and model
  cost; compared across agents; results stored per agent version and config hash, labelled simulated. Adapters:
  Anthropic (server key), OpenAI (OPENAI_API_KEY), external https endpoints (sealed credentials); others say not
  configured.
- **Data & Integrations** (`server/connections.ts`, `src/lib/integrations.ts`): REST API, MCP server, external agent;
  read-only by default; credentials sealed on the server with AES-256-GCM (CONNECTION_SECRET_KEY) and never kept in
  the browser; real tests (GET, MCP initialize + tools/list, ping) to public https addresses only; schemas; audit
  log. Databases and other apps say they need a connector/API.
- **Agent Studio** (AI Agents → Create an agent / Studio): purpose, instructions, provider and model or connection,
  tools and data access, trigger, escalation, supervisor; drafts; version bump when changed after review; approval
  only by owners/admins after the version has been tested (enforced in rules); configuration export. Running agents
  live is not offered.
- **Intelligence** (`server/mapIntel.ts`): questions answered only from what the person can see; recommendations with
  evidence links, basis, benefit, cost, risk, dependencies and uncertainty.
- **Forecasting** (`src/lib/forecast.ts`): current vs human-agent collaboration vs more automation from the company's
  own volumes, minutes, costs and growth, with ranges.
- **Reports** (`src/lib/reports.ts`): operational health, workflow efficiency, AI readiness, agent performance,
  automation business case, workforce forecast, risk analysis; rule-built, basis labels, map links, Markdown and print.
- **Job Assessments** (`src/lib/assessments.ts`, `/assess/<link>`): pick a workflow and role, Corprax builds the tasks
  (do the step, choose the branch and say why, approve or reject and explain) with practice data; cleaned copy (no
  people's names), unguessable link that expires, hand in once without an account; employers review and score.
- **External agent interface**: the request/response an outside agent implements is shown under AI Agents.

Server settings these use: ANTHROPIC_API_KEY (already set), CONNECTION_SECRET_KEY (new: 32 random bytes, base64),
optional OPENAI_API_KEY, AGENT_SIM_MODEL, INTEL_MODEL, MAP_MODEL. All new data is covered by `firestore.rules`
(181 emulator tests), which must be deployed.

Not built (needs more than this app has): running agents live in production; direct database connectors; an inbound
gateway where outside agents call Corprax (needs a server credential for Firestore); generating internal apps.

### Agent strategy (recommended 2026-11-30, not yet confirmed by the user)
Simulator and evaluation first: testing any vendor's agent on a company's real workflows is what sets Corprax apart.
A light agent studio later, reusing the simulator's agent configuration. Hosting live agents much later, if at all;
until then a tested agent can be exported to run on the company's own platform.

### Rules for every phase
No fake AI outputs, scores, integrations or connections; demo data always labelled; inferred facts need a person to
confirm them; permissions enforced on the server; every change auditable; restrained, professional look.

### Prompt-first map, actions and one-click connections (built 2026-12-01)
The user asked for the map to run mainly on prompts, with as little typing and box-ticking as possible.
- **Sign-up**: companies can describe themselves (teams, tools, how work gets done). The empty map is prefilled with it, and one click ("Build my map") drafts the map (`/api/map-build`, free in beta, rate-limited). Step-by-step and documents remain as options.
- **Prompt bar** on the map (`src/components/map/PromptBar.tsx`, `src/lib/mapAgent.ts`, `server/mapAgent.ts`, `/api/map-agent`, company credit). One message does one of: build, change, automate, test or answer. It asks one question only when it can't act. What it adds is marked inferred (provenance `prompt`). "Looks right" confirms it; Undo reverts it. The tools named get Connect buttons.
- **Automate this** (also on each workflow in Workflows): every step gets one of: keep a person, automation (fixed rules, no AI), AI agent, agent + person approves, or remove. Corprax turns that into a planned copy of the workflow; the live one is untouched. New agents are drafts in the Agent Studio. The copy is simulated against the current flow; the agents can be tested on starter cases or replayed on real records from a connected tool.
- **Actions** (`src/lib/actions.ts`, `ActionBuilder.tsx`): Add action on a department, team, role or person (from the inspector or the prompt bar's + Action). Choose one of: send emails, reply to emails, update a spreadsheet, post a message, create a record, AI agent, or something else (handed to the prompt). Then fill a short form, or type and the AI fills it (`/api/fill-action`, Haiku). Email recipients can be typed or taken from a sheet column, sent one by one or as one email. Templates use `{{Column}}`. A preview shows each email. On the map an action is an Integration node (status planned), owned by the person or team, linked to its tool. It doesn't run live yet: that needs write access.
- **Connections** (`server/connectors.ts`, `src/lib/connectors.ts`, `ToolsPanel.tsx`) go through Nango (`NANGO_SECRET_KEY`), stored in `companies/{id}/mapTools`:
  - Read-only, using fixed read recipes: HubSpot tickets, Zendesk tickets, monday items, Outlook emails, Google Sheet rows, Jira issues.
  - Emails, phone numbers and card numbers are hidden on the server before anything leaves it.
  - Each connection shows an access log. Disconnect deletes the token at Nango. Connections unused for 90 days are disconnected.
  - Gmail is held until Google's review.
- **Menu**: Map, Workflows, AI Agents, Connections, Settings. The rest is under "More tools".

## Where the code is

- `src/lib/companyModel.ts`: the canonical model. 18 node kinds in 6 classes (org, human, agent, process, system,
  info); 6 edge kinds (reporting, task, control, data, access, assignment); verification (confirmed / inferred /
  unverified / outdated) and provenance (with confidence) on every node and edge; per-entity permissions over the
  roles owner, admin, manager, employee, developer, agent, candidate. Pure queries: `visibleGraph` (views + filters),
  `neighbours`, `inputsOutputs`, `searchNodes`, `structuralFindings`, `validateModel`.
- `src/lib/agentAdapters.ts`: provider-independent agent connections. Three adapter kinds (model provider, external
  agent endpoint, MCP server), what each needs on the server, and the `AgentAdapter` contract (`connect`, `step` →
  actions, outcome, latency, cost) that the simulator and evaluator will be built against. Nothing calls it yet.
- `src/lib/companyMapLayout.ts`: dagre layout. Org charts run top-down, processes and systems left-to-right.
  Grouping lays out each group separately, then the groups as blocks, so boxes never overlap.
- `src/data/demoCompany.ts`: **demo data**. Halden Cloud, a fictional B2B SaaS company: 90 entities, 139
  relationships, 4 workflows (Customer refund, New customer onboarding, Month-end close, New starter onboarding) and
  4 agents covering all three adapter kinds. No agent is connected, no evaluation has run and no KPI has a value.
- `src/components/map/`: `CompanyMapPage` (left nav with all 11 areas), `MapCanvas` (toolbar, React Flow canvas,
  filters, legend, Ctrl/⌘K command bar, status bar, session activity), `MapNodes`, `Inspector`, `mapTheme`.
- App wiring: company menu → Operations → **Company Map** (`business-map`, `/business/map/`), lazy-loaded. Candidates
  never get it (`canViewCompanyMap`).
- Tests: `npm test` (vitest, `src/lib/companyModel.test.ts`): model integrity, demo labelling, no fake
  connections/scores, views/filters, search, structural checks, access, layout.

## Phase 2 (built 2026-11-30)

- **Storage** (`src/lib/modelStore.ts`): per company in Firestore: `companies/{id}/mapNodes`, `mapEdges`, `mapMeta/model`
  (version + last change), `mapMeta/layout` (saved places per view), `mapAudit` (change sets), `mapRoles/{uid}`.
  Without accounts (the local demo app) the same interface keeps a map in the browser. The demo company is read-only.
- **Change sets** (`src/lib/modelChanges.ts`): every change is a list of operations with before and after, who and
  when. They are the audit log, the version history and undo (an undo is a new change set; conflicts with later
  edits are shown first). Deleting an item removes its links and clears references to it.
- **Roles** (owner, admin, manager, developer, employee; set in the map's Settings) and per-item view/edit
  permissions are enforced in `firestore.rules`: lists are filtered by role, edits need the right role on the item,
  only owners/admins change permissions or roles, every write must come with its audit entry in the same batch and
  bump the version by one (so two people can't both save at once), the audit log can't be changed or deleted and only
  owners/admins can read it. Other companies and candidates can't read anything. Tested in `npm run test:rules`.
- **Editing on the map**: Edit mode, Add (any kind, agents with provider, scopes, triggers, escalation), link by
  dragging between items (a guessed relationship type to confirm), edit/delete/confirm/mark outdated from the
  inspector, Delete key, saved places for everyone, History panel with undo, "N to review" queue for inferred and
  unverified items with Confirm all per source.
- **Onboarding wizard** (`src/components/map/Onboarding.tsx`): departments → people (imports the company's team) →
  systems → workflows (one step per line; "?" makes a decision, "Approve…" an approval) → documents → save as one
  change set. Typed-in items are confirmed by the person who added them.
- **Documents** (`src/lib/documentText.ts`, `server/extractModel.ts`, `src/lib/extraction.ts`): PDF and images are
  sent as files; Word, Excel and PowerPoint are unzipped in the browser (no library); CSV/text as text. Claude
  (Sonnet, `MAP_MODEL` to change) proposes entities and links with evidence and confidence; the company ticks what to
  add (under 50% starts unticked; things already on the map are matched by name); added items are **inferred** with
  their document, quote and confidence. **Free during the beta** (Corprax's cost): company accounts only, 20
  documents an hour per company.

## Rules

- Never invent company data. Demo data is labelled on the canvas, in the inspector and in every directory.
- Anything extracted from a document or system stays `inferred` until a person confirms it.
- No agent shows as connected, no score shows as measured, until a real connection or run exists. Simulated results
  are always labelled as simulated.
- Agents may only reach systems in their declared scopes; the map flags access beyond them.
- Risks shown in the inspector are structural checks read off the map (sole approver, vacant role, no escalation
  path, unused system), never guessed performance.
- Credentials live on the server only (Vercel functions); the browser never sees them.

## Known gaps (after Phase 2)

- `firestore.rules` must be deployed (`firebase deploy --only firestore:rules`) before saving works on the live site.
- New items take their automatic place; with many manual moves they can land on top of something (Reset layout fixes).
- Roles can only be given to colleagues who have joined the company on Corprax; the owner sees all of them,
  administrators only those who already have a role.
- No per-item permission editing for links in bulk; no import from connected systems (Phase 4).
- The audit log list shows the latest 300 change sets.
