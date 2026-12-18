/**
 * How-to guides: short, step-by-step pages on using Corprax, for companies and for candidates. Plain data, so the
 * build can also write each one as a static page for search engines (see seoPages.ts).
 */

export type GuideAudience = 'companies' | 'candidates';

export interface Guide {
  slug: string;
  title: string;
  // One line on the guides list and in search results
  summary: string;
  audience: GuideAudience;
  minutes: number;
  steps: { title: string; text: string }[];
  tips?: string[];
  // Other guides worth reading next
  next?: string[];
}

export const GUIDE_AUDIENCES: { id: GuideAudience; label: string; intro: string }[] = [
  { id: 'companies', label: 'For companies', intro: 'Set up, build tests, invite candidates and hire from the results.' },
  { id: 'candidates', label: 'For candidates', intro: 'Take tests, keep your scores and apply for jobs with them.' },
];

export const GUIDES: Guide[] = [
  {
    slug: 'get-started',
    title: 'Get started with Corprax',
    summary: 'Create a company account, tell Corprax about the role, and have your first test ready in minutes.',
    audience: 'companies',
    minutes: 3,
    steps: [
      { title: 'Create a company account', text: 'On Corprax’s home page, choose Hiring, then Join free. Sign up with your work email. No card is needed, and your first job is free.' },
      { title: 'Tell Corprax what you’re hiring for', text: 'Your home page is a chat. Type the job title or paste the job description, and Corprax suggests how to test the role: which skills matter, at what level, and which tests cover them.' },
      { title: 'Pick tests', text: 'Tick the ready-made tests from Corprax’s library that fit, add an AI-written test for anything they don’t cover, or both. Corprax then shows you a test plan to check.' },
      { title: 'Post the job', text: 'Once the tests are ready, Corprax offers to post a job with them attached. Every applicant takes the tests, and you see them ranked by score.' },
    ],
    tips: ['Start with one real role you’re hiring for now. It’s the quickest way to see whether the results match your own judgement.'],
    next: ['create-a-test-from-a-job-description', 'post-a-job-and-invite-candidates'],
  },
  {
    slug: 'create-a-test-from-a-job-description',
    title: 'Create a test from a job description',
    summary: 'Paste a job description and Corprax’s AI writes a test and a hands-on job simulation built around it.',
    audience: 'companies',
    minutes: 4,
    steps: [
      { title: 'Paste the job description into the chat', text: 'On your home page, paste the description or describe the role in a few lines. The more you say about the day-to-day work, the closer the test gets to it.' },
      { title: 'Choose the shape of the test', text: 'Tick the question types you want (multiple choice, written answers, coding, SQL, spreadsheet tasks, case studies, app simulations and more), how many questions, and the level. Leave anything unticked and Corprax decides.' },
      { title: 'Check the plan', text: 'Corprax shows a blueprint first: what a good hire needs and which questions test each part. Change anything before it writes.' },
      { title: 'Let Corprax write it', text: 'The test is written section by section and appears beside the chat as it goes. A typical AI test is about ten questions and 15 to 20 minutes long.' },
      { title: 'Save it', text: 'Save the test to your Tests page, or keep it as a draft and come back to it later.' },
    ],
    tips: [
      'AI test writing uses AI credit. The chat tells you what a test will cost before it writes.',
      'Hands-on tasks (a spreadsheet, a SQL workbench, a working app) say more about a candidate than a page of multiple choice.',
    ],
    next: ['edit-a-test', 'try-a-test-as-a-candidate'],
  },
  {
    slug: 'pick-tests-from-the-library',
    title: 'Pick tests from Corprax’s library',
    summary: 'Browse ready-made tests by industry and role, at four levels, and use them for free.',
    audience: 'companies',
    minutes: 2,
    steps: [
      { title: 'Open your Tests page', text: 'Your own tests and Corprax’s library are in one list. Browse by industry and role, as candidates do, or search.' },
      { title: 'Choose the level', text: 'Most library tests come at four levels, and each level covers everything in the ones below it. Pick the level the job needs, not the highest one.' },
      { title: 'Open a test to see it', text: 'Every test has its own page with what it covers, how long it takes and how people have scored on it.' },
      { title: 'Add it to a job', text: 'Add the test to a job from the job’s page (Add tests), or tick it in the home chat when you plan a role.' },
    ],
    tips: ['Library tests cost no AI credit. Use them for the common skills and save AI-written tests for what’s specific to you.'],
    next: ['post-a-job-and-invite-candidates', 'create-a-test-from-a-job-description'],
  },
  {
    slug: 'edit-a-test',
    title: 'Edit a test',
    summary: 'Change a test by asking Corprax, or edit a hand-made test yourself, question by question.',
    audience: 'companies',
    minutes: 3,
    steps: [
      { title: 'Open the test from your Tests page', text: 'Your own tests open in the test chat, with the test beside it.' },
      { title: 'Ask for what you want', text: 'Type the change: “make it harder”, “make it shorter”, “rewrite the weakest question”, “add a question on pivot tables”. Corprax changes the test and you see it update.' },
      { title: 'Set the time limit', text: 'Ask for a time limit, or for no limit at all. Candidates are told the limit before they start.' },
      { title: 'Change app simulations too', text: 'Open an app simulation beside the chat and say what to change, such as a missing button or a different data set.' },
      { title: 'Hand-made tests', text: 'A test you built yourself is edited by hand in the builder. Use Enhance with AI to move it to the test chat if you’d rather ask for changes.' },
    ],
    next: ['try-a-test-as-a-candidate'],
  },
  {
    slug: 'try-a-test-as-a-candidate',
    title: 'Try a test as a candidate',
    summary: 'Sit your own test before you send it, to check the questions, timing and marking.',
    audience: 'companies',
    minutes: 2,
    steps: [
      { title: 'Open the test', text: 'From the test builder, choose Try it as a candidate. Or open the test’s page and choose Try it.' },
      { title: 'Take it as they would', text: 'You see the same briefing, timer and questions a candidate sees, including spreadsheets, SQL workbenches and app simulations.' },
      { title: 'Check the marking', text: 'Submit and look at the result: the score, what each answer got and why. If a question marks unfairly, change it before anyone sits it.' },
    ],
    tips: ['Your team’s tries at a job’s tests are saved for the team, so colleagues can see how a test plays before it goes out.'],
    next: ['post-a-job-and-invite-candidates'],
  },
  {
    slug: 'post-a-job-and-invite-candidates',
    title: 'Post a job and invite candidates',
    summary: 'Publish a job with its tests, share one link anywhere, or invite people by email.',
    audience: 'companies',
    minutes: 3,
    steps: [
      { title: 'Create the job', text: 'From Jobs, add a job, or let the home chat post one for you. Add the title, location, salary and description.' },
      { title: 'Attach the tests', text: 'Choose Add tests on the job. Set whether every test is required and how many attempts a candidate gets.' },
      { title: 'Share it', text: 'Your job is listed on your company page and Corprax’s job board, and given its own page that Google Jobs can list. Use Copy link to post it anywhere, or Email it to invite people directly.' },
      { title: 'Watch applications arrive', text: 'Every applicant takes the job’s tests before their application reaches you, so you only ever review people with a score.' },
    ],
    tips: ['Candidates use Corprax free, so nobody drops out at a paywall before showing what they can do.'],
    next: ['review-candidates-and-shortlist', 'anti-cheat-integrity-label'],
  },
  {
    slug: 'review-candidates-and-shortlist',
    title: 'Review candidates and build a shortlist',
    summary: 'Rank applicants by score, check the answers behind each one, and pick who to interview.',
    audience: 'companies',
    minutes: 3,
    steps: [
      { title: 'Open the job’s candidates', text: 'Applicants are ranked by overall score and split into tiers, so the strongest are at the top.' },
      { title: 'Filter', text: 'Show only people who meet every required skill score, or set a minimum score.' },
      { title: 'Look behind the score', text: 'Open a candidate to see each skill score, every answer they gave and how it was marked. Nothing is a black box.' },
      { title: 'Check the integrity label', text: 'Each application carries a label from green (clean) to red (highly suspicious). Open it to see exactly what was recorded.' },
      { title: 'Shortlist and export', text: 'Invite the top people to interview. Download the results as a CSV to share with the team or keep in your own system.' },
    ],
    next: ['anti-cheat-integrity-label'],
  },
  {
    slug: 'anti-cheat-integrity-label',
    title: 'How anti-cheat and the integrity label work',
    summary: 'What Corprax watches for during a test, how the label is worked out, and how to read it.',
    audience: 'companies',
    minutes: 4,
    steps: [
      { title: 'What’s recorded', text: 'While a candidate is in a test, Corprax records switching tab, switching to another window or app, time away from the test, resizing or narrowing the window to make room for something beside it, copying, pasting text from outside the test, right-clicking, screenshot keys and a change in connected screens.' },
      { title: 'What isn’t counted against them', text: 'Pasting something they copied inside the test, such as moving cells around a spreadsheet, is recorded but not treated as suspicious.' },
      { title: 'The label', text: 'Everything is weighed into one label: Clean, Low, Some, Suspicious or Highly suspicious. Where a candidate took several tests, the worst one counts as well as the total.' },
      { title: 'Read the detail', text: 'Open the label to see every count and a timeline showing which question was on screen when each thing happened.' },
      { title: 'Highly suspicious applications', text: 'An application labelled highly suspicious is flagged Needs review. It stays in your pipeline: look at what the checks saw before you decide.' },
    ],
    tips: [
      'The label is for a person to judge. A single tab switch is normal; a long paste into a coding answer is not.',
      'Drag-to-order items are shuffled, and AI-written tests are new for each role, so answers are harder to share.',
    ],
    next: ['review-candidates-and-shortlist'],
  },
  {
    slug: 'share-a-test-in-the-public-library',
    title: 'Share a test in the public library',
    summary: 'Offer one of your tests to every company and candidate on Corprax, once the Corprax team approves it.',
    audience: 'companies',
    minutes: 2,
    steps: [
      { title: 'Open the test’s page', text: 'From your Tests page, open the test you want to share.' },
      { title: 'Ask to share it', text: 'Choose Share in the public library. The Corprax team checks it for quality and fairness.' },
      { title: 'Once approved', text: 'The test appears in the library for other companies to use and candidates to practise on, and says which company it came from.' },
      { title: 'If it isn’t approved', text: 'The test page says so. Change the test and choose Ask again.' },
    ],
  },
  {
    slug: 'ai-credit',
    title: 'Pay for AI test writing with credit',
    summary: 'Top up AI credit, see what each test costs, and keep track of what it’s spent on.',
    audience: 'companies',
    minutes: 2,
    steps: [
      { title: 'See the cost first', text: 'Before Corprax writes or changes a test, the chat shows roughly what it will cost. Library tests are free.' },
      { title: 'Top up', text: 'When credit runs low, choose Top up and pay by card. Credit is added straight away.' },
      { title: 'Track usage', text: 'Your credit page lists what each test and change cost, so you can see where it went.' },
    ],
  },
  {
    slug: 'take-a-test',
    title: 'Take a test on Corprax',
    summary: 'What happens before, during and after a test, and how to give yourself the best chance.',
    audience: 'candidates',
    minutes: 3,
    steps: [
      { title: 'Read the briefing', text: 'Every test starts with a short briefing: how long it takes, the time limit, how many attempts you have and the rules.' },
      { title: 'Sign and begin', text: 'Your attempt only counts once you sign and press Begin. Make sure you have the time free first.' },
      { title: 'Stay in the test', text: 'Tests run in full screen. Leaving part way counts as an attempt, and switching tabs or pasting from elsewhere is recorded. Close other apps before you start.' },
      { title: 'Work like you would at work', text: 'Hands-on tasks give you a real spreadsheet, SQL workbench or app. Use it as you would in the job; marking gives partial credit, and typos don’t cost marks.' },
      { title: 'See your feedback', text: 'When you finish you see what went well and what to work on. Your score goes to companies hiring on Corprax.' },
    ],
    next: ['prepare-for-a-test', 'job-simulations-explained'],
  },
  {
    slug: 'verified-scores-and-applying',
    title: 'Use your scores to apply for jobs',
    summary: 'Keep your best scores on your profile and apply for jobs with them, free.',
    audience: 'candidates',
    minutes: 2,
    steps: [
      { title: 'Build your record', text: 'Every test you take is saved to your profile, and the skills it checks show there. Companies see your scores; you see feedback.' },
      { title: 'Find jobs that fit', text: 'Browse the job board. Each job lists the tests and job simulations it asks for, and roughly how long they take.' },
      { title: 'Apply with your scores', text: 'Take the job’s tests (or use the ones you already have) and your scores go straight to the company.' },
      { title: 'Get found', text: 'Companies can search people who have already proved the skills they need, so a good score can bring jobs to you.' },
    ],
    tips: ['You can delete a test from your record if you’d rather it didn’t show.'],
    next: ['answer-a-job-invitation', 'get-found-by-companies'],
  },
  {
    slug: 'set-up-your-profile',
    title: 'Set up your profile',
    summary: 'Create your free account, say the job you’re after and add your experience, with your CV if you have one.',
    audience: 'candidates',
    minutes: 3,
    steps: [
      { title: 'Join free', text: 'Choose Join free / Sign in, then Job seeker. Sign up with Google or your email; it’s free and always will be.' },
      { title: 'Say the job you’re after', text: 'Pick the role you want. Corprax starts you on the tests and jobs for it, and you can change it any time.' },
      { title: 'Add your experience', text: 'Upload your CV and Corprax’s AI fills in your jobs and education for you to check, or add them by hand.' },
      { title: 'Let your tests do the talking', text: 'Skills on your profile come only from tests you’ve taken, never typed in, so companies can trust them.' },
    ],
    tips: ['A clear photo and a one-line headline make your profile easier to remember.'],
    next: ['take-a-test', 'get-found-by-companies'],
  },
  {
    slug: 'prepare-for-a-test',
    title: 'Prepare for a test',
    summary: 'What to have ready before you press Begin, so nothing gets in the way of your best work.',
    audience: 'candidates',
    minutes: 2,
    steps: [
      { title: 'Use a computer', text: 'Tests are built for a laptop or desktop with a keyboard. Hands-on tasks and job simulations need the room.' },
      { title: 'Find the time', text: 'The briefing says how long it takes. Block out that time plus a few minutes, somewhere you won’t be interrupted.' },
      { title: 'Close everything else', text: 'Tests run in full screen. Close other tabs, apps and notifications, and unplug a second screen.' },
      { title: 'Read the brief properly', text: 'Each task says exactly what’s wanted. A minute reading it saves ten fixing the wrong thing.' },
    ],
    tips: ['Practise on library tests first: they’re free and you can take each one again after 14 days.'],
    next: ['take-a-test', 'what-is-recorded-during-a-test'],
  },
  {
    slug: 'job-simulations-explained',
    title: 'How job simulations work',
    summary: 'A working day in the job on a desktop computer: email, the job’s own apps, and a few surprises.',
    audience: 'candidates',
    minutes: 4,
    steps: [
      { title: 'A desktop of your own', text: 'You get a computer screen with Mail, Files and the apps the job uses, such as a spreadsheet, a help desk or a CRM, with the data already in them.' },
      { title: 'Five timed parts', text: 'A briefing, the core task, a curveball where something changes, a stretch of juggling several requests with one judgement call, and a short report back to your manager.' },
      { title: 'Move on with Next', text: 'The bar at the top shows the part you’re in and the time left. Press Next when you’re done with a part.' },
      { title: 'Use the AI assistant if it’s there', text: 'Some simulations include an AI assistant, as at work. How well you use it counts, so check what it gives you.' },
      { title: 'Report back clearly', text: 'Your summary at the end matters: say what you did, what changed and what you’d do next.' },
    ],
    tips: ['Data moves between apps by copy and paste, Files and CSV, just as on a real computer.'],
    next: ['prepare-for-a-test', 'answer-a-job-invitation'],
  },
  {
    slug: 'answer-a-job-invitation',
    title: 'Answer a job invitation',
    summary: 'A company sent you its tests or a job simulation: where to find it and how attempts work.',
    audience: 'candidates',
    minutes: 2,
    steps: [
      { title: 'Find the invitation', text: 'It shows at the top of your home page and in your notifications, with the company, the job and how long the tests take.' },
      { title: 'Check how many attempts you have', text: 'Most companies allow one attempt. Some allow two, three or no limit; the briefing tells you before you start.' },
      { title: 'Take it when you’re ready', text: 'Leaving part way uses your attempt, and with one attempt there’s no retake. Start only when you have the time free.' },
      { title: 'Your result goes to the company', text: 'Finish the job’s tests and your application is sent with them. You’ll see feedback on how it went.' },
    ],
    next: ['job-simulations-explained', 'verified-scores-and-applying'],
  },
  {
    slug: 'get-found-by-companies',
    title: 'Get found by companies',
    summary: 'How companies find people on Corprax, and what makes them pick you.',
    audience: 'candidates',
    minutes: 2,
    steps: [
      { title: 'Take tests for the job you want', text: 'Companies search by the skills their roles need. Each test you take adds those skills to your profile.' },
      { title: 'Keep your profile complete', text: 'Your role, location, how you like to work and your experience all help a company see you fit.' },
      { title: 'Climb the leaderboards', text: 'Each test has a leaderboard of the people who took it, in order. Companies browse them to find people.' },
      { title: 'Watch for invitations', text: 'When a company likes your profile it sends you its job’s tests. Answer quickly: some jobs close fast.' },
    ],
    next: ['set-up-your-profile', 'answer-a-job-invitation'],
  },
  {
    slug: 'what-is-recorded-during-a-test',
    title: 'What’s recorded during a test',
    summary: 'Corprax keeps tests fair for everyone. Here’s exactly what it notices, and what it doesn’t.',
    audience: 'candidates',
    minutes: 2,
    steps: [
      { title: 'What it notices', text: 'Leaving full screen, switching tabs or windows, pasting text from outside the test, resizing or splitting the window, screenshot keys and a second screen being connected.' },
      { title: 'What it doesn’t', text: 'No camera, no microphone and nothing outside the browser. Corprax only sees what happens in the test page.' },
      { title: 'Who sees it', text: 'The company you take a test for sees a simple label from green to red beside your result, with what was recorded.' },
      { title: 'Staying in the clear', text: 'Close other apps first, stay in full screen, and use only the tools the test gives you, including its AI assistant where there is one.' },
    ],
    next: ['prepare-for-a-test', 'take-a-test'],
  },
  {
    slug: 'retakes-and-attempts',
    title: 'Retakes and attempts',
    summary: 'When you can take a test again, and why a job’s tests are usually one go.',
    audience: 'candidates',
    minutes: 1,
    steps: [
      { title: 'Library tests', text: 'You can take each library test again 14 days after you last started it. Companies see every attempt.' },
      { title: 'A company’s tests', text: 'A job’s tests and simulations allow one attempt unless the company chose more. The briefing says how many you have.' },
      { title: 'Starting counts', text: 'An attempt counts once you press Begin, finished or not. Leaving part way shows as left unfinished.' },
    ],
    next: ['answer-a-job-invitation', 'prepare-for-a-test'],
  },
];

export const guideBySlug = (slug: string | null | undefined) => GUIDES.find((g) => g.slug === slug);

export const guidePath = (g: Guide) => `/guides/${g.slug}/`;

// /guides/<slug>/ → the slug
export const guideSlugFromPath = (pathname: string) => pathname.match(/^\/guides\/([^/]+)\/?$/)?.[1] ?? null;
export const isGuidesPath = (pathname: string) => /^\/guides(\/|$)/.test(pathname);
