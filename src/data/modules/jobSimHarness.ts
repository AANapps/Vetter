import { DesktopConfig, DesktopState, SentEmail, emptyDesktop, repliesFor } from '../../lib/desktop';
import { TestRun } from '../../lib/deskCode';
import { Question } from '../../types';
import { parseWorkbook } from '../../lib/spreadsheet';

/**
 * Test tools for Corprax's job simulations (jobSims.test.ts): what every check reads must exist in the day, an empty
 * desktop must earn nothing, and a model answer (jobSimAnswers.ts) worked through the day must earn full marks.
 */

// Runs a Code app test program in Node, as the browser's worker does
export const nodeExec = async (program: string): Promise<TestRun> => {
  let out = '';
  try {
    new Function('console', program)({ log: (...a: unknown[]) => (out += `${a.map(String).join(' ')}\n`) });
  } catch (e) {
    return { results: [], error: String(e) };
  }
  const line = out.split('\n').find((l) => l.startsWith('__RESULTS__'));
  return line ? { results: JSON.parse(line.slice('__RESULTS__'.length)) } : { results: [], error: 'no results' };
};

// A model answer, built by working through the day: emails sent (and the replies they earn), pages visited, apps' state
export function workDay(cfg: DesktopConfig) {
  const s: DesktopState = { ...emptyDesktop(cfg), phase: Math.max(0, (cfg.phases?.length ?? 1) - 1) };
  let at = 1;
  const api = {
    state: s,
    send(to: string | string[], subject: string, body: string, attachments: string[] = [], cc: string[] = []) {
      const m: SentEmail = { to: Array.isArray(to) ? to : [to], cc, subject, body, attachments, at: at++ };
      s.sent.push(m);
      s.received.push(...repliesFor(cfg, s, m));
      return api;
    },
    visit(...urls: string[]) {
      s.visited.push(...urls);
      return api;
    },
    app(id: string, value: unknown) {
      s.appStates[id] = JSON.stringify(value);
      return api;
    },
    code(files: Record<string, string>) {
      s.code = { ...s.code, ...files };
      return api;
    },
    desk(patch: NonNullable<DesktopState['desk']>) {
      s.desk = { ...(s.desk ?? {}), ...patch };
      return api;
    },
    // Edits to the workbook: each sheet's cells to set, by address
    cells(sheet: string, cells: Record<string, string | number>) {
      const wb = parseWorkbook(s.workbook);
      let sh = wb.sheets.find((x) => x.name === sheet);
      if (!sh) wb.sheets.push((sh = { name: sheet, cells: {} } as (typeof wb.sheets)[number]));
      for (const [k, v] of Object.entries(cells)) {
        if (v === '') delete (sh.cells as Record<string, unknown>)[k];
        else (sh.cells as Record<string, unknown>)[k] = typeof v === 'number' ? String(v) : v;
      }
      s.workbook = JSON.stringify(wb);
      return api;
    },
    sheetRows(sheet: string) {
      return parseWorkbook(s.workbook).sheets.find((x) => x.name === sheet);
    },
  };
  return api;
}

const lower = (x: string) => x.trim().toLowerCase();

// Whatever a check reads that the day doesn't have: a page, a person, a reply, a file, an app, a ticket, a test
export function brokenReferences(q: Question): string[] {
  const cfg = q.desktop!;
  const out: string[] = [];
  const people = new Set([...cfg.contacts.map((c) => lower(c.email)), lower(cfg.user.email)]);
  const pages = new Set((cfg.pages ?? []).map((p) => lower(p.url)));
  const rules = new Set((cfg.replies ?? []).map((r) => r.id));
  const downloads = new Set((cfg.pages ?? []).flatMap((p) => p.blocks.flatMap((b) => (b.kind === 'download' ? [lower(b.file.name)] : []))));
  const fileNames = [
    ...(cfg.files ?? []),
    ...cfg.inbox.flatMap((m) => m.attachments ?? []),
    ...(cfg.replies ?? []).flatMap((r) => r.reply.attachments ?? []),
    ...(cfg.work?.chat?.channels ?? []).flatMap((c) => c.messages.flatMap((m) => m.attachments ?? [])),
    ...(cfg.work?.docs?.templates ?? []).map((t) => ({ name: t.name })),
  ].map((f) => lower(f.name));
  const sheets = new Set(parseWorkbook(cfg.workbook ?? '{}').sheets.map((x) => lower(x.name)));
  // A sheet may also be a file imported into the workbook (named after the file) or an agent's cleaned file
  const importable = new Set([...fileNames, ...(cfg.work?.agents?.tasks ?? []).flatMap((t) => (t.file ? [lower(t.file)] : []))].map((n) => n.replace(/\.[a-z]+$/, '')));
  const projectFiles = new Set((cfg.project?.files ?? []).map((f) => f.name));
  const checkIds = new Set([...(cfg.project?.checks ?? []).map((c) => c.id), ...(cfg.project?.mutants?.length ? ['suite:green', ...cfg.project.mutants.map((m) => `kill:${m.id}`)] : [])]);
  const tickets = new Set((cfg.work?.helpdesk?.tickets ?? []).map((t) => lower(t.id)));
  const boards = new Map((cfg.work?.board?.boards ?? []).map((b) => [b.id, new Set(b.items.map((i) => lower(i.id)))]));
  const agentTasks = new Set((cfg.work?.agents?.tasks ?? []).map((t) => lower(t.id)));
  const customApps = new Set((cfg.customApps ?? []).map((a) => a.id));
  const channels = new Set((cfg.work?.chat?.channels ?? []).map((c) => c.id));
  const forms = new Set((cfg.work?.forms?.forms ?? []).map((f) => f.id));
  const crm = new Set((cfg.work?.crm?.objects ?? []).map((o) => o.id));
  for (const r of cfg.replies ?? []) if (!people.has(lower(r.to))) out.push(`reply ${r.id} is from ${r.to}, who isn't in the address book`);
  for (const p of cfg.phases ?? []) if (p.scored && !p.brief.trim()) out.push(`part ${p.id} has no brief`);
  for (const tc of q.testCases) {
    const input = tc.input;
    const at = input.indexOf(':');
    const kind = input.slice(0, at);
    const rest = input.slice(at + 1);
    const [a, b] = rest.split(':');
    const bad = (why: string) => out.push(`${tc.description}: ${why} (${input})`);
    if (['sent', 'mail', 'firstmail', 'mailcount'].includes(kind) && !people.has(lower(rest))) bad('no such person');
    if (['attached', 'mailwith'].includes(kind) && !people.has(lower(a))) bad('no such person');
    if (['received', 'earned'].includes(kind) && !rules.has(rest)) bad('no such reply');
    if (kind === 'visited' && !pages.has(lower(rest))) bad('no such page');
    if (kind === 'downloaded' && !downloads.has(lower(rest))) bad('no such download');
    if (kind === 'app' && !customApps.has(a)) bad('no such app');
    if (kind === 'test' && !checkIds.has(rest)) bad('no such test');
    if (kind === 'filehas' && !projectFiles.has(a)) bad('no such file');
    if (['ticket', 'tagged'].includes(kind) && !tickets.has(lower(a))) bad('no such ticket');
    if (kind === 'item' && !boards.get(a)?.has(lower(b))) bad('no such board item');
    if (['newitems', 'newitemcount', 'items', 'itemwhere'].includes(kind) && !boards.has(a)) bad('no such board');
    if (kind.startsWith('agent') && !agentTasks.has(lower(a))) bad('no such agent task');
    if (['chat', 'chatcount', 'chatmentions'].includes(kind) && !channels.has(a)) bad('no such channel');
    if (['form', 'formcount'].includes(kind) && !forms.has(a)) bad('no such form');
    if (['record', 'records', 'recordwhere', 'recordsjoin'].includes(kind) && !crm.has(a)) bad('no such CRM object');
    if (kind === 'sheet')
      for (const [, name] of rest.matchAll(/([A-Za-z_][\w]*)!/g)) {
        const n = lower(name);
        // A sheet the check only reads when it's there (ISERROR first) needn't be
        if (!sheets.has(n) && !importable.has(n) && !rest.includes(`ISERROR(COUNTIF(${name}!`)) bad(`no sheet ${name}`);
      }
  }
  return out;
}
