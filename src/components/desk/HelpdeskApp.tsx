import React, { useMemo, useRef, useState } from 'react';
import { BarChart3, Bell, Home, LayoutList, Lock, MessageSquare, Plus, Settings, Tag, Users, X } from 'lucide-react';
import { HelpdeskConfig, Ticket, TicketStatus, TicketWork, ticketsNow } from '../../lib/deskApps';
import { recordsToGrid } from '../../lib/deskData';
import { Avatar, DataGrid, DeskCtx, Modal, SearchBox, Select, TableActions, accent, btn, input, personName, primary } from './shared';

const STATUSES: TicketStatus[] = ['new', 'open', 'pending', 'on-hold', 'solved', 'closed'];
const PRIORITIES: Ticket['priority'][] = ['low', 'normal', 'high', 'urgent'];
const mailOf = (r: string) => (r.match(/<([^>]+)>/)?.[1] ?? r).trim().toLowerCase();
const STATUS_TINT: Record<TicketStatus, string> = {
  new: 'bg-amber-400 text-amber-950',
  open: 'bg-rose-600 text-white',
  pending: 'bg-sky-600 text-white',
  'on-hold': 'bg-slate-800 text-white',
  solved: 'bg-slate-400 text-white',
  closed: 'bg-slate-300 text-slate-700',
};
const VIEWS = [
  { id: 'mine', label: 'Your unsolved tickets', test: (t: Ticket, me: string) => t.assignee === me && !['solved', 'closed'].includes(t.status) },
  { id: 'unassigned', label: 'Unassigned tickets', test: (t: Ticket) => !t.assignee && !['solved', 'closed'].includes(t.status) },
  { id: 'unsolved', label: 'All unsolved tickets', test: (t: Ticket) => !['solved', 'closed'].includes(t.status) },
  { id: 'new', label: 'New', test: (t: Ticket) => t.status === 'new' },
  { id: 'pending', label: 'Pending', test: (t: Ticket) => t.status === 'pending' },
  { id: 'solved', label: 'Recently solved', test: (t: Ticket) => t.status === 'solved' || t.status === 'closed' },
  { id: 'all', label: 'All tickets', test: () => true },
];

type Area = 'home' | 'views' | 'customers' | 'reporting' | 'macros';
const AREAS: { id: Area; label: string; Icon: typeof Home }[] = [
  { id: 'home', label: 'Home', Icon: Home },
  { id: 'views', label: 'Views', Icon: LayoutList },
  { id: 'customers', label: 'Customers', Icon: Users },
  { id: 'reporting', label: 'Reporting', Icon: BarChart3 },
  { id: 'macros', label: 'Macros and reply times', Icon: Settings },
];

// A Zendesk-style help desk: views down the left, the queue, and a ticket with its conversation, public replies and
// internal notes, macros, and its properties (status, priority, assignee, tags, the company's fields)
export const HelpdeskApp: React.FC<{ ctx: DeskCtx; cfg: HelpdeskConfig }> = ({ ctx, cfg }) => {
  const work = ctx.state.desk?.helpdesk ?? { tickets: {} };
  const tickets = useMemo(() => ticketsNow(cfg, work, ctx.reached), [cfg, work, ctx]);
  const me = ctx.me.name;
  const [view, setView] = useState('unsolved');
  const [q, setQ] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [area, setArea] = useState<Area>('views');
  const [picked, setPicked] = useState<string[]>([]);
  const [who, setWho] = useState<string | null>(null);
  // Replies being written, kept while they look at other tickets
  const drafts = useRef<Record<string, string>>({});
  const openTicket = (id: string) => (setArea('views'), setOpenId(id));
  const shown = tickets.filter((t) => VIEWS.find((v) => v.id === view)!.test(t, me) && (!q || `${t.id} ${t.subject} ${t.requester} ${(t.tags ?? []).join(' ')}`.toLowerCase().includes(q.toLowerCase())));
  const ticket = tickets.find((t) => t.id === openId);
  const change = (id: string, patch: TicketWork) => {
    const cur = work.tickets?.[id] ?? {};
    ctx.setWork('helpdesk', { ...work, tickets: { ...work.tickets, [id]: { ...cur, ...patch } } });
  };
  // One change to every ticket ticked
  const changeAll = (patch: TicketWork) => {
    ctx.setWork('helpdesk', { ...work, tickets: { ...work.tickets, ...Object.fromEntries(picked.map((id) => [id, { ...(work.tickets?.[id] ?? {}), ...patch }])) } });
    ctx.toast(`${picked.length} ticket${picked.length === 1 ? '' : 's'} updated`);
    setPicked([]);
  };
  const waiting = tickets.filter((t) => t.status === 'new');
  const live = (t: Ticket) => !['solved', 'closed'].includes(t.status);
  const customers = [...new Map(tickets.map((t) => [mailOf(t.requester), t.requester])).entries()].map(([email, requester]) => ({ id: email, name: personName(ctx.cfg, requester), email, tickets: tickets.filter((t) => mailOf(t.requester) === email) }));
  const customer = customers.find((c) => c.id === who);

  return (
    <div className="h-full flex text-[13px]" data-ref="helpdesk" style={accent('#1f73b7', '#edf7ff')}>
      {/* The product's icon rail, as help desks have down the far left */}
      <nav className="w-14 shrink-0 bg-[#03363d] flex flex-col items-center py-2 gap-1 text-white/70" aria-label="Help desk">
        <span className="w-9 h-9 mb-2 rounded-lg bg-[#78a300] grid place-items-center text-[#03363d] font-black text-sm">{(cfg.name ?? 'S')[0]}</span>
        {AREAS.map(({ id, label, Icon }) => (
          <button key={id} onClick={() => (setArea(id), setOpenId(null))} title={label} aria-label={label} aria-current={area === id ? 'page' : undefined} className={`w-10 h-10 rounded-md grid place-items-center hover:bg-white/10 ${area === id ? 'bg-white/15 text-white' : ''}`} data-ref={`hd-${id}`}>
            <Icon className="w-5 h-5" />
          </button>
        ))}
        <span className="mt-auto relative">
          <button onClick={() => (setArea('views'), setView('new'), setOpenId(null))} aria-label={`${waiting.length} new tickets`} title={`${waiting.length} new tickets`} className="w-10 h-10 rounded-md grid place-items-center hover:bg-white/10"><Bell className="w-5 h-5" /></button>
          {waiting.length > 0 && <span className="absolute top-1 right-1 min-w-4 h-4 px-1 rounded-full bg-rose-600 text-white text-[9px] font-bold grid place-items-center pointer-events-none">{waiting.length}</span>}
        </span>
      </nav>
      {area === 'home' && (
        <Page title={`Hello, ${me.split(' ')[0]}`}>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              ['Yours, unsolved', 'mine'],
              ['Unassigned', 'unassigned'],
              ['New', 'new'],
              ['Recently solved', 'solved'],
            ].map(([label, id]) => (
              <button key={id} onClick={() => (setArea('views'), setView(id))} className="p-4 rounded-lg border border-slate-200 bg-white hover:border-[#1f73b7] text-left">
                <span className="block text-2xl font-semibold">{tickets.filter((t) => VIEWS.find((v) => v.id === id)!.test(t, me)).length}</span>
                <span className="text-xs text-slate-600">{label}</span>
              </button>
            ))}
          </div>
          <h3 className="font-semibold mt-6 mb-2">Oldest unsolved tickets</h3>
          <TicketList ctx={ctx} list={tickets.filter(live).slice(0, 8)} onOpen={openTicket} />
        </Page>
      )}
      {area === 'customers' && (
        <Page title={customer ? customer.name : 'Customers'} back={customer ? () => setWho(null) : undefined}>
          {customer ? (
            <>
              <p className="text-xs text-slate-600 mb-3 select-text">{customer.email}</p>
              <TicketList ctx={ctx} list={customer.tickets} onOpen={openTicket} />
            </>
          ) : (
            <DataGrid
              rows={customers as unknown as Record<string, unknown>[]}
              onOpen={(r) => setWho(String(r.id))}
              columns={[
                { key: 'name', label: 'Name', render: (r) => <span className="font-medium text-[#1f73b7]">{String(r.name)}</span> },
                { key: 'email', label: 'Email' },
                { key: 'open', label: 'Unsolved', render: (r) => (r.tickets as Ticket[]).filter(live).length },
                { key: 'all', label: 'Tickets', render: (r) => (r.tickets as Ticket[]).length },
              ]}
            />
          )}
        </Page>
      )}
      {area === 'reporting' && (
        <Page title="Reporting">
          <div className="grid lg:grid-cols-2 gap-4">
            <Bars title="Tickets by status" rows={STATUSES.map((s) => [s, tickets.filter((t) => t.status === s).length])} />
            <Bars title="Tickets by priority" rows={[...PRIORITIES].reverse().map((s) => [s, tickets.filter((t) => t.priority === s).length])} />
            <Bars title="Unsolved by assignee" rows={[...new Set(tickets.filter(live).map((t) => t.assignee || 'Unassigned'))].map((a) => [a, tickets.filter((t) => live(t) && (t.assignee || 'Unassigned') === a).length])} />
            <Bars title="Tickets by tag" rows={[...new Set(tickets.flatMap((t) => t.tags ?? []))].map((g) => [g, tickets.filter((t) => t.tags?.includes(g)).length] as [string, number]).sort((a, b) => b[1] - a[1]).slice(0, 8)} />
          </div>
        </Page>
      )}
      {area === 'macros' && (
        <Page title="Macros and reply times">
          {cfg.sla && (
            <div className="mb-5">
              <h3 className="font-semibold mb-1.5">First reply due</h3>
              {[...PRIORITIES].reverse().filter((x) => cfg.sla?.[x]).map((x) => <div key={x} className="flex max-w-xs py-1 border-b border-slate-100 capitalize">{x}<span className="ml-auto normal-case">within {cfg.sla![x]}h</span></div>)}
            </div>
          )}
          <h3 className="font-semibold mb-1.5">Macros</h3>
          {(cfg.macros ?? []).map((m) => (
            <details key={m.name} className="border-b border-slate-200 py-2 max-w-2xl">
              <summary className="cursor-pointer font-medium">{m.name}</summary>
              <p className="mt-1.5 whitespace-pre-wrap text-slate-700 select-text">{m.body}</p>
              {(m.status || m.tags?.length) && <p className="mt-1 text-xs text-slate-600">{[m.status && `Sets ${m.status}`, m.tags?.length && `Adds ${m.tags.join(', ')}`].filter(Boolean).join(' · ')}</p>}
            </details>
          ))}
          {!cfg.macros?.length && <p className="text-slate-600">No macros here.</p>}
        </Page>
      )}
      {area === 'views' && (
      <>
      <aside className="w-56 shrink-0 bg-[#f8f9f9] border-r border-slate-200 flex flex-col">
        <div className="px-3 h-12 flex items-center text-[15px] font-semibold text-[#2f3941] border-b border-slate-200">Views</div>
        <div className="p-2">
          <button onClick={() => setCreating(true)} className={`${primary} w-full justify-center`}>
            <Plus className="w-3.5 h-3.5" />
            New ticket
          </button>
        </div>
        <nav className="flex-1 overflow-y-auto px-1">
                    {VIEWS.map((v) => (
            <button key={v.id} onClick={() => (setView(v.id), setOpenId(null), setPicked([]))} className={`w-full h-8 px-2 rounded flex items-center text-left ${view === v.id ? 'bg-[#e9ebed] font-semibold text-[#2f3941]' : 'text-[#49545c] hover:bg-[#f1f3f4]'}`} data-ref={`view-${v.id}`}>
              <span className="truncate">{v.label}</span>
              <span className="ml-auto text-xs tabular-nums text-[#68737d]">{tickets.filter((t) => v.test(t, me)).length}</span>
            </button>
          ))}
        </nav>
      </aside>
      {ticket ? (
        <TicketView key={ticket.id} drafts={drafts.current} others={tickets.filter((t) => t.id !== ticket.id && mailOf(t.requester) === mailOf(ticket.requester))} onOpen={openTicket} step={{ at: shown.findIndex((t) => t.id === ticket.id), list: shown.map((t) => t.id) }} ctx={ctx} cfg={cfg} ticket={ticket} onBack={() => setOpenId(null)} onChange={(p) => change(ticket.id, p)} />
      ) : (
        <section className="flex-1 min-w-0 flex flex-col">
          <div className="h-12 shrink-0 px-4 flex items-center gap-2 border-b border-slate-200">
            <h2 className="text-[15px] font-semibold text-[#2f3941] truncate">{VIEWS.find((v) => v.id === view)!.label}</h2>
            <span className="text-xs text-slate-400">{shown.length} tickets</span>
            <span className="ml-auto flex items-center gap-1.5">
              <div className="w-52">
                <SearchBox value={q} onChange={setQ} placeholder="Search tickets" />
              </div>
              <TableActions ctx={ctx} name="tickets.csv" grid={() => recordsToGrid(shown.map((t) => ({ id: t.id, subject: t.subject, requester: t.requester, status: t.status, priority: t.priority, assignee: t.assignee ?? '', tags: (t.tags ?? []).join('; '), created: t.created, ...t.fields })))} />
            </span>
          </div>
          {picked.length > 0 && (
            <div className="shrink-0 px-4 py-1.5 flex items-center gap-2 bg-[#edf7ff] border-b border-slate-200 text-xs" data-ref="hd-bulk">
              <span className="font-semibold">{picked.length} selected</span>
              <Select value="" onChange={(v) => v && changeAll({ status: v as TicketStatus })} options={STATUSES.filter((x) => x !== 'new')} empty="Set status…" className={`${input} !w-32`} label="Set status" />
              <Select value="" onChange={(v) => v && changeAll({ priority: v as Ticket['priority'] })} options={PRIORITIES} empty="Set priority…" className={`${input} !w-32`} label="Set priority" />
              <Select value="" onChange={(v) => v && changeAll({ assignee: v })} options={[...new Set([me, ...(cfg.agents ?? [])])]} empty="Assign to…" className={`${input} !w-40`} label="Assign to" />
              <button onClick={() => setPicked([])} className="ml-auto text-[#1f73b7] hover:underline">Clear</button>
            </div>
          )}
          <div className="flex-1 overflow-auto">
            <DataGrid
              rows={shown as unknown as Record<string, unknown>[]}
              onOpen={(r) => setOpenId(String(r.id))}
              empty="No tickets in this view."
              columns={[
                ...(ctx.readOnly ? [] : [{ key: 'pick', label: '', width: 36, render: (r: Record<string, unknown>) => <input type="checkbox" checked={picked.includes(String(r.id))} onClick={(e) => e.stopPropagation()} onChange={(e) => setPicked(e.target.checked ? [...picked, String(r.id)] : picked.filter((x) => x !== r.id))} aria-label={`Select ticket ${String(r.id)}`} /> }]),
                { key: 'status', label: 'Status', width: 90, render: (r) => <StatusPill s={r.status as TicketStatus} /> },
                { key: 'id', label: 'ID', width: 70 },
                { key: 'subject', label: 'Subject', render: (r) => <span className="font-medium text-slate-800">{String(r.subject)}</span> },
                { key: 'requester', label: 'Requester', render: (r) => personName(ctx.cfg, String(r.requester)) },
                { key: 'priority', label: 'Priority', render: (r) => <span className={r.priority === 'urgent' ? 'text-rose-600 font-semibold' : r.priority === 'high' ? 'text-amber-700 font-semibold' : ''}>{String(r.priority)}</span> },
                { key: 'assignee', label: 'Assignee' },
                { key: 'created', label: 'Requested' },
              ]}
            />
          </div>
        </section>
      )}
      </>
      )}
      {creating && (
        <NewTicket
          ctx={ctx}
          onClose={() => setCreating(false)}
          onCreate={(t) => {
            ctx.setWork('helpdesk', { ...work, created: [...(work.created ?? []), t] });
            setCreating(false);
            openTicket(t.id);
          }}
          nextId={String(Math.max(1000, ...tickets.map((t) => Number(t.id.replace(/\D/g, '')) || 0)) + 1)}
        />
      )}
    </div>
  );
};

const Page: React.FC<{ title: string; back?: () => void; children: React.ReactNode }> = ({ title, back, children }) => (
  <section className="flex-1 min-w-0 overflow-y-auto p-6 bg-[#fbfbfb]">
    {back && <button onClick={back} className="text-xs text-[#1f73b7] hover:underline">← Customers</button>}
    <h2 className="text-xl font-semibold text-[#2f3941] mb-4">{title}</h2>
    {children}
  </section>
);
const TicketList: React.FC<{ ctx: DeskCtx; list: Ticket[]; onOpen: (id: string) => void }> = ({ ctx, list, onOpen }) => (
  <ul className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-100">
    {list.map((t) => (
      <li key={t.id}>
        <button onClick={() => onOpen(t.id)} className="w-full px-3 py-2 flex items-center gap-3 text-left hover:bg-slate-50">
          <StatusPill s={t.status} />
          <span className="text-xs text-slate-500">#{t.id}</span>
          <span className="font-medium truncate">{t.subject}</span>
          <span className="ml-auto text-xs text-slate-600 whitespace-nowrap">{personName(ctx.cfg, t.requester)} · {t.created}</span>
        </button>
      </li>
    ))}
    {!list.length && <li className="px-3 py-4 text-slate-600">No tickets.</li>}
  </ul>
);
const Bars: React.FC<{ title: string; rows: (string | number)[][] }> = ({ title, rows }) => {
  const max = Math.max(1, ...rows.map((r) => Number(r[1])));
  return (
    <div className="p-4 bg-white border border-slate-200 rounded-lg">
      <h3 className="font-semibold mb-2">{title}</h3>
      {rows.map(([l, n]) => (
        <div key={l} className="flex items-center gap-2 py-1 text-xs">
          <span className="w-28 truncate capitalize">{l}</span>
          <span className="flex-1"><span className="block h-3 rounded-sm bg-[#1f73b7]" style={{ width: `${(Number(n) / max) * 100}%` }} /></span>
          <span className="w-6 text-right tabular-nums">{n}</span>
        </div>
      ))}
      {!rows.length && <p className="text-xs text-slate-600">Nothing to show.</p>}
    </div>
  );
};

const StatusPill: React.FC<{ s: TicketStatus }> = ({ s }) => <span className={`inline-block px-2 py-px rounded-full text-[10.5px] font-semibold capitalize ${STATUS_TINT[s]}`}>{s}</span>;

const TicketView: React.FC<{ ctx: DeskCtx; cfg: HelpdeskConfig; ticket: ReturnType<typeof ticketsNow>[number]; onBack: () => void; onChange: (p: TicketWork) => void; others: Ticket[]; onOpen: (id: string) => void; step: { at: number; list: string[] }; drafts: Record<string, string> }> = ({ drafts, ctx, cfg, ticket: t, onBack, onChange, others, onOpen, step }) => {
  const [mode, setMode] = useState<'public' | 'internal'>('public');
  const [body, setBody] = useState(drafts[t.id] ?? '');
  drafts[t.id] = body;
  const [status, setStatus] = useState<TicketStatus>(t.status === 'new' ? 'open' : t.status);
  const [tag, setTag] = useState('');
  const agents = cfg.agents?.length ? cfg.agents : [ctx.me.name];
  const submit = () => {
    if (!body.trim()) return ctx.toast('Write a reply or note first.');
    onChange({ added: [...t.added, { body: body.trim(), internal: mode === 'internal', at: Date.now() }], status, assignee: t.assignee || ctx.me.name });
    setBody('');
    ctx.toast(mode === 'internal' ? 'Internal note added' : `Reply sent · ticket set to ${status}`);
  };
  const applyMacro = (name: string) => {
    const m = cfg.macros?.find((x) => x.name === name);
    if (!m) return;
    const first = personName(ctx.cfg, t.requester).split(' ')[0];
    setBody((b) => (b ? `${b}\n\n` : '') + m.body.replace(/\{\{\s*requester\.first_name\s*\}\}/gi, first).replace(/\{\{\s*agent\.name\s*\}\}/gi, ctx.me.name));
    setMode('public');
    if (m.status) setStatus(m.status);
    if (m.tags?.length) onChange({ tags: [...new Set([...(t.tags ?? []), ...m.tags])] });
  };
  const sla = cfg.sla?.[t.priority];
  return (
    <div className="flex-1 min-w-0 flex">
      <aside className="w-60 shrink-0 border-r border-slate-200 p-3 space-y-3 overflow-y-auto bg-white">
        <button onClick={onBack} className="text-xs text-sky-700 hover:underline">
          ← Back to the view
        </button>
        <Prop label="Requester">
          <div className="text-slate-800">{personName(ctx.cfg, t.requester)}</div>
          <div className="text-[11px] text-slate-400 break-all">{t.requester.match(/<([^>]+)>/)?.[1] ?? t.requester}</div>
        </Prop>
        <Prop label="Assignee">
          <Select value={t.assignee ?? ''} onChange={(v) => onChange({ assignee: v })} options={[...new Set([ctx.me.name, ...agents])]} empty="Unassigned" label="Assignee" />
        </Prop>
        <Prop label="Priority">
          <Select value={t.priority} onChange={(v) => onChange({ priority: v as Ticket['priority'] })} options={PRIORITIES} label="Priority" />
          {sla ? <div className="text-[11px] text-slate-500 mt-1">First reply due within {sla}h</div> : null}
        </Prop>
        <Prop label="Tags">
          <div className="flex flex-wrap gap-1 mb-1">
            {(t.tags ?? []).map((g) => (
              <span key={g} className="h-6 pl-1.5 pr-0.5 rounded bg-slate-100 text-[11.5px] flex items-center gap-0.5">
                {g}
                <button onClick={() => onChange({ tags: (t.tags ?? []).filter((x) => x !== g) })} aria-label={`Remove tag ${g}`} className="w-4 h-4 grid place-items-center rounded hover:bg-slate-200">
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const v = tag.trim().toLowerCase().replace(/\s+/g, '_');
              if (v) onChange({ tags: [...new Set([...(t.tags ?? []), v])] });
              setTag('');
            }}
            className="flex gap-1"
          >
            <input value={tag} onChange={(e) => setTag(e.target.value)} placeholder="Add a tag" className={input} />
            <button className={btn} aria-label="Add tag">
              <Tag className="w-3.5 h-3.5" />
            </button>
          </form>
        </Prop>
        {Object.entries(t.fields ?? {}).map(([k, v]) => (
          <Prop key={k} label={k}>
            <input value={v} onChange={(e) => onChange({ fields: { ...(t.fields ?? {}), [k]: e.target.value } })} className={input} />
          </Prop>
        ))}
        {others.length > 0 && (
          <Prop label="Their other tickets">
            {others.map((o) => <button key={o.id} onClick={() => onOpen(o.id)} className="block w-full py-0.5 text-left text-xs text-[#1f73b7] hover:underline truncate">#{o.id} {o.subject}</button>)}
          </Prop>
        )}
      </aside>
      <section className="flex-1 min-w-0 flex flex-col">
        <header className="px-4 py-2.5 border-b border-slate-200">
          <div className="flex items-center gap-2">
            <StatusPill s={t.status} />
            <span className="text-xs text-slate-400">#{t.id}</span>
            {t.channel && <span className="text-xs text-slate-400">via {t.channel}</span>}
          </div>
          <div className="flex items-center gap-1 mt-0.5">
            <h2 className="text-base font-semibold text-slate-900 min-w-0">{t.subject}</h2>
            <span className="ml-auto" />
            {t.assignee !== ctx.me.name && !ctx.readOnly && <button className={btn} onClick={() => (onChange({ assignee: ctx.me.name }), ctx.toast('Assigned to you'))}>Take it</button>}
            {step.at >= 0 && (
              <>
                <button className={btn} disabled={step.at === 0} onClick={() => onOpen(step.list[step.at - 1])} aria-label="Previous ticket" title="Previous ticket">‹</button>
                <button className={btn} disabled={step.at >= step.list.length - 1} onClick={() => onOpen(step.list[step.at + 1])} aria-label="Next ticket" title="Next ticket">›</button>
              </>
            )}
          </div>
        </header>
        <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3 select-text">
          {[...t.thread.map((c) => ({ ...c, at: 0 })), ...t.added.map((a) => ({ from: ctx.me.name, body: a.body, internal: a.internal, time: 'Just now', at: a.at }))].map((c, i) => {
            const who = personName(ctx.cfg, c.from);
            return (
              <div key={i} className={`flex gap-2.5 rounded-lg p-3 ${c.internal ? 'bg-amber-50 border border-amber-200' : ''}`}>
                <Avatar name={who} size={30} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline gap-2">
                    <span className="font-semibold text-slate-900">{who}</span>
                    {c.internal && (
                      <span className="text-[10.5px] font-semibold text-amber-800 flex items-center gap-0.5">
                        <Lock className="w-3 h-3" />
                        Internal note
                      </span>
                    )}
                    <span className="ml-auto text-[11px] text-slate-400">{c.time}</span>
                  </div>
                  <div className="whitespace-pre-wrap leading-relaxed text-slate-800 mt-0.5">{c.body}</div>
                </div>
              </div>
            );
          })}
        </div>
        <div className="border-t border-slate-200 p-3 space-y-2 shrink-0">
          <div className="flex items-center gap-1">
            {(['public', 'internal'] as const).map((m) => (
              <button key={m} onClick={() => setMode(m)} className={`h-7 px-2.5 rounded text-xs font-semibold flex items-center gap-1 ${mode === m ? (m === 'internal' ? 'bg-amber-100 text-amber-900' : 'bg-slate-900 text-white') : 'text-slate-500 hover:bg-slate-100'}`} data-ref={`mode-${m}`}>
                {m === 'public' ? <MessageSquare className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                {m === 'public' ? 'Public reply' : 'Internal note'}
              </button>
            ))}
            {cfg.macros?.length ? (
              <div className="ml-auto w-48">
                <Select value="" onChange={applyMacro} options={cfg.macros.map((m) => m.name)} empty="Apply macro…" label="Apply macro" />
              </div>
            ) : null}
          </div>
          <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={5} placeholder={mode === 'public' ? `Reply to ${personName(ctx.cfg, t.requester)}` : 'Only your team sees this'} className={`w-full px-3 py-2 border rounded-md text-[13px] leading-relaxed focus:outline-none ${mode === 'internal' ? 'bg-amber-50 border-amber-200' : 'border-slate-200 focus:border-sky-500'}`} data-ref="ticket-body" />
          <div className="flex items-center justify-end gap-2">
            <span className="text-xs text-slate-500">Submit as</span>
            <div className="w-32">
              <Select value={status} onChange={(v) => setStatus(v as TicketStatus)} options={STATUSES.filter((s) => s !== 'new')} label="Status on submit" />
            </div>
            <button onClick={submit} className={primary} data-ref="ticket-submit">
              Submit as {status}
            </button>
          </div>
        </div>
      </section>
    </div>
  );
};

const Prop: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <div>
    <div className="text-[11px] font-semibold text-slate-500 mb-1">{label}</div>
    {children}
  </div>
);

const NewTicket: React.FC<{ ctx: DeskCtx; nextId: string; onClose: () => void; onCreate: (t: Ticket) => void }> = ({ ctx, nextId, onClose, onCreate }) => {
  const [f, setF] = useState({ requester: '', subject: '', body: '', priority: 'normal' as Ticket['priority'] });
  const ok = f.requester.trim() && f.subject.trim() && f.body.trim();
  return (
    <Modal
      title="New ticket"
      onClose={onClose}
      footer={
        <>
          <button className={btn} onClick={onClose}>
            Cancel
          </button>
          <button
            className={primary}
            disabled={!ok}
            onClick={() =>
              onCreate({ id: nextId, subject: f.subject.trim(), requester: f.requester.trim(), status: 'open', priority: f.priority, created: 'Just now', channel: 'web', tags: [], assignee: ctx.me.name, thread: [{ from: ctx.me.name, body: f.body.trim(), time: 'Just now', internal: true }] })
            }
          >
            Create
          </button>
        </>
      }
    >
      <label className="block space-y-1">
        <span className="text-xs text-slate-600">Requester (name and email)</span>
        <input list="desk-contacts-hd" value={f.requester} onChange={(e) => setF({ ...f, requester: e.target.value })} className={input} placeholder="Jane Doe <jane@example.com>" />
        <datalist id="desk-contacts-hd">
          {ctx.cfg.contacts.map((c) => (
            <option key={c.email} value={`${c.name} <${c.email}>`} />
          ))}
        </datalist>
      </label>
      <label className="block space-y-1">
        <span className="text-xs text-slate-600">Subject</span>
        <input value={f.subject} onChange={(e) => setF({ ...f, subject: e.target.value })} className={input} />
      </label>
      <label className="block space-y-1">
        <span className="text-xs text-slate-600">Priority</span>
        <Select value={f.priority} onChange={(v) => setF({ ...f, priority: v as Ticket['priority'] })} options={PRIORITIES} />
      </label>
      <label className="block space-y-1">
        <span className="text-xs text-slate-600">Description (internal)</span>
        <textarea value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} rows={4} className="w-full px-2.5 py-1.5 border border-slate-200 rounded-md" />
      </label>
    </Modal>
  );
};
