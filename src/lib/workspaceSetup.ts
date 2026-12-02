import { Project, ProjectBuiltIn, ProjectColumnType } from '../types';

/**
 * The Project manager's first-run set-up (user, 2026-12-02): the workspaces (boards) a company starts with. Each is a
 * BoardSpec, from the AI (server/workspaceSetup.ts) when the company describes itself, or from TEMPLATES for what it
 * ticks. Tasks and Clients always come first; clients don't need an owner, so their board hides it.
 */

export interface BoardSpec {
  name: string;
  itemName: string;
  role: 'tasks' | 'clients' | 'records';
  groups: string[];
  columns: { title: string; type: Exclude<ProjectColumnType, 'formula' | 'connect'>; options: string[] }[];
  showOwner: boolean;
  showStatus: boolean;
  showDue: boolean;
  why: string;
}

const spec = (s: Omit<BoardSpec, 'showOwner' | 'showStatus' | 'showDue'> & Partial<BoardSpec>): BoardSpec => ({
  showOwner: s.role === 'tasks',
  showStatus: s.role === 'tasks',
  showDue: s.role === 'tasks',
  ...s,
});
const col = (title: string, type: BoardSpec['columns'][number]['type'], options: string[] = []) => ({ title, type, options });

// What can be ticked, each with the workspace it makes without the AI
export const TEMPLATES: Record<string, BoardSpec> = {
  Tasks: spec({
    name: 'Tasks',
    itemName: 'Task',
    role: 'tasks',
    groups: ['To do', 'In progress', 'Completed'],
    columns: [col('Priority', 'label', ['Low', 'Medium', 'High', 'Urgent']), col('Client', 'text'), col('Notes', 'text')],
    why: 'The team’s to-dos, with owners and due dates',
  }),
  Clients: spec({
    name: 'Clients',
    itemName: 'Client',
    role: 'clients',
    groups: ['Active', 'Prospects', 'Past'],
    columns: [col('Contact name', 'text'), col('Email', 'email'), col('Phone', 'phone'), col('Company', 'text'), col('Client status', 'label', ['Active', 'Prospect', 'Past']), col('Notes', 'text')],
    why: 'Everyone you work for, with how to reach them',
  }),
  'Sales pipeline': spec({
    name: 'Sales pipeline',
    itemName: 'Deal',
    role: 'records',
    groups: ['Open', 'Won', 'Lost'],
    columns: [col('Stage', 'label', ['New', 'Proposal', 'Negotiation', 'Won', 'Lost']), col('Value', 'money'), col('Client', 'text'), col('Expected close', 'date')],
    showOwner: true,
    why: 'Deals in progress and what they’re worth',
  }),
  Inventory: spec({
    name: 'Inventory',
    itemName: 'Product',
    role: 'records',
    groups: ['In stock', 'Low stock', 'Out of stock'],
    columns: [col('SKU', 'text'), col('Stock level', 'number'), col('Reorder point', 'number'), col('Unit price', 'money'), col('Supplier', 'text'), col('Location', 'text')],
    why: 'Stock levels and when to reorder',
  }),
  Transport: spec({
    name: 'Deliveries',
    itemName: 'Delivery',
    role: 'records',
    groups: ['Scheduled', 'Out for delivery', 'Delivered'],
    columns: [col('Client', 'text'), col('Address', 'text'), col('Driver', 'text'), col('Vehicle', 'text'), col('Delivery date', 'date'), col('Delivery status', 'label', ['Scheduled', 'On the way', 'Delivered', 'Failed'])],
    why: 'Deliveries, drivers and when they’re due',
  }),
  Suppliers: spec({
    name: 'Suppliers',
    itemName: 'Supplier',
    role: 'records',
    groups: ['Active', 'Inactive'],
    columns: [col('Contact name', 'text'), col('Email', 'email'), col('Phone', 'phone'), col('Supplies', 'text'), col('Lead time (days)', 'number')],
    why: 'Who you buy from and how to reach them',
  }),
  Orders: spec({
    name: 'Orders',
    itemName: 'Order',
    role: 'records',
    groups: ['New', 'Processing', 'Completed'],
    columns: [col('Client', 'text'), col('Order value', 'money'), col('Order date', 'date'), col('Paid', 'checkbox'), col('Order status', 'label', ['New', 'Processing', 'Shipped', 'Completed'])],
    why: 'Orders from taking them to completion',
  }),
  Invoices: spec({
    name: 'Invoices',
    itemName: 'Invoice',
    role: 'records',
    groups: ['Unpaid', 'Paid', 'Overdue'],
    columns: [col('Client', 'text'), col('Amount', 'money'), col('Issued', 'date'), col('Invoice status', 'label', ['Draft', 'Sent', 'Paid', 'Overdue'])],
    showDue: true,
    why: 'What you’ve billed and what’s still owed',
  }),
  Bookings: spec({
    name: 'Bookings',
    itemName: 'Booking',
    role: 'records',
    groups: ['Upcoming', 'Completed', 'Cancelled'],
    columns: [col('Client', 'text'), col('Date', 'date'), col('Service', 'text'), col('Price', 'money'), col('Booking status', 'label', ['Confirmed', 'Pending', 'Cancelled'])],
    showOwner: true,
    why: 'Appointments and who’s taking them',
  }),
  Projects: spec({
    name: 'Projects',
    itemName: 'Project',
    role: 'records',
    groups: ['Planning', 'In progress', 'Done'],
    columns: [col('Client', 'text'), col('Budget', 'money'), col('Start date', 'date'), col('Project stage', 'label', ['Planning', 'In progress', 'Review', 'Done'])],
    showOwner: true,
    showStatus: true,
    showDue: true,
    why: 'Bigger pieces of work and where each is',
  }),
  'Support tickets': spec({
    name: 'Support tickets',
    itemName: 'Ticket',
    role: 'records',
    groups: ['Open', 'Waiting', 'Solved'],
    columns: [col('Client', 'text'), col('Channel', 'label', ['Email', 'Phone', 'Chat']), col('Ticket priority', 'label', ['Low', 'Normal', 'High', 'Urgent'])],
    showOwner: true,
    showStatus: true,
    why: 'Customer questions until they’re solved',
  }),
};
export const PICKS = Object.keys(TEMPLATES);
// Always made, whatever else is picked
export const ALWAYS = ['Tasks', 'Clients'];

// The specs for what was ticked, Tasks and Clients first
export const templateSpecs = (picks: string[]) => [...ALWAYS, ...picks.filter((p) => !ALWAYS.includes(p))].map((p) => TEMPLATES[p]).filter(Boolean);

const newId = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
const COLUMN_TYPES = ['text', 'number', 'label', 'date', 'people', 'checkbox', 'link', 'email', 'phone', 'money'];

// A spec checked over (the AI's especially) so it always makes a working board
export function tidySpec(raw: Partial<BoardSpec>): BoardSpec | null {
  const name = String(raw.name ?? '').trim().slice(0, 60);
  if (!name) return null;
  const role = raw.role === 'tasks' || raw.role === 'clients' ? raw.role : 'records';
  const groups = (raw.groups ?? []).map((g) => String(g).trim().slice(0, 40)).filter(Boolean).slice(0, 5);
  return {
    name,
    itemName: String(raw.itemName ?? '').trim().slice(0, 30) || 'Item',
    role,
    groups: groups.length ? groups : ['Items'],
    columns: (raw.columns ?? [])
      .filter((c) => c && String(c.title ?? '').trim() && COLUMN_TYPES.includes(c.type))
      .slice(0, 10)
      .map((c) => ({ title: String(c.title).trim().slice(0, 40), type: c.type, options: (c.options ?? []).map((o) => String(o).trim().slice(0, 30)).filter(Boolean).slice(0, 8) })),
    // Clients never need an owner (user, 2026-12-02)
    showOwner: role === 'clients' ? false : !!raw.showOwner,
    showStatus: role === 'clients' ? false : !!raw.showStatus,
    showDue: role === 'clients' ? false : !!raw.showDue,
    why: String(raw.why ?? '').slice(0, 140),
  };
}

// The board a spec makes. Tasks boards get the usual Done → Completed automation
export function specToProject(s: BoardSpec, businessId: string, currency = '£'): Project {
  const groups = s.groups.map((g, i) => ({ id: newId('grp'), name: g, colour: i }));
  const hidden: ProjectBuiltIn[] = ['timeline'];
  if (!s.showOwner) hidden.push('owner');
  if (!s.showStatus) hidden.push('status', 'priority');
  if (!s.showDue) hidden.push('due');
  const done = groups.find((g) => /complete|done|delivered|solved|paid/i.test(g.name));
  const columns = s.columns.map((c) => ({
    id: newId('col'),
    title: c.title,
    type: c.type,
    ...(c.type === 'label' && { options: (c.options.length ? c.options : ['Yes', 'No']).map((label, i) => ({ id: newId('opt'), label, colour: i })) }),
    ...(c.type === 'money' && { currency }),
  }));
  // The kanban goes by status, or else by the first label column (a stage, a stock level); none without either
  const by = s.showStatus ? 'status' : columns.find((c) => c.type === 'label')?.id;
  return {
    id: newId('prj'),
    businessId,
    name: s.name,
    description: s.why || undefined,
    kind: s.role === 'tasks' ? 'project' : 'records',
    itemName: s.itemName,
    groups,
    columns,
    hidden,
    views: [{ id: 'main', name: 'Main table', type: 'table' }, ...(by ? [{ id: 'kanban', name: 'Kanban', type: 'kanban' as const, by }] : [])],
    automations: s.showStatus && done ? [{ id: newId('auto'), when: 'status', status: 'done', then: 'move', toGroupId: done.id }] : [],
    createdAt: new Date().toISOString(),
  };
}
