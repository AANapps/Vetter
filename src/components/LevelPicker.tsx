import { CANDIDATE_SCORES } from '../lib/features';
import React from 'react';
import { AssessmentTest, levelName } from '../types';

interface LevelPickerProps {
  versions: AssessmentTest[];
  selectedId: string;
  onSelect: (testId: string) => void;
  // Best score per version, shown under each level the viewer has taken
  bestScores?: Record<string, number | undefined>;
  // One even row of short labels (Beg, Jr, Pro, Sr) for small cards; the full name shows on hover
  compact?: boolean;
}

const SHORT: Record<string, string> = { Beginner: 'Beg', Junior: 'Jr', Professional: 'Mid', Senior: 'Sr' };

// Junior / Mid-level / Senior tabs for a test's versions
export const LevelPicker: React.FC<LevelPickerProps> = ({ versions, selectedId, onSelect, bestScores, compact }) => (
  <div
    role="tablist"
    aria-label="Level"
    className={`rounded-lg ring-1 ring-slate-200 bg-white p-0.5 ${compact ? 'grid grid-flow-col auto-cols-fr' : 'inline-flex flex-wrap'}`}
  >
    {versions.map((v) => {
      const active = v.id === selectedId;
      const best = bestScores?.[v.id];
      return (
        <button
          key={v.id}
          role="tab"
          aria-selected={active}
          onClick={() => onSelect(v.id)}
          title={compact ? levelName(v.difficulty) : undefined}
          aria-label={compact ? levelName(v.difficulty) : undefined}
          className={`${compact ? 'px-1.5 py-1 whitespace-nowrap' : 'px-3 py-1'} rounded-md text-xs font-semibold transition-colors ${
            active ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
          }`}
        >
          {compact ? SHORT[v.difficulty] ?? v.difficulty.slice(0, 3) : levelName(v.difficulty)}
          {best !== undefined && <span className={`ml-1 font-mono ${active ? 'text-slate-300' : 'text-slate-400'}`}>{CANDIDATE_SCORES ? best : '✓'}</span>}
        </button>
      );
    })}
  </div>
);
