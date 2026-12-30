import { useEffect, useState } from 'react';
import { deleteDoc, doc, onSnapshot } from 'firebase/firestore';
import { answered, db, firebaseEnabled } from './firebase';
import type { Company } from './accounts';

/**
 * A job seeker on a company's team working on the company's side (user, 2026-12-17): the same Work | Hire screen the
 * owner has, Work by default, Hire once the owner or an admin turns it on for them on the Team page. They keep their
 * job-seeker account (profile, CV, tests, applications untouched, and the company never sees their job search); the
 * company side sits on top and goes when they leave the team.
 *
 * Which company they're on is kept per browser, by their team membership's id (company__uid, or company__email when they
 * were invited by address). Every request to Corprax's server then names the company (X-Corprax-Company), which the server
 * checks against the membership (server/credits.ts whoIsAsking).
 */
const KEY = 'corprax.companySide';
// From the candidate site: corprax.app/?side=<membership id> opens that company's side (sign-ins don't carry across)
export const SIDE_PARAM = 'side';

// The company every request names, while they're on its side
let current: string | null = null;
export const companySideId = () => current;
export const companySideHeaders = (): Record<string, string> => (current ? { 'X-Corprax-Company': current } : {});

// Leaving a company's team (user, 2026-12-18): their membership goes, so the company can't send them work or see their
// progress any more; their job-seeker account, and what they did there, stay
export const leaveTeam = (memberId: string) => deleteDoc(doc(db(), 'teamMembers', memberId));

// Each tab keeps its own side (user, 2026-12-30: with Work open in another tab, refreshing their profile opened the
// company's side). A new tab starts from the side picked last, unless its address is a page only a job seeker has
const TAB_KEY = 'corprax.tabSide';
type Kept = { uid?: string; member?: string | null } | null;
export function sideToOpen(uid: string, tab: Kept, last: Kept, pathname: string): string | null {
  if (tab?.uid === uid) return typeof tab.member === 'string' ? tab.member : null;
  if (/^\/(profile|ranked|upskill|tests|jobs)\/?$/.test(pathname)) return null;
  return last?.uid === uid && typeof last.member === 'string' ? last.member : null;
}

const companyOfMember = (memberId: string) => memberId.split('__')[0];

function stored(uid: string): string | null {
  try {
    const member = sideToOpen(uid, JSON.parse(sessionStorage.getItem(TAB_KEY) ?? 'null'), JSON.parse(localStorage.getItem(KEY) ?? 'null'), window.location.pathname);
    sessionStorage.setItem(TAB_KEY, JSON.stringify({ uid, member }));
    return member;
  } catch {
    return null;
  }
}
function store(uid: string, member: string | null) {
  try {
    sessionStorage.setItem(TAB_KEY, JSON.stringify({ uid, member }));
    if (member) localStorage.setItem(KEY, JSON.stringify({ uid, member }));
    else localStorage.removeItem(KEY);
  } catch {
    // Private mode: it lasts until the page is closed
  }
}

// Asked for in the address (from the candidate site): taken once, the address tidied
let asked: string | null = null;
if (typeof window !== 'undefined') {
  const q = new URLSearchParams(window.location.search);
  const v = q.get(SIDE_PARAM);
  if (v !== null) {
    asked = /^[\w.@+-]{1,300}__[\w.@+-]{1,300}$/.test(v) ? v : null;
    q.delete(SIDE_PARAM);
    const rest = q.toString();
    window.history.replaceState(window.history.state, '', `${window.location.pathname}${rest ? `?${rest}` : ''}${window.location.hash}`);
  }
}

export type CompanySide = {
  // checking: the membership or company is still loading (nothing of either side should be drawn yet)
  status: 'off' | 'checking' | 'on';
  memberId: string | null;
  company: Company | null;
  // Onto a company's side (its membership id), or back to their own (null)
  pick: (memberId: string | null) => void;
  // Set when the membership turned out not to be active any more (left, removed): the company's name, to say so
  ended: string | null;
};

// uid: a signed-in, active job-seeker account; null for anyone else (company accounts have their own company)
export function useCompanySide(uid: string | null): CompanySide {
  const [memberId, setMemberId] = useState<string | null>(null);
  // undefined while it loads; null if it's gone
  const [company, setCompany] = useState<Company | null | undefined>(undefined);
  const [memberOk, setMemberOk] = useState<boolean | null>(null);
  const [ended, setEnded] = useState<string | null>(null);
  // Whose kept side has been read: until it has, it's not known which side they're on, and a refresh on the company's
  // side would be taken for their own and lose its page
  const [readFor, setReadFor] = useState<string | null>(null);

  useEffect(() => {
    if (!uid || !firebaseEnabled) return setMemberId(null);
    if (asked) {
      store(uid, asked);
      asked = null;
    }
    setMemberId(stored(uid));
    setReadFor(uid);
  }, [uid]);

  // The membership must still be active, and theirs
  useEffect(() => {
    setMemberOk(null);
    if (!uid || !memberId) return;
    return onSnapshot(
      doc(db(), 'teamMembers', memberId),
      { includeMetadataChanges: true },
      (s) => {
        if (!answered(s, s.exists())) return;
        const m = s.data();
        const ok = !!m && m.status === 'active' && m.uid === uid;
        setMemberOk(ok);
        if (!ok) {
          setEnded((m?.companyName as string | undefined) ?? 'that company');
          store(uid, null);
          setMemberId(null);
        }
      },
      () => {
        setMemberOk(false);
        setEnded('that company');
        store(uid, null);
        setMemberId(null);
      }
    );
  }, [uid, memberId]);

  // The company's own record (its owner, name, logo)
  useEffect(() => {
    setCompany(undefined);
    if (!uid || !memberId || !memberOk) return;
    const id = companyOfMember(memberId);
    const gone = () => {
      setCompany(null);
      setEnded('that company');
      store(uid, null);
      setMemberId(null);
    };
    return onSnapshot(
      doc(db(), 'companies', id),
      { includeMetadataChanges: true },
      (s) => !answered(s, s.exists()) ? undefined : (s.exists() ? setCompany({ ...(s.data() as Company), id: s.id } as Company) : gone()),
      gone
    );
  }, [uid, memberId, memberOk]);

  const status: CompanySide['status'] = uid && firebaseEnabled && readFor !== uid ? 'checking' : !memberId ? 'off' : memberOk && company ? 'on' : 'checking';
  current = status === 'on' && memberId ? companyOfMember(memberId) : null;

  return {
    status,
    memberId,
    company: status === 'on' ? company ?? null : null,
    ended,
    pick: (next) => {
      if (!uid) return;
      store(uid, next);
      setEnded(null);
      setMemberId(next);
    },
  };
}
