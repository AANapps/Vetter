import { useEffect, useState } from 'react';
import { collection, deleteDoc, doc, getDocs, onSnapshot, query, setDoc, updateDoc, where } from 'firebase/firestore';
import { db, firebaseEnabled } from './firebase';

/**
 * Project manager → Docs & notes (user, 2026-12-23): pages the whole company shares, such as meeting notes, how-tos and
 * policies, written in the app. Separate from the onboarding documents a company sends to be signed (companyDocs.ts).
 *
 * Firestore: companyNotes. Anyone at the company reads, writes and edits; whoever wrote a page, or a manager up, deletes
 * it. Without Firebase they live in this browser.
 */
export interface CompanyNote {
  id: string;
  businessId: string;
  title: string;
  // Plain formatting only: always through cleanHtml, when saved and when shown
  body: string;
  pinned?: boolean;
  createdBy: string;
  createdByName: string;
  createdAt: string;
  updatedBy: string;
  updatedByName: string;
  updatedAt: string;
  // Goes up with every change to the title or text, to notice two people writing at once
  rev: number;
}

// A page's text is one Firestore record, which holds up to 1 MB
export const MAX_NOTE = 300_000;

const LOCAL = 'corprax-company-notes';
const readLocal = (): CompanyNote[] => {
  try {
    return JSON.parse(localStorage.getItem(LOCAL) ?? '[]');
  } catch {
    return [];
  }
};
const writeLocal = (list: CompanyNote[]) => {
  localStorage.setItem(LOCAL, JSON.stringify(list));
  window.dispatchEvent(new Event(LOCAL));
};

export const sortNotes = (list: CompanyNote[]) => [...list].sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned) || b.updatedAt.localeCompare(a.updatedAt));
const forCompany = (businessId: string) => query(collection(db(), 'companyNotes'), where('businessId', '==', businessId));

// The company's pages, live; null until they've loaded
export function useCompanyNotes(businessId: string): { notes: CompanyNote[] | null; error: string | null } {
  const [notes, setNotes] = useState<CompanyNote[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    setNotes(null);
    setError(null);
    if (!firebaseEnabled) {
      const load = () => setNotes(sortNotes(readLocal().filter((n) => n.businessId === businessId)));
      load();
      window.addEventListener(LOCAL, load);
      return () => window.removeEventListener(LOCAL, load);
    }
    return onSnapshot(
      forCompany(businessId),
      (s) => setNotes(sortNotes(s.docs.map((d) => d.data() as CompanyNote))),
      (e) => setError(e.message)
    );
  }, [businessId]);
  return { notes, error };
}

// Once, for the home chat (companyHub.ts)
export async function companyNotesNow(businessId: string): Promise<CompanyNote[]> {
  if (!firebaseEnabled) return sortNotes(readLocal().filter((n) => n.businessId === businessId));
  return sortNotes((await getDocs(forCompany(businessId))).docs.map((d) => d.data() as CompanyNote));
}

export async function createNote(n: CompanyNote) {
  if (!firebaseEnabled) return writeLocal([n, ...readLocal()]);
  await setDoc(doc(db(), 'companyNotes', n.id), n);
}
export async function changeNote(id: string, change: Partial<CompanyNote>) {
  if (!firebaseEnabled) return writeLocal(readLocal().map((n) => (n.id === id ? { ...n, ...change } : n)));
  await updateDoc(doc(db(), 'companyNotes', id), change);
}
export async function deleteNote(id: string) {
  if (!firebaseEnabled) return writeLocal(readLocal().filter((n) => n.id !== id));
  await deleteDoc(doc(db(), 'companyNotes', id));
}
