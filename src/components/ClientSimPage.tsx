import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Clock } from 'lucide-react';
import { ClientSim, loadClientSim, markSeen, simForClient, simRole } from '../lib/clientSims';
import { firebaseEnabled } from '../lib/firebase';
import { mainOrigin } from '../lib/hireHost';
import { BrandWordmark } from './Brand';
import { LoadingScreen } from './Pulse';
import { OwnTry, keepTry, keptTry } from '../lib/clientResults';
import { ClientResults } from './ClientResults';
import { TestRunner } from './TestRunner';
import { PRACTICE_SIM } from '../data/practiceSim';

/**
 * /sim/<link>: a library job simulation as a client sees it, with their company's name, hiring manager and logo on it
 * (src/lib/clientSims.ts). No account, and their answers and score stay in their browser; only that the link was opened,
 * started or finished is recorded (markSeen). Once they finish it's marked, and they see their try ranked among example
 * candidates (ClientResults.tsx). Start opens the same briefing a candidate gets, then the day in full screen.
 */
export const ClientSimPage: React.FC<{ id: string }> = ({ id }) => {
  // undefined while loading, null when there's no such link
  const [client, setClient] = useState<ClientSim | null | undefined>(undefined);
  const [failed, setFailed] = useState(false);
  const [running, setRunning] = useState(false);
  // The 3-minute practice, offered in the briefing as it is to candidates
  const [practising, setPractising] = useState(false);
  // Their finished try, kept for this tab so a refresh doesn't lose it
  const [own, setOwn] = useState<OwnTry | null>(() => keptTry(id));

  const load = () => {
    setFailed(false);
    if (!firebaseEnabled) return setClient(null);
    loadClientSim(id).then(setClient, () => setFailed(true));
  };
  useEffect(load, [id]);

  const test = useMemo(() => (client ? simForClient(client) : null), [client]);

  useEffect(() => {
    const meta = document.createElement('meta');
    meta.name = 'robots';
    meta.content = 'noindex';
    document.head.appendChild(meta);
    return () => meta.remove();
  }, []);
  useEffect(() => {
    if (client && test) document.title = `${simRole(test)} job simulation for ${client.company}`;
  }, [client, test]);
  const usable = !!(client && test);
  useEffect(() => {
    if (usable) void markSeen(id, 'opened');
  }, [id, usable]);
  const start = () => {
    setPractising(false);
    setRunning(true);
  };

  if (failed || client === null || (client && !test))
    return (
      <Page>
        <h1 className="text-xl font-bold text-slate-900">{failed ? 'This page couldn’t load' : 'This link isn’t available any more'}</h1>
        <p className="text-sm text-slate-600">{failed ? 'Check your connection and try again.' : 'Ask whoever sent it to you for a new one.'}</p>
        {failed && (
          <button onClick={load} className="h-10 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold">
            Try again
          </button>
        )}
      </Page>
    );
  if (!client || !test) return <LoadingScreen />;

  if (running)
    return (
      <>
      <TestRunner
        test={test}
        preview
        demo
        unwatched
        skipFeedback
        brand={{ name: client.company, ...(client.logo && { logo: client.logo }) }}
        wallpaper={{ name: client.company, image: client.logo, powered: true }}
        onPractice={() => setPractising(true)}
        // Begin pressed, after the briefing
        onBegin={() => void markSeen(id, 'started')}
        // Escape in the practice mustn't close the briefing behind it
        onClose={() => !practising && setRunning(false)}
        onComplete={(_testId, score, seconds, _integrity, breakdown, answers) => {
          const done: OwnTry = { score, seconds, completedAt: new Date().toISOString(), answers: answers ?? [], ...(breakdown && { breakdown }) };
          void markSeen(id, 'finished');
          keepTry(id, done);
          setOwn(done);
          setRunning(false);
          window.scrollTo(0, 0);
        }}
      />
      {practising && <TestRunner test={PRACTICE_SIM} preview practice onClose={() => setPractising(false)} onComplete={() => setPractising(false)} />}
      </>
    );

  if (own) return <ClientResults client={client} own={own} onAgain={start} />;

  const role = simRole(test);
  return (
    <Page>
      {client.logo ? (
        <img src={client.logo} alt={client.company} referrerPolicy="no-referrer" className="max-h-16 max-w-[220px] object-contain" />
      ) : (
        <div className="text-lg font-bold text-slate-900">{client.company}</div>
      )}
      <div className="space-y-2">
        <h1 className="text-2xl font-bold text-slate-900 text-balance">{`A day as a ${role} at ${client.company}`}</h1>
        <p className="text-sm leading-relaxed text-slate-600">
          See the job simulation a candidate would take. They work through a realistic day on a desktop, with emails, files and problems to solve. It’s an example day with made-up work, set at {client.company}. When you submit, it’s marked and you see how candidates are ranked.
        </p>
      </div>
      <p className="flex items-start gap-2 text-sm text-slate-600">
        <Clock className="w-4 h-4 mt-0.5 shrink-0 text-slate-400" />
        Up to {test.estimatedMinutes} minutes. It starts with a short briefing and runs in full screen, so use a computer. Submit or leave whenever you like. Your answers aren’t saved. We can see if the link was opened, started or finished.
      </p>
      <button onClick={start} className="h-11 px-5 inline-flex items-center gap-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold">
        Start
        <ArrowRight className="w-4 h-4" />
      </button>
    </Page>
  );
};

const Page: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="min-h-screen bg-slate-50 font-sans flex flex-col">
    <header className="h-14 px-5 flex items-center border-b border-slate-200 bg-white">
      <a href={mainOrigin()} aria-label="Corprax">
        <BrandWordmark size="sm" />
      </a>
    </header>
    <main className="flex-1 grid place-items-center p-5">
      <div className="w-full max-w-lg bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-5">{children}</div>
    </main>
  </div>
);
