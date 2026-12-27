# Pricing

## Price list from 2026-12-24 (live; replaces every plan table below)

Australian dollars, excluding GST. Set in `server/plans.ts`.

| Plan | Monthly | Yearly | Open jobs | New custom job sims | Seats | AI credits |
|---|---|---|---|---|---|---|
| Free | $0 | – | 1 (first 15 applicants) | None | Unlimited | 200 once |
| Starter | $299 | $2,990 | 2 | None | Unlimited | 1,000/mo |
| Growth | $399 | $3,960 | 10 | 2/mo | Unlimited | 2,500/mo |
| Scale | $990 | $9,900 | Unlimited | 8/mo | Unlimited | 6,000/mo |
| Pay per role | $499 once | – | +1 for 60 days | 1 | Unlimited | 1,000 per pass |
| Enterprise | From $25,000/year | | Unlimited per division | By contract | Unlimited | By contract |

- Changed 2026-12-27: Starter was $199 with 1 open job, Growth had 3, Scale 10. Growth is now the one to pick: $100 over
  Starter for five times the jobs, custom simulations and candidate search. Anyone who subscribed before keeps their price.
- Open jobs are counted at once, not per month: closing or deleting a job makes room. Closing keeps its results.
- Seats: unlimited on every plan since 2026-12-27, same price. The seat code is kept, so limits can come back from the
  admin page; decide then who keeps unlimited, and count people with Hire access.
- Ready-made (library) job simulations are on every plan. Pool search from Growth; CSV export and branding on Scale.
- Past the included number, a new custom simulation is paid from bought AI credit. Changing one never counts. Kept on the
  server (`server/simLimit.ts`), from the Stripe ledger.
- Yearly subscribers get their AI credits and simulations month by month (before this they got one month's credits a year).
- Enterprise starts with a $5,000 three-month pilot, credited to year one. SSO, ATS integrations and a compliance pack
  aren't built, so they aren't advertised. No placement fee at launch.
- Subscriptions sold in pounds before this keep their price and limits. To move to a new plan they cancel, then subscribe
  again once it ends (Stripe won't mix currencies on a customer).
- Admin tier edits are saved in `settings/plans` under `tiersAud`; the older `tiers` (pound prices) is ignored.
- AI credit packs are still sold in pounds.
- Review after the first 10 paying companies; $499 per role is the price we're least sure of.

Draft, October 2026. Competitor figures are rough and need checking against current price lists before launch.

## What a test costs us to make

AI test creation calls Claude once per new test: about 3,000 tokens in and 4,000–9,000 out. Suggesting
existing tests from the library is free (Corprax matches them itself).

| Model | Price per 1M tokens (in / out) | Per test | Per 100 tests | Per 1,000 tests |
|---|---|---|---|---|
| **Claude Haiku 5.5** (default) | $0.10 / $0.50 | ~$0.002–0.005 | ~$0.20–0.50 | ~$2–5 |
| Claude Sonnet 5.6 | $2 / $10 | ~$0.05–0.10 | ~$5–10 | ~$50–100 |
| Claude Opus 5.6 | $4 / $20 | ~$0.10–0.20 | ~$10–20 | ~$100–200 |

These are estimates; the server logs the real tokens and cost of every test it writes. Measured on Haiku: $0.001 for a
5-question test, $0.003 for a 6-question senior test with coding.

> Out of date (November 2026): tests are now planned, written section by section and given working app simulations,
> on Sonnet by default, so a full test costs far more than this table says. See "AI credit and plans" below.

AI marking (a second look at code, SQL and short answers that weren't fully right) costs about $0.0002–0.0005 per
candidate on Haiku, so 1,000 candidates is roughly 20–50p.

## What employers pay elsewhere

| Alternative | Typical price |
|---|---|
| Skills-test platforms (TestGorilla, HackerRank, Codility and similar) | ~£60–400 a month, or several hundred to thousands a year |
| Per-candidate assessment providers | ~£5–40 per candidate |
| Job ads (Indeed, Seek and similar) | ~£100–400+ per job |
| Recruitment agencies | 15–25% of first-year salary (£5k–15k for a typical hire) |

## Plans

These are the plans on the pricing page (`src/components/PricingSection.tsx`), on the Hiring side of the home page (`src/components/BusinessLanding.tsx`, `/#/business`), which visitors reach with the Looking for work | Hiring switch.

| Plan | Price | What's included |
|---|---|---|
| Free | £0 | 1 active job, up to 25 candidates, library tests |
| Per job | £79 per job | 1 job for 30 days, unlimited candidates, AI-written tests and simulations, AI marking |
| Growth | £149/month, or £1,490/year | Up to 5 active jobs, 3 seats, CSV export, search the candidate pool |
| Scale | £349/month, or £3,490/year | Unlimited jobs and seats, your branding on tests, priority support |
| Enterprise | Custom | Tests written by the Corprax team, SSO, ATS integration, invoicing |

Annual billing is two months free. Watch how many jobs a typical employer posts: if most post 4 or more, consider
£199 for Growth; if few free employers reach 25 candidates, lower that limit.

## Recommended plan for launch (2026-11-21): aim £10k+ MRR

Agreed as the direction to build towards. Supersedes the "Plans" table above once built.

| Plan | Price | Limits | AI allowance |
|---|---|---|---|
| Free | £0 | 1 active job, 15 applicants, library tests, scores + pass/fail only | £2 once |
| Starter | £99/mo | 3 jobs, 2 seats | £10/mo |
| Growth | £249/mo | 10 jobs, 5 seats | £25/mo |
| Scale | £549/mo | Unlimited jobs and seats | £60/mo |
| Per job | £149 one-off | 1 job, 30 days | (as Starter) |
| Enterprise | Custom | ATS, SSO, invoicing | custom |

- Candidates free, always.
- Paid: AI builder + AI job sims (allowance, top-ups beyond), library job sims (Growth+), full candidate reports
  (integrity, answers, sim replay, why they fit; free shows score only), candidate pool search + invites, more jobs and
  seats, branding/CSV (Scale), ATS/SSO (Enterprise).
- Project Manager (Projects & CRM, Team, Training): ~~£99/mo add-on or Scale only~~ replaced 2026-11-23: free CRM, dashboards and AI tasks in the paid plans (see "Free CRM, paid dashboards and AI (2026-11-23)"). Live training bookings charged per booking.
- Per job priced above Starter on purpose: one-off income isn't MRR.
- Annual = 2 months free.
- Path to £10k: e.g. 30 Starter + 20 Growth + 4 Scale ≈ £10.1k, about 55 paying companies.
- Built 2026-11-23: Stripe subscriptions, the job pass and the monthly AI allowance (README "Plans and paywalls").
  `AI_TESTS_FOR_ALL` stays on: every company can use AI, and the server stops it when the allowance and credit run out.

### How it's charged (2026-11-23)

- **Subscriptions, not per-test charges.** Monthly recurring revenue is the goal, and per-test prices put companies
  off the feature that sets Corprax apart. AI is metered only as an allowance so heavy users can't cost more than they pay.
- **The free plan sells the upgrade.** It's useful (a real job, real scores) but stops where value shows: candidates
  past 15 are counted but hidden, and the full report (integrity, answers, replay, fit) is shown locked with an
  Upgrade button. Locked features are visible, not hidden, so companies see what they'd get.
- **Every paywall names the plan that unlocks it** and opens the plans dialog with the reason at the top.
- **Upgrades take effect at once** with the difference charged now (prorated); cancelling runs to the end of the period.
- **Annual = 10 months**, shown as the default on the pricing page, for cash up front and lower churn.
- **Per job is priced above Starter** (£149 v £99) so anyone hiring twice is nudged to subscribe.
- Competitors for reference (November 2026, third-party figures, check before quoting): TestGorilla from about
  $1,600–1,700/year; HackerRank paid plans reported from about $100–165/month; Vervoe mostly quote-only.

## AI credit and plans (November 2026)

Companies now pay for AI test writing from prepaid credit (Stripe), charged at real Claude cost × `CREDIT_MARKUP`
(see the README). The question: a monthly plan plus paid credit on top, is that viable?

**It's viable, and the numbers are comfortable.** At cost, on Sonnet, a full test with app simulations is roughly
£0.60–£2, and a change is pennies. Estimates, to check against real usage in Stripe:

| Plan | Price | 20 full tests a month costs us |
|---|---|---|
| Per job | £79 per job | (2–5 tests per job) ~£2–£8 |
| Growth | £149/mo | ~£12–£40 |
| Scale | £349/mo | heavy users maybe £50–£100 |

The subscription alone covers normal AI use with a big margin. Credits matter mainly as a cap on heavy users (someone
rebuilding app simulations all day), so one company can't cost more than it pays.

**The problem is how it looks.** The pricing page sells "AI-written tests and simulations" as part of every paid plan.
A company paying £149/month that then has to buy credit before its first AI test will feel charged twice. That loses
customers or causes complaints.

**What the code does today** (as of commit a49b301): the credit system doesn't look at the plan. Once Stripe is
on, every company pays from credit, Growth and Scale included. The free plan also has AI switched on for now
(`AI_TESTS_FOR_ALL = true` in `src/App.tsx`).

**Recommendation: an AI allowance in every plan, top-ups only beyond it.**

| Plan | Included AI credit | Roughly |
|---|---|---|
| Free | £2 once (a trial) | 1–2 tests |
| Per job | £10 per job | 5–10 tests or lots of changes |
| Growth | £25 a month | 15–30 tests a month |
| Scale | £60 a month | 40+ tests a month |

- The allowance resets each month (or job) and doesn't roll over; bought credit is used after it and never expires.
- The pricing page says something like "Includes £25 of AI test writing each month · top up any time".
- The subscription still feels like it includes AI, most companies never pay extra, and heavy users pay for what they use.

**Limits:**
- Plans aren't paid online yet (the Corprax team switches them on), so the allowance would follow whatever plan is set on
  the company.
- The amounts above are suggestions; set them from real usage in the Stripe dashboard.
- The server would read the company's plan from its company record on each request, alongside the sign-in check it
  already does.

Not built yet.

## When Corprax asks a company to buy credit (November 2026)

Every check runs off one number: the credit on the company's Stripe customer.

**What happens now:**

1. **Before writing a new test.** Once question types, number of questions and difficulty are picked, the chat shows an
   estimate ("about £1.95 to £4.15"). If the balance is below the top of that range it adds "you have £1.20, so it may
   stop part way: top up first".
2. **In the header, all the time.** The test creator shows "Credit £8.40 · Top up", refreshed after every reply, amber
   under £1.
3. **On the server, before every AI request.** Under 10p left, the request is refused before anything is spent on
   Claude. The chat says "You've used up your AI credit. Top up to carry on…" with a Top up and carry on button; after
   paying, the same message is sent again automatically.

**The gaps:**

- **A build can run out part way.** A new test is many requests in a row (planning, each section, each app), each
  checked on its own. If credit runs out in the middle, later sections are refused and the test comes back short with a
  note that some questions were left out. The warning in step 1 tries to prevent this, but nothing enforces it.
- **App changes get no warning.** Changing an app costs about 30p to 80p, with no estimate before sending.
- **Nothing reaches them outside the test creator.** No email or alert on the company home page when credit runs low.

**How to close them:**

1. **Hold the estimate before a build starts.** The server checks the balance covers the top of the estimate before
   writing a test; if not, the chat asks them to top up before anything is spent, so there are no half-built tests. They're
   still charged the real cost afterwards, not the estimate.
2. **Low-balance warnings.** A banner on the company home page when credit falls below a set amount (e.g. £3, about one
   full test). An email at the same point needs an email service, which the server doesn't have yet.
3. **Monthly allowance.** With the allowance above, the same checks apply, saying "Your included £25 for November is
   used up" before offering a top-up.

Recommended first: 1 and the banner from 2. Not built yet.

## Free CRM, paid dashboards and AI (2026-11-23, agreed, not built)

The Projects & CRM side (boards, tasks, CRM) is free, including Claude and ChatGPT connected to it. Dashboards and
Corprax's own AI are in the paid plans. Replaces the £99 Project Manager add-on.

| | Free | Starter | Growth | Scale |
|---|---|---|---|---|
| Boards, CRM, connector (read, create, update, delete) | ✔ capped | ✔ | ✔ | ✔ |
| Basic "my week" view | ✔ | ✔ | ✔ | ✔ |
| Saved dashboards made by AI | – | 3 | 10 | Unlimited |
| Weekly summaries (email) | – | Numbers | Numbers + AI text | Numbers + AI text |
| Corprax's own AI tasks | £2 trial | Allowance | Allowance | Allowance |

- **Free caps** (to set): e.g. 3 boards, 500 CRM records, 5 members, a daily limit on connector calls (AI tools can
  make hundreds).
- **Why free is affordable:** in Claude or ChatGPT the person's own subscription pays for the AI; Corprax pays only for
  the server and database.
- **AI tasks = Corprax-side AI only** (Ask AI, written summaries, auto-filling records), charged to the plan's AI
  allowance like tests. What someone's own Claude does through the connector is free and not blocked.
- **Always free:** the bin and undo for deletions (30 days), and "Hire for this" from a board, which leads into paid hiring.
- **Dashboards:** the AI sends a description (charts, source board, grouping, filters), never code; Corprax stores it and
  draws it from live data, so no AI cost to keep it current. Weekly summaries run on a schedule in Corprax (Claude and
  ChatGPT can't push on a timer); numbers cost nothing, AI-written text comes out of the allowance.
- **The moat isn't the CRM** (monday, Asana, Notion, Linear already have Claude connectors). It's the link to
  Corprax's skills: real work next to test scores (which scores predict good work), hiring from a board, training from
  the work, and verified work history on candidates' profiles. Present it as "where your team's work and skills live".

**Before building:** (1) Firebase admin key and server permission checks (also anti-cheat step 1), (2) finish
workspaces (permissions, rules deploy, workspaces manager, `WORKSPACES_OPEN`), (3) sign-in for the connector (OAuth;
Firebase sign-in doesn't provide it), (4) privacy policy and data terms (CRM contacts go to OpenAI and Anthropic).
**Order:** read-only connector → write tools with the bin → saved dashboards → weekly summaries → hiring hooks,
in-chat widget, directory listings. See `docs/ai-agents.md` for the hiring connector.

## Principles

- Price on hiring value, not AI cost: at £49 a job the AI is about 0.01% of the price. Real costs are
  hosting, support and acquiring customers.
- Position below an agency fee and close to a job ad: "one test replaces CV screening".
- Don't charge per test created; it discourages the feature that sets Corprax apart. Charge per job or per
  month, and cap candidates if needed.
- Keep it free for candidates. The pool of tested candidates is what employers pay for.
