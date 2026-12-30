import React, { useMemo, useState } from 'react';
import { ChevronDown, FileUp, Filter, LayoutGrid, Mail, Plus, Search, Trash2, X } from 'lucide-react';
import { hasApp } from '../../lib/desktop';
import { CrmConfig, CrmField, CrmObject, crmRecords } from '../../lib/deskApps';
import { fileGrid, gridToRecords, recordsToGrid } from '../../lib/deskData';
import { Avatar, Confirm, DataGrid, DeskCtx, FilePicker, Menu, Modal, SearchBox, TableActions, accent, btn as plainBtn, input, primary } from './shared';

// Buttons as CRMs draw them: white with the brand colour's text and a thin border
const btn = `${plainBtn} !border-[#c9c9c9] !text-[#0176d3] !rounded`;
const OBJECT_TINTS = ['bg-[#5867e8]', 'bg-[#ff5d2d]', 'bg-[#3ba755]', 'bg-[#06a59a]', 'bg-[#e3066a]', 'bg-[#9050e9]'];

type Op = 'is' | 'is not' | 'contains' | 'more than' | 'less than' | 'is empty';
const OPS: Op[] = ['is', 'is not', 'contains', 'more than', 'less than', 'is empty'];
const passes = (f: { key: string; op: Op; value: string }, v: string) => {
  const [a, b] = [v.trim().toLowerCase(), f.value.trim().toLowerCase()];
  if (!f.key || (f.op !== 'is empty' && !b)) return true;
  const n = (x: string) => Number(x.replace(/[£$€,%]/g, ''));
  if (f.op === 'is empty') return !a;
  if (f.op === 'is') return a === b;
  if (f.op === 'is not') return a !== b;
  if (f.op === 'contains') return a.includes(b);
  // Dates and numbers both compare; an empty value is neither more nor less
  const d = Number.isFinite(n(a)) && Number.isFinite(n(b)) ? n(a) - n(b) : a.localeCompare(b);
  return !!a && (f.op === 'more than' ? d > 0 : d < 0);
};
// The field a pipeline runs along: a deal's stage, else a status
const stageField = (o: CrmObject) => o.fields.find((f) => f.type === 'select' && /stage|status/i.test(f.key + f.label) && f.options?.length);

// The field that names a record: "name", else the first text field
const nameField = (o: CrmObject) => o.fields.find((f) => /^(name|title|subject|full_?name)$/i.test(f.key))?.key ?? o.fields[0]?.key ?? 'id';

// A Salesforce/HubSpot-style CRM: an object per tab (Contacts, Companies, Deals…), a list of its records, and a record
// page to edit it and log notes. Records import from a CSV (matched by column name) and leave as a CSV or a copied table
export const CrmApp: React.FC<{ ctx: DeskCtx; cfg: CrmConfig }> = ({ ctx, cfg }) => {
  const work = ctx.state.desk?.crm ?? {};
  const [objId, setObjId] = useState(cfg.objects[0]?.id ?? '');
  const obj = cfg.objects.find((o) => o.id === objId) ?? cfg.objects[0];
  const records = useMemo(() => (obj ? crmRecords(cfg, work, obj.id) : []), [cfg, work, obj]);
  const [q, setQ] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const [creating, setCreating] = useState(false);
  const [find, setFind] = useState('');
  const [finding, setFinding] = useState(false);
  // What's been opened, newest first, as "<object>:<id>"
  const [recent, setRecent] = useState<string[]>([]);
  const [list, setList] = useState<'all' | 'recent'>('all');
  const [filters, setFilters] = useState<{ key: string; op: Op; value: string }[]>([]);
  const [filtering, setFiltering] = useState(false);
  const [board, setBoard] = useState(false);
  const [dragging, setDragging] = useState<string | null>(null);
  if (!obj) return <div className="p-6 text-xs text-slate-500">No records.</div>;
  const nf = nameField(obj);
  const label = (r: Record<string, string> | undefined, o: CrmObject) => (r ? r[nameField(o)] || r.id : '');
  const linkName = (f: CrmField, v: string) => {
    const o = f.object && cfg.objects.find((x) => x.id === f.object);
    return o ? label(crmRecords(cfg, work, o.id).find((r) => r.id === v), o) || v : v;
  };
  const open = (o: string, id: string) => {
    if (o !== obj.id) toObject(o);
    setOpenId(id);
    setRecent((r) => [`${o}:${id}`, ...r.filter((x) => x !== `${o}:${id}`)].slice(0, 20));
  };
  const toObject = (id: string) => (setObjId(id), setOpenId(null), setQ(''), setFilters([]), setList('all'), setBoard(false), setFiltering(false));
  const shown = records.filter((r) => (list === 'all' || recent.includes(`${obj.id}:${r.id}`)) && filters.every((f) => passes(f, f.key && obj.fields.find((x) => x.key === f.key)?.type === 'link' ? linkName(obj.fields.find((x) => x.key === f.key)!, r[f.key] ?? '') : r[f.key] ?? ''))).filter((r) => !q || Object.values(r).join(' ').toLowerCase().includes(q.toLowerCase()));
  const save = (next: Record<string, string>[]) => ctx.setWork('crm', { ...work, records: { ...(work.records ?? {}), [obj.id]: next } });
  const record = records.find((r) => r.id === openId);
  const newId = () => `${obj.id.slice(0, 3)}-${Date.now().toString(36)}`;

  const stage = stageField(obj);
  const hits = find.trim() ? cfg.objects.flatMap((o) => crmRecords(cfg, work, o.id).filter((r) => Object.values(r).join(' ').toLowerCase().includes(find.trim().toLowerCase())).map((r) => ({ o, r }))).slice(0, 25) : [];

  const importFile = (content: string, name: string) => {
    const g = fileGrid({ name: name.match(/\.(csv|tsv)$/i) ? name : `${name}.csv`, content });
    if (!g || g.length < 2) return ctx.toast('That file has no rows to import.');
    // Columns match fields by key or label, ignoring case and spaces
    const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
    const map = g[0].map((h) => obj.fields.find((f) => norm(f.key) === norm(h) || norm(f.label) === norm(h))?.key ?? (norm(h) === 'id' ? 'id' : null));
    if (!map.some(Boolean)) return ctx.toast(`None of the file's columns match ${obj.label} fields (${obj.fields.map((f) => f.label).join(', ')}).`);
    const rows = gridToRecords(g).map((r) => Object.fromEntries(Object.entries(r).flatMap(([h, v]) => (map[g[0].findIndex((x) => x.trim() === h)] ? [[map[g[0].findIndex((x) => x.trim() === h)]!, v]] : []))));
    // A row whose id (or email) matches a record updates it; the rest are added
    const next = [...records];
    let added = 0;
    let updated = 0;
    for (const r of rows) {
      const at = next.findIndex((x) => (r.id && x.id === r.id) || (r.email && x.email && x.email.toLowerCase() === r.email.toLowerCase()));
      if (at >= 0) (next[at] = { ...next[at], ...r }), updated++;
      else next.push({ ...r, id: r.id || `${obj.id.slice(0, 3)}-${(Date.now() + added).toString(36)}` }), added++;
    }
    save(next);
    setImporting(false);
    ctx.toast(`Imported ${name}: ${added} added, ${updated} updated. Unmatched columns skipped: ${g[0].filter((_, i) => !map[i]).join(', ') || 'none'}.`);
  };

  return (
    <div className="h-full flex flex-col text-[13px] bg-[#f3f3f3] text-[#181818]" data-ref="crm" style={accent('#0176d3', '#eef4ff')}>
      {/* The global header: search across records */}
      <div className="h-11 shrink-0 flex items-center px-3 bg-white border-b border-[#e5e5e5]">
        <span className="w-8 h-8 rounded-full bg-[#0176d3] text-white grid place-items-center font-bold text-xs">{(cfg.name ?? 'C')[0]}</span>
        <div className="relative mx-auto w-full max-w-md">
          <label className="h-8 rounded border border-[#c9c9c9] focus-within:border-[#0176d3] flex items-center gap-2 px-2.5 text-[#747474]">
            <Search className="w-3.5 h-3.5" />
            <input value={find} onChange={(e) => setFind(e.target.value)} onFocus={() => setFinding(true)} onBlur={() => setTimeout(() => setFinding(false), 150)} placeholder="Search everything" aria-label="Search everything" className="flex-1 min-w-0 outline-none text-[#181818]" data-ref="crm-search" />
            {find && <button onClick={() => setFind('')} aria-label="Clear search"><X className="w-3.5 h-3.5" /></button>}
          </label>
          {finding && find.trim() && (
            <div className="absolute z-30 inset-x-0 top-9 max-h-80 overflow-y-auto py-1 bg-white border border-[#c9c9c9] rounded shadow-lg">
              {hits.map(({ o, r }) => (
                <button key={o.id + r.id} onMouseDown={() => open(o.id, r.id)} className="w-full px-3 py-1.5 text-left hover:bg-[#f3f3f3]"><span className="block truncate">{label(r, o)}</span><span className="block text-[11px] text-[#747474]">{o.label.replace(/s$/, '')}</span></button>
              ))}
              {!hits.length && <p className="px-3 py-1.5 text-[#747474]">Nothing found.</p>}
            </div>
          )}
        </div>
        <Avatar name={ctx.me.name} size={28} />
      </div>
      {/* The app's navigation: one tab per object */}
      <header className="h-10 shrink-0 flex items-center gap-0.5 px-3 bg-white border-b-[3px] border-[#0176d3]/10 shadow-sm">
        <Menu label="All tabs" className="w-7 h-7 mr-1 grid place-items-center rounded hover:bg-[#f3f3f3]" items={cfg.objects.map((o) => ({ label: o.label, ticked: o.id === obj.id, onPick: () => toObject(o.id) }))}><LayoutGrid className="w-4 h-4 text-[#747474]" /></Menu>
        <span className="text-[15px] font-semibold mr-4">{cfg.name ?? 'Sales'}</span>
        {cfg.objects.map((o) => (
          <span key={o.id} className={`h-10 pl-3 pr-1 text-[13px] inline-flex items-center gap-0.5 border-b-[3px] -mb-[3px] ${o.id === obj.id ? 'border-[#0176d3] bg-[#eef4ff]/60 font-semibold' : 'border-transparent text-[#444] hover:bg-[#f3f3f3]'}`}>
            <button onClick={() => toObject(o.id)} className="h-full">{o.label}</button>
            <Menu
              label={`${o.label} options`}
              className="w-5 h-5 grid place-items-center rounded hover:bg-black/10"
              items={[
                !ctx.readOnly && { label: `New ${o.label.replace(/s$/, '').toLowerCase()}`, onPick: () => (toObject(o.id), setCreating(true)) },
                ...recent.filter((x) => x.startsWith(`${o.id}:`)).slice(0, 5).map((x, i) => ({ label: label(crmRecords(cfg, work, o.id).find((r) => r.id === x.slice(o.id.length + 1)), o) || x, line: i === 0, onPick: () => open(o.id, x.slice(o.id.length + 1)) })),
              ]}
            >
              <ChevronDown className="w-3 h-3 opacity-60" />
            </Menu>
          </span>
        ))}
      </header>
      <div className="flex-1 min-h-0 flex gap-3 p-3">
        <section className="flex-1 min-w-0 flex flex-col bg-white rounded border border-[#e5e5e5] shadow-sm overflow-hidden">
          <div className="h-14 shrink-0 px-3 flex items-center gap-2.5 border-b border-[#e5e5e5] bg-[#f3f3f3]/50">
            <span className={`w-8 h-8 rounded ${OBJECT_TINTS[cfg.objects.indexOf(obj) % OBJECT_TINTS.length]} text-white grid place-items-center text-xs font-bold`}>{obj.label[0]}</span>
            <div>
              <div className="text-[11px] text-[#444]">{obj.label}</div>
              <Menu label="List" className="text-[16px] font-bold leading-tight inline-flex items-center gap-1 whitespace-nowrap" items={[{ label: `All ${obj.label}`, ticked: list === 'all', onPick: () => setList('all') }, { label: 'Recently viewed', ticked: list === 'recent', onPick: () => setList('recent') }]}>
                {list === 'all' ? `All ${obj.label}` : 'Recently viewed'}
                <ChevronDown className="w-3.5 h-3.5" />
              </Menu>
            </div>
            <span className="text-xs text-[#747474] self-end mb-1.5">{shown.length} items</span>
            <span className="ml-auto flex items-center gap-1.5">
              <div className="w-48">
                <SearchBox value={q} onChange={setQ} placeholder={`Search ${obj.label.toLowerCase()}`} />
              </div>
              {stage && <button className={btn} aria-pressed={board} onClick={() => setBoard(!board)}>{board ? 'Table' : 'Kanban'}</button>}
              <button className={btn} aria-expanded={filtering} onClick={() => (setFiltering(!filtering), !filters.length && setFilters([{ key: '', op: 'is', value: '' }]))}>
                <Filter className="w-3.5 h-3.5" />
                Filter{filters.filter((f) => f.key && (f.value || f.op === 'is empty')).length ? ` (${filters.filter((f) => f.key && (f.value || f.op === 'is empty')).length})` : ''}
              </button>
              <button className={btn} onClick={() => setImporting(true)}>
                <FileUp className="w-3.5 h-3.5" />
                Import
              </button>
              <TableActions ctx={ctx} name={`${obj.label}.csv`} grid={() => recordsToGrid(shown, ['id', ...obj.fields.map((f) => f.key)])} />
              <button className={primary} onClick={() => setCreating(true)} data-ref="crm-new">
                <Plus className="w-3.5 h-3.5" />
                New
              </button>
            </span>
          </div>
          {filtering && (
            <div className="shrink-0 px-3 py-2 border-b border-[#e5e5e5] space-y-1.5" data-ref="crm-filters">
              {filters.map((f, i) => {
                const set = (p: Partial<typeof f>) => setFilters(filters.map((x, j) => (j === i ? { ...x, ...p } : x)));
                const field = obj.fields.find((x) => x.key === f.key);
                return (
                  <div key={i} className="flex items-center gap-1.5">
                    <span className="w-10 text-xs text-[#747474]">{i ? 'and' : 'Where'}</span>
                    <select value={f.key} onChange={(e) => set({ key: e.target.value, value: '' })} className={`${input} !w-40`} aria-label="Filter field"><option value="">Pick a field</option>{obj.fields.map((x) => <option key={x.key} value={x.key}>{x.label}</option>)}</select>
                    <select value={f.op} onChange={(e) => set({ op: e.target.value as Op })} className={`${input} !w-28`} aria-label="Filter rule">{OPS.map((o) => <option key={o}>{o}</option>)}</select>
                    {f.op !== 'is empty' && (field?.type === 'select' && ['is', 'is not'].includes(f.op) ? <select value={f.value} onChange={(e) => set({ value: e.target.value })} className={`${input} !w-44`} aria-label="Filter value"><option value="" />{(field.options ?? []).map((o) => <option key={o}>{o}</option>)}</select> : <input value={f.value} onChange={(e) => set({ value: e.target.value })} type={field?.type === 'date' ? 'date' : 'text'} className={`${input} !w-44`} aria-label="Filter value" />)}
                    <button onClick={() => setFilters(filters.filter((_, j) => j !== i))} aria-label="Remove filter" className="w-7 h-7 grid place-items-center rounded hover:bg-[#f3f3f3]"><X className="w-3.5 h-3.5" /></button>
                  </div>
                );
              })}
              <button onClick={() => setFilters([...filters, { key: '', op: 'is', value: '' }])} className="text-xs text-[#0176d3] hover:underline">+ Add filter</button>
            </div>
          )}
          {board && stage ? (
            <div className="flex-1 overflow-auto p-3 flex gap-2.5" data-ref="crm-kanban">
              {[...stage.options!, ...(shown.some((r) => !stage.options!.includes(r[stage.key])) ? [''] : [])].map((s) => {
                const col = shown.filter((r) => (s ? r[stage.key] === s : !stage.options!.includes(r[stage.key])));
                const amount = obj.fields.find((f) => f.type === 'money');
                return (
                  <div key={s} onDragOver={(e) => e.preventDefault()} onDrop={() => dragging && (save(records.map((r) => (r.id === dragging ? { ...r, [stage.key]: s } : r))), setDragging(null))} className="w-60 shrink-0 bg-[#f3f3f3] rounded p-2 space-y-2">
                    <div className="px-1 font-semibold">{s || `No ${stage.label.toLowerCase()}`} ({col.length})<span className="block text-xs font-normal text-[#747474]">{amount ? money(String(col.reduce((a, r) => a + (Number(String(r[amount.key] ?? '').replace(/[£$€,]/g, '')) || 0), 0))) : ''}</span></div>
                    {col.map((r) => (
                      <button key={r.id} draggable={!ctx.readOnly} onDragStart={() => setDragging(r.id)} onClick={() => open(obj.id, r.id)} className="w-full p-2.5 text-left bg-white rounded border border-[#e5e5e5] hover:border-[#0176d3]">
                        <span className="block text-[#0176d3]">{label(r, obj)}</span>
                        {amount && r[amount.key] && <span className="block text-xs text-[#444]">{money(r[amount.key])}</span>}
                      </button>
                    ))}
                  </div>
                );
              })}
            </div>
          ) : (
          <div className="flex-1 overflow-auto">
            <DataGrid
              rows={shown}
              onOpen={(r) => open(obj.id, r.id)}
              selected={(r) => r.id === openId}
              columns={obj.fields
                .filter((f) => f.type !== 'textarea')
                .slice(0, 7)
                .map((f) => ({
                  key: f.key,
                  label: f.label,
                  num: f.type === 'number' || f.type === 'money',
                  render: (r: Record<string, string>) =>
                    f.key === nf ? <span className="text-[#0176d3] hover:underline">{r[f.key] || '(no name)'}</span> : f.type === 'link' ? linkName(f, r[f.key] ?? '') : f.type === 'money' && r[f.key] ? money(r[f.key]) : r[f.key] ?? '',
                }))}
            />
          </div>
          )}
        </section>
        {record && (
          <RecordPanel
            ctx={ctx}
            cfg={cfg}
            obj={obj}
            record={record}
            onClose={() => setOpenId(null)}
            onOpen={open}
            onChange={(r) => save(records.map((x) => (x.id === r.id ? r : x)))}
            onDelete={() => (save(records.filter((x) => x.id !== record.id)), setOpenId(null), ctx.toast(`${label(record, obj)} deleted`))}
          />
        )}
      </div>
      {importing && <FilePicker ctx={ctx} kinds={['csv']} title={`Import ${obj.label.toLowerCase()} from a CSV`} pasteTable onClose={() => setImporting(false)} onPick={(f) => importFile(f.content, f.name)} />}
      {creating && (
        <RecordForm
          obj={obj}
          cfg={cfg}
          ctx={ctx}
          onClose={() => setCreating(false)}
          onSave={(r) => {
            const rec = { ...r, id: newId() };
            save([...records, rec]);
            setCreating(false);
            setOpenId(rec.id);
            ctx.toast(`${obj.label.replace(/s$/, '')} created`);
          }}
        />
      )}
    </div>
  );
};

const money = (v: string) => {
  const n = Number(String(v).replace(/[£$€,]/g, ''));
  return Number.isFinite(n) ? `£${n.toLocaleString('en-GB', { maximumFractionDigits: 2 })}` : v;
};

const FieldInput: React.FC<{ f: CrmField; value: string; onChange: (v: string) => void; cfg: CrmConfig; ctx: DeskCtx }> = ({ f, value, onChange, cfg, ctx }) => {
  if (f.type === 'select')
    return (
      <select value={value} onChange={(e) => onChange(e.target.value)} className={input} aria-label={f.label}>
        <option value="">—</option>
        {(f.options ?? []).map((o) => (
          <option key={o}>{o}</option>
        ))}
      </select>
    );
  if (f.type === 'link') {
    const o = cfg.objects.find((x) => x.id === f.object);
    const recs = o ? crmRecords(cfg, ctx.state.desk?.crm, o.id) : [];
    return (
      <select value={value} onChange={(e) => onChange(e.target.value)} className={input} aria-label={f.label}>
        <option value="">—</option>
        {recs.map((r) => (
          <option key={r.id} value={r.id}>
            {(o && r[nameField(o)]) || r.id}
          </option>
        ))}
      </select>
    );
  }
  if (f.type === 'textarea') return <textarea value={value} onChange={(e) => onChange(e.target.value)} rows={3} className="w-full px-2.5 py-1.5 border border-slate-200 rounded-md text-[13px]" aria-label={f.label} />;
  return <input type={f.type === 'date' ? 'date' : f.type === 'email' ? 'email' : f.type === 'number' ? 'number' : 'text'} value={value} onChange={(e) => onChange(e.target.value)} className={input} aria-label={f.label} />;
};

const RecordPanel: React.FC<{ ctx: DeskCtx; cfg: CrmConfig; obj: CrmObject; record: Record<string, string>; onClose: () => void; onChange: (r: Record<string, string>) => void; onDelete: () => void; onOpen: (o: string, id: string) => void }> = ({
  ctx,
  cfg,
  obj,
  record,
  onClose,
  onChange,
  onDelete,
  onOpen,
}) => {
  const work = ctx.state.desk?.crm ?? {};
  const [note, setNote] = useState('');
  const [kind, setKind] = useState('Note');
  const [asking, setAsking] = useState(false);
  const email = obj.fields.map((f) => (f.type === 'email' || f.key === 'email' ? record[f.key] : '')).find(Boolean);
  const stage = stageField(obj);
  const notes = (work.notes ?? []).filter((n) => n.object === obj.id && n.id === record.id);
  // Records elsewhere that point at this one (a company's contacts and deals)
  const related = cfg.objects.flatMap((o) =>
    o.fields
      .filter((f) => f.type === 'link' && f.object === obj.id)
      .map((f) => ({ o, rows: crmRecords(cfg, work, o.id).filter((r) => r[f.key] === record.id) }))
      .filter((x) => x.rows.length)
  );
  return (
    <aside className="w-96 shrink-0 flex flex-col bg-white rounded border border-[#e5e5e5] shadow-sm overflow-hidden" aria-label="Record">
      <div className="px-4 py-3 bg-white border-b border-[#e5e5e5] flex items-start gap-2">
        <div className="min-w-0">
          <div className="text-[11px] uppercase tracking-wider text-slate-400">{obj.label.replace(/s$/, '')}</div>
          <h3 className="text-base font-semibold text-slate-900 truncate">{record[nameField(obj)] || record.id}</h3>
        </div>
        <button onClick={() => setAsking(true)} aria-label="Delete record" title="Delete" className="ml-auto w-7 h-7 grid place-items-center rounded hover:bg-rose-50 text-slate-400 hover:text-rose-600">
          <Trash2 className="w-4 h-4" />
        </button>
        <button onClick={onClose} aria-label="Close record" className="w-7 h-7 grid place-items-center rounded hover:bg-slate-100">
          <X className="w-4 h-4" />
        </button>
      </div>
      <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-[#f3f3f3]/40">
        {asking && <Confirm title="Delete this record?" text={`${record[nameField(obj)] || record.id} will be deleted.`} yes="Delete" onYes={onDelete} onClose={() => setAsking(false)} />}
        {stage && (
          // The path: each stage, with the ones behind it filled; a click moves it there
          <div className="flex gap-0.5" role="group" aria-label={stage.label}>
            {stage.options!.map((s, i) => {
              const now = stage.options!.indexOf(record[stage.key]);
              return <button key={s} onClick={() => onChange({ ...record, [stage.key]: s })} title={`Move to ${s}`} aria-pressed={i === now} className={`flex-1 min-w-0 h-7 px-1 text-[10.5px] truncate first:rounded-l-full last:rounded-r-full ${i === now ? 'bg-[#032d60] text-white font-semibold' : i < now ? 'bg-[#2e844a] text-white' : 'bg-[#e5e5e5] text-[#444] hover:bg-[#d8d8d8]'}`}>{s}</button>;
            })}
          </div>
        )}
        {email && hasApp(ctx.cfg, 'mail') && !ctx.readOnly && (
          <button className={btn} onClick={() => ctx.openApp('mail', email)}><Mail className="w-3.5 h-3.5" />Email</button>
        )}
        <div className="bg-white border border-[#e5e5e5] rounded p-3 space-y-2.5">
          {obj.fields.map((f) => (
            <label key={f.key} className="block">
              <span className="text-[11px] font-semibold text-slate-500">{f.label}</span>
              <FieldInput f={f} cfg={cfg} ctx={ctx} value={record[f.key] ?? ''} onChange={(v) => onChange({ ...record, [f.key]: v })} />
            </label>
          ))}
        </div>
        {related.map(({ o, rows }) => (
          <div key={o.id} className="bg-white border border-slate-200 rounded-lg p-3">
            <div className="text-xs font-semibold text-slate-700 mb-1">
              {o.label} ({rows.length})
            </div>
            {rows.map((r) => (
              <button key={r.id} onClick={() => onOpen(o.id, r.id)} className="block text-xs text-[#0176d3] hover:underline py-0.5">
                {r[nameField(o)] || r.id}
              </button>
            ))}
          </div>
        ))}
        <div className="bg-white border border-slate-200 rounded-lg p-3 space-y-2">
          <div className="flex items-center gap-1 text-xs">
            <span className="font-semibold text-slate-700 mr-auto">Activity</span>
            {['Note', 'Call', 'Meeting', 'Task'].map((k) => (
              <button key={k} onClick={() => setKind(k)} aria-pressed={kind === k} className={`h-6 px-2 rounded ${kind === k ? 'bg-[#eef4ff] text-[#0176d3] font-semibold' : 'hover:bg-slate-100'}`}>{k}</button>
            ))}
          </div>
          <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} placeholder={kind === 'Task' ? 'What needs doing, and by when' : `What happened`} className="w-full px-2.5 py-1.5 border border-slate-200 rounded-md text-[13px]" data-ref="crm-note" />
          <button
            className={btn}
            disabled={!note.trim()}
            onClick={() => {
              ctx.setWork('crm', { ...work, notes: [...(work.notes ?? []), { object: obj.id, id: record.id, text: note.trim(), at: Date.now(), kind }] });
              setNote('');
            }}
          >
            Log {kind.toLowerCase()}
          </button>
          {[...notes].reverse().map((n, i) => (
            <div key={i} className="border-t border-slate-100 pt-2 text-xs">
              <div className="text-slate-500">{n.kind ?? 'Note'} · {ctx.me.name} · just now</div>
              <div className="whitespace-pre-wrap text-slate-800">{n.text}</div>
            </div>
          ))}
        </div>
      </div>
    </aside>
  );
};

const RecordForm: React.FC<{ ctx: DeskCtx; cfg: CrmConfig; obj: CrmObject; onClose: () => void; onSave: (r: Record<string, string>) => void }> = ({ ctx, cfg, obj, onClose, onSave }) => {
  const [r, setR] = useState<Record<string, string>>({});
  return (
    <Modal
      title={`New ${obj.label.replace(/s$/, '').toLowerCase()}`}
      onClose={onClose}
      wide
      footer={
        <>
          <button className={btn} onClick={onClose}>
            Cancel
          </button>
          <button className={primary} disabled={!r[nameField(obj)]?.trim()} onClick={() => onSave(r)}>
            Save
          </button>
        </>
      }
    >
      <div className="grid sm:grid-cols-2 gap-3">
        {obj.fields.map((f) => (
          <label key={f.key} className={`block ${f.type === 'textarea' ? 'sm:col-span-2' : ''}`}>
            <span className="text-[11px] font-semibold text-slate-500">{f.label}</span>
            <FieldInput f={f} cfg={cfg} ctx={ctx} value={r[f.key] ?? ''} onChange={(v) => setR({ ...r, [f.key]: v })} />
          </label>
        ))}
      </div>
    </Modal>
  );
};
