import { CANDIDATE_SCORES } from '../lib/features';
import React, { useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, ChevronRight, Search, Users, X } from 'lucide-react';
import { TrophyMarkPlain } from './icons';
import { AssessmentTest, JobPosting, User, isPublic, levelName } from '../types';
import { calculateCandidateJobMatch } from '../lib/matchingAlgorithm';
import { jobTestProgress } from '../lib/jobTests';
import { jobForTest } from '../lib/fitReasons';
import { FitFor } from './FitFor';
import { getLeaderboard, getTestStats } from '../lib/leaderboard';
import { isMainVersion } from '../lib/testLevels';
import { LeaderboardTable } from './LeaderboardTable';
import { RankDisc } from './RankDisc';

type Board = { test: AssessmentTest; entries: ReturnType<typeof getLeaderboard> };

// Ranked: every public test's leaderboard. On the left, every test, most taken first, with how many candidates have
// taken it; "All leaderboards" at the top is the collated view, every ranked test as a card with its top three. Picking
// a test (from the list or a card) shows its whole leaderboard
export const RankedPage: React.FC<{
  tests: AssessmentTest[];
  allCandidates: User[];
  viewerId: string;
  onOpenTest: (testId: string) => void;
  // A company looking: its jobs, for each candidate's fit, and opening a profile from a name (with that job)
  companyJobs?: JobPosting[];
  onOpenPerson?: (candidateId: string, jobId?: string) => void;
  // Scores show for companies; candidates see names in order. Anyone can open a profile
  showScores?: boolean;
}> = ({ tests, allCandidates, viewerId, onOpenTest, companyJobs = [], onOpenPerson, showScores = CANDIDATE_SCORES }) => {
  // Every public test, taken or not, most taken first
  const boards: Board[] = useMemo(
    () =>
      tests
        .filter((t) => isPublic(t) && isMainVersion(t))
        .map((test) => ({ test, entries: getLeaderboard(test.id, allCandidates) }))
        .sort((a, b) => b.entries.length - a.entries.length || a.test.title.localeCompare(b.test.title)),
    [tests, allCandidates]
  );
  const [allOpen, setAllOpen] = useState(false);
  const [search, setSearch] = useState('');
  // null: the collated view of every leaderboard
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const q = search.trim().toLowerCase();
  const shown = q ? boards.filter((b) => `${b.test.title} ${b.test.category}`.toLowerCase().includes(q)) : boards;
  const ranked = shown.filter((b) => b.entries.length > 0);
  const open = shown.filter((b) => b.entries.length === 0);
  const board = selectedId ? boards.find((b) => b.test.id === selectedId) : undefined;
  const pick = (id: string | null) => {
    setSelectedId(id);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // The same rows as the Tests page's categories
  const listItem = (key: string, active: boolean, onClick: () => void, title: string, count: number | null) => (
    <button
      key={key}
      onClick={onClick}
      aria-current={active ? 'true' : undefined}
      className={`shrink-0 w-full min-h-9 px-3 py-1.5 rounded-lg text-sm text-left flex items-center justify-between gap-3 transition-colors ${
        active ? 'bg-indigo-50 text-indigo-800 font-semibold' : 'text-slate-700 hover:bg-slate-100'
      }`}
    >
      <span className="inline-flex items-center gap-2 min-w-0">
        {key === 'all' && <TrophyMarkPlain className="w-4 h-4" />}
        <span className="truncate" title={title}>{title}</span>
      </span>
      {count !== null && (
        <span className="text-xs tabular-nums text-slate-400" title={`${count} ${count === 1 ? 'candidate has' : 'candidates have'} taken it`}>
          {count}
        </span>
      )}
    </button>
  );

  // The Tests page's look (user, 2026-12-30): its search bar on top, its side list, its frosted cards
  return (
    <div className="max-w-7xl mx-auto px-6 py-8">
      <div className="tl-aurora space-y-6">
      <h1 className="sr-only">Leaderboards</h1>
      <div className="tl-glass !rounded-full relative max-w-2xl mx-auto">
        <Search className="w-5 h-5 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
        <input
          value={search}
          onChange={(e) => (setSearch(e.target.value), setSelectedId(null))}
          placeholder="Search leaderboards"
          aria-label="Search leaderboards"
          className="w-full h-12 pl-12 pr-10 rounded-full bg-transparent text-sm placeholder:text-slate-400 focus:outline-none"
        />
        {search && (
          <button onClick={() => setSearch('')} aria-label="Clear search" className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700">
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[15rem_minmax(0,1fr)] gap-6 items-start">
        {/* Every test, most taken first */}
        <nav aria-label="Leaderboards" className="min-w-0 tl-glass p-2 flex flex-col gap-1 overflow-y-auto max-h-[16rem] lg:max-h-[calc(100vh-7rem)] lg:sticky lg:top-20">
          {listItem('all', selectedId === null, () => pick(null), 'All leaderboards', null)}
          <span className="px-3 pt-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">Most taken first</span>
          {shown.map((b) => listItem(b.test.id, b.test.id === selectedId, () => pick(b.test.id), b.test.title, b.entries.length))}
          {shown.length === 0 && <p className="px-3 py-4 text-xs text-slate-500">No test matches.</p>}
        </nav>

        <div className="min-w-0">
          {board ? (
            <TestBoard board={board} allCandidates={allCandidates} viewerId={viewerId} onOpenTest={onOpenTest} onBack={() => pick(null)} companyJobs={companyJobs} onOpenPerson={onOpenPerson} showScores={showScores} />
          ) : boards.length === 0 ? (
            <p className="tl-glass p-10 text-center text-sm text-slate-500">No tests in this sector yet.</p>
          ) : shown.length === 0 ? (
            <p className="tl-glass p-10 text-center text-sm text-slate-500">No leaderboards match. Try another search.</p>
          ) : (
            // The collated view: every ranked test as a card with its top three, most taken first
            <div className="space-y-8">
            {ranked.length > 0 && (
            <section className="space-y-4">
            <div>
              <h2 className="text-lg font-semibold tracking-tight text-slate-900">Leaderboards ({ranked.length})</h2>
              <p className="text-sm text-slate-500">Everyone who has taken each test, best first.</p>
            </div>
            <ol className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {ranked.map((b, i) => (
                <li key={b.test.id} className="min-w-0">
                  {/* The card opens the board; a name in it opens that person's profile instead */}
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => pick(b.test.id)}
                    onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), pick(b.test.id))}
                    className="w-full h-full text-left tl-glass tl-card p-5 flex flex-col gap-3 group cursor-pointer"
                  >
                    <div className="w-full flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-[15px] font-semibold leading-snug text-slate-900 line-clamp-2 group-hover:text-indigo-700">{b.test.title}</div>
                        <div className="text-[11px] text-slate-500 truncate">
                          {b.test.category} · {levelName(b.test.difficulty)}
                        </div>
                      </div>
                      <span className="shrink-0 text-[11px] font-mono text-slate-400">#{i + 1}</span>
                    </div>
                    {/* The top three, padded with the open place and not yet ranked when fewer have taken it */}
                    <div className="w-[calc(100%+2.5rem)] -mx-5 flex-1" onClick={(e) => (e.target as HTMLElement).closest('button') && e.stopPropagation()}>
                      <LeaderboardTable entries={b.entries.slice(0, 3)} viewerId={viewerId} slots={3} variant="compact" bare showScores={showScores} onOpenPerson={onOpenPerson} />
                    </div>
                    <div className="w-full flex items-center justify-between gap-2 text-[11px] text-slate-500 border-t border-slate-900/5 pt-3">
                      <span className="inline-flex items-center gap-1">
                        <Users className="w-3.5 h-3.5" />
                        {b.entries.length} {b.entries.length === 1 ? 'candidate' : 'candidates'}
                      </span>
                      <span className="inline-flex items-center gap-0.5 font-semibold text-indigo-700">
                        Full leaderboard
                        <ChevronRight className="w-3.5 h-3.5" />
                      </span>
                    </div>
                  </div>
                </li>
              ))}
            </ol>
            </section>
            )}
            {/* The tests nobody has taken yet: first place is there for the taking */}
            {open.length > 0 && (
              <section data-ref="open-boards">
                <h2 className="text-lg font-semibold tracking-tight text-slate-900">Be the first to rank</h2>
                <p className="text-sm text-slate-500 mb-4">Nobody has taken these yet. First place is open.</p>
                <ul className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                  {(allOpen ? open : open.slice(0, 9)).map((b) => (
                    <li key={b.test.id} className="min-w-0">
                      <button onClick={() => onOpenTest(b.test.id)} className="w-full h-full text-left flex items-center gap-3 p-4 tl-glass tl-card group">
                        <RankDisc rank={1} size="md" />
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-semibold text-slate-900 group-hover:text-indigo-700 line-clamp-2">{b.test.title}</span>
                          <span className="block text-[11px] text-slate-500 truncate">{b.test.category} · {levelName(b.test.difficulty)}</span>
                        </span>
                        <ArrowRight className="w-4 h-4 shrink-0 text-indigo-600" />
                      </button>
                    </li>
                  ))}
                </ul>
                {open.length > 9 && (
                  <button onClick={() => setAllOpen(!allOpen)} aria-expanded={allOpen} className="mt-4 tl-ghost h-8 px-3.5 rounded-full text-xs font-semibold">
                    {allOpen ? 'Show fewer' : `Show all ${open.length}`}
                  </button>
                )}
              </section>
            )}
            </div>
          )}
        </div>
      </div>
      </div>
    </div>
  );
};

// One test's whole leaderboard: its figures, then every candidate as a square card
const TestBoard: React.FC<{
  board: Board;
  allCandidates: User[];
  viewerId: string;
  onOpenTest: (testId: string) => void;
  onBack: () => void;
  companyJobs: JobPosting[];
  onOpenPerson?: (candidateId: string, jobId?: string) => void;
  showScores: boolean;
}> = ({ board, allCandidates, viewerId, onOpenTest, onBack, companyJobs, onOpenPerson, showScores }) => {
  const [pickedJob, setPickedJob] = useState<string | null>(null);
  const fitJob = companyJobs.find((j) => j.id === pickedJob) ?? jobForTest(companyJobs, board.test.id);
  const stats = getTestStats(board.test, allCandidates);
  const yours = board.entries.find((e) => e.candidate.id === viewerId);
  return (
    <div className="space-y-4">
      <button onClick={onBack} className="tl-pill inline-flex items-center gap-1.5 h-8 px-3 rounded-full text-xs font-semibold text-slate-600 hover:text-slate-900">
        <ArrowLeft className="w-3.5 h-3.5" />
        All leaderboards
      </button>
      <div className="tl-glass p-6 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-2xl font-semibold tracking-tight text-slate-900">{board.test.title}</h2>
          <p className="text-xs text-slate-500">
            {board.test.category} · {levelName(board.test.difficulty)}
          </p>
        </div>
        <button
          onClick={() => onOpenTest(board.test.id)}
          className="tl-primary h-9 px-4 text-sm font-semibold rounded-full flex items-center gap-1.5"
        >
          {yours ? (CANDIDATE_SCORES ? 'Improve your rank' : 'Take it again') : 'Take this test'}
          <ArrowRight className="w-4 h-4" />
        </button>
        {board.entries.length > 0 && (
          <dl className="w-full grid grid-cols-3 gap-2">
            {(showScores
              ? [
                  ['Ranked', stats.candidatesRanked],
                  ['Top score', stats.topScore],
                  ['Average', stats.averageScore],
                ]
              : [['Ranked', stats.candidatesRanked]]
            ).map(([label, value]) => (
              <div key={label} className="rounded-lg bg-slate-900/[0.03] px-3 py-2">
                <dt className="text-[11px] text-slate-500">{label}</dt>
                <dd className="text-lg font-bold font-mono tabular-nums text-slate-900">{value}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>
      {fitJob && (
        <div className="flex justify-end">
          <FitFor jobs={companyJobs} job={fitJob} onPick={setPickedJob} />
        </div>
      )}
      <RankTable
        key={board.test.id}
        board={board}
        viewerId={viewerId}
        showScores={showScores}
        onClaim={() => onOpenTest(board.test.id)}
        {...(fitJob && { fitOf: (c: User) => (jobTestProgress(fitJob, c).done ? calculateCandidateJobMatch(c, fitJob).overallFitPercentage : undefined) })}
        {...(onOpenPerson && { onOpenPerson: (id: string) => onOpenPerson(id, fitJob?.id) })}
      />
    </div>
  );
};

const TOP_COUNT = 10;
// A short board is padded to this many places: the next one open to claim, the rest not yet ranked
const SLOTS = 5;

// One test's leaderboard as a table: only the top ten. A viewer ranked below them sees their own place underneath, in
// the same format (e.g. #45)
const RankTable: React.FC<{ board: Board; viewerId: string; onClaim: () => void; fitOf?: (c: User) => number | undefined; onOpenPerson?: (id: string) => void; showScores: boolean }> = ({ board, viewerId, onClaim, fitOf, onOpenPerson, showScores }) => {
  const yours = board.entries.find((e) => e.candidate.id === viewerId);
  return (
    <div className="tl-glass overflow-hidden">
      <LeaderboardTable
        entries={board.entries.slice(0, TOP_COUNT)}
        viewerId={viewerId}
        slots={SLOTS}
        pinned={yours}
        onClaim={onClaim}
        fitOf={fitOf}
        onOpenPerson={onOpenPerson}
        showScores={showScores}
      />
    </div>
  );
};
