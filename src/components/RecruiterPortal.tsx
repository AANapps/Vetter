import { isMainVersion } from '../lib/testLevels';
import { Pic } from './Pic';
import { DriftStrip } from './DriftStrip';
import { BusinessInfo, BusinessInfoEditor } from './BusinessInfoEditor';
import React, { useEffect, useState } from 'react';
import { User, JobPosting, AssessmentTest, Business, TestDraft, TestRole, isHiringSim, isJobSim, isPublic, levelName, madeWithAI } from '../types';
import { ROLE_GROUPS } from '../lib/testRoles';
import { companySector, inCompanySector, industriesFor, sectorRoles } from '../lib/sectors';
import { getTestStats } from '../lib/leaderboard';
import { JobCandidates } from './JobCandidates';
import { CheckCircle2, FileText, Monitor, Pencil, Plus, Search, Send, Sparkles, Trash2 } from 'lucide-react';
import { TestBuilder } from './TestBuilder';
import { roleHidden, testHidden, useLibraryVisibility } from '../lib/libraryVisibility';

// Jobs have their own page (BusinessJobs); this is the company's tests and the candidates ranked for each job
export type BusinessSection = 'tests' | 'candidates';

interface RecruiterPortalProps {
  section: BusinessSection;
  onOpenTest: (testId: string) => void;
  recruiter: User;
  // The company being managed; without one, this is the Corprax team managing every company's jobs
  business?: Business;
  businesses: Business[];
  jobs: JobPosting[];
  allCandidates: User[];
  tests: AssessmentTest[];
  onCreateTest: (newTest: AssessmentTest) => void;
  onUpdateTest: (test: AssessmentTest) => void;
  // Deletes a saved test and takes it off every job
  onDeleteTest: (testId: string) => void;
  // Corprax's AI writes a test from a description, or from a first message filled in for it
  onGenerateTest: (seed?: string) => void;
  // Sends a test to candidates: the job it's on, or a new job for it
  onSendTest?: (testId: string) => void;
  // Corprax's tests the company took off its lists, and taking one off
  hiddenTests?: string[];
  onHideTest?: (testId: string) => void;
  // Saves a copy of one of Corprax's tests as the company's own and opens it in the AI chat once it's saved
  onCopyAndEdit?: (copy: AssessmentTest) => void;
  // Tests still being written, newest first
  drafts: TestDraft[];
  onSaveDraft: (record: TestDraft) => Promise<boolean>;
  onDeleteDraft: (id: string) => void;
  // Carries on with a draft in the AI chat, or in the builder
  onContinueDraft: (draft: TestDraft) => void;
  onEditDraftByHand: (draft: TestDraft) => void;
  // Opens one of the company's saved tests where it's edited: the test chat if made with AI, the builder if by hand
  onEditOwnTest: (testId: string) => void;
  // The Corprax team in the company view: which company it's seeing the page as
  companyPicker?: { onPick: (businessId: string) => void };
  // Saves the company's public details; set for its owner and the Corprax team
  onEditBusiness?: (info: BusinessInfo) => void;
  // One of the company's saved tests opened in the test chat to change by asking, however it was made
  onEditWithAI: (testId: string) => void;
  // One of the company's saved tests opened in the builder, however it was made
  onEditByHand: (testId: string) => void;
  // The company's leads pipeline, shown first in the Candidates tab
  leads?: React.ReactNode;
  // Every candidate on Corprax, to browse (src/components/BrowseCandidates.tsx)
  browse?: React.ReactNode;
  // Hiring outcomes: the company's 30/90-day check-ins on its hires, or the Corprax team's summary of them
  outcomes?: React.ReactNode;
}

// Tests written in the builder have ids like test-custom-<timestamp> or test-vetter-<timestamp>
const isEditable = (t: AssessmentTest) => /^test-(custom|vetter)-\d{10,}$/.test(t.id);

export const RecruiterPortal: React.FC<RecruiterPortalProps> = ({
  section,
  onOpenTest,
  recruiter,
  business,
  businesses,
  jobs: allJobs,
  allCandidates,
  tests,
  onCreateTest,
  onUpdateTest,
  onDeleteTest,
  onGenerateTest,
  onSendTest,
  hiddenTests = [],
  onHideTest,
  onCopyAndEdit,
  drafts,
  onSaveDraft,
  onDeleteDraft,
  onContinueDraft,
  onEditDraftByHand,
  onEditOwnTest,
  onEditWithAI,
  onEditByHand,
  companyPicker,
  onEditBusiness,
  leads,
  browse,
  outcomes,
}) => {
  // A business only manages its own jobs and its own tests; the Corprax team sees every company's jobs
  const isPraxa = !business;
  const jobs = isPraxa ? allJobs : allJobs.filter((j) => j.businessId === business.id);
  const ownTests = isPraxa ? [] : tests.filter((t) => t.type === 'custom' && t.businessId === business.id && t.purpose !== 'training');
  // The company's job simulations (a day on the desktop, however they were saved) are listed apart from its tests
  const isSim = (t: AssessmentTest) => isHiringSim(t) || isJobSim(t);
  // For the Corprax team: every company's own job simulations too, so one made at any company is always findable here
  const companySims = isPraxa ? tests.filter((t) => t.type === 'custom' && t.businessId && t.purpose !== 'training' && isSim(t)) : ownTests.filter(isSim);
  const companyTests = ownTests.filter((t) => !isSim(t));
  // A company doesn't see what the Corprax team has hidden from the library; the Corprax team sees everything
  const visibility = useLibraryVisibility();
  // Corprax's own job simulations, which any company can send as they are
  const praxaSims = tests.filter((t) => isJobSim(t) && isPublic(t) && isMainVersion(t) && !hiddenTests.includes(t.id) && (isPraxa || !testHidden(visibility, t)));
  // The Corprax Talent Team's own job simulations: made here with no company (saved to send to candidates, or to the
  // library), so on neither list above until now
  const teamSims = isPraxa ? tests.filter((t) => t.type !== 'custom' && !t.businessId && t.purpose !== 'training' && isEditable(t) && isSim(t)).sort((a, b) => madeAt(b) - madeAt(a)) : [];
  // For the Corprax team: every company's own tests, company by company, the busiest first
  const byCompany = isPraxa
    ? [
        ...tests
          .filter((t) => t.type === 'custom' && t.businessId && t.purpose !== 'training')
          .reduce((m, t) => m.set(t.businessId!, [...(m.get(t.businessId!) ?? []), t]), new Map<string, AssessmentTest[]>()),
      ]
        .map(([id, own]) => ({ id, name: businesses.find((b) => b.id === id)?.name ?? own[0].companyName ?? 'A company', tests: [...own].sort((a, b) => madeAt(b) - madeAt(a)) }))
        .sort((a, b) => b.tests.length - a.tests.length || a.name.localeCompare(b.name))
    : [];
  // The public library: Corprax's tests and other companies' approved ones (a company's own are in companyTests)
  // (for the Corprax team, companies' tests are listed on their own, so the library is Corprax's alone)
  // A company sees its own sector's tests only (picked at sign-up); the Corprax team sees every sector
  const sector = isPraxa ? undefined : companySector(business);
  // A company doesn't see what the Corprax team has hidden from the library; the Corprax team sees everything
  const vetterTests = tests.filter(
    (t) => isPublic(t) && isMainVersion(t) && (isPraxa ? t.type !== 'custom' : t.businessId !== business.id) && inCompanySector(sector)(t) && (isPraxa || !testHidden(visibility, t))
  );
  const roleGroups = industriesFor(sector)
    .map((g) => (isPraxa ? g : { ...g, roles: g.roles.filter((r) => !roleHidden(visibility, r)) }))
    .filter((g) => g.roles.length > 0);
  // For the Corprax team, Your tests starts with the library tests it made in the app (with the AI or by hand), newest
  // first, then every company's own
  const madeHere = isPraxa ? tests.filter((t) => t.type !== 'custom' && isEditable(t) && t.purpose !== 'training').sort((a, b) => madeAt(b) - madeAt(a)) : [];
  const yourGroups = [...(madeHere.length ? [{ id: 'vetter', name: 'Made by the Corprax team (in the library)', tests: madeHere }] : []), ...byCompany];

  const [selectedJobId, setSelectedJobId] = useState<string>(jobs[0]?.id || '');
  // The Tests page: one list of the company's tests and Corprax's, browsed by industry and role (as candidates browse
  // them), narrowed by source and a search
  const [testQuery, setTestQuery] = useState('');
  const [testSource, setTestSource] = useState<'all' | 'yours' | 'vetter' | 'on-jobs'>('all');
  const [testField, setTestField] = useState<{ label: string; roles: TestRole[] } | null>(null);
  const usedByOf = (t: AssessmentTest) => jobs.filter((j) => j.testIds.includes(t.id));
  // Skills tests and job simulations are kept apart: two tabs, each with its own lists and drafts
  const [kindTab, setKindTab] = useState<'tests' | 'sims'>(() => (new URLSearchParams(window.location.search).get('show') === 'simulations' ? 'sims' : 'tests'));
  // The Job simulations tab works exactly like the Tests tab (user, 2026-12-10): your own, then the library, browsed by
  // role, searched and filtered the same way; only the pool differs
  const sims = kindTab === 'sims';
  const ownList = sims ? companySims : companyTests;
  const libraryList = sims ? praxaSims.filter((t) => !teamSims.includes(t)) : vetterTests.filter((t) => !isSim(t));
  // Job simulations keep the company's own and the library apart (user, 2026-12-10): Your job simulations above, and the
  // browse list below is the library only
  const allTests = sims ? libraryList : [...ownList, ...libraryList.filter((t) => !ownList.includes(t))];
  const noun = sims ? 'job simulations' : 'tests';
  const draftIsSim = (d: TestDraft) => d.kind === 'simulation' || isSim(d.test);
  const shownDrafts = drafts.filter((d) => (kindTab === 'sims' ? draftIsSim(d) : !draftIsSim(d)));
  const simCount = companySims.length + teamSims.length + praxaSims.filter((t) => !teamSims.includes(t)).length;
  const sourceTabs = (
    isPraxa
      ? sims
        ? [
            ['all', 'All'],
            ['on-jobs', 'On a job'],
          ]
        : [
            ['all', 'All'],
            ['yours', 'Your tests'],
            ['on-jobs', 'On a job'],
          ]
      : sims
      ? [
          ['all', 'All'],
          ['on-jobs', 'On your jobs'],
        ]
      : [
          ['all', 'All'],
          ['yours', 'Your tests'],
          ['vetter', 'Library'],
          ['on-jobs', 'On your jobs'],
        ]
  ) as [typeof testSource, string][];
  // Switching between Tests and Job simulations starts each list from All
  useEffect(() => setTestSource('all'), [kindTab]);
  const inSource = (t: AssessmentTest, src: typeof testSource) =>
    src === 'all' || (src === 'yours' ? ownList.includes(t) : src === 'vetter' ? libraryList.includes(t) : usedByOf(t).length > 0);
  // For the Corprax team, Your tests is every company's own tests, listed company by company
  const countFor = (src: typeof testSource) => (isPraxa && src === 'yours' && !sims ? yourGroups.reduce((n, c) => n + c.tests.length, 0) : allTests.filter((t) => inSource(t, src)).length);
  // A test's roles: its own, or for a company's test (which has none) the roles the library's tests of its category
  // are for, so it's filed beside them
  const rolesByCategory = new Map<string, TestRole[]>();
  for (const t of vetterTests) rolesByCategory.set(t.category, [...new Set([...(rolesByCategory.get(t.category) ?? []), ...(t.roles ?? [])])]);
  const rolesOf = (t: AssessmentTest): TestRole[] => {
    const roles = sectorRoles(t);
    return roles.length ? roles : rolesByCategory.get(t.category) ?? [];
  };
  const inField = (t: AssessmentTest, roles: TestRole[]) => rolesOf(t).some((r) => roles.includes(r));
  const sourced = allTests.filter((t) => inSource(t, testSource));
  const aiCount = sourced.filter(isAiTest).length;
  const aiLibrary = vetterTests.filter(isAiTest);
  const tq = testQuery.trim().toLowerCase();
  const grouped = !testField && !tq;
  // Tests on the company's jobs first, then its own, then the library
  const shownTests = sourced
    .filter((t) => !testField || (testField.label === AI_FIELD ? isAiTest(t) : inField(t, testField.roles)))
    .filter((t) => !tq || `${t.title} ${t.category} ${t.skillsTested.join(' ')}`.toLowerCase().includes(tq))
    .sort(
      (a, b) =>
        Number(usedByOf(b).length > 0) - Number(usedByOf(a).length > 0) ||
        Number(ownList.includes(b)) - Number(ownList.includes(a)) ||
        a.category.localeCompare(b.category) ||
        a.title.localeCompare(b.title)
    );
  // With nothing picked, the list is split under each industry's heading, in the menu's order; a test for roles in two
  // industries is under both, so each heading's count matches the menu's. Tests for no listed role go last
  const sections: { heading: string | null; tests: AssessmentTest[] }[] = grouped
    ? [
        // The AI competency tests are for every job, so first and under their own heading
        { heading: 'AI at Work (every job)', tests: shownTests.filter(isAiTest) },
        ...roleGroups.map((g) => ({ heading: g.industry, tests: shownTests.filter((t) => inField(t, g.roles)) })),
        { heading: 'Other', tests: shownTests.filter((t) => !isAiTest(t) && !roleGroups.some((g) => inField(t, g.roles))) },
      ].filter((sec) => sec.tests.length > 0)
    : [{ heading: null, tests: shownTests }];
  // The Candidates tab: the leads pipeline, or everyone on Corprax ranked for a job
  const [candidatesView, setCandidatesView] = useState<'leads' | 'browse' | 'ranked'>(leads ? 'leads' : browse ? 'browse' : 'ranked');
  const showRanked = section === 'candidates' && (candidatesView === 'ranked' || (candidatesView === 'leads' && !leads) || (candidatesView === 'browse' && !browse));
  const selectedJob = jobs.find((j) => j.id === selectedJobId) || jobs[0];

  // The test builder, open on a new test or one being edited
  const [building, setBuilding] = useState<{ initial?: AssessmentTest } | null>(null);
  const [savedMessage, setSavedMessage] = useState<string | null>(null);
  const saveTest = (test: AssessmentTest) => {
    if (building?.initial) onUpdateTest(test);
    else onCreateTest(test);
    setBuilding(null);
    setSavedMessage(
      `"${test.title}" saved. ${isPraxa ? 'Every candidate can take it from the Tests page.' : 'Add it to any of your jobs from the job.'}`
    );
    setTimeout(() => setSavedMessage(null), 5000);
  };
  // Tests written here can be edited; seeded ones come from code
  const editFor = (t: AssessmentTest) => (isEditable(t) ? () => setBuilding({ initial: t }) : undefined);
  // One way to edit a test made here: one made with AI goes back to the AI chat, one made by hand to the builder (where
  // Enhance with AI sits at the top)
  const editTest = (t: AssessmentTest) => (madeWithAI(t) ? onEditWithAI(t.id) : onEditByHand(t.id));
  const deleteTest = (t: AssessmentTest) => {
    const onJobs = allJobs.filter((j) => j.testIds.includes(t.id));
    const taken = getTestStats(t, allCandidates).candidatesRanked;
    const warnings = [
      onJobs.length ? `It comes off ${onJobs.length === 1 ? onJobs[0].title : `${onJobs.length} jobs`}, and candidates there won't be asked to take it.` : '',
      taken ? `${taken} ${taken === 1 ? 'person has' : 'people have'} taken it; their scores stay on their record but it won't show any more.` : '',
    ].filter(Boolean);
    if (window.confirm(`Delete ${t.title}? ${warnings.join(' ')} This can't be undone.`.replace(/\s+/g, ' '))) onDeleteTest(t.id);
  };

  // Every job simulation in the list can be edited and deleted. A job simulation is always changed in the AI chat. One
  // of Corprax's is first copied as the company's own (the shared one is left as it is for everyone else), and deleting
  // one of Corprax's takes it off the company's list only
  const editSim = (t: AssessmentTest) => {
    if (t.businessId === business?.id) return onEditWithAI(t.id);
    if (!business || !onCopyAndEdit) return onEditWithAI(t.id);
    const { familyId: _f, publicStatus: _p, publicAskedAt: _a, publicNote: _n, ...rest } = t;
    const copy: AssessmentTest = { ...rest, id: `test-custom-${Date.now()}`, type: 'custom', businessId: business.id, companyName: business.name, purpose: 'hiring', madeWith: 'ai' };
    onCopyAndEdit(copy);
  };
  const deleteSim = (t: AssessmentTest) => {
    if (t.businessId === business?.id || !onHideTest) return deleteTest(t);
    if (window.confirm(`Take ${t.title} off your list? It stays in Corprax's library for other companies, and any of your jobs using it keep it.`)) onHideTest(t.id);
  };

  const [editingBusiness, setEditingBusiness] = useState(false);
  return (
    <div className={`${section === 'tests' ? 'px-4 sm:px-6' : 'max-w-7xl mx-auto px-6'} py-8 space-y-8`}>
      {editingBusiness && business && onEditBusiness && (
        <BusinessInfoEditor
          business={business}
          onClose={() => setEditingBusiness(false)}
          onSave={(info) => {
            onEditBusiness(info);
            setEditingBusiness(false);
          }}
        />
      )}
      {/* Company Header: the Tests page has its own, like Your jobs */}
      {section !== 'tests' && (
      // The company's card, with its numbers as cards beside it: one row on wide screens, two by two under it on phones
      <div className={`grid grid-cols-2 gap-3 ${business ? 'lg:grid-cols-[minmax(0,2fr)_repeat(4,minmax(0,1fr))]' : 'lg:grid-cols-[minmax(0,2fr)_repeat(3,minmax(0,1fr))]'}`}>
        <div className="col-span-2 lg:col-span-1 bg-white border border-slate-200 rounded-2xl p-5 shadow-xs flex items-center gap-4 min-w-0">
          <div className="w-14 h-14 rounded-2xl overflow-hidden border border-slate-200 shrink-0 bg-slate-100 shadow-xs">
            <Pic
              src={business ? business.logo : recruiter.avatarUrl}
              alt={business ? business.name : 'Corprax'}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
          <div className="space-y-1 min-w-0 flex-1">
            <div className="flex items-center gap-2 min-w-0">
              <h1 className="text-xl font-bold text-slate-900 tracking-tight truncate">{business ? business.name : 'Corprax Talent Team'}</h1>
              {business && onEditBusiness && (
                <button
                  onClick={() => setEditingBusiness(true)}
                  className="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-slate-200 text-[11px] font-semibold text-slate-600 hover:border-indigo-300 hover:text-indigo-700"
                >
                  <Pencil className="w-3 h-3" />
                  Edit info
                </button>
              )}
            </div>
            <p className="text-xs text-slate-700 font-medium truncate">
              {recruiter.name} &middot; {recruiter.title}
            </p>
            {business && <p className="text-xs text-slate-500 truncate">{`${business.industry} · ${business.headquarters}`}</p>}
          </div>
        </div>
        {(
          [
            ['Open jobs', jobs.filter((j) => j.status === 'active').length, 'text-slate-900'],
            ['Total applicants', jobs.reduce((acc, j) => acc + j.applicantCount, 0), 'text-indigo-600'],
            ...(business ? [['Your tests', companyTests.length, 'text-emerald-600'] as const] : []),
            ['Candidates on Corprax', allCandidates.length, 'text-indigo-700'],
          ] as const
        ).map(([label, value, colour]) => (
          <div key={label} className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs flex flex-col justify-center min-w-0">
            <div className="text-xs text-slate-500 font-medium truncate">{label}</div>
            <div className={`text-2xl font-bold font-mono tabular-nums ${colour}`}>{value}</div>
          </div>
        ))}
      </div>
      )}

      {/* Candidates */}
      {section === 'candidates' && outcomes}
      {section === 'candidates' && (leads || browse) && (
        <div role="tablist" aria-label="Candidates" className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-1 text-xs font-semibold">
          {(
            [
              ...(leads ? [['leads', 'Your pipeline'] as const] : []),
              ...(browse ? [['browse', 'Everyone on Corprax'] as const] : []),
              ['ranked', 'Best fit for a job'] as const,
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              role="tab"
              aria-selected={candidatesView === id}
              onClick={() => setCandidatesView(id)}
              className={`px-3 py-1.5 rounded-md transition-colors ${
                candidatesView === id ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      )}
      {/* What each view is: the company's own people across its jobs, everyone on Corprax, or everyone ranked for one job */}
      {section === 'candidates' && (
        <p className="text-xs text-slate-500 -mt-1">
          {candidatesView === 'leads' && leads
            ? 'Everyone in your hiring, across all your jobs: who applied, who you sent tests to, and the stage they’re at. Each job’s page has just its own.'
            : candidatesView === 'browse' && browse
            ? 'Every candidate on Corprax, whether or not they’ve applied to you. Send any of them a job’s tests.'
            : 'Everyone on Corprax ranked for one of your jobs by their scores on its tests, applied or not.'}
        </p>
      )}
      {section === 'candidates' && leads && candidatesView === 'leads' && leads}
      {section === 'candidates' && browse && candidatesView === 'browse' && browse}
      {showRanked && !selectedJob && (
        <p className="text-xs text-slate-500">Post a job to start seeing ranked candidates.</p>
      )}
      {showRanked && selectedJob && (
        <div className="space-y-4">
          <div className="space-y-2">
            <h2 className="text-base font-bold text-slate-900">Best fit for a job</h2>
            <select
              value={selectedJob.id}
              onChange={(e) => setSelectedJobId(e.target.value)}
              aria-label="Job"
              className="px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs text-slate-900 font-semibold shadow-2xs max-w-full"
            >
              {jobs.map((j) => (
                <option key={j.id} value={j.id}>
                  {isPraxa ? `${j.companyName}: ${j.title}` : j.title}
                </option>
              ))}
            </select>
          </div>
          <JobCandidates key={selectedJob.id} job={selectedJob} allCandidates={allCandidates} testTitles={Object.fromEntries(tests.map((t) => [t.id, t.title]))} tests={tests} />
        </div>
      )}

      {/* Tests: the company's own and Corprax's library in one list */}
      {section === 'tests' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="space-y-1">
              <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Tests and job simulations</h1>
              <p className="text-sm text-slate-500 max-w-xl">
                {isPraxa
                  ? 'The Corprax library. Tests you write join it for every candidate.'
                  : `Yours and Corprax's library. Add any of them to a job from the job.`}
              </p>
            </div>
            {kindTab === 'sims' ? (
              <button onClick={() => onGenerateTest('I want to create a job simulation.')} className="create-border self-start px-4 py-2.5 text-sm font-semibold text-indigo-700 hover:text-indigo-900 rounded-lg flex items-center gap-2">
                <Sparkles className="w-4 h-4" />
                Create a job simulation
              </button>
            ) : (
            <div className="flex flex-wrap gap-2 self-start">
              <button
                onClick={() => onGenerateTest()}
                className="create-border px-4 py-2.5 text-sm font-semibold text-indigo-700 hover:text-indigo-900 rounded-lg flex items-center gap-2"
              >
                Create with AI
              </button>
              <button
                onClick={() => setBuilding({})}
                className="px-4 py-2.5 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg flex items-center gap-2 shadow-xs"
              >
                <Plus className="w-4 h-4" />
                Create a test
              </button>
            </div>
            )}
          </div>

          {/* Two kinds, clearly apart: skills tests (one skill, about 20 minutes) and job simulations (a whole working day) */}
          <div role="tablist" aria-label="Tests or job simulations" className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {(
              [
                ['tests', 'Skills tests', allTests.length, 'One skill at a time, about 20 minutes: hands-on tasks in the tool, such as a spreadsheet, SQL or code.', FileText],
                ['sims', 'Job simulations', simCount, 'A whole working day, about 40 minutes: the inbox, the job’s software and a curveball, in five timed parts.', Monitor],
              ] as const
            ).map(([id, label, count, blurb, Icon]) => {
              const on = kindTab === id;
              return (
                <button
                  key={id}
                  role="tab"
                  aria-selected={on}
                  onClick={() => setKindTab(id)}
                  className={`text-left p-4 rounded-xl border-2 transition-colors flex gap-3 ${on ? 'border-indigo-600 bg-indigo-50/60' : 'border-slate-200 bg-white hover:border-slate-300'}`}
                >
                  <span className={`w-10 h-10 shrink-0 rounded-lg flex items-center justify-center ${on ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-500'}`}>
                    <Icon className="w-5 h-5" />
                  </span>
                  <span className="min-w-0">
                    <span className="flex items-center gap-2">
                      <span className={`text-base font-bold ${on ? 'text-indigo-900' : 'text-slate-900'}`}>{label}</span>
                      <span className={`px-2 py-0.5 rounded-full text-xs font-semibold tabular-nums ${on ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-600'}`}>{count}</span>
                    </span>
                    <span className="block mt-0.5 text-xs text-slate-600">{blurb}</span>
                  </span>
                </button>
              );
            })}
          </div>

          {/* The Corprax team in the company view sees the page as one company, picked here */}
          {companyPicker && business && (
            <label className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
              <span className="font-semibold">Viewing as</span>
              <select
                value={business.id}
                onChange={(e) => companyPicker.onPick(e.target.value)}
                className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-semibold text-slate-900"
              >
                {businesses.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </label>
          )}

          {/* The Corprax Talent Team's own job simulations first */}
          {sims && isPraxa && (
            <section aria-labelledby="team-sims" className="space-y-3">
              <h2 id="team-sims" className="text-lg font-bold text-slate-900">
                Your job simulations <span className="font-normal text-slate-400 tabular-nums">{teamSims.length}</span>
              </h2>
              {teamSims.length === 0 ? (
                <div className="bg-white border border-dashed border-slate-300 rounded-xl px-5 py-8 text-center space-y-3">
                  <p className="text-sm text-slate-500">The Talent Team hasn't made any job simulations yet.</p>
                  <button onClick={() => onGenerateTest('I want to create a job simulation.')} className="create-border px-3 py-2 text-xs font-semibold text-indigo-700 hover:text-indigo-900 rounded-lg">
                    Create a job simulation
                  </button>
                </div>
              ) : (
                <ul className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100 overflow-hidden">
                  {teamSims.map((t) => (
                    <SimRow
                      key={t.id}
                      test={t}
                      tag={isPublic(t) ? 'In the library' : 'For hiring'}
                      usedBy={usedByOf(t)}
                      onOpen={() => onOpenTest(t.id)}
                      onSend={onSendTest ? () => onSendTest(t.id) : undefined}
                      onEdit={() => editSim(t)}
                      onDelete={() => deleteTest(t)}
                    />
                  ))}
                </ul>
              )}
            </section>
          )}

          {/* The company's own job simulations first, as Your tests is on the Tests tab */}
          {sims && (
            <section aria-labelledby="your-sims" className="space-y-3">
              <h2 id="your-sims" className="text-lg font-bold text-slate-900">
                {isPraxa ? 'Companies’ job simulations' : 'Your job simulations'} <span className="font-normal text-slate-400 tabular-nums">{companySims.length}</span>
              </h2>
              {companySims.length === 0 ? (
                <div className="bg-white border border-dashed border-slate-300 rounded-xl px-5 py-8 text-center space-y-3">
                  <p className="text-sm text-slate-500">{isPraxa ? 'No company has made a job simulation yet.' : "You haven't made any job simulations yet. Send one from the library below, or make your own."}</p>
                  <button onClick={() => onGenerateTest('I want to create a job simulation.')} className="create-border px-3 py-2 text-xs font-semibold text-indigo-700 hover:text-indigo-900 rounded-lg">
                    Create a job simulation
                  </button>
                </div>
              ) : (
                <ul className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100 overflow-hidden">
                  {[...companySims]
                    .sort((a, b) => madeAt(b) - madeAt(a))
                    .map((t) => (
                      <SimRow
                        key={t.id}
                        test={t}
                        tag={isPraxa ? businesses.find((b) => b.id === t.businessId)?.name ?? t.companyName ?? 'A company' : undefined}
                        usedBy={usedByOf(t)}
                        onOpen={() => onOpenTest(t.id)}
                        onSend={onSendTest && !isPraxa ? () => onSendTest(t.id) : undefined}
                        onEdit={() => editSim(t)}
                        onDelete={() => deleteSim(t)}
                      />
                    ))}
                </ul>
              )}
            </section>
          )}

          {/* The company's own tests first, each ready to change by asking Corprax or by hand */}
          {kindTab === 'tests' && !isPraxa && (
            <section aria-labelledby="your-tests" className="space-y-3">
              <h2 id="your-tests" className="text-lg font-bold text-slate-900">
                Your tests <span className="font-normal text-slate-400 tabular-nums">{companyTests.length}</span>
              </h2>
              {companyTests.length === 0 ? (
                <div className="bg-white border border-dashed border-slate-300 rounded-xl px-5 py-8 text-center space-y-3">
                  <p className="text-sm text-slate-500">You haven't made any tests yet.</p>
                  <div className="flex flex-wrap justify-center gap-2">
                    <button onClick={() => onGenerateTest()} className="create-border px-3 py-2 text-xs font-semibold text-indigo-700 hover:text-indigo-900 rounded-lg">
                      Create with AI
                    </button>
                    <button onClick={() => setBuilding({})} className="px-3 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:border-slate-400 rounded-lg">
                      Create a test
                    </button>
                  </div>
                </div>
              ) : (
                <ul className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100 overflow-hidden">
                  {[...companyTests]
                    .sort((a, b) => madeAt(b) - madeAt(a))
                    .map((t) => (
                      <YourTestRow
                        key={t.id}
                        test={t}
                        usedBy={usedByOf(t)}
                        onOpen={() => onOpenTest(t.id)}
                        onEdit={() => editTest(t)}
                        onDelete={() => deleteTest(t)}
                      />
                    ))}
                </ul>
              )}
            </section>
          )}

          {savedMessage && (
            <div className="p-4 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs rounded-xl flex items-center gap-3 shadow-xs">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span className="font-medium">{savedMessage}</span>
            </div>
          )}

          {(
          <dl className="grid grid-cols-2 md:grid-cols-4 gap-px bg-slate-200 rounded-xl overflow-hidden border border-slate-200">
            {[
              { label: sims ? 'In the library' : 'Tests', value: allTests.length },
              sims
                ? { label: 'Made by you', value: isPraxa ? teamSims.length : companySims.length }
                : { label: isPraxa ? 'Written in the builder' : 'Written by you', value: isPraxa ? vetterTests.filter(isEditable).length : companyTests.length },
              { label: isPraxa ? 'On a job' : 'On your jobs', value: allTests.filter((t) => usedByOf(t).length > 0).length },
              { label: 'Drafts', value: shownDrafts.length },
            ].map((st) => (
              <div key={st.label} className="bg-white px-5 py-4">
                <dt className="text-xs text-slate-500">{st.label}</dt>
                <dd className="text-2xl font-bold text-slate-900 font-mono tabular-nums">{st.value}</dd>
              </div>
            ))}
          </dl>
          )}

          {/* Tests still being written */}
          {shownDrafts.length > 0 && (
            <div className="space-y-3">
              <div>
                <h2 className="text-sm font-bold text-slate-900">Drafts</h2>
                <p className="text-xs text-slate-500">Only {business ? 'your company' : 'the Corprax team'} can see these. Candidates can't take them until they're saved.</p>
              </div>
              <ul className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {shownDrafts.map((d) => (
                  <DraftCard
                    key={d.id}
                    draft={d}
                    job={allJobs.find((j) => j.id === d.jobId)}
                    showCompany={isPraxa}
                    onContinue={d.messages?.length ? () => onContinueDraft(d) : undefined}
                    onEdit={() => onEditDraftByHand(d)}
                    onDelete={() => window.confirm(`Delete the draft "${d.test.title}"? This can't be undone.`) && onDeleteDraft(d.id)}
                  />
                ))}
              </ul>
            </div>
          )}

          {(<>
          {/* AI at Work: one row that slides sideways, and the rest on their own list */}
          {!sims && !testField && !tq && aiLibrary.length > 0 && (
            <section className="pt-2 space-y-3" aria-label="AI at Work tests">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold text-slate-900 inline-flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-violet-600" />
                    AI at Work
                  </h2>
                  <p className="text-xs text-slate-500">For every job: how well candidates work with AI. Send one on its own or add it to any job.</p>
                </div>
                <button onClick={() => setTestField({ label: AI_FIELD, roles: [] })} className="text-xs font-semibold text-indigo-700 hover:underline" data-ref="biz-ai-explore">
                  Explore all {aiLibrary.length} AI at Work tests →
                </button>
              </div>
              <DriftStrip
                items={aiLibrary}
                itemKey={(t) => t.id}
                label="AI at Work tests"
                gapClass="pr-3"
                render={(t) => (
                  <div className="w-72 h-full bg-white border border-slate-200 rounded-xl p-4 flex flex-col gap-2">
                    <button onClick={() => onOpenTest(t.id)} className="text-left group">
                      <span className="block text-[11px] font-medium text-violet-700">AI at Work · every job</span>
                      <span className="block text-sm font-semibold text-slate-900 group-hover:text-indigo-700">{t.title}</span>
                    </button>
                    <p className="text-xs text-slate-600 line-clamp-3">{t.description}</p>
                    <div className="mt-auto flex items-center justify-between gap-2 pt-1">
                      <span className="text-[11px] text-slate-500">~{t.estimatedMinutes} min · {t.totalQuestions} tasks</span>
                      {onSendTest && !isPraxa ? (
                        <button onClick={() => onSendTest(t.id)} className="px-3 py-1.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg inline-flex items-center gap-1.5">
                          <Send className="w-3.5 h-3.5" />
                          Send
                        </button>
                      ) : (
                        <button onClick={() => onOpenTest(t.id)} className="px-3 py-1.5 text-xs font-semibold text-indigo-700 border border-indigo-200 rounded-lg">
                          Open
                        </button>
                      )}
                    </div>
                  </div>
                )}
              />
            </section>
          )}
          <div className="pt-2">
            {testField?.label === AI_FIELD ? (
              <>
                <button onClick={() => setTestField(null)} className="text-xs font-semibold text-slate-500 hover:text-slate-800">
                  ← All tests
                </button>
                <h2 className="text-lg font-bold text-slate-900 inline-flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-violet-600" />
                  AI at Work tests
                </h2>
                <p className="text-xs text-slate-500">For every job: briefing and checking AI agents, automations, APIs and AI tools, and keeping data safe. Each about 20 minutes, scored on Corprax’s AI competencies. Send one to candidates or add it to a job.</p>
              </>
            ) : (
              <>
                <h2 className="text-lg font-bold text-slate-900">{sims ? 'Corprax library job simulations' : isPraxa ? "Corprax's library" : 'All tests'}</h2>
                <p className="text-xs text-slate-500">
                  {sims
                    ? isPraxa
                      ? 'The ready-made ones every company can send.'
                      : 'Ready-made by Corprax: send one as it is, add it to a job, or edit it to make your own copy.'
                    : isPraxa
                    ? 'The tests every candidate can take.'
                    : "Yours and Corprax's library together, to add to any job."}
                </p>
              </>
            )}
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-[15rem_minmax(0,1fr)] gap-6 items-start">
          {/* Browse by industry and role, as candidates do */}
          <aside className="hidden lg:block bg-white border border-slate-200 rounded-xl p-4 space-y-4 lg:sticky lg:top-6 lg:max-h-[calc(100vh-3rem)] lg:overflow-y-auto lg:overscroll-contain [scrollbar-width:thin]">
            <div className="space-y-1">
              <h2 className="text-sm font-bold text-slate-900 mb-2">Browse by role</h2>
              <RoleButton label={sims ? 'All library sims' : 'All tests'} count={sourced.length} active={!testField} onClick={() => setTestField(null)} />
            </div>
            {/* The AI competency tests: for every job, so above the roles */}
            {aiCount > 0 && (
              <div className="space-y-1">
                <div className="text-[10px] font-mono uppercase tracking-wider font-semibold px-2 text-violet-600">For every job</div>
                <RoleButton label={AI_FIELD} count={aiCount} active={testField?.label === AI_FIELD} onClick={() => setTestField({ label: AI_FIELD, roles: [] })} />
              </div>
            )}
            {roleGroups.map((group) => (
              <div key={group.industry} className="space-y-1">
                <button
                  onClick={() => setTestField({ label: group.industry, roles: group.roles })}
                  aria-pressed={testField?.label === group.industry}
                  className={`w-full flex items-center justify-between text-left text-[10px] font-mono uppercase tracking-wider font-semibold px-2 hover:text-indigo-700 ${
                    testField?.label === group.industry ? 'text-indigo-700' : 'text-slate-400'
                  }`}
                >
                  <span>{group.industry}</span>
                  <span className="tabular-nums">{sourced.filter((t) => inField(t, group.roles)).length}</span>
                </button>
                {group.roles.map((role) => (
                  <RoleButton
                    key={role}
                    label={role}
                    count={sourced.filter((t) => inField(t, [role])).length}
                    active={testField?.label === role}
                    onClick={() => setTestField({ label: role, roles: [role] })}
                  />
                ))}
              </div>
            ))}
          </aside>

          <div className="space-y-4 min-w-0">
          {/* Find a test */}
          <div className="flex flex-col md:flex-row md:items-center gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={testQuery}
                onChange={(e) => setTestQuery(e.target.value)}
                placeholder="Search by name, skill or category"
                aria-label={`Search ${noun}`}
                className="w-full pl-9 pr-3 py-2 bg-white border border-slate-300 rounded-lg text-sm focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
              />
            </div>
            <div role="tablist" aria-label="Which tests" className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-1 text-xs font-semibold self-start">
              {sourceTabs.map(([id, label]) => (
                <button
                  key={id}
                  role="tab"
                  aria-selected={testSource === id}
                  onClick={() => setTestSource(id)}
                  className={`px-3 py-1.5 rounded-md transition-colors ${testSource === id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-800'}`}
                >
                  {label} <span className="font-mono text-slate-400">{countFor(id)}</span>
                </button>
              ))}
            </div>
            <select
              value={testField?.label ?? ''}
              onChange={(e) => {
                const v = e.target.value;
                const group = roleGroups.find((g) => g.industry === v);
                setTestField(!v ? null : v === AI_FIELD ? { label: v, roles: [] } : group ? { label: v, roles: group.roles } : { label: v, roles: [v as TestRole] });
              }}
              aria-label="Role"
              className="lg:hidden px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm self-start"
            >
              <option value="">All roles</option>
              {aiCount > 0 && <option value={AI_FIELD}>AI at Work (every job)</option>}
              {roleGroups.map((g) => (
                <optgroup key={g.industry} label={g.industry}>
                  <option value={g.industry}>All of {g.industry}</option>
                  {g.roles.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </div>

          {isPraxa && testSource === 'yours' && !sims ? (
            <div className="space-y-2">
              <p className="text-xs text-slate-500">Tests made here, newest first: the Corprax team's own (saved to the library), then each company's for its jobs.</p>
              {yourGroups.length === 0 ? (
                <p className="bg-white border border-dashed border-slate-300 rounded-xl px-5 py-6 text-center text-sm text-slate-500">No tests made here yet.</p>
              ) : (
                <div className="bg-white border border-slate-200 rounded-xl overflow-hidden divide-y divide-slate-200">
                  {yourGroups.map((c) => (
                    <div key={c.id}>
                      <div className="px-4 py-2.5 bg-slate-50 flex items-baseline justify-between gap-3">
                        <h3 className="text-sm font-semibold text-slate-900">{c.name}</h3>
                        <span className="text-xs font-mono text-slate-400 tabular-nums">
                          {c.tests.length} {c.tests.length === 1 ? 'test' : 'tests'}
                        </span>
                      </div>
                      <ul className="divide-y divide-slate-100">
                        {c.id === 'vetter'
                          ? c.tests.map((t) => (
                              <YourTestRow
                                key={t.id}
                                test={t}
                                usedBy={usedByOf(t)}
                                onOpen={() => onOpenTest(t.id)}
                                onEdit={() => editTest(t)}
                                onDelete={() => deleteTest(t)}
                              />
                            ))
                          : c.tests.map((t) => (
                          <li key={t.id}>
                            <button onClick={() => onOpenTest(t.id)} className="w-full text-left px-4 py-2.5 hover:bg-slate-50 flex flex-wrap items-center gap-x-3 gap-y-1">
                              <span className="text-sm font-medium text-slate-900 break-words min-w-0">{t.title}</span>
                              <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${madeWithAI(t) ? 'bg-indigo-50 text-indigo-700' : 'bg-slate-100 text-slate-600'}`}>
                                {madeWithAI(t) ? 'Made with AI' : 'Made by hand'}
                              </span>
                              {t.publicStatus && (
                                <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-900 text-white">
                                  {t.publicStatus === 'approved' ? 'Public' : t.publicStatus === 'pending' ? 'Waiting for approval' : 'Not approved'}
                                </span>
                              )}
                              <span className="ml-auto text-xs text-slate-500 tabular-nums">
                                {levelName(t.difficulty)} &middot; ~{t.estimatedMinutes} min
                                {madeAt(t) ? <> &middot; {new Date(madeAt(t)).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: '2-digit' })}</> : null}
                              </span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="hidden md:grid grid-cols-[minmax(0,1fr)_4.5rem_3.5rem_2.5rem_5rem] gap-3 px-5 py-2.5 bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <span>{sims ? 'Job simulation' : 'Test'}</span>
              <span>Length</span>
              <span className="text-right">Ranked</span>
              <span className="text-right">Jobs</span>
              <span />
            </div>
            {shownTests.length === 0 ? (
              <p className="px-5 py-8 text-center text-sm text-slate-500">
                {testSource === 'yours' && ownList.length === 0
                  ? sims
                    ? "You haven't made any job simulations yet. Use Create a job simulation above."
                    : "You haven't written any tests yet. Use Create a test above."
                  : `No ${noun} match.`}
              </p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {sections.flatMap(({ heading, tests: inSection }) => [
                  ...(heading
                    ? [
                        <li key={`h-${heading}`} className="px-5 pt-5 pb-2 bg-slate-50/70 flex items-baseline justify-between gap-3">
                          <h3 className="text-[11px] font-mono uppercase tracking-wider font-semibold text-slate-500">{heading}</h3>
                          <span className="text-[11px] font-mono text-slate-400 tabular-nums">{inSection.length}</span>
                        </li>,
                      ]
                    : []),
                  ...inSection.map((t) => {
                    const own = t.type === 'custom' && !isPraxa && t.businessId === business.id;
                    if (sims)
                      return (
                        <TestRow
                          key={`${heading ?? ''}-${t.id}`}
                          test={t}
                          own={own}
                          usedBy={usedByOf(t)}
                          ranked={getTestStats(t, allCandidates).candidatesRanked}
                          onOpen={() => onOpenTest(t.id)}
                          onEdit={() => editSim(t)}
                          onDelete={own || !isPraxa ? () => deleteSim(t) : undefined}
                          onSend={onSendTest && !isPraxa ? () => onSendTest(t.id) : undefined}
                        />
                      );
                    return (
                      <TestRow
                        key={`${heading ?? ''}-${t.id}`}
                        test={t}
                        own={own}
                        usedBy={usedByOf(t)}
                        ranked={getTestStats(t, allCandidates).candidatesRanked}
                        onOpen={() => onOpenTest(t.id)}
                        // The Corprax team edits any library test; Enhance with AI is in the builder for one made by hand
                        onEdit={own || isPraxa ? () => editTest(t) : undefined}
                        // The Corprax team can delete library tests written in the builder; the built-in ones stay
                        onDelete={own ? () => deleteTest(t) : isPraxa && isEditable(t) ? () => deleteTest(t) : undefined}
                        // An AI at Work test goes straight to candidates (onto a job, or a new one), like a job simulation
                        onSend={isAiTest(t) && onSendTest && !isPraxa ? () => onSendTest(t.id) : undefined}
                      />
                    );
                  }),
                ])}
              </ul>
            )}
          </div>
          )}
          </div>
          </div>
          </>)}
        </div>
      )}

      {building && (
        <TestBuilder
          business={business}
          initial={building.initial}
          onSave={saveTest}
          // Only new tests can be kept as drafts; a saved test is edited in place
          onSaveDraft={
            building.initial
              ? undefined
              : async (test) => {
                  if (await onSaveDraft({ id: `draft-${Date.now()}`, businessId: business?.id ?? '', test, updatedAt: '' })) setBuilding(null);
                }
          }
          onCancel={() => setBuilding(null)}
        />
      )}
    </div>
  );
};

// One test on one line: what it is and whose, how long, how it's doing, the jobs it's on, and what can be done to it
const TestRow: React.FC<{
  test: AssessmentTest;
  own: boolean;
  usedBy: JobPosting[];
  ranked: number;
  onOpen: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
  // Rebuilds it with the AI as a full, in-depth test
  onDeepen?: () => void;
  // Opens it in the test chat to change by asking
  onAiEdit?: () => void;
  // Sends it to candidates (on a job)
  onSend?: () => void;
}> = ({ test, own, usedBy, ranked, onOpen, onEdit, onDelete, onDeepen, onAiEdit, onSend }) => {
  const stop = (fn: () => void) => (e: React.MouseEvent) => {
    e.stopPropagation();
    fn();
  };
  return (
    <li
      onClick={onOpen}
      className="grid grid-cols-[minmax(0,1fr)_auto] md:grid-cols-[minmax(0,1fr)_4.5rem_3.5rem_2.5rem_5rem] gap-x-3 gap-y-1 items-center px-5 py-3.5 cursor-pointer hover:bg-slate-50/80 transition-colors"
    >
      <div className="min-w-0">
        {/* The name in full, wrapping if it's long; the badges follow it */}
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 min-w-0">
          <span className="text-sm font-semibold text-slate-900 break-words min-w-0">{test.title}</span>
          {own && <span className="shrink-0 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-900 text-white">Yours</span>}
          {own && test.publicStatus && (
            <span
              title={test.publicStatus === 'rejected' && test.publicNote ? `Not approved: ${test.publicNote}` : undefined}
              className={`shrink-0 text-[10px] font-semibold px-1.5 py-0.5 rounded ${
                test.publicStatus === 'rejected' ? 'bg-rose-700 text-white' : 'bg-slate-900 text-white'
              }`}
            >
              {test.publicStatus === 'approved' ? 'Public' : test.publicStatus === 'pending' ? 'Waiting for approval' : 'Not approved'}
            </span>
          )}
        </div>
        <div className="text-xs text-slate-500 truncate">
          {test.category} &middot; {levelName(test.difficulty)}
          {/* Another company's test from the public library says whose it is */}
          {!own && test.type === 'custom' && test.companyName && <> &middot; by {test.companyName}</>}
          {createdLabel(test) && <> &middot; {createdLabel(test)}</>}
          <span className="md:hidden">
            {' '}
            &middot; ~{test.estimatedMinutes} min &middot; {usedBy.length ? `on ${usedBy.length} ${usedBy.length === 1 ? 'job' : 'jobs'}` : 'not on a job'}
          </span>
        </div>
      </div>
      <div className="hidden md:block text-xs text-slate-600 font-mono tabular-nums">
        ~{test.estimatedMinutes} min
        <div className="text-slate-400">
          {test.totalQuestions} {test.totalQuestions === 1 ? 'task' : 'tasks'}
        </div>
      </div>
      <div className="hidden md:block text-right text-xs font-mono tabular-nums text-slate-700">{ranked}</div>
      <div className="hidden md:block text-right text-xs min-w-0">
        {usedBy.length ? (
          <span className="block truncate font-medium font-mono tabular-nums text-slate-800" title={usedBy.map((j) => j.title).join(', ')}>
            {usedBy.length}
          </span>
        ) : (
          <span className="text-slate-300">&ndash;</span>
        )}
      </div>
      <div className="flex items-center justify-end gap-2">
        {onSend && (
          <button onClick={stop(onSend)} title="Send to candidates" aria-label={`Send ${test.title} to candidates`} className="px-2 py-1 text-[11px] font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-md inline-flex items-center gap-1">
            <Send className="w-3 h-3" />
            Send
          </button>
        )}
        {onEdit && (
          <button onClick={stop(onEdit)} title="Edit" aria-label={`Edit ${test.title}`} className="text-slate-400 hover:text-indigo-700">
            <Pencil className="w-3.5 h-3.5" />
          </button>
        )}
        {onDelete && (
          <button onClick={stop(onDelete)} title="Delete test" aria-label={`Delete ${test.title}`} className="text-slate-400 hover:text-rose-600">
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    </li>
  );
};

// The standalone AI competency tests (src/data/modules/aiAtWork.ts): for every job, browsed under their own heading
const AI_FIELD = 'AI at Work';
const isAiTest = (t: AssessmentTest) => t.category === 'AI at Work';

// When a company's test was made, from its id (test-custom-<ms>); 0 when the id doesn't say
const madeAt = (t: AssessmentTest) => Number(t.id.match(/-(\d{12,})$/)?.[1] ?? 0);
// "Created 24 Nov 2026, 14:32" for a test the company (or the Corprax team) made in the app; Corprax's built-in tests say so
const createdLabel = (t: AssessmentTest) => {
  const ms = madeAt(t);
  if (!ms) return t.type === 'standard' ? 'Corprax library' : null;
  const d = new Date(ms);
  return `Created ${d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}, ${d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`;
};

// One of the company's own tests: its name and a line on what it is, with Edit with AI first and quieter by-hand
// edit and delete beside it
// A job simulation in a list: its day in short, the jobs it's on, and sending it to candidates
const SimRow: React.FC<{
  test: AssessmentTest;
  // Whose it is: the company's own or Corprax's
  tag?: string;
  usedBy: JobPosting[];
  onOpen: () => void;
  onSend?: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
}> = ({ test, tag, usedBy, onOpen, onSend, onEdit, onDelete }) => (
  <li className="flex items-center gap-3 px-4 py-3 hover:bg-slate-50/70">
    <span className="w-9 h-9 shrink-0 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center" aria-hidden="true">
      <Monitor className="w-4 h-4" />
    </span>
    <button onClick={onOpen} className="min-w-0 flex-1 text-left">
      <span className="flex items-center gap-2 min-w-0">
        <span className="text-sm font-semibold text-slate-900 truncate">{test.title}</span>
        {tag && <span className="shrink-0 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider rounded bg-slate-100 text-slate-600">{tag}</span>}
      </span>
      <span className="block text-xs text-slate-500 truncate">
        {test.roles?.[0] ?? test.category} &middot; ~{test.estimatedMinutes} min &middot; {usedBy.length ? (usedBy.length === 1 ? `On ${usedBy[0].title}` : `On ${usedBy.length} jobs`) : 'Not on a job yet'}
        {createdLabel(test) && <> &middot; {createdLabel(test)}</>}
      </span>
    </button>
    {onSend && (
      <button onClick={onSend} className="shrink-0 px-3 py-1.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg inline-flex items-center gap-1.5">
        <Send className="w-3.5 h-3.5" />
        Send to candidates
      </button>
    )}
    {onEdit && (
      <button onClick={onEdit} aria-label={`Edit ${test.title}`} title="Edit" className="shrink-0 p-1.5 text-slate-400 hover:text-indigo-700 rounded-md hover:bg-slate-100">
        <Pencil className="w-4 h-4" />
      </button>
    )}
    {onDelete && (
      <button onClick={onDelete} aria-label={`Delete ${test.title}`} title="Delete" className="shrink-0 p-1.5 text-slate-400 hover:text-rose-600 rounded-md hover:bg-slate-100">
        <Trash2 className="w-4 h-4" />
      </button>
    )}
  </li>
);

const YourTestRow: React.FC<{
  test: AssessmentTest;
  usedBy: JobPosting[];
  onOpen: () => void;
  onEdit: () => void;
  onDelete: () => void;
}> = ({ test, usedBy, onOpen, onEdit, onDelete }) => (
  <li className="flex items-center gap-3 px-4 py-3 hover:bg-slate-50/70">
    <button onClick={onOpen} className="min-w-0 flex-1 text-left">
      <span className="block text-sm font-semibold text-slate-900 truncate">{test.title}</span>
      <span className="block text-xs text-slate-500 truncate">
        {madeWithAI(test) ? 'Made with AI' : 'Made by hand'} &middot; {levelName(test.difficulty)} &middot; ~{test.estimatedMinutes} min &middot;{' '}
        {usedBy.length ? (usedBy.length === 1 ? usedBy[0].title : `${usedBy.length} jobs`) : 'Not on a job'}
        {createdLabel(test) && <> &middot; {createdLabel(test)}</>}
      </span>
    </button>
    <button
      onClick={onEdit}
      title={madeWithAI(test) ? 'Edit: opens the AI chat it was made in' : 'Edit: opens the builder, with Enhance with AI at the top'}
      aria-label={`Edit ${test.title}`}
      className="shrink-0 p-1.5 text-slate-400 hover:text-indigo-700 rounded-lg"
    >
      <Pencil className="w-3.5 h-3.5" />
    </button>
    <button onClick={onDelete} title="Delete test" aria-label={`Delete ${test.title}`} className="shrink-0 p-1.5 text-slate-400 hover:text-rose-600 rounded-lg">
      <Trash2 className="w-3.5 h-3.5" />
    </button>
  </li>
);

// A test still being written: what it is so far, and ways to carry on or throw it away
const DraftCard: React.FC<{
  draft: TestDraft;
  job?: JobPosting;
  showCompany: boolean;
  onContinue?: () => void;
  onEdit: () => void;
  onDelete: () => void;
}> = ({ draft, job, showCompany, onContinue, onEdit, onDelete }) => {
  const t = draft.test;
  const minutes = t.questions.reduce((sum, q) => sum + q.timeLimitMinutes, 0);
  const saved = new Date(draft.updatedAt);
  return (
    <li className="bg-white border border-dashed border-slate-300 rounded-xl p-5 space-y-3">
      <div className="flex items-start gap-3">
        <FileText className="w-4 h-4 text-slate-400 mt-0.5 shrink-0" />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <button onClick={onContinue ?? onEdit} className="text-sm font-bold text-slate-900 hover:text-indigo-700 truncate text-left" title="Reopen this draft">
              {t.title}
            </button>
            <span className="shrink-0 px-1.5 py-0.5 rounded bg-indigo-50 text-slate-800 text-[10px] font-semibold">{draft.editsTestId ? 'Unsaved changes' : 'Draft'}</span>
          </div>
          <p className="text-[11px] text-slate-500">
            {t.questions.length} {t.questions.length === 1 ? 'question' : 'questions'} &middot; ~{minutes} min &middot; {levelName(t.difficulty)}
            {job && ` · for ${showCompany ? `${job.companyName}: ` : ''}${job.title}`}
            {!job && showCompany && t.companyName && ` · ${t.companyName}`}
          </p>
          {!Number.isNaN(saved.getTime()) && (
            <p className="text-[11px] text-slate-400">Saved {saved.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })} at {saved.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}</p>
          )}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {onContinue && (
          <button onClick={onContinue} className="px-3 py-1.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5" />
            Continue with AI
          </button>
        )}
        <button
          onClick={onEdit}
          className={`px-3 py-1.5 text-xs font-semibold rounded-lg flex items-center gap-1.5 ${
            onContinue ? 'text-slate-700 bg-white border border-slate-300 hover:border-indigo-400' : 'text-white bg-indigo-600 hover:bg-indigo-700'
          }`}
        >
          <Pencil className="w-3.5 h-3.5" />
          Edit by hand
        </button>
        <button onClick={onDelete} className="ml-auto px-2 py-1.5 text-xs font-semibold text-slate-500 hover:text-rose-700 flex items-center gap-1" aria-label={`Delete the draft ${t.title}`}>
          <Trash2 className="w-3.5 h-3.5" />
          Delete
        </button>
      </div>
    </li>
  );
};

const RoleButton: React.FC<{ label: string; count: number; active: boolean; onClick: () => void }> = ({ label, count, active, onClick }) => (
  <button
    onClick={onClick}
    aria-pressed={active}
    className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-md text-xs text-left transition-colors ${active ? 'bg-indigo-50 text-indigo-700 font-semibold' : 'text-slate-700 hover:bg-slate-50'}`}
  >
    <span>{label}</span>
    <span className="font-mono text-[11px] text-slate-400 tabular-nums">{count}</span>
  </button>
);
