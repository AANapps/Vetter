import React, { useState } from 'react';
import { Check, Copy, ExternalLink } from 'lucide-react';
import { STANDARD_ASSESSMENTS } from '../data/mockData';
import { isJobSim, isPublic } from '../types';
import { isMainVersion } from '../lib/testLevels';
import { testHidden, useLibraryVisibility } from '../lib/libraryVisibility';
import { FOCUS_SECTOR, testInSector } from '../lib/sectors';
import { browseUrl, roleUrl, slugOf, testPathOf } from '../lib/testsUrl';
import { candidateOrigin } from '../lib/hireHost';
import { guestCanTake } from '../lib/guestResult';

type Kind = 'role' | 'test' | 'category' | 'search' | 'all';
const KINDS: { id: Kind; label: string }[] = [
  { id: 'role', label: 'Job category' },
  { id: 'test', label: 'One simulation or test' },
  { id: 'category', label: 'Test category' },
  { id: 'search', label: 'A search' },
  { id: 'all', label: 'Everything' },
];
const field = 'w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm';
const TESTS = { pathname: '/tests/', search: '' };

/**
 * Admin → Links to post: the address to put on a job forum, for one role's tests, one job simulation, a category or a
 * search (user, 2026-12-30)
 */
export const PostLinksAdmin: React.FC = () => {
  const visibility = useLibraryVisibility();
  const [kind, setKind] = useState<Kind>('role');
  const [picks, setPicks] = useState<Partial<Record<Kind, string>>>({});
  const [copied, setCopied] = useState('');
  const library = STANDARD_ASSESSMENTS.filter((t) => isPublic(t) && isMainVersion(t) && (!FOCUS_SECTOR || testInSector(FOCUS_SECTOR)(t)) && !testHidden(visibility, t));
  const sims = library.filter(isJobSim);
  const skills = library.filter((t) => !isJobSim(t));
  const roles = [...new Set(library.flatMap((t) => t.roles ?? []))].filter((r) => r !== 'Any role').sort();
  const cats = [...new Set(skills.map((t) => t.category))].sort();
  const byTitle = (a: { title: string }, b: { title: string }) => a.title.localeCompare(b.title);

  const pick = picks[kind] ?? (kind === 'role' ? (roles.includes('Data Analyst') ? 'Data Analyst' : roles[0]) : kind === 'test' ? sims[0]?.id : kind === 'category' ? 'job-simulations' : '') ?? '';
  const setPick = (v: string) => setPicks((p) => ({ ...p, [kind]: v }));
  const path =
    kind === 'role' ? roleUrl(pick) : kind === 'test' ? testPathOf(pick) : kind === 'category' ? browseUrl('', pick, TESTS)! : kind === 'search' ? browseUrl(pick, null, TESTS)! : '/tests/';
  const link = `${candidateOrigin()}${path}`;
  const test = kind === 'test' ? library.find((t) => t.id === pick) : undefined;
  const opens =
    kind === 'role'
      ? `Opens only the ${pick} tests and job simulation.`
      : kind === 'test'
        ? `Opens ${test?.title ?? 'it'} on its own page. ${test && guestCanTake(test) ? 'No account needed to take it: they sign up at the end to see their feedback.' : 'It uses live AI, so visitors create a free account to start it.'}`
        : kind === 'category'
          ? 'Opens the tests page on this category.'
          : kind === 'search'
            ? 'Opens the tests page with this search done.'
            : 'Opens the tests page, job simulations first.';
  const copy = () =>
    navigator.clipboard?.writeText(link).then(
      () => setCopied(link),
      () => {},
    );
  return (
    <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4" data-ref="admin-post-links">
      <div>
        <h2 className="text-lg font-bold">Links to post</h2>
        <p className="text-sm text-slate-600 mt-1">For job forums and messages to candidates. Pick what the link opens.</p>
      </div>
      <div className="flex flex-wrap gap-2" role="group" aria-label="What the link opens">
        {KINDS.map((k) => (
          <button
            key={k.id}
            onClick={() => setKind(k.id)}
            aria-pressed={kind === k.id}
            className={`h-9 px-3.5 rounded-lg border text-sm font-semibold ${kind === k.id ? 'border-indigo-600 bg-indigo-50 text-indigo-700' : 'border-slate-300 text-slate-700 hover:bg-slate-50'}`}
          >
            {k.label}
          </button>
        ))}
      </div>
      {kind === 'role' && (
        <select aria-label="Job category" value={pick} onChange={(e) => setPick(e.target.value)} className={field}>
          {roles.map((r) => (
            <option key={r}>{r}</option>
          ))}
        </select>
      )}
      {kind === 'test' && (
        <select aria-label="Simulation or test" value={pick} onChange={(e) => setPick(e.target.value)} className={field}>
          <optgroup label="Job simulations">
            {[...sims].sort(byTitle).map((t) => (
              <option key={t.id} value={t.id}>
                {t.title}
              </option>
            ))}
          </optgroup>
          <optgroup label="Skills tests">
            {[...skills].sort(byTitle).map((t) => (
              <option key={t.id} value={t.id}>
                {t.title}
              </option>
            ))}
          </optgroup>
        </select>
      )}
      {kind === 'category' && (
        <select aria-label="Test category" value={pick} onChange={(e) => setPick(e.target.value)} className={field}>
          <option value="job-simulations">Job simulations</option>
          {cats.map((c) => (
            <option key={c} value={slugOf(c)}>
              {c}
            </option>
          ))}
        </select>
      )}
      {kind === 'search' && <input aria-label="Search" value={pick} onChange={(e) => setPick(e.target.value)} placeholder="e.g. Excel" className={field} />}
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
        <p className="text-sm font-mono break-all text-slate-900" data-ref="post-link">
          {link}
        </p>
        <p className="text-xs text-slate-600">{opens}</p>
        <div className="flex gap-2">
          <button onClick={copy} className="h-9 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold inline-flex items-center gap-2">
            {copied === link ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
            {copied === link ? 'Copied' : 'Copy link'}
          </button>
          <a href={link} target="_blank" rel="noopener noreferrer" className="h-9 px-4 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold inline-flex items-center gap-2">
            <ExternalLink className="w-4 h-4" />
            Open
          </a>
        </div>
      </div>
    </section>
  );
};
