// The Corprax Work hero's picture: someone tells the chat a new client came in, and the record lands on the Clients
// workspace with its headers, as it does on Work's home (src/components/WorkHome.tsx). Made-up names, labelled example
import React from 'react';
import { ArrowUp, ChevronRight } from 'lucide-react';
import { motion } from './Motion';
import { AiMark } from './Brand';

const ease = [0.22, 1, 0.36, 1] as const;
const inView = (delay: number) => ({
  initial: { opacity: 0, y: 10 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true },
  transition: { duration: 0.5, delay, ease },
});

export const WorkChatDemo: React.FC = () => (
  <div className="rounded-2xl bg-white border border-slate-200 shadow-xl shadow-slate-900/5 p-4 space-y-3 text-left">
    <div className="flex items-center justify-between text-[11px] text-slate-400">
      <span className="font-semibold text-slate-700">Good morning, Sam</span>
      <span className="uppercase tracking-wider">Example</span>
    </div>
    <div className="grid grid-cols-3 gap-2">
      {[
        { n: 2, l: 'Overdue', c: 'text-rose-600' },
        { n: 5, l: 'Due today', c: 'text-amber-600' },
        { n: 9, l: 'Done this week', c: 'text-emerald-600' },
      ].map((s) => (
        <div key={s.l} className="rounded-lg border border-slate-200 px-2.5 py-2">
          <div className={`text-lg font-bold tabular-nums ${s.c}`}>{s.n}</div>
          <div className="text-[10px] text-slate-500">{s.l}</div>
        </div>
      ))}
    </div>
    <motion.div {...inView(0.3)} className="flex justify-end">
      <p className="max-w-[85%] px-3 py-2 bg-indigo-600 text-white text-xs rounded-2xl rounded-br-md">New client: Acme Ltd, Jo Smith, jo@acme.com</p>
    </motion.div>
    <motion.div {...inView(1.1)} className="flex gap-2">
      <span className="w-5 h-5 shrink-0 rounded-md bg-gradient-to-br from-indigo-600 via-violet-600 to-fuchsia-600 text-white flex items-center justify-center">
        <AiMark bare className="w-3 h-3" />
      </span>
      <p className="text-xs text-slate-700 pt-0.5">Added Acme Ltd to Clients.</p>
    </motion.div>
    <motion.div {...inView(1.6)} className="ml-7 rounded-lg border border-emerald-200 overflow-hidden">
      <div className="px-2.5 py-1 bg-slate-50 border-b border-slate-100 text-[10px] text-slate-500 flex items-center gap-1">
        <span className="font-semibold text-emerald-700">Added to</span> Workspaces <ChevronRight className="w-3 h-3" />
        <span className="font-semibold text-slate-700">Clients</span> <ChevronRight className="w-3 h-3" /> Active
      </div>
      <table className="w-full text-[10.5px]">
        <thead>
          <tr className="text-left text-slate-500">
            {['Client', 'Contact name', 'Email', 'Client status'].map((h) => (
              <th key={h} className="px-2.5 py-1 font-semibold">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          <tr className="text-slate-800">
            {['Acme Ltd', 'Jo Smith', 'jo@acme.com', 'Active'].map((c) => (
              <td key={c} className="px-2.5 py-1 whitespace-nowrap">
                {c}
              </td>
            ))}
          </tr>
        </tbody>
      </table>
    </motion.div>
    <div className="flex items-center gap-2 p-1.5 rounded-xl border border-slate-200">
      <span className="flex-1 px-1.5 text-[11px] text-slate-400">The website copy is done…</span>
      <span className="w-6 h-6 rounded-lg bg-slate-900 text-white flex items-center justify-center">
        <ArrowUp className="w-3 h-3" />
      </span>
    </div>
  </div>
);
