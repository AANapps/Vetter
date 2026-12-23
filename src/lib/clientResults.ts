import { AssessmentTest, JobPosting, ResultBreakdown, User } from '../types';
import { initialsAvatar } from '../data/seedCandidates';
import { AnswerRecord, Submission, answerRecords } from './submissions';
import { ClientSim, simForClient, simRole, swapAll, swapper, CLIENT_SIMS } from './clientSims';
import { gradeTest } from './grading';

/**
 * What a client sees after finishing the simulation they were sent (user, 2026-12-22): their own marked try, ranked
 * among example candidates, as a company sees a job's candidates. Their try stays in this browser tab; nothing is
 * sent to Corprax or saved.
 */

export const YOU = 'you';
// On every made-up candidate, wherever they show
export const NOT_REAL = 'Not real';

export interface OwnTry {
  score: number;
  seconds: number;
  completedAt: string;
  answers: AnswerRecord[];
  breakdown?: ResultBreakdown;
}

const key = (linkId: string) => `corprax-client-try-${linkId}`;
export function keepTry(linkId: string, own: OwnTry) {
  try {
    sessionStorage.setItem(key(linkId), JSON.stringify(own));
  } catch {
    // Storage full or blocked: the results last until the page is closed or refreshed
  }
}
export function keptTry(linkId: string): OwnTry | null {
  try {
    return JSON.parse(sessionStorage.getItem(key(linkId)) ?? 'null');
  } catch {
    return null;
  }
}

export interface ClientResultSet {
  job: JobPosting;
  test: AssessmentTest;
  people: User[];
  submissions: Submission[];
  tags: Record<string, string>;
}

export async function clientResults(client: ClientSim, own: OwnTry): Promise<ClientResultSet> {
  const sim = CLIENT_SIMS.find((t) => t.id === client.simId)!;
  const test = simForClient(client)!;
  const role = simRole(test);
  const jobId = `client-${client.id}`;
  const swap = swapper(sim, client);
  const q = test.questions[0];
  // The model answers come with this, so only once someone has finished
  const { exampleAnswers } = await import('./exampleResults');

  const person = (id: string, name: string, p: Partial<User>, r: { score: number; at: string; seconds: number; breakdown?: ResultBreakdown }): User => ({
    id,
    name,
    email: '',
    role: 'candidate',
    avatarUrl: initialsAvatar(name),
    title: role,
    location: '',
    yearsExperience: 0,
    workPreference: 'Hybrid',
    bio: '',
    verifiedSkills: [],
    appliedJobIds: [jobId],
    ...p,
    testResults: [{ testId: test.id, score: r.score, completedAt: r.at.split('T')[0], completedTime: r.at, durationSeconds: r.seconds, ...(r.breakdown && { breakdown: r.breakdown }) }],
  });
  const submission = (id: string, name: string, score: number, at: string, answers: AnswerRecord[]): Submission => ({
    id: `${jobId}-${id}`,
    candidateId: id,
    candidateName: name,
    businessId: jobId,
    jobId,
    testId: test.id,
    testTitle: test.title,
    score,
    completedAt: at,
    answers,
  });

  const people = [person(YOU, 'Your try', {}, { score: own.score, at: own.completedAt, seconds: own.seconds, breakdown: own.breakdown })];
  const submissions = [submission(YOU, 'Your try', own.score, own.completedAt, own.answers)];
  const tags: Record<string, string> = { [YOU]: 'You' };
  for (const { who, answer } of exampleAnswers(sim)) {
    const codes = { [q.id]: JSON.stringify(swapAll(answer, swap)) };
    const graded = await gradeTest(test, codes);
    const at = new Date(Date.parse(own.completedAt) - who.daysAgo * 86_400_000).toISOString();
    people.push(person(who.id, who.name, { location: `${NOT_REAL} · ${who.location}`, yearsExperience: who.years, email: `${who.name.toLowerCase().replace(' ', '.')}@example.com` }, { score: graded.score, at, seconds: who.minutes * 60 }));
    submissions.push(submission(who.id, who.name, graded.score, at, answerRecords(test, codes, graded.perQuestion, graded.feedback, graded.runs, {})));
    tags[who.id] = NOT_REAL;
  }

  const first = new Date(Date.parse(own.completedAt) - 5 * 86_400_000).toISOString();
  const job: JobPosting = {
    id: jobId,
    title: role,
    companyName: client.company,
    companyLogo: client.logo ?? '',
    businessId: jobId,
    location: '',
    workType: 'Hybrid',
    salaryRange: '',
    description: '',
    department: '',
    postedDate: first.split('T')[0],
    requirements: [],
    testIds: [test.id],
    testsRequired: true,
    invitations: people.map((p) => {
      const at = p.testResults[0].completedTime!;
      return { candidateId: p.id, invitedAt: at, via: 'link', openedAt: at, startedAt: at };
    }),
    applicantCount: people.length,
    status: 'active',
  };
  return { job, test, people, submissions, tags };
}
