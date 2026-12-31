import { Question, TestRole } from '../types';

// Industries and the roles within them, as listed on the Tests page
export const ROLE_GROUPS: { industry: string; roles: TestRole[] }[] = [
  { industry: 'Software Engineering', roles: ['Software Developer', 'Frontend Engineer', 'Backend Engineer', 'Full Stack Engineer', 'Platform & DevOps', 'Cloud Engineer', 'QA Engineer'] },
  { industry: 'AI', roles: ['AI Engineer', 'AI Consultant'] },
  { industry: 'Data & Analytics', roles: ['Data Analyst', 'Data Scientist', 'Data Engineer'] },
  { industry: 'Cyber Security', roles: ['SOC Analyst'] },
  { industry: 'IT & Systems', roles: ['IT Support Specialist', 'Network Engineer', 'Systems Analyst'] },
  { industry: 'Design', roles: ['UX/UI Designer'] },
  { industry: 'Customer Support', roles: ['Customer Support Agent'] },
  { industry: 'Consulting & Business', roles: ['Consultant', 'Business Analyst'] },
  { industry: 'Finance & Accounting', roles: ['Financial Analyst', 'Accountant'] },
  { industry: 'Marketing & Sales', roles: ['Digital Marketer', 'Sales Representative'] },
  { industry: 'Healthcare', roles: ['Healthcare Professional', 'Nurse', 'Dental Nurse', 'Care Worker'] },
  { industry: 'Operations', roles: ['Project Manager'] },
  { industry: 'Trades', roles: ['Electrician', 'Plumber', 'Mechanic', 'Carpenter'] },
  { industry: 'Hospitality', roles: ['Chef', 'Barista', 'Front of House'] },
  { industry: 'Retail', roles: ['Retail Assistant'] },
  { industry: 'Skills games', roles: ['Any role'] },
];

// A role's tests in labelled sections, by tool or skill. The Tests page groups them under these headings, and the
// left menu lists them under the role. A test in no section is shown last, under "More tests"
export interface TestSection {
  id: string;
  label: string;
  blurb: string;
  testIds: string[];
}

export const ROLE_SECTIONS: Partial<Record<TestRole, TestSection[]>> = {
  'Customer Support Agent': [
    { id: 'triage', label: 'Ticket Support', blurb: 'Ranking a queue by urgency, and what to solve yourself or pass to Tier 2.', testIds: ['test-support-triage-01'] },
    { id: 'comms', label: 'Communication', blurb: 'Angry customers, explaining fixes simply, and bug reports.', testIds: ['test-cs-comms-01'] },
    { id: 'refunds', label: 'Refunds & Policy', blurb: 'Which refunds are allowed, processed with the right details.', testIds: ['test-cs-refunds-01'] },
    { id: 'troubleshooting', label: 'Troubleshooting', blurb: 'The real problem in a messy message, and a login chat.', testIds: ['test-cs-troubleshoot-01'] },
    { id: 'simulations', label: 'Job Simulation', blurb: 'A day on a plant shop’s support desk on a full desktop: email, the help desk, a courier’s site.', testIds: ['test-sim-support-01'] },
  ],
  'Data Analyst': [
    { id: 'fundamentals', label: 'Fundamentals', blurb: 'The core principles: the question, data quality, summarising, conclusions and communicating.', testIds: ['test-dafund-01'] },
    { id: 'excel', label: 'Excel', blurb: 'Cleaning, analysis, reports, a forecast and the findings, in a real spreadsheet.', testIds: ['test-da-excel'] },
    { id: 'sql', label: 'SQL', blurb: 'Querying, joining and checking data in a database.', testIds: ['test-da-sql'] },
    { id: 'power-bi', label: 'Power BI', blurb: 'Power Query, data models, DAX and reports.', testIds: ['test-da-powerbi'] },
    { id: 'python', label: 'Python', blurb: 'pandas for loading, cleaning and aggregating data.', testIds: ['test-da-python'] },
    { id: 'preparing', label: 'Importing & Cleaning', blurb: 'Getting messy files in without losing a row, and fixing bad data before it reaches a decision.', testIds: ['test-da-prep'] },
    { id: 'reporting', label: 'Dashboards & Reporting', blurb: 'Building a dashboard, and explaining it to the people who act on it.', testIds: ['test-da-reporting'] },
    { id: 'metrics', label: 'Metrics & Statistics', blurb: 'Business metrics, A/B tests and the statistics behind them.', testIds: ['test-da-metrics'] },
    { id: 'ai', label: 'AI for Analysts', blurb: 'Checking the queries, figures and summaries AI writes, and knowing where it helps; and a day working with AI agents.', testIds: ['test-da-ai', 'test-da-sim-ai'] },
    { id: 'project', label: 'Job Simulation', blurb: 'A day as a coffee chain’s analyst on a full desktop: emails, a spreadsheet, dashboards, a database and the intranet.', testIds: ['test-da-sim'] },
  ],
  'Software Developer': [
    { id: 'javascript', label: 'JavaScript', blurb: 'Arrays, objects, strings and async code in working programs.', testIds: ['test-sd-js'] },
    { id: 'debugging', label: 'Debugging', blurb: 'Stack traces, root causes, and fixing real bugs in running code.', testIds: ['test-sd-debug'] },
    { id: 'dsa', label: 'Data Structures & Algorithms', blurb: 'Complexity, the right structure, and classic problems solved in code.', testIds: ['test-sd-dsa'] },
    { id: 'apis', label: 'APIs & SQL', blurb: 'HTTP and REST, request handlers, and queries on a real database.', testIds: ['test-sd-api'] },
    { id: 'project', label: 'Job Simulation', blurb: 'A day as a developer on a full desktop.', testIds: ['test-sim-dev-01'] },
  ],
  'Frontend Engineer': [
    { id: 'javascript', label: 'JavaScript', blurb: 'Arrays, objects, strings and async code in working programs.', testIds: ['test-sd-js'] },
    { id: 'debugging', label: 'Debugging', blurb: 'Stack traces, root causes, and fixing real bugs in running code.', testIds: ['test-sd-debug'] },
    { id: 'dom', label: 'Browser & DOM', blurb: 'Layout, accessibility, performance and form validation.', testIds: ['test-fe-dom'] },
    { id: 'react', label: 'React', blurb: 'Hooks, state and rendering, a reducer and a product list.', testIds: ['test-fe-react'] },
    { id: 'project', label: 'Job Simulation', blurb: 'A day on an online shop’s frontend on a full desktop.', testIds: ['test-sim-fe-01'] },
  ],
  'Data Scientist': [
    {
      id: 'fundamentals',
      label: 'Fundamentals',
      blurb: 'Python and pandas, statistics, features, modelling and evaluation.',
      testIds: ['test-da-python', 'test-py-02', 'test-stats-01', 'test-feat-01', 'test-ml-01', 'test-eval-01'],
    },
    { id: 'project', label: 'Job Simulation', blurb: 'A morning as a fitness app’s data scientist on a full desktop: an A/B test, a tracking fault and a write-up.', testIds: ['test-sim-ds-01'] },
  ],
  'SOC Analyst': [
    {
      id: 'fundamentals',
      label: 'Fundamentals',
      blurb: 'Networks, Linux and Windows, logs, triage, phishing, reporting, and identity and cloud.',
      testIds: ['test-net-01', 'test-os-01', 'test-logs-01', 'test-triage-01', 'test-phish-01', 'test-ir-01', 'test-idcloud-01'],
    },
    { id: 'project', label: 'Job Simulation', blurb: 'A morning on a SOC desk on a full desktop: the alert queue, the logs, a compromised account and the report.', testIds: ['test-sim-soc-01'] },
  ],
  'AI Engineer': [
    {
      id: 'fundamentals',
      label: 'Fundamentals',
      blurb: 'Python, LLM APIs, prompts, RAG, agents, evaluation, guardrails and production.',
      testIds: ['test-pyeng-01', 'test-llmapi-01', 'test-prompt-01', 'test-rag-01', 'test-agents-01', 'test-llmeval-01', 'test-guard-01', 'test-llmops-01'],
    },
    { id: 'project', label: 'Job Simulation', blurb: 'A day on a help assistant on a full desktop: retrieval, the prompt, a prompt injection and redaction.', testIds: ['test-sim-aie-01'] },
  ],
  'AI Consultant': [
    {
      id: 'fundamentals',
      label: 'Fundamentals',
      blurb: 'AI tools, use cases, ROI, risk and law, change management and client communication.',
      testIds: ['test-aitools-01', 'test-usecase-01', 'test-roi-01', 'test-airisk-01', 'test-aichange-01', 'test-cs-01', 'test-prompt-01'],
    },
    { id: 'project', label: 'Final Project', blurb: 'Advise a small business: where to use AI, the ROI, the risks and a rollout.', testIds: ['test-sim-aic-01'] },
  ],
  // Roles with one skills test so far, and the job simulation
  'QA Engineer': [
    { id: 'cases', label: 'Test Cases', blurb: 'Writing cases that catch the bugs.', testIds: ['test-qatc-01'] },
    { id: 'data', label: 'Data & APIs', blurb: 'Checking the data and the API behind the screen.', testIds: ['test-qasql-01', 'test-qaapi-01'] },
    { id: 'project', label: 'Job Simulation', blurb: 'A day as the tester at an online bookshop.', testIds: ['test-sim-qa-01'] },
  ],
  'IT Support Specialist': [
    { id: 'skills', label: 'Accounts & Devices', blurb: 'Access, licences and a lost laptop in an IT admin console.', testIds: ['test-its-accounts'] },
    { id: 'project', label: 'Job Simulation', blurb: 'A morning on an architects’ IT desk on a full desktop: tickets, accounts, a suspicious request and a leaver.', testIds: ['test-sim-its-01'] },
  ],
  'Network Engineer': [
    { id: 'skills', label: 'Switching & Access Rules', blurb: 'VLANs, trunks, access lists and routes on real switch command lines.', testIds: ['test-net-switching'] },
    { id: 'project', label: 'Job Simulation', blurb: 'A morning keeping a college online in exam week on a full desktop, with real switch command lines.', testIds: ['test-sim-net-01'] },
  ],
  'Systems Analyst': [
    { id: 'skills', label: 'Data Mapping & Testing', blurb: 'What won’t load into a new system, and whether it does what was asked.', testIds: ['test-sa-mapping'] },
    { id: 'project', label: 'Job Simulation', blurb: 'A morning finding out why two systems don’t agree on a full desktop: failures, field mapping, test results and options.', testIds: ['test-sim-sa-01'] },
  ],
  'Cloud Engineer': [
    { id: 'skills', label: 'Operations & Security', blurb: 'A bad release, scaling, and closing what was left open.', testIds: ['test-cloud-ops'] },
    { id: 'project', label: 'Job Simulation', blurb: 'A morning running a ticket seller’s cloud on a full desktop: an outage, a public bucket, access and costs.', testIds: ['test-sim-cloud-01'] },
  ],
  'UX/UI Designer': [
    { id: 'skills', label: 'Interface Design & Accessibility', blurb: 'Screens people can read, tap and understand, in a design tool.', testIds: ['test-ux-interface'] },
    { id: 'project', label: 'Job Simulation', blurb: 'A morning on a booking app in a real design tool: usability findings, accessible fixes and developer handoff.', testIds: ['test-sim-ux-01'] },
  ],
  'Business Analyst': [
    { id: 'skills', label: 'Process Data & Requirements', blurb: 'A dashboard on a slow process, and requirements a team can build.', testIds: ['test-ba-process'] },
    { id: 'project', label: 'Job Simulation', blurb: 'A morning on an online repairs project on a full desktop: process data, user stories, scope and test defects.', testIds: ['test-sim-ba-01'] },
  ],
  'Project Manager': [
    { id: 'skills', label: 'Planning & Risk', blurb: 'A schedule with its slack, and an honest status report.', testIds: ['test-pm-planning'] },
    { id: 'project', label: 'Job Simulation', blurb: 'A morning running an exhibition project on a full desktop: the plan, the budget, a late supplier and the status report.', testIds: ['test-sim-pm-01'] },
  ],
  'Financial Analyst': [
    { id: 'skills', label: 'Forecasting & Dashboards', blurb: 'A forecast that moves with its assumptions, and a costs dashboard explained.', testIds: ['test-fa-forecasting'] },
    { id: 'project', label: 'Job Simulation', blurb: 'A morning on monthly results on a full desktop: variances, price and volume, an investment case and the commentary.', testIds: ['test-sim-fa-01'] },
  ],
  Accountant: [
    { id: 'skills', label: 'Bookkeeping & Month End', blurb: 'The bank, bills, VAT and adjustments in accounts software.', testIds: ['test-acc-bookkeeping'] },
    { id: 'project', label: 'Job Simulation', blurb: 'Month end at a bakery in real accounts software: the bank, bills, journals and a payment fraud.', testIds: ['test-sim-acc-01'] },
  ],
  'Digital Marketer': [
    { id: 'skills', label: 'Paid Ads & Dashboards', blurb: 'An ads account by the numbers, and a dashboard of every channel.', testIds: ['test-dm-ads'] },
    { id: 'project', label: 'Job Simulation', blurb: 'A December morning running a shop’s ads on a full desktop: search terms, budgets, broken tracking and ad copy.', testIds: ['test-sim-dm-01'] },
  ],
};

// The sections the Tests page shows for a field: only when it is one role that has them
export const sectionsFor = (field: TestField | null): TestSection[] | null =>
  field && field.roles.length === 1 ? ROLE_SECTIONS[field.roles[0]] ?? null : null;

// A set of roles the Tests page can be narrowed to: one role, an industry, or a field from Home
export interface TestField {
  label: string;
  roles: TestRole[];
}

// The fields Home's moving strip offers, each opening the Tests page on its tests. They overlap on purpose:
// web development takes in frontend and backend
export const HOME_FIELDS: (TestField & { blurb: string; icon: FieldIcon })[] = [
  { label: 'Web Development', roles: ['Frontend Engineer', 'Backend Engineer', 'Full Stack Engineer'], blurb: 'Sites and apps, end to end', icon: 'globe' },
  { label: 'Front-end Development', roles: ['Frontend Engineer'], blurb: 'Interfaces people use', icon: 'layout' },
  { label: 'Data Analysis', roles: ['Data Analyst'], blurb: 'Numbers into decisions', icon: 'chart' },
  { label: 'Finance & Accounting', roles: ['Financial Analyst', 'Accountant'], blurb: 'Statements, margins and cash', icon: 'finance' },
  { label: 'Backend & APIs', roles: ['Backend Engineer'], blurb: 'Services and databases', icon: 'server' },
  { label: 'Marketing', roles: ['Digital Marketer'], blurb: 'Campaigns that pay back', icon: 'megaphone' },
  { label: 'Healthcare', roles: ['Healthcare Professional'], blurb: 'Safe, careful patient care', icon: 'health' },
  { label: 'Data Engineering', roles: ['Data Engineer'], blurb: 'Pipelines and warehouses', icon: 'database' },
  { label: 'Sales', roles: ['Sales Representative'], blurb: 'Pipeline, deals and closing', icon: 'handshake' },
  { label: 'Customer Support', roles: ['Customer Support Agent'], blurb: 'Tickets, targets and happy customers', icon: 'handshake' },
  { label: 'Cloud & DevOps', roles: ['Cloud Engineer', 'Platform & DevOps'], blurb: 'Systems that stay up', icon: 'cloud' },
  { label: 'Project Management', roles: ['Project Manager'], blurb: 'Plans delivered on time', icon: 'kanban' },
  { label: 'Software Testing', roles: ['QA Engineer'], blurb: 'Finding bugs first', icon: 'bug' },
  { label: 'Consulting', roles: ['Consultant', 'Business Analyst'], blurb: 'Cases, markets and advice', icon: 'briefcase' },
  { label: 'AI Engineering', roles: ['AI Engineer'], blurb: 'LLM apps that work and stay safe', icon: 'server' },
  { label: 'AI Consulting', roles: ['AI Consultant'], blurb: 'Where AI pays, and how to roll it out', icon: 'briefcase' },
  { label: 'Cyber Security', roles: ['SOC Analyst'], blurb: 'Alerts, attacks and incidents', icon: 'bug' },
  { label: 'IT Support & Networks', roles: ['IT Support Specialist', 'Network Engineer', 'Systems Analyst'], blurb: 'People and systems kept working', icon: 'server' },
  { label: 'UX & UI Design', roles: ['UX/UI Designer'], blurb: 'Screens anyone can use', icon: 'layout' },
  { label: 'Data Science', roles: ['Data Scientist'], blurb: 'Models you can trust', icon: 'chart' },
  { label: 'Software Development', roles: ['Software Developer'], blurb: 'Code that works and lasts', icon: 'layout' },
];

export type FieldIcon =
  | 'globe'
  | 'layout'
  | 'chart'
  | 'finance'
  | 'server'
  | 'megaphone'
  | 'health'
  | 'database'
  | 'handshake'
  | 'cloud'
  | 'kanban'
  | 'bug'
  | 'briefcase';

export const QUESTION_TYPE_LABELS: Record<Question['type'], string> = {
  sql: 'SQL',
  code: 'JavaScript',
  scenario: 'Scenario',
  choice: 'Multiple choice',
  schema: 'Schema design',
  multi: 'Select all that apply',
  text: 'Short answer',
  written: 'Written answer',
  case: 'Case study',
  order: 'Drag to order',
  match: 'Drag to match',
  sheet: 'Spreadsheet',
  database: 'SQL database',
  app: 'App simulation',
  email: 'Email reply',
  assistant: 'AI-assisted task',
  desktop: 'Desktop job simulation',
};

// "3 checks" for code tasks; answer-style questions say what's to pick or arrange
export function describeChecks(q: Question): string {
  switch (q.type) {
    case 'choice':
    case 'multi':
      return `${q.options?.length ?? 0} options`;
    case 'text':
      return 'one answer';
    case 'written':
      return `${q.rubric?.length ?? 0} marking points`;
    case 'assistant':
      return `work with AI, ${(q.rubric?.length ?? 0) + (q.assistant?.process.length ?? 0)} marking points`;
    case 'email':
      return `a reply, ${q.rubric?.length ?? 0} marking points`;
    case 'case':
      return 'to read';
    case 'order':
      return `${q.items?.length ?? 0} items`;
    case 'match':
      return `${q.pairs?.length ?? 0} pairs`;
    case 'sql':
      return q.testCases.length ? `${q.testCases.length} ${q.testCases.length === 1 ? 'check' : 'checks'}` : 'result checked';
    default:
      return `${q.testCases.length} ${q.testCases.length === 1 ? 'check' : 'checks'}`;
  }
}
