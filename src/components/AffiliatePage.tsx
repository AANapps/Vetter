import React, { useEffect, useState } from 'react';
import { ArrowRight, Check, Clock, Copy, FileText, Handshake, Landmark, LayoutDashboard, LogOut, PoundSterling, Receipt, RefreshCw, Repeat, Users, Wallet } from 'lucide-react';
import { firebaseEnabled } from '../lib/firebase';
import { useAccount } from '../lib/useAccount';
import { refreshVerification, resendVerification, signOut } from '../lib/accounts';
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
  myPayouts,
  mySubAffiliates,
  Payout,
  SubAffiliate,
  recruitLink,
  savePayoutDetails,
  watchAffiliate,
} from '../lib/affiliates';
import { AuthDialog, AuthMode } from './AuthDialog';
import { Pulse } from './Pulse';

const pct = (r: number) => `${Math.round(r * 100)}%`;
const gbp = (pence: number) => `£${(pence / 100).toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const day = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

// The affiliate programme (user, 2026-12-07; rates in server/affiliates.ts): what it pays, joining, and an affiliate's
// links, earnings and payout details. Its own page at /affiliates on corprax.app, for anyone with a Corprax account
export const AffiliatePage: React.FC = () => {
  const { loading, user, account } = useAccount();
  const [affiliate, setAffiliate] = useState<Affiliate | null | undefined>(undefined);
  const [auth, setAuth] = useState<AuthMode | null>(null);

  useEffect(() => {
    document.title = 'Affiliate programme · Corprax';
  }, []);
  useEffect(() => {
    if (!user) return setAffiliate(null);
    setAffiliate(undefined);
    return watchAffiliate(user.uid, setAffiliate);
  }, [user?.uid]);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 font-sans">
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
          <a href="/" className="font-bold text-slate-900 flex items-center gap-2">
            <Handshake className="w-5 h-5 text-indigo-600" />
            Corprax affiliate portal
          </a>
          {user ? (
            <span className="flex items-center gap-3 min-w-0">
              <span className="text-xs text-slate-500 truncate hidden sm:inline">{user.email}</span>
              <button onClick={() => signOut()} className="text-xs font-semibold text-slate-600 hover:text-slate-900 flex items-center gap-1">
                <LogOut className="w-3.5 h-3.5" />
                Sign out
              </button>
            </span>
          ) : (
            !loading && (
              <button onClick={() => setAuth('sign-in')} className="text-sm font-semibold text-indigo-700 hover:underline">
                Sign in
              </button>
            )
          )}
        </div>
      </header>
      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-10 space-y-10">
        {!firebaseEnabled ? (
          <p className="text-sm text-slate-600 text-center">Accounts aren't set up on this site (demo mode).</p>
        ) : loading || (user && affiliate === undefined) ? (
          <div className="flex justify-center py-16">
            <Pulse label="Loading" />
          </div>
        ) : user && affiliate ? (
          <Dashboard uid={user.uid} affiliate={affiliate} />
        ) : (
          <>
            <Pitch />
            <div className="bg-white border border-slate-200 rounded-2xl p-6 max-w-xl mx-auto">
              {!user ? (
                <div className="text-center space-y-3">
                  <h2 className="text-lg font-bold">Join in a minute, free</h2>
                  <p className="text-sm text-slate-600">Create a Corprax account (or sign in to yours), then get your link.</p>
                  <button onClick={() => setAuth('sign-up')} className="h-10 px-5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold inline-flex items-center gap-2">
                    Become an affiliate <ArrowRight className="w-4 h-4" />
                  </button>
                  <p className="text-xs text-slate-500">
                    Already an affiliate?{' '}
                    <button onClick={() => setAuth('sign-in')} className="font-semibold text-indigo-700 hover:underline">
                      Sign in to your portal
                    </button>
                  </p>
                </div>
              ) : !user.emailVerified ? (
                <Verify />
              ) : (
                <Join name={account?.name || user.displayName || ''} />
              )}
            </div>
            <Terms />
          </>
        )}
      </main>
      {auth && <AuthDialog initialMode={auth} initialRole="candidate" reason="Sign in or create an account to join the affiliate programme." onClose={() => setAuth(null)} />}
    </div>
  );
};

const Pitch: React.FC = () => (
  <section className="space-y-8">
    <div className="text-center space-y-3 max-w-2xl mx-auto">
      <p className="text-xs font-semibold uppercase tracking-wider text-indigo-700">Affiliate programme</p>
      <h1 className="text-3xl sm:text-4xl font-bold tracking-tight">Earn {pct(DIRECT_RATE)} of every payment, every month</h1>
      <p className="text-slate-600">
        Share Corprax with companies that hire. When they sign up through your link and pay, you earn {pct(DIRECT_RATE)} of what they pay for as long as
        they stay. Bring in other affiliates and earn {pct(SECOND_TIER_RATE)} of their sales too.
      </p>
    </div>
    <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
      {[
        { icon: Repeat, title: `${pct(DIRECT_RATE)} recurring`, body: 'Of every subscription and job pass your companies pay, month after month.' },
        { icon: Users, title: `${pct(SECOND_TIER_RATE)} second tier`, body: 'Of what the companies of affiliates you bring in pay.' },
        { icon: Clock, title: `${COOKIE_DAYS}-day link`, body: 'A company that signs up within 45 days of clicking your link is yours for good.' },
        { icon: PoundSterling, title: 'Paid monthly', body: `By bank transfer once ${gbp(MIN_PAYOUT_PENCE)} has cleared (${HOLD_DAYS} days after each payment).` },
      ].map((c) => (
        <div key={c.title} className="bg-white border border-slate-200 rounded-xl p-4 space-y-1.5">
          <c.icon className="w-5 h-5 text-indigo-600" />
          <p className="font-semibold">{c.title}</p>
          <p className="text-xs text-slate-600 leading-relaxed">{c.body}</p>
        </div>
      ))}
    </div>
  </section>
);

const Verify: React.FC = () => {
  const { user } = useAccount();
  const [note, setNote] = useState<string | null>(null);
  return (
    <div className="text-center space-y-3">
      <h2 className="text-lg font-bold">Verify your email first</h2>
      <p className="text-sm text-slate-600">We sent a link to {user?.email}. Click it, then come back here.</p>
      <div className="flex justify-center gap-2">
        <button
          onClick={async () => setNote(user && (await refreshVerification(user)) ? null : 'Not verified yet. Click the link in the email first.')}
          className="h-9 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold"
        >
          I've verified it
        </button>
        <button onClick={() => resendVerification().then(() => setNote('Sent again.'), () => setNote('Couldn’t send it. Try again in a minute.'))} className="h-9 px-4 rounded-lg border border-slate-300 text-sm font-semibold">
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
      <h2 className="text-lg font-bold">Become an affiliate</h2>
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
      <button disabled={busy || !agreed} className="w-full h-10 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-sm font-semibold">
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
  const [payout, setPayout] = useState('');
  const [payoutSaved, setPayoutSaved] = useState<string | null>(null);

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
    load();
    loadPayoutDetails(uid).then((p) => {
      setPayout(p);
      setPayoutSaved(p);
    });
  }, [uid]);

  const earnings =
    state === 'loading' ? (
      <Pulse label="Loading your earnings" />
    ) : state === 'off' ? (
      <p className="text-sm text-slate-600 bg-white border border-slate-200 rounded-xl p-4">Payments aren't switched on yet, so there's nothing earned yet. Your links already work.</p>
    ) : state !== 'ready' ? (
      <p className="text-sm text-rose-700">{state}</p>
    ) : null;

  return (
    <div className="flex flex-col md:flex-row gap-6">
      <nav aria-label="Affiliate portal" className="flex md:flex-col gap-1 overflow-x-auto md:w-52 md:shrink-0 md:sticky md:top-6 md:self-start -mx-4 px-4 md:mx-0 md:px-0">
        {SECTIONS.map((x) => (
          <button
            key={x.id}
            onClick={() => setSection(x.id)}
            aria-current={section === x.id ? 'page' : undefined}
            className={`shrink-0 px-3 py-2 rounded-lg text-sm font-semibold flex items-center gap-2 text-left ${section === x.id ? 'bg-indigo-50 text-indigo-700' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'}`}
          >
            <x.icon className="w-4 h-4" />
            {x.label}
          </button>
        ))}
      </nav>

      <div className="flex-1 min-w-0 space-y-6">
        <div className="flex items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">{SECTIONS.find((x) => x.id === section)!.label}</h1>
            {section === 'overview' && (
              <p className="text-sm text-slate-600">
                Hi {affiliate.name.split(' ')[0]}. You earn {pct(DIRECT_RATE)} of what your companies pay and {pct(SECOND_TIER_RATE)} of what your affiliates' companies pay.
              </p>
            )}
          </div>
          {['overview', 'commissions', 'payouts', 'team'].includes(section) && (
            <button onClick={() => load(true)} className="shrink-0 inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-700 hover:underline">
              <RefreshCw className="w-3.5 h-3.5" /> Refresh
            </button>
          )}
        </div>

        {section === 'overview' && (
          <>
            {earnings ??
              (stats && (
                <>
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                    <Tile label="Owed to you" value={gbp(stats.owed)} note={stats.canPayOut ? 'In the next monthly payout' : `Paid once it reaches ${gbp(MIN_PAYOUT_PENCE)}`} strong />
                    <Tile label="Clearing" value={gbp(stats.pending)} note={`Payments from the last ${HOLD_DAYS} days`} />
                    <Tile label="Paid so far" value={gbp(stats.paid)} />
                    <Tile label="Earned in total" value={gbp(stats.cleared + stats.pending)} />
                    <Tile label="Companies signed up" value={String(stats.signups)} />
                    <Tile label="Paying companies" value={String(stats.payingCompanies)} />
                    <Tile label="Your affiliates" value={String(stats.subAffiliates)} />
                    <Tile label="Commission rate" value={`${pct(DIRECT_RATE)} + ${pct(SECOND_TIER_RATE)}`} />
                  </div>
                  <MonthlyChart stats={stats} />
                </>
              ))}
            <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-5">
              <CopyLink label="Your link for companies" hint={`A company that signs up within ${COOKIE_DAYS} days of clicking it is yours for good.`} link={companyLink(affiliate.code)} />
              <CopyLink label="Your link for new affiliates" hint={`Affiliates who join through it are on your team: you earn ${pct(SECOND_TIER_RATE)} of their companies' payments.`} link={recruitLink(affiliate.code)} />
            </section>
            {payoutSaved === '' && (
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

        {section === 'commissions' && (earnings ?? (stats && <Commissions stats={stats} />))}

        {section === 'payouts' && (
          <>
            {stats && (
              <p className="text-sm text-slate-600">
                {stats.canPayOut
                  ? `${gbp(stats.owed)} is owed to you and goes out in the next monthly payout.`
                  : `${gbp(stats.owed)} cleared so far. Payouts go out monthly once ${gbp(MIN_PAYOUT_PENCE)} has cleared.`}
              </p>
            )}
            {payouts === null ? (
              <Pulse label="Loading payouts" />
            ) : payouts.length === 0 ? (
              <p className="text-sm text-slate-600 bg-white border border-slate-200 rounded-xl p-4">No payouts yet.</p>
            ) : (
              <Table head={['Date', 'Amount', 'Reference']} rows={payouts.map((p) => [p.at ? day(p.at) : '—', gbp(p.pence), p.note || '—'])} />
            )}
          </>
        )}

        {section === 'team' && (
          <>
            <section className="bg-white border border-slate-200 rounded-2xl p-5">
              <CopyLink label="Your link for new affiliates" hint={`You earn ${pct(SECOND_TIER_RATE)} of what their companies pay.`} link={recruitLink(affiliate.code)} />
            </section>
            {team === null ? (
              <Pulse label="Loading your affiliates" />
            ) : team.length === 0 ? (
              <p className="text-sm text-slate-600 bg-white border border-slate-200 rounded-xl p-4">Nobody has joined through your link yet.</p>
            ) : (
              <Table
                head={['Affiliate', 'Joined', 'You’ve earned from them']}
                rows={team.map((t) => [
                  t.name,
                  t.joined ? day(t.joined) : '—',
                  stats ? gbp(stats.lines.filter((l) => l.tier === 2 && l.via === t.name).reduce((sum, l) => sum + l.pence, 0)) : '—',
                ])}
              />
            )}
          </>
        )}

        {section === 'details' && (
          <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
            <p className="text-sm text-slate-600">
              Your bank details for payouts (UK: account name, sort code, account number; elsewhere: IBAN and SWIFT). Only you and the Corprax team see them.
            </p>
            <textarea value={payout} onChange={(e) => setPayout(e.target.value)} rows={4} maxLength={1000} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm" />
            <div className="flex items-center gap-3">
              <button
                disabled={payout.trim() === (payoutSaved ?? '').trim()}
                onClick={() => savePayoutDetails(uid, payout).then(() => setPayoutSaved(payout), () => setPayoutSaved(null))}
                className="h-9 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white text-sm font-semibold"
              >
                Save
              </button>
              {!!payoutSaved && payout.trim() === payoutSaved.trim() && <span className="text-xs text-emerald-700">Saved</span>}
            </div>
          </section>
        )}

        {section === 'terms' && <Terms />}
      </div>
    </div>
  );
};

const Tile: React.FC<{ label: string; value: string; note?: string; strong?: boolean }> = ({ label, value, note, strong }) => (
  <div className={`rounded-xl p-4 border ${strong ? 'bg-indigo-50 border-indigo-200' : 'bg-white border-slate-200'}`}>
    <p className="text-[11px] font-semibold text-slate-500">{label}</p>
    <p className="text-xl font-bold mt-1">{value}</p>
    {note && <p className="text-[11px] text-slate-500 mt-0.5">{note}</p>}
  </div>
);

const Table: React.FC<{ head: string[]; rows: React.ReactNode[][] }> = ({ head, rows }) => (
  <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
    <table className="w-full text-sm">
      <thead className="text-left text-[11px] text-slate-500 uppercase tracking-wider">
        <tr className="border-b border-slate-200">
          {head.map((h) => (
            <th key={h} className="px-4 py-2 font-semibold">
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={i} className="border-b border-slate-100 last:border-0">
            {r.map((c, j) => (
              <td key={j} className="px-4 py-2">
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
    <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
      <h2 className="text-sm font-bold">Commission by month</h2>
      <div className="flex items-end gap-3 h-36">
        {months.map((m, i) => (
          <div key={i} className="flex-1 flex flex-col items-center gap-1 h-full justify-end">
            <span className="text-[11px] text-slate-600">{totals[i] ? gbp(totals[i]) : ''}</span>
            <div className="w-full max-w-12 rounded-t bg-indigo-500" style={{ height: `${Math.max(totals[i] ? 4 : 1, (totals[i] / max) * 100)}%`, opacity: totals[i] ? 1 : 0.15 }} />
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
          <button key={String(v)} onClick={() => setShow(v)} className={`px-3 py-1.5 rounded-full text-xs font-semibold ${show === v ? 'bg-slate-900 text-white' : 'bg-white border border-slate-200 text-slate-600'}`}>
            {label}
          </button>
        ))}
      </div>
      {lines.length === 0 ? (
        <p className="text-sm text-slate-600 bg-white border border-slate-200 rounded-xl p-4">No commission yet. It shows here as soon as one of your companies pays.</p>
      ) : (
        <Table
          head={['Date', 'Company', 'Payment', 'You earn', 'Status']}
          rows={lines.map((l) => [
            <span className="whitespace-nowrap">{day(l.at)}</span>,
            <>
              {l.company}
              {l.via && <span className="block text-[11px] text-slate-500">via {l.via}</span>}
            </>,
            gbp(l.sale),
            <span className="font-semibold">{gbp(l.pence)}</span>,
            l.cleared ? <span className="text-xs text-emerald-700">Cleared</span> : <span className="text-xs text-slate-500 whitespace-nowrap">Clears {day(l.clears)}</span>,
          ])}
        />
      )}
    </>
  );
};

const Terms: React.FC = () => (
  <section className="max-w-3xl mx-auto text-xs text-slate-600 space-y-2">
    <h2 className="text-sm font-bold text-slate-900">Affiliate terms</h2>
    <ol className="list-decimal pl-5 space-y-1.5">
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
      <li>You're responsible for your own tax. Commission is paid to you as an independent affiliate, not an employee or agent of Ad Astra Network Ltd.</li>
      <li>Corprax may change these terms or the rates with 30 days' notice; commission already earned is paid at the rate it was earned at.</li>
    </ol>
  </section>
);
