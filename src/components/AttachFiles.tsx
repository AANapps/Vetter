import React, { useEffect, useRef, useState } from 'react';
import { FileText, Loader2, Paperclip, X } from 'lucide-react';
import { AiFile } from '../lib/aiFiles';
import { freeName } from '../lib/deskData';
import { readDocument } from '../lib/documentText';

/**
 * Attaching files to a message for an AI, the same everywhere (the AI assistant, the Agents app, AI-assisted tasks): any
 * file on the computer, or one from the candidate's own.
 */

// Files brought from their own computer, kept while the page is open so later messages can still use them
const uploads = new Map<string, AiFile>();

export interface Attachments {
  // The names there are to pick from, and the ones on this message
  list: () => string[];
  names: string[];
  add: (name: string) => void;
  remove: (name: string) => void;
  upload: (files: Iterable<File>) => Promise<void>;
  contentOf: (name: string) => AiFile | undefined;
  set: (names: string[]) => void;
  reading: boolean;
  error: string;
}

export function useAttachments(files: () => AiFile[]): Attachments {
  const [names, setNames] = useState<string[]>([]);
  const [reading, setReading] = useState(false);
  const [error, setError] = useState('');
  return {
    list: () => files().map((f) => f.name),
    names,
    reading,
    error,
    add: (name) => setNames((cur) => (cur.includes(name) ? cur : [...cur, name])),
    remove: (name) => (setNames((cur) => cur.filter((n) => n !== name)), setError('')),
    set: (next) => (setNames(next), setError('')),
    contentOf: (name) => files().find((f) => f.name === name) ?? uploads.get(name),
    upload: async (picked) => {
      setReading(true);
      setError('');
      for (const file of picked) {
        try {
          const plain = /\.(sql|py|js|ts|jsx|tsx|css|xml|ya?ml|log|html?|svg|java|cs|cpp|c|go|rb|php|r)$/i.test(file.name);
          const d = plain ? { text: await file.text(), mediaType: 'text/plain', data: undefined } : await readDocument(file);
          const name = freeName(file.name, files().map((f) => f.name));
          uploads.set(name, { name, ...(d.data ? { data: d.data, mediaType: d.mediaType } : { text: d.text }) });
          setNames((cur) => (cur.includes(name) ? cur : [...cur, name]));
        } catch (err) {
          setError(err instanceof Error ? err.message : `${file.name} couldn't be read.`);
        }
      }
      setReading(false);
    },
  };
}

export const FileChips: React.FC<{ names: string[]; onRemove?: (name: string) => void; className?: string }> = ({ names, onRemove, className = '' }) =>
  names.length ? (
    <ul className={`flex flex-wrap gap-1.5 ${className}`} aria-label="Attached files">
      {names.map((n) => (
        <li key={n} className="inline-flex items-center gap-1.5 max-w-full h-7 pl-2 pr-2 rounded-lg border border-slate-200 bg-white text-xs text-slate-700">
          <FileText className="w-3.5 h-3.5 shrink-0 text-slate-400" />
          <span className="truncate">{n}</span>
          {onRemove && (
            <button type="button" onClick={() => onRemove(n)} aria-label={`Remove ${n}`} className="text-slate-400 hover:text-slate-800">
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </li>
      ))}
    </ul>
  ) : null;

export const AttachButton: React.FC<{ at: Attachments; disabled?: boolean; down?: boolean }> = ({ at, disabled, down }) => {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener('pointerdown', close, true);
    return () => document.removeEventListener('pointerdown', close, true);
  }, [open]);
  const list = open ? at.list() : [];
  return (
    <div ref={box} className="relative">
      <button type="button" disabled={disabled || at.reading} onClick={() => setOpen(!open)} aria-expanded={open} data-ref="ai-attach" className="h-8 px-2.5 rounded-full inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 disabled:opacity-40">
        {at.reading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Paperclip className="w-4 h-4" />}
        Attach
      </button>
      {open && (
        <div className={`absolute left-0 ${down ? 'top-full mt-1' : 'bottom-full mb-1'} z-40 w-72 rounded-xl border border-slate-200 bg-white shadow-xl p-1.5 text-left`}>
          <div className="px-2 py-1 text-[11px] font-semibold text-slate-500">On this computer</div>
          <ul className="max-h-40 overflow-y-auto">
            {list.map((n) => (
              <li key={n}>
                <button type="button" onClick={() => (at.add(n), setOpen(false))} disabled={at.names.includes(n)} className="w-full flex items-center gap-2 px-2 h-8 rounded-lg text-xs text-slate-800 hover:bg-slate-100 disabled:opacity-40">
                  <FileText className="w-3.5 h-3.5 shrink-0 text-slate-400" />
                  <span className="truncate">{n}</span>
                </button>
              </li>
            ))}
            {list.length === 0 && <li className="px-2 py-1.5 text-xs text-slate-400">No files yet.</li>}
          </ul>
          <button type="button" onClick={() => picker.current?.click()} className="mt-1 w-full px-2 h-8 rounded-lg border-t border-slate-100 text-left text-xs font-medium text-indigo-700 hover:bg-indigo-50">
            From your own computer…
          </button>
        </div>
      )}
      <input
        ref={picker}
        type="file"
        multiple
        className="hidden"
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          e.target.value = '';
          setOpen(false);
          if (files.length) void at.upload(files);
        }}
      />
    </div>
  );
};
