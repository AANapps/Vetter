import React, { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { LeaderboardEntry } from '../lib/leaderboard';
import { LeaderboardTable } from './LeaderboardTable';
import { JobPosting } from '../types';
import { calculateCandidateJobMatch } from '../lib/matchingAlgorithm';
import { jobTestProgress } from '../lib/jobTests';
import { jobForTest } from '../lib/fitReasons';
import { FitFor } from './FitFor';

export { formatDuration } from './LeaderboardTable';

const TOP_COUNT = 10;
// A short board is padded to this many places: the next one open to claim, the rest not yet ranked
const SLOTS = 5;

interface TestLeaderboardProps {
  entries: LeaderboardEntry[];
  // Sample candidates for the spare places, marked S
  samples?: LeaderboardEntry[];
  currentCandidateId?: string;
  // Starts the test, from the open place on the board
  onTakeTest?: () => void;
  // A company looking: its jobs, to show each candidate's fit for one, and opening a profile from a name (with that job)
  testId?: string;
  companyJobs?: JobPosting[];
  onOpenPerson?: (candidateId: string, jobId?: string) => void;
  // Scores show for companies only (candidates get names in order); opening a profile is for everyone
  showScores?: boolean;
}

// A test page's leaderboard: only the top ten are shown. A viewer ranked below them sees their own place underneath, in
// the same format (e.g. #45), so nobody else's lower scores are on show
export const TestLeaderboard: React.FC<TestLeaderboardProps> = ({ entries, samples, currentCandidateId, onTakeTest, testId = '', companyJobs = [], onOpenPerson, showScores = false }) => {
  const [isOpen, setIsOpen] = useState(true);
  const [pickedJob, setPickedJob] = useState<string | null>(null);
  const fitJob = companyJobs.find((j) => j.id === pickedJob) ?? jobForTest(companyJobs, testId);
  const visible = entries.slice(0, TOP_COUNT);
  const yourEntry = entries.find((e) => e.candidate.id === currentCandidateId);

  return (
    <section className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
      <button
        onClick={() => setIsOpen((o) => !o)}
        aria-expanded={isOpen}
        className="w-full flex items-center justify-between gap-4 px-5 py-4 text-left hover:bg-slate-50 transition-colors"
      >
        <div>
          <h2 className="text-base font-bold text-slate-900">Leaderboard</h2>
          <p className="text-xs text-slate-500">
            {entries.length === 0
              ? 'No one is ranked yet. The first place is open.'
              : `Best score per candidate · ${entries.length} ranked${entries.length <= TOP_COUNT ? '' : ` · top ${TOP_COUNT}`}`}
          </p>
        </div>
        <ChevronDown className={`w-5 h-5 text-slate-400 shrink-0 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
      </button>
      {isOpen && fitJob && (
        <div className="px-5 py-2 border-t border-slate-100 bg-slate-50/60">
          <FitFor jobs={companyJobs} job={fitJob} onPick={setPickedJob} />
        </div>
      )}

      {isOpen && (
        <div className="border-t border-slate-100">
          <LeaderboardTable
            entries={visible}
            samples={samples}
            viewerId={currentCandidateId}
            slots={SLOTS}
            pinned={yourEntry}
            onClaim={onTakeTest}
            // A company (it can open people) sees the scores; candidates see names in order
            showScores={showScores}
            {...(fitJob && { fitOf: (c) => (jobTestProgress(fitJob, c).done ? calculateCandidateJobMatch(c, fitJob).overallFitPercentage : undefined) })}
            {...(onOpenPerson && { onOpenPerson: (id) => onOpenPerson(id, fitJob?.id) })}
          />
        </div>
      )}
    </section>
  );
};
