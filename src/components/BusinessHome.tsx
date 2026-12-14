import { useCurrency } from '../lib/currency';
import { TRAINING, asksForTraining, searchTraining } from '../data/trainingCatalogue';
import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AiMark, BrandWordmark, ChatMark } from './Brand';
import { ArrowRight, ArrowUp, Briefcase, Check, ChevronDown, Circle, ExternalLink, Eye, Loader2, Lock, MessageSquare, Monitor, Pencil, Plus, Search, Send, Square, Trash2, UserSearch, Wand2, X } from 'lucide-react';
import { SavedChat } from '../lib/chatHistory';
import { AssessmentTest, Business, JobPosting, QuestionType, TestKind, User, isJobSim, levelName } from '../types';
import { Pic } from './Pic';
import { StarterArt, StarterArtKind } from './StarterArt';
import { AdvisorTurn, CUSTOM_KIND_LABELS, CustomIdea, HomeBuild, SuggestedPerson, askAdvisor, testOutline } from '../lib/testAdvisor';
import { Credit, loadCredit, startAiRun, stopAiRun } from '../lib/aiRequest';
import { ChatContext, ChatState, TestPlan, proposePlan } from '../lib/testChat';
import { ReusableApp, reusableApps } from '../lib/libraryApps';
import { QUESTION_STYLES } from '../lib/questionTypes';
import { aiSimulationsFor } from '../lib/sectors';
import { DraftPreview } from './DraftPreview';
import { kindLabel } from './KindChoice';
import { CreditMeter, NotCharged } from './CreditMeter';
import { CreditsDialog } from './CreditsDialog';
import { openTab, routeFor } from '../lib/crossRoute';
import { TypeOut, typingMs, useFreshMessages } from './TypeOut';

interface BusinessHomeProps {
  business?: Business;
  jobs: JobPosting[];
  tests: AssessmentTest[];
  // How many tests the company has written, and drafts it's still writing
  ownTestCount: number;
  draftCount: number;
  // AI test creation comes with a paid plan (the Corprax team always has it); the advice here doesn't need one
  aiAllowed: boolean;
  planName: string;
  // The conversation, kept by the app so it survives moving between pages
  turns: AdvisorTurn[];
  onTurns: React.Dispatch<React.SetStateAction<AdvisorTurn[]>>;
  // Everything about the company, sent with each message (src/lib/companyHub.ts)
  getHub?: () => Promise<Record<string, unknown>>;
  // Chat history (src/lib/chatHistory.ts): a new chat puts this one in it; earlier chats can be opened or deleted
  onNewChat?: () => void;
  chatHistory?: SavedChat[];
  onOpenChat?: (chat: SavedChat) => void;
  onDeleteChat?: (id: string) => void;
  // The test this chat is building or changing, kept by the app so it carries on while the company looks at the test
  build: HomeBuild | null;
  onBuild: React.Dispatch<React.SetStateAction<HomeBuild | null>>;
  // Build: the AI test builder opens on the agreed plan (with the chat's state and the job it's for) and builds it
  onBuildPlan: (plan: TestPlan, chat: ChatState, kind: TestKind, jobId?: string) => void;
  // Whether a plan's builder is open now, or its build is kept as a draft (so its button opens rather than builds)
  planState?: (plan: TestPlan) => 'open' | 'draft' | undefined;
  // Opens a saved test in the AI test builder to change by asking
  onEditWithAI: (testId: string) => void;
  // Sends a saved test to candidates: through the job it's on, or a new job made for it
  onSendTest: (testId: string) => void;
  // Once a test is made in the chat: add it to a job (filled in from a job description pasted in the chat), or copy a
  // link to send it on its own
  onAddToJob?: (testId: string) => void;
  onCopyTestLink?: (testId: string) => void;
  // Shown above the starters, e.g. check-ins on people hired 30 and 90 days ago
  notice?: React.ReactNode;
  // Saves a hand edit made in the preview
  onUpdateTest: (test: AssessmentTest) => void;
  // Something to start the chat with, from elsewhere in the app (e.g. "make a test for this job"), and the job the test
  // it builds is for
  seed?: { text: string; jobId?: string };
  onSeedUsed: () => void;
  // The ready-made tests picked across the chat, taken on to the test plan
  onContinue: (tests: AssessmentTest[]) => void;
  // Builds an AI test straight away; the picked tests (and the reply's other ideas) wait in the test plan for it
  onBuildIdea: (idea: CustomIdea, picked: AssessmentTest[], others: CustomIdea[]) => void;
  onEditCopy: (test: AssessmentTest) => void;
  onBuildWithAI: (brief: string, kind?: TestKind) => void;
  // Guided training is made in its own builder, not planned as a test
  onCreateTraining: (brief: string) => void;
  onCreateOwn: () => void;
  onSeePlans: () => void;
  onOpenTest: (testId: string) => void;
  onGoTo: (tab: 'business-jobs' | 'business-tests' | 'business-candidates') => void;
  // Opens an item of the live training catalogue on the Training page, to read and book
  onOpenTraining?: (id: string) => void;
  // Everyone on Corprax, for the chat to suggest when the company asks to see candidates
  candidates: User[];
  // A candidate's profile in a pop-up over the chat
  renderProfile: (personId: string, onClose: () => void) => React.ReactNode;
  // Sends a job's tests to a candidate, as an invitation
  onInvite: (target: string, candidateIds: string[]) => void;
  // Opens the pop-up for choosing tests and job simulations (the company's own or the library's) to send these people
  onPickTests?: (candidateIds: string[]) => void;
}

// Outside tech the AI writes every kind of question but app simulations (those come from Corprax's library)
const NO_APP_STYLES: QuestionType[] = ['choice', 'multi', 'text', 'written', 'order', 'match', 'email', 'assistant', 'case', 'sheet', 'database', 'code', 'sql'];

// The chat so far as the test writer is told it, so it doesn't ask again what the company already said
const chatSummary = (turns: AdvisorTurn[]) =>
  turns
    .slice(-16)
    .map((t) => (t.role === 'user' ? `Company: ${t.text}` : `Corprax: ${t.text}${t.brief ? `\n(The role: ${t.brief})` : ''}`))
    .join('\n')
    .slice(-5000);

// Where a company starts: the three things most companies come to do, each starting the chat with that ask
type Starter = {
  id: string;
  // The small looping sketch at the top of the card
  art: StarterArtKind;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  title: string;
  body: string;
} & ({ ask: string } | { go: 'business-tests' });
const STARTERS: Starter[] = [
  { id: 'sim', art: 'sim', icon: Monitor, title: 'Create a job simulation', body: 'A day in the role on a real desktop: email, files, the apps they’d use. Built with AI for your job.', ask: 'I want to create a job simulation.' },
  { id: 'job', art: 'job', icon: Briefcase, title: 'Create a job and pick the perfect tests', body: 'Tell Corprax the role or paste the description; it picks the tests that prove it, ready to post.', ask: 'I want to create a job. Help me pick the perfect tests for it.' },
  { id: 'find', art: 'find', icon: UserSearch, title: 'Find the perfect candidate', body: 'Describe who you need. Corprax ranks people by the skills they’ve proven in tests.', ask: 'I’m looking for the perfect candidate. Help me find them.' },
];


// A company's home: a chat with Corprax about who they're hiring, which answers with a roadmap, the library tests that
// fit and custom pieces worth building. The menu sits on the left
export const BusinessHome: React.FC<BusinessHomeProps> = ({
  business,
  jobs,
  tests,
  ownTestCount,
  draftCount,
  aiAllowed,
  turns,
  onTurns,
  getHub,
  onNewChat,
  chatHistory = [],
  onOpenChat,
  onDeleteChat,
  onContinue,
  onBuildIdea,
  onEditCopy,
  onBuildWithAI,
  onCreateTraining,
  onCreateOwn,
  onSeePlans,
  onOpenTest,
  onGoTo,
  onOpenTraining,
  candidates,
  renderProfile,
  onInvite,
  onPickTests,
  build,
  onBuild,
  onBuildPlan,
  planState,
  onEditWithAI,
  onSendTest,
  onAddToJob,
  onCopyTestLink,
  notice,
  onUpdateTest,
  seed,
  onSeedUsed,
}) => {
  // A recommended candidate can be sent one of the company's jobs from the list; any test or job simulation (its own or
  // the library's) is chosen in a pop-up (onPickTests)
  const sendOptions: SendOption[] = jobs
    .filter((j) => j.status === 'active' && j.testIds.length > 0)
    .map((j) => ({ value: `job:${j.id}`, label: `${j.title} (${j.testIds.length} ${j.testIds.length === 1 ? 'test' : 'tests'})`, group: 'Your jobs' }));
  const [input, setInput] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  // The candidate whose profile is open over the chat
  const [viewing, setViewing] = useState<string | null>(null);
  const [thinking, setThinking] = useState(false);
  // The newest reply is written out as if typed live
  const freshTurn = useFreshMessages(turns.length);
  // The test open in the preview pop-up
  const [previewId, setPreviewId] = useState<string | null>(null);
  const previewTest = previewId ? tests.find((t) => t.id === previewId) : undefined;
  // Ready-made tests ticked from any reply; they stay ticked as the chat goes on, until the company carries on with them
  const [picked, setPicked] = useState<string[]>([]);
  const togglePick = (id: string) => setPicked((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  const pickAll = (ids: string[]) => setPicked((prev) => (ids.every((id) => prev.includes(id)) ? prev.filter((x) => !ids.includes(x)) : [...new Set([...prev, ...ids])]));
  const clearPicks = () => setPicked([]);
  const pickedTests = picked.flatMap((id) => {
    const t = tests.find((x) => x.id === id);
    return t ? [t] : [];
  });
  // The company's AI credit, for the tests this chat goes on to write; nothing shows when the site doesn't charge
  const [credit, setCredit] = useState<Credit | null>(null);
  const [topUpOpen, setTopUpOpen] = useState(false);
  useEffect(() => {
    if (aiAllowed) loadCredit().then((c) => !c.error && setCredit(c));
  }, [aiAllowed, turns.length]);
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (turns.length) endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [turns.length, thinking, build?.working, build?.steps?.length]);

  const working = thinking || !!build?.working;
  // The job a test built from a seed is added to
  const jobFor = useRef<string | undefined>(undefined);

  // Tests are built and changed right here: the test chat's engine (lib/testChat.ts) writes it, it's saved to the
  // company's tests, and the reply shows what's in it with a See test button. Messages after that change it, until
  // the company says it's done with it
  const testContext = (kind: TestKind): ChatContext => ({
    kind,
    levels: [],
    wantExisting: false,
    tests,
    business,
    // Outside tech, app simulations come from Corprax's library, so the AI writes every other kind of question
    styles: aiSimulationsFor(business) ? [] : NO_APP_STYLES,
    background: chatSummary(turns),
  });
  // Before anything is written, Corprax plans the test and lists every question in the chat; each message after that
  // changes the plan, until the company presses Build
  const runPlan = async (text: string, kind: TestKind, base: ChatState, current?: TestPlan) => {
    const signal = startAiRun().signal;
    onBuild({ chat: base, kind, planning: true, plan: current, working: true, stage: '' });
    const out = await proposePlan(base, text, testContext(kind), current, (stage) => {
      if (!signal.aborted) onBuild((b) => b && { ...b, stage });
    }).catch(() => ({ state: base, plan: undefined, failure: "Couldn't reach Corprax's AI. Check your connection and try again." }));
    if (signal.aborted) {
      onBuild(current ? { chat: base, kind, planning: true, plan: current, working: false } : null);
      onTurns((prev) => [...prev, { role: 'assistant', text: current ? 'Stopped. The plan is as it was.' : 'Stopped. Nothing was planned.' }]);
      return;
    }
    const reply = out.state.messages[out.state.messages.length - 1];
    if (out.failure) {
      onBuild(current ? { chat: base, kind, planning: true, plan: current, working: false } : null);
      onTurns((prev) => [
        ...prev,
        { role: 'assistant', text: reply?.text || out.failure!, error: true, ...(reply?.needsCredit && { needsCredit: true }), ...(!current && { retryPlan: { brief: text, kind } }) },
      ]);
      return;
    }
    onBuild({ chat: out.state, kind, planning: true, plan: out.plan, working: false });
    onTurns((prev) => [...prev, { role: 'assistant', text: reply?.text ?? '', ...(out.plan && out.plan !== current && { plan: out.plan }) }]);
  };
  // A brief from the chat (training, or a test for a candidate's gaps) planned from the start
  const planFrom = (brief: string, kind: TestKind = 'simulation', said?: string) => {
    if (!aiAllowed) return onSeePlans();
    if (working) return;
    if (said) onTurns((prev) => [...prev, { role: 'user', text: said }]);
    if (kind === 'training') return onCreateTraining(brief);
    runPlan(brief, kind, { messages: [], existing: [] });
  };
  // Build: the AI test builder opens on the plan the company agreed and builds it there
  // The company edits the plan in place (a question's prompt, the software an app is done in): the chat's turn and the
  // plan Build will use change together
  const changePlan = (old: TestPlan, next: TestPlan) => {
    onTurns((prev) => prev.map((t) => (t.plan === old ? { ...t, plan: next } : t)));
    onBuild((b) => (b && b.plan === old ? { ...b, plan: next } : b));
  };
  // Any plan in the chat can be opened in the builder, any time (after a refresh too): the one being planned with its
  // chat, an earlier one on its own
  const buildIt = (plan?: TestPlan) => {
    if (working) return;
    if (build?.planning && build.plan && (!plan || plan === build.plan)) return onBuildPlan(build.plan, build.chat, build.kind, jobFor.current);
    if (plan) onBuildPlan(plan, { messages: [], existing: [] }, build?.kind ?? 'simulation', jobFor.current);
  };
  const stop = () => {
    stopAiRun();
    onBuild((b) => b && { ...b, stage: 'Stopping…' });
  };

  const send = async (text: string) => {
    const t = text.trim();
    if (!t || working) return;
    setInput('');
    // While a test from this chat is open for changes, messages change it
    // While a plan is up, messages change it
    if (build?.planning) {
      onTurns((prev) => [...prev, { role: 'user', text: t }]);
      runPlan(t, build.kind, build.chat, build.plan);
      return;
    }
    // Asking to make something that lives in Work (an agent, an automation, the map, the CRM): shown the way there
    const route = routeFor(t, 'hire');
    if (route) {
      onTurns((prev) => [...prev, { role: 'user', text: t }, { role: 'assistant', text: route.text, go: { tab: route.tab, label: route.label } }]);
      return;
    }
    // (A pasted job description goes through the chat; the job is made at the end, from the test's card)
    // Asking for training (not to build it): Corprax's live, tutor-led catalogue answers straight away, without AI
    const found = asksForTraining(t) && !/\b(create|build|make|write|generate|design)\b/i.test(t) ? searchTraining(t, 4) : [];
    if (found.length) {
      onTurns((prev) => [
        ...prev,
        { role: 'user', text: t },
        {
          role: 'assistant',
          text: `Here's live training taught by a Corprax tutor that fits. Open one to see the sessions, the price per person and to book it for your team${found.some((f) => f.kind === 'Bootcamp') ? '; bootcamps run from Junior to Mid-level to Advanced' : ''}.`,
          training: found.map((f) => f.id),
          options: ['Show me bootcamps', 'Show me short mini modules', 'Create custom training with AI'],
        },
      ]);
      return;
    }
    const next: AdvisorTurn[] = [...turns, { role: 'user', text: t }];
    onTurns(next);
    setThinking(true);
    const hub = await getHub?.().catch(() => undefined);
    const reply = await askAdvisor(next, tests, business, candidates, jobs, hub);
    onTurns((prev) => [...prev, reply]);
    setThinking(false);
    inputRef.current?.focus();
    // Once the chat knows what to make, Corprax plans it straight away and lists every question
    if (aiAllowed && !reply.error && reply.brief && reply.intent === 'training') onCreateTraining(reply.brief);
    else if (aiAllowed && !reply.error && reply.brief && (reply.intent === 'test' || reply.intent === 'both'))
      runPlan(buildBrief(reply), 'simulation', { messages: [], existing: [] });
  };

  // Started from elsewhere: the seed goes in as the company's first message
  useEffect(() => {
    if (!seed || working) return;
    jobFor.current = seed.jobId;
    onSeedUsed();
    onBuild(null);
    send(seed.text);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seed]);


  return (
    // A chat like ChatGPT's or Claude's: exactly the window under the top bar, so the page itself never scrolls; only
    // the conversation does, and the message box stays at the bottom
    <div className="relative isolate h-[calc(100dvh-3.5rem-1px)] lg:h-[100dvh] overflow-hidden">
      {/* Pop-ups go on the page body: the chat is its own layer (isolate), which would leave them under the side menu */}
      {topUpOpen && credit && createPortal(<CreditsDialog credit={credit} onUpdated={setCredit} onClose={() => setTopUpOpen(false)} />, document.body)}
      {viewing && createPortal(renderProfile(viewing, () => setViewing(null)), document.body)}
      {previewTest &&
        createPortal(
          <PreviewDialog
            test={previewTest}
            locked={!!build?.working}
            onChange={(t) => {
              onUpdateTest(t);
              onBuild((b) => (b && b.testId === t.id ? { ...b, chat: { ...b.chat, draft: t } } : b));
            }}
            onOpenPage={() => (setPreviewId(null), onOpenTest(previewTest.id))}
            onClose={() => setPreviewId(null)}
          />,
          document.body
        )}
      {/* Faint colour behind the frosted panels, holding still */}
      <div className="ai-aurora" aria-hidden="true">
        <span />
        <span />
        <span />
        <span />
      </div>
    <div className="h-full grid grid-cols-1 grid-rows-[minmax(0,1fr)]">
      {/* The chat: it scrolls the full width, so its scroll bar sits at the right edge of the screen; the messages stay
          in a column down the middle */}
      <section className="min-w-0 min-h-0 flex flex-col">
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain py-8">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 space-y-6">
          {turns.length === 0 ? (
            <div className="pt-6 sm:pt-12 space-y-6 text-center">
              {notice}
              <div className="space-y-2">
                <BrandWordmark size="lg" className="mx-auto w-fit" />
                <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">What do you want to do?</h1>
                <p className="text-sm text-slate-500 max-w-md mx-auto">Paste your job ad below and Corprax sets up the tests and a link to send. Or pick one to start.</p>
              </div>
              {/* The three starters, side by side */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 max-w-3xl mx-auto text-left">
                {STARTERS.map((s) => (
                  <button
                    key={s.id}
                    onClick={() => ('ask' in s ? send(s.ask) : onGoTo(s.go))}
                    className="group ai-glass p-2.5 rounded-2xl border border-white/80 shadow-xs hover:shadow-md hover:-translate-y-0.5 hover:border-indigo-300 transition-all flex flex-col gap-2.5"
                  >
                    <StarterArt kind={s.art} />
                    <span className="flex items-start gap-2.5 px-1">
                      <span className="w-8 h-8 rounded-lg border border-slate-200 bg-white text-slate-700 group-hover:text-indigo-600 group-hover:border-indigo-200 flex items-center justify-center shrink-0 transition-colors">
                        <s.icon className="w-4 h-4" strokeWidth={1.75} />
                      </span>
                      <span className="space-y-0.5 min-w-0">
                        <span className="block text-sm font-bold text-slate-900 group-hover:text-indigo-700 leading-snug">{s.title}</span>
                        <span className="block text-xs text-slate-500 leading-relaxed">{s.body}</span>
                      </span>
                    </span>
                    <span className="mt-auto px-1 pb-1 text-xs font-semibold text-indigo-600 inline-flex items-center gap-1 opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity">
                      {'ask' in s ? 'Start' : 'Open'}
                      <ArrowRight className="w-3.5 h-3.5" />
                    </span>
                  </button>
                ))}
              </div>
              {/* Or write one by hand */}
              <div className="flex justify-center pt-1">
                <button
                  onClick={onCreateOwn}
                  className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:border-indigo-300 hover:text-indigo-700 rounded-lg flex items-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Create a test manually
                </button>
              </div>
            </div>
          ) : (
            turns.map((turn, i) =>
              turn.role === 'user' ? (
                <div key={i} className="flex justify-end">
                  <p className="max-w-[85%] px-4 py-2.5 bg-indigo-600 text-white text-sm rounded-2xl rounded-br-md whitespace-pre-wrap shadow-md shadow-indigo-200/60">
                    {turn.text}
                  </p>
                </div>
              ) : (
                <AdvisorReply
                  key={i}
                  turn={turn}
                  aiAllowed={aiAllowed}
                  picked={picked}
                  onTogglePick={togglePick}
                  onPickAll={pickAll}
                  onEditCopy={onEditCopy}
                  onBuildWithAI={planFrom}
                  onEditWithAI={onEditWithAI}
                  onSendTest={onAddToJob ?? onSendTest}
                  onCopyLink={onCopyTestLink}
                  isSim={(id) => { const t = tests.find((x) => x.id === id); return !!t && isJobSim(t); }}
                  onSeePlans={onSeePlans}
                  onOpenTest={onOpenTest}
                  onPreview={setPreviewId}
                  onTopUp={() => setTopUpOpen(true)}
                  // Every plan in the chat can be edited (after a refresh too) while Corprax isn't working
                  canBuild={!!turn.plan && !working}
                  onBuild={() => buildIt(turn.plan)}
                  planState={turn.plan && planState?.(turn.plan)}
                  busy={working}
                  onChangePlan={(next) => turn.plan && changePlan(turn.plan, next)}
                  onOpenLibrary={() => onGoTo('business-tests')}
                  onOpenTraining={onOpenTraining}
                  candidates={candidates}
                  onViewPerson={setViewing}
                  jobs={jobs}
                  onInvite={onInvite}
                  sendOptions={sendOptions}
                  onPickTests={onPickTests}
                  onQuickReply={i === turns.length - 1 && !thinking ? send : undefined}
                  fresh={freshTurn(i)}
                />
              )
            )
          )}
          {build?.working && (
            <div className="flex gap-3">
              <AiMark className="w-7 h-7 mt-0.5" busy />
              <div className="ai-glass min-w-0 flex-1 p-4 rounded-2xl rounded-tl-md border border-white/80 shadow-sm space-y-1">
                <p className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                  <Loader2 className="w-4 h-4 text-indigo-600 animate-spin" />
                  {build.plan ? 'Changing the plan…' : 'Planning every question…'}
                </p>
                <p className="text-xs text-slate-500 ai-shimmer">{build.stage || 'Starting…'}</p>
              </div>
            </div>
          )}
          {thinking && (
            <div className="flex items-center gap-2 text-sm text-slate-500">
              <AiMark className="w-7 h-7" busy />
              <span className="ai-shimmer font-medium">Looking through Corprax…</span>
            </div>
          )}
          <div ref={endRef} />
        </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            send(input);
          }}
          className="shrink-0 pb-3 pt-2 w-full max-w-4xl mx-auto px-4 sm:px-6"
        >
          {credit && (credit.billing ? credit.balance !== undefined : true) && (
            <div className="mb-2">{credit.billing ? <CreditMeter credit={credit} onTopUp={() => setTopUpOpen(true)} refresh={turns.length} /> : <NotCharged />}</div>
          )}
          {pickedTests.length > 0 && (
            <div className="mb-3 p-3 bg-white border border-indigo-200 rounded-2xl shadow-md shadow-indigo-100/60 flex flex-col sm:flex-row sm:items-center gap-3">
              <div className="min-w-0 flex-1">
                <div className="text-sm font-semibold text-slate-900">
                  {pickedTests.length} {pickedTests.length === 1 ? 'test' : 'tests'} picked
                  <span className="font-normal text-slate-500"> &middot; ~{pickedTests.reduce((n, t) => n + t.estimatedMinutes, 0)} min in all</span>
                </div>
                <ul className="mt-1.5 flex flex-wrap gap-1.5">
                  {pickedTests.map((t) => (
                    <li key={t.id} className="pl-2 pr-1 py-0.5 bg-indigo-50 text-indigo-800 text-[11px] font-medium rounded-full flex items-center gap-1">
                      <span className="truncate max-w-[14rem]">{t.title}</span>
                      <button type="button" onClick={() => togglePick(t.id)} aria-label={`Remove ${t.title}`} className="p-0.5 rounded-full hover:bg-indigo-100">
                        <X className="w-3 h-3" />
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button type="button" onClick={clearPicks} className="px-2.5 py-1.5 text-xs font-semibold text-slate-500 hover:text-slate-900">
                  Clear
                </button>
                <button
                  type="button"
                  onClick={() => onContinue(pickedTests)}
                  className="px-3.5 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg flex items-center gap-1.5"
                >
                  Review your test plan
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
          {build?.planning && build.plan && !build.working && (
            <div className="mb-2 flex items-center justify-between gap-3 px-3 py-2 bg-white/90 border border-indigo-200 rounded-xl text-xs">
              <span className="min-w-0 truncate text-slate-700">
                Planning <b className="text-slate-900">{build.plan.title || 'your test'}</b>: ask for any change, then build it in the AI test builder.
              </span>
              <span className="shrink-0 flex items-center gap-3">
                <button type="button" onClick={() => buildIt()} className="font-semibold text-indigo-700 hover:text-indigo-900">
                  Build
                </button>
                <button type="button" onClick={() => onBuild(null)} className="font-semibold text-slate-500 hover:text-slate-900">
                  Cancel
                </button>
              </span>
            </div>
          )}
          {/* The latest question's answers, right above the message box */}
          {!thinking && !!turns[turns.length - 1]?.options?.length && turns[turns.length - 1].role !== 'user' && (
            <div className="mb-2 flex flex-wrap gap-2">
              {turns[turns.length - 1].options!.map((o) => (
                <button
                  key={o}
                  type="button"
                  onClick={() => send(o)}
                  className="px-3 py-1.5 text-xs font-semibold text-indigo-700 bg-white border border-indigo-200 hover:border-indigo-400 hover:bg-indigo-50 rounded-full"
                >
                  {o}
                </button>
              ))}
            </div>
          )}
          <div className="ai-ring" data-busy={working}>
          <div className="ai-glass-solid flex items-end gap-2 p-2 rounded-[calc(1.25rem-1.5px)]">
            <textarea
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  send(input);
                }
              }}
              rows={1}
              placeholder={build?.planning ? 'Ask for a change, e.g. "swap question 4 for a SQL task"' : turns.length ? 'Answer, or ask a follow-up, e.g. make it more senior' : 'Describe the role, or paste the job description'}
              aria-label="Message Corprax"
              className="flex-1 resize-none max-h-40 px-2 py-1.5 text-sm bg-transparent focus:outline-none"
            />
            {build?.working ? (
              <button type="button" onClick={stop} aria-label="Stop" title="Stop Corprax making any more" className="w-9 h-9 shrink-0 rounded-xl bg-slate-800 hover:bg-slate-900 text-white flex items-center justify-center">
                <Square className="w-3.5 h-3.5 fill-current" />
              </button>
            ) : (
              <button
                type="submit"
                disabled={!input.trim() || thinking}
                aria-label="Send"
                className="w-9 h-9 shrink-0 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white flex items-center justify-center disabled:opacity-40"
              >
                <ArrowUp className="w-4 h-4" />
              </button>
            )}
          </div>
          </div>
          <div className="mt-2 flex items-center justify-center gap-4 text-[11px]">
            {turns.length > 0 && (
              <button type="button" onClick={() => (onNewChat ? onNewChat() : onTurns([]), clearPicks(), onBuild(null))} className="font-semibold text-slate-500 hover:text-slate-900">
                New chat
              </button>
            )}
            {onOpenChat && (
              <button type="button" onClick={() => setSearchOpen(true)} className="font-semibold text-slate-500 hover:text-slate-900 inline-flex items-center gap-1">
                <Search className="w-3 h-3" />
                Search chats
              </button>
            )}
            {turns.length > 0 && (
              <>
                <button type="button" onClick={onCreateOwn} className="font-semibold text-slate-500 hover:text-slate-900 inline-flex items-center gap-1">
                  <Plus className="w-3 h-3" />
                  Create a test manually
                </button>
              </>
            )}
          </div>
        </form>
      </section>
      {searchOpen && onOpenChat && (
        <ChatSearch
          chats={chatHistory}
          onOpen={(chat) => (setSearchOpen(false), clearPicks(), onOpenChat(chat))}
          onDelete={(id) => onDeleteChat?.(id)}
          onClose={() => setSearchOpen(false)}
        />
      )}

    </div>
    </div>
  );
};

const AdvisorReply: React.FC<{
  turn: AdvisorTurn;
  aiAllowed: boolean;
  picked: string[];
  onTogglePick: (testId: string) => void;
  onPickAll: (testIds: string[]) => void;
  onEditCopy: (test: AssessmentTest) => void;
  onBuildWithAI: (brief: string, kind?: TestKind, said?: string) => void;
  onSeePlans: () => void;
  onOpenTest: (testId: string) => void;
  onPreview: (testId: string) => void;
  onTopUp: () => void;
  // This reply's plan is the one up for Build
  canBuild: boolean;
  planState?: 'open' | 'draft';
  busy?: boolean;
  onBuild: () => void;
  onChangePlan: (plan: TestPlan) => void;
  onOpenLibrary: () => void;
  candidates: User[];
  onViewPerson: (personId: string) => void;
  jobs: JobPosting[];
  onInvite: (target: string, candidateIds: string[]) => void;
  sendOptions: SendOption[];
  onPickTests?: (candidateIds: string[]) => void;
  // Set on the latest reply only: a quick answer sends it as the company's next message
  onQuickReply?: (text: string) => void;
  // Just arrived: written out as if typed live
  fresh?: boolean;
  onEditWithAI: (testId: string) => void;
  onSendTest: (testId: string) => void;
  onCopyLink?: (testId: string) => void;
  // Job simulations only go out through a job: no link on their own (user, 2026-12-12)
  isSim?: (testId: string) => boolean;
  onOpenTraining?: (id: string) => void;
}> = ({ turn, onOpenTraining, onEditWithAI, onSendTest, onCopyLink, isSim, aiAllowed, picked, onTogglePick, onPickAll, onEditCopy, onBuildWithAI, onSeePlans, onOpenTest, onPreview, onTopUp, canBuild, planState, busy, onBuild, onChangePlan, onOpenLibrary, candidates, onViewPerson, jobs, onInvite, sendOptions, onPickTests, onQuickReply, fresh }) => (
  <div className="flex gap-3">
    <ChatMark className="w-7 h-7 mt-0.5" writingMs={fresh ? typingMs(turn.text) : 0} />
    <div className="ai-glass min-w-0 flex-1 space-y-4 p-4 sm:p-5 rounded-2xl rounded-tl-md border border-white/80 shadow-sm">
      <TypeOut text={turn.text} animate={fresh} className="text-sm leading-relaxed whitespace-pre-wrap text-slate-800" />

      {/* Where this is done, in the other product */}
      {turn.go && (
        <button onClick={() => openTab(turn.go!.tab)} className="btn-shine h-9 px-4 rounded-lg text-white text-xs font-semibold inline-flex items-center gap-1.5" data-ref="cross-route">
          {turn.go.label}
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      )}

      {/* A question it asked: on the latest reply its answers sit right above the message box; earlier ones stay here */}
      {!!turn.options?.length && onQuickReply && <p className="text-xs font-medium text-indigo-700">Pick an answer below, or type your own.</p>}
      {!!turn.options?.length && !onQuickReply && (
        <div className="flex flex-wrap gap-2">
          {turn.options.map((o) => (
            <button
              key={o}
              disabled
              className="px-3 py-1.5 text-xs font-semibold text-indigo-700 bg-white border border-indigo-200 rounded-full opacity-50 cursor-default"
            >
              {o}
            </button>
          ))}
        </div>
      )}

      {/* Planning or building failed: try again, or top up when the credit ran out */}
      {(turn.needsCredit || turn.retryPlan) && (
        <div className="flex flex-wrap gap-2">
          {turn.needsCredit && (
            <button onClick={onTopUp} className="px-3.5 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg">
              Top up credit
            </button>
          )}
          {turn.retryPlan && (
            <button
              onClick={() => onBuildWithAI(turn.retryPlan!.brief, turn.retryPlan!.kind)}
              className="px-3.5 py-2 text-xs font-semibold text-indigo-700 bg-white border border-indigo-200 hover:border-indigo-400 rounded-lg"
            >
              Try again
            </button>
          )}
        </div>
      )}

      {turn.plan && <PlanCard plan={turn.plan} canBuild={canBuild} state={planState} busy={busy} onBuild={onBuild} onChange={onChangePlan} />}

      {/* Training they want built: one card to create it */}
      {turn.brief && turn.intent === 'training' && (
        <div className="p-4 bg-white border border-slate-200 rounded-xl flex flex-col sm:flex-row sm:items-center gap-3">
          <div className="min-w-0 flex-1">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Your guided training</div>
            <p className="mt-1 text-sm text-slate-700 leading-relaxed">{turn.brief}</p>
          </div>
          {!aiAllowed ? (
            <button
              onClick={onSeePlans}
              className="create-border shrink-0 self-start sm:self-center px-4 py-2 text-sm font-semibold text-indigo-700 hover:text-indigo-900 rounded-lg inline-flex items-center gap-1.5"
            >
              <Lock className="w-3.5 h-3.5" />
              Create training
            </button>
          ) : (
            <button
              onClick={() => onBuildWithAI(turn.brief!, 'training')}
              className="shrink-0 self-start sm:self-center px-4 py-2 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg"
            >
              Open the training builder
            </button>
          )}
        </div>
      )}
      {/* A test made (or changed) here: its title, what it covers, its questions in sections, and See test */}
      {turn.created && (
        <div className="p-4 bg-white border border-slate-200 rounded-xl space-y-3">
          <div className="flex items-start gap-3">
            <span className={`w-9 h-9 shrink-0 rounded-full flex items-center justify-center ${turn.created.draft ? 'bg-amber-100 text-amber-700' : 'bg-emerald-100 text-emerald-700'}`}>
              {turn.created.draft ? <Pencil className="w-4 h-4" /> : <Check className="w-4 h-4" />}
            </span>
            <div className="min-w-0 flex-1">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                {kindLabel(turn.created.kind)} · {turn.created.draft ? 'Draft' : turn.created.updated ? 'Changed and saved' : 'Saved to your tests'}
              </div>
              <p className="mt-0.5 text-sm font-semibold text-slate-900">{turn.created.title}</p>
              {turn.created.description && <p className="mt-1 text-sm text-slate-600 leading-relaxed">{turn.created.description}</p>}
              <p className="mt-1 text-xs text-slate-500">
                {turn.created.kind === 'standalone'
                  ? 'One interactive simulation'
                  : `${turn.created.questions} ${turn.created.questions === 1 ? 'question' : 'questions'}${turn.created.apps ? `, ${turn.created.apps} ${turn.created.apps === 1 ? 'app simulation' : 'app simulations'}` : ''}`}
              </p>
            </div>
          </div>
          {!!turn.created.outline?.length && (
            <ul className="space-y-1.5 border-t border-slate-100 pt-3">
              {turn.created.outline.map((o) => (
                <li key={`${o.from}-${o.to}`} className="flex gap-2 text-sm">
                  <Check className="w-4 h-4 mt-0.5 text-emerald-600 shrink-0" />
                  <span className="min-w-0">
                    <span className="font-semibold text-slate-900">
                      {o.from === o.to ? `Question ${o.from}` : `Questions ${o.from} to ${o.to}`}: {o.label}
                    </span>
                    {o.detail && <span className="text-slate-500"> · {o.detail}</span>}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <div className="flex flex-wrap items-center gap-2">
            {/* The next step once it's made: add it to a job, or send it on its own by link (training goes to the team from the Training page) */}
            {turn.created.testId && !turn.created.draft && turn.created.kind !== 'training' && (
              <>
                <button onClick={() => onSendTest(turn.created!.testId!)} className="px-3.5 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg inline-flex items-center gap-1.5">
                  <Briefcase className="w-3.5 h-3.5" />
                  Add to a job
                </button>
                {onCopyLink && !isSim?.(turn.created.testId) && (
                  <button onClick={() => onCopyLink(turn.created!.testId!)} title="Send the test on its own, without a job: results come back to you" className="px-3 py-2 text-xs font-semibold text-indigo-700 bg-white border border-indigo-200 hover:border-indigo-400 rounded-lg inline-flex items-center gap-1.5">
                    <Send className="w-3.5 h-3.5" />
                    Copy link to send
                  </button>
                )}
              </>
            )}
            {turn.created.testId && (
              <button onClick={() => onPreview(turn.created!.testId!)} className="px-3 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:border-indigo-400 rounded-lg inline-flex items-center gap-1.5">
                <Eye className="w-3.5 h-3.5" />
                Preview
              </button>
            )}
            <button onClick={onOpenLibrary} className="px-3 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:border-indigo-400 rounded-lg inline-flex items-center gap-1">
              Your test library <ArrowRight className="w-3 h-3" />
            </button>
            {turn.created.testId && (
              <button
                onClick={() => onEditWithAI(turn.created!.testId!)}
                className="px-3 py-2 text-xs font-semibold text-indigo-700 bg-white border border-indigo-200 hover:border-indigo-400 rounded-lg inline-flex items-center gap-1.5"
              >
                <Wand2 className="w-3.5 h-3.5" />
                Edit in AI test builder
              </button>
            )}
          </div>
        </div>
      )}

      {!!turn.training?.length && (
        <ul className="grid sm:grid-cols-2 gap-2">
          {turn.training.map((id) => TRAINING.find((x) => x.id === id)).filter(Boolean).map((item) => (
            <li key={item!.id}>
              <button
                onClick={() => onOpenTraining?.(item!.id)}
                className="w-full h-full text-left p-3 bg-white/80 border border-slate-200 rounded-xl hover:border-indigo-300 hover:shadow-sm transition flex flex-col gap-1"
              >
                <span className="flex items-center gap-2 text-[11px] font-semibold">
                  <span className={item!.kind === 'Bootcamp' ? 'text-indigo-700' : 'text-teal-700'}>{item!.kind}</span>
                  <span className="text-slate-500">{item!.level}</span>
                </span>
                <span className="text-sm font-semibold text-slate-900 leading-snug">{item!.title}</span>
                <span className="text-xs text-slate-500">{item!.duration} · live tutor</span>
                <span className="mt-auto pt-1 flex items-center justify-between text-xs">
                  <TrainingPrice price={item!.price} />
                  <span className="font-semibold text-indigo-700">View and book →</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {!!turn.people?.length && (
        <PeopleList
          people={turn.people}
          forTitle={turn.forTitle}
          forJob={turn.forJob ?? (turn.forTest ? jobs.find((j) => j.testIds.includes(turn.forTest!))?.id : undefined)}
          candidates={candidates}
          onView={onViewPerson}
          jobs={jobs}
          onInvite={onInvite}
          sendOptions={sendOptions}
          onPickTests={onPickTests}
          onBuildTest={(brief) => (aiAllowed ? onBuildWithAI(brief, 'simulation', 'Plan a test for their gaps.') : onSeePlans())}
          aiAllowed={aiAllowed}
        />
      )}

      {!!turn.roadmap?.length && (
        <div className="space-y-2">
          <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Roadmap</h3>
          <ol className="space-y-2">
            {turn.roadmap.map((r, i) => (
              <li key={i} className="flex gap-3 text-sm">
                <span className="w-5 h-5 shrink-0 rounded-full bg-indigo-50 text-indigo-700 text-[11px] font-bold flex items-center justify-center mt-0.5">{i + 1}</span>
                <span>
                  <span className="font-semibold text-slate-900">{r.step}.</span> <span className="text-slate-600">{r.detail}</span>
                </span>
              </li>
            ))}
          </ol>
        </div>
      )}

      {!!turn.existing?.length && (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Tests to take alongside</h3>
            {turn.existing.length > 1 && (
              <button onClick={() => onPickAll(turn.existing!.map((e) => e.test.id))} className="text-xs font-semibold text-indigo-700 hover:text-indigo-900">
                {turn.existing.every((e) => picked.includes(e.test.id)) ? 'Unpick all' : 'Pick all'}
              </button>
            )}
          </div>
          <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {turn.existing.map(({ test, reason }) => {
              const on = picked.includes(test.id);
              return (
              <li
                key={test.id}
                className={`p-4 bg-white border rounded-xl flex flex-col gap-2 transition-colors ${on ? 'border-indigo-500 ring-2 ring-indigo-100' : 'border-slate-200'}`}
              >
                <div>
                  <div className="text-sm font-semibold text-slate-900">{test.title}</div>
                  <div className="text-[11px] text-slate-500">
                    {test.type === 'custom' ? `${test.companyName ?? 'Your'} test` : test.category} &middot; {levelName(test.difficulty)} &middot; ~{test.estimatedMinutes} min &middot; {test.totalQuestions}{' '}
                    {test.totalQuestions === 1 ? 'task' : 'tasks'}
                  </div>
                </div>
                <p className="text-xs text-slate-600 flex-1">{reason}</p>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    onClick={() => onTogglePick(test.id)}
                    aria-pressed={on}
                    aria-label={`Pick ${test.title}`}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-lg flex items-center gap-1 ${
                      on ? 'text-indigo-700 bg-indigo-50 border border-indigo-300' : 'text-white bg-indigo-600 hover:bg-indigo-700 border border-indigo-600'
                    }`}
                  >
                    {on ? <Check className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
                    {on ? 'Picked' : 'Pick'}
                  </button>
                  <button
                    onClick={() => onEditCopy(test)}
                    title="Opens a copy in the builder; saving it makes a new test of your own, and the library's stays as it is"
                    className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:border-indigo-300 rounded-lg flex items-center gap-1"
                  >
                    <Pencil className="w-3 h-3" />
                    Use as a template
                  </button>
                  <button onClick={() => onOpenTest(test.id)} className="px-2 py-1.5 text-xs font-semibold text-slate-500 hover:text-indigo-700 flex items-center gap-1">
                    <Eye className="w-3 h-3" />
                    View
                  </button>
                </div>
              </li>
              );
            })}
          </ul>
        </div>
      )}

      {/* Last, the job simulation Corprax suggests and what it will contain; Corprax then plans every question in it */}
      {turn.brief && (turn.intent === 'test' || turn.intent === 'both') && (
        <div className="p-4 bg-white border border-indigo-200 rounded-xl space-y-3 shadow-sm shadow-indigo-100/60">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-indigo-700">Your job simulation</div>
            <p className="mt-1 text-sm text-slate-700 leading-relaxed">{turn.brief}</p>
          </div>
          {!!turn.custom?.length && (
            <ul className="space-y-1.5">
              {turn.custom.map((idea, i) => (
                <li key={i} className="flex gap-2 text-xs text-slate-600">
                  <Check className="w-3.5 h-3.5 mt-px shrink-0 text-indigo-600" />
                  <span>
                    <span className="font-semibold text-slate-900">{idea.title}</span>
                    <span className="ml-1.5 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700">{CUSTOM_KIND_LABELS[idea.kind]}</span>
                    <span className="block mt-0.5">{idea.why}</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
          {/* With AI tests on the plan, Corprax plans every question next, under this reply */}
          {!aiAllowed && (
            <button onClick={onSeePlans} className="px-4 py-2.5 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg inline-flex items-center gap-1.5">
              <Lock className="w-4 h-4" />
              Build it
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
        </div>
      )}
    </div>
  </div>
);

// The plan Corprax will build from, before anything is written: what the hire needs, then a checklist of every question,
// case and task in the order the candidate meets them, each just its number and title. Opening one shows its type,
// time, the software it's done in (picked by Corprax: an app from its library when one fits, or built new) and the prompt
// it's written from, which the company can change while the plan can still be built. Messages change it too
const PlanCard: React.FC<{ plan: TestPlan; canBuild: boolean; state?: 'open' | 'draft'; busy?: boolean; onBuild: () => void; onChange: (plan: TestPlan) => void }> = ({ plan, canBuild, state, busy, onBuild, onChange }) => {
  const label = (type: string) => QUESTION_STYLES.find((s) => s.type === type)?.label ?? type;
  const minutes = plan.items.reduce((n, item) => n + (Number(item.minutes) || 0), 0);
  const skills = (plan.blueprint ?? []).map((line) => line.split('|')[0].trim()).filter(Boolean);
  // Cases are read, not answered, so only questions and tasks are numbered
  let n = 0;
  const rows = plan.items.map((item) => ({ item, number: item.type === 'case' ? 0 : ++n }));
  // A job simulation is one day on the desktop in five timed parts, plus 3 minutes to read and switch apps
  const day = plan.items.length > 0 && plan.items.every((item) => item.type === 'part');
  const [open, setOpen] = useState<string[]>([]);
  // The part (or question) being edited with the pencil
  const [editing, setEditing] = useState<string | null>(null);
  const [apps, setApps] = useState<ReusableApp[]>([]);
  useEffect(() => {
    let live = true;
    reusableApps()
      .then((list) => live && setApps(list))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);
  const edit = (ref: string, change: Partial<TestPlan['items'][number]>) => onChange({ ...plan, items: plan.items.map((item) => (item.ref === ref ? { ...item, ...change } : item)) });
  // Done in software: app tasks, and parts of the day in the job's own software
  const usesSoftware = (item: TestPlan['items'][number]) => item.type === 'app' || !!item.software?.trim() || !!item.appId?.trim();
  return (
    <div className="p-4 bg-white border border-indigo-200 rounded-xl space-y-3 shadow-sm shadow-indigo-100/60">
      <div>
        <div className="text-[11px] font-semibold uppercase tracking-wider text-indigo-700">The plan</div>
        <p className="mt-0.5 text-sm font-semibold text-slate-900">{plan.title}</p>
        {plan.description && <p className="mt-1 text-sm text-slate-600 leading-relaxed">{plan.description}</p>}
        <p className="mt-1 text-xs text-slate-500">
          {plan.difficulty && `${plan.difficulty} · `}
          {day ? `A day on the desktop in ${n} timed parts · ${minutes + 3} min` : `${n} ${n === 1 ? 'question' : 'questions'}`}
          {!day && minutes > 0 && ` · about ${minutes} min`}
        </p>
        {skills.length > 0 && (
          <ul className="mt-2 flex flex-wrap gap-1.5" aria-label="What it tests">
            {skills.map((skill) => (
              <li key={skill} className="px-2 py-0.5 text-[11px] font-medium text-indigo-800 bg-indigo-50 rounded-full">
                {skill}
              </li>
            ))}
          </ul>
        )}
      </div>
      {canBuild && (
        <p className="flex items-center gap-1.5 border-t border-slate-100 pt-2 text-xs text-slate-500">
          <Pencil className="w-3.5 h-3.5 text-indigo-500" aria-hidden />
          {day ? 'You can edit any part: press the pencil beside it, or ask below.' : 'You can edit any question: press the pencil beside it, or ask below.'}
        </p>
      )}
      <ol className={`${canBuild ? '' : 'border-t border-slate-100 pt-2 '}divide-y divide-slate-100`}>
        {rows.map(({ item, number }) => {
          const isOpen = open.includes(item.ref);
          const isEditing = editing === item.ref;
          const name = day ? `Part ${number}` : number ? `Question ${number}` : 'Case study';
          const brief = String(item.brief ?? '').trim();
          // The first line of the prompt, shown under the title
          const firstLine = (brief.split('\n')[0] ?? '').replace(/([.!?])\s[\s\S]*$/, '$1');
          const toggle = () => setOpen((o) => (isOpen ? o.filter((r) => r !== item.ref) : [...o, item.ref]));
          return (
            <li key={item.ref} className={`py-2 text-sm ${item.taskRef ? 'ml-5 pl-3 border-l-2 border-slate-100' : ''}`}>
              <p className="min-w-0 font-semibold text-slate-900">
                {name}: {item.title}
              </p>
              <div className="mt-0.5 flex items-center gap-1.5">
                <button type="button" aria-expanded={isOpen} onClick={toggle} className="min-w-0 flex-1 flex items-center gap-1 text-left text-xs text-slate-500 hover:text-slate-800">
                  <span className={`min-w-0 font-normal ${isOpen ? '' : 'truncate'}`}>{isOpen ? 'Hide details' : firstLine || 'No details yet'}</span>
                  <ChevronDown className={`w-3.5 h-3.5 shrink-0 text-slate-400 transition-transform ${isOpen ? 'rotate-180' : ''}`} aria-hidden />
                </button>
                {canBuild && (
                  <button
                    type="button"
                    title={`Edit ${name.toLowerCase()}`}
                    aria-label={`Edit ${name.toLowerCase()}`}
                    aria-pressed={isEditing}
                    onClick={() => {
                      setEditing(isEditing ? null : item.ref);
                      if (!isOpen) toggle();
                    }}
                    className={`w-6 h-6 shrink-0 grid place-items-center rounded-md ${isEditing ? 'bg-indigo-50 text-indigo-700' : 'text-slate-400 hover:text-indigo-700 hover:bg-indigo-50'}`}
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              {isOpen && (
                <div className="pt-2 space-y-1.5">
                  <p className="text-[11px] text-slate-500">
                    {!day && label(item.type)}
                    {Number(item.minutes) > 0 && `${!day ? ' · ' : ''}${item.minutes} min`}
                  </p>
                  {usesSoftware(item) && <SoftwarePick item={item} apps={apps} editable={canBuild} onChange={(c) => edit(item.ref, c)} />}
                  {canBuild && isEditing ? (
                    <>
                      <input
                        aria-label={`Title of ${name.toLowerCase()}`}
                        defaultValue={item.title}
                        onBlur={(e) => e.target.value.trim() && e.target.value.trim() !== item.title && edit(item.ref, { title: e.target.value.trim() })}
                        className="w-full h-8 px-2.5 text-xs font-semibold text-slate-800 bg-slate-50 border border-slate-200 hover:border-slate-300 focus:bg-white focus:border-indigo-400 focus:outline-none rounded-lg"
                      />
                      <PromptBox value={item.brief ?? ''} label={`Prompt for ${name.toLowerCase()}`} onSave={(b) => edit(item.ref, { brief: b })} />
                      <button type="button" onClick={() => setEditing(null)} className="text-[11px] font-semibold text-indigo-700 hover:text-indigo-900">
                        Done
                      </button>
                    </>
                  ) : (
                    brief && <p className="text-xs text-slate-600 leading-relaxed whitespace-pre-wrap">{brief}</p>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ol>
      {day && <AiLayerSwitch on={plan.aiLayer !== false} editable={canBuild} onChange={(aiLayer) => onChange({ ...plan, aiLayer })} />}
      {/* Always there, so the builder can be opened again (after a refresh too): open, its draft, or a build */}
      <div className="flex flex-wrap items-center gap-3 border-t border-slate-100 pt-3">
        <button onClick={onBuild} disabled={busy} className="px-4 py-2.5 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 rounded-lg inline-flex items-center gap-1.5">
          <Wand2 className="w-4 h-4" />
          {state === 'open' ? 'Open AI test builder' : state === 'draft' ? 'Open draft in AI test builder' : 'Build in AI test builder'}
          <ArrowRight className="w-4 h-4" />
        </button>
        {state === 'draft' && <span className="text-xs text-slate-500">Saved automatically, so nothing is lost.</span>}
      </div>
    </div>
  );
};

// The company's switch for a job simulation's AI-at-work layer: AI agents on the desktop that the candidate briefs,
// checks and overrules, with mistakes planted in their work (src/lib/capabilities.ts). On by default
const AiLayerSwitch: React.FC<{ on: boolean; editable: boolean; onChange: (on: boolean) => void }> = ({ on, editable, onChange }) => (
  <div className="flex items-start gap-3 rounded-lg border border-violet-200 bg-violet-50/40 px-3 py-2.5">
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label="Test working with AI"
      disabled={!editable}
      onClick={() => onChange(!on)}
      className={`mt-0.5 relative w-9 h-5 shrink-0 rounded-full transition-colors disabled:opacity-60 ${on ? 'bg-violet-600' : 'bg-slate-300'}`}
    >
      <span className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform ${on ? 'translate-x-4' : ''}`} />
    </button>
    <div className="min-w-0">
      <p className="text-xs font-semibold text-slate-900">Test working with AI {on ? 'on' : 'off'}</p>
      <p className="text-[11px] text-slate-600 leading-relaxed">
        {on
          ? 'AI agents work alongside the candidate. They brief an agent, catch the mistakes planted in its work and overrule a wrong recommendation. Results show a score for each AI skill.'
          : 'The day tests the job on its own, with no AI agents. Turn it on to also see how they brief, check and overrule AI.'}
      </p>
    </div>
  </div>
);

// A plan item's prompt, edited in place and saved when the box loses focus
const PromptBox: React.FC<{ value: string; label: string; onSave: (v: string) => void }> = ({ value, label, onSave }) => {
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (el) {
      el.style.height = 'auto';
      el.style.height = `${el.scrollHeight}px`;
    }
  }, [text]);
  return (
    <textarea
      ref={ref}
      aria-label={label}
      value={text}
      rows={2}
      onChange={(e) => setText(e.target.value)}
      onBlur={() => text.trim() !== value.trim() && text.trim() && onSave(text.trim())}
      className="w-full resize-none overflow-hidden px-2.5 py-1.5 text-xs text-slate-700 leading-relaxed bg-slate-50 border border-slate-200 hover:border-slate-300 focus:bg-white focus:border-indigo-400 focus:outline-none rounded-lg"
    />
  );
};

// The software a task is done in, as Corprax picked it: an app from its library (ready, quicker and cheaper) or an exact
// copy built for this test. The company can switch to another app of the same kind, or to building the exact copy
const norm = (s = '') => s.trim().toLowerCase().replace(/^(a|an|the)\s+/, '');
const SoftwarePick: React.FC<{ item: TestPlan['items'][number]; apps: ReusableApp[]; editable: boolean; onChange: (c: { appId: string }) => void }> = ({ item, apps, editable, onChange }) => {
  const picked = apps.find((a) => a.id === item.appId);
  const kind = norm(item.softwareKind) || norm(picked?.product);
  // Apps of the same kind (one kind's name inside the other's, e.g. "help desk" and "IT help desk"), the pick always
  const sameKind = apps.filter((a) => a.id === picked?.id || (kind && (norm(a.product).includes(kind) || kind.includes(norm(a.product)))));
  const named = item.software?.trim();
  const generic = !named || /^(a|an)\s/i.test(named) || norm(named) === kind;
  const build = generic ? `Build a new ${kind || 'one'}` : `Build an exact copy of ${named}`;
  const title = kind ? kind[0].toUpperCase() + kind.slice(1) : 'Software';
  if (!editable)
    return (
      <p className="text-[11px] text-slate-600 flex items-center gap-1.5">
        <Monitor className="w-3.5 h-3.5 text-slate-400" aria-hidden />
        {title}: {picked ? `${picked.name} (ready)` : generic ? 'built for this test' : `${named} (built for this test)`}
      </p>
    );
  return (
    <label className="flex flex-wrap items-center gap-2 text-[11px] text-slate-600">
      <Monitor className="w-3.5 h-3.5 text-slate-400" aria-hidden />
      {title}:
      <select
        value={picked ? picked.id : ''}
        onChange={(e) => onChange({ appId: e.target.value })}
        className="h-7 max-w-full px-2 rounded-lg border border-slate-200 bg-white text-[11px] font-semibold text-slate-800"
      >
        {sameKind.map((a) => (
          <option key={a.id} value={a.id}>
            {a.name}: ready now · quicker and cheaper
          </option>
        ))}
        <option value="">{build}: about 5 minutes · uses more credit</option>
      </select>
    </label>
  );
};

// A test built here, in a pop-up over the chat: every question as the candidate meets it, with answers to try out and
// each question editable in place
const PreviewDialog: React.FC<{ test: AssessmentTest; locked: boolean; onChange: (test: AssessmentTest) => void; onOpenPage: () => void; onClose: () => void }> = ({
  test,
  locked,
  onChange,
  onOpenPage,
  onClose,
}) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-[60] bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-2 sm:p-6" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Preview of ${test.title}`}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-6xl h-[94dvh] sm:h-[90dvh] bg-white rounded-2xl shadow-2xl overflow-hidden flex flex-col"
      >
        <div className="shrink-0 px-4 py-3 border-b border-slate-200 flex items-center gap-3">
          <Eye className="w-4 h-4 text-indigo-600 shrink-0" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-slate-900 truncate">{test.title}</p>
            <p className="text-[11px] text-slate-500">Preview: answers you try here aren't kept</p>
          </div>
          <button onClick={onOpenPage} className="hidden sm:inline-flex px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:border-indigo-400 rounded-lg items-center gap-1.5">
            <ExternalLink className="w-3.5 h-3.5" />
            Test page
          </button>
          <button onClick={onClose} aria-label="Close preview" className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="flex-1 min-h-0">
          <DraftPreview test={test} onChange={onChange} locked={locked} flash={false} />
        </div>
      </div>
    </div>
  );
};


// What the job simulation creator is given: the brief and the simulations it should include
const buildBrief = (t: AdvisorTurn) =>
  [t.brief, ...(t.custom?.length ? ['Include:', ...t.custom.map((c) => `- ${c.title}: ${c.brief}`)] : [])].join('\n');

// Candidates the chat suggests, as a table that expands per row: who they are with their strongest scores, why they suit the role
// and what they have no score on yet. A row expands to show the details, with View profile (a pop-up), sending a job's tests, or starting an
// AI test for the gaps
const PeopleList: React.FC<{
  people: SuggestedPerson[];
  // The company's job or job simulation they were found for
  forTitle?: string;
  forJob?: string;
  candidates: User[];
  onView: (id: string) => void;
  jobs: JobPosting[];
  onInvite: (target: string, candidateIds: string[]) => void;
  sendOptions: SendOption[];
  onPickTests?: (candidateIds: string[]) => void;
  onBuildTest: (brief: string) => void;
  aiAllowed: boolean;
}> = ({ people, forTitle, forJob, candidates, onView, jobs, onInvite, sendOptions, onPickTests, onBuildTest, aiAllowed }) => {
  const found = people.flatMap((p) => {
    const c = candidates.find((x) => x.id === p.candidateId);
    return c ? [{ c, p }] : [];
  });
  // Ticked people, for sending one job, simulation or test to all of them at once
  const [selected, setSelected] = useState<string[]>([]);
  const [bulkSent, setBulkSent] = useState<string[]>([]);
  if (!found.length) return null;
  const allIds = found.map(({ c }) => c.id);
  const allTicked = selected.length === allIds.length;
  const firstOption = forJob ? `job:${forJob}` : undefined;
  return (
    <div className="space-y-2">
      <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Candidates{forTitle ? ` for ${forTitle}` : ''}</h3>
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className={`grid ${PEOPLE_COLS} gap-3 px-4 py-2 bg-slate-50/80 border-b border-slate-200 text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400`}>
          <span className="flex items-center gap-1.5">
            <input
              type="checkbox"
              checked={allTicked}
              ref={(el) => {
                if (el) el.indeterminate = selected.length > 0 && !allTicked;
              }}
              onChange={() => setSelected(allTicked ? [] : allIds)}
              aria-label="Select everyone in the list"
              className="w-3.5 h-3.5 accent-indigo-600 cursor-pointer"
            />
            #
          </span>
          <span>Candidate</span>
          <span className="hidden sm:block">Top scores</span>
          <span className="hidden sm:block">No score yet</span>
          <span />
        </div>
        <ol className="divide-y divide-slate-100">
          {found.map(({ c, p }, i) => (
            <PersonRow
              key={c.id}
              rank={i + 1}
              c={c}
              p={p}
              firstOption={firstOption}
              checked={selected.includes(c.id)}
              onCheck={() => setSelected((prev) => (prev.includes(c.id) ? prev.filter((x) => x !== c.id) : [...prev, c.id]))}
              onView={() => onView(c.id)}
              jobs={jobs}
              onInvite={onInvite}
              sendOptions={sendOptions}
              onPickTests={onPickTests}
              onBuildTest={onBuildTest}
              aiAllowed={aiAllowed}
            />
          ))}
        </ol>
        {/* Everyone ticked gets the same job, simulation or test */}
        {selected.length > 0 && (
          <div className="px-4 py-3 border-t border-slate-200 bg-indigo-50/60 flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-slate-800">{selected.length} selected</span>
            {onPickTests && <PickTestsButton onClick={() => onPickTests(selected)} />}
            {sendOptions.length > 0 && <span className="text-[11px] text-slate-500">or a job:</span>}
            <SendPicker
              options={sendOptions}
              initial={firstOption}
              buttonLabel={`Send to ${selected.length}`}
              sent={(v) => bulkSent.includes(`${v}|${selected.join(',')}`)}
              onSend={(v) => {
                onInvite(v, selected);
                setBulkSent((prev) => [...prev, `${v}|${selected.join(',')}`]);
              }}
            />
            <button onClick={() => setSelected([])} className="text-xs text-slate-500 hover:text-slate-800">
              Clear
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

// Written out in full so Tailwind sees them: rank, candidate, top scores, no score yet, expand
const PEOPLE_COLS = 'grid-cols-[2.25rem_minmax(0,1fr)_1.5rem] sm:grid-cols-[2.25rem_minmax(0,1.4fr)_minmax(0,1.2fr)_5.5rem_1.5rem]';

const PersonRow: React.FC<{
  rank: number;
  c: User;
  p: SuggestedPerson;
  firstOption?: string;
  checked: boolean;
  onCheck: () => void;
  onView: () => void;
  jobs: JobPosting[];
  onInvite: (target: string, candidateIds: string[]) => void;
  sendOptions: SendOption[];
  onPickTests?: (candidateIds: string[]) => void;
  onBuildTest: (brief: string) => void;
  aiAllowed: boolean;
}> = ({ rank, c, p, firstOption, checked, onCheck, onView, jobs, onInvite, sendOptions, onPickTests, onBuildTest, aiAllowed }) => {
  const top = [...c.verifiedSkills].sort((a, b) => b.score - a.score).slice(0, 2);
  const gaps = p.gaps?.length ? p.gaps : c.verifiedSkills.length === 0 ? ['Anything yet'] : [];
  const [sentTo, setSentTo] = useState<string[]>([]);
  // Sent already: this time, or (for a job, or a simulation or test on one) the job's tests went to them before
  const sent = (v: string) =>
    sentTo.includes(v) ||
    jobs.some((j) => (v === `job:${j.id}` || (v.startsWith('test:') && j.status === 'active' && j.testIds.includes(v.slice(5)))) && j.invitations.some((x) => x.candidateId === c.id));
  const [sending, setSending] = useState(false);
  const [open, setOpen] = useState(false);
  const brief = p.testBrief || `A short test for ${c.name.split(' ')[0]}, ${c.title || 'a candidate'}, checking ${gaps.join(', ')} for the role we discussed.`;

  return (
    <li className={open ? 'bg-slate-50/60' : ''}>
      {/* The row: a click opens the details under it */}
      <div
        role="button"
        tabIndex={0}
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), setOpen((o) => !o))}
        className={`grid ${PEOPLE_COLS} gap-3 items-center px-4 py-2.5 cursor-pointer hover:bg-slate-50 transition-colors`}
      >
        <span className="flex items-center gap-1.5 text-[11px] font-mono font-bold text-slate-400 tabular-nums">
          <input
            type="checkbox"
            checked={checked}
            onChange={onCheck}
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => e.stopPropagation()}
            aria-label={`Select ${c.name}`}
            className="w-3.5 h-3.5 accent-indigo-600 cursor-pointer"
          />
          {rank}
        </span>
        <span className="flex items-center gap-2.5 min-w-0">
          <Pic src={c.avatarUrl} alt="" referrerPolicy="no-referrer" className="w-8 h-8 rounded-full object-cover bg-slate-100 shrink-0" />
          <span className="min-w-0">
            <span className="block text-sm font-semibold text-slate-900 truncate">{c.name}</span>
            <span className="block text-[11px] text-slate-500 truncate">{[c.title, c.location].filter(Boolean).join(' · ')}</span>
          </span>
        </span>
        <span className="hidden sm:flex flex-wrap gap-1 min-w-0">
          {top.length ? (
            top.map((s) => (
              <span key={s.skillId} className="px-1.5 py-px rounded-full bg-slate-100 text-[10px] text-slate-700 truncate max-w-full">
                {s.skillName} <span className="font-mono font-semibold text-slate-900">{s.score}</span>
              </span>
            ))
          ) : (
            <span className="text-[11px] text-slate-400">No tests yet</span>
          )}
        </span>
        <span className="hidden sm:block text-[11px]">
          {gaps.length ? (
            <span className="px-1.5 py-px rounded-full bg-amber-50 border border-amber-200 font-medium text-amber-900">
              {gaps.length} {gaps.length === 1 ? 'skill' : 'skills'}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 text-emerald-700">
              <Check className="w-3 h-3" />
              Covered
            </span>
          )}
        </span>
        <ChevronDown className={`w-4 h-4 justify-self-end text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`} />
      </div>

      {/* Details: why they fit, what has no score yet, and what to do next */}
      {open && (
        <div className="px-4 pb-4 sm:pl-[3.25rem] space-y-3">
          {top.length > 0 && (
            <div className="sm:hidden flex flex-wrap gap-1">
              {top.map((s) => (
                <span key={s.skillId} className="px-1.5 py-px rounded-full bg-slate-100 text-[10px] text-slate-700">
                  {s.skillName} <span className="font-mono font-semibold text-slate-900">{s.score}</span>
                </span>
              ))}
            </div>
          )}
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Why they fit</div>
            <p className="mt-1 text-[13px] text-slate-700 leading-relaxed">{p.reason}</p>
          </div>
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">No score yet</div>
            <div className="mt-1 flex flex-wrap gap-1.5">
              {gaps.length ? (
                gaps.map((g) => (
                  <span key={g} className="px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-[11px] font-medium text-amber-900">
                    {g}
                  </span>
                ))
              ) : (
                <span className="inline-flex items-center gap-1 text-[11px] text-emerald-700">
                  <Check className="w-3 h-3" />
                  Nothing, all covered
                </span>
              )}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={onView}
              className="h-8 px-3 rounded-lg border border-slate-200 bg-white text-slate-700 hover:border-indigo-300 hover:text-indigo-700 inline-flex items-center gap-1.5 text-xs font-semibold"
            >
              <Eye className="w-3.5 h-3.5" />
              View profile
            </button>
            <button
              onClick={() => setSending((o) => !o)}
              aria-expanded={sending}
              className="h-8 px-3 rounded-lg border border-slate-200 bg-white text-slate-700 hover:border-indigo-300 hover:text-indigo-700 inline-flex items-center gap-1.5 text-xs font-semibold"
            >
              <Send className="w-3.5 h-3.5" />
              Send tests or sims
              <ChevronDown className={`w-3 h-3 transition-transform ${sending ? 'rotate-180' : ''}`} />
            </button>
            <button
              onClick={() => onBuildTest(brief)}
              title={aiAllowed ? 'Create a test for their gaps with AI' : 'Creating tests with AI needs a subscription'}
              className="create-border h-8 px-3 rounded-lg text-indigo-700 hover:text-indigo-900 inline-flex items-center gap-1.5 text-xs font-semibold"
            >
              {aiAllowed ? <Wand2 className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
              Create test with AI
            </button>
          </div>
        </div>
      )}

      {/* Sending a job, a job simulation or a test, opened from the row */}
      {open && sending && (
        <div className="px-4 pb-4 sm:pl-[3.25rem] flex flex-wrap items-center gap-2">
          {onPickTests && <PickTestsButton onClick={() => onPickTests([c.id])} />}
          {sendOptions.length > 0 && <span className="text-[11px] text-slate-500">or a job:</span>}
          <SendPicker
            options={sendOptions}
            initial={firstOption}
            buttonLabel="Send"
            sent={sent}
            onSend={(v) => {
              onInvite(v, [c.id]);
              setSentTo((prev) => [...prev, v]);
            }}
          />
        </div>
      )}
    </li>
  );
};

const TrainingPrice: React.FC<{ price: number }> = ({ price }) => {
  const { money } = useCurrency();
  return (
    <span className="font-semibold text-slate-900">
      {money(price)} <span className="font-normal text-slate-500">per person</span>
    </span>
  );
};

// Search chats: every earlier chat on this device, newest first, searched by anything said in it; open or delete
const ChatSearch: React.FC<{ chats: SavedChat[]; onOpen: (chat: SavedChat) => void; onDelete: (id: string) => void; onClose: () => void }> = ({ chats, onOpen, onDelete, onClose }) => {
  const [q, setQ] = useState('');
  const [confirm, setConfirm] = useState<string | null>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const found = chats
    .map((chat) => {
      const all = `${chat.title}\n${chat.turns.map((t) => t.text).join('\n')}`.toLowerCase();
      if (!words.every((w) => all.includes(w))) return null;
      // Where the search matched, past the title, as a snippet
      const hit = words.length ? chat.turns.find((t) => words.some((w) => t.text.toLowerCase().includes(w))) : chat.turns.find((t) => t.role === 'assistant');
      const text = hit?.text.replace(/\s+/g, ' ') ?? '';
      const at = words.length ? Math.max(0, text.toLowerCase().indexOf(words[0]) - 40) : 0;
      return { chat, snippet: `${at ? '…' : ''}${text.slice(at, at + 140)}${text.length > at + 140 ? '…' : ''}` };
    })
    .filter((x): x is { chat: SavedChat; snippet: string } => !!x)
    .sort((a, b) => b.chat.updated - a.chat.updated);
  const when = (chat: SavedChat) => new Date(chat.updated).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', ...(new Date(chat.updated).getFullYear() !== new Date().getFullYear() && { year: 'numeric' }) });
  return createPortal(
    <div className="fixed inset-0 z-[120] bg-slate-900/40 grid place-items-start justify-center p-4 pt-[10vh]" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label="Search chats" className="w-full max-w-xl bg-white rounded-xl shadow-xl border border-slate-200 flex flex-col max-h-[75vh]">
        <div className="flex items-center gap-2 px-4 py-3 border-b border-slate-100">
          <Search className="w-4 h-4 text-slate-400 shrink-0" aria-hidden />
          <input
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search chats"
            aria-label="Search chats"
            className="flex-1 text-sm bg-transparent focus:outline-none"
          />
          <button type="button" onClick={onClose} aria-label="Close" className="p-1 text-slate-400 hover:text-slate-700 rounded-md">
            <X className="w-4 h-4" />
          </button>
        </div>
        <ul className="overflow-y-auto divide-y divide-slate-100">
          {found.map(({ chat, snippet }) => (
            <li key={chat.id} className="group flex items-start gap-2 px-2 hover:bg-slate-50">
              <button type="button" onClick={() => onOpen(chat)} className="flex-1 min-w-0 flex items-start gap-3 px-2 py-2.5 text-left">
                <MessageSquare className="w-4 h-4 mt-0.5 text-slate-400 shrink-0" aria-hidden />
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline gap-2">
                    <span className="truncate text-sm font-semibold text-slate-900">{chat.title}</span>
                    <span className="ml-auto shrink-0 text-[11px] text-slate-400">{when(chat)}</span>
                  </span>
                  {snippet && <span className="block truncate text-xs text-slate-500">{snippet}</span>}
                </span>
              </button>
              {confirm === chat.id ? (
                <span className="shrink-0 flex items-center gap-1 py-2.5 text-[11px]">
                  <button type="button" onClick={() => (onDelete(chat.id), setConfirm(null))} className="px-2 py-1 font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-md">
                    Delete
                  </button>
                  <button type="button" onClick={() => setConfirm(null)} className="px-2 py-1 font-semibold text-slate-500 hover:text-slate-900">
                    Cancel
                  </button>
                </span>
              ) : (
                <button type="button" onClick={() => setConfirm(chat.id)} aria-label={`Delete chat: ${chat.title}`} title="Delete chat" className="shrink-0 my-2 p-1.5 text-slate-300 hover:text-rose-600 rounded-md opacity-0 group-hover:opacity-100 focus:opacity-100">
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </li>
          ))}
          {!found.length && <li className="px-4 py-8 text-center text-sm text-slate-500">{chats.length ? 'No chats match that.' : 'No earlier chats yet. Start a new chat and this one is kept here.'}</li>}
        </ul>
      </div>
    </div>,
    document.body
  );
};

// Something the company can send candidates: one of its jobs (its tests), or a job simulation or test on its own
export interface SendOption {
  value: string; // job:<id> or test:<id>
  label: string;
  group: string;
}

const SendPicker: React.FC<{
  options: SendOption[];
  initial?: string;
  buttonLabel: string;
  sent: (value: string) => boolean;
  onSend: (value: string) => void;
}> = ({ options, initial, buttonLabel, sent, onSend }) => {
  const [value, setValue] = useState(() => (initial && options.some((o) => o.value === initial) ? initial : options.find((o) => !sent(o.value))?.value ?? options[0]?.value ?? ''));
  if (!options.length) return null;
  const groups = [...new Set(options.map((o) => o.group))];
  const done = !!value && sent(value);
  return (
    <>
      <select
        value={value}
        onChange={(e) => setValue(e.target.value)}
        aria-label="What to send"
        className="px-2 py-1 text-xs text-slate-700 bg-white border border-slate-200 rounded-lg max-w-[18rem]"
      >
        {groups.map((g) => (
          <optgroup key={g} label={g}>
            {options
              .filter((o) => o.group === g)
              .map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                  {sent(o.value) ? ' (sent)' : ''}
                </option>
              ))}
          </optgroup>
        ))}
      </select>
      <button
        onClick={() => value && !done && onSend(value)}
        disabled={!value || done}
        className={`px-3 py-1 text-xs font-semibold rounded-lg inline-flex items-center gap-1 ${done ? 'text-emerald-700 bg-emerald-50' : 'text-white bg-indigo-600 hover:bg-indigo-700'}`}
      >
        {done ? <Check className="w-3 h-3" /> : <Send className="w-3 h-3" />}
        {done ? 'Sent' : buttonLabel}
      </button>
    </>
  );
};

const PickTestsButton: React.FC<{ onClick: () => void }> = ({ onClick }) => (
  <button onClick={onClick} className="px-3 py-1 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg inline-flex items-center gap-1">
    <Monitor className="w-3 h-3" />
    Choose tests or sims
  </button>
);
