import React from 'react';
import { ArrowRight, ChevronLeft, ChevronRight, Clock, FileText, LogOut } from 'lucide-react';

/**
 * A test or job simulation on the desktop: everything for the test sits on one glass pane at the bottom of the screen,
 * off the taskbar (user, 2026-12-12): the whole test's clock, < [current question and its own clock] >, Next, then
 * Brief, Submit and Exit. A job simulation's timed parts count as questions.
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
  clock: string;
  clockTitle: string;
  clockLow?: boolean;
}> = ({ items, current, forward, clock, clockTitle, clockLow }) => {
  const prev = (() => {
    for (let i = current - 1; i >= 0; i--) if (!items[i].disabled) return items[i];
    return null;
  })();
  const next = items[current + 1] && !items[current + 1].disabled ? items[current + 1] : null;
  const it = items[current];
  const arrow = 'w-7 h-8 shrink-0 grid place-items-center rounded-md text-slate-700 hover:bg-white/70 disabled:opacity-30 disabled:hover:bg-transparent';
  return (
    <div className="flex items-center gap-1.5 min-w-0" data-ref="question-nav">
      <span className={`h-8 px-2 shrink-0 rounded-lg bg-white/70 border border-white/80 inline-flex items-center gap-1 text-xs font-mono tabular-nums font-semibold ${clockLow ? 'text-rose-600' : 'text-slate-900'}`} title={clockTitle}>
        <Clock className="w-3.5 h-3.5 text-indigo-500" />
        {clock}
      </span>
      <button onClick={() => prev?.onGo()} disabled={!prev} className={arrow} title={prev ? `Back to ${prev.num}. ${prev.title}` : 'This is the first'} aria-label="Previous question">
        <ChevronLeft className="w-4 h-4" />
      </button>
      {it && (
        <span className="shrink-0 flex items-center gap-1.5 text-xs" title={`${it.num}. ${it.title}`} aria-live="polite">
          <span className="truncate font-semibold text-slate-800 max-w-[18rem]">
            {it.num}. {it.title}
          </span>
          {it.timer && (
            <span className={`shrink-0 inline-flex items-center gap-0.5 font-mono font-semibold tabular-nums ${tones[it.timer.tone]}`} title="Time left for this question">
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

// Brief's specks of light, each with its own place, size and timing
const SPECKS = [
  { l: 12, s: 2, d: 2.6, delay: 0 },
  { l: 28, s: 1.5, d: 3.4, delay: 1.1 },
  { l: 44, s: 2.5, d: 2.9, delay: 0.5 },
  { l: 61, s: 1.5, d: 3.8, delay: 1.8 },
  { l: 75, s: 2, d: 3.1, delay: 0.8 },
  { l: 88, s: 1.5, d: 2.7, delay: 2.2 },
];

export const TestActions: React.FC<{
  onSubmit: () => void;
  // Not on the last question: Submit asks first
  confirmSubmit: boolean;
  submitting: boolean;
  onBrief?: () => void;
  briefOpen: boolean;
  onExit: () => void;
}> = ({ onSubmit, confirmSubmit, submitting, onBrief, briefOpen, onExit }) => (
  <div className="flex items-center gap-1.5 shrink-0" data-ref="test-actions">
    {onBrief && (
      <button onClick={onBrief} aria-pressed={briefOpen} className={`brief-btn h-8 px-3 rounded-md text-xs font-semibold text-white inline-flex items-center gap-1.5 ${briefOpen ? 'ring-2 ring-offset-1 ring-violet-400' : ''}`}>
        <span className="brief-specks" aria-hidden="true">
          {SPECKS.map((p, i) => (
            <i key={i} style={{ left: `${p.l}%`, width: p.s, height: p.s, animationDuration: `${p.d}s`, animationDelay: `${p.delay}s` }} />
          ))}
        </span>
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
    <button onClick={onExit} className="h-8 px-2 rounded-md text-xs font-medium text-slate-600 hover:bg-white/70 hover:text-slate-900 inline-flex items-center gap-1" title="Exit">
      <LogOut className="w-3.5 h-3.5" />
      Exit
    </button>
  </div>
);

// The glass pane itself: the questions and clocks, Next, then the test's buttons
export const TestPane: React.FC<React.ComponentProps<typeof QuestionNav> & React.ComponentProps<typeof TestActions>> = (p) => {
  const next = p.items[p.current + 1] && !p.items[p.current + 1].disabled ? p.items[p.current + 1] : null;
  const go = next ? next.onGo : p.forward?.run;
  return (
    <div className="holo-pane flex items-center gap-2 h-12 pl-2 pr-1.5 rounded-2xl" role="toolbar" aria-label="Test" data-ref="test-pane">
      <QuestionNav {...p} />
      <button
        onClick={() => go?.()}
        disabled={!go}
        className="h-8 px-3 shrink-0 rounded-lg bg-slate-900/85 hover:bg-slate-900 text-white text-xs font-semibold inline-flex items-center gap-1 disabled:opacity-30"
        title={next ? `On to ${next.num}. ${next.title}` : p.forward?.label ?? 'This is the last question'}
        data-ref="pane-next"
      >
        Next
        <ArrowRight className="w-3.5 h-3.5" />
      </button>
      <span className="w-px h-6 bg-white/60 shrink-0" aria-hidden="true" />
      <TestActions {...p} />
    </div>
  );
};
