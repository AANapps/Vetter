import { CANDIDATE_SCORES } from '../lib/features';
import React, { useMemo, useState } from 'react';
import { ArrowRight, ChevronLeft, ChevronRight, Search, Trophy, Users } from 'lucide-react';
import { AssessmentTest, JobPosting, User, isPublic, levelName } from '../types';
import { calculateCandidateJobMatch } from '../lib/matchingAlgorithm';
import { jobTestProgress } from '../lib/jobTests';
import { jobForTest } from '../lib/fitReasons';
import { FitFor } from './FitFor';
import { getLeaderboard, getSampleEntries, getTestStats } from '../lib/leaderboard';
import { isMainVersion } from '../lib/testLevels';
import { LeaderboardTable } from './LeaderboardTable';
import { RankDisc } from './RankDisc';

type Board = { test: AssessmentTest; entries: ReturnType<typeof getLeaderboard>; samples: ReturnType<typeof getSampleEntries> };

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
        .map((test) => ({ test, entries: getLeaderboard(test.id, allCandidates), samples: getSampleEntries(test.id, allCandidates) }))
        .sort((a, b) => b.entries.length - a.entries.length || b.samples.length - a.samples.length || a.test.title.localeCompare(b.test.title)),
    [tests, allCandidates]
  );
  const ranked = boards.filter((b) => b.entries.length + b.samples.length > 0);
  const open = boards.filter((b) => b.entries.length + b.samples.length === 0);
  const [allOpen, setAllOpen] = useState(false);
  const [search, setSearch] = useState('');
  // null: the collated view of every leaderboard
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const q = search.trim().toLowerCase();
  const shown = q ? boards.filter((b) => `${b.test.title} ${b.test.category}`.toLowerCase().includes(q)) : boards;
  const board = selectedId ? boards.find((b) => b.test.id === selectedId) : undefined;
  const pick = (id: string | null) => {
    setSelectedId(id);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const listItem = (key: string, active: boolean, onClick: () => void, title: string, sub: string, count: number | null) => (
    <li key={key}>
      <button
        onClick={onClick}
        aria-current={active ? 'true' : undefined}
        className={`w-full text-left px-4 py-3 flex items-center justify-between gap-3 transition-colors ${active ? 'bg-slate-900 text-white' : 'hover:bg-slate-50'}`}
      >
        <span className="min-w-0">
          <span className={`block text-sm font-semibold truncate ${active ? 'text-white' : 'text-slate-900'}`}>{title}</span>
          <span className={`block text-[11px] truncate ${active ? 'text-slate-300' : 'text-slate-500'}`}>{sub}</span>
        </span>
        {count !== null && (
          <span
            className={`shrink-0 inline-flex items-center gap-1 text-xs tabular-nums ${active ? 'text-slate-200' : count ? 'text-slate-500' : 'text-slate-300'}`}
            title={`${count} ${count === 1 ? 'candidate has' : 'candidates have'} taken it`}
          >
            <Users className="w-3.5 h-3.5" />
            {count}
          </span>
        )}
      </button>
    </li>
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
          <Trophy className="w-6 h-6 text-amber-500" />
          Ranked
        </h1>
        <p className="text-sm text-slate-600 mt-1">Leaderboards for every test: everyone who has taken it, best first.</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[18rem_minmax(0,1fr)] gap-6 items-start">
        {/* Every test, most taken first */}
        <aside className="min-w-0 bg-white border border-slate-200 rounded-xl overflow-hidden lg:sticky lg:top-20">
          <div className="p-3 border-b border-slate-100 space-y-2">
            <div className="px-1 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              <span>Tests</span>
              <span>Most taken first</span>
            </div>
            <label className="relative block">
              <Search className="w-4 h-4 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Find a test"
                aria-label="Find a test"
                className="w-full pl-8 pr-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-indigo-500 focus:bg-white"
              />
            </label>
          </div>
          <ul className="max-h-[22rem] lg:max-h-[calc(100vh-12rem)] overflow-y-auto divide-y divide-slate-100">
            {!q && listItem('all', selectedId === null, () => pick(null), 'All leaderboards', `${ranked.length} leaderboards`, null)}
            {shown.map((b) =>
              listItem(b.test.id, b.test.id === selectedId, () => pick(b.test.id), b.test.title, `${b.test.category} · ${levelName(b.test.difficulty)}`, b.entries.length)
            )}
            {shown.length === 0 && <li className="px-4 py-6 text-xs text-slate-500 text-center">No test matches.</li>}
          </ul>
        </aside>

        <div className="min-w-0">
          {board ? (
            <TestBoard board={board} allCandidates={allCandidates} viewerId={viewerId} onOpenTest={onOpenTest} onBack={() => pick(null)} companyJobs={companyJobs} onOpenPerson={onOpenPerson} showScores={showScores} />
          ) : boards.length === 0 ? (
            <p className="text-sm text-slate-600 bg-white border border-slate-200 rounded-xl p-6 text-center">No tests in this sector yet.</p>
          ) : (
            // The collated view: every ranked test as a card with its top three, most taken first
            <div className="space-y-8">
            {ranked.length > 0 && (
            <ol className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
              {ranked.map((b, i) => (
                <li key={b.test.id} className="min-w-0">
                  {/* The card opens the board; a name in it opens that person's profile instead */}
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => pick(b.test.id)}
                    onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), pick(b.test.id))}
                    className="w-full h-full text-left bg-white border border-slate-200 rounded-2xl p-5 flex flex-col gap-3 hover:border-slate-300 hover:shadow-sm transition-shadow group cursor-pointer"
                  >
                    <div className="w-full flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-slate-900 line-clamp-2 group-hover:text-indigo-700">{b.test.title}</div>
                        <div className="text-[11px] text-slate-500 truncate">
                          {b.test.category} · {levelName(b.test.difficulty)}
                        </div>
                      </div>
                      <span className="shrink-0 text-[11px] font-mono text-slate-400">#{i + 1}</span>
                    </div>
                    {/* The top three, padded with the open place and not yet ranked when fewer have taken it */}
                    <div className="w-[calc(100%+2.5rem)] -mx-5 flex-1" onClick={(e) => (e.target as HTMLElement).closest('button') && e.stopPropagation()}>
                      <LeaderboardTable entries={b.entries.slice(0, 3)} samples={b.samples} viewerId={viewerId} slots={3} variant="compact" bare showScores={showScores} onOpenPerson={onOpenPerson} />
                    </div>
                    <div className="w-full flex items-center justify-between gap-2 text-[11px] text-slate-500 border-t border-slate-100 pt-3">
                      <span className="inline-flex items-center gap-1">
                        <Users className="w-3.5 h-3.5" />
                        {b.entries.length === 0 ? 'First place is open' : `${b.entries.length} ${b.entries.length === 1 ? 'candidate' : 'candidates'}`}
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
            )}
            {/* The tests nobody has taken yet: first place is there for the taking */}
            {open.length > 0 && (
              <section data-ref="open-boards">
                <h2 className="text-base font-bold text-slate-900">Be the first to rank</h2>
                <p className="text-xs text-slate-600 mt-0.5 mb-3">Nobody has taken these yet. First place is open.</p>
                <ul className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
                  {(allOpen ? open : open.slice(0, 9)).map((b) => (
                    <li key={b.test.id} className="min-w-0">
                      <button onClick={() => onOpenTest(b.test.id)} className="w-full h-full text-left flex items-center gap-3 px-4 py-3 bg-white border border-slate-200 rounded-xl hover:border-indigo-300 hover:bg-indigo-50/40 group">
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
                  <button onClick={() => setAllOpen(!allOpen)} aria-expanded={allOpen} className="mt-3 text-xs font-semibold text-indigo-700 hover:underline">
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
      <button onClick={onBack} className="text-xs font-semibold text-slate-500 hover:text-slate-900 inline-flex items-center gap-1">
        <ChevronLeft className="w-4 h-4" />
        All leaderboards
      </button>
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-lg font-bold text-slate-900">{board.test.title}</h2>
          <p className="text-xs text-slate-500">
            {board.test.category} · {levelName(board.test.difficulty)}
          </p>
        </div>
        <button
          onClick={() => onOpenTest(board.test.id)}
          className="px-4 py-2 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg flex items-center gap-1.5"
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
              <div key={label} className="rounded-lg bg-slate-50 px-3 py-2">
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
    <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
      <LeaderboardTable
        entries={board.entries.slice(0, TOP_COUNT)}
        samples={board.samples}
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
