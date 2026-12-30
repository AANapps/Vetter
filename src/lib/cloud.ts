import { useEffect, useState } from 'react';
import {
  DocumentData,
  Query,
  QueryConstraint,
  collection,
  collectionGroup,
  deleteDoc,
  doc,
  increment,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  deleteField,
} from 'firebase/firestore';
import { AppNotification, Assignment, Project, ProjectTask, AssessmentTest, Business, TeamMember, FeedComment, FeedPost, JobInvitation, JobPosting, Lead, SocialState, TestDraft, TrialResult, User } from '../types';
import { answered, db } from './firebase';
import { compactDraft, compactTest, hydrateTest, loadAppCodes, onAppCodes } from './appRefs';
import { fromFirestore, toFirestore } from './firestoreSafe';
import { Company } from './accounts';
import { initialsAvatar } from '../data/seedCandidates';
import { blankProfile, fetchCandidateDetails, migrateProfiles, publicView } from './profiles';

/**
 * Everything people create on Corprax, kept in Firestore once accounts are on: jobs (with who they were sent to),
 * company-made tests, applications, candidates' public profiles, the feed, and notifications. Corprax's own test
 * library stays in the code. firestore.rules decides who can read and change each.
 *
 * The app changes its data the same way with or without accounts; with them, each change is compared with what
 * was there and only the difference is written (sync* below), and the snapshots here bring it back.
 */

export interface Viewer {
  uid: string;
  role: 'candidate' | 'recruiter' | 'admin';
  // Set for someone at an active company
  companyId?: string;
  email: string;
  // At a company without Hire access (user, 2026-12-17): its jobs' applicants, leads, test drafts, trials and candidates'
  // results aren't theirs to load (the rules refuse them)
  noHire?: boolean;
}

interface Application {
  jobId: string;
  candidateId: string;
  businessId: string;
  profileId?: string;
  appliedAt: string;
}

type StoredInvitation = JobInvitation & { jobId: string; businessId: string };
interface EmailInvite {
  email: string;
  jobId: string;
  businessId: string;
  invitedAt: string;
}

export interface CloudData {
  jobs: JobPosting[];
  // Tests made in the app; also edits the Corprax team made to library tests
  tests: AssessmentTest[];
  profiles: User[];
  // Whether the viewer sees candidates' full records (the Corprax team, companies); others get each profile's public
  // part (src/lib/profiles.ts)
  fullProfiles: boolean;
  businesses: Business[];
  social: SocialState;
  notifications: AppNotification[];
  // For a candidate: jobs whose tests were emailed to their address, which they're put on once signed in
  emailedJobIds: string[];
  // For a company: where each candidate is in its hiring. Never loaded for candidates
  leads: Lead[];
  // Tests a company is still writing
  testDrafts: TestDraft[];
  trials: TrialResult[];
  // A company's team (people it invited, and who joined), or, for a candidate, the companies that asked them to join
  team: TeamMember[];
  // Tests, simulations and training given to people on a team: the company's, or the candidate's own
  assignments: Assignment[];
  // A company's projects and all their tasks, or, for someone on a team, the tasks they own
  projects: Project[];
  projectTasks: ProjectTask[];
}

const kudosId = (itemId: string, uid: string) => `${encodeURIComponent(itemId)}__${uid}`;
export const applicationId = (jobId: string, uid: string) => `${jobId}__${uid}`;

// A company's public page, from its account; details it hasn't filled in yet are left blank
export const businessOf = (c: Company & Partial<Business>): Business => ({
  id: c.id,
  name: c.name,
  logo: c.logo || initialsAvatar(c.name),
  industry: c.industry ?? '',
  headquarters: c.headquarters ?? '',
  companySize: c.companySize ?? '',
  websiteUrl: c.website ?? '',
  description: c.description ?? '',
  techStack: c.techStack ?? [],
  ...(c.sector && { sector: c.sector }),
  ...(c.plan && { plan: c.plan }),
  ...(c.hiddenTests?.length && { hiddenTests: c.hiddenTests }),
});

// A profile as saved (profileDetails/{uid}, src/lib/profiles.ts): never their email or where they applied
export const publicProfile = (p: User) => {
  const { avatarUrl: _a, email: _e, appliedJobIds: _j, applicationProfiles: _p, ...rest } = p;
  return rest;
};

const profileFrom = (id: string, { updatedAt: _, ...data }: Partial<User> & { updatedAt?: unknown }): User =>
  ({ ...blankProfile(id), ...data, id, email: '', appliedJobIds: [], avatarUrl: data.photo || initialsAvatar(data.name ?? '') }) as User;

// A draft with its test's library apps filled in (src/lib/appRefs.ts), the same object while nothing changes
const drafts = new WeakMap<TestDraft, TestDraft>();
function hydrateDraft(d: TestDraft): TestDraft {
  if (!d.test) return d;
  const test = hydrateTest(d.test);
  if (test === d.test) return d;
  const seen = drafts.get(d);
  if (seen?.test === test) return seen;
  const out = { ...d, test };
  drafts.set(d, out);
  return out;
}

// Live data for whoever is looking: everyone sees jobs, tests, profiles, companies and the feed; candidates also
// see their own applications, invitations and notifications, and companies those for their own jobs
export function useCloudData(viewer: Viewer | null, enabled: boolean, onError: (err: unknown, what?: string) => void): CloudData | null {
  const [parts, setParts] = useState<Record<string, unknown[]>>({});
  const [following, setFollowing] = useState<string[]>([]);
  // Candidates' details beyond their public profile, for a company: what its plan allows, from the server
  const [details, setDetails] = useState<{ full: boolean; byId: Record<string, Partial<User>> } | null>(null);
  // Library apps' code arriving for tests stored by reference (src/lib/appRefs.ts): shown once it's here
  const [, setCodes] = useState(0);
  useEffect(() => onAppCodes(() => setCodes((n) => n + 1)), []);
  useEffect(() => {
    if (parts.tests) loadAppCodes((parts.tests as AssessmentTest[]).map(fromFirestore));
    if (parts.testDrafts) loadAppCodes((parts.testDrafts as TestDraft[]).map((d) => fromFirestore(d).test).filter(Boolean));
  }, [parts.tests, parts.testDrafts]);
  const key = viewer ? `${viewer.uid}:${viewer.role}:${viewer.companyId ?? ''}:${viewer.email}:${viewer.noHire ? 'work' : ''}` : 'visitor';
  const hires = !!viewer && !viewer.noHire;

  useEffect(() => {
    if (!enabled) return;
    setParts({});
    setFollowing([]);
    setDetails(null);
    const stops: (() => void)[] = [];
    const watch = (name: string, source: Query<DocumentData>, ...constraints: QueryConstraint[]) => {
      let loaded = false;
      stops.push(
        onSnapshot(
          query(source, ...constraints),
          { includeMetadataChanges: true },
          (snap) => {
            // Nothing yet, or nothing new since (only the connection changed)
            if (loaded ? !snap.docChanges().length : !answered(snap, !snap.empty)) return;
            loaded = true;
            setParts((p) => ({ ...p, [name]: snap.docs.map((d) => ({ ...d.data(), id: d.id })) }));
          },
          (err) => {
            console.error(`Loading ${name} failed`, err);
            setParts((p) => ({ ...p, [name]: p[name] ?? [] }));
            onError(err, `load ${name}`);
          }
        )
      );
    };
    const d = db();
    watch('jobs', collection(d, 'jobs'));
    watch('tests', collection(d, 'tests'));
    watch('profiles', collection(d, 'profiles'));
    watch('companies', collection(d, 'companies'), where('status', '==', 'active'));
    watch('posts', collection(d, 'posts'));
    watch('comments', collection(d, 'comments'));
    watch('kudos', collection(d, 'kudos'));
    if (viewer) {
      // What's theirs to see: everything for the Corprax team, a company's own jobs, or a candidate's own
      const mine = (field: 'candidateId' | 'businessId'): QueryConstraint[] =>
        viewer.role === 'admin' ? [] : viewer.role === 'recruiter' ? (viewer.companyId ? [where('businessId', '==', viewer.companyId)] : [where(field, '==', '-')]) : [where(field, '==', viewer.uid)];
      if (hires) {
        watch('applications', collection(d, 'applications'), ...mine('candidateId'));
        watch('invitations', collectionGroup(d, 'invitations'), ...mine('candidateId'));
        watch('emailInvites', collectionGroup(d, 'emailInvites'), ...(viewer.role === 'candidate' ? [where('email', '==', viewer.email.toLowerCase())] : mine('businessId')));
      }
      watch('notifications', collection(d, 'notifications'), where('userId', '==', viewer.uid));
      if (viewer.role === 'candidate') {
        // Invited by their account, or by their address before they had one
        watch('teamByUid', collection(d, 'teamMembers'), where('uid', '==', viewer.uid));
        watch('teamByEmail', collection(d, 'teamMembers'), where('email', '==', viewer.email.toLowerCase()));
        watch('assignments', collection(d, 'assignments'), where('uid', '==', viewer.uid));
        watch('projectTasks', collection(d, 'projectTasks'), where('ownerUids', 'array-contains', viewer.uid));
      } else {
        watch('teamByUid', collection(d, 'teamMembers'), ...mine('businessId'));
        watch('assignments', collection(d, 'assignments'), ...mine('businessId'));
        watch('projects', collection(d, 'projects'), ...mine('businessId'));
        watch('projectTasks', collection(d, 'projectTasks'), ...mine('businessId'));
      }
      if (viewer.role !== 'candidate' && hires) {
        watch('leads', collection(d, 'leads'), ...mine('businessId'));
        watch('testDrafts', collection(d, 'testDrafts'), ...mine('businessId'));
        watch('trials', collection(d, 'trials'), ...mine('businessId'));
      }
      // The Corprax team read every candidate's details directly. Quietly left out until the rules allow it
      if (viewer.role === 'admin')
        stops.push(
          onSnapshot(
            collection(d, 'profileDetails'),
            (snap) => setParts((p) => ({ ...p, profileDetails: snap.docs.map((x) => ({ ...x.data(), id: x.id })) })),
            (err) => console.error('Loading profileDetails failed', err)
          )
        );
      stops.push(
        onSnapshot(
          doc(d, 'follows', viewer.uid),
          (snap) => setFollowing((snap.data()?.following as string[]) ?? []),
          (err) => onError(err, 'load follows')
        )
      );
    }
    return () => stops.forEach((s) => s());
  }, [enabled, key]);

  // A company's view of candidates' details, asked again a moment after any profile changes
  const isCompany = viewer?.role === 'recruiter' && !!viewer.companyId && hires;
  useEffect(() => {
    if (!enabled || !isCompany || !parts.profiles) return;
    let stale = false;
    const timer = setTimeout(
      () =>
        fetchCandidateDetails()
          .then((r) => !stale && setDetails({ full: r.full, byId: Object.fromEntries(r.details.map((x) => [x.id!, x])) }))
          .catch((err) => console.error('Loading candidate details failed', err)),
      details ? 3000 : 0
    );
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [enabled, key, parts.profiles]);

  // Public profiles that don't match their details (saved before a change to what's public): the Corprax team's
  // browser rewrites them
  useEffect(() => {
    if (viewer?.role === 'admin' && parts.profiles && parts.profileDetails)
      migrateProfiles(parts.profiles as Record<string, unknown>[], parts.profileDetails as (Record<string, unknown> & { id: string })[]);
  }, [viewer?.role, parts.profiles, parts.profileDetails]);

  // The feed fills in when it arrives: nothing waits on it (user, 2026-12-30: the loading screen went on and on)
  const needed = ['jobs', 'tests', 'profiles', 'companies', ...(hires ? ['applications', 'invitations', 'emailInvites'] : []), ...(viewer ? ['notifications'] : []), ...(viewer && viewer.role !== 'candidate' && hires ? ['leads', 'testDrafts', 'trials'] : []), ...(viewer ? ['teamByUid', 'assignments', 'projectTasks'] : []), ...(viewer && viewer.role !== 'candidate' ? ['projects'] : []), ...(viewer?.role === 'candidate' ? ['teamByEmail'] : [])];
  if (!enabled || needed.some((n) => !parts[n])) return null;

  const applications = (parts.applications ?? []) as Application[];
  const invitations = (parts.invitations ?? []) as StoredInvitation[];
  const emailInvites = (parts.emailInvites ?? []) as EmailInvite[];
  const strip = ({ jobId: _j, businessId: _b, id: _i, ...inv }: StoredInvitation & { id?: string }): JobInvitation => inv;

  const jobs = (parts.jobs as JobPosting[]).map((j) => ({
    ...j,
    invitations: invitations.filter((i) => i.jobId === j.id).map(strip),
    invitedEmails: viewer?.role === 'candidate' ? [] : emailInvites.filter((e) => e.jobId === j.id).map((e) => e.email),
  }));

  // Where each candidate applied, as far as the viewer can see
  // Everyone's public part, with the details the viewer may see on top
  // Companies see every candidate's results (scores); integrity reports only come on a paid plan (server-side)
  const fullProfiles = viewer?.role === 'admin' || (isCompany && !!details);
  const detailsById = viewer?.role === 'admin' ? Object.fromEntries(((parts.profileDetails ?? []) as (Partial<User> & { id: string })[]).map((x) => [x.id, x])) : details?.byId ?? {};
  const profiles = (parts.profiles as (Partial<User> & { id: string })[]).map((p) => {
    const theirs = applications.filter((a) => a.candidateId === p.id);
    const extra = detailsById[p.id];
    const merged = profileFrom(p.id, extra ? { ...p, ...extra } : p);
    // Visitors and candidates: the public part. Companies: what the server sent on top (results; integrity on a paid plan)
    const shown = fullProfiles || extra ? merged : publicView(merged);
    return {
      ...shown,
      appliedJobIds: theirs.map((a) => a.jobId),
      applicationProfiles: Object.fromEntries(theirs.filter((a) => a.profileId).map((a) => [a.jobId, a.profileId!])),
    };
  });

  const comments: Record<string, FeedComment[]> = {};
  for (const c of ((parts.comments ?? []) as (FeedComment & { itemId: string })[]).slice().sort((a, b) => a.createdAt.localeCompare(b.createdAt))) {
    const { itemId, ...comment } = c;
    (comments[itemId] ??= []).push(comment);
  }
  const kudos = (parts.kudos ?? []) as { itemId: string; uid: string }[];
  const kudosCounts: Record<string, number> = {};
  for (const k of kudos) if (k.uid !== viewer?.uid) kudosCounts[k.itemId] = (kudosCounts[k.itemId] ?? 0) + 1;

  return {
    jobs,
    tests: (parts.tests as AssessmentTest[]).map((t) => hydrateTest(fromFirestore(t))),
    profiles,
    fullProfiles,
    businesses: (parts.companies as (Company & Partial<Business>)[]).map(businessOf),
    social: {
      posts: ((parts.posts ?? []) as FeedPost[]).slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      comments,
      kudosGiven: kudos.filter((k) => k.uid === viewer?.uid).map((k) => k.itemId),
      kudosCounts,
      following,
    },
    notifications: (parts.notifications ?? []) as AppNotification[],
    emailedJobIds: viewer?.role === 'candidate' ? emailInvites.map((e) => e.jobId) : [],
    leads: (parts.leads ?? []) as Lead[],
    testDrafts: ((parts.testDrafts ?? []) as TestDraft[]).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).map((d) => hydrateDraft(fromFirestore(d))),
    trials: ((parts.trials ?? []) as TrialResult[]).sort((a, b) => b.completedAt.localeCompare(a.completedAt)),
    team: [...new Map([...((parts.teamByUid ?? []) as TeamMember[]), ...((parts.teamByEmail ?? []) as TeamMember[])].map((m) => [m.id, m])).values()],
    assignments: ((parts.assignments ?? []) as Assignment[]).sort((a, b) => b.assignedAt.localeCompare(a.assignedAt)),
    projects: ((parts.projects ?? []) as Project[]).sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
    projectTasks: ((parts.projectTasks ?? []) as ProjectTask[]).sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
  };
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
// Writes, each named after its collection, so a refusal says which one
const run = (writes: Promise<unknown>[], onError: (err: unknown, what?: string) => void, what = 'save') =>
  Promise.all(writes).catch((err) => {
    console.error(`Couldn't ${what}`, err);
    onError(err, what);
  });

const EDITABLE_JOB_FIELDS = ['experienceLevel', 'closingDate', 'startDate', 'responsibilities', 'qualifications', 'niceToHave', 'benefits'];
// Jobs: new ones and changed details, who they were sent to, and the addresses they were emailed to
export function syncJobs(prev: JobPosting[], next: JobPosting[], onError: (err: unknown, what?: string) => void) {
  const d = db();
  const writes: Promise<unknown>[] = [];
  for (const job of next) {
    const old = prev.find((j) => j.id === job.id);
    if (old === job) continue;
    const { invitations, invitedEmails, ...listing } = job;
    const businessId = job.businessId ?? '';
    if (!old) writes.push(setDoc(doc(d, 'jobs', job.id), listing));
    else {
      const { invitations: _i, invitedEmails: _e, ...oldListing } = old;
      const changed: Record<string, unknown> = Object.fromEntries(
        Object.entries(listing).filter(([k, v]) => !same(v, oldListing[k as keyof typeof oldListing]))
      );
      // A detail cleared when the job is edited (EditJobDialog) is removed from the record too
      for (const k of EDITABLE_JOB_FIELDS) if (k in oldListing && !(k in listing)) changed[k] = deleteField();
      if (Object.keys(changed).length) writes.push(updateDoc(doc(d, 'jobs', job.id), changed));
    }
    for (const inv of invitations) {
      const before = old?.invitations.find((i) => i.candidateId === inv.candidateId);
      if (!same(before, inv)) writes.push(setDoc(doc(d, 'jobs', job.id, 'invitations', inv.candidateId), { ...inv, jobId: job.id, businessId }, { merge: true }));
    }
    for (const email of invitedEmails ?? []) {
      if (old?.invitedEmails?.includes(email)) continue;
      writes.push(setDoc(doc(d, 'jobs', job.id, 'emailInvites', email), { email, jobId: job.id, businessId, invitedAt: new Date().toISOString().split('T')[0] }));
    }
  }
  // A deleted job goes with who it was sent to, so no one is left on a job that's gone
  for (const job of prev) {
    if (next.some((j) => j.id === job.id)) continue;
    writes.push(deleteDoc(doc(d, 'jobs', job.id)));
    // Tidying only: the job is already gone if these are refused (rules not yet published)
    for (const inv of job.invitations)
      deleteDoc(doc(d, 'jobs', job.id, 'invitations', inv.candidateId)).catch((err) => console.warn('Removing an invitation failed', err));
    for (const email of job.invitedEmails ?? []) writes.push(deleteDoc(doc(d, 'jobs', job.id, 'emailInvites', email)));
  }
  return run(writes, onError, 'save jobs');
}

export function syncTests(prev: AssessmentTest[], next: AssessmentTest[], onError: (err: unknown, what?: string) => void) {
  const changed = next.filter((t) => prev.find((p) => p.id === t.id) !== t);
  const gone = prev.filter((p) => !next.some((t) => t.id === p.id));
  return run([...changed.map((t) => setDoc(doc(db(), 'tests', t.id), toFirestore(compactTest(t)))), ...gone.map((t) => deleteDoc(doc(db(), 'tests', t.id)))], onError, 'save tests');
}

export function syncNotifications(prev: AppNotification[], next: AppNotification[], onError: (err: unknown, what?: string) => void) {
  const writes = next.flatMap((n) => {
    const old = prev.find((p) => p.id === n.id);
    if (old === n) return [];
    if (!old) return [setDoc(doc(db(), 'notifications', n.id), n)];
    return old.read !== n.read ? [updateDoc(doc(db(), 'notifications', n.id), { read: n.read })] : [];
  });
  return run(writes, onError, 'save notifications');
}

// The feed: posts written or deleted, comments added, kudos given or taken back, and who they follow
export function syncSocial(prev: SocialState, next: SocialState, uid: string, onError: (err: unknown, what?: string) => void) {
  const d = db();
  const writes: Promise<unknown>[] = [];
  for (const post of next.posts) if (!prev.posts.some((p) => p.id === post.id)) writes.push(setDoc(doc(d, 'posts', post.id), post));
  for (const post of prev.posts) if (!next.posts.some((p) => p.id === post.id)) writes.push(deleteDoc(doc(d, 'posts', post.id)));
  for (const [itemId, list] of Object.entries(next.comments))
    for (const c of list) if (!prev.comments[itemId]?.some((p) => p.id === c.id)) writes.push(setDoc(doc(d, 'comments', c.id), { ...c, itemId }));
  for (const itemId of next.kudosGiven)
    if (!prev.kudosGiven.includes(itemId)) writes.push(setDoc(doc(d, 'kudos', kudosId(itemId, uid)), { itemId, uid }));
  for (const itemId of prev.kudosGiven) if (!next.kudosGiven.includes(itemId)) writes.push(deleteDoc(doc(d, 'kudos', kudosId(itemId, uid))));
  if (!same(prev.following, next.following)) writes.push(setDoc(doc(d, 'follows', uid), { following: next.following }));
  return run(writes, onError, 'save social');
}

// Applying: the application, which the company sees, and one more on the job's applicant count
export function apply(job: JobPosting, uid: string, profileId: string | undefined) {
  const d = db();
  const batch = writeBatch(d);
  const application: Application = { jobId: job.id, candidateId: uid, businessId: job.businessId ?? '', appliedAt: new Date().toISOString(), ...(profileId && { profileId }) };
  batch.set(doc(d, 'applications', applicationId(job.id, uid)), application);
  batch.update(doc(d, 'jobs', job.id), { applicantCount: increment(1) });
  return batch.commit();
}

// Saves one test draft and only resolves once Firebase has it, so the company is never told a draft is saved when it
// isn't. Firestore refuses documents over 1 MiB and the write never settles offline, so both are turned into errors.
export async function putTestDraft(draft: TestDraft) {
  const data = toFirestore(JSON.parse(JSON.stringify(compactDraft(draft))));
  if (new Blob([JSON.stringify(data)]).size > 1_000_000) throw Object.assign(new Error('too-large'), { code: 'draft/too-large' });
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(Object.assign(new Error('timeout'), { code: 'auth/network-request-failed' })), 20000);
  });
  try {
    await Promise.race([setDoc(doc(db(), 'testDrafts', draft.id), data), timeout]);
  } finally {
    clearTimeout(timer);
  }
}

// Test drafts saved, changed or thrown away
export function syncTestDrafts(prev: TestDraft[], next: TestDraft[], onError: (err: unknown, what?: string) => void) {
  const d = db();
  const writes = [
    ...next.filter((t) => !same(prev.find((p) => p.id === t.id), t)).map((t) => setDoc(doc(d, 'testDrafts', t.id), toFirestore(JSON.parse(JSON.stringify(compactDraft(t)))))),
    ...prev.filter((p) => !next.some((t) => t.id === p.id)).map((p) => deleteDoc(doc(d, 'testDrafts', p.id))),
  ];
  return run(writes, onError, 'save test drafts');
}

// A company's own try at a test, saved for its team
export function putTrial(trial: TrialResult, onError: (err: unknown, what?: string) => void) {
  return run([setDoc(doc(db(), 'trials', trial.id), JSON.parse(JSON.stringify(trial)))], onError, 'save trial');
}

// Leads a company moved on or changed. Firestore refuses undefined, so cleared fields are left out
export function syncLeads(prev: Lead[], next: Lead[], onError: (err: unknown, what?: string) => void) {
  const changed = next.filter((l) => !same(prev.find((p) => p.id === l.id), l));
  return run(changed.map((l) => setDoc(doc(db(), 'leads', l.id), JSON.parse(JSON.stringify(l)))), onError, 'save leads');
}

// Team invitations sent, answered or taken back, and people leaving a team
export function syncTeam(prev: TeamMember[], next: TeamMember[], onError: (err: unknown, what?: string) => void) {
  const d = db();
  const writes = [
    ...next.filter((m) => !same(prev.find((p) => p.id === m.id), m)).map((m) => setDoc(doc(d, 'teamMembers', m.id), JSON.parse(JSON.stringify(m)))),
    ...prev.filter((p) => !next.some((m) => m.id === p.id)).map((p) => deleteDoc(doc(d, 'teamMembers', p.id))),
  ];
  return run(writes, onError, 'save team');
}

// Work given to the team, and each person's progress on it
export function syncAssignments(prev: Assignment[], next: Assignment[], onError: (err: unknown, what?: string) => void) {
  const d = db();
  const writes = [
    ...next.filter((a) => !same(prev.find((p) => p.id === a.id), a)).map((a) => setDoc(doc(d, 'assignments', a.id), JSON.parse(JSON.stringify(a)))),
    ...prev.filter((p) => !next.some((a) => a.id === p.id)).map((p) => deleteDoc(doc(d, 'assignments', p.id))),
  ];
  return run(writes, onError, 'save assignments');
}

// A company's projects, and tasks added, changed or deleted on them
const syncById = <T extends { id: string }>(name: string) => (prev: T[], next: T[], onError: (err: unknown, what?: string) => void) => {
  const d = db();
  const writes = [
    ...next.filter((x) => !same(prev.find((p) => p.id === x.id), x)).map((x) => setDoc(doc(d, name, x.id), JSON.parse(JSON.stringify(x)))),
    ...prev.filter((p) => !next.some((x) => x.id === p.id)).map((p) => deleteDoc(doc(d, name, p.id))),
  ];
  return run(writes, onError, `save ${name}`);
};
export const syncProjects = syncById<Project>('projects');
export const syncProjectTasks = syncById<ProjectTask>('projectTasks');
