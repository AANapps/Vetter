import React, { useEffect, useMemo, useState } from 'react';
import { Check, Copy, Download, ExternalLink, FileSpreadsheet, ImagePlus, Pencil, Plus, Search, Trash2, Upload, X } from 'lucide-react';
import { accountError } from '../lib/accounts';
import {
  CASTS,
  CLIENT_SIMS,
  ClientDetails,
  ClientList,
  ClientSim,
  ListRow,
  SEEN_LABELS,
  SEEN_SINCE,
  SeenStatus,
  MAX_LIST,
  TypedClient,
  checkTyped,
  cleanName,
  madeUpManager,
  clientSimLink,
  deleteClientSims,
  listClientSims,
  newClientSim,
  readClientList,
  readPaste,
  sameClient,
  saveClientSim,
  saveClientSims,
  seenStatus,
  simRole,
  typedBlank,
} from '../lib/clientSims';
import { downloadFile, parseCsv, readTextFile, toCsv } from '../lib/csv';
import { xlsxRows } from '../lib/documentText';
import { imageFromFile } from '../lib/imageUpload';

const PAGE = 50;
const DEFAULT_SIM = CLIENT_SIMS.find((t) => t.id === 'test-da-sim')?.id ?? CLIENT_SIMS[0]?.id ?? '';
const SIMS = [...CLIENT_SIMS].sort((a, b) => simRole(a).localeCompare(simRole(b)));
const roleOf = (simId: string) => {
  const t = CLIENT_SIMS.find((x) => x.id === simId);
  return t ? simRole(t) : 'Removed simulation';
};
const BLANK: ClientDetails = { company: '', managerName: '', managerRole: '' };
const EMPTY_ROW: TypedClient = { ...BLANK, sim: '' };
// More than this pasted at once is shown as a list, not as cells to type in
const MAX_CELLS = 100;
const field = 'w-full h-10 px-3 text-sm border border-slate-300 rounded-lg bg-white';
const primary = 'h-10 px-4 inline-flex items-center gap-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-sm font-semibold';
const secondary = 'h-10 px-3 inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-50 text-sm font-semibold text-slate-700';

// Excel reads a CSV as UTF-8 only with this at the start, so accents survive
const saveCsv = (name: string, rows: unknown[][]) => downloadFile(name, `\ufeff${toCsv(rows)}`);
const problemOf = (err: unknown) =>
  (err as { code?: string })?.code === 'permission-denied' ? 'The database refused this. The newest Firestore rules need publishing before client links work.' : accountError(err);

const SEEN_STYLES: Record<SeenStatus, string> = {
  none: 'bg-slate-100 text-slate-600',
  opened: 'bg-sky-50 text-sky-800',
  started: 'bg-amber-50 text-amber-800',
  finished: 'bg-emerald-50 text-emerald-800',
};
const when = (iso?: string) => (iso ? new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '');

const SimPicker: React.FC<{ value: string; onChange: (id: string) => void; id: string }> = ({ value, onChange, id }) => (
  <select id={id} value={value} onChange={(e) => onChange(e.target.value)} className={field}>
    {SIMS.map((t) => (
      <option key={t.id} value={t.id}>
        {simRole(t)}
      </option>
    ))}
  </select>
);

/**
 * Admin panel → Client links: a library job simulation sent to a business with its own name on it (src/lib/clientSims.ts).
 * Typed or pasted into cells, one or many, or made from an Excel or CSV file, one link per row; edited and deleted here.
 */
export const ClientLinksAdmin: React.FC = () => {
  const [links, setLinks] = useState<ClientSim[] | null>(null);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');
  const [busy, setBusy] = useState(false);
  // Links just made, to copy
  const [made, setMade] = useState<ClientSim[]>([]);
  // The clients being typed or pasted in
  const [cells, setCells] = useState<TypedClient[]>([EMPTY_ROW]);
  // The link being edited
  const [editing, setEditing] = useState<ClientSim | null>(null);
  const [form, setForm] = useState<ClientDetails>(BLANK);
  const [simId, setSimId] = useState(DEFAULT_SIM);
  // The list being uploaded
  const [listSim, setListSim] = useState(DEFAULT_SIM);
  const [table, setTable] = useState<{ name: string; rows: string[][] } | null>(null);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<SeenStatus | 'all'>('all');
  const [shown, setShown] = useState(PAGE);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [copied, setCopied] = useState('');

  useEffect(() => {
    listClientSims().then(setLinks, (err) => {
      setLinks([]);
      setError(problemOf(err));
    });
  }, []);

  const run = async (action: () => Promise<string>) => {
    setBusy(true);
    setError('');
    setDone('');
    setMade([]);
    try {
      setDone(await action());
    } catch (err) {
      setError(problemOf(err));
    } finally {
      setBusy(false);
    }
  };

  const copy = (id: string) =>
    navigator.clipboard?.writeText(clientSimLink(id)).then(
      () => {
        setCopied(id);
        setTimeout(() => setCopied((c) => (c === id ? '' : c)), 1500);
      },
      () => setError(`Couldn't copy. The link is ${clientSimLink(id)}`)
    );

  const pickLogo = async (e: React.ChangeEvent<HTMLInputElement>, use: (logo: string) => void) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      use(await imageFromFile(file, { size: 320, square: false }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'That image couldn’t be added.');
    }
  };

  const reset = () => {
    setEditing(null);
    setForm(BLANK);
  };
  const edit = (c: ClientSim) => {
    setEditing(c);
    setSimId(c.simId);
    setForm({ company: c.company, managerName: c.managerName, managerRole: c.managerRole, logo: c.logo });
    requestAnimationFrame(() => document.getElementById('client-link-form')?.scrollIntoView({ behavior: 'smooth', block: 'center' }));
  };

  const save = () =>
    run(async () => {
      if (!editing) return '';
      const next = { ...newClientSim(simId, form), id: editing.id, createdAt: editing.createdAt, ...(editing.seen && { seen: editing.seen }) };
      if (!next.company) throw new Error('Add the company’s name.');
      await saveClientSim(next);
      setLinks((l) => (l ?? []).map((c) => (c.id === next.id ? next : c)));
      reset();
      return `${next.company} updated. Their link is the same.`;
    });

  const remove = (ids: string[], what: string) => {
    if (!window.confirm(`Delete ${what}? ${ids.length === 1 ? 'The link stops' : 'The links stop'} working straight away, and this can't be undone.`)) return;
    run(async () => {
      await deleteClientSims(ids, (gone) => {
        const out = new Set(gone);
        setLinks((l) => (l ?? []).filter((c) => !out.has(c.id)));
        setPicked((p) => new Set([...p].filter((id) => !out.has(id))));
        if (editing && out.has(editing.id)) reset();
      });
      return `Deleted ${what}.`;
    });
  };

  // ---------- The list ----------
  const list = useMemo((): { data?: ClientList; problem?: string } => {
    if (!table) return {};
    try {
      return { data: readClientList(table.rows, listSim) };
    } catch (err) {
      return { problem: err instanceof Error ? err.message : 'That list couldn’t be read.' };
    }
  }, [table, listSim]);
  const existing = useMemo(() => new Map((links ?? []).map((c) => [sameClient(c), c.id])), [links]);
  const good = list.data?.rows.filter((r) => !r.problem) ?? [];
  const bad = (list.data?.rows.length ?? 0) - good.length;
  const toMake = new Set(good.map((r) => sameClient({ simId: r.simId, ...r.details })).filter((k) => !existing.has(k))).size;

  const openList = async (file: File) => {
    setError('');
    setDone('');
    setTable(null);
    try {
      const type = file.name.toLowerCase().split('.').pop();
      if (type !== 'xlsx' && type !== 'csv') throw new Error('Pick an Excel (.xlsx) or CSV file. An older .xls file needs saving as .xlsx first.');
      const rows = type === 'xlsx' ? await xlsxRows(await file.arrayBuffer()) : parseCsv((await readTextFile(file)).replace(/^\ufeff/, ''));
      setTable({ name: file.name, rows });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'That file couldn’t be read.');
    }
  };

  // A link for each row, reusing the ones already made for the same client. Gives back each row's link
  const make = async (rows: ListRow[]) => {
    const ids = new Map(existing);
    const fresh: ClientSim[] = [];
    for (const r of rows) {
      const k = sameClient({ simId: r.simId, ...r.details });
      if (r.problem || ids.has(k)) continue;
      const c = newClientSim(r.simId, r.details);
      ids.set(k, c.id);
      fresh.push(c);
    }
    // Shown as each batch is saved, so if one fails, trying again only makes the rest
    await saveClientSims(fresh, (some) => setLinks((l) => [...some, ...(l ?? [])]));
    return { fresh, idOf: (r: ListRow) => ids.get(sameClient({ simId: r.simId, ...r.details }))! };
  };

  const makeAll = () =>
    run(async () => {
      const data = list.data!;
      const { fresh, idOf } = await make(data.rows);
      // Their own list back, with each row's link
      saveCsv(`${table!.name.replace(/\.\w+$/, '')} with links.csv`, [
        [...data.headers, 'Simulation link'],
        ...data.rows.map((r) => [...data.headers.map((_, i) => r.cells[i] ?? ''), r.problem ? `Not made: ${r.problem}` : clientSimLink(idOf(r))]),
      ]);
      setTable(null);
      return `${fresh.length} ${fresh.length === 1 ? 'link' : 'links'} made. Your list has downloaded with a link on each row.`;
    });

  // ---------- Typed or pasted clients ----------
  const typed = cells.filter((c) => !typedBlank(c)).map((c) => checkTyped(c, listSim));
  const setCell = (i: number, c: Partial<TypedClient>) => setCells((rows) => rows.map((r, n) => (n === i ? { ...r, ...c } : r)));
  const paste = (e: React.ClipboardEvent, row: number, column: number) => {
    const got = readPaste(e.clipboardData.getData('text/plain'), column);
    if (!got) return;
    e.preventDefault();
    if (got.length > MAX_CELLS) {
      setTable({ name: 'Pasted list', rows: [['Company', 'Hiring manager', 'Job title', 'Job sim', 'Logo'], ...got.map((g) => [g.company ?? '', g.managerName ?? '', g.managerRole ?? '', g.sim ?? '', g.logo ?? ''])] });
      return;
    }
    setCells((rows) => {
      const next = [...rows];
      got.forEach((g, n) => (next[row + n] = { ...(next[row + n] ?? EMPTY_ROW), ...g }));
      return next;
    });
  };
  const makeTyped = () =>
    run(async () => {
      const { idOf } = await make(typed);
      const now = typed.map((r) => ({ ...newClientSim(r.simId, r.details), id: idOf(r) }));
      setMade(now.filter((c, i) => now.findIndex((x) => x.id === c.id) === i));
      setCells([EMPTY_ROW]);
      return now.length === 1 ? `${now[0].company}’s link is ready.` : `${now.length} links are ready.`;
    });
  // Pastes into a spreadsheet as two columns
  const copyMade = () =>
    navigator.clipboard?.writeText(made.length === 1 ? clientSimLink(made[0].id) : made.map((c) => `${c.company}\t${clientSimLink(c.id)}`).join('\n')).then(
      () => {
        setCopied('made');
        setTimeout(() => setCopied((c) => (c === 'made' ? '' : c)), 1500);
      },
      () => setError('Couldn’t copy. Copy the links from the list below.')
    );

  // ---------- The links ----------
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  const found = (links ?? []).filter((c) => {
    if (status !== 'all' && seenStatus(c) !== status) return false;
    const text = `${c.company} ${c.managerName} ${c.managerRole} ${roleOf(c.simId)}`.toLowerCase();
    return words.every((w) => text.includes(w));
  });
  const chosen = found.filter((c) => picked.has(c.id));
  const cast = CASTS[simId];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-bold">Client links</h2>
        <p className="text-sm text-slate-600 mt-1 max-w-2xl">
          Send a library job simulation with the client’s own name, hiring manager and logo on it. They open it without an account, on a computer.
        </p>
      </div>
      {error && <p role="alert" className="text-sm text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">{error}</p>}
      {done && (
        <div role="status" className="flex flex-wrap items-center gap-3 text-sm text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
          <span>{done}</span>
          {made.length === 1 && <span className="font-mono text-xs break-all">{clientSimLink(made[0].id)}</span>}
          {made.length > 0 && (
            <button type="button" onClick={copyMade} className={`${secondary} ml-auto`}>
              {copied === 'made' ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              {copied === 'made' ? 'Copied' : made.length === 1 ? 'Copy link' : `Copy ${made.length} links`}
            </button>
          )}
        </div>
      )}

      {editing && (
      <form
        id="client-link-form"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
        className="bg-white border border-slate-200 rounded-xl p-5 space-y-4"
      >
        <h3 className="font-bold">Edit {editing.company}</h3>
        <div className="grid sm:grid-cols-2 gap-4">
          <label className="block text-xs font-semibold text-slate-700 space-y-1" htmlFor="cl-sim">
            <span>Job simulation</span>
            <SimPicker id="cl-sim" value={simId} onChange={setSimId} />
          </label>
          <label className="block text-xs font-semibold text-slate-700 space-y-1">
            <span>Company</span>
            <input required maxLength={120} value={form.company} onChange={(e) => setForm({ ...form, company: e.target.value })} className={field} />
          </label>
          <label className="block text-xs font-semibold text-slate-700 space-y-1">
            <span>Hiring manager</span>
            <input maxLength={120} value={form.managerName} onChange={(e) => setForm({ ...form, managerName: e.target.value })} placeholder={form.company.trim() ? `Blank uses ${madeUpManager(cleanName(form.company))}` : ''} className={field} />
          </label>
          <label className="block text-xs font-semibold text-slate-700 space-y-1">
            <span>Their job title</span>
            <input maxLength={120} value={form.managerRole} onChange={(e) => setForm({ ...form, managerRole: e.target.value })} placeholder={cast && `Blank keeps ${cast.role}`} className={field} />
          </label>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {form.logo && <img src={form.logo} alt="Logo" referrerPolicy="no-referrer" className="h-10 max-w-[140px] object-contain" />}
          <label className={`${secondary} cursor-pointer focus-within:ring-2 focus-within:ring-indigo-500`}>
            <Upload className="w-4 h-4" />
            {form.logo ? 'Change logo' : 'Add logo'}
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml"
              className="sr-only"
              onChange={(e) => pickLogo(e, (logo) => setForm((f) => ({ ...f, logo })))}
            />
          </label>
          {form.logo && (
            <button type="button" onClick={() => setForm({ ...form, logo: undefined })} className="text-sm font-semibold text-slate-600 hover:text-slate-900">
              Remove logo
            </button>
          )}
          <span className="flex-1" />
          <button type="button" onClick={reset} className={secondary}>
            Cancel
          </button>
          <button type="submit" disabled={busy || !links || !form.company.trim()} className={primary}>
            Save changes
          </button>
        </div>
      </form>
      )}

      <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div>
          <h3 className="font-bold">Make links</h3>
          <p className="text-sm text-slate-600 mt-1 max-w-2xl">
            Type a client in, or paste one or many: cells from Excel, or text like “Smith &amp; Co, Sarah Jones, Head of Data”. For a big list, upload the file (up to {MAX_LIST.toLocaleString('en-GB')} rows) and it downloads again with a link on every row.
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <label className="block text-xs font-semibold text-slate-700 space-y-1 w-full sm:w-64" htmlFor="cl-list-sim">
            <span>Job simulation</span>
            <SimPicker id="cl-list-sim" value={listSim} onChange={setListSim} />
          </label>
          <label className={`${secondary} cursor-pointer focus-within:ring-2 focus-within:ring-indigo-500`}>
            <FileSpreadsheet className="w-4 h-4" />
            {table ? 'Pick another file' : 'Upload Excel or CSV'}
            <input
              type="file"
              accept=".xlsx,.csv"
              className="sr-only"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (file) openList(file);
              }}
            />
          </label>
          <button
            type="button"
            onClick={() =>
              saveCsv('client list.csv', [
                ['Company', 'Hiring manager', 'Job title', 'Job sim', 'Logo'],
                ['Smith & Co', 'Sarah Jones', 'Head of Data', 'Data Analyst', ''],
              ])
            }
            className="h-10 inline-flex items-center gap-2 text-sm font-semibold text-indigo-700 hover:underline"
          >
            <Download className="w-4 h-4" />
            Example list
          </button>
        </div>
        {!table && (
          <div className="space-y-3">
            <div className="overflow-x-auto">
              <div className="min-w-[640px] border border-slate-200 rounded-lg overflow-hidden">
                <div className="grid grid-cols-[1.3fr_1.2fr_1.2fr_1.1fr_72px] bg-slate-50 text-xs font-semibold text-slate-600">
                  {['Company', 'Hiring manager', 'Job title', 'Job simulation', ''].map((h) => (
                    <span key={h} className="px-3 py-2">{h}</span>
                  ))}
                </div>
                {cells.map((c, i) => {
                  const problem = typedBlank(c) ? undefined : checkTyped(c, listSim).problem;
                  const simOf = CASTS[checkTyped(c, listSim).simId];
                  const named = c.sim ? SIMS.find((t) => t.id === checkTyped({ ...c, company: 'x' }, '').simId) : undefined;
                  const input = 'w-full h-10 px-3 text-sm bg-white border-r border-slate-200 focus:outline-none focus:ring-2 focus:ring-inset focus:ring-indigo-500';
                  return (
                    <div key={i} className="border-t border-slate-200">
                      <div className="grid grid-cols-[1.3fr_1.2fr_1.2fr_1.1fr_72px] items-center">
                        <input aria-label={`Company, row ${i + 1}`} value={c.company} placeholder={i === 0 ? 'Type or paste here' : ''} onPaste={(e) => paste(e, i, 0)} onChange={(e) => setCell(i, { company: e.target.value })} className={input} />
                        <input aria-label={`Hiring manager, row ${i + 1}`} value={c.managerName} placeholder={c.company.trim() ? checkTyped({ ...c, managerName: '' }, listSim).details.managerName : ''} onPaste={(e) => paste(e, i, 1)} onChange={(e) => setCell(i, { managerName: e.target.value })} className={input} />
                        <input aria-label={`Job title, row ${i + 1}`} value={c.managerRole} placeholder={simOf?.role} onPaste={(e) => paste(e, i, 2)} onChange={(e) => setCell(i, { managerRole: e.target.value })} className={input} />
                        <select aria-label={`Job simulation, row ${i + 1}`} value={named?.id ?? ''} onChange={(e) => setCell(i, { sim: e.target.value })} className={input}>
                          <option value="">As above</option>
                          {SIMS.map((t) => (
                            <option key={t.id} value={t.id}>
                              {simRole(t)}
                            </option>
                          ))}
                        </select>
                        <div className="flex items-center justify-center gap-0.5">
                          <label title={c.logo ? 'Change logo' : 'Add logo'} className="w-8 h-8 grid place-items-center rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer focus-within:ring-2 focus-within:ring-indigo-500">
                            {c.logo ? <img src={c.logo} alt="Logo added" referrerPolicy="no-referrer" className="max-w-7 max-h-7 object-contain" /> : <ImagePlus className="w-4 h-4" />}
                            <input type="file" aria-label={`Logo, row ${i + 1}`} accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml" className="sr-only" onChange={(e) => pickLogo(e, (logo) => setCell(i, { logo }))} />
                          </label>
                          <button type="button" onClick={() => setCells((rows) => (rows.length > 1 ? rows.filter((_, n) => n !== i) : [EMPTY_ROW]))} aria-label={`Clear row ${i + 1}`} title="Remove row" className="w-8 h-8 grid place-items-center rounded-lg text-slate-400 hover:text-rose-600">
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                      {problem && <p className="px-3 pb-2 text-xs text-rose-700">{problem}</p>}
                    </div>
                  );
                })}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" onClick={() => setCells((rows) => [...rows, EMPTY_ROW])} className={secondary}>
                <Plus className="w-4 h-4" />
                Add row
              </button>
              <button type="button" onClick={makeTyped} disabled={busy || !links || !typed.length || typed.some((r) => r.problem)} className={`${primary} ml-auto`}>
                {busy ? 'Making…' : typed.length > 1 ? `Make ${typed.length} links` : 'Make link'}
              </button>
            </div>
            <p className="text-xs text-slate-500">No hiring manager? A made-up name is used. An empty job title keeps the simulation’s own. Both show in grey.</p>
          </div>
        )}
        {list.problem && <p role="alert" className="text-sm text-rose-700">{list.problem}</p>}
        {list.data && (
          <div className="space-y-3">
            <p className="text-sm text-slate-700">
              <strong>{table!.name}</strong>: {toMake} new {toMake === 1 ? 'link' : 'links'} to make
              {good.length > toMake && `, ${good.length - toMake} already made or repeated`}
              {bad > 0 && `, ${bad} that can’t be made`}.
            </p>
            <div className="max-h-72 overflow-auto border border-slate-200 rounded-lg">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-slate-50 text-left text-xs text-slate-600">
                  <tr>
                    {['Company', 'Hiring manager', 'Job title', 'Job simulation'].map((h) => (
                      <th key={h} className="px-3 py-2 font-semibold">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {/* What needs fixing first */}
                  {[...list.data.rows].sort((a, b) => Number(!!b.problem) - Number(!!a.problem)).slice(0, 100).map((r, i) => (
                    <tr key={i} className="border-t border-slate-100">
                      <td className="px-3 py-2">{r.details.company || '-'}</td>
                      <td className="px-3 py-2">{r.details.managerName || '-'}</td>
                      <td className="px-3 py-2">{r.details.managerRole || <span className="text-slate-500">{CASTS[r.simId]?.role}</span>}</td>
                      <td className="px-3 py-2">{r.problem ? <span className="text-rose-700">{r.problem}</span> : roleOf(r.simId)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {list.data.rows.length > 100 && <p className="text-xs text-slate-500">Showing the first 100 rows.</p>}
            <div className="flex gap-2">
              <button type="button" onClick={makeAll} disabled={busy || !good.length || !links} className={primary}>
                {busy ? 'Making links…' : toMake ? `Make ${toMake} ${toMake === 1 ? 'link' : 'links'}` : 'Download list with links'}
              </button>
              <button type="button" onClick={() => setTable(null)} className={secondary}>
                Cancel
              </button>
            </div>
          </div>
        )}
      </section>

      <section className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="font-bold mr-auto">
            Links made{links ? ` (${links.length})` : ''}
          </h3>
          {chosen.length > 0 && (
            <button type="button" disabled={busy} onClick={() => remove(chosen.map((c) => c.id), chosen.length === 1 ? `${chosen[0].company}’s link` : `${chosen.length} links`)} className={`${secondary} text-rose-700`}>
              <Trash2 className="w-4 h-4" />
              Delete {chosen.length}
            </button>
          )}
          {found.length > 0 && (
            <button
              type="button"
              onClick={() => saveCsv('client links.csv', [['Company', 'Hiring manager', 'Job title', 'Job sim', 'Simulation link', 'Status', 'Times opened', 'Last opened', 'Started', 'Finished'], ...(chosen.length ? chosen : found).map((c) => [c.company, c.managerName, c.managerRole, roleOf(c.simId), clientSimLink(c.id), SEEN_LABELS[seenStatus(c)], c.seen?.opens ?? 0, when(c.seen?.openedAt), when(c.seen?.startedAt), when(c.seen?.finishedAt)])])}
              className={secondary}
            >
              <Download className="w-4 h-4" />
              Download {chosen.length || found.length}
            </button>
          )}
          <select
            aria-label="Filter by status"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value as SeenStatus | 'all');
              setShown(PAGE);
            }}
            className={`${field} sm:w-44`}
          >
            <option value="all">All statuses</option>
            {(Object.keys(SEEN_LABELS) as SeenStatus[]).map((k) => (
              <option key={k} value={k}>
                {SEEN_LABELS[k]} ({(links ?? []).filter((c) => seenStatus(c) === k).length})
              </option>
            ))}
          </select>
          <div className="relative w-full sm:w-56">
            <Search className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
            <input
              type="search"
              aria-label="Search client links"
              placeholder="Search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setShown(PAGE);
              }}
              className={`${field} pl-9`}
            />
          </div>
        </div>
        <p className="text-xs text-slate-500">
          Opens are counted from {new Date(SEEN_SINCE).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}, without your own. Some email systems open links to check them, so Started is the surer sign.
        </p>
        {!links ? (
          <p className="text-sm text-slate-500">Loading…</p>
        ) : !found.length ? (
          <p className="text-sm text-slate-600 bg-white border border-slate-200 rounded-xl p-5">{links.length ? 'No links match.' : 'No client links yet. Make one above.'}</p>
        ) : (
          <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-slate-600 bg-slate-50">
                <tr>
                  <th className="pl-4 py-2 w-8">
                    <input
                      type="checkbox"
                      aria-label="Select all"
                      checked={chosen.length === found.length}
                      onChange={(e) => setPicked(e.target.checked ? new Set(found.map((c) => c.id)) : new Set())}
                    />
                  </th>
                  <th className="px-3 py-2 font-semibold">Client</th>
                  <th className="px-3 py-2 font-semibold">Hiring manager</th>
                  <th className="px-3 py-2 font-semibold">Job simulation</th>
                  <th className="px-3 py-2 font-semibold">Status</th>
                  <th className="px-3 py-2"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {found.slice(0, shown).map((c) => (
                  <tr key={c.id} className="border-t border-slate-100">
                    <td className="pl-4 py-2">
                      <input
                        type="checkbox"
                        aria-label={`Select ${c.company}`}
                        checked={picked.has(c.id)}
                        onChange={() =>
                          setPicked((p) => {
                            const next = new Set(p);
                            if (!next.delete(c.id)) next.add(c.id);
                            return next;
                          })
                        }
                      />
                    </td>
                    <td className="px-3 py-2 font-semibold">{c.company}</td>
                    <td className="px-3 py-2 text-slate-700">
                      {c.managerName || '-'}
                      {c.managerRole && <div className="text-xs text-slate-500">{c.managerRole}</div>}
                    </td>
                    <td className="px-3 py-2 text-slate-700">{roleOf(c.simId)}</td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${SEEN_STYLES[seenStatus(c)]}`}>{SEEN_LABELS[seenStatus(c)]}</span>
                      {c.seen?.openedAt && (
                        <div className="mt-1 text-xs text-slate-500">
                          {c.seen.opens ?? 1} {(c.seen.opens ?? 1) === 1 ? 'open' : 'opens'}, last {when(c.seen.openedAt)}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-2">
                      <div className="flex justify-end gap-1">
                        <button type="button" onClick={() => copy(c.id)} className="h-9 px-3 inline-flex items-center gap-1.5 rounded-lg text-xs font-semibold text-indigo-700 hover:bg-indigo-50 whitespace-nowrap">
                          {copied === c.id ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                          {copied === c.id ? 'Copied' : 'Copy link'}
                        </button>
                        <a href={clientSimLink(c.id)} target="_blank" rel="noreferrer" title="Open" aria-label={`Open ${c.company}’s simulation`} className="w-9 h-9 grid place-items-center rounded-lg text-slate-600 hover:bg-slate-100">
                          <ExternalLink className="w-4 h-4" />
                        </a>
                        <button type="button" onClick={() => edit(c)} title="Edit" aria-label={`Edit ${c.company}`} className="w-9 h-9 grid place-items-center rounded-lg text-slate-600 hover:bg-slate-100">
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button type="button" disabled={busy} onClick={() => remove([c.id], `${c.company}’s link`)} title="Delete" aria-label={`Delete ${c.company}`} className="w-9 h-9 grid place-items-center rounded-lg text-rose-700 hover:bg-rose-50">
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {found.length > shown && (
          <button type="button" onClick={() => setShown((n) => n + PAGE)} className={secondary}>
            Show more
          </button>
        )}
      </section>
    </div>
  );
};
