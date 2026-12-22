import { AssessmentTest } from '../types';
import { JOB_SIM_ANSWERS } from '../data/modules/jobSimAnswers';
import { DesktopConfig, DesktopState, emptyDesktop, repliesFor } from './desktop';
import { Workbook, parseWorkbook } from './spreadsheet';

/**
 * Example candidates for a client's results page (src/components/ClientResults.tsx): a library job simulation done well,
 * less well and badly, so the client sees a ranked list with results that open. Each is the simulation's model answer
 * with work left out and emails cut short, then marked by the real checks, so every score matches the work behind it.
 * No AI, and nothing saved. Loaded only once a client has finished, as it brings the model answers with it.
 */

export interface ExampleCandidate {
  id: string;
  name: string;
  location: string;
  years: number;
  minutes: number;
  daysAgo: number;
  // The share of the hands-on work they did, of the emails they sent, and of each email they wrote
  work: number;
  emails: number;
  text: number;
}

// None of these names is in any simulation (exampleResults.test.ts)
export const EXAMPLE_CANDIDATES: ExampleCandidate[] = [
  { id: 'example-1', name: 'Amelia Foster', location: 'London, UK', years: 6, minutes: 38, daysAgo: 2, work: 1, emails: 1, text: 1 },
  { id: 'example-2', name: 'Kwame Asante', location: 'Birmingham, UK', years: 4, minutes: 39, daysAgo: 3, work: 0.75, emails: 1, text: 0.5 },
  { id: 'example-3', name: 'Harriet Barnes', location: 'Leeds, UK', years: 5, minutes: 34, daysAgo: 1, work: 0.5, emails: 0.8, text: 0.45 },
  { id: 'example-4', name: 'Dominic Reid', location: 'Bristol, UK', years: 2, minutes: 40, daysAgo: 4, work: 0.35, emails: 0.7, text: 0.5 },
  { id: 'example-5', name: 'Elena Duarte', location: 'Manchester, UK', years: 1, minutes: 27, daysAgo: 2, work: 0.2, emails: 0.5, text: 0.45 },
];

const share = (n: number, part: number) => Math.round(n * part);

// The first part of an email, to the end of a sentence
const shorten = (body: string, part: number) => {
  const bits = body.match(/[^.!?\n]*(?:[.!?](?!\s|$)[^.!?\n]*)*[.!?\n]*\s*/g)?.filter(Boolean) ?? [body];
  return bits.slice(0, Math.max(1, share(bits.length, part))).join('').trim();
};

// The first of a list's items, or of an object's entries
const firstOf = (v: unknown, part: number): unknown => {
  if (Array.isArray(v)) return v.slice(0, share(v.length, part));
  if (v && typeof v === 'object') {
    const all = Object.entries(v);
    return Object.fromEntries(all.slice(0, share(all.length, part)));
  }
  return v;
};
// An app's saved work: each list or set of records in it, cut down
const partOf = (v: unknown, part: number): unknown =>
  v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, firstOf(x, part)])) : v;

// A desktop with only some of the work done
export function partDone(cfg: DesktopConfig, full: DesktopState, c: Pick<ExampleCandidate, 'work' | 'emails' | 'text'>): DesktopState {
  const start = emptyDesktop(cfg);
  const out: DesktopState = { ...full, sent: [], received: [] };
  if (c.work < 1) {
    const before = parseWorkbook(start.workbook);
    const after = parseWorkbook(full.workbook);
    // The sheets they changed, the last ones left as they were given
    const changed = after.sheets.filter((s) => JSON.stringify(s) !== JSON.stringify(before.sheets.find((b) => b.name === s.name)));
    const undone = new Set(changed.slice(share(changed.length, c.work)).map((s) => s.name));
    const book: Workbook = { ...after, sheets: after.sheets.flatMap((s) => (undone.has(s.name) ? before.sheets.filter((b) => b.name === s.name) : [s])) };
    out.workbook = JSON.stringify(book);
    out.code = firstOf(full.code, c.work) as DesktopState['code'];
    out.appStates = Object.fromEntries(Object.entries(full.appStates).map(([k, v]) => [k, JSON.stringify(partOf(JSON.parse(v), c.work))]));
    if (full.desk) out.desk = Object.fromEntries(Object.entries(full.desk).map(([k, v]) => [k, partOf(v, c.work)])) as DesktopState['desk'];
    if (full.myFiles) out.myFiles = firstOf(full.myFiles, c.work) as DesktopState['myFiles'];
    out.visited = firstOf(full.visited, c.work) as string[];
  }
  // The replies follow from what was sent
  for (const m of full.sent.slice(0, Math.max(1, share(full.sent.length, c.emails)))) {
    const mail = c.text < 1 ? { ...m, body: shorten(m.body, c.text) } : m;
    out.sent.push(mail);
    out.received.push(...repliesFor(cfg, out, mail));
  }
  return out;
}

// Each example candidate's finished desktop for a library simulation, before any client's names go on
export function exampleAnswers(sim: AssessmentTest): { who: ExampleCandidate; answer: DesktopState }[] {
  const cfg = sim.questions[0]?.desktop;
  const model = JOB_SIM_ANSWERS[sim.id];
  if (!cfg || !model) return [];
  // Read back as saved work is, so nothing is shared between them
  const full = JSON.parse(JSON.stringify(model(cfg))) as DesktopState;
  return EXAMPLE_CANDIDATES.map((who) => ({ who, answer: partDone(cfg, full, who) }));
}
