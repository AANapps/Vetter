import sheet from '../assets/images/rax.webp';

/**
 * Rax, Corprax's mascot: a fluffy raven chick (Corvus corax, as in Corprax) in a red scarf (user, 2026-12-31: a real
 * avatar, never flat vector shapes). Modelled in 3D and photographed into one sheet by scripts/mascot: a row per move,
 * a column per frame. The rows and counts here match scripts/mascot/scene.js and render.mjs.
 */
export const RAX_SHEET = sheet;
export const SHEET_COLS = 16;
export type Move = 'idle' | 'walk' | 'hop' | 'read' | 'think';
export const MOVES: Record<Move, { row: number; frames: number; fps: number }> = {
  idle: { row: 0, frames: 16, fps: 5 },
  walk: { row: 1, frames: 12, fps: 18 },
  hop: { row: 2, frames: 12, fps: 16 },
  read: { row: 3, frames: 12, fps: 7 },
  think: { row: 4, frames: 12, fps: 6 },
};
export const SHEET_ROWS = Object.keys(MOVES).length;

// What's going on where he is: nothing, someone typing, or the AI working
export type Mood = 'rest' | 'typing' | 'busy';

export interface Rax {
  move: Move;
  // Where he is along his track, where he's going, and which way he faces
  x: number;
  to: number;
  left: boolean;
  // How long he's been at this move, and how long until he does something else (seconds)
  at: number;
  wait: number;
}
export const START: Rax = { move: 'idle', x: 0, to: 0, left: false, at: 0, wait: 1.5 };

const turn = (r: Rax, move: Move): Rax => (r.move === move ? r : { ...r, move, at: 0 });
export const cheer = (r: Rax): Rax => ({ ...r, move: 'hop', at: 0 });

/**
 * One tick of his day. At rest he strolls to a new spot, stands a few seconds and strolls again; he stops to read along
 * as someone types (in a search box, `corner`, from its far end, out of the way of the words); and he paces and thinks
 * while the AI works. A hop always finishes first.
 */
export function step(r: Rax, dt: number, mood: Mood, width: number, speed: number, corner: boolean, rand: () => number = Math.random): Rax {
  const end = Math.max(0, width);
  const now: Rax = { ...r, x: Math.min(r.x, end), to: Math.min(r.to, end), at: r.at + dt, wait: r.wait - dt };
  if (now.move === 'hop' && now.at < MOVES.hop.frames / MOVES.hop.fps) return now;
  if (mood === 'typing') {
    if (!corner) return { ...turn(now, 'read'), to: now.x, wait: 1.5 };
    now.to = end;
  }
  const gap = now.to - now.x;
  if (Math.abs(gap) > 0.5) {
    const go = Math.min(Math.abs(gap), speed * dt * (mood === 'rest' ? 1 : 1.6));
    return { ...turn(now, 'walk'), left: gap < 0, x: now.x + Math.sign(gap) * go, wait: mood === 'busy' ? 1.2 : 2 + rand() * 4 };
  }
  if (mood === 'typing') return turn(now, 'read');
  if (now.wait > 0) return turn(now, mood === 'busy' ? 'think' : 'idle');
  // A new spot, far enough off to be worth the walk
  const reach = Math.min(end, mood === 'busy' ? speed * 3 : speed * 9);
  const far = reach * (0.4 + rand() * 0.6);
  const left = now.x - far < 0 ? false : now.x + far > end ? true : rand() < 0.5;
  return { ...now, to: Math.max(0, Math.min(end, now.x + (left ? -far : far))), wait: 2 };
}
