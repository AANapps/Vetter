import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Briefcase, Building2, Camera, Check, ChevronRight, Coins, Eye, EyeOff, FileUp, GraduationCap, MapPin, MailCheck, Settings, ShieldCheck, UserRound, X } from 'lucide-react';
import { DoneMark } from './icons';
import { FOCUS_SECTOR, industryInSector } from '../lib/sectors';
import { ROLE_GROUPS, ROLE_SECTIONS } from '../lib/testRoles';
import { EmailAuthProvider, reauthenticateWithCredential, sendPasswordResetEmail, updatePassword, verifyBeforeUpdateEmail } from 'firebase/auth';
import { auth, firebaseEnabled } from '../lib/firebase';
import { confirmItsYou, hasPassword, isGoogleSignIn } from '../lib/accountDeletion';
import { CHECK_JUNK, accountError } from '../lib/accounts';
import { imageFromFile, isRealImage } from '../lib/imageUpload';
import { Business } from '../types';
import { BusinessInfo, BusinessInfoEditor } from './BusinessInfoEditor';
import { SaveButton, useSave } from './SaveButton';
import { CreditsPanel, usedThisMonth } from './CreditsDialog';
import { NotCharged } from './CreditMeter';
import { Credit, UsageEntry, loadCredit, loadUsage } from '../lib/aiRequest';
import { creditsText } from '../../server/plans';

/**
 * Settings (user, 2026-12-17): two tabs. Profile (photo, name, profession, the job they're after, about, and links to
 * the rest of the CV), opened by the one pencil on their profile; Account (email, password, delete account), opened by
 * Account settings in the top-right menu. Company owners also get a Company tab: every company detail (2026-12-19).
 * Business accounts also get Credits: the AI credit balance, buying more, and what it went on (2026-12-22).
 */

export type SettingsTab = 'profile' | 'account' | 'company' | 'credits';
// The parts of the CV edited in their own editors, opened from the Profile tab
export type ProfilePart = 'experience' | 'education' | 'studies' | 'cv';
type Note = { ok: boolean; text: string } | null;

const label = 'block text-xs font-semibold text-slate-700 mb-1.5';
const field = 'w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-1 focus:ring-indigo-500 placeholder:text-slate-400';
const primary = 'h-9 px-4 rounded-lg text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 disabled:cursor-not-allowed';
const secondary = 'h-9 px-3 rounded-lg text-sm font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed';

const Message: React.FC<{ note: Note }> = ({ note }) =>
  note ? (
    <p role="status" className={`flex items-start gap-1.5 text-xs ${note.ok ? 'text-emerald-700' : 'text-rose-700'}`}>
      {note.ok ? <DoneMark className="w-3.5 h-3.5 shrink-0" /> : <AlertTriangle className="w-3.5 h-3.5 shrink-0" />}
      {note.text}
    </p>
  ) : null;

// A password box with show and hide
const Secret: React.FC<{ id: string; value: string; onChange: (v: string) => void; autoComplete: string; placeholder?: string }> = ({ id, value, onChange, autoComplete, placeholder }) => {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <input id={id} type={show ? 'text' : 'password'} autoComplete={autoComplete} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className={`${field} pr-10`} />
      <button type="button" onClick={() => setShow((v) => !v)} aria-label={show ? 'Hide password' : 'Show password'} className="absolute right-1 top-1/2 -translate-y-1/2 w-7 h-7 grid place-items-center rounded-md text-slate-400 hover:text-slate-700">
        {show ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
      </button>
    </div>
  );
};

const Header: React.FC<{ title: string; sub: string }> = ({ title, sub }) => (
  <div className="mb-4">
    <h3 className="text-base font-bold text-slate-900">{title}</h3>
    <p className="text-xs text-slate-500">{sub}</p>
  </div>
);

// Settings → Credits: the balance, the packs to buy and what the credit went on
const CreditsSection: React.FC = () => {
  const [credit, setCredit] = useState<Credit | null>(null);
  const [usage, setUsage] = useState<UsageEntry[] | null>(null);
  useEffect(() => {
    loadCredit().then(setCredit);
    loadUsage().then(setUsage);
  }, []);
  const planUsed = credit?.allowance ? Math.min(credit.allowance, credit.allowance - (credit.included ?? 0)) : 0;
  return (
    <>
      <Header title="Credits" sub="AI credits for building tests, simulations, training and chatting with Corprax’s AI." />
      {!credit ? (
        <p className="text-sm text-slate-400">Checking your credits…</p>
      ) : !credit.billing ? (
        <NotCharged />
      ) : credit.error ? (
        <p className="text-sm text-rose-700">{credit.error}</p>
      ) : (
        <>
          <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-2">
            <dl className="grid grid-cols-2 gap-3">
              <div>
                <dt className="text-sm text-slate-600">Credits left</dt>
                <dd className="text-2xl font-bold text-slate-900 tabular-nums">{Math.round(credit.balance ?? 0).toLocaleString('en-GB')}</dd>
              </div>
              <div>
                <dt className="text-sm text-slate-600">Credits used this month</dt>
                <dd className="text-2xl font-bold text-slate-900 tabular-nums">{usage ? Math.round(usedThisMonth(usage)).toLocaleString('en-GB') : '–'}</dd>
              </div>
            </dl>
            {!!credit.allowance && (
              <div>
                <div className="h-2 rounded-full bg-slate-200 overflow-hidden" role="meter" aria-label="Plan credits used" aria-valuemin={0} aria-valuemax={credit.allowance} aria-valuenow={planUsed}>
                  <span className="block h-full rounded-full bg-indigo-600" style={{ width: `${(planUsed / credit.allowance) * 100}%` }} />
                </div>
                <p className="mt-1 text-xs text-slate-500 tabular-nums">
                  {Math.round(planUsed).toLocaleString('en-GB')} of your plan’s {creditsText(credit.allowance)} used
                </p>
              </div>
            )}
            {credit.included !== undefined && (
              <dl className="pt-2 border-t border-slate-200 space-y-1 text-sm text-slate-600">
                <div className="flex items-baseline justify-between gap-3">
                  <dt>
                    Left from your plan
                    {credit.resets && <span className="text-slate-500">, resets {new Date(credit.resets).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}</span>}
                  </dt>
                  <dd className="tabular-nums">{creditsText(credit.included)}</dd>
                </div>
                <div className="flex items-baseline justify-between gap-3">
                  <dt>Bought, never expire</dt>
                  <dd className="tabular-nums">{creditsText(credit.credit ?? 0)}</dd>
                </div>
              </dl>
            )}
          </div>
          <CreditsPanel credit={credit} onUpdated={setCredit} flush />
        </>
      )}
    </>
  );
};

export type Organisation = { id: string; name: string; detail: string; onLeave?: () => Promise<unknown>; blocked?: string };

// One company they're part of, with Leave asked twice
const OrganisationRow: React.FC<{ org: Organisation }> = ({ org }) => {
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <li className="p-3 rounded-lg border border-slate-200 space-y-2">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-slate-900 truncate">{org.name}</p>
          <p className="text-xs text-slate-600">{org.blocked ?? org.detail}</p>
        </div>
        {org.onLeave && !org.blocked && !asking && (
          <button type="button" onClick={() => setAsking(true)} className="shrink-0 px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50">
            Leave
          </button>
        )}
      </div>
      {asking && (
        <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 space-y-2">
          <p className="text-xs text-rose-900">
            Leave {org.name}? You lose access to its Work straight away and it can't send you work any more. What you did there stays with the company. To come back, ask to join again.
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setBusy(true);
                setError(null);
                org.onLeave!()
                  .then(() => setAsking(false))
                  .catch((err) => setError(accountError(err)))
                  .finally(() => setBusy(false));
              }}
              className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-xs font-semibold text-white"
            >
              {busy ? 'Leaving…' : `Leave ${org.name}`}
            </button>
            <button type="button" onClick={() => setAsking(false)} className="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 hover:bg-white">
              Cancel
            </button>
          </div>
        </div>
      )}
      {error && <p className="text-xs text-rose-700">{error}</p>}
    </li>
  );
};

export const AccountSettings: React.FC<{
  name: string;
  email: string;
  avatar: string;
  // The headline under their name (candidates); left out where there's none to edit
  profession?: string;
  onRename: (name: string) => void;
  onProfession?: (title: string) => void;
  onPhoto: (photo: string | null) => void;
  onDelete?: () => void;
  onClose: () => void;
  tab?: SettingsTab;
  // Candidates: the job they're after, their About, and the rest of their CV
  targetRole?: string;
  onTargetRole?: (role: string) => void;
  bio?: string;
  onBio?: (bio: string) => void;
  onEditPart?: (part: ProfilePart) => void;
  // What kind of account this is, said plainly: a business account stays one; a job seeker can be on company teams
  accountKind?: { title: string; detail: string };
  // The companies they're part of, each with Leave (user, 2026-12-18); blocked says why they can't (the owner)
  organisations?: Organisation[];
  // The company owner (and the Corprax team): the Company tab, to edit the company's details
  company?: { business: Business; onSave: (info: BusinessInfo) => void };
  // Business accounts: the Credits tab, to see and buy AI credit
  credits?: boolean;
}> = ({ credits, company, organisations, accountKind, name, email, avatar, profession, onRename, onProfession, onPhoto, onDelete, onClose, tab, targetRole, onTargetRole, bio, onBio, onEditPart }) => {
  const user = firebaseEnabled ? auth().currentUser : null;
  const usesPassword = !!user && hasPassword(user);
  const usesGoogle = !!user && isGoogleSignIn(user);
  const [section, setSection] = useState<SettingsTab>((tab === 'company' && !company) || (tab === 'credits' && !credits) ? 'account' : (tab ?? 'account'));
  const [confirmDelete, setConfirmDelete] = useState(false);

  // Profile
  const [newName, setNewName] = useState(name);
  const [newTitle, setNewTitle] = useState(profession ?? '');
  const [newRole, setNewRole] = useState(targetRole ?? '');
  const [newBio, setNewBio] = useState(bio ?? '');
  const [profileNote, setProfileNote] = useState<Note>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const profileChanged =
    (newName.trim() && newName.trim() !== name) ||
    (onProfession && newTitle.trim() !== (profession ?? '').trim()) ||
    (onTargetRole && newRole !== (targetRole ?? '')) ||
    (onBio && newBio.trim() !== (bio ?? '').trim());
  const profileSave = useSave();
  const saveProfile = () => {
    if (!newName.trim()) return setProfileNote({ ok: false, text: 'Your name can’t be blank.' });
    setProfileNote(null);
    // The spinner, then a tick on the button says it's saved
    profileSave.run(() => {
      if (newName.trim() !== name) onRename(newName);
      if (onProfession && newTitle.trim() !== (profession ?? '').trim()) onProfession(newTitle.trim());
      if (onTargetRole && newRole && newRole !== (targetRole ?? '')) onTargetRole(newRole);
      if (onBio && newBio.trim() !== (bio ?? '').trim()) onBio(newBio.trim());
    });
  };
  const companySave = useSave();

  // Email: new address, then password, then a link to confirm
  const [newEmail, setNewEmail] = useState('');
  const [emailPassword, setEmailPassword] = useState('');
  const [emailNote, setEmailNote] = useState<Note>(null);
  const [sentTo, setSentTo] = useState('');

  // Password
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');
  const [passNote, setPassNote] = useState<Note>(null);
  const [busy, setBusy] = useState<'' | 'reset'>('');
  const emailSave = useSave();
  const passSave = useSave();
  const rules = [
    { ok: next.length >= 8, text: 'At least 8 characters' },
    { ok: /[a-z]/i.test(next) && /\d/.test(next), text: 'Letters and numbers' },
    { ok: !!next && next !== current, text: 'Different from your current password' },
  ];
  const strength = !next ? 0 : Math.min(4, rules.filter((r) => r.ok).length + (next.length >= 12 && /[^a-z0-9]/i.test(next) ? 1 : 0));
  const strengthText = ['', 'Weak', 'Fair', 'Good', 'Strong'][strength];
  const strengthTone = ['bg-slate-200', 'bg-rose-500', 'bg-amber-500', 'bg-lime-500', 'bg-emerald-500'][strength];

  const changeEmail = async () => {
    const to = newEmail.trim();
    if (!user) return setEmailNote({ ok: false, text: 'Sign in to change your email.' });
    if (!/^\S+@\S+\.\S+$/.test(to)) return setEmailNote({ ok: false, text: 'Enter a valid email address.' });
    if (to.toLowerCase() === email.toLowerCase()) return setEmailNote({ ok: false, text: 'That’s already your email address.' });
    if (usesPassword && !emailPassword) return setEmailNote({ ok: false, text: 'Enter your password to confirm it’s you.' });
    setEmailNote(null);
    try {
      await emailSave.run(async () => {
        await confirmItsYou(emailPassword || undefined);
        // The address only changes once they click the link sent to it, so a typo can't lock them out
        await verifyBeforeUpdateEmail(user, to);
      });
      setSentTo(to);
      setNewEmail('');
      setEmailPassword('');
    } catch (err) {
      setEmailNote({ ok: false, text: accountError(err) });
    }
  };

  const changePassword = async () => {
    if (!user?.email) return;
    if (!current) return setPassNote({ ok: false, text: 'Enter your current password.' });
    if (!rules.every((r) => r.ok)) return setPassNote({ ok: false, text: 'Your new password doesn’t meet the requirements yet.' });
    if (next !== again) return setPassNote({ ok: false, text: 'The new passwords don’t match.' });
    setPassNote(null);
    try {
      await passSave.run(async () => {
        await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email!, current));
        await updatePassword(user, next);
      });
      setPassNote({ ok: true, text: 'Your password has been updated. Use it next time you sign in.' });
      setCurrent('');
      setNext('');
      setAgain('');
    } catch (err) {
      setPassNote({ ok: false, text: accountError(err) });
    }
  };

  const sendReset = async () => {
    if (!user?.email) return;
    setBusy('reset');
    try {
      await sendPasswordResetEmail(auth(), user.email);
      setPassNote({ ok: true, text: `We’ve emailed a reset link to ${user.email}. ${CHECK_JUNK}` });
    } catch (err) {
      setPassNote({ ok: false, text: accountError(err) });
    } finally {
      setBusy('');
    }
  };

  const nav: { id: SettingsTab; label: string; Icon: typeof UserRound }[] = [
    { id: 'profile', label: 'Profile', Icon: UserRound },
    { id: 'account', label: 'Account', Icon: ShieldCheck },
    ...(company ? [{ id: 'company' as const, label: 'Company', Icon: Building2 }] : []),
    ...(credits ? [{ id: 'credits' as const, label: 'Credits', Icon: Coins }] : []),
  ];

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="account-settings-title"
        className="w-full max-w-2xl h-[min(500px,calc(100dvh-2rem))] bg-white rounded-2xl shadow-2xl overflow-hidden flex flex-col sm:flex-row"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Sections */}
        <aside className="sm:w-44 shrink-0 bg-slate-50 border-b sm:border-b-0 sm:border-r border-slate-200 flex flex-col">
          <div className="px-4 pt-4 pb-3 flex items-center justify-between">
            <h2 id="account-settings-title" className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Settings className="w-4 h-4 text-slate-500" />
              Settings
            </h2>
            <button aria-label="Close" onClick={onClose} className="sm:hidden p-1 rounded text-slate-400 hover:text-slate-700">
              <X className="w-4 h-4" />
            </button>
          </div>
          <nav className="flex-1 flex sm:flex-col gap-0.5 px-2 pb-2 overflow-x-auto" aria-label="Settings">
            {nav.map(({ id, label: text, Icon }) => (
              <button
                key={id}
                onClick={() => setSection(id)}
                aria-current={section === id ? 'page' : undefined}
                className={`shrink-0 flex items-center gap-2 h-8 px-2.5 rounded-md text-[13px] font-medium ${section === id ? 'bg-slate-200/70 text-slate-900' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'}`}
              >
                <Icon className="w-3.5 h-3.5" />
                {text}
              </button>
            ))}
          </nav>
        </aside>

        {/* The section */}
        <div className="flex-1 min-w-0 flex flex-col">
          <div className="hidden sm:flex justify-end px-3 pt-3">
            <button aria-label="Close" onClick={onClose} className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100">
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto px-5 sm:px-6 pb-6 pt-3 sm:pt-0">
            {section === 'profile' && (
              <>
                <Header title="Profile" sub="How you appear to companies and other people on Corprax." />
                <div className="flex items-center gap-4 pb-4 mb-4 border-b border-slate-100">
                  <img src={avatar} alt="" className="w-14 h-14 rounded-full object-cover bg-slate-100" />
                  <div className="space-y-1">
                    <div className="flex flex-wrap gap-2">
                      <button onClick={() => fileRef.current?.click()} className={`${secondary} inline-flex items-center gap-1.5`}>
                        <Camera className="w-4 h-4" />
                        {isRealImage(avatar) ? 'Change photo' : 'Upload a photo'}
                      </button>
                      {isRealImage(avatar) && (
                        <button onClick={() => onPhoto(null)} className="h-9 px-2 rounded-lg text-sm font-medium text-slate-500 hover:text-rose-700">
                          Remove
                        </button>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500">A square photo of your face works best. JPG or PNG.</p>
                  </div>
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      e.target.value = '';
                      if (f) onPhoto(await imageFromFile(f, { size: 320, square: true }));
                    }}
                  />
                </div>
                <div className="space-y-4 max-w-sm">
                  <div>
                    <label className={label} htmlFor="settings-name">Full name</label>
                    <input id="settings-name" value={newName} onChange={(e) => setNewName(e.target.value)} className={field} maxLength={80} autoComplete="name" />
                  </div>
                  {onProfession && (
                    <div>
                      <label className={label} htmlFor="settings-title">Profession</label>
                      <input id="settings-title" value={newTitle} onChange={(e) => setNewTitle(e.target.value)} className={field} maxLength={100} placeholder="e.g. Data Analyst" autoComplete="organization-title" />
                      <p className="text-[11px] text-slate-500 mt-1.5">Shown under your name on your profile and leaderboards.</p>
                    </div>
                  )}
                  {onTargetRole && (
                    <div>
                      <label className={label} htmlFor="settings-role">Job you&rsquo;re after</label>
                      <select id="settings-role" value={newRole} onChange={(e) => setNewRole(e.target.value)} className={field}>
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
                      <p className="text-[11px] text-slate-500 mt-1.5">Your home page, tests and jobs start from it.</p>
                    </div>
                  )}
                  {onBio && (
                    <div>
                      <label className={label} htmlFor="settings-bio">About</label>
                      <textarea id="settings-bio" rows={4} value={newBio} onChange={(e) => setNewBio(e.target.value)} className={field} maxLength={2000} placeholder="A few lines about you and the work you want." />
                    </div>
                  )}
                  {onEditPart && (
                    <div className="pt-4 mt-2 border-t border-slate-100">
                      <p className={label}>The rest of your CV</p>
                      <div className="rounded-lg border border-slate-200 divide-y divide-slate-100">
                        {(
                          [
                            { part: 'experience', text: 'Experience', Icon: Briefcase },
                            { part: 'education', text: 'Education and certifications', Icon: GraduationCap },
                            { part: 'studies', text: 'Location, studies and years of experience', Icon: MapPin },
                            { part: 'cv', text: 'Fill in from your CV', Icon: FileUp },
                          ] as const
                        ).map(({ part, text, Icon }) => (
                          <button key={part} onClick={() => onEditPart(part)} className="w-full flex items-center gap-2.5 px-3 py-2.5 text-sm text-slate-700 hover:bg-slate-50 text-left">
                            <Icon className="w-4 h-4 text-slate-400" />
                            <span className="flex-1">{text}</span>
                            <ChevronRight className="w-4 h-4 text-slate-400" />
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </>
            )}

            {section === 'company' && company && (
              <>
                <Header title="Company" sub="Shown on your company page and on every job you post." />
                <BusinessInfoEditor key={company.business.id} embedded formId="settings-company-form" business={company.business} onSave={(info) => companySave.run(() => company.onSave(info))} onClose={onClose} />
              </>
            )}

            {section === 'credits' && credits && <CreditsSection />}

            {section === 'account' && (
              <>
                {accountKind && (
                  <div className="mb-6 p-3 rounded-lg border border-slate-200 bg-slate-50 flex items-start gap-2.5 max-w-sm">
                    <ShieldCheck className="w-4 h-4 text-indigo-600 mt-0.5 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900">{accountKind.title}</p>
                      <p className="text-xs text-slate-600">{accountKind.detail}</p>
                      <p className="text-[11px] text-slate-500 mt-1">
                        Signed in as <b className="font-semibold text-slate-700">{email}</b> with {usesGoogle && usesPassword ? 'Google or a password' : usesGoogle ? 'Google' : 'a password'}
                      </p>
                    </div>
                  </div>
                )}
                {organisations && organisations.length > 0 && (
                  <div className="mb-8">
                    <Header title="Your organisations" sub="The companies you're part of on Corprax." />
                    <ul className="max-w-sm space-y-2">
                      {organisations.map((o) => (
                        <OrganisationRow key={o.id} org={o} />
                      ))}
                    </ul>
                  </div>
                )}
                <Header title="Email address" sub="The address you sign in with and where we send updates." />
                <div className="max-w-sm space-y-4">
                  <div>
                    <span className={label}>Current email</span>
                    <div className="px-3 py-2 flex items-center justify-between gap-2 rounded-lg bg-slate-50 border border-slate-200 text-sm text-slate-800">
                      <span className="truncate">{email || 'No email'}</span>
                      {user?.emailVerified && (
                        <span className="shrink-0 inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                          <DoneMark className="w-3.5 h-3.5" />
                          Verified
                        </span>
                      )}
                    </div>
                  </div>
                  {usesGoogle && !usesPassword ? (
                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
                      You sign in with Google, so your email address is managed by your Google account.
                    </div>
                  ) : sentTo ? (
                    <div className="rounded-lg border border-slate-200 p-4 space-y-2">
                      <MailCheck className="w-5 h-5 text-indigo-600" />
                      <div>
                        <p className="text-sm font-semibold text-slate-900">Check your inbox</p>
                        <p className="text-xs text-slate-600 mt-1">
                          We&rsquo;ve sent a confirmation link to <b>{sentTo}</b>. Your email changes once you click it. Until then, keep signing in with {email}. {CHECK_JUNK}
                        </p>
                      </div>
                      <button onClick={() => setSentTo('')} className="text-sm font-semibold text-indigo-700 hover:underline">
                        Use a different address
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-4 border-t border-slate-100 pt-4">
                      <div>
                        <label className={label} htmlFor="settings-new-email">New email address</label>
                        <input id="settings-new-email" type="email" autoComplete="email" value={newEmail} onChange={(e) => setNewEmail(e.target.value)} className={field} placeholder="name@example.com" />
                      </div>
                      {usesPassword && (
                        <div>
                          <label className={label} htmlFor="settings-email-password">Current password</label>
                          <Secret id="settings-email-password" value={emailPassword} onChange={setEmailPassword} autoComplete="current-password" />
                          <p className="text-[11px] text-slate-500 mt-1.5">To keep your account safe, confirm it&rsquo;s you.</p>
                        </div>
                      )}
                      <Message note={emailNote} />
                    </div>
                  )}
                </div>
                <div className="mt-8 pt-6 border-t border-slate-100" />
                <Header title="Password" sub="Use a strong password you don’t use anywhere else." />
                {usesPassword ? (
                  <div className="max-w-sm space-y-4">
                    <div>
                      <label className={label} htmlFor="settings-current">Current password</label>
                      <Secret id="settings-current" value={current} onChange={setCurrent} autoComplete="current-password" />
                    </div>
                    <div>
                      <label className={label} htmlFor="settings-next">New password</label>
                      <Secret id="settings-next" value={next} onChange={setNext} autoComplete="new-password" />
                      {next && (
                        <div className="mt-2.5 space-y-2">
                          <div className="flex items-center gap-2">
                            <div className="flex-1 grid grid-cols-4 gap-1">
                              {[1, 2, 3, 4].map((i) => (
                                <span key={i} className={`h-1.5 rounded-full ${i <= strength ? strengthTone : 'bg-slate-200'}`} />
                              ))}
                            </div>
                            <span className="text-[11px] font-semibold text-slate-600 w-12 text-right">{strengthText}</span>
                          </div>
                          <ul className="space-y-1">
                            {rules.map((r) => (
                              <li key={r.text} className={`flex items-center gap-1.5 text-[12px] ${r.ok ? 'text-emerald-700' : 'text-slate-500'}`}>
                                {r.ok ? <Check className="w-3.5 h-3.5" strokeWidth={3} /> : <span className="w-3.5 h-3.5 grid place-items-center"><span className="w-1 h-1 rounded-full bg-slate-400" /></span>}
                                {r.text}
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                    <div>
                      <label className={label} htmlFor="settings-again">Confirm new password</label>
                      <Secret id="settings-again" value={again} onChange={setAgain} autoComplete="new-password" />
                      {again && next !== again && <p className="text-[12px] text-rose-700 mt-1.5">The passwords don&rsquo;t match.</p>}
                    </div>
                    <Message note={passNote} />
                    <div>
                      <button onClick={sendReset} disabled={busy === 'reset'} className="text-sm font-medium text-slate-500 hover:text-indigo-700">
                        {busy === 'reset' ? 'Sending…' : 'Forgot your password?'}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="max-w-sm rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
                    {user ? 'You sign in with Google, so there’s no Corprax password to manage. Your Google account’s security settings apply.' : 'Sign in to manage your password.'}
                  </div>
                )}
                {onDelete && (
                  <>
                <div className="mt-8 pt-6 border-t border-slate-100" />
                <Header title="Delete account" sub="Permanently delete your account and everything in it." />
                {!confirmDelete ? (
                  <button onClick={() => setConfirmDelete(true)} className="text-sm font-semibold text-rose-600 hover:text-rose-700">
                    Delete my account…
                  </button>
                ) : (
                <div className="max-w-sm rounded-lg border border-rose-200 p-4 space-y-3">
                  <ul className="text-xs text-slate-700 space-y-1.5 list-disc pl-5 marker:text-rose-300">
                    <li>Your profile, CV, photo and skills</li>
                    <li>Your test results, answers and applications</li>
                    <li>Your posts, comments and notifications</li>
                  </ul>
                  <p className="text-xs text-slate-600">This can&rsquo;t be undone. You&rsquo;ll be asked to confirm on the next step.</p>
                  <button onClick={onDelete} className="h-9 px-4 rounded-lg text-sm font-semibold text-white bg-rose-600 hover:bg-rose-700">
                    Continue to delete
                  </button>
                </div>
                )}
                  </>
                )}
              </>
            )}
          </div>
          {/* Save sits here, outside the scrolling, so it's always on screen (user, 2026-12-21) */}
          {(() => {
            const emailForm = section === 'account' && !(usesGoogle && !usesPassword) && !sentTo;
            const passForm = section === 'account' && usesPassword;
            const note = section === 'profile' ? profileNote : null;
            if ((section === 'account' && !emailForm && !passForm) || section === 'credits') return null;
            return (
              <div className="shrink-0 border-t border-slate-200 bg-white px-5 sm:px-6 py-3 flex flex-wrap items-center justify-end gap-2">
                {note && <div className="flex-1 min-w-0"><Message note={note} /></div>}
                {section === 'profile' && (
                  <SaveButton state={profileSave.state} onClick={saveProfile} disabled={!profileChanged} className={primary}>
                    Save changes
                  </SaveButton>
                )}
                {section === 'company' && (
                  <SaveButton state={companySave.state} type="submit" form="settings-company-form" className={primary}>
                    Save changes
                  </SaveButton>
                )}
                {emailForm && (
                  <SaveButton state={emailSave.state} onClick={changeEmail} disabled={!newEmail.trim()} className={passForm ? secondary : primary}>
                    Send email link
                  </SaveButton>
                )}
                {passForm && (
                  <SaveButton state={passSave.state} onClick={changePassword} disabled={!current || !next || !again} className={primary}>
                    Update password
                  </SaveButton>
                )}
              </div>
            );
          })()}
        </div>
      </div>
    </div>
  );
};
