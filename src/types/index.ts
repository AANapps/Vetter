import type { DesktopConfig } from '../lib/desktop';
import type { IntegrityReport } from '../lib/integrity';
import type { SectorId } from '../lib/sectors';
export type UserRole = 'candidate' | 'recruiter' | 'admin';

// The skill a test verifies
export type SkillCategory =
  | 'Databases'
  | 'Algorithms'
  | 'System Architecture'
  | 'Frontend'
  | 'Backend APIs'
  | 'Data Analysis'
  | 'Quality Assurance'
  | 'Consulting'
  | 'Finance'
  | 'Marketing'
  | 'Sales'
  | 'Healthcare'
  | 'Project Management'
  | 'Software Development'
  | 'Data Science'
  | 'Cyber Security'
  | 'IT & Networks'
  | 'Design'
  | 'AI Engineering'
  | 'AI Strategy'
  | 'Trades'
  | 'Hospitality'
  | 'Retail'
  | 'Customer Support'
  // Corprax's skills games: general abilities, for every sector
  | 'Aptitude'
  // The standalone AI competency tests (src/data/modules/aiAtWork.ts), for every sector
  | 'AI at Work';

// The jobs a test is relevant to; grouped by industry on the Tests page
export type TestRole =
  | 'Frontend Engineer'
  | 'Backend Engineer'
  | 'Full Stack Engineer'
  | 'Platform & DevOps'
  | 'QA Engineer'
  | 'Cloud Engineer'
  | 'IT Support Specialist'
  | 'Network Engineer'
  | 'Systems Analyst'
  | 'UX/UI Designer'
  | 'Data Analyst'
  | 'Data Engineer'
  | 'Consultant'
  | 'Business Analyst'
  | 'Financial Analyst'
  | 'Accountant'
  | 'Digital Marketer'
  | 'Sales Representative'
  | 'Customer Support Agent'
  | 'Healthcare Professional'
  | 'Project Manager'
  | 'Software Developer'
  | 'Data Scientist'
  | 'SOC Analyst'
  | 'AI Engineer'
  | 'AI Consultant'
  | 'Electrician'
  | 'Plumber'
  | 'Mechanic'
  | 'Carpenter'
  | 'Dental Nurse'
  | 'Nurse'
  | 'Care Worker'
  | 'Chef'
  | 'Barista'
  | 'Front of House'
  | 'Retail Assistant'
  | 'Any role';

// A score on one of Corprax's tests, shown on the candidate's profile (named before pass marks went: there's no pass or
// verification, just the best score). verifiedAt is when that best score was set
export interface VerifiedSkill {
  skillId: string;
  skillName: string;
  category: SkillCategory;
  score: number; // 0 - 100
  // No longer shown; kept so saved profiles still load
  percentile?: number;
  verifiedAt: string;
  testId: string;
  level: 'Junior' | 'Mid' | 'Senior' | 'Staff / Lead';
  history: {
    date: string;
    score: number;
    testName: string;
  }[];
}

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  avatarUrl: string;
  // A photo they uploaded (a small data URL, src/lib/imageUpload.ts); avatarUrl shows it, or their initials without one
  photo?: string;
  title: string;
  businessId?: string; // Set for business users: the company they hire for
  location: string;
  yearsExperience: number;
  workPreference: 'Remote' | 'Hybrid' | 'On-site';
  bio: string;
  // Where they are in their career and what they study or studied; companies filter on these when sending tests
  careerStage?: CareerStage;
  studySubject?: string; // e.g. "Computer Science"
  university?: string;
  verifiedSkills: VerifiedSkill[];
  testResults: TestResult[];
  appliedJobIds: string[];
  // Company links the candidate followed to a test; their results on it are shared with that company
  testReferrals?: TestReferral[];
  // Every time they pressed Begin on a library test. A start with no result after it was left unfinished, and it still
  // counts as an attempt: companies see it, and the next try waits for the retake gap
  // sawAll: they opened every question; from then on leaving locks the test for the retake gap
  testStarts?: { testId: string; startedAt: string; sawAll?: boolean; privacy?: PrivacyAgreement }[];
  // Tests they've hidden from their public profile. Other candidates and visitors don't see them; companies still do
  hiddenTestIds?: string[];
  // The job they're after, asked at sign-up and changeable on Home and their profile: Home, the feed and Tests start from it
  targetRole?: TestRole;
  // Profiles for different kinds of work (data, customer service, retail...); the one shown is activeProfileId
  jobProfiles?: JobProfile[];
  activeProfileId?: string;
  // The profile each application was sent with, by job id
  applicationProfiles?: Record<string, string>;
  // What they've done, in their own words: jobs, most recent first. Skills aren't typed in; they come from Corprax's test scores
  experience?: WorkExperience[];
  // Skills they list themselves, in their own words; shown as their claim, apart from their test scores
  skills?: string[];
  // Where to see more of them: LinkedIn, GitHub, a portfolio
  links?: ProfileLink[];
  // Their schooling and qualifications, most recent first, and certifications they hold (in their own words, unlike
  // their Corprax test scores)
  education?: Education[];
  certifications?: Certification[];
}

export interface Education {
  id: string;
  school: string;
  // e.g. "BSc", "A levels", "Bootcamp"
  qualification?: string;
  subject?: string;
  start?: string; // YYYY-MM
  end?: string; // YYYY-MM; unset while still studying
  grade?: string;
  summary?: string;
}

export interface Certification {
  id: string;
  name: string;
  issuer?: string;
  issued?: string; // YYYY-MM
  expires?: string; // YYYY-MM
  url?: string;
}

export interface WorkExperience {
  id: string;
  role: string;
  company: string;
  start: string; // YYYY-MM
  end?: string; // YYYY-MM; unset while they still work there
  summary?: string;
}

export interface ProfileLink {
  label: string;
  url: string;
}

export type CareerStage = 'Student' | 'Graduate' | 'Working';

// How a candidate presents themselves for one kind of work: a headline, an about and the skills it features
export interface JobProfile {
  id: string;
  name: string; // e.g. "Data", "Customer service"
  title: string;
  bio: string;
  skillIds: string[];
}

export interface TestReferral {
  testId: string;
  businessId: string;
  at: string; // ISO date
}

// Every test a candidate completes, Corprax-made or company-made
// A company (or the Corprax team) taking a test themselves to see it as a candidate would. Saved for their team,
// never on a leaderboard or among a job's candidates
export interface TrialResult {
  id: string;
  businessId: string;
  testId: string;
  // The job it was taken from, when it was
  jobId?: string;
  score: number;
  completedAt: string;
  durationSeconds: number;
  takenBy: string;
  takenByName: string;
}

export interface TestResult {
  testId: string;
  score: number;
  completedAt: string;
  // The moment it was finished; seeded results only have the day
  completedTime?: string;
  durationSeconds?: number;
  // The company whose link the candidate took the test from
  referredBy?: string;
  // What the integrity monitor saw while they took it (src/lib/integrity.ts)
  integrity?: IntegrityReport;
  // Module tests: the score in each core area, and the highest level passed all the way up from Beginner
  breakdown?: ResultBreakdown;
}

export interface ResultBreakdown {
  aspects: { id: string; name: string; score: number }[];
  tiers: { tier: TestDifficulty; score: number }[];
  // Unset when even the Beginner questions fell short
  levelReached?: TestDifficulty;
  // The AI Framework Overlay's score, apart from the job score (src/lib/capabilities.ts), and the AI condition it ran under
  ai?: { score: number; competencies: { id: Capability; score: number }[]; mode?: AiMode };
}

// 'choice' is multiple choice, for roles where writing code isn't the job;
// 'schema' is CREATE TABLE statements, graded by inserts that must be accepted or rejected
// How a question is answered: written code or SQL run against checks, or an answer picked, typed or arranged.
// multi: tick every right option; text: a short typed answer; order: drag items into sequence; match: drag each answer onto its prompt.
// sheet and database are worked in a spreadsheet or a database window, and marked on what the candidate leaves behind
// written: an extended answer marked on its rubric; case: a case study to read, with sub-questions and no answer of its own
export type QuestionType = 'sql' | 'code' | 'scenario' | 'choice' | 'schema' | 'multi' | 'text' | 'written' | 'order' | 'match' | 'case' | 'sheet' | 'database' | 'app' | 'email' | 'assistant' | 'desktop';

// A table of sample data: the starting tables of a database task
export interface DataTable {
  name: string;
  columns: string[];
  rows: Record<string, string | number | null>[];
}

// A file handed to the candidate with a scenario, to download or import into the spreadsheet or database
export interface CaseFile {
  name: string;
  content: string;
}

// The situation a whole test plays out in: who the candidate works for, what's been asked, and the files they get
export interface TestScenario {
  company: string;
  role: string;
  brief: string;
  files?: CaseFile[];
  // Who the candidate works with at the company, the same people in every email and question of the test
  people?: EmailContact[];
  // Emails already in the candidate's inbox, which they read in the workspace's Inbox tab while doing the tasks
  inbox?: EmailMessage[];
}

// Someone at (or around) the company in a job simulation, who emails can come from and go to
export interface EmailContact {
  name: string;
  role: string;
  email: string;
  // On a simulation desktop's People directory: what to ask them for ("refunds over £50, courier claims")
  helpsWith?: string;
}

// One email in a thread the candidate reads
export interface EmailMessage {
  from: string;
  to: string[];
  cc: string[];
  date: string;
  subject: string;
  body: string;
}

// An AI-assisted task: the candidate prompts an AI assistant through a piece of work and hands in the result. Marked on
// the result and on how they used the assistant: the context they gave it, whether they checked what it said
export interface AssistantTask {
  // What the candidate is handed to work from (notes, figures, a draft), shown to them and known to the assistant
  material: string;
  // The assistant's own notes, never shown to the candidate: what it knows, and the weakness it has (a wrong assumption
  // it makes unless it's given the right context or asked to check), so relying on it blindly shows
  brief: string;
  // What good use of the assistant looks like here, each an equal share of the process marks
  process: string[];
}

// An email task: a thread lands in the candidate's inbox and they write the reply, choosing who it goes to and who is
// copied in. Marked on the recipients (to, cc, and anyone it must not go to) and on what the reply says (rubric)
export interface EmailTask {
  thread: EmailMessage[];
  // The address book the candidate picks recipients from
  contacts: EmailContact[];
  to: string[];
  cc: string[];
  // People the reply must not go to, e.g. a customer on an internal matter
  avoid: string[];
}

export interface AppCallout {
  ref: string;
  text: string;
}

export interface TestCase {
  id: string;
  description: string;
  input: string;
  expectedOutput: string;
  isHidden?: boolean;
  // A check on writing done inside a simulated app (a reply, a note, a bug report): the text at the input path is marked
  // against these points by Corprax's AI, with a rough first mark from matching words until then
  rubric?: string[];
  // The AI-at-work capability it shows, for a job simulation's results (src/lib/capabilities.ts); untagged checks are
  // the job's own skills
  capability?: Capability;
}

// The AI Framework Overlay's competencies (docs/architecture.md, src/lib/capabilities.ts)
export type Capability = 'fluency' | 'solve' | 'verify' | 'judgement' | 'orchestrate' | 'supervise' | 'safety' | 'adapt';
// The AI condition a simulation runs under: no AI; AI there to use if it helps (unused AI costs nothing); AI's use is
// part of the work; and AI agents to delegate to and supervise
export type AiMode = 'none' | 'permitted' | 'required' | 'agents';

export interface Question {
  id: string;
  title: string;
  type: QuestionType;
  prompt: string;
  contextData?: string; // e.g., table schema or system architecture diagram description
  // A case that is a question set's context (a formula, a query, a model, a file) rather than a story: shown as a
  // numbered section of questions about the tool
  section?: boolean;
  // A desktop job simulation (src/lib/desktop.ts): the computer's apps, emails, web pages and files
  desktop?: DesktopConfig;
  starterCode: string;
  solutionCode?: string;
  // Multiple choice only: the answers to pick from and the index of the right one
  options?: string[];
  correctOption?: number;
  // Select all that apply: the indexes of every right option
  correctOptions?: number[];
  // Short answer: every answer accepted, compared ignoring case, spacing and punctuation
  acceptedAnswers?: string[];
  // Drag to order: the items in their right order (candidates see them shuffled)
  items?: string[];
  // Drag to match: each prompt on the left with the answer that belongs to it
  pairs?: { left: string; right: string }[];
  // Written answers: the points a strong answer makes, each worth an equal share (the model answer is in solutionCode)
  rubric?: string[];
  // Coding: the language the program is written in (an id from src/lib/languages.ts), or 'any' for the candidate to
  // pick. With a language, each test case's input is the program's standard input and its expected output what it
  // should print. Without one, the older kind: a JavaScript function called solution, given each case's arguments
  language?: string;
  // Hidden code run after the candidate's, whose check(input) function grades each test case.
  // Lets a task grade code that isn't a pure function, such as tests the candidate writes.
  harness?: string;
  // Show what the code returns as a chart, for tasks that build visualisations
  preview?: 'chart';
  // Database tasks: the tables the database starts with. Spreadsheet tasks keep their starting workbook in starterCode
  tables?: DataTable[];
  // App simulations: the simulated product as one HTML page (its name is in contextData). Checks read its saved state
  appHtml?: string;
  // A hands-on 3D simulation built into Corprax (src/components/sim3d) in place of an app's page: the answer is its saved
  // state, and checks read it like an app's
  scene3d?: 'fuse-board';
  // The app from Corprax's app library this page was built on, and its version then
  libraryApp?: { id: string; version: number };
  // Stored (src/lib/appRefs.ts): a page that is that library version unchanged plus its data keeps only the data
  // (JSON), and appHtml is filled back in from the library when the test is read
  appData?: string;
  // App simulations: tips pinned to parts of the page (elements marked data-ref="<ref>"), shown as glowing pop-ups the
  // candidate can close, so where things are is shown on the app rather than described in the prompt
  callouts?: AppCallout[];
  // Email tasks: the thread, the address book and who the reply should go to (its marking points are in rubric)
  email?: EmailTask;
  // The company lets the candidate use an AI assistant (the workspace's AI tab) on this question
  aiAllowed?: boolean;
  // AI-assisted tasks: the candidate works with an AI assistant to get the job done (the final work's marking points
  // are in rubric)
  assistant?: AssistantTask;
  // A question about a hands-on task (a spreadsheet, database or app question) or a case study: its id. It's asked
  // beside the task's window or the case's material, about what the candidate did, found or read there
  taskId?: string;
  testCases: TestCase[];
  timeLimitMinutes: number;
  weight: number;
  // Tests built on a module skeleton: the core area of the skill it tests (an id from the test's aspects) and the
  // level it belongs to. A test at one level asks every level up to its own, so a Senior pass covers Beginner too
  aspect?: string;
  tier?: TestDifficulty;
  // A short typed answer that counts as a quick check, not a long task, when levels are built
  quick?: boolean;
}

// One core area of a module, such as CSS & Layout in Frontend. Every level of the module tests every area
export interface TestAspect {
  id: string;
  name: string;
  summary: string;
}

export type TestDifficulty = 'Beginner' | 'Junior' | 'Professional' | 'Senior';

// In the public library, for every company to use and every candidate to take: Corprax's own tests, and companies'
// tests the Corprax team approved
// Training is never in the library: it's a company's own, for its team
export const isPublic = (test: Pick<AssessmentTest, 'type' | 'publicStatus'> & { purpose?: TestPurpose }) =>
  test.purpose !== 'training' && test.purpose !== 'hiring' && (test.type === 'standard' || test.publicStatus === 'approved');
export const isTraining = (test: { purpose?: TestPurpose }) => test.purpose === 'training';
// A job simulation: a timed day on the desktop (Corprax's library ones and any made in the AI builder)
export const isJobSim = (test: { questions: { type: string; desktop?: { phases?: unknown[] } }[] }) => test.questions.some((q) => q.type === 'desktop' && !!q.desktop?.phases?.length);
// A job simulation the company saved to send to candidates, rather than as a test in its library
export const isHiringSim = (test: { purpose?: TestPurpose }) => test.purpose === 'hiring';

// Whether a test is changed by asking Corprax (made in the test chat) or by hand. Tests saved before this was recorded
// are told apart by what only the chat leaves: a blueprint (which the builder used to drop on saving), or question ids
// from the chat's id maker, q-<time>-<5 characters>; the builder's have 4
const CHAT_QUESTION_ID = /^q-[a-z0-9]+-[a-z0-9]{5}$/;
export const madeWithAI = (test: AssessmentTest) =>
  (test.madeWith ?? (test.blueprint?.length || test.questions.some((q) => CHAT_QUESTION_ID.test(q.id)) ? 'ai' : 'hand')) === 'ai';

// The minutes a candidate has for a test, or null when it has no time limit. Training is never timed
export const timerOf = (test: { timeLimit?: number | 'none'; estimatedMinutes: number; purpose?: TestPurpose }): number | null =>
  test.purpose === 'training' || test.timeLimit === 'none' ? null : test.timeLimit ?? test.estimatedMinutes;

// The levels tests come in. Beginner is no longer offered; tests saved at it are treated as Junior
export const TEST_DIFFICULTIES: TestDifficulty[] = ['Junior', 'Professional', 'Senior'];

// The name a level is shown by: Professional is called Mid-level
export const levelName = (level: TestDifficulty | string) => (level === 'Professional' ? 'Mid-level' : level);

// Guided training (since 2026-11-23): not a test. The learner works in a copy of the app (the test's one app question)
// while a coach walks them through lessons, step by step; each step glows on a control (data-ref) and ticks itself off
// when the app's saved state shows it's done (path holds expected)
export interface TrainingStep {
  id: string;
  instruction: string;
  why: string;
  ref: string;
  path: string;
  expected: string;
  hint: string;
}
export interface TrainingLesson {
  id: string;
  title: string;
  intro: string;
  steps: TrainingStep[];
}
export interface TrainingGuide {
  summary: string;
  appName: string;
  product?: string;
  lessons: TrainingLesson[];
  wrapUp: string;
  // The spec the app was built from, kept so the training can be changed and rebuilt
  appBrief: string;
}

export interface AssessmentTest {
  id: string;
  title: string;
  // Guided training: the lessons the coach walks through (purpose is 'training')
  guide?: TrainingGuide;
  // A module made for one field: its skill and the field (Excel for Data Analysis, Ticket Support for Customer Support).
  // The same skill can have a version for another field (Excel for Finance), and a module can join other roles' tracks
  module?: { skill: string; field: string };
  category: SkillCategory;
  difficulty: TestDifficulty;
  // 'standard' tests are made by Corprax; 'custom' tests are made by a company for its own jobs
  type: 'standard' | 'custom';
  // Versions of one test at different levels share a familyId: the id of its main version
  familyId?: string;
  businessId?: string;
  companyName?: string;
  description: string;
  estimatedMinutes: number;
  // The timer the company set: minutes for the whole test, or 'none' for no time limit. Without it the timer is
  // estimatedMinutes, what the questions add up to
  timeLimit?: number | 'none';
  // Written (or since enhanced) in the test chat with Corprax's AI, or in the builder by hand
  madeWith?: 'ai' | 'hand';
  // A job simulation Corprax's AI wrote (src/lib/jobSimBuild.ts): its own copy of the day, kept so a change asked for in
  // the chat rewrites the day from it
  jobSimSource?: string;
  // A copy made when the job changed (a new process or software): the job sim it came from
  forkedFrom?: string;
  // A company's test offered to everyone: the company asks (pending), the Corprax team approves it or turns it down
  // (with why). Approved, it's in every company's library and on the candidates' Tests page. Changing it sends it back
  // for approval
  publicStatus?: 'pending' | 'approved' | 'rejected';
  publicAskedAt?: string;
  publicNote?: string;
  // Only training uses it (to mark someone done); hiring tests and Corprax's library just give a score
  passingScore: number;
  totalQuestions: number;
  questions: Question[];
  skillsTested: string[];
  roles?: TestRole[];
  // Simulations: one scenario that every question plays out in
  scenario?: TestScenario;
  // A job simulation's scenario brief with no AI in the day (the AI overlay taken out)
  scenarioWithoutAi?: string;
  // Module tests: the core areas every level covers; each question names one. Companies can add their own questions
  // to any area at any level
  aspects?: TestAspect[];
  // Training: written to teach employees a piece of software or a way of working, not to hire. Never on leaderboards or
  // profiles; a company assigns it to its team, and each person sees feedback on every task when they finish.
  // Hiring: a job simulation the company saved to send to candidates (on a job), kept apart from its test library
  purpose?: TestPurpose;
  // What the hire needs, worked out before the questions were written: each competency, why it matters, how the test
  // proves it, and its share of the marks
  blueprint?: BlueprintItem[];
}

export interface BlueprintItem {
  skill: string;
  why: string;
  how: string;
  weight: number;
}

export interface SubmissionResult {
  id: string;
  testId: string;
  testTitle: string;
  candidateId: string;
  candidateName: string;
  submittedAt: string;
  overallScore: number;
  percentile?: number;
  durationSeconds: number;
  questionResults: {
    questionId: string;
    questionTitle: string;
    passed: boolean;
    score: number;
    testCasesPassed: number;
    totalTestCases: number;
    executionTimeMs: number;
    codeSubmitted: string;
    feedback: string;
  }[];
  integrityMetric: {
    tabSwitches: number;
    focusPercentage: number;
    flagged: boolean;
  };
}

export interface Business {
  id: string;
  name: string;
  logo: string;
  industry: string;
  headquarters: string;
  companySize: string;
  websiteUrl: string;
  description: string;
  techStack: string[];
  // The sector it hires in, picked at sign-up (src/lib/sectors.ts); its jobs start in it
  sector?: SectorId;
  // The plan it pays for; unset or 'free' has no AI test creation. Only the Corprax team sets it
  plan?: BusinessPlan;
  // Corprax's ready-made tests and job simulations the company took off its own lists (they stay in Corprax's library)
  hiddenTests?: string[];
}

export type BusinessPlan = 'free' | 'per-job' | 'starter' | 'growth' | 'scale' | 'enterprise';
// AI-written tests and simulations come with any paid plan
export const hasAiTests = (business?: Business) => !!business?.plan && business.plan !== 'free';

export interface JobRequirement {
  skillId: string;
  // Set when the requirement is a test: candidates are scored by their best result on it
  testId?: string;
  skillName: string;
  // No longer used (no pass marks); kept so saved jobs still load
  minScore?: number;
  importance: 'required' | 'preferred';
  weight: number; // 0.1 to 1.0
}

export interface JobPosting {
  id: string;
  title: string;
  companyName: string;
  companyLogo: string;
  businessId?: string;
  // Who wrote the listing: the company itself, or the Corprax team on its behalf
  postedBy?: 'company' | 'vetter';
  // The person who posted it (a company member, or someone on the Corprax team), shown small beside the job
  author?: { uid: string; name: string };
  location: string;
  workType: 'Remote' | 'Hybrid' | 'On-site';
  salaryRange: string;
  description: string;
  department: string;
  // The sector candidates find it under; set from the company's when it's posted, and changeable on the job's page.
  // Without one, its tests (or its title) decide
  sector?: SectorId;
  postedDate: string;
  // Full listing details; optional so quickly created jobs still work
  employmentType?: 'Full-time' | 'Part-time' | 'Contract' | 'Internship';
  experienceLevel?: string;
  closingDate?: string;
  startDate?: string;
  responsibilities?: string[];
  qualifications?: string[];
  niceToHave?: string[];
  benefits?: string[];
  requirements: JobRequirement[];
  // The job's tests, in order (Corprax-made or the company's own). Each is an ordinary test: a score on it counts here
  // however it was taken
  testIds: string[];
  // No longer used (no pass marks: companies see the scores); kept so saved jobs still load
  testPassingScore?: number;
  // How many times a candidate may start each of the job's tests; 0 or unset is no limit. Starts left unsubmitted count
  maxAttempts?: number;
  // Candidates must finish the tests before they can apply
  testsRequired: boolean;
  // Whether candidates get the AI assistant in the job's simulations (the desktop's AI app). On unless the company turns
  // it off: AI is part of everyday work, so the simulation shows how well they use it
  aiInSimulations?: boolean;
  // The AI condition its job simulations run under (src/lib/capabilities.ts AI_MODES); unset is each simulation's own.
  // Replaces aiInSimulations (false there is 'none')
  aiMode?: AiMode;
  // Everyone the job's tests have been sent to, and addresses emailed that have no Corprax account yet
  invitations: JobInvitation[];
  invitedEmails?: string[];
  applicantCount: number;
  // draft: still being written (by the company, or while a test for it is built with AI); only the company sees it
  // filled: closed by the company (or paused, unused); off the job board, takes no one new, keeps its results
  status: 'active' | 'paused' | 'filled' | 'draft';
  // Put back to a draft by the server because the company's plan has no room for it (server/planLimits.ts)
  planPaused?: boolean;
  planPausedAt?: string;
  // Invite only: left off the job board, search and Google; only people invited (or sent its link) can open it.
  // Unset is public
  visibility?: 'public' | 'invite';
}

// Whether a job is on the job board for everyone
// Closed by the company: no new applicants, tests or invitations, and it doesn't count towards the plan's open jobs
export const isClosedJob = (job: Pick<JobPosting, 'status'>) => job.status === 'filled' || job.status === 'paused';
export const isListed = (job: Pick<JobPosting, 'visibility'>) => job.visibility !== 'invite';

export interface SkillMatchBreakdown {
  skillName: string;
  candidateScore: number;
  importance: 'required' | 'preferred';
  // Whether they've taken the test or have a score for the skill
  taken: boolean;
  scoreRatio: number;
  weightedContribution: number;
}

export interface CandidateJobMatch {
  candidateId: string;
  candidateName: string;
  candidateTitle: string;
  candidateAvatar: string;
  candidateLocation: string;
  yearsExperience: number;
  jobId: string;
  jobTitle: string;
  companyName: string;
  businessId?: string;
  overallFitPercentage: number; // 0 - 100
  meetsAllHardRequirements: boolean;
  breakdown: SkillMatchBreakdown[];
  // Whether the candidate has taken all the job's tests; the average once all are taken
  jobTestStatus?: 'completed' | 'requires_test';
  jobTestScore?: number;
  applicationStatus?: 'none' | 'applied' | 'reviewing' | 'interview' | 'offer' | 'rejected';
  matchTier: 'Top match' | 'Strong fit' | 'Borderline' | 'Needs upskilling';
}

// Discovery feed: what candidates write, and how they react to each other's activity
export interface FeedPost {
  id: string;
  authorId: string;
  text: string;
  createdAt: string; // ISO timestamp
  sharedTestId?: string; // A Corprax test the author is sharing their result on
}

export interface FeedComment {
  id: string;
  authorId: string;
  text: string;
  createdAt: string;
}

export interface SocialState {
  posts: FeedPost[];
  comments: Record<string, FeedComment[]>; // keyed by feed item id
  kudosGiven: string[]; // feed item ids the signed-in candidate gave kudos to
  // Kudos from everyone else, by feed item id; without it (the demo) counts are made up
  kudosCounts?: Record<string, number>;
  following: string[]; // candidate and company ids
}

// Someone sent a job's tests, or who started them from the job's page
export interface JobInvitation {
  candidateId: string;
  invitedAt: string; // ISO date
  // How they got it: from the job's link or page, emailed it, or picked from Corprax's candidates
  via?: 'link' | 'email' | 'invite';
  // When they first opened the job, and first started one of its tests
  openedAt?: string; // ISO timestamp
  startedAt?: string; // ISO timestamp
  // Every time they began one of the job's tests; one with no finishedAt was left without submitting
  attempts?: JobTestAttempt[];
  // The login address the invitation was emailed to, for people picked from Corprax's candidates
  emailedTo?: string;
}

// When a candidate ticked the privacy notice before a test, and which version of the policy it was
export interface PrivacyAgreement {
  at: string; // ISO timestamp
  version: string;
}

export interface JobTestAttempt {
  testId: string;
  privacy?: PrivacyAgreement;
  startedAt: string; // ISO timestamp
  finishedAt?: string; // ISO timestamp
}

export interface AppNotification {
  id: string;
  userId: string;
  // job-invite: a company sent the job's tests. applied: finishing the job's tests sent the application, with the score.
  // stage: the company moved their application, with the stage it's now at (src/lib/applicationStage.ts)
  kind: 'job-invite' | 'applied' | 'stage';
  jobId: string;
  stage?: LeadStage;
  // stage: a move up, which is congratulated
  up?: boolean;
  score?: number;
  createdAt: string; // ISO timestamp
  read: boolean;
}

// Where a candidate is in a company's hiring for one job. Invited and applied are where everyone starts;
// the rest are set by the company. The candidate is told each move (user, 2026-12-30);
// ratings, notes and archive reasons stay private to the company
export type LeadStage = 'invited' | 'applied' | 'screening' | 'interview' | 'offer' | 'hired' | 'archived';

export type ArchiveReason = 'Not a fit' | 'Low score' | 'Suspected cheating' | 'Withdrew' | 'No response' | 'Hired elsewhere' | 'Role filled' | 'Other';

// What the company has recorded about one candidate for one job; anyone without one is at their starting stage
// A test still being written: kept only for its company (and the Corprax team) until it's saved as a test
// What the AI writes: a skills test of separate questions, a job simulation (a working day at the company, with its
// people, emails and tools), or a training simulation that teaches the team an app or a way of working
// A skills test, a gamified test (every kind of question mixed with simulations), one standalone simulation marked on
// the tasks it sets, or training for a company's own people
export type TestKind = 'test' | 'simulation' | 'standalone' | 'training';
export type TestPurpose = 'training' | 'hiring';

// Someone a company asked to join its team on Corprax, by their account (picked from candidates) or by email. Once they
// accept, the company can assign them tests, job simulations and training. Kept in teamMembers/<businessId>__<key>,
// where key is their uid, or their email for someone invited by address
export interface TeamMember {
  id: string;
  businessId: string;
  companyName: string;
  uid?: string;
  email?: string;
  name: string;
  // requested: a job seeker asked to join; the company approves (active) or declines
  status: 'invited' | 'requested' | 'active' | 'declined';
  invitedAt: string; // ISO timestamp (when asked, for a request)
  joinedAt?: string;
  // Tests the company sent while they were still invited: sent to them as soon as they join
  pendingTests?: { testId: string; dueDate?: string; note?: string }[];
}

// A test, job simulation or training a company gave someone on its team, and how they got on. Kept private to the
// company and the person: it's never on their public profile or a leaderboard
export interface Assignment {
  id: string;
  businessId: string;
  companyName: string;
  memberId: string;
  // Their account, once they've joined
  uid?: string;
  testId: string;
  // Sent as a course from Corprax's library (src/data/courses.ts): testId is the test the course ends in
  courseId?: string;
  assignedAt: string; // ISO timestamp
  dueDate?: string; // YYYY-MM-DD
  note?: string;
  startedAt?: string;
  completedAt?: string;
  score?: number;
  durationSeconds?: number;
  // Training passed: when they first reached the pass mark, and the score then. Their certificate is made from it
  certifiedAt?: string;
  certificateScore?: number;
}

// A company's project on its team board, like a monday.com board: tasks in coloured groups (e.g. This week, Next
// week, Done). Only the company sees projects; people on its team see the tasks they own
export interface ProjectGroup {
  id: string;
  name: string;
  colour: number;
}

// A column the company added to a project, as on monday: its values live on each task under the column's id
export type ProjectColumnType = 'text' | 'number' | 'label' | 'date' | 'people' | 'checkbox' | 'link' | 'email' | 'phone' | 'money' | 'formula' | 'connect';
export interface ProjectColumn {
  id: string;
  title: string;
  type: ProjectColumnType;
  // Labels to pick from (label columns), each with a colour index
  options?: { id: string; label: string; colour: number }[];
  // Formula columns: arithmetic over other columns by name, e.g. {Deal value} * {Close probability} / 100
  formula?: string;
  // Money and formula columns: the currency sign shown, e.g. £
  currency?: string;
  // Connect columns: the board whose items it links to
  boardId?: string;
}

// The built-in columns, which can be hidden but not deleted
export type ProjectBuiltIn = 'owner' | 'status' | 'priority' | 'due' | 'timeline';

// A saved way of looking at a project: a table, a kanban, a calendar, a timeline or a chart. Kanban and chart are by a
// field: status, priority, group, owner, or a label column's id
export interface ProjectView {
  id: string;
  name: string;
  type: 'table' | 'kanban' | 'calendar' | 'timeline' | 'chart';
  by?: string;
  // Kanban lanes and charts: a money, number or formula column to total (counts items when unset)
  measure?: string;
}

// "When this happens, do that", as monday's automations. Each runs once per change, never off another automation
export interface ProjectAutomation {
  id: string;
  when: 'status' | 'created' | 'assigned' | 'overdue' | 'checked' | 'label';
  // status: the status it changed to (any change when unset); created: the group it was made in (any when unset);
  // checked: the checkbox column; label: the label column and the option it changed to (any when unset)
  status?: ProjectTaskStatus;
  optionId?: string;
  groupId?: string;
  columnId?: string;
  then: 'move' | 'setStatus' | 'setPriority' | 'assign' | 'setLabel';
  // setLabel: the label column (toColumnId) and option (toOptionId) to set
  toColumnId?: string;
  toOptionId?: string;
  toGroupId?: string;
  toStatus?: ProjectTaskStatus;
  toPriority?: ProjectTaskPriority;
  toUid?: string;
  off?: boolean;
}

export interface Project {
  id: string;
  businessId: string;
  name: string;
  description?: string;
  groups: ProjectGroup[];
  columns?: ProjectColumn[];
  // Built-in columns hidden from the table
  hidden?: ProjectBuiltIn[];
  views?: ProjectView[];
  automations?: ProjectAutomation[];
  // A CRM board (made by Set up CRM, linked to the others) or an ordinary project
  // records: a board of things rather than to-dos (clients, stock, deliveries), from the Project manager's set-up
  kind?: 'leads' | 'contacts' | 'accounts' | 'deals' | 'project' | 'records';
  // What one item is called on the board: Lead, Contact, Deal… (Task when unset)
  itemName?: string;
  // The company map (src/lib/boardsOnMap.ts): false once someone deletes the board from the map
  onMap?: boolean;
  createdAt: string; // ISO timestamp
}

export type ProjectTaskStatus = 'todo' | 'working' | 'stuck' | 'done';
export type ProjectTaskPriority = 'low' | 'medium' | 'high' | 'critical';

export interface ProjectTask {
  id: string;
  businessId: string;
  projectId: string;
  groupId: string;
  title: string;
  status: ProjectTaskStatus;
  priority?: ProjectTaskPriority;
  // Who it's for: people on the team (their account) or the company's own staff
  ownerUids: string[];
  startDate?: string; // YYYY-MM-DD
  dueDate?: string; // YYYY-MM-DD
  notes?: string;
  // Values in the project's added columns, by column id
  values?: Record<string, string | number | boolean | string[]>;
  // What changed and who changed it, newest last (kept to the last 50)
  log?: { at: string; by: string; text: string }[];
  // Calls, emails, meetings and notes logged on it, as monday CRM's Emails & Activities
  activities?: { id: string; type: 'call' | 'email' | 'meeting' | 'note'; text: string; at: string; by: string }[];
  createdAt: string; // ISO timestamp
  updatedAt?: string;
}

export interface TestDraft {
  id: string;
  // A skills test or a job simulation, as the company chose
  // What the company had already settled in the home chat before this build, so the creator doesn't ask again
  background?: string;
  kind?: TestKind;
  // The company it's for; '' for the Corprax library
  businessId: string;
  // The job it was being written for, if any
  jobId?: string;
  // When it holds unsaved changes to a test already saved, that test's id; saving it updates that test
  editsTestId?: string;
  test: AssessmentTest;
  // The conversation with Corprax's AI it came from, to carry on where it left off; none if written by hand
  messages?: { role: 'user' | 'assistant'; text: string; note?: string }[];
  // Library tests the AI suggested alongside it, and why
  existing?: { testId: string; reason: string }[];
  research?: string;
  researchedFor?: string;
  // The question types the company allowed, how many questions it asked for and the levels it picked; none of one means
  // Corprax decides. questionCount and difficulty are the single picks drafts saved before several could be ticked
  styles?: QuestionType[];
  // The timer picked; none means Corprax decides
  timeLimit?: number | 'none';
  questionCounts?: number[];
  difficulties?: TestDifficulty[];
  questionCount?: number;
  difficulty?: TestDifficulty;
  updatedAt: string; // ISO timestamp
}

export interface Lead {
  // jobId__candidateId
  id: string;
  jobId: string;
  candidateId: string;
  businessId: string;
  stage: LeadStage;
  // 1 to 5 stars
  rating?: number;
  note?: string;
  archiveReason?: ArchiveReason;
  // A date set for the interview, or for when the offer runs out
  dueDate?: string;
  tags?: string[];
  updatedAt: string; // ISO timestamp
  history: { stage: LeadStage; at: string }[];
  // After a hire: how they're doing 30 and 90 days in, to show whether Corprax's scores predict good hires
  // (src/lib/outcomes.ts)
  checkIns?: HireCheckIn[];
}

export interface HireCheckIn {
  day: 30 | 90;
  at: string; // ISO timestamp
  // 1 (not working out) to 5 (one of our best)
  rating: number;
  stillEmployed: boolean;
  note?: string;
}
