import { shapeFailed } from './stop.js';
import Anthropic from '@anthropic-ai/sdk';
import { streamJson } from './streamJson.js';
import { meter } from './meter.js';
import { apiFailure } from './generateTest.js';
import { whoIsAsking } from './credits.js';

/**
 * The Company Map's prompt (prompt-first, user 2026-12-01): one message does the work. From what the person can see of
 * the map (a digest with ids, built in the browser), it:
 *   build     drafts a whole map from a description of the company (sign-up, or an empty map)
 *   change    adds, renames or removes things on the map
 *   automate  recommends, step by step, how to automate or improve one workflow: keep a person, a rule-based automation,
 *             an AI agent, or an agent with a person approving. The browser turns this into a proposal and simulates it
 *   test      names an agent to test
 *   answer    answers a question about the map
 * It asks one question instead, only when it can't act without the answer. It also lists the tools the person names
 * (monday.com, Google Sheets, Outlook...) so the browser can offer one-click connections.
 *
 * Nothing it says is a fact until a person confirms it: what it adds is "inferred" (src/lib/mapAgent.ts).
 * Billed to the company's AI credit, except building a first map, which is free during the beta like document
 * extraction (company accounts only, rate-limited).
 */

type Env = Record<string, string | undefined>;

const MAX_DIGEST = 100_000;
const MAX_PROMPT = 4000;

const NODE_KINDS = ['company', 'department', 'team', 'employee', 'role', 'agent', 'workflow', 'task', 'decision', 'approval', 'application', 'database', 'api', 'integration', 'external', 'document', 'event', 'kpi'];
const EDGE_KINDS = ['reporting', 'task', 'control', 'data', 'access', 'assignment'];
// Kept in step with src/lib/connectors.ts
export const TOOL_PROVIDERS = ['monday', 'google-sheet', 'google-drive', 'gmail', 'outlook', 'microsoft-teams', 'slack', 'hubspot', 'salesforce', 'zendesk', 'xero', 'quickbooks', 'notion', 'jira', 'asana', 'airtable', 'shopify', 'stripe', 'other'];
const RECOMMENDATIONS = ['keep-human', 'automation', 'agent', 'agent-with-approval', 'remove'];

const str = { type: 'string' };
const strs = { type: 'array', items: str };
const obj = (properties: Record<string, unknown>) => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false });

const schema = obj({
  intent: { type: 'string', enum: ['build', 'change', 'automate', 'test', 'answer', 'question'] },
  reply: str,
  question: str,
  entities: { type: 'array', items: obj({ ref: str, kind: { type: 'string', enum: NODE_KINDS }, name: str, description: str, department: str, workflow: str }) },
  updates: { type: 'array', items: obj({ id: str, name: str, description: str }) },
  removals: strs,
  unlinks: { type: 'array', items: obj({ from: str, to: str }) },
  links: { type: 'array', items: obj({ from: str, to: str, kind: { type: 'string', enum: EDGE_KINDS }, label: str, data: strs }) },
  tools: { type: 'array', items: obj({ name: str, provider: { type: 'string', enum: TOOL_PROVIDERS } }) },
  automation: obj({
    workflowId: str,
    summary: str,
    benefit: str,
    cost: str,
    risk: str,
    uncertainty: { type: 'string', enum: ['low', 'medium', 'high'] },
    steps: {
      type: 'array',
      items: obj({
        stepId: str,
        recommendation: { type: 'string', enum: RECOMMENDATIONS },
        why: str,
        automation: obj({ trigger: str, action: str, system: str }),
        agent: obj({ name: str, purpose: str, instructions: str, systems: { type: 'array', items: obj({ system: str, access: { type: 'string', enum: ['read', 'write'] } }) }, escalatesTo: str }),
      }),
    },
  }),
  testAgentId: str,
  run: obj({
    workflow: str,
    frequency: { type: 'string', enum: ['', 'instant', '5m', '15m', '1h', 'daily', 'weekly', 'every'] },
    weekdays: { type: 'array', items: { type: 'integer' } },
    days: { type: 'integer' },
    time: str,
    watches: str,
    newMeans: str,
    matchOn: str,
    target: str,
    fields: { type: 'array', items: obj({ from: str, to: str }) },
    duplicates: { type: 'string', enum: ['', 'skip', 'update', 'create'] },
    onError: { type: 'string', enum: ['', 'retry', 'skip', 'stop'] },
  }),
});

// Drafting a first map only adds things: this smaller shape fits a grammar, so the reply is always valid JSON
const buildSchema = obj({
  intent: { type: 'string', enum: ['build', 'question'] },
  reply: str,
  question: str,
  entities: { type: 'array', items: obj({ ref: str, kind: { type: 'string', enum: NODE_KINDS }, name: str, description: str, department: str, workflow: str }) },
  links: { type: 'array', items: obj({ from: str, to: str, kind: { type: 'string', enum: EDGE_KINDS }, label: str, data: strs }) },
  tools: { type: 'array', items: obj({ name: str, provider: { type: 'string', enum: TOOL_PROVIDERS } }) },
});

const RULES = `You are the assistant inside Corprax's Company Map: a live model of how one company runs (people, teams,
AI agents, workflows and their steps, systems, data). The person types one message; you do what it asks, in one go, so
they type and tick as little as possible. British English, plain and short, no em dashes.

Pick ONE intent:
- build: the map is empty or they describe the company. Draft the departments, teams, roles, people they name, the
  systems and tools they name, and the workflows they describe with their steps in order. Only what they state or
  clearly imply: never invent people's names, numbers, volumes or tools. A few well-chosen items beat many guesses.
- change: add, rename, describe or remove things on the map.
- automate: how to automate or improve one workflow (see below).
- test: they want an AI agent tested. testAgentId is its exact id from the map.
- answer: a question about the map. Answer from the map only; say what's missing if it can't be answered.
- question: ONLY when you cannot act at all without one fact (e.g. which of two workflows they mean). Ask one short
  question in "question" and change nothing. Otherwise never ask: act on sensible defaults and say what you assumed.

reply: what you did or recommend, in 1–4 short sentences or bullets (Markdown). Say what you assumed.

entities (new things only; never re-add what's on the map): ref is your own short id (n1, n2...). kind: company,
department, team, employee (a named person), role (a job title), agent (an AI agent or bot), workflow, task, decision,
approval, event (what starts a workflow), application (software, e.g. monday.com, Xero, Gmail), database, api,
integration (a sync between systems), external (an outside service), document, kpi. department / workflow: the name it
belongs to, or "". description: one plain sentence.
updates: existing items by exact id; "" for a field leaves it unchanged. removals: exact ids.
unlinks: existing links to remove, from/to as exact ids (e.g. to put a new step between two steps, unlink them and
link old → new → next with control links).
links: from/to are refs, exact ids, or exact names on the map. reporting (junior → senior, part → whole), task (actor →
step it does), control (workflow → first step labelled "starts", then step → next step; label decision branches), data
(data lists what moves), access (person/role/agent → system), assignment (person → role). For a workflow you add, give
its steps in order with control links and who does each step with task links.

tools: every software tool or service the person names in this message (also on build), with its provider id when it
is one of the listed ones, else "other". These get a one-click Connect button.

automate: automation.workflowId is the workflow's exact id. One entry in steps for EVERY task, decision and approval in
that workflow (stepId = its exact id), with recommendation:
- keep-human: judgement, relationships, legal or money sign-off, anything that needs accountability.
- automation: fixed rules on structured data (copy, sync, notify, route by a field, create a record). Fill automation:
  trigger, action and the system it runs in. No AI needed: cheaper and predictable. Prefer it whenever rules suffice.
- agent: reading or writing unstructured text, triage, summarising, drafting, looking things up across systems. Fill
  agent: a name, purpose, instructions (what it does, its limits, when it hands over), the systems it needs (exact
  system names on the map; read unless it must change something) and escalatesTo (exact name of a person or role on
  the map).
- agent-with-approval: an agent drafts or prepares, a person approves before anything is sent or changed. Use for
  customer-facing, money or risky actions. Fill agent as above; escalatesTo is the approver.
- remove: the step adds nothing (duplicate re-keying, a check another step already does).
why: one sentence. Fill unused automation/agent fields with "" and [].
summary: the new flow in one or two sentences. benefit, cost, risk: one sentence each, "unknown" where the map doesn't
show it; never invent figures. uncertainty: low, medium or high.
When the intent isn't automate: automation has workflowId "", steps [] and "" for the text fields, uncertainty "high".
testAgentId is "" unless the intent is test. Unused lists are [].

run: how an automation runs, whenever you add or change one (else workflow ""). workflow: its exact id, or its exact
name if you are adding it now. Fill EVERY part of the message about running it, never just the first: frequency
(instant = as it happens; 5m, 15m, 1h = checked that often; daily; weekly = on the weekdays listed; every = every few
days), weekdays (0 = Monday ... 6 = Sunday; every day named), days (for every), time ("9:00", 24-hour), watches (file,
sheet, table or inbox it watches), newMeans (what counts as new), matchOn (the field that tells records apart),
target (where it creates or updates things), fields (from → to), duplicates (skip, update, create), onError (retry,
skip, stop). "" , [] or 0 for anything the message and the map don't say: it is kept as it is.`;

const PER_HOUR_FREE = 10;
const uses = new Map<string, number[]>();
const allowed = (key: string) => {
  const now = Date.now();
  const recent = (uses.get(key) ?? []).filter((t) => now - t < 3600_000);
  if (recent.length >= PER_HOUR_FREE) return false;
  uses.set(key, [...recent, now]);
  return true;
};

export async function mapAgent(body: unknown, env: Env, model: string, opts: { free?: boolean; build?: boolean; authorization?: string } = {}): Promise<{ status: number; json: unknown }> {
  const req = (body ?? {}) as { prompt?: string; digest?: string; companyName?: string };
  const prompt = String(req.prompt ?? '').trim().slice(0, MAX_PROMPT);
  const digest = String(req.digest ?? '').slice(0, MAX_DIGEST);
  if (!prompt) return { status: 400, json: { error: 'Type what you want done.' } };
  if (!env.ANTHROPIC_API_KEY) return { status: 503, json: { error: 'not-configured' } };

  // Building a first map is free in the beta: company accounts only, a few an hour
  if (opts.free) {
    if (digest.includes('\nITEMS') && /\nITEMS[^\n]*\n\S/.test(digest)) return { status: 400, json: { error: 'Your map already has items: use the prompt bar on the map.' } };
    let key = 'local';
    if (env.FIREBASE_PROJECT_ID || env.VITE_FIREBASE_PROJECT_ID) {
      const caller = await whoIsAsking(opts.authorization, env);
      if (caller.kind === 'none') return { status: 401, json: { error: caller.reason } };
      key = caller.kind === 'company' ? caller.companyId : `admin:${caller.uid}`;
    }
    if (!allowed(key)) return { status: 429, json: { error: `You've built a map ${PER_HOUR_FREE} times in the last hour. Try again later.` } };
  }

  const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });
  try {
    const message = await streamJson(client, {
      model,
      max_tokens: 16000,
      output_config: { effort: 'medium', format: { type: 'json_schema', schema: opts.build ? buildSchema : schema } },
      system: RULES,
      messages: [
        {
          role: 'user',
          content: `COMPANY${req.companyName ? `: ${String(req.companyName).slice(0, 120)}` : ''}\n${digest || '(the map is empty)'}\n\nMESSAGE\n${prompt}`,
        },
      ],
    });
    meter(model, message.usage);
    if (shapeFailed(message.stop_reason)) return { status: 502, json: { error: 'The answer came back incomplete. Try again.' } };
    if (message.stop_reason === 'refusal') return { status: 422, json: { error: "Corprax couldn't do that." } };
    const out = JSON.parse(message.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join(''));
    return { status: 200, json: { ...out, model, truncated: message.stop_reason === 'max_tokens' } };
  } catch (err) {
    return apiFailure('map-agent', err);
  }
}

// --- Filling an action's form from what the person typed (src/lib/actions.ts) --------------------------------------

const fillSchema = obj({
  type: str,
  name: str,
  owner: str,
  tool: str,
  values: { type: 'array', items: obj({ key: str, value: str }) },
  reply: str,
});

const FILL_RULES = `You fill in a short form for an action on a company's map, from what the person typed. British English, no em dashes.
- type: one action type id from the CATALOG. Use "custom" only when nothing fits.
- name: a short name, e.g. "Overdue invoice reminders".
- owner: the exact id from PLACES of the department, team, role or person it belongs to, or "" if they didn't say.
- tool: the tool id it runs in (one of the type's tools), or "" if none fits or they didn't say.
- values: one entry per field you can fill, key = the field name exactly as in the catalog; for select fields use one of
  the listed options exactly. Recipients go in these keys: "To.mode" = "typed" or "sheet"; for typed, "To.list" = the
  email addresses separated by commas; for sheet, "To.sheet" = the sheet link or name and "To.column" = the column
  holding the emails. Templates may use {{Column name}} for values from the sheet.
- Never invent email addresses, people or links. Leave out what they didn't say rather than guess.
- CURRENT is the form as it is now: keep what's there unless they ask to change it.
- reply: one sentence on what you filled in and anything they still need to add.`;

export async function fillAction(body: unknown, env: Env, model: string): Promise<{ status: number; json: unknown }> {
  const req = (body ?? {}) as { prompt?: string; catalog?: string; places?: string; current?: string };
  const prompt = String(req.prompt ?? '').trim().slice(0, 3000);
  if (!prompt) return { status: 400, json: { error: 'Type what the action should do.' } };
  if (!env.ANTHROPIC_API_KEY) return { status: 503, json: { error: 'not-configured' } };
  const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });
  try {
    const message = await streamJson(client, {
      model,
      max_tokens: 3000,
      output_config: { effort: 'low', format: { type: 'json_schema', schema: fillSchema } },
      system: FILL_RULES,
      messages: [
        {
          role: 'user',
          content: `CATALOG\n${String(req.catalog ?? '').slice(0, 8000)}\n\nPLACES (id | kind | name)\n${String(req.places ?? '').slice(0, 30000) || '(none)'}\n\nCURRENT\n${String(req.current ?? '').slice(0, 4000) || '(empty)'}\n\nMESSAGE\n${prompt}`,
        },
      ],
    });
    meter(model, message.usage);
    if (shapeFailed(message.stop_reason)) return { status: 502, json: { error: 'The answer came back incomplete. Try again.' } };
    return { status: 200, json: JSON.parse(message.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('')) };
  } catch (err) {
    return apiFailure('fill-action', err);
  }
}
