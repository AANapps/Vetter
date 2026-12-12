import { WORK_CRM_OPEN, WORK_OPEN } from './features';

/**
 * Corprax shows people where things are done (user, 2026-12-12): asking Hire's chat to make an agent, an automation,
 * the Company Map or a CRM board answers with a button into Work; asking Work's chats to hire, make a test or find
 * candidates answers with a button into Hire. Worked out here, with no AI, so it's instant and free.
 *
 * Only asks to DO something there are caught (create, build, set up, open…); questions about the other side ("how
 * many agents do we have?") still go to the chat, which knows the whole company.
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
  { test: /\b(ai )?agents?\b|\bchat ?bots?\b|\bbots?\b/i, tab: 'business-agents', what: 'AI agents', button: 'Open Agents in Work', soon: true },
  { test: /\bautomations?\b|\bautomate\b|\bworkflows?\b|\bzaps?\b/i, tab: 'business-map', what: 'Automations', button: 'Open Automations in Work', soon: true },
  { test: /\bcompany map\b|\borg(anisation|anization)? ?chart\b|\bmap (of )?(our|my|the) (company|business|teams?|processes)\b/i, tab: 'business-map', what: 'The Company Map', button: 'Open the Company Map in Work', soon: true },
  { test: /\bcrm\b|\bdeals?\b|\bsales (pipeline|leads?)\b|\bcontacts?\b|\bcustomer accounts?\b/i, tab: 'business-projects', what: 'The CRM', button: 'Open the CRM in Work' },
  { test: /\b(project|kanban|task) ?boards?\b|\bproject manag(er|ement)\b|\bto-?do list\b|\bprojects?\b/i, tab: 'business-projects', what: 'Project boards', button: 'Open the Project manager in Work', soon: true },
];

// Hire's things
const HIRE_RULES: Rule[] = [
  { test: /\bjob sim(ulation)?s?\b|\bassessments?\b|\bskills? tests?\b|\b(a |the )?tests? for\b|\bmake (a |me a )?test\b|\bcreate (a )?test\b/i, tab: 'business-home', what: 'Job simulations and tests', button: 'Create it in Hire' },
  { test: /\bcandidates?\b|\bapplicants?\b|\bhire\b|\bhiring\b|\brecruit(ing|ment)?\b|\bpost (a )?job\b|\bjob (post|ad|advert|listing)s?\b|\binterview(s|ing)?\b/i, tab: 'business-home', what: 'Hiring', button: 'Go to Hire' },
  { test: /\btrain(ing)? (my|our|the) (team|staff|people)\b|\bonboarding training\b|\bupskill\b|\bbootcamps?\b/i, tab: 'business-training', what: 'Training your team', button: 'Open Training in Hire' },
];

const first = (rules: Rule[], text: string) => rules.find((r) => r.test.test(text));
// Talking about a person or a role, so it's about hiring
const ROLE = /\b(someone|somebody|person|people|role|roles|job|jobs|engineers?|developers?|analysts?|specialists?|admins?|administrators?|consultants?|executives?|reps?|staff|employees?|freelancers?)\b/i;

// Where a message belongs, when that's the other product; null when it belongs here (or it's just a question)
// The Corprax team sees all of Work, open; App.tsx sets this once it knows who's signed in
let admin = false;
export const setRouteAdmin = (v: boolean) => (admin = v);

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
