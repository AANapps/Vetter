import { useEffect, useState } from 'react';
import { doc, onSnapshot, setDoc } from 'firebase/firestore';
import { db, firebaseEnabled } from './firebase';

/**
 * The five sample candidates (src/data/sampleCandidates.ts), switched on and off in Admin panel > Library visibility.
 * They show in Candidates, and fill spare places on leaderboards below everyone real, marked S (user, 2026-12-30).
 * Kept in settings/examples: anyone reads it, only an admin changes it. Without Firebase it's kept in the browser.
 */
export interface DummyData {
  candidates: boolean;
}
const SHOWN: DummyData = { candidates: true };
const KEY = 'corprax-dummy-data';
const CHANGED = 'corprax-dummy-data';
const clean = (v: Partial<DummyData> | undefined): DummyData => ({ candidates: v?.candidates !== false });
// The last known setting, so hidden samples don't flash up while the page loads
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
