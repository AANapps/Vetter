import React, { useEffect, useState } from "react";
import { Briefcase, ChevronDown, ClipboardCheck, Monitor, Play, X } from 'lucide-react';
import { DoneLabel } from './DoneLabel';
import { StageSteps } from './ApplicationProgress';
import { Pic } from './Pic';
import { CANDIDATE_STAGES, candidateStageLabel, stageDone, stageNews, stageOnJob } from '../lib/applicationStage';
import { AppNotification, AssessmentTest, JobPosting, User, isClosedJob, isJobSim } from "../types";
import { attemptsAt, jobTestProgress, jobTestsOf } from "../lib/jobTests";

/**
 * A Your jobs button on a candidate's Jobs page, opening a pop-up (user, 2026-12-12) of the jobs a company sent them or they
 * applied to. At the top, how all their applications are going; under it each job on one line, opening to its stages and its
 * tests, each Done or Start now (user, 2026-12-30). A job can send just a job simulation.
 */
export const YourJobs: React.FC<{
  candidate: User;
  jobs: JobPosting[];
  tests: AssessmentTest[];
  // The latest stage a company moved their application to, by job
  stages?: Record<string, AppNotification>;
  onOpenJob: (jobId: string) => void;
  onStart: (test: AssessmentTest, jobId: string) => void;
}> = ({ candidate, jobs, tests, stages, onOpenJob, onStart }) => {
  const mine = jobs
    .filter(
      (j) =>
        j.status !== "draft" &&
        (j.invitations.some((i) => i.candidateId === candidate.id) ||
          candidate.appliedJobIds?.includes(j.id)),
    )
    .map((job) => {
      const progress = jobTestProgress(job, candidate);
      const list = jobTestsOf(job, tests);
      const done = list.filter(
        (t) => progress.scores[t.id] !== undefined,
      ).length;
      const applied = !!candidate.appliedJobIds?.includes(job.id);
      const moved = stages?.[job.id];
      const stage = stageOnJob(applied, moved);
      // Nothing to do on a closed job, or once the company has closed their application
      return { job, progress, list, done, applied, moved, stage, all: done === list.length, closed: isClosedJob(job) || stage === "archived" };
    })
    // Ones with something left to do first
    .sort((a, b) => Number(a.all || a.closed) - Number(b.all || b.closed));
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [summaryOpen, setSummaryOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);
  if (!mine.length) return null;
  const toDo = mine.filter((m) => !m.all && !m.closed).length;
  const count = (s?: string) => mine.filter((m) => m.stage === s).length;
  const summary = [
    { id: "none", label: "Not applied yet", n: count(undefined) },
    ...CANDIDATE_STAGES.map((s) => ({ id: s.id as string, label: s.label, n: count(s.id) })),
    { id: "archived", label: "Closed", n: count("archived") },
  ].filter((s) => s.n > 0 || CANDIDATE_STAGES.some((c) => c.id === s.id));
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
            className="w-full max-w-5xl h-[90vh] flex flex-col bg-white rounded-2xl shadow-2xl overflow-hidden"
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
                  What companies sent you or you applied to, and how each is going.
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
            <div className="p-5 overflow-y-auto space-y-5">
              {/* All their applications at a glance: how many are at each stage, opening to each job's own line */}
              <div className="rounded-xl border border-slate-200 bg-slate-50" data-ref="jobs-summary">
                <button onClick={() => setSummaryOpen((o) => !o)} aria-expanded={summaryOpen} className="w-full text-left p-4 rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500">
                  <span className="flex items-center justify-between gap-3">
                    <span className="text-sm font-bold text-slate-900">Application progress</span>
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-700">
                      {summaryOpen ? "Hide jobs" : "Show each job"}
                      <ChevronDown className={`w-4 h-4 transition-transform ${summaryOpen ? "rotate-180" : ""}`} />
                    </span>
                  </span>
                  <span className="mt-3 flex flex-wrap gap-x-7 gap-y-2">
                    {summary.map((s) => (
                      <span key={s.id} className="inline-flex items-baseline gap-1.5">
                        <span className={`text-lg font-bold ${s.n ? "text-slate-900" : "text-slate-400"}`}>{s.n}</span>
                        <span className="text-xs text-slate-600">{s.label}</span>
                      </span>
                    ))}
                  </span>
                </button>
                {summaryOpen && (
                  <ul className="border-t border-slate-200 px-4 py-2">
                    {mine.map(({ job, stage, applied }) => (
                      <li key={job.id} className="py-2 flex items-center gap-4">
                        <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-slate-800">
                          {job.title} <span className="font-normal text-slate-500">· {job.companyName}</span>
                        </span>
                        <span aria-hidden="true" className="hidden sm:flex gap-1 w-48 shrink-0">
                          {CANDIDATE_STAGES.map((s) => (
                            <span key={s.id} className={`h-1.5 flex-1 rounded-full ${stageDone(s.id, stage, applied) ? "bg-emerald-600" : s.id === stage ? "bg-indigo-600" : "bg-slate-200"}`} />
                          ))}
                        </span>
                        <span className="w-28 shrink-0 text-right text-xs font-semibold text-slate-700">{stage ? candidateStageLabel(stage) : "Not applied yet"}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <ul className="space-y-2">
                {mine.map(({ job, progress, list, done: doneCount, all, closed, applied, moved, stage }) => {
                  const on = expanded === job.id;
                  const news = moved?.stage && moved.stage !== "invited" ? stageNews(moved.stage, job.companyName, job.title, moved.up) : undefined;
                  return (
                    <li key={job.id} className={`rounded-xl border bg-white ${on ? "border-indigo-300" : "border-slate-200 hover:border-slate-400"}`} data-ref="your-job">
                      <button onClick={() => setExpanded(on ? null : job.id)} aria-expanded={on} className="w-full h-14 px-4 flex items-center gap-3 text-left rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500">
                        <Pic src={job.companyLogo} alt="" referrerPolicy="no-referrer" className="w-7 h-7 rounded-md object-contain border border-slate-200 shrink-0" />
                        <span className="min-w-0 flex-1 truncate text-sm font-semibold text-slate-900">
                          {job.title} <span className="font-normal text-slate-500">· {job.companyName}</span>
                        </span>
                        {list.length > 0 && (
                          <span className="hidden sm:block shrink-0 text-xs text-slate-500">{all ? "Tests done" : `${doneCount} of ${list.length} tests done`}</span>
                        )}
                        {stage && stage !== "archived" ? (
                          <DoneLabel>{candidateStageLabel(stage)}</DoneLabel>
                        ) : (
                          <span className="shrink-0 h-6 px-2.5 inline-flex items-center rounded-full bg-slate-100 text-slate-600 text-[11px] font-semibold">
                            {stage ? "Application closed" : closed ? "Job closed" : "Not applied yet"}
                          </span>
                        )}
                        <ChevronDown className={`w-4 h-4 shrink-0 text-slate-400 transition-transform ${on ? "rotate-180" : ""}`} />
                      </button>
                      {on && (
                        <div className="px-4 pb-4 pt-1 space-y-4">
                          {news && (
                            <p className="text-sm text-slate-600">
                              {news.text}. {news.next}
                            </p>
                          )}
                          {stage !== "archived" && <StageSteps stage={stage} applied={applied} />}
                          {list.length > 0 && (
                      <ul className="divide-y divide-slate-100 border-t border-slate-100" aria-label="Tests">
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
                                <DoneLabel data-ref="job-test-done" />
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
                          )}
                          <button onClick={() => (setOpen(false), onOpenJob(job.id))} className="text-xs font-semibold text-indigo-700 hover:underline">
                            Open job page &rarr;
                          </button>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          </section>
        </div>
      )}
    </>
  );
};
