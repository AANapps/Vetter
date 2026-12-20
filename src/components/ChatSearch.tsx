import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { MessageSquare, Search, Trash2, X } from 'lucide-react';

// What Search chats needs of a saved chat (Hire's home chat, Work's home chat: src/lib/chatHistory.ts)
export interface SearchableChat {
  id: string;
  title: string;
  updated: number;
  turns: { role: string; text: string }[];
}

// Search chats: every earlier chat on this device, newest first, searched by anything said in it; open or delete
export const ChatSearch = <C extends SearchableChat,>({ chats, onOpen, onDelete, onClose }: { chats: C[]; onOpen: (chat: C) => void; onDelete: (id: string) => void; onClose: () => void }) => {
  const [q, setQ] = useState('');
  const [confirm, setConfirm] = useState<string | null>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const found = chats
    .map((chat) => {
      const all = `${chat.title}\n${chat.turns.map((t) => t.text).join('\n')}`.toLowerCase();
      if (!words.every((w) => all.includes(w))) return null;
      // Where the search matched, past the title, as a snippet
      const hit = words.length ? chat.turns.find((t) => words.some((w) => t.text.toLowerCase().includes(w))) : chat.turns.find((t) => t.role === 'assistant');
      const text = hit?.text.replace(/\s+/g, ' ') ?? '';
      const at = words.length ? Math.max(0, text.toLowerCase().indexOf(words[0]) - 40) : 0;
      return { chat, snippet: `${at ? '…' : ''}${text.slice(at, at + 140)}${text.length > at + 140 ? '…' : ''}` };
    })
    .filter((x): x is { chat: C; snippet: string } => !!x)
    .sort((a, b) => b.chat.updated - a.chat.updated);
  const when = (chat: C) => new Date(chat.updated).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', ...(new Date(chat.updated).getFullYear() !== new Date().getFullYear() && { year: 'numeric' }) });
  return createPortal(
    <div className="fixed inset-0 z-[120] bg-slate-900/40 grid place-items-start justify-center p-4 pt-[10vh]" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label="Search chats" className="w-full max-w-xl bg-white rounded-xl shadow-xl border border-slate-200 flex flex-col max-h-[75vh]">
        <div className="flex items-center gap-2 px-4 py-3 border-b border-slate-100">
          <Search className="w-4 h-4 text-slate-400 shrink-0" aria-hidden />
          <input
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search chats"
            aria-label="Search chats"
            className="flex-1 text-sm bg-transparent focus:outline-none"
          />
          <button type="button" onClick={onClose} aria-label="Close" className="p-1 text-slate-400 hover:text-slate-700 rounded-md">
            <X className="w-4 h-4" />
          </button>
        </div>
        <ul className="overflow-y-auto divide-y divide-slate-100">
          {found.map(({ chat, snippet }) => (
            <li key={chat.id} className="group flex items-start gap-2 px-2 hover:bg-slate-50">
              <button type="button" onClick={() => onOpen(chat)} className="flex-1 min-w-0 flex items-start gap-3 px-2 py-2.5 text-left">
                <MessageSquare className="w-4 h-4 mt-0.5 text-slate-400 shrink-0" aria-hidden />
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline gap-2">
                    <span className="truncate text-sm font-semibold text-slate-900">{chat.title}</span>
                    <span className="ml-auto shrink-0 text-[11px] text-slate-400">{when(chat)}</span>
                  </span>
                  {snippet && <span className="block truncate text-xs text-slate-500">{snippet}</span>}
                </span>
              </button>
              {confirm === chat.id ? (
                <span className="shrink-0 flex items-center gap-1 py-2.5 text-[11px]">
                  <button type="button" onClick={() => (onDelete(chat.id), setConfirm(null))} className="px-2 py-1 font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-md">
                    Delete
                  </button>
                  <button type="button" onClick={() => setConfirm(null)} className="px-2 py-1 font-semibold text-slate-500 hover:text-slate-900">
                    Cancel
                  </button>
                </span>
              ) : (
                <button type="button" onClick={() => setConfirm(chat.id)} aria-label={`Delete chat: ${chat.title}`} title="Delete chat" className="shrink-0 my-2 p-1.5 text-slate-300 hover:text-rose-600 rounded-md opacity-0 group-hover:opacity-100 focus:opacity-100">
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </li>
          ))}
          {!found.length && <li className="px-4 py-8 text-center text-sm text-slate-500">{chats.length ? 'No chats match that.' : 'No earlier chats yet. Start a new chat and this one is kept here.'}</li>}
        </ul>
      </div>
    </div>,
    document.body
  );
};

