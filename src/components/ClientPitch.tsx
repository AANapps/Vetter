import React from 'react';
import { ArrowRight, Clock3, FileSearch, ListOrdered, MousePointerClick, ShieldCheck, Users } from 'lucide-react';
import { useTiers } from '../lib/plan';
import { mainOrigin } from '../lib/hireHost';
import { BrandWordmark } from './Brand';
import { DoneMark } from './icons';
import { PricingSection } from './PricingSection';

// Opens Corprax's hiring page with company sign-up up (BusinessLanding.tsx reads pick)
const joinLink = (plan: string) => `${mainOrigin()}/hiring/?pick=${encodeURIComponent(plan)}`;

// Everything a company can change about a simulation, and what it can be changed to
const CUSTOM = [
  { title: 'The job', text: 'Paste your job description and the day is written around that role.' },
  { title: 'The tasks', text: 'The problems your team really faces, with the deadlines and surprises you choose.' },
  { title: 'The tools', text: 'Email, spreadsheets, CRM, help desk, code and more, or an app modelled on one you use.' },
  { title: 'The people and data', text: 'The colleagues, customers, files and figures candidates work with.' },
  { title: 'Length and difficulty', text: 'A full working day or one focused task, from junior to senior.' },
  { title: 'Use of AI', text: 'Add an AI assistant and agents when the job is about working with AI, and see how well they use them.' },
  { title: 'The marking', text: 'What counts as good work, and what each part is worth.' },
  { title: 'Your branding', text: 'Your name and logo on the tests candidates take, on the Scale plan.' },
];

const BENEFITS = [
  { icon: MousePointerClick, title: 'See the work, not the CV', text: 'Candidates do the job for a day, so you see what they can do before you meet them.' },
  { icon: ListOrdered, title: 'A ranked shortlist', text: 'Everyone does the same day and is ranked by score, so the strongest people are at the top.' },
  { icon: Clock3, title: 'Less time screening', text: 'Every answer is marked for you. Spend interviews on people who’ve shown they can do the work.' },
  { icon: FileSearch, title: 'Scores you can check', text: 'Open anyone’s desktop as they left it and see how each part was marked.' },
  { icon: ShieldCheck, title: 'Hard to cheat', text: 'Corprax records tab switches, pasting from elsewhere and second screens, and flags what looks suspicious.' },
  { icon: Users, title: 'Fairer for candidates', text: 'Everyone gets the same chance to show their skills, gets feedback, and never pays.' },
];

/**
 * Under a client's example results (ClientResults.tsx): that every simulation is made to fit, what a company gains, and
 * the plans. In Corprax's own branding, not the client's (user, 2026-12-23).
 */
export const ClientPitch: React.FC<{ role: string; company: string }> = ({ role, company }) => {
  // The Corprax team's changes to the plans show here too
  useTiers();
  return (
    <div className="bg-white border-t border-slate-200" data-ref="client-pitch">
      <section className="relative isolate overflow-hidden">
        <div className="ai-grid" />
        <div className="ai-aurora ai-aurora-still">
          <span />
          <span />
          <span />
        </div>
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-16 sm:py-20">
          <div className="max-w-3xl mx-auto text-center">
            <BrandWordmark size="lg" />
            <h2 className="mt-6 text-4xl sm:text-6xl font-semibold tracking-tighter leading-[1.02] text-slate-900 text-balance">
              Every simulation is <span className="ai-text">fully customisable</span>
            </h2>
            <p className="mt-5 text-base sm:text-lg text-slate-600 text-balance">
              The {role} day you just tried is one ready-made example. Corprax can build one around how {company} really works, and you can change anything in it.
            </p>
            <a href={joinLink('free')} className="group mt-8 inline-flex items-center gap-2 px-6 py-3 rounded-full btn-shine text-white text-sm font-medium">
              Start free <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
            </a>
            <p className="mt-3 text-xs text-slate-500">No card needed</p>
          </div>
          <ul className="mt-12 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {CUSTOM.map((c) => (
              <li key={c.title} className="rounded-2xl border border-slate-200 bg-white p-5">
                <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                  <DoneMark className="w-4 h-4 text-indigo-600 shrink-0" />
                  {c.title}
                </div>
                <p className="mt-1.5 text-sm text-slate-600">{c.text}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="bg-slate-50 border-y border-slate-200">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-16">
          <h2 className="text-3xl sm:text-5xl font-semibold tracking-tighter leading-[1.02] text-slate-900 text-center text-balance">Why companies hire with Corprax</h2>
          <ul className="mt-10 grid gap-x-8 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
            {BENEFITS.map((b) => (
              <li key={b.title} className="flex gap-4">
                <span className="ai-gradient w-10 h-10 shrink-0 rounded-xl grid place-items-center text-white">
                  <b.icon className="w-5 h-5" />
                </span>
                <div>
                  <h3 className="text-base font-bold text-slate-900">{b.title}</h3>
                  <p className="mt-1 text-sm text-slate-600">{b.text}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <PricingSection short onChoosePlan={(plan) => window.location.assign(joinLink(plan))} />

      <footer className="border-t border-slate-200 py-8 flex flex-col items-center gap-3 text-sm text-slate-500">
        <BrandWordmark />
        <a href={`${mainOrigin()}/hiring/`} className="font-semibold text-indigo-700 hover:text-indigo-900">
          More about Corprax for hiring
        </a>
      </footer>
    </div>
  );
};
