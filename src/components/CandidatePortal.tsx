import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useSessionState } from '../lib/sessionState';
import type { ProfilePart } from './AccountSettings';
import { backOr } from '../lib/back';
import { Pic } from './Pic';
import { MovedUpBanner } from './ApplicationProgress';
import { candidateStageLabel } from '../lib/applicationStage';
import { AppNotification, User, AssessmentTest, JobPosting, CandidateJobMatch, Business, JobProfile } from '../types';
import { activeProfileOf, asProfile, profilesOf } from '../lib/jobProfiles';
import { TestField } from '../lib/testRoles';
import { SectorId, jobInSector, sectorLabel } from '../lib/sectors';
import { rankJobsForCandidate, calculateCandidateJobMatch } from '../lib/matchingAlgorithm';
import { MapPin, Search, SlidersHorizontal, X } from 'lucide-react';
import { DoneMark } from './icons';
import { JobApplicationModal } from './JobApplicationModal';
import { JobDetails, JobDetailsModal, JobHeader, JobPage, JobTests, fitKnown, getJobTests, postedAgo } from './JobDetails';
import { jobTeaser } from './JobDescription';
import { JobProfileEditor } from './JobProfileEditor';
import { Studies, StudiesEditor } from './StudiesEditor';
import { ExperienceDetails, ExperienceEditor } from './ExperienceEditor';
import { EducationDetails, EducationEditor } from './EducationEditor';
import { ProfileImportDialog } from './ProfileImportDialog';
import { MyProfile } from './MyProfile';
import { TestsBrowser } from './TestsBrowser';
import { totalMinutes } from '../lib/jobTests';
import { useProfileProgress } from '../lib/profileProgress';
import { JobFilters } from './JobFilters';
import { YourJobs } from './YourJobs';
import { CITIES } from '../lib/geo';
import { JobFilterState, MAX_RADIUS, countActiveFilters, defaultJobFilters, jobMatchesFilters } from '../lib/jobFilters';

export type CandidateSection = 'profile' | 'jobs' | 'tests';

interface CandidatePortalProps {
  section: CandidateSection;
  onNavigate: (section: CandidateSection) => void;
  candidate: User;
  allCandidates: User[];
  onOpenTest: (testId: string) => void;
  tests: AssessmentTest[];
  jobs: JobPosting[];
  businesses: Business[];
  onStartTest: (test: AssessmentTest) => void;
  // One of a job's tests, taken from the job: passing them all can send the application
  onStartJobTest?: (test: AssessmentTest, forJobId: string) => void;
  onApplyJob: (jobId: string, profileId: string) => void;
  onUpdateProfiles: (profiles: JobProfile[], activeProfileId: string) => void;
  onUpdateStudies: (studies: Studies) => void;
  // Changes their name on their account; unset for visitors
  onRename?: (name: string) => void;
  onPhoto?: (photo: string | null) => void;
  // Opens their profile as other people see it
  onPreviewProfile?: () => void;
  onUpdateExperience: (details: ExperienceDetails) => void;
  onUpdateEducation: (details: EducationDetails) => void;
  // Everything read from their CV, once they've checked it
  onImportProfile: (change: Partial<User>) => void;
  // Takes a test the candidate took off their record
  // Hides a test from their public profile (companies still see it), or shows it again
  onToggleHidden: (testId: string) => void;
  // The roles the Tests page is narrowed to (a role, an industry, or a field picked on Home), or null for every test
  testField: TestField | null;
  onTestFieldChange: (field: TestField | null) => void;
  // The sector picked at the top of the page: the job board and the Tests page list only what's in it
  sector: SectorId;
  // Checked before an application opens; false when the visitor has to sign in first (and has been asked to)
  canApply?: () => boolean;
  // Someone not signed in, opening a job from a company's link: the job page asks them to join first
  visitor?: { onJoin: () => void; onSignIn: () => void };
  // The tests page as companies see it (signed out on corprax.app)
  testsForBusiness?: boolean;
  // Signed out: why a test needs an account, or null when it can be started now
  needsAccount?: (test: AssessmentTest) => string | null;
  // Set when the candidate is on a job's own page (/jobs/<slug>/)
  jobPageId?: string | null;
  onOpenJob: (jobId: string) => void;
  // The latest stage a company moved their application to, by job
  stages?: Record<string, AppNotification>;
  // The one pencil on their profile: opens Settings on its Profile tab
  onOpenSettings?: () => void;
  // A part of the CV picked in Settings, opened here in its editor, then cleared
  editPart?: ProfilePart | null;
  onEditPartOpened?: () => void;
}

// A job simulation: a whole day of the job, which goes last in a checklist

export const CandidatePortal: React.FC<CandidatePortalProps> = ({
  section,
  onNavigate,
  candidate,
  allCandidates,
  onOpenTest,
  tests,
  jobs,
  businesses,
  onStartTest,
  onStartJobTest,
  onApplyJob,
  onUpdateProfiles,
  onUpdateStudies,
  onRename,
  onPhoto,
  onPreviewProfile,
  onUpdateExperience,
  onUpdateEducation,
  onImportProfile,
  onToggleHidden,
  jobPageId,
  onOpenJob,
  stages,
  testField,
  onTestFieldChange,
  sector,
  canApply,
  visitor,
  testsForBusiness,
  needsAccount,
  onOpenSettings,
  editPart,
  onEditPartOpened,
}) => {
  // Tests page filters
  // The level picked on each test card, by the test's main version
  const [openJobId, setOpenJobId] = useState<string | null>(null);
  const [appliedNotification, setAppliedNotification] = useState<string | null>(null);
  const [selectedJobForApplication, setSelectedJobForApplication] = useState<JobPosting | null>(null);
  // Radius searches start from where the candidate lives, when we can place it
  const homeCity = CITIES[candidate.location] ? candidate.location : 'San Francisco, CA';
  const [jobFilters, setJobFilters] = useState<JobFilterState>(() => defaultJobFilters(homeCity));
  const [showMobileFilters, setShowMobileFilters] = useState(false);
  const [jobSort, setJobSort] = useState<'newest' | 'fit'>('newest');
  // The job profile being edited or created
  const [editingProfile, setEditingProfile] = useState<{ profile: JobProfile; isNew: boolean } | null>(null);
  const [editingStudies, setEditingStudies] = useState(false);
  const [editingExperience, setEditingExperience] = useState(false);
  const [editingEducation, setEditingEducation] = useState(false);
  const [importingCv, setImportingCv] = useState(false);
  useEffect(() => {
    if (!editPart) return;
    if (editPart === 'experience') setEditingExperience(true);
    if (editPart === 'education') setEditingEducation(true);
    if (editPart === 'studies') setEditingStudies(true);
    if (editPart === 'cv') setImportingCv(true);
    onEditPartOpened?.();
  }, [editPart]);

  // The profile page shows one job profile at a time: its headline, about and the skills it features
  const profiles = profilesOf(candidate);
  const activeProfile = activeProfileOf(candidate);
  const shown = asProfile(candidate, activeProfile);

  // The role they're working towards (as on their profile). The Tests page opens on every role (All roles)
  const progress = useProfileProgress({ candidate, shown, activeProfile, tests, jobs, sector });

  const activeJobs = jobs.filter((j) => j.status === 'active' && (sector === 'all' || jobInSector(sector, tests)(j)));

  // Compute live vector matches
  const rankedJobs: CandidateJobMatch[] = rankJobsForCandidate(candidate, activeJobs);

  // Job board: every active job through the sidebar filters, sorted by newest or best fit
  const activeFilterCount = countActiveFilters(jobFilters, defaultJobFilters(homeCity));
  // What's set inside the Filters popup, apart from the search and the place, which sit on the board itself
  const popupFilterCount = countActiveFilters({ ...jobFilters, keyword: '', location: homeCity, radius: MAX_RADIUS }, defaultJobFilters(homeCity));
  const boardJobs = rankedJobs
    .filter((match) => {
      const job = activeJobs.find((j) => j.id === match.jobId)!;
      return jobMatchesFilters(job, match, jobFilters, candidate.appliedJobIds ?? []);
    })
    .sort((a, b) => {
      if (jobSort === 'fit') return b.overallFitPercentage - a.overallFitPercentage;
      const jobA = activeJobs.find((j) => j.id === a.jobId)!;
      const jobB = activeJobs.find((j) => j.id === b.jobId)!;
      return jobB.postedDate.localeCompare(jobA.postedDate);
    });

  const openJob = openJobId ? jobs.find((j) => j.id === openJobId) : undefined;
  const closeJob = useCallback(() => setOpenJobId(null), []);
  // The job open beside the list on wide screens: the one picked (kept after a refresh), or the first
  const [paneJobId, setPaneJobId] = useSessionState<string>('jobsPane', '');
  const paneRef = useRef<HTMLDivElement>(null);
  const pickJob = (id: string) => {
    if (window.matchMedia('(min-width: 1024px)').matches) {
      setPaneJobId(id);
      paneRef.current?.scrollTo({ top: 0 });
    } else setOpenJobId(id);
  };
  const paneJobMatchId = boardJobs.some((m) => m.jobId === paneJobId) ? paneJobId : boardJobs[0]?.jobId;
  const paneJob = paneJobMatchId ? jobs.find((j) => j.id === paneJobMatchId) : undefined;
  const jobPage = jobPageId ? jobs.find((j) => j.id === jobPageId) : undefined;
  // On a job page the sections give way to the job
  const view = jobPage ? 'job' : section;

  const openApplication = (job: JobPosting) => {
    if (canApply && !canApply()) return;
    setSelectedJobForApplication(job);
  };

  // The pop-up and the job page do the same things; the pop-up closes itself first
  const jobDetailsProps = (job: JobPosting, beforeLeaving: () => void = () => {}) => ({
    job,
    match: calculateCandidateJobMatch(candidate, job),
    candidate,
    allCandidates,
    tests,
    business: businesses.find((b) => b.id === job.businessId),
    isApplied: !!candidate.appliedJobIds?.includes(job.id),
    moved: stages?.[job.id],
    onApply: () => {
      beforeLeaving();
      openApplication(job);
    },
    onStartJobTest: (test: AssessmentTest) => {
      beforeLeaving();
      if (onStartJobTest) onStartJobTest(test, job.id);
      else onStartTest(test);
    },
    onOpenTest: (testId: string) => {
      beforeLeaving();
      onOpenTest(testId);
    },
  });

  const appliedJobs = jobs.filter((j) => candidate.appliedJobIds?.includes(j.id));

  const handleApply = (jobId: string, jobTitle: string, profileId: string) => {
    onApplyJob(jobId, profileId);
    const profileName = profiles.find((p) => p.id === profileId)?.name;
    setAppliedNotification(`Application sent for "${jobTitle}" with your ${profileName ?? 'test scores'} profile.`);
    setTimeout(() => setAppliedNotification(null), 3500);
  };


  return (
    // The profile reads like a LinkedIn profile: an ~804px column beside suggested tests and jobs; the boards use the full width
    <div className={`${view === 'profile' ? 'max-w-[1196px]' : 'max-w-7xl'} mx-auto px-6 py-8 space-y-8`}>
      {/* Toast Notification */}
      {appliedNotification && (
        <div className="fixed bottom-6 right-6 z-50 p-4 bg-slate-900 border border-slate-800 text-white rounded-xl shadow-2xl flex items-center gap-3 animate-in fade-in slide-in-from-bottom-3 duration-200">
          <DoneMark className="w-5 h-5 text-indigo-400 shrink-0" />
          <div className="text-xs font-medium">{appliedNotification}</div>
        </div>
      )}

      {view === 'profile' && (
        <MyProfile
          candidate={candidate}
          shown={shown}
          profiles={profiles}
          activeProfile={activeProfile}
          allCandidates={allCandidates}
          tests={tests}
          jobs={jobs}
          businesses={businesses}
          rankedJobs={rankedJobs}
          appliedJobs={appliedJobs}
          sector={sector}
          onSwitchProfile={(id) => onUpdateProfiles(profiles, id)}
          onNewProfile={() => setEditingProfile({ profile: { id: `profile-${Date.now()}`, name: '', title: '', bio: '', skillIds: [] }, isNew: true })}
          onEditProfile={onOpenSettings ?? (() => setEditingProfile({ profile: activeProfile, isNew: false }))}
          onEditStudies={() => setEditingStudies(true)}
          onEditExperience={() => setEditingExperience(true)}
          onEditEducation={() => setEditingEducation(true)}
          onImportCv={() => setImportingCv(true)}
          onFindTests={() => onNavigate('tests')}
          onFindJobs={() => onNavigate('jobs')}
          onOpenTest={onOpenTest}
          onPreviewJob={setOpenJobId}
          onOpenJob={onOpenJob}
          onToggleHidden={onToggleHidden}
          onRename={onRename}
          onPhoto={onPhoto}
          onPreview={onPreviewProfile}
        />
      )}

      {/* SECTION 2: JOB BOARD */}
      {view === 'jobs' && (
        <div className="space-y-6 min-w-0">
          <div className="flex items-start justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-slate-900 tracking-tight">Job Board</h1>
            <p className="text-xs text-slate-500">
              {boardJobs.length === activeJobs.length
                ? `${activeJobs.length} open ${sector === 'all' ? '' : `${sectorLabel(sector)} `}jobs.`
                : `${boardJobs.length} of ${activeJobs.length} open ${sector === 'all' ? '' : `${sectorLabel(sector)} `}jobs match your search.`}{' '}
              Your fit score is based on your test scores.
            </p>
          </div>
          {/* The jobs a company sent them, in a pop-up (user, 2026-12-12) */}
          {!visitor && (
            <YourJobs
              candidate={candidate}
              jobs={jobs}
              tests={tests}
              stages={stages}
              onOpenJob={onOpenJob}
              onStart={(test, jobId) => (onStartJobTest ? onStartJobTest(test, jobId) : onStartTest(test))}
            />
          )}
          </div>

          {!visitor && <MovedUpBanner jobs={jobs} stages={stages} onOpenJob={onOpenJob} />}

          {/* Search, where, the rest of the filters behind a button, and the order */}
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="flex-1 flex flex-col sm:flex-row bg-white border border-slate-300 rounded-xl shadow-2xs focus-within:border-indigo-500 focus-within:ring-2 focus-within:ring-indigo-100 min-w-0">
              <label className="flex-1 flex items-center gap-2 px-3 min-w-0">
                <Search className="w-4 h-4 text-slate-400 shrink-0" />
                <input
                  type="search"
                  value={jobFilters.keyword}
                  onChange={(e) => setJobFilters((f) => ({ ...f, keyword: e.target.value }))}
                  placeholder="Job title, company or skill"
                  aria-label="Search jobs"
                  className="w-full py-2.5 text-sm text-slate-900 placeholder-slate-400 bg-transparent focus:outline-none"
                />
              </label>
              <label className="flex items-center gap-2 px-3 border-t sm:border-t-0 sm:border-l border-slate-200 sm:w-60">
                <MapPin className="w-4 h-4 text-slate-400 shrink-0" />
                <select
                  value={jobFilters.radius >= MAX_RADIUS ? '' : jobFilters.location}
                  onChange={(e) => {
                    const city = e.target.value;
                    // A place on its own means near it: 50 miles to start, changed under Filters
                    setJobFilters((f) => (city ? { ...f, location: city, radius: f.radius >= MAX_RADIUS ? 50 : f.radius } : { ...f, radius: MAX_RADIUS }));
                  }}
                  aria-label="Location"
                  className="select-bare w-full py-2.5 text-sm text-slate-900 bg-transparent focus:outline-none cursor-pointer"
                >
                  <option value="">Anywhere</option>
                  {Object.keys(CITIES)
                    .sort()
                    .map((city) => (
                      <option key={city} value={city}>
                        {city}
                      </option>
                    ))}
                </select>
              </label>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setShowMobileFilters(true)}
                aria-haspopup="dialog"
                className={`px-4 py-2.5 text-sm font-semibold rounded-xl border flex items-center gap-1.5 shadow-2xs ${
                  popupFilterCount > 0 ? 'bg-indigo-50 border-indigo-300 text-indigo-700' : 'bg-white border-slate-300 text-slate-700 hover:border-indigo-400'
                }`}
              >
                <SlidersHorizontal className="w-4 h-4" />
                Filters
                {popupFilterCount > 0 && <span className="ml-0.5 px-1.5 rounded-full bg-indigo-600 text-white text-[11px] tabular-nums">{popupFilterCount}</span>}
              </button>
              <select
                value={jobSort}
                onChange={(e) => setJobSort(e.target.value as typeof jobSort)}
                aria-label="Sort jobs"
                className="px-3 py-2.5 bg-white border border-slate-300 rounded-xl text-sm text-slate-700 font-medium shadow-2xs"
              >
                <option value="newest">Newest first</option>
                <option value="fit">Best fit first</option>
              </select>
            </div>
          </div>

          {showMobileFilters && (
            <div
              className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-slate-900/50"
              onClick={(e) => e.target === e.currentTarget && setShowMobileFilters(false)}
              onKeyDown={(e) => e.key === 'Escape' && setShowMobileFilters(false)}
            >
              <div role="dialog" aria-modal="true" aria-label="Filters" className="bg-white w-full sm:max-w-lg rounded-t-2xl sm:rounded-2xl shadow-2xl flex flex-col max-h-[90dvh]">
                <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                  <h2 className="text-base font-bold text-slate-900">Filters</h2>
                  <button onClick={() => setShowMobileFilters(false)} aria-label="Close" autoFocus className="p-1 text-slate-400 hover:text-slate-700">
                    <X className="w-5 h-5" />
                  </button>
                </div>
                <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4">
                  <JobFilters jobs={activeJobs} filters={jobFilters} onChange={setJobFilters} />
                </div>
                <div className="px-5 py-3 border-t border-slate-200 flex items-center gap-3">
                  <button
                    onClick={() => setJobFilters((f) => ({ ...defaultJobFilters(homeCity), keyword: f.keyword, location: f.location, radius: f.radius >= MAX_RADIUS ? MAX_RADIUS : f.radius }))}
                    disabled={popupFilterCount === 0}
                    className="text-sm font-semibold text-slate-600 hover:text-slate-900 disabled:opacity-40"
                  >
                    Clear filters
                  </button>
                  <button onClick={() => setShowMobileFilters(false)} className="ml-auto px-4 py-2 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg">
                    Show {boardJobs.length} {boardJobs.length === 1 ? 'job' : 'jobs'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {activeJobs.length === 0 && sector !== 'all' && (
            <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-xs text-slate-500 shadow-xs">
              No open jobs in {sectorLabel(sector)} yet.
            </div>
          )}

          {boardJobs.length === 0 && activeJobs.length > 0 && (
            <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-xs text-slate-500 shadow-xs space-y-2">
              <p>No jobs match your filters.</p>
              <button onClick={() => setJobFilters(defaultJobFilters(homeCity))} className="font-semibold text-indigo-700 hover:underline">
                Clear all filters
              </button>
            </div>
          )}

          {/* Seek-style (user, 2026-12-19): the list on the left, the picked job open beside it on wide screens; on
              smaller screens a card opens the job in a pop-up */}
          {boardJobs.length > 0 && (
            <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)] gap-5 items-start">
              <ul className="space-y-3">
                {boardJobs.map((match) => {
                  const job = jobs.find((j) => j.id === match.jobId)!;
                  const isApplied = candidate.appliedJobIds?.includes(match.jobId);
                  const on = paneJob?.id === job.id;
                  const highlights = (job.benefits?.length ? job.benefits : job.responsibilities ?? []).slice(0, 3);
                  return (
                    <li key={match.jobId}>
                      <article
                        role="link"
                        tabIndex={0}
                        aria-current={on ? 'true' : undefined}
                        onClick={() => pickJob(job.id)}
                        onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), pickJob(job.id))}
                        className={`group relative p-5 rounded-2xl bg-white border cursor-pointer transition focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                          on ? 'border-slate-200 lg:border-2 lg:p-[19px] lg:border-indigo-600' : 'border-slate-200 hover:border-slate-400'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-4">
                          <div className="min-w-0">
                            <h3 className="text-lg font-bold text-slate-900 leading-snug group-hover:underline">{match.jobTitle}</h3>
                            <div className="mt-0.5 text-sm text-slate-700">{match.companyName}</div>
                          </div>
                          <Pic src={job.companyLogo} alt="" referrerPolicy="no-referrer" className="w-12 h-12 rounded-lg object-contain bg-white border border-slate-200 shrink-0" />
                        </div>
                        <div className="mt-3 space-y-1 text-sm text-slate-700">
                          <div>
                            {job.location}
                            <span className="text-slate-400"> · </span>
                            {job.workType}
                            {job.employmentType && (
                              <>
                                <span className="text-slate-400"> · </span>
                                {job.employmentType}
                              </>
                            )}
                          </div>
                          {job.salaryRange && <div className="font-medium text-slate-900">{job.salaryRange}</div>}
                          <div className="text-slate-500">{job.department}</div>
                        </div>
                        {highlights.length > 0 && (
                          <ul className="mt-3 list-disc pl-5 space-y-0.5 text-sm text-slate-700 marker:text-slate-400">
                            {highlights.map((h) => (
                              <li key={h}>{h}</li>
                            ))}
                          </ul>
                        )}
                        <p className="mt-3 text-sm text-slate-600 line-clamp-2">{jobTeaser(job.description)}</p>
                        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="text-slate-500">
                            {postedAgo(job.postedDate)}
                            {job.testIds.length > 0 && (
                              <>
                                <span className="text-slate-300"> · </span>
                                {fitKnown(job, candidate)
                                  ? `${match.overallFitPercentage}% fit`
                                  : `${job.testIds.length} ${job.testIds.length === 1 ? 'test' : 'tests'}, about ${totalMinutes(job, tests)} min`}
                              </>
                            )}
                          </span>
                          {isApplied && (
                            <span className="inline-flex items-center gap-1 font-semibold text-slate-700">
                              <DoneMark className="w-3.5 h-3.5 text-indigo-600" />
                              {stages?.[job.id]?.stage && stages[job.id].stage !== 'invited' ? candidateStageLabel(stages[job.id].stage!) : 'Applied'}
                            </span>
                          )}
                        </div>
                      </article>
                    </li>
                  );
                })}
              </ul>

              {/* The picked job, beside the list */}
              {paneJob && (
                <div ref={paneRef} className="hidden lg:block sticky top-20 max-h-[calc(100vh-6rem)] overflow-y-auto rounded-2xl border border-slate-200 bg-white">
                  <div className="p-6 border-b border-slate-200">
                    <JobHeader
                      job={paneJob}
                      match={calculateCandidateJobMatch(candidate, paneJob)}
                      titleAs="h2"
                      isApplied={!!candidate.appliedJobIds?.includes(paneJob.id)}
                      moved={stages?.[paneJob.id]}
                      onApply={() => openApplication(paneJob)}
                      showFit={fitKnown(paneJob, candidate)}
                    >
                      <button onClick={() => onOpenJob(paneJob.id)} className="text-xs font-semibold text-indigo-700 hover:underline">
                        Open job page &rarr;
                      </button>
                    </JobHeader>
                  </div>
                  <JobDetails
                    {...jobDetailsProps(paneJob)}
                    stacked
                    footer={
                      paneJob.testIds.length > 0 && (
                        <JobTests items={getJobTests(paneJob, candidate, tests)} onStart={visitor ? undefined : (test) => (onStartJobTest ? onStartJobTest(test, paneJob.id) : onStartTest(test))} />
                      )
                    }
                  />
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Corprax's tests: pick a role, then its tests in order */}
      {view === 'tests' && (
        <TestsBrowser
          candidate={candidate}
          allCandidates={allCandidates}
          tests={tests}
          jobs={jobs}
          sector={sector}
          testField={testField}
          onTestFieldChange={onTestFieldChange}
          onOpenTest={onOpenTest}
          onStartTest={onStartTest}
          forBusiness={testsForBusiness}
          needsAccount={needsAccount}
        />
      )}

      {jobPage && <JobPage {...jobDetailsProps(jobPage)} visitor={visitor} onBack={() => backOr(() => onNavigate('jobs'))} />}

      {/* Full job listing pop-up */}
      {openJob && (
        <JobDetailsModal
          {...jobDetailsProps(openJob, closeJob)}
          onClose={closeJob}
          onOpenPage={() => {
            closeJob();
            onOpenJob(openJob.id);
          }}
        />
      )}

      {editingExperience && (
        <ExperienceEditor
          candidate={candidate}
          onSave={(details) => {
            onUpdateExperience(details);
            setEditingExperience(false);
          }}
          onClose={() => setEditingExperience(false)}
        />
      )}

      {editingEducation && (
        <EducationEditor
          candidate={candidate}
          onSave={(details) => {
            onUpdateEducation(details);
            setEditingEducation(false);
          }}
          onClose={() => setEditingEducation(false)}
        />
      )}

      {importingCv && (
        <ProfileImportDialog
          candidate={candidate}
          onSave={(change) => {
            onImportProfile(change);
            setImportingCv(false);
          }}
          onClose={() => setImportingCv(false)}
        />
      )}

      {editingStudies && (
        <StudiesEditor
          candidate={candidate}
          onSave={(studies) => {
            onUpdateStudies(studies);
            setEditingStudies(false);
          }}
          onClose={() => setEditingStudies(false)}
        />
      )}

      {editingProfile && (
        <JobProfileEditor
          profile={editingProfile.profile}
          isNew={editingProfile.isNew}
          skills={candidate.verifiedSkills}
          onDelete={
            profiles.length > 1
              ? () => {
                  const rest = profiles.filter((p) => p.id !== editingProfile.profile.id);
                  onUpdateProfiles(rest, rest[0].id);
                  setEditingProfile(null);
                }
              : undefined
          }
          onSave={(saved) => {
            const next = editingProfile.isNew
              ? [...profiles, saved]
              : profiles.map((p) => (p.id === saved.id ? saved : p));
            onUpdateProfiles(next, saved.id);
            setEditingProfile(null);
          }}
          onClose={() => setEditingProfile(null)}
        />
      )}

      {/* Job application, including the job's tests */}
      {selectedJobForApplication && (
        <JobApplicationModal
          isOpen={!!selectedJobForApplication}
          onClose={() => setSelectedJobForApplication(null)}
          candidate={candidate}
          job={selectedJobForApplication}
          tests={tests}
          overallFitPercentage={
            fitKnown(selectedJobForApplication, candidate) ? rankedJobs.find((m) => m.jobId === selectedJobForApplication.id)?.overallFitPercentage : undefined
          }
          profiles={profiles}
          onConfirmApply={(jobId, profileId) => {
            handleApply(jobId, selectedJobForApplication.title, profileId);
          }}
          onStartJobTest={(test, forJobId) => {
            if (onStartJobTest) {
              onStartJobTest(test, forJobId);
            } else {
              onStartTest(test);
            }
          }}
        />
      )}
    </div>
  );
};

