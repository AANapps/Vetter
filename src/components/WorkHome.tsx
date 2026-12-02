// Corprax Work's home (user, 2026-12-02): its own AI chat, apart from hiring. What's typed goes to the Company Map's
// assistant (src/lib/mapAgent.ts), which builds, changes, explains or automates the map; the starters open the rest of
// Work: the map, agents and the Project manager
import React, { useState } from 'react';
import { ArrowRight, ArrowUp, Bot, FolderKanban, Network } from 'lucide-react';
import { BrandWordmark } from './Brand';
import { StarterArt, StarterArtKind } from './StarterArt';
import type { AppTab } from './Navigation';

const STARTERS: { id: string; art: StarterArtKind; icon: React.ComponentType<{ className?: string }>; tone: string; title: string; body: string; go: AppTab }[] = [
  { id: 'map', art: 'map', icon: Network, tone: 'from-indigo-500 to-sky-500', title: 'Map your workflows', body: 'Describe how work flows. Corprax draws your people, agents and systems.', go: 'business-map' },
  { id: 'agent', art: 'agent', icon: Bot, tone: 'from-violet-500 to-fuchsia-500', title: 'Create an AI agent', body: 'Give it a job, tools and limits, then test it in a sandbox before it goes live.', go: 'business-agents' },
  { id: 'board', art: 'board', icon: FolderKanban, tone: 'from-amber-500 to-orange-500', title: 'Plan a project', body: 'Boards, owners and deadlines for your team, with a CRM beside them.', go: 'business-projects' },
];

// Quick asks, sent straight to the map's assistant
const ASKS = ['Draft how our sales process works', 'Which steps could an AI agent take over?', 'Where does work get stuck?', 'Add a customer support team'];

export const WorkHome: React.FC<{ onGoTo: (tab: AppTab) => void; onAsk: (text: string) => void }> = ({ onGoTo, onAsk }) => {
  const [text, setText] = useState('');
  const send = (t = text) => t.trim() && onAsk(t.trim());
  return (
    <div className="relative isolate h-[calc(100dvh-3.5rem-1px)] lg:h-[100dvh] overflow-y-auto">
      <div className="ai-aurora" aria-hidden="true">
        <span />
        <span />
        <span />
        <span />
      </div>
      <div className="max-w-4xl mx-auto px-4 sm:px-6 pt-10 sm:pt-16 pb-10 space-y-6 text-center">
        <div className="space-y-2">
          <BrandWordmark size="lg" className="mx-auto w-fit" />
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">How should your company run?</h1>
          <p className="text-sm text-slate-500 max-w-md mx-auto">Ask about your workflows, agents or projects. Or pick one to start.</p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 max-w-3xl mx-auto text-left">
          {STARTERS.map((s) => (
            <button
              key={s.id}
              onClick={() => onGoTo(s.go)}
              className="group ai-glass p-2.5 rounded-2xl border border-white/80 shadow-xs hover:shadow-md hover:-translate-y-0.5 hover:border-indigo-300 transition-all flex flex-col gap-2.5"
            >
              <StarterArt kind={s.art} />
              <span className="flex items-start gap-2.5 px-1">
                <span className={`w-8 h-8 rounded-lg bg-gradient-to-br ${s.tone} text-white flex items-center justify-center shadow-sm shrink-0`}>
                  <s.icon className="w-4 h-4" />
                </span>
                <span className="space-y-0.5 min-w-0">
                  <span className="block text-sm font-bold text-slate-900 group-hover:text-indigo-700 leading-snug">{s.title}</span>
                  <span className="block text-xs text-slate-500 leading-relaxed">{s.body}</span>
                </span>
              </span>
              <span className="mt-auto px-1 pb-1 text-xs font-semibold text-indigo-600 inline-flex items-center gap-1 opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity">
                Open <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </button>
          ))}
        </div>
        <div className="flex flex-wrap justify-center gap-2 max-w-3xl mx-auto">
          {ASKS.map((a) => (
            <button key={a} onClick={() => send(a)} className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-full hover:border-indigo-300 hover:text-indigo-700">
              {a}
            </button>
          ))}
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
          className="max-w-3xl mx-auto flex items-end gap-2 p-2 rounded-2xl bg-white border border-slate-200 shadow-sm text-left"
        >
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                send();
              }
            }}
            rows={2}
            placeholder="e.g. We're a 20-person agency: sales, delivery and finance. Map how we work."
            aria-label="Ask Corprax about your company"
            className="flex-1 resize-none bg-transparent px-2 py-1.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
          />
          <button type="submit" disabled={!text.trim()} aria-label="Send" className="w-9 h-9 shrink-0 rounded-xl bg-slate-900 text-white flex items-center justify-center disabled:opacity-30">
            <ArrowUp className="w-4 h-4" />
          </button>
        </form>
      </div>
    </div>
  );
};
