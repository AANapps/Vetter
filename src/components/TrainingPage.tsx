import React, { useEffect, useMemo, useState } from 'react';
import { useSessionState } from '../lib/sessionState';
import { Award, BookOpen, Eye, GraduationCap, Lock, Pencil, Search, Send, Users, Video } from 'lucide-react';
import { AiSpark } from './icons';
import { Assignment, AssessmentTest, Business, TeamMember, TestDraft, User } from '../types';
import { AssignDialog, scoreTone } from './TeamPage';
import { CertificateDetails, CertificateDialog } from './Certificate';
import { COURSES, Course, courseHours } from '../data/courses';
import { REQUEST_STATUS, useTrainingRequests } from '../lib/trainingRequests';

/**
 * A company's Training (user, 2026-12-17): courses from Corprax's library to send the team, training made for them with
 * AI from a plain description, and live sessions with a tutor. Everything sent shows who has it, who finished and their
 * scores. A course is sent with the Corprax test it ends in, so finishing it gives a score.
 */
interface TrainingPageProps {
  business: Business;
  // The company's own training (built with AI)
  training: AssessmentTest[];
  // Every test, for the tests courses end in
  tests: AssessmentTest[];
  drafts: TestDraft[];
  team: TeamMember[];
  assignments: Assignment[];
  candidates: User[];
  aiAllowed: boolean;
  // Your Work role lets you send work (manager and up)
  canSend: boolean;
  // Make training from what they need, in a sentence or two
  onCreate: (brief: string) => void;
  onSeePlans: () => void;
  onContinueDraft: (draft: TestDraft) => void;
  onTry: (test: AssessmentTest) => void;
  onEdit: (test: AssessmentTest) => void;
  onAssign: (members: TeamMember[], test: AssessmentTest, dueDate?: string, note?: string, courseId?: string) => void;
  onOpenCourse: (courseId: string) => void;
  onGoToTeam: () => void;
  // Live training with a Corprax tutor (the catalogue to book)
  liveSessions?: React.ReactNode;
  // A live session asked for from the chat: opens that tab
  showLive?: boolean;
  // People picked on the Team page: what's sent from here goes to them unless changed
  sendTo?: string[];
  onClearSendTo?: () => void;
}

type Tab = 'courses' | 'yours' | 'live';

const IDEAS = ['Refunds and macros in Zendesk for new support starters', 'Pivot tables and XLOOKUP for the finance team', 'Handling angry customers on the phone'];

// The Corprax test a course ends in: its last one that exists
const finalTest = (c: Course, tests: AssessmentTest[]) => [...c.testIds].reverse().map((id) => tests.find((t) => t.id === id)).find(Boolean);

export const TrainingPage: React.FC<TrainingPageProps> = ({
  business,
  training,
  tests,
  drafts,
  team,
  assignments,
  candidates,
  aiAllowed,
  canSend,
  onCreate,
  onSeePlans,
  onContinueDraft,
  onTry,
  onEdit,
  onAssign,
  onOpenCourse,
  onGoToTeam,
  liveSessions,
  showLive,
  sendTo,
  onClearSendTo,
}) => {
  const [tab, setTab] = useSessionState<Tab>('trainingTab', showLive ? 'live' : 'courses');
  useEffect(() => {
    if (showLive) setTab('live');
  }, [showLive]);
  const [brief, setBrief] = useState('');
  const [q, setQ] = useState('');
  const [category, setCategory] = useState('');
  const [sending, setSending] = useState<{ test: AssessmentTest; course?: Course } | null>(null);
  const [cert, setCert] = useState<CertificateDetails | null>(null);
  const active = team.filter((m) => m.status === 'active' && m.uid);
  // Training asked for: an overview and a call booked with the Corprax team
  const requests = useTrainingRequests(business.id);
  const [openRequest, setOpenRequest] = useState<string | null>(null);
  const nameOf = (m?: TeamMember) => (m ? candidates.find((c) => c.id === m.uid)?.name ?? m.name : 'Left the team');

  // Courses for employees that end in a Corprax test (so finishing one gives a score)
  const courses = useMemo(
    () => COURSES.filter((c) => c.audiences.includes('employees')).map((c) => ({ course: c, test: finalTest(c, tests) })).filter((x): x is { course: Course; test: AssessmentTest } => !!x.test),
    [tests]
  );
  const categories = [...new Set(courses.map((c) => c.course.category))];
  const shownCourses = courses.filter(
    ({ course: c }) => (!category || c.category === category) && (!q.trim() || `${c.title} ${c.tagline} ${c.skills.join(' ')}`.toLowerCase().includes(q.trim().toLowerCase()))
  );

  const create = () => {
    if (!aiAllowed) return onSeePlans();
    if (brief.trim().length < 8) return;
    onCreate(brief.trim());
    setBrief('');
  };
  const send = (test: AssessmentTest, course?: Course) => (active.length ? setSending({ test, course }) : onGoToTeam());

  // Who has it and how they did
  const Progress: React.FC<{ sent: Assignment[]; title: string; skills: string[] }> = ({ sent, title, skills }) => {
    if (!sent.length) return null;
    const done = sent.filter((a) => a.completedAt);
    const avg = done.length ? Math.round(done.reduce((s, a) => s + (a.score ?? 0), 0) / done.length) : undefined;
    return (
      <div className="pt-3 mt-3 border-t border-slate-100 space-y-2">
        <div className="text-xs text-slate-500">
          Sent to {sent.length} · finished {done.length}
          {avg !== undefined && ` · average ${avg}`}
        </div>
        <ul className="flex flex-wrap gap-1.5">
          {sent.map((a) => {
            const m = team.find((x) => x.id === a.memberId);
            return (
              <li key={a.id}>
                {a.certifiedAt ? (
                  <button
                    onClick={() => setCert({ id: a.id, name: nameOf(m), trainingTitle: title, companyName: a.companyName, skills, score: a.certificateScore ?? a.score ?? 0, certifiedAt: a.certifiedAt! })}
                    className="px-2 py-0.5 rounded-full border text-[11px] font-semibold bg-amber-50 border-amber-200 text-amber-800 inline-flex items-center gap-1 hover:bg-amber-100"
                    title="See their certificate"
                  >
                    <Award className="w-3 h-3" />
                    {nameOf(m)} · {a.certificateScore ?? a.score}
                  </button>
                ) : (
                  <span className={`px-2 py-0.5 rounded-full border text-[11px] inline-block ${a.completedAt ? scoreTone(a.score ?? 0) : 'bg-slate-50 border-slate-200 text-slate-600'}`}>
                    {nameOf(m)} · {a.completedAt ? a.score : a.startedAt ? 'started' : 'not started'}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    );
  };

  const sendButton = (onClick: () => void) =>
    canSend && (
      <button onClick={onClick} className="px-3 py-1.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg inline-flex items-center gap-1">
        {active.length ? <Send className="w-3.5 h-3.5" /> : <Users className="w-3.5 h-3.5" />}
        {active.length ? 'Send to team' : 'Invite your team first'}
      </button>
    );

  const tabs: { id: Tab; label: string; icon: React.ComponentType<{ className?: string }>; count?: number }[] = [
    { id: 'courses', label: 'Courses', icon: BookOpen, count: courses.length },
    { id: 'yours', label: 'Made for you', icon: GraduationCap, count: training.length + drafts.length + requests.length },
    ...(liveSessions ? [{ id: 'live' as Tab, label: 'Live with a tutor', icon: Video }] : []),
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900 tracking-tight">Training</h1>
        <p className="text-sm text-slate-600">Pick a course from the library, or say what your team needs and Corprax makes the training. Everyone's progress and scores show here.</p>
      </div>

      {/* Came from someone's row on the Team page: whatever is sent here goes to them */}
      {sendTo && sendTo.length > 0 && (
        <div className="px-4 py-3 rounded-2xl border border-indigo-200 bg-indigo-50 flex flex-wrap items-center gap-3">
          <Users className="w-4 h-4 text-indigo-600" />
          <span className="flex-1 min-w-0 text-sm text-indigo-900">
            Picking training for{' '}
            <span className="font-semibold">
              {sendTo
                .map((id) => team.find((m) => m.id === id))
                .filter(Boolean)
                .map((m) => nameOf(m))
                .join(', ')}
            </span>
            . Send any course and they're already picked.
          </span>
          {onClearSendTo && (
            <button onClick={onClearSendTo} className="text-xs font-semibold text-indigo-700 hover:text-indigo-900">
              Clear
            </button>
          )}
        </div>
      )}

      {/* Made to order: what they need, in their words */}
      {canSend && (
        <section className="p-4 rounded-2xl border border-slate-200 bg-white space-y-2.5">
          <label htmlFor="training-brief" className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
            <AiSpark className="w-4 h-4 text-indigo-600" />
            Explain what your team needs to learn
          </label>
          <div className="flex flex-col sm:flex-row gap-2">
            <textarea
              id="training-brief"
              value={brief}
              onChange={(e) => setBrief(e.target.value.slice(0, 1000))}
              onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && (e.preventDefault(), create())}
              rows={2}
              placeholder="The app, the tasks and who it's for, e.g. new support starters handling refunds in Zendesk"
              className="flex-1 px-3 py-2 text-sm bg-white border border-slate-200 rounded-xl resize-none focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            <button
              onClick={create}
              disabled={aiAllowed && brief.trim().length < 8}
              className="sm:self-stretch px-5 py-2 rounded-xl bg-gradient-to-r from-indigo-600 via-violet-600 to-fuchsia-600 hover:opacity-90 disabled:bg-slate-300 text-white text-sm font-semibold inline-flex items-center justify-center gap-1.5"
            >
              {aiAllowed ? <AiSpark plain className="w-4 h-4" /> : <Lock className="w-3.5 h-3.5" />}
              Draft the training
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {IDEAS.map((i) => (
              <button key={i} onClick={() => setBrief(i)} className="px-2.5 py-1 rounded-full bg-white border border-slate-200 text-[11px] text-slate-600 hover:border-indigo-300">
                {i}
              </button>
            ))}
          </div>
          <p className="text-[11px] text-slate-500">Corprax drafts an overview of the training for you to check and change, then you book a call with us and we make it for your team.</p>
        </section>
      )}

      <div role="tablist" className="flex gap-1 p-1 bg-slate-100 rounded-lg w-fit max-w-full overflow-x-auto">
        {tabs.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={`shrink-0 px-3 py-1.5 rounded-md text-sm font-semibold inline-flex items-center gap-1.5 ${tab === t.id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'}`}
          >
            <t.icon className="w-4 h-4" />
            {t.label}
            {!!t.count && <span className="text-[11px] font-mono text-slate-400">{t.count}</span>}
          </button>
        ))}
      </div>

      {tab === 'courses' && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex-1 min-w-[14rem] flex items-center gap-2 h-10 px-3 bg-white border border-slate-200 rounded-lg focus-within:border-indigo-400">
              <Search className="w-4 h-4 text-slate-400" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search courses: SQL, Excel, sales…" className="flex-1 min-w-0 text-sm outline-none bg-transparent" aria-label="Search courses" />
            </label>
            <select value={category} onChange={(e) => setCategory(e.target.value)} className="h-10 px-2 bg-white border border-slate-200 rounded-lg text-sm" aria-label="Category">
              <option value="">Every subject</option>
              {categories.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </div>
          <ul className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {shownCourses.map(({ course: c, test }) => (
              <li key={c.id} className="p-4 bg-white border border-slate-200 rounded-xl flex flex-col">
                <div className="flex items-center gap-2 text-[11px] font-semibold">
                  <span className={`px-2 py-0.5 rounded-full ${c.format === 'Bootcamp' ? 'bg-indigo-50 text-indigo-700' : 'bg-teal-50 text-teal-700'}`}>{c.format}</span>
                  <span className="text-slate-500">{c.level}</span>
                  <span className="ml-auto text-slate-400">{c.category}</span>
                </div>
                <h3 className="mt-2 text-[15px] font-bold text-slate-900">{c.title}</h3>
                <p className="text-xs text-slate-600 mt-0.5">{c.tagline}</p>
                <div className="mt-2 flex flex-wrap gap-1">
                  {c.skills.slice(0, 5).map((s) => (
                    <span key={s} className="px-2 py-0.5 rounded-full bg-slate-100 text-[11px] text-slate-600">
                      {s}
                    </span>
                  ))}
                </div>
                <div className="mt-2 text-[11px] text-slate-500">
                  {c.weeks} weeks · about {courseHours(c)} hours · scored by <span className="font-semibold text-slate-700">{test.title}</span>
                </div>
                <div className="mt-3 flex gap-2 flex-wrap">
                  <button onClick={() => onOpenCourse(c.id)} className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:border-indigo-300 rounded-lg inline-flex items-center gap-1">
                    <Eye className="w-3.5 h-3.5" />
                    See the course
                  </button>
                  {sendButton(() => send(test, c))}
                </div>
                <Progress sent={assignments.filter((a) => a.courseId === c.id)} title={c.title} skills={c.skills} />
              </li>
            ))}
          </ul>
          {shownCourses.length === 0 && <p className="p-6 text-center text-sm text-slate-500 bg-white border border-dashed border-slate-300 rounded-xl">No course matches. Describe what you need above and Corprax makes it.</p>}
        </>
      )}

      {tab === 'yours' && (
        <>
          {requests.length > 0 && (
            <section className="space-y-2">
              <h2 className="text-sm font-bold text-slate-900">Asked for</h2>
              <ul className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
                {requests.map((r) => (
                  <li key={r.id} className="p-3">
                    <button onClick={() => setOpenRequest(openRequest === r.id ? null : r.id)} className="w-full flex items-center gap-3 text-left">
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-semibold text-slate-900 truncate">{r.overview.title}</span>
                        <span className="block text-[11px] text-slate-500 truncate">
                          {r.overview.lessons.length} lessons · asked by {r.name} on {new Date(r.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
                        </span>
                      </span>
                      <span className={`px-2 py-0.5 rounded-full border text-[11px] font-semibold ${REQUEST_STATUS[r.status].tone}`}>{REQUEST_STATUS[r.status].label}</span>
                    </button>
                    {openRequest === r.id && (
                      <div className="mt-3 space-y-2 text-sm">
                        <p className="text-slate-700">{r.overview.summary}</p>
                        <ol className="list-decimal pl-5 space-y-1">
                          {r.overview.lessons.map((l, i) => (
                            <li key={i}>
                              <span className="font-semibold text-slate-900">{l.title}</span> <span className="text-slate-600">· {l.intro}</span>
                            </li>
                          ))}
                        </ol>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}
          {drafts.length > 0 && (
            <section className="space-y-2">
              <h2 className="text-sm font-bold text-slate-900">Still being written</h2>
              <ul className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
                {drafts.map((d) => (
                  <li key={d.id} className="p-3 flex items-center gap-3">
                    <span className="min-w-0 flex-1 text-sm font-semibold text-slate-900 truncate">{d.test.title || 'Untitled training'}</span>
                    <button onClick={() => onContinueDraft(d)} className="px-3 py-1.5 text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded-lg">
                      Carry on
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {training.length === 0 && requests.length > 0 ? null : training.length === 0 ? (
            <div className="p-8 text-center bg-white border border-dashed border-slate-300 rounded-xl space-y-2">
              <GraduationCap className="w-8 h-8 text-indigo-500 mx-auto" />
              <p className="text-sm font-semibold text-slate-900">No training made for {business.name} yet</p>
              <p className="text-sm text-slate-500 max-w-md mx-auto">Describe what your team needs above, e.g. "refunds and macros in Zendesk": Corprax drafts the training and you book a call to have it made.</p>
            </div>
          ) : (
            <ul className="space-y-3">
              {training.map((t) => (
                <li key={t.id} className="p-4 bg-white border border-slate-200 rounded-xl">
                  <div className="flex flex-col sm:flex-row sm:items-start gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="text-base font-bold text-slate-900">{t.title}</div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        {t.totalQuestions} tasks · about {t.estimatedMinutes} min, untimed · pass mark {t.passingScore}
                      </div>
                      {t.skillsTested.length > 0 && <div className="text-xs text-slate-600 mt-1">Teaches {t.skillsTested.slice(0, 4).join(', ')}</div>}
                    </div>
                    <div className="flex gap-2 flex-wrap">
                      <button onClick={() => onTry(t)} className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:border-indigo-300 rounded-lg inline-flex items-center gap-1">
                        <Eye className="w-3.5 h-3.5" />
                        Try it
                      </button>
                      {canSend && (
                        <button onClick={() => onEdit(t)} className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:border-indigo-300 rounded-lg inline-flex items-center gap-1">
                          <Pencil className="w-3.5 h-3.5" />
                          Edit
                        </button>
                      )}
                      {sendButton(() => send(t))}
                    </div>
                  </div>
                  <Progress sent={assignments.filter((a) => a.testId === t.id && !a.courseId)} title={t.title} skills={t.skillsTested} />
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      {tab === 'live' && liveSessions}

      {sending && (
        <AssignDialog
          members={active}
          initial={(sendTo ?? []).filter((id) => active.some((m) => m.id === id))}
          initialTestId={sending.test.id}
          tests={[sending.test]}
          business={business}
          nameOf={(m) => nameOf(m)}
          title={sending.course ? `Send “${sending.course.title}”` : `Send “${sending.test.title}”`}
          onClose={() => setSending(null)}
          onAssign={(members, test, due, note) => {
            onAssign(members, test, due, note, sending.course?.id);
            setSending(null);
            onClearSendTo?.();
          }}
        />
      )}
      {cert && <CertificateDialog cert={cert} onClose={() => setCert(null)} />}
    </div>
  );
};
