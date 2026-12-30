import React, { useMemo, useState } from 'react';
import { CalendarPlus, FileText, Mail, MessageSquare, Search, X } from 'lucide-react';
import { DeskEmail, hasApp } from '../../lib/desktop';
import { parseAddress } from '../../lib/emailTasks';
import { Avatar, DeskCtx } from './shared';

/**
 * The company's staff directory on a simulation desktop: everyone the candidate can contact, their role, what to ask
 * them for, and what they've sent today. Each opens to a profile with ways to reach them: an email (colleagues write
 * back within seconds when it earns a reply), a chat or a meeting.
 */
export const PeopleApp: React.FC<{ ctx: DeskCtx; inbox: DeskEmail[] }> = ({ ctx, inbox }) => {
  const { cfg } = ctx;
  const [q, setQ] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);
  const [only, setOnly] = useState<'all' | 'recent'>('all');
  const [az, setAz] = useState(true);
  const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
  const people = cfg.contacts.filter((c) => !same(c.email, cfg.user.email));
  const mailFrom = (email: string) => inbox.filter((m) => same(parseAddress(m.from).email, email));
  const sentTo = (email: string) => ctx.state.sent.filter((m) => [...m.to, ...(m.cc ?? [])].some((a) => same(parseAddress(a).email || a, email)));
  const filesFrom = (email: string) => [...new Set(mailFrom(email).flatMap((m) => (m.attachments ?? []).map((a) => a.name)))];
  const shown = useMemo(
    () =>
      people
        .filter((c) => (only === 'all' || mailFrom(c.email).length + sentTo(c.email).length > 0) && (!q.trim() || `${c.name} ${c.role} ${c.helpsWith ?? ''} ${c.email}`.toLowerCase().includes(q.trim().toLowerCase())))
        .sort((a, b) => (az ? 1 : -1) * a.name.localeCompare(b.name)),
    [people, only, q, az]
  );
  const open = people.find((c) => c.email === openId);
  const meetings = open ? [...(cfg.work?.calendar?.events ?? []), ...(ctx.state.desk?.calendar?.events ?? [])].filter((e) => (e.attendees ?? []).some((a) => same(a, open.email)) || (!!e.owner && same(e.owner, open.email))) : [];
  const ways = [
    { app: 'mail', label: 'Email', Icon: Mail },
    { app: 'chat', label: 'Chat', Icon: MessageSquare },
    { app: 'calendar', label: 'Meet', Icon: CalendarPlus },
  ].filter((w) => hasApp(cfg, w.app));
  const small = 'h-7 px-2.5 rounded border border-[#d1d1d1] bg-white inline-flex items-center gap-1.5 text-xs font-semibold text-[#242424] hover:bg-[#f5f5f5]';
  return (
    <div className="h-full flex flex-col text-sm bg-[#f5f5f5] text-[#242424]" data-ref="people">
      <div className="px-5 pt-3 bg-white border-b border-[#e0e0e0]">
        <div className="flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <div className="text-[18px] font-semibold">People</div>
            <div className="text-xs text-[#616161]">{cfg.company} · {people.length} people. Email anyone: they usually reply within seconds.</div>
          </div>
          <label className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search people or teams" className="pl-8 pr-3 h-8 w-64 rounded bg-[#f5f5f5] border-b-2 border-transparent text-xs focus:outline-none focus:border-[#5b5fc7]" />
          </label>
        </div>
        <div className="mt-2 flex gap-4 text-xs">
          {(['all', 'recent'] as const).map((k) => (
            <button key={k} onClick={() => setOnly(k)} aria-pressed={only === k} className={`pb-2 border-b-2 ${only === k ? 'border-[#5b5fc7] font-semibold' : 'border-transparent text-[#616161] hover:text-[#242424]'}`}>{k === 'all' ? 'Everyone' : 'In touch today'}</button>
          ))}
          <button onClick={() => setAz(!az)} className="ml-auto pb-2 text-[#616161] hover:text-[#242424]">Name {az ? 'A–Z' : 'Z–A'}</button>
        </div>
      </div>
      <div className="flex-1 min-h-0 flex">
        <ul className={`flex-1 min-w-0 overflow-y-auto p-4 grid gap-3 content-start ${open ? 'sm:grid-cols-2' : 'sm:grid-cols-2 lg:grid-cols-3'}`}>
          {shown.map((c) => (
            <li key={c.email} className={`bg-white rounded-lg shadow-[0_1px_2px_rgba(0,0,0,.14),0_0_2px_rgba(0,0,0,.12)] hover:shadow-md ${openId === c.email ? 'ring-2 ring-[#5b5fc7]' : ''}`}>
              <button onClick={() => setOpenId(openId === c.email ? null : c.email)} aria-expanded={openId === c.email} className="w-full p-4 pb-2 flex gap-3 text-left" data-ref={`people-${c.email}`}>
                <span className="relative shrink-0 h-fit">
                  <Avatar name={c.name} size={44} />
                  <span className="absolute -right-0.5 -bottom-0.5 w-3.5 h-3.5 rounded-full bg-[#6bb700] border-2 border-white" title="Available" />
                </span>
                <span className="min-w-0 flex-1 space-y-1">
                  <span className="block font-semibold truncate">{c.name}</span>
                  <span className="block text-xs text-slate-600">{c.role}</span>
                  {c.helpsWith && <span className="block text-[11px] text-slate-700">Ask about: {c.helpsWith}</span>}
                </span>
              </button>
              <div className="pl-[72px] pr-4 pb-4 flex flex-wrap gap-1.5">
                {ways.map(({ app, label, Icon }) => (
                  <button key={app} onClick={() => ctx.openApp(app, c.email)} aria-label={`${label} ${c.name}`} className={small} data-ref={`people-${app === 'mail' ? 'email' : app}-${c.email}`}>
                    <Icon className="w-3.5 h-3.5" />
                    {label}
                  </button>
                ))}
              </div>
            </li>
          ))}
          {!shown.length && <li className="text-xs text-slate-500 p-4">{only === 'recent' && !q ? 'No one yet.' : 'No one matches.'}</li>}
        </ul>
        {open && (
          <aside className="w-80 shrink-0 bg-white border-l border-[#e0e0e0] overflow-y-auto p-5 space-y-4 select-text" aria-label={`${open.name}'s profile`}>
            <div className="flex items-start gap-3">
              <Avatar name={open.name} size={64} />
              <div className="min-w-0 flex-1">
                <div className="text-[17px] font-semibold">{open.name}</div>
                <div className="text-xs text-[#616161]">{open.role}</div>
                <div className="text-xs text-[#4f7a00] mt-1">Available</div>
              </div>
              <button onClick={() => setOpenId(null)} aria-label="Close profile" className="w-7 h-7 grid place-items-center rounded hover:bg-slate-100"><X className="w-4 h-4" /></button>
            </div>
            <dl className="text-xs space-y-2">
              <div>
                <dt className="text-[#616161]">Email</dt>
                <dd><button onClick={() => ctx.openApp('mail', open.email)} className="text-[#5b5fc7] hover:underline break-all">{parseAddress(open.email).email || open.email}</button></dd>
              </div>
              {open.helpsWith && <div><dt className="text-[#616161]">Ask about</dt><dd>{open.helpsWith}</dd></div>}
            </dl>
            <Section title="Meetings">
              {meetings.map((e) => (
                <button key={e.id} onClick={() => ctx.openApp('calendar')} className="block w-full text-left text-xs py-1 hover:underline">{e.owner && same(e.owner, open.email) ? 'Busy' : e.title}<span className="text-[#616161]"> · {e.date} {e.start}</span></button>
              ))}
            </Section>
            <Section title="Emails today">
              {mailFrom(open.email).map((m) => <div key={m.id} className="text-xs py-1">{m.subject}<span className="text-[#616161]"> · from {open.name.split(' ')[0]}</span></div>)}
              {sentTo(open.email).map((m, i) => <div key={i} className="text-xs py-1">{m.subject || '(no subject)'}<span className="text-[#616161]"> · from you</span></div>)}
            </Section>
            <Section title="Files they sent">
              {filesFrom(open.email).map((f) => (
                <button key={f} onClick={() => ctx.openFile(f)} className="w-full py-1 flex items-center gap-1.5 text-xs hover:underline"><FileText className="w-3.5 h-3.5" />{f}</button>
              ))}
            </Section>
          </aside>
        )}
      </div>
    </div>
  );
};

const Section: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) =>
  React.Children.toArray(children).length ? (
    <div className="border-t border-[#e0e0e0] pt-3">
      <div className="text-xs font-semibold mb-1">{title}</div>
      {children}
    </div>
  ) : null;
