import React, { useMemo, useRef, useState } from 'react';
import { Check, FileSpreadsheet, FileText, FolderOpen, Search } from 'lucide-react';
import { AiSpark } from '../icons';
import { Markdown, Composer, Thinking, useStickToBottom } from '../AiChat';
import { AiFile, MAX_REQUEST, aiFile } from '../../lib/aiFiles';
import { AiWorkspaceTurn } from '../../lib/deskApps';
import { freeName } from '../../lib/deskData';
import { signedInHeaders } from '../../lib/aiRequest';
import { DeskCtx, btn, primary } from './shared';

/**
 * AI workspace: an AI that works across the whole computer (user, 2026-12-30), the only one that sees every file without
 * being handed it. The files are down the side, the conversation in the middle with what it read as it went, and the
 * files it drafts appear as cards to check and save. Hidden until AI_WORKSPACE_OPEN (src/lib/features.ts).
 */
const MAX_MESSAGES = 30;
const STARTERS = ['What’s in each of these files?', 'Compare two files and list what’s different', 'Check a file for mistakes', 'Turn these files into a one-page summary'];

export const AiWorkspaceApp: React.FC<{ ctx: DeskCtx }> = ({ ctx }) => {
  const chat = ctx.state.desk?.aiworkspace?.chat ?? [];
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [reading, setReading] = useState<AiFile | null>(null);
  const { box } = useStickToBottom([chat.length, busy]);
  const sending = useRef(false);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const files = useMemo(() => ctx.aiFiles(), [ctx.files, ctx.state.workbook, ctx.state.code]);
  const left = MAX_MESSAGES - chat.filter((t) => t.role === 'user').length;
  const setChat = (next: AiWorkspaceTurn[]) => ctx.setWork('aiworkspace', { chat: next });
  const now = () => ctx.latest().desk?.aiworkspace?.chat ?? [];

  const send = async () => {
    const q = text.trim();
    if (!q || sending.current || left <= 0) return;
    sending.current = true;
    const next: AiWorkspaceTurn[] = [...now(), { role: 'user', text: q }];
    setChat(next);
    setText('');
    setBusy(true);
    setError('');
    try {
      // Drafts not saved yet are part of the work too
      const drafts = next.flatMap((t) => t.files ?? []).filter((f) => !f.saved).map((f) => aiFile(f));
      const all = [...drafts, ...files.filter((f) => !drafts.some((d) => d.name === f.name))];
      const body = JSON.stringify({ mode: 'workspace', company: ctx.cfg.company, messages: next.map((t) => ({ role: t.role, text: t.files?.length ? `${t.text}\n(Drafted: ${t.files.map((f) => f.name).join(', ')})` : t.text })), files: all });
      if (body.length > MAX_REQUEST) throw new Error('The files on this computer are too big to read together.');
      const res = await fetch('/api/desk-agent', { method: 'POST', headers: await signedInHeaders(), body });
      const out = await res.json().catch(() => ({}));
      if (!res.ok || typeof out.reply !== 'string') throw new Error(out.error === 'not-configured' ? "The AI workspace isn't available on this site." : out.error || "It couldn't answer. Try again.");
      setChat([...now(), { role: 'assistant', text: out.reply, steps: out.steps, files: out.files }]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "It couldn't answer. Try again.");
      setChat(now().slice(0, -1));
      setText(q);
    } finally {
      sending.current = false;
      setBusy(false);
    }
  };
  const save = (turn: number, name: string) => {
    const f = now()[turn]?.files?.find((x) => x.name === name);
    if (!f) return;
    const as = freeName(name, ctx.files.map((x) => x.name));
    setChat(now().map((t, i) => (i === turn ? { ...t, files: t.files!.map((x) => (x.name === name ? { ...x, saved: as } : x)) } : t)));
    ctx.saveFile({ name: as, content: f.content });
  };

  const composer = <Composer value={text} onChange={setText} onSend={send} busy={busy} disabled={left <= 0} autoFocus placeholder={left > 0 ? 'Ask about your files, or for a new one' : 'You’ve used every message'} />;
  const shown = files.filter((f) => f.name.toLowerCase().includes(query.trim().toLowerCase()));

  return (
    <div className="h-full flex bg-white text-[13px] text-slate-800" data-ref="ai-workspace">
      <aside className="w-60 shrink-0 flex flex-col border-r border-slate-200 bg-slate-50">
        <div className="h-11 px-3 flex items-center gap-2 font-semibold border-b border-slate-200">
          <AiSpark className="w-4 h-4 text-violet-600" />
          AI workspace
        </div>
        <label className="m-2 h-8 px-2.5 flex items-center gap-1.5 rounded-md border border-slate-200 bg-white">
          <Search className="w-3.5 h-3.5 text-slate-400" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Find a file" className="flex-1 min-w-0 bg-transparent outline-none" />
        </label>
        <div className="px-3 pb-1 text-[11px] font-semibold text-slate-500 flex items-center gap-1.5">
          <FolderOpen className="w-3.5 h-3.5" />
          It can see {files.length} {files.length === 1 ? 'file' : 'files'}
        </div>
        <ul className="flex-1 min-h-0 overflow-y-auto px-2 pb-2">
          {shown.map((f) => (
            <li key={f.name}>
              <button onClick={() => setReading(f)} title={f.name} className={`w-full h-8 px-2 flex items-center gap-2 rounded-md text-left ${reading?.name === f.name ? 'bg-violet-100/70' : 'hover:bg-slate-100'}`}>
                {/\.(csv|tsv|xlsx)$/i.test(f.name) ? <FileSpreadsheet className="w-4 h-4 shrink-0 text-emerald-700" /> : <FileText className="w-4 h-4 shrink-0 text-sky-700" />}
                <span className="truncate">{f.name}</span>
              </button>
            </li>
          ))}
        </ul>
      </aside>
      <main className="flex-1 min-w-0 flex flex-col">
        {chat.length === 0 && !busy ? (
          <div className="flex-1 overflow-y-auto flex flex-col items-center justify-center px-6 pb-8">
            <div className="w-full max-w-2xl">
              <h2 className="text-center text-2xl font-semibold tracking-tight text-slate-800 mb-5">What are we working on?</h2>
              {!ctx.readOnly && composer}
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                {!ctx.readOnly && STARTERS.map((s) => (
                  <button key={s} onClick={() => setText(s)} className="px-3.5 py-1.5 rounded-full border border-slate-200 text-xs text-slate-600 hover:bg-slate-50 hover:text-slate-900">
                    {s}
                  </button>
                ))}
                {ctx.readOnly && <p className="text-slate-500">They didn’t use the AI workspace.</p>}
              </div>
            </div>
          </div>
        ) : (
          <>
            <div ref={box} className="flex-1 overflow-y-auto px-6 py-6 select-text">
              <div className="max-w-2xl mx-auto space-y-6">
                {chat.map((t, i) =>
                  t.role === 'user' ? (
                    <div key={i} className="flex justify-end">
                      <div className="max-w-[80%] px-4 py-2.5 rounded-3xl bg-slate-100 text-[15px] leading-relaxed text-slate-900 whitespace-pre-wrap break-words">{t.text}</div>
                    </div>
                  ) : (
                    <div key={i} className="space-y-3">
                      {!!t.steps?.length && (
                        <ul className="border-l-2 border-violet-200 pl-3 space-y-0.5 text-xs text-slate-500">
                          {t.steps.map((s, j) => <li key={j}>{s}</li>)}
                        </ul>
                      )}
                      <div className="text-[15px] leading-7">
                        <Markdown text={t.text} />
                      </div>
                      {t.files?.map((f) => (
                        <div key={f.name} className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2.5">
                          <FileText className="w-4 h-4 shrink-0 text-sky-700" />
                          <span className="flex-1 min-w-0 truncate font-medium">{f.saved ?? f.name}</span>
                          <button className={btn} onClick={() => setReading(aiFile(f))}>Preview</button>
                          {f.saved ? (
                            <span className="h-8 px-2 inline-flex items-center gap-1 text-xs font-semibold text-emerald-700"><Check className="w-3.5 h-3.5" />Saved to Files</span>
                          ) : (
                            !ctx.readOnly && <button className={primary} onClick={() => save(i, f.name)}>Save to Files</button>
                          )}
                        </div>
                      ))}
                    </div>
                  )
                )}
                {busy && <Thinking />}
                {error && <p className="text-sm text-rose-600">{error}</p>}
              </div>
            </div>
            {!ctx.readOnly && (
              <div className="px-6 pb-3 pt-1 shrink-0">
                <div className="max-w-2xl mx-auto">
                  {composer}
                  <p className="mt-2 text-center text-[11px] text-slate-400">It can make mistakes, so check its work. Your conversation is shared with the company. {left} messages left.</p>
                </div>
              </div>
            )}
          </>
        )}
      </main>
      {reading && (
        <aside className="w-80 shrink-0 flex flex-col border-l border-slate-200" aria-label={reading.name}>
          <div className="h-11 px-3 flex items-center gap-2 border-b border-slate-200">
            <span className="flex-1 min-w-0 truncate font-semibold">{reading.name}</span>
            <button className={btn} onClick={() => setReading(null)}>Close</button>
          </div>
          {reading.data && reading.mediaType?.startsWith('image/') ? (
            <img alt={reading.name} src={`data:${reading.mediaType};base64,${reading.data}`} className="m-3" />
          ) : (
            <pre className="flex-1 min-h-0 overflow-auto p-3 text-[11.5px] whitespace-pre-wrap break-words">{reading.text}</pre>
          )}
        </aside>
      )}
    </div>
  );
};
