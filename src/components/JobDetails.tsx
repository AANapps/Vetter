import { CANDIDATE_SCORES } from '../lib/features';
import { GuestDoneCard, LinkSteps, SubmittedCard } from './LinkSteps';
import { JobDescription } from './JobDescription';
import React, { useEffect, useRef, useState } from 'react';
import { Pic } from './Pic';
import { BackButton } from './BackButton';
import { ChevronLeft, ChevronRight, MapPin, Play, Send, X } from 'lucide-react';
import { DoneMark } from './icons';
import { DoneDot, DoneLabel } from './DoneLabel';
import { ApplicationProgress } from './ApplicationProgress';
import { candidateStageLabel } from '../lib/applicationStage';
import { AppNotification, AssessmentTest, Business, CandidateJobMatch, JobPosting, User, isClosedJob } from '../types';
import { attemptsAt, jobTestProgress, jobTestsOf } from '../lib/jobTests';

const DAY_MS = 86400000;

// A fit is shown once they've taken one of the job's tests (or it has none): before that it's a guess that only discourages
// Fit comes only from the job's tests, so it's known once they've taken one of them
export const fitKnown = (job: JobPosting, candidate: User) => job.testIds.length > 0 && jobTestProgress(job, candidate).done > 0;

// "12 Oct 2026"
const formatDate = (iso: string) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

const daysFromToday = (iso: string) => {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.round((new Date(`${iso}T00:00:00`).getTime() - today.getTime()) / DAY_MS);
};

export const postedAgo = (iso: string) => {
  const days = -daysFromToday(iso);
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  return `${days} days ago`;
};

const closesIn = (iso: string) => {
  const days = daysFromToday(iso);
  if (days < 0) return 'Closed';
  if (days === 0) return 'Closes today';
  return `${days} ${days === 1 ? 'day' : 'days'} left`;
};

const Detail: React.FC<{ label: string; value: React.ReactNode; note?: string }> = ({ label, value, note }) => (
  <div className="flex justify-between gap-4 py-2">
    <dt className="text-slate-500">{label}</dt>
    <dd className="text-right">
      <div className="font-semibold text-slate-900">{value}</div>
      {note && <div className="text-[11px] text-slate-500">{note}</div>}
    </dd>
  </div>
);

export const BulletList: React.FC<{ title: string; items?: string[] }> = ({ title, items }) =>
  items && items.length > 0 ? (
    <div className="space-y-2">
      <h4 className="text-sm font-bold text-slate-900">{title}</h4>
      <ul className="list-disc pl-5 space-y-1.5 text-sm text-slate-700 leading-relaxed marker:text-slate-400">
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </div>
  ) : null;

// A job's tests, in order, each with the candidate's best score on it
export interface JobTest {
  key: string;
  // What the test is for on this job: "Required to apply" or "For this job"
  label: string;
  required: boolean;
  name: string;
  test: AssessmentTest;
  score?: number;
  // Tries left at it, when the job limits them
  attemptsLeft?: number;
}

// The score is the one the job counts: with an attempt limit, the best of the first tries only
export const getJobTests = (job: JobPosting, candidate: User, tests: AssessmentTest[]): JobTest[] => {
  const progress = jobTestProgress(job, candidate);
  return jobTestsOf(job, tests).map((test) => ({
    key: test.id,
    label: job.testsRequired ? 'Required' : 'Optional',
    required: job.testsRequired,
    name: test.title,
    test,
    score: progress.scores[test.id],
    attemptsLeft: attemptsAt(job, candidate, test.id).left,
  }));
};

// A job's tests on the job board, one block each: what it's for, then to do or your result.
// More than three slide sideways, three to a view
export const JobTests: React.FC<{ items: JobTest[]; onStart?: (test: AssessmentTest) => void }> = ({ items, onStart }) => {
  const trackRef = useRef<HTMLUListElement>(null);
  const [edges, setEdges] = useState({ atStart: true, atEnd: false });
  const slides = items.length > 3;

  const updateEdges = () => {
    const el = trackRef.current;
    if (!el) return;
    setEdges({ atStart: el.scrollLeft <= 1, atEnd: el.scrollLeft + el.clientWidth >= el.scrollWidth - 1 });
  };

  useEffect(() => {
    if (!slides) return;
    updateEdges();
    window.addEventListener('resize', updateEdges);
    return () => window.removeEventListener('resize', updateEdges);
  }, [slides, items.length]);

  if (items.length === 0) return null;
  const done = items.filter((t) => t.score !== undefined).length;

  const slide = (dir: 1 | -1) => {
    const el = trackRef.current;
    if (!el) return;
    const card = el.querySelector('li');
    const step = card ? card.getBoundingClientRect().width + 12 : el.clientWidth;
    el.scrollBy({ left: dir * step, behavior: 'smooth' });
  };

  const arrow = (dir: 1 | -1, disabled: boolean) => (
    <button
      onClick={() => slide(dir)}
      disabled={disabled}
      aria-label={dir === 1 ? 'Next tests' : 'Previous tests'}
      className="p-1 rounded-md border border-slate-200 bg-white text-slate-600 hover:text-indigo-700 hover:border-indigo-200 disabled:opacity-40 disabled:pointer-events-none transition-colors"
    >
      {dir === 1 ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
    </button>
  );

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h4 className="text-sm font-bold text-slate-900">Tests for this job</h4>
        <div className="flex items-center gap-3">
          <span className="text-[11px] font-medium text-slate-500">
            {done} of {items.length} done
          </span>
          {slides && (
            <div className="flex items-center gap-1">
              {arrow(-1, edges.atStart)}
              {arrow(1, edges.atEnd)}
            </div>
          )}
        </div>
      </div>
      <ul
        ref={trackRef}
        onScroll={slides ? updateEdges : undefined}
        className={
          slides
            ? 'flex gap-3 overflow-x-auto snap-x snap-mandatory scroll-smooth [scrollbar-width:none] [&::-webkit-scrollbar]:hidden [&>li]:snap-start [&>li]:shrink-0 [&>li]:basis-[85%] sm:[&>li]:basis-[calc((100%-0.75rem)/2)] lg:[&>li]:basis-[calc((100%-1.5rem)/3)]'
            : 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3'
        }
      >
        {items.map((t) => (
          <TestBlock key={t.key} item={t} onStart={onStart && (() => onStart(t.test))} />
        ))}
      </ul>
    </div>
  );
};

const TestBlock: React.FC<{ item: JobTest; onStart?: () => void }> = ({ item: t, onStart }) => (
  <li className="flex flex-col gap-3 p-4 bg-white border border-slate-200 rounded-xl">
    <span className="text-[11px] font-medium text-slate-500">{t.label}</span>
    <div className="text-sm font-semibold text-slate-900 leading-snug">{t.name}</div>
    <div className="mt-auto">
      <StartOrDone done={t.score !== undefined} attemptsLeft={t.attemptsLeft} onStart={onStart} />
    </div>
  </li>
);

interface JobDetailsProps {
  job: JobPosting;
  match: CandidateJobMatch;
  candidate: User;
  allCandidates: User[];
  tests: AssessmentTest[];
  business?: Business;
  isApplied: boolean;
  // The company's latest move of their application, if it's made one
  moved?: AppNotification;
  // Left out when a company is looking: they see the job as candidates do, but can't apply or see a fit
  onApply?: () => void;
  // One of the job's tests: finishing them all can send the application
  onStartJobTest: (test: AssessmentTest) => void;
  onOpenTest: (testId: string) => void;
  // One column, for a narrow pane beside the job list: the short test list and job details come first, the description after
  stacked?: boolean;
  // Shown at the foot of a stacked pane (the job's test cards)
  footer?: React.ReactNode;
}

export const JobDetails: React.FC<JobDetailsProps> = ({
  job,
  match,
  candidate,
  tests,
  business,
  isApplied,
  onApply,
  onStartJobTest,
  onOpenTest,
  stacked,
  footer,
}) => {
  const jobTests = getJobTests(job, candidate, tests);
  // Every one of the job's tests taken: the candidate can apply from right here
  const allTaken = jobTests.length > 0 && jobTests.every((t) => t.score !== undefined);
  const testRows = (
    <ul className="divide-y divide-slate-100 bg-white rounded-xl text-xs">
      {jobTests.length === 0 && <li className="px-4 py-2.5 text-slate-500">No tests for this job yet</li>}
      {jobTests.map((t) => (
        <TestRow
          key={t.key}
          label={t.label}
          labelTone={t.required ? 'required' : 'muted'}
          test={t.test}
          score={t.score}
          attemptsLeft={t.attemptsLeft}
          // The company's own view of a closed job (no onApply) can still try its tests
          closed={!!onApply && isClosedJob(job)}
          onStart={() => onStartJobTest(t.test)}
          onOpenTest={onOpenTest}
        />
      ))}
    </ul>
  );

  const details = (
    <>
      <div>
        <h4 className="text-sm font-bold text-slate-900 mb-1">Job details</h4>
        <dl className="divide-y divide-slate-100">
          <Detail label="Pay" value={job.salaryRange} note="a year" />
          {job.employmentType && <Detail label="Job type" value={job.employmentType} />}
          <Detail label="Work setting" value={job.workType} />
          <Detail label="Location" value={job.location} />
          {job.experienceLevel && <Detail label="Experience" value={job.experienceLevel} />}
          <Detail label="Department" value={job.department} />
        </dl>
      </div>

      <div>
        <h4 className="text-sm font-bold text-slate-900 mb-1">Dates</h4>
        <dl className="divide-y divide-slate-100">
          <Detail label="Posted" value={formatDate(job.postedDate)} note={postedAgo(job.postedDate)} />
          {job.closingDate && (
            <Detail label="Applications close" value={formatDate(job.closingDate)} note={closesIn(job.closingDate)} />
          )}
          {job.startDate && <Detail label="Start date" value={job.startDate} />}
        </dl>
      </div>

      <div className="text-slate-500">{job.applicantCount} people have applied</div>
    </>
  );
  const testsSection = (
    <section className="space-y-2 pt-1">
      <div>
        <h4 className="text-sm font-bold text-slate-900">Tests for this job</h4>
        {jobTests.length > 0 && (
          <p className="text-[11px] text-slate-500">
            {job.companyName} sees your score{jobTests.length > 1 ? 's' : ''}.{onApply ? ' Each also counts on your profile.' : ''}
          </p>
        )}
      </div>
      {testRows}
      {allTaken && onApply &&
        (isApplied ? (
          <div className="pt-3 border-t border-slate-100 flex">
            <DoneLabel>Applied</DoneLabel>
          </div>
        ) : isClosedJob(job) ? null : (
          <div className="flex items-center justify-between gap-3 pt-3 border-t border-slate-100">
            <span className="text-slate-900 font-medium">{jobTests.length === 1 ? "You've done the test for this job" : "You've done every test for this job"}</span>
            <button
              onClick={onApply}
              className="shrink-0 h-11 px-6 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap transition-colors"
            >
              <Send className="w-4 h-4" />
              <span>Apply</span>
            </button>
          </div>
        ))}
    </section>
  );
  const description = (
    <>
      <div className="space-y-2">
        <h4 className="text-base font-bold text-slate-900">Full job description</h4>
        <JobDescription text={job.description} />
      </div>

      <BulletList title="What you'll do" items={job.responsibilities} />
      <BulletList title="What you'll need" items={job.qualifications} />
      <BulletList title="Nice to have" items={job.niceToHave} />

      {job.benefits && job.benefits.length > 0 && (
        <div className="space-y-2">
          <h4 className="text-sm font-bold text-slate-900">Benefits</h4>
          <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1.5 text-sm text-slate-700">
            {job.benefits.map((b) => (
              <li key={b} className="flex items-start gap-2">
                <DoneMark className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
                <span>{b}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {business && (
        <div className="space-y-2">
          <h4 className="text-sm font-bold text-slate-900">About {business.name}</h4>
          <JobDescription text={business.description} />
          <div className="text-[11px] text-slate-500">
            {business.industry} &middot; {business.companySize} &middot; HQ {business.headquarters}
          </div>
          <div className="flex flex-wrap gap-1.5 pt-1">
            {business.techStack.map((t) => (
              <span key={t} className="text-[11px] px-2 py-0.5 bg-slate-50 border border-slate-200 rounded text-slate-600 font-mono">
                {t}
              </span>
            ))}
          </div>
        </div>
      )}
    </>
  );

  // Narrow pane: tests and job details on top, then the description, then the test cards (user, 2026-12-22)
  if (stacked)
    return (
      <div>
        <div className="p-6 border-b border-slate-200 text-xs space-y-5">
          {testsSection}
          {details}
        </div>
        <div className="p-6 space-y-7">{description}</div>
        {footer && <div className="p-6 border-t border-slate-200">{footer}</div>}
      </div>
    );

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3">
      {/* Left: the full description */}
      <div className="lg:col-span-2 p-6 space-y-7 lg:border-r border-slate-200">{description}</div>

      {/* Right: job details, dates, then the tests for this job */}
      <aside className="p-6 border-t border-slate-200 text-xs space-y-5 lg:border-t-0">
        {details}
        {testsSection}
      </aside>
    </div>
  );
};

// One test on the job, on one line: what it's for, then your score or a button to take it
// Each of a job's tests: Start, or Done once it's done (user, 2026-12-12)
// A closed job's tests can't be started, so they have no button
const StartOrDone: React.FC<{ done: boolean; closed?: boolean; attemptsLeft?: number; onStart?: () => void }> = ({ done, closed, attemptsLeft, onStart }) =>
  done ? (
    <DoneLabel data-ref="job-test-completed" />
  ) : closed ? (
    <span className="text-[11px] font-medium text-slate-500" data-ref="job-test-closed">Job closed</span>
  ) : attemptsLeft === 0 ? (
    <span className="text-[11px] font-medium text-slate-500">No attempts left</span>
  ) : onStart ? (
    <button
      onClick={onStart}
      title={attemptsLeft !== undefined ? `${attemptsLeft} ${attemptsLeft === 1 ? 'attempt' : 'attempts'} left` : undefined}
      className="inline-flex items-center gap-2 h-10 pl-4 pr-5 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold whitespace-nowrap transition-colors"
      data-ref="job-test-start"
    >
      <Play className="w-3.5 h-3.5 fill-current" />
      Start
    </button>
  ) : (
    <span className="text-[11px] font-medium text-slate-500">To do</span>
  );

const TestRow: React.FC<{
  label: string;
  labelTone: 'required' | 'muted';
  test: AssessmentTest;
  score?: number;
  attemptsLeft?: number;
  closed?: boolean;
  onStart: () => void;
  onOpenTest: (testId: string) => void;
}> = ({ label, labelTone, test, score, attemptsLeft, closed, onStart, onOpenTest }) => {
  return (
    <li className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
      <div className="min-w-0 flex items-baseline gap-2 flex-wrap">
        <span className={`text-[11px] font-medium ${labelTone === 'required' ? 'text-slate-600' : 'text-slate-400'}`}>{label}</span>
        <button onClick={() => onOpenTest(test.id)} className="font-semibold text-slate-900 hover:text-indigo-700 text-left">
          {test.title}
        </button>
      </div>

      <div className="flex items-center gap-2.5 shrink-0 ml-auto">
        <StartOrDone done={score !== undefined} closed={closed} attemptsLeft={attemptsLeft} onStart={onStart} />
      </div>
    </li>
  );
};

// Company, title, pay and fit: the top of both the pop-up and the job page
export const JobHeader: React.FC<{
  job: JobPosting;
  match: CandidateJobMatch;
  titleAs: 'h1' | 'h2';
  isApplied: boolean;
  moved?: AppNotification;
  onApply?: () => void;
  children?: React.ReactNode;
  // The fit only means something once they've taken one of the job's tests
  showFit?: boolean;
}> = ({ job, match, titleAs: Title, isApplied, moved, onApply, children, showFit = true }) => (
  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
    <div className="flex items-start gap-4 min-w-0">
      <div className="w-12 h-12 rounded-xl overflow-hidden shrink-0 bg-slate-100">
        <Pic src={job.companyLogo} alt="" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
      </div>
      <div className="space-y-1 min-w-0">
        <div className="text-xs text-slate-500">
          {job.companyName} &middot; {job.department}
        </div>
        <Title className="text-lg font-bold text-slate-900 tracking-tight">{job.title}</Title>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
          <span className="flex items-center gap-1">
            <MapPin className="w-3 h-3 text-slate-400" />
            {job.location} ({job.workType})
          </span>
          <span aria-hidden="true">&middot;</span>
          <span className="font-mono text-slate-700 font-medium">{job.salaryRange}</span>
        </div>
        <div className="flex flex-wrap items-center gap-3 pt-2">
          {!onApply ? null : moved?.stage === 'archived' ? (
            <span className="h-11 px-5 rounded-full bg-slate-100 text-sm font-semibold text-slate-600 inline-flex items-center">Application closed</span>
          ) : isApplied ? (
            <DoneLabel big>{moved?.stage && moved.stage !== 'invited' ? candidateStageLabel(moved.stage) : 'Applied'}</DoneLabel>
          ) : isClosedJob(job) ? (
            <span className="h-11 px-5 rounded-full bg-slate-100 text-sm font-semibold text-slate-600 inline-flex items-center">No longer taking applications</span>
          ) : (
            <button
              onClick={onApply}
              className="h-11 px-6 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap transition-colors"
            >
              <Send className="w-4 h-4" />
              <span>Apply now</span>
            </button>
          )}
          {children}
        </div>
      </div>
    </div>
    {onApply && showFit && (
      <div className="sm:text-right shrink-0">
        <div className="text-[11px] text-slate-500 font-medium">Your Fit</div>
        <div className="text-2xl font-extrabold font-mono tabular-nums text-indigo-600">{match.overallFitPercentage}%</div>
        <div className="text-[10px] text-slate-500 font-medium">{match.matchTier}</div>
      </div>
    )}
  </div>
);

// The full listing as a pop-up over the job board: a quick view of the job page
export const JobDetailsModal: React.FC<JobDetailsProps & { onClose: () => void; onOpenPage?: () => void }> = ({
  onClose,
  onOpenPage,
  ...props
}) => {
  const { job, match } = props;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = previousOverflow;
    };
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={job.title}
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-2xl max-w-5xl w-full max-h-[90vh] overflow-y-auto shadow-2xl relative text-slate-900"
      >
        <div className="sm:sticky top-0 z-10 bg-white border-b border-slate-200 p-6 pr-14">
          <JobHeader job={job} match={match} titleAs="h2" isApplied={props.isApplied} moved={props.moved} onApply={props.onApply} showFit={fitKnown(props.job, props.candidate)}>
            {onOpenPage && (
              <button onClick={onOpenPage} className="h-11 px-5 rounded-full border border-slate-200 hover:border-slate-300 hover:bg-slate-50 text-sm font-semibold text-slate-700 whitespace-nowrap transition-colors">
                Open job page &rarr;
              </button>
            )}
          </JobHeader>
          <button
            onClick={onClose}
            aria-label="Close"
            className="absolute top-5 right-5 p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <JobDetails {...props} />
      </div>
    </div>
  );
};

// Signed out on a job: the sign-up window, and whether a test needs an account before it's started
// doneTestId: the test they finished before signing up, its result waiting for their account
export type JobVisitor = { doneTestId?: string; onJoin: () => void; needsAccount: (test: AssessmentTest) => boolean };

// How to apply, in three steps, at the top of the job's page: an account, the job's tests, then the application. A
// visitor from a company's link sees step 1 first; someone signed in sees where they're up to and the one thing to do
const ApplySteps: React.FC<JobDetailsProps & { visitor?: JobVisitor }> = ({ job, candidate, tests, isApplied, moved, onApply, onStartJobTest, visitor }) => {
  const jobTests = getJobTests(job, candidate, tests);
  // Closed: nothing to do here (the header says it's closed), unless they applied and finished every test
  if (!onApply || (isClosedJob(job) && (!isApplied || jobTests.some((t) => t.score === undefined)))) return null;
  const minutes = jobTests.reduce((sum, t) => sum + (t.test.estimatedMinutes ?? 0), 0);
  const next = jobTests.find((t) => t.score === undefined && t.attemptsLeft !== 0);
  const done = jobTests.filter((t) => t.score !== undefined).length;
  const allTaken = jobTests.length > 0 && done === jobTests.length;
  // Which step they're on: 1 account, 2 tests, 3 apply, 4 applied
  // Having done the tests isn't applying: only an application is (user, 2026-12-30: a library test done earlier read as
  // already submitted). Finishing them from the job applies at once (handleCompleteTest)
  const sent = isApplied;
  const at = visitor ? 1 : jobTests.length && !allTaken ? 2 : sent ? 4 : 3;
  // From a link: signed out, the three steps; signed in and applied, just an Applied card (user, 2026-12-12)
  const doneHere = visitor && jobTests.find((t) => t.test.id === visitor.doneTestId);
  if (visitor && doneHere) return <GuestDoneCard title={doneHere.test.title} company={job.companyName} more={jobTests.length - 1} onJoin={visitor.onJoin} />;
  if (visitor && next) return <LinkSteps company={job.companyName} tests={jobTests.length} minutes={minutes} free={!visitor.needsAccount(next.test)} onStart={() => onStartJobTest(next.test)} />;
  // Once the company has moved the application, its progress says it all (above this on the page)
  if (!visitor && sent && (allTaken || !jobTests.length) && moved?.stage && moved.stage !== 'invited') return null;
  if (!visitor && moved?.stage === 'archived') return null;
  if (!visitor && allTaken && sent) {
    return <SubmittedCard applied company={job.companyName} what={jobTests.length > 1 ? 'Your tests' : 'Your test'} />;
  }
  const steps = [
    { n: 1, title: visitor ? 'Create your free account' : 'Signed in', body: visitor ? 'Takes a minute. You come straight back here.' : `As ${candidate.name}` },
    {
      n: 2,
      title: allTaken ? (jobTests.length === 1 ? 'Test done' : 'Tests done') : jobTests.length ? `Take ${jobTests.length === 1 ? 'the test' : `the ${jobTests.length} tests`}` : 'No tests for this job',
      body: allTaken ? 'Nothing more to take: your results go with your application' : jobTests.length ? `About ${minutes} min${jobTests.length > 1 ? ' in all' : ''} · ${done} of ${jobTests.length} done` : 'Apply straight away',
    },
    { n: 3, title: sent ? 'Applied' : 'Send your application', body: `${job.companyName} sees your results${sent ? '' : ' once you apply'}` },
  ];
  return (
    <section aria-label="How to apply" className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">How to apply</h2>
          <p className="text-sm text-slate-600">
            {allTaken
              ? `You've already done ${jobTests.length === 1 ? 'the test' : 'every test'} for this job. Apply to send your ${jobTests.length === 1 ? 'result' : 'results'} to ${job.companyName}.`
              : `${job.companyName} hires on what you can do: take ${jobTests.length === 1 ? 'its test' : 'its tests'} and your scores go with your application.`}
          </p>
        </div>
        {/* The one thing to do now */}
        {at === 1 && visitor && (
          <button onClick={visitor.onJoin} className="shrink-0 h-11 px-6 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold whitespace-nowrap">
            Apply
          </button>
        )}
        {at === 2 && next && (
          <button onClick={() => onStartJobTest(next.test)} className="shrink-0 h-11 pl-5 pr-6 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold inline-flex items-center gap-2.5 whitespace-nowrap">
            <Play className="w-3.5 h-3.5 fill-current" />
            {done === 0 ? 'Start test 1' : `Continue with test ${done + 1}`}
          </button>
        )}
        {at === 3 && (
          <button onClick={onApply} className="shrink-0 h-11 px-6 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold inline-flex items-center gap-2.5 whitespace-nowrap">
            <Send className="w-4 h-4" />
            {allTaken ? 'Apply' : 'Send application'}
          </button>
        )}
        {at === 4 && (
          <DoneLabel big>Applied</DoneLabel>
        )}
      </div>
      <ol className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {steps.map((st) => {
          const complete = at > st.n;
          const current = at === st.n;
          return (
            <li key={st.n} className={`pt-3 border-t-2 flex items-start gap-3 ${current ? 'border-indigo-600' : complete ? 'border-indigo-200' : 'border-slate-200'}`}>
              {complete ? (
                <DoneDot />
              ) : (
                <span className={`w-6 h-6 rounded-full grid place-items-center shrink-0 text-[11px] font-bold ${current ? 'bg-indigo-600 text-white' : 'border border-slate-300 text-slate-400'}`}>{st.n}</span>
              )}
              <span className="min-w-0">
                <span className={`block text-sm font-semibold ${current ? 'text-slate-900' : complete ? 'text-slate-500' : 'text-slate-600'}`}>{st.title}</span>
                <span className="block text-xs text-slate-500">{st.body}</span>
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
};

// The job's own page, linkable at /jobs/<slug>/
export const JobPage: React.FC<JobDetailsProps & { onBack: () => void; visitor?: JobVisitor }> = ({ onBack, visitor, ...props }) => (
  <div className="space-y-6">
    <BackButton onClick={onBack}>Back</BackButton>
    {!visitor && props.moved && <ApplicationProgress job={props.job} moved={props.moved} applied={props.isApplied} />}
    <ApplySteps {...props} visitor={visitor} />
    <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
      <div className="p-6 border-b border-slate-200">
        <JobHeader job={props.job} match={props.match} titleAs="h1" isApplied={props.isApplied} moved={props.moved} onApply={props.onApply} showFit={fitKnown(props.job, props.candidate)} />
      </div>
      <JobDetails {...props} />
    </div>
  </div>
);
