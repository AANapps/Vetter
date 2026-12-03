/**
 * Example AI agents (user, 2026-12-03): always on show in the AI Agents and Automations areas and in the Examples
 * pop-up, simple to advanced. Each one can be run on its worked example (scripted, nothing is called), changed (which
 * systems it may change, whether a person approves) and added to the map as a draft agent (src/lib/workflowLanes.ts
 * agentToOps). Made up and generic: tool names are examples of what businesses commonly use.
 */
export interface AgentExample {
  id: string;
  name: string;
  level: 'Simple' | 'Medium' | 'Advanced';
  // The library's category (src/data/automationLibrary.ts LIBRARY_CATEGORIES)
  category: string;
  team: string;
  purpose: string;
  instructions: string;
  trigger: string;
  systems: { name: string; access: 'read' | 'write'; detail: string }[];
  // The role it hands over to (and who approves, when a person approves)
  escalatesTo: string;
  approves: boolean;
  example: { input: string; steps: string[]; output: string };
}

export const AGENT_LIBRARY: AgentExample[] = [
  {
    id: 'ag-inbox',
    category: 'Customer service',
    name: 'Inbox sorter',
    level: 'Simple',
    team: 'Support',
    purpose: 'Reads new emails to the shared inbox, tags each one and opens a ticket for the right team.',
    instructions: 'Read each new email. Tag it as billing, technical, sales or other, set urgent when the customer can’t work, and open a ticket for that team. Never reply to the customer. Anything unclear goes to the support lead.',
    trigger: 'A new email arrives in the shared inbox',
    systems: [
      { name: 'Outlook', access: 'read', detail: 'Shared inbox' },
      { name: 'Zendesk', access: 'write', detail: 'New tickets' },
    ],
    escalatesTo: 'Support lead',
    approves: false,
    example: {
      input: '“Hi, we were charged twice for November and need one refunded before our month end. Order 4471.”',
      steps: ['Reads the email', 'Tags it Billing, not urgent', 'Opens a ticket for the Finance queue with the order number'],
      output: 'Ticket #2184 · Billing · “Charged twice for November, order 4471”',
    },
  },
  {
    id: 'ag-notes',
    category: 'Operations',
    name: 'Meeting notes writer',
    level: 'Simple',
    team: 'Operations',
    purpose: 'Turns each recorded call into short notes with decisions and actions, and files them.',
    instructions: 'From the call transcript, write a summary of up to five lines, then the decisions and each action with its owner and date. Don’t guess owners: write “owner needed”. File the notes in the team’s meeting page.',
    trigger: 'A recorded call ends',
    systems: [
      { name: 'Zoom', access: 'read', detail: 'Call transcripts' },
      { name: 'Notion', access: 'write', detail: 'Meeting notes page' },
    ],
    escalatesTo: 'Operations manager',
    approves: false,
    example: {
      input: 'A 30-minute call about moving the product launch.',
      steps: ['Reads the transcript', 'Picks out 2 decisions and 3 actions', 'Writes the notes in Notion'],
      output: 'Launch moves to 14 March · Priya updates the plan by Friday · Sam: owner needed for the press note',
    },
  },
  {
    id: 'ag-leads',
    category: 'Sales',
    name: 'Lead qualifier',
    level: 'Medium',
    team: 'Sales',
    purpose: 'Checks each new lead against who you sell to, scores it and gives good ones to a salesperson.',
    instructions: 'For each new lead, look up the company: size, sector and country. Score it 1 to 5 against our ideal customer. 4 or 5: assign it to the salesperson for that region with a one-line reason. 1 to 3: add it to the nurture list. Never email the lead.',
    trigger: 'A new lead is added to the CRM',
    systems: [
      { name: 'HubSpot', access: 'write', detail: 'Lead score, owner' },
      { name: 'LinkedIn', access: 'read', detail: 'Company profile' },
    ],
    escalatesTo: 'Sales manager',
    approves: false,
    example: {
      input: 'New lead: Jo Patel, Ops Director at a 120-person logistics firm in Leeds.',
      steps: ['Looks up the company: 120 staff, logistics, UK', 'Scores it 5: matches the ideal customer', 'Assigns it to the North sales rep'],
      output: 'Score 5 · Owner: North rep · “Mid-size UK logistics, ops buyer”',
    },
  },
  {
    id: 'ag-invoices',
    category: 'Finance',
    name: 'Invoice chaser',
    level: 'Medium',
    team: 'Finance',
    purpose: 'Drafts polite reminders for overdue invoices. A person approves each one before it’s sent.',
    instructions: 'Each morning, find invoices 7 or more days overdue. Draft a short, friendly reminder with the amount, due date and payment link. Third reminder: say a person will call. Never change an invoice or offer a discount. A person approves every email.',
    trigger: 'Every weekday at 9:00',
    systems: [
      { name: 'Xero', access: 'read', detail: 'Overdue invoices' },
      { name: 'Outlook', access: 'write', detail: 'Reminder emails' },
    ],
    escalatesTo: 'Finance manager',
    approves: true,
    example: {
      input: 'Invoice INV-0932, £1,840, 9 days overdue, no reminder sent yet.',
      steps: ['Finds INV-0932 is 9 days late', 'Drafts the first reminder with the payment link', 'Sends it to the finance manager to approve'],
      output: 'Draft waiting for approval: “A quick reminder that INV-0932 for £1,840 was due on 2 December…”',
    },
  },
  {
    id: 'ag-support',
    category: 'Customer service',
    name: 'Support reply drafter',
    level: 'Medium',
    team: 'Support',
    purpose: 'Drafts answers to support tickets from the help centre articles. An agent checks and sends.',
    instructions: 'Answer only from our help centre articles, and link the article you used. If no article covers it, say so and leave it for a person. Match the customer’s tone, keep it under 120 words. A support agent approves each reply.',
    trigger: 'A ticket is assigned to the support queue',
    systems: [
      { name: 'Zendesk', access: 'write', detail: 'Draft replies' },
      { name: 'Help centre', access: 'read', detail: 'Articles' },
    ],
    escalatesTo: 'Support lead',
    approves: true,
    example: {
      input: '“How do I add a second admin to our account?”',
      steps: ['Finds the article “Adding team members”', 'Drafts a 4-step answer with the link', 'Leaves it on the ticket for an agent to send'],
      output: 'Draft reply on ticket #2190, with the article linked',
    },
  },
  {
    id: 'ag-onboarding',
    category: 'People',
    name: 'New starter helper',
    level: 'Medium',
    team: 'People',
    purpose: 'Answers new starters’ questions in chat during their first month, from the handbook.',
    instructions: 'Answer new starters’ questions from the staff handbook and say which section you used. For pay, contracts, health or anything personal, don’t answer: pass it to HR and tell the person you have. Check in on day 1, 7 and 30.',
    trigger: 'A new starter joins, then each question they ask',
    systems: [
      { name: 'Slack', access: 'write', detail: 'Messages to new starters' },
      { name: 'Staff handbook', access: 'read', detail: 'Policies' },
      { name: 'BambooHR', access: 'read', detail: 'Start dates, managers' },
    ],
    escalatesTo: 'HR manager',
    approves: false,
    example: {
      input: '“When do I get paid, and how do I book holiday?”',
      steps: ['Answers holiday booking from handbook section 4', 'Sees a pay question: doesn’t answer it', 'Passes the pay question to HR and tells the starter'],
      output: 'Holiday: book in BambooHR (handbook 4.2). Pay: “I’ve asked HR to get back to you today.”',
    },
  },
  {
    id: 'ag-report',
    category: 'Operations',
    name: 'Weekly report writer',
    level: 'Advanced',
    team: 'Operations',
    purpose: 'Pulls the week’s numbers from several tools, explains what changed and posts the report.',
    instructions: 'Every Monday, take last week’s sales, support and delivery numbers. Compare with the week before and the 4-week average. Write the three biggest changes and a likely reason for each, marked as a guess when it is one. Post to the leadership channel. Never change source data.',
    trigger: 'Every Monday at 8:00',
    systems: [
      { name: 'HubSpot', access: 'read', detail: 'Deals won' },
      { name: 'Zendesk', access: 'read', detail: 'Tickets and response times' },
      { name: 'Google Sheets', access: 'read', detail: 'Deliveries' },
      { name: 'Slack', access: 'write', detail: 'Leadership channel' },
    ],
    escalatesTo: 'Operations manager',
    approves: false,
    example: {
      input: 'Last week’s numbers from three tools.',
      steps: ['Pulls sales, tickets and deliveries', 'Finds: tickets up 31%, sales flat, deliveries late up 2', 'Writes the report and posts it'],
      output: '“Tickets up 31%, mostly login problems after Tuesday’s release (likely cause)…”',
    },
  },
  {
    id: 'ag-refunds',
    category: 'Customer service',
    name: 'Refund checker',
    level: 'Advanced',
    team: 'Customer service',
    purpose: 'Checks refund requests against the policy and the order, and prepares the refund for approval.',
    instructions: 'Check each refund request against the refund policy and the order: date, item, condition, past refunds. Up to £50 and within policy: prepare the refund. Over £50, outside policy or a repeat refund: explain why and pass it to the team lead. A person approves every refund before it’s paid.',
    trigger: 'A refund request comes in',
    systems: [
      { name: 'Shopify', access: 'read', detail: 'Orders' },
      { name: 'Stripe', access: 'write', detail: 'Refunds (prepared, not paid)' },
      { name: 'Zendesk', access: 'write', detail: 'Ticket notes' },
    ],
    escalatesTo: 'Customer service lead',
    approves: true,
    example: {
      input: 'Refund request: £34 jacket, bought 12 days ago, unworn, first refund.',
      steps: ['Checks the order: 12 days, within the 30-day policy', 'Under £50, first refund: OK', 'Prepares the £34 refund and asks the team lead to approve'],
      output: 'Refund of £34 ready to approve · note added to the ticket',
    },
  },
  {
    id: 'ag-social',
    category: 'Marketing',
    name: 'Social post writer',
    level: 'Simple',
    team: 'Marketing',
    purpose: 'Drafts the week’s social posts from your blog and news, for a person to approve and schedule.',
    instructions: 'Each Monday, read the posts and news published last week. Draft 3 to 5 short social posts in our tone, each with a link and no more than two hashtags. Never post: a person approves and schedules them. Never make claims the source doesn’t make.',
    trigger: 'Every Monday at 9:00',
    systems: [
      { name: 'WordPress', access: 'read', detail: 'Blog posts' },
      { name: 'Buffer', access: 'write', detail: 'Draft posts' },
    ],
    escalatesTo: 'Marketing manager',
    approves: true,
    example: {
      input: 'Two new blog posts and one product update last week.',
      steps: ['Reads the 3 pieces', 'Drafts 4 posts with links', 'Leaves them in Buffer for approval'],
      output: '4 drafts waiting for the marketing manager in Buffer',
    },
  },
  {
    id: 'ag-it',
    category: 'IT',
    name: 'IT help desk agent',
    level: 'Advanced',
    team: 'IT',
    purpose: 'Answers staff IT questions, resets passwords after checking who’s asking, and logs every request.',
    instructions: 'Answer IT questions from the IT guide. For a password reset, check the request comes from the person’s own work account, then send a reset link: never set or see a password. Anything about access, devices or security goes to the IT lead. Log every request as a ticket.',
    trigger: 'A message to the IT help channel',
    systems: [
      { name: 'Slack', access: 'write', detail: 'IT help channel' },
      { name: 'Okta', access: 'write', detail: 'Password reset links' },
      { name: 'Jira', access: 'write', detail: 'IT tickets' },
    ],
    escalatesTo: 'IT lead',
    approves: false,
    example: {
      input: '“I’m locked out of my email after too many tries.”',
      steps: ['Checks the message came from their own account', 'Sends a password reset link through Okta', 'Logs ticket IT-311'],
      output: '“I’ve sent a reset link to your phone. It works for 15 minutes.” · IT-311 logged',
    },
  },
];
