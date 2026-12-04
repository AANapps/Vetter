/**
 * How an automation runs (user, 2026-12-04): how often it checks, what it watches in the tool that starts it (which
 * file, sheet or table, and what counts as new), where it creates things, which fields go where, what to do with
 * duplicates and errors. Kept as plain-English metadata on the workflow (and the schedule on its trigger too, as the
 * lane view reads it), so the map's inspector shows it and nothing else needs a new shape.
 *
 * Corprax doesn't run automations by itself yet: these are the settings a runner will need, saved now. Pure.
 */
import type { CompanyModel } from './companyModel';
import { nodeById } from './companyModel';
import { updateNodeOp, type ChangeOp } from './modelChanges';
import { flowsFromModel } from './workflowLanes';
import type { CheckItem } from './flowHealth';
import { TIMED, isScheduled, parseWhen, scheduleText, whenText, type Frequency, type When } from './schedule';

export type { Frequency };

export type Duplicates = 'skip' | 'update' | 'create';
export type OnError = 'retry' | 'skip' | 'stop';

export interface FieldMap {
  from: string;
  to: string;
}

export interface RunSettings extends When {
  // The tool that starts it, read from the trigger ('' = none, a timer or a person)
  source: string;
  // Where in it: "Leads.xlsx › Sheet1 › table Leads"
  watches: string;
  newMeans: string;
  // The column or field that tells one record from another
  matchOn: string;
  // Where it creates or updates things: "Sales board › New leads"
  target: string;
  fields: FieldMap[];
  duplicates: Duplicates;
  onError: OnError;
}

export const FREQUENCIES: { id: Frequency; label: string }[] = [
  { id: 'instant', label: 'Instantly' },
  { id: '5m', label: 'Every 5 minutes' },
  { id: '15m', label: 'Every 15 minutes' },
  { id: '1h', label: 'Every hour' },
  { id: 'daily', label: 'Every day' },
  { id: 'weekly', label: 'On set days of the week' },
  { id: 'every', label: 'Every few days' },
];
export const DUPLICATES: Record<Duplicates, string> = { skip: 'Skip it', update: 'Update the existing one', create: 'Create another anyway' };
export const ON_ERROR: Record<OnError, string> = { retry: 'Try 3 more times, then tell the owner', skip: 'Skip that one and carry on', stop: 'Stop and tell the owner' };

// Tools that can tell Corprax the moment something happens (webhooks or push); the rest are checked on a timer.
// Project manager boards are part of Corprax, so they're instant too.
const INSTANT = ['HubSpot', 'Salesforce', 'Pipedrive', 'Stripe', 'PayPal', 'Shopify', 'WooCommerce', 'Zendesk', 'Freshdesk', 'Intercom', 'Slack', 'Microsoft Teams', 'Outlook', 'Gmail', 'Typeform', 'Jotform', 'Calendly', 'DocuSign', 'Jira', 'Asana', 'Trello', 'monday.com', 'ClickUp', 'Airtable', 'Xero', 'QuickBooks', 'Mailchimp', 'Klaviyo', 'GitHub', 'Twilio', 'WhatsApp', 'Webhook', 'Website form'];
const SHEETS = /excel|sheet|csv|airtable|spreadsheet/i;
const NOT_TOOLS = new Set(['', 'Trigger', 'Schedule', 'Approval', 'Decision']);
const low = (s: string) => s.trim().toLowerCase();

export function canBeInstant(model: CompanyModel, tool: string): boolean {
  if (!tool) return true;
  if (model.nodes.some((n) => n.kind === 'board' && low(n.name) === low(tool))) return true;
  return INSTANT.some((t) => low(tool).includes(low(t)));
}

// What to know about watching a tool, in plain words (Excel: where the file must live and how new rows are found)
export function sourceHint(model: CompanyModel, tool: string): string {
  if (!tool) return '';
  if (/excel/i.test(tool))
    return 'Keep the file in OneDrive or SharePoint, with the rows in an Excel table (Insert › Table). Corprax reads the table through Microsoft 365 and treats any row it hasn’t seen before as new, using the “match on” column to tell rows apart. Excel can’t announce a new row, so it’s checked on a timer. A file kept only on someone’s computer can’t be watched.';
  if (/google sheets|sheet/i.test(tool))
    return 'Corprax reads the sheet through Google and treats any row it hasn’t seen before as new, using the “match on” column to tell rows apart. Sheets can’t announce a new row, so it’s checked on a timer. Keep a column that’s never blank, like an ID or email.';
  if (/csv/i.test(tool)) return 'A CSV file is read whole each time; rows it hasn’t seen before are new. Keep it somewhere Corprax can reach, like OneDrive, SharePoint or Google Drive.';
  if (canBeInstant(model, tool)) return `${tool} can tell Corprax the moment something happens, so it can run instantly.`;
  return `${tool} can’t tell Corprax when something happens, so it’s checked on a timer: anything new since the last check is picked up.`;
}

export { scheduleText };
export const frequencyText = whenText;

const fieldsText = (f: FieldMap[]) =>
  f
    .filter((x) => x.from.trim() && x.to.trim())
    .map((x) => `${x.from.trim()} → ${x.to.trim()}`)
    .join('; ');
const parseFields = (t = '') =>
  t
    .split(';')
    .map((p) => p.split('→').map((x) => x.trim()))
    .filter((p) => p.length === 2 && p[0] && p[1])
    .map(([from, to]) => ({ from, to }));
const keyOf = <K extends string>(map: Record<K, string>, text: string | undefined, fallback: K): K => (Object.keys(map) as K[]).find((k) => map[k] === text) ?? fallback;

// The settings as saved, with sensible defaults for anything not set yet (from the trigger and the steps' tools)
export function readRunSettings(model: CompanyModel, flowId: string, prompt = ''): RunSettings {
  const wf = nodeById(model, flowId);
  const meta = wf?.metadata ?? {};
  const flow = flowsFromModel(model).find((f) => f.id === flowId);
  const trigger = flow?.steps.find((s) => s.who === 'trigger');
  const source = trigger && !NOT_TOOLS.has(trigger.tool) ? trigger.tool : '';
  const later = (flow?.steps ?? []).filter((s) => s.who !== 'trigger' && !NOT_TOOLS.has(s.tool) && low(s.tool) !== low(source));
  const target = later.length ? later[later.length - 1].tool : '';

  // When it runs: as saved, else what was asked for (the person's own words beat the AI's trigger name), else what
  // the trigger or the workflow says ("Every Monday and Tuesday at 9am"), else as each one comes in (checked on a timer when the tool can't say)
  const ev = trigger && nodeById(model, trigger.id);
  const saved = [ev?.metadata.Schedule, meta.Runs, meta.Checks].map((x) => (x ? parseWhen(x) : null)).find(Boolean);
  const said = saved ?? [prompt, ev ? `${ev.name} ${ev.description}` : '', `${wf?.name ?? ''} ${wf?.description ?? ''}`].map((x) => (x.trim() ? parseWhen(x) : null)).find(Boolean);
  const w = said ?? {};
  const fallback: Frequency = canBeInstant(model, source) ? 'instant' : '15m';
  return {
    frequency: w.frequency ?? fallback,
    weekdays: w.weekdays ?? [0],
    days: w.days ?? 3,
    time: w.time ?? '9:00',
    source,
    watches: meta.Watches ?? '',
    newMeans: meta['New item means'] ?? (SHEETS.test(source) ? 'A new row is added' : source ? `A new record in ${source}` : ''),
    matchOn: meta['Match on'] ?? '',
    target: meta['Creates in'] ?? target,
    fields: parseFields(meta.Fields),
    duplicates: keyOf(DUPLICATES, meta.Duplicates, 'skip'),
    onError: keyOf(ON_ERROR, meta['On error'], 'retry'),
  };
}

// The settings onto the map: metadata on the workflow, and the schedule on the trigger as the lane view reads it
export function runSettingsOps(model: CompanyModel, flowId: string, s: RunSettings): ChangeOp[] {
  const wf = nodeById(model, flowId);
  if (!wf) return [];
  const sched = scheduleText(s);
  const want: Record<string, string> = {
    Checks: sched ? '' : TIMED[s.frequency] ?? '',
    Runs: sched,
    Watches: s.watches.trim(),
    'New item means': s.newMeans.trim(),
    'Match on': s.matchOn.trim(),
    'Creates in': s.target.trim(),
    Fields: fieldsText(s.fields),
    Duplicates: DUPLICATES[s.duplicates],
    'On error': ON_ERROR[s.onError],
  };
  const set = (meta: Record<string, string>, w: Record<string, string>) => {
    const next = { ...meta };
    for (const [k, v] of Object.entries(w)) {
      if (v) next[k] = v;
      else delete next[k];
    }
    return next;
  };
  const same = (a: Record<string, string>, b: Record<string, string>) => JSON.stringify(Object.entries(a).sort()) === JSON.stringify(Object.entries(b).sort());
  const ops: ChangeOp[] = [];
  const meta = set(wf.metadata, want);
  if (!same(meta, wf.metadata)) ops.push(updateNodeOp(model, wf.id, { metadata: meta }));
  const ev = model.nodes.find((n) => n.workflowId === flowId && n.kind === 'event');
  if (ev) {
    const em = set(ev.metadata, { Schedule: sched });
    if (!same(em, ev.metadata)) ops.push(updateNodeOp(model, ev.id, { metadata: em }));
  }
  return ops;
}

// What the checklist says about how it runs: gaps a runner couldn't work around
export function runChecks(model: CompanyModel, flowId: string, s = readRunSettings(model, flowId)): CheckItem[] {
  const fix = { type: 'run' as const, workflowId: flowId };
  const items: CheckItem[] = [];
  const timed = !isScheduled(s.frequency);
  items.push({ key: 'run:freq', label: 'How often', state: s.frequency === 'instant' && !canBeInstant(model, s.source) ? 'problem' : 'ok', detail: s.frequency === 'instant' && !canBeInstant(model, s.source) ? `${s.source} can’t tell Corprax instantly: check it every few minutes instead` : frequencyText(s), fix });
  if (s.source && timed) {
    items.push(s.watches.trim() ? { key: 'run:watch', label: `Watches in ${s.source}`, state: 'ok', detail: s.watches.trim() } : { key: 'run:watch', label: `Watches in ${s.source}`, state: 'warning', detail: `Say which ${SHEETS.test(s.source) ? 'file, sheet or table' : 'list or record type'} to watch`, fix });
    if (SHEETS.test(s.source) && !s.matchOn.trim()) items.push({ key: 'run:match', label: 'Match on', state: 'warning', detail: 'Pick a column that tells rows apart (an ID or email), so a row is never picked up twice', fix });
  }
  if (s.target.trim() && !s.fields.some((f) => f.from.trim() && f.to.trim())) items.push({ key: 'run:fields', label: `Fields in ${s.target.trim()}`, state: 'warning', detail: 'Say what goes in each field it fills', fix });
  return items;
}
