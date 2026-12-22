import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, RotateCcw } from 'lucide-react';
import { Lead } from '../types';
import { ClientResultSet, OwnTry, clientResults } from '../lib/clientResults';
import { ClientSim } from '../lib/clientSims';
import { mainOrigin } from '../lib/hireHost';
import { jobFunnel, jobTracking } from '../lib/jobTests';
import { LeadRow, buildLeadRows } from '../lib/leads';
import { BrandWordmark } from './Brand';
import { FunnelBar, JobResults } from './JobResults';
import { LeadChange, LeadsView } from './LeadsView';
import { LoadingScreen } from './Pulse';
import { ResultsReview } from './ResultsReview';

/**
 * After a client finishes the simulation they were sent: the page a company gets for a job, with their own marked try
 * ranked among example candidates, every results sheet opening, and a pipeline to drag them through.
 */
export const ClientResults: React.FC<{ client: ClientSim; own: OwnTry; onAgain: () => void }> = ({ client, own, onAgain }) => {
  const [set, setSet] = useState<ClientResultSet | null>(null);
  const [failed, setFailed] = useState(false);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [openId, setOpenId] = useState<string | null>(null);

  const load = () => {
    setFailed(false);
    clientResults(client, own).then(setSet, (err) => (console.error("Couldn't build the results", err), setFailed(true)));
  };
  useEffect(load, [client.id, own]);

  const leadRows = useMemo(() => (set ? buildLeadRows([set.job], set.people, leads) : []), [set, leads]);
  // Moves and notes last while the page is open
  const onUpdateLead = (row: LeadRow, change: LeadChange) =>
    setLeads((all) => {
      const now = new Date().toISOString();
      const old = all.find((l) => l.id === row.id);
      const stage = change.stage ?? old?.stage ?? row.stage;
      const lead: Lead = {
        ...(old ?? { id: row.id, jobId: row.job.id, candidateId: row.candidate.id, businessId: row.job.id, history: [{ stage: row.stage, at: row.addedAt }] }),
        ...change,
        stage,
        updatedAt: now,
      } as Lead;
      if (stage !== row.stage) lead.history = [...lead.history, { stage, at: now }];
      return [...all.filter((l) => l.id !== row.id), lead];
    });

  if (failed)
    return (
      <div className="min-h-screen grid place-items-center bg-slate-50 p-6 text-center">
        <div className="space-y-3">
          <p className="text-sm text-slate-700">The results couldn’t load. Check your connection and try again.</p>
          <button onClick={load} className="h-10 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold">
            Try again
          </button>
        </div>
      </div>
    );
  if (!set) return <LoadingScreen />;

  const { job, test, people, submissions, tags } = set;
  const opened = people.find((p) => p.id === openId);
  return (
    <div className="min-h-screen bg-slate-50 font-sans">
      <header className="h-14 px-5 flex items-center justify-between border-b border-slate-200 bg-white">
        <a href={mainOrigin()} aria-label="Corprax">
          <BrandWordmark size="sm" />
        </a>
        <a href={`${mainOrigin()}/hiring/`} className="h-9 px-4 inline-flex items-center gap-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold">
          See Corprax for hiring
          <ArrowRight className="w-4 h-4" />
        </a>
      </header>
      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 space-y-1.5">
            {client.logo ? (
              <img src={client.logo} alt={client.company} referrerPolicy="no-referrer" className="max-h-10 max-w-[180px] object-contain" />
            ) : (
              <div className="text-xs font-semibold text-indigo-700">{client.company}</div>
            )}
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">{job.title}: your candidates</h1>
            <p className="text-sm text-slate-600 max-w-2xl">
              This is what you’d see for a job at {client.company}. Your own try is marked and ranked with five example candidates, who aren’t real people. Open anyone’s results to see their work and how it was marked.
            </p>
          </div>
          <button onClick={onAgain} className="h-9 px-3 shrink-0 inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold">
            <RotateCcw className="w-3.5 h-3.5" />
            Take it again
          </button>
        </div>

        <section className="bg-white border border-slate-200 rounded-xl p-5">
          <FunnelBar funnel={jobFunnel(job, jobTracking(job, people), people)} />
        </section>

        <JobResults job={job} candidates={people} tests={[test]} leadRows={leadRows} onUpdateLead={onUpdateLead} onOpenPerson={setOpenId} example={{ submissions, tags }} />

        <section className="space-y-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">This job&rsquo;s pipeline</h2>
            <p className="text-xs text-slate-500">Drag people between stages, or open one to rate it, add a date and notes. Nothing here is saved.</p>
          </div>
          <LeadsView rows={leadRows} jobs={[job]} fixedJob={job} onUpdateLead={onUpdateLead} onOpenPerson={setOpenId} tests={[test]} submissions={submissions} />
        </section>
      </main>
      {opened && <ResultsReview businessId={job.id} candidateId={opened.id} candidateName={opened.name} testIds={job.testIds} tests={[test]} submissions={submissions} onClose={() => setOpenId(null)} />}
    </div>
  );
};
