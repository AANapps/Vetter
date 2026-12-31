import React, { useEffect, useState } from 'react';
import { ArrowRight, Check, Clock, Copy, FileText, Handshake, Landmark, LayoutDashboard, LogOut, PoundSterling, Receipt, RefreshCw, Repeat, Users, Wallet } from 'lucide-react';
import { DoneMark, DoneMarkPlain } from './icons';
import { PasswordChecks } from './PasswordChecks';
import { firebaseEnabled } from '../lib/firebase';
import { useAccount } from '../lib/useAccount';
import { Account, CHECK_JUNK, accountError, continueWithGoogle, createAffiliateAccount, finishCompanySetup, refreshVerification, resendVerification, resetPassword, signIn, signOut, signUpAffiliate } from '../lib/accounts';
import {
  Affiliate,
  AffiliateStats,
  COOKIE_DAYS,
  DIRECT_RATE,
  HOLD_DAYS,
  MIN_PAYOUT_PENCE,
  SECOND_TIER_RATE,
  companyLink,
  currentRef,
  fetchStats,
  joinAffiliates,
  loadPayoutDetails,
  EMPTY_PAYOUT,
  PayoutDetails,
  payoutProblems,
  cleanPayout,
  LAPSE_DAYS,
  manageMembership,
  MEMBERSHIP_PRICE,
  TRIAL_DAYS,
  Membership,
  startMembership,
  myPayouts,
  mySubAffiliates,
  Payout,
  SubAffiliate,
  recruitLink,
  savePayoutDetails,
  watchAffiliate,
} from '../lib/affiliates';
import { GoogleMark } from './AuthDialog';
import { BrandWordmark } from './Brand';
import { Pulse } from './Pulse';

const pct = (r: number) => `${Math.round(r * 100)}%`;
const gbp = (pence: number) => `£${(pence / 100).toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const day = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

// The affiliate programme (user, 2026-12-07; rates in server/affiliates.ts): what it pays, joining, and an affiliate's
// links, earnings and payout details. Its own page at /affiliates on corprax.app, for anyone with a Corprax account
export const AffiliatePage: React.FC = () => {
  const { loading, user, account } = useAccount();
  const [affiliate, setAffiliate] = useState<Affiliate | null | undefined>(undefined);

  useEffect(() => {
    document.title = 'Affiliate programme · Corprax';
  }, []);
  useEffect(() => {
    if (!user) return setAffiliate(null);
    setAffiliate(undefined);
    return watchAffiliate(user.uid, setAffiliate);
  }, [user?.uid]);

  return (
    <div className="min-h-screen bg-white text-slate-900 font-sans">
      <header className="border-b border-slate-200/80">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
          <a href="/" className="flex items-center gap-3">
            <BrandWordmark size="sm" />
            <span className="h-4 w-px bg-slate-300" />
            <span className="text-sm font-medium text-slate-600">Affiliates</span>
          </a>
          {user && (
            <span className="flex items-center gap-4 min-w-0">
              {affiliate && (
                <a href="/hiring/" className="h-8 px-3 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium inline-flex items-center gap-1.5">
                  Open Corprax <ArrowRight className="w-3.5 h-3.5" />
                </a>
              )}
              <span className="text-xs text-slate-500 truncate hidden sm:inline">{user.email}</span>
              <button onClick={() => signOut()} className="text-xs font-medium text-slate-600 hover:text-slate-900 flex items-center gap-1.5">
                <LogOut className="w-3.5 h-3.5" />
                Sign out
              </button>
            </span>
          )}
        </div>
      </header>
      <main className={`max-w-6xl mx-auto px-4 sm:px-6 ${user && affiliate ? 'py-8' : 'py-14 sm:py-20'}`}>
        {!firebaseEnabled ? (
          <p className="text-sm text-slate-600 text-center">Accounts aren't set up on this site (demo mode).</p>
        ) : loading || (user && affiliate === undefined) ? (
          <div className="flex justify-center py-16">
            <Pulse label="Loading" />
          </div>
        ) : user && affiliate ? (
          <Dashboard uid={user.uid} affiliate={affiliate} />
        ) : (
          <div className="space-y-16">
            <div className="grid lg:grid-cols-12 gap-12 lg:gap-16 items-start">
              <div className="lg:col-span-7">
                <Pitch />
              </div>
              <div className="lg:col-span-5 lg:sticky lg:top-8">
                <div className="border border-slate-200 rounded-xl p-6 sm:p-7 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04),0_8px_24px_-12px_rgba(15,23,42,0.12)]">
                  {!user ? (
                    <AccountForm />
                  ) : !user.emailVerified ? (
                    <Verify />
                  ) : signedUpHere() && account ? (
                    <AutoJoin name={account.name || user.displayName || ''} />
                  ) : (
                    <Join name={account?.name || user.displayName || ''} />
                  )}
                </div>
              </div>
            </div>
            <Terms collapsible />
          </div>
        )}
      </main>
    </div>
  );
};

const Pitch: React.FC = () => (
  <section className="space-y-12">
    <div className="space-y-5">
      <h1 className="text-4xl sm:text-5xl font-semibold tracking-tight leading-[1.05] text-slate-900">
        Earn {pct(DIRECT_RATE)} recurring on every company you refer.
      </h1>
      <p className="text-lg text-slate-600 leading-relaxed max-w-xl">
        Introduce companies to Corprax. For as long as they're customers, you earn {pct(DIRECT_RATE)} of everything they pay, and{' '}
        {pct(SECOND_TIER_RATE)} on the companies your own referred affiliates bring in.
      </p>
    </div>

    <dl className="grid grid-cols-2 sm:grid-cols-4 border-y border-slate-200 divide-x divide-slate-200">
      {[
        [pct(DIRECT_RATE), 'Recurring commission'],
        [pct(SECOND_TIER_RATE), 'Second tier'],
        [`${COOKIE_DAYS} days`, 'Referral window'],
        ['Monthly', 'Payouts'],
      ].map(([v, k], i) => (
        <div key={k} className={`py-5 ${i ? 'pl-5' : ''} ${i === 2 ? 'max-sm:pl-0 max-sm:border-l-0' : ''}`}>
          <dt className="sr-only">{k}</dt>
          <dd className="text-2xl font-semibold tracking-tight text-slate-900">{v}</dd>
          <dd className="text-xs text-slate-500 mt-1">{k}</dd>
        </div>
      ))}
    </dl>

    <ol className="space-y-6">
      {[
        ['Join', `Membership is free for ${TRIAL_DAYS} days, then ${MEMBERSHIP_PRICE} a month, and includes Corprax on the Starter plan: post jobs, send job simulations and hire with it yourself.`],
        ['Share your link', `Any company that signs up within ${COOKIE_DAYS} days of clicking it is credited to you for good.`],
        ['Get paid', `Commission clears ${HOLD_DAYS} days after each payment and is paid by bank transfer every month once it passes ${gbp(MIN_PAYOUT_PENCE)}.`],
      ].map(([t, d], i) => (
        <li key={t} className="grid grid-cols-[2rem_1fr] gap-x-3">
          <span className="text-sm font-medium text-slate-400 tabular-nums pt-px">0{i + 1}</span>
          <div>
            <p className="font-medium text-slate-900">{t}</p>
            <p className="text-sm text-slate-600 leading-relaxed mt-0.5">{d}</p>
          </div>
        </li>
      ))}
    </ol>
  </section>
);

// Signing up as an affiliate (an affiliate-only account: no job-seeking or company side), or signing in
const AccountForm: React.FC = () => {
  const [mode, setMode] = useState<'sign-up' | 'sign-in' | 'reset'>('sign-up');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const input = 'mt-1.5 w-full h-10 px-3 border border-slate-300 rounded-lg text-sm placeholder:text-slate-400 focus:outline-none focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10';
  const label = 'block text-[13px] font-medium text-slate-700';
  const run = async (f: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await f();
    } catch (err) {
      setError(accountError(err));
    } finally {
      setBusy(false);
    }
  };
  const google = () =>
    run(async () => {
      if (mode === 'sign-up' && !agreed) throw new Error('Tick that you agree to the affiliate terms first.');
      const { user, hasAccount } = await continueWithGoogle();
      if (!hasAccount) {
        markSignedUpHere();
        await createAffiliateAccount(user, user.displayName || user.email!.split('@')[0]);
      }
    });
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (mode === 'reset') return run(async () => (await resetPassword(email), setNote(`If there's an account for ${email}, a reset link is on its way. ${CHECK_JUNK}`)));
        if (mode === 'sign-in') return run(() => signIn(email, password));
        if (!agreed) return setError('Tick that you agree to the affiliate terms first.');
        markSignedUpHere();
        return run(() => signUpAffiliate({ name, email, password }));
      }}
    >
      <div className="space-y-1 pb-1">
        <h2 className="text-lg font-semibold tracking-tight">{mode === 'sign-up' ? 'Become an affiliate' : mode === 'sign-in' ? 'Sign in' : 'Reset your password'}</h2>
        <p className="text-[13px] text-slate-500">
          {mode === 'sign-up' ? `Free for ${TRIAL_DAYS} days, then ${MEMBERSHIP_PRICE} a month. Cancel any time.` : mode === 'sign-in' ? 'Affiliates and existing Corprax accounts.' : 'We’ll email you a link.'}
        </p>
      </div>
      {mode === 'sign-up' && (
        <label className={label}>
          Full name or business name
          <input required value={name} onChange={(e) => setName(e.target.value)} maxLength={100} autoComplete="name" className={input} />
        </label>
      )}
      <label className={label}>
        Email
        <input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" className={input} />
      </label>
      {mode !== 'reset' && (
        <label className={label}>
        Password
        <input
          required
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete={mode === 'sign-up' ? 'new-password' : 'current-password'}
          className={input}
        />
        {mode === 'sign-up' && <PasswordChecks password={password} className="mt-2 font-normal" />}
        </label>
      )}
      {mode === 'sign-up' && (
        <label className="flex items-start gap-2.5 text-[13px] text-slate-600 pt-1">
          <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} className="mt-0.5 accent-indigo-600" />
          <span>I agree to the programme terms.</span>
        </label>
      )}
      {error && <p className="text-xs text-rose-700">{error}</p>}
      {note && <p className="text-xs text-emerald-700">{note}</p>}
      <button disabled={busy} className="w-full h-10 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-sm font-semibold">
        {busy ? 'One moment…' : mode === 'sign-up' ? 'Create affiliate account' : mode === 'sign-in' ? 'Sign in' : 'Send reset link'}
      </button>
      {mode !== 'reset' && (
        <div className="flex items-center gap-3 text-[11px] text-slate-400 uppercase tracking-wider">
          <span className="h-px flex-1 bg-slate-200" />or<span className="h-px flex-1 bg-slate-200" />
        </div>
      )}
      {mode !== 'reset' && (
        <button type="button" onClick={google} disabled={busy} className="w-full h-10 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-sm font-medium flex items-center justify-center gap-2">
          <GoogleMark /> Continue with Google
        </button>
      )}
      <p className="text-xs text-slate-500 text-center">
        {mode === 'sign-up' ? (
          <>
            Already an affiliate, or have a Corprax account?{' '}
            <button type="button" onClick={() => setMode('sign-in')} className="font-semibold text-slate-900 underline underline-offset-2 hover:text-slate-700">
              Sign in
            </button>
          </>
        ) : (
          <>
            {mode === 'sign-in' && (
              <>
                <button type="button" onClick={() => setMode('reset')} className="font-semibold text-slate-900 underline underline-offset-2 hover:text-slate-700">
                  Forgot password?
                </button>
                {' · '}
              </>
            )}
            <button type="button" onClick={() => setMode('sign-up')} className="font-semibold text-slate-900 underline underline-offset-2 hover:text-slate-700">
              New here? Become an affiliate
            </button>
          </>
        )}
      </p>
    </form>
  );
};

// Signed up on this page (terms agreed then): once verified, their business account is set up and they join the
// programme without another step. Kept in this browser, where they come back to after verifying
const SIGNUP_KEY = 'corprax.affiliateSignup';
const markSignedUpHere = () => {
  try {
    localStorage.setItem(SIGNUP_KEY, '1');
  } catch {
    /* they'll see the Join step instead */
  }
};
const signedUpHere = () => {
  try {
    return localStorage.getItem(SIGNUP_KEY) === '1';
  } catch {
    return false;
  }
};
const AutoJoin: React.FC<{ name: string }> = ({ name }) => {
  const { user, account } = useAccount();
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!user || !account) return;
    // Each step says what failed, so a refusal can be told apart from a connection problem
    const step = async (what: string, f: () => Promise<unknown>) => {
      try {
        await f();
      } catch (err) {
        const code = (err as { code?: string })?.code ?? '';
        console.error(`Affiliate setup: ${what} failed`, err);
        throw new Error(
          code === 'permission-denied'
            ? `Couldn’t ${what}: the database refused it (account: ${account.role}/${account.status}, email verified: ${user.emailVerified ? 'yes' : 'no'}). Send this to the Corprax team.`
            : `Couldn’t ${what} (${code || (err instanceof Error ? err.message : 'connection')}). Refresh the page to try again.`
        );
      }
    };
    (async () => {
      // The business account's company, made as any company sign-up's is (src/lib/accounts.ts)
      // Joined first: their company is allowed straight away once they're an affiliate (firestore.rules)
      await step('join the affiliate programme', () => user.getIdToken(true).then(() => joinAffiliates(user, name)));
      if (account.role === 'recruiter' && account.status === 'setup') await step('set up your company', () => finishCompanySetup(account as Account));
      localStorage.removeItem(SIGNUP_KEY);
    })().catch((err) => setError(err.message));
  }, [user?.uid]);
  return error ? <p className="text-sm text-rose-700 text-center">{error}</p> : <Pulse label="Setting up your account" />;
};

const Verify: React.FC = () => {
  const { user } = useAccount();
  const [note, setNote] = useState<string | null>(null);
  return (
    <div className="text-center space-y-3">
      <h2 className="text-lg font-semibold">Verify your email first</h2>
      <p className="text-sm text-slate-600">We sent a link to {user?.email}. Click it, then come back here. {CHECK_JUNK}</p>
      <div className="flex justify-center gap-2">
        <button
          onClick={async () => setNote(user && (await refreshVerification(user)) ? null : `Not verified yet. Click the link in the email first. ${CHECK_JUNK}`)}
          className="h-9 px-4 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold"
        >
          I've verified it
        </button>
        <button onClick={() => resendVerification().then(() => setNote(`Sent again. ${CHECK_JUNK}`), () => setNote('Couldn’t send it. Try again in a minute.'))} className="h-9 px-4 rounded-lg border border-slate-300 text-sm font-semibold">
          Send it again
        </button>
      </div>
      {note && <p className="text-xs text-slate-600">{note}</p>}
    </div>
  );
};

const Join: React.FC<{ name: string }> = ({ name: initial }) => {
  const { user } = useAccount();
  const [name, setName] = useState(initial);
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const invitedBy = currentRef();
  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!user || !agreed || !name.trim()) return;
        setBusy(true);
        setError(null);
        try {
          await joinAffiliates(user, name);
        } catch (err) {
          setError(err instanceof Error && !/permission/i.test(err.message) ? err.message : 'Couldn’t join just now. Refresh the page and try again.');
          setBusy(false);
        }
      }}
    >
      <h2 className="text-lg font-semibold">Add the affiliate programme to your account</h2>
      <p className="text-xs text-slate-500">You keep your Corprax account as it is. Membership: {TRIAL_DAYS}-day free trial, then {MEMBERSHIP_PRICE} a month.</p>
      <label className="block space-y-1">
        <span className="text-xs font-semibold text-slate-700">Your name (or business name)</span>
        <input required value={name} onChange={(e) => setName(e.target.value)} maxLength={100} className="w-full px-3 py-2.5 border border-slate-300 rounded-lg text-sm" />
      </label>
      {invitedBy && <p className="text-xs text-slate-500">You came through affiliate link {invitedBy}: you'll join as part of their team.</p>}
      <label className="flex items-start gap-2 text-xs text-slate-700">
        <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} className="mt-0.5 accent-indigo-600" />
        <span>I agree to the affiliate terms below.</span>
      </label>
      {error && <p className="text-xs text-rose-700">{error}</p>}
      <button disabled={busy || !agreed} className="w-full h-10 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-sm font-semibold">
        {busy ? 'One moment…' : 'Get my affiliate link'}
      </button>
    </form>
  );
};

const CopyLink: React.FC<{ label: string; hint: string; link: string }> = ({ label, hint, link }) => {
  const [copied, setCopied] = useState(false);
  return (
    <div className="space-y-1.5">
      <p className="text-sm font-semibold">{label}</p>
      <div className="flex gap-2">
        <input readOnly value={link} onFocus={(e) => e.target.select()} className="min-w-0 flex-1 px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg" />
        <button
          onClick={() =>
            navigator.clipboard.writeText(link).then(() => {
              setCopied(true);
              setTimeout(() => setCopied(false), 2000);
            })
          }
          className="shrink-0 inline-flex items-center gap-1.5 h-10 px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold"
        >
          {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      <p className="text-[11px] text-slate-500">{hint}</p>
    </div>
  );
};

// The affiliate portal: where an affiliate tracks what they've earned, what's clearing, what's been paid, and their team.
// Sections in the address (/affiliates#commissions) so a refresh or a bookmark lands on the same one
const SECTIONS = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'commissions', label: 'Commissions', icon: Receipt },
  { id: 'payouts', label: 'Payouts', icon: Wallet },
  { id: 'membership', label: 'Membership', icon: DoneMarkPlain },
  { id: 'team', label: 'Your affiliates', icon: Users },
  { id: 'details', label: 'Payment details', icon: Landmark },
  { id: 'terms', label: 'Terms', icon: FileText },
] as const;
type Section = (typeof SECTIONS)[number]['id'];
const sectionFromHash = (): Section => (SECTIONS.find((x) => `#${x.id}` === window.location.hash)?.id ?? 'overview');

const Dashboard: React.FC<{ uid: string; affiliate: Affiliate }> = ({ uid, affiliate }) => {
  const [section, setSectionState] = useState<Section>(sectionFromHash);
  const setSection = (x: Section) => {
    setSectionState(x);
    history.replaceState(null, '', `#${x}`);
  };
  const [stats, setStats] = useState<AffiliateStats | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'off' | string>('loading');
  const [payouts, setPayouts] = useState<Payout[] | null>(null);
  const [team, setTeam] = useState<SubAffiliate[] | null>(null);
  // Their bank details: undefined while loading, null if not added yet
  const [details, setDetails] = useState<PayoutDetails | null | undefined>(undefined);

  const load = (fresh = false) => {
    setState('loading');
    fetchStats(fresh)
      .then((r) => {
        if (!r.billing) return setState('off');
        setStats(r.stats ?? null);
        setState('ready');
      })
      .catch((err) => setState(err instanceof Error ? err.message : 'Couldn’t load your earnings.'));
    myPayouts(uid).then(setPayouts, () => setPayouts([]));
    mySubAffiliates(affiliate.code).then(setTeam, () => setTeam([]));
  };
  useEffect(() => {
    // Back from Stripe's checkout: read the membership fresh, and take the marker out of the address
    const back = new URLSearchParams(window.location.search).get('membership') === 'started';
    if (back) history.replaceState(null, '', `${window.location.pathname}${window.location.hash}`);
    load(back);
    loadPayoutDetails(uid).then(setDetails, () => setDetails(null));
  }, [uid]);

  // Every figure shows, at zero until (or unless) the earnings load; a short note says why they're not in yet
  const shown: AffiliateStats = stats ?? {
    code: affiliate.code,
    signups: 0,
    payingCompanies: 0,
    subAffiliates: team?.length ?? 0,
    pending: 0,
    cleared: 0,
    paid: (payouts ?? []).reduce((t, p) => t + p.pence, 0),
    owed: 0,
    held: 0,
    lost: 0,
    canPayOut: false,
    membership: { active: false, everSubscribed: false },
    lines: [],
  };
  const notice =
    state === 'loading' ? (
      <p className="text-xs text-slate-500">Loading your latest figures…</p>
    ) : state === 'off' ? (
      <p className="text-xs text-slate-500">Payments aren't switched on yet, so nothing has been earned. Your links already work.</p>
    ) : state !== 'ready' ? (
      <p className="text-xs text-rose-700">{state}</p>
    ) : null;

  // Not a member yet: membership first (the portal and links open once it's paid)
  if (stats && !stats.membership.everSubscribed) return <StartMembership name={affiliate.name} />;
  const lapsed = stats && !stats.membership.active && stats.membership.everSubscribed ? stats.membership : null;

  return (
    <div className="flex flex-col md:flex-row gap-6">
      <nav aria-label="Affiliate portal" className="flex md:flex-col gap-1 overflow-x-auto md:w-52 md:shrink-0 md:sticky md:top-6 md:self-start -mx-4 px-4 md:mx-0 md:px-0">
        {SECTIONS.map((x) => (
          <button
            key={x.id}
            onClick={() => setSection(x.id)}
            aria-current={section === x.id ? 'page' : undefined}
            className={`shrink-0 px-3 py-2 rounded-lg text-sm font-semibold flex items-center gap-2 text-left ${section === x.id ? 'bg-slate-100 text-slate-900' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'}`}
          >
            <x.icon className="w-4 h-4" />
            {x.label}
          </button>
        ))}
      </nav>

      <div className="flex-1 min-w-0 space-y-6">
        <div className="flex items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">{SECTIONS.find((x) => x.id === section)!.label}</h1>
            {section === 'overview' && (
              <p className="text-sm text-slate-600">
                Hi {affiliate.name.split(' ')[0]}. You earn {pct(DIRECT_RATE)} of what your companies pay and {pct(SECOND_TIER_RATE)} of what your affiliates' companies pay.
              </p>
            )}
          </div>
          {['overview', 'commissions', 'payouts', 'team'].includes(section) && (
            <button onClick={() => load(true)} className="shrink-0 inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900">
              <RefreshCw className="w-3.5 h-3.5" /> Refresh
            </button>
          )}
        </div>

        {lapsed && <LapsedBanner membership={lapsed} held={stats!.held} />}
        {section === 'overview' && (
          <>
            {notice}
            {(
                <>
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-px bg-slate-200 border border-slate-200 rounded-xl overflow-hidden">
                    <Tile label="Owed to you" value={gbp(shown.owed)} note={shown.canPayOut ? 'In the next monthly payout' : `Paid once it reaches ${gbp(MIN_PAYOUT_PENCE)}`} strong />
                    <Tile label="Clearing" value={gbp(shown.pending)} note={`Payments from the last ${HOLD_DAYS} days`} />
                    <Tile label="Paid so far" value={gbp(shown.paid)} />
                    <Tile label="Earned in total" value={gbp(shown.cleared + shown.pending)} />
                    <Tile label="Companies signed up" value={String(shown.signups)} />
                    <Tile label="Paying companies" value={String(shown.payingCompanies)} />
                    <Tile label="Your affiliates" value={String(shown.subAffiliates)} />
                    <Tile label="Commission rate" value={`${pct(DIRECT_RATE)} + ${pct(SECOND_TIER_RATE)}`} />
                  </div>
                  <MonthlyChart stats={shown} />
                </>
              )}
            <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-5">
              <CopyLink label="Your link for companies" hint={`A company that signs up within ${COOKIE_DAYS} days of clicking it is yours for good.`} link={companyLink(affiliate.code)} />
              <CopyLink label="Your link for new affiliates" hint={`Affiliates who join through it are on your team: you earn ${pct(SECOND_TIER_RATE)} of their companies' payments.`} link={recruitLink(affiliate.code)} />
            </section>
            {details === null && (
              <p className="text-sm bg-amber-50 border border-amber-200 text-amber-900 rounded-xl p-3">
                Add your bank details under{' '}
                <button onClick={() => setSection('details')} className="font-semibold underline">
                  Payment details
                </button>{' '}
                so we can pay you.
              </p>
            )}
          </>
        )}

        {section === 'commissions' && (
          <>
            {notice}
            <Commissions stats={shown} />
          </>
        )}

        {section === 'payouts' && (
          <>
            {notice}
            {(
              <p className="text-sm text-slate-600">
                {shown.canPayOut
                  ? `${gbp(shown.owed)} is owed to you and goes out in the next monthly payout.`
                  : `${gbp(shown.owed)} cleared so far. Payouts go out monthly once ${gbp(MIN_PAYOUT_PENCE)} has cleared.`}
              </p>
            )}
            {payouts === null ? (
              <Pulse label="Loading payouts" />
            ) : (
              <Table head={['Date', 'Amount', 'Reference']} rows={payouts.map((p) => [p.at ? day(p.at) : '—', gbp(p.pence), p.note || '—'])} empty="No payouts yet." />
            )}
          </>
        )}

        {section === 'team' && (
          <>
            <section className="bg-white border border-slate-200 rounded-xl p-5">
              <CopyLink label="Your link for new affiliates" hint={`You earn ${pct(SECOND_TIER_RATE)} of what their companies pay.`} link={recruitLink(affiliate.code)} />
            </section>
            {team === null ? (
              <Pulse label="Loading your affiliates" />
            ) : (
              <Table
                empty="Nobody has joined through your link yet."
                head={['Affiliate', 'Joined', 'You’ve earned from them']}
                rows={team.map((t) => [
                  t.name,
                  t.joined ? day(t.joined) : '—',
                  gbp(shown.lines.filter((l) => l.tier === 2 && l.via === t.name).reduce((sum, l) => sum + l.pence, 0)),
                ])}
              />
            )}
          </>
        )}

        {section === 'membership' && (
          <>
            {notice}
            <MembershipCard membership={shown.membership} known={!!stats} />
          </>
        )}

        {section === 'details' && (details === undefined ? <Pulse label="Loading" /> : <PayoutForm uid={uid} saved={details} onSaved={setDetails} />)}

        {section === 'terms' && <Terms />}
      </div>
    </div>
  );
};

const openStripe = async (f: () => Promise<string>, setError: (e: string | null) => void, setBusy: (b: boolean) => void) => {
  setBusy(true);
  setError(null);
  try {
    window.location.href = await f();
  } catch (err) {
    setError(err instanceof Error ? err.message : 'Couldn’t open the payment page.');
    setBusy(false);
  }
};

const StartMembership: React.FC<{ name: string }> = ({ name }) => {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="max-w-lg mx-auto bg-white border border-slate-200 rounded-xl p-6 space-y-4 text-center">
      <DoneMark className="w-8 h-8 text-slate-900 mx-auto" />
      <h1 className="text-xl font-semibold">Start your {TRIAL_DAYS}-day free trial</h1>
      <p className="text-sm text-slate-600">
        {name.split(' ')[0]}, your affiliate account is ready. Try membership free for {TRIAL_DAYS} days, then it's <strong>{MEMBERSHIP_PRICE} a month</strong>. It includes Corprax on the Starter plan, opens your portal and links,
        and you earn {pct(DIRECT_RATE)} recurring on your companies and {pct(SECOND_TIER_RATE)} on your affiliates' companies while it's active.
      </p>
      <button
        disabled={busy}
        onClick={() => openStripe(startMembership, setError, setBusy)}
        className="h-10 px-6 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-sm font-semibold"
      >
        {busy ? 'Opening…' : `Start free trial`}
      </button>
      {error && <p className="text-xs text-rose-700">{error}</p>}
      <p className="text-[11px] text-slate-500">Card details through Stripe; nothing is charged for {TRIAL_DAYS} days. Cancel any time from your portal.</p>
    </div>
  );
};

const LapsedBanner: React.FC<{ membership: Membership; held: number }> = ({ membership, held }) => {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const lost = membership.forfeitsAt && new Date(membership.forfeitsAt) < new Date();
  return (
    <div className="bg-amber-50 border border-amber-200 text-amber-900 rounded-xl p-4 flex flex-wrap items-center gap-3">
      <p className="text-sm flex-1 min-w-[16rem]">
        Your membership ended on {day(membership.lapsedAt!)}. Commission isn't paid while it's lapsed
        {lost
          ? `, and commission from more than ${LAPSE_DAYS} days into the lapse is lost.`
          : `: renew by ${day(membership.forfeitsAt!)} to keep ${held ? gbp(held) + ' held' : 'what you earn meanwhile'}.`}
      </p>
      <button disabled={busy} onClick={() => openStripe(startMembership, setError, setBusy)} className="h-9 px-4 rounded-lg bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white text-sm font-semibold">
        {busy ? 'Opening…' : 'Renew membership'}
      </button>
      {error && <p className="w-full text-xs text-rose-700">{error}</p>}
    </div>
  );
};

const MembershipCard: React.FC<{ membership: Membership; known?: boolean }> = ({ membership, known = true }) => {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
      <p className="text-sm">
        <span className="font-semibold">Affiliate membership, {MEMBERSHIP_PRICE} a month: </span>
        {membership.active ? (
          <span className="text-emerald-700">
            {membership.trialEndsAt ? `free trial until ${day(membership.trialEndsAt)}` : 'active'}
            {!membership.trialEndsAt && membership.renewsAt && (membership.cancelsAtEnd ? `, ends ${day(membership.renewsAt)}` : `, renews ${day(membership.renewsAt)}`)}
          </span>
        ) : !known ? (
          <span className="text-slate-500">checking…</span>
        ) : !membership.everSubscribed ? (
          <span className="text-slate-600">not started</span>
        ) : (
          <span className="text-amber-700">lapsed{membership.lapsedAt && ` on ${day(membership.lapsedAt)}`}</span>
        )}
      </p>
      <p className="text-xs text-slate-600">
        Includes Corprax on the Starter plan for your company. Commission is paid only while your membership is active. If it lapses, commission is held for {LAPSE_DAYS} days; renew within that time to keep it.
      </p>
      <button
        disabled={busy}
        onClick={() => openStripe(membership.active ? manageMembership : startMembership, setError, setBusy)}
        className="h-9 px-4 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-50 text-sm font-semibold"
      >
        {busy ? 'Opening…' : membership.active ? 'Manage billing (card, invoices, cancel)' : membership.everSubscribed ? 'Renew membership' : `Start ${TRIAL_DAYS}-day free trial`}
      </button>
      {error && <p className="text-xs text-rose-700">{error}</p>}
    </section>
  );
};

// Bank details for payouts: who's paid, where they are, and the account (UK or international), checked before saving
const PayoutForm: React.FC<{ uid: string; saved: PayoutDetails | null; onSaved: (d: PayoutDetails) => void }> = ({ uid, saved, onSaved }) => {
  const [d, setD] = useState<PayoutDetails>(saved ?? EMPTY_PAYOUT);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const problems = payoutProblems(d);
  const changed = JSON.stringify(cleanPayout(d)) !== JSON.stringify(saved ? cleanPayout(saved) : null);
  const set = <K extends keyof PayoutDetails>(k: K, v: PayoutDetails[K]) => {
    setD((x) => ({ ...x, [k]: v }));
    setStatus(null);
  };
  const field = (k: keyof PayoutDetails, label: string, opts: { placeholder?: string; optional?: boolean; auto?: string; mono?: boolean; span?: boolean; max?: number } = {}) => (
    <div className={opts.span ? 'sm:col-span-2' : ''}>
    <label className="block">
      <span className="text-[13px] font-medium text-slate-700">
        {label}
        {opts.optional && <span className="font-normal text-slate-400"> (optional)</span>}
      </span>
      <input
        value={(d[k] as string | undefined) ?? ''}
        onChange={(e) => set(k, e.target.value as never)}
        placeholder={opts.placeholder}
        autoComplete={opts.auto ?? 'off'}
        maxLength={opts.max ?? 140}
        aria-invalid={tried && !!problems[k]}
        aria-describedby={tried && problems[k] ? `pf-${k}-error` : undefined}
        className={`mt-1.5 w-full h-10 px-3 border rounded-lg text-sm placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900/10 ${opts.mono ? 'font-mono tracking-wide' : ''} ${
          tried && problems[k] ? 'border-rose-400 focus:border-rose-500' : 'border-slate-300 focus:border-slate-900'
        }`}
      />
    </label>
      {tried && problems[k] && (
        <p id={`pf-${k}-error`} className="text-xs text-rose-700 mt-1">
          {problems[k]}
        </p>
      )}
    </div>
  );
  const choice = <K extends 'payee' | 'method'>(k: K, options: [PayoutDetails[K], string][]) => (
    <div className="inline-grid grid-flow-col auto-cols-fr p-0.5 bg-slate-100 rounded-lg">
      {options.map(([v, label]) => (
        <button
          key={String(v)}
          type="button"
          onClick={() => set(k, v)}
          aria-pressed={d[k] === v}
          className={`px-4 h-8 rounded-md text-[13px] font-medium ${d[k] === v ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}
        >
          {label}
        </button>
      ))}
    </div>
  );
  const group = (title: string, hint: string, children: React.ReactNode) => (
    <div className="grid md:grid-cols-[14rem_1fr] gap-x-8 gap-y-4 py-6 first:pt-0 border-b border-slate-200 last:border-0">
      <div>
        <h3 className="text-sm font-medium text-slate-900">{title}</h3>
        <p className="text-xs text-slate-500 mt-1 leading-relaxed">{hint}</p>
      </div>
      <div className="grid sm:grid-cols-2 gap-4 content-start">{children}</div>
    </div>
  );

  return (
    <form
      className="bg-white border border-slate-200 rounded-xl p-6"
      onSubmit={async (e) => {
        e.preventDefault();
        setTried(true);
        if (Object.keys(problems).length) return setStatus({ ok: false, text: 'Check the highlighted fields.' });
        setBusy(true);
        try {
          await savePayoutDetails(uid, d);
          const clean = cleanPayout(d);
          setD({ ...EMPTY_PAYOUT, ...clean });
          onSaved({ ...EMPTY_PAYOUT, ...clean });
          setStatus({ ok: true, text: 'Saved. We’ll pay into this account.' });
        } catch (err) {
          setStatus({ ok: false, text: `Couldn’t save (${(err as { code?: string })?.code ?? 'connection'}). Try again.` });
        } finally {
          setBusy(false);
        }
      }}
    >
      {group(
        'Who we pay',
        'The person or business the money goes to. Businesses can add their VAT number for our records.',
        <>
          <div className="sm:col-span-2">{choice('payee', [['individual', 'Individual'], ['business', 'Business']])}</div>
          {field('accountName', 'Name on the bank account', { span: true, auto: 'name' })}
          {d.payee === 'business' && (
            <>
              {field('businessName', 'Business name', { span: true, auto: 'organization' })}
              {field('companyNumber', 'Company number', { optional: true })}
              {field('vatNumber', 'VAT number', { optional: true, mono: true })}
            </>
          )}
        </>
      )}
      {group(
        'Address',
        'The account holder’s address. Banks ask for it on international transfers.',
        <>
          {field('addressLine', 'Address', { span: true, auto: 'street-address' })}
          {field('city', 'Town or city', { auto: 'address-level2' })}
          {field('postcode', 'Postcode', { auto: 'postal-code' })}
          {field('country', 'Country', { span: true, auto: 'country-name' })}
        </>
      )}
      {group(
        'Bank account',
        'Payouts are sent in pounds sterling. Outside the UK, your bank may convert them and charge a fee.',
        <>
          <div className="sm:col-span-2">{choice('method', [['uk', 'UK account'], ['international', 'International (IBAN)']])}</div>
          {d.method === 'uk' ? (
            <>
              {field('sortCode', 'Sort code', { placeholder: '12-34-56', mono: true, max: 8 })}
              {field('accountNumber', 'Account number', { placeholder: '12345678', mono: true, max: 8 })}
            </>
          ) : (
            <>
              {field('iban', 'IBAN', { span: true, placeholder: 'DE89 3704 0044 0532 0130 00', mono: true, max: 42 })}
              {field('swift', 'SWIFT / BIC', { placeholder: 'COBADEFFXXX', mono: true, max: 11 })}
              {field('bankName', 'Bank name')}
              {field('bankCountry', 'Bank country', { span: true })}
            </>
          )}
        </>
      )}
      {group(
        'Remittance',
        'Where we send a note when a payout is made.',
        <>{field('email', 'Email for payout notices', { span: true, optional: true, auto: 'email' })}</>
      )}
      <div className="flex flex-wrap items-center gap-3 pt-6">
        <button disabled={busy || (!changed && !!saved)} className="h-10 px-5 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-white text-sm font-medium">
          {busy ? 'Saving…' : saved ? 'Save changes' : 'Save bank details'}
        </button>
        {status && <span className={`text-[13px] ${status.ok ? 'text-emerald-700' : 'text-rose-700'}`}>{status.text}</span>}
        <span className="text-xs text-slate-400 ml-auto">Only you and the Corprax team can see these.</span>
      </div>
    </form>
  );
};

const Tile: React.FC<{ label: string; value: string; note?: string; strong?: boolean }> = ({ label, value, note, strong }) => (
  <div className="bg-white p-5">
    <p className="text-xs text-slate-500">{label}</p>
    <p className={`mt-2 tracking-tight tabular-nums ${strong ? 'text-3xl font-semibold text-slate-900' : 'text-2xl font-semibold text-slate-800'}`}>{value}</p>
    {note && <p className="text-xs text-slate-500 mt-1">{note}</p>}
  </div>
);

const Table: React.FC<{ head: string[]; rows: React.ReactNode[][]; empty?: string }> = ({ head, rows, empty }) => (
  <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
    <table className="w-full text-sm">
      <thead className="text-left text-xs text-slate-500 bg-slate-50/60">
        <tr className="border-b border-slate-200">
          {head.map((h) => (
            <th key={h} className="px-4 py-2.5 font-medium">
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.length === 0 && (
          <tr>
            <td colSpan={head.length} className="px-4 py-3 text-sm text-slate-500">
              {empty ?? 'Nothing yet.'}
            </td>
          </tr>
        )}
        {rows.map((r, i) => (
          <tr key={i} className="border-b border-slate-100 last:border-0">
            {r.map((c, j) => (
              <td key={j} className="px-4 py-3 tabular-nums">
                {c}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);

// Commission earned each month, the last six
const MonthlyChart: React.FC<{ stats: AffiliateStats }> = ({ stats }) => {
  const now = new Date();
  const months = Array.from({ length: 6 }, (_, i) => new Date(now.getFullYear(), now.getMonth() - 5 + i, 1));
  const totals = months.map((m) =>
    stats.lines.filter((l) => {
      const d = new Date(l.at);
      return d.getFullYear() === m.getFullYear() && d.getMonth() === m.getMonth();
    }).reduce((t, l) => t + l.pence, 0)
  );
  const max = Math.max(...totals, 1);
  return (
    <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
      <h2 className="text-sm font-semibold">Commission by month</h2>
      <div className="flex items-end gap-3 h-36">
        {months.map((m, i) => (
          <div key={i} className="flex-1 flex flex-col items-center gap-1 h-full justify-end">
            <span className="text-[11px] text-slate-600">{totals[i] ? gbp(totals[i]) : ''}</span>
            <div className="w-full max-w-12 rounded-t bg-slate-800" style={{ height: `${Math.max(totals[i] ? 4 : 1, (totals[i] / max) * 100)}%`, opacity: totals[i] ? 1 : 0.15 }} />
            <span className="text-[11px] text-slate-500">{m.toLocaleDateString('en-GB', { month: 'short' })}</span>
          </div>
        ))}
      </div>
    </section>
  );
};

const Commissions: React.FC<{ stats: AffiliateStats }> = ({ stats }) => {
  const [show, setShow] = useState<'all' | 1 | 2>('all');
  const lines = stats.lines.filter((l) => show === 'all' || l.tier === show);
  return (
    <>
      <div className="flex gap-1">
        {(
          [
            ['all', 'All'],
            [1, `Your companies (${pct(DIRECT_RATE)})`],
            [2, `Your affiliates' (${pct(SECOND_TIER_RATE)})`],
          ] as const
        ).map(([v, label]) => (
          <button key={String(v)} onClick={() => setShow(v)} className={`px-3 py-1.5 rounded-full text-xs font-semibold ${show === v ? 'bg-slate-900 text-white' : 'bg-white border border-slate-200 text-slate-600 hover:border-slate-300'}`}>
            {label}
          </button>
        ))}
      </div>
      {(
        <Table
          empty="No commission yet. It shows here as soon as one of your companies pays."
          head={['Date', 'Company', 'Payment', 'You earn', 'Status']}
          rows={lines.map((l) => [
            <span className="whitespace-nowrap">{day(l.at)}</span>,
            <>
              {l.company}
              {l.via && <span className="block text-[11px] text-slate-500">via {l.via}</span>}
            </>,
            gbp(l.sale),
            <span className="font-semibold">{gbp(l.pence)}</span>,
            l.standing === 'lost' ? (
              <span className="text-xs text-rose-700 whitespace-nowrap">Lost (membership lapsed)</span>
            ) : l.standing === 'held' ? (
              <span className="text-xs text-amber-700 whitespace-nowrap">Held: renew to keep</span>
            ) : l.cleared ? (
              <span className="text-xs text-emerald-700">Cleared</span>
            ) : (
              <span className="text-xs text-slate-500 whitespace-nowrap">Clears {day(l.clears)}</span>
            ),
          ])}
        />
      )}
    </>
  );
};

const Terms: React.FC<{ collapsible?: boolean }> = ({ collapsible }) => {
  const list = (
    <ol className="list-decimal pl-5 space-y-2 marker:text-slate-400">
        <li>
          You earn {pct(DIRECT_RATE)} of what a company pays Corprax for its plan or job passes (after refunds, excluding AI credit top-ups), for as long as it
          pays, if it signed up within {COOKIE_DAYS} days of last clicking your link. The latest affiliate link clicked counts.
        </li>
        <li>You earn {pct(SECOND_TIER_RATE)} of what companies referred by affiliates who joined through your link pay, on the same basis. There are no further tiers.</li>
        <li>
          Commission clears {HOLD_DAYS} days after each payment. Cleared commission is paid monthly by bank transfer once it reaches {gbp(MIN_PAYOUT_PENCE)}, in
          pounds sterling. Refunds and chargebacks are taken off.
        </li>
        <li>
          You can't earn on your own company or one you work for, buy your own sign-ups, send spam, bid on the Corprax name in search ads, or say you speak for
          Corprax. Commission from breaking these terms isn't paid, and the account can be closed.
        </li>
        <li>
          Earning needs an active affiliate membership ({MEMBERSHIP_PRICE} a month after a {TRIAL_DAYS}-day free trial on your first membership), which
        includes Corprax on the Starter plan for your company while it's active. Commission on payments made while it has lapsed is held, and is lost
          if the membership isn't renewed within {LAPSE_DAYS} days of lapsing. Payouts are only made while it's active.
        </li>
        <li>You're responsible for your own tax. Commission is paid to you as an independent affiliate, not an employee or agent of Ad Astra Network Ltd.</li>
        <li>Corprax may change these terms or the rates with 30 days' notice; commission already earned is paid at the rate it was earned at.</li>
      </ol>
  );
  return collapsible ? (
    <details className="group border-t border-slate-200 pt-6 text-sm text-slate-600 max-w-3xl">
      <summary className="cursor-pointer list-none flex items-center justify-between font-medium text-slate-900">
        Programme terms
        <span className="text-slate-400 text-xs group-open:hidden">Show</span>
        <span className="text-slate-400 text-xs hidden group-open:inline">Hide</span>
      </summary>
      <div className="mt-4 text-[13px] leading-relaxed">{list}</div>
    </details>
  ) : (
    <section className="text-[13px] text-slate-600 leading-relaxed max-w-3xl">{list}</section>
  );
};
