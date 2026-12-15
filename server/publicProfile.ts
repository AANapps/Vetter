import type { User } from '../src/types';

/**
 * The public part of a candidate's profile (profiles/{uid}): their CV, proven skills and the scores leaderboards rank by.
 * No Firebase here, so the server uses it too (server/candidateDetails.ts). See src/lib/profiles.ts.
 */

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

