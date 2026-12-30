import React, { useState } from 'react';
import { Download } from 'lucide-react';
import { AssessmentTest, JobPosting, User } from '../types';
import { TRACKING_LABELS, TrackingRow, TrackingStatus, VIA_LABELS, jobFunnel, jobTestsOf, jobTracking } from '../lib/jobTests';
import { LEAD_STAGES, LeadRow } from '../lib/leads';
import { Submission } from '../lib/submissions';
import { versionTitle } from '../lib/testLevels';
import { TIERS, tiersOf } from '../lib/tiers';
import { CandidateMenu } from './CandidateMenu';
import { LeadChange } from './LeadsView';
import { Pic } from './Pic';
import { ResultsReview } from './ResultsReview';
import { formatDuration } from './TestLeaderboard';

const STATUS_STYLES: Record<TrackingStatus, string> = {
  sent: 'bg-slate-100 text-slate-600',
  opened: 'bg-sky-50 text-sky-800',
  'in-progress': 'bg-indigo-50 text-slate-800',
  completed: 'bg-emerald-50 text-emerald-800',
};

const formatDay = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

export const FunnelBar: React.FC<{ funnel: ReturnType<typeof jobFunnel>; compact?: boolean }> = ({ funnel, compact }) => {
  const stages = [
    { label: 'Sent', value: funnel.reached },
    { label: 'Opened', value: funnel.opened },
    { label: 'Started', value: funnel.started },
    { label: 'Finished', value: funnel.completed },
  ];
  const max = Math.max(1, funnel.reached);
  return (
    <div className={`grid grid-cols-4 ${compact ? 'gap-2' : 'gap-3'}`}>
      {stages.map((s, i) => (
        <div key={s.label} className="min-w-0">
          <div className={`${compact ? 'h-1.5' : 'h-2'} bg-slate-100 rounded-full overflow-hidden`}>
            <div
              className={`h-full rounded-full ${i === stages.length - 1 ? 'bg-emerald-500' : 'bg-indigo-500'}`}
              style={{ width: `${(s.value / max) * 100}%` }}
            />
          </div>
          <div className={`mt-1.5 flex items-baseline gap-1 ${compact ? 'text-[11px]' : 'text-xs'}`}>
            <span className={`font-bold text-slate-900 tabular-nums ${compact ? '' : 'text-lg'}`}>{s.value}</span>
            <span className="text-slate-500 truncate">{s.label}</span>
          </div>
        </div>
      ))}
    </div>
  );
};

// Finished first, best score first; then by how far they've got
export const byScore = (a: TrackingRow, b: TrackingRow) => {
  if ((a.progress.score === undefined) !== (b.progress.score === undefined)) return a.progress.score === undefined ? 1 : -1;
  if (a.progress.score !== undefined && b.progress.score !== undefined) return b.progress.score - a.progress.score;
  return b.progress.done - a.progress.done;
};


const FILTERS: { id: TrackingStatus | 'all'; label: string }[] = [
  { id: 'all', label: 'Everyone' },
  { id: 'sent', label: 'Not opened' },
  { id: 'opened', label: 'Opened' },
  { id: 'in-progress', label: 'In progress' },
  { id: 'completed', label: 'Completed' },
];

/**
 * Everyone sent a job's tests, ranked in tiers by score, each with their results sheet to open: on the job's own page
 * (BusinessJobs.tsx), and what a client sees after trying a job simulation (ClientResults.tsx).
 */
export const JobResults: React.FC<{
  job: JobPosting;
  candidates: User[];
  tests: AssessmentTest[];
  leadRows: LeadRow[];
  onUpdateLead: (row: LeadRow, change: LeadChange) => void;
  onOpenPerson: (personId: string) => void;
  // The ⋯ beside each name: invite them onto the company's team
  onInviteToTeam?: (candidate: User) => void;
  // A client's page: the answers are given, not loaded, and each person is marked as theirs or an example
  example?: { submissions: Submission[]; tags: Record<string, string> };
}> = ({ job, candidates, tests, leadRows, onUpdateLead, onOpenPerson, onInviteToTeam, example }) => {
  const [filter, setFilter] = useState<TrackingStatus | 'all'>('all');
  // Ticked people in the results table, to move to a stage together (user, 2026-12-12)
  const [picked, setPicked] = useState<Set<string>>(new Set());
  // See results: one candidate's work on this job's tests, with the marking beside it (user, 2026-12-12)
  const [reviewFor, setReviewFor] = useState<{ id: string; name: string } | null>(null);
  const leadOf = (candidateId: string) => leadRows.find((l) => l.job.id === job.id && l.candidate.id === candidateId);
  const rows = jobTracking(job, candidates).sort(byScore);
  const jobTests = jobTestsOf(job, tests);
  const shown = filter === 'all' ? rows : rows.filter((r) => r.status === filter);
  // Everyone's tier by their overall score, from the whole list so a filter doesn't move anyone
  const tiers = tiersOf(rows, (r) => r.progress.score);
  const columns = 7 + jobTests.length + (jobTests.length > 1 ? 1 : 0);
  const accountEmails = new Set(candidates.map((c) => c.email.toLowerCase()));
  const pendingEmails = (job.invitedEmails ?? []).filter((e) => !accountEmails.has(e));

  const downloadCsv = () => {
    const header = [...(example ? ['Real or not'] : []), 'Tier', 'Name', 'Email', 'Got it by', 'Status', 'Not submitted', ...jobTests.map((t) => versionTitle(t)), 'Overall', 'Minutes', 'Last activity'];
    const lines = rows.map((r) => [
      ...(example ? [example.tags[r.candidate.id]] : []),
      TIERS[tiers.get(r)!].label,
      r.candidate.name,
      r.candidate.email,
      VIA_LABELS[r.invitation.via ?? 'invite'],
      TRACKING_LABELS[r.status],
      r.progress.unsubmitted,
      ...jobTests.map((t) => r.progress.scores[t.id] ?? ''),
      r.progress.score ?? '',
      r.progress.seconds ? Math.round(r.progress.seconds / 60) : '',
      r.progress.lastActivity?.split('T')[0] ?? '',
    ]);
    const csv = [header, ...lines].map((l) => l.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    a.download = `${job.title.replace(/[^\w]+/g, '-').toLowerCase()}-results.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <>
      {reviewFor && (
        <ResultsReview businessId={job.businessId ?? ""} candidateId={reviewFor.id} candidateName={reviewFor.name} testIds={job.testIds} tests={tests} results={candidates.find((c) => c.id === reviewFor.id)?.testResults} applied={!!candidates.find((c) => c.id === reviewFor.id)?.appliedJobIds?.includes(job.id)} submissions={example?.submissions} tag={example?.tags[reviewFor.id]} onClose={() => setReviewFor(null)} />
      )}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">This job&rsquo;s test results</h2>
            <p className="text-[11px] text-slate-500">Everyone sent this job&rsquo;s tests, best score first, with every try.</p>
          </div>
          <div className="flex flex-wrap gap-1.5 sm:ml-4">
            {FILTERS.map((f) => {
              const count = f.id === 'all' ? rows.length : rows.filter((r) => r.status === f.id).length;
              return (
                <button
                  key={f.id}
                  onClick={() => setFilter(f.id)}
                  aria-pressed={filter === f.id}
                  className={`px-2.5 py-1 rounded-full text-xs font-medium border ${
                    filter === f.id ? 'bg-slate-900 border-slate-900 text-white' : 'bg-white border-slate-200 text-slate-600 hover:border-slate-400'
                  }`}
                >
                  {f.label} <span className="tabular-nums opacity-70">{count}</span>
                </button>
              );
            })}
          </div>
          {picked.size > 0 && (
            <div className="w-full order-last flex flex-wrap items-center gap-2 text-xs px-3 py-2 rounded-lg bg-indigo-50 border border-indigo-100" data-ref="results-bulk">
              <span className="font-semibold text-indigo-900">{picked.size} selected</span>
              <span className="text-indigo-900">· Move to</span>
              {LEAD_STAGES.filter((st) => st.id !== 'archived' && st.id !== 'invited').map((st) => (
                <button
                  key={st.id}
                  onClick={() => {
                    picked.forEach((id) => {
                      const lead = leadOf(id);
                      if (lead) onUpdateLead(lead, { stage: st.id });
                    });
                    setPicked(new Set());
                  }}
                  className="px-2 py-1 rounded-full bg-white border border-indigo-200 font-semibold text-indigo-800 hover:bg-indigo-100"
                >
                  {st.label}
                </button>
              ))}
              <button onClick={() => setPicked(new Set())} className="ml-auto font-semibold text-slate-500 hover:text-slate-900">
                Clear
              </button>
            </div>
          )}
          {rows.length > 0 && (
            <button onClick={downloadCsv} className="sm:ml-auto text-xs font-semibold text-slate-600 hover:text-indigo-700 flex items-center gap-1.5">
              <Download className="w-3.5 h-3.5" />
              Download CSV
            </button>
          )}
        </div>

        {shown.length === 0 ? (
          <p className="px-5 py-8 text-sm text-slate-500 text-center">
            {rows.length === 0 ? "Nobody has been sent this job's tests yet. Use Share tests to send them." : 'Nobody here.'}
          </p>
        ) : (
          <div className="relative overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left text-slate-500 border-b border-slate-100">
                  <th className="pl-5 pr-1 py-2.5">
                    <input
                      type="checkbox"
                      aria-label="Select all shown"
                      checked={shown.length > 0 && shown.every((r) => picked.has(r.candidate.id))}
                      onChange={(e) => setPicked(e.target.checked ? new Set(shown.map((r) => r.candidate.id)) : new Set())}
                      className="accent-indigo-600"
                    />
                  </th>
                  <th className="px-2 py-2.5 font-medium">#</th>
                  <th className="px-2 py-2.5 font-medium">Candidate</th>
                  <th className="px-2 py-2.5 font-medium">Status</th>
                  {jobTests.map((t, i) => (
                    <th key={t.id} className="px-2 py-2.5 font-medium text-right whitespace-nowrap" title={versionTitle(t)}>
                      Test {i + 1}
                    </th>
                  ))}
                  {jobTests.length > 1 && <th className="px-2 py-2.5 font-medium text-right">Overall</th>}
                  <th className="px-2 py-2.5 font-medium text-right">Time</th>
                  <th className="px-2 py-2.5 font-medium text-right whitespace-nowrap">Last activity</th>
                  <th className="px-5 py-2.5"><span className="sr-only">Results</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {shown.map((r, i) => {
                  const place = r.progress.score !== undefined ? rows.indexOf(r) + 1 : undefined;
                  const tier = tiers.get(r)!;
                  const startsTier = i === 0 || tiers.get(shown[i - 1]) !== tier;
                  const inTier = shown.filter((x) => tiers.get(x) === tier);
                  const scores = inTier.map((x) => x.progress.score).filter((s): s is number => s !== undefined);
                  return (
                    <React.Fragment key={r.candidate.id}>
                    {startsTier && (
                      <tr className={TIERS[tier].soft}>
                        <td colSpan={columns} className="px-5 py-2">
                          <span className="flex items-center gap-2">
                            <span className={`w-2 h-2 rounded-full ${TIERS[tier].tone}`} aria-hidden="true" />
                            <span className={`font-bold ${TIERS[tier].text}`}>{TIERS[tier].label}</span>
                            <span className="text-slate-500">
                              {inTier.length} {inTier.length === 1 ? 'candidate' : 'candidates'}
                              {scores.length > 0 &&
                                ` · ${Math.min(...scores) === Math.max(...scores) ? `scored ${scores[0]}` : `scores ${Math.min(...scores)}–${Math.max(...scores)}`}`}
                              {scores.length < inTier.length && ` · ${inTier.length - scores.length} not finished`}
                            </span>
                          </span>
                        </td>
                      </tr>
                    )}
                    <tr className={picked.has(r.candidate.id) ? 'bg-indigo-50/50' : 'hover:bg-slate-50/70'}>
                      <td className="pl-5 pr-1 py-3">
                        <input
                          type="checkbox"
                          aria-label={`Select ${r.candidate.name}`}
                          checked={picked.has(r.candidate.id)}
                          onChange={() =>
                            setPicked((prev) => {
                              const next = new Set(prev);
                              next.has(r.candidate.id) ? next.delete(r.candidate.id) : next.add(r.candidate.id);
                              return next;
                            })
                          }
                          className="accent-indigo-600"
                        />
                      </td>
                      <td className="px-2 py-3 font-mono text-slate-400 tabular-nums">{place ?? '–'}</td>
                      <td className="px-2 py-3">
                        <span className="flex items-center gap-2">
                        <button onClick={() => onOpenPerson(r.candidate.id)} className="flex items-center gap-2.5 text-left group">
                          <Pic src={r.candidate.avatarUrl} alt="" referrerPolicy="no-referrer" className="w-8 h-8 rounded-full object-cover bg-slate-100 shrink-0" />
                          <span className="min-w-0">
                            <span className="block font-semibold text-slate-900 group-hover:text-indigo-700 whitespace-nowrap">
                              {r.candidate.name}
                              {/* Made-up people aren't labelled row by row (user, 2026-12-23): the note above says so, and their sheets and the download do */}
                              {example?.tags[r.candidate.id] === 'You' && <span className="ml-1.5 ai-pastel px-2 py-0.5 rounded-full text-[10px] font-semibold align-middle">{example.tags[r.candidate.id]}</span>}
                            </span>
                            <span className="block text-slate-500 whitespace-nowrap">
                              <span title={r.invitation.emailedTo ? `Emailed to ${r.invitation.emailedTo}` : undefined}>
                                {VIA_LABELS[r.invitation.via ?? 'invite']}
                              </span>{' '}
                              &middot; {formatDay(r.invitation.invitedAt)}
                            </span>
                          </span>
                        </button>
                        {onInviteToTeam && <CandidateMenu name={r.candidate.name} onInvite={() => onInviteToTeam(r.candidate)} />}
                        </span>
                      </td>
                      <td className="px-2 py-3">
                        <span className={`px-2 py-0.5 rounded-full font-semibold whitespace-nowrap ${STATUS_STYLES[r.status]}`}>{TRACKING_LABELS[r.status]}</span>
                        {/* Tries begun and never submitted: closed, reloaded or exited mid-test, so they may have seen the questions */}
                        {r.progress.unsubmitted > 0 && (
                          <span
                            title="Started a test and left without submitting (closed, reloaded or exited). They saw the questions on that try."
                            className="block mt-1 text-[11px] font-semibold text-rose-700 whitespace-nowrap"
                          >
                            {r.progress.unsubmitted} not submitted
                          </span>
                        )}
                      </td>
                      {jobTests.map((t) => {
                        const s = r.progress.scores[t.id];
                        // Every finished try, oldest first, so a best score after several goes reads as such
                        const tries = r.candidate.testResults
                          .filter((x) => x.testId === t.id)
                          .sort((a, b) => (a.completedTime ?? a.completedAt).localeCompare(b.completedTime ?? b.completedAt))
                          .map((x) => x.score);
                        return (
                          <td key={t.id} className="px-2 py-3 text-right font-mono tabular-nums">
                            {s === undefined ? (
                              <span className="text-slate-300">–</span>
                            ) : (
                              <>
                                <span className="text-slate-900">{s}</span>
                                {tries.length > 1 && (
                                  <span title={`Every try, oldest first: ${tries.join(', ')}`} className="block text-[10px] font-sans text-slate-500 whitespace-nowrap">
                                    {tries.length} tries: {tries.join(', ')}
                                  </span>
                                )}
                              </>
                            )}
                          </td>
                        );
                      })}
                      {jobTests.length > 1 && (
                        <td className="px-2 py-3 text-right font-mono font-bold tabular-nums">
                          {r.progress.score === undefined ? (
                            <span className="text-slate-300 font-normal">–</span>
                          ) : (
                            <span className="text-slate-900">{r.progress.score}</span>
                          )}
                        </td>
                      )}
                      <td className="px-2 py-3 text-right font-mono text-slate-600 tabular-nums whitespace-nowrap">
                        {r.progress.seconds ? formatDuration(r.progress.seconds) : '–'}
                      </td>
                      <td className="px-2 py-3 text-right text-slate-500 whitespace-nowrap">
                        {r.progress.lastActivity
                          ? formatDay(r.progress.lastActivity)
                          : r.invitation.openedAt
                          ? `Opened ${formatDay(r.invitation.openedAt)}`
                          : '–'}
                      </td>
                      <td className="px-5 py-3 text-right">
                        {r.progress.done > 0 && (
                          <button
                            onClick={() => setReviewFor({ id: r.candidate.id, name: r.candidate.name })}
                            className="h-7 px-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-semibold whitespace-nowrap"
                            data-ref="see-results"
                          >
                            See results
                          </button>
                        )}
                      </td>
                    </tr>
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {pendingEmails.length > 0 && (filter === 'all' || filter === 'sent') && (
          <div className="px-5 py-3 border-t border-slate-100 text-xs text-slate-500">
            <span className="font-semibold text-slate-700">Emailed, no Corprax account yet ({pendingEmails.length}):</span> {pendingEmails.join(', ')}
          </div>
        )}
      </section>
    </>
  );
};
