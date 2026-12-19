import React, { useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  Briefcase,
  Building2,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  GraduationCap,
  Link2,
  Mail,
  MapPin,
  Monitor,
  Play,
  Search,
  Send,
  Trophy,
  UserRound,
  Wallet,
} from 'lucide-react';
import { Pic } from './Pic';
import { NewJobs } from './NewJobs';
import { Assignment, AssessmentTest, Business, JobPosting, TeamMember, User, isJobSim, isPublic } from '../types';
import { activeProfileOf } from '../lib/jobProfiles';
import { SectorId } from '../lib/sectors';
import { useProfileProgress } from '../lib/profileProgress';
import { JobTestProgress, attemptsAt, invitesFor, jobTestProgress, jobTestsOf, totalMinutes } from '../lib/jobTests';
import { jobIdFromPath } from '../lib/jobSeo';
import { isOverdue } from '../lib/work';

/**
 * A candidate's home (user, 2026-12-19): one dashboard for their job search, in place of the three-column feed. Figures
 * up top, job invitations and their company workspaces first, then their next test, applications and the rest of
 * Corprax. Every card leads somewhere.
 */

export type DashboardTab = 'tests' | 'jobs' | 'profile' | 'work' | 'ranked' | 'learn';

const greeting = () => {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
};

// A pasted job link, or just the job's id
const jobIdFromLink = (text: string) => {
  const trimmed = text.trim();
  try {
    return jobIdFromPath(new URL(trimmed).pathname) ?? trimmed;
  } catch {
    return jobIdFromPath(trimmed) ?? trimmed;
  }
};

const Card: React.FC<{ title?: string; action?: React.ReactNode; className?: string; children: React.ReactNode; id?: string }> = ({ title, action, className = '', children, id }) => (
  <section id={id} className={`rounded-2xl border border-slate-200 bg-white ${className}`}>
    {title && (
      <div className="px-5 pt-4 pb-3 flex items-center justify-between gap-3">
        <h2 className="text-sm font-bold text-slate-900">{title}</h2>
        {action}
      </div>
    )}
    {children}
  </section>
);

const LinkButton: React.FC<{ onClick: () => void; children: React.ReactNode }> = ({ onClick, children }) => (
  <button onClick={onClick} className="text-xs font-semibold text-indigo-700 hover:text-indigo-900 inline-flex items-center gap-1 whitespace-nowrap">
    {children}
    <ArrowRight className="w-3.5 h-3.5" />
  </button>
);

// One job a company invited them to: the job, the tests it asks for, and Start on the next one
export const JobInviteCard: React.FC<{
  job: JobPosting;
  progress: JobTestProgress;
  allTests: AssessmentTest[];
  onOpenJob: (jobId: string) => void;
  onStartJobTest?: (test: AssessmentTest, jobId: string) => void;
}> = ({ job, progress: p, allTests, onOpenJob, onStartJobTest }) => {
  const jobTests = jobTestsOf(job, allTests);
  const next = jobTests.find((t) => p.scores[t.id] === undefined) ?? jobTests[0];
  const daysLeft = job.closingDate ? Math.ceil((new Date(job.closingDate).getTime() - Date.now()) / 86400000) : undefined;
  const minutes = totalMinutes(job, allTests);
  return (
    <article className="rounded-2xl border border-slate-200 bg-white">
      <div className="p-5 flex items-start gap-4">
        <Pic src={job.companyLogo} alt="" className="w-12 h-12 rounded-xl object-cover bg-white border border-slate-200 shrink-0" />
        <div className="min-w-0 flex-1">
          <div className="text-xs text-slate-500">
            <span className="font-semibold text-slate-700">{job.companyName}</span> invited you to apply
          </div>
          <h3 className="mt-0.5 text-lg font-bold text-slate-900 leading-snug">{job.title}</h3>
          <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-slate-500">
            {job.salaryRange && (
              <span className="inline-flex items-center gap-1.5">
                <Wallet className="w-3.5 h-3.5" />
                {job.salaryRange}
              </span>
            )}
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5" />
              {job.location} · {job.workType}
              {job.employmentType && ` · ${job.employmentType}`}
            </span>
          </div>
        </div>
      </div>
      <div className="px-5">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-[13px]">
          <span className="font-semibold text-slate-900">{p.done > 0 ? `${p.done} of ${p.total} tests done` : `${p.total} ${p.total === 1 ? 'test' : 'tests'} to apply`}</span>
          <span className="inline-flex items-center gap-4 text-slate-500">
            <span className="inline-flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5" />
              About {minutes} min
            </span>
            {daysLeft !== undefined && (
              <span className={`inline-flex items-center gap-1.5 ${daysLeft <= 3 ? 'text-rose-600 font-semibold' : ''}`}>
                <CalendarClock className="w-3.5 h-3.5" />
                {daysLeft < 0 ? 'Closed' : daysLeft === 0 ? 'Closes today' : `${daysLeft} ${daysLeft === 1 ? 'day' : 'days'} left`}
              </span>
            )}
          </span>
        </div>
        <div className="mt-2 h-1 rounded-full bg-slate-100 overflow-hidden">
          <div className="h-full rounded-full bg-indigo-600" style={{ width: `${p.total ? (p.done / p.total) * 100 : 0}%` }} />
        </div>
        <ol className="mt-1 divide-y divide-slate-100">
          {jobTests.map((t, i) => {
            const done = p.scores[t.id] !== undefined;
            const isNext = !done && t.id === next?.id;
            return (
              <li key={t.id} className="py-2.5 flex items-center gap-3">
                {done ? (
                  <CheckCircle2 className="w-5 h-5 text-indigo-600 shrink-0" />
                ) : (
                  <span className={`w-5 h-5 rounded-full grid place-items-center text-[10px] font-bold shrink-0 ${isNext ? 'border-2 border-indigo-600 text-indigo-700' : 'border border-slate-300 text-slate-400'}`}>{i + 1}</span>
                )}
                <span className={`min-w-0 flex-1 truncate text-sm ${done ? 'text-slate-400' : isNext ? 'font-semibold text-slate-900' : 'text-slate-600'}`}>{t.title}</span>
                {isNext && <span className="text-[11px] font-semibold text-indigo-600 shrink-0">Up next</span>}
                <span className="text-xs text-slate-400 tabular-nums shrink-0">{done ? 'Done' : `${t.estimatedMinutes} min`}</span>
              </li>
            );
          })}
        </ol>
      </div>
      <div className="px-5 py-4 border-t border-slate-100 flex flex-wrap items-center justify-end gap-3">
        <button onClick={() => onOpenJob(job.id)} className="h-11 px-5 rounded-full text-sm font-semibold text-slate-700 hover:bg-slate-100 whitespace-nowrap">
          See the job
        </button>
        {next && (
          <button
            onClick={() => (onStartJobTest ? onStartJobTest(next, job.id) : onOpenJob(job.id))}
            disabled={daysLeft !== undefined && daysLeft < 0}
            className="h-11 pl-5 pr-6 rounded-full bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center gap-2.5 whitespace-nowrap"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            {p.done > 0 ? `Continue with test ${jobTests.indexOf(next) + 1}` : 'Start test 1'}
          </button>
        )}
      </div>
    </article>
  );
};

export const CandidateDashboard: React.FC<{
  candidate: User;
  // Tests in the sector shown, and every test (a job's tests may be outside it)
  tests: AssessmentTest[];
  allTests: AssessmentTest[];
  jobs: JobPosting[];
  sectorJobs: JobPosting[];
  businesses: Business[];
  sector: SectorId;
  teamInvites: TeamMember[];
  teams: TeamMember[];
  teamWork: Assignment[];
  teamRequestCount: number;
  onRespondInvite: (member: TeamMember, accept: boolean) => void;
  onJoinTeam: () => void;
  onOpenTest: (testId: string) => void;
  onOpenJob: (jobId: string) => void;
  onStartJobTest: (test: AssessmentTest, jobId: string) => void;
  onSearchJobs: (q: string) => void;
  onGoTo: (tab: DashboardTab) => void;
}> = ({ candidate, tests, allTests, jobs, sectorJobs, businesses, sector, teamInvites, teams, teamWork, teamRequestCount, onRespondInvite, onJoinTeam, onOpenTest, onOpenJob, onStartJobTest, onSearchJobs, onGoTo }) => {
  const profile = activeProfileOf(candidate);
  const progress = useProfileProgress({ candidate, shown: { title: profile.title ?? '', bio: profile.bio ?? '' }, activeProfile: profile, tests, jobs, sector });
  const [q, setQ] = useState('');
  const [pasted, setPasted] = useState('');
  const [linkError, setLinkError] = useState(false);

  // Jobs waiting on them: invitations still open (not applied, not closed, tests left to take), and jobs started from a link
  const applied = new Set(candidate.appliedJobIds ?? []);
  const invited = invitesFor(candidate, jobs).filter(
    (i) =>
      !applied.has(i.job.id) &&
      i.progress.score === undefined &&
      !(i.job.closingDate && new Date(i.job.closingDate).getTime() < Date.now() - 86400000) &&
      !i.job.testIds.every((id) => i.progress.scores[id] !== undefined || attemptsAt(i.job, candidate, id).left === 0)
  );
  const started = jobs
    .filter((j) => j.status === 'active' && j.testIds.length && !applied.has(j.id) && !invited.some((i) => i.job.id === j.id))
    .map((job) => ({ job, progress: jobTestProgress(job, candidate) }))
    .filter((i) => i.progress.done > 0 && i.progress.done < i.progress.total);
  const applications = jobs.filter((j) => applied.has(j.id));
  const testsTaken = new Set(candidate.testResults.map((r) => r.testId)).size;
  const openWork = teamWork.filter((a) => !a.completedAt);
  const lateWork = openWork.filter(isOverdue).length;
  const companies = [...new Map(teams.map((m) => [m.businessId, m])).values()];
  const sim = tests.find((t) => isJobSim(t) && isPublic(t) && !!progress.role && t.roles?.includes(progress.role));
  const next = progress.nextModule;
  const first = candidate.name.split(' ')[0];

  const openPasted = (e: React.FormEvent) => {
    e.preventDefault();
    const id = jobIdFromLink(pasted);
    if (!jobs.some((j) => j.id === id)) return setLinkError(true);
    setPasted('');
    onOpenJob(id);
  };

  const stats = [
    {
      label: 'Job invitations',
      value: invited.length,
      sub: invited.length ? 'Waiting on your tests' : 'None waiting',
      icon: Mail,
      onClick: () => (invited.length ? document.getElementById('invitations')?.scrollIntoView({ behavior: 'smooth' }) : onGoTo('jobs')),
    },
    { label: 'Applications', value: applications.length, sub: started.length ? `${started.length} in progress` : 'Sent with your results', icon: Send, onClick: () => onGoTo('jobs') },
    { label: 'Tests taken', value: testsTaken, sub: progress.role ? `${progress.takenModules.length} of ${progress.path.length} on your path` : 'On your profile', icon: ClipboardCheck, onClick: () => onGoTo('tests') },
    { label: 'Profile strength', value: `${progress.strength}%`, sub: progress.level, icon: UserRound, onClick: () => onGoTo('profile'), bar: progress.strength },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* Greeting and job search */}
      <header className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            {greeting()}, {first}
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            {invited.length
              ? `${invited.length} ${invited.length === 1 ? 'company is' : 'companies are'} waiting on your tests.`
              : openWork.length
                ? 'Your team has sent you work.'
                : 'Your job search at a glance.'}
          </p>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onSearchJobs(q.trim());
          }}
          className="flex items-center gap-2 w-full lg:w-[28rem]"
        >
          <label className="flex-1 flex items-center gap-2 h-11 px-4 rounded-full border border-slate-300 bg-white focus-within:border-indigo-500 focus-within:ring-2 focus-within:ring-indigo-100">
            <Search className="w-4 h-4 text-slate-400 shrink-0" />
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Job title, company or skill"
              aria-label="Search jobs"
              className="w-full bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
            />
          </label>
          <button type="submit" className="h-11 px-5 rounded-full bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold whitespace-nowrap">
            Search jobs
          </button>
        </form>
      </header>

      {/* The figures, each one a way in */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {stats.map((s) => (
          <button key={s.label} onClick={s.onClick} className="group text-left rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 hover:border-indigo-300 hover:shadow-sm transition">
            <span className="flex items-center justify-between">
              <span className="w-9 h-9 rounded-xl bg-slate-100 text-slate-600 group-hover:bg-indigo-50 group-hover:text-indigo-600 grid place-items-center">
                <s.icon className="w-4 h-4" />
              </span>
              <ArrowUpRight className="w-4 h-4 text-slate-300 group-hover:text-indigo-600" />
            </span>
            <span className="mt-4 block text-3xl font-bold tracking-tight text-slate-900 tabular-nums">{s.value}</span>
            <span className="block text-sm font-semibold text-slate-700">{s.label}</span>
            {s.bar !== undefined ? (
              <span className="mt-2 block h-1 rounded-full bg-slate-100 overflow-hidden">
                <span className="block h-full rounded-full bg-indigo-600" style={{ width: `${s.bar}%` }} />
              </span>
            ) : (
              <span className="block text-xs text-slate-500 truncate">{s.sub}</span>
            )}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        {/* Main column: invitations, jobs in progress, new jobs */}
        <div className="lg:col-span-2 space-y-6 min-w-0">
          <div id="invitations" className="space-y-3 scroll-mt-24">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-base font-bold text-slate-900">Job invitations</h2>
              {invited.length > 0 && <span className="text-xs font-semibold text-slate-500 tabular-nums">{invited.length} open</span>}
            </div>
            {invited.length ? (
              invited.map(({ job, progress: p }) => <JobInviteCard key={job.id} job={job} progress={p} allTests={allTests} onOpenJob={onOpenJob} onStartJobTest={onStartJobTest} />)
            ) : (
              <Card className="p-6 flex flex-col sm:flex-row sm:items-center gap-4">
                <span className="w-11 h-11 rounded-xl bg-slate-100 text-slate-500 grid place-items-center shrink-0">
                  <Mail className="w-5 h-5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-slate-900">No invitations yet</span>
                  <span className="block text-xs text-slate-500">Companies invite people whose profiles show the skills they need. Tests build yours.</span>
                </span>
                <button onClick={() => onGoTo('tests')} className="h-10 px-5 rounded-full border border-slate-300 text-sm font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap">
                  Find a test
                </button>
              </Card>
            )}
          </div>

          {started.length > 0 && (
            <Card title="Applications in progress" action={<LinkButton onClick={() => onGoTo('jobs')}>All jobs</LinkButton>}>
              <ul className="divide-y divide-slate-100 border-t border-slate-100">
                {started.map(({ job, progress: p }) => (
                  <li key={job.id}>
                    <button onClick={() => onOpenJob(job.id)} className="group w-full px-5 py-3.5 flex items-center gap-4 text-left hover:bg-slate-50">
                      <Pic src={job.companyLogo} alt="" className="w-10 h-10 rounded-xl object-cover bg-white border border-slate-200 shrink-0" />
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-semibold text-slate-900 truncate group-hover:text-indigo-700">{job.title}</span>
                        <span className="block text-xs text-slate-500 truncate">
                          {job.companyName} · about {totalMinutes(job, allTests)} min
                        </span>
                      </span>
                      <span className="w-28 hidden sm:block">
                        <span className="block text-[11px] text-slate-500 text-right tabular-nums">
                          {p.done} of {p.total} tests
                        </span>
                        <span className="mt-1 block h-1 rounded-full bg-slate-100 overflow-hidden">
                          <span className="block h-full bg-indigo-600 rounded-full" style={{ width: `${(p.done / p.total) * 100}%` }} />
                        </span>
                      </span>
                      <ArrowRight className="w-4 h-4 text-slate-300 group-hover:text-indigo-600 shrink-0" />
                    </button>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          <NewJobs candidate={candidate} jobs={sectorJobs} tests={allTests} onOpenJob={onOpenJob} onStart={onStartJobTest} onSeeAll={() => onGoTo('jobs')} />
        </div>

        {/* Side column: workspaces, next test, applications, link, the rest of Corprax */}
        <div className="space-y-6 min-w-0">
          <Card title="Company workspaces" action={companies.length > 0 ? <LinkButton onClick={() => onGoTo('work')}>Open Work</LinkButton> : undefined}>
            <div className="px-5 pb-5 space-y-3">
              {teamInvites.map((m) => (
                <div key={m.id} className="p-3.5 rounded-xl border border-slate-200 space-y-3">
                  <div className="flex items-center gap-3">
                    <Pic src={businesses.find((b) => b.id === m.businessId)?.logo} alt="" className="w-10 h-10 rounded-xl object-cover bg-slate-100 border border-slate-200 shrink-0" />
                    <span className="min-w-0">
                      <span className="block text-[11px] font-semibold text-indigo-600">Invitation</span>
                      <span className="block text-sm font-semibold text-slate-900 truncate">{m.companyName}</span>
                    </span>
                  </div>
                  <p className="text-xs text-slate-500">Join to get its workspace, training and tests. Your job search stays private.</p>
                  <div className="flex gap-2">
                    <button onClick={() => onRespondInvite(m, true)} className="flex-1 h-9 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold whitespace-nowrap">
                      Join
                    </button>
                    <button onClick={() => onRespondInvite(m, false)} className="flex-1 h-9 rounded-full border border-slate-300 text-slate-700 hover:bg-slate-50 text-sm font-semibold whitespace-nowrap">
                      Decline
                    </button>
                  </div>
                </div>
              ))}
              {companies.map((m) => {
                const open = openWork.filter((a) => a.businessId === m.businessId).length;
                return (
                  <div key={m.businessId} className="flex items-center gap-3">
                    <Pic src={businesses.find((b) => b.id === m.businessId)?.logo} alt="" className="w-10 h-10 rounded-xl object-cover bg-slate-100 border border-slate-200 shrink-0" />
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold text-slate-900 truncate">{m.companyName}</span>
                      <span className={`block text-xs ${open && lateWork ? 'text-rose-600' : 'text-slate-500'}`}>{open ? `${open} ${open === 1 ? 'task' : 'tasks'} to do` : 'Nothing to do'}</span>
                    </span>
                    <button onClick={() => onGoTo('work')} className="h-9 px-4 rounded-full bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap">
                      Enter
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
              {!companies.length && !teamInvites.length && (
                <div className="text-center py-2 space-y-3">
                  <span className="mx-auto w-11 h-11 rounded-xl bg-slate-100 text-slate-500 grid place-items-center">
                    <Building2 className="w-5 h-5" />
                  </span>
                  <p className="text-xs text-slate-500">{teamRequestCount ? 'Request sent. You get the workspace once the company approves.' : 'Work for a company on Corprax? Join its team for its workspace, tasks and training.'}</p>
                  {!teamRequestCount && (
                    <button onClick={onJoinTeam} className="h-10 px-5 rounded-full border border-slate-300 text-sm font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap">
                      Join your company
                    </button>
                  )}
                </div>
              )}
            </div>
          </Card>

          <Card title="Your next test" action={<LinkButton onClick={() => onGoTo('tests')}>All tests</LinkButton>}>
            <div className="px-5 pb-5 space-y-4">
              <label className="block">
                <span className="text-[11px] font-semibold text-slate-500">Path</span>
                <select
                  value={progress.rolePicked ? progress.role : ''}
                  onChange={(e) => e.target.value && progress.setRole(e.target.value as NonNullable<typeof progress.role>)}
                  className="mt-1 w-full h-10 px-3 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-900 focus:outline-none focus:border-indigo-500"
                >
                  {!progress.rolePicked && <option value="">Pick the job you want</option>}
                  {progress.roles.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </label>
              {progress.path.length > 0 && (
                <div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-500">Path progress</span>
                    <span className="font-semibold text-slate-900 tabular-nums">
                      {progress.takenModules.length}/{progress.path.length}
                    </span>
                  </div>
                  <div className="mt-1.5 flex gap-1">
                    {progress.path.map((m) => (
                      <button key={m.sec.id} onClick={() => onOpenTest(m.test.id)} title={m.sec.label} className={`h-1.5 flex-1 rounded-full ${m.best !== undefined ? 'bg-indigo-600' : 'bg-slate-200 hover:bg-slate-300'}`} />
                    ))}
                  </div>
                </div>
              )}
              {next ? (
                <div className="pt-4 border-t border-slate-100 flex items-center gap-3">
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-slate-900 truncate">{next.sec.label}</span>
                    <span className="block text-xs text-slate-500">About {next.test.estimatedMinutes} min · free</span>
                  </span>
                  <button
                    onClick={() => onOpenTest(next.test.id)}
                    disabled={!progress.rolePicked}
                    className="h-10 pl-4 pr-5 rounded-full bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap"
                  >
                    <Play className="w-3 h-3 fill-current" />
                    Start
                  </button>
                </div>
              ) : (
                <p className="pt-4 border-t border-slate-100 text-xs text-slate-500 inline-flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-indigo-600" />
                  Every test on this path is done.
                </p>
              )}
              {sim && getSimHint(candidate, sim.id) && (
                <button onClick={() => onOpenTest(sim.id)} className="w-full p-3 rounded-xl border border-slate-200 hover:border-indigo-300 text-left flex items-center gap-3">
                  <Monitor className="w-4 h-4 text-slate-500 shrink-0" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-slate-900 truncate">{progress.role} job simulation</span>
                    <span className="block text-xs text-slate-500">A working day in the role · {sim.estimatedMinutes} min</span>
                  </span>
                  <ArrowRight className="w-4 h-4 text-slate-300 shrink-0" />
                </button>
              )}
            </div>
          </Card>

          {applications.length > 0 && (
            <Card title="Applications sent" action={<span className="text-xs font-semibold text-slate-500 tabular-nums">{applications.length}</span>}>
              <ul className="divide-y divide-slate-100 border-t border-slate-100">
                {applications.slice(0, 4).map((job) => (
                  <li key={job.id}>
                    <button onClick={() => onOpenJob(job.id)} className="group w-full px-5 py-3 flex items-center gap-3 text-left hover:bg-slate-50">
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-semibold text-slate-900 truncate group-hover:text-indigo-700">{job.title}</span>
                        <span className="block text-xs text-slate-500 truncate">{job.companyName}</span>
                      </span>
                      <span className="text-[11px] font-semibold text-slate-500 whitespace-nowrap">{job.status === 'active' ? 'Under review' : 'Closed'}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          <Card title="Got a link from a company?">
            <form onSubmit={openPasted} className="px-5 pb-5 space-y-2">
              <div className="flex gap-2">
                <label className="flex-1 min-w-0 flex items-center gap-2 h-10 px-3 rounded-xl border border-slate-300 focus-within:border-indigo-500">
                  <Link2 className="w-4 h-4 text-slate-400 shrink-0" />
                  <input
                    value={pasted}
                    onChange={(e) => {
                      setPasted(e.target.value);
                      setLinkError(false);
                    }}
                    placeholder="Paste it here"
                    aria-label="Job link"
                    className="w-full bg-transparent text-sm focus:outline-none"
                  />
                </label>
                <button type="submit" disabled={!pasted.trim()} className="h-10 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-white text-sm font-semibold">
                  Open
                </button>
              </div>
              {linkError && <p className="text-xs font-semibold text-rose-600">That link doesn't match a job on Corprax.</p>}
            </form>
          </Card>

          <div className="grid grid-cols-2 gap-3">
            {[
              { label: 'Jobs', sub: 'Open roles', icon: Briefcase, tab: 'jobs' as const },
              { label: 'Leaderboards', sub: 'See where you rank', icon: Trophy, tab: 'ranked' as const },
              { label: 'Courses', sub: 'Learn a skill', icon: GraduationCap, tab: 'learn' as const },
              { label: 'Your profile', sub: 'What companies see', icon: UserRound, tab: 'profile' as const },
            ].map((l) => (
              <button key={l.label} onClick={() => onGoTo(l.tab)} className="group text-left p-4 rounded-2xl border border-slate-200 bg-white hover:border-indigo-300 hover:shadow-sm transition">
                <l.icon className="w-5 h-5 text-slate-500 group-hover:text-indigo-600" />
                <span className="mt-3 block text-sm font-semibold text-slate-900">{l.label}</span>
                <span className="block text-xs text-slate-500">{l.sub}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

// The job simulation card shows until they've taken it
const getSimHint = (candidate: User, simId: string) => !candidate.testResults.some((r) => r.testId === simId);
