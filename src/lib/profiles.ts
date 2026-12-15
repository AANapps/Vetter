import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { User } from '../types';
import { db } from './firebase';
import { initialsAvatar } from '../data/seedCandidates';
import { publicProfile } from './cloud';
import { signedInHeaders } from './aiRequest';

/**
 * A candidate's profile and progress, in two documents (user, 2026-12-15: everyone sees the CV; only companies see
 * scores):
 * - profiles/{uid}, readable by anyone: their CV (headline, about, work history, education, certifications, links), the
 *   skills Corprax's tests proved, and the scores leaderboards rank by (results they hid or took from a company's link
 *   left out; scores aren't shown on screen to anyone but companies). Never their email or where they applied.
 * - profileDetails/{uid}: everything (every result with its integrity report, starts, referrals, hidden tests).
 *   Readable only by them and the Corprax team; companies get it through /api/candidate-details
 *   (server/candidateDetails.ts), integrity reports on a paid plan only. See firestore.rules.
 */
const profileRef = (uid: string) => doc(db(), 'profiles', uid);
const detailsRef = (uid: string) => doc(db(), 'profileDetails', uid);

// The only fields profiles/{uid} may hold (firestore.rules checks the same list)
export const PUBLIC_PROFILE_KEYS = [
  'id', 'role', 'name', 'photo', 'targetRole', 'verifiedSkills', 'testResults', 'updatedAt',
  // The CV
  'title', 'location', 'yearsExperience', 'workPreference', 'bio', 'careerStage', 'studySubject', 'university', 'jobProfiles', 'activeProfileId',
  'experience', 'skills', 'links', 'education', 'certifications',
];
const CV_KEYS = PUBLIC_PROFILE_KEYS.slice(8) as (keyof User)[];

// What anyone may see of a profile
export function publicPart(p: User) {
  const hidden = new Set(p.hiddenTestIds ?? []);
  return {
    id: p.id,
    role: 'candidate' as const,
    name: p.name ?? '',
    ...(p.photo && { photo: p.photo }),
    ...(p.targetRole && { targetRole: p.targetRole }),
    ...Object.fromEntries(CV_KEYS.filter((k) => p[k] !== undefined && p[k] !== null).map((k) => [k, p[k]])),
    verifiedSkills: (p.verifiedSkills ?? [])
      .filter((s) => !hidden.has(s.testId))
      .map(({ skillId, skillName, category, score, verifiedAt, testId, level }) => ({ skillId, skillName, category, score, verifiedAt, testId, level, history: [] })),
    // For leaderboards only: tests taken from a company's link and hidden results stay private
    testResults: (p.testResults ?? [])
      .filter((r) => !hidden.has(r.testId) && !r.referredBy)
      .map((r) => ({
        testId: r.testId,
        score: r.score,
        completedAt: r.completedAt,
        ...(r.completedTime && { completedTime: r.completedTime }),
        ...(r.durationSeconds !== undefined && { durationSeconds: r.durationSeconds }),
      })),
  };
}

// Someone's profile as anyone but a company (or the Corprax team) sees it: the public part
export const publicView = (p: User): User => ({ ...blankProfile(p.id), ...publicPart(p), avatarUrl: p.photo || initialsAvatar(p.name ?? '') });

// The fields every profile has, for documents that only hold the public part
export const blankProfile = (id: string): User =>
  ({ id, name: '', email: '', role: 'candidate', avatarUrl: '', title: '', location: '', yearsExperience: 0, workPreference: '', bio: '', verifiedSkills: [], testResults: [], appliedJobIds: [] }) as unknown as User;

// Null when they haven't saved anything yet. The picture is drawn from their name, so it isn't stored
export async function loadProfile(uid: string): Promise<User | null> {
  // Their details; before firestore.rules has profileDetails (or before they first save under it) the whole profile is
  // still in profiles/{uid}
  const [details, open] = await Promise.all([getDoc(detailsRef(uid)).catch(() => null), getDoc(profileRef(uid))]);
  const snap = details?.exists() ? details : open.exists() ? open : null;
  if (!snap) return null;
  const { updatedAt: _, ...profile } = snap.data() as User & { updatedAt?: unknown };
  return { ...profile, appliedJobIds: profile.appliedJobIds ?? [], id: uid, avatarUrl: initialsAvatar(profile.name) };
}

// Always a candidate profile under its own id: the rules allow nothing else (firestore.rules, profiles), and a Corprax
// team account's candidate view must never save another role. The details first, then the public part
export async function saveProfile(profile: User) {
  const full = { ...publicProfile(profile), id: profile.id, role: 'candidate', updatedAt: serverTimestamp() };
  try {
    await setDoc(detailsRef(profile.id), full);
  } catch (err) {
    // The rules for profileDetails aren't deployed yet: keep saving the whole profile where it was
    if ((err as { code?: string })?.code === 'permission-denied') {
      try {
        await setDoc(profileRef(profile.id), full);
        return;
      } catch {
        // Not that either (e.g. a sign-in token from before their email was verified): the caller refreshes it, retries
      }
    }
    throw err;
  }
  await setDoc(profileRef(profile.id), { ...publicPart(profile), updatedAt: serverTimestamp() });
}

// A company's view of candidates beyond their public part (server/candidateDetails.ts): every profile in full on a paid
// plan, otherwise only its own applicants' results
export async function fetchCandidateDetails(): Promise<{ full: boolean; details: (Partial<User> & { id: string })[]; notSetUp?: boolean }> {
  const res = await fetch('/api/candidate-details', { method: 'POST', headers: await signedInHeaders(), body: '{}' });
  const json = await res.json().catch(() => ({}));
  // The server can't read profileDetails yet (its login isn't set up): profiles still hold everything, shown as before
  if (json.notSetUp) return { full: true, details: [], notSetUp: true };
  if (!res.ok) throw new Error(json.error ?? `candidate-details ${res.status}`);
  return { full: !!json.full, details: Array.isArray(json.details) ? json.details : [] };
}

// Profiles saved before the split (2026-12-15) hold everything in profiles/{uid}, and ones split while the CV was private
// lack it there: the Corprax team's browser copies each into profileDetails/{uid} (unless it's there already) and
// rewrites the public one from it. Once per profile per visit
const moved = new Set<string>();
// Compared with keys in order, as Firestore gives a map's fields back in its own order
const canon = (v: unknown): unknown =>
  Array.isArray(v) ? v.map(canon) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, canon((v as Record<string, unknown>)[k])])) : v;
const sameJson = (a: unknown, b: unknown) => JSON.stringify(canon(a)) === JSON.stringify(canon(b));
export async function migrateProfiles(open: Record<string, unknown>[], details: (Record<string, unknown> & { id: string })[]) {
  const byId = new Map(details.map((d) => [d.id, d]));
  let rewritten = 0;
  for (const p of open) {
    const id = String(p.id ?? '');
    if (!id || moved.has(id)) continue;
    const { updatedAt: _, ...data } = p;
    const saved = byId.get(id);
    const full = saved ? (({ updatedAt: _u, ...rest }) => rest)(saved) : data;
    const extra = Object.keys(p).some((k) => !PUBLIC_PROFILE_KEYS.includes(k));
    const want = publicPart({ ...blankProfile(id), ...full, id } as User);
    const { id: _i, ...have } = data;
    if (!extra && sameJson({ ...have, id }, want)) continue;
    moved.add(id);
    try {
      if (!saved) await setDoc(detailsRef(id), { ...data, id, role: 'candidate', updatedAt: serverTimestamp() });
      await setDoc(profileRef(id), { ...want, updatedAt: serverTimestamp() });
      rewritten++;
    } catch (err) {
      console.error(`[profiles] Couldn't update ${id}'s public profile`, err);
    }
  }
  console.info(`[profiles] ${open.length} public profiles, ${details.length} with details, ${rewritten} rewritten`);
}
