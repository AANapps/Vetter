// The pop-up the Automations and AI Agents areas open things in: over the whole page, closes on Escape or outside
import React, { useEffect } from 'react';
import { X } from 'lucide-react';

export function Popup({ title, sub, onClose, children, footer, width = 'max-w-5xl', badge }: { title: React.ReactNode; sub?: React.ReactNode; onClose: () => void; children: React.ReactNode; footer?: React.ReactNode; width?: string; badge?: React.ReactNode }) {
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center p-4 sm:p-8 bg-[rgba(8,12,22,0.45)]" onMouseDown={onClose}>
      <div role="dialog" aria-label={typeof title === 'string' ? title : undefined} className={`w-full ${width} max-h-full flex flex-col rounded-xl border border-slate-200 bg-white shadow-lg`} onMouseDown={(e) => e.stopPropagation()}>
        <div className="flex items-start gap-3 px-5 py-4 border-b border-slate-200 shrink-0">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-[15px] font-semibold text-slate-900">{title}</h2>
              {badge}
            </div>
            {sub && <p className="mt-0.5 text-[12.5px] text-slate-500">{sub}</p>}
          </div>
          <button onClick={onClose} aria-label="Close" className="ml-auto p-1 rounded text-slate-500 hover:text-slate-900 hover:bg-slate-100">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto p-5">{children}</div>
        {footer && <div className="shrink-0 flex flex-wrap items-center gap-2 px-5 py-3 border-t border-slate-200">{footer}</div>}
      </div>
    </div>
  );
}

// The red mark on anything that can't work yet, with what's missing
export function NotWorking({ names, short }: { names: string[]; short?: boolean }) {
  if (!names.length) return null;
  const text = `${names.slice(0, 3).join(', ')}${names.length > 3 ? ` +${names.length - 3}` : ''} not connected`;
  return (
    <span title={`Not working: ${names.join(', ')} ${names.length === 1 ? 'isn’t' : 'aren’t'} connected. Connect ${names.length === 1 ? 'it' : 'them'} in Connections.`} className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 text-[10.5px] font-semibold text-rose-700 ring-1 ring-rose-200">
      <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
      {short ? 'Not working' : `Not working · ${text}`}
    </span>
  );
}
