import React, { useEffect, useRef, useState } from 'react';
import { MOVES, Mood, RAX_SHEET, Rax, SHEET_COLS, SHEET_ROWS, START, cheer, step } from '../lib/mascot';

/**
 * Rax on the page (src/lib/mascot.ts): he walks along the bottom of the box this is put in, which `className` places.
 * Only in the candidates' search bar (corner) and on top of the companies' chat boxes. Clicking him makes him hop and,
 * with `lines`, say something. He's decoration: hidden from screen readers, and standing still for people who ask for
 * less motion.
 */
export const Mascot: React.FC<{ size: number; mood: Mood; corner?: boolean; lines?: string[]; className?: string; onPoke?: () => void }> = ({ size, mood, corner = false, lines, className = '', onPoke }) => {
  const track = useRef<HTMLDivElement>(null);
  const him = useRef<HTMLDivElement>(null);
  const pic = useRef<HTMLButtonElement>(null);
  const rax = useRef<Rax>(START);
  const moodNow = useRef(mood);
  const [said, setSaid] = useState<{ text: string; right: boolean } | null>(null);
  const line = useRef(0);

  // The AI's answer has arrived: he's pleased
  useEffect(() => {
    if (moodNow.current === 'busy' && mood !== 'busy') rax.current = cheer(rax.current);
    moodNow.current = mood;
  }, [mood]);

  useEffect(() => {
    const still = window.matchMedia('(prefers-reduced-motion: reduce)');
    let frame = 0;
    let last = 0;
    let placed = false;
    const tick = (t: number) => {
      frame = requestAnimationFrame(tick);
      const dt = Math.min(0.1, last ? (t - last) / 1000 : 0);
      last = t;
      const wide = track.current?.clientWidth ?? 0;
      // In a part of the page that isn't showing
      if (!wide || !him.current || !pic.current) return;
      const width = wide - size;
      if (!placed) {
        placed = true;
        const x = corner ? Math.max(0, width) : Math.max(0, width) * 0.12;
        rax.current = { ...rax.current, x, to: x };
      }
      if (!still.matches) rax.current = step(rax.current, dt, moodNow.current, width, size * 0.62, corner);
      const { move, at, x, left } = rax.current;
      const m = MOVES[move];
      const col = still.matches ? 0 : Math.floor(at * m.fps) % m.frames;
      him.current.style.transform = `translateX(${x.toFixed(1)}px)`;
      pic.current.style.transform = left && move === 'walk' ? 'scaleX(-1)' : '';
      pic.current.style.backgroundPosition = `${-col * size}px ${-m.row * size}px`;
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [size, corner]);

  useEffect(() => {
    if (!said) return;
    const t = setTimeout(() => setSaid(null), 3200);
    return () => clearTimeout(t);
  }, [said]);

  const poke = () => {
    rax.current = cheer(rax.current);
    if (lines?.length) setSaid({ text: lines[line.current++ % lines.length], right: rax.current.x > (track.current?.clientWidth ?? 0) / 2 });
    onPoke?.();
  };
  return (
    <div ref={track} aria-hidden="true" data-ref="mascot" className={`pointer-events-none ${className}`} style={{ height: size }}>
      <div ref={him} className="absolute left-0 bottom-0" style={{ width: size, height: size }}>
        {said && <span className={`absolute bottom-full mb-1 w-max max-w-[220px] px-3 py-1.5 rounded-xl bg-white border border-slate-200 shadow-md text-xs text-slate-800 ${said.right ? 'right-1/2 rounded-br-sm' : 'left-1/2 rounded-bl-sm'}`}>{said.text}</span>}
        <button
          ref={pic}
          type="button"
          tabIndex={-1}
          onMouseDown={(e) => e.preventDefault()}
          onClick={poke}
          className="block w-full h-full pointer-events-auto cursor-pointer"
          style={{ backgroundImage: `url(${RAX_SHEET})`, backgroundSize: `${SHEET_COLS * size}px ${SHEET_ROWS * size}px`, backgroundRepeat: 'no-repeat' }}
        />
      </div>
    </div>
  );
};
