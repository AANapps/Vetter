import { shapeFailed } from './stop.js';
import Anthropic from '@anthropic-ai/sdk';
import { streamJson } from './streamJson.js';
import { meter } from './meter.js';
import { apiFailure } from './generateTest.js';
import { whoIsAsking } from './credits.js';

/**
 * Company Map onboarding: reads one of the company's documents (a policy, an org chart, a process description, a
 * systems inventory, a workflow diagram) and proposes the entities and relationships it describes, each with the
 * words it came from and a confidence. Nothing is added to the map from here: the company reviews every proposal,
 * and what they add stays "inferred" until a person confirms it (src/components/map/Onboarding.tsx).
 *
 * Free for companies during the beta (user, 2026-11-30): Corprax's cost, so company accounts only and rate-limited.
 */

type Env = Record<string, string | undefined>;

const MAX_TEXT = 60000;
// About 3MB of file as base64, inside the host's request limit
const MAX_FILE = 4_200_000;
const PER_HOUR = 20;
const uses = new Map<string, number[]>();
const allowed = (key: string) => {
  const now = Date.now();
  const recent = (uses.get(key) ?? []).filter((t) => now - t < 3600_000);
  if (recent.length >= PER_HOUR) return false;
  uses.set(key, [...recent, now]);
  return true;
};

const NODE_KINDS = ['company', 'department', 'team', 'employee', 'role', 'agent', 'workflow', 'task', 'decision', 'approval', 'application', 'database', 'api', 'integration', 'external', 'document', 'event', 'kpi'];
const EDGE_KINDS = ['reporting', 'task', 'control', 'data', 'access', 'assignment'];
const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];

const str = { type: 'string' };
const conf = { type: 'number' };
const schema = {
  type: 'object',
  properties: {
    summary: str,
    entities: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          ref: str,
          kind: { type: 'string', enum: NODE_KINDS },
          name: str,
          description: str,
          department: str,
          workflow: str,
          evidence: str,
          confidence: conf,
        },
        required: ['ref', 'kind', 'name', 'description', 'department', 'workflow', 'evidence', 'confidence'],
        additionalProperties: false,
      },
    },
    relationships: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          from: str,
          to: str,
          kind: { type: 'string', enum: EDGE_KINDS },
          label: str,
          data: { type: 'array', items: str },
          evidence: str,
          confidence: conf,
        },
        required: ['from', 'to', 'kind', 'label', 'data', 'evidence', 'confidence'],
        additionalProperties: false,
      },
    },
  },
  required: ['summary', 'entities', 'relationships'],
  additionalProperties: false,
};

const RULES = (existing: string) => `You read one of a company's own documents and propose what it says about how the company operates, for the
company to review before anything is added to its operating map. British English, no em dashes.

Never invent. Propose only what the document states or clearly shows. If it names a system but not who uses it, propose
the system and no relationship. If it is not about the company's operations at all, return no entities and say so in summary.

entities: things the document describes.
- kind: company, department, team, employee (a named person), role (a job title), agent (an AI agent or bot),
  workflow (a named process), task, decision (a yes/no or branching point), approval (a sign-off), event (what starts a
  process), application (software), database, api, integration (a sync or connector between systems), external (an
  outside service or vendor), document (a policy, form or report), kpi (a measure or target).
- ref: a short unique id you make up (e1, e2...), used by relationships.
- name: as the document writes it. description: one plain sentence of what it is or does, from the document.
- department / workflow: the name of the department or workflow it belongs to when the document says so, else "".
- evidence: the exact words (up to 200 characters) the entity comes from.
- confidence: 0.9+ stated outright; 0.6–0.9 clearly implied; below 0.6 a reasonable reading of something unclear.

relationships: from and to are entity refs, or the exact name of something already on the map (listed below).
- reporting: X reports to / is part of / is led by Y (direction: junior to senior, part to whole; a team led by a
  person or role is team → leader).
- task: a person, role or agent does a step (actor → step), or work is handed on.
- control: ONLY between a workflow and its steps or between steps (task, decision, approval, event): their order and
  decision branches (label branches, e.g. "Yes", "Over £500"). Never between people, roles, teams or departments.
- data: information moving (data lists what moves). access: a person, role or agent uses a system.
- assignment: a person or agent holds a job role.
- evidence and confidence as above. A workflow's steps in order are control relationships between them; the workflow
  starts its first step or event with a control relationship labelled "starts".

summary: one or two sentences on what the document is and what you found.

Already on the map (reuse these exact names in relationships instead of proposing duplicates):
${existing || '(nothing yet)'}`;

export interface ExtractRequest {
  fileName: string;
  mediaType: string;
  // Text the browser read out of the file (text, CSV, DOCX, XLSX), or the file itself as base64 (PDF, images)
  text?: string;
  data?: string;
  existing?: { name: string; kind: string }[];
}

export async function extractModel(body: unknown, env: Env, authorization: string | undefined, model: string): Promise<{ status: number; json: unknown }> {
  const req = (body ?? {}) as ExtractRequest;
  const fileName = String(req.fileName ?? 'document').slice(0, 200);
  const mediaType = String(req.mediaType ?? '');
  const text = String(req.text ?? '').slice(0, MAX_TEXT);
  const data = String(req.data ?? '');
  if (!text.trim() && !data) return { status: 400, json: { error: 'That file had no text Corprax could read.' } };
  if (data && data.length > MAX_FILE) return { status: 413, json: { error: 'That file is too big. Try one under 3MB, or split it.' } };
  if (data && mediaType !== 'application/pdf' && !IMAGE_TYPES.includes(mediaType)) return { status: 415, json: { error: 'Send PDFs and images as files; other documents as text.' } };
  if (!env.ANTHROPIC_API_KEY) return { status: 503, json: { error: 'not-configured' } };

  // Company accounts (and the Corprax team) only, with accounts on
  let key = 'local';
  if (env.FIREBASE_PROJECT_ID || env.VITE_FIREBASE_PROJECT_ID) {
    const caller = await whoIsAsking(authorization, env);
    if (caller.kind === 'none') return { status: 401, json: { error: caller.reason } };
    key = caller.kind === 'company' ? caller.companyId : `admin:${caller.uid}`;
  }
  if (!allowed(key)) return { status: 429, json: { error: `Your company has read ${PER_HOUR} documents in the last hour. Try again later.` } };

  const existing = (Array.isArray(req.existing) ? req.existing : [])
    .slice(0, 400)
    .map((e) => `- ${String(e.name).slice(0, 120)} (${String(e.kind).slice(0, 20)})`)
    .join('\n');
  const intro = `Document: "${fileName}". Propose the entities and relationships it describes.`;
  const content: Anthropic.Beta.BetaContentBlockParam[] = data
    ? [
        mediaType === 'application/pdf'
          ? { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data } }
          : { type: 'image', source: { type: 'base64', media_type: mediaType as 'image/png', data } },
        { type: 'text', text: intro },
      ]
    : [{ type: 'text', text: `${intro}\n\n<document>\n${text}\n</document>` }];

  const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });
  try {
    const message = await streamJson(client, {
      model,
      max_tokens: 16000,
      output_config: { effort: 'medium', format: { type: 'json_schema', schema } },
      system: RULES(existing),
      messages: [{ role: 'user', content }],
    });
    meter(model, message.usage);
    if (shapeFailed(message.stop_reason)) return { status: 502, json: { error: 'The answer came back incomplete. Try again.' } };
    if (message.stop_reason === 'refusal') return { status: 422, json: { error: "Corprax couldn't read that document." } };
    const out = JSON.parse(message.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join(''));
    return { status: 200, json: { ...out, model, truncated: message.stop_reason === 'max_tokens' } };
  } catch (err) {
    return apiFailure('extract-model', err);
  }
}
