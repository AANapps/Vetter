import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { MoreHorizontal, UserPlus } from 'lucide-react';

const WIDTH = 176;

/**
 * The ⋯ beside a candidate's name on every candidate list (Candidates, a job's pipeline and its test results): invite
 * them onto the company's team. It sits by the name, not at the row's end, so a wide table can't scroll it out of sight
 * (user, 2026-12-23), and opens over the page so the table can't cut it off.
 */
export const CandidateMenu: React.FC<{ name: string; onInvite: () => void }> = ({ name, onInvite }) => {
  const [at, setAt] = useState<{ top: number; left: number } | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!at) return;
    menu.current?.querySelector('button')?.focus();
    const close = () => setAt(null);
    const onDown = (e: PointerEvent) => !menu.current?.contains(e.target as Node) && !button.current?.contains(e.target as Node) && close();
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      close();
      button.current?.focus();
    };
    window.addEventListener('pointerdown', onDown, true);
    window.addEventListener('keydown', onKey);
    window.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
    return () => {
      window.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('scroll', close, true);
      window.removeEventListener('resize', close);
    };
  }, [at]);
  const toggle = () => {
    if (at || !button.current) return setAt(null);
    const r = button.current.getBoundingClientRect();
    setAt({ top: r.bottom + 52 > window.innerHeight ? r.top - 48 : r.bottom + 4, left: Math.max(8, Math.min(r.left, window.innerWidth - WIDTH - 8)) });
  };
  return (
    <span className="inline-flex shrink-0" onClick={(e) => e.stopPropagation()}>
      <button
        ref={button}
        type="button"
        onClick={toggle}
        aria-label={`More for ${name}`}
        aria-haspopup="menu"
        aria-expanded={!!at}
        title="More"
        className="w-7 h-7 rounded-lg grid place-items-center text-slate-600 hover:text-slate-900 hover:bg-slate-200"
        data-ref="candidate-menu"
      >
        <MoreHorizontal className="w-4 h-4" />
      </button>
      {at &&
        createPortal(
          <div ref={menu} role="menu" style={{ top: at.top, left: at.left, width: WIDTH }} className="fixed z-50 py-1 bg-white border border-slate-200 rounded-lg shadow-lg text-left">
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setAt(null);
                onInvite();
              }}
              className="w-full px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 flex items-center gap-2"
            >
              <UserPlus className="w-3.5 h-3.5 text-indigo-600" />
              Invite to team
            </button>
          </div>,
          document.body
        )}
    </span>
  );
};
