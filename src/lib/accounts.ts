import {
  GoogleAuthProvider,
  User as FirebaseUser,
  createUserWithEmailAndPassword,
  signInWithPopup,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
  updateProfile,
} from 'firebase/auth';
import { collection, deleteField, doc, getDoc, getDocs, onSnapshot, query, serverTimestamp, setDoc, updateDoc, where, writeBatch } from 'firebase/firestore';
import { answered, auth, db, googlePopup } from './firebase';
import { domainOf, isFreeEmail } from './emailDomains';
import { PASSWORD_HELP, passwordOk } from './password';
import { validRef } from './affiliates';
import { AFFILIATES_OPEN } from './features';
import type { SectorId } from './sectors';

// What a company sign-up gives before its email is verified, kept on the account until the company is made
export interface CompanySetup {
  name: string;
  website: string;
  noWorkEmail: boolean;
  // The sector it hires in
  sector?: SectorId;
  // What the company does, its teams, tools and processes, in its own words: its first Company Map is drafted from
  // this (prompt-first, 2026-12-01). Kept on the person's own account, which only they and the company owner can read
  about?: string;
  // Joining a company already on Corprax instead of setting one up: its id, picked by name at sign-up. Its owner
  // approves them (user, 2026-12-07)
  joinCompanyId?: string;
  // Set up from the affiliate programme (named after them); otherwise made like any company sign-up's, company check
  // included
  affiliate?: boolean;
}

/**
 * Accounts, kept in Firestore. firestore.rules enforces the same rules on the server, so none of this can be
 * skipped from the browser.
 *
 * - Candidates sign up with any email and are active once they verify it.
 * - Companies sign up with a work email. Once it's verified, the first person from a domain creates the company
 *   (its id is the domain) and runs it; colleagues from the same domain ask to join and the owner approves them.
 * - Sign-ups without a work email go to the Corprax team for review.
 */

export type AccountRole = 'candidate' | 'recruiter' | 'admin';
// setup: a company sign-up waiting on email verification before its company is created or joined
export type AccountStatus = 'setup' | 'active' | 'pending-approval' | 'pending-review' | 'rejected';

export interface Account {
  uid: string;
  email: string;
  name: string;
  role: AccountRole;
  status: AccountStatus;
  companyId?: string;
  // A photo they uploaded (company staff; candidates keep theirs on their profile), a small data URL
  photo?: string;
  // What a company sign-up entered, used once the email is verified
  companySetup?: CompanySetup;
}

export interface Company {
  id: string;
  name: string;
  website: string;
  // The email domain it belongs to; companies under review have none
  domain?: string;
  ownerUid: string;
  ownerName: string;
  // Only for the Corprax team's review queue, from the owner's account; companies' records are public, so it isn't kept there
  ownerEmail?: string;
  status: 'active' | 'pending-review' | 'rejected';
  // The sector it hires in, picked at sign-up and changed on Your jobs
  sector?: SectorId;
  // The plan it pays for, set by the Corprax team
  plan?: 'free' | 'per-job' | 'starter' | 'growth' | 'scale' | 'enterprise';
  // Work (Agents, Automations, Company Map) opened for this company while it's closed to the rest (user, 2026-12-14),
  // set by the Corprax team
  workBeta?: boolean;
}

export interface MemberRequest {
  uid: string;
  name: string;
  email: string;
  status: 'pending-approval' | 'active' | 'rejected';
  requestedAt?: { toDate?: () => Date };
}

const userRef = (uid: string) => doc(db(), 'users', uid);
const companyRef = (id: string) => doc(db(), 'companies', id);
const memberRef = (companyId: string, uid: string) => doc(db(), 'companies', companyId, 'members', uid);

// Firebase's messages, in plain words
export function accountError(err: unknown): string {
  const code = (err as { code?: string })?.code ?? '';
  const messages: Record<string, string> = {
    'auth/email-already-in-use': 'There is already an account with this email. Sign in instead.',
    'auth/invalid-email': "That doesn't look like an email address.",
    'auth/weak-password': PASSWORD_HELP,
    'auth/password-does-not-meet-requirements': PASSWORD_HELP,
    'auth/invalid-credential': "That email and password don't match an account.",
    'auth/wrong-password': "That email and password don't match an account.",
    'auth/user-not-found': "That email and password don't match an account.",
    'auth/too-many-requests': 'Too many attempts. Wait a few minutes and try again.',
    'auth/network-request-failed': "Couldn't reach Corprax. Check your connection.",
    'permission-denied': "You don't have permission to do that.",
    'auth/popup-closed-by-user': 'The Google window was closed before signing in finished.',
    'auth/popup-blocked': 'Your browser blocked the Google window. Allow pop-ups for Corprax and try again.',
    'auth/user-mismatch': 'That’s a different account. Confirm with the account you’re signed in with.',
    'auth/requires-recent-login': 'For your safety, sign out, sign in again, then try once more.',
    'auth/account-exists-with-different-credential': 'This email already has a Corprax password. Sign in with your password instead.',
  };
  return messages[code] ?? (err instanceof Error ? err.message : 'Something went wrong. Try again.');
}

export async function signUp(input: {
  role: 'candidate' | 'recruiter';
  name: string;
  email: string;
  password: string;
  company?: CompanySetup;
}) {
  if (!passwordOk(input.password)) throw Object.assign(new Error(), { code: 'auth/weak-password' });
  const { user } = await createUserWithEmailAndPassword(auth(), input.email.trim(), input.password);
  await updateProfile(user, { displayName: input.name.trim() });
  await createAccount(user, input);
  await sendEmailVerification(user, verifyLinkSettings());
}

// The Corprax account for someone just signed up: a candidate, or a company sign-up waiting to set up its company
export const createAccount = (
  user: FirebaseUser,
  input: { role: 'candidate' | 'recruiter'; name: string; company?: CompanySetup }
) =>
  setDoc(userRef(user.uid), {
    email: user.email,
    name: input.name.trim(),
    role: input.role,
    status: input.role === 'candidate' ? 'active' : 'setup',
    ...(input.company && { companySetup: input.company }),
    createdAt: serverTimestamp(),
  });

// An affiliate signing up (src/components/AffiliatePage.tsx) gets a business account, set up without asking anything:
// the company is named after them (they can rename it), and it's made like any company sign-up's once they verify
// (user, 2026-12-07)
const affiliateCompany = (name: string, email: string): CompanySetup => ({ name: name.trim(), website: '', noWorkEmail: isFreeEmail(email), affiliate: true });
export const createAffiliateAccount = (user: FirebaseUser, name: string) =>
  createAccount(user, { role: 'recruiter', name, company: affiliateCompany(name, user.email ?? '') });
export async function signUpAffiliate(input: { name: string; email: string; password: string }) {
  await signUp({ role: 'recruiter', name: input.name, email: input.email, password: input.password, company: affiliateCompany(input.name, input.email) });
}

// Signing in or up with a Google account. Its email comes verified; whether there's a Corprax account yet is returned
export async function continueWithGoogle() {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const { user } = await signInWithPopup(auth(), provider, googlePopup);
  const hasAccount = (await getDoc(userRef(user.uid))).exists();
  return { user, hasAccount };
}

export const signedInWithGoogle = (user: FirebaseUser) => user.providerData.some((p) => p.providerId === 'google.com');

export const signIn = (email: string, password: string) => signInWithEmailAndPassword(auth(), email.trim(), password);
export const signOut = () => firebaseSignOut(auth());
// Said everywhere Corprax has just sent someone an email (user, 2026-12-30)
export const CHECK_JUNK = 'Can’t see it? Check your junk or spam folder.';
export const resetPassword = (email: string) => sendPasswordResetEmail(auth(), email.trim());
// After the link in the verification email, people come back to the Corprax page they signed up on
const verifyLinkSettings = () => (typeof window !== 'undefined' ? { url: `${window.location.origin}/` } : undefined);
export const resendVerification = () => sendEmailVerification(auth().currentUser!, verifyLinkSettings());

// After the link in the email is clicked: refresh, so the server sees the address as verified
export async function refreshVerification(user: FirebaseUser) {
  await user.reload();
  if (auth().currentUser?.emailVerified) await auth().currentUser!.getIdToken(true);
  return !!auth().currentUser?.emailVerified;
}

// A company sign-up's next step once their email is verified: create the company, ask to join it, or go to review
export async function finishCompanySetup(account: Account) {
  const setup = account.companySetup ?? { name: '', website: '', noWorkEmail: true };
  const batch = writeBatch(db());
  // Came through an affiliate's link in the last 45 days: the company is theirs (server/affiliates.ts)
  const referredBy = setup.joinCompanyId || !AFFILIATES_OPEN ? null : await validRef(account.uid).catch(() => null);
  if (setup.joinCompanyId) {
    batch.set(memberRef(setup.joinCompanyId, account.uid), { name: account.name, email: account.email, status: 'pending-approval', requestedAt: serverTimestamp() });
    batch.update(userRef(account.uid), { status: 'pending-approval', companyId: setup.joinCompanyId });
    return batch.commit();
  }
  // No work email: the company opens at once under its own id (no Corprax check since 2026-12-18; the id keeps its old
  // "review-" prefix so older records and the rules stay in step). The Corprax team sees every company in the admin panel
  if (setup.noWorkEmail || isFreeEmail(account.email)) {
    const id = `review-${account.uid}`;
    batch.set(companyRef(id), {
      name: setup.name,
      website: setup.website,
      ...(setup.sector && { sector: setup.sector }),
      ownerUid: account.uid,
      ownerName: account.name,
      ...(referredBy && { referredBy }),
      status: 'active',
      createdAt: serverTimestamp(),
    });
    batch.update(userRef(account.uid), { status: 'active', companyId: id });
    return batch.commit();
  }

  const domain = domainOf(account.email);
  const existing = await getDoc(companyRef(domain));
  if (existing.exists()) {
    batch.set(memberRef(domain, account.uid), { name: account.name, email: account.email, status: 'pending-approval', requestedAt: serverTimestamp() });
    batch.update(userRef(account.uid), { status: 'pending-approval', companyId: domain });
  } else {
    batch.set(companyRef(domain), {
      name: setup.name,
      website: setup.website,
      ...(setup.sector && { sector: setup.sector }),
      domain,
      ownerUid: account.uid,
      ownerName: account.name,
      ...(referredBy && { referredBy }),
      status: 'active',
      createdAt: serverTimestamp(),
    });
    batch.update(userRef(account.uid), { status: 'active', companyId: domain });
  }
  return batch.commit();
}

// Companies on Corprax a sign-up can ask to join, found by name (approved ones only; their records are public)
let activeCompanies: Promise<{ id: string; name: string; website: string }[]> | null = null;
export async function findCompanies(text: string) {
  activeCompanies ??= getDocs(query(collection(db(), 'companies'), where('status', '==', 'active')))
    .then((snap) => snap.docs.map((d) => ({ id: d.id, name: String(d.data().name ?? ''), website: String(d.data().website ?? '') })))
    .catch((err) => {
      activeCompanies = null;
      throw err;
    });
  const q = text.trim().toLowerCase();
  if (q.length < 2) return [];
  return (await activeCompanies)
    .filter((c) => c.name.toLowerCase().includes(q) || c.id.includes(q))
    .sort((a, b) => Number(!a.name.toLowerCase().startsWith(q)) - Number(!b.name.toLowerCase().startsWith(q)) || a.name.localeCompare(b.name))
    .slice(0, 8);
}

// The company an email domain already belongs to, to tell a sign-up they'll be joining it
export async function companyForDomain(domain: string): Promise<Company | null> {
  const snap = await getDoc(companyRef(domain));
  return snap.exists() ? ({ id: snap.id, ...snap.data() } as Company) : null;
}

// onError: it couldn't be read (offline, a dropped connection). Without it the app waited on the loading screen forever
export function watchAccount(uid: string, onChange: (account: Account | null) => void, onError?: (err: unknown) => void) {
  return onSnapshot(
    userRef(uid),
    { includeMetadataChanges: true },
    (snap) => answered(snap, snap.exists()) && onChange(snap.exists() ? ({ uid, ...snap.data() } as Account) : null),
    (err) => {
      console.error('Loading the account failed', err);
      onError?.(err);
    }
  );
}

// The owner changing the sector the company hires in
export const updateCompanySector = (companyId: string, sector: SectorId) => updateDoc(companyRef(companyId), { sector });

export function watchCompany(id: string, onChange: (company: Company | null) => void, onError?: (err: unknown) => void) {
  return onSnapshot(
    companyRef(id),
    { includeMetadataChanges: true },
    (snap) => answered(snap, snap.exists()) && onChange(snap.exists() ? ({ id, ...snap.data() } as Company) : null),
    (err) => {
      console.error('Loading the company failed', err);
      onError?.(err);
    }
  );
}

// The company owner's view of colleagues asking to join
export function watchMemberRequests(companyId: string, onChange: (requests: MemberRequest[]) => void) {
  return onSnapshot(collection(db(), 'companies', companyId, 'members'), (snap) =>
    onChange(snap.docs.map((d) => ({ uid: d.id, ...d.data() }) as MemberRequest))
  );
}

export async function decideMember(companyId: string, uid: string, approve: boolean) {
  const status = approve ? 'active' : 'rejected';
  const batch = writeBatch(db());
  batch.update(memberRef(companyId, uid), { status });
  batch.update(userRef(uid), { status });
  return batch.commit();
}

// Leaving a company as a colleague, or taking back a request to join one (user, 2026-12-18). The owner can't: a company
// is never left ownerless (they close it by deleting their account). The account stays a business account and goes
// back to choosing a company (AccountScreens' ChooseCompany); the company keeps everything they made there
export async function leaveCompany(account: Account) {
  if (!account.companyId) return;
  const batch = writeBatch(db());
  batch.delete(memberRef(account.companyId, account.uid));
  batch.update(userRef(account.uid), { status: 'setup', companyId: deleteField(), companySetup: deleteField() });
  return batch.commit();
}

// After leaving: join another company or set one up. A new company under a work domain whose company they just left
// can't take the domain, so it goes to the Corprax team's check like a sign-up without a work email
export async function chooseCompany(account: Account, setup: CompanySetup) {
  let next = setup;
  if (!setup.joinCompanyId && !setup.noWorkEmail && !isFreeEmail(account.email) && (await getDoc(companyRef(domainOf(account.email)))).exists())
    next = { ...setup, noWorkEmail: true };
  return finishCompanySetup({ ...account, companySetup: next });
}

// Someone still waiting from before the check was removed (2026-12-18) opens their own company themselves
export async function openOwnCompany(account: Account) {
  const id = account.companyId ?? `review-${account.uid}`;
  const batch = writeBatch(db());
  const snap = await getDoc(companyRef(id));
  if (snap.exists()) {
    if (snap.data().status === 'pending-review') batch.update(companyRef(id), { status: 'active' });
  } else {
    const setup = account.companySetup;
    batch.set(companyRef(id), {
      name: setup?.name?.trim() || `${account.name}'s company`,
      website: setup?.website ?? '',
      ...(setup?.sector && { sector: setup.sector }),
      ownerUid: account.uid,
      ownerName: account.name,
      status: 'active',
      createdAt: serverTimestamp(),
    });
  }
  batch.update(userRef(account.uid), { status: 'active', companyId: id });
  return batch.commit();
}

// Every company on Corprax for the Corprax team (admin panel), newest first, with its owner's email
export type AdminCompany = Company & { createdAt?: { toDate?: () => Date } };
export async function allCompanies(): Promise<AdminCompany[]> {
  const snap = await getDocs(collection(db(), 'companies'));
  const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }) as AdminCompany);
  const emails = new Map<string, string | undefined>();
  await Promise.all(
    [...new Set(list.map((c) => c.ownerUid).filter(Boolean))].map(async (uid) => emails.set(uid, (await getDoc(userRef(uid)).catch(() => null))?.data()?.email))
  );
  return list
    .map((c) => ({ ...c, ownerEmail: emails.get(c.ownerUid) }))
    .sort((a, b) => (b.createdAt?.toDate?.()?.getTime() ?? 0) - (a.createdAt?.toDate?.()?.getTime() ?? 0));
}

// Everyone who's signed up, for the Corprax team (admin panel), newest first: candidates and company accounts, not the
// team itself. company: the one they opened or joined, or the name they gave if they haven't finished signing up
export interface SignUp {
  uid: string;
  name: string;
  email: string;
  kind: 'candidate' | 'company';
  company?: string;
  status: AccountStatus;
  at?: Date;
}
export async function allSignUps(): Promise<SignUp[]> {
  const [users, companies] = await Promise.all([getDocs(collection(db(), 'users')), getDocs(collection(db(), 'companies'))]);
  const names = new Map(companies.docs.map((d) => [d.id, d.data().name as string | undefined]));
  return users.docs
    .map((d) => ({ uid: d.id, ...d.data() }) as Account & { createdAt?: { toDate?: () => Date } })
    .filter((a) => a.role === 'candidate' || a.role === 'recruiter')
    .map((a) => {
      const company = a.role === 'recruiter' ? (a.companyId && names.get(a.companyId)) || a.companySetup?.name?.trim() : undefined;
      return { uid: a.uid, name: a.name ?? '', email: a.email ?? '', kind: a.role === 'recruiter' ? ('company' as const) : ('candidate' as const), status: a.status, at: a.createdAt?.toDate?.(), ...(company && { company }) };
    })
    .sort((a, b) => (b.at?.getTime() ?? 0) - (a.at?.getTime() ?? 0));
}

export type ReviewCompany = Company & { needsFix?: 'missing-company' | 'company-status' };

// The Corprax team suspends a company (approve false) or opens it again, with its owner's account. A missing record is
// recreated; with no name it asks for one first (askName), so a company is never named after the person
export async function decideCompany(company: ReviewCompany, approve: boolean, askName?: () => string | null) {
  if (approve && company.needsFix === 'missing-company' && !company.name.trim()) {
    const name = askName?.()?.trim();
    if (!name) return;
    company = { ...company, name };
  }
  const status = approve ? 'active' : 'rejected';
  const batch = writeBatch(db());
  if (company.needsFix === 'missing-company')
    batch.set(companyRef(company.id), {
      name: company.name,
      website: company.website,
      ownerUid: company.ownerUid,
      ownerName: company.ownerName,
      status,
      createdAt: serverTimestamp(),
    });
  else batch.update(companyRef(company.id), { status });
  batch.update(userRef(company.ownerUid), { status, companyId: company.id });
  return batch.commit();
}

export const renameAccount = (uid: string, name: string) => updateDoc(userRef(uid), { name: name.trim() });

// Your own name, on your account (the rules let anyone change only their name)
export const updateAccountName = (uid: string, name: string) => updateDoc(userRef(uid), { name: name.trim() });
// Their sign-in's email changed (Account settings → the link sent to the new address): the account follows it
export const syncAccountEmail = (uid: string, email: string) => updateDoc(userRef(uid), { email });
// Your own photo (src/lib/imageUpload.ts), or null to take it off
export const updateAccountPhoto = (uid: string, photo: string | null) => updateDoc(userRef(uid), { photo: photo ?? deleteField() });

// A company's public details, changed by its owner or the Corprax team. The plan and status are never touched here
export type CompanyInfo = Pick<Company, 'name' | 'website'> & { logo: string; industry: string; headquarters: string; companySize: string; description: string; techStack?: string[] };
export const updateCompanyInfo = (companyId: string, info: CompanyInfo) => updateDoc(companyRef(companyId), { ...info });
// Corprax's tests the company took off its own lists
export const setHiddenTests = (companyId: string, ids: string[]) => updateDoc(companyRef(companyId), { hiddenTests: ids });
