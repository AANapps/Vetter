import { CANDIDATE_SCORES } from '../lib/features';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Check, Clock, ListChecks, Monitor, Play, Search, X } from 'lucide-react';
import { AiSpark } from './icons';
import { AssessmentTest, JobPosting, TEST_DIFFICULTIES, TestDifficulty, TestRole, User, isJobSim, isPublic, levelName } from '../types';
import { ROLE_SECTIONS, TestField, TestSection } from '../lib/testRoles';
import { isMainVersion, levelsOf } from '../lib/testLevels';
import { testHidden, useLibraryVisibility } from '../lib/libraryVisibility';
import { SectorId, testInSector } from '../lib/sectors';
import { getBestTestScore } from '../lib/matchingAlgorithm';
import { getTestStats } from '../lib/leaderboard';
import { jobsUsing } from '../lib/demand';
import { CAPABILITIES } from '../lib/capabilities';
import { LevelPicker } from './LevelPicker';
import { BrandSparkle } from './Brand';
import { browseFromUrl, browseUrl, slugOf } from '../lib/testsUrl';
import { replacePage } from '../lib/back';

/**
 * Corprax's tests, laid out for someone who has never been here. With no role picked it asks what job they want (or
 * lets them search everything). With a role, it's the catalogue for it: a header, the role's tests as numbered steps,
 * and a card for each module. Progress and the next test to take live on Home, not here. A group of roles (an industry, or a field from Home) is a grid of
 * its tests. Every card says the same few things in words: level, minutes, questions, their best and one button.
 */

interface TestsBrowserProps {
  candidate: User;
  allCandidates: User[];
  tests: AssessmentTest[];
  jobs: JobPosting[];
  sector: SectorId;
  testField: TestField | null;
  onTestFieldChange: (field: TestField | null) => void;
  onOpenTest: (testId: string) => void;
  onStartTest: (test: AssessmentTest) => void;
  // Seen by a company (signed out on corprax.app): written for hiring, job simulations first (user, 2026-12-08)
  forBusiness?: boolean;
  // Signed out on the candidate site: why a test needs an account, or null when it can be started now
  needsAccount?: (test: AssessmentTest) => string | null;
}

type Status = 'all' | 'todo' | 'done';

// The AI competency tests (src/data/modules/aiAtWork.ts): for every job, with their own page
const AI_FIELD = 'AI at Work';
const isAiTest = (t: AssessmentTest) => t.category === 'AI at Work';

const levelLabel = (d: TestDifficulty | string) => (d === 'Junior' ? 'Beginner' : levelName(d));
const isSim = (t: AssessmentTest, sec?: TestSection) => /simulation/i.test(sec?.label ?? '') || /simulation/i.test(t.title);

export const TestsBrowser: React.FC<TestsBrowserProps> = ({ candidate, allCandidates, tests, jobs, sector, testField, onTestFieldChange, onOpenTest, onStartTest, forBusiness, needsAccount }) => {
  const visibility = useLibraryVisibility();
  const [q, setQText] = useState(() => browseFromUrl().q);
  const [levels, setLevels] = useState<TestDifficulty[]>([]);
  const [status, setStatus] = useState<Status>('all');
  const [cardLevels, setCardLevels] = useState<Record<string, string>>({});
  // The category picked in the list on the left: Job simulations, or a skills-test category (Databases, Spreadsheets, ...)
  const [category, setCategoryId] = useState<string | null>(() => browseFromUrl().category || null);
  // A search looks through every test, whatever category or filters were on; picking a category drops the search and
  // shows everything in it (user, 2026-12-30)
  const clearFilters = () => (setLevels([]), setStatus('all'));
  const setQ = (next: string) => {
    if (next.trim() && !q.trim()) clearFilters();
    setQText(next);
  };
  const setCategory = (id: string) => (clearFilters(), setQText(''), setCategoryId(slugOf(id)));
  // Kept in the address, so it can be linked, and back and refresh return to it
  const wasOnField = useRef(testField);
  useEffect(() => {
    // Back from one job's tests: the search or category that was there before
    if (wasOnField.current && !testField) {
      wasOnField.current = null;
      const at = browseFromUrl();
      setQText(at.q);
      setCategoryId(at.category || null);
      return;
    }
    wasOnField.current = testField;
    const url = testField ? null : browseUrl(q, category);
    if (url !== null && url !== window.location.pathname + window.location.search) replacePage(url);
  }, [q, category, testField]);
  const simOf = (t: AssessmentTest) => isJobSim(t) || isSim(t);
  // A list split in two, each half under its own heading
  const splitList = (list: AssessmentTest[], render: (t: AssessmentTest) => React.ReactNode) => {
    const skills = list.filter((t) => !simOf(t));
    const days = list.filter(simOf);
    return (
      <div className="space-y-8">
        {skills.length > 0 && (
          <section className="space-y-3">
            {sectionTitle(`Skills tests (${skills.length})`, 'One skill at a time, about 20 minutes, hands-on in the tool.')}
            <ul className={grid}>{skills.map(render)}</ul>
          </section>
        )}
        {days.length > 0 && (
          <section className="space-y-3">
            {sectionTitle(`Job simulations (${days.length})`, 'A whole working day in the role, about 40 minutes.')}
            <ul className={grid}>{days.map(render)}</ul>
          </section>
        )}
      </div>
    );
  };

  // Corprax's tests in the sector shown, each once (its levels are picked on its card)
  const library = useMemo(
    () => tests.filter((t) => isPublic(t) && isMainVersion(t) && (sector === 'all' || testInSector(sector)(t)) && !testHidden(visibility, t)),
    [tests, sector, visibility]
  );
  const best = (t: AssessmentTest) => {
    const scores = levelsOf(t, tests)
      .map((v) => getBestTestScore(candidate, v.id))
      .filter((s): s is number => s !== undefined);
    return scores.length ? Math.max(...scores) : undefined;
  };
  // No pass marks: a test is done once it has a score
  const passed = (t: AssessmentTest) => best(t) !== undefined;
  const easiest = (t: AssessmentTest) => Math.min(...levelsOf(t, tests).map((v) => TEST_DIFFICULTIES.indexOf(v.difficulty)));
  const availableLevels = TEST_DIFFICULTIES.filter((d) => library.some((t) => levelsOf(t, tests).some((v) => v.difficulty === d)));

  const testsFor = (role: TestRole) => library.filter((t) => t.roles?.includes(role));
  const pathFor = (role: TestRole) =>
    (ROLE_SECTIONS[role] ?? []).map((sec) => ({ sec, test: library.find((t) => t.id === sec.testIds[0]) })).filter((m): m is { sec: TestSection; test: AssessmentTest } => !!m.test);

  // Every word of the search is found in the text (so "data sql" finds a Data Analysis test on SQL)
  const hits = (text: string) => {
    const lower = text.toLowerCase();
    return q.trim().toLowerCase().split(/\s+/).every((w) => lower.includes(w));
  };
  // Filters shared by every list
  const matches = (t: AssessmentTest) =>
    (!q.trim() || hits(`${t.title} ${t.category} ${(t.roles ?? []).join(' ')} ${t.description} ${t.skillsTested.join(' ')}`)) &&
    (!levels.length || levelsOf(t, tests).some((v) => levels.includes(v.difficulty))) &&
    (status === 'all' || (status === 'done' ? passed(t) : !passed(t)));

  const role = testField && testField.roles.length === 1 ? testField.roles[0] : null;
  const path = role ? pathFor(role) : [];

  // ---------- One test's card: the same frosted card everywhere on these pages ----------
  const card = (main: AssessmentTest, opts: { step?: number; label?: string; blurb?: string; sim?: boolean; slide?: boolean } = {}) => {
    const versions = levelsOf(main, tests);
    const t = versions.find((v) => v.id === cardLevels[main.id]) ?? versions.find((v) => levels.includes(v.difficulty)) ?? main;
    const score = getBestTestScore(candidate, t.id);
    const top = best(main);
    const ok = top !== undefined;
    const taken = getTestStats(t, allCandidates).candidatesRanked;
    const wanted = jobsUsing(main, tests, jobs);
    const sim = opts.sim ?? isSim(main);
    // In the drifting strip the strip makes the list item; elsewhere the card is one
    const Item = opts.slide ? 'div' : 'li';
    return (
      <Item key={main.id} id={opts.slide ? undefined : `test-card-${main.id}`} className={opts.slide ? 'block w-[19rem] sm:w-[21rem] h-full' : 'scroll-mt-24'}>
        <div className="tl-glass tl-card h-full p-5 flex flex-col gap-4">
          <div className="flex items-start gap-3">
            <span className={`tl-tile ${ok ? 'tl-tile-done' : sim ? 'tl-tile-sim' : ''}`} aria-hidden="true">
              {ok ? <Check className="w-5 h-5" strokeWidth={2.5} /> : sim ? <Monitor className="w-5 h-5" /> : opts.step ? <span className="text-sm font-bold">{opts.step}</span> : <ListChecks className="w-5 h-5" />}
            </span>
            <button onClick={() => onOpenTest(t.id)} className="min-w-0 flex-1 text-left group">
              <span className="block text-[11px] font-medium text-slate-500 truncate">{opts.label ?? main.category}</span>
              <span className="block text-[15px] font-semibold text-slate-900 leading-snug group-hover:text-indigo-700">{main.title}</span>
            </button>
            {ok && <span className="shrink-0 tl-chip !text-emerald-700 !font-semibold">Best {top}</span>}
          </div>

          <p className="text-sm text-slate-600 leading-relaxed line-clamp-2">{opts.blurb ?? main.description}</p>

          <div className="flex flex-wrap gap-1.5">
            <span className="tl-chip">
              <Clock className="w-3 h-3" />
              {t.estimatedMinutes} min
            </span>
            <span className="tl-chip">{sim ? '5 timed parts' : `${t.totalQuestions} ${t.totalQuestions === 1 ? 'question' : 'questions'}`}</span>
            {needsAccount && <span className="tl-chip">{needsAccount(t) ? 'Free account' : 'No account needed'}</span>}
            {taken > 0 && <span className="tl-chip">{taken} taken</span>}
            {wanted > 0 && <span className="tl-chip !text-indigo-700">Used by {wanted} {wanted === 1 ? 'job' : 'jobs'}</span>}
          </div>

          <div className="mt-auto pt-4 border-t border-slate-900/5 flex items-center gap-2">
            {versions.length > 1 ? (
              <LevelPicker
                versions={versions}
                selectedId={t.id}
                onSelect={(id) => setCardLevels((prev) => ({ ...prev, [main.id]: id }))}
                bestScores={Object.fromEntries(versions.map((v) => [v.id, getBestTestScore(candidate, v.id)]))}
                compact
              />
            ) : (
              <span className="text-xs font-medium text-slate-500">{levelLabel(t.difficulty)}</span>
            )}
            <button onClick={() => onOpenTest(t.id)} className="ml-auto h-8 px-3 rounded-full text-xs font-semibold text-slate-600 hover:text-slate-900">
              Details
            </button>
            <button onClick={() => onStartTest(t)} className={`h-8 px-4 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 ${score === undefined ? 'tl-primary' : 'tl-ghost'}`}>
              <Play className="w-3 h-3 fill-current" />
              {forBusiness ? 'Try it' : score === undefined ? (sim ? 'Start the day' : 'Start') : 'Retake'}
            </button>
          </div>
        </div>
      </Item>
    );
  };

  // ---------- Filters: search, level, status, on one glass bar ----------
  const segment = (on: boolean) => `h-8 px-3 rounded-full transition-colors ${on ? 'tl-seg-on' : 'text-slate-600 hover:text-slate-900'}`;
  const toolbar = (withSearch = true) => (
    <div className="tl-glass !rounded-full p-1.5 flex flex-wrap items-center gap-1.5">
      {withSearch && (
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search tests and skills"
            className="w-full h-9 pl-9 pr-8 rounded-full bg-transparent text-sm placeholder:text-slate-400 focus:outline-none focus:bg-white/70"
          />
          {q && (
            <button onClick={() => setQ('')} aria-label="Clear search" className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700">
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      )}
      {availableLevels.length > 1 && (
        <div className="tl-pill inline-flex rounded-full p-0.5 text-xs font-semibold">
          {availableLevels.map((d) => {
            const on = levels.includes(d);
            return (
              <button key={d} onClick={() => setLevels((prev) => (on ? prev.filter((x) => x !== d) : [...prev, d]))} aria-pressed={on} className={segment(on)}>
                {levelLabel(d)}
              </button>
            );
          })}
        </div>
      )}
      {/* Done / to do is a candidate's own progress: not for a company looking round */}
      {!forBusiness && !needsAccount && (
      <div className={`tl-pill inline-flex rounded-full p-0.5 text-xs font-semibold ${withSearch ? '' : 'ml-auto'}`}>
        {(
          [
            ['all', 'All'],
            ['todo', 'To do'],
            ['done', 'Done'],
          ] as const
        ).map(([id, label]) => (
          <button key={id} onClick={() => setStatus(id)} aria-pressed={status === id} className={segment(status === id)}>
            {label}
          </button>
        ))}
      </div>
      )}
    </div>
  );

  const grid = 'grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4';
  const empty = <p className="tl-glass p-10 text-center text-sm text-slate-500">No tests match. Try another search or level.</p>;
  const back = (
    <button onClick={() => onTestFieldChange(null)} className="tl-pill inline-flex items-center gap-1.5 h-8 px-3 rounded-full text-xs font-semibold text-slate-600 hover:text-slate-900">
      <ArrowLeft className="w-3.5 h-3.5" />
      All tests
    </button>
  );
  const sectionTitle = (title: string, sub?: string) => (
    <div>
      <h2 className="text-lg font-semibold tracking-tight text-slate-900">{title}</h2>
      {sub && <p className="text-sm text-slate-500">{sub}</p>}
    </div>
  );

  // ======================= A role: header, its tests in order, then the rest =======================
  if (role) {
    const all = testsFor(role);
    const modules = path.filter((m) => matches(m.test));
    const extra = all.filter((t) => !path.some((m) => m.test.id === t.id)).filter(matches).sort((a, b) => easiest(a) - easiest(b));
    const minutes = (path.length ? path.map((m) => m.test) : all).reduce((s, t) => s + t.estimatedMinutes, 0);
    const done = (path.length ? path.map((m) => m.test) : all).filter(passed).length;
    const count = path.length || all.length;
    return (
      <div className="tl-aurora space-y-6">
        {back}

        {/* Header: the role, what it takes, and its tests in order */}
        <section className="tl-glass p-6 sm:p-8 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-end gap-4">
            <div className="min-w-0 flex-1">
              <div className="text-xs font-medium text-indigo-700">Tests for</div>
              <h1 className="mt-0.5 text-3xl sm:text-4xl font-semibold tracking-tight text-slate-900">{role}</h1>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {(() => {
                  const inRole = path.length ? path.map((m) => m.test) : all;
                  const days = inRole.filter(simOf).length;
                  const skills = inRole.length - days;
                  return (
                    <span className="tl-chip">
                      {skills} skills {skills === 1 ? 'test' : 'tests'}
                      {days > 0 && ` + ${days} job ${days === 1 ? 'simulation' : 'simulations'}`}
                      {path.length ? ', in order' : ''}
                    </span>
                  );
                })()}
                <span className="tl-chip">
                  <Clock className="w-3 h-3" />
                  about {minutes >= 90 ? `${Math.round(minutes / 60)} hours` : `${minutes} min`}
                </span>
                <span className="tl-chip">Each score goes on your profile</span>
              </div>
            </div>
            {count > 0 && !needsAccount && (
              <div className="sm:w-48 space-y-1.5">
                <div className="flex justify-between text-xs text-slate-500">
                  <span>Taken</span>
                  <span className="font-semibold text-slate-800 tabular-nums">
                    {done} of {count}
                  </span>
                </div>
                <div className="tl-bar">
                  <span style={{ width: `${(done / count) * 100}%` }} />
                </div>
              </div>
            )}
          </div>

          {path.length > 0 && (
            <ol className="flex gap-1.5 overflow-x-auto -mx-1 px-1 pb-1">
              {path.map((m, i) => {
                const took = passed(m.test);
                return (
                  <li key={m.sec.id} className="shrink-0">
                    <button
                      onClick={() => document.getElementById(`test-card-${m.test.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })}
                      className="tl-pill h-8 pl-1 pr-3 rounded-full flex items-center gap-2 text-xs font-medium whitespace-nowrap text-slate-700 hover:text-slate-900"
                    >
                      <span className={`w-6 h-6 rounded-full grid place-items-center text-[10px] font-bold ${took ? 'bg-emerald-500 text-white' : 'bg-slate-900/5 text-slate-500'}`}>
                        {took ? <Check className="w-3 h-3" strokeWidth={3} /> : i + 1}
                      </span>
                      {m.sec.label}
                    </button>
                  </li>
                );
              })}
            </ol>
          )}
        </section>

        {toolbar()}

        {modules.some((m) => !isSim(m.test, m.sec)) && (
          <section className="space-y-3">
            {sectionTitle('Skills tests', 'One skill at a time, about 20 minutes each, hands-on in the tool. Take them in order.')}
            <ul className={grid}>
              {modules.filter((m) => !isSim(m.test, m.sec)).map((m) => card(m.test, { step: path.indexOf(m) + 1, label: m.sec.label, blurb: m.sec.blurb }))}
            </ul>
          </section>
        )}
        {(modules.some((m) => isSim(m.test, m.sec)) || extra.some(simOf)) && (
          <section className="space-y-3 pt-2">
            {sectionTitle('Job simulation', `A whole working day as a ${role}, about 40 minutes: emails, the job's own software and a curveball. The strongest proof you can do the job.`)}
            <ul className={grid}>
              {modules.filter((m) => isSim(m.test, m.sec)).map((m) => card(m.test, { step: path.indexOf(m) + 1, label: m.sec.label, blurb: m.sec.blurb, sim: true }))}
              {extra.filter(simOf).map((t) => card(t, { sim: true }))}
            </ul>
          </section>
        )}
        {extra.some((t) => !simOf(t)) && (
          <section className="space-y-3 pt-2">
            {sectionTitle(path.length > 0 ? `More skills tests for ${role}s` : 'Skills tests', 'Extra skills the role uses. Take them any time.')}
            <ul className={grid}>{extra.filter((t) => !simOf(t)).map((t) => card(t))}</ul>
          </section>
        )}
        {!modules.length && !extra.length && empty}
      </div>
    );
  }

  // ======================= AI at Work: the AI competency tests, for every job =======================
  if (testField?.label === AI_FIELD) {
    const list = library.filter(isAiTest).filter(matches);
    return (
      <div className="tl-aurora space-y-6">
        {back}
        <section className="tl-glass p-6 sm:p-8 space-y-3">
          <span className="ai-pastel inline-flex items-center gap-1.5 h-7 px-3 rounded-full text-xs font-semibold">
            <AiSpark className="w-3.5 h-3.5" />
            For every job
          </span>
          <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight text-slate-900">AI at Work</h1>
          <p className="text-sm text-slate-600 max-w-2xl">
            How well you work with AI: briefing and checking AI agents, catching their mistakes, building automations and AI tools, and keeping data safe. Each is
            about 20 minutes of hands-on work with real AI, scored on the skills employers now look for.
          </p>
          <div className="flex flex-wrap gap-1.5">
            {Object.values(CAPABILITIES).map((c) => (
              <span key={c.label} className="tl-chip" title={c.question}>
                {c.label}
              </span>
            ))}
          </div>
        </section>
        {toolbar()}
        {list.length ? <ul className={grid}>{list.map((t) => card(t, { label: 'AI at Work · every job' }))}</ul> : empty}
      </div>
    );
  }

  // ======================= A group of roles (an industry, or a field from Home) =======================
  if (testField) {
    const list = library.filter((t) => t.roles?.some((r) => testField.roles.includes(r))).filter(matches).sort((a, b) => easiest(a) - easiest(b));
    return (
      <div className="tl-aurora space-y-6">
        {back}
        <section className="tl-glass p-6 sm:p-8 space-y-4">
          <div>
            <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight text-slate-900">{testField.label} tests</h1>
            <p className="mt-1 text-sm text-slate-500">Or pick one role to follow its tests in order.</p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {testField.roles
              .filter((r) => library.some((t) => t.roles?.includes(r)))
              .map((r) => (
                <button key={r} onClick={() => onTestFieldChange({ label: r, roles: [r] })} className="tl-ghost h-8 px-3.5 rounded-full text-xs font-semibold">
                  {r}
                </button>
              ))}
          </div>
        </section>
        {toolbar()}
        {list.length ? splitList(list, (t) => card(t, simOf(t) ? { sim: true } : undefined)) : empty}
      </div>
    );
  }

  // ======================= No role yet: pick one, or search everything =======================
  const searching = q.trim() !== '';
  // The job simulations, the one for the job they're after first
  const sims = library.filter(isJobSim).sort((a, b) => Number(!!b.roles?.includes(candidate.targetRole as TestRole)) - Number(!!a.roles?.includes(candidate.targetRole as TestRole)));
  const everything = library.filter(matches).sort((a, b) => easiest(a) - easiest(b));
  // Its id is also its name in a link: /tests/?category=job-simulations
  const SIMS = 'job-simulations';
  const searchBar = (
    <div className={`tl-glass !rounded-full relative ${forBusiness ? 'max-w-lg mx-auto' : 'max-w-2xl mx-auto'}`}>
      <Search className="w-5 h-5 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        aria-label="Search tests"
        placeholder={forBusiness ? 'Search a job, category or skill, e.g. Data Analyst, Excel, SQL' : 'Search a job, e.g. Data Analyst, Customer Support, Developer'}
        className={`w-full ${needsAccount ? 'h-14' : 'h-12'} pl-12 pr-10 rounded-full bg-transparent text-sm placeholder:text-slate-400 focus:outline-none`}
      />
      {q && (
        <button onClick={() => setQ('')} aria-label="Clear search" className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700">
          <X className="w-4 h-4" />
        </button>
      )}
    </div>
  );
  return (
    <div className={`tl-aurora ${forBusiness ? "space-y-10" : "space-y-6"}`}>
      {forBusiness ? (
        <section className="text-center max-w-2xl mx-auto pt-6 space-y-5">
          <span className="tl-pill inline-flex items-center gap-1.5 h-7 px-3 rounded-full text-xs font-medium text-slate-600">
            <BrandSparkle className="w-3.5 h-3.5" />
            Ready to send · marked automatically · free to start
          </span>
          <h1 className="text-4xl sm:text-5xl font-semibold tracking-tight text-slate-900">See who can do the job, before you hire</h1>
          <p className="text-slate-600">
            Send candidates a job simulation, a real working day in the role, or a short skills test. Every answer is marked for you, so you
            compare everyone on the same work instead of their CVs.
          </p>
          {searchBar}
        </section>
      ) : (
        // Candidates: just the search bar, at the top of the page (user, 2026-12-19). Signed out, one line says what this
        // is, for someone arriving from a link (user, 2026-12-30)
        <section className="space-y-5">
          {needsAccount ? (
            <div className="text-center pt-4 space-y-1.5">
              <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight text-slate-900">Prove you can do the job</h1>
              <p className="text-slate-600">Free, no CV needed. No account needed to start.</p>
            </div>
          ) : (
            <h1 className="sr-only">Tests</h1>
          )}
          {searchBar}
        </section>
      )}

      {(() => {
          // A table of contents (user, 2026-12-08): every category on the left, job simulations first, and the picked one's
          // tests on the right, or what a search found in all of them
          const skills = library.filter((t) => !simOf(t));
          const cats = [
            { id: SIMS, label: 'Job simulations', n: sims.length },
            ...[...new Set(skills.map((t) => t.category))]
              .map((c) => ({ id: slugOf(c), label: c, n: skills.filter((t) => t.category === c).length }))
              .sort((x, y) => y.n - x.n || x.label.localeCompare(y.label)),
          ].filter((c) => c.n > 0);
          const picked = category && cats.some((c) => c.id === category) ? category : cats[0]?.id ?? SIMS;
          const isSims = picked === SIMS;
          const list = isSims ? sims : skills.filter((t) => slugOf(t.category) === picked).filter(matches).sort((x, y) => easiest(x) - easiest(y));
          return (
            <div className="grid gap-6 lg:grid-cols-[15rem_1fr] items-start">
              <nav aria-label="Categories" className="lg:sticky lg:top-20 tl-glass p-2 flex lg:flex-col gap-1 overflow-x-auto">
                {cats.map((c, i) => {
                  const on = !searching && c.id === picked;
                  return (
                    <React.Fragment key={c.id}>
                      {i === 1 && <span className="hidden lg:block px-3 pt-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">Skills tests</span>}
                      <button
                        onClick={() => setCategory(c.id)}
                        aria-current={on ? 'true' : undefined}
                        className={`shrink-0 lg:w-full h-9 px-3 rounded-lg text-sm text-left flex items-center justify-between gap-3 transition-colors ${
                          on ? 'bg-indigo-50 text-indigo-800 font-semibold' : 'text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        <span className="inline-flex items-center gap-2 truncate">
                          {c.id === SIMS && <Monitor className="w-4 h-4 shrink-0" />}
                          {c.label}
                        </span>
                        <span className="text-xs tabular-nums text-slate-400">{c.n}</span>
                      </button>
                    </React.Fragment>
                  );
                })}
              </nav>
              {searching ? (
        <section className="space-y-4 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-3">
            {sectionTitle(`${everything.length} ${everything.length === 1 ? 'result' : 'results'} for “${q.trim()}”`)}
            <button
              onClick={() => setQ('')}
              className="tl-pill inline-flex items-center gap-1.5 h-8 px-3 rounded-full text-xs font-semibold text-slate-600 hover:text-slate-900"
            >
              <X className="w-3.5 h-3.5" />
              Clear search
            </button>
          </div>
          {/* Categories and jobs that match, to open straight away (user, 2026-12-12) */}
          {q.trim() &&
            (() => {
              const catHits = [...new Set(library.filter((t) => !simOf(t)).map((t) => t.category))].filter((c) => hits(c));
              const simHit = sims.length > 0 && hits('job simulations simulation day');
              const roleHits = [...new Set(library.flatMap((t) => t.roles ?? []))].filter((r) => hits(r)).sort();
              if (!catHits.length && !simHit && !roleHits.length) return null;
              return (
                <div className="space-y-2">
                  {(catHits.length > 0 || simHit) && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs font-semibold text-slate-500 mr-1">Categories</span>
                      {simHit && (
                        <button onClick={() => setCategory(SIMS)} className="tl-ghost h-8 px-3.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5">
                          <Monitor className="w-3.5 h-3.5" />
                          Job simulations
                        </button>
                      )}
                      {catHits.map((c) => (
                        <button key={c} onClick={() => setCategory(c)} className="tl-ghost h-8 px-3.5 rounded-full text-xs font-semibold">
                          {c}
                        </button>
                      ))}
                    </div>
                  )}
                  {roleHits.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs font-semibold text-slate-500 mr-1">Jobs</span>
                      {roleHits.map((r) => (
                        <button key={r} onClick={() => (clearFilters(), setQText(''), onTestFieldChange({ label: r, roles: [r] }))} className="tl-ghost h-8 px-3.5 rounded-full text-xs font-semibold">
                          {r}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })()}
          {toolbar(false)}
          {everything.length ? splitList(everything, (t) => card(t, simOf(t) ? { sim: true } : undefined)) : empty}
        </section>
              ) : (
              <section className="space-y-4 min-w-0">
                {isSims
                  ? sectionTitle(
                      `Job simulations (${sims.length})`,
                      forBusiness
                        ? "A real working day in the role, about 40 minutes: emails, the job's own software and a curveball. The clearest sign of who can do the job."
                        : "A real working day in the role, about 40 minutes: emails, the job's own software and a curveball. The strongest proof you can do the job."
                    )
                  : sectionTitle(`${cats.find((c) => c.id === picked)?.label} (${list.length})`, 'Skills tests, one skill at a time, about 20 minutes each, hands-on in the tool. Easiest first.')}
                {!isSims && toolbar(false)}
                {list.length === 0 ? (
                  empty
                ) : isSims ? (
                  <ul className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                    {sims.map((t) => {
                  const score = best(t);
                  return (
                    <li key={t.id}>
                      <div className="tl-glass tl-card h-full p-5 flex flex-col gap-4">
                        <div className="flex items-start gap-3">
                          <span className={`tl-tile ${score !== undefined ? 'tl-tile-done' : 'tl-tile-sim'}`} aria-hidden="true">
                            {score !== undefined ? <Check className="w-5 h-5" strokeWidth={2.5} /> : <Monitor className="w-5 h-5" />}
                          </span>
                          <button onClick={() => onOpenTest(t.id)} className="min-w-0 text-left group">
                            <span className="block text-[15px] font-semibold text-slate-900 group-hover:text-indigo-700">{t.roles?.[0] ?? t.title}</span>
                            <span className="block text-xs text-slate-500">{t.title.replace(/^.*?:\s*/, '')}</span>
                          </button>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          <span className="tl-chip">
                            <Clock className="w-3 h-3" />~{t.estimatedMinutes} min
                          </span>
                          <span className="tl-chip">5 timed parts</span>
                          {needsAccount && <span className="tl-chip">{needsAccount(t) ? 'Free account' : 'No account needed'}</span>}
                          {score !== undefined && <span className="tl-chip !text-emerald-700 !font-semibold">{CANDIDATE_SCORES ? `Best ${score}` : 'Taken'}</span>}
                        </div>
                        <button onClick={() => onStartTest(t)} className={`mt-auto h-9 rounded-full text-sm font-semibold inline-flex items-center justify-center gap-1.5 ${score === undefined ? 'tl-primary' : 'tl-ghost'}`}>
                          <Play className="w-3.5 h-3.5 fill-current" />
                          {forBusiness ? 'Try it' : score === undefined ? 'Start the day' : 'Take it again'}
                        </button>
                      </div>
                    </li>
                  );
                    })}
                  </ul>
                ) : (
                  <ul className={grid}>{list.map((t) => card(t))}</ul>
                )}
              </section>
              )}
            </div>
          );
        })()}
    </div>
  );
};
