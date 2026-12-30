import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { BatteryMedium, ChevronRight, Mail, Moon, Sun, Wifi, X } from 'lucide-react';
import { CaseFile } from '../../types';
import { DeskEmail } from '../../lib/desktop';
import { parseAddress } from '../../lib/emailTasks';
import { Avatar } from './shared';
import { FileIcon } from './AppIcon';

/**
 * The parts of the desktop that make it an everyday computer: the wallpaper, a right-click menu, snapping a window to
 * half the screen, notifications, the Recycle Bin, and room in a window's title bar for its app's own buttons.
 */

// Folded ribbons of light over deep blue, drawn here so it stays sharp at any size
export const Wallpaper: React.FC = () => (
  <svg className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs>
      <linearGradient id="wp-sky" x1="0" y1="0" x2="1" y2="1">
        <stop stopColor="#0a1a3c" />
        <stop offset=".55" stopColor="#14397a" />
        <stop offset="1" stopColor="#0c2350" />
      </linearGradient>
      <radialGradient id="wp-glow" cx=".62" cy=".62" r=".55">
        <stop stopColor="#4aa8ff" stopOpacity=".75" />
        <stop offset="1" stopColor="#1b4fa8" stopOpacity="0" />
      </radialGradient>
      {(
        [
          ['a', '#8fd3ff', '#1c62d6', '#0a2a78'],
          ['b', '#5fb4ff', '#2350c8', '#101f66'],
          ['c', '#b8a6ff', '#4a49d8', '#141f6e'],
          ['d', '#c9f0ff', '#3b8cf0', '#123a9a'],
        ] as const
      ).map(([k, x, y, z]) => (
        <linearGradient key={k} id={`wp-${k}`} x1="0" y1="0" x2="1" y2="1">
          <stop stopColor={x} />
          <stop offset=".45" stopColor={y} />
          <stop offset="1" stopColor={z} />
        </linearGradient>
      ))}
      <filter id="wp-soft" x="-20%" y="-20%" width="140%" height="140%">
        <feDropShadow dx="0" dy="18" stdDeviation="26" floodColor="#030b24" floodOpacity=".55" />
      </filter>
    </defs>
    <rect width="1600" height="900" fill="url(#wp-sky)" />
    <rect width="1600" height="900" fill="url(#wp-glow)" />
    <g filter="url(#wp-soft)">
      <path d="M560 980C520 700 700 520 930 470c250-54 420-190 470-420 140 190 120 470-70 620-190 150-420 130-560 330z" fill="url(#wp-b)" />
    </g>
    <g filter="url(#wp-soft)">
      <path d="M640 980c-20-240 130-400 330-430 260-40 470-140 620-370 60 260-40 520-260 630-190 95-330 60-440 190z" fill="url(#wp-a)" />
    </g>
    <g filter="url(#wp-soft)">
      <path d="M700 980c10-200 130-310 290-330 250-30 480-90 700-330 10 260-130 470-350 540-170 54-270 40-340 130z" fill="url(#wp-c)" />
    </g>
    <g filter="url(#wp-soft)">
      <path d="M770 980c30-150 130-230 260-240 230-18 450-60 680-250-30 230-190 390-390 430-130 26-200 20-250 70z" fill="url(#wp-d)" />
    </g>
  </svg>
);

// Where an app can put its own buttons: its window's title bar, as desktop software does
export const TitleBarSlot = React.createContext<HTMLElement | null>(null);
export const InTitleBar: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const at = React.useContext(TitleBarSlot);
  return at ? createPortal(children, at) : null;
};

export type SnapSide = 'left' | 'right' | 'full';
const SNAP: Record<SnapSide, { label: string; box: string }> = {
  left: { label: 'Left half', box: 'left-0 w-1/2' },
  right: { label: 'Right half', box: 'right-0 w-1/2' },
  full: { label: 'Full screen', box: 'inset-x-0' },
};

// Shown when the maximise button is hovered: where the window can go
export const SnapMenu: React.FC<{ onSnap: (s: SnapSide) => void }> = ({ onSnap }) => (
  <span className="hidden group-hover/snap:flex group-focus-within/snap:flex absolute right-0 top-full z-20 p-2 gap-2 rounded-lg bg-white shadow-2xl ring-1 ring-black/10" role="group" aria-label="Snap this window">
    {(['left', 'right', 'full'] as const).map((s) => (
      <button key={s} onClick={() => onSnap(s)} aria-label={SNAP[s].label} title={SNAP[s].label} className="relative w-16 h-10 rounded border border-slate-300 bg-slate-100 overflow-hidden hover:border-sky-500" data-ref={`snap-${s}`}>
        <span className={`absolute inset-y-0 m-0.5 rounded-sm bg-sky-500/70 ${SNAP[s].box}`} />
      </button>
    ))}
  </span>
);

export const SnapPreview: React.FC<{ side: SnapSide }> = ({ side }) => (
  <div className={`absolute inset-y-0 z-[59] p-2 pointer-events-none ${SNAP[side].box}`}>
    <div className="w-full h-full rounded-lg bg-white/25 border border-white/60 backdrop-blur-sm" />
  </div>
);

export interface MenuItem {
  label: string;
  onPick: () => void;
  ticked?: boolean;
  line?: boolean;
}

// Closes on a click elsewhere or Escape
const useDismiss = (onClose: () => void) => {
  const ref = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const down = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && !(e.target as HTMLElement).closest?.('[data-keeps-open]') && close.current();
    const key = (e: KeyboardEvent) => e.key === 'Escape' && close.current();
    document.addEventListener('pointerdown', down, true);
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('pointerdown', down, true);
      document.removeEventListener('keydown', key);
    };
  }, []);
  return ref;
};

export const ContextMenu: React.FC<{ x: number; y: number; items: MenuItem[]; onClose: () => void }> = ({ x, y, items, onClose }) => {
  const ref = useDismiss(onClose);
  return (
    <div ref={ref} role="menu" style={{ left: x, top: y }} className="theme-light absolute z-[74] w-56 p-1 rounded-lg bg-white/95 backdrop-blur-xl shadow-2xl ring-1 ring-black/10 text-[13px] text-slate-800" data-ref="desk-menu">
      {items.map((it) => (
        <React.Fragment key={it.label}>
          {it.line && <div className="h-px bg-slate-200 my-1" />}
          <button role="menuitem" onClick={() => (it.onPick(), onClose())} className="w-full h-8 px-3 flex items-center rounded hover:bg-slate-100 text-left">
            <span className="w-5 text-sky-700">{it.ticked ? '•' : ''}</span>
            {it.label}
          </button>
        </React.Fragment>
      ))}
    </div>
  );
};

// The notifications panel: the emails not read yet, newest first
export const NotificationPanel: React.FC<{ unread: DeskEmail[]; time: string; day: string; onOpen: (id: string) => void; onClose: () => void }> = ({ unread, time, day, onOpen, onClose }) => {
  const ref = useDismiss(onClose);
  return (
    <div ref={ref} role="dialog" aria-label="Notifications" className="theme-light absolute right-2 bottom-2 z-[73] w-[min(360px,calc(100%-1rem))] max-h-[calc(100%-1rem)] flex flex-col rounded-xl bg-[#f3f3f3]/95 backdrop-blur-xl shadow-2xl ring-1 ring-black/10 text-slate-800 select-text" data-ref="notifications">
      <div className="px-4 pt-3 pb-2 flex items-baseline gap-2">
        <span className="text-sm font-semibold">Notifications</span>
        <span className="ml-auto text-xs text-slate-500">
          {day} {time}
        </span>
      </div>
      <div className="min-h-0 overflow-y-auto px-2 pb-2 space-y-1">
        {unread.length === 0 && <p className="px-3 py-8 text-center text-xs text-slate-500">No new notifications</p>}
        {unread.map((m) => (
          <button key={m.id} onClick={() => onOpen(m.id)} className="w-full text-left p-3 rounded-lg bg-white hover:bg-sky-50 ring-1 ring-black/5">
            <span className="flex items-center gap-1.5 text-[11px] text-slate-500">
              <Mail className="w-3 h-3" />
              Mail
              <span className="ml-auto">{m.date}</span>
            </span>
            <span className="mt-1.5 flex gap-2.5">
              <Avatar name={parseAddress(m.from).name || m.from} size={30} />
              <span className="min-w-0">
                <span className="block text-xs font-semibold truncate">{parseAddress(m.from).name || m.from}</span>
                <span className="block text-xs truncate">{m.subject}</span>
                <span className="block text-xs text-slate-500 truncate">{m.body.replace(/\s+/g, ' ')}</span>
              </span>
            </span>
          </button>
        ))}
      </div>
    </div>
  );
};

// Quick settings, from the taskbar's Wi-Fi and battery: brightness and the warmer night light change the whole screen
export const QuickSettings: React.FC<{ company: string; bright: number; onBright: (n: number) => void; night: boolean; onNight: () => void; battery: number; onClose: () => void }> = ({ company, bright, onBright, night, onNight, battery, onClose }) => {
  const ref = useDismiss(onClose);
  return (
    <div ref={ref} role="dialog" aria-label="Quick settings" className="theme-light absolute right-2 bottom-2 z-[73] w-[min(320px,calc(100%-1rem))] rounded-xl bg-[#f3f3f3]/95 backdrop-blur-xl shadow-2xl ring-1 ring-black/10 text-slate-800 text-xs p-4 space-y-4" data-ref="quick-settings">
      <div className="grid grid-cols-2 gap-2">
        <div className="h-14 px-3 rounded-lg bg-[#005fb8] text-white flex items-center gap-2.5">
          <Wifi className="w-4 h-4 shrink-0" />
          <span className="min-w-0"><span className="block font-semibold truncate">{company}</span><span className="block opacity-80">Connected</span></span>
        </div>
        <button onClick={onNight} aria-pressed={night} className={`h-14 px-3 rounded-lg flex items-center gap-2.5 text-left ${night ? 'bg-[#005fb8] text-white' : 'bg-white ring-1 ring-black/5 hover:bg-slate-50'}`}>
          <Moon className="w-4 h-4 shrink-0" />
          <span><span className="block font-semibold">Night light</span><span className="block opacity-80">{night ? 'On' : 'Off'}</span></span>
        </button>
      </div>
      <label className="flex items-center gap-3">
        <Sun className="w-4 h-4" />
        <input type="range" min={30} max={100} value={bright} onChange={(e) => onBright(Number(e.target.value))} aria-label="Brightness" className="flex-1 accent-[#005fb8]" />
        <span className="w-8 text-right tabular-nums">{bright}%</span>
      </label>
      <div className="pt-3 border-t border-black/10 flex items-center gap-2">
        <BatteryMedium className="w-4 h-4" />
        {battery}%
      </div>
    </div>
  );
};

// What the candidate deleted from Files this session, which can be put back
export const RecycleBin: React.FC<{ files: CaseFile[]; onRestore: (f: CaseFile) => void; onClose: () => void }> = ({ files, onRestore, onClose }) => (
  <div role="dialog" aria-label="Recycle Bin" className="theme-light absolute left-28 top-10 z-[58] w-[min(520px,calc(100%-8rem))] rounded-lg bg-white shadow-2xl ring-1 ring-black/15 overflow-hidden text-slate-800 select-text">
    <div className="h-9 pl-3 flex items-center text-xs bg-[#f3f3f3]">
      Recycle Bin
      <button onClick={onClose} aria-label="Close Recycle Bin" className="ml-auto w-11 h-full grid place-items-center hover:bg-rose-600 hover:text-white">
        <X className="w-4 h-4" />
      </button>
    </div>
    <div className="min-h-[180px] max-h-[50vh] overflow-y-auto p-2">
      {files.length === 0 && <p className="py-16 text-center text-xs text-slate-500">This folder is empty.</p>}
      {files.map((f) => (
        <div key={f.name} className="h-10 px-2 flex items-center gap-2.5 text-xs rounded hover:bg-slate-50">
          <FileIcon name={f.name} size={24} />
          <span className="flex-1 truncate">{f.name}</span>
          <button onClick={() => onRestore(f)} className="h-7 px-2.5 rounded border border-slate-300 hover:bg-white flex items-center gap-1">
            Restore
            <ChevronRight className="w-3 h-3" />
          </button>
        </div>
      ))}
    </div>
  </div>
);

// Which window edges are being pulled: n, s, e, w or a corner
export const EDGES: { edge: string; className: string }[] = [
  { edge: 'n', className: 'top-0 inset-x-2 h-1 cursor-ns-resize' },
  { edge: 's', className: 'bottom-0 inset-x-2 h-1.5 cursor-ns-resize' },
  { edge: 'w', className: 'left-0 inset-y-2 w-1 cursor-ew-resize' },
  { edge: 'e', className: 'right-0 inset-y-2 w-1.5 cursor-ew-resize' },
  { edge: 'nw', className: 'left-0 top-0 w-2.5 h-2.5 cursor-nwse-resize' },
  { edge: 'ne', className: 'right-0 top-0 w-2 h-2 cursor-nesw-resize' },
  { edge: 'sw', className: 'left-0 bottom-0 w-3 h-3 cursor-nesw-resize' },
  { edge: 'se', className: 'right-0 bottom-0 w-3.5 h-3.5 cursor-nwse-resize' },
];

