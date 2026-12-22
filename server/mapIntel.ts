import { shapeFailed } from './stop.js';
import Anthropic from '@anthropic-ai/sdk';
import { streamJson } from './streamJson.js';
import { meter } from './meter.js';
import { apiFailure } from './generateTest.js';

/**
 * Company Map Intelligence (Phase 4): answers a question about the company from what the person can see of its map,
 * its simulation runs, agent test results and forecasts (sent by the browser, already filtered by their permissions).
 * Every recommendation cites the items it rests on and says what kind of evidence it is, its benefit, cost, risk,
 * dependencies and uncertainty. The company's AI credit, like its other AI work.
 */

type Env = Record<string, string | undefined>;

const MAX_DIGEST = 120_000;
const str = { type: 'string' };
const schema = {
  type: 'object',
  properties: {
    answer: str,
    recommendations: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          title: str,
          type: { type: 'string', enum: ['inefficiency', 'bottleneck', 'duplicate-system', 'risk', 'automation', 'agent-opportunity', 'data-quality', 'other'] },
          evidence: { type: 'array', items: str },
          basis: { type: 'string', enum: ['map structure', 'simulation', 'measured', 'assumption', 'estimate'] },
          benefit: str,
          cost: str,
          risk: str,
          dependencies: str,
          uncertainty: { type: 'string', enum: ['low', 'medium', 'high'] },
        },
        required: ['title', 'type', 'evidence', 'basis', 'benefit', 'cost', 'risk', 'dependencies', 'uncertainty'],
        additionalProperties: false,
      },
    },
    caveats: str,
  },
  required: ['answer', 'recommendations', 'caveats'],
  additionalProperties: false,
};

const RULES = `You are Corprax's operations analyst. You answer questions about one company using only the COMPANY DATA given:
its operating map (items with ids, kinds, owners, status and how sure we are of them; links between them), simulation
runs, AI agent test results and forecasts. British English, plain and specific, no em dashes.

Rules:
- Use only the data. Never invent people, systems, volumes, costs or results. If the data can't answer, say what is
  missing and how to get it (map it, run a simulation, add a forecast).
- Simulation results are simulated, test scores are from simulated runs, forecasts are estimates from the company's own
  assumptions: say so whenever you use them. Items marked inferred, unverified or outdated are not confirmed facts.
- recommendations: only where the data supports one. evidence lists the ids of the items it rests on (exact ids from
  the data). basis is what it rests on. benefit, cost, risk and dependencies in a sentence each, saying "unknown" where
  the data doesn't show it. uncertainty: low, medium or high.
- answer: a direct answer in a few short paragraphs or bullets (Markdown), at most about 300 words.
- caveats: one or two sentences on what limits the answer.`;

export async function mapIntel(body: unknown, apiKey: string | undefined, model: string): Promise<{ status: number; json: unknown }> {
  const req = (body ?? {}) as { question?: string; digest?: string };
  const question = String(req.question ?? '').trim().slice(0, 2000);
  const digest = String(req.digest ?? '').slice(0, MAX_DIGEST);
  if (!question) return { status: 400, json: { error: 'Ask a question.' } };
  if (!digest) return { status: 400, json: { error: 'There is nothing on the map to analyse yet.' } };
  if (!apiKey) return { status: 503, json: { error: 'not-configured' } };
  const client = new Anthropic({ apiKey });
  try {
    const message = await streamJson(client, {
      model,
      max_tokens: 6000,
      output_config: { effort: 'medium', format: { type: 'json_schema', schema } },
      system: RULES,
      messages: [{ role: 'user', content: `COMPANY DATA\n${digest}\n\nQUESTION\n${question}` }],
    });
    meter(model, message.usage);
    if (shapeFailed(message.stop_reason)) return { status: 502, json: { error: 'The answer came back incomplete. Try again.' } };
    return { status: 200, json: { ...JSON.parse(message.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('')), model } };
  } catch (err) {
    return apiFailure('map-intel', err);
  }
}
