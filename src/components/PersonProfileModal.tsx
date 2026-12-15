import { CANDIDATE_SCORES } from '../lib/features';
import React, { useEffect, useState } from 'react';
import { Pic } from './Pic';
import { AssessmentTest, Business, User } from '../types';
import { TestHistory } from './TestHistory';
import { Award, Briefcase, Check, ChevronDown, GraduationCap, MapPin, X } from 'lucide-react';
import { CertificationList, EducationList, ExperienceList, ProfileLinks } from './ExperienceList';
import { sortExperience } from '../lib/experience';
import { Locked } from '../lib/plan';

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

// Someone's profile as a CV (user, 2026-12-10): who they are and what they do now, their summary, the skills Corprax's
// tests showed, their work history, education and certifications, then every test the viewer may see
const HISTORY_SHOWN = 3;
const sameText = (a = '', b = '') => a.trim().toLowerCase() === b.trim().toLowerCase();

const Section: React.FC<{ icon?: typeof MapPin; title: string; aside?: React.ReactNode; children: React.ReactNode }> = ({ icon: Icon, title, aside, children }) => (
  <section className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs">
    <div className="flex items-baseline justify-between gap-2 mb-4">
      <h3 className="text-base font-bold text-slate-900 inline-flex items-center gap-2">
        {Icon && <Icon className="w-4 h-4 text-slate-400" />}
        {title}
      </h3>
      {aside}
    </div>
    {children}
  </section>
);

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
  const [allHistory, setAllHistory] = useState(false);

  // The profile they show (they can keep one per kind of work)
  const profile = person.jobProfiles?.find((p) => p.id === person.activeProfileId);
  const title = profile?.title || person.title;
  const bio = profile?.bio || person.bio;
  const jobsHeld = sortExperience(person.experience ?? []);
  const current = jobsHeld.find((j) => !j.end);
  const skills = [...person.verifiedSkills].sort((a, b) => b.score - a.score);
  const facts = [
    person.location && { icon: MapPin, text: person.location },
    person.yearsExperience > 0 && { icon: Briefcase, text: `${person.yearsExperience} ${person.yearsExperience === 1 ? 'year' : 'years'} experience` },
    person.workPreference && { icon: Check, text: person.workPreference },
    person.careerStage && { icon: GraduationCap, text: person.careerStage },
  ].filter(Boolean) as { icon: typeof MapPin; text: string }[];

  return (
    <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center p-2 sm:p-6 bg-slate-900/50 backdrop-blur-sm" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={person.name}
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-5xl max-h-[calc(100dvh-1rem)] sm:max-h-[calc(100dvh-3rem)] overflow-y-auto overscroll-contain bg-slate-50 rounded-2xl shadow-2xl p-4 sm:p-6 space-y-6"
      >
        <button onClick={onClose} aria-label="Close" className="absolute top-3 right-3 z-10 p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-white">
          <X className="w-5 h-5" />
        </button>

        {/* The top of the CV: photo, name, what they do now, how to reach more of them, then their summary */}
        <header className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
          <div className="h-16 sm:h-20 bg-[linear-gradient(110deg,#e0e7ff_0%,#ede9fe_45%,#fce7f3_100%)]" aria-hidden />
          <div className="px-5 sm:px-8 pb-6">
            <div className="flex flex-col sm:flex-row sm:items-start gap-4 sm:gap-5">
              <Pic src={person.avatarUrl} alt="" referrerPolicy="no-referrer" className="-mt-10 w-20 h-20 sm:w-24 sm:h-24 rounded-2xl object-cover bg-slate-100 ring-4 ring-white shadow-sm shrink-0" />
              <div className="min-w-0 flex-1 sm:pt-3">
                <h2 className="text-2xl font-bold text-slate-900 tracking-tight">
                  {person.name}
                  {isYou && <span className="text-slate-400 font-normal"> (you)</span>}
                </h2>
                {title && (
                  <p className="text-base text-slate-700">
                    {title}
                    {current && sameText(current.role, title) && <span className="text-slate-500"> at <span className="font-medium text-slate-700">{current.company}</span></span>}
                  </p>
                )}
                {current && !sameText(current.role, title) && (
                  <p className="text-sm text-slate-500">
                    Now {current.role} at <span className="font-medium text-slate-700">{current.company}</span>
                  </p>
                )}
              </div>
              {(!isYou && (onToggleFollow || team)) || !!person.links?.length ? (
                <div className="sm:pt-4 flex flex-col sm:items-end gap-2">
                  {!isYou && onToggleFollow && (
                    <button
                      onClick={onToggleFollow}
                      className={`h-9 px-5 rounded-lg text-sm font-semibold transition-colors ${
                        isFollowing ? 'text-slate-700 bg-white border border-slate-200 hover:border-rose-200 hover:text-rose-700' : 'text-white bg-indigo-600 hover:bg-indigo-700'
                      }`}
                    >
                      {isFollowing ? 'Following' : 'Follow'}
                    </button>
                  )}
                  {!isYou && team && (
                    <button
                      onClick={team.onInvite}
                      disabled={team.status !== 'none'}
                      className="h-9 px-4 rounded-lg text-sm font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 disabled:text-slate-500 disabled:bg-slate-100"
                    >
                      {team.status === 'member' ? 'On your team' : team.status === 'invited' ? 'Invited to your team' : 'Invite to your team'}
                    </button>
                  )}
                  {!!person.links?.length && <ProfileLinks links={person.links} />}
                </div>
              ) : null}
            </div>

            {facts.length > 0 && (
              <ul className="mt-4 flex flex-wrap gap-2">
                {facts.map(({ icon: Icon, text }) => (
                  <li key={text} className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-100 text-xs font-medium text-slate-700">
                    <Icon className="w-3.5 h-3.5 text-slate-500" />
                    {text}
                  </li>
                ))}
              </ul>
            )}

            {bio && (
              <section className="mt-5 max-w-3xl">
                <h3 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400 mb-1.5">Professional summary</h3>
                <p className="text-[15px] text-slate-800 leading-7 whitespace-pre-line">{bio}</p>
              </section>
            )}

            {/* Skills only ever come from Corprax's tests, never typed in */}
            <section className="mt-5">
              <h3 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400 mb-2">{showScores ? 'Test scores' : 'Skills shown in Corprax tests'}</h3>
              {skills.length === 0 ? (
                <p className="text-xs text-slate-500">{showScores ? 'No test scores yet.' : 'No tests taken yet.'}</p>
              ) : (
                <ul className="flex flex-wrap gap-2">
                  {skills.map((sk) => (
                    <li key={sk.skillId} className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white border border-slate-200 text-xs font-semibold text-slate-800">
                      {sk.skillName}
                      {showScores && <span className="px-1.5 py-0.5 rounded-full bg-indigo-500 text-white font-mono tabular-nums">{sk.score}</span>}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </header>

        {/* Only the public part (src/lib/profiles.ts): the full CV is for companies on a paid plan */}
        {person.cvLocked ? (
          companyResultsFor && companyResultsFor !== 'all' ? (
            <Locked feature="full-reports" title="Full CV and test record">
              Work history, education, certifications and every test they've taken, with integrity reports.
            </Locked>
          ) : (
            <p className="text-sm text-slate-500 rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center">
              Profiles show the skills people have proven in Corprax tests. Their full CV is shared only with companies hiring on Corprax.
            </p>
          )
        ) : (
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_20rem] gap-6 items-start">
          <div className="space-y-6 min-w-0">
            <Section icon={Briefcase} title="Work experience" aside={person.yearsExperience > 0 ? <span className="text-xs text-slate-500">{person.yearsExperience} yrs in total</span> : undefined}>
              {jobsHeld.length === 0 ? (
                <p className="text-xs text-slate-500">None added.</p>
              ) : (
                <>
                  <ExperienceList items={allHistory ? jobsHeld : jobsHeld.slice(0, HISTORY_SHOWN)} />
                  {jobsHeld.length > HISTORY_SHOWN && (
                    <button onClick={() => setAllHistory((v) => !v)} className="mt-5 w-full py-2 rounded-lg border border-slate-200 text-xs font-semibold text-indigo-700 hover:bg-indigo-50 hover:border-indigo-200 inline-flex items-center justify-center gap-1">
                      {allHistory ? 'Show less' : `Show full history (${jobsHeld.length - HISTORY_SHOWN} more)`}
                      <ChevronDown className={`w-3.5 h-3.5 transition-transform ${allHistory ? 'rotate-180' : ''}`} />
                    </button>
                  )}
                </>
              )}
            </Section>

            <Section title="Tests taken">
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
            </Section>
          </div>

          <aside className="space-y-6 min-w-0">
            <Section icon={GraduationCap} title="Education">
              {person.education?.length ? (
                <EducationList items={person.education} stacked />
              ) : person.university || person.studySubject ? (
                <p className="text-sm text-slate-700">{[person.studySubject, person.university].filter(Boolean).join(', ')}</p>
              ) : (
                <p className="text-xs text-slate-500">None added.</p>
              )}
            </Section>
            {!!person.certifications?.length && (
              <Section icon={Award} title="Certifications">
                <CertificationList items={person.certifications} />
              </Section>
            )}
          </aside>
        </div>
        )}
      </div>
    </div>
  );
};
