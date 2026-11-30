# Corprax company model and Company Map

Corprax is evolving from a hiring and assessment platform into an operating environment for businesses: a structured,
interactive and increasingly executable model of how a company works. It connects people, AI agents, workflows,
software, data and decisions. Hiring, job simulations and training run on that model too. (User brief, 2026-11-30.)

## Phases

| Phase | Scope | State |
|---|---|---|
| 1 | Company Map: interactive graph, demo data, inspectors, search, filters, views, grouping; Departments / Workflows / AI Agents directories | **Built 2026-11-30** |
| 2 | Company model persisted per company (Firestore), editing (create/connect/move/group), version history + audit log, onboarding wizard (uploads, manual, extraction with confidence → human confirmation), server-enforced roles | Not started |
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

## Rules

- Never invent company data. Demo data is labelled on the canvas, in the inspector and in every directory.
- Anything extracted from a document or system stays `inferred` until a person confirms it.
- No agent shows as connected, no score shows as measured, until a real connection or run exists. Simulated results
  are always labelled as simulated.
- Agents may only reach systems in their declared scopes; the map flags access beyond them.
- Risks shown in the inspector are structural checks read off the map (sole approver, vacant role, no escalation
  path, unused system), never guessed performance.
- Credentials live on the server only (Vercel functions); the browser never sees them.

## Phase 1 known gaps

- The map is read-only: dragging and layout changes last for the session only; nothing is saved.
- Every company sees the same demo company until Phase 2 gives each one its own model.
- Permissions are declared on the model but not enforced on a server yet.
