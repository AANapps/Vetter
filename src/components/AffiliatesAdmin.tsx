import React, { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { AffiliateRow, MIN_PAYOUT_PENCE, PayoutDetails, fetchAllAffiliates, formatPayout, loadPayoutDetails, payoutProblems, recordPayout } from '../lib/affiliates';

const gbp = (pence: number) => `£${(pence / 100).toFixed(2)}`;

// The Corprax team's side of the affiliate programme: every affiliate's earnings (from Stripe), their payout details,
// and marking what's owed as paid once the bank transfer is made
export const AffiliatesAdmin: React.FC = () => {
  const [rows, setRows] = useState<AffiliateRow[] | null>(null);
  const [state, setState] = useState<string | null>('loading');
  const [details, setDetails] = useState<Record<string, PayoutDetails | null>>({});

  const load = (fresh = false) => {
    setState('loading');
    fetchAllAffiliates(fresh)
      .then((r) => {
        if (!r.billing) return setState('Stripe isn’t set up on this server, so there are no earnings to show.');
        const list = (r.affiliates ?? []).sort((a, b) => (b.stats?.owed ?? 0) - (a.stats?.owed ?? 0));
        setRows(list);
        setState(null);
        Promise.all(list.map(async (a) => [a.uid, await loadPayoutDetails(a.uid)] as const)).then((d) => setDetails(Object.fromEntries(d)));
      })
      .catch((err) => setState(err instanceof Error ? err.message : 'Couldn’t load affiliates.'));
  };
  useEffect(() => {
    void load();
  }, []);

  const pay = async (a: AffiliateRow) => {
    const owed = a.stats?.owed ?? 0;
    if (!owed) return;
    const d = details[a.uid];
    if (!d) return window.alert(`${a.name} hasn't added their bank details yet.`);
    if (Object.keys(payoutProblems(d)).length) return window.alert(`${a.name}'s bank details are incomplete. Ask them to fix them in their portal.`);
    const note = window.prompt(`Record a payout of ${gbp(owed)} to ${a.name}? Make the bank transfer first. Add a reference (optional):`, '');
    if (note === null) return;
    await recordPayout(a.uid, owed, note).catch((err) => window.alert(err instanceof Error ? err.message : 'Couldn’t record it.'));
    load(true);
  };

  const totalOwed = (rows ?? []).reduce((t, a) => t + (a.stats?.canPayOut ? a.stats.owed : 0), 0);
  return (
    <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="font-bold">Affiliates</h2>
          <p className="text-xs text-slate-500">
            30% of referred companies' payments, 5% second tier; clears after 30 days; paid monthly once {gbp(MIN_PAYOUT_PENCE)} is owed, only to active members. Due this month:{' '}
            <strong>{gbp(totalOwed)}</strong>
          </p>
        </div>
        <button onClick={() => load(true)} className="shrink-0 inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-700">
          <RefreshCw className="w-3.5 h-3.5" /> Refresh
        </button>
      </div>
      {state ? (
        <p className="text-sm text-slate-600">{state === 'loading' ? 'Loading…' : state}</p>
      ) : !rows?.length ? (
        <p className="text-sm text-slate-600">No affiliates yet. People join at /affiliates.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-[11px] text-slate-500 uppercase tracking-wider">
              <tr className="border-b border-slate-200">
                <th className="py-2 pr-3 font-semibold">Affiliate</th>
                <th className="py-2 pr-3 font-semibold">Companies</th>
                <th className="py-2 pr-3 font-semibold text-right">Clearing</th>
                <th className="py-2 pr-3 font-semibold text-right">Paid</th>
                <th className="py-2 pr-3 font-semibold text-right">Owed</th>
                <th className="py-2 pr-3 font-semibold">Bank details</th>
                <th className="py-2 font-semibold" />
              </tr>
            </thead>
            <tbody>
              {rows.map((a) => (
                <tr key={a.uid} className="border-b border-slate-100 last:border-0 align-top">
                  <td className="py-2 pr-3">
                    <span className="font-semibold">{a.name}</span>
                    <span className="block text-[11px] text-slate-500">
                      {a.code}
                      {a.parent && ` · under ${a.parent}`}
                      {a.stats && ` · ${a.stats.subAffiliates} affiliates`}
                      {a.stats && (a.stats.membership.active ? ' · member' : a.stats.membership.everSubscribed ? ' · lapsed' : ' · not subscribed')}
                    </span>
                  </td>
                  <td className="py-2 pr-3 whitespace-nowrap">{a.stats ? `${a.stats.signups} signed up · ${a.stats.payingCompanies} paying` : '—'}</td>
                  <td className="py-2 pr-3 text-right">{a.stats ? gbp(a.stats.pending) : '—'}</td>
                  <td className="py-2 pr-3 text-right">{a.stats ? gbp(a.stats.paid) : '—'}</td>
                  <td className="py-2 pr-3 text-right font-semibold">{a.stats ? gbp(a.stats.owed) : 'Couldn’t load'}</td>
                  <td className="py-2 pr-3 text-xs text-slate-600 whitespace-pre-line max-w-[16rem]">{details[a.uid] ? formatPayout(details[a.uid]) : <span className="text-slate-400">Not added</span>}</td>
                  <td className="py-2 text-right">
                    {a.stats?.canPayOut && (
                      <button onClick={() => pay(a)} className="h-8 px-3 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold whitespace-nowrap">
                        Mark {gbp(a.stats.owed)} paid
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
};
