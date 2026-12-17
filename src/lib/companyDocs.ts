import { useEffect, useState } from "react";
import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";
import { db, firebaseEnabled } from "./firebase";

/**
 * Company documents for onboarding (user, 2026-12-17): a company keeps its handbook, policies, contracts and forms in
 * Team → Onboarding and sends them to people on its team to read and sign. Each one sent is a docSigns record (one per
 * document and person) that the person signs by typing their name; the Team page shows who has signed.
 *
 * Firestore: companyDocs (the company reads; from manager up writes), docSigns (the company and the person read; from
 * manager up sends and takes back; only the person signs). Without Firebase, both live in this browser.
 */

export type DocKind = "handbook" | "policy" | "contract" | "form" | "other";
export const DOC_KINDS: Record<DocKind, { label: string; tone: string }> = {
  handbook: {
    label: "Handbook",
    tone: "bg-sky-50 text-sky-700 border-sky-200",
  },
  policy: {
    label: "Policy",
    tone: "bg-violet-50 text-violet-700 border-violet-200",
  },
  contract: {
    label: "Contract",
    tone: "bg-amber-50 text-amber-700 border-amber-200",
  },
  form: { label: "Form", tone: "bg-teal-50 text-teal-700 border-teal-200" },
  other: {
    label: "Document",
    tone: "bg-slate-50 text-slate-600 border-slate-200",
  },
};

export interface CompanyDoc {
  id: string;
  businessId: string;
  title: string;
  kind: DocKind;
  // The text to read, and/or a link to the file (Google Drive, Dropbox, the company's intranet)
  body?: string;
  url?: string;
  // Sign it, or only confirm it's been read
  needsSignature: boolean;
  // Sent to everyone who joins the team from now on
  forNewStarters?: boolean;
  createdBy: string;
  createdByName: string;
  createdAt: string;
}

export interface DocSign {
  // `${docId}__${memberId}`
  id: string;
  businessId: string;
  companyName: string;
  docId: string;
  // A copy of the title, so the person's list reads without the document
  title: string;
  memberId: string;
  uid: string;
  sentAt: string;
  dueDate?: string;
  // Done: signed (their typed name) or read
  signedAt?: string;
  signedName?: string;
}

export const signId = (docId: string, memberId: string) =>
  `${docId}__${memberId}`;

const LOCAL = {
  companyDocs: "corprax-company-docs",
  docSigns: "corprax-doc-signs",
} as const;
type Coll = keyof typeof LOCAL;
const readLocal = <T>(c: Coll): T[] => {
  try {
    return JSON.parse(localStorage.getItem(LOCAL[c]) ?? "[]");
  } catch {
    return [];
  }
};
const writeLocal = <T>(c: Coll, list: T[]) => {
  try {
    localStorage.setItem(LOCAL[c], JSON.stringify(list));
  } catch {
    /* private mode */
  }
  window.dispatchEvent(new Event(LOCAL[c]));
};

function useList<T extends { id: string }>(
  c: Coll,
  field: "businessId" | "uid",
  value: string | null | undefined,
): T[] {
  const [list, setList] = useState<T[]>([]);
  useEffect(() => {
    if (!value) return setList([]);
    if (!firebaseEnabled) {
      const load = () =>
        setList(
          readLocal<T>(c).filter(
            (x) => (x as Record<string, unknown>)[field] === value,
          ),
        );
      load();
      window.addEventListener(LOCAL[c], load);
      return () => window.removeEventListener(LOCAL[c], load);
    }
    return onSnapshot(
      query(collection(db(), c), where(field, "==", value)),
      (s) => setList(s.docs.map((d) => d.data() as T)),
      () => setList([]),
    );
  }, [c, field, value]);
  return list;
}

// The company's documents, and every one it has sent
export const useCompanyDocs = (businessId: string | null | undefined) =>
  useList<CompanyDoc>("companyDocs", "businessId", businessId);
export const useDocSigns = (businessId: string | null | undefined) =>
  useList<DocSign>("docSigns", "businessId", businessId);
// What a person has been sent to sign, by any company
export const useMyDocSigns = (uid: string | null | undefined) =>
  useList<DocSign>("docSigns", "uid", uid);

// One of the documents, for the person reading it
export function useCompanyDoc(
  id: string | null,
): CompanyDoc | null | undefined {
  const [d, setD] = useState<CompanyDoc | null | undefined>(undefined);
  useEffect(() => {
    if (!id) return setD(null);
    if (!firebaseEnabled)
      return setD(
        readLocal<CompanyDoc>("companyDocs").find((x) => x.id === id) ?? null,
      );
    return onSnapshot(
      doc(db(), "companyDocs", id),
      (s) => setD(s.exists() ? (s.data() as CompanyDoc) : null),
      () => setD(null),
    );
  }, [id]);
  return d;
}

const clean = <T>(x: T): T => JSON.parse(JSON.stringify(x));

async function put<T extends { id: string }>(c: Coll, x: T) {
  if (!firebaseEnabled)
    return writeLocal(c, [
      clean(x),
      ...readLocal<T>(c).filter((y) => y.id !== x.id),
    ]);
  await setDoc(doc(db(), c, x.id), clean(x));
}
async function remove(c: Coll, id: string) {
  if (!firebaseEnabled)
    return writeLocal(
      c,
      readLocal<{ id: string }>(c).filter((y) => y.id !== id),
    );
  await deleteDoc(doc(db(), c, id));
}

export const saveCompanyDoc = (d: CompanyDoc) => put("companyDocs", d);
// Deleting a document takes back the copies not yet signed; signed ones stay as the record
export async function deleteCompanyDoc(d: CompanyDoc, signs: DocSign[]) {
  await Promise.all(
    signs
      .filter((s) => s.docId === d.id && !s.signedAt)
      .map((s) => remove("docSigns", s.id)),
  );
  await remove("companyDocs", d.id);
}
export const sendDoc = (s: DocSign) => put("docSigns", s);
export const takeBackDoc = (id: string) => remove("docSigns", id);

// The person signing (or confirming they've read it)
export async function signDoc(id: string, name: string) {
  const change = {
    signedAt: new Date().toISOString(),
    signedName: name.trim().slice(0, 120),
  };
  if (!firebaseEnabled)
    return writeLocal(
      "docSigns",
      readLocal<DocSign>("docSigns").map((x) =>
        x.id === id ? { ...x, ...change } : x,
      ),
    );
  await updateDoc(doc(db(), "docSigns", id), change);
}
