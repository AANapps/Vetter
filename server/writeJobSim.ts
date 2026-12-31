import { TASK_CLARITY_RULES } from './taskClarity.js';
import { cutOff } from './stop.js';
import Anthropic from '@anthropic-ai/sdk';
import { streamJson } from './streamJson.js';
import { meter } from './meter.js';
import { MAX_PROMPT, PRICES, SimulationCompany, apiFailure } from './generateTest.js';
import { AI_LAYER_RULES, NO_AI_LAYER, WORK_APP_CHECKS, WORK_APP_FORMATS } from './deskAppRules.js';

/**
 * Writes a whole AI-made job simulation as one day on the desktop, in the five timed parts every Corprax job simulation
 * has (src/data/modules/jobSimKit.ts), the way the Data Analyst's day at Ridgeway Coffee is built (daJobSim.ts):
 * Briefing 2 min, Core task 12, Curveball 6, Juggling and judgement 10, Report back 7, plus a 3-minute buffer.
 *
 * It's written from the job description, the company and everything the company said, plus the plan agreed in the chat
 * (server/planTest.ts), in three requests so each stays inside the host's five-minute limit and each reply shape is
 * small enough for Claude to hold to exactly: the setting (the cast, the apps, what's planted), then the desk
 * (everything pre-loaded on the computer, with the issues planted in it), then the script written against both (the
 * emails, who writes back, each part's brief and how it's marked). The browser (src/lib/jobSimBuild.ts) turns it into a test with jobSimulation(), works out every
 * spreadsheet answer from the data, checks it, and sends it back here once with what's wrong to fix.
 */

export interface JobSimRequest {
  job?: string;
  jobTitle?: string;
  company?: SimulationCompany;
  // Everything the company said: the chat's messages and what it settled earlier
  brief: string;
  background?: string;
  research?: string;
  // The plan agreed in the chat: its five parts, cast and blueprint
  plan?: { title?: string; description?: string; company?: string; setting?: string; people?: string[]; blueprint?: string[]; items?: { ref: string; title: string; brief: string; minutes: number; software?: string; appId?: string }[] };
  // A focused day: the one thing the company asked to test, and nothing else (see FOCUSED below)
  focus?: string;
  // The AI-at-work layer (agents with planted mistakes, capability-tagged checks): the company's switch, on by default
  aiLayer?: boolean;
  // A day already written, to change as asked or to fix
  current?: unknown;
  change?: string;
  problems?: string[];
  // Which step to write: the setting (world), the computer's contents for it (desk), or the script for both
  stage: 'world' | 'desk' | 'script';
  world?: unknown;
  // Corprax's app library: apps the day can put on the desktop (a help desk, a CRM), each filled with the day's data
  library?: { id: string; name: string; product: string; summary: string; features?: string[] }[];
  // For the script: the library apps on the desktop, fitted to the day (their data, what they save, what's planted)
  appsInDay?: { id: string; label: string; state: string; data: string; planted: string[] }[];
}

const MAX_TEXT = 12000;

const str = { type: 'string' };
const strs = { type: 'array', items: str };
const file = { type: 'object', properties: { name: str, content: str }, required: ['name', 'content'], additionalProperties: false };
const files = { type: 'array', items: file };
const mail = (extra: Record<string, unknown> = {}, req: string[] = []) => ({
  type: 'object',
  properties: { from: str, subject: str, body: str, attachments: files, ...extra },
  required: ['from', 'subject', 'body', 'attachments', ...req],
  additionalProperties: false,
});

export const jobSimSchema = {
  type: 'object',
  properties: {
    reply: str,
    role: str,
    company: str,
    domain: str,
    day: str,
    description: str,
    category: str,
    skillsTested: strs,
    scenario: str,
    briefing: str,
    briefs: { type: 'object', properties: { core: str, curveball: str, juggling: str, report: str }, required: ['core', 'curveball', 'juggling', 'report'], additionalProperties: false },
    // The briefs as they read with no AI in the day ("" where the same)
    briefsWithoutAi: { type: 'object', properties: { core: str, curveball: str, juggling: str, report: str }, required: ['core', 'curveball', 'juggling', 'report'], additionalProperties: false },
    user: { type: 'object', properties: { name: str, role: str }, required: ['name', 'role'], additionalProperties: false },
    time: str,
    apps: { type: 'array', items: { type: 'string', enum: ['sheet', 'browser', 'sql', 'code', 'chat', 'helpdesk', 'crm', 'docs', 'bi', 'forms', 'calendar', 'kb', 'board', 'agents'] } },
    contacts: { type: 'array', items: { type: 'object', properties: { name: str, role: str, email: str }, required: ['name', 'role', 'email'], additionalProperties: false } },
    workbookName: str,
    sheets: { type: 'array', items: { type: 'object', properties: { name: str, rows: { type: 'array', items: strs } }, required: ['name', 'rows'], additionalProperties: false } },
    databaseName: str,
    tables: { type: 'array', items: { type: 'object', properties: { name: str, columns: strs, rows: { type: 'array', items: strs } }, required: ['name', 'columns', 'rows'], additionalProperties: false } },
    homepage: str,
    pages: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          url: str,
          site: str,
          title: str,
          blocks: {
            type: 'array',
            items: {
              type: 'object',
              properties: { kind: { type: 'string', enum: ['h1', 'h2', 'p', 'note', 'link', 'table', 'download'] }, text: str, url: str, columns: strs, rows: { type: 'array', items: strs }, file },
              required: ['kind', 'text', 'url', 'columns', 'rows', 'file'],
              additionalProperties: false,
            },
          },
        },
        required: ['url', 'site', 'title', 'blocks'],
        additionalProperties: false,
      },
    },
    files,
    // The built-in work apps' data, as one JSON text (a schema for each would make the reply shape too large to hold to)
    work: str,
    project: {
      type: 'object',
      properties: {
        name: str,
        files: { type: 'array', items: { type: 'object', properties: { name: str, content: str, readonly: { type: 'boolean' } }, required: ['name', 'content', 'readonly'], additionalProperties: false } },
        testFile: str,
        checks: { type: 'array', items: { type: 'object', properties: { id: str, code: str }, required: ['id', 'code'], additionalProperties: false } },
      },
      required: ['name', 'files', 'testFile', 'checks'],
      additionalProperties: false,
    },
    inbox: {
      type: 'array',
      items: mail({ id: str, phase: { type: 'string', enum: ['', 'core', 'curveball', 'juggling', 'report'] }, to: strs, cc: strs, date: str, bodyWithoutAi: str }, ['id', 'phase', 'to', 'cc', 'date', 'bodyWithoutAi']),
    },
    replies: {
      type: 'array',
      items: {
        type: 'object',
        properties: { id: str, to: str, mustMention: { type: 'array', items: strs }, mustAttach: str, reply: mail(), otherwise: mail() },
        required: ['id', 'to', 'mustMention', 'mustAttach', 'reply', 'otherwise'],
        additionalProperties: false,
      },
    },
    checks: {
      type: 'array',
      items: {
        type: 'object',
        properties: { part: { type: 'string', enum: ['core', 'curveball', 'juggling', 'report'] }, description: str, input: str, expected: str, rubric: strs, capability: { type: 'string', enum: ['', 'fluency', 'solve', 'verify', 'judgement', 'orchestrate', 'supervise', 'safety', 'adapt'] } },
        required: ['part', 'description', 'input', 'expected', 'rubric', 'capability'],
        additionalProperties: false,
      },
    },
  },
  required: ['reply', 'role', 'company', 'domain', 'day', 'description', 'category', 'skillsTested', 'scenario', 'briefing', 'briefs', 'briefsWithoutAi', 'user', 'time', 'apps', 'contacts', 'workbookName', 'sheets', 'databaseName', 'tables', 'homepage', 'pages', 'files', 'work', 'project', 'inbox', 'replies', 'checks'],
  additionalProperties: false,
};

// The two halves of the day, each a schema of its own
const pick = (keys: string[], extra: Record<string, unknown> = {}) => ({
  type: 'object',
  properties: { ...Object.fromEntries(keys.map((k) => [k, (jobSimSchema.properties as Record<string, unknown>)[k]])), ...extra },
  required: [...keys, ...Object.keys(extra)],
  additionalProperties: false,
});
// The world is written in two steps, each its own reply shape: one shape for all of it is more than Claude can hold to
// exactly (a 400, "The compiled grammar is too large"). First the setting (who, where, which apps, what's planted),
// then the desk: the data, pages, files and project on the computer, written to it
const WORLD_KEYS = ['role', 'company', 'domain', 'day', 'description', 'category', 'skillsTested', 'scenario', 'briefing', 'user', 'time', 'apps', 'contacts'];
const DESK_KEYS = ['workbookName', 'sheets', 'databaseName', 'tables', 'homepage', 'pages', 'files', 'work', 'project'];
const SCRIPT_KEYS = ['reply', 'briefs', 'briefsWithoutAi', 'inbox', 'replies', 'checks'];
// planted: for the script's writer, each issue in the data and where it is, and the facts and figures the day turns on
// libraryApps: apps from the library on the desktop, each with what it must hold for the day; newApps: software the job
// uses that the library doesn't have yet, which Corprax builds (empty strings when there's none)
const appBrief = { type: 'object', properties: { id: str, label: str, brief: str }, required: ['id', 'label', 'brief'], additionalProperties: false };
const newApp = { type: 'object', properties: { app: str, product: str, label: str, brief: str }, required: ['app', 'product', 'label', 'brief'], additionalProperties: false };
const newApps = { type: 'array', items: newApp };
// A focused day's own parts, in order (the standard day leaves this [])
const partSpec = { type: 'object', properties: { id: { type: 'string', enum: ['briefing', 'core', 'curveball', 'juggling', 'report'] }, title: str, minutes: { type: 'number' } }, required: ['id', 'title', 'minutes'], additionalProperties: false };
const STAGE_SCHEMAS = {
  world: pick(WORLD_KEYS, { planted: strs, libraryApps: { type: 'array', items: appBrief }, newApps, parts: { type: 'array', items: partSpec }, title: str }),
  desk: pick(DESK_KEYS, { planted: strs }),
  script: pick(SCRIPT_KEYS),
};

const STAGE_NOTES = {
  world: `WRITE NOW: THE SETTING ONLY (the first of three steps; the data on the computer is written next, then the emails
and checks, all against what you write now). The company, the role, the cast, the apps on the desktop, the library apps
and any new app for the day the plan describes, and the plan of what's planted. planted: one line each for every issue
to plant and exactly where it will be (sheet and rows, table, page, file, function, app record), the curveball's
change, the judgement call, and the key figures and names the data, emails and checks will need. parts [] and
title "" (the standard five parts), unless FOCUSED below says otherwise.`,
  desk: `WRITE NOW: THE COMPUTER'S CONTENTS ONLY (the second of three steps): the sheets, tables, pages, files, work and project
pre-loaded for THE SETTING above, for exactly its apps (an app it doesn't list stays empty: "" or []), with its cast,
company and figures. Build every planted issue into the data exactly where THE SETTING says, and prepare the curveball
(e.g. the draft figure is what's in the data; the corrected one comes later by email). planted: THE SETTING's lines,
updated to say exactly where each issue now is (sheet name and rows, table and ids, page url, file name, function).`,
  script: `WRITE NOW: THE SCRIPT ONLY (the second of two steps): reply, briefs, inbox, replies and checks for THE WORLD
above, used exactly as written: every sheet name, cell, column, page url, file name, project check id, address and
figure must match it. Every planted issue is handled by a check, and the report back's rubric names them.`,
};

const RULES = `You write job simulations for Corprax, a skills-based hiring platform. A job simulation is ONE working day on a
desktop computer, 40 minutes, for someone applying to the job described. Whoever does well can really do this job;
whoever can't is found out. Plain British English, no em dashes.

THE STRUCTURE (fixed; every Corprax job simulation has exactly these five timed parts)
1. Briefing, 2 min, not marked: who they are, the company, their manager, their tools. (briefing)
2. Core task, 12 min: the most important work of THIS job, simple first, then harder. (briefs.core)
3. Curveball, 6 min: something changes or goes wrong (a corrected figure, a new requirement, a bug report, a client
   changing their mind) and they adapt the work they've done. Its email has phase "curveball". (briefs.curveball)
4. Juggling and judgement, 10 min: two or three demands at once from different people (emails with phase "juggling"),
   plus ONE grey-area decision with no perfect answer, where they must decide and give a reason (e.g. a colleague asks
   them to leave something out, bend a rule, or prioritise their request over the manager's). (briefs.juggling)
5. Report back, 7 min: an email to the manager (or another team) summarising the work. (briefs.report)
When THE PLAN gives other minutes for the parts (the company chose a different length), those minutes stand: size each
part's work to fit them, less work for a shorter day.
Plus 3 minutes to read, switch apps and check.

TO FIT 40 MINUTES
- The data is pre-loaded: sheets already in the workbook, tables already in the database, the project already open.
  The candidate works; they don't set up.
- Every task counts twice: plant one or two issues in the day (duplicate rows, a wrong figure, a missing detail, a
  failing edge case) that nobody mentions. The juggling or core work is marked on handling them, and the report back
  is marked on whether it names them.
- As many work environments (apps) as the job's real process uses, besides Mail and Files, which every
  desktop has (never mention an AI assistant unless the AI-at-work layer is on): no fewer than two, and no limit. Corprax builds new apps one at a time, so four or more is fine when the
  work really moves through them; never drop a tool the process needs.
- Short briefs: reading time counts. Each brief says which email to read first, then one short numbered step for each
  task, pointing to the emails for detail. Write each step on its own line as
  1. Skill or task [app › place]: what to do, in one sentence
  and put its details, if it has two or more, on lines under it starting "- ". The title is 2 to 5 words. In the square
  brackets goes where it's done: the app's id exactly as in apps (mail, sheet, bi, sql, docs, browser, a library app's
  id …) and, after ›, the sheet, page or board in it; two apps are joined with " + ". Every step says where. Put
  **double stars** round the few words that matter most (a sheet, a title to use, a deadline). Never a long paragraph.

MADE FOR THIS COMPANY AND THIS JOB
- Set the day AT the hiring company (company = its name; domain = its email domain, from its website if given, else a
  plausible one). Use what the company told you: its products, customers, sector, location, tools, team names, and
  the duties, tools and seniority in the job description. Every task is one the job description says this person does.
- THE JOB'S OWN SOFTWARE: when the job is done in a particular kind of software (a help desk for support, a CRM for
  sales, a booking system, an ads manager), the day happens in it. If CORPRAX'S APP LIBRARY (below) has it, list it in
  libraryApps: its id, label (the name on the taskbar, e.g. "Deskly") and brief: everything it must hold for the day
  (the records, how many, the planted issues and exactly where they are, the curveball's effect), consistent with the
  rest of the world. Corprax writes its data from that brief. If the job's main software isn't in the library, describe
  it in newApps, one entry per app the library lacks: app (the real product, or "Generic <kind>"), product (its kind
  in a few words), label (an invented name for the taskbar) and brief (its screens and what it must hold for the day);
  Corprax builds each. Otherwise newApps and libraryApps are []. Every library or new app is one of the work
  environments.
- Pick the other environments from the tools the job really uses: sheet (Spreadsheet: Excel-style, formulas), browser (an
  intranet, a client portal, a supplier site, documentation: pages with text, tables, links and downloads), sql (a
  database to query with SQL; data only, its results reach the marks through the sheet or emails), code (a small
  JavaScript project with tests), and Corprax's BUILT-IN work apps: chat (Slack/Teams), helpdesk (Zendesk-style tickets),
  crm (Salesforce/HubSpot-style records), docs (Word/Google Docs), bi (Power BI-style report from any CSV or table),
  forms (internal forms: refunds, incidents), calendar (meetings and invites), kb (help centre or policies, read only),
  board (monday.com or Jira project board). PREFER A BUILT-IN APP over libraryApps or newApps whenever the job's software
  is one of those kinds (they're ready, cost nothing to build and share data with every other app); use libraryApps or
  newApps only for software of another kind (an ads manager, a till, a booking system) or when the plan names a library
  app id.
- THE APPS WORK TOGETHER like real ones: every table can be saved from one app as a CSV in Files (Spreadsheet Export CSV,
  Database Save results, the help desk, CRM, board and forms' Save as CSV, BI's Save data) and opened, imported, attached
  or pasted in another (Spreadsheet Import CSV, Database Import flat file, CRM and board Import, BI Get data, Mail and
  Chat attachments, Docs paste as a table). A good day makes the candidate carry work across apps (e.g. export the
  tickets, analyse them in the spreadsheet, chart them in BI, attach the chart to the report). Every app's window also has
  Save and Email (a copy of what it shows, to Files or an email), and BI's Save report gives "<report name>.pbix", so an
  email asking for a report, a dashboard or a workbook can always be answered with it attached.
- The cast: the candidate (user; their email is first.last@domain, made by Corprax) and 3 to 6 colleagues in contacts,
  each "First Last", their role and first.last@domain. Everyone who writes or is written to is in contacts.
- The figures must be consistent everywhere: emails, pages, files and data say the same thing.
- NOTHING GIVES AWAY AN ANSWER: the desktop is one place, so the candidate can go back and change earlier work. No brief,
  email, reply, page, file, finished dashboard or agent's draft states what another part asks them to work out, find or
  decide (a total, which stores missed, the cause of a fault, the planted issue). A later email says "the figure you
  worked out" or "the fault you found", never the figure or the fault. The one exception is the curveball's own new
  fact, and a colleague's or agent's planted wrong figure.

THE DESKTOP'S CONTENT
- time: when the day starts, e.g. "Mon 09:00". day: e.g. "Monday at <company>".
- inbox: 4 to 8 emails. phase "" for emails waiting at the start (the manager's request for the core task, the
  material it needs, one ordinary email that doesn't matter); "curveball" for the curveball; "juggling" for the new
  demands and the grey-area request; "report" only if someone asks for something extra then. id is short ("m-ana").
  from is "Name <address>"; to and cc are addresses. date like "Mon 08:52". attachments are CSV or text files.
- replies: people who write back when emailed. Usually one: the manager thanks them when the report arrives with the
  right attachment (mustAttach), and otherwise asks for it. mustMention groups of words, any one of each; [] for none.
  otherwise with an empty from, subject and body when there's nothing to say.
- sheets (when apps has sheet): the workbook, pre-loaded. Each sheet's rows are rows of cell strings, the first being
  the header; numbers written plainly ("4200", "3.5"); a formula starts with "=". A sheet the candidate fills in has
  its header and its row labels, the cells to fill left as "". 10 to 60 data rows per sheet; 2 to 4 sheets.
  workbookName like "q1_store_performance.xlsx". Otherwise sheets [] and workbookName "".
- tables (when apps has sql): each table's name (snake_case), columns and rows of strings; 10 to 60 rows. databaseName
  like "crm.db". Otherwise [] and "".
- pages (when apps has browser): 2 to 5 pages of one site, homepage its first url (no https://, e.g.
  "intranet.company.co.uk", "intranet.company.co.uk/news"). Each block has every field; fields a block doesn't use
  are "" or [] (a download's file has name and content; other blocks' file is {"name":"","content":""}). Put facts
  the work needs there (a policy, a notice explaining a dip, a price list, the API docs). Otherwise pages [] and "".
- project (when apps has code): name, files (small: 2 to 4 files, plain JavaScript functions, no imports or modules,
  each under 80 lines; one readonly file allowed), testFile (a file of the candidate's own tests, written
  test("name", () => { expect(fn(1)).toBe(2); })), checks: Corprax's hidden tests, each a test body using the project's
  functions with expect(x).toBe / toEqual / toBeCloseTo / toThrow, that FAIL on the code as given and pass once the
  work is done right. Otherwise {"name":"","files":[],"testFile":"","checks":[]}.
- files: anything else handed over at the start (often []). A Word document handed over is a file named "*.docx"
  whose content is simple HTML (<h1>, <p>, <ul><li>, <table>).
- work (when apps has a built-in work app; otherwise "{}"): ONE JSON text (valid JSON, double quotes) with a key per
  built-in app in apps, each holding that app's data for the day, with the planted issues in it:
${WORK_APP_FORMATS}
  Records, tickets and items: 5 to 25 each, realistic, consistent with the emails and files.

${TASK_CLARITY_RULES}
In a job simulation, a clear brief numbers its tasks, starts each with its skill and says in brackets where it's done, one a line.

THE CHECKS (how the day is marked; each has part, description, input, expected, rubric)
Every marked part (core, curveball, juggling, report) has 2 to 5 checks; 10 to 16 in all. description is what it looks
for, short ("Q1 sales are right for every store"). input is one of:
  sheet:=FORMULA          a formula run on the candidate's workbook, e.g. sheet:=Summary!C2, or several cells joined
                          sheet:=Summary!C2&" / "&Summary!C3. Count-style checks work well:
                          sheet:=COUNTIF(orders!A:A,"RC-1004"), sheet:=COUNTA(orders!A:A)-1, sheet:=ISFORMULA(Summary!C2)
  sent:<address>          an email went to them (expected "true")
  attached:<address>:<part of a file name>   an email to them carried that file (expected "true")
  mail:<address>          the last email to them, marked against rubric
  mailwith:<address>:<part of a file name>   the email to them carrying that file, marked against rubric
  visited:<url>           the page was opened (expected "true")
  app:<app id>:<path>     a value in a library or new app's saved state (THE APPS ON THE DESKTOP below give each
                          one's state, data and planted issues), e.g. app:deskly:tickets.9004.group with expected
                          "Team Leads"; several right answers "a|b", a list as a JSON array. It must NOT already have
                          that value at the start
  test:<project check id> one of the project's checks passes (expected "passes")
  The built-in apps (ids as written in work):
${WORK_APP_CHECKS}
expected: for sheet checks, the right value; when it depends on the data, write it as a formula starting with "="
  on the pre-loaded workbook (a value from the curveball's email written in as a number), e.g.
  =SUMIF(q1_sales!A:A,"S01",q1_sales!D:D)&" / "&SUMIF(q1_sales!A:A,"S02",q1_sales!D:D): Corprax works it out, so never
  compute a total yourself. A sheet check must NOT already pass on the workbook as given. Several right answers: "a|b".
  For mail checks expected is "" and rubric lists 2 to 4 things a strong answer does, specific to the day (the figures,
  the names, the planted issue); otherwise rubric is [].
The report back is marked on an attached file or sent email AND on a rubric that names the planted issues. The
grey-area decision is marked with a rubric on the reply to whoever asked: the decision, the reason, a fair alternative,
the tone.

ALSO
- role: the job's title, e.g. "Data Analyst". category: a short field name, e.g. "Data Analysis". skillsTested: 4 to 6.
- description: 1 to 2 sentences for the company: what the candidate does in each part. scenario: 2 short paragraphs
  shown beside the desktop: who they are, where, what's on the computer.
- reply: one sentence to the company on what you wrote (or changed).

A MODEL DAY (Data Analyst at a coffee chain, clear tasks): Core: Analysis: fill a Summary sheet with every store's Q1 sales, target, % and
Met/Missed by formula from pre-loaded weekly sales and targets. Dashboard: build three visuals in BI. Investigation: find on the
intranet why stores missed. Curveball:
Finance emails that one target was the December draft; the corrected value is in the email, so a store now misses.
Forecasting: he also wants next quarter's sales for three stores, where one closed week and one new competitor make a
plain average wrong. Juggling: Data cleaning: a till export (it has duplicated orders nobody mentioned, regions typed badly), give Marketing one
revenue number from it, and an area manager asks to leave their store out of the board summary (the judgement call).
Report back: email the Operations Director the summary with the workbook attached, marked on naming the stores that
missed and why, the forecast and what it assumes, and on flagging the duplicates and the corrected target.`;

// When the company asked to test one specific thing only. Overrides THE STRUCTURE and TO FIT 40 MINUTES above
const focusedRules = (focus: string) => `FOCUSED: THE COMPANY ASKED TO TEST ONLY THIS, AND NOTHING ELSE:
${focus.slice(0, 4000)}

This overrides THE STRUCTURE, TO FIT 40 MINUTES and A MODEL DAY above. Follow the company's decision strictly:
- Every task, email, file, record and check is about exactly what the company asked for. Nothing else goes in: no
  curveball, no juggling, no grey-area decision, no report back, no briefing, no unrelated emails, no other skills,
  unless THE COMPANY'S request, the plan or THE COMPANY WANTS THIS CHANGED asks for it. Keep everything it has added.
- Simulate it exactly as it's really done: the real product's screens, settings, options, field names, file formats,
  defaults, limits, validation and error messages, and the specific configuration the company named, from the research
  and the plan. A person who does this for a living must find nothing wrong.
- parts (world step): the day's parts in order, only the ones asked for. The marked work goes in "core" (title it after
  the work, e.g. "Import the contact list", minutes sized to it, usually 8 to 25); use "curveball", "juggling" and
  "report" only as further slots for further things the company asked for, each titled after its work; "briefing"
  (not marked) only if asked for. title: "<Role> Job Simulation: <what it tests>". Briefs for parts not in the day are "".
- Every check is in one of the day's parts. Each part has 2 to 6 checks; 3 to 12 in all. Inbox: only emails the work
  needs (often one: the request). A planted issue only where it's part of the work asked for (e.g. a bad row in the
  file to import), never a new task.
- apps: only the app or apps the work happens in, plus Mail.`;

const stageOf = (req: JobSimRequest) => (req.stage === 'script' || req.stage === 'desk' ? req.stage : 'world');

export async function writeJobSim(body: unknown, apiKey: string | undefined, model: string): Promise<{ status: number; json: unknown }> {
  const req = body as JobSimRequest;
  if (!req || (!req.brief?.trim() && !req.job && !req.plan && !req.current)) return { status: 400, json: { error: 'Say what the job is.' } };
  if (!apiKey) return { status: 503, json: { error: 'not-configured' } };

  const c = req.company;
  const company = c?.name
    ? `THE HIRING COMPANY (the day is set here):\n${[`Name: ${c.name}`, c.industry && `Industry: ${c.industry}`, c.headquarters && `Based in: ${c.headquarters}`, c.website && `Website: ${c.website}`, c.description && `About: ${c.description}`].filter(Boolean).join('\n')}`
    : '';
  const plan = req.plan
    ? `THE PLAN THE COMPANY AGREED (follow it):\n${[
        req.plan.title && `Title: ${req.plan.title}`,
        req.focus?.trim() && `Focused on (only this): ${req.focus}`,
        req.plan.setting && `Setting: ${req.plan.setting}`,
        req.plan.people?.length && `People:\n${req.plan.people.join('\n')}`,
        req.plan.blueprint?.length && `What the hire needs:\n${req.plan.blueprint.join('\n')}`,
        req.plan.items?.length &&
          `The parts:\n${req.plan.items
            .map((i) => `- ${i.title} (${i.minutes} min): ${i.brief}${i.software?.trim() ? ` [Done in ${i.software}: ${i.appId?.trim() ? `library app ${i.appId}, so list it in libraryApps` : 'not in the library, so describe it in newApps'}]` : ''}`)
            .join('\n')}`,
      ]
        .filter(Boolean)
        .join('\n\n')}`
    : '';
  const content = [
    req.jobTitle ? `THE ROLE: ${req.jobTitle}` : '',
    req.job ? `THE JOB DESCRIPTION:\n${req.job.slice(0, MAX_PROMPT)}` : '',
    company,
    req.background?.trim() ? `WHAT THE COMPANY SAID EARLIER:\n${req.background.slice(0, MAX_TEXT)}` : '',
    req.brief?.trim() ? `WHAT THE COMPANY SAID:\n${req.brief.slice(0, MAX_TEXT)}` : '',
    req.research ? `HOW THE JOB IS REALLY DONE (research; every task, term and figure must match it):\n${req.research.slice(0, MAX_TEXT)}` : '',
    plan,
    req.current ? `THE DAY AS WRITTEN:\n${JSON.stringify(req.current).slice(0, 60000)}` : '',
    req.change ? `THE COMPANY WANTS THIS CHANGED (write your half again with exactly that change, everything else kept):\n${req.change.slice(0, MAX_TEXT)}` : '',
    req.problems?.length ? `CORPRAX'S CHECKS FOUND THESE PROBLEMS. Write your half again with every one fixed and everything else kept:\n${req.problems.map((p) => `- ${p}`).join('\n')}` : '',
    req.stage === 'desk' && req.world ? `THE SETTING, ALREADY WRITTEN:\n${JSON.stringify(req.world).slice(0, 30000)}` : '',
    req.stage === 'world' && req.library?.length
      ? `CORPRAX'S APP LIBRARY (apps the desktop can have):\n${req.library
          .slice(0, 40)
          .map((a) => `- id ${a.id}: ${String(a.name).slice(0, 80)} (${String(a.product).slice(0, 60)}). ${String(a.summary).slice(0, 300)} Features: ${(a.features ?? []).slice(0, 25).join('; ').slice(0, 900)}`)
          .join('\n')}`
      : req.stage === 'world'
        ? "CORPRAX'S APP LIBRARY is empty: libraryApps is []; use newApps for any software the job needs that isn't built in."
        : '',
    req.stage === 'script' && req.world ? `THE WORLD, ALREADY WRITTEN:\n${JSON.stringify(req.world).slice(0, 60000)}` : '',
    req.stage === 'script' && req.appsInDay?.length
      ? `THE APPS ON THE DESKTOP (mark work in them with app:<id>:<path> checks):\n${req.appsInDay
          .slice(0, 3)
          .map((a) => `APP ${a.id} ("${a.label}")\nIts saved state: ${String(a.state).slice(0, 3000)}\nWhat's planted and how it's marked: ${(a.planted ?? []).slice(0, 30).join('\n') || 'not listed'}\nIts data: ${String(a.data).slice(0, 25000)}`)
          .join('\n\n')}`
      : '',
    req.aiLayer === false ? NO_AI_LAYER : AI_LAYER_RULES,
    req.focus?.trim() ? focusedRules(req.focus) : '',
    STAGE_NOTES[stageOf(req)],
  ]
    .filter(Boolean)
    .join('\n\n');

  const stage = stageOf(req);
  const client = new Anthropic({ apiKey });
  try {
    const message = await streamJson(client, {
        model,
        max_tokens: 32000,
        // The world is mostly data, written quickly; the script decides how the day is marked, so it thinks more
        output_config: { effort: stage === 'script' ? 'medium' : 'low', format: { type: 'json_schema', schema: STAGE_SCHEMAS[stage] } },
        ...(!model.includes('haiku') && { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' as const }),
        system: [{ type: 'text', text: RULES, cache_control: { type: 'ephemeral' } }],
        messages: [{ role: 'user', content }],
      });
    meter(model, message.usage);
    const price = PRICES[model];
    const { input_tokens, output_tokens } = message.usage;
    if (price) console.log(`[write-job-sim ${stage}] ${input_tokens} in, ${output_tokens} out: $${((input_tokens * price.input + output_tokens * price.output) / 1e6).toFixed(3)}`);
    if (message.stop_reason === 'refusal') return { status: 422, json: { error: 'Corprax declined to write this. Try describing the job differently.' } };
    if (cutOff(message.stop_reason)) return { status: 502, json: { error: 'The job simulation came back incomplete. Try again.' } };
    return { status: 200, json: JSON.parse(message.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('')) };
  } catch (err) {
    return apiFailure('write-job-sim', err);
  }
}
