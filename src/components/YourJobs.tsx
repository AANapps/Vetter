import React, { useEffect, useState } from "react";
import { Briefcase, ClipboardCheck, Monitor, Play, X } from 'lucide-react';
import { DoneMark } from './icons';
import { AssessmentTest, JobPosting, User, isClosedJob, isJobSim } from "../types";
import { attemptsAt, jobTestProgress, jobTestsOf } from "../lib/jobTests";

/**
 * A Your jobs button on a candidate's Jobs page, opening a pop-up (user, 2026-12-12) of the jobs a company sent them (or they
 * applied to), each with its tests and job simulations, and for each one Done or Start now. A job can send just a job simulation.
 */
export const YourJobs: React.FC<{
  candidate: User;
  jobs: JobPosting[];
  tests: AssessmentTest[];
  onOpenJob: (jobId: string) => void;
  onStart: (test: AssessmentTest, jobId: string) => void;
}> = ({ candidate, jobs, tests, onOpenJob, onStart }) => {
  const mine = jobs
    .filter(
      (j) =>
        j.status !== "draft" &&
        j.testIds.length > 0 &&
        (j.invitations.some((i) => i.candidateId === candidate.id) ||
          candidate.appliedJobIds?.includes(j.id)),
    )
    .map((job) => {
      const progress = jobTestProgress(job, candidate);
      const list = jobTestsOf(job, tests);
      const done = list.filter(
        (t) => progress.scores[t.id] !== undefined,
      ).length;
      return { job, progress, list, done, all: done === list.length, closed: isClosedJob(job) };
    })
    .filter((x) => x.list.length > 0)
    // Ones with something left to do first
    .sort((a, b) => Number(a.all || a.closed) - Number(b.all || b.closed));
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);
  if (!mine.length) return null;
  const toDo = mine.filter((m) => !m.all && !m.closed).length;
  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="shrink-0 inline-flex items-center gap-2 h-9 px-3.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-sm font-semibold text-slate-800"
        data-ref="your-jobs-button"
      >
        <Briefcase className="w-4 h-4 text-slate-500" />
        Your jobs
        <span
          className={`px-1.5 min-w-[1.25rem] h-5 inline-flex items-center justify-center rounded-full text-[11px] font-bold ${toDo ? "bg-indigo-600 text-white" : "bg-slate-100 text-slate-600"}`}
        >
          {toDo || mine.length}
        </span>
      </button>
      {open && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4"
          onClick={() => setOpen(false)}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="your-jobs"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-3xl max-h-[85vh] flex flex-col bg-white rounded-2xl shadow-2xl overflow-hidden"
            data-ref="your-jobs"
          >
            <div className="px-5 py-4 border-b border-slate-200 flex items-start gap-3">
              <div className="min-w-0">
                <h2
                  id="your-jobs"
                  className="text-base font-bold text-slate-900"
                >
                  Your jobs
                </h2>
                <p className="text-xs text-slate-500">
                  What companies sent you to do, and what&rsquo;s done.
                </p>
              </div>
              <button
                onClick={() => setOpen(false)}
                aria-label="Close"
                className="ml-auto p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <ul className="p-5 overflow-y-auto grid grid-cols-1 md:grid-cols-2 gap-3">
              {mine.map(({ job, progress, list, done: doneCount, all, closed }) => (
                // The whole card opens the job (user, 2026-12-12); Start now starts the test itself
                <li
                  key={job.id}
                  role="link"
                  tabIndex={0}
                  aria-label={`${job.title} at ${job.companyName}`}
                  onClick={() => (setOpen(false), onOpenJob(job.id))}
                  onKeyDown={(e) =>
                    (e.key === "Enter" || e.key === " ") &&
                    (e.preventDefault(), setOpen(false), onOpenJob(job.id))
                  }
                  className="group p-4 bg-white border border-slate-200 rounded-xl space-y-3 cursor-pointer hover:border-indigo-300 hover:shadow-sm transition focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="text-left min-w-0">
                      <div className="text-[11px] font-semibold text-indigo-700">
                        {job.companyName}
                      </div>
                      <div className="text-sm font-semibold text-slate-900 group-hover:text-indigo-700 truncate">
                        {job.title}
                      </div>
                    </div>
                    <span
                      className={`shrink-0 px-2 py-0.5 rounded-full text-[11px] font-semibold ${all ? "bg-emerald-50 text-emerald-700" : closed ? "bg-slate-100 text-slate-600" : "bg-indigo-50 text-indigo-700"}`}
                    >
                      {all ? "All done" : closed ? "Job closed" : `${doneCount} of ${list.length} done`}
                    </span>
                  </div>
                  <ul className="divide-y divide-slate-100 border-t border-slate-100">
                    {list.map((test) => {
                      const done = progress.scores[test.id] !== undefined;
                      const { left } = attemptsAt(job, candidate, test.id);
                      const Icon = isJobSim(test) ? Monitor : ClipboardCheck;
                      return (
                        <li
                          key={test.id}
                          className="flex items-center gap-3 pt-2.5 first:pt-3"
                        >
                          <Icon className="w-4 h-4 shrink-0 text-slate-400" />
                          <span className="min-w-0 flex-1">
                            <span className="block text-[13px] font-medium text-slate-800 truncate">
                              {test.title}
                            </span>
                            <span className="block text-[11px] text-slate-500">
                              {isJobSim(test) ? "Job simulation" : "Test"}
                            </span>
                          </span>
                          {done ? (
                            <span
                              className="shrink-0 inline-flex items-center gap-1 px-2.5 h-7 rounded-lg bg-emerald-50 text-emerald-700 text-xs font-semibold"
                              data-ref="job-test-done"
                            >
                              <DoneMark className="w-3.5 h-3.5" />
                              Done
                            </span>
                          ) : closed ? (
                            <span className="shrink-0 text-xs font-medium text-slate-500" data-ref="job-test-closed">
                              Not taken
                            </span>
                          ) : left === 0 ? (
                            <span
                              className="shrink-0 px-2.5 h-7 inline-flex items-center rounded-lg bg-slate-100 text-slate-500 text-xs font-semibold"
                              title="Started but not submitted, and no tries left"
                            >
                              Not submitted
                            </span>
                          ) : (
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                setOpen(false);
                                onStart(test, job.id);
                              }}
                              className="shrink-0 inline-flex items-center gap-1 px-3 h-7 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold"
                              data-ref="job-test-start"
                            >
                              <Play className="w-3 h-3 fill-current" />
                              Start now
                            </button>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}
    </>
  );
};
