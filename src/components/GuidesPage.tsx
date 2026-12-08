import React from 'react';
import { ArrowRight, BookOpen, Clock, Lightbulb } from 'lucide-react';
import { GUIDES, GUIDE_AUDIENCES, Guide, guideBySlug } from '../data/guides';
import { BackButton } from './BackButton';
import { backOr } from '../lib/back';
import { onHireHost } from '../lib/hireHost';

interface GuidesPageProps {
  // The guide open, or null for the list
  slug: string | null;
  onOpen: (slug: string | null) => void;
}

const GuideCard: React.FC<{ guide: Guide; onOpen: () => void }> = ({ guide, onOpen }) => (
  <button onClick={onOpen} className="holo-card group text-left p-5 flex flex-col gap-3">
    <h3 className="font-semibold tracking-tight text-slate-900">{guide.title}</h3>
    <p className="text-sm text-slate-600 leading-relaxed">{guide.summary}</p>
    <span className="mt-auto flex items-center justify-between text-xs text-slate-500">
      <span className="inline-flex items-center gap-1">
        <Clock className="w-3.5 h-3.5" /> {guide.minutes} min read
      </span>
      <ArrowRight className="w-4 h-4 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-indigo-600" />
    </span>
  </button>
);

// How-to guides for companies and candidates, each at /guides/<slug>/
export const GuidesPage: React.FC<GuidesPageProps> = ({ slug, onOpen }) => {
  const guide = guideBySlug(slug);

  if (!guide) {
    return (
      <div className="holo-page">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-12 sm:py-16">
          <header className="text-center max-w-2xl mx-auto">
            <span className="holo-chip">
              <BookOpen className="w-3.5 h-3.5" /> Guides
            </span>
            <h1 className="mt-4 text-4xl sm:text-5xl font-semibold tracking-tighter text-slate-900">
              How to use <span className="ai-text">Corprax</span>
            </h1>
            <p className="mt-3 text-slate-600">Short, step-by-step guides. Each one takes a few minutes to read.</p>
          </header>
          {/* hire.corprax.app is for job seekers: only their guides */}
          {GUIDE_AUDIENCES.filter((a) => !onHireHost || a.id === 'candidates').map((a) => (
            <section key={a.id} className="mt-14">
              <h2 className="text-xl font-semibold tracking-tight text-slate-900">{a.label}</h2>
              <p className="text-sm text-slate-500">{a.intro}</p>
              <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {GUIDES.filter((g) => g.audience === a.id).map((g) => (
                  <GuideCard key={g.slug} guide={g} onOpen={() => onOpen(g.slug)} />
                ))}
              </div>
            </section>
          ))}
        </div>
      </div>
    );
  }

  const next = (guide.next ?? []).map(guideBySlug).filter((g): g is Guide => !!g);
  return (
    <div className="holo-page">
      <article className="max-w-3xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
        <BackButton onClick={() => backOr(() => onOpen(null))}>Back</BackButton>
        <header className="holo-panel mt-6 p-6 sm:p-8">
          <span className="holo-chip">
            {GUIDE_AUDIENCES.find((a) => a.id === guide.audience)?.label} · {guide.minutes} min read
          </span>
          <h1 className="mt-4 text-3xl sm:text-4xl font-semibold tracking-tighter text-slate-900">{guide.title}</h1>
          <p className="mt-3 text-lg text-slate-600">{guide.summary}</p>
        </header>

        <ol className="mt-6 space-y-3">
          {guide.steps.map((s, i) => (
            <li key={s.title} className="holo-panel p-5 grid grid-cols-[2.25rem_1fr] gap-4">
              <span className="holo-step">{i + 1}</span>
              <div>
                <h2 className="font-semibold tracking-tight text-slate-900">{s.title}</h2>
                <p className="mt-1 text-slate-600 leading-relaxed">{s.text}</p>
              </div>
            </li>
          ))}
        </ol>

        {guide.tips && (
          <aside className="holo-panel mt-6 p-5">
            <h2 className="flex items-center gap-2 font-semibold text-slate-900">
              <Lightbulb className="w-4 h-4 text-violet-500" /> Tips
            </h2>
            <ul className="mt-2 space-y-1.5 text-sm text-slate-700 list-disc pl-5">
              {guide.tips.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
          </aside>
        )}

        {next.length > 0 && (
          <section className="mt-10">
            <h2 className="flex items-center gap-2 font-semibold text-slate-900">
              <BookOpen className="w-4 h-4 text-indigo-500" /> Read next
            </h2>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              {next.map((g) => (
                <button key={g.slug} onClick={() => onOpen(g.slug)} className="holo-card group text-left px-4 py-3 flex items-center justify-between gap-3">
                  <span className="text-sm font-semibold text-slate-900">{g.title}</span>
                  <ArrowRight className="w-4 h-4 text-slate-400 shrink-0 transition-transform group-hover:translate-x-0.5 group-hover:text-indigo-600" />
                </button>
              ))}
            </div>
          </section>
        )}
      </article>
    </div>
  );
};
