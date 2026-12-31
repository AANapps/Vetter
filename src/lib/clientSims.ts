import { collection, deleteDoc, deleteField, doc, getDoc, getDocs, setDoc, writeBatch } from 'firebase/firestore';
import { AssessmentTest, JobPosting, isJobSim } from '../types';
import { STANDARD_ASSESSMENTS } from '../data/mockData';
import { mainOrigin } from './hireHost';
import { withJobAi } from './jobTests';
import { parseCsv } from './csv';
import { signedInHeaders } from './aiRequest';
import { auth, db, firebaseEnabled } from './firebase';

/**
 * Client links (user, 2026-12-22): a library job simulation sent to a business with its own name, hiring manager and
 * logo on it. There is one simulation; a link (/sim/<id>) only holds the client's details, and the names are swapped in
 * the browser as it opens (personaliseSim), marking included. No AI and no account: the desktop runs without its AI
 * assistant and agents. Made, edited and deleted in the admin panel (ClientLinksAdmin), one at a time or from a list.
 */

export interface ClientDetails {
  company: string;
  // Left empty when a link is made: a made-up name (madeUpManager)
  managerName: string;
  managerRole: string;
  // A small data URL, or a web address
  logo?: string;
}
export interface ClientSim extends ClientDetails {
  id: string;
  simId: string;
  createdAt: string;
  updatedAt: string;
  // What's been done with the link, written only by the server (server/clientSeen.ts). Times are the latest of each
  seen?: { opens?: number; openedAt?: string; startedAt?: string; finishedAt?: string };
}

// ---------- The swap ----------

// The made-up names in each library job simulation. hosts: its web and email addresses, longest first; a whole domain
// becomes the client's .co.uk, a bare stem just the client's name
interface Cast {
  manager: string;
  role: string;
  // Short forms of the company's name used on their own
  short?: string[];
  hosts: string[];
}
export const CASTS: Record<string, Cast> = {
  'test-sim-ds-01': { manager: 'Dan Okoro', role: 'Head of Product', hosts: ['lumenfit.app', 'lumenfit'] },
  'test-sim-dev-01': { manager: 'Maya Ito', role: 'Product Manager', hosts: ['fernway.dev', 'fernway'] },
  'test-sim-soc-01': { manager: 'Rhea Collins', role: 'SOC Lead', short: ['Northgate'], hosts: ['northgate-logistics', 'northgate'] },
  'test-sim-aie-01': { manager: 'Owen Price', role: 'Engineering Manager, AI', short: ['Brightpath'], hosts: ['brightpath-energy', 'brightpath'] },
  'test-sim-support-01': { manager: 'Jo Bennett', role: 'Team Lead, Customer Care', hosts: ['bloomvale'] },
  'test-sim-fe-01': { manager: 'Maya Ito', role: 'Product Manager', hosts: ['fernway.dev', 'fernway'] },
  'test-da-sim': { manager: 'Hannah Okafor', role: 'Operations Director', short: ['Ridgeway'], hosts: ['ridgewaycoffee'] },
  'test-da-sim-ai': { manager: 'Hannah Okafor', role: 'Operations Director', short: ['Ridgeway'], hosts: ['ridgewaycoffee'] },
  'test-sim-qa-01': { manager: 'Maya Lindgren', role: 'QA Lead', hosts: ['kestrelbooks'] },
  'test-sim-its-01': { manager: 'Priya Shah', role: 'IT Manager', hosts: ['harbourandpine', 'harbourpine'] },
  'test-sim-net-01': { manager: 'Olu Adeyemi', role: 'Network Manager', hosts: ['calder.ac.uk', 'calder'] },
  'test-sim-sa-01': { manager: 'Hanna Brandt', role: 'Head of Systems', hosts: ['pembertonbooks', 'pemberton'] },
  'test-sim-cloud-01': { manager: 'Ines Duarte', role: 'Head of Platform', hosts: ['marquee-tickets', 'marquee'] },
  'test-sim-ux-01': { manager: 'Mei Tanaka', role: 'Design Lead', hosts: ['orchard-dental.app', 'orchard-dental'] },
  'test-sim-ba-01': { manager: 'Grace Okoye', role: 'Head of Change', hosts: ['harrowvalehomes.org.uk', 'harrowvale'] },
  'test-sim-pm-01': { manager: 'Fiona Grant', role: 'Museum Director', hosts: ['northbankmuseum.org.uk', 'northbankmuseum'] },
  'test-sim-fa-01': { manager: 'Ruth Adler', role: 'Chief Financial Officer', hosts: ['otterandoak'] },
  'test-sim-acc-01': { manager: 'Nadia Karim', role: 'Finance Director', hosts: ['fennelandrye'] },
  'test-sim-dm-01': { manager: 'Tess Bright', role: 'Head of Marketing', hosts: ['wrenandmoss'] },
};

export const CLIENT_SIMS = STANDARD_ASSESSMENTS.filter((t) => isJobSim(t) && CASTS[t.id]);
export const simRole = (t: AssessmentTest) => t.roles?.[0] ?? t.scenario?.role ?? t.title;

// The names go into code, spreadsheets, databases and JSON inside the simulation, so characters that mean something
// there are taken out, and straight quotes become typographic ones
export const cleanName = (s: string, max = 120) =>
  s
    .replace(/'/g, '’')
    .replace(/[\u0000-\u001f\u2028\u2029]+/g, ' ')
    .replace(/["`\\<>{}$|]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max)
    .trim();

// A hiring manager for a client who gave none (user, 2026-12-22). Worked out from the company's name, so the same client
// always gets the same one and a list uploaded twice still matches. None of these first names is in any simulation
export const MADE_UP_FIRST = ['Rachel', 'Simon', 'Alison', 'Martin', 'Farah', 'Duncan', 'Naomi', 'Stuart', 'Leila', 'Graham', 'Bethan', 'Imran', 'Claire', 'Rohan', 'Vanessa', 'Callum'];
const MADE_UP_LAST = ['Whitfield', 'Hargreaves', 'Rahman', 'Pearce', 'Lawson', 'Desai', 'Thornton', 'Mbeki', 'Ellison', 'Kaur', 'Barrett', 'Novak', 'Sinclair', 'Hussain', 'Prescott'];
export function madeUpManager(company: string): string {
  let h = 7;
  for (const ch of company.toLowerCase()) h = (h * 31 + ch.codePointAt(0)!) >>> 0;
  return `${MADE_UP_FIRST[h % MADE_UP_FIRST.length]} ${MADE_UP_LAST[h % MADE_UP_LAST.length]}`;
}

const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/&/g, 'and').replace(/[’']/g, '');
const addressOf = (company: string) =>
  plain(company).replace(/\b(limited|ltd|plc|llp|inc|llc)\b\.?/g, '').replace(/[^a-z0-9]+/g, '').slice(0, 30) || 'company';

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// The swap for one simulation and client, over any text: everything in one pass, so a client's name that happens to
// contain one of the made-up ones is never swapped again
export function swapper(test: AssessmentTest, details: ClientDetails): (text: string) => string {
  const cast = CASTS[test.id];
  const company = cleanName(details.company);
  if (!cast || !test.scenario || !company) return (t) => t;
  const slug = addressOf(company);
  // Names and job titles match whole words; web and email addresses match anywhere
  const words = new Map<string, string>([[test.scenario.company, company], ...(cast.short ?? []).map((s): [string, string] => [s, company])]);
  const hosts = new Map<string, string>(cast.hosts.map((h) => [h, h.includes('.') ? `${slug}.co.uk` : slug]));

  const name = cleanName(details.managerName).replace(/^(mr|mrs|ms|miss|mx|dr|prof)\.?\s+/i, '');
  if (name) {
    const [oldFirst, oldLast] = cast.manager.split(' ');
    const parts = name.split(' ');
    words.set(cast.manager, name);
    words.set(oldFirst, parts[0]);
    // Their email, kept apart from the day's other people
    const others = (test.questions[0].desktop?.contacts ?? []).filter((c) => c.name !== cast.manager).map((c) => c.email.split('@')[0]);
    const local = plain(name).split(/[^a-z0-9]+/).filter(Boolean).join('.') || 'hiring.manager';
    hosts.set(`${oldFirst}.${oldLast}`.toLowerCase(), others.includes(local) ? `${local}.1` : local);
  }
  const role = cleanName(details.managerRole);
  if (role) words.set(cast.role, role);

  const any = (keys: Iterable<string>) => [...keys].sort((a, b) => b.length - a.length).map(escape).join('|');
  // What's before a word is matched with it (older Safari has no lookbehind). "\n" and "\t" written out as two
  // characters are line breaks and tabs in the JSON kept inside a simulation (its workbook, its apps' data)
  const re = new RegExp(`(^|\\\\[nrt]|[^\\p{L}\\p{N}])(${any(words.keys())})(?![\\p{L}\\p{N}])|(${any(hosts.keys())})`, 'gu');
  return (text) => text.replace(re, (_all, before: string | undefined, word: string | undefined, host: string | undefined) => (host ? hosts.get(host)! : `${before ?? ''}${words.get(word!)!}`));
}

// Every piece of text in a value, swapped
export function swapAll<T>(value: T, swap: (text: string) => string): T {
  if (typeof value === 'string') return swap(value) as T;
  if (Array.isArray(value)) return value.map((v) => swapAll(v, swap)) as T;
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, swapAll(v, swap)])) as T;
  return value;
}

export const personaliseSim = (test: AssessmentTest, details: ClientDetails): AssessmentTest => swapAll(test, swapper(test, details));

// The simulation behind a link as the client takes it: their names, and no AI (it needs an account)
export function simForClient(c: Pick<ClientSim, 'simId'> & ClientDetails): AssessmentTest | null {
  const test = CLIENT_SIMS.find((t) => t.id === c.simId);
  return test ? personaliseSim(withJobAi(test, { aiInSimulations: false } as JobPosting), c) : null;
}

// ---------- The links ----------

const newId = () => [...crypto.getRandomValues(new Uint8Array(12))].map((b) => b.toString(16).padStart(2, '0')).join('');
export const clientSimLink = (id: string) => `${mainOrigin()}/sim/${id}`;
const ref = (id: string) => doc(db(), 'clientSims', id);

export async function loadClientSim(id: string): Promise<ClientSim | null> {
  const snap = await getDoc(ref(id));
  return snap.exists() ? (snap.data() as ClientSim) : null;
}

export const listClientSims = async (): Promise<ClientSim[]> =>
  (await getDocs(collection(db(), 'clientSims'))).docs.map((d) => d.data() as ClientSim).sort((a, b) => b.createdAt.localeCompare(a.createdAt));

export function newClientSim(simId: string, d: ClientDetails): ClientSim {
  const now = new Date().toISOString();
  const company = cleanName(d.company);
  return {
    id: newId(),
    simId,
    company,
    managerName: cleanName(d.managerName) || madeUpManager(company),
    managerRole: cleanName(d.managerRole),
    ...(d.logo && { logo: d.logo }),
    createdAt: now,
    updatedAt: now,
  };
}

// An edit leaves what's been seen alone: the server may have added to it since the list was loaded
export const saveClientSim = ({ seen: _, ...c }: ClientSim) => setDoc(ref(c.id), { ...c, logo: c.logo ?? deleteField() }, { merge: true });
export const deleteClientSim = (id: string) => deleteDoc(ref(id));

// Many at once, in batches Firestore takes. onBatch: the ones just done, so a failure part way loses nothing
async function inBatches<T>(items: T[], write: (batch: ReturnType<typeof writeBatch>, item: T) => void, onBatch: (done: T[]) => void) {
  for (let i = 0; i < items.length; i += 400) {
    const some = items.slice(i, i + 400);
    const batch = writeBatch(db());
    some.forEach((x) => write(batch, x));
    await batch.commit();
    onBatch(some);
  }
}
export const saveClientSims = (list: ClientSim[], onBatch: (done: ClientSim[]) => void) => inBatches(list, (b, c) => b.set(ref(c.id), c), onBatch);
export const deleteClientSims = (ids: string[], onBatch: (done: string[]) => void) => inBatches(ids, (b, id) => b.delete(ref(id)), onBatch);

// ---------- Opened, started, finished (user, 2026-12-23) ----------

// Opens before this day weren't recorded
export const SEEN_SINCE = '2026-12-23';
export const SEEN_LABELS = { none: 'Not opened', opened: 'Opened', started: 'Started', finished: 'Finished' } as const;
export type SeenStatus = keyof typeof SEEN_LABELS;
// The furthest they've got
export const seenStatus = ({ seen }: Pick<ClientSim, 'seen'>): SeenStatus =>
  seen?.finishedAt ? 'finished' : seen?.startedAt ? 'started' : seen?.openedAt ? 'opened' : 'none';

// Tells the server, once per tab for each step, so a refresh isn't another open. The sign-in goes with it so the Corprax
// team's own visits aren't counted. It never gets in the client's way: a failure is only logged
export async function markSeen(id: string, step: Exclude<SeenStatus, 'none'>): Promise<void> {
  const k = `client-seen:${id}:${step}`;
  try {
    if (sessionStorage.getItem(k)) return;
    sessionStorage.setItem(k, '1');
  } catch {
    // Storage is off: it may count twice
  }
  try {
    if (firebaseEnabled) await auth().authStateReady();
    const res = await fetch('/api/client-seen', { method: 'POST', headers: await signedInHeaders(), body: JSON.stringify({ id, step }), keepalive: true });
    if (!res.ok) throw new Error(`client-seen ${res.status}`);
  } catch (err) {
    console.warn('Couldn’t record the visit', err);
    try {
      sessionStorage.removeItem(k);
    } catch {
      // As above
    }
  }
}

// ---------- A list of clients (Excel or CSV) ----------

export const MAX_LIST = 2000;
export interface ListRow {
  // The row as it was in the file, given back with its link
  cells: string[];
  details: ClientDetails;
  simId: string;
  // Why no link can be made
  problem?: string;
}
export interface ClientList {
  headers: string[];
  rows: ListRow[];
}

const COLUMNS = {
  company: ['company', 'company name', 'business', 'business name', 'client', 'client name', 'organisation', 'organization', 'organisation name', 'account name'],
  manager: ['hiring manager', 'hiring manager name', 'manager', 'manager name', 'contact', 'contact name', 'full name', 'name', 'contact person'],
  first: ['first name', 'firstname', 'forename'],
  last: ['last name', 'lastname', 'surname'],
  role: ['job title', 'title', 'manager job title', 'hiring manager job title', 'position', 'manager role', 'contact job title', 'role'],
  sim: ['job sim', 'job simulation', 'simulation', 'sim', 'test'],
  logo: ['logo', 'logo url', 'logo link'],
};
const key = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

export const findSim = (text: string) => {
  const k = key(text);
  return CLIENT_SIMS.find((t) => [simRole(t), t.scenario?.role ?? '', t.title, t.id].some((n) => key(n) === k));
};

// The best-named column wins, not the first one across
const columnsIn = (headers: string[]) => {
  const col = (names: string[]) => names.map((n) => headers.findIndex((h) => key(h) === n)).find((i) => i >= 0) ?? -1;
  return { company: col(COLUMNS.company), manager: col(COLUMNS.manager), first: col(COLUMNS.first), last: col(COLUMNS.last), role: col(COLUMNS.role), sim: col(COLUMNS.sim), logo: col(COLUMNS.logo) };
};

// A client as typed or pasted: sim is a job simulation's name, blank for the one picked for them all
export interface TypedClient extends ClientDetails {
  sim: string;
}
export const typedBlank = (c: TypedClient) => ![c.company, c.managerName, c.managerRole, c.sim].some((s) => s.trim());

function toRow(typed: TypedClient, cells: string[], defaultSimId: string): ListRow {
  const company = cleanName(typed.company);
  const details: ClientDetails = {
    company,
    managerName: cleanName(typed.managerName) || (company && madeUpManager(company)),
    managerRole: cleanName(typed.managerRole),
    ...(typed.logo && { logo: typed.logo }),
  };
  const sim = typed.sim.trim() ? findSim(typed.sim)?.id : defaultSimId;
  const problem = !details.company ? 'No company name' : !sim ? `No job sim called “${typed.sim.trim()}”` : undefined;
  return { cells, details, simId: sim ?? defaultSimId, ...(problem && { problem }) };
}
export const checkTyped = (typed: TypedClient, defaultSimId: string) => toRow(typed, [], defaultSimId);

const CELLS = ['company', 'managerName', 'managerRole', 'sim'] as const;

/**
 * Clients pasted into the cells, from any of: cells copied from a spreadsheet (with headings or without), lines like
 * "Smith & Co, Sarah Jones, Head of Data", labelled lines ("Company: Smith & Co"), or a list of company names. at: the
 * column pasted into. Only what was there comes back for each; null means it's ordinary text for the one cell.
 */
export function readPaste(text: string, at = 0): Partial<TypedClient>[] | null {
  const lines = text.split(/\r\n|\n|\r/).map((l) => l.trim()).filter(Boolean);
  if (!lines.length) return null;
  if (!text.includes('\t')) {
    const labelled = lines.map((l) => {
      const m = l.match(/^([^:]{2,40}):\s*(.*)$/);
      const k = m && key(m[1]);
      const field: (typeof CELLS)[number] | undefined = !k ? undefined : COLUMNS.company.includes(k) ? 'company' : COLUMNS.manager.includes(k) ? 'managerName' : COLUMNS.role.includes(k) ? 'managerRole' : COLUMNS.sim.includes(k) ? 'sim' : undefined;
      return field ? { field, value: m![2] } : null;
    });
    // Labelled lines, one client after another: a label seen again starts the next. Other lines among them are left out
    if (labelled.some((l) => l?.field === 'company')) {
      const out: Partial<TypedClient>[] = [{}];
      for (const l of labelled) {
        if (!l) continue;
        if (out[out.length - 1][l.field] !== undefined) out.push({});
        out[out.length - 1][l.field] = l.value;
      }
      return out;
    }
    // One line needs two commas to be a client and not just a name with a comma in it
    if (lines.length === 1 && (lines[0].match(/,/g) ?? []).length < 2) return null;
  }
  const table = parseCsv(text, text.includes('\t') ? '\t' : ',').map((r) => r.map((c) => c.replace(/\s+/g, ' ').trim())).filter((r) => r.some(Boolean));
  const c = columnsIn(table[0]);
  if (c.company >= 0 && table.length > 1)
    return table.slice(1).map((r) => {
      const get = (i: number) => (i >= 0 ? r[i] ?? '' : '');
      const logo = get(c.logo);
      return { company: get(c.company), managerName: c.first >= 0 ? `${get(c.first)} ${get(c.last)}`.trim() : get(c.manager), managerRole: get(c.role), sim: get(c.sim), ...(/^https:\/\/\S+$/i.test(logo) && { logo }) };
    });
  return table.map((r) => Object.fromEntries(r.slice(0, CELLS.length - at).map((v, i) => [CELLS[at + i], v])));
}

export function readClientList(table: string[][], defaultSimId: string): ClientList {
  const all = table.map((r) => r.map((c) => c.trim()));
  // The headings may sit under a title row or two
  const at = all.slice(0, 10).findIndex((r) => r.some((c) => COLUMNS.company.includes(key(c))));
  if (at < 0) throw new Error('No Company column found. Give the columns headings in the first row: Company, Hiring manager, Job title.');
  const headers = all[at];
  const c = columnsIn(headers);
  const rows = all.slice(at + 1).filter((r) => r.some(Boolean));
  if (!rows.length) throw new Error('There are headings but no rows under them.');
  if (rows.length > MAX_LIST) throw new Error(`That's ${rows.length} rows. Upload up to ${MAX_LIST} at a time.`);
  return {
    headers,
    rows: rows.map((cells): ListRow => {
      const get = (i: number) => (i >= 0 ? cells[i] ?? '' : '');
      const logo = get(c.logo);
      const typed: TypedClient = {
        company: get(c.company),
        managerName: c.first >= 0 ? `${get(c.first)} ${get(c.last)}` : get(c.manager),
        managerRole: get(c.role),
        sim: get(c.sim),
        ...(/^https:\/\/\S+$/i.test(logo) && { logo }),
      };
      return toRow(typed, cells, defaultSimId);
    }),
  };
}

// Rows for the same client, manager and simulation share a link, and a list uploaded twice makes no doubles
export const sameClient = (c: { simId: string } & ClientDetails) => [c.simId, c.company, c.managerName, c.managerRole].map((s) => s.toLowerCase()).join('|');
