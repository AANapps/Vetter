import {
  EmailAuthProvider,
  GoogleAuthProvider,
  User as FirebaseUser,
  deleteUser,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
} from 'firebase/auth';
import {
  DocumentReference,
  QueryConstraint,
  collection,
  collectionGroup,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, googlePopup } from './firebase';
import { aiFetch } from './aiRequest';
import type { Account } from './accounts';

/**
 * Deleting an account (UK GDPR / Australian Privacy Act right to erasure; src/data/legal.ts says what we promise).
 *
 * - Candidates and company colleagues delete their own account at once (Delete account in the account menu): their
 *   profile, results, answers, applications, invitations, hiring notes about them, posts, notifications, team
 *   memberships and affiliate details go, then their account record, then their sign-in.
 * - A company owner asks the Corprax team instead (deletionRequests): closing a company deletes its jobs, tests,
 *   applicants and map for everyone in it, and stops its subscription. The team does it from the admin panel's Accounts
 *   tab, within 30 days.
 * - The Corprax team can delete anyone's account. There's no admin key on the server, so it can't remove the sign-in
 *   itself: it leaves a deletedAccounts/{uid} mark (no personal data), and the sign-in deletes itself the next time
 *   it's used (useAccount.ts). The admin can also remove it at once in the Firebase console.
 *
 * Kept, as the law requires: invoices and payments in Stripe (tax records) and affiliate payouts made. firestore.rules
 * lets each person delete exactly these records of theirs.
 */

type Ref = DocumentReference;

// Small batches: the rules look up a few records for each delete, and a batch may only look up so many
async function deleteAll(refs: Ref[]) {
  const unique = [...new Map(refs.map((r) => [r.path, r])).values()];
  for (let i = 0; i < unique.length; i += 10) {
    const batch = writeBatch(db());
    unique.slice(i, i + 10).forEach((r) => batch.delete(r));
    await batch.commit();
  }
  return unique.length;
}

// A search that fails names what it was looking in, so a deletion that stops part-way can be traced
const named = (where: string) => (err: unknown): never => {
  console.error(`[account deletion] ${where}`, err);
  throw err;
};
const found = async (path: string, ...constraints: QueryConstraint[]) =>
  (await getDocs(query(collection(db(), path), ...constraints)).catch(named(path))).docs.map((d) => d.ref);
const foundGroup = async (group: string, ...constraints: QueryConstraint[]) =>
  (await getDocs(query(collectionGroup(db(), group), ...constraints)).catch(named(group))).docs.map((d) => d.ref);

// Everything personal to one account (not their company's own work). The account record itself is left to the caller,
// to go last: the rules look it up while the rest is deleted
// Records found by email address are only open to someone whose email is verified (or the Corprax team)
async function personalRecords(uid: string, email: string, companyId?: string, byEmail = true): Promise<Ref[]> {
  const d = db();
  const mail = byEmail ? email.trim().toLowerCase() : '';
  const [applications, invitations, emailInvites, submissions, notifications, posts, comments, kudos, teamByUid, teamByEmail, assignments, signups, codes, trials] = await Promise.all([
    found('applications', where('candidateId', '==', uid)),
    foundGroup('invitations', where('candidateId', '==', uid)),
    mail ? foundGroup('emailInvites', where('email', '==', mail)) : [],
    found('submissions', where('candidateId', '==', uid)),
    found('notifications', where('userId', '==', uid)),
    found('posts', where('authorId', '==', uid)),
    found('comments', where('authorId', '==', uid)),
    found('kudos', where('uid', '==', uid)),
    found('teamMembers', where('uid', '==', uid)),
    mail ? found('teamMembers', where('email', '==', mail)) : [],
    found('assignments', where('uid', '==', uid)),
    found('docSigns', where('uid', '==', uid)),
    found('courseSignups', where('uid', '==', uid)),
    found('affiliateCodes', where('uid', '==', uid)),
    found('trials', where('takenBy', '==', uid)),
  ]);
  // A company's hiring notes about them can't be read by them, so they're found by id: <job>__<uid>, for every job they
  // applied to or were sent
  const jobIds = new Set([...applications, ...invitations].map((r) => (r.parent.id === 'invitations' ? r.parent.parent!.id : r.id.split('__')[0])));
  const leads = [...jobIds].map((jobId) => doc(d, 'leads', `${jobId}__${uid}`));
  return [
    ...applications,
    ...invitations,
    ...emailInvites,
    ...submissions,
    ...leads,
    ...notifications,
    ...posts,
    ...comments,
    ...kudos,
    ...teamByUid,
    ...teamByEmail,
    ...assignments,
    ...signups,
    ...codes,
    ...trials,
    doc(d, 'profiles', uid),
    doc(d, 'profileDetails', uid),
    doc(d, 'follows', uid),
    doc(d, 'affiliates', uid),
    doc(d, 'affiliatePrivate', uid),
    doc(d, 'deletionRequests', uid),
    ...(companyId ? [doc(d, 'companies', companyId, 'members', uid), doc(d, 'companies', companyId, 'mapRoles', uid)] : []),
  ];
}

// --- Deleting your own account ---

export const isGoogleSignIn = (user: FirebaseUser) => user.providerData.some((p) => p.providerId === 'google.com');
export const hasPassword = (user: FirebaseUser) => user.providerData.some((p) => p.providerId === 'password');

// Whether they must ask the Corprax team: they own a company
export const ownsItsCompany = (account: Account, ownerUid?: string) => !!account.companyId && ownerUid === account.uid;

// Firebase only deletes a sign-in used in the last few minutes, so they confirm it's them first
export async function confirmItsYou(password?: string) {
  const user = auth().currentUser;
  if (!user) throw new Error('You’re not signed in.');
  if (hasPassword(user) && password) return reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email ?? '', password));
  if (isGoogleSignIn(user)) return reauthenticateWithPopup(user, new GoogleAuthProvider(), googlePopup);
  throw new Error('Enter your password.');
}

// Everything of theirs, then their account, then their sign-in. Call confirmItsYou first
export async function deleteMyAccount(account: Account) {
  const user = auth().currentUser;
  if (!user || user.uid !== account.uid) throw new Error('You’re not signed in.');
  await deleteAll(await personalRecords(account.uid, account.email || user.email || '', account.companyId, user.emailVerified));
  // Marked first, so if the sign-in can't be deleted now it deletes itself the next time it's used
  await setDoc(doc(db(), 'deletedAccounts', account.uid), { deletedAt: serverTimestamp() });
  await deleteDoc(doc(db(), 'users', account.uid));
  await deleteUser(user).catch(() => auth().signOut());
  forgetThisDevice();
}

// What the site kept in this browser (drafts, chats, settings)
function forgetThisDevice() {
  try {
    localStorage.clear();
    sessionStorage.clear();
  } catch {
    // Storage blocked: nothing kept
  }
}

// A company owner asking the Corprax team to close their company and delete their account
export async function requestCompanyClosure(account: Account, companyName: string, reason: string) {
  await setDoc(doc(db(), 'deletionRequests', account.uid), {
    uid: account.uid,
    email: auth().currentUser?.email ?? account.email,
    name: account.name,
    companyId: account.companyId ?? '',
    companyName,
    reason: reason.trim().slice(0, 1000),
    requestedAt: serverTimestamp(),
  });
}

export async function closureRequested(uid: string) {
  return (await getDoc(doc(db(), 'deletionRequests', uid))).exists();
}
export const cancelClosureRequest = (uid: string) => deleteDoc(doc(db(), 'deletionRequests', uid));

// --- Deleted by the Corprax team ---

// Signed in to an account the Corprax team deleted: the sign-in goes too. Firebase may want a fresh sign-in for that;
// then it's signed out, and goes at the next sign-in
export async function removeDeletedSignIn(user: FirebaseUser): Promise<boolean> {
  const mark = await getDoc(doc(db(), 'deletedAccounts', user.uid)).catch(() => null);
  if (!mark?.exists()) return false;
  forgetThisDevice();
  await deleteUser(user).catch(() => auth().signOut());
  return true;
}

// --- The Corprax team (admin panel) ---

export interface DeletionRequest {
  uid: string;
  email: string;
  name: string;
  companyId: string;
  companyName: string;
  reason?: string;
  requestedAt?: Date;
}

export async function listDeletionRequests(): Promise<DeletionRequest[]> {
  const snap = await getDocs(collection(db(), 'deletionRequests'));
  return snap.docs
    .map((d) => {
      const data = d.data();
      return { ...(data as DeletionRequest), requestedAt: data.requestedAt?.toDate?.() };
    })
    .sort((a, b) => (a.requestedAt?.getTime() ?? 0) - (b.requestedAt?.getTime() ?? 0));
}

export type FoundAccount = Account & { ownsCompany: boolean };

export async function findAccount(text: string): Promise<FoundAccount | null> {
  const q = text.trim();
  if (!q) return null;
  const byId = await getDoc(doc(db(), 'users', q));
  const snap = byId.exists() ? byId : (await getDocs(query(collection(db(), 'users'), where('email', '==', q)))).docs[0];
  if (!snap) return null;
  const account = { uid: snap.id, ...(snap.data() as Omit<Account, 'uid'>) };
  const company = account.companyId ? await getDoc(doc(db(), 'companies', account.companyId)) : null;
  return { ...account, ownsCompany: company?.data()?.ownerUid === account.uid };
}

// One person's account: their records, their account, and a mark so their sign-in deletes itself. Their company stays
export async function adminDeleteAccount(account: Pick<Account, 'uid' | 'email' | 'companyId'>) {
  const count = await deleteAll(await personalRecords(account.uid, account.email ?? '', account.companyId));
  await setDoc(doc(db(), 'deletedAccounts', account.uid), { deletedAt: serverTimestamp() });
  await deleteDoc(doc(db(), 'users', account.uid));
  return count + 1;
}

// Every subcollection under a company (the Company Map and its work, roles and join requests)
// (mapMeta holds two set records, added by name)
const COMPANY_SUBCOLLECTIONS = ['mapNodes', 'mapEdges', 'mapAudit', 'mapScenarios', 'mapRuns', 'mapSuites', 'mapForecasts', 'mapReports', 'mapConnections', 'mapTools', 'agentMsgs', 'agentTasks', 'mapRoles', 'members'];

// Closing a company: its subscriptions stop, everything it made or received goes, colleagues are let go (they can set
// up or join another company), then its owner's account. Returns what to tell the admin
export async function adminCloseCompany(companyId: string, onStep: (step: string) => void = () => {}): Promise<{ deleted: number; billing: string }> {
  const d = db();
  const company = await getDoc(doc(d, 'companies', companyId));
  const ownerUid = company.data()?.ownerUid as string | undefined;

  onStep('Stopping its subscription');
  let billing = 'No subscription to stop.';
  try {
    const res = await aiFetch('/api/billing', { action: 'admin-close', companyId });
    const body = await res.json().catch(() => ({}));
    if (res.ok) billing = body.cancelled ? `${body.cancelled} subscription${body.cancelled === 1 ? '' : 's'} cancelled in Stripe.` : billing;
    else billing = `Stripe: ${body.error ?? res.status}. Check for a subscription by hand.`;
  } catch {
    billing = 'Couldn’t reach Stripe. Check for a subscription by hand.';
  }

  onStep('Finding everything the company holds');
  const by = (path: string, field = 'businessId') => found(path, where(field, '==', companyId));
  const jobs = await by('jobs');
  const lists = await Promise.all([
    ...jobs.flatMap((j) => [found(`jobs/${j.id}/invitations`), found(`jobs/${j.id}/emailInvites`)]),
    by('tests'),
    by('testDrafts'),
    by('leads'),
    by('trials'),
    by('teamMembers'),
    by('assignments'),
    by('projects'),
    by('projectTasks'),
    by('trainingBookings'),
    by('trainingRequests'),
    by('companyDocs'),
    by('companyNotes'),
    by('docSigns'),
    by('submissions'),
    by('applications'),
    ...COMPANY_SUBCOLLECTIONS.map((c) => found(`companies/${companyId}/${c}`)),
  ]);
  const sessions = await found('assessmentSessions', where('companyId', '==', companyId));
  const sessionAnswers = sessions.map((s) => doc(d, 'assessmentSessions', s.id, 'submission', 'main'));
  const mapMeta = ['model', 'layout'].map((id) => doc(d, 'companies', companyId, 'mapMeta', id));

  onStep('Deleting it');
  let deleted = await deleteAll([...lists.flat(), ...mapMeta, ...sessionAnswers, ...sessions, ...jobs]);

  // Colleagues keep their own accounts, back at the start of company setup
  const people = (await getDocs(query(collection(d, 'users'), where('companyId', '==', companyId)))).docs.filter((p) => p.id !== ownerUid);
  for (let i = 0; i < people.length; i += 400) {
    const batch = writeBatch(d);
    people.slice(i, i + 400).forEach((p) => batch.update(p.ref, { status: 'setup', companyId: deleteField() }));
    await batch.commit();
  }

  if (ownerUid) {
    onStep('Deleting the owner’s account');
    const owner = await getDoc(doc(d, 'users', ownerUid));
    deleted += await adminDeleteAccount({ uid: ownerUid, email: (owner.data()?.email as string) ?? '', companyId });
  }
  await deleteDoc(doc(d, 'companies', companyId));
  return { deleted: deleted + 1, billing };
}
