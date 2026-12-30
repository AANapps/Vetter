import { CANDIDATE_SCORES } from '../lib/features';
import { GuestDoneCard, LinkSteps, SubmittedCard } from './LinkSteps';
import React from 'react';
import { BackButton } from './BackButton';
import { Bot, Eye, GitFork, EyeOff, Globe, Link2, Pencil, Play, PlusCircle, Send, UsersRound } from 'lucide-react';
import { AiSpark } from './icons';
import { approveTest, awaitingApproval, hiddenOnItsOwn, saveLibraryVisibility, testHidden, toggleTestHidden, useLibraryVisibility } from '../lib/libraryVisibility';
import { AssessmentTest, Business, JobPosting, TEST_DIFFICULTIES, User, UserRole, timerOf, isJobSim, isPublic, levelName } from '../types';
import { RETAKE_DAYS, nextAttemptAt } from '../lib/results';
import { getLeaderboard, getSampleEntries, getTestStats } from '../lib/leaderboard';
import { TestLeaderboard, formatDuration } from './TestLeaderboard';
import { QUESTION_TYPE_LABELS, describeChecks } from '../lib/testRoles';
import { levelsOf } from '../lib/testLevels';
import { LevelPicker } from './LevelPicker';
import { TIER_BLURB } from '../lib/modules';
import { DemandBadge } from './DemandBadge';
import { demandFor, jobsUsing } from '../lib/demand';

interface TestPageProps {
  test: AssessmentTest;
  // Signed out (from a shared link): the three steps, always shown (user, 2026-12-30)
  // free: this one can be started without an account (src/lib/guestResult.ts)
  // onJoinDone: they finished this one already and its result waits for their account
  visitor?: { free?: boolean; onJoinDone?: () => void };
  // Signed in and a company sent it: when they submitted it, shown as a Submitted card in place of the rest
  submittedAt?: string;
  // The Corprax team: any test can be started at once, with no retake gap (an admin run, nothing saved)
  adminRun?: boolean;
  // Every test, to find this one's other levels
  tests: AssessmentTest[];
  candidates: User[];
  jobs: JobPosting[];
  viewerRole: UserRole;
  // The company looking, who can try their own tests as well as Corprax's
  viewerBusinessId?: string;
  // A company looking: opens a candidate's profile from the leaderboard, with the job their fit is for
  onOpenPerson?: (candidateId: string, jobId?: string) => void;
  currentCandidateId?: string;
  // The company whose link the candidate came from
  referredByCompany?: Business;
  // Companies and the Corprax team add the test to one of their jobs, then send it from there
  onSend?: () => void;
  // Companies: send it to their own staff (the team), inviting any who aren't on Corprax yet
  onSendToStaff?: () => void;
  // A job sim: copy it to change for a new process or software, and its workflow's agent analysis in Work
  onFork?: () => void;
  onAgentAnalysis?: () => void;
  // Companies: send it to candidates on Corprax, picked from a list
  onSendToCandidates?: () => void;
  // The send button's words: "Send to candidates" on the company's own test
  sendLabel?: string;
  // Companies take a copy of a Corprax module test to add their own questions to its areas and levels
  onCustomize?: () => void;
  // The company's own test: opens in the builder
  onEdit?: () => void;
  // The company's own test: opens in the test chat, to change by asking
  onEditWithAI?: () => void;
  // The company's own test: offered to the public library (the Corprax team approves it first), or taken back out
  onAskToPublish?: () => void;
  onWithdrawPublic?: () => void;
  onStartTest: (test: AssessmentTest) => void;
  onOpenJob?: (jobId: string) => void;
  onOpenTest: (testId: string) => void;
  onBack: () => void;
}


export const TestPage: React.FC<TestPageProps> = ({
  test,
  visitor,
  submittedAt,
  tests,
  candidates,
  jobs,
  viewerRole,
  viewerBusinessId,
  onOpenPerson,
  currentCandidateId,
  referredByCompany,
  onSend,
  onSendToStaff,
  onFork,
  onAgentAnalysis,
  onSendToCandidates,
  sendLabel,
  onCustomize,
  onEdit,
  onEditWithAI,
  onAskToPublish,
  onWithdrawPublic,
  onStartTest,
  onOpenJob,
  onOpenTest,
  onBack,
  adminRun,
}) => {
  const versions = levelsOf(test, tests);
  const leaderboard = getLeaderboard(test.id, candidates);
  const stats = getTestStats(test, candidates);
  const yourEntry = leaderboard.find((e) => e.candidate.id === currentCandidateId);
  // A library test can be taken once every RETAKE_DAYS days
  const you = candidates.find((c) => c.id === currentCandidateId);
  // The Corprax team can hide a library test from candidates and companies, or show it again (src/lib/libraryVisibility.ts)
  const visibility = useLibraryVisibility();
  const hiddenFromLibrary = testHidden(visibility, test);
  const waiting = awaitingApproval(visibility, test.familyId ?? test.id);
  // Hidden with its whole role or category, not on its own: that's changed in Admin panel > Library visibility
  const hiddenByRole = hiddenFromLibrary && !hiddenOnItsOwn(visibility, test.familyId ?? test.id);
  const retakeFrom = !adminRun && viewerRole === 'candidate' && you && isPublic(test) ? nextAttemptAt(you, test.id) : null;
  const usedByJobs = jobs.filter((j) => j.testIds.includes(test.id) && j.status === 'active');
  // Candidates take company tests through the jobs they're attached to, or the company's own link
  // Companies try Corprax's tests and their own (the Corprax team any test) as practice runs that aren't saved
  const canStart =
    adminRun ||
    (viewerRole === 'candidate'
      ? isPublic(test) || referredByCompany?.id === test.businessId
      : viewerRole === 'admin' || isPublic(test) || (!!viewerBusinessId && test.businessId === viewerBusinessId));

  const aspectName = (id: string) => test.aspects?.find((a) => a.id === id)?.name ?? id;
  const levelsAsked = TEST_DIFFICULTIES.filter((t) => test.questions.some((q) => q.tier === t));

  return (
    <div className="max-w-5xl mx-auto px-6 py-8 space-y-6">
      <BackButton onClick={onBack}>Back</BackButton>

      {visitor?.onJoinDone && <GuestDoneCard title={test.title} company={test.type === 'custom' ? test.companyName : referredByCompany?.name} onJoin={visitor.onJoinDone} />}
      {visitor && !visitor.onJoinDone && (
        <LinkSteps
          company={test.type === 'custom' ? test.companyName : referredByCompany?.name}
          tests={1}
          minutes={test.estimatedMinutes}
          free={visitor.free}
          note={isJobSim(test) ? 'Runs without the AI assistant and agents, which need an account.' : undefined}
        />
      )}
      {!visitor && submittedAt && referredByCompany && <SubmittedCard company={referredByCompany.name} when={submittedAt} />}

      {referredByCompany && !submittedAt && (
        <p className="px-4 py-3 bg-indigo-50 border border-indigo-200 rounded-xl text-xs text-indigo-900">
          <span className="font-semibold">{referredByCompany.name}</span> sent you this test. Your result will be shared with them.
        </p>
      )}

      {/* Overview */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-6 shadow-xs">
        {/* The test, then its actions; the actions wrap under it when there are more than fit beside it */}
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-2 max-w-2xl flex-1 min-w-[min(100%,420px)]">
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono uppercase tracking-wider">
              <span className="text-indigo-700 font-bold">{test.category}</span>
              <span className="text-slate-300">&middot;</span>
              <span className="text-slate-500">{levelName(test.difficulty)}</span>
              <span className="text-slate-300">&middot;</span>
              <span className="text-slate-500">{test.type === 'standard' ? 'Made by Corprax' : `Made by ${test.companyName}`}</span>
              {test.type === 'standard' && <DemandBadge demand={demandFor(test)} />}
              {jobsUsing(test, tests, jobs) > 0 && (
                <span className="text-slate-500 normal-case tracking-normal font-sans">
                  &middot; used by {jobsUsing(test, tests, jobs)} open {jobsUsing(test, tests, jobs) === 1 ? 'job' : 'jobs'} on Corprax
                </span>
              )}
            </div>
            <h1 className="text-xl font-bold text-slate-900 tracking-tight">{test.title}</h1>
            {versions.length > 1 && (
              <div className="pt-1">
                <LevelPicker
                  versions={versions}
                  selectedId={test.id}
                  onSelect={onOpenTest}
                  bestScores={
                    currentCandidateId
                      ? Object.fromEntries(
                          versions.map((v) => [v.id, getLeaderboard(v.id, candidates).find((e) => e.candidate.id === currentCandidateId)?.score])
                        )
                      : undefined
                  }
                />
              </div>
            )}
            <p className="text-sm text-slate-600 leading-relaxed">{test.description}</p>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              {test.skillsTested.map((s) => (
                <span key={s} className="text-[11px] px-2 py-0.5 bg-slate-50 border border-slate-200 rounded text-slate-600 font-mono">
                  {s}
                </span>
              ))}
            </div>
          </div>

          {onSendToCandidates && (
            <button
              onClick={onSendToCandidates}
              className="px-4 py-2.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors flex items-center gap-2 shadow-xs shrink-0 self-start"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Send to candidates</span>
            </button>
          )}
          {onSendToStaff && (
            <button
              onClick={onSendToStaff}
              className="px-4 py-2.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:border-indigo-400 rounded-lg transition-colors flex items-center gap-2 shrink-0 self-start"
            >
              <UsersRound className="w-3.5 h-3.5" />
              <span>Send to your staff</span>
            </button>
          )}
          {onSend && (
            <button
              onClick={onSend}
              className={`px-4 py-2.5 text-xs font-semibold rounded-lg transition-colors flex items-center gap-2 shrink-0 self-start ${
                onSendToCandidates ? 'text-slate-700 bg-white border border-slate-300 hover:border-indigo-400' : 'text-white bg-indigo-600 hover:bg-indigo-700 shadow-xs'
              }`}
            >
              <Link2 className="w-3.5 h-3.5" />
              <span>{sendLabel ?? 'Add to a job'}</span>
            </button>
          )}

          {onFork && (
            <button
              onClick={onFork}
              title="Copy this job simulation and change it for a new process or software. The original stays as it is."
              className="px-4 py-2.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:border-indigo-400 rounded-lg transition-colors flex items-center gap-2 shrink-0 self-start"
            >
              <GitFork className="w-3.5 h-3.5" />
              <span>Fork for a change</span>
            </button>
          )}
          {onAgentAnalysis && (
            <button
              onClick={onAgentAnalysis}
              title="Open this job as a workflow in Work and see which parts AI agents could take"
              className="px-4 py-2.5 text-xs font-semibold text-emerald-700 bg-white border border-emerald-300 hover:border-emerald-500 rounded-lg transition-colors flex items-center gap-2 shrink-0 self-start"
            >
              <Bot className="w-3.5 h-3.5" />
              <span>Agent analysis</span>
            </button>
          )}
          {onEditWithAI && (
            <button
              onClick={onEditWithAI}
              title="Change this test by telling Corprax what to change"
              className="px-4 py-2.5 text-xs font-semibold ai-pastel rounded-lg transition-colors flex items-center gap-2 shrink-0 self-start"
            >
              <AiSpark className="w-3.5 h-3.5" />
              <span>Edit with AI</span>
            </button>
          )}

          {viewerRole === 'admin' && waiting && (
            <button
              onClick={() => {
                if (!window.confirm(`Approve ${test.title}? Every company and candidate will see it in the library.`)) return;
                saveLibraryVisibility(approveTest(visibility, test.familyId ?? test.id)).catch(() => alert("Couldn't save the approval. Try again."));
              }}
              title="Only the Corprax team can see this test until it's approved"
              className="px-4 py-2.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-700 rounded-lg transition-colors flex items-center gap-2 shrink-0 self-start"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Approve for the library</span>
            </button>
          )}
          {viewerRole === 'admin' && !waiting && isPublic(test) && (
            <button
              disabled={hiddenByRole}
              onClick={() => {
                const id = test.familyId ?? test.id;
                saveLibraryVisibility(toggleTestHidden(visibility, id)).catch(() =>
                  alert("Couldn't save. Check the Firestore rules for settings/library are deployed.")
                );
              }}
              title={
                hiddenByRole
                  ? 'Hidden with its role or category: show it in Admin panel > Library visibility'
                  : hiddenFromLibrary
                  ? 'Hidden from candidates and companies. Click to show it in the library again'
                  : 'Shown to candidates and companies. Click to hide it from the library (it still opens from a job or a direct link)'
              }
              className={`px-4 py-2.5 text-xs font-semibold border rounded-lg transition-colors flex items-center gap-2 shrink-0 self-start disabled:opacity-60 ${
                hiddenFromLibrary ? 'text-slate-600 bg-slate-100 border-slate-300 hover:bg-slate-200' : 'text-slate-700 bg-white border-slate-200 hover:border-slate-400'
              }`}
            >
              {hiddenFromLibrary ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              <span>{hiddenByRole ? 'Hidden with its role' : hiddenFromLibrary ? 'Hidden: show' : 'Hide from library'}</span>
            </button>
          )}

          {onEdit && (
            <button
              onClick={onEdit}
              title="Edit this test by hand"
              className="px-4 py-2.5 text-xs font-semibold text-indigo-700 bg-white border border-indigo-200 hover:border-indigo-400 rounded-lg transition-colors flex items-center gap-2 shrink-0 self-start"
            >
              <Pencil className="w-3.5 h-3.5" />
              <span>{onEditWithAI ? 'Edit by hand' : 'Edit'}</span>
            </button>
          )}

          {onCustomize && (
            <button
              onClick={onCustomize}
              title="Opens a copy in the builder to change as you like; saving it makes a new test of your own, and this one stays as it is"
              className="px-4 py-2.5 text-xs font-semibold text-indigo-700 bg-white border border-indigo-200 hover:border-indigo-400 rounded-lg transition-colors flex items-center gap-2 shrink-0 self-start"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              <span>Use as a template</span>
            </button>
          )}

          {canStart && retakeFrom && (
            <span
              className="px-4 py-2.5 text-xs font-semibold text-slate-500 bg-slate-100 rounded-lg flex items-center gap-2 shrink-0 self-start"
              title={`Each library test can be taken once every ${RETAKE_DAYS} days`}
            >
              Retake from {retakeFrom.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
            </span>
          )}
          {canStart && !retakeFrom && !visitor?.onJoinDone && (
            <button
              onClick={() => onStartTest(test)}
              className="px-4 py-2.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors flex items-center gap-2 shadow-xs shrink-0 self-start"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>
                {viewerRole !== 'candidate' ? 'Try' : yourEntry ? 'Take again:' : 'Start'} {levelName(test.difficulty)} test
              </span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 md:grid-cols-3 gap-6 pt-6 border-t border-slate-200">
          <div>
            <div className="text-xs text-slate-500">Candidates ranked</div>
            <div className="text-2xl font-bold text-slate-900 font-mono tabular-nums">{stats.candidatesRanked}</div>
          </div>
          {(CANDIDATE_SCORES || viewerRole !== 'candidate') && (
          <div>
            <div className="text-xs text-slate-500">Average score</div>
            <div className="text-2xl font-bold text-slate-900 font-mono tabular-nums">
              {stats.averageScore}
              <span className="text-xs text-slate-400 font-normal">/100</span>
            </div>
          </div>
          )}
          <div>
            <div className="text-xs text-slate-500">{viewerRole === 'candidate' ? (CANDIDATE_SCORES ? 'Your best' : 'You') : 'Top score'}</div>
            <div className="text-2xl font-bold text-indigo-700 font-mono tabular-nums">
              {viewerRole === 'candidate' ? (yourEntry ? (CANDIDATE_SCORES ? `#${yourEntry.rank} · ${yourEntry.score}` : 'Taken') : '—') : stats.topScore}
            </div>
          </div>
        </div>
      </div>

      <TestLeaderboard
        samples={getSampleEntries(test.id, candidates)}
        entries={leaderboard}
        currentCandidateId={currentCandidateId}
        onTakeTest={canStart && !retakeFrom && !visitor?.onJoinDone && viewerRole === 'candidate' ? () => onStartTest(test) : undefined}
        testId={test.id}
        // A company sees each candidate's fit for its own jobs
        companyJobs={viewerRole === 'recruiter' && viewerBusinessId ? jobs.filter((j) => j.businessId === viewerBusinessId) : []}
        onOpenPerson={onOpenPerson}
        showScores={viewerRole !== 'candidate'}
      />

      {/* Module tests: the core areas every level covers, and what this level adds */}
      {test.aspects && test.questions.some((q) => q.aspect) && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4 shadow-xs">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-base font-bold text-slate-900">What it covers</h2>
            <p className="text-xs text-slate-500">{TIER_BLURB[test.difficulty]}. Every level mixes multiple choice, drag and drop, select-all, written answers and hands-on work.</p>
          </div>
          <div className="overflow-x-auto -mx-2">
            <table className="w-full text-xs min-w-[520px]">
              <thead>
                <tr className="text-left text-[10px] font-mono uppercase tracking-wider text-slate-400">
                  <th className="font-semibold px-2 py-1.5">Area</th>
                  {levelsAsked.map((t) => (
                    <th key={t} className="font-semibold px-2 py-1.5 text-center">
                      {t}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {test.aspects.map((a) => (
                  <tr key={a.id}>
                    <td className="px-2 py-2 align-top">
                      <div className="font-semibold text-slate-900">{a.name}</div>
                      <div className="text-[11px] text-slate-500">{a.summary}</div>
                    </td>
                    {levelsAsked.map((t) => {
                      const n = test.questions.filter((q) => q.aspect === a.id && q.tier === t).length;
                      return (
                        <td key={t} className="px-2 py-2 text-center align-top font-mono tabular-nums text-slate-700">
                          {n || <span className="text-slate-300">–</span>}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* What's in the test */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="md:col-span-2 bg-white border border-slate-200 rounded-xl p-6 space-y-4 shadow-xs">
          <h2 className="text-base font-bold text-slate-900">Tasks</h2>
          <ol className="divide-y divide-slate-100">
            {test.questions.map((q, i) => (
              <li key={q.id} className="py-3 flex items-center justify-between gap-4 text-xs">
                <div className="min-w-0">
                  <div className="font-semibold text-slate-900">
                    {i + 1}. {q.title}
                  </div>
                  <div className="text-slate-500 font-mono text-[11px] mt-0.5">
                    {QUESTION_TYPE_LABELS[q.type]} &middot; {describeChecks(q)}
                  </div>
                  {q.aspect && (
                    <div className="mt-1 flex flex-wrap gap-1.5 text-[10px]">
                      <span className="px-1.5 py-px rounded bg-slate-100 text-slate-600">{aspectName(q.aspect)}</span>
                      {q.tier && <span className="px-1.5 py-px rounded bg-indigo-50 text-indigo-700">{q.tier}</span>}
                    </div>
                  )}
                </div>
                <div className="text-right font-mono text-[11px] text-slate-500 shrink-0">
                  <div>{q.weight}% of the result</div>
                  <div>~{q.timeLimitMinutes} min</div>
                </div>
              </li>
            ))}
          </ol>
        </div>

        {onAskToPublish && onWithdrawPublic && <PublicLibraryCard test={test} onAsk={onAskToPublish} onWithdraw={onWithdrawPublic} />}

        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3 shadow-xs text-xs">
          <h2 className="text-base font-bold text-slate-900">Details</h2>
          <dl className="space-y-2">
            <div className="flex justify-between gap-2">
              <dt className="text-slate-500">Time limit</dt>
              <dd className="font-mono text-slate-800">{timerOf(test) === null ? 'None' : `${timerOf(test)} min`}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-slate-500">Tasks</dt>
              <dd className="font-mono text-slate-800">{test.questions.length}</dd>
            </div>
            {yourEntry && (
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">Your best time</dt>
                <dd className="font-mono text-slate-800">{formatDuration(yourEntry.durationSeconds)}</dd>
              </div>
            )}
          </dl>
          {usedByJobs.length > 0 && (
            <div className="pt-3 border-t border-slate-200 space-y-1.5">
              <div className="font-semibold text-slate-900">Required by</div>
              {usedByJobs.map((j) => (
                <div key={j.id} className="text-slate-600">
                  {onOpenJob ? (
                    <button onClick={() => onOpenJob(j.id)} className="hover:text-indigo-700 hover:underline text-left">
                      {j.title}
                    </button>
                  ) : (
                    j.title
                  )}{' '}
                  <span className="text-slate-400">&middot; {j.companyName}</span>
                </div>
              ))}
            </div>
          )}
          {test.type === 'custom' && viewerRole === 'candidate' && !canStart && (
            <p className="pt-3 border-t border-slate-200 text-slate-500">
              {test.companyName} sets this test for its own jobs. Take it from the Job Board when you apply.
            </p>
          )}
        </div>
      </div>
    </div>
  );
};

// The owner's view of the test's place in the public library, and the one thing to do about it
const PublicLibraryCard: React.FC<{ test: AssessmentTest; onAsk: () => void; onWithdraw: () => void }> = ({ test, onAsk, onWithdraw }) => {
  const status = test.publicStatus;
  return (
    <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3 shadow-xs text-xs">
      <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
        <Globe className="w-4 h-4 text-indigo-600" />
        Public library
      </h2>
      <p className="text-slate-600 leading-relaxed">
        {status === 'approved'
          ? 'Public: other companies can add it to their jobs and any candidate can take it, credited to you. Changing it sends it back to Corprax to approve again.'
          : status === 'pending'
          ? 'Waiting for Corprax to check it. Once approved, other companies can use it and candidates can take it.'
          : status === 'rejected'
          ? 'Corprax didn\'t approve it for the public library.'
          : 'Only your company can use it. Share it and, once Corprax has checked it, other companies can add it to their jobs and any candidate can take it.'}
      </p>
      {status === 'rejected' && test.publicNote && <p className="p-2.5 rounded-lg bg-indigo-50 text-slate-800">{test.publicNote}</p>}
      {status === 'approved' || status === 'pending' ? (
        <button onClick={onWithdraw} className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:border-indigo-400 rounded-lg">
          {status === 'pending' ? 'Cancel the request' : 'Take it out of the library'}
        </button>
      ) : (
        <button onClick={onAsk} className="px-3 py-1.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg flex items-center gap-1.5">
          <Globe className="w-3.5 h-3.5" />
          {status === 'rejected' ? 'Ask again' : 'Share in the public library'}
        </button>
      )}
    </div>
  );
};
