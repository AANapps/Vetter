import { useEffect, useState } from 'react';
import { collection, doc, onSnapshot, query, setDoc, updateDoc, where } from 'firebase/firestore';
import { db, firebaseEnabled } from './firebase';
import type { TrainingPlan } from './trainingBuild';

/**
 * Training made to order (user, 2026-12-17): a company says what its team needs, Corprax's AI drafts an overview of the
 * training (lessons and what each covers), and the company books a call about it. The Corprax team sees every request in
 * the admin panel (Training requests) and moves it on. Kept in Firestore trainingRequests (the company and the Corprax
 * team read; people at the company create; only the Corprax team changes them), or in the browser without Firebase.
 */

export type RequestStatus = 'new' | 'contacted' | 'call-booked' | 'in-progress' | 'done' | 'closed';
export const REQUEST_STATUS: Record<RequestStatus, { label: string; tone: string }> = {
  new: { label: 'Call requested', tone: 'bg-amber-50 text-amber-800 border-amber-200' },
  contacted: { label: 'Contacted', tone: 'bg-sky-50 text-sky-800 border-sky-200' },
  'call-booked': { label: 'Call booked', tone: 'bg-indigo-50 text-indigo-800 border-indigo-200' },
  'in-progress': { label: 'Being made', tone: 'bg-violet-50 text-violet-800 border-violet-200' },
  done: { label: 'Delivered', tone: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  closed: { label: 'Closed', tone: 'bg-slate-50 text-slate-500 border-slate-200' },
};

// The overview kept with a request: the plan without the app's build details
export interface TrainingOverview {
  title: string;
  summary: string;
  appName: string;
  minutes: number;
  lessons: { title: string; intro: string; steps: string[] }[];
  wrapUp?: string;
}
export const overviewOf = (p: TrainingPlan): TrainingOverview => ({
  title: String(p.title ?? 'Training').slice(0, 160),
  summary: String(p.summary ?? '').slice(0, 1500),
  appName: String(p.appName ?? '').slice(0, 80),
  minutes: Math.round(Number(p.minutes) || 0),
  lessons: (p.lessons ?? []).slice(0, 10).map((l) => ({
    title: String(l.title).slice(0, 160),
    intro: String(l.intro ?? '').slice(0, 800),
    steps: (l.steps ?? []).slice(0, 10).map((s) => String(s.instruction).slice(0, 300)),
  })),
  ...(p.wrapUp && { wrapUp: String(p.wrapUp).slice(0, 800) }),
});

export interface TrainingRequest {
  id: string;
  businessId: string;
  companyName: string;
  // Who asked
  uid: string;
  name: string;
  email: string;
  phone?: string;
  // When suits them for the call, in their words
  callTimes?: string;
  notes?: string;
  // What they asked for, and the overview drafted from it
  brief: string;
  overview: TrainingOverview;
  people?: number;
  status: RequestStatus;
  createdAt: string;
  // The Corprax team's own note
  adminNote?: string;
}

const LOCAL = 'corprax-training-requests';
const readLocal = (): TrainingRequest[] => {
  try {
    return JSON.parse(localStorage.getItem(LOCAL) ?? '[]');
  } catch {
    return [];
  }
};
const writeLocal = (list: TrainingRequest[]) => {
  try {
    localStorage.setItem(LOCAL, JSON.stringify(list));
  } catch {
    /* private mode */
  }
  window.dispatchEvent(new Event('corprax-training-requests'));
};

// A company's requests, or every request for the Corprax team ('all'), newest first
export function useTrainingRequests(businessId: string | 'all' | null): TrainingRequest[] {
  const [list, setList] = useState<TrainingRequest[]>([]);
  useEffect(() => {
    if (!businessId) return setList([]);
    const sort = (xs: TrainingRequest[]) => [...xs].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    if (!firebaseEnabled) {
      const load = () => setList(sort(readLocal().filter((r) => businessId === 'all' || r.businessId === businessId)));
      load();
      window.addEventListener('corprax-training-requests', load);
      return () => window.removeEventListener('corprax-training-requests', load);
    }
    const q = businessId === 'all' ? collection(db(), 'trainingRequests') : query(collection(db(), 'trainingRequests'), where('businessId', '==', businessId));
    return onSnapshot(
      q,
      (snap) => setList(sort(snap.docs.map((d) => d.data() as TrainingRequest))),
      () => setList([])
    );
  }, [businessId]);
  return list;
}

export async function saveTrainingRequest(r: TrainingRequest): Promise<void> {
  const clean = JSON.parse(JSON.stringify(r)) as TrainingRequest;
  if (!firebaseEnabled) return writeLocal([clean, ...readLocal().filter((x) => x.id !== r.id)]);
  await setDoc(doc(db(), 'trainingRequests', r.id), clean);
}

// The Corprax team moving a request on
export async function updateTrainingRequest(id: string, change: Partial<Pick<TrainingRequest, 'status' | 'adminNote'>>): Promise<void> {
  const clean = JSON.parse(JSON.stringify(change));
  if (!firebaseEnabled) return writeLocal(readLocal().map((x) => (x.id === id ? { ...x, ...clean } : x)));
  await updateDoc(doc(db(), 'trainingRequests', id), clean);
}
