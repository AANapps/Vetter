# Corprax company model and Company Map

Corprax is evolving from a hiring and assessment platform into an operating environment for businesses: a structured,
interactive and increasingly executable model of how a company works. It connects people, AI agents, workflows,
software, data and decisions. Hiring, job simulations and training run on that model too. (User brief, 2026-11-30.)

## Phases

| Phase | Scope | State |
|---|---|---|
| 1 | Company Map: interactive graph, demo data, inspectors, search, filters, views, grouping; Departments / Workflows / AI Agents directories | **Built 2026-11-30** |
| 2 | Company model persisted per company (Firestore), editing (create/connect/move/group), version history + audit log, onboarding wizard (uploads, manual, extraction with confidence → human confirmation), server-enforced roles | **Built 2026-11-30** (rules need deploying) |
| 3 | Workflow builder, sandbox workflow simulator, agent simulator and evaluation (test suites, traces, scores, version tracking) | Not started |
| 4 | Data & integrations (server-side secrets, read-only default, real connection states), Agent Creation Studio, Intelligence, Forecasting, Reports | Not started |
| 5 | Candidate job simulations built from the map (isolated sandbox, temporary identity, expiry), external agent interfaces | Not started |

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
