import { useEffect, useState } from 'react';
import { doc, onSnapshot, setDoc } from 'firebase/firestore';
import { db, firebaseEnabled } from './firebase';
import { AssessmentTest, TestRole } from '../types';
import { ROLE_GROUPS } from './testRoles';

/**
 * What the Corprax team has hidden from the library: whole industries (categories), single roles, and single tests (a
 * test's every level). Hidden ones aren't listed to candidates or companies; the Corprax team still sees everything.
 * Kept in one Firestore document, settings/library, that anyone can read and only an admin can change. Without
 * Firebase (local work) it's kept in the browser.
 */

export interface LibraryVisibility {
  hiddenIndustries: string[];
  hiddenRoles: string[];
  hiddenTests: string[];
  // Retired tests (below) the Corprax team has brought back into the library
  shownTests: string[];
}

export const EMPTY_VISIBILITY: LibraryVisibility = { hiddenIndustries: [], hiddenRoles: [], hiddenTests: [], shownTests: [] };

/**
 * Tests taken out of the library to keep each category short (user, 2026-12-10): Data Analysis down to its 10 most
 * useful tests covering every fundamental, every other category to at most 6. Hidden like any hidden test (results,
 * jobs and direct links still work); the Corprax team can show one again from its test page or Library visibility.
 */
export const RETIRED_TESTS = new Set([
  // Data Analysis: kept Fundamentals, Excel, SQL, Python, Importing, Cleaning, Reporting, Metrics & Statistics,
  // Power BI and the job simulation. The older one-off tests overlap those (Python: Time Series and Statistics moved
  // to Data Science instead)
  'test-excel-01', 'test-excel-02', 'test-sql-02', 'test-sql-03', 'test-clean-01', 'test-clean-02', 'test-dash-01',
  'test-dash-02', 'test-da-01', 'test-import-01', 'test-pbi-01', 'test-pbi-02', 'test-tab-01', 'test-tab-02',
  'test-py-01', 'test-sim-da-01', 'test-sim-da-02', 'test-da-tableau',
  // Software Development: kept JavaScript, Debugging, Data Structures & Algorithms, APIs & SQL, Git and the job simulation
  'test-prog-01', 'test-debug-01', 'test-review-01',
  // AI Engineering: kept Python, LLM APIs, RAG, Agents, Evaluation and the project
  'test-prompt-01', 'test-guard-01', 'test-llmops-01',
  // Cyber Security: kept Networking, Linux & Windows, Logs, Triage, Phishing and the project
  'test-ir-01', 'test-idcloud-01',
  // AI at Work: kept Prompting, Checking output, Delegating to agents, Building agents, Automation and Safety
  // (Analysing data with AI made way for Building AI Agents, 2026-12-10; data has its own category)
  'test-ai-supervise', 'test-ai-api', 'test-ai-tools', 'test-ai-creating', 'test-ai-data',
]);
const LOCAL_KEY = 'vetter-library-visibility';

const clean = (v: Partial<LibraryVisibility> | undefined): LibraryVisibility => ({
  hiddenIndustries: Array.isArray(v?.hiddenIndustries) ? v!.hiddenIndustries : [],
  hiddenRoles: Array.isArray(v?.hiddenRoles) ? v!.hiddenRoles : [],
  hiddenTests: Array.isArray(v?.hiddenTests) ? v!.hiddenTests : [],
  shownTests: Array.isArray(v?.shownTests) ? v!.shownTests : [],
});

const readLocal = (): LibraryVisibility => {
  try {
    return clean(JSON.parse(localStorage.getItem(LOCAL_KEY) ?? '{}'));
  } catch {
    return EMPTY_VISIBILITY;
  }
};

// Everyone using the page sees changes as soon as the Corprax team saves them
export function useLibraryVisibility(): LibraryVisibility {
  const [v, setV] = useState<LibraryVisibility>(() => (firebaseEnabled ? EMPTY_VISIBILITY : readLocal()));
  useEffect(() => {
    if (!firebaseEnabled) {
      const onStorage = () => setV(readLocal());
      window.addEventListener('vetter-visibility', onStorage);
      return () => window.removeEventListener('vetter-visibility', onStorage);
    }
    return onSnapshot(
      doc(db(), 'settings', 'library'),
      (snap) => setV(clean(snap.data() as Partial<LibraryVisibility> | undefined)),
      () => setV(EMPTY_VISIBILITY)
    );
  }, []);
  return v;
}

export async function saveLibraryVisibility(v: LibraryVisibility): Promise<void> {
  const next = clean(v);
  if (!firebaseEnabled) {
    try {
      localStorage.setItem(LOCAL_KEY, JSON.stringify(next));
    } catch {
      /* private mode: kept for this page only */
    }
    window.dispatchEvent(new Event('vetter-visibility'));
    return;
  }
  await setDoc(doc(db(), 'settings', 'library'), next);
}

// The industry a role is listed under
const industryOf = (role: TestRole) => ROLE_GROUPS.find((g) => g.roles.includes(role))?.industry;

export const roleHidden = (v: LibraryVisibility, role: TestRole) => v.hiddenRoles.includes(role) || v.hiddenIndustries.includes(industryOf(role) ?? '');

// A test is hidden when it's hidden itself, or when every role it's for is hidden (alone or by its industry). A test
// for no role is only hidden by name
export const testHidden = (v: LibraryVisibility, t: AssessmentTest) =>
  hiddenOnItsOwn(v, t.familyId ?? t.id) || (!!t.roles?.length && t.roles.every((r) => roleHidden(v, r)));

// Hidden by name: hidden by the Corprax team, or retired and not brought back
export const hiddenOnItsOwn = (v: LibraryVisibility, id: string) => v.hiddenTests.includes(id) || (RETIRED_TESTS.has(id) && !v.shownTests.includes(id));

// Hide a test by name, or show it again
export const toggleTestHidden = (v: LibraryVisibility, id: string): LibraryVisibility =>
  hiddenOnItsOwn(v, id)
    ? { ...v, hiddenTests: v.hiddenTests.filter((x) => x !== id), shownTests: RETIRED_TESTS.has(id) ? [...new Set([...v.shownTests, id])] : v.shownTests }
    : { ...v, hiddenTests: [...v.hiddenTests, id], shownTests: v.shownTests.filter((x) => x !== id) };
