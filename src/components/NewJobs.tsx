import React from 'react';
import { Briefcase, Clock, MapPin, Monitor, Play } from 'lucide-react';
import { AssessmentTest, JobPosting, User, isJobSim } from '../types';
import { jobTestProgress, jobTestsOf, totalMinutes } from '../lib/jobTests';
import { Pic } from './Pic';

/**
 * On a candidate's home: jobs companies have posted that they haven't started, applied to or been sent, newest first
 * (user, 2026-12-12). The card opens the job; Start goes straight into its first test.
 */
export const NewJobs: React.FC<{
  candidate: User;
  jobs: JobPosting[];
  tests: AssessmentTest[];
  onOpenJob: (jobId: string) => void;
  onStart: (test: AssessmentTest, jobId: string) => void;
  onSeeAll: () => void;
}> = ({ candidate, jobs, tests, onOpenJob, onStart, onSeeAll }) => {
  const applied = new Set(candidate.appliedJobIds ?? []);
  const list = jobs
    .filter(
      (j) =>
        j.status === 'active' &&
        j.visibility !== 'invite' &&
        j.testIds.length > 0 &&
        !applied.has(j.id) &&
        !j.invitations.some((i) => i.candidateId === candidate.id) &&
        jobTestProgress(j, candidate).done === 0 &&
        jobTestsOf(j, tests).length > 0
    )
    .sort((a, b) => b.postedDate.localeCompare(a.postedDate))
    .slice(0, 4);
  if (!list.length) return null;
  return (
    <section className="@container bg-white border border-slate-200 rounded-2xl p-4 space-y-3" aria-label="New jobs" data-ref="new-jobs">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
          <Briefcase className="w-4 h-4 text-indigo-600" />
          New jobs
        </h2>
        <button onClick={onSeeAll} className="text-xs font-semibold text-indigo-700 hover:underline">
          See all jobs
        </button>
      </div>
      <ul className="space-y-2">
        {list.map((job) => {
          const first = jobTestsOf(job, tests)[0];
          const sim = jobTestsOf(job, tests).some(isJobSim);
          return (
            <li
              key={job.id}
              role="link"
              tabIndex={0}
              onClick={() => onOpenJob(job.id)}
              onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onOpenJob(job.id))}
              className="group flex flex-wrap @sm:flex-nowrap items-center gap-3 p-3 rounded-xl border border-slate-200 hover:border-indigo-300 hover:shadow-sm cursor-pointer transition focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
            >
              <Pic src={job.companyLogo} alt="" className="w-10 h-10 rounded-lg object-cover bg-slate-100 border border-slate-200 shrink-0" />
              <span className="min-w-0 flex-1">
                <span className="block text-[11px] font-semibold text-indigo-700 truncate">{job.companyName}</span>
                <span className="block text-sm font-semibold text-slate-900 group-hover:text-indigo-700 truncate">{job.title}</span>
                <span className="flex flex-wrap gap-x-3 text-[11px] text-slate-500">
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="w-3 h-3" />
                    {job.location}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    {sim ? <Monitor className="w-3 h-3" /> : <Clock className="w-3 h-3" />}
                    {sim ? 'Job simulation' : `${job.testIds.length} ${job.testIds.length === 1 ? 'test' : 'tests'}`} · about {totalMinutes(job, tests)} min
                  </span>
                </span>
              </span>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onStart(first, job.id);
                }}
                className="shrink-0 w-full @sm:w-auto inline-flex items-center justify-center gap-1 h-8 px-3 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold !rounded-full"
              >
                <Play className="w-3 h-3 fill-current" />
                Start
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
};
