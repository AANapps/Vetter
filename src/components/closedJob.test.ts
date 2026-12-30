import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { STANDARD_ASSESSMENTS } from '../data/mockData';
import { JobPosting, User } from '../types';
import { calculateCandidateJobMatch } from '../lib/matchingAlgorithm';
import { JobPage } from './JobDetails';

const candidate = { id: 'c1', name: 'Sam Lee', testResults: [], skills: [], appliedJobIds: [] } as unknown as User;
const job = (status: string) =>
  ({ id: 'j1', status, title: 'Analyst', companyName: 'Acme', department: 'Data', location: 'Sydney', workType: 'Remote', salaryRange: '$1', postedDate: '2026-12-01', description: 'x', responsibilities: [], qualifications: [], requirements: [], testIds: [STANDARD_ASSESSMENTS[0].id], testsRequired: true, applicantCount: 0, invitations: [{ candidateId: 'c1', invitedAt: '2026-12-01' }] }) as unknown as JobPosting;
const page = (status: string, isApplied = false) =>
  renderToStaticMarkup(createElement(JobPage, { job: job(status), match: calculateCandidateJobMatch(candidate, job(status)), candidate, allCandidates: [], tests: STANDARD_ASSESSMENTS, isApplied, onApply: () => {}, onStartJobTest: () => {}, onOpenTest: () => {}, onBack: () => {} }));

it('an open job’s tests can be started', () => expect(page('active')).toMatch(/job-test-start[\s\S]*Start/));
it('a closed job has no Start or Apply button, applied to or not', () => {
  for (const s of ['filled', 'paused'])
    for (const applied of [false, true]) {
      expect(page(s, applied)).not.toMatch(/job-test-start|Start test|Apply now/);
      expect(page(s, applied)).toContain('Job closed');
    }
});
