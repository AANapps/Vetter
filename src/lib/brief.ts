/**
 * A part's brief, read as steps: each with a title, where on the desktop it's done, and what to do, so nobody faces a
 * crowded paragraph (user, 2026-12-31). As written:
 *
 *   Read **Hannah’s email** first.
 *   1. Analysis [sheet › Summary]: fill in the sheet for every store
 *   - **Q1 Sales** (column C)
 *   - **Status** (column F): Missed or Met
 *
 * The square brackets hold app ids (more than one with " + " between), each with the place in it after ›. Briefs written
 * as plain sentences are split into steps, and where each is done is read from its words.
 */

export interface BriefPlace {
  app: string;
  at?: string;
}
export type BriefPart =
  | { kind: 'step'; n: number; title: string; text: string; bullets: string[]; places: BriefPlace[] }
  | { kind: 'fact'; label: string; text: string }
  | { kind: 'text'; text: string; places: BriefPlace[] };

const WORDS: [string, RegExp][] = [
  ['mail', /\be-?mails?\b|\brepl(?:y|ies)\b/i],
  ['sheet', /\b(?:work|spread)?sheet\b|\bworkbook\b|\(columns? [A-Z]\)/i],
  ['bi', /\bin BI\b|\bdashboard\b(?!_)/i],
  ['sql', /\bthe database\b|\bSQL\b/],
  ['code', /\b[\w-]+\.(?:js|ts|py|css)\b|\brun the tests\b|\bthe Code app\b/i],
  ['browser', /\bintranet\b|\bthe wiki\b|\bpull request\b|\brunbook\b|\bhelp centre\b/i],
  ['board', /\bthe board\b(?! meets)/i],
  ['docs', /\bin Docs\b|\bWord document\b/i],
  ['agents', /\bin Agents\b|\(Agents\)|\ban agent\b/],
  ['calendar', /\bcalendar\b/i],
  ['chat', /\bin Chat\b/],
  ['crm', /\bthe CRM\b/],
  ['helpdesk', /\bthe help desk\b|\balerts?\b/i],
];

// Where a sentence says its work is done, of the apps on this desktop
function placesIn(text: string, apps: string[], labels: Record<string, string>): BriefPlace[] {
  const at = (app: string) => (app === 'sheet' ? /\b(?:the|on the) ([A-Z][\w ]{1,24}?) sheet\b/.exec(text)?.[1] : undefined);
  const known = WORDS.filter(([app, words]) => apps.includes(app) && words.test(text)).map(([app]) => app);
  const named = Object.entries(labels).filter(([app, label]) => apps.includes(app) && !known.includes(app) && label.length > 3 && new RegExp(`\\b${label.replace(/[^\w ]/g, '.')}\\b`).test(text) && !WORDS.some(([w]) => w === app)).map(([app]) => app);
  return [...known, ...named].slice(0, 3).map((app) => ({ app, ...(at(app) && { at: `${at(app)} sheet` }) }));
}

// Sentences, not split at e.g. or an initial
export const sentences = (s: string) =>
  s
    .replace(/([.!?]["”’)]?)\s+(?=[A-Z“‘*])/g, (m, stop: string, i: number) => (/\b(?:e\.g|i\.e|vs|Mr|Mrs|Ms|Dr|St|[A-Z])\.$/.test(s.slice(0, i) + stop) ? m : `${stop}\n`))
    .split('\n')
    .map((x) => x.trim())
    .filter(Boolean);

// apps: the ids on this desktop. labels: the names of the day's own apps. An intro (the briefing) stays as paragraphs
export function readBrief(brief: string, apps: string[], labels: Record<string, string> = {}, intro = false): BriefPart[] {
  const lines = brief.split('\n').map((l) => l.trim()).filter(Boolean);
  const numbered = lines.some((l) => /^\d+\.\s/.test(l));
  const out: BriefPart[] = [];
  for (const line of lines) {
    const last = out[out.length - 1];
    const step = /^\d+\.\s+(.*)$/.exec(line);
    if (step) {
      const m = /^([^:[]{2,70}?)\s*(?:\[([^\]]+)\])?\s*:\s*(.*)$/.exec(step[1]);
      const title = (m?.[1] ?? '').replace(/\*\*/g, '').trim();
      const said = m ? m[3] : step[1];
      const text = said.charAt(0).toUpperCase() + said.slice(1);
      const given = m?.[2]?.split(' + ').map((p) => p.split('›').map((x) => x.trim())).filter(([app]) => apps.includes(app)).map(([app, at]) => ({ app, ...(at && { at }) }));
      out.push({ kind: 'step', n: out.filter((p) => p.kind === 'step').length + 1, title, text, bullets: [], places: given ?? placesIn(`${title}. ${text}`, apps, labels) });
    } else if (/^[-•]\s/.test(line) && last?.kind === 'step') last.bullets.push(line.slice(2).trim());
    else if (intro) {
      const fact = /^([^:.]{2,40}):\s+(.+)$/.exec(line);
      out.push(fact ? { kind: 'fact', label: fact[1], text: fact[2] } : { kind: 'text', text: line, places: [] });
    } else if (numbered) out.push({ kind: 'text', text: line, places: placesIn(line, apps, labels) });
    else for (const s of sentences(line)) out.push({ kind: 'step', n: out.length + 1, title: '', text: s, bullets: [], places: placesIn(s, apps, labels) });
  }
  // A step written as several sentences reads as a list
  for (const p of out) {
    if (p.kind !== 'step' || p.bullets.length || !p.title) continue;
    const s = sentences(p.text);
    if (s.length > 1) Object.assign(p, { text: '', bullets: s });
  }
  return out;
}

// The brief as plain words, for a list or the company's map
export const plainBrief = (brief: string) => brief.replace(/\*\*/g, '').replace(/^(\d+\.\s[^:[\n]*?)\s*\[[^\]\n]+\]\s*:/gm, '$1:');
