import React, { useEffect, useRef, useState } from 'react';
import { Check } from 'lucide-react';

/**
 * Save buttons (user, 2026-12-21): after a click the label gives way to a spinning circle, then a tick, so people see
 * the save happen. The button keeps its width while it spins. useSave runs the save: at least a short spin even when
 * the save itself is instant, a tick, then `done` (e.g. close the editor) or back to the label.
 */

export type SaveState = 'idle' | 'saving' | 'saved';

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function useSave() {
  const [state, setState] = useState<SaveState>('idle');
  const busy = useRef(false);
  const live = useRef(true);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
      clearTimeout(timer.current);
    };
  }, []);
  // Resolves true once saved; a save that throws goes back to the label and passes the error on
  const run = async (work?: () => unknown, done?: () => void): Promise<boolean> => {
    if (busy.current) return false;
    busy.current = true;
    clearTimeout(timer.current);
    setState('saving');
    try {
      await Promise.all([work?.(), wait(550)]);
    } catch (err) {
      busy.current = false;
      if (live.current) setState('idle');
      throw err;
    }
    if (live.current) setState('saved');
    if (done) {
      await wait(450);
      busy.current = false;
      done();
    } else {
      busy.current = false;
      timer.current = setTimeout(() => live.current && setState('idle'), 1600);
    }
    return true;
  };
  return { state, run, saving: state === 'saving' };
}

export const Spinner: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <span aria-hidden className={`inline-block rounded-full border-2 border-current border-t-transparent animate-spin ${className}`} />
);

export const SaveButton: React.FC<React.ButtonHTMLAttributes<HTMLButtonElement> & { state?: SaveState }> = ({
  state = 'idle',
  children,
  className = '',
  disabled,
  ...rest
}) => (
  <button {...rest} disabled={disabled || state !== 'idle'} aria-busy={state === 'saving'} className={`relative ${className} ${state !== 'idle' ? '!opacity-100 !cursor-default' : ''}`}>
    <span className={state === 'idle' ? '' : 'invisible'}>{children}</span>
    {state !== 'idle' && (
      <span className="absolute inset-0 grid place-items-center" role="status">
        {state === 'saving' ? <Spinner /> : <Check className="w-4 h-4 save-tick" strokeWidth={3} />}
        <span className="sr-only">{state === 'saving' ? 'Saving…' : 'Saved'}</span>
      </span>
    )}
  </button>
);
