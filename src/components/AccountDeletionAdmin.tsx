import React, { useEffect, useState } from 'react';
import { Search, Trash2, UserX } from 'lucide-react';
import { accountError } from '../lib/accounts';
import { DeletionRequest, FoundAccount, adminCloseCompany, adminDeleteAccount, findAccount, listDeletionRequests } from '../lib/accountDeletion';

const FIREBASE_USERS = `https://console.firebase.google.com/project/${import.meta.env.VITE_FIREBASE_PROJECT_ID ?? ''}/authentication/users`;

const daysLeft = (at?: Date) => (at ? 30 - Math.floor((Date.now() - at.getTime()) / 86400000) : null);

/**
 * Admin panel → Accounts: owners' requests to close their company (to do within 30 days), and deleting any account
 * found by email or uid (src/lib/accountDeletion.ts).
 */
export const AccountDeletionAdmin: React.FC = () => {
  const [requests, setRequests] = useState<DeletionRequest[] | null>(null);
  const [text, setText] = useState('');
  const [hit, setHit] = useState<FoundAccount | null | undefined>(undefined);
  const [busy, setBusy] = useState('');
  const [step, setStep] = useState('');
  const [done, setDone] = useState('');
  const [error, setError] = useState('');

  const load = () => {
    listDeletionRequests().then(setRequests, (err) => setError(accountError(err)));
  };
  useEffect(load, []);

  const run = async (id: string, confirmText: string, action: () => Promise<string>) => {
    if (!window.confirm(confirmText)) return;
    setBusy(id);
    setError('');
    setDone('');
    try {
      setDone(await action());
      setHit(undefined);
      load();
    } catch (err) {
      setError(`${accountError(err)} Part of it may be deleted already: run it again to finish.`);
    } finally {
      setBusy('');
      setStep('');
    }
  };

  const closeCompany = (companyId: string, name: string) =>
    run(companyId, `Close ${name || companyId}? This deletes its jobs, tests, applicants, team, map and the owner's account, and stops its subscription. It can't be undone.`, async () => {
      const out = await adminCloseCompany(companyId, setStep);
      return `${name || companyId} closed: ${out.deleted} records deleted. ${out.billing}`;
    });

  const deleteAccount = (a: FoundAccount) =>
    run(a.uid, `Delete ${a.email}'s account and everything personal to it? It can't be undone.`, async () => {
      const n = await adminDeleteAccount(a);
      return `${a.email}: ${n} records deleted.`;
    });

  const search = async () => {
    setError('');
    setDone('');
    try {
      setHit(await findAccount(text));
    } catch (err) {
      setError(accountError(err));
    }
  };

  const btn = 'px-3 py-1.5 text-xs font-semibold rounded-lg disabled:opacity-50';
  return (
    <div className="space-y-3">
      <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
        <h2 className="font-bold flex items-center gap-2">
          <UserX className="w-4 h-4 text-indigo-600" />
          Requests to close a company{requests?.length ? ` (${requests.length})` : ''}
        </h2>
        <p className="text-xs text-slate-500">Company owners ask here instead of deleting their account at once. Do each within 30 days (UK GDPR / Australian Privacy Act) and email them when it's done.</p>
        {!requests && !error && <p className="text-sm text-slate-500">Loading…</p>}
        {requests?.length === 0 && <p className="text-sm text-slate-600">No requests.</p>}
        <ul className="divide-y divide-slate-100">
          {requests?.map((r) => {
            const left = daysLeft(r.requestedAt);
            return (
              <li key={r.uid} className="py-3 text-sm flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 space-y-0.5">
                  <div className="font-semibold">
                    {r.companyName || r.companyId} <span className="font-normal text-slate-500">· {r.name} · {r.email}</span>
                  </div>
                  <div className={`text-xs ${left !== null && left <= 7 ? 'text-rose-700 font-semibold' : 'text-slate-500'}`}>
                    Asked {r.requestedAt?.toLocaleDateString() ?? ''}{left !== null && ` · ${left > 0 ? `${left} days left` : 'overdue'}`}
                  </div>
                  {r.reason && <div className="text-xs text-slate-600">“{r.reason}”</div>}
                </div>
                <button
                  disabled={!!busy}
                  onClick={() =>
                    r.companyId
                      ? closeCompany(r.companyId, r.companyName)
                      : run(r.uid, `Delete ${r.email}'s account?`, async () => `${r.email}: ${await adminDeleteAccount({ uid: r.uid, email: r.email })} records deleted.`)
                  }
                  className={`${btn} text-white bg-rose-600 hover:bg-rose-700`}
                >
                  {busy === (r.companyId || r.uid) ? step || 'Working…' : 'Close company and delete'}
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
        <h2 className="font-bold flex items-center gap-2">
          <Trash2 className="w-4 h-4 text-indigo-600" />
          Delete an account
        </h2>
        <p className="text-xs text-slate-500">
          For an erasure request by email, or an account that breaks the terms. People can also delete their own from the account menu.
        </p>
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            search();
          }}
        >
          <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Email or uid" className="flex-1 px-3 py-2 text-sm border border-slate-300 rounded-lg" />
          <button className={`${btn} text-slate-800 bg-slate-100 hover:bg-slate-200 flex items-center gap-1`}>
            <Search className="w-3.5 h-3.5" />
            Find
          </button>
        </form>
        {hit === null && <p className="text-sm text-slate-600">No account with that email or uid. (Emails are matched exactly as signed up.)</p>}
        {hit && (
          <div className="border border-slate-200 rounded-xl p-3 text-sm space-y-2">
            <div>
              <span className="font-semibold">{hit.name || '(no name)'}</span> <span className="text-slate-500">· {hit.email} · {hit.role} · {hit.status}{hit.companyId ? ` · ${hit.companyId}` : ''}</span>
            </div>
            {hit.role === 'admin' ? (
              <p className="text-xs text-slate-600">A Corprax team account: take away its admin role first.</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {hit.ownsCompany && hit.companyId ? (
                  <button disabled={!!busy} onClick={() => closeCompany(hit.companyId!, hit.companyId!)} className={`${btn} text-white bg-rose-600 hover:bg-rose-700`}>
                    {busy === hit.companyId ? step || 'Working…' : 'Close their company and delete'}
                  </button>
                ) : (
                  <button disabled={!!busy} onClick={() => deleteAccount(hit)} className={`${btn} text-white bg-rose-600 hover:bg-rose-700`}>
                    {busy === hit.uid ? 'Deleting…' : 'Delete account'}
                  </button>
                )}
              </div>
            )}
            {hit.ownsCompany && <p className="text-xs text-slate-500">They own their company, so deleting them closes it for everyone in it.</p>}
          </div>
        )}
        {done && (
          <p className="text-sm text-emerald-700">
            {done} Their sign-in deletes itself next time it's used; to remove it now, delete it in{' '}
            <a href={FIREBASE_USERS} target="_blank" rel="noreferrer" className="underline">
              Firebase Authentication
            </a>
            .
          </p>
        )}
        {error && <p className="text-sm text-rose-700">{error}</p>}
      </section>
    </div>
  );
};
