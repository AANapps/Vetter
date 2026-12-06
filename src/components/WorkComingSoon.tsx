// Corprax Work's coming-soon page (user, 2026-12-06): shown on Work's pages while WORK_OPEN is false, to everyone but
// the Corprax team. Says what's coming and sends companies to Hire, where job simulations are made today.
import React from 'react';
import { ArrowRight, Bot, FolderKanban, Network, Workflow } from 'lucide-react';

const COMING = [
  { icon: Network, title: 'Company Map', text: 'Your teams, people, tools and processes on one live map, drafted from a short description.' },
  { icon: Workflow, title: 'Automations', text: 'Pick an app, choose what happens, add routes and filters. No code.' },
  { icon: Bot, title: 'AI agents', text: 'Agents that work in your apps with only the access you give them, and hand over to a person when unsure.' },
  { icon: FolderKanban, title: 'Project manager', text: 'Boards, tasks and a simple CRM, all linked to the map.' },
];

export function WorkComingSoon({ onHire }: { onHire: () => void }) {
  return (
    <div className="min-h-[calc(100dvh-3.5rem-1px)] lg:min-h-[100dvh] bg-slate-50 dot-grid">
      <div className="max-w-4xl mx-auto px-6 py-16 sm:py-24">
        <span className="inline-flex items-center h-6 px-2.5 rounded-full border border-indigo-200 bg-indigo-50 text-[11.5px] font-semibold text-indigo-700">Coming soon</span>
        <h1 className="mt-4 text-3xl sm:text-4xl font-bold tracking-tight text-slate-900">Corprax Work</h1>
        <p className="mt-3 max-w-2xl text-[15px] leading-relaxed text-slate-600">
          One place to see how your company runs, and to hand the repetitive parts to automations and AI agents. We're finishing it now and it will appear here when it opens.
        </p>

        <div className="mt-10 grid sm:grid-cols-2 gap-3">
          {COMING.map(({ icon: Icon, title, text }) => (
            <div key={title} className="rounded-xl border border-slate-200 bg-white p-4">
              <span className="w-9 h-9 rounded-lg grid place-items-center bg-slate-100 text-slate-700">
                <Icon className="w-4.5 h-4.5" />
              </span>
              <div className="mt-3 text-[14px] font-semibold text-slate-900">{title}</div>
              <p className="mt-1 text-[13px] leading-relaxed text-slate-600">{text}</p>
            </div>
          ))}
        </div>

        <div className="mt-10 rounded-xl border border-slate-200 bg-white p-5 flex flex-col sm:flex-row sm:items-center gap-4">
          <div className="flex-1">
            <div className="text-[14px] font-semibold text-slate-900">Hiring? That's ready now.</div>
            <p className="mt-1 text-[13px] text-slate-600">Create a job simulation, send it to candidates and compare how they really work.</p>
          </div>
          <button type="button" onClick={onHire} className="h-10 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-[13.5px] font-semibold text-white inline-flex items-center gap-2">
            Create a job simulation <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
