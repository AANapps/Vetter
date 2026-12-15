import { WORK_CRM_OPEN, WORK_OPEN } from './features';

/**
 * Corprax shows people where things are done (user, 2026-12-12): asking Hire's chat to make an agent, an automation,
 * the Company Map or a CRM board answers with a button into Work; asking Work's chats to hire, make a test or find
 * candidates answers with a button into Hire. Worked out here, with no AI, so it's instant and free.
 *
 * Only asks to DO something there are caught (create, build, set up, open…); questions about the other side ("how
 * many agents do we have?") still go to the chat, which knows the whole company.
 *
 * Every chat also shows the way to everything else (user, 2026-12-12: "even editing profile"): your profile, company
 * info, plan and billing, inviting colleagues, deleting your account, the guides, and any page by name ("open my
 * jobs", "where are the candidates?"). Asks the chat does itself (creating a job, a test) still go to the AI.
 * A destination is an app tab, or "action:<name>" for a pop-up App.tsx opens (profile, company, plans, delete…).
 */

export type Product = 'hire' | 'work';

export interface CrossRoute {
  product: Product;
  // The app tab it opens (AppTab in Navigation.tsx)
  tab: string;
  // The button
  label: string;
  // The reply above it
  text: string;
}

const DO = /\b(create|creat|build|make|set ?up|setup|add|new|design|deploy|launch|start|open|show|go to|take me|manage|track|log|record|automate|connect|map out|run|train|find|hire|post|want|need|help me|how (do|can) i)\b/i;

type Rule = { test: RegExp; tab: string; what: string; button: string; soon?: boolean };

// Work's things, as people say them
const WORK_RULES: Rule[] = [
  // Testing an agent built elsewhere comes before making one (user, 2026-12-14)
  { test: /\b(test|evaluate|benchmark|check|score)\w* (my |our |an? |the )?(ai )?agents?\b|\bagent tests?\b/i, tab: 'business-agent-tests', what: 'Agent tests', button: 'Open Agent tests in Work', soon: true },
  { test: /\b(ai )?agents?\b|\bchat ?bots?\b|\bbots?\b/i, tab: 'business-agents', what: 'AI agents', button: 'Open Agents in Work', soon: true },
  { test: /\bautomations?\b|\bautomate\b|\bworkflows?\b|\bzaps?\b/i, tab: 'business-map', what: 'Automations', button: 'Open Automations in Work', soon: true },
  { test: /\bcompany map\b|\borg(anisation|anization)? ?chart\b|\bmap (of )?(our|my|the) (company|business|teams?|processes)\b/i, tab: 'business-map', what: 'The Company Map', button: 'Open the Company Map in Work' },
  { test: /\bcrm\b|\bdeals?\b|\bsales (pipeline|leads?)\b|\bcontacts?\b|\bcustomer accounts?\b/i, tab: 'business-projects', what: 'Project manager', button: 'Open Project manager in Work' },
  { test: /\b(project|kanban|task) ?boards?\b|\bproject manag(er|ement)\b|\bto-?do list\b|\bprojects?\b/i, tab: 'business-projects', what: 'Project boards', button: 'Open the Project manager in Work', soon: true },
];

// Hire's things
const HIRE_RULES: Rule[] = [
  { test: /\bjob sim(ulation)?s?\b|\bassessments?\b|\bskills? tests?\b|\b(a |the )?tests? for\b|\bmake (a |me a )?test\b|\bcreate (a )?test\b/i, tab: 'business-home', what: 'Job simulations and tests', button: 'Create it in Hire' },
  { test: /\bcandidates?\b|\bapplicants?\b|\bhire\b|\bhiring\b|\brecruit(ing|ment)?\b|\bpost (a )?job\b|\bjob (post|ad|advert|listing)s?\b|\binterview(s|ing)?\b/i, tab: 'business-home', what: 'Hiring', button: 'Go to Hire' },
  { test: /\btrain(ing)? (my|our|the) (team|staff|people)\b|\bonboarding training\b|\bupskill\b|\bbootcamps?\b/i, tab: 'business-training', what: 'Training your team', button: 'Open Training in Hire' },
];

const first = (rules: Rule[], text: string) => rules.find((r) => r.test.test(text));

// Going somewhere or changing a setting, rather than asking the chat to make something
const NAV = /\b(open|go to|goto|take me|show me|bring up|navigate|see|view|where('s| is| are| do i| can i| to)?|find|edit|change|update|manage|upload|set|cancel|delete|remove|close|get|invite|add|how (do|can|to) i|how to|i want to|can i)\b/i;

// Settings and pop-ups, the same on either side
const SETTINGS: Rule[] = [
  { test: /\bdelete (my |our )?(account|profile|data)\b|\bclose (my|our) (account|company)\b|\b(erase|remove) (all )?my data\b/i, tab: 'action:delete', what: 'Deleting your account', button: 'Delete account' },
  { test: /\b(change|reset|update|forgot|new) (my |the )?(password|email|e-mail)\b|\b(my )?password\b|\baccount settings\b|\bsettings\b/i, tab: 'action:settings', what: 'Your account settings (name, photo, email, password)', button: 'Account settings' },
  { test: /\binvite (a |my |our )?(colleagues?|co-?workers?|teammates?)\b|\binvite link\b|\b(colleague|co-?worker)s? (to|join)\b/i, tab: 'action:profile', what: 'Inviting colleagues', button: 'Get your invite link' },
  { test: /\bcompany (profile|info|information|details|page|logo|name|description|website|size|industry)\b|\bour (logo|website|company description)\b/i, tab: 'action:company', what: 'Your company info', button: 'Edit company info' },
  { test: /\bmy profile\b|\b(edit|change|update) (the |my )?profile\b|\bprofile (photo|picture|pic)\b|\bmy (name|photo|picture|avatar|job title)\b/i, tab: 'action:profile', what: 'Your profile', button: 'Edit your profile' },
  { test: /\b(my|our|the|a) (paid |current )?plan\b(?! (for|to|of))|\bplans and pricing\b|\b(billing|subscription|upgrade|downgrade|pricing|invoices?|receipts?|payment (method|details|card)|card details)\b|\bai credits?\b|\bcredits? (left|balance)\b|\btop ?up\b/i, tab: 'action:plans', what: 'Your plan, billing and AI credit', button: 'Plan and billing' },
  { test: /\bhow-?to guides?\b|\bguides?\b|\bhelp (page|docs|centre|center)\b|\btutorials?\b|\bdocumentation\b/i, tab: 'guides', what: 'The how-to guides', button: 'Open the guides' },
  { test: /\b(sign|log) ?out\b/i, tab: 'action:signout', what: 'Signing out', button: 'Sign out' },
];

// Pages by name, for "open…", "where is…", "take me to…"
const PAGES: (Rule & { product: Product })[] = [
  { product: 'hire', test: /\b(my |our |the )?jobs?( page| list)?\b/i, tab: 'business-jobs', what: 'Your jobs', button: 'Open Jobs' },
  { product: 'hire', test: /\b(my |our |the )?(candidates?|applicants?)( page| list)?\b/i, tab: 'business-candidates', what: 'Your candidates', button: 'Open Candidates' },
  { product: 'hire', test: /\b(my |our |the )?(tests?|job sim(ulation)?s?|assessments?)( page| list| library)?\b/i, tab: 'business-tests', what: 'Your tests and job simulations', button: 'Open Tests' },
  { product: 'hire', test: /\b(my |our |the )?team( page| members?)?\b/i, tab: 'business-team', what: 'Your team', button: 'Open Team' },
  { product: 'hire', test: /\b(the )?training( page)?\b|\bbootcamps?\b|\bcourses?\b/i, tab: 'business-training', what: 'Training', button: 'Open Training' },
  { product: 'hire', test: /\b(hire )?home\b|\bhiring chat\b/i, tab: 'business-home', what: 'Hire’s home', button: 'Open Hire' },
  { product: 'work', test: /\bcrm\b|\bdeals?\b|\bcontacts?\b|\bleads? board\b/i, tab: 'business-projects', what: 'Project manager', button: 'Open Project manager' },
  { product: 'work', test: /\b(test|evaluate|benchmark|check|score)\w* (my |our |an? |the )?(ai )?agents?\b|\bagent tests?\b/i, tab: 'business-agent-tests', what: 'Agent tests', button: 'Open Agent tests', soon: true },
  { product: 'work', test: /\b(ai )?agents?\b/i, tab: 'business-agents', what: 'AI agents', button: 'Open Agents', soon: true },
  { product: 'work', test: /\bcompany map\b|\bautomations?\b|\bworkflows?\b/i, tab: 'business-map', what: 'The Company Map', button: 'Open the Company Map', soon: true },
  { product: 'work', test: /\bproject (manager|boards?)\b|\bboards?\b/i, tab: 'business-projects', what: 'The Project manager', button: 'Open the Project manager', soon: true },
];

// The Corprax team sees all of Work, open; App.tsx sets this once it knows who's signed in
let admin = false;
export const setRouteAdmin = (v: boolean) => (admin = v);

// Anything to show the way to: settings first, then the other product, then a page by name
export function routeFor(text: string, here: Product, opts: { admin?: boolean } = { admin }): CrossRoute | null {
  const t = text.trim();
  if (!t) return null;
  if (NAV.test(t) || DO.test(t)) {
    const setting = first(SETTINGS, t);
    // "my profile" about a candidate's is not their own ("show me Sam's profile", "candidate profiles")
    if (setting && !(setting.tab === 'action:profile' && /\b(candidate|applicant|their|his|her|[a-z]+'s) profile/i.test(t)))
      return { product: here, tab: setting.tab, label: setting.button, text: `${setting.what}: you'll find it under your name in the menu, or use this button:` };
  }
  const cross = crossRoute(t, here, opts);
  if (cross) return cross;
  // A page by name, only when they ask to go there (making things stays with the chat)
  if (!/\b(open|go to|goto|take me|show me|bring up|navigate|where('s| is| are)|view|see (my|our|the|all))\b/i.test(t)) return null;
  const page = PAGES.find((p) => p.test.test(t));
  if (!page) return null;
  const open = opts.admin || WORK_OPEN || page.product === 'hire' || (page.tab === 'business-projects' && WORK_CRM_OPEN && !page.soon);
  return {
    product: page.product,
    tab: page.tab,
    label: page.button,
    text: page.product === here ? `${page.what}: here you go.` : open ? `${page.what} ${page.product === 'work' ? 'live in Corprax Work' : 'are in Corprax Hire'}. Here you go:` : `${page.what} will live in Corprax Work, which is coming soon. Have a look:`,
  };
}
// Talking about a person or a role, so it's about hiring
const ROLE = /\b(someone|somebody|person|people|role|roles|job|jobs|engineers?|developers?|analysts?|specialists?|admins?|administrators?|consultants?|executives?|reps?|staff|employees?|freelancers?)\b/i;

// Where a message belongs, when that's the other product; null when it belongs here (or it's just a question)
export function crossRoute(text: string, here: Product, opts: { admin?: boolean } = { admin }): CrossRoute | null {
  const t = text.trim();
  if (!t || !DO.test(t)) return null;
  const work = first(WORK_RULES, t);
  const hire = first(HIRE_RULES, t);
  if (here === 'hire') {
    // Anything about hiring stays in Hire's chat, even when it names Work's things ("a test for a CRM admin", "we need
    // an automation engineer")
    if (!work || hire || ROLE.test(t)) return null;
    const open = opts.admin || WORK_OPEN || (work.tab === 'business-projects' && WORK_CRM_OPEN && !work.soon);
    return {
      product: 'work',
      tab: work.tab,
      label: work.button,
      text: open
        ? `${work.what} live in Corprax Work, not Hire. Use the Hire | Work switch at the top of the menu, or this button:`
        : `${work.what} will live in Corprax Work, which is coming soon. Have a look at what it will do:`,
    };
  }
  // In Work, only plain hiring asks go to Hire: anything that names Work's own things stays here
  if (!hire || work) return null;
  return {
    product: 'hire',
    tab: hire.tab,
    label: hire.button,
    text: `${hire.what} ${hire.what.endsWith('s') && !hire.what.startsWith('Hiring') ? 'are' : 'is'} done in Corprax Hire. Use the Hire | Work switch at the top of the menu, or this button:`,
  };
}

// Opens an app tab from anywhere (App.tsx listens), so a chat deep in a page needn't be handed a way to navigate
export const GO_EVENT = 'corprax:go';
export const openTab = (tab: string) => window.dispatchEvent(new CustomEvent(GO_EVENT, { detail: tab }));
