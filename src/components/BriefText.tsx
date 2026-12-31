import React from 'react';
import { BriefPlace, readBrief } from '../lib/brief';

// What people know an app as, beside the desktop's own name for it
const LIKE: Record<string, string> = { sheet: 'like Excel', bi: 'like Power BI', docs: 'like Word', sql: 'SQL' };

const Rich: React.FC<{ text: string }> = ({ text }) => (
  <>{text.split(/\*\*(.+?)\*\*/g).map((x, i) => (i % 2 ? <strong key={i} className="font-semibold text-slate-900">{x}</strong> : x))}</>
);

/** A part's brief as numbered steps: a bold title, where to do it (press to open that app) and what to do. */
export const BriefText: React.FC<{
  brief: string;
  apps: string[];
  info: (app: string) => { label: string; Icon: React.ComponentType<{ className?: string }>; tint: string };
  // The briefing: paragraphs and "Your tools: …" lines rather than steps
  intro?: boolean;
  onOpen?: (app: string) => void;
}> = ({ brief, apps, info, intro, onOpen }) => {
  const parts = readBrief(brief, apps, Object.fromEntries(apps.map((a) => [a, info(a).label])), intro);
  const where = (places: BriefPlace[]) =>
    places.length > 0 && (
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[11px] font-semibold text-slate-500">Where:</span>
        {places.map((p) => {
          const { label, Icon, tint } = info(p.app);
          const inside = (
            <>
              <span className={`w-4 h-4 rounded-[3px] grid place-items-center text-white ${tint}`}><Icon className="w-2.5 h-2.5" /></span>
              <span className="font-semibold text-slate-800">{label}</span>
              {LIKE[p.app] && <span className="text-slate-500">({LIKE[p.app]})</span>}
              {p.at && <span className="text-slate-700">› {p.at}</span>}
            </>
          );
          const look = 'inline-flex items-center gap-1 min-h-6 px-1.5 rounded border border-slate-200 bg-slate-50 text-[11.5px]';
          return onOpen ? (
            <button key={p.app + p.at} onClick={() => onOpen(p.app)} title={`Open ${label}`} className={`${look} hover:bg-white hover:border-slate-400`} data-ref="brief-where">{inside}</button>
          ) : (
            <span key={p.app + p.at} className={look}>{inside}</span>
          );
        })}
      </div>
    );
  return (
    <div className={`${intro ? 'space-y-2.5 text-sm' : 'space-y-3.5 text-[13.5px]'} leading-relaxed text-slate-700`}>
      {parts.map((p, i) =>
        p.kind === 'fact' ? (
          <p key={i}><strong className="font-semibold text-slate-900">{p.label}:</strong> <Rich text={p.text} /></p>
        ) : p.kind === 'text' ? (
          <div key={i} className="space-y-1.5"><p><Rich text={p.text} /></p>{where(p.places)}</div>
        ) : (
          <section key={i} className="flex gap-3">
            <span className="shrink-0 w-6 h-6 rounded-full grid place-items-center bg-indigo-50 text-indigo-700 text-xs font-bold">{p.n}</span>
            <div className="min-w-0 flex-1 space-y-1.5">
              {p.title && <h4 className="text-[14.5px] font-bold text-slate-900 leading-6">{p.title}</h4>}
              {where(p.places)}
              {p.text && <p><Rich text={p.text} /></p>}
              {p.bullets.length > 0 && <ul className="space-y-1 list-disc pl-4 marker:text-slate-400">{p.bullets.map((b, j) => <li key={j}><Rich text={b} /></li>)}</ul>}
            </div>
          </section>
        )
      )}
    </div>
  );
};
