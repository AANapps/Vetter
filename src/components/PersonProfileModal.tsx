import { CANDIDATE_SCORES } from '../lib/features';
import React, { useEffect } from 'react';
import { Pic } from './Pic';
import { AssessmentTest, Business, User } from '../types';
import { TestHistory } from './TestHistory';
import { MapPin, X } from 'lucide-react';

interface PersonProfileModalProps {
  person: User;
  isYou: boolean;
  // Left out where following doesn't apply (the business view)
  isFollowing?: boolean;
  onToggleFollow?: () => void;
  onClose: () => void;
  tests: AssessmentTest[];
  candidates: User[];
  businesses: Business[];
  // Which company results the viewer may see (see TestHistory)
  companyResultsFor: 'all' | string | null;
  showIntegrity?: boolean;
  onOpenTest: (testId: string) => void;
  // A company viewing: asks them to join its team; 'invited' or 'member' once they have been
  team?: { status: 'none' | 'invited' | 'member'; onInvite: () => void };
  // A company viewing sees scores; candidates see skills and tests taken (src/lib/features.ts)
  showScores?: boolean;
}

// Someone's profile: who they are, their Corprax test scores and every test they've taken that the viewer may see
export const PersonProfileModal: React.FC<PersonProfileModalProps> = ({
  person,
  isYou,
  isFollowing,
  onToggleFollow,
  onClose,
  tests,
  candidates,
  businesses,
  companyResultsFor,
  showIntegrity,
  onOpenTest,
  team,
  showScores = CANDIDATE_SCORES,
}) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const skills = [...person.verifiedSkills].sort((a, b) => b.score - a.score);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={person.name}
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-2xl max-w-2xl w-full p-6 space-y-5 shadow-2xl relative max-h-[90vh] overflow-y-auto"
      >
        <button
          onClick={onClose}
          aria-label="Close"
          className="absolute top-4 right-4 p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 transition-colors"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-4 pr-8">
          <Pic
            src={person.avatarUrl}
            alt=""
            referrerPolicy="no-referrer"
            className="w-16 h-16 rounded-full object-cover bg-slate-100 shrink-0"
          />
          <div className="min-w-0 space-y-0.5">
            <h2 className="text-lg font-bold text-slate-900 tracking-tight">
              {person.name}
              {isYou && <span className="text-slate-400 font-normal"> (you)</span>}
            </h2>
            <p className="text-xs text-slate-700 font-medium">{person.title}</p>
            <p className="text-xs text-slate-500 flex items-center gap-1">
              <MapPin className="w-3 h-3" />
              {person.location} &middot; {person.yearsExperience} yrs experience &middot; {person.workPreference}
            </p>
          </div>
        </div>

        {!isYou && onToggleFollow && (
          <button
            onClick={onToggleFollow}
            className={`w-full py-2 text-xs font-semibold rounded-lg transition-colors ${
              isFollowing ? 'text-slate-700 bg-white' : 'text-white bg-indigo-600 hover:bg-indigo-700'
            }`}
          >
            {isFollowing ? 'Following' : 'Follow'}
          </button>
        )}

        {!isYou && team && (
          <button
            onClick={team.onInvite}
            disabled={team.status !== 'none'}
            className="w-full py-2 text-xs font-semibold rounded-lg text-indigo-700 bg-indigo-50 hover:bg-indigo-100 disabled:text-slate-500 disabled:bg-slate-100"
          >
            {team.status === 'member' ? 'On your team' : team.status === 'invited' ? 'Invited to your team' : 'Invite to your team'}
          </button>
        )}

        {person.bio && <p className="text-sm text-slate-600 leading-relaxed">{person.bio}</p>}

        <div className="space-y-2">
          <h3 className="text-xs font-bold text-slate-900">{showScores ? 'Test scores' : 'Skills shown in tests'}</h3>
          {skills.length === 0 ? (
            <p className="text-xs text-slate-500">{showScores ? 'No test scores yet.' : 'No tests taken yet.'}</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {skills.map((s) => (
                <span key={s.skillId} className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white ring-1 ring-slate-200">
                  <span className="text-xs font-semibold text-slate-800">{s.skillName}</span>
                  {showScores && <span className="text-xs font-bold font-mono tabular-nums text-slate-900">{s.score}</span>}
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="space-y-2">
          <h3 className="text-xs font-bold text-slate-900">Tests</h3>
          <TestHistory
            person={person}
            tests={tests}
            candidates={candidates}
            businesses={businesses}
            companyResultsFor={companyResultsFor}
            showIntegrity={showIntegrity}
            showScores={showScores}
            onOpenTest={(testId) => {
              onClose();
              onOpenTest(testId);
            }}
          />
        </div>
      </div>
    </div>
  );
};
