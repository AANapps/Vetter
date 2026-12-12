import React, { useRef, useState } from 'react';
import { Camera, Settings, X } from 'lucide-react';
import { EmailAuthProvider, reauthenticateWithCredential, updatePassword, verifyBeforeUpdateEmail } from 'firebase/auth';
import { auth, firebaseEnabled } from '../lib/firebase';
import { confirmItsYou, hasPassword, isGoogleSignIn } from '../lib/accountDeletion';
import { accountError } from '../lib/accounts';
import { imageFromFile, isRealImage } from '../lib/imageUpload';

/**
 * Account settings (user, 2026-12-12), opened from the cog in the account menu: your name and photo, your email and
 * password, and deleting your account (behind its own button here, no longer straight from the menu).
 */
export const AccountSettings: React.FC<{
  name: string;
  email: string;
  avatar: string;
  onRename: (name: string) => void;
  onPhoto: (photo: string | null) => void;
  onDelete?: () => void;
  onClose: () => void;
}> = ({ name, email, avatar, onRename, onPhoto, onDelete, onClose }) => {
  const user = firebaseEnabled ? auth().currentUser : null;
  const usesPassword = !!user && hasPassword(user);
  const usesGoogle = !!user && isGoogleSignIn(user);

  const [newName, setNewName] = useState(name);
  const fileRef = useRef<HTMLInputElement>(null);

  const [newEmail, setNewEmail] = useState('');
  const [emailPassword, setEmailPassword] = useState('');
  const [emailNote, setEmailNote] = useState<{ ok: boolean; text: string } | null>(null);

  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');
  const [passNote, setPassNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState<'' | 'email' | 'password'>('');

  const label = 'block text-xs font-semibold text-slate-700 mb-1';
  const input = 'w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500';
  const btn = 'h-9 px-4 rounded-lg text-sm font-semibold disabled:opacity-50';
  const note = (n: { ok: boolean; text: string } | null) => n && <p role="status" className={`text-xs ${n.ok ? 'text-emerald-700' : 'text-rose-700'}`}>{n.text}</p>;

  const changeEmail = async () => {
    const to = newEmail.trim();
    if (!user) return setEmailNote({ ok: false, text: 'Sign in to change your email.' });
    if (!/^\S+@\S+\.\S+$/.test(to)) return setEmailNote({ ok: false, text: 'Enter the new email address.' });
    if (to.toLowerCase() === email.toLowerCase()) return setEmailNote({ ok: false, text: 'That’s already your email.' });
    if (usesPassword && !emailPassword) return setEmailNote({ ok: false, text: 'Enter your password to confirm it’s you.' });
    setBusy('email');
    setEmailNote(null);
    try {
      await confirmItsYou(emailPassword || undefined);
      // The address only changes once they click the link sent to it, so a typo can't lock them out
      await verifyBeforeUpdateEmail(user, to);
      setEmailNote({ ok: true, text: `We’ve sent a link to ${to}. Click it to switch, then sign in with the new address.` });
      setNewEmail('');
      setEmailPassword('');
    } catch (err) {
      setEmailNote({ ok: false, text: accountError(err) });
    } finally {
      setBusy('');
    }
  };

  const changePassword = async () => {
    if (!user?.email) return;
    if (!current) return setPassNote({ ok: false, text: 'Enter your current password.' });
    if (next.length < 8) return setPassNote({ ok: false, text: 'Your new password needs at least 8 characters.' });
    if (next !== again) return setPassNote({ ok: false, text: 'The new passwords don’t match.' });
    setBusy('password');
    setPassNote(null);
    try {
      await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, current));
      await updatePassword(user, next);
      setPassNote({ ok: true, text: 'Password changed.' });
      setCurrent('');
      setNext('');
      setAgain('');
    } catch (err) {
      setPassNote({ ok: false, text: accountError(err) });
    } finally {
      setBusy('');
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-labelledby="account-settings-title" className="w-full max-w-lg max-h-[calc(100dvh-2rem)] overflow-y-auto bg-white rounded-2xl shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="sticky top-0 bg-white flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <h2 id="account-settings-title" className="text-base font-bold text-slate-900 flex items-center gap-2">
            <Settings className="w-4 h-4 text-slate-500" />
            Account settings
          </h2>
          <button aria-label="Close" onClick={onClose} className="p-1 rounded text-slate-400 hover:text-slate-700">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-7">
          {/* Photo and name */}
          <section className="space-y-4" aria-label="Your profile">
            <div className="flex items-center gap-4">
              <img src={avatar} alt="" className="w-16 h-16 rounded-full object-cover bg-slate-100" />
              <div className="flex flex-wrap gap-2">
                <button onClick={() => fileRef.current?.click()} className={`${btn} bg-slate-100 hover:bg-slate-200 text-slate-800 inline-flex items-center gap-1.5`}>
                  <Camera className="w-4 h-4" />
                  {isRealImage(avatar) ? 'Change photo' : 'Add a photo'}
                </button>
                {isRealImage(avatar) && (
                  <button onClick={() => onPhoto(null)} className={`${btn} text-slate-600 hover:bg-slate-100`}>
                    Remove
                  </button>
                )}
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
            </div>
            <div>
              <label className={label} htmlFor="settings-name">Name</label>
              <div className="flex gap-2">
                <input id="settings-name" value={newName} onChange={(e) => setNewName(e.target.value)} className={input} maxLength={80} />
                <button disabled={!newName.trim() || newName.trim() === name} onClick={() => onRename(newName)} className={`${btn} bg-indigo-600 hover:bg-indigo-700 text-white`}>
                  Save
                </button>
              </div>
            </div>
          </section>

          {/* Email */}
          <section className="space-y-3 border-t border-slate-100 pt-6" aria-labelledby="settings-email">
            <h3 id="settings-email" className="text-sm font-bold text-slate-900">Email</h3>
            <p className="text-sm text-slate-600">{email || 'No email'}</p>
            {usesGoogle && !usesPassword ? (
              <p className="text-xs text-slate-500">You sign in with Google, so your email is your Google account&rsquo;s.</p>
            ) : (
              <>
                <div>
                  <label className={label} htmlFor="settings-new-email">New email</label>
                  <input id="settings-new-email" type="email" autoComplete="email" value={newEmail} onChange={(e) => setNewEmail(e.target.value)} className={input} />
                </div>
                {usesPassword && (
                  <div>
                    <label className={label} htmlFor="settings-email-password">Your password</label>
                    <input id="settings-email-password" type="password" autoComplete="current-password" value={emailPassword} onChange={(e) => setEmailPassword(e.target.value)} className={input} />
                  </div>
                )}
                <button onClick={changeEmail} disabled={busy === 'email'} className={`${btn} bg-slate-900 hover:bg-slate-800 text-white`}>
                  {busy === 'email' ? 'Sending…' : 'Change email'}
                </button>
                {note(emailNote)}
              </>
            )}
          </section>

          {/* Password */}
          <section className="space-y-3 border-t border-slate-100 pt-6" aria-labelledby="settings-password">
            <h3 id="settings-password" className="text-sm font-bold text-slate-900">Password</h3>
            {usesPassword ? (
              <>
                <div>
                  <label className={label} htmlFor="settings-current">Current password</label>
                  <input id="settings-current" type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} className={input} />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className={label} htmlFor="settings-next">New password</label>
                    <input id="settings-next" type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} className={input} />
                  </div>
                  <div>
                    <label className={label} htmlFor="settings-again">New password again</label>
                    <input id="settings-again" type="password" autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} className={input} />
                  </div>
                </div>
                <button onClick={changePassword} disabled={busy === 'password'} className={`${btn} bg-slate-900 hover:bg-slate-800 text-white`}>
                  {busy === 'password' ? 'Saving…' : 'Change password'}
                </button>
                {note(passNote)}
              </>
            ) : (
              <p className="text-xs text-slate-500">{user ? 'You sign in with Google, so there’s no Corprax password to change.' : 'Sign in to change your password.'}</p>
            )}
          </section>

          {/* Deleting the account, at the end and behind its own confirmation */}
          {onDelete && (
            <section className="space-y-2 border-t border-slate-100 pt-6" aria-labelledby="settings-delete">
              <h3 id="settings-delete" className="text-sm font-bold text-rose-700">Delete account</h3>
              <p className="text-xs text-slate-600">Deletes your account and everything in it for good. You&rsquo;ll be asked to confirm.</p>
              <button onClick={onDelete} className={`${btn} border border-rose-200 text-rose-700 hover:bg-rose-50`}>
                Delete my account…
              </button>
            </section>
          )}
        </div>
      </div>
    </div>
  );
};
