import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { JobPage } from '../components/JobDetails';
import { AssessmentTest, JobPosting, User } from '../types';
import { jobTracking } from './jobTests';
import { Submission, answersToShare, ownBusinessId } from './submissions';

const sub = (id: string, businessId: string, score: number, at: string): Submission => ({ id, candidateId: 'c1', candidateName: 'Ann', businessId, testId: 't1', testTitle: 'Excel', score, completedAt: at, answers: [] });
const job = { id: 'j1', businessId: 'b1', companyName: 'Acme', title: 'Analyst', testIds: ['t1'], testsRequired: true, invitations: [], status: 'active', postedDate: '2026-12-01', location: '', workType: 'Remote', department: '', salaryRange: '', description: '', requirements: [], applicantCount: 0 } as unknown as JobPosting;
const person = (applied: string[]) => ({ id: 'c1', name: 'Ann', email: 'a@x.co', role: 'candidate', verifiedSkills: [], appliedJobIds: applied, testResults: [{ testId: 't1', score: 80, completedAt: '2026-12-10' }] }) as unknown as User;

describe('a library test done before the job', () => {
  it('goes to the company on applying: the attempt the job counts, once', () => {
    const mine = [sub('a', ownBusinessId('c1'), 80, '2026-12-10'), sub('b', 'other', 60, '2026-12-20')];
    expect(answersToShare(mine, job, { t1: 80 })).toMatchObject([{ id: 'a__j1', businessId: 'b1', jobId: 'j1', score: 80 }]);
    expect(answersToShare([...mine, sub('c', 'b1', 80, '2026-12-21')], job, { t1: 80 })).toEqual([]);
  });
  it('shows an applicant who was never sent the tests on the company side, and nobody who only took the test', () => {
    expect(jobTracking(job, [person(['j1'])])).toMatchObject([{ status: 'completed' }]);
    expect(jobTracking(job, [person([])])).toEqual([]);
  });
  const page = (applied: boolean, invited = false) =>
    renderToStaticMarkup(
      createElement(JobPage, {
        job: invited ? { ...job, invitations: [{ candidateId: 'c1', invitedAt: '2026-12-20' }] } : job,
        match: { overallFitPercentage: 80, matchTier: 'Strong' } as never,
        candidate: person(applied ? ['j1'] : []),
        allCandidates: [],
        tests: [{ id: 't1', title: 'Excel', questions: [], estimatedMinutes: 20 } as unknown as AssessmentTest],
        isApplied: applied,
        onApply: () => {},
        onStartJobTest: () => {},
        onOpenTest: () => {},
        onBack: () => {},
      })
    );
  it('reads as done, with Apply, until they apply, invited or not', () => {
    for (const html of [page(false), page(false, true)]) {
      expect(html).toContain('Test done');
      expect(html).toContain('Apply');
      expect(html).not.toContain('link-submitted');
    }
    expect(page(true)).toContain('link-submitted');
    expect(page(true)).toContain('Your application is in.');
  });
});
