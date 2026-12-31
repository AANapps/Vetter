import { FOCUS_SECTOR, industryInSector } from '../lib/sectors';
import { WORK_OPEN } from '../lib/features';
import { ROLE_GROUPS, ROLE_SECTIONS } from '../lib/testRoles';
import { clearAccountType, rememberAccountType, rememberJoining, rememberSignUpRole } from '../lib/signUpRole';
import { SectorSelect } from './SectorPicker';
import type { SectorId } from '../lib/sectors';
import React, { useEffect, useRef, useState } from 'react';
import { CompanyJoinPicker, CompanyModeSwitch, JoinChoice, SameNameNotice, useInvite } from './CompanyJoinPicker';
import { AlertCircle, Briefcase, Search, X } from 'lucide-react';
import { DoneMark } from './icons';
import { CHECK_JUNK, accountError, continueWithGoogle, createAccount, resetPassword, signIn, signUp } from '../lib/accounts';
import { PASSWORD_HELP, passwordOk } from '../lib/password';
import { PasswordChecks } from './PasswordChecks';
import { domainOf, domainsMatch, isFreeEmail } from '../lib/emailDomains';

export type AuthMode = 'sign-in' | 'sign-up' | 'reset';

interface AuthDialogProps {
  initialMode: AuthMode;
  // Shown above the form when an action needs an account, e.g. "Sign in to take this test"
  reason?: string;
  // Which kind of account sign-up starts on; companies coming from the pricing page start as a company
  initialRole?: 'candidate' | 'recruiter';
  onClose: () => void;
}

// What was typed when the pop-up was closed, put back when it opens again; never the password, and gone with the tab
let typed: { name: string; email: string; companyName: string; website: string; role: 'candidate' | 'recruiter'; jobWanted: string } | null = null;

const inputClass =
  'w-full px-3 py-2.5 bg-white border border-slate-300 rounded-lg text-sm text-slate-900 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100';

// Signing in, creating an account (as a candidate or a company) and resetting a password
export const AuthDialog: React.FC<AuthDialogProps> = ({ initialMode, reason, initialRole, onClose: closeDialog }) => {
  // Signed in or signed up: nothing left to keep
  const onClose = () => ((typed = null), closeDialog());
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [role, setRole] = useState<'candidate' | 'recruiter'>(initialRole ?? typed?.role ?? 'candidate');
  const [name, setName] = useState(typed?.name ?? '');
  const [email, setEmail] = useState(typed?.email ?? '');
  const [password, setPassword] = useState('');
  const [companyName, setCompanyName] = useState(typed?.companyName ?? '');
  // Joining a company already on Corprax instead of setting one up
  const [joining, setJoining] = useState(false);
  const [joinCompany, setJoinCompany] = useState<JoinChoice>(null);
  useInvite(setJoining, setJoinCompany);
  const [website, setWebsite] = useState(typed?.website ?? '');
  const [noWorkEmail, setNoWorkEmail] = useState(false);
  // Pre-filled from the public workflow demo's "Map my workflow", if the visitor came from there
  const [about, setAbout] = useState(() => {
    try {
      return sessionStorage.getItem('corprax.workflowDraft') ?? '';
    } catch {
      return '';
    }
  });
  const [sector, setSector] = useState<SectorId | ''>(FOCUS_SECTOR ?? '');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // The job a candidate is after: Home, their feed and the Tests page start from it
  const [jobWanted, setJobWanted] = useState(typed?.jobWanted ?? '');
  // A new candidate account made with Google before they picked a job: asked for it next, before the dialog closes
  const [askJob, setAskJob] = useState(false);

  // Closed by hand: what they typed stays for when they come back
  const leave = () => {
    typed = { name, email, companyName, website, role, jobWanted };
    closeDialog();
  };
  const latestLeave = useRef(leave);
  latestLeave.current = leave;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && latestLeave.current();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const freeEmail = role === 'recruiter' && email.includes('@') && isFreeEmail(email);
  const siteMismatch = role === 'recruiter' && !freeEmail && email.includes('@') && website.trim() !== '' && !domainsMatch(domainOf(email), website);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (mode === 'sign-up' && role === 'recruiter' && joining && !joinCompany) {
      setError('Pick your company from the list, or set up a new company.');
      return;
    }
    if (mode === 'sign-up' && role === 'recruiter' && !joining && freeEmail && !noWorkEmail) {
      setError('Use your work email so we can match you to your company, or tick the box below if you don’t have one.');
      return;
    }
    if (mode === 'sign-up' && !passwordOk(password)) {
      setError(PASSWORD_HELP);
      document.getElementById('auth-password')?.focus();
      return;
    }
    setBusy(true);
    try {
      if (mode === 'sign-in') {
        await signIn(email, password);
        onClose();
      } else if (mode === 'reset') {
        await resetPassword(email);
        setNotice(`If there's an account for ${email}, a link to reset the password is on its way. ${CHECK_JUNK}`);
      } else {
        await signUp({
          role,
          name,
          email,
          password,
          ...(role === 'recruiter' && { company: joining && joinCompany ? { name: joinCompany.name, website: '', noWorkEmail: false, joinCompanyId: joinCompany.id } : { name: companyName.trim(), website: website.trim(), noWorkEmail: noWorkEmail || freeEmail, ...(sector && { sector }), ...(about.trim() && { about: about.trim().slice(0, 4000) }) } }),
        });
        if (role === 'candidate' && jobWanted) rememberSignUpRole(jobWanted);
        onClose();
      }
    } catch (err) {
      setError(accountError(err));
    } finally {
      setBusy(false);
    }
  };

  // Google: an existing account just signs in. A new one is created from what's been filled in here, or, if that
  // isn't enough, finished on the next screen
  const google = async () => {
    setError(null);
    setBusy(true);
    // The sign-up buttons already said which kind of account: remembered so the finishing screen doesn't ask again
    if (mode === 'sign-up' || initialRole) rememberAccountType(mode === 'sign-up' ? role : initialRole!);
    else clearAccountType();
    rememberJoining(mode === 'sign-up' && role === 'recruiter' && joining, joinCompany);
    try {
      const { user, hasAccount } = await continueWithGoogle();
      const enough = role === 'candidate' || (joining ? !!joinCompany : companyName.trim() !== '' && sector !== '');
      if (!hasAccount && mode === 'sign-up' && enough) {
        await createAccount(user, {
          role,
          name: name.trim() || user.displayName || user.email!.split('@')[0],
          ...(role === 'recruiter' && { company: joining && joinCompany ? { name: joinCompany.name, website: '', noWorkEmail: false, joinCompanyId: joinCompany.id } : { name: companyName.trim(), website: website.trim(), noWorkEmail: isFreeEmail(user.email ?? ''), ...(sector && { sector }), ...(about.trim() && { about: about.trim().slice(0, 4000) }) } }),
        });
        if (role === 'candidate' && jobWanted) rememberSignUpRole(jobWanted);
        if (role === 'candidate' && !jobWanted) {
          setAskJob(true);
          return;
        }
      }
      onClose();
    } catch (err) {
      setError(accountError(err));
    } finally {
      setBusy(false);
    }
  };

  // From the header's Job seekers / Companies buttons, sign-in says which
  const title = mode === 'sign-in' ? (initialRole === 'recruiter' ? 'Log in as a company' : initialRole === 'candidate' ? 'Log in as a job seeker' : 'Log in to Corprax') : mode === 'reset' ? 'Reset your password' : 'Create your Corprax account';

  const jobSelect = (
    <select id="auth-job" value={jobWanted} onChange={(e) => setJobWanted(e.target.value)} className={inputClass}>
      <option value="">Not sure yet</option>
      {ROLE_GROUPS.filter((g) => !FOCUS_SECTOR || industryInSector(FOCUS_SECTOR)(g.industry)).map((g) => {
        const roles = g.roles.filter((r) => ROLE_SECTIONS[r]?.length);
        return roles.length ? (
          <optgroup key={g.industry} label={g.industry}>
            {roles.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </optgroup>
        ) : null;
      })}
    </select>
  );

  // After Google made the account: the one question left
  if (askJob)
    return (
      <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-slate-900/60 backdrop-blur-sm">
        <div role="dialog" aria-modal="true" aria-label="What job are you after?" className="bg-white sm:rounded-2xl rounded-t-2xl max-w-md w-full shadow-2xl p-6 space-y-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Your account is ready</h2>
            <p className="text-xs text-slate-500 mt-0.5">One question, so we can start you in the right place.</p>
          </div>
          <div>
            <label htmlFor="auth-job" className="block text-xs font-semibold text-slate-700 mb-1">
              What job are you after?
            </label>
            {jobSelect}
            <p className="text-[11px] text-slate-500 mt-1">We'll show you the tests and jobs for it first. You can change it any time.</p>
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => {
                if (jobWanted) {
                  // Kept for when their profile loads, and sent now in case it already has
                  rememberSignUpRole(jobWanted);
                  window.dispatchEvent(new CustomEvent('praxa-path-change', { detail: jobWanted }));
                }
                onClose();
              }}
              className="flex-1 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold"
            >
              Continue
            </button>
            <button onClick={onClose} className="px-4 py-2.5 rounded-lg text-sm font-semibold text-slate-600 hover:text-slate-900">
              Skip
            </button>
          </div>
        </div>
      </div>
    );

  // A click outside doesn't close it: only the X or Escape (user, 2026-12-30)
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-slate-900/60 backdrop-blur-sm">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="bg-white sm:rounded-2xl rounded-t-2xl max-w-md w-full max-h-[calc(100vh-2rem)] overflow-y-auto shadow-2xl"
      >
        <div className="px-6 pt-5 pb-4 flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">{title}</h2>
            {reason && <p className="text-xs text-slate-500 mt-0.5">{reason}</p>}
          </div>
          <button onClick={leave} aria-label="Close" className="p-1 text-slate-400 hover:text-slate-700">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={submit} className="px-6 pb-6 space-y-4">
          {/* Log in or sign up, side by side, so it's always clear which this is */}
          {mode !== 'reset' && (
            <div role="tablist" aria-label="Log in or sign up" className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-xl">
              {(
                [
                  ['sign-in', 'Log in'],
                  ['sign-up', 'Sign up'],
                ] as const
              ).map(([m, label]) => (
                <button
                  key={m}
                  type="button"
                  role="tab"
                  aria-selected={mode === m}
                  onClick={() => setMode(m)}
                  className={`py-2 rounded-lg text-sm font-semibold transition-colors ${mode === m ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-800'}`}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
          {mode !== 'reset' && (
            <>
              <button
                type="button"
                onClick={google}
                disabled={busy}
                className="w-full py-2.5 text-sm font-semibold text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-50 rounded-lg flex items-center justify-center gap-2.5"
              >
                <GoogleMark />
                Continue with Google
              </button>
              <div className="flex items-center gap-3 text-[11px] text-slate-400">
                <span className="h-px flex-1 bg-slate-200" />
                or with email
                <span className="h-px flex-1 bg-slate-200" />
              </div>
            </>
          )}
          {mode === 'sign-up' && (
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

          {mode === 'sign-up' && (
            <div>
              <label htmlFor="auth-name" className="block text-xs font-semibold text-slate-700 mb-1">
                Your name
              </label>
              <input id="auth-name" required value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" className={inputClass} />
            </div>
          )}

          {mode === 'sign-up' && role === 'candidate' && (
            <div>
              <label htmlFor="auth-job" className="block text-xs font-semibold text-slate-700 mb-1">
                What job are you after?
              </label>
              {jobSelect}
              <p className="text-[11px] text-slate-500 mt-1">We'll show you the tests and jobs for it first. You can change it any time.</p>
            </div>
          )}

          <div>
            <label htmlFor="auth-email" className="block text-xs font-semibold text-slate-700 mb-1">
              {mode === 'sign-up' && role === 'recruiter' ? 'Work email' : 'Email'}
            </label>
            <input
              id="auth-email"
              type="email"
              required
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                setNoWorkEmail(false);
              }}
              autoComplete="email"
              placeholder={mode === 'sign-up' && role === 'recruiter' ? 'you@yourcompany.com' : ''}
              className={inputClass}
            />
            {mode === 'sign-up' && role === 'recruiter' && !freeEmail && (
              <p className="text-[11px] text-slate-500 mt-1">Colleagues with the same work email domain join your company once you approve them.</p>
            )}
          </div>

          {mode !== 'reset' && (
            <div>
              <div className="flex items-baseline justify-between">
                <label htmlFor="auth-password" className="block text-xs font-semibold text-slate-700 mb-1">
                  Password
                </label>
                {mode === 'sign-in' && (
                  <button type="button" onClick={() => setMode('reset')} className="text-[11px] font-semibold text-indigo-700 hover:underline">
                    Forgot it?
                  </button>
                )}
              </div>
              <input
                id="auth-password"
                type="password"
                required
                aria-describedby={mode === 'sign-up' ? 'auth-password-checks' : undefined}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete={mode === 'sign-up' ? 'new-password' : 'current-password'}
                className={inputClass}
              />
              {mode === 'sign-up' && <PasswordChecks id="auth-password-checks" password={password} className="mt-2" />}
            </div>
          )}

          {mode === 'sign-up' && role === 'recruiter' && (
            <div className="p-4 bg-slate-50 rounded-xl space-y-3">
              <CompanyModeSwitch joining={joining} onChange={setJoining} />
              {joining ? (
                <CompanyJoinPicker id="auth-join" value={joinCompany} onChange={setJoinCompany} inputClass={inputClass} />
              ) : (
              <>
              <div>
                <label htmlFor="auth-company" className="block text-xs font-semibold text-slate-700 mb-1">
                  Company name
                </label>
                <input id="auth-company" required value={companyName} onChange={(e) => setCompanyName(e.target.value)} autoComplete="organization" className={inputClass} />
            <SameNameNotice name={companyName} onJoin={(c) => { setJoining(true); setJoinCompany(c); }} />
              </div>
              <div>
                <label htmlFor="auth-website" className="block text-xs font-semibold text-slate-700 mb-1">
                  Company website
                </label>
                <input id="auth-website" value={website} onChange={(e) => setWebsite(e.target.value)} placeholder="yourcompany.com" autoComplete="url" className={inputClass} />
                {siteMismatch && (
                  <p className="text-[11px] text-slate-800 mt-1">Your email domain doesn't match this website. Check both; it helps candidates trust your jobs.</p>
                )}
              </div>
              {!FOCUS_SECTOR && (
<div>
                <label htmlFor="auth-sector" className="block text-xs font-semibold text-slate-700 mb-1">
                  Sector you hire in
                </label>
                <SectorSelect id="auth-sector" required value={sector} onChange={setSector} className={inputClass} />
                <p className="text-[11px] text-slate-500 mt-1">Your jobs are listed under it for candidates. You can change it later, and for each job.</p>
              </div>
)}
              {/* Drafts the Company Map: asked again when Work opens */}
              {WORK_OPEN && (
              <div>
                <label htmlFor="auth-about" className="block text-xs font-semibold text-slate-700 mb-1">
                  Tell us about your company <span className="font-normal text-slate-500">(optional)</span>
                </label>
                <textarea
                  id="auth-about"
                  rows={3}
                  value={about}
                  onChange={(e) => setAbout(e.target.value)}
                  placeholder="Your teams, the tools you use (e.g. Outlook, monday.com, HubSpot) and how work gets done. Corprax drafts your company map from this."
                  className={`${inputClass} h-auto py-2`}
                />
              </div>
              )}
              {freeEmail && (
                <label className="flex items-start gap-2 text-xs text-slate-700 cursor-pointer">
                  <input type="checkbox" checked={noWorkEmail} onChange={(e) => setNoWorkEmail(e.target.checked)} className="mt-0.5 accent-indigo-600" />
                  <span>
                    I don't have a work email. <span className="text-slate-500">Colleagues join by your invite link instead of their email domain.</span>
                  </span>
                </label>
              )}
              </>
              )}
            </div>
          )}

          {error && (
            <p className="text-xs font-semibold text-slate-800 flex items-start gap-1.5">
              <AlertCircle className="w-4 h-4 shrink-0" />
              {error}
            </p>
          )}
          {notice && (
            <p className="text-xs text-emerald-800 flex items-start gap-1.5">
              <DoneMark className="w-4 h-4 shrink-0 text-emerald-600" />
              {notice}
            </p>
          )}

          <button type="submit" disabled={busy} className="w-full py-2.5 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 rounded-lg">
            {busy ? 'One moment…' : mode === 'sign-in' ? 'Sign in' : mode === 'reset' ? 'Send reset link' : 'Create account'}
          </button>
          {mode !== 'reset' && (
            <p className="text-[11px] text-slate-500 text-center">
              By continuing you agree to Corprax's{' '}
              <a href="/terms/" target="_blank" rel="noopener" className="underline hover:text-slate-900">terms</a> and{' '}
              <a href="/privacy/" target="_blank" rel="noopener" className="underline hover:text-slate-900">privacy policy</a>
              {mode === 'sign-up' && (
                <>
                  , and companies to the{' '}
                  <a href="/candidate-data/" target="_blank" rel="noopener" className="underline hover:text-slate-900">candidate data terms</a>
                </>
              )}
              .
            </p>
          )}

          <p className="text-xs text-slate-500 text-center">
            {mode === 'sign-up' ? (
              <>
                Already on Corprax?{' '}
                <button type="button" onClick={() => setMode('sign-in')} className="font-semibold text-indigo-700 hover:underline">
                  Sign in
                </button>
              </>
            ) : (
              <>
                New to Corprax?{' '}
                <button type="button" onClick={() => setMode('sign-up')} className="font-semibold text-indigo-700 hover:underline">
                  Create an account
                </button>
              </>
            )}
          </p>
        </form>
      </div>
    </div>
  );
};

// Google's "G", in its colours
export const GoogleMark: React.FC = () => (
  <svg viewBox="0 0 48 48" className="w-4.5 h-4.5" aria-hidden="true">
    <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.6 5.4 2.7 13.3l7.9 6.1C12.5 13.6 17.8 9.5 24 9.5z" />
    <path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.7 6c4.5-4.2 6.9-10.3 6.9-17.7z" />
    <path fill="#FBBC05" d="M10.6 28.6c-.5-1.4-.8-3-.8-4.6s.3-3.2.8-4.6l-7.9-6.1C1 16.6 0 20.2 0 24s1 7.4 2.7 10.7l7.9-6.1z" />
    <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.7-6c-2.2 1.5-5 2.3-8.2 2.3-6.2 0-11.5-4.1-13.4-9.9l-7.9 6.1C6.6 42.6 14.6 48 24 48z" />
  </svg>
);

