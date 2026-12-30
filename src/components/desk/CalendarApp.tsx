import React, { useEffect, useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, Mail, MapPin, Menu, Plus, Trash2, Users } from 'lucide-react';
import { CalEvent, CalendarConfig, calendarEvents } from '../../lib/deskApps';
import { DeskCtx, Menu as DropMenu, Modal, SearchBox, accent, btn, input, personName, primary } from './shared';
import { hasApp } from '../../lib/desktop';

const DAY_MS = 86400000;
const toDate = (s: string) => new Date(`${s}T00:00:00Z`);
const iso = (d: Date) => d.toISOString().slice(0, 10);
const mins = (t: string) => {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + (m || 0);
};
const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const dayName = (d: Date) => d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
// The month beside the week, as calendars show it, with the days on show picked out; a day clicked goes to it
const MiniMonth: React.FC<{ at: string; today: string; shown: string[]; busy: (d: string) => boolean; onPick: (d: string) => void }> = ({ at, today, shown, busy, onPick }) => {
  const [off, setOff] = useState(0);
  useEffect(() => setOff(0), [at]);
  const from = toDate(at);
  const first = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth() + off, 1));
  const nav = 'w-6 h-6 grid place-items-center rounded-full hover:bg-[#f1f3f4]';
  return (
    <div className="text-[11px]">
      <div className="px-1 mb-1 flex items-center text-[13px] font-medium">
        {first.toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' })}
        <button onClick={() => setOff(off - 1)} aria-label="Previous month" className={`${nav} ml-auto`}><ChevronLeft className="w-4 h-4" /></button>
        <button onClick={() => setOff(off + 1)} aria-label="Next month" className={nav}><ChevronRight className="w-4 h-4" /></button>
      </div>
      <div className="grid grid-cols-7 text-center gap-y-0.5">
        {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => (
          <span key={i} className="text-[#70757a]">{d}</span>
        ))}
        {monthCells(first).map((d) => {
          const s = iso(d);
          return (
            <button key={s} onClick={() => onPick(s)} aria-label={dayName(d)} className={`relative mx-auto w-6 h-6 grid place-items-center rounded-full ${s === today ? 'bg-[#1a73e8] text-white' : shown.includes(s) ? 'bg-[#e8f0fe] text-[#1967d2]' : d.getUTCMonth() !== first.getUTCMonth() ? 'text-[#80868b] hover:bg-[#f1f3f4]' : 'hover:bg-[#f1f3f4]'}`}>
              {d.getUTCDate()}
              {busy(s) && <span className={`absolute bottom-0.5 w-1 h-1 rounded-full ${s === today ? 'bg-white' : 'bg-[#1a73e8]'}`} />}
            </button>
          );
        })}
      </div>
    </div>
  );
};
const monthCells = (first: Date) => {
  const lead = (first.getUTCDay() + 6) % 7;
  return Array.from({ length: 42 }, (_, i) => new Date(first.getTime() + (i - lead) * DAY_MS));
};
const mondayOf = (d: string) => iso(new Date(toDate(d).getTime() - ((toDate(d).getUTCDay() + 6) % 7) * DAY_MS));
const plus = (d: string, n: number) => iso(new Date(toDate(d).getTime() + n * DAY_MS));
// Meetings at the same time sit side by side: each one's lane, and how many lanes its run of clashes needs
const lanes = (list: CalEvent[]) => {
  const out = new Map<string, { lane: number; of: number }>();
  let run: CalEvent[] = [];
  let until = 0;
  const flush = () => {
    const ends: number[] = [];
    const put = run.map((e) => {
      let l = ends.findIndex((x) => x <= mins(e.start));
      if (l < 0) l = ends.length;
      ends[l] = mins(e.end);
      return [e.id, l] as const;
    });
    put.forEach(([id, lane]) => out.set(id, { lane, of: ends.length }));
    run = [];
  };
  for (const e of [...list].sort((a, b) => mins(a.start) - mins(b.start))) {
    if (run.length && mins(e.start) >= until) flush();
    until = run.length ? Math.max(until, mins(e.end)) : mins(e.end);
    run.push(e);
  }
  flush();
  return out;
};
const overlaps = (a: CalEvent, b: { date: string; start: string; end: string }) => a.date === b.date && mins(a.start) < mins(b.end) && mins(b.start) < mins(a.end);

// Outlook/Google-style calendar: the working week, the candidate's meetings and invitations (accept, tentative,
// decline), and new meetings with a scheduling view of each invitee's busy times, warning of clashes
export const CalendarApp: React.FC<{ ctx: DeskCtx; cfg: CalendarConfig }> = ({ ctx, cfg }) => {
  const work = ctx.state.desk?.calendar ?? {};
  const me = ctx.me.email.toLowerCase();
  const all = calendarEvents(cfg, work);
  const mine = all.filter((e) => !e.owner || e.owner.toLowerCase() === me || (e.attendees ?? []).some((a) => a.toLowerCase() === me));
  const today = cfg.today ?? cfg.weekOf;
  // The day being looked at; the week or month on show is the one it's in
  const [at, setAt] = useState(cfg.today && mondayOf(cfg.today) === mondayOf(cfg.weekOf) ? cfg.today : cfg.weekOf);
  const [view, setView] = useState<'day' | 'week' | 'month'>('week');
  const [side, setSide] = useState(true);
  const [hidden, setHidden] = useState<string[]>([]);
  const [find, setFind] = useState('');
  const [drag, setDrag] = useState<{ id: string; dy: number } | null>(null);
  const [draft, setDraft] = useState<CalEvent | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [h0, h1] = cfg.hours ?? [8, 18];
  const start = mondayOf(at);
  const days = view === 'day' ? [toDate(at)] : Array.from({ length: 5 }, (_, i) => toDate(plus(start, i)));
  const HOUR = 48;
  const made = (id: string) => (work.events ?? []).some((e) => e.id === id);
  const open = all.find((e) => e.id === openId);
  const save = (patch: Partial<typeof work>) => ctx.setWork('calendar', { ...work, ...patch });
  const blank = (date: string, from = '10:00'): CalEvent => ({ id: '', title: '', date, start: from, end: hhmm(mins(from) + 30), attendees: [] });
  // Someone picked in People: a new meeting with them
  useEffect(() => {
    if (ctx.at?.app === 'calendar' && ctx.at.value) setDraft({ ...blank(today), attendees: [ctx.at.value] });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ctx.at?.n]);
  const kindOf = (e: CalEvent) => (made(e.id) ? 'mine' : 'invites');
  const seen = mine.filter((e) => !hidden.includes(kindOf(e)));
  const on = (date: string) => seen.filter((e) => e.date === date).sort((a, b) => mins(a.start) - mins(b.start));
  const step = (n: number) => {
    if (view !== 'month') return setAt(plus(at, n * (view === 'day' ? 1 : 7)));
    const d = toDate(at);
    setAt(iso(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, 1))));
  };
  const monthStart = new Date(Date.UTC(toDate(at).getUTCFullYear(), toDate(at).getUTCMonth(), 1));
  const tint = (e: CalEvent) => {
    const r = work.responses?.[e.id];
    return r === 'no' ? 'bg-white border border-[#dadce0] text-[#70757a] line-through' : r === 'maybe' ? 'bg-white text-[#3c4043] border border-dashed border-[#7986cb]' : made(e.id) ? 'bg-[#0b7bbd] text-white' : 'bg-[#5c6bc0] text-white';
  };
  const found = find.trim() ? mine.filter((e) => `${e.title} ${e.location ?? ''} ${e.notes ?? ''} ${(e.attendees ?? []).map((a) => personName(ctx.cfg, a)).join(' ')}`.toLowerCase().includes(find.trim().toLowerCase())).sort((a, b) => `${a.date}${a.start}`.localeCompare(`${b.date}${b.start}`)) : [];
  const cols = `56px repeat(${days.length}, 1fr)`;
  const round = 'w-8 h-8 grid place-items-center rounded-full hover:bg-[#f1f3f4]';

  return (
    <div className="h-full flex flex-col text-[13px] text-[#3c4043]" data-ref="calendar" style={accent('#1a73e8', '#e8f0fe')}>
      <div className="h-14 shrink-0 flex items-center gap-2 px-3 border-b border-[#dadce0]">
        <button onClick={() => setSide(!side)} aria-expanded={side} aria-label="Side panel" title="Side panel" className="w-9 h-9 grid place-items-center rounded-full hover:bg-[#f1f3f4]"><Menu className="w-5 h-5 text-[#5f6368]" /></button>
        <span className="w-8 h-8 rounded bg-[#1a73e8] grid place-items-center text-white text-[11px] font-bold">{toDate(today).getUTCDate()}</span>
        <span className="text-[20px] text-[#3c4043] mr-4">Calendar</span>
        <button className="h-9 px-4 rounded-full border border-[#dadce0] hover:bg-[#f1f3f4] text-[14px] font-medium" onClick={() => setAt(today)}>
          Today
        </button>
        <button onClick={() => step(-1)} aria-label={`Previous ${view}`} title={`Previous ${view}`} className={round}>
          <ChevronLeft className="w-5 h-5" />
        </button>
        <button onClick={() => step(1)} aria-label={`Next ${view}`} title={`Next ${view}`} className={round}>
          <ChevronRight className="w-5 h-5" />
        </button>
        <span className="text-[20px] text-[#3c4043] truncate">{view === 'day' ? toDate(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }) : toDate(view === 'week' ? start : at).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' })}</span>
        <div className="relative ml-auto w-52 shrink-0">
          <SearchBox value={find} onChange={setFind} placeholder="Search meetings" />
          {find.trim() && (
            <div className="absolute right-0 top-9 z-30 w-80 max-h-80 overflow-y-auto py-1 bg-white border border-[#dadce0] rounded-lg shadow-lg">
              {found.map((e) => (
                <button key={e.id} onClick={() => (setAt(e.date), setOpenId(e.id), setFind(''))} className="w-full px-3 py-1.5 text-left hover:bg-[#f1f3f4]"><span className="block font-medium truncate">{e.title}</span><span className="block text-[11.5px] text-[#5f6368]">{dayName(toDate(e.date))}, {e.start}</span></button>
              ))}
              {!found.length && <p className="px-3 py-2 text-[#5f6368]">No meetings found.</p>}
            </div>
          )}
        </div>
        <DropMenu label="View" right className="h-9 px-4 rounded-full border border-[#dadce0] hover:bg-[#f1f3f4] text-[14px] inline-flex items-center gap-1.5" items={(['day', 'week', 'month'] as const).map((v) => ({ label: v[0].toUpperCase() + v.slice(1), ticked: view === v, onPick: () => setView(v) }))}>
          {view[0].toUpperCase() + view.slice(1)}
          <ChevronDown className="w-3.5 h-3.5" />
        </DropMenu>
      </div>
      <div className="flex-1 min-h-0 flex">
      {side && (
      <aside className="w-56 shrink-0 p-3 space-y-5 hidden md:block overflow-y-auto">
        {!ctx.readOnly && (
        <button
          className="h-14 pl-4 pr-6 rounded-2xl bg-white shadow-[0_1px_3px_rgba(60,64,67,.3),0_4px_8px_3px_rgba(60,64,67,.15)] hover:bg-[#f6fafe] inline-flex items-center gap-3 text-[14px] font-medium"
          onClick={() => setDraft(blank(at < today ? today : at))}
          data-ref="cal-new"
        >
          <Plus className="w-6 h-6 text-[#1a73e8]" />
          Create
        </button>
        )}
        <MiniMonth at={at} today={today} shown={view === 'month' ? [at] : days.map(iso)} busy={(d) => on(d).length > 0} onPick={(d) => (setAt(d), (view === 'month' || [0, 6].includes(toDate(d).getUTCDay())) && setView('day'))} />
        <div className="text-[12px]">
          <div className="font-medium mb-1.5">My calendars</div>
          {[
            ['mine', ctx.me.name, '#0b7bbd'],
            ['invites', 'Invitations', '#5c6bc0'],
          ].map(([id, label, c]) => (
            <label key={id} className="h-7 flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={!hidden.includes(id)} onChange={(e) => setHidden(e.target.checked ? hidden.filter((x) => x !== id) : [...hidden, id])} style={{ accentColor: c }} className="w-4 h-4" />
              {label}
            </label>
          ))}
        </div>
      </aside>
      )}
      {view === 'month' ? (
        <div className="flex-1 min-w-0 flex flex-col border-l border-slate-200">
          <div className="grid grid-cols-7 text-center text-[11px] font-medium uppercase text-[#70757a] py-1.5">{['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => <span key={d}>{d}</span>)}</div>
          <div className="flex-1 min-h-0 grid grid-cols-7 grid-rows-6 border-t border-slate-200">
            {monthCells(monthStart).map((d) => {
              const date = iso(d);
              const list = on(date);
              return (
                <div key={date} onDoubleClick={() => !ctx.readOnly && setDraft(blank(date))} className={`min-w-0 overflow-hidden border-b border-r border-slate-200 p-1 ${d.getUTCMonth() !== monthStart.getUTCMonth() ? 'bg-[#fafafa] text-[#70757a]' : ''}`}>
                  <button onClick={() => (setAt(date), setView('day'))} aria-label={dayName(d)} className={`mx-auto w-6 h-6 grid place-items-center rounded-full text-[12px] ${date === today ? 'bg-[#1a73e8] text-white' : 'hover:bg-[#f1f3f4]'}`}>{d.getUTCDate()}</button>
                  {list.slice(0, 2).map((e) => (
                    <button key={e.id} onClick={() => setOpenId(e.id)} className={`mt-0.5 w-full px-1.5 rounded text-[11px] text-left truncate ${tint(e)}`}>{e.start} {e.title}</button>
                  ))}
                  {list.length > 2 && <button onClick={() => (setAt(date), setView('day'))} className="mt-0.5 px-1.5 text-[11px] hover:underline">{list.length - 2} more</button>}
                </div>
              );
            })}
          </div>
        </div>
      ) : (
      <div className="flex-1 overflow-y-auto">
        <div className="grid sticky top-0 z-10 bg-white border-b border-slate-200" style={{ gridTemplateColumns: cols }}>
          <span />
          {days.map((d) => (
            <button key={iso(d)} onClick={() => (setAt(iso(d)), setView('day'))} className={`py-2 text-center ${iso(d) === today ? 'text-[#1a73e8]' : 'text-[#70757a]'}`}>
              <span className="block text-[11px] font-medium uppercase">{d.toLocaleDateString('en-GB', { weekday: 'short', timeZone: 'UTC' })}</span>
              <span className={`mx-auto mt-0.5 w-11 h-11 rounded-full grid place-items-center text-[24px] ${iso(d) === today ? 'bg-[#1a73e8] text-white' : 'text-[#3c4043] hover:bg-[#f1f3f4]'}`}>{d.getUTCDate()}</span>
            </button>
          ))}
        </div>
        <div className="grid relative" style={{ gridTemplateColumns: cols }}>
          <div className="relative">
            {Array.from({ length: h1 - h0 }, (_, i) => (
              <div key={i} style={{ top: i * HOUR + 2 }} className="absolute right-2 text-[10.5px] text-slate-500">
                {hhmm((h0 + i) * 60)}
              </div>
            ))}
          </div>
          {days.map((d) => {
            const date = iso(d);
            const list = on(date);
            const lane = lanes(list);
            const minuteAt = (e: { clientY: number; currentTarget: EventTarget & HTMLElement }, less = 0) => h0 * 60 + Math.max(0, Math.round((e.clientY - less - e.currentTarget.getBoundingClientRect().top) / (HOUR / 4))) * 15;
            return (
              <div
                key={date}
                className="relative border-l border-slate-200"
                style={{ height: HOUR * (h1 - h0) }}
                onDoubleClick={(e) => !ctx.readOnly && setDraft(blank(date, hhmm(Math.floor(minuteAt(e) / 30) * 30)))}
                onDragOver={(e) => drag && e.preventDefault()}
                onDrop={(e) => {
                  // Their own meeting dragged to another time or day
                  const ev = work.events?.find((x) => x.id === drag?.id);
                  if (!ev) return;
                  const from = Math.min(minuteAt(e, drag!.dy), h1 * 60 - (mins(ev.end) - mins(ev.start)));
                  save({ events: work.events!.map((x) => (x.id === ev.id ? { ...x, date, start: hhmm(from), end: hhmm(from + mins(ev.end) - mins(ev.start)) } : x)) });
                  ctx.toast(`Moved to ${dayName(d)}, ${hhmm(from)}`);
                  setDrag(null);
                }}
                title={ctx.readOnly ? undefined : 'Double-click to add a meeting'}
              >
                {Array.from({ length: h1 - h0 }, (_, i) => (
                  <div key={i} style={{ top: i * HOUR, height: HOUR }} className="absolute inset-x-0 border-t border-slate-100" />
                ))}
                {list.map((e) => {
                  const top = ((mins(e.start) - h0 * 60) / 60) * HOUR;
                  const h = Math.max(((mins(e.end) - mins(e.start)) / 60) * HOUR, 18);
                  const { lane: l, of } = lane.get(e.id)!;
                  return (
                    <button
                      key={e.id}
                      onClick={() => setOpenId(e.id)}
                      onDoubleClick={(x) => x.stopPropagation()}
                      draggable={made(e.id) && !ctx.readOnly}
                      onDragStart={(x) => setDrag({ id: e.id, dy: x.clientY - x.currentTarget.getBoundingClientRect().top })}
                      onDragEnd={() => setDrag(null)}
                      title={made(e.id) ? `${e.title} (drag to move)` : e.title}
                      style={{ top, height: h, left: `calc(${(l / of) * 100}% + 2px)`, width: `calc(${100 / of}% - ${of > 1 ? 4 : 10}px)` }}
                      className={`absolute rounded-md px-2 py-0.5 text-left text-[12px] overflow-hidden ${tint(e)}`}
                    >
                      <span className="block font-medium truncate">{e.title}</span>
                      <span className="block truncate opacity-90">
                        {e.start}–{e.end}
                        {e.location ? ` · ${e.location}` : ''}
                      </span>
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
      )}
      </div>
      {open && (
        <Modal
          title={open.title}
          onClose={() => setOpenId(null)}
          footer={
            made(open.id) ? (
              <>
                <button className={btn} onClick={() => (save({ events: (work.events ?? []).filter((e) => e.id !== open.id) }), setOpenId(null), ctx.toast('Meeting cancelled'))}>
                  <Trash2 className="w-3.5 h-3.5" />
                  Cancel meeting
                </button>
                <button className={primary} onClick={() => (setDraft(open), setOpenId(null))}>
                  Edit
                </button>
              </>
            ) : (
              <>
                {(['yes', 'maybe', 'no'] as const).map((r) => (
                  <button key={r} className={work.responses?.[open.id] === r ? primary : btn} onClick={() => (save({ responses: { ...(work.responses ?? {}), [open.id]: r } }), ctx.toast(r === 'yes' ? 'Accepted' : r === 'no' ? 'Declined' : 'Tentative'))}>
                    {r === 'yes' ? 'Accept' : r === 'no' ? 'Decline' : 'Tentative'}
                  </button>
                ))}
              </>
            )
          }
        >
          <p className="text-slate-700">
            {dayName(toDate(open.date))}, {open.start}–{open.end}
          </p>
          {open.location && (
            <p className="flex items-center gap-1.5 text-slate-600">
              <MapPin className="w-3.5 h-3.5" />
              {open.location}
            </p>
          )}
          {open.attendees?.length ? (
            <p className="flex items-start gap-1.5 text-slate-600">
              <Users className="w-3.5 h-3.5 mt-0.5" />
              {open.attendees.map((a) => personName(ctx.cfg, a)).join(', ')}
            </p>
          ) : null}
          {open.attendees?.length && !ctx.readOnly && hasApp(ctx.cfg, 'mail') ? (
            <button className={btn} onClick={() => ctx.openApp('mail', open.attendees!.filter((a) => a.toLowerCase() !== me).join(', '))}>
              <Mail className="w-3.5 h-3.5" />
              Email guests
            </button>
          ) : null}
          {open.notes && <p className="whitespace-pre-wrap text-slate-800 border-t border-slate-100 pt-2">{open.notes}</p>}
        </Modal>
      )}
      {draft && (
        <EventEditor
          ctx={ctx}
          all={all}
          draft={draft}
          onClose={() => setDraft(null)}
          onSave={(e) => {
            const id = e.id || `ev-${Date.now().toString(36)}`;
            const ev = { ...e, id };
            save({ events: [...(work.events ?? []).filter((x) => x.id !== id), ev] });
            setDraft(null);
            ctx.toast(e.attendees?.length ? `Invitation sent to ${e.attendees.map((a) => personName(ctx.cfg, a)).join(', ')}` : 'Saved to your calendar');
            setAt(ev.date);
          }}
        />
      )}
    </div>
  );
};

const EventEditor: React.FC<{ ctx: DeskCtx; all: CalEvent[]; draft: CalEvent; onClose: () => void; onSave: (e: CalEvent) => void }> = ({ ctx, all, draft, onClose, onSave }) => {
  const [e, setE] = useState(draft);
  const [who, setWho] = useState('');
  const people = [ctx.me.email, ...(e.attendees ?? [])];
  // Everyone's busy times that day: their own events and meetings they're in
  const busy = (email: string) => all.filter((x) => x.id !== e.id && x.date === e.date && ((x.owner ?? ctx.me.email).toLowerCase() === email.toLowerCase() || (x.attendees ?? []).some((a) => a.toLowerCase() === email.toLowerCase())));
  const clashes = people.filter((p) => busy(p).some((x) => overlaps(x, e)));
  const bad = !e.title.trim() || mins(e.end) <= mins(e.start);
  const add = () => {
    const email = (who.match(/<([^>]+)>/)?.[1] ?? who).trim();
    if (email && /@/.test(email) && !(e.attendees ?? []).includes(email)) setE({ ...e, attendees: [...(e.attendees ?? []), email] });
    setWho('');
  };
  const H0 = 8 * 60;
  const H1 = 18 * 60;
  // The next times everyone is free, on this day and the working days after it
  const [free, setFree] = useState<{ date: string; start: string; end: string }[] | null>(null);
  const suggest = () => {
    const [h0, h1] = ctx.cfg.work?.calendar?.hours ?? [9, 17];
    const long = Math.max(mins(e.end) - mins(e.start), 15);
    const out: { date: string; start: string; end: string }[] = [];
    for (let d = 0; d < 14 && out.length < 5; d++) {
      const date = plus(e.date, d);
      if ([0, 6].includes(toDate(date).getUTCDay())) continue;
      for (let m = h0 * 60; m + long <= h1 * 60 && out.length < 5; m += 30) {
        const slot = { date, start: hhmm(m), end: hhmm(m + long) };
        if (!people.some((p) => all.some((x) => x.id !== e.id && x.date === date && ((x.owner ?? ctx.me.email).toLowerCase() === p.toLowerCase() || (x.attendees ?? []).some((a) => a.toLowerCase() === p.toLowerCase())) && overlaps(x, { ...e, ...slot })))) out.push(slot);
      }
    }
    setFree(out);
  };
  return (
    <Modal
      title={draft.id ? 'Edit meeting' : 'New meeting'}
      onClose={onClose}
      wide
      footer={
        <>
          <button className={btn} onClick={onClose}>
            Discard
          </button>
          <button className={primary} disabled={bad} onClick={() => onSave({ ...e, title: e.title.trim() })} data-ref="cal-send">
            {e.attendees?.length ? 'Send' : 'Save'}
          </button>
        </>
      }
    >
      <input value={e.title} onChange={(x) => setE({ ...e, title: x.target.value })} placeholder="Add a title" className={`${input} !h-9 !text-[15px]`} data-ref="cal-title" autoFocus />
      <div className="flex flex-wrap gap-2">
        <input type="date" value={e.date} onChange={(x) => setE({ ...e, date: x.target.value })} className={`${input} !w-40`} aria-label="Date" />
        <input type="time" step={900} value={e.start} onChange={(x) => setE({ ...e, start: x.target.value, ...(x.target.value && mins(e.end) > mins(e.start) && { end: hhmm(Math.min(mins(x.target.value) + mins(e.end) - mins(e.start), 1439)) }) })} className={`${input} !w-28`} aria-label="Start" />
        <span className="self-center">to</span>
        <input type="time" step={900} value={e.end} onChange={(x) => setE({ ...e, end: x.target.value })} className={`${input} !w-28`} aria-label="End" />
      </div>
      <div>
        <div className="flex gap-1">
          <input
            list="cal-contacts"
            value={who}
            onChange={(x) => setWho(x.target.value)}
            onKeyDown={(x) => x.key === 'Enter' && (x.preventDefault(), add())}
            placeholder="Invite attendees"
            className={input}
            data-ref="cal-attendee"
          />
          <button className={btn} onClick={add}>
            Add
          </button>
          <datalist id="cal-contacts">
            {ctx.cfg.contacts.map((c) => (
              <option key={c.email} value={c.email}>
                {c.name} · {c.role}
              </option>
            ))}
          </datalist>
        </div>
      </div>
      {/* The scheduling view: each person's busy times that day, and the meeting over them */}
      <div className="border border-slate-200 rounded-md overflow-hidden">
        {people.map((p) => (
          <div key={p} className="flex items-center border-b border-slate-100 last:border-0">
            <span className="w-40 shrink-0 px-2 py-1.5 text-xs truncate flex items-center gap-1">
              {p !== ctx.me.email && (
                <button onClick={() => setE({ ...e, attendees: (e.attendees ?? []).filter((a) => a !== p) })} aria-label={`Remove ${p}`} className="text-slate-400 hover:text-rose-600">
                  ×
                </button>
              )}
              {p === ctx.me.email ? 'You' : personName(ctx.cfg, p)}
            </span>
            <span className="relative flex-1 h-6 bg-slate-50">
              {busy(p).map((x) => (
                <span key={x.id} title={`${x.title} ${x.start}–${x.end}`} className="absolute inset-y-1 bg-slate-400/70 rounded-sm" style={{ left: `${((mins(x.start) - H0) / (H1 - H0)) * 100}%`, width: `${((mins(x.end) - mins(x.start)) / (H1 - H0)) * 100}%` }} />
              ))}
              <span className="absolute inset-y-0 border-x-2 border-sky-600 bg-sky-500/15" style={{ left: `${((mins(e.start) - H0) / (H1 - H0)) * 100}%`, width: `${(Math.max(mins(e.end) - mins(e.start), 0) / (H1 - H0)) * 100}%` }} />
            </span>
          </div>
        ))}
        <div className="flex text-[10px] text-slate-400 pl-40">
          {Array.from({ length: 10 }, (_, i) => (
            <span key={i} className="flex-1">
              {8 + i}:00
            </span>
          ))}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <button className={btn} onClick={suggest} data-ref="cal-suggest">Find a time</button>
        {free?.map((f) => (
          <button key={f.date + f.start} onClick={() => setE({ ...e, ...f })} className="h-8 px-2.5 rounded-full border border-[#1a73e8] text-[#1a73e8] hover:bg-[#e8f0fe] text-xs">{dayName(toDate(f.date))}, {f.start}</button>
        ))}
        {free && !free.length && <span className="text-xs text-[#5f6368]">No time suits everyone in the next two weeks.</span>}
      </div>
      {clashes.length > 0 && <p className="text-xs text-amber-700">Clashes with {clashes.map((p) => (p === ctx.me.email ? 'your calendar' : personName(ctx.cfg, p))).join(', ')}.</p>}
      <input value={e.location ?? ''} onChange={(x) => setE({ ...e, location: x.target.value })} placeholder="Location or call link" className={input} />
      <textarea value={e.notes ?? ''} onChange={(x) => setE({ ...e, notes: x.target.value })} rows={4} placeholder="Agenda" className="w-full px-2.5 py-1.5 border border-slate-200 rounded-md" />
    </Modal>
  );
};
