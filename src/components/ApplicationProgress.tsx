import React from 'react';
import { AppNotification, JobPosting, LeadStage } from '../types';
import { CANDIDATE_STAGES, isRecentMoveUp, stageDone, stageNews } from '../lib/applicationStage';
import { DoneDot } from './DoneLabel';
import { DoneMark } from './icons';

// The five stages of an application, finished ones green. No stage yet: nothing done
export const StageSteps: React.FC<{ stage?: LeadStage; applied: boolean }> = ({ stage, applied }) => {
  const at = CANDIDATE_STAGES.findIndex((s) => s.id === stage);
  return (
    <ol className="grid grid-cols-1 sm:grid-cols-5 gap-3">
      {CANDIDATE_STAGES.map((s, i) => {
        const now = i === at;
        const done = stageDone(s.id, stage, applied);
        return (
          <li key={s.id} aria-current={now ? 'step' : undefined} className={`pt-3 border-t-2 flex items-center gap-2.5 ${done ? 'border-emerald-600' : now ? 'border-indigo-600' : 'border-slate-200'}`}>
            {done ? (
              <DoneDot green />
            ) : (
              <span className={`w-6 h-6 rounded-full grid place-items-center shrink-0 text-[11px] font-bold ${now ? 'bg-indigo-600 text-white' : 'border border-slate-300 text-slate-400'}`}>{i + 1}</span>
            )}
            <span className={`text-sm font-semibold ${now ? 'text-slate-900' : done ? 'text-emerald-700' : 'text-slate-500'}`}>{s.label}</span>
          </li>
        );
      })}
    </ol>
  );
};

/**
 * Where a candidate's application has got to, at the top of the job's page, once the company has moved it
 * (user, 2026-12-30). A closed application says so plainly, without the company's reason.
 */
export const ApplicationProgress: React.FC<{ job: JobPosting; moved: AppNotification; applied: boolean }> = ({ job, moved, applied }) => {
  const stage = moved.stage;
  if (!stage || stage === 'invited') return null;
  const { text, next } = stageNews(stage, job.companyName, job.title, moved.up);
  const when = new Date(moved.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  return (
    <section aria-label="Your application" className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5" data-ref="application-progress" data-stage={stage}>
      <div>
        <div className="flex flex-wrap items-baseline justify-between gap-x-4">
          <h2 className="text-lg font-bold text-slate-900">Your application</h2>
          <span className="text-xs text-slate-500">Updated {when}</span>
        </div>
        <p className="text-sm text-slate-600">
          {text}. {next}
        </p>
      </div>
      {stage !== 'archived' && (
        <StageSteps stage={stage} applied={applied} />
      )}
    </section>
  );
};

// Congratulations at the top of the job board for each application a company has just moved up (user, 2026-12-30)
export const MovedUpBanner: React.FC<{ jobs: JobPosting[]; stages?: Record<string, AppNotification>; onOpenJob: (jobId: string) => void }> = ({ jobs, stages, onOpenJob }) => {
  const moved = Object.values(stages ?? {})
    .filter((n) => isRecentMoveUp(n))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .flatMap((n) => {
      const job = jobs.find((j) => j.id === n.jobId);
      return job && n.stage ? [{ n, job, ...stageNews(n.stage, job.companyName, job.title, true) }] : [];
    });
  if (!moved.length) return null;
  return (
    <ul className="rounded-2xl border border-indigo-100 bg-indigo-50 divide-y divide-indigo-100" data-ref="moved-up">
      {moved.map(({ n, job, text, next }) => (
        <li key={n.id} className="p-4 flex flex-wrap items-center gap-3">
          <DoneMark className="w-6 h-6 shrink-0" />
          <div className="min-w-0 flex-1 basis-56">
            <p className="text-sm font-semibold text-slate-900">{text}</p>
            <p className="text-xs text-slate-600">{next}</p>
          </div>
          <button onClick={() => onOpenJob(job.id)} className="text-xs font-semibold text-indigo-700 hover:underline">
            Open job page &rarr;
          </button>
        </li>
      ))}
    </ul>
  );
};
