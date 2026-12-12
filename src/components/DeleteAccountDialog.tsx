import React, { useEffect, useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { User as FirebaseUser } from 'firebase/auth';
import { Account, Company, accountError } from '../lib/accounts';
import { cancelClosureRequest, closureRequested, confirmItsYou, deleteMyAccount, hasPassword, ownsItsCompany, requestCompanyClosure } from '../lib/accountDeletion';
import { LEGAL_DETAILS } from '../data/legal';

/**
 * Delete account, from the account menu. Candidates and colleagues delete theirs at once, after typing DELETE and
 * confirming it's them; a company owner asks the Corprax team to close the company (src/lib/accountDeletion.ts).
 */
export const DeleteAccountDialog: React.FC<{
  user: FirebaseUser;
  account: Account;
  company: Company | null;
  onClose: () => void;
  onDeleted: (text: string) => void;
}> = ({ user, account, company, onClose, onDeleted }) => {
  const owner = ownsItsCompany(account, company?.ownerUid);
  const [typed, setTyped] = useState('');
  const [password, setPassword] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [requested, setRequested] = useState<boolean | null>(owner ? null : false);
  const needsPassword = hasPassword(user);

  useEffect(() => {
    if (owner) closureRequested(account.uid).then(setRequested, () => setRequested(false));
  }, [owner, account.uid]);

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (err) {
      setError(accountError(err));
    } finally {
      setBusy(false);
    }
  };

  const deleteNow = () =>
    run(async () => {
      await confirmItsYou(needsPassword ? password : undefined);
      await deleteMyAccount(account);
      onDeleted('Your account and everything in it has been deleted.');
    });

  const ready = typed.trim().toUpperCase() === 'DELETE' && (!needsPassword || password.length > 0);
  const label = 'block text-xs font-semibold text-slate-700 mb-1';
  const input = 'w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-rose-500';

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm" onClick={busy ? undefined : onClose}>
      <div role="dialog" aria-modal="true" aria-labelledby="delete-account-title" className="w-full max-w-md bg-white rounded-2xl shadow-xl p-6 space-y-4" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3">
          <h2 id="delete-account-title" className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-rose-600" />
            {owner ? 'Close your company' : 'Delete your account'}
          </h2>
          <button aria-label="Close" disabled={busy} onClick={onClose} className="p-1 rounded text-slate-400 hover:text-slate-700">
            <X className="w-4 h-4" />
          </button>
        </div>

        {owner ? (
          requested === null ? (
            <p className="text-sm text-slate-500">Checking…</p>
          ) : requested ? (
            <>
              <p className="text-sm text-slate-700">
                We have your request to close <b>{company?.name}</b> and delete your account. We’ll do it within 30 days and email you when it’s done.
              </p>
              <button disabled={busy} onClick={() => run(async () => (await cancelClosureRequest(account.uid), setRequested(false)))} className="text-sm font-semibold text-indigo-700 hover:underline">
                Cancel my request
              </button>
            </>
          ) : (
            <>
              <p className="text-sm text-slate-700">
                You set up <b>{company?.name}</b>, so deleting your account closes the company. That deletes its jobs, tests, applicants, team and Company Map for everyone in it, and stops its subscription. Colleagues keep their own accounts.
              </p>
              <p className="text-sm text-slate-700">We do this for you within 30 days. Invoices are kept as tax law requires.</p>
              <div>
                <label className={label} htmlFor="close-reason">Anything we should know? (optional)</label>
                <textarea id="close-reason" rows={2} maxLength={1000} value={reason} onChange={(e) => setReason(e.target.value)} className={input} />
              </div>
              <div>
                <label className={label} htmlFor="delete-typed">Type DELETE to confirm</label>
                <input id="delete-typed" value={typed} onChange={(e) => setTyped(e.target.value)} className={input} autoComplete="off" />
              </div>
              <button
                // Never greyed out (user, 2026-12-12): pressed too soon, it says what's missing
                disabled={busy}
                onClick={() => typed.trim().toUpperCase() !== 'DELETE' ? setError('Type DELETE in the box above first.') : run(async () => (await requestCompanyClosure(account, company?.name ?? '', reason), setRequested(true)))}
                className="w-full py-2.5 text-sm font-semibold text-white bg-rose-600 hover:bg-rose-700 disabled:opacity-50 rounded-lg"
              >
                {busy ? 'Sending…' : 'Ask to close my company and delete my account'}
              </button>
            </>
          )
        ) : (
          <>
            <p className="text-sm text-slate-700">This deletes, straight away and for good:</p>
            <ul className="text-sm text-slate-700 list-disc pl-5 space-y-0.5">
              <li>your account, profile and CV</li>
              <li>your test results and answers</li>
              <li>your applications, and what companies noted about them</li>
              <li>your posts, comments and notifications</li>
              <li>your team memberships{account.companyId ? ` (you leave ${company?.name ?? 'your company'}; its jobs and tests stay)` : ''}</li>
            </ul>
            <p className="text-xs text-slate-500">
              Backups clear within 30 days. Payment records are kept as tax law requires. To get a copy of your data first, email {LEGAL_DETAILS.email}.
            </p>
            <div>
              <label className={label} htmlFor="delete-typed">Type DELETE to confirm</label>
              <input id="delete-typed" value={typed} onChange={(e) => setTyped(e.target.value)} className={input} autoComplete="off" />
            </div>
            {needsPassword ? (
              <div>
                <label className={label} htmlFor="delete-password">Your password</label>
                <input id="delete-password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} className={input} />
              </div>
            ) : (
              <p className="text-xs text-slate-500">You’ll be asked to sign in with Google once more to confirm it’s you.</p>
            )}
            <button
              disabled={busy}
              onClick={() =>
                typed.trim().toUpperCase() !== 'DELETE'
                  ? setError('Type DELETE in the box above first.')
                  : !ready
                    ? setError('Enter your password to confirm it’s you.')
                    : deleteNow()
              } className="w-full py-2.5 text-sm font-semibold text-white bg-rose-600 hover:bg-rose-700 disabled:opacity-50 rounded-lg">
              {busy ? 'Deleting…' : 'Delete my account'}
            </button>
          </>
        )}
        {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
      </div>
    </div>
  );
};
