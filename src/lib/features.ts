// Workspaces (monday-style Projects & CRM, and candidates' Work mode on a company's boards) are in beta: hidden from
// everyone but the Corprax team until there's a workspaces manager. Companies keep Your team (Team, Training) and
// candidates keep their team's invitations and work from Home.
export const WORKSPACES_OPEN = false;

// Corprax Work (Home, Project manager, Agents, Company Map) is closed while it's finished (user, 2026-12-06: "allow
// users to just create job simulators for now"): companies see a coming-soon page there and start in Hire. Only the
// Corprax team (signed-in platform admins) sees the current version.
export const WORK_OPEN = false;

// The roles Corprax launches with: shown first to visitors ("pick a role, start now"). The rest of the library stays
// browsable. Next: Sales and Customer Success
export const LAUNCH_ROLES = ['Data Analyst', 'Customer Support Agent'] as const;

// Candidates never see a score, rank number or percentage for their own tests: they get feedback (what went well, what
// to work on). Companies still see scores; leaderboards show names in order without numbers (user, 2026-12-07)
export const CANDIDATE_SCORES = false;

// The affiliate programme (/affiliates) is hidden for now (user, 2026-12-07): no footer link, no account-menu portal,
// and /affiliates opens the normal app. Referral links (?ref=) are still remembered; /admin#affiliates stays.
export const AFFILIATES_OPEN = false;
