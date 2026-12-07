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

// How an affiliate is paid (bank transfer, by the Corprax team): kept in affiliatePrivate/{uid}, read only by them and
// the team. UK accounts by sort code and account number; anywhere else by IBAN and SWIFT/BIC
export type PayoutDetails = {
  payee: 'individual' | 'business';
  accountName: string;
  businessName?: string;
  companyNumber?: string;
  vatNumber?: string;
  addressLine: string;
  city: string;
  postcode: string;
  country: string;
  method: 'uk' | 'international';
  sortCode?: string;
  accountNumber?: string;
  iban?: string;
  swift?: string;
  bankName?: string;
  bankCountry?: string;
  email?: string;
};
export const EMPTY_PAYOUT: PayoutDetails = { payee: 'individual', accountName: '', addressLine: '', city: '', postcode: '', country: 'United Kingdom', method: 'uk' };

const digits = (v = '') => v.replace(/\D/g, '');
const compact = (v = '') => v.replace(/\s+/g, '').toUpperCase();
// An IBAN's own check (ISO 13616): move the first four characters to the end, letters to numbers, the result mod 97 is 1
export function ibanValid(raw: string): boolean {
  const iban = compact(raw);
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(iban)) return false;
  const moved = iban.slice(4) + iban.slice(0, 4);
  let rest = 0;
  for (const ch of moved) {
    const n = /[A-Z]/.test(ch) ? String(ch.charCodeAt(0) - 55) : ch;
    for (const d of n) rest = (rest * 10 + Number(d)) % 97;
  }
  return rest === 1;
}

// What's wrong or missing, by field (empty when the details are complete and well-formed)
export function payoutProblems(d: PayoutDetails): Partial<Record<keyof PayoutDetails, string>> {
  const p: Partial<Record<keyof PayoutDetails, string>> = {};
  if (d.accountName.trim().length < 2) p.accountName = 'Enter the name on the account.';
  if (d.payee === 'business' && !d.businessName?.trim()) p.businessName = 'Enter the business name.';
  if (!d.addressLine.trim()) p.addressLine = 'Enter the address.';
  if (!d.city.trim()) p.city = 'Enter the town or city.';
  if (!d.postcode.trim()) p.postcode = 'Enter the postcode.';
  if (!d.country.trim()) p.country = 'Enter the country.';
  if (d.method === 'uk') {
    if (digits(d.sortCode).length !== 6) p.sortCode = 'A sort code is 6 digits, e.g. 12-34-56.';
    if (!/^\d{8}$/.test(digits(d.accountNumber))) p.accountNumber = 'A UK account number is 8 digits.';
  } else {
    if (!ibanValid(d.iban ?? '')) p.iban = 'That IBAN isn’t valid. Check it against your bank statement.';
    if (!/^[A-Z]{4}[A-Z]{2}[A-Z0-9]{2}([A-Z0-9]{3})?$/.test(compact(d.swift))) p.swift = 'A SWIFT/BIC code is 8 or 11 characters, e.g. NWBKGB2L.';
    if (!d.bankName?.trim()) p.bankName = 'Enter the bank’s name.';
    if (!d.bankCountry?.trim()) p.bankCountry = 'Enter the bank’s country.';
  }
  if (d.email?.trim() && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(d.email.trim())) p.email = 'That email doesn’t look right.';
  return p;
}

// Tidied for saving: codes in their usual form, only the fields for the chosen method and payee
export function cleanPayout(d: PayoutDetails): PayoutDetails {
  const t = (v?: string) => (v ?? '').trim().slice(0, 140);
  const sc = digits(d.sortCode);
  return {
    payee: d.payee,
    accountName: t(d.accountName),
    ...(d.payee === 'business' && { businessName: t(d.businessName), companyNumber: t(d.companyNumber), vatNumber: compact(d.vatNumber).slice(0, 20) }),
    addressLine: t(d.addressLine),
    city: t(d.city),
    postcode: t(d.postcode).toUpperCase(),
    country: t(d.country),
    method: d.method,
    ...(d.method === 'uk'
      ? { sortCode: `${sc.slice(0, 2)}-${sc.slice(2, 4)}-${sc.slice(4, 6)}`, accountNumber: digits(d.accountNumber) }
      : { iban: compact(d.iban).replace(/(.{4})/g, '$1 ').trim(), swift: compact(d.swift), bankName: t(d.bankName), bankCountry: t(d.bankCountry) }),
    ...(d.email?.trim() && { email: d.email.trim().slice(0, 140) }),
  };
}

// As the Corprax team reads it to make the transfer
export function formatPayout(d: PayoutDetails | null): string {
  if (!d) return '';
  return [
    d.payee === 'business' ? `${d.businessName} (business)${d.companyNumber ? ` · Co. ${d.companyNumber}` : ''}${d.vatNumber ? ` · VAT ${d.vatNumber}` : ''}` : 'Individual',
    `Account name: ${d.accountName}`,
    d.method === 'uk' ? `Sort code ${d.sortCode} · Account ${d.accountNumber}` : `IBAN ${d.iban} · SWIFT ${d.swift}\n${d.bankName}, ${d.bankCountry}`,
    `${d.addressLine}, ${d.city} ${d.postcode}, ${d.country}`,
    d.email ? `Remittance: ${d.email}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

export async function loadPayoutDetails(uid: string): Promise<PayoutDetails | null> {
  const snap = await getDoc(doc(db(), 'affiliatePrivate', uid)).catch(() => null);
  const d = snap?.data()?.details as PayoutDetails | undefined;
  return d && d.accountName ? { ...EMPTY_PAYOUT, ...d } : null;
}
export const savePayoutDetails = (uid: string, d: PayoutDetails) => setDoc(doc(db(), 'affiliatePrivate', uid), { details: cleanPayout(d), updatedAt: serverTimestamp() });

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
