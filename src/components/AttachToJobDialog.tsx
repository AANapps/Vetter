import React, { useState } from 'react';
import { Briefcase, Plus, X } from 'lucide-react';
import { JobPosting } from '../types';

/**
 * Job simulations are only sent through a job (user, 2026-12-12): sharing one that isn't on a job opens this, to add
 * it to one of the company's jobs, or to create a new job with it.
 */
export const AttachToJobDialog: React.FC<{
  title: string;
  jobs: JobPosting[];
  onPickJob: (jobId: string) => void;
  onNewJob: () => void;
  onClose: () => void;
}> = ({ title, jobs, onPickJob, onNewJob, onClose }) => {
  const [jobId, setJobId] = useState(jobs[0]?.id ?? '');
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-labelledby="attach-title" onClick={(e) => e.stopPropagation()} className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl relative" data-ref="attach-to-job">
        <button onClick={onClose} aria-label="Close" className="absolute top-4 right-4 p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100">
          <X className="w-4 h-4" />
        </button>
        <div>
          <h2 id="attach-title" className="text-lg font-bold text-slate-900">Add it to a job to send it</h2>
          <p className="text-xs text-slate-500 mt-1">
            Job simulations are sent through a job, so candidates apply as they take it and you see everyone&rsquo;s results together. Add <b className="text-slate-700">{title}</b> to a job, then send it.
          </p>
        </div>
        {jobs.length > 0 && (
          <fieldset className="space-y-1.5 max-h-60 overflow-y-auto">
            <legend className="text-xs font-semibold text-slate-700 mb-1.5">Your jobs</legend>
            {jobs.map((j) => (
              <label key={j.id} className={`flex items-center gap-3 px-3 py-2.5 rounded-lg border cursor-pointer ${jobId === j.id ? 'border-indigo-500 bg-indigo-50/50' : 'border-slate-200 hover:border-slate-300'}`}>
                <input type="radio" name="attach-job" value={j.id} checked={jobId === j.id} onChange={() => setJobId(j.id)} className="accent-indigo-600" />
                <Briefcase className="w-4 h-4 text-slate-400 shrink-0" />
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-slate-900 truncate">{j.title}</span>
                  <span className="block text-[11px] text-slate-500">
                    {j.status === 'draft' ? 'Draft' : 'Open'} · {j.testIds.length} {j.testIds.length === 1 ? 'test' : 'tests'}
                  </span>
                </span>
              </label>
            ))}
          </fieldset>
        )}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          {jobs.length > 0 && (
            <button onClick={() => jobId && onPickJob(jobId)} disabled={!jobId} className="h-9 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold disabled:opacity-40">
              Add to this job
            </button>
          )}
          <button onClick={onNewJob} className={`h-9 px-4 rounded-lg text-sm font-semibold inline-flex items-center gap-1.5 ${jobs.length ? 'border border-slate-300 text-slate-700 hover:bg-slate-50' : 'bg-indigo-600 hover:bg-indigo-700 text-white'}`}>
            <Plus className="w-4 h-4" />
            Create a new job
          </button>
        </div>
      </div>
    </div>
  );
};
