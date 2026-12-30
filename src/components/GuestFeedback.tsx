import React from 'react';
import { ArrowRight, Monitor } from 'lucide-react';
import type { AssessmentTest } from '../types';
import type { AnswerRecord } from '../lib/submissions';
import { feedbackFrom } from '../lib/guestResult';
import { DoneMark } from './icons';

/**
 * Just signed up after a test taken without an account: their feedback on it, then one next step, the job simulation
 * for that job, and the jobs after it (user, 2026-12-30).
 */
export const GuestFeedback: React.FC<{ title: string; answers?: AnswerRecord[]; next?: AssessmentTest; onNext: () => void; onJobs: () => void; onClose: () => void }> = ({ title, answers, next, onNext, onJobs, onClose }) => {
  const { well, work } = feedbackFrom(answers ?? []);
  const list = (items: { title: string; text: string }[], none: string) =>
    items.length ? (
      <ul className="space-y-1 text-xs text-slate-700 list-disc pl-4">
        {items.map((x, i) => (
          <li key={i}>
            <span className="font-semibold">{x.title}:</span> {x.text}
          </li>
        ))}
      </ul>
    ) : (
      <p className="text-xs text-slate-700">{none}</p>
    );
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="guest-feedback-title" data-ref="guest-feedback">
      <div className="bg-white border border-slate-200 rounded-2xl max-w-lg w-full max-h-[calc(100dvh-2rem)] overflow-y-auto overscroll-contain p-6 space-y-5 shadow-2xl">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 shrink-0 rounded-full bg-emerald-500 flex items-center justify-center text-white">
            <DoneMark className="w-6 h-6" />
          </div>
          <div>
            <h2 id="guest-feedback-title" className="text-lg font-bold text-slate-900">
              Your feedback
            </h2>
            <p className="text-xs text-slate-500">{title}. The result is saved to your profile.</p>
          </div>
        </div>
        {answers?.length ? (
          <div className="space-y-3">
            <div className="p-3.5 rounded-lg bg-emerald-50/70 border border-emerald-100">
              <h3 className="text-xs font-bold mb-1.5 text-emerald-800">What went well</h3>
              {list(well, 'You finished it: that’s the first step. The points below are the ones to work on.')}
            </div>
            <div className="p-3.5 rounded-lg bg-amber-50/70 border border-amber-100">
              <h3 className="text-xs font-bold mb-1.5 text-amber-800">What to work on</h3>
              {list(work, 'Nothing stood out: every task met what was asked.')}
            </div>
          </div>
        ) : (
          <p className="text-sm text-slate-600">Your browser didn’t have room to keep the feedback, but the result itself is saved.</p>
        )}
        {next && (
          <section className="rounded-xl border border-slate-200 p-4 space-y-3">
            <div className="flex items-start gap-3">
              <Monitor className="w-5 h-5 mt-0.5 shrink-0 text-indigo-600" aria-hidden="true" />
              <div>
                <h3 className="text-sm font-bold text-slate-900">Next: {next.title}</h3>
                <p className="text-xs text-slate-500">A working day in the role, about {next.estimatedMinutes} min. The strongest proof you can do the job.</p>
              </div>
            </div>
            <button onClick={onNext} className="w-full h-10 inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold">
              See the job simulation
              <ArrowRight className="w-4 h-4" />
            </button>
          </section>
        )}
        <div className="flex gap-3">
          <button onClick={onJobs} className="flex-1 h-10 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold">
            See jobs
          </button>
          <button onClick={onClose} className="flex-1 h-10 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold">
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
