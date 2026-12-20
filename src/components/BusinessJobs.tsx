import { JobDescription } from './JobDescription';
import { useSessionState } from '../lib/sessionState';
import React, { useEffect, useState } from 'react';
import { Pic } from './Pic';
import { JobAuthor } from './JobAuthor';
import { BackButton } from './BackButton';
import { backOr } from '../lib/back';
import { AssessmentTest, Business, JobPosting, TestDraft, TrialResult, User } from '../types';
import { BulletList, JobDetailsModal } from './JobDetails';
import { SectorSelect } from './SectorPicker';
import { FOCUS_SECTOR, SectorId, jobSector, sectorLabel as sectorName } from '../lib/sectors';
import { TIERS, tiersOf } from '../lib/tiers';
import { calculateCandidateJobMatch } from '../lib/matchingAlgorithm';
import {
  TRACKING_LABELS,
  TrackingRow,
  TrackingStatus,
  VIA_LABELS,
  jobFunnel,
  jobLink,
  jobTestsOf,
  jobTracking,
  totalMinutes,
} from '../lib/jobTests';
import { versionTitle } from '../lib/testLevels';
import {
  AudienceFilters,
  CANDIDATE_LEVELS,
  CAREER_STAGES,
  SUBJECTS,
  audienceIsEmpty,
  cityOf,
  emptyAudience,
  headline,
  inviteEmail,
  levelOf,
  matchesAudience,
} from '../lib/audience';
import { formatDuration } from './TestLeaderboard';
import { JobForm } from './JobForm';
import { EditJobDialog } from './EditJobDialog';
import { JobCandidates } from './JobCandidates';
import { ResultsReview } from './ResultsReview';
import { LeadChange, LeadsView } from './LeadsView';
import { LEAD_STAGES, LeadRow } from '../lib/leads';
import { ArrowLeft, Check, ChevronDown, ChevronRight, Copy, Download, Link2, Mail, MapPin, Pencil, Plus, Search, Send, Share2, Trash2, UserPlus, X } from 'lucide-react';
import { AiSpark, DoneMark } from './icons';

interface BusinessJobsProps {
  // The company signed in; without one, the Corprax team sees every company's jobs
  business?: Business;
  businesses: Business[];
  jobs: JobPosting[];
  tests: AssessmentTest[];
  candidates: User[];
  // The job open, or null for the list
  selectedJobId: string | null;
  // A job whose sharing opens as soon as it's shown (just posted, or a test sent from elsewhere), then cleared
  shareJobId?: string | null;
  onShareOpened?: () => void;
  onSelect: (jobId: string | null) => void;
  onCreateJob: (job: JobPosting) => void;
  onEditTests: (jobId: string) => void;
  // Corprax's AI suggests library tests for the job and writes a new one
  onSuggestTests: (jobId: string) => void;
  // Reopens one of the company's own tests in the chat with Corprax, to change it by asking
  // The company's own test: edited where it was made (the test chat for AI tests, the builder for ones made by hand)
  onEditTest: (jobId: string, testId: string) => void;
  onUpdateJobRequirements: (jobId: string, requirements: JobPosting['requirements']) => void;
  // The sector a job is listed under for candidates
  onUpdateJobSector: (jobId: string, sector: SectorId) => void;
  // Job drafts: kept to finish later, or while a test for them is built with AI
  onSaveJobDraft?: (job: JobPosting) => void;
  onBuildTestWithAI?: (job: JobPosting) => void;
  onContinueJobDraft?: (jobId: string) => void;
  // Tests being written with AI for a job, still drafts
  testDrafts?: TestDraft[];
  onContinueTestDraft?: (draft: TestDraft) => void;
  // Public on the job board, or invite only
  onUpdateJobVisibility?: (jobId: string, visibility: 'public' | 'invite') => void;
  // Editing the job's details (title, description, pay…), for the company that posted it
  onUpdateJob?: (job: JobPosting) => void;
  // A candidate's ⋯ menu in the pipeline: invite them onto the company's team
  onInviteToTeam?: (candidate: User) => void;
  // The sector the company hires in, which new jobs start in; only its owner can change it
  onUpdateCompanySector?: (sector: SectorId) => void;
  onEmail: (jobId: string, emails: string[]) => void;
  onInvite: (jobId: string, candidateIds: string[]) => void;
  onOpenPerson: (personId: string) => void;
  // A candidate opened from one of the jobs: their profile pops up with why they fit that job
  onOpenPersonForJob?: (personId: string, jobId: string) => void;
  onOpenTest: (testId: string) => void;
  // Every lead for the jobs shown; a job's page shows its own pipeline
  leadRows: LeadRow[];
  onUpdateLead: (row: LeadRow, change: LeadChange) => void;
  // Takes the job down for good, with who it was sent to
  onDeleteJob: (jobId: string) => void;
  // The company taking one of the job's tests itself, as a candidate would; its score is saved as a trial
  onTryTest: (test: AssessmentTest, jobId: string) => void;
  // The company's saved tries, and the same as a stand-in candidate, so the job shows the team's best scores
  trials: TrialResult[];
  trialUser: User;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const STATUS_STYLES: Record<TrackingStatus, string> = {
  sent: 'bg-slate-100 text-slate-600',
  opened: 'bg-sky-50 text-sky-800',
  'in-progress': 'bg-indigo-50 text-slate-800',
  completed: 'bg-emerald-50 text-emerald-800',
};

const formatDay = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

export const CopyLinkButton: React.FC<{ job: JobPosting; label?: string; className?: string }> = ({ job, label = 'Copy link', className = '' }) => {
  const [copied, setCopied] = useState(false);
  const copy = async (e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(jobLink(job));
    } catch {
      // Clipboard blocked: the link is also shown in a selectable box on the job
      return;
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };
  return (
    <button onClick={copy} className={`flex items-center gap-1.5 font-semibold transition-colors ${className}`}>
      {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
      <span>{copied ? 'Copied' : label}</span>
    </button>
  );
};

// A company's jobs: each has its tests, the link to them, and how everyone sent them is getting on
export const BusinessJobs: React.FC<BusinessJobsProps> = (props) => {
  const { business, jobs: allJobs, selectedJobId } = props;
  const jobs = business ? allJobs.filter((j) => j.businessId === business.id) : allJobs;
  const selected = selectedJobId ? jobs.find((j) => j.id === selectedJobId) : undefined;
  // A company sees its own jobs, and in a second tab every job listed on Corprax
  const [view, setView] = useSessionState<'yours' | 'all'>('jobsView', 'yours');
  if (selected) return <JobDetail {...props} job={selected} />;
  if (!business) return <JobList {...props} jobs={jobs} />;
  const listings = allJobs.filter((j) => j.status === 'active' && (j.visibility !== 'invite' || j.businessId === business.id));
  return (
    <>
      <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-8 -mb-2">
        <div className="inline-flex p-1 bg-slate-100 rounded-lg" role="tablist" aria-label="Jobs">
          {[
            { id: 'yours' as const, label: 'Your jobs', count: jobs.length },
            { id: 'all' as const, label: 'All listings', count: listings.length },
          ].map((t) => (
            <button
              key={t.id}
              role="tab"
              aria-selected={view === t.id}
              onClick={() => setView(t.id)}
              className={`px-4 py-1.5 text-sm font-semibold rounded-md transition-colors ${view === t.id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-900'}`}
            >
              {t.label}
              <span className="ml-1.5 text-xs font-mono tabular-nums text-slate-400">{t.count}</span>
            </button>
          ))}
        </div>
      </div>
      {view === 'yours' ? (
        <JobList {...props} jobs={jobs} />
      ) : (
        <AllListings
          jobs={listings}
          business={business}
          businesses={props.businesses}
          tests={props.tests}
          candidates={props.candidates}
          trialUser={props.trialUser}
          onOpenOwn={props.onSelect}
          onOpenTest={props.onOpenTest}
        />
      )}
    </>
  );
};

// Asks before a job is deleted, saying how many people it was sent to
const confirmDeleteJob = (job: JobPosting, candidates: User[]) => {
  const emails = new Set(candidates.filter((c) => job.invitations.some((i) => i.candidateId === c.id)).map((c) => c.email.toLowerCase()));
  const sentTo = job.invitations.length + (job.invitedEmails ?? []).filter((e) => !emails.has(e)).length;
  const warning = sentTo ? ` It was sent to ${sentTo} ${sentTo === 1 ? 'person' : 'people'}; they'll lose access to it, though anyone who took a test keeps their result.` : '';
  return window.confirm(`Delete ${job.title}? It comes off the job board and your jobs for good.${warning} This can't be undone.`);
};

const JobList: React.FC<BusinessJobsProps> = ({
  business,
  onUpdateCompanySector,
  businesses,
  jobs: allJobsIn,
  tests,
  candidates,
  onSelect,
  onCreateJob,
  onDeleteJob,
  onEmail,
  onInvite,
  onOpenPerson,
  onOpenPersonForJob,
  onSaveJobDraft,
  onBuildTestWithAI,
  onContinueJobDraft,
  testDrafts = [],
  onContinueTestDraft,
}) => {
  // Drafts are listed on their own, each with the AI tests being written for it; the rest are the company's jobs
  const drafts = allJobsIn.filter((j) => j.status === 'draft');
  const jobs = allJobsIn.filter((j) => j.status !== 'draft');
  // The page always opens as the page; the form opens only from Post a job (jobs load after the page on Firebase, so
  // opening it when the list looked empty popped it up over companies that have jobs)
  const [isCreating, setIsCreating] = useState(false);
  const [sharing, setSharing] = useState<JobPosting | null>(null);
  const tracked = jobs.map((job) => {
    const rows = jobTracking(job, candidates);
    return { job, rows, funnel: jobFunnel(job, rows, candidates) };
  });
  const totals = tracked.reduce(
    (acc, t) => ({
      reached: acc.reached + t.funnel.reached,
      completed: acc.completed + t.funnel.completed,
    }),
    { reached: 0, completed: 0 }
  );
  // Across everyone who finished a job's tests
  const finishedScores = tracked.flatMap((t) => t.rows.flatMap((r) => (r.progress.score === undefined ? [] : [r.progress.score])));
  const averageScore = finishedScores.length ? Math.round(finishedScores.reduce((a, b) => a + b, 0) / finishedScores.length) : undefined;
  // The latest finished tests across every job
  const activity = tracked
    .flatMap(({ job, rows }) =>
      rows.flatMap((row) =>
        job.testIds.flatMap((testId) =>
          row.candidate.testResults
            .filter((r) => r.testId === testId)
            .map((r) => ({ job, row, testId, result: r }))
        )
      )
    )
    .sort((a, b) => (b.result.completedTime ?? b.result.completedAt).localeCompare(a.result.completedTime ?? a.result.completedAt))
    .slice(0, 8);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">{business ? 'Your jobs' : 'All jobs'}</h1>
          <p className="text-sm text-slate-500 max-w-xl">
            Each job has its tests. Send them to candidates, and every score lands on the job as it comes in.
          </p>
          {business && !FOCUS_SECTOR && (
            <div className="pt-1 flex items-center gap-2 text-xs text-slate-600">
              <label htmlFor="company-sector" className="font-semibold">
                Your sector
              </label>
              {onUpdateCompanySector ? (
                <SectorSelect
                  id="company-sector"
                  value={business.sector ?? ''}
                  onChange={onUpdateCompanySector}
                  className="px-2 py-1 bg-white border border-slate-300 rounded-lg text-xs font-medium text-slate-800"
                />
              ) : (
                <span id="company-sector">{business.sector ? sectorName(business.sector) : 'Not set'}</span>
              )}
              <span className="text-slate-400">New jobs start in it; each job can be changed on its page.</span>
            </div>
          )}
        </div>
        <button
          onClick={() => setIsCreating(true)}
          className="self-start px-4 py-2.5 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg flex items-center gap-2 shadow-xs"
        >
          <Plus className="w-4 h-4" />
          Post a job
        </button>
      </div>

      {/* Jobs not posted yet, and the tests being written with AI for them */}
      {drafts.length > 0 && (
        <section className="space-y-3">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Drafts</h2>
            <p className="text-xs text-slate-500">Jobs you haven't posted yet. Only your company can see them.</p>
          </div>
          <ul className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {drafts.map((job) => {
              const building = testDrafts.filter((d) => d.jobId === job.id);
              const ready = job.testIds.map((id) => tests.find((t) => t.id === id)).filter((t): t is AssessmentTest => !!t);
              return (
                <li key={job.id} className="p-4 rounded-xl bg-white border border-dashed border-slate-300 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <span className="text-[10px] font-semibold uppercase text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded">Draft</span>
                      {job.planPaused && (
                        <span className="ml-1.5 text-[10px] font-semibold text-rose-700 bg-rose-50 px-1.5 py-0.5 rounded" title="Your plan had no room for another open job, so it was taken down. Close a job, buy a job pass or upgrade, then post it again.">
                          Taken down: over your plan&rsquo;s open jobs
                        </span>
                      )}
                      <div className="mt-1 text-base font-bold text-slate-900 truncate">{job.title}</div>
                      <div className="text-xs text-slate-500">
                        {job.location} · {job.workType} · {job.salaryRange}
                      </div>
                    </div>
                    <button onClick={() => window.confirm(`Delete the draft "${job.title}"?`) && onDeleteJob(job.id)} className="text-[11px] font-semibold text-slate-400 hover:text-rose-600">
                      Delete
                    </button>
                  </div>
                  <div className="space-y-1.5">
                    {ready.map((t) => (
                      <div key={t.id} className="flex items-center gap-2 text-xs text-slate-700">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                        <span className="truncate">{t.title}</span>
                      </div>
                    ))}
                    {/* The AI test drafts within it */}
                    {building.map((d) => (
                      <div key={d.id} className="flex items-center justify-between gap-2 p-2 rounded-lg bg-amber-50 border border-amber-200">
                        <span className="min-w-0">
                          <span className="block text-[10px] font-semibold uppercase text-amber-700">AI test draft</span>
                          <span className="block text-xs font-medium text-slate-800 truncate">{d.test.title}</span>
                        </span>
                        {onContinueTestDraft && (
                          <button onClick={() => onContinueTestDraft(d)} className="shrink-0 text-[11px] font-semibold text-indigo-700 hover:underline">
                            Continue building
                          </button>
                        )}
                      </div>
                    ))}
                    {!ready.length && !building.length && <p className="text-xs text-slate-400">No tests yet.</p>}
                  </div>
                  {onContinueJobDraft && (
                    <button onClick={() => onContinueJobDraft(job.id)} className="w-full h-9 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold">
                      Finish and post
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {jobs.length === 0 ? (
        <div className="bg-white border border-dashed border-slate-300 rounded-2xl p-8 sm:p-12 text-center space-y-4">
          <p className="text-sm text-slate-600">Post a job, pick its tests, then send them to candidates or share the link.</p>
          <button
            onClick={() => setIsCreating(true)}
            className="px-5 py-2.5 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg inline-flex items-center gap-2"
          >
            <Plus className="w-4 h-4" />
            Post your first job
          </button>
        </div>
      ) : (
        <>
          <dl className="grid grid-cols-2 md:grid-cols-4 gap-px bg-slate-200 rounded-xl overflow-hidden border border-slate-200">
            {[
              { label: 'Open jobs', value: jobs.filter((j) => j.status === 'active').length },
              { label: 'Candidates sent tests', value: totals.reached },
              { label: 'Finished', value: totals.completed },
              { label: 'Average score', value: averageScore ?? '–' },
            ].map((s) => (
              <div key={s.label} className="bg-white px-5 py-4">
                <dt className="text-xs text-slate-500">{s.label}</dt>
                <dd className="text-2xl font-bold text-slate-900 font-mono tabular-nums">{s.value}</dd>
              </div>
            ))}
          </dl>

          <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_300px] gap-6 items-start">
            <ul className="space-y-3">
              {tracked.map(({ job, funnel }) => (
                <li key={job.id}>
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => onSelect(job.id)}
                    onKeyDown={(e) => e.key === 'Enter' && onSelect(job.id)}
                    className="group bg-white border border-slate-200 hover:border-indigo-300 rounded-xl p-5 space-y-4 cursor-pointer transition-colors"
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div className="min-w-0">
                        {!business && <div className="text-[11px] font-semibold text-indigo-700">{job.companyName}</div>}
                        <div className="flex items-center gap-2">
                          <span className="text-base font-bold text-slate-900 group-hover:text-indigo-700">{job.title}</span>
                          <JobAuthor job={job} />
                          {job.status !== 'active' && (
                            <span className="text-[10px] font-semibold uppercase text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded">{job.status}</span>
                          )}
                          {job.visibility === 'invite' && (
                            <span className="text-[10px] font-semibold uppercase text-violet-700 bg-violet-50 px-1.5 py-0.5 rounded">Invite only</span>
                          )}
                        </div>
                        <div className="text-xs text-slate-500 mt-0.5">
                          {job.location} &middot; {job.workType} &middot;{' '}
                          {job.testIds.length === 0
                            ? 'no tests yet'
                            : `${job.testIds.length} ${job.testIds.length === 1 ? 'test' : 'tests'} · ~${totalMinutes(job, tests)} min`}
                        </div>
                      </div>
                      <div className="shrink-0 flex items-center gap-1">
                        {job.testIds.length > 0 && (
                          <ShareButton
                            onClick={() => setSharing(job)}
                            className="shrink-0 px-3 py-1.5 text-xs text-slate-700 bg-white border border-slate-300 hover:border-indigo-400 rounded-lg"
                          />
                        )}
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            if (confirmDeleteJob(job, candidates)) onDeleteJob(job.id);
                          }}
                          onKeyDown={(e) => e.stopPropagation()}
                          aria-label={`Delete ${job.title}`}
                          title="Delete job"
                          className="p-1.5 rounded-lg text-rose-500 hover:text-rose-700 hover:bg-rose-50"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                    <FunnelBar funnel={funnel} compact />
                  </div>
                </li>
              ))}
            </ul>

            <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <h2 className="text-sm font-bold text-slate-900">Latest results</h2>
              {activity.length === 0 ? (
                <p className="text-xs text-slate-500">Nothing handed in yet.</p>
              ) : (
                <ul className="space-y-3">
                  {activity.map(({ job, row, testId, result }) => {
                    const test = tests.find((t) => t.id === testId);
                    return (
                      <li key={`${job.id}-${row.candidate.id}-${testId}-${result.completedTime ?? result.completedAt}`} className="flex items-start gap-2.5 text-xs">
                        <Pic src={row.candidate.avatarUrl} alt="" referrerPolicy="no-referrer" className="w-7 h-7 rounded-full object-cover bg-slate-100 shrink-0" />
                        <div className="min-w-0 flex-1">
                          <button onClick={() => (onOpenPersonForJob ? onOpenPersonForJob(row.candidate.id, job.id) : onOpenPerson(row.candidate.id))} className="font-semibold text-slate-900 hover:text-indigo-700">
                            {row.candidate.name}
                          </button>
                          <div className="text-slate-500 truncate">
                            {test ? test.title : testId} &middot; {job.title}
                          </div>
                        </div>
                        <span className="font-mono font-bold tabular-nums text-slate-900">{result.score}</span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </div>
        </>
      )}

      {sharing && (
        <ShareDialog job={sharing} candidates={candidates} onEmail={onEmail} onInvite={onInvite} onClose={() => setSharing(null)} />
      )}

      {isCreating && (
        <JobForm
          businesses={business ? [business] : businesses}
          postedBy={business ? 'company' : 'vetter'}
          tests={tests}
          onSaveDraft={
            onSaveJobDraft
              ? (job) => {
                  onSaveJobDraft(job);
                  setIsCreating(false);
                }
              : undefined
          }
          onBuildWithAI={
            onBuildTestWithAI
              ? (job) => {
                  setIsCreating(false);
                  onBuildTestWithAI(job);
                }
              : undefined
          }
          onSave={(job) => {
            onCreateJob(job);
            setIsCreating(false);
            onSelect(job.id);
          }}
          onCancel={() => setIsCreating(false)}
        />
      )}
    </div>
  );
};

const FunnelBar: React.FC<{ funnel: ReturnType<typeof jobFunnel>; compact?: boolean }> = ({ funnel, compact }) => {
  const stages = [
    { label: 'Sent', value: funnel.reached },
    { label: 'Opened', value: funnel.opened },
    { label: 'Started', value: funnel.started },
    { label: 'Finished', value: funnel.completed },
  ];
  const max = Math.max(1, funnel.reached);
  return (
    <div className={`grid grid-cols-4 ${compact ? 'gap-2' : 'gap-3'}`}>
      {stages.map((s, i) => (
        <div key={s.label} className="min-w-0">
          <div className={`${compact ? 'h-1.5' : 'h-2'} bg-slate-100 rounded-full overflow-hidden`}>
            <div
              className={`h-full rounded-full ${i === stages.length - 1 ? 'bg-emerald-500' : 'bg-indigo-500'}`}
              style={{ width: `${(s.value / max) * 100}%` }}
            />
          </div>
          <div className={`mt-1.5 flex items-baseline gap-1 ${compact ? 'text-[11px]' : 'text-xs'}`}>
            <span className={`font-bold text-slate-900 tabular-nums ${compact ? '' : 'text-lg'}`}>{s.value}</span>
            <span className="text-slate-500 truncate">{s.label}</span>
          </div>
        </div>
      ))}
    </div>
  );
};

const FILTERS: { id: TrackingStatus | 'all'; label: string }[] = [
  { id: 'all', label: 'Everyone' },
  { id: 'sent', label: 'Not opened' },
  { id: 'opened', label: 'Opened' },
  { id: 'in-progress', label: 'In progress' },
  { id: 'completed', label: 'Completed' },
];

// Finished first, best score first; then by how far they've got
const rank = (a: TrackingRow, b: TrackingRow) => {
  if ((a.progress.score === undefined) !== (b.progress.score === undefined)) return a.progress.score === undefined ? 1 : -1;
  if (a.progress.score !== undefined && b.progress.score !== undefined) return b.progress.score - a.progress.score;
  return b.progress.done - a.progress.done;
};

const JobDetail: React.FC<BusinessJobsProps & { job: JobPosting }> = ({
  job,
  shareJobId,
  onShareOpened,
  business,
  tests,
  candidates,
  onSelect,
  onEditTests,
  onSuggestTests,
  onEditTest,
  onUpdateJobRequirements,
  onUpdateJobSector,
  onUpdateJobVisibility,
  onUpdateJob,
  onInviteToTeam,
  onEmail,
  onInvite,
  onOpenPerson: openFullPage,
  onOpenPersonForJob,
  onOpenTest,
  leadRows,
  onUpdateLead,
  onDeleteJob,
  onTryTest,
  trials,
  trialUser,
}) => {
  const [filter, setFilter] = useState<TrackingStatus | 'all'>('all');
  // Ticked people in the results table, to move to a stage together (user, 2026-12-12)
  const [picked, setPicked] = useState<Set<string>>(new Set());
  // See results: one candidate's work on this job's tests, with the marking beside it (user, 2026-12-12)
  const [reviewFor, setReviewFor] = useState<{ id: string; name: string } | null>(null);
  const leadOf = (candidateId: string) => leadRows.find((l) => l.job.id === job.id && l.candidate.id === candidateId);
  // A candidate opened from this job pops up with why they fit it; without that, their full page opens
  const onOpenPerson = (personId: string) => (onOpenPersonForJob ? onOpenPersonForJob(personId, job.id) : openFullPage(personId));
  const [sharing, setSharing] = useState(false);
  // The hiring steps (tests, link, who applied) in a pop-up from Share tests
  const [showSteps, setShowSteps] = useState(false);
  const [showJob, setShowJob] = useState(false);
  const [editing, setEditing] = useState(false);
  // Just posted, or sent here to share: the sharing opens straight away
  useEffect(() => {
    if (shareJobId && shareJobId === job.id) {
      setShowSteps(true);
      onShareOpened?.();
    }
  }, [shareJobId, job.id]);
  const [asCandidate, setAsCandidate] = useState(false);
  const rows = jobTracking(job, candidates).sort(rank);
  const funnel = jobFunnel(job, rows, candidates);
  const jobTests = jobTestsOf(job, tests);
  const shown = filter === 'all' ? rows : rows.filter((r) => r.status === filter);
  // Everyone's tier by their overall score, from the whole list so a filter doesn't move anyone
  const tiers = tiersOf(rows, (r) => r.progress.score);
  const columns = 7 + jobTests.length + (jobTests.length > 1 ? 1 : 0);
  const accountEmails = new Set(candidates.map((c) => c.email.toLowerCase()));
  const pendingEmails = (job.invitedEmails ?? []).filter((e) => !accountEmails.has(e));

  const downloadCsv = () => {
    const header = ['Tier', 'Name', 'Email', 'Got it by', 'Status', 'Not submitted', ...jobTests.map((t) => versionTitle(t)), 'Overall', 'Minutes', 'Last activity'];
    const lines = rows.map((r) => [
      TIERS[tiers.get(r)!].label,
      r.candidate.name,
      r.candidate.email,
      VIA_LABELS[r.invitation.via ?? 'invite'],
      TRACKING_LABELS[r.status],
      r.progress.unsubmitted,
      ...jobTests.map((t) => r.progress.scores[t.id] ?? ''),
      r.progress.score ?? '',
      r.progress.seconds ? Math.round(r.progress.seconds / 60) : '',
      r.progress.lastActivity?.split('T')[0] ?? '',
    ]);
    const csv = [header, ...lines].map((l) => l.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    a.download = `${job.title.replace(/[^\w]+/g, '-').toLowerCase()}-results.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <BackButton onClick={() => backOr(() => onSelect(null))}>Back</BackButton>

      <div className="space-y-2">
        {!business && <div className="text-xs font-semibold text-indigo-700">{job.companyName}</div>}
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <h1 className="text-2xl font-bold text-slate-900 tracking-tight">{job.title}</h1>
              <button
                onClick={() => setShowJob(true)}
                className="px-3 py-1 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-full inline-flex items-center gap-0.5"
              >
                See full job
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
              {onUpdateJob && (
                <button onClick={() => setEditing(true)} className="px-3 py-1 text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded-full inline-flex items-center gap-1">
                  <Pencil className="w-3 h-3" />
                  Edit job
                </button>
              )}
            </div>
            {editing && onUpdateJob && (
              <EditJobDialog
                job={job}
                onClose={() => setEditing(false)}
                onSave={(next) => {
                  onUpdateJob(next);
                  setEditing(false);
                }}
              />
            )}
            <JobAuthor job={job} className="block text-xs" />
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => setAsCandidate(true)}
              className="px-4 py-2 text-sm font-semibold text-slate-700 bg-white border border-slate-300 hover:border-indigo-400 rounded-lg"
            >
              See it as a candidate
            </button>
            <ShareButton
              onClick={() => setShowSteps(true)}
              label="Share tests"
              className="px-4 py-2 text-sm text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg shadow-xs"
            />
          </div>
        </div>
        <p className="text-xs text-slate-500 flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="flex items-center gap-1">
            <MapPin className="w-3 h-3" />
            {job.location}
          </span>
          <span>&middot; {job.workType}</span>
          <span>&middot; {job.salaryRange}</span>
          {job.closingDate && <span>&middot; closes {formatDay(job.closingDate)}</span>}
          <span>&middot; {job.applicantCount} applicants</span>
          {onUpdateJobVisibility && (
            <span className="flex items-center gap-1.5">
              &middot;
              <label htmlFor={`job-visibility-${job.id}`}>Who can see it</label>
              <select
                id={`job-visibility-${job.id}`}
                value={job.visibility ?? 'public'}
                onChange={(e) => onUpdateJobVisibility(job.id, e.target.value as 'public' | 'invite')}
                className="px-1.5 py-0.5 bg-white border border-slate-300 rounded-md text-xs font-medium text-slate-800"
              >
                <option value="public">Everyone (on the job board)</option>
                <option value="invite">Invite only</option>
              </select>
            </span>
          )}
{!FOCUS_SECTOR && (
          <span className="flex items-center gap-1.5">
            &middot;
            <label htmlFor={`job-sector-${job.id}`}>Listed under</label>
            <SectorSelect
              id={`job-sector-${job.id}`}
              value={jobSector(job, tests) ?? ''}
              onChange={(sector) => onUpdateJobSector(job.id, sector)}
              className="px-1.5 py-0.5 bg-white border border-slate-300 rounded-md text-xs font-medium text-slate-800"
            />
          </span>
          )}
        </p>
      </div>


      <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-sm font-bold text-slate-900">Tests for this job</h2>
          <div className="flex items-center gap-4">
            <button onClick={() => onSuggestTests(job.id)} className="text-xs font-semibold text-indigo-700 hover:text-indigo-900 flex items-center gap-1.5">
              <AiSpark className="w-3.5 h-3.5" />
              Suggest tests with AI
            </button>
            <button onClick={() => onEditTests(job.id)} className="text-xs font-semibold text-indigo-700 hover:text-indigo-900 flex items-center gap-1.5">
              {jobTests.length === 0 ? <Plus className="w-3.5 h-3.5" /> : <Pencil className="w-3.5 h-3.5" />}
              {jobTests.length === 0 ? 'Add tests' : 'Change tests'}
            </button>
          </div>
        </div>
        {jobTests.length === 0 ? (
          <p className="text-xs text-slate-500">
            Add the tests candidates should take for this job, then send them out. Or let Corprax suggest tests from the job description and write a new one.
          </p>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            {jobTests.map((t, i) =>
              // The company's own tests can be changed by asking Corprax; library tests are shared, so they stay as they are
              t.type === 'custom' && t.businessId === job.businessId ? (
                <span key={t.id} className="inline-flex items-stretch text-xs bg-slate-50 border border-slate-200 rounded-full text-slate-700 overflow-hidden">
                  <button onClick={() => onOpenTest(t.id)} className="pl-2.5 pr-2 py-1 hover:bg-indigo-50 hover:text-indigo-800">
                    {i + 1}. {versionTitle(t)}
                  </button>
                  <button
                    onClick={() => onTryTest(t, job.id)}
                    title="Take it exactly as candidates get it"
                    className="px-2 py-1 border-l border-slate-200 font-semibold text-indigo-700 hover:bg-indigo-50 hover:text-indigo-900"
                  >
                    Try
                  </button>
                  <button
                    onClick={() => onEditTest(job.id, t.id)}
                    title="Edit this test"
                    className="pl-2 pr-2.5 py-1 border-l border-slate-200 font-semibold text-indigo-700 hover:bg-indigo-50 hover:text-indigo-900 flex items-center gap-1"
                  >
                    <Pencil className="w-3 h-3" />
                    Edit
                  </button>
                </span>
              ) : (
                <span key={t.id} className="inline-flex items-stretch text-xs bg-slate-50 border border-slate-200 rounded-full text-slate-700 overflow-hidden">
                  <button onClick={() => onOpenTest(t.id)} className="pl-2.5 pr-2 py-1 hover:bg-indigo-50 hover:text-indigo-800">
                    {i + 1}. {versionTitle(t)}
                  </button>
                  <button
                    onClick={() => onTryTest(t, job.id)}
                    title="Take it exactly as candidates get it"
                    className="pl-2 pr-2.5 py-1 border-l border-slate-200 font-semibold text-indigo-700 hover:bg-indigo-50 hover:text-indigo-900"
                  >
                    Try
                  </button>
                </span>
              )
            )}
            <span className="text-xs text-slate-500">
              &middot; ~{totalMinutes(job, tests)} min &middot; {job.testsRequired ? 'required to apply' : 'optional'}
            </span>
          </div>
        )}
        {jobTests.length > 0 && <TeamTries job={job} jobTests={jobTests} trials={trials} onTryTest={onTryTest} />}
      </section>

      {asCandidate && (
        <JobDetailsModal
          job={job}
          match={calculateCandidateJobMatch(trialUser, job)}
          candidate={trialUser}
          allCandidates={candidates}
          tests={tests}
          business={business}
          isApplied={false}
          onStartJobTest={(test) => {
            setAsCandidate(false);
            onTryTest(test, job.id);
          }}
          onOpenTest={(testId) => {
            setAsCandidate(false);
            onOpenTest(testId);
          }}
          onClose={() => setAsCandidate(false)}
        />
      )}

      {reviewFor && (
        <ResultsReview businessId={job.businessId ?? ""} candidateId={reviewFor.id} candidateName={reviewFor.name} testIds={job.testIds} tests={tests} onClose={() => setReviewFor(null)} />
      )}
      {/* Hiring in three steps: tests on the job, the link out to candidates, then who's applied */}
      {showJob && <JobDescriptionDialog job={job} onClose={() => setShowJob(false)} />}
      {showSteps && (
        <HireStepsDialog
          job={job}
          testCount={jobTests.length}
          onAddTests={() => {
            setShowSteps(false);
            onEditTests(job.id);
          }}
          onShare={() => {
            setShowSteps(false);
            setSharing(true);
          }}
          onClose={() => setShowSteps(false)}
        />
      )}
      {sharing && <ShareDialog job={job} candidates={candidates} onEmail={onEmail} onInvite={onInvite} onClose={() => setSharing(false)} />}

      <section className="bg-white border border-slate-200 rounded-xl p-5">
        <FunnelBar funnel={funnel} />
      </section>

      <section id="job-leads" className="scroll-mt-20 space-y-3">
        <div>
          <h2 className="text-base font-bold text-slate-900">This job&rsquo;s pipeline</h2>
          <p className="text-xs text-slate-500">
            Only the people for this job: drag them between stages, or open one to rate it, add a date and notes. Everyone across your jobs is on{' '}
            <span className="font-semibold text-slate-700">Candidates</span>.
          </p>
        </div>
        <LeadsView
          key={job.id}
          rows={leadRows.filter((r) => r.job.id === job.id)}
          jobs={[job]}
          fixedJob={job}
          onUpdateLead={onUpdateLead}
          onOpenPerson={onOpenPerson}
          tests={tests}
          onInviteToTeam={onInviteToTeam}
        />
      </section>

      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">This job&rsquo;s test results</h2>
            <p className="text-[11px] text-slate-500">Everyone sent this job&rsquo;s tests, best score first, with every try.</p>
          </div>
          <div className="flex flex-wrap gap-1.5 sm:ml-4">
            {FILTERS.map((f) => {
              const count = f.id === 'all' ? rows.length : rows.filter((r) => r.status === f.id).length;
              return (
                <button
                  key={f.id}
                  onClick={() => setFilter(f.id)}
                  aria-pressed={filter === f.id}
                  className={`px-2.5 py-1 rounded-full text-xs font-medium border ${
                    filter === f.id ? 'bg-slate-900 border-slate-900 text-white' : 'bg-white border-slate-200 text-slate-600 hover:border-slate-400'
                  }`}
                >
                  {f.label} <span className="tabular-nums opacity-70">{count}</span>
                </button>
              );
            })}
          </div>
          {picked.size > 0 && (
            <div className="w-full order-last flex flex-wrap items-center gap-2 text-xs px-3 py-2 rounded-lg bg-indigo-50 border border-indigo-100" data-ref="results-bulk">
              <span className="font-semibold text-indigo-900">{picked.size} selected</span>
              <span className="text-indigo-900">· Move to</span>
              {LEAD_STAGES.filter((st) => st.id !== 'archived' && st.id !== 'invited').map((st) => (
                <button
                  key={st.id}
                  onClick={() => {
                    picked.forEach((id) => {
                      const lead = leadOf(id);
                      if (lead) onUpdateLead(lead, { stage: st.id });
                    });
                    setPicked(new Set());
                  }}
                  className="px-2 py-1 rounded-full bg-white border border-indigo-200 font-semibold text-indigo-800 hover:bg-indigo-100"
                >
                  {st.label}
                </button>
              ))}
              <button onClick={() => setPicked(new Set())} className="ml-auto font-semibold text-slate-500 hover:text-slate-900">
                Clear
              </button>
            </div>
          )}
          {rows.length > 0 && (
            <button onClick={downloadCsv} className="sm:ml-auto text-xs font-semibold text-slate-600 hover:text-indigo-700 flex items-center gap-1.5">
              <Download className="w-3.5 h-3.5" />
              Download CSV
            </button>
          )}
        </div>

        {shown.length === 0 ? (
          <p className="px-5 py-8 text-sm text-slate-500 text-center">
            {rows.length === 0 ? "Nobody has been sent this job's tests yet. Use Share tests to send them." : 'Nobody here.'}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left text-slate-500 border-b border-slate-100">
                  <th className="pl-5 pr-1 py-2.5">
                    <input
                      type="checkbox"
                      aria-label="Select all shown"
                      checked={shown.length > 0 && shown.every((r) => picked.has(r.candidate.id))}
                      onChange={(e) => setPicked(e.target.checked ? new Set(shown.map((r) => r.candidate.id)) : new Set())}
                      className="accent-indigo-600"
                    />
                  </th>
                  <th className="px-2 py-2.5 font-medium">#</th>
                  <th className="px-2 py-2.5 font-medium">Candidate</th>
                  <th className="px-2 py-2.5 font-medium">Status</th>
                  {jobTests.map((t, i) => (
                    <th key={t.id} className="px-2 py-2.5 font-medium text-right whitespace-nowrap" title={versionTitle(t)}>
                      Test {i + 1}
                    </th>
                  ))}
                  {jobTests.length > 1 && <th className="px-2 py-2.5 font-medium text-right">Overall</th>}
                  <th className="px-2 py-2.5 font-medium text-right">Time</th>
                  <th className="px-2 py-2.5 font-medium text-right whitespace-nowrap">Last activity</th>
                  <th className="px-5 py-2.5"><span className="sr-only">Results</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {shown.map((r, i) => {
                  const place = r.progress.score !== undefined ? rows.indexOf(r) + 1 : undefined;
                  const tier = tiers.get(r)!;
                  const startsTier = i === 0 || tiers.get(shown[i - 1]) !== tier;
                  const inTier = shown.filter((x) => tiers.get(x) === tier);
                  const scores = inTier.map((x) => x.progress.score).filter((s): s is number => s !== undefined);
                  return (
                    <React.Fragment key={r.candidate.id}>
                    {startsTier && (
                      <tr className={TIERS[tier].soft}>
                        <td colSpan={columns} className="px-5 py-2">
                          <span className="flex items-center gap-2">
                            <span className={`w-2 h-2 rounded-full ${TIERS[tier].tone}`} aria-hidden="true" />
                            <span className={`font-bold ${TIERS[tier].text}`}>{TIERS[tier].label}</span>
                            <span className="text-slate-500">
                              {inTier.length} {inTier.length === 1 ? 'candidate' : 'candidates'}
                              {scores.length > 0 &&
                                ` · ${Math.min(...scores) === Math.max(...scores) ? `scored ${scores[0]}` : `scores ${Math.min(...scores)}–${Math.max(...scores)}`}`}
                              {scores.length < inTier.length && ` · ${inTier.length - scores.length} not finished`}
                            </span>
                          </span>
                        </td>
                      </tr>
                    )}
                    <tr className={picked.has(r.candidate.id) ? 'bg-indigo-50/50' : 'hover:bg-slate-50/70'}>
                      <td className="pl-5 pr-1 py-3">
                        <input
                          type="checkbox"
                          aria-label={`Select ${r.candidate.name}`}
                          checked={picked.has(r.candidate.id)}
                          onChange={() =>
                            setPicked((prev) => {
                              const next = new Set(prev);
                              next.has(r.candidate.id) ? next.delete(r.candidate.id) : next.add(r.candidate.id);
                              return next;
                            })
                          }
                          className="accent-indigo-600"
                        />
                      </td>
                      <td className="px-2 py-3 font-mono text-slate-400 tabular-nums">{place ?? '–'}</td>
                      <td className="px-2 py-3">
                        <button onClick={() => onOpenPerson(r.candidate.id)} className="flex items-center gap-2.5 text-left group">
                          <Pic src={r.candidate.avatarUrl} alt="" referrerPolicy="no-referrer" className="w-8 h-8 rounded-full object-cover bg-slate-100 shrink-0" />
                          <span className="min-w-0">
                            <span className="block font-semibold text-slate-900 group-hover:text-indigo-700 whitespace-nowrap">{r.candidate.name}</span>
                            <span className="block text-slate-500 whitespace-nowrap">
                              <span title={r.invitation.emailedTo ? `Emailed to ${r.invitation.emailedTo}` : undefined}>
                                {VIA_LABELS[r.invitation.via ?? 'invite']}
                              </span>{' '}
                              &middot; {formatDay(r.invitation.invitedAt)}
                            </span>
                          </span>
                        </button>
                      </td>
                      <td className="px-2 py-3">
                        <span className={`px-2 py-0.5 rounded-full font-semibold whitespace-nowrap ${STATUS_STYLES[r.status]}`}>{TRACKING_LABELS[r.status]}</span>
                        {/* Tries begun and never submitted: closed, reloaded or exited mid-test, so they may have seen the questions */}
                        {r.progress.unsubmitted > 0 && (
                          <span
                            title="Started a test and left without submitting (closed, reloaded or exited). They saw the questions on that try."
                            className="block mt-1 text-[11px] font-semibold text-rose-700 whitespace-nowrap"
                          >
                            {r.progress.unsubmitted} not submitted
                          </span>
                        )}
                      </td>
                      {jobTests.map((t) => {
                        const s = r.progress.scores[t.id];
                        // Every finished try, oldest first, so a best score after several goes reads as such
                        const tries = r.candidate.testResults
                          .filter((x) => x.testId === t.id)
                          .sort((a, b) => (a.completedTime ?? a.completedAt).localeCompare(b.completedTime ?? b.completedAt))
                          .map((x) => x.score);
                        return (
                          <td key={t.id} className="px-2 py-3 text-right font-mono tabular-nums">
                            {s === undefined ? (
                              <span className="text-slate-300">–</span>
                            ) : (
                              <>
                                <span className="text-slate-900">{s}</span>
                                {tries.length > 1 && (
                                  <span title={`Every try, oldest first: ${tries.join(', ')}`} className="block text-[10px] font-sans text-slate-500 whitespace-nowrap">
                                    {tries.length} tries: {tries.join(', ')}
                                  </span>
                                )}
                              </>
                            )}
                          </td>
                        );
                      })}
                      {jobTests.length > 1 && (
                        <td className="px-2 py-3 text-right font-mono font-bold tabular-nums">
                          {r.progress.score === undefined ? (
                            <span className="text-slate-300 font-normal">–</span>
                          ) : (
                            <span className="text-slate-900">{r.progress.score}</span>
                          )}
                        </td>
                      )}
                      <td className="px-2 py-3 text-right font-mono text-slate-600 tabular-nums whitespace-nowrap">
                        {r.progress.seconds ? formatDuration(r.progress.seconds) : '–'}
                      </td>
                      <td className="px-2 py-3 text-right text-slate-500 whitespace-nowrap">
                        {r.progress.lastActivity
                          ? formatDay(r.progress.lastActivity)
                          : r.invitation.openedAt
                          ? `Opened ${formatDay(r.invitation.openedAt)}`
                          : '–'}
                      </td>
                      <td className="px-5 py-3 text-right">
                        {r.progress.done > 0 && (
                          <button
                            onClick={() => setReviewFor({ id: r.candidate.id, name: r.candidate.name })}
                            className="h-7 px-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-semibold whitespace-nowrap"
                            data-ref="see-results"
                          >
                            See results
                          </button>
                        )}
                      </td>
                    </tr>
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {pendingEmails.length > 0 && (filter === 'all' || filter === 'sent') && (
          <div className="px-5 py-3 border-t border-slate-100 text-xs text-slate-500">
            <span className="font-semibold text-slate-700">Emailed, no Corprax account yet ({pendingEmails.length}):</span> {pendingEmails.join(', ')}
          </div>
        )}
      </section>

      <SkillRanking job={job} candidates={candidates} tests={tests} onUpdateJobRequirements={onUpdateJobRequirements} />

      {/* Last on the page, away from everyday actions */}
      <div className="pt-6 border-t border-slate-200 flex justify-end">
        <button
          onClick={() => {
            if (!confirmDeleteJob(job, candidates)) return;
            onDeleteJob(job.id);
            onSelect(null);
          }}
          className="px-4 py-2 text-sm font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg flex items-center gap-1.5 shadow-xs"
        >
          <Trash2 className="w-4 h-4" />
          Delete job
        </button>
      </div>
    </div>
  );
};

// Tucked away under the results: the skill scores the job asks for, and Corprax's candidates ranked against them
const SkillRanking: React.FC<{
  job: JobPosting;
  candidates: User[];
  onUpdateJobRequirements: BusinessJobsProps['onUpdateJobRequirements'];
  tests: AssessmentTest[];
}> = ({ job, candidates, tests, onUpdateJobRequirements }) => {
  const [open, setOpen] = useState(false);
  const setImportance = (index: number, importance: 'required' | 'preferred') =>
    onUpdateJobRequirements(
      job.id,
      job.requirements.map((r, i) => (i === index ? { ...r, importance } : r))
    );
  return (
    <section className="bg-white border border-slate-200 rounded-xl">
      <button onClick={() => setOpen(!open)} aria-expanded={open} className="w-full px-5 py-4 flex items-center justify-between text-left">
        <span>
          <span className="block text-sm font-bold text-slate-900">Skill scores and best matches</span>
          <span className="block text-xs text-slate-500">The skills this job asks for, and who on Corprax scores best on them</span>
        </span>
        <ChevronDown className={`w-4 h-4 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className="px-5 pb-5 space-y-5 border-t border-slate-100 pt-4">
          <div className="space-y-3">
            {job.requirements.map((req, i) => (
              <div key={req.skillName} className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4 text-xs">
                <span className="sm:flex-1 font-semibold text-slate-900">{req.skillName}</span>
                <select
                  value={req.importance}
                  onChange={(e) => setImportance(i, e.target.value as 'required' | 'preferred')}
                  aria-label={`${req.skillName}: required or preferred`}
                  className="px-2 py-1 border border-slate-300 rounded-lg bg-white text-slate-800"
                >
                  <option value="required">Required</option>
                  <option value="preferred">Preferred</option>
                </select>
              </div>
            ))}
          </div>
          {/* Only the people this job reached: invited, or who took its tests (user, 2026-12-12) */}
          <JobCandidates
            key={job.id}
            job={job}
            allCandidates={candidates.filter((c) => job.invitations.some((i) => i.candidateId === c.id) || !!c.appliedJobIds?.includes(job.id))}
            testTitles={Object.fromEntries(tests.map((t) => [t.id, t.title]))} tests={tests} />
        </div>
      )}
    </section>
  );
};

const ShareButton: React.FC<{ onClick: () => void; label?: string; className?: string }> = ({ onClick, label = 'Share', className = '' }) => (
  <button
    onClick={(e) => {
      e.stopPropagation();
      onClick();
    }}
    className={`flex items-center gap-1.5 font-semibold transition-colors ${className}`}
  >
    <Share2 className="w-3.5 h-3.5" />
    <span>{label}</span>
  </button>
);

// Sharing a job's tests opens in a popup: the link, and sending it to people
const ShareDialog: React.FC<{
  job: JobPosting;
  candidates: User[];
  onEmail: BusinessJobsProps['onEmail'];
  onInvite: BusinessJobsProps['onInvite'];
  onClose: () => void;
}> = ({ job, candidates, onEmail, onInvite, onClose }) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-slate-900/60 backdrop-blur-sm" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Share tests for ${job.title}`}
        onClick={(e) => e.stopPropagation()}
        className="bg-white sm:rounded-2xl rounded-t-2xl max-w-2xl w-full max-h-[calc(100vh-2rem)] flex flex-col shadow-2xl"
      >
        <div className="px-6 pt-5 pb-4 border-b border-slate-200 flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h2 className="text-lg font-bold text-slate-900">Share tests</h2>
            <p className="text-xs text-slate-500 truncate">{job.title}</p>
          </div>
          <button onClick={onClose} aria-label="Close" className="p-1 text-slate-400 hover:text-slate-700">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto px-6 py-5">
          <SharePanel job={job} candidates={candidates} onEmail={onEmail} onInvite={onInvite} />
        </div>
      </div>
    </div>
  );
};

// The top of a company's job: what hiring takes, and the link to send. Candidates without an account sign up from the
// job's page and land straight back on it, with its tests
const HireSteps: React.FC<{ job: JobPosting; testCount: number; onAddTests: () => void; onShare: () => void }> = ({ job, testCount, onAddTests, onShare }) => {
  const link = jobLink(job);
  const steps = [
    { n: 1, title: testCount ? `${testCount} ${testCount === 1 ? 'test' : 'tests'} attached` : 'Attach tests', body: testCount ? 'Candidates take these to apply' : 'Pick what candidates take', done: testCount > 0 },
    { n: 2, title: 'Send the link', body: 'To anyone: no account needed first', done: job.invitations.length > 0 },
    { n: 3, title: 'See who applied', body: `${job.applicantCount} so far, with their scores, below`, done: job.applicantCount > 0 },
  ];
  return (
    <section aria-label="Hire for this job" className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5">
      <ol className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {steps.map((st) => (
          <li key={st.n} className={`pt-3 border-t-2 flex items-start gap-3 ${st.done ? 'border-indigo-200' : 'border-indigo-600'}`}>
            {st.done ? (
              <DoneMark className="w-6 h-6 text-indigo-600 shrink-0" />
            ) : (
              <span className="w-6 h-6 rounded-full grid place-items-center shrink-0 text-[11px] font-bold bg-indigo-600 text-white">{st.n}</span>
            )}
            <span className="min-w-0">
              <span className="block text-sm font-semibold text-slate-900">{st.title}</span>
              <span className="block text-xs text-slate-500">{st.body}</span>
            </span>
          </li>
        ))}
      </ol>
      {testCount === 0 ? (
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 pt-4 border-t border-slate-100">
          <p className="flex-1 text-sm text-slate-700">Attach at least one test before you send the link, so candidates have something to take.</p>
          <button onClick={onAddTests} className="h-11 px-6 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap">
            <Plus className="w-4 h-4" />
            Add tests
          </button>
        </div>
      ) : (
        <div className="space-y-2">
          <label htmlFor={`hire-link-${job.id}`} className="text-sm font-bold text-slate-900 inline-flex items-center gap-1.5">
            <Link2 className="w-4 h-4 text-indigo-600" />
            Send this link to candidates
          </label>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              id={`hire-link-${job.id}`}
              readOnly
              value={link}
              onFocus={(e) => e.target.select()}
              className="flex-1 min-w-0 px-4 py-2.5 bg-white border border-slate-300 rounded-full text-sm font-mono text-slate-700"
            />
            <CopyLinkButton job={job} label="Copy link" className="px-5 py-2.5 text-sm text-white bg-indigo-600 hover:bg-indigo-700 rounded-full shrink-0" />
            <button onClick={onShare} className="px-4 py-2.5 rounded-full text-sm font-semibold text-indigo-700 border border-indigo-200 bg-white hover:bg-indigo-50 shrink-0">
              Email it or pick people
            </button>
          </div>
          <p className="text-xs text-slate-500">
            It opens this job. New candidates create an account there and come straight back to the tests; people already on Corprax just sign in.
          </p>
        </div>
      )}
    </section>
  );
};

// Share tests pop-up: the three hiring steps and the link
const HireStepsDialog: React.FC<{ job: JobPosting; testCount: number; onAddTests: () => void; onShare: () => void; onClose: () => void }> = ({
  job,
  testCount,
  onAddTests,
  onShare,
  onClose,
}) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-slate-900/60 backdrop-blur-sm" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Share tests for ${job.title}`}
        onClick={(e) => e.stopPropagation()}
        className="bg-white sm:rounded-2xl rounded-t-2xl max-w-3xl w-full max-h-[calc(100vh-2rem)] overflow-y-auto shadow-2xl"
      >
        <div className="px-6 pt-5 pb-4 border-b border-slate-200 flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h2 className="text-lg font-bold text-slate-900">Share tests</h2>
            <p className="text-xs text-slate-500 truncate">{job.title}</p>
          </div>
          <button onClick={onClose} aria-label="Close" className="p-1 text-slate-400 hover:text-slate-700">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-4 sm:p-5">
          <HireSteps job={job} testCount={testCount} onAddTests={onAddTests} onShare={onShare} />
        </div>
      </div>
    </div>
  );
};

// Sending the link: copy it, email it, or pick people already on Corprax
const SharePanel: React.FC<{
  job: JobPosting;
  candidates: User[];
  onEmail: BusinessJobsProps['onEmail'];
  onInvite: BusinessJobsProps['onInvite'];
}> = ({ job, candidates, onEmail, onInvite }) => {
  const [mode, setMode] = useState<'email' | 'vetter'>('vetter');
  const [emailsText, setEmailsText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<string | null>(null);
  const [audience, setAudience] = useState<AudienceFilters>(emptyAudience);
  const [chosen, setChosen] = useState<string[]>([]);
  const [showEmail, setShowEmail] = useState(false);
  const link = jobLink(job);

  const flash = (message: string) => {
    setSent(message);
    setTimeout(() => setSent(null), 4000);
  };

  const sendEmails = () => {
    const emails = [...new Set(emailsText.split(/[\s,;]+/).map((e) => e.trim().toLowerCase()).filter(Boolean))];
    const invalid = emails.filter((e) => !EMAIL.test(e));
    if (emails.length === 0 || invalid.length > 0) {
      setError(emails.length === 0 ? 'Enter at least one email address.' : `Not an email address: ${invalid.join(', ')}`);
      return;
    }
    setError(null);
    onEmail(job.id, emails);
    const subject = `${job.companyName}: ${job.title}`;
    const body = `Hi,\n\n${job.companyName} would like you to take the tests for ${job.title} on Corprax (${job.testIds.length} ${
      job.testIds.length === 1 ? 'test' : 'tests'
    }). Your results go straight to ${job.companyName}.\n\nStart here: ${link}\n`;
    window.location.href = `mailto:?bcc=${encodeURIComponent(emails.join(','))}&subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    setEmailsText('');
    flash(`Sent to ${emails.length} ${emails.length === 1 ? 'person' : 'people'}. They're tracked on the job.`);
  };

  const invitedIds = new Set(job.invitations.map((i) => i.candidateId));
  const notInvited = candidates.filter((c) => !invitedIds.has(c.id));
  const matching = notInvited.filter((c) => matchesAudience(c, audience));
  const cities = [...new Set(notInvited.map(cityOf))].sort();
  const chosenMatching = matching.filter((c) => chosen.includes(c.id));
  const allChosen = matching.length > 0 && chosenMatching.length === matching.length;
  const sample = candidates.find((c) => c.id === chosen[0]) ?? matching[0];
  const setAudienceField = <K extends keyof AudienceFilters>(key: K, value: AudienceFilters[K]) => setAudience((prev) => ({ ...prev, [key]: value }));
  const toggleIn = <T,>(list: T[], item: T) => (list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);

  const invite = () => {
    onInvite(job.id, chosen);
    flash(`Emailed ${chosen.length} ${chosen.length === 1 ? 'candidate' : 'candidates'} at their Corprax login address. They're tracked on the job.`);
    setChosen([]);
  };

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <label htmlFor="job-link" className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
          <Link2 className="w-4 h-4 text-indigo-600" />
          Link to this job's tests
        </label>
        <div className="flex gap-2">
          <input
            id="job-link"
            readOnly
            value={link}
            onFocus={(e) => e.target.select()}
            className="flex-1 min-w-0 px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs font-mono text-slate-700"
          />
          <CopyLinkButton job={job} className="px-4 py-2 text-xs text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg shrink-0" />
        </div>
        <p className="text-xs text-slate-500">It opens the job's page. Anyone can take the tests there, and their results come back to you.</p>
      </div>

      <div className="pt-4 border-t border-slate-200 space-y-3">
        <div className="flex gap-1">
          {(
            [
              { id: 'vetter', label: 'Send to people on Corprax', icon: UserPlus },
              { id: 'email', label: 'Email it', icon: Mail },
            ] as const
          ).map((m) => (
            <button
              key={m.id}
              onClick={() => setMode(m.id)}
              aria-pressed={mode === m.id}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 ${
                mode === m.id ? 'bg-white text-slate-900 shadow-xs ring-1 ring-slate-200' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <m.icon className="w-3.5 h-3.5" />
              {m.label}
            </button>
          ))}
        </div>

        {sent && (
          <p className="text-xs text-emerald-800 flex items-center gap-1.5">
            <DoneMark className="w-3.5 h-3.5" /> {sent}
          </p>
        )}

        {mode === 'email' ? (
          <div className="space-y-2">
            <textarea
              rows={2}
              value={emailsText}
              onChange={(e) => {
                setEmailsText(e.target.value);
                setError(null);
              }}
              aria-label="Email addresses"
              placeholder="alex@uni.ac.uk, sam@uni.ac.uk"
              className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm text-slate-900 focus:outline-none focus:border-indigo-500"
            />
            {error && <p className="text-xs font-semibold text-slate-800">{error}</p>}
            <div className="flex flex-wrap items-center gap-3">
              <button onClick={sendEmails} className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-700 rounded-lg flex items-center gap-2">
                <Send className="w-3.5 h-3.5" />
                Send
              </button>
              <span className="text-[11px] text-slate-500">Opens your email app with the link filled in. Everyone is BCC'd.</span>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="space-y-2">
              <ChipRow label="Stage" options={CAREER_STAGES} selected={audience.stages} onToggle={(v) => setAudienceField('stages', toggleIn(audience.stages, v))} />
              <ChipRow label="Level" options={CANDIDATE_LEVELS} selected={audience.levels} onToggle={(v) => setAudienceField('levels', toggleIn(audience.levels, v))} />
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <select
                  value={audience.subject}
                  onChange={(e) => setAudienceField('subject', e.target.value)}
                  aria-label="Subject studied"
                  className="px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm text-slate-900 focus:outline-none focus:border-indigo-500"
                >
                  <option value="">Any subject</option>
                  {SUBJECTS.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
                <select
                  value={audience.city}
                  onChange={(e) => setAudienceField('city', e.target.value)}
                  aria-label="Location"
                  className="px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm text-slate-900 focus:outline-none focus:border-indigo-500"
                >
                  <option value="">Anywhere</option>
                  {cities.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    value={audience.query}
                    onChange={(e) => setAudienceField('query', e.target.value)}
                    placeholder="Name, university…"
                    aria-label="Search candidates"
                    className="w-full pl-8 pr-3 py-2 bg-white border border-slate-300 rounded-lg text-sm focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-lg">
              <div className="px-3 py-2 border-b border-slate-100 flex items-center gap-3 text-xs">
                <label className="flex items-center gap-2 font-semibold text-slate-900 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={allChosen}
                    disabled={matching.length === 0}
                    onChange={() =>
                      setChosen((prev) =>
                        allChosen ? prev.filter((id) => !matching.some((c) => c.id === id)) : [...new Set([...prev, ...matching.map((c) => c.id)])]
                      )
                    }
                    className="accent-indigo-600"
                  />
                  {matching.length} {matching.length === 1 ? 'candidate matches' : 'candidates match'}
                </label>
                {!audienceIsEmpty(audience) && (
                  <button onClick={() => setAudience(emptyAudience())} className="text-slate-500 hover:text-slate-900">
                    Clear filters
                  </button>
                )}
                {invitedIds.size > 0 && <span className="ml-auto text-slate-400">{invitedIds.size} already sent</span>}
              </div>
              <ul className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
                {matching.length === 0 && <li className="px-3 py-2.5 text-xs text-slate-500">No candidates match.</li>}
                {matching.map((c) => (
                  <li key={c.id}>
                    <label className="px-3 py-2 flex items-center gap-3 text-xs cursor-pointer hover:bg-slate-50">
                      <input
                        type="checkbox"
                        checked={chosen.includes(c.id)}
                        onChange={(e) => setChosen((prev) => (e.target.checked ? [...prev, c.id] : prev.filter((x) => x !== c.id)))}
                        className="accent-indigo-600"
                      />
                      <Pic src={c.avatarUrl} alt="" referrerPolicy="no-referrer" className="w-6 h-6 rounded-full object-cover bg-slate-100" />
                      <span className="min-w-0 flex-1">
                        <span className="block font-semibold text-slate-900 truncate">{c.name}</span>
                        <span className="block text-slate-500 truncate">
                          {headline(c)} &middot; {c.location}
                        </span>
                      </span>
                      <span className="hidden sm:inline px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-semibold shrink-0">{levelOf(c)}</span>
                    </label>
                  </li>
                ))}
              </ul>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                onClick={invite}
                disabled={chosen.length === 0}
                className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-700 disabled:opacity-40 rounded-lg flex items-center gap-2"
              >
                <Send className="w-3.5 h-3.5" />
                {chosen.length === 0 ? 'Send' : `Send to ${chosen.length}`}
              </button>
              <span className="text-[11px] text-slate-500">Emailed to each person's Corprax login address and added to their Home.</span>
              {sample && (
                <button onClick={() => setShowEmail(!showEmail)} className="text-[11px] font-semibold text-indigo-700 hover:text-indigo-900">
                  {showEmail ? 'Hide email' : 'Preview email'}
                </button>
              )}
            </div>
            {showEmail && sample && <EmailPreview {...inviteEmail(job, sample, link)} />}
          </div>
        )}
      </div>
    </div>
  );
};

const ChipRow = <T extends string>({ label, options, selected, onToggle }: { label: string; options: T[]; selected: T[]; onToggle: (value: T) => void }) => (
  <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={label}>
    <span className="w-12 text-[11px] font-semibold text-slate-500">{label}</span>
    {options.map((o) => (
      <button
        key={o}
        onClick={() => onToggle(o)}
        aria-pressed={selected.includes(o)}
        className={`px-2.5 py-1 rounded-full border text-xs font-medium ${
          selected.includes(o) ? 'bg-slate-900 border-slate-900 text-white' : 'bg-white border-slate-200 text-slate-600 hover:border-slate-400'
        }`}
      >
        {o}
      </button>
    ))}
  </div>
);

const EmailPreview: React.FC<{ to: string; subject: string; body: string }> = ({ to, subject, body }) => (
  <div className="bg-white border border-slate-200 rounded-lg text-xs">
    <div className="px-3 py-2 border-b border-slate-100 space-y-0.5 text-slate-500">
      <div>
        To: <span className="text-slate-900">{to}</span>
      </div>
      <div>
        Subject: <span className="font-semibold text-slate-900">{subject}</span>
      </div>
    </div>
    <p className="px-3 py-2.5 whitespace-pre-line text-slate-700 break-words">{body}</p>
  </div>
);

// The team taking the job's tests themselves: a button for each, and every try they've saved, newest first
const TeamTries: React.FC<{ job: JobPosting; jobTests: AssessmentTest[]; trials: TrialResult[]; onTryTest: (test: AssessmentTest, jobId: string) => void }> = ({
  job,
  jobTests,
  trials,
  onTryTest,
}) => {
  const ours = trials.filter((t) => jobTests.some((jt) => jt.id === t.testId)).sort((a, b) => b.completedAt.localeCompare(a.completedAt));
  return (
    <div className="pt-3 border-t border-slate-100 space-y-2">
      <p className="text-[11px] text-slate-500">Try a test to take it exactly as candidates get it. Your team's scores are saved here and never count among the job's candidates.</p>
      {ours.length > 0 && (
        <table className="w-full text-xs">
          <thead>
            <tr className="text-left text-[11px] text-slate-500">
              <th className="py-1 font-medium">Who</th>
              <th className="py-1 font-medium">Test</th>
              <th className="py-1 font-medium text-right">Score</th>
              <th className="py-1 font-medium text-right">Time</th>
              <th className="py-1 font-medium text-right">When</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {ours.map((t) => {
              const test = jobTests.find((jt) => jt.id === t.testId)!;
              return (
                <tr key={t.id}>
                  <td className="py-1.5 text-slate-800">{t.takenByName}</td>
                  <td className="py-1.5 text-slate-600">{versionTitle(test)}</td>
                  <td className="py-1.5 text-right font-mono font-semibold text-slate-900">{t.score}/100</td>
                  <td className="py-1.5 text-right text-slate-500">{formatDuration(t.durationSeconds)}</td>
                  <td className="py-1.5 text-right text-slate-500">{formatDay(t.completedAt)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </div>
  );
};

// Every job open on Corprax, from every company: searchable, with the company's own marked. Its own open as usual;
// another company's opens as candidates see it
const AllListings: React.FC<{
  jobs: JobPosting[];
  business: Business;
  businesses: Business[];
  tests: AssessmentTest[];
  candidates: User[];
  trialUser: User;
  onOpenOwn: (jobId: string) => void;
  onOpenTest: (testId: string) => void;
}> = ({ jobs, business, businesses, tests, candidates, trialUser, onOpenOwn, onOpenTest }) => {
  const [search, setSearch] = useState('');
  const [viewing, setViewing] = useState<JobPosting | null>(null);
  const [workType, setWorkType] = useState<'' | JobPosting['workType']>('');
  const q = search.trim().toLowerCase();
  const shown = jobs
    .filter((j) => !workType || j.workType === workType)
    .filter((j) => !q || `${j.title} ${j.companyName} ${j.location} ${j.department}`.toLowerCase().includes(q))
    .sort((a, b) => b.postedDate.localeCompare(a.postedDate));
  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight">All listings</h1>
        <p className="text-sm text-slate-500 max-w-xl">Every job open on Corprax, from every company, newest first. Yours are marked.</p>
      </div>
      <div className="flex flex-col sm:flex-row gap-2">
        <label className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by role, company or place"
            aria-label="Search listings"
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-indigo-500"
          />
        </label>
        <select
          value={workType}
          onChange={(e) => setWorkType(e.target.value as typeof workType)}
          aria-label="Work type"
          className="px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
        >
          <option value="">Remote, hybrid or on-site</option>
          <option value="Remote">Remote</option>
          <option value="Hybrid">Hybrid</option>
          <option value="On-site">On-site</option>
        </select>
      </div>
      {shown.length === 0 ? (
        <p className="text-sm text-slate-500 bg-white border border-dashed border-slate-300 rounded-xl p-8 text-center">No listing matches.</p>
      ) : (
        <ul className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {shown.map((job) => {
            const own = job.businessId === business.id;
            return (
              <li key={job.id}>
                <button
                  onClick={() => (own ? onOpenOwn(job.id) : setViewing(job))}
                  className={`w-full h-full text-left bg-white border rounded-xl p-5 flex gap-4 transition-colors hover:border-indigo-300 ${own ? 'border-indigo-200' : 'border-slate-200'}`}
                >
                  <Pic src={job.companyLogo} alt="" className="w-11 h-11 rounded-lg object-cover bg-slate-100 shrink-0" />
                  <span className="min-w-0 flex-1 space-y-1">
                    <span className="flex items-center gap-2 text-[11px] font-semibold text-slate-500">
                      <span className="truncate">{job.companyName}</span>
                      <JobAuthor job={job} />
                      {own && <span className="shrink-0 px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700">Yours</span>}
                    </span>
                    <span className="block text-base font-bold text-slate-900 truncate">{job.title}</span>
                    <span className="flex items-center gap-1 text-xs text-slate-500">
                      <MapPin className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">
                        {job.location} · {job.workType}
                        {job.salaryRange ? ` · ${job.salaryRange}` : ''}
                      </span>
                    </span>
                    <span className="block text-[11px] text-slate-400">
                      {job.testIds.length === 0
                        ? 'No tests'
                        : `${job.testIds.length} ${job.testIds.length === 1 ? 'test' : 'tests'} · ~${totalMinutes(job, tests)} min`}
                      {job.closingDate ? ` · closes ${new Date(job.closingDate).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}` : ''}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {viewing && (
        <JobDetailsModal
          job={viewing}
          match={calculateCandidateJobMatch(trialUser, viewing)}
          candidate={trialUser}
          allCandidates={candidates}
          tests={tests}
          business={businesses.find((b) => b.id === viewing.businessId)}
          isApplied={false}
          onStartJobTest={(test) => {
            setViewing(null);
            onOpenTest(test.id);
          }}
          onOpenTest={(testId) => {
            setViewing(null);
            onOpenTest(testId);
          }}
          onClose={() => setViewing(null)}
        />
      )}
    </div>
  );
};

// See full job: the whole job description in a pop-up
const JobDescriptionDialog: React.FC<{ job: JobPosting; onClose: () => void }> = ({ job, onClose }) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-slate-900/60 backdrop-blur-sm" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Full job description for ${job.title}`}
        onClick={(e) => e.stopPropagation()}
        className="bg-white sm:rounded-2xl rounded-t-2xl max-w-2xl w-full max-h-[calc(100vh-2rem)] overflow-y-auto shadow-2xl"
      >
        <div className="px-6 pt-5 pb-4 border-b border-slate-200 flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h2 className="text-lg font-bold text-slate-900">{job.title}</h2>
            <p className="text-xs text-slate-500 truncate">{job.companyName}</p>
          </div>
          <button onClick={onClose} aria-label="Close" className="p-1 text-slate-400 hover:text-slate-700">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-6 space-y-5">
          <div className="space-y-2">
            <h4 className="text-sm font-bold text-slate-900">Full job description</h4>
            <JobDescription text={job.description} />
          </div>
          <BulletList title="What you'll do" items={job.responsibilities} />
          <BulletList title="What you'll need" items={job.qualifications} />
          <BulletList title="Nice to have" items={job.niceToHave} />
          <BulletList title="Benefits" items={job.benefits} />
        </div>
      </div>
    </div>
  );
};
