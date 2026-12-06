/**
 * The apps an automation or agent can use, make.com style (user, 2026-12-06: "process must be exactly like make.com"):
 * pick an app, then one of its triggers, actions or searches, then fill that module's fields, using data from earlier
 * modules ({{2.Subject}}). Built-in "apps" cover what isn't a third-party tool: Schedule and Webhooks (triggers), Flow
 * control (Router), AI (agents) and Team (a person does it, or approves). Pure data, so it's tested without a browser.
 */

export type ModuleKind = 'trigger' | 'action' | 'search';
export type FieldKind = 'text' | 'textarea' | 'number' | 'select' | 'person' | 'agent';

export interface AppField {
  key: string;
  label: string;
  kind: FieldKind;
  options?: string[];
  placeholder?: string;
  required?: boolean;
}

export interface AppModule {
  id: string;
  label: string;
  kind: ModuleKind;
  hint: string;
  fields: AppField[];
  // What later modules can use from it
  outputs: string[];
  // Who does it, for the built-in Team and AI modules
  doer?: 'person' | 'approval' | 'agent' | 'router';
}

export interface AppDef {
  id: string;
  name: string;
  // A short mark for the round node, and its colour
  mark: string;
  color: string;
  category: 'Built-in' | 'Email & chat' | 'Work & projects' | 'Files & sheets' | 'Sales & support' | 'Finance' | 'Forms & calendar';
  // Other names it goes by on a company's map
  aliases?: string[];
  modules: AppModule[];
}

const t = (key: string, label: string, placeholder = '', required = false): AppField => ({ key, label, kind: 'text', placeholder, required });
const ta = (key: string, label: string, placeholder = '', required = false): AppField => ({ key, label, kind: 'textarea', placeholder, required });
const sel = (key: string, label: string, options: string[]): AppField => ({ key, label, kind: 'select', options });

const EMAIL_OUT = ['From', 'To', 'Subject', 'Body', 'Date', 'Attachments'];

export const APPS: AppDef[] = [
  // ---------- Built-in ----------
  {
    id: 'schedule',
    name: 'Schedule',
    mark: '⏱',
    color: '#0f766e',
    category: 'Built-in',
    modules: [
      { id: 'every', label: 'Run on a schedule', kind: 'trigger', hint: 'Every day, week or few minutes', fields: [sel('Run', 'Run', ['Every 15 minutes', 'Every hour', 'Every day', 'Every week', 'Every month']), t('At', 'At', 'e.g. 09:00'), t('On', 'On (week or month)', 'e.g. Monday, or the 1st')], outputs: ['Date', 'Time'] },
      { id: 'manual', label: 'When I press Run', kind: 'trigger', hint: 'Only when someone starts it', fields: [], outputs: ['Started by', 'Date'] },
    ],
  },
  {
    id: 'webhooks',
    name: 'Webhooks',
    mark: '⚡',
    color: '#9333ea',
    category: 'Built-in',
    modules: [
      { id: 'custom', label: 'Custom webhook', kind: 'trigger', hint: 'Another system sends data to a link', fields: [t('Name', 'Webhook name', 'e.g. Website enquiries')], outputs: ['Body', 'Headers'] },
      { id: 'http', label: 'Make an HTTP request', kind: 'action', hint: 'Call any web address or API', fields: [t('URL', 'URL', 'https://…', true), sel('Method', 'Method', ['GET', 'POST', 'PUT', 'PATCH', 'DELETE']), ta('Body', 'Body', '{ "name": "{{1.Name}}" }')], outputs: ['Status', 'Data'] },
    ],
  },
  {
    id: 'flow',
    name: 'Flow control',
    mark: '⑂',
    color: '#ea580c',
    category: 'Built-in',
    modules: [{ id: 'router', label: 'Router', kind: 'action', hint: 'Split into routes, each with its own filter', fields: [], outputs: [], doer: 'router' }],
  },
  {
    id: 'ai',
    name: 'AI',
    mark: 'AI',
    color: '#7c3aed',
    category: 'Built-in',
    modules: [
      { id: 'agent', label: 'Run an AI agent', kind: 'action', hint: 'An agent does the step and hands over when unsure', fields: [{ key: 'Agent', label: 'Agent', kind: 'agent' }, ta('Task', 'What it should do', 'e.g. Read {{1.Body}} and tag it billing or technical', true)], outputs: ['Result', 'Handed over'], doer: 'agent' },
      { id: 'ask', label: 'Ask AI', kind: 'action', hint: 'Write, summarise, sort or pull out details', fields: [ta('Prompt', 'Prompt', 'e.g. Summarise {{1.Body}} in two lines', true)], outputs: ['Answer'], doer: 'agent' },
    ],
  },
  {
    id: 'team',
    name: 'Team',
    mark: '👤',
    color: '#475569',
    category: 'Built-in',
    modules: [
      { id: 'task', label: 'Ask someone to do it', kind: 'action', hint: 'A person on the team does this step', fields: [{ key: 'Who', label: 'Who', kind: 'person' }, ta('Task', 'What to do', 'e.g. Call {{1.Name}} to book a start date', true)], outputs: ['Done by', 'Notes'], doer: 'person' },
      { id: 'approval', label: 'Ask for approval', kind: 'action', hint: 'Someone says yes or no before it goes on', fields: [{ key: 'Who', label: 'Who approves', kind: 'person' }, ta('Ask', 'What they approve', 'e.g. Refund of {{1.Amount}} to {{1.Customer}}', true)], outputs: ['Approved', 'Approved by', 'Comment'], doer: 'approval' },
    ],
  },

  // ---------- Email & chat ----------
  {
    id: 'outlook',
    name: 'Outlook',
    mark: 'O',
    color: '#0369a1',
    category: 'Email & chat',
    aliases: ['Microsoft Outlook', 'Outlook 365', 'Microsoft 365 Email', 'O365', 'Office 365', 'Microsoft 365'],
    modules: [
      { id: 'watch', label: 'Watch emails', kind: 'trigger', hint: 'A new email arrives', fields: [t('Folder', 'Folder', 'Inbox'), t('Filter', 'Only emails where', 'e.g. subject contains invoice')], outputs: EMAIL_OUT },
      { id: 'send', label: 'Send an email', kind: 'action', hint: '', fields: [t('To', 'To', 'name@company.com, or {{1.From}}', true), t('Subject', 'Subject', '', true), ta('Body', 'Message', 'Hi {{1.Name}},'), t('Attachments', 'Attachments', '{{2.File}}')], outputs: ['Message ID'] },
      { id: 'reply', label: 'Reply to an email', kind: 'action', hint: '', fields: [t('Email', 'Email to reply to', '{{1.Message ID}}', true), ta('Body', 'Reply', '', true)], outputs: ['Message ID'] },
      { id: 'draft', label: 'Create a draft', kind: 'action', hint: 'For someone to check and send', fields: [t('To', 'To', '', true), t('Subject', 'Subject'), ta('Body', 'Message')], outputs: ['Draft ID'] },
      { id: 'move', label: 'Move an email', kind: 'action', hint: '', fields: [t('Email', 'Email', '{{1.Message ID}}', true), t('Folder', 'To folder', 'e.g. Done', true)], outputs: [] },
      { id: 'search', label: 'Search emails', kind: 'search', hint: '', fields: [t('Query', 'Search for', 'e.g. from:{{1.Email}}', true)], outputs: EMAIL_OUT },
    ],
  },
  {
    id: 'gmail',
    name: 'Gmail',
    mark: 'G',
    color: '#b91c1c',
    category: 'Email & chat',
    aliases: ['Google Mail', 'Google Workspace'],
    modules: [
      { id: 'watch', label: 'Watch emails', kind: 'trigger', hint: 'A new email arrives', fields: [t('Label', 'Label', 'INBOX'), t('Filter', 'Only emails where', 'e.g. from:orders@shop.com')], outputs: EMAIL_OUT },
      { id: 'send', label: 'Send an email', kind: 'action', hint: '', fields: [t('To', 'To', '', true), t('Subject', 'Subject', '', true), ta('Body', 'Message')], outputs: ['Message ID'] },
      { id: 'reply', label: 'Reply to an email', kind: 'action', hint: '', fields: [t('Email', 'Email to reply to', '{{1.Message ID}}', true), ta('Body', 'Reply', '', true)], outputs: ['Message ID'] },
      { id: 'label', label: 'Add a label', kind: 'action', hint: '', fields: [t('Email', 'Email', '{{1.Message ID}}', true), t('Label', 'Label', '', true)], outputs: [] },
      { id: 'search', label: 'Search emails', kind: 'search', hint: '', fields: [t('Query', 'Search for', '', true)], outputs: EMAIL_OUT },
    ],
  },
  {
    id: 'teams',
    name: 'Microsoft Teams',
    mark: 'T',
    color: '#4f46e5',
    category: 'Email & chat',
    aliases: ['Teams', 'MS Teams'],
    modules: [
      { id: 'watch', label: 'Watch channel messages', kind: 'trigger', hint: 'A new message in a channel', fields: [t('Team', 'Team', '', true), t('Channel', 'Channel', '', true)], outputs: ['From', 'Message', 'Date'] },
      { id: 'post', label: 'Send a channel message', kind: 'action', hint: '', fields: [t('Team', 'Team', '', true), t('Channel', 'Channel', '', true), ta('Message', 'Message', '', true)], outputs: ['Message ID'] },
      { id: 'chat', label: 'Send a chat message', kind: 'action', hint: 'To one person', fields: [t('To', 'To', '', true), ta('Message', 'Message', '', true)], outputs: ['Message ID'] },
    ],
  },
  {
    id: 'slack',
    name: 'Slack',
    mark: 'S',
    color: '#7e22ce',
    category: 'Email & chat',
    modules: [
      { id: 'watch', label: 'Watch messages', kind: 'trigger', hint: 'A new message in a channel', fields: [t('Channel', 'Channel', '#general', true)], outputs: ['From', 'Message', 'Date'] },
      { id: 'post', label: 'Send a message', kind: 'action', hint: '', fields: [t('Channel', 'Channel or person', '#finance', true), ta('Message', 'Message', '', true)], outputs: ['Message ID'] },
    ],
  },
  {
    id: 'whatsapp',
    name: 'WhatsApp',
    mark: 'W',
    color: '#15803d',
    category: 'Email & chat',
    aliases: ['WhatsApp Business'],
    modules: [
      { id: 'watch', label: 'Watch messages', kind: 'trigger', hint: 'A customer messages you', fields: [], outputs: ['From', 'Phone', 'Message'] },
      { id: 'send', label: 'Send a message', kind: 'action', hint: '', fields: [t('To', 'Phone number', '', true), ta('Message', 'Message', '', true)], outputs: ['Message ID'] },
    ],
  },

  // ---------- Work & projects ----------
  {
    id: 'monday',
    name: 'monday.com',
    mark: 'm',
    color: '#db2777',
    category: 'Work & projects',
    aliases: ['monday', 'Monday', 'monday work management'],
    modules: [
      { id: 'watch-items', label: 'Watch new items', kind: 'trigger', hint: 'An item is added to a board', fields: [t('Board', 'Board', 'e.g. Delegates', true), t('Group', 'Group', '(any)')], outputs: ['Item ID', 'Name', 'Group', 'Status', 'Person', 'Date'] },
      { id: 'watch-column', label: 'Watch column values', kind: 'trigger', hint: 'A column changes, e.g. Status → Done', fields: [t('Board', 'Board', '', true), t('Column', 'Column', 'e.g. Status', true)], outputs: ['Item ID', 'Name', 'Column', 'Old value', 'New value'] },
      { id: 'create-item', label: 'Create an item', kind: 'action', hint: '', fields: [t('Board', 'Board', '', true), t('Group', 'Group'), t('Name', 'Item name', '{{1.Name}}', true), ta('Columns', 'Column values', 'One per line: Status = New')], outputs: ['Item ID', 'Name'] },
      { id: 'update-item', label: 'Update an item', kind: 'action', hint: '', fields: [t('Board', 'Board', '', true), t('Item', 'Item ID', '{{1.Item ID}}', true), ta('Columns', 'Column values', 'One per line: Status = Done')], outputs: ['Item ID'] },
      { id: 'update', label: 'Add an update', kind: 'action', hint: 'A comment on an item', fields: [t('Item', 'Item ID', '{{1.Item ID}}', true), ta('Text', 'Update', '', true)], outputs: ['Update ID'] },
      { id: 'search', label: 'Search items', kind: 'search', hint: 'Find items by a column value', fields: [t('Board', 'Board', '', true), t('Column', 'Column', '', true), t('Value', 'Value', '', true)], outputs: ['Item ID', 'Name', 'Status'] },
    ],
  },
  {
    id: 'trello',
    name: 'Trello',
    mark: 'Tr',
    color: '#1d4ed8',
    category: 'Work & projects',
    modules: [
      { id: 'watch', label: 'Watch cards', kind: 'trigger', hint: 'A card is added or moved', fields: [t('Board', 'Board', '', true), t('List', 'List')], outputs: ['Card ID', 'Name', 'List', 'Due'] },
      { id: 'create', label: 'Create a card', kind: 'action', hint: '', fields: [t('Board', 'Board', '', true), t('List', 'List', '', true), t('Name', 'Name', '', true), ta('Description', 'Description')], outputs: ['Card ID'] },
      { id: 'move', label: 'Move a card', kind: 'action', hint: '', fields: [t('Card', 'Card ID', '{{1.Card ID}}', true), t('List', 'To list', '', true)], outputs: [] },
    ],
  },
  {
    id: 'asana',
    name: 'Asana',
    mark: 'As',
    color: '#e11d48',
    category: 'Work & projects',
    modules: [
      { id: 'watch', label: 'Watch tasks', kind: 'trigger', hint: 'A task is added to a project', fields: [t('Project', 'Project', '', true)], outputs: ['Task ID', 'Name', 'Assignee', 'Due'] },
      { id: 'create', label: 'Create a task', kind: 'action', hint: '', fields: [t('Project', 'Project', '', true), t('Name', 'Name', '', true), t('Assignee', 'Assignee'), t('Due', 'Due date')], outputs: ['Task ID'] },
    ],
  },
  {
    id: 'notion',
    name: 'Notion',
    mark: 'N',
    color: '#334155',
    category: 'Work & projects',
    modules: [
      { id: 'watch', label: 'Watch database items', kind: 'trigger', hint: '', fields: [t('Database', 'Database', '', true)], outputs: ['Page ID', 'Title', 'Properties'] },
      { id: 'create', label: 'Create a database item', kind: 'action', hint: '', fields: [t('Database', 'Database', '', true), t('Title', 'Title', '', true), ta('Properties', 'Properties', 'One per line: Status = New')], outputs: ['Page ID'] },
    ],
  },

  // ---------- Files & sheets ----------
  {
    id: 'excel',
    name: 'Excel',
    mark: 'X',
    color: '#15803d',
    category: 'Files & sheets',
    aliases: ['Microsoft Excel', 'Excel 365', 'Excel Online'],
    modules: [
      { id: 'watch', label: 'Watch new rows', kind: 'trigger', hint: 'A row is added to a table', fields: [t('Workbook', 'Workbook', 'e.g. Bookings.xlsx', true), t('Table', 'Table or sheet', '', true)], outputs: ['Row', 'Columns'] },
      { id: 'add', label: 'Add a row', kind: 'action', hint: '', fields: [t('Workbook', 'Workbook', '', true), t('Table', 'Table or sheet', '', true), ta('Values', 'Values', 'One per line: Name = {{1.Name}}', true)], outputs: ['Row'] },
      { id: 'update', label: 'Update a row', kind: 'action', hint: '', fields: [t('Workbook', 'Workbook', '', true), t('Table', 'Table or sheet', '', true), t('Row', 'Row', '{{2.Row}}', true), ta('Values', 'Values', 'One per line: Status = Paid')], outputs: ['Row'] },
      { id: 'search', label: 'Search rows', kind: 'search', hint: '', fields: [t('Workbook', 'Workbook', '', true), t('Table', 'Table or sheet', '', true), t('Where', 'Where', 'e.g. Email = {{1.From}}', true)], outputs: ['Row', 'Columns'] },
    ],
  },
  {
    id: 'sheets',
    name: 'Google Sheets',
    mark: 'GS',
    color: '#16a34a',
    category: 'Files & sheets',
    aliases: ['Sheets', 'Google Sheet'],
    modules: [
      { id: 'watch', label: 'Watch new rows', kind: 'trigger', hint: '', fields: [t('Spreadsheet', 'Spreadsheet', '', true), t('Sheet', 'Sheet', 'Sheet1', true)], outputs: ['Row', 'Columns'] },
      { id: 'add', label: 'Add a row', kind: 'action', hint: '', fields: [t('Spreadsheet', 'Spreadsheet', '', true), t('Sheet', 'Sheet', '', true), ta('Values', 'Values', 'One per line: Name = {{1.Name}}', true)], outputs: ['Row'] },
      { id: 'update', label: 'Update a row', kind: 'action', hint: '', fields: [t('Spreadsheet', 'Spreadsheet', '', true), t('Sheet', 'Sheet', '', true), t('Row', 'Row', '', true), ta('Values', 'Values')], outputs: ['Row'] },
      { id: 'search', label: 'Search rows', kind: 'search', hint: '', fields: [t('Spreadsheet', 'Spreadsheet', '', true), t('Where', 'Where', '', true)], outputs: ['Row', 'Columns'] },
    ],
  },
  {
    id: 'onedrive',
    name: 'OneDrive',
    mark: 'OD',
    color: '#0284c7',
    category: 'Files & sheets',
    aliases: ['SharePoint', 'OneDrive for Business'],
    modules: [
      { id: 'watch', label: 'Watch files', kind: 'trigger', hint: 'A file is added to a folder', fields: [t('Folder', 'Folder', '', true)], outputs: ['File', 'Name', 'Link'] },
      { id: 'upload', label: 'Upload a file', kind: 'action', hint: '', fields: [t('Folder', 'Folder', '', true), t('File', 'File', '{{1.Attachments}}', true)], outputs: ['File', 'Link'] },
    ],
  },
  {
    id: 'drive',
    name: 'Google Drive',
    mark: 'GD',
    color: '#ca8a04',
    category: 'Files & sheets',
    modules: [
      { id: 'watch', label: 'Watch files', kind: 'trigger', hint: '', fields: [t('Folder', 'Folder', '', true)], outputs: ['File', 'Name', 'Link'] },
      { id: 'upload', label: 'Upload a file', kind: 'action', hint: '', fields: [t('Folder', 'Folder', '', true), t('File', 'File', '', true)], outputs: ['File', 'Link'] },
    ],
  },

  // ---------- Sales & support ----------
  {
    id: 'hubspot',
    name: 'HubSpot',
    mark: 'H',
    color: '#ea580c',
    category: 'Sales & support',
    modules: [
      { id: 'watch-contacts', label: 'Watch contacts', kind: 'trigger', hint: 'A contact is created', fields: [], outputs: ['Contact ID', 'Name', 'Email', 'Company'] },
      { id: 'watch-deals', label: 'Watch deals', kind: 'trigger', hint: 'A deal is created or changes stage', fields: [t('Stage', 'Only stage', 'e.g. Closed won')], outputs: ['Deal ID', 'Deal name', 'Amount', 'Stage', 'Owner'] },
      { id: 'create-contact', label: 'Create or update a contact', kind: 'action', hint: '', fields: [t('Email', 'Email', '', true), t('Name', 'Name'), t('Company', 'Company')], outputs: ['Contact ID'] },
      { id: 'create-deal', label: 'Create a deal', kind: 'action', hint: '', fields: [t('Name', 'Deal name', '', true), t('Amount', 'Amount'), t('Stage', 'Stage')], outputs: ['Deal ID'] },
      { id: 'search', label: 'Search contacts', kind: 'search', hint: '', fields: [t('Email', 'Email', '', true)], outputs: ['Contact ID', 'Name', 'Company'] },
    ],
  },
  {
    id: 'salesforce',
    name: 'Salesforce',
    mark: 'SF',
    color: '#0ea5e9',
    category: 'Sales & support',
    modules: [
      { id: 'watch', label: 'Watch records', kind: 'trigger', hint: 'A record is created or updated', fields: [sel('Object', 'Type', ['Lead', 'Contact', 'Account', 'Opportunity'])], outputs: ['Record ID', 'Name', 'Fields'] },
      { id: 'create', label: 'Create a record', kind: 'action', hint: '', fields: [sel('Object', 'Type', ['Lead', 'Contact', 'Account', 'Opportunity']), ta('Fields', 'Fields', 'One per line: Name = {{1.Name}}', true)], outputs: ['Record ID'] },
    ],
  },
  {
    id: 'zendesk',
    name: 'Zendesk',
    mark: 'Z',
    color: '#065f46',
    category: 'Sales & support',
    aliases: ['Freshdesk', 'Help desk'],
    modules: [
      { id: 'watch', label: 'Watch tickets', kind: 'trigger', hint: 'A ticket is opened', fields: [], outputs: ['Ticket ID', 'Subject', 'Requester', 'Priority', 'Description'] },
      { id: 'update', label: 'Update a ticket', kind: 'action', hint: '', fields: [t('Ticket', 'Ticket ID', '{{1.Ticket ID}}', true), sel('Status', 'Status', ['', 'Open', 'Pending', 'Solved']), ta('Comment', 'Comment')], outputs: [] },
    ],
  },

  // ---------- Finance ----------
  {
    id: 'xero',
    name: 'Xero',
    mark: 'Xe',
    color: '#0891b2',
    category: 'Finance',
    aliases: ['QuickBooks', 'Sage'],
    modules: [
      { id: 'watch-invoices', label: 'Watch invoices', kind: 'trigger', hint: 'An invoice is created, paid or overdue', fields: [sel('Status', 'When it is', ['Created', 'Paid', 'Overdue'])], outputs: ['Invoice number', 'Contact', 'Email', 'Amount', 'Due date', 'Status'] },
      { id: 'create-invoice', label: 'Create an invoice', kind: 'action', hint: '', fields: [t('Contact', 'Contact', '', true), ta('Lines', 'Lines', 'One per line: Description = amount', true), t('Due', 'Due date')], outputs: ['Invoice number'] },
      { id: 'search', label: 'Search invoices', kind: 'search', hint: '', fields: [t('Contact', 'Contact'), sel('Status', 'Status', ['', 'Draft', 'Awaiting payment', 'Paid', 'Overdue'])], outputs: ['Invoice number', 'Amount', 'Status'] },
    ],
  },
  {
    id: 'stripe',
    name: 'Stripe',
    mark: '$',
    color: '#6366f1',
    category: 'Finance',
    modules: [
      { id: 'watch', label: 'Watch payments', kind: 'trigger', hint: 'A payment succeeds or fails', fields: [sel('Event', 'When', ['Payment succeeded', 'Payment failed', 'Refund made'])], outputs: ['Customer', 'Email', 'Amount', 'Description'] },
      { id: 'refund', label: 'Refund a payment', kind: 'action', hint: '', fields: [t('Payment', 'Payment ID', '', true), t('Amount', 'Amount (blank = all)')], outputs: ['Refund ID'] },
    ],
  },

  // ---------- Forms & calendar ----------
  {
    id: 'forms',
    name: 'Microsoft Forms',
    mark: 'F',
    color: '#0d9488',
    category: 'Forms & calendar',
    aliases: ['Forms', 'Google Forms', 'Typeform'],
    modules: [{ id: 'watch', label: 'Watch responses', kind: 'trigger', hint: 'Someone submits a form', fields: [t('Form', 'Form', 'e.g. Course enquiry', true)], outputs: ['Name', 'Email', 'Answers', 'Date'] }],
  },
  {
    id: 'calendar',
    name: 'Outlook Calendar',
    mark: 'C',
    color: '#2563eb',
    category: 'Forms & calendar',
    aliases: ['Calendar', 'Google Calendar', 'Microsoft Calendar'],
    modules: [
      { id: 'watch', label: 'Watch events', kind: 'trigger', hint: 'An event is booked or starts soon', fields: [t('Calendar', 'Calendar', 'Calendar')], outputs: ['Title', 'Start', 'End', 'Attendees'] },
      { id: 'create', label: 'Create an event', kind: 'action', hint: '', fields: [t('Title', 'Title', '', true), t('Start', 'Start', '', true), t('End', 'End'), t('Attendees', 'Attendees', 'Emails, separated by commas')], outputs: ['Event ID', 'Link'] },
    ],
  },
];

export const CATEGORIES: AppDef['category'][] = ['Built-in', 'Email & chat', 'Work & projects', 'Files & sheets', 'Sales & support', 'Finance', 'Forms & calendar'];

export const appById = (id?: string) => APPS.find((a) => a.id === id);
export const moduleOf = (appId?: string, moduleId?: string) => appById(appId)?.modules.find((m) => m.id === moduleId);

const norm = (s: string) => s.trim().toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

// The catalog app for a tool's name on the map ("Microsoft Outlook" → Outlook)
export function appForTool(name: string): AppDef | undefined {
  const n = norm(name);
  if (!n) return undefined;
  return APPS.find((a) => norm(a.name) === n || a.aliases?.some((x) => norm(x) === n)) ?? APPS.find((a) => a.id !== 'ai' && a.id !== 'team' && (n.includes(norm(a.name)) || norm(a.name).includes(n)));
}

// The module a step most likely is, from its name (for steps made before modules, or drafted by the AI)
export function guessModule(app: AppDef, stepName: string, trigger: boolean): AppModule | undefined {
  const pool = app.modules.filter((m) => (trigger ? m.kind === 'trigger' : m.kind !== 'trigger'));
  if (pool.length <= 1) return pool[0];
  const words = new Set(norm(stepName).split(' ').filter((w) => w.length > 2));
  const score = (m: AppModule) => norm(`${m.label} ${m.hint}`).split(' ').filter((w) => words.has(w) || [...words].some((x) => x.startsWith(w.slice(0, 4)) && w.length > 3)).length;
  const best = [...pool].sort((a, b) => score(b) - score(a))[0];
  return score(best) > 0 ? best : undefined;
}

// ---------- Filters on routes (make.com: label + condition rows, AND within a group, OR between groups) ----------

export const OPERATORS = ['equals', 'does not equal', 'contains', 'does not contain', 'starts with', 'greater than', 'less than', 'exists', 'does not exist'] as const;
export type Operator = (typeof OPERATORS)[number];
export const NO_VALUE: Operator[] = ['exists', 'does not exist'];

export interface FilterRule {
  field: string;
  op: Operator;
  value: string;
}

export interface Filter {
  label: string;
  // OR of groups, each an AND of rules
  groups: FilterRule[][];
  // The route taken when no other route's filter matches
  fallback?: boolean;
}

export const emptyRule = (): FilterRule => ({ field: '', op: 'equals', value: '' });

const show = (v: string) => v.replace(/\{\{\d+\.([^}]+)\}\}/g, '$1');

// A filter in a few words, for the pill on the arrow and the map's condition label
export function filterText(f?: Filter): string {
  if (!f) return '';
  if (f.label.trim()) return f.label.trim();
  if (f.fallback) return 'Otherwise';
  const rule = (r: FilterRule) => [show(r.field), r.op, NO_VALUE.includes(r.op) ? '' : show(r.value)].filter(Boolean).join(' ');
  return f.groups
    .map((g) => g.filter((r) => r.field.trim()).map(rule).join(' and '))
    .filter(Boolean)
    .join(' or ');
}

export const hasFilter = (f?: Filter) => !!f && (f.fallback || f.groups.some((g) => g.some((r) => r.field.trim())));
