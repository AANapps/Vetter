import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AtSign, Bold, ChevronDown, ChevronRight, Code, FileText, Hash, Italic, Link2, List, MessageSquare, Paperclip, Pencil, Plus, Search, Send, Smile, SmilePlus, Strikethrough, Trash2, X } from 'lucide-react';
import { ChatConfig, ChatPost, chatChannels, chatRepliesFor } from '../../lib/deskApps';
import { gridFromClipboard, gridToText } from '../../lib/deskData';
import { Avatar, DeskCtx, Menu, personName } from './shared';

const REPLY_DELAY_MS = 2500;
const EMOJI = ['👍', '👎', '🙂', '😀', '😂', '😅', '😉', '😍', '🤔', '😬', '😢', '😮', '🙏', '👏', '🙌', '💪', '👀', '👋', '🎉', '🔥', '❤️', '✅', '❌', '⚠️', '❓', '❗', '💡', '📎', '📅', '📈', '📉', '⏰', '🚀', '☕', '💯'];
const STATUSES = [
  { id: 'Active', dot: 'bg-emerald-400' },
  { id: 'Away', dot: 'border-2 border-white/60' },
  { id: 'Do not disturb', dot: 'bg-rose-500' },
];

// Slack/Teams: channels and direct messages, threads, reactions, mentions and search. Colleagues answer by the day's
// rules, and files shared in chat land in Files
export const ChatApp: React.FC<{ ctx: DeskCtx; cfg: ChatConfig }> = ({ ctx, cfg }) => {
  const work = ctx.state.desk?.chat ?? { posts: [], received: [] };
  const workRef = useRef(work);
  workRef.current = work;
  const channels = useMemo(() => chatChannels(cfg, work, ctx.me.email, ctx.reached).map((c) => (c.id.startsWith('dm:') ? { ...c, name: personName(ctx.cfg, c.with!), topic: 'New conversation. Email usually gets a quicker answer' } : c)), [cfg, work, ctx]);
  const [at, setAt] = useState(channels[0]?.id ?? '');
  const ch = channels.find((c) => c.id === at) ?? channels[0];
  const [typing, setTyping] = useState<{ who: string; channel: string; thread?: string } | null>(null);
  const [tab, setTab] = useState<'messages' | 'files'>('messages');
  const [thread, setThread] = useState<string | null>(null);
  const [find, setFind] = useState('');
  const [finding, setFinding] = useState(false);
  const [closed, setClosed] = useState<string[]>([]);
  const [status, setStatus] = useState('Active');
  const [editing, setEditing] = useState<{ at: number; text: string } | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  const end = useRef<HTMLDivElement>(null);
  const save = (next: Partial<typeof work>) => {
    workRef.current = { ...workRef.current, ...next };
    ctx.setWork('chat', workRef.current);
  };
  const goTo = (id: string) => (setAt(id), setThread(null), setTab('messages'), setEditing(null));
  // A conversation with someone: the one there is, else a new one
  const message = (email: string) => {
    const want = email.toLowerCase();
    const there = channels.find((c) => c.kind === 'dm' && c.with?.toLowerCase() === want);
    if (there) return goTo(there.id);
    save({ dms: [...(workRef.current.dms ?? []), email] });
    goTo(`dm:${email}`);
  };
  useEffect(() => {
    if (ctx.at?.app === 'chat' && ctx.at.value) message(ctx.at.value);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ctx.at?.n]);
  useEffect(() => {
    if (!flash) end.current?.scrollIntoView({ block: 'end' });
  }, [ch?.all.length, at, tab]);
  useEffect(() => {
    if (!flash) return;
    document.getElementById(`chat-msg-${flash}`)?.scrollIntoView({ block: 'center' });
    const t = setTimeout(() => setFlash(null), 1800);
    return () => clearTimeout(t);
  }, [flash]);
  // Unread: messages since the channel was last opened
  const seen = work.read ?? [];
  const unread = (c: (typeof channels)[number]) => c.all.filter((m) => !m.mine && !seen.includes(m.id)).length;
  useEffect(() => {
    if (!ch) return;
    const ids = ch.all.filter((m) => !m.mine && !seen.includes(m.id)).map((m) => m.id);
    if (ids.length) save({ read: [...(workRef.current.read ?? []), ...ids] });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [at, ch?.all.length]);

  const post = (text: string, attach: string[], inThread?: string) => {
    if (!ch) return;
    // Each message has its own moment, which is also its id
    const now = Math.max(Date.now(), ...workRef.current.posts.map((p) => p.at + 1));
    const p: ChatPost = { channel: ch.id, text: text.trim(), attachments: attach, at: now, ...(inThread && { thread: inThread }) };
    const coming = chatRepliesFor(cfg, workRef.current.received, p);
    save({ posts: [...workRef.current.posts, p] });
    if (coming.length) {
      const rule = cfg.replies!.find((r) => r.id === coming[0].split('#')[0])!;
      setTyping({ who: personName(ctx.cfg, (coming[0].includes('#') ? rule.otherwise : rule.reply)?.from ?? ''), channel: ch.id, thread: inThread });
      setTimeout(() => {
        setTyping(null);
        save({ received: [...workRef.current.received, ...coming.map((c) => `${c}@${Date.now()}${inThread ? `@${inThread}` : ''}`)] });
        if (atRef.current !== ch.id) ctx.toast(`New message in ${ch.name}`);
      }, REPLY_DELAY_MS);
    }
  };
  const atRef = useRef(at);
  atRef.current = ch?.id ?? at;
  const react = (id: string, e: string) => {
    const mine = workRef.current.reactions?.[id] ?? [];
    save({ reactions: { ...(workRef.current.reactions ?? {}), [id]: mine.includes(e) ? mine.filter((x) => x !== e) : [...mine, e] } });
  };

  if (!ch) return <div className="p-6 text-xs text-slate-500">No channels.</div>;
  const names = [ctx.me.name, ...ctx.cfg.contacts.map((c) => c.name)];
  const rows = ch.all.filter((m) => !m.thread);
  const answersTo = (id: string) => ch.all.filter((m) => m.thread === id);
  const parent = ch.all.find((m) => m.id === thread);
  const people = ctx.cfg.contacts.filter((c) => c.email.toLowerCase() !== ctx.me.email.toLowerCase());
  const members = ch.kind === 'dm' ? [ctx.me.name, ch.name] : [...new Set([ctx.me.name, ...ch.all.map((m) => personName(ctx.cfg, m.from))])];
  const shared = ch.all.flatMap((m) => (m.attachments ?? []).map((a) => ({ name: a.name, who: m.mine ? ctx.me.name : personName(ctx.cfg, m.from) })));
  const want = find.trim().toLowerCase();
  const hits = want ? channels.flatMap((c) => c.all.filter((m) => `${m.text} ${(m.attachments ?? []).map((a) => a.name).join(' ')} ${personName(ctx.cfg, m.from)}`.toLowerCase().includes(want)).map((m) => ({ c, m }))) : [];
  const line = (m: (typeof rows)[number], inThread = false) => {
    const who = m.mine ? ctx.me.name : personName(ctx.cfg, m.from);
    const replies = inThread ? [] : answersTo(m.id);
    const reactions = work.reactions?.[m.id] ?? [];
    const act = 'w-7 h-7 grid place-items-center hover:bg-slate-100 text-slate-600';
    return (
      <div key={m.id} id={inThread ? undefined : `chat-msg-${m.id}`} className={`group relative flex gap-2.5 px-5 py-1.5 transition-colors ${flash === m.id ? 'bg-amber-100' : 'hover:bg-slate-50'}`}>
        <Avatar name={who} size={36} square />
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline gap-2">
            <span className="font-extrabold text-[14px] text-slate-900">{who}</span>
            <span className="text-[11px] text-slate-400">{m.mine || m.at ? 'Just now' : m.time ?? ''}</span>
          </div>
          {editing && m.mine && editing.at === m.at ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (editing.text.trim()) save({ posts: workRef.current.posts.map((p) => (p.at === m.at ? { ...p, text: editing.text.trim(), edited: true } : p)) });
                setEditing(null);
              }}
              className="space-y-1"
            >
              <textarea autoFocus value={editing.text} onChange={(e) => setEditing({ ...editing, text: e.target.value })} onKeyDown={(e) => (e.key === 'Escape' ? setEditing(null) : e.key === 'Enter' && !e.shiftKey && (e.preventDefault(), e.currentTarget.form!.requestSubmit()))} rows={2} className="w-full px-2 py-1 border border-slate-400 rounded outline-none" aria-label="Edit message" />
              <span className="flex gap-1.5 text-xs">
                <button type="button" onClick={() => setEditing(null)} className="h-7 px-2.5 rounded border border-slate-300">Cancel</button>
                <button className="h-7 px-2.5 rounded bg-emerald-700 text-white font-semibold">Save</button>
              </span>
            </form>
          ) : (
            m.text && <MessageText text={m.text} names={names} me={ctx.me.name} edited={m.edited} />
          )}
          {(m.attachments ?? []).map((a) => (
            <button key={a.name} onClick={() => ctx.openFile(a.name)} className="mt-1 h-9 px-3 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs flex items-center gap-2">
              <FileText className="w-4 h-4 text-slate-500" />
              {a.name}
            </button>
          ))}
          {reactions.length > 0 && (
            <div className="flex gap-1 mt-1">
              {reactions.map((e) => (
                <button key={e} onClick={() => react(m.id, e)} title="Remove your reaction" className="h-6 px-2 rounded-full bg-[#e8f5fa] border border-[#1164a3] text-xs">{e} 1</button>
              ))}
            </div>
          )}
          {replies.length > 0 && (
            <button onClick={() => setThread(m.id)} className="mt-1 text-xs font-semibold text-[#1264a3] hover:underline">
              {replies.length} {replies.length === 1 ? 'reply' : 'replies'}
            </button>
          )}
        </div>
        {!ctx.readOnly && (
          <div className="absolute right-4 -top-2.5 flex rounded-md border border-slate-200 bg-white shadow-sm opacity-0 group-hover:opacity-100 focus-within:opacity-100">
            {['👍', '✅', '👀'].map((e) => (
              <button key={e} onClick={() => react(m.id, e)} className={act} aria-label={`React ${e}`}>{e}</button>
            ))}
            <EmojiPicker onPick={(e) => react(m.id, e)} right label="Add a reaction" className={act}><SmilePlus className="w-4 h-4" /></EmojiPicker>
            {!inThread && <button onClick={() => setThread(m.id)} className={act} aria-label="Reply in thread" title="Reply in thread"><MessageSquare className="w-4 h-4" /></button>}
            {m.mine && <button onClick={() => setEditing({ at: m.at, text: m.text })} className={act} aria-label="Edit message" title="Edit message"><Pencil className="w-3.5 h-3.5" /></button>}
            {m.mine && <button onClick={() => (save({ posts: workRef.current.posts.filter((p) => p.at !== m.at) }), ctx.toast('Message deleted'))} className={act} aria-label="Delete message" title="Delete message"><Trash2 className="w-3.5 h-3.5" /></button>}
          </div>
        )}
      </div>
    );
  };
  const title = ch.kind === 'channel' ? `#${ch.name.replace(/^#/, '')}` : ch.name;
  return (
    <div className="h-full flex flex-col text-[13px] bg-[#3f0e40]" data-ref="chat">
      {/* The top bar: search across the workspace */}
      <div className="h-10 shrink-0 flex items-center justify-center px-3">
        <div className="relative w-full max-w-xl">
          <label className="h-7 rounded-md bg-white/15 text-white flex items-center gap-2 px-2.5 text-xs">
            <Search className="w-3.5 h-3.5 opacity-70" />
            <input value={find} onChange={(e) => setFind(e.target.value)} onFocus={() => setFinding(true)} onBlur={() => setTimeout(() => setFinding(false), 150)} placeholder={`Search ${ctx.cfg.company}`} aria-label="Search messages" className="flex-1 min-w-0 bg-transparent outline-none placeholder:text-white/70" data-ref="chat-search" />
            {find && <button onClick={() => setFind('')} aria-label="Clear search"><X className="w-3.5 h-3.5" /></button>}
          </label>
          {finding && want && (
            <div className="absolute z-30 inset-x-0 top-8 max-h-80 overflow-y-auto bg-white rounded-md shadow-xl border border-slate-200 py-1 text-slate-800">
              {hits.length === 0 && <p className="px-3 py-2 text-xs text-slate-500">Nothing found for “{find.trim()}”.</p>}
              {hits.slice(0, 30).map(({ c, m }) => (
                <button key={c.id + m.id} onMouseDown={() => (goTo(c.id), m.thread ? setThread(m.thread) : null, setFlash(m.thread ?? m.id))} className="w-full text-left px-3 py-1.5 hover:bg-slate-50">
                  <span className="block text-[11px] text-slate-500">{c.name} · {m.mine ? ctx.me.name : personName(ctx.cfg, m.from)}</span>
                  <span className="block truncate text-xs">{m.text || (m.attachments ?? []).map((a) => a.name).join(', ')}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
      <div className="flex-1 min-h-0 flex">
      <aside className="w-60 shrink-0 text-white/75 flex flex-col">
        <div className="px-2 h-12 flex items-center border-b border-white/10">
          <Menu
            label="Workspace"
            className="px-2 h-9 rounded hover:bg-white/10 flex items-center gap-1 font-bold text-[15px] text-white max-w-52"
            items={[
              ...STATUSES.map((s) => ({ label: s.id, ticked: status === s.id, onPick: () => setStatus(s.id) })),
              { label: 'Mark all as read', line: true, onPick: () => save({ read: [...new Set([...(workRef.current.read ?? []), ...channels.flatMap((c) => c.all.filter((m) => !m.mine).map((m) => m.id))])] }) },
            ]}
          >
            <span className={`w-2 h-2 rounded-full shrink-0 ${STATUSES.find((s) => s.id === status)!.dot}`} />
            <span className="truncate">{ctx.cfg.company}</span>
            <ChevronDown className="w-4 h-4 opacity-70 shrink-0" />
          </Menu>
        </div>
        <div className="flex-1 overflow-y-auto py-2">
          {(['channel', 'dm'] as const).map((kind) => {
            const shut = closed.includes(kind);
            return (
            <div key={kind} className="mb-3">
              <div className="px-2 flex items-center">
                <button onClick={() => setClosed(shut ? closed.filter((x) => x !== kind) : [...closed, kind])} aria-expanded={!shut} className="px-2 py-1 rounded hover:bg-white/10 flex items-center gap-1 text-[13px] text-white/70">{shut ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}{kind === 'channel' ? 'Channels' : 'Direct messages'}</button>
                {kind === 'dm' && !ctx.readOnly && (
                  <span className="ml-auto text-slate-900">
                    <Menu label="New message" right wide className="w-7 h-7 grid place-items-center rounded hover:bg-white/10 text-white/80" items={people.map((c) => ({ label: `${c.name} · ${c.role}`, onPick: () => message(c.email) }))}>
                      <Plus className="w-4 h-4" />
                    </Menu>
                  </span>
                )}
              </div>
              {channels
                .filter((c) => c.kind === kind && (!shut || c.id === ch.id || unread(c) > 0))
                .map((c) => {
                  const n = unread(c);
                  return (
                    <button key={c.id} onClick={() => goTo(c.id)} className={`w-[calc(100%-16px)] mx-2 h-7 px-2.5 rounded-md flex items-center gap-2 text-left text-[14px] ${c.id === ch.id ? 'bg-[#1164a3] text-white' : 'hover:bg-white/10'} ${n ? 'font-bold text-white' : ''}`} data-ref={`chat-${c.id}`}>
                      {kind === 'channel' ? <Hash className="w-3.5 h-3.5 opacity-70" /> : <span className="w-2 h-2 rounded-full bg-emerald-400" />}
                      <span className="truncate">{c.name.replace(/^#/, '')}</span>
                      {n > 0 && <span className="ml-auto min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-[10px] grid place-items-center">{n}</span>}
                    </button>
                  );
                })}
            </div>
            );
          })}
        </div>
      </aside>
      <section className="flex-1 min-w-0 flex bg-white rounded-tl-lg overflow-hidden">
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="shrink-0 px-4 border-b border-slate-200">
          <div className="h-11 flex items-center gap-2">
            <span className="font-bold text-[15px] text-slate-900">{title}</span>
            {ch.topic && <span className="text-xs text-slate-500 truncate">{ch.topic}</span>}
            <span className="ml-auto" />
            <Menu label={`${members.length} people here`} right className="h-7 px-2 rounded border border-slate-200 hover:bg-slate-50 text-xs text-slate-700 flex items-center gap-1" items={members.map((m) => ({ label: m === ctx.me.name ? `${m} (you)` : m, off: m === ctx.me.name, onPick: () => { const c = people.find((x) => x.name === m); if (c) message(c.email); } }))}>
              <Avatar name={members[members.length - 1]} size={18} square />
              {members.length}
            </Menu>
          </div>
          <div className="flex gap-4 text-xs">
            {(['messages', 'files'] as const).map((t) => (
              <button key={t} onClick={() => setTab(t)} aria-pressed={tab === t} className={`pb-1.5 border-b-2 ${tab === t ? 'border-[#3f0e40] font-semibold text-slate-900' : 'border-transparent text-slate-500 hover:text-slate-800'}`}>{t === 'messages' ? 'Messages' : `Files${shared.length ? ` (${shared.length})` : ''}`}</button>
            ))}
          </div>
        </header>
        {tab === 'files' ? (
          <div className="flex-1 overflow-y-auto p-4 space-y-1.5">
            {!shared.length && <p className="text-xs text-slate-500">No files shared here yet.</p>}
            {shared.map((f, i) => (
              <button key={i} onClick={() => ctx.openFile(f.name)} className="w-full max-w-lg p-2.5 rounded-lg border border-slate-200 hover:bg-slate-50 flex items-center gap-2.5 text-left">
                <FileText className="w-5 h-5 text-slate-500" />
                <span className="min-w-0"><span className="block font-medium truncate">{f.name}</span><span className="block text-[11px] text-slate-500">Shared by {f.who}</span></span>
              </button>
            ))}
          </div>
        ) : (
        <>
        <div className="flex-1 overflow-y-auto py-3 select-text">
          {rows.length > 0 && (
            <div className="relative my-2 flex justify-center">
              <span className="absolute inset-x-0 top-1/2 border-t border-slate-200" />
              <span className="relative px-3 h-6 rounded-full border border-slate-200 bg-white text-[11px] font-semibold text-slate-700 grid place-items-center">Today</span>
            </div>
          )}
          {rows.length === 0 && <p className="px-5 text-slate-500">This is the start of your conversation with {ch.name}.</p>}
          {rows.map((m) => line(m))}
          {typing && typing.channel === ch.id && !typing.thread && <div className="px-5 text-xs text-slate-400 italic">{typing.who} is typing…</div>}
          <div ref={end} />
        </div>
        <Composer key={ch.id} ctx={ctx} placeholder={`Message ${title}`} people={people.map((p) => p.name)} onPost={(t, a) => post(t, a)} />
        </>
        )}
      </div>
      {parent && (
        <aside className="w-80 shrink-0 border-l border-slate-200 flex flex-col" aria-label="Thread">
          <header className="h-12 shrink-0 px-4 flex items-center border-b border-slate-200">
            <span className="font-bold text-[15px]">Thread</span>
            <button onClick={() => setThread(null)} aria-label="Close thread" className="ml-auto w-7 h-7 grid place-items-center rounded hover:bg-slate-100"><X className="w-4 h-4" /></button>
          </header>
          <div className="flex-1 overflow-y-auto py-3 select-text">
            {line(parent, true)}
            <div className="mx-5 my-1 border-t border-slate-200" />
            {answersTo(parent.id).map((m) => line(m, true))}
            {typing?.thread === parent.id && <div className="px-5 text-xs text-slate-400 italic">{typing.who} is typing…</div>}
          </div>
          <Composer key={parent.id} ctx={ctx} placeholder="Reply…" people={people.map((p) => p.name)} onPost={(t, a) => post(t, a, parent.id)} small />
        </aside>
      )}
      </section>
      </div>
    </div>
  );
};

const EmojiPicker: React.FC<{ onPick: (e: string) => void; label: string; className: string; children: React.ReactNode; right?: boolean }> = ({ onPick, label, className, children, right }) => {
  const [open, setOpen] = useState(false);
  return (
    <span className="relative" onBlur={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && setOpen(false)}>
      <button type="button" onClick={() => setOpen((v) => !v)} aria-label={label} title={label} aria-expanded={open} className={className}>
        {children}
      </button>
      {open && (
        <span className={`absolute bottom-8 ${right ? 'right-0' : 'left-0'} z-30 w-60 p-2 grid grid-cols-7 gap-0.5 bg-white border border-slate-200 rounded-lg shadow-xl`}>
          {EMOJI.map((e) => (
            <button key={e} type="button" onClick={() => (onPick(e), setOpen(false))} className="w-7 h-7 grid place-items-center rounded hover:bg-slate-100 text-base">{e}</button>
          ))}
        </span>
      )}
    </span>
  );
};

// Writing a message: formatting wraps what's selected, @ lists people, and files come from the computer
const Composer: React.FC<{ ctx: DeskCtx; placeholder: string; people: string[]; onPost: (text: string, attach: string[]) => void; small?: boolean }> = ({ ctx, placeholder, people, onPost, small }) => {
  const [text, setText] = useState('');
  const [attach, setAttach] = useState<string[]>([]);
  const [picking, setPicking] = useState(false);
  const [caret, setCaret] = useState(0);
  const [pick, setPick] = useState(0);
  const box = useRef<HTMLTextAreaElement>(null);
  const put = (next: string, from: number, to = from) => {
    setText(next);
    setCaret(to);
    requestAnimationFrame(() => (box.current?.focus(), box.current?.setSelectionRange(from, to)));
  };
  const sel = () => [box.current?.selectionStart ?? text.length, box.current?.selectionEnd ?? text.length] as const;
  const wrap = (mark: string) => {
    const [a, b] = sel();
    put(text.slice(0, a) + mark + text.slice(a, b) + mark + text.slice(b), a + mark.length, b + mark.length);
  };
  const insert = (v: string) => {
    const [a, b] = sel();
    put(text.slice(0, a) + v + text.slice(b), a + v.length);
  };
  const bullets = () => {
    const [a, b] = sel();
    const start = text.lastIndexOf('\n', a - 1) + 1;
    const lines = text.slice(start, b).split('\n').map((l) => (l.startsWith('• ') ? l.slice(2) : `• ${l}`)).join('\n');
    put(text.slice(0, start) + lines + text.slice(b), start + lines.length);
  };
  const link = () => {
    const [a, b] = sel();
    const words = text.slice(a, b);
    if (/^https?:/.test(words)) return;
    put(`${text.slice(0, b)}${words ? ' ' : ''}https://${text.slice(b)}`, b + (words ? 1 : 0) + 8);
  };
  const typed = text.slice(0, caret).match(/(?:^|\s)@([\p{L}' -]{0,24})$/u)?.[1];
  const matches = typed === undefined ? [] : people.filter((p) => p.toLowerCase().includes(typed.toLowerCase())).slice(0, 6);
  const mention = (name: string) => {
    const start = caret - (typed?.length ?? 0) - 1;
    put(`${text.slice(0, start)}@${name} ${text.slice(caret)}`, start + name.length + 2);
  };
  const send = () => {
    if (ctx.readOnly || (!text.trim() && !attach.length)) return;
    onPost(text, attach);
    setText('');
    setCaret(0);
    setAttach([]);
  };
  const act = 'w-7 h-7 grid place-items-center rounded hover:bg-slate-100 text-slate-500';
  return (
    <div className="px-4 pb-4 pt-1 shrink-0">
      <div className="relative border border-slate-300 rounded-lg focus-within:border-slate-500 focus-within:shadow-sm">
        {matches.length > 0 && (
          <div className="absolute bottom-full left-0 mb-1 z-30 w-64 py-1 bg-white border border-slate-200 rounded-lg shadow-xl" role="listbox" aria-label="People">
            {matches.map((p, i) => (
              <button key={p} type="button" role="option" aria-selected={i === pick % matches.length} onMouseDown={(e) => (e.preventDefault(), mention(p))} className={`w-full px-3 py-1.5 flex items-center gap-2 text-left ${i === pick % matches.length ? 'bg-[#1264a3] text-white' : 'hover:bg-slate-50'}`}>
                <Avatar name={p} size={20} square />
                {p}
              </button>
            ))}
          </div>
        )}
        {/* Formatting, as chat apps have above the message */}
        <div className="flex items-center gap-0.5 px-1.5 pt-1.5">
          {(
            [
              [Bold, 'Bold', '*'],
              [Italic, 'Italic', '_'],
              [Strikethrough, 'Strikethrough', '~'],
              [Code, 'Code', '`'],
            ] as const
          ).map(([Icon, label, mark]) => (
            <button key={label} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => wrap(mark)} aria-label={label} title={label} className={act}>
              <Icon className="w-3.5 h-3.5" />
            </button>
          ))}
          <span className="w-px h-4 bg-slate-200 mx-1" />
          <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={bullets} aria-label="Bulleted list" title="Bulleted list" className={act}><List className="w-3.5 h-3.5" /></button>
          <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={link} aria-label="Link" title="Link" className={act}><Link2 className="w-3.5 h-3.5" /></button>
        </div>
        {attach.length > 0 && (
          <div className="flex flex-wrap gap-1.5 px-2 pt-2">
            {attach.map((a) => (
              <span key={a} className="h-7 pl-2 pr-1 rounded bg-slate-100 text-xs flex items-center gap-1">
                <FileText className="w-3.5 h-3.5" />
                {a}
                <button onClick={() => setAttach(attach.filter((x) => x !== a))} aria-label={`Remove ${a}`} className="w-5 h-5 grid place-items-center rounded hover:bg-slate-200"><X className="w-3 h-3" /></button>
              </span>
            ))}
          </div>
        )}
        <textarea
          ref={box}
          value={text}
          onChange={(e) => (setText(e.target.value), setCaret(e.target.selectionStart), setPick(0))}
          onSelect={(e) => setCaret(e.currentTarget.selectionStart)}
          onKeyDown={(e) => {
            if (matches.length && ['ArrowDown', 'ArrowUp', 'Enter', 'Tab'].includes(e.key)) {
              e.preventDefault();
              if (e.key === 'ArrowDown') setPick((p) => p + 1);
              else if (e.key === 'ArrowUp') setPick((p) => p + matches.length - 1);
              else mention(matches[pick % matches.length]);
            } else if (e.key === 'Escape' && matches.length) setCaret(0);
            else if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              send();
            } else if ((e.ctrlKey || e.metaKey) && ['b', 'i'].includes(e.key.toLowerCase())) {
              e.preventDefault();
              wrap(e.key.toLowerCase() === 'b' ? '*' : '_');
            }
          }}
          onPaste={(e) => {
            // A table pasted from a spreadsheet or a page comes in lined up, as chat apps show it
            const g = gridFromClipboard(e.clipboardData.getData('text/plain'), e.clipboardData.getData('text/html'));
            if (g && e.clipboardData.getData('text/plain').includes('\t')) {
              e.preventDefault();
              setText((t) => (t ? t + '\n' : '') + '```\n' + gridToText(g) + '\n```');
            }
          }}
          rows={2}
          placeholder={placeholder}
          className="w-full px-3 pt-2 text-[13px] outline-none resize-none bg-transparent"
          data-ref={small ? 'chat-thread-input' : 'chat-input'}
        />
        <div className="flex items-center gap-1 px-2 pb-2">
          <div className="relative">
            <button onClick={() => setPicking((v) => !v)} aria-label="Share a file" title="Share a file from Files" className={act}><Paperclip className="w-4 h-4" /></button>
            {picking && (
              <div className="absolute bottom-8 left-0 z-10 w-64 max-h-56 overflow-y-auto bg-white border border-slate-200 rounded-md shadow-lg">
                {ctx.files.length === 0 && <p className="p-3 text-xs text-slate-400">No files yet.</p>}
                {ctx.files.map((f) => (
                  <button key={f.name} onClick={() => (setAttach((a) => (a.includes(f.name) ? a : [...a, f.name])), setPicking(false))} className="w-full text-left px-3 py-1.5 text-xs hover:bg-slate-50 truncate">{f.name}</button>
                ))}
              </div>
            )}
          </div>
          <button onMouseDown={(e) => e.preventDefault()} onClick={() => insert(text && !/\s$/.test(text.slice(0, sel()[0])) ? ' @' : '@')} aria-label="Mention someone" title="Mention someone" className={act}><AtSign className="w-4 h-4" /></button>
          <EmojiPicker onPick={insert} label="Emoji" className={act}><Smile className="w-4 h-4" /></EmojiPicker>
          <button onClick={send} disabled={!text.trim() && !attach.length} aria-label="Send" className="ml-auto w-8 h-7 grid place-items-center rounded bg-emerald-700 text-white disabled:bg-slate-200 disabled:text-slate-400" data-ref={small ? 'chat-thread-send' : 'chat-send'}>
            <Send className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};

// *bold*, _italic_, ~struck~, `code`, links and @names, as chat apps show them
const inline = (text: string, names: string[], me: string): React.ReactNode[] => {
  const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const at = names.length ? `|@(?:${[...names].sort((a, b) => b.length - a.length).map(esc).join('|')})` : '';
  const re = new RegExp(`(\`[^\`\\n]+\`|https?:\\/\\/[^\\s)]+|(?<![\\w*])\\*[^*\\s](?:[^*\\n]*[^*\\s])?\\*(?![\\w*])|(?<![\\w])_[^_\\s](?:[^_\\n]*[^_\\s])?_(?![\\w])|(?<![\\w~])~[^~\\s](?:[^~\\n]*[^~\\s])?~(?![\\w~])${at})`, 'g');
  return text.split(re).map((p, i) => {
    if (!(i % 2) || !p) return p;
    const inner = p.slice(1, -1);
    if (p[0] === '`') return <code key={i} className="px-1 rounded bg-slate-100 border border-slate-200 text-[#c0143c] font-mono text-[12px]">{inner}</code>;
    if (p.startsWith('http')) return <span key={i} className="text-[#1264a3] break-all">{p}</span>;
    if (p[0] === '@') return <span key={i} className={`px-0.5 rounded ${p.slice(1) === me ? 'bg-amber-100 text-amber-900' : 'bg-[#e8f5fa] text-[#1264a3]'}`}>{p}</span>;
    if (p[0] === '*') return <strong key={i}>{inline(inner, [], me)}</strong>;
    if (p[0] === '_') return <em key={i}>{inline(inner, [], me)}</em>;
    return <s key={i}>{inline(inner, [], me)}</s>;
  });
};

// A message's text, with ``` blocks (a pasted table, code) in a fixed-width font as Slack shows them
const MessageText: React.FC<{ text: string; names: string[]; me: string; edited?: boolean }> = ({ text, names, me, edited }) => (
  <div className="leading-relaxed text-slate-800">
    {text.split(/```\n?([\s\S]*?)\n?```/).map((part, i) =>
      i % 2 ? (
        <pre key={i} className="my-1 px-2 py-1.5 rounded bg-slate-50 border border-slate-200 font-mono text-[12px] overflow-x-auto">
          {part}
        </pre>
      ) : part ? (
        <span key={i} className="whitespace-pre-wrap">
          {inline(part, names, me)}
        </span>
      ) : null
    )}
    {edited && <span className="ml-1 text-[11px] text-slate-400">(edited)</span>}
  </div>
);
