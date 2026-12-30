/**
 * hire.corprax.app (user, 2026-12-06, widened 2026-12-07): the candidate site. Its home page is the Hire landing page
 * (#/business/hire), and everything candidates use lives there: the job seekers' landing (#/jobseekers), tests, job
 * simulations (/assess/<link> too), jobs and applying, profile, ranked, courses. Companies sign in and work on the main
 * site (corprax.app): its company pages (/business/…, #/business, /admin) go there from the subdomain, and candidate
 * pages on the main site go to the subdomain. Sign-ins don't carry across subdomains, so each side signs in on its own.
 */
import { WORK_OPEN } from './features';

export const onHireHost = typeof window !== 'undefined' && /^hire\./i.test(window.location.hostname);

// The two landing pages have plain addresses, no /#/ (user, 2026-12-08): companies' at /hiring/, job seekers' at
// /jobseekers/. Older /#/business/hire, /#/jobseekers and /#/pricing links still work: they're rewritten on load
export const BUSINESS_LANDING = '/hiring/';
export const SEEKERS_LANDING = '/jobseekers/';
export const isBusinessLandingUrl = (u: { pathname: string; hash: string } = window.location) =>
  /^\/hiring\/?$/.test(u.pathname) || u.hash.startsWith('#/business') || u.hash === '#/pricing';
export const isSeekersLandingUrl = (u: { pathname: string; hash: string } = window.location) =>
  /^\/jobseekers\/?$/.test(u.pathname) || u.hash === '#/jobseekers';
function tidyOldAddress() {
  const { pathname, search, hash } = window.location;
  if (pathname !== '/') return;
  const to =
    hash === '#/business/hire' || (hash === '#/business' && !WORK_OPEN)
      ? `${BUSINESS_LANDING}${search}`
      : hash === '#/pricing'
        ? `${BUSINESS_LANDING}${search}#pricing`
        : hash === '#/jobseekers'
          ? `${SEEKERS_LANDING}${search}`
          : null;
  if (to) window.history.replaceState(window.history.state, '', to);
}

const port = () => (window.location.port ? `:${window.location.port}` : '');

// The main site's origin: hire.corprax.app → corprax.app
export const mainOrigin = () => `${window.location.protocol}//${window.location.hostname.replace(/^hire\./i, '')}${port()}`;

// The candidate site's origin, when there is one: corprax.app → hire.corprax.app. Local and preview addresses have none
// (everything stays on them)
export const hireOrigin = (): string | null => {
  if (onHireHost) return window.location.origin;
  const host = window.location.hostname.replace(/^www\./i, '');
  return /(^|\.)corprax\.app$/i.test(host) ? `${window.location.protocol}//hire.${host}${port()}` : null;
};

// Where candidate links point (a job's link, a job simulation's link): the candidate site, or here when there's none
export const candidateOrigin = () => hireOrigin() ?? window.location.origin;

// A company page: the company side's pages, the companies landing and the team's admin page. On the candidate site the
// Hire landing and its plans count too: candidates never see a company page (user, 2026-12-07)
const isCompanyAddress = (u: URL) =>
  // (and the affiliate programme, which lives on the main site so one sign-in holds the affiliate's account)
  /^\/(business|admin|affiliates)(\/|$)/.test(u.pathname) ||
  (u.hash.startsWith('#/business') && (onHireHost || !u.hash.startsWith('#/business/hire'))) ||
  (onHireHost && /^\/hiring(\/|$)/.test(u.pathname)) ||
  (onHireHost && u.hash === '#/pricing');

// A candidate page on the main site: anything that isn't a company page, the home page or the Hire landing (both stay
// for companies), or a sign-in/billing return
export const isCandidateAddress = (u: URL) =>
  !isCompanyAddress(u) && !(u.pathname === '/' && (u.hash === '' || u.hash.startsWith('#/business/hire') || u.hash === '#/pricing')) && !/^\/hiring(\/|$)/.test(u.pathname) && !u.search;

const toMain = (u: URL) => `${mainOrigin()}${u.pathname}${u.search}${u.hash}`;

// A shared test or job link opened on hire.corprax.app by someone signed in on corprax.app: sign-ins don't carry across
// subdomains, so it looked like they'd been signed out (user, 2026-12-12). The link first looks in on corprax.app: signed
// in there, it opens there; otherwise straight back here, marked as checked so it doesn't go round again
export const SIGNIN_CHECK = 'signin-check';
const CHECKED = 'checked';
// Looked once per tab: someone already on this site stays on it, so refreshing a test or job page doesn't open
// corprax.app's company side (user, 2026-12-30)
const HERE_KEY = 'corprax.onHire';
const alreadyHere = () => {
  try {
    return sessionStorage.getItem(HERE_KEY) === '1';
  } catch {
    return false;
  }
};
const isSharedLink = (u: URL) => /^\/(tests|jobs)\/[^/]+/.test(u.pathname);
const withParam = (u: URL, key: string, drop?: string) => {
  const next = new URL(u.href);
  if (drop) next.searchParams.delete(drop);
  next.searchParams.set(key, '1');
  return next;
};
const without = (u: URL, key: string) => {
  const next = new URL(u.href);
  next.searchParams.delete(key);
  return `${next.pathname}${next.search}${next.hash}`;
};

// Run on corprax.app before the app draws, when a shared link is looking in: true when it's going back to the candidate
// site (not signed in here)
export async function signInCheck(isSignedIn: () => Promise<boolean>): Promise<boolean> {
  const here = new URL(window.location.href);
  if (onHireHost || !here.searchParams.has(SIGNIN_CHECK)) return false;
  // Signed in here, or no candidate site to go back to (local and preview addresses): it opens here
  if (!hireOrigin() || (await isSignedIn().catch(() => false))) {
    window.history.replaceState(window.history.state, '', without(here, SIGNIN_CHECK));
    return false;
  }
  const back = withParam(here, CHECKED, SIGNIN_CHECK);
  window.location.replace(`${hireOrigin()}${back.pathname}${back.search}${back.hash}`);
  return true;
}
const toHire = (u: URL) => `${hireOrigin()}${u.pathname}${u.search}${u.hash}`;

// Run before the app draws. True when the page is leaving for the other site
export function setUpHireHost(): boolean {
  tidyOldAddress();
  const here = new URL(window.location.href);
  if (!onHireHost) {
    // A job simulation's link needs no account: straight to the candidate site
    if (hireOrigin() && /^\/assess\//.test(here.pathname)) {
      window.location.replace(toHire(here));
      return true;
    }
    return false;
  }
  // Work lives on corprax.app
  if (/^\/work(\/|$)/.test(here.pathname)) {
    window.location.replace(workAddress());
    return true;
  }
  if (isCompanyAddress(here)) {
    window.location.replace(toMain(here));
    return true;
  }
  if (isSharedLink(here)) {
    if (here.searchParams.has(CHECKED)) window.history.replaceState(window.history.state, '', without(here, CHECKED));
    else if (!alreadyHere()) {
      window.location.replace(toMain(withParam(here, SIGNIN_CHECK)));
      return true;
    }
  }
  try {
    sessionStorage.setItem(HERE_KEY, '1');
  } catch {
    // Private mode: it looks again next time
  }
  // The candidate site opens on the job seekers' landing, at its plain address
  // Moving to a company page goes to the main site
  for (const k of ['pushState', 'replaceState'] as const) {
    const orig = window.history[k].bind(window.history);
    window.history[k] = (state: unknown, title: string, url?: string | URL | null) => {
      if (url != null) {
        const u = new URL(String(url), window.location.href);
        if (isCompanyAddress(u)) {
          window.location.href = toMain(u);
          return;
        }
      }
      orig(state, title, url);
    };
  }
  return false;
}

// Signed out or a candidate on the main site, at a candidate page: to the candidate site. Signed in as a company on the
// candidate site: to the main site (the Corprax team count as candidates there). True when the page is leaving
export function sendToOwnSite(who: 'visitor' | 'candidate' | 'company'): boolean {
  if (onHireHost) {
    if (who !== 'company') return false;
    window.location.replace(`${mainOrigin()}${BUSINESS_LANDING}?auth=sign-in&role=recruiter`);
    return true;
  }
  // A candidate who signed in here stays here: sign-ins don't carry across, so moving them would sign them out (user,
  // 2026-12-08: sign in anywhere, from the pop-up)
  // Nor is anyone moved off this site for a page they opened here: only choosing the job seekers' side, or a candidate
  // link (made with candidateOrigin), goes to hire.corprax.app (user, 2026-12-08)
  return false;
}

// Company sign-in or sign-up asked for on the subdomain: on the main site, with the form open
export function authOnMain(mode: 'sign-in' | 'sign-up', role?: 'candidate' | 'recruiter') {
  window.location.href = `${mainOrigin()}${BUSINESS_LANDING}?auth=${mode}${role ? `&role=${role}` : ''}`;
}

// The form asked for from the other site, once (the address is tidied)
// A company's invite link (user, 2026-12-07): sign-up opens on "Join a company" with it picked; the owner still approves
const INVITE_KEY = 'corprax.joinCompany';
export const inviteLink = (companyId: string) => `${mainOrigin()}${BUSINESS_LANDING}?auth=sign-up&role=recruiter&join=${encodeURIComponent(companyId)}`;
export const invitedCompanyId = (): string | null => {
  try {
    return sessionStorage.getItem(INVITE_KEY);
  } catch {
    return null;
  }
};

export function authFromAddress(): { mode: 'sign-in' | 'sign-up'; role?: 'candidate' | 'recruiter' } | null {
  if (typeof window === 'undefined') return null;
  const q = new URLSearchParams(window.location.search);
  const mode = q.get('auth');
  if (mode !== 'sign-in' && mode !== 'sign-up') return null;
  const role = q.get('role');
  // A company's invite link: the sign-up opens on joining that company
  const join = q.get('join');
  if (join && /^[\w.-]{1,120}$/.test(join)) {
    try {
      sessionStorage.setItem(INVITE_KEY, join);
    } catch {
      /* private mode: the picker still works by name */
    }
  }
  q.delete('auth');
  q.delete('role');
  q.delete('join');
  const rest = q.toString();
  window.history.replaceState(window.history.state, '', `${window.location.pathname}${rest ? `?${rest}` : ''}${window.location.hash}`);
  return { mode, ...((role === 'candidate' || role === 'recruiter') && { role }) };
}

// A team member's Work lives on corprax.app (user, 2026-12-17): from the candidate site it opens there. Sign-ins don't
// carry across, so the address asks corprax.app for a sign-in if they aren't signed in there yet
export const WORK_SIGNIN = 'signin';
export const workAddress = () => (onHireHost ? `${mainOrigin()}/work/?${WORK_SIGNIN}=work` : '/work/');
export function openWorkOnMain(): boolean {
  if (!onHireHost) return false;
  window.location.href = workAddress();
  return true;
}
// A company's side for a job seeker on its team (src/lib/companySide.ts) is on corprax.app too: ?side=<membership id>
export const sideAddress = (memberId: string) => `${mainOrigin()}/?side=${encodeURIComponent(memberId)}&${WORK_SIGNIN}=work`;
// On corprax.app: true once when the address asked for a sign-in to open Work (the address is tidied)
export function takeWorkSignIn(): boolean {
  if (typeof window === 'undefined' || onHireHost) return false;
  const q = new URLSearchParams(window.location.search);
  if (q.get(WORK_SIGNIN) !== 'work') return false;
  q.delete(WORK_SIGNIN);
  const rest = q.toString();
  window.history.replaceState(window.history.state, '', `${window.location.pathname}${rest ? `?${rest}` : ''}${window.location.hash}`);
  return true;
}
