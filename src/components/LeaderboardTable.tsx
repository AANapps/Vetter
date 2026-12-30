import React from 'react';
import { Plus } from 'lucide-react';
import { LeaderboardEntry } from '../lib/leaderboard';
import { Pic } from './Pic';
import { RankDisc } from './RankDisc';
import { fitTone } from '../lib/fitReasons';
import { User } from '../types';
import { CANDIDATE_SCORES } from '../lib/features';
import { isSamplePerson } from '../lib/dummyData';

export const formatDuration = (seconds?: number) => {
  if (seconds === undefined) return '—';
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}m ${s < 10 ? '0' : ''}${s}s`;
};

interface LeaderboardTableProps {
  // The ranked rows to show, best first
  entries: LeaderboardEntry[];
  // Sample candidates to fill the spare places up to `slots`, below everyone real and marked S
  samples?: LeaderboardEntry[];
  viewerId?: string;
  // The board always shows at least this many places: the first empty one invites the viewer to claim it, the rest
  // read "Open"
  slots?: number;
  // Shown under the rows when the viewer is ranked lower than the rows shown
  pinned?: LeaderboardEntry;
  // 'full' has time and date columns and the candidate's title; 'compact' is rank, name and score, for cards
  variant?: 'full' | 'compact';
  // Opens the test, from the open place's "Take the test" link
  onClaim?: () => void;
  // Hide the column headings (small cards)
  bare?: boolean;
  // A company looking: each candidate's fit for its job, as a column, and opening their profile from their name
  fitOf?: (candidate: User) => number | undefined;
  onOpenPerson?: (candidateId: string) => void;
  // Scores beside each name: companies see them; candidates see names in order only (src/lib/features.ts)
  showScores?: boolean;
}

const COLS = {
  full: 'grid-cols-[2.25rem_minmax(0,1fr)_5.5rem] sm:grid-cols-[2.25rem_minmax(0,1fr)_7rem_5rem] md:grid-cols-[2.25rem_minmax(0,1fr)_7rem_5rem_5.5rem]',
  // With the company's fit column, before the score
  fit: 'grid-cols-[2.25rem_minmax(0,1fr)_3.75rem_5.5rem] sm:grid-cols-[2.25rem_minmax(0,1fr)_4.5rem_7rem_5rem] md:grid-cols-[2.25rem_minmax(0,1fr)_4.5rem_7rem_5rem_5.5rem]',
  compact: 'grid-cols-[1.75rem_minmax(0,1fr)_3.5rem]',
};

// Corprax's leaderboard as a table: rank, candidate, score (with a thin bar) and, in full, time and date. Short boards
// are padded out so they never look empty: the next place is open for the viewer to take, the rest not yet ranked
export const LeaderboardTable: React.FC<LeaderboardTableProps> = ({
  entries,
  samples = [],
  viewerId,
  slots = 0,
  pinned,
  variant = 'full',
  onClaim,
  bare,
  fitOf,
  onOpenPerson,
  showScores = CANDIDATE_SCORES,
}) => {
  const scores = showScores;
  const full = variant === 'full';
  const withFit = full && !!fitOf;
  const cols = withFit ? COLS.fit : COLS[variant];
  const viewerRanked = !!viewerId && (entries.some((e) => e.candidate.id === viewerId) || pinned?.candidate.id === viewerId);
  const fillers = samples.slice(0, Math.max(0, slots - entries.length)).map((e, i) => ({ ...e, rank: entries.length + i + 1 }));
  const open = Math.max(0, slots - entries.length - fillers.length);
  const nextRank = fillers.at(-1)?.rank ?? entries.at(-1)?.rank ?? 0;
  const pad = full ? 'px-5' : 'px-3';
  const avatar = full ? 'w-9 h-9' : 'w-7 h-7';

  const row = (e: LeaderboardEntry) => {
    const isYou = !!viewerId && e.candidate.id === viewerId;
    return (
      <li key={e.candidate.id} className={`grid ${cols} items-center gap-3 ${pad} ${full ? 'py-3' : 'py-2'} transition-colors ${isYou ? 'bg-indigo-50/70' : 'hover:bg-slate-50/70'}`}>
        <span className="flex justify-center">
          <RankDisc rank={e.rank} size={full ? 'md' : 'sm'} />
        </span>
        <span className="flex items-center gap-3 min-w-0">
          <Pic src={e.candidate.avatarUrl} alt="" referrerPolicy="no-referrer" className={`${avatar} rounded-full object-cover shrink-0 bg-slate-100 ring-2 ring-white`} />
          <span className="min-w-0">
            <span className={`flex items-center gap-1.5 ${full ? 'text-sm' : 'text-xs'} font-semibold text-slate-900`}>
              {onOpenPerson ? (
                <button onClick={() => onOpenPerson(e.candidate.id)} className="truncate hover:text-indigo-700 hover:underline text-left">
                  {e.candidate.name}
                </button>
              ) : (
                <span className="truncate">{e.candidate.name}</span>
              )}
              {isSamplePerson(e.candidate.id) && (
                <span title="Sample profile" className="shrink-0 w-4 h-4 grid place-items-center rounded-full bg-slate-100 text-slate-500 text-[10px] font-semibold">
                  <span aria-hidden="true">S</span>
                  <span className="sr-only">Sample profile</span>
                </span>
              )}
              {isYou && <span className="shrink-0 px-1.5 py-px rounded-full bg-indigo-600 text-white text-[9px] font-bold uppercase tracking-wider">You</span>}
            </span>
            {full && e.candidate.title && <span className="block text-[11px] text-slate-500 truncate">{e.candidate.title}</span>}
          </span>
        </span>
        {withFit && (() => {
          const fit = fitOf!(e.candidate);
          return (
            <span className="flex justify-end">
              {fit === undefined ? <span className="text-xs text-slate-300">—</span> : <span className={`px-2 py-0.5 rounded-full border text-xs font-bold tabular-nums ${fitTone(fit)}`}>{fit}%</span>}
            </span>
          );
        })()}
        {!scores ? <span aria-hidden="true" /> : <span className="flex flex-col items-end gap-1">
          <span className={`font-mono font-bold tabular-nums leading-none ${full ? 'text-base' : 'text-sm'} text-slate-900`}>
            {e.score}
            {full && <span className="text-[10px] font-medium text-slate-400">/100</span>}
          </span>
          {full && (
            <span className="w-full max-w-[5rem] h-1 rounded-full bg-slate-100 overflow-hidden">
              <span className="block h-full rounded-full bg-indigo-500" style={{ width: `${e.score}%` }} />
            </span>
          )}
        </span>}
        {full && <span className="hidden sm:block text-right text-xs font-mono tabular-nums text-slate-500">{formatDuration(e.durationSeconds)}</span>}
        {full && <span className="hidden md:block text-right text-xs font-mono tabular-nums text-slate-400">{e.completedAt}</span>}
      </li>
    );
  };

  const empty = (rank: number, invite: boolean) => (
    <li key={`open-${rank}`} className={`grid ${cols} items-center gap-3 ${pad} ${full ? 'py-3' : 'py-2'} ${invite ? 'bg-indigo-50/60' : ''}`}>
      <span className={`flex justify-center font-mono font-bold tabular-nums ${full ? 'text-xs' : 'text-[10px]'} ${invite ? 'text-indigo-600' : 'text-slate-400'}`}>{invite && rank === 1 ? <RankDisc rank={1} size={full ? 'md' : 'sm'} /> : rank}</span>
      <span className="flex items-center gap-3 min-w-0">
        <span
          className={`${avatar} rounded-full shrink-0 flex items-center justify-center ${
            invite ? 'border-[1.5px] border-dashed border-indigo-400 text-indigo-600 bg-white' : 'border-[1.5px] border-dashed border-slate-200'
          }`}
        >
          {invite && <Plus className={full ? 'w-4 h-4' : 'w-3 h-3'} />}
        </span>
        {invite ? (
          <span className="min-w-0">
            <span className={`block ${full ? 'text-sm' : 'text-xs'} font-semibold text-indigo-700 truncate`}>{rank === 1 ? 'Be the first to rank' : viewerRanked || !viewerId ? 'Open spot' : 'Your spot'}</span>
            {full && (
              <span className="block text-[11px] text-slate-500 truncate">
                {onClaim ? (
                  <button onClick={onClaim} className="font-semibold text-indigo-700 hover:text-indigo-900 hover:underline">
                    Take the test
                  </button>
                ) : (
                  'Take the test'
                )}{' '}
                to claim #{rank}
              </span>
            )}
          </span>
        ) : (
          <span className={`${full ? 'text-sm' : 'text-xs'} text-slate-500 truncate`}>Open</span>
        )}
      </span>
      {withFit && <span />}
      <span className={`text-right font-mono ${full ? 'text-base' : 'text-sm'} text-slate-200`}>&mdash;</span>
      {full && <span className="hidden sm:block" />}
      {full && <span className="hidden md:block" />}
    </li>
  );

  return (
    <div>
      {!bare && (
        <div className={`grid ${cols} gap-3 ${pad} py-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400 border-b border-slate-100`}>
          <span className="text-center">#</span>
          <span>Candidate</span>
          {withFit && <span className="text-right">Fit</span>}
          <span className="text-right">{scores ? 'Score' : ''}</span>
          {full && <span className="hidden sm:block text-right">Time</span>}
          {full && <span className="hidden md:block text-right">Date</span>}
        </div>
      )}
      <ol className="divide-y divide-slate-100">
        {entries.map(row)}
        {fillers.map(row)}
        {Array.from({ length: open }, (_, i) => empty(nextRank + 1 + i, i === 0))}
      </ol>
      {fillers.length > 0 && <p className={`${pad} py-2 text-[11px] text-slate-500 text-right`}>S = sample profile</p>}
      {pinned && !entries.includes(pinned) && (
        <div className="border-t border-dashed border-slate-200">
          <div className={`${pad} pt-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400`}>Your position</div>
          <ol>{row(pinned)}</ol>
        </div>
      )}
    </div>
  );
};
