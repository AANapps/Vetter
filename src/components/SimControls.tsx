import React, { useRef, useState } from 'react';
import { ArrowRight, Check, ChevronLeft, ChevronRight, Clock, Eye, FileText, GripVertical, LogOut, Maximize2, Minus } from 'lucide-react';

/**
 * A test or job simulation on the desktop: one small floating panel, dragged anywhere and minimised, instead of the
 * bars along the top (user, 2026-12-12).
 * - Open: one row with the questions (and a job simulation's parts) as numbered bubbles, prev and next either side;
 *   only the current one shows its name, with its own clock when it has one, and Brief.
 * - Minimised: the test's clock, Next, Brief and Submit.
 */

export interface SimItem {
  key: string;
  num: string;
  title: string;
  done: boolean;
  // Not reached yet (a later part of the day)
  disabled?: boolean;
  // Its own clock (a timed part), shown on it while it's the current one
  timer?: { text: string; tone: 'normal' | 'low' | 'over' } | null;
  onGo: () => void;
}

const PAGE = 5;

export const SimControls: React.FC<{
  items: SimItem[];
  current: number;
  // Moving past the current item when the next isn't reached yet (starting a job simulation's next part)
  forward?: { label: string; run: () => void };
  clock: string;
  clockTitle: string;
  clockLow?: boolean;
  onNext?: () => void;
  onSubmit: () => void;
  submitting: boolean;
  onBrief?: () => void;
  briefOpen: boolean;
  onExit: () => void;
  monitored: string;
  badge?: string;
}> = ({ items, current, forward, clock, clockTitle, clockLow, onNext, onSubmit, submitting, onBrief, briefOpen, onExit, monitored, badge }) => {
  const [mini, setMini] = useState(false);
  // Offset from where it starts (top middle of the screen)
  const [off, setOff] = useState({ x: 0, y: 0 });
  const box = useRef<HTMLDivElement>(null);

  const drag = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest('button')) return;
    e.preventDefault();
    const start = { x: e.clientX - off.x, y: e.clientY - off.y };
    const rect = box.current?.getBoundingClientRect();
    const home = rect ? { left: rect.left - off.x, top: rect.top - off.y, w: rect.width, h: rect.height } : null;
    const move = (ev: PointerEvent) => {
      let x = ev.clientX - start.x;
      let y = ev.clientY - start.y;
      // Kept on the screen
      if (home) {
        x = Math.max(-home.left, Math.min(window.innerWidth - home.w - home.left, x));
        y = Math.max(-home.top, Math.min(window.innerHeight - home.h - home.top, y));
      }
      setOff({ x, y });
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  const prev = (() => {
    for (let i = current - 1; i >= 0; i--) if (!items[i].disabled) return items[i];
    return null;
  })();
  const nextItem = items[current + 1] && !items[current + 1].disabled ? items[current + 1] : null;

  // A page of bubbles around the current one
  const first = Math.max(0, Math.min(current - Math.floor(PAGE / 2), items.length - PAGE));
  const shown = items.slice(first, first + PAGE);

  const submit = () => {
    if (current < items.length - 1 && !window.confirm('Submit now? You can’t change your answers afterwards.')) return;
    onSubmit();
  };

  const iconBtn = 'w-7 h-7 shrink-0 grid place-items-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-30 disabled:hover:bg-transparent';
  const tone = (t: 'normal' | 'low' | 'over') => (t === 'over' ? 'text-rose-200' : t === 'low' ? 'text-amber-200' : 'text-white/80');

  return (
    <div
      ref={box}
      role="toolbar"
      aria-label="Test controls"
      className="fixed top-2 left-1/2 z-[96] max-w-[calc(100vw-1rem)] flex items-center gap-1 h-11 pl-1 pr-1.5 rounded-xl bg-white/95 backdrop-blur shadow-2xl ring-1 ring-slate-900/10 text-xs text-slate-700 select-none"
      style={{ transform: `translate(calc(-50% + ${off.x}px), ${off.y}px)` }}
      data-ref="sim-controls"
    >
      <span onPointerDown={drag} className="h-full w-5 grid place-items-center cursor-move touch-none text-slate-300 hover:text-slate-500" title="Drag to move">
        <GripVertical className="w-4 h-4" />
      </span>
      <button onClick={onExit} className={iconBtn} title="Exit" aria-label="Exit">
        <LogOut className="w-3.5 h-3.5 -scale-x-100" />
      </button>
      {badge && <span className="px-1.5 py-px rounded bg-amber-100 text-amber-800 text-[10px] font-bold uppercase tracking-wide shrink-0">{badge}</span>}

      {mini ? (
        <>
          <span className={`h-8 px-2.5 rounded-lg bg-slate-50 border border-slate-200 inline-flex items-center gap-1.5 font-mono tabular-nums font-semibold ${clockLow ? 'text-rose-600' : 'text-slate-900'}`} title={clockTitle}>
            <Clock className="w-3.5 h-3.5 text-indigo-500" />
            {clock}
          </span>
          {onNext && (
            <button onClick={onNext} className="btn-shine h-8 px-3 rounded-lg text-white font-semibold inline-flex items-center gap-1 whitespace-nowrap">
              Next
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </>
      ) : (
        <div className="flex items-center gap-1 min-w-0" aria-label="Questions">
          <button onClick={() => prev?.onGo()} disabled={!prev} className={iconBtn} title={prev ? `Back to ${prev.num}` : 'This is the first'} aria-label="Previous question">
            <ChevronLeft className="w-4 h-4" />
          </button>
          {first > 0 && <span className="text-slate-400 px-0.5">…</span>}
          {shown.map((it) => {
            const i = items.indexOf(it);
            const on = i === current;
            return (
              <button
                key={it.key}
                onClick={() => !on && it.onGo()}
                disabled={it.disabled}
                aria-current={on ? 'step' : undefined}
                title={it.disabled ? `${it.num}. ${it.title} (not reached yet)` : `${it.num}. ${it.title}`}
                className={`shrink-0 h-7 min-w-7 px-2 rounded-full inline-flex items-center justify-center gap-1 font-semibold tabular-nums transition-colors disabled:cursor-default ${
                  on ? 'cx-bubble-on max-w-[16rem]' : it.done ? 'bg-emerald-700 text-white hover:bg-emerald-800' : it.disabled ? 'bg-slate-50 text-slate-300' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {it.done && !on && <Check className="w-3 h-3" strokeWidth={3} />}
                {it.num}
                {on && <span className="truncate font-medium">{it.title}</span>}
                {on && it.timer && (
                  <span className={`ml-0.5 inline-flex items-center gap-0.5 font-mono ${tone(it.timer.tone)}`} title="Time left for this one">
                    <Clock className="w-3 h-3" />
                    {it.timer.text}
                  </span>
                )}
              </button>
            );
          })}
          {first + PAGE < items.length && <span className="text-slate-400 px-0.5">…</span>}
          <button
            onClick={() => (nextItem ? nextItem.onGo() : forward?.run())}
            disabled={!nextItem && !forward}
            className={iconBtn}
            title={nextItem ? `On to ${nextItem.num}` : forward?.label ?? 'This is the last'}
            aria-label={nextItem ? 'Next question' : forward?.label ?? 'Next question'}
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      )}

      {onBrief && (
        <button
          onClick={onBrief}
          aria-pressed={briefOpen}
          className={`h-8 px-2.5 rounded-lg font-semibold inline-flex items-center gap-1.5 border ${briefOpen ? 'bg-indigo-50 border-indigo-200 text-indigo-800' : 'border-slate-200 hover:bg-slate-50'}`}
        >
          <FileText className="w-3.5 h-3.5" />
          Brief
        </button>
      )}
      {mini && (
        <button onClick={submit} disabled={submitting} className="h-8 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-semibold whitespace-nowrap">
          {submitting ? 'Marking…' : 'Submit'}
        </button>
      )}
      <span className="w-6 h-7 grid place-items-center text-slate-400 shrink-0" title={monitored}>
        <Eye className="w-3.5 h-3.5" />
      </span>
      <button onClick={() => setMini(!mini)} className={iconBtn} title={mini ? 'Show the questions' : 'Minimise'} aria-label={mini ? 'Expand' : 'Minimise'} aria-expanded={!mini}>
        {mini ? <Maximize2 className="w-3.5 h-3.5" /> : <Minus className="w-4 h-4" />}
      </button>
    </div>
  );
};
