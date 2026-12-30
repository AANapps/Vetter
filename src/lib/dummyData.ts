import { useEffect, useState } from 'react';
import { doc, onSnapshot, setDoc } from 'firebase/firestore';
import { db, firebaseEnabled } from './firebase';
import { hashString } from '../data/seedCandidates';

/**
 * Example people while Corprax fills up, switched on and off in Admin panel > Library visibility (user, 2026-12-30).
 * leaderboards: the empty places on every leaderboard show example people. They're in grey with one line under the board saying they're examples, come after
 *   everyone real and the open place, and are never counted as ranked, listed as candidates or opened as profiles.
 * candidates: the five sample candidates (src/data/sampleCandidates.ts).
 * Kept in settings/examples: anyone reads it, only an admin changes it. Without Firebase it's kept in the browser.
 */
export interface DummyData {
  leaderboards: boolean;
  candidates: boolean;
}
const SHOWN: DummyData = { leaderboards: true, candidates: true };
const KEY = 'corprax-dummy-data';
const CHANGED = 'corprax-dummy-data';
const clean = (v: Partial<DummyData> | undefined): DummyData => ({ leaderboards: v?.leaderboards !== false, candidates: v?.candidates !== false });
// The last known setting, so hidden examples don't flash up while the page loads
const readLocal = (): DummyData => {
  try {
    return clean(JSON.parse(localStorage.getItem(KEY) ?? '{}'));
  } catch {
    return SHOWN;
  }
};
const keepLocal = (v: DummyData) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(v));
  } catch {
    /* private mode */
  }
};

export function useDummyData(): DummyData {
  const [v, setV] = useState<DummyData>(readLocal);
  useEffect(() => {
    if (!firebaseEnabled) {
      const again = () => setV(readLocal());
      window.addEventListener(CHANGED, again);
      return () => window.removeEventListener(CHANGED, again);
    }
    return onSnapshot(
      doc(db(), 'settings', 'examples'),
      (snap) => {
        // An offline "nothing there" isn't an answer
        if (!snap.exists() && snap.metadata.fromCache) return;
        const next = clean(snap.data() as Partial<DummyData> | undefined);
        keepLocal(next);
        setV(next);
      },
      () => {}
    );
  }, []);
  return v;
}

export async function saveDummyData(v: DummyData): Promise<void> {
  if (firebaseEnabled) return setDoc(doc(db(), 'settings', 'examples'), v);
  keepLocal(v);
  window.dispatchEvent(new Event(CHANGED));
}

export const isSamplePerson = (id: string) => id.startsWith('cand-sample-');

const NAMES = [
  'Maya R.', 'Oliver T.', 'Aisha K.', 'Ben W.', 'Chloe M.', 'Dev P.', 'Elena S.', 'Finn O.', 'Grace L.', 'Hassan A.', 'Isla B.', 'Jonas V.',
  'Keira D.', 'Liam C.', 'Mina H.', 'Noah F.', 'Orla G.', 'Pavel N.', 'Rosa E.', 'Sam Y.', 'Tara J.', 'Umar Q.', 'Violet I.', 'Will Z.',
];
export interface ExampleRow {
  name: string;
  score: number;
  seconds: number;
}
// A test's example people, the same on every visit, scores going down from below the last real one
export function exampleRows(testId: string, count: number, below = 94): ExampleRow[] {
  const h = hashString(testId) >>> 0;
  let score = Math.min(below, 94);
  return Array.from({ length: count }, (_, i) => {
    score = Math.max(0, score - 1 - ((h >>> (i * 3)) % 6));
    // 5 has no factor in common with 24, so nobody appears twice on a board
    return { name: NAMES[(h + i * 5) % NAMES.length], score, seconds: 540 + ((h >>> (i + 2)) % 700) };
  });
}
