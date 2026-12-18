import { FOCUS_SECTOR } from '../lib/sectors';
import { WORK_OPEN } from '../lib/features';
import { SectorSelect } from './SectorPicker';
import type { SectorId } from '../lib/sectors';
import React, { useEffect, useState } from 'react';
import type { TeamMember } from '../types';
import { CompanyJoinPicker, CompanyModeSwitch, JoinChoice, SameNameNotice, useInvite } from './CompanyJoinPicker';
import { User as FirebaseUser } from 'firebase/auth';
import { Briefcase, CheckCircle2, Clock, Mail, Search, ShieldCheck, UserPlus, X } from 'lucide-react';
import { isFreeEmail } from '../lib/emailDomains';
import {
  Account,
  Company,
  MemberRequest,
  accountError,
  companiesInReview,
  decideCompany,
  decideMember,
  finishCompanySetup,
  chooseCompany,
  leaveCompany,
  createAccount,
  refreshVerification,
  resendVerification,
  signedInWithGoogle,
  signOut,
  watchMemberRequests,
} from '../lib/accounts';
import { invitedCompanyId } from '../lib/hireHost';
import { chosenAccountType, chosenJoining, clearAccountType, rememberJoining } from '../lib/signUpRole';
import { Pulse } from './Pulse';
import { usePlan } from '../lib/plan';

// What a signed-in person sees before they can use Corprax: verify their email, then (for companies) wait while
// their company is set up, a colleague approves them, or Corprax's team reviews them

const Screen: React.FC<{ icon: React.ReactNode; title: string; children: React.ReactNode }> = ({ icon, title, children }) => (
  <div className="max-w-md mx-auto px-4 py-16 text-center space-y-4">
    <div className="w-14 h-14 mx-auto rounded-full bg-indigo-50 text-indigo-600 flex items-center justify-center">{icon}</div>
    <h1 className="text-xl font-bold text-slate-900">{title}</h1>
    <div className="text-sm text-slate-600 space-y-3">{children}</div>
    <button onClick={() => signOut()} className="text-xs font-semibold text-slate-500 hover:text-slate-900">
      Sign out
    </button>
  </div>
);

export const AccountGate: React.FC<{ user: FirebaseUser; account: Account | null; company: Company | null }> = ({ user, account, company }) => {
  const [message, setMessage] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [setupError, setSetupError] = useState<string | null>(null);
  // A sign-up's company details are used straight away; without them (they left a company) they choose one first
  const needsSetup = user.emailVerified && account?.role === 'recruiter' && account.status === 'setup' && !!account.companySetup;
  const choosing = user.emailVerified && account?.role === 'recruiter' && account.status === 'setup' && !account.companySetup;

  // Once a company sign-up's email is verified, create or join their company
  useEffect(() => {
    if (!needsSetup || !account) return;
    finishCompanySetup(account).catch((err) => setSetupError(accountError(err)));
  }, [needsSetup]);

  // Coming back from the link in the email: check without making them press anything
  useEffect(() => {
    if (user.emailVerified) return;
    const onFocus = () => refreshVerification(user).catch(() => {});
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [user]);

  if (!user.emailVerified)
    return (
      <Screen icon={<Mail className="w-6 h-6" />} title="Check your inbox">
        <p>
          We sent a link to <span className="font-semibold text-slate-900">{user.email}</span>. Click it to verify your email, then come back here.
        </p>
        <div className="flex flex-wrap justify-center gap-2 pt-1">
          <button
            onClick={async () => {
              setChecking(true);
              const ok = await refreshVerification(user).catch(() => false);
              setChecking(false);
              if (!ok) setMessage("Not verified yet. Click the link in the email first; it can take a minute to arrive.");
            }}
            className="px-4 py-2 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg"
          >
            {checking ? 'Checking…' : "I've verified it"}
          </button>
          <button
            onClick={() =>
              resendVerification()
                .then(() => setMessage('Sent again. Check your spam folder too.'))
                .catch((err) => setMessage(accountError(err)))
            }
            className="px-4 py-2 text-sm font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg"
          >
            Send it again
          </button>
        </div>
        {message && <p className="text-xs text-slate-500">{message}</p>}
      </Screen>
    );

  // Signed in with Google for the first time: say whether they're looking for work or hiring
  if (!account && signedInWithGoogle(user)) return <FinishGoogleSignUp user={user} />;

  if (account && choosing) return <ChooseCompany account={account} />;

  if (!account || needsSetup)
    return (
      <div className="flex flex-col items-center py-16">
        <Pulse label="Setting up your account" />
        <p className="text-sm font-semibold text-slate-900">{setupError ?? 'Setting up your account…'}</p>
      </div>
    );

  if (account.status === 'pending-approval')
    return (
      <Screen icon={<UserPlus className="w-6 h-6" />} title={`Waiting to join ${company?.name ?? 'your company'}`}>
        <p>
          {company?.name ?? 'Your company'} is already on Corprax. We've asked {company?.ownerName ?? 'its account owner'} to approve you, and you'll be in as
          soon as they do.
        </p>
        <button
          onClick={() => window.confirm(`Take back your request to join ${company?.name ?? 'this company'}?`) && leaveCompany(account).catch((err) => setMessage(accountError(err)))}
          className="text-xs font-semibold text-slate-500 hover:text-slate-900"
        >
          Choose another company
        </button>
        {message && <p className="text-xs text-slate-500">{message}</p>}
      </Screen>
    );

  if (account.status === 'pending-review')
    return (
      <Screen icon={<Clock className="w-6 h-6" />} title="We're checking your company">
        <p>
          You signed up without a work email, so Corprax's team checks {company?.name ?? 'your company'} before you can post jobs. This usually takes less
          than a working day, and this page updates by itself.
        </p>
      </Screen>
    );

  if (account.status === 'rejected')
    return (
      <Screen icon={<X className="w-6 h-6" />} title="Your account wasn't approved">
        <p>If you think this is a mistake, email the Corprax team from your work address and we'll take another look.</p>
      </Screen>
    );

  return null;
};

const inputClass =
  'w-full px-3 py-2.5 bg-white border border-slate-300 rounded-lg text-sm text-slate-900 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100';

// A business account that isn't part of a company (they left one): join another or set one up (user, 2026-12-18)
const ChooseCompany: React.FC<{ account: Account }> = ({ account }) => {
  const [joining, setJoining] = useState(true);
  const [joinCompany, setJoinCompany] = useState<JoinChoice>(null);
  const [name, setName] = useState('');
  const [website, setWebsite] = useState('');
  const [sector, setSector] = useState<SectorId | ''>(FOCUS_SECTOR ?? '');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (joining && !joinCompany) return setError('Pick your company from the list, or set up a new company.');
    setBusy(true);
    setError(null);
    try {
      await chooseCompany(
        account,
        joining && joinCompany
          ? { name: joinCompany.name, website: '', noWorkEmail: false, joinCompanyId: joinCompany.id }
          : { name: name.trim(), website: website.trim(), noWorkEmail: isFreeEmail(account.email), ...(sector && { sector }) }
      );
    } catch (err) {
      setError(accountError(err));
      setBusy(false);
    }
  };
  return (
    <form onSubmit={submit} className="max-w-md mx-auto px-4 py-12 space-y-5">
      <div className="text-center space-y-1">
        <h1 className="text-xl font-bold text-slate-900">Choose your company</h1>
        <p className="text-sm text-slate-600">You aren't part of a company on Corprax right now. Ask to join one, or set up your own.</p>
      </div>
      <div className="p-4 bg-slate-50 rounded-xl space-y-3">
        <CompanyModeSwitch joining={joining} onChange={setJoining} />
        {joining ? (
          <CompanyJoinPicker id="c-join" value={joinCompany} onChange={setJoinCompany} inputClass={inputClass} />
        ) : (
          <>
            <div>
              <label htmlFor="c-company" className="block text-xs font-semibold text-slate-700 mb-1">
                Company name
              </label>
              <input id="c-company" required value={name} onChange={(e) => setName(e.target.value)} className={inputClass} />
              <SameNameNotice name={name} onJoin={(c) => { setJoining(true); setJoinCompany(c); }} />
            </div>
            <div>
              <label htmlFor="c-website" className="block text-xs font-semibold text-slate-700 mb-1">
                Company website
              </label>
              <input id="c-website" value={website} onChange={(e) => setWebsite(e.target.value)} placeholder="yourcompany.com" className={inputClass} />
            </div>
            {!FOCUS_SECTOR && (
              <div>
                <label htmlFor="c-sector" className="block text-xs font-semibold text-slate-700 mb-1">
                  Sector you hire in
                </label>
                <SectorSelect id="c-sector" required value={sector} onChange={setSector} className={inputClass} />
              </div>
            )}
            <p className="text-[11px] text-slate-500">Corprax's team may check a new company before you can post jobs.</p>
          </>
        )}
      </div>
      {error && <p className="text-xs font-semibold text-slate-800">{error}</p>}
      <button type="submit" disabled={busy} className="w-full py-2.5 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 rounded-lg">
        {busy ? 'One moment…' : 'Continue'}
      </button>
      <button type="button" onClick={() => signOut()} className="block mx-auto text-xs font-semibold text-slate-500 hover:text-slate-900">
        Sign out
      </button>
    </form>
  );
};

// The one question Google can't answer: are they looking for work or hiring (and if hiring, for which company)
const FinishGoogleSignUp: React.FC<{ user: FirebaseUser }> = ({ user }) => {
  // Already chosen on the sign-up buttons (or an invite): not asked again
  const [chosen] = useState(() => (invitedCompanyId() ? 'recruiter' : chosenAccountType()));
  const [role, setRole] = useState<'candidate' | 'recruiter'>(chosen ?? 'candidate');
  const [name, setName] = useState(user.displayName ?? '');
  const [companyName, setCompanyName] = useState('');
  // Joining a company already on Corprax instead of setting one up
  const [joining, setJoining] = useState(() => chosenJoining().joining);
  const [joinCompany, setJoinCompany] = useState<JoinChoice>(() => chosenJoining().company);
  useInvite(setJoining, setJoinCompany);
  const [website, setWebsite] = useState('');
  const [sector, setSector] = useState<SectorId | ''>(FOCUS_SECTOR ?? '');
  // Pre-filled from the public workflow demo's "Map my workflow", if the visitor came from there
  const [about, setAbout] = useState(() => {
    try {
      return sessionStorage.getItem('corprax.workflowDraft') ?? '';
    } catch {
      return '';
    }
  });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const free = isFreeEmail(user.email ?? '');

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (role === 'recruiter' && joining && !joinCompany) return setError('Pick your company from the list, or set up a new company.');
    setBusy(true);
    setError(null);
    try {
      await createAccount(user, {
        role,
        name,
        ...(role === 'recruiter' && { company: joining && joinCompany ? { name: joinCompany.name, website: '', noWorkEmail: false, joinCompanyId: joinCompany.id } : { name: companyName.trim(), website: website.trim(), noWorkEmail: free, ...(sector && { sector }), ...(about.trim() && { about: about.trim().slice(0, 4000) }) } }),
      });
      clearAccountType();
      rememberJoining(false, null);
    } catch (err) {
      setError(accountError(err));
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="max-w-md mx-auto px-4 py-12 space-y-5">
      <div className="text-center space-y-1">
        <h1 className="text-xl font-bold text-slate-900">Welcome to Corprax</h1>
        <p className="text-sm text-slate-600">
          Signed in as {user.email}. {chosen ? (role === 'recruiter' ? 'A few details about your business.' : 'Check your name before you start.') : 'One question before you start.'}
        </p>
      </div>
      {!chosen && (
      <fieldset className="grid grid-cols-2 gap-2">
        <legend className="sr-only">Account type</legend>
        {(
          [
            { id: 'candidate', label: "I'm looking for work", icon: Search },
            { id: 'recruiter', label: 'Business account', icon: Briefcase },
          ] as const
        ).map((r) => (
          <label
            key={r.id}
            className={`flex flex-col items-center gap-1.5 p-3 rounded-xl border text-sm font-semibold cursor-pointer text-center ${
              role === r.id ? 'border-indigo-500 bg-indigo-50 text-indigo-900' : 'border-slate-200 text-slate-700 hover:border-slate-400'
            }`}
          >
            <input type="radio" name="role" checked={role === r.id} onChange={() => setRole(r.id)} className="sr-only" />
            <r.icon className="w-5 h-5" />
            {r.label}
          </label>
        ))}
      </fieldset>
      )}
      <div>
        <label htmlFor="g-name" className="block text-xs font-semibold text-slate-700 mb-1">
          Your name
        </label>
        <input id="g-name" required value={name} onChange={(e) => setName(e.target.value)} className={inputClass} />
      </div>
      {role === 'recruiter' && (
        <div className="p-4 bg-slate-50 rounded-xl space-y-3">
              <CompanyModeSwitch joining={joining} onChange={setJoining} />
              {joining ? (
                <CompanyJoinPicker id="g-join" value={joinCompany} onChange={setJoinCompany} inputClass={inputClass} />
              ) : (
              <>
          <div>
            <label htmlFor="g-company" className="block text-xs font-semibold text-slate-700 mb-1">
              Company name
            </label>
            <input id="g-company" required value={companyName} onChange={(e) => setCompanyName(e.target.value)} className={inputClass} />
            <SameNameNotice name={companyName} onJoin={(c) => { setJoining(true); setJoinCompany(c); }} />
          </div>
          <div>
            <label htmlFor="g-website" className="block text-xs font-semibold text-slate-700 mb-1">
              Company website
            </label>
            <input id="g-website" value={website} onChange={(e) => setWebsite(e.target.value)} placeholder="yourcompany.com" className={inputClass} />
          </div>
          {!FOCUS_SECTOR && (
<div>
                <label htmlFor="g-sector" className="block text-xs font-semibold text-slate-700 mb-1">
                  Sector you hire in
                </label>
                <SectorSelect id="g-sector" required value={sector} onChange={setSector} className={inputClass} />
                <p className="text-[11px] text-slate-500 mt-1">Your jobs are listed under it for candidates. You can change it later, and for each job.</p>
              </div>
)}
          {WORK_OPEN && (
          <div>
            <label htmlFor="g-about" className="block text-xs font-semibold text-slate-700 mb-1">
              Tell us about your company <span className="font-normal text-slate-500">(optional)</span>
            </label>
            <textarea id="g-about" rows={3} value={about} onChange={(e) => setAbout(e.target.value)} placeholder="Your teams, the tools you use and how work gets done. Corprax drafts your company map from this." className={inputClass} />
          </div>
          )}
          {free && (
            <p className="text-[11px] text-slate-800">
              {user.email} is a personal address, so Corprax's team will check your company before you can post jobs. To skip that, sign in with your work
              Google account instead.
            </p>
          )}
              </>
              )}
        </div>
      )}
      {error && <p className="text-xs font-semibold text-slate-800">{error}</p>}
      <button type="submit" disabled={busy} className="w-full py-2.5 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 rounded-lg">
        {busy ? 'One moment…' : 'Continue'}
      </button>
      <button type="button" onClick={() => signOut()} className="block mx-auto text-xs font-semibold text-slate-500 hover:text-slate-900">
        Sign out
      </button>
    </form>
  );
};

// On the Team page: people asking to join. Colleagues asking for a business account at the company (only its owner
// approves those), and job seekers asking to join its team (they stay candidate accounts, with no hiring)
export const TeamRequests: React.FC<{
  company: Company;
  // The owner: colleagues' business-account requests are theirs to answer
  colleagues: boolean;
  teamRequests: TeamMember[];
  onTeamDecision: (member: TeamMember, accept: boolean) => void;
}> = ({ company, colleagues, teamRequests, onTeamDecision }) => {
  const [requests, setRequests] = useState<MemberRequest[]>([]);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => (colleagues ? watchMemberRequests(company.id, setRequests) : undefined), [company.id, colleagues]);
  const plan = usePlan();
  const seatsUsed = 1 + requests.filter((r) => r.status === 'active').length;
  const approve = (uid: string) => {
    if (plan.status.billing && seatsUsed >= plan.info.seats)
      return plan.upgrade(
        `Your ${plan.info.name} plan has ${plan.info.seats} seat${plan.info.seats === 1 ? '' : 's'}, and ${seatsUsed === 1 ? 'yours is' : 'all are'} in use. Upgrade to add colleagues.`
      );
    decideMember(company.id, uid, true).catch((err) => setError(accountError(err)));
  };
  type Row = { key: string; name: string; email?: string; at?: Date; kind: 'business' | 'team'; yes: () => void; no: () => void };
  const pending: Row[] = [
    ...requests
      .filter((r) => r.status === 'pending-approval')
      .map((r): Row => ({
        key: `c:${r.uid}`,
        name: r.name,
        email: r.email,
        at: r.requestedAt?.toDate?.(),
        kind: 'business',
        yes: () => approve(r.uid),
        no: () => decideMember(company.id, r.uid, false).catch((err) => setError(accountError(err))),
      })),
    ...teamRequests.map((m): Row => ({ key: `t:${m.id}`, name: m.name, at: new Date(m.invitedAt), kind: 'team', yes: () => onTeamDecision(m, true), no: () => onTeamDecision(m, false) })),
  ];
  const initials = (name: string) =>
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]!.toUpperCase())
      .join('') || '?';
  const asked = (r: Row) => {
    const at = r.at;
    if (!at || isNaN(at.getTime())) return 'Asked to join';
    const mins = Math.round((Date.now() - at.getTime()) / 60000);
    if (mins < 1) return 'Asked just now';
    if (mins < 60) return `Asked ${mins} min ago`;
    if (mins < 1440) return `Asked ${Math.round(mins / 60)} h ago`;
    return `Asked ${at.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}`;
  };
  return (
    <section className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
      <div className="h-1" style={{ background: 'linear-gradient(90deg, #4f46e5 0%, #7c3aed 60%, #c026d3 100%)' }} />
      <div className="px-5 pt-4 pb-3 flex items-center gap-3">
        <span className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 grid place-items-center shrink-0">
          <UserPlus className="w-4 h-4" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            Requests to join
            <span className="min-w-[1.25rem] h-5 px-1.5 rounded-full bg-rose-500 text-white text-[11px] font-semibold grid place-items-center tabular-nums">{pending.length}</span>
          </h2>
          <p className="text-xs text-slate-500">
            {pending.length === 1 ? 'Someone wants' : `${pending.length} people want`} to join {company.name}. A business account takes a seat; a job seeker joins your team for work and training, without hiring.
          </p>
        </div>
      </div>
      <ul className="divide-y divide-slate-100 border-t border-slate-100">
        {pending.map((r) => (
          <li key={r.key} className="px-5 py-3 flex flex-wrap items-center gap-3">
            <span className="w-9 h-9 rounded-full bg-gradient-to-br from-indigo-500 to-violet-600 text-white text-xs font-bold grid place-items-center shrink-0">{initials(r.name)}</span>
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-2 min-w-0">
                <span className="text-sm font-semibold text-slate-900 truncate">{r.name}</span>
                <span className={`shrink-0 px-1.5 py-px rounded border text-[10px] font-semibold ${r.kind === 'business' ? 'bg-violet-50 text-violet-700 border-violet-200' : 'bg-emerald-50 text-emerald-700 border-emerald-200'}`}>
                  {r.kind === 'business' ? 'Business account' : 'Team member'}
                </span>
              </span>
              <span className="block text-xs text-slate-500 truncate">
                {r.email ? `${r.email} · ` : ''}
                {asked(r)}
              </span>
            </span>
            <span className="flex items-center gap-2 ml-auto">
              <button
                onClick={r.no}
                className="h-9 px-4 rounded-full text-sm font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-100"
              >
                Decline
              </button>
              <button onClick={r.yes} className="h-9 px-4 rounded-full text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 inline-flex items-center gap-1.5 shadow-sm">
                <CheckCircle2 className="w-4 h-4" />
                Approve
              </button>
            </span>
          </li>
        ))}
      </ul>
      {error && <p className="px-5 pb-3 text-xs text-rose-700">{error}</p>}
    </section>
  );
};

// Shown to the Corprax team: companies that signed up without a work email
export const CompanyReview: React.FC = () => {
  const [queue, setQueue] = useState<Company[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = () => companiesInReview().then(setQueue).catch((err) => setError(accountError(err)));
  useEffect(() => {
    load();
  }, []);
  if (!queue || queue.length === 0) return null;
  const decide = (c: Company, approve: boolean) =>
    decideCompany(c, approve, () => window.prompt(`What is the company called? ${c.ownerName} didn't give its name at sign-up.`))
      .then(load)
      .catch((err) => setError(accountError(err)));
  return (
    <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-6">
      <div className="p-4 bg-indigo-50 border border-slate-200 rounded-xl space-y-3">
        <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
          <ShieldCheck className="w-4 h-4 text-indigo-600" />
          {queue.length === 1 ? '1 company' : `${queue.length} companies`} to check: signed up without a work email
        </h2>
        <ul className="divide-y divide-slate-200">
          {queue.map((c) => (
            <li key={c.id} className="py-2 flex flex-wrap items-center justify-between gap-2 text-sm">
              <span className="min-w-0">
                <span className="font-semibold text-slate-900">{c.name || 'Company name not given'}</span>
                {c.website && (
                  <a href={/^https?:/.test(c.website) ? c.website : `https://${c.website}`} target="_blank" rel="noreferrer noopener" className="ml-2 text-indigo-700 hover:underline">
                    {c.website}
                  </a>
                )}
                <span className="block text-xs text-slate-600">
                  {c.ownerName} &middot; {c.ownerEmail}
                </span>
              </span>
              <span className="flex gap-2">
                <button onClick={() => decide(c, true)} className="px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-700 rounded-lg flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Approve
                </button>
                <button onClick={() => decide(c, false)} className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg">
                  Reject
                </button>
              </span>
            </li>
          ))}
        </ul>
        {error && <p className="text-xs text-slate-800">{error}</p>}
      </div>
    </section>
  );
};
