# Affiliate programme (2026-12-07)

Modelled on ClickFunnels' programme. People sign up at **corprax.app/affiliates** (name, email, password or Google; nothing else asked) and get a **business account**: their company is named after them and set up like any company sign-up once they verify (work email: active straight away; personal email: Corprax team review, as for every company). They use the normal company flows and open the portal from **Affiliate dashboard** in the account menu. Existing Corprax accounts sign in on the page and join with one click.

Affiliates pay a **membership of $50/month, charged in USD, with a 14-day free trial on the first membership**. **The membership includes Corprax on the Starter plan** for the company the affiliate owns (server/billing.ts counts a live membership as Starter), so the fee buys software they use (also keeps it clear of 'pay to join' schemes). Affiliates get their own company `aff-<uid>`, active straight away without the company check (rules allow it once they've joined the programme). Risk: someone who joins but never starts the trial still has an active free-plan company (MEMBERSHIP_CENTS in server/affiliates.ts) through Stripe Checkout; the portal opens after the first payment. Commission on payments made while the membership has lapsed is held, and lost if it isn't renewed within 30 days of lapsing; payouts only go to active members.

| | |
|---|---|
| Direct commission | 30% of every payment a referred company makes (plan subscriptions, job passes), for as long as it pays |
| Second tier | 5% of payments by companies referred by affiliates who joined through your link. No deeper tiers |
| Link | `corprax.app/?ref=CODE` (companies), `corprax.app/affiliates?ref=CODE` (new affiliates) |
| Cookie | 45 days, latest link wins; once a company is set up its affiliate never changes |
| Hold | Commission clears 30 days after each payment; refunds come off |
| Payout | Monthly, manual bank transfer by the Corprax team once £50 has cleared; recorded in /admin#affiliates |
| Excluded | AI credit top-ups, self-referral (blocked by the rules), Corprax's own plan grants |

## How it works
- `src/lib/affiliates.ts`: `captureRef()` keeps `?ref=` for 45 days; new companies get `referredBy` (checked: real code, not yourself); joining creates `affiliates/{uid}` + `affiliateCodes/{code}`, with `parent` from the ref.
- `server/billing.ts` copies the company's `referredBy` to its Stripe billing customer (`metadata.affiliate`).
- `server/affiliates.ts` (`/api/affiliate`) works out earnings from Stripe charges every time (no webhook, no stored commissions). Payouts made are `affiliatePayouts` docs (admin-only writes).
- Bank details: `affiliatePrivate/{uid}`, only the affiliate and admins read it.

## Still to do
- Firestore rules deploy (affiliates, affiliateCodes, affiliatePrivate, affiliatePayouts, companies.referredBy).
- Lawyer check of the affiliate terms on the page; affiliates outside the UK; collecting tax info if needed.
- No click counts or marketing assets yet.
