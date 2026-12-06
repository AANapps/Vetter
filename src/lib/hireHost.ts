/**
 * hire.corprax.app (user, 2026-12-06, option A): a front door for Corprax Hire. Its home page is the Hire landing page
 * (#/business/hire); everything else, and signing in or up, happens on the main site, so everyone signs in once, in
 * one place (sign-ins don't carry across subdomains). Any other address on the subdomain goes to the same address on
 * the main site; sign-in and sign-up go there with the form open (?auth=sign-up).
 */
export const onHireHost = typeof window !== 'undefined' && /^hire\./i.test(window.location.hostname);

// The main site's origin: hire.corprax.app → corprax.app
export const mainOrigin = () => `${window.location.protocol}//${window.location.hostname.replace(/^hire\./i, '')}${window.location.port ? `:${window.location.port}` : ''}`;

const isHireLanding = (u: URL) => u.pathname === '/' && !u.search && (u.hash === '' || u.hash.startsWith('#/business/hire'));

const toMain = (u: URL) => `${mainOrigin()}${u.pathname}${u.search}${u.hash}`;

// Run before the app draws. True when the page is leaving for the main site
export function setUpHireHost(): boolean {
  if (!onHireHost) return false;
  const here = new URL(window.location.href);
  if (!isHireLanding(here)) {
    window.location.replace(toMain(here));
    return true;
  }
  if (!here.hash) window.history.replaceState(null, '', '/#/business/hire');
  // Moving anywhere else in the app goes to the main site
  for (const k of ['pushState', 'replaceState'] as const) {
    const orig = window.history[k].bind(window.history);
    window.history[k] = (state: unknown, title: string, url?: string | URL | null) => {
      if (url != null) {
        const u = new URL(String(url), window.location.href);
        if (!isHireLanding(u)) {
          window.location.href = toMain(u);
          return;
        }
      }
      orig(state, title, url);
    };
  }
  return false;
}

// Sign-in or sign-up asked for on the subdomain: on the main site, with the form open
export function authOnMain(mode: 'sign-in' | 'sign-up', role?: 'candidate' | 'recruiter') {
  window.location.href = `${mainOrigin()}/?auth=${mode}${role ? `&role=${role}` : ''}#/business/hire`;
}

// On the main site: the form asked for from the subdomain, once (the address is tidied)
export function authFromAddress(): { mode: 'sign-in' | 'sign-up'; role?: 'candidate' | 'recruiter' } | null {
  if (typeof window === 'undefined' || onHireHost) return null;
  const q = new URLSearchParams(window.location.search);
  const mode = q.get('auth');
  if (mode !== 'sign-in' && mode !== 'sign-up') return null;
  const role = q.get('role');
  q.delete('auth');
  q.delete('role');
  const rest = q.toString();
  window.history.replaceState(window.history.state, '', `${window.location.pathname}${rest ? `?${rest}` : ''}${window.location.hash}`);
  return { mode, ...((role === 'candidate' || role === 'recruiter') && { role }) };
}
