import React, { useEffect, useState } from "react";
import { Check, Cog, Hammer } from "lucide-react";
import type { BuildStep } from "../lib/testChat";

// Shown in the creator's preview while Corprax builds: a cog turning, then a hammer knocking, then the tabs of the test
// settling into place, round and round, with what it's doing right now underneath
// One step (writing a simulation's page) can take minutes, so how long it's been going shows beside it, and a progress
// bar under the checklist keeps moving

// Words for the wait, in the spirit of Claude's own, one every few seconds beside the progress
const WORDS = ["Discombobulating", "Doodle-daddling", "Noodling", "Tinkering", "Percolating", "Fiddle-faddling", "Whirring", "Cogitating", "Conjuring", "Brewing", "Finagling", "Puttering", "Hammering", "Wrangling", "Clattering", "Mulling", "Jiggery-pokering", "Whittling", "Kerfuffling", "Assembling"];

// Progress: steps done, plus the step under way creeping towards (never reaching) its end, so long steps still move
const Progress: React.FC<{ steps: BuildStep[] }> = ({ steps }) => {
  const at = steps.findIndex((step) => step.status === "doing");
  const done = steps.filter((step) => step.status === "done").length;
  const [since, setSince] = useState(() => Date.now());
  const [now, setNow] = useState(() => Date.now());
  const [word, setWord] = useState(() => Math.floor(Math.random() * WORDS.length));
  useEffect(() => setSince(Date.now()), [at]);
  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), 500);
    const words = setInterval(() => setWord((w) => (w + 1 + Math.floor(Math.random() * 3)) % WORDS.length), 3200);
    return () => (clearInterval(tick), clearInterval(words));
  }, []);
  const part = at >= 0 ? 0.92 * (1 - Math.exp(-(now - since) / 45000)) : 0;
  const pct = Math.min(99, Math.round(((done + part) / steps.length) * 100));
  return (
    <div className="mt-4 w-full">
      <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Build progress">
        <span className="block h-full rounded-full bg-indigo-500 transition-[width] duration-500 ease-out" style={{ width: `${Math.max(3, pct)}%` }} />
      </div>
      <div className="mt-2 flex items-center justify-between text-xs">
        <span key={word} className="build-word text-slate-500">{WORDS[word]}…</span>
        <span className="text-slate-400 tabular-nums">{pct}%</span>
      </div>
    </div>
  );
};

export const BuildingCard: React.FC<{
  title: string;
  stage: string;
  compact?: boolean;
  // The build's major steps: grey until done, then ticked in purple; the one under way spins
  steps?: BuildStep[];
}> = ({ title, stage, compact, steps }) => {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const clock = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(clock);
  }, []);
  return (
    <div
      role="status"
      aria-live="polite"
      className={`bg-white border border-slate-200 rounded-2xl shadow-sm ${compact ? "p-4 flex items-center gap-4" : "p-6 w-full max-w-sm flex flex-col items-center text-center gap-4"}`}
    >
      <div
        className={`build-stage relative shrink-0 rounded-xl bg-indigo-50 ${compact ? "w-14 h-14" : "w-20 h-20"}`}
        aria-hidden
      >
        {/* 1. The cog */}
        <span className="build-phase build-phase-1 absolute inset-0 flex items-center justify-center">
          <Cog
            className={`build-cog text-indigo-600 ${compact ? "w-7 h-7" : "w-10 h-10"}`}
            strokeWidth={1.75}
          />
        </span>
        {/* 2. The hammer, striking the bar under it */}
        <span className="build-phase build-phase-2 absolute inset-0 flex items-center justify-center">
          <span className="relative">
            <Hammer
              className={`build-hammer text-indigo-600 ${compact ? "w-7 h-7" : "w-10 h-10"}`}
              strokeWidth={1.75}
            />
            <span className="build-strike absolute -bottom-1.5 left-0 right-0 h-0.5 rounded-full bg-indigo-300" />
          </span>
        </span>
        {/* 3. Tabs finding their sizes */}
        <span className="build-phase build-phase-3 absolute inset-0 flex flex-col justify-center gap-1.5 px-3">
          <span className="flex gap-1">
            <span className="build-tab build-tab-a h-2 rounded-sm bg-indigo-500" />
            <span className="build-tab build-tab-b h-2 rounded-sm bg-indigo-300" />
            <span className="build-tab build-tab-c h-2 rounded-sm bg-indigo-200" />
          </span>
          <span className="h-1 w-full rounded-sm bg-indigo-200" />
          <span className="build-tab-line h-1 rounded-sm bg-indigo-200" />
        </span>
      </div>
      <div className={`min-w-0 ${compact ? "flex-1" : "w-full"}`}>
        <p className="text-sm font-semibold text-slate-900">{title}</p>
        <p
          className={`mt-0.5 text-xs text-slate-500 ${compact ? "truncate" : "leading-relaxed"}`}
          title={stage}
        >
          {stage || "Starting…"}
          {seconds >= 5 && (
            <span className="ml-1.5 text-slate-400 tabular-nums">
              {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}
            </span>
          )}
        </p>
        {(compact || !steps?.length) && (
          <div className="mt-3 h-1 w-full rounded-full bg-slate-100 overflow-hidden">
            <span className="build-bar block h-full w-1/3 rounded-full bg-indigo-500" />
          </div>
        )}
        {!compact && !!steps?.length && (
          <ul className="mt-4 w-full space-y-2 text-left" aria-label="What Corprax is doing">
            {steps.map((step) => (
              <li key={step.id} className="flex items-start gap-2.5 text-[13px] leading-snug">
                {step.status === "done" ? (
                  <span className="mt-px w-4 h-4 shrink-0 rounded bg-violet-600 flex items-center justify-center">
                    <Check className="w-3 h-3 text-white" strokeWidth={3} />
                  </span>
                ) : step.status === "doing" ? (
                  <span className="mt-px w-4 h-4 shrink-0 rounded-full border-2 border-violet-200 border-t-violet-600 animate-spin" />
                ) : (
                  <span className="mt-px w-4 h-4 shrink-0 rounded border-2 border-slate-300" />
                )}
                <span
                  className={
                    step.status === "done"
                      ? "text-violet-700 font-medium"
                      : step.status === "doing"
                        ? "text-slate-900 font-semibold"
                        : "text-slate-400"
                  }
                >
                  {step.label}
                  <span className="sr-only">{step.status === "done" ? " (done)" : step.status === "doing" ? " (in progress)" : " (to do)"}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
        {!compact && !!steps?.length && <Progress steps={steps} />}
      </div>
    </div>
  );
};
