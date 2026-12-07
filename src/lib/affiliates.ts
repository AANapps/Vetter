import { User as FirebaseUser } from 'firebase/auth';
import { addDoc, collection, doc, getDoc, getDocs, onSnapshot, query, serverTimestamp, setDoc, where, writeBatch } from 'firebase/firestore';
import { auth, db, firebaseEnabled } from './firebase';
import { mainOrigin } from './hireHost';
import type { AffiliateStats } from '../../server/affiliates';
export type { AffiliateStats, CommissionLine, Membership } from '../../server/affiliates';
export { COOKIE_DAYS, DIRECT_RATE, HOLD_DAYS, LAPSE_DAYS, MEMBERSHIP_PRICE, TRIAL_DAYS, MIN_PAYOUT_PENCE, SECOND_TIER_RATE } from '../../server/affiliates';

/**
 * The affiliate programme on the site (server/affiliates.ts has the rates and the earnings). A link with ?ref=CODE is
 * remembered for 45 days, the latest link winning; a company set up in that time is the affiliate's for good, and so is
 * an affiliate who joins in that time (their sub-affiliate).
 */

const REF_KEY = 'corprax.ref';
const CODE = /^[a-z0-9-]{3,40}$/;
const DAY = 86_400_000;

// On every page load, before anything else: keep the code from a ?ref= link and take it out of the address
export function captureRef() {
  try {
    const q = new URLSearchParams(window.location.search);
    const code = q.get('ref')?.toLowerCase();
    if (!code) return;
    if (CODE.test(code)) localStorage.setItem(REF_KEY, JSON.stringify({ code, at: Date.now() }));
    q.delete('ref');
    const rest = q.toString();
    window.history.replaceState(window.history.state, '', `${window.location.pathname}${rest ? `?${rest}` : ''}${window.location.hash}`);
  } catch {
    /* storage off: no referral */
  }
}

// The code from the last ?ref= link, if it was followed in the last 45 days
export function currentRef(): string | null {
  try {
    const saved = JSON.parse(localStorage.getItem(REF_KEY) ?? 'null') as { code?: string; at?: number } | null;
    if (!saved?.code || !CODE.test(saved.code) || Date.now() - (saved.at ?? 0) > 45 * DAY) return null;
    return saved.code;
  } catch {
    return null;
  }
}

// The remembered code, if it's a real affiliate who isn't this person (you can't refer yourself)
export async function validRef(uid: string): Promise<string | null> {
  const code = currentRef();
  if (!code || !firebaseEnabled) return null;
  const snap = await getDoc(doc(db(), 'affiliateCodes', code)).catch(() => null);
  return snap?.exists() && snap.data().uid !== uid ? code : null;
}

export type Affiliate = { code: string; name: string; parent?: string };

export const companyLink = (code: string) => `${mainOrigin()}/?ref=${code}`;
export const recruitLink = (code: string) => `${mainOrigin()}/affiliates?ref=${code}`;

export function watchAffiliate(uid: string, onChange: (a: Affiliate | null) => void) {
  return onSnapshot(
    doc(db(), 'affiliates', uid),
    (snap) => onChange(snap.exists() ? (snap.data() as Affiliate) : null),
    () => onChange(null)
  );
}

const slug = (name: string) =>
  name
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 24) || 'partner';

// Join: a code of their own (name plus a few random characters), and the affiliate whose link brought them, if any
export async function joinAffiliates(user: FirebaseUser, name: string) {
  const parent = await validRef(user.uid);
  for (let attempt = 0; attempt < 4; attempt++) {
    const code = `${slug(name)}-${Math.random().toString(36).slice(2, 6)}`;
    if ((await getDoc(doc(db(), 'affiliateCodes', code))).exists()) continue;
    const batch = writeBatch(db());
    batch.set(doc(db(), 'affiliates', user.uid), { code, name: name.trim().slice(0, 100), ...(parent && { parent }), createdAt: serverTimestamp() });
    batch.set(doc(db(), 'affiliateCodes', code), { uid: user.uid });
    await batch.commit();
    return code;
  }
  throw new Error('Couldn’t make your affiliate code. Try again.');
}

export const loadPayoutDetails = async (uid: string) => ((await getDoc(doc(db(), 'affiliatePrivate', uid)).catch(() => null))?.data()?.payout as string | undefined) ?? '';
export const savePayoutDetails = (uid: string, payout: string) => setDoc(doc(db(), 'affiliatePrivate', uid), { payout: payout.trim().slice(0, 1000), updatedAt: serverTimestamp() });

async function call<T>(payload: unknown): Promise<T> {
  const token = await auth().currentUser?.getIdToken();
  const res = await fetch('/api/affiliate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
    body: JSON.stringify(payload),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error ?? 'Couldn’t load the earnings.');
  return json as T;
}

// Their earnings, worked out from Stripe; billing: false where payments aren't set up (no earnings to show)
export const fetchStats = (fresh = false) => call<{ billing: boolean; stats?: AffiliateStats }>({ action: 'stats', fresh });

// Their membership: Stripe's checkout to start it, and Stripe's billing page to change or cancel it
export const startMembership = async () => (await call<{ url: string }>({ action: 'subscribe', email: auth().currentUser?.email ?? undefined })).url;
export const manageMembership = async () => (await call<{ url: string }>({ action: 'manage' })).url;

// The Corprax team: every affiliate, and recording a payout made
export type AffiliateRow = { uid: string; name: string; code: string; parent: string; stats: AffiliateStats | null };
export const fetchAllAffiliates = (fresh = false) => call<{ billing: boolean; affiliates?: AffiliateRow[] }>({ action: 'all', fresh });
export const recordPayout = (uid: string, pence: number, note: string) =>
  addDoc(collection(db(), 'affiliatePayouts'), { uid, pence, note: note.slice(0, 300), at: serverTimestamp(), by: auth().currentUser?.uid ?? '' });

// Payouts made to them, newest first
export type Payout = { pence: number; note: string; at: string };
export async function myPayouts(uid: string): Promise<Payout[]> {
  const snap = await getDocs(query(collection(db(), 'affiliatePayouts'), where('uid', '==', uid)));
  return snap.docs
    .map((d) => ({ pence: Number(d.data().pence ?? 0), note: String(d.data().note ?? ''), at: d.data().at?.toDate?.().toISOString() ?? '' }))
    .sort((a, b) => b.at.localeCompare(a.at));
}

// The affiliates who joined through their link
export type SubAffiliate = { name: string; code: string; joined: string };
export async function mySubAffiliates(code: string): Promise<SubAffiliate[]> {
  const snap = await getDocs(query(collection(db(), 'affiliates'), where('parent', '==', code)));
  return snap.docs
    .map((d) => ({ name: String(d.data().name ?? ''), code: String(d.data().code ?? ''), joined: d.data().createdAt?.toDate?.().toISOString() ?? '' }))
    .sort((a, b) => b.joined.localeCompare(a.joined));
}
