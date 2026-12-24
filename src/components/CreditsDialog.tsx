import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { onOpenCredits } from '../lib/creditPrompt';
import { Check, CreditCard, ExternalLink, X } from 'lucide-react';
import { Credit, UsageEntry, loadCredit, loadUsage, pounds, topUpUrl, usageLines } from '../lib/aiRequest';
import { creditsText } from '../../server/plans';
import { useCurrency } from '../lib/currency';
import { PLANS, usePlan } from '../lib/plan';

interface CreditsDialogProps {
  credit: Credit;
  // The balance as it is now, after paying
  onUpdated: (credit: Credit) => void;
  onClose: () => void;
}

const DEFAULT_PACKS = [1000, 2500, 5000];
const POLL_MS = 4000;

// Buying AI credit. Stripe's payment page opens in a new tab, so the test and chat behind this stay as they are; this
// watches the balance and says when the credit has arrived
export const CreditsDialog: React.FC<CreditsDialogProps> = ({ credit, onUpdated, onClose }) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
      <div role="dialog" aria-modal="true" aria-label="AI credit" className="bg-white rounded-2xl max-w-md w-full max-h-[calc(100dvh-2rem)] overflow-y-auto shadow-2xl">
        <div className="px-5 pt-4 pb-3 border-b border-slate-200 flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">AI credits</h2>
            <p className="text-sm text-slate-500">
              Balance <span className="font-semibold text-slate-900 tabular-nums">{creditsText(credit.balance ?? 0)}</span>
            </p>
          </div>
          <button onClick={onClose} aria-label="Close" className="p-1 text-slate-400 hover:text-slate-700">
            <X className="w-5 h-5" />
          </button>
        </div>
        <CreditsPanel credit={credit} onUpdated={onUpdated} onDone={onClose} />
      </div>
    </div>
  );
};

// The packs to buy, the wait for Stripe, and what the credit has gone on: in the pop-up and in Settings → Credits
export const CreditsPanel: React.FC<{ credit: Credit; onUpdated: (credit: Credit) => void; onDone?: () => void; flush?: boolean }> = ({ credit, onUpdated, onDone, flush }) => {
  // Packs show in the visitor's currency; Stripe charges pounds, so the pound price is given too
  const { code, money } = useCurrency();
  const inPounds = (pence: number) => pounds(pence).replace('.00', '');
  const [paying, setPaying] = useState<number | null>(null);
  const [error, setError] = useState('');
  // A payment tab the browser blocked: a link to open it instead
  const [blockedUrl, setBlockedUrl] = useState('');
  const [added, setAdded] = useState(0);
  const start = useRef(credit.balance ?? 0);

  // While a payment is open, the balance is checked every few seconds until it goes up
  useEffect(() => {
    if (paying === null || added) return;
    const timer = setInterval(async () => {
      const next = await loadCredit();
      if (next.balance !== undefined && next.balance > start.current) {
        setAdded(next.balance - start.current);
        onUpdated(next);
      }
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [paying, added]);

  const buy = async (pence: number) => {
    setError('');
    setBlockedUrl('');
    start.current = credit.balance ?? 0;
    // Opened straight away, while the click still counts, or the browser blocks it; it's pointed at Stripe once known
    const tab = window.open('', '_blank');
    setPaying(pence);
    const { url, error: why } = await topUpUrl(pence);
    if (!url) {
      tab?.close();
      setPaying(null);
      setError(why ?? "Couldn't open the payment page.");
      return;
    }
    if (tab) tab.location.href = url;
    else setBlockedUrl(url);
  };

  const packs = credit.packs?.length ? credit.packs : DEFAULT_PACKS;
  // Buying credit comes with a paid plan; the free plan's trial ends in a choice of plan instead
  const plan = usePlan();
  const mustUpgrade = plan.status.billing && !plan.can('ai-top-ups');
  return (
    <>
        <div className={flush ? 'py-4 space-y-4' : 'p-5 space-y-4'}>
          {added > 0 ? (
            <div className="space-y-4">
              <p className="flex items-start gap-2 text-base text-emerald-800">
                <Check className="w-5 h-5 mt-0.5 shrink-0" />
                {creditsText(added)} added. You can carry on where you left off.
              </p>
              {onDone && (
                <button onClick={onDone} className="w-full px-4 py-2 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg">
                  Carry on
                </button>
              )}
            </div>
          ) : mustUpgrade ? (
            <div className="space-y-3">
              <p className="text-sm text-slate-600">
                The free plan includes {creditsText(PLANS.free.aiAllowance)} to try Corprax. Choose a plan to carry on: Starter includes{' '}
                {creditsText(PLANS.starter.aiAllowance)} a month, Growth {creditsText(PLANS.growth.aiAllowance)} and custom job simulations built for you, and you can top up any time.
              </p>
              <button
                onClick={() => {
                  onDone?.();
                  plan.upgrade('Keep building with Corprax’s AI');
                }}
                className="w-full px-4 py-2 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg"
              >
                See plans
              </button>
            </div>
          ) : paying !== null ? (
            <div className="space-y-3">
              <p className="text-base text-slate-700">
                Finish paying {code === 'GBP' ? inPounds(paying) : `${inPounds(paying)} (about ${money(paying / 100)} ${code})`} in the new tab. Your test and the conversation stay here, and this updates as soon as the credits arrive.
              </p>
              {blockedUrl && (
                <a href={blockedUrl} target="_blank" rel="noopener" className="inline-flex items-center gap-1.5 text-sm font-semibold text-indigo-700 hover:text-indigo-900">
                  <ExternalLink className="w-4 h-4" />
                  Open the payment page
                </a>
              )}
              <p className="text-sm text-slate-500 animate-pulse">Waiting for the payment…</p>
              <button onClick={() => setPaying(null)} className="text-sm font-semibold text-slate-500 hover:text-slate-800">
                Pick a different amount
              </button>
            </div>
          ) : (
            <>
              <p className="text-sm text-slate-600">
                Building, changing and chatting with Corprax's AI uses credits; bigger, more complex builds use more. Included credits are used first and reset each month. Credits you buy don't expire.
              </p>
              <div className="grid grid-cols-3 gap-2">
                {packs.map((p) => (
                  <button key={p} onClick={() => buy(p)} className="px-3 py-3 rounded-xl border border-slate-300 hover:border-indigo-500 hover:bg-indigo-50 text-lg font-bold text-slate-900 tabular-nums">
                    {p.toLocaleString('en-GB')}
                    <span className="block text-xs font-medium text-slate-500">credits for {money(p / 100)}</span>
                  </button>
                ))}
              </div>
              <p className="text-xs text-slate-500 flex items-center gap-1.5">
                <CreditCard className="w-3.5 h-3.5" />
                {code === 'GBP' ? 'Paid securely with Stripe, in a new tab.' : `Approximate prices in ${code}. Stripe charges in pounds: ${packs.map(inPounds).join(', ')}.`}
              </p>
            </>
          )}
          {error && <p className="text-sm text-red-700">{error}</p>}
        </div>

        <Usage refresh={credit.balance} flush={flush} />
    </>
  );
};

// Credits used since the 1st of this month, included and bought alike
export const usedThisMonth = (entries: UsageEntry[]) => {
  const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1).getTime();
  return entries.filter((e) => e.amount > 0 && Date.parse(e.at) >= monthStart).reduce((sum, e) => sum + e.amount, 0);
};

// What the credit has gone on: this month's total, and each test written or change made, newest first
const Usage: React.FC<{ refresh?: number; flush?: boolean }> = ({ refresh, flush }) => {
  const px = flush ? '' : 'px-5';
  const [entries, setEntries] = useState<UsageEntry[] | null | undefined>(undefined);
  useEffect(() => {
    loadUsage().then(setEntries);
  }, [refresh]);
  if (entries === undefined) return <p className={`${px} pb-5 text-sm text-slate-400`}>Loading your usage…</p>;
  if (entries === null) return <p className={`${px} pb-5 text-sm text-slate-500`}>Your usage couldn't be loaded just now.</p>;
  const lines = usageLines(entries);
  const thisMonth = usedThisMonth(entries);
  return (
    <div className="border-t border-slate-200">
      <div className={`${px} pt-3 pb-2 flex items-baseline justify-between`}>
        <h3 className="text-sm font-bold text-slate-900">Usage</h3>
        {/* Settings shows it at the top */}
        {!flush && (
          <span className="text-sm text-slate-500">
            Used this month <span className="font-semibold text-slate-900 tabular-nums">{creditsText(thisMonth)}</span>
          </span>
        )}
      </div>
      {lines.length === 0 ? (
        <p className={`${px} pb-5 text-sm text-slate-500`}>Nothing used yet. Each test you write or change shows here with the credits it used.</p>
      ) : (
        <ul className="max-h-64 overflow-y-auto divide-y divide-slate-100 pb-2">
          {lines.map((l, i) => (
            <li key={i} className={`${px} py-2 flex items-start justify-between gap-3 text-sm`}>
              <div className="min-w-0">
                <div className="font-medium text-slate-900 truncate">{l.what === 'Credit bought' ? 'Credit bought' : l.for || 'A test'}</div>
                <div className="text-xs text-slate-500">
                  {l.what !== 'Credit bought' && `${l.what} · `}
                  {new Date(l.at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}, {new Date(l.at).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}
                </div>
              </div>
              <span className={`shrink-0 tabular-nums font-semibold ${l.amount < 0 ? 'text-emerald-700' : 'text-slate-900'}`}>
                {l.amount < 0 ? `+${creditsText(-l.amount)}` : creditsText(l.amount)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

// The credit pop-up for anywhere without a chat: opened by openCredits() (src/lib/creditPrompt.ts), mounted once in App
export const CreditsHost: React.FC = () => {
  const [credit, setCredit] = useState<Credit | null>(null);
  useEffect(
    () =>
      onOpenCredits(() => {
        loadCredit().then((c) => !c.error && c.billing && setCredit(c));
      }),
    [],
  );
  return credit ? createPortal(<CreditsDialog credit={credit} onUpdated={setCredit} onClose={() => setCredit(null)} />, document.body) : null;
};
