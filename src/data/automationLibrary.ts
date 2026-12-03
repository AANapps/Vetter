/**
 * The Automations area's library: ready-made automations from simple to complex, each one tryable in the lane view
 * (change who does a step, when it runs) and addable to the company's map (src/lib/workflowLanes.ts flowToOps). Made
 * up and generic: tool names are examples of what businesses commonly use.
 */
import { FLOWS, type Flow, type Who } from '../components/WorkflowExplorer';

// Shown automated: each step as Corprax would suggest it
const automated = (f: Flow, size: string, id: string): Flow => ({
  ...f,
  id,
  size,
  steps: f.steps.map((s) => ({ ...s, who: (s.suggest ?? s.who) as Who })),
});

const base = Object.fromEntries(FLOWS.map((f) => [f.id, f]));

export const AUTOMATION_LIBRARY: Flow[] = [
  {
    id: 'lib-enquiry',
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
  automated(base.small, 'Medium', 'lib-refund'),
  automated(base.medium, 'Complex', 'lib-onboarding'),
  automated(base.large, 'Complex', 'lib-order'),
];
