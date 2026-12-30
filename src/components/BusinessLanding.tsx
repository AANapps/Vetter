import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, Bot, Briefcase, Cable, LineChart, MessageSquareText, Network, PlayCircle, Wand2, ChevronDown, ClipboardCheck, Eye, ShieldCheck } from 'lucide-react';
import { DoneMark, TrophyMarkPlain } from './icons';
import { TestTypeCards } from './TestTypeCards';
import { PricingSection } from './PricingSection';
import { Reveal, ScrollLine, WordsIn, motion } from './Motion';
import { AgentFlowDemo, AiTestWriterDemo, SkillsMarquee } from './AiDemos';
import { CANDIDATE_TOOLS, IntegrationsMarquee } from './IntegrationsMarquee';
import { AgentWorkflowDemo } from './MapPreview';
import { DRAFT_KEY, WorkflowExplorer } from './WorkflowExplorer';
import { AFFILIATES_OPEN, WORK_OPEN } from '../lib/features';
import { BrandSparkle } from './Brand';

// What Corprax does for a company beyond hiring: the Company Map and what runs on it (docs/company-model.md)
const OPERATE = [
  {
    icon: MessageSquareText,
    title: 'Map it from a prompt',
    text: 'Describe your teams, tools and how work gets done, or upload documents. Corprax drafts the map; what it adds is marked inferred until someone confirms it.',
  },
  {
    icon: Wand2,
    title: 'Automate this',
    text: 'For each step choose: keep a person, fixed rules, an AI agent, or an agent with a person approving. Corprax plans a copy; your live workflow is untouched.',
  },
  {
    icon: Bot,
    title: 'Test any AI agent',
    text: 'Run Claude, OpenAI, your own endpoint or an MCP server on your own workflows in a sandbox. Scored on accuracy, policy, escalation, security and cost.',
  },
  {
    icon: PlayCircle,
    title: 'Simulate workflows',
    text: 'Run a process with practice data, branches, approvals and failures. Compare today’s process with a proposed one, side by side.',
  },
  {
    icon: Cable,
    title: 'Connect your tools',
    text: 'One-click, read-only connections to HubSpot, Zendesk, monday, Outlook, Google Sheets and Jira. Emails, phone and card numbers are hidden before data leaves the server.',
  },
  {
    icon: LineChart,
    title: 'Ask, forecast, report',
    text: 'Ask questions of your map, find bottlenecks and automation opportunities, forecast cost and capacity, and get reports that link every conclusion to its evidence.',
  },
];

const STEPS = [
  {
    icon: Briefcase,
    title: 'Post a job',
    text: 'Describe the role. Corprax lists it on your page and on Google Jobs, and you can invite people by email or link.',
  },
  {
    icon: ClipboardCheck,
    title: 'Send a job simulation',
    text: 'Pick a ready simulation for the role, or paste your job description and Corprax builds one: a working day on a desktop with the tools of the job.',
  },
  {
    icon: TrophyMarkPlain,
    title: 'Hire from the leaderboard',
    text: 'Every answer is marked for you. Candidates are ranked by what they can do, with every answer there to review.',
  },
];

// What the integrity monitor records during a test (src/lib/integrity.ts)
const WATCHED = [
  'Switching tab or to another app',
  'Time away from the test',
  'Narrowing the window to fit something beside it',
  'Pasting text from outside the test',
  'Copying, cutting and right-clicking',
  'Screenshot keys',
  'A second screen being connected',
];

const INTEGRITY_SCALE = [
  { label: 'Clean', dot: 'bg-emerald-500' },
  { label: 'Low', dot: 'bg-lime-500' },
  { label: 'Some', dot: 'bg-amber-500' },
  { label: 'Suspicious', dot: 'bg-orange-500' },
  { label: 'Highly suspicious', dot: 'bg-rose-600' },
];

const FAQ = [
  {
    q: 'What is the Company Map?',
    a: 'A live model of your company: departments, people, AI agents, workflows, systems and data, and how they connect. You build it from a short description, documents or one-click connections, then automate, simulate, test agents and hire on top of it.',
  },
  {
    q: 'Can Corprax change our live systems?',
    a: 'No. Connections are read-only, simulations and agent tests run in a sandbox, and automation plans are copies until you approve them. Nothing is sent to your tools.',
  },
  {
    q: 'Which AI agents can we test?',
    a: 'Claude and OpenAI models, your own agent behind an https endpoint, or an MCP server. Each runs on the same cases from your workflows, so you can compare them fairly.',
  },
  {
    q: 'When should candidates take the test?',
    a: 'At the start. Every applicant takes the job’s tests before their application reaches you, so you only read applications that come with a score, and you can interview the best people first.',
  },
  {
    q: 'Can we use our own questions?',
    a: 'Yes. Build a test by hand question by question, have Corprax’s AI write one from your job description, or mix your tests with ready-made ones from the library.',
  },
  {
    q: 'How do you stop cheating?',
    a: 'Corprax records what the browser can see during a test (tab and window switches, pasting from elsewhere, a second screen and more) and turns it into a label from green to red on every application. Highly suspicious applications are set aside automatically. AI-written tests are new for each role, so answers are hard to share.',
  },
  {
    q: 'Does it replace interviews?',
    a: 'No. It tells you who to interview. Spend your interview time on people who have already shown they can do the work.',
  },
  {
    q: 'How is marking done?',
    a: 'Code, SQL and spreadsheet tasks are checked automatically; written and short answers are marked by AI, with partial credit and no penalty for typos. You can open every answer and see how it was marked.',
  },
  {
    q: 'Do candidates pay?',
    a: 'Never. Corprax is free for candidates, and they keep their scores to use for other jobs.',
  },
  {
    q: 'What does it cost?',
    a: 'Your first job is free, with no card. After that, pay per job or by the month; AI test writing uses prepaid credit, and Corprax shows the cost before it writes. See the plans below.',
  },
  {
    q: 'How long does it take to set up?',
    a: 'Minutes. Paste a job description into the chat, pick tests, and post the job. A typical AI-written test is ready in a few minutes.',
  },
];

// What companies see before signing up: what Corprax does for hiring, how it works, and the plans
// Tool names flowing by, with a heading: names in look-alike fonts and brand colours, not logos
const ToolsStrip: React.FC<{ eyebrow: string; title: string; text: string; tools?: React.ComponentProps<typeof IntegrationsMarquee>['tools']; lead?: string }> = ({ eyebrow, title, text, tools, lead }) => (
  <section className="py-8">
    <Reveal className="max-w-2xl mx-auto px-4 text-center">
      <p className="text-xs font-medium uppercase tracking-[0.16em] text-slate-500">{eyebrow}</p>
      <h2 className="mt-3 text-2xl sm:text-4xl font-semibold tracking-tighter text-slate-900">{title}</h2>
      <p className="mt-3 text-sm text-slate-600">{text}</p>
    </Reveal>
    <div className="mt-6">
      <IntegrationsMarquee tools={tools} lead={lead} />
    </div>
    <p className="mt-3 px-4 text-center text-[11px] text-slate-400">
      All product names are trademarks of their respective owners. Use does not imply endorsement or partnership.
    </p>
  </section>
);

export const BusinessLanding: React.FC<{ top?: React.ReactNode; onJoin: (reason?: string) => void; onOpenGuide: (slug: string | null) => void }> = ({
  top,
  onJoin,
  onOpenGuide,
}) => {
  const stepsRef = useRef<HTMLOListElement>(null);
  // Which product the page shows: Work first (user, 2026-12-02), Hire second; kept in the address (#/business for Work,
  // #/business/hire for Hire; old #/pricing links open Hire at its plans)
  const [product, setProduct] = useState<'hire' | 'work'>(() => (!WORK_OPEN || window.location.pathname.startsWith('/hiring') || window.location.hash.startsWith('#/business/hire') || window.location.hash === '#/pricing' ? 'hire' : 'work'));
  const switchTo = (p: 'hire' | 'work') => {
    setProduct(p);
    window.history.replaceState(window.history.state, '', p === 'hire' ? '/hiring/' : '/#/business');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const startWork = () => onJoin('Create a company account to try Corprax Work. It’s free while it’s in beta.');
  const startFree = () => onJoin('Create a company account to post your first job. It’s free.');
  const startMap = () => onJoin('Create a company account and describe your company. Corprax drafts your map from it.');
  // The workflow demo's "Map my workflow": the visitor's version pre-fills "Tell us about your company" at sign-up
  const applyWorkflow = (text: string) => {
    try {
      sessionStorage.setItem(DRAFT_KEY, text.slice(0, 4000));
    } catch {
      /* private mode: sign-up just starts empty */
    }
    onJoin('Create a company account. Corprax maps your workflow from what you wrote, and tests it before anything runs.');
  };
  const seePricing = () => document.getElementById('pricing')?.scrollIntoView({ behavior: 'smooth' });
  // Old #/pricing links open here at the plans
  useEffect(() => {
    if (window.location.hash === '#/pricing' || window.location.hash === '#pricing') document.getElementById('pricing')?.scrollIntoView();
  }, []);
  // From a client's example results (ClientPitch.tsx), a plan picked there: sign-up opens straight away, once
  useEffect(() => {
    const url = new URL(window.location.href);
    const plan = url.searchParams.get('pick');
    if (!plan) return;
    url.searchParams.delete('pick');
    window.history.replaceState(window.history.state, '', url);
    choosePlan(plan);
  }, []);
  const choosePlan = (plan: string) =>
    onJoin(
      plan === 'enterprise'
        ? 'Create a company account and we’ll be in touch about Enterprise.'
        : 'Create a company account to get started. Your first job is free.'
    );

  return (
    <div>
      {/* Hero: the pitch beside the AI turning a job description into a test */}
      <div className="relative isolate">
        <div className="ai-grid" />
        <div className="ai-aurora ai-aurora-still">
          <span />
          <span />
          <span />
          <span />
        </div>
        {top}
        {/* Two products, one switch: Hire first (job simulations), then Work (projects, agents and the map) */}
        <div className="relative flex justify-center pt-6 px-4">
          <div role="tablist" aria-label="Corprax products" className="grid grid-cols-2 p-1 rounded-2xl bg-white/80 backdrop-blur border border-slate-200 shadow-sm">
            {(
              [
                { id: 'hire', label: 'Hire', sub: 'Job simulations', icon: Briefcase },
                { id: 'work', label: 'Work', sub: 'Projects, agents & map', icon: Network },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                role="tab"
                aria-selected={product === t.id}
                onClick={() => switchTo(t.id)}
                className={`px-5 py-2 rounded-xl flex items-center gap-2.5 text-left transition-colors ${product === t.id ? 'btn-shine text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}
              >
                <t.icon className="w-4 h-4 shrink-0" />
                <span>
                  <span className="block text-sm font-semibold leading-tight">{t.label}</span>
                  <span className={`block text-[11px] leading-tight ${product === t.id ? 'text-white/80' : 'text-slate-400'}`}>{t.sub}</span>
                </span>
              </button>
            ))}
          </div>
        </div>
        {product === 'hire' ? (
        <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-8 sm:pt-12 pb-10 grid gap-12 lg:grid-cols-[1.1fr_1fr] items-center">
          <div className="text-center lg:text-left">
            <Reveal y={10}>
              <span className="ai-chip">
                <BrandSparkle className="w-4 h-4" />
                Corprax Hire · job simulations
              </span>
            </Reveal>
            <h1 className="mt-6 text-[2.6rem] sm:text-7xl font-semibold tracking-tighter text-slate-900 leading-[0.98]">
              <WordsIn text={'Hire on job\nsimulations, not CVs'} highlight={['job', 'simulations,']} delay={0.1} />
            </h1>
            <Reveal delay={0.45}>
              <p className="mt-6 text-lg text-slate-600 max-w-xl mx-auto lg:mx-0">
                Candidates do the real job on a simulated work desktop: the emails, files, spreadsheets and tools of the role. Corprax builds the
                simulation from your job description, marks every step, and ranks everyone by what they can actually do.
              </p>
              <div className="mt-8 flex flex-col sm:flex-row justify-center lg:justify-start gap-3">
                <button
                  onClick={startFree}
                  className="group inline-flex items-center justify-center gap-2 px-6 py-3 rounded-full btn-shine text-white text-sm font-medium"
                >
                  Post your first job free <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
                </button>
                <button onClick={seePricing} className="px-6 py-3 rounded-full bg-white text-sm font-medium text-slate-800">
                  See pricing
                </button>
              </div>
              <ul className="mt-8 flex flex-wrap justify-center lg:justify-start gap-x-6 gap-y-2 text-sm text-slate-500">
                {['No card needed', 'First job free', 'Free for candidates'].map((t) => (
                  <li key={t} className="flex items-center gap-1.5">
                    <DoneMark className="w-4 h-4 text-slate-900" /> {t}
                  </li>
                ))}
              </ul>
            </Reveal>
          </div>
          {/* No scroll parallax: drifting up, the demo ran into the Hire | Work switch */}
          <Reveal delay={0.3} y={40}>
            <AiTestWriterDemo />
          </Reveal>
        </section>
        ) : (
        <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-8 sm:pt-12 pb-10 grid gap-12 lg:grid-cols-[1.1fr_1fr] items-center">
          <div className="text-center lg:text-left">
            <Reveal y={10}>
              <span className="ai-chip">
                <BrandSparkle className="w-4 h-4" />
                Corprax Work · AI agents · beta
              </span>
            </Reveal>
            <h1 className="mt-6 text-[2.6rem] sm:text-7xl font-semibold tracking-tighter text-slate-900 leading-[0.98]">
              <WordsIn text={'AI agents that do\nthe weekly work'} highlight={['AI', 'agents']} delay={0.1} />
            </h1>
            <Reveal delay={0.45}>
              <p className="mt-6 text-lg text-slate-600 max-w-xl mx-auto lg:mx-0">
                Say what you need in a sentence. Corprax builds the agent as a flow on your company map: where it gets the data, what it works out
                and who it tells. It's tested on your real data before it runs, and your workspaces and map keep it all in one place.
              </p>
              <div className="mt-8 flex flex-col sm:flex-row justify-center lg:justify-start gap-3">
                <button onClick={startWork} className="group inline-flex items-center justify-center gap-2 px-6 py-3 rounded-full btn-shine text-white text-sm font-medium">
                  Try Corprax Work free <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
                </button>
              </div>
              <ul className="mt-8 flex flex-wrap justify-center lg:justify-start gap-x-6 gap-y-2 text-sm text-slate-500">
                {['No card needed', 'Free in beta', 'Read-only connections'].map((t) => (
                  <li key={t} className="flex items-center gap-1.5">
                    <DoneMark className="w-4 h-4 text-slate-900" /> {t}
                  </li>
                ))}
              </ul>
            </Reveal>
          </div>
          <Reveal delay={0.3} y={40}>
            <AgentFlowDemo />
          </Reveal>
        </section>
        )}
      </div>

      {product === 'hire' ? (
        <>
      {/* The tools candidates work in, then the core skills (user, 2026-12-08) */}
      <ToolsStrip
        eyebrow="Real tools"
        title="Tested on the tools you already use"
        text="Candidates work in the same kinds of tools as your team: spreadsheets, databases, email, dashboards and code."
        tools={CANDIDATE_TOOLS}
        lead="Job simulations cover"
      />
      <section className="pt-4 pb-4">
        <Reveal className="max-w-2xl mx-auto px-4 text-center mb-5">
          <p className="text-xs font-medium uppercase tracking-[0.16em] text-slate-500">Core skills</p>
          <h2 className="mt-3 text-2xl sm:text-4xl font-semibold tracking-tighter text-slate-900">The skills behind every role</h2>
          <p className="mt-3 text-sm text-slate-600">Each simulation is marked on the skills the job needs, so you see who can do the work, not who writes the best CV.</p>
        </Reveal>
        <Reveal>
          <SkillsMarquee />
        </Reveal>
      </section>

      {/* How it works */}
      <section id="how-it-works" className="scroll-mt-16 max-w-6xl mx-auto px-4 sm:px-6 py-14 grid gap-12 lg:grid-cols-[1fr_1.3fr]">
        <div className="lg:sticky lg:top-28 self-start">
          <Reveal>
            <p className="text-xs font-medium uppercase tracking-[0.16em] text-slate-500">How it works</p>
            <h2 className="mt-3 text-3xl sm:text-5xl font-semibold tracking-tighter text-slate-900 leading-[1.02]">From job post to shortlist in a day</h2>
          </Reveal>
        </div>
        <ol ref={stepsRef} className="relative space-y-12 pl-12">
          <ScrollLine target={stepsRef} className="left-[1.1rem] top-2 bottom-2" />
          {STEPS.map((step, i) => {
            const Icon = step.icon;
            return (
              <Reveal as="li" key={step.title} className="relative">
                <span className="absolute -left-12 top-0 w-9 h-9 rounded-xl bg-white ring-1 ring-slate-200 flex items-center justify-center text-slate-900">
                  <Icon className="w-4 h-4" />
                </span>
                <span className="font-mono text-xs text-slate-400">0{i + 1}</span>
                <h3 className="mt-1 text-xl font-semibold tracking-tight text-slate-900">{step.title}</h3>
                <p className="mt-1.5 text-slate-600 max-w-md">{step.text}</p>
              </Reveal>
            );
          })}
        </ol>
      </section>

      {/* Formats */}
      <section id="formats" className="scroll-mt-16 bg-slate-50/70 border-y border-slate-200/70">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-16">
          <Reveal className="max-w-2xl">
            <p className="text-xs font-medium uppercase tracking-[0.16em] text-slate-500">Job simulations</p>
            <h2 className="mt-2 text-3xl sm:text-5xl font-semibold tracking-tighter leading-[1.02] text-slate-900">A day in the job, simulated</h2>
            <p className="mt-3 text-slate-600">
              A briefing, the core work, a curveball and a report back, on a desktop with the apps of the role. Short questions come first; most of
              the marks are on the simulation, so you see how they’d actually work.
            </p>
          </Reveal>
          <Reveal>
          <button onClick={() => switchTo('work')} className="mt-6 inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-900">
            <BrandSparkle className="w-3.5 h-3.5" /> Could an AI agent do part of this role? Test agents on the same workflows in Corprax Work. <span className="font-medium text-indigo-600">See Work →</span>
          </button>
          </Reveal>
          <Reveal className="mt-10">
            <TestTypeCards />
          </Reveal>
        </div>
      </section>

      {/* Scores you can check */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 py-16 grid gap-10 lg:grid-cols-2 items-center">
        <Reveal>
          <p className="text-xs font-medium uppercase tracking-[0.16em] text-slate-500">Results</p>
          <h2 className="mt-2 text-3xl sm:text-5xl font-semibold tracking-tighter leading-[1.02] text-slate-900">A score you can check</h2>
          <p className="mt-3 text-slate-600">
            Every candidate gets an overall score and a score for each skill. Open any of them to see the answers behind it and how each was
            marked. Nothing is a black box.
          </p>
          <ul className="mt-6 space-y-3 text-sm text-slate-700">
            {[
              'Candidates ranked and split into tiers by overall score',
              'Filter to people who meet every required skill score',
              'Every answer there to review, with partial credit shown',
              'Download results as a CSV for your team or your own system',
            ].map((t) => (
              <li key={t} className="flex gap-2">
                <DoneMark className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" /> {t}
              </li>
            ))}
          </ul>
        </Reveal>
        <Reveal className="rounded-2xl bg-white p-6 border border-slate-200">
          <div className="flex items-center justify-between">
            <div className="text-sm font-semibold tracking-tight text-slate-900">Amara O. · Data Analyst</div>
            <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Example</span>
          </div>
          <div className="mt-1 text-xs text-slate-500">SQL and spreadsheet simulation</div>
          <div className="mt-5 space-y-3">
            {[
              { skill: 'SQL', score: 96 },
              { skill: 'Spreadsheets', score: 92 },
              { skill: 'Data cleaning', score: 88 },
              { skill: 'Explaining results', score: 81 },
            ].map((r) => (
              <div key={r.skill} className="grid grid-cols-[8rem_1fr_2.5rem] items-center gap-3 text-sm">
                <span className="text-slate-700">{r.skill}</span>
                <div className="h-1 rounded-full bg-slate-100 overflow-hidden">
                  <motion.div className="h-full rounded-full ai-gradient" initial={{ width: 0 }} whileInView={{ width: `${r.score}%` }} viewport={{ once: true }} transition={{ duration: 1.1, ease: [0.22, 1, 0.36, 1] }} />
                </div>
                <span className="font-mono font-bold tabular-nums text-right text-slate-900">{r.score}</span>
              </div>
            ))}
          </div>
          <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between text-sm">
            <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-800">
              <span className="w-2 h-2 rounded-full bg-emerald-500" /> Clean
            </span>
            <span className="text-slate-900 font-medium">See every answer</span>
          </div>
        </Reveal>
      </section>

      <section className="max-w-6xl mx-auto px-4 sm:px-6 -mt-10 pb-16 text-center">
          <button onClick={() => switchTo('work')} className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-900">
            <BrandSparkle className="w-3.5 h-3.5" /> Map how your company works, then build job simulations from your real workflows. <span className="font-medium text-indigo-600">Company Map →</span>
          </button>
      </section>

      {/* Anti-cheat */}
      <section id="anti-cheat" className="scroll-mt-16 relative isolate overflow-hidden bg-slate-950 text-white">
        <div className="ai-grid ai-grid-dark" />
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-16 grid gap-10 lg:grid-cols-2">
          <Reveal>
            <p className="text-xs font-medium uppercase tracking-[0.16em] text-slate-400">Anti-cheat</p>
            <h2 className="mt-2 text-3xl sm:text-5xl font-semibold tracking-tighter leading-[1.02]">Hard to game, and you can see why</h2>
            <p className="mt-3 text-slate-300">
              While a candidate is in a test, Corprax records what the browser can see. It weighs everything into one label on the application,
              and a timeline shows which question was on screen when each thing happened.
            </p>
            <div className="mt-6 flex flex-wrap gap-2">
              {INTEGRITY_SCALE.map((l) => (
                <span key={l.label} className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold">
                  <span className={`w-2 h-2 rounded-full ${l.dot}`} /> {l.label}
                </span>
              ))}
            </div>
            <p className="mt-6 text-sm text-slate-400">
              Highly suspicious applications are set aside automatically. Everything else is flagged for you to judge, never failed on its own.
            </p>
          </Reveal>
          <Reveal className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-2xl bg-white/[0.04] ring-1 ring-white/10 p-5">
              <Eye className="w-5 h-5 text-violet-300" />
              <h3 className="mt-3 font-semibold tracking-tight">What’s recorded</h3>
              <ul className="mt-2 space-y-1.5 text-sm text-slate-300">
                {WATCHED.map((w) => (
                  <li key={w}>· {w}</li>
                ))}
              </ul>
            </div>
            <div className="rounded-2xl bg-white/[0.04] ring-1 ring-white/10 p-5">
              <ShieldCheck className="w-5 h-5 text-violet-300" />
              <h3 className="mt-3 font-semibold tracking-tight">Built into the test</h3>
              <ul className="mt-2 space-y-1.5 text-sm text-slate-300">
                <li>· AI-written tests are new for each role</li>
                <li>· Hands-on tasks that a chatbot can’t do for them</li>
                <li>· Time limits candidates see before they start</li>
                <li>· An attempt counts once they sign and begin</li>
                <li>· Leaving the test means retaking it</li>
                <li>· Limit how many attempts each person gets</li>
              </ul>
            </div>
          </Reveal>
        </div>
      </section>

      <PricingSection onChoosePlan={choosePlan} />

      {/* FAQ */}
      <section id="faq" className="scroll-mt-16 max-w-3xl mx-auto px-4 sm:px-6 py-16">
        <Reveal><h2 className="text-3xl sm:text-4xl font-semibold tracking-tighter text-slate-900 text-center">Questions companies ask</h2></Reveal>
        <Reveal className="mt-8 divide-y divide-slate-200 border-y border-slate-200">
          {FAQ.map((f) => (
            <details key={f.q} className="group py-4">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold text-slate-900">
                {f.q}
                <ChevronDown className="w-4 h-4 text-slate-400 shrink-0 transition-transform group-open:rotate-180" />
              </summary>
              <p className="mt-2 text-sm text-slate-600">{f.a}</p>
            </details>
          ))}
        </Reveal>
      </section>

      {/* Closing */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 pb-24">
        <Reveal>
        <div className="relative isolate overflow-hidden rounded-[2rem] bg-slate-950 px-6 py-14 sm:px-12 text-center text-white">
          <div className="ai-grid ai-grid-dark" />
          <div className="ai-aurora ai-aurora-still">
            <span />
            <span />
            <span />
          </div>
          <h2 className="text-3xl sm:text-5xl font-semibold tracking-tighter leading-[1.02]">
            Try it on <span className="ai-text">your next hire</span>
          </h2>
          <p className="mt-4 text-slate-300 max-w-xl mx-auto">
            Post a job with one of Corprax’s ready-made job simulations and see who can do the work. Your first job is free.
          </p>
          <button
            onClick={startFree}
            className="group mt-8 inline-flex items-center gap-2 px-6 py-3 rounded-full btn-shine text-white text-sm font-medium"
          >
            Post your first job free <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
          </button>
          <p className="mt-3 text-xs text-slate-400">No card needed · Free for candidates</p>
        </div>
        </Reveal>
      </section>

      {/* The other product, one line */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 pb-16">
        <button onClick={() => switchTo('work')} className="group w-full rounded-2xl border border-slate-200 bg-white px-6 py-5 flex flex-wrap items-center justify-between gap-3 text-left hover:border-slate-300">
          <span>
            <span className="block text-xs font-medium uppercase tracking-[0.16em] text-slate-500">Also from Corprax</span>
            <span className="mt-1 block text-lg font-semibold tracking-tight text-slate-900">Corprax Work</span>
            <span className="block text-sm text-slate-600">Projects, clients and tasks, an AI chat that updates them, and AI agents you can test.</span>
          </span>
          <ArrowRight className="w-5 h-5 text-slate-400 transition-transform group-hover:translate-x-1" />
        </button>
      </section>

        </>
      ) : (
        <>
      {/* The tools it works with, straight after the intro (user, 2026-12-08) */}
      <ToolsStrip
        eyebrow="Connections · beta"
        title="Works with the tools you already use"
        text="Read-only connections, so Corprax can map your workflows and test agents on real records without changing anything."
      />

      {/* Workspaces from a sentence: what the Project manager's set-up makes */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 py-14 grid gap-10 lg:grid-cols-2 items-center">
        <Reveal>
          <p className="text-xs font-medium uppercase tracking-[0.16em] text-slate-500">Project manager</p>
          <h2 className="mt-3 text-3xl sm:text-5xl font-semibold tracking-tighter text-slate-900 leading-[1.02]">
            Workspaces from <span className="ai-text">one sentence</span>
          </h2>
          <p className="mt-3 text-slate-600">
            Say what your business does. Corprax sets up the workspaces you need, with the right columns and stages: tasks and clients always,
            then stock, deliveries, orders or whatever you track. Then tell the chat what happened and it updates them.
          </p>
          <ul className="mt-6 space-y-3 text-sm text-slate-700">
            {['“New client came in” adds them to Clients', '“The website copy is done” ticks off the task', 'Overdue and coming-up tasks on one dashboard', 'Boards, kanban, automations and a sales pipeline in one Project manager'].map((t) => (
              <li key={t} className="flex gap-2">
                <DoneMark className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" /> {t}
              </li>
            ))}
          </ul>
          <button onClick={() => switchTo('hire')} className="mt-6 inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-900">
            <BrandSparkle className="w-3.5 h-3.5" /> Growing the team? Hire on job simulations of the work in these workspaces. <span className="font-medium text-indigo-600">Corprax Hire →</span>
          </button>
        </Reveal>
        <Reveal delay={0.15} className="grid gap-3 sm:grid-cols-2">
          {[
            { name: 'Tasks', cols: ['Owner', 'Status', 'Due date', 'Priority'] },
            { name: 'Clients', cols: ['Contact name', 'Email', 'Phone', 'Client status'] },
            { name: 'Inventory', cols: ['SKU', 'Stock level', 'Reorder point', 'Supplier'] },
            { name: 'Deliveries', cols: ['Address', 'Driver', 'Vehicle', 'Delivery date'] },
          ].map((w) => (
            <div key={w.name} className="rounded-2xl bg-white border border-slate-200 p-4">
              <div className="text-sm font-semibold text-slate-900">{w.name}</div>
              <div className="mt-2 flex flex-wrap gap-1">
                {w.cols.map((c) => (
                  <span key={c} className="px-1.5 py-0.5 rounded bg-slate-100 text-[11px] text-slate-600">
                    {c}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </Reveal>
      </section>

      {/* Agents: test before you trust, beside a workflow running */}
      <section className="bg-slate-50/70 border-y border-slate-200/70">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-16 grid gap-12 lg:grid-cols-2 items-center">
          <Reveal>
            <p className="text-xs font-medium uppercase tracking-[0.16em] text-slate-500">AI agents</p>
            <h2 className="mt-3 text-3xl sm:text-5xl font-semibold tracking-tighter text-slate-900 leading-[1.02]">Test before you trust</h2>
            <p className="mt-3 text-slate-600">
              Say what to automate in one line. Corprax drafts the agents and tests the whole workflow in a sandbox, against your current process,
              before anything goes live.
            </p>
            <ul className="mt-6 space-y-3 text-sm text-slate-700">
              {[
                'Starter cases: routine, hand-over, missing data and planted instructions',
                'Replay on real records from a connected tool, read-only',
                'Every action, input and decision traced; nothing sent to live systems',
                'Compare agents and versions side by side, labelled simulated',
                'Agent Studio: instructions, tools, permissions, escalation, approval before use',
              ].map((t) => (
                <li key={t} className="flex gap-2">
                  <DoneMark className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" /> {t}
                </li>
              ))}
            </ul>
            <button onClick={() => switchTo('hire')} className="mt-6 inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-900 text-left">
              <BrandSparkle className="w-3.5 h-3.5" /> Need a person for a step instead? Corprax Hire tests them on the same workflow. <span className="font-medium text-indigo-600 whitespace-nowrap">See Hire →</span>
            </button>
          </Reveal>
          <Reveal delay={0.15}>
            <AgentWorkflowDemo />
          </Reveal>
        </div>
      </section>

      {/* Corprax Work: the Company Map, after hiring and agents */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 py-14">
        <Reveal className="max-w-3xl mx-auto text-center">
          <p className="text-xs font-medium uppercase tracking-[0.16em] text-slate-500">Company Map</p>
          <h2 className="mt-3 text-3xl sm:text-5xl font-semibold tracking-tighter text-slate-900 leading-[1.02]">
            See how work <span className="ai-text">flows through your company</span>
          </h2>
          <p className="mt-3 text-slate-600">
            Pick a workflow and watch a case move from team to team. Just say what to change, or click a step to do it by hand. Then describe your own and Corprax maps it.
          </p>
        </Reveal>
        <Reveal delay={0.1} className="mt-10">
          <WorkflowExplorer onApply={applyWorkflow} />
        </Reveal>
        <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {OPERATE.map((f, i) => {
            const Icon = f.icon;
            return (
              <Reveal key={f.title} delay={(i % 3) * 0.08} className="h-full">
                <div className="h-full rounded-2xl bg-white border border-slate-200 p-6">
                  <Icon className="w-5 h-5 text-slate-900" />
                  <h3 className="mt-4 font-semibold tracking-tight text-slate-900">{f.title}</h3>
                  <p className="mt-1.5 text-sm text-slate-600">{f.text}</p>
                </div>
              </Reveal>
            );
          })}
        </div>
      </section>

      {/* Closing */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 pb-24">
        <Reveal>
        <div className="relative isolate overflow-hidden rounded-[2rem] bg-slate-950 px-6 py-14 sm:px-12 text-center text-white">
          <div className="ai-grid ai-grid-dark" />
          <div className="ai-aurora ai-aurora-still">
            <span />
            <span />
            <span />
          </div>
          <h2 className="text-3xl sm:text-5xl font-semibold tracking-tighter leading-[1.02]">
            Describe your business <span className="ai-text">in one sentence</span>
          </h2>
          <p className="mt-4 text-slate-300 max-w-xl mx-auto">
            Corprax builds your workspaces, and the AI chat keeps them up to date. Free while Corprax Work is in beta.
          </p>
          <button
            onClick={startWork}
            className="group mt-8 inline-flex items-center gap-2 px-6 py-3 rounded-full btn-shine text-white text-sm font-medium"
          >
            Try Corprax Work free <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
          </button>
          <p className="mt-3 text-xs text-slate-400">No card needed · Free in beta</p>
        </div>
        </Reveal>
      </section>

      {/* The other product, one line */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 pb-16">
        <button onClick={() => switchTo('hire')} className="group w-full rounded-2xl border border-slate-200 bg-white px-6 py-5 flex flex-wrap items-center justify-between gap-3 text-left hover:border-slate-300">
          <span>
            <span className="block text-xs font-medium uppercase tracking-[0.16em] text-slate-500">Also from Corprax</span>
            <span className="mt-1 block text-lg font-semibold tracking-tight text-slate-900">Corprax Hire</span>
            <span className="block text-sm text-slate-600">Hire on job simulations of the real work, not CVs.</span>
          </span>
          <ArrowRight className="w-5 h-5 text-slate-400 transition-transform group-hover:translate-x-1" />
        </button>
      </section>

        </>
      )}

      {/* Plain pages for reading (and for search engines): resources, the test library, pricing, about */}
      <footer className="max-w-6xl mx-auto px-4 sm:px-6 pb-12 text-sm text-slate-500 flex flex-wrap gap-x-6 gap-y-2 justify-center">
        <a href="/tests/" className="hover:text-slate-900">Test library</a>
        <a href="/resources/" className="hover:text-slate-900">Resources</a>
        <a href="/pricing/" className="hover:text-slate-900">Pricing</a>
        <a href="/about/" className="hover:text-slate-900">About Corprax</a>
        <a href="/guides/" className="hover:text-slate-900">Guides</a>
        {AFFILIATES_OPEN && <a href="/affiliates" className="hover:text-slate-900">Affiliates</a>}
        <a href="/privacy/" className="hover:text-slate-900">Privacy</a>
        <a href="/terms/" className="hover:text-slate-900">Terms</a>
      </footer>
    </div>
  );
};
