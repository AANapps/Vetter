// Changing an automation by saying it (user, 2026-12-04): a small chat over its pop-up. Only the last exchange shows,
// so it never grows; every change goes in at once and can be undone, one step at a time.
import React, { useEffect, useRef, useState } from 'react';
import { ArrowUp, Check, Loader2, Undo2, X } from 'lucide-react';

export interface EditTurn {
  said: string;
  reply: string;
  // What changed, in plain words ('' when nothing did)
  changed: string;
  error?: boolean;
}

export function EditChat({ title, placeholder, onSend, onUndo, canUndo, onClose }: { title: string; placeholder: string; onSend: (text: string) => Promise<EditTurn>; onUndo: () => Promise<void>; canUndo: boolean; onClose: () => void }) {
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [turn, setTurn] = useState<EditTurn | null>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    void box.current?.focus();
  }, []);
  const send = async () => {
    const text = input.trim();
    if (!text || busy) return;
    setBusy(true);
    setTurn({ said: text, reply: '', changed: '' });
    setInput('');
    try {
      setTurn(await onSend(text));
    } catch (e) {
      setTurn({ said: text, reply: (e as Error).message, changed: '', error: true });
    } finally {
      setBusy(false);
      box.current?.focus();
    }
  };
  const undo = async () => {
    setBusy(true);
    try {
      await onUndo();
      setTurn({ said: '', reply: 'Undone: it’s back to how it was.', changed: '' });
    } catch (e) {
      setTurn({ said: '', reply: (e as Error).message, changed: '', error: true });
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center p-4 bg-[rgba(8,12,22,0.25)]" onMouseDown={onClose} onKeyDown={(e) => e.key === 'Escape' && (e.preventDefault(), e.stopPropagation(), onClose())}>
      <div role="dialog" aria-label={title} className="w-full max-w-lg flex flex-col rounded-xl border border-slate-200 bg-white shadow-lg" onMouseDown={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-2 px-4 py-3 border-b border-slate-200">
          <h2 className="min-w-0 truncate text-[14px] font-semibold text-slate-900">{title}</h2>
          <button onClick={onClose} aria-label="Close" className="ml-auto p-1 rounded text-slate-500 hover:text-slate-900 hover:bg-slate-100">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="px-4 py-3 space-y-2 min-h-[5rem] max-h-[50dvh] overflow-y-auto text-[13px]">
          {!turn && <p className="text-slate-500">Say everything you want changed in one go: the steps, who does them, when it runs, what it watches and where things go. Each change can be undone.</p>}
          {turn?.said && <p className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-md bg-slate-900 px-3 py-1.5 text-white whitespace-pre-wrap">{turn.said}</p>}
          {busy && !turn?.reply && (
            <p className="inline-flex items-center gap-1.5 text-slate-500">
              <Loader2 className="w-3.5 h-3.5 animate-spin" /> Changing it…
            </p>
          )}
          {turn?.reply && (
            <div className={`w-fit max-w-[92%] rounded-2xl rounded-bl-md border px-3 py-2 ${turn.error ? 'border-rose-200 bg-rose-50 text-rose-900' : 'border-slate-200 bg-white text-slate-800'}`}>
              <p className="whitespace-pre-wrap">{turn.reply}</p>
              {turn.changed && (
                <p className="mt-1 inline-flex items-start gap-1.5 text-[12px] text-slate-500">
                  <Check className="mt-0.5 w-3.5 h-3.5 shrink-0 text-emerald-600" /> {turn.changed}
                </p>
              )}
            </div>
          )}
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void send();
          }}
          className="flex items-end gap-2 border-t border-slate-200 px-3 py-2.5"
        >
          <button type="button" onClick={() => void undo()} disabled={!canUndo || busy} className="h-8 shrink-0 inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 text-[12px] font-medium text-slate-700 hover:border-slate-400 disabled:opacity-40">
            <Undo2 className="w-3.5 h-3.5" /> Undo
          </button>
          <textarea
            ref={box}
            value={input}
            rows={2}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void send();
              }
            }}
            aria-label="Say what to change"
            placeholder={placeholder}
            className="flex-1 min-w-0 resize-none rounded-lg border border-slate-200 px-2.5 py-1.5 text-[13px] text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-slate-400"
          />
          <button type="submit" aria-label="Send" disabled={!input.trim() || busy} className="w-8 h-8 shrink-0 rounded-lg bg-slate-900 text-white grid place-items-center disabled:bg-slate-300">
            <ArrowUp className="w-4 h-4" />
          </button>
        </form>
      </div>
    </div>
  );
}
