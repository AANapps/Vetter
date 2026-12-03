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

// An automation's or agent's checklist: every tool with its connection, then its set-up; problems first
export function Checklist({ items, onConnect, people, onAssign }: { items: { key: string; label: string; state: 'ok' | 'problem' | 'warning'; detail: string; tool?: string; stepId?: string }[]; onConnect?: () => void; people?: { id: string; name: string }[]; onAssign?: (stepId: string, personId: string) => void }) {
  if (!items.length) return null;
  const problems = items.filter((i) => i.state === 'problem').length;
  const warnings = items.filter((i) => i.state === 'warning').length;
  return (
    <section className="rounded-lg border border-slate-200 bg-white lg:sticky lg:top-0">
      <div className="flex items-center gap-2 border-b border-slate-100 px-3.5 py-2">
        <h3 className="text-[12.5px] font-semibold text-slate-900">Checklist</h3>
        <span className="text-[11.5px] text-slate-500">
          {problems ? `${problems} to fix` : 'Nothing to fix'}
          {warnings ? ` · ${warnings} to check` : ''}
        </span>
      </div>
      <ul className="divide-y divide-slate-100">
        {items.map((i) => (
          <li key={i.key} className="flex items-start gap-2 px-3 py-2 text-[12.5px]">
            {i.state === 'problem' ? (
              <AlertDot size={15} title="To fix" />
            ) : i.state === 'warning' ? (
              <span title="To check" className="inline-grid w-[15px] h-[15px] shrink-0 place-items-center rounded-full bg-amber-400 text-[10px] font-bold text-white">
                ?
              </span>
            ) : (
              <span title="OK" className="inline-grid w-[15px] h-[15px] shrink-0 place-items-center rounded-full bg-emerald-500 text-[10px] font-bold text-white">
                ✓
              </span>
            )}
            <span className="min-w-0 flex-1">
              <span className="block font-medium text-slate-900 break-words">{i.label}</span>
              <span className={`block text-[11.5px] leading-snug break-words ${i.state === 'problem' ? 'text-rose-700' : 'text-slate-500'}`}>{i.detail}</span>
              {i.stepId && onAssign && people && people.length > 0 && (
                <select
                  aria-label={`Who does ${i.label}`}
                  defaultValue=""
                  onChange={(e) => e.target.value && onAssign(i.stepId!, e.target.value)}
                  className="mt-1 w-full h-7 rounded-md border border-slate-200 bg-white px-1.5 text-[11.5px] text-slate-800"
                >
                  <option value="">Who does it?</option>
                  {people.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              )}
            </span>
            {i.state === 'problem' && i.tool && onConnect && (
              <button onClick={onConnect} className="shrink-0 rounded-md border border-slate-200 px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:border-slate-400">
                Connect
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
