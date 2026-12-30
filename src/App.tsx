import { CANDIDATE_SCORES } from './lib/features';
import { fullscreenElement, fullscreenEnabled, requestFullscreen } from './lib/fullscreen';
import { isRealImage } from './lib/imageUpload';
import { PASS_DAYS, PAYWALLS_OFF, PLANS, cheapestWith, hasFeature } from '../server/plans';
import { TrainingCatalogue } from './components/TrainingCatalogue';
import type { IntegrityReport } from './lib/integrity';
import { PublicTestReview } from './components/PublicTestReview';
import { AnswerRecord, ownBusinessId, saveSubmission, shareAnswers } from './lib/submissions';
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { BrandWordmark } from './components/Brand';
import { CurrencyPicker } from './components/CurrencyPicker';
import { PrivacyAgreement, User, UserRole, Assignment, Project, ProjectTask, TeamMember, AssessmentTest, JobPosting, Business, SocialState, AppNotification, JobInvitation, Lead, TestDraft, TestKind, TestRole, TrialResult, ResultBreakdown, hasAiTests, madeWithAI, isPublic, isClosedJob, isListed, isJobSim } from './types';
import { INITIAL_RECRUITER, INITIAL_BUSINESSES, STANDARD_ASSESSMENTS } from './data/mockData';
import { loadData, saveData, clearData, createSeedData } from './lib/store';
import { initialsAvatar } from './data/seedCandidates';
import { buildSampleCandidates } from './data/sampleCandidates';
import { useDummyData } from './lib/dummyData';
import { RETAKE_DAYS, addTestResult, nextAttemptAt, removeTestResults } from './lib/results';
import { getLeaderboard } from './lib/leaderboard';
import { simulateAttempt, simulateJobTestStep } from './lib/liveActivity';
import { Navigation, AppTab, isWorkTab, PRODUCT_KEY, SHARED_TABS } from './components/Navigation';
import { WorkHome } from './components/WorkHome';
import { GO_EVENT, setRouteAdmin } from './lib/crossRoute';
import { CandidatePortal, CandidateSection } from './components/CandidatePortal';
import { bestProfileFor } from './lib/jobProfiles';
import { RecruiterPortal, BusinessSection } from './components/RecruiterPortal';
import { BusinessesView } from './components/BusinessesView';
import { TestRunner } from './components/TestRunner';
import { TestPage } from './components/TestPage';
import { DiscoverFeed } from './components/DiscoverFeed';
import { TopPerformers } from './components/TopPerformers';
import { RankedPage } from './components/RankedPage';
import { FollowSuggestions } from './components/DiscoverSidebar';
import { TestField } from './lib/testRoles';
import { GlobalSearch } from './components/GlobalSearch';
import { PersonProfileModal } from './components/PersonProfileModal';
import { backOr, pushPage, replacePage } from './lib/back';
import { CandidateProfilePage } from './components/CandidateProfilePage';
import { HomeNudges } from './components/HomeNudges';
import { takeSignUpRole } from './lib/signUpRole';
import { PRACTICE_SIM } from './data/practiceSim';
import { MemberBoards } from './components/MemberBoards';
import { WorkPage } from './components/WorkPage';
import { BrowseCandidates } from './components/BrowseCandidates';
import { BusinessJobs } from './components/BusinessJobs';
import { JobTestsEditor } from './components/JobTestsEditor';
import { TestGenerator } from './components/TestGenerator';
import { confirmTopUp } from './lib/aiRequest';
import { creditsText } from '../server/plans';
import { TestPlan, TestPlanDialog } from './components/TestPlanDialog';
import { JobForm } from './components/JobForm';
import { CustomIdea } from './lib/testAdvisor';
import { TestBuilder } from './components/TestBuilder';
import { attemptsAt, jobTestProgress, simHasAi, withAttemptFinished, withAttemptStarted, withInvitation, withJobAi } from './lib/jobTests';
import { CandidateHome } from './components/CandidateHome';
import { Award, GraduationCap, Settings, Users } from 'lucide-react';
import { DoneMark } from './components/icons';
import { firebaseEnabled } from './lib/firebase';
import { useAccount } from './lib/useAccount';
import { companyHub } from './lib/companyHub';
import { loadProfile, publicView, saveProfile } from './lib/profiles';
import { Account, Company, MemberRequest, accountError, leaveCompany, watchMemberRequests, setHiddenTests, signOut, syncAccountEmail, updateAccountName, updateAccountPhoto, updateCompanyInfo, updateCompanySector } from './lib/accounts';
import { BusinessInfo } from './components/BusinessInfoEditor';
import { StaffProfileDialog } from './components/StaffProfileDialog';
import { watchAffiliate } from './lib/affiliates';
import { readJobAd } from './lib/jobAdClassifier';
import { BuilderOpen, BuilderRestore, clearBuilder, loadBuilder, planDraftId, saveBuilderOpen, saveBuilderState } from './lib/builderSession';
import { SavedChat, SavedTurn, archive, loadCurrent, loadHistory, newChatId, removeFromHistory, saveCurrent, slimTurns, today as chatToday } from './lib/chatHistory';
import { bellNotes, latestStages, movedUp, stageNews, stageNotification, tellsCandidate } from './lib/applicationStage';
import { Viewer, apply, businessOf, syncAssignments, syncProjects, syncProjectTasks, syncTeam, syncJobs, syncLeads, syncNotifications, syncSocial, putTestDraft, putTrial, syncTestDrafts, syncTests, useCloudData } from './lib/cloud';
import { LeadsPage } from './components/LeadsPage';
import { LeadChange } from './components/LeadsView';
import { LeadRow, buildLeadRows, updatedLead } from './lib/leads';
import { AuthDialog, AuthMode } from './components/AuthDialog';
import { HireCheckIns, OutcomeSummary } from './components/HireCheckIns';
import { GuestResult, guestTry, markGuestTry, forGuest, peekGuestResult, saveGuestResult, takeGuestResult, whyAccount } from './lib/guestResult';
import { GuestFeedback } from './components/GuestFeedback';
import { roleFromUrl, roleUrl, testPathOf } from './lib/testsUrl';
import { ALL_ROLES } from './lib/testGeneration';
import { AccountGate, TeamRequests } from './components/AccountScreens';
import { LoadingScreen, Pulse } from './components/Pulse';
import { FieldSlider } from './components/FieldSlider';
import { VisitorHome } from './components/VisitorHome';
import { isJobsIndexPath, jobIdFromPath, jobPageTitle, jobPath } from './lib/jobSeo';
import { LearnPage } from './components/LearnPage';
import { GuidesPage } from './components/GuidesPage';
import { guideBySlug, guideSlugFromPath, isGuidesPath } from './data/guides';
import { CoursePage } from './components/CoursePage';
import { COURSES, courseIdFromPath, coursePath, isLearnIndexPath, isUpskillIndexPath } from './data/courses';
import { useCourseProgress } from './lib/courseProgress';
import { BusinessHome } from './components/BusinessHome';
import { canViewCompanyMap } from './lib/companyModel';
import type { MapSource } from './lib/modelStore';
// The Company Map pulls in the graph library: loaded only when a company opens it
const CompanyMapPage = React.lazy(() => import('./components/map/CompanyMapPage').then((m) => ({ default: m.CompanyMapPage })));
import { TeamOnMapSync } from './components/map/TeamOnMapSync';
import { TeamPage } from './components/TeamPage';
import { ProjectsPage } from './components/ProjectsPage';
import { AFFILIATES_OPEN, WORKSPACES_OPEN, WORK_CRM_OPEN, WORK_MAP_OPEN, WORK_OPEN } from './lib/features';
import { AgentTestsPage } from './components/AgentTestsPage';
import { WorkComingSoon, type WorkPage as WorkSoonPage } from './components/WorkComingSoon';
import { openWorkOnMain, sideAddress, takeWorkSignIn, authFromAddress, authOnMain, candidateOrigin, hireOrigin, onHireHost, sendToOwnSite, inviteLink, mainOrigin, BUSINESS_LANDING, SEEKERS_LANDING, isBusinessLandingUrl, isSeekersLandingUrl } from './lib/hireHost';
import { awaitingApproval, testHidden, useLibraryVisibility } from './lib/libraryVisibility';
import { InviteToJobDialog } from './components/InviteToJobDialog';
import { SendToStaffDialog } from './components/SendToStaffDialog';
import { SendToCandidatesDialog } from './components/SendToCandidatesDialog';
import { SendTestsDialog } from './components/SendTestsDialog';
import { TrainingPage } from './components/TrainingPage';
import { DeleteAccountDialog } from './components/DeleteAccountDialog';
import { CreditsHost } from './components/CreditsDialog';
import { AccountSettings, ProfilePart, SettingsTab } from './components/AccountSettings';
import { JoinTeamDialog } from './components/JoinTeamDialog';
import { WorkRole, canManageBoards, canManagePeople, canSendWork, watchMyWorkRole, watchColleagues } from './lib/workRoles';
import { AttachToJobDialog } from './components/AttachToJobDialog';
import { NewJobs } from './components/NewJobs';
import { activeProfileOf, profilesOf } from './lib/jobProfiles';
import { PlansDialog } from './components/PlansDialog';
import { PaidCelebration } from './components/PaidCelebration';
import { Locked, PlanScope, useCompanyPlan, usePlanPreview, useTiers, type PlanId } from './lib/plan';
import { PlanPreviewBar } from './components/PlanPreviewBar';
import { TrainingBuilder } from './components/TrainingBuilder';
import { TrainingRequestDialog } from './components/TrainingRequestDialog';
import { TrainingRunner } from './components/TrainingRunner';
import { lockedByJob, withinApplicantLimit, stageInfo } from './lib/leads';
import { AdvisorTurn, HomeBuild, testOutline } from './lib/testAdvisor';
import type { ChatState, TestPlan as AgreedPlan } from './lib/testChat';
import { jobBrief } from './lib/testGeneration';
import { FOCUS_SECTOR, SectorId, jobInSector, loadSector, roleInSector, saveSector, sectorLabel, testInSector } from './lib/sectors';
import { SectorBar } from './components/SectorPicker';
import { leaveTeam, useCompanySide } from './lib/companySide';

const CANDIDATE_SECTIONS: Partial<Record<AppTab, CandidateSection>> = {
  profile: 'profile',
  jobs: 'jobs',
  tests: 'tests',
};

const BUSINESS_SECTIONS: Partial<Record<AppTab, BusinessSection>> = {
  'business-tests': 'tests',
  'business-candidates': 'candidates',
};

// Corprax's own talent team, who post and fill jobs on companies' behalf
const PRAXA_TEAM: User = {
  ...INITIAL_RECRUITER,
  id: 'vetter-team',
  name: 'Corprax Talent Team',
  email: 'talent@vetter.dev',
  role: 'admin',
  avatarUrl: initialsAvatar('Corprax Team'),
  title: 'Talent Partner, Corprax',
  businessId: undefined,
};

const today = () => new Date().toISOString().split('T')[0];

// A new candidate account's profile, empty until they take tests
const profileFor = (account: Account): User => ({
  id: account.uid,
  name: account.name,
  email: account.email,
  role: 'candidate',
  avatarUrl: initialsAvatar(account.name),
  title: '',
  location: '',
  yearsExperience: 0,
  workPreference: 'Remote',
  bio: '',
  verifiedSkills: [],
  testResults: [],
  appliedJobIds: [],
});

// Who visitors are shown as, with accounts on: nobody yet, with no results
const VISITOR: User = { ...profileFor({ uid: 'visitor', name: 'Visitor', email: '' } as Account), id: 'visitor' };

// Test pages live at #/tests/<id> so they can be linked to and the back button works
const idFromHash = (kind: 'tests' | 'jobs' | 'exams') => {
  const match = window.location.hash.match(new RegExp(`^#/${kind}/([^?]+)`));
  return match ? decodeURIComponent(match[1]) : null;
};

// Job pages have real addresses (/jobs/<title>-<company>-<id>/) so search engines can list them. Older #/jobs/<id> links
// still open, and so do links to the assessments jobs used to have (#/exams/<id>), which open their job
const LEGACY_EXAM_JOBS: Record<string, string> = { 'exam-001': 'job-004', 'exam-002': 'job-006', 'exam-003': 'job-005' };
const jobIdFromUrl = () => {
  const examId = idFromHash('exams');
  if (examId) return LEGACY_EXAM_JOBS[examId] ?? examId.replace(/^exam-/, '');
  return jobIdFromPath(window.location.pathname) ?? idFromHash('jobs');
};

const SITE_TITLE = 'Corprax - Run Your Company’s Work, and Hire on Job Simulations';

// A company's link to a test carries ?ref=<business id>, like an affiliate link
const refFromHash = () => new URLSearchParams(window.location.hash.split('?')[1] ?? '').get('ref') ?? new URLSearchParams(window.location.search).get('ref');

// A test's page has a plain address, /tests/<id>/ (user, 2026-12-08: no /#/), the library's "test-" left off, the same
// address as its search-engine page. Older #/tests/<id> links still open
const testIdFromUrl = () => {
  const fromHash = idFromHash('tests');
  if (fromHash) return fromHash;
  const m = window.location.pathname.match(/^\/tests\/([^/]+)\/?$/);
  return m ? decodeURIComponent(m[1]) : null;
};
const findTestById = <T extends { id: string }>(tests: T[], id: string) => tests.find((t) => t.id === id) ?? tests.find((t) => t.id === `test-${id}`);

// Every main page has its own address, so back and forward move between them and a refresh stays put.
// Pop-ups (a job's details, a person's profile, editors) have none
const TAB_PATHS: Record<AppTab, string> = {
  home: '/',
  profile: '/profile/',
  work: '/work/',
  jobs: '/jobs/',
  tests: '/tests/',
  companies: '/companies/',
  learn: '/learn/',
  upskill: '/upskill/',
  'business-home': '/business/',
  'business-map': '/business/map/',
  'business-agents': '/business/agents/',
  'business-automations': '/business/automations/',
  'business-agent-tests': '/business/agent-tests/',
  'business-work': '/business/work/',
  'business-jobs': '/business/jobs/',
  'business-tests': '/business/tests/',
  'business-candidates': '/business/candidates/',
  'business-team': '/business/team/',
  'business-projects': '/business/projects/',
  'business-training': '/business/training/',
  'business-mywork': '/business/my-work/',
  ranked: '/ranked/',
  guides: '/guides/',
};

// A company's own job, at /business/jobs/<id>/
const businessJobIdFromPath = () => {
  const match = window.location.pathname.match(/^\/business\/jobs\/([^/]+)\/?$/);
  return match ? decodeURIComponent(match[1]) : null;
};

// A candidate's profile as a company sees it, at /business/candidates/<id>/
const businessCandidateIdFromPath = () => {
  const match = window.location.pathname.match(/^\/business\/candidates\/([^/]+)\/?$/);
  return match ? decodeURIComponent(match[1]) : null;
};

// The pages each side has; companies is on both
const SIDE_TABS: Record<'candidate' | 'staff', AppTab[]> = {
  candidate: ['home', 'tests', 'jobs', 'work', 'ranked', 'learn', 'upskill', 'profile', 'companies', 'guides'],
  staff: ['business-home', 'business-work', 'business-projects', 'business-agents', 'business-agent-tests', 'business-automations', 'business-map', 'business-jobs', 'business-tests', 'business-candidates', 'business-training', 'business-mywork', 'business-team', 'companies', 'guides', 'learn'],
};
const sideOf = (role: UserRole) => (role === 'candidate' ? 'candidate' : 'staff');
// Companies open the product they used last: Hire (the default since 2026-12-22) unless they were last in Work
// A page to open once, when a job seeker lands on a company's side: a notification for work it sent them goes to My work.
// From the candidate site it comes in the address (?sidetab=my-work), tidied away here
let sideTabOnce: AppTab | null = null;
if (typeof window !== 'undefined') {
  const q = new URLSearchParams(window.location.search);
  if (q.get('sidetab') === 'my-work') sideTabOnce = 'business-mywork';
  if (q.has('sidetab')) {
    q.delete('sidetab');
    const rest = q.toString();
    window.history.replaceState(window.history.state, '', `${window.location.pathname}${rest ? `?${rest}` : ''}${window.location.hash}`);
  }
}
// Hire opened only because it's the default: someone without Hire goes to Work quietly, with no message about it
let hireByDefault = false;
const staffHome = (): AppTab => {
  if (sideTabOnce) {
    const t = sideTabOnce;
    sideTabOnce = null;
    return t;
  }
  let last: string | null = null;
  try {
    last = localStorage.getItem(PRODUCT_KEY);
  } catch {
    // Private mode: Hire opens
  }
  // Hire first for everyone (user, 2026-12-22); Work only if that's where they were last
  hireByDefault = !last;
  return last === 'work' ? 'business-work' : 'business-home';
};
// The parts of Work open to every company while the rest is closed: its AI chat (Home: everyone in Work has it, user
// 2026-12-18), the Project manager and the Company Map
const openInClosedWork = (t: AppTab) => t === 'business-work' || t === 'business-mywork' || (WORK_CRM_OPEN && t === 'business-projects') || (WORK_MAP_OPEN && t === 'business-map');
const sideHome = (role: UserRole): AppTab => (role === 'candidate' ? 'home' : staffHome());

// The page the address is for. A test page sits under each side's Tests; a course opened from Upskill keeps Upskill
const tabFromUrl = (role: UserRole, current?: AppTab): AppTab => {
  const { pathname, hash } = window.location;
  // The home page's hiring side, and older links to the business page and its pricing
  if (isBusinessLandingUrl() || isSeekersLandingUrl()) return 'home';
  if (testIdFromUrl()) return role === 'candidate' ? 'tests' : 'business-tests';
  if (jobIdFromUrl() || isJobsIndexPath(pathname)) return role === 'candidate' ? 'jobs' : 'business-jobs';
  if (courseIdFromPath(pathname)) return current === 'upskill' ? 'upskill' : 'learn';
  if (isLearnIndexPath(pathname)) return 'learn';
  if (isUpskillIndexPath(pathname)) return 'upskill';
  if (isGuidesPath(pathname)) return 'guides';
  if (businessJobIdFromPath()) return 'business-jobs';
  if (businessCandidateIdFromPath()) return 'business-candidates';
  const path = pathname.endsWith('/') ? pathname : `${pathname}/`;
  return (Object.entries(TAB_PATHS).find(([, p]) => p === path)?.[0] as AppTab | undefined) ?? 'home';
};
// The view a Corprax team member had in this tab, when the address is a page that view has
const ADMIN_VIEW_KEY = 'corprax.adminView';
const keepAdminView = (uid: string, role: UserRole) => {
  try {
    sessionStorage.setItem(ADMIN_VIEW_KEY, JSON.stringify({ uid, role }));
  } catch {
    // Private mode: the address decides
  }
};
const adminViewHere = (uid: string): UserRole | null => {
  if (isBusinessLandingUrl() || isSeekersLandingUrl()) return null;
  try {
    const kept = JSON.parse(sessionStorage.getItem(ADMIN_VIEW_KEY) ?? 'null') as { uid?: string; role?: UserRole } | null;
    if (kept?.uid !== uid || !kept.role) return null;
    // The plain home address is the candidate's; a company view there goes to its own home as before
    return SIDE_TABS[sideOf(kept.role)].includes(tabFromUrl(kept.role)) ? kept.role : null;
  } catch {
    return null;
  }
};
const initialTab = (): AppTab => tabFromUrl('candidate');
const isHiringHash = () => isBusinessLandingUrl();

// The AI test builder as it's opened: for a job, from a saved draft, a first message, a saved test to change, or the plan
// agreed in the home chat to build
type GeneratorOpen = {
  jobId?: string;
  resume?: TestDraft;
  seed?: string;
  autoSend?: boolean;
  editTestId?: string;
  kind?: TestKind;
  fromHome?: boolean;
  background?: string;
  plan?: AgreedPlan;
  planChat?: ChatState;
  // Opened from the job form: the form (kept as a draft of this job) comes back when the builder closes
  returnToJob?: string;
  // Reopened after a refresh (src/lib/builderSession.ts)
  restore?: BuilderRestore;
  // The draft it autosaves into (a home chat plan's own, see planDraftId)
  draftId?: string;
};

export default function App() {
  const [activeRole, setActiveRole] = useState<UserRole>('candidate');
  // A solution picked in Work's home chat, for the Company Map to open (an area, and what to build there)
  const [mapRequest, setMapRequest] = useState<{ area: 'jobs' | 'map' | 'automations' | 'agents' | 'integrations'; text?: string; nonce: number } | undefined>();
  const [currentTab, setCurrentTab] = useState<AppTab>(initialTab);
  // Read when the address changes, which happens outside React
  const roleRef = useRef(activeRole);
  roleRef.current = activeRole;
  const currentTabRef = useRef(currentTab);
  currentTabRef.current = currentTab;
  const workLockedRef = useRef(!WORK_OPEN);
  // Remember which product a company was in (Hire or Work), to open it next time
  useEffect(() => {
    // Team and Training sit in both products, so they leave the last product as it was
    if (!SIDE_TABS.staff.includes(currentTab) || currentTab === 'companies' || currentTab === 'guides' || currentTab === 'learn' || SHARED_TABS.includes(currentTab)) return;
    // Work's coming-soon page isn't somewhere to come back to
    if (workLockedRef.current && isWorkTab(currentTab) && !openInClosedWork(currentTab)) return;
    try {
      localStorage.setItem(PRODUCT_KEY, isWorkTab(currentTab) ? 'work' : 'hire');
    } catch {
      // Private mode: Hire opens
    }
  }, [currentTab]);

  // Core data: candidates, jobs, tests and companies, loaded from the store and saved on every change
  const [initialData] = useState(loadData);
  const [candidate, setCandidate] = useState<User>(firebaseEnabled ? VISITOR : initialData.candidate);
  const [localOthers, setOtherCandidates] = useState<User[]>(initialData.otherCandidates);
  const candidateRef = useRef(candidate);
  candidateRef.current = candidate;
  // Accounts, when Firebase is set up: who's signed in decides what they see. Without it, Corprax is a demo with a view switcher
  const { loading: accountLoading, failed: accountFailed, user, account, company: ownCompany } = useAccount();
  // A job seeker on a company's team, on that company's side (src/lib/companySide.ts, user 2026-12-17): the owner's
  // Work | Hire screen for it, as if a colleague there, while their job-seeker account stays as it is underneath
  const side = useCompanySide(
    // Only on corprax.app: from the candidate site it opens there (sideAddress)
    firebaseEnabled && !onHireHost && user?.emailVerified && account?.role === 'candidate' && account.status === 'active' ? account.uid : null
  );
  const company = side.company ?? ownCompany;
  // The side of Corprax they're on: a job seeker on a company's side works as its people do
  const accountRole = side.company ? 'recruiter' : account?.role;
  // Opened from hire.corprax.app's buttons: the form they pressed, open here (src/lib/hireHost.ts)
  const [authDialog, setAuthDialog] = useState<{ mode: AuthMode; reason?: string; role?: 'candidate' | 'recruiter' } | null>(() => authFromAddress());
  // Sent from the candidate site to open Work: asked to sign in here if they aren't yet (sign-ins don't carry across)
  const wantsWorkSignIn = useRef(takeWorkSignIn());
  useEffect(() => {
    if (!wantsWorkSignIn.current || (firebaseEnabled && accountLoading)) return;
    wantsWorkSignIn.current = false;
    if (firebaseEnabled && !user) setAuthDialog({ mode: 'sign-in', role: 'candidate', reason: 'Your team’s Work is on corprax.app. Sign in here once and you’ll stay signed in.' });
  }, [accountLoading, user]);
  // Sign-in and sign-up open as a pop-up on whichever site they're on, for either kind of account (user, 2026-12-08)
  const isVisitor = firebaseEnabled && !user;
  // Runs the action for someone signed in; asks a visitor to create an account first
  const requireAccount = (reason: string, action: () => void, role?: 'candidate' | 'recruiter') => {
    if (isVisitor) setAuthDialog({ mode: 'sign-up', reason, role });
    else action();
  };
  // From the company's own record, so its logo and details show even while it isn't public yet (still in review)
  const companyBusiness: Business | undefined =
    firebaseEnabled && accountRole === 'recruiter' && account?.status === 'active' && company
      ? businessOf(company as Company & Partial<Business>)
      : undefined;
  // A signed-in company account is always its own person: the demo's sample recruiter (Sarah Vance) is only for the
  // demo without accounts. Before the company is active (setup, review, waiting to be approved) there's no company yet
  // (user, 2026-12-17: a new company account showed as Sarah Vance)
  const recruiter: User = account
    ? {
        ...INITIAL_RECRUITER,
        id: account.uid,
        name: account.name,
        email: account.email,
        avatarUrl: account.photo || initialsAvatar(account.name),
        title: side.company ? `On ${side.company.name}’s team` : company ? `Hiring at ${company.name}` : 'Company account',
        // The Corprax team previewing the company side keeps the demo company
        businessId: companyBusiness?.id ?? (account.role === 'admin' ? INITIAL_RECRUITER.businessId : ''),
        location: '',
        bio: '',
        yearsExperience: 0,
      }
    : firebaseEnabled
      ? { ...INITIAL_RECRUITER, id: '', name: '', email: '', avatarUrl: initialsAvatar('?'), title: '', businessId: '', location: '', bio: '' }
      : INITIAL_RECRUITER;
  const [localJobs, setLocalJobs] = useState<JobPosting[]>(initialData.jobs);
  const [localTests, setLocalTests] = useState<AssessmentTest[]>(initialData.tests);
  const [localSocial, setLocalSocial] = useState<SocialState>(initialData.social);
  // A test the Corprax team is trying (nothing saved)
  const [adminRun, setAdminRun] = useState<AssessmentTest | null>(null);
  // The job simulation practice is open (from a job simulation's start screen)
  const [practiceOpen, setPracticeOpen] = useState(false);
  const [localNotifications, setLocalNotifications] = useState<AppNotification[]>(initialData.notifications);
  const [localLeads, setLocalLeads] = useState<Lead[]>(initialData.leads);
  const [localTestDrafts, setLocalTestDrafts] = useState<TestDraft[]>(initialData.testDrafts);
  const [localTrials, setLocalTrials] = useState<TrialResult[]>(initialData.trials);
  const [localTeam, setLocalTeam] = useState<TeamMember[]>(initialData.team);
  const [localAssignments, setLocalAssignments] = useState<Assignment[]>(initialData.assignments);
  const [localProjects, setLocalProjects] = useState<Project[]>(initialData.projects);
  const [localProjectTasks, setLocalProjectTasks] = useState<ProjectTask[]>(initialData.projectTasks);

  // With accounts on, everything real comes from Firebase (src/lib/cloud.ts) and changes are written back there;
  // without them, the demo's example data lives in this browser
  // Your Work role at your company (src/lib/workRoles.ts): owner, admin, manager or member. The Corprax team and the demo
  // act as owner
  const [myWorkRole, setMyWorkRole] = useState<WorkRole>('owner');
  // Hire (jobs, tests, applicants): the owner always; anyone else once the owner or an admin turns it on for them on the
  // Team page (user, 2026-12-17). null while it's being looked up
  // Kept with the company it's for, so switching company (a job seeker changing side) reads as unknown, not the last one's
  const hireAt = `${account?.role ?? ''}:${account?.uid ?? ''}:${company?.id ?? ''}`;
  const [hireFor, setHireFor] = useState<{ at: string; hire: boolean } | null>(null);
  const myHire = hireFor?.at === hireAt ? hireFor.hire : null;
  useEffect(() => {
    const setMyHire = (hire: boolean) => setHireFor({ at: hireAt, hire });
    if (!firebaseEnabled || account?.role === 'admin') return (setMyWorkRole('owner'), setMyHire(true));
    // The company loads just after the account: Hire stays unknown until then. Saying no here sent every company that
    // refreshed a Hire page to Work (user, 2026-12-30)
    if (!company || !account || account.status !== 'active') return setMyWorkRole('employee');
    return watchMyWorkRole(company.id, account.uid, company.ownerUid, (role, hire) => {
      setMyWorkRole(role);
      setMyHire(hire);
    });
  }, [hireAt, company?.ownerUid, account?.status]);
  // Someone at a company loads what their access allows: without Hire, none of its hiring (user, 2026-12-17)
  const viewer: Viewer | null =
    firebaseEnabled && user?.emailVerified && account?.status === 'active'
      ? { uid: account.uid, role: accountRole ?? account.role, companyId: companyBusiness?.id, email: account.email, ...(accountRole === 'recruiter' && myHire === false && { noHire: true }) }
      : null;
  const reportCloudError = (err: unknown, what?: string) => showToast(`Couldn't ${what ?? 'save or load'}: ${accountError(err)}`);
  // Held until it's known whether someone at a company has Hire, so nothing is loaded twice; and while a company side is
  // being opened
  const cloud = useCloudData(
    viewer,
    firebaseEnabled && !accountLoading && side.status !== 'checking' && !(accountRole === 'recruiter' && !!companyBusiness && myHire === null),
    reportCloudError
  );
  // Every job loaded; what this viewer may see of them is `jobs`, below
  const allJobs = cloud ? cloud.jobs : localJobs;
  // Corprax's library is in the code; the Corprax team's edits to it and tests made in the app come from Firebase
  // Tests waiting for the Corprax team's approval don't exist for anyone else (src/lib/libraryVisibility.ts)
  const libraryVisibility = useLibraryVisibility();
  const seesUnapproved = account?.role === 'admin' || (!firebaseEnabled && activeRole === 'admin');
  const tests = (cloud
    ? [...STANDARD_ASSESSMENTS.map((t) => cloud.tests.find((c) => c.id === t.id) ?? t), ...cloud.tests.filter((c) => !STANDARD_ASSESSMENTS.some((t) => t.id === c.id))]
    : localTests
  ).filter((t) => seesUnapproved || !awaitingApproval(libraryVisibility, t.familyId ?? t.id));
  const cloudBusinesses = cloud ? cloud.businesses : INITIAL_BUSINESSES;
  // Company info changed here shows at once, before (or without) the cloud catching up
  const [businessEdits, setBusinessEdits] = useState<Record<string, BusinessInfo>>({});
  const businesses: Business[] = (
    companyBusiness
      ? [...cloudBusinesses.filter((b) => b.id !== companyBusiness.id), { ...companyBusiness, ...cloudBusinesses.find((b) => b.id === companyBusiness.id) }]
      : cloudBusinesses
  ).map((b) => (businessEdits[b.id] ? { ...b, ...businessEdits[b.id] } : b));
  const social = cloud ? cloud.social : localSocial;
  const notifications = cloud ? cloud.notifications : localNotifications;
  const leads = cloud ? cloud.leads : localLeads;
  const testDrafts = cloud ? cloud.testDrafts : localTestDrafts;
  const trials = cloud ? cloud.trials : localTrials;
  const team = cloud ? cloud.team : localTeam;
  const assignments = cloud ? cloud.assignments : localAssignments;
  const teamRef = useRef(team);
  teamRef.current = team;
  const assignmentsRef = useRef(assignments);
  assignmentsRef.current = assignments;
  const projects = cloud ? cloud.projects : localProjects;
  const projectTasks = cloud ? cloud.projectTasks : localProjectTasks;
  const projectsRef = useRef(projects);
  projectsRef.current = projects;
  const projectTasksRef = useRef(projectTasks);
  projectTasksRef.current = projectTasks;
  const testDraftsRef = useRef(testDrafts);
  testDraftsRef.current = testDrafts;
  const leadsRef = useRef(leads);
  leadsRef.current = leads;
  const jobsRef = useRef(allJobs);
  jobsRef.current = allJobs;
  const testsRef = useRef(tests);
  testsRef.current = tests;
  const socialRef = useRef(social);
  socialRef.current = social;
  const notificationsRef = useRef(notifications);
  notificationsRef.current = notifications;
  type Update<T> = (prev: T) => T;
  const setJobs = (update: Update<JobPosting[]>) =>
    firebaseEnabled ? syncJobs(jobsRef.current, update(jobsRef.current), reportCloudError) : setLocalJobs(update);
  const setTests = (update: Update<AssessmentTest[]>) =>
    firebaseEnabled ? syncTests(testsRef.current, update(testsRef.current), reportCloudError) : setLocalTests(update);
  const setSocial = (update: Update<SocialState>) =>
    firebaseEnabled
      ? viewer && syncSocial(socialRef.current, update(socialRef.current), viewer.uid, reportCloudError)
      : setLocalSocial(update);
  const setNotifications = (update: Update<AppNotification[]>) =>
    firebaseEnabled ? syncNotifications(notificationsRef.current, update(notificationsRef.current), reportCloudError) : setLocalNotifications(update);
  const setLeads = (update: Update<Lead[]>) =>
    firebaseEnabled ? syncLeads(leadsRef.current, update(leadsRef.current), reportCloudError) : setLocalLeads(update);
  const setTeam = (update: Update<TeamMember[]>) =>
    firebaseEnabled ? syncTeam(teamRef.current, update(teamRef.current), reportCloudError) : setLocalTeam(update);
  const setAssignments = (update: Update<Assignment[]>) =>
    firebaseEnabled ? syncAssignments(assignmentsRef.current, update(assignmentsRef.current), reportCloudError) : setLocalAssignments(update);
  const setProjects = (update: Update<Project[]>) =>
    firebaseEnabled ? syncProjects(projectsRef.current, update(projectsRef.current), reportCloudError) : setLocalProjects(update);
  const setProjectTasks = (update: Update<ProjectTask[]>) =>
    firebaseEnabled ? syncProjectTasks(projectTasksRef.current, update(projectTasksRef.current), reportCloudError) : setLocalProjectTasks(update);
  const setTestDrafts = (update: Update<TestDraft[]>) =>
    firebaseEnabled ? syncTestDrafts(testDraftsRef.current, update(testDraftsRef.current), reportCloudError) : setLocalTestDrafts(update);

  // The signed-in candidate, when there is one; visitors and companies aren't among the candidates
  const isCandidateAccount = firebaseEnabled && !!viewer && viewer.role === 'candidate' && candidate.id === viewer.uid;
  // On the live site, five sample candidates join the real ones (src/data/sampleCandidates.ts)
  // unless hidden in the admin panel (src/lib/dummyData.ts)
  const showSamples = useDummyData().candidates;
  const samples = useMemo(() => (showSamples ? buildSampleCandidates(STANDARD_ASSESSMENTS) : []), [showSamples]);
  // Without full access (src/lib/profiles.ts) the samples show only their public part too, like everyone else
  const otherCandidates = cloud ? [...cloud.profiles.filter((p) => p.id !== candidate.id), ...(cloud.fullProfiles ? samples : samples.map(publicView))] : localOthers;
  const othersRef = useRef(otherCandidates);
  othersRef.current = otherCandidates;
  // With accounts on, standings are worked out from everyone's real results; visitors and companies aren't candidates.
  // Defined here, early: the team's board people (boardPeople) read it during render once a teammate has joined
  const allCandidates = firebaseEnabled ? (isCandidateAccount ? [candidate, ...otherCandidates] : otherCandidates) : [candidate, ...otherCandidates];

  useEffect(() => {
    if (firebaseEnabled) return;
    saveData({ candidate, otherCandidates, jobs: allJobs, tests, social, notifications, leads, testDrafts, trials, team, assignments, projects, projectTasks });
  }, [candidate, otherCandidates, allJobs, tests, social, notifications, leads, testDrafts, trials, team, assignments, projects, projectTasks]);

  // Changes one person's invitation to a job's tests, adding it if they don't have one yet
  const updateInvitation = (jobId: string, candidateId: string, change: Partial<JobInvitation>) =>
    setJobs((prev) => prev.map((j) => (j.id === jobId ? withInvitation(j, candidateId, change, today()) : j)));

  // Other people keep taking tests while the page is open, every few seconds, so scores and ranks shift live,
  // and work through the jobs' tests companies sent them, so companies see results come in
  useEffect(() => {
    if (firebaseEnabled) return;
    let timer: ReturnType<typeof setTimeout>;
    const recordAttempt = (attempt: { candidateId: string; test: AssessmentTest; result: User['testResults'][number] }) => {
      const updated = othersRef.current.map((c) => (c.id === attempt.candidateId ? addTestResult(c, attempt.test, attempt.result) : c));
      setOtherCandidates(updated);
    };
    const tick = () => {
      if (document.visibilityState === 'visible') {
        const step = Math.random() < 0.5 ? simulateJobTestStep(jobsRef.current, othersRef.current, tests) : null;
        if (step?.kind === 'attempt') recordAttempt(step);
        else if (step) updateInvitation(step.jobId, step.candidateId, { openedAt: new Date().toISOString() });
        else {
          const attempt = simulateAttempt(othersRef.current, tests);
          if (attempt) recordAttempt(attempt);
        }
      }
      timer = setTimeout(tick, 4000 + Math.random() * 6000);
    };
    timer = setTimeout(tick, 3000);
    return () => clearTimeout(timer);
  }, [tests]);

  const courseProgress = useCourseProgress();
  const [testPageId, setTestPageId] = useState<string | null>(() => testIdFromUrl());
  const [jobPageId, setJobPageId] = useState<string | null>(jobIdFromUrl);
  // The company's job open on its side, at /business/jobs/<id>/
  const [selectedJobId, setSelectedJobId] = useState<string | null>(businessJobIdFromPath);
  // A candidate's profile open on the company side, as a page at /business/candidates/<id>/
  const [candidatePageId, setCandidatePageId] = useState<string | null>(businessCandidateIdFromPath);
  // Each course has its own page at /learn/<id>/
  const [coursePageId, setCoursePageId] = useState<string | null>(() => courseIdFromPath(window.location.pathname));
  // The home page's hiring side, at /#/business (and older #/pricing links): for companies, where candidates see theirs
  const [hiringHome, setHiringHome] = useState(isHiringHash);
  // A training item to open on the company's Training page (from the AI chat)
  const [trainingFocus, setTrainingFocus] = useState<string | null>(null);
  // People picked on the Team page to send training to
  const [trainingFor, setTrainingFor] = useState<string[] | null>(null);
  useEffect(() => {
    if (currentTab !== 'business-training') setTrainingFor(null);
  }, [currentTab]);
  // Each guide has its own page at /guides/<slug>/
  const [guideSlug, setGuideSlug] = useState<string | null>(() => guideSlugFromPath(window.location.pathname));
  // The address, so moving page can send them to the other site
  const [href, setHref] = useState(() => window.location.href);
  const syncPagesFromUrl = () => {
    setHref(window.location.href);
    setHiringHome(isHiringHash());
    setGuideSlug(guideSlugFromPath(window.location.pathname));
    setTestPageId(testIdFromUrl());
    if (/^\/tests\/?$/.test(window.location.pathname)) setTestField((prev) => roleFromUrl(ALL_ROLES) ?? (prev?.roles.length === 1 ? null : prev));
    setJobPageId(jobIdFromUrl());
    setCoursePageId(courseIdFromPath(window.location.pathname));
    setSelectedJobId(businessJobIdFromPath());
    setCandidatePageId(businessCandidateIdFromPath());
    const role = roleRef.current;
    const tab = tabFromUrl(role, currentTabRef.current);
    // An address for the other side's page (e.g. back to Home after signing in as a company): your side's first page
    if (!SIDE_TABS[sideOf(role)].includes(tab)) {
      const home = sideHome(role);
      replacePage(TAB_PATHS[home]);
      setCurrentTab(home);
      return;
    }
    setCurrentTab(tab);
  };
  // Opening the page already open adds nothing to the history
  // replace: a redirect rather than a step, so back doesn't land on it
  const navigateTo = (url: string, replace = false) => {
    const here = window.location.pathname + window.location.search + window.location.hash;
    if (url !== here) (replace ? replacePage : pushPage)(url);
    syncPagesFromUrl();
  };
  // A new page starts at the top, however it was reached: a link, a tab, back or forward
  useLayoutEffect(() => {
    window.scrollTo(0, 0);
  }, [currentTab, testPageId, jobPageId, coursePageId, selectedJobId, guideSlug, candidatePageId]);
  useEffect(() => {
    window.addEventListener('hashchange', syncPagesFromUrl);
    window.addEventListener('popstate', syncPagesFromUrl);
    return () => {
      window.removeEventListener('hashchange', syncPagesFromUrl);
      window.removeEventListener('popstate', syncPagesFromUrl);
    };
  }, []);

  // A job's page is titled after the job, and an old #/jobs/<id> link moves to the job's real address
  useEffect(() => {
    const job = jobPageId ? allJobs.find((j) => j.id === jobPageId) : undefined;
    const course = COURSES.find((c) => c.id === coursePageId);
    const guide = guideBySlug(guideSlug);
    document.title = job
      ? jobPageTitle(job)
      : course
        ? `${course.title} | Corprax Learn`
        : guide
          ? `${guide.title} | Corprax Guides`
          : currentTab === 'guides'
            ? 'How-to guides | Corprax'
            : currentTab === 'ranked'
            ? 'Leaderboards | Corprax'
            : SITE_TITLE;
    if (job && /^#\/(jobs|exams)\//.test(window.location.hash)) replacePage(jobPath(job));
  }, [jobPageId, coursePageId, guideSlug, currentTab, allJobs]);

  // Following a company's link to a test ties the candidate's results on it back to that company
  useEffect(() => {
    const ref = refFromHash();
    if (!testPageId || !ref || !businesses.some((b) => b.id === ref)) return;
    const testId = findTestById(tests, testPageId)?.id ?? testPageId;
    setCandidate((prev) =>
      prev.testReferrals?.some((r) => r.testId === testId && r.businessId === ref)
        ? prev
        : { ...prev, testReferrals: [...(prev.testReferrals ?? []), { testId, businessId: ref, at: today() }] }
    );
  }, [testPageId, businesses]);

  // Someone sent a job's tests opening the job: the company sees who opened it and when
  useEffect(() => {
    if (!jobPageId || activeRole !== 'candidate') return;
    const invitation = jobsRef.current.find((j) => j.id === jobPageId)?.invitations.find((i) => i.candidateId === candidateRef.current.id);
    if (invitation && !invitation.openedAt) updateInvitation(jobPageId, candidateRef.current.id, { openedAt: new Date().toISOString() });
  }, [jobPageId, activeRole]);

  // Companies opening a job's link land on that job's results, at its own address on their side
  useEffect(() => {
    if (!jobPageId || activeRole === 'candidate') return;
    replacePage(`/business/jobs/${encodeURIComponent(jobPageId)}/`);
    syncPagesFromUrl();
  }, [jobPageId, activeRole]);
  // Choosing a job's tests: the job (or every job, when sending a test from its page) and any tests to add
  const [editingTests, setEditingTests] = useState<{ jobId?: string; addTestIds: string[] } | null>(null);

  // When a candidate takes one of a job's tests from the job, the job they're applying to
  const [activeTestJobId, setActiveTestJobId] = useState<string | null>(null);
  const [activeTest, setActiveTest] = useState<AssessmentTest | null>(null);
  // Which try at the job's test this is, and the job's limit, when it has one
  const [activeAttempt, setActiveAttempt] = useState<{ number: number; limit?: number } | null>(null);
  // A company or the Corprax team taking a test themselves, as a candidate would; the score is saved for their team
  const [trialTest, setTrialTest] = useState<{ test: AssessmentTest; jobId?: string } | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  // Asking Corprax's AI for tests, for a job or on their own; and the builder opened on what it wrote
  // seed: a first message ready to send, e.g. to rebuild a library test in depth
  // autoSend: the seed is sent as the chat opens, so building starts at once
  // editTestId: a saved test reopened in the chat, to change it by asking
  const [generator, setGenerator] = useState<GeneratorOpen | null>(null);
  // What the creator saved while it was open from the home chat, reported in the chat when it closes
  const builtInCreator = useRef<{ test: AssessmentTest; kind: TestKind; testId?: string; draft?: boolean } | null>(null);
  // What a company took from the home chat (ready-made picks, AI tests built or started, the reply's other AI ideas)
  // and the brief of the AI test being built for it. A test saved while one is being built is marked built on the
  // plan; moving from the AI chat to the builder keeps it. The plan then asks whether to create a job for them all
  const [testPlan, setTestPlan] = useState<TestPlan | null>(null);
  const [planBuilding, setPlanBuilding] = useState<string | null>(null);
  // Back to the chat hides the plan without losing it (or the AI tests built for it)
  const [planOpen, setPlanOpen] = useState(false);
  // The job being created from the plan, with its tests already ticked
  const [planJobTests, setPlanJobTests] = useState<string[] | null>(null);
  // Invite to a job, from a candidate's profile or the candidates list: whose, and whether a new invite-only job is
  // being made for them
  const [inviteFor, setInviteFor] = useState<string | null>(null);
  const [inviteJobFor, setInviteJobFor] = useState<string | null>(null);
  // A test being sent to the company's own staff (from its page)
  const [staffTestId, setStaffTestId] = useState<string | null>(null);
  const [candidatesTestId, setCandidatesTestId] = useState<string | null>(null);
  // People picked to be sent tests or job simulations, chosen in a pop-up
  const [pickTestsFor, setPickTestsFor] = useState<string[] | null>(null);
  // A job draft open in the job form, to finish and post (after building a test for it with AI, or from Drafts)
  const [jobFormDraftId, setJobFormDraftId] = useState<string | null>(null);
  // A job whose sharing opens as soon as its page shows: one just posted, or the job a test was sent through
  const [shareJobId, setShareJobId] = useState<string | null>(null);
  // The job form opened to send a test (not from a test plan, which posting then closes)
  const [jobForSend, setJobForSend] = useState(false);
  // A job ad pasted on the company home: the job form opens with its title, text and Corprax's ready tests
  const [planJobAd, setPlanJobAd] = useState<{ title: string; description: string } | null>(null);
  const planToBuilder = useRef(false);
  const markPlanBuilt = (testId: string) => {
    if (planBuilding === null) return;
    const brief = planBuilding;
    setTestPlan((p) => (p ? { ...p, ideas: p.ideas.map((x) => (x.idea.brief === brief ? { ...x, testId } : x)) } : p));
    setPlanBuilding(null);
  };
  // draft: what the builder starts from; none for a blank test written by hand
  const [draftBuilder, setDraftBuilder] = useState<{ draft?: AssessmentTest; isCopy?: boolean; jobId?: string; alsoAdd: string[]; record?: TestDraft } | null>(null);
  // The company home's chat with Corprax, kept while moving between pages
  const [advisorTurns, setAdvisorTurns] = useState<AdvisorTurn[]>([]);
  // The test the home chat is building or changing, and something to start the chat with from elsewhere
  const [homeBuild, setHomeBuild] = useState<HomeBuild | null>(null);
  const [homeSeed, setHomeSeed] = useState<{ text: string; jobId?: string } | undefined>(undefined);
  // Plans, shown when something the company's plan leaves out is asked for; the reason heads the dialog ('' for none)
  const [plansReason, setPlansReason] = useState<string | null>(null);
  // Guided training being made (or changed) in its own builder
  const [trainingBuild, setTrainingBuild] = useState<{ brief: string; existing?: AssessmentTest } | null>(null);
  // Training made to order: an AI overview, then a call booked with the Corprax team (user, 2026-12-17)
  const [trainingRequest, setTrainingRequest] = useState<string | null>(null);
  const setPlansOpen = (open: boolean) => setPlansReason(open ? '' : null);
  // What the candidate's Tests page is narrowed to, e.g. a field picked on Home
  const [testField, setTestField] = useState<TestField | null>(() => roleFromUrl(ALL_ROLES));
  // One job is in the address (/tests/?role=data-analyst), so it can be linked and back returns to every test
  const openTestField = (field: TestField | null) => {
    navigateTo(field?.roles.length === 1 ? roleUrl(field.roles[0]) : TAB_PATHS.tests);
    setTestField(field);
  };
  // Corprax's tests each company took off its own lists, kept in this browser too, so it works before the rule allowing
  // it on the company's record is published
  const [hiddenLocal, setHiddenLocal] = useState<Record<string, string[]>>(() => {
    try {
      return JSON.parse(localStorage.getItem('praxa-hidden-tests') ?? '{}') as Record<string, string[]>;
    } catch {
      return {};
    }
  });
  // The sector the candidate browses: tests, jobs, leaderboards, the feed and courses all narrow to it
  const [sector, setSectorState] = useState<SectorId>(loadSector);
  const setSector = (next: SectorId) => {
    setSectorState(next);
    saveSector(next);
    // A role or field picked on the Tests page goes when it's outside the new sector
    if (testField && !testField.roles.some(roleInSector(next))) setTestField(null);
  };
  // Opened from search
  const [profilePersonId, setProfilePersonId] = useState<string | null>(null);
  const [companiesQuery, setCompaniesQuery] = useState('');

  // The Corprax team in the company view picks a real company to see it as (the demo company isn't one on the live
  // site), kept on this device
  const adminAsCompany = firebaseEnabled && account?.role === 'admin';
  const [adminCompanyId, setAdminCompanyIdState] = useState(() => {
    try {
      return localStorage.getItem('vetter.adminCompany') ?? '';
    } catch {
      return '';
    }
  });
  const setAdminCompanyId = (id: string) => {
    setAdminCompanyIdState(id);
    try {
      localStorage.setItem('vetter.adminCompany', id);
    } catch {
      // Private windows can refuse storage; the pick then lasts for the visit
    }
  };
  // None while a new company is still being set up
  const recruiterBusiness: Business | undefined = adminAsCompany
    ? businesses.find((b) => b.id === adminCompanyId) ?? businesses.find((b) => b.id === recruiter.businessId) ?? businesses[0]
    : businesses.find((b) => b.id === recruiter.businessId);
  // The company's plan, read from Stripe by the server: its limits are kept here and its paywalls below (src/lib/plan.tsx)
  // The Corprax team's changes to the tiers, and an admin previewing the company side as any plan
  useTiers();
  const previewing = adminAsCompany && activeRole === 'recruiter';
  const [planPreview, setPlanPreview] = usePlanPreview(previewing);
  const planAccess = useCompanyPlan(activeRole === 'recruiter' && !adminAsCompany ? recruiterBusiness?.id ?? null : null, (reason) => setPlansReason(reason ?? ''), planPreview);
  // Corprax's ready-made job simulations, on plans that leave them out (none do since 2026-12-24, unless the team
  // changes a tier); ones already on a job stay
  const libraryJobSimHit = (testIds: string[], before: string[] = []) => {
    if (planAccess.can('library-job-sims')) return false;
    const added = testIds.filter((id) => !before.includes(id)).map((id) => tests.find((t) => t.id === id));
    const sim = added.find((t) => t && t.type === 'standard' && isJobSim(t));
    if (!sim) return false;
    setPlansReason(`${sim.title} is one of Corprax’s ready-made job simulations, which come with ${PLANS[cheapestWith('library-job-sims')].name} and above.`);
    return true;
  };
  // Jobs open at once, against the plan's limit; editing one already open never counts twice
  const jobLimitHit = (jobId?: string) => {
    if (!planAccess.status.billing || activeRole !== 'recruiter' || !recruiterBusiness) return false;
    const open = allJobs.filter((j) => j.businessId === recruiterBusiness.id && j.status === 'active' && j.id !== jobId).length;
    if (open < planAccess.status.jobLimit) return false;
    setPlansReason(
      `Your ${planAccess.info.name} plan has room for ${planAccess.status.jobLimit} open job${planAccess.status.jobLimit === 1 ? '' : 's'}. Close one, buy a ${PASS_DAYS}-day role pass or upgrade to post this one.`
    );
    return true;
  };
  // The jobs this viewer sees. Invite-only jobs are for the company that posted them, the Corprax team, people invited
  // to them or who applied, and whoever opens one's link (the open job page)
  const companyJobCache = useRef(new WeakMap<JobPosting, JobPosting>());
  const jobs = allJobs.filter(
    (j) =>
      (isListed(j) && j.status !== 'draft') ||
      activeRole === 'admin' ||
      (activeRole === 'recruiter' && j.businessId === recruiterBusiness?.id) ||
      (activeRole === 'candidate' && j.status !== 'draft' && (j.id === jobPageId || j.invitations.some((i) => i.candidateId === candidate.id) || candidate.appliedJobIds.includes(j.id)))
  ).map((j) => {
    // A job is shown as the company's: its current name and logo, never the employee who posted it
    const biz = businesses.find((b) => b.id === j.businessId);
    const name = biz?.name || j.companyName;
    const logo = biz?.logo || j.companyLogo;
    if (name === j.companyName && logo === j.companyLogo) return j;
    // Kept per job, so the same job stays the same object between renders
    const kept = companyJobCache.current.get(j);
    if (kept && kept.companyName === name && kept.companyLogo === logo) return kept;
    const shown = { ...j, companyName: name, companyLogo: logo };
    companyJobCache.current.set(j, shown);
    return shown;
  });
  // The name and logo saved on a company's jobs are kept in step with the company: candidates and visitors don't load
  // every company (one still in review, say), so the job itself must carry them. Fixed whenever someone at the company
  // opens Corprax, and straight after its info is changed
  const jobBrandingTried = useRef('');
  useEffect(() => {
    if (activeRole !== 'recruiter' || adminAsCompany || !recruiterBusiness || (firebaseEnabled && !cloud)) return;
    const { id, name, logo } = recruiterBusiness;
    const stale = allJobs.filter((j) => j.businessId === id && (j.companyName !== name || j.companyLogo !== logo));
    if (!stale.length) return;
    const key = `${id}|${name}|${logo.length}|${stale.map((j) => j.id).join(',')}`;
    if (jobBrandingTried.current === key) return;
    jobBrandingTried.current = key;
    setJobs((prev) => prev.map((j) => (j.businessId === id && (j.companyName !== name || j.companyLogo !== logo) ? { ...j, companyName: name, companyLogo: logo } : j)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeRole, adminAsCompany, recruiterBusiness?.id, recruiterBusiness?.name, recruiterBusiness?.logo, allJobs, cloud]);

  // The home chat is kept on this device per company, so a reload doesn't lose what was said and picked. Each day opens
  // on a new chat; earlier ones are in the chat history (src/lib/chatHistory.ts). Library tests in it are stored by id
  // and looked up again
  // The Corprax team's own chat is kept too, under its own slot
  const homeChatCompany = activeRole === 'admin' ? 'corprax-team' : activeRole === 'recruiter' && recruiterBusiness ? recruiterBusiness.id : null;
  const homeChatLoaded = useRef<string | null>(null);
  const homeChat = useRef<{ id: string; day: string }>({ id: '', day: '' });
  const [chatHistory, setChatHistory] = useState<SavedChat[]>([]);
  const turnsFrom = (saved: SavedTurn[]): AdvisorTurn[] =>
    saved.map(({ existingIds, ...t }) => ({
      ...t,
      ...(existingIds && { existing: existingIds.flatMap(({ testId, reason }) => tests.filter((x) => x.id === testId).map((test) => ({ test, reason }))) }),
    }));
  useEffect(() => {
    if (!homeChatCompany || homeChatLoaded.current === homeChatCompany || !tests.length) return;
    homeChatLoaded.current = homeChatCompany;
    const current = loadCurrent(homeChatCompany);
    homeChat.current = { id: current.id, day: current.day };
    setAdvisorTurns(turnsFrom(current.turns));
    setChatHistory(loadHistory(homeChatCompany));
  }, [homeChatCompany, tests.length]);
  useEffect(() => {
    if (!homeChatCompany || homeChatLoaded.current !== homeChatCompany) return;
    saveCurrent(homeChatCompany, homeChat.current.id, advisorTurns);
  }, [advisorTurns, homeChatCompany]);
  // The chat on screen moves into the history, and another (or a new one) takes its place
  const switchHomeChat = (to?: SavedChat) => {
    if (!homeChatCompany) return setAdvisorTurns(to ? turnsFrom(to.turns) : []);
    archive(homeChatCompany, { id: homeChat.current.id, title: '', day: homeChat.current.day || chatToday(), updated: Date.now(), turns: slimTurns(advisorTurns) });
    if (to) removeFromHistory(homeChatCompany, to.id);
    homeChat.current = { id: to?.id ?? newChatId(), day: chatToday() };
    setAdvisorTurns(to ? turnsFrom(to.turns) : []);
    setHomeBuild(null);
    setChatHistory(loadHistory(homeChatCompany));
  };
  const newHomeChat = () => (advisorTurns.length ? switchHomeChat() : setAdvisorTurns([]));
  const deleteHomeChat = (id: string) => {
    if (!homeChatCompany) return;
    removeFromHistory(homeChatCompany, id);
    setChatHistory(loadHistory(homeChatCompany));
  };
  // Left open past midnight: the next day starts on a new chat when the page is looked at again
  useEffect(() => {
    const check = () => {
      if (document.visibilityState === 'visible' && homeChat.current.day && homeChat.current.day !== chatToday() && advisorTurns.length) switchHomeChat();
    };
    document.addEventListener('visibilitychange', check);
    return () => document.removeEventListener('visibilitychange', check);
  });
  // Tests written by AI: the Corprax team always has them; companies spend their plan's AI allowance
  // Every company can build with AI: the server spends the plan's AI allowance (a 200-credit trial on Free), then bought credit,
  // and asks for a plan or a top-up when it's gone (server/billing.ts)
  const AI_TESTS_FOR_ALL = true;
  const aiAllowed = AI_TESTS_FOR_ALL || activeRole === 'admin' || hasAiTests(recruiterBusiness);
  // A company's own test made with Corprax's AI is edited in the test chat (asking, editing by hand, the full builder);
  // one made by hand is edited in the builder, and enhanced with AI to move it to the chat. Without AI tests on the
  // plan, everything is by hand
  const editOwnTest = (testId: string, jobId?: string) => {
    const test = tests.find((t) => t.id === testId);
    if (!test) return;
    if (test.guide) return aiAllowed ? setTrainingBuild({ brief: test.description, existing: test }) : setPlansOpen(true);
    if (aiAllowed && madeWithAI(test)) return enhanceTest(testId, jobId);
    setDraftBuilder({ draft: test, jobId, alsoAdd: [] });
  };
  // The test chat on a saved test, picking up changes saved as a draft earlier where they were left
  // "Use as a template" opens a new browser tab at the Tests page with ?template=<test id>: the builder opens there on a
  // copy of that test once the tests have loaded, and the address is tidied
  const [templateId, setTemplateId] = useState<string | null>(() => new URLSearchParams(window.location.search).get('template'));
  useEffect(() => {
    if (!templateId || activeRole !== 'recruiter') return;
    const t = tests.find((x) => x.id === templateId);
    if (!t) return;
    setTemplateId(null);
    setDraftBuilder({ draft: t, isCopy: true, alsoAdd: [] });
    const url = new URL(window.location.href);
    url.searchParams.delete('template');
    window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [templateId, tests, activeRole]);

  // A copy of one of Corprax's tests made to edit: the chat opens on it once it's saved (with Firebase on, a new test only
  // shows once the database has it, and the chat must open on the copy, not a blank test)
  const [editWhenSaved, setEditWhenSaved] = useState<string | null>(null);
  useEffect(() => {
    if (!editWhenSaved || !tests.some((t) => t.id === editWhenSaved)) return;
    setEditWhenSaved(null);
    enhanceTest(editWhenSaved);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tests, editWhenSaved]);
  const enhanceTest = (testId: string, jobId?: string) => {
    const pending = testDrafts.find((d) => d.editsTestId === testId);
    openGenerator(pending ? { jobId: pending.jobId ?? jobId, resume: pending } : { jobId, editTestId: testId });
  };

  // Tests are made and changed in the home chat: this starts it with a message (and the job the test is for)
  const startInChat = (text: string, jobId?: string) => {
    if (!aiAllowed) return setPlansOpen(true);
    if (homeBuild?.working) return showToast('Corprax is still planning a test in the chat. Wait for it, or press Stop there.');
    setHomeSeed({ text, ...(jobId && { jobId }) });
    goToTab('business-home');
  };
  // Where the open builder is kept on this device: the signed-in company, or the Corprax team
  const builderSlot = activeRole === 'admin' ? 'corprax-team' : activeRole === 'recruiter' ? recruiterBusiness?.id : undefined;
  const openGenerator = (g: GeneratorOpen) => {
    if (!aiAllowed) return setPlansOpen(true);
    // One build at a time: a minimised one would be lost if another replaced it
    if (generator) return showToast("You've got one being built already. Open it from the tab in the corner, and close it before starting another.");
    builtInCreator.current = null;
    setGenerator(g);
    // Kept on this device, so a refresh mid-build brings the builder back
    if (builderSlot) saveBuilderOpen(builderSlot, { ...g, autoSend: undefined } as BuilderOpen);
  };
  // After a refresh: the builder that was open comes back, and what it was doing starts again
  // Per slot: the account can load in stages (signed-in role, then the company), so each slot gets its own look
  const builderRestored = useRef<string | null>(null);
  // The draft the open builder last autosaved into, removed once the test itself is saved
  const autoDraft = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (builderRestored.current === builderSlot || generator || !builderSlot || !tests.length) return;
    builderRestored.current = builderSlot;
    const saved = loadBuilder(builderSlot);
    if (!saved) return;
    if (saved.open.editTestId && !tests.some((t) => t.id === saved.open.editTestId)) return clearBuilder(builderSlot);
    setGenerator({ ...(saved.open as GeneratorOpen), ...(saved.state && { restore: saved.state }) });
    if (saved.state?.pending) showToast('Picking up where the AI test builder left off: what was being built starts again.', 6000);
  }, [builderSlot, tests.length, generator]);
  // The home chat as the creator is told it: what the company said and picked, in order, and what Corprax asked
  const homeChatSummary = (turns: AdvisorTurn[]) =>
    turns
      .slice(-16)
      .map((t) => (t.role === 'user' ? `Company: ${t.text}` : `Corprax: ${t.text}${t.brief ? `\n(The role: ${t.brief})` : ''}`))
      .join('\n')
      .slice(-5000);
  // Back in the home chat after the creator: one short message saying what was made and where it is, then simply asking
  // what they'd like to do next; whatever they say goes to the chat as usual
  const reportBuild = () => {
    const built = builtInCreator.current;
    builtInCreator.current = null;
    if (!built) return;
    const { test, kind, testId, draft } = built;
    const apps = test.questions.filter((q) => q.type === 'app').length;
    const what = kind === 'standalone' ? 'interactive simulation' : kind === 'training' ? 'training' : 'job simulation test';
    const turn: AdvisorTurn = {
      role: 'assistant',
      text: draft
        ? `Your ${what} "${test.title}" is saved as a draft, so you can pick it up any time from your test library. What would you like to do next?`
        : test.purpose === 'hiring'
        ? `Done! Your job simulation "${test.title}" is saved. Add it to a job, or copy its link to send it on its own.`
        : `Done! Your ${what} "${test.title}" is saved in your test library. What would you like to do next?`,
      created: {
        title: test.title,
        kind,
        testId,
        draft,
        questions: test.questions.filter((q) => q.type !== 'case').length,
        apps,
        ...(!draft && { description: test.description, outline: testOutline(test) }),
      },
    };
    // The plan it was built from is done with
    setHomeBuild(null);
    setAdvisorTurns((prev) => [...prev, turn]);
  };
  // Builds one of the home chat's AI ideas straight away; the test plan opens with it once it's saved (or closed)
  const startPlanBuild = (idea: CustomIdea) => {
    setPlanBuilding(idea.brief);
    setPlanOpen(true);
    openGenerator({ seed: idea.brief, autoSend: true });
  };
  const ourJobs = activeRole === 'admin' ? jobs : jobs.filter((j) => j.businessId === recruiterBusiness?.id);

  // Until it's known who's looking and the app is on their side, the menu shows only the logo, so a page load never
  // flashes the signed-out, candidate or business menu before the right one
  const [roleSettledFor, setRoleSettledFor] = useState<string | null>(null);
  // A signed-in account sees its own side of Corprax; the Corprax team keeps the view switcher
  // Once it's known who's looking, the address is checked against their side: another side's page sends them to their own
  useEffect(() => {
    if (firebaseEnabled && (accountLoading || side.status === 'checking')) return;
    const role: UserRole = !firebaseEnabled
      ? activeRole
      : !account
      ? 'candidate'
      : accountRole === 'recruiter'
      ? 'recruiter'
      : // On the candidate site the Corprax team are candidates too
      account.role === 'admin' && onHireHost
      ? 'candidate'
      : account.role === 'admin' && adminViewHere(account.uid)
      ? adminViewHere(account.uid)!
      : account.role === 'admin'
      ? // The Corprax team have a candidate profile too: a candidate-only page (Work mode opened in a new tab, their
        // profile) opens in the candidate view, not the business one
        // (a landing page isn't one: signing in there opens their company home, user 2026-12-14)
        window.location.pathname !== '/' && !isBusinessLandingUrl() && !isSeekersLandingUrl() && !SIDE_TABS.staff.includes(tabFromUrl('candidate')) && SIDE_TABS.candidate.includes(tabFromUrl('candidate'))
        ? 'candidate'
        : 'admin'
      : 'candidate';
    // A company on the candidate site: off to the main site, without drawing the company side here
    if (onHireHost && role === 'recruiter') return;
    if (role !== activeRole) handleRoleChange(role);
    else syncPagesFromUrl();
    setRoleSettledFor(user?.uid ?? '');
  }, [accountLoading, account?.role, user?.uid, side.status]);
  // The Corprax team's view (company or candidate) is kept per tab, so a refresh stays on it (user, 2026-12-30)
  useEffect(() => {
    if (firebaseEnabled && account?.role === 'admin' && !accountLoading && roleSettledFor === account.uid) keepAdminView(account.uid, activeRole);
  }, [activeRole, account?.uid, account?.role, accountLoading, roleSettledFor]);
  const expectedRole: UserRole = accountRole === 'recruiter' ? 'recruiter' : account?.role === 'admin' ? (onHireHost ? 'candidate' : 'admin') : 'candidate';
  const navPending =
    firebaseEnabled &&
    (accountLoading ||
      side.status === 'checking' ||
      roleSettledFor !== (user?.uid ?? '') ||
      (!!user && (!account || (account.role !== 'admin' && expectedRole !== activeRole))));
  // A page or tab switch that lands on the other side (company or candidate) is put right at once, rather than
  // leaving the loading screen up until the next sign-in (user, 2026-12-12)
  useEffect(() => {
    if (!firebaseEnabled || accountLoading || !account || account.role === 'admin' || roleSettledFor !== (user?.uid ?? '')) return;
    if (onHireHost && expectedRole === 'recruiter') return;
    if (expectedRole !== activeRole) handleRoleChange(expectedRole);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeRole, expectedRole, roleSettledFor, accountLoading]);

  // A candidate account's profile and progress come from their account, so they follow them to any device. Until
  // it has loaded, nothing is saved back (a blank profile mustn't overwrite theirs); saving stays off if it can't load
  const [profileSync, setProfileSync] = useState<{ uid: string; canSave: boolean } | null>(null);
  const candidateAccountUid =
    // The Corprax team have a candidate profile of their own too, for the candidate view
    firebaseEnabled && user?.emailVerified && (account?.role === 'candidate' || account?.role === 'admin') && account.status === 'active' ? account.uid : null;
  useEffect(() => {
    if (!candidateAccountUid || !account) return;
    let cancelled = false;
    loadProfile(candidateAccountUid)
      .then((saved) => {
        if (cancelled) return;
        // Progress made in this browser before it was saved to their account is kept
        const local = candidateRef.current.id === candidateAccountUid ? candidateRef.current : null;
        const mine = saved ?? local ?? profileFor(account);
        setCandidate({ ...mine, name: account.name, email: account.email, avatarUrl: mine.photo || initialsAvatar(account.name) });
        setProfileSync({ uid: candidateAccountUid, canSave: true });
      })
      .catch((err) => {
        if (cancelled) return;
        console.error('Loading profile failed', err);
        if (candidateRef.current.id !== candidateAccountUid) setCandidate(profileFor(account));
        setProfileSync({ uid: candidateAccountUid, canSave: false });
        showToast("Couldn't load your saved progress. Refresh to try again; changes made now won't be saved.");
      });
    return () => {
      cancelled = true;
    };
  }, [candidateAccountUid]);

  // A changed email (confirmed from the link Account settings sent) is copied onto their account
  useEffect(() => {
    if (!user?.email || !user.emailVerified || !account || account.email === user.email) return;
    syncAccountEmail(account.uid, user.email).catch((err) => console.error("Couldn't update the account's email", err));
  }, [user?.email, account?.email]);

  // Their name follows the account
  useEffect(() => {
    if (!account || candidate.id !== account.uid || candidate.name === account.name) return;
    setCandidate((prev) => ({ ...prev, name: account.name, avatarUrl: prev.photo || initialsAvatar(account.name) }));
  }, [account?.name]);

  // The job they said they're after at sign-up goes on their profile once it's loaded (saving follows), and a job they
  // pick later on Home or their profile replaces it
  useEffect(() => {
    if (activeRole !== 'candidate' || isVisitor) return;
    if (firebaseEnabled && profileSync?.uid !== candidate.id) return;
    const role = takeSignUpRole();
    if (role) setCandidate((prev) => ({ ...prev, targetRole: role }));
  }, [candidate.id, profileSync?.uid, activeRole, isVisitor]);
  // A test taken before signing up goes on the new profile once it has loaded (once, and not inside the retake gap)
  useEffect(() => {
    if (activeRole !== 'candidate' || isVisitor) return;
    if (firebaseEnabled && profileSync?.uid !== candidate.id) return;
    const waiting = peekGuestResult();
    const test = waiting && tests.find((t) => t.id === waiting.testId);
    if (!waiting || !test) return;
    // From a company's link: the result is that company's too, once its company has loaded
    if (waiting.ref && !businesses.length) return;
    const referredBy = businesses.find((b) => b.id === waiting.ref)?.id;
    takeGuestResult();
    if (candidate.testResults.some((r) => r.testId === test.id) || nextAttemptAt(candidate, test.id)) return;
    setCandidate((prev) => ({
      ...addTestResult(prev, test, {
        testId: test.id,
        score: waiting.score,
        completedAt: waiting.completedTime.slice(0, 10),
        completedTime: waiting.completedTime,
        durationSeconds: waiting.durationSeconds,
        ...(referredBy && { referredBy }),
        ...(waiting.integrity && { integrity: waiting.integrity }),
        ...(waiting.breakdown && { breakdown: waiting.breakdown }),
      }),
      ...(referredBy && !prev.testReferrals?.some((r) => r.testId === test.id && r.businessId === referredBy) && { testReferrals: [...(prev.testReferrals ?? []), { testId: test.id, businessId: referredBy, at: today() }] }),
      testStarts: [...(prev.testStarts ?? []), { testId: test.id, startedAt: waiting.startedAt, sawAll: true, ...(waiting.privacy && { privacy: waiting.privacy }) }],
    }));
    // The answers behind it, as for any test taken on their own: only they can read them until they apply with it
    if (waiting.answers?.length)
      saveSubmission({
        id: `${test.id}__${candidate.id}__${Date.parse(waiting.completedTime)}`,
        candidateId: candidate.id,
        candidateName: candidate.name,
        businessId: referredBy ?? ownBusinessId(candidate.id),
        testId: test.id,
        testTitle: test.title,
        score: waiting.score,
        ...(isJobSim(test) && { aiAssistant: false }),
        completedAt: waiting.completedTime,
        answers: waiting.answers,
      }).catch((err) => console.error("Couldn't keep the answers", err));
    setGuestDone(waiting);
  }, [candidate.id, profileSync?.uid, activeRole, isVisitor, tests.length, businesses.length]);
  useEffect(() => {
    const picked = (e: Event) => {
      if (roleRef.current !== 'candidate') return;
      const role = (e as CustomEvent<TestRole>).detail;
      setCandidate((prev) => (prev.targetRole === role ? prev : { ...prev, targetRole: role }));
    };
    window.addEventListener('praxa-path-change', picked);
    return () => window.removeEventListener('praxa-path-change', picked);
  }, []);

  // Saving to their account, a moment after the last change
  const lastSavedProfile = useRef('');
  useEffect(() => {
    if (!profileSync?.canSave || candidate.id !== profileSync.uid) return;
    const json = JSON.stringify(candidate);
    if (json === lastSavedProfile.current) return;
    const timer = setTimeout(() => {
      saveProfile(candidate)
        // Refused: the sign-in token may be out of date (e.g. it predates verifying the email). Refresh it, try once more
        .catch(async (err) => {
          if ((err as { code?: string })?.code !== 'permission-denied' || !user) throw err;
          await user.getIdToken(true);
          return saveProfile(candidate);
        })
        .then(() => (lastSavedProfile.current = json))
        .catch(async (err) => {
          console.error('Saving profile failed', err);
          // Say why, so a problem can be told apart from a bad connection
          const code = (err as { code?: string })?.code ?? '';
          const msg = String((err as Error)?.message ?? '');
          const claims = code === 'permission-denied' && user ? (await user.getIdTokenResult().catch(() => null))?.claims : null;
          showToast(
            code === 'permission-denied'
              ? `Couldn't save your profile: the database refused it (account: ${account?.role ?? 'none'}, profile role: ${candidate.role}, email verified: ${claims?.email_verified === true ? 'yes' : 'no'}, signed in as ${user?.uid === candidate.id ? 'this profile' : 'someone else'}). Send this to the Corprax team.`
              : /maximum size|exceeds|too large/i.test(msg) || code === 'invalid-argument'
              ? "Couldn't save your profile: it's too large. Try a smaller photo."
              : `Couldn't save your profile (${code || 'connection'}). Check your connection and try again.`,
            10000
          );
        });
    }, 800);
    return () => clearTimeout(timer);
  }, [candidate, profileSync]);

  // Signed out, nothing of theirs is left on screen
  useEffect(() => {
    if (!firebaseEnabled || accountLoading || user) return;
    setProfileSync(null);
    lastSavedProfile.current = '';
    if (candidateRef.current.id !== VISITOR.id) setCandidate(VISITOR);
  }, [user, accountLoading]);

  // Hire is the default landing (user, 2026-12-07): a visitor at the bare address gets the Hire page; the job seekers'
  // landing is at /#/jobseekers
  useEffect(() => {
    if (!firebaseEnabled || accountLoading || user) return;
    if (window.location.pathname === '/' && !window.location.search && !window.location.hash) !onHireHost && navigateTo(BUSINESS_LANDING, true);
  }, [user, accountLoading, hiringHome, currentTab]);

  // Anyone who signed up or in from a landing page (the companies' one on corprax.app, or the job seekers') goes
  // straight to their own home, not a page selling Corprax (user, 2026-12-12; companies and the Corprax team too,
  // 2026-12-14): candidates their feed, companies their company home
  useEffect(() => {
    if (!firebaseEnabled || accountLoading || !user || !account || roleSettledFor !== user.uid) return;
    if (!hiringHome && !isSeekersLandingUrl()) return;
    if (activeRole === 'candidate') navigateTo('/', true);
    else goToTab(sideHome(activeRole), true);
  }, [user?.uid, account?.role, accountLoading, hiringHome, href, activeRole, roleSettledFor]);

  // Candidate pages live on hire.corprax.app and company pages on the main site: each address goes to its own site
  useEffect(() => {
    if (!firebaseEnabled || accountLoading || (user && !account)) return;
    sendToOwnSite(!user ? 'visitor' : account!.role === 'recruiter' || (account!.role === 'admin' && !onHireHost) ? 'company' : 'candidate');
  }, [user, account?.role, accountLoading, href]);

  // Where they've applied is kept with each application; it comes back with them on any device
  const ownApplications = cloud?.profiles.find((p) => p.id === candidate.id);
  useEffect(() => {
    if (!isCandidateAccount || !ownApplications) return;
    setCandidate((prev) => {
      const appliedJobIds = [...new Set([...(prev.appliedJobIds ?? []), ...ownApplications.appliedJobIds])];
      const applicationProfiles = { ...ownApplications.applicationProfiles, ...prev.applicationProfiles };
      return appliedJobIds.length === prev.appliedJobIds?.length && Object.keys(applicationProfiles).length === Object.keys(prev.applicationProfiles ?? {}).length
        ? prev
        : { ...prev, appliedJobIds, applicationProfiles };
    });
  }, [isCandidateAccount, JSON.stringify(ownApplications?.appliedJobIds)]);

  // Jobs whose tests were emailed to them before they had an account: they're on the job now, and told about it
  const claimedEmailInvites = useRef(new Set<string>());
  useEffect(() => {
    if (!isCandidateAccount || !cloud) return;
    const jobIds = cloud.emailedJobIds.filter(
      (id) => !claimedEmailInvites.current.has(id) && cloud.jobs.find((j) => j.id === id && !j.invitations.some((i) => i.candidateId === candidate.id))
    );
    if (!jobIds.length) return;
    jobIds.forEach((id) => {
      claimedEmailInvites.current.add(id);
      updateInvitation(id, candidate.id, { via: 'email' });
    });
    notifyInvited(jobIds[0], [candidate.id]);
    jobIds.slice(1).forEach((id) => notifyInvited(id, [candidate.id]));
  }, [isCandidateAccount, cloud?.emailedJobIds.join(), cloud?.jobs.length]);

  // Before a signed-in person can use Corprax: verifying their email, and for companies, being let in
  const accountGate =
    firebaseEnabled &&
    (accountLoading ||
      // Signed in, but the app hasn't switched to their side yet: wait, rather than show the other side's page
      (navPending && !!account) ||
      !cloud ||
      (candidateAccountUid && profileSync?.uid !== candidateAccountUid) ||
      (user?.emailVerified && account?.role === 'recruiter' && account.status === 'active' && company?.status !== 'active')) ? (
      <LoadingScreen
        failed={accountFailed}
        waitingOn={[
          accountLoading && 'account',
          navPending && !!account && 'switching side',
          !cloud && 'data',
          candidateAccountUid && profileSync?.uid !== candidateAccountUid && 'profile',
          account?.role === 'recruiter' && company?.status !== 'active' && 'company',
        ].filter((x): x is string => !!x)}
      />
    ) : firebaseEnabled && user && (!user.emailVerified || !account || account.status !== 'active') ? (
      <AccountGate user={user} account={account} company={company} />
    ) : null;
  // The Corprax team tries any test straight away: no intro, retake gap, attempt or saving (TestRunner's instant run)
  const isPraxaAdmin = account?.role === 'admin' || (!firebaseEnabled && activeRole === 'admin');
  // Chats link straight into Work for the Corprax team and companies it's opened for
  setRouteAdmin(isPraxaAdmin || !!company?.workBeta);
  // Workspaces are in beta: only the Corprax team sees them
  const workspacesOn = WORKSPACES_OPEN || isPraxaAdmin;
  // Work is closed to everyone but the Corprax team: they see the coming-soon page there
  // (and to companies the Corprax team opened it for, workBeta)
  const workLocked = !WORK_OPEN && !isPraxaAdmin && !company?.workBeta;
  workLockedRef.current = workLocked;
  // ...except its CRM, open to every company
  const workCrmOnly = workLocked && WORK_CRM_OPEN;
  const workClosedHere = workLocked && activeRole !== 'candidate' && isWorkTab(currentTab) && !openInClosedWork(currentTab);
  // Home's way to their team: the workspace in a new tab, or (in beta) the team page here
  const openWork = () => (openWorkOnMain() ? undefined : memberWorkOn ? window.open('/work/', '_blank', 'noopener') : goToTab('work'));
  // Companies' Project manager (projects and CRM) is open to every company since 2026-12-02; candidates' Work mode
  // stays in beta
  // The Corprax team's runs skip the intro, so full screen is asked for on the click that starts them
  const runAsAdmin = (test: AssessmentTest) => {
    if (fullscreenEnabled() && !fullscreenElement()) requestFullscreen().catch(() => {});
    setAdminRun(test);
  };
  // Why someone signed out needs an account before this test, or null when it's theirs to take now: on the candidate site
  // the first one needs none, a job simulation or a company's link included (user, 2026-12-30)
  const whyNoGuest = (test: AssessmentTest): string | null =>
    !isPublic(test) && !refFromHash() ? 'Create a free account to take this test. You come straight back here.' : whyAccount(test);
  const [guestDone, setGuestDone] = useState<GuestResult | null>(null);
  // Finished before signing up and waiting for their account: shown wherever they go until then
  const guestWaiting = isVisitor && !accountLoading ? peekGuestResult() : null;
  const joinForFeedback = () => setAuthDialog({ mode: 'sign-up', role: 'candidate', reason: 'Create a free account to see your feedback and put your result on your profile.' });
  const startTest = (test: AssessmentTest) =>
    isVisitor && accountLoading
      ? showToast('One moment, still loading. Try again in a second.')
      : isVisitor && onHireHost && !whyNoGuest(test)
      ? setActiveTest(forGuest(test))
      : isPraxaAdmin
      ? runAsAdmin(test)
      : activeRole !== 'candidate'
      ? setTrialTest({ test })
      : // On corprax.app (the company site) a visitor pressing Start is a company trying it: a company account comes first
        requireAccount(onHireHost ? whyNoGuest(test) ?? 'Create a free account to take this test.' : 'Create a free company account to try this test and send it to candidates.', () => {
          // A library test can be taken again once the retake gap has passed since the last start
          const next = isPublic(test) ? nextAttemptAt(candidate, test.id) : null;
          if (next) return showToast(`You can take "${test.title}" again from ${next.toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}. Each library test can be taken once every ${RETAKE_DAYS} days.`);
          setActiveTest(test);
        }, onHireHost ? 'candidate' : 'recruiter');
  // Pressing Begin on a library test is an attempt, finished or not
  const recordTestStart = (test: AssessmentTest, privacy: PrivacyAgreement) =>
    setCandidate((prev) => ({ ...prev, testStarts: [...(prev.testStarts ?? []), { testId: test.id, startedAt: new Date().toISOString(), sawAll: false, privacy }] }));
  // They've opened every question of the test they're on: leaving now locks it for the retake gap
  const recordSawAll = (test: AssessmentTest) =>
    setCandidate((prev) => {
      const starts = [...(prev.testStarts ?? [])];
      const i = starts.map((s) => s.testId).lastIndexOf(test.id);
      if (i < 0 || starts[i].sawAll) return prev;
      starts[i] = { ...starts[i], sawAll: true };
      return { ...prev, testStarts: starts };
    });
  // Where a score would place them on a library test's board, against everyone else's best
  const rankFor = (testId: string, score: number) => {
    const others = getLeaderboard(testId, allCandidates.filter((c) => c.id !== candidate.id));
    return { rank: others.filter((e) => e.score > score).length + 1, of: others.length + 1 };
  };

  const showToast = (message: string, ms = 4000) => {
    setToast(message);
    setTimeout(() => setToast(null), ms);
  };

  // Back from paying for AI credit (Stripe opened in its own tab): the payment is confirmed and credited, and the
  // company told it can go back to the tab it was working in. Once signed in, since the credit is the company's
  const creditReturn = useRef(new URLSearchParams(window.location.search));
  useEffect(() => {
    const params = creditReturn.current;
    const status = params.get('credits');
    if (!status || (firebaseEnabled && !user)) return;
    creditReturn.current = new URLSearchParams();
    const url = new URL(window.location.href);
    url.searchParams.delete('credits');
    url.searchParams.delete('session_id');
    window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
    const sessionId = params.get('session_id');
    if (status !== 'paid' || !sessionId) return showToast('Payment cancelled. Nothing was charged.');
    confirmTopUp(sessionId).then((c) =>
      showToast(
        c.error ? c.error : c.added ? `${creditsText(c.added)} added. Close this tab and carry on where you were.` : "Your payment is still going through. It'll show in a minute.",
        10000
      )
    );
  }, [user?.uid]);
  // The congratulations screen after paying: the plan bought (or 'paid' when it isn't known)
  const [celebrate, setCelebrate] = useState<PlanId | 'paid' | null>(null);
  // Back from paying for a plan or a job pass (also in its own tab): the plan is read again from Stripe
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const status = params.get('billing');
    if (!status || (firebaseEnabled && !user)) return;
    const url = new URL(window.location.href);
    url.searchParams.delete('billing');
    url.searchParams.delete('plan');
    window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
    planAccess.refresh();
    if (status === 'paid') setCelebrate((params.get('plan') as PlanId) || 'paid');
    else if (status === 'cancelled') showToast('Payment cancelled. Nothing was charged.');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.uid]);

  const goToTab = (tab: AppTab, replace = false) => {
    // A team member's Work is on corprax.app, not the candidate site
    if (tab === 'work' && openWorkOnMain()) return;
    const path = TAB_PATHS[tab];
    navigateTo(tab === 'home' ? '/' + window.location.search : path, replace);
    setCurrentTab(tab);
  };
  // Chats deep in a page open another part of Corprax with openTab (src/lib/crossRoute.ts): a tab, or "action:…" for a
  // pop-up (the setters are read when it fires, after this render has set them all up)
  const goToTabRef = useRef<(to: string) => void>(() => {});
  goToTabRef.current = (to: string) => {
    if (!to.startsWith('action:')) return goToTab(to as AppTab);
    const action = to.slice(7);
    if (action === 'plans') return setPlansOpen(true);
    if (action === 'delete') return account && account.role !== 'admin' ? setDeleteAccountOpen(true) : undefined;
    if (action === 'settings') return setAccountSettingsOpen('account');
    if (action === 'signout') {
      signOut();
      return goToTab('home');
    }
    if (action === 'company' && recruiterBusiness && company?.ownerUid === account?.uid) return setAccountSettingsOpen('company');
    setStaffProfileOpen(true);
  };
  useEffect(() => {
    const go = (e: Event) => goToTabRef.current((e as CustomEvent<string>).detail);
    window.addEventListener(GO_EVENT, go);
    return () => window.removeEventListener(GO_EVENT, go);
  }, []);

  // Signed out, there's no job board: the jobs list sends them home (a job's own link still opens). Tests they can
  // browse, every list and test page, but starting one asks them to sign up first (startTest; user, 2026-12-08), except a first skills test on the candidate site (2026-12-30)
  useEffect(() => {
    // Not while the sign-in is still being read: a signed-in refresh on Jobs would be sent home
    if (!isVisitor || accountLoading) return;
    if (currentTab === 'jobs' && !jobPageId) goToTab('home', true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isVisitor, accountLoading, currentTab, jobPageId, testPageId]);

  // One of a company's jobs, or the list of them
  // Companies open a candidate's profile as a page of its own; candidates see each other's in a pop-up
  const openPerson = (personId: string) => {
    if (roleRef.current === 'candidate') return setProfilePersonId(personId);
    navigateTo(`/business/candidates/${encodeURIComponent(personId)}/`);
  };
  // A company opening a candidate from one of its jobs or a leaderboard: their profile pops up over the page, with why
  // they fit that job first
  const [profilePopup, setProfilePopup] = useState<{ personId: string; jobId?: string } | null>(null);
  // A name on a leaderboard opens their profile in a pop-up (user, 2026-12-12): a company's full view of a candidate, or
  // the profile card candidates and visitors see
  const openOnBoard = (personId: string, jobId?: string) => (activeRole !== 'candidate' && !isVisitor ? openPersonFor(personId, jobId) : setProfilePersonId(personId));
  const openPersonFor = (personId: string, jobId?: string) => {
    if (roleRef.current === 'candidate') return setProfilePersonId(personId);
    setProfilePopup({ personId, jobId });
  };
  // Back to wherever they opened it from, or to Candidates from a shared link
  const closeCandidatePage = () => backOr(() => navigateTo(TAB_PATHS['business-candidates']));

  const openBusinessJob = (jobId: string | null) => {
    navigateTo(jobId ? `/business/jobs/${encodeURIComponent(jobId)}/` : TAB_PATHS['business-jobs']);
    window.scrollTo(0, 0);
  };

  // The role a test was made for, to title a job posted for it: "Data Analyst" from "Data Analyst Job Simulation: A Day at…"
const roleOfTest = (test?: AssessmentTest) => (test ? /^(.+?) Job Simulation\b/.exec(test.title)?.[1]?.trim() ?? test.roles?.[0] ?? '' : '');

  // Sending a test to candidates: candidates take tests through a job, so it goes through the job it's already on (its
  // sharing opens), or a new job is posted with it ticked and its title filled in, and its sharing opens once posted
  const sendTest = (testId: string) => {
    const job = ourJobs.find((j) => j.testIds.includes(testId));
    if (job) {
      setShareJobId(job.id);
      openBusinessJob(job.id);
    } else {
      // Not on a job yet: add it to one of theirs, or create a job with it (user, 2026-12-12)
      setAttachTestId(testId);
    }
  };
  const [attachTestId, setAttachTestId] = useState<string | null>(null);

  // From the home chat, once a test is made: add it to a job (a new one is filled in from the job description pasted in
  // the chat), or send it on its own by link
  const addTestToJob = (testId: string) => {
    if (ourJobs.some((j) => j.testIds.includes(testId))) return sendTest(testId);
    if (ourJobs.length) return setAttachTestId(testId);
    const ad = advisorTurns.find((t) => t.role === 'user' && t.text.trim().length >= 250)?.text.trim();
    if (ad) setPlanJobAd({ title: readJobAd(ad).title, description: ad });
    setJobForSend(true);
    setPlanJobTests([testId]);
  };
  // A link to the test on its own: results come back to the company (refFromHash), no job needed
  const copyTestLink = (testId: string) => {
    if (!recruiterBusiness) return;
    // Job simulations only go out through a job (user, 2026-12-12)
    const t = tests.find((x) => x.id === testId);
    if (t && isJobSim(t)) return sendTest(testId);
    const link = `${candidateOrigin()}${testPathOf(testId)}?ref=${encodeURIComponent(recruiterBusiness.id)}`;
    navigator.clipboard?.writeText(link).then(
      () => showToast('Link copied. Anyone who takes the test from it appears in your Candidates with their results.', 6000),
      () => showToast(link, 10000)
    );
  };

  const openTestPage = (testId: string) => {
    navigateTo(testPathOf(testId));
    window.scrollTo(0, 0);
  };

  // A course opened from Upskill keeps that tab, so back returns there
  const openCoursePage = (courseId: string) => {
    const course = COURSES.find((c) => c.id === courseId);
    navigateTo(course ? coursePath(course) : '/learn/');
    window.scrollTo(0, 0);
  };
  const trainTeam = () => {
    navigateTo(BUSINESS_LANDING);
    window.scrollTo(0, 0);
  };

  const openJobPage = (jobId: string) => {
    const job = jobs.find((j) => j.id === jobId);
    navigateTo(job ? jobPath(job) : `/jobs/${encodeURIComponent(jobId)}/`);
    window.scrollTo(0, 0);
  };

  // Sending a job's tests to people on Corprax emails them at their login address, puts the job on their Home and notifies them
  // A closed job sends to no one new, or it would be an open job the plan doesn't count
  const closedToInvites = (jobId: string) => {
    const job = allJobs.find((j) => j.id === jobId);
    if (!job || !isClosedJob(job)) return false;
    showToast(`${job.title} is closed. Reopen it to send it to anyone.`);
    return true;
  };
  const handleInviteToJob = (jobId: string, candidateIds: string[]) => {
    if (closedToInvites(jobId)) return;
    const emailOf = (id: string) => allCandidates.find((c) => c.id === id)?.email || undefined;
    setJobs((prev) =>
      prev.map((j) =>
        j.id === jobId
          ? {
              ...j,
              invitations: [
                ...j.invitations,
                ...candidateIds.map((candidateId) => ({ candidateId, invitedAt: today(), via: 'invite' as const, emailedTo: emailOf(candidateId) })),
              ],
            }
          : j
      )
    );
    notifyInvited(jobId, candidateIds);
  };

  // From the hiring chat's candidates: a job's tests, or a job simulation or test on its own, to one person or many.
  // Everything goes through a job, so results come back to it: a simulation or test already on an open job is sent as
  // that job; otherwise an invite-only job is made for it (off the job board), and they're invited to that
  const sendToCandidates = (target: string, candidateIds: string[]) => {
    const who = candidateIds.length === 1 ? allCandidates.find((c) => c.id === candidateIds[0])?.name ?? 'them' : `${candidateIds.length} candidates`;
    const invite = (job: JobPosting) => {
      const fresh = candidateIds.filter((id) => !job.invitations.some((i) => i.candidateId === id));
      if (fresh.length) handleInviteToJob(job.id, fresh);
      showToast(fresh.length ? `Sent ${job.title} to ${who}. They'll see it when they next sign in.` : `${who} already had ${job.title}.`);
    };
    if (target.startsWith('job:')) {
      const job = ourJobs.find((j) => j.id === target.slice(4));
      if (job) invite(job);
      return;
    }
    // One test (test:<id>) or several sent together (tests:<id>,<id>)
    const testIds = target.slice(target.indexOf(':') + 1).split(',').filter((id) => tests.some((t) => t.id === id));
    const test = tests.find((t) => t.id === testIds[0]);
    if (!test || !recruiterBusiness || activeRole !== 'recruiter') return;
    const same = (a: string[], b: string[]) => a.length === b.length && a.every((id) => b.includes(id));
    const onJob = ourJobs.find((j) => j.status === 'active' && (testIds.length === 1 ? j.testIds.includes(testIds[0]) : same(j.testIds, testIds)));
    if (onJob) return invite(onJob);
    if (jobLimitHit() || libraryJobSimHit(testIds)) return;
    const what = testIds.length === 1 ? test.title : `${testIds.length} tests and simulations`;
    const emailOf = (id: string) => allCandidates.find((c) => c.id === id)?.email || undefined;
    const job: JobPosting = {
      id: `job-${Date.now()}`,
      title: (test.roles?.[0] ?? test.title) + (testIds.length > 1 ? ` (${testIds.length} tests)` : ''),
      companyName: recruiterBusiness.name,
      companyLogo: recruiterBusiness.logo,
      businessId: recruiterBusiness.id,
      postedBy: 'company',
      location: recruiterBusiness.headquarters || 'Remote',
      workType: 'Remote',
      salaryRange: '',
      description: test.description,
      department: test.category,
      postedDate: today(),
      requirements: [],
      testIds,
      testsRequired: true,
      maxAttempts: 1,
      invitations: [],
      applicantCount: 0,
      status: 'active',
      visibility: 'invite',
    };
    // The job is saved first: the rules let a company invite people only to a job that's already its own
    Promise.resolve(handleCreateJob(job)).then(() => {
      const invitations = candidateIds.map((candidateId) => ({ candidateId, invitedAt: today(), via: 'invite' as const, emailedTo: emailOf(candidateId) }));
      setJobs((prev) => {
        const base = prev.find((j) => j.id === job.id) ?? job;
        return [...prev.filter((j) => j.id !== job.id), { ...base, invitations: [...base.invitations, ...invitations] }];
      });
      notifyInvited(job.id, candidateIds);
      showToast(`Sent ${what} to ${who}, as an invite-only job you'll find under Jobs. They'll see it when they next sign in.`, 6000);
    });
  };

  // From a candidate's profile: one of a job's tests or simulations they haven't done, sent to them again
  const remindJobTest = (jobId: string, testId: string, personId: string) => {
    const job = ourJobs.find((j) => j.id === jobId);
    const test = tests.find((t) => t.id === testId);
    if (!job || closedToInvites(jobId)) return;
    if (!job.invitations.some((i) => i.candidateId === personId)) handleInviteToJob(job.id, [personId]);
    else notifyInvited(job.id, [personId]);
    const name = allCandidates.find((c) => c.id === personId)?.name.split(' ')[0] ?? 'them';
    showToast(`Sent ${test?.title ?? 'the test'} to ${name}. They'll see it in their notifications and on their home.`);
  };

  // Emailing the link: people with a Corprax account are tracked from now, the rest once they sign up
  const handleEmailJob = (jobId: string, emails: string[]) => {
    const job = jobs.find((j) => j.id === jobId);
    if (!job || closedToInvites(jobId)) return;
    const already = new Set(job.invitations.map((i) => i.candidateId));
    const withAccounts = allCandidates.filter((c) => emails.includes(c.email.toLowerCase()) && !already.has(c.id)).map((c) => c.id);
    setJobs((prev) =>
      prev.map((j) =>
        j.id === jobId
          ? {
              ...j,
              invitedEmails: [...new Set([...(j.invitedEmails ?? []), ...emails])],
              invitations: [...j.invitations, ...withAccounts.map((candidateId) => ({ candidateId, invitedAt: today(), via: 'email' as const }))],
            }
          : j
      )
    );
    notifyInvited(jobId, withAccounts);
  };

  const notifyInvited = (jobId: string, candidateIds: string[]) => {
    const now = new Date();
    setNotifications((prev) => [
      ...candidateIds.map((userId, i) => ({
        id: `note-${now.getTime()}-${i}`,
        userId,
        kind: 'job-invite' as const,
        jobId,
        createdAt: now.toISOString(),
        read: false,
      })),
      ...prev,
    ]);
  };

  const openNotification = (id: string) => {
    // Work a team sent: My work on that company's side, where it's started (user, 2026-12-18)
    const sent = id.startsWith('team:') ? myAssignments.find((a) => `team:${a.id}` === id) : undefined;
    if (sent && firebaseEnabled) {
      if (onHireHost) return void (window.location.href = `${sideAddress(sent.memberId)}&sidetab=my-work`);
      sideTabOnce = 'business-mywork';
      if (side.memberId === sent.memberId) return goToTab('business-mywork');
      return pickSide(sent.memberId);
    }
    // A team invitation: answered from the home page
    if (id.startsWith('team:')) {
      goToTab('home');
      window.scrollTo(0, 0);
      return;
    }
    const note = notifications.find((n) => n.id === id);
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
    if (note) openJobPage(note.jobId);
  };

  // A company from search: the Companies page, filtered to it
  const openCompany = (businessId: string) => {
    setCompaniesQuery(businesses.find((b) => b.id === businessId)?.name ?? '');
    goToTab('companies');
    window.scrollTo(0, 0);
  };

  const toggleFollow = (id: string) =>
    setSocial((prev) => ({
      ...prev,
      following: prev.following.includes(id) ? prev.following.filter((f) => f !== id) : [...prev.following, id],
    }));

  // Switch between the candidate, business and Corprax team views
  // A page the new side has stays open, so signing in or refreshing keeps your place; otherwise its first page
  const handleRoleChange = (nextRole: UserRole) => {
    setActiveRole(nextRole);
    roleRef.current = nextRole;
    const here = tabFromUrl(nextRole, currentTabRef.current);
    const onPage = window.location.pathname !== '/' || window.location.hash;
    if (onPage && SIDE_TABS[sideOf(nextRole)].includes(here)) syncPagesFromUrl();
    else goToTab(sideHome(nextRole), true);
  };
  // The business and Corprax team views share the same pages
  const staffUser = activeRole === 'admin' ? { ...PRAXA_TEAM, ...(account?.photo && { avatarUrl: account.photo }) } : recruiter;
  // Affiliates get their portal in the account menu (src/lib/affiliates.ts)
  const [isAffiliate, setIsAffiliate] = useState(false);
  useEffect(() => {
    if (!AFFILIATES_OPEN || !firebaseEnabled || !user) return setIsAffiliate(false);
    return watchAffiliate(user.uid, (a) => setIsAffiliate(!!a));
  }, [user?.uid]);
  // The company profile (Company profile in the account menu), and the company's info editor opened from it
  const [staffProfileOpen, setStaffProfileOpen] = useState(false);
  const [deleteAccountOpen, setDeleteAccountOpen] = useState(false);
  const [accountSettingsOpen, setAccountSettingsOpen] = useState<false | SettingsTab>(false);
  // Hire's pages, closed to someone without Hire access: they're taken to Work and told how to get it
  const hireLocked = activeRole === 'recruiter' && myHire === false;
  const onHirePage = (['business-home', 'business-jobs', 'business-candidates', 'business-tests'] as AppTab[]).includes(currentTab);
  useEffect(() => {
    if (!hireLocked || !onHirePage) return;
    goToTab('business-work', true);
    const quiet = hireByDefault;
    hireByDefault = false;
    if (!quiet) showToast('Hire is off for you. The owner or an admin can turn it on for you on the Team page.', 7000);
  }, [hireLocked, onHirePage]);
  // The owner's company: people who asked to join and are waiting on them. A count on Team, a toast when one arrives
  const isOwner = !!(company && account && company.ownerUid === account.uid && account.status === 'active');
  const [joinRequests, setJoinRequests] = useState<MemberRequest[]>([]);
  const seenRequests = useRef<Set<string> | null>(null);
  useEffect(() => {
    seenRequests.current = null;
    if (!isOwner || !company) return setJoinRequests([]);
    return watchMemberRequests(company.id, (list) => {
      const waiting = list.filter((r) => r.status === 'pending-approval');
      setJoinRequests(waiting);
      const first = seenRequests.current === null;
      const fresh = waiting.filter((r) => !seenRequests.current?.has(r.uid));
      seenRequests.current = new Set(waiting.map((r) => r.uid));
      if (first ? waiting.length > 0 : fresh.length > 0)
        showToast(
          first
            ? `${waiting.length === 1 ? `${waiting[0].name} is` : `${waiting.length} people are`} waiting to join ${company.name}. See Team.`
            : `${fresh.length === 1 ? fresh[0].name : `${fresh.length} people`} asked to join ${company.name}. See Team.`,
          8000
        );
    });
  }, [isOwner, company?.id]);
  // A part of the CV picked in Settings: the candidate pages open its editor
  const [profilePart, setProfilePart] = useState<ProfilePart | null>(null);
  // Company staff (and the Corprax team) set their own photo from the account menu; it's kept on their account
  const setStaffPhoto = (photo: string | null) => {
    if (!firebaseEnabled || !account) return;
    updateAccountPhoto(account.uid, photo)
      .then(() => showToast(photo ? 'Photo updated.' : 'Photo removed.'))
      .catch(reportCloudError);
  };
  // The company's Team page: on its own and inside the workspace's sidebar
  // The company's people and board savers, shared by the Project manager and Work's home
  const boardMe = () => ({ uid: account?.uid ?? staffUser.id, name: staffUser.name, pic: staffUser.avatarUrl });
  const boardPeople = () => [
    { uid: account?.uid ?? staffUser.id, name: `${staffUser.name} (you)`, pic: staffUser.avatarUrl },
    ...ourTeam
      .filter((m) => m.status === 'active' && m.uid && m.uid !== (account?.uid ?? staffUser.id))
      .map((m) => {
        const p = allCandidates.find((c) => c.id === m.uid);
        return { uid: m.uid!, name: p?.name ?? m.name, pic: p?.avatarUrl };
      }),
  ];
  const saveBoard = (pr: Project) => setProjects((prev) => (prev.some((x) => x.id === pr.id) ? prev.map((x) => (x.id === pr.id ? pr : x)) : [...prev, pr]));
  const saveBoardTask = (t: ProjectTask) => setProjectTasks((prev) => (prev.some((x) => x.id === t.id) ? prev.map((x) => (x.id === t.id ? t : x)) : [...prev, t]));
  const deleteBoardTask = (t: ProjectTask) => setProjectTasks((prev) => prev.filter((x) => x.id !== t.id));
  const teamPageFor = (b: Business) => (
    <TeamPage
      myRole={myWorkRole}
      company={company && firebaseEnabled ? { id: company.id, ownerUid: company.ownerUid, ownerName: company.ownerName ?? 'Owner' } : undefined}
      myUid={account?.uid ?? staffUser.id}
      myName={staffUser.name}
      joinRequests={
        company && ((isOwner && joinRequests.length > 0) || teamRequests.length > 0) ? (
          <TeamRequests company={company} colleagues={isOwner} teamRequests={teamRequests} onTeamDecision={answerTeamRequest} />
        ) : undefined
      }
      business={b}
      team={ourTeam.filter((m) => m.status !== 'requested')}
      assignments={ourAssignments}
      tests={tests}
      // The live site's sample candidates aren't real people, so they can't be invited
      candidates={otherCandidates.filter((c) => !(firebaseEnabled && c.id.startsWith('cand-sample-'))).concat(activeRole === 'recruiter' && !firebaseEnabled ? [candidate] : [])}
      onInviteEmail={(email) => inviteToTeam({ email })}
      onInviteCandidate={(c) => inviteToTeam({ uid: c.id, name: c.name })}
      onRemoveMember={(m) => setTeam((prev) => prev.filter((x) => x.id !== m.id))}
      onAssign={assignWork}
      onUnassign={(a) => setAssignments((prev) => prev.filter((x) => x.id !== a.id))}
      onOpenTest={openTestPage}
      onViewPerson={setProfilePersonId}
      mapSource={mapSource}
      onOpenMap={() => goToTab('business-map')}
      onOpenTraining={(ids) => (setTrainingFor(ids?.length ? ids : null), goToTab('business-training'))}
    />
  );

  // Your own photo, uploaded from your profile (or taken off): saved with your profile like the rest of it
  const setMyPhoto = (photo: string | null) => {
    if (firebaseEnabled && !profileSync?.canSave) {
      showToast("Your profile didn't load, so the photo can't be saved yet. Refresh the page and try again.", 10000);
      return;
    }
    setCandidate((prev) => {
      const { photo: _old, ...rest } = prev;
      return photo ? { ...rest, photo, avatarUrl: photo } : { ...rest, avatarUrl: initialsAvatar(prev.name) };
    });
  };
  // Your own name, from the candidate view: saved on your account, so it follows you everywhere
  const renameMe = (name: string) => {
    const next = name.trim();
    if (!next) return;
    setCandidate((prev) => ({ ...prev, name: next, avatarUrl: prev.photo || initialsAvatar(next) }));
    if (firebaseEnabled && account) {
      updateAccountName(account.uid, next)
        .then(() => showToast('Name saved.'))
        .catch(reportCloudError);
    } else showToast('Name saved.');
  };
  // A company's public details: its owner, or the Corprax team for any company
  const canEditBusiness = (b?: Business) => !!b && (!firebaseEnabled || account?.role === 'admin' || (!!company && company.id === b.id && company.ownerUid === account?.uid));
  // A company takes one of Corprax's tests off its own lists; it stays in Corprax's library for everyone else
  const hiddenTestsOf = (b?: Business) => (b ? [...new Set([...(b.hiddenTests ?? []), ...(hiddenLocal[b.id] ?? [])])] : []);
  const hideTest = (testId: string) => {
    const b = recruiterBusiness;
    if (!b) return;
    const next = [...new Set([...hiddenTestsOf(b), testId])];
    setHiddenLocal((prev) => {
      const all = { ...prev, [b.id]: next };
      try {
        localStorage.setItem('praxa-hidden-tests', JSON.stringify(all));
      } catch {
        /* this browser won't remember it; the company's record still does once the rule is out */
      }
      return all;
    });
    if (firebaseEnabled) setHiddenTests(b.id, next).catch((err) => console.warn("Couldn't save the hidden test on the company's record", err));
    const t = tests.find((x) => x.id === testId);
    showToast(`${t?.title ?? 'That test'} is off your list. It's still in Corprax's library if you want it back.`);
  };

  const editBusiness = (businessId: string, info: BusinessInfo) => {
    const logo = info.logo || initialsAvatar(info.name);
    setBusinessEdits((prev) => ({ ...prev, [businessId]: { ...info, logo } }));
    // Its jobs carry the new name and logo too (candidates may not load the company itself)
    if (allJobs.some((j) => j.businessId === businessId && (j.companyName !== info.name || j.companyLogo !== logo)))
      setJobs((prev) => prev.map((j) => (j.businessId === businessId ? { ...j, companyName: info.name, companyLogo: logo } : j)));
    if (firebaseEnabled) {
      updateCompanyInfo(businessId, {
        name: info.name,
        website: info.websiteUrl,
        logo: info.logo,
        industry: info.industry,
        headquarters: info.headquarters,
        companySize: info.companySize,
        description: info.description,
        techStack: info.techStack,
      })
        .then(() => showToast('Company info saved.'))
        .catch(reportCloudError);
    } else showToast('Company info saved.');
  };

  const handleResetData = () => {
    clearData();
    window.location.reload();
  };

  // When candidate applies for a job
  // Sent with one of their job profiles: by default the one that best covers the job
  const handleApplyJob = (jobId: string, profileId?: string, asNow: User = candidate) => {
    if (candidate.appliedJobIds?.includes(jobId)) return;
    const job = jobs.find((j) => j.id === jobId);
    const sentWith = profileId ?? (job ? bestProfileFor(candidate, job).id : undefined);

    setCandidate((prev) => ({
      ...prev,
      appliedJobIds: [...(prev.appliedJobIds || []), jobId],
      applicationProfiles: sentWith ? { ...prev.applicationProfiles, [jobId]: sentWith } : prev.applicationProfiles,
    }));

    // The answers behind any of the job's tests they did before go with the application
    if (job) shareAnswers(candidate.id, job, jobTestProgress(job, asNow).scores).catch((err) => console.error("Couldn't share earlier answers with the company", err));

    // Increment job applicants count
    if (firebaseEnabled) {
      if (job && viewer) apply(job, viewer.uid, sentWith).catch(reportCloudError);
      return;
    }
    setJobs((prev) =>
      prev.map((j) => (j.id === jobId ? { ...j, applicantCount: j.applicantCount + 1 } : j))
    );
  };

  // Complete a test in the runner
  const handleCompleteTest = (testId: string, finalScore: number, durationSeconds: number, integrity?: IntegrityReport, breakdown?: ResultBreakdown, answers?: AnswerRecord[]) => {
    const completedTest = tests.find((t) => t.id === testId);
    if (!completedTest) return;
    // Taken before signing up: kept here, saved to their profile once they have an account
    if (isVisitor) {
      const now = new Date().toISOString();
      return saveGuestResult({
        testId,
        testTitle: completedTest.title,
        score: finalScore,
        durationSeconds,
        startedAt: new Date(Date.now() - durationSeconds * 1000).toISOString(),
        completedTime: now,
        ...(integrity && { integrity }),
        ...(breakdown && { breakdown }),
        ...(answers?.length && { answers }),
        ...(guestTry()?.testId === testId && { privacy: guestTry()?.privacy }),
        ...(testPageId && refFromHash() && { ref: refFromHash()! }),
      });
    }

    // Taken for a job, or from a company's link to the test: that company gets the result
    const jobAsWas = activeTestJobId ? jobs.find((j) => j.id === activeTestJobId) : undefined;
    // The job's record of this try is marked submitted, so the company no longer sees it as left unfinished
    const finishedAttempts = jobAsWas && withAttemptFinished(jobAsWas.invitations.find((i) => i.candidateId === candidate.id), testId, new Date().toISOString());
    if (jobAsWas && finishedAttempts) updateInvitation(jobAsWas.id, candidate.id, { attempts: finishedAttempts });
    const job = jobAsWas && finishedAttempts ? withInvitation(jobAsWas, candidate.id, { attempts: finishedAttempts }, today()) : jobAsWas;
    const referredBy = job?.businessId ?? candidate.testReferrals?.filter((r) => r.testId === testId).at(-1)?.businessId;
    const updatedCandidate = addTestResult(candidate, completedTest, {
      testId,
      score: finalScore,
      completedAt: today(),
      completedTime: new Date().toISOString(),
      durationSeconds,
      referredBy,
      ...(integrity && { integrity }),
      ...(breakdown && { breakdown }),
    });

    // Taken for a company: it can read the answers behind the score, privately (src/lib/submissions.ts). Taken on their
    // own: only they can, until they apply for a job that has the test
    if (answers?.length) {
      const completedAt = new Date().toISOString();
      saveSubmission({
        id: `${testId}__${candidate.id}__${Date.now()}`,
        candidateId: candidate.id,
        candidateName: candidate.name,
        businessId: referredBy ?? ownBusinessId(candidate.id),
        ...(job && { jobId: job.id }),
        testId,
        testTitle: completedTest.title,
        score: finalScore,
        ...(isJobSim(completedTest) && { aiAssistant: simHasAi(completedTest) }),
        ...(breakdown?.ai && { ai: breakdown.ai }),
        completedAt,
        answers,
      }).catch((err) => console.error("Couldn't keep the answers for the company", err));
    }

    setCandidate(updatedCandidate);

    // Taken for a job: once every one of its tests is done, the application is sent (when the tests are required to
    // apply). No pass mark: the company sees the score
    if (job) {
      const progress = jobTestProgress(job, updatedCandidate);
      const applied = candidate.appliedJobIds?.includes(job.id);
      const scored = CANDIDATE_SCORES
        ? `${progress.total > 1 ? 'You averaged' : 'You scored'} ${progress.score}/100 on ${job.title}'s ${progress.total > 1 ? 'tests' : 'test'}`
        : `${job.title}'s ${progress.total > 1 ? 'tests are' : 'test is'} done`;
      // Invited by the company, finishing its tests is applying too (user, 2026-12-12: step 3 goes green on submitting)
      const invitedHere = job.invitations.some((i) => i.candidateId === candidate.id);
      if (progress.status === 'completed' && (job.testsRequired || invitedHere) && !applied) {
        handleApplyJob(job.id, undefined, updatedCandidate);
        showToast(`${scored}. Your application to ${job.companyName} has been sent with your ${CANDIDATE_SCORES ? 'score' : 'result'}.`);
        // Kept in the bell too, so they have a record of it after the toast has gone
        const at = new Date().toISOString();
        setNotifications((prev) => [
          { id: `note-applied-${job.id}-${Date.now()}`, userId: updatedCandidate.id, kind: 'applied', jobId: job.id, score: progress.score, createdAt: at, read: false },
          ...prev,
        ]);
      } else if (progress.status === 'completed') {
        showToast(`${scored}. ${job.companyName} sees your ${CANDIDATE_SCORES ? 'score' : 'result'}.`);
      } else {
        showToast(`${CANDIDATE_SCORES ? `You scored ${finalScore}/100. ` : ''}${progress.done} of ${progress.total} of ${job.title}'s tests done.`);
      }
      // Submitting goes back to the job's page (user, 2026-12-12)
      if (!jobPageId) openJobPage(job.id);
    } else if (!testPageId) {
      // And a test or job simulation taken on its own, back to its page
      openTestPage(completedTest.id);
    }

    // The runner stays open on the result (saved already); closing it clears these
  };

  // Whose trials these are: the company's, or the Corprax team's
  const trialOwner = activeRole === 'admin' ? PRAXA_TEAM.id : recruiterBusiness?.id;
  const ourTrials = trialOwner ? trials.filter((t) => t.businessId === trialOwner) : [];
  // The team's tries as a candidate's results, so a job seen as a candidate shows the team's scores on its tests
  const trialUser: User = {
    ...VISITOR,
    id: 'company-trial',
    name: staffUser.name,
    testResults: ourTrials.map((t) => ({ testId: t.testId, score: t.score, completedAt: t.completedAt.split('T')[0], durationSeconds: t.durationSeconds })),
  };
  const saveTrial = (testId: string, score: number, durationSeconds: number, jobId?: string) => {
    if (!trialOwner) return showToast('Your score couldn’t be saved until your company is set up.');
    const now = new Date();
    const trial: TrialResult = {
      id: `trial-${now.getTime()}-${Math.random().toString(36).slice(2, 7)}`,
      businessId: trialOwner,
      testId,
      ...(jobId ? { jobId } : {}),
      score,
      completedAt: now.toISOString(),
      durationSeconds,
      takenBy: account?.uid ?? staffUser.id,
      takenByName: staffUser.name,
    };
    if (firebaseEnabled) putTrial(trial, reportCloudError);
    else setLocalTrials((prev) => [trial, ...prev]);
    showToast(`You scored ${score}/100. Saved to your team's trials.`);
  };

  // A company's team: people it invited, and the work it sends them (src/components/TeamPage.tsx)
  const ourTeam = recruiterBusiness ? team.filter((m) => m.businessId === recruiterBusiness.id) : [];
  // Job seekers asking to join the team: answered on the Team page (they stay candidate accounts, with no hiring)
  const teamRequests = canManagePeople(myWorkRole) ? ourTeam.filter((m) => m.status === 'requested') : [];
  const answerTeamRequest = (m: TeamMember, accept: boolean) => {
    setTeam((prev) => prev.map((x) => (x.id === m.id ? { ...x, status: accept ? 'active' : 'declined', ...(accept && { joinedAt: new Date().toISOString() }) } : x)));
    showToast(accept ? `${m.name} is on your team.` : `Declined ${m.name}'s request.`);
  };
  // The Company Map's source: a company's own map (Firestore), a map kept in this browser when there are no accounts,
  // or only the demo (the Corprax team). Kept stable so the map's store isn't rebuilt on every render
  const mapSourceKey = firebaseEnabled
    ? accountRole === 'recruiter' && account?.status === 'active' && company
      ? JSON.stringify([company.id, company.name, account.uid, account.name, company.ownerUid])
      : 'demo'
    : 'local';
  const mapSource = useMemo<MapSource>(() => {
    if (mapSourceKey === 'local') return { kind: 'local', userName: 'You' };
    if (mapSourceKey === 'demo') return { kind: 'demo' };
    const [companyId, companyName, uid, userName, ownerUid] = JSON.parse(mapSourceKey) as string[];
    return { kind: 'company', companyId, companyName, uid, userName, ownerUid };
  }, [mapSourceKey]);
  const [mapColleagueAccounts, setMapColleagueAccounts] = useState<{ uid: string; name: string; email?: string }[] | null>(null);
  useEffect(() => {
    setMapColleagueAccounts(null);
    if (!company?.id) return;
    return watchColleagues(company.id, company.ownerUid, setMapColleagueAccounts);
  }, [company?.id, company?.ownerUid]);
  const mapColleagues = useMemo(() => ourTeam.filter((m) => m.status === 'active').map((m) => ({ name: m.name })), [ourTeam]);
  // The company map keeps one person per team account, and links people to the boards they own tasks on
  // Everyone at the company is one person on the map: you, the owner, business colleagues and job seekers on the team.
  // Held back (undefined) until the colleagues have loaded, so the sync never unlinks someone not loaded yet
  const mapMembersKey = JSON.stringify(
    recruiterBusiness && (!company || mapColleagueAccounts)
      ? [
          ...boardPeople().map((p) => [p.uid, p.name.replace(/ \(you\)$/, ''), ourTeam.find((m) => m.uid === p.uid)?.email ?? allCandidates.find((c) => c.id === p.uid)?.email ?? '']),
          ...(company?.ownerUid ? [[company.ownerUid, company.ownerName ?? 'Owner', '']] : []),
          ...(mapColleagueAccounts ?? []).map((c) => [c.uid, c.name, c.email ?? '']),
        ].filter((x, i, all) => all.findIndex((y) => y[0] === x[0]) === i)
      : null
  );
  const mapMembers = useMemo(() => (JSON.parse(mapMembersKey) as [string, string, string][] | null)?.map(([uid, name, email]) => ({ uid, name, ...(email && { email }) })), [mapMembersKey]);
  const mapOwnersKey = JSON.stringify(
    recruiterBusiness
      ? Object.fromEntries(
          projects
            .filter((pr) => pr.businessId === recruiterBusiness.id)
            .map((pr) => [pr.id, [...new Set(projectTasks.filter((t) => t.projectId === pr.id).flatMap((t) => t.ownerUids))].sort()])
        )
      : {}
  );
  const mapBoards = useMemo(() => (recruiterBusiness ? projects.filter((pr) => pr.businessId === recruiterBusiness.id) : undefined), [projects, recruiterBusiness]);
  const mapBoardOwners = useMemo(() => JSON.parse(mapOwnersKey) as Record<string, string[]>, [mapOwnersKey]);

  const ourAssignments = recruiterBusiness ? assignments.filter((a) => a.businessId === recruiterBusiness.id) : [];
  // From a candidates table's ⋯ menu (user, 2026-12-18): invited, then a pop-up says what they'll get
  const [teamInvited, setTeamInvited] = useState<{ name: string; company: string } | null>(null);
  const inviteCandidateToTeam = (c: User) => {
    if (inviteToTeam({ uid: c.id, name: c.name }, true) && recruiterBusiness) setTeamInvited({ name: c.name, company: recruiterBusiness.name });
  };
  const inviteToTeam = (invitee: { uid: string; name: string } | { email: string }, quiet = false): boolean => {
    if (!recruiterBusiness) return (showToast('Your company needs to be set up before you can invite your team.'), false);
    // An email is kept in lower case, as the invited person's sign-in is looked up (and checked by the rules) that way
    if ('email' in invitee) invitee = { email: invitee.email.trim().toLowerCase() };
    const key = 'uid' in invitee ? invitee.uid : invitee.email;
    const id = `${recruiterBusiness.id}__${key}`;
    const existing = team.find((m) => m.id === id);
    if (existing && existing.status !== 'declined') return (showToast(existing.status === 'active' ? 'They’re already on your team.' : 'They’ve already been invited.'), false);
    const member: TeamMember = {
      id,
      businessId: recruiterBusiness.id,
      companyName: recruiterBusiness.name,
      ...('uid' in invitee ? { uid: invitee.uid, name: invitee.name } : { email: invitee.email, name: invitee.email }),
      status: 'invited',
      invitedAt: new Date().toISOString(),
    };
    // Asked again after declining: a fresh invitation
    if (existing && firebaseEnabled) syncTeam([existing], [], reportCloudError).then(() => setTeam((prev) => [...prev.filter((m) => m.id !== id), member]));
    else setTeam((prev) => [...prev.filter((m) => m.id !== id), member]);
    if (!quiet)
      showToast(
        'email' in invitee
          ? `Invited ${invitee.email}. They'll see it on their Corprax home and in their notifications once they sign in with that address.`
          : `Invited ${member.name}. They'll see it on their Corprax home and in their notifications.`
      );
    return true;
  };
  const assignWork = (members: TeamMember[], test: AssessmentTest, dueDate?: string, note?: string, courseId?: string) => {
    if (!recruiterBusiness) return;
    const now = new Date();
    const made: Assignment[] = members
      .filter((m) => m.uid)
      .map((m, i) => ({
        id: `asg-${now.getTime()}-${i}-${Math.random().toString(36).slice(2, 7)}`,
        businessId: recruiterBusiness.id,
        companyName: recruiterBusiness.name,
        memberId: m.id,
        uid: m.uid!,
        testId: test.id,
        ...(courseId && { courseId }),
        assignedAt: now.toISOString(),
        ...(dueDate && { dueDate }),
        ...(note && { note }),
      }));
    setAssignments((prev) => [...made, ...prev]);
    const course = courseId ? COURSES.find((c) => c.id === courseId) : undefined;
    showToast(`Sent "${course?.title ?? test.title}" to ${made.length} ${made.length === 1 ? 'person' : 'people'}.`);
  };

  // A test sent to staff: people on the team get it now; addresses not on the team are invited, the test waiting on
  // their invitation until they join (and queued on invitations already out)
  const sendToStaff = (test: AssessmentTest, members: TeamMember[], emails: string[], dueDate?: string, note?: string) => {
    if (!recruiterBusiness) return;
    const pending = { testId: test.id, ...(dueDate && { dueDate }), ...(note && { note }) };
    const now = new Date().toISOString();
    const already = new Set(members.map((m) => m.id));
    const direct = [...members];
    const changed: TeamMember[] = [];
    for (const email of emails) {
      const existing = ourTeam.find((m) => m.email === email || (m.uid && allCandidates.find((c) => c.id === m.uid)?.email?.toLowerCase() === email));
      if (existing?.status === 'active' && existing.uid) {
        if (!already.has(existing.id)) direct.push(existing);
        already.add(existing.id);
      } else if (existing?.status === 'invited') {
        changed.push({ ...existing, pendingTests: [...(existing.pendingTests ?? []).filter((p) => p.testId !== test.id), pending] });
      } else {
        changed.push({
          id: `${recruiterBusiness.id}__${email}`,
          businessId: recruiterBusiness.id,
          companyName: recruiterBusiness.name,
          email,
          name: email,
          status: 'invited',
          invitedAt: now,
          pendingTests: [pending],
        });
      }
    }
    if (direct.length) assignWork(direct, test, dueDate, note);
    if (changed.length) {
      const declined = changed.filter((m) => ourTeam.some((x) => x.id === m.id && x.status === 'declined'));
      const save = () => setTeam((prev) => [...prev.filter((m) => !changed.some((c) => c.id === m.id)), ...changed]);
      // Asked again after declining: a fresh invitation
      if (declined.length && firebaseEnabled) syncTeam(declined.map((m) => ourTeam.find((x) => x.id === m.id)!), [], reportCloudError).then(save);
      else save();
    }
    const invitedCount = changed.length;
    showToast(
      [direct.length && `Sent "${test.title}" to ${direct.length} ${direct.length === 1 ? 'person' : 'people'}.`, invitedCount && `Invited ${invitedCount} to your team; it's sent to them when they join.`]
        .filter(Boolean)
        .join(' ')
    );
    setStaffTestId(null);
  };
  // Tests waiting on invitations: sent once the person has joined
  const pendingSent = useRef(new Set<string>());
  useEffect(() => {
    if (!recruiterBusiness || activeRole === 'candidate') return;
    const ready = ourTeam.filter((m) => m.status === 'active' && m.uid && m.pendingTests?.length && !pendingSent.current.has(m.id));
    if (!ready.length) return;
    ready.forEach((m) => pendingSent.current.add(m.id));
    const now = Date.now();
    const made: Assignment[] = ready.flatMap((m, i) =>
      m.pendingTests!.filter((p) => tests.some((t) => t.id === p.testId)).map((p, j) => ({
        id: `asg-${now}-${i}-${j}-${Math.random().toString(36).slice(2, 7)}`,
        businessId: recruiterBusiness.id,
        companyName: recruiterBusiness.name,
        memberId: m.id,
        uid: m.uid!,
        testId: p.testId,
        assignedAt: new Date(now).toISOString(),
        ...(p.dueDate && { dueDate: p.dueDate }),
        ...(p.note && { note: p.note }),
      }))
    );
    if (made.length) setAssignments((prev) => [...made, ...prev]);
    setTeam((prev) => prev.map((m) => (ready.some((r) => r.id === m.id) ? (({ pendingTests: _p, ...rest }) => rest)(m) : m)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ourTeam.map((m) => `${m.id}:${m.status}:${m.pendingTests?.length ?? 0}`).join(','), recruiterBusiness?.id, activeRole]);

  // Someone's own side of it: companies that asked them to join, and the work sent to them
  const myEmail = (account?.email ?? candidate.email ?? '').toLowerCase();
  const myTeamInvites = activeRole === 'candidate' && !isVisitor ? team.filter((m) => m.status === 'invited' && (m.uid === candidate.id || (!!myEmail && m.email === myEmail))) : [];
  const myTeams = activeRole === 'candidate' && !isVisitor ? team.filter((m) => m.status === 'active' && m.uid === candidate.id) : [];
  // Someone who's joined a company's team gets Work (from the Me menu, in a new tab) with the company's Project manager:
  // the same boards, read and write, the company has (user, 2026-12-15), even while workspaces are in beta
  const memberWorkOn = workspacesOn || (WORK_CRM_OPEN && myTeams.length > 0);
  const myAssignments = activeRole === 'candidate' && !isVisitor ? assignments.filter((a) => a.uid === candidate.id && myTeams.some((m) => m.id === a.memberId)) : [];
  // Asking to join a company's team as a job seeker (they stay a candidate account; the company approves)
  const myTeamRequests = activeRole === 'candidate' && !isVisitor ? team.filter((m) => m.status === 'requested' && m.uid === candidate.id) : [];
  // The companies whose side they can switch to (src/lib/companySide.ts). Remembered from their own side, since on a
  // company's side only that company's team is loaded
  const [knownTeamsFor, setKnownTeams] = useState<{ uid: string; teams: { id: string; name: string }[] }>(() => {
    try {
      return JSON.parse(localStorage.getItem('corprax.myTeams') ?? 'null') ?? { uid: '', teams: [] };
    } catch {
      return { uid: '', teams: [] };
    }
  });
  const knownTeams = account && knownTeamsFor.uid === account.uid ? knownTeamsFor.teams : [];
  const myTeamsKey = myTeams.map((m) => `${m.id}:${m.companyName}`).join('|');
  useEffect(() => {
    if (activeRole !== 'candidate' || isVisitor || !cloud || !account) return;
    const next = { uid: account.uid, teams: myTeams.map((m) => ({ id: m.id, name: m.companyName })) };
    setKnownTeams(next);
    try {
      localStorage.setItem('corprax.myTeams', JSON.stringify(next));
    } catch {
      // Private mode: remembered for this visit
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [myTeamsKey, activeRole, isVisitor, !!cloud]);
  const sideCompanies = [
    ...knownTeams.filter((t) => t.id !== side.memberId),
    ...(side.memberId && side.company ? [{ id: side.memberId, name: side.company.name }] : []),
  ];
  const pickSide = (memberId: string | null) => {
    // From the candidate site: the company's side is on corprax.app (asked to sign in there if they aren't yet)
    if (memberId && onHireHost) return void (window.location.href = sideAddress(memberId));
    if (memberId)
      try {
        localStorage.setItem('corprax.lastSide', memberId);
        // Their company's Work first, on its Home chat
        localStorage.setItem(PRODUCT_KEY, 'work');
      } catch {
        // Private mode
      }
    side.pick(memberId);
    if (!memberId) navigateTo('/', true);
  };
  // Work for a job seeker on a company's team is that company's Work screen, the one its people have (user, 2026-12-18):
  // opening Work (the home card, Me → Work, the /work/ address) puts them on the company's side, the one they used last
  useEffect(() => {
    if (!firebaseEnabled || activeRole !== 'candidate' || currentTab !== 'work' || side.status !== 'off' || !myTeams.length) return;
    let last: string | null = null;
    try {
      last = localStorage.getItem('corprax.lastSide');
    } catch {
      // Private mode
    }
    pickSide(myTeams.find((m) => m.id === last)?.id ?? myTeams[0].id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentTab, activeRole, side.status, myTeamsKey]);
  // Leaving a company's team as a job seeker (user, 2026-12-18), from Settings → Account or their Work's Team page
  const leaveTeamOf = async (memberId: string, name: string) => {
    if (side.memberId === memberId) pickSide(null);
    await leaveTeam(memberId);
    setTeam((prev) => prev.filter((x) => x.id !== memberId));
    if (account) {
      const next = { uid: account.uid, teams: knownTeams.filter((t) => t.id !== memberId) };
      setKnownTeams(next);
      try {
        localStorage.setItem('corprax.myTeams', JSON.stringify(next));
      } catch {
        // Private mode
      }
    }
    showToast(`You've left ${name}'s team.`);
  };
  useEffect(() => {
    if (side.ended) showToast(`You’re no longer on ${side.ended}’s team, so you’re back on your own side.`, 7000);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [side.ended]);
  const [joinTeamOpen, setJoinTeamOpen] = useState(false);
  const requestToJoinTeam = (c: { id: string; name: string }) => {
    const invite = myTeamInvites.find((m) => m.businessId === c.id);
    if (invite) return respondToTeam(invite, true);
    if (myTeams.some((m) => m.businessId === c.id)) return showToast(`You're already on ${c.name}'s team.`);
    const id = `${c.id}__${candidate.id}`;
    if (team.some((m) => m.id === id && m.status === 'declined')) return showToast(`${c.name} turned down your last request. Ask them to invite you from their Team page.`, 6000);
    setTeam((prev) => [...prev.filter((m) => m.id !== id), { id, businessId: c.id, companyName: c.name, uid: candidate.id, name: candidate.name, status: 'requested', invitedAt: new Date().toISOString() }]);
    showToast(`Asked to join ${c.name}'s team. You'll be in once they approve.`);
  };
  const respondToTeam = (member: TeamMember, accept: boolean) => {
    setTeam((prev) =>
      prev.map((m) =>
        m.id === member.id
          ? { ...m, uid: candidate.id, name: candidate.name, status: accept ? 'active' : 'declined', ...(accept && { joinedAt: new Date().toISOString() }) }
          : m
      )
    );
    showToast(accept ? `You've joined ${member.companyName}'s team.` : `Declined ${member.companyName}'s invitation.`);
  };
  // Work from the team being done now; its result goes to the company only
  const [assignmentRun, setAssignmentRun] = useState<{ assignment: Assignment; test: AssessmentTest } | null>(null);
  const updateAssignment = (id: string, change: Partial<Assignment>) => setAssignments((prev) => prev.map((a) => (a.id === id ? { ...a, ...change } : a)));
  const finishAssignment = (assignment: Assignment, test: AssessmentTest, score: number, durationSeconds: number, answers?: AnswerRecord[]) => {
    const completedAt = new Date().toISOString();
    // Passing training earns a certificate, kept from the first pass even if a later go scores lower
    const certifies = test.purpose === 'training' && score >= test.passingScore && !assignment.certifiedAt;
    updateAssignment(assignment.id, { completedAt, score, durationSeconds, ...(certifies && { certifiedAt: completedAt, certificateScore: score }) });
    if (answers?.length)
      saveSubmission({
        id: `${test.id}__${account?.uid ?? candidate.id}__${Date.now()}`,
        candidateId: account?.uid ?? candidate.id,
        candidateName: activeRole === 'candidate' ? candidate.name : staffUser.name,
        businessId: assignment.businessId,
        testId: test.id,
        testTitle: test.title,
        score,
        completedAt,
        answers,
      }).catch((err) => console.error("Couldn't keep the answers for the company", err));
    showToast(
      certifies
        ? `You passed with ${score}/100 and earned a certificate. Find it under Training on your home.`
        : test.purpose === 'training' && score < test.passingScore
        ? `You scored ${score}/100. ${test.passingScore} passes; have another go when you're ready.`
        : `You scored ${score}/100. ${assignment.companyName} can see how you got on.`
    );
  };

  // A candidate starting one of a job's tests from the job: the company sees them on the job from now
  const startJobTest = (test: AssessmentTest, jobId: string) => {
    if (isPraxaAdmin) {
      runAsAdmin(test);
      return;
    }
    if (activeRole !== 'candidate') {
      setTrialTest({ test, jobId });
      return;
    }
    const job = jobs.find((j) => j.id === jobId);
    if (job && isClosedJob(job)) return showToast(`${job.companyName} has closed this job, so its tests can't be started.`);
    if (isVisitor) {
      // The first test needs no account: the result goes on their profile when they sign up, and to the job as they apply
      if (accountLoading) return showToast('One moment, still loading. Try again in a second.');
      const why = onHireHost ? whyAccount(test) : 'Create a free account to take this job’s tests and apply.';
      if (why) return setAuthDialog({ mode: 'sign-up', reason: why });
      return setActiveTest(forGuest(test));
    }
    if (!job) return;
    const { used, limit, left } = attemptsAt(job, candidate, test.id);
    if (left === 0) {
      showToast(`You've used all ${limit} ${limit === 1 ? 'attempt' : 'attempts'} ${job.companyName} allows at "${test.title}".`);
      return;
    }
    setActiveTest(withJobAi(test, job));
    setActiveTestJobId(jobId);
    setActiveAttempt({ number: used + 1, limit });
  };

  // The candidate signed and pressed Begin on one of a job's tests: the try counts from now, finished or not
  const recordJobTestStart = (test: AssessmentTest, jobId: string, privacy: PrivacyAgreement) => {
    const invitation = jobsRef.current.find((j) => j.id === jobId)?.invitations.find((i) => i.candidateId === candidate.id);
    const now = new Date().toISOString();
    updateInvitation(jobId, candidate.id, { attempts: withAttemptStarted(invitation, test.id, now, privacy), ...(invitation?.startedAt ? {} : { startedAt: now }) });
  };

  // A new job is in its company's sector unless it was given one
  // Who posted a job: kept from the first save, so editing someone else's job doesn't take it over
  const withAuthor = (job: JobPosting): JobPosting => {
    if (job.author) return job;
    const earlier = jobs.find((j) => j.id === job.id)?.author;
    if (earlier) return { ...job, author: earlier };
    return account ? { ...job, author: { uid: account.uid, name: account.name } } : job;
  };
  const handleCreateJob = (job: JobPosting) => {
    const newJob = withAuthor(job);
    const companySector = businesses.find((b) => b.id === newJob.businessId)?.sector;
    return setJobs((prev) => [{ ...(companySector && { sector: companySector }), ...newJob }, ...prev]);
  };

  // A job saved as it is: a draft, or a draft being posted (the same job, so it isn't listed twice)
  const upsertJob = (draft: JobPosting) => {
    const job = withAuthor(draft);
    const companySector = businesses.find((b) => b.id === job.businessId)?.sector;
    return setJobs((prev) =>
      prev.some((j) => j.id === job.id) ? prev.map((j) => (j.id === job.id ? { ...j, ...job } : j)) : [{ ...(companySector && { sector: companySector }), ...job }, ...prev]
    );
  };
  const saveJobDraft = (job: JobPosting) => {
    upsertJob({ ...job, status: 'draft' });
    showToast(`"${job.title}" saved as a draft. Find it under Jobs, with any AI tests being built for it.`);
  };
  // Building a test for a job with AI from its form: the form is kept as a draft, the AI test builder opens on the job,
  // and when it closes the form comes back as it was, with the new test on it
  const buildTestForJob = (job: JobPosting) => {
    if (!aiAllowed) return setPlansOpen(true);
    upsertJob({ ...job, status: 'draft' });
    setJobFormDraftId(null);
    openGenerator({ jobId: job.id, seed: `Create a test for this job:\n\n${jobBrief(job)}`, autoSend: true, returnToJob: job.id });
  };
  const publishJob = (job: JobPosting) => {
    if (jobLimitHit(job.id) || libraryJobSimHit(job.testIds, allJobs.find((j) => j.id === job.id)?.testIds)) return saveJobDraft(job);
    upsertJob({ ...job, status: 'active', postedDate: new Date().toISOString().split('T')[0] });
    setJobFormDraftId(null);
    setShareJobId(job.id);
    showToast(`"${job.title}" is posted. Now send it to candidates.`);
    openBusinessJob(job.id);
  };

  const handleSaveJobTests = (jobId: string, change: Pick<JobPosting, 'testIds' | 'testsRequired' | 'maxAttempts' | 'aiInSimulations' | 'aiMode'>) => {
    if (libraryJobSimHit(change.testIds, allJobs.find((j) => j.id === jobId)?.testIds)) return false;
    setJobs((prev) => prev.map((j) => (j.id === jobId ? { ...j, ...change } : j)));
    return true;
  };

  // Moves a lead to a stage or changes its rating, note, tags or date, starting from what's stored now
  // A move to another stage is told to the candidate, in their notifications and on the job's page (user, 2026-12-30)
  const handleUpdateLead = (row: LeadRow, change: LeadChange) => {
    const from = leadsRef.current.find((l) => l.id === row.id)?.stage ?? row.stage;
    setLeads((prev) => {
      const next = updatedLead({ ...row, lead: prev.find((l) => l.id === row.id) }, change);
      return [...prev.filter((l) => l.id !== row.id), next];
    });
    if (!change.stage || !tellsCandidate(from, change.stage, row.applied)) return;
    const note = stageNotification(row.job.id, row.candidate.id, change.stage, movedUp(from, change.stage));
    setNotifications((prev) => [note, ...prev]);
    if (change.stage !== 'invited') showToast(`Moved to ${stageInfo(change.stage).label}. Candidates are told when their stage changes.`);
  };

  const handleUpdateJobRequirements = (jobId: string, requirements: JobPosting['requirements']) => {
    setJobs((prev) => prev.map((j) => (j.id === jobId ? { ...j, requirements } : j)));
  };

  const handleUpdateJobSector = (jobId: string, sector: SectorId) => {
    setJobs((prev) => prev.map((j) => (j.id === jobId ? { ...j, sector } : j)));
    showToast(`Listed under ${sectorLabel(sector)}.`);
  };

  const handleCreateTest = (newTest: AssessmentTest) => {
    setTests((prev) => [newTest, ...prev]);
  };
  // A copy of a job sim, the company's own, opened in the AI chat to change what's new in the job
  const forkJobSim = (test: AssessmentTest) => {
    if (!recruiterBusiness) return;
    if (!aiAllowed) return setPlansOpen(true);
    const copy: AssessmentTest = {
      ...test,
      id: `fork-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      type: 'custom',
      businessId: recruiterBusiness.id,
      companyName: recruiterBusiness.name,
      title: `${test.title} (updated)`,
      forkedFrom: test.id,
      familyId: undefined,
      publicStatus: undefined,
      publicAskedAt: undefined,
      publicNote: undefined,
    };
    handleCreateTest(copy);
    openGenerator({ editTestId: copy.id, seed: 'The job has changed. The new process or software is: ' });
    showToast(`Made a copy: "${copy.title}". Tell Corprax what changed; the original stays as it is.`);
  };

  // A test's content changed: its place in the public library stays with it, except that a company's change to an
  // approved test sends it back for the Corprax team to approve again (firestore.rules insists on it)
  const handleUpdateTest = (test: AssessmentTest) => {
    const before = tests.find((t) => t.id === test.id);
    const recheck = before?.publicStatus === 'approved' && activeRole !== 'admin';
    const kept: AssessmentTest = {
      ...test,
      publicStatus: recheck ? 'pending' : before?.publicStatus,
      publicAskedAt: recheck ? new Date().toISOString() : before?.publicAskedAt,
      publicNote: before?.publicNote,
    };
    setTests((prev) => prev.map((t) => (t.id === test.id ? kept : t)));
    if (recheck) showToast(`"${test.title}" was changed, so it's waiting for Corprax to approve it again before it's public.`);
  };

  // The public library: a company offers its test (filed under the roles the library's tests of its category are
  // for, as its own has none), takes it back, and the Corprax team decides
  const setPublic = (testId: string, change: (t: AssessmentTest) => AssessmentTest) => setTests((prev) => prev.map((t) => (t.id === testId ? change(t) : t)));
  const askToPublish = (testId: string) => {
    const test = tests.find((t) => t.id === testId);
    if (!test) return;
    const roles = test.roles?.length ? test.roles : [...new Set(tests.filter((t) => t.type === 'standard' && t.category === test.category).flatMap((t) => t.roles ?? []))];
    setPublic(testId, (t) => ({ ...t, roles, publicStatus: 'pending', publicAskedAt: new Date().toISOString(), publicNote: undefined }));
    showToast(`"${test.title}" is waiting for Corprax to approve it. Once approved, other companies can use it and candidates can take it.`);
  };
  const withdrawPublic = (testId: string) => {
    setPublic(testId, (t) => ({ ...t, publicStatus: undefined, publicAskedAt: undefined, publicNote: undefined }));
    showToast('Taken out of the public library. Only your company can use it now.');
  };
  const decidePublic = (testId: string, approve: boolean, note?: string) =>
    setPublic(testId, (t) => ({ ...t, publicStatus: approve ? 'approved' : 'rejected', publicNote: approve ? undefined : note?.trim() || undefined }));

  // Who a new test belongs to: the job's company, or the company signed in, or the Corprax library
  const testOwnerFor = (jobId?: string) => {
    const job = jobId ? jobs.find((j) => j.id === jobId) : undefined;
    if (job) return businesses.find((b) => b.id === job.businessId);
    return activeRole === 'admin' ? undefined : recruiterBusiness;
  };

  const saveNewTest = (test: AssessmentTest) => {
    const id = `test-${test.type === 'custom' ? 'custom' : 'vetter'}-${Date.now()}`;
    const saved = { ...test, id };
    const write = setTests((prev) => [saved, ...prev]);
    // On Firebase the test only shows once the database has it; if the write is refused, it would vanish without a
    // word, so it's kept as a draft instead and the company is told
    if (firebaseEnabled)
      Promise.resolve(write).then((done) => {
        if (done !== undefined) return;
        const businessId = saved.businessId ?? recruiterBusiness?.id ?? '';
        putTestDraft({ id: `draft-${Date.now()}`, businessId, test: saved, kind: saved.purpose === 'training' ? 'training' : 'simulation', updatedAt: new Date().toISOString() })
          .then(() => showToast(`"${saved.title}" couldn't be saved to your tests, so it's been kept as a draft under Tests. Open it from there and save it again.`))
          .catch((err) => showToast(`"${saved.title}" couldn't be saved, and keeping it as a draft failed too: ${accountError(err)}`));
      });
    return id;
  };

  // Drafts: saved (or saved again) and thrown away
  // Resolves true once the draft is really kept; on failure the editor stays open so nothing is lost
  const saveTestDraft = async (record: TestDraft): Promise<boolean> => {
    const saved = { ...record, updatedAt: new Date().toISOString() };
    if (firebaseEnabled) {
      try {
        await putTestDraft(saved);
      } catch (err) {
        const why = (err as { code?: string })?.code === 'draft/too-large' ? 'it is too big to store. Remove a question or two and try again.' : accountError(err);
        showToast(`Couldn't save the draft: ${why} It's still open, so nothing is lost.`);
        return false;
      }
    } else setLocalTestDrafts((prev) => [saved, ...prev.filter((d) => d.id !== saved.id)]);
    showToast(`"${record.test.title}" saved as a draft. Find it under Tests, where you can reopen it.`);
    return true;
  };
  const deleteTestDraft = (id?: string) => {
    if (id && testDraftsRef.current.some((d) => d.id === id)) setTestDrafts((prev) => prev.filter((d) => d.id !== id));
  };
  // A company's drafts; the Corprax team sees every one
  // Training drafts live with the training, not the tests
  const isTrainingDraft = (d: TestDraft) => d.kind === 'training' || d.test.purpose === 'training';
  const visibleDrafts = (activeRole === 'admin' ? testDrafts : testDrafts.filter((d) => d.businessId === recruiterBusiness?.id)).filter((d) => !isTrainingDraft(d));
  const trainingDrafts = testDrafts.filter((d) => d.businessId === recruiterBusiness?.id && isTrainingDraft(d));

  const addTestsToJob = (jobId: string, testIds: string[]) => {
    const job = jobs.find((j) => j.id === jobId);
    setJobs((prev) => prev.map((j) => (j.id === jobId ? { ...j, testIds: [...new Set([...j.testIds, ...testIds])] } : j)));
    if (job) showToast(`Added ${testIds.length} ${testIds.length === 1 ? 'test' : 'tests'} to ${job.title}.`);
  };

  const testPageTest = testPageId ? findTestById(tests, testPageId) : undefined;
  // The middle of a test's desktop: a company's own test shows the company's logo (or its name without one); Corprax's
  // library tests and job simulations show Corprax's (user, 2026-12-10)
  const companyWallpaper = (t: AssessmentTest) => {
    if (!t.businessId) return undefined;
    const biz = businesses.find((b) => b.id === t.businessId);
    return { image: isRealImage(biz?.logo) ? biz!.logo : undefined, name: biz?.name ?? t.companyName };
  };
  const coursePage = COURSES.find((c) => c.id === coursePageId);
  // What the Corprax team hid from the library (Admin panel > Library visibility) isn't listed to candidates, visitors or
  // companies; a company still sees its own tests, and a hidden test still opens from a job or a direct link
  const listed = (t: AssessmentTest) => activeRole === 'admin' || (!!recruiterBusiness && t.businessId === recruiterBusiness.id) || !testHidden(libraryVisibility, t);
  const listedTests = tests.filter(listed);
  // What the candidate's browsing pages list, in the sector picked
  const sectorTests = sector === 'all' ? listedTests : listedTests.filter(testInSector(sector));
  const sectorJobs = sector === 'all' ? jobs : jobs.filter(jobInSector(sector, tests));
  // A test page replaces the tab's own content
  const detailPage = testPageTest;
  // The company home: a chat that fills the window (src/components/BusinessHome.tsx)
  // Pages that fill the window, with no room below and no footer: the company home chat and the Company Map
  const chatHome = !detailPage && activeRole !== 'candidate' && !workClosedHere && (currentTab === 'business-home' || currentTab === 'business-map' || currentTab === 'business-agents' || currentTab === 'business-work');
  // Companies and the Corprax team get the chat-app layout: the menu down the left (Navigation's StaffNav)
  // The look of a candidate's Home and Profile (index.css, .cand): grey page, flat white cards, lighter text. Only those
  // two pages (user, 2026-12-30)
  const candLook = activeRole === 'candidate' && !isVisitor && !detailPage && (currentTab === 'home' || currentTab === 'profile');
  const staffLayout = !navPending && !isVisitor && activeRole !== 'candidate';
  const candidateNotifications = bellNotes(notifications, candidate.id)
    .flatMap((n) => {
      const job = jobs.find((j) => j.id === n.jobId);
      if (!job) return [];
      const when = new Date(n.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
      if (n.kind === 'stage' && n.stage) {
        const { text, next } = stageNews(n.stage, job.companyName, job.title, n.up);
        return [{ id: n.id, text, detail: next, when, read: n.read }];
      }
      return [
        {
          id: n.id,
          text: n.kind === 'applied' ? `Application sent to ${job.companyName} for ${job.title}` : `${job.companyName} invited you to take the tests for ${job.title}`,
          detail:
            n.kind === 'applied'
              ? `Sent when you finished the job's tests${CANDIDATE_SCORES && n.score !== undefined ? `, with your score of ${n.score}/100` : ''}`
              : `${job.testIds.length} ${job.testIds.length === 1 ? 'test' : 'tests'}${job.closingDate ? ` · closes ${new Date(job.closingDate).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}` : ''}`,
          when,
          read: n.read,
        },
      ];
    });
  // Invitations to join a company's team, and work a team sent, at the top of the bell until answered or done
  const teamNotifications = [
    ...myTeamInvites.map((m) => ({
      id: `team:${m.id}`,
      text: `${m.companyName} invited you to join its team`,
      detail: 'Open your home to join or decline',
      when: new Date(m.invitedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }),
      read: false,
    })),
    ...myAssignments
      .filter((a) => !a.completedAt)
      .map((a) => ({
        id: `team:${a.id}`,
        text: `${a.companyName} sent you "${tests.find((t) => t.id === a.testId)?.title ?? 'some work'}"`,
        detail: a.dueDate ? `Due ${new Date(a.dueDate).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}` : 'Open your home to start it',
        when: new Date(a.assignedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }),
        read: !!a.startedAt,
      })),
  ];
  const candidateSection = CANDIDATE_SECTIONS[currentTab];
  // The sector picker sits on the pages a candidate browses: Home's feed, Tests, Jobs, Ranked and Courses
  const showSectorBar =
    !FOCUS_SECTOR &&
    activeRole === 'candidate' &&
    !detailPage &&
    !jobPageId &&
    (['tests', 'jobs', 'ranked'].includes(currentTab) || (currentTab === 'home' && !isVisitor && !hiringHome) || ((currentTab === 'learn' || currentTab === 'upskill') && !coursePage));
  const profilePerson = profilePersonId ? allCandidates.find((c) => c.id === profilePersonId) : undefined;
  const candidatePagePerson = activeRole !== 'candidate' && candidatePageId ? allCandidates.find((c) => c.id === candidatePageId) : undefined;
  // A candidate's page is titled after them; runs after the title effect above, so it wins while the page is open
  useEffect(() => {
    if (candidatePagePerson) document.title = `${candidatePagePerson.name} | Corprax`;
  }, [candidatePagePerson?.id, currentTab]);
  const businessSection = BUSINESS_SECTIONS[currentTab];
  // A company's leads across its own jobs; the Corprax team's across every company's
  const leadsBusiness = activeRole === 'admin' ? undefined : recruiterBusiness;
  const leadsJobs = leadsBusiness ? jobs.filter((j) => j.businessId === leadsBusiness.id) : jobs;
  // A company (or the Corprax team as one) can invite candidates to its jobs
  const canInviteToJobs = activeRole !== 'candidate' && !!recruiterBusiness && planAccess.can('pool-search');
  const invitePerson = inviteFor ? allCandidates.find((c) => c.id === inviteFor) : undefined;
  const inviteJobPerson = inviteJobFor ? allCandidates.find((c) => c.id === inviteJobFor) : undefined;
  // Applicants past the plan's limit on a job wait unseen until the company upgrades (the first to apply are shown)
  const allLeadRows = activeRole === 'candidate' ? [] : buildLeadRows(leadsJobs, allCandidates, leads, Object.fromEntries(tests.map((t) => [t.id, t.title])));
  const leadRows = withinApplicantLimit(allLeadRows, planAccess.info.applicantsPerJob);
  const lockedApplicants = lockedByJob(allLeadRows, leadRows);
  const shownLeads = new Set(leadRows.map((r) => r.id));
  const hiddenLeads = new Set(allLeadRows.filter((r) => !shownLeads.has(r.id)).map((r) => r.id));
  const openJobLeads = (jobId: string) => {
    openBusinessJob(jobId);
    // Once the job's page is drawn, jump to its pipeline
    setTimeout(() => document.getElementById('job-leads')?.scrollIntoView({ behavior: 'smooth' }), 50);
  };

  // A company's training: library courses, training made for it with AI, and live sessions with a tutor
  const trainingView = recruiterBusiness ? (
    <TrainingPage
      business={recruiterBusiness}
      training={tests.filter((t) => t.purpose === 'training' && t.businessId === recruiterBusiness.id)}
      tests={tests}
      drafts={trainingDrafts}
      team={ourTeam}
      assignments={ourAssignments}
      candidates={otherCandidates.concat(activeRole === 'recruiter' && !firebaseEnabled ? [candidate] : [])}
      aiAllowed={aiAllowed}
      canSend={canSendWork(myWorkRole)}
      onCreate={setTrainingRequest}
      onSeePlans={() => setPlansOpen(true)}
      onContinueDraft={(d) => openGenerator({ resume: d })}
      onTry={(test) => setTrialTest({ test })}
      onEdit={(test) => editOwnTest(test.id)}
      onAssign={assignWork}
      onOpenCourse={openCoursePage}
      onGoToTeam={() => goToTab('business-team')}
      showLive={!!trainingFocus}
      sendTo={trainingFor ?? undefined}
      onClearSendTo={() => setTrainingFor(null)}
      liveSessions={
        <TrainingCatalogue
          business={recruiterBusiness}
          team={ourTeam.filter((m) => m.status === 'active')}
          nameOf={(m) => otherCandidates.find((c) => c.id === m.uid)?.name ?? m.name}
          focusId={trainingFocus}
          onFocusUsed={() => setTrainingFocus(null)}
          embedded
        />
      }
    />
  ) : null;

  return (
    <PlanScope value={{ ...planAccess, lockedApplicants, hiddenLeads }}>
    <div className={`min-h-screen bg-white text-slate-900 flex flex-col font-sans selection:bg-indigo-600 selection:text-white ${staffLayout ? 'lg:pl-16' : ''}`}>
      <Navigation
        currentTab={currentTab}
        onTabChange={(tab) => {
          setCompaniesQuery('');
          // Tests from the menu always opens on every role
          if (tab === 'tests') setTestField(null);
          goToTab(tab);
        }}
        activeRole={activeRole}
        pending={navPending}
        onNewChat={newHomeChat}
        workspaces={activeRole === 'candidate' ? memberWorkOn : workspacesOn}
        workCrmOnly={workCrmOnly}
        sides={account?.role === 'candidate' && !isVisitor && sideCompanies.length ? { current: side.status === 'on' ? side.memberId : null, companies: sideCompanies, onPick: pickSide } : undefined}
        work={
          activeRole === 'candidate' && !isVisitor
            ? {
                open: myAssignments.filter((a) => !a.completedAt).length,
                late: myAssignments.filter((a) => !a.completedAt && !!a.dueDate && a.dueDate < new Date().toISOString().slice(0, 10)).length,
                companies: [...new Set(myTeams.map((m) => m.companyName))],
              }
            : undefined
        }
        onRoleChange={handleRoleChange}
        onPlans={activeRole === 'recruiter' && recruiterBusiness && !adminAsCompany ? () => setPlansOpen(true) : undefined}
        accounts={
          firebaseEnabled
            ? {
                signedIn: !!user,
                email: user?.email ?? undefined,
                canSwitchViews: account?.role === 'admin',
                onSignIn: () => setAuthDialog({ mode: 'sign-in' }),
                onJoin: () => setAuthDialog({ mode: 'sign-up' }),
                onSignOut: () => {
                  signOut();
                  goToTab('home');
                },
                ...(user && account && account.role !== 'admin' && { onDeleteAccount: () => setDeleteAccountOpen(true) }),
              }
            : undefined
        }
        userAvatar={activeRole === 'candidate' ? candidate.avatarUrl : staffUser.avatarUrl}
        onAccountSettings={isVisitor ? undefined : () => setAccountSettingsOpen('account')}
        {...(activeRole !== 'candidate' && account && { onPhoto: setStaffPhoto, hasPhoto: !!account.photo, onOpenProfile: () => setStaffProfileOpen(true) })}
        {...(AFFILIATES_OPEN && isAffiliate ? { affiliatePortal: `${mainOrigin()}/affiliates` } : {})}
        userName={activeRole === 'candidate' ? candidate.name : staffUser.name}
        userTitle={
          activeRole === 'candidate'
            ? candidate.title
            : activeRole === 'admin'
            ? staffUser.title
            : recruiterBusiness
            ? `${recruiter.title} · ${recruiterBusiness.name}`
            : recruiter.title
        }
        notifications={activeRole === 'candidate' && !isVisitor ? [...teamNotifications, ...candidateNotifications] : undefined}
        onHireLocked={hireLocked ? () => showToast('Hire is off for you. The owner or an admin can turn it on for you on the Team page.', 7000) : undefined}
        alerts={activeRole !== 'candidate' && joinRequests.length + teamRequests.length ? { 'business-team': joinRequests.length + teamRequests.length } : undefined}
        visitor={
          isVisitor
            ? {
                onSignIn: (role?: 'candidate' | 'recruiter') => setAuthDialog({ mode: 'sign-in', role }),
                // From the home page's hiring side, sign-up starts as a company
                onJoin: (role?: 'candidate' | 'recruiter') => setAuthDialog({ mode: 'sign-up', role: role ?? (hiringHome ? 'recruiter' : undefined) }),
                // Looking for work / For companies, from a small menu beside Join (each side gets its own subdomain later)
                // On hire.corprax.app the switch goes to the company site, corprax.app; on corprax.app, "Looking for work"
                // goes to hire.corprax.app
                // corprax.app is the company side everywhere but the job seekers' landing (its tests pages too: user, 2026-12-08)
                side: onHireHost || isSeekersLandingUrl() ? ('candidates' as const) : ('business' as const),
                onSide: (a: 'candidates' | 'business') => {
                  // Once each side has its own subdomain (VITE_COMPANY_SITE / VITE_TALENT_SITE, e.g. https://work.domain),
                  // the menu goes there; until then both sides live on this site
                  const site = a === 'business' ? import.meta.env.VITE_COMPANY_SITE || (onHireHost ? mainOrigin() : null) : import.meta.env.VITE_TALENT_SITE || hireOrigin();
                  if (site && !window.location.origin.startsWith(site)) window.location.href = site;
                  else navigateTo(a === 'business' ? BUSINESS_LANDING : SEEKERS_LANDING);
                },
              }
            : undefined
        }
        onOpenNotification={openNotification}
        renderSearch={(mobile) => (
          <GlobalSearch
            people={allCandidates}
            tests={listedTests}
            // Companies are hidden for now, so search leaves them out
            businesses={[]}
            onOpenPerson={openPerson}
            onOpenTest={openTestPage}
            onOpenCompany={openCompany}
            onClose={mobile?.onClose}
            autoFocus={!!mobile}
          />
        )}
      />

      {/* Room for the phone tab bar, which visitors don't have */}
      <div className={`flex-1 min-w-0 flex flex-col ${candLook ? 'cand' : ''} ${isVisitor || staffLayout ? '' : 'pb-14 md:pb-0'}`}>
        {/* The company home is a full-window chat: no room below it, and no footer */}
        <main className={`flex-1 bg-white ${chatHome ? '' : 'pb-16'}`}>
          {accountGate ?? (
          <>
          {showSectorBar && <SectorBar sector={sector} onChange={setSector} wide={currentTab !== 'learn' && currentTab !== 'upskill'} />}
          {activeRole === 'admin' && !testPageTest && <PublicTestReview tests={tests} onOpen={openTestPage} onDecide={decidePublic} />}
          {/* A company's invitation and the training and tests it sent: on Home, and on Tests and Learn too, so they're found
              wherever someone looks for things to do */}
          {/* Team invitations and work live on the Work tab; home lists them under What to do next */}
          {!testPageTest && (currentTab === 'learn' || currentTab === 'upskill') && coursePage && (
            <CoursePage
              course={coursePage}
              tests={tests}
              jobs={jobs}
              candidate={activeRole === 'candidate' && !isVisitor ? candidate : undefined}
              uid={account?.uid}
              progress={courseProgress.progress}
              onOpenTest={openTestPage}
              onOpenJob={openJobPage}
              onOpenCourse={openCoursePage}
              onTrainTeam={trainTeam}
              onBack={() => backOr(() => goToTab(currentTab))}
            />
          )}
          {!testPageTest && (currentTab === 'learn' || currentTab === 'upskill') && !coursePage && (
            <LearnPage
              key={currentTab}
              track={currentTab === 'upskill' ? 'upskill' : 'switch'}
              onTrackChange={(t) => goToTab(t === 'upskill' ? 'upskill' : 'learn')}
              sector={sector}
              progress={courseProgress.progress} onOpenCourse={openCoursePage} onTrainTeam={trainTeam}
              fields={activeRole === 'candidate' ? <FieldSlider tests={sectorTests} onOpenField={(field) => (openTestField(field), window.scrollTo(0, 0))} /> : undefined}
            />
          )}
          {!detailPage && !testPageTest && activeRole === 'candidate' && currentTab === 'work' && (
            (() => {
              const workProps = {
                invitations: myTeamInvites,
                memberships: myTeams,
                assignments: myAssignments,
                tests,
                businesses,
                personName: candidate.name,
                onRespond: respondToTeam,
                onLeave: (m: TeamMember) => (firebaseEnabled ? leaveTeamOf(m.id, m.companyName).catch(reportCloudError) : (setTeam((prev) => prev.filter((x) => x.id !== m.id)), showToast(`You've left ${m.companyName}'s team.`))),
                onStart: (assignment: Assignment, test: AssessmentTest) => setAssignmentRun({ assignment, test }),
                onFindTests: () => goToTab('tests'),
                onOpenCourse: openCoursePage,
                myUid: candidate.id,
              };
              const open = myAssignments.filter((a) => !a.completedAt);
              const me = { uid: candidate.id, name: candidate.name, pic: candidate.avatarUrl };
              const sideNav = [
                { id: 'training', label: 'Training', icon: GraduationCap, count: open.filter((a) => tests.find((t) => t.id === a.testId)?.purpose === 'training').length, render: () => <WorkPage {...workProps} only="training" /> },
                { id: 'certificates', label: 'Certificates', icon: Award, count: myAssignments.filter((a) => a.certifiedAt).length, render: () => <WorkPage {...workProps} only="certificates" /> },
                { id: 'settings', label: 'Settings', icon: Settings, render: () => <WorkPage {...workProps} only="settings" /> },
              ];
              // Workspaces in beta: their team's invitations, work, training and certificates, without the boards
              if (!memberWorkOn) return <WorkPage {...workProps} />;
              // Not on a team yet (an invitation at most): the same workspace, without boards until they join one
              if (!myTeams.length)
                return (
                  <div className="w-full px-4 sm:px-6 lg:px-8 py-6">
                    <ProjectsPage
                      business={{ id: '', name: myTeamInvites.length ? `Invited by ${myTeamInvites.map((i) => i.companyName).join(', ')}` : 'Not on a team yet' } as Business}
                      me={me}
                      people={[me]}
                      projects={[]}
                      projectTasks={[]}
                      onSaveProject={() => {}}
                      onDeleteProject={() => {}}
                      onSaveTask={() => {}}
                      onDeleteTask={() => {}}
                      member
                      myWork={{ extra: <WorkPage {...workProps} only="tasks" />, extraCount: open.length }}
                      noBoards="Join a company's team to see its boards and team here. Invitations are under Team."
                      extraNav={[{ id: 'team', label: 'Team', icon: Users, alert: myTeamInvites.length > 0, render: () => <WorkPage {...workProps} only="teams" /> }, ...sideNav]}
                    />
                  </div>
                );
              // On a team: the company's own workspace, exactly as the company sees it, full screen; its team, their
              // training, certificates and settings sit in its sidebar
              return (
                <div className="w-full px-4 sm:px-6 lg:px-8 py-6">
                  <WorkPage
                    {...workProps}
                    only="boards"
                    renderBoards={(businessId, myWork, pick) => {
                      const biz = businesses.find((b) => b.id === businessId) ?? ({ id: businessId, name: myTeams.find((m) => m.businessId === businessId)?.companyName ?? 'Your company' } as Business);
                      return (
                        <MemberBoards
                          key={businessId}
                          business={biz}
                          // The company's own view of its boards: just the CRM while the rest of Work is closed to it
                          crmOnly={WORK_CRM_OPEN && !WORK_OPEN && !isPraxaAdmin}
                          myWork={myWork}
                          header={
                            pick.companies.length > 1 ? (
                              <select value={businessId} onChange={(e) => pick.onPick(e.target.value)} aria-label="Company" className="mt-0.5 text-xs text-slate-600 bg-transparent -ml-1 focus:outline-none">
                                {pick.companies.map(([id, name]) => (
                                  <option key={id} value={id}>
                                    {name}
                                  </option>
                                ))}
                              </select>
                            ) : undefined
                          }
                          extraNav={sideNav}
                          teamExtra={<WorkPage {...workProps} only="teams" />}
                          teamAlert={myTeamInvites.length > 0}
                          me={me}
                          personOf={(uid) => {
                            const p = allCandidates.find((c) => c.id === uid);
                            return p && { uid, name: p.name, pic: p.avatarUrl };
                          }}
                          local={{
                            projects,
                            tasks: projectTasks,
                            team,
                            saveProject: (pr) => setProjects((prev) => (prev.some((x) => x.id === pr.id) ? prev.map((x) => (x.id === pr.id ? pr : x)) : [...prev, pr])),
                            deleteProject: (pr) => {
                              setProjectTasks((prev) => prev.filter((t) => t.projectId !== pr.id));
                              setProjects((prev) => prev.filter((x) => x.id !== pr.id));
                            },
                            saveTask: (t) => setProjectTasks((prev) => (prev.some((x) => x.id === t.id) ? prev.map((x) => (x.id === t.id ? t : x)) : [...prev, t])),
                            deleteTask: (t) => setProjectTasks((prev) => prev.filter((x) => x.id !== t.id)),
                          }}
                        />
                      );
                    }}
                  />
                </div>
              );
            })()
          )}
          {currentTab === 'ranked' && !testPageTest && (
            <RankedPage tests={sectorTests} allCandidates={allCandidates} viewerId={isVisitor ? '' : candidate.id} onOpenTest={openTestPage} companyJobs={activeRole === 'recruiter' ? ourJobs : []} onOpenPerson={openOnBoard} showScores={activeRole !== 'candidate' && !isVisitor} />
          )}
          {currentTab === 'guides' && <GuidesPage slug={guideSlug} onOpen={(slug) => navigateTo(slug ? `/guides/${slug}/` : '/guides/')} />}
          {testPageTest && (
            <TestPage
              test={testPageTest}
              {...(isVisitor && { visitor: { free: onHireHost && !whyNoGuest(testPageTest), ...(guestWaiting?.testId === testPageTest.id && { onJoinDone: joinForFeedback }) } })}
              submittedAt={
                activeRole === 'candidate' && !isVisitor
                  ? candidate.testResults
                      .filter((r) => r.testId === testPageTest.id)
                      .map((r) => r.completedTime ?? r.completedAt)
                      .sort()
                      .at(-1)
                  : undefined
              }
              tests={tests}
              candidates={allCandidates}
              jobs={jobs}
              adminRun={isPraxaAdmin}
              viewerRole={activeRole}
              viewerBusinessId={recruiterBusiness?.id}
              onOpenPerson={openOnBoard}
              currentCandidateId={activeRole === 'candidate' ? candidate.id : undefined}
              referredByCompany={
                activeRole === 'candidate'
                  ? businesses.find((b) => b.id === candidate.testReferrals?.filter((r) => r.testId === testPageTest.id).at(-1)?.businessId)
                  : undefined
              }
              // The company's own test goes straight to candidates (through its job, or a new one); a library test is added to
              // a job, or a new job is posted with it when there's none yet
              onSend={
                activeRole === 'candidate'
                  ? undefined
                  : activeRole === 'recruiter' && testPageTest.businessId && testPageTest.businessId === recruiterBusiness?.id
                  ? () => sendTest(testPageTest.id)
                  : activeRole === 'recruiter' && !ourJobs.length
                  ? () => (setJobForSend(true), setPlanJobTests([testPageTest.id]))
                  : activeRole === 'recruiter'
                  ? () => setAttachTestId(testPageTest.id)
                  : () => setEditingTests({ addTestIds: [testPageTest.id] })
              }
              onSendToCandidates={activeRole === 'recruiter' && recruiterBusiness ? () => (isJobSim(testPageTest) ? sendTest(testPageTest.id) : setCandidatesTestId(testPageTest.id)) : undefined}
              onSendToStaff={activeRole !== 'candidate' && recruiterBusiness ? () => setStaffTestId(testPageTest.id) : undefined}
              {...(activeRole === 'recruiter' && recruiterBusiness && isJobSim(testPageTest) && {
                // Jobs change (user, 2026-12-14): a copy of the sim to change for a new process or software, and the job's
                // workflow in Work with its agent analysis
                onFork: () => forkJobSim(testPageTest),
                ...(testPageTest.businessId === recruiterBusiness.id && {
                  onAgentAnalysis: () => {
                    setMapRequest({ area: 'jobs', text: testPageTest.id, nonce: Date.now() });
                    goToTab('business-map');
                  },
                }),
              })}
              onCustomize={
                // Any test in the library, Corprax's or another company's approved one, can start a test of their own
                activeRole === 'recruiter' &&
                recruiterBusiness &&
                (testPageTest.type === 'standard' || (testPageTest.publicStatus === 'approved' && testPageTest.businessId !== recruiterBusiness.id))
                  ? () => window.open(`/business/tests/?template=${encodeURIComponent(testPageTest.id)}`, '_blank', 'noopener')
                  : undefined
              }
              {...((activeRole === 'admin' || account?.role === 'admin') && testPageTest.type !== 'custom' && {
                // Any library test, for the Corprax team (in either view): back to the AI chat if made with AI, else the builder
                onEdit: () => (madeWithAI(testPageTest) ? enhanceTest(testPageTest.id) : setDraftBuilder({ draft: testPageTest, alsoAdd: [] })),
              })}
              {...(activeRole === 'recruiter' && recruiterBusiness && testPageTest.type === 'custom' && testPageTest.businessId === recruiterBusiness.id && {
                // The company's own test: back to the AI chat if made with AI, else the builder
                onEdit: () => (madeWithAI(testPageTest) ? enhanceTest(testPageTest.id) : setDraftBuilder({ draft: testPageTest, alsoAdd: [] })),
              })}
              {...(activeRole === 'recruiter' && recruiterBusiness && testPageTest.type === 'custom' && testPageTest.businessId === recruiterBusiness.id && {
                onAskToPublish: () => askToPublish(testPageTest.id),
                onWithdrawPublic: () => withdrawPublic(testPageTest.id),
              })}
              onStartTest={startTest}
              onOpenJob={activeRole === 'candidate' ? openJobPage : undefined}
              onOpenTest={openTestPage}
              onBack={() => backOr(() => goToTab(activeRole === 'candidate' ? 'tests' : 'business-tests'))}
            />
          )}

          {!detailPage && activeRole === 'candidate' && candidateSection && (
            <CandidatePortal
              testsForBusiness={isVisitor && !onHireHost}
              section={candidateSection}
              onNavigate={(section) => goToTab(section)}
              candidate={candidate}
              allCandidates={allCandidates}
              onOpenTest={openTestPage}
              tests={tests}
              jobs={jobs}
              businesses={businesses}
              onStartTest={startTest}
              onStartJobTest={startJobTest}
              onApplyJob={handleApplyJob}
              stages={isVisitor ? undefined : latestStages(notifications, candidate.id)}
              onUpdateProfiles={(jobProfiles, activeProfileId) =>
                setCandidate((prev) => ({ ...prev, jobProfiles, activeProfileId }))
              }
              onUpdateStudies={(studies) => setCandidate((prev) => ({ ...prev, ...studies }))}
              onRename={isVisitor ? undefined : renameMe}
              onPhoto={isVisitor ? undefined : setMyPhoto}
              onOpenSettings={isVisitor ? undefined : () => setAccountSettingsOpen('profile')}
              editPart={profilePart}
              onEditPartOpened={() => setProfilePart(null)}
              onPreviewProfile={allCandidates.some((c) => c.id === candidate.id) ? () => setProfilePersonId(candidate.id) : undefined}
              onUpdateExperience={(details) => {
                setCandidate((prev) => ({ ...prev, ...details }));
                showToast('Experience saved.');
              }}
              onUpdateEducation={(details) => {
                setCandidate((prev) => ({ ...prev, ...details }));
                showToast('Education and certifications saved.');
              }}
              onImportProfile={(change) => {
                setCandidate((prev) => ({ ...prev, ...change }));
                showToast('Your profile is filled in from your CV. Check it and change anything with Edit.');
              }}
              onToggleHidden={(testId) => {
                const hidden = (candidate.hiddenTestIds ?? []).includes(testId);
                setCandidate((prev) => ({
                  ...prev,
                  hiddenTestIds: hidden ? (prev.hiddenTestIds ?? []).filter((id) => id !== testId) : [...(prev.hiddenTestIds ?? []), testId],
                }));
                showToast(hidden ? 'Shown on your public profile again.' : 'Hidden from your public profile. Companies still see it.');
              }}
              jobPageId={jobPageId}
              onOpenJob={openJobPage}
              testField={testField}
              onTestFieldChange={openTestField}
              needsAccount={isVisitor && onHireHost ? whyNoGuest : undefined}
              sector={sector}
              canApply={() => {
                if (isVisitor) setAuthDialog({ mode: 'sign-up', reason: 'Create a free account to apply. Your scores go with your application.' });
                return !isVisitor;
              }}
              visitor={
                isVisitor
                  ? {
                      onJoin: () => setAuthDialog({ mode: 'sign-up', reason: 'Create your free account to apply. You’ll come straight back to the job.' }),
                      doneTestId: guestWaiting?.testId,
                      needsAccount: (test) => !onHireHost || !!whyAccount(test),
                    }
                  : undefined
              }
            />
          )}

          {/* Home in three columns: what companies sent you, Discover in the widest middle, and live leaderboards with
              people and companies to follow on the right. Stacked on smaller screens, with the right column above the feed */}
          {!detailPage && (isVisitor || hiringHome) && activeRole === 'candidate' && currentTab === 'home' && (
            <VisitorHome
              audience={hiringHome ? 'business' : 'candidates'}
              onAudienceChange={(a) => navigateTo(a === 'business' ? BUSINESS_LANDING : SEEKERS_LANDING)}
              tests={sectorTests}
              // Signed out, no jobs are shown
              jobs={isVisitor ? [] : jobs}
              onOpenTest={openTestPage}
              onStartTest={startTest}
              onOpenJob={openJobPage}
              onGoTo={(tab) => {
                goToTab(tab);
                window.scrollTo(0, 0);
              }}
              onJoin={(reason) => setAuthDialog({ mode: 'sign-up', role: hiringHome ? 'recruiter' : undefined, reason })}
              onOpenGuide={(slug) => navigateTo(slug ? `/guides/${slug}/` : '/guides/')}
            />
          )}
          {/* A candidate's home. What to do next comes first (on phones above everything), with the feed, leaderboards and
              people to follow from the start (user, 2026-12-12) */}
          {!detailPage && !isVisitor && !hiringHome && activeRole === 'candidate' && currentTab === 'home' && (
            <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
              <div className="lg:hidden">
                <HomeNudges
                  candidate={candidate}
                  tests={sectorTests}
                  jobs={jobs}
                  sector={sector}
                  teamInvites={myTeamInvites}
                  onRespondInvite={respondToTeam}
                  teamWork={myAssignments}
                  teams={[...new Map(myTeams.map((m) => [m.businessId, { name: m.companyName, logo: businesses.find((b) => b.id === m.businessId)?.logo }])).values()]}
                  onOpenTest={openTestPage}
                  onOpenJob={openJobPage}
                  onGoTo={(tab) => (tab === 'work' ? openWork() : goToTab(tab))}
                  allTests={tests}
                  onStartJobTest={startJobTest}
                />
              </div>
              <div
                // All three columns from day one, before any test (user, 2026-12-12)
                className="grid grid-cols-1 gap-6 items-start lg:grid-cols-[minmax(0,248px)_minmax(0,1fr)_minmax(0,290px)]"
              >
              <CandidateHome
                candidate={candidate}
                jobs={jobs}
                tests={sectorTests}
                businesses={businesses}
                onOpenJob={openJobPage}
                onStartTest={startTest}
                onOpenTest={openTestPage}
                onGoTo={(tab) => (tab === 'work' ? openWork() : goToTab(tab))}
                visitor={isVisitor ? { onJoin: () => setAuthDialog({ mode: 'sign-up' }), onSignIn: () => setAuthDialog({ mode: 'sign-in' }) } : undefined}
                sector={sector}
                work={myTeams.length ? { companies: [...new Set(myTeams.map((m) => m.companyName))], open: myAssignments.filter((a) => !a.completedAt).length } : undefined}
                onJoinTeam={isVisitor ? undefined : () => setJoinTeamOpen(true)}
                teamRequestCount={myTeamRequests.length}
              />
              {(
              <div className="space-y-2 order-last lg:order-none lg:col-start-3 lg:row-start-1">
                <TopPerformers tests={sectorTests} allCandidates={allCandidates} onOpenTest={openTestPage} onOpenRanked={() => goToTab('ranked')} />
                {/* Under Top performers (user, 2026-12-30) */}
                <div className="hidden lg:block">
                  <NewJobs candidate={candidate} jobs={sectorJobs} tests={tests} onOpenJob={openJobPage} onStart={startJobTest} onSeeAll={() => goToTab('jobs')} />
                </div>
                <FollowSuggestions
                  viewer={candidate}
                  allCandidates={allCandidates}
                  following={social.following}
                  onToggleFollow={(id) => requireAccount('Join Corprax to follow people and companies.', () => toggleFollow(id))}
                  onOpenPerson={setProfilePersonId}
                />
              </div>
              )}
              <div className="min-w-0 space-y-2">
                <div className="hidden lg:block">
                <HomeNudges
                  candidate={candidate}
                  tests={sectorTests}
                  jobs={jobs}
                  sector={sector}
                  teamInvites={myTeamInvites}
                  onRespondInvite={respondToTeam}
                  teamWork={myAssignments}
                  teams={[...new Map(myTeams.map((m) => [m.businessId, { name: m.companyName, logo: businesses.find((b) => b.id === m.businessId)?.logo }])).values()]}
                  onOpenTest={openTestPage}
                  onOpenJob={openJobPage}
                  onGoTo={(tab) => (tab === 'work' ? openWork() : goToTab(tab))}
                  allTests={tests}
                  onStartJobTest={startJobTest}
                />
                </div>
                {/* On phones the right column comes after the feed, so new jobs stay up here */}
                <div className="lg:hidden">
                  <NewJobs candidate={candidate} jobs={sectorJobs} tests={tests} onOpenJob={openJobPage} onStart={startJobTest} onSeeAll={() => goToTab('jobs')} />
                </div>
                {(
              <DiscoverFeed
                candidate={candidate}
                allCandidates={allCandidates}
                tests={sectorTests}
                jobs={sectorJobs}
                businesses={businesses}
                social={social}
                onSocialChange={setSocial}
                onOpenTest={openTestPage}
                onOpenJob={openJobPage}
                onJoin={isVisitor ? () => setAuthDialog({ mode: 'sign-up', reason: 'Join Corprax to post, comment and follow people.' }) : undefined}
              />
                )}
              </div>
              </div>
            </div>
          )}

          {!detailPage && currentTab === 'companies' && (
            <BusinessesView
              key={companiesQuery}
              businesses={businesses}
              jobs={jobs}
              tests={tests}
              onSelectJob={activeRole === 'candidate' ? openJobPage : undefined}
              initialQuery={companiesQuery}
            />
          )}

          {!detailPage && activeRole !== 'candidate' && currentTab === 'business-home' && (
            <BusinessHome
              business={activeRole === 'admin' ? undefined : recruiterBusiness}
              jobs={activeRole === 'admin' ? jobs : jobs.filter((j) => j.businessId === recruiterBusiness?.id)}
              tests={tests}
              ownTestCount={tests.filter((t) => (activeRole === 'admin' ? t.type === 'standard' : t.type === 'custom' && t.businessId === recruiterBusiness?.id && t.purpose !== 'training')).length}
              draftCount={testDrafts.filter((d) => d.businessId === (activeRole === 'admin' ? '' : recruiterBusiness?.id)).length}
              aiAllowed={aiAllowed}
              planName={
                activeRole === 'admin'
                  ? 'Corprax team'
                  : planAccess.status.billing
                  ? `${planAccess.info.name} plan`
                  : hasAiTests(recruiterBusiness)
                  ? `${recruiterBusiness!.plan!.replace('-', ' ').replace(/^./, (c) => c.toUpperCase())} plan`
                  : 'Free plan'
              }
              turns={advisorTurns}
              onTurns={setAdvisorTurns}
              getHub={() =>
                companyHub({
                  business: activeRole === 'admin' ? undefined : recruiterBusiness,
                  jobs,
                  tests,
                  drafts: testDrafts,
                  candidates: allCandidates,
                  team,
                  assignments,
                  projects,
                  tasks: projectTasks,
                  mapSource,
                })
              }
              onAddToJob={addTestToJob}
              onCopyTestLink={copyTestLink}
              onNewChat={newHomeChat}
              chatHistory={chatHistory}
              onOpenChat={(chat) => switchHomeChat(chat)}
              onDeleteChat={deleteHomeChat}
              build={homeBuild}
              onBuild={setHomeBuild}
              // Build opens the AI test builder on the plan agreed in the chat; the finished test is reported back here
              onBuildPlan={(plan, chat, kind, jobId) => {
                // The plan's builder already open: it's in the corner. Built before: its autosaved draft opens
                const id = planDraftId(plan);
                if (generator) return showToast(generator.draftId === id || generator.resume?.id === id ? "It's open: find the AI test builder in the corner." : "You've got one being built already. Open it from the tab in the corner, and close it before starting another.");
                const kept = testDrafts.find((d) => d.id === id);
                if (kept) return openGenerator({ jobId: kept.jobId ?? jobId, resume: kept, fromHome: true });
                openGenerator({ plan, planChat: chat, kind, ...(jobId && { jobId }), fromHome: true, background: homeChatSummary(advisorTurns), draftId: id });
              }}
              planState={(plan) => {
                const id = planDraftId(plan);
                return generator && (generator.draftId === id || generator.resume?.id === id) ? 'open' : testDrafts.some((d) => d.id === id) ? 'draft' : undefined;
              }}
              onEditWithAI={(testId) => enhanceTest(testId)}
              onCreateTraining={(brief) => (aiAllowed ? setTrainingBuild({ brief }) : setPlansOpen(true))}
              onSendTest={sendTest}
              onUpdateTest={(test) => {
                // A change keeps the saved test's place: its id, owner, level family and kind
                const before = tests.find((t) => t.id === test.id);
                handleUpdateTest(
                  before
                    ? { ...before, ...test, id: before.id, type: before.type, ...(before.familyId && { familyId: before.familyId }), ...(before.businessId && { businessId: before.businessId, companyName: before.companyName }), ...(before.purpose && { purpose: before.purpose }) }
                    : test
                );
              }}
              seed={homeSeed}
              onSeedUsed={() => setHomeSeed(undefined)}
              candidates={allCandidates}
              onInvite={sendToCandidates}
              onPickTests={activeRole === 'recruiter' && recruiterBusiness ? setPickTestsFor : undefined}
              renderProfile={(personId, close) => {
                const person = allCandidates.find((c) => c.id === personId);
                return person ? (
                  <CandidateProfilePage
                    popup
                    person={person}
                    onInviteToJob={canInviteToJobs ? () => setInviteFor(person.id) : undefined}
                    onSendJobTest={activeRole === 'recruiter' ? (jobId, testId) => remindJobTest(jobId, testId, person.id) : undefined}
                    tests={tests}
                    candidates={allCandidates}
                    businesses={businesses}
                    business={leadsBusiness}
                    jobs={leadsJobs}
                    leadRows={leadRows}
                    onBack={close}
                    onOpenPage={() => {
                      close();
                      openPerson(personId);
                    }}
                    onOpenTest={(testId) => {
                      // Through the candidate's profile page, so Back from the test returns to their profile
                      close();
                      openPerson(personId);
                      openTestPage(testId);
                    }}
                    onOpenJob={(jobId) => {
                      close();
                      openBusinessJob(jobId);
                    }}
                  />
                ) : null;
              }}
              onContinue={(ready) => {
                // AI tests already built stay on the plan
                setTestPlan((prev) => ({ readyIds: ready.map((t) => t.id), ideas: prev?.ideas ?? [], suggestions: prev?.suggestions ?? [] }));
                setPlanOpen(true);
              }}
              onBuildIdea={(idea, picked, others) => {
                setTestPlan((prev) => ({
                  readyIds: picked.map((t) => t.id),
                  ideas: prev?.ideas.some((x) => x.idea.brief === idea.brief) ? prev.ideas : [...(prev?.ideas ?? []), { idea }],
                  suggestions: others,
                }));
                startPlanBuild(idea);
              }}
              onEditCopy={(test) => setDraftBuilder({ draft: test, isCopy: true, alsoAdd: [] })}
              onBuildWithAI={(brief, kind) =>
                // Everything is settled in the chat by now (the role, the kind, what to focus on), so building starts at
                // once, and Corprax is told what was said so it doesn't ask again
                openGenerator({ ...(brief && { seed: brief, autoSend: true }), ...(kind && { kind }), fromHome: true, background: homeChatSummary(advisorTurns) })
              }
              onCreateOwn={() => setDraftBuilder({ alsoAdd: [] })}
              onSeePlans={() => setPlansOpen(true)}
              onOpenTest={openTestPage}
              onGoTo={goToTab}
              onOpenTraining={(id) => (setTrainingFocus(id), goToTab('business-training'))}
            />
          )}

          {!detailPage && workClosedHere && <WorkComingSoon key={currentTab} page={currentTab as WorkSoonPage} onGoTo={goToTab} onHire={() => goToTab('business-home')} />}

          {!detailPage && !workClosedHere && activeRole !== 'candidate' && currentTab === 'business-work' && (
            <WorkHome
              business={recruiterBusiness}
              me={boardMe()}
              people={boardPeople()}
              projects={recruiterBusiness ? projects.filter((pr) => pr.businessId === recruiterBusiness.id) : []}
              tasks={recruiterBusiness ? projectTasks.filter((t) => t.businessId === recruiterBusiness.id) : []}
              // Everyone in Work has the chat; making a new board stays with managers and up (src/lib/workRoles.ts)
              onSaveProject={(pr) =>
                canManageBoards(myWorkRole) || projects.some((x) => x.id === pr.id) ? saveBoard(pr) : showToast('Only managers and up can make new boards. Ask one on your team.', 6000)
              }
              onSaveTask={saveBoardTask}
              onDeleteTask={deleteBoardTask}
              onGoTo={goToTab}
              onSolve={(sol) => {
                // The home chat's suggested solution, opened where it's built with the description typed in
                if (sol.kind === 'board') return goToTab('business-projects');
                if (sol.kind === 'hire') return goToTab('business-home');
                if (sol.kind === 'train') return goToTab('business-training');
                const area = sol.kind === 'automation' ? 'automations' : sol.kind === 'agent' ? 'agents' : sol.kind === 'connect' ? 'integrations' : 'map';
                const text = sol.kind === 'connect' ? undefined : sol.prompt;
                setMapRequest({ area, text, nonce: Date.now() });
                goToTab('business-map');
              }}
            />
          )}

          {!detailPage && !workClosedHere && activeRole !== 'candidate' && currentTab === 'business-agent-tests' && <AgentTestsPage />}

          {/* Company Map and Agents are the same operating environment, opened at a different area */}
          {/* Off the map page, the map still keeps up with the team and boards */}
          {recruiterBusiness && mapSource.kind !== 'demo' && canViewCompanyMap(activeRole) && !(!detailPage && !workClosedHere && (currentTab === 'business-map' || currentTab === 'business-agents' || currentTab === 'business-automations')) && (
            <TeamOnMapSync source={mapSource} boards={mapBoards} members={mapMembers} owners={mapBoardOwners} />
          )}
          {!detailPage && !workClosedHere && (currentTab === 'business-map' || currentTab === 'business-agents' || currentTab === 'business-automations') && canViewCompanyMap(activeRole) && (
            // Fills the window under the phone bar, like the home chat. Demo data until a company maps itself (Phase 2)
            <div className="h-[calc(100dvh-3.5rem-1px)] lg:h-[100dvh]">
              <React.Suspense fallback={<div className="h-full grid place-items-center"><Pulse label="Loading the Company Map" /></div>}>
                <CompanyMapPage
                  key={currentTab}
                  initialArea={currentTab === 'business-agents' ? 'agents' : currentTab === 'business-automations' ? 'automations' : 'map'}
                  source={mapSource}
                  colleagues={mapColleagues}
                  onGoTo={goToTab}
                  about={account?.companySetup?.about}
                  request={mapRequest}
                  onRequestDone={() => setMapRequest(undefined)}
                  boards={mapBoards}
                  members={mapMembers}
                  boardOwners={mapBoardOwners}
                  onBoardsOffMap={(ids) => setProjects((prev) => prev.map((pr) => (ids.includes(pr.id) ? { ...pr, onMap: false } : pr)))}
                  mapOnly={workLocked}
                  jobSims={tests.filter((t) => isJobSim(t) && (isPraxaAdmin || activeRole === 'admin' || (!!recruiterBusiness && t.businessId === recruiterBusiness.id)))}
                  crm={
                    recruiterBusiness
                      ? {
                          boards: projects.filter((pr) => pr.businessId === recruiterBusiness.id),
                          tasks: projectTasks.filter((t) => t.businessId === recruiterBusiness.id),
                          people: boardPeople(),
                          by: staffUser.name,
                          saveProject: saveBoard,
                          saveTask: saveBoardTask,
                          deleteTask: deleteBoardTask,
                        }
                      : undefined
                  }
                />
              </React.Suspense>
            </div>
          )}

          {/* My work in Work: what the company sent this person (training, tests, documents, certificates), for everyone at
              it, job seekers on its team included (user, 2026-12-18) */}
          {!detailPage && activeRole !== 'candidate' && currentTab === 'business-mywork' && (() => {
            const myUid = account?.uid ?? staffUser.id;
            const mine = team.filter((m) => m.status === 'active' && m.uid === myUid);
            return (
              <WorkPage
                invitations={[]}
                memberships={mine}
                assignments={assignments.filter((a) => a.uid === myUid && (!recruiterBusiness || a.businessId === recruiterBusiness.id))}
                tests={tests}
                businesses={businesses}
                personName={staffUser.name}
                onRespond={respondToTeam}
                onLeave={(m: TeamMember) => leaveTeamOf(m.id, m.companyName).catch(reportCloudError)}
                onStart={(assignment: Assignment, test: AssessmentTest) => setAssignmentRun({ assignment, test })}
                onFindTests={() => goToTab('business-tests')}
                onOpenCourse={openCoursePage}
                myUid={myUid}
              />
            );
          })()}

          {!detailPage && activeRole !== 'candidate' && currentTab === 'business-training' && (
            <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
              {recruiterBusiness ? (
                trainingView
              ) : (
                <p className="text-sm text-slate-500">Training belongs to a company. Switch to a company's view to make and send training.</p>
              )}
            </div>
          )}

          {!detailPage && !workClosedHere && activeRole !== 'candidate' && currentTab === 'business-projects' && (
            // The workspace uses the whole screen, as a CRM does; boards' tables run on into the right padding (--board-bleed)
            <div className="w-full px-4 sm:px-6 lg:px-8 py-6 [--board-bleed:1rem] sm:[--board-bleed:1.5rem] lg:[--board-bleed:2rem]">
              {recruiterBusiness ? (
                <ProjectsPage
                  canDeleteBoards={canManageBoards(myWorkRole)}
                  crmOnly={workCrmOnly}
                  business={recruiterBusiness}
                  me={{ uid: account?.uid ?? staffUser.id, name: staffUser.name, pic: staffUser.avatarUrl }}
                  people={[
                    { uid: account?.uid ?? staffUser.id, name: `${staffUser.name} (you)`, pic: staffUser.avatarUrl },
                    ...ourTeam
                      .filter((m) => m.status === 'active' && m.uid && m.uid !== (account?.uid ?? staffUser.id))
                      .map((m) => {
                        const p = allCandidates.find((c) => c.id === m.uid);
                        return { uid: m.uid!, name: p?.name ?? m.name, pic: p?.avatarUrl };
                      }),
                  ]}
                  projects={projects.filter((pr) => pr.businessId === recruiterBusiness.id)}
                  projectTasks={projectTasks.filter((t) => t.businessId === recruiterBusiness.id)}
                  onSaveProject={(pr) => setProjects((prev) => (prev.some((x) => x.id === pr.id) ? prev.map((x) => (x.id === pr.id ? pr : x)) : [...prev, pr]))}
                  onDeleteProject={(pr) => {
                    setProjectTasks((prev) => prev.filter((t) => t.projectId !== pr.id));
                    setProjects((prev) => prev.filter((x) => x.id !== pr.id));
                  }}
                  onSaveTask={(t) => setProjectTasks((prev) => (prev.some((x) => x.id === t.id) ? prev.map((x) => (x.id === t.id ? t : x)) : [...prev, t]))}
                  onDeleteTask={(t) => setProjectTasks((prev) => prev.filter((x) => x.id !== t.id))}
                  onInviteTeam={() => goToTab('business-team')}
                  extraNav={[{ id: 'team', label: 'Team', icon: Users, count: ourTeam.filter((m) => m.status === 'active').length, badge: joinRequests.length + teamRequests.length, render: () => teamPageFor(recruiterBusiness) }]}
                />
              ) : (
                <p className="text-sm text-slate-500">Projects belong to a company. Switch to a company's view to plan your team's work.</p>
              )}
            </div>
          )}

          {!detailPage && activeRole !== 'candidate' && currentTab === 'business-team' && (
            <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
              {recruiterBusiness ? (
                teamPageFor(recruiterBusiness)
              ) : (
                <p className="text-sm text-slate-500">Teams belong to a company. Switch to a company's view to invite people and send them training.</p>
              )}
            </div>
          )}

          {!detailPage && activeRole !== 'candidate' && currentTab === 'business-jobs' && (
            <BusinessJobs
              key={activeRole}
              business={activeRole === 'admin' ? undefined : recruiterBusiness}
              businesses={businesses}
              jobs={jobs}
              tests={tests}
              candidates={allCandidates}
              selectedJobId={selectedJobId}
              shareJobId={shareJobId}
              onShareOpened={() => setShareJobId(null)}
              onSelect={openBusinessJob}
              onCreateJob={(job) => {
                if (job.status === 'active' && (jobLimitHit(job.id) || libraryJobSimHit(job.testIds, allJobs.find((j) => j.id === job.id)?.testIds))) return saveJobDraft(job);
                upsertJob(job);
                // Posted: straight on to sending it
                setShareJobId(job.id);
              }}
              onSaveJobDraft={saveJobDraft}
              onBuildTestWithAI={buildTestForJob}
              onContinueJobDraft={setJobFormDraftId}
              testDrafts={visibleDrafts}
              onContinueTestDraft={(d) => openGenerator({ jobId: d.jobId, resume: d, ...(d.jobId && { returnToJob: d.jobId }) })}
              onEditTests={(jobId) => setEditingTests({ jobId, addTestIds: [] })}
              onSuggestTests={(jobId) => {
                const job = jobs.find((j) => j.id === jobId);
                if (job) startInChat(`Create a test for this job:\n\n${jobBrief(job)}`, jobId);
              }}
              onEditTest={(jobId, testId) => editOwnTest(testId, jobId)}
              onUpdateJobRequirements={handleUpdateJobRequirements}
              onUpdateJobSector={handleUpdateJobSector}
              onInviteToTeam={recruiterBusiness && activeRole === 'recruiter' ? inviteCandidateToTeam : undefined}
              onUpdateJob={
                activeRole === 'recruiter' || activeRole === 'admin'
                  ? (next) => {
                      setJobs((prev) => prev.map((j) => (j.id === next.id ? next : j)));
                      showToast('Job updated.');
                    }
                  : undefined
              }
              onUpdateJobVisibility={(jobId, visibility) => {
                setJobs((prev) => prev.map((j) => (j.id === jobId ? { ...j, visibility } : j)));
                showToast(visibility === 'invite' ? 'Invite only: off the job board. Only people you invite or send the link to can open it.' : 'On the job board for everyone.');
              }}
              onUpdateCompanySector={
                // The owner's to change, saved on the company's record
                activeRole === 'recruiter' && company && account && company.ownerUid === account.uid
                  ? (next) =>
                      updateCompanySector(company.id, next).then(
                        () => showToast(`Your sector is now ${sectorLabel(next)}. New jobs start in it.`),
                        (err) => showToast(accountError(err))
                      )
                  : undefined
              }
              onEmail={handleEmailJob}
              onInvite={handleInviteToJob}
              onOpenPerson={openPerson}
              onOpenPersonForJob={openPersonFor}
              onOpenTest={openTestPage}
              leadRows={leadRows}
              onUpdateLead={handleUpdateLead}
              onTryTest={startJobTest}
              trials={ourTrials}
              trialUser={trialUser}
              onCloseJob={(jobId) => {
                setJobs((prev) => prev.map((j) => (j.id === jobId ? { ...j, status: 'filled' } : j)));
                showToast('Job closed. Its candidates and results are kept, and you can reopen it.');
              }}
              onReopenJob={(jobId) => {
                const job = allJobs.find((j) => j.id === jobId);
                if (!job || jobLimitHit(jobId) || libraryJobSimHit(job.testIds, job.testIds)) return;
                setJobs((prev) => prev.map((j) => (j.id === jobId ? { ...j, status: 'active' } : j)));
                showToast('Job reopened.');
              }}
              onDeleteJob={(jobId) => {
                const job = jobs.find((j) => j.id === jobId);
                setJobs((prev) => prev.filter((j) => j.id !== jobId));
                if (selectedJobId === jobId) openBusinessJob(null);
                if (job) showToast(`${job.title} deleted.`);
              }}
            />
          )}

          {!detailPage && candidatePagePerson && (
            <CandidateProfilePage
              key={candidatePagePerson.id}
              person={candidatePagePerson}
              onInviteToJob={canInviteToJobs ? () => setInviteFor(candidatePagePerson.id) : undefined}
              onSendJobTest={activeRole === 'recruiter' ? (jobId, testId) => remindJobTest(jobId, testId, candidatePagePerson.id) : undefined}
              tests={tests}
              candidates={allCandidates}
              businesses={businesses}
              business={leadsBusiness}
              jobs={leadsJobs}
              leadRows={leadRows}
              onBack={closeCandidatePage}
              onOpenTest={openTestPage}
              onOpenJob={openBusinessJob}
            />
          )}

          {!detailPage && !candidatePagePerson && activeRole !== 'candidate' && businessSection && (
            <RecruiterPortal
              key={activeRole}
              section={businessSection}
              onOpenTest={openTestPage}
              recruiter={staffUser}
              business={activeRole === 'admin' ? undefined : recruiterBusiness}
              onEditBusiness={activeRole !== 'admin' && canEditBusiness(recruiterBusiness) ? (info: BusinessInfo) => editBusiness(recruiterBusiness!.id, info) : undefined}
              businesses={businesses}
              jobs={jobs}
              allCandidates={allCandidates}
              tests={tests}
              onCreateTest={handleCreateTest}
              onUpdateTest={handleUpdateTest}
              onDeleteTest={(testId) => {
                const test = tests.find((t) => t.id === testId);
                setTests((prev) => prev.filter((t) => t.id !== testId));
                // No job keeps asking for a test that's gone
                setJobs((prev) => prev.map((j) => (j.testIds.includes(testId) ? { ...j, testIds: j.testIds.filter((id) => id !== testId) } : j)));
                if (test) showToast(`${test.title} deleted.`);
              }}
              onGenerateTest={(seed) => startInChat(seed || 'I want to create a test.')}
              onSendTest={sendTest}
              hiddenTests={hiddenTestsOf(activeRole === 'admin' ? undefined : recruiterBusiness)}
              onHideTest={activeRole === 'admin' ? undefined : hideTest}
              onCopyAndEdit={(copy) => {
                handleCreateTest(copy);
                setEditWhenSaved(copy.id);
                showToast(`Making your own copy of ${copy.title} to edit…`);
              }}
              drafts={visibleDrafts}
              onSaveDraft={saveTestDraft}
              onDeleteDraft={deleteTestDraft}
              // A test drafted for a job still being written goes back to that job's form when it's done
              onContinueDraft={(d) => openGenerator({ jobId: d.jobId, resume: d, ...(d.jobId && allJobs.find((j) => j.id === d.jobId)?.status === 'draft' && { returnToJob: d.jobId }) })}
              onEditDraftByHand={(d) => setDraftBuilder({ draft: d.test, jobId: d.jobId, alsoAdd: [], record: d })}
              onEditOwnTest={editOwnTest}
              {...(adminAsCompany && activeRole === 'recruiter' && { companyPicker: { onPick: setAdminCompanyId } })}
              onEditWithAI={(testId) => enhanceTest(testId)}
              onEditByHand={(testId) => {
                const test = tests.find((t) => t.id === testId);
                if (test) setDraftBuilder({ draft: test, alsoAdd: [] });
              }}
              browse={
                planAccess.can('pool-search') ? (
                  <BrowseCandidates candidates={allCandidates} onOpenPerson={openPerson} onInvite={canInviteToJobs ? setInviteFor : undefined} />
                ) : (
                  <Locked feature="pool-search" title="Search Corprax’s pool of tested candidates">
                    Find people who already scored well on the tests your role needs, and invite them to apply.
                  </Locked>
                )
              }
              outcomes={
                activeRole === 'recruiter' ? (
                  <HireCheckIns
                    rows={allLeadRows}
                    onSave={(row, c) => {
                      handleUpdateLead(row, { checkIns: [...(row.lead?.checkIns ?? []).filter((x) => x.day !== c.day), c] });
                      showToast(`Saved. Thanks: this is how Corprax shows which scores predict good hires.`);
                    }}
                  />
                ) : activeRole === 'admin' ? (
                  <OutcomeSummary rows={allLeadRows} />
                ) : undefined
              }
              leads={
                <LeadsPage
                  business={leadsBusiness}
                  jobs={leadsJobs}
                  rows={leadRows}
                  onUpdateLead={handleUpdateLead}
                  onOpenPerson={openPerson}
                  onOpenJobLeads={openJobLeads}
                  tests={tests}
                  onInviteToTeam={recruiterBusiness && activeRole === 'recruiter' ? inviteCandidateToTeam : undefined}
                />
              }
            />
          )}
          </>
          )}
        </main>

        {!chatHome && <footer className="border-t border-slate-200 bg-white py-6 px-6 text-xs text-slate-500">
          <div className="max-w-7xl mx-auto flex flex-wrap items-center gap-2">
            <BrandWordmark size="sm" />
            <span>&middot; {onHireHost ? 'Get hired for what you can do' : 'Skills-based hiring'}</span>
            <span>&middot; By Ad Astra Network</span>
            {/* The pages kept out of a visitor's menu */}
            {isVisitor && (
              <nav className="flex items-center gap-4 ml-4" aria-label="More">
                {(
                  [
                    ['ranked', 'Leaderboards'],
                    ['learn', 'Courses'],
                  ] as const
                ).map(([tab, label]) => (
                  <button key={tab} onClick={() => goToTab(tab)} className="hover:text-slate-900">
                    {label}
                  </button>
                ))}
                <a href="/resources/" className="hover:text-slate-900">Resources</a>
              </nav>
            )}
            <a href="/privacy/" className="ml-4 hover:text-slate-900">Privacy</a>
            <a href="/terms/" className="ml-3 hover:text-slate-900">Terms</a>
            <CurrencyPicker className="ml-auto" />
            {!firebaseEnabled && (
              <button onClick={handleResetData} className="ml-4 text-slate-400 hover:text-slate-700 transition-colors">
                Reset demo data
              </button>
            )}
          </div>
        </footer>}
      </div>

      {authDialog && <AuthDialog initialMode={authDialog.mode} reason={authDialog.reason} initialRole={authDialog.role} onClose={() => setAuthDialog(null)} />}

      {celebrate && (
        <PaidCelebration
          plan={celebrate === 'paid' ? null : celebrate}
          onClose={() => setCelebrate(null)}
          onGoToJobs={() => {
            setCelebrate(null);
            goToTab('business-jobs');
          }}
        />
      )}
      {plansReason !== null && <PlansDialog reason={plansReason} access={planAccess} onClose={() => setPlansReason(null)} onDone={(text) => showToast(text)}
        {...(previewing && { onPreview: (plan) => setPlanPreview({ plan, used: 0, credit: planPreview?.credit ?? 0 }) })} />}

      {attachTestId && (
        <AttachToJobDialog
          title={tests.find((t) => t.id === attachTestId)?.title ?? 'This simulation'}
          jobs={ourJobs.filter((j) => !isClosedJob(j))}
          onPickJob={(jobId) => {
            // They already said which test: it's added as the job is set up, with no picking again, then straight to sending
            // (user, 2026-12-22). The job's test settings stay as they are, and can be changed from the job
            const job = ourJobs.find((j) => j.id === jobId);
            setAttachTestId(null);
            if (!job || !handleSaveJobTests(jobId, { testIds: [...new Set([...job.testIds, attachTestId])], testsRequired: job.testsRequired ?? true })) return;
            showToast(`Added to ${job.title}. Now send it to candidates.`);
            setShareJobId(jobId);
            openBusinessJob(jobId);
          }}
          onNewJob={() => {
            const ad = advisorTurns.find((t) => t.role === 'user' && t.text.trim().length >= 250)?.text.trim();
            if (ad) setPlanJobAd({ title: readJobAd(ad).title, description: ad });
            setJobForSend(true);
            setPlanJobTests([attachTestId]);
            setAttachTestId(null);
          }}
          onClose={() => setAttachTestId(null)}
        />
      )}
      {editingTests && (
        <JobTestsEditor
          jobs={jobs.filter((j) =>
            editingTests.jobId ? j.id === editingTests.jobId : activeRole === 'admin' || j.businessId === recruiterBusiness?.id
          )}
          tests={tests}
          isListed={listed}
          addTestIds={editingTests.addTestIds}
          onSave={(jobId, change) => {
            setEditingTests(null);
            if (!handleSaveJobTests(jobId, change)) return;
            // Tests added: straight on to sending them
            setShareJobId(jobId);
            openBusinessJob(jobId);
          }}
          onCancel={() => setEditingTests(null)}
        />
      )}

      {/* The test plan shows on the company home, and steps aside while a test is built, viewed or added to a job */}
      {testPlan && planOpen && !generator && !draftBuilder && !editingTests && !planJobTests && !detailPage && currentTab === 'business-home' && (
        <TestPlanDialog
          plan={testPlan}
          tests={tests}
          hasJobs={ourJobs.length > 0}
          onChange={setTestPlan}
          onBuild={(idea) => {
            setTestPlan((p) => (p && !p.ideas.some((x) => x.idea.brief === idea.brief) ? { ...p, ideas: [...p.ideas, { idea }] } : p));
            startPlanBuild(idea);
          }}
          onOpenTest={openTestPage}
          onCreateJob={setPlanJobTests}
          onAddToJob={(ids) => {
            setEditingTests({ addTestIds: ids });
            setTestPlan(null);
            setPlanOpen(false);
          }}
          onBack={() => setPlanOpen(false)}
        />
      )}

      {teamInvited && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm" onClick={() => setTeamInvited(null)}>
          <div role="dialog" aria-label="Invited to your team" onClick={(e) => e.stopPropagation()} className="w-full max-w-sm bg-white rounded-2xl shadow-2xl p-6 space-y-4 text-center">
            <span className="mx-auto w-12 h-12 rounded-full bg-emerald-50 text-emerald-600 grid place-items-center">
              <DoneMark className="w-6 h-6" />
            </span>
            <div className="space-y-1.5">
              <h3 className="text-base font-bold text-slate-900">{teamInvited.name} is invited to your team</h3>
              <p className="text-sm text-slate-600">
                Once they accept, {teamInvited.name} will have access to {teamInvited.company}'s company page on Corprax: your Work, and the training, tests and tasks you send them.
              </p>
              <p className="text-xs text-slate-500">They'll see the invitation on their Corprax home. Manage your team under Team.</p>
            </div>
            <div className="flex gap-2">
              <button onClick={() => (setTeamInvited(null), goToTab('business-team'))} className="flex-1 h-10 rounded-lg border border-slate-300 text-sm font-semibold text-slate-700 hover:bg-slate-50">
                Go to Team
              </button>
              <button onClick={() => setTeamInvited(null)} className="flex-1 h-10 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold">
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {jobFormDraftId && !generator && allJobs.find((j) => j.id === jobFormDraftId) && (
        <JobForm
          key={jobFormDraftId}
          businesses={recruiterBusiness && activeRole !== 'admin' ? [recruiterBusiness] : businesses}
          postedBy={activeRole === 'admin' ? 'vetter' : 'company'}
          tests={tests}
          isListed={listed}
          initialJob={allJobs.find((j) => j.id === jobFormDraftId)}
          testDrafts={visibleDrafts.filter((d) => d.jobId === jobFormDraftId).map((d) => ({ id: d.id, title: d.test.title }))}
          onContinueTestDraft={(id) => {
            const d = visibleDrafts.find((x) => x.id === id);
            if (!d) return;
            setJobFormDraftId(null);
            openGenerator({ jobId: jobFormDraftId, resume: d, returnToJob: jobFormDraftId });
          }}
          onSaveDraft={(job) => {
            saveJobDraft(job);
            setJobFormDraftId(null);
          }}
          onBuildWithAI={buildTestForJob}
          onSave={publishJob}
          onCancel={() => setJobFormDraftId(null)}
        />
      )}

      {pickTestsFor && pickTestsFor.length > 0 && recruiterBusiness && (
        <SendTestsDialog
          who={pickTestsFor.length === 1 ? allCandidates.find((c) => c.id === pickTestsFor[0])?.name ?? 'them' : `${pickTestsFor.length} candidates`}
          tests={tests}
          businessId={recruiterBusiness.id}
          onSend={(testIds) => sendToCandidates(`tests:${testIds.join(',')}`, pickTestsFor)}
          onClose={() => setPickTestsFor(null)}
        />
      )}

      {candidatesTestId && recruiterBusiness && tests.find((t) => t.id === candidatesTestId) && (
        <SendToCandidatesDialog
          test={tests.find((t) => t.id === candidatesTestId)!}
          candidates={allCandidates}
          alreadySent={(id) => ourJobs.some((j) => j.status === 'active' && j.testIds.includes(candidatesTestId) && j.invitations.some((i) => i.candidateId === id))}
          onSend={(ids) => sendToCandidates(`test:${candidatesTestId}`, ids)}
          onClose={() => setCandidatesTestId(null)}
        />
      )}

      {staffTestId && recruiterBusiness && tests.find((t) => t.id === staffTestId) && (
        <SendToStaffDialog
          test={tests.find((t) => t.id === staffTestId)!}
          team={ourTeam}
          nameOf={(m) => allCandidates.find((c) => c.id === m.uid)?.name ?? m.name}
          picOf={(m) => allCandidates.find((c) => c.id === m.uid)?.avatarUrl}
          onSend={(members, emails, due, note) => sendToStaff(tests.find((t) => t.id === staffTestId)!, members, emails, due, note)}
          onClose={() => setStaffTestId(null)}
        />
      )}

      {invitePerson && recruiterBusiness && (
        <InviteToJobDialog
          person={invitePerson}
          jobs={jobs.filter((j) => j.businessId === recruiterBusiness.id)}
          tests={tests}
          onInvite={(job) => {
            handleInviteToJob(job.id, [invitePerson.id]);
            showToast(`Invited ${invitePerson.name} to ${job.title}. They'll see it on their home and in their notifications.`);
          }}
          onNewJob={() => {
            setInviteJobFor(invitePerson.id);
            setInviteFor(null);
          }}
          onPickTests={
            activeRole === 'recruiter'
              ? () => {
                  setPickTestsFor([invitePerson.id]);
                  setInviteFor(null);
                }
              : undefined
          }
          onClose={() => setInviteFor(null)}
        />
      )}

      {inviteJobPerson && recruiterBusiness && (
        <JobForm
          businesses={[recruiterBusiness]}
          postedBy={activeRole === 'admin' ? 'vetter' : 'company'}
          tests={tests}
          isListed={listed}
          initialVisibility="invite"
          initialTitle={inviteJobPerson.targetRole ?? ''}
          onSave={(job) => {
            // The job first, then the invitation, which the rules check against the saved job
            Promise.resolve(handleCreateJob(job)).then(() => handleInviteToJob(job.id, [inviteJobPerson.id]));
            showToast(`"${job.title}" is posted, invite only, and ${inviteJobPerson.name} is invited.`);
            setInviteJobFor(null);
          }}
          onCancel={() => setInviteJobFor(null)}
        />
      )}

      {planJobTests && (
        <JobForm
          businesses={recruiterBusiness && activeRole !== 'admin' ? [recruiterBusiness] : businesses}
          postedBy={activeRole === 'admin' ? 'vetter' : 'company'}
          tests={tests}
          isListed={listed}
          initialTestIds={planJobTests}
          initialTitle={planJobAd?.title ?? roleOfTest(tests.find((t) => t.id === planJobTests[0]))}
          initialDescription={planJobAd?.description}
          onSave={(job) => {
            handleCreateJob(job);
            setShareJobId(job.id);
            setPlanJobTests(null);
            if (!jobForSend) {
              setTestPlan(null);
              setPlanOpen(false);
            }
            setJobForSend(false);
            setPlanJobAd(null);
            showToast(`"${job.title}" is posted with ${job.testIds.length} ${job.testIds.length === 1 ? 'test' : 'tests'}. Now send it to candidates.`);
            openBusinessJob(job.id);
          }}
          onCancel={() => (setPlanJobTests(null), setJobForSend(false), setPlanJobAd(null))}
        />
      )}

      {generator && (
        <TestGenerator
          job={generator.jobId ? jobs.find((j) => j.id === generator.jobId) : undefined}
          business={testOwnerFor(generator.jobId)}
          tests={tests}
          onOpenTest={(testId) => {
            setGenerator(null);
            if (builderSlot) clearBuilder(builderSlot);
            if (generator.fromHome) reportBuild();
            // Built from the job form: back to the form, the test on it
            if (generator.returnToJob) return setJobFormDraftId(generator.returnToJob);
            openTestPage(testId);
          }}
          resume={generator.resume}
          editing={generator.editTestId ? tests.find((t) => t.id === generator.editTestId) : undefined}
          onUpdateTest={(test) => {
            handleUpdateTest(test);
            deleteTestDraft(generator.resume?.id);
            deleteTestDraft(autoDraft.current);
            showToast(`Changes to "${test.title}" saved.`);
          }}
          seed={generator.seed}
          autoSend={generator.autoSend}
          background={generator.background}
          kind={generator.kind}
          plan={generator.plan}
          planChat={generator.planChat}
          restore={generator.restore}
          draftId={generator.draftId}
          onAutoSave={(record) => {
            autoDraft.current = record.id;
            void saveTestDraft(record);
            // Closed without saving, the home chat says it's kept as a draft
            if (!record.editsTestId && !builtInCreator.current?.testId) builtInCreator.current = { test: record.test, kind: record.kind ?? generator.kind ?? 'simulation', draft: true };
          }}
          onSession={(state) => {
            if (builderSlot) saveBuilderState(builderSlot, state);
          }}
          onSaveDraft={async (record) => {
            const ok = await saveTestDraft(record);
            if (ok && !record.editsTestId) builtInCreator.current = { test: record.test, kind: record.kind ?? generator.kind ?? 'simulation', draft: true };
            return ok;
          }}
          onSaveTest={(test, kind) => {
            const id = saveNewTest(test);
            builtInCreator.current = { test, kind, testId: id };
            deleteTestDraft(generator.resume?.id);
            deleteTestDraft(autoDraft.current);
            if (!generator.jobId) showToast(test.purpose === 'training' ? `"${test.title}" saved to your training.` : test.purpose === 'hiring' ? `"${test.title}" saved as a job simulation. Add it to a job, or copy its link to send it on its own.` : `"${test.title}" saved to your tests.`);
            markPlanBuilt(id);
            return id;
          }}
          onAddToJob={addTestsToJob}
          onSendTest={sendTest}
          onEditDraft={(draft, alsoAdd, record) => {
            planToBuilder.current = true;
            setDraftBuilder({ draft, jobId: generator.jobId, alsoAdd, record });
          }}
          onClose={() => {
            setGenerator(null);
            if (builderSlot) clearBuilder(builderSlot);
            if (generator.fromHome) reportBuild();
            if (generator.returnToJob) setJobFormDraftId(generator.returnToJob);
            if (!planToBuilder.current) setPlanBuilding(null);
            planToBuilder.current = false;
          }}
        />
      )}

      {draftBuilder && (
        <TestBuilder
          business={testOwnerFor(draftBuilder.jobId)}
          draft={draftBuilder.draft}
          isCopy={draftBuilder.isCopy}
          onSaveDraft={async (test) => {
            const base = draftBuilder.record;
            const record = base ? { ...base, test } : { id: `draft-${Date.now()}`, businessId: testOwnerFor(draftBuilder.jobId)?.id ?? '', ...(draftBuilder.jobId && { jobId: draftBuilder.jobId }), test, updatedAt: '' };
            if (await saveTestDraft(record)) setDraftBuilder(null);
          }}
          onSave={(test) => {
            // Changes to a saved test, carried over from the chat, go over it rather than beside it
            if (tests.some((t) => t.id === test.id)) {
              handleUpdateTest(test);
              deleteTestDraft(draftBuilder.record?.id);
              showToast(`Changes to "${test.title}" saved.`);
              setDraftBuilder(null);
              return;
            }
            handleCreateTest(test);
            deleteTestDraft(draftBuilder.record?.id);
            if (draftBuilder.jobId) addTestsToJob(draftBuilder.jobId, [test.id, ...draftBuilder.alsoAdd]);
            else showToast(draftBuilder.isCopy ? `"${test.title}" saved as a new test of your own. The library's test is unchanged.` : `"${test.title}" saved to your tests.`);
            markPlanBuilt(test.id);
            setDraftBuilder(null);
          }}
          onCancel={() => (setDraftBuilder(null), setPlanBuilding(null))}
          // A company's saved test, however it was made: to the test chat with whatever's been changed here
          onEnhance={(() => {
            const saved = tests.find((t) => t.id === draftBuilder.draft?.id);
            const companys = saved?.type === 'custom' && !!saved.businessId && saved.businessId === recruiterBusiness?.id;
            // The Corprax team's own library tests, made in the app, too
            const vetters = (activeRole === 'admin' || account?.role === 'admin') && !!saved && saved.type !== 'custom';
            if (!saved || draftBuilder.isCopy || !(companys || vetters)) return undefined;
            return (test: AssessmentTest) => {
              if (!aiAllowed) return setPlansOpen(true);
              const jobId = draftBuilder.jobId;
              setDraftBuilder(null);
              openGenerator({ jobId, resume: { id: `draft-${Date.now()}`, businessId: saved.businessId ?? '', ...(jobId && { jobId }), editsTestId: saved.id, test: { ...test, id: saved.id }, updatedAt: '' } });
            };
          })()}
        />
      )}

      {activeTest && (
        <TestRunner
          test={activeTest}
          // A company's own test shows its logo (or its name) on the desktop; Corprax's library tests show Corprax's
          wallpaper={companyWallpaper(activeTest)}
          brand={(() => {
            // A job's company on the Scale plan puts its own name and logo on the test
            const biz = activeTestJobId ? businesses.find((b) => b.id === jobs.find((j) => j.id === activeTestJobId)?.businessId) : undefined;
            return biz && (PAYWALLS_OFF || (biz.plan && biz.plan !== 'free' && hasFeature(biz.plan, 'branding'))) ? { name: biz.name, ...(biz.logo && { logo: biz.logo }) } : undefined;
          })()}
          onClose={() => {
            setActiveTest(null);
            setActiveTestJobId(null);
            setActiveAttempt(null);
          }}
          onBegin={isVisitor ? (agreed) => markGuestTry(activeTest.id, agreed) : activeTestJobId ? (agreed) => recordJobTestStart(activeTest, activeTestJobId, agreed) : isPublic(activeTest) ? (agreed) => recordTestStart(activeTest, agreed) : undefined}
          getRankFor={!isVisitor && isPublic(activeTest) ? (score) => rankFor(activeTest.id, score) : undefined}
          retakeDays={!isVisitor && !activeTestJobId && isPublic(activeTest) ? RETAKE_DAYS : undefined}
          onSawAll={!isVisitor && !activeTestJobId && isPublic(activeTest) ? () => recordSawAll(activeTest) : undefined}
          guest={
            isVisitor
              ? {
                  onSignUp: () => {
                    setActiveTest(null);
                    joinForFeedback();
                  },
                }
              : undefined
          }
          attempt={activeAttempt ?? undefined}
          onComplete={handleCompleteTest}
          onPractice={isJobSim(activeTest) ? () => setPracticeOpen(true) : undefined}
        />
      )}

      {/* A test finished before signing up, on any page but its own and jobs' (which have a card for it) */}
      {guestWaiting && !activeTest && !authDialog && testPageTest?.id !== guestWaiting.testId && !jobPageId && (
        <div className="fixed inset-x-3 bottom-3 z-40 mx-auto max-w-xl rounded-2xl border border-slate-200 bg-white shadow-lg px-4 py-3 flex items-center gap-3" data-ref="guest-waiting">
          <p className="min-w-0 flex-1 text-sm text-slate-700">Your answers to {guestWaiting.testTitle} are saved. Create a free account to see your feedback.</p>
          <button onClick={joinForFeedback} className="shrink-0 h-9 px-4 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold whitespace-nowrap">
            Create account
          </button>
        </div>
      )}

      {guestDone && !isVisitor && !authDialog && (() => {
        // The job simulation for the job that test was for, unless they've done it
        const roles = tests.find((t) => t.id === guestDone.testId)?.roles ?? [];
        const wanted = candidate.targetRole && roles.includes(candidate.targetRole) ? [candidate.targetRole] : roles;
        const next = wanted
          .map((r) => tests.find((t) => isPublic(t) && isJobSim(t) && t.roles?.includes(r) && !testHidden(libraryVisibility, t)))
          .find((t) => t && !candidate.testResults.some((r) => r.testId === t.id));
        const leave = (go?: () => void) => (setGuestDone(null), go?.());
        return (
          <GuestFeedback
            title={guestDone.testTitle}
            answers={guestDone.answers}
            next={next}
            onNext={() => leave(() => next && openTestPage(next.id))}
            onJobs={() => leave(() => goToTab('jobs'))}
            onClose={() => leave()}
          />
        );
      })()}

      {adminRun && <TestRunner test={adminRun} preview instant onClose={() => setAdminRun(null)} onComplete={() => setAdminRun(null)} />}

      {/* The job simulation practice, over the real one's start screen: nothing scored or saved */}
      {practiceOpen && (
        <TestRunner test={PRACTICE_SIM} preview practice onClose={() => setPracticeOpen(false)} onComplete={() => setPracticeOpen(false)} />
      )}

      {assignmentRun?.test.guide && (
        <TrainingRunner
          test={assignmentRun.test}
          onClose={() => setAssignmentRun(null)}
          onBegin={() => !assignmentRun.assignment.startedAt && updateAssignment(assignmentRun.assignment.id, { startedAt: new Date().toISOString() })}
          onFinish={(score, seconds) => finishAssignment(assignmentRun.assignment, assignmentRun.test, score, seconds)}
        />
      )}
      {assignmentRun && !assignmentRun.test.guide && (
        <TestRunner
          test={assignmentRun.test}
          training={assignmentRun.test.purpose === 'training'}
          savedNote={`Shared with ${assignmentRun.assignment.companyName} only. It isn't on your profile or any leaderboard.`}
          onClose={() => setAssignmentRun(null)}
          onBegin={() => !assignmentRun.assignment.startedAt && updateAssignment(assignmentRun.assignment.id, { startedAt: new Date().toISOString() })}
          onComplete={(_testId, score, durationSeconds, _integrity, _breakdown, answers) => finishAssignment(assignmentRun.assignment, assignmentRun.test, score, durationSeconds, answers)}
        />
      )}

      {trialTest?.test.guide && <TrainingRunner test={trialTest.test} preview onClose={() => setTrialTest(null)} />}
      {trialTest && !trialTest.test.guide && (
        <TestRunner
          test={trialTest.test}
          wallpaper={companyWallpaper(trialTest.test)}
          training={trialTest.test.purpose === 'training'}
          savedNote="Saved for your team as a trial. It isn't on any leaderboard or among any job's candidates."
          onClose={() => setTrialTest(null)}
          onComplete={(testId, score, durationSeconds) => {
            saveTrial(testId, score, durationSeconds, trialTest.jobId);
          }}
        />
      )}

      {/* A candidate opened by a company from a job or a leaderboard: their profile over the page, why they fit first */}
      {profilePopup && activeRole !== 'candidate' && (() => {
        const person = allCandidates.find((c) => c.id === profilePopup.personId);
        if (!person) return null;
        const close = () => setProfilePopup(null);
        return (
          <CandidateProfilePage
            popup
            person={person}
            onInviteToJob={canInviteToJobs ? () => setInviteFor(person.id) : undefined}
                    onSendJobTest={activeRole === 'recruiter' ? (jobId, testId) => remindJobTest(jobId, testId, person.id) : undefined}
            tests={tests}
            candidates={allCandidates}
            businesses={businesses}
            business={leadsBusiness}
            jobs={leadsJobs}
            leadRows={leadRows}
            fitJobId={profilePopup.jobId}
            onBack={close}
            onOpenPage={() => {
              close();
              openPerson(person.id);
            }}
            onOpenTest={(testId) => {
              // Through the candidate's profile page, so Back from the test returns to their profile
              close();
              openPerson(person.id);
              openTestPage(testId);
            }}
            onOpenJob={(jobId) => {
              close();
              openBusinessJob(jobId);
            }}
          />
        );
      })()}

      {staffProfileOpen && account && activeRole !== 'candidate' && recruiterBusiness && (
        <StaffProfileDialog
          business={recruiterBusiness}
          ownerName={company?.ownerName ?? ''}
          isOwner={!!company && company.ownerUid === account.uid}
          me={{ name: account.name, email: account.email, avatar: staffUser.avatarUrl, photo: account.photo }}
          onPhoto={setStaffPhoto}
          onEditCompany={canEditBusiness(recruiterBusiness) ? () => {
            setStaffProfileOpen(false);
            setAccountSettingsOpen('company');
          } : undefined}
          inviteLink={company && company.ownerUid === account.uid && company.status === 'active' ? inviteLink(company.id) : undefined}
          onClose={() => setStaffProfileOpen(false)}
        />
      )}
      {joinTeamOpen && (
        <JoinTeamDialog
          requests={myTeamRequests}
          onRequest={requestToJoinTeam}
          onCancel={(r) => setTeam((prev) => prev.filter((m) => m.id !== r.id))}
          onClose={() => setJoinTeamOpen(false)}
        />
      )}
      {accountSettingsOpen && (
        <AccountSettings
          credits={activeRole !== 'candidate' && account?.role !== 'candidate'}
          name={activeRole === 'candidate' ? candidate.name : staffUser.name}
          email={user?.email ?? account?.email ?? candidate.email ?? ''}
          avatar={activeRole === 'candidate' ? candidate.avatarUrl : staffUser.avatarUrl}
          onRename={(name) =>
            activeRole === 'candidate'
              ? renameMe(name)
              : account &&
                updateAccountName(account.uid, name)
                  .then(() => showToast('Name saved.'))
                  .catch(reportCloudError)
          }
          onPhoto={activeRole === 'candidate' ? setMyPhoto : setStaffPhoto}
          tab={accountSettingsOpen}
          accountKind={
            account?.role === 'admin'
              ? { title: 'Corprax team account', detail: 'You manage Corprax itself.' }
              : activeRole === 'candidate' || account?.role === 'candidate'
                ? {
                    title: 'Job seeker account',
                    detail: (myTeams.length ? myTeams.map((m) => m.companyName) : knownTeams.map((t) => t.name)).length
                      ? `On ${[...new Set(myTeams.length ? myTeams.map((m) => m.companyName) : knownTeams.map((t) => t.name))].join(', ')}’s team: you see its boards and work, without hiring. Your account stays yours.`
                      : 'Yours alone. You can join a company’s team without it becoming a business account.',
                  }
                : {
                    title: 'Business account',
                    detail: company
                      ? company.ownerUid === account?.uid
                        ? `You own ${company.name}. Deleting this account closes the company.`
                        : `A colleague at ${company.name}. Deleting it removes only you; the company stays.`
                      : 'For hiring and running a company.',
                  }
          }
          organisations={
            !firebaseEnabled || !account
              ? undefined
              : account.role === 'candidate'
                ? (side.status === 'on' || !myTeams.length ? knownTeams : myTeams.map((m) => ({ id: m.id, name: m.companyName }))).map((t) => ({
                    id: t.id,
                    name: t.name,
                    detail: 'On its team: you see its Work and what it sends you. Your job-seeker account stays yours.',
                    onLeave: () => leaveTeamOf(t.id, t.name),
                  }))
                : account.role === 'recruiter' && account.companyId && ownCompany
                  ? [
                      {
                        id: ownCompany.id,
                        name: ownCompany.name,
                        detail: 'Your business account works here. If you leave, you can join another company or set one up.',
                        ...(ownCompany.ownerUid === account.uid
                          ? { blocked: `You own ${ownCompany.name}, so you can't leave it. To close it, delete this account below.` }
                          : {
                              onLeave: () =>
                                leaveCompany(account).then(() => {
                                  setAccountSettingsOpen(false);
                                  navigateTo('/', true);
                                }),
                            }),
                      },
                    ]
                  : undefined
          }
          {...(activeRole === 'candidate' && {
            profession: activeProfileOf(candidate).title,
            onProfession: (title: string) =>
              setCandidate((prev) => {
                const active = activeProfileOf(prev);
                return { ...prev, title: active.id === 'main' ? title : prev.title, jobProfiles: profilesOf(prev).map((p) => (p.id === active.id ? { ...p, title } : p)), activeProfileId: active.id };
              }),
            bio: activeProfileOf(candidate).bio,
            onBio: (bio: string) =>
              setCandidate((prev) => {
                const active = activeProfileOf(prev);
                return { ...prev, bio: active.id === 'main' ? bio : prev.bio, jobProfiles: profilesOf(prev).map((p) => (p.id === active.id ? { ...p, bio } : p)), activeProfileId: active.id };
              }),
            targetRole: candidate.targetRole ?? '',
            onTargetRole: (role: string) => window.dispatchEvent(new CustomEvent('praxa-path-change', { detail: role })),
            onEditPart: (part: ProfilePart) => {
              setAccountSettingsOpen(false);
              setProfilePart(part);
              if (!candidateSection) goToTab('profile');
            },
          })}
          onDelete={
            user && account && account.role !== 'admin'
              ? () => {
                  setAccountSettingsOpen(false);
                  setDeleteAccountOpen(true);
                }
              : undefined
          }
          {...(activeRole !== 'candidate' && recruiterBusiness && canEditBusiness(recruiterBusiness) && {
            company: { business: recruiterBusiness, onSave: (info: BusinessInfo) => editBusiness(recruiterBusiness.id, info) },
          })}
          onClose={() => setAccountSettingsOpen(false)}
        />
      )}
      {deleteAccountOpen && user && account && (
        <DeleteAccountDialog
          user={user}
          account={account}
          company={company}
          onClose={() => setDeleteAccountOpen(false)}
          onDeleted={(text) => {
            setDeleteAccountOpen(false);
            goToTab('home');
            showToast(text);
          }}
        />
      )}
      {profilePerson && (
        <PersonProfileModal
          person={profilePerson}
          showScores={activeRole !== 'candidate' || CANDIDATE_SCORES}
          isYou={activeRole === 'candidate' && profilePerson.id === candidate.id}
          isFollowing={social.following.includes(profilePerson.id)}
          onToggleFollow={activeRole === 'candidate' ? () => toggleFollow(profilePerson.id) : undefined}
          onClose={() => setProfilePersonId(null)}
          tests={tests}
          candidates={allCandidates}
          businesses={businesses}
          team={
            activeRole === 'recruiter' && recruiterBusiness && !(firebaseEnabled && profilePerson.id.startsWith('cand-sample-'))
              ? (() => {
                  const m = ourTeam.find((x) => x.uid === profilePerson.id && x.status !== 'declined');
                  return { status: m ? (m.status === 'active' ? 'member' : 'invited') : 'none', onInvite: () => inviteToTeam({ uid: profilePerson.id, name: profilePerson.name }) };
                })()
              : undefined
          }
          companyResultsFor={
            activeRole === 'admin' || (activeRole === 'candidate' && profilePerson.id === candidate.id)
              ? 'all'
              : activeRole === 'recruiter'
              ? recruiterBusiness?.id ?? null
              : null
          }
          showIntegrity={activeRole === 'recruiter' || activeRole === 'admin'}
          onOpenTest={openTestPage}
        />
      )}

      {trainingRequest && recruiterBusiness && (
        <TrainingRequestDialog
          brief={trainingRequest}
          business={recruiterBusiness}
          me={{ uid: account?.uid ?? staffUser.id, name: staffUser.name, email: account?.email ?? staffUser.email ?? '' }}
          onClose={() => setTrainingRequest(null)}
          onNeedCredit={() => setPlansReason('Keep building with Corprax’s AI')}
          onSent={(r) => showToast(`Call requested for "${r.overview.title}". The Corprax team will be in touch.`)}
        />
      )}

      {trainingBuild && (
        <TrainingBuilder
          brief={trainingBuild.brief}
          business={recruiterBusiness}
          existing={trainingBuild.existing}
          onClose={() => setTrainingBuild(null)}
          onNeedCredit={() => setPlansReason('Keep building with Corprax’s AI')}
          onSaved={(test) => {
            if (tests.some((t) => t.id === test.id)) handleUpdateTest(test);
            else handleCreateTest(test);
            setTrainingBuild(null);
            goToTab('business-training');
            showToast(`"${test.title}" saved to your Training. Send it to your team from there.`);
          }}
        />
      )}

      {previewing && <PlanPreviewBar preview={planPreview} onChange={setPlanPreview} />}

      {/* Out of AI credit anywhere without a chat, or Top up pressed in one: the credit pop-up */}
      <CreditsHost />

      {toast && (
        <div className={`fixed bottom-6 right-6 left-6 sm:left-auto z-[240] p-4 bg-slate-900 border border-slate-800 text-white rounded-xl shadow-2xl flex items-center gap-3 max-w-md`}>
          <DoneMark className="w-5 h-5 text-indigo-400 shrink-0" />
          <div className="text-xs font-medium">{toast}</div>
        </div>
      )}
    </div>
    </PlanScope>
  );
}
