import React, { useEffect, useRef, useState } from 'react';
import { CorpraxLoader } from '../Pulse';

/**
 * Joining the Corprax desktop (user, 2026-12-30): a short connecting screen the first time a test opens a desktop
 * (a job simulation connects during its countdown instead, TestIntro.tsx), and a
 * card on its home screen with how strong the connection is, under every window.
 */
export const CONNECT_MS = 2800;

export const ConnectingDesktop: React.FC<{ onDone: () => void }> = ({ onDone }) => {
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    const t = setTimeout(() => done.current(), CONNECT_MS);
    return () => clearTimeout(t);
  }, []);
  return (
    <div className="fixed inset-0 z-50 bg-white flex flex-col items-center justify-center gap-7 text-center px-6" role="status" data-ref="connecting-desktop">
      <CorpraxLoader label="Connecting" />
      <div>
        <p className="text-xl font-semibold text-slate-900">Connecting to Corprax desktop…</p>
        <p className="mt-1.5 text-sm text-slate-500">Your time isn&rsquo;t running while this connects.</p>
      </div>
    </div>
  );
};

// 0 offline to 4 strong, by how long a small request to Corprax takes to come back
export const strengthOf = (ms: number | null) => (ms === null ? 0 : ms < 250 ? 4 : ms < 600 ? 3 : ms < 1500 ? 2 : 1);
const LABELS = ['Offline', 'Weak', 'Fair', 'Good', 'Strong'];
const TONES = ['bg-rose-400', 'bg-rose-400', 'bg-amber-300', 'bg-emerald-400', 'bg-emerald-400'];
const EVERY_MS = 20_000;

export const ConnectionCard: React.FC = () => {
  const [level, setLevel] = useState<number | null>(null);
  useEffect(() => {
    let live = true;
    const check = async () => {
      if (document.hidden) return;
      if (!navigator.onLine) return setLevel(0);
      const stop = new AbortController();
      const timer = setTimeout(() => stop.abort(), 8000);
      const from = performance.now();
      const ms = await fetch('/', { method: 'HEAD', cache: 'no-store', signal: stop.signal }).then(() => performance.now() - from, () => null);
      clearTimeout(timer);
      if (live) setLevel(strengthOf(ms));
    };
    void check();
    const every = setInterval(check, EVERY_MS);
    window.addEventListener('online', check);
    window.addEventListener('offline', check);
    return () => {
      live = false;
      clearInterval(every);
      window.removeEventListener('online', check);
      window.removeEventListener('offline', check);
    };
  }, []);
  return (
    <div className="absolute right-3 bottom-3 z-0 pointer-events-none flex items-center gap-3 rounded-lg bg-black/30 border border-white/15 px-3.5 py-2.5 text-white backdrop-blur-sm" data-ref="connection-card">
      <span className="flex items-end gap-[3px] h-5" aria-hidden="true">
        {[1, 2, 3, 4].map((n) => (
          <span key={n} className={`w-1 rounded-sm ${level !== null && n <= level ? TONES[level] : 'bg-white/25'}`} style={{ height: `${n * 25}%` }} />
        ))}
      </span>
      <span className="leading-tight">
        <span className="block text-[11px] text-white/75">Corprax desktop</span>
        <span className="block text-[13px] font-semibold">{level === null ? 'Checking connection…' : level === 0 ? 'Offline' : `Connection: ${LABELS[level]}`}</span>
      </span>
    </div>
  );
};
