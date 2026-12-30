import React, { useEffect, useId, useState } from 'react';
import { firebaseEnabled, reconnect } from '../lib/firebase';

// Something is being worked on: the Corprax mark between two map nodes, with data flowing fast along the links. The
// classes (cx-*) are styled in index.html, so the loading screen before the app loads is the same drawing
export const CorpraxLoader: React.FC<{ label: string; width?: number }> = ({ label, width = 250 }) => {
  const id = `cxg-${useId().replace(/:/g, '')}`;
  return (
    <svg viewBox="0 0 220 64" width={width} height={(width * 64) / 220} style={{ overflow: 'visible' }} role="img" aria-label={label}>
      <defs>
        <linearGradient id={id} x1="1" y1="20" x2="23" y2="4" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#2563eb" />
          <stop offset=".55" stopColor="#7c3aed" />
          <stop offset="1" stopColor="#ec4899" />
        </linearGradient>
      </defs>
      <path className="cx-edge" d="M44 32H86" />
      <path className="cx-edge" d="M134 32H176" />
      <circle className="cx-dot cx-in" cx="44" cy="32" r="3.4" />
      <circle className="cx-dot cx-in cx-late" cx="44" cy="32" r="3.4" />
      <circle className="cx-dot cx-out" cx="134" cy="32" r="3.4" />
      <circle className="cx-dot cx-out cx-late" cx="134" cy="32" r="3.4" />
      <rect className="cx-node" x="4" y="18" width="40" height="28" rx="8" />
      <rect className="cx-bar" x="12" y="27" width="18" height="3" rx="1.5" />
      <rect className="cx-bar" x="12" y="34" width="24" height="3" rx="1.5" opacity=".6" />
      <rect className="cx-node cx-ping" x="176" y="18" width="40" height="28" rx="8" />
      <rect className="cx-bar" x="184" y="27" width="18" height="3" rx="1.5" />
      <rect className="cx-bar" x="184" y="34" width="24" height="3" rx="1.5" opacity=".6" />
      <rect className="cx-hub" x="86" y="8" width="48" height="48" rx="13" />
      <g transform="translate(98 20)">
        <path fill={`url(#${id})`} d="M9 1.5H23.2C22 5 19.6 8.3 16 8.3H9C4.9 8.3 1.6 11.1 0.6 14.6C0.4 13.9 0.3 12.9 0.3 12C0.3 6.2 4.2 1.5 9 1.5Z" />
        <path fill={`url(#${id})`} opacity=".92" d="M0.6 15.2H16C19.2 15.2 22 18.6 23.6 22.5H9C4.9 22.5 1.6 19.4 0.6 15.2Z" />
      </g>
    </svg>
  );
};

// Inline, where a part of the page is working (preparing a test, marking, running a query)
export const Pulse: React.FC<{ label: string }> = ({ label }) => (
  <div className="my-8 flex items-center justify-center">
    <CorpraxLoader label={label} />
  </div>
);

// The whole screen while the app loads: identical to the boot screen in index.html, so the hand-over can't be seen
// Never a dead end (user, 2026-12-12: it sometimes stayed on the loading screen): after a while, or at once when
// loading failed, it says so and offers Reload. waitingOn names what it's still waiting for, logged for diagnosis
export const LoadingScreen: React.FC<{ label?: string; failed?: boolean; waitingOn?: string[] }> = ({ label = 'Loading Corprax', failed, waitingOn }) => {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setSlow(true), 12000);
    return () => clearTimeout(t);
  }, []);
  // Not in yet: open a fresh connection, a few times, and at once when a phone wakes or gets its signal back
  useEffect(() => {
    if (!firebaseEnabled || !waitingOn) return;
    const again = () => void reconnect();
    const woke = () => document.visibilityState === 'visible' && again();
    const timers = [6000, 14000, 28000].map((ms) => setTimeout(again, ms));
    window.addEventListener('online', again);
    document.addEventListener('visibilitychange', woke);
    return () => {
      timers.forEach(clearTimeout);
      window.removeEventListener('online', again);
      document.removeEventListener('visibilitychange', woke);
    };
  }, []);
  const stuck = slow || failed;
  useEffect(() => {
    if (stuck && waitingOn?.length) console.warn('Corprax is still loading, waiting on:', waitingOn.join(', '));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stuck]);
  return (
    <div className="cx-screen" role="status">
      <CorpraxLoader label={label} />
      {stuck && (
        <div style={{ position: 'absolute', bottom: '18%', left: 0, right: 0 }} className="flex flex-col items-center gap-3 text-center px-6">
          <p className="text-sm text-slate-600">{failed ? 'Corprax couldn’t connect. Check your internet, then reload.' : 'This is taking longer than it should.'}</p>
          <button onClick={() => window.location.reload()} className="h-9 px-4 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold">
            Reload
          </button>
        </div>
      )}
    </div>
  );
};
