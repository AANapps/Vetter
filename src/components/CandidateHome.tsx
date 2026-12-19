import { CANDIDATE_SCORES } from '../lib/features';
import React, { useState } from 'react';
import { Pic } from './Pic';
import { AssessmentTest, Business, JobPosting, User } from '../types';
import { SectorId } from '../lib/sectors';
import { useProfileProgress } from '../lib/profileProgress';
import { STATUS_LABELS, invitesFor } from '../lib/jobTests';
import { jobIdFromPath } from '../lib/jobSeo';
import { activeProfileOf } from '../lib/jobProfiles';
import { Briefcase, ChevronRight, Link2, MapPin } from 'lucide-react';

interface CandidateHomeProps {
  candidate: User;
  jobs: JobPosting[];
  tests: AssessmentTest[];
  businesses: Business[];
  onOpenJob: (jobId: string) => void;
  onStartTest: (test: AssessmentTest) => void;
  onOpenTest: (testId: string) => void;
  onGoTo: (tab: 'tests' | 'jobs' | 'profile' | 'work') => void;
  // On a company's team: its name(s) and their open tasks, for the way into Work mode
  work?: { companies: string[]; open: number };
  // Someone not signed in: they see an invitation to join instead of a profile
  visitor?: { onJoin: () => void; onSignIn: () => void };
  sector: SectorId;
  // Not on a team: ask to join their company's team (and how many requests are waiting)
  onJoinTeam?: () => void;
  teamRequestCount?: number;
}


// A pasted job link, or just the job's id
const jobIdFromLink = (text: string) => {
  const trimmed = text.trim();
  try {
    return jobIdFromPath(new URL(trimmed).pathname) ?? trimmed;
  } catch {
    return jobIdFromPath(trimmed) ?? trimmed;
  }
};

// A candidate's home: the jobs whose tests companies sent them, what's left to do and how they did
export const CandidateHome: React.FC<CandidateHomeProps> = ({ candidate, jobs, tests, businesses, onOpenJob, onStartTest, onOpenTest, onGoTo, visitor, sector, work, onJoinTeam, teamRequestCount = 0 }) => {
  const items = visitor ? [] : invitesFor(candidate, jobs);
  const finished = items.filter((i) => i.progress.score !== undefined);
  const profile = activeProfileOf(candidate);
  const progress = useProfileProgress({ candidate, shown: { title: profile.title ?? '', bio: profile.bio ?? '' }, activeProfile: profile, tests, jobs, sector });
  const bestScore = candidate.testResults.length ? Math.max(...candidate.testResults.map((r) => r.score)) : undefined;
  const [pasted, setPasted] = useState('');
  const [linkError, setLinkError] = useState(false);

  const openPasted = (e: React.FormEvent) => {
    e.preventDefault();
    const id = jobIdFromLink(pasted);
    if (!jobs.some((j) => j.id === id)) {
      setLinkError(true);
      return;
    }
    setPasted('');
    onOpenJob(id);
  };

  return (
    <div className="@container space-y-8 min-w-0">
      {visitor ? (
        <section className="bg-white border border-slate-200 rounded-xl">
          <div className="p-5 space-y-3">
            <h1 className="text-base font-semibold text-slate-900">Get hired on what you can do</h1>
            <p className="text-sm text-slate-600">Take a free test, get a score, and apply to jobs that hire on skill rather than CVs.</p>
            <button onClick={visitor.onJoin} className="w-full py-2.5 text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg">
              Join Corprax, it's free
            </button>
            <p className="text-xs text-slate-500 text-center">
              Already on Corprax?{' '}
              <button onClick={visitor.onSignIn} className="font-semibold text-indigo-700 hover:underline">
                Sign in
              </button>
            </p>
          </div>
        </section>
      ) : (
      <>
      {/* Who you are at a glance, photo, headline, profile strength and numbers, kept plain */}
      <section className="bg-white border border-slate-200 rounded-xl">
        <div className="p-5 space-y-4">
          <div className="flex items-center gap-3">
          <button onClick={() => onGoTo('profile')} aria-label="Open your profile" className="shrink-0">
            <Pic src={candidate.avatarUrl} alt="" referrerPolicy="no-referrer" className="w-14 h-14 rounded-full object-cover bg-slate-100 border border-slate-200" />
          </button>
          <div className="min-w-0 space-y-0.5">
            <button onClick={() => onGoTo('profile')} className="block text-base font-semibold text-slate-900 hover:underline text-left truncate max-w-full">
              {candidate.name}
            </button>
            {activeProfileOf(candidate).title ? (
              <p className="text-sm text-slate-600 leading-snug">{activeProfileOf(candidate).title}</p>
            ) : (
              <button onClick={() => onGoTo('profile')} className="text-sm text-indigo-700 hover:underline">
                + Add a headline
              </button>
            )}
            {candidate.location && (
              <p className="text-xs text-slate-500 flex items-center gap-1">
                <MapPin className="w-3 h-3" />
                {candidate.location}
              </p>
            )}
          </div>
          </div>

          {/* Profile strength, with what to do about it */}
          <button onClick={() => onGoTo('profile')} className="w-full text-left pt-4 border-t border-slate-100 space-y-1.5 group">
            <span className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-600">Profile strength · {progress.level}</span>
              <span className="font-semibold tabular-nums text-slate-900">{progress.strength}%</span>
            </span>
            <span className="block h-1.5 rounded-full bg-slate-100 overflow-hidden">
              <span className="block h-full rounded-full bg-slate-900" style={{ width: `${progress.strength}%` }} />
            </span>
            {progress.todo[0] && (
              <span className="block text-[11px] text-slate-500 group-hover:text-slate-900">
                Next: {progress.todo[0].label.toLowerCase()} <span className="font-semibold">+{progress.todo[0].weight}%</span>
              </span>
            )}
          </button>

          <dl className="grid grid-cols-3 pt-4 border-t border-slate-100 divide-x divide-slate-100 text-center">
            {[
              { label: CANDIDATE_SCORES ? 'Test scores' : 'Skills shown', value: candidate.verifiedSkills.length },
              { label: 'Tests taken', value: new Set(candidate.testResults.map((r) => r.testId)).size },
              CANDIDATE_SCORES ? { label: 'Best score', value: bestScore ?? '–' } : { label: 'Jobs applied', value: candidate.appliedJobIds?.length ?? 0 },
            ].map((s) => (
              <div key={s.label}>
                <dd className="text-base font-semibold text-slate-900 tabular-nums">{s.value}</dd>
                <dt className="text-[11px] text-slate-500">{s.label}</dt>
              </div>
            ))}
          </dl>

          {/* Team members: their team's tasks and training */}
          {work && work.companies.length > 0 && (
            <button
              onClick={() => onGoTo('work')}
              className="w-full p-3 rounded-lg border border-slate-200 hover:border-slate-400 text-left flex items-center gap-3"
            >
              <Briefcase className="w-4 h-4 text-slate-500 shrink-0" strokeWidth={1.75} />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-slate-900">Your team</span>
                <span className="block text-[11px] text-slate-600 truncate">
                  {work.companies.join(', ')} · {work.open ? `${work.open} ${work.open === 1 ? 'task' : 'tasks'} to do` : 'nothing to do right now'}
                </span>
              </span>
              <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
            </button>
          )}
          {!work?.companies.length && onJoinTeam && (
            <button onClick={onJoinTeam} className="w-full text-left text-[12px] text-slate-500 hover:text-indigo-700 flex items-center gap-1.5">
              <Briefcase className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
              <span className="flex-1">{teamRequestCount ? `Request to join sent · waiting for approval` : 'Your company on Corprax? Join its team'}</span>
              <ChevronRight className="w-3.5 h-3.5 shrink-0" />
            </button>
          )}
        </div>
      </section>

      {/* Their role's path in miniature: a dot for each module (the next test itself is in What to do next) */}
      {progress.role && progress.path.length > 0 && candidate.testResults.length > 0 && (
        <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[11px] font-medium uppercase tracking-wider text-slate-400">Your path</div>
              <div className="text-sm font-semibold text-slate-900 truncate">{progress.role}</div>
            </div>
            <span className="text-sm font-semibold tabular-nums text-slate-900">
              {progress.takenModules.length}/{progress.path.length}
            </span>
          </div>
          <div className="flex gap-1">
            {progress.path.map((m) => (
              <button
                key={m.sec.id}
                onClick={() => onOpenTest(m.test.id)}
                title={`${m.sec.label}: ${m.best === undefined ? 'not started' : m.best}`}
                className={`h-1.5 flex-1 rounded-full ${m.best !== undefined ? 'bg-slate-900' : 'bg-slate-200 hover:bg-slate-400'}`}
              />
            ))}
          </div>
        </section>
      )}

      </>
      )}

      <form onSubmit={openPasted} className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
        <label htmlFor="paste-link" className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
          <Link2 className="w-4 h-4 text-slate-500" strokeWidth={1.75} />
          Got a link from a company?
        </label>
        <div className="flex gap-2">
          <input
            id="paste-link"
            value={pasted}
            onChange={(e) => {
              setPasted(e.target.value);
              setLinkError(false);
            }}
            placeholder="Paste it here"
            className="flex-1 min-w-0 px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm focus:outline-none focus:border-indigo-500"
          />
          <button type="submit" disabled={!pasted.trim()} className="px-4 py-2 text-sm font-semibold text-white bg-slate-900 hover:bg-slate-700 disabled:opacity-40 rounded-lg">
            Open
          </button>
        </div>
        {linkError && <p className="text-xs font-semibold text-slate-800">That link doesn't match a job on Corprax. Check it and try again.</p>}
      </form>

      {finished.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-sm font-bold text-slate-900">Finished</h2>
          <ul className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
            {finished.map(({ job, progress }) => (
              <li key={job.id}>
                <button onClick={() => onOpenJob(job.id)} className="w-full px-5 py-3.5 flex items-center gap-3 text-left hover:bg-slate-50">
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-slate-900 truncate">{job.title}</span>
                    <span className="block text-xs text-slate-500">Sent to {job.companyName}</span>
                  </span>
                  {CANDIDATE_SCORES && (
                    <span className="text-sm font-bold font-mono tabular-nums text-slate-900">
                      {progress.score}
                    </span>
                  )}
                  <span className="text-xs font-semibold w-28 text-right text-slate-600">
                    {STATUS_LABELS[progress.status]}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

    </div>
  );
};
