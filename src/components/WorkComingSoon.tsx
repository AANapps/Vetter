// Corprax Work's coming-soon pages (user, 2026-12-06): while WORK_OPEN is false, everyone but the Corprax team sees a
// landing page on each Work page (Home, Project manager, Agents, Company Map) showing what's coming there, with the
// same made-up demos as the public page, links to the other Work pages and a way to Hire, which is ready now.
import React from 'react';
import { ArrowRight, Bot, CheckCircle2, FolderKanban, House, Network } from 'lucide-react';
import type { AppTab } from './Navigation';
import { WorkChatDemo } from './WorkDemo';
import { AgentWorkflowDemo } from './MapPreview';
import { WorkflowExplorer } from './WorkflowExplorer';

export type WorkPage = 'business-work' | 'business-projects' | 'business-agents' | 'business-map';

const WORKSPACES = [
  { name: 'Tasks', cols: ['Owner', 'Status', 'Due date', 'Priority'] },
  { name: 'Clients', cols: ['Contact name', 'Email', 'Phone', 'Client status'] },
  { name: 'Courses', cols: ['Start date', 'Trainer', 'Seats', 'Delegates'] },
  { name: 'Deals', cols: ['Company', 'Value', 'Stage', 'Owner'] },
];

const WorkspacesDemo = () => (
  <div className="grid gap-3 sm:grid-cols-2">
    {WORKSPACES.map((w) => (
      <div key={w.name} className="rounded-2xl bg-white border border-slate-200 p-4">
        <div className="flex items-center justify-between">
          <span className="text-sm font-semibold text-slate-900">{w.name}</span>
          <span className="text-[10px] font-medium uppercase tracking-[0.14em] text-slate-400">Example</span>
        </div>
        <div className="mt-2 flex flex-wrap gap-1">
          {w.cols.map((c) => (
            <span key={c} className="px-1.5 py-0.5 rounded bg-slate-100 text-[11px] text-slate-600">
              {c}
            </span>
          ))}
        </div>
      </div>
    ))}
  </div>
);

const PAGES: Record<WorkPage, { icon: React.ComponentType<{ className?: string }>; label: string; title: string; lead: string; points: string[]; demo: React.ReactNode; wide?: boolean }> = {
  'business-work': {
    icon: House,
    label: 'Work home',
    title: 'Run your day from one chat',
    lead: 'Tell Corprax what happened and it updates your workspaces, chases what’s due and suggests what to automate.',
    points: ['“New client came in” adds them to Clients', 'Overdue and coming-up work on one dashboard', 'Suggestions for automations and agents from what you do often'],
    demo: <WorkChatDemo />,
  },
  'business-projects': {
    icon: FolderKanban,
    label: 'Project manager',
    title: 'Workspaces from one sentence',
    lead: 'Say what your business does and Corprax sets up the boards you need, with the right columns and stages.',
    points: ['Boards, kanban and a simple CRM', 'Tasks, owners and due dates for the whole team', 'Every board linked to your Company Map'],
    demo: <WorkspacesDemo />,
  },
  'business-agents': {
    icon: Bot,
    label: 'AI agents',
    title: 'Agents that do the busywork, safely',
    lead: 'Build an agent like a make.com scenario: pick the apps it uses, tick what it may do in each, and choose who it hands over to.',
    points: ['Only the access you give it, app by app', 'A person approves anything risky', 'Tested on examples before it does real work'],
    demo: <AgentWorkflowDemo />,
  },
  'business-map': {
    icon: Network,
    label: 'Company Map',
    title: 'See how work flows through your company',
    lead: 'Your teams, people, tools and processes on one live map, drafted from a short description. Then automate any step of it.',
    points: ['Drafted from a few sentences about your company', 'Automations built like make.com: apps, routes and filters', 'Everything you add shows on the map'],
    demo: <WorkflowExplorer talk={false} />,
    wide: true,
  },
};

const ORDER: WorkPage[] = ['business-work', 'business-projects', 'business-agents', 'business-map'];

export function WorkComingSoon({ page, onGoTo, onHire }: { page: WorkPage; onGoTo: (tab: AppTab) => void; onHire: () => void }) {
  const p = PAGES[page];
  const Icon = p.icon;
  const heading = (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center h-6 px-2.5 rounded-full border border-indigo-200 bg-indigo-50 text-[11.5px] font-semibold text-indigo-700">Coming soon</span>
        <span className="inline-flex items-center gap-1.5 text-[12px] font-medium uppercase tracking-[0.14em] text-slate-500">
          <Icon className="w-3.5 h-3.5" /> Corprax Work · {p.label}
        </span>
      </div>
      <h1 className="mt-4 text-3xl sm:text-4xl font-semibold tracking-tight text-slate-900 leading-[1.08]">{p.title}</h1>
      <p className="mt-3 max-w-xl text-[15px] leading-relaxed text-slate-600">{p.lead}</p>
      <ul className="mt-5 space-y-2.5 text-[14px] text-slate-700">
        {p.points.map((t) => (
          <li key={t} className="flex gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" /> {t}
          </li>
        ))}
      </ul>
      <p className="mt-5 text-[12.5px] text-slate-500">We’re finishing it now. It will open here, nothing to install.</p>
    </div>
  );

  return (
    <div className="min-h-[calc(100dvh-3.5rem-1px)] lg:min-h-[100dvh] bg-slate-50 dot-grid">
      <div className="max-w-6xl mx-auto px-6 py-12 sm:py-16">
        {p.wide ? (
          <>
            <div className="max-w-3xl">{heading}</div>
            <div className="mt-10">{p.demo}</div>
          </>
        ) : (
          <div className="grid gap-10 lg:grid-cols-[1fr_1.05fr] items-center">
            {heading}
            <div>{p.demo}</div>
          </div>
        )}

        {/* The rest of Work */}
        <div className="mt-14">
          <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400">Also coming in Corprax Work</div>
          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            {ORDER.filter((x) => x !== page).map((x) => {
              const o = PAGES[x];
              const I = o.icon;
              return (
                <button key={x} type="button" onClick={() => onGoTo(x)} className="group text-left rounded-xl border border-slate-200 bg-white p-4 hover:border-slate-300">
                  <span className="w-8 h-8 rounded-lg grid place-items-center bg-slate-100 text-slate-700">
                    <I className="w-4 h-4" />
                  </span>
                  <div className="mt-2.5 text-[13.5px] font-semibold text-slate-900 inline-flex items-center gap-1">
                    {o.label} <ArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover:translate-x-0.5 transition-transform" />
                  </div>
                  <p className="mt-1 text-[12.5px] leading-relaxed text-slate-600">{o.title}</p>
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-6 rounded-xl border border-slate-200 bg-white p-5 flex flex-col sm:flex-row sm:items-center gap-4">
          <div className="flex-1">
            <div className="text-[14px] font-semibold text-slate-900">Hiring? That’s ready now.</div>
            <p className="mt-1 text-[13px] text-slate-600">Create a job simulation, send it to candidates and compare how they really work.</p>
          </div>
          <button type="button" onClick={onHire} className="h-10 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-[13.5px] font-semibold text-white inline-flex items-center gap-2 shrink-0">
            Create a job simulation <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
