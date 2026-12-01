/**
 * Actions: the simple way to add what a team or person does with a tool (user, 2026-12-01). Pick who it belongs to
 * (a department, team, role or person), pick what it does (send emails, reply to emails, add a spreadsheet row, post
 * a message, create a record, an AI agent, or something else), and fill a short form, or type what you want and the AI
 * fills the form. The same pattern works for every tool: each action type is just a list of fields.
 *
 * On the map an action is an Integration node owned by whoever it belongs to, with its settings as plain details
 * (metadata), linked to the tool it runs in. A preview shows exactly what it would do (e.g. every email it would send,
 * with recipients typed or read from a sheet column). Running live needs write access to the tool, which isn't built:
 * Corprax's connections are read-only for now, and the page says so.
 */
import { nodeById, type CompanyModel, type CompanyNode } from './companyModel';
import { addEdgeOp, addNodeOp, createEdge, createNode, updateNodeOp, type Actor, type ChangeOp } from './modelChanges';
import { aiFetch } from './aiRequest';

export type FieldKind = 'text' | 'textarea' | 'select' | 'recipients' | 'template' | 'sheet';

export interface FieldDef {
  key: string;
  label: string;
  kind: FieldKind;
  placeholder?: string;
  options?: string[];
  help?: string;
  // Shown only when another field has one of these values
  showIf?: { key: string; values: string[] };
}

export interface ActionType {
  id: string;
  label: string;
  blurb: string;
  // The tools it can run in (src/lib/connectors.ts ids); empty: none needed
  tools: string[];
  fields: FieldDef[];
}

const WHEN: FieldDef = { key: 'When', label: 'When', kind: 'select', options: ['When I press Run', 'Every day', 'Every week', 'When something happens'] };
const TRIGGER: FieldDef = { key: 'Trigger', label: 'What happens', kind: 'text', placeholder: 'e.g. a new row is added to the Invoices sheet', showIf: { key: 'When', values: ['When something happens'] } };
const CONDITION: FieldDef = { key: 'Only when', label: 'Only when (optional)', kind: 'text', placeholder: 'e.g. the invoice is more than 30 days overdue' };

export const ACTION_TYPES: ActionType[] = [
  {
    id: 'send-email',
    label: 'Send emails',
    blurb: 'To one person or many, typed or from a sheet column',
    tools: ['outlook', 'gmail'],
    fields: [
      WHEN,
      TRIGGER,
      CONDITION,
      { key: 'To', label: 'To', kind: 'recipients' },
      { key: 'Sending', label: 'Send as', kind: 'select', options: ['A separate email to each person', 'One email to everyone'] },
      { key: 'Subject', label: 'Subject', kind: 'template', placeholder: 'e.g. Your invoice {{Invoice}} is due' },
      { key: 'Message', label: 'Message', kind: 'template', placeholder: 'Hi {{Name}},\n\n…', help: 'Use {{Column name}} to fill in from the sheet.' },
    ],
  },
  {
    id: 'email-responder',
    label: 'Reply to emails',
    blurb: 'Answer incoming emails that match your rules',
    tools: ['outlook', 'gmail'],
    fields: [
      { key: 'Mailbox', label: 'Which inbox', kind: 'text', placeholder: 'e.g. support@yourcompany.com' },
      { key: 'Only when', label: 'Which emails', kind: 'text', placeholder: 'e.g. subject mentions refund, or from a customer' },
      { key: 'Reply', label: 'How to reply', kind: 'select', options: ['The same reply every time', 'AI writes each reply', 'AI drafts, a person approves'] },
      { key: 'Message', label: 'Reply', kind: 'template', placeholder: 'Thanks for getting in touch…', showIf: { key: 'Reply', values: ['The same reply every time'] } },
      { key: 'Guidance', label: 'What the AI should say', kind: 'textarea', placeholder: 'e.g. Apologise, give the refund policy, ask for the order number', showIf: { key: 'Reply', values: ['AI writes each reply', 'AI drafts, a person approves'] } },
      { key: 'Approver', label: 'Who approves', kind: 'text', placeholder: 'A person or role on the map', showIf: { key: 'Reply', values: ['AI drafts, a person approves'] } },
    ],
  },
  {
    id: 'sheet-row',
    label: 'Update a spreadsheet',
    blurb: 'Add or change rows in a sheet',
    tools: ['google-sheet', 'airtable'],
    fields: [WHEN, TRIGGER, CONDITION, { key: 'Sheet', label: 'Sheet', kind: 'sheet' }, { key: 'Values', label: 'What to write', kind: 'textarea', placeholder: 'One per line: Column = value, e.g.\nStatus = Chased\nDate = today' }],
  },
  {
    id: 'post-message',
    label: 'Post a message',
    blurb: 'To a channel or a person in chat',
    tools: ['slack', 'microsoft-teams'],
    fields: [WHEN, TRIGGER, CONDITION, { key: 'Channel', label: 'Where', kind: 'text', placeholder: 'e.g. #finance or a person' }, { key: 'Message', label: 'Message', kind: 'template', placeholder: 'e.g. {{Count}} invoices are overdue today' }],
  },
  {
    id: 'create-record',
    label: 'Create a record',
    blurb: 'A board item, ticket, deal or task',
    tools: ['monday', 'hubspot', 'zendesk', 'jira', 'salesforce', 'asana', 'notion', 'airtable'],
    fields: [WHEN, TRIGGER, CONDITION, { key: 'Where', label: 'Where', kind: 'text', placeholder: 'e.g. the Onboarding board' }, { key: 'Values', label: 'Details', kind: 'textarea', placeholder: 'One per line: Field = value' }],
  },
  {
    id: 'ai-agent',
    label: 'AI agent',
    blurb: 'Does a job that needs reading and judgement',
    tools: [],
    fields: [
      { key: 'Purpose', label: 'What it does', kind: 'text', placeholder: 'e.g. Sorts incoming support emails and drafts answers' },
      { key: 'Instructions', label: 'Rules it follows', kind: 'textarea', placeholder: 'What it may and mustn’t do, and when it hands over' },
      { key: 'Uses', label: 'Tools it uses', kind: 'text', placeholder: 'e.g. Outlook, HubSpot (read only)' },
      { key: 'Approver', label: 'Hands over to', kind: 'text', placeholder: 'A person or role on the map' },
    ],
  },
  {
    id: 'custom',
    label: 'Something else',
    blurb: 'Describe it and Corprax sets it up',
    tools: [],
    fields: [{ key: 'Describe', label: 'What should happen', kind: 'textarea', placeholder: 'e.g. When a deal is won in HubSpot, create an onboarding item in monday and email the customer a welcome pack' }],
  },
];
export const actionType = (id: string) => ACTION_TYPES.find((t) => t.id === id);

export interface ActionDraft {
  type: string;
  name: string;
  // The department, team, role or person it belongs to
  ownerId: string;
  tool: string;
  values: Record<string, string>;
  // For a sheet-based recipient list: the sheet link and the column with the emails
  // (kept in values as To.mode / To.list / To.sheet / To.column)
}

export const visibleFields = (t: ActionType, values: Record<string, string>) => t.fields.filter((f) => !f.showIf || f.showIf.values.includes(values[f.showIf.key] ?? ''));

export const owners = (model: CompanyModel) => model.nodes.filter((n) => ['department', 'team', 'role', 'employee'].includes(n.kind));

// --- Recipients and preview --------------------------------------------------------------------------------------

export const EMAIL = /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/;
export const splitEmails = (text: string) => [...new Set(text.split(/[\s,;]+/).map((s) => s.trim()).filter(Boolean))];

// {{Column}} filled from a row; unknown names are left visible so the preview shows what's missing
export const fillTemplate = (template: string, row: Record<string, string>) =>
  template.replace(/\{\{\s*([^}]+?)\s*\}\}/g, (m, key: string) => {
    const k = Object.keys(row).find((x) => x.toLowerCase() === key.toLowerCase());
    return k !== undefined ? row[k] : m;
  });

export interface PreviewEmail {
  to: string[];
  subject: string;
  body: string;
}

// The emails an action would send, from typed addresses or rows read from a sheet
export function previewEmails(values: Record<string, string>, rows: Record<string, string>[] = []): { emails: PreviewEmail[]; invalid: string[] } {
  const subject = values.Subject ?? '';
  const body = values.Message ?? '';
  const fromSheet = values['To.mode'] === 'sheet';
  const people: { email: string; row: Record<string, string> }[] = fromSheet
    ? rows.map((row) => {
        const k = Object.keys(row).find((x) => x.toLowerCase() === (values['To.column'] ?? '').toLowerCase());
        return { email: (k ? row[k] : '').trim(), row };
      })
    : splitEmails(values['To.list'] ?? '').map((email) => ({ email, row: {} }));
  const invalid = people.filter((p) => !EMAIL.test(p.email)).map((p) => p.email || '(empty)');
  const ok = people.filter((p) => EMAIL.test(p.email));
  if (!ok.length) return { emails: [], invalid };
  if ((values.Sending ?? '').startsWith('One email')) return { emails: [{ to: ok.map((p) => p.email), subject: fillTemplate(subject, ok[0].row), body: fillTemplate(body, ok[0].row) }], invalid };
  return { emails: ok.map((p) => ({ to: [p.email], subject: fillTemplate(subject, p.row), body: fillTemplate(body, p.row) })), invalid };
}

// --- On the map --------------------------------------------------------------------------------------------------

// The settings as plain details on the node, in the form's order, so the inspector reads like the form
export function actionMetadata(d: ActionDraft): Record<string, string> {
  const t = actionType(d.type);
  const out: Record<string, string> = { Action: t?.label ?? d.type, ...(d.tool && { Tool: d.tool }) };
  for (const f of t ? visibleFields(t, d.values) : []) {
    if (f.kind === 'recipients') {
      const v = d.values['To.mode'] === 'sheet' ? `Emails in column "${d.values['To.column'] ?? ''}" of ${d.values['To.sheet'] ?? 'a sheet'}` : d.values['To.list'] ?? '';
      if (v.trim()) out[f.key] = v;
      continue;
    }
    const v = d.values[f.key];
    if (v?.trim()) out[f.key] = v.slice(0, 2000);
  }
  return out;
}

export function draftFromNode(n: CompanyNode): ActionDraft | null {
  const t = ACTION_TYPES.find((x) => x.label === n.metadata.Action);
  if (!t) return null;
  const values: Record<string, string> = {};
  for (const [k, v] of Object.entries(n.metadata)) if (k.startsWith('_') || k.includes('.')) values[k.replace(/^_/, '')] = v;
  for (const f of t.fields) if (n.metadata[f.key] !== undefined && f.kind !== 'recipients') values[f.key] = n.metadata[f.key];
  return { type: t.id, name: n.name, ownerId: n.ownerId ?? '', tool: n.metadata.Tool ?? '', values };
}

export function actionOps(model: CompanyModel, d: ActionDraft, actor: Actor, toolLabel: string, existingId?: string): ChangeOp[] {
  const t = actionType(d.type);
  const owner = nodeById(model, d.ownerId);
  // The structured recipient settings ride along under hidden keys, so editing restores the form exactly
  const hidden = Object.fromEntries(Object.entries(d.values).filter(([k]) => k.includes('.')).map(([k, v]) => [`_${k}`, v]));
  const metadata = { ...actionMetadata(d), ...hidden };
  const description = `${t?.label ?? 'Action'}${toolLabel ? ` in ${toolLabel}` : ''}${owner ? `, run by ${owner.name}` : ''}.`;
  if (existingId) return [updateNodeOp(model, existingId, { name: d.name.trim() || t?.label || 'Action', description, ownerId: owner?.id, metadata })];
  const node = createNode({ kind: 'integration', name: d.name.trim() || t?.label || 'Action', description, ownerId: owner?.id, departmentId: owner?.kind === 'department' ? owner.id : owner?.departmentId, status: 'planned', metadata }, actor);
  const ops: ChangeOp[] = [addNodeOp(node)];
  if (owner) ops.push(addEdgeOp(createEdge({ source: owner.id, target: node.id, kind: 'task', label: 'runs' }, actor)));
  if (toolLabel) {
    let tool = model.nodes.find((n) => n.kind === 'application' && n.name.toLowerCase() === toolLabel.toLowerCase());
    if (!tool) {
      tool = createNode({ kind: 'application', name: toolLabel, description: `${toolLabel}, used by the company.` }, actor);
      ops.push(addNodeOp(tool));
    }
    ops.push(addEdgeOp(createEdge({ source: node.id, target: tool.id, kind: 'data', label: 'runs in' }, actor)));
  }
  return ops;
}

// --- The AI filling the form -------------------------------------------------------------------------------------

export interface FilledAction {
  type: string;
  name: string;
  owner: string;
  tool: string;
  values: Record<string, string>;
  reply: string;
}

export async function fillAction(prompt: string, model: CompanyModel, current?: Partial<ActionDraft>): Promise<FilledAction | { error: string }> {
  const catalog = ACTION_TYPES.map((t) => `${t.id}: ${t.label} (tools: ${t.tools.join(', ') || 'none'}); fields: ${t.fields.map((f) => `${f.key}${f.options ? ` [${f.options.join(' | ')}]` : ''}`).join('; ')}`).join('\n');
  const places = owners(model)
    .slice(0, 300)
    .map((n) => `${n.id} | ${n.kind} | ${n.name}`)
    .join('\n');
  try {
    const res = await aiFetch('/api/fill-action', { prompt, catalog, places, current: current ? JSON.stringify(current).slice(0, 4000) : '' });
    const json = await res.json().catch(() => ({}));
    if (res.status === 402) return { error: 'Your company is out of AI credit.' };
    if (!res.ok) return { error: json.error === 'not-configured' ? "Corprax's AI isn't set up on this server." : json.error ?? `HTTP ${res.status}` };
    const values: Record<string, string> = {};
    for (const v of Array.isArray(json.values) ? json.values : []) if (v?.key) values[String(v.key)] = String(v.value ?? '');
    return { type: actionType(json.type) ? json.type : 'custom', name: String(json.name ?? ''), owner: String(json.owner ?? ''), tool: String(json.tool ?? ''), values, reply: String(json.reply ?? '') };
  } catch (e) {
    return { error: (e as Error).message };
  }
}
