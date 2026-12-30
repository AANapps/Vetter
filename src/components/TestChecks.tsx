import React, { useEffect, useRef, useState } from 'react';
import { ClipboardCheck, Clock, Columns2, Camera, Loader2, Maximize, Monitor, PanelsTopLeft } from 'lucide-react';
import { DoneMark } from './icons';
import { ScreenCheck, checkScreens } from '../lib/integrity';
import { fullscreenEnabled } from '../lib/fullscreen';

/**
 * The checks page before a test (user, 2026-12-30). Three need the candidate to press Allow: counting screens (the
 * browser asks too), full screen, and noticing when they leave the test. The rest need no permission, so they're on
 * already. What they do during the test is in lib/integrity.ts.
 */
export type ChecksMode = 'required' | 'optional';
type Outcome = 'todo' | 'ok' | 'unavailable' | 'problem';

export function useTestChecks() {
  const [screen, setScreen] = useState<ScreenCheck | null>(null);
  // The checks being run now: each turns for a second before its tick (user, 2026-12-30)
  const [busy, setBusy] = useState<string[]>([]);
  const [full, setFull] = useState<Outcome>(() => (fullscreenEnabled() ? 'todo' : 'unavailable'));
  const [tabs, setTabs] = useState<Outcome>('todo');
  const details = screen?.details;

  // A screen plugged in or taken away after they allowed it: counted again at once
  useEffect(() => {
    if (!details) return;
    const again = () => setScreen({ state: details.screens.length > 1 ? 'more' : 'one', count: details.screens.length, details });
    details.addEventListener('screenschange', again);
    return () => details.removeEventListener('screenschange', again);
  }, [details]);

  const live = useRef(true);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);

  const run = async <T,>(id: string, check: () => T | Promise<T>, done: (found: T) => void) => {
    setBusy((b) => [...b, id]);
    const [found] = await Promise.all([check(), new Promise((r) => setTimeout(r, 1000))]);
    if (!live.current) return;
    done(found);
    setBusy((b) => b.filter((x) => x !== id));
  };
  const allowScreens = () => run('screens', checkScreens, setScreen);
  // Agreed to here; the screen only fills once they press Begin (user, 2026-12-30)
  const allowFull = () => run('fullscreen', () => 'ok' as const, setFull);
  const allowTabs = () => run('tabs', () => 'ok' as const, setTabs);
  const screens: Outcome = !screen ? 'todo' : screen.state === 'one' ? 'ok' : screen.state === 'unavailable' ? 'unavailable' : 'problem';
  const passed = [screens, full, tabs].every((o) => o === 'ok' || o === 'unavailable');
  return { screen, screens, busy, full, tabs, passed, allowScreens, allowFull, allowTabs };
}

export type TestChecksState = ReturnType<typeof useTestChecks>;

export const screenProblem = (s: ScreenCheck | null): string | undefined =>
  s?.state === 'more'
    ? `${s.count ?? 'More than one'} screens found. Disconnect the extra ${s.count === 2 ? 'one' : 'ones'}, or set your computer to show on one screen only, then check again.`
    : s?.state === 'blocked'
      ? 'Your browser is blocking this. Click the icon beside the web address, allow “Window management”, then check again.'
      : s?.state === 'dismissed'
        ? 'Permission wasn’t given. Press Check again and choose Allow when your browser asks.'
        : undefined;

const ALWAYS_ON = [
  { icon: ClipboardCheck, title: 'Copy and paste', body: 'Copying, cutting and pasting. Text pasted from outside the test counts heavily against you.' },
  { icon: Camera, title: 'Screenshots and right-clicks', body: 'Screenshot keys, and opening the right-click menu.' },
  { icon: Columns2, title: 'Window size', body: 'Resizing the window, or leaving room for something beside it.' },
  { icon: Clock, title: 'Typing and inactivity', body: 'Long stretches with no activity, and whether an answer is typed or arrives all at once.' },
];

const Tick: React.FC<{ on: boolean }> = ({ on }) =>
  on ? <DoneMark className="w-6 h-6 text-indigo-600 shrink-0" /> : <span aria-hidden="true" className="w-6 h-6 rounded-full border-2 border-slate-300 shrink-0" />;

const AllowRow: React.FC<{
  id: string;
  icon: React.ElementType;
  title: string;
  body: string;
  outcome: Outcome;
  problem?: string;
  unavailable?: string;
  busy?: boolean;
  onAllow: () => void;
}> = ({ id, icon: Icon, title, body, outcome, problem, unavailable, busy, onAllow }) => (
  <li className="p-4 flex flex-wrap sm:flex-nowrap items-start gap-3" data-ref={`check-${id}`} data-state={outcome}>
    {busy ? <Loader2 className="w-6 h-6 text-indigo-600 shrink-0 animate-spin" data-ref={`checking-${id}`} /> : <Tick on={outcome === 'ok'} />}
    <div className="min-w-0 flex-1 basis-60">
      <div className="font-semibold text-slate-900 flex items-center gap-2">
        <Icon className="w-4 h-4 text-slate-500" />
        {title}
      </div>
      <p className="text-[13px] text-slate-600">{body}</p>
      <div aria-live="polite">
        {outcome === 'problem' && !busy && problem && <p className="mt-1 text-[13px] font-medium text-rose-700">{problem}</p>}
        {outcome === 'unavailable' && unavailable && <p className="mt-1 text-[13px] text-slate-500">{unavailable}</p>}
      </div>
    </div>
    {outcome === 'ok' ? (
      <span className="shrink-0 h-9 inline-flex items-center text-xs font-semibold text-indigo-700">Allowed</span>
    ) : outcome === 'unavailable' ? (
      <span className="shrink-0 h-9 inline-flex items-center text-xs font-medium text-slate-500">Not needed</span>
    ) : (
      <button
        onClick={onAllow}
        disabled={busy}
        aria-label={`${outcome === 'problem' ? 'Check again' : 'Allow'}: ${title}`}
        className="shrink-0 h-9 px-4 rounded-full bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-xs font-semibold"
      >
        {busy ? 'Checking…' : outcome === 'problem' ? 'Check again' : 'Allow'}
      </button>
    )}
  </li>
);

export const TestChecks: React.FC<{ checks: TestChecksState; mode: ChecksMode }> = ({ checks: c, mode }) => (
  <>
    <p>
      These keep the test fair for everyone. They run from when you begin until you submit.
    </p>
    {mode === 'optional' && (
      <p role="note" className="rounded-xl border border-indigo-200 bg-indigo-50/60 p-4 text-slate-800">
        Candidates have to allow the first three to go on. Here you can skip them.
      </p>
    )}
    <section>
      <h2 className="text-sm font-bold text-slate-900">Allow these to continue</h2>
      <ul className="mt-2 border border-slate-200 rounded-xl divide-y divide-slate-200">
        <AllowRow
          id="screens"
          icon={Monitor}
          title="One screen"
          body="Looks for extra monitors now and during the test. Your browser will ask you to allow it."
          outcome={c.screens}
          problem={screenProblem(c.screen)}
          unavailable="This browser can’t count screens. Use one screen only."
          busy={c.busy.includes('screens')}
          onAllow={c.allowScreens}
        />
        <AllowRow
          id="fullscreen"
          icon={Maximize}
          title="Full screen"
          body="Your screen fills when you begin. Each time you leave full screen is recorded, with how long for."
          outcome={c.full}
          unavailable="This browser doesn’t have full screen."
          busy={c.busy.includes('fullscreen')}
          onAllow={c.allowFull}
        />
        <AllowRow
          id="tabs"
          icon={PanelsTopLeft}
          title="Tab and window changes"
          body="Each switch to another tab, window or app is recorded, with how long you were away."
          outcome={c.tabs}
          busy={c.busy.includes('tabs')}
          onAllow={c.allowTabs}
        />
      </ul>
    </section>
    <section>
      <h2 className="text-sm font-bold text-slate-900">On automatically</h2>
      <ul className="mt-2 border border-slate-200 rounded-xl divide-y divide-slate-200">
        {ALWAYS_ON.map(({ icon: Icon, title, body }) => (
          <li key={title} className="p-4 flex items-start gap-3">
            <Tick on />
            <div className="min-w-0 flex-1">
              <div className="font-semibold text-slate-900 flex items-center gap-2">
                <Icon className="w-4 h-4 text-slate-500" />
                {title}
              </div>
              <p className="text-[13px] text-slate-600">{body}</p>
            </div>
            <span className="shrink-0 text-xs font-semibold text-indigo-700">On</span>
          </li>
        ))}
      </ul>
    </section>
  </>
);
