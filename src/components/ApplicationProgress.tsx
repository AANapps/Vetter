import React from 'react';
import { AppNotification, JobPosting } from '../types';
import { CANDIDATE_STAGES, stageNews } from '../lib/applicationStage';
import { DoneDot } from './DoneLabel';

/**
 * Where a candidate's application has got to, at the top of the job's page, once the company has moved it
 * (user, 2026-12-30). A closed application says so plainly, without the company's reason.
 */
export const ApplicationProgress: React.FC<{ job: JobPosting; moved: AppNotification; applied: boolean }> = ({ job, moved, applied }) => {
  const stage = moved.stage;
  if (!stage || stage === 'invited') return null;
  const { text, next } = stageNews(stage, job.companyName, job.title);
  const at = CANDIDATE_STAGES.findIndex((s) => s.id === stage);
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
        <ol className="grid grid-cols-1 sm:grid-cols-5 gap-3">
          {CANDIDATE_STAGES.map((s, i) => {
            const now = i === at;
            // Moved along before applying: Applied isn't ticked, as they can still apply below
            const done = (i < at && (s.id !== 'applied' || applied)) || (now && stage === 'hired');
            return (
              <li key={s.id} aria-current={now ? 'step' : undefined} className={`pt-3 border-t-2 flex items-center gap-2.5 ${now ? 'border-indigo-600' : done ? 'border-indigo-200' : 'border-slate-200'}`}>
                {done ? (
                  <DoneDot />
                ) : (
                  <span className={`w-6 h-6 rounded-full grid place-items-center shrink-0 text-[11px] font-bold ${now ? 'bg-indigo-600 text-white' : 'border border-slate-300 text-slate-400'}`}>{i + 1}</span>
                )}
                <span className={`text-sm font-semibold ${now ? 'text-slate-900' : 'text-slate-500'}`}>{s.label}</span>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
};
