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

// The mark on anything that can't work: a red circle with a white "!", saying what isn't connected on hover
export function NotWorking({ names, size = 16 }: { names: string[]; size?: number; short?: boolean }) {
  if (!names.length) return null;
  const why = `${names.join(', ')} ${names.length === 1 ? 'isn’t' : 'aren’t'} connected, so this can’t run. Connect ${names.length === 1 ? 'it' : 'them'} in Connections.`;
  return <AlertDot size={size} title={why} />;
}

export function AlertDot({ size = 16, title }: { size?: number; title: string }) {
  return (
    <span role="img" aria-label={title} title={title} className="inline-grid shrink-0 place-items-center rounded-full bg-rose-600 font-bold leading-none text-white" style={{ width: size, height: size, fontSize: Math.round(size * 0.7) }}>
      !
    </span>
  );
}
