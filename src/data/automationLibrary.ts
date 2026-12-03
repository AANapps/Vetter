/**
 * The Automations area's library: ready-made automations from simple to complex, each one tryable in the lane view
 * (change who does a step, when it runs) and addable to the company's map (src/lib/workflowLanes.ts flowToOps). Made
 * up and generic: tool names are examples of what businesses commonly use.
 */
import { FLOWS, type Flow, type Who } from '../components/WorkflowExplorer';

// Shown automated: each step as Corprax would suggest it
const automated = (f: Flow, size: string, id: string, category: string): Flow => ({
  ...f,
  id,
  size,
  category,
  steps: f.steps.map((s) => ({ ...s, who: (s.suggest ?? s.who) as Who })),
});

const base = Object.fromEntries(FLOWS.map((f) => [f.id, f]));

export const AUTOMATION_LIBRARY: Flow[] = [
  {
    id: 'lib-enquiry',
    category: 'Sales',
    size: 'Simple',
    title: 'Reply to new enquiries',
    blurb: 'Answer website enquiries in minutes and log them in the CRM',
    lanes: ['Sales'],
    perMonth: 120,
    steps: [
      { id: 't', name: 'Enquiry form sent', lane: 0, col: 0, tool: 'Website form', minutes: 0, who: 'trigger', next: ['reply'] },
      { id: 'reply', name: 'Draft a reply', lane: 0, col: 1, tool: 'Outlook', minutes: 6, who: 'approve', suggest: 'approve', next: ['log'] },
      { id: 'log', name: 'Add lead to CRM', lane: 0, col: 2, tool: 'HubSpot', minutes: 3, who: 'agent', suggest: 'agent' },
    ],
  },
  {
    id: 'lib-report',
    category: 'Sales',
    size: 'Simple',
    title: 'Weekly sales report',
    blurb: 'Every Monday: pull the numbers, write a summary, share it',
    lanes: ['Sales'],
    perMonth: 4,
    when: 'weekly',
    steps: [
      { id: 't', name: 'Monday morning', lane: 0, col: 0, tool: 'Schedule', minutes: 0, who: 'trigger', next: ['pull'] },
      { id: 'pull', name: 'Pull the numbers', lane: 0, col: 1, tool: 'HubSpot', minutes: 30, who: 'agent', suggest: 'agent', next: ['write'] },
      { id: 'write', name: 'Write the summary', lane: 0, col: 2, tool: 'Google Sheets', minutes: 40, who: 'agent', suggest: 'agent', next: ['share'] },
      { id: 'share', name: 'Share with the team', lane: 0, col: 3, tool: 'Slack', minutes: 5, who: 'approve', suggest: 'approve' },
    ],
  },
  {
    id: 'lib-chase',
    category: 'Finance',
    size: 'Medium',
    title: 'Chase overdue invoices',
    blurb: 'Remind late payers politely, escalate the stubborn ones',
    lanes: ['Finance', 'Sales'],
    perMonth: 60,
    steps: [
      { id: 't', name: 'Invoice overdue', lane: 0, col: 0, tool: 'Xero', minutes: 0, who: 'trigger', next: ['check'] },
      { id: 'check', name: 'Check if it’s paid', lane: 0, col: 1, tool: 'Stripe', minutes: 4, who: 'agent', suggest: 'agent', next: ['remind'] },
      { id: 'remind', name: 'Send a reminder', lane: 0, col: 2, tool: 'Outlook', minutes: 6, who: 'approve', suggest: 'approve', next: ['log', 'escalate'] },
      { id: 'log', name: 'Note it on the account', lane: 1, col: 3, tool: 'HubSpot', minutes: 3, who: 'agent', suggest: 'agent' },
      { id: 'escalate', name: 'Call after 3 reminders', lane: 0, col: 3, tool: 'Phone', minutes: 15, who: 'person', labels: undefined },
    ],
  },
  automated(base.small, 'Medium', 'lib-refund', 'Customer service'),
  automated(base.medium, 'Complex', 'lib-onboarding', 'Sales'),
  automated(base.large, 'Complex', 'lib-order', 'Operations'),
  {
    id: 'lib-triage',
    category: 'Customer service',
    size: 'Simple',
    title: 'Sort and answer tickets',
    blurb: 'Tag each ticket, draft the reply, send urgent ones to a person',
    lanes: ['Support'],
    perMonth: 400,
    steps: [
      { id: 't', name: 'Ticket arrives', lane: 0, col: 0, tool: 'Zendesk', minutes: 0, who: 'trigger', next: ['tag'] },
      { id: 'tag', name: 'Tag and route it', lane: 0, col: 1, tool: 'Zendesk', minutes: 2, who: 'agent', suggest: 'agent', next: ['draft', 'urgent'], labels: { draft: 'Routine', urgent: 'Urgent' } },
      { id: 'draft', name: 'Draft the reply', lane: 0, col: 2, tool: 'Help centre', minutes: 6, who: 'approve', suggest: 'approve' },
      { id: 'urgent', name: 'Call the customer', lane: 0, col: 2, row: 1, tool: 'Phone', minutes: 15, who: 'person' },
    ],
  },
  {
    id: 'lib-expenses',
    category: 'Finance',
    size: 'Simple',
    title: 'Approve expenses',
    blurb: 'Check each claim against the policy, a manager approves, then it’s paid',
    lanes: ['Finance'],
    perMonth: 80,
    steps: [
      { id: 't', name: 'Expense submitted', lane: 0, col: 0, tool: 'Expensify', minutes: 0, who: 'trigger', next: ['check'] },
      { id: 'check', name: 'Check against policy', lane: 0, col: 1, tool: 'Expense policy', minutes: 5, who: 'agent', suggest: 'agent', next: ['approve'] },
      { id: 'approve', name: 'Manager approves', lane: 0, col: 2, tool: 'Expensify', minutes: 2, who: 'person', next: ['pay'] },
      { id: 'pay', name: 'Pay the claim', lane: 0, col: 3, tool: 'Xero', minutes: 3, who: 'agent', suggest: 'agent' },
    ],
  },
  {
    id: 'lib-starter',
    category: 'People',
    size: 'Medium',
    title: 'Set up a new starter',
    blurb: 'Accounts, laptop and a welcome ready for day one',
    lanes: ['People', 'IT'],
    perMonth: 6,
    steps: [
      { id: 't', name: 'Offer accepted', lane: 0, col: 0, tool: 'BambooHR', minutes: 0, who: 'trigger', next: ['accounts', 'laptop'] },
      { id: 'accounts', name: 'Create their accounts', lane: 1, col: 1, tool: 'Google Workspace', minutes: 20, who: 'approve', suggest: 'approve', next: ['welcome'] },
      { id: 'laptop', name: 'Order a laptop', lane: 1, col: 1, row: 1, tool: 'Supplier portal', minutes: 15, who: 'person' },
      { id: 'welcome', name: 'Send the welcome pack', lane: 0, col: 2, tool: 'Slack', minutes: 10, who: 'agent', suggest: 'agent', next: ['plan'] },
      { id: 'plan', name: 'Plan their first week', lane: 0, col: 3, tool: 'Notion', minutes: 30, who: 'person' },
    ],
  },
  {
    id: 'lib-reorder',
    category: 'Operations',
    size: 'Simple',
    title: 'Reorder low stock',
    blurb: 'Every morning: find low stock, draft the order, email the supplier',
    lanes: ['Operations'],
    perMonth: 22,
    when: 'daily',
    time: '7:00',
    steps: [
      { id: 't', name: 'Every morning', lane: 0, col: 0, tool: 'Schedule', minutes: 0, who: 'trigger', next: ['check'] },
      { id: 'check', name: 'Check stock levels', lane: 0, col: 1, tool: 'Google Sheets', minutes: 15, who: 'agent', suggest: 'agent', next: ['po'] },
      { id: 'po', name: 'Draft the purchase order', lane: 0, col: 2, tool: 'Xero', minutes: 10, who: 'approve', suggest: 'approve', next: ['send'] },
      { id: 'send', name: 'Email the supplier', lane: 0, col: 3, tool: 'Outlook', minutes: 5, who: 'agent', suggest: 'agent' },
    ],
  },
  {
    id: 'lib-subscribers',
    category: 'Marketing',
    size: 'Simple',
    title: 'Welcome new subscribers',
    blurb: 'Tag by interest, send a welcome, pass hot leads to sales',
    lanes: ['Marketing', 'Sales'],
    perMonth: 250,
    steps: [
      { id: 't', name: 'New subscriber', lane: 0, col: 0, tool: 'Mailchimp', minutes: 0, who: 'trigger', next: ['tag'] },
      { id: 'tag', name: 'Tag by interest', lane: 0, col: 1, tool: 'Mailchimp', minutes: 2, who: 'agent', suggest: 'agent', next: ['welcome'] },
      { id: 'welcome', name: 'Send the welcome email', lane: 0, col: 2, tool: 'Mailchimp', minutes: 3, who: 'agent', suggest: 'agent', next: ['hot'] },
      { id: 'hot', name: 'Pass hot leads to sales', lane: 1, col: 3, tool: 'HubSpot', minutes: 4, who: 'approve', suggest: 'approve' },
    ],
  },
  {
    id: 'lib-access',
    category: 'IT',
    size: 'Medium',
    title: 'Handle access requests',
    blurb: 'Check the request against the role, a manager approves, access is granted and logged',
    lanes: ['IT'],
    perMonth: 60,
    steps: [
      { id: 't', name: 'Access requested', lane: 0, col: 0, tool: 'Slack', minutes: 0, who: 'trigger', next: ['policy'] },
      { id: 'policy', name: 'Check the role allows it', lane: 0, col: 1, tool: 'Okta', minutes: 5, who: 'agent', suggest: 'agent', next: ['approve'] },
      { id: 'approve', name: 'Manager approves', lane: 0, col: 2, tool: 'Slack', minutes: 2, who: 'person', next: ['grant'] },
      { id: 'grant', name: 'Grant the access', lane: 0, col: 3, tool: 'Okta', minutes: 5, who: 'approve', suggest: 'approve', next: ['log'] },
      { id: 'log', name: 'Log it', lane: 0, col: 4, tool: 'Jira', minutes: 3, who: 'agent', suggest: 'agent' },
    ],
  },
];

// The library's categories, in the order shown
export const LIBRARY_CATEGORIES = ['Sales', 'Marketing', 'Customer service', 'Finance', 'People', 'Operations', 'IT'];
