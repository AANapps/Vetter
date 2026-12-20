// Corprax Work's coming-soon pages (user, 2026-12-06): while WORK_OPEN is false, everyone but the Corprax team sees a
// landing page on each Work page (Home, Project manager, Agents, Company Map) showing what's coming there, with the
// same made-up demos as the public page, links to the other Work pages and a way to Hire, which is ready now.
import React from 'react';
import { ArrowRight, Bot, FlaskConical, FolderKanban, House, Network, Zap } from 'lucide-react';
import { DoneMark } from './icons';
import { SampleAgentReport } from './AgentTestsPage';
import type { AppTab } from './Navigation';
import { TryAgent, TryAutomation, TryWorkChat } from './WorkTryDemos';
import { WorkflowExplorer } from './WorkflowExplorer';

export type WorkPage = 'business-work' | 'business-projects' | 'business-agents' | 'business-agent-tests' | 'business-map' | 'business-automations';

type Page = {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  title: string;
  lead: string;
  points: string[];
  demo: React.ReactNode;
  wide?: boolean;
  how: [string, string][];
  why: [string, string][];
};

// Each Work page sells itself (user, 2026-12-12): a heading, what it does, a demo to use, how it works and why it helps
const PAGES: Record<WorkPage, Page> = {
  'business-work': {
    icon: House,
    label: 'Work chat',
    title: 'Run your day from one chat',
    lead: 'Tell Corprax what happened and it updates the right workspace, chases what’s due and spots what to automate.',
    points: ['“New client came in” adds them to Clients', 'Overdue and coming-up work on one dashboard', 'Suggests automations from what you do often'],
    demo: <TryWorkChat />,
    how: [['Say what happened', 'In a sentence, the way you’d tell a colleague.'], ['Corprax files it', 'The right board, row and owner, with follow-ups.'], ['See the day at a glance', 'What’s overdue, due today and done.']],
    why: [['No forms to fill', 'Updates happen as you talk.'], ['Nothing slips', 'Due dates are chased for you.'], ['One place', 'Every workspace, one chat.']],
  },
  'business-projects': {
    icon: FolderKanban,
    label: 'Project manager',
    title: 'Workspaces from one sentence',
    lead: 'Say what your business does and Corprax sets up the boards you need, with the right columns and stages.',
    points: ['Boards, kanban and a sales pipeline', 'Tasks, owners and due dates for the whole team', 'Every board linked to your Company Map'],
    demo: <TryWorkChat />,
    how: [['Describe your work', 'A sentence about what you do.'], ['Get your boards', 'Columns and stages that fit.'], ['Work as a team', 'Owners, dates and updates.']],
    why: [['Set up in minutes', 'No templates to hunt for.'], ['Fits how you work', 'Change anything by asking.'], ['Connected', 'Boards show on your map.']],
  },
  'business-automations': {
    icon: Zap,
    label: 'Automations',
    title: 'Automate the steps you repeat every day',
    lead: 'Pick what starts it and what happens next, or just describe it. Test it on a sample before it touches anything real.',
    points: ['Triggers from forms, email, your CRM and more', 'AI steps that write, sort and summarise', 'A test run on sample data before it goes live'],
    demo: <TryAutomation />,
    how: [['Describe or pick', '“When a form comes in, add them to the CRM and reply.”'], ['Test it safely', 'A run on sample data shows each step.'], ['Switch it on', 'It runs on its own, and every run is logged.']],
    why: [['Hours back each week', 'The copy-paste work goes.'], ['No code', 'Apps, steps and filters, like make.com.'], ['On your map', 'Every automation shows where it runs.']],
  },
  'business-agents': {
    icon: Bot,
    label: 'AI agents',
    title: 'Agents that do the busywork, safely',
    lead: 'Give an agent a job and only the access it needs, app by app. Anything risky goes to a person to approve.',
    points: ['Only the access you give it, app by app', 'A person approves anything over its limits', 'Tested in a sandbox before it does real work'],
    demo: <TryAgent />,
    how: [['Give it a job', '“Answer order questions and refund small amounts.”'], ['Set its access', 'Tick what it may do in each app.'], ['Test, then go live', 'Try it on examples in a sandbox first.']],
    why: [['Safe by default', 'It can’t do what you didn’t allow.'], ['People stay in charge', 'Approvals for anything risky.'], ['Always accountable', 'Every action is logged.']],
  },
  'business-agent-tests': {
    icon: FlaskConical,
    label: 'Agent tests',
    title: 'Test any AI agent before it does real work',
    lead: 'Built on Claude, ChatGPT, Gemini or your own stack? Connect it to a sandbox company and see how accurate, fast and safe it really is.',
    points: ['Real work scenarios in CRM, help desk, sheets and email', 'Planted traps check it can’t be tricked into leaking data', 'Separate scores for accuracy, efficiency, security and reliability'],
    demo: <SampleAgentReport />,
    how: [['Connect your agent', 'Add the Corprax connector or give us its API.'], ['It does the work', 'Real tasks in a sandbox with fake data.'], ['Get the report', 'Scores, failures and a replay of every action.']],
    why: [['Know before you trust it', 'Find the mistakes in a sandbox, not with customers.'], ['Any AI', 'Claude, ChatGPT, Gemini or your own.'], ['Compare versions', 'See if a change made it better or worse.']],
  },
  'business-map': {
    icon: Network,
    label: 'Company Map',
    title: 'See how work flows through your company',
    lead: 'Your teams, people, tools and processes on one live map, drafted from a short description. Then automate any step of it.',
    points: ['Drafted from a few sentences about your company', 'Click any team or process to see how it runs', 'Everything you add shows on the map'],
    demo: <WorkflowExplorer talk={false} />,
    wide: true,
    how: [['Describe your company', 'A few sentences is enough.'], ['Get your map', 'Teams, tools and how work moves.'], ['Improve it', 'Automate or hand steps to agents.']],
    why: [['See the whole picture', 'Every process in one view.'], ['Find the bottlenecks', 'Where work waits and why.'], ['Always current', 'It updates as you work.']],
  },
};

const ORDER: WorkPage[] = ['business-map', 'business-automations', 'business-agents', 'business-agent-tests', 'business-work'];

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
      <h1 className="mt-4 text-3xl sm:text-[2.6rem] font-semibold tracking-tight text-slate-900 leading-[1.08]">{p.title}</h1>
      <p className="mt-3 max-w-xl text-[15px] leading-relaxed text-slate-600">{p.lead}</p>
      <ul className="mt-5 space-y-2.5 text-[14px] text-slate-700">
        {p.points.map((t) => (
          <li key={t} className="flex gap-2">
            <DoneMark className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" /> {t}
          </li>
        ))}
      </ul>
      <p className="mt-5 text-[12.5px] text-slate-500">{p.wide ? 'Explore the example map below.' : 'Try it on the right.'} It opens here when it’s ready, nothing to install.</p>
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

        {/* How it works */}
        <section className="mt-16">
          <h2 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400">How it works</h2>
          <ol className="mt-3 grid gap-3 sm:grid-cols-3">
            {p.how.map(([t, d], i) => (
              <li key={t} className="rounded-xl border border-slate-200 bg-white p-5">
                <span className="w-7 h-7 rounded-full bg-indigo-600 text-white grid place-items-center text-xs font-bold">{i + 1}</span>
                <div className="mt-3 text-[14px] font-semibold text-slate-900">{t}</div>
                <p className="mt-1 text-[13px] leading-relaxed text-slate-600">{d}</p>
              </li>
            ))}
          </ol>
        </section>

        {/* Why it helps */}
        <section className="mt-8 grid gap-6 sm:grid-cols-3 border-y border-slate-200 py-8">
          {p.why.map(([t, d]) => (
            <div key={t}>
              <div className="text-[15px] font-semibold text-slate-900">{t}</div>
              <p className="mt-1 text-[13px] text-slate-600">{d}</p>
            </div>
          ))}
        </section>

        {/* The rest of Work */}
        <div className="mt-12">
          <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400">Also coming in Corprax Work</div>
          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            {ORDER.filter((x) => x !== page).slice(0, 3).map((x) => {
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
