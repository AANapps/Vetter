import { AppNotification, LeadStage } from '../types';

/**
 * What a candidate is told about their application (user, 2026-12-30): each move a company makes sends them a
 * notification carrying the new stage, and the latest one is what the job's page shows. The company's own record (Lead:
 * notes, rating, archive reason) stays private, so the reason for closing an application is never sent.
 */
export const CANDIDATE_STAGES: { id: LeadStage; label: string }[] = [
  { id: 'applied', label: 'Applied' },
  { id: 'screening', label: 'Screening' },
  { id: 'interview', label: 'Interview' },
  { id: 'offer', label: 'Offer' },
  { id: 'hired', label: 'Hired' },
];
export const candidateStageLabel = (stage: LeadStage) => (stage === 'archived' ? 'Closed' : CANDIDATE_STAGES.find((s) => s.id === stage)?.label ?? 'Invited');

const NEWS: Record<LeadStage, { text: (company: string, title: string) => string; next: string }> = {
  invited: { text: (c, t) => `${c} moved you back to Invited for ${t}`, next: '' },
  applied: { text: (c, t) => `${c} moved you to Applied for ${t}`, next: 'It’s with the company.' },
  screening: { text: (c, t) => `${c} moved you to Screening for ${t}`, next: 'The company is looking at your application and results.' },
  interview: { text: (c, t) => `${c} moved you to Interview for ${t}`, next: 'The company will contact you to arrange it.' },
  offer: { text: (c, t) => `${c} moved you to Offer for ${t}`, next: 'The company will contact you with the details.' },
  hired: { text: (c, t) => `${c} marked you as hired for ${t}`, next: 'Congratulations!' },
  archived: { text: (c, t) => `${c} has closed your application for ${t}`, next: 'It’s no longer being considered for this job.' },
};
export const stageNews = (stage: LeadStage, company: string, title: string) => ({ text: NEWS[stage].text(company, title), next: NEWS[stage].next });

// Someone only invited, who never applied, isn't written to when the company tidies them away
export const tellsCandidate = (from: LeadStage, to: LeadStage, applied: boolean) => from !== to && !(to === 'archived' && from === 'invited' && !applied);

// Put back to Invited is sent already read and left out of the bell: it only sets the job's page back
export const stageNotification = (jobId: string, userId: string, stage: LeadStage, now = new Date().toISOString()): AppNotification => ({
  id: `note-stage-${jobId}-${userId}-${Date.parse(now)}`,
  userId,
  kind: 'stage',
  jobId,
  stage,
  createdAt: now,
  read: stage === 'invited',
});

// The latest move on each job, by job id
export function latestStages(notes: AppNotification[], userId: string): Record<string, AppNotification> {
  const latest: Record<string, AppNotification> = {};
  for (const n of notes) {
    if (n.userId !== userId || n.kind !== 'stage' || !n.stage) continue;
    if (!latest[n.jobId] || latest[n.jobId].createdAt < n.createdAt) latest[n.jobId] = n;
  }
  return latest;
}

// What the bell lists: every notification, but only the latest move on each job, so an old stage never reads as current
export function bellNotes(notes: AppNotification[], userId: string): AppNotification[] {
  const latest = latestStages(notes, userId);
  return notes
    .filter((n) => n.userId === userId && (n.kind !== 'stage' || (latest[n.jobId] === n && n.stage !== 'invited')))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}
