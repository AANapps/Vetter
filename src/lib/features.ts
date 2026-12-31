// Workspaces (monday-style Projects & CRM, and candidates' Work mode on a company's boards) are in beta: hidden from
// everyone but the Corprax team until there's a workspaces manager. Companies keep Your team (Team, Training) and
// candidates keep their team's invitations and work from Home.
export const WORKSPACES_OPEN = false;

// Corprax Work (Home, Project manager, Agents, Company Map) is closed while it's finished (user, 2026-12-06: "allow
// users to just create job simulators for now"): companies see a coming-soon page there and start in Hire. Only the
// Corprax team (signed-in platform admins) sees the current version.
export const WORK_OPEN = false;

// While Work is closed, its CRM (Leads, Contacts, Accounts, Deals) is open to every company (user, 2026-12-11): the Work
// menu shows only CRM; Home, Agents and the Company Map are still being built (the Corprax team sees everything)
export const WORK_CRM_OPEN = true;

// ...and its Company Map too (user, 2026-12-14): drafted from the company's job descriptions, the way into Work. Agents
// and Automations stay coming soon, linked from the map
export const WORK_MAP_OPEN = true;

// The roles Corprax launches with: shown first to visitors ("pick a role, start now"). The rest of the library stays
// browsable. Next: Sales and Customer Success
export const LAUNCH_ROLES = ['Data Analyst', 'Customer Support Agent'] as const;

// Candidates never see a score, rank number or percentage for their own tests: they get feedback (what went well, what
// to work on). Companies still see scores; leaderboards show names in order without numbers (user, 2026-12-07)
export const CANDIDATE_SCORES = false;

// The affiliate programme (/affiliates) is hidden for now (user, 2026-12-07): no footer link, no account-menu portal,
// and /affiliates opens the normal app. Referral links (?ref=) are still remembered; /admin#affiliates stays.
export const AFFILIATES_OPEN = false;

// The AI workspace on simulations' desktops: an AI that sees every file on the computer by itself (user, 2026-12-30: made,
// not live). While closed no test's desktop shows it; the Corprax team can try it in Admin > Test lab
export const AI_WORKSPACE_OPEN = false;

// The live AI agent task at the end of the AI Engineer, AI Consultant and AI code review tests (data/modules/
// aiAgentTasks.ts). Off until the Anthropic account has credit and the 15 agents have been tried live: with no credit the
// agent can't work, and a quarter of each test's marks would be lost
export const AGENT_TASKS_OPEN = false;
