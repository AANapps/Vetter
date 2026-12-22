import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Clock } from 'lucide-react';
import { ClientSim, loadClientSim, simForClient, simRole } from '../lib/clientSims';
import { firebaseEnabled } from '../lib/firebase';
import { mainOrigin } from '../lib/hireHost';
import { BrandWordmark } from './Brand';
import { LoadingScreen } from './Pulse';
import { TestRunner } from './TestRunner';

/**
 * /sim/<link>: a library job simulation as a client sees it, with their company's name, hiring manager and logo on it
 * (src/lib/clientSims.ts). No account, and nothing they do is saved or watched.
 */
export const ClientSimPage: React.FC<{ id: string }> = ({ id }) => {
  // undefined while loading, null when there's no such link
  const [client, setClient] = useState<ClientSim | null | undefined>(undefined);
  const [failed, setFailed] = useState(false);
  const [running, setRunning] = useState(false);
  const [finished, setFinished] = useState(false);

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
      <TestRunner
        test={test}
        preview
        instant
        unwatched
        runLabel={`Example for ${client.company}`}
        brand={{ name: client.company, ...(client.logo && { logo: client.logo }) }}
        wallpaper={{ name: client.company, image: client.logo, powered: true }}
        onClose={() => setRunning(false)}
        onComplete={() => {
          setRunning(false);
          setFinished(true);
        }}
      />
    );

  const role = simRole(test);
  return (
    <Page>
      {client.logo ? (
        <img src={client.logo} alt={client.company} referrerPolicy="no-referrer" className="max-h-16 max-w-[220px] object-contain" />
      ) : (
        <div className="text-lg font-bold text-slate-900">{client.company}</div>
      )}
      <div className="space-y-2">
        <h1 className="text-2xl font-bold text-slate-900 text-balance">{finished ? 'That’s what your candidates would do' : `A day as a ${role} at ${client.company}`}</h1>
        <p className="text-sm leading-relaxed text-slate-600">
          {finished
            ? `Every candidate works through the same day, and you see how each one did it. This was an example: Corprax can build one around ${client.company}’s own work.`
            : `See the job simulation a candidate would take. They work through a realistic day on a desktop, with emails, files and problems to solve. It’s an example day with made-up work, set at ${client.company}.`}
        </p>
      </div>
      {!finished && (
        <p className="flex items-start gap-2 text-sm text-slate-600">
          <Clock className="w-4 h-4 mt-0.5 shrink-0 text-slate-400" />
          Up to {test.estimatedMinutes} minutes. Look around and leave whenever you like: nothing is saved.
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {finished && (
          <a href={`${mainOrigin()}/hiring/`} className="h-11 px-5 inline-flex items-center gap-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold">
            See Corprax for hiring
            <ArrowRight className="w-4 h-4" />
          </a>
        )}
        <button
          onClick={() => setRunning(true)}
          className={`h-11 px-5 inline-flex items-center gap-2 rounded-lg text-sm font-semibold ${finished ? 'border border-slate-300 bg-white hover:bg-slate-50 text-slate-700' : 'bg-indigo-600 hover:bg-indigo-700 text-white'}`}
        >
          {finished ? 'Open it again' : 'Start'}
          {!finished && <ArrowRight className="w-4 h-4" />}
        </button>
      </div>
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
