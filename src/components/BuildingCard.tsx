import React, { useEffect, useState } from "react";
import { Check, Cog, Hammer } from "lucide-react";
import type { BuildStep } from "../lib/testChat";

// Shown in the creator's preview while Corprax builds: a cog turning, then a hammer knocking, then the tabs of the test
// settling into place, round and round, with what it's doing right now underneath
// One step (writing a simulation's page) can take minutes, so how long it's been going shows beside it, and a line
// under the checklist keeps changing to say what's being made within that step

// What's going on inside each step, a line at a time (by the checklist's step ids, src/lib/testChat.ts)
const TICKER: Record<string, string[]> = {
  research: ["Reading up on how the job is really done", "Looking up the software's screens and settings", "Checking the terms people in the job use", "Noting the edge cases that trip people up"],
  plan: ["Weighing what matters most in the role", "Sizing each part to the time", "Matching tasks to the job description"],
  world: ["Casting the colleagues for the day", "Filling the spreadsheet with realistic rows", "Planting the issues to spot", "Writing the intranet pages", "Calculating the month's figures", "Setting up the desktop", "Naming the files on the desktop"],
  apps: ["Prototyping the app's main screen", "Wiring up the buttons and menus", "Loading the day's records into the app", "Matching the real product's layout", "Opening the app out of sight to test it", "Fixing a screen that didn't load"],
  script: ["Drafting the manager's first email", "Timing when each email lands", "Writing who replies, and what they say", "Deciding how each task is marked", "Writing each part's brief", "Linking the emails to the data"],
  write: ["Writing the scenarios", "Calculating the figures in each question", "Choosing believable wrong answers", "Writing the model answers", "Checking the wording is clear"],
  spec: ["Comparing the simulation with the real job", "Checking each step is in the right order", "Removing anything the role wouldn't do"],
  build: ["Prototyping the app's screens", "Wiring up the controls", "Drawing the layout", "Filling it with realistic data", "Testing every button works", "Fixing anything that didn't respond"],
  check: ["Calculating every answer from the data", "Making sure nothing passes before they start", "Checking every email address is real", "Fixing a check that couldn't be marked", "Re-running the marks"],
  read: ["Reading your message", "Checking the apps load", "Working out what to change"],
};
const FALLBACK = ["Prototyping the simulation", "Calculating the figures", "Fixing the details", "Wiring the apps together", "Checking the marks"];

// Each line in turn, every couple of seconds, fading in
const Ticker: React.FC<{ stepId?: string }> = ({ stepId }) => {
  const lines = (stepId && TICKER[stepId]) || FALLBACK;
  const [i, setI] = useState(0);
  useEffect(() => {
    setI(0);
    const t = setInterval(() => setI((n) => n + 1), 2400);
    return () => clearInterval(t);
  }, [stepId]);
  const line = lines[i % lines.length];
  return (
    <p className="mt-4 h-5 text-xs text-indigo-600 font-medium" aria-hidden>
      <span key={`${stepId}-${i}`} className="build-ticker inline-block">
        {line}
        <span className="build-dots" />
      </span>
    </p>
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
        <div className="mt-3 h-1 w-full rounded-full bg-slate-100 overflow-hidden">
          <span className="build-bar block h-full w-1/3 rounded-full bg-indigo-500" />
        </div>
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
        {!compact && <Ticker stepId={steps?.find((step) => step.status === "doing")?.id} />}
      </div>
    </div>
  );
};
