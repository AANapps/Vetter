import React from 'react';
import { ChevronLeft, ChevronRight, Clock, Eye, FileText, LogOut } from 'lucide-react';

/**
 * A test or job simulation on the desktop: its controls sit in the desktop's taskbar, nothing floats over the apps
 * (user, 2026-12-12).
 * - Left: Exit, then < and > through the questions (a job simulation's timed parts count as questions), with the current
 *   one's number, name and its own clock.
 * - Right: the whole test's clock, Brief and Submit.
 */

export interface SimItem {
  key: string;
  num: string;
  title: string;
  done: boolean;
  // Not reached yet (a later part of the day)
  disabled?: boolean;
  // Its own clock (a timed part), shown while it's the current one
  timer?: { text: string; tone: 'normal' | 'low' | 'over' } | null;
  onGo: () => void;
}

const tones = { normal: 'text-slate-500', low: 'text-amber-600', over: 'text-rose-600' };

export const QuestionNav: React.FC<{
  items: SimItem[];
  current: number;
  // Past the current item when the next isn't reached yet (starting a job simulation's next part)
  forward?: { label: string; run: () => void };
  onExit: () => void;
  badge?: string;
}> = ({ items, current, forward, onExit, badge }) => {
  const prev = (() => {
    for (let i = current - 1; i >= 0; i--) if (!items[i].disabled) return items[i];
    return null;
  })();
  const next = items[current + 1] && !items[current + 1].disabled ? items[current + 1] : null;
  const it = items[current];
  const arrow = 'w-8 h-8 shrink-0 grid place-items-center rounded-md text-slate-600 hover:bg-white disabled:opacity-30 disabled:hover:bg-transparent';
  return (
    <div className="flex items-center gap-1 min-w-0" data-ref="question-nav">
      <button onClick={onExit} className="h-8 px-2 shrink-0 rounded-md text-xs font-medium text-slate-500 hover:bg-white hover:text-slate-900 inline-flex items-center gap-1" title="Exit">
        <LogOut className="w-3.5 h-3.5 -scale-x-100" />
        <span className="hidden xl:inline">Exit</span>
      </button>
      {badge && <span className="px-1.5 py-px rounded bg-amber-100 text-amber-800 text-[10px] font-bold uppercase tracking-wide shrink-0">{badge}</span>}
      <span className="h-5 w-px bg-slate-300 mx-0.5 shrink-0" aria-hidden="true" />
      <button onClick={() => prev?.onGo()} disabled={!prev} className={arrow} title={prev ? `Back to ${prev.num}. ${prev.title}` : 'This is the first'} aria-label="Previous question">
        <ChevronLeft className="w-4 h-4" />
      </button>
      {it && (
        <span className="min-w-0 flex items-center gap-1.5 text-xs" title={`${it.num}. ${it.title}`} aria-live="polite">
          <span className="shrink-0 h-6 min-w-6 px-1.5 rounded-full cx-bubble-on grid place-items-center font-semibold tabular-nums">{it.num}</span>
          <span className="truncate font-semibold text-slate-800 max-w-[14rem]">{it.title}</span>
          <span className="hidden lg:inline shrink-0 text-slate-400 tabular-nums">
            {current + 1}/{items.length}
          </span>
          {it.timer && (
            <span className={`shrink-0 inline-flex items-center gap-0.5 font-mono font-semibold tabular-nums ${tones[it.timer.tone]}`} title="Time left for this one">
              <Clock className="w-3 h-3" />
              {it.timer.text}
            </span>
          )}
        </span>
      )}
      <button
        onClick={() => (next ? next.onGo() : forward?.run())}
        disabled={!next && !forward}
        className={arrow}
        title={next ? `On to ${next.num}. ${next.title}` : forward?.label ?? 'This is the last'}
        aria-label={next ? 'Next question' : forward?.label ?? 'Next question'}
      >
        <ChevronRight className="w-4 h-4" />
      </button>
    </div>
  );
};

export const TestActions: React.FC<{
  clock: string;
  clockTitle: string;
  clockLow?: boolean;
  onSubmit: () => void;
  // Not on the last question: Submit asks first
  confirmSubmit: boolean;
  submitting: boolean;
  onBrief?: () => void;
  briefOpen: boolean;
  monitored: string;
}> = ({ clock, clockTitle, clockLow, onSubmit, confirmSubmit, submitting, onBrief, briefOpen, monitored }) => (
  <div className="flex items-center gap-1.5 shrink-0" data-ref="test-actions">
    <span className="w-6 h-8 grid place-items-center text-slate-400" title={monitored}>
      <Eye className="w-3.5 h-3.5" />
    </span>
    <span className={`h-8 px-2 rounded-md bg-white border border-slate-300 inline-flex items-center gap-1 text-xs font-mono tabular-nums font-semibold ${clockLow ? 'text-rose-600' : 'text-slate-900'}`} title={clockTitle}>
      <Clock className="w-3.5 h-3.5 text-indigo-500" />
      {clock}
    </span>
    {onBrief && (
      <button
        onClick={onBrief}
        aria-pressed={briefOpen}
        className={`h-8 px-2.5 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 border ${briefOpen ? 'bg-indigo-50 border-indigo-300 text-indigo-800' : 'bg-white border-slate-300 text-slate-700 hover:border-slate-400'}`}
      >
        <FileText className="w-3.5 h-3.5" />
        Brief
      </button>
    )}
    <button
      onClick={() => (!confirmSubmit || window.confirm('Submit now? You can’t change your answers afterwards.')) && onSubmit()}
      disabled={submitting}
      className="h-8 px-3 rounded-md bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold whitespace-nowrap"
    >
      {submitting ? 'Marking…' : 'Submit'}
    </button>
  </div>
);
